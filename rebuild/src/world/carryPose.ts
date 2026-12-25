// Drive37 P02 — carry pose: grass bundle (head/shoulder) + parcel
// (fragile/normal/heavy). Pure math, zero imports: integrator copies
// this file to rebuild/src/world/carryPose.ts unchanged.
//
// Why: Ratin Drive35 verdict — picking up / carrying objects "shit",
// nothing realistic. Audit of shipped code (2026-12-22):
//  - Grass carriers: bundle parented to the person GROUP at a fixed
//    offset (head 0,1.58,0 / shoulder .30,1.40,-.05), NO hand ever
//    touches it, no lean, Walk_Carry_Loop box-carry arms under a
//    head load. The bundle floats; the body doesn't know it's loaded.
//  - Hero parcel: two-bone IK hands exist (main.ts b5CarryPose) but
//    wrist orientation is whatever the clip left (palm normal
//    uncontrolled — same disease as the 84° full-lock palm), parcel
//    is glued to hand-midpoint+.08 (no inertia), no lean-back, no
//    grip re-adjust, normal 12 kg parcel still sprintable at 4.6 m/s.
// This module owns the POSE TARGETS only (character-local space:
// +X = character's left, +Y up, +Z forward — hero faces +Z, main.ts
// b5 targets z≈+.29). Bone solving stays with the existing two-bone
// IK (assets.ts twoBone / main.ts b5TwoBone); wrist orientation uses
// the assets.ts alignDir pattern with FINGER_LOCAL. Snapshot/restore
// discipline (clock-spin) is the integrator's, spelled out in
// INTEGRATION.md. No finger bones on any rig: palm placement +
// finger DIRECTION is the grip read, never claimed as finger curl.
//
// Reach contract: shoulders (±.18, 1.33, 0), arm reach .54 m
// (main.ts FK comment). Every hand target below stays ≤ .525 m from
// its shoulder across the full input sweep — asserted in the test,
// so the IK clamp (.98×reach) never silently eats the pose.

export type CarryKind =
  | 'parcel-fragile' | 'parcel-normal' | 'parcel-heavy'
  | 'grass-head' | 'grass-shoulder';

export type V3 = [number, number, number];

export interface CarryInput {
  kind: CarryKind;
  /** Ground speed m/s (signed ok; magnitude used). */
  speed: number;
  /** Gait phase rad, one full cycle = 2π = two steps. Caller owns
   *  phase integration (stride-matched); pose only reads it. */
  phase: number;
  /** Seconds since grasp-close. Drives grip re-adjust + strain. */
  carryT: number;
  /** Forward acceleration m/s² (load pitch lag). Default 0. */
  accel?: number;
  /** Yaw rate rad/s, + = turning left (load roll lag). Default 0. */
  turnRate?: number;
  /** Per-person 0..1 hash: de-syncs grip re-adjust + asymmetry so
   *  three carriers never hoist in unison. Default 0. */
  seed?: number;
}

