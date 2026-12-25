// Drive76 haveli courtyard Phase 2 — parametric spec, WIRED Drive126
// lane HAVELI (playtest125 GAPS blocker 5): testLoop visuals/colliders,
// dakghar camera rooms + insideHaveli, main door leaves, ladders and
// the building registry all consume this file in one atomic patch.
//
// Pure data + clearance maths for the darwaza -> deorhi -> courtyard ->
// veranda -> stairs -> gallery -> rooms compound. Do not wire piecemeal:
// walls without the camera rooms / animal predicate / ladder move
// strand the hero and herd inside a compound nothing else knows about.
//
// Local coords: origin (-2,38) haveli centre, +z south/front.
// World = local + (-2, 38). All metres. Palette = testLoop haveli()
// exact RGB (rusty theme, no downloads, merged boxes +0 draws).

export type RGB = readonly [number, number, number];
export const HAVELI2_PALETTE: Record<string, RGB> = {
  lime: [.78, .68, .50], terra: [.55, .24, .13], must: [.72, .50, .14],
  neem: [.16, .28, .14], dust: [.42, .32, .20], post: [.48, .12, .08],
  brass: [.55, .38, .16], khaki: [.45, .42, .26], wood: [.30, .19, .10],
};

export interface Rect { x0: number; x1: number; z0: number; z1: number }
export interface Room extends Rect { id: string; floorY: number; ceilY: number }
export interface Door {
  id: string; /** centre */ x: number; z: number;
  /** wall runs along 'x' (door in a z=const wall) or 'z' */ wall: 'x' | 'z';
  width: number; height: number; from: string; to: string;
}

export const COMPOUND: Rect = { x0: -8, x1: 8, z0: -9.5, z1: 3.5 };
export const INNER: Rect = { x0: -7.65, x1: 7.65, z0: -9.15, z1: 3.15 };
export const FLOOR_Y = .40, UPPER_Y = 3.51, CEIL_Y = 6.77;
export const COURTYARD: Rect = { x0: -3.5, x1: 3.5, z0: -5.5, z1: .5 };
export const DOOR_AXIS_HALF = 1.2; // keep tulsi/tether/NPCs off x[-1.2,1.2]
export const TULSI = { x: 2.8, z: -1.2 } as const;
export const HORSE_TETHER = { x: 2.8, z: -4.8 } as const;

const room = (id: string, x0: number, x1: number, z0: number, z1: number,
  floorY = FLOOR_Y, ceilY = UPPER_Y): Room => ({ id, x0, x1, z0, z1, floorY, ceilY });

export const ROOMS: Room[] = [
  room('deorhi', -1.8, 1.8, .5, 3.15),
  room('baithak', -7.65, -1.8, .5, 3.15),
  room('store-rasoi', 1.8, 7.65, .5, 3.15),
  room('side-w1', -7.65, -4.7, -2.5, .5),
  room('side-w2', -7.65, -4.7, -5.5, -2.5),
  room('side-e1', 4.7, 7.65, -2.5, .5),
  room('side-e2', 4.7, 7.65, -5.5, -2.5),
  // back room1 loses the 1.2x1.2 west-veranda notch x[-4.7,-3.5] z[-6.7,-5.5]
  room('back-1', -3.5, .8, -9.15, -5.5),
  room('back-1-west', -4.7, -3.5, -9.15, -6.7),
  room('back-2', .8, 7.65, -9.15, -5.5),
  room('stairwell', -7.65, -4.7, -9.15, -5.5, FLOOR_Y, CEIL_Y),
  room('veranda-w', -4.7, -3.5, -6.7, .5),
  room('veranda-e', 3.5, 4.7, -5.5, .5),
  // upper mirrors (gallery over verandas, slab 3.51)
  room('upper-side-w1', -7.65, -4.7, -2.5, .5, UPPER_Y, CEIL_Y),
  room('upper-side-w2', -7.65, -4.7, -5.5, -2.5, UPPER_Y, CEIL_Y),
  room('upper-side-e1', 4.7, 7.65, -2.5, .5, UPPER_Y, CEIL_Y),
  room('upper-side-e2', 4.7, 7.65, -5.5, -2.5, UPPER_Y, CEIL_Y),
  room('upper-back-1', -4.7, .8, -9.15, -6.7, UPPER_Y, CEIL_Y),
  room('upper-back-2', .8, 7.65, -9.15, -6.7, UPPER_Y, CEIL_Y),
  room('jharokha-room', -1.8, 1.8, .5, 3.15, UPPER_Y, CEIL_Y),
  // Drive126: front-range upper rooms either side of the jharokha,
  // reached from the gallery south ends (doors at x=+-4.1, z=.5).
  room('upper-baithak', -7.65, -1.8, .5, 3.15, UPPER_Y, CEIL_Y),
  room('upper-store', 1.8, 7.65, .5, 3.15, UPPER_Y, CEIL_Y),
];

