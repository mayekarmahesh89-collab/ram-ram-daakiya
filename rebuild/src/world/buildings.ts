// Building placements, single source for testLoop visuals/colliders and
// the trace road-clearance audit. Drive7: shop was at (-18,63) — 0.82m
// from the road centreline (ellipse south edge at x=-18 is z=63.8), i.e.
// ON the road. Now (-18,44), inside the loop behind the Dakghar.
export interface BuildingPlacement {
  // Drive28 B9 (L2 T2): the registry. One entry per building, consumed by
  // visuals (placeGLB + placeholder), colliders, camera boxes (via
  // boxColliders), trees/height footprint checks and the trace audit.
  // hw/hd = collider OBB half-extents; visual OBB defaults to the same
  // box (visualHw/visualHd/visualH override where they honestly differ,
  // e.g. haveli cornice). cx/cz = OBB centre offset in local space.
  // h = visual height (placeholder massing + census). All values measured
  // from the GLB accessor/node bounds: house-a/b union over ALL prims
  // 12.999x5.272x9.485m centre (0,0) (Drive42 w12: wall z -4.521..3.645,
  // roof z -4.742..3.945, but trim/porch z ..+4.742, x -3.06..3.12,
  // y 0..2.65. Drive32 w11 recorded hd=4.34/cz=-0.40 from wall+roof
  // only, so placeholder+silhouette+pre-load collider cut the porch
  // off by 0.80m, the LOD swap popped it, tree-crown pruning missed
  // the porch strip, and censusBuilding errored >2% on every house
  // load — placeGLB's post-load collider already used the true union,
  // so this only aligns pre-load/placeholder/silhouette with it); dakghar
  // visual 10.5x4.66x10.64m centre (0,+0.59). placeGLB re-measures on load and
  // censuses against these (censusBuilding, 2% tolerance).
  id: string;
  url: string; x: number; z: number; rotY: number; targetW?: number;
  hw: number; hd: number; h: number; cx: number; cz: number;
  visualHw?: number; visualHd?: number; visualH?: number;
  landmark: boolean;   // Dakghar/haveli: never frustum-culled, matrix-probed
  enterable: boolean;  // Drive29 w08: Dakghar true (dakghar.ts interior)
  // Culling policy, chosen per building and recorded (L2 T2): landmarks
  // 'never'; houses 'padded-sphere' (geometry sphere radius +10%).
  cull: 'never' | 'padded-sphere';
  lods: readonly string[]; // Drive29 w08: houses ['full','silhouette'] (houseLod.ts)
  tint?: { wall: [number,number,number]; roof: [number,number,number]; trim: [number,number,number]; curtain?: [number,number,number] };
}
/** Registry entry for a procedural building (no GLB to load/census). */
export type RegistryEntry = Omit<BuildingPlacement, 'url'> & { url: string | null };
export const RUSTY_HOUSE_TINT: NonNullable<BuildingPlacement['tint']> = {
  wall: [.82,.62,.47], roof: [.62,.38,.28], trim: [.48,.30,.22] }; // Drive60 w05 one rusty theme
// Drive62 lane10: house-b.glb deleted — its BIN chunk was byte-identical
// to house-a.glb (same geometry/textures, 289,224 B); only material
// baseColorFactors differed (A: wall/roof/trim 1,1,1, glass_curtain
// .62,.58,.46; B: wall .74,.90,.78, roof 1,.70,.55, trim .55,.85,.80,
// glass_curtain .70,.60,.42). Final colour = baseColorFactor x
// instanceColor tint, so B placements load house-a.glb with the B
// factors folded into the tint (curtain = B/A ratio, >1 is legal in
// the float instanceColor attribute). Pixel-identical, one GLB
// (294,192 raw / ~188,680 base64-gzip) and 4 instanced draws saved;
// all six houses now share one InstancedMesh set. Silhouette tint
// also picks up the B factors (previously ignored there).
export const RUSTY_HOUSE_TINT_B: NonNullable<BuildingPlacement['tint']> = {
  wall: [.82*.74,.62*.90,.47*.78], roof: [.62*1,.38*.70,.28*.55],
  trim: [.48*.55,.30*.85,.22*.80], curtain: [.70/.62,.60/.58,.42/.46] };
