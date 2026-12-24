# Drive82 lane09 — accel/gear1 lever + accepts

Gate0 UNPASSED until Ratin drives in real Chrome; headless != feel/FPS/sound.
Opus/Grok/Gemini NOT run. No panel/GitHub/label. Integrator tree untouched
(it had moved to a88efae + dirty vehicles.ts at spawn — re-apply-check
PATCH.diff at freeze). Base: lane04 scratch (48ee6ea + lane04 anchor patch),
vehicles.ts sha256 38f548f0…73ef verified. Baseline probe reproduced lane04
table exactly (all 13 classes) before variant deltas were trusted.

## Worst first

1. **The lever cannot fix gear-1 duration — slew is not the cause.**
   Bound test slew=99 (no limit at all) for lorry/truck/auto: gear1
   duration auto 4.30->4.28s, lorry 2.38->2.35, truck 2.02->1.97;
   0-20 gains max lorry -0.07, truck -0.08, auto -0.01. Gear-1 duration
   is gearing + gearAccel (auto gear1 top 24 km/h @1.55 m/s2, bus 18
   @1.55, lorry 16 @1.90 johad-capped, sedan 28 @3.00). If Ratin still
   says "1st gear slow" after driving, the fix is a gearTops/gearAccel
   retune lane with its own pin accepts — not this lever. Auto 4.30s /
   bus 3.22s in 1st remain exactly as lane04 left them.
2. **Variant A (LAUNCH_BITE slew-exempt) is a fleet jerk cost for no
   target gain — rejected, saved as PATCH-alt.diff.** 0-20 lorry
   3.20->3.20, truck 2.50->2.48, auto 3.53->3.52; gear1 -0.01/-0.02/
   -0.00; launch jerk +0.5..+1.3 fleet-wide (pickup 12.0->12.8 over its
   12.5 cap, bike 10.9->12.0 over 11.5). Bite share is too small and
   fades too early (60% of gear1 top) for exemption to matter.
3. **Variant B-strong (slew lorry 10/truck 11/auto 9.5) breaks pins —
   rejected.** drive79Accel jerk caps FAIL x3 (10.5>9.5, 11.9>11,
   10.5>9.5) + truck 0-60 anchor FAIL (9.40 vs 9.47±.05), for 0-20
   gains -0.03/-0.05/-0.01. Numbers in probe-variantB.txt; applying it
   needs explicit jerk-cap raises (ACCEPTS B2).
4. **PATCH.diff = variant B-mild (slew +1.0: lorry 7.5->8.5, truck
   8.5->9.5, auto 7->8) is prep, not a feel fix.** It buys tip-in shove
   only: 0-20 -0.02/-0.02/-0.01, gear1 -0.01/-0.02/-0.00, peak
   unchanged, launch jerk +1.0 each (headroom vs caps halves), truck
   0-60 anchor headroom shrinks to 0.01s. Apply only on explicit
   accept (ACCEPTS B1); rejecting it loses almost nothing headless.
5. **All lane04 anchor/fence accepts still owed** — restated line-by-line
   in ACCEPTS.md §A (w27b 0.85 vs ≤0.7 contract, w05 0.90 vs ≤0.70,
   M/I/A anchors, gear1 +.10 + four ceilings). This lane rebased
   nothing; PATCH/PATCH-alt contain zero test edits.
6. Unchanged lane04 debts: bus 0-60 17.43, ptruck 14.42; grass/crop
   crawl auto/bus/scooter; shift-cut jerk truck 36.5/bike 23.9/lorry
   18.7 m/s3; part-throttle (thr.5) numbers bit-identical under both
   variants (slew already x2.4 there — probe PART rows unchanged).

## Before/after (full-W pucca dt 1/60; probe-*.txt)

| id | metric | base | A bite-exempt | B-mild PATCH | B-strong (rej) | slew99 bound |
|---|---|---|---|---|---|---|
| lorry | 0-20 / 0-60 / gear1 / jerkL | 3.20/11.13/2.38/8.1 | 3.20/11.12/2.37/9.1 | 3.18/11.10/2.37/9.1 | 3.17/11.08/2.37/10.5 | 3.13/11.05/2.35/10.6 |
| truck | 0-20 / 0-60 / gear1 / jerkL | 2.50/9.47/2.02/9.4 | 2.48/9.45/2.00/10.7 | 2.48/9.43/2.00/10.4 | 2.45/9.40/1.98/11.9 | 2.42/9.37/1.97/14.7 |
| auto | 0-20 / 0-40 / gear1 / jerkL | 3.53/9.27/4.30/8.0 | 3.52/9.27/4.30/9.0 | 3.52/9.25/4.30/9.0 | 3.52/9.25/4.30/10.5 | 3.52/9.25/4.28/9.4 |
| bus | 0-20 / 0-60 / gear1 | 3.93/17.43/3.22 | 3.93/17.43/3.22 | unchanged | unchanged | unchanged |
| sedan | 0-20 / 0-60 / gear1 / jerkL | 1.88/7.20/2.67/9.3 | 1.87/7.18/2.65/10.5 | unchanged | unchanged | unchanged |
| pickup | 0-20 / 0-60 / gear1 / jerkL | 1.75/7.08/2.12/12.0 | 1.75/7.08/2.10/12.8 | unchanged | unchanged | unchanged |

Peak accel unchanged everywhere (steady-state driveRaw untouched; only
torque rise rate). kmh@1 lorry 6.6->6.7, truck 8.7->8.8, auto 5.5->5.6
(B-mild) — the "basic speed/sound" first second barely moves; rpm frac
@.5/@1 unchanged. Fleet rows for all 13 in probe-baseline/variantA/
variantB-mild.txt.

## Tests (scratch, targeted; NO full npm test — integrator owes it)
- B-mild: drive79Gear1, drive79Accel, drive70TapPedal, truckTorque,
  burnout, drift79 ALL PASS; trace.test.ts GATE0 TRACE PASS 744 PASS
  0 FAIL rc=0 (trace-mildB.log; same count as lane04 combined).
  drive72Speed/drive69Speed PASS under B-strong (unchanged classes +
  lorry/truck/auto only faster; not re-run on mild).
- B-strong: drive79Accel 3 FAIL + drive70TapPedal 1 FAIL (above).
- PATCH.diff + PATCH-alt.diff apply-check clean vs scratch base 2c9946d;
  scratch committed 91b0078 (B-mild). No tsc/bundle/panel/screenshots.

## For integrator / Ratin
Apply PATCH only with ACCEPTS B1 signed; §A accepts owed regardless.
Real gear-1 fix = gearing lane (ACCEPTS C1) if Ratin confirms in Chrome.
Feel of +1.0 jerk tip-in on lorry/truck/auto is Ratin's call, not headless.