const door = (id: string, x: number, z: number, wall: 'x' | 'z',
  from: string, to: string, width = 1.0, height = 2.1): Door =>
  ({ id, x, z, wall, width, height, from, to });

export const DOORS: Door[] = [
  door('darwaza', 0, 3.325, 'x', 'outside', 'deorhi', 1.76, 3.5),
  door('arch', 0, .5, 'x', 'deorhi', 'courtyard', 1.8, 2.8),
  door('baithak-deorhi', -1.8, 1.8, 'z', 'deorhi', 'baithak'),
  door('store-deorhi', 1.8, 1.8, 'z', 'deorhi', 'store-rasoi'),
  door('baithak-veranda', -4.1, .5, 'x', 'veranda-w', 'baithak'),
  door('store-veranda', 4.1, .5, 'x', 'veranda-e', 'store-rasoi'),
  door('side-w1', -4.7, -1.0, 'z', 'veranda-w', 'side-w1'),
  door('side-w2', -4.7, -4.0, 'z', 'veranda-w', 'side-w2'),
  door('side-e1', 4.7, -1.0, 'z', 'veranda-e', 'side-e1'),
  door('side-e2', 4.7, -4.0, 'z', 'veranda-e', 'side-e2'),
  door('back-1', -1.5, -5.5, 'x', 'courtyard', 'back-1'),
  // Drive126 red-fix: back-1-west was a sealed rect in the door
  // graph (no partition on x=-3.5, so hero/camera crossed an
  // invisible line). Real partition + 1.0m door below (WALLS
  // 'back-1-west-split', leaf in HAVELI_LEAVES) makes it a room.
  door('back-1-west', -3.5, -7.9, 'z', 'back-1', 'back-1-west'),
  door('back-2', 3.0, -5.5, 'x', 'courtyard', 'back-2'),
  door('stairs', -4.7, -6.1, 'z', 'veranda-w', 'stairwell'),
];

/** Drive126 upper doors (gallery -> upper rooms). Same Door shape;
 *  floorY is UPPER_Y for every entry. 'stair-top' is the 1.2m arrival
 *  gap in the x=-4.7 wall where flight 2 tops out onto the west
 *  gallery — without it the stair climbs into a sealed well.
 *  Drive126 red-fix: the gallery is ONE graph node ('gallery'), not
 *  the ground 'veranda-w/e' — the w/back/e slabs (SUPPORTS
 *  gallery-*) share edges with no barrier between them, while
 *  naming them veranda-* made every upper room BFS-reachable from
 *  the ground veranda without climbing the stair, and left
 *  'gallery' itself unreachable in the graph. */
export const UPPER_DOORS: Door[] = [
  door('upper-baithak-gallery', -4.1, .5, 'x', 'gallery', 'upper-baithak'),
  door('upper-store-gallery', 4.1, .5, 'x', 'gallery', 'upper-store'),
  door('jharokha-w', -1.8, 1.8, 'z', 'upper-baithak', 'jharokha-room'),
  door('jharokha-e', 1.8, 1.8, 'z', 'jharokha-room', 'upper-store'),
  door('upper-side-w1', -4.7, -1.0, 'z', 'gallery', 'upper-side-w1'),
  door('upper-side-w2', -4.7, -4.0, 'z', 'gallery', 'upper-side-w2'),
  door('upper-side-e1', 4.7, -1.0, 'z', 'gallery', 'upper-side-e1'),
  door('upper-side-e2', 4.7, -4.0, 'z', 'gallery', 'upper-side-e2'),
  door('upper-back-1', -1.5, -6.7, 'x', 'gallery', 'upper-back-1'),
  door('upper-back-2', 3.0, -6.7, 'x', 'gallery', 'upper-back-2'),
  door('stair-top', -4.7, -6.1, 'z', 'stairwell', 'gallery', 1.2, 2.1),
];
export const ALL_DOORS: Door[] = [...DOORS, ...UPPER_DOORS];

