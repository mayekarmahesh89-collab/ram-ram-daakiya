# Drive86 INTEGRATOR REPORT — 2026-12-24 ~02:25 GMT
Gate0 UNPASSED until Ratin drives real Chrome; headless != feel/FPS/sound.
Fresh distinct copy drive86/integrator/repo, git clone --no-hardlinks
from drive85/integrator/repo @1d63808. HEAD 2eb57bf, 13 commits.
Label Drive86+walkfix. No panel install, no GitHub (coordinator owns).
Walkfix/Drive20 untouched. Opus NOT run.

## Worst first
1. **Full npm test rc=1 — trace FAIL 14, all pickup-geometry gates.**
   Chain stopped at trace (entry 3/179); downstream chain UNPROVEN
   by the one full run (targeted lane tests below). Cause: the
   mandated truck x1.09 coordinates (SPECS.pickup wb 2.9->3.16,
   track 1.46->1.59, wheelR .364->.397, axleF 1.652, axleR -1.505)
   landed together with visual scale/SEAT/FOOTPRINT per lane-truck
   MUST-land-together. Driving lane alone had trace PASS 744.
   Reds (npm-test.log): U-turn diameter 9.6m >9; bump-stop pitch
   2.5deg/heaveDev 5cm; brake+corner RL load 0.00 (wheel lift);
   tap@70 excursion 400ms maxOut 9.21; yaw overshoot grass 11.1%
   field 15.6%; yaw cliff field170 10.4-12.3; coast/part-steer;
   yaw fractions @80/90/100/130; handbrake beta grades; slalom@40
   rms 1.23m; 120Hz substep radius spread R30 2.28%.
   NOT re-pinned: no lane report justifies relaxing these; several
   (RL lift, tap excursion, overshoot) read as real dynamics
   regression from longer wb, not pin drift. Unlock: pickup
   steering/yaw retune lane (steerDeg/radiusFull/yawTau class) or
   Ratin/coordinator accept + measured re-pin lane. Bundle below
   ships this state — panel install is coordinator's call knowing
   trace is red.
2. **Seated arm-margin red (targeted):** pickup dense arm margin
   0.5cm < 2cm, elbow 152deg. SEAT.pickup x1.09 moved grips
   z .52->.57 (mandated) but hero arm did not scale. Reach pins
   re-pinned to measured scaled values (.441/.528/.430); margin
   gate NOT relaxed. Seated look still UNPROVEN (no screenshots).
3. **No screenshots:** load1 0.43 OK but MemAvail 548MB < 800MB
   gate at bundle time (597-722MB all run). Tester: lane-harness
   capture-lane06 --label Drive86+walkfix --only 13 first, then
   full lane06 + lane13, at load1<2 AND MemAvail>800MB.
   **Tester MUST update harness VEH.bus to x22,z-54** (capture-
   lane06.mjs:81 still hardcodes -66,-66; bus seed moved).
   Also assert __state.seated && seatedErr>=0 (lane-seated),
   entryK/entryFrac for boarding frames.
4. **Perf law still bust** (lane-perf): projected ~178 draws /
   <=373k tris vs law 150/350k, VRAM cap unclosed; booted census
   + 35m parked-proxy/shadow-silhouette A/B owed in Chrome.