export interface CarryPose {
  /** Hand-bone (wrist) targets, character-local. Free arm gets a
   *  swinging side target — never null, so Walk_Carry_Loop's
   *  invisible-box arms never survive under a grass load. */
  handL: V3; handR: V3;
  /** Elbow pole hints (down/back/out), character-local. */
  poleL: V3; poleR: V3;
  /** Palm normal (direction palm faces) + finger direction, unit,
   *  character-local. Feed fingerDir to alignDir(FINGER_LOCAL). */
  palmL: V3; palmR: V3; fingerL: V3; fingerR: V3;
  /** Which hands are load-bearing (free hand = balance/swing). */
  gripL: boolean; gripR: boolean;
  /** Load centre + euler [pitch, yaw, roll] rad, character-local.
   *  Parcel: box centre. Grass: bundle origin (geometry base). */
  loadPos: V3; loadEuler: V3; loadScale: number;
  /** Torso lean rad: pitch + = forward, roll + = top toward left.
   *  Apply split over Spine/Spine1/Spine2 (or spine_01..03). */
  leanPitch: number; leanRoll: number;
  /** Head counter-lean rad (keeps gaze level under load). */
  headPitch: number; headRoll: number;
  /** Pelvis drop m (soft knees under load) + lateral shift m. */
  hipDrop: number; hipShiftX: number;
  /** Gait modifiers vs unloaded: multiply authored stride/cadence. */
  strideScale: number; cadenceScale: number;
  /** Honest speed cap m/s for this load (T1-pickup §4). Exported,
   *  not enforced here — main.ts owns the cap decision. */
  speedCap: number;
  /** Free-arm swing amplitude 0..1 (0 = both hands loaded). */
  armSwing: number;
  /** Breath rate/depth multiplier vs rested idle. */
  breathScale: number;
  /** Grip re-adjust envelope 0..1 (hoist/shift every ~11 s). */
  gripAdjust: number;
  /** Fragile only: load tilt past 35° — creak/warn, never drop. */
  tiltWarn: boolean;
}

interface Spec {
  handL: V3; handR: V3; load: V3; scale: number;
  leanPitch: number; leanRoll: number; hipDrop: number; hipShiftX: number;
  stride: number; cadence: number; cap: number; breath: number;
  /** Load bob amplitude m at full walk + sway amplitude m. */
  bob: number; sway: number;
  /** Lift ramp seconds grasp->carrying (T1 §4/§8 bands). */
  liftS: number;
  /** Load-lag spring stiffness (rad/s-ish); softer = heavier. */
  lagK: number;
}

// Base poses. Parcel hands grip the lower side walls, palms facing
// in/up under the bottom edge (cradle), fingers forward under the
// box. Fragile rides higher + level, heavy lower + tighter to belly.
// Grass-head: right hand steadies the bundle side at head height,
// left arm free. Grass-shoulder: left palm presses down on the
// stalks over the left shoulder, right arm free for balance.
// Drive78 lane08: parcel hand x MUST track the scaled box wall
// (parcelMesh .34 wide x loadScale, main.ts kindScale == scale
// below): halfW = .17*scale, wrist = halfW+.008 so the palm
// centre (wrist + .03-.05 along fingerDir, x-comp ~-.15) lands
// on the side wall. Fixed x (.15/.17/.17) buried the palm
// inside the box: fragile -10mm, normal -7mm, heavy -32mm
// (scale 1.18 wall at .201, hands still at .17) — hands visibly
// clipped into the heavy parcel. Reach stays <=.50m (test).
const SPEC: Record<CarryKind, Spec> = {
  'parcel-fragile': {
    handL: [.164, .96, .27], handR: [-.164, .96, .27],
    load: [0, 1.06, .28], scale: .92,
    leanPitch: -.02, leanRoll: 0, hipDrop: .010, hipShiftX: 0,
    stride: .85, cadence: .92, cap: 3.6, breath: 1.15,
    bob: .012, sway: .006, liftS: .7, lagK: 320 },
  'parcel-normal': {
    handL: [.178, .92, .28], handR: [-.178, .92, .28],
    load: [0, 1.02, .29], scale: 1,
    leanPitch: -.035, leanRoll: 0, hipDrop: .020, hipShiftX: 0,
    stride: .78, cadence: .88, cap: 2.8, breath: 1.35,
    bob: .016, sway: .009, liftS: .9, lagK: 240 },
  'parcel-heavy': {
    handL: [.209, .91, .25], handR: [-.209, .91, .25],
    load: [0, 1.01, .26], scale: 1.18,
    leanPitch: -.07, leanRoll: 0, hipDrop: .035, hipShiftX: 0,
    stride: .62, cadence: .80, cap: 1.4, breath: 1.7,
    bob: .020, sway: .013, liftS: 1.3, lagK: 160 },
  'grass-head': {
    handL: [.24, .84, 0], handR: [-.21, 1.60, .03],
    load: [0, 1.60, 0], scale: 1,
    leanPitch: .03, leanRoll: .025, hipDrop: .022, hipShiftX: .012,
    stride: .68, cadence: .86, cap: 1.25, breath: 1.45,
    bob: .014, sway: .010, liftS: 1.2, lagK: 190 },
  'grass-shoulder': {
    handL: [.29, 1.56, .05], handR: [-.25, .84, 0],
    load: [.30, 1.40, -.02], scale: 1,
    leanPitch: .02, leanRoll: -.085, hipDrop: .026, hipShiftX: -.030,
    stride: .66, cadence: .84, cap: 1.25, breath: 1.5,
    bob: .016, sway: .012, liftS: 1.2, lagK: 190 },
};