// Drive81 lane14: per-house tint variants. Six houses shared one
// geometry AND only two tints (3+3 exact clones) — Ratin's "houses
// same colours" (78/15 named this the follow-up cell). Each house
// now scales its family tint by a small authored multiplier
// (sun-bleached / dustier / redder plaster), bounded so wall
// luminance stays <= the A-family .652 cap and r>g>b warm order
// holds; curtain ratio untouched. Data-only: tint already flows
// to instanced mesh, placeholder and silhouette in testLoop.
type HouseTint = NonNullable<BuildingPlacement['tint']>;
const houseTint = (base: HouseTint,
    m: [number, number, number]): HouseTint => ({
  wall: [base.wall[0] * m[0], base.wall[1] * m[1], base.wall[2] * m[2]],
  roof: [base.roof[0] * m[0], base.roof[1] * m[1], base.roof[2] * m[2]],
  trim: [base.trim[0] * m[0], base.trim[1] * m[1], base.trim[2] * m[2]],
  ...(base.curtain ? { curtain: base.curtain } : {}),
});
export const BUILDINGS: BuildingPlacement[] = [
  // Drive34 (w71/w88 rebase): original procedural Dakghar GLB
  // (authored 1:1, front +Z, origin building centre at floor)
  // replaces the salvage shop.glb + INTERIOR_BOXES/PORTAL/FACADE
  // hacks. hw/hd/h = wall footprint (dakghar.ts DAKGHAR, colliders
  // unchanged); visual OBB = measured GLB union x[-5.25,5.25]
  // y[0,4.66] z[-4.73,5.91] (proud steps/postbox/blade + roof tank),
  // centre z +0.59 — census and the placeholder use it, so neither
  // pops at load. No targetW: 1:1.
  { id: 'dakghar', url: 'assets/dakghar.glb', x: -18, z: 44, rotY: 0, hw: 5.0, hd: 4.48, h: 4.09, cx: 0, cz: 0.59, visualHw: 5.25, visualHd: 5.32, visualH: 4.66, landmark: true, enterable: true, cull: 'never', lods: ['full'] },
  { id: 'house-a-ne', url: 'assets/house-a.glb', x: 15, z: 50, rotY: Math.PI + .15, hw: 6.5, hd: 4.742, h: 5.27, cx: 0, cz: 0, landmark: false, enterable: true, cull: 'padded-sphere', lods: ['full', 'silhouette'],
    tint: RUSTY_HOUSE_TINT },
  { id: 'house-b-nw', url: 'assets/house-a.glb', x: -34, z: 47, rotY: Math.PI - .3, hw: 6.5, hd: 4.742, h: 5.27, cx: 0, cz: 0, landmark: false, enterable: true, cull: 'padded-sphere', lods: ['full', 'silhouette'],
    tint: RUSTY_HOUSE_TINT_B },
  { id: 'house-b-ne', url: 'assets/house-a.glb', x: 38, z: 45, rotY: Math.PI + .4, hw: 6.5, hd: 4.742, h: 5.27, cx: 0, cz: 0, landmark: false, enterable: true, cull: 'padded-sphere', lods: ['full', 'silhouette'],
    tint: houseTint(RUSTY_HOUSE_TINT_B, [.97, 1.0, 1.10]) },
  { id: 'house-a-sw', url: 'assets/house-a.glb', x: -58, z: -34, rotY: .7, hw: 6.5, hd: 4.742, h: 5.27, cx: 0, cz: 0, landmark: false, enterable: true, cull: 'padded-sphere', lods: ['full', 'silhouette'],
    tint: houseTint(RUSTY_HOUSE_TINT, [.93, .97, 1.05]) },
  { id: 'house-a-se', url: 'assets/house-a.glb', x: 60, z: -36, rotY: -.7, hw: 6.5, hd: 4.742, h: 5.27, cx: 0, cz: 0, landmark: false, enterable: true, cull: 'padded-sphere', lods: ['full', 'silhouette'],
    tint: houseTint(RUSTY_HOUSE_TINT, [1.0, .94, .88]) },
  { id: 'house-b-s', url: 'assets/house-a.glb', x: 0, z: -53, rotY: 0, hw: 6.5, hd: 4.742, h: 5.27, cx: 0, cz: 0, landmark: false, enterable: true, cull: 'padded-sphere', lods: ['full', 'silhouette'],
    tint: houseTint(RUSTY_HOUSE_TINT_B, [1.06, .96, .90]) },
];
/** Drive25 haveli, Drive126 compound: procedural (testLoop merged
 *  props draw, no GLB, merged props mesh is frustumCulled=false so
 *  cull:'never' is already true). Front=+z. Footprint is the whole
 *  darwaza-courtyard compound (haveli2 COMPOUND local z[-9.5,3.5],
 *  centre cz=-3, hd=6.5; visual incl. cornice z[-9.8,3.75] cz=-3.025
 *  hd=6.775, chhatri top ~8.4m). Height pads + tree pruning read
 *  this, so the north range gets a flattened pad and no tree spawns
 *  in the courtyard. Veranda/chabutra/clothesline sub-OBBs are L2 T3. */
