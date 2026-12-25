import { ROOMS, DOORS, UPPER_DOORS, insideCompoundWorld }
  from './haveli2.ts'; // Drive126 compound rooms/camera/predicate

// Drive29 w08 / Drive34 (w71/w88 rebase) — enterable Dakghar as pure
// data. No three.js. The building visual is the original procedural
// dakghar.glb (real wall thickness, punched door/windows, interior
// in the same mesh, ceiling slab y=3.10 underside); this file owns
// only colliders + interior camera. wallSegments() replaces the
// solid OBB with perimeter walls + a real door gap, at the GLB's
// authored footprint. World frame: centre (-18,44), front face
// z=48.48, forecourt door path x -19..-17 kept clear.
export interface WallBox { x: number; z: number; hw: number; hd: number; rot: number }

export const DAKGHAR = {
  cx: -18, cz: 44, hw: 5.0, hd: 4.48, h: 4.09, // world half-extents
  doorX: -18, doorW: 1.8, doorH: 2.2, wallT: 0.35,
} as const;

/** Perimeter wall colliders with a door gap in the south (front) wall.
 *  Hero r=0.35 passes the 1.8 m gap with 0.55 m a side; a car-width
 *  circle (r=0.95) wedges. Walls sit inside the visual OBB so the
 *  visual face is never inside the collider (no invisible wall). */
export function dakgharWallSegments(): WallBox[] {
  const { cx, cz, hw, hd, doorX, doorW, wallT: t } = DAKGHAR;
  const zF = cz + hd - t / 2, zB = cz - hd + t / 2;
  const gapL = doorX - doorW / 2, gapR = doorX + doorW / 2;
  const seg = (x0: number, x1: number, z: number): WallBox =>
    ({ x: (x0 + x1) / 2, z, hw: (x1 - x0) / 2, hd: t / 2, rot: 0 });
  return [
    seg(cx - hw, gapL, zF), seg(gapR, cx + hw, zF),      // front + door
    seg(cx - hw, cx + hw, zB),                            // back
    { x: cx - hw + t / 2, z: cz, hw: t / 2, hd: hd - t, rot: 0 },
    { x: cx + hw - t / 2, z: cz, hw: t / 2, hd: hd - t, rot: 0 },
  ];
}

/** Solid interior colliders, world frame. Mirrors the GLB COL_*
 *  empties (local + (-18,44)): counter/pigeonholes/shelf/bench/
 *  sacks/floor parcels. The Drive32 w54 box-interior solids
 *  (sack-public/sorting-table/parcel-stack) are NOT carried over:
 *  their visuals were INTERIOR_BOXES, deleted with shop.glb, and
 *  the GLB has no furniture at those spots — keeping them would
 *  be invisible walls. */
export const interiorColliders = (): WallBox[] => [
  { x: -18, z: 43.2, hw: 3.2, hd: 0.35, rot: 0 },     // counter
  { x: -19.2, z: 40.25, hw: 2.8, hd: 0.17, rot: 0 },  // pigeonholes
  { x: -13.85, z: 42.2, hw: 0.25, hd: 1.7, rot: 0 },  // parcel shelf
  { x: -20.6, z: 46.9, hw: 1.1, hd: 0.25, rot: 0 },   // bench
  { x: -21.9, z: 41.2, hw: 0.5, hd: 0.9, rot: 0 },    // mail sacks
  { x: -15.2, z: 41.1, hw: 0.55, hd: 0.4, rot: 0 },   // floor parcels
  // Drive64 lane08: NO static door-leaf box. The GLB's baked open
  // leaf (sal_wood, local x[-1.04,-.80] z[3.22,4.11]) duplicated
  // main.ts's hinged B/tap leaf: two leaves showed open, and
  // shutting the hinged leaf still left the GLB leaf visibly open
  // inside + this strip blocking the hero (pen .41 at its centre).
  // testLoop now drops those GLB tris (isDakgharDoorLeafTri); the
  // hinged leaf's dynamic collider is the only leaf solid.
];

/** Drive64 lane08: hinged-door specs for the two non-house
 *  buildings, pure so houseEnter.test.ts gates the exact leaves
 *  main.ts hangs (was hard-coded there, untestable; houses already
 *  had houseInterior.houseDoorLeaf). Dakghar: 1.8m gap
 *  x[-18.9,-17.1] at z48.48, floor .14, hinge west jamb, swings
 *  inside (-Z). Haveli: 1.76m gap x[-2.88,-1.12] at z41.325,
 *  plinth .34, double leaf, both swing inside. */
export interface DoorLeafSpec { hingeX: number; hingeZ: number;
  length: number; dirX: number; dirZ: number; sign: 1 | -1 }
export const DAKGHAR_DOOR = { label: 'Dakghar darwaza',
  centreX: -18, centreZ: 48.3, baseY: .14, height: 2.2,
  leaves: [{ hingeX: -18.86, hingeZ: 48.3, length: 1.72,
    dirX: 1, dirZ: 0, sign: 1 }] as DoorLeafSpec[] } as const;
export const HAVELI_DOOR = { label: 'Haveli darwaza',
  centreX: -2, centreZ: 41.3, baseY: .34, height: 2.78,
  leaves: [
    { hingeX: -2.86, hingeZ: 41.3, length: .84, dirX: 1, dirZ: 0, sign: 1 },
    { hingeX: -1.14, hingeZ: 41.3, length: .84, dirX: -1, dirZ: 0, sign: -1 },
  ] as DoorLeafSpec[] } as const;
/** Drive64 lane08: centroid test for the GLB's baked open door
 *  leaf + its handle, dropped in testLoop so only the hinged leaf
 *  renders. Measured on dakghar.glb (local frame): sal_wood leaf
 *  82 tris, vert bbox x[-1.04,-.80] y[.14,2.44] z[3.22,4.11];
 *  flat_metal handle 28 tris x[-.82,-.75] y[1.12,1.19] z[3.22,3.38].
 *  Door-frame tris sit at centroid z>=4.24, outside the z<4.20
 *  bound, so the frame survives. Pure; testLoop applies the cut
 *  only on the exact measured counts (82/28). */
export const isDakgharDoorLeafTri = (cx: number, cy: number, cz: number) =>
  cx > -1.05 && cx < -.65 && cy > 0 && cy < 2.45 && cz > 3.05 && cz < 4.20;

/** Forecourt solids proud of the wall footprint (GLB COL_postbox +
 *  measured tread verts): red post box east of the door, and the
 *  two entrance treads as steppable supports at their exact visual
 *  tops (upper .14 = floor, lower .07; treads z 48.48..49.59 /
 *  49.59..49.91). */
export const POSTBOX: WallBox = { x: -14.1, z: 49.43, hw: 0.32, hd: 0.32, rot: 0 };
export const DAKGHAR_STEPS = [
  { x: -18, z: 49.04, hw: 1.35, hd: 0.56, top: 0.14 },
  { x: -18, z: 49.75, hw: 1.53, hd: 0.16, top: 0.07 },
] as const;

/** GLB sign/board planes (measured node bounds, world frame) for the
 *  collider registry's non-solid records: fascia 6.84x0.80 at
 *  z 48.89 y 3.50..4.30, blade two-faced x -13.50/-13.40
 *  z 49.04..49.82 y 2.23..3.01, notice board z 48.57 y 1.14..1.90.
 *  All overhead or wall-backed; none in the door path. */
