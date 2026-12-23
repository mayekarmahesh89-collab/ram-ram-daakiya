# Drive78 lane02 — bike turn-in transient

Base: clean Drive75 f62b966 at hidden_files/drive75/repo (read-only).
Work only in this lane dir. No panel/GitHub/purchases/label bump.
Gate0 UNPASSED; headless != feel; Opus NOT run.

## Problem (Drive76 tester)
Bike held W+A from 39.7 km/h: first-1.0s arc radius 33.7 m, speed
climbs to 44, latG .649; settled coast 21.2 m latG .771; steady
trace 18.9 m. Settled ceiling is fine — the TRANSIENT is wide:
stacked lags (steer attack tau, yaw/lean build, driveBoost /
lat-g floor engagement reading filtered state) plus throttle
speed climb widening R=v^2/(lat*g) during the first second.

## Plan
1. Clone --shared base to lane02/repo, symlink rebuild/node_modules.
2. Measure BEFORE with a sim probe replicating tester protocol:
   settle straight at ~39.7 km/h W held (pedal/gear warm), then
   W+A held; arc R over first 1.0 s = path length / |dHeading|,
   also 0-0.5s, 0.5-1.0s, speed/latG/yaw/steer traces; coast
   variant and settled (4s held-speed) reference. Identify which
   lag dominates (steer state vs delta vs yaw vs speed climb).
3. Fix transient only, bike-gated, village band: candidates in
   order of least settled disturbance —
   a. steer attack: bike fresh-press attack softening / tau cut
      gated so tap grading + duty gates survive;
   b. lat-g feedforward: deltaDemand floor anticipates target
      lat during turn-in (steer-rate / steer-target feedforward)
      instead of waiting for ayPrev/yaw to build;
   c. throttle climb: longitudinal demand trimmed while lat
      demand is building (friction-circle honesty: W+A should
      not gain 4+ km/h in the first second of full lock) —
      only if (a)/(b) insufficient, and never a settled cut.
   Settled ceiling (drive73BikeLatG bands), loose/highway/fleet
   must stay in existing pins, unwaived.
4. Regression test src/sim/drive78BikeTurnIn.test.ts pinning
   first-second arc R materially < 33.7 m (target <= ~26 m)
   under tester protocol + settled/coast sanity + no beta flip;
   register once in package.json test chain.
5. Targeted tests: new test, drive73BikeLatG, steering-lock/
   power/margin/loose, curvePhysics, trace (if time), tsc.
6. Commit scratch in lane repo; PATCH.diff vs f62b966; REPORT.md
   worst-first with before/after numbers.