export const HAVELI: RegistryEntry = {
  id: 'haveli', url: null, x: -2, z: 38, rotY: 0, hw: 8, hd: 6.5,
  h: 8.4, cx: 0, cz: -3, visualHw: 8.25, visualHd: 6.775,
  landmark: true, enterable: true, cull: 'never', lods: ['merged'], // w06: door opening + wall segments
};
/** Every building in the village, GLB and procedural (L2 T2 registry). */
export const BUILDING_REGISTRY: RegistryEntry[] = [...BUILDINGS, HAVELI];
export const FOOTPRINTS = BUILDING_REGISTRY;

/** Drive44 w10 house collider composite (house-a/b share geometry).
 *  The single union-OBB collider (hw6.5 hd4.742, y0..5.27) sealed
 *  mostly-empty air: measured GLB sections at y0.6/1.2 (triangle/
 *  plane intersection, both files identical) put the wall block at
 *  x[-6.435,6.084] z[-2.600,3.542] top2.838; behind it a veranda
 *  platform (top.286, x[-4.88,6.19] z[-4.52,-2.60]) under the roof
 *  eave (roof z[-4.742,3.945] y2.407..5.272) on 3 posts
 *  (x.85/3.53/5.97, z-4.375); in front a trim porch/stair mass
 *  x[-3.056,-1.291] z[3.542,4.742] y<=1.555 and a railing
 *  x[2.61,3.123] z[4.34,4.62]. So the union OBB was an invisible
 *  wall 2.14m behind the back wall and 1.20m in front of the front
 *  wall (hero r.35 stopped 2.49m/1.55m centre-to-wall), 123.3m2 of
 *  hard footprint for ~79m2 of body-height solid. Composite below
 *  is in house-local coords (cx/cz = centre offset, hw/hd or r);
 *  testLoop rotates it per placement. Visual OBB / placeholder /
 *  silhouette / census keep the union extents — only collision
 *  stops pretending the eaves are walls. Roof stays nonSolid:
 *  vehicle/NPC resolve passes no footY (2D contact), so a hard
 *  overhead box would wall the veranda for them again. */