const clamp = (v: number, a: number, b: number) =>
  Math.max(a, Math.min(b, Number.isFinite(v) ? v : 0));
const unit = (v: V3): V3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};

/** Smooth 0..1 envelope: grip re-adjust hoist every ~11 s (seed
 *  offsets the period 9.5–12.5 s), 0.9 s long, never in the first
 *  4 s (just grasped — hands are already seated). */
export function gripAdjustAt(carryT: number, seed = 0): number {
  if (!(carryT > 4)) return 0;
  const period = 9.5 + clamp(seed, 0, 1) * 3;
  const t = (carryT - 4) % period;
  if (t > .9) return 0;
  const k = t / .9;
  return Math.sin(k * Math.PI) ** 2; // ease in/out, peak mid-hoist
}

/** Carry weight ramp: grasp-close -> full carry pose. Heavier =
 *  slower (T1 §8: faster reads weightless). Release is faster than
 *  lift but never a snap: 0.45 s. Returns new weight 0..1. */
export function carryWeightStep(w: number, want: 0 | 1,
                                kind: CarryKind, dt: number): number {
  const dur = want ? SPEC[kind].liftS : .45;
  const step = clamp(dt, 0, .1) / dur;
  return clamp(w + (want ? step : -step), 0, 1);
}

/** Smoothstep blend for applying pose weight to IK (no 0->1 pop). */
export const carryBlend = (w: number) => {
  const k = clamp(w, 0, 1); return k * k * (3 - 2 * k);
};

