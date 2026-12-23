// Shared world geometry constants + analytic ground height. Single source
// for testLoop geometry, trees placement, main grounding/suspension —
// kills the mirrored-constants problem heightAt had inside main.ts.
//
// Gate0 fix 2026-12-19: LOOP enlarged 70x48 -> 95x65. Tight-end radius
// 32.9 m -> 44.5 m, lap 374 m -> ~505 m, so village speeds (40-60 km/h)
// follow curves at partial lock and top speed still holds the ends.
//
// Drive10 world pass: FIELD_RECTS + surfaceAt() live here so testLoop
// visuals, trees placement and (next) main tyre grip/rolling resistance
// all classify the same ground. heightAt gains off-road micro-relief —
// farm furrows phase-locked to the field texture rows / ridge strips in
// testLoop, grass undulation, shoulder ruts, bund bumps, and tapered
// road->shoulder->grass steps — so each tyre keeps working off the tar
// instead of gliding over a billiard table. Amplitudes stay <= ~2.6 cm:
// enough for suspension patter, small enough that tyres never visibly
// float above or sink through the flat ground/field planes.
import { BUILDINGS, FOOTPRINTS, visualOBB } from './buildings.ts'; // B35: .ts ext REQUIRED, trace imports height.ts in node (do not revert)

export const LOOP = { a: 95, b: 65, roadHalf: 4.0 };

/** Drive32 v08 map rings (master plan 800x800, staged): core =
 *  pre-v08 playable rect, ring450 = 450x450 m playable (THIS patch),
 *  ring800 = 800x800 m (specced in v08 PLAN.md, not yet active:
 *  needs fog/compaction retune + mandi/kiln/railway districts).
 *  WORLD_BOUNDS is the ONE clamp every consumer reads (player, save
 *  restore, parked-vehicle restore) — was three hardcoded 190/150
 *  literals in main.ts. Square rings: the canal (z~0) and the
 *  N/S/E/W field belts all reach the same edge distance. */
export const MAP_RINGS = {
  core: { halfX: 190, halfZ: 150 },
  ring450: { halfX: 225, halfZ: 225 },
  ring800: { halfX: 400, halfZ: 400 },
} as const;
export const WORLD_BOUNDS = MAP_RINGS.ring450;
export function clampWorld(x: number, z: number): [number, number] {
  return [Math.max(-WORLD_BOUNDS.halfX, Math.min(WORLD_BOUNDS.halfX, x)),
          Math.max(-WORLD_BOUNDS.halfZ, Math.min(WORLD_BOUNDS.halfZ, z))];
}

/** Speed breakers on the loop (ellipse parameter t, x=a sin t, z=b cos t).
 *  Geometry in testLoop, height here — same list, per-wheel suspension
 *  excitation on the road itself. */
export const BREAKERS = [0.62, 2.15, 3.75, 5.3];
export const BREAKER_H = .085;

/** Crop fields (centre x/z, width, depth, yaw). Single source: testLoop
 *  paints them, trees keep out of the interiors, surfaceAt/heightAt
 *  classify and furrow them. Local frame matches testLoop's field mesh
 *  (rotation.x=-PI/2, rotation.z=r): world dx = lx cos r - ly sin r,
 *  dz = -(lx sin r + ly cos r); crop rows run along ly, spaced in lx. */
/** B37 (L6 B3) crop states. ONE table (CROP_STATES, below SURFACES)
 *  drives furrow height (physics + ridge-strip geometry), the surface
 *  numbers surfaceAt returns inside the bund, and field tint/plants in
 *  testLoop. Furrow crest-to-trough 12-18 cm per L6, except flooded:
 *  standing water levels the rows (2 cm residual) — the physical read,
 *  and why flooded borrows mud-class grip. Season hook: setFieldState
 *  flips a field; furrow/surface apply immediately, tint/plants on the
 *  next world build. No calendar system. */
export type CropState = 'ploughed' | 'sown' | 'stubble' | 'flooded' | 'sarson';
export interface FieldRect { x: number; z: number; w: number; d: number; r: number;
  state: CropState }
export const FIELD_RECTS: FieldRect[] = [
  { x: -38, z: -22, w: 44, d: 26, r: .12, state: 'sarson' }, { x: 34, z: -26, w: 40, d: 24, r: -.08, state: 'stubble' },
  { x: -36, z: 24, w: 42, d: 22, r: -.05, state: 'flooded' }, { x: 38, z: 22, w: 38, d: 22, r: .1, state: 'sarson' },
  { x: 0, z: -90, w: 90, d: 34, r: 0, state: 'sarson' }, { x: -124, z: 8, w: 46, d: 70, r: .06, state: 'sown' },
  { x: 126, z: -6, w: 48, d: 74, r: -.04, state: 'ploughed' },   { x: 6, z: 94, w: 96, d: 36, r: .03, state: 'sarson' },
  // Drive32 v08 ring450 belt (indices 8-15): N/S/E/W fields filling
  // 130-215 m so the 225 m bounds never face empty grass. Sarson
  // only at w>=80 (testLoop edge-only plants); sown/ploughed/flooded
  // carry zero plant instances — ring cost is bund/furrow tris only,
  // frustum-culled per field. Corners stay open for tracks/hamlets.
  { x: -95, z: -155, w: 84, d: 44, r: .05, state: 'sarson' },
  { x: 95, z: -158, w: 88, d: 46, r: -.04, state: 'ploughed' },
  { x: -100, z: 158, w: 86, d: 44, r: -.03, state: 'sown' },
  { x: 102, z: 155, w: 84, d: 42, r: .06, state: 'sarson' },
  { x: -185, z: -95, w: 52, d: 72, r: .04, state: 'ploughed' },
  { x: -188, z: 95, w: 50, d: 70, r: -.05, state: 'flooded' },
  { x: 188, z: -98, w: 52, d: 74, r: -.03, state: 'sown' },
  { x: 186, z: 98, w: 54, d: 70, r: .05, state: 'ploughed' },
];
export function setFieldState(i: number, state: CropState): void {
  if (FIELD_RECTS[i]) FIELD_RECTS[i].state = state;
}
/** Bund cross-section [offset from perimeter m (+ inside), height m]:
 *  THE profile. testLoop bund-strip vertices and heightAt both consume
 *  it, so the crest a tyre climbs is the crest that is drawn (was:
 *  visual .12 m x noise wobble vs physics .12 m gaussian, unmatched).
 *  Crest .34 m: crossing thumps, one wheel up pulls steering via
 *  per-tyre sampling, narrow enough to fall off a bund path. */
export const BUND_PROFILE: [number, number][] = [
  [-.85, .015], [-.34, .16], [0, .34], [.34, .16], [.85, .015],
];
/** Furrow trough = field plane height above the field terrace. */
export const FIELD_TROUGH_Y = .015;

/** ---- B35 (L6 B1): canonical surface model, ONE classifier ----
 * Whole-plan \u00a711 kinds. L6 lists 12 named kinds (pucca..johad) under an
 * "11-surface" heading; all 12 are implemented, plus grass (default
 * ground) and water (canal centre) = 14 kinds. Grip is the plan table;
 * roll/bump anchor to the deleted main.ts SURF values where a kind
 * inherits an old surface (pucca=tarmac 0/.12, kachcha=dirt .35/.45,
 * crop=field 1/1, grass .7/.7, water 1.4/.55) so Gate0 tuning does not
 * silently move; new kinds interpolate by feel (kharanja judder = high
 * bump, patri silt, bund balance, sand/mud/johad heavy roll).
 * dust = roost strength 0..1; sound = audio.ts footstep voice key
 * (wet kinds borrow the lowpass 'field' voice until L4 splash lands).
 * sand/rocky/johad have no geography yet (B4/B5): table + track-kind
 * plumbing exist so their geometry classifies correctly on arrival. */
export type SurfaceKind = 'pucca' | 'kharanja' | 'kachcha' | 'patri' | 'bund'
  | 'crop' | 'ploughed' | 'sand' | 'mud' | 'rocky' | 'ford' | 'johad'
  | 'grass' | 'water';
export interface SurfaceInfo { kind: SurfaceKind; grip: number; roll: number;
  bump: number; dust: number; sound: string }