export const DAKGHAR_SIGNS = {
  fascia: { x: -18, z: 48.89, hw: 3.42, hd: 0.05, y0: 3.50, y1: 4.30 },
  blade: { x: -13.45, z: 49.43, hw: 0.05, hd: 0.39, y0: 2.23, y1: 3.01 },
  board: { x: -16.42, z: 48.57, hw: 0.48, hd: 0.05, y0: 1.14, y1: 1.90 },
} as const;

/** Drive35 salmon-floor fix. Root cause is geometry, not lighting:
 *  the GLB `terracotta_dado` prim carries a full-footprint plinth
 *  box whose top face (2 tris, x±5.12 z±4.60, y=0.22, 94.21 m²)
 *  sits 8 cm ABOVE the checker floor slab (x±4.65 z±4.13, top
 *  y=0.14, 76.82 m²) and buries it whole — the room's visible
 *  "floor" was that terracotta plane (texture mean RGB 148,72,47,
 *  one 0.25x0.25 UV sub-rect stretched over 10.24x9.20 m) warmed
 *  by the two interior point lamps; hero feet (support y=0.14)
 *  also sank 8 cm under it. The checker texture itself is neutral
 *  brown (mean 115,100,79) with no vertex colours and no code
 *  tint overlay, so no albedo/light/tone-map change can unbury it.
 *  Fix in code (GLB untouched): testLoop drops exactly those 2
 *  tris and re-lays the plinth top as a ring outside the checker
 *  footprint — exterior ledge/under-wall strip kept, interior
 *  opened — with the door strip notched out and a threshold quad
 *  at floor level y=0.14 across the doorway (else a 0.22 lip
 *  across the door path, or a see-through slot if just cut).
 *  UVs reuse the measured plinth-top mapping (u .625@x=5.12 ..
 *  .875@x=-5.12, v .50@z=-4.60 .. .25@z=4.60) so the ledge keeps
 *  its authored texel density/phase. Pure data, no three.js. */
export const PLINTH_TOP = {
  y: .22, hw: 5.12, hd: 4.60,          // measured GLB plinth box top
  holeHw: 4.65, holeHd: 4.13,          // checker slab footprint
  floorY: .14,                          // checker slab top / support
} as const;
/** True only for the 2 authored plinth-top triangles: all verts at
 *  plinth-top height and spanning most of the footprint (a dado
 *  wall/skirting tri at y=.22, if a re-export adds one, survives). */
export function isPlinthTopTri(
  p: readonly (readonly [number, number, number])[]): boolean {
  if (p.length !== 3) return false;
  const xs = p.map(q => q[0]), zs = p.map(q => q[2]);
  return p.every(q => Math.abs(q[1] - PLINTH_TOP.y) < 1e-4)
    && Math.max(...xs) - Math.min(...xs) > 9
    && Math.max(...zs) - Math.min(...zs) > 8;
}
/** Replacement plinth-top ring + door threshold as non-indexed
 *  triangles (positions xyz, uvs uv), up-facing winding. Ring area
 *  16.54 m² + threshold 0.85 m² (was 94.21 m² solid). */
export function plinthTopRing(): { positions: number[]; uvs: number[] } {
  const { y, hw, hd, holeHw, holeHd, floorY } = PLINTH_TOP;
  const doorHw = DAKGHAR.doorW / 2;
  const positions: number[] = [], uvs: number[] = [];
  const quad = (x0: number, z0: number, x1: number, z1: number, qy: number) => {
    for (const [x, z] of [[x0, z0], [x0, z1], [x1, z1],
                          [x0, z0], [x1, z1], [x1, z0]] as const) {
      positions.push(x, qy, z);
      uvs.push(.75 - x * (.25 / (2 * hw)), .375 - z * (.25 / (2 * hd)));
    }
  };
  quad(-hw, -hd, hw, -holeHd, y);            // north strip
  quad(-hw, holeHd, -doorHw, hd, y);         // south, west of door
  quad(doorHw, holeHd, hw, hd, y);           // south, east of door
  quad(-hw, -holeHd, -holeHw, holeHd, y);    // west strip
  quad(holeHw, -holeHd, hw, holeHd, y);      // east strip
  quad(-doorHw, holeHd, doorHw, hd, floorY); // door threshold
  return { positions, uvs };
}

/** Front wall inner face (outer 48.48 - wallT 0.35): interior-camera
 *  depth origin; was FACADE.wallZ 48.10 for the salvage shop. */
export const FRONT_INNER_Z = DAKGHAR.cz + DAKGHAR.hd - DAKGHAR.wallT;

/** Interior camera (Drive31 w02 pull-in, Drive32 authored framing,
 *  Drive33 interior-cam audit). Chase dist on foot is 5.5m in a
 *  9.3x8.3m room: unclamped, the lens exits through the front wall
 *  (or the door gap, framing blank liner planes). Drive32 swung the
 *  lens to the longest of 8 discrete rays: argmax flips teleported
 *  it up to 5.6m on a 1deg turn, the entry blend segment crossed the
 *  front wall/lintel (blank plane sweep on every entry), the
 *  lens parked inside shelf/pigeonholes/door leaf (only the counter
 *  was avoided), and `inRoom` had no north bound, so walking BEHIND
 *  the dakghar (or anywhere north in the door column) put the lens
 *  inside the room staring at the back wall. Drive33: continuous
 *  behind-hero framing (dist shrinks to the room/furniture ray-stop,
 *  lens rises over the shoulder when tight, y capped under the door
 *  lintel), blend gated to the room + axial door approach/exit, and
 *  main.ts glides the actual lens to this target via
 *  stepInteriorLens (portal waypoint + keep-out slide), so no
 *  target motion can pop or clip. Pure. */
export const INTERIOR_CAM = {
  // .13-.18m off the inner wall faces (near plane .1): tight enough that
  // a hero backed to a wall still gets an over-shoulder lens.
  minX: -22.32, maxX: -13.68, minZ: 40.18, maxZ: 47.60,
  minY: .55, maxY: 2.45,
} as const;
export const insideDakghar = (x: number, z: number) =>
  x > DAKGHAR.cx - DAKGHAR.hw && x < DAKGHAR.cx + DAKGHAR.hw &&
  z > DAKGHAR.cz - DAKGHAR.hd && z < FRONT_INNER_Z;
/** Lens keep-out AABBs [x0,x1,z0,z1,yTop] (expanded ~.18m): tall
 *  furniture the behind-hero ray must stop short of (shelf,
 *  pigeonholes, counter run incl. grille/hang-board, door leaf)
 *  plus the portal jambs/reveals for the glide slide. yTop is the
 *  visual top: the glide may pass OVER a box only above it (the
 *  old floorY+2.21 gate let a chase-height lens sit inside the
 *  jamb/column XZ, where the wall/column visual is still solid). */