export function carryPose(inp: CarryInput): CarryPose {
  const s = SPEC[inp.kind];
  const grass = inp.kind.startsWith('grass');
  const speed = Math.abs(clamp(inp.speed, -6, 6));
  const phase = Number.isFinite(inp.phase) ? inp.phase : 0;
  const accel = clamp(inp.accel ?? 0, -6, 6);
  const turn = clamp(inp.turnRate ?? 0, -3, 3);
  const seed = clamp(inp.seed ?? 0, 0, 1);
  // Gait coupling 0 at standstill -> 1 at this load's walk speed.
  const gait = clamp(speed / Math.max(.6, s.cap), 0, 1);
  const adjust = gripAdjustAt(inp.carryT, seed);
  // Load bob: two per gait cycle (one per step), damped vs pelvis —
  // the load lags the body, it is not welded to it. Sway: one per
  // cycle toward the stance side. Hands + load move TOGETHER (grip
  // contact is invariant); only the free arm swings against phase.
  // Drive49 w05b: -(1-cos2phase)/2 (= -sin²phase), NOT -|sin phase|.
  // Same range/extrema (0 at phase 0,π; -bob at π/2,3π/2) and same
  // peak slope (bob/rad), but derivative-continuous: |sin| cusped at
  // each footfall, reversing hand/load vertical velocity instantly
  // (jump 2*bob = 24–40 mm/rad) — the parcel ticked every step.
  const bobY = -(1 - Math.cos(2 * phase)) / 2 * s.bob * gait
    + adjust * .025;                       // hoist during re-adjust
  const swayX = Math.sin(phase) * s.sway * gait
    + adjust * (seed > .5 ? .012 : -.012); // shift across the palms
  const swingZ = Math.sin(phase) * .16 * gait; // free-arm swing m
  // Drive49 w13: (1-cos2phase)/2 (= sin²phase), NOT |sin phase| —
  // same fix as w05b bobY, for the two terms it left out: free-arm
  // lift (.01) and hipDrop gait term (.008). Same range/extrema
  // (0 at phase 0,π; full at π/2,3π/2) and same peak slope
  // (amp/rad), but derivative-continuous: |sin| cusped at each
  // footfall, reversing slope -amp -> +amp in zero phase (jump
  // 20 mm/rad free hand, 16 mm/rad pelvis) — hand/pelvis ticked
  // every step even after the load bob was smoothed.
  const stepLift = (1 - Math.cos(2 * phase)) / 2 * gait;
  // Asymmetry: hands never mirror-identical (mannequin read).
  const asym = .005 + seed * .004;

  const handL: V3 = [...s.handL], handR: V3 = [...s.handR];
  const gripL = !grass || inp.kind === 'grass-shoulder';
  const gripR = !grass || inp.kind === 'grass-head';
  if (gripL) { handL[0] += swayX; handL[1] += bobY + asym; }
  else { handL[2] += swingZ; handL[1] += stepLift * .01; }
  if (gripR) { handR[0] += swayX; handR[1] += bobY - asym; }
  else { handR[2] -= swingZ; handR[1] += stepLift * .01; }
  // Balance arm reaches slightly out under a shoulder/head load.
  if (grass) (gripL ? handR : handL)[0] += gripL ? -.03 * gait : .03 * gait;

  // Load tilt from inertia: accel pitches it back, turning rolls it
  // out. Fragile tilt is capped (carrier protects it) + warned.
  let tiltP = clamp(-accel * .045, -.30, .30)
    + (grass ? .02 : 0) + Math.sin(phase * 2) * .012 * gait;
  let tiltR = clamp(turn * speed * .03, -.25, .25)
    + Math.sin(phase) * .018 * gait
    + (inp.kind === 'grass-head' ? .08
      : inp.kind === 'grass-shoulder' ? .55 : 0);
  const tiltWarn = inp.kind === 'parcel-fragile'
    && Math.hypot(tiltP, tiltR) > .35; // pre-cap tilt ~20°+: carrier is losing it
  if (inp.kind === 'parcel-fragile') {
    tiltP = clamp(tiltP, -.45, .45); tiltR = clamp(tiltR, -.45, .45);
  }

  const loadPos: V3 = [s.load[0] + swayX, s.load[1] + bobY, s.load[2]];
  // Strain: past 30 s of heavy/grass carry, pace + breath decay
  // (T1 §4) — pose-level only; prompt/put-down is main.ts UX.
  const strain = clamp((inp.carryT - 30) / 30, 0, 1)
    * (inp.kind === 'parcel-fragile' ? .3 : 1);

  return {
    handL, handR,
    poleL: [.58, .48, -.32], poleR: [-.58, .48, -.32],
    // Parcel cradle: palms in/up under the box, fingers forward.
    // Grass-head: right palm presses bundle toward centre (+X),
    // fingers up the stalks. Grass-shoulder: left palm down on
    // stalks, fingers forward. Free hand: palm to thigh, fingers
    // down — a hanging arm, not a carry arm missing its box.
    palmL: unit(inp.kind === 'grass-shoulder' ? [.15, -1, .1]
      : gripL ? [-.75, .65, 0] : [-1, -.15, 0]),
    palmR: unit(inp.kind === 'grass-head' ? [1, .1, .05]
      : gripR ? [.75, .65, 0] : [1, -.15, 0]),
    fingerL: unit(inp.kind === 'grass-shoulder' ? [.1, -.25, 1]
      : gripL ? [-.15, -.1, 1] : [0, -1, .12]),
    fingerR: unit(inp.kind === 'grass-head' ? [-.1, 1, .15]
      : gripR ? [.15, -.1, 1] : [0, -1, .12]),
    gripL, gripR,
    loadPos, loadEuler: [tiltP, 0, tiltR], loadScale: s.scale,
    leanPitch: s.leanPitch + gait * .015,
    leanRoll: s.leanRoll + Math.sin(phase) * .012 * gait,
    headPitch: -s.leanPitch * .7,
    headRoll: -s.leanRoll * .65,
    hipDrop: s.hipDrop * (0.6 + 0.4 * gait)
      + stepLift * .008,
    hipShiftX: s.hipShiftX,
    strideScale: s.stride * (1 - .08 * strain),
    cadenceScale: s.cadence * (1 - .06 * strain),
    speedCap: s.cap * (1 - .15 * strain),
    armSwing: grass ? .85 : 0,
    breathScale: s.breath + strain * .35 + gait * .2,
    gripAdjust: adjust,
    tiltWarn,
  };
}

