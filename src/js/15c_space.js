/* MIDNIGHT PROTOCOL — space: the space program (stations, landing pads, rockets and re-entry boosters), satellites,
   orbital weapons that wait in orbit and align before they strike, and the Moon (sectors to plant flags on, lunar
   buildings, a lunar capital, battles, and the lunar endgame after a TOTAL NUCLEAR WINTER). */
(function () {
  'use strict';
  const MP = window.MP, U = MP.U, C = MP.CONFIG, World = MP.World, G = MP.G;
  const Sp = (MP.Space = {});
  const Moon = (Sp.Moon = {});
  const SP = C.SPACE, MO = C.MOON;

  const sp = (n) => n.space || (n.space = { sats: 0, orbitals: [], nextOrb: 1 });
  Sp.of = sp;

  // ---------------- launches ----------------
  Sp.payloadCost = (kind) => (kind === 'orbital' ? C.WEAPON.Orbital.cost : SP.payload[kind]);
  // rocket + payload; a re-entry rocket parked on a landing pad makes the whole launch 50% cheaper
  Sp.launchCost = function (n, kind, reuse) {
    const r = SP.rocket, p = Sp.payloadCost(kind), m = reuse ? SP.reuse : 1;
    return { credits: Math.round((r[0] + p[0]) * m), u: Math.round((r[1] + p[1]) * m) };
  };
  Sp.source = function (n) {
    const S = G.S;
    for (const p of n.st.pad) if (G.isActive(p) && (p.parked || 0) > 0) return { pad: p, reuse: true };
    for (const s of n.st.station) if (G.isActive(s) && (s.rocketAt || 0) <= S.t) return { station: s, reuse: false };
    return null;
  };
  Sp.nextRocketIn = function (n) {
    const S = G.S;
    let best = 1e9;
    for (const s of n.st.station) if (G.isActive(s)) best = Math.min(best, Math.max(0, (s.rocketAt || 0) - S.t));
    return best;
  };
  Sp.canLaunch = function (n, kind) {
    const S = G.S;
    if (!n.research.Space) return { ok: false, reason: 'Research the Space Program first' };
    if (!n.st.station.some((s) => G.isActive(s))) return { ok: false, reason: 'Build a Space Station (P)' };
    if (kind === 'orbital' && !n.research.Orbital) return { ok: false, reason: 'Research the Orbital weapon in the arsenal first' };
    if (kind === 'orbital' && S.defcon > C.WEAPON.Orbital.defcon) return { ok: false, reason: 'Orbital weapons wait for DEFCON ' + C.WEAPON.Orbital.defcon };
    const src = Sp.source(n);
    if (!src) return { ok: false, reason: 'No rocket ready — next in ' + Math.ceil(Sp.nextRocketIn(n)) + 's' };
    const cost = Sp.launchCost(n, kind, src.reuse);
    if (n.credits < cost.credits) return { ok: false, reason: 'Not enough credits (' + U.fmtK(cost.credits) + ')' };
    if (n.uranium < cost.u) return { ok: false, reason: 'Not enough uranium (' + cost.u + ')' };
    if (kind === 'expedition' && n.troops < SP.expeditionTroops + 1000) return { ok: false, reason: 'Not enough troops to send ' + U.fmtK(SP.expeditionTroops) };
    return { ok: true, cost, src };
  };
  Sp.launch = function (n, kind, sector) {
    const S = G.S, chk = Sp.canLaunch(n, kind);
    if (!chk.ok) return chk;
    n.credits -= chk.cost.credits; n.uranium -= chk.cost.u;
    const src = chk.src, from = src.pad || src.station;
    if (src.pad) src.pad.parked--;
    else src.station.rocketAt = S.t + SP.rocketBuild / Math.max(1, src.station.level);
    // re-entry: a landing pad with room catches the booster after the payload is delivered
    const pad = n.st.pad.find((p) => G.isActive(p) && (p.parked || 0) + (p.inbound || 0) < p.level);
    if (pad) pad.inbound = (pad.inbound || 0) + 1;
    const troops = kind === 'expedition' ? SP.expeditionTroops : 0;
    n.troops -= troops;
    S.rockets = S.rockets || [];
    S._rocketId = (S._rocketId || 0) + 1;
    S.rockets.push({ id: S._rocketId, owner: n.id, kind, x: from.x + 0.5, y: from.y + 0.5, t0: S.t, T: kind === 'expedition' ? SP.moonFlight : SP.flight,
      pad: pad ? pad.id : 0, sector: sector != null ? sector : -1, troops, stage: 'up' });
    if (n.isPlayer) {
      MP.SFX.play('launch', from.x, from.y);
      MP.Game.wire('ADVISOR', { satellite: 'ROCKET AWAY — SATELLITE TO ORBIT', orbital: 'ROCKET AWAY — ORBITAL WEAPON TO ORBIT', expedition: 'ROCKET AWAY — EXPEDITION TO THE MOON' }[kind] + (src.reuse ? ' (RE-ENTRY ROCKET)' : ''), 'good');
    }
    return { ok: true, cost: chk.cost, reuse: src.reuse };
  };

  function arrive(n, r) {
    const S = G.S;
    if (!n || !n.alive) return;
    const s = sp(n);
    if (r.kind === 'satellite') {
      s.sats++;
      if (n.isPlayer) MP.Game.notify('space.sat', { text: `Satellite in orbit. Priority targets with the best odds now show on the map while you aim.`, priority: 2 });
    } else if (r.kind === 'orbital') {
      s.orbitals.push({ id: s.nextOrb++, lon0: S.rng() * 360, born: S.t });
      if (n.isPlayer) MP.Game.notify('space.orbital', { text: `Orbital weapon in orbit. Press O and pick a target — it will align, then descend.`, priority: 2 });
    } else if (r.kind === 'expedition') Moon.land(n, r.sector, r.troops);
  }

  // ---------------- orbital weapons ----------------
  Sp.orbLon = (o) => ((o.lon0 + (G.S.t - o.born) * 4) % 360 + 360) % 360 - 180;
  Sp.readyOrbital = (n) => (n.space ? n.space.orbitals.find((o) => !o.aim) : null);
  // the warhead fires its thrusters to line up over the target; the further round the orbit, the longer it takes
  Sp.alignTime = function (o, x, y) {
    const [lon] = World.toLonLat(x, y);
    let d = Math.abs(lon - Sp.orbLon(o)); if (d > 180) d = 360 - d;
    return SP.align[0] + SP.align[1] * d / 180;
  };

  // ---------------- per tick ----------------
  Sp.tick = function (dt) {
    const S = G.S;
    S.rockets = S.rockets || [];
    for (let i = S.rockets.length - 1; i >= 0; i--) {
      const r = S.rockets[i], n = S.nations[r.owner];
      if (S.t - r.t0 < r.T) continue;
      if (r.stage === 'up') {
        arrive(n, r);
        if (r.pad) { r.stage = 'down'; r.t0 = S.t; r.T = SP.returnT; } else S.rockets.splice(i, 1);
      } else {
        const pad = S.structs.find((s) => s.id === r.pad);
        if (pad && pad.owner === r.owner) {
          pad.inbound = Math.max(0, (pad.inbound || 0) - 1); pad.parked = (pad.parked || 0) + 1;
          if (n && n.isPlayer) MP.Game.wire('ADVISOR', 'BOOSTER LANDED — A RE-ENTRY ROCKET IS READY (50% CHEAPER LAUNCH)', 'good');
        }
        S.rockets.splice(i, 1);
      }
    }
    for (const n of S.nations) {
      if (!n || !n.space || !n.space.orbitals.length) continue;
      for (let i = n.space.orbitals.length - 1; i >= 0; i--) {
        const o = n.space.orbitals[i];
        if (o.aim && S.t >= o.aim.at) { n.space.orbitals.splice(i, 1); MP.Weapons.dropOrbital(n, o); }
      }
    }
    S._moonT = (S._moonT || 0) + dt;
    if (S._moonT >= 1) { S._moonT = 0; Moon.tick(); }
  };

  // ---------------- satellite intel: priority targets with the best odds ----------------
  const VALUE = { silo: 5, station: 5, city: 3, enrich: 3, factory: 2, drone: 2, hub: 2, port: 1.5 };
  let intelCache = null, intelT = -1, intelW = '';
  Sp.priorityTargets = function (p, w) {
    const S = G.S;
    if (!p || !p.space || !p.space.sats) return [];
    w = w || 'ICBM';
    if (intelCache && S.t - intelT < 2 && intelW === w) return intelCache;
    const defs = S.structs.filter((s) => C.DEFENSE[s.type] && C.DEFENSE[s.type].vs && C.DEFENSE[s.type].vs[w] && G.isActive(s));
    const out = [];
    const consider = (owner, x, y, value, label) => {
      if (owner === p.id || G.isAllied(owner, p.id)) return;
      let survive = 1;
      for (const s of defs) {
        if (s.owner !== owner && !G.isAllied(s.owner, owner)) continue;
        const dd = C.DEFENSE[s.type];
        if (U.dist2(s.x, s.y, x, y) > dd.range * dd.range) continue;
        survive *= Math.pow(1 - Math.min(0.95, dd.vs[w]), s.level);
      }
      out.push({ x, y, odds: survive, score: value * (0.25 + survive), label });
    };
    for (const s of S.structs) { const v = VALUE[s.type]; if (v && s.owner && G.isActive(s)) consider(s.owner, s.x + 0.5, s.y + 0.5, v * (1 + 0.2 * (s.level - 1)), C.BUILD[s.type].name); }
    for (const n of S.nations) if (n && n.alive && n.capital >= 0 && n !== p) consider(n.id, n.capX + 0.5, n.capY + 0.5, 6, n.name + ' CAPITAL');
    out.sort((a, b) => b.score - a.score);
    intelCache = out.slice(0, 14); intelT = S.t; intelW = w;
    return intelCache;
  };

  // ---------------- AI ----------------
  function placeNear(n, type) {
    const S = G.S, W = World.W;
    for (let r = 4; r < 40; r += 3) for (let k = 0; k < 10; k++) {
      const a = k / 10 * Math.PI * 2, t = Math.round(n.capX + Math.cos(a) * r) + Math.round(n.capY + Math.sin(a) * r) * W;
      if (t < 0 || t >= World.N || S.owner[t] !== n.id) continue;
      const chk = MP.Eco.checkPlace(n, type, t);
      if (chk.ok && !chk.upgrade && MP.Eco.canAfford(n, type)) return MP.Eco.place(n, type, t, true);
    }
    return null;
  }
  Sp.ai = function (n) {
    const S = G.S;
    if (S.phase !== 'play' || n.isAlien || !n.ai) return;
    if (S.t < (n.ai.spaceT || 0)) return;
    n.ai.spaceT = S.t + 8 + S.rng() * 8;
    const pers = C.PERSONALITIES[n.personality] || {};
    if (!n.research.Space) {
      if (!n.researching && n.credits > 150000 && S.defcon <= 3 && S.rng() < 0.25 * ((pers.nuke || 0.6) + 0.4)) MP.Weapons.startResearch(n, 'Space');
      return;
    }
    if (!n.st.station.length) { if (n.credits > 60000) placeNear(n, 'station'); return; }
    if (!n.st.pad.length && n.credits > 40000 && S.rng() < 0.4) { placeNear(n, 'pad'); return; }
    const s = sp(n);
    if (s.sats < 1 && n.credits > 40000) { Sp.launch(n, 'satellite'); return; }
    if (n.research.Orbital && s.orbitals.length < 2 && n.credits > 120000 && S.defcon <= 2 && S.rng() < 0.5) { Sp.launch(n, 'orbital'); return; }
    const lunar = Moon.presence(n);
    if (n.troops > 30000 && n.credits > 80000 && S.rng() < (S.winter ? 0.5 : 0.18) && (lunar < 3 || S.winter)) { Sp.launch(n, 'expedition', Moon.pickLanding(n)); }
  };

  // ======================================================================================================
  //   THE MOON
  // ======================================================================================================
  function lcg(seed) { let s = (seed >>> 0) || 1; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }
  Moon.get = function () {
    const S = G.S;
    if (S.moon && S.moon.grid) return S.moon;
    const rnd = lcg((S.seed || 1) ^ 0x9e3779b9);
    const pts = [];
    for (let tries = 0; pts.length < MO.sectors.length && tries < 20000; tries++) {
      const x = rnd() * 2 - 1, y = rnd() * 2 - 1;
      if (x * x + y * y > 0.86) continue;
      const minD = tries < 8000 ? 0.12 : 0.05;
      if (pts.every((q) => (q[0] - x) ** 2 + (q[1] - y) ** 2 > minD)) pts.push([x, y]);
    }
    const old = S.moon && S.moon.sectors;
    const sectors = pts.map((q, i) => Object.assign({ i, name: MO.sectors[i], x: q[0], y: q[1], owner: 0, troops: 0, b: { habitat: 0, mine: 0, fort: 0, pad: 0 }, capital: false }, old && old[i] ? old[i] : {}));
    const GR = 160, grid = new Int16Array(GR * GR).fill(-1);
    const acc = sectors.map(() => [0, 0, 0]);
    for (let gy = 0; gy < GR; gy++) for (let gx = 0; gx < GR; gx++) {
      const x = (gx + 0.5) / GR * 2 - 1, y = (gy + 0.5) / GR * 2 - 1;
      if (x * x + y * y > 0.97) continue;
      let bi = 0, bd = 1e9;
      for (let i = 0; i < sectors.length; i++) { const d = (sectors[i].x - x) ** 2 + (sectors[i].y - y) ** 2; if (d < bd) { bd = d; bi = i; } }
      grid[gx + gy * GR] = bi; acc[bi][0] += x; acc[bi][1] += y; acc[bi][2]++;
    }
    const adj = sectors.map(() => new Set());
    for (let gy = 0; gy < GR; gy++) for (let gx = 0; gx < GR; gx++) {
      const a = grid[gx + gy * GR]; if (a < 0) continue;
      const r = gx + 1 < GR ? grid[gx + 1 + gy * GR] : -1, d = gy + 1 < GR ? grid[gx + (gy + 1) * GR] : -1;
      if (r >= 0 && r !== a) { adj[a].add(r); adj[r].add(a); }
      if (d >= 0 && d !== a) { adj[a].add(d); adj[d].add(a); }
    }
    sectors.forEach((s, i) => { s.adj = Array.from(adj[i]); if (acc[i][2]) { s.cx = acc[i][0] / acc[i][2]; s.cy = acc[i][1] / acc[i][2]; } else { s.cx = s.x; s.cy = s.y; } });
    S.moon = { sectors, grid, GR, attacks: (S.moon && S.moon.attacks) || [], ver: ((S.moon && S.moon.ver) || 0) + 1 };
    return S.moon;
  };
  Moon.sectorsOf = (n) => (G.S.moon && G.S.moon.sectors ? G.S.moon.sectors.filter((s) => s.owner === n.id) : []);
  Moon.presence = (n) => Moon.sectorsOf(n).length;
  Moon.hasCapital = (n) => !!(n && G.S.moon && G.S.moon.sectors && G.S.moon.sectors.some((s) => s.owner === n.id && s.capital));
  Moon.touch = () => { const M = G.S.moon; if (M) M.ver = (M.ver || 0) + 1; };
  // where an expedition comes down: next to our own sectors, else the emptiest free sector, else the weakest enemy
  Moon.pickLanding = function (n) {
    const M = Moon.get(), mine = M.sectors.filter((s) => s.owner === n.id);
    const free = M.sectors.filter((s) => !s.owner);
    if (mine.length) { const nb = free.find((s) => mine.some((m) => m.adj.includes(s.i))); if (nb) return nb.i; return mine[0].i; }
    if (free.length) return free[Math.floor(G.S.rng() * free.length)].i;
    return M.sectors.filter((s) => !G.isAllied(s.owner, n.id)).sort((a, b) => a.troops - b.troops)[0].i;
  };
  Moon.land = function (n, i, troops) {
    const S = G.S, M = Moon.get();
    if (i == null || i < 0 || !M.sectors[i]) i = Moon.pickLanding(n);
    const s = M.sectors[i];
    if (!s.owner) {
      s.owner = n.id; s.troops = troops; s.flagT = S.t;
      MP.Game.wire('OSINT', `${n.name} PLANTS ITS FLAG ON THE MOON — ${s.name.toUpperCase()}`, n.isPlayer ? 'good' : 'osint');
      if (n.isPlayer) { MP.Game.notify('moon.flag', { text: `Our flag stands on ${s.name}. Build a habitat, then a lunar capital: as long as it stands, the nation lives.`, priority: 3 }); MP.SFX.play('milestone'); }
    } else if (s.owner === n.id || G.isAllied(s.owner, n.id)) s.troops += troops;
    else M.attacks.push({ from: n.id, src: -1, to: i, troops });
    Moon.touch();
  };
  // move troops from one of our sectors to a neighbouring sector: reinforce our own, claim a free one, attack an enemy
  Moon.send = function (n, from, to, frac) {
    const M = Moon.get(), a = M.sectors[from], b = M.sectors[to];
    if (!a || !b || a.owner !== n.id) return { ok: false, reason: 'That sector is not yours' };
    if (!a.adj.includes(to)) return { ok: false, reason: 'Sectors must border each other' };
    const tr = Math.floor(a.troops * (frac || 0.5));
    if (tr < 100) return { ok: false, reason: 'Not enough troops in ' + a.name };
    if (b.owner && b.owner !== n.id && G.isAllied(b.owner, n.id)) return { ok: false, reason: 'That sector belongs to an ally' };
    a.troops -= tr;
    if (b.owner === n.id) b.troops += tr;
    else M.attacks.push({ from: n.id, src: from, to, troops: tr });
    Moon.touch();
    return { ok: true, troops: tr };
  };
  Moon.buildCost = (what) => MO.build[what];
  Moon.build = function (n, i, what) {
    const S = G.S, M = Moon.get(), s = M.sectors[i];
    if (!s || s.owner !== n.id) return { ok: false, reason: 'That sector is not yours' };
    const c = MO.build[what];
    if (what === 'capital') {
      if (Moon.hasCapital(n)) return { ok: false, reason: 'You already have a lunar capital' };
      if (!s.b.habitat) return { ok: false, reason: 'A lunar capital needs a habitat in the sector' };
    } else if (s.b[what] >= 3) return { ok: false, reason: 'Maximum level' };
    if (n.credits < c[0] || n.uranium < c[1]) return { ok: false, reason: `Costs ${U.fmtK(c[0])} credits${c[1] ? ' + ' + c[1] + ' U' : ''}` };
    n.credits -= c[0]; n.uranium -= c[1];
    if (what === 'capital') { s.capital = true; MP.Game.wire('OSINT', `${n.name} FOUNDS A LUNAR CAPITAL ON ${s.name.toUpperCase()}`, n.isPlayer ? 'good' : 'osint'); }
    else s.b[what]++;
    Moon.touch();
    return { ok: true };
  };

  Moon.tick = function () {
    const S = G.S;
    if (!S.moon || !S.moon.sectors) return;
    const M = S.moon;
    let changed = false;
    // habitats grow garrisons; mines pay their owner
    for (const s of M.sectors) {
      if (!s.owner) continue;
      const n = S.nations[s.owner];
      if (!n || !n.alive) { s.owner = 0; s.capital = false; changed = true; continue; }
      if (s.b.habitat) s.troops = Math.min(MO.sectorCap, s.troops + MO.habitatGrowth * s.b.habitat * (S.winter ? 0.5 : 1));
      if (s.b.mine) { n.credits += MO.mineCredits * s.b.mine; n.uranium += MO.mineUranium * s.b.mine; }
    }
    // battles: attrition each second; a garrison wiped out loses the sector (and its capital)
    for (let i = M.attacks.length - 1; i >= 0; i--) {
      const a = M.attacks[i], d = M.sectors[a.to], an = S.nations[a.from];
      if (!an || !an.alive || a.troops < 1) { M.attacks.splice(i, 1); continue; }
      if (d.owner === a.from) { d.troops += a.troops; M.attacks.splice(i, 1); changed = true; continue; }
      if (!d.owner || d.troops < 1) { capture(d, a); M.attacks.splice(i, 1); changed = true; continue; }
      const defMul = (1 + MO.fortDef * d.b.fort) * (d.capital ? MO.capitalDef : 1);
      const atkLoss = MO.rate * d.troops * defMul + 20, defLoss = MO.rate * a.troops / defMul + 20;
      a.troops -= atkLoss; d.troops -= defLoss;
      if (d.troops <= 0) { a.troops = Math.max(1, a.troops); capture(d, a); M.attacks.splice(i, 1); changed = true; }
      else if (a.troops <= 0) { M.attacks.splice(i, 1); changed = true; }
    }
    // nations that lost Earth live only while their lunar capital stands
    for (const n of S.nations) if (n && n.alive && n.earthLost && !Moon.hasCapital(n)) { n.earthLost = false; G.eliminate(n.id, n.lastHitBy || 0); changed = true; }
    // AI on the Moon
    S._moonAi = (S._moonAi || 0) + 1;
    if (S._moonAi % 4 === 0) for (const n of S.nations) if (n && n.alive && n.ai && Moon.presence(n)) moonAI(n);
    if (changed) Moon.touch();
    if (S.lunar) MP.Game.checkLunar();
  };
  function capture(d, a) {
    const S = G.S, prev = S.nations[d.owner], n = S.nations[a.from];
    const hadCap = d.capital;
    d.owner = a.from; d.troops = Math.max(1, a.troops); d.capital = false; d.flagT = S.t;
    if (prev && (prev.isPlayer || n.isPlayer)) MP.Game.wire('OSINT', `${n.name} TAKES ${d.name.toUpperCase()}${hadCap ? ' — ' + prev.name + "'S LUNAR CAPITAL FALLS" : ''}`, prev.isPlayer ? 'bad' : 'good');
    else if (!prev && n.isPlayer) MP.Game.wire('OSINT', `OUR FLAG ON ${d.name.toUpperCase()}`, 'good');
  }
  function moonAI(n) {
    const S = G.S, M = S.moon;
    const mine = M.sectors.filter((s) => s.owner === n.id);
    for (const s of mine) {
      if (!s.b.habitat && n.credits > 30000) { Moon.build(n, s.i, 'habitat'); return; }
    }
    if (!Moon.hasCapital(n)) { const h = mine.find((s) => s.b.habitat); if (h && n.credits > 60000) { Moon.build(n, h.i, 'capital'); return; } }
    if (n.credits > 40000 && S.rng() < 0.3) { const s = mine[S.rng.int(mine.length)]; Moon.build(n, s.i, S.rng() < 0.5 ? 'mine' : 'fort'); }
    for (const s of mine) {
      if (s.troops < 1500) continue;
      for (const j of s.adj) {
        const t = M.sectors[j];
        if (t.owner === n.id || (t.owner && G.isAllied(t.owner, n.id))) continue;
        const def = t.troops * (1 + MO.fortDef * t.b.fort) * (t.capital ? MO.capitalDef : 1);
        if (!t.owner || s.troops * 0.6 > def * 1.4 || (S.lunar && s.troops * 0.6 > def)) { Moon.send(n, s.i, j, 0.6); return; }
      }
    }
  }
  Moon.serialize = function () {
    const M = G.S.moon;
    if (!M || !M.sectors) return null;
    return { sectors: M.sectors.map((s) => ({ owner: s.owner, troops: s.troops, b: s.b, capital: s.capital })), attacks: M.attacks };
  };
  Moon.load = function (d) {
    if (!d) return;
    const S = G.S;
    S.moon = { sectors: d.sectors, attacks: d.attacks || [] };
    Moon.get();
  };
})();