export interface HouseColliderSpec {
  name: string; cx: number; cz: number; hw?: number; hd?: number; r?: number;
  y0: number; y1: number; cls: 'hard' | 'steppable' | 'climbable' | 'nonSolid';
  material: string; stepUp?: number; nonSolidReason?: string; role?: string;
}
export const HOUSE_COLLIDERS: HouseColliderSpec[] = [
  // Drive59 w01: solid 'wall' OBB replaced by perimeter segments with
  // a real door gap in the veranda (-z) wall at the measured GLB door
  // x[-3.15,-1.91] (houseInterior.ts HOUSE_DOOR). Drive126: the +z
  // front wall gets the same treatment — a real front door gap
  // x[-2.79,-1.55] under the porch (houseInterior HOUSE_FRONT_DOOR;
  // testLoop cuts the GLB wall tris in the bay + splits the liner),
  // so the obvious porch entry works and the veranda door is the
  // second way in, not a secret. Interior floor is steppable at
  // plinth top .29; per-house variant partition/furniture colliders
  // live in houseInterior.houseVariantColliders (houses differ now).
  { name: 'wall-front-w', cx: -4.6125, cz: 3.456, hw: 1.8225, hd: 0.086,
    y0: 0, y1: 2.838, cls: 'hard', material: 'brick' },
  { name: 'wall-front-e', cx: 2.267, cz: 3.456, hw: 3.817, hd: 0.086,
    y0: 0, y1: 2.838, cls: 'hard', material: 'brick' },
  { name: 'front-door-lintel', cx: -2.17, cz: 3.456, hw: 0.62, hd: 0.086,
    y0: 2.24, y1: 2.838, cls: 'nonSolid', material: 'brick',
    nonSolidReason: 'front door lintel above 2.24m head clearance' },
  { name: 'wall-back-w', cx: -4.7925, cz: -2.46, hw: 1.6425, hd: 0.14,
    y0: 0, y1: 2.838, cls: 'hard', material: 'brick' },
  { name: 'wall-back-e', cx: 2.087, cz: -2.46, hw: 3.997, hd: 0.14,
    y0: 0, y1: 2.838, cls: 'hard', material: 'brick' },
  { name: 'wall-side-w', cx: -6.31, cz: 0.525, hw: 0.125, hd: 2.845,
    y0: 0, y1: 2.838, cls: 'hard', material: 'brick' },
  { name: 'wall-side-e', cx: 5.959, cz: 0.525, hw: 0.125, hd: 2.845,
    y0: 0, y1: 2.838, cls: 'hard', material: 'brick' },
  { name: 'door-lintel', cx: -2.53, cz: -2.46, hw: 0.62, hd: 0.14,
    y0: 2.24, y1: 2.838, cls: 'nonSolid', material: 'brick',
    nonSolidReason: 'house door lintel above 2.24m head clearance' },
  { name: 'floor', cx: -0.18, cz: 0.525, hw: 6.0, hd: 2.825,
    y0: 0, y1: 0.29, cls: 'steppable', material: 'concrete', stepUp: 0.35 },
  { name: 'interior-west', cx: -4.35, cz: 0.35, hw: 1.0, hd: 0.7,
    y0: 0.29, y1: 2.2, cls: 'hard', material: 'wood' },
  // Drive126 porch: the trim porch mass splits into hard cheeks +
  // a steppable platform bay at the front door, with two authored
  // step tiers proud of it (tops .095/.19/.286, riser .096). The
  // 'porch-ramp' role tells obstacle.ts/rockBump.ts to judge the
  // tier riser, not the absolute top, so light gaadi (scooter/auto/
  // sedan/cycle) mount the porch bay step by step instead of
  // wall-stopping on a .286 square riser their tyre cannot climb.
  // Away from the bay the porch/veranda edge stays the Drive72 law.
  { name: 'porch-cheek-w', cx: -2.923, cz: 4.142, hw: 0.133, hd: 0.60,
    y0: 0, y1: 1.56, cls: 'hard', material: 'brick' },
  { name: 'porch-cheek-e', cx: -1.4205, cz: 4.142, hw: 0.1295, hd: 0.60,
    y0: 0, y1: 1.56, cls: 'hard', material: 'brick' },
  { name: 'porch-platform', cx: -2.17, cz: 4.142, hw: 0.62, hd: 0.60,
    y0: 0, y1: 0.286, cls: 'steppable', material: 'concrete',
    stepUp: 0.35, role: 'porch-ramp' },
  { name: 'porch-step-2', cx: -2.17, cz: 4.942, hw: 0.85, hd: 0.20,
    y0: 0, y1: 0.19, cls: 'steppable', material: 'concrete',
    stepUp: 0.35, role: 'porch-ramp' },
  { name: 'porch-step-1', cx: -2.17, cz: 5.342, hw: 1.05, hd: 0.20,
    y0: 0, y1: 0.095, cls: 'steppable', material: 'concrete',
    stepUp: 0.35, role: 'porch-ramp' },
  { name: 'front-rail', cx: 2.8665, cz: 4.48, hw: 0.2565, hd: 0.14,
    y0: 0, y1: 1.2, cls: 'hard', material: 'wood', role: 'porchpost' },
  // Veranda: east segment keeps the 'veranda' name/support; the door
  // bay (x[-3.9,-1.16]) is porch-ramp tiers like the front porch, so
  // Ratin's rear-tyres-onto-porch works for light gaadi at the bay.
  { name: 'veranda', cx: 2.515, cz: -3.56, hw: 3.675, hd: 0.96,
    y0: 0, y1: 0.286, cls: 'steppable', material: 'concrete', stepUp: 0.35 },
  { name: 'veranda-w', cx: -4.39, cz: -3.56, hw: 0.49, hd: 0.96,
    y0: 0, y1: 0.286, cls: 'steppable', material: 'concrete', stepUp: 0.35 },
  { name: 'veranda-bay', cx: -2.53, cz: -3.56, hw: 1.37, hd: 0.96,
    y0: 0, y1: 0.286, cls: 'steppable', material: 'concrete',
    stepUp: 0.35, role: 'porch-ramp' },
  { name: 'veranda-step-2', cx: -2.53, cz: -4.72, hw: 1.55, hd: 0.20,
    y0: 0, y1: 0.19, cls: 'steppable', material: 'concrete',
    stepUp: 0.35, role: 'porch-ramp' },
  { name: 'veranda-step-1', cx: -2.53, cz: -5.12, hw: 1.75, hd: 0.20,
    y0: 0, y1: 0.095, cls: 'steppable', material: 'concrete',
    stepUp: 0.35, role: 'porch-ramp' },
  { name: 'plinth', cx: 0.655, cz: 3.5935, hw: 5.535, hd: 0.0515,
    y0: 0, y1: 0.286, cls: 'steppable', material: 'concrete', stepUp: 0.35 },
  { name: 'veranda-stair', cx: -3.35, cz: -2.88, hw: 0.24, hd: 0.17,
    y0: 0.286, y1: 0.50, cls: 'climbable', material: 'brick', stepUp: 0.55 },
  ...[0.85, 3.53, 5.97].map((cx, i): HouseColliderSpec => ({
    name: `veranda-post-${i}`, cx, cz: -4.375, r: 0.06,
    y0: 0.286, y1: 2.407, cls: 'hard', material: 'wood', role: 'porchpost' })),
  { name: 'roof', cx: 0, cz: -0.3985, hw: 6.499, hd: 4.3435,
    y0: 2.407, y1: 5.272, cls: 'nonSolid', material: 'brick',
    nonSolidReason: 'house roof/eaves overhead; wall/porch/posts block below' },
];