/** Wall centreline segments with door gaps cut. t = thickness.
 *  Outer .35 (existing), partitions .18. Returned as solid rects. */
export interface Wall extends Rect { id: string; y0: number; y1: number }
function seg(id: string, wall: 'x' | 'z', at: number, a0: number, a1: number,
  t: number, gaps: [number, number][], y0 = FLOOR_Y, y1 = UPPER_Y): Wall[] {
  const cuts = gaps.filter(([g0, g1]) => g1 > a0 && g0 < a1)
    .sort((p, q) => p[0] - q[0]);
  const spans: [number, number][] = [];
  let cur = a0;
  for (const [g0, g1] of cuts) { if (g0 > cur) spans.push([cur, g0]); cur = Math.max(cur, g1); }
  if (cur < a1) spans.push([cur, a1]);
  return spans.filter(([s0, s1]) => s1 - s0 > .01).map(([s0, s1], i) => wall === 'x'
    ? { id: `${id}-${i}`, x0: s0, x1: s1, z0: at - t / 2, z1: at + t / 2, y0, y1 }
    : { id: `${id}-${i}`, x0: at - t / 2, x1: at + t / 2, z0: s0, z1: s1, y0, y1 });
}
const gapsOn = (wall: 'x' | 'z', at: number,
    doors: Door[] = DOORS): [number, number][] => doors
  .filter(d => d.wall === wall && Math.abs((wall === 'x' ? d.z : d.x) - at) < .01)
  .map(d => { const c = wall === 'x' ? d.x : d.z; return [c - d.width / 2, c + d.width / 2]; });
const upperGapsOn = (wall: 'x' | 'z', at: number) =>
  gapsOn(wall, at, UPPER_DOORS);

export const WALLS: Wall[] = [
  // outer shell (front + south side stubs exist today; rest is new)
  ...seg('front', 'x', 3.325, -8, 8, .35, gapsOn('x', 3.325), 0, 6.9),
  ...seg('back', 'x', -9.325, -8, 8, .35, [], 0, 6.9),
  ...seg('west', 'z', -7.825, -9.5, 3.5, .35, [], 0, 6.9),
  ...seg('east', 'z', 7.825, -9.5, 3.5, .35, [], 0, 6.9),
  // front-range partitions
  ...seg('deorhi-w', 'z', -1.8, .5, 3.15, .18, gapsOn('z', -1.8)),
  ...seg('deorhi-e', 'z', 1.8, .5, 3.15, .18, gapsOn('z', 1.8)),
  ...seg('front-range-back', 'x', .5, -7.65, 7.65, .18, gapsOn('x', .5)),
  // side-room / veranda partitions (stair door also on x-4.7)
  ...seg('side-w', 'z', -4.7, -9.15, .5, .18, gapsOn('z', -4.7)),
  ...seg('side-e', 'z', 4.7, -5.5, .5, .18, gapsOn('z', 4.7)),
  ...seg('side-w-split', 'x', -2.5, -7.65, -4.7, .18, []),
  ...seg('side-e-split', 'x', -2.5, 4.7, 7.65, .18, []),
  // back range front wall + splits (veranda notch wall z-6.7 west part)
  ...seg('back-range-front', 'x', -5.5, -3.5, 7.65, .18, gapsOn('x', -5.5)),
  ...seg('back-notch', 'x', -6.7, -4.7, -3.5, .18, []),
  // back-1 / back-1-west partition, door gap z[-8.4,-7.4] cut by
  // gapsOn from the 'back-1-west' door (red-fix, see DOORS).
  ...seg('back-1-west-split', 'z', -3.5, -9.15, -6.7, .18,
    gapsOn('z', -3.5)),
  ...seg('back-split', 'z', .8, -9.15, -5.5, .18, []),
  ...seg('stair-back-split', 'x', -5.5, -7.65, -4.7, .18, []),
];

/** Drive126 upper partitions y[UPPER_Y,CEIL_Y]. Outer shell already
 *  runs 0..6.9 in WALLS. The stairwell south wall (z=-5.5) stops a
 *  hero at the flight-2 top walking south into air over veranda-w;
 *  the only way off the stair is east through 'stair-top'. */
