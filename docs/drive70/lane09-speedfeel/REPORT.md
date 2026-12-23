# Drive70 lane09-speedfeel — speed readable (scratch only)

Base: `rebuild/` from `hidden_files/drive35/integrator/repo` HEAD `efeb533`
(git archive). Shared repo/panel untouched. Patch: `PATCH.diff` (6 files,
paths `rebuild/...`, apply at repo root). New test:
`rebuild/src/camera/drive70Speed.test.ts` (appended to package.json chain).

⚠️ Integrator note: shared HEAD moved during this lane (`efeb533` →
`16ff92a` "Drive69 label"). Patch is against `efeb533` per task;
union-check `package.json` test line + `main.ts` camera block. Drive69
lane09 (limiter/screech/HUD bar) was NOT in efeb533 and is not duplicated.

**Gate0 UNPASSED; headless ≠ feel. Opus 5.5 NOT run. Sound unverified
headless** — wind numbers are plan-level; Chrome ear/eye check owed
(streak opacity especially: first peripheral-motion cue, may want
halving if it reads as decoration rather than flow).

## Audit first (already shipped, not redone)

Drive63–68 (in efeb533): speed FOV/look/pullback/shake tails, accel-surge
FOV, wind level+buffeting, tyre roar, vignette, rigid shake/look,
shift kick, 88 dashes + anisotropy 8, top-view frame. Measured on
efeb533, pickup: FOV 63.7°@30 / 70.4@80 / 80.8@160; vignette 0/.095/.447;
dash pulse 1.45/3.86/7.73 Hz. Absolute-kmh separation was already large —
the worst remaining gaps were structural, below.

## Gaps found + fixed

1. **No peripheral motion** — vignette only darkened the frame edge;
   nothing moved there, and peripheral flow is what the eye ranks speed
   by. Fix: `speedCue().streak` (views.ts) + radial conic-gradient smear
   overlay in main.ts masked to the outer ring (z5, pointer-events none,
   below prompt/dialogue; honest smear, not motion blur). Onset 50 km/h
   so town is clean: **0 @30, .077 @80, .203 @120, .342 @160**, cap .36,
   reduced-motion/NaN = 0. All views (chase/close/hood/driver/top).
2. **Slow gaadis glass-still at their own top** — every cue keyed on
   absolute kmh: tractor governed at 34 and auto at 50 had ~0 chase
   shake (onset 40), truck at its 62 top only .62 cm — flat-out felt
   like a town cruise in a pickup (Ratin: truck/tractor top, no thrill).
   Fix: `effortShakeAmp(kmh, topKmh)` (chase.ts) — mechanical vibration
   is effort, not airflow: +1.2 cm smoothstepped over the last 22% of
   THIS gaadi's top, under the existing 5 cm cap. `chase.topKmh` wired
   in main.ts from `SPECS[v.id].maxKmh` (0 on foot/riding/cycle); rigid
   hood/driver gets the same term. Measured chase shake: tractor@34
   **0 → 1.20 cm**, truck@62 .62 → **1.82 cm**, auto@50 .28 → 1.48 cm,
   pickup@160 3.36 → 4.56 cm (cap intact), rigid tractor@34 .25 →
   1.45 cm. Cruise below 78% of top is bit-identical in every gaadi.
   Wind/vignette/FOV stay absolute-kmh (airflow is airflow).
3. **Open-air wind = enclosed wind** — only the cycle got the ×1.3
   open-air multiplier; bike/scooter riders sitting in the airflow
   heard the sedan's wind at the same kmh. Fix: `windOpenFactor(kind)`
   (audio.ts): bike 1.35, scooter 1.25, tractor 1.15 (open station),
   auto 1.1 (open sides), cycle 1.3 kept, enclosed pickup/sedan/
   truck/lorry = 1 bit-identical. Buffet depth follows openness.
   Measured wind level: bike **.027@30 / .130@80 / .183@96 top** vs
   sedan .020/.096/.129; scooter@62 .062→.078.
4. **Rigid-view vibe was a pogo stick** — hood/driver shake vertical +
   roll only. Added lateral component (.45 ratio, incommensurate phase,
   mirroring chase shake) along the gaadi's left in main.ts.

## Measured separation (30 town / 80 / top)

| cue | 30 | 80 | 160 (pickup top) | 34 (tractor top) | 62 (truck top) |
|---|---|---|---|---|---|
| FOV | 63.7° | 70.4° | 80.8° | 64.2° | 68.0° |
| vignette | 0 | .095 | .447 | 0 | .037 |
| streak (new) | 0 | .077 | .342 | 0 | .027 |
| chase shake | 0 | 1.12 cm | 4.56 cm | 1.20 cm (was 0) | 1.82 cm (was .62) |
| wind (enclosed) | .020 | .096 | .237 | .024 (×1.15 tractor) | .064 |

## Files changed

- `rebuild/src/camera/chase.ts` — effortShakeAmp, ChaseCamera.topKmh
- `rebuild/src/camera/views.ts` — speedCue.streak, rigidShake effort term
- `rebuild/src/ui/audio.ts` — windOpenFactor + wiring
- `rebuild/src/main.ts` — streak overlay, topKmh wiring, rigid lateral
- `rebuild/src/camera/drive70Speed.test.ts` (new), `rebuild/package.json`

## Tests

- New `drive70Speed.test.ts`: **ALL PASS** (12 checks: streak steps/cap/
  RM, vignette anchors unchanged, effort per gaadi + cruise bit-identical
  + cap, rigid effort, wind factors + bike separation, buffet, 30/80/160
  ranking on all cues, wiring greps).
- Existing in scratch: speedFeel, views, chase, audio, hud, main-glue —
  **ALL PASS** (exit 0 each).
- `PATCH.diff` apply-verified on a fresh pristine `efeb533` extraction
  (`git apply --check` + apply + new test PASS in the applied tree).
- No full `npm test`/build run; integrator should run both.

## Risks

- Streak overlay is a static gradient; if Ratin reads it as decoration,
  halve the .36 cap or drop it — one constant in views.ts.
- Effort shake also fires near top in fast gaadis (pickup 160: 4.56 cm
  chase) — bounded by the pre-existing 5 cm cap, but eye-check in Chrome.
- `speedCue` return shape gained a field (additive; existing callers/tests
  pass). Drive69 HUD-bar patch touches hud/main — no overlap with this
  lane's main.ts hunks except the shared camera block region.
