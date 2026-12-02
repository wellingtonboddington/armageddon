# MIDNIGHT PROTOCOL — Design & Balance Notes

MIDNIGHT PROTOCOL is an original game. Its genre (real-time territory grand strategy) and the mechanics below were specified by the designer. Some numbers were read from reference HUD material ("obs") or given directly by the designer ("designer"). Everything marked **[INFERRED / ASSUMED]** is a tuned value. All constants live in `src/js/02_config.js`.

## Observed / designer-specified values

| System | Value |
|---|---|
| Nations | 100 (player + 99 AI) — obs |
| Match length | ~40:00 — obs |
| Calendar | Jan 2031 start, ~7.3 s per in-game month — obs |
| Doomsday Clock | starts 12:00 to midnight, drifts down over time — obs |
| Peace timer | ~5:00 after spawn → DEFCON 4 — obs |
| Base income | +250 credits/s — obs |
| Land states | DUG IN ×2 / SOFT ×1; striped = fresh — obs |
| Capital loot | +1,450 credits / +104 U seen on a small capital — obs (scaled to victim) |
| Attack presets | 10 / 25 / 35 / 50 / 75 % — obs |
| City | +25k troop cap per level — designer |
| Factory | stops = cities/ports/factories within 60 tiles; each level ×2 convoys & ×2 gold — designer |
| Logistics Hub | 300-tile network, white roads, +25 % convoy speed, convoys reach 2 stops — designer |
| Fort | 50-tile radius, doubles per level; attackers pay ×5 troops and move ×3 slower — designer |
| Uranium | capped at 200 without an enrichment plant on a free deposit — designer |
| Upgrades | build on your own building of the same type; same price as a new one — designer |
| Alliances | max 5 without a party; party = up to 2 bots and no alliances — designer |
| Betrayal | ~25 % chance when an AI is tempted — designer |
| Defences | one interception shot per level; Tactical 70 % for a SAM; types cover specific warheads — designer |
| Radar | earlier warning → higher interception odds — designer |
| Building cost ladders | City 3k→5k→9k→12k→21k→27k→39k · Port 4k→8k→16k→23k · Factory 6k→12k→18k · Hub 5k→10k→18k · Enrichment 5k→10k→15k→25k→35k · Fort 1.5k→3k→4.5k→6k · Warship 6k→12k — obs |
| Doctrines | Homeland, Fortress, Deterrence, First Strike, Industrialist (L8), Blitz (L12), Admiralty (L15) — designer favourites |

## Fitted formulas

| Formula | Value |
|---|---|
| Cost ladder | `base + a·n^p`; n = levels already owned; per-type a/p fitted to the ladders above |
| Troop cap | `40k + 1420·tiles^0.41 + 25k·cityLevels` — fitted to HUD readings (63k @ 898 tiles … 394k @ 36.5k tiles) |
| Troop growth (k/s) | `0.277·T^0.73·(1 − T/cap)` — fits every observed HUD sample within ~5 % |

## [INFERRED / ASSUMED]

