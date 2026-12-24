# Drive86 lane BUS — seed out of grove + solid door leaf
Base HEAD 1d63808 (Drive85+walkfix; walkfix untouched). Gate0
UNPASSED. No panel/GitHub/purchases/multiplayer. Targeted tests
only, no full npm/bundle (RAM). Source: Drive85 lane-tester
REPORT.md item 2.

## Worst first (remaining / unverified)
1. **No screenshot yet.** Door + new seed are geometry/test-proven
   only; tester must re-shoot lane06 bus shots 01-05 after
   integration (update harness VEH.bus to x22,z-54 — tester copy
   hardcodes -66,-66) and eyeball leaf vs atlas stripe alignment,
   hero through door glass, tread vs hero step. Headless = framing
   only; Ratin real Chrome decides feel.
2. **Door does not swing** (unchanged): no door_hinge in bus GLB,
   setDoorAngle no-op, entry climb crosses the solid leaf. Leaf is
   narrow (z3.38-3.92 full-height + rear upper panel z3.18-3.38)
   because the front-wheel arch cutout (side min-y .83-.84 at
   z2.5-3.25) and front corner (z>3.95) bound the sector; entry
   doorZ 3.45 sits inside the leaf, hand z3.15 at the rear stile.
3. **Fallback body buries the leaf**: fallback bus w2.5 (wall
   x1.25) vs leaf outer x1.187, so pre-GLB/loadError the door is
   inside the fallback shell (Drive83 frame sat on the fallback
   wall but floated off the real GLB). Shipped GLB is truth.
4. **Bus moved across the map** (-66,-66 SW grove -> 22,-54 south
   roadside): saved games with a parked seeded bus keep their pose
   (save restore), only fresh seeds move. NPC/animal homes are not
   in the density registry — spot verified vs buildings/props/
   signs/fields/trees/seeds, not vs animal wander anchors.
5. Upper door window is the existing cab_glass pane inside a
   tapered frame — if the pane reads too clear/dark vs the painted
   window band, that is a tester eyeball call, not fixed here.

## What was wrong (measured)
- Seed (-66,-66): trunks 5.2m (-67,-71.1), 6.0m (-60.9,-62.8),
  9.3m, 10.6m. Driver closeup cam local (-4.2,5.6) -> world
  (-60.4,-61.8), ~1.1m from the (-60.9,-62.8) trunk: inside it.
  Trees.ts placement never excluded PARKED_SEED; relocation +
  a pinned clearance test was chosen over a tree-exclusion radius
  (12m around all 13 seeds would reshuffle much of the village;
  bus-only exclusion still leaves the bus stranded far off-road).
- Door: GLB side wall in door sector |x|1.145-1.169 (y.375-1.44)
  tapering 1.124@y1.5 -> 1.057@y2.125 -> 1.043@y2.25; |x|1.253 is
  only the front corner z>3.95. Drive83 frame x1.258 floated
  9-20cm off the wall, transparent inside, lower rear corner
  (z3.10,y.42) over the arch cutout/wheel (centre z2.89 r.50).

## Fix (PATCH.diff, 4 files)
- `rebuild/src/world/fleet.ts`: bus seed (22,-54) heading PI/2,
  south roadside stand. Nearest trunk 17.2m, capture/chase
  sightline segments >=8.0m clear of trunks, roadDist 9.1m (off
  lane, density corridor clean), dry/ground-clear as authored,
  field-clear, next seed 25.6m, density audits unchanged
  (parked clean, authored 43/43), height range over footprint
  0.025m. Rejected: roadside SW spots (density audit 43->44),
  south spots (-32,-78 class: inside sarson field rect),
  far-south (-70,-92: 42m off-road, bus bogs cross-country).
- `rebuild/src/world/seated.ts`: solid vertex-coloured door, both
  sides, still 1 merged mesh/1 draw/no shadow, name
  bus_door_panel, idempotent. Livery bands sampled from
  tex_haryana_rusty side medians: rust kick y.42-.58, cream
  #b8ab96, Haryana blue stripe #2e4ca1 y1.04-1.40 to sill 1.42;
  stepped rear edge following arch; centre folding seam; handle
  z3.27/y1.20; boarding tread y.385 (entry step .55); tapered
  upper stiles (rz .145) + head rail x1.062 hugging the wall
  around cab_glass. Leaf outer x1.187 (<=2cm proud).
- `rebuild/src/world/drive82CabGlass.test.ts`: door assertions
  updated (leaf hugs wall, solid opaque vertex-coloured).
- `rebuild/src/world/drive86Bus.test.ts` (new): seed/tree/
  sightline/ground/density/field pins + solid-leaf interior face
  area 0.546m2/side, livery bands, arch clearance. **Integrator:
  add to package.json test chain** (not done here — lane scope).

## Tests (targeted, node --experimental-strip-types)
node_modules absent in clone; symlinked sibling Drive85
integrator node_modules (three 0.170.0) for the run, removed
after; not in patch.
- drive86Bus: ALL PASS (15 checks)
- drive82CabGlass: ALL PASS
- fleet 958/958, lane04Vehicles 170/0, drive75Seed 40/40,
  densityWiring ALL PASS audit=43/43, spawnGuard ALL PASS,
  entryPath ALL PASS, seated 2328/0
- git diff --check clean. No tsc/full npm/bundle per lane brief;
  one TS tuple-inference risk in door builder fixed explicitly.
