# Drive77 integrator — PLAN (plan-first, awaiting execution-risk go-ahead)

Status: BLOCKED before any repo execution. A system execution-risk
check flagged the workspace content listed for this task; per that
notice, do not apply/build/test/run git or package commands inside
it until the user explicitly says to go ahead after the warning.
No patch applied, no build/test/bundle run, no panel/GitHub edits.
Gate0 UNPASSED until Ratin drives real Chrome; headless != feel.
Opus 5.5 NOT run.

## Intended base and inputs (from plain-text reports only)
- Base: Drive75 scratch commit f62b966, label Drive75+walkfix
  (hidden_files/drive75/REPORT.md).
- Canal: hidden_files/drive76/canal/PATCH.diff vs f62b966, lane07
  alone, full npm rc0 there (143 cmds), package.json hand-merge
  already in patch (drive71CanalReverse appended once).
- Tester findings (hidden_files/drive76/tester/REPORT.md):
  1. Bike W+A turn-in wide first second: radius 33.7m, speed
     39.7->44 km/h, latG 0.649; settled coast 21.2m / latG 0.771;
     steady trace W R40 = 18.9m. Cause hypothesis: steer ramp +
     throttle climb widen transient.
  2. Haveli E-exit works (lands (-2,42.1)) but default camera
     high/top-down, hero cropped bottom-left corner.

## Plan once go-ahead is given
1. Copy Drive75 repo to hidden_files/drive77/repo (scratch only);
   verify clean at f62b966; never touch panel/GitHub.
2. Apply canal PATCH.diff; resolve only expected package.json
   test-chain conflict if any, keeping every command, canal test
   registered exactly once.
3. Bike turn-in: measure transient first (held W+A from ~40 km/h,
   radius/latG/steer over first 1.0 sim-s vs settled). Fix the
   transient, not the settled ceiling: candidates in order —
   faster initial steer ramp for bike at speed, throttle-climb
   damping while steer is ramping / lat-g saturating, earlier
   lat-g feedforward. Keep steady-state pins (R40 18.9m class,
   coast ~21m) and all steering/bike tests unwaived; add a
   regression test pinning first-second radius materially below
   33.7m (target near settled, exact pin from measured fix).
4. Haveli E-exit camera: on exit, reframe default camera behind/
   above hero at normal chase distance/height (no top-down crop),
   hero centred; add/extend camera test asserting hero in frame
   (projected centre offset + distance) after E-exit; verify
   entry/interior camera unchanged.
5. Label Drive77+walkfix (hud BUILD_LABEL + regression guard).
6. Verify: tsc, targeted (canal matrix, bike/steering, haveli/
   houseEnter, camera, label guard), then ONE uninterrupted full
   npm test rc0, npm run build rc0, zero-fetch bundle
   panel-drive77.html with sha256/size/GLB count in REPORT.md.
7. REPORT.md worst-first: residuals, Gate0 unpassed, feel/FPS/
   sound unverified, parent installs panel.

## Blocker / decision needed
Explicit user go-ahead to process the flagged workspace content
(apply patch, run git/npm/build in the scratch repo) despite the
execution-risk warning — or an alternative clean source to work
from. Prior blanket local approval predates this specific warning,
so it was not treated as overriding it.
