# Drive71 lane06 — houses: enter EVERY house + #6 overlap/vanish matrix

Base: `3063467` (scratch `work/` = `git archive 3063467 rebuild`; shared
repo/panel never edited). Drive70 lane06 is integrated at this base
(`eb87421`). Gate0 UNPASSED; headless ≠ feel. Opus 5.5 NOT run.
Sweep script kept in lane dir (`sweep71.mjs`, not shipped).

## Entry sweep (instance-by-instance, 14/14 dwellings)
Straight walk at door centre, E in from 1m out, E out from inside
landing, E probes offset ±0.9/±1.3m past the gap edge (must refuse):

| instance | prompt onset | E-in | E-out | offset refuse |
|---|---|---|---|---|
| house-a-ne / house-b-nw / house-b-ne / house-a-sw / house-a-se / house-b-s | 1.40m each | 6/6 | 6/6 | 4/4 each |
| dakghar, haveli | gated in houseEnter.test.ts (landmarkDoorState/stepThrough) | ✓ | ✓ | ✓ |
| far-hut@-128,-62 Pachhim khet | 1.40m | ✓ | ✓ | 4/4 |
| far-hut@138,-58 Purab khet | 1.35m | ✓ | ✓ | 4/4 |
| far-hut@-72,118 Uttar khet | 1.40m | ✓ | ✓ | 4/4 |
| far-hut@96,112 Sarson kinare | 1.40m | ✓ | ✓ | 4/4 |
| far-hut@18,-122 Dakshin khet | 1.40m | ✓ | ✓ | 4/4 |
| far-hut@-152,44 Pachhim kinare | 1.35m | ✓ | ✓ | 4/4 |

**14/14 enter, 14/14 exit, 48/48 offset probes refused** (12 probed
here + dakghar/haveli in the shipped suite). No entry regression at
3063467; Drive70 front-hint + hut wrong-side hint intact.

## #6 overlap matrix
Visual-OBB SAT separation (`obbSeparation`), all **91 pairs** of the
14 dwellings (8 registry + 6 far huts — huts were not in any shipped
pair gate before): **zero interpenetration; closest pair
dakghar~haveli clear by 2.50m**, every other pair farther. No
PROP_SPOTS prop centre inside any dwelling visual OBB. Now gated in
houseEnter.test.ts (+118 checks).

## #6 vanish matrix (8 bearings × each dwelling type)
Cull logic audited per instance: dakghar/haveli `cull:'never'`
(landmarks); 6 houses instanced, compaction sphere r9.5 @y2.6 vs OBB
half-diag 8.47m — conservative at every angle, cannot drop an
on-screen house; far huts + haveli are solid boxes in props chunks
(exact vertex bounding sphere + AABB cull expanded .05m —
conservative); placeholder and LOD silhouette are exactly the visual
OBB (no shrink/pop-overlap at GLB load or 120/105m LOD swap; trim
90/82m and interior 45/38m nearest-point culls hysteresis-banded).

GLB backface raycast (FrontSide opaque treatment in testLoop: a
first-hit backface is culled on screen = hole). 861 rays/bearing,
dist 20m, heights 1.7m and 7m, bearings 0–315°:
- **house-a (all 6 instances)**: front-face first hit 462–768/861 per
  bearing; backface-first **0 at 14/16 bearing-height cells, 1 ray**
  at 180°/h1.7 (glass_curtain) and 225°/h1.7 (wall). Exterior shell
  is closed — houses do not hole/vanish by viewing angle outside.
- **dakghar**: backface-first only window_glass (8–24 rays, W/SW/NW —
  treated DoubleSide in testLoop, renders) and calendar plane
  (3–4 rays through window; single-sided plane, invisible from
  behind — cosmetic, inside only).
- **Inside house centre, 8 look dirs: 231/231 backface-first every
  direction** — the GLB shell contributes nothing from inside; the
  interior liners are the only wall. That exposed the one real bug:

### Bug found + fixed: interior liner corner slits (all 6 houses)
Liner/floor/ceiling ends were exact-fit (liner x[-6.18,5.82] vs
inner faces [-6.19,5.83], top y2.55 exactly touching ceiling bottom
2.55), leaving 1cm vertical corner slits + a zero-overlap horizontal
seam — see-through hairlines to outside at grazing angles, i.e.
vanish-by-angle from inside. Fix in `houseInterior.ts`: liner,
dado, floor and ceiling ends embed ≥4cm into the GLB walls and
liner height 2.26→2.34 embeds into floor/ceiling. Proud faces
unchanged (no visual/collider change from inside); ends hidden in
the wall. Sealed state gated in houseEnter.test.ts. Huts/haveli
need no fix (solid wall boxes, corners meet, ceiling inside walls).

Known distance pops (by design, not angle vanish, left for perf
lane): trim prim (doors/windows/columns, 84% of house tris) drops
at 90m in clear air (day fog starts 115m); interior liners cull at
45m nearest-point; silhouette swap 120m past fog start.

## Files (2)
- `rebuild/src/world/houseInterior.ts` — liner/dado/floor/ceiling
  ends embed into GLB walls; liner height embeds floor/ceiling.
- `rebuild/src/world/houseEnter.test.ts` — #6 matrix gates: 91-pair
  dwelling separation incl. far huts, compaction-sphere coverage,
  silhouette/placeholder = visual OBB, landmark cull-never, liner
  seal vs HOUSE_INNER.

## Test evidence (headless; Gate0 unpassed, PASS ≠ feel)
- `houseEnter.test.ts`: **446 PASS / 0 FAIL** (was 328; +118 matrix)
- `farHuts.test.ts`: **265 PASS / 0 FAIL** · `w08.test.ts` 251+254 ok
  · `main-glue.test.ts`: 125 checks ok
- PATCH.diff `git apply --check` + apply on pristine 3063467 copy,
  re-ran houseEnter/farHuts/main-glue there: 446/0, 265/0, 125 ok.
- NOT run: full `npm test`, tsc (no node_modules in scratch),
  browser/Chrome playtest, screenshots. Interior/door/camera feel
  and the liner seam in real Chrome remain unjudged (Gate0).
