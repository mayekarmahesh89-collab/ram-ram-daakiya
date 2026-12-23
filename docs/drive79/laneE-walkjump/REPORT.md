# Lane E walk/jump — REPORT (worst-first)
Base Drive75 f62b966. Scratch `drive79/laneE-walkjump/repo`.
Includes drive78 lane07 (proposed/untested sketch — re-implemented
properly, it did not apply as-is) + extra root-cause fixes below.
Gate0 UNPASSED; headless != feel; Opus 5.5 NOT run (Muse Spark).
No panel/GitHub/label/downloads. walkfix clips untouched.

## Worst glitches found & fixed
1. **Plant-lock IK ran through every jump/mantle (THE jump glitch).**
   `hero.setFootIkEnabled` was never called anywhere in main.ts.
   Assets assumed "IK releases as soleDist grows with the lift" —
   false: soleDist is measured relative to the group origin, which
   rises WITH heroLift, so sole/ankle bands stayed in contact range
   mid-air, the plant lock latched to a world-fixed XZ point and
   dragged/stretched the legs backward while the body flew, then
   snapped on release. Same during mantle/climb/fall.
   Fix: main gates IK off while airborne/mantling/climbing/falling/
   riding/entry; assets fades correction in/out (ikFade, ~45ms out /
   ~70ms in, plant XZ blends to clip ankle, no latch while gated)
   so takeoff release and landing re-latch cannot pop.
2. **Mid-air support change dipped/popped the body.**
   heroLift was `y - groundY` but body renders at
   terrain+footOff+lift; crossing a crate edge mid-air jumped
   groundY +.64m in one substep, lift dropped .64m, footOff eased
   up over ~.3s = visible dip (pop up jumping off an edge).
   Fix: `airLift(y, terrainY+foot.offset)` (heroActions) — rendered
   Y == ballistic y for any support. Pinned by test simulating a
   ground->.64 crate jump: max render error <1e-9, per-step dy
   bounded through takeoff/apex/landing, lands exactly on crate.
3. **Levitating-idle air pose (lane07).** Air forced Idle_Loop:
   .30s crossfade of .66s airtime into a static pose + .15s back;
   pose eased in dt*10 (full only at apex), speed-blind scissor
   (left leg -1.0rad on a standing hop), rise normalised by wrong
   v0 3.0 vs real 4.35. Fix (lane07): retain takeoff Walk/Run clip
   damped x.35 (rate + warp speed), pose in dt*22/out dt*10,
   speed-aware symmetric-tuck->scissor, elbow + foot plantar-flex/
   brace, speed threaded main->setJumpCrouch->heroAirPose.
   personAnim FK: standing ankles .174/.228 (near level), moving
   .319/.252 scissor, release clean.
4. **Mantle fought itself.** stepFoot ran before the mantle pose
   overwrite, held-W kept building v.speed under it — top-out
   launched at full walk/sprint speed. Displacement speed picked
   Walk_Loop mid-mantle. Mid-air mantle left stale heroJump vy/y:
   first grounded step after top-out could read a ledge drop and
   fall again. Fix: zero speed/slide on mantle start + every mantle
   substep, clear vy/buffer/y, sync y on done, Idle + press-up
   squat (sin arc .8 via crouch channel) during mantle.
5. **Walk start/stop vs step clock (lane07).** Start accel 5.5 hit
   1.6 walk cap in .29s vs .54s step = first-step glide; stop 6
   froze mid-stride in .27s/.21m then gather shuffled. Fix: start
   3.4 (cap in .47s ~one step), stop <=2m/s 4.2 (.38s/.30m final
   plant); sprint launch >1.6 stays 7, heavy unchanged. Stop-dist
   tests re-pinned (walk .27-.34m, sprint 1.45-1.75m).

## Honest ceiling
hero.glb has only Idle/Walk/Run, no jump/fall/land clip, no finger
bones; run flight fraction + walk stance burial are clip-baked.
This removes the glitch layer (IK drag, dip/pop, idle blend,
mantle launch, glide/freeze) — GTA jump quality still needs an
authored/retargeted jump+land clip set (asset decision, not lane).
Walk start now slightly less responsive by design (3.4) — Ratin
Chrome verdict decides; revert is one constant.

## Tests (targeted, all pass)
heroGait 160 PASS; heroActions ALL PASS (incl. new airLift arc);
jump ALL PASS; heroFootplant 52 PASS; personAnim ALL PASS (air-pose
check updated standing-symmetric/moving-scissor, was FAIL before
update, PASS on base); main-glue 130 ok; w08 254 PASS; tsc clean.
Full npm test NOT run. Integrator: apply PATCH.diff on f62b966,
screenshot worst-first: sprint-jump apex (legs), jump onto crate
(no dip), mantle top-out (no launch), walk start/stop first step.
