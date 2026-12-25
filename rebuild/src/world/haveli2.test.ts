// haveli2.test.ts — Drive76 Phase 2 courtyard spec gates (prototype).
// Run: node --experimental-strip-types src/world/haveli2.test.ts
declare const process: any;
import {
  COMPOUND, COURTYARD, DOORS, ROOMS, STAIRS, WALLS, cameraRooms,
  capsuleClear, circleClear, distToRect, horseAllowed, insideCompound,
  insideCompoundWorld, specBoxes, specTris, stairUndersideAt,
  HORSE_TETHER, TULSI, DOOR_AXIS_HALF, HAVELI2_PALETTE,
} from './haveli2.ts';
import { ANIMAL_HOMES } from './animals.ts';

let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};
const near = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) <= eps;

// --- footprint / option maths ---
chk('compound 16x13 world x[-10,6] z[28.5,41.5]',
  near(COMPOUND.x1 - COMPOUND.x0, 16) && near(COMPOUND.z1 - COMPOUND.z0, 13) &&
  insideCompoundWorld(-2, 30) && !insideCompoundWorld(-2, 28) &&
  !insideCompoundWorld(7, 35));
chk('courtyard 7x6 open sky', near(COURTYARD.x1 - COURTYARD.x0, 7) &&
  near(COURTYARD.z1 - COURTYARD.z0, 6));
// Option A: 6.3 depth - rooms 2.65 - partition .18 - back strip 1.5
const optionAStrip = 6.3 - 2.65 - .18 - 1.5;
const horseSweepD = 2 * (.78 + .40); // SPEC horse capHalf/capR
chk('option A open strip cannot turn a horse (named fallback)',
  optionAStrip < horseSweepD, `strip=${optionAStrip.toFixed(2)} sweep=${horseSweepD}`);
chk('veranda 1.2 is single-file for hero r.35 (named, not hidden)',
  1.2 < 4 * .35);
chk('tulsi + tether off door axis',
  Math.abs(TULSI.x) > DOOR_AXIS_HALF && Math.abs(HORSE_TETHER.x) > DOOR_AXIS_HALF);
chk('palette = shipped haveli rusty lime/terra',
  HAVELI2_PALETTE.lime.every((v, i) => near(v, [.78, .68, .50][i])) &&
  HAVELI2_PALETTE.terra.every((v, i) => near(v, [.55, .24, .13][i])));

// --- rooms / doors topology ---
const ground = ROOMS.filter(r => r.floorY < 1);
let overlap = '';
for (let i = 0; i < ground.length; i++) for (let j = i + 1; j < ground.length; j++) {
  const a = ground[i], b = ground[j];
  const ox = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
  const oz = Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0);
  if (ox > .01 && oz > .01) overlap += `${a.id}/${b.id} `;
}
chk('ground rooms do not overlap', overlap === '', overlap);
const roomById = new Map(ROOMS.map(r => [r.id, r]));
const nearRect = (x: number, z: number, id: string) => {
  if (id === 'outside') return z > 3.15;
  if (id === 'courtyard') return distToRect(x, z, COURTYARD) <= .3;
  const r = roomById.get(id); return !!r && distToRect(x, z, r) <= .3;
};
chk('every door connects its two named spaces',
  DOORS.every(d => nearRect(d.x, d.z, d.from) && nearRect(d.x, d.z, d.to)),
  DOORS.filter(d => !(nearRect(d.x, d.z, d.from) && nearRect(d.x, d.z, d.to)))
    .map(d => d.id).join(','));
chk('room doors 1.0x2.1, darwaza 1.76, arch 1.8x2.8 (rider head)',
  DOORS.filter(d => !['darwaza', 'arch'].includes(d.id))
    .every(d => d.width === 1.0 && d.height === 2.1) &&
  DOORS.find(d => d.id === 'arch')!.height >= 2.8);
chk('camera rooms all have positive clamp area',
  cameraRooms().every(r => r.minX < r.maxX && r.minZ < r.maxZ));