export const INTERIOR_KEEPOUT: readonly (readonly [number, number, number, number, number])[] = [
  [-14.28, -13.42, 40.32, 44.08, 1.90], [-22.18, -16.22, 39.90, 40.60, 2.55],
  [-21.50, -14.50, 42.50, 43.90, 2.08],
  // Drive64 lane08: open HINGED leaf segment (-18.86,48.3)->
  // (-19.33,46.65) bbox +.18 (was the baked GLB leaf's box).
  [-19.51, -18.68, 46.47, 48.48, 2.34],
  // Drive42 w11: jamb faces .18m clear of the leaf east face
  // (-18.80) / east reveal (-17.10); was .02/.12, inside the .1
  // near plane, so a glide sliding on the keep-out face clipped
  // the leaf edge as a blank plane sweep.
  [-19.30, -18.62, 47.95, 48.90, 4.09], [-17.28, -16.70, 47.95, 48.90, 4.09],
];
/** Drive36 w09: interior-camera room config. Dakghar was the only
 *  enterable room with a clamp; the haveli hall (testLoop haveli():
 *  centre (-2,38), inner faces x -9.65..5.65 / z 34.85..41.15, floor
 *  top .40, ceiling beams underside 3.25, string slab 3.51, hanging
 *  lamp shade bottom 2.77 at (-2,37.75), door gap x -2.88..-1.12 in
 *  the south wall, lintel bottom 3.5) ran on raw chase pull-in:
 *  XZ-only pull + unbounded lift put a wall-backed lens at y~5.3,
 *  through the ceiling, and entry framed the hero through the 1.76m
 *  door from the veranda until a turn snapped the pull-in inside.
 *  Same pure clamp/glide, per-room bounds/keep-outs/floor. Keep-out
 *  order matters: first 4 are ray-stop furniture, the rest portal
 *  jambs / veranda columns (glide slide only). Haveli keep-outs mirror testLoop
 *  furniture colliders expanded ~.18m (almari, shelf, open door
 *  leaves); trunk/chauki/charpais are <=1.11m tall, under the lens
 *  (ty >= floorY+1.56 = 1.96), and the lamp shade (bottom 2.77) is
 *  above the lens cap (floorY+2.06 = 2.46), so none need keep-outs.
 *  SYNC RISK: haveli furniture moves in testLoop must move these. */
export interface InteriorRoom {
  id?: string;
  cx: number; cz: number; hw: number; hd: number;
  doorX: number; frontInnerZ: number; floorY: number; want: number;
  minX: number; maxX: number; minZ: number; maxZ: number;
  keepout: readonly (readonly [number, number, number, number, number])[];
  // Drive42 w11: tall furniture VISUAL boxes (first-4 keep-outs
  // are these expanded, unevenly: counter keep-out reaches .35
  // south of the visual). Shoulder/tangential rejection tests
  // visual+.20, not keep-out shrunk .16 -- the shrink allowed
  // the lens .02m from the almari corner (near plane .1).
  visual: readonly (readonly [number, number, number, number])[];
}
export const DAKGHAR_ROOM: InteriorRoom = {
  cx: DAKGHAR.cx, cz: DAKGHAR.cz, hw: DAKGHAR.hw, hd: DAKGHAR.hd,
  doorX: DAKGHAR.doorX, frontInnerZ: FRONT_INNER_Z, floorY: .14,
  want: 3.1, ...INTERIOR_CAM, keepout: INTERIOR_KEEPOUT,
  visual: [
    [-14.10, -13.60, 40.50, 43.90], [-22.00, -16.40, 40.08, 40.42],
    [-21.20, -14.80, 42.85, 43.55], [-19.33, -18.86, 46.65, 48.30], // open hinged leaf bbox (lane08)
  ],
};
export const HAVELI_ROOM: InteriorRoom = {
  cx: -2, cz: 38, hw: 8, hd: 3.5,
  doorX: -2, frontInnerZ: 41.15, floorY: .40, want: 3.4,
  // Drive42 w11: .18m off the Drive34 dressing faces, not the
  // bare inner walls (near plane .1). Dado/pilaster faces sit
  // .08-.09 proud of the walls (x -9.57/5.57, back painting
  // z 34.95, front shutters z 41.06); the old bounds (-9.47..
  // 5.47, 35.03..40.97) parked the lens .09-.10m from those
  // faces -- at/inside the near plane, so the near-plane corners
  // clipped the dressing and a wall behind the lens filled the
  // frame edge as a blank plane (grid: 8677/46320 poses <.10m).
  minX: -9.39, maxX: 5.39, minZ: 35.13, maxZ: 40.88,
  keepout: [
    [2.24, 4.96, 34.63, 35.63, 2.83], [-8.64, -6.16, 34.64, 35.56, 2.69],
    [-3.96, -2.74, 40.98, 41.43, 3.12], [-1.26, -0.04, 40.98, 41.43, 3.12],
    [-3.40, -2.82, 41.00, 42.00, 6.90], [-1.18, -0.60, 41.00, 42.00, 6.90],
    // Drive53 w08: veranda columns (testLoop: r .17, top 3.5,
    // x -8.25..4.25 step 2.5, z 42.30) had no keep-out, and the
    // Drive50 entry staging (z 42.12, just south of the jambs)
    // routed the glide straight through the door-flanking
    // columns: axis distance 0.02m at y 2.55 on the Drive50
    // trap-escape starts, 0.10m on exit to a lateral chase.
    // Expanded .18 like the rest; staging (max keep-out z1 +.12)
    // now sits south of the column line at z 42.77.
    [-8.60, -7.90, 41.95, 42.65, 3.50], [-6.10, -5.40, 41.95, 42.65, 3.50],
    [-3.60, -2.90, 41.95, 42.65, 3.50], [-1.10, -0.40, 41.95, 42.65, 3.50],
    [1.40, 2.10, 41.95, 42.65, 3.50], [3.90, 4.60, 41.95, 42.65, 3.50],
  ],
  visual: [
    [2.42, 4.78, 34.855, 35.405], [-8.46, -6.34, 34.83, 35.37],
    [-3.78, -2.92, 41.155, 41.245], [-1.08, -0.22, 41.155, 41.245],
  ],
};
/** Drive126: inside = the whole compound (darwaza..back range), not
 *  the old 16x7 hall. Animal keep-out/threshold, landmark E state
 *  and the inside hint all read this. HAVELI_ROOM above stays as the
 *  legacy front-range clamp object for w08; main.ts selects the
 *  per-room clamp from HAVELI_ROOMS below. */
export const insideHaveli = insideCompoundWorld;
/** Drive126 per-room interior camera clamps, world frame, built from
 *  haveli2 ROOMS/DOORS. Courtyard/verandas/gallery/stairwell are
 *  deliberately absent: open sky / tall well, chase camera owns them.
 *  doorX/frontInnerZ follow the InteriorRoom contract (south wall
 *  plane + door column); keepout = door jambs of every door into the
 *  room (glide slide), visual = [] (no tall furniture ray-stop yet;
 *  room furniture is low charpai/trunk class). */