/** Visual OBB (local half-extents + height + centre offset). */
export const visualOBB = (b: RegistryEntry) => ({
  hw: b.visualHw ?? b.hw, hd: b.visualHd ?? b.hd, h: b.visualH ?? b.h, cx: b.cx, cz: b.cz,
});
/** Collider OBB (local half-extents + centre offset). */
export const colliderOBB = (b: RegistryEntry) => ({ hw: b.hw, hd: b.hd, cx: b.cx, cz: b.cz });

/** Async placeholder spec (L2 T2): clay massing box with the exact visual
 *  OBB, present from t=0 so a slow/failed GLB is never an invisible wall.
 *  World centre = placement + rotated local centre offset (THREE rotY). */
export function placeholderSpec(b: RegistryEntry) {
  const v = visualOBB(b), cos = Math.cos(b.rotY), sin = Math.sin(b.rotY);
  return {
    id: b.id, w: 2 * v.hw, h: v.h, d: 2 * v.hd, rotY: b.rotY,
    x: b.x + v.cx * cos + v.cz * sin, z: b.z - v.cx * sin + v.cz * cos,
  };
}

export interface MeasuredBounds { hw: number; hd: number; h: number; cx: number; cz: number; baseY: number; prims: number }
export interface CensusMismatch { field: string; registry: number; measured: number; pct: number }
export interface CensusEntry { id: string; url: string | null; prims: number; ok: boolean; mismatches: CensusMismatch[] }