| System | Value |
|---|---|
| Simulation | 10 Hz fixed step; render at display rate |
| Spawn | 15 s spawn phase; ~250-tile start blob; 20k troops, 5k credits, 25 U; 90 s spawn protection |
| Income | `+0.0075/tile/s` on top of base |
| Uranium | +0.33 U/s base; +1.5 U/s per enrichment level |
| Terrain costs | plains 3 · forest 4 · desert 4 · tundra 4 troops/tile; highlands ×1.6 cost / 0.8 speed; mountains ×3 / 0.5 |
| Enemy tiles | `terrain·dug + defenderDensity·1.0`; defender loses `density·0.7` per tile |
| Supply | full strength within 120 tiles of a capital/city/hub; up to +60 % cost beyond |
| Dig-in time | 45 s |
| Convoys | every 6 s per factory (÷2^(L−1)); pay 150·(1 + dist/60) to the factory owner, half that to the stop owner |
| Trade ships | port → port within 520 tiles, every 14 s; cargo 400·(1 + dist/300), 60 % to the receiver |
| Warship | 1,200 HP · 55 dps · 7-tile range · 90 s fuel away from port · 60-tile patrol |
| Transport | 400 HP |
| DEFCON | 4 when the peace timer ends · 3 at 10 % land or the first detonation · 2 at 25 % or clock ≤ 5:00 · 1 at clock ≤ 2:00 (weapons −25 %) |
| Clock | drift 0.08 s/s · nation falls +1.5 s · betrayal +5 s · Tactical 5 · Hypersonic 10 · ICBM 18 · MIRV 40 (8 per warhead) · Orbital 25 · EMP 3 · interception −3 s · lasers −0.5 s/min each |
| Weapons | Airstrike 8k, r6 · Tactical 5k+50U, r10 · Hypersonic 15k+150U, r14 · ICBM 25k+300U, r22 · MIRV 50k+600U, 5×r12 · Orbital 60k+200U, r18, 60 s cooldown · EMP 20k+80U, r30, 25 s shutdown |
| Research | Airstrike 8k/15 s · Tactical 20k+50U/25 s · Hypersonic 40k+150U/35 s · ICBM 60k+300U/45 s · MIRV 100k+600U/60 s · Orbital 150k+400U/60 s · EMP 30k+100U/30 s |
| Silos | 20k+100U, 10 s build, one ready missile per level, 30 s reload |
| SAM | Tactical 70 %, Airstrike 60 %, range 40 |
| ABM | ICBM 60 %, EMP 50 %, range 90 |
| Laser | Hypersonic 60 %, Orbital 40 %, range 50 |
| Aegis Net | MIRV warhead 55 %, range 70 |
| Radar | range 120 (+25 %/level) |
| Warning factor | ×0.80 (no radar) → ×1.25 (detected at launch); chances capped at 95 % |
| Fallout | 60 s, radius ×1.25, halves troop growth on covered land and keeps it soft |
| Council | session every 4:00, 20 s vote; mandates last 2:00 |
| Divisions | count `2 + √tiles/10` (max 24, +skills/raised); 34 % armour; infantry ~1.5k + 2 % of troop cap, armour ¼ of that but ×10 punch; artillery +35 %, drones +25 %; trained ×2; supply 70 tiles from factories, 300 from hubs, 40 from the capital; unsupplied ×0.6 |
| Division effects | tile cost ×(1+def/12k)/(1+atk/10k), clamped 0.4–3.2; armour speed ×1.3 per division, ×1.2 more in a breakthrough; stacks up to 3: lead digs in 33 % faster, +10 % speed, attackers pay +25 %, ground lost 25 % slower; prepared front +15 % |
| Capital strike | missile (not Orbital/Airstrike/EMP) on a capital: 50 % instant surrender to the attacker (land, buildings, ½ treasury, ¼ army); else ruins, rebuild within 180 s (cost 8k + 200·√tiles, 20 s) or surrender; morale −0.35 (recovers 0.004/s once rebuilt): growth ×(0.4+0.6m), own attacks ×(1+0.6(1−m)), attackers ×(0.6+0.4m) — designer |
| Forts by doctrine | normal ×5 / ×3, range 50·2^(L−1) · Fortress ×min(15, 5L) / ×min(15, 3L), range 50, half price, upgrades at first-fort price · Trench ×min(7, 5L) / ×min(7, 3L), range ≤ 100, half price — designer |
| Scorched Earth | lost fort → inverse fort (×0.25 cost, ×3 speed inside its range); encircled pockets never annexed, ×5 cost; after capital loss all its land ×5 — designer |
| MG placement | 1k + 1k per MG placed/upgraded; cone 30 tiles × ±30°, ×1.2 per level (max L3); invaders ×1.15 slow (+0.05/L), ×1.25 losses (+0.05/L), their gains fresh ×2; 30 s continuous fire → enemy ground in cone fresh; AA 30 %/s per level vs swarms — designer |
| Drone hub | 12k (+8k·n^1.2); zone 100 (+10/L) for drone divisions (refill ×1.5, drone bonus ×2, reach ×1.25 stacking); trigger 50; reach 150 (+10/L); swarms = level, 30 s cooldown, speed 6 tiles/s; burst 2 s, radius 10 (+5/L, max 50): divisions −25 %, 10 s zone ×1.25 slow and losses for enemies, ×0.8 cost for the owner attacking into it — designer |
| Outnumbering | effective attacker = troops ÷ (defender's defendCost × own attackCost × local MG/drone multipliers), effective defender = (committed + troops × front share) ÷ own loss multiplier; winner of the count: ×0.92 cost (attacker) / ×0.92 losses (defender), loser ×1.08; Blitzkrieg ×0.75 / ×1.5 — designer |
| Space | research 80k + 300U / 60 s; station 40k (+30k·n^1.2), rocket every 25 s ÷ level; rocket 20k; satellite 8k; orbital = Orbital weapon price; expedition 15k + 5k troops, 22 s flight; re-entry booster on a pad: −50 %; orbital alignment 8 + 30 s × |Δlon|/180; satellites ×0.75 orbital interception — designer |
| Moon | 20 sectors; habitat +18 troops/s per level (cap 25k), mine +70 credits/s and +0.35 U/s per level, fort ×(1 + 0.6·level) defence, capital ×1.5; battles: 6 %/s attrition; a lunar capital keeps a nation alive without Earth |
| Nuclear winter | starts at midnight: 120 months, +10 per nuclear/orbital hit; troops do not grow; fallen nations → unclaimed land + remnants (rebuild at 50 %); estimate ≥ 360 months → TOTAL NUCLEAR WINTER → lunar endgame; clears to 6:00 on the clock — designer |
| Resistance | 5 groups (+6k, +50 % each more), 3.5 tiles/s; convoy theft 700–1,100 credits, +1 morale; sabotage 3–8k, +2–6 morale; detection 0.35 %/s × √(6000/occupier tiles) (×1.6 moving, ×3 after acting, ×2 near divisions or MG cones); rises when occupier strength ÷ (occupier + committed enemies) ≤ 45 % — designer |
| Progression | XP and scrap ×2; a win adds one level and keeps in-level XP — designer |
| Win | 80 % of the world's land (solo), last nation/team standing, every survivor in your alliance chain, or the largest alliance chain when time runs out. After a total nuclear winter: the last lunar capital, every remaining capital in your alliance, or the alliance holding the most Moon sectors when time runs out |

## Match options

`Game.newMatch(opts)` takes any combination of: `mode` (`ffa` / `teams` / `watch`), `map` (`custom` = generated world, `preset` = real countries, with `player.country`), `aliens` (bool), `alienSide` (`earth` / `armada`) and `alienGrace` (seconds; 0 = auto: 30 on real countries, 300 on a generated world). `Game.normalizeOpts` upgrades old saves (`mode: 'alien'` → `ffa` + `aliens`), drops the party and the country for the Armada's commander, and forces the Earth side in Watch.

- **Commanding the Armada:** the player nation is the alien nation (`isPlayer` and `isAlien`, `S.alienId` = player). It has no AI, no team, no party and no country; it stays alive but unspawned in orbit until landfall (rules that could end the match while it waits are skipped). `Game.chooseLandfall(t)` sets the site (land, with at least 25 of 121 samples within 30 tiles being land); `Game.landNow()` lands at once (or as soon as the spawn phase ends). Diplomacy is closed both ways (radial menu, requests, AI offers, Council votes). Endings add a note from the Armada's side.
- **Teams on real countries:** `Game.presetTeams` sorts countries by centroid x and cuts them into `k` bands of about equal land; the player's band is team 1. When the player takes a country on the map, `Game.swapTeams` relabels so the new band becomes team 1, and `Game.paintTeams` tints AI nations by team.

## Taking sides

`D.breakAlliance(a, b, true)` (a betrayal) calls `D.onBetrayal`, which opens a window of `C.SIDE_WINDOW` = 180 s (`S.sides`). Every nation allied to both `a` and `b` may side with `b`: the player gets an offer card for 45 s plus a **Side** option in the traitor's order menu for the whole window; an AI decides 4–20 s later (`D.tickSides`), siding if `D.aiSideScore` > 0.15 + rng·0.5. The score is (rel to victim − rel to traitor)/60, ±0.35 for whether victim and it together outweigh the traitor ×1.1, +0.15 for a shared border with the traitor, and its personality (aggression, appetite for alliances). `D.takeSide(c, a, b)` breaks c–a with no TRAITOR mark, no global relation penalty and no clock cost. It sets relations: victim→c +35, c→victim +20, traitor→c −40, c→traitor −30. It declares war, and an AI attacks the traitor if they share a border.

## Endings

Victory checks run every 0.5 s (`Game.tickRules`; `Game.tickLunar` once Earth is frozen). A **bloc** is a connected chain of alliances and teams (`Game.blocs`): your allies, their allies, and so on. Every living nation is in exactly one bloc, including a nation that lost Earth and lives on from its lunar capital (alive, 0 tiles).

| Ending | When |
|---|---|
| DOMINATION | You have no allies and hold the win % alone |
| COALITION | Every surviving nation is in your bloc (in Teams mode, your team) |
| LAST STANDING | You are the only nation left (on Earth or the Moon) |
| TIMEKEEPER / OUTLASTED | Time runs out: the bloc holding the most land wins (ties go to yours). The end screen names it |
| OUTPACED | A bloc that is not yours reaches the win % |
| MIDNIGHT ACCORD | The Council's accord ends the war; you win if your bloc holds the most land |
| LUNAR SOVEREIGN / LUNAR COALITION | After a total nuclear winter, you hold the last lunar capital, or every remaining capital is held by you and your allies (allies never fight on the Moon, so that is the end of the war), or time runs out and your alliance holds the most Moon sectors |
| MOONFALL | After a total nuclear winter, you have no lunar capital (a resistance freezes with the Earth), or another alliance wins on the Moon |
| TOTAL NUCLEAR WINTER | Nobody holds a lunar capital |
| FALLEN | Your nation (and its lunar capital) falls, or your resistance is crushed, or the war is decided while you are resisting |
| CAPITULATION | You surrender (a government that moves to its lunar capital is no longer a surrendered one) |
| WITHDRAWAL | You resign |
| THE WAR IS DECIDED | Watch mode, or watching on after you fell: an observer report, no win or loss |

## Architecture

| Module | Role |
|---|---|
| `00_core` | `MP` namespace, event bus, settings, audio graph |
| `10_world` | land mask decode, procedural terrain, deposits, coasts, water components, 2×2 naval A* grid with route caching |
| `11_state` | match state, tile ownership (`Uint8Array` owners, `Float32Array` soft timers, FIFO dig-in queue), border sets, structures, capitals |
| `12_economy` | troops, income, uranium, construction, routes/roads, convoys |
| `13_combat` | spawning, frontier-queue attacks, forts, supply, pocket detection & annexation |
| `13b_divisions` | divisions: spawn/refill from the troop pool, supply, training, front planning (`T`), stacking, per-tile combat modifiers, AI mobilisation |
| `14_naval` | trade ships, warships, transports |
| `15_weapons` | research, silos, missiles, radar detection, interception, detonations, fallout, EMP |
| `15c_space` | space program, rockets and re-entry, satellites and target intel, orbital weapons in orbit, the Moon (sectors, buildings, battles, AI, lunar endgame) |
| `19b_resistance` | Partisan War's Resistance: partisan groups, theft, sabotage, detection, the occupier's hold, rising |
| `15b_emplacements` | MG placements (aimed cones, fire, suppression, anti-drone) and drone hubs (support, swarms, bursts, debuff zones) |
| `16_diplo` | alliances, truces, embargoes, betrayal, Global Council |
| `17_weather` | storm fronts |
| `18_ai` | per-nation staggered AI (≈1 decision/s each) |
| `19_game` | phases, DEFCON/clock, milestones, endings, save/resume (IndexedDB) |
| `20_render` | cached terrain + incremental territory layer (dirty-chunk `putImageData`), cached fresh-land hatching, overlays, labels, division flags (clustered on screen), FX, minimap; adaptive quality (AUTO/HIGH/BALANCED/LOW) |
| `21_hud` / `22_menu` | interface |
| `05_sfx` | procedural audio |
| `advisor/` | VESPER |
