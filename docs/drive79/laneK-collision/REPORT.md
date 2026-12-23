# Drive79 Lane K — collision: REPORT

Base Drive75 f62b966. Scratch only:
hidden_files/drive79/laneK-collision/{PATCH.diff,REPORT.md,repo/}.
No panel/GitHub/base edits. Gate0 UNPASSED until Ratin drives real
Chrome; headless != feel. Bridge = laneF, rocks = laneN (read both
REPORTs; this patch touches neither abutments nor stone law — laneN
also edits obstacle.ts stoneBump/scrub, different hunks, mergeable).

## Audit (probe before patch)
- Wall law sane: fresh glancing 16° keeps 97.3% total speed, 30°
  86.2%, 45° 65.1%, head-on 5% normal (crumple, no bounce).
- Vehicle-vehicle sane: 40 km/h rear-end equal pickup -> striker
  rolls 18.4 km/h, struck 21.6 km/h; pickup->truck dv split by mass.
  Momentum/scrape/sustained-push/separation already realistic — untouched.
- Porch BROKEN for Ratin's gaadi: Drive72 mounted only the tractor.
  Veranda top .286 vs stepCap pickup rear .218 / truck rear .216 /
  lorry .161 / sedan front .186 — every non-tractor wall-stopped on
  the house porch, exactly Ratin's "houses still act as walls, rear
  tyres should naturally go onto a house porch".
- Baad fence BROKEN: posts .11 + two rails, capsule r.12, top
  .95–1.15, role 'baad' had no obstacle law — a 5.2t truck
  dead-stopped on a wooden rail fence with house crash law.
- Kept as walls (realistic): house wall/porch-mass 1.56/veranda
  posts, tree trunks, electric poles r.12/7m, peepal ring .39,
  parapets. Cones/crates/signs/smallprops already knock/push.

## Fix (PATCH.diff, 4 files)
1. `src/sim/obstacle.ts` stepCapM: driven axle .60R -> .82R
   (tyre squash + corner torque + feather momentum), pushed axle
   .55R -> .68R, abs cap .36 unchanged. Pickup rear cap .298,
   truck rear .295: both mount veranda .286 REAR-first (scrub
   pickup 1.85 / truck 1.20 raw, speed-aware: crawl+throttle
   wins, coast pays bounded dv), nose-first still stops
   (front caps .248/.245) — reverse on, as Ratin described.
   Lorry (.220, riser above its .268 axle), sedan, auto, scooter,
   bike, cycle still meet a kerb. Chabutra .32 / haveli plinth
   .34 stay tractor-only; peepal .39 blocks everyone. Per-tyre
   lift follows automatically via maxStepCapM (rockBump
   platformLiftAt): pickup rear tyres lift full .286 with exact
   corner geometry, front clear -> pitch onto porch; blocked
   vehicles get no levitation. Body still stops at the wall
   behind the veranda — mount the porch, never the house.
2. `src/sim/obstacle.ts` baad crash-through: role 'baad', thin
   <=.15, span <=1.3, mass >=900 (tractor/truck/pickup/lorry/
   sedan) -> push + mass-graded scrub (truck .90 / pickup 1.39 /
   sedan 1.80 raw, cap 2.2, speed-aware). Light gaadi still
   stopped (gate gap exists). Hero/NPC/horse never reach vehicle
   law, so walker + grounded gallop still stop; horse jump law
   untouched. Mis-tag guards: thick/tall/untagged still block.
   Visual is baked dressing (same known limit as breakaway
   signs): response only, no splinter visual yet.
3. `src/sim/drive72Porch.test.ts`: expectations updated to the
   new caps (pickup/truck rear mount, front block; tractor front
   mounts chabutra; small step .21 either axle; pickup lift).
4. New `src/sim/drive79Collision.test.ts` (40 checks) + package.json
   test-chain entry: porch law per vehicle/axle, crawl/coast
   mount integrals, registry scene (veranda scrub / wall stop /
   sedan kerb / baad per vehicle / hero stopped), mis-tag guards,
   per-tyre lift/pitch, wall + rear-end regression pins.

## Tests (scratch, node --experimental-strip-types)
PASS: drive79Collision (40), drive72Porch, obstacle, rockBump,
collision-w05, crush, resolve, colliders, drive35Colliders,
props70, props71.
NOT RUN: baadFences.test (needs `three`, no node_modules in
scratch — its grounded-horse assertion is on the animal path,
untouched by this patch), full npm test, tsc. Integrator: apply
on f62b966, run full npm test + tsc, merge laneN obstacle hunks,
then Ratin reverses pickup onto a house veranda, nose-first
check, truck through baad fence, in real Chrome — feel/FPS/sound
unverified until then.

## Residual / honest limits
- Scrub is charged while the leading footprint circle overlaps
  the veranda OBB (existing Drive72 model), so mount cost spans
  the porch depth, not just the riser instant; integrals above
  use that model and still mount at feather throttle.
- Baad fence visual does not splinter/fall (baked soup); a
  dynamic fence visual is a separate lane, as with signs.
- Sedan/lorry/auto mounting a 28.6cm square riser stays blocked
  by tyre-radius law; if Ratin wants them on the porch too, that
  needs a visual earth ramp at the veranda edge, not a law fudge.
