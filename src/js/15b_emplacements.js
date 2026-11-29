/* MIDNIGHT PROTOCOL — emplacements: MG placements (aimed cones of fire) and drone hubs (drone support for
   divisions, swarms that fly to the front and burst over enemy positions). */
(function () {
  'use strict';
  const MP = window.MP, U = MP.U, C = MP.CONFIG, World = MP.World, G = MP.G;
  const Emp = (MP.Emp = {});
  const M = C.MG, DR = C.DRONE;

  const atWar = (a, b) => { const S = G.S, na = S.nations[a]; return !!(na && b && a !== b && na.wars.has(b) && !G.isAllied(a, b)); };
  Emp.atWar = atWar;

  // ---------------- MG placements ----------------
  Emp.mgRange = (s) => M.range * Math.pow(M.grow, Math.min(3, s.level) - 1);
  Emp.mgHalf = (s) => Math.min(1.3, M.half * Math.pow(M.grow, Math.min(3, s.level) - 1) * G.mod(G.S.nations[s.owner], 'mgArc'));
  Emp.inCone = function (s, x, y) {
    const dx = x - (s.x + 0.5), dy = y - (s.y + 0.5), R = Emp.mgRange(s);
    const d2 = dx * dx + dy * dy;
    if (d2 > R * R) return false;
    if (d2 < 1) return true;
    let da = Math.atan2(dy, dx) - (s.aim || 0);
    while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
    return Math.abs(da) <= Emp.mgHalf(s);
  };
  // the strongest of defender's MG cones covering (x, y): enemies there are slowed, bleed, and their gains stay fresh
  Emp.mgAt = function (defId, x, y) {
    const S = G.S, d = S.nations[defId];
    if (!d || !d.st.mg || !d.st.mg.length) return null;
    let best = null;
    for (const s of d.st.mg) if (G.isActive(s) && (!best || s.level > best.level) && Emp.inCone(s, x, y)) best = s;
    return best;
  };
  Emp.mgEffect = function (s) {
    const o = G.S.nations[s.owner], L = Math.min(3, s.level), pw = G.mod(o, 'mgPower');
    const extra = G.has(o, 'mgLoss') ? G.mod(o, 'mgLoss') : 0; // Belt-Fed Guns
    return { loss: 1 + (M.loss + M.step * (L - 1) + extra) * pw, slow: 1 + (M.slow + M.step * (L - 1)) * pw, fresh: M.freshMul };
  };

  // ---------------- drone hubs ----------------
  Emp.hubZone = (s) => DR.zone + DR.zoneStep * (s.level - 1);
  Emp.hubReach = (s) => DR.reach + DR.reachStep * (s.level - 1);
  Emp.hubTrigger = (s) => DR.trigger + 5 * (s.level - 1);
  Emp.hubAoe = (s) => Math.min(DR.aoeMax, DR.aoe + DR.aoeStep * (s.level - 1)) * G.mod(G.S.nations[s.owner], 'droneAoe');
  Emp.hubSwarms = (s) => Math.min(9, s.level) + (G.has(G.S.nations[s.owner], 'droneExtra') ? 1 : 0);
  // own drone hubs covering (x, y) (support for drone divisions; stackable up to 3)
  Emp.hubsAt = function (n, x, y) {
    if (!n.st.drone || !n.st.drone.length) return 0;
    let c = 0;
    for (const s of n.st.drone) { if (!G.isActive(s)) continue; const r = Emp.hubZone(s); if (U.dist2(s.x, s.y, x, y) <= r * r) c++; }
    return Math.min(3, c);
  };
  // drone impact zones: an enemy attacking through one is slowed and bleeds 25%; our own attack into it finds defenders weakened
  Emp.zoneMul = function (at, x, y) {
    const S = G.S;
    if (!S.droneZones || !S.droneZones.length) return null;
    let cost = 1, slow = 1;
    for (const z of S.droneZones) {
      if (z.until <= S.t || U.dist2(z.x, z.y, x, y) > z.r * z.r) continue;
      if (z.owner === at.from || G.isAllied(z.owner, at.from)) { if (at.to && atWar(z.owner, at.to)) cost = Math.min(cost, 0.8); }
      else if (atWar(z.owner, at.from)) { cost = Math.max(cost, DR.mul); slow = Math.max(slow, DR.mul); }
    }
    return cost !== 1 || slow !== 1 ? { cost, slow } : null;
  };

  // ---------------- per tick ----------------
  let acc = 0;
  Emp.tick = function (dt) {
    const S = G.S;
    S.swarms = S.swarms || []; S.droneZones = S.droneZones || []; S.droneImpacts = S.droneImpacts || [];
    moveSwarms(dt);
    acc += dt;
    if (acc < 1) return;
    acc = 0;
    for (let i = S.droneZones.length - 1; i >= 0; i--) if (S.droneZones[i].until <= S.t) S.droneZones.splice(i, 1);
    for (let i = S.droneImpacts.length - 1; i >= 0; i--) if (S.droneImpacts[i].until <= S.t) S.droneImpacts.splice(i, 1);
    for (const n of S.nations) {
      if (!n || !n.alive || !n.spawned) continue;
      if (n.st.mg && n.st.mg.length) for (const s of n.st.mg) if (G.isActive(s)) tickMG(n, s);
      if (n.st.drone && n.st.drone.length) for (const s of n.st.drone) if (G.isActive(s)) tickHub(n, s);
    }
    interceptSwarms();
  };

  // MGs fire at invading fronts in their cone (marked by combat) and at enemy divisions there; 30 s of continuous
  // fire turns enemy-held ground in the cone fresh
  function tickMG(n, s) {
    const S = G.S;
    let target = null;
    for (const o of n.wars) {
      const e = S.nations[o];
      if (!e || !e.alive || !e.divs) continue;
      for (const d of e.divs) if (d.mode !== 'garrison' && Emp.inCone(s, d.x, d.y)) { target = d; break; }
      if (target) break;
    }
    if (target) {
      const L = Math.min(3, s.level);
      target.size = Math.max(0, target.size - target.size * (0.02 + 0.01 * L) * G.mod(n, 'mgPower'));
      target.vis = S.t + C.DIV.visibleFor;
      s.fireUntil = S.t + 1.2; s.fireAt = [target.x, target.y];
    }
    const firing = s.fireUntil > S.t;
    s.fireT = firing ? (s.fireT || 0) + 1 : 0;
    if (s.fireT >= M.suppress && s.fireT % 5 === 0) {
      const R = Emp.mgRange(s), x0 = Math.max(0, Math.floor(s.x - R)), x1 = Math.min(World.W - 1, Math.ceil(s.x + R));
      const y0 = Math.max(0, Math.floor(s.y - R)), y1 = Math.min(World.H - 1, Math.ceil(s.y + R));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const t = x + y * World.W, o = S.owner[t];
        if (o && atWar(n.id, o) && Emp.inCone(s, x + 0.5, y + 0.5)) G.markSoft(t, 10);
      }
    }
  }

  // a drone hub launches swarms when the enemy front or enemy divisions come within its trigger range
  function tickHub(n, s) {
    const S = G.S;
    if (!s.prio) s.prio = 'front';
    if (!s.mode) s.mode = 'spread';
    const slots = Emp.hubSwarms(s);
    s.cds = s.cds || [];
    while (s.cds.length < slots) s.cds.push(0);
    const ready = [];
    for (let i = 0; i < slots; i++) if (s.cds[i] <= S.t) ready.push(i);
    if (!ready.length) return;
    const trig = Emp.hubTrigger(s), reach = Emp.hubReach(s);
    // threats: fronts of attacks between us and an enemy, and enemy divisions
    const fronts = [], divs = [], blds = [];
    for (const at of S.attacks) {
      if (at.done || !at.to) continue;
      let foe = 0;
      if (at.to === n.id && atWar(n.id, at.from)) foe = at.from;
      else if (at.from === n.id && atWar(n.id, at.to)) foe = at.to;
      if (!foe) continue;
      const f = at.front, step = Math.max(1, Math.floor(f.length / 60));
      for (let i = 0; i < f.length; i += step) { const x = f[i] % World.W, y = (f[i] / World.W) | 0; const d2 = U.dist2(x, y, s.x, s.y); if (d2 <= reach * reach) fronts.push([x + 0.5, y + 0.5, d2]); }
    }
    for (const o of n.wars) {
      const e = S.nations[o];
      if (!e || !e.alive || !atWar(n.id, o)) continue;
      if (e.divs) for (const d of e.divs) { if (d.mode === 'garrison') continue; const d2 = U.dist2(d.x, d.y, s.x, s.y); if (d2 <= reach * reach) divs.push([d.x, d.y, d2, d]); }
      for (const st of S.structs) { if (st.owner !== o || !['fort', 'mg', 'drone', 'sam', 'radar', 'silo', 'abm', 'laser'].includes(st.type)) continue; const d2 = U.dist2(st.x, st.y, s.x, s.y); if (d2 <= reach * reach) blds.push([st.x + 0.5, st.y + 0.5, d2]); }
    }
    const triggered = fronts.some((p) => p[2] <= trig * trig) || divs.some((p) => p[2] <= trig * trig);
    if (!triggered) return;
    let pool = s.prio === 'divisions' ? divs : s.prio === 'buildings' ? blds : fronts;
    if (!pool.length) pool = fronts.length ? fronts : divs.length ? divs : blds;
    if (!pool.length) return;
    pool.sort((a, b) => a[2] - b[2]);
    const aoe = Emp.hubAoe(s);
    const picks = [];
    if (s.mode === 'stack') { for (let i = 0; i < Math.min(DR.stackMax, ready.length); i++) picks.push(pool[0]); }
    else {
      for (const p of pool) {
        if (picks.length >= ready.length) break;
        if (picks.every((q) => U.dist2(q[0], q[1], p[0], p[1]) > aoe * aoe)) picks.push(p);
      }
      // more swarms than distinct targets: the rest stack on the nearest (max 3 on one target)
      for (let i = 0; picks.length < ready.length && i < DR.stackMax - 1; i++) picks.push(pool[0]);
    }
    picks.forEach((p, i) => {
      const slot = ready[i];
      s.cds[slot] = S.t + DR.cd * G.mod(n, 'droneCd');
      S.swarms.push({ id: (S._swarmId = (S._swarmId || 0) + 1), owner: n.id, x: s.x + 0.5, y: s.y + 0.5, tx: p[0], ty: p[1], aoe,
        tdiv: p[3] ? { owner: p[3].owner, id: p[3].id } : null, born: S.t, seed: Math.random() * 100 });
    });
    if (n.isPlayer && picks.length) MP.SFX.play('jet', s.x, s.y);
  }

  function moveSwarms(dt) {
    const S = G.S;
    for (let i = S.swarms.length - 1; i >= 0; i--) {
      const w = S.swarms[i];
      if (w.tdiv) { const d = MP.Div.byId(w.tdiv.owner, w.tdiv.id); if (d) { w.tx = d.x; w.ty = d.y; } }
      const dx = w.tx - w.x, dy = w.ty - w.y, L = Math.hypot(dx, dy), sp = DR.speed * dt;
      if (L <= sp) { S.swarms.splice(i, 1); impact(w); continue; }
      w.x += dx / L * sp; w.y += dy / L * sp;
      if (S.t - w.born > 90) S.swarms.splice(i, 1);
    }
  }

  // MG placements shoot swarms down as they fly through a cone of fire
  function interceptSwarms() {
    const S = G.S;
    for (let i = S.swarms.length - 1; i >= 0; i--) {
      const w = S.swarms[i], owner = S.nations[w.owner];
      for (const n of S.nations) {
        if (!n || !n.alive || !n.st.mg || !n.st.mg.length || !atWar(n.id, w.owner)) continue;
        let shot = false;
        for (const s of n.st.mg) {
          if (!G.isActive(s) || !Emp.inCone(s, w.x, w.y)) continue;
          s.fireUntil = S.t + 1.2; s.fireAt = [w.x, w.y];
          if (S.rng() < M.aaChance * Math.min(3, s.level) * G.mod(n, 'mgAA') * G.mod(owner, 'droneEvade')) { shot = true; break; }
        }
        if (shot) {
          S.swarms.splice(i, 1);
          MP.FX && MP.FX.burst(w.x, w.y, [255, 200, 90], 5);
          const p = G.player();
          if (p && w.owner === p.id) MP.Game.wire('IMINT', 'A DRONE SWARM WAS SHOT DOWN BY ENEMY MACHINE GUNS', 'bad');
          break;
        }
      }
    }
  }

  // the burst: a 2-second string of explosions, then 10 s of degraded enemies in the area
  function impact(w) {
    const S = G.S, owner = S.nations[w.owner];
    S.droneImpacts.push({ x: w.x, y: w.y, r: w.aoe, owner: w.owner, t0: S.t, until: S.t + DR.burst });
    S.droneZones.push({ x: w.x, y: w.y, r: w.aoe, owner: w.owner, until: S.t + DR.debuff });
    const hit = new Set();
    for (const n of S.nations) {
      if (!n || !n.alive || !n.divs || !atWar(w.owner, n.id)) continue;
      for (const d of n.divs) if (d.mode !== 'garrison' && U.dist2(d.x, d.y, w.x, w.y) <= w.aoe * w.aoe) { d.size *= 0.75; d.vis = S.t + C.DIV.visibleFor; hit.add(n.id); }
    }
    const t = Math.floor(w.x) + Math.floor(w.y) * World.W, o = S.owner[t];
    if (o && atWar(w.owner, o)) hit.add(o);
    for (const id of hit) {
      const n = S.nations[id];
      n.morale = Math.max(G.has(n, 'moraleFloor') ? G.mod(n, 'moraleFloor') : 0, (n.morale == null ? 1 : n.morale) - 0.03);
    }
    const p = G.player();
    if (p && (w.owner === p.id || hit.has(p.id))) MP.SFX.play('explodeSmall', w.x, w.y, 0.8);
    if (owner && owner.isPlayer && hit.size) MP.Game.wire('IMINT', 'DRONE SWARM STRIKE ON TARGET', 'good');
  }
})();
