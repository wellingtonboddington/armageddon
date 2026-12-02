/* MIDNIGHT PROTOCOL — match controller: setup, phases, DEFCON & Doomsday Clock, milestones,
   notifications, endings, save/resume. */
(function () {
  'use strict';
  const MP = window.MP, U = MP.U, C = MP.CONFIG, World = MP.World, G = MP.G;

  const Game = (MP.Game = { running: false, paused: false, speed: 1 });

  // ---------------- notifications ----------------
  Game.notify = function (key, params) {
    const S = G.S;
    if (!S || S.phase === 'over' && !key.startsWith('end.')) return;
    if (S.opts.mode === 'watch' && !key.startsWith('end.') && !key.startsWith('council') && !key.startsWith('defcon') && !key.startsWith('clock') && key !== 'missile.world_first') return;
    try { MP.Advisor && MP.Advisor.event(key, params || {}); } catch (e) { console.error(e); }
  };
  Game.tut = function (key) {
    const S = G.S;
    if (!S || S.opts.mode === 'watch') return;
    if (!MP.settings.get('tutorial', true)) return;
    S.flags['tut:' + key] = true;
    Game.notify(key, {});
  };
  Game.wire = function (tag, text, cls) {
    const S = G.S;
    if (!S) return;
    const item = { t: S.t, tag, text, cls: cls || '' };
    S.wire.push(item);
    if (S.wire.length > 60) S.wire.shift();
    MP.HUD && MP.HUD.pushWire(item);
  };
  Game.toast = function (text, kind) { MP.HUD && MP.HUD.toast(text, kind); };

  Game.onPlayerBuilt = function (type, s) {
    const S = G.S;
    const map = { city: 'tut.city', factory: 'tut.factory', hub: 'tut.hub', port: 'tut.port', enrich: 'tut.enrich', fort: 'tut.fort', silo: 'tut.silo',
      radar: 'tut.radar', sam: 'tut.defense', abm: 'tut.defense', laser: 'tut.defense', aegis: 'tut.defense' };
    if (s.level > 1) Game.tut('tut.upgrade');
    else if (map[type]) Game.tut(map[type]);
    const cnt = (S.stats.built[type] || 0);
    if (cnt > 0) Game.wire('ADVISOR', `${C.BUILD[type].name.toUpperCase()} (${s.level > 1 ? 'L' + s.level : cnt})`, 'advisor');
    MP.Menu && MP.Menu.missionEvent('build', type);
  };

  Game.nationFell = function (v, by) {
    const S = G.S;
    S.fallenRecent = (S.fallenRecent || 0) + 1;
    if (v.isPlayer) {
      if (G.has(v, 'partisan') && MP.Resist && !S.resist && by && by.alive && !S.earthDead && MP.Resist.start(v, by)) return;
      Game.notify('end.defeat', {});
      Game.endMatch(v.surrendered ? 'surrender' : 'eliminated');
      return;
    }
    if (by && by.isPlayer) Game.wire('OSINT', `${v.name} HAS FALLEN TO YOU`, 'good');
    MP.Menu && by && by.isPlayer && MP.Menu.missionEvent('eliminate');
  };

  // ---------------- setup ----------------
  Game.TEAM_COLORS = [[255, 196, 40], [80, 170, 255], [255, 90, 80], [130, 230, 110]];
  // match options: any mode (ffa / teams / watch) on either world (generated or pre-set countries), with or without
  // the alien invasion, defending Earth or commanding the Void Armada. Old saves used mode 'alien'.
  Game.normalizeOpts = function (opts) {
    if (opts.mode === 'alien') { opts.mode = 'ffa'; opts.aliens = true; }
    if (opts.aliens && opts.alienSide !== 'armada') opts.alienSide = 'earth';
    if (opts.mode === 'watch' || !opts.aliens) opts.alienSide = opts.aliens ? 'earth' : null;
    if (opts.alienSide === 'armada') { opts.party = []; if (opts.player) opts.player.country = 0; }
    return opts;
  };
  Game.alienPlayer = () => { const S = G.S, p = S && G.player(); return p && p.isAlien ? p : null; };
  Game.newMatch = function (opts) {
    Game.normalizeOpts(opts);
    const S = G.create(opts);
    for (const d of World.deposits) { d.plant = null; d.owner = 0; }
    MP.Diplo.pending = [];
    const rng = S.rng;
    const prof = opts.player;
    const totalNations = Math.min(100, Math.max(2, (opts.bots | 0) + (opts.mode === 'watch' ? 0 : 1)));
    const names = C.BOT_NAMES.slice();
    for (let i = names.length - 1; i > 0; i--) { const j = rng.int(i + 1); [names[i], names[j]] = [names[j], names[i]]; }
    const flags = MP.Flags.countryCodes();
    const persKeys = Object.keys(C.PERSONALITIES);
    const teamCount = opts.mode === 'teams' ? (opts.teams || 2) : 0;
    const TEAM_COLORS = Game.TEAM_COLORS;
    const usedNames = new Set();
    let player = null;
    const armada = opts.aliens && opts.alienSide === 'armada';
    if (armada) {
      // you command the Void Armada: no country, no party, no team — you choose where it lands
      player = G.addNation({ name: 'VOID ARMADA', flag: C.ALIEN_FLAG, color: [125, 255, 90], isPlayer: true, isBot: false, isAlien: true, doctrine: 'blitzkrieg',
        pattern: 'none', missileStyle: prof.missile, detonation: prof.detonation, team: 0 });
      usedNames.add('VOID ARMADA');
    } else if (opts.mode !== 'watch') {
      player = G.addNation({ name: prof.name, flag: prof.flag, color: prof.color.slice(), isPlayer: true, isBot: false, doctrine: prof.doctrine,
        pattern: prof.pattern, missileStyle: prof.missile, detonation: prof.detonation, team: teamCount ? 1 : (opts.party && opts.party.length ? 1 : 0) });
      usedNames.add(prof.name);
    }
    // party: up to 2 partner bots (doctrine & spawn assigned by command), or 1 PUPPET-STATE you configure and place
    const puppetMode = opts.partyMode === 'puppet';
    const partyList = opts.mode === 'watch' ? [] : (opts.party || []).slice(0, puppetMode ? 1 : C.PARTY_MAX);
    const preset = opts.map === 'preset';
    const partyNations = [];
    for (const pt of partyList) {
      // a puppet, or any party member in the pre-set / alien modes, gets the doctrine you chose for it
      const doctrine = puppetMode || preset || opts.aliens ? (pt.doctrine || 'homeland') : C.DOCTRINES[rng.int(C.DOCTRINES.length)].id;
      const n = G.addNation({ name: pt.name, flag: pt.flag, color: U.mix(prof.color, [255, 255, 255], 0.35 + 0.15 * (S.nations.length % 2)), partner: true,
        puppet: puppetMode, doctrine, personality: puppetMode ? 'hawk' : 'expansionist', difficulty: opts.difficulty, team: player.team || 1 });
      n.donations = 0; n.giftedT = 0; n.giftedC = 0; n.wantCountry = pt.country || 0;
      partyNations.push(n);
      usedNames.add(pt.name);
      MP.AI.init(n);
      if (puppetMode) S.puppetId = n.id;
    }
    if (player) {
      player.skills = (prof.skills || []).slice();
      player.mods = G.computeMods(player);
      if (armada) Game.alienMods(player);
      player.troops = C.START_TROOPS * G.mod(player, 'startTroops');
    }
    let ni = 0;
    if (preset) Game.buildPreset(S, opts, player, partyNations, rng);
    else while (S.nations.length - 1 < totalNations) {
      let name = names[ni++ % names.length];
      if (usedNames.has(name)) name = name + ' ' + (ni > names.length ? 'II' : '');
      usedNames.add(name);
      let color = C.NATION_PALETTE[(S.nations.length * 7) % C.NATION_PALETTE.length];
      color = U.mix(color, [rng.int(255), rng.int(255), rng.int(255)], 0.25);
      const team = teamCount ? ((S.nations.length - 1) % teamCount) + 1 : 0;
      if (teamCount) color = U.mix(TEAM_COLORS[team - 1], [rng.int(255), rng.int(255), rng.int(255)], 0.22);
      const flag = rng() < 0.7 ? 'cc:' + flags[rng.int(flags.length)] : MP.Flags.randomSpec(rng);
      const docs = C.DOCTRINES;
      const n = G.addNation({ name, flag, color, personality: persKeys[rng.int(persKeys.length)], difficulty: opts.difficulty,
        doctrine: docs[rng.int(docs.length)].id, team, pattern: rng() < 0.15 ? 'hazard' : 'none' });
      MP.AI.init(n);
    }
    if (player && teamCount && !armada) player.color = TEAM_COLORS[0].slice();
    if (opts.aliens) Game.setupAliens(S, opts, rng, armada ? player : null);
    G.initRelations();
    // teams are allied by construction (team id)
    S.spawnSchedule = [];
    for (let i = 1; i < S.nations.length; i++) {
      const n = S.nations[i];
      if (preset || n.isAlien) continue;     // pre-set countries already hold their land; aliens arrive later
      if (n.isPlayer || n.puppet) continue; // the puppet-state is placed by the player
      S.spawnSchedule.push({ id: n.id, at: 0.5 + rng() * (C.SPAWN_SECONDS - 3) * (n.partner ? 0.6 : 1) });
    }
    S.spawnSchedule.sort((a, b) => a.at - b.at);
    S.spawnEnd = C.SPAWN_SECONDS;
    S.matchSeconds = (opts.minutes || 40) * 60;
    S.peaceSeconds = (opts.peaceMinutes == null ? 5 : opts.peaceMinutes) * 60;
    S.winPct = opts.winPct || C.WIN_PCT;
    for (const n of S.nations) if (n) n.credits = (opts.startCredits != null ? opts.startCredits : C.START_CREDITS) + (n.isPlayer && G.has(n, 'startCredits') ? 10000 : 0);
    Game.running = true; Game.paused = false; Game.speed = 1;
    MP.Render.resetMatch();
    MP.Render.redrawAll(); // land assigned during setup/restore must be painted
    MP.HUD.startMatch();
    MP.Advisor && MP.Advisor.reset();
    MP.Advisor && MP.Advisor.setMode(opts.mode === 'watch' ? 'game' : 'game');
    Game.notify('game.start', {});
    if (opts.mode !== 'watch' && !armada) Game.tut('tut.spawn');
    Game.wire('FLASH', `WIRE ONLINE · JAN ${C.START_YEAR} · DEFCON 5`, 'flash');
    if (armada) {
      Game.wire('ADVISOR', `YOU COMMAND THE VOID ARMADA · CLICK LAND TO CHOOSE YOUR LANDFALL · LANDING IN ${U.fmtTime(S.alienGrace)}`, 'advisor');
      Game.notify('alien.command', { text: `The fleet is in high orbit. Click anywhere on land to choose where we come down — or the fleet picks a site itself. We land in ${U.fmtTime(S.alienGrace)}, or the moment you click LAND NOW at the top.`, priority: 3 });
    } else if (opts.mode !== 'watch') Game.wire('ADVISOR', preset ? (player && player.spawned ? `YOU LEAD ${player.name}` : 'CLICK A COUNTRY TO TAKE COMMAND OF IT') : 'CLICK LAND TO PLACE YOUR NATION', 'advisor');
    if (opts.aliens && !armada) Game.wire('RADAR', `UNIDENTIFIED SIGNALS IN HIGH ORBIT · CONTACT IN ${U.fmtTime(S.alienGrace)}`, 'radar');
    MP.SFX.startAmbient();
    MP.Render.focusWorld();
    return S;
  };

  Game.playerSpawn = function (t, moveSelf) {
    const S = G.S, p = G.player();
    if (!p || S.phase !== 'spawn') return false;
    if (p.isAlien) return Game.chooseLandfall(t);
    const pup = S.puppetId ? S.nations[S.puppetId] : null;
    if (S.opts.map === 'preset') {
      const o = S.owner[t];
      const x = o ? S.nations[o] : null;
      if (!x || x.isPlayer || x.partner || x.isAlien) { Game.toast('Click a country to take command of it', 'bad'); MP.SFX.play('error'); return false; }
      const target = (!p.spawned || moveSelf || !pup) ? p : pup; // first click: you; next clicks: your puppet-state
      Game.takeCountry(target, x);
      MP.SFX.play('spawn');
      if (target === p) { Game.notify('game.spawned', {}); Game.wire('CABLE', `YOU TAKE COMMAND OF ${p.name}`, 'good'); }
      else Game.wire('CABLE', `PUPPET-STATE ${pup.name} INSTALLED`, 'good');
      return true;
    }
    if (pup && p.spawned && !moveSelf && S.owner[t] !== p.id) {
      if (!MP.War.validSpawn(t, 14) && S.owner[t] !== pup.id) { Game.toast('Pick open land for your puppet-state', 'bad'); MP.SFX.play('error'); return false; }
      if (pup.spawned) { for (let i = 0; i < World.N; i++) if (S.owner[i] === pup.id) G.setOwner(i, 0, 0); pup.spawned = false; }
      MP.War.spawnAt(pup, t);
      MP.SFX.play('spawn');
      Game.wire('CABLE', `PUPPET-STATE ${pup.name} ESTABLISHED`, 'good');
      Game.notify('game.partner_spawned', { name: pup.name });
      return true;
    }
    if (!MP.War.validSpawn(t, 14)) {
      // allow respawn on own blob
      if (S.owner[t] !== p.id) { Game.toast('Pick open land away from other nations', 'bad'); MP.SFX.play('error'); return false; }
    }
    if (p.spawned) {
      for (let i = 0; i < World.N; i++) if (S.owner[i] === p.id) G.setOwner(i, 0, 0);
      p.spawned = false;
    }
    MP.War.spawnAt(p, t);
    MP.SFX.play('spawn');
    Game.notify('game.spawned', {});
    return true;
  };

  // ---------------- PRE-SET COUNTRIES ----------------
  Game.buildPreset = function (S, opts, player, partyNations, rng) {
    const CT = World.countries();
    const list = World.playableCountries();
    const persKeys = Object.keys(C.PERSONALITIES);
    const byIdx = new Map();
    const assign = (n, c) => {
      n.country = c.i; byIdx.set(c.i, n);
      if (!n.isPlayer && !n.puppet && !n.partner) return;
      n.name = c.name.slice(0, 24); if (c.flag) n.flag = c.flag;
    };
    if (player && !player.isAlien && opts.player.country) { const c = list.find((x) => x.i === opts.player.country); if (c) assign(player, c); }
    for (const n of partyNations) if (n.wantCountry) { const c = list.find((x) => x.i === n.wantCountry && !byIdx.has(x.i)); if (c) assign(n, c); }
    for (const c of list) {
      if (byIdx.has(c.i)) continue;
      let color = C.NATION_PALETTE[(S.nations.length * 7) % C.NATION_PALETTE.length];
      color = U.mix(color, [rng.int(255), rng.int(255), rng.int(255)], 0.28);
      const n = G.addNation({ name: c.name.slice(0, 24), flag: c.flag || MP.Flags.randomSpec(rng), color, personality: persKeys[rng.int(persKeys.length)],
        difficulty: opts.difficulty, doctrine: C.DOCTRINES[rng.int(C.DOCTRINES.length)].id, pattern: 'none' });
      MP.AI.init(n);
      assign(n, c);
    }
    // party members without a chosen country take a random one later via takeCountry
    for (let t = 0; t < World.N; t++) {
      const ci = CT.cid[t];
      if (!ci) continue;
      const n = byIdx.get(ci);
      if (n) G.setOwner(t, n.id, 0);
    }
    for (const n of S.nations) {
      if (!n || !n.country || !n.tiles) continue;
      const c = CT.byIdx.get(n.country);
      let cx = n.sx / n.tiles, cy = n.sy / n.tiles;
      if (c && c.cap) { const [x, y] = World.toXY(c.cap[0], c.cap[1]); cx = x; cy = y; }
      let t = G.nearestOwned(n.id, Math.round(cx), Math.round(cy), 45);
      if (t < 0) t = G.nearestOwned(n.id, Math.round(n.sx / n.tiles), Math.round(n.sy / n.tiles), 80);
      if (t < 0) continue;
      G.setCapital(n, t);
      n.spawned = true;
      n.troops = C.START_TROOPS * G.mod(n, 'startTroops') + Math.min(140000, n.tiles * 2.2);
      G.addStruct(n, 'city', t, { level: 1 + Math.min(2, Math.floor(n.tiles / 15000)), build: 0 });
      n.levels.city = 1 + Math.min(2, Math.floor(n.tiles / 15000));
    }
    S.presetMode = true;
    if (opts.mode === 'teams') Game.presetTeams(S, opts.teams || 2, player);
  };
  // TEAMS on real countries: regional blocs of roughly equal land, west to east; your bloc is team 1
  Game.presetTeams = function (S, k, player) {
    const ns = S.nations.filter((n) => n && n.tiles > 0 && !n.isAlien && !n.partner).sort((a, b) => a.sx / a.tiles - b.sx / b.tiles);
    let total = 0; for (const n of ns) total += n.tiles;
    let acc = 0;
    for (const n of ns) { n.team = Math.min(k - 1, Math.floor((acc + n.tiles / 2) / total * k)) + 1; acc += n.tiles; }
    if (player && player.tiles > 0 && player.team !== 1) Game.swapTeams(player.team, 1, player);
    if (player && !player.isAlien) player.team = 1;
    Game.paintTeams(S);
  };
  Game.swapTeams = function (a, b, keep) {
    for (const n of G.S.nations) if (n && n !== keep && !n.partner && !n.isPlayer) { if (n.team === a) n.team = b; else if (n.team === b) n.team = a; }
  };
  Game.paintTeams = function (S) {
    for (const n of S.nations) {
      if (!n || !n.team || n.isPlayer || n.partner || n.isAlien) continue;
      n.baseColor = n.baseColor || n.color.slice();
      n.color = U.mix(Game.TEAM_COLORS[(n.team - 1) % Game.TEAM_COLORS.length], n.baseColor, 0.22);
    }
  };

  // `n` (player / party member, possibly landless) takes command of bot country `x`
  Game.takeCountry = function (n, x) {
    const S = G.S;
    // give back a previously taken country to its original bot
    if (n.tookFrom) {
      const old = S.nations[n.tookFrom];
      if (old) { old.alive = true; old.spawned = true; Game.transferAll(n, old); old.troops = n.troops; G.setCapital(old, n.capital); }
      n.tookFrom = 0;
    }
    n.name = x.name; if (x.flag) n.flag = x.flag; n.country = x.country;
    Game.transferAll(x, n);
    n.troops = x.troops; G.setCapital(n, x.capital);
    n.spawned = true; n.alive = true;
    x.alive = false; x.spawned = false; x.capital = -1;
    n.tookFrom = x.id;
    if (S.opts.mode === 'teams' && n.isPlayer && x.team && n.team && x.team !== n.team) {
      Game.swapTeams(x.team, n.team, n); Game.paintTeams(S); MP.Render.redrawAll();
    }
    MP.Render.centerOn(n.capX, n.capY, Math.max(2.5, MP.Render.cam.z));
  };
  Game.transferAll = function (from, to) {
    const S = G.S;
    for (const st of S.structs) if (st.owner === from.id) {
      const arr = from.st[st.type]; const i = arr.indexOf(st); if (i >= 0) arr.splice(i, 1);
      from.levels[st.type] = Math.max(0, (from.levels[st.type] || 0) - st.level);
      st.owner = to.id; st.builtBy = to.id; to.st[st.type].push(st); to.levels[st.type] = (to.levels[st.type] || 0) + st.level;
    }
    const cap = from.capital; from.capital = -1;
    for (let t = 0; t < World.N; t++) if (S.owner[t] === from.id) { G.setOwner(t, to.id, 0); S.home[t] = to.id; }
    if (cap >= 0) G.setCapital(to, cap);
  };

  // ---------------- ALIEN INVASION ----------------
  C.ALIEN_FLAG = 'f:070a06|ring:7dff5a@0.5,0.5,0.34|disc:7dff5a@0.5,0.5,0.12|rect:7dff5a@0,0.47,0.2,0.06|rect:7dff5a@0.8,0.47,0.2,0.06';
  // juggernaut: hyper-fast construction, 5× economy, orbital strikes from the first minute
  Game.alienMods = function (n) {
    Object.assign(n.mods, { income: 5, uranium: 5, growth: 2, cap: 2.5, buildSpeed: 0.1, attackSpeed: 1.15, orbitalCd: 0.35, nukeDamage: 0.7, alien: 1, intercept: 1.2, defendCost: 1.3 });
  };
  // the landfall countdown: 0:30 on pre-set countries (the world starts grown), 5:00 on a generated world, or as set in a custom match
  Game.alienGraceFor = (opts) => (opts.alienGrace > 0 ? opts.alienGrace : opts.map === 'preset' ? 30 : 300);
  Game.setupAliens = function (S, opts, rng, commander) {
    let n = commander;
    if (!n) {
      n = G.addNation({ name: 'VOID ARMADA', flag: C.ALIEN_FLAG, color: [125, 255, 90], isAlien: true, personality: 'hawk', difficulty: 'nightmare', doctrine: 'blitzkrieg' });
      Game.alienMods(n);
      MP.AI.init(n);
    }
    S.alienId = n.id;
    S.alienGrace = Game.alienGraceFor(opts);
    // the armada chooses its landfall while the world sets up: a broad, solid landmass
    let best = -1;
    for (let k = 0; k < 4000 && best < 0; k++) {
      const t = rng.int(World.N);
      if (!World.land[t] || World.terr[t] >> 2 === 2) continue;
      const x = t % World.W, y = (t / World.W) | 0;
      if (y < 120 || y > World.H - 120) continue;
      let land = 0;
      for (let dy = -30; dy <= 30; dy += 6) for (let dx = -30; dx <= 30; dx += 6) { const u = t + dx + dy * World.W; if (u >= 0 && u < World.N && World.land[u]) land++; }
      if (land >= 100) best = t;
    }
    S.alienSite = best >= 0 ? best : World.nearestLand(1000, 400, 200);
  };
  // the Armada's commander picks the landfall: any broad enough stretch of land, until the fleet comes down
  Game.chooseLandfall = function (t) {
    const S = G.S, p = G.player();
    if (!p || !p.isAlien || S.alienLanded || t < 0) return false;
    if (!World.land[t]) { Game.toast('The fleet must come down on land', 'bad'); MP.SFX.play('error'); return false; }
    const x = t % World.W, y = (t / World.W) | 0;
    let land = 0;
    for (let dy = -30; dy <= 30; dy += 6) for (let dx = -30; dx <= 30; dx += 6) { const u = t + dx + dy * World.W; if (u >= 0 && u < World.N && World.land[u]) land++; }
    if (land < 25) { Game.toast('Too small for the mothership — pick a broader landmass', 'bad'); MP.SFX.play('error'); return false; }
    S.alienSite = t; S.alienChosen = true;
    MP.Render.ping(x, y, [125, 255, 90]);
    MP.SFX.play('click');
    Game.wire('ADVISOR', `LANDFALL SET · ${S.owner[t] ? S.nations[S.owner[t]].name.toUpperCase() : 'OPEN GROUND'} · CLICK AGAIN TO MOVE IT`, 'good');
    return true;
  };
  // the commander does not wait for the countdown
  Game.landNow = function () {
    const S = G.S, p = G.player();
    if (!p || !p.isAlien || S.alienLanded || S.phase === 'over') return false;
    S.alienGrace = Math.min(S.alienGrace, Game.elapsed());
    S.alienRevealed = true;
    if (S.phase === 'spawn') Game.toast('The fleet lands the moment the world has formed', 'info');
    else Game.tickAliens();
    return true;
  };
  Game.tickAliens = function () {
    const S = G.S;
    if (!S.alienId || S.alienLanded) return;
    const left = S.alienGrace - Game.elapsed();
    S.alienLeft = left;
    const x = S.alienSite % World.W, y = (S.alienSite / World.W) | 0;
    const cmd = S.nations[S.alienId] && S.nations[S.alienId].isPlayer;
    if (left <= 20 && !S.alienRevealed) {
      S.alienRevealed = true;
      if (cmd) {
        Game.wire('ADVISOR', 'DESCENT BEGUN · LANDFALL IN 20s · THEIR RADARS HAVE SEEN US', 'good');
        Game.notify('alien.descend_cmd', { text: 'Descent begun. Twenty seconds — and they can see us coming now.', priority: 3 });
      } else {
        Game.wire('RADAR', 'UNIDENTIFIED CRAFT DESCENDING · LANDFALL IN 20s', 'bad');
        Game.notify('alien.descend', { text: 'Something is coming down through the clouds. Twenty seconds.', priority: 3 });
        MP.SFX.play('siren');
      }
      MP.Render.ping(x, y, [125, 255, 90]);
    }
    if (left > 0) return;
    S.alienLanded = true;
    const n = S.nations[S.alienId];
    const R = 34, W = World.W;
    for (const st of S.structs.slice()) if (U.dist2(st.x, st.y, x, y) <= R * R) G.removeStruct(st);
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      if (dx * dx + dy * dy > R * R) continue;
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= W || yy >= World.H) continue;
      const t = xx + yy * W;
      if (!World.land[t]) continue;
      const prev = S.owner[t];
      if (prev && S.nations[prev].capital === t) continue; // a capital under the mothership falls on its own (handled by collapse)
      G.setOwner(t, n.id, 0);
    }
    G.setCapital(n, S.alienSite);
    if (S.owner[S.alienSite] !== n.id) G.setOwner(S.alienSite, n.id, 0);
    n.spawned = true; n.alive = true;
    n.troops = 260000; n.credits = 300000; n.uranium = 8000;
    for (const w of C.WEAPON_ORDER) n.research[w] = true;
    // instant base
    const place = (type, level, ang, dist) => {
      const t = G.nearestOwned(n.id, Math.round(x + Math.cos(ang) * dist), Math.round(y + Math.sin(ang) * dist), 10);
      if (t < 0 || S.structAt.get(t)) return;
      const s2 = G.addStruct(n, type, t, { level, build: 0, ammo: level, ready: level });
      n.levels[type] += level - 1;
    };
    place('city', 4, 0, 0.1); place('city', 3, 1.2, 14); place('city', 3, 3.6, 14);
    place('silo', 3, 0.6, 9); place('silo', 3, 2.6, 9); place('silo', 3, 4.6, 9);
    place('laser', 2, 1.8, 18); place('abm', 2, 5.2, 18); place('sam', 2, 3.0, 20); place('radar', 2, 4.0, 6); place('factory', 2, 5.8, 12); place('aegis', 2, 0.3, 22);
    for (const o of S.nations) if (o && o.alive && o.id !== n.id) { o.wars.add(n.id); n.wars.add(o.id); }
    MP.FX.detonation(x, y, 30, 'Orbital', 'toxic');
    MP.SFX.play('orbital', x, y, 1);
    Game.wire('FLASH', `LANDFALL · THE VOID ARMADA HAS ARRIVED`, cmd ? 'good' : 'bad');
    if (cmd) {
      Game.notify('alien.landed_cmd', { text: 'Landfall. The base is up, every weapon is ready and the orbital platform is charged. Expand, build, and take their world — they will not negotiate, and neither do we.', priority: 3 });
      MP.Render.centerOn(x, y, 4);
    } else Game.notify('alien.landed', { text: 'Landfall confirmed. They are not here to talk. Nobody is safe — and not everyone will fight them.', priority: 3 });
    if (S.defcon > 4) Game.setDefcon(4);
    if (S.defcon > 3) Game.setDefcon(3);
    MP.Render.ping(x, y, [125, 255, 90]);
  };

  // ---------------- per-tick phase logic ----------------
  Game.tick = function (dt) {
    const S = G.S;
    if (!S || S.phase === 'over') return;
    S._tickN = (S._tickN || 0) + 1;
    World.pathBudget = S._tickN % 3 === 0 ? 1 : 0; // new A* searches allowed per tick for trade (warships/transports bypass via retry)
    S.t += dt;
    if (S.phase === 'spawn') {
      S.spawnLeft = S.spawnEnd - S.t;
      while (S.spawnSchedule.length && S.spawnSchedule[0].at <= S.t) {
        const it = S.spawnSchedule.shift();
        const n = S.nations[it.id];
        const t = MP.War.randomSpawnTile(S.rng, n.personality === 'trader' ? 'coast' : n.personality === 'hawk' ? 'deposit' : null);
        if (t >= 0) {
          MP.War.spawnAt(n, t);
          if (n.partner) {
            Game.notify('game.partner_spawned', { name: n.name });
            Game.wire('CABLE', `PARTNER ${n.name} DEPLOYED`, 'good');
            MP.Render.ping(n.capX, n.capY, [62, 230, 255]);
          }
        } else n.alive = false;
      }
      if (S.t >= S.spawnEnd) Game.beginPlay();
    } else if (S.phase === 'play' && S.earthDead) {
      // TOTAL NUCLEAR WINTER: Earth is frozen; only the Moon fights on (and the hour still runs)
      MP.Space.tick(dt);
      Game.tickLunar(dt);
    } else if (S.phase === 'play') {
      MP.Space && MP.Space.tick(dt);
      MP.Resist && MP.Resist.tick(dt);
      MP.Eco.tick(dt);
      MP.War.tick(dt);
      MP.Div.tick(dt);
      G.resolveCapFalls();
      MP.Naval.tick(dt);
      MP.Weapons.tick(dt);
      MP.Emp && MP.Emp.tick(dt);
      G.resolveCapFalls();
      MP.Diplo.tick(dt);
      MP.Weather.tick(dt);
      MP.AI.tick(dt);
      MP.War.tickPockets();
      G.resolveCapFalls();
      if (S.alienId) Game.tickAliens();
      Game.tickRules(dt);
    }
    G.tickSoft();
  };

  Game.beginPlay = function () {
    const S = G.S;
    const p = G.player();
    if (p && !p.spawned && !p.isAlien) {
      const t = MP.War.randomSpawnTile(S.rng);
      if (t >= 0) { MP.War.spawnAt(p, t); Game.toast('Auto-deployed', 'info'); MP.Render.centerOn(p.capX, p.capY, 5); }
    }
    if (S.presetMode) {
      // anyone still landless takes a random free country
      const free = () => G.alive().filter((x) => !x.isPlayer && !x.partner && !x.isAlien && x.tiles > 40);
      for (const n of S.nations) {
        if (!n || n.spawned || n.isAlien || !(n.isPlayer || n.partner)) continue;
        const f = free(); if (!f.length) continue;
        const pickN = f[S.rng.int(Math.min(f.length, 40))];
        Game.takeCountry(n, pickN);
        if (n.isPlayer) Game.toast(`Assigned to ${n.name}`, 'info');
      }
    }
    const pup = S.puppetId ? S.nations[S.puppetId] : null;
    if (pup && !pup.spawned) {
      // not placed: settle it next to the player
      let t = -1;
      for (let k = 0; k < 300 && t < 0; k++) {
        const a = S.rng() * Math.PI * 2, d = 30 + S.rng() * 60;
        const c = Math.round(p.capX + Math.cos(a) * d) + Math.round(p.capY + Math.sin(a) * d) * World.W;
        if (c > 0 && c < World.N && MP.War.validSpawn(c, 12)) t = c;
      }
      if (t < 0) t = MP.War.randomSpawnTile(S.rng);
      if (t >= 0) { MP.War.spawnAt(pup, t); Game.wire('CABLE', `PUPPET-STATE ${pup.name} ESTABLISHED`, 'good'); }
    }
    for (const it of S.spawnSchedule) {
      const n = S.nations[it.id];
      const t = MP.War.randomSpawnTile(S.rng);
      if (t >= 0) MP.War.spawnAt(n, t); else n.alive = false;
    }
    S.spawnSchedule = [];
    for (const n of S.nations) if (n && !n.spawned && !(n.isAlien && !S.alienLanded)) n.alive = false; // the Armada is still in orbit
    for (const n of S.nations) if (n && n.alive && G.has(n, 'spawnSilo')) Game.grantSilo(n);
    S.phase = 'play';
    S.playStart = S.t;
    Game.tut('tut.expand');
    setTimeout(() => G.S === S && Game.tut('tut.attack'), 15000);
    MP.SFX.play('phase');
  };

  // Nuclear-First, Men-Second starts with a silo next to the capital (it still waits for DEFCON 4 and research)
  Game.grantSilo = function (n) {
    const S = G.S, W = World.W;
    if (n.st.silo.length) return;
    for (let r = 3; r < 30; r += 2) for (let k = 0; k < 12; k++) {
      const a = k / 12 * Math.PI * 2, t = Math.round(n.capX + Math.cos(a) * r) + Math.round(n.capY + Math.sin(a) * r) * W;
      if (t < 0 || t >= World.N || S.owner[t] !== n.id) continue;
      const chk = MP.Eco.checkPlace(n, 'silo', t);
      if (chk.ok && !chk.upgrade) { G.addStruct(n, 'silo', chk.tile, { build: 0, buildMax: 0 }); if (n.isPlayer) Game.wire('ADVISOR', 'NUCLEAR-FIRST: A SILO STANDS READY BY THE CAPITAL', 'good'); return; }
    }
  };
  // Partisan War: enemies holding a partisan nation's homeland bleed troops (checked every 10 s, sampled)
  Game.tickPartisans = function () {
    const S = G.S;
    const parts = G.alive().filter((n) => G.has(n, 'partisan'));
    if (!parts.length) return;
    const counts = new Map(), STRIDE = 13;
    // forts a partisan nation built that the enemy now holds work against them: 5x the bleed inside their range
    const turned = [];
    for (const s of S.structs) if (s.type === 'fort' && s.builtBy !== s.owner && S.nations[s.builtBy] && G.has(S.nations[s.builtBy], 'partisan')) turned.push(s);
    for (let t = (S.t * 7) % STRIDE | 0; t < World.N; t += STRIDE) {
      const h = S.home[t], o = S.owner[t];
      if (!h || !o || h === o) continue;
      const p = S.nations[h];
      if (!p || !(p.alive || p.resisting) || !G.has(p, 'partisan') || !(p.wars.has(o) || (p.resisting && S.resist && S.resist.occ === o))) continue;
      let w = 1;
      if (turned.length) { const x = t % World.W, y = (t / World.W) | 0; for (const f of turned) if (f.owner === o && f.builtBy === h) { const r = G.fortRange(S.nations[o], f.level); if (U.dist2(f.x, f.y, x, y) <= r * r) { w = 5; break; } } }
      counts.set(o, (counts.get(o) || 0) + STRIDE * w);
    }
    for (const [o, c] of counts) { const e = S.nations[o]; if (e && e.alive) e.troops = Math.max(0, e.troops - c * 6); }
  };

  // ---------------- nuclear winter: a 10-year event (+10 months per detonation); 30 years = TOTAL NUCLEAR WINTER ----------------
  Game.startWinter = function () {
    const S = G.S;
    if (S.winter) return;
    S.winter = { start: S.t, left: C.WINTER.months, elapsed: 0 };
    Game.wire('FLASH', 'MIDNIGHT — NUCLEAR WINTER. TEN YEARS OF ASH. TROOPS CAN NO LONGER BE REPLACED', 'bad');
    Game.notify('winter.start', { text: 'Midnight. Nuclear winter has begun: ten years of ash, and every further detonation adds ten months. Our troops cannot be replaced. If it reaches thirty years, Earth is lost — only a capital on the Moon would survive it.', priority: 3 });
    MP.SFX.play('winter');
  };
  Game.extendWinter = function (f) { const W = G.S.winter; if (W) W.left += C.WINTER.perHit * (f == null ? 1 : f); };
  Game.winterEstimate = () => { const W = G.S.winter; return W ? W.elapsed + W.left : 0; };
  Game.tickWinter = function (dt) {
    const S = G.S, W = S.winter, m = dt / C.MONTH_SECONDS;
    W.elapsed += m; W.left -= m;
    if (W.elapsed + W.left >= C.WINTER.total) { Game.totalWinter(); return; }
    if (W.left <= 0) {
      S.winter = null; S.clock = C.WINTER.clockAfter;
      Game.wire('FLASH', 'THE NUCLEAR WINTER LIFTS — THE SKY CLEARS', 'good');
      Game.notify('winter.end', { text: 'The ash is settling. The winter is over, and the clock is back at six minutes to midnight.', priority: 2 });
    }
  };
  Game.totalWinter = function () {
    const S = G.S;
    if (S.lunar || S.phase === 'over') return;
    if (S.winter) S.winter.total = true;
    const holders = G.alive().filter((n) => MP.Space && MP.Space.Moon.hasCapital(n));
    Game.wire('FLASH', 'TOTAL NUCLEAR WINTER — EARTH IS LOST', 'bad');
    if (!holders.length) { Game.endMatch('winter'); return; }
    S.lunar = true; S.earthDead = true;
    for (const at of S.attacks) at.done = true;
    S.missiles.length = 0;
    Game.notify('winter.total', { text: 'Thirty years of winter. Earth is lost. The war moves to the Moon: whoever still holds a lunar capital fights on.', priority: 3 });
    if (MP.Render.setView) MP.Render.setView('moon');
    Game.checkLunar();
  };
  // the Moon endgame. Alliances are frozen once Earth is lost, and allies never fight each other on the Moon,
  // so the war is over as soon as no two capital holders are enemies: that alliance rules the Moon.
  Game.checkLunar = function () {
    const S = G.S;
    if (!S.lunar || S.phase === 'over') return;
    const holders = G.alive().filter((n) => MP.Space.Moon.hasCapital(n));
    const p = G.player(), spectator = !p || S.opts.mode === 'watch';
    if (!holders.length) { Game.endMatch('winter'); return; }
    const byPresence = (list) => list.slice().sort((a, b) => MP.Space.Moon.presence(b) - MP.Space.Moon.presence(a));
    if (!spectator && !holders.includes(p)) {
      // no lunar capital of our own (or only a resistance on a frozen Earth): the nation froze with the planet
      const w = byPresence(holders)[0];
      if (!p.alive && S.resist) S.endNote = 'Earth froze, and the resistance froze with it.';
      else if (G.isAllied(p.id, w.id)) S.endNote = `Your ally ${w.name} carries on from the Moon — but our own nation froze with the Earth.`;
      Game.endMatch('lunar_loss', w.id); return;
    }
    const hostile = holders.some((a, i) => holders.some((b, j) => j > i && !G.isAllied(a.id, b.id)));
    if (hostile) return;
    if (holders.length === 1) { Game.endMatch(!spectator && holders[0] === p ? 'lunar' : 'lunar_loss', holders[0].id); return; }
    const w = byPresence(holders)[0];
    S.endBloc = { ids: holders.map((n) => n.id), moon: true };
    Game.endMatch(spectator ? 'lunar_loss' : 'lunar_alliance', w.id);
  };
  // the hour runs out on the Moon: the alliance holding the most lunar sectors wins
  Game.tickLunar = function (dt) {
    const S = G.S;
    if (S.phase !== 'play') return;
    S._ruleT = (S._ruleT || 0) + dt;
    if (S._ruleT < 0.5) return;
    S._ruleT = 0;
    Game.checkLunar();
    if (S.phase !== 'play') return;
    const left = Game.matchLeft(), p0 = G.player(), p = p0 && p0.alive && S.opts.mode !== 'watch' ? p0 : null;
    const holders = G.alive().filter((n) => MP.Space.Moon.hasCapital(n));
    const blocs = Game.blocs(holders), uniq = [];
    for (const n of holders) { const b = blocs.get(n.id); if (!uniq.includes(b)) uniq.push(b); }
    const pres = (b) => { let t = 0; for (const id of b) t += MP.Space.Moon.presence(S.nations[id]); return t; };
    const pB = p ? blocs.get(p.id) : null;
    const largest = () => { let best = null, bt = -1; for (const b of uniq) { const t = pres(b); if (t > bt || (t === bt && b === pB)) { bt = t; best = b; } } return best; };
    for (const mark of [180, 60]) {
      if (left > mark || S.flags['moonWarn' + mark] || !pB) continue;
      S.flags['moonWarn' + mark] = true;
      const best = largest();
      Game.wire('FLASH', best === pB ? `${U.fmtTime(left)} LEFT — YOUR ALLIANCE HOLDS THE MOST OF THE MOON` : `${U.fmtTime(left)} LEFT — ${Game.blocLeader(best).name}${best.size > 1 ? ' AND ITS ALLIES' : ''} HOLD MORE OF THE MOON THAN YOU`, best === pB ? 'good' : 'bad');
    }
    if (left <= 0) {
      const best = largest(), w = Game.blocLeader(best);
      S.endBloc = { ids: Array.from(best), moon: true, sectors: pres(best), mine: pB ? pres(pB) : 0 };
      S.endNote = 'The hour ran out on the Moon: the alliance holding the most lunar sectors takes the war.';
      Game.endMatch(best === pB ? (best.size > 1 ? 'lunar_alliance' : 'lunar') : 'lunar_loss', w.id);
      return;
    }
    S._saveT = (S._saveT || 0) + 0.5;
    if (S._saveT >= 60 && S.opts.mode !== 'watch') { S._saveT = 0; Game.save(true); }
  };

  Game.elapsed = () => (G.S.phase === 'play' || G.S.phase === 'over') ? G.S.t - G.S.playStart : 0;
  Game.matchLeft = () => G.S.matchSeconds - Game.elapsed();
  Game.peaceLeft = () => Math.max(0, G.S.peaceSeconds - Game.elapsed());

  Game.setDefcon = function (d) {
    const S = G.S;
    if (d >= S.defcon) return;
    S.defcon = d;
    Game.notify('defcon.' + d, {});
    Game.wire('FLASH', `DEFCON ${d}`, 'flash');
    MP.SFX.play('defcon');
    MP.HUD && MP.HUD.flashDefcon();
  };

  // ---------------- capital strikes: morale, ruins, rebuild or surrender ----------------
  const CS = C.CAPITAL_STRIKE;
  Game.rebuildCost = (n) => Math.round((CS.rebuildBase + CS.rebuildPerSqrt * Math.sqrt(Math.max(1, n.tiles))) * G.mod(n, 'rebuildCost') / 100) * 100;
  Game.capitalStruck = function (v, byId, w) {
    const S = G.S, a = S.nations[byId];
    if (!v || !v.alive || v.isAlien || v.capital < 0 || S.phase !== 'play') return;
    v.morale = Math.max(G.has(v, 'moraleFloor') ? G.mod(v, 'moraleFloor') : 0, (v.morale == null ? 1 : v.morale) - CS.moraleHit * G.mod(v, 'moraleLoss') * (a ? G.mod(a, 'moraleShock') : 1));
    const missile = w !== 'Orbital';
    if (missile && a && a.alive && !a.isAlien && !G.isAllied(a.id, v.id)) { // nobody surrenders to the Void Armada
      // Honor-First never surrenders on the spot; Nuclear-First nukes add 30% against every doctrine
      let chance = G.has(v, 'capResist') ? 0 : CS.surrender * G.mod(v, 'surrender') * G.mod(a, 'shockAwe');
      if (C.WEAPON[w] && C.WEAPON[w].nuclear && G.has(a, 'nukeSurrender')) chance += G.mod(a, 'nukeSurrender');
      chance = Math.min(0.95, chance);
      if (S.rng() < chance) { Game.surrender(v, a, 'strike'); return; }
    }
    const fresh = !v.capRuin;
    if (fresh) v.capRuin = { deadline: S.t + CS.deadline * G.mod(v, 'rebuildDeadline'), by: byId, rebuildUntil: 0 };
    else { v.capRuin.by = byId; if (v.capRuin.rebuildUntil) { v.capRuin.rebuildUntil = 0; } } // a rebuild under way is wrecked again
    MP.FX && MP.FX.floatText(v.capX, v.capY, 'CAPITAL IN RUINS', [255, 68, 51]);
    Game.wire('FLASH', `${v.name}'S CAPITAL LIES IN RUINS — REBUILD OR SURRENDER`, v.isPlayer ? 'bad' : 'flash');
    if (v.isPlayer) { Game.notify('capital.ruined', { text: `Our capital is in ruins. Rebuild it within ${Math.round(CS.deadline * G.mod(v, 'rebuildDeadline') / 60)} minutes or the government surrenders.`, priority: 3 }); MP.SFX.play('siren'); }
    else if (a && a.isPlayer) Game.notify('capital.ruined_enemy', { text: `Direct hit on the ${v.name} capital. Their government held, for now.`, priority: 2 });
  };
  Game.rebuildCapital = function (n) {
    const S = G.S;
    if (!n || !n.capRuin) return { ok: false, reason: 'Your capital stands' };
    if (n.capRuin.rebuildUntil) return { ok: false, reason: 'Rebuilding already' };
    const c = Game.rebuildCost(n);
    if (n.credits < c) return { ok: false, reason: `Rebuilding costs ${U.fmtK(c)} credits` };
    n.credits -= c;
    n.capRuin.rebuildUntil = S.t + CS.rebuildTime * G.mod(n, 'rebuildSpeed');
    if (n.isPlayer) { MP.SFX.play('build'); Game.wire('ADVISOR', 'CAPITAL REBUILD UNDER WAY', 'good'); }
    return { ok: true, cost: c };
  };
  // the government signs everything over: land, buildings, half its treasury, a quarter of its army
  Game.surrender = function (v, a, why) {
    const S = G.S;
    if (!v || !v.alive || !a || !a.alive || v === a || a.isAlien) return false;
    if (S.winter) { // nuclear winter: the government falls, its land empties, its buildings become remnants
      Game.wire('FLASH', `${v.name} COLLAPSES IN THE WINTER — ITS LAND LIES EMPTY`, v.isPlayer ? 'bad' : 'flash');
      v.surrendered = true; v.capRuin = null;
      G.eliminate(v.id, a.id);
      return true;
    }
    Game.wire('FLASH', `${v.name} SURRENDERS TO ${a.name}`, v.isPlayer ? 'bad' : a.isPlayer ? 'good' : 'flash');
    if (a.isPlayer) { Game.notify('capital.surrender_enemy', { text: `${v.name} has surrendered. Their land and everything on it is ours.`, priority: 3 }); MP.SFX.play('milestone'); S.stats.capitals++; }
    a.credits += v.credits * 0.5; a.uranium += v.uranium * 0.5; a.troops += v.troops * 0.25;
    v.credits = 0; v.troops = 0;
    for (const st of S.structs) if (st.owner === v.id) {
      const arr = v.st[st.type]; const i = arr.indexOf(st); if (i >= 0) arr.splice(i, 1);
      v.levels[st.type] = Math.max(0, (v.levels[st.type] || 0) - st.level);
      st.owner = a.id; st.builtBy = a.id; a.st[st.type].push(st); a.levels[st.type] = (a.levels[st.type] || 0) + st.level;
    }
    S.roadsDirty = true;
    v.capital = -1; v.capRuin = null; v.divs = []; v.surrendered = true;
    for (let t = 0; t < World.N; t++) if (S.owner[t] === v.id) G.setOwner(t, a.id, C.DUG_IN_SECONDS);
    G.eliminate(v.id, a.id);
    return true;
  };
  Game.tickCapitals = function () {
    const S = G.S;
    for (const n of S.nations) {
      if (!n || !n.alive || !n.spawned) continue;
      if (n.morale == null) n.morale = 1;
      if (!n.capRuin) { if (n.morale < 1) n.morale = Math.min(1, n.morale + CS.moraleRegen * G.mod(n, 'rally')); continue; }
      n.morale = Math.max(G.has(n, 'moraleFloor') ? G.mod(n, 'moraleFloor') : 0.15, n.morale - 0.0015);
      const r = n.capRuin;
      if (n.capital < 0) { n.capRuin = null; continue; }          // taken by land: the normal rules apply
      if (r.rebuildUntil && S.t >= r.rebuildUntil && S.t <= r.deadline + 0.5) {
        n.capRuin = null; n.morale = Math.min(1, n.morale + 0.15);
        Game.wire('OSINT', `${n.name} REBUILDS ITS CAPITAL`, n.isPlayer ? 'good' : 'osint');
        if (n.isPlayer) { Game.notify('capital.rebuilt', { text: 'The capital is rebuilt. The government stays in the fight.', priority: 2 }); MP.SFX.play('upgrade'); }
        continue;
      }
      if (S.t >= r.deadline) {
        let to = S.nations[r.by];
        if (!to || !to.alive || to.isAlien || G.isAllied(to.id, n.id)) {
          to = null;
          for (const o of n.wars) { const e = S.nations[o]; if (e && e.alive && !e.isAlien && !G.isAllied(e.id, n.id) && (!to || e.tiles > to.tiles)) to = e; }
        }
        if (to) { Game.surrender(n, to, 'deadline'); continue; }
        n.capRuin = null; // nobody left to surrender to: the government survives
        continue;
      }
      // AI governments rebuild as soon as they can pay for it
      if (!n.isPlayer && !r.rebuildUntil && n.credits >= Game.rebuildCost(n)) Game.rebuildCapital(n);
    }
  };

  Game.tickRules = function (dt) {
    const S = G.S;
    S._capT = (S._capT || 0) + dt;
    if (S._capT >= 1) { S._capT = 0; Game.tickCapitals(); }
    S._partT = (S._partT || 0) + dt;
    if (S._partT >= 10) { S._partT = 0; Game.tickPartisans(); }
    const el = Game.elapsed();
    // clock
    const frozen = S.council.effects.some((e) => e.id === 'testban');
    if (!frozen && !S.winter) S.clock -= C.CLOCK_DRIFT_PER_SEC * dt;
    const clk = S.clock;
    const mark = (k, cond) => { if (cond && !S.flags[k]) { S.flags[k] = true; Game.notify(k, {}); } };
    mark('clock.5min', clk <= 300); mark('clock.2min', clk <= 120); mark('clock.1min', clk <= 60);
    if (clk <= 60 && !S.winter) { S._tick1 = (S._tick1 || 0) + dt; if (S._tick1 >= 1) { S._tick1 = 0; MP.SFX.play('clockTick'); } }
    if (S.winter) { S.clock = 0; Game.tickWinter(dt); if (S.phase === 'over' || S.earthDead) return; }
    else if (clk <= 0) { S.clock = 0; Game.startWinter(); }
    if (el >= C.PROTECT_SECONDS && !S.flags.protectEnd) { S.flags.protectEnd = true; Game.wire('FLASH', 'SPAWN PROTECTION LIFTED · BORDERS ARE OPEN', 'flash'); MP.SFX.play('phase'); }
    // DEFCON
    if (S.opts.nukes !== false) {
      if (S.defcon === 5 && el >= S.peaceSeconds) { Game.setDefcon(4); Game.notify('game.peace_end', {}); Game.tut('tut.research'); }
      if (S.defcon === 4) {
        const big = G.alive().some((n) => n.tiles / S.landTotal >= 0.10);
        if (big || S.firstNuke) Game.setDefcon(3);
      }
      if (S.defcon === 3) {
        const big = G.alive().some((n) => n.tiles / S.landTotal >= 0.25);
        if (big || clk <= 300) Game.setDefcon(2);
      }
      if (S.defcon === 2 && clk <= 120) Game.setDefcon(1);
    }
    S._ruleT = (S._ruleT || 0) + dt;
    if (S._ruleT < 0.5) return;
    S._ruleT = 0;
    MP.War.tickElim();
    // ranks & milestones
    const al = G.alive().sort((a, b) => b.tiles - a.tiles);
    al.forEach((n, i) => { n.rank = i + 1; });
    const p = G.player();
    if (p && p.alive) {
      const pct = 100 * p.tiles / S.landTotal;
      S.stats.peakPct = Math.max(S.stats.peakPct, pct);
      for (const m of C.MILESTONES) if (pct >= m && !S.flags['ms' + m]) {
        S.flags['ms' + m] = true;
        Game.notify('milestone.' + m, {});
        Game.wire('FLASH', `YOU HOLD ${m}% OF THE WORLD`, 'flash');
        MP.SFX.play('milestone');
        if (m === 10 || m === 25) MP.HUD.offerDirective();
      }
      if (p.rank <= 3 && !S.flags.top3 && al.length > 10) { S.flags.top3 = true; Game.notify('rank.top3', {}); }
      if (p.rank === 1 && !S.flags.first && al.length > 5 && el > 60) { S.flags.first = true; Game.notify('rank.first', {}); }
      if (p.credits > 150000 && !S.flags.rich) { S.flags.rich = true; Game.notify('econ.rich', {}); }
      if (p.uCapped && p.uranium >= C.URANIUM_CAP_NO_DEPOSIT - 0.5 && !S.flags.ucap) { S.flags.ucap = true; Game.notify('econ.uranium_capped', {}); }
      if (el > 40 && !S.flags.tutCity && p.levels.city == null) { S.flags.tutCity = true; Game.tut('tut.city'); }
      if (el > 70 && !S.flags.tutDug) { S.flags.tutDug = true; Game.tut('tut.dugin'); }
      if (el > 110 && !S.flags.tutFac && !p.levels.factory) { S.flags.tutFac = true; Game.tut('tut.factory'); }
      if (el > 150 && !S.flags.tutSup) { S.flags.tutSup = true; Game.tut('tut.supply'); }
      if (el > 200 && !S.flags.tutAlly && !(S.opts.party && S.opts.party.length)) { S.flags.tutAlly = true; Game.tut('tut.alliance'); }
      if (el > 240 && !S.flags.tutBoat && p.st.port.length === 0) { S.flags.tutBoat = true; Game.tut('tut.boat'); }
    }
    // ---- victory: alliances pool their land ----
    // a solo nation wins at the win %; an alliance (or team) counts its members together, and any bloc
    // that is not yours reaching the win % ends the match. Your own alliance must take the whole world.
    // A bloc is a chain of alliances — your allies, their allies, and so on — so every nation sits in exactly one,
    // and a nation that lost Earth but lives on from its lunar capital still belongs to its alliance.
    const blocs = Game.blocs();
    const uniq = []; { const seen = new Set(); for (const n of al) { const b = blocs.get(n.id); if (b && !seen.has(b)) { seen.add(b); uniq.push(b); } } }
    const pBloc = p && p.alive ? blocs.get(p.id) || null : null;
    const blocTiles = (set) => { let t = 0; for (const id of set) t += S.nations[id].tiles; return t; };
    const lead = (set) => Game.blocLeader(set);
    if (pBloc) {
      const bt = blocTiles(pBloc);
      S.blocPct = 100 * bt / S.landTotal;
      S.blocSize = pBloc.size;
      if (pBloc.size === 1) { if (100 * p.tiles / S.landTotal >= S.winPct) { Game.endMatch('domination', p.id); return; } }
      else {
        if (S.blocPct >= S.winPct && !S.flags.blocLead) {
          S.flags.blocLead = true;
          Game.wire('FLASH', `YOUR ALLIANCE HOLDS ${Math.round(S.blocPct)}% · VICTORY DEMANDS THE WHOLE WORLD`, 'flash');
          Game.notify('alliance.lead', { text: 'Together we hold the line. Victory still demands every last border.', priority: 1 });
        }
        if (al.every((n) => pBloc.has(n.id))) { Game.endMatch('alliance', lead(pBloc).id); return; }
      }
    }
    for (const bloc of uniq) {
      if (bloc === pBloc) continue;
      if (100 * blocTiles(bloc) / S.landTotal >= S.winPct) {
        const L = lead(bloc);
        Game.wire('FLASH', `${L.name}${bloc.size > 1 ? ' AND ITS ALLIES' : ''} REACH ${S.winPct}% OF THE WORLD`, 'bad');
        Game.endMatch(p && p.alive ? 'overrun' : 'eliminated', L.id); return;
      }
    }
    // the Armada's commander is still in orbit: nothing below can end the match before it lands
    const inOrbit = !!(p && p.alive && !p.spawned && p.isAlien && !S.alienLanded);
    // last standing
    if (al.length <= 1 && !inOrbit) { Game.endMatch(al[0] && al[0].isPlayer ? 'last' : (p && p.alive ? 'last' : 'eliminated'), al[0] ? al[0].id : 0); return; }
    // one alliance (or team) is all that is left
    if (uniq.length === 1 && !pBloc && !inOrbit) { Game.endMatch(p && G.isAllied(p.id, al[0].id) && S.opts.mode === 'teams' ? 'alliance' : 'eliminated', lead(uniq[0]).id); return; }
    // the clock is running out: say plainly who would win on time (the largest alliance bloc, not the largest nation)
    const largest = () => { let best = null, bt = -1; for (const b of uniq) { const t = blocTiles(b); if (t > bt || (t === bt && b === pBloc)) { bt = t; best = b; } } return { best, bt }; };
    const left = Game.matchLeft();
    for (const mark of [180, 60]) {
      if (left > mark || S.flags['timeWarn' + mark] || !pBloc) continue;
      S.flags['timeWarn' + mark] = true;
      const { best, bt } = largest();
      if (best && best !== pBloc) {
        const all = Array.from(best).map((id) => S.nations[id]).sort((a, b) => b.tiles - a.tiles).map((n) => n.name);
        const names = all.length > 4 ? all.slice(0, 4).concat([`${all.length - 4} MORE`]) : all;
        const pct = U.fmtPct(100 * bt / S.landTotal), mine = U.fmtPct(100 * blocTiles(pBloc) / S.landTotal);
        Game.wire('FLASH', `${U.fmtTime(left)} LEFT — ${names.join(' + ')} HOLD ${pct} TOGETHER, MORE THAN YOUR ${mine}`, 'bad');
        Game.notify('time.bloc', { text: `${U.fmtTime(left)} left. When time runs out, the largest alliance wins — and ${names.join(', ')} hold ${pct} together, more than our ${mine}. Break their alliance, take their land, or find allies.`, priority: 3 });
      }
    }
    if (left <= 0) {
      // the largest bloc (a chain of allies) holds the field when the hour runs out
      const { best, bt } = largest();
      const win = !!pBloc && best === pBloc;
      S.endBloc = best ? { ids: Array.from(best), pct: 100 * bt / S.landTotal, mine: pBloc ? 100 * blocTiles(pBloc) / S.landTotal : 0 } : null;
      Game.endMatch(win ? 'timeout_win' : (p && p.alive ? 'timeout_loss' : 'eliminated'), best ? lead(best).id : 0); return;
    }
    // autosave
    S._saveT = (S._saveT || 0) + 0.5;
    if (S._saveT >= 60 && S.opts.mode !== 'watch') { S._saveT = 0; Game.save(true); }
  };

  // alliance blocs: chains of alliances (your allies, their allies, and so on) plus teams. Every nation in `list`
  // (default: every living nation) is in exactly one bloc; the result maps nation id -> its bloc (a shared Set).
  Game.blocs = function (list) {
    const S = G.S, nations = list || G.alive(), inList = new Set(nations.map((n) => n.id)), of = new Map(), byTeam = new Map();
    for (const n of nations) if (n.team) { if (!byTeam.has(n.team)) byTeam.set(n.team, []); byTeam.get(n.team).push(n); }
    for (const n of nations) {
      if (of.has(n.id)) continue;
      const set = new Set([n.id]), q = [n];
      of.set(n.id, set);
      const link = (m) => { if (m && inList.has(m.id) && !of.has(m.id)) { set.add(m.id); of.set(m.id, set); q.push(m); } };
      while (q.length) {
        const a = q.pop();
        for (const id of a.allies) link(S.nations[id]);
        if (a.team) for (const m of byTeam.get(a.team)) link(m);
      }
    }
    return of;
  };
  Game.blocOf = (n) => Game.blocs().get(n.id) || new Set([n.id]);
  // the nation that leads a bloc: its largest member (Moon presence breaks ties once Earth is gone)
  Game.blocLeader = function (set) {
    const S = G.S; let b = null, bs = -1;
    for (const id of set) { const m = S.nations[id]; const sc = m.tiles + (MP.Space ? MP.Space.Moon.presence(m) * 0.001 : 0); if (sc > bs) { bs = sc; b = m; } }
    return b;
  };

  // ---------------- ending ----------------
  Game.ENDINGS = {
    domination: { title: 'DOMINATION', win: true, line: 'end.victory', desc: 'You held the world. Nobody had the uranium to argue.' },
    last: { title: 'LAST STANDING', win: true, line: 'end.victory', desc: 'Every other flag came down. Yours is the only one left on the wire.' },
    timeout_win: { title: 'TIMEKEEPER', win: true, line: 'end.timeout_win', desc: 'When the hour ran out, you and your allies held more of the world than any other alliance.' },
    alliance: { title: 'COALITION', win: true, line: 'end.alliance_win', desc: 'Every surviving nation answers to your alliance.' },
    council: { title: 'MIDNIGHT ACCORD', win: null, line: 'end.council', desc: 'The Council ended the war on paper. The largest alliance signs first.' },
    winter: { title: 'TOTAL NUCLEAR WINTER', win: false, line: 'end.winter', desc: 'Thirty years of ash, and no flag left on the Moon. There is no winner.' },
    lunar: { title: 'LUNAR SOVEREIGN', win: true, line: 'end.victory', desc: 'Earth froze under thirty years of ash. Your capital on the Moon carried the nation through.' },
    lunar_alliance: { title: 'LUNAR COALITION', win: true, line: 'end.alliance_win', desc: 'Earth froze under thirty years of ash. You and your allies hold every capital left on the Moon.' },
    lunar_loss: { title: 'MOONFALL', win: false, line: 'end.defeat', desc: 'Earth froze, and another flag rules the Moon.' },
    eliminated: { title: 'FALLEN', win: false, line: 'end.defeat', desc: 'Your nation has been erased from the map.' },
    overrun: { title: 'OUTPACED', win: false, line: 'end.defeat', desc: 'Another power — and its allies — claimed the world first.' },
    timeout_loss: { title: 'OUTLASTED', win: false, line: 'end.timeout_loss', desc: 'You survived the hour — but when time ran out, another alliance held more of the world than yours.' },
    resign: { title: 'WITHDRAWAL', win: false, line: 'end.resign', desc: 'You signed the instrument of surrender.' },
    surrender: { title: 'CAPITULATION', win: false, line: 'end.defeat', desc: 'A missile found your capital, and your government signed the surrender.' },
    observed: { title: 'THE WAR IS DECIDED', win: null, line: 'end.observed', desc: 'You watched it from the gallery. The world has its answer.' },
  };

  Game.endMatch = function (kind, winnerId) {
    const S = G.S;
    if (!S || S.phase === 'over') return;
    S.phase = 'over';
    const p = G.player();
    const al = G.alive().sort((a, b) => b.tiles - a.tiles);
    // the Council's accord: the largest alliance signs first, so you win if your bloc holds the most land
    if (kind === 'council' && al.length) {
      const blocs = Game.blocs(), seen = new Set(); let best = null, bt = -1;
      const pB = p && p.alive ? blocs.get(p.id) : null;
      for (const n of al) { const b = blocs.get(n.id); if (seen.has(b)) continue; seen.add(b); let t = 0; for (const id of b) t += S.nations[id].tiles; if (t > bt || (t === bt && b === pB)) { bt = t; best = b; } }
      S.endBloc = { ids: Array.from(best), pct: 100 * bt / S.landTotal, mine: 0 };
      if (pB) { let t = 0; for (const id of pB) t += S.nations[id].tiles; S.endBloc.mine = 100 * t / S.landTotal; }
      S.councilWin = !!pB && best === pB;
      winnerId = winnerId || Game.blocLeader(best).id;
    }
    // spectators (watch mode, or watching on after you fell) get the result, not a defeat screen
    const already = !!S.recorded;
    if (S.opts.mode === 'watch' && kind !== 'winter') kind = 'observed';
    // you commanded the Void Armada
    if (p && p.isAlien && !S.endNote && kind !== 'resign' && kind !== 'observed') {
      const won = Game.ENDINGS[kind].win || (kind === 'council' && S.councilWin);
      S.endNote = won ? 'Earth belongs to the Void Armada.' : kind === 'winter' ? 'The world burned before the Armada could take it.' : 'Earth held. The Armada will not be coming back.';
    }
    // the war ended while your resistance was still in the field
    if (kind === 'eliminated' && p && !p.alive && S.resist && !S.endNote) S.endNote = 'Your resistance was still in the field when the war was decided.';
    let win = Game.ENDINGS[kind].win;
    if (kind === 'council') win = !!S.councilWin;
    S.ending = kind; S.won = !!win;
    S.winner = winnerId || (al[0] ? al[0].id : 0);
    Game.notify(Game.ENDINGS[kind].line, {});
    MP.SFX.play(kind === 'winter' ? 'winter' : win ? 'victory' : 'defeat');
    MP.SFX.stopAmbient();
    Game.clearSave();
    const cc = document.getElementById('h-council'); if (cc) cc.style.display = 'none';
    const result = MP.Menu ? MP.Menu.recordMatch(S, kind, !!win) : null;
    setTimeout(() => MP.HUD.showEnd(kind, !!win, already ? null : result), kind === 'winter' ? 2600 : 900);
  };

  Game.resign = function () {
    const S = G.S;
    if (!S || S.phase === 'over') return;
    if (S.opts.mode === 'watch') { Game.quitToMenu(); return; }
    Game.endMatch('resign');
  };

  Game.quitToMenu = function () {
    Game.running = false;
    MP.SFX.stopAmbient();
    MP.HUD.stopMatch();
    MP.Menu.show();
  };

  Game.setPaused = function (v) {
    Game.paused = v;
    MP.HUD.syncSpeed();
    if (v) { Game.notify('game.paused', {}); if (G.S && G.S.phase === 'play' && G.S.opts.mode !== 'watch') Game.save(true); }
  };
  Game.setSpeed = function (s) {
    Game.speed = s; Game.paused = false;
    MP.HUD.syncSpeed();
    Game.notify('game.speed', { speed: s + '×' });
  };

  // ---------------- save / resume (IndexedDB, localStorage fallback) ----------------
  const DB = 'midnight-protocol', STORE = 'saves';
  function idb() {
    return new Promise((res, rej) => {
      try {
        const rq = indexedDB.open(DB, 1);
        rq.onupgradeneeded = () => rq.result.createObjectStore(STORE);
        rq.onsuccess = () => res(rq.result);
        rq.onerror = () => rej(rq.error);
      } catch (e) { rej(e); }
    });
  }
  async function put(key, val) {
    try {
      const db = await idb();
      await new Promise((res, rej) => { const tx = db.transaction(STORE, 'readwrite'); tx.objectStore(STORE).put(val, key); tx.oncomplete = res; tx.onerror = () => rej(tx.error); });
      return true;
    } catch (e) {
      try { localStorage.setItem('mp.save.' + key, JSON.stringify(val)); return true; } catch (e2) { return false; }
    }
  }
  async function get(key) {
    try {
      const db = await idb();
      return await new Promise((res, rej) => { const tx = db.transaction(STORE, 'readonly'); const rq = tx.objectStore(STORE).get(key); rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error); });
    } catch (e) {
      try { return JSON.parse(localStorage.getItem('mp.save.' + key) || 'null'); } catch (e2) { return null; }
    }
  }
  Game.kvPut = put; Game.kvGet = get; // shared with the profile save-file link
  async function del(key) {
    try { const db = await idb(); const tx = db.transaction(STORE, 'readwrite'); tx.objectStore(STORE).delete(key); } catch (e) { /* ignore */ }
    try { localStorage.removeItem('mp.save.' + key); } catch (e) { /* ignore */ }
  }

  Game.serialize = function () {
    const S = G.S;
    const soft = new Uint8Array(World.N);
    for (let i = 0; i < World.N; i++) { const r = S.softUntil[i] - S.t; soft[i] = r > 0 ? Math.min(255, Math.ceil(r)) : 0; }
    const nations = S.nations.map((n) => n && {
      id: n.id, name: n.name, flag: n.flag, color: n.color, isPlayer: n.isPlayer, isBot: n.isBot, team: n.team, partner: n.partner,
      personality: n.personality, difficulty: n.difficulty, doctrine: n.doctrine, directives: n.directives, pattern: n.pattern,
      missileStyle: n.missileStyle, detonation: n.detonation, alive: n.alive, spawned: n.spawned, capital: n.capital,
      troops: n.troops, credits: n.credits, uranium: n.uranium, research: n.research, researching: n.researching,
      allies: Array.from(n.allies), truces: Array.from(n.truces.entries()).map(([k, v]) => [k, v - S.t]), embargo: Array.from(n.embargo), wars: Array.from(n.wars),
      traitorUntil: n.traitorUntil - S.t, launches: n.launches, orbitalReady: n.orbitalReady - S.t, launchBanUntil: n.launchBanUntil - S.t,
      stats: n.stats, eliminatedBy: n.eliminatedBy, incomeAvg: n.incomeAvg,
      puppet: !!n.puppet, isAlien: !!n.isAlien, country: n.country || 0, skills: n.skills || [], donations: n.donations || 0, giftedT: n.giftedT || 0, giftedC: n.giftedC || 0, targetId: n.targetId || 0,
      grudge: n.ai ? Array.from(n.ai.grudge.entries()) : [],
      space: n.space ? { sats: n.space.sats, orbitals: n.space.orbitals.map((o) => ({ id: o.id, lon0: o.lon0, born: o.born - S.t })), nextOrb: n.space.nextOrb } : null, earthLost: !!n.earthLost, resisting: !!n.resisting, risen: n.risen || null,
      capitalFallen: !!n.capitalFallen, morale: n.morale == null ? 1 : n.morale, capRuin: n.capRuin ? { left: n.capRuin.deadline - S.t, by: n.capRuin.by, reb: n.capRuin.rebuildUntil ? n.capRuin.rebuildUntil - S.t : 0 } : null,
    });
    return {
      v: 1, savedAt: Date.now(), opts: S.opts, seed: S.seed, rngState: S.rng.state(), t: S.t, phase: S.phase, playStart: S.playStart, spawnEnd: S.spawnEnd,
      matchSeconds: S.matchSeconds, peaceSeconds: S.peaceSeconds, winPct: S.winPct, clock: S.clock, defcon: S.defcon, firstNuke: S.firstNuke,
      owner: U.rleEncode(S.owner), soft: U.rleEncode(soft), home: U.rleEncode(S.home), prevOwner: U.rleEncode(S.prevOwner), nations,
      puppetId: S.puppetId || 0, ghostForts: Array.from(S.ghostForts.entries()), inverseForts: Array.from(S.inverseForts.entries()),
      winter: S.winter || null, remnants: S.remnants ? Array.from(S.remnants.entries()) : [], lunar: !!S.lunar, earthDead: !!S.earthDead,
      moon: MP.Space ? MP.Space.Moon.serialize() : null, resist: MP.Resist ? MP.Resist.serialize() : null,
      alien: S.alienId ? { grace: S.alienGrace, site: S.alienSite, landed: !!S.alienLanded, revealed: !!S.alienRevealed, chosen: !!S.alienChosen } : null, presetMode: !!S.presetMode,
      structs: S.structs.map((s) => ({ id: s.id, type: s.type, owner: s.owner, tile: s.tile, level: s.level, build: s.build, buildMax: s.buildMax,
        disabledUntil: s.disabledUntil - S.t, ammo: s.ammo, reload: s.reload, ready: s.ready, siloT: s.siloT, depositTile: s.depositTile, aim: s.aim, prio: s.prio, mode: s.mode })),
      attacks: S.attacks.filter((a) => !a.done).map((a) => ({ from: a.from, to: a.to, troops: a.troops })),
      ships: S.ships.filter((s) => s.kind !== 'trade').map((s) => ({ kind: s.kind, owner: s.owner, x: s.x, y: s.y, hp: s.hp, maxHp: s.maxHp, troops: s.troops,
        landing: s.landing, target: s.target, fuel: s.fuel, state: s.state === 'building' ? 'building' : 'patrol', build: s.build, buildMax: s.buildMax,
        patrolX: s.patrolX, patrolY: s.patrolY, portTile: s.port ? s.port.tile : -1 })),
      missiles: S.missiles.map((m) => Object.assign({}, m)),
      fallout: S.fallout.map((f) => ({ x: f.x, y: f.y, r: f.r, until: f.until - S.t })),
      storms: S.storms.map((s) => Object.assign({}, s, { born: s.born - S.t })),
      council: { next: S.council.next, effects: S.council.effects.map((e) => Object.assign({}, e, { until: e.until - S.t })) },
      relations: Array.from(S.relations), relN: S.relN, wire: S.wire.slice(-25).map((w) => Object.assign({}, w, { t: w.t - S.t })),
      stats: S.stats, flags: S.flags, nextStructId: S.nextStructId,
      camera: MP.Render.getCamera(),
    };
  };

  Game.save = async function (quiet) {
    const S = G.S;
    if (!S || S.phase === 'over' || S.opts.mode === 'watch') return false;
    let data;
    try { data = Game.serialize(); } catch (e) { console.error('[save]', e); return false; }
    const ok = await put('auto', data);
    if (!quiet || !ok) MP.HUD && MP.HUD.savedIndicator(ok);
    if (!quiet) Game.notify('game.saved', {});
    return ok;
  };
  Game.hasSave = async function () { const d = await get('auto'); return d && d.v === 1 ? d : null; };
  Game.clearSave = function () { del('auto'); };

  Game.load = async function () {
    let d = null;
    try { d = await get('auto'); } catch (e) { d = null; }
    if (!d || d.v !== 1) return false;
    try { return Game.loadData(d); } catch (e) {
      // a save from an older/newer build that no longer fits: discard it instead of breaking the game
      console.error('[load]', e);
      Game.clearSave();
      MP.HUD && MP.HUD.toast('That save is from an incompatible build and was discarded', 'bad');
      Game.running = false;
      MP.Menu && MP.Menu.show();
      return false;
    }
  };
  Game.loadData = function (d) {
    Game.normalizeOpts(d.opts);
    const S = G.create(d.opts);
    for (const dep of World.deposits) { dep.plant = null; dep.owner = 0; }
    S.rng.setState(d.rngState);
    S.t = d.t; S.phase = d.phase === 'spawn' ? 'play' : d.phase; S.playStart = d.playStart != null ? d.playStart : d.t; S.spawnEnd = d.spawnEnd;
    S.matchSeconds = d.matchSeconds; S.peaceSeconds = d.peaceSeconds; S.winPct = d.winPct; S.clock = d.clock; S.defcon = d.defcon; S.firstNuke = d.firstNuke;
    S.spawnSchedule = [];
    for (const nd of d.nations) {
      if (!nd) continue;
      const n = G.addNation({ name: nd.name, flag: nd.flag, color: nd.color, isPlayer: nd.isPlayer, isBot: nd.isBot, team: nd.team, partner: nd.partner, puppet: !!nd.puppet, skills: nd.skills || [],
        personality: nd.personality, difficulty: nd.difficulty, doctrine: nd.doctrine, directives: nd.directives || [], pattern: nd.pattern,
        missileStyle: nd.missileStyle, detonation: nd.detonation });
      n.alive = nd.alive; n.spawned = nd.spawned; n.troops = nd.troops; n.credits = nd.credits; n.uranium = nd.uranium;
      n.research = nd.research || {}; n.researching = nd.researching; n.allies = new Set(nd.allies); n.embargo = new Set(nd.embargo); n.wars = new Set(nd.wars);
      n.truces = new Map(nd.truces.map(([k, v]) => [k, v + S.t]));
      n.traitorUntil = nd.traitorUntil + S.t; n.launches = nd.launches; n.orbitalReady = nd.orbitalReady + S.t; n.launchBanUntil = nd.launchBanUntil + S.t;
      n.stats = nd.stats; n.eliminatedBy = nd.eliminatedBy; n.incomeAvg = nd.incomeAvg || C.BASE_INCOME;
      n.donations = nd.donations || 0; n.giftedT = nd.giftedT || 0; n.giftedC = nd.giftedC || 0; n.targetId = nd.targetId || 0;
      n.country = nd.country || 0;
      n.capitalFallen = !!nd.capitalFallen; n.morale = nd.morale == null ? 1 : nd.morale;
      if (nd.space) n.space = { sats: nd.space.sats, orbitals: nd.space.orbitals.map((o) => ({ id: o.id, lon0: o.lon0, born: o.born + S.t })), nextOrb: nd.space.nextOrb };
      n.earthLost = !!nd.earthLost; n.resisting = !!nd.resisting; n.risen = nd.risen || null;
      if (nd.capRuin) n.capRuin = { deadline: S.t + nd.capRuin.left, by: nd.capRuin.by, rebuildUntil: nd.capRuin.reb ? S.t + nd.capRuin.reb : 0 };
      if (nd.isAlien) { n.isAlien = true; Game.alienMods(n); S.alienId = n.id; }
      if (!n.isPlayer) { MP.AI.init(n); n.ai.grudge = new Map(nd.grudge || []); }
    }
    G.initRelations();
    if (d.relN === S.relN) S.relations.set(d.relations);
    S.puppetId = d.puppetId || 0;
    S.presetMode = !!d.presetMode;
    if (d.alien) { S.alienGrace = d.alien.grace; S.alienSite = d.alien.site; S.alienLanded = d.alien.landed; S.alienRevealed = d.alien.revealed; S.alienChosen = !!d.alien.chosen; }
    if (d.home) S.home.set(U.rleDecode(d.home, World.N));
    if (d.prevOwner) S.prevOwner.set(U.rleDecode(d.prevOwner, World.N));
    if (d.ghostForts) S.ghostForts = new Map(d.ghostForts);
    if (d.inverseForts) S.inverseForts = new Map(d.inverseForts);
    S.winter = d.winter || null; S.lunar = !!d.lunar; S.earthDead = !!d.earthDead;
    if (d.remnants && d.remnants.length) S.remnants = new Map(d.remnants);
    if (d.moon && MP.Space) MP.Space.Moon.load(d.moon);
    if (d.resist) S.resist = d.resist;
    const owner = U.rleDecode(d.owner, World.N);
    const soft = U.rleDecode(d.soft, World.N);
    for (let t = 0; t < World.N; t++) if (owner[t]) G.setOwner(t, owner[t], soft[t] || 0);
    for (const nd of d.nations) if (nd && nd.capital >= 0) G.setCapital(S.nations[nd.id], nd.capital);
    for (const sd of d.structs) {
      const n = S.nations[sd.owner];
      if (!n) continue;
      const s = G.addStruct(n, sd.type, sd.tile, { depositTile: sd.depositTile });
      n.levels[sd.type] += sd.level - 1;
      Object.assign(s, { level: sd.level, build: sd.build, buildMax: sd.buildMax, disabledUntil: sd.disabledUntil + S.t, ammo: sd.ammo, reload: sd.reload, ready: sd.ready, siloT: sd.siloT, aim: sd.aim, prio: sd.prio, mode: sd.mode });
    }
    S.nextStructId = Math.max(S.nextStructId, d.nextStructId || 0);
    for (const a of d.attacks) { const n = S.nations[a.from]; if (n && n.alive) { n.troops += a.troops; MP.War.launch(a.from, a.to, a.troops); } }
    for (const sd of d.ships) {
      const n = S.nations[sd.owner];
      if (!n || !n.alive) continue;
      if (sd.kind === 'warship') {
        const port = n.st.port.find((p) => p.tile === sd.portTile) || n.st.port[0];
        if (!port) continue;
        const sh = MP.Naval.spawnWarship(n, port, [sd.patrolX, sd.patrolY], sd.build || 0);
        Object.assign(sh, { x: sd.x, y: sd.y, hp: sd.hp, maxHp: sd.maxHp, fuel: sd.fuel, state: sd.state });
      } else if (sd.kind === 'transport') {
        const path = World.seaPath(sd.x, sd.y, sd.landing % World.W, (sd.landing / World.W) | 0);
        if (!path) { n.troops += sd.troops; continue; }
        path.push([sd.landing % World.W, (sd.landing / World.W) | 0]);
        S.ships.push({ id: 900000 + S.ships.length, kind: 'transport', owner: n.id, x: sd.x, y: sd.y, path, pi: 0, speed: C.TRANSPORT.speed * 2.2, hp: sd.hp, maxHp: sd.maxHp,
          troops: sd.troops, landing: sd.landing, target: sd.target, ang: 0, born: S.t });
      }
    }
    S.missiles = d.missiles || [];
    S.fallout = d.fallout.map((f) => Object.assign(f, { until: f.until + S.t, born: S.t }));
    S.storms = d.storms.map((s) => Object.assign(s, { born: s.born + S.t }));
    S.council.next = d.council.next; S.council.effects = d.council.effects.map((e) => Object.assign(e, { until: e.until + S.t }));
    S.stats = d.stats; S.flags = d.flags;
    Game.running = true; Game.paused = true; Game.speed = 1;
    MP.Render.resetMatch();
    MP.Render.redrawAll(); // land assigned during setup/restore must be painted
    MP.HUD.startMatch();
    for (const w of d.wire) { w.t += S.t; S.wire.push(w); MP.HUD.pushWire(w); }
    MP.Advisor && MP.Advisor.reset();
    MP.Advisor && MP.Advisor.setMode('game');
    if (d.camera) MP.Render.setCamera(d.camera);
    MP.HUD.syncSpeed();
    MP.SFX.startAmbient();
    Game.notify('game.loaded', {});
    Game.wire('FLASH', 'SESSION RESTORED · PAUSED', 'flash');
    return true;
  };
})();
