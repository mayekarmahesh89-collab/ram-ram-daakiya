# Drive76 haveli courtyard Phase 2 — PLAN + prototype (scratch only)

Base: Drive75 `f62b966` (includes Drive74 Phase 1: animals out of hall,
centre-inside slab law). Scratch: `hidden_files/drive76/haveli2/repo`.
No downloads, no panel, no GitHub. Gate0 UNPASSED until Ratin drives
real Chrome; headless = geometry/clearance only, never feel/FPS/sound.
Opus 5.5 NOT run (locked on Free plan, per memory).

Prototype in this lane: `rebuild/src/world/haveli2.ts` — parametric
spec (rooms/doors/walls/stairs/gallery/palette/clearance maths) +
`haveli2.test.ts`, wired into the test chain ONLY. It does **not**
touch testLoop visuals/colliders, the camera room, or the animal
predicate, because Phase 2 wiring moves all of those together (§6);
landing half of it would break the shipped hall. Integrator wires
from this spec in one lane with the checklist in §6.

Local coords: origin (-2,38) = haveli centre, +z = south/front,
local = world - (-2,38). All metres.

## 1. Options, measured

**Option B — north expansion (RECOMMENDED).** Compound 16.0 x 13.0,
outer x[-8,8] z[-9.5,3.5] (world x[-10,6] z[28.5,41.5]), facade/
veranda/chaupal untouched. True darwaza -> deorhi -> courtyard ->
veranda -> stairs -> gallery -> rooms (§2).

**Option A — in-footprint only (fallback).** Hall inner 15.3 x 6.3.
Carve deorhi 3.6 wide centre, baithak/store each side, stair along
back wall. Depth budget: front rooms 2.65 + partition .18 + open
strip + back strip 1.5 (stair/gallery) = 6.3 => open strip <= 1.97m.
That strip is not a courtyard: horse turn sweep is 2.50m diameter
(capsule capHalf .78 + capR .40, animals.ts SPEC), hero+NPC pass
each other with .27m slack, camera stays clamped indoors, no open
sky. Honest name: hall with rooms + mezzanine. Cheaper (no new
outer walls, no neighbour moves), but it is not the haveli Ratin
described (darwaza -> big open courtyard -> stairs -> rooms).

**Option C — east/south/west growth: rejected.** South = chaupal/
chabutra + spawn sightline. West = Dakghar x[-23,-13], 3.0m gap.
East = johad (20,40) rx9, west edge x11, only 5m from east wall
x6, already holding auto seed (9,41), buffalo home (8,38), goat
homes (7,35)/(10,34). North strip x[-10,6] z[28.5,34.5] is the
only clear direction (audit §5: no PROP_SPOTS, no buildings).

## 2. Option B layout (ground floor)

```
 z+3.5  FRONT WALL (existing)      darwaza gap 1.76, lintel 3.5
 z+0.5..3.15  baithak W 5.85x2.65 | deorhi 3.6x2.65 | store/rasoi E
 z-5.5..0.5   side rooms W/E 2.95x3.0 x2 each | veranda 1.2 |
              COURTYARD 7.0x6.0 open sky | veranda 1.2
 z-9.15..-5.5 STAIRS W 2.95x3.65 | back room1 | back room2
 z-9.5  NEW BACK WALL (world z28.5)
```

Corrections to Drive74 PLAN §3 (found by measuring, gated in test):
- Courtyard 7.0 wide, not 8.0: with 1.2 verandas carved out, side
  rooms are 2.95 wide; Drive74's 8.0 court + 1.5 verandas left
  2.15m side rooms (cells).
- Stair door: Drive74 put it in wall z-5.5, which opens into the
  west side room, not the courtyard. Here west veranda runs south
  as an L to z-6.7 and the stair door is in wall x-4.7,
  z[-6.6,-5.6], opening off the veranda. Back room1 loses that
  1.2x1.2 notch.
- Existing back wall (z-3.325) and roof slab (16x7 @6.9) cut across
  the future courtyard: wiring must demolish/shrink them (§6).
  Almari/shelf/trunk/paintings on that wall move into front rooms.

