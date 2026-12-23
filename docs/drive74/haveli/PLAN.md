# Drive74 haveli — PLAN FIRST (darwaza -> courtyard -> stairs -> rooms)

Base: `drive72/lane13-integrator/repo` @ `aac9c27`. Scratch only:
`hidden_files/drive74/haveli/`. No downloads, no panel, no GitHub.
Gate0 UNPASSED until Ratin drives real Chrome; headless = framing/
contact/presence only, never feel/FPS/sound/touch. Opus 5.5 NOT run.

## 1. Diagnosis — why Drive73 frame 01 failed (measured, not guessed)

Tester (drive73/lane03, Drive72 bundle): teleport hero (-2,37) ->
pushed out to (-2,34.1), outside haveli bounds z>=35.13, hero absent
from frame, cow/buffalo standing inside the room. Interior exists;
entry/hero-inside unproven in pixels.

Root-cause chain, from source at aac9c27:

1. **Two cow homes are inside the hall.** `animals.ts` SPEC cow
   homes `[[-8,39.5],[-6,37],[13,44],[-25.5,46]]`, n=3, so cow-0/1
   spawn inside. Haveli inner faces x[-9.65,5.65] z[34.85,41.15]
   (centre (-2,38), walls x[-10,6] z[34.5,41.5]). The w03 comment
   says "(-9,40) inside haveli plinth" was re-homed — to (-8,39.5),
   still inside. Goat spare home `[2,36]` (6th, unused at n=5) is
   also inside: a trap if goat n ever rises.
2. **Haveli has no animal interior keep-out.** Dakghar got both
   halves in Drive32: threshold stop on movement
   (`insideDakghar(nx,nz)` blocks the step) and birth-inside exit in
   `resolveStatic` (exit south to apron). Haveli got neither, so
   spawned-inside cows stay, wander home+-7m inside, and any animal
   following the hero through the 1.76m darwaza stays in.
   `resolveStatic` vs wall segments cannot fix this: inside the
   hall no hard collider overlaps the animal, so nothing ejects it.
3. **Hero ejection is the floor slab, not the cow** (proven by
   re-capture after the cow fix: cows gone from the room in pixels,
   hero still ejected to exactly (-2,34.1)). Haveli floor top .40,
   stepUp .35: a hero placed at hall centre (-2,37) with ground
   footY ~0 has rise .40 > .35, so `supportAt` rejects the floor
   and `isClimbContact` treats the slab as a wall; shallowest-exit
   push from centre-inside the 15.3x6.3 slab is north (edge 34.85,
   2.15m) vs south 4.15m, landing on the back wall, whose push
   finishes at z34.1 = outer face 34.5 - r.35 - .05. Walking in
   (door step .17 -> plinth .34 -> floor .40, rises <=.17) and
   E step-through (landing footY .17, rise .23) never trigger it —
   only placement/knock/teleport into the centre at ground footY.
   Fix in `stepUp.ts`: centre deep inside a steppable/climbable
   footprint (contact pen > heroR+.10; support signedDist < -.10)
   is stood-in ground — suppress push, accept top as support.
   Riser approaches (centre outside) keep the stepUp gate; hard
   walls still push. Same law covers any future courtyard slab.

So entry was never broken at the darwaza — the hall was occupied
by cows AND its floor ejected a centre-placed hero.
Walk-in geometry already gates green in `houseEnter.test.ts`
(chabutra->hall, hall->chabutra, shut leaves block, open clear,
E step-through in/out, car-width wedges). What was missing:
animals out, and a pixel proof with hero inside.

## 2. Current haveli, measured (world metres, front = +z/south)

| Element | Measurement |
|---|---|
| Centre / footprint | (-2,38); walls x[-10,6] (16.0) z[34.5,41.5] (7.0), wall t .35, height to 6.9, cornice 6.95, chhatri top ~9.3 |
| Hall (only room) | inner x[-9.65,5.65] (15.3) z[34.85,41.15] (6.3), floor top .40, beams underside 3.25, slab 3.51 |
| Darwaza | gap x[-2.88,-1.12] (1.76 wide) in front wall z41.325+-.175, lintel bottom 3.5, double leaf .84+.84, hinges x-2.86/-1.14 z41.3, swing inside, plinth .34 |
| Approach | door step x[-3.1,-.9] z[41.6,42.3] top .17; veranda columns z42.3, x-8.25..4.25 step 2.5, r.17, arches; chhajja z[41.1,43.0] y3.6-3.95 |
| Chaupal | chabutra x[-7.2,3.2] z[43.0,46.4] top .32; steps z[46.4,47.1] top .16 |
| E step-through | in (-2,40.25), out (-2,42.10), atDoor \|dx\|<.72 within 1.45m of (-2,41.3) |
| Upper storey | facade only: windows y5.25, jharokha centre, no floor/rooms; roof flatY 7.10 via back ladder (base local (5.5,-4.55)) |
| Camera | HAVELI_ROOM clamp bounds x[-9.39,5.39] z[35.13,40.88], floorY .40, want 3.4 |
| Furniture | charpais x-9.02/5.02, almari (3.6,35.13), shelf (-7.4,35.1), trunk (-4.9,35.22), chauki (0.7,37.3), rug centre (-2,37.75) |

