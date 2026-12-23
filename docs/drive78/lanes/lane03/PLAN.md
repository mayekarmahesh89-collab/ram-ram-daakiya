# Drive78 lane03 — camera: bridge mode-flip + haveli E-exit reframe

Base: f62b966 at drive75/repo (read-only). Work only in this lane dir.
Gate0 UNPASSED; headless != feel; Opus NOT run. No panel/GitHub/purchases/label.

## Complaints
(a) Ratin: camera changes automatically walking on bridge; glitchy angles near vehicles.
(b) Drive76 tester: haveli E-exit camera high top-down, hero cropped bottom-left.

## Plan
1. Clone --shared base to lane03/repo, symlink rebuild/node_modules from base.
2. Diagnose rebuild/src/camera/{chase,views}.ts + main.ts camera wiring +
   world/dakghar.ts interior lens/exit (clampInteriorCamera/stepInteriorLens/
   interiorExitTarget) — where mode is decided, where occlusion pull-in /
   interior clamp can flip frame-to-frame, and what state survives E-exit
   (yaw/pitch/dist, interior lens height, look target).
   Prior art: Drive72 height-aware occlusion already fixed parapet collapse
   in chase.ts; verify what remains (threshold chatter near vehicles /
   bridge edge, smoothing absence, exit leaving high pitch).
3. Reproduce numerically in a scratch probe before fixing: bridge walk
   (centre/edge/turn, near-vehicle occluder) sampling cam pos/look/mode per
   frame; haveli interior->exit transition sampling hero NDC-ish framing
   (project hero head/feet with camera basis) + pitch/height.
4. Fix minimally, in camera module(s) + only the main.ts wiring needed:
   - Mode-switch hysteresis: enter/exit thresholds differ + dwell/min-hold
     so a boundary (parapet/vehicle occluder, interior/exterior) cannot
     flip every frame; smooth (rate-limited / critically damped) pull-in
     and pitch/height recovery instead of snaps.
   - Haveli E-exit: reframe behind hero — reset/blend yaw to hero facing,
     pitch/dist to normal walk framing, look target on hero, so hero is
     centred/lower-centre, not cropped bottom-left under a top-down lens.
   Keep vehicle chase/driving feel, dialogue, views untouched except shared
   hysteresis helper if genuinely shared.
5. Tests: new src/camera/drive78Camera.test.ts (wire into package.json test
   chain) asserting: (i) bridge walk sequence: zero mode flips, bounded
   per-frame cam step/pitch change, hero in frame; (ii) near-vehicle
   occluder pass: no flip-flop; (iii) haveli exit: hero head+feet inside
   frame margins, pitch not top-down, camera behind hero. Must fail on
   base behaviour where feasible (note if a sub-assert already passes).
6. Run targeted camera tests (new + chase/views/drive70/71/72/dialogue/
   speedFeel) + tsc. Scratch commit in lane repo, PATCH.diff vs f62b966,
   REPORT.md worst-first with honest unverified list (real Chrome feel,
   actual bridge/haveli geometry vs synthetic occluders, FPS).
