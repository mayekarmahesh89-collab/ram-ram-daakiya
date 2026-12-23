# Drive70 lane02-horse — rider/saddle sync (scratch only)

Base: `rebuild/` via `git archive efeb533` (Drive68 integrator).
Shared repo/panel never edited. No purchases/downloads/push.
Gate0 UNPASSED; headless ≠ feel; Opus 5.5 has not run.

## Overlap check
- Drive68 lane03 (refusal/clip/knock/dust) is already integrated in
  efeb533 (`jumpRefused` present) — not duplicated.
- Drive69 lane06 baad fences are NOT in efeb533 (no `baadFences.ts`)
  — untouched here; this patch does not conflict with it (different
  files except none: lane06 touches testLoop/package.json/new files).

## Worst remaining defect found (measured, phase sweep 2000 pts)
The barrel's vertical motion (support-leg drop + gallop suspension
lift, inline in `writeMatrices`) and the rider's bob (`riderBob`,
independent sine) were two unrelated oscillators, and rein/stirrup
IK targets followed the *rider* bob instead of the tack:

| speed | horse bob | seat gap over saddle | feet vs stirrup tread |
|---|---|---|---|
| 3.2 trot | −1.8..0 cm | −0.7..3.0 cm | −1.7..2.0 cm |
| 6.5 canter | −1.8..2.9 cm | −1.0..8.1 cm | −4.5..4.6 cm |
| 16.67 (60 km/h) | −1.8..9.0 cm | **4.5..18.5 cm** | **−7.5..6.5 cm** |

At gallop the soles visibly left/sank through the stirrups every
stride and the two-point seat pumped 14 cm against the saddle —
rider detached from horse, exactly the "joke" read. 60 km/h,
cadence/no-skate, jump arc, refusal law all verified already-good
by Drive68/69 reports and left numerically unchanged.

## Change (PATCH.diff, 4 files)
- `src/world/animals.ts`: extracted `horseBodyBob(spd, phase, breath)`
  pure export (exact inline math: support drop ≤18 mm, suspension
  lift ≤90 mm >4.5 m/s, idle breath); `writeMatrices` uses it;
  `rideStep` returns `bodyBob` at the rider's phase/speed.
- `src/world/horseRide.ts`: `riderBob(..., saddleBob)` — bob is now
  saddle motion + *relative* seat rock (canter ±4.5→±1.8 cm, gallop
  ±7.5→±2.2 cm, walk ±1.2→±0.6 cm; trot posting unchanged, posting
  is relative motion). Jump/landing envelopes unchanged.
- `src/main.ts`: `ridePose.bodyBob` threaded through; pelvis uses
  saddle+relative, rein/stirrup IK targets use `bodyBob` (tack-fixed).
- `src/world/horseRide.test.ts`: +7 checks (seat-gap bounds per gait,
  gallop two-point steadiness, saddle-bob shape).

## Measured after (same sweep, in test output)
Seat gap: walk −0.6..0.6, trot −0.7..2.8 (posting), canter
1.7..5.3, 10 m/s 7.0..10.8, gallop **9.8..14.2 cm** (steady
two-point, was 4.5..18.5). Feet vs stirrup: 0 by construction at
matched phase (targets and tread share `bodyBob`).

## Tests (scratch, node --experimental-strip-types)
- `horseRide.test.ts` all ok (incl. new Drive70 checks; lane15
  rein/stirrup reach pins unchanged — bob cancels in the model).
- `animals.test.ts` ALL PASS. `tsc --noEmit` clean.
- PATCH.diff `git apply`-verified on pristine efeb533 `rebuild/src`,
  result byte-identical to scratch `src/`.

## Risks / owed
- Residual phase skew: `ridePose.phase/bodyBob` come from rideStep,
  rendered barrel phase advances once more in `animals.step(dt)`
  (~0.23 rad at gallop/60 fps ⇒ ≤~2 cm transient foot error, was
  7.5 cm). Fixing fully needs a post-step pose refresh in main —
  left for integrator to judge against other lanes' main.ts churn.
- Mount/dismount still teleport (noted since Drive68); swing-up
  animation is the next ride defect, deliberately not bundled here.
- Visual judgement owed in Ratin's real Chrome; magnitudes of the
  relative rock (±2.2 cm gallop) are unjudged numbers.