export const UPPER_WALLS: Wall[] = [
  ...seg('upper-deorhi-w', 'z', -1.8, .5, 3.15, .18,
    upperGapsOn('z', -1.8), UPPER_Y, CEIL_Y),
  ...seg('upper-deorhi-e', 'z', 1.8, .5, 3.15, .18,
    upperGapsOn('z', 1.8), UPPER_Y, CEIL_Y),
  ...seg('upper-front-back', 'x', .5, -7.65, 7.65, .18,
    upperGapsOn('x', .5), UPPER_Y, CEIL_Y),
  ...seg('upper-side-w', 'z', -4.7, -9.15, .5, .18,
    upperGapsOn('z', -4.7), UPPER_Y, CEIL_Y),
  ...seg('upper-side-e', 'z', 4.7, -5.5, .5, .18,
    upperGapsOn('z', 4.7), UPPER_Y, CEIL_Y),
  ...seg('upper-side-w-split', 'x', -2.5, -7.65, -4.7, .18, [],
    UPPER_Y, CEIL_Y),
  ...seg('upper-side-e-split', 'x', -2.5, 4.7, 7.65, .18, [],
    UPPER_Y, CEIL_Y),
  ...seg('upper-back-front', 'x', -6.7, -4.7, 7.65, .18,
    upperGapsOn('x', -6.7), UPPER_Y, CEIL_Y),
  ...seg('upper-back-split', 'z', .8, -9.15, -6.7, .18, [],
    UPPER_Y, CEIL_Y),
  ...seg('upper-stair-south', 'x', -5.5, -7.65, -4.7, .18, [],
    UPPER_Y, CEIL_Y),
];
export const ALL_WALLS: Wall[] = [...WALLS, ...UPPER_WALLS];

/** Dog-leg stairs: 18 risers .40 -> 3.51, tread .28, flight w 1.30. */
export const STAIRS = {
  risers: 18, rise: (UPPER_Y - FLOOR_Y) / 18, tread: .28, flightW: 1.30,
  well: .20, landingDepth: 1.01,
  flight1: { x0: -7.65, x1: -6.35, zStart: -5.9, dir: -1 }, // climbs north
  flight2: { x0: -6.15, x1: -4.85, zStart: -8.14, dir: 1 }, // climbs south
} as const;
/** Underside of flight 2 above the entry crossing at z (slab .15). */
export function stairUndersideAt(z: number): number {
  const along = Math.max(0, z - STAIRS.flight2.zStart); // 0 at landing edge
  const topY = FLOOR_Y + 9 * STAIRS.rise + (along / STAIRS.tread) * STAIRS.rise;
  return Math.min(UPPER_Y, topY) - .15;
}

/** Drive126 support slabs: gallery + upper-room floors + stair
 *  treads/landing + gallery railing. Steppable tops are UPPER_Y
 *  (treads step by STAIRS.rise); stepUp.ts caps the deep-inside
 *  support exemption at .45m rise so a ground hero under the gallery
 *  is never lifted through it. Railing is hard, y[UPPER_Y,UPPER_Y+1],
 *  on the courtyard edges of both galleries + back gallery. */
export interface SupportSlab extends Rect {
  id: string; y0: number; y1: number;
  cls: 'steppable' | 'hard'; stepUp?: number;
}
const slab = (id: string, x0: number, x1: number, z0: number,
    z1: number, y1 = UPPER_Y, cls: 'steppable' | 'hard' = 'steppable',
    y0 = y1 - .15): SupportSlab =>
  ({ id, x0, x1, z0, z1, y0, y1, cls, stepUp: cls === 'steppable' ? .35 : undefined });