Site constraints (why the plan grows north, not south/east/west):
south = chaupal/chabutra + track + spawn sightline; west = Dakghar
x[-23,-13] (3.0m gap to haveli west wall x-10); east = johad
(20,40) rx9 (west edge x11, 5m from haveli east wall x6) + auto
seed (9,41); north = open grass z<34.5 (flooded field x[-57,-15]
z[13,35] is west, sarson x[19,57] z[11,33] east, tubewell (32,28)).
North strip x[-10,6] z[28.5,34.5] is clear of buildings/fields/
seeds (lorry seed (-14,31) is 4m west of the strip).

## 3. Target route — darwaza -> courtyard -> stairs -> rooms

Recommended (Option B): deepen north 6.0m, keep the shipped facade/
veranda/chaupal untouched. New compound 16.0 x 13.0
(x[-10,6], z[28.5,41.5]). Local coords below: origin (-2,38),
front +z, so local z = world z-38, local x = world x+2.

```
 local z +3.5  FRONT WALL (existing)  darwaza x[-.88,.88] gap
        +0.5..+3.15  FRONT RANGE: baithak W | deorhi C | store E
        -5.5..+0.5   SIDE RANGES W/E rooms + COURTYARD x[-4,4] (8x6, open sky)
        -9.15..-5.5  BACK RANGE: rooms + dog-leg STAIRS at west end
 local z -9.5  NEW BACK WALL (world z28.5)
```

- **Darwaza (existing, unchanged):** 1.76 gap, double leaf, step
  .17 -> plinth .34 -> floor .40 (two rises <=.17, stepUp .35 law).
  Deorhi behind it: x[-1.8,1.8] local (3.6 wide) z[0.5,3.15],
  so entry frames courtyard through a second arched opening
  x[-.9,.9] at z0.5 — no straight see-through to back rooms.
- **Courtyard (aangan):** x[-4,4] z[-5.5,0.5] local = 8.0x6.0 open
  to sky, floor .40 stone, centre tulsi/handpump point kept out of
  the 2.4m door axis, veranda strip 1.5 deep on W/E/back edges
  (columns r.14 at 2.5 spacing, chhajja y3.3) so rooms open under
  cover. Open sky = chase camera works unclamped; hero r.35 turns
  anywhere; a cow could physically fit, so animal keep-out must
  cover the whole compound, not just rooms (Phase 1 does this for
  the current hall; extend the same predicate).
- **Ground rooms:** baithak W front x[-7.65,-1.8] z[0.5,3.15]
  (5.85x2.65), store/rasoi E front mirrored; side rooms
  x[-7.65,-4]/[4,7.65] z[-5.5,0.5] (3.65x6.0, split at z-2.5 into
  two 3.65x3.0 each side if wanted); back rooms x[-1.8,7.65]
  z[-9.15,-5.5]. Room doors 1.0 wide x 2.1 high off courtyard/
  veranda/deorhi, single leaf swing inside, sill = floor .40
  (no step). Hero passage: 1.0 - 2*.35 = .30 slack; car-width
  r.95 wedges everywhere (gate it like the darwaza).
- **Stairs:** dog-leg in back-range west end, footprint
  x[-7.65,-4.4] z[-9.15,-5.5] (3.25x3.65). Rise floor .40 ->
  upper floor 3.51 (existing string-course slab level) = 3.11;
  18 risers x .173, tread .28, two flights of 9 (8 treads = 2.24
  run) + landing 1.05 deep, flight width 1.05, well gap .10,
  headroom over lower flight >=2.1 by construction (upper flight
  over landing only). Entry from courtyard NW corner through
  1.0 door at z-5.5; exit onto upper gallery. Step colliders:
  one steppable box per tread (top = tread y, stepUp .35 covers
  .173 riser), balustrade hard r.05 posts / rail nonSolid above
  1.0. This replaces ladder-only roof access for the upper floor;
  back ladder stays for roof (flatY 7.10) until a roof stair is
  decided.
