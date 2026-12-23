// Drive59 w01 — enterable village houses (all six house-a/b).
// Measured from house-a.glb / house-b.glb (identical geometry, triangle
// section 2026-12-22): the real door is in the VERANDA (-z local) wall,
// opening x[-3.15,-1.91] y[0.29,2.24] in wall z=-2.60 (inner face
// -2.32), sill = veranda platform top .286. The +z porch is decorative
// (front wall z=3.54 is solid across). A trim door leaf (slatted panel
// y[.40,1.29], x[-3.09,-2.02], z~-2.60) fills the lower opening in the
// GLB; testLoop drops those tris from the instanced trim geometry and
// Drive63 lane10: main.ts hangs a real B/tap hinged leaf in the gap
// (houseDoorLeaf below, ships open) — no static fake leaf.
// Wall block x[-6.435,6.084] z[-2.600,3.542], inner faces front z=3.37,
// back z=-2.32, floor/plinth top y=.29. Pure data/math, no three.js:
// buildings.ts HOUSE_COLLIDERS carries the wall segments, testLoop
// registers openings + interior visuals, main.ts prompt/camera.
import { BUILDINGS, type BuildingPlacement } from './buildings.ts';
import { clampInteriorCamera, stepInteriorLens, interiorExitTarget,
  type InteriorRoom } from './dakghar.ts';

export const HOUSE_DOOR = {
  lx: -2.53, lz: -2.60, width: 1.24, sillY: .29, headY: 2.24,
} as const;
/** Local interior bounds (inner wall faces). */
export const HOUSE_INNER = {
  minX: -6.19, maxX: 5.83, minZ: -2.32, maxZ: 3.37, floorY: .29,
} as const;

export const HOUSES: BuildingPlacement[] =
  BUILDINGS.filter(b => b.lods.includes('silhouette'));

/** House-local (lx,lz) -> world. THREE rotY mapping, same formula as
 *  placeholderSpec / HOUSE_COLLIDERS registration in testLoop. */
export function houseToWorld(b: BuildingPlacement, lx: number, lz: number) {
  const c = Math.cos(b.rotY), s = Math.sin(b.rotY);
  return { x: b.x + lx * c + lz * s, z: b.z - lx * s + lz * c };
}
export function houseToLocal(b: BuildingPlacement, x: number, z: number) {
  const c = Math.cos(b.rotY), s = Math.sin(b.rotY);
  const dx = x - b.x, dz = z - b.z;
  return { lx: dx * c - dz * s, lz: dx * s + dz * c };
}
/** World door centre + unit inward direction (local +z rotated). */
export function houseDoorWorld(b: BuildingPlacement) {
  const p = houseToWorld(b, HOUSE_DOOR.lx, HOUSE_DOOR.lz);
  return { ...p, dirX: Math.sin(b.rotY), dirZ: Math.cos(b.rotY) };
}
/** Drive63 lane10: hinged leaf for the B/tap door verb (main.ts
 *  addHouseDoor). Hinge = east jamb (-1.91,-2.46 wall centre), leaf
 *  1.16m fills the 1.24m gap when shut (closedDir = local -x in
 *  world), sign +1 swings the tip inside (local +z). baseRotY orients
 *  the leaf mesh (panel along +x) onto closedDir: rotation.y =
 *  baseRotY + sign*angle tracks leafGeom exactly. */
