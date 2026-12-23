# Drive78 lane13 haveli courtyard decision — REPORT (scratch only)

Base f62b966, scratch commit d2dcead, PATCH.diff 4 files (spec+2 tests+
test-chain). No panel/GitHub/purchases/label/downloads. Gate0 UNPASSED
until Ratin drives real Chrome. Opus 5.5 NOT run.

## Worst first

1. **Courtyard still NOT in game; Phase-B wiring is one atomic lane,
   not a patch.** Every touchpoint below must move together; any subset
   half-breaks the shipped hall (open back wall with hall camera clamp,
   animals ejected from courtyard, ladder inside a room, registry
   footprint lying to density/spawn/minimap).
2. Veranda 1.2m single-file; west/east alleys already loaded (D4).
3. No pixels changed; feel/camera/FPS unverified until wired+driven.

## Phase-A slice implemented (provably safe)

Landed Drive76 spec unwired into this base: `haveli2.ts` (227L) +
`haveli2.test.ts` (26 gates) + new `haveliWiring.test.ts` guard (9
gates pinning shipped-vs-spec deltas + asserting main/testLoop/animals/
dakghar do NOT import haveli2) + package.json test chain +2. Zero
runtime imports => shipped hall byte-identical behaviour. Guard must be
deleted/inverted by the Phase-B lane — that is its purpose.

## Wiring cost/risk, precise (at f62b966)

| # | Touchpoint | Now | Phase-B change | Risk |
|---|---|---|---|---|
|1|testLoop.ts:3469 haveli(), back wall :3484 B(16,6.56,.35 @z-3.325), roof :3488 B(16,.25,7 @6.9), cornice/string/dado/parapet merlons, interior dressing ~3575-3695 (almari/shelf/trunk/paintings on back wall)|16x7 hall|Demolish back wall, shrink roof/cornice/parapet to front range, add 169 spec boxes (2028 tris, +0 draws), move dressing to baithak/store|HIGH visual: coplanar/z-fight, ceiling beams/lamp/rug colliders orphaned|
|2|testLoop place('haveli') ~3786: plinth/floor(HAVELI_FLOOR)/wall-back:3799/wall-side/roof:3808/interior trigger:3815/furniture colliders|~22 colliders mirror hall|Mirror spec walls/partitions/stair treads (steppable, stepUp.35)/gallery/railing/courtyard floor; trigger per room|HIGH: penetration-probe, houseEnter, stepUp, colliders tests encode hall rects|
|3|dakghar.ts:255 HAVELI_ROOM (hw8 hd3.5, minZ35.13 keepout/visual lists), main.ts:8277 single clamp vs DAKGHAR|1 room|18 spec cameraRooms() + courtyard unclamped open-sky; main picks room by hero pos|HIGH: w08 camera grid gates; glide/portal through arch/stairwell unproven|
|4|dakghar.ts:288 insideHaveli; animals.ts:2697 eject-to-veranda, :3279 threshold stop; LANDMARK_DOORS E-step inZ40.25|hall rect|insideCompound + horseAllowed threshold law; E-step landing stays deorhi (valid)|MED: courtyard-north currently outside predicate (guard-gated); ridden-horse exemption must narrow to courtyard/deorhi/veranda|
|5|buildings.ts:81 HAVELI hw8 hd3.5 visualHd3.78; consumers densityWiring, minimap (label only), ladders, trees prune, spawnGuard/FOOTPRINTS|16x7|hd6.5 cz-3 or split entry; re-gate density/spawnGuard/census/minimap/trees|MED: silent footprint lies; sedan seed (8,26) NE corner, cow homes 1-2m W wall|
|6|ladders.ts:83-95 HAVELI baseL(5.5,-4.55) topY7.80 bounds z[-3.15,3.15]|back-wall ladder|Base lands inside east side room (guard-gated): relocate to new back wall z-9.5 or demote (stairs+gallery supersede)|MED: ladders.test + roof walk bounds/obstacles (sintex/dish/chhatris move with roof shrink)|
|7|main.ts vehicle/horse/door leaves|darwaza leaves only|Vehicle threshold law (D3b), horse tether interact, 13 room-door leaves or open archways 2a|MED: bike .7 wide fits darwaza today|

Estimate: 1 integrator lane, ~600-900 lines across 6 files + test
rewrites in houseEnter/w08/animals/ladders/density/spawnGuard; not
splittable below that without a broken intermediate. Do NOT start
until D1-D5 answered.

## Decision-ready Phase-B checklist (order)

1. Ratin D1-D5 (below). 2. testLoop visuals+colliders from specBoxes/
WALLS in one commit with dressing move. 3. Registry footprint +
density/spawn/minimap/trees re-gate. 4. dakghar cameraRooms +
insideCompound; main room-pick. 5. animals predicate+threshold+D4
re-home. 6. Ladder relocate/demote. 7. Vehicle law/tether/doors.
8. Gates: houseEnter route darwaza->courtyard->stairs->gallery->room,
animals 60s none in compound, horseRide courtyard turn+room block,
w08 camera grid per room, colliders/density/spawnGuard/minimap,
tsc, FULL npm test, bundle, tester walked-entry + courtyard/stair/
gallery frames worst-first. Delete haveliWiring guard in same lane.

## D1-D5 recommendation (unchanged from Drive76, re-verified vs code)

D1 **B north expansion** (A strip 1.97m < horse sweep 2.36, no sky).
D2 **Parametric-ours** (Mint shell closed/non-enterable, surgery > spec).
D3 **Horse courtyard tether only**, rooms/stairs threshold-blocked;
D3b block bike/scooter at darwaza, cycle exempt (aangan life, no engine).
D4 **Re-home west cows** (-12,32)/(-11,27); lorry seed stays.
D5 **Upper front attic/jharokha room**, no gallery cut.

## Verification

haveli2 26/26 PASS rc0; haveliWiring 9/9 PASS rc0; tsc --noEmit rc0;
dead-code gate PASS (223 files); houseEnter 447/0 rc0; ladders ALL
PASS. Full npm test NOT run (zero runtime change; integrator runs it).