export const SUPPORTS: SupportSlab[] = [
  slab('gallery-w', -4.7, -3.5, -6.7, .5),
  slab('gallery-e', 3.5, 4.7, -5.5, .5),
  slab('gallery-back', -3.5, 7.65, -6.7, -5.5),
  slab('upper-front-floor', -7.65, 7.65, .5, 3.15),
  slab('upper-side-w-floor', -7.65, -4.7, -5.5, .5),
  slab('upper-side-e-floor', 4.7, 7.65, -5.5, .5),
  slab('upper-back-floor', -4.7, 7.65, -9.15, -6.7),
  // Stair treads mirror specBoxes() exactly (8 + landing + 8).
  ...Array.from({ length: 8 }, (_, i) => slab(`stair-f1-${i}`,
    -7.65, -6.35,
    STAIRS.flight1.zStart - (i + 1) * STAIRS.tread,
    STAIRS.flight1.zStart - i * STAIRS.tread,
    FLOOR_Y + (i + 1) * STAIRS.rise, 'steppable',
    FLOOR_Y + (i + 1) * STAIRS.rise - .12)),
  slab('stair-landing', -7.65, -4.7, -9.15, -8.14,
    FLOOR_Y + 9 * STAIRS.rise, 'steppable',
    FLOOR_Y + 9 * STAIRS.rise - .15),
  ...Array.from({ length: 8 }, (_, i) => slab(`stair-f2-${i}`,
    -6.15, -4.85,
    STAIRS.flight2.zStart + i * STAIRS.tread,
    STAIRS.flight2.zStart + (i + 1) * STAIRS.tread,
    FLOOR_Y + (10 + i) * STAIRS.rise, 'steppable',
    FLOOR_Y + (10 + i) * STAIRS.rise - .12)),
  slab('rail-w', -3.56, -3.44, -6.7, .5, UPPER_Y + 1.0, 'hard', UPPER_Y),
  slab('rail-e', 3.44, 3.56, -5.5, .5, UPPER_Y + 1.0, 'hard', UPPER_Y),
  slab('rail-back', -3.5, 7.65, -5.56, -5.44, UPPER_Y + 1.0, 'hard', UPPER_Y),
  // Tulsi planter in the courtyard (off the door axis, DOOR_AXIS_HALF).
  slab('tulsi', TULSI.x - .35, TULSI.x + .35, TULSI.z - .35,
    TULSI.z + .35, 1.05, 'hard', FLOOR_Y),
];

/** Drive126 hinged leaves for the ground room doors (main.ts
 *  addHouseDoor). Darwaza keeps its existing double leaf; the arch
 *  and upper doors stay open archways (draw budget: +12 leaves, not
 *  +22). World coords; leaf swings into the room, flat-ish at
 *  DOOR.houseOpenRad, clear of the veranda/courtyard walk line. */
export interface HaveliLeaf {
  id: string; label: string; centreX: number; centreZ: number;
  baseY: number; height: number;
  leaf: { hingeX: number; hingeZ: number; length: number;
    dirX: number; dirZ: number; sign: 1 | -1; baseRotY: number };
}
const leafFor = (d: Door, into: [number, number]): HaveliLeaf => {
  // Hinge on the jamb the leaf folds back against; closed dir runs
  // along the wall across the gap; sign swings the tip toward `into`
  // (unit-ish direction from door centre into the room).
  const along: [number, number] = d.wall === 'x' ? [1, 0] : [0, 1];
  const hx = d.x - along[0] * (d.width / 2 - .04) - 2;
  const hz = d.z - along[1] * (d.width / 2 - .04) + 38;
  // leafGeom rotation: sign +1 rotates closed dir toward -z for a
  // +x leaf (THREE rotation.y). Pick the sign whose open tip lands
  // on the `into` side of the wall line.
  const cross = along[0] * into[1] - along[1] * into[0];
  const sign = (cross > 0 ? -1 : 1) as 1 | -1;
  return { id: `haveli-${d.id}`, label: `Haveli ${d.to} darwaza`,
    centreX: d.x - 2, centreZ: d.z + 38, baseY: FLOOR_Y,
    height: d.height - .12,
    leaf: { hingeX: hx, hingeZ: hz, length: d.width - .08,
      dirX: along[0], dirZ: along[1], sign,
      baseRotY: Math.atan2(-along[1], along[0]) } };
};
export const HAVELI_LEAVES: HaveliLeaf[] = [
  leafFor(DOORS.find(d => d.id === 'baithak-deorhi')!, [-1, 0]),
  leafFor(DOORS.find(d => d.id === 'store-deorhi')!, [1, 0]),
  leafFor(DOORS.find(d => d.id === 'baithak-veranda')!, [0, 1]),
  leafFor(DOORS.find(d => d.id === 'store-veranda')!, [0, 1]),
  leafFor(DOORS.find(d => d.id === 'side-w1')!, [-1, 0]),
  leafFor(DOORS.find(d => d.id === 'side-w2')!, [-1, 0]),
  leafFor(DOORS.find(d => d.id === 'side-e1')!, [1, 0]),
  leafFor(DOORS.find(d => d.id === 'side-e2')!, [1, 0]),
  leafFor(DOORS.find(d => d.id === 'back-1')!, [0, -1]),
  leafFor(DOORS.find(d => d.id === 'back-1-west')!, [-1, 0]),
  leafFor(DOORS.find(d => d.id === 'back-2')!, [0, -1]),
  leafFor(DOORS.find(d => d.id === 'stairs')!, [-1, 0]),
];

