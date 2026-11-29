/* MIDNIGHT PROTOCOL — the Resistance (Partisan War's second life). When a Partisan War nation falls, the player keeps
   playing: partisan groups slip through the occupier's land, steal convoys for credits, spend credits on sabotage,
   and earn morale. When the occupier's estimated hold on the war drops to 45% or lower, the nation rises again on
   its old homeland. */
(function () {
  'use strict';
  const MP = window.MP, U = MP.U, C = MP.CONFIG, World = MP.World, G = MP.G;
  const R = (MP.Resist = {});
  const BASE_GROUPS = 5, GROUP_COST = 6000, SPEED = 3.5;
  const SAB = { silo: [8000, 6], station: [8000, 6], enrich: [5000, 4], drone: [5000, 4], sam: [4000, 3], abm: [4000, 3], laser: [4000, 3], aegis: [4000, 3],
    mg: [3000, 3], fort: [3000, 3], factory: [3500, 3], radar: [3000, 2], city: [3000, 2], port: [3000, 2], hub: [3000, 2], pad: [3000, 2] };
  R.sabotageCost = (type) => (SAB[type] || [3000, 2])[0];
  R.active = () => !!(G.S && G.S.resist);
  R.occupier = () => (R.active() ? G.S.nations[G.S.resist.occ] : null);

  function addGroup(t) {
    const r = G.S.resist, W = World.W;
    const g = { id: r.nextId++, x: t % W + 0.5, y: ((t / W) | 0) + 0.5, alive: true, lastAct: -99 };
    g.tx = g.x; g.ty = g.y;
    r.groups.push(g);
    return g;
  }
  function homelandTiles(pid, occId, stride) {
    const S = G.S, out = [];
    for (let t = 0; t < World.N; t += stride) if (S.home[t] === pid && (!occId || S.owner[t] === occId)) out.push(t);
    return out;
  }
  R.start = function (p, occ) {
    const S = G.S;
    let pts = homelandTiles(p.id, occ.id, 5);
    if (!pts.length) for (let t = 0; t < World.N; t += 9) if (S.owner[t] === occ.id) pts.push(t);
    if (!pts.length) return false;
    S.resist = { occ: occ.id, groups: [], credits: 8000, morale: 0, bought: 0, nextId: 1, hold: 1, lowFor: 0, started: S.t,
      oldCap: p.capital >= 0 ? p.capital : p.capX + p.capY * World.W };
    for (let i = 0; i < BASE_GROUPS; i++) addGroup(pts[S.rng.int(pts.length)]);
    p.resisting = true;
    MP.Game.wire('FLASH', `${p.name} HAS FALLEN — THE RESISTANCE GOES UNDERGROUND`, 'bad');
    MP.Game.notify('resist.start', { text: `We have fallen to ${occ.name}, but not surrendered. Five partisan groups are in the field: steal their convoys, sabotage their silos and forts. When ${occ.name} starts losing its war, we rise again.`, priority: 3 });
    MP.SFX.play('siren');
    return true;
  };
  R.groupCost = () => Math.round(GROUP_COST * (1 + 0.5 * G.S.resist.bought));
  R.buyGroup = function () {
    const S = G.S, r = S.resist;
    if (!r) return { ok: false, reason: 'No resistance' };
    const c = R.groupCost();
    if (r.credits < c) return { ok: false, reason: `A new partisan group costs ${U.fmtK(c)} credits` };
    const alive = r.groups.filter((g) => g.alive);
    let t;
    if (alive.length) { const g = alive[S.rng.int(alive.length)]; t = Math.floor(g.x) + Math.floor(g.y) * World.W; }
    else { const pts = homelandTiles(G.player().id, r.occ, 7); if (!pts.length) return { ok: false, reason: 'Nowhere left to recruit' }; t = pts[S.rng.int(pts.length)]; }
    r.credits -= c; r.bought++;
    addGroup(t);
    return { ok: true, cost: c };
  };
  R.move = function (g, x, y) {
    const t = Math.floor(x) + Math.floor(y) * World.W;
    if (!g || !g.alive) return { ok: false, reason: 'No partisan group selected' };
    if (t < 0 || t >= World.N || !World.land[t]) return { ok: false, reason: 'Partisans move over land' };
    g.tx = x; g.ty = y;
    return { ok: true };
  };
  // the occupier's (or its new masters') structure nearest the group, within reach
  R.targetNear = function (g) {
    const S = G.S, r = S.resist;
    let best = null, bd = 16;
    for (const s of S.structs) {
      if (s.owner !== r.occ) continue;
      const d = U.dist2(s.x + 0.5, s.y + 0.5, g.x, g.y);
      if (d < bd) { bd = d; best = s; }
    }
    return best;
  };
  R.sabotage = function (g) {
    const S = G.S, r = S.resist;
    if (!g || !g.alive) return { ok: false, reason: 'No partisan group selected' };
    const s = R.targetNear(g);
    if (!s) return { ok: false, reason: 'Move the group next to one of their buildings' };
    const [cost, pts] = SAB[s.type] || [3000, 2];
    if (r.credits < cost) return { ok: false, reason: `Sabotaging a ${C.BUILD[s.type].name} costs ${U.fmtK(cost)} credits` };
    r.credits -= cost; r.morale += pts;
    s.disabledUntil = Math.max(s.disabledUntil || 0, S.t + (s.type === 'silo' ? 90 : 60));
    if (s.type === 'silo') { s.ready = 0; s.siloT = Math.max(s.siloT || 0, C.SILO_RELOAD); }
    if (s.level > 1 && (s.type === 'silo' || s.type === 'station' || s.type === 'enrich')) G.downgradeStruct(s, 1);
    g.lastAct = S.t;
    MP.FX && MP.FX.burst(s.x + 0.5, s.y + 0.5, [255, 160, 60], 6);
    MP.SFX.play('explodeSmall', s.x, s.y, 0.7);
    MP.Game.wire('IMINT', `PARTISANS SABOTAGE A ${C.BUILD[s.type].name.toUpperCase()} (+${pts} MORALE)`, 'good');
    return { ok: true, type: s.type, morale: pts };
  };

  // ---------------- strength and the occupier's hold on its war ----------------
  // troops, divisions, nuclear arsenal, strategic placements, doctrine and morale, as one number
  R.strength = function (n) {
    if (!n || !n.alive) return 0;
    let s = n.troops;
    for (const at of G.S.attacks) if (!at.done) { if (at.from === n.id) s += at.troops * 0.8; else if (at.to === n.id) s += at.def; } // troops out on offensives, and committed defenders, still count
    if (n.divs) for (const d of n.divs) s += MP.Div.power(d) * 0.5;
    let nukes = 0; for (const w of ['Tactical', 'Hypersonic', 'ICBM', 'MIRV', 'Orbital']) if (n.research[w]) nukes++;
    for (const si of n.st.silo) if (G.isActive(si)) s += 6000 + si.ready * 12000 * Math.min(1, nukes);
    if (n.space) s += n.space.orbitals.length * 20000 + n.space.sats * 3000;
    for (const f of n.st.fort) s += 2500 * f.level;
    for (const m of n.st.mg) s += 1500 * m.level;
    for (const d of n.st.drone) s += 4000 * d.level;
    s *= G.mod(n, 'defendCost') * (n.morale == null ? 1 : 0.5 + 0.5 * n.morale);
    return s;
  };
  R.evaluate = function () {
    const S = G.S, r = S.resist, occ = S.nations[r.occ];
    if (!occ || !occ.alive) return 0;
    let enemy = 0;
    const seen = new Set();
    // each enemy counts by how much of its army is actually committed against the occupier
    const commit = new Map();
    for (const at of S.attacks) {
      if (at.done || !at.to) continue;
      if (at.to === occ.id) commit.set(at.from, (commit.get(at.from) || 0) + at.troops);
      else if (at.from === occ.id) commit.set(at.to, (commit.get(at.to) || 0) + at.troops * 0.4);
    }
    for (const [e, tr] of commit) {
      const en = S.nations[e];
      if (!en || !en.alive || seen.has(e)) continue;
      seen.add(e);
      const w = U.clamp(tr / Math.max(1, 0.4 * (en.troops + tr)), 0.15, 1);
      enemy += R.strength(en) * w;
    }
    const occStr = R.strength(occ) * (1 - Math.min(0.4, r.morale * 0.01)); // our sabotage wears on their grip
    if (enemy <= 0) return 1;
    return occStr / (occStr + enemy);
  };

  // ---------------- per tick ----------------
  let acc = 0, evalAcc = 0;
  R.tick = function (dt) {
    const S = G.S, r = S.resist;
    if (!r) return;
    const W = World.W;
    for (const g of r.groups) {
      if (!g.alive) continue;
      const dx = g.tx - g.x, dy = g.ty - g.y, L = Math.hypot(dx, dy);
      g.moving = L > 0.3;
      if (g.moving) { const sp = Math.min(L, SPEED * dt); g.x += dx / L * sp; g.y += dy / L * sp; }
    }
    acc += dt; evalAcc += dt;
    if (acc < 1) return;
    acc = 0;
    let occ = S.nations[r.occ];
    // the occupier fell to someone else: resist whoever now holds most of our homeland
    if (!occ || !occ.alive) {
      const cnt = new Map();
      for (let t = 0; t < World.N; t += 5) if (S.home[t] === G.player().id && S.owner[t]) cnt.set(S.owner[t], (cnt.get(S.owner[t]) || 0) + 1);
      let best = 0, bc = 0; for (const [o, c] of cnt) if (c > bc && S.nations[o].alive) { bc = c; best = o; }
      if (!best) { R.rise(); return; }
      r.occ = best; occ = S.nations[best];
      MP.Game.wire('IMINT', `${occ.name} NOW HOLDS OUR HOMELAND — THE RESISTANCE TURNS ON THEM`, 'bad');
    }
    // detection: small occupiers notice partisans far more easily than big ones
    const sizeF = U.clamp(Math.sqrt(6000 / Math.max(1, occ.tiles)), 0.35, 3);
    for (const g of r.groups) {
      if (!g.alive) continue;
      // convoys within reach are robbed
      for (let i = S.convoys.length - 1; i >= 0; i--) {
        const cv = S.convoys[i];
        if (cv.owner !== occ.id || cv.x == null || U.dist2(cv.x, cv.y, g.x, g.y) > 9) continue;
        const loot = Math.round(700 + 400 * S.rng());
        r.credits += loot; r.morale += 1; g.lastAct = S.t;
        S.convoys.splice(i, 1);
        MP.FX && MP.FX.floatText(g.x, g.y, '+' + loot, [255, 210, 31]);
        MP.SFX.play('coin');
      }
      let p = 0.0035 * sizeF * (g.moving ? 1.6 : 1) * (S.t - g.lastAct < 20 ? 3 : 1);
      if (occ.divs && occ.divs.some((d) => d.mode !== 'garrison' && U.dist2(d.x, d.y, g.x, g.y) < 144)) p *= 2;
      if (MP.Emp && occ.st.mg.length && MP.Emp.mgAt(occ.id, g.x, g.y)) p *= 2;
      if (S.rng() < p) {
        g.alive = false;
        MP.FX && MP.FX.burst(g.x, g.y, [255, 68, 51], 5);
        MP.Game.wire('IMINT', 'A PARTISAN GROUP WAS FOUND AND DESTROYED', 'bad');
      }
    }
    // the end of the road: no groups and no money for new ones
    if (!r.groups.some((g) => g.alive) && r.credits < R.groupCost()) { S.endNote = 'The last partisan cell was rooted out, and there was no money left to raise another.'; MP.Game.endMatch('eliminated'); return; }
    if (evalAcc >= 3) {
      evalAcc = 0;
      r.hold = R.evaluate();
      if (r.hold <= 0.45) r.lowFor += 3; else r.lowFor = 0;
      if (r.lowFor >= 3) R.rise();
    }
  };

  // ---------------- rising: a second life on the old homeland ----------------
  R.rise = function () {
    const S = G.S, r = S.resist, p = G.player();
    if (!r || !p) return;
    const occ = S.nations[r.occ];
    const tiles = [];
    for (let t = 0; t < World.N; t++) if (S.home[t] === p.id && (S.owner[t] === r.occ || !S.owner[t]) && World.land[t]) tiles.push(t);
    if (tiles.length < 20) return; // nothing to rise on yet
    p.alive = true; p.spawned = true; p.resisting = false; p.surrendered = false; p.eliminatedBy = 0; p.earthLost = false;
    p.risen = { occ: r.occ, at: S.t };
    for (const t of tiles) G.setOwner(t, p.id, 20);
    let cap = S.owner[r.oldCap] === p.id ? r.oldCap : -1;
    if (cap < 0) { const ox = r.oldCap % World.W, oy = (r.oldCap / World.W) | 0; let bd = 1e18; for (const t of tiles) { const d = U.dist2(t % World.W, (t / World.W) | 0, ox, oy); if (d < bd) { bd = d; cap = t; } } }
    G.setCapital(p, cap);
    p.troops = 4000 + tiles.length * 4 + r.morale * 300;
    p.credits += r.credits; p.morale = 1; p.capRuin = null; p.divs = []; p.divPlan = null;
    if (occ && occ.alive) { p.wars.add(occ.id); occ.wars.add(p.id); }
    S.resist = null;
    MP.Game.wire('FLASH', `THE RESISTANCE RISES — ${p.name} RETURNS`, 'good');
    MP.Game.notify('resist.rise', { text: `${occ ? occ.name : 'The occupier'} has lost its grip. We rise again — ${U.fmtInt(tiles.length)} tiles of our homeland are ours. Nations at war with them are far more willing to deal with us now.`, priority: 3 });
    MP.SFX.play('milestone');
    MP.Render.centerOn(p.capX, p.capY, 3);
  };

  R.serialize = function () { const r = G.S.resist; return r ? JSON.parse(JSON.stringify(r)) : null; };
})();
