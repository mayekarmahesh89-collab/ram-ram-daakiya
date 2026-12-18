# Specialist 13 — Buildings / props environment cohesion

Build audited: r35 HEAD `4013123`, active Batch-1 scene in `game/index.html`
(buildings L14957–15018, props L13039–13320, materials L11340–11560,
chaupal L12844–13038). Legacy `?scene=legacy` facade houses (L1675–1819,
picture cutouts on all 4 faces) are NOT the live village — do not patch
them, and never port that facade trick into the live scene: Ratin rejected
flat picture buildings outright. Method: code audit only, no render taken
this pass; every visual claim below is marked code-proven or needs-proof.
No main-file edits made. Existing assets only (refinement phase law).

## Verdict in one line
The village is 11 buildings speaking three material languages — textured
PBR GLBs (shop/Yadro/rural), canvas-textured procedural (chaupal), and
untextured flat-colour props (`flatMat`, L11719) — with ink outline on
only 3 of them, 8 of 11 houses being clones of one 13×9.5 m compound, and
no haveli/temple/school/dhaba building at all (signboards only). Cohesion
is fixable without new assets: one palette/grade law, ink parity, clone
de-twinning, and prop texture/grounding parity.

## Inventory (live scene, code-proven)
| Asset | Count | Placement | Ink | Material |
|---|---|---|---|---|
| Dakghar shop GLB | 1 | (50,-2) facade W | yes `ink:true` | keepPBR |
| yadroA abandoned | 1 | (44,29.5) S bank | **no** | keepPBR |
| yadroLow | 1 | (45,-17) facade S | **no** | keepPBR |
| ruralA/B/D compounds | 8 clones, 3 variants cycled `i%3` | L14970–76, cardinal rots only | **no** | keepPBR + identical `compoundDress` |
| Chaupal (procedural) | 1 | (2.5,-3.8) | no (canvas brick/tile tex) | texMat/flatMat mix |
| Handpump GLB / postbox GLB | 3 / 1 | L14978–82 | yes | keepPBR + tint |
| Fence GLB / oak GLB | 10 / 6 | L15050–58 | no | keepPBR |
| Old bridge GLB + procedural W rail | 1 | (33,18) | no | keepPBR vs flatMat `0x6e5138` boxes |
| Procedural props | crateStack ×7, charpai ×5, matka ×5, marigolds ×7, laundry ×5, signBoard ×4, cones ×8 | L14959–15013 | no | flatMat solid colour, sharp BoxGeometry |

## Cohesion failures, worst first

### P0-1 Ink parity split (the shop is outlined, its neighbours are not)
`placeBuilding(...,{ink:true})` only for shop, handpumps, postbox
(L14958, 14980, 14982). Yadro pair + all 8 rural compounds get no hull,
so the hero hub reads ink-cel while the rest of the street reads raw
Sketchfab PBR — exactly the "mixed styles look odd together" failure.
Fix: `ink:true` on yadroA/yadroLow/rural clones (merged hull already
exists, `addInkMerged` L11494, 1 draw/building, diag≥0.80 m gate keeps
small clutter out). Watch: hull thick 0.016 m at compound scale is thin;
proof at 20 m and 45 m, raise HULL_ENV to 0.02 only if line vanishes.
Gate: opening frame + shop street frame — every building silhouette has
the same ink weight family as the shop.

### P0-2 Eight clones, one house (repetition is the village's biggest tell)
3 variants cycled over 8 spots, identical footprint, cardinal rotations
only (0/±π/2/π), and `compoundDress` (L13209) applies byte-identical
coping/pilasters/whitewash registers to every clone — its hash varies
only whitewash patches by x/z. From the road the player sees the same
compound 8 times. De-twin with existing assets only:
- Per-clone tint ladder via existing `tint` param of `placeBuilding`
  (multiply): whitewash cream `0xf2e6cc`, faded rose `0xe8c9b8`, pale
  teal-wash `0xc4d4c2`, brick-forward `0xd9b49a` — multiply ≤±12% so
  source texture stays dominant (vehicle colour lesson, r31).