export const SURFACES: Record<SurfaceKind, SurfaceInfo> = {
  pucca:    { kind: 'pucca',    grip: 1,    roll: 0,    bump: .12,  dust: 0,   sound: 'tarmac' },
  kharanja: { kind: 'kharanja', grip: .92,  roll: .18,  bump: .55,  dust: .25, sound: 'dirt' },
  kachcha:  { kind: 'kachcha',  grip: .82,  roll: .35,  bump: .45,  dust: 1,   sound: 'dirt' },
  patri:    { kind: 'patri',    grip: .74,  roll: .55,  bump: .5,   dust: .7,  sound: 'dirt' },
  bund:     { kind: 'bund',     grip: .78,  roll: .5,   bump: .65,  dust: .8,  sound: 'dirt' },
  crop:     { kind: 'crop',     grip: .60,  roll: 1,    bump: 1,    dust: .55, sound: 'field' },
  ploughed: { kind: 'ploughed', grip: .58,  roll: 1.1,  bump: 1.15, dust: .8,  sound: 'field' },
  sand:     { kind: 'sand',     grip: .50,  roll: 1.2,  bump: .6,   dust: .9,  sound: 'dirt' },
  mud:      { kind: 'mud',      grip: .45,  roll: 1.25, bump: .7,   dust: .1,  sound: 'field' },
  rocky:    { kind: 'rocky',    grip: .85,  roll: .45,  bump: .9,   dust: .3,  sound: 'dirt' },
  ford:     { kind: 'ford',     grip: .615, roll: .9,   bump: .4,   dust: 0,   sound: 'field' },
  johad:    { kind: 'johad',    grip: .40,  roll: 1.35, bump: .65,  dust: 0,   sound: 'field' },
  grass:    { kind: 'grass',    grip: .72,  roll: .7,   bump: .7,   dust: .35, sound: 'grass' },
  water:    { kind: 'water',    grip: .45,  roll: 1.4,  bump: .55,  dust: 0,   sound: 'field' },
};

/** B37 crop-state specs. `kind` stays a B35 canonical kind (audio/dust
 *  voices unchanged); grip/roll/bump are per-state overrides surfaceAt
 *  merges over the kind, so sown/stubble/sarson drive differently
 *  without inventing new surface kinds. Grip anchors: crop .60,
 *  ploughed .58, mud .45 (whole-plan table); stubble firmer, sown
 *  loose seedbed. tint = [base, row] field texture colours. */
export interface CropSpec { kind: SurfaceKind; furrowH: number;
  grip: number; roll: number; bump: number; tint: [string, string];
  /** Drive32 w14: peak farm swell (m, >=0) — long-wave up/down inside
   *  the bund, fieldSwell(). Flooded ~0: standing water is level. */
  swell: number }
export const CROP_STATES: Record<CropState, CropSpec> = {
  ploughed: { kind: 'ploughed', furrowH: .17, swell: .38, grip: .58, roll: 1.15, bump: 1.0,
    tint: ['#77573a', '#5f452c'] },
  sown:     { kind: 'crop', furrowH: .13, swell: .34, grip: .59, roll: 1.05, bump: .85,
    tint: ['#6d5a3c', '#4f6b34'] },
  stubble:  { kind: 'crop', furrowH: .12, swell: .28, grip: .63, roll: .85, bump: .8,
    tint: ['#b39a55', '#8f7a40'] },
  flooded:  { kind: 'mud', furrowH: .02, swell: .03, grip: .45, roll: 1.35, bump: .35,
    tint: ['#4a6b5e', '#3c5a52'] },
  sarson:   { kind: 'crop', furrowH: .14, swell: .32, grip: .60, roll: 1.0, bump: .9,
    tint: ['#7d8f3a', '#5d6e2c'] },
};

/** Dirt-track network (Drive25 W23): single source for testLoop ribbons,
 *  surfaceAt/heightAt, tree/prop keep-out. B35: each track carries its
 *  surface kind (B4 network adds patri/bund/mud/sand/rocky/kharanja
 *  segments as data, no classifier change). */
export interface Track { pts: [number, number][]; half: number; kind: SurfaceKind;
  name?: string }
/** Canal centreline z at station x (canalOff below derives from it). */
export const canalCentreZ = (x: number) => 3 * Math.sin(Math.PI * x / LOOP.a);
/** Canal crest patri polyline at signed offset +-4.4 m: CANAL_PROFILE
 *  crest is +.46 @4.0 / .22 @4.9 and the surfaceAt patri band is
 *  3.35..5.6, so 4.4 rides the crest shoulder. (Minimap used to draw
 *  +-3.4: inner slope, height .16 vs crest .35 at x=20, and no ribbon
 *  existed at all — patri was an invisible surface.) Segments stop
 *  short of ford (-40), culvert (2) and bridges (+-95): those decks
 *  classify pucca/kharanja/ford above track kind anyway, and the gap
 *  keeps dirt ribbon off the decks. Drive32 w13b: segments now run
 *  to the deck edges (ford slab |x+40|<=2.6, culvert |x-2|<=2)
 *  instead of stopping 8 m short -- the 16 m gaps left
 *  patri-canal-n-m an isolated graph component and unpainted crest
 *  at both crossings. South-mid crest has no canalPatri segment:
 *  patri-ford-central-s already runs that ground (z -7.6..-8.2 vs
 *  crest -7.0..-5.0); the duplicate ribbon z-fought it for ~3.5 m.
 *  Bridge ends stay x=+-88 (roadDist 6.7 = tar shoulder junction). */
const canalPatri = (x0: number, x1: number, off: number): [number, number][] => {
  const pts: [number, number][] = [];
  for (let x = x0; x < x1; x += 8) pts.push([x, canalCentreZ(x) + off]);
  pts.push([x1, canalCentreZ(x1) + off]);
  return pts;
};
/** Drive32 w13 phirni/patri network (was 4 kachcha stubs, 186 m, no
 *  patri/kharanja/sand geography). Phirni = village ring lane inside
 *  the pucca loop, threaded through the real gaps: kharanja behind
 *  dakghar/haveli and north of the flooded field, kachcha west/east/
 *  south arcs, narrowing to patri where rotated house OBB corners
 *  squeeze it (dakghar gap, SE/SW house corners — a 4.2 m lane there
 *  would run through the houses; measured, see w13 REPORT). Canal
 *  crossings stay only at ford/culvert/bridges: east/west arcs end on
 *  the canal patri, they do not cross the water. Every centreline
 *  sampled in w13 validate.mjs: no water/mud, building-OBB clearance
 *  > half-width, no field-interior running. */
