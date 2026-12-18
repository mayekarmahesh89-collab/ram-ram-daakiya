# Specialist 9/15 — Ground / Roads / Canal (analytic JS)

Module: `game/terrain/ground.js` (474 lines, pure JS, no THREE dependency)
Tests: `game/terrain/ground.test.mjs` — `node ground.test.mjs`, exit 0
**80 checks: A=32 B=10 C=6 D=0 F=0, fails=0** (2026-12-14, node v24)

Not yet wired into `game/index.html` — legacy inline terrain still runs there.
Same world coordinates/control points as index.html, so integration is a
swap of `groundAt/heightAt/surfaceAt/terrainNormal/terrainSlope` call sites
to this module (`import … from './terrain/ground.js'`, also sets `window.Ground`).

## API
- `groundAt(x,z,prevY,stepUp,out)` → `{y,surface,layer,waterDepth,grip,drag,roughness}`.
  Pass prevY: under-bridge bodies stay in the canal, on-deck bodies stay on deck.
  Upward snap capped at max(0.07, stepUp·0.25) m — a bigger lip is a kerb, not a teleport.
- `heightAt(x,z)` terrain+roads+approaches (no decks); `surfaceAt`, `normalAt`
  (normal of the actual support layer incl. deck/road — legacy used base only),
  `slopeAt`, `canalDist`, `roadAt`, `waterDepthAt`.
- `ROAD_SAMPLES` / `CANAL_SAMPLES` / `BRIDGES` / `FOOTBRIDGES` / `FORD` exported
  for mesh building. **Ribbons/decks must be built from these** or visuals drift
  from support (Catmull-Rom here ≠ THREE tension-0.55 path in legacy).

## What it does
- **Base**: legacy undulation/pads/furrows/bumps/berm/pond, smootherstep (C2) blends.
- **Roads**: Catmull-Rom centrelines resampled 0.8 m; longitudinal profile =
  gaussian-smoothed (σ5 m) centreline height, deviation capped 0.30 m, canal/pond
  crossings masked+interpolated; crown camber 2.5% paved / 1.8% packed; packed
  twin wheel ruts (−0.035 m at |lat|=0.72); superelevation from curvature
  (clamp ±0.04 slope, bank smoothed σ6 m so it can't flip within a wheelbase);
  2.4 m shoulder blend; crossing roads and bend segment-switches blended by
  score proximity (no steps at junctions).
- **Canal**: flat bed −1.38 m to 2.6 m, C2 banks to 8.0 m (widened from 7.2),
  levee +0.10 m at 8.4 m, water −0.80 m. Mud/water surface from actual depth.
- **Ford** (x=−24): cosine ramp, zero grade at sill and ends, sill −0.95 m =
  0.15 m water depth, max ramp grade 9.6%. Ford-track profile is raw analytic
  (smoothing raised the sill above water — caught by test).
- **Bridges**: parabolic-crest decks (sin^1.35, zero end grade), crown, deck-end
  heights taken from road-blended bank height (lip ≤0.003 m), 7 m graded
  approaches + abutment blend inside end 18%, never fills canal.
- **Surfaces**: road/bridge/packed/grass/field/mud/water with grip/drag/roughness
  table for vehicle physics. Ford centre reports `water`, not `packed`.

## Decisions needing other specialists / parent
1. **Two NEW vehicle bridges**: ring road crossed the canal twice with no deck
   (vehicles drove through water). Added `ring-west` (−126.4,29.8)→(−134.6,13.8)
   and `ring-east` (136.0,12.5)→(131.6,29.9), aligned to actual centreline
   crossings, width 7.0, crest 0.60. **Geometry team must add deck meshes**,
   or parent deletes them and accepts ring-road fords.
2. **Chaupal platform disc overlaps main/south junction** (centre 2.5,−3.8 on
   the road). Support rule: paved road wins over platform. Platform mesh should
   be clipped/moved so visuals match.
3. West bridge + footbridges have no connecting road; approaches grade the
   corridor (incl. ironing field furrows) but no track surface is reported.

## Measured grades (worst per group)
| Area | Metric | Value | Grade |
|---|---|---|---|
| Bridges ×6 | deck-end lip | ≤0.003 m | A |
| Bridges ×6 | max step /0.1 m traverse | ≤0.025 m | A–B |
| Bridges ×6 | max grade (1 m window) | 8.4–12.9% | B–C (west/foot-2 steepest: end-height diff) |
| Bridges ×6 | crest clearance over water | 1.20–1.69 m | PASS |
| Ford | sill depth / ramp grade | 0.15 m / 9.6% | PASS/A |
| Ford | traverse grade incl. main-road turn-off | 13.2% | C |
| Canal | bank crossing grade (1 m) | 51% | C (steep bank by design; wading, not driving) |
| Roads ×9 | profile max grade | 0.3–9.6% | A–B |
| Roads ×9 | curvature roughness raw→smoothed | e.g. main 0.223→0.006 m | PASS |
| Drive main/ring/south | max step /0.25 m | ≤0.039 m | A |
| Camber | crown / asymmetry / shoulder step | 0.094 m / 0.000 / 0.010 m | PASS/A/A |
| Superelevation | outer−inner edge, tightest ring curve | 0.195 m, correct sign | PASS |
| Junction traverse | max step /0.1 m | 0.006 m | A |
| Perf | groundAt, min-of-3, shared-CPU VM | ~6.9 µs/call (6–13 across runs) | B |

Unverified: in-browser integration, visual mesh match, real-device frame cost,
vehicle feel on camber/bank (needs physics specialist + playtest).
