# Drive80 laneI — Tacoma spawn/headlights: hand-merge breakage fix
Base: drive79/integrator/repo HEAD at lane start = b37d0df ("Drive79 I Tacoma
lights/DRL/beam + lorry/truck pull hand-merged with A/H"), git archive into
scratch/repo. PATCH.diff applies at repo root on b37d0df (verified
`git apply --check` + apply on a fresh b37d0df archive, files match scratch).
Note: integrator HEAD moved during this lane (b83eec8 by 22:15) — rebase/check
before applying; the four fixes below may need re-verifying against newer HEAD.

## Root cause: Tacoma gone / headlights wrong on this base
The drive79 laneI patch itself was already hand-merged into b37d0df, but the
hand-merge concatenated lines so live code landed inside `//` comments at
four sites — the tree did not parse at all, so no bundle with the Tacoma
(lights or spawn) could build from this HEAD:
1. `src/sim/vehicles.ts` pickup spec: `idleRpm…driftGain: 1 },` swallowed
   into the gearTops comment — SPECS never closed (tsc: 194 syntax errors).
2. `src/sim/vehicles.ts` OFFROAD table: closing `};` swallowed into comment.
3. `src/sim/drive72Speed.test.ts`: BANDS closing `};` swallowed into comment.
4. `src/main.ts` driveLamps: `const blink = …` swallowed into comment —
   would have thrown ReferenceError on the first lamp frame even if it parsed.
Plus two merge drops: `drive79Tacoma.test.ts` was not wired into
`package.json` npm test, and laneI's `modelled` variable name failed
tools/lamp-harness.mjs (expects `modelledLamps`) — renamed, no behaviour change.

## Fix (PATCH.diff, 4 files)
- vehicles.ts ×2, drive72Speed.test.ts, main.ts: split the swallowed code
  back onto its own line (values unchanged from the merged intent).
- main.ts: `modelled` → `modelledLamps` (lamp-harness gate).
- package.json: append drive79Tacoma.test.ts to the test chain.
No tuning/geometry changes: Tacoma cap 168, lorry/truck pull, overlay-lamp
suppression, clear headlight glass, DRL floor, L/R indicators and player
headlight beam are exactly as laneI merged them — they just now compile/run.

## Proof
- Bundle: vite build OK; bundle.mjs OK — panel-drive80-laneI.html 5.68 MiB,
  17 GLBs inlined, zero-fetch guard (scratch/).
- Headless capture (SwiftShader, presence/framing only, boot 305s under load,
  exceptions=0, loadErrors=[]), shots/:
  - drive80laneI-03-tacoma-spawn-hud.png PASS: hero seated in Tacoma at
    spawn, HUD "TACOMA PICKUP", seeded Tacoma present pickup#10 at
    (-1.6, 51.6) unoccupied (authored -3,51, relocated by clear-pose).
  - drive80laneI-31-tacoma-headlights-front.png PASS: seeded Tacoma front
    3/4 — modelled headlamps sit in the nose, no floating cream overlay
    boxes (eyeballed). Parked, so DRL correctly dark; beam/DRL-on state
    still needs Ratin's Chrome (not proven headless).
- Tests PASS: drive79Tacoma, drive75Seed 32/32, lane04Vehicles 120/120,
  fleet 670/670, drive72Speed, truckThrill, drive69Speed, drive69Truck,
  lamp-harness.
- tsc --noEmit: clean except one pre-existing error not in this lane:
  src/sim/drive79Rocks.test.ts(10,30) TS2307 node:fs types.
- Full npm test / trace.test.ts NOT run (load); integrator to run.
