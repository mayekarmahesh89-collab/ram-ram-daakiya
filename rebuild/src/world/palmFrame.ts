// Drive37 S01: seated palm orientation, solved as a FRAME not an axis.
//
// The Drive36 w06 fix rotated the finger direction with steer, but
// assets.ts alignDir() only aligned that one axis: roll about the
// finger axis stayed whatever the Idle clip left, so the palm could
// face sideways/up while palmErr (wrist + fingerAxis*PALM vs grip)
// read ~0 — a point ON the rotation axis cannot see roll. That is
// the surviving half of the "palm 84deg wrong, contactErr ~0"
// defect. This module is the pure math half: given the hand bone's
// local finger axis + palm normal (measured on hero.glb, see
// assets.ts PALM_LOCAL) and the desired world finger + palm dirs
// (seated.ts palmDirLocal), produce the world quaternion that
// satisfies BOTH. Kept dependency-light (three only) so
// seated.test.ts can gate it in node without loading assets.ts/GLBs.

import * as THREE from 'three';

const _lf = new THREE.Vector3(), _lp = new THREE.Vector3(),
  _lw = new THREE.Vector3(), _df = new THREE.Vector3(),
  _dp = new THREE.Vector3(), _dw = new THREE.Vector3();
const _ml = new THREE.Matrix4(), _md = new THREE.Matrix4(),
  _ql = new THREE.Quaternion();

// Orthonormal frame with x = finger, y = palm normal, z = x cross y.
// Inputs need not be exactly perpendicular (measured bone axes are
// ~1deg off; authored desired dirs are exact): palm is projected
// perpendicular to finger, finger wins — reach/contact law is
// authored on the finger axis, palm roll is the new DOF.
function frame(finger: THREE.Vector3, palm: THREE.Vector3,
               f: THREE.Vector3, p: THREE.Vector3, w: THREE.Vector3,
               m: THREE.Matrix4) {
  f.copy(finger).normalize();
  p.copy(palm).addScaledVector(f, -palm.dot(f)).normalize();
  w.crossVectors(f, p);
  m.makeBasis(f, p, w);
}

/** World quaternion for a hand bone whose local finger axis and
 *  palm normal should land on the desired world directions.
 *  Exact (both axes) at any starting clip roll, unlike alignDir. */
export function handFrameQuat(localFinger: THREE.Vector3,
    localPalm: THREE.Vector3, desiredFinger: THREE.Vector3,
    desiredPalm: THREE.Vector3, out: THREE.Quaternion): THREE.Quaternion {
  frame(localFinger, localPalm, _lf, _lp, _lw, _ml);
  frame(desiredFinger, desiredPalm, _df, _dp, _dw, _md);
  _ql.setFromRotationMatrix(_ml).invert();
  return out.setFromRotationMatrix(_md).multiply(_ql);
}

/** Independent palm-orientation error in degrees: angle between the
 *  bone's ACTUAL palm normal (localPalm through its world quat) and
 *  the desired palm direction. Measured off the solved bone, never
 *  off the target the solver was handed — an 84deg roll mutation
 *  reads ~84 here while palm-point contactErr stays ~0. */
export function palmAngleDeg(boneWorldQuat: THREE.Quaternion,
    localPalm: THREE.Vector3, desiredPalm: THREE.Vector3): number {
  _lp.copy(localPalm).applyQuaternion(boneWorldQuat).normalize();
  _dp.copy(desiredPalm).normalize();
  const dot = Math.max(-1, Math.min(1, _lp.dot(_dp)));
  return Math.acos(dot) * 180 / Math.PI;
}
