# Drive70 lane05 — truck/pickup/sedan accel (scratch only)

Base: `hidden_files/drive35/integrator/repo` @ `efeb533` copied to
`drive70/lane05-truck/rebuild/`. Shared HEAD moved to `16ff92a` then
`ed24fe4` (Drive69 integrated) during the lane; PATCH.diff was
regenerated and apply-verified against `ed24fe4` (4 hunks:
vehicles, trace anchor, package, new test; files identical
after apply). Shared repo/panel never edited. Headless != feel;
Gate0 UNPASSED; Opus 5.5 NOT run.

## Overlap check (not duplicated)
- Drive68 lane05: big-truck gearAccel/PEDAL_EXP/OFFROAD/burnout —
  integrated, anchors still hold (0-60 9.62, donut 58.0°/s).
- Drive69 lane04: lorry pass + burnout gripK shoulder + reverse
  bank feedforward — integrated in 16ff92a during this lane, not
  re-done. Its gripK change is in the patch base.
- Drive67 truckTapGear: feather duty .7-.9 gear hunt. This lane
  is the opposite end: low-duty tap-W.

## Diagnosis (measured before, 60 Hz headless, flat tarmac)
Full-W is healthy: truck 0-40/0-60 5.42/9.62s top 62, pickup
4.08/7.25 top ~159 (0-80 11.23, 0-100 16.85), sedan 4.30/7.47
top 132 (0-80 11.73); burnout/donut/launch all at Drive68 levels
(sedan donut 47.2°/s is the tamest, noted below).

Worst remaining defect: **tap-W modulation is dead below duty .5**.
Keyboard W is binary, so tapping is how speed is modulated, but
pedal dumped at tau .065 in every off-phase and engine braking
ate each burst:
- duty 1/3, 0.5 s period: truck equilibrates at **10 km/h in
  gear 1 forever** (never reaches 30 in 60 s); pickup 29.7 s,
  sedan 34.2 s to 30 km/h.
- Analog thr.33 for comparison cruises at 62/75/66 km/h @60 s.
- Duty .5 tap 0-30 was 11.2/10.3/11.7 s vs analog .5 ~6.6/6.5/7.0.

## Change (`rebuild/src/sim/vehicles.ts` only, +test/package)
Tap-W duty bridge, mirroring the DRIVE15 S-brake tap-duty
estimator: when the last >=3 ended W bursts form a regular
rhythm (period .2-.7 s, spacing spread <35%, duty .18-.65) and
the current off-phase is within 1.15 periods of the last burst
end, pedal target holds at `duty*.45` instead of 0. Excluded:
braking/reverse input, speed-triggered feather bursts
(duty .7-.9), cycle (separate pedal path). Bridge expires one
period after the last burst, so a real lift-off still coasts.
Factor .45 measured: .8 overshot analog (pickup duty.33 cruise
92 vs analog 75 km/h) because on-phase pedal surges to 1.

## After (measured, tap 0.5 s period vs analog same duty)
| cell | before tap | after tap | analog |
|---|---|---|---|
| truck duty.33 0-30 / kmh@60 | never (10) | **11.2 s / 62** | 9.4 s / 62 |
| pickup duty.33 0-30 / kmh@60 | 29.7 s / 42 | **11.6 s / 71** | 10.6 s / 75 |
| sedan duty.33 0-30 / kmh@60 | 34.2 s / 39 | **13.1 s / 64** | 12.0 s / 66 |
| truck duty.25 0-30 | never | **16.6 s** | 14.7 s |
| pickup duty.5 0-30 | 10.3 s | **6.6 s** | 6.5 s |
| sedan duty.5 0-30 | 11.7 s | **7.1 s** | 7.0 s |
| lift-off after tap cruise (5 s) | — | truck 55→46, pickup 52→45, sedan 49→44 (bridge expires) | — |
| full-W 0-60 anchors | 9.62/7.25/7.47 | unchanged | — |

## Tests
- New `src/sim/drive70TapPedal.test.ts` (24 cells, registered in
  package.json): tap-vs-analog parity duty .25/.33/.5 x
  truck/pickup/sedan, bridge expiry, full-W anchors. ALL PASS
  on both efeb533 scratch and ed24fe4 verify tree.
- Regression PASS: burnout, drive68Truck, truckThrill,
  truckTorque, brakeFadeGears, stall. GATE0 TRACE PASS on the
  ed24fe4 verify tree (one stale anchor updated honestly:
  pickup cruise duty.3 42->47kmh, bound <46-><50, spread
  47 vs 70 still graded — see trace.test.ts comment).
- `truckTapGear.test.ts`: 2 FAIL (full-W shifts cell, feather-50
  kickdown drop .47 s) — **identical on pristine 16ff92a**,
  pre-existing Drive69-integration breakage, not this patch.
  Integrator: that test needs re-anchoring regardless.

## Not done / unverified
- Feel judged only in Ratin's Chrome. Tap rhythm in real play
  is speed-triggered feathering as much as fixed duty; bridge
  only engages on regular rhythm by design.
- Sedan donut still tamest (47.2°/s, centre 2.17 m vs truck
  58.0/1.11, pickup 56.8/1.34) — next candidate, not touched
  to keep this patch single-defect.
- Pickup/sedan analog part-throttle still soft (thr.4 0-30
  8.42/9.28 s vs truck 8.00, PEDAL_EXP 1.15) — tap parity now
  inherits that; a PEDAL_EXP pass is a separate call.
- Probe scripts `probe*.mjs` in lane dir are scratch evidence,
  not part of PATCH.diff. `verify/`+`base/` are apply-check
  trees against ed24fe4.