export const TRACKS: Track[] = [
  { name: 'dakghar-spur', pts: [[-18, 64.5], [-18, 49.5]], half: 2.0, kind: 'kachcha' },
  { name: 'central', pts: [[2, 64], [2, 10], [2, -38], [10, -46], [10, -60], [6, -64.5]], half: 1.8, kind: 'kachcha' },
  { name: 'west-spur', pts: [[-98, 10], [-118, 10]], half: 1.9, kind: 'kachcha' },
  { name: 'ford-spur', pts: [[-40, 10], [-40, -8]], half: 1.8, kind: 'kachcha' },
  // Phirni ring (west -> north kharanja -> houses -> east -> south).
  { name: 'phirni-west', half: 2.1, kind: 'kachcha',
    pts: [[-64, 1.8], [-68, 14], [-66, 27], [-58, 35], [-48, 37.5]] },
  { name: 'phirni-north', half: 1.6, kind: 'kharanja',
    pts: [[-48, 37.5], [-36, 37.2], [-24.5, 36.8], [-14, 35.4], [-11, 32.8], [-5, 32.4], [2, 32.6]] },
  { name: 'patri-dakghar-gap', half: 0.9, kind: 'patri',
    pts: [[-24.5, 36.8], [-24.2, 44], [-24.2, 52], [-20, 56.5]] },
  { name: 'phirni-houses', half: 1.6, kind: 'kharanja',
    pts: [[-20, 56.5], [-12, 57.6], [-4, 57.8], [8, 57.6], [18, 56.8], [26, 54.5]] },
  { name: 'patri-houses-east', half: 0.9, kind: 'patri',
    pts: [[26, 54.5], [28, 48], [28.5, 42], [30.5, 38]] },
  // w13b: sand starts AT the patri junction (was: 4 m kachcha stub +
  // sand polyline coincident over it and over patri-houses-east --
  // two ribbons at one height, z-fighting the whole overlap).
  { name: 'johad-sand', half: 1.3, kind: 'sand',
    pts: [[30.5, 38], [34, 36.8], [42, 36], [52, 36.8]] },
  // w13b: east/southwest arcs end ON the crest patri line (were
  // 1.2-1.9 m short: ribbon gap at the junction they claim to make).
  { name: 'phirni-east-north-2', half: 2, kind: 'kachcha',
    pts: [[52, 36.8], [62, 32], [69, 20], [70.5, 6.6]] },
  { name: 'phirni-east-south', half: 2.1, kind: 'kachcha',
    pts: [[70, -2.2], [72, -16], [74, -28], [71, -38]] },
  { name: 'patri-se-squeeze', half: 1, kind: 'patri',
    pts: [[71, -38], [60, -46], [48, -45.5]] },
  { name: 'phirni-south', half: 2.1, kind: 'kachcha',
    pts: [[48, -45.5], [30, -46.5], [11, -45.8], [-8, -46], [-26, -46.5], [-42, -45.5], [-50, -47]] },
  { name: 'patri-sw-squeeze', half: 1, kind: 'patri',
    pts: [[-50, -47], [-62, -45], [-69, -35]] },
  { name: 'phirni-southwest', half: 2.1, kind: 'kachcha',
    pts: [[-69, -35], [-70, -20], [-67, -6.8]] },
  // Canal crest patri, both banks, deck-edge gaps only (w13b above).
  { name: 'patri-canal-n-w', half: 1.0, kind: 'patri', pts: canalPatri(-88, -43, 4.4) },
  { name: 'patri-canal-n-m', half: 1.0, kind: 'patri', pts: canalPatri(-37, 0, 4.4) },
  { name: 'patri-canal-n-e', half: 1.0, kind: 'patri', pts: canalPatri(4, 88, 4.4) },
  { name: 'patri-canal-s-w', half: 1.0, kind: 'patri', pts: canalPatri(-88, -43, -4.4) },
  { name: 'patri-canal-s-e', half: 1.0, kind: 'patri', pts: canalPatri(4, 88, -4.4) },
  // Field-edge patri: ford <-> central on both banks; ghat spur.
  { name: 'patri-ford-central-n', half: 1.1, kind: 'patri',
    pts: [[-40, 8], [-28, 8.6], [-14, 9.2], [2, 9.6]] },
  { name: 'patri-ford-central-s', half: 1.1, kind: 'patri',
    pts: [[-40, -8], [-28, -7.6], [-14, -7.8], [2, -8.2]] },
  { name: 'patri-johad-ghat', half: 1, kind: 'patri',
    pts: [[2, 32.6], [7, 33.2], [10.5, 36], [11.3, 39.5]] },
  { name: 'ring-south-kachcha', pts: [[10, -64], [38, -112], [66, -148]], half: 1.8, kind: 'kachcha' },
  { name: 'ring-north-kachcha', pts: [[-18, 66], [-42, 118], [-72, 148]], half: 1.8, kind: 'kachcha' },
  { name: 'ring-west-patri', pts: [[-118, 10], [-162, 12], [-208, 14]], half: 1.9, kind: 'patri' },
  { name: 'ring-east-sand', pts: [[104, 14], [158, 18], [206, 22]], half: 1.9, kind: 'sand' },
  { name: 'ring-nw-mud', pts: [[-150, 58], [-178, 84], [-196, 118]], half: 1.7, kind: 'mud' },
  { name: 'ring-south-bund', pts: [[52, -132], [52, -178], [20, -208]], half: 1.6, kind: 'bund' },
];
export const FORD_X = -40;
export const CULVERT_X = 2;
export const CANAL_X = 232; // v08 ring450

/** Track query: one result shared by surface/height/keep-out/minimap.
 *  d = distance to centreline, lat = signed lateral (+ left of travel
 *  direction), along = arc length from track start at projection.
 *  Exact when d <= TRACK_QUERY_R; beyond that d = 1e9 (every consumer
 *  thresholds at <=2.9 m; lat/along/kind are then meaningless). */
export interface TrackHit { d: number; half: number; kind: SurfaceKind;
  lat: number; along: number }
const TRACK_QUERY_R = 8, GRID_CELL = 16;
interface Seg { ax: number; az: number; vx: number; vz: number; len2: number;
  half: number; kind: SurfaceKind; along0: number }
const SEGS: Seg[] = [];
const segGrid = new Map<number, number[]>();
const fieldGrid = new Map<number, number[]>();
// Drive29 w05: numeric cell keys — string concat+hash ran on every
// track/field query (4 tyres + groundBumpy + dust per frame).
const cellKey = (x: number, z: number) =>
  Math.floor(x / GRID_CELL) * 4096 + Math.floor(z / GRID_CELL);
function gridInsert(grid: Map<number, number[]>, idx: number,
    minX: number, minZ: number, maxX: number, maxZ: number) {
  for (let cx = Math.floor(minX / GRID_CELL); cx <= Math.floor(maxX / GRID_CELL); cx++)
    for (let cz = Math.floor(minZ / GRID_CELL); cz <= Math.floor(maxZ / GRID_CELL); cz++) {
      const k = cx * 4096 + cz, a = grid.get(k);
      if (a) a.push(idx); else grid.set(k, [idx]);
    }
}
for (const t of TRACKS) {
  let along0 = 0;
  for (let i = 0; i < t.pts.length - 1; i++) {
    const [ax, az] = t.pts[i], [bx, bz] = t.pts[i + 1];
    const vx = bx - ax, vz = bz - az, len = Math.hypot(vx, vz);
    gridInsert(segGrid, SEGS.length,
      Math.min(ax, bx) - TRACK_QUERY_R, Math.min(az, bz) - TRACK_QUERY_R,
      Math.max(ax, bx) + TRACK_QUERY_R, Math.max(az, bz) + TRACK_QUERY_R);
    SEGS.push({ ax, az, vx, vz, len2: vx * vx + vz * vz,
      half: t.half, kind: t.kind, along0 });
    along0 += len;
  }
}
FIELD_RECTS.forEach((f, i) => { // bbox of rotated rect + bund margin
  const ex = Math.abs(f.w / 2 * Math.cos(f.r)) + Math.abs(f.d / 2 * Math.sin(f.r)) + 2.6;
  const ez = Math.abs(f.w / 2 * Math.sin(f.r)) + Math.abs(f.d / 2 * Math.cos(f.r)) + 2.6; // v08: >= heightAt 1.6 m bund margin
  gridInsert(fieldGrid, i, f.x - ex, f.z - ez, f.x + ex, f.z + ez);
});
export function trackQuery(x: number, z: number): TrackHit {
  let best: TrackHit = { d: 1e9, half: 0, kind: 'kachcha', lat: 0, along: 0 };
  const cand = segGrid.get(cellKey(x, z));
  if (!cand) return best;
  for (const si of cand) {
    const g = SEGS[si];
    const u = Math.max(0, Math.min(1, ((x - g.ax) * g.vx + (z - g.az) * g.vz) / g.len2));
    const px = x - g.ax - u * g.vx, pz = z - g.az - u * g.vz;
    const d = Math.hypot(px, pz);
    if (d < best.d) {
      const len = Math.sqrt(g.len2);
      best = { d, half: g.half, kind: g.kind,
        lat: (px * g.vz - pz * g.vx) / len, along: g.along0 + u * len };
    }
  }
  return best.d <= TRACK_QUERY_R ? best
    : { d: 1e9, half: 0, kind: 'kachcha', lat: 0, along: 0 };
}
export function trackDist(x: number, z: number): { d: number; half: number } {
  const q = trackQuery(x, z);
  return { d: q.d, half: q.half };
}

/** Field-local coordinates + distance to the field perimeter
 *  (positive inside, negative outside; approx. near corners). */
function fieldLocal(f: FieldRect, x: number, z: number) {
  const dx = x - f.x, dz = z - f.z, cos = Math.cos(f.r), sin = Math.sin(f.r);
  const lx = dx * cos - dz * sin, ly = -dx * sin - dz * cos;
  const qx = Math.abs(lx) - f.w / 2, qy = Math.abs(ly) - f.d / 2;
  const edge = (qx > 0 || qy > 0)
    ? -Math.hypot(Math.max(qx, 0), Math.max(qy, 0))
    : Math.min(-qx, -qy);
  return { lx, ly, edge };
}

/** Canal centreline offset (signed, metres) \u2014 shared by height/surface. */
export function canalOff(x: number, z: number): number {
  const slope = 3 * Math.PI / LOOP.a * Math.cos(Math.PI * x / LOOP.a);
  return (z - canalCentreZ(x)) * Math.hypot(1, slope);
}
const onBridge = (x: number, z: number) =>
  Math.abs(Math.abs(x) - LOOP.a) <= LOOP.roadHalf && Math.abs(z) <= 6.55;