/** Bounds census (L2 T2): measured local bounds (union of every prim's
 *  box, taken pre-rotation in placeGLB) vs the registry visual OBB.
 *  Tolerance 2%; centre offsets are judged against the OBB half-extent
 *  (registry centre is 0 today, so a bare % would be meaningless), and
 *  the base must sit on y=0 within 5cm. Pure: trace-gated, DOM-free. */
export function censusBuilding(b: RegistryEntry, m: MeasuredBounds): CensusEntry {
  const v = visualOBB(b), mismatches: CensusMismatch[] = [];
  const chk = (field: string, registry: number, measured: number, ref: number) => {
    const pct = Math.abs(measured - registry) / Math.max(Math.abs(registry), ref) * 100;
    if (pct > 2) mismatches.push({ field, registry, measured, pct });
  };
  chk('hw', v.hw, m.hw, v.hw); chk('hd', v.hd, m.hd, v.hd); chk('h', v.h, m.h, v.h);
  chk('cx', v.cx, m.cx, v.hw); chk('cz', v.cz, m.cz, v.hd);
  if (Math.abs(m.baseY) > .05)
    mismatches.push({ field: 'baseY', registry: 0, measured: m.baseY, pct: Math.abs(m.baseY) / v.h * 100 });
  return { id: b.id, url: b.url, prims: m.prims, ok: mismatches.length === 0, mismatches };
}
/** Prop placements as data (Drive24 W24 P1 un-bury; audited vs OBBs).
 *  Drive29 w08 SAT fix (B10 46 fails): circle colliders for rectangular
 *  props were the mismatch class (charpai r=1.05 over a 0.97x1.9 m bed,
 *  crate r=0.62 over 0.86 m square...). `box` = visual OBB half-extents
 *  + centre offset measured from the testLoop builders; testLoop pushes
 *  it as a boxCollider (rot=ry). `r` now only for round props and is
 *  the true visual radius, pre-scale (place() multiplies by s). */
export interface PropSpot { kind: string; x: number; z: number; ry: number; s: number; r: number; y?: number;
  box?: { hw: number; hd: number; ox: number; oz: number } }
const CH = { hw: .49, hd: .96, ox: 0, oz: 0 };        // charpai bed+rails
const HP = { hw: .83, hd: .42, ox: -.11, oz: 0 };     // handpump handle..bucket
const DG = { hw: 1.13, hd: .40, ox: .10, oz: .13 };   // dung rows + pile
const CR = { hw: .43, hd: .43, ox: 0, oz: 0 };        // crate slats
const SK = { hw: .72, hd: .56, ox: .28, oz: .12 };    // two sacks
export const PROP_SPOTS: PropSpot[] = [
  { kind:'haystack', x:-45, z:50, ry:.4, s:1.15, r:1.7 },
  { kind:'haystack', x:49, z:48, ry:2.1, s:1, r:1.6 },
  { kind:'haystack', x:-63, z:-39.4, ry:.4, s:1.05, r:1.6 },
  { kind:'haystack', x:87.5, z:-48, ry:.7, s:1.2, r:1.7 }, // w06: clear of tree-58 trunk (probe L2)
  { kind:'charpai', x:-5.2, z:44.7, ry:.12, s:1, r:1.05, y:.32 },
  { kind:'charpai', x:1.2, z:44.9, ry:1.42, s:1, r:1.05, y:.32 },
  { kind:'charpai', x:-48, z:-20, ry:.9, s:1, r:1.05 },
  { kind:'handpump', x:-10, z:51, ry:-.7, s:1, r:.72 },
  { kind:'handpump', x:43.7, z:49.6, ry:2.4, s:1, r:.72 },
  { kind:'handpump', x:8, z:-50, ry:.6, s:1, r:.72 },
  { kind:'dungStack', x:-26, z:50, ry:.15, s:1, r:1.25 },
  { kind:'dungStack', x:23.5, z:51.5, ry:Math.PI, s:1, r:1.25 },
  { kind:'dungStack', x:30, z:52, ry:-.3, s:.9, r:1.25 },
  { kind:'dungStack', x:69.4, z:-33, ry:.8, s:1, r:1.25 },
  { kind:'crate', x:-12.5, z:52, ry:.3, s:1, r:.62 },
  { kind:'crate', x:-12.4, z:52.1, ry:-.15, s:.92, r:0, y:.64 },
  { kind:'crate', x:22.5, z:48.6, ry:-.4, s:1, r:.62 }, // w06: clear of tree-76 trunk
  { kind:'crate', x:-38.7, z:52.3, ry:.55, s:1, r:.62 },
  { kind:'crate', x:-8.1, z:-51, ry:.2, s:1, r:.62 },
  { kind:'crate', x:52, z:-23.3, ry:-.8, s:1, r:.62 }, // w06: clear of tree-2 buttress r1.69
  { kind:'sacks', x:-15.8, z:53.6, ry:.5, s:1, r:1.0 }, // Drive32 w09: was (-14,52) interpenetrating crate+postbox (hidden while sacks were soft)
  { kind:'sacks', x:25.6, z:50.2, ry:1.4, s:1, r:1.0 },
  { kind:'sacks', x:8.2, z:-52, ry:.3, s:1, r:1.0 },
];
/** Recorded non-solids (B10: r=0 with no reason = FAIL). Every visual
 *  with no collider must appear here with its reason, or get one. */
