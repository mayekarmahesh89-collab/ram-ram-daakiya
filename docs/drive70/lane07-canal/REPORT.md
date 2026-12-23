# Drive70 lane07-canal — bank-edge reverse-out trap (straddle)

Base: repo HEAD `efeb533`, `rebuild/` copied via `git archive` into scratch
only. Shared repo/panel never edited. Gate0 UNPASSED; headless != feel.
Opus 5.5 NOT run. (Shared HEAD moved to `ed24fe4` during the lane —
Drive69 integrator; see conflict note.)

## Scripted traversal (faithful main.ts wiring)

Harness: grade ±2.2/4.4 (main.ts), lagged per-tyre surfaces, ruts, bleed
clamp, 3 s brake dwell. Canal x=30 (centre depth .65 m, mud .12),
ford x=-40, fields sarson #0 / flooded #2. Tractor/truck/scooter:
centre fwd/rev, bank edge nose-out fwd + nose-in reverse-out at offsets
2.2/2.6/3.0/3.4 m both banks, canal cross both directions entry
0/5/10/20 km/h, ford, farm entry/exit fwd+rev, flooded entry/exit.
Raw: `probe2-before-compact.txt` / `probe2-after-compact.txt`.

Healthy already: canal cross both ways tractor 7.0/6.7 s, truck
4.3/4.2 s from rest; scooter ford 5.3 s, sarson farm entry 5.2 s,
centre/flooded-farm scooter stalled/bogged (push class, by contract);
tractor/truck farm entry 6.3/4.4 s, reverse exit 11.6/7.7 s, flooded
exit 5.6/5.1 s.

## Worst defect: bank edge was a worse trap than canal centre

Nose-in, full S reverse-out (escape = depth ≤.02, >3 m):

| case | before | after |
|---|---|---|
| tractor off 2.2 / 2.6 / 3.0 | **never in 25 s** (net ~0.1 m, −0.2 km/h) | 15.0 / 14.7 / 16.9 s |
| truck off 2.2 / 2.6 / 3.0 | 21.8 / 21.9 / 23.6 s | 17.5 / 18.5 / 20.9 s |
| truck dry off 3.4 | **never in 25 s** | 24.9 s |
| tractor centre rev | 33.8 s | 13.4 s (fwd 9.9) |
| truck centre rev | 17.2 s | 14.5 s (fwd 7.9) |
| gentle rev −.5 edge | bogs, rolls back 2.7–3.0 m, depth .61–.64 | unchanged (torque required) |

Both banks symmetric. Root causes:
1. Reverse PD demand capped force at gain×revCap (tractor 1.6×1.67 =
   2.67 m/s²) however large `revA×claw` grew; at bank grade −24…−28%
   (gradeA −2.4…−2.5) it equilibrated at −0.2 km/h forever. No gravity
   feedforward reversing uphill (forward has grade reserves).
2. Claw/seal rut bite priced per-tyre by `siltK[i]`: nose-in puts the
   driven rear on firm bank (mud 0) → gripScale exactly 1, no rut bite
   on the axle that must climb, while front sits in silt.

## Fix (4 files, PATCH.diff)

- `src/sim/vehicles.ts` — reverse demand (engagement + geared branches)
  += `min(gradeA,0)·|thr|^1.12` feedforward: full S can saturate at
  `revA·revK`; patch grip/suction/stall still decide; gentle S and
  flat/downhill reverse ~unchanged.
- `src/sim/water.ts` — seal/claw grip bite factor floors at vehicle silt
  fraction `max(siltK[i], siltMean)`; uniform cells and ford/clay/light
  (siltMean≈0) bit-identical; shear collapse stays per-tyre.
- `src/sim/drive70CanalBank.test.ts` (new, wired into `package.json`):
  18 pins — centre/edge both banks, gentle bog, cross both ways, farm
  entry/reverse-exit/flooded-exit, scooter ford/farm/stuck contract.

## Tests run (scratch)

- NEW `drive70CanalBank` 18/18 PASS
- `canalTorque`, `canalTraverse`, `water`, `water-escape`,
  `gate0-water-brake`, `truckTorque`, `drive65SuspensionCanal`, `stall`,
  `recovery` (79), `burnout`, `obstacle`, `rockBump`, `truckThrill` — PASS
- `trace` — 710 PASS, exit 0; `dead-code-gate` PASS (196 files)
- `drive68CanalReverse` — 1 FAIL (sustained truck wading 9.2 > 8.5 km/h
  pin) **identical on pristine efeb533**, pre-existing, not this lane.

## Patch verification / integrator notes

`PATCH.diff` (4 files, 168 lines, `a/rebuild/…`): `git apply --check` +
apply on fresh `git archive efeb533` → tree identical to scratch
(`diff -rq` clean). Against current shared `ed24fe4` it conflicts in
`package.json` (test-chain union, expected) and `vehicles.ts` line
offset (Drive69 limiter additions; demand lines semantically unchanged —
hand-merge the two demand hunks).

Remaining known: nose-out forward from bank edge still rolls back
1.6–2.35 m into depth ~.64 before clawing out (tractor 9.4 s, truck
10.5–12.1 s); scooter nose-out from dry off 3.4 rolls back 2.53 m and
stalls in centre (light-class push contract, but ugly). Forward
hill-hold/claw dead-time is the next lane's candidate. Headless only;
reverse-climb feel/spray unverified in Chrome.