const onCulvert = (x: number, z: number) =>
  Math.abs(x - CULVERT_X) <= 2.0 && Math.abs(z - .2) <= 6.5;

/**
 * THE surface classifier (B35). Every tyre/boot/scatter/dust/audio
 * consumer reads this; a second surface lookup anywhere is a build
 * fail (v2 law, grep-gated in trace). Priority, physical topmost
 * layer first: bridge deck > culvert deck > ford causeway > pucca
 * road > track kind > canal water/mud/patri > road shoulder
 * (kachcha) > bund ring > field state > building apron (kharanja)
 * > grass. Ford grip scales with depth: .68 at the water edge to
 * .55 at centreline (plan .55\u2013.68), never water. Returns the shared
 * SURFACES entry (do not mutate); ford returns a fresh object.
 */
/** Drive29 w05: crop-state surfaces precomputed once (surfaceAt used
 *  to spread-allocate on every in-field query). Shared, do not mutate. */
const CROP_SURFACES: Record<CropState, SurfaceInfo> = Object.fromEntries(
  (Object.keys(CROP_STATES) as CropState[]).map(k => {
    const spec = CROP_STATES[k];
    return [k, { ...SURFACES[spec.kind], grip: spec.grip,
      roll: spec.roll, bump: spec.bump }];
  })) as Record<CropState, SurfaceInfo>;
/** Building apron radii precomputed for the squared-distance test. */
const APRON_R2 = BUILDINGS.map(b => (Math.max(b.hw, b.hd) + 2.2) ** 2);

/** Signed distance to the nearest building visual OBB (Drive42 w12:
 *  house-a-ne (15,50) SE wall corner ~(20.8,45.6) sits over the
 *  johad basin — johadE 0.81, carved terrain -0.89 m, surface
 *  'water' under the wall, house authored at y=0 so the corner
 *  floated over the pond). The building pad wins over the johad
 *  carve: inside the OBB the basin is filled to grade, feathering
 *  back to full carve 2.5 m out (bank/shore retreats from the
 *  wall). Only evaluated near the johad (je<=1.3), 8 OBBs. */
export function buildingObbDist(x: number, z: number): number {
  let best = Infinity;
  for (const b of FOOTPRINTS) {
    const v = visualOBB(b), dx = x - b.x, dz = z - b.z;
    const c = Math.cos(b.rotY), s = Math.sin(b.rotY);
    const lx = dx * c - dz * s - v.cx, lz = dx * s + dz * c - v.cz;
    const ox = Math.abs(lx) - v.hw, oz = Math.abs(lz) - v.hd;
    const d = (ox > 0 || oz > 0) ? Math.hypot(Math.max(ox, 0), Math.max(oz, 0))
                                 : -Math.min(-ox, -oz);
    if (d < best) best = d;
  }
  return best;
}

export function surfaceAt(x: number, z: number): SurfaceInfo {
  if (!isFinite(x) || !isFinite(z)) return SURFACES.grass;
  if (onBridge(x, z)) return SURFACES.pucca;
  if (onCulvert(x, z)) return SURFACES.kharanja;
  const signedOff = Math.abs(x) <= CANAL_X ? canalOff(x, z) : 1e9;
  const off = Math.abs(signedOff);
  // Drive29 w05 ford grip: slab classified to |dx|<=2.6 (was 2.0) —
  // fordWeight geometry is still >=.68 gravel there, but a tyre 2.2 m
  // off centreline read water .45 while riding the raised shoulder.
  // Grip feathers to water .45 by that same fordWeight, and the dry
  // approach ramps .68->.82 (kachcha) over off 3.5-4.4 instead of
  // stepping at the slab end. Centre/edge anchors unchanged:
  // .55 at centreline, .68 at the water edge (off 2.15).
  if (Math.abs(x - FORD_X) <= 2.6 && off <= 4.4) { // B39 causeway slab
    const t = Math.max(0, Math.min(1, (off - 3.5) / .9));
    const base = .55 + .13 * Math.min(1, off / 2.15)
      + .14 * t * t * (3 - 2 * t);
    const lat = Math.min(1, fordWeight(x) * 1.15);
    return { ...SURFACES.ford, grip: .45 + (base - .45) * lat };
  }
  const je = johadE(x, z); // B39 johad basin (clay ring kind = 'johad')
  // Drive29 w05: analytic depth, no waterDepthAt->heightAt recursion
  // (was the worst surfaceAt path, ~6 us). Exact in-branch: inside
  // je<=1.08 / |off|<=2.81 the heightAt carve feather is 0 and the
  // deck max() cannot apply (bridge/culvert returned above), so
  // heightAt == johadHeight / canalHeight there.
  // Drive42 w12: building pad beats basin (house-a-ne corner) —
  // within 1 m of a wall the apron/track classification below wins.
  if (je <= 1.08 && buildingObbDist(x, z) > 1.0)
    return WATER_Y.johad - johadHeight(x, z) > WATER_DATUM.kindDepth.johad ? SURFACES.water : SURFACES.johad;
  const dRoad = roadDist(x, z);
  if (dRoad <= LOOP.roadHalf) return SURFACES.pucca;
  const tq = trackQuery(x, z);
  if (tq.d <= tq.half) return SURFACES[tq.kind];
  if (off <= CANAL_WATER_HALF_W && WATER_Y.canal - canalHeight(x, signedOff) > WATER_DATUM.kindDepth.canal)
    return SURFACES.water; // datum waterline (w05 analytic, w07 datum)
  if (off <= 3.35) return SURFACES.mud;  // B39 wet inner-bank band
  if (off <= 5.6) return SURFACES.patri; // bank crest / silt path
  if (dRoad <= 6.6) return SURFACES.kachcha; // worn shoulder ribbon
  let bund = false, field: CropState | null = null, gapK = -1;
  const cand = fieldGrid.get(cellKey(x, z));
  if (cand) for (const fi of cand) {
    const f = FIELD_RECTS[fi], { edge } = fieldLocal(f, x, z);
    if (edge > .85) field = f.state;
    // Bund ring = drawn BUND_PROFILE strip; at an authored track gap
    // (bundGapK ~0) the track kind above already claimed the point.
    // Drive29 w05: bundGapK (a track query) evaluated once, lazily.
    else if (edge >= -.85) {
      if (gapK < 0) gapK = bundGapK(x, z);
      if (gapK > .5) bund = true;
    }
  }
  if (bund) return SURFACES.bund;
  if (field) return CROP_SURFACES[field];
  for (let i = 0; i < BUILDINGS.length; i++) {
    const dx = x - BUILDINGS[i].x, dz = z - BUILDINGS[i].z;
    if (dx * dx + dz * dz < APRON_R2[i])
      return SURFACES.kharanja; // brick apron
  }
  return SURFACES.grass;
}

/** World-scale field tiling ~10.5m tiles: row spacing .52-.63m on EVERY
 *  field (was repeat=4: 1.23/1.31m rows on far fields). Paint, ridges,
 *  furrow height and sarson planting derive from this. */
export function fieldRepeat(f: FieldRect): [number, number] {
  return [Math.max(1, Math.round(f.w / 10.5)), Math.max(1, Math.round(f.d / 10.5))];
}
export function fieldRowSpacing(f: FieldRect): number {
  return f.w / (fieldRepeat(f)[0] * 256 / 14);
}
export function fieldRidgeOffsets(f: FieldRect): number[] {
  const [rx] = fieldRepeat(f), out: number[] = [];
  for (let tile = 0; tile < rx; tile++)
    // Drive32 w14: 8+14k<256 (k<=17). Was k*14<256: k=18 landed at
    // px=4 of the NEXT tile, a double ridge 15-18 cm from its px=8
    // neighbour at every tile seam (strips overlapped, plants doubled).
    for (let k = 0; 8 + k * 14 < 256; k++) {
      const lx = f.w * ((8 + 14 * k) / (256 * rx) + tile / rx - .5);
      if (Math.abs(lx) < f.w / 2 - .3) out.push(lx);
    }
  return out.sort((a, b) => a - b);
}

/** Ridge-strip half width (m): strip geometry and furrow physics use
 *  the same value, so the drawn ridge flank is the felt flank. */
