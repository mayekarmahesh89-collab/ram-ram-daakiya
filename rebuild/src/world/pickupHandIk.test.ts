// Drive37 P01 adapter simulation test: fake hero hierarchy with
// measured hero.glb proportions (hips .886, spine chain, arm
// .271+.273) driven through PickupHandIk. Run from repo root once
// copied to src/world/:
//   node --experimental-strip-types src/world/pickupHandIk.test.ts
// This is a geometry simulation, NOT Chrome evidence (T1 §10:
// headless != pass; Ratin's verdict in real Chrome is the gate).
declare const process: any;
import * as THREE from 'three';
import { PickupHandIk } from './pickupHandIk.ts';
import { boxGrips, topEdgeGrips } from './pickup.ts';

let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};

const g = new THREE.Group();
const mk = (n: string, p: THREE.Object3D, x = 0, y = 0, z = 0) => {
  const o = new THREE.Object3D(); o.name = n; o.position.set(x, y, z);
  p.add(o); return o;
};
const hips = mk('Hips', g, 0, 0.886, 0);
const sp = mk('Spine', hips, 0, 0.108, 0);
const sp1 = mk('Spine1', sp, 0, 0.127, 0);
const sp2 = mk('Spine2', sp1, 0, 0.108, 0);
const neck = mk('Neck', sp2, 0, 0.127, 0);
mk('Head', neck, 0, 0.09, 0);
for (const s of ['Left', 'Right']) {
  const x = s === 'Left' ? 0.181 : -0.181;
  const arm = mk(s + 'Arm', sp2, x, 0.1, 0);
  const fore = mk(s + 'ForeArm', arm, 0, -0.271, 0);
  mk(s + 'Hand', fore, 0, -0.273, 0);
  const up = mk(s + 'UpLeg', hips, x * 0.55, -0.05, 0);
  const leg = mk(s + 'Leg', up, 0, -0.42, 0);
  mk(s + 'Foot', leg, 0, -0.42, 0);
}
g.updateMatrixWorld(true);
const ik = new PickupHandIk(g);
chk('ready with bones present', ik.ready());

// Counter-height class B parcel (Dakghar pickup): T1 gates palm
// centre <=20mm, palm normal <=15deg, measured from actual bones.
const grips = boxGrips('B', [0, 1.0, 0.3], [0.17, 0.12, 0.06], 0);
ik.apply({ left: grips[0], right: grips[1], ikW: 1, preshape: 1,
  spinePitchDeg: 8, hipDipM: -0.03, squat01: 0,
  lookAt: [0, 1.0, 0.3], heroYaw: 0 });
for (const side of ['L', 'R'] as const) {
  const m = ik.lastMeasure(side)!;
  chk(`counter B${side} palm centre ${(m.palmCentreErrM * 1000).toFixed(0)}mm <=20`,
    m.palmCentreErrM <= 0.02);
  chk(`counter B${side} palm normal ${m.palmNormalErrDeg.toFixed(1)}deg <=15`,
    m.palmNormalErrDeg <= 15);
}
// Restore returns the clip pose exactly (clock-spin contract).
ik.restore(); g.updateMatrixWorld(true);
const p = new THREE.Vector3();
g.getObjectByName('LeftHand')!.getWorldPosition(p);
chk('restore = clip pose', Math.abs(p.x - 0.181) < 1e-9
  && Math.abs(p.y - 0.785) < 1e-9 && Math.abs(p.z) < 1e-9,
  p.toArray().join(','));

// Ground class C: deep squat + 58deg hinge + tilt-first top-edge
// grips. Foot must stay planted (slide gate <=2cm; here ~0).
const foot0 = g.getObjectByName('LeftFoot')!.getWorldPosition(new THREE.Vector3());
const gripsC = topEdgeGrips([0, 0.12, 0.45], [0.2, 0.12, 0.08], 0);
ik.apply({ left: gripsC[0], right: gripsC[1], ikW: 1, preshape: 1,
  spinePitchDeg: 58, hipDipM: -0.05, squat01: 1,
  lookAt: [0, 0.12, 0.45], heroYaw: 0 });
const mC = ik.lastMeasure('L')!;
chk(`ground C squat palm centre ${(mC.palmCentreErrM * 1000).toFixed(0)}mm <=20`,
  mC.palmCentreErrM <= 0.02);
chk(`ground C squat palm normal ${mC.palmNormalErrDeg.toFixed(1)}deg <=15`,
  mC.palmNormalErrDeg <= 15);
g.getObjectByName('LeftFoot')!.getWorldPosition(p);
chk(`planted foot slide ${(p.distanceTo(foot0) * 1000).toFixed(0)}mm <=20`,
  p.distanceTo(foot0) <= 0.02);
ik.restore();

console.log(fail ? `\n${fail} FAIL` : '\nALL PASS');
process.exit(fail ? 1 : 0);
