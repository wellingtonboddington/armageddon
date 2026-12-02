/* MIDNIGHT PROTOCOL — main menu, profile & progression (offline), loadouts, nation editor,
   party bots, missions, armory, ranks, custom rules, settings, how-to-play */
(function () {
  'use strict';
  const MP = window.MP, U = MP.U, C = MP.CONFIG;
  const h = U.h;

  const Menu = (MP.Menu = {});
  const PKEY = 'mp.profile.v1';

  // ---------------- profile ----------------
  function defaultProfile() {
    return {
      v: 1, name: 'GREATER MERIDIA', flag: 'cc:NL', xp: 0, level: 1, scrap: 150, wins: 0, streak: 0, best: 0, matches: 0, survived: 0,
      loadouts: [
        { doctrine: 'homeland', territory: 'signal', pattern: 'hazard', missile: 'standard', detonation: 'amber' },
        { doctrine: 'fortress', territory: 'ember', pattern: 'none', missile: 'standard', detonation: 'white' },
        { doctrine: 'deterrence', territory: 'signal', pattern: 'none', missile: 'standard', detonation: 'white' },
        { doctrine: 'firststrike', territory: 'signal', pattern: 'none', missile: 'standard', detonation: 'white' },
        { doctrine: 'homeland', territory: 'signal', pattern: 'none', missile: 'standard', detonation: 'white' },
      ],
      active: 0,
      owned: { territory: ['signal', 'ember'], pattern: ['none', 'hazard'], missile: ['standard'], detonation: ['white', 'amber'] },
      party: [], partyOn: false, partyMode: 'party', skills: [],
      missions: null, lastDay: '', dayStreak: 0,
      commend: {}, endings: {}, firstBoot: true,
      rules: { bots: 99, difficulty: 'regular', minutes: 40, winPct: 80, peaceMinutes: 5, startCredits: 5000, nukes: true, weather: true, council: true, teams: 2, world: 'custom', aliens: 'off', alienGrace: 0 },
      alienMap: 'preset', alienSide: 'earth', presetCountry: 0,
      eliminatedTotal: 0,
    };
  }
  let P = null;
  Menu.load = function () {
    try { P = JSON.parse(localStorage.getItem(PKEY) || 'null'); } catch (e) { P = null; }
    Menu.sanitize();
    Menu.dailyCheck();
    return P;
  };
  Menu.sanitize = function () {
    const d = defaultProfile();
    if (!P || typeof P !== 'object' || P.v !== 1) P = d;
    for (const k in d) if (P[k] === undefined) P[k] = d[k];
    for (const k in d.rules) if (P.rules[k] === undefined) P.rules[k] = d.rules[k];
    for (const k in d.owned) if (!P.owned[k]) P.owned[k] = d.owned[k];
    // harden against older / damaged profiles
    if (!Array.isArray(P.party)) P.party = [];
    P.party = P.party.filter((b) => b && typeof b.name === 'string' && typeof b.flag === 'string');
    if (P.partyMode !== 'puppet') P.partyMode = 'party';
    if (!Array.isArray(P.skills)) P.skills = [];
    P.skills = P.skills.filter((id) => C.SKILLS.some((k) => k.id === id));
    if (!Array.isArray(P.loadouts) || P.loadouts.length < 5) P.loadouts = d.loadouts;
    for (const lo of P.loadouts) if (!C.DOCTRINES.some((x) => x.id === lo.doctrine)) lo.doctrine = 'homeland';
    if (!(P.active >= 0 && P.active < 5)) P.active = 0;
    if (!isFinite(P.level) || P.level < 1) P.level = 1;
    while (Menu.skillPoints && Menu.skillPoints() < 0) P.skills.pop();
    if (!P.missions) P.missions = null;
  };
  Menu.save = function () {
    P.savedAt = Date.now();
    try { localStorage.setItem(PKEY, JSON.stringify(P)); } catch (e) { /* blocked */ }
    Menu.scheduleFileSync();
  };

  // ================= SAVE FILE: progress that survives game updates, browsers and computers =================
  const FILE_KIND = 'midnight-protocol-profile';
  Menu.exportData = function () {
    let settings = {};
    try { settings = JSON.parse(localStorage.getItem('mp.settings.v1') || '{}'); } catch (e) { settings = {}; }
    return { app: FILE_KIND, v: 1, savedAt: Date.now(), profile: P, settings };
  };
  Menu.applyImport = function (data) {
    if (!data || data.app !== FILE_KIND || !data.profile) throw new Error('Not a Midnight Protocol save file');
    P = data.profile;
    Menu.sanitize();
    if (data.settings && typeof data.settings === 'object') { for (const k in data.settings) MP.settings.set(k, data.settings[k]); MP.settings.flush(); MP.audio.applyVolumes(); }
    try { localStorage.setItem(PKEY, JSON.stringify(P)); } catch (e) { /* blocked */ }
    Menu.render();
  };
  Menu.exportFile = function () {
    const blob = new Blob([JSON.stringify(Menu.exportData(), null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `midnight-protocol-save-LV${P.level}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    MP.HUD.toast('Save file downloaded', 'good');
  };
  Menu.importFile = function (file) {
    const fr = new FileReader();
    fr.onload = () => {
      try { Menu.applyImport(JSON.parse(String(fr.result))); MP.HUD.toast(`Save loaded · LEVEL ${P.level}`, 'good'); MP.SFX.play('researchDone'); }
      catch (e) { MP.HUD.toast('That file is not a valid save', 'bad'); MP.SFX.play('error'); }
    };
    fr.readAsText(file);
  };
  // optional auto-updating save file (File System Access API: Chrome / Edge)
  Menu.fileHandle = null; Menu.fileStatus = '';
  Menu.canLink = () => typeof window.showSaveFilePicker === 'function';
  Menu.linkFile = async function () {
    try {
      const h = await window.showSaveFilePicker({ suggestedName: 'midnight-protocol-save.json', types: [{ description: 'Midnight Protocol save', accept: { 'application/json': ['.json'] } }] });
      Menu.fileHandle = h;
      try { await MP.Game.kvPut('profileFile', h); } catch (e) { /* handle could not be stored */ }
      await Menu.writeFile();
      MP.HUD.toast('Auto-save file linked', 'good');
    } catch (e) { if (e && e.name !== 'AbortError') MP.HUD.toast('Could not link a save file here', 'bad'); }
  };
  Menu.writeFile = async function () {
    const h = Menu.fileHandle; if (!h) return;
    try {
      if (h.queryPermission && (await h.queryPermission({ mode: 'readwrite' })) !== 'granted') { Menu.fileStatus = 'waiting for permission'; return; }
      const w = await h.createWritable();
      await w.write(JSON.stringify(Menu.exportData(), null, 1));
      await w.close();
      Menu.fileStatus = 'saved ' + new Date().toLocaleTimeString();
    } catch (e) { Menu.fileStatus = 'write failed'; }
  };
  let fileT = 0;
  Menu.scheduleFileSync = function () { if (!Menu.fileHandle) return; clearTimeout(fileT); fileT = setTimeout(() => Menu.writeFile(), 1500); };
  // on boot (inside the first click): re-open the linked file; adopt it when it holds newer progress
  Menu.reconnectFile = async function () {
    try {
      const h = await MP.Game.kvGet('profileFile');
      if (!h || !h.getFile) return;
      Menu.fileHandle = h;
      let perm = h.queryPermission ? await h.queryPermission({ mode: 'readwrite' }) : 'granted';
      if (perm !== 'granted' && h.requestPermission) perm = await h.requestPermission({ mode: 'readwrite' });
      if (perm !== 'granted') { Menu.fileStatus = 'permission needed'; return; }
      const f = await h.getFile();
      const data = JSON.parse(await f.text());
      if (data && data.app === FILE_KIND && data.profile && (data.profile.savedAt || 0) > (P.savedAt || 0)) { Menu.applyImport(data); MP.HUD.toast(`Progress restored from your save file · LEVEL ${P.level}`, 'good'); }
      else Menu.writeFile();
    } catch (e) { /* no linked file, or it moved */ }
  };
  Menu.openSaveFile = function () {
    modal(`<div class="mh"><span class="tag">ARCHIVE</span><h2>SAVE FILE</h2>
      <p class="dim">Your level, skills, unlocks and settings are kept in this browser automatically, so a newer version of the game opened in the same browser keeps your progress. A save file carries it anywhere: another browser, another computer, or a fresh copy of the game.</p></div>
      <div class="kv"><span>PROFILE</span><b>${U.esc(P.name)} · LEVEL ${P.level} · ${P.wins} WINS</b></div>
      <div class="kv"><span>AUTO-SAVE FILE</span><b id="sf-status">${Menu.fileHandle ? U.esc(Menu.fileHandle.name || 'linked') + ' · ' + U.esc(Menu.fileStatus || 'linked') : 'not linked'}</b></div>
      <div class="row-btns"><button class="btn primary" id="sf-export">EXPORT SAVE FILE</button><button class="btn" id="sf-import">IMPORT SAVE FILE</button>
      ${Menu.canLink() ? '<button class="btn" id="sf-link">' + (Menu.fileHandle ? 'RE-LINK' : 'LINK') + ' AUTO-SAVE FILE</button>' : ''}</div>
      ${Menu.canLink() ? '<p class="dim small">Linking keeps one file on your computer updated after every change. When you open a new version of the game, click once and it reloads your progress from that file.</p>' : '<p class="dim small">This browser cannot keep a linked file; export a save after playing and import it into new versions.</p>'}
      <input type="file" id="sf-file" accept=".json,application/json" style="display:none">`,
    (box) => {
      box.querySelector('#sf-export').onclick = Menu.exportFile;
      const inp = box.querySelector('#sf-file');
      box.querySelector('#sf-import').onclick = () => inp.click();
      inp.onchange = () => { if (inp.files && inp.files[0]) Menu.importFile(inp.files[0]); };
      const l = box.querySelector('#sf-link'); if (l) l.onclick = async () => { await Menu.linkFile(); const st = box.querySelector('#sf-status'); if (st) st.textContent = (Menu.fileHandle ? (Menu.fileHandle.name || 'linked') + ' · ' + (Menu.fileStatus || 'linked') : 'not linked'); };
    });
  };
  Menu.profile = () => P;
  Menu.level = () => P ? P.level : 1;
  const xpNeed = (L) => 400 + 200 * (L - 1);
  // one skill point per level
  Menu.skillPoints = () => P.level - P.skills.reduce((a, id) => a + ((C.SKILLS.find((k) => k.id === id) || {}).cost || 0), 0);
  Menu.slotsUnlocked = () => 2 + (P.level >= 5 ? 1 : 0) + (P.level >= 10 ? 1 : 0) + (P.level >= 20 ? 1 : 0);
  Menu.loadout = () => P.loadouts[P.active];

  const RANKS = [[1, 'RECRUIT'], [3, 'ANALYST'], [5, 'OPERATOR'], [8, 'HANDLER'], [10, 'COMMANDER'], [12, 'STRATEGIST'], [15, 'DIRECTOR'], [20, 'MARSHAL'], [30, 'ARCHITECT OF MIDNIGHT']];
  Menu.rankName = (L) => { let r = RANKS[0][1]; for (const [lv, n] of RANKS) if (L >= lv) r = n; return r; };

  // ---------------- missions ----------------
  const pl = (n, w) => `${n} ${w}${n === 1 ? '' : 'S'}`;
  const DAILY_POOL = [
    { id: 'forts', text: (n) => `BUILD ${pl(n, 'FORT')}`, n: [2, 3, 4], reward: 60, stat: (s) => s.built.fort || 0 },
    { id: 'silos', text: (n) => `BUILD ${pl(n, 'SILO')}`, n: [2, 3], reward: 60, stat: (s) => s.built.silo || 0 },
    { id: 'hold', text: (n) => `END A MATCH HOLDING ${n}%`, n: [5, 10], reward: 100, stat: (s, S, alive) => alive ? s.finalPct : 0, single: true },
    { id: 'capitals', text: (n) => `TAKE ${pl(n, 'CAPITAL')}`, n: [1, 2, 3], reward: 80, stat: (s) => s.capitals },
    { id: 'intercept', text: (n) => `INTERCEPT ${pl(n, 'MISSILE')}`, n: [2, 4], reward: 80, stat: (s) => s.intercepted },
    { id: 'convoy', text: (n) => `EARN ${n}K FROM CONVOYS`, n: [20, 40], reward: 70, stat: (s) => Math.floor(s.convoyIncome / 1000) },
    { id: 'ally', text: (n) => `SIGN ${pl(n, 'ALLIANCE')}`, n: [1, 2], reward: 60, stat: (s) => s.alliances },
    { id: 'sink', text: (n) => `SINK ${pl(n, 'SHIP')}`, n: [2, 4], reward: 70, stat: (s) => s.sunk },
    { id: 'end', text: (n) => `END ${pl(n, 'NATION')}`, n: [2, 3], reward: 90, stat: (s) => s.eliminated },
    { id: 'factories', text: (n) => `BUILD ${n} ${n === 1 ? 'FACTORY' : 'FACTORIES'}`, n: [2, 3], reward: 60, stat: (s) => s.built.factory || 0 },
  ];
  const WEEKLY = [
    { id: 'w_play', text: 'PLAY 10 MATCHES', target: 10, reward: 400 },
    { id: 'w_end', text: 'END 5 NATIONS', target: 5, reward: 450 },
    { id: 'w_survive', text: 'SURVIVE 6 MATCHES', target: 6, reward: 400 },
  ];
  function weekKey(d) { const t = new Date(d); t.setHours(0, 0, 0, 0); t.setDate(t.getDate() - ((t.getDay() + 6) % 7)); return t.toDateString(); }
  function newDaily(rng) {
    const pool = DAILY_POOL.slice(); const out = [];
    while (out.length < 3) { const m = pool.splice(Math.floor(rng() * pool.length), 1)[0]; const n = m.n[Math.floor(rng() * m.n.length)]; out.push({ id: m.id, n, progress: 0, reward: m.reward, done: false }); }
    return out;
  }
  Menu.dailyCheck = function () {
    const today = new Date().toDateString();
    if (!P.missions) P.missions = { day: '', daily: [], week: '', weekly: [] };
    if (P.missions.day !== today) {
      P.missions.day = today; P.missions.daily = newDaily(Math.random);
      const y = new Date(Date.now() - 86400000).toDateString();
      P.dayStreak = P.lastDay === y ? (P.dayStreak || 0) + 1 : 1;
      P.lastDay = today;
      P.streakBonus = 20 + Math.min(6, P.dayStreak) * 20;
      P.scrap += P.streakBonus;
      P.streakNew = true;
    }
    const wk = weekKey(Date.now());
    if (P.missions.week !== wk) { P.missions.week = wk; P.missions.weekly = WEEKLY.map((w) => ({ id: w.id, progress: 0, done: false })); }
    Menu.save();
  };

  // ---------------- results ----------------
  Menu.recordMatch = function (S, kind, win) {
    if (S.recorded) return S.recordResult;
    S.recorded = true;
    const watch = S.opts.mode === 'watch';
    const st = S.stats;
    const p = MP.G.player();
    const alive = !!(p && p.alive && kind !== 'resign' && kind !== 'winter');
    st.finalPct = p ? 100 * p.tiles / S.landTotal : 0;
    // rewards are doubled (XP and scrap, including missions)
    let xp = 2 * (60 + Math.round(st.peakPct * 18) + st.eliminated * 40 + st.capitals * 25 + st.intercepted * 10 + (alive ? 120 : 0) + (win ? 400 : 0));
    let scrap = 2 * (20 + (win ? 60 : 0) + st.eliminated * 5);
    if (watch) { xp = 60; scrap = 10; }
    // missions
    const done = [];
    if (!watch) {
      for (const m of P.missions.daily) {
        if (m.done) continue;
        const def = DAILY_POOL.find((d) => d.id === m.id);
        const v = def.stat(st, S, alive);
        m.progress = def.single ? Math.max(m.progress, v >= m.n ? m.n : 0) : Math.min(m.n, m.progress + v);
        if (m.progress >= m.n) { m.done = true; scrap += m.reward * 2; done.push(def.text(m.n)); }
      }
      for (const m of P.missions.weekly) {
        if (m.done) continue;
        const def = WEEKLY.find((w) => w.id === m.id);
        if (m.id === 'w_play') m.progress++;
        if (m.id === 'w_end') m.progress += st.eliminated;
        if (m.id === 'w_survive' && alive) m.progress++;
        if (m.progress >= def.target) { m.progress = def.target; m.done = true; scrap += def.reward * 2; done.push(def.text); }
      }
    }
    // stats
    P.matches++;
    if (!watch) {
      if (win) { P.wins++; P.streak++; P.best = Math.max(P.best, P.streak); } else P.streak = 0;
      if (alive) P.survived++;
      P.eliminatedTotal += st.eliminated;
    }
    // endings
    let newEnding = false;
    const endKey = (kind === 'timeout_loss' || kind === 'overrun') ? 'eliminated' : kind;
    if (!watch && !P.endings[endKey]) { P.endings[endKey] = true; newEnding = true; }
    // commendations
    const commends = [];
    const award = (id, cond) => { if (cond && !P.commend[id] && COMMENDATIONS.find((c) => c.id === id)) { P.commend[id] = true; commends.push(COMMENDATIONS.find((c) => c.id === id).name); } };
    if (!watch) {
      award('first_blood', st.capitals >= 1);
      award('conqueror', st.eliminated >= 5);
      award('untouchable', st.intercepted >= 10);
      award('tycoon', S.flags.rich);
      award('admiral', st.sunk >= 10);
      award('pacifist', win && st.launched === 0);
      award('brink', win && S.clock < 60);
      award('diplomat', st.alliances >= 4);
      award('betrayed', st.betrayals >= 1);
      award('rising', st.peakPct >= 10);
      award('hegemon', st.peakPct >= 25);
      award('trader', st.convoyIncome >= 50000);
      award('wall', (st.built.fort || 0) >= 10);
      award('striker', st.launched >= 10);
      award('first_win', win);
      award('veteran', P.matches >= 10);
      award('survivor', kind === 'timeout_win' || kind === 'timeout_loss');
      award('partner', win && S.opts.party && S.opts.party.length > 0);
      award('winter', kind === 'winter');
    } else award('observer', true);
    // level
    // a win is an instant level-up that keeps the XP you already had inside the level; then the match XP is added
    let leveled = false, winLevel = false;
    if (win && !watch) { P.level++; leveled = true; winLevel = true; }
    P.xp += xp; P.scrap += scrap;
    while (P.xp >= xpNeed(P.level)) { P.xp -= xpNeed(P.level); P.level++; leveled = true; }
    Menu.lastResult = { kind, win };
    Menu.save();
    const res = { xp, scrap, level: P.level, levelPct: 100 * P.xp / xpNeed(P.level), leveled, winLevel, missions: done, newEnding, commends };
    S.recordResult = res;
    return res;
  };
  Menu.missionEvent = function () { /* progress is tallied at match end */ };

  const COMMENDATIONS = [
    { id: 'first_blood', name: 'First Blood', desc: 'Take an enemy capital' },
    { id: 'conqueror', name: 'Conqueror', desc: 'End 5 nations in one match' },
    { id: 'untouchable', name: 'Untouchable', desc: 'Intercept 10 missiles in one match' },
    { id: 'tycoon', name: 'Tycoon', desc: 'Hold 150k credits' },
    { id: 'admiral', name: 'Admiral', desc: 'Sink 10 ships in one match' },
    { id: 'pacifist', name: 'Clean Hands', desc: 'Win without launching a single strike' },
    { id: 'brink', name: 'Brinkmanship', desc: 'Win with under 1:00 left on the Doomsday Clock' },
    { id: 'diplomat', name: 'Diplomat', desc: 'Sign 4 alliances in one match' },
    { id: 'betrayed', name: 'Et Tu', desc: 'Be betrayed by an ally' },
    { id: 'rising', name: 'Rising Power', desc: 'Hold 10% of the world' },
    { id: 'hegemon', name: 'Hegemon', desc: 'Hold 25% of the world' },
    { id: 'trader', name: 'Merchant Prince', desc: 'Earn 50k from convoys in one match' },
    { id: 'wall', name: 'The Wall', desc: 'Build 10 forts in one match' },
    { id: 'striker', name: 'Strategic Command', desc: 'Launch 10 strikes in one match' },
    { id: 'first_win', name: 'Victor', desc: 'Win a match' },
    { id: 'veteran', name: 'Veteran', desc: 'Play 10 matches' },
    { id: 'survivor', name: 'Survivor', desc: 'Still standing when the hour runs out' },
    { id: 'partner', name: 'Squad Goals', desc: 'Win with a party' },
    { id: 'winter', name: 'Ash Fall', desc: 'Witness the Nuclear Winter' },
    { id: 'observer', name: 'Observer', desc: 'Watch a match' },
  ];
  Menu.COMMENDATIONS = COMMENDATIONS;

  // ---------------- DOM ----------------
  let root, globeCv, globeCtx, globeT = 0;
  Menu.init = function () {
    root = document.getElementById('menu');
    Menu.load();
    Menu.render();
  };

  Menu.render = function () {
    const lo = Menu.loadout();
    const doc = C.DOCTRINES.find((d) => d.id === lo.doctrine) || C.DOCTRINES[0];
    const lvlPct = 100 * P.xp / xpNeed(P.level);
    const r = P.rules;
    root.innerHTML = `
      <canvas id="m-globe"></canvas>
      <div class="m-scan"></div>
      <div class="m-tl">
        <button class="panel brk m-card clickable" id="m-card">${MP.Flags.img(P.flag, 'flag mflag')}<div><b>${U.esc(P.name)}</b><div class="lv">LV ${P.level} <span class="bar"><i style="width:${lvlPct}%"></i></span></div><div class="scrap"><img class="ico" src="${MP.Icons.url('gear', '#ffd21f', 32)}"> ${U.fmtInt(P.scrap)} SCRAP</div></div></button>
        <div class="panel brk m-party">
          <span class="tag">SQUAD</span><h3>${P.partyMode === 'puppet' ? 'PUPPET-STATE' : 'PARTY'}</h3>
          <div class="pmode"><button class="btn sm ${P.partyMode !== 'puppet' ? 'on' : ''}" data-pm="party">PARTY ×2</button><button class="btn sm ${P.partyMode === 'puppet' ? 'on' : ''}" data-pm="puppet">PUPPET-STATE ×1</button></div>
          <div class="party-slots">${(P.partyMode === 'puppet' ? [0] : [0, 1]).map((i) => partySlot(i)).join('')}</div>
          <div class="pm-note dim">${P.partyMode === 'puppet' ? 'You pick its doctrine and place it after your nation. Never betrays, never outgrows you, follows you to war. Ask for a CEDE any time.' : 'Two partner bots. Command assigns their doctrines and drop zones.'}</div>
          <label class="pt-toggle"><input type="checkbox" id="m-party-on" ${P.partyOn ? 'checked' : ''}> Deploy party <span class="dim">(${P.partyOn && P.party.length ? 'alliances disabled' : 'up to 5 alliances'})</span></label>
        </div>
        <div class="m-note">OFFLINE BUILD · NO NETWORK REQUIRED<br>${C.BOT_NAMES.length}+ AI COMMANDERS STANDING BY</div>
      </div>
      <div class="m-tr">
        <button class="btn m-top ${Menu.skillPoints() > 0 ? 'hot' : ''}" id="m-skills">SKILLS${Menu.skillPoints() > 0 ? ' · ' + Menu.skillPoints() : ''}</button><button class="btn m-top" id="m-save" title="Export / import / link your save file">SAVE FILE</button><button class="btn m-top" id="m-ranks">RANKS</button><button class="btn m-top" id="m-shop">ARMORY</button><button class="btn m-top" id="m-fs" title="Toggle fullscreen">⛶</button><button class="btn icon m-top" id="m-settings">${MP.Icons.svgIcon('gear', '#ece6cf', 32)}</button>
      </div>
      <div class="m-center">
        <h1 class="m-title" data-text="MIDNIGHT PROTOCOL">MIDNIGHT PROTOCOL</h1>
        <div id="m-adv-slot"></div>
        <div class="panel brk m-main">
          <div id="m-resume"></div>
          <div class="m-play-row">
            <button class="m-play" id="m-play"><img class="ico pl-ico" src="${MP.Icons.url('silo', '#0a0a08', 64)}"><div><b>PLAY</b><span>${r.bots} BOTS · ${r.minutes}:00 · ${r.difficulty.toUpperCase()}</span></div><canvas class="m-play-map" width="90" height="50"></canvas></button>
            <button class="btn m-how" id="m-how"><span class="q">?</span><span>HOW TO PLAY</span></button>
          </div>
          <div class="m-row"><img class="ico ri" src="${MP.Icons.url(doc.icon === 'flag' ? 'flag' : doc.icon, '#ece6cf', 40)}"><div class="mr-t"><b>${doc.name.toUpperCase()}</b><span>${doc.desc}</span></div><canvas class="lo-prev" width="70" height="40"></canvas><button class="btn" id="m-loadout">LOADOUT</button></div>
          <div class="m-div"><span>OPERATIONS</span></div>
          <div class="ops">
            <div class="op clickable" id="m-teams-go" role="button"><img class="ico" src="${MP.Icons.url('shield', '#ece6cf', 40)}"><div class="op-t"><b>TEAMS</b><span>ALLIED BLOCS</span></div>
              <div class="seg" id="m-teams">${[2, 3, 4].map((t) => `<button class="${r.teams === t ? 'on' : ''}" data-tc="${t}">${t}</button>`).join('')}</div></div>
            <button class="op" id="m-custom"><img class="ico" src="${MP.Icons.url('gear', '#ece6cf', 40)}"><div class="op-t"><b>CUSTOM</b><span>${['MATCH RULES', r.world === 'preset' ? 'REAL COUNTRIES' : '', r.aliens === 'earth' ? 'ALIENS' : r.aliens === 'armada' ? 'AS THE ARMADA' : ''].filter(Boolean).join(' · ')}</span></div></button>
            <button class="op" id="m-watch"><img class="ico" src="${MP.Icons.url('radar', '#ece6cf', 40)}"><div class="op-t"><b>WATCH</b><span>SPECTATE AI</span></div></button>
            <button class="op wide" id="m-preset"><img class="ico" src="${MP.Icons.url('flag', '#ece6cf', 40)}"><div class="op-t"><b>PRE-SET COUNTRIES</b><span>${P.presetCountry ? 'LEADING ' + U.esc(Menu.countryName(P.presetCountry)) : 'REAL COUNTRIES · REAL BORDERS'}</span></div></button>
            <button class="op wide alien" id="m-alien"><img class="ico" src="${MP.Icons.url('orbit', '#7dff5a', 40)}"><div class="op-t"><b>ALIEN INVASION</b><span>${P.alienSide === 'armada' ? 'COMMAND THE ARMADA' : 'DEFEND EARTH'} · ${P.alienMap === 'custom' ? 'GENERATED WORLD · 5:00' : 'PRE-SET COUNTRIES · 0:30'}</span></div></button>
          </div>
        </div>
      </div>
      <div class="m-right">
        ${P.streakNew ? `<div class="panel brk m-streak"><b>🔥 DAY ${P.dayStreak}</b> <span class="y">+${P.streakBonus} SCRAP</span><div class="days">${[1, 2, 3, 4, 5, 6, 7].map((d) => `<i class="${d <= P.dayStreak ? 'on' : ''}"></i>`).join('')}</div><span class="dim">TOMORROW: +${20 + Math.min(6, P.dayStreak + 1) * 20} SCRAP</span></div>` : ''}
        <div class="panel brk m-missions">
          <span class="tag">ORDERS</span><h3>MISSIONS</h3>
          <div class="mm-h">DAILY</div>
          ${P.missions.daily.map((m, i) => { const def = DAILY_POOL.find((d) => d.id === m.id); return `<div class="mm ${m.done ? 'done' : ''}"><span>${def.text(m.n)}</span>${m.done ? '<b class="ok">✔</b>' : `<button class="btn sm reroll" data-i="${i}" title="Reroll for 50 scrap">↻ 50</button>`}<span class="rw">+${m.reward}</span><div class="bar"><i style="width:${100 * m.progress / m.n}%"></i></div></div>`; }).join('')}
          <div class="mm-h">WEEKLY</div>
          ${P.missions.weekly.map((m) => { const def = WEEKLY.find((w) => w.id === m.id); return `<div class="mm ${m.done ? 'done' : ''}"><span>${def.text}</span><span class="rw">+${def.reward}</span><div class="bar"><i style="width:${100 * m.progress / def.target}%"></i></div></div>`; }).join('')}
        </div>
      </div>
      <div class="m-foot">MIDNIGHT PROTOCOL · ${new Date().getFullYear()} · ESC SETTINGS · ALL SYSTEMS LOCAL</div>
    `;
    // wire up
    const $ = (id) => document.getElementById(id);
    $('m-card').onclick = Menu.openDossier;
    $('m-play').onclick = () => Menu.startMatch(Menu.makeOpts('ffa'));
    $('m-how').onclick = Menu.openHowTo;
    $('m-loadout').onclick = Menu.openLoadouts;
    $('m-teams').onclick = (e) => {
      e.stopPropagation();
      const b = e.target.closest('[data-tc]'); if (!b) return;
      P.rules.teams = Number(b.dataset.tc); Menu.save();
      $('m-teams').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
    };
    $('m-teams-go').onclick = () => { MP.Advisor && MP.Advisor.event('menu.teams', {}); Menu.startMatch(Menu.makeOpts('teams')); };
    $('m-custom').onclick = Menu.openCustom;
    $('m-preset').onclick = () => Menu.openOperation('preset');
    $('m-alien').onclick = () => Menu.openOperation('alien');
    $('m-save').onclick = Menu.openSaveFile;
    $('m-watch').onclick = () => { MP.Advisor && MP.Advisor.event('menu.watch', {}); Menu.startMatch(Menu.makeOpts('watch')); };
    $('m-ranks').onclick = Menu.openRanks;
    $('m-shop').onclick = Menu.openShop;
    $('m-settings').onclick = () => Menu.openSettings(false);
    $('m-fs').onclick = () => MP.toggleFullscreen();
    $('m-party-on').onchange = (e) => { P.partyOn = e.target.checked; Menu.save(); Menu.render(); };
    root.querySelectorAll('[data-pm]').forEach((b) => { b.onclick = () => { P.partyMode = b.dataset.pm; Menu.save(); Menu.render(); }; });
    $('m-skills').onclick = Menu.openSkills;
    root.querySelectorAll('.party-slots [data-pi]').forEach((b) => { b.onclick = () => Menu.editPartyBot(Number(b.dataset.pi)); });
    root.querySelectorAll('.reroll').forEach((b) => { b.onclick = () => {
      if (P.scrap < 50) { MP.SFX.play('error'); return; }
      P.scrap -= 50; const i = Number(b.dataset.i);
      const used = new Set(P.missions.daily.map((m) => m.id));
      const pool = DAILY_POOL.filter((d) => !used.has(d.id));
      const m = pool[Math.floor(Math.random() * pool.length)];
      P.missions.daily[i] = { id: m.id, n: m.n[Math.floor(Math.random() * m.n.length)], progress: 0, reward: m.reward, done: false };
      Menu.save(); Menu.render(); MP.Advisor && MP.Advisor.event('menu.reroll', {});
    }; });
    // previews
    drawLoadoutPreview(root.querySelector('.lo-prev'), lo);
    const pm = root.querySelector('.m-play-map');
    if (pm && MP.World.land) { const c = pm.getContext('2d'); c.globalAlpha = 0.5; c.drawImage(Menu.miniWorld(), 0, 0, 90, 50); }
    globeCv = $('m-globe'); globeCtx = globeCv.getContext('2d');
    // the advisor's menu mount is a persistent element; re-home it inside the fresh DOM
    const slot = $('m-adv-slot');
    if (slot && Menu.advEl) slot.appendChild(Menu.advEl);
    Menu.renderResume();
  };

  Menu.miniWorld = function () {
    if (Menu._mw) return Menu._mw;
    const W = MP.World.W, H = MP.World.H;
    const cv = document.createElement('canvas'); cv.width = 180; cv.height = 100;
    const c = cv.getContext('2d'); const img = c.createImageData(180, 100);
    for (let y = 0; y < 100; y++) for (let x = 0; x < 180; x++) {
      const t = Math.floor(x / 180 * W) + Math.floor(y / 100 * H) * W;
      const i = (x + y * 180) * 4;
      if (MP.World.land[t]) { img.data[i] = 10; img.data[i + 1] = 10; img.data[i + 2] = 8; img.data[i + 3] = 255; }
    }
    c.putImageData(img, 0, 0);
    Menu._mw = cv;
    return cv;
  };

  function partySlot(i) {
    const b = P.party[i];
    if (!b) return `<button class="ps empty clickable" data-pi="${i}">＋ ADD BOT</button>`;
    const doc = C.DOCTRINES.find((d) => d.id === b.doctrine);
    const pup = P.partyMode === 'puppet';
    return `<button class="ps clickable" data-pi="${i}">${MP.Flags.img(b.flag, 'flag sm')}<div><b>${U.esc(b.name)}</b><span>${pup ? 'PUPPET · ' + (doc ? doc.name.toUpperCase() : '') : 'DOCTRINE ASSIGNED BY COMMAND'}</span></div></button>`;
  }

  function drawLoadoutPreview(cv, lo) {
    if (!cv) return;
    const c = cv.getContext('2d');
    const tc = C.TERRITORY_COLORS.find((t) => t.id === lo.territory) || C.TERRITORY_COLORS[0];
    c.fillStyle = '#2c3a22'; c.fillRect(0, 0, cv.width, cv.height);
    c.save(); c.beginPath(); c.ellipse(cv.width / 2, cv.height / 2, cv.width * 0.42, cv.height * 0.38, 0.1, 0, 7); c.clip();
    for (let y = 0; y < cv.height; y++) for (let x = 0; x < cv.width; x++) {
      let a = 0.4, col = tc.rgb;
      switch (lo.pattern) {
        case 'hazard': break; // a black outline (drawn below)
        case 'grid': a = (x % 6 === 0 || y % 6 === 0) ? 0.8 : 0.35; break;
        case 'dots': a = (x % 4 === 0 && y % 4 === 0) ? 0.9 : 0.35; break;
        case 'chevron': a = ((x + Math.abs((y % 8) - 4)) % 8) < 2 ? 0.8 : 0.35; break;
        case 'scan': a = y % 3 === 0 ? 0.8 : 0.35; break;
      }
      c.fillStyle = U.rgb(col, a); c.fillRect(x, y, 1, 1);
    }
    c.restore();
    c.strokeStyle = U.rgb(tc.rgb); c.lineWidth = 2; c.beginPath(); c.ellipse(cv.width / 2, cv.height / 2, cv.width * 0.42, cv.height * 0.38, 0.1, 0, 7); c.stroke();
    if (lo.pattern === 'hazard') { c.strokeStyle = '#16140e'; c.lineWidth = 3; c.beginPath(); c.ellipse(cv.width / 2, cv.height / 2, cv.width * 0.42, cv.height * 0.38, 0.1, 0, 7); c.stroke(); }
  }
  Menu.drawLoadoutPreview = drawLoadoutPreview;

  Menu.renderResume = async function () {
    const box = document.getElementById('m-resume');
    if (!box) return;
    const d = await MP.Game.hasSave();
    if (!d) { box.innerHTML = ''; return; }
    const mins = Math.floor((d.t - (d.playStart || 0)) / 60);
    box.innerHTML = `<div class="resume-bar"><img class="ico" src="${MP.Icons.url('emp', '#ffd21f', 40)}"><div class="op-t"><b>RESUME OPERATION</b><span>${U.esc(Menu.describeOpts(d.opts))} · ${mins} MIN IN · ${new Date(d.savedAt).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}</span></div><button class="btn primary" id="m-resume-go">RESUME</button><button class="btn sm" id="m-resume-x" title="Discard save">✕</button></div>`;
    // the menu may have been redrawn while the save was read: wire the buttons inside this box, not by id
    box.querySelector('#m-resume-go').onclick = async () => { Menu.hide(); const ok = await MP.Game.load(); if (!ok) { Menu.show(); } };
    box.querySelector('#m-resume-x').onclick = () => { MP.Game.clearSave(); box.innerHTML = ''; };
  };

  Menu.show = function () {
    root.style.display = '';
    Menu.dailyCheck();
    Menu.render();
    MP.SFX.startMenuMusic();
    if (MP.Advisor) {
      MP.Advisor.setMode('menu');
      if (Menu.lastResult) {
        const r = Menu.lastResult; Menu.lastResult = null;
        if (r.kind !== 'observed') setTimeout(() => MP.Advisor.event(r.kind === 'winter' ? 'menu.return_winter' : r.win ? 'menu.return_victory' : 'menu.return_defeat', { ending: MP.Game.ENDINGS[r.kind].title }), 600);
      }
    }
  };
  Menu.hide = function () { root.style.display = 'none'; MP.SFX.stopMenuMusic(); };

  // a short label for a match's options (resume bar)
  Menu.describeOpts = function (o) {
    const mode = o.mode === 'alien' ? 'ffa' : o.mode, aliens = o.aliens || o.mode === 'alien';
    return [(o.map === 'preset' ? 'PRE-SET ' : '') + String(mode || 'ffa').toUpperCase(), aliens ? (o.alienSide === 'armada' ? 'AS THE ARMADA' : 'ALIEN INVASION') : ''].filter(Boolean).join(' · ');
  };
  Menu.makeOpts = function (mode) {
    const lo = Menu.loadout(), r = P.rules;
    const tc = C.TERRITORY_COLORS.find((t) => t.id === lo.territory) || C.TERRITORY_COLORS[0];
    return {
      mode, bots: mode === 'watch' ? Math.min(100, r.bots + 1) : r.bots, teams: r.teams, difficulty: r.difficulty, minutes: r.minutes, winPct: r.winPct,
      peaceMinutes: r.peaceMinutes, startCredits: r.startCredits, nukes: r.nukes, weather: r.weather, council: r.council,
      seed: (Math.random() * 4294967295) >>> 0,
      player: { name: P.name, flag: P.flag, color: tc.rgb.slice(), pattern: lo.pattern, doctrine: lo.doctrine, missile: lo.missile, detonation: lo.detonation, skills: P.skills.slice() },
      party: (mode === 'ffa' || mode === 'alien') && P.partyOn ? P.party.slice(0, P.partyMode === 'puppet' ? 1 : C.PARTY_MAX).map((b) => Object.assign({}, b)) : [],
      map: 'custom',
      partyMode: P.partyMode,
    };
  };

  Menu.countryName = function (i) {
    const c = MP.World.countries ? MP.World.countries() : null;
    const x = c ? c.byIdx.get(i) : null;
    return x ? x.name : '';
  };
  // a pair of big option cards (WORLD, YOUR SIDE …)
  const cards = (key, list, cur) => `<div class="choice-row">${list.map((c) => `<button class="choice ${c.cls || ''} ${cur === c.v ? 'on' : ''}" data-${key}="${c.v}"><img class="ico" src="${MP.Icons.url(c.icon, cur === c.v ? (c.col || '#ffd21f') : '#8a8370', 40)}"><div><b>${c.t}</b><span>${c.d}</span></div></button>`).join('')}</div>`;
  Menu.WORLDS = [
    { v: 'preset', icon: 'flag', t: 'PRE-SET COUNTRIES', d: 'Real countries on real borders. Lead the one you pick.' },
    { v: 'custom', icon: 'globe', t: 'GENERATED WORLD', d: 'A fresh map of custom nations. Place your own.' },
  ];
  Menu.SIDES = [
    { v: 'earth', icon: 'shield', t: 'DEFEND EARTH', d: 'Lead a nation against the Void Armada.' },
    { v: 'armada', icon: 'orbit', cls: 'alien', col: '#7dff5a', t: 'COMMAND THE VOID ARMADA', d: 'Choose the landfall. Hyper-speed building, ×5 economy, orbital strikes. Take their world.' },
  ];
  // the country picker for pre-set countries (search + grid)
  const countryPicker = (list, total, search) => `<h4>YOUR COUNTRY</h4><input class="search" id="op-search" placeholder="SEARCH ${list.length} COUNTRIES" value="${U.esc(search)}"><div class="ctry-list" id="op-list"></div>`;
  const fillCountries = (body, list, total, search) => {
    const el = body.querySelector('#op-list'); if (!el) return;
    const q = search.toLowerCase();
    el.innerHTML = `<button class="ctry ${!P.presetCountry ? 'on' : ''}" data-ci="0"><span class="cf">⌖</span><b>CHOOSE ON THE MAP</b><i>click a country during the first seconds</i></button>` +
      list.filter((c) => !q || c.name.toLowerCase().includes(q)).map((c) => `<button class="ctry ${P.presetCountry === c.i ? 'on' : ''}" data-ci="${c.i}">${MP.Flags.img(c.flag || 'f:3a3524|nuke:ffd21f@0.5,0.5,0.3', 'flag sm')}<b>${U.esc(c.name)}</b><i>${(100 * c.tiles / total).toFixed(c.tiles / total > 0.01 ? 1 : 2)}% of the world</i></button>`).join('');
  };
  Menu.openOperation = function (kind) {
    const alien = kind === 'alien';
    const list = MP.World.playableCountries();
    const total = list.reduce((a, c) => a + c.tiles, 0);
    let search = '';
    MP.Advisor && MP.Advisor.event('menu.custom', {});
    modal('<div id="op-body"></div>', (box, close) => {
      const body = box.querySelector('#op-body');
      const render = () => {
        const mapPreset = !alien || P.alienMap !== 'custom';
        const armada = alien && P.alienSide === 'armada';
        const party = P.partyOn && !armada ? P.party.slice(0, P.partyMode === 'puppet' ? 1 : C.PARTY_MAX) : [];
        body.innerHTML = `<div class="mh"><span class="tag">OPERATION</span><h2>${alien ? 'ALIEN INVASION' : 'PRE-SET COUNTRIES'}</h2>
          <p class="dim">${alien ? 'The Void Armada lands after a countdown — 0:30 on pre-set countries, 5:00 on a generated world. It builds at hyper speed, earns five times as much and fires orbital strikes from the start. It never negotiates, and not every nation is interested in fighting it.' : 'Every nation starts on its real borders. Pick the country you will lead.'}</p></div>
          ${alien ? `<h4>YOUR SIDE</h4>${cards('side', Menu.SIDES, armada ? 'armada' : 'earth')}<h4>WORLD</h4>${cards('am', Menu.WORLDS.map((w) => Object.assign({}, w, { d: w.d + (w.v === 'preset' ? ' Landfall in 0:30.' : ' Landfall in 5:00.') })), mapPreset ? 'preset' : 'custom')}` : ''}
          ${armada ? `<p class="dim op-note">You command the fleet. ${mapPreset ? 'The world starts on its real borders.' : 'The nations spawn first.'} Click any land to choose where the mothership comes down — or let the fleet pick — and press <b>LAND NOW</b> at the top to come down before the countdown ends. No party, no alliances: nobody negotiates with the Armada.</p>`
            : mapPreset ? countryPicker(list, total, search) : '<p class="dim op-note">You place your own nation on the map, as in a normal match.</p>'}
          ${armada ? '' : `<h4>${P.partyMode === 'puppet' ? 'PUPPET-STATE' : 'PARTY'}</h4>
          ${party.length ? party.map((b, i) => `<div class="kv op-party"><span>${MP.Flags.img(b.flag, 'flag xs')} ${U.esc(b.name)}</span>${mapPreset ? `<select data-pc="${i}"><option value="0">COUNTRY: ${P.partyMode === 'puppet' ? 'CLICK ON THE MAP' : 'RANDOM'}</option>${list.map((c) => `<option value="${c.i}" ${b.country === c.i ? 'selected' : ''}>${U.esc(c.name)}</option>`).join('')}</select>` : ''}<select data-pd="${i}">${C.DOCTRINES.map((d) => `<option value="${d.id}" ${b.doctrine === d.id ? 'selected' : ''}>${d.name}</option>`).join('')}</select></div>`).join('')
            : '<p class="dim small">No party deployed: nobody is allied at the start. Add bots in the PARTY panel and tick “Deploy party” to bring allies.</p>'}`}
          <div class="row-btns"><button class="btn primary" id="op-go">${armada ? 'BEGIN THE INVASION' : alien ? 'START INVASION' : 'START OPERATION'}</button></div>`;
        fillCountries(body, list, total, search);
        const se = body.querySelector('#op-search');
        if (se) se.addEventListener('input', () => { search = se.value; fillCountries(body, list, total, search); });
      };
      body.addEventListener('click', (e) => {
        const am = e.target.closest('[data-am]');
        if (am) { P.alienMap = am.dataset.am; Menu.save(); render(); MP.SFX.play('click'); return; }
        const sd = e.target.closest('[data-side]');
        if (sd) { P.alienSide = sd.dataset.side; Menu.save(); render(); MP.SFX.play('click'); return; }
        const ct = e.target.closest('[data-ci]');
        if (ct) { P.presetCountry = Number(ct.dataset.ci) || 0; Menu.save(); fillCountries(body, list, total, search); MP.SFX.play('click'); return; }
        if (e.target.closest('#op-go')) {
          const mapPreset = !alien || P.alienMap !== 'custom';
          const o = Menu.makeOpts('ffa');
          o.map = mapPreset ? 'preset' : 'custom';
          if (alien) { o.aliens = true; o.alienSide = P.alienSide === 'armada' ? 'armada' : 'earth'; }
          if (mapPreset && o.alienSide !== 'armada') o.player.country = P.presetCountry || 0;
          close();
          Menu.startMatch(o);
        }
      });
      body.addEventListener('change', (e) => {
        const pc = e.target.closest('[data-pc]'), pd = e.target.closest('[data-pd]');
        if (pc) { P.party[Number(pc.dataset.pc)].country = Number(pc.value) || 0; Menu.save(); }
        if (pd) { P.party[Number(pd.dataset.pd)].doctrine = pd.value; Menu.save(); }
      });
      render();
    });
  };
  Menu.startMatch = function (opts) {
    if (!opts) opts = Menu.makeOpts('ffa');
    Menu.lastOpts = Object.assign({}, opts, { seed: (Math.random() * 4294967295) >>> 0 });
    MP.audio.unlock();
    if (MP.settings.get('fullscreen', true)) MP.enterFullscreen();
    Menu.hide();
    document.getElementById('modal-root').innerHTML = '';
    MP.Game.newMatch(opts);
  };

  // ---------------- modals ----------------
  function modal(html, setup, opts) { return MP.HUD.modal(html, setup, opts); }

  Menu.openDossier = function () {
    MP.Advisor && MP.Advisor.event('menu.dossier', {});
    const lo = Menu.loadout();
    const doc = C.DOCTRINES.find((d) => d.id === lo.doctrine);
    modal(`<div class="mh"><span class="tag">DOSSIER</span><div class="ni-head">${MP.Flags.img(P.flag, 'flag xl')}<h2>${U.esc(P.name)}</h2></div></div>
      <div class="kv"><span>DOCTRINE</span><b>${doc ? doc.name.toUpperCase() : ''}</b></div>
      <div class="kv"><span>LOADOUT</span><b>${P.active + 1} OF ${Menu.slotsUnlocked()}</b></div>
      <div class="kv"><span>LEVEL</span><b>${P.level} · ${Menu.rankName(P.level)}</b></div>
      <div class="kv"><span>WINS</span><b>${P.wins}</b></div>
      <div class="kv"><span>WIN STREAK</span><b>${P.streak} <span class="dim">BEST ${P.best}</span></b></div>
      <div class="kv"><span>MATCHES</span><b>${P.matches} <span class="dim">· SURVIVED ${P.survived}</span></b></div>
      <div class="row-btns"><button class="btn primary" data-a="nation">EDIT NATION</button><button class="btn" data-a="doctrine">DOCTRINE</button></div>
      <button class="btn wide" data-a="loadouts">LOADOUTS</button>
      <button class="btn wide" data-a="comm">COMMENDATIONS ${Object.keys(P.commend).length}/20 · ENDINGS ${Menu.endingsFound()}/${Menu.ENDING_KEYS.length}</button>`,
    (box, close) => box.addEventListener('click', (e) => {
      const b = e.target.closest('[data-a]'); if (!b) return;
      close();
      ({ nation: () => Menu.openNationEditor(null), doctrine: () => Menu.openDoctrines(P.active), loadouts: Menu.openLoadouts, comm: Menu.openCommendations })[b.dataset.a]();
    }));
  };

  // nation / party-bot editor
  Menu.openNationEditor = function (botIndex) {
    const isBot = botIndex != null;
    const src = isBot ? (P.party[botIndex] || { name: C.BOT_NAMES[Math.floor(Math.random() * C.BOT_NAMES.length)], flag: 'cc:' + MP.Flags.list[Math.floor(Math.random() * MP.Flags.list.length)].code, doctrine: 'homeland' }) : P;
    const st = { name: src.name, flag: src.flag, doctrine: src.doctrine || 'homeland', tab: src.flag.startsWith('cc:') ? 'country' : 'build', search: '',
      b: { layout: 'h3', colors: ['ffd21f', '111111', 'e8112d'], emblem: 'nuke', emblemColor: 'ffd21f' } };
    const pupMode = isBot && P.partyMode === 'puppet';
    const m = modal(`<div class="mh"><span class="tag">${isBot ? (pupMode ? 'PUPPET-STATE' : 'PARTY · BOT COMMANDER') : 'TOP SECRET'}</span><h2>${isBot ? (pupMode ? 'PUPPET-STATE' : 'PARTY BOT') : 'YOUR NATION'}</h2></div>
      <div class="ne-top"><img class="flag xl" id="ne-flag"><div class="ne-name"><input id="ne-name" maxlength="24" spellcheck="false"><span class="dim" id="ne-count"></span>
      ${pupMode ? `<select id="ne-doc">${C.DOCTRINES.map((d) => `<option value="${d.id}">${d.name}</option>`).join('')}</select>` : isBot ? '<span class="dim small">Doctrine and drop zone are assigned by command. Switch to PUPPET-STATE to choose them.</span>' : ''}</div></div>
      <div class="tabs"><button class="btn" data-tab="build">BUILD</button><button class="btn" data-tab="country">COUNTRY</button></div>
      <div id="ne-body"></div>
      <div class="row-btns"><button class="btn primary" id="ne-save">SAVE</button>${isBot && P.party[botIndex] ? '<button class="btn danger" id="ne-del">REMOVE</button>' : ''}</div>`, (box, close) => {
      const flagEl = box.querySelector('#ne-flag'), nameEl = box.querySelector('#ne-name'), cnt = box.querySelector('#ne-count');
      nameEl.value = st.name;
      const sync = () => { flagEl.src = MP.Flags.url(st.flag, 120, 80); cnt.textContent = nameEl.value.length + '/24'; box.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === st.tab)); };
      nameEl.addEventListener('input', () => { nameEl.value = nameEl.value.toUpperCase().replace(/[^A-Z0-9 \-'.]/g, ''); sync(); MP.SFX.play('type'); });
      const docSel = box.querySelector('#ne-doc'); if (docSel) { docSel.value = st.doctrine; docSel.onchange = () => { st.doctrine = docSel.value; }; }
      const body = box.querySelector('#ne-body');
      const renderBody = () => {
        if (st.tab === 'country') {
          body.onclick = null; // the BUILD tab's handler must not run here (it would rebuild the custom flag over the country pick)
          body.innerHTML = `<input class="search" id="ne-search" placeholder="SEARCH" value="${U.esc(st.search)}"><div class="flag-grid" id="ne-grid"></div>`;
          const grid = body.querySelector('#ne-grid');
          const fill = () => {
            const q = st.search.toLowerCase();
            grid.innerHTML = MP.Flags.list.filter((f) => !q || f.name.toLowerCase().includes(q) || f.code.toLowerCase() === q)
              .map((f) => `<button class="fg ${st.flag === 'cc:' + f.code ? 'on' : ''}" data-cc="${f.code}" title="${U.esc(f.name)}" data-silent="1"><img src="${MP.Flags.url('cc:' + f.code, 54, 36)}"></button>`).join('');
          };
          fill();
          body.querySelector('#ne-search').addEventListener('input', (e) => { st.search = e.target.value; fill(); });
          grid.addEventListener('click', (e) => {
            const b = e.target.closest('[data-cc]'); if (!b) return;
            st.flag = 'cc:' + b.dataset.cc;
            const nm = MP.Flags.byCode[b.dataset.cc].name.toUpperCase();
            if (!isBot && (nameEl.value === P.name || !nameEl.value)) nameEl.value = nm.slice(0, 24);
            grid.querySelectorAll('.fg').forEach((x) => x.classList.toggle('on', x === b));
            MP.SFX.play('click'); sync();
          });
        } else {
          const Lay = MP.Flags.LAYOUTS.find((l) => l.id === st.b.layout);
          body.innerHTML = `<div class="fb-sec"><span>LAYOUT</span><div class="fb-opts">${MP.Flags.LAYOUTS.map((l) => `<button class="fbo ${l.id === st.b.layout ? 'on' : ''}" data-lay="${l.id}" title="${l.name}" data-silent="1"><img src="${MP.Flags.url(l.make(['ffd21f', '111111', 'e8112d']), 42, 28)}"></button>`).join('')}</div></div>
            ${[0, 1, 2].slice(0, Lay.n).map((i) => `<div class="fb-sec"><span>COLOUR ${i + 1}</span><div class="sw">${MP.Flags.PALETTE.map((c) => `<button class="swc ${st.b.colors[i] === c ? 'on' : ''}" data-ci="${i}" data-c="${c}" style="background:#${c}" data-silent="1"></button>`).join('')}</div></div>`).join('')}
            <div class="fb-sec"><span>EMBLEM</span><div class="fb-opts">${MP.Flags.EMBLEMS.map((e) => `<button class="fbo em ${e === st.b.emblem ? 'on' : ''}" data-em="${e}" title="${e}" data-silent="1"><img src="${MP.Flags.url(e === 'none' ? 'f:222' : 'f:222|' + e + ':ffd21f@0.5,0.5,0.32', 42, 28)}"></button>`).join('')}</div></div>
            <div class="fb-sec"><span>EMBLEM COLOUR</span><div class="sw">${MP.Flags.PALETTE.map((c) => `<button class="swc ${st.b.emblemColor === c ? 'on' : ''}" data-ec="${c}" style="background:#${c}" data-silent="1"></button>`).join('')}</div></div>`;
          body.onclick = (e) => {
            const b = e.target.closest('button'); if (!b) return;
            if (!b.dataset.lay && !b.dataset.ci && !b.dataset.em && !b.dataset.ec) return;
            if (b.dataset.lay) st.b.layout = b.dataset.lay;
            if (b.dataset.ci) st.b.colors[Number(b.dataset.ci)] = b.dataset.c;
            if (b.dataset.em) st.b.emblem = b.dataset.em;
            if (b.dataset.ec) st.b.emblemColor = b.dataset.ec;
            st.flag = MP.Flags.build(st.b);
            MP.SFX.play('click'); renderBody(); sync();
          };
        }
      };
      box.querySelectorAll('[data-tab]').forEach((b) => { b.onclick = () => { st.tab = b.dataset.tab; if (st.tab === 'build' && st.flag.startsWith('cc:')) st.flag = MP.Flags.build(st.b); renderBody(); sync(); }; });
      renderBody(); sync();
      box.querySelector('#ne-save').onclick = () => {
        const name = (nameEl.value || 'NATION').trim().slice(0, 24) || 'NATION';
        if (isBot) {
          const bot = { name, flag: st.flag, doctrine: st.doctrine };
          if (P.party.length >= (P.partyMode === 'puppet' ? 1 : C.PARTY_MAX) && !P.party[botIndex]) { MP.Advisor && MP.Advisor.event('menu.party_full', {}); return; }
          P.party[botIndex] = bot; P.party = P.party.filter(Boolean); P.partyOn = true;
          MP.Advisor && MP.Advisor.event('menu.party_add', { name });
        } else { P.name = name; P.flag = st.flag; MP.Advisor && MP.Advisor.event('menu.nation_saved', { name }); }
        Menu.save(); close(); Menu.render(); MP.SFX.play('researchDone');
      };
      const del = box.querySelector('#ne-del');
      if (del) del.onclick = () => { const nm = P.party[botIndex].name; P.party.splice(botIndex, 1); if (!P.party.length) P.partyOn = false; Menu.save(); close(); Menu.render(); MP.Advisor && MP.Advisor.event('menu.party_remove', { name: nm }); };
    });
    return m;
  };
  Menu.editPartyBot = function (i) { Menu.openNationEditor(Math.min(i, P.party.length)); };

  Menu.openLoadouts = function () {
    MP.Advisor && MP.Advisor.event('menu.loadouts', {});
    const slots = Menu.slotsUnlocked();
    let sel = P.active;
    const m = modal('<div id="lo-body"></div>', (box, close) => {
      const body = box.querySelector('#lo-body');
      const render = () => {
        const lo = P.loadouts[sel];
        const doc = C.DOCTRINES.find((d) => d.id === lo.doctrine);
        const name = (arr, id) => (arr.find((x) => x.id === id) || arr[0]).name.toUpperCase();
        body.innerHTML = `<div class="mh"><span class="tag">TOP SECRET</span><h2>LOADOUTS</h2></div>
          <div class="lo-tabs">${[0, 1, 2, 3, 4].map((i) => `<button class="lo-tab ${i === sel ? 'on' : ''} ${i >= slots ? 'lock' : ''}" data-s="${i}">${i >= slots ? '🔒' : ''}${i + 1}</button>`).join('')}</div>
          <h3>LOADOUT ${sel + 1} ${sel === P.active ? '<span class="g">IN USE</span>' : `<button class="btn sm" id="lo-use">USE</button>`}</h3>
          <div class="kv"><span>DOCTRINE</span><b class="v">${doc.name.toUpperCase()}</b><button class="btn" data-ch="doctrine">CHANGE</button></div>
          <p class="dim small">${doc.desc.toUpperCase()}</p>
          <div class="lo-prevs"><canvas id="lo-ter" width="180" height="110"></canvas><canvas id="lo-mis" width="150" height="110"></canvas><canvas id="lo-det" width="120" height="110"></canvas></div>
          <div class="kv"><span>TERRITORY</span><b class="v">${name(C.TERRITORY_COLORS, lo.territory)}</b><button class="btn" data-ch="territory">CHANGE</button></div>
          <div class="kv"><span>PATTERN</span><b class="v">${name(C.PATTERNS, lo.pattern)}</b><button class="btn" data-ch="pattern">CHANGE</button></div>
          <div class="kv"><span>MISSILE</span><b class="v">${name(C.MISSILE_STYLES, lo.missile)}</b><button class="btn" data-ch="missile">CHANGE</button></div>
          <div class="kv"><span>DETONATION</span><b class="v">${name(C.DETONATIONS, lo.detonation)}</b><button class="btn" data-ch="detonation">CHANGE</button></div>`;
        drawLoadoutPreview(body.querySelector('#lo-ter'), lo);
        const mc = body.querySelector('#lo-mis').getContext('2d');
        mc.fillStyle = '#121109'; mc.fillRect(0, 0, 150, 110);
        mc.strokeStyle = lo.missile === 'ghost' ? 'rgba(255,210,31,0.35)' : '#ffd21f'; mc.lineWidth = lo.missile === 'ghost' ? 1.5 : 2.5;
        if (lo.missile === 'tracer') mc.setLineDash([8, 5]);
        mc.beginPath(); mc.moveTo(lo.missile === 'comet' ? 70 : 20, lo.missile === 'comet' ? 38 : 95); mc.quadraticCurveTo(80, 0, 130, 40); mc.stroke(); mc.setLineDash([]);
        mc.fillStyle = '#fff'; mc.beginPath(); mc.arc(130, 40, 5, 0, 7); mc.fill();
        const dc = body.querySelector('#lo-det').getContext('2d');
        const dcol = (C.DETONATIONS.find((d) => d.id === lo.detonation) || C.DETONATIONS[0]).rgb;
        dc.fillStyle = '#121109'; dc.fillRect(0, 0, 120, 110);
        const g = dc.createRadialGradient(60, 55, 0, 60, 55, 46); g.addColorStop(0, '#fff'); g.addColorStop(0.35, U.rgb(dcol)); g.addColorStop(1, U.rgb(dcol, 0));
        dc.fillStyle = g; dc.beginPath(); dc.arc(60, 55, 46, 0, 7); dc.fill();
        dc.strokeStyle = U.rgb(dcol, 0.8); dc.lineWidth = 3; dc.beginPath(); dc.arc(60, 55, 40, 0, 7); dc.stroke();
        const use = body.querySelector('#lo-use'); if (use) use.onclick = () => { P.active = sel; Menu.save(); render(); Menu.render(); };
      };
      body.addEventListener('click', (e) => {
        const t = e.target.closest('[data-s]');
        if (t) { const s = Number(t.dataset.s); if (s >= slots) { MP.SFX.play('error'); MP.HUD.toast(`Loadout ${s + 1} unlocks at level ${[0, 0, 5, 10, 20][s]}`, 'bad'); return; } sel = s; render(); return; }
        const ch = e.target.closest('[data-ch]');
        if (ch) {
          if (ch.dataset.ch === 'doctrine') { Menu.openDoctrines(sel, () => { render(); Menu.render(); }); return; }
          Menu.openPicker(ch.dataset.ch, sel, () => { render(); Menu.render(); });
        }
      });
      render();
    });
    return m;
  };

  Menu.openDoctrines = function (slot, done) {
    modal(`<div class="mh"><span class="tag">TOP SECRET</span><h2>DOCTRINE</h2><p class="dim">A doctrine is a standing order for the whole war.</p></div>
      <div class="doc-list">${C.DOCTRINES.map((d) => { const locked = false; const on = P.loadouts[slot].doctrine === d.id;
        return `<button class="doc ${on ? 'on' : ''} ${locked ? 'locked' : ''}" data-d="${d.id}"><img src="${MP.Icons.url(d.icon, on ? '#0a0a08' : '#ece6cf', 40)}"><div><b>${d.name.toUpperCase()}${d.original ? ' <i class="new">NEW</i>' : ''}</b><span>${d.quote ? '“' + d.quote.toUpperCase() + '” · ' : ''}${d.desc.toUpperCase()}</span></div>${locked ? '<span class="lk">🔒</span>' : ''}</button>`; }).join('')}</div>`,
    (box, close) => box.addEventListener('click', (e) => {
      const b = e.target.closest('[data-d]'); if (!b) return;
      const d = C.DOCTRINES.find((x) => x.id === b.dataset.d);

      P.loadouts[slot].doctrine = d.id; Menu.save(); close();
      MP.Advisor && MP.Advisor.event('menu.doctrine', { doctrine: d.name });
      if (done) done(); else Menu.render();
    }));
  };

  const PICK = { territory: () => C.TERRITORY_COLORS, pattern: () => C.PATTERNS, missile: () => C.MISSILE_STYLES, detonation: () => C.DETONATIONS };
  Menu.openPicker = function (kind, slot, done) {
    const list = PICK[kind]();
    modal(`<div class="mh"><span class="tag">LOADOUT ${slot + 1}</span><h2>${kind.toUpperCase()}</h2></div>
      <div class="pick-list">${list.map((it) => { const own = P.owned[kind].includes(it.id); const on = P.loadouts[slot][kind] === it.id;
        return `<button class="pk ${on ? 'on' : ''} ${own ? '' : 'locked'}" data-id="${it.id}">${it.rgb ? `<i class="sw" style="background:${U.rgb(it.rgb)}"></i>` : ''}<b>${it.name.toUpperCase()}</b>${own ? '' : `<span class="price">${it.price} SCRAP</span>`}</button>`; }).join('')}</div>`,
    (box, close) => box.addEventListener('click', (e) => {
      const b = e.target.closest('[data-id]'); if (!b) return;
      const it = list.find((x) => x.id === b.dataset.id);
      if (!P.owned[kind].includes(it.id)) {
        if (P.scrap < it.price) { MP.SFX.play('error'); MP.HUD.toast('Not enough scrap — complete missions', 'bad'); return; }
        P.scrap -= it.price; P.owned[kind].push(it.id); MP.SFX.play('coin');
        MP.Advisor && MP.Advisor.event('menu.unlock', { item: it.name });
      }
      P.loadouts[slot][kind] = it.id; Menu.save(); close(); if (done) done();
    }));
  };

  Menu.openShop = function () {
    MP.Advisor && MP.Advisor.event('menu.shop', {});
    const cats = [['territory', 'TERRITORY COLOURS'], ['pattern', 'PATTERNS'], ['missile', 'MISSILE TRAILS'], ['detonation', 'DETONATIONS']];
    const m = modal('<div id="shop-body"></div>', (box) => {
      const body = box.querySelector('#shop-body');
      const render = () => {
        body.innerHTML = `<div class="mh"><span class="tag">ARMORY</span><h2>REQUISITIONS</h2><p class="dim">Spend scrap earned from missions and matches. <b class="y">${U.fmtInt(P.scrap)} SCRAP</b></p></div>` +
          cats.map(([k, t]) => `<h4>${t}</h4><div class="pick-list">${PICK[k]().map((it) => { const own = P.owned[k].includes(it.id);
            return `<button class="pk ${own ? 'owned' : ''}" data-k="${k}" data-id="${it.id}">${it.rgb ? `<i class="sw" style="background:${U.rgb(it.rgb)}"></i>` : ''}<b>${it.name.toUpperCase()}</b><span class="price">${own ? 'OWNED' : it.price + ' SCRAP'}</span></button>`; }).join('')}</div>`).join('');
      };
      body.addEventListener('click', (e) => {
        const b = e.target.closest('[data-k]'); if (!b) return;
        const k = b.dataset.k, it = PICK[k]().find((x) => x.id === b.dataset.id);
        if (P.owned[k].includes(it.id)) return;
        if (P.scrap < it.price) { MP.SFX.play('error'); return; }
        P.scrap -= it.price; P.owned[k].push(it.id); Menu.save(); MP.SFX.play('coin'); render(); Menu.render();
        MP.Advisor && MP.Advisor.event('menu.unlock', { item: it.name });
      });
      render();
    });
    return m;
  };

  Menu.openSkills = function () {
    const m = modal('<div id="sk-body"></div>', (box) => {
      box.classList.add('sk-modal');
      const body = box.querySelector('#sk-body');
      const render = () => {
        const pts = Menu.skillPoints();
        body.innerHTML = `<div class="mh"><span class="tag">COMMAND</span><h2>SKILL TREE</h2><p class="dim">Level ${P.level} · <b class="y">${pts} POINT${pts === 1 ? '' : 'S'} AVAILABLE</b> · one point per level · respec is free</p></div>
          <div class="sk-tree">${C.SKILL_BRANCHES.map((br) => `<div class="sk-col"><h4>${br.name}</h4>${C.SKILLS.filter((k) => k.branch === br.id).map((k) => {
            const own = P.skills.includes(k.id), reqOk = !k.req || P.skills.includes(k.req), afford = pts >= k.cost;
            const st = own ? 'own' : reqOk && afford ? 'avail' : 'lock';
            const req = k.req ? C.SKILLS.find((x) => x.id === k.req) : null;
            return `<button class="sk ${st}" data-sk="${k.id}"><b>${k.name.toUpperCase()}</b><i>${k.cost} PT${k.cost > 1 ? 'S' : ''}</i><span>${k.desc}</span>${req && !reqOk ? `<em>REQUIRES ${req.name.toUpperCase()}</em>` : ''}</button>`;
          }).join('')}</div>`).join('')}</div>
          <div class="row-btns"><button class="btn danger" id="sk-reset">RESPEC (FREE)</button></div>`;
      };
      body.addEventListener('click', (e) => {
        if (e.target.closest('#sk-reset')) { P.skills = []; Menu.save(); render(); Menu.render(); MP.SFX.play('close'); return; }
        const b = e.target.closest('[data-sk]'); if (!b) return;
        const k = C.SKILLS.find((x) => x.id === b.dataset.sk);
        if (P.skills.includes(k.id)) {
          // refund (and anything that depends on it)
          const drop = new Set([k.id]); let grew = true;
          while (grew) { grew = false; for (const x of C.SKILLS) if (x.req && drop.has(x.req) && !drop.has(x.id) && P.skills.includes(x.id)) { drop.add(x.id); grew = true; } }
          P.skills = P.skills.filter((id) => !drop.has(id));
          MP.SFX.play('close');
        } else {
          if (k.req && !P.skills.includes(k.req)) { MP.SFX.play('error'); return; }
          if (Menu.skillPoints() < k.cost) { MP.SFX.play('error'); MP.HUD.toast('Not enough skill points — level up to earn more', 'bad'); return; }
          P.skills.push(k.id); MP.SFX.play('researchDone');
          MP.Advisor && MP.Advisor.event('menu.unlock', { item: k.name });
        }
        Menu.save(); render(); Menu.render();
      });
      render();
    });
    return m;
  };

  Menu.openRanks = function () {
    modal(`<div class="mh"><span class="tag">SERVICE RECORD</span><h2>RANKS</h2><p class="dim">Level ${P.level} · ${U.fmtInt(P.xp)} / ${U.fmtInt(xpNeed(P.level))} XP to next level</p></div>
      <div class="ranks">${RANKS.map(([lv, n]) => `<div class="rk ${P.level >= lv ? 'on' : ''} ${Menu.rankName(P.level) === n ? 'cur' : ''}"><span>LV ${lv}</span><b>${n}</b></div>`).join('')}</div>
      <h4>UNLOCKS</h4><p class="dim small">Every doctrine is open from the start. Each level grants 1 skill point for the skill tree (${Menu.skillPoints()} unspent).</p><div class="ranks">
      <div class="rk ${P.level >= 5 ? 'on' : ''}"><span>LV 5</span><b>LOADOUT SLOT 3</b></div><div class="rk ${P.level >= 10 ? 'on' : ''}"><span>LV 10</span><b>LOADOUT SLOT 4</b></div><div class="rk ${P.level >= 20 ? 'on' : ''}"><span>LV 20</span><b>LOADOUT SLOT 5</b></div></div>`);
  };

  // the endings you can discover (OUTPACED and OUTLASTED count as FALLEN; spectating discovers nothing)
  Menu.ENDING_KEYS = ['domination', 'last', 'timeout_win', 'alliance', 'council', 'lunar', 'lunar_alliance', 'winter', 'lunar_loss', 'surrender', 'eliminated', 'resign'];
  Menu.endingsFound = () => Menu.ENDING_KEYS.filter((k) => P.endings[k]).length;
  Menu.openCommendations = function () {
    const E = MP.Game.ENDINGS;
    const endKeys = Menu.ENDING_KEYS;
    modal(`<div class="mh"><span class="tag">SERVICE RECORD</span><h2>COMMENDATIONS ${Object.keys(P.commend).length}/20</h2></div>
      <div class="comm">${COMMENDATIONS.map((c) => `<div class="cm ${P.commend[c.id] ? 'on' : ''}"><b>${P.commend[c.id] ? '★' : '☆'} ${c.name.toUpperCase()}</b><span>${c.desc}</span></div>`).join('')}</div>
      <h4>ENDINGS ${Menu.endingsFound()}/${Menu.ENDING_KEYS.length}</h4>
      <div class="comm">${endKeys.map((k) => `<div class="cm ${P.endings[k] ? 'on' : ''}"><b>${P.endings[k] ? E[k].title : '▒▒▒▒▒▒▒▒'}</b><span>${P.endings[k] ? E[k].desc : 'Not yet witnessed.'}</span></div>`).join('')}</div>`);
  };

  Menu.ALIEN_OPTS = [
    { v: 'off', icon: 'troops', t: 'NO INVASION', d: 'Nations against nations.' },
    { v: 'earth', icon: 'shield', t: 'DEFEND EARTH', d: 'The Void Armada lands; you lead a nation.' },
    { v: 'armada', icon: 'orbit', cls: 'alien', col: '#7dff5a', t: 'PLAY AS THE ARMADA', d: 'You choose the landfall and take their world.' },
  ];
  // the options a custom match starts with: rules + world + alien invasion
  Menu.customOpts = function (mode) {
    const r = P.rules, o = Menu.makeOpts(mode);
    o.map = r.world === 'preset' ? 'preset' : 'custom';
    o.aliens = r.aliens === 'earth' || r.aliens === 'armada';
    o.alienSide = r.aliens === 'armada' ? 'armada' : 'earth';
    o.alienGrace = r.alienGrace || 0;
    if (o.map === 'preset' && o.alienSide !== 'armada') o.player.country = P.presetCountry || 0;
    return o;
  };
  Menu.openCustom = function () {
    MP.Advisor && MP.Advisor.event('menu.custom', {});
    const r = P.rules;
    const list = MP.World.playableCountries().slice().sort((a, b) => a.name.localeCompare(b.name));
    const fmtGrace = (v) => (v > 0 ? U.fmtTime(v) : 'AUTO · ' + (r.world === 'preset' ? '0:30' : '5:00'));
    modal('<div id="cr-body"></div>', (box, close) => {
      const body = box.querySelector('#cr-body');
      const render = () => {
        const preset = r.world === 'preset', aliens = r.aliens !== 'off' && r.aliens != null, armada = r.aliens === 'armada';
        body.innerHTML = `<div class="mh"><span class="tag">OPERATIONS</span><h2>MATCH RULES</h2></div>
          <h4>WORLD</h4>${cards('world', Menu.WORLDS, preset ? 'preset' : 'custom')}
          ${preset && !armada ? `<label class="cr-ctry">YOUR COUNTRY <select id="cr-ctry"><option value="0">CHOOSE ON THE MAP (first seconds of the match)</option>${list.map((c) => `<option value="${c.i}" ${P.presetCountry === c.i ? 'selected' : ''}>${U.esc(c.name)}</option>`).join('')}</select></label>` : ''}
          <h4>ALIEN INVASION</h4>${cards('aliens', Menu.ALIEN_OPTS, aliens ? r.aliens : 'off')}
          <div class="rules">
            ${aliens ? `<label>LANDFALL <b id="cr-grace-v">${fmtGrace(r.alienGrace)}</b><input type="range" min="0" max="600" step="30" value="${r.alienGrace || 0}" id="cr-grace"></label>` : ''}
            ${preset ? `<label>AI NATIONS <b>EVERY REAL COUNTRY · ${list.length}</b><input type="range" disabled value="100"></label>` : `<label>AI NATIONS <b id="cr-bots-v">${r.bots}</b><input type="range" min="1" max="99" value="${r.bots}" id="cr-bots"></label>`}
            <label>MATCH LENGTH <b id="cr-min-v">${r.minutes}:00</b><input type="range" min="10" max="90" step="5" value="${r.minutes}" id="cr-min"></label>
            <label>WIN AT LAND % <b id="cr-win-v">${r.winPct}%</b><input type="range" min="20" max="100" step="5" value="${r.winPct}" id="cr-win"></label>
            <label>PEACE TIMER <b id="cr-peace-v">${r.peaceMinutes}:00</b><input type="range" min="0" max="15" value="${r.peaceMinutes}" id="cr-peace"></label>
            <label>STARTING CREDITS <b id="cr-cr-v">${U.fmtK(r.startCredits)}</b><input type="range" min="0" max="100000" step="5000" value="${r.startCredits}" id="cr-cr"></label>
            <label>DIFFICULTY <select id="cr-diff">${Object.keys(C.DIFFICULTY).map((d) => `<option ${d === r.difficulty ? 'selected' : ''} value="${d}">${d.toUpperCase()}</option>`).join('')}</select></label>
            <label class="ck"><input type="checkbox" id="cr-nukes" ${r.nukes ? 'checked' : ''}> STRATEGIC WEAPONS (DEFCON)</label>
            <label class="ck"><input type="checkbox" id="cr-weather" ${r.weather ? 'checked' : ''}> WEATHER FRONTS</label>
            <label class="ck"><input type="checkbox" id="cr-council" ${r.council ? 'checked' : ''}> GLOBAL COUNCIL</label>
          </div>
          ${armada ? '<p class="dim small op-note">As the Armada: click land to choose your landfall, LAND NOW at the top brings the fleet down early. No party and no diplomacy. In TEAMS, every bloc of nations is against you.</p>' : ''}
          <div class="row-btns"><button class="btn primary" id="cr-ffa">START FREE-FOR-ALL</button><button class="btn" id="cr-teams">START TEAMS · ${r.teams}</button><button class="btn" id="cr-watch">WATCH</button></div>`;
        const bind = (id, key, fmt, num) => { const el = body.querySelector('#' + id); if (!el) return; el.addEventListener('input', () => { r[key] = num ? Number(el.value) : el.value; const v = body.querySelector('#' + id + '-v'); if (v) v.textContent = fmt(r[key]); Menu.save(); }); };
        bind('cr-bots', 'bots', (v) => v, true); bind('cr-min', 'minutes', (v) => v + ':00', true); bind('cr-win', 'winPct', (v) => v + '%', true);
        bind('cr-peace', 'peaceMinutes', (v) => v + ':00', true); bind('cr-cr', 'startCredits', (v) => U.fmtK(v), true); bind('cr-diff', 'difficulty', (v) => v, false);
        bind('cr-grace', 'alienGrace', fmtGrace, true);
        for (const k of ['nukes', 'weather', 'council']) body.querySelector('#cr-' + k).addEventListener('change', (e) => { r[k] = e.target.checked; Menu.save(); });
        const ct = body.querySelector('#cr-ctry'); if (ct) ct.addEventListener('change', () => { P.presetCountry = Number(ct.value) || 0; Menu.save(); });
        const go = (mode) => { close(); Menu.startMatch(Menu.customOpts(mode)); };
        body.querySelector('#cr-ffa').onclick = () => go('ffa');
        body.querySelector('#cr-teams').onclick = () => go('teams');
        body.querySelector('#cr-watch').onclick = () => go('watch');
      };
      body.addEventListener('click', (e) => {
        const w = e.target.closest('[data-world]');
        if (w) { r.world = w.dataset.world === 'preset' ? 'preset' : 'custom'; Menu.save(); render(); MP.SFX.play('click'); return; }
        const a = e.target.closest('[data-aliens]');
        if (a) { r.aliens = a.dataset.aliens; Menu.save(); render(); MP.SFX.play('click'); }
      });
      render();
    });
  };
  Menu.openHowTo = function () {
    MP.Advisor && MP.Advisor.event('menu.how_to_play', {});
    const def = (t) => C.DEFENSE[t];
    modal(`<div class="mh"><span class="tag">BRIEFING</span><h2>HOW TO PLAY</h2></div><div class="howto">
      <h4>SPAWN & EXPAND</h4><p>Click open land to choose where your nation begins (${C.SPAWN_SECONDS}s). Then click unclaimed land to expand; the attack presets (10–75%) set how many troops go. Click a neighbour's land to attack it — where you click is where your forces concentrate. <b>Middle-click</b> (or Alt+click) any nation for orders (Info · Attack · Boat · Ally · Truce · Target · Embargo · Gift · Ask · Cede · Focus). Right-click cancels.</p>
      <h4>PRE-SET COUNTRIES & ALIEN INVASION</h4><p>Lead a real country on real borders: pick it in the setup or click it on the map during the first seconds. In ALIEN INVASION the Void Armada lands after a countdown (0:30 on pre-set countries, 5:00 on a generated world). It builds at hyper speed, earns five times as much and fires orbital strikes from the start. No one is allied except your party — and not every nation cares to fight it. Pick <b>your side</b> and <b>the world</b> in the setup: defend Earth, or <b>command the Armada</b> yourself — click any land to choose where the mothership comes down (a green ring previews the landing zone) and press <b>LAND NOW</b> at the top to land before the countdown ends. The Armada never negotiates: no alliances, truces, gifts or Council votes. <b>CUSTOM</b> match rules combine everything: either world, any mode (free-for-all, teams, watch), with or without the invasion, on either side, and your own landfall countdown. TEAMS on pre-set countries are regional blocs of about equal land, west to east; your bloc is always team 1.</p>
      <h4>LAND</h4><p>Old land is <b>dug in</b> — it costs ×${C.DUG_IN_MULT} the troops. Land with <b>wide diagonal bands</b> was taken recently and is fresh — soft (hover it: the readout says SOFT or DUG IN). Plain, solid land is dug in. Trench Warfare land never shows bands — it digs in at once. Fallout softens any line. Highlands and mountains cost more and slow the advance. Attacks far from your cities and logistics hubs suffer <b>supply</b> penalties; pockets cut off from your capital starve, and fully encircled pockets are annexed.</p>
      <h4>BUILDINGS (1–8)</h4><p><b>City</b> +25k troop cap per level · <b>Port</b> trade ships & warships · <b>Factory</b> sends convoys to cities, ports and factories within ${C.FACTORY_RANGE} tiles (each level doubles convoys and gold) · <b>Logistics Hub</b> links everything within ${C.HUB_RANGE} tiles with white roads, convoys 25% faster and reach 2 stops · <b>Enrichment</b> must sit on a free ☢ deposit — without one uranium caps at ${C.URANIUM_CAP_NO_DEPOSIT} · <b>Fort</b> attackers pay ×5 troops and move ×3 slower within ${C.FORT_RADIUS} tiles (range doubles per level; Fortress keeps 50 tiles but each level adds ×5 / ×3 up to ×15; Trench reaches 100 tiles and up to ×7) · <b>Warship</b> picks its own targets, captures enemy trade ships; click it then click the sea to set a patrol · <b>Silo</b> launches missiles. Place a building on one of yours of the same type to upgrade it — same price as a new one.</p>
      <h4>DEFCON & THE CLOCK</h4><p>The Doomsday Clock starts at 12:00 to midnight. It drifts forward, jumps with every fallen nation, betrayal and strike, and is pulled back by interceptions, lasers and Council treaties. At 0:00 the Nuclear Winter ends the match with no winner. DEFCON 4 arrives when the peace timer expires; DEFCON 3 when anyone holds 10% or the first bomb falls; DEFCON 2 at 25% or 5:00 on the clock; DEFCON 1 at 2:00.</p>
      <h4>ARSENAL</h4><p>Research each weapon once (Z Airstrike, N Tactical, H Hypersonic, I ICBM, M MIRV, O Orbital, E EMP), then press its key and click a target. Shift-click or toggle <b>LAUNCH ALL</b> to fire every ready silo. MIRVs split into 5 warheads mid-flight.</p>
      <h4>DEFENCES</h4><p>Each defence level adds one more interception shot — nothing else. Each type covers specific warheads: <b>SAM</b> ${Object.entries(def('sam').vs).map(([k, v]) => k + ' ' + Math.round(v * 100) + '%').join(', ')} · <b>ABM</b> ${Object.entries(def('abm').vs).map(([k, v]) => k + ' ' + Math.round(v * 100) + '%').join(', ')} · <b>Laser</b> ${Object.entries(def('laser').vs).map(([k, v]) => k + ' ' + Math.round(v * 100) + '%').join(', ')} · <b>Aegis Net</b> ${Object.entries(def('aegis').vs).map(([k, v]) => k + ' ' + Math.round(v * 100) + '%').join(', ')}. <b>Radar</b> sees launches early; the earlier the warning, the better every interception roll (×${C.WARN.minF} with no warning up to ×${C.WARN.maxF}).</p>
      <h4>DIPLOMACY</h4><p>Alliances share no friendly fire; up to ${C.ALLIANCE_MAX} allies — or bring a party of ${C.PARTY_MAX} bots and forfeit alliances. Bots judge your offers by your position: strength, borders, shared enemies, betrayals. Truces last 3:00. Betrayal is rare but real. Embargoes stop convoys and trade ships. <b>Taking sides:</b> when one of your allies betrays another of your allies, you may side with the betrayed (the offer card, or <b>Side</b> in the traitor's order menu, for 3:00): you break with the traitor without the TRAITOR mark, go to war with it, and the side you took remembers it. AI nations take sides too — including against you, if you betray an ally you share with them.</p>
      <h4>NEW IN MIDNIGHT PROTOCOL</h4><p><b>Doctrines & field directives</b> · <b>Supply lines</b> · <b>Global Council</b> votes every ${C.COUNCIL_INTERVAL / 60} minutes · <b>EMP strikes</b> · <b>Weather fronts</b> · <b>Pause, 1–4× speed and save/resume</b>.</p>
      <h4>MG PLACEMENTS (9) & DRONE HUBS (0)</h4><p><b>MG placement</b> — click a spot, then move the mouse to aim its cone of fire and click again; it never turns afterwards. Enemies invading through the cone advance 15% slower, lose 25% more troops, and whatever they take stays fresh 2× longer; after 30 s of continuous fire, dug-in enemy ground in the cone turns fresh. MGs also shoot down drone swarms. Upgrades (max level 3) make the cone 20% longer and wider and add 5% to both effects. Cost 1,000, +1,000 for every MG placed or upgraded. <b>Drone hub</b> — drone divisions within its zone (100 tiles, +10 per level) refill 50% faster, get twice the drone bonus and reach 25% further (stacks). When the enemy front or enemy divisions come within 50 tiles it launches swarms (30 s cooldown each) that fly slowly to the target and burst for 2 s over 10 tiles (+5 per level, max 50): enemy divisions there lose 25% of their strength, and for 10 s enemies there are slowed by 25% and lose 25% more troops. Each level adds a swarm (up to 3 can stack on one target). Click your hub to choose its targets.</p>
      <h4>SPACE PROGRAM (B)</h4><p>Research it in the SPACE panel, then build <b>Space Stations</b> (P) — each assembles a rocket every 25 s — and <b>Landing Pads</b> (Q). A rocket carries a <b>satellite</b> (priority targets with the best odds show while you aim; your orbital weapons are intercepted 25% less), an <b>orbital weapon</b> (paid up front; it waits in orbit until you fire it with O, then aligns over the target — the further round the orbit, the longer — and descends) or an <b>expedition</b> of 5,000 troops to the Moon. With a landing pad, the booster comes back and lands: the next launch from it costs 50% less. Switch between MAP, ORBIT and MOON in the panel or the bar at the top.</p>
      <h4>THE MOON</h4><p>Expeditions plant your flag on a free sector or attack a held one. Build a <b>habitat</b> (grows the garrison), <b>mine</b> (credits and uranium), <b>fort</b>, <b>pad</b>, and a <b>lunar capital</b>: while it stands your nation lives even if Earth falls. Send troops between neighbouring sectors to reinforce, claim or attack.</p>
      <h4>NUCLEAR WINTER</h4><p>When the Doomsday Clock reaches midnight, a nuclear winter begins: ten years of ash, and every further nuclear detonation or orbital hit adds ten months. Troops stop growing — every soldier is irreplaceable. A nation that falls in the winter does not hand its land to anyone: it empties, and its buildings become remnants that whoever holds the ground can rebuild for half price. If the winter is ever estimated at thirty years, it becomes a <b>TOTAL NUCLEAR WINTER</b>: Earth is lost, and only nations with a lunar capital fight on — on the Moon. One capital left wins; none means no one does.</p>
      <h4>OUTNUMBERING</h4><p>Troop-loss buffs decide who really outnumbers whom. If you attack with 11.5k into a nation whose ground makes you lose 25% more, you fight like 9.2k — and their 10k outnumbers you. The side that outnumbers this way pays less per tile (−8%); the side that doesn't pays more (+8%). Blitzkrieg swings harder: 25% fewer losses when it outnumbers, 50% more when it doesn't. Each attack row shows ▲ (you outnumber) or ▼ with the effective ratio.</p>
      <h4>CAPITAL STRIKES</h4><p>A missile on a capital shakes the nation's <b>morale</b> (slower recruiting, costlier attacks, softer land). Half the time the government <b>surrenders on the spot</b> and the attacker takes everything. Otherwise the capital lies in ruins — it is not moved — and must be <b>rebuilt within 3:00</b> (the REBUILD button at the top) or the nation surrenders to whoever hit it.</p>
      <h4>DIVISIONS</h4><p>Divisions are buffs on the land where they stand. Hover your front line and press <b>R</b> to send an armoured division there, or <b>F</b> for an infantry division — they move up and make attacks through that spot cheaper and faster, and defence there tougher. Press R or F again on the same spot to <b>stack</b> (up to 3). <b>T</b> sends the whole army along the front with the nation under the cursor; T again stands down. Right-click a flag to send it back to reserve. The <b>DIVISIONS</b> panel (left) shows your armour and infantry, and has TRAIN ALL, UPGRADE and +1 DIVISION.</p>
      <h4>BATTLE PLANS</h4><p><b>Click a flag</b> to select it (shift-click adds more). With divisions selected a click is an order and never sends troops: click <b>enemy land</b> to give them an <b>objective</b>, click an <b>enemy division's flag</b> to <b>engage</b> it (they hunt it and fight it when in reach), or click your land to move them. Divisions always stand on your side of the line and move up as it advances. Pick an <b>attack plan</b> in the DIVISIONS panel — <b>SPEARHEAD</b> drives hard at your objectives, <b>BROAD</b> pushes evenly and 8% cheaper, <b>ENCIRCLE</b> sends two prongs behind both ends of the front to close a pocket, <b>HOLD</b> digs in (+15% defence) — then press <b>X</b> (EXECUTE PLAN): one attack with your attack % goes in and follows the plan by itself.</p><p>Your army fights as divisions — infantry (with artillery or drones) and armour (tanks or motorised; a few hundred men that push like thousands, 30% faster, +20% in breakthroughs). They draw on your troop pool, need supply from factories and logistics hubs in range, and change the fight wherever they stand — the gaps between them are real. They stay hidden until you press <b>T</b>, attack or defend; when you are invaded they rush to the line. Press <b>T</b> on a neighbour to man that front: train (×2 once fully trained), upgrade, raise more, or move them by clicking a flag and then your land. A division right behind another stacks (max 3): the lead pushes 10% faster, digs in 33% faster, and the enemy pays 25% more and gains ground 25% slower against it. Divisions already on the line before an enemy attacks defend 15% better. More territory means more divisions; credits make them bigger. <b>RECALL</b> or T again stands them down — a manned front leaves your other borders bare.</p>
      <h4>KEYS</h4><p>R send armour · F send infantry · T whole army to a front · X execute plan · click a flag = select · 1–8 build · 9 MG placement · 0 drone hub · P space station · Q landing pad · B space program panel · V show every MG cone and hub range · K G Y U J defences (K radar) · Z N H I M O E weapons · L launch-all · Space pause · C find capital · WASD/arrows pan · wheel zoom · Esc cancel/settings · +/− attack ratio</p></div>`);
  };

  Menu.openSettings = function (inMatch) {
    const S = MP.settings;
    const voices = MP.Advisor && MP.Advisor.listVoices ? MP.Advisor.listVoices() : [];
    const cur = MP.Advisor && MP.Advisor.getVoiceName ? MP.Advisor.getVoiceName() : '';
    const sl = (key, label, def) => `<label>${label} <b>${Math.round(S.get(key, def) * 100)}</b><input type="range" min="0" max="1" step="0.05" value="${S.get(key, def)}" data-vol="${key}"></label>`;
    if (inMatch && MP.Game.running && !MP.Game.paused) { MP.Game.setPaused(true); Menu._resumeAfter = true; } else Menu._resumeAfter = false;
    modal(`<div class="mh"><span class="tag">SYSTEM</span><h2>SETTINGS</h2></div>
      ${inMatch ? `<div class="row-btns"><button class="btn primary" data-a="resume">RESUME</button><button class="btn" data-a="save">SAVE MATCH</button><button class="btn" data-a="howto">HOW TO PLAY</button><button class="btn danger" data-a="quit">SAVE & QUIT TO MENU</button></div>` : ''}
      <div class="rules">
        ${sl('vol.master', 'MASTER', 0.8)}${sl('vol.sfx', 'EFFECTS', 0.8)}${sl('vol.voice', 'ADVISOR CUES', 0.9)}${sl('vol.music', 'MUSIC', 0.5)}${sl('vol.amb', 'AMBIENCE', 0.5)}
        <label class="ck"><input type="checkbox" id="st-mute" ${S.get('muted', false) ? 'checked' : ''}> MUTE ALL</label>
        <label class="ck"><input type="checkbox" id="st-voice" ${MP.Advisor && MP.Advisor.isVoiceEnabled() ? 'checked' : ''}> VESPER FEMALE VOICE</label>
        <label>VOICE <select id="st-vname"><option value="">AUTO (FEMALE)</option>${voices.map((v) => `<option value="${U.esc(v.name)}" ${v.name === cur ? 'selected' : ''}>${U.esc(v.name)} ${v.female ? '♀' : ''} (${v.lang})</option>`).join('')}</select></label>
        <label>SPEECH RATE <b id="st-rate-v">${S.get('advisor.rate', 1).toFixed ? Number(S.get('advisor.rate', 1)).toFixed(2) : 1}</b><input type="range" min="0.8" max="1.3" step="0.02" value="${S.get('advisor.rate', 1)}" id="st-rate"></label>
        <div class="vstat" id="st-vstat"></div>
        <button class="btn" id="st-vtest" type="button">TEST VOICE</button>
        <label class="ck"><input type="checkbox" id="st-tut" ${S.get('tutorial', true) ? 'checked' : ''}> TUTORIAL BRIEFINGS</label>
        <label class="ck"><input type="checkbox" id="st-fs" ${S.get('fullscreen', true) ? 'checked' : ''}> AUTO FULLSCREEN</label>
        <label>GRAPHICS <select id="st-gfx">${[['auto', 'AUTO (ADAPTS TO YOUR MACHINE)'], ['high', 'HIGH'], ['balanced', 'BALANCED'], ['low', 'LOW (WEAK LAPTOPS)']].map(([v, l]) => `<option value="${v}" ${S.get('gfx', 'auto') === v ? 'selected' : ''}>${l}</option>`).join('')}</select><span class="dim small">Now: ${(MP.Render.quality || 'high').toUpperCase()} · nothing is removed, only resolution and refresh rates change</span></label>
      </div>
      ${inMatch ? '' : '<div class="row-btns"><button class="btn danger" data-a="reset">RESET PROGRESS</button></div>'}`,
    (box, close) => {
      box.querySelectorAll('[data-vol]').forEach((el) => el.addEventListener('input', () => { S.set(el.dataset.vol, Number(el.value)); el.previousElementSibling.textContent = Math.round(el.value * 100); MP.audio.applyVolumes(); }));
      box.querySelector('#st-mute').onchange = (e) => { S.set('muted', e.target.checked); MP.audio.applyVolumes(); };
      box.querySelector('#st-voice').onchange = (e) => { MP.Advisor && MP.Advisor.setVoiceEnabled(e.target.checked); };
      box.querySelector('#st-vname').onchange = (e) => { MP.Advisor && MP.Advisor.setVoiceName(e.target.value || null); MP.Advisor && MP.Advisor.say('Voice check. Channel is clear.', { priority: 1 }); };
      box.querySelector('#st-rate').oninput = (e) => { S.set('advisor.rate', Number(e.target.value)); box.querySelector('#st-rate-v').textContent = Number(e.target.value).toFixed(2); MP.Advisor && MP.Advisor.setRate(Number(e.target.value)); };
      box.querySelector('#st-tut').onchange = (e) => S.set('tutorial', e.target.checked);
      const vstat = () => {
        const el = box.querySelector('#st-vstat'); if (!el) return;
        let d = null; try { d = MP.Advisor && MP.Advisor.debugState ? MP.Advisor.debugState().voice : null; } catch (e) { d = null; }
        if (!d) { el.textContent = 'VOICE ENGINE: UNAVAILABLE IN THIS BROWSER (TEXT + RADIO CUES ONLY)'; return; }
        const v = (voices.find((x) => x.name === d.chosen) || {});
        el.innerHTML = `VOICE: <b>${U.esc(d.chosen || 'none')}</b> ${d.chosen ? (v.local ? '<span class="g">OFFLINE</span>' : '<span class="amber">NEEDS INTERNET</span>') : ''} · ${d.voices} installed · ${!d.enabled ? '<span class="red">MUTED</span>' : d.broken ? '<span class="amber">RECOVERING</span>' : d.blocked ? '<span class="amber">WAITING FOR A CLICK</span>' : '<span class="g">READY</span>'}`;
      };
      vstat();
      box.querySelector('#st-vtest').onclick = () => { MP.audio.unlock(); MP.Advisor && MP.Advisor.setVoiceEnabled(true); const cb = box.querySelector('#st-voice'); if (cb) cb.checked = true; MP.Advisor && MP.Advisor.say('Voice check. Channel is clear.', { priority: 2 }); setTimeout(vstat, 1200); setTimeout(vstat, 4000); };
      box.querySelector('#st-fs').onchange = (e) => { S.set('fullscreen', e.target.checked); if (e.target.checked) MP.enterFullscreen(); };
      box.querySelector('#st-gfx').onchange = (e) => { S.set('gfx', e.target.value); MP.Render.applyGfxSetting(); };
      box.addEventListener('click', (e) => {
        const b = e.target.closest('[data-a]'); if (!b) return;
        const a = b.dataset.a;
        if (a === 'resume') { close(); }
        if (a === 'save') MP.Game.save(false);
        if (a === 'howto') Menu.openHowTo();
        if (a === 'quit') { MP.Game.save(true).then(() => { close(); MP.Game.quitToMenu(); }); }
        if (a === 'reset') MP.HUD.confirm('Reset all progress?', 'Level, scrap, unlocks and records will be erased.', () => { localStorage.removeItem(PKEY); Menu.load(); close(); Menu.render(); });
      });
      const obs = new MutationObserver(() => { if (!box.isConnected) { obs.disconnect(); if (Menu._resumeAfter && MP.Game.running) MP.Game.setPaused(false); } });
      obs.observe(document.getElementById('modal-root'), { childList: true });
    });
  };

  // ---------------- animated wireframe globe ----------------
  Menu.frame = function (dt) {
    if (!globeCv || root.style.display === 'none') return;
    globeT += dt;
    const w = window.innerWidth, hh = window.innerHeight;
    if (globeCv.width !== w || globeCv.height !== hh) { globeCv.width = w; globeCv.height = hh; }
    const c = globeCtx;
    c.clearRect(0, 0, w, hh);
    const R = Math.min(w, hh) * 0.42, cx = w / 2, cy = hh * 0.53;
    const rot = globeT * 0.08;
    c.lineWidth = 1;
    const proj = (lon, lat) => {
      const l = lon + rot, cl = Math.cos(lat);
      const x = cl * Math.sin(l), y = Math.sin(lat), z = cl * Math.cos(l);
      return [cx + x * R, cy - y * R, z];
    };
    c.strokeStyle = 'rgba(255,210,31,0.10)';
    for (let lat = -75; lat <= 75; lat += 15) {
      c.beginPath(); let first = true;
      for (let lon = 0; lon <= 360; lon += 6) { const [x, y, z] = proj(lon * Math.PI / 180, lat * Math.PI / 180); if (z < 0) { first = true; continue; } if (first) { c.moveTo(x, y); first = false; } else c.lineTo(x, y); }
      c.stroke();
    }
    for (let lon = 0; lon < 360; lon += 20) {
      c.beginPath(); let first = true;
      for (let lat = -90; lat <= 90; lat += 6) { const [x, y, z] = proj(lon * Math.PI / 180, lat * Math.PI / 180); if (z < 0) { first = true; continue; } if (first) { c.moveTo(x, y); first = false; } else c.lineTo(x, y); }
      c.stroke();
    }
    c.strokeStyle = 'rgba(255,210,31,0.22)'; c.beginPath(); c.arc(cx, cy, R, 0, 7); c.stroke();
    // satellites / blips
    for (let k = 0; k < 14; k++) {
      const lon = (k * 47 + globeT * (6 + k % 5)) * Math.PI / 180, lat = ((k * 31) % 140 - 70) * Math.PI / 180;
      const [x, y, z] = proj(lon, lat);
      if (z < 0) continue;
      c.fillStyle = `rgba(255,210,31,${0.25 + 0.4 * z})`; c.beginPath(); c.arc(x, y, 2 + z * 2, 0, 7); c.fill();
    }
    // occasional arc (missile trail across the globe)
    const ph = (globeT % 7) / 7;
    if (ph < 0.6) {
      const a0 = proj(0.9, 0.7), a1 = proj(2.0, -0.2);
      if (a0[2] > 0 && a1[2] > 0) {
        c.strokeStyle = 'rgba(255,68,51,0.35)'; c.beginPath(); c.moveTo(a0[0], a0[1]);
        const mx = (a0[0] + a1[0]) / 2, my = Math.min(a0[1], a1[1]) - R * 0.35;
        const k = ph / 0.6;
        for (let s = 0; s <= 20; s++) { const t = s / 20 * k; const x = (1 - t) * (1 - t) * a0[0] + 2 * (1 - t) * t * mx + t * t * a1[0]; const y = (1 - t) * (1 - t) * a0[1] + 2 * (1 - t) * t * my + t * t * a1[1]; c.lineTo(x, y); }
        c.stroke();
      }
    }
  };
})();