export function furrowHalfStrip(f: FieldRect): number {
  return Math.min(.22, fieldRowSpacing(f) * .32);
}
/** Furrow cross-section 0 (trough) to 1 (crest) vs distance to the
 *  nearest ridge line. Piecewise-linear through the exact 5 columns
 *  testLoop draws ([-1,-.5,0,.5,1] x halfStrip, heights [0,.55,1,.55,0])
 *  — visual=physics by construction, not two curves tuned alike. */
export function furrowProfile(distToRidge: number, halfStrip: number): number {
  const u = Math.abs(distToRidge) / halfStrip;
  if (u >= 1) return 0;
  return u <= .5 ? 1 - .9 * u : .55 - 1.1 * (u - .5);
}
/** Distance (m) from field-local lx to the nearest ridge line; phase
 *  is the painted-row phase (canvas x = 8 + 14k) PER TILE.
 *  Drive32 w14 fix: the old formula ran the 14 px phase continuously
 *  across tiles, but 256 mod 14 = 4, so the painted/drawn phase resets
 *  4 px earlier each tile while physics did not — crest error grew
 *  tile by tile to a full furrow height (measured mean sink 7-8.5 cm,
 *  worst = furrowH, on every field: tyres sank through drawn crests
 *  and floated in troughs over ~3/4 of each field). Exact now:
 *  nearest drawn ridge px in {8+14k, k=0..17} plus wrap neighbours
 *  (-10 = 246-256, 264 = 8+256) for the 18 px seam gap. */
export function ridgeDist(f: FieldRect, lx: number): number {
  const rx = fieldRepeat(f)[0];
  const u = (lx / f.w + .5) * rx;
  const px = (u - Math.floor(u)) * 256;
  let dPx = Math.min(Math.abs(px + 10), Math.abs(px - 264));
  for (let k = 0; k <= 17; k++) dPx = Math.min(dPx, Math.abs(px - (8 + 14 * k)));
  return dPx * (f.w / rx / 256);
}
/** Drive32 w14 farm swell: gentle long-wave up/down inside the bund
 *  (farms were dead-level terraces — only the 12-17 cm furrows moved
 *  a tyre). Two sines in field-local frame (44 m / 54 m wavelength,
 *  per-field phase from centre), remapped to [0, CROP_STATES.swell]
 *  and enveloped to 0 at the perimeter over 12 m, so bund crossing,
 *  road/track joins and the alpha feather are unchanged and the
 *  trough plane never drops below the ground sheet (no poke-through,
 *  no skirt needed). Max grade ~5% at the margin ramp, ~2% interior,
 *  + furrow cross-grade. ONE
 *  function: heightAt physics, testLoop trough/ridge/bund vertices
 *  (via fieldVertexY) and plant grounding (heightAt) all ride it. */
export function fieldSwell(f: FieldRect, lx: number, ly: number): number {
  const edge = Math.min(f.w / 2 - Math.abs(lx), f.d / 2 - Math.abs(ly));
  if (edge <= 0) return 0;
  const t = Math.min(1, edge / 12), env = t * t * (3 - 2 * t);
  const ph = f.x * .37 + f.z * .53;
  const wave = .62 * Math.sin(lx * (Math.PI * 2 / 44) + ph)
    + .38 * Math.sin((lx * .6 + ly * .8) * (Math.PI * 2 / 54) - ph * 1.7);
  return CROP_STATES[f.state].swell * env * (.5 + .5 * wave);
}
/** Along-row taper at field ends, piecewise-linear through the ridge
 *  strip's 3 length knots (ly = -d/2+.5, 0, d/2-.5) so strip vertices
 *  and physics agree in the margin too. 1 in the interior. */
export function fieldEndFade(f: FieldRect, ly: number): number {
  const end = f.d / 2 - .5, a = Math.abs(ly);
  if (a >= end) return .18;
  return 1 - .82 * Math.max(0, (a / end - .55) / .45);
}
/** Bund height at signed distance-to-perimeter `edge` (+ inside):
 *  interpolates BUND_PROFILE, 0 outside the strip. */
export function bundHeightAt(edge: number): number {
  if (edge < BUND_PROFILE[0][0] || edge > BUND_PROFILE[BUND_PROFILE.length - 1][0])
    return 0;
  for (let i = 1; i < BUND_PROFILE.length; i++) {
    if (edge <= BUND_PROFILE[i][0]) {
      const [o0, h0] = BUND_PROFILE[i - 1], [o1, h1] = BUND_PROFILE[i];
      return h0 + (h1 - h0) * (edge - o0) / (o1 - o0);
    }
  }
  return 0;
}
/** Authored bund gap where a track crosses: crest feathers to track
 *  level inside the track ribbon (half ~1.8 m), full height by 3.2 m
 *  from the centreline — no buried ribbon, no invisible wall, no
 *  cliff. Bund geometry and physics share this factor; Drive67
 *  lane10 adds FARM_GATES for fields no track crosses. */
export function bundGapK(x: number, z: number): number {
  const t = Math.max(0, Math.min(1, (trackDist(x, z).d - 2.0) / 1.2));
  let k = t * t * (3 - 2 * t);
  // Drive67 lane10 farm gates: measured census — 6 of 16 fields
  // (1, 8, 11, 12, 14, 15) had NO bund gap at all (min bundGapK
  // = 1.00 around the whole perimeter), so scooter/auto/sedan/
  // cycle/bike could never enter them and even a truck had to
  // climb the crest. One worn gate per gapless field, on the
  // village-facing edge midpoint, feathered exactly like a track
  // gap (full crest by 3.2 m) so visual crest, heightAt, surface
  // and the testLoop collider split all agree. Fields with a
  // track gap keep only that gap.
  for (const g of FARM_GATES) {
    const d = Math.hypot(x - g.x, z - g.z);
    if (d >= 3.2) continue;
    const gt = Math.max(0, Math.min(1, (d - 2.0) / 1.2));
    k = Math.min(k, gt * gt * (3 - 2 * gt));
    if (k === 0) break;
  }
  return k;
}
/** Drive67 lane10: farm-gate points on the bund perimeter of the
 *  six fields no track crosses (field index + village-facing edge
 *  midpoint, from FIELD_RECTS geometry). */
export const FARM_GATES: { field: number; x: number; z: number }[] = [
  { field: 1, x: 34, z: -38 },     // stubble, south edge (phirni-south side)
  { field: 8, x: -95, z: -133 },   // ring NW sarson, north edge
  { field: 11, x: 102, z: 134 },   // ring SE sarson, south edge
  { field: 12, x: -159, z: -95 },  // ring W ploughed, east edge
  { field: 14, x: 163, z: -98 },   // ring E sown, west edge
  { field: 15, x: 159, z: 98 },    // ring E ploughed, west edge
];

const smooth01 = (a: number, b: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t);
};
/** ---- B39 (L6 B5 / L4 W4.1): carved canal + johad, ford causeway,
 * mud interface. Datum (L4 §2): grade 0, canal water -.18 over bed
 * -.83 (0.65 m), ford bed -.40 (0.22 m over gravel), johad water -.35
 * over bed -1.35 (1.0 m). Entry by geometry at ford/ghat/bank slope —
 * no centreline colliders (deleted in testLoop). Water depth and mud
 * depth are separate quantities: water = drag/buoyancy/stall, mud =
 * suction/sinkage; sim/water.ts consumes waterDepthAt/mudDepthAt. */
/** Drive29 single datum: every water level/bed/depth in the game
 * derives from this one object — canal, ford and johad are three
 * beds under two levels on one grade, not three tuned numbers.
 * Mesh (testLoop), surfaceAt thresholds and waterDepthAt all read
 * it (directly or via the derived crossings below); a level change
 * here moves waterline, depth, stall outcomes and mesh together. */
export const WATER_DATUM = {
  grade: 0,
  canal: { level: -.18, bed: -.83, fordBed: -.40 },
  johad: { level: -.35, bed: -1.35 },
  /** surfaceAt kind flips: standing water vs wet clay/mud band. */
  kindDepth: { johad: .25, canal: .12 },
} as const;
export const WATER_DEPTH = {
  canal: WATER_DATUM.canal.level - WATER_DATUM.canal.bed,     // .65
  ford: WATER_DATUM.canal.level - WATER_DATUM.canal.fordBed,  // .22
  johad: WATER_DATUM.johad.level - WATER_DATUM.johad.bed,     // 1.00
} as const;
/** Legacy alias, derived — do not add numbers here. */
export const WATER_Y = { canal: WATER_DATUM.canal.level,
  johad: WATER_DATUM.johad.level } as const;