export interface HaveliRoomCam { id: string; room: InteriorRoom }
export const HAVELI_ROOMS: HaveliRoomCam[] = ROOMS
  .filter(r => !r.id.startsWith('veranda') && r.id !== 'stairwell')
  .map(r => {
    const doors = [...DOORS, ...UPPER_DOORS]
      .filter(d => d.from === r.id || d.to === r.id);
    const south = doors.find(d => d.wall === 'x'
      && Math.abs(d.z - r.z1) < .6) ?? doors[0];
    const keepout = doors.flatMap(d => {
      const wx = d.x - 2, wz = d.z + 38, hw = d.width / 2;
      return d.wall === 'x'
        ? [[wx - hw - .55, wx - hw + .05, wz - .45, wz + .45, r.floorY + 2.4],
           [wx + hw - .05, wx + hw + .55, wz - .45, wz + .45, r.floorY + 2.4]] as const
        : [[wx - .45, wx + .45, wz - hw - .55, wz - hw + .05, r.floorY + 2.4],
           [wx - .45, wx + .45, wz + hw - .05, wz + hw + .55, r.floorY + 2.4]] as const;
    });
    return { id: r.id, room: {
      id: r.id,
      cx: (r.x0 + r.x1) / 2 - 2, cz: (r.z0 + r.z1) / 2 + 38,
      hw: (r.x1 - r.x0) / 2, hd: (r.z1 - r.z0) / 2,
      doorX: south ? south.x - 2 : (r.x0 + r.x1) / 2 - 2,
      frontInnerZ: r.z1 + 38, floorY: r.floorY, want: 2.8,
      minX: r.x0 - 2 + .28, maxX: r.x1 - 2 - .28,
      minZ: r.z0 + 38 + .28, maxZ: r.z1 + 38 - .28,
      keepout, visual: [],
    } };
  });
/** Room clamp owning the hero at (x,z,footY), or null in the
 *  courtyard/veranda/gallery/stairwell/outside. Floor is picked by
 *  footY so an upper hero over a ground room gets the upper clamp. */
export function haveliRoomAt(x: number, z: number,
    footY: number): InteriorRoom | null {
  const lx = x + 2, lz = z - 38;
  const hit = ROOMS.find(r => !r.id.startsWith('veranda')
    && r.id !== 'stairwell'
    && lx > r.x0 && lx < r.x1 && lz > r.z0 && lz < r.z1
    && Math.abs(footY - r.floorY) < 1.6);
  return hit ? HAVELI_ROOMS.find(h => h.id === hit.id)!.room : null;
}
/** Drive66 lane04: haveli interior floor support. The visual floor
 *  slab (testLoop haveli(): 15.3x.06x6.3 at local y .37, top .40,
 *  = HAVELI_ROOM.floorY) had no steppable collider — support fell
 *  to the plinth top .34, so hero feet sank 6cm under the floor
 *  visual everywhere in the hall (dakghar floor .14 and house
 *  floor .29 both carry matching supports). testLoop registers
 *  this as the steppable; stepUp .35 covers door-step .17 ->
 *  plinth .34 -> floor .40 in two small rises. */
// Drive126: floor support spans the compound inner rect
// (local z[-9.15,3.15], world centre z=35, hd=6.15).
export const HAVELI_FLOOR = { x: -2, z: 35, hw: 7.65, hd: 6.15,
  top: HAVELI_ROOM.floorY } as const;
/** Drive66 lane04: E step-through parity for the two landmark
 *  buildings. The six houses had E enter/exit + inside hint
 *  (houseInterior); dakghar/haveli had only walk-in + B leaf, so
 *  2/8 enterable buildings taught a different verb set and gave
 *  no inside-exit hint. Same contract as houses: atDoor is the
 *  door column only (|dx| < .72, inside both gaps' half-widths
 *  .90/.88 with jamb margin, so no E through the wall beside the
 *  gap) within 1.45m of the door centre, either side; landings
 *  ~1.05m past the wall plane, clear of the open leaves, bench,
 *  counter, veranda columns and forecourt parcels (gated in
 *  houseEnter.test.ts against the real collider sets). */
export interface LandmarkDoorState {
  id: 'dakghar' | 'haveli'; inside: boolean; atDoor: boolean;
  doorDist: number;
}
const LANDMARK_DOORS = [
  { id: 'dakghar' as const, doorX: DAKGHAR_DOOR.centreX,
    doorZ: DAKGHAR_DOOR.centreZ, inZ: 47.25, outZ: 49.35,
    inside: insideDakghar },
  { id: 'haveli' as const, doorX: HAVELI_DOOR.centreX,
    doorZ: HAVELI_DOOR.centreZ, inZ: 40.25, outZ: 42.10,
    inside: insideHaveli },
];
export function landmarkDoorState(x: number, z: number):
    LandmarkDoorState | null {
  let best: LandmarkDoorState | null = null;
  for (const d of LANDMARK_DOORS) {
    const inside = d.inside(x, z);
    const doorDist = Math.hypot(x - d.doorX, z - d.doorZ);
    const atDoor = Math.abs(x - d.doorX) < .72 && doorDist < 1.45;
    if (!inside && !atDoor) continue;
    if (!best || doorDist < best.doorDist)
      best = { id: d.id, inside, atDoor, doorDist };
  }
  return best;
}
/** E step-through target, mirror of houseStepThrough: shut leaf
 *  refuses (main.ts opens it instead), heading faces through. */
export function landmarkStepThrough(x: number, z: number,
    doorOpen = true):
    { x: number; z: number; heading: number; entering: boolean;
      id: 'dakghar' | 'haveli' } | null {
  const st = landmarkDoorState(x, z);
  if (!st || !st.atDoor || !doorOpen) return null;
  const d = LANDMARK_DOORS.find(e => e.id === st.id)!;
  const entering = !st.inside;
  return { x: d.doorX, z: entering ? d.inZ : d.outZ,
    heading: entering ? Math.PI : 0, entering, id: st.id };
}
/** Drive43 w03: best feasible lens point on a circle around the
 *  hero (radii .55-.9, 72 headings), scored by weighted distance
 *  to the reference point(s) minus a small radius bonus, so the
 *  choice is near-continuous as the reference crosses fd=.55 and
 *  prefers more clearance when both are equally near. This is the
 *  joint hero+furniture+wall solve the Drive42 verifier found
 *  missing: the old order (hero push, then furniture push-out,
 *  then bounds clamp) let the later pushes shove the lens back to
 *  fd 0.399m and pop it 0.258m/frame in corners. Searching the
 *  circle for a point that satisfies ALL constraints at once
 *  (feasible callback) slides tangentially around the furniture
 *  face instead of oscillating through it. Pure. */
