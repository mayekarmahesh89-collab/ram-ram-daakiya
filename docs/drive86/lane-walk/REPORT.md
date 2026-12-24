# Drive86 lane WALK — patch ready (replacement lane, approval on record)

Base `1d63808` (Drive85+walkfix), clone `lane-walk/repo` only.
Gate0 UNPASSED. Visual-unverified (headless numeric only).
No panel/GitHub/purchases. No GLB/bone/clip changes
(walkfix/Drive20 guardrail intact); params/law only.
`PATCH.diff` beside this file is the real staged diff (8 files).

## Worst first

1. **Run distinctness still clip-bound — NOT fixed, deliberately.**
   Shipped Run_Loop flight fraction ~82% vs human jog ~35%;
   existing time-warp only reaches ~47% airborne at engage /
   ~69.5% sprint. No cadence retune done blind (per brief);
   only a retargeted run clip closes this. Needs FK-measured
   cadence/contact verification before any law change.

2. **Jump was defined three inconsistent ways — FIXED by
   single-sourcing the shipped hop.** Audit correction: the hop
   main.ts actually runs is heroActions (v0 4.35, g 13.2, apex
   0.717 m, air 0.659 s, clears .64 m crate); jump.ts
   0.42 m/2.87/9.81 was dead in main (only its mantle state
   runs) but its constants/tests/comments misled every other
   tuning. New `rebuild/src/world/jumpLaw.ts` is now the only
   definition (JUMP_V0/JUMP_G); derived from it:
   - heroActions `JUMP.v0/g/releaseCutVy/carryV0Scale`,
     landing squash `landingSquash()` (full hop .725, was /6)
   - jump.ts `GRAVITY/JUMP_APEX`, carry apexes
     (normal apex·carryScale²=.482, fragile ×.88, heavy=0 as
     main.ts), `landDip` (was landedVy/4.5), air-pose tuck
   - heroGait `heroAirPose` rise = `jumpPhase(vy)` (was vy/4.35)
   - chase.ts camera-thump suppression
     `JUMP_THUMP_SUPPRESS_DROP_M` = 1.53×apex = 1.097 m
     (was bare 1.1; behaviour preserved), stale .42 m lift
     comment corrected
   Shipped jump height/airtime unchanged — this removes the
   contradiction, it does not retune feel.

3. **Camera on-foot whip — FIXED (law).** Want tracked raw
   heading+turnLead, gain to 10, cap 4.2 rad/s, no deadband.
   Now (`chase.ts`, CAM params): want deadband 0.03 rad,
   want slew 2.6 rad/s (hero walk turnCap max 2.2, so legit
   turns never lag the slew), on-foot gain capped 4.5,
   feedforward + turnLead ride the slewed-want rate instead
   of raw heading finite-difference (jitter ±0.02 rad/frame
   previously finite-differenced into a capped ±0.09 lead
   that defeated any deadband — caught by the new test).
   Measured headless: +90° heading snap max yaw rate
   2.56 rad/s (was cap 4.2), max step 0.0426 rad/frame,
   settles 1.3° off (inside deadband); deadband jitter lens
   deviation 0.00°; sustained 2.2 rad/s turn lag 7.0°.

4. **Duck-walk composition risk unchanged.** Extensive gait
   laws untouched this lane; any future tweak must be
   FK-measured composed. Carry-run specifically still owed.

5. **Punch/idle not re-audited** (out of this lane's fixes).

## Tests (targeted, sequential; RAM-tight)
- NEW `src/world/drive86Walk.test.ts` (registered in
  package.json test chain): 13/13 PASS — analytic
  apex/air/landVy, cross-module identity (jumpLaw ==
  heroActions == jump.ts), pose phase endpoints, squash,
  thump suppression, BOTH ballistic states simulated
  (apex .717, air .650/.667, land 4.35, dip .725),
  camera snap/jitter/legit-turn yaw bounds above.
- `jump.test.ts` updated to canonical numbers: 55 PASS.
  (1.2 m ledge drop now impact 5.63 m/s, dip .938 at g 13.2.)
- `heroActions.test.ts` 71 PASS; `heroGait.test.ts` 161 PASS;
  `chase.test.ts` 55 PASS; `drive72CameraJump.test.ts` 11 PASS;
  `drive78Camera.test.ts` 8 PASS; dead-code-gate PASS.
- `drive81HeroVis.test.ts` could not run: clone has no
  node_modules (`three` not found) — pre-existing env gap,
  not this patch. Full `npm test` not run (RAM/brief).
- tsc not run (no node_modules); node type-stripping parsed
  and executed all touched modules via the tests above.

## Owed / integrator notes
- Merge order: jumpLaw.ts is new; chase.ts now imports
  `../world/jumpLaw.ts` (no cycle: jumpLaw imports nothing).
- If a future lane wants the realistic 0.42 m hop, change
  JUMP_V0/JUMP_G in jumpLaw only — but crate .64 clearance,
  mantle band and thump suppression all re-derive/test-fail
  loudly, which is the point.
- Visual feel (jump pose, camera slew) unverified until
  Ratin drives it in real Chrome; Gate0 UNPASSED.