5. **Parked per order:** lane-turning (42 reds, Ratin A/B/C word
   pending — bike/sedan turning radius unchanged); lane-animals
   (no patch, horse#7/cow#8/dog assets missing).

## Applied (9 lanes, commits over 1d63808)
- seated 31f1f26 verbatim: entry start from authoritative foot
  pose + out-of-gate snap to doorstep (thar 184.9m/s glide killed);
  __state.seated/entryK pose truth.
- bus 5c30f2d verbatim: seed (-66,-66) grove -> (22,-54) south
  roadside; solid vertex-coloured door leaf both sides.
- human 4f077ea verbatim: __stage freezePunch/Guard/Jump/Crouch/
  stageNpc/clearHumanStage (?proof=1 only) + tick holds +
  __state.humanStage; humanStage.test in chain.
- harness a2d91b3 (3way union with seated __state fields):
  teleport/velocity sync __state immediately; entryT/entryFrac.
- driving 3fb0729 (3way package.json chain union): concave
  bite-then-build gear1 torque, lorry mid-gears up, drift yaw
  ceiling speed/weight-graded (sedan late yaw 76->67deg/s);
  drive79Accel jerk split + trace donut beta 7->5 (lane-documented).
- collision+truck 2f63ccd (3way chain union; truck had no package
  hunk, staged together): porch descending law (exit trap fixed),
  milestone-0..5 colliders (were ghost), NPC cone knock;
  truck art card auto-only, Tacoma x1.09 visual, lamp housing/
  projector split.
- walk e781ff7 (3way chain union): jumpLaw single source
  (apex .717m shipped hop), on-foot camera deadband/slew.
  Run clip flight-fraction NOT fixed (clip-bound, lane-named).
- perf 049e4a2 (3way chain union): far-proxy uint16-uv bug fix
  (7/13 types), shadow proxy layer sole caster, parked 35m tier.
- Truck coordinates 1af09ae: SPECS/SEAT/FOOTPRINT pickup x1.09
  together (FOOTPRINT half 1.53 r 1.04; traffic halfLen derives
  2.57); mirror fixtures updated (drive86Collision/drive75Seed/
  drive79Bridge/fleet/lane04/spawnGuard); drive86Bus +
  drive86TruckTacoma added to chain (179 entries).
- x1.09 follow-through 36c275e/883c61c: ENTRY pickup geometry,
  DRIVER/PASSENGER surfaces, reach pins scaled. Integrator
  comment-eats-line mistakes in mirrors/FOOTPRINT/seated pin
  found by tsc/tests and fixed (cycle entries restored).
- Label 7c9dc6f: hud BUILD_LABEL + drive75Seed pin +
  regression-guard EXPECTED_LABEL -> Drive86+walkfix.
- tsc fixes 2eb57bf: onPushable type widened (number = legacy
  push-count, only ===false declines; collision lane changed
  signature without tsc), truck-art auto-only narrowing,
  drive86Driving wheelHz null-coalesce.

## Collision milestone probe check
export-collider-manifest rc0: 1121 entries, milestone-0..5 ABSENT
(registered in main.ts top-level, manifest exports buildWorld
only — probe blind spot, pre-existing shape). Manual overlap
check vs manifest hard colliders: nearest centre distance
>=1.89m for all 6 (pole/curve-sign), milestone half-diag .26m —
no overlap, no penetration flag expected.

## Proof
- ONE full npm test: rc=1, trace FAIL 14 (above), log npm-test.log,
  rc file npm-test.rc. Load1 0.28/MemAvail 597MB at start.
- Targeted (after trace stop, sequential): drive86Bus PASS,
  drive86TruckTacoma PASS, drive86Walk PASS, drive86Perf 7/7,
  drive86Collision ALL PASS, drive86Driving ALL PASS,
  humanStage 83/0, entryPath ALL PASS, fleet 958/958,
  drive79Tacoma PASS, drive75Seed 40/40; seated 2327 PASS/1 FAIL
  (arm margin, worst-2). Rest of 179-chain unproven this drive.
- Build rc0 (credits/dead-code/tsc/vite 97 modules) — build.log.
  First build rc2 tsc (14 errors) fixed in 2eb57bf, rebuilt.
- Bundle panel-drive86.html 9,696,538 B, 21 GLBs inlined,
  zero-fetch guard on, classic IIFE, budget 11MiB OK,
  Drive86+walkfix x1, Drive85+walkfix x0 — bundle.log.
  sha256 333fb1db8898d0ade8cf87343fca605dd2caf75f642eca95023a04a061df8eed
  (Drive85 bundle 9,684,608 B sha 05c4ea37...3269; +11,930 B.)
- Panel NOT installed; load UNCONFIRMED. GitHub NOT pushed.

## Owed / next
Pickup dynamics retune or accept+re-pin (trace 14 + arm margin);
tester captures (VEH.bus 22,-54, --only 13 first, seated asserts);
turning A/B/C Ratin word; animals assets; perf booted census/A/B;
NOSWING door-split (ptruck/bus/thar/rpickup cross closed side);
run clip retarget. Gate0 = Ratin real Chrome.
