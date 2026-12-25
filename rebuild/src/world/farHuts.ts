// Drive67 lane01 — far field huts enterable (6/6), open doors.
// Before: six mud huts at the field/horizon band were one solid
// 4x2.6x3.4 box + thatch cone with a PAINTED door/window panel and
// one solid 'walls' OBB collider (testLoop farHut/PROP_SPECS) —
// 0/6 enterable, the last sealed dwellings in the world (6 GLB
// houses + dakghar + haveli already enterable, houseEnter.test.ts).
// Ratin: enter EVERY house, open doors.
//
// Now each hut keeps its exact outer silhouette (4x3.4 walls, top
// 2.6, same thatch cone, same placements/scales) but the box is
// real wall segments (thickness .18) around a genuine door gap in
// the front (+z local) wall, with a hinged B/tap leaf (main.ts
// addHouseDoor, ships open like every other door), a packed-earth
// floor, ceiling, plaster liners and minimal furniture (charpai,
// trunk, matka, rug, lamp). Visuals stay in the merged props draw
// (+0 draws; +6 door-leaf meshes like the houses). Pure data/math,
// no three.js: testLoop registers colliders/openings + builds the
// boxes, main.ts hangs leaves, prompt/E and interior camera.
//
// Local frame is UNSCALED hut metres; a placement scales by s
// (.85-1.05) and seats at baseY = heightAt(x,z) (was y=0: measured
// centre terrain -0.37..+0.33 across the six sites, so huts floated
// or buried up to .37m and the hero's terrain-following feet could
// never match a floor). Wall/floor skirts run to local y=-.30 so
// the slope across the footprint (measured spread <=.25m) never
// opens a gap under a wall.
import { heightAt } from './height.ts';
import { clampInteriorCamera, stepInteriorLens, interiorExitTarget,
  type InteriorRoom } from './dakghar.ts';

export interface FarHut {
  id: string; label: string;
  x: number; z: number; rotY: number; s: number;
  /** Terrain seat height (heightAt at centre). */
  baseY: number;
}
const hut = (x: number, z: number, rotY: number, s: number,
    label: string): FarHut => ({
  id: `far-hut@${x},${z}`, label, x, z, rotY, s,
  baseY: heightAt(x, z),
});
/** The six far huts, placements/scales unchanged from the solid
 *  Drive66 lane04 set (ids kept: collider/probe continuity). */
export const FAR_HUTS: FarHut[] = [
  hut(-128, -62, .5, .95, 'Pachhim khet jhopdi'),
  hut(138, -58, -.4, 1.05, 'Purab khet jhopdi'),
  hut(-72, 118, .9, .85, 'Uttar khet jhopdi'),
  hut(96, 112, -.8, 1.0, 'Sarson kinare jhopdi'),
  hut(18, -122, .15, .9, 'Dakshin khet jhopdi'),
  hut(-152, 44, 1.3, 1.05, 'Pachhim kinare jhopdi'),
];

/** Door gap in the front wall, unscaled local metres. Width 1.10
 *  (painted panel was .90): scaled minimum .935 still passes the
 *  registerOpening >=0.9 gate and hero r=.35 with >=.12m a side.
 *  Head 2.25 (min scaled clearance 1.81) clears the hero/pagdi. */
export const HUT_DOOR = {
  lx: -.70, lz: 1.61, width: 1.10, sillY: .12, headY: 2.25,
} as const;
/** Inner wall faces / floor, unscaled local. */
export const HUT_INNER = {
  minX: -1.82, maxX: 1.82, minZ: -1.52, maxZ: 1.52, floorY: .12,
} as const;