export const insideCompound = (lx: number, lz: number) =>
  lx > COMPOUND.x0 && lx < COMPOUND.x1 && lz > COMPOUND.z0 && lz < COMPOUND.z1;
/** World-coord predicate to replace insideHaveli for animal keep-out. */
export const insideCompoundWorld = (x: number, z: number) =>
  insideCompound(x + 2, z - 38);
/** Ridden horse may be here; room/stair doors are threshold stops. */
export const horseAllowed = (lx: number, lz: number) =>
  (lx >= -1.8 && lx <= 1.8 && lz >= .5 && lz <= 3.15) || // deorhi
  (lx >= COURTYARD.x0 && lx <= COURTYARD.x1 && lz >= COURTYARD.z0 && lz <= COURTYARD.z1) ||
  (lx >= -4.7 && lx <= -3.5 && lz >= -6.7 && lz <= .5) || // veranda-w
  (lx >= 3.5 && lx <= 4.7 && lz >= -5.5 && lz <= .5); // veranda-e

/** Per-room camera clamps (InteriorRoom pattern: rect inset .28). */
export function cameraRooms() {
  return ROOMS.filter(r => !r.id.startsWith('veranda')).map(r => ({
    id: r.id, floorY: r.floorY,
    minX: r.x0 + .28, maxX: r.x1 - .28, minZ: r.z0 + .28, maxZ: r.z1 - .28,
  }));
}

/** Visual box list for the integrator's merged-props builder.
 *  Walls + dado/frieze bands + courtyard floor + veranda columns/
 *  chhajja + stair treads + gallery slab/railing. Box = 12 tris. */