export const PROP_GHOSTS = [
  { id: 'seat:dadi-charpai', reason: 'seat/interactable two-shot, steppable' },
  { id: 'crate:stacked', reason: 'nonSolid, rests on solid crate below' },
  { id: 'stones', reason: 'ghost, half-buried scatter <0.35m, drive-over' },
  { id: 'haveli-chhajja', reason: 'ghost, overhead >3.6m' },
  { id: 'clothesline-cloth', reason: 'ghost, cloth at 1.55-2.5m on solid poles' },
] as const;
/** Drive32 v07 Haryana detail sites (chaupal/peepal/johad/tubewell).
 *  Single source for testLoop builders, trees.ts sacred peepal and
 *  seats.ts moodhas. Audited vs chabutra (-2,44.7 hw5.2 hd1.7 top.32),
 *  charpais (-5.2,44.7)/(1.2,44.9), track x=2, house-a-ne (15,50),
 *  johad (20,40 rx9 rz7) and sarson field (38,22). */
export const CHAUPAL_MOODHAS = [
  { x: -3.6, z: 45.5, facing: .18 }, { x: -0.4, z: 45.6, facing: -.12 },
  { x: -6.3, z: 45.9, facing: .55 }, // west end, peepal shade; east end is the x=2 track
] as const;
export const MOODHA_H = .42; // woven stool height; sits on chabutra .32
export const SACRED_PEEPAL = { x: -9.3, z: 45.5, scale: 1.15, rotY: .7 } as const;
/** Drive36 w04: sacred peepal trunk collider override. Generic tree
 *  r=0.62*trunkR*scale*girth (=1.37 here) models root flare, but this
 *  flare is buried in the brick ring (r1.65, top .39); visible trunk
 *  at body height is the whitewash cylinder r<=.76 (testLoop
 *  peepalRing). r=.76/y0=.39: no invisible wall, shrine inner edge
 *  .87 clear by .11, hero can stand on the ring (1.11..1.65). */
export const SACRED_PEEPAL_COLLIDER = { r: .76, y0: .39 } as const;
/** Drive51 w13: the whitewash/collider intent above was never true of
 *  the instanced trunk -- measured on the shipped geometry (edge
 *  sampling of trees-trunks instance at SACRED_PEEPAL), bark extent
 *  from the collider centre was 1.42m at ring height (y.35-.9) and
 *  1.08m at y.9-1.7, i.e. hero/NPC body circle (r.35, stopped at
 *  1.11m) overlapped visible bark by up to .57m at hip height --
 *  the worst walk-through skin in the registry (next tree: .19m).
 *  The probe could not see it: manifest visual = collider shape.
 *  Fix at the visual, not the collider (r1.42 would seal the ring
 *  annulus + shrine): trees.ts scales this one trunk's x/z by
 *  SACRED_TRUNK_K so bark sits inside the whitewash cylinder
 *  (r.70-.76, y.35-1.50) as documented; crown/branches/ring and
 *  every other tree unchanged, rand sequence untouched.
 *  v07.test.ts asserts measured extent <= collider r + .02. */