export const HOUSE_LABELS: Record<string, string> = {
  'house-a-ne': 'Chaudhary ghar', 'house-b-nw': 'Mistri ghar',
  'house-b-ne': 'School-master ghar', 'house-a-sw': 'Khet wala ghar',
  'house-a-se': 'Peepal wala ghar', 'house-b-s': 'Nahar kinare ghar',
};
export function houseDoorLeaf(b: BuildingPlacement) {
  const hinge = houseToWorld(b, -1.91, -2.46);
  const centre = houseDoorWorld(b);
  return { hingeX: hinge.x, hingeZ: hinge.z, length: 1.16,
    dirX: -Math.cos(b.rotY), dirZ: Math.sin(b.rotY),
    sign: 1 as const, baseRotY: Math.PI + b.rotY,
    centreX: centre.x, centreZ: centre.z, baseY: .30, height: 1.92,
    label: (HOUSE_LABELS[b.id] ?? b.id) + ' darwaza' };
}
export const insideHouseLocal = (lx: number, lz: number) =>
  lx > HOUSE_INNER.minX && lx < HOUSE_INNER.maxX &&
  lz > HOUSE_INNER.minZ && lz < HOUSE_INNER.maxZ;

export interface HouseDoorState {
  house: BuildingPlacement; lx: number; lz: number;
  inside: boolean; /** within E step-through range of the door */
  atDoor: boolean; doorDist: number;
}
/** Nearest house whose door the hero is at (either side), or inside.
 *  atDoor: door column only — |lx-doorX| < .72 (gap half-width .62
 *  + .10 jamb tolerance), doorDist < 1.45, lz in [-4.3,-.9]
 *  (veranda through threshold to just inside) — E steps through,
 *  walking also works. Drive65 laneA: was a .95 x 3.4 rectangle, so
 *  E teleported through the solid back-wall segments beside the
 *  gap and from 1.94m away at its far corners, while the prompt
 *  promised entry facing solid wall. */
export function houseDoorState(x: number, z: number): HouseDoorState | null {
  let best: HouseDoorState | null = null;
  for (const house of HOUSES) {
    const { lx, lz } = houseToLocal(house, x, z);
    const inside = insideHouseLocal(lx, lz);
    const doorDist = Math.hypot(lx - HOUSE_DOOR.lx, lz - HOUSE_DOOR.lz);
    const atDoor = Math.abs(lx - HOUSE_DOOR.lx) < .72 &&
      doorDist < 1.45 && lz > -4.3 && lz < -.9;
    if (!inside && !atDoor) continue;
    if (!best || doorDist < best.doorDist)
      best = { house, lx, lz, inside, atDoor, doorDist };
  }
  return best;
}
/** Drive68 lane01 + Drive70 lane06: the GLB houses' only real door
 *  is round the back (veranda, -z local); the +z porch every
 *  mission doorstep faces (Amro's taught doorstep is local
 *  lx=-2.93, lz=+8.48 at house-a-se) is decorative and its front
 *  wall solid, so a player at the obvious front found no prompt
 *  and no way in ("can't enter houses"). Drive68 hinted only the
 *  porch column within lz<6.4 — measured Drive70 sweep: 6/25 of
 *  the frontage at wall distance, 0/25 at doorstep distance, so
 *  the normal front approach (centre, ladder side lx=3.4, or the
 *  doorstep itself) still showed nothing. Hint now covers the
 *  whole frontage (wall block lx[-6.435,6.084]) out to lz 9.2,
 *  past the doorstep; sweep-verified no prop/fleet/seat/other
 *  door sits in that zone for any of the six houses. main.ts
 *  shows an info line pointing round the back; never at the real
 *  door, inside, or off the frontage. */
export function houseFrontHint(x: number, z: number):
    { house: BuildingPlacement; label: string } | null {
  for (const house of HOUSES) {
    const { lx, lz } = houseToLocal(house, x, z);
    if (lx > -6.4 && lx < 6.1 && lz > 3.54 && lz < 9.2)
      return { house, label: HOUSE_LABELS[house.id] ?? house.id };
  }
  return null;
}
/** E step-through target: outside -> just inside (lz=-1.55, clear of
 *  the west interior block east edge -3.35 and the open leaf), inside
 *  -> veranda (lz=-3.55, on the .286 platform between posts). Heading
 *  faces through the door. Null when not at a door. */