function heroCirclePoint(
  hero: { x: number; z: number },
  refs: readonly { x: number; z: number; w: number }[],
  feasible: (x: number, z: number) => boolean,
  radii: readonly number[] = [.55, .62, .7, .8, .9],
): { x: number; z: number } | null {
  let best: { x: number; z: number } | null = null, bs = Infinity;
  for (const r of radii) for (let k = 0; k < 72; k++) {
    const a = k * Math.PI / 36;
    const x = hero.x + Math.cos(a) * r, z = hero.z + Math.sin(a) * r;
    if (!feasible(x, z)) continue;
    let s = -.25 * (r - .55);
    for (const ref of refs) s += ref.w * Math.hypot(x - ref.x, z - ref.z);
    if (s < bs) { bs = s; best = { x, z }; }
  }
  return best;
}
export function clampInteriorCamera(
  cam: { x: number; y: number; z: number },
  hero: { x: number; z: number },
  heading?: number,
  room: InteriorRoom = DAKGHAR_ROOM,
): { x: number; y: number; z: number; blend: number;
     lookX: number; lookY: number; lookZ: number } {
  const depth = room.frontInnerZ - hero.z;
  const inDoorCol = Math.abs(hero.x - room.doorX) < 1.5;
  // North bound matters: depth>0 alone claimed the whole map north
  // of the dakghar. Door-column blend only on an axial (enter/exit)
  // heading, so walking past the door east-west never drags the
  // lens inside; ramp depth -2.4..0.6 covers approach AND exit
  // (chase lens otherwise sits inside the room, in the lamp, while
  // the hero walks out south).
  const inRoom = Math.abs(hero.x - room.cx) < room.hw && depth > 0
    && hero.z > room.cz - room.hd;
  const axial = heading !== undefined && isFinite(heading)
    && Math.abs(Math.cos(heading)) > .5;
  let blend = (inRoom || (inDoorCol && axial && depth < .6))
    ? Math.max(0, Math.min(1, (depth + 2.4) / 3.0)) : 0;
  // Drive37 X02 P1-1: hero inside but off the door column is fully
  // claimed however shallow the depth. Depth-only blend left the
  // front-wall strip (haveli z 40.55..41.15) at blend .85-.99 away
  // from the door, where the corridor clamp below dragged the
  // target onto the hero (fd 0.00, scalp shot) and released it in
  // one 0.8-2.1m step at blend=1. Near the door the depth ramp
  // still governs entry/exit; the fade is continuous in hero x.
  if (inRoom) blend = Math.max(blend, Math.max(0, Math.min(1,
    (Math.abs(hero.x - room.doorX) - 1.2) / 1.3)));
  if (blend <= 0) return { ...cam, blend: 0,
    lookX: hero.x, lookY: 1.42, lookZ: hero.z };
  // Base direction hero->cam: behind the hero when heading is known
  // (forward = sin/cos heading), else toward the chase cam. No
  // discrete swing candidates: direction/dist are continuous in
  // hero pose, so the target can never teleport across the room.
  let dx: number, dz: number, want: number;
  if (heading !== undefined && isFinite(heading)) {
    dx = -Math.sin(heading); dz = -Math.cos(heading); want = room.want;
  } else {
    dx = cam.x - hero.x; dz = cam.z - hero.z;
    want = Math.min(room.want + .5, Math.max(1.6, Math.hypot(dx, dz)));
    const dl = Math.hypot(dx, dz);
    if (dl < 1e-6) { dx = 0; dz = 1; } else { dx /= dl; dz /= dl; }
  }
  let t = Infinity;
  if (dx > 1e-9) t = Math.min(t, (room.maxX - hero.x) / dx);
  if (dx < -1e-9) t = Math.min(t, (room.minX - hero.x) / dx);
  if (dz > 1e-9) t = Math.min(t, (room.maxZ - hero.z) / dz);
  if (dz < -1e-9) t = Math.min(t, (room.minZ - hero.z) / dz);
  // Ray-stop at tall furniture (first 4 keep-outs; jambs are for
  // the glide). Entry t is continuous in heading/position, unlike
  // the old counter push-out, which snapped tz across the run.
  for (const [x0, x1, z0, z1] of room.keepout.slice(0, 4)) {
    let t0 = -Infinity, t1 = Infinity, miss = false;
    for (const [o, d, lo, hi] of
        [[hero.x, dx, x0, x1], [hero.z, dz, z0, z1]] as const) {
      if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) miss = true; continue; }
      let a = (lo - o) / d, b = (hi - o) / d;
      if (a > b) [a, b] = [b, a];
      t0 = Math.max(t0, a); t1 = Math.min(t1, b);
    }
    if (!miss && t1 > 0 && t0 > 0) t = Math.min(t, t0 - .02);
    // Drive36 w09: hero inside the EXPANDED keep-out (counter-backed
    // at z=43.90, the expansion face) with the behind ray running
    // into the furniture (exit t1 large): t0<=0 was ignored, target
    // jumped past the counter, glide slid sideways along its face.
    // Facing the furniture instead, the behind ray exits at once
    // (t1 ~ 0) and must NOT collapse the dist.
    else if (!miss && t0 <= 0 && t1 > .45) t = Math.min(t, 0);
  }
  const dist = Math.max(.15, Math.min(want, Math.max(0, t)));
  let tx = Math.max(room.minX, Math.min(room.maxX, hero.x + dx * dist));
  let tz = Math.max(room.minZ, Math.min(room.maxZ, hero.z + dz * dist));
  // Drive36 w09 tight-ray over-shoulder: wall/furniture-backed hero
  // (behind ray 0.04-0.17m) parked the lens almost on the hero
  // centre at ty cap — top-down scalp/pagdi, near-plane clip, hero
  // fills frame. Shift laterally (toward room centre first) to a
  // 0.9m hero-lens distance; continuous in fd (shift -> 0 as
  // fd -> 0.9), rejected if it would enter a furniture visual
  // (keep-out shrunk by its .18 expansion), corners keep overhead.
  const inVisual = (nx: number, nz: number) =>
    room.visual.some(([x0, x1, z0, z1]) =>
      nx > x0 - .20 && nx < x1 + .20 && nz > z0 - .20 && nz < z1 + .20);
  const fd0 = Math.hypot(tx - hero.x, tz - hero.z);
  if (fd0 < .9) {
    // Fade near fd=.9: sqrt derivative is infinite there and the
    // target jumped .34m in one step (walk-east continuity FAIL).
    const shift = Math.sqrt(.81 - fd0 * fd0)
      * Math.max(0, Math.min(1, (.9 - fd0) / .3));
    // Integrator fix: fixed shoulder side (toward-centre sign flip
    // jumped the target when hero crossed room centre, walk-east
    // continuity FAIL). Fallback loop tries other side if blocked.
    const px = -dz, pz = dx;
    // Drive42 w11: try BOTH sides, keep the larger fd (tie: the
    // fixed + side, so no centre-crossing flip where both work
    // equally). First-accept stopped at fd .40 in the haveli
    // front band (heading SW, + side clamped by maxZ) when the
    // - side gave .89; that regressed the X02 front-band count
    // 20 -> 28 when w11 shrank maxZ off the dressing. A side
    // flip only occurs where the two fds cross, and the glide
    // speed cap means the lens itself never pops.
    let bestFd = fd0;
    const bx0 = tx, bz0 = tz; // candidates from the base point
    for (const sgn of [1, -1]) {
      const nx = Math.max(room.minX, Math.min(room.maxX, bx0 + px * shift * sgn));
      const nz = Math.max(room.minZ, Math.min(room.maxZ, bz0 + pz * shift * sgn));
      const nfd = Math.hypot(nx - hero.x, nz - hero.z);
      if (nfd <= bestFd) continue; // was +.05: toggling jumped target
      if (inVisual(nx, nz)) continue; // Drive42 w11 visual+.14, Drive43 w03 +.20 (near plane .1 + FOV corner)
      tx = nx; tz = nz; bestFd = nfd;
    }
  }
  // Drive37 X02: tangential pull toward room centre when the
  // shoulder shift still leaves fd<.9 (front/side-wall corners:
  // shoulder clamped by the second wall, fd .17-.45). Tangential
  // (perp to hero->target) so fd grows monotonically and the
  // target never crosses the hero; alpha fades to 0 at fd=.9 and
  // when centre is radial (furniture-backed, shoulder owns it).
  // Rejected if it would enter a furniture visual, as shoulder.
  const fd1 = Math.hypot(tx - hero.x, tz - hero.z);
  if (fd1 < .9) {
    const rx = fd1 > .05 ? (tx - hero.x) / fd1 : dx;
    const rz = fd1 > .05 ? (tz - hero.z) / fd1 : dz;
    const cxd = room.cx - tx, czd = room.cz - tz;
    const proj = cxd * rx + czd * rz;
    let px2 = cxd - proj * rx, pz2 = czd - proj * rz;
    const pl = Math.hypot(px2, pz2);
    if (pl > 1e-6) {
      px2 /= pl; pz2 /= pl;
      const alpha = Math.sqrt(Math.max(0, .81 - fd1 * fd1))
        * Math.max(0, Math.min(1, (.9 - fd1) / .2))
        * Math.min(1, pl);
      for (const f of [1, .5, .25]) {
        const nx = Math.max(room.minX, Math.min(room.maxX, tx + px2 * alpha * f));
        const nz = Math.max(room.minZ, Math.min(room.maxZ, tz + pz2 * alpha * f));
        if (Math.hypot(nx - hero.x, nz - hero.z) <= fd1) continue;
        if (inVisual(nx, nz)) continue; // Drive42 w11 visual+.14, Drive43 w03 +.20 (near plane .1 + FOV corner)
        tx = nx; tz = nz; break;
      }
    }
  }
  const s = blend * blend * (3 - 2 * blend);
  // While blending in/out, keep the target in the door corridor
  // (relaxing with s) so the chase->target segment crosses the
  // front plane inside the 1.8m gap, not through the liner.
  // Drive37 X02 P1-1: corridor only near the door column — fade
  // its half-width out by |hero.x-doorX| (full <=1.0m, gone
  // >=2.2m) so a hero in the front strip off-door keeps the
  // behind-hero target instead of being clamped onto the lens.
  if (blend < 1) {
    const doorFade = Math.max(0, Math.min(1,
      (2.2 - Math.abs(hero.x - room.doorX)) / 1.2));
    const hw = .55 + s * s * 4.65 + (1 - doorFade) * 10;
    tx = Math.max(room.doorX - hw, Math.min(room.doorX + hw, tx)); }
  // Drive43 w03: shoulder/tangential rejection still left the
  // TARGET at fd<.55 in corners (static grid fd<.55 in 1534 dakghar
  // / 158 haveli poses), so the glide fought its own desired point
  // every frame. At full blend, if fd<.55, re-solve on the hero
  // circle against bounds+visual+keep-out jointly; relax keep-out,
  // then visual, only if no point satisfies all three.
  if (blend >= 1 && Math.hypot(tx - hero.x, tz - hero.z) < .55) {
    const inKeep = (x: number, z: number) => room.keepout.some(
      ([x0, x1, z0, z1]) => x > x0 && x < x1 && z > z0 && z < z1);
    const inBounds = (x: number, z: number) =>
      x >= room.minX && x <= room.maxX && z >= room.minZ && z <= room.maxZ;
    const ref = [{ x: tx, z: tz, w: .7 }, { x: cam.x, z: cam.z, w: .3 }];
    const pt = heroCirclePoint(hero, ref,
        (x, z) => inBounds(x, z) && !inVisual(x, z) && !inKeep(x, z))
      ?? heroCirclePoint(hero, ref,
        (x, z) => inBounds(x, z) && !inVisual(x, z))
      ?? heroCirclePoint(hero, ref, inBounds);
    if (pt) { tx = pt.x; tz = pt.z; }
  }
  const fd = Math.hypot(tx - hero.x, tz - hero.z);
  // y capped floorY+2.06 (Dakghar 2.20, under the door lintel bottom
  // ~2.34; haveli 2.46, under lamp shade 2.77 / beams 3.25); rises
  // over the shoulder when dist is tight. Drive43 w03: rise is
  // capped by fd (1.56+fd*.55) — at fd .55 the old formula hit the
  // 2.06 cap against lookY 1.30, a top-down scalp/pagdi shot even
  // when nothing clipped; now fd .55 -> +1.86, fd>=.9 unchanged.
  const ty = room.floorY + Math.min(1.56 + fd * .55,
    Math.max(1.56, Math.min(2.06,
      1.48 + fd * .18 + Math.max(0, 1.2 - fd) * .9)));
  // Drop y faster than xz: chase y~2.75 crossing the doorway plane
  // was inside the portal lintel box on every entry.
  const syB = Math.min(1, blend * 1.6), sy = syB * syB * (3 - 2 * syB);
  const fx = heading !== undefined && isFinite(heading) ? Math.sin(heading) : 0;
  const fz = heading !== undefined && isFinite(heading) ? Math.cos(heading) : 0;
  return { x: cam.x + (tx - cam.x) * s, y: cam.y + (ty - cam.y) * sy,
           z: cam.z + (tz - cam.z) * s, blend,
           lookX: hero.x + fx * .9,
           // Drive126: upper haveli rooms look at upper chest height;
           // ground rooms keep the shipped 1.30 exactly.
           lookY: 1.30 + (room.floorY > 1 ? room.floorY : 0),
           lookZ: hero.z + fz * .9 };
}