/** Hut-local UNSCALED (lx,lz) -> world (scale + rotY + placement). */
export function hutToWorld(h: FarHut, lx: number, lz: number) {
  const c = Math.cos(h.rotY), s = Math.sin(h.rotY);
  return { x: h.x + (lx * c + lz * s) * h.s,
    z: h.z + (-lx * s + lz * c) * h.s };
}
/** World -> hut-local SCALED metres (true metres from centre). */
export function hutToLocal(h: FarHut, x: number, z: number) {
  const c = Math.cos(h.rotY), s = Math.sin(h.rotY);
  const dx = x - h.x, dz = z - h.z;
  return { lx: dx * c - dz * s, lz: dx * s + dz * c };
}
/** World door centre + unit inward direction (local -z rotated). */
export function hutDoorWorld(h: FarHut) {
  const p = hutToWorld(h, HUT_DOOR.lx, HUT_DOOR.lz);
  return { ...p, dirX: -Math.sin(h.rotY), dirZ: -Math.cos(h.rotY) };
}
/** Hinged leaf for main.ts addHouseDoor: hinge on the east jamb
 *  (-.18, 1.61 local), closedDir = local -x in world, sign -1
 *  swings the tip inside (local -z) flat against the front-east
 *  wall, clear of the walk column. baseRotY orients the leaf mesh
 *  (panel along +x) onto closedDir, as houseDoorLeaf. */
export function hutDoorLeaf(h: FarHut) {
  const hinge = hutToWorld(h, -.18, HUT_DOOR.lz);
  const centre = hutDoorWorld(h);
  return { hingeX: hinge.x, hingeZ: hinge.z, length: 1.02 * h.s,
    dirX: -Math.cos(h.rotY), dirZ: Math.sin(h.rotY),
    sign: -1 as const, baseRotY: Math.PI + h.rotY,
    centreX: centre.x, centreZ: centre.z,
    baseY: h.baseY + HUT_DOOR.sillY * h.s,
    height: (HUT_DOOR.headY - HUT_DOOR.sillY - .03) * h.s,
    label: h.label + ' darwaza' };
}
export const insideHutLocal = (h: FarHut, lx: number, lz: number) =>
  lx > HUT_INNER.minX * h.s && lx < HUT_INNER.maxX * h.s &&
  lz > HUT_INNER.minZ * h.s && lz < HUT_INNER.maxZ * h.s;

export interface HutDoorState {
  hut: FarHut; lx: number; lz: number;
  inside: boolean; /** within E step-through range of the door */
  atDoor: boolean; doorDist: number;
}
/** Nearest hut whose door the hero is at (either side), or inside.
 *  atDoor is the door COLUMN only (Drive65 laneA contract): centre
 *  within gap half-width + .07 jamb tolerance, doorDist < 1.45,
 *  lz from just inside the landing to the door step — E can never
 *  teleport through the solid wall beside the gap. */
export function hutDoorState(x: number, z: number): HutDoorState | null {
  let best: HutDoorState | null = null;
  for (const hut of FAR_HUTS) {
    const { lx, lz } = hutToLocal(hut, x, z);
    const inside = insideHutLocal(hut, lx, lz);
    const doorDist = Math.hypot(lx - HUT_DOOR.lx * hut.s,
      lz - HUT_DOOR.lz * hut.s);
    const atDoor = Math.abs(lx - HUT_DOOR.lx * hut.s)
        < HUT_DOOR.width / 2 * hut.s + .07 &&
      doorDist < 1.45 && lz > -.1 * hut.s && lz < 3.05 * hut.s;
    if (!inside && !atDoor) continue;
    if (!best || doorDist < best.doorDist)
      best = { hut, lx, lz, inside, atDoor, doorDist };
  }
  return best;
}
/** Drive70 lane06: wrong-side wayfinding, mirror of
 *  houseFrontHint. A field hut is approached from any direction;
 *  from behind (local lz<0, within 4.2m of centre) there was no
 *  prompt at all and the door is invisible round the back, so the
 *  hut read as another sealed box. Null at the door, inside, on
 *  the door side (door visible, atDoor prompt takes over), or far
 *  away. main.ts shows an info line pointing round the front. */
export function hutWrongSideHint(x: number, z: number):
    { hut: FarHut; label: string } | null {
  for (const hut of FAR_HUTS) {
    const { lx, lz } = hutToLocal(hut, x, z);
    if (lz < 0 && Math.hypot(lx, lz) < 4.2 &&
        !insideHutLocal(hut, lx, lz))
      return { hut, label: hut.label };
  }
  return null;
}
/** E step-through target: outside -> just inside (lz=.55 local,
 *  clear of the open leaf tip and the charpai), inside -> past the
 *  door step (lz=2.55). Heading faces through the door. Null when
 *  not at a door or the leaf is shut (main.ts opens it instead). */