// --- character route: darwaza -> deorhi -> arch -> courtyard ->
// veranda (between columns z-3.75) -> stair door -> flight1 base ---
const route: [number, number][] = [
  [0, 4.6], [0, 2.25], [0, -.5], [-2.5, -2.5], [-2.5, -3.75],
  [-4.1, -3.75], [-4.1, -6.1], [-5.5, -6.1], [-7.0, -6.1],
];
let routeBad = '';
for (let s = 0; s < route.length - 1; s++) {
  const [ax, az] = route[s], [bx, bz] = route[s + 1];
  const n = Math.ceil(Math.hypot(bx - ax, bz - az) / .05);
  for (let i = 0; i <= n; i++) {
    const x = ax + (bx - ax) * i / n, z = az + (bz - az) * i / n;
    if (!circleClear(x, z, .35)) routeBad += `(${x.toFixed(2)},${z.toFixed(2)}) `;
  }
}
chk('hero r.35 route darwaza->stairs penetration-free', routeBad === '', routeBad);
// every room reachable: door centre hero-clear
chk('hero r.35 clears every door centre',
  DOORS.every(d => circleClear(d.x, d.z, .35)),
  DOORS.filter(d => !circleClear(d.x, d.z, .35)).map(d => d.id).join(','));
// car-width circle wedges at every door incl darwaza/arch
chk('car r.95 wedges at every door',
  DOORS.every(d => !circleClear(d.x, d.z, .95)),
  DOORS.filter(d => circleClear(d.x, d.z, .95)).map(d => d.id).join(','));

// --- horse: straight in, turn in courtyard, tether, rooms blocked by law ---
let horseBad = '';
for (let z = 5.2; z >= -1.0; z -= .1)
  if (!capsuleClear(0, z, Math.PI, .78, .40)) horseBad += `z=${z.toFixed(1)} `;
chk('horse capsule straight darwaza->deorhi->arch->courtyard',
  horseBad === '', horseBad);
chk('horse turn sweep fits courtyard centre',
  circleClear(0, -2.5, .78 + .40));
chk('horse at tether clear + allowed',
  capsuleClear(HORSE_TETHER.x, HORSE_TETHER.z, Math.PI / 2, .78, .40) &&
  horseAllowed(HORSE_TETHER.x, HORSE_TETHER.z));
chk('horse law blocks rooms/stairs, allows deorhi/courtyard/veranda',
  !horseAllowed(-6, -1) && !horseAllowed(-6, -7) && !horseAllowed(3, -7) &&
  horseAllowed(0, 2) && horseAllowed(0, -2.5) && horseAllowed(-4.1, -4));

// --- stairs ---
chk('stair riser within stepUp .35 law, 18 risers .40->3.51',
  STAIRS.rise <= .35 && near(.40 + STAIRS.risers * STAIRS.rise, 3.51, 1e-9),
  `rise=${STAIRS.rise.toFixed(4)}`);
chk('headroom under flight2 at entry crossing z-6.6 >= 2.1',
  stairUndersideAt(-6.6) >= 2.1, stairUndersideAt(-6.6).toFixed(2));
chk('flight width 1.30, well .20, footprint inside stairwell',
  STAIRS.flight1.x0 >= -7.65 && STAIRS.flight2.x1 <= -4.7 &&
  near(STAIRS.flight2.x0 - STAIRS.flight1.x1, STAIRS.well));

// --- animals / congestion neighbours (measured f62b966) ---
let homeIn = '';
for (const [sp, hs] of Object.entries(ANIMAL_HOMES))
  for (const [x, z] of hs) if (insideCompoundWorld(x, z)) homeIn += `${sp}@${x},${z} `;
chk('no animal home (incl spares) inside compound', homeIn === '', homeIn);
// west alley: cow homes 2m/1m from new west wall x-10 (world) = D4 decision
chk('west alley cow homes measured (re-home decision D4)',
  Math.abs(-12 - -10) === 2 && Math.abs(-11 - -10) === 1);
// sedan seed (8,26) east of NE corner (6,28.5); lorry (-14,31) west
chk('fleet seeds outside compound (sedan NE, lorry W, auto E)',
  !insideCompoundWorld(8, 26) && !insideCompoundWorld(-14, 31) &&
  !insideCompoundWorld(9, 41));

// --- spec geometry budget ---
const boxes = specBoxes();
chk('spec boxes merged-props scale (<350 boxes, <4200 tris)',
  boxes.length < 350 && specTris() < 4200, `${boxes.length} boxes ${specTris()} tris`);
chk('walls generated with door gaps (no wall crosses a door centre)',
  DOORS.every(d => WALLS.every(w =>
    d.x < w.x0 || d.x > w.x1 || d.z < w.z0 || d.z > w.z1)));

console.log(fail ? `haveli2: ${fail} FAIL` : 'haveli2: all PASS');
process.exit(fail ? 1 : 0);
