# Drive71 lane09-speed-audio — REPORT

Base: `3063467` (Drive70 lane09 streak/effort/wind + lane15 impact
material both integrated, verified in tree, not redone). Scratch
only; shared repo/panel untouched. Patch: `PATCH.diff` (6 files,
`a/rebuild/...`, apply at repo root).
**Gate0 UNPASSED. Opus 5.5 NOT run. Sound UNVERIFIED headless** —
plan math + wiring only; Chrome ear check owed (tractor scrub vs
cycle chirp especially).

## Worst remaining gaps (measured on base)

1. **Screech was vehicle-blind.** `tyreScratchParams` had no vehicle
   input (only lockSlip normalisation): the same 60 km/h tarmac
   drift planned **1534 Hz, Q 4.58, gain .424, tone .161** for every
   gaadi — tractor lug tyres, truck, scooter and a cycle's skinny
   rubber howled identically, while exhaust identity is per-vehicle
   since Drive61. Ratin asked exhaust/screech identifiable per gaadi.
2. **Limiter pops one voice:** `crackle(.7,.07,750)` for every petrol
   gaadi, though EXHAUST_PROFILES already carries per-kind popHz/
   popGain (overrun uses it, limiter didn't).
3. **Reverse speed unreadable:** HUD bar scaled by forward top, so
   reversing flat-out read pickup 10/160 = **6%**, tractor 6/34 =
   18% — near-zero bar at the reverse limit (gear chip says R,
   number was correct).

## Fix

- `tyreScratch.ts`: optional `kind` input + `SCRATCH_VOICE` factors
  (hz/q/gain/tone/flutter) grounded in tyre size (SPECS wheelR):
  big lug/deep tread scrubs low/broad/tone-poor, skinny two-wheeler
  chirps high/thin/quiet. Absent/unknown/pickup = legacy
  bit-identical; gain factor inside the existing 0.60 cap; mud
  tone stays 0 for every kind. `main.ts` passes `kind: v.id`.
- `audio.ts`: `limiterPopVoice(kind)` rides the profile pop table —
  bike 320 Hz thump, auto 750/.12, pickup 900/.09, sedan 700/.03
  (refinement); rate gating (diesel/CVT/cycle = 0) unchanged.
- `hud.ts`: optional `revKmh`; in R the bar scales by reverse top
  (full + hot at reverse limit), forward/absent bit-identical.
  `main.ts` passes `SPECS[v.id].revKmh`.

## Measured (60 km/h drift, tarmac, same slip/load)

| kind | hz | Q | gain | tone | flutter |
|---|---|---|---|---|---|
| tractor | 859 | 2.66 | .356 | .061 | 20.3 |
| truck | 1196 | 3.57 | .450 | .132 | 25.3 |
| lorry | 1319 | 3.85 | .433 | .140 | 27.1 |
| auto | 1472 | 4.21 | .365 | .128 | 29.0 |
| pickup (legacy) | 1534 | 4.58 | .424 | .161 | 30.8 |
| sedan | 1626 | 5.13 | .390 | .159 | 31.4 |
| bike | 1794 | 4.94 | .339 | .135 | 33.9 |
| scooter | 1978 | 5.31 | .297 | .125 | 36.4 |
| cycle | 2239 | 5.95 | .153 | .036 | 40.1 |

Reverse bar: pickup R flat-out 6% → 100% hot; forward 10 km/h
unchanged 6%.

## Tests

New `src/ui/drive71SpeedAudio.test.ts` (appended to package.json
chain): **ALL PASS** — legacy anchor exact, hz ordering/spread,
cycle quiet, tractor tone-poor, cap+split every kind, pairwise
distinct pitch, mud silent-tone, limiter voice/gating, reverse bar,
wiring greps. Existing in scratch, exit 0: tyreScratch, audio,
hud (173), exhaustProfiles, drive69Speed, drive70Speed, main-glue
(125). `PATCH.diff` apply-verified on fresh pristine `3063467`
archive (`git apply --check` + apply + new test PASS there).
No full `npm test`/build/tsc; integrator should run both.

## Risks

- Voice factors are plan-level, unheard: if cycle chirp reads
  cartoonish or tractor too dull, one table in tyreScratch.ts.
- `kind` is a plain string (module stays import-free); unknown
  kinds safely fall back to pickup anchor.