export function houseStepThrough(x: number, z: number,
    doorOpen = true):
    { x: number; z: number; heading: number; entering: boolean;
      id: string } | null {
  const st = houseDoorState(x, z);
  if (!st || !st.atDoor || !doorOpen) return null; // shut leaf: no E-through
  const entering = st.lz < HOUSE_INNER.minZ;
  const p = houseToWorld(st.house, HOUSE_DOOR.lx, entering ? -1.55 : -3.55);
  const d = houseDoorWorld(st.house);
  const heading = Math.atan2(entering ? d.dirX : -d.dirX,
    entering ? d.dirZ : -d.dirZ);
  return { ...p, heading, entering, id: st.house.id };
}

// ---- Interior camera, canonical frame ----
// dakghar.ts clamp/glide assume an axis-aligned room with the door in
// the +z wall. Canonical house frame = local negated on both axes
// (rotation by PI): door wall becomes +z (frontInnerZ=2.32), doorX=
// +2.53, interior extends to z=-3.37. Transform hero/cam/heading in,
// reuse the proven clamp/glide, transform the lens/look back out —
// works for every house rotation with no new camera math.
const canonBox = (lx0: number, lx1: number, lz0: number, lz1: number,
    yTop: number) =>
  [-lx1, -lx0, -lz1, -lz0, yTop] as const;
export const HOUSE_ROOM: InteriorRoom = {
  cx: .18, cz: -.525, hw: 6.01, hd: 2.845,
  doorX: -HOUSE_DOOR.lx, frontInnerZ: -HOUSE_INNER.minZ,
  floorY: HOUSE_INNER.floorY, want: 3.0,
  // .18m off inner faces (near plane .1), canonical coords.
  minX: -HOUSE_INNER.maxX + .18, maxX: -HOUSE_INNER.minX - .18,
  minZ: -HOUSE_INNER.maxZ + .18, maxZ: -HOUSE_INNER.minZ - .18,
  keepout: [
    // Tall furniture (ray-stop, first 4): almari, shelf, west GLB
    // interior block, open door leaf. Mirrors HOUSE_COLLIDERS /
    // HOUSE_INTERIOR_BOXES expanded ~.18m. SYNC RISK as haveli.
    canonBox(3.9, 5.7, 2.72, 3.32, 2.35),
    canonBox(-6.05, -5.45, -1.6, .4, 2.15),
    canonBox(-5.35, -3.35, -.35, 1.05, 2.2),
    canonBox(-2.0, -1.45, -2.55, -1.25, 2.2), // open hinged leaf arc
    // Door jambs (glide slide only), canonical door column x=2.53.
    canonBox(-3.32, -3.08, -2.85, -2.30, 2.4),
    canonBox(-1.98, -1.74, -2.85, -2.30, 2.4),
  ],
  visual: [
    [-5.7, -3.9, -3.32, -2.72], [5.5, 6.05, -.35, 1.55],
    [3.35, 5.35, -1.05, .35], [1.45, 2.0, 1.25, 2.55],
  ],
};
const toCanon = (b: BuildingPlacement, x: number, z: number) => {
  const { lx, lz } = houseToLocal(b, x, z);
  return { x: -lx, z: -lz };
};
const fromCanon = (b: BuildingPlacement, x: number, z: number) =>
  houseToWorld(b, -x, -z);
