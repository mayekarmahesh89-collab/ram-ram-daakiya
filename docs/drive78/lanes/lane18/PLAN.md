# Drive78 wave2 lane18 — Drift / GTA controls

Base: f62b966 `drive75/repo` (read-only, do not modify). Work only in this lane.
Gate0 UNPASSED. Opus NOT run. No panel, no GitHub.

## Ratin verdict (2026-12-23 20:47)
- Drift unrealistic, keeps circling; weight / speed / pressure should govern.
- Space brake while turning (W+A+Space) not drifting — controls exactly GTA-like.

## GTA reference (target behaviour)
In GTA: hold W (throttle) + A/D (steer) + Space (handbrake) at speed =>
rear breaks loose, nose rotates into turn (beta builds ~20-40deg), car
slides on a tightening-then-widening arc; releasing Space or counter-steer
recovers; holding everything does NOT spin forever in a tight circle —
speed bleeds off under handbrake scrub, yaw-rate decays with speed, radius
grows / car straightens or stops. A+Space without W: sharper rotation,
faster speed bleed (no drive force sustaining slide). Coast A (no Space):
grip turn, small beta, larger radius at same speed, speed largely kept.

## Measure first (before any fix)
Per car (pickup, sedan, hatchback if present, truck/lorry, auto, tractor
as low-driftGain control): from steady 30 and 50 km/h, full steer A:
  1. W+A+Space   2. A+Space (no throttle)   3. A coast (no W, no Space)
Record over 3s at 60Hz sim step: beta (deg, peak + at 1/2/3s), yaw-rate
(deg/s peak/mean late), path radius (v/yawRate, and fitted), speed
retained, heading change total (circling check: >270deg in 3s = spin loop).
Write probe as throwaway script in lane, run against cloned vehicles.ts.

## Diagnose hypotheses to verify in code
- Handbrake gated off / cancelled when throttle held (W cancels Space),
  or drive force re-grips rear so beta never builds under W.
- Drift latch / yaw target independent of speed & mass => constant
  yaw-rate circling, no scrub decay.
- Steering lock / yaw cap interaction at 30/50.

## Fix (minimal, in vehicles.ts only if possible)
- W+A+Space must initiate: handbrake rear-mu drop applies regardless of
  throttle; throttle sustains but does not cancel rear slip.
- Govern by weight/speed/pressure: yaw-rate target & beta cap scale with
  speed (decay as speed bleeds), vehicle mass/driftGain; handbrake scrub
  decelerates so a held drift decays (radius grows, beta falls) instead
  of perpetual circling. No free spin: heading change bounded by speed loss.
- Preserve: burnout (W+S standstill), normal steering grip, trace pins.

## Pin
New test `drive78Drift.test.ts`: per car at 30/50, W+A+Space beta peak in
controlled band, > coast beta; yaw-rate late < early (decay); heading
change in 3s < circling threshold; speed bleeds; A+Space rotates >= W+A+Space
early but bleeds faster; coast beta small. Add to package.json test chain
only if pattern requires (check dead-code gate).
Run targeted: burnout, steering-*, trace (+ new). tsc if feasible.
Scratch commit in lane clone, PATCH.diff (vs f62b966), REPORT.md with
before/after table. NO panel/GitHub/label change.