/** Load inertia: critically-damped-ish spring on load position so
 *  the parcel/bundle lags root motion 40–80 ms instead of welding
 *  to the hands (T1 §4). Hands stay on the grips — caller feeds
 *  pose.loadPos through here and offsets hand targets by the same
 *  delta, OR (cheaper, shipped-parcel style) keeps hands exact and
 *  lets only the load lag ≤ 3 cm. State is caller-owned. */
export class LoadLag {
  private p: V3 | null = null; private v: V3 = [0, 0, 0];
  step(target: V3, kind: CarryKind, dt: number): V3 {
    const d = clamp(dt, 0, .05);
    if (!this.p || d === 0) { this.p = [...target]; return [...target]; }
    const k = SPEC[kind].lagK, c = 2 * Math.sqrt(k) * .92;
    for (let i = 0; i < 3; i++) {
      const a = k * (target[i] - this.p[i]) - c * this.v[i];
      this.v[i] += a * d; this.p[i] += this.v[i] * d;
      // Hard cap: lag never opens a visible air gap at the grip.
      const off = this.p[i] - target[i];
      if (Math.abs(off) > .03) this.p[i] = target[i] + Math.sign(off) * .03;
    }
    return [...this.p];
  }
  reset() { this.p = null; this.v = [0, 0, 0]; }
}

/** Deep copy (arrays cloned) — snapshot discipline for the
 *  put-down re-grip: the pose actually applied when E is pressed
 *  must not alias a later frame's pose arrays. */
export function cloneCarryPose(p: CarryPose): CarryPose {
  return { ...p,
    handL: [...p.handL], handR: [...p.handR],
    poleL: [...p.poleL], poleR: [...p.poleR],
    palmL: [...p.palmL], palmR: [...p.palmR],
    fingerL: [...p.fingerL], fingerR: [...p.fingerR],
    loadPos: [...p.loadPos], loadEuler: [...p.loadEuler] };
}

/** Drive43 w02: blend two pose TARGETS (not the IK weight —
 *  ramping weight blends from the clip pose and detaches the
 *  hands). Vectors/scalars lerp, palm/finger dirs re-normalise,
 *  booleans/flags come from `to`. Endpoints are exact copies.
 *  Caller supplies the eased t (pickup.ts handoffEase). Used for
 *  lift->carry hoist and carry->put-down re-grip, where the P01
 *  lift-end pose and the steady carry pose sit up to 354mm apart
 *  (fragile) and used to switch in one frame. */