- Mirror alternate clones (`scale.x=-1` on inner group; check winding/
  FrontSide — keepPBR forces FrontSide, mirrored clone needs material
  side flip or negative-determinant normal fix; proof or skip mirror).
- `compoundDress(x,z,rot,seed)`: vary pilaster count (4/5/6), coping
  colour from palette, whitewash coverage 0.3–0.8, plinth height ±0.06,
  and skip dress entirely on 2 clones (bare brick variant).
- Rotate 2 compounds off-cardinal by ±0.06–0.12 rad (village lanes are
  not a grid); re-derive colliders — footprintBoxes already handles rot.
- Vary scale 0.94/1.0/1.06 per clone (door head stays ≥2.0 m for 1.74
  hero: verify smallest clone door, L13495 canon note).
Gate: aerial + street proof — no two adjacent compounds share tint+dress
+scale; a stranger cannot count the clones.

### P0-3 Missing village anchors (signboards where buildings should be)
Vidyalaya is a signBoard at (-30,-14) with no school; no temple, dhaba,
haveli, dairy, water tank in the live scene at all — quest text and
signage promise a village the geometry doesn't contain. Existing-assets
fix (no downloads): re-dress 3 of the 8 rural clones as anchors —
school (whitewash tint + signBoard on its wall + fence run + flag pole
from laundry post geo), dhaba (marigold garland + charpai row + crate
stacks + signBoard), haveli (largest scale 1.06 + full compoundDress +
double matka/marigold flanking gate). This also breaks clone repetition
(P0-2) for free. Do NOT resurrect legacy facade cutouts for these.
Gate: each anchor identifiable in a screenshot without its sign text.

### P1-4 Three material languages → one grade law
GLB PBR (`keepPBR`: envMapIntensity 0.34, rough clamp 0.34–0.95) vs
chaupal canvas tex (env 0.15, rough 0.92) vs flatMat props (env 0.16,
rough 0.84, no map). Same sun, three responses: props read flat/solid
(the r31 "single-colour" complaint pattern), chaupal reads illustrated,
GLBs read photographic. Unify downward toward ink-cel, not upward:
- flatMat: add the existing canvas noise/brick/wood textures as maps
  (chaupal `brickTex`/`paveTex` pattern, L12850–12897) for crate wood,
  charpai timber, matka terracotta — one 256² canvas each, merged by
  material, 0 extra draws. Minimum: multiply a shared speckle map so no
  prop face is a perfect flat colour field.
- keepPBR buildings: envMapIntensity 0.34→0.22, roughness floor
  0.34→0.55 for building/props only (vehicles keep theirs) so walls
  stop specular-shining against matte chaupal.
- One palette law, write it in code: brick `#8f4f38–#9c5a3e`, mortar/
  whitewash `#d8c8a8–#e8dcc4`, timber `#5f3d28–#6e5138`, tile
  `#7e3b26–#a35638`, teal accent `#5d7a72`, marigold `#c96a2e/#d98a34`.
  Chaupal already lives in it; audit GLB tints and prop colours against
  it (crate greys `0x8a7a66/0x6f6255/0x9a8a70` are the worst offenders —
  weathered wood should be brown-family, not grey).
Gate: chaupal + shop + crate stack in one frame, one light — no asset
looks pasted from another game.

### P1-5 Prop geometry: sharp boxes vs warped world
Procedural props are raw `BoxGeometry` (L12667) with knife edges, while
GLBs/chaupal have bevelled, textured, irregular forms. Crate stacks got
plank strips on 4 faces (r31) but still perfect cubes in a row;
charpai legs are cylinders into dirt with no foot pads; signBoard posts
float-check is done but board is a slab. Cheap fixes: jitter crate
rotation ±0.06 rad and scale ±8% per crate (already jittered ±0.3 m
position — add rotation/scale), chamfer via scaling top face is not
available on BoxGeometry so use the ink hull on crate stacks instead
(silhouette break), add foot stones/blob under charpai legs and matka
(matka/marigolds currently have NO contact blob — only marigolds get a
camera sphere; check grounding in proof, they may float-read on dirt).
Gate: dialogue-distance frame of shop front props — nothing reads as a
grey slab or floats.

