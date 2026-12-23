# Drive72 lane03 — CAMERA+JUMP (bridge auto-change, glitch angles, jump)

Base HEAD `4c17247`, scratch only; integrator/panel/GitHub untouched.
Includes Drive71 lane08-camera PATCH (was unintegrated) + fixes below.
Gate0 UNPASSED; headless numbers ≠ feel; Ratin judges in real Chrome.
**Opus 5.5 NOT run.**

## Root causes reproduced (probe.ts, before → after)

1. **Bridge camera auto-change = height-blind occlusion.** Chase
   pull-in/slide/shake were pure XZ. Bridge parapets (top .88 m),
   abutments (top **-.02 m**), wing walls (.30 m) occluded like
   houses. Walking bridge centre: lens collapsed **0.21 m / y5.01,
   5.16 m one-frame jump, 132° deflect** → after: minD 4.71,
   jump 0.027, deflect 0°. Near parapet same; turn on bridge
   minD 3.82→4.70, jump .321→.063.
   Fix: height-aware sightline occlusion in chase.ts — obstacle
   with top below lens→look sightline at entry (or underside
   above it) cannot move the camera. `y0/y1` threaded:
   colliders legacy views gain `y0`, main passes heights for
   static circles/boxes + per-gaadi roof heights (cycle 1.1 …
   truck 3.0, so a cycle beside the hero no longer yanks the
   lens like a truck). No-height callers = tall (legacy/tests
   unchanged). Fences/crates/bunds/charpais stop moving the
   camera; houses/trucks/trees still occlude; overhead signs
   above the sightline ignored.
2. **Unprompted arc + pull-out pop (trace Drive19 shake/pull-out).**
   Slide-around arced **90° at a standstill** backed to a long
   wall (shake clamp never bound, rollWall .033 vs >.05) and
   unwound at 3 rad/s × 6.3 m = **18.61 m/s** (bound 3.4).
   Fix: standstill slide only for small clearing arcs (≤.55 rad;
   big arc = pull-in+lift, centred), player motion measured from
   actual target displacement (callers may pass speed=0 while
   moving), deflect unwind tangential-capped at pullOutSpeed
   (+ hero-turn allowance). After: deflect 0°, roll .067,
   pull-out **3.11 m/s**.
3. **Drive71 deferral broke trace transient clearance** (not run
   by lane08): endpoint-clear cap deferral left a spawn lens
   beyond a wall ~0.4 s (shake/pull-in worst **-6.84 m**, reverse
   swing -.262). Fix: first-frame/teleport cap engages uncapped
   with zero slack (oblique-face slack was worth .118 m vs .13
   bound at bearing 150). Trace camera scenarios now: shake
   wall/circle/corner worst .120, pull-in .136, close .086,
   reverse swing .303 — all inside bounds.
4. **Jump bad = pose snaps + camera thump, not the arc.**
   Measured full jump: apex **0.717 m**, air **0.650 s**, landing
   **4.35 m/s** (tap .414 m/.450 s, carry .482, crouch .459) —
   kept (clears .64 crate by design). But pitch snapped
   **13.3°/frame** at takeoff and squash **.725 in one frame**
   at touchdown; lens also took a vehicle-style thump dip on
   every landing. Fix: eased pose channels in heroActions
   (pitch step 2.3°/frame), squash envelope ramps over .12 s
   (`squashEased`, step .157, peak .72; `squash` armed-peak
   semantics kept), main renders eased landW, chase auto-thump
   gated off for on-foot drops <1.1 m (roof falls still thump).
   Jump lens: rise .394 m partial follow, dip .003, frame .031.

## Tests

- New `src/camera/drive72CameraJump.test.ts` (wired after
  drive71Camera): **11/11 PASS** (bridge walk/edge/turn,
  fence vs wall, overhead sign, standstill wall, pull-out,
  jump apex/air/landing/pose/lens).
- chase, drive70Camera, drive71Camera, views, speedFeel,
  dialogue (162), heroActions, jump, colliders, main-glue
  (125): PASS. dead-code-gate PASS (210 files). `tsc --noEmit`
  PASS (integrator node_modules via scratch symlink, removed).
- Regressions caught+fixed while tuning: unwind cap vs 1.5
  rad/s turn (Drive70), walk-past speed=0 caller, hand-built
  jump-state pose fallback, standstill-arc vs reverse-swing
  clearance.
- Full trace: **GATE0 TRACE FAIL 1** (was 3 on base, 6 with
  raw Drive71 patch) — only Drive17 yaw-cliff remains, which
  is the steering lane's pre-existing defect, untouched here.
  entryPath.test cannot run in archive scratch (no `three`),
  identical on pristine.
- `PATCH.diff` (7 files incl. Drive71 lane08): `git apply` on
  pristine `4c17247` archive → tree identical to scratch,
  drive72 test re-run PASS there.

## Owed / risks for integrator + Ratin

- Feel verdict in real Chrome: bridge walk/turn, beside
  cycle/fence (camera now stays — hero lower body may be
  briefly occluded by low geometry, GTA-normal), standstill
  backed to wall (centred top-down pull-in, no sideways arc),
  jump pose/landing.
- Interior glide unchanged (walls tall, still occlude);
  doorway camera not retested beyond existing suites.
- Sightline margin .18 m: a 1.3–1.5 m obstacle (auto/sedan
  roof, high fence) still pulls the lens — judge visually.