- **Upper rooms:** floor slab 3.51 over front/side/back ranges
  only (courtyard stays open, gallery 1.5 deep around it at 3.51
  with railing), rooms mirror ground ranges, ceiling = roof slab
  underside ~6.77, height 3.26, existing upper windows y5.25 and
  jharokha become real openings onto gallery/front. Camera:
  per-room InteriorRoom clamps (dakghar/haveli pattern), gallery
  uses courtyard-open chase with railing keep-out.
- **Fallback (Option A, in-footprint only):** if north expansion
  is refused, repartition the 15.3x6.3 hall: deorhi centre,
  baithak W, rasoi E, stair along back wall to a mezzanine gallery
  at 3.51 over the back strip. No true courtyard (6.3 depth cannot
  hold rooms+open court+veranda: 2.65+1.5+... < 6.3 only by
  shrinking rooms to cells). Named honestly: Option A is a hall
  with rooms, not the darwaza->courtyard haveli Ratin described.

Phasing (each phase independently shippable, tests before pixels):
1. **This patch:** animals out + keep-out + walk-in proof (below).
2. North shell: side/back walls, courtyard floor/veranda, ground
   room partitions + doors, colliders, camera rooms, minimap/
   density/spawnGuard audits. Visuals procedural merged boxes in
   the existing rusty palette (no downloads; Mint/parametric
   decision still Ratin's — this plan is parametric-ours).
3. Stairs + upper slab/gallery/rooms + railing; ladder demoted to
   roof-only; seated/standing headroom + fall-to-courtyard law.
4. Dressing: courtyard life (charpai, tulsi, drying, NPC routine
   points), only after 2-3 walk clean.

## 4. Phase 1 patch (this lane)

Files (scratch repo copy, base aac9c27):
- `rebuild/src/world/animals.ts`
  - Cow homes -> `[[-12,32],[-11,27],[13,44],[-25.5,46]]`: west
    grazing strip between flooded field (east edge x-15) and
    haveli west wall (x-10), south of Dakghar, clear of the
    Phase-2 north strip (x>=-10) and chaupal sightline.
  - Goat spare home `[2,36]` -> `[7,35]` (east of haveli, west of
    johad edge x11).
  - Haveli keep-out mirroring Dakghar Drive32: import
    `insideHaveli`; threshold stop on the movement step; birth-
    inside/separation exit in `resolveStatic` to the door step
    south apron (x clamped to door column [-2.9,-1.1], z=42.55,
    target chabutra (x,44.5)) — an animal that somehow lands
    inside walks out the darwaza side, never through a wall.
  - Export `ANIMAL_HOMES` (all SPEC homes incl. spares) so the
    audit test can gate every home, not just spawned animals.
- `rebuild/src/world/animals.test.ts` — Drive74 block:
  every SPEC home outside haveli+dakghar; no animal spawns inside
  haveli; hero stands at (-2,37) 30s, no animal enters haveli
  (the tester teleport point, now stock-free); long-run 60s with
  hero inside, still none inside.
- `rebuild/src/world/houseEnter.test.ts` — explicit route
  assertion chabutra (-2,44.7) -> door step (-2,42.1) -> darwaza
  (-2,41.3) -> hall (-2,37) -> back aisle (-2,35.6)
  penetration-free at hero r.35 with leaves open.
- `rebuild/src/world/stepUp.ts` + `stepUp.test.ts` — centre-inside
  slab law above; exact haveli plinth/floor/back-wall fixture at
  (-2,37) ground footY (support .40, no push contact), riser
  unchanged, tall-step centre-inside vs riser split.

Verification: targeted `animals.test.ts` + `houseEnter.test.ts` +
`w08.test.ts` + `tsc --noEmit`; bundle + single haveli-interior
screenshot via drive73 harness pattern if time allows (boot ~142s,
shot lag ~2min: budget ~8min), hero teleported (-2,37) labelled
teleport, plus real E-entry frame if staging allows. Screenshot
is presence/framing only.

Risks/residuals: rng sequence unchanged (homes are data, spawn
jitter draws same count) but cow spawn pixels move west — opening
frame composition changes slightly, Ratin judges; hero wall-flip
resolve law unchanged (generic); courtyard/stairs/rooms are
Phase 2-3, NOT in this patch — do not claim them built.