/** Glide the actual lens toward the clamp target (main.ts keeps
 *  the state). Speed-capped so target motion never pops; routed
 *  through the door waypoint when the segment would cross the
 *  front plane outside the gap; segment-stops and slides along
 *  keep-outs instead of corner-cutting into furniture; y held
 *  under the lintel until clear south of the portal. Pure. */
export function stepInteriorLens(
  prev: { x: number; y: number; z: number },
  desired: { x: number; y: number; z: number },
  dt: number,
  room: InteriorRoom = DAKGHAR_ROOM,
  hero?: { x: number; z: number },
): { x: number; y: number; z: number } {
  let gx = desired.x, gy = desired.y, gz = desired.z;
  const plane = room.frontInnerZ + .17; // Dakghar 48.30, haveli 41.32
  if ((prev.z - plane) * (gz - plane) < 0) {
    const f = (plane - prev.z) / (gz - prev.z);
    const cx = prev.x + (gx - prev.x) * f;
    // Route via the portal whenever the lens itself is outside
    // the door column, not only when the plane crossing is:
    // from the trap corner the crossing fell inside the gap
    // while the segment still passed through the jamb/leaf
    // keep-outs, so staging disengaged and the glide oscillated
    // back into the corner every other frame.
    if (Math.abs(cx - room.doorX) > .7
        || Math.abs(prev.x - room.doorX) > .7) {
      gx = room.doorX; gy = Math.min(gy, room.floorY + 1.96);
      // Drive50 w11: entry staging SOUTH of the jamb keep-outs.
      // The plane waypoint alone routed a veranda approach
      // (walk along the chaupal, turn into the haveli door)
      // north-east across the jamb box: the segment slide ran
      // north along its side face (x=-3.40/-0.60, inside the
      // front wall) until the overlapping door-leaf keep-out's
      // south face (z=41.43) pinned it there — push-out then
      // reset every step (leaf south face + jamb side face =
      // trap corner), lens inside the wall for the whole visit
      // (676 frames in the route probe). Stage south of the
      // jambs/columns (haveli z=42.77, dakghar 49.02) until the lens is
      // in the door column, then the plane waypoint takes it
      // north through the gap. Exit (prev north) keeps the
      // plane waypoint: staging south would drag the lens
      // through the front wall from inside.
      gz = prev.z > plane && Math.abs(prev.x - room.doorX) > .7
        ? Math.max(...room.keepout.slice(4).map(k => k[3])) + .12
        : plane;
    }
  }
  const dx = gx - prev.x, dy = gy - prev.y, dz = gz - prev.z;
  const d = Math.hypot(dx, dy, dz), h = Math.min(Math.max(dt, 0), .05);
  // Speed cap 8.4m/s: the proportional term alone stepped
  // .18m/frame at 60fps when far from target (exit+turn glide),
  // a visible lurch; capped step is .14m/frame.
  const step = Math.min(d, Math.max(6 * h,
    Math.min(8.4 * h, d * Math.min(1, h * 3))));
  const p = d > 1e-9
    ? { x: prev.x + dx / d * step, y: prev.y + dy / d * step,
        z: prev.z + dz / d * step }
    : { ...prev };
  for (const [x0, x1, z0, z1, yTop] of room.keepout) {
    if (Math.min(prev.y, p.y) > yTop) continue; // over the visual
    if (prev.x > x0 && prev.x < x1 && prev.z > z0 && prev.z < z1) continue;
    let t0 = -Infinity, t1 = Infinity, miss = false;
    const sx = p.x - prev.x, sz = p.z - prev.z;
    for (const [o, dd, lo, hi] of
        [[prev.x, sx, x0, x1], [prev.z, sz, z0, z1]] as const) {
      if (Math.abs(dd) < 1e-12) { if (o < lo || o > hi) miss = true; continue; }
      let a = (lo - o) / dd, b = (hi - o) / dd;
      if (a > b) [a, b] = [b, a];
      t0 = Math.max(t0, a); t1 = Math.min(t1, b);
    }
    if (!miss && t0 > 0 && t0 < 1 && t1 > 0) {
      const ex = prev.x + sx * t0, ez = prev.z + sz * t0;
      const onX = Math.abs(ex - x0) < 1e-6 || Math.abs(ex - x1) < 1e-6;
      p.x = ex + (onX ? 0 : sx * (1 - t0));
      p.z = ez + (onX ? sz * (1 - t0) : 0);
    }
  }
  // Drive55 w03: descending over a keep-out. The segment slide
  // skips a lens already inside the XZ (it arrived over the top,
  // e.g. crossing the Dakghar counter at the 2.20 y-cap toward a
  // tight-fd target y~1.85 on the far side), pushOutKeepouts then
  // shoved it sideways to the nearest face, and the displacement
  // cap interpolation below re-entered the keep-out below yTop
  // anyway (probe: lens inside counter keep-out at y2.07<2.08 on
  // spin/perimeter routes, 1-2 frames each). Hold y just over
  // the top while the XZ is inside and prev was over it: the
  // lens rides over the furniture and descends once clear,
  // instead of sinking into it or being shoved off its face.
  for (const [x0, x1, z0, z1, yTop] of room.keepout)
    if (prev.y >= yTop && p.y < yTop + .02
        && p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1)
      p.y = yTop + .02;
  // Drive42 w11 hero keep-out, Drive43 w03 joint solve. The glide
  // straight line to a sidestepped (over-shoulder) target cuts
  // through the hero (entry fd .11, turn-around .04-.09), so the
  // lens must stay >=.55m from the hero centre (hero r .35 + near
  // .1 + .1 margin). Drive42 ran hero push THEN furniture push-out
  // THEN bounds clamp: in corners the later pushes shoved the lens
  // back inside .55 (verifier: fd 0.399m haveli, 0.401m dakghar)
  // and the uncapped hero push teleported it onto the circle in
  // one frame (0.258m/frame pop). Now iterate the three
  // constraints to a fixed point, hero LAST via a circle search
  // that only accepts points also satisfying bounds/keep-outs
  // (tangential slide around the furniture face), and cap the
  // total per-frame displacement below.
  const pushOutKeepouts = () => {
    for (const [x0, x1, z0, z1, yTop] of room.keepout) {
      if (p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1
          && p.y < yTop) {
        // Push back through the face the lens entered, not the
        // nearest face: min-penetration teleported a lens sliding
        // along a jamb face out of its south face (.20m/frame).
        const pens: [number, 'x' | 'z', number][] = [
          [p.x - x0, 'x', x0], [x1 - p.x, 'x', x1],
          [p.z - z0, 'z', z0], [z1 - p.z, 'z', z1]];
        const entered = pens.filter(([, axis, face]) =>
          axis === 'x' ? (face === x0 ? prev.x <= x0 : prev.x >= x1)
                       : (face === z0 ? prev.z <= z0 : prev.z >= z1));
        const pool = entered.length ? entered : pens;
        pool.sort((a, b) => a[0] - b[0]);
        p[pool[0][1]] = pool[0][2];
      }
    }
  };
  // Bounds only bind on axes where the lens already was inside
  // them (a lens still south in the doorway must not clamp to
  // maxZ), and never into the front-wall band outside the door
  // gap when coming from inside.
  const clampBounds = () => {
    if (prev.x >= room.minX && prev.x <= room.maxX)
      p.x = Math.max(room.minX, Math.min(room.maxX, p.x));
    if (prev.z >= room.minZ && prev.z <= room.maxZ) {
      p.z = Math.max(room.minZ, p.z);
      // Door gap is not a wall: a lens in the gap column must be
      // able to retreat south past maxZ as the hero backs out,
      // else bounds clamp pins it at maxZ and fd collapses
      // (Drive43 probe: fd .431 backing out at run speed).
      if (Math.abs(p.x - room.doorX) > .75)
        p.z = Math.min(room.maxZ, p.z);
    }
    if (prev.z <= room.frontInnerZ && p.z > room.maxZ
        && Math.abs(p.x - room.doorX) > .75) p.z = room.maxZ;
  };
  if (hero) {
    const feasible = (x: number, z: number) => {
      if (prev.x >= room.minX && prev.x <= room.maxX
          && (x < room.minX || x > room.maxX)) return false;
      if (prev.z >= room.minZ && prev.z <= room.maxZ
          && (z < room.minZ
            || (z > room.maxZ && Math.abs(x - room.doorX) > .75)))
        return false;
      if (prev.z <= room.frontInnerZ && z > room.maxZ
          && Math.abs(x - room.doorX) > .75) return false;
      if (room.keepout.some(
        ([x0, x1, z0, z1, yTop]) => p.y < yTop
          && x > x0 && x < x1 && z > z0 && z < z1))
        return false;
      return true;
    };
    for (let iter = 0; iter < 4; iter++) {
      pushOutKeepouts(); clampBounds();
      if (Math.hypot(p.x - hero.x, p.z - hero.z) >= .55) break;
      // Hero last, jointly: nearest feasible point on the .55-.9
      // circle to the desired side, biased to stay near prev so
      // the choice cannot flip across the hero frame to frame.
      const pt = heroCirclePoint(hero,
        [{ x: gx, z: gz, w: .4 }, { x: prev.x, z: prev.z, w: .6 }],
        feasible)
        // True corner: no feasible point at fd>=.55 (hero wedged
        // between furniture and wall). Maximise fd instead of
        // letting push-out order decide it.
        ?? heroCirclePoint(hero,
          [{ x: gx, z: gz, w: .4 }, { x: prev.x, z: prev.z, w: .6 }],
          feasible, [.5, .45, .4]);
      if (!pt) break;
      p.x = pt.x; p.z = pt.z;
    }
  } else { pushOutKeepouts(); }
  // y cap BEFORE the displacement cap: a chase lens already
  // inside the room at y2.89 (hero backing toward the door,
  // facing south) snapped to the 2.20 cap in one frame (.69m
  // pop) when blend started. Rate-limited by the cap below, it
  // descends over ~4 frames instead.
  const yCap = room.floorY + 2.06; // Dakghar 2.20, haveli 2.46
  if (p.z < plane + .6) p.y = Math.min(p.y, p.z < plane ? yCap : yCap + (p.z - plane));
  // Cap TOTAL displacement (glide + constraint pushes) at
  // 9m/s: .15m/frame at 60fps (glide alone is .14; X02 glide-out
  // gate), under the .20 pop threshold, still ~2x hero run speed
  // (4.6m/s) so fd recovers next frame instead of collapsing.
  // Interpolating prev->solved keeps the lens on the segment
  // toward the feasible point.
  const cap = Math.max(step, 8.9 * h);
  const mx = p.x - prev.x, my = p.y - prev.y, mz = p.z - prev.z;
  const md = Math.hypot(mx, my, mz);
  if (md > cap && md > 1e-9) {
    p.x = prev.x + mx / md * cap;
    p.y = prev.y + my / md * cap;
    p.z = prev.z + mz / md * cap;
  }
  // Drive55 w03 (cont.): the cap chord prev->solved can also cut
  // a keep-out corner — solved on the south face, prev on the
  // east face, chord through the interior below yTop (perimeter
  // probe: lens (-14.64,2.05,43.85) inside the counter keep-out
  // for a frame). Final guard: if the capped point landed inside
  // a keep-out below its top and prev was not, stop at the entry
  // face and slide along it with the remaining motion, so the
  // returned lens is never inside a keep-out below yTop and the
  // glide keeps moving around the corner instead of pinning.
  // Furniture only (first 4): jamb/column keep-outs are routing
  // margins whose corners intersect, and guarding both pinned
  // the veranda entry at their shared corner (-3.40,41.95).
  for (const [x0, x1, z0, z1, yTop] of room.keepout.slice(0, 4)) {
    if (!(p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1 && p.y < yTop))
      continue;
    if (prev.x > x0 && prev.x < x1 && prev.z > z0 && prev.z < z1
        && prev.y < yTop) continue; // already in: push-out owns it
    let t0 = -Infinity, t1 = Infinity, miss = false;
    const sx = p.x - prev.x, sz = p.z - prev.z;
    for (const [o, dd, lo, hi] of
        [[prev.x, sx, x0, x1], [prev.z, sz, z0, z1]] as const) {
      if (Math.abs(dd) < 1e-12) { if (o < lo || o > hi) miss = true; continue; }
      let a = (lo - o) / dd, b = (hi - o) / dd;
      if (a > b) [a, b] = [b, a];
      t0 = Math.max(t0, a); t1 = Math.min(t1, b);
    }
    if (miss || t1 < 0) continue;
    const t = Math.max(0, Math.min(1, t0));
    const ex = prev.x + sx * t, ez = prev.z + sz * t;
    const onX = Math.abs(ex - x0) < 1e-6 || Math.abs(ex - x1) < 1e-6;
    p.x = ex + (onX ? 0 : sx * (1 - t));
    p.z = ez + (onX ? sz * (1 - t) : 0);
  }
  return p;
}