export function hutStepThrough(x: number, z: number,
    doorOpen = true):
    { x: number; z: number; heading: number; entering: boolean;
      id: string } | null {
  const st = hutDoorState(x, z);
  if (!st || !st.atDoor || !doorOpen) return null;
  const entering = st.lz > HUT_INNER.maxZ * st.hut.s;
  const p = hutToWorld(st.hut, HUT_DOOR.lx, entering ? .55 : 2.55);
  const d = hutDoorWorld(st.hut);
  const heading = Math.atan2(entering ? d.dirX : -d.dirX,
    entering ? d.dirZ : -d.dirZ);
  return { ...p, heading, entering, id: st.hut.id };
}

// ---- Colliders (unscaled local specs, testLoop place() scales) ----
// Same shape contract as testLoop LocalSpec / HOUSE_COLLIDERS:
// dx/dz centre, hw/hd half-extents, y0/y1, cls, material.
export interface HutColliderSpec {
  name: string; dx: number; dz: number; hw: number; hd: number;
  y0: number; y1: number;
  cls: 'hard' | 'steppable' | 'climbable' | 'nonSolid';
  material: 'mud' | 'wood' | 'straw';
  stepUp?: number; nonSolidReason?: string; role?: string;
}
export const HUT_COLLIDERS: HutColliderSpec[] = [
  { name: 'wall-front-w', dx: -1.625, dz: 1.61, hw: .375, hd: .09,
    y0: -.30, y1: 2.6, cls: 'hard', material: 'mud' },
  { name: 'wall-front-e', dx: .925, dz: 1.61, hw: 1.075, hd: .09,
    y0: -.30, y1: 2.6, cls: 'hard', material: 'mud' },
  { name: 'wall-back', dx: 0, dz: -1.61, hw: 2, hd: .09,
    y0: -.30, y1: 2.6, cls: 'hard', material: 'mud' },
  { name: 'wall-side-w', dx: -1.91, dz: 0, hw: .09, hd: 1.52,
    y0: -.30, y1: 2.6, cls: 'hard', material: 'mud' },
  { name: 'wall-side-e', dx: 1.91, dz: 0, hw: .09, hd: 1.52,
    y0: -.30, y1: 2.6, cls: 'hard', material: 'mud' },
  { name: 'door-lintel', dx: HUT_DOOR.lx, dz: 1.61, hw: .55, hd: .09,
    y0: HUT_DOOR.headY, y1: 2.6, cls: 'nonSolid', material: 'mud',
    nonSolidReason: 'hut door lintel above 2.25m head clearance' },
  // Packed-earth floor: interior + threshold to the outer wall face
  // (no support dip mid-step), skirt to -.30 for the slope.
  { name: 'floor', dx: 0, dz: .09, hw: 1.82, hd: 1.61,
    y0: -.30, y1: HUT_INNER.floorY, cls: 'steppable',
    material: 'mud', stepUp: .35 },
  { name: 'door-step', dx: HUT_DOOR.lx, dz: 1.95, hw: .65, hd: .25,
    y0: -.30, y1: .06, cls: 'steppable', material: 'mud',
    stepUp: .35 },
  { name: 'charpai', dx: .95, dz: -.95, hw: .85, hd: .42,
    y0: .12, y1: .55, cls: 'climbable', material: 'wood',
    stepUp: .55, role: 'smallprop' }, // Drive94 loose furniture
  { name: 'trunk', dx: -1.35, dz: -1.15, hw: .42, hd: .26,
    y0: .12, y1: .62, cls: 'hard', material: 'wood', role: 'smallprop' },
  { name: 'matka', dx: 1.5, dz: 1.05, hw: .24, hd: .24,
    y0: .12, y1: .72, cls: 'hard', material: 'mud', role: 'smallprop' },
  { name: 'roof', dx: 0, dz: 0, hw: 2.2, hd: 1.9,
    y0: 2.6, y1: 4.4, cls: 'nonSolid', material: 'straw',
    nonSolidReason: 'thatch roof above wall top, eaves overhead' },
];

