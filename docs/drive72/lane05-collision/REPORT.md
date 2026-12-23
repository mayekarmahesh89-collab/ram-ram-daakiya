# Lane05 Drive72 — collision porch/houses/tractor: REPORT

Deliverables in this folder:
- PLAN.md — plan first: collider heights vs wheel radius, porch/step
  geometry, per-tyre climb, mass/torque law (with measured table).
- PATCH.diff — source patch against integrator rebuild HEAD 4c17247.
  Integrator/panel/GitHub untouched by this lane.
- drive72Porch.test.ts — new gates; copy to src/sim/ and wire into
  package.json test chain (not edited here: one-line test string is a
  cross-lane conflict magnet).

## Root cause
obstacleResponse judged built platforms by material only: concrete
veranda 0.286 / mud chabutra 0.32 / mud haveli plinth 0.34 blocked
every vehicle like the 2.84m wall behind them (slab bypass caps at
0.20, earth/stone climbM does not apply). Tractor rear tyre R 0.827
reversing onto the porch hit a wall. Second half: suspension ground
(heightAt + stone-only rockBump) would have sunk a permitted tyre
28.6cm into the veranda — contact law and per-tyre lift land together.

## Law (summary; PLAN.md has the numbers)
Square riser vs leading-axle tyre radius: stepCapM = min(0.36,
0.60R driven / 0.55R pushed). Tractor rear 0.36 / front 0.300 mounts
veranda either way, chabutra/plinth rear-first; pickup/truck rear
0.218/0.216 mount a small 21cm step rear-first; light gaadi still
meet a visible kerb; peepal 0.39 blocks everyone. Gates: steppable,
concrete|mud|brick, y0<=0.02, h<=climbM. Scrub 3(h/R)^2*sqrt(2100/m)
cap 2.2, speed-aware (tractor rear veranda 0.32, front 0.74).
Per-tyre lift platformLiftAt: exact corner geometry
h+sqrt(R^2-d^2)-R over travel sqrt(2Rh-h^2), full h inside, gated by
vehicle max cap (blocked vehicle: no levitation; deck <=0.20: no
double-lift). wheelBumps = max(rock, platform) per tyre, wired for
player + traffic/parked; suspension bump clamp 0.30->0.45.
Wall/posts/porch-mass (1.56 hard) still block the body: tractor stops
ON the porch, never in the house. Axle by travel direction in both
resolve paths (reverse = rear law).

## Verification status — BLOCKED, read this
A system security notice flagged the integrator repo result during
this lane and prohibited cloning/running git or executing its code.
So PATCH.diff + tests are AUTHORED BUT NOT EXECUTED: no test run, no
tsc, no apply-check, no screenshots. Numbers above are hand-derived
from source reads; three arithmetic errors in the first test draft
were caught and fixed by re-derivation, which is not a substitute
for running it. Integrator must, in its own tree:
1. git apply --check PATCH.diff (hunk contexts hand-copied; expect
   possible fuzz in main.ts/suspension.ts comment contexts).
2. Copy drive72Porch.test.ts to src/sim/, wire package.json, run it
   plus obstacle/rockBump/colliders/props70 tests, tsc, full npm test
   (note pre-existing 3 trace failures at Drive70 HEAD).
3. Visual/feel QA in real Chrome: reverse tractor onto a house
   veranda (rear climb, pitch, stop at wall/posts), forward mount,
   pickup kerb-block at veranda, chabutra rear mount. Feel/FPS/sound
   unverified until Ratin drives it; Gate0 unchanged.

## Known limits / decisions for integrator
- Sideways/lateral approach: axle chosen by forward travel direction,
  so a pure side-swipe onto a platform uses front law. Visible riser,
  no invisible wall; refine only if Ratin hits it.
- Trailing-tyre lift uses vehicle max cap: reversing across the
  chabutra, front tyres lift 0.32 once committed (no sink). Forward
  entry still blocks at front cap 0.300.
- Penetration probe stays conservative (chabutra = vehicle wall in
  probe only; comment updated in patch). Safe direction.
- obstacle.test.ts platform expectations updated in patch (tractor
  mounts chabutra/plinth); all other farm/rock/cone/crate/sign
  expectations untouched and re-asserted in drive72Porch.test.ts.
