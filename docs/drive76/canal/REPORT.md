# Drive76 canal lane07 ALONE — REPORT (scratch only, plan first: PLAN.md)
Base Drive75 f62b966 -> scratch commit 8818a00 in
hidden_files/drive76/canal/repo. NO panel, NO GitHub (base repo
verified clean f62b966 after). Gate0 UNPASSED; headless != feel.
Opus 5.5 NOT run. Label unchanged Drive75+walkfix (integrator owns
Drive76 label/bundle).

## What: parked Drive71 lane07, alone, vs Drive75
Conditional solo integrate per drive73 parked report §4 — done solo,
not stacked with lane05 truck-gear or anything else.
1. Double grade feedforward: Drive69 truck/lorry vTgt shift
   (grade*g/1.15, throttle-unscaled) removed; Drive70 demand FF
   becomes sole + unscaled (+min(gradeA,0)). Reverse-up equilibrium
   back AT target (was overshoot: truck thr-.5 -10% -5.75 vs -4.6,
   -18% claw -6.88, full-S pinned at rev cap uphill).
2. S-brake creep trap: revArmed heavy vehicles keep R engaged while
   forward creep <.35 m/s (scooter/bike/cycle keep brake-hold);
   front hill-hold supplement in geared reverse while vx>0,
   smooth01(.6,.95,|thr|) — gentle-S bog contract untouched.
Apply: vehicles.ts + new test applied clean (offset-only, hunks
@1280/3751/3796); package.json was the ONLY conflict as predicted,
hand-merged: drive71CanalReverse appended once, 142->143 cmds,
none removed. 3 files, +151/-17. PATCH.diff = vs f62b966.

## Matrix (before AND after, same list; logs matrix-*.log)
BEFORE (f62b966): 21/21 PASS + tsc rc0.
AFTER: 22/22 PASS + tsc rc0 — drive71CanalReverse (new, ALL PASS),
drive70CanalBank, drive68CanalReverse, canalTorque, canalTraverse,
water-escape, water, stall, gate0-water-brake,
drive65SuspensionCanal, recovery 79/0, truckTorque, truckThrill,
drive69Truck, drive68Truck, truckTapGear, burnout, drive72Porch,
trace GATE0 TRACE PASS, brakeFadeGears, steering-loose,
drive72Physics, drive72Speed.
No pin moved, none waived: porch composition (revArmed crawl-R +
hill-hold on veranda) and trace bands both hold on Drive75 base.
Full npm test: rc0, one uninterrupted run, 143 cmds, 9,951 PASS
lines, drive71CanalReverse last ALL PASS (npm-test.log).

## Worst first / residuals (unchanged from lane07, still pinned)
1. Lorry nose-in off2.2/2.6 intake stall-roll to centre remains
   (off2.6 esc 20.1s back 3.34m; intake depth .68-.71 vs centre
   .12 — intake sampling/stall threshold is next candidate).
2. Nose-out forward rollback 1.1-3.2m still worst forward case;
   scooter edge stall (light-class contract); tractor off2.6
   escape slower (19.1s, claw timing vs hold).
3. Headless only: reverse-climb feel/spray/sound unverified;
   Ratin real-Chrome canal reverse-out is the judge. Not panel-
   installed, not bundled, label not bumped — integrator step.
Verdict: lane07 is SAFE to integrate alone onto Drive75 as-is;
no re-measure surprises from Drive72 physics/speed, bike lat-g,
haveli, or parked lane16/10/09 composition.