export const SACRED_TRUNK_K = .52;
export const TUBEWELL = { x: 32, z: 28, ry: .28 } as const; // integrator: clear w13b track // +x khal runs NE into sarson

/** Exact distance from a point to the ellipse centreline (a sin t, b cos t)
 *  by coarse scan + local refinement. Audit-only, not per-frame. */
export function ellipseDist(x: number, z: number, a: number, b: number): number {
  let best = 1e9, bt = 0;
  for (let i = 0; i < 720; i++) {
    const t = i / 720 * Math.PI * 2;
    const d = Math.hypot(x - Math.sin(t) * a, z - Math.cos(t) * b);
    if (d < best) { best = d; bt = t; }
  }
  for (let step = .01; step > 1e-6; step /= 2) {
    for (const s of [-step, step]) {
      const t = bt + s;
      const d = Math.hypot(x - Math.sin(t) * a, z - Math.cos(t) * b);
      if (d < best) { best = d; bt = t; }
    }
  }
  return best;
}

/** Minimum centreline distance over a rotated box's perimeter.
 *  THREE rotation.y=rot maps local (lx,lz) -> world
 *  (lx cos rot + lz sin rot, -lx sin rot + lz cos rot). */
export function boxRoadClearance(b: BuildingPlacement, a: number, bb: number): number {
  const cos = Math.cos(b.rotY), sin = Math.sin(b.rotY);
  let min = 1e9;
  const N = 40;
  for (let i = 0; i <= N; i++) {
    const u = -1 + 2 * i / N;
    for (const [lx, lz] of [[u * b.hw, -b.hd], [u * b.hw, b.hd],
                            [-b.hw, u * b.hd], [b.hw, u * b.hd]] as const) {
      const wx = b.x + (lx + b.cx) * cos + (lz + b.cz) * sin; // w11: centre offset
      const wz = b.z - (lx + b.cx) * sin + (lz + b.cz) * cos;
      min = Math.min(min, ellipseDist(wx, wz, a, bb));
    }
  }
  return min;
}

/** Drive32 w11 overlap audit: SAT separation of two registry visual
 *  OBBs (centre offsets included). >0 = clear by that many metres on
 *  the best separating axis; <=0 = overlapping (magnitude = shallowest
 *  penetration). Pure; w08.test gates every registry pair >0 so a
 *  future placement cannot silently interpenetrate a neighbour. */
export function obbSeparation(a: RegistryEntry, b: RegistryEntry): number {
  const corners = (e: RegistryEntry) => {
    const v = visualOBB(e), c = Math.cos(e.rotY), s = Math.sin(e.rotY);
    return ([[v.hw, v.hd], [v.hw, -v.hd], [-v.hw, -v.hd], [-v.hw, v.hd]] as const)
      .map(([lx, lz]) => [e.x + (lx + v.cx) * c + (lz + v.cz) * s,
                          e.z - (lx + v.cx) * s + (lz + v.cz) * c] as const);
  };
  const ca = corners(a), cb = corners(b);
  let best = -Infinity;
  for (const r of [a.rotY, b.rotY])
    for (const [ax, az] of [[Math.cos(r), -Math.sin(r)], [Math.sin(r), Math.cos(r)]] as const) {
      const pa = ca.map(([x, z]) => x * ax + z * az);
      const pb = cb.map(([x, z]) => x * ax + z * az);
      const gap = Math.max(Math.min(...pa) - Math.max(...pb),
                           Math.min(...pb) - Math.max(...pa));
      if (gap > best) best = gap;
    }
  return best;
}