/** Johad site completes Dakghar(-18,50)-chaupal(-2,44.7)-johad Gate0
 *  triangle; clear of field (38,22), haveli (-2,38), houses. */
export const JOHAD = { x: 20, z: 40, rx: 9, rz: 7 } as const;
/** Canal cross-section [offset,height]: THE carved profile. Crest
 *  +.46, waterline -.18 at |off|~2.81, inner slope <=59% (tractor-crawlable), bed -.83. Mesh (testLoop) and
 *  heightAt both consume canalHeight() — phase-locked by construction. */
export const CANAL_PROFILE: [number, number][] = [
  [-5.6, .02], [-4.9, .22], [-4.0, .46], [-3.2, .05], [-2.4, -.42],
  [-1.6, -.76], [0, -.83],
  [1.6, -.76], [2.4, -.42], [3.2, .05], [4.0, .46],
  [4.9, .22], [5.6, .02],
];
/** Ford causeway: gravel slab cut through the levee, bed -.43 + 30 mm
 *  crown (canalHeight) = -.40 centre, ~7% approach grade, no step. */
export const FORD_PROFILE: [number, number][] = [
  [-5.6, .02], [-4.4, -.06], [-3.2, -.20], [-2.0, -.34], [-1.0, -.41], [0, -.43],
  [1.0, -.41], [2.0, -.34], [3.2, -.20], [4.4, -.06], [5.6, .02],
];
/** Under bridge/culvert decks: crest removed (no poke-through),
 *  bed -.42 keeps water flowing beneath. */
const DECK_PROFILE: [number, number][] = [
  [-5.6, .02], [-3.6, .04], [-2.4, -.30], [0, -.42],
  [2.4, -.30], [3.6, .04], [5.6, .02],
];
function profileAt(prof: [number, number][], off: number): number {
  if (off <= prof[0][0]) return prof[0][1];
  for (let i = 1; i < prof.length; i++)
    if (off <= prof[i][0]) {
      const [o0, h0] = prof[i - 1], [o1, h1] = prof[i];
      return h0 + (h1 - h0) * (off - o0) / (o1 - o0);
    }
  return prof[prof.length - 1][1];
}
const mixN = (a: number, b: number, t: number) => a + (b - a) * t;
/** Ford influence: 1 on the slab (|dx|<=1.9), 0 by 3.5 m — causeway
 *  sides slope to the carved bed; kerb stones mark the edge. */
export const fordWeight = (x: number) => 1 - smooth01(1.9, 3.5, Math.abs(x - FORD_X));
const deckWeight = (x: number) => Math.max(
  1 - smooth01(4.6, 8.5, Math.abs(Math.abs(x) - LOOP.a)),
  1 - smooth01(2.3, 4.8, Math.abs(x - CULVERT_X)));
/** Carved canal height at station x, signed centreline offset. */
export function canalHeight(x: number, off: number): number {
  let h = profileAt(CANAL_PROFILE, off);
  const fw = fordWeight(x);
  if (fw > 0) {
    const crown = .03 * (1 - Math.min(1, ((x - FORD_X) / 2) ** 2));
    h = mixN(h, profileAt(FORD_PROFILE, off) + crown, fw);
  }
  const dw = deckWeight(x);
  if (dw > 0) h = mixN(h, profileAt(DECK_PROFILE, off), dw);
  const endW = smooth01(CANAL_X - 9, CANAL_X, Math.abs(x)); // v08: full channel to the bounds edge
  if (endW > 0) h = mixN(h, 0, endW); // channel dies to grade at ends
  return h;
}
/** Legacy export for in-flight imports; canalHeight is the truth. */
export function canalScale(x: number): number { return 1 - deckWeight(x); }
/** Johad elliptical radius (1 = shore ring). */
export function johadE(x: number, z: number): number {
  return Math.hypot((x - JOHAD.x) / JOHAD.rx, (z - JOHAD.z) / JOHAD.rz);
}
const JOHAD_PROFILE: [number, number][] = [
  [0, -1.35], [.55, -1.28], [.75, -1.02], [.88, -.62], [.97, -.28],
  [1.05, .10], [1.14, .22], [1.30, 0],
];
/** Johad basin: bed -1.35, clay ring, rim bund +.22, ghat steps on the
 *  village (west/chaupal) sector — tread ~0.54 m, riser .19 m. */
export function johadHeight(x: number, z: number): number {
  const e = johadE(x, z);
  let h = profileAt(JOHAD_PROFILE, e);
  if (e > .7 && e < 1.12) {
    const dirx = (x - JOHAD.x) / JOHAD.rx / Math.max(e, 1e-6);
    const sector = smooth01(-.55, -.85, dirx);
    if (sector > 0) {
      const step = Math.min(.10, -.95 + Math.floor((e - .78) / .06) * .19);
      h = mixN(h, Math.max(h, step), sector);
    }
  }
  return h;
}
/** Offset/e where a profile crosses its water level — derived from
 * WATER_DATUM + profile, never hand-copied (was 2.81 / .955 in three
 * files). Canal waterline |off| and johad shore e for mesh+surface. */
function profileCrossing(prof: [number, number][], level: number,
    lo: number, hi: number): number {
  for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2;
    if (profileAt(prof, mid) < level) lo = mid; else hi = mid; }
  return (lo + hi) / 2;
}
export const CANAL_WATER_HALF_W = profileCrossing(CANAL_PROFILE,
  WATER_DATUM.canal.level, 0, 5.6);
export const JOHAD_SHORE_E = profileCrossing(JOHAD_PROFILE,
  WATER_DATUM.johad.level, 0, 1.3);
/** Water depth over the bed; 0 outside canal/johad. Per-tyre
 *  submersion input (sim/water.ts). Deck wins via heightAt => 0. */
export function waterDepthAt(x: number, z: number): number {
  if (!isFinite(x) || !isFinite(z)) return 0;
  if (johadE(x, z) <= JOHAD_SHORE_E + .1) return Math.max(0, WATER_Y.johad - heightAt(x, z));
  if (Math.abs(x) <= CANAL_X && Math.abs(canalOff(x, z)) <= CANAL_WATER_HALF_W + .2)
    return Math.max(0, WATER_Y.canal - heightAt(x, z));
  return 0;
}
/** Soft-layer thickness (suction/sinkage): ford gravel .03, canal
 *  silt .12, inner bank .08, johad clay .25 (L4 §2). Drive42 w06:
 *  the wet geography outside canal/johad was surface-only — flooded
 *  fields and the mud track classified grip .45/roll 1.25-1.35 but
 *  mudDepth 0, so no sinkage/suction/bog/rut/roost could ever occur
 *  there and nothing could truly get stuck off the canal. Flooded
 *  paddy .08 (inner-bank class: heavy classes cross rolling, light
 *  classes bog and push out), mud track .07, sand track .04 (soft
 *  layer: dwell sinks, rolling/spin escapes). Priority mirrors
 *  surfaceAt: canal/johad carve > track kind > flooded field >
 *  dry (a kachcha/patri track or the pucca road crossing a flooded
 *  field stays firm, the bund ring stays firm). */
export function mudDepthAt(x: number, z: number): number {
  if (!isFinite(x) || !isFinite(z)) return 0;
  if (onBridge(x, z) || onCulvert(x, z)) return 0; // Drive53 w05 dry decks no silt
  const je = johadE(x, z);
  if (je <= 1.08) return .25 * (1 - smooth01(.97, 1.08, je));
  if (Math.abs(x) <= CANAL_X) {
    const off = Math.abs(canalOff(x, z));
    if (off <= 3.35)
      return mixN(off <= 2.0 ? .12 : .08, .03, fordWeight(x));
  }
  const tq = trackQuery(x, z);
  if (tq.d <= tq.half) {
    // Centre-deep, feathered to ~45% at the ribbon edge so a tyre
    // straddling the verge digs less than one in the middle.
    const feather = 1 - .55 * smooth01(.55, 1, tq.d / Math.max(tq.half, .01));
    if (tq.kind === 'mud') return .07 * feather;
    if (tq.kind === 'sand') return .04 * feather;
    return 0;
  }
  let mud = 0;
  for (const fi of fieldGrid.get(cellKey(x, z)) ?? []) {
    const f = FIELD_RECTS[fi];
    if (f.state !== 'flooded') continue;
    const { edge } = fieldLocal(f, x, z);
    // Interior only: bund ring (edge <= .85, surfaceAt 'bund') is
    // firm; soft layer feathers in over the first ~2 m inside it.
    if (edge > .85) mud = Math.max(mud, .08 * smooth01(.85, 3, edge));
  }
  if (mud > 0 && roadDist(x, z) <= LOOP.roadHalf) return 0; // pucca wins
  return mud;
}
/** Exact distance to ellipse centreline (Eberly bisection). Replaces
 *  |eNorm-1|*b which under-read by up to 3.0m at bridge ends. */
