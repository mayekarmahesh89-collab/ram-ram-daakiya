# Drive71 lane03-horse-animals — saddle sync actually wired (scratch only)

Base: `rebuild/` via `git archive 3063467`. Shared repo/panel never
edited. No purchases/downloads/push/multiplayer; Quaternius pick
still pending Ratin, procedural clay ceiling unchanged.
Gate0 UNPASSED; headless ≠ feel; Opus 5.5 NOT run.

## Worst remaining defect: Drive70 lane02 only half-integrated

Drive70 lane02 designed `riderBob(..., saddleBob)` + test importing
`horseBodyBob` from animals.ts. At HEAD 3063467 the integrator had
landed only `horseRide.ts` + `horseRide.test.ts`:

- `horseBodyBob` export missing → **horseRide.test.ts crashed at
  HEAD** (`does not provide an export named 'horseBodyBob'`,
  reproduced in scratch before patching).
- `rideStep` returned no `bodyBob`; both `riderBob` call sites in
  main.ts passed no saddleBob (default 0); rein/stirrup IK targets
  followed rider bob, not tack. The barrel moved −1.8..+9.0 cm
  under a rider who never followed it.

Measured baseline (2000-pt phase sweep, exact inline barrel math):

| speed | seat gap over saddle | feet vs stirrup tread |
|---|---|---|
| 3.2 trot | −0.7..3.0 cm | −1.7..2.0 cm |
| 6.5 canter | 1.6..5.7 cm | −1.9..2.2 cm |
| 10 | 4.7..11.4 cm | −4.2..2.5 cm |
| 16.67 (60 km/h) | **4.6..15.2 cm** | **−7.4..3.2 cm** |

Drive70 lane03 (temperament/scrub/stroll) verified present at HEAD
and untouched.

## Change (PATCH.diff, 4 files, paths `rebuild/...`)

- `animals.ts`: `horseBodyBob(spd, phase, breath=.5)` pure export,
  exact former inline writeMatrices math (support drop ≤18 mm,
  suspension lift ≤90 mm >4.5 m/s, idle breath); writeMatrices
  uses it (rendered barrel numerically unchanged); `rideStep`
  returns `bodyBob`; new `rideBodyBobNow(id)` = barrel bob at the
  rendered phase (exact writeMatrices inputs), null unridden.
- `main.ts`: `ridePose.bodyBob` threaded (3 inits + rideStep);
  both `riderBob` sites pass it; rein/stirrup IK targets use
  `bodyBob` (tack-fixed, not rider bob); after `animals.step(dt)`
  the hero group is translated by `rideBodyBobNow − bodyBobUsed`
  (clamped ±15 cm) so pelvis+IK limbs land on the rendered saddle.
- Tests: +4 horseRide checks (mount, bodyBob at rider phase,
  lag/correction, null unridden), +3 main-glue wiring guards.

## Measured after

Seat gap: walk −0.6..0.6, trot −0.7..2.8 (posting), canter
1.7..5.3, 10 m/s 7.0..10.8, gallop **9.8..14.2 cm** steady
two-point (was 4.6..15.2). Feet vs tread: 0 by construction at
matched phase. Steady-gallop frame lag measured **0.00 cm**
(rideStep advances phase, step syncs ridePhase=a.phase) — the
post-step correction is a guard for divergence frames only
(air-crawl phase, herd scrub, 144 Hz no-substep frames), not a
steady-state fix; Drive70's ≤2 cm residual estimate was pessimistic.

## Tests (scratch, node --experimental-strip-types)

- `horseRide.test.ts` all ok, 106 PASS (crashed at HEAD pre-patch).
- `animals.test.ts` ALL PASS. `main-glue.test.ts` 128 checks ok.
- `tsc --noEmit` timed out twice on this VM (>100 s, no errors
  emitted before timeout) — NOT claimed clean.
- PATCH.diff `git apply`-verified on pristine 3063467 extraction,
  result byte-identical to scratch `src/`.

## Risks / owed

- Integrator: this completes Drive70 lane02 — do not re-apply that
  lane's patch on top. main.ts hunks are small but in hot regions
  (ridePose, IK, animals.step); expect textual conflicts with
  other Drive71 lanes touching main.
- Mount/dismount still teleport (noted since Drive68); swing-up
  animation is the next ride defect, deliberately not bundled.
- Animal/NPC visual ceiling unchanged: Drive69 readability pass
  (horn/ear/eye/mane) still unimplemented; realism waits on
  Ratin's Quaternius pick. No downloads made.
- Visual judgement owed in Ratin's real Chrome; relative-rock
  magnitudes (±2.2 cm gallop) remain unjudged numbers.
