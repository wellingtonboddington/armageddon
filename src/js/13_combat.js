/* MIDNIGHT PROTOCOL — land warfare: spawning, attacks, forts, supply, pockets, elimination */
(function () {
  'use strict';
  const MP = window.MP, U = MP.U, C = MP.CONFIG, World = MP.World, G = MP.G;

  const War = (MP.War = {});

  // ---------------- spawning ----------------
  War.spawnAt = function (n, t) {
    const S = G.S, w = World.W;
    const cx = t % w, cy = (t / w) | 0;
    const r = C.SPAWN_RADIUS;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dy * dy > r * r) continue;
      const x = cx + dx, y = cy + dy;
      if (x < 0 || y < 0 || x >= w || y >= World.H) continue;
      const u = x + y * w;
      if (!World.land[u] || S.owner[u]) continue;
      G.setOwner(u, n.id, 0);
    }
    if (S.owner[t] !== n.id) G.setOwner(t, n.id, 0);
    G.setCapital(n, t);
    n.spawned = true;
  };

  War.validSpawn = function (t, minDist) {
    const S = G.S, w = World.W;
    if (t < 0 || !World.land[t] || S.owner[t]) return false;
    const x = t % w, y = (t / w) | 0;
    if (World.terr[t] >> 2 === 2) return false;
    const md2 = (minDist || 18) * (minDist || 18);
    for (const n of S.nations) if (n && n.spawned && U.dist2(n.capX, n.capY, x, y) < md2) return false;
    // need some land around
    let c = 0;
    for (let dy = -6; dy <= 6; dy += 3) for (let dx = -6; dx <= 6; dx += 3) { const u = t + dx + dy * w; if (u >= 0 && u < World.N && World.land[u]) c++; }
    return c >= 18;
  };

  War.randomSpawnTile = function (rng, prefer) {
    const N = World.N;
    for (let k = 0; k < 4000; k++) {
      const t = rng.int(N);
      if (!War.validSpawn(t, k < 2500 ? 22 : 12)) continue;
      if (prefer === 'deposit' && k < 1500) {
        const x = t % World.W, y = (t / World.W) | 0;
        if (!World.deposits.some((d) => !d.owner && U.dist2(d.x, d.y, x, y) < 900)) continue;
      }
      if (prefer === 'coast' && k < 1500) {
        const x = t % World.W, y = (t / World.W) | 0;
        if (World.navCellNear(x, y, 10) < 0) continue;
      }
      return t;
    }
    return -1;
  };

  // ---------------- attacks ----------------
  function neighbors(t) {
    const w = World.W, x = t % w;
    return [x > 0 ? t - 1 : -1, x < w - 1 ? t + 1 : -1, t >= w ? t - w : -1, t < World.N - w ? t + w : -1];
  }
  War.neighbors = neighbors;

  War.bordersWith = function (a, b) { // does nation a touch nation b (or unclaimed when b=0)?
    const S = G.S, owner = S.owner, land = World.land;
    for (const t of S.nations[a].border) {
      for (const u of neighbors(t)) if (u >= 0 && owner[u] === b && (b !== 0 || land[u])) return true;
    }
    return false;
  };

  War.launch = function (from, to, troops, opts) {
    const S = G.S;
    const a = S.nations[from];
    if (!a || !a.alive || troops < 1) return null;
    if (to && !G.canAttack(from, to)) return null;
    troops = Math.min(troops, a.troops);
    if (troops < 50) return null;
    // merge with an existing attack on the same target
    let at = S.attacks.find((x) => !x.done && x.from === from && x.to === to && !x.boat);
    // opposing attack cancels troops first
    const opp = to ? S.attacks.find((x) => !x.done && x.from === to && x.to === from && !x.boat) : null;
    a.troops -= troops;
    if (opp) {
      const m = Math.min(opp.troops, troops);
      opp.troops -= m; troops -= m;
      if (opp.troops < 1) opp.done = true;
      if (troops < 1) return opp;
    }
    const fx = opts && opts.fx != null ? opts.fx : null, fy = opts && opts.fy != null ? opts.fy : null;
    const userFocus = fx != null && !(opts && opts.plan);
    if (at && !(opts && opts.seed != null)) {
      at.troops += troops; at.initial += troops;
      if (userFocus) { at.userFx = fx; at.userFy = fy; at.userT = S.t; }
      if (fx != null) {
        // re-clicking near the same mark concentrates harder; a new mark shifts the weight of the assault
        const near = at.fx != null && U.dist2(at.fx, at.fy, fx, fy) < 900;
        at.fx = fx; at.fy = fy; at.press = Math.min(1, (near ? at.press : at.press * 0.5) + 0.3);
      }
      War.refreshFrontier(at);
      return at;
    }
    at = { id: S.nextAttackId++, from, to, troops, initial: troops, front: [], inFront: new Set(), budget: 0, done: false,
      boat: !!(opts && opts.boat), started: S.t, captured: 0, idle: 0, def: 0, defPeak: 0, defNext: S.t + 1.5 + S.rng() * 2.5,
      fx, fy, press: fx != null ? 0.5 : 0 };
    if (userFocus) { at.userFx = fx; at.userFy = fy; at.userT = S.t; }
    S.attacks.push(at);
    if (opts && opts.seed != null) War.seedFrom(at, opts.seed); else War.refreshFrontier(at);
    if (to) War.declareWar(from, to);
    // notifications
    const d = to ? S.nations[to] : null;
    if (d && d.isPlayer) {
      MP.Game.notify('attack.incoming', { nation: a.name, troops: U.fmtK(troops) });
      MP.SFX.play('invaded');
      MP.Game.wire('IMINT', `${a.name} PROBES YOUR BORDER`, 'imint');
    }
    return at;
  };

  War.declareWar = function (from, to) {
    const S = G.S, a = S.nations[from], d = S.nations[to];
    if (!a || !d) return;
    const fresh = !a.wars.has(to);
    a.wars.add(to); d.wars.add(from);
    G.addRel(to, from, -12);
    if (fresh) {
      // defender embargoes the aggressor "for the attack"
      if (!d.embargo.has(from) && !d.isPlayer) {
        d.embargo.add(from);
        if (a.isPlayer) { MP.Game.wire('CABLE', `${d.name} EMBARGOES YOU · FOR THE ATTACK`, 'embargo'); MP.Game.notify('diplo.embargo_us', { nation: d.name }); }
      }
      // allies of the defender cool on the attacker
      for (const al of d.allies) G.addRel(al, from, -10);
      for (const al of d.allies) { const n = S.nations[al]; if (n && n.isPlayer) MP.Game.notify('diplo.ally_attacked', { nation: d.name }); }
      S.roadsDirty = true;
    }
  };

  War.seedFrom = function (at, t) {
    const S = G.S;
    // capture the landing tile directly
    const own = S.owner[t];
    if (own === at.from) { War.refreshFrontier(at); return; }
    if (own !== at.to) at.to = own;
    G.setOwner(t, at.from, C.DUG_IN_SECONDS);
    for (const u of neighbors(t)) War.pushFront(at, u);
    War.refreshFrontier(at, true);
  };

  War.pushFront = function (at, u) {
    if (u < 0) return;
    const S = G.S;
    if (S.owner[u] !== at.to || !World.land[u] || at.inFront.has(u)) return;
    at.inFront.add(u); at.front.push(u);
  };

  War.refreshFrontier = function (at, keep) {
    const S = G.S, a = S.nations[at.from];
    if (!keep) { at.front.length = 0; at.inFront.clear(); }
    for (const t of a.border) for (const u of neighbors(t)) War.pushFront(at, u);
  };

  // number of fort layers protecting (x,y) for defender defId against attacker atkId (0 = none);
  // fortInfo also returns the strongest cost / slow multipliers (they depend on doctrine and fort level)
  const FI = { n: 0, cm: 1, sm: 1 };
  function fortInfo(defId, x, y, atkId) {
    FI.n = 0; FI.cm = 1; FI.sm = 1;
    if (!defId) return FI;
    const S = G.S, d = S.nations[defId];
    const homeReclaim = atkId && G.has(S.nations[atkId], 'homeland') && S.home[x + y * World.W] === atkId;
    for (const f of d.st.fort) {
      if (!G.isActive(f)) continue;
      if (homeReclaim && f.builtBy === atkId) continue; // Homeland walks straight through forts it built itself
      const r = G.fortRange(d, f.level);
      if (U.dist2(f.x, f.y, x, y) <= r * r) {
        FI.n++;
        const m = G.fortMults(d, f.level);
        if (m[0] > FI.cm) FI.cm = m[0]; if (m[1] > FI.sm) FI.sm = m[1];
        if (FI.n >= 2 && FI.cm >= 15) break;
      }
    }
    if (S.tempForts) for (const tf of S.tempForts) if (tf.owner === defId && tf.until > S.t && U.dist2(tf.x, tf.y, x, y) <= tf.r * tf.r) { FI.n++; if (C.FORT_COST_MULT > FI.cm) FI.cm = C.FORT_COST_MULT; if (C.FORT_SLOW > FI.sm) FI.sm = C.FORT_SLOW; }
    FI.n = Math.min(2, FI.n);
    return FI;
  }
  function fortFactor(defId, x, y, atkId) { return fortInfo(defId, x, y, atkId).n; }
  // a lost Scorched Earth fort: its old owner retakes that ground paying 75% less and moving 3× faster
  function inInverseFort(id, x, y) {
    const S = G.S;
    for (const z of S.inverseForts.values()) if (z.owner === id && U.dist2(z.x, z.y, x, y) <= z.r * z.r && S.owner[z.tile] !== id) return true;
    return false;
  }
  War.inInverseFort = inInverseFort;
  War.fortFactor = fortFactor;

  War.supplyDist = function (n, x, y) {
    let best = n.capital >= 0 ? U.dist2(n.capX, n.capY, x, y) : 1e12;
    for (const c of n.st.city) { if (c.build > 0) continue; const d = U.dist2(c.x, c.y, x, y); if (d < best) best = d; }
    for (const h of n.st.hub) { if (!G.isActive(h)) continue; const d = U.dist2(h.x, h.y, x, y); if (d < best) best = d; }
    return Math.sqrt(best);
  };

  War.tileCost = function (at, t) {
    const S = G.S, a = S.nations[at.from], v = World.terr[t];
    const w = World.W, x = t % w, y = (t / w) | 0;
    let fresh = 1;
    let cost = C.TERRAIN_COST[v & 3] * C.ELEV_COST[v >> 2];
    let slow = 1 / C.ELEV_SPEED[v >> 2];
    if (at.to) {
      const d = S.nations[at.to];
      if (!G.isSoft(t) && !MP.Weapons.inFallout(x, y)) cost *= C.DUG_IN_MULT;
      cost += (d.troops / Math.max(1, d.tiles)) * C.DENSITY_COST;
      cost *= G.mod(d, 'defendCost');
      const fi = fortInfo(at.to, x, y, at.from);
      if (fi.n) { const sp = G.mod(a, 'sappers'); cost *= fi.cm * sp * (fi.n > 1 ? 1.5 : 1); slow *= fi.sm * sp * (fi.n > 1 ? 1.3 : 1); }
      slow *= G.mod(d, 'defendSlow');                                   // Honor-First: invaders advance 5% slower
      // MG placement covering this ground: the invader is slowed, bleeds, and what it takes stays fresh longer
      if (d.st.mg && d.st.mg.length && MP.Emp) {
        const mg = MP.Emp.mgAt(at.to, x + 0.5, y + 0.5);
        if (mg) { const e = MP.Emp.mgEffect(mg); cost *= e.loss; slow *= e.slow; fresh = e.fresh; mg.fireUntil = S.t + 1.2; mg.fireAt = [x + 0.5, y + 0.5]; }
      }
      // Scorched Earth holdouts: encircled pockets, and everything left once the capital has fallen, cost ×5 to crush
      if (G.has(d, 'scorched') && (d.capitalFallen || (S.encircled && S.encircled[t] === d.id))) cost *= 5;
      if (S.encircled && S.encircled[t] === d.id && G.has(d, 'lastStand')) cost *= G.mod(d, 'lastStand'); // Last Stand
      // capital garrison: the ground around a capital is the hardest in the nation
      if (d.capital >= 0 && !d.capRuin) { const gr = (C.CAPITAL_GUARD_R + Math.sqrt(d.tiles) / 15) * G.mod(d, 'capGuard'), gx = x - d.capX, gy = y - d.capY; if (gx * gx + gy * gy <= gr * gr) { cost *= C.CAPITAL_GUARD_COST; slow *= C.CAPITAL_GUARD_SLOW; } }
      // Homeland reclaiming its own soil: 25% cheaper, 3× faster
      if (G.has(a, 'homeland') && S.home[t] === at.from) { cost *= 0.75; slow /= 3; }
      // Scorched Earth: inside one of its lost forts' range it pays 75% less and moves 3× faster;
      // elsewhere, retaking burnt land it once held costs half
      if (G.has(a, 'scorched') && S.inverseForts.size && inInverseFort(at.from, x, y)) { cost *= 0.25; slow /= 3; }
      else if (G.has(a, 'scorched') && S.prevOwner[t] === at.from && G.isSoft(t)) cost *= 0.5;
    }
    // concentrated forces near the clicked mark (or the plan's objectives): cheaper and faster there, thinner elsewhere
    if (at.stance === 'broad') cost *= 0.92;          // BROAD FRONT: even pressure along the whole line
    else if (at.fx != null && at.press > 0) {
      const dd = Math.sqrt(focusD2(at, x, y));
      const near = Math.exp(-dd / 45);
      cost *= 1 - 0.22 * at.press * near + 0.12 * at.press * (1 - near);
      slow *= 1 - 0.35 * at.press * near;
    }
    cost *= G.mod(a, 'attackCost') * G.mod(a, 'lossMul');                 // Nuclear-First: 15% more losses attacking
    // drone impact zones: an enemy attacking through one bleeds and slows; attacking into one finds defenders weakened
    if (MP.Emp && S.droneZones && S.droneZones.length) { const z = MP.Emp.zoneMul(at, x + 0.5, y + 0.5); if (z) { cost *= z.cost; slow *= z.slow; } }
    // who outnumbers whom (troop-loss buffs counted): momentum for the side that does
    if (at.costMul) cost *= at.costMul;
    // morale: a shaken attacker pays more, a shaken defender gives way
    if (a.morale != null && a.morale < 1) cost *= 1 + 0.6 * (1 - a.morale);
    if (at.to) { const d = S.nations[at.to]; if (d.morale != null && d.morale < 1) cost *= 0.6 + 0.4 * d.morale; }
    // supply lines
    const free = C.SUPPLY_FREE * G.mod(a, 'supply');
    const sd = War.supplyDist(a, x, y);
    if (sd > free) cost *= 1 + Math.min(C.SUPPLY_MAX_PENALTY, (sd - free) / C.SUPPLY_SPAN);
    if (MP.Weather.stormAt(x, y)) slow *= 1.6;
    if (a.ai) cost /= MP.CONFIG.DIFFICULTY[a.difficulty].eff;
    // divisions on the spot: local punch, armour speed, stacks, prepared defence — and the gaps between them
    let digIn = 1;
    if (MP.Div && (a.divs && a.divs.length || (at.to && S.nations[at.to].divs && S.nations[at.to].divs.length))) {
      const m = MP.Div.tileMods(at, x, y);
      cost *= m.cost; slow *= m.slow; digIn = m.digIn;
    }
    return { cost, slow, digIn, fresh };
  };

  // ---------------- outnumbering ----------------
  // Troop-loss buffs decide who really outnumbers whom. If B attacks with 11.5k but loses 25% more on A's soil,
  // B fights like 9.2k against A's 10k: A outnumbers. The side that outnumbers gains momentum (Blitzkrieg much more).
  War.forces = function (at) {
    const S = G.S, a = S.nations[at.from], d = at.to ? S.nations[at.to] : null;
    if (!d) { at.costMul = 1; at.dLoss = 1; at.ratio = 0; return; }
    // what the attacker loses more (or less) per tile, from the defender's buffs, its own, and the ground on this front
    let la = G.mod(d, 'defendCost') * G.mod(a, 'attackCost') * G.mod(a, 'lossMul');
    let local = 0, k = 0;
    const f = at.front, step = Math.max(1, Math.floor(f.length / 10));
    for (let i = 0; i < f.length && k < 12; i += step, k++) {
      const x = f[i] % World.W + 0.5, y = ((f[i] / World.W) | 0) + 0.5;
      let m = 1;
      if (MP.Emp && d.st.mg && d.st.mg.length) { const mg = MP.Emp.mgAt(at.to, x, y); if (mg) m *= MP.Emp.mgEffect(mg).loss; }
      if (MP.Emp && S.droneZones && S.droneZones.length) { const z = MP.Emp.zoneMul(at, x, y); if (z) m *= z.cost; }
      local += m;
    }
    if (k) la *= local / k;
    if (la > 1) la = 1 + (la - 1) * G.mod(a, 'feint');           // Feints: the enemy's buffs count for less
    let ld = G.mod(d, 'lossMul');
    const A = Math.max(1, at.troops);
    const share = U.clamp(at.front.length / Math.max(1, d.border.size), 0.05, 1);
    const D = Math.max(1, at.def + d.troops * share);
    // Blitzkrieg loses 25% fewer when it outnumbers — which itself counts toward outnumbering
    const blitzA = G.has(a, 'blitzkrieg'), blitzD = G.has(d, 'blitzkrieg');
    const ea = A / (la * (blitzA ? 0.75 : 1)), ed = D / (ld * (blitzD ? 0.75 : 1));
    const aOut = blitzA ? ea > D / ld : A / la > ed;              // each side gets its bonus only if it wins the count with it
    at.ratio = (A / la) / (D / ld);
    at.out = aOut;
    let cm = aOut ? 0.92 * G.mod(a, 'outnumberBonus') : 1.08;
    if (blitzA) cm = aOut ? 0.75 : 1.5;                          // Blitzkrieg: 25% fewer losses outnumbering, 50% more if not
    at.costMul = cm;
    const dOut = !aOut;
    at.dLoss = (dOut ? 0.92 : 1.08) * ld * (blitzD && dOut && ed > A / la ? 0.75 / 0.92 : 1);
  };

  // squared distance to the nearest point of main effort (a click, or the battle plan's objectives / flanks)
  function focusD2(at, x, y) {
    if (at.foci && at.foci.length) { let m = 1e18; for (const f of at.foci) { const d2 = (x - f[0]) * (x - f[0]) + (y - f[1]) * (y - f[1]); if (d2 < m) m = d2; } return m; }
    return (x - at.fx) * (x - at.fx) + (y - at.fy) * (y - at.fy);
  }
  War.focusD2 = focusD2;

  War.tick = function (dt) {
    const S = G.S, owner = S.owner;
    for (let i = 0; i < S.attacks.length; i++) {
      const at = S.attacks[i];
      if (at.done) continue;
      const a = S.nations[at.from];
      if (!a.alive) { at.done = true; continue; }
      if (at.to && (!S.nations[at.to].alive || !G.canAttack(at.from, at.to))) { War.finish(at, true); continue; }
      if (at.to && S.t >= at.defNext) War.aiDefend(at);
      if (!(at.forceT > S.t)) { at.forceT = S.t + 1; War.forces(at); }
      if (at.press > 0 && !at.foci) at.press = Math.max(0.15, at.press - 0.01 * dt); // a battle plan keeps up the pressure by itself
      let speed = (C.ATTACK_SPEED_BASE + Math.sqrt(Math.max(0, at.troops)) * C.ATTACK_SPEED_SQRT) * G.mod(a, 'attackSpeed');
      if (!at.to) speed *= C.EXPAND_SPEED_MULT;
      at.budget += speed * dt;
      let guard = 0;
      while (at.budget >= 1 && guard++ < 400) {
        if (!at.front.length) {
          at.idle++;
          if (at.idle > 2) { War.finish(at, true); break; }
          War.refreshFrontier(at);
          if (!at.front.length) { War.finish(at, true); break; }
          continue;
        }
        let k = S.rng.int(at.front.length);
        if (at.fx != null && at.press > 0.02 && at.front.length > 2 && at.stance !== 'broad') {
          // tournament pick: more pressure (and Blitzkrieg / Spearhead) = stronger pull toward the mark
          const tries = 1 + Math.round(at.press * 5 * G.mod(a, 'breakthrough'));
          const W0 = World.W;
          let bd = 1e18;
          for (let q = 0; q < tries; q++) {
            const kk = q === 0 ? k : S.rng.int(at.front.length);
            const tt = at.front[kk], tx = tt % W0, ty = (tt / W0) | 0;
            let sc = focusD2(at, tx, ty);
            if (at.to && fortFactor(at.to, tx, ty, at.from)) sc += 3600; // seek the gaps between forts
            if (sc < bd) { bd = sc; k = kk; }
          }
        }
        const t = at.front[k];
        at.front[k] = at.front[at.front.length - 1]; at.front.pop(); at.inFront.delete(t);
        if (owner[t] !== at.to || !World.land[t]) continue;
        // must touch attacker land
        let touch = false;
        for (const u of neighbors(t)) if (u >= 0 && owner[u] === at.from) { touch = true; break; }
        if (!touch) continue;
        const tc = War.tileCost(at, t);
        let defCost = 0;
        if (at.def > 0) { // committed defenders hold the line: each tile costs more and is taken slower
          defCost = Math.min(at.def, at.def / Math.max(25, at.front.length) * 1.4 + 2);
          tc.cost += defCost * 1.2;
          tc.slow *= 1 + Math.min(2, at.def / Math.max(1, at.troops));
        }
        if (at.troops < tc.cost) {
          at.inFront.add(t); at.front.push(t);
          War.finish(at, false);
          break;
        }
        at.troops -= tc.cost;
        at.budget -= tc.slow;
        at.idle = 0;
        if (defCost) at.def = Math.max(0, at.def - defCost * (at.dLoss || 1));
        if (MP.Div) MP.Div.onCapture(at, t % World.W, (t / World.W) | 0, tc.cost);
        if (at.to) {
          const d = S.nations[at.to];
          const loss = Math.min(d.troops, (d.troops / Math.max(1, d.tiles)) * C.DENSITY_LOSS * (at.dLoss || 1));
          d.troops -= loss;
          d.lastHitBy = at.from; d.lastHitAt = S.t;
        }
        G.setOwner(t, at.from, C.DUG_IN_SECONDS * (tc.digIn || 1) * (tc.fresh || 1));
        at.captured++;
        for (const u of neighbors(t)) War.pushFront(at, u);
        if (at.to && S.nations[at.to].tiles <= 0) { G.eliminate(at.to, at.from); War.finish(at, true); break; }
      }
    }
    // cleanup finished attacks
    for (let i = S.attacks.length - 1; i >= 0; i--) if (S.attacks[i].done) S.attacks.splice(i, 1);
  };

  War.finish = function (at, returnTroops) {
    if (at.done) return;
    const S = G.S, a = S.nations[at.from];
    at.done = true;
    if (returnTroops && a && a.alive && at.troops > 0) a.troops += at.troops;
    const d = at.to ? S.nations[at.to] : null;
    if (d && d.alive && at.def > 0) { d.troops += at.def; at.def = 0; } // surviving defenders stand down
    if (d && d.isPlayer && d.alive && at.captured < 40 && S.t - at.started > 3) MP.Game.notify('attack.repelled', { nation: a.name });
    if (a && a.isPlayer && !returnTroops && at.captured < 5) MP.Game.notify('attack.stalled', {});
  };

  // defender commits troops to hold a front (shown as the defender's number on the map)
  War.commitDefense = function (at, amount) {
    const S = G.S, d = S.nations[at.to];
    if (!d || !d.alive || at.done) return 0;
    amount = Math.min(amount, d.troops);
    if (amount < 50) return 0;
    d.troops -= amount; at.def += amount; at.defPeak = Math.max(at.defPeak, at.def);
    return amount;
  };
  War.aiDefend = function (at) {
    const S = G.S, d = S.nations[at.to];
    at.defNext = S.t + 6 + S.rng() * 4;
    if (!d || !d.ai || !d.alive) return;
    const pers = C.PERSONALITIES[d.personality] || C.PERSONALITIES.opportunist;
    if (at.troops < d.troops * 0.06 && at.troops < 3000) return;           // a probe: not worth committing
    if (at.def > at.troops * 0.5) return;                                    // the line already holds
    const want = Math.min(d.troops * (0.22 + pers.defense * 0.2), at.troops * (0.55 + pers.defense * 0.35)) - at.def;
    if (want > 0) War.commitDefense(at, want);
  };

  War.recall = function (at) {
    if (at.done) return;
    War.finish(at, true);
  };

  // ---------------- pockets / supply connectivity (one nation per call) ----------------
  War.pocketCursor = 1;
  War.tickPockets = function () {
    const S = G.S;
    if (S.pockets) for (let i = S.pockets.length - 1; i >= 0; i--) if (S.t - S.pockets[i].seen > (S.pockets[i].breakout ? 80 : S.pockets[i].holdout ? 45 : 16) || !S.nations[S.pockets[i].nation].alive) S.pockets.splice(i, 1);
    if (S.tempForts) for (let i = S.tempForts.length - 1; i >= 0; i--) if (S.tempForts[i].until <= S.t) S.tempForts.splice(i, 1);
    const nn = S.nations.length;
    // only nations that lost ground can have been cut off; skip the rest (a full sweep still happens slowly)
    S._pkSweep = (S._pkSweep || 0) + 1;
    const sweep = S._pkSweep % 8 === 0;
    for (let tries = 0; tries < nn; tries++) {
      War.pocketCursor = War.pocketCursor % (nn - 1) + 1;
      const n = S.nations[War.pocketCursor];
      if (n && n.alive && n.spawned && n.tiles > 0 && (n.lostSince || sweep || n.isPlayer)) { n.lostSince = false; War.analyzePockets(n); return; }
    }
  };

  const visit = { arr: null, gen: 0 };
  War.analyzePockets = function (n) {
    const S = G.S, owner = S.owner, w = World.W, N = World.N;
    if (!visit.arr) visit.arr = new Uint32Array(N);
    const id = n.id;
    const comps = [];
    const stack = [];
    const g = ++visit.gen; // one generation per pass: every tile of this nation visited once
    for (const start of n.border) {
      if (visit.arr[start] === g) continue;
      stack.length = 0; stack.push(start); visit.arr[start] = g;
      let size = 0, hasCap = false, open = false;
      const nb = new Map();
      const tiles = [];
      while (stack.length) {
        const t = stack.pop(); size++; tiles.push(t);
        if (t === n.capital) hasCap = true;
        const x = t % w;
        const ns = [x > 0 ? t - 1 : -1, x < w - 1 ? t + 1 : -1, t - w, t + w];
        for (const u of ns) {
          if (u < 0 || u >= N) continue;
          const o = owner[u];
          if (o === id) { if (visit.arr[u] !== g) { visit.arr[u] = g; stack.push(u); } }
          else if (!World.land[u] || o === 0) open = true;
          else nb.set(o, (nb.get(o) || 0) + 1);
        }
      }
      comps.push({ size, hasCap, open, nb, tiles });
    }
    // re-mark nothing else; compute supply connectivity
    let connected = 0;
    for (const c of comps) if (c.hasCap) connected += c.size;
    n.supplyGrowth = 0.5 + 0.5 * (connected / Math.max(1, n.tiles));
    // annex enclosed pockets (Scorched Earth pockets never give up: they hold out and cost ×5 to crush)
    const holdout = G.has(n, 'scorched');
    if (holdout || G.has(n, 'lastStand')) {
      if (!S.encircled) S.encircled = new Uint8Array(World.N);
      if (n._encl) for (const t of n._encl) if (S.encircled[t] === id) S.encircled[t] = 0;
      n._encl = [];
    }
    for (const c of comps) {
      if (c.hasCap || c.open || c.size > n.tiles * 0.3) continue;
      if (n._encl && !holdout) for (const t of c.tiles) { S.encircled[t] = id; n._encl.push(t); } // Last Stand: the pocket is marked
      if (holdout) {
        for (const t of c.tiles) { S.encircled[t] = id; n._encl.push(t); }
        if (c.size >= 25 || (n.isPlayer && c.size >= 8)) {
          let cx = 0, cy = 0; for (const t of c.tiles) { cx += t % w; cy += (t / w) | 0; } cx /= c.size; cy /= c.size;
          S.pockets = S.pockets || [];
          let pk = S.pockets.find((q) => q.nation === id && U.dist2(q.x, q.y, cx, cy) < 900);
          let by = 0, bc = 0; for (const [o, cnt] of c.nb) if (cnt > bc) { bc = cnt; by = o; }
          if (!pk) { pk = { nation: id, by, x: cx, y: cy, troops: 0, size: c.size, seen: S.t, annexAt: Infinity, holdout: true }; S.pockets.push(pk); if (n.isPlayer) MP.Game.wire('IMINT', 'A POCKET IS CUT OFF — SCORCHED EARTH: IT HOLDS OUT AND COSTS THE ENEMY ×5', 'good'); }
          pk.seen = S.t; pk.x = cx; pk.y = cy; pk.size = c.size; pk.troops = n.troops * c.size / Math.max(1, n.tiles); pk.by = by;
        }
        continue;
      }
      let best = 0, bc = 0;
      for (const [o, cnt] of c.nb) if (cnt > bc && G.canAttack(o, id)) { bc = cnt; best = o; }
      if (!best) continue;
      let cx = 0, cy = 0; for (const t of c.tiles) { cx += t % w; cy += (t / w) | 0; } cx /= c.size; cy /= c.size;
      S.pockets = S.pockets || [];
      const trapped = n.troops * c.size / Math.max(1, n.tiles);
      let pk = S.pockets.find((q) => q.nation === id && U.dist2(q.x, q.y, cx, cy) < 900);
      const notable = c.size >= 25 || (n.isPlayer && c.size >= 8);
      if (!pk && notable) {
        const byN = S.nations[best];
        const delay = 7 * (G.has(byN, 'blitzkrieg') ? 0.75 : 1) * (G.has(byN, 'pincer') ? 0.6 : 1) + (G.has(n, 'lastStand') ? 15 : 0);
        pk = { nation: id, by: best, x: cx, y: cy, troops: trapped, size: c.size, seen: S.t, annexAt: S.t + delay };
        S.pockets.push(pk);
        // Call for the Motherland: encircled troops on home soil dig in like a fort and break out toward the main force
        let homeTiles = 0; for (const t of c.tiles) if (S.home[t] === id) homeTiles++;
        if (G.has(n, 'motherland') && homeTiles > c.size * 0.6) {
          let ownFort = false;
          for (const f of n.st.fort) if (U.dist2(f.x, f.y, cx, cy) < 70 * 70) { ownFort = true; break; }
          S.tempForts = S.tempForts || [];
          S.tempForts.push({ owner: id, x: cx, y: cy, r: Math.max(10, Math.sqrt(c.size) * 1.3) * (ownFort ? 1.4 : 1), until: S.t + 75 });
          pk.breakout = true; pk.annexAt = S.t + 75;
          // the pocket pushes back toward the capital
          let seed = -1, bd = 1e18;
          for (let q = 0; q < c.tiles.length; q += Math.max(1, Math.floor(c.tiles.length / 60))) {
            const t = c.tiles[q]; const d2 = U.dist2(t % w, (t / w) | 0, n.capX, n.capY);
            if (d2 < bd) { bd = d2; seed = t; }
          }
          if (seed >= 0) { const nb = neighbors(seed).find((u) => u >= 0 && owner[u] === best); if (nb != null) War.launch(id, best, Math.max(trapped, 500), { seed: nb, fx: n.capX, fy: n.capY }); }
          if (n.isPlayer) { MP.Game.wire('IMINT', `CALL FOR THE MOTHERLAND — ${U.fmtInt(trapped)} TROOPS BREAK OUT`, 'good'); MP.SFX.play('milestone'); }
          continue;
        }
        if (n.isPlayer) { MP.Game.notify('pocket.cut', {}); MP.Game.wire('IMINT', `${U.fmtInt(trapped)} OF YOUR TROOPS ENCIRCLED BY ${byN.name}`, 'bad'); }
        else if (byN && byN.isPlayer) MP.Game.wire('IMINT', `${U.fmtInt(trapped)} ${n.name} TROOPS ENCIRCLED`, 'good');
        continue;
      }
      if (pk) {
        pk.seen = S.t; pk.troops = trapped; pk.x = cx; pk.y = cy; pk.by = best; pk.size = c.size;
        if (S.t < pk.annexAt) continue;
        if (pk.breakout) { S.pockets.splice(S.pockets.indexOf(pk), 1); continue; } // the breakout window closed; re-evaluate next pass
        S.pockets.splice(S.pockets.indexOf(pk), 1);
      }
      for (const t of c.tiles) G.setOwner(t, best, C.DUG_IN_SECONDS);
      // pocketed troops are lost
      n.troops *= 1 - Math.min(0.5, c.size / Math.max(1, n.tiles + c.size));
      if (n.isPlayer) MP.Game.notify('pocket.cut', {});
      if (n.tiles <= 0) { G.eliminate(id, best); return; }
    }
    if (n.isPlayer && connected < n.tiles * 0.85) MP.Game.notify('supply.overextended', {});
  };

  // ---------------- elimination sweep ----------------
  War.tickElim = function () {
    const S = G.S;
    for (const n of S.nations) {
      if (!n || !n.alive || !n.spawned) continue;
      if (n.tiles <= 0 || (n.capital < 0 && n.tiles < 40)) G.eliminate(n.id, n.lastHitBy || 0);
    }
  };
})();