export function roadDist(x: number, z: number): number {
  const A = LOOP.a, B = LOOP.b, ax = Math.abs(x), az = Math.abs(z);
  if (ax === 0) return Math.abs(az - B);
  if (az === 0) {
    if (ax >= (A * A - B * B) / A) return Math.abs(ax - A);
    const x0 = A * A * ax / (A * A - B * B);
    return Math.hypot(ax - x0, B * Math.sqrt(Math.max(0, 1 - (x0 / A) ** 2)));
  }
  let lo = -B * B + 1e-9, hi = A * ax + B * az;
  for (let i = 0; i < 24; i++) { // Drive29 w05: 32->24, dist err <<1mm
    const s = (lo + hi) / 2;
    if ((A * ax / (s + A * A)) ** 2 + (B * az / (s + B * B)) ** 2 > 1) lo = s; else hi = s;
  }
  const s = (lo + hi) / 2;
  return Math.hypot(ax - A * A * ax / (s + A * A), az - B * B * az / (s + B * B));
}

/** ---- B36 (L6 B2): macro heightfield + road camber, mesh = physics ----
 * terrainHeight is THE macro surface: a 5 m node grid over the 560 m
 * ground plane, bilinearly interpolated. The ground mesh displaces its
 * vertices (same 5 m nodes) by groundHeight() and heightAt() adds micro
 * relief on terrainHeight(), so visual and physics share one source by
 * construction — no analytic-vs-mesh drift. Macro undulation is
 * 0.5-1.8 m peak-to-trough at 55-95 m wavelength outside the loop,
 * gentler inside, plus a low village mound; flattened pads (buildings/
 * haveli), field terraces (macro level 0; Drive32 w14 fieldSwell
 * adds the in-field up/down as micro relief, see fieldSwell),
 * the canal corridor and dirt tracks feather to 0 so static geometry
 * authored at y~0 is neither buried nor floating. The road corridor is
 * NOT flattened: the loop rides the macro terrain longitudinally.
 * Negative heights are real (macro hollows); the old max(0,...) floor
 * is gone — B5 carves canal/johad depth into the same field. */
export const TERRAIN_EXTENT = 340, TERRAIN_STEP = 5; // v08: macro grid covers ring450 + apron blend (was 280)
function macroRaw(x: number, z: number): number {
  const eNorm = Math.hypot(x / LOOP.a, z / LOOP.b);
  const amp = .22 + .78 * smooth01(.9, 1.25, eNorm);
  const und = .42 * Math.sin(x * .085 + 1.3) * Math.sin(z * .072 - .6)      // ~74x87 m
    + .28 * Math.sin(x * .052 - z * .061 + 2.1)                              // ~79 m diag
    + .16 * Math.sin(z * .114 + x * .031 - 1.2);                             // ~55 m
  const mound = .35 * Math.exp(-((x / 58) ** 2 + ((z - 28) / 42) ** 2));
  return und * amp + mound * (1 - smooth01(.95, 1.3, eNorm));
}
function macroNode(x: number, z: number): number {
  let k = 1;
  for (const b of FOOTPRINTS) { // building pads, feathered
    const d = Math.hypot(x - b.x, z - b.z) - Math.max(b.hw, b.hd);
    k *= smooth01(3, 13, d);
  }
  for (const f of FIELD_RECTS) // field terraces: flat inside, bund drop at feather
    k *= smooth01(-2, 9, -fieldLocal(f, x, z).edge);
  if (Math.abs(x) <= CANAL_X) k *= smooth01(7, 15, Math.abs(canalOff(x, z)));
  k *= smooth01(1.3, 1.9, johadE(x, z)); // B39 johad basin feather to grade
  const tr = trackDist(x, z);
  k *= smooth01(tr.half + 1, tr.half + 7, tr.d);
  return macroRaw(x, z) * k;
}
const T_N = Math.round(TERRAIN_EXTENT * 2 / TERRAIN_STEP) + 1;
const T_GRID = new Float32Array(T_N * T_N);
for (let j = 0; j < T_N; j++) for (let i = 0; i < T_N; i++)
  T_GRID[j * T_N + i] = macroNode(-TERRAIN_EXTENT + i * TERRAIN_STEP,
    -TERRAIN_EXTENT + j * TERRAIN_STEP);
export function terrainHeight(x: number, z: number): number {
  if (!isFinite(x) || !isFinite(z)) return 0;
  const gx = Math.max(0, Math.min(T_N - 1.001, (x + TERRAIN_EXTENT) / TERRAIN_STEP));
  const gz = Math.max(0, Math.min(T_N - 1.001, (z + TERRAIN_EXTENT) / TERRAIN_STEP));
  const i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j;
  const a = T_GRID[j * T_N + i], b = T_GRID[j * T_N + i + 1];
  const c = T_GRID[(j + 1) * T_N + i], d = T_GRID[(j + 1) * T_N + i + 1];
  return (a * (1 - fx) + b * fx) * (1 - fz) + (c * (1 - fx) + d * fx) * fz;
}
/** Signed lateral offset from road centreline (+ = outside the loop). */
export function roadLat(x: number, z: number): number {
  const s = (x / LOOP.a) ** 2 + (z / LOOP.b) ** 2 >= 1 ? 1 : -1;
  return s * roadDist(x, z);
}
/** Camber/superelevation offset (m) at a road point: +55 mm parabolic
 *  crown on straights blending to <=4.5% superelevation (outer edge up)
 *  as curvature tightens to the loop ends. Shoulder continues the same
 *  profile, feathering to grade by 7.6 m — no step at the tar edge. */
export function camberAt(x: number, z: number): number {
  const lat = roadLat(x, z), aLat = Math.abs(lat);
  if (aLat > 7.6) return 0;
  const t = Math.atan2(x / LOOP.a, z / LOOP.b);
  const curv = LOOP.a * LOOP.b /
    Math.pow((LOOP.a * Math.cos(t)) ** 2 + (LOOP.b * Math.sin(t)) ** 2, 1.5);
  const superK = smooth01(1 / 95, 1 / 50, curv);
  const crown = .055 * Math.max(0, 1 - (Math.min(aLat, LOOP.roadHalf) / LOOP.roadHalf) ** 2)
    - .03 * smooth01(3.7, 4.5, aLat);
  const sup = .045 * Math.max(-LOOP.roadHalf, Math.min(LOOP.roadHalf, lat)) - .03 * smooth01(3.7, 4.5, aLat);
  let prof = crown * (1 - superK) + sup * superK;
  if (aLat > LOOP.roadHalf) prof -= .03 * smooth01(LOOP.roadHalf, 6.6, aLat);
  const feather = smooth01(6.3, 7.6, aLat); // profile -> grade (base .06+prof -> 0)
  return prof * (1 - feather) - .06 * feather;
}
/** Visible road/shoulder surface (terrain + tar base + camber), minus
 *  breaker/roughness micro. Road ribbons displace by exactly this. */
export function roadSurfaceHeight(x: number, z: number): number {
  return terrainHeight(x, z) + .06 + camberAt(x, z);
}
/** Ground-mesh height: macro terrain, cut down under the superelevated
 *  inner shoulder so the plane never pokes through the road ribbon. */
export function groundHeight(x: number, z: number): number {
  const th = terrainHeight(x, z);
  let g = roadDist(x, z) > 7.6 ? th : th + Math.min(0, .06 + camberAt(x, z) - .02);
  // B39: 5 m ground nodes must never slice the carved channel/basin;
  // cut well under the carve (banks/johad meshes carry the surface).
  if (Math.abs(x) <= CANAL_X && Math.abs(canalOff(x, z)) <= 5.6)
    g = Math.min(g, canalHeight(x, canalOff(x, z)) - .35);
  if (johadE(x, z) <= 1.3) g = Math.min(g, johadHeight(x, z) - .35);
  return g;
}