function canonHeading(b: BuildingPlacement, heading: number) {
  // World forward (sin,cos) -> local -> canonical (negate both).
  const fx = Math.sin(heading), fz = Math.cos(heading);
  const c = Math.cos(b.rotY), s = Math.sin(b.rotY);
  return Math.atan2(-(fx * c - fz * s), -(fx * s + fz * c));
}
export function clampHouseCamera(b: BuildingPlacement,
    cam: { x: number; y: number; z: number },
    hero: { x: number; z: number }, heading?: number) {
  const cc = toCanon(b, cam.x, cam.z), hc = toCanon(b, hero.x, hero.z);
  const r = clampInteriorCamera({ x: cc.x, y: cam.y, z: cc.z }, hc,
    heading === undefined ? undefined : canonHeading(b, heading),
    HOUSE_ROOM);
  if (r.blend <= 0) return { ...cam, blend: 0,
    lookX: hero.x, lookY: r.lookY, lookZ: hero.z };
  const p = fromCanon(b, r.x, r.z), l = fromCanon(b, r.lookX, r.lookZ);
  return { x: p.x, y: r.y, z: p.z, blend: r.blend,
    lookX: l.x, lookY: r.lookY, lookZ: l.z };
}
/** Glide the lens in canonical frame; lens/target/hero are world. */
export function stepHouseLens(b: BuildingPlacement,
    lens: { x: number; y: number; z: number },
    target: { x: number; y: number; z: number }, dt: number,
    hero: { x: number; z: number }) {
  const lc = toCanon(b, lens.x, lens.z), tc = toCanon(b, target.x, target.z);
  const hc = toCanon(b, hero.x, hero.z);
  const r = stepInteriorLens({ x: lc.x, y: lens.y, z: lc.z },
    { x: tc.x, y: target.y, z: tc.z }, dt, HOUSE_ROOM, hc);
  const p = fromCanon(b, r.x, r.z);
  return { x: p.x, y: r.y, z: p.z };
}
export function houseExitTarget(b: BuildingPlacement,
    lens: { x: number; y: number; z: number },
    chase: { x: number; y: number; z: number }) {
  const lc = toCanon(b, lens.x, lens.z), cc = toCanon(b, chase.x, chase.z);
  const r = interiorExitTarget({ x: lc.x, y: lens.y, z: lc.z },
    { x: cc.x, y: chase.y, z: cc.z }, HOUSE_ROOM);
  const p = fromCanon(b, r.x, r.z);
  return { x: p.x, y: r.y, z: p.z };
}

// ---- Interior visuals (house-local boxes, testLoop merges per house) ----
// GLB shell inner faces + west interior trim already render; these add
// what the shell lacks: ceiling (roof underside is backface-culled),
// floor overlay over the .29 plinth, east furniture matching the new
// colliders, rug, lamp, door frame + open leaf. One merged draw/house.
export interface HouseBox { name: string; w: number; h: number; d: number;
  x: number; y: number; z: number; c: [number, number, number] }
