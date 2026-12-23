// Drive37 P01 — three.js adapter for pickup.ts (T1-pickup-objects).
// Integrator: copy pickup.ts + this file to src/world/, import
// { PickupHandIk } from './pickupHandIk' (adjust pickup import below
// if your tree differs).
//
// Call order contract (same discipline as b5CarryPose / applySeated,
// the clock-spin bug): hero.update() -> pickupIk.apply(frame) ->
// render -> pickupIk.restore() BEFORE the next hero.update().
// Constant clip tracks are not rewritten by the mixer, so any bone
// offset not restored integrates frame over frame.
//
// What this does that b5CarryPose does not:
//  - hands get a full palm-frame quaternion (roll solved), not just
//    a wrist position with clip-inherited roll;
//  - spine hinge + deep-squat hip drop with leg IK to planted feet
//    (ground class-C is geometrically unreachable otherwise — hero
//    arm 0.544 m, see pickup.ts MAX_REACH_FRAC note; GLB has no
//    squat clip, Idle/Walk/Run only, so the squat is procedural);
//  - head/eyes look at the grip, clamped;
//  - lastMeasure() reports palm error measured from the ACTUAL bone
//    world transforms (anti-tautology, T1 §10.10).
import * as THREE from 'three';
import {
  elbowPole, handQuatForGrip, measureGrip, solveTwoBone, wristForGrip,
  type GripFrame, type GripMeasure, type Quat, type Vec3,
} from './pickup.ts';

export interface PickupPoseFrame {
  /** Grip targets this frame (already reach/carry interpolated by
   *  the integrator using PickupFSM + reachEase). Omit a hand to
   *  leave that arm to the clip (class A/D free arm). */
  left?: GripFrame;
  right?: GripFrame;
  /** 0..1 overall IK weight (FSM ikW). */
  ikW: number;
  /** 0..1 hand-orientation preshape weight (FSM preshape). */
  preshape: number;
  spinePitchDeg: number;
  /** Hip dip from FSM (negative = down), metres. */
  hipDipM: number;
  /** 0..1 deep squat for ground grips (hips drop 0.5 m at 1). */
  squat01: number;
  /** World point to look at (grip midpoint), or null. */
  lookAt: Vec3 | null;
  heroYaw: number;
  /** Drive61 wF crouch/jump/mantle: re-plant feet from the CURRENT
   *  clip pose every frame instead of latching world plants, so a
   *  crouch-walk / air tuck bends knees around moving gait feet.
   *  Pickup keeps the latch (planted slide = 0 contract). */
  followFeet?: boolean;
}

const BONES = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head',
  'LeftArm', 'LeftForeArm', 'LeftHand', 'RightArm', 'RightForeArm',
  'RightHand', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg',
  'RightLeg', 'RightFoot'] as const;

const v3 = (v: Vec3) => new THREE.Vector3(v[0], v[1], v[2]);
const arr = (v: THREE.Vector3): Vec3 => [v.x, v.y, v.z];

export class PickupHandIk {
  private bones = new Map<string, THREE.Object3D>();
  private snap = new Map<THREE.Object3D,
    { q: THREE.Quaternion; p: THREE.Vector3 }>();
  private plantedL: THREE.Vector3 | null = null;
  private plantedR: THREE.Vector3 | null = null;
  private measures: Partial<Record<'L' | 'R', GripMeasure>> = {};
  private tmpA = new THREE.Vector3();
  private tmpB = new THREE.Vector3();
  private tmpQ = new THREE.Quaternion();
  private tmpQ2 = new THREE.Quaternion();

  private group: THREE.Object3D;
  constructor(group: THREE.Object3D) { this.group = group; }

  private bone(name: string): THREE.Object3D | undefined {
    if (!this.bones.has(name)) {
      const b = this.group.getObjectByName(name)
        ?? this.group.getObjectByName('mixamorig:' + name);
      if (b) this.bones.set(name, b);
    }
    return this.bones.get(name);
  }
  /** False until the hero GLB is in (bones absent) — integrator must
   *  not start a pickup while this is false. */
  ready(): boolean {
    return !!(this.bone('LeftArm') && this.bone('RightArm')
      && this.bone('LeftHand') && this.bone('RightHand') && this.bone('Hips'));
  }
  lastMeasure(side: 'L' | 'R'): GripMeasure | null {
    return this.measures[side] ?? null;
  }

  restore() {
    for (const [b, rec] of this.snap) {
      b.quaternion.copy(rec.q); b.position.copy(rec.p);
    }
    this.snap.clear();
  }

