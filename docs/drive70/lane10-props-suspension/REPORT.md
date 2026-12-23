# Drive70 lane10 — props / suspension (scratch only)

Base: `efeb533` `rebuild/` via `git archive` to
`hidden_files/drive70/lane10-props-suspension/rebuild/`. Shared
repo/panel never edited. Gate0 UNPASSED; headless ≠ feel; Opus 5.5
NOT run. `PATCH.diff` verified: `git apply -p1` on pristine
efeb533 → identical to scratch. Probe script: `probe.ts` (scratch
root, not in patch).

## Audit (scripted drive-over, all 9 vehicles)

Coupled probe: obstacle scrub over leading-circle travel (main.ts
law) + rockBump lift + Suspension travel/pitch/roll, coast entry
1/3/5/8 m/s over cone / rock h.08/.14/.20/.29 / bund .34 / drum /
sacks / sign. Drive67–69 already fixed cones/crates/smallprops/
breakaway/momentum (cone = knock, zero scrub; drum/sacks/sign
through at all speeds with graded dv). Worst remaining wall:

**Light gaadi house-wall-stopped on small loose stones.**
Scooter blocked at h≥.14 (median scattered stone h≈.13, ~240 of
them, scale .09–.33 × .87), cycle/bike/sedan at h.20, auto at
h.29 — positional push-out + crash law, pinned forever at crawl
throttle, zero tyre lift. A real wheel (R .23–.33) bumps over a
point stone that size: violent, not a wall.

Other measured (not fixed, by design/known): rocks h≤.20 cost
zero scrub for in-climb vehicles (travel 44–100mm free); sacks
coast 1 m/s stops everyone (finite dv, throttle wins); lorry
h.29 travel saturates ±130mm, 6 contact-loss frames @5–8 m/s.

## Fix (4 files)

- `src/sim/obstacle.ts`: per-vehicle `stoneBumpM` band above
  `climbM` (scooter .17, cycle/bike .20, sedan .24, auto .26,
  heavy = climbM unchanged) for **small roundish loose stones
  only**: material stone, footprintR ≤.35, thinM ≥.75·footprintR
  (circle stone thinM=footprintR). Ford kerb (thin/fp=.55), wash
  slab (.60), earth bund, wide stones, unknown thinM, and
  .18–.29 stones above each cap still block exactly as before
  (existing obstacle/rockBump h.18-scooter pins untouched).
  Excess-height scrub `min(2.2,(2.6·max(0,h−.2)+5·(h−climbM))·
  sqrt(2100/m))`, speed-aware upstream: crawl+throttle wins,
  road speed pays dv.
- `src/sim/rockBump.ts`: passes `thinM` (circle r / OBB min
  half-extent) into obstacleResponse so bump-band stones lift
  the tyre; kerb/slab lift unchanged (scooter kerb still 0).
- `src/sim/props70.test.ts` (new, 34 checks) + `package.json`
  test-chain append.

## Measured after (coast exit speed, was WALL)

| case | 1 m/s | 3 m/s | 5 m/s | scrub raw |
|---|---|---|---|---|
| scooter rock h.14 | 0.88 | 2.93 | 4.95 | 0.34 |
| cycle rock h.20 | 0.43 | 2.68 | 4.77 | 1.41 |
| bike rock h.20 | 0.60 | 2.77 | 4.84 | 0.95 |
| sedan rock h.20 | 0.90 | 2.94 | 4.96 | 0.13 |
| auto rock h.26 | 0.51 | 2.72 | 4.80 | 0.64 |

Suspension FL-over-stone @5 m/s: scooter h.14 travel 64mm,
pitch 1.5°, no contact loss (lift at centre 77mm, was 0);
sedan h.20 travel 94mm, pitch 1.0°, roll 0.8°, no loss;
auto h.24 centre saturates 100mm, pitch 3.2°, 10 loss frames;
cycle h.20 @3 saturates 50mm (full travel), pitch 4.7°,
20 loss frames — violent bump, honestly, not a wall.
Heavy vehicles bit-identical (biggest-stone scrub tractor .21 /
truck .15 / pickup+lorry .23).

## Tests

ALL PASS: props70 (new), props68, props67, obstacle, rockBump,
roadProps, suspension, crush, drive65SuspensionCanal,
collision-w05; dead-code-gate PASS; `tsc --noEmit` clean
(shared node_modules symlinked into scratch, removed after).
Full `npm test` not run.

## Not done / honest limits

- Bump-band magnitudes (caps, scrub coefficient) are headless
  numbers; feel unjudged until Ratin drives in Chrome (Gate0).
- In-climb small rocks still scrub-free (h≤.20) — existing
  pinned behaviour, left alone.
- Traffic/parked inherit the band via resolveBodyWorld
  classification (no scrub applied there — Drive69 lane's fix,
  not in this base efeb533).