/** Glide-out target after blend ends (exit + turn). Routing the
 *  lens straight at the chase pose lets it chase a west/east chase
 *  pose through the front wall / door-leaf keep-outs and pinch in
 *  the leaf+jamb corner (Dakghar lens stuck ~3s, then .37m jump).
 *  Route out first: staging north of the door when off-axis inside,
 *  then the door waypoint, then chase once south of the portal.
 *  Pure; main.ts keeps gliding until lens-chase <.05 (no z gate:
 *  the old frontInnerZ+.77 gate nulled the lens up to 2.8m from
 *  the chase pose on exit+turn — one-frame pop). */
export function interiorExitTarget(
  lens: { x: number; y: number; z: number },
  chase: { x: number; y: number; z: number },
  room: InteriorRoom = DAKGHAR_ROOM,
): { x: number; y: number; z: number } {
  const plane = room.frontInnerZ + .17;
  let target = chase;
  if (lens.z < plane && Math.abs(lens.x - room.doorX) > .8)
    target = { x: room.doorX, y: room.floorY + 1.96, z: plane - 1.5 };
  else if (lens.z < plane + .3)
    target = { x: room.doorX, y: room.floorY + 1.96, z: plane + .45 };
  if (target === chase) return chase;
  // Route around tall furniture between lens and staging/door
  // (Dakghar lens behind the counter pinched on its north face):
  // nearest keep-out corner, offset .3m, by lens+target distance.
  for (const [x0, x1, z0, z1] of room.keepout.slice(0, 4)) {
    let t0 = -Infinity, t1 = Infinity, miss = false;
    for (const [o, d, lo, hi] of
        [[lens.x, target.x - lens.x, x0, x1],
         [lens.z, target.z - lens.z, z0, z1]] as const) {
      if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) miss = true; continue; }
      let a = (lo - o) / d, b = (hi - o) / d;
      if (a > b) [a, b] = [b, a];
      t0 = Math.max(t0, a); t1 = Math.min(t1, b);
    }
    if (miss || t1 <= 0 || t0 >= 1) continue;
    let best: { x: number; y: number; z: number } | null = null, bd = Infinity;
    for (const [cx, cz] of [[x0 - .3, z0 - .3], [x1 + .3, z0 - .3],
                            [x0 - .3, z1 + .3], [x1 + .3, z1 + .3]] as const) {
      const px = Math.max(room.minX, Math.min(room.maxX, cx));
      const pz = Math.max(room.minZ, Math.min(room.maxZ, cz));
      // Corner must see the target past this keep-out, else the
      // lens loops back to the near corner it just came from.
      let u0 = -Infinity, u1 = Infinity, umiss = false;
      for (const [o, d, lo, hi] of
          [[px, target.x - px, x0, x1], [pz, target.z - pz, z0, z1]] as const) {
        if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) umiss = true; continue; }
        let a = (lo - o) / d, b = (hi - o) / d;
        if (a > b) [a, b] = [b, a];
        u0 = Math.max(u0, a); u1 = Math.min(u1, b);
      }
      if (!umiss && u1 > .01 && u0 < .99) continue;
      const dd = Math.hypot(px - lens.x, pz - lens.z)
        + Math.hypot(target.x - px, target.z - pz);
      if (dd < bd) { bd = dd; best = { x: px, y: room.floorY + 1.96, z: pz }; }
    }
    if (best && Math.hypot(best.x - lens.x, best.z - lens.z) > .05) return best;
  }
  return target;
}