Route + doors (all room doors 1.0w x 2.1h, sill = floor .40, single
leaf swing inside; hero r.35 slack .30; car circle r.95 wedges):
- Darwaza (existing): 1.76 gap, step .17 -> plinth .34 -> floor .40.
- Deorhi x[-1.8,1.8] z[0.5,3.15]; arch to courtyard in wall z0.5,
  gap x[-0.9,0.9] (1.8w, lintel 2.6) — no straight see-through.
- Baithak/store doors: from deorhi (x=+-1.8, z1.8) AND from
  verandas (z0.5, x=+-4.1) — circulation loop, no dead-end jam.
- Side rooms: doors x=+-4.7 at z-1.0 and z-4.0 (off verandas).
- Back rooms: doors z-5.5 at x-1.5 and x3.0 (off courtyard, under
  chhajja). Stairs: door x-4.7 z[-6.6,-5.6] (off west veranda).
- Courtyard floor .40 stone (same slab law as hall: centre-inside
  support, Drive74 stepUp), tulsi/handpump point (2.8,-1.2) and
  horse tether (2.8,-4.8) kept off the 2.4m door axis x[-1.2,1.2].
- Veranda columns r.14 at 2.5 spacing on x=+-3.5 line, chhajja
  y3.3 over verandas + back-door strip; rooms open under cover.

Stairs (dog-leg, footprint x[-7.65,-4.7] z[-9.15,-5.5]):
rise .40 -> 3.51 (existing string-course level) = 3.11; 18 risers
x .1728 (stepUp .35 law, one steppable box per tread), tread .28,
two flights of 9 (8 treads = 2.24 run), landing 1.01 deep at north
end, flight width 1.30, well gap .20. Entry crosses under flight 2
at z-6.6 where its underside is ~2.93 (headroom >= 2.1 gated).
Under-landing headroom 1.81 = store cupboard, hero-blocked.
Exit east onto upper gallery over west veranda.

Upper floor: slab 3.51 over side/back ranges + gallery 1.2 deep
around courtyard (railing h1.0 at courtyard edge x=+-3.5, z-5.5
strip), rooms mirror ground side/back rooms, ceiling underside
~6.77 (height 3.26). Front upper range depth 2.65 has no gallery:
centre jharokha room x[-1.8,1.8] + attic/store sides (decision D5).
Existing upper windows y5.25/jharokha become real openings.
Back ladder (base local (5.5,-4.55)) lands inside east side room —
relocate to new back wall or demote once stair+gallery exist.

Camera: courtyard = open-sky chase, unclamped; deorhi/stairwell/
each room = per-room InteriorRoom clamp generated from room rect
inset .28 (dakghar/haveli pattern, haveli2.ts `cameraRooms()`).

## 3. Moving clearances (gated in haveli2.test.ts)

- **Character** hero r.35: full route darwaza -> deorhi -> arch ->
  courtyard -> west veranda -> stair door -> flight1 -> landing ->
  flight2 -> gallery -> back-room door sampled every .05m against
  every wall rect: penetration-free. Two heroes pass in veranda
  (1.2 - 2x.70 = -0.2: NO — single file; passing bays are the
  courtyard and door alcoves. Named, not hidden.)
- **Horse** capsule capHalf .78 / capR .40 (2.36 long, .80 wide,
  h1.62 + rider head ~2.6 < darwaza lintel 3.5, arch 2.6 = graze:
  arch lintel raised to 2.8 in spec): straight through darwaza/
  deorhi/arch, turn only in courtyard (sweep 2.50 < 7.0x6.0),
  tether SE corner. Room/stair doors 1.0 > capsule .80 would pass
  straight in sim, so law, not geometry, blocks them: ridden horse
  exempt from keep-out in deorhi/courtyard/veranda only, threshold
  stop at room/stair doors; unridden stock blocked at darwaza
  (extends Drive74 insideHaveli to insideCompound).
- **Car** circle r.95 wedges at darwaza (existing gate), arch
  (1.8 < 1.9) and every room door (1.0). Bike/scooter (~.7 wide)
  could physically enter the darwaza — already true today; wiring
  lane must add vehicle threshold law for compound (cycle exempt
  or not = decision D3b).
- **NPCs**: cap 2 routine points in courtyard, none on door axis,
  none in veranda single-file strips.

## 4. Parametric rusty theme (no downloads)