export interface SpecBox { w: number; h: number; d: number; x: number; y: number; z: number; c: RGB }
export function specBoxes(): SpecBox[] {
  const P = HAVELI2_PALETTE, out: SpecBox[] = [];
  const B = (w: number, h: number, d: number, x: number, y: number, z: number, c: RGB) =>
    out.push({ w, h, d, x, y, z, c });
  for (const w of ALL_WALLS) {
    const cx = (w.x0 + w.x1) / 2, cz = (w.z0 + w.z1) / 2;
    B(w.x1 - w.x0, w.y1 - w.y0, w.z1 - w.z0, cx, (w.y0 + w.y1) / 2, cz, P.lime);
    if (w.y1 <= UPPER_Y) { // courtyard/room dado + frieze, proud .03 each face
      const alongX = (w.x1 - w.x0) > (w.z1 - w.z0);
      B(alongX ? w.x1 - w.x0 : .06, .92, alongX ? .06 : w.z1 - w.z0,
        cx, .86, cz, P.terra);
      B(alongX ? w.x1 - w.x0 : .05, .30, alongX ? .05 : w.z1 - w.z0,
        cx, 3.18, cz, P.must);
    }
  }
  // Drive126: plinth + south floor skin stay in testLoop haveli()
  // (compound-sized there); specBoxes adds only the north skin
  // below, so no coplanar double tops z-fight in the courtyard.
  // Drive126: north floor skin (rooms/verandas/stairwell, top .40;
  // the shipped hall floor already covers z[-3.15,3.15]).
  B(15.3, .06, 6.0, 0, .37, -6.15, P.dust);
  // Door lintels: wall segs cut the full storey, so close the gap
  // above each leaf/arch head (darwaza lintel already in testLoop).
  for (const d of ALL_DOORS) {
    if (d.id === 'darwaza') continue;
    const upper = UPPER_DOORS.includes(d);
    const y0 = (upper ? UPPER_Y : FLOOR_Y) + d.height;
    const y1 = upper ? CEIL_Y : UPPER_Y;
    if (d.wall === 'x') B(d.width, y1 - y0, .18, d.x, (y0 + y1) / 2, d.z, P.lime);
    else B(.18, y1 - y0, d.width, d.x, (y0 + y1) / 2, d.z, P.lime);
    // Timber frame proud of both faces.
    const fx = d.wall === 'x' ? d.width / 2 : 0;
    const fz = d.wall === 'z' ? d.width / 2 : 0;
    for (const s of [-1, 1])
      B(d.wall === 'x' ? .14 : .30, d.height, d.wall === 'x' ? .30 : .14,
        d.x + s * fx, (upper ? UPPER_Y : FLOOR_Y) + d.height / 2,
        d.z + s * fz, P.wood);
  }
  // Upper-room floor slabs (gallery slabs below already exist).
  B(15.3, .15, 2.65, 0, UPPER_Y - .075, 1.825, P.wood); // front range
  B(2.95, .15, 6.0, -6.175, UPPER_Y - .075, -2.5, P.wood); // side-w
  B(2.95, .15, 6.0, 6.175, UPPER_Y - .075, -2.5, P.wood); // side-e
  B(12.35, .15, 2.45, 1.475, UPPER_Y - .075, -7.925, P.wood); // back
  // Tulsi planter + neem crown, courtyard east (off door axis).
  B(.7, .65, .7, TULSI.x, .72, TULSI.z, P.terra);
  B(.5, .5, .5, TULSI.x, 1.3, TULSI.z, P.neem);
  for (const sx of [-1, 1]) for (let z = -5.0; z <= .01; z += 2.5) {
    B(.28, 2.9, .28, sx * 3.5, 1.85, z, P.lime); // veranda column (r.14)
    B(.44, .22, .44, sx * 3.5, 3.41, z, P.terra); // capital
  }
  B(1.5, .14, 7.2, -4.1, 3.37, -3.1, P.terra); // west chhajja
  B(1.5, .14, 6.0, 4.1, 3.37, -2.5, P.terra); // east chhajja
  B(11.15, .14, 1.5, 2.07, 3.37, -4.85, P.terra); // back-door chhajja
  for (let i = 0; i < 8; i++) { // stair treads, both flights
    const y1 = FLOOR_Y + (i + 1) * STAIRS.rise;
    B(STAIRS.flightW, .12, STAIRS.tread, -7.0, y1 - .06,
      STAIRS.flight1.zStart - i * STAIRS.tread - .14, P.dust);
    const y2 = FLOOR_Y + (10 + i) * STAIRS.rise;
    B(STAIRS.flightW, .12, STAIRS.tread, -5.5, y2 - .06,
      STAIRS.flight2.zStart + i * STAIRS.tread + .14, P.dust);
  }
  B(2.95, .15, STAIRS.landingDepth, -6.175,
    FLOOR_Y + 9 * STAIRS.rise - .075, -8.645, P.dust); // landing
  B(1.2, .15, 7.2, -4.1, UPPER_Y - .075, -3.1, P.wood); // gallery slab W
  B(1.2, .15, 6.0, 4.1, UPPER_Y - .075, -2.5, P.wood); // gallery slab E
  B(11.15, .15, 1.2, 2.07, UPPER_Y - .075, -6.1, P.wood); // gallery slab back
  for (const sx of [-1, 1]) for (let z = -5.4; z <= .41; z += .4)
    B(.07, 1.0, .07, sx * 3.5, UPPER_Y + .5, z, P.khaki); // railing posts
  for (let x = -3.4; x <= 7.41; x += .4)
    B(.07, 1.0, .07, x, UPPER_Y + .5, -5.5, P.khaki);
  return out;
}
export const specTris = () => specBoxes().length * 12;

/** Clearance maths shared by the gate test. */
export const distToRect = (x: number, z: number, r: Rect) => {
  const dx = Math.max(r.x0 - x, 0, x - r.x1), dz = Math.max(r.z0 - z, 0, z - r.z1);
  return Math.hypot(dx, dz);
};
export const circleClear = (x: number, z: number, r: number, walls = WALLS) =>
  walls.every(w => distToRect(x, z, w) >= r);
/** Capsule (segment +-capHalf along heading, radius capR) vs walls,
 *  sampled at 9 points along the spine (conservative at capR scale). */
export function capsuleClear(x: number, z: number, heading: number,
  capHalf: number, capR: number, walls = WALLS) {
  for (let i = 0; i <= 8; i++) {
    const t = -capHalf + (2 * capHalf * i) / 8;
    if (!circleClear(x + Math.sin(heading) * t, z + Math.cos(heading) * t, capR, walls))
      return false;
  }
  return true;
}