### P1-6 Grounding/AO inconsistency
Buildings get double AO skirt blobs (`placeBuilding` L13476–13485);
chaupal gets 2 blobs; handpump fallback gets 1; but matka, marigolds,
charpai, laundry posts, signBoards, cones get none — small props will
hover-read, especially on pale dirt lanes (`0xe2d2b2`). Add
`blobStatic` under every prop cluster (merged InstancedMesh, ~free):
matka r0.45, marigold r0.5, charpai 1.05×0.6 rotated, laundry posts
r0.35 ×2, signBoard r0.9, cone r0.35. Also dirt aprons: a flattened
dark-dirt decal disc under shop front/chaupal steps/handpumps (worn
earth where feet go) ties building to ground better than blob alone.
Gate: opening frame — every object touching ground has a contact pool.

### P2-7 Placement/story gaps
- East cluster (shop/yadroA/yadroLow) is dressed; west/north compounds
  get compoundDress only — no crates/charpai/laundry/matka at 5 of 8
  houses, so half the village reads uninhabited. Rule: every compound
  gets ≥3 life-sign props at its gate (deterministic hash pick from
  existing prop functions, no rng stream shift).
- Fences: 10 GLB segments in 3 runs, none attached to compounds —
  floating fence lines. Move runs to compound frontages/gaps.
- No utility poles/wires in live scene (legacy had them): village
  skyline is bare. Existing-assets: laundry-post geo + catenary tube
  (clothesline code pattern) along main road, 5–6 poles, sagging wire.
  Colliders + camera cyls per pole (r31 law).
- Test-strip cones + "परीक्षण पट्टी" sign at z=48 are dev furniture in
  the shipped village — gate behind `?test=1` or move out of sightline.
- Bridge west rail is flatMat boxes vs GLB east rail (L14995–15002):
  texture it with chaupal wood/brick canvas or tint-match measured GLB
  rail colour; currently two rails, two games.
Gate: drive the full ring road — no undressed house, no floating fence,
no dev props.

### P2-8 Scale/door audit (needs-proof)
Hero canon 1.74 m incl. pagdi; buildings placed at native GLB scale
(no height normalise for shop/yadro/rural — `placeBuilding` opts `{}`).
Verify in proof: shop door head, rural gate head, chaupal beam (3.12 m,
fine), handpump handle height, postbox slot height vs hero hand.
Any door <2.0 m or >2.4 m gets uniform scale on that building only.
Also yadroA depth 10.3 m on south bank (L14963) — confirm rear wall
doesn't crowd canal path/vehicle route in drive proof.

## Patch order for integrator (each independently shippable)
1. Ink parity (P0-1) — 3 call-site flags. Proof: shop street.
2. Clone de-twin: tints + compoundDress seed + 2 off-cardinal rots +
   scale ladder (P0-2). Proof: aerial + ring drive.
3. Anchor re-dress ×3 (P0-3) using existing props/signs.
4. flatMat texture maps + crate palette + keepPBR building grade (P1-4/5).
5. Contact blobs + dirt aprons everywhere (P1-6).
6. Life-sign rule per compound, fence relocation, poles/wires,
   test-strip gating, bridge rail match (P2-7).
7. Door/scale proof pass (P2-8), fix outliers only.

## Verification gates (worst-first proof, per Ratin's law)
- Frames: opening spawn, shop front dialogue distance, chaupal interior,
  yadroA rear (canal side), aerial clone count, ring-road drive,
  west compounds at golden angle. Timestamp + draw calls each.
- Numbers: draw calls before/after (ink hulls +3, blobs merged ~0,
  texture maps 0), FPS labelled SwiftShader-unverified until real device.
- Reject criteria: any flat picture facade, any grey-slab prop, any
  floating prop, two identical adjacent houses, signboard-only anchor.
