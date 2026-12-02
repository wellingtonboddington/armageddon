/* MIDNIGHT PROTOCOL — in-match HUD, input handling, radial menu, panels, modals */
(function () {
  'use strict';
  const MP = window.MP, U = MP.U, C = MP.CONFIG, World = MP.World, G = MP.G;
  const h = U.h;

  const HUD = (MP.HUD = { mode: null, ratio: 0.25, launchAll: false });
  let root, els = {};
  let refreshT = 0;

  // ---------------- build DOM ----------------
  HUD.init = function () {
    root = document.getElementById('hud');
    root.innerHTML = `
    <div class="hud-tl">
      <div class="panel status brk">
        <div class="st-row1"><span class="defcon" id="h-defcon">DEFCON 5</span><span class="date" id="h-date">JAN 2031</span></div>
        <div class="st-row2">
          <span class="chip" title="Match time remaining">${MP.Icons.svgIcon('hourglass_fallback', '#ece6cf', 16).replace('hourglass_fallback', '')}<b id="h-match">40:00</b></span>
          <span class="chip" title="Nations alive"><img class="ico" src="${MP.Icons.url('flag', '#ece6cf', 32)}"><b id="h-alive">100</b></span>
          <span class="chip clock" title="Doomsday Clock — minutes to midnight"><span class="clockface" id="h-clockface"></span><b id="h-clock">12:00</b></span>
          <span class="chip peace" title="Peace timer — weapons unlock at DEFCON 4" id="h-peace-wrap"><img class="ico" id="h-peace-ico" src="${MP.Icons.url('shield', '#6fb8ff', 32)}"><b id="h-peace">5:00</b></span>
        </div>
      </div>
      <div class="panel landbar brk"><img class="ico" src="${MP.Icons.url('flag', '#ffd21f', 32)}"><div class="bar"><i id="h-landbar"></i><span class="ms m10"></span><span class="ms m25"></span></div><b id="h-landpct">0%</b></div>
      <div class="panel readout brk" id="h-readout">
        <div class="ro-1"><span id="h-coord">—</span> <span id="h-terrain"></span> <span class="pips" id="h-pips"></span></div>
        <div class="ro-2" id="h-ro-nation"></div>
      </div>
      <div class="tl-buttons">
        <button class="btn icon" id="h-settings" title="Settings (Esc)">${MP.Icons.svgIcon('gear', '#ece6cf', 32)}</button>
        <button class="btn danger" id="h-resign">RESIGN</button>
        <div class="speed" id="h-speed">
          <button class="btn sm" data-sp="0" title="Pause (Space)">❚❚</button>
          <button class="btn sm" data-sp="1">1×</button>
          <button class="btn sm" data-sp="2">2×</button>
          <button class="btn sm" data-sp="4">4×</button>
        </div>
        <button class="btn sm" id="h-save" title="Save match">SAVE</button>
        <button class="btn sm" id="h-spacebtn" title="Space program, orbit and the Moon (B)">🛰 SPACE</button>
        <button class="btn sm" id="h-fs" title="Toggle fullscreen">⛶</button>
      </div>
    </div>

    <div class="hud-tr">
      <div class="panel lb brk" id="h-lb"><div class="lb-head"><span>#</span><span>NATION</span><span><img class="ico" src="${MP.Icons.url('flag', '#8d8670', 32)}"></span><span><img class="ico" src="${MP.Icons.url('troops', '#8d8670', 32)}"></span></div><div id="h-lb-rows"></div></div>
      <div class="panel target-chip brk" id="h-target" style="display:none"></div>
      <div class="panel attacks brk" id="h-attacks"><div class="ph"><span class="t">⊕ ATTACKS</span><span id="h-att-count">0 OUT</span></div><div id="h-att-rows"></div></div>
      <div class="panel effects brk" id="h-effects" style="display:none"></div>
    </div>

    <div class="hud-bl">
      <div id="h-resist" class="panel resist brk" style="display:none"></div>
      <div id="h-divs" class="panel divs brk" style="display:none"></div>
      <div id="advisor-hud" class="panel brk"></div>
      <div class="panel wire brk"><div class="ph"><span class="t">WIRE // ALL SOURCES</span></div><div id="h-wire"></div></div>
    </div>

    <div class="hud-bc">
      <div id="h-front" class="front-panel"></div>
      <div id="h-offers"></div>
      <div class="buildbar" id="h-build"></div>
      <div class="panel stats brk">
        <div class="stat troops"><div class="sl"><img class="ico" src="${MP.Icons.url('troops', '#8d8670', 32)}"> TROOPS <span class="pos" id="h-grow">+0/s</span></div>
          <div class="sv"><b id="h-troops">0</b><span class="dim"> / <span id="h-cap">0</span></span></div><div class="bar"><i id="h-troopbar"></i></div></div>
        <div class="stat attack"><div class="sl">⊕ ATTACK <span class="pct" id="h-ratio-pct">25%</span></div>
          <div class="presets"><button class="btn sm" data-r="-">−</button>${C.ATTACK_PRESETS.map((p) => `<button class="btn sm" data-r="${p}">${Math.round(p * 100)}%</button>`).join('')}<button class="btn sm" data-r="+">+</button></div>
          <div class="send"><img class="ico" src="${MP.Icons.url('troops', '#ff4433', 32)}"> <b id="h-send">0</b></div></div>
        <div class="stat credits"><div class="sl"><img class="ico" src="${MP.Icons.url('coin', '#8d8670', 32)}"> CREDITS <span class="pos" id="h-income">+0/s</span></div><div class="sv"><b id="h-credits">0</b></div></div>
        <div class="stat res"><div class="sv sm"><img class="ico" src="${MP.Icons.url('flag', '#ece6cf', 32)}"> <b id="h-tiles">0</b></div>
          <div class="sv sm"><img class="ico" src="${MP.Icons.url('nuke', '#ffd21f', 32)}"> <b class="u" id="h-uranium">0</b></div><div class="bar ubar"><i id="h-ubar"></i></div></div>
      </div>
    </div>

    <div class="panel space-panel brk" id="h-space" style="display:none"></div>
    <div class="hud-r">
      <div class="panel dock brk" id="h-dock"></div>
      <div class="panel minimap brk"><canvas id="h-mini" width="240" height="114"></canvas></div>
    </div>

    <div class="hud-tc">
      <div class="banner" id="h-banner" style="display:none"><span id="h-banner-t"></span><button class="x" id="h-banner-x">✕</button></div>
      <div class="capalert" id="h-capalert" style="display:none"></div>
      <div class="winter-chip" id="h-winter" style="display:none"></div>
      <div class="viewbar" id="h-viewbar" style="display:none"><button class="btn sm" data-view="map">◀ MAP</button><button class="btn sm" data-view="orbit">ORBIT</button><button class="btn sm" data-view="moon">MOON</button></div>
      <div class="morale-chip" id="h-morale-wrap" style="display:none" title="Morale: a missile on your capital shakes the nation. Low morale slows recruiting, makes your attacks cost more and your land easier to take. It recovers while the capital stands."><b id="h-morale">100%</b></div>
      <div id="h-toasts"></div>
    </div>
    <div id="h-radial" class="radial" style="display:none"></div>
    <div id="h-tip" class="tip" style="display:none"></div>
    <div id="h-council" class="council panel brk" style="display:none"></div>
    <div id="h-pause" class="pause" style="display:none"><div class="pz">PAUSED</div><div class="pzs">SPACE TO RESUME</div></div>
    `;
    const q = (id) => document.getElementById(id);
    ['h-defcon', 'h-date', 'h-match', 'h-alive', 'h-clock', 'h-clockface', 'h-peace', 'h-peace-wrap', 'h-peace-ico', 'h-landbar', 'h-landpct', 'h-coord', 'h-terrain', 'h-pips', 'h-ro-nation',
      'h-lb-rows', 'h-att-rows', 'h-att-count', 'h-wire', 'h-offers', 'h-build', 'h-grow', 'h-troops', 'h-cap', 'h-troopbar', 'h-ratio-pct', 'h-send', 'h-income', 'h-credits',
      'h-tiles', 'h-uranium', 'h-ubar', 'h-dock', 'h-banner', 'h-banner-t', 'h-toasts', 'h-radial', 'h-tip', 'h-council', 'h-pause', 'h-effects', 'h-speed', 'h-mini', 'h-front', 'h-divs', 'h-capalert', 'h-morale', 'h-morale-wrap', 'h-winter', 'h-viewbar', 'h-resist', 'h-space'].forEach((id) => { els[id] = q(id); });
    // hourglass icon (inline SVG — glyph set has none)
    root.querySelector('.st-row2 .chip').innerHTML = `<svg class="ico" viewBox="0 0 16 16"><path d="M4 2h8v2.5L9.3 8 12 11.5V14H4v-2.5L6.7 8 4 4.5z" fill="none" stroke="#ece6cf" stroke-width="1.4"/><path d="M6 12.5h4L8 10z" fill="#ffd21f"/></svg><b id="h-match">40:00</b>`;
    els['h-match'] = q('h-match');
    // commanding the Void Armada: the landfall chip brings the fleet down at once
    els['h-peace-wrap'].addEventListener('click', () => { const S = G.S, p = G.player(); if (S && p && p.isAlien && !S.alienLanded && MP.Game.landNow()) MP.SFX.play('click'); });
    HUD.buildBuildBar();
    HUD.buildDock();
    HUD.bindInput();
    MP.Render.init(document.getElementById('map'), els['h-mini']);
  };

  HUD.buildBuildBar = function () {
    const bar = els['h-build'];
    bar.innerHTML = '';
    for (const type of C.BUILD_ORDER) {
      const b = C.BUILD[type];
      const btn = h('button', { class: 'bslot', 'data-type': type, title: b.name },
        h('span', { class: 'k' }, b.key),
        h('img', { class: 'gl', src: MP.Icons.url(b.icon, '#ece6cf', 40), draggable: 'false' }),
        h('span', { class: 'c', id: 'cost-' + type }, ''));
      btn.addEventListener('click', () => HUD.setBuildMode(type));
      btn.addEventListener('mouseenter', (e) => HUD.showTip(e.currentTarget, buildTip(type), 'up'));
      btn.addEventListener('mouseleave', () => HUD.hideTip());
      bar.appendChild(btn);
    }
  };

  HUD.buildDock = function () {
    const d = els['h-dock'];
    d.innerHTML = `<div class="ph"><span class="t">ARSENAL</span><span class="dim" id="h-silos">0 SILOS</span></div>
      <div class="dock-row def" id="h-defrow"></div><div class="dock-row wpn" id="h-wpnrow"></div>
      <button class="btn launchall" id="h-launchall">LAUNCH ALL <span>OFF</span></button>`;
    const defrow = document.getElementById('h-defrow');
    for (const type of C.DEFENSE_ORDER) {
      const b = C.BUILD[type];
      const btn = h('button', { class: 'dslot', 'data-type': type, title: b.name + ' — ' + defDesc(type) },
        h('span', { class: 'k' }, b.key), h('img', { class: 'gl', src: MP.Icons.url(b.icon, '#ece6cf', 40), draggable: 'false' }), h('span', { class: 'c', id: 'cost-' + type }, ''));
      btn.addEventListener('click', () => HUD.setBuildMode(type));
      btn.addEventListener('mouseenter', (e) => HUD.showTip(e.currentTarget, buildTip(type)));
      btn.addEventListener('mouseleave', () => HUD.hideTip());
      defrow.appendChild(btn);
    }
    const wrow = document.getElementById('h-wpnrow');
    for (const w of C.WEAPON_ORDER) {
      const def = C.WEAPON[w];
      const btn = h('button', { class: 'wslot locked', 'data-w': w, title: w },
        h('span', { class: 'k' }, def.key), h('img', { class: 'gl', src: MP.Icons.url(def.icon, '#ece6cf', 40), draggable: 'false' }),
        h('span', { class: 'lock' }, '🔒'), h('span', { class: 'c', id: 'wc-' + w }, ''), h('i', { class: 'prog', id: 'wp-' + w }));
      btn.addEventListener('click', () => HUD.weaponClick(w));
      btn.addEventListener('mouseenter', (e) => HUD.showTip(e.currentTarget, weaponTip(w)));
      btn.addEventListener('mouseleave', () => HUD.hideTip());
      wrow.appendChild(btn);
    }
    document.getElementById('h-launchall').addEventListener('click', () => { HUD.launchAll = !HUD.launchAll; MP.SFX.play('toggle'); HUD.syncLaunchAll(); });
  };
  const BUILD_DESC = {
    city: 'Raises your troop cap by 25k per level. Convoys stop here.',
    station: 'Needs the Space Program (SPACE panel, B). Assembles a rocket every ' + C.SPACE.rocketBuild + ' s (faster per level): satellites, orbital weapons that wait in orbit, and expeditions to the Moon.',
    pad: 'Needs the Space Program. Catches returning boosters: a re-entry rocket parked here makes the next launch 50% cheaper. Holds one rocket per level.',
    mg: 'Place it, then aim its cone of fire (it never turns). Enemies invading through the cone advance 15% slower, lose 25% more troops, and what they take stays fresh 2× longer; 30 s of continuous fire makes dug-in enemy ground fresh. Shoots down drone swarms. Upgrades (max 3): cone 20% longer and wider, +5% slow and losses each.',
    drone: 'Drone divisions within ' + C.DRONE.zone + ' tiles get swarms refilled 50% faster, twice the drone bonus and 25% more reach (stacks). When the enemy front or enemy divisions come within ' + C.DRONE.trigger + ' tiles it launches a swarm that bursts over a ' + C.DRONE.aoe + '-tile area for 2 s: enemies there take 25% losses and are slowed, bleed and shaken for 10 s. Each level: +1 swarm, +5 tiles burst, +10 tiles range. Click it to set targets.',
    port: 'Coastal only. Sends trade ships to friendly ports and builds warships. Convoys stop here.',
    factory: 'Sends convoys to cities, ports and factories within ' + C.FACTORY_RANGE + ' tiles — income for both ends. Each level doubles convoys and gold.',
    hub: 'Links factories, cities and ports within ' + C.HUB_RANGE + ' tiles with white roads: convoys 25% faster and reach two stops.',
    enrich: 'Must sit on a free ☢ deposit. Removes the 200 uranium cap and adds +' + C.ENRICH_RATE + ' U/s per level.',
    fort: 'Within ' + C.FORT_RADIUS + ' tiles (doubling per level) attackers pay ×5 troops and advance ×3 slower. Fortress: range stays 50 but each level adds ×5 / ×3 (max ×15). Trench: range up to 100, each level adds up to ×7 / ×7.',
    warship: 'Built at your nearest port. Hunts warships and transports, seizes enemy trade ships. Click it, then the sea, to set a patrol.',
    silo: 'Launches researched missiles. One ready missile per level; reloads in ' + C.SILO_RELOAD + 's.',
  };
  function buildTip(type) {
    const p = G.player(); const c = p ? G.structCost(p, type) : { credits: C.BUILD[type].base, u: C.BUILD[type].u };
    const up = p && (type === 'fort' || type === 'mg') && G.has(p, 'fortFlat') ? G.structCost(p, type, true) : null;
    return `<b>${C.BUILD[type].name}</b> <span class="dim">[${C.BUILD[type].key}]</span><br>${BUILD_DESC[type] || defDesc(type)}<br><span class="y">${U.fmtK(c.credits)} credits${c.u ? ' · ' + c.u + ' U' : ''}</span> <span class="dim">· place on your own to upgrade${up ? ' (always ' + U.fmtK(up.credits) + ')' : ''}</span>`;
  }
  function defDesc(type) {
    const d = C.DEFENSE[type];
    if (type === 'radar') return `detects launches within ${d.range} tiles — earlier warning raises every interception chance`;
    return 'intercepts ' + Object.entries(d.vs).map(([k, v]) => `${k} ${Math.round(v * 100)}%`).join(', ') + ` · range ${d.range} · one shot per level`;
  }
  function weaponTip(w) {
    const p = G.player(); const def = C.WEAPON[w];
    const rc = p ? MP.Weapons.researchCost(p, w) : { credits: def.research[0], u: def.research[1], time: def.research[2] };
    const lc = p ? MP.Weapons.launchCost(p, w) : { credits: def.cost[0], u: def.cost[1] };
    const counters = Object.keys(C.DEFENSE).filter((k) => C.DEFENSE[k].vs && C.DEFENSE[k].vs[w]).map((k) => C.BUILD[k].name);
    return `<b>${w}</b> <span class="dim">· DEFCON ${def.defcon}</span><br>` +
      `Research: ${U.fmtK(rc.credits)}${rc.u ? ' · ' + rc.u + 'U' : ''} · ${Math.round(rc.time)}s<br>` +
      `Launch: ${U.fmtK(lc.credits)}${lc.u ? ' · ' + lc.u + 'U' : ''} · radius ${def.radius}${def.range ? ' · range ' + def.range : ''}` +
      (def.warheads ? `<br>Splits into ${def.warheads} warheads mid-flight` : '') +
      (def.from === 'silo' ? '<br>Fires from a ready silo' : def.from === 'city' ? '<br>Flies from your cities' : '<br>Orbital platform · 3s charge') +
      `<br><span class="dim">Countered by: ${counters.join(', ') || 'nothing'}</span>`;
  }

  // ---------------- input ----------------
  HUD.bindInput = function () {
    const cv = document.getElementById('map');
    let down = null, dragging = false;
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    cv.addEventListener('mousedown', (e) => {
      MP.audio.unlock();
      HUD.closeRadial(e.target);
      // MIDDLE click (or Alt+click on trackpads) opens the orders radial; right-click only cancels / sets patrols
      if (e.button === 1 || (e.button === 0 && e.altKey)) { e.preventDefault(); HUD.onRadialClick(e); return; }
      if (e.button === 0) down = { x: e.clientX, y: e.clientY, b: e.button, shift: e.shiftKey };
      if (e.button === 2) { HUD.onRightClick(e); }
    });
    cv.addEventListener('auxclick', (e) => { if (e.button === 1) e.preventDefault(); });
    window.addEventListener('mousemove', (e) => {
      if (down && (Math.abs(e.clientX - down.x) > 4 || Math.abs(e.clientY - down.y) > 4)) dragging = true;
      if (down && dragging && MP.Render.view === 'map') { MP.Render.pan(e.movementX, e.movementY); }
      if (e.target === cv) HUD.updateHover(e.clientX, e.clientY);
    });
    window.addEventListener('mouseup', (e) => {
      if (down && !dragging && e.target === cv && down.b === 0) HUD.onClick(e);
      down = null; dragging = false;
    });
    cv.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (MP.Render.view === 'map') MP.Render.zoomAt(e.clientX, e.clientY, Math.pow(1.0015, -e.deltaY));
    }, { passive: false });
    // touch: one-finger pan, pinch zoom, tap = click
    let touches = null;
    cv.addEventListener('touchstart', (e) => { MP.audio.unlock(); touches = Array.from(e.touches).map((t) => ({ x: t.clientX, y: t.clientY })); touches.moved = false; }, { passive: true });
    cv.addEventListener('touchmove', (e) => {
      e.preventDefault();
      const ts = Array.from(e.touches).map((t) => ({ x: t.clientX, y: t.clientY }));
      if (!touches) { touches = ts; return; }
      if (ts.length === 1 && touches.length === 1) { MP.Render.pan(ts[0].x - touches[0].x, ts[0].y - touches[0].y); if (Math.hypot(ts[0].x - touches[0].x, ts[0].y - touches[0].y) > 2) touches.moved = true; }
      if (ts.length === 2 && touches.length === 2) {
        const d0 = Math.hypot(touches[0].x - touches[1].x, touches[0].y - touches[1].y), d1 = Math.hypot(ts[0].x - ts[1].x, ts[0].y - ts[1].y);
        MP.Render.zoomAt((ts[0].x + ts[1].x) / 2, (ts[0].y + ts[1].y) / 2, d1 / Math.max(1, d0)); touches.moved = true;
      }
      const moved = touches.moved; touches = ts; touches.moved = moved;
    }, { passive: false });
    cv.addEventListener('touchend', (e) => {
      if (touches && !touches.moved && touches.length === 1) { HUD.updateHover(touches[0].x, touches[0].y); HUD.onClick({ clientX: touches[0].x, clientY: touches[0].y, shiftKey: false }); }
      if (!e.touches.length) touches = null;
    });
    // minimap
    els['h-mini'].addEventListener('mousedown', (e) => {
      const r = e.target.getBoundingClientRect();
      const [wx, wy] = MP.Render.miniToWorld(e.clientX - r.left, e.clientY - r.top);
      MP.Render.centerOn(wx, wy, MP.Render.cam.z);
      MP.SFX.play('click');
    });
    // buttons
    document.getElementById('h-resign').addEventListener('click', () => HUD.confirm('Resign the match?', 'Your nation will surrender.', () => MP.Game.resign()));
    document.getElementById('h-settings').addEventListener('click', () => MP.Menu.openSettings(true));
    document.getElementById('h-save').addEventListener('click', () => MP.Game.save(false));
    document.getElementById('h-spacebtn').addEventListener('click', () => HUD.toggleSpace());
    document.getElementById('h-viewbar').addEventListener('click', (e) => { const b = e.target.closest('[data-view]'); if (b) MP.Render.setView(b.dataset.view); });
    document.getElementById('h-fs').addEventListener('click', () => MP.toggleFullscreen());
    document.getElementById('h-banner-x').addEventListener('click', () => HUD.clearMode());
    els['h-speed'].addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      const sp = Number(b.dataset.sp);
      if (sp === 0) MP.Game.setPaused(!MP.Game.paused); else MP.Game.setSpeed(sp);
      MP.SFX.play('click');
    });
    root.querySelector('.presets').addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      const r = b.dataset.r;
      if (r === '-') HUD.ratio = Math.max(0.05, Math.round((HUD.ratio - 0.05) * 100) / 100);
      else if (r === '+') HUD.ratio = Math.min(1, Math.round((HUD.ratio + 0.05) * 100) / 100);
      else HUD.ratio = Number(r);
      MP.settings.set('ratio', HUD.ratio);
      MP.SFX.play('click');
      HUD.syncRatio();
    });
    // ui sounds: hover + click on any button
    document.addEventListener('mouseover', (e) => { const b = e.target.closest && e.target.closest('button, .clickable'); if (b && b !== HUD._lastHoverBtn) { HUD._lastHoverBtn = b; MP.SFX.play('hover'); } });
    document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('button'); if (b && !b.dataset.silent) MP.SFX.play('click'); }, true);
    window.addEventListener('keydown', HUD.onKey);
  };

  HUD.onKey = function (e) {
    if (!MP.Game.running) return;
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT')) return;
    const k = e.key;
    const S = G.S;
    if (k === 'Escape') {
      if (HUD.clearDivSel()) return;
      if (MP.Render.view !== 'map') { MP.Render.setView('map'); return; }
      if (HUD.resSel) { HUD.resSel = null; return; }
      if (HUD.mode || MP.Render.selectedShip) { HUD.clearMode(); MP.Render.selectedShip = null; return; }
      if (els['h-radial'].style.display !== 'none') { HUD.closeRadial(); return; }
      if (document.querySelector('.modal-wrap')) return;
      MP.Menu.openSettings(true); return;
    }
    if (k === ' ') { e.preventDefault(); MP.Game.setPaused(!MP.Game.paused); return; }
    if (S.opts.mode === 'watch') return;
    const up = k.toUpperCase();
    if (up === 'T') { HUD.toggleFront(); return; }
    if (up === 'R') { HUD.dispatchDiv('arm'); return; }
    if (up === 'F') { HUD.dispatchDiv('inf'); return; }
    if (up === 'X') { HUD.executePlan(); return; }
    if (up === 'V') { HUD.coverage = !HUD.coverage; MP.SFX.play('toggle'); HUD.toast(HUD.coverage ? 'Showing where every MG placement aims and your drone hubs reach (V to hide)' : 'Coverage overlay hidden', 'info'); return; }
    if (up === 'B') { HUD.toggleSpace(); return; }
    for (const t of C.BUILD_ORDER.concat(C.DEFENSE_ORDER)) if (C.BUILD[t].key === up) { HUD.setBuildMode(t); return; }
    for (const w of C.WEAPON_ORDER) if (C.WEAPON[w].key === up) { HUD.weaponClick(w); return; }
    if (k === '+' || k === '=') { HUD.ratio = Math.min(1, HUD.ratio + 0.05); HUD.syncRatio(); }
    if (k === '-' || k === '_') { HUD.ratio = Math.max(0.05, HUD.ratio - 0.05); HUD.syncRatio(); }
    if (up === 'C' || k === 'Home') { const p = G.player(); if (p && p.capital >= 0) MP.Render.centerOn(p.capX, p.capY, Math.max(4, MP.Render.cam.z)); }
    if (up === 'L') { HUD.launchAll = !HUD.launchAll; HUD.syncLaunchAll(); MP.SFX.play('toggle'); }
    const pan = 60 / MP.Render.cam.z;
    if (k === 'ArrowLeft' || up === 'A') MP.Render.pan(pan * MP.Render.cam.z, 0);
    if (k === 'ArrowRight' || up === 'D') MP.Render.pan(-pan * MP.Render.cam.z, 0);
    if (k === 'ArrowUp' || up === 'W') MP.Render.pan(0, pan * MP.Render.cam.z);
    if (k === 'ArrowDown' || up === 'S') MP.Render.pan(0, -pan * MP.Render.cam.z);
  };

  HUD.updateHover = function (sx, sy) {
    const [wx, wy] = MP.Render.s2w(sx, sy);
    const x = Math.floor(wx), y = Math.floor(wy);
    const H = MP.Render.hover;
    H.sx = sx; H.sy = sy; H.wx = wx; H.wy = wy;
    if (x < 0 || y < 0 || x >= World.W || y >= World.H) { H.t = -1; H.owner = 0; return; }
    const t = x + y * World.W;
    if (t !== H.t) {
      const S = G.S;
      const o = S ? S.owner[t] : 0;
      if (o !== H.owner) MP.SFX.play('hoverMap');
      H.owner = o;
    }
    H.t = t; H.x = x; H.y = y;
  };

  HUD.onClick = function (e) {
    const S = G.S, p = G.player(), H = MP.Render.hover;
    if (!S || H.t < 0 || S.phase === 'over') return;
    if (S.opts.mode === 'watch' || !p) {
      if (S.owner[H.t]) MP.Render.ping(H.x, H.y, S.nations[S.owner[H.t]].color);
      return;
    }
    if (MP.Render.view === 'moon') { HUD.moonClick(e); return; }
    if (MP.Render.view === 'orbit') { HUD.orbitClick(e); return; }
    if (p.isAlien && !S.alienLanded) { MP.Game.chooseLandfall(H.t); return; }
    if (S.phase === 'spawn') { MP.Game.playerSpawn(H.t, e.shiftKey); return; }
    if (S.resist) { HUD.resistClick(e); return; }
    if (!p.alive) return;
    const mode = HUD.mode;
    if (mode && mode.kind === 'build' && mode.type === 'mg') {
      // MG placement: first click picks the spot, then the mouse aims the cone of fire; the second click fixes it
      if (mode.aimTile == null) {
        const chk = MP.Eco.checkPlace(p, 'mg', H.t);
        if (chk.ok && chk.upgrade) { const s = MP.Eco.place(p, 'mg', H.t); if (s && !e.shiftKey) HUD.clearMode(); return; }
        if (!chk.ok) { MP.SFX.play('error'); HUD.toast(chk.reason, 'bad'); return; }
        if (!MP.Eco.canAfford(p, 'mg')) { MP.SFX.play('error'); HUD.toast('Not enough credits', 'bad'); return; }
        mode.aimTile = chk.tile; MP.SFX.play('click');
        HUD.banner(`<img class="ico" src="${MP.Icons.url('mg', '#ffd21f', 32)}"> Move the mouse to aim the cone of fire, then click to fix it — it can never turn afterwards · Esc cancels`);
        return;
      }
      const tx = mode.aimTile % World.W + 0.5, ty = ((mode.aimTile / World.W) | 0) + 0.5;
      const aim = Math.atan2(H.wy - ty, H.wx - tx);
      const s = MP.Eco.place(p, 'mg', mode.aimTile, false, { aim });
      mode.aimTile = null;
      if (s && !e.shiftKey) HUD.clearMode(); else HUD.banner(`<img class="ico" src="${MP.Icons.url('mg', '#ffd21f', 32)}"> Place MG Placement`);
      return;
    }
    if (mode && mode.kind === 'build') {
      const s = MP.Eco.place(p, mode.type, H.t);
      if (s && !e.shiftKey) HUD.clearMode();
      return;
    }
    if (mode && mode.kind === 'weapon') {
      const all = HUD.launchAll || e.shiftKey;
      if (all) MP.Weapons.launchAll(p, mode.w, H.wx, H.wy); else MP.Weapons.launch(p, mode.w, H.wx, H.wy);
      if (!e.shiftKey) HUD.clearMode();
      return;
    }
    if (mode && mode.kind === 'div') {
      HUD.dispatchDiv(mode.type);
      if (!e.shiftKey) HUD.clearMode();
      return;
    }
    // divisions: click one to select it, then click the front to send it there
    // divisions: click a flag to select it (shift-click adds more). With divisions selected a click is an ORDER and
    // never sends troops: enemy land = objective, an enemy division = engage it, your land = move there.
    if (p.divs && p.divs.length) {
      const own = HUD.divAt(p, H.sx, H.sy);
      if (own) {
        const unit = p.divs.filter((d) => d._sx === own._sx && d._sy === own._sy);
        const allIn = unit.every((d) => HUD.divSel.has(d.id));
        if (!e.shiftKey) HUD.divSel.clear();
        for (const d of unit) { if (allIn && e.shiftKey) HUD.divSel.delete(d.id); else HUD.divSel.add(d.id); }
        MP.SFX.play('click'); HUD.syncDivSel(); return;
      }
      const sel = HUD.selectedDivs();
      const hs0 = MP.Render.hoverStruct;
      if (!sel.length && hs0 && hs0.owner === p.id && hs0.type === 'drone') { HUD.openDronePanel(hs0); return; }
      if (sel.length) {
        const foe = HUD.foeDivAt(p, H.sx, H.sy);
        let r;
        if (foe) {
          r = MP.Div.engage(p, sel, foe);
          if (r.ok) HUD.toast(`${sel.length > 1 ? sel.length + ' divisions engage' : 'Division engages'} the ${S.nations[foe.owner].name} ${foe.type === 'arm' ? 'armour' : 'infantry'} — they hunt it down when in reach`, 'good');
        } else {
          r = MP.Div.order(p, sel, H.wx, H.wy);
          if (r.ok) HUD.toast(r.objective ? `Objective set${r.target ? ' in ' + S.nations[r.target].name : ''} — press X to EXECUTE the plan (or attack them): your attack will drive here by itself` : 'Divisions move up to that part of the line', 'good');
        }
        if (!r.ok) { MP.SFX.play('error'); HUD.toast(r.reason, 'bad'); return; }
        MP.SFX.play('send'); MP.FX && MP.FX.ping(H.wx, H.wy, foe ? [255, 68, 51] : [255, 210, 31]);
        if (!e.shiftKey) HUD.divSel.clear();
        HUD.syncDivSel(); HUD.renderDivs(true);
        return;
      }
    }
    // select own warship?
    const R = MP.Render;
    for (const sh of S.ships) {
      if (sh.owner !== p.id || sh.kind !== 'warship' || sh._sx == null) continue;
      if (Math.hypot(sh._sx - H.sx, sh._sy - H.sy) < 14) { R.selectedShip = sh; MP.SFX.play('naval'); HUD.toast('Warship selected — click the sea to set its patrol', 'info'); return; }
    }
    if (R.selectedShip && !World.land[H.t]) {
      MP.Naval.assignPatrol(R.selectedShip, H.wx, H.wy); R.selectedShip = null; MP.SFX.play('send'); HUD.toast('Patrol assigned', 'info'); return;
    }
    R.selectedShip = null;
    if (!World.land[H.t]) return;
    const o = S.owner[H.t];
    if (o === p.id) return;
    HUD.orderAttack(o, H.t);
  };

  HUD.orderAttack = function (o, t) {
    const S = G.S, p = G.player();
    if (o && !G.canAttack(p.id, o)) { HUD.toast(G.isAllied(p.id, o) ? 'That nation is your ally' : G.protectedNow() ? 'Spawn protection — nations can only claim empty land for now' : 'Truce in effect', 'bad'); MP.SFX.play('error'); return; }
    const troops = p.troops * HUD.ratio;
    const H = MP.Render.hover;
    if (MP.War.bordersWith(p.id, o)) {
      // the click is the point of main effort: forces concentrate and break through toward it
      const at = MP.War.launch(p.id, o, troops, { fx: H.wx, fy: H.wy });
      if (at) {
        MP.SFX.play('attack');
        if (o) MP.Game.notify('attack.launched', { target: S.nations[o].name, troops: U.fmtK(troops) });
        else MP.Game.notify('attack.expand', { troops: U.fmtK(troops) });
        HUD.floatOrder(o ? `Attacking ${S.nations[o].name} with ${U.fmtK(troops)}` : `Expanding with ${U.fmtK(troops)}`);
      }
    } else if (World.coast[t] || nearCoast(t)) {
      const r = MP.Naval.launchTransport(p, t, troops);
      if (!r.ok) { HUD.toast(r.reason, 'bad'); MP.SFX.play('error'); }
      else { HUD.floatOrder(`Transport underway with ${U.fmtK(troops)}`); MP.Game.tut('tut.boat'); }
    } else { HUD.toast('No border there — land a transport on the coast instead', 'bad'); MP.SFX.play('error'); }
  };
  function nearCoast(t) { const w = World.W; for (let d = -3; d <= 3; d++) for (let e = -3; e <= 3; e++) { const u = t + d + e * w; if (u >= 0 && u < World.N && World.coast[u]) return true; } return false; }

  HUD.floatOrder = function (text) {
    const H = MP.Render.hover;
    const el = h('div', { class: 'order-float', style: { left: H.sx + 'px', top: (H.sy - 28) + 'px' } }, '⊕ ' + text);
    document.body.appendChild(el);
    setTimeout(() => el.classList.add('out'), 1200);
    setTimeout(() => el.remove(), 1800);
  };

  // ---------------- modes ----------------
  HUD.setBuildMode = function (type) {
    const S = G.S, p = G.player();
    if (!S || !p || !p.alive || S.phase !== 'play') return;
    if (HUD.mode && HUD.mode.kind === 'build' && HUD.mode.type === type) { HUD.clearMode(); return; }
    HUD.mode = { kind: 'build', type };
    HUD.banner(`<img class="ico" src="${MP.Icons.url(C.BUILD[type].icon, '#ffd21f', 32)}"> Place ${C.BUILD[type].name}`);
    MP.SFX.play('open');
    const tutMap = { warship: 'tut.warship', silo: 'tut.silo', radar: 'tut.radar', sam: 'tut.defense', abm: 'tut.defense', laser: 'tut.defense', aegis: 'tut.defense', enrich: 'tut.enrich', hub: 'tut.hub', port: 'tut.port', fort: 'tut.fort', factory: 'tut.factory', city: 'tut.city' };
    if (tutMap[type]) MP.Game.tut(tutMap[type]);
    HUD.syncSlots();
  };
  HUD.weaponClick = function (w) {
    const S = G.S, p = G.player();
    if (!S || !p || !p.alive || S.phase !== 'play') return;
    if (!p.research[w]) {
      if (p.researching && p.researching.w === w) return;
      const r = MP.Weapons.startResearch(p, w);
      if (!r.ok) { HUD.toast(r.reason, 'bad'); MP.SFX.play('error'); }
      return;
    }
    if (HUD.mode && HUD.mode.kind === 'weapon' && HUD.mode.w === w) { HUD.clearMode(); return; }
    HUD.mode = { kind: 'weapon', w };
    HUD.banner(`<img class="ico" src="${MP.Icons.url(C.WEAPON[w].icon, '#ff4433', 32)}"> Target: ${w}${HUD.launchAll ? ' · LAUNCH ALL' : ''} <span class="dim">(shift = all)</span>`, 'red');
    MP.SFX.play('open');
    HUD.syncSlots();
  };
  HUD.clearMode = function () { if (HUD.mode) HUD.mode.aimTile = null; HUD.mode = null; HUD.banner(null); HUD.syncSlots(); MP.SFX.play('close'); HUD.renderDivs && HUD.renderDivs(true); };
  HUD.banner = function (html, kind) {
    const b = els['h-banner'];
    if (!html) { b.style.display = 'none'; return; }
    b.style.display = ''; b.className = 'banner ' + (kind || '');
    els['h-banner-t'].innerHTML = html;
  };
  HUD.syncLaunchAll = function () {
    const b = document.getElementById('h-launchall');
    b.classList.toggle('on', HUD.launchAll);
    b.querySelector('span').textContent = HUD.launchAll ? 'ON' : 'OFF';
    if (HUD.mode && HUD.mode.kind === 'weapon') HUD.weaponClick(HUD.mode.w), HUD.weaponClick(HUD.mode.w);
  };
  HUD.syncRatio = function () {
    els['h-ratio-pct'].textContent = Math.round(HUD.ratio * 100) + '%';
    root.querySelectorAll('.presets button').forEach((b) => b.classList.toggle('on', Number(b.dataset.r) === HUD.ratio));
  };

  // ---------------- radial menu ----------------
  HUD.onRightClick = function (e) {
    const S = G.S;
    HUD.updateHover(e.clientX, e.clientY);
    const H = MP.Render.hover;
    if (!S || H.t < 0) return;
    if (HUD.mode) { HUD.clearMode(); return; }
    if (HUD.clearDivSel()) return;
    if (MP.Render.selectedShip && !World.land[H.t]) { MP.Naval.assignPatrol(MP.Render.selectedShip, H.wx, H.wy); MP.Render.selectedShip = null; HUD.toast('Patrol assigned', 'info'); return; }
    if (MP.Render.selectedShip) { MP.Render.selectedShip = null; return; }
    const p = G.player();
    if (p && p.divs && S.opts.mode !== 'watch') {
      const hit = HUD.divAt(p, H.sx, H.sy);
      if (hit) {
        const stack = p.divs.filter((d) => d._sx === hit._sx && d._sy === hit._sy && d.mode !== 'garrison').sort((a, b) => (b.holdAt || 0) - (a.holdAt || 0));
        const go = e.shiftKey ? stack : stack.slice(0, 1);
        for (const d of go) MP.Div.sendHome(d);
        MP.SFX.play('close');
        HUD.toast(go.length > 1 ? `${go.length} divisions return to reserve` : `${go[0].type === 'arm' ? 'Armoured' : 'Infantry'} division returns to reserve`, 'info');
        HUD.renderDivs(true);
        return;
      }
    }
    if (!HUD._rcHint) { HUD._rcHint = true; HUD.toast('Orders menu: middle-click a nation (or Alt+click)', 'info'); }
  };
  HUD.onRadialClick = function (e) {
    const S = G.S;
    HUD.updateHover(e.clientX, e.clientY);
    const H = MP.Render.hover;
    if (!S || H.t < 0) return;
    if (HUD.mode) { HUD.clearMode(); return; }
    const o = S.owner[H.t];
    if (!o) return;
    HUD.openRadial(o, e.clientX, e.clientY, H.t);
  };
  HUD.openRadial = function (o, x, y, t) {
    const S = G.S, p = G.player(), n = S.nations[o];
    const rad = els['h-radial'];
    const self = p && o === p.id;
    const watch = !p || S.opts.mode === 'watch';
    const allied = p && G.isAllied(p.id, o);
    const opts = [];
    opts.push({ id: 'info', label: 'Info', icon: 'radar' });
    if (!self && !watch && allied) {
      const team = n.team && n.team === p.team;
      opts.push({ id: 'gift', label: 'Gift', icon: 'troops' });
      opts.push({ id: 'askTroops', label: 'Ask Troops', icon: 'troops' });
      opts.push({ id: 'askCredits', label: 'Ask Credits', icon: 'coin' });
      if (n.puppet) opts.push({ id: 'cede', label: 'Cede ' + Math.round(MP.Diplo.cedeOdds(p, n) * 100) + '%', icon: 'capital' });
      else opts.push({ id: 'ally', label: team ? (n.partner ? 'Party' : 'Team') : 'Break', icon: 'flag', dis: team });
      const v = !team && MP.Diplo.sideAgainst(p, n); // it betrayed one of our allies: we may side against it
      if (v) opts.push({ id: 'side', label: 'Side: ' + v.name.slice(0, 10), icon: 'nuke' });
      opts.push({ id: 'embargo', label: p.embargo.has(o) ? 'Lift' : 'Embargo', icon: 'coin' });
    } else if (!self && !watch) {
      const hasFriends = G.alive().some((x) => x.id !== p.id && x.ai && G.isAllied(x.id, p.id));
      const talk = !p.isAlien && !n.isAlien; // the Void Armada does not negotiate, either way
      opts.push({ id: 'attack', label: 'Attack', icon: 'jet' });
      opts.push({ id: 'boat', label: 'Boat', icon: 'warship' });
      if (talk) opts.push({ id: 'ally', label: 'Ally', icon: 'flag' });
      if (talk) opts.push({ id: 'truce', label: 'Truce', icon: 'shield', dis: G.hasTruce(p.id, o) });
      if (!p.isAlien) opts.push({ id: 'target', label: p.targetId === o ? 'Untarget' : 'Target', icon: 'nuke', dis: !hasFriends });
      opts.push({ id: 'front', label: p.divPlan && p.divPlan.enemy === o ? 'Stand down' : 'Front (T)', icon: 'tank', dis: !MP.War.bordersWith(p.id, o) });
      if (!p.isAlien) opts.push({ id: 'embargo', label: p.embargo.has(o) ? 'Lift' : 'Embargo', icon: 'coin' });
    }
    opts.push({ id: 'focus', label: 'Focus', icon: 'capital' });
    const R = 92;
    rad.innerHTML = `<div class="rchip">${MP.Flags.img(n.flag, 'flag sm')} ${U.esc(n.name)}</div><button class="rc" data-id="close">✕</button>` +
      opts.map((op, i) => {
        const a = -Math.PI / 2 + i * 2 * Math.PI / opts.length;
        return `<button class="ropt ${op.dis ? 'dis' : ''}" data-id="${op.id}" style="left:${Math.cos(a) * R}px;top:${Math.sin(a) * R}px"><img src="${MP.Icons.url(op.icon, '#ece6cf', 32)}"><span>${op.label}</span></button>`;
      }).join('');
    rad.style.left = U.clamp(x, 130, window.innerWidth - 130) + 'px'; rad.style.top = U.clamp(y, 130, window.innerHeight - 130) + 'px';
    rad.style.display = '';
    MP.SFX.play('open');
    rad.onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return;
      const id = b.dataset.id;
      if (b.classList.contains('dis')) { MP.SFX.play('error'); return; }
      HUD.closeRadial();
      HUD.radialAction(id, o, t);
    };
  };
  HUD.closeRadial = function (target) {
    const rad = els['h-radial'];
    if (target && rad.contains(target)) return;
    if (rad.style.display !== 'none') rad.style.display = 'none';
  };
  HUD.radialAction = function (id, o, t) {
    const S = G.S, p = G.player(), n = S.nations[o];
    switch (id) {
      case 'info': HUD.showNationInfo(o); break;
      case 'focus': { const c = n.label || { x: n.capX, y: n.capY }; MP.Render.centerOn(c.x, c.y, Math.max(3, MP.Render.cam.z)); MP.Render.ping(n.capX, n.capY, n.color); break; }
      case 'attack': HUD.orderAttack(o, t); break;
      case 'boat': {
        const r = MP.Naval.launchTransport(p, t, p.troops * HUD.ratio);
        if (!r.ok) { HUD.toast(r.reason, 'bad'); MP.SFX.play('error'); } else HUD.floatOrder(`Transport underway with ${U.fmtK(r.ship.troops)}`);
        break;
      }
      case 'ally':
        if (G.isAllied(p.id, o)) HUD.confirm(`Break your alliance with ${n.name}?`, 'The world will remember. You will be flagged as a traitor.', () => MP.Diplo.breakAlliance(p, n, true));
        else MP.Diplo.requestAlliance(p, n);
        break;
      case 'truce': MP.Diplo.requestTruce(p, n); break;
      case 'side': {
        const v = MP.Diplo.sideAgainst(p, n);
        if (v) HUD.confirm(`Side with ${v.name} against ${n.name}?`, `${n.name} betrayed ${v.name}. Breaking with ${n.name} now is not a betrayal: no TRAITOR mark, ${v.name} will remember it, and you go to war with ${n.name}.`, () => MP.Diplo.takeSide(p, n, v));
        break;
      }
      case 'embargo': {
        const on = MP.Diplo.toggleEmbargo(p, n);
        MP.Game.wire('CABLE', on ? `EMBARGO ON ${n.name}` : `EMBARGO ON ${n.name} LIFTED`, 'embargo');
        if (on) MP.Game.notify('diplo.embargo_them', { nation: n.name });
        break;
      }
      case 'gift': HUD.giftDialog(n); break;
      case 'askTroops': MP.Diplo.requestAid(p, n, 'troops'); break;
      case 'askCredits': MP.Diplo.requestAid(p, n, 'credits'); break;
      case 'target': MP.Diplo.setTarget(p, n); HUD.refresh(); break;
      case 'front': HUD.toggleFront(o); break;
      case 'cede': HUD.confirm(`Demand that ${n.name} cede?`, `${Math.round(MP.Diplo.cedeOdds(p, n) * 100)}% chance it signs everything over to you. If it refuses, it declares independence, goes to war with you and courts your enemies. Each gift you send it adds 5%.`, () => MP.Diplo.requestCede(p, n)); break;
    }
  };

  HUD.giftDialog = function (n) {
    const p = G.player();
    HUD.modal(`<div class="mh"><span class="tag">LOGISTICS</span><h2>Gift to ${U.esc(n.name)}</h2></div>
      <div class="gift-row"><button class="btn" data-k="troops" data-f="0.1">10% troops (${U.fmtK(p.troops * 0.1)})</button><button class="btn" data-k="troops" data-f="0.25">25% troops (${U.fmtK(p.troops * 0.25)})</button></div>
      <div class="gift-row"><button class="btn" data-k="credits" data-f="0.1">10% credits (${U.fmtK(p.credits * 0.1)})</button><button class="btn" data-k="credits" data-f="0.25">25% credits (${U.fmtK(p.credits * 0.25)})</button></div>`,
    (box, close) => {
      box.addEventListener('click', (e) => {
        const b = e.target.closest('button[data-k]'); if (!b) return;
        const k = b.dataset.k, f = Number(b.dataset.f);
        const amt = MP.Diplo.gift(p, n, k, (k === 'troops' ? p.troops : p.credits) * f);
        if (amt) { MP.Game.wire('CABLE', `YOU SEND ${U.fmtK(amt)} ${k.toUpperCase()} TO ${n.name}`, 'good'); MP.SFX.play('send'); }
        close();
      });
    });
  };

  HUD.showNationInfo = function (o) {
    const S = G.S, n = S.nations[o], p = G.player();
    const doc = C.DOCTRINES.find((d) => d.id === n.doctrine);
    const rel = p && p.id !== o ? G.rel(o, p.id) : null;
    const relTxt = rel == null ? '' : rel > 40 ? 'FRIENDLY' : rel > 10 ? 'CORDIAL' : rel > -20 ? 'NEUTRAL' : rel > -50 ? 'HOSTILE' : 'HATEFUL';
    const allies = Array.from(n.allies).map((a) => S.nations[a]).filter((x) => x && x.alive);
    const wars = Array.from(n.wars).map((a) => S.nations[a]).filter((x) => x && x.alive);
    const cnt = (t) => n.st[t].reduce((a, s) => a + s.level, 0);
    const research = Object.keys(n.research);
    const odds = p && p.id !== o && !G.isAllied(p.id, o) ? Math.round(MP.Diplo.allianceOdds(p, n) * 100) : null;
    HUD.modal(`<div class="mh"><span class="tag">DOSSIER · ${n.isPlayer ? 'YOU' : n.partner ? 'PARTNER' : 'FOREIGN NATION'}</span>
      <div class="ni-head">${MP.Flags.img(n.flag, 'flag lg')}<div><h2>${U.esc(n.name)}</h2><div class="dim">${doc ? doc.name.toUpperCase() : ''} ${n.ai ? '· ' + n.personality.toUpperCase() : ''} ${n.traitorUntil > S.t ? '· <span class="red">TRAITOR</span>' : ''}</div></div></div></div>
      <div class="ni-grid">
        <div><span>Rank</span><b>#${n.rank || '-'}</b></div><div><span>Land</span><b>${U.fmtPct(100 * n.tiles / S.landTotal)}</b></div>
        <div><span>Troops</span><b>${U.fmtK(n.troops)}</b></div><div><span>Credits</span><b>${U.fmtK(n.credits)}</b></div>
        <div><span>Cities</span><b>${cnt('city')}</b></div><div><span>Factories</span><b>${cnt('factory')}</b></div>
        <div><span>Forts</span><b>${cnt('fort')}</b></div><div><span>Silos</span><b>${cnt('silo')}</b></div>
        <div><span>Defences</span><b>${cnt('sam') + cnt('abm') + cnt('laser') + cnt('aegis')}</b></div><div><span>Radar</span><b>${cnt('radar')}</b></div>
        ${rel != null ? `<div><span>Attitude</span><b>${relTxt}</b></div>` : ''}${odds != null ? `<div><span>Alliance odds</span><b>${odds}%</b></div>` : ''}
      </div>
      <div class="ni-list"><span>Arsenal</span>${research.length ? research.join(' · ') : '<i class="dim">none known</i>'}</div>
      <div class="ni-list"><span>Allies</span>${allies.length ? allies.map((a) => MP.Flags.img(a.flag, 'flag sm') + ' ' + U.esc(a.name)).join(', ') : '<i class="dim">none</i>'}</div>
      <div class="ni-list"><span>At war with</span>${wars.length ? wars.slice(0, 8).map((a) => U.esc(a.name)).join(', ') : '<i class="dim">nobody</i>'}</div>`);
  };

  // ---------------- space program panel, views, the Moon ----------------
  HUD.moonSel = -1;
  HUD.toggleSpace = function (force) {
    const box = els['h-space'];
    const open = force != null ? force : box.style.display === 'none';
    box.style.display = open ? '' : 'none';
    MP.SFX.play(open ? 'open' : 'close');
    if (open) HUD.renderSpace(true);
  };
  HUD.syncView = function () {
    const v = MP.Render.view;
    els['h-viewbar'].querySelectorAll('[data-view]').forEach((b) => b.classList.toggle('on', b.dataset.view === v));
    els['h-viewbar'].style.display = v === 'map' ? 'none' : '';
    root.classList.toggle('spaceview', v !== 'map');
    HUD.renderSpace(true);
  };
  HUD.orbitClick = function (e) {
    const g = MP.Render.orbitGeo();
    if (U.dist2(e.clientX, e.clientY, g.mx, g.my) < (g.mr + 12) ** 2) { MP.Render.setView('moon'); return; }
    if (U.dist2(e.clientX, e.clientY, g.cx, g.cy) < g.Rg * g.Rg) MP.Render.setView('map');
  };
  HUD.moonClick = function (e) {
    const g = MP.Render.moonGeo();
    if (U.dist2(e.clientX, e.clientY, g.ex, g.ey) < (g.er + 10) ** 2) { MP.Render.setView('map'); return; }
    const i = MP.Render.moonHit(e.clientX, e.clientY);
    HUD.moonSel = i;
    MP.SFX.play(i >= 0 ? 'click' : 'close');
    if (i >= 0 && els['h-space'].style.display === 'none') HUD.toggleSpace(true);
    HUD.renderSpace(true);
  };
  let spaceSig = '';
  HUD.renderSpace = function (force) {
    const S = G.S, p = G.player(), box = els['h-space'];
    if (!box || box.style.display === 'none' || !S || !p) return;
    const Sp = MP.Space, Moon = Sp.Moon, sp = p.space || { sats: 0, orbitals: [] };
    const M = Moon.get(), sel = HUD.moonSel >= 0 ? M.sectors[HUD.moonSel] : null;
    const src = Sp.source(p), reuse = !!(src && src.reuse);
    const parked = p.st.pad.reduce((a, s) => a + (s.parked || 0), 0);
    const sig = [MP.Render.view, !!p.research.Space, p.researching && p.researching.w, p.st.station.length, p.st.pad.length, parked, sp.sats, sp.orbitals.map((o) => o.aim ? Math.ceil(o.aim.at - S.t) : 'r').join(','), Math.round(p.credits / 2000), Math.ceil(Sp.nextRocketIn(p)), HUD.moonSel, M.ver, Math.round(sel ? sel.troops / 100 : 0), (S.rockets || []).length].join('|');
    if (!force && sig === spaceSig) return;
    spaceSig = sig;
    const cost = (k) => { const c = Sp.launchCost(p, k, reuse); return U.fmtK(c.credits) + (c.u ? ' + ' + c.u + ' U' : ''); };
    const v = MP.Render.view;
    let h = `<div class="ph"><span class="t">🛰 SPACE PROGRAM</span><button class="btn sm" data-x>✕</button></div>
      <div class="sp-tabs">${['map', 'orbit', 'moon'].map((k) => `<button class="btn sm ${v === k ? 'on' : ''}" data-view="${k}">${k.toUpperCase()}</button>`).join('')}</div>`;
    if (!p.research.Space) {
      const rc = MP.Weapons.researchCost(p, 'Space');
      const busy = p.researching ? `RESEARCHING ${p.researching.w.toUpperCase()} · ${Math.ceil(p.researching.total - p.researching.t)}s` : '';
      h += `<p class="sp-note">Research the space program to build <b>Space Stations</b> (P) and <b>Landing Pads</b> (Q). Rockets put satellites and orbital weapons in orbit and carry expeditions to the Moon.</p>
        <button class="btn primary sp-wide" data-res ${p.researching ? 'disabled' : ''}>${busy || `RESEARCH SPACE PROGRAM · ${U.fmtK(rc.credits)} + ${rc.u} U · ${Math.round(rc.time)}s`}</button>`;
    } else {
      const nr = Sp.nextRocketIn(p);
      h += `<div class="sp-row"><span>STATIONS <b>${p.st.station.length}</b>${p.st.station.length ? ` · next rocket ${nr <= 0 ? '<b class="g">READY</b>' : Math.ceil(nr) + 's'}` : ''}</span><button class="btn sm" data-build="station">+ STATION (P)</button></div>
        <div class="sp-row"><span>LANDING PADS <b>${p.st.pad.length}</b> · re-entry rockets parked <b>${parked}</b></span><button class="btn sm" data-build="pad">+ PAD (Q)</button></div>
        <h4>LAUNCH ${reuse ? '<span class="g">· RE-ENTRY ROCKET (−50%)</span>' : ''}</h4>
        <div class="sp-launch">
          <button class="btn sm" data-launch="satellite" title="Pictures the map: priority targets with the best odds show while you aim; your orbital weapons are intercepted 25% less">SATELLITE · ${cost('satellite')}</button>
          <button class="btn sm" data-launch="orbital" title="Waits in orbit until you fire it with O; it then aligns over the target and descends">ORBITAL WEAPON · ${cost('orbital')}</button>
          <button class="btn sm" data-launch="expedition" title="${U.fmtK(C.SPACE.expeditionTroops)} troops to ${sel ? sel.name : 'the Moon'}">EXPEDITION${sel ? ' → ' + U.esc(sel.name.toUpperCase()) : ''} · ${cost('expedition')}</button>
        </div>
        <div class="sp-row dim">IN ORBIT: <b>${sp.sats}</b> satellite${sp.sats === 1 ? '' : 's'} · <b>${sp.orbitals.length}</b> orbital weapon${sp.orbitals.length === 1 ? '' : 's'}${sp.orbitals.filter((o) => o.aim).map((o) => ` · aligning ${Math.max(0, Math.ceil(o.aim.at - S.t))}s`).join('')}</div>`;
    }
    // the Moon
    const mine = Moon.presence(p);
    h += `<h4>THE MOON ${mine ? `<span class="dim">· ${mine} SECTOR${mine > 1 ? 'S' : ''}${Moon.hasCapital(p) ? ' · CAPITAL ✔' : ''}</span>` : ''}</h4>`;
    if (sel) {
      const own = sel.owner ? S.nations[sel.owner] : null, isMine = own && own === p;
      h += `<div class="sp-sector"><b>${U.esc(sel.name.toUpperCase())}</b> · ${own ? MP.Flags.img(own.flag, 'flag xs') + ' ' + U.esc(own.name) : '<span class="dim">unclaimed</span>'} · ${U.fmtK(sel.troops)} troops${sel.capital ? ' · <span class="y">CAPITAL</span>' : ''}
        <div class="dim small">habitat ${sel.b.habitat} · mine ${sel.b.mine} · fort ${sel.b.fort} · pad ${sel.b.pad}</div></div>`;
      if (isMine) {
        const B = C.MOON.build;
        h += `<div class="sp-launch">${[['habitat', 'HABITAT', 'Grows the garrison'], ['mine', 'MINE', 'Credits and uranium'], ['fort', 'FORT', 'Defends the sector'], ['pad', 'PAD', 'Landing site'], ['capital', 'LUNAR CAPITAL', 'While it stands, the nation lives — even if Earth falls']].map(([k, l, t]) => `<button class="btn sm" data-mbuild="${k}" title="${t}">${l} · ${U.fmtK(B[k][0])}${B[k][1] ? '+' + B[k][1] + 'U' : ''}</button>`).join('')}</div>
          <div class="sp-row dim">SEND ${Math.round(HUD.ratio * 100)}% OF THE GARRISON TO:</div>
          <div class="sp-launch">${sel.adj.map((j) => { const t = M.sectors[j], o = t.owner ? S.nations[t.owner] : null; return `<button class="btn sm ${o && o !== p ? 'danger' : ''}" data-send="${j}">${o === p ? '⇢' : o ? '⚔' : '⚑'} ${U.esc(t.name)} ${o && o !== p ? '(' + U.fmtK(t.troops) + ')' : ''}</button>`; }).join('')}</div>`;
      } else h += `<p class="sp-note">${p.research.Space ? 'Launch an EXPEDITION to land here' + (own ? ' and attack it' : ' and plant your flag') + '.' : ''}</p>`;
    } else h += `<p class="sp-note">${v === 'moon' ? 'Click a sector to see it, build on it or send troops.' : 'Switch to the MOON view to see the sectors.'} A lunar capital keeps your nation alive if Earth falls — and after a TOTAL NUCLEAR WINTER, only lunar capitals are left in the war.</p>`;
    box.innerHTML = h;
    box.onclick = (ev) => {
      const b = ev.target.closest('button'); if (!b || b.disabled) return;
      if (b.dataset.x != null) { HUD.toggleSpace(false); return; }
      if (b.dataset.view) { MP.Render.setView(b.dataset.view); return; }
      let r = null;
      if (b.dataset.res != null) { r = MP.Weapons.startResearch(p, 'Space'); }
      if (b.dataset.build) { if (MP.Render.view !== 'map') MP.Render.setView('map'); HUD.setBuildMode(b.dataset.build); return; }
      if (b.dataset.launch) { r = Sp.launch(p, b.dataset.launch, b.dataset.launch === 'expedition' && sel ? sel.i : undefined); if (r.ok) HUD.toast(b.dataset.launch === 'expedition' ? `Expedition launched — ${U.fmtK(C.SPACE.expeditionTroops)} troops, landing in ${C.SPACE.moonFlight}s` : 'Rocket launched — in orbit in ' + C.SPACE.flight + 's', 'good'); }
      if (b.dataset.mbuild) { r = Moon.build(p, sel.i, b.dataset.mbuild); if (r.ok) { MP.SFX.play('build'); HUD.toast('Built on ' + sel.name, 'good'); } }
      if (b.dataset.send) { r = Moon.send(p, sel.i, Number(b.dataset.send), HUD.ratio); if (r.ok) { MP.SFX.play('attack'); HUD.toast(`${U.fmtK(r.troops)} troops on the move`, 'good'); } }
      if (r && !r.ok) { MP.SFX.play('error'); HUD.toast(r.reason, 'bad'); }
      HUD.renderSpace(true);
    };
  };

  // ---------------- the Resistance (Partisan War, after the fall) ----------------
  HUD.resSel = null;
  HUD.resistClick = function (e) {
    const S = G.S, r = S.resist, H = MP.Render.hover;
    let hit = null, hd = 16 * 16;
    for (const g of r.groups) if (g.alive && g._sx != null) { const d = (g._sx - H.sx) ** 2 + (g._sy - H.sy) ** 2; if (d < hd) { hd = d; hit = g; } }
    if (hit) { HUD.resSel = hit.id; MP.SFX.play('click'); HUD.renderResist(true); return; }
    const g = r.groups.find((x) => x.id === HUD.resSel && x.alive);
    if (!g) { HUD.toast('Click one of your partisan groups first', 'info'); return; }
    const res = MP.Resist.move(g, H.wx, H.wy);
    if (!res.ok) { MP.SFX.play('error'); HUD.toast(res.reason, 'bad'); } else MP.SFX.play('send');
  };
  let resSig = '';
  HUD.renderResist = function (force) {
    const S = G.S, box = els['h-resist'];
    if (!box) return;
    const r = S && S.resist;
    if (!r) { if (box.style.display !== 'none') box.style.display = 'none'; resSig = ''; return; }
    const occ = S.nations[r.occ], alive = r.groups.filter((g) => g.alive);
    const g = alive.find((x) => x.id === HUD.resSel);
    const tgt = g ? MP.Resist.targetNear(g) : null;
    const sig = [alive.length, Math.round(r.credits / 100), r.morale, Math.round(r.hold * 100), HUD.resSel, tgt ? tgt.id : 0].join('|');
    if (!force && sig === resSig) return;
    resSig = sig;
    box.style.display = '';
    const hold = Math.round(r.hold * 100);
    box.innerHTML = `<div class="ph"><span class="t">✊ RESISTANCE</span><span class="dim">vs ${occ ? MP.Flags.img(occ.flag, 'flag xs') + ' ' + U.esc(occ.name) : '—'}</span></div>
      <div class="rs-stats"><span>CREDITS <b>${U.fmtK(r.credits)}</b></span><span>MORALE <b>${r.morale}</b></span><span>GROUPS <b>${alive.length}</b></span></div>
      <div class="rs-hold"><span>THEIR HOLD ON THE WAR</span><div class="bar"><i style="width:${hold}%;background:${hold <= 45 ? 'var(--green)' : hold < 55 ? 'var(--y2)' : 'var(--red)'}"></i><s style="left:45%"></s></div><b>${hold}%</b></div>
      <div class="dv-btns"><button class="btn sm" data-rs="buy">+ PARTISAN GROUP · ${U.fmtK(MP.Resist.groupCost())}</button>
        <button class="btn sm ${tgt ? 'primary' : ''}" data-rs="sab" ${tgt ? '' : 'disabled'}>${tgt ? `SABOTAGE ${C.BUILD[tgt.type].name.toUpperCase()} · ${U.fmtK(MP.Resist.sabotageCost(tgt.type))}` : 'SABOTAGE (move next to a building)'}</button></div>
      <div class="dv-help">Click a group, then click their land to move it. Groups rob convoys they get close to (credits, +1 morale) and can sabotage buildings next to them (+morale). Small occupiers spot partisans more easily, and moving or striking draws attention. You rise again when their hold on their war falls to <b>45%</b> or lower.</div>`;
    box.onclick = (ev) => {
      const b = ev.target.closest('[data-rs]'); if (!b || b.disabled) return;
      const res = b.dataset.rs === 'buy' ? MP.Resist.buyGroup() : MP.Resist.sabotage(g);
      if (!res.ok) { MP.SFX.play('error'); HUD.toast(res.reason, 'bad'); } else MP.SFX.play(b.dataset.rs === 'buy' ? 'build' : 'attack');
      HUD.renderResist(true);
    };
  };

  // ---------------- drone hub panel ----------------
  HUD.openDronePanel = function (s) {
    const S = G.S, E = MP.Emp;
    HUD.modal('<div id="dh-body"></div>', (box, close) => {
      const body = box.querySelector('#dh-body');
      const render = () => {
        if (!S.structs.includes(s)) { close(); return; }
        const slots = E.hubSwarms(s), cds = s.cds || [], ready = Array.from({ length: slots }, (_, i) => (cds[i] || 0) <= S.t).filter(Boolean).length;
        const P = [['front', 'FRONTLINE', 'Burst over the enemy front nearest the hub'], ['divisions', 'DIVISIONS', 'Hunt enemy divisions'], ['buildings', 'BUILDINGS', 'Hit enemy forts, MG placements, drone hubs, defences and silos']];
        body.innerHTML = `<div class="mh"><span class="tag">DRONE HUB · LEVEL ${s.level}</span><h2>SWARM CONTROL</h2>
          <p class="dim">${ready}/${slots} swarm${slots > 1 ? 's' : ''} ready · burst ${Math.round(E.hubAoe(s))} tiles · launches when the enemy is within ${E.hubTrigger(s)} tiles · reach ${E.hubReach(s)} · supports drone divisions within ${E.hubZone(s)} tiles</p></div>
          <h4>TARGET PRIORITY</h4><div class="row-btns">${P.map(([id, l, t]) => `<button class="btn ${s.prio === id || (!s.prio && id === 'front') ? 'on' : ''}" data-prio="${id}" title="${t}">${l}</button>`).join('')}</div>
          <h4>SWARMS</h4><div class="row-btns"><button class="btn ${s.mode !== 'stack' ? 'on' : ''}" data-mode="spread" title="Each swarm takes a different target">SPREAD</button><button class="btn ${s.mode === 'stack' ? 'on' : ''}" data-mode="stack" title="Up to 3 swarms hit the same target together">STACK (MAX 3)</button></div>
          <p class="dim small">Swarms fly slowly and can be shot down by enemy MG placements on the way. Build on the hub again to upgrade it.</p>`;
      };
      render();
      const iv = setInterval(render, 1000);
      box.addEventListener('click', (e) => {
        const b = e.target.closest('[data-prio],[data-mode]'); if (!b) return;
        if (b.dataset.prio) s.prio = b.dataset.prio;
        if (b.dataset.mode) s.mode = b.dataset.mode;
        MP.SFX.play('toggle'); render();
      });
      const obs = new MutationObserver(() => { if (!document.body.contains(box)) { clearInterval(iv); obs.disconnect(); } });
      obs.observe(document.getElementById('modal-root'), { childList: true });
    });
  };

  // ---------------- divisions: R armour · F infantry · T whole army · selection orders · X execute ----------------
  HUD.divSel = new Set();
  HUD.selectedDivs = function () { const p = G.player(); return p && p.divs ? p.divs.filter((d) => HUD.divSel.has(d.id)) : []; };
  HUD.syncDivSel = function () {
    const sel = HUD.selectedDivs();
    for (const id of Array.from(HUD.divSel)) if (!sel.some((d) => d.id === id)) HUD.divSel.delete(id);
    if (sel.length) {
      const arm = sel.filter((d) => d.type === 'arm').length;
      HUD._divBanner = true;
      HUD.banner(`<b>${sel.length} DIVISION${sel.length > 1 ? 'S' : ''} SELECTED</b>${arm ? ' (' + arm + ' armour)' : ''} · click <b>enemy land</b> = objective (no troops sent) · click an <b>enemy flag</b> = engage it · click <b>your land</b> = move · shift-click flags to add · <b>X</b> executes the plan · right-click deselects`);
    } else if (HUD._divBanner) { HUD._divBanner = false; HUD.banner(null); }
  };
  HUD.clearDivSel = function () { if (!HUD.divSel.size) return false; HUD.divSel.clear(); HUD.syncDivSel(); MP.SFX.play('close'); return true; };
  // a visible enemy division under the cursor
  HUD.foeDivAt = function (p, sx, sy) {
    let hit = null, hd = 26 * 26;
    for (const n of G.S.nations) {
      if (!n || !n.alive || n === p || !n.divs) continue;
      for (const d of n.divs) { if (d._hx == null) continue; const dd = (d._hx - sx) ** 2 + (d._hy - sy) ** 2; if (dd < hd) { hd = dd; hit = d; } }
    }
    return hit;
  };
  HUD.executePlan = function () {
    const S = G.S, p = G.player();
    if (!S || !p || !p.alive || S.phase !== 'play') return;
    const r = MP.Div.executePlan(p, p.troops * HUD.ratio);
    if (!r.ok) { MP.SFX.play('error'); HUD.toast(r.reason, 'bad'); return; }
    MP.SFX.play('attack');
    const names = { spearhead: 'SPEARHEAD', broad: 'BROAD FRONT', encircle: 'ENCIRCLE' };
    HUD.toast(`Plan executed · ${names[p.divStance] || 'SPEARHEAD'} · ${U.fmtK(r.troops)} troops on ${r.count} front${r.count > 1 ? 's' : ''} — the attack follows your objectives by itself`, 'good');
    MP.Game.wire('IMINT', `BATTLE PLAN EXECUTED — ${names[p.divStance] || 'SPEARHEAD'}`, 'good');
  };
  HUD.setStance = function (st) {
    const p = G.player(); if (!p) return;
    p.divStance = st; MP.settings.set('divStance', st);
    if (p.divPlan) p.divPlan.reform = true;
    MP.Div.updatePlanFoci(p);
    MP.SFX.play('toggle');
    const tip = { spearhead: 'SPEARHEAD — attacks drive hard at your objectives', broad: 'BROAD FRONT — even pressure along the whole line, 8% cheaper', encircle: 'ENCIRCLE — two prongs behind both ends of the front close a pocket', hold: 'HOLD — divisions dig in where they stand (+15% defence) and do not advance' }[st];
    HUD.toast(tip, 'info');
    HUD.renderDivs(true);
  };
  HUD.divAt = function (p, sx, sy) {
    let hit = null, hd = 24 * 24;
    for (const d of p.divs) { if (d._hx == null) continue; const dd = (d._hx - sx) ** 2 + (d._hy - sy) ** 2; if (dd < hd) { hd = dd; hit = d; } }
    return hit;
  };
  HUD.dispatchDiv = function (type) {
    const S = G.S, p = G.player();
    if (!S || !p || !p.alive || S.phase !== 'play') return;
    const H = MP.Render.hover;
    if (H.t < 0) return;
    const r = MP.Div.dispatch(p, type, H.wx, H.wy);
    if (!r.ok) { MP.SFX.play('error'); HUD.toast(r.reason, 'bad'); return; }
    MP.SFX.play(type === 'arm' ? 'attack' : 'send');
    const d = r.div, o = d.front ? S.nations[d.front] : null;
    HUD.toast(`${type === 'arm' ? 'Armoured' : 'Infantry'} division → ${o ? 'the ' + o.name + ' front' : 'this spot'}${r.stack > 1 ? ` · STACK ${r.stack}/${C.DIV.stackMax}` : ' · press again here to stack'}`, 'good');
    MP.FX && MP.FX.ping(d.ax, d.ay, type === 'arm' ? [255, 176, 0] : [236, 230, 207]);
    HUD.renderDivs(true);
  };

  // ---------------- divisions / front planning (T) ----------------
  HUD.toggleFront = function (forceEnemy) {
    const S = G.S, p = G.player();
    if (!S || !p || !p.alive || S.phase !== 'play') return;
    const H = MP.Render.hover;
    const o = forceEnemy || (H.t >= 0 ? S.owner[H.t] : 0);
    if (p.divPlan && (!o || o === p.id || o === p.divPlan.enemy)) {
      const e = S.nations[p.divPlan.enemy];
      MP.Div.recall(p); MP.SFX.play('close');
      HUD.toast(`Divisions stand down from the ${e ? e.name : ''} front`, 'info');
      HUD.renderFront(true); return;
    }
    if (!o || o === p.id) { HUD.toast('Hover a neighbouring nation and press T to man that front', 'info'); return; }
    const r = MP.Div.togglePlan(p, o);
    const n = S.nations[o];
    if (r === 'busy') { HUD.toast(`Your divisions are on the ${S.nations[p.divPlan.enemy].name} front — RECALL them first`, 'bad'); MP.SFX.play('error'); }
    else if (r === 'nofront') { HUD.toast(G.isAllied(p.id, o) ? 'That nation is your ally' : 'You share no border with ' + n.name, 'bad'); MP.SFX.play('error'); }
    else if (r === 'on') {
      MP.SFX.play('attack');
      MP.Game.wire('IMINT', `YOUR DIVISIONS TAKE UP POSITIONS FACING ${n.name}${p.divPlan.prepared ? '' : ' · UNDER FIRE, NO TIME TO PREPARE'}`, p.divPlan.prepared ? 'good' : 'bad');
      MP.Game.notify('front.plan', { nation: n.name, text: p.divPlan.prepared ? `Divisions on the ${n.name} line. If they come, we are ready for them.` : `Divisions moving up under fire. No time to dig in properly.`, priority: 1 });
    }
    HUD.renderFront(true);
  };
  let frontSig = '';
  // the T plan: a slim banner over the build bar (the DIVISIONS panel holds everything else)
  HUD.renderFront = function (force) {
    const S = G.S, p = G.player(), box = els['h-front'];
    HUD.renderDivs(force);
    if (!box) return;
    const plan = p && p.alive && S && S.phase === 'play' ? p.divPlan : null;
    const sig = plan ? plan.enemy + ':' + plan.prepared : '';
    if (!force && sig === frontSig) return;
    frontSig = sig;
    if (!plan) { box.innerHTML = ''; return; }
    const e = S.nations[plan.enemy];
    box.innerHTML = `<div class="fp-mini"><img class="ico" src="${MP.Icons.url('tank', '#ffd21f', 32)}"> WHOLE ARMY ON THE ${MP.Flags.img(e.flag, 'flag xs')} <b>${U.esc(e.name)}</b> FRONT ·
      ${plan.prepared ? '<span class="g">PREPARED +' + (G.has(p, 'ironLine') ? 25 : 15) + '%</span>' : '<span class="amber">UNDER FIRE</span>'} · <span class="dim">T AGAIN TO STAND DOWN</span> <button class="btn sm danger" data-fa="recall">RECALL</button></div>`;
    box.onclick = (ev) => { if (ev.target.closest('[data-fa="recall"]')) HUD.toggleFront(plan.enemy); };
  };

  // the DIVISIONS panel: always on screen during a match — what you have, what it costs, how to use it
  let divSig = '';
  HUD.renderDivs = function (force) {
    const S = G.S, p = G.player(), box = els['h-divs'];
    if (!box) return;
    if (!S || !p || !p.alive || S.opts.mode === 'watch' || S.phase !== 'play') { if (box.style.display !== 'none') box.style.display = 'none'; divSig = ''; return; }
    const divs = p.divs || [];
    const arm = divs.filter((d) => d.type === 'arm'), inf = divs.filter((d) => d.type === 'inf');
    const free = (l) => l.filter((d) => d.mode === 'garrison').length;
    const untrained = divs.filter((d) => !d.trainedFull && !d.training).length;
    const training = divs.filter((d) => d.training).length, trained = divs.filter((d) => d.trainedFull).length;
    const total = divs.reduce((a, d) => a + d.size, 0);
    const tc = MP.Div.trainCost(p) * untrained, uc = MP.Div.upgradeCost(p), rc = MP.Div.raiseCost(p);
    const maxed = (p.divLevel || 0) >= C.DIV.upgradeMax;
    if (p.divStance == null) p.divStance = MP.settings.get('divStance', 'spearhead');
    const objs = divs.filter((d) => d.mode === 'hold' && d.ax != null && S.owner[Math.floor(d.ax) + Math.floor(d.ay) * World.W] !== p.id).length;
    const sig = [divs.length, arm.length, free(arm), free(inf), untrained, training, p.divLevel || 0, Math.round(total / 500), p.credits >= tc, p.credits >= uc, p.credits >= rc, HUD.mode && HUD.mode.kind === 'div' ? HUD.mode.type : '', p.divStance, objs, !!p.divPlan].join('|');
    if (!force && sig === divSig) return;
    divSig = sig;
    box.style.display = '';
    const md = HUD.mode && HUD.mode.kind === 'div' ? HUD.mode.type : '';
    const row = (type, list, key, label, icon) => `<button class="dv-row ${md === type ? 'on' : ''}" data-dv="${type}" title="Hover your front line and press ${key}, or click here then click the front">
        <img class="ico" src="${MP.Icons.url(icon, type === 'arm' ? '#ffb000' : '#ece6cf', 32)}"><b>${label}</b><span class="n">${list.length}</span>
        <span class="dim">${free(list)} IN RESERVE</span><span class="key">${key}</span></button>`;
    box.innerHTML = `<div class="ph"><span class="t">⚑ DIVISIONS</span><span class="dim">LV ${p.divLevel || 0} · ${U.fmtK(total)} TROOPS${trained ? ' · ' + trained + ' TRAINED' : ''}</span></div>
      ${row('arm', arm, 'R', 'ARMOUR', 'tank')}${row('inf', inf, 'F', 'INFANTRY', 'troops')}
      <div class="dv-btns">
        <button class="btn sm" data-fa="train" ${untrained && p.credits >= tc ? '' : 'disabled'} title="Fully trained divisions count double. Only divisions that are not trained yet can be trained.">TRAIN ALL · ${untrained ? U.fmtK(tc) : training ? training + ' TRAINING' : 'DONE'}</button>
        <button class="btn sm" data-fa="upgrade" ${!maxed && p.credits >= uc ? '' : 'disabled'} title="Every division gets bigger and stronger">${maxed ? 'MAX LEVEL' : 'UPGRADE · ' + U.fmtK(uc)}</button>
        <button class="btn sm" data-fa="raise" ${p.credits >= rc && !G.has(p, 'noRaise') ? '' : 'disabled'} title="${G.has(p, 'noRaise') ? 'Nuclear-First, Men-Second cannot raise new divisions' : 'Raise one more division'}">${G.has(p, 'noRaise') ? 'NO NEW DIVISIONS' : '+1 DIVISION · ' + U.fmtK(rc)}</button>
      </div>
      <div class="dv-plan"><span class="lbl">ATTACK PLAN</span>${[['spearhead', 'SPEARHEAD', 'Attacks drive hard at your objectives'], ['broad', 'BROAD', 'Even pressure along the whole line, 8% cheaper'], ['encircle', 'ENCIRCLE', 'Two prongs behind both ends of the front close a pocket'], ['hold', 'HOLD', 'Divisions dig in where they stand (+15% defence) and do not advance']].map(([id, l, t]) => `<button class="btn sm ${p.divStance === id ? 'on' : ''}" data-st="${id}" title="${t}">${l}</button>`).join('')}</div>
      <button class="btn sm dv-exec ${objs || p.divPlan ? 'primary' : ''}" data-fa="exec" ${p.divStance === 'hold' ? 'disabled' : ''} title="Launch one attack per enemy in your plan with your attack % — it then follows your objectives without more clicks">⚔ EXECUTE PLAN · X${objs ? ' · ' + objs + ' OBJECTIVE' + (objs > 1 ? 'S' : '') : ''}</button>
      <div class="dv-help"><b>R</b>/<b>F</b> on your front sends armour / infantry there (again = <b>stack</b>, max 3). <b>Click a flag</b> to select it, then click <b>enemy land</b> to give it an objective, or an <b>enemy flag</b> to engage it — no troops are sent. Pick a plan and press <b>X</b>: one attack follows your objectives. <b>T</b> = whole army to a front. Right-click a flag = home.</div>`;
    box.onclick = (ev) => {
      const dv = ev.target.closest('[data-dv]');
      if (dv) {
        const type = dv.dataset.dv;
        if (HUD.mode && HUD.mode.kind === 'div' && HUD.mode.type === type) { HUD.clearMode(); HUD.renderDivs(true); return; }
        HUD.mode = { kind: 'div', type };
        HUD.banner(`<img class="ico" src="${MP.Icons.url(type === 'arm' ? 'tank' : 'troops', '#ffd21f', 32)}"> Click your front line to send ${type === 'arm' ? 'an armoured' : 'an infantry'} division there · shift-click to send several`);
        MP.SFX.play('open'); HUD.renderDivs(true); return;
      }
      const stb = ev.target.closest('[data-st]'); if (stb) { HUD.setStance(stb.dataset.st); return; }
      const b = ev.target.closest('[data-fa]'); if (!b || b.disabled) return;
      const a = b.dataset.fa;
      if (a === 'exec') { HUD.executePlan(); HUD.renderDivs(true); return; }
      let r = null;
      if (a === 'train') r = MP.Div.trainAll(p);
      if (a === 'upgrade') r = MP.Div.upgrade(p);
      if (a === 'raise') r = MP.Div.raise(p);
      if (r) { if (r.ok) { MP.SFX.play('upgrade'); HUD.toast(a === 'train' ? `Training ${r.count} divisions (${C.DIV.trainTime}s)` : a === 'upgrade' ? `Divisions upgraded to level ${p.divLevel}` : 'New division raised — it waits in reserve', 'good'); } else { MP.SFX.play('error'); HUD.toast(r.reason, 'bad'); } }
      HUD.renderDivs(true);
    };
  };

  // ---------------- offers / council / directives ----------------
  HUD.renderOffers = function () {
    const S = G.S, box = els['h-offers'];
    if (!S) { box.innerHTML = ''; return; }
    box.innerHTML = '';
    for (const of of S.offers.slice(-3)) {
      const n = S.nations[of.from];
      if (!n) continue;
      if (of.kind === 'side') { // an ally betrayed another ally: take the betrayed one's side?
        const v = S.nations[of.victim]; if (!v) continue;
        const el = h('div', { class: 'offer side panel brk' },
          h('div', { class: 'of-l' }, h('img', { src: MP.Icons.url('flag', '#ff4433', 32), class: 'ico' }),
            h('div', null, h('div', { class: 'of-n', html: MP.Flags.img(n.flag, 'flag sm') + ' ' + U.esc(n.name) + ' <span class="red">BETRAYED</span> ' + MP.Flags.img(v.flag, 'flag sm') + ' ' + U.esc(v.name) }),
              h('div', { class: 'of-k' }, 'TAKE ' + v.name + "'S SIDE? NO TRAITOR MARK"),
              h('div', { class: 'of-bar' }, h('i', { 'data-offer': '1' })))),
          h('button', { class: 'btn accept', onclick: () => MP.Diplo.answerOffer(of, true) }, '⚔ SIDE WITH ' + v.name.slice(0, 14)),
          h('button', { class: 'btn decline', onclick: () => MP.Diplo.answerOffer(of, false) }, '✕ STAY OUT'),
          h('button', { class: 'btn sm info', title: 'Dossier', onclick: () => HUD.showNationInfo(n.id) }, 'i'));
        el._offer = of;
        box.appendChild(el);
        continue;
      }
      const el = h('div', { class: 'offer panel brk' },
        h('div', { class: 'of-l' }, h('img', { src: MP.Icons.url(of.kind === 'ally' ? 'flag' : 'shield', '#3ee6ff', 32), class: 'ico' }),
          h('div', null, h('div', { class: 'of-n', html: MP.Flags.img(n.flag, 'flag sm') + ' ' + U.esc(n.name) }), h('div', { class: 'of-k' }, of.kind === 'ally' ? 'OFFERS AN ALLIANCE' : 'OFFERS A TRUCE'),
            h('div', { class: 'of-bar' }, h('i', { 'data-offer': '1' })))),
        h('button', { class: 'btn accept', onclick: () => MP.Diplo.answerOffer(of, true) }, '✔ ACCEPT'),
        h('button', { class: 'btn decline', onclick: () => MP.Diplo.answerOffer(of, false) }, '✕ DECLINE'),
        h('button', { class: 'btn sm info', title: 'Dossier', onclick: () => HUD.showNationInfo(n.id) }, 'i'));
      el._offer = of;
      box.appendChild(el);
    }
  };

  HUD.openCouncil = function (res) {
    const el = els['h-council'];
    el.style.display = '';
    el.innerHTML = `<div class="ph"><span class="t">GLOBAL COUNCIL · SESSION</span><span id="cc-t"></span></div>
      <h3>${U.esc(res.name)}</h3><p>${U.esc(res.desc)}</p>${res.targetName ? `<p class="dim">Subject: <b>${U.esc(res.targetName)}</b></p>` : ''}
      <div class="cc-bar"><i id="cc-bar"></i></div>
      <div class="cc-votes">${G.player() && G.player().alive && !G.player().isAlien && G.S.opts.mode !== 'watch' ? `<button class="btn yes" data-v="yes">AYE</button><button class="btn no" data-v="no">NAY</button><button class="btn" data-v="abstain">ABSTAIN</button>` : '<span class="dim">OBSERVING</span>'}</div>`;
    el.onclick = (e) => {
      const b = e.target.closest('button[data-v]'); if (!b) return;
      MP.Diplo.playerVote(b.dataset.v);
      el.querySelectorAll('button[data-v]').forEach((x) => x.classList.toggle('on', x === b));
    };
    el._res = res;
  };
  HUD.closeCouncil = function (res, passed) {
    const el = els['h-council'];
    el.innerHTML = `<div class="ph"><span class="t">GLOBAL COUNCIL · RESULT</span></div><h3>${U.esc(res.name)}</h3>
      <div class="cc-result ${passed ? 'pass' : 'fail'}">${passed ? 'PASSED' : 'FAILED'} <b>${res.yes}</b> – <b>${res.no}</b></div>`;
    el._res = null;
    setTimeout(() => { if (!el._res) el.style.display = 'none'; }, 5000);
  };

  HUD.offerDirective = function () {
    const S = G.S;
    const taken = new Set(G.player().directives);
    const pool = C.DIRECTIVES.filter((d) => !taken.has(d.id));
    const pick = [];
    while (pick.length < 3 && pool.length) pick.push(pool.splice(S.rng.int(pool.length), 1)[0]);
    HUD.modal(`<div class="mh"><span class="tag">FIELD DIRECTIVE</span><h2>Choose a directive</h2><p class="dim">Your reach has grown. Commit to one standing order for the rest of the war.</p></div>
      <div class="cards">${pick.map((d) => `<button class="card" data-id="${d.id}"><b>${d.name}</b><span>${d.desc}</span></button>`).join('')}</div>`,
    (box, close) => {
      box.addEventListener('click', (e) => {
        const b = e.target.closest('.card'); if (!b) return;
        const p = G.player();
        p.directives.push(b.dataset.id); p.mods = G.computeMods(p);
        MP.Game.wire('ADVISOR', `DIRECTIVE ADOPTED · ${C.DIRECTIVES.find((d) => d.id === b.dataset.id).name.toUpperCase()}`, 'advisor');
        MP.SFX.play('researchDone');
        close();
      });
    }, { noClose: true });
  };

  // ---------------- generic modal / confirm / toast / tooltip ----------------
  HUD.modal = function (html, setup, opts) {
    const wrap = h('div', { class: 'modal-wrap' });
    const box = h('div', { class: 'modal panel brk', html: html + (opts && opts.noClose ? '' : '<button class="btn icon mclose">✕</button>') });
    wrap.appendChild(box);
    document.getElementById('modal-root').appendChild(wrap);
    MP.SFX.play('open');
    const close = () => { wrap.remove(); MP.SFX.play('close'); };
    const x = box.querySelector('.mclose');
    if (x) x.addEventListener('click', close);
    wrap.addEventListener('mousedown', (e) => { if (e.target === wrap && !(opts && opts.noClose)) close(); });
    if (setup) setup(box, close);
    return { box, close };
  };
  HUD.confirm = function (title, text, yes) {
    HUD.modal(`<div class="mh"><span class="tag">CONFIRM</span><h2>${U.esc(title)}</h2><p class="dim">${U.esc(text)}</p></div><div class="row-btns"><button class="btn danger" data-y>CONFIRM</button><button class="btn" data-n>CANCEL</button></div>`,
      (box, close) => { box.querySelector('[data-y]').onclick = () => { close(); yes(); }; box.querySelector('[data-n]').onclick = close; });
  };
  HUD.toast = function (text, kind) {
    const box = els['h-toasts'];
    if (!box) return;
    const el = h('div', { class: 'toast ' + (kind || '') }, text);
    box.appendChild(el);
    while (box.children.length > 4) box.firstChild.remove();
    setTimeout(() => el.classList.add('out'), 2400);
    setTimeout(() => el.remove(), 3000);
  };
  HUD.showTip = function (anchor, html, dir) {
    const tip = els['h-tip'];
    tip.innerHTML = html; tip.style.display = '';
    const r = anchor.getBoundingClientRect();
    if (dir === 'up') {
      tip.style.left = Math.max(8, Math.min(window.innerWidth - 290, r.left + r.width / 2 - 140)) + 'px';
      tip.style.top = Math.max(8, r.top - tip.offsetHeight - 8) + 'px';
    } else {
      tip.style.left = Math.max(8, Math.min(window.innerWidth - 290, r.left - 290)) + 'px';
      tip.style.top = Math.max(8, r.top - 10) + 'px';
    }
  };
  HUD.hideTip = function () { els['h-tip'].style.display = 'none'; };
  HUD.savedIndicator = function (ok) { HUD.toast(ok ? 'Match saved' : 'Save failed — storage blocked', ok ? 'good' : 'bad'); };
  HUD.flashDefcon = function () { els['h-defcon'].classList.remove('flash'); void els['h-defcon'].offsetWidth; els['h-defcon'].classList.add('flash'); };

  // ---------------- wire ----------------
  const TAG_ICON = { FLASH: 'emp', CABLE: 'flag', RADAR: 'radar', IMINT: 'shield', OSINT: 'flag', ADVISOR: 'radar', COUNCIL: 'capital' };
  HUD.pushWire = function (item) {
    const box = els['h-wire'];
    if (!box) return;
    const el = h('div', { class: 'wi ' + item.cls },
      h('img', { class: 'ico', src: MP.Icons.url(TAG_ICON[item.tag] || 'flag', '#8d8670', 32) }),
      h('span', { class: 'wt' }, U.fmtTime(MP.Game.elapsed ? Math.max(0, item.t - (G.S.playStart || 0)) : item.t)),
      h('span', { class: 'wtag tag-' + item.tag.toLowerCase() }, item.tag === 'ADVISOR' ? 'VESPER' : item.tag),
      h('span', { class: 'wx' }, item.text));
    box.appendChild(el);
    while (box.children.length > 7) box.firstChild.remove();
  };

  // ---------------- per-frame / periodic refresh ----------------
  HUD.startMatch = function () {
    document.body.classList.add('in-match');
    root.style.display = '';
    els['h-wire'].innerHTML = '';
    els['h-offers'].innerHTML = '';
    els['h-council'].style.display = 'none';
    HUD.mode = null; HUD.banner(null);
    HUD.ratio = MP.settings.get('ratio', 0.25);
    HUD.syncRatio(); HUD.syncSpeed(); HUD.syncLaunchAll();
    const watch = G.S.opts.mode === 'watch';
    document.body.classList.toggle('watch', watch);
    MP.bus.off('advisor:line', HUD._onLine);
    HUD._onLine = (d) => { if (d && d.text && d.priority >= 1) HUD.pushWire({ t: G.S ? G.S.t : 0, tag: 'ADVISOR', text: d.text.toUpperCase(), cls: 'advisor' }); };
    MP.bus.on('advisor:line', HUD._onLine);
  };
  HUD.stopMatch = function () {
    document.body.classList.remove('in-match', 'watch');
    root.style.display = 'none';
    document.getElementById('modal-root').innerHTML = '';
  };
  HUD.syncSpeed = function () {
    els['h-speed'].querySelectorAll('button').forEach((b) => {
      const sp = Number(b.dataset.sp);
      b.classList.toggle('on', sp === 0 ? MP.Game.paused : (!MP.Game.paused && MP.Game.speed === sp));
    });
    els['h-pause'].style.display = MP.Game.paused && MP.Game.running ? '' : 'none';
  };

  HUD.syncSlots = function () {
    const p = G.player();
    if (!p) return;
    for (const type of C.BUILD_ORDER.concat(C.DEFENSE_ORDER)) {
      const c = G.structCost(p, type);
      const el = document.getElementById('cost-' + type);
      if (!el) continue;
      el.textContent = U.fmtK(c.credits) + (c.u ? '·' + c.u + 'U' : '');
      const slot = el.parentElement;
      const afford = p.credits >= c.credits && p.uranium >= c.u;
      slot.classList.toggle('poor', !afford);
      slot.classList.toggle('on', !!(HUD.mode && HUD.mode.kind === 'build' && HUD.mode.type === type));
    }
    for (const w of C.WEAPON_ORDER) {
      const slot = root.querySelector(`.wslot[data-w="${w}"]`);
      const def = C.WEAPON[w];
      const unlocked = G.S.defcon <= def.defcon && G.S.opts.nukes !== false;
      const res = !!p.research[w];
      const resing = p.researching && p.researching.w === w;
      slot.classList.toggle('locked', !res);
      slot.classList.toggle('sealed', !unlocked);
      slot.classList.toggle('on', !!(HUD.mode && HUD.mode.kind === 'weapon' && HUD.mode.w === w));
      const cEl = document.getElementById('wc-' + w);
      const prog = document.getElementById('wp-' + w);
      if (res) {
        const lc = MP.Weapons.launchCost(p, w);
        cEl.textContent = U.fmtK(lc.credits) + (lc.u ? '·' + lc.u + 'U' : '');
        slot.classList.toggle('poor', p.credits < lc.credits || p.uranium < lc.u);
        prog.style.width = '0';
      } else if (resing) {
        cEl.textContent = Math.ceil(p.researching.total - p.researching.t) + 's';
        prog.style.width = (100 * p.researching.t / p.researching.total) + '%';
      } else {
        const rc = MP.Weapons.researchCost(p, w);
        cEl.textContent = unlocked ? (rc.u ? rc.u + 'U' : U.fmtK(rc.credits)) : 'D' + def.defcon;
        slot.classList.toggle('poor', p.credits < rc.credits || p.uranium < rc.u);
        prog.style.width = '0';
      }
    }
    const ready = p.st.silo.reduce((a, s) => a + (G.isActive(s) ? s.ready : 0), 0);
    document.getElementById('h-silos').textContent = `${p.st.silo.length} SILO${p.st.silo.length === 1 ? '' : 'S'} · ${ready} READY`;
  };

  function clockFace(sec) {
    // small analog face: minute hand toward 12 as clock drops
    const frac = U.clamp(sec / (12 * 60), 0, 1);
    const ang = -frac * Math.PI * 2 * (12 / 60) * 5; // 12 min → 60° from top
    const x = 8 + Math.sin(ang) * 5.5, y = 8 - Math.cos(ang) * 5.5;
    const col = sec < 120 ? '#ff4433' : sec < 300 ? '#ffb000' : '#ece6cf';
    return `<svg class="ico" viewBox="0 0 16 16"><circle cx="8" cy="8" r="6.6" fill="none" stroke="${col}" stroke-width="1.3"/><line x1="8" y1="8" x2="8" y2="2.6" stroke="${col}" stroke-width="1.3"/><line x1="8" y1="8" x2="${x.toFixed(2)}" y2="${y.toFixed(2)}" stroke="#ffd21f" stroke-width="1.1"/></svg>`;
  }

  // DOM writes only when the value actually changed: no style/layout work for identical refreshes,
  // and buttons inside the panels aren't rebuilt under the cursor.
  function setT(el, v) { if (el && el._mpT !== v) { el._mpT = v; el._mpH = undefined; el.textContent = v; } }
  function setH(el, v) { if (el && el._mpH !== v) { el._mpH = v; el._mpT = undefined; el.innerHTML = v; } }
  HUD.setT = setT; HUD.setH = setH;

  HUD.frame = function (dt) {
    if (!MP.Game.running || !G.S) return;
    refreshT -= dt;
    // offer timers (smooth)
    const S = G.S;
    els['h-offers'].querySelectorAll('.offer').forEach((el) => {
      const of = el._offer; if (!of) return;
      const bar = el.querySelector('i[data-offer]');
      if (bar) bar.style.width = (100 * Math.max(0, of.until - S.t) / of.total) + '%';
    });
    if (S.council.active) { const b = document.getElementById('cc-bar'); if (b) b.style.width = (100 * Math.max(0, S.council.active.closes - S.t) / S.council.active.total) + '%'; const t = document.getElementById('cc-t'); if (t) t.textContent = U.fmtTime(S.council.active.closes - S.t); }
    if (refreshT > 0) return;
    const q = MP.Render.quality;
    refreshT = q === 'low' ? 0.3 : q === 'balanced' ? 0.2 : 0.15;
    HUD.refresh();
  };

  HUD.refresh = function () {
    const S = G.S, p = G.player(), Game = MP.Game;
    // nuclear winter
    const wc = els['h-winter'];
    if (S.winter) {
      const W = S.winter, left = Math.max(0, W.left), est = W.elapsed + W.left, ym = (m) => `${Math.floor(m / 12)}y ${Math.floor(m % 12)}m`;
      wc.style.display = '';
      setH(wc, `<b>❄ NUCLEAR WINTER</b> · ${ym(left)} left · estimate <b class="${est > 300 ? 'red' : ''}">${ym(est)}</b> / 30y · troops cannot be replaced · every detonation +10 months`);
    } else if (wc.style.display !== 'none') { wc.style.display = 'none'; setH(wc, ''); }
    // status
    const d = S.defcon;
    setT(els['h-defcon'], 'DEFCON ' + d);
    els['h-defcon'].className = 'defcon d' + d;
    const months = Math.floor(S.t / C.MONTH_SECONDS);
    setT(els['h-date'], U.MONTHS[months % 12] + ' ' + (C.START_YEAR + Math.floor(months / 12)));
    setT(els['h-match'], S.phase === 'spawn' ? U.fmtTime(S.matchSeconds) : U.fmtTime(Game.matchLeft()));
    const alive = G.alive().length;
    setT(els['h-alive'], alive);
    setT(els['h-clock'], U.fmtTime(S.clock));
    els['h-clock'].className = S.clock < 120 ? 'red' : S.clock < 300 ? 'amber' : '';
    setH(els['h-clockface'], clockFace(S.clock));
    els['h-peace-wrap'].classList.toggle('land-now', !!(p && p.isAlien && !S.alienLanded));
    if (S.phase === 'spawn' && !(p && p.isAlien)) { setT(els['h-peace'], U.fmtTime(S.spawnLeft)); els['h-peace-wrap'].title = 'Choose your spawn'; }
    else if (S.alienId && !S.alienLanded) {
      const cmd = p && p.isAlien;
      setT(els['h-peace'], (cmd ? 'LAND NOW · ' : 'LANDFALL ') + U.fmtTime(S.alienLeft != null ? S.alienLeft : S.alienGrace));
      els['h-peace-wrap'].title = cmd ? 'Click to bring the fleet down now (otherwise it lands when this reaches zero)' : 'The Void Armada lands when this reaches zero';
      els['h-peace-ico'].src = MP.Icons.url('orbit', '#7dff5a', 32);
    }
    else if (S.defcon === 5 && S.opts.nukes !== false) { setT(els['h-peace'], U.fmtTime(Game.peaceLeft())); els['h-peace-wrap'].title = 'Peace timer — weapons unlock at DEFCON 4'; }
    else if (S.opts.council) { setT(els['h-peace'], S.council.active ? 'VOTE' : U.fmtTime(S.council.next)); els['h-peace-wrap'].title = 'Next Global Council session'; els['h-peace-ico'].src = MP.Icons.url('capital', '#ffd21f', 32); }
    else setT(els['h-peace'], '—');
    // spawn banner
    const pupN = S.puppetId ? S.nations[S.puppetId] : null;
    if (p && p.isAlien && !S.alienLanded && !HUD.mode) {
      const left = S.phase === 'spawn' ? S.alienGrace : Math.max(0, S.alienLeft != null ? S.alienLeft : S.alienGrace);
      HUD.banner(`<b>CHOOSE YOUR LANDFALL</b> · ${S.alienChosen ? 'site set — click again to move it' : 'click any land'} · the fleet lands in ${U.fmtTime(left)} · <b>LAND NOW</b> at the top comes down at once`);
    } else if (S.phase === 'spawn' && p && !HUD.mode) {
      if (S.opts.map === 'preset') HUD.banner(p.spawned ? (pupN ? `<b>YOU LEAD ${U.esc(p.name)}</b> · click another country for your PUPPET-STATE · shift-click re-picks yours · ${Math.ceil(S.spawnLeft)}s` : `<b>YOU LEAD ${U.esc(p.name)}</b> · shift-click another country to switch · ${Math.ceil(S.spawnLeft)}s`) : `<b>TAKE COMMAND</b> · click any country to lead it · ${Math.ceil(S.spawnLeft)}s`);
      else if (pupN && p.spawned) HUD.banner(`<b>PLACE YOUR PUPPET-STATE</b> · click land for ${U.esc(pupN.name)}${pupN.spawned ? ' (click again to move it)' : ''} · shift-click moves your nation · ${Math.ceil(S.spawnLeft)}s`);
      else HUD.banner(`<b>CHOOSE YOUR GROUND</b> · click land to place your nation · ${Math.ceil(S.spawnLeft)}s`);
    }
    else if (S.phase === 'play' && !HUD.mode && els['h-banner'].style.display !== 'none' && els['h-banner-t'].textContent.startsWith('CHOOSE')) HUD.banner(null);
    else if (p && p.isAlien && S.alienLanded && !HUD.mode && els['h-banner'].style.display !== 'none' && els['h-banner-t'].textContent.startsWith('CHOOSE')) HUD.banner(null);
    // land
    const pct = p ? 100 * p.tiles / S.landTotal : 0;
    const bloc = (S.blocSize || 1) > 1 ? S.blocPct || 0 : pct;
    els['h-landbar'].style.width = U.clamp(bloc / S.winPct * 100, 0, 100) + '%';
    setT(els['h-landpct'], (S.blocSize || 1) > 1 ? U.fmtPct(pct) + ' · ⛓' + U.fmtPct(bloc) : U.fmtPct(pct));
    els['h-landpct'].title = (S.blocSize || 1) > 1 ? `You hold ${U.fmtPct(pct)}; your alliance (your allies, and their allies) holds ${U.fmtPct(bloc)}. An alliance must take the whole world; any other bloc reaching ${S.winPct}% ends the match, and when time runs out the largest alliance wins.` : `First to ${S.winPct}% of the world wins.`;
    root.querySelector('.ms.m10').style.left = (10 / S.winPct * 100) + '%';
    root.querySelector('.ms.m25').style.left = (25 / S.winPct * 100) + '%';
    // readout
    const H = MP.Render.hover;
    if (H.t >= 0) {
      const [lon, lat] = World.toLonLat(H.x + 0.5, H.y + 0.5);
      setT(els['h-coord'], `${Math.abs(lat).toFixed(2)}°${lat >= 0 ? 'N' : 'S'} ${Math.abs(lon).toFixed(2)}°${lon >= 0 ? 'E' : 'W'}`);
      if (World.land[H.t]) {
        setT(els['h-terrain'], World.terrainName(H.t));
        const dif = World.difficulty(H.t);
        setH(els['h-pips'], [0, 1, 2].map((i) => `<i class="${i < dif ? 'on' : ''}"></i>`).join(''));
      } else { setT(els['h-terrain'], World.ocean[H.t] ? 'SEA' : 'LAKE'); setH(els['h-pips'], ''); }
      const o = S.owner[H.t];
      if (o) {
        const n = S.nations[o];
        const soft = G.isSoft(H.t) || MP.Weapons.inFallout(H.x, H.y);
        const atWar = p && n.wars.has(p.id);
        const allies = Array.from(n.allies).map((a) => S.nations[a]).filter((x) => x && x.alive).slice(0, 6);
        setH(els['h-ro-nation'], `${MP.Flags.img(n.flag, 'flag sm')} <b style="color:${U.rgb(U.mix(n.color, [255, 255, 255], 0.35))}">${U.esc(n.name)}</b>` +
          (atWar ? ' <span class="red">⊕</span>' : '') + ` <span class="dim">≈${U.fmtK(n.troops)}</span> <span class="dim">▣ ${U.fmtK(n.tiles)}</span> ` +
          (soft ? '<span class="soft">SOFT ×1</span>' : `<span class="dug">DUG IN ×${C.DUG_IN_MULT}</span>`) +
          (n.capRuin ? ' <span class="red">CAPITAL IN RUINS</span>' : '') + (n.morale != null && n.morale < 0.95 ? ` <span class="amber">MORALE ${Math.round(n.morale * 100)}%</span>` : '') +
          (allies.length ? `<div class="ro-allies">${allies.map((a) => MP.Flags.img(a.flag, 'flag xs')).join('')}</div>` : ''));
      } else setH(els['h-ro-nation'], World.land[H.t] ? '<span class="dim">UNCLAIMED LAND</span>' : '');
    }
    // leaderboard
    const al = G.alive().sort((a, b) => b.tiles - a.tiles);
    let rows = '';
    const top = al.slice(0, 8);
    const pRank = p ? al.indexOf(p) : -1;
    const row = (n, i) => `<div class="lbr ${n === p ? 'me' : ''} ${n.partner ? 'partner' : ''}"><span>${n === p ? '›' : ''} ${i + 1}</span><span class="nm">${MP.Flags.img(n.flag, 'flag xs')} ${U.esc(n.name)}${n.puppet ? ' <i>PUPPET</i>' : n.isPlayer || n.partner ? ' <i>L' + (MP.Menu ? MP.Menu.level() : 1) + '</i>' : ''}</span><span>${U.fmtPct(100 * n.tiles / S.landTotal)}</span><span>${U.fmtK(n.troops)}</span></div>`;
    top.forEach((n, i) => { rows += row(n, i); });
    if (pRank >= 8) rows += row(p, pRank);
    setH(els['h-lb-rows'], rows);
    // attacks
    if (p) {
      const mine = S.attacks.filter((a) => a.from === p.id && !a.done);
      let attHtml = mine.map((a) => {
        const tn = a.to ? S.nations[a.to] : null;
        const odds = a.to && a.ratio ? `<i class="odds ${a.out ? 'up' : 'dn'}" title="${a.out ? 'You outnumber this front (troop-loss buffs counted): your attack costs less' : 'They outnumber you once troop-loss buffs are counted: your attack costs more'}">${a.out ? '▲' : '▼'}${a.ratio.toFixed(1)}</i>` : '';
        return `<div class="atr"><span class="nm">${tn ? MP.Flags.img(tn.flag, 'flag xs') + ' ' + U.esc(tn.name) : '<img class="ico" src="' + MP.Icons.url('flag', '#8d8670', 32) + '"> UNCLAIMED LAND'}</span><span class="tr">${U.fmtK(a.troops)} ${odds}</span><button class="btn sm" data-recall="${a.id}">RECALL</button></div>`;
      }).join('') + S.ships.filter((s) => s.owner === p.id && s.kind === 'transport').map((s) => `<div class="atr"><span class="nm">⛴ TRANSPORT → ${s.target ? U.esc(S.nations[s.target].name) : 'COAST'}</span><span class="tr">${U.fmtK(s.troops)}</span><span></span></div>`).join('');
      const incoming = S.attacks.filter((a) => a.to === p.id && !a.done);
      attHtml += incoming.map((a) => {
        const an = S.nations[a.from];
        const odds = a.ratio ? `<i class="odds ${a.out ? 'dn' : 'up'}" title="${a.out ? 'They outnumber you on this front (troop-loss buffs counted)' : 'You outnumber them on this front once troop-loss buffs are counted — they pay more'}">${a.out ? '▼' : '▲'}${(1 / a.ratio).toFixed(1)}</i>` : '';
        return `<div class="atr in"><span class="nm">▼ ${MP.Flags.img(an.flag, 'flag xs')} ${U.esc(an.name)}</span><span class="tr">${U.fmtK(a.troops)}${a.def > 0 ? ' <i class="def">⛨' + U.fmtK(a.def) + '</i>' : ''} ${odds}</span><button class="btn sm defend" data-defend="${a.id}" title="Commit ${Math.round(HUD.ratio * 100)}% of your troops to hold this front">DEFEND</button></div>`;
      }).join('');
      setH(els['h-att-rows'], attHtml);
      setT(els['h-att-count'], mine.length + ' OUT' + (incoming.length ? ' · ' + incoming.length + ' IN' : ''));
      els['h-att-rows'].onclick = (e) => {
        const b = e.target.closest('[data-recall]');
        if (b) { const at = S.attacks.find((a) => a.id === Number(b.dataset.recall)); if (at) { MP.War.recall(at); MP.Game.notify('attack.recalled', {}); } return; }
        const d = e.target.closest('[data-defend]');
        if (d) {
          const at = S.attacks.find((a) => a.id === Number(d.dataset.defend));
          if (at) { const amt = MP.War.commitDefense(at, p.troops * HUD.ratio); if (amt) { MP.SFX.play('attack'); HUD.toast(`${U.fmtK(amt)} troops hold the line against ${S.nations[at.from].name}`, 'good'); } else { MP.SFX.play('error'); HUD.toast('Not enough troops to commit', 'bad'); } }
        }
      };
      document.getElementById('h-attacks').style.display = mine.length || incoming.length || S.ships.some((s) => s.owner === p.id && s.kind === 'transport') ? '' : 'none';
      // allied target chip
      const tgt = p.targetId && S.nations[p.targetId];
      const chip = document.getElementById('h-target');
      if (tgt && tgt.alive) { chip.style.display = ''; setH(chip, `<span class="t">⌖ ALLIED TARGET</span> ${MP.Flags.img(tgt.flag, 'flag xs')} <b>${U.esc(tgt.name)}</b> <button class="btn sm" data-untarget>✕</button>`); chip.onclick = (e) => { if (e.target.closest('[data-untarget]')) MP.Diplo.setTarget(p, tgt); }; }
      else { chip.style.display = 'none'; if (p.targetId && (!tgt || !tgt.alive)) p.targetId = 0; }
    } else document.getElementById('h-attacks').style.display = 'none';
    // council effects
    const ef = S.council.effects;
    const efEl = els['h-effects'];
    if (ef.length) { efEl.style.display = ''; setH(efEl, '<div class="ph"><span class="t">COUNCIL MANDATES</span></div>' + ef.map((e) => `<div class="efr"><span>${U.esc(e.name)}${e.target ? ' · ' + U.esc(S.nations[e.target].name) : ''}</span><span>${U.fmtTime(e.until - S.t)}</span></div>`).join('')); }
    else efEl.style.display = 'none';
    if (!p) return;
    // stats
    setT(els['h-troops'], U.fmtK(p.troops));
    setT(els['h-cap'], U.fmtK(p.cap));
    setT(els['h-grow'], (p.growth >= 0 ? '+' : '') + U.fmtK(p.growth) + '/s');
    els['h-grow'].className = p.growth >= 0 ? 'pos' : 'neg';
    els['h-troopbar'].style.width = U.clamp(100 * p.troops / p.cap, 0, 100) + '%';
    setT(els['h-send'], U.fmtK(p.troops * HUD.ratio));
    setT(els['h-credits'], U.fmtK(p.credits));
    setT(els['h-income'], '+' + U.fmtK(p.incomeAvg) + '/s');
    setT(els['h-tiles'], U.fmtInt(p.tiles));
    setT(els['h-uranium'], U.fmtInt(p.uranium));
    const uCap = C.URANIUM_CAP_NO_DEPOSIT * G.mod(p, 'uCap');
    els['h-uranium'].classList.toggle('capped', !!p.uCapped && p.uranium >= uCap - 0.5);
    els['h-ubar'].style.width = (p.uCapped ? U.clamp(100 * p.uranium / uCap, 0, 100) : 100) + '%';
    els['h-ubar'].parentElement.title = p.uCapped ? `No enrichment plant: uranium capped at ${Math.round(uCap)}` : `+${(p.uRate || 0).toFixed(1)} U/s`;
    HUD.syncSlots();
    HUD.renderFront();
    // capital in ruins: rebuild before the deadline or the government surrenders
    const mor = p.morale == null ? 1 : p.morale;
    els['h-morale-wrap'].style.display = mor < 0.995 ? '' : 'none';
    setT(els['h-morale'], 'MORALE ' + Math.round(mor * 100) + '%' + (p.capRuin ? ' · FALLING' : ' · RECOVERING'));
    els['h-morale-wrap'].className = 'morale-chip' + (mor < 0.5 ? ' low' : '');
    const ca = els['h-capalert'];
    if (p.capRuin) {
      const r = p.capRuin, left = Math.max(0, r.deadline - S.t), cost = MP.Game.rebuildCost(p);
      ca.style.display = '';
      setH(ca, r.rebuildUntil
        ? `<b>⚠ CAPITAL REBUILDING</b> · ready in ${Math.ceil(r.rebuildUntil - S.t)}s · deadline ${U.fmtTime(left)}`
        : `<b>⚠ CAPITAL IN RUINS</b> · the government surrenders in <b class="t">${U.fmtTime(left)}</b> unless it is rebuilt (${C.CAPITAL_STRIKE.rebuildTime}s) <button class="btn sm ${p.credits >= cost ? 'primary' : ''}" data-rebuild>REBUILD · ${U.fmtK(cost)}</button>`);
      ca.onclick = (e) => { if (!e.target.closest('[data-rebuild]')) return; const res = MP.Game.rebuildCapital(p); if (!res.ok) { MP.SFX.play('error'); HUD.toast(res.reason, 'bad'); } else HUD.toast('Rebuilding the capital', 'good'); };
    } else if (ca.style.display !== 'none') { ca.style.display = 'none'; setH(ca, ''); }
    HUD.renderResist(); HUD.renderSpace();
    // first war of the match: show how divisions work
    if (!S._divTip && S.phase === 'play' && p.divs && p.divs.length && S.attacks.some((a) => !a.done && a.to && (a.from === p.id || a.to === p.id))) {
      S._divTip = true;
      HUD.toast('DIVISIONS: hover the front and press R (armour) or F (infantry) to reinforce that spot. Press again on the same spot to stack. T sends the whole army.', 'info');
      MP.Game.wire('VESPER', 'FRONT ACTIVE — R SENDS ARMOUR, F SENDS INFANTRY TO THE CURSOR. PRESS AGAIN TO STACK.', 'good');
    }
  };

  // ---------------- end screen ----------------
  // who decided the match: the winning alliance (by land, or by lunar sectors once Earth is gone) or the largest nation
  HUD.endWho = function (kind, winner) {
    const S = G.S, B = S.endBloc;
    const names = (ids) => {
      const ns = ids.map((id) => S.nations[id]).filter(Boolean).sort((a, b) => b.tiles - a.tiles);
      const shown = ns.slice(0, 6).map((n) => MP.Flags.img(n.flag, 'flag xs') + ' ' + U.esc(n.name)).join(' + ');
      return ns.length > 6 ? `${shown} + ${ns.length - 6} more` : shown;
    };
    if (kind === 'winter') return '';
    if (B && B.moon) return `<p class="dim">The Moon belongs to: ${names(B.ids)}${B.sectors != null ? ` — ${B.sectors} sectors${B.mine != null && kind === 'lunar_loss' ? ` · yours: ${B.mine}` : ''}` : ''}</p>`;
    if (B && (kind === 'timeout_win' || kind === 'timeout_loss' || kind === 'council' || (kind === 'observed' && B.ids))) {
      return `<p class="dim">${B.ids.length > 1 ? 'Largest alliance' : 'Largest nation'}: ${names(B.ids)} — ${U.fmtPct(B.pct)}${kind === 'timeout_loss' || (kind === 'council' && !S.won) ? ` · your bloc: ${U.fmtPct(B.mine)}` : ''}</p>`;
    }
    if (!winner) return '';
    const bloc = MP.Game.blocs().get(winner.id);
    const label = kind === 'observed' ? 'Winner' : 'Largest nation';
    return bloc && bloc.size > 1 ? `<p class="dim">${label}: ${names([winner.id])} · alliance: ${names(Array.from(bloc).filter((id) => id !== winner.id))}</p>` : `<p class="dim">${label}: ${names([winner.id])}</p>`;
  };
  HUD.showEnd = function (kind, win, result) {
    const S = G.S, p = G.player();
    const E = MP.Game.ENDINGS[kind];
    const al = G.alive().sort((a, b) => b.tiles - a.tiles);
    const st = S.stats;
    const winner = S.nations[S.winner];
    const html = `<div class="end ${win ? 'win' : 'lose'} ${kind}">
      <div class="end-top"><canvas class="end-portrait" width="160" height="160"></canvas>
        <div><span class="tag">${kind === 'observed' ? 'OBSERVER REPORT' : win ? 'MISSION COMPLETE' : kind === 'winter' ? 'NO WINNERS' : 'MISSION FAILED'}${kind === 'observed' ? '' : ' · ENDING ' + (Object.keys(MP.Game.ENDINGS).indexOf(kind) + 1)}</span>
        <h1>${E.title}</h1><p>${E.desc}</p>${S.endNote ? `<p>${U.esc(S.endNote)}</p>` : ''}${HUD.endWho(kind, winner)}</div></div>
      <div class="end-grid">
        <div><span>Peak land</span><b>${U.fmtPct(st.peakPct)}</b></div><div><span>Final rank</span><b>${p && p.alive ? '#' + (al.indexOf(p) + 1) : '—'}</b></div>
        <div><span>Capitals taken</span><b>${st.capitals}</b></div><div><span>Nations ended</span><b>${st.eliminated}</b></div>
        <div><span>Strikes launched</span><b>${st.launched}</b></div><div><span>Intercepts</span><b>${st.intercepted}</b></div>
        <div><span>Ships sunk</span><b>${st.sunk}</b></div><div><span>Prizes seized</span><b>${st.prizes}</b></div>
        <div><span>Alliances</span><b>${st.alliances}</b></div><div><span>Clock at end</span><b>${U.fmtTime(S.clock)}</b></div>
      </div>
      ${result ? `<div class="end-xp"><span>+${result.xp} XP · +${result.scrap} SCRAP</span><div class="bar"><i style="width:${result.levelPct}%"></i></div><span>LEVEL ${result.level}${result.winLevel ? ' · VICTORY LEVEL-UP' : result.leveled ? ' · LEVEL UP' : ''}</span>${result.newEnding ? '<div class="newend">NEW ENDING DISCOVERED</div>' : ''}${result.commends.length ? '<div class="newend">COMMENDATION: ' + result.commends.map(U.esc).join(', ') + '</div>' : ''}</div>` : ''}
      <div class="row-btns"><button class="btn primary" data-menu>MAIN MENU</button>${kind === 'eliminated' || kind === 'surrender' ? '<button class="btn" data-watch>KEEP WATCHING</button>' : ''}<button class="btn" data-again>PLAY AGAIN</button></div></div>`;
    const m = HUD.modal(html, (box, close) => {
      const cv = box.querySelector('.end-portrait');
      if (cv && MP.Advisor && MP.Advisor.drawPortrait) {
        const ctx = cv.getContext('2d');
        let t = 0; const iv = setInterval(() => { if (!cv.isConnected) { clearInterval(iv); return; } t++; ctx.clearRect(0, 0, 160, 160); try { MP.Advisor.drawPortrait(ctx, 0, 0, 160, { talking: t < 40 && t % 4 < 2, alert: !win }); } catch (e) { clearInterval(iv); } }, 100);
      }
      box.querySelector('[data-menu]').onclick = () => { close(); MP.Game.quitToMenu(); };
      box.querySelector('[data-again]').onclick = () => { close(); MP.Game.quitToMenu(); MP.Menu.startMatch(MP.Menu.lastOpts); };
      const w = box.querySelector('[data-watch]');
      if (w) w.onclick = () => { close(); G.S.phase = 'play'; G.S.opts.mode = 'watch'; document.body.classList.add('watch'); MP.Game.running = true; };
    }, { noClose: true });
    return m;
  };
})();