  // Aim bone so its child joint lands toward a world target, weight w.
  // (Same minimal-rotation aim as assets.ts aimBone / main.ts b5Aim;
  // target copied first — the Drive25 aliasing lesson.)
  private aim(b: THREE.Object3D, child: THREE.Object3D,
              target: THREE.Vector3, w: number) {
    const tgt = target.clone();
    b.getWorldPosition(this.tmpA); child.getWorldPosition(this.tmpB);
    const cur = this.tmpB.clone().sub(this.tmpA).normalize();
    const want = tgt.sub(this.tmpA).normalize();
    this.tmpQ.setFromUnitVectors(cur, want);
    b.getWorldQuaternion(this.tmpQ2); this.tmpQ.multiply(this.tmpQ2);
    if (b.parent) {
      b.parent.getWorldQuaternion(this.tmpQ2).invert();
      this.tmpQ.premultiply(this.tmpQ2);
    }
    b.quaternion.slerp(this.tmpQ, w);
    b.updateMatrixWorld(true);
  }

  private rotateWorld(b: THREE.Object3D | undefined, axis: THREE.Vector3,
                      angle: number, w: number) {
    if (!b || !angle || !w) return;
    this.tmpQ.setFromAxisAngle(axis, angle);
    b.getWorldQuaternion(this.tmpQ2); this.tmpQ.multiply(this.tmpQ2);
    if (b.parent) {
      b.parent.getWorldQuaternion(this.tmpQ2).invert();
      this.tmpQ.premultiply(this.tmpQ2);
    }
    b.quaternion.slerp(this.tmpQ, w);
    b.updateMatrixWorld(true);
  }

  private solveArm(side: 'L' | 'R', grip: GripFrame,
                   w: number, orientW: number, heroYaw: number) {
    const arm = this.bone(side === 'L' ? 'LeftArm' : 'RightArm');
    const fore = this.bone(side === 'L' ? 'LeftForeArm' : 'RightForeArm');
    const hand = this.bone(side === 'L' ? 'LeftHand' : 'RightHand');
    if (!arm || !fore || !hand) return;
    arm.getWorldPosition(this.tmpA);
    const shoulder = arr(this.tmpA);
    const sol = solveTwoBone(shoulder, wristForGrip(grip),
                             elbowPole(shoulder, side, heroYaw));
    this.aim(arm, fore, v3(sol.elbow), w);
    this.aim(fore, hand, v3(sol.wrist), w);
    // Full palm-frame orientation: desired WORLD quaternion from the
    // grip frame, converted to hand-local via the parent. This is
    // the step b5CarryPose lacks.
    const dq: Quat = handQuatForGrip(grip, side);
    this.tmpQ.set(dq[0], dq[1], dq[2], dq[3]);
    if (hand.parent) {
      hand.parent.getWorldQuaternion(this.tmpQ2).invert();
      this.tmpQ.premultiply(this.tmpQ2);
    }
    hand.quaternion.slerp(this.tmpQ, orientW);
    hand.updateMatrixWorld(true);
    // Independent measurement from actual bone transforms.
    hand.getWorldPosition(this.tmpA);
    hand.getWorldQuaternion(this.tmpQ2);
    this.measures[side] = measureGrip(
      [this.tmpQ2.x, this.tmpQ2.y, this.tmpQ2.z, this.tmpQ2.w],
      arr(this.tmpA), grip);
  }

  private solveLeg(side: 'L' | 'R', planted: THREE.Vector3,
                   w: number, heroYaw: number) {
    const up = this.bone(side === 'L' ? 'LeftUpLeg' : 'RightUpLeg');
    const leg = this.bone(side === 'L' ? 'LeftLeg' : 'RightLeg');
    const foot = this.bone(side === 'L' ? 'LeftFoot' : 'RightFoot');
    if (!up || !leg || !foot) return;
    up.getWorldPosition(this.tmpA);
    const hip = this.tmpA.clone();
    leg.getWorldPosition(this.tmpB);
    const l1 = hip.distanceTo(this.tmpB);
    foot.getWorldPosition(this.tmpB);
    // l2 from current pose is squat-distorted once applied; snapshot
    // restore each frame means this reads the CLIP pose. Good.
    leg.getWorldPosition(this.tmpA);
    const l2 = this.tmpA.distanceTo(this.tmpB);
    const fwd = new THREE.Vector3(Math.sin(heroYaw), 0, Math.cos(heroYaw));
    const pole = planted.clone().addScaledVector(fwd, 0.6)
      .add(new THREE.Vector3(0, 0.1, 0)); // knees forward, never back
    const sol = solveTwoBone(arr(hip), arr(planted), arr(pole), l1, l2);
    this.aim(up, leg, v3(sol.elbow), w);
    this.aim(leg, foot, v3(sol.wrist), w);
  }