export function blendCarryPose(from: CarryPose, to: CarryPose,
                               t: number): CarryPose {
  const k = clamp(t, 0, 1);
  if (k <= 0) return { ...cloneCarryPose(from),
    gripL: to.gripL, gripR: to.gripR, tiltWarn: to.tiltWarn };
  if (k >= 1) return cloneCarryPose(to);
  const lv = (a: V3, b: V3): V3 => [a[0] + (b[0] - a[0]) * k,
    a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  const lu = (a: V3, b: V3): V3 => unit(lv(a, b));
  const ls = (a: number, b: number) => a + (b - a) * k;
  return {
    handL: lv(from.handL, to.handL), handR: lv(from.handR, to.handR),
    poleL: lv(from.poleL, to.poleL), poleR: lv(from.poleR, to.poleR),
    palmL: lu(from.palmL, to.palmL), palmR: lu(from.palmR, to.palmR),
    fingerL: lu(from.fingerL, to.fingerL),
    fingerR: lu(from.fingerR, to.fingerR),
    gripL: to.gripL, gripR: to.gripR,
    loadPos: lv(from.loadPos, to.loadPos),
    loadEuler: lv(from.loadEuler, to.loadEuler),
    loadScale: ls(from.loadScale, to.loadScale),
    leanPitch: ls(from.leanPitch, to.leanPitch),
    leanRoll: ls(from.leanRoll, to.leanRoll),
    headPitch: ls(from.headPitch, to.headPitch),
    headRoll: ls(from.headRoll, to.headRoll),
    hipDrop: ls(from.hipDrop, to.hipDrop),
    hipShiftX: ls(from.hipShiftX, to.hipShiftX),
    strideScale: ls(from.strideScale, to.strideScale),
    cadenceScale: ls(from.cadenceScale, to.cadenceScale),
    speedCap: ls(from.speedCap, to.speedCap),
    armSwing: ls(from.armSwing, to.armSwing),
    breathScale: ls(from.breathScale, to.breathScale),
    gripAdjust: ls(from.gripAdjust, to.gripAdjust),
    tiltWarn: to.tiltWarn,
  };
}

/** Drive43 w02: the P01 lift-end pose expressed as a CarryPose, so
 *  the handoff blend starts exactly where the lift left the hands
 *  (wrist targets of the carry grips; free hand at its rest grip).
 *  Inherits poles/gait scalars from the steady `base` pose; load
 *  level (no tilt), lean/hip from the lift-end spine/squat so the
 *  torso does not snap upright when setCarry takes over. */
export interface GripPoseInput {
  handL: V3; handR: V3; palmL: V3; palmR: V3;
  fingerL: V3; fingerR: V3; loadPos: V3;
  leanPitch: number; hipDrop: number;
}
export function gripCarryPose(base: CarryPose,
                              g: GripPoseInput): CarryPose {
  return { ...cloneCarryPose(base),
    handL: [...g.handL], handR: [...g.handR],
    palmL: unit(g.palmL), palmR: unit(g.palmR),
    fingerL: unit(g.fingerL), fingerR: unit(g.fingerR),
    loadPos: [...g.loadPos], loadEuler: [0, 0, 0],
    leanPitch: g.leanPitch, leanRoll: 0,
    headPitch: -g.leanPitch * .7, headRoll: 0,
    hipDrop: g.hipDrop, hipShiftX: 0,
    gripAdjust: 0, tiltWarn: false };
}

/** Mirror a pose left<->right (X flip). Needed if the integrator's
 *  bone probe shows the NPC rig's hand_l sits at group-local -X
 *  (assets.ts prep() rotates the model π: nose -Z -> forward +Z,
 *  which also flips anatomical left in group space; hero Mixamo
 *  Left is +X, verified). Probe first, mirror only if measured. */
export function mirrorCarryPose(p: CarryPose): CarryPose {
  const mx = (v: V3): V3 => [-v[0], v[1], v[2]];
  return { ...p,
    handL: mx(p.handR), handR: mx(p.handL),
    poleL: mx(p.poleR), poleR: mx(p.poleL),
    palmL: mx(p.palmR), palmR: mx(p.palmL),
    fingerL: mx(p.fingerR), fingerR: mx(p.fingerL),
    gripL: p.gripR, gripR: p.gripL,
    loadPos: mx(p.loadPos),
    loadEuler: [p.loadEuler[0], -p.loadEuler[1], -p.loadEuler[2]],
    leanRoll: -p.leanRoll, headRoll: -p.headRoll,
    hipShiftX: -p.hipShiftX };
}