/** Drive32 w14: world Y of a field-geometry vertex (trough plane,
 *  furrow ridge column, bund strip column) at field-local (lx,ly)
 *  with micro height `micro` above the terrace (FIELD_TROUGH_Y-based,
 *  exactly what heightAt's field branch returns before macro). Adds
 *  terrain + fieldSwell, then applies heightAt's canal/johad carve
 *  override (same feather) minus 2 cm so field geometry dips under
 *  the carved banks instead of bridging the channel — the far sown/
 *  ploughed fields are cut by the canal and their ridges/bunds/trough
 *  used to float at y~.15 over bed -.83 / water -.18. Visual and
 *  physics compose identically; only the -2 cm burial differs. */
export function fieldVertexY(f: FieldRect, lx: number, ly: number,
    micro: number): number {
  const cos = Math.cos(f.r), sin = Math.sin(f.r);
  const wx = f.x + lx * cos - ly * sin, wz = f.z - (lx * sin + ly * cos);
  let y = terrainHeight(wx, wz) + fieldSwell(f, lx, ly) + micro;
  if (Math.abs(wx) <= CANAL_X) {
    const off = canalOff(wx, wz);
    if (Math.abs(off) <= 5.6)
      y = mixN(canalHeight(wx, off) - .02, y, smooth01(5.0, 5.6, Math.abs(off)));
  }
  const je = johadE(wx, wz);
  if (je <= 1.30) y = mixN(johadHeight(wx, wz) - .02, y, smooth01(1.18, 1.30, je));
  return y;
}

export function heightAt(x: number, z: number): number {
  if (!isFinite(x) || !isFinite(z)) return 0;
  let h = 0;
  const dRoad = roadDist(x, z);
  if (dRoad <= 7.6) {
    // Tar .06 tapering to shoulder .03 across the crumbled edge
    // (3.7-4.5 m) instead of a 3 cm cliff at the ribbon boundary, then
    // the shoulder itself feathers to grass by 7.6 m. Visual ribbons
    // stay flat; the taper lives inside ~2 cm of them.
    const base0 = .06 + camberAt(x, z); // B36 crown/superelevation, ribbon-identical
    let base = base0;
    if (dRoad <= LOOP.roadHalf) {
      // Speed breakers + faint tar roughness so each tyre works on-road.
      const t = Math.atan2(x / LOOP.a, z / LOOP.b);
      const arc = Math.hypot(LOOP.a * Math.cos(t), LOOP.b * Math.sin(t));
      for (const bt of BREAKERS) {
        let d = Math.abs(t - bt); d = Math.min(d, Math.PI * 2 - d);
        const dArc = d * arc;
        if (dArc < 1.6) base = Math.max(base, .06 + camberAt(x, z) + BREAKER_H * Math.exp(-((dArc / .5) ** 2))
          * (1 - smooth01(3.2, LOOP.roadHalf, dRoad)));
      }
      base += .004 * Math.sin(x * 2.1 + z * 1.3) * Math.sin(z * 1.7 - x * .6);
    } else {
      // Shoulder: gravel patter + a soft wheel rut where village
      // traffic habitually drops a wheel off the tar (~5.15 m out).
      base += .005 * Math.sin(x * 3.4 + z * 1.9) * Math.sin(z * 2.9 - x * 1.2)
        - .012 * Math.exp(-(((dRoad - 5.15) / .38) ** 2));
    }
    h = Math.max(h, base);
  }
  // Fields (B37): furrows 12-18 cm crest-to-trough by crop state,
  // phase-locked to the painted rows and to the ridge strips testLoop
  // draws (same furrowProfile/furrowHalfStrip/fieldEndFade), plus the
  // bund ring at its drawn .34 m crest (BUND_PROFILE), feathered to
  // track level at authored gaps (bundGapK). Heights are micro relief
  // over terrainHeight (field terrace = 0 inside, B36); testLoop adds
  // terrainHeight to the same vertices. Per-tyre sampling in main
  // turns a bund straddle into steering pull with no new code.
  let inFarm = 0;
  // v08: grid candidates only (was all FIELD_RECTS per query; ring
  // fields doubled that loop on the per-tyre hot path).
  for (const fi of fieldGrid.get(cellKey(x, z)) ?? []) {
    const f = FIELD_RECTS[fi];
    const { lx, ly, edge } = fieldLocal(f, x, z);
    if (edge < -1.6) continue;
    if (Math.abs(edge) <= .85) {
      const bh = bundHeightAt(edge);
      if (bh > 0) h = Math.max(h, fieldSwell(f, lx, ly) + FIELD_TROUGH_Y
        + (bh - FIELD_TROUGH_Y) * bundGapK(x, z));
    }
    if (edge > 0) {
      const spec = CROP_STATES[f.state];
      const fade = fieldEndFade(f, ly) * smooth01(0, .6, edge);
      h = Math.max(h, fieldSwell(f, lx, ly) + FIELD_TROUGH_Y + spec.furrowH
        * furrowProfile(ridgeDist(f, lx), furrowHalfStrip(f)) * fade);
      inFarm = Math.max(inFarm, smooth01(0, 1.4, edge));
    }
  }
  { const tq = trackQuery(x, z);
    if (tq.d <= tq.half + .9) {
      // Drive32 w13 per-kind micro: same .04 crown / .015 edge as
      // before for kachcha (Gate0 tuning unmoved), but kharanja
      // judders at brick-course wavelength, patri silt and johad
      // sand sink at centre. Canal/johad override below still wins,
      // so crest patri height is the carved profile, not this crown.
      const u = Math.min(1, tq.d / Math.max(tq.half, .01));
      let micro = .015 + .025 * (1 - smooth01(tq.half, tq.half + .9, tq.d));
      if (tq.kind === 'kharanja') micro += .006 * Math.sin(tq.along * 13.7) * (1 - u);
      else if (tq.kind === 'patri') micro -= .012 * (1 - u * u);
      else if (tq.kind === 'sand') micro -= .02 * (1 - u * u);
      h = Math.max(h, micro);
    } }
  // Grass: two-octave undulation/patter (wavelengths ~6 m and ~2 m),
  // faded in away from the shoulder and suppressed inside fields, so
  // off-roading has continuous per-tyre work at any heading.
  const grassK = smooth01(6.8, 9.5, dRoad) * (1 - inFarm);
  if (grassK > 0) {
    const und = .012 + .009 * Math.sin(x * .92 + Math.sin(z * .71) * 1.7)
      * Math.sin(z * 1.13 + Math.sin(x * .63) * 1.3)
      + .004 * Math.sin(x * 3.1 + z * 1.4) * Math.sin(z * 2.7 - x * .9);
    h = Math.max(h, und * grassK);
  }
  // B39 carved canal + johad OVERRIDE (not max): bed below grade must
  // win over grass/field/track. Absolute datum, so subtract macro
  // terrain (final return re-adds it); feathered at corridor/basin
  // edge. Deck max() below still wins on bridge/culvert decks.
  const th = terrainHeight(x, z);
  if (Math.abs(x) <= CANAL_X) {
    const off = canalOff(x, z);
    if (Math.abs(off) <= 5.6)
      h = mixN(canalHeight(x, off) - th, h, smooth01(5.0, 5.6, Math.abs(off)));
  }
  { const je = johadE(x, z);
    if (je <= 1.30) {
      // Drive42 w12 building-pad guard (see buildingObbDist): carve
      // weight 0 inside a footprint, full 2.5 m clear of the wall.
      const w = (1 - smooth01(1.18, 1.30, je))
        * smooth01(-0.5, 2.5, buildingObbDist(x, z));
      h = mixN(h, johadHeight(x, z) - th, w);
    } }
  // Bridge decks at x = +-LOOP.a, approach ramps easing to the road.
  if (Math.abs(Math.abs(x) - LOOP.a) <= 4.0) {
    const az = Math.abs(z);
    if (az <= 5.3) h = Math.max(h, .105);
    else if (az <= 6.55) h = Math.max(h, .105 + (.064 - .105) * (az - 5.3) / 1.25);
  }
  if (Math.abs(x - CULVERT_X) <= 2.0) {
    const az = Math.abs(z - .2);
    if (az <= 5.2) h = Math.max(h, .105);
    else if (az <= 6.5) h = Math.max(h, .105 + (.064 - .105) * (az - 5.2) / 1.3);
  }
  return th + h; // B36 macro + micro; B39 carve absolute (th cancelled above)
}