Same palette as testLoop haveli() exact RGB: lime [.78,.68,.50],
terra [.55,.24,.13], must [.72,.50,.14], neem [.16,.28,.14],
dust [.42,.32,.20], post [.48,.12,.08], brass [.55,.38,.16],
khaki [.45,.42,.26]. New outer walls: lime + terra dado 1.15 +
string course 3.62 + cornice 6.95 + kangura merlons, matching
front; courtyard faces: dado + mustard/post frieze at 3.18/2.96
(same as Drive34 interior), neem shutters, wood doors. Merged
boxes/cylinders only, +0 draws; spec emits box list + tri estimate
for integrator. Mint CC0 shell alternative stays Ratin's call (D2)
— it was closed/non-enterable, so parametric-ours is the only
route that gives this exact route plan.

## 5. Congestion audit (measured at f62b966, scripted)

North strip itself: PROP_SPOTS in compound+2m = none; buildings
near = dakghar/haveli only. But the alleys it creates are loaded:
- West alley x[-15,-10] (field edge to new wall): lorry seed
  (-14,31), cow homes (-12,32) 2m from wall, (-11,27) 1m NW,
  buffalo home (-14,34). Cows wander home+-7m: keep-out stops
  entry, but they will mill against the west wall and block the
  alley. Re-home cow-0/1 south-west or accept grazing alley (D4).
- East alley x[6,11] (wall to johad): buffalo (8,38), goat (7,35)
  spare + (10,34), auto seed (9,41), sedan seed (8,26) by NE
  corner (6,28.5). No new seeds/props east; sedan seed may need
  +2m north at wiring.
- South unchanged: dog homes (-2,43)/(5,44) on chaupal edge as now.
- No NPC routine, mission, or spawn point may be added inside the
  compound except the 2 courtyard points in §3. Density/minimap/
  spawnGuard/tree audits are wiring-lane gates (§6), not assumed.

## 6. Wiring checklist (integrator lane, one go, tests before pixels)

1. testLoop haveli(): demolish back wall + shrink roof/cornice/
   parapet to front range; add spec boxes (walls/partitions/
   courtyard floor/veranda/chhajja/stair treads/gallery/railing);
   move almari/shelf/trunk/paintings into baithak/store; colliders
   mirror spec (hard walls, steppable treads/floor, trigger).
2. buildings.ts HAVELI footprint hw8 hd3.5 -> compound (hd 6.5,
   cz offset -3) or split registry entry; density/minimap/
   spawnGuard/census re-gated.
3. dakghar.ts: insideHaveli -> insideCompound for animals/E-door;
   HAVELI_ROOM clamp replaced by spec cameraRooms(); E step-through
   landing stays deorhi (in z40.25 world = local 2.25, still valid).
4. animals.ts: keep-out predicate swap; ridden-horse room/stair
   threshold; cow re-home if D4 says so. ANIMAL_HOMES audit vs
   compound (test here already gates homes outside compound).
5. ladders.ts: back ladder relocate/demote. main.ts: vehicle
   threshold law, horse tether interact, door leaves for room
   doors (or open archways phase 2a, leaves phase 2b).
6. Gates: houseEnter route extended darwaza->courtyard->stairs->
   gallery->room; animals 60s none inside compound; horseRide
   courtyard turn + room-door block; colliders/density/spawnGuard/
   minimap; tsc; full npm test; bundle; tester walked entry frame
   (not teleport) + courtyard/stair/gallery frames, worst first.

## 7. Decisions for Ratin (named)

- **D1** North expansion (Option B, true courtyard) vs in-footprint
  hall-with-rooms (Option A, no courtyard). Recommendation: B.
- **D2** Parametric-ours rusty (this spec, exact route, merged
  boxes) vs Mint CC0 shell (closed, would need surgery). Rec: ours.
- **D3** Horse allowed into courtyard to a tether (aangan life) vs
  horse blocked at darwaza like other stock. Rec: courtyard only.
  D3b: bike/scooter/cycle threshold law at darwaza.
- **D4** West alley: re-home cows (-12,32)/(-11,27) + lorry seed
  stays, vs accept cows milling at west wall. Rec: re-home cows.
- **D5** Upper front range: jharokha room + attic/store (no
  gallery) vs cut gallery through it (shallower rooms). Rec: attic.