// ---- Interior visuals (unscaled local boxes, merged props draw) ----
// Wall segments are the exterior mud boxes themselves; liners sit
// proud of the inner faces, ceiling closes the thatch underside
// (cone is backface-culled from inside). No static door leaf: the
// hinged leaf in main.ts is the only leaf, open or shut.
export interface HutBox { name: string; w: number; h: number; d: number;
  x: number; y: number; z: number; c: [number, number, number] }
const mud: [number, number, number] = [.36, .27, .18];
const plaster: [number, number, number] = [.55, .44, .30];
const dado: [number, number, number] = [.42, .20, .11];
const wood: [number, number, number] = [.20, .12, .06];
const woodPale: [number, number, number] = [.32, .21, .11];
const dark: [number, number, number] = [.10, .07, .05];
const earth: [number, number, number] = [.42, .33, .22];
const cream: [number, number, number] = [.80, .72, .55];
const post: [number, number, number] = [.48, .14, .09];
const indigo: [number, number, number] = [.16, .20, .42];
const khaki: [number, number, number] = [.55, .50, .34];
export const HUT_BOXES: HutBox[] = [
  // Wall segments (skirt -.30 .. top 2.6, h=2.9 centre 1.15).
  { name: 'wall-front-w', w: .75, h: 2.9, d: .18, x: -1.625, y: 1.15, z: 1.61, c: mud },
  { name: 'wall-front-e', w: 2.15, h: 2.9, d: .18, x: .925, y: 1.15, z: 1.61, c: mud },
  { name: 'wall-back', w: 4, h: 2.9, d: .18, x: 0, y: 1.15, z: -1.61, c: mud },
  { name: 'wall-side-w', w: .18, h: 2.9, d: 3.04, x: -1.91, y: 1.15, z: 0, c: mud },
  { name: 'wall-side-e', w: .18, h: 2.9, d: 3.04, x: 1.91, y: 1.15, z: 0, c: mud },
  { name: 'lintel-wall', w: 1.10, h: .35, d: .18, x: -.70, y: 2.425, z: 1.61, c: mud },
  // Floor slab + door step (tops = collider tops .12 / .06).
  { name: 'floor', w: 3.64, h: .42, d: 3.22, x: 0, y: -.09, z: .09, c: earth },
  { name: 'door-step', w: 1.30, h: .36, d: .50, x: -.70, y: -.12, z: 1.95, c: earth },
  // Ceiling (thatch underside) + centre beam.
  { name: 'ceiling', w: 3.64, h: .08, d: 3.04, x: 0, y: 2.36, z: 0, c: [.30, .22, .13] },
  { name: 'beam', w: 3.64, h: .12, d: .14, x: 0, y: 2.26, z: 0, c: wood },
  // Plaster liners + dado band on inner faces.
  { name: 'liner-back', w: 3.64, h: 2.2, d: .04, x: 0, y: 1.22, z: -1.50, c: plaster },
  { name: 'liner-front-w', w: .57, h: 2.2, d: .04, x: -1.535, y: 1.22, z: 1.50, c: plaster },
  { name: 'liner-front-e', w: 1.97, h: 2.2, d: .04, x: .835, y: 1.22, z: 1.50, c: plaster },
  { name: 'liner-lintel', w: 1.10, h: .07, d: .04, x: -.70, y: 2.285, z: 1.50, c: plaster },
  { name: 'liner-west', w: .04, h: 2.2, d: 3.04, x: -1.80, y: 1.22, z: 0, c: plaster },
  { name: 'liner-east', w: .04, h: 2.2, d: 3.04, x: 1.80, y: 1.22, z: 0, c: plaster },
  { name: 'dado-back', w: 3.64, h: .7, d: .05, x: 0, y: .47, z: -1.495, c: dado },
  { name: 'dado-front-e', w: 1.97, h: .7, d: .05, x: .835, y: .47, z: 1.495, c: dado },
  // Door frame proud on the outer face (leaf = main.ts hinged door).
  { name: 'jamb-w', w: .14, h: 2.28, d: .26, x: -1.32, y: 1.26, z: 1.63, c: wood },
  { name: 'jamb-e', w: .14, h: 2.28, d: .26, x: -.08, y: 1.26, z: 1.63, c: wood },
  { name: 'lintel-wood', w: 1.38, h: .16, d: .26, x: -.70, y: 2.33, z: 1.63, c: wood },
  // Window: dark recess + frame outside, shutter panel inside
  // (was one painted panel on the solid box).
  { name: 'window-dark', w: .8, h: .8, d: .06, x: .9, y: 1.6, z: 1.71, c: dark },
  { name: 'window-frame-t', w: .94, h: .09, d: .08, x: .9, y: 2.045, z: 1.71, c: wood },
  { name: 'window-frame-b', w: .94, h: .09, d: .08, x: .9, y: 1.155, z: 1.71, c: wood },
  { name: 'window-shutter', w: .8, h: .8, d: .05, x: .9, y: 1.6, z: 1.49, c: woodPale },
  // Furniture = charpai/trunk/matka colliders.
  { name: 'charpai-top', w: 1.7, h: .09, d: .84, x: .95, y: .505, z: -.95, c: khaki },
  { name: 'charpai-base', w: 1.55, h: .34, d: .70, x: .95, y: .29, z: -.95, c: wood },
  { name: 'charpai-blanket', w: .7, h: .07, d: .78, x: 1.35, y: .585, z: -.95, c: indigo },
  { name: 'charpai-pillow', w: .45, h: .11, d: .32, x: .35, y: .605, z: -.95, c: cream },
  { name: 'trunk', w: .84, h: .44, d: .52, x: -1.35, y: .34, z: -1.15, c: wood },
  { name: 'trunk-lid', w: .90, h: .08, d: .58, x: -1.35, y: .58, z: -1.15, c: woodPale },
  { name: 'rug', w: 1.9, h: .03, d: 1.2, x: -.2, y: .135, z: .1, c: post },
  { name: 'rug-inner', w: 1.6, h: .032, d: .95, x: -.2, y: .136, z: .1, c: cream },
  { name: 'lamp-shade', w: .36, h: .16, d: .36, x: .1, y: 2.12, z: .1, c: post },
  { name: 'lamp-bulb', w: .12, h: .12, d: .12, x: .1, y: 2.0, z: .1, c: [1.2, 1.0, .62] },
];

