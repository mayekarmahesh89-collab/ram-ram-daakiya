# Lane07 walk/run/jump — REPORT (worst-first)

## BLOCKER (read first)
An execution-risk check flagged tool output from the cloned repo /
symlinked `node_modules`. Per the security notice I did NOT run, build,
test, apply, or edit anything inside the clone after the flag, and did
not make a scratch commit. Audit below is read-only text inspection +
arithmetic. `PATCH.diff` in this lane dir is a **proposed, unapplied,
untested** diff for the integrator to apply only after explicit
approval to process the flagged content, then run targeted tests + tsc.
No panel/GitHub/label/downloads. Gate0 UNPASSED; headless != feel;
Opus 5.5 NOT run (Muse Spark lane agent).

Base f62b966 (Drive75), clone `--shared` in `lane07/repo`, walkfix
untouched by the proposed patch (no clip/asset change).

## Worst flaws found (audit)
1. **Jump air pose arrives too late and on the wrong clip.**
   `main.ts:6732` forces `Idle_Loop` whenever airborne. Idle crossfade
   is 0.30s (`assets.ts` setAnim fade law: Walk/Run 0.15, Idle 0.30)
   vs 0.66s total airtime (`heroActions.ts` v0 4.35, g 13.2) — nearly
   half the jump is spent blending into a near-static idle, then
   0.15s blending back on landing. The procedural overlay
   (`heroAirPose`) also eases in at `dt*10` (tau ~0.10s: 63% at
   0.10s, ~95% only at apex ~0.33s), so takeoff reads as idle-man
   levitating (tester lift 0.369 consistent with a short hop where
   the pose barely develops). Pose itself is speed-blind: same
   left-lead scissor (thighL -1.0 / thighR +0.35 rad) for a standing
   hop as for a sprint jump, arms star-out 0.55 rad, no elbow/foot
   component, and `rise = vy/3.0` saturates against the real
   v0 4.35 (heroGait's own jump law is a second, unused-in-main
   system: v0 3.0 in `stepJumpCrouch`; `jump.ts` Drive61 is a third).
2. **Start/stop accel vs step duration (worst walk/run parameter).**
   `footAccelCap` start 5.5 m/s2 reaches the 1.6 walk cap in 0.29s,
   but one walk step at cap cadence 112spm takes 0.54s — the body is
   at full speed before the first step completes, so step one glides
   (plant lock cap 0.22m absorbs only part). Stop 6 m/s2 halts from
   walk in 0.27s/0.21m, again inside one step: feet freeze
   mid-stride, then the Drive70/71 gather shuffles them home.
   Cadence/lean/arm laws are already heavily tuned (Drive53-68:
   engage 136->176spm, warp live, arm sweep equalised); accel is the
   remaining parameter that contradicts the step clock.
3. Slow-walk cadence (40spm / 0.75m step at 0.5 m/s) is a known
   plant-lock-budget ceiling, documented in heroGait; not touched.
4. Run flight fraction (~52% engage / 66% sprint measured) remains
   clip-bound; only a retargeted run clip closes it. Not touched.

## Proposed fix (PATCH.diff, unapplied/untested)
- Air: keep the takeoff gait clip in the air (Walk/Run retained,
  rate damped x0.35 so legs settle into the pose instead of cycling;
  standing jump keeps Idle + pose). No 0.30s idle blend mid-jump.
- Air pose weight eases in at dt*22 (~89% by 0.10s), out at dt*10.
- `heroAirPose(a, vy, speed)`: standing = symmetric tuck
  (thigh -0.55/shin 0.75 both legs), moving blends to the existing
  scissor by speed/2.35; armOut 0.55->0.38 moving; new elbow 0.35
  and foot plantar-flexion 0.30 (rise) -> -0.10 brace (fall),
  applied in assets.ts; speed threaded main->setJumpCrouch.
- `footAccelCap`: start 5.5->3.4 (walk cap in 0.47s ~ one step;
  >1.6 sprint launch stays 7, 0->5.0 in ~0.96s vs 0.78), stop
  <=2 m/s 6->4.2 (0.38s/0.30m final plant), heavy unchanged.
- Tests pinned in heroGait.test.ts: standing symmetry, moving
  scissor, elbow/foot signs, accel caps 3.4/4.2, stop distance.

## Clay-ceiling note (honest)
hero.glb has only Idle/Walk/Run clips, no jump/fall/land clip and no
finger bones; the run clip's flight fraction and walk stance burial
are baked. Procedural overlay can stop the levitating-idle read but
cannot reach GTA jump quality; that needs an authored/retargeted
jump+land clip set (download/asset decision for Ratin, not this lane).
Walk/run feel remains unproven until Ratin drives real Chrome.

## Integrator steps after approval
Apply PATCH.diff on clean f62b966, run heroGait/heroFootplant/jump/
personAnim targeted tests + tsc, screenshot jump apex/landing and
walk start/stop worst-first. Watch: retained Run clip + plant IK in
air (soleDist release), air-rate damp vs heroLife pace laws, start
accel responsiveness feel.
