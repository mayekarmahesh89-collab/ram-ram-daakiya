# Drive71 lane05 — truck gear/kickdown + lorry clay tradeoff (scratch only)

Base `drive35/integrator/repo` @ `3063467` (shared HEAD moved to
`4c17247` during lane; our 3 files unchanged there, PATCH.diff
apply-verified, files identical after apply). Shared repo/panel
never edited. Headless != feel; Gate0 UNPASSED; Opus 5.5 NOT run.

## 1. Truck kickdown drop .47 -> .30 (pin re-tightened)

Diagnosis (measured, feather cruise 30/40/50, floor it):
drop was .30/.42/.47s = exactly the feather burst lengths
(.40/.42/.47s); fast gate inhibited, discriminated gate follows
burst length. Bursts lengthened because Drive64/68 raised truck
gearAccel 4th to 1.70, equal to converter `capDrive` truck 1.70:
estDrive >= capDrive, so converter unlock was dead in 4th
(convBoost = 1.00 through feather 30/40) and weak in 5th (1.36).

Change (`vehicles.ts`, 3 lines):
- truck capDrive 1.70 -> 2.10 (net surge ~2.2 < 2.5 gate;
  1.95 and 2.25 measured worse, phase/disc interaction)
- convDelay feather .08 -> .03 (fixed-duty .16 kept)
- overshoot margin predictedEnd+.16 -> +.10 (still requires
  kmh >= endP75+.04, past the feather lift band; +.04 was
  rejected Drive15, +.10 measured hunt-free below)

After: truckTapGear cells .30/.30/.30s; pin re-tightened
.50 -> .35 in truckTapGear.test.ts. Phase sweep (floor at every
feather-cycle phase, W-off decisions only): before med
.33/.42/.47 max .43/.45/.50 -> after med .38/.37/.35 max
.38/.40/.40 (30 median slightly worse, 40/50 recovered; no
phase exceeds .40). Feather cruise gear/duty/no-hunt and
full-W 0-60 9.62/4 shifts unchanged.

## 2. Lorry johad-clay vs gear1 tradeoff

Gear1 stays 1.90: johad clay demand = gearAccel[0] in the
escape harness, so the matrix is bit-identical (lorry johad-
moving escaped s=12.0, johad-stop stuck, verified). Thrill
recovered where clay never sees it: 2nd/3rd 1.85/1.48 ->
1.88/1.58 (monotonic box kept; 1.95 2nd was faster but
non-monotonic vs gear1).

| lorry | before [1.90,1.85,1.48] | after [1.90,1.88,1.58] | 2.15-gear1 (clay-bogged) |
|---|---|---|---|
| 0-40 | 7.18 | **6.95** | 6.92 |
| 0-60 | 13.25 | **12.98** | 12.98 |
| thr.4 0-30 | 10.87 | **10.47** | 10.57 |
| crop 0-30 | 7.67 | **7.37** | 7.35 |

## Tests
- New `drive71TruckGear.test.ts` (registered in package.json):
  kickdown phase med/max, lorry gear1 pin + accel, donut
  anchors truck/lorry/sedan. ALL PASS.
- Regression ALL PASS: truckTapGear (pin .35), drive69Truck,
  drive68Truck, burnout, truckThrill, truckTorque,
  brakeFadeGears, drive70TapPedal, water-escape (lorry matrix
  above).
- trace.test: 706 PASS, 3 FAIL (Drive17 yaw cliff, Drive19
  shake, Drive19 pull-out) — identical 706/3 on pristine base
  HEAD, pre-existing, not this patch.

## Not done / unverified
- Feel only in Ratin's Chrome. Sedan donut still tamest
  (Drive70 note, untouched). Lorry launch peak (gear1) still
  capped by clay; recovery is 14kmh+, by design.
- Probe scripts + trace.log + verify/ in lane dir are scratch
  evidence, not part of PATCH.diff (4 files).