// ---- Interior camera, hut-local frame ----
// dakghar.ts clamp/glide assume an axis-aligned room with the door
// in the +z wall — the hut local frame already is that (door wall
// z=+1.52s inner face, interior extends to -1.52s). Transform
// hero/cam/heading into scaled local metres, reuse the proven
// clamp/glide, transform back out. Room is small (3.64x3.04*s):
// want 2.2m, bounds .18m off the liners.
export function hutRoom(h: FarHut): InteriorRoom {
  const s = h.s;
  const box = (x0: number, x1: number, z0: number, z1: number,
      yTop: number) =>
    [x0 * s, x1 * s, z0 * s, z1 * s, h.baseY + yTop * s] as const;
  return {
    cx: 0, cz: 0, hw: HUT_INNER.maxX * s, hd: HUT_INNER.maxZ * s,
    doorX: HUT_DOOR.lx * s, frontInnerZ: HUT_INNER.maxZ * s,
    floorY: h.baseY + HUT_INNER.floorY * s, want: 2.2,
    minX: HUT_INNER.minX * s + .18, maxX: HUT_INNER.maxX * s - .18,
    minZ: HUT_INNER.minZ * s + .18, maxZ: HUT_INNER.maxZ * s - .18,
    keepout: [
      // Tall furniture (ray-stop, first 4): charpai, trunk, matka,
      // open door leaf arc. Mirrors HUT_COLLIDERS expanded ~.18m.
      box(-.08, 1.98, -1.55, -.35, .75),
      box(-1.95, -.75, -1.59, -.71, .82),
      box(1.08, 1.92, .63, 1.47, .92),
      box(-.36, .28, .45, 1.79, 2.2),
      // Door jambs (glide slide only), door column x=-.70.
      box(-1.43, -1.17, 1.34, 1.88, 2.3),
      box(-.23, .03, 1.34, 1.88, 2.3),
    ],
    visual: [
      [.1, 1.8, -1.37, -.53], [-1.77, -.93, -1.41, -.89],
      [1.26, 1.74, .81, 1.29], [-.18, .10, .63, 1.61],
    ].map(([x0, x1, z0, z1]) =>
      [x0 * s, x1 * s, z0 * s, z1 * s] as const),
  };
}
const toLocalPt = (h: FarHut, x: number, z: number) => {
  const { lx, lz } = hutToLocal(h, x, z);
  return { x: lx, z: lz };
};
const fromLocalPt = (h: FarHut, x: number, z: number) =>
  hutToWorld(h, x / h.s, z / h.s);
