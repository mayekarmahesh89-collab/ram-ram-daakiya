# Drive81 lane07 — walk/jump/punch human flow (FK + skeleton frames)

Gate0 UNPASSED until Ratin drives in real Chrome. Everything here is
headless FK/skeleton framing only — NOT feel/FPS/sound, NOT in-game
screenshots (hero invisible in Drive80 tester walk/jump frames is a
camera/HUD defect, lane01/02; no bundle re-shot here).
Base recorded: laneP scratch repo = integrator b37d0df + drive80
laneP-punch PATCH (punch not yet integrated; integrator HEAD read
df7a861, untouched). PATCH.diff here STACKS ON laneP PATCH — apply
laneP first, then this. Work only in lane07-human/.

Method: own FK harness (`fk.py`) parses hero.glb (25 nodes,
Idle/Walk/Run clips), samples clips, applies punch/air/crouch
boneRot premultiply offsets exactly as assets.ts, reports joint
world positions + front/side skeleton sheet. Before:
`shots/fk-sheet.png`, `fk-out.txt`. After patch numbers:
`shots/fk-sheet-fixed.png`, `fk-fixed-out.txt`. Head joint y≈1.41,
chin ≈ Head−0.12. Upperarm .271m, forearm+hand .273m.

## Worst first (before → after, FK contact, rel Head joint)

1. **Guard was not a guard.** GUARD lift.72/flex2.02/abduct.16 →
   fists 0.43m BELOW Head (y.99, sternum), elbows flared x±.32
   chicken-wing. Root cause: lift 1.5 is not horizontal on this
   rig; the flex axis folds the forearm down-in. Fixed
   1.25/2.45/−.05 → fists dy −.24, dz .12, elbows x.26 tucked.
   Ceiling: chin-tight guard unreachable without arm IK — fist
   sits ~.12 below chin. Named, not hidden.
2. **Jab/cross/hook landed chest-high.** Strike lift 1.50 →
   jab dy −.24, cross dy −.25 (neck/chest), hook dy −.29 with
   elbow interior 127° (read straight, not a hook), body dy −.53
   (hip height). Fixed: jab/cross lift 1.82/abduct.12 → dy −.08,
   dz .60, elbow 160–163°; hook 1.65/1.45/.45 → dy −.18, elbow
   105°, fist arcs past centre dx −.15; body lift 1.30 → dy −.42
   (solar plexus). Guard hand during strikes now dy −.24 (was −.43).
3. **Hit-test reach lied by ~0.6m.** reachM 1.35–1.60 centre
   distance vs FK fist .60m fwd of hips + step-in .12–.24 +
   target radius ~.3 ⇒ punches connected ~.6m beyond the fist
   (invisible long arm). Fixed reachM jab 1.05/cross 1.10/
   hook .95/body 1.00; test fixtures moved to honest distances.
   Gameplay consequence: player must actually step into range —
   step-in + aim ease already in main.ts should cover it, but
   Ratin must judge; if whiffs feel unfair, raise stepM, not reachM.
4. **Jump arms scarecrow.** heroAirPose armOut .55 → hands x±.65,
   y1.07 (T-pose-ish; idle hands already x±.40). Fixed mix(.18,.14)
   → x +.53/−.47. Still wide-ish; balance read needs in-game frame.
5. **Jump rise/apex/fall nearly identical pose** (standing):
   vy only moves armBack/spine/foot slightly; legs same tuck
   (thigh −.55/shin .75, feet y.20 at apex+lift.42). No extension
   at takeoff, no reach-down before landing beyond foot −.10.
   Not patched — needs a takeoff/landing extension channel
   (anticipation crouch → extend → tuck → brace), bigger design.
6. **Crouch sinks pre-IK.** Full crouch foot joint y −.04 (idle
   +.12), head joint 1.15, hips .61. Ground foot IK re-plants in
   game, so visible sink depends on IK range — unverified here.
   Landing dip .64: hips .79, feet y.04, plausible absorption.
   Not patched (hipsDrop −.27 is asserted in heroGait.test and
   tied to headroom claims; change only with IK proof frame).
7. **Walk/run clips themselves are real gaits** (not fast-walk
   clip): Walk 1.30s, stride z ±.47, stance foot y.12–.15, swing
   y.32, hips bob .856–.896 (40mm); arm swing asymmetric (R hand
   z +.36/−.08 vs L −.02/+.28 — satchel side? reads one-sided).
   Run 0.70s, stride ±.66, feet never below y.165 (flight),
   heel-kick y.68, hips bob 88mm, hands to y1.17. So "run is fast
   walk" is speed/cadence scaling + camera, not the clip — gait
   rate law in heroGait.ts already targets 164spm engage; judge
   in Chrome. Punch feet planted-ish (y.08–.09, spread .28) pre-IK.
8. Duplicate `if (idleW < .01 || lifeAmp < .01) return;` in
   assets.ts heroLife (harmless, noted for integrator cleanup).

## Patch + tests
`PATCH.diff` (130 lines, 3 files: punch.ts, punch.test.ts,
heroGait.ts), apply-checked on pristine copies of laneP files
(`git apply --check` + apply + diff identical). Targeted test:
`node --experimental-strip-types src/world/punch.test.ts` in
scratch work/ — ALL PASS (58 checks; 2 reach fixtures + 2 guard
assertions updated to FK numbers). heroGait.test not run (only
armOut constant changed; its assertion is relative stand>move,
preserved). No tsc (base syntax breakages owned by laneI/integrator).

## Still owed
In-game capture jab/cross/hook contact + guard vs pagdi/satchel
clearance (skeleton has no cloth/satchel), jump apex/landing
frames with hero visible, crouch IK sole proof, real-Chrome feel.
No execution-risk flag fired in this lane; flagged content was
plain-read only, own code executed.
