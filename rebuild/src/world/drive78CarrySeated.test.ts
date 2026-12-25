// Drive78 lane08: pickup/carry palm-on-wall + seated-hero glass.
// Headless geometry only — Gate0 UNPASSED, not a feel pass.
// Worst cell found: heavy parcel palm buried 32mm inside the box
// (hands fixed x=+-.17 while loadScale 1.18 puts the wall at
// +-.201). carryPose.test only asserted |handL.x| <= halfW+.01,
// i.e. inside the box passed. Here the palm centre (wrist +
// .04*fingerDir, between assets.ts .03 and pickup.ts .05) must
// sit ON the scaled side wall for every parcel kind, across the
// speed/phase/carryT sweep (sway/bob move hands+load together).
// Seated: cab glass clears to opacity .11/transparent/no-depth-
// write on every cab vehicle, lamp lens untouched. Drive81
// lane02 took the integrator decision named here: glass is
// DoubleSide (GLB doubleSided + assets.ts), so each pane blends
// twice — two panes at .20 veiled at .59 effective alpha and
// the cab read empty (Drive80 tester rank 10); .11 restores
// the intended ~.37 veil. FrontSide is NOT safe (mixed pane
// normals: auto/truck panes inward).
declare const process: { exit(code: number): never };
import * as THREE from 'three';
import { carryPose, type CarryKind, type V3 } from './carryPose.ts';
import { dressVehicle, SEAT } from './seated.ts';

let fails = 0;
const ok = (n: string, c: boolean, x = '') => {
  console.log(`${c ? 'PASS' : 'FAIL'} ${n} ${x}`); if (!c) fails++; };

const palm = (h: V3, f: V3): V3 =>
  [h[0] + f[0] * .04, h[1] + f[1] * .04, h[2] + f[2] * .04];
// Signed gap to the scaled box surface (loadEuler tilt is small
// at these inputs; accel/turn 0 keeps it ~gait-only).
const boxGap = (pt: V3, c: V3, half: V3) => {
  const d = [Math.abs(pt[0] - c[0]) - half[0],
    Math.abs(pt[1] - c[1]) - half[1],
    Math.abs(pt[2] - c[2]) - half[2]];
  return Math.hypot(Math.max(d[0], 0), Math.max(d[1], 0),
    Math.max(d[2], 0)) + Math.min(Math.max(d[0], d[1], d[2]), 0);
};

for (const kind of ['parcel-fragile', 'parcel-normal',
    'parcel-heavy'] as CarryKind[]) {
  let lo = 1, hi = -1, reach = 0;
  for (const speed of [0, .8, 1.4, 2.8])
    for (let ph = 0; ph < 6.3; ph += .35)
      for (const carryT of [0, 2, 9]) {
        const p = carryPose({ kind, speed, phase: ph, carryT,
          seed: .37 });
        const half: V3 = [.17 * p.loadScale, .12 * p.loadScale,
          .06 * p.loadScale];
        for (const g of [boxGap(palm(p.handL, p.fingerL),
              p.loadPos, half),
            boxGap(palm(p.handR, p.fingerR), p.loadPos, half)]) {
          lo = Math.min(lo, g); hi = Math.max(hi, g);
        }
        reach = Math.max(reach,
          Math.hypot(p.handL[0] - .18, p.handL[1] - 1.33, p.handL[2]),
          Math.hypot(p.handR[0] + .18, p.handR[1] - 1.33, p.handR[2]));
      }
  ok(`${kind} palm on box wall (not buried, not floating)`,
    lo >= -.004 && hi <= .014,
    `gap ${(lo * 1000).toFixed(1)}..${(hi * 1000).toFixed(1)}mm`);
  ok(`${kind} hand reach inside .525 contract`, reach <= .525,
    `reach ${reach.toFixed(3)}m`);
}

// Seated hero visibility contract per cab vehicle.
for (const id of ['pickup', 'truck', 'sedan', 'lorry', 'auto'] as const) {
  const mesh = new THREE.Group();
  const pane = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ name: 'glass', opacity: .55,
      transparent: true, side: THREE.DoubleSide }));
  const lens = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ name: 'headlights_glass',
      opacity: .35, transparent: true }));
  mesh.add(pane, lens);
  dressVehicle(mesh, id);
  const m = pane.material as THREE.MeshStandardMaterial;
  ok(`${id} cab glass cleared for seated hero`,
    m.opacity === .07 && m.transparent && !m.depthWrite
      && m.alphaTest === 0, `opacity ${m.opacity}`);
  ok(`${id} headlight lens untouched`,
    (lens.material as THREE.MeshStandardMaterial).opacity === .35);
  // Crown under the measured roof/glass line (seated.ts comments:
  // pickup glass top 1.619 pre-scale, sedan outer skin ~1.505 at
  // head z). Drive89 lane11: Drive86 Tacoma x1.09 scaled seat AND
  // shell (glass top 1.619*1.09=1.765, roof 1.80) but this gate
  // stayed at the unscaled 1.60 — pre-existing red at Drive88
  // base (crown 1.604, true clearance ~161mm). Gate = scaled
  // glass line minus 50mm head clearance, not a relaxation.
  const s = SEAT[id];
  const crown = s.seat[1] + .09 + .833 * Math.cos(s.lean);
  if (id === 'pickup') ok('pickup crown under glass line',
    crown < 1.619 * 1.09 - .05, crown.toFixed(3));
  if (id === 'sedan') ok('sedan crown under roof skin',
    crown < 1.51, crown.toFixed(3));
}
// DoubleSide double-blend veil bound (residual, see header).
{
  const paneAlpha = 1 - (1 - .07) ** 2; // Drive89 lane11      // front+back face
  const twoPane = 1 - (1 - paneAlpha) ** 2;  // rear + windshield
  ok('seated veil bound documented (DoubleSide x2 panes)',
    twoPane > .23 && twoPane < .27,
    `effective alpha ${twoPane.toFixed(2)} vs .37 at .11 / .59 at .20`);
}

console.log(fails ? `drive78CarrySeated: ${fails} FAIL`
  : 'drive78CarrySeated: ALL PASS');
process.exit(fails ? 1 : 0);