function localHeading(h: FarHut, heading: number) {
  const fx = Math.sin(heading), fz = Math.cos(heading);
  const c = Math.cos(h.rotY), s = Math.sin(h.rotY);
  return Math.atan2(fx * c - fz * s, fx * s + fz * c);
}
export function clampHutCamera(h: FarHut,
    cam: { x: number; y: number; z: number },
    hero: { x: number; z: number }, heading?: number) {
  const room = hutRoom(h);
  const cc = toLocalPt(h, cam.x, cam.z), hc = toLocalPt(h, hero.x, hero.z);
  const r = clampInteriorCamera({ x: cc.x, y: cam.y, z: cc.z }, hc,
    heading === undefined ? undefined : localHeading(h, heading), room);
  if (r.blend <= 0) return { ...cam, blend: 0,
    lookX: hero.x, lookY: r.lookY, lookZ: hero.z };
  const p = fromLocalPt(h, r.x, r.z), l = fromLocalPt(h, r.lookX, r.lookZ);
  // Lens under the ceiling (underside 2.32*s): the shared clamp's
  // ty cap is floorY+2.06, which pokes through at s=.85.
  return { x: p.x, y: Math.min(r.y, h.baseY + 2.14 * h.s), z: p.z,
    blend: r.blend, lookX: l.x, lookY: r.lookY, lookZ: l.z };
}
/** Glide the lens in hut-local frame; lens/target/hero are world. */
export function stepHutLens(h: FarHut,
    lens: { x: number; y: number; z: number },
    target: { x: number; y: number; z: number }, dt: number,
    hero: { x: number; z: number }) {
  const room = hutRoom(h);
  const lc = toLocalPt(h, lens.x, lens.z), tc = toLocalPt(h, target.x, target.z);
  const hc = toLocalPt(h, hero.x, hero.z);
  const r = stepInteriorLens({ x: lc.x, y: lens.y, z: lc.z },
    { x: tc.x, y: target.y, z: tc.z }, dt, room, hc);
  const p = fromLocalPt(h, r.x, r.z);
  // Same ceiling cap as clampHutCamera, but only while the lens is
  // over the hut footprint — glide-out must rise to the chase pose.
  const overHut = Math.abs(r.x) < HUT_INNER.maxX * h.s + .3 &&
    Math.abs(r.z) < HUT_INNER.maxZ * h.s + .3;
  return { x: p.x, z: p.z,
    y: overHut ? Math.min(r.y, h.baseY + 2.14 * h.s) : r.y };
}
export function hutExitTarget(h: FarHut,
    lens: { x: number; y: number; z: number },
    chase: { x: number; y: number; z: number }) {
  const lc = toLocalPt(h, lens.x, lens.z), cc = toLocalPt(h, chase.x, chase.z);
  const r = interiorExitTarget({ x: lc.x, y: lens.y, z: lc.z },
    { x: cc.x, y: chase.y, z: cc.z }, hutRoom(h));
  const p = fromLocalPt(h, r.x, r.z);
  return { x: p.x, y: r.y, z: p.z };
}