  apply(f: PickupPoseFrame) {
    if (!this.ready() || f.ikW <= 0.001) {
      if (f.squat01 <= 0.001) { this.plantedL = this.plantedR = null; }
      return;
    }
    // Snapshot clip pose for every bone we may touch (restore()).
    for (const name of BONES) {
      const b = this.bone(name); if (!b) continue;
      let rec = this.snap.get(b);
      if (!rec) {
        rec = { q: new THREE.Quaternion(), p: new THREE.Vector3() };
        this.snap.set(b, rec);
      }
      rec.q.copy(b.quaternion); rec.p.copy(b.position);
    }
    this.group.updateMatrixWorld(true);
    const w = Math.min(1, f.ikW);
    const left = new THREE.Vector3(Math.cos(f.heroYaw), 0, -Math.sin(f.heroYaw));
    const fwd = new THREE.Vector3(Math.sin(f.heroYaw), 0, Math.cos(f.heroYaw));

    // Plant feet when the squat starts; they must not slide (T1 §8:
    // planted foot slide <= 2 cm — here exactly 0 by construction).
    if (f.squat01 > 0.001 && (!this.plantedL || f.followFeet)) {
      const lf = this.bone('LeftFoot'), rf = this.bone('RightFoot');
      if (lf && rf) {
        this.plantedL = lf.getWorldPosition(new THREE.Vector3());
        this.plantedR = rf.getWorldPosition(new THREE.Vector3());
      }
    }
    if (f.squat01 <= 0.001) this.plantedL = this.plantedR = null;

    // Hips: anticipation dip + squat drop. Hips parent is identity-
    // oriented in hero.glb (assets.ts heroPelvisDelta note), so local
    // +y is up. Butt-back shift is deliberately NOT faked here —
    // without a verified local axis it would shove the pelvis
    // sideways; capture-check before adding.
    const hips = this.bone('Hips');
    if (hips) {
      const squatEase = f.squat01 * f.squat01 * (3 - 2 * f.squat01);
      hips.position.y += (f.hipDipM - 0.5 * squatEase) * w;
      hips.updateMatrixWorld(true);
    }
    // Legs after hips so knees solve against the dropped pelvis.
    if (this.plantedL && this.plantedR && f.squat01 > 0.001) {
      this.solveLeg('L', this.plantedL, w * Math.min(1, f.squat01 * 2), f.heroYaw);
      this.solveLeg('R', this.plantedR, w * Math.min(1, f.squat01 * 2), f.heroYaw);
    }
    // Spine hinge split across three spine bones. Weight 1, not
    // ikW: the FSM already ramps spinePitchDeg itself (Drive43
    // w02 align/lift/lower/withdraw), so scaling by ikW here
    // double-ramped align (0.35 x full pitch) and still jumped
    // to full pitch in one frame at reach.
    const pitch = f.spinePitchDeg * Math.PI / 180;
    for (const n of ['Spine', 'Spine1', 'Spine2'])
      this.rotateWorld(this.bone(n), left, pitch / 3, 1);
    // Look at grip: clamped neck/head yaw+pitch (T1 §2).
    if (f.lookAt) {
      const head = this.bone('Head');
      if (head) {
        head.getWorldPosition(this.tmpA);
        const to = v3(f.lookAt).sub(this.tmpA);
        const yawErr = Math.atan2(to.dot(left), to.dot(fwd));
        const pitchErr = Math.atan2(-to.y,
          Math.hypot(to.dot(fwd), to.dot(left)));
        const cy = THREE.MathUtils.clamp(yawErr, -0.61, 0.61);   // ±35°
        const cp = THREE.MathUtils.clamp(pitchErr, -0.44, 0.44); // ±25°
        for (const n of ['Neck', 'Head']) {
          this.rotateWorld(this.bone(n), new THREE.Vector3(0, 1, 0), cy / 2, w);
          this.rotateWorld(this.bone(n), left, cp / 2, w);
        }
      }
    }
    // Arms last: shoulders have moved with hips/spine.
    const orientW = w * (0.25 + 0.75 * Math.min(1, f.preshape));
    if (f.left) this.solveArm('L', f.left, w, orientW, f.heroYaw);
    if (f.right) this.solveArm('R', f.right, w, orientW, f.heroYaw);
  }
}