const lime: [number, number, number] = [.82, .74, .58];
const dado: [number, number, number] = [.55, .26, .14];
const wood: [number, number, number] = [.32, .20, .11];
const woodPale: [number, number, number] = [.50, .36, .20];
const dark: [number, number, number] = [.18, .13, .09];
const cream: [number, number, number] = [.86, .79, .64];
const post: [number, number, number] = [.48, .14, .09];
const indigo: [number, number, number] = [.16, .20, .42];
const khaki: [number, number, number] = [.55, .50, .34];
export const HOUSE_INTERIOR_BOXES: HouseBox[] = [
  // Drive71 lane06 (#6 vanish-by-angle): liner/floor/ceiling ends
  // embed >=4cm into the GLB walls. The GLB shell is FrontSide
  // opaque, so from inside every wall tri is a culled backface
  // (raycast: 231/231 backface-first from room centre, 8 dirs) —
  // the liners are the only interior wall, and the old exact-fit
  // ends left 1cm corner slits (liner x[-6.18,5.82] vs inner faces
  // [-6.19,5.83]) that showed outside as hairlines at grazing
  // angles. Proud faces unchanged; ends hidden inside the wall.
  { name: 'floor', w: 12.10, h: .05, d: 5.75, x: -.18, y: .275, z: .525, c: [.52, .41, .29] },
  { name: 'ceiling', w: 12.10, h: .10, d: 5.75, x: -.18, y: 2.60, z: .525, c: dark },
  // Liners proud of GLB inner faces (front/back/sides), dado band.
  { name: 'liner-front', w: 12.10, h: 2.34, d: .06, x: -.18, y: 1.42, z: 3.33, c: lime },
  { name: 'liner-back-w', w: 3.13, h: 2.34, d: .06, x: -4.70, y: 1.42, z: -2.28, c: lime },
  { name: 'liner-back-e', w: 7.78, h: 2.34, d: .06, x: 2.02, y: 1.42, z: -2.28, c: lime },
  { name: 'liner-lintel', w: 1.24, h: .35, d: .06, x: -2.53, y: 2.42, z: -2.28, c: lime },
  { name: 'liner-west', w: .06, h: 2.34, d: 5.75, x: -6.15, y: 1.42, z: .525, c: lime },
  { name: 'liner-east', w: .06, h: 2.34, d: 5.75, x: 5.79, y: 1.42, z: .525, c: lime },
  { name: 'dado-front', w: 12.10, h: .8, d: .07, x: -.18, y: .69, z: 3.325, c: dado },
  { name: 'dado-back-e', w: 7.78, h: .8, d: .07, x: 2.02, y: .69, z: -2.275, c: dado },
  // Door frame proud on the veranda face (leaf = main.ts hinged door).
  { name: 'jamb-w', w: .16, h: 2.05, d: .30, x: -3.22, y: 1.32, z: -2.62, c: wood },
  { name: 'jamb-e', w: .16, h: 2.05, d: .30, x: -1.84, y: 1.32, z: -2.62, c: wood },
  { name: 'lintel', w: 1.62, h: .18, d: .30, x: -2.53, y: 2.38, z: -2.62, c: wood },
  // East furniture = HOUSE_COLLIDERS almari/shelf/charpai/trunk/chauki.
  { name: 'almari', w: 1.8, h: 2.0, d: .55, x: 4.8, y: 1.29, z: 3.02, c: wood },
  { name: 'almari-door-l', w: .8, h: 1.8, d: .05, x: 4.38, y: 1.24, z: 2.73, c: woodPale },
  { name: 'almari-door-r', w: .8, h: 1.8, d: .05, x: 5.22, y: 1.24, z: 2.73, c: woodPale },
  { name: 'shelf', w: .55, h: 1.85, d: 1.9, x: -5.78, y: 1.22, z: -.6, c: wood },
  { name: 'shelf-board-1', w: .5, h: .06, d: 1.8, x: -5.78, y: .85, z: -.6, c: woodPale },
  { name: 'shelf-board-2', w: .5, h: .06, d: 1.8, x: -5.78, y: 1.45, z: -.6, c: woodPale },
  { name: 'charpai-top', w: 1.95, h: .09, d: .95, x: 2.6, y: .68, z: -1.55, c: khaki },
  { name: 'charpai-blanket', w: .8, h: .08, d: .85, x: 3.1, y: .76, z: -1.55, c: indigo },
  { name: 'charpai-pillow', w: .55, h: .12, d: .34, x: 1.95, y: .78, z: -1.55, c: cream },
  { name: 'trunk', w: 1.45, h: .58, d: .6, x: .25, y: .58, z: 3.0, c: wood },
  { name: 'trunk-lid', w: 1.53, h: .10, d: .66, x: .25, y: .92, z: 3.0, c: woodPale },
  { name: 'chauki-top', w: 1.0, h: .07, d: .75, x: 1.6, y: .82, z: .6, c: woodPale },
  { name: 'chauki-legs', w: .85, h: .5, d: .6, x: 1.6, y: .54, z: .6, c: wood },
  { name: 'rug', w: 3.4, h: .03, d: 2.2, x: .6, y: .315, z: -.4, c: post },
  { name: 'rug-inner', w: 3.0, h: .032, d: 1.85, x: .6, y: .316, z: -.4, c: cream },
  { name: 'lamp-shade', w: .48, h: .2, d: .48, x: -.2, y: 2.38, z: .5, c: post },
  { name: 'lamp-bulb', w: .15, h: .15, d: .15, x: -.2, y: 2.24, z: .5, c: [1.2, 1.0, .62] },
];
