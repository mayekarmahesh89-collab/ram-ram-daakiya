// Drive37 P01 — pickup-object hand IK core (T1-pickup-objects.md).
// Pure math/state, no three.js import: unit-testable with
// `node --experimental-strip-types pickup.test.ts`, and the three.js
// adapter (pickupHandIk.ts) is a thin bone-writing shell over this.
//
// Root disease this fixes (Ratin Drive35: picking up objects "shit"):
// tryParcel() in main.ts flips `carrying=true` instantly at up to
// 3.2 m — no world object, no reach, no grasp — and b5CarryPose()
// two-bone-aims the wrists but NEVER orients the hands, so palm roll
// is whatever the clip left (same family as the 84° full-lock palm).
// Here: object exists in the world, hands reach a grip FRAME
// (palm centre + palm-facing direction + finger direction), the hand
// bone gets a full-frame quaternion (roll solved, not inherited),
// and the object only attaches after grasp-close completes.
//
// Hero rig facts MEASURED on shipped public/assets/hero.glb
// (2026-12-22, bind pose + skin weights, not assumed):
//   22 skin joints, NO finger/thumb bones -> true finger curl is
//   impossible on this hero (T1 §0). Palm orientation + wrist angle
//   carry the read; hand-shape variants (§0b) are a separate asset
//   task and are NOT faked here.
//   Upper arm 0.271 m, forearm 0.273 m (bone translations).
//   Shoulders (±0.181, 1.329, 0) in hero-local bind pose.
//   Hand verts (weight>0.5): centroid ~53 mm along local +Y from the
//   wrist, fingertips ~95 mm. FINGER_LOCAL below matches assets.ts.
//   Palm thickness axis (smallest PCA axis of hand verts) is lateral
//   in bind pose (palms facing thighs): PALM_LOCAL_L/R below are
//   that axis signed toward the thigh. SIGN ASSUMPTION: palms face
//   thighs in bind pose (standard). If the first Chrome capture
//   shows palms flipped 180°, flip both signs — one constant, the
//   solver/measurement stay correct. Capture must confirm; headless
//   cannot (T1 §10).
//   PALM_OFFSET 0.050 m (wrist->palm centre along finger axis, from
//   the measured centroid). NOTE assets.ts seated IK uses 0.03 for
//   its contactErr; the two disagree — seated grip points were
//   authored around 0.03, do not blindly unify. Capture-check both.

export type Vec3 = [number, number, number];
export type Quat = [number, number, number, number]; // x,y,z,w

export const UPPER_ARM_M = 0.271;
export const FOREARM_M = 0.273;
export const ARM_REACH_M = UPPER_ARM_M + FOREARM_M; // 0.544
// T1 §2 target <=0.85, step closer rather than stretch. Hard cap
// 0.90: hero arm is short (0.544 m vs 1.329 m shoulder) so a ground
// class-C lift needs a DEEP squat (shoulder <=~0.58 m, hips drop
// ~0.4 m) even at 0.90 — spine pitch alone cannot get the palm to
// a ground grip (measured in tests). At 0.90 the elbow still holds
// ~50deg of bend; beyond it the arm reads hyperextended.
export const MAX_REACH_FRAC = 0.9;
export const SOFT_REACH_FRAC = 0.85;
export const PALM_OFFSET_M = 0.05;
export const FINGER_LOCAL: Vec3 = norm([0, 0.9, -0.43]); // assets.ts, measured
export const PALM_LOCAL_L: Vec3 = norm([-0.32, -0.659, -0.68]);
export const PALM_LOCAL_R: Vec3 = norm([0.552, -0.563, -0.615]);

// ---------- vec/quat helpers (allocation-light, plain arrays) ----------
export function norm(v: Vec3): Vec3 {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}
export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 =>
  [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
export const dist = (a: Vec3, b: Vec3) => len(sub(a, b));
export const lerp3 = (a: Vec3, b: Vec3, t: number): Vec3 =>
  [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const clamp = (x: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, x));
export const angleDeg = (a: Vec3, b: Vec3) =>
  Math.acos(clamp(dot(norm(a), norm(b)), -1, 1)) * 180 / Math.PI;

// Drive43 w02: angle helpers. Heading accumulates unbounded and the
// resting parcel yaw is a fixed world yaw; lerping between them
// unwrapped spun the parcel up to a full turn during lift/lower
// (rest 3.0 rad, heading -3.0 rad = +16deg of real turn, lerped as
// -344deg). Always take the shortest arc.
export const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export const lerpAngle = (a: number, b: number, t: number) =>
  a + wrapAngle(b - a) * clamp(t, 0, 1);

// Drive43 w02: lift<->carry handoff duration + ease. The P01 lift
// ends at the class carry centre/grips; steady carry (carryPose.ts)
// sits elsewhere — fragile 354mm away. Blending the pose TARGETS
// over 0.45s with a smoothstep (zero end derivatives, so the first
// and last frames move ~0.4% of the delta) replaces the one-frame
// teleport at both handoffs. Same ease drives lift/lower parcel
// centre, yaw and grips: reachEase (easeOutQuart, derivative 4 at
// t=0) moved 15% of the whole lift in frame one.
export const HANDOFF_S = 0.45;
export const handoffEase = (t: number) => {
  const k = clamp(t, 0, 1); return k * k * (3 - 2 * k);
};

// Drive44 w04: pickup clock clamp. Frame dt reaches the pickup
// sequence unclamped beyond the global 0.1s cap (and 0.5s under
// ?auto fast-forward): one rendered frame then advanced lift by
// 0.5/0.75 of its whole arc (parcel delta ~570mm, class B) and the
// hoist blend 0->1 in a single frame — capture found no 0.3-0.7
// mid-lift/carryW phase because at that dt it does not exist.
// Substepping cannot fix a RENDERED delta; only advancing the
// pickup clock by at most 1/30s per rendered frame bounds it.
// Cost: below 30fps (or under ?auto) pickup plays in slight
// slow-motion instead of teleporting — the right trade for a
// grasp the player is watching. 30/60fps play is unchanged.
export const PICKUP_MAX_DT_S = 1 / 30;
export const pickupDt = (dt: number) =>
  Number.isFinite(dt) ? clamp(dt, 0, PICKUP_MAX_DT_S) : 0;

export function quatFromMat3(m: [Vec3, Vec3, Vec3]): Quat {
  // m = columns. Standard trace branch method.
  const [x, y, z] = m;
  const t = x[0] + y[1] + z[2];
  let q: Quat;
  if (t > 0) {
    const s = Math.sqrt(t + 1) * 2;
    q = [(y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s, s / 4];
  } else if (x[0] > y[1] && x[0] > z[2]) {
    const s = Math.sqrt(1 + x[0] - y[1] - z[2]) * 2;
    q = [s / 4, (x[1] + y[0]) / s, (x[2] + z[0]) / s, (y[2] - z[1]) / s];
  } else if (y[1] > z[2]) {
    const s = Math.sqrt(1 + y[1] - x[0] - z[2]) * 2;
    q = [(x[1] + y[0]) / s, s / 4, (y[2] + z[1]) / s, (z[0] - x[2]) / s];
  } else {
    const s = Math.sqrt(1 + z[2] - x[0] - y[1]) * 2;
    q = [(x[2] + z[0]) / s, (y[2] + z[1]) / s, s / 4, (x[1] - y[0]) / s];
  }
  const l = Math.hypot(...q) || 1;
  return [q[0] / l, q[1] / l, q[2] / l, q[3] / l];
}
export function quatRotate(q: Quat, v: Vec3): Vec3 {
  const [x, y, z, w] = q;
  const uv = cross([x, y, z], v);
  const uuv = cross([x, y, z], uv);
  return add(v, add(scale(uv, 2 * w), scale(uuv, 2)));
}
export const quatMul = (a: Quat, b: Quat): Quat => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
export const quatInv = (q: Quat): Quat => [-q[0], -q[1], -q[2], q[3]]; // unit quats

// Orthonormal basis [side, finger, palm-ish] from finger+palm dirs.
// Gram-Schmidt: palm is re-orthogonalised against finger (the
// measured local palm axis is ~30° off perpendicular — curled hand
// mesh — so this step is load-bearing, not cosmetic).
function basis(finger: Vec3, palm: Vec3): [Vec3, Vec3, Vec3] {
  // Symmetric orthogonalisation: the measured local palm axis sits
  // ~15-18deg off perpendicular to the finger axis (curled hand
  // mesh), so finger-exact Gram-Schmidt dumps all of that error on
  // the palm (measured 14-17.5deg — over the T1 15deg gate on the
  // left hand). Rotating both halfway splits it: palm and finger
  // each land ~7-9deg off, both inside gate. Grip frames authored
  // perpendicular are unaffected.
  let f = norm(finger), p = norm(palm);
  const theta = Math.acos(clamp(dot(f, p), -1, 1));
  const half = (theta - Math.PI / 2) / 2;
  if (Math.abs(half) > 1e-6) {
    const axis = norm(cross(f, p));
    const rot = (v: Vec3, a: number): Vec3 => {
      const c = Math.cos(a), s = Math.sin(a);
      return add(add(scale(v, c), scale(cross(axis, v), s)),
                 scale(axis, dot(axis, v) * (1 - c)));
    };
    f = rot(f, half); p = rot(p, -half);
  }
  return [cross(f, p), f, p];
}

// Desired hand-bone WORLD quaternion so the palm faces grip.palmDir
// and fingers point grip.fingerDir. Full frame: roll is solved.
// (assets.ts alignDir only aligns the finger axis and preserves
// clip roll — that is exactly how a palm ends up 84° wrong while a
// position error reads ~0.)
export function handQuatForGrip(grip: GripFrame, side: 'L' | 'R'): Quat {
  const local = basis(FINGER_LOCAL, side === 'L' ? PALM_LOCAL_L : PALM_LOCAL_R);
  const world = basis(grip.fingerDir, grip.palmDir);
  // R = B_world * B_local^T ; columns of R:
  const cols = [0, 1, 2].map(i =>
    add(add(scale(world[0], local[0][i]), scale(world[1], local[1][i])),
        scale(world[2], local[2][i]))) as [Vec3, Vec3, Vec3];
  return quatFromMat3(cols);
}

// ---------- object classes (T1 §1, one parameterised system) ----------
export type PickupClass = 'A' | 'B' | 'C' | 'D';
export interface ClassSpec {
  massKg: [number, number];
  hands: 1 | 2;
  alignS: number; reachS: number; graspS: number; liftS: number;
  totalS: [number, number];      // T1 §8 input->carrying band
  carryWalkMps: number; carrySprintMps: number; // Drive126 M4 single source (m/s)
  strideFactor: number;          // T1 §4
  leanDeg: number;               // counterbalance magnitude, T1 §4
  stanceM: number;               // hero->object stance distance, T1 §2
  anticipationDipM: number;      // hip dip before lift, T1 §4
  lagMs: number;                 // object inertia lag, T1 §4
  word: string;                  // prompt mass word, never raw kg (T1 §9)
}
export const CLASSES: Record<PickupClass, ClassSpec> = {
  A: { massKg: [0.2, 2], hands: 1, alignS: 0.3, reachS: 0.35, graspS: 0.15,
       liftS: 0.42, totalS: [0.9, 1.3], carryWalkMps: 1.6, carrySprintMps: 4.6, strideFactor: 0.9,
       leanDeg: 3, stanceM: 0.42, anticipationDipM: 0.01, lagMs: 40, word: 'light' },
  B: { massKg: [2, 8], hands: 2, alignS: 0.35, reachS: 0.45, graspS: 0.16,
       liftS: 0.75, totalS: [1.4, 2.0], carryWalkMps: 1.45, carrySprintMps: 3.0, strideFactor: 0.75,
       leanDeg: 4, stanceM: 0.48, anticipationDipM: 0.03, lagMs: 60, word: 'medium' },
  C: { massKg: [8, 20], hands: 2, alignS: 0.45, reachS: 0.55, graspS: 0.2,
       liftS: 1.15, totalS: [2.0, 3.0], carryWalkMps: 1.25, carrySprintMps: 1.5, strideFactor: 0.6,
       leanDeg: 5, stanceM: 0.52, anticipationDipM: 0.05, lagMs: 80, word: 'heavy' },
  D: { massKg: [5, 15], hands: 1, alignS: 0.45, reachS: 0.55, graspS: 0.2,
       liftS: 1.25, totalS: [2.0, 3.0], carryWalkMps: 1.25, carrySprintMps: 1.5, strideFactor: 0.6,
       leanDeg: 6, stanceM: 0.5, anticipationDipM: 0.05, lagMs: 80, word: 'heavy' },
};

// Existing parcel kinds -> class (main.ts parcelKind). Fragile is a
// tilt constraint, not a mass class: fragile parcel = A + tilt cap.
export function parcelClass(kind: '' | 'fragile' | 'heavy'): PickupClass {
  return kind === 'heavy' ? 'C' : kind === 'fragile' ? 'A' : 'B';
}
export const FRAGILE_TILT_CAP_DEG = 35; // T1 §6 warning threshold

// ---------- grip frames ----------
export interface GripFrame {
  /** Palm centre contact point, world. */
  pos: Vec3;
  /** Direction the palm FACES (pressing into the object surface). */
  palmDir: Vec3;
  /** Direction fingers point along the surface. */
  fingerDir: Vec3;
  side: 'L' | 'R';
}
/** Wrist target so the palm centre lands on the grip point. */
export const wristForGrip = (g: GripFrame): Vec3 =>
  sub(g.pos, scale(norm(g.fingerDir), PALM_OFFSET_M));

const rotY = (v: Vec3, yaw: number): Vec3 => {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c];
};

// Box parcel grips. Local box axes: x = hero's left, y up,
// z AWAY from hero (forward into the scene). yaw rotates to world;
// yaw=0 is a hero facing +z toward the parcel.
// A: one-hand top grip, palm down, fingers wrap far edge (T1 §3).
// B: two side grips, palms inward, fingers under bottom edge.
// C: low side grips, palms inward, fingers under the bottom edge,
// box pressed to belly/chest. NOTE: T1 §3 cradle (palms up under
// the base) is geometrically impossible at carry height on this
// hero — shoulder 1.329 m, arm 0.544 m: a palm under a belly-height
// box sits at 97-99% of reach (measured). Side grips at chest
// height land at ~86%. Cradle only during the ground lift itself,
// transitioning to side grips as the box rises (a natural re-grip
// for heavy loads). Do not re-author cradle carry without longer
// arms; the carry-reachability test will fail it.
export function boxGrips(cls: PickupClass, centre: Vec3,
                         half: Vec3, yaw: number): GripFrame[] {
  const L = (v: Vec3) => add(centre, rotY(v, yaw));
  const D = (v: Vec3) => norm(rotY(v, yaw));
  if (cls === 'A') return [{
    side: 'R', pos: L([0, half[1], 0.01]),
    palmDir: D([0, -1, 0]), fingerDir: D([0, 0, 1]),
  }];
  if (cls === 'B') return (['L', 'R'] as const).map(side => {
    const s = side === 'L' ? 1 : -1;
    return { side, pos: L([s * half[0], -half[1] * 0.35, 0]),
             palmDir: D([-s, 0, 0]), fingerDir: D([0, -0.35, 1]) };
  });
  return (['L', 'R'] as const).map(side => {
    const s = side === 'L' ? 1 : -1;
    return { side, pos: L([s * half[0], -half[1] * 0.55, 0]),
             palmDir: D([-s, 0, 0]), fingerDir: D([0, -0.55, 1]) };
  });
}

// Ground class-C first contact: TOP-EDGE grips (tilt-first lift).
// Measured geometry: a palm on a ground box's low side grip (y~0.05)
// needs the shoulder at <=0.54 m — deeper than any squat/kneel this
// rig can pose (torso hip->shoulder 0.443 m, arm 0.544 m). Real
// heavy-box technique solves it: grip the top edge (y~0.24), tilt
// the box up onto its near edge/thigh, slide hands to the low side
// grips (boxGrips C) as it rises, then chest carry. Integrator
// interpolates grip frames topEdge -> side during FSM 'lift' while
// rotating the box; grasp-close happens on the top edge, so the
// object still never moves before contact (T1 §2).
export function topEdgeGrips(centre: Vec3, half: Vec3, yaw: number): GripFrame[] {
  const L = (v: Vec3) => add(centre, rotY(v, yaw));
  const D = (v: Vec3) => norm(rotY(v, yaw));
  return (['L', 'R'] as const).map(side => {
    const s = side === 'L' ? 1 : -1;
    return { side, pos: L([s * half[0], half[1] * 0.8, -half[2] * 0.4]),
             palmDir: D([-s, -0.35, 0]), fingerDir: D([0, -0.3, 1]) };
  });
}

// Grass/fodder bundle (D): load rests on the LEFT shoulder, left palm
// presses stalks down into the shoulder, fingers over the top (T1 §3/§6).
export function grassGrip(shoulderPos: Vec3, heroYaw: number): GripFrame {
  const fwd: Vec3 = [Math.sin(heroYaw), 0, Math.cos(heroYaw)];
  return {
    side: 'L',
    pos: add(shoulderPos, [0, 0.16, 0]),       // top of bundle on shoulder
    palmDir: [0, -1, 0],
    fingerDir: norm(add(scale(fwd, 0.8), [0, -0.25, 0])),
  };
}
// Satchel strap grip: palm in, strap across palm, thumb over (T1 §3).
export function strapGrip(strapPos: Vec3, heroYaw: number): GripFrame {
  const fwd: Vec3 = [Math.sin(heroYaw), 0, Math.cos(heroYaw)];
  const left: Vec3 = [Math.cos(heroYaw), 0, -Math.sin(heroYaw)];
  return { side: 'R', pos: strapPos, palmDir: scale(left, -1), fingerDir: fwd };
}

// P01 carry centre in hero-local space — SINGLE SOURCE (Drive43
// w02: main.ts kept a second copy of this table for the parcel
// mesh; the two could drift). Carry heights are forced by hero
// proportions (see boxGrips C note): chest-high and close, elbows
// bent. Belly-height carry (shipped b5: hands y .90 z .29 = 95%
// reach) straight-arms him. NOTE this is the LIFT-END centre, not
// the steady-carry load centre (carryPose.ts): main.ts blends
// between the two over HANDOFF_S instead of teleporting.
export function carryCentreLocal(cls: PickupClass): Vec3 {
  return cls === 'A' ? [-0.24, 0.82, 0.18]   // at side, one hand
    : cls === 'B' ? [0, 1.0, 0.27]            // chest
    : cls === 'C' ? [0, 0.97, 0.24]           // chest, pressed in
    : [0.24, 1.5, 0];                         // D shoulder
}

// Drive46 w05: parcel centre during 'lift' — eased rest->carry
// plus the FSM inertia lag, floored at the rest height. The lag
// spring is kicked negative at grasp-close (load takes up), so
// early in the lift |lag| exceeds the eased rise and the raw sum
// sank the parcel BELOW its rest centre — measured 2.0/8.7/5.4mm
// for B/C/D at 60Hz (rest y 0.26) — i.e. the box (and the transit
// grips riding its centre) clipped into the step/ground it was
// resting on before rising. Inertia may retard the rise, never
// push the parcel through its support surface: while the lag
// wins, the parcel stays on the surface and the hands take the
// load, then it lifts. Floor only when lifting UP to the carry
// centre; a rest spot above carry height descends as before.
export function liftCentre(rest: Vec3, carry: Vec3, e: number,
                           lagM: number): Vec3 {
  const p = lerp3(rest, carry, e);
  p[1] += lagM;
  if (carry[1] >= rest[1] && p[1] < rest[1]) p[1] = rest[1];
  return p;
}

/** Drive48 regrip-abort centre snapshot: abort mid-regrip enters
 *  'lower' at t=0, but regrip renders the blended steady centre
 *  (up to ~354mm from the P01 carry centre, fragile class A).
 *  Lower used to start at the P01 centre — a one-frame parcel
 *  teleport. main.ts snapshots the rendered centre on the first
 *  lower frame after regrip and passes it as `from`; normal
 *  regrip->lower ends exactly at the P01 centre, so from==carry
 *  and the curve is unchanged. e=0 returns `from` exactly. */
export function lowerCentre(carry: Vec3, rest: Vec3,
    from: Vec3 | null, e: number, lagM = 0): Vec3 {
  const p = lerp3(from ?? carry, rest, e);
  // Drive52 w05: mirror-abort lower carries the lift inertia lag
  // (tapered to 0 at rest by the FSM, see lowerLagM) — dropping
  // it snapped the centre up by |lag| (measured 31mm class C at
  // liftT 0.2). Floored at rest height like liftCentre: lag may
  // retard the put-back, never sink the box through its support.
  p[1] += lagM;
  if (lagM !== 0 && carry[1] >= rest[1] && p[1] < rest[1])
    p[1] = rest[1];
  return p;
}

/** Drive51 w03: parcel yaw during 'lower'. Normal put-down
 *  (via regrip) starts at the carried heading and lands at the
 *  rest-spot yaw. A grasp/lift ABORT enters lower at the mirror
 *  phase (Drive45 centre/grips retrace the lift), but yaw kept
 *  the normal formula: grasp abort snapped visualYaw->restYaw
 *  in one frame (up to ~180deg, hands swapping box faces), lift
 *  abort snapped the mid-lift yaw to heading (up to ~90deg at
 *  lift t=0.5, 180deg approach offset). Mirror lower retraces
 *  the lift yaw exactly: at ease e it sits where lift ease 1-e
 *  left it, landing back at the frozen visual yaw it started
 *  from — the parcel was never re-aimed, so it must not land
 *  re-aimed either. */
export function lowerYaw(heading: number, restYaw: number,
    visualYaw: number, e: number, mirrorAbort: boolean): number {
  return mirrorAbort ? lerpAngle(visualYaw, heading, 1 - e)
    : lerpAngle(heading, restYaw, e);
}

/** Drive53 w02: grasp teleport/yaw snap after a near-Dakghar
 *  delivery. The delivered parcel rests where it was put down
 *  (restHome=false) and only re-homes once the hero is >7 m from
 *  it — but Seth/Dadi sit ~5-7 m from the Dakghar step, so the
 *  hero can be back at the step, press E, and beginPickup()
 *  teleported the single parcel mesh from the delivery spot to
 *  the step in one frame (measured 4.33 m), rendered at the stale
 *  put-down yaw instead of the step's rest yaw. Fix is a spare
 *  parcel mesh doing an identity swap: while the delivered parcel
 *  rests elsewhere the spare waits on the step at the rest yaw
 *  (waitingParcelVisible), and at the E press the spare takes
 *  over the delivered spot/yaw/scale exactly (spareParcelOnPickup)
 *  while the grasped mesh takes the waiting parcel's place — no
 *  rendered parcel moves, rotates or rescales at either spot.
 *  The left-behind spare despawns >7 m away, like re-homing. */
export interface SpareParcel { pos: Vec3; yaw: number; scale: number }
export function spareParcelOnPickup(restHome: boolean, rest: Vec3,
    visualYaw: number, scale: number,
    existing: SpareParcel | null = null): SpareParcel | null {
  // Drive55 w05: restHome=true does not mean no spare is rendered.
  // After a near-Dakghar delivery + E swap, an aborted grasp
  // (stance stall withdraw) leaves restHome=true with the
  // delivered parcel still standing as the spare ~5 m away;
  // returning null on the re-press erased it in one frame, in
  // view. Preserve it exactly — it still despawns >7 m away.
  return restHome ? existing
    : { pos: [...rest], yaw: visualYaw, scale };
}
export const waitingParcelVisible = (carrying: boolean,
    mode: string | null, restHome: boolean) =>
  !carrying && mode !== 'pickup' && !restHome;

/** Drive56 w06: delivered/spare parcel despawn (and the matching
 *  re-home of the main mesh) was distance-only: cross 7 m and the
 *  parcel vanished in one frame — including walking backwards
 *  away from a doorstep delivery while looking straight at it,
 *  the natural "did it land right?" check. 7 m is well inside
 *  the chase camera's view. Now the 7 m bound only fires once
 *  the parcel is in the hero's rear hemisphere (behind the
 *  camera plane at that range); a parcel still in front is
 *  kept until 14 m, where it is small enough that the pop is
 *  negligible and cleanup is guaranteed (one spare mesh only —
 *  an unbounded keep would let a stale spare be overwritten in
 *  view by the next delivery's swap). dx/dz = parcel - hero,
 *  heading as everywhere (fwd = [sin h, cos h]). */
export const PARCEL_DESPAWN_M = 7;
export const PARCEL_DESPAWN_FAR_M = 14;
export function parcelDespawnOk(dx: number, dz: number,
    heading: number): boolean {
  const d = Math.hypot(dx, dz);
  if (!(d > PARCEL_DESPAWN_M)) return false;
  if (d > PARCEL_DESPAWN_FAR_M) return true;
  return dx * Math.sin(heading) + dz * Math.cos(heading) < 0;
}

// Carry pose grip targets in hero-local space (x left, y up, z fwd —
// NOTE main.ts b5CarryPose uses this convention via localToWorld).
// Replaces the b5 hand targets, which had no palm orientation at all.
export function carryGripsLocal(cls: PickupClass, half: Vec3): GripFrame[] {
  if (cls === 'D') return [{ side: 'L', pos: [0.24, 1.62, 0.02],
    palmDir: [0, -1, 0], fingerDir: norm([0, -0.25, 0.97]) }];
  // Hero-local +z is fwd = box-local +z (away from hero): no mirror.
  return boxGrips(cls, carryCentreLocal(cls), half, 0);
}

// Drive43 w02: grip frames ON the box during lift/lower, expressed
// in box-local offsets and rotated by the box's CURRENT yaw.
// t=0: rest grips (C: top-edge), t=1: carry grips. Interpolating
// the OFFSET (not the world position) keeps palms on the rotating
// faces: world-lerping a grip recomputed at the current yaw toward
// the carry grip cuts the chord and floats/sinks the palm by up to
// ~25mm at a 90deg approach (60mm at 180deg) mid-lift. Here the
// palm point stays on a box face for the whole transit (asserted
// via palmBoxGapM in pickup.test.ts).
export function transitGrips(cls: PickupClass, centre: Vec3,
                             half: Vec3, yaw: number,
                             t: number): GripFrame[] {
  const e = clamp(t, 0, 1);
  const rest = cls === 'C' ? topEdgeGrips([0, 0, 0], half, 0)
    : boxGrips(cls, [0, 0, 0], half, 0);
  const cc = carryCentreLocal(cls);
  const carry = carryGripsLocal(cls, half).map(g => ({
    ...g, pos: sub(g.pos, cc) }));
  const sides = [...new Set([...rest, ...carry].map(g => g.side))];
  return sides.map(side => {
    const r = rest.find(g => g.side === side);
    const c = carry.find(g => g.side === side);
    const a = r ?? c!, b = c ?? r!;
    return {
      side,
      pos: add(centre, rotY(lerp3(a.pos, b.pos, e), yaw)),
      palmDir: norm(rotY(lerp3(a.palmDir, b.palmDir, e), yaw)),
      fingerDir: norm(rotY(lerp3(a.fingerDir, b.fingerDir, e), yaw)),
    };
  });
}

// ---------- interaction gating (T1 §2/§9) ----------
export interface GateInput {
  distM: number;            // hero -> object
  facingDeg: number;        // angle hero facing vs object direction
  losClear: boolean;
  grounded: boolean;
  inVehicleOrDialogue: boolean;
  carrying: PickupClass | null;
  cls: PickupClass;
}
export interface GateResult { ok: boolean; reason: string }
export function pickupGate(g: GateInput): GateResult {
  if (g.inVehicleOrDialogue) return { ok: false, reason: '' };
  if (!g.grounded) return { ok: false, reason: '' };
  if (g.carrying && !(g.carrying === 'A' && g.cls === 'A'))
    return { ok: false, reason: 'Hands full' };
  if (g.distM > 1.1) return { ok: false, reason: 'Step closer' };
  if (Math.abs(g.facingDeg) > 60) return { ok: false, reason: 'Face it' };
  if (!g.losClear) return { ok: false, reason: 'Blocked' };
  return { ok: true, reason: '' };
}
// Drive44 w13: label = current enter binding (caller passes
// bindingLabel); default keeps the un-remapped prompt.
export const promptText = (verb: string, cls: PickupClass, label = 'E') =>
  `${label} — ${verb} (${CLASSES[cls].word})`;

// Stance point: hero stands stanceM from the object, on the hero's
// current side, facing it. Feet plant there (foot IK locks; root
// moves only via the align step — T1 §2, adapter/integrator side).
export function stancePoint(heroPos: Vec3, objectPos: Vec3,
                            cls: PickupClass): { pos: Vec3; yaw: number } {
  const away = norm([heroPos[0] - objectPos[0], 0, heroPos[2] - objectPos[2]]);
  const d = CLASSES[cls].stanceM;
  return {
    pos: [objectPos[0] + away[0] * d, heroPos[1], objectPos[2] + away[2] * d],
    yaw: Math.atan2(-away[0], -away[2]),
  };
}

// ---------- align step-in (Drive44 w17) ----------
// Was (main.ts): root moved at a constant 1.7 m/s toward stance
// and stopped dead on arrival — velocity snapped 0->1.7 on the E
// press and 1.7->0 at stance (displacement gait/footsteps read
// that as a lurch + freeze). Worse, nothing gated the FSM on
// actually reaching stance: press range is 2.6 m, stance is
// 0.42-0.52 m, and align+reach+grasp at 1.7 m/s covers at most
// ~1.63 m (class B), so a far press entered lift up to ~0.5 m
// short and the parcel flew the extra distance to the hands.
// Now: an acceleration-limited step-in (braking curve
// v = sqrt(2*a*d), so it decelerates into stance and arrives at
// ~0 speed in finite time, never overshoots from rest), seeded
// with the hero's current foot velocity so pressing E mid-walk
// does not snap either, plus a stance gate: the FSM is held in
// align/regrip (pose progress tied to approach fraction, see
// PickupFSM.update gate) until the root is at stance, slow, and
// facing the parcel. Reach/grasp then settle the last <=2.5 cm
// while decelerating to a plant. Cost: a far (2.6 m) press now
// honestly walks in (~1.7 s class B) before reaching, instead
// of lifting from half a metre short.
export const STEP_IN_MAX_MPS = 1.7;      // walk pace, as before
export const STEP_IN_ACCEL_MPS2 = 4;     // 0->1.7 in ~0.43 s
export const STEP_IN_GATE_M = 0.025;     // stance error to open gate
export const STEP_IN_GATE_MPS = 0.5;     // ...and root speed (planting)
export const ALIGN_TURN_MAX_RADPS = 3;   // as before, now ramped
export const ALIGN_TURN_ACCEL_RADPS2 = 12;
export const ALIGN_GATE_RAD = 0.12;      // ~7deg facing error
export const ALIGN_GATE_RADPS = 0.6;

export class StepIn {
  vx = 0; vz = 0;
  reset(vx = 0, vz = 0) { this.vx = vx; this.vz = vz; }
  get speed() { return Math.hypot(this.vx, this.vz); }
  /** Advance (x,z) toward (tx,tz) by dt (pickupDt-clamped by the
   *  caller); returns the new position. Substepped <=1/120 s so
   *  the braking curve is tracked tightly at any frame dt. */
  step(x: number, z: number, tx: number, tz: number, dt: number):
      { x: number; z: number } {
    if (!(dt > 0)) return { x, z };
    const n = Math.max(1, Math.min(16, Math.ceil(dt * 120)));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      const dx = tx - x, dz = tz - z;
      const d = Math.hypot(dx, dz);
      if (d < 0.001 && this.speed < 0.05) { // settled: exact plant
        this.vx = 0; this.vz = 0; return { x: tx, z: tz };
      }
      // Braking curve minus one substep of decel: tracking the
      // raw curve with an accel cap equal to its own slope lags
      // a hair above it and overshoots stance by ~7 mm.
      const want = d > 1e-9
        ? Math.min(STEP_IN_MAX_MPS, Math.max(0,
            Math.sqrt(2 * STEP_IN_ACCEL_MPS2 * d)
            - STEP_IN_ACCEL_MPS2 * h)) : 0;
      const wvx = d > 1e-9 ? dx / d * want : 0;
      const wvz = d > 1e-9 ? dz / d * want : 0;
      const dvx = wvx - this.vx, dvz = wvz - this.vz;
      const dv = Math.hypot(dvx, dvz), cap = STEP_IN_ACCEL_MPS2 * h;
      if (dv > cap) { this.vx += dvx / dv * cap; this.vz += dvz / dv * cap; }
      else { this.vx = wvx; this.vz = wvz; }
      x += this.vx * h; z += this.vz * h;
    }
    return { x, z };
  }
}

/** Heading counterpart: yaw rate ramps (was an instant 3 rad/s
 *  clamp, snapping on and off) and brakes into the stance yaw. */
export class AlignTurn {
  rate = 0;
  reset(rate = 0) { this.rate = rate; }
  /** Advance toward signed yaw error dy; returns heading delta. */
  step(dy: number, dt: number): number {
    if (!(dt > 0)) return 0;
    const n = Math.max(1, Math.min(16, Math.ceil(dt * 120)));
    const h = dt / n;
    let moved = 0, err = dy;
    for (let i = 0; i < n; i++) {
      const want = Math.sign(err) * Math.min(ALIGN_TURN_MAX_RADPS,
        Math.sqrt(2 * ALIGN_TURN_ACCEL_RADPS2 * Math.abs(err)));
      const cap = ALIGN_TURN_ACCEL_RADPS2 * h;
      this.rate += clamp(want - this.rate, -cap, cap);
      const dth = this.rate * h;
      moved += dth; err -= dth;
    }
    return moved;
  }
}

/** Stance gate: root at stance, planting (slow), facing parcel.
 *  All three — passing through stance at speed (seeded sprint
 *  overshoot) or still turned away must not open reach/lower. */
export const stanceGateOpen = (distM: number, speedMps: number,
    yawErrRad: number, yawRateRadps: number) =>
  distM <= STEP_IN_GATE_M && speedMps <= STEP_IN_GATE_MPS
  && Math.abs(yawErrRad) <= ALIGN_GATE_RAD
  && Math.abs(yawRateRadps) <= ALIGN_GATE_RADPS;

/** Drive52 w09: stance-gate stall bound. The gate above can be
 *  unsatisfiable: stance inside a wall (press from inside the
 *  Dakghar, LOS through the door gap, stance in dakghar:wall-1,
 *  pen .215) or inside a parked gaadi's footprint (park on the
 *  door/parcel point, stand 2.2 m off, E prompt legal — LOS does
 *  not count vehicles). Step-in pushes in, hero resolve pushes
 *  back out, FSM holds in align/regrip forever: foot input locked,
 *  E consumed, T/Q/1-6 gated mid-grasp — a softlock until reload.
 *  Dialogue staging got its stall bound in Drive51 w12; this is
 *  the same law for the grasp. Score folds yaw excess into metres
 *  so a pure turn-in-place counts as progress. The 1.6 s window
 *  clears a seeded away-momentum press (2.2 m/s away, decel
 *  4 m/s^2, back past best score in ~1.1 s); the 6 s held cap
 *  bounds pathological creep (tiny gains resetting the stall
 *  clock) — a legit far press opens the gate in ~2.5 s sim time.
 *  Caller feeds pickupDt-clamped dt, so low-fps slow-motion
 *  stretches both bounds with the grasp itself. */
export const STANCE_STALL_S = 1.6;    // s without >2 cm score gain
export const STANCE_HOLD_MAX_S = 6;   // s gate-held, hard cap
export class StanceStallWatch {
  private best = Infinity;
  private stall = 0;
  private held = 0;
  reset() { this.best = Infinity; this.stall = 0; this.held = 0; }
  /** True = abort the grasp now (stance unreachable). */
  update(dt: number, distM: number, yawErrRad: number,
      gateOpen: boolean): boolean {
    if (gateOpen || !(dt > 0)) { if (gateOpen) this.reset(); return false; }
    this.held += dt;
    const score = distM
      + .5 * Math.max(0, Math.abs(yawErrRad) - ALIGN_GATE_RAD);
    if (score < this.best - .02) { this.best = score; this.stall = 0; }
    else this.stall += dt;
    return this.stall >= STANCE_STALL_S || this.held >= STANCE_HOLD_MAX_S;
  }
}

// Spine/hip participation by grip height above ground (T1 §2).
export function spinePitchDeg(gripHeightM: number): number {
  // Drive67 lane02: smoothstep-blend the band edges. The old
  // step law jumped 24deg at grip .85 (32 -> 8) and 26deg at
  // .45 (58 -> 32): two parcels 2mm apart in rest height got
  // visibly different bends, and put-down onto a crate near a
  // threshold snapped the trunk. Anchors kept (<=.38: 58
  // ground squat/hinge, T1 45-60 measured necessary; .52-.78:
  // 32 knee-height hinge; >=.92: 8 waist pitch); blends are
  // +-0.07m around the old thresholds, monotone, C1 at joins.
  const blend = (x: number, a: number, b: number) => {
    const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  if (gripHeightM < 0.52)
    return 58 - 26 * blend(gripHeightM, 0.38, 0.52);
  return 32 - 24 * blend(gripHeightM, 0.78, 0.92);
}

// ---------- two-bone IK ----------
export interface TwoBoneResult {
  elbow: Vec3; wrist: Vec3; reachFrac: number; clamped: boolean;
}
// Analytic two-bone solve. Pole = elbow direction hint (down-out-back
// per side; never elbow-up). Target beyond MAX_REACH_FRAC is CLAMPED
// and flagged — caller must step closer, never stretch (T1 §2).
export function solveTwoBone(shoulder: Vec3, target: Vec3, pole: Vec3,
                             l1 = UPPER_ARM_M, l2 = FOREARM_M): TwoBoneResult {
  const toT = sub(target, shoulder);
  const rawD = len(toT) || 1e-6;
  const maxD = MAX_REACH_FRAC * (l1 + l2);
  const d = clamp(rawD, Math.abs(l1 - l2) + 0.001, maxD);
  const dir = scale(toT, 1 / rawD);
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  let poleDir = sub(pole, shoulder);
  poleDir = sub(poleDir, scale(dir, dot(poleDir, dir)));
  poleDir = len(poleDir) < 1e-6 ? [0, -1, 0] : norm(poleDir);
  return {
    elbow: add(shoulder, add(scale(dir, a), scale(poleDir, h))),
    wrist: add(shoulder, scale(dir, d)),
    reachFrac: rawD / (l1 + l2),
    clamped: rawD > maxD,
  };
}
export const elbowPole = (shoulder: Vec3, side: 'L' | 'R', heroYaw: number): Vec3 => {
  const s = side === 'L' ? 1 : -1;
  const left: Vec3 = [Math.cos(heroYaw), 0, -Math.sin(heroYaw)];
  const fwd: Vec3 = [Math.sin(heroYaw), 0, Math.cos(heroYaw)];
  return add(shoulder, add(add(scale(left, s * 0.55), [0, -0.5, 0]),
                           scale(fwd, -0.3)));
};

// Reach easing (Drive44 w04): smoothstep, zero derivative at both
// ends. Was easeOutQuart (derivative 4 at t=0): the hand lunged
// ~14% of the home->grip distance (~100mm, class B) in the first
// 60fps frame — velocity 0 -> ~6.6m/s instantly — then crawled
// into the grip, and yanked off the parcel the same way on
// withdraw. Smoothstep accelerates out of rest, peaks mid-reach
// at 1.5x mean speed, and still decelerates into the grip (last
// 10cm slowest, T1 §2); preshape ramps in the final 0.15 s.
export const reachEase = (t: number) => handoffEase(t);
export const preshapeW = (t01: number, reachS: number) =>
  clamp((t01 * reachS - (reachS - 0.15)) / 0.15, 0, 1);

// Two-hand asymmetry (T1 §3): right hand lags 45 ms, 2° off — perfect
// symmetry reads as mannequin. Applied as a phase offset on reach t.
export const HAND_PHASE_LAG_S = 0.045;
export const HAND_ANGLE_ASYM_DEG = 2;

// ---------- independent measurement (T1 §10.10, anti-tautology) ----------
// Measures the ACTUAL hand bone world quaternion/position against the
// grip frame. It must never read the IK target as its expected value
// (the Drive35/36 palm-84° lesson: contactErr read ~0 while the palm
// was 84° wrong because it measured position only, against itself).
export interface GripMeasure {
  palmNormalErrDeg: number;  // gate <= 15
  palmCentreErrM: number;    // gate <= 0.02
  fingerErrDeg: number;
}
export function measureGrip(handWorldQuat: Quat, wristWorldPos: Vec3,
                            grip: GripFrame): GripMeasure {
  const palmLocal = grip.side === 'L' ? PALM_LOCAL_L : PALM_LOCAL_R;
  const palmWorld = norm(quatRotate(handWorldQuat, palmLocal));
  const fingerWorld = norm(quatRotate(handWorldQuat, FINGER_LOCAL));
  const palmCentre = add(wristWorldPos, scale(fingerWorld, PALM_OFFSET_M));
  return {
    palmNormalErrDeg: angleDeg(palmWorld, grip.palmDir),
    palmCentreErrM: dist(palmCentre, grip.pos),
    fingerErrDeg: angleDeg(fingerWorld, grip.fingerDir),
  };
}
// Signed palm-centre distance to a box surface along palmDir:
// negative = interpenetration (gate > -0.005), positive = air gap
// (gate < 0.01 at contact). Box given centre/half/yaw.
export function palmBoxGapM(palmCentre: Vec3, grip: GripFrame,
                            centre: Vec3, half: Vec3, yaw: number): number {
  const local = rotY(sub(palmCentre, centre), -yaw);
  const outside: Vec3 = [
    Math.max(Math.abs(local[0]) - half[0], 0),
    Math.max(Math.abs(local[1]) - half[1], 0),
    Math.max(Math.abs(local[2]) - half[2], 0),
  ];
  const outD = len(outside);
  if (outD > 0) return outD;
  // inside: depth to nearest face
  return -Math.min(half[0] - Math.abs(local[0]),
                   half[1] - Math.abs(local[1]),
                   half[2] - Math.abs(local[2]));
}

// ---------- put-down validation (T1 §7) ----------
export function putDownGate(slopeDeg: number, occupied: boolean,
                            reachFrac: number): GateResult {
  if (occupied) return { ok: false, reason: 'No room to put down' };
  if (slopeDeg > 18) return { ok: false, reason: 'Too steep' };
  if (reachFrac > MAX_REACH_FRAC) return { ok: false, reason: 'Step closer' };
  return { ok: true, reason: '' };
}

// ---------- state machine (T1 §8) ----------
export type PickupState = 'idle' | 'align' | 'reach' | 'grasp' | 'lift'
  | 'carry' | 'regrip' | 'lower' | 'release' | 'withdraw';
export interface PickupFrame {
  state: PickupState;
  /** 0..1 within current state. */
  t: number;
  /** IK weight ramp (never 0->1 pop, T1 §8). */
  ikW: number;
  /** Hand-shape preshape weight during reach. */
  preshape: number;
  /** Home->rest grip blend per hand [L,R] (Drive47 w03b): 0 at
   *  hand-rest, 1 on the rest grips. main.ts renders withdraw as
   *  lerp(home, rest, gripE) so an align/reach abort withdraws
   *  from where the hand actually is, not from the rest grips. */
  gripE: [number, number];
  /** Squat scale ramp (align t, else 1; abort-withdraw ramps
   *  from the captured align t instead of snapping to 1). */
  squatW: number;
  /** Object may move with hands ONLY when true (after grasp-close). */
  attached: boolean;
  /** Hip anticipation dip / settle offset, metres (down negative). */
  hipDipM: number;
  /** Object lag behind grip frame, metres along -lift dir (spring). */
  lagM: number;
  spinePitchDeg: number;
  /** Drive51 w03: this lower/release is a grasp/lift abort
   *  retracing the lift (see lowerYaw); main must not snap the
   *  resting visual yaw to the rest-spot yaw on release. */
  lowerMirror: boolean;
  /** Drive52 w05: inertia-lag offset to add to the mirror-abort
   *  lower centre (snapshot at abort, tapered to 0 at rest).
   *  0 on every normal path. */
  lowerLagM: number;
  event: '' | 'grasp-closed' | 'lifted' | 'released' | 'aborted';
}
export class PickupFSM {
  state: PickupState = 'idle';
  cls: PickupClass = 'B';
  private tS = 0;
  private gripHeightM = 0.9;
  private carryS = 0;
  private lag = 0; private lagV = 0;
  // Drive45 w04: hip dip captured on a grasp/lift abort, eased
  // out over the put-back lower (see abort()). 0 on every
  // normal path, so put-down dip is unchanged.
  private dipHoldM = 0;
  // Drive51 w03: grasp/lift abort mirror lower (see lowerYaw).
  private mirrorLower = false;
  // Drive52 w05: dip that decays over 'release' (grasp abort
  // only — its lower is already complete). A lift abort's dip
  // decays over the mirror lower itself and must reach release
  // at 0: re-applying the pre-divided dipHoldM there sank the
  // hips by dipHoldM (measured -10.3m, class B liftT 0.03).
  private dipReleaseM = 0;
  // Drive52 w05: lift lag snapshot for the mirror lower centre.
  private lagHoldM = 0;
  private lagHoldDenom = 1;
  // Drive47 w03b: pose snapshot captured on an align/reach
  // abort, decayed over 'withdraw' (see abort()). Null = normal
  // release withdraw, whose defaults reproduce the old curves
  // exactly (ikW/spineF/gripE from 1, preshape held at 1).
  private withdrawFrom: { ikW: number; spineF: number;
    preshape: number; preshapeEnd: number; squatW: number;
    gripE: [number, number] } | null = null;
  /** Seconds carried (strain tell for C after 30 s, T1 §4). */
  get carryTimeS() { return this.carryS; }
  get strained() { return this.cls === 'C' && this.carryS > 30; }
  /** Grip re-adjust due (B/C every ~8-15 s, T1 §4). Integrator plays
   *  a small hoist; FSM just reports and resets via noteReadjust(). */
  get readjustDue() {
    return (this.cls === 'B' || this.cls === 'C')
      && this.state === 'carry' && this.carryS > 0
      && (this.carryS % 11) < 0.05 && this.carryS > 5;
  }
  start(cls: PickupClass, gripHeightM: number, aligned = false) {
    this.cls = cls; this.gripHeightM = gripHeightM;
    // Drive126 M3: already at stance (err <.15m, yaw <12deg, judged
    // by caller) starts at reach, saving alignS (.30-.45s) on a
    // clean approach. Pose enters at reach values (ikW .35, spine
    // half-hinge) — tester: watch first-frame snap vs old align ramp.
    this.state = aligned ? 'reach' : 'align';
    this.tS = 0; this.carryS = 0;
    this.lag = 0; this.lagV = 0; this.dipHoldM = 0;
    this.dipReleaseM = 0; this.lagHoldM = 0;
    this.mirrorLower = false;
    this.withdrawFrom = null;
  }
  /** Abort: before grasp-close = clean withdraw; after = reverse
   *  put-down, never snap-drop (T1 §8). Returns what happened. */
  abort(): 'withdraw' | 'put-back' | 'none' {
    if (this.state === 'align' || this.state === 'reach') {
      // Drive47 w03b: snapshot the rendered pose, decay it over
      // withdraw. Was tS=0 alone: withdraw assumed the hand was
      // already on the rest grips at ikW 1 / full spine hinge /
      // preshape 1, teleporting the grip target 627-746mm
      // (A/B/C, rest y 0.26) on an align abort, 114-691mm
      // mid-reach. Grip blend is per hand: the right hand lags
      // 45ms on reach (main.ts pickupGrips), so one shared blend
      // would still jump it. Preshape decays to 0 (fingers
      // uncurl; ikW is 0 by idle, so no rendered pop there).
      const c = CLASSES[this.cls];
      const t01 = clamp(this.tS / this.dur(), 0, 1);
      const e = handoffEase(t01);
      const lagF = HAND_PHASE_LAG_S / c.reachS;
      const gripE = (lag: number) => this.state === 'align' ? 0
        : reachEase(Math.max(0, t01 - lag) / Math.max(.01, 1 - lag));
      this.withdrawFrom = {
        ikW: this.state === 'align' ? e * 0.35 : 0.35 + e * 0.65,
        spineF: this.state === 'align' ? e * 0.5 : 0.5 + e * 0.5,
        preshape: this.state === 'align' ? 0
          : preshapeW(t01, c.reachS),
        preshapeEnd: 0,
        squatW: this.state === 'align' ? t01 : 1,
        gripE: [gripE(0), gripE(lagF)],
      };
      this.state = 'withdraw'; this.tS = 0; return 'withdraw';
    }
    if (this.state === 'grasp' || this.state === 'lift'
        || this.state === 'carry') {
      // Carry aborts go through the same re-grip as a put-down;
      // grasp/lift aborts lower straight back to the rest spot.
      if (this.state === 'carry') {
        this.mirrorLower = false;
        this.dipHoldM = 0; this.dipReleaseM = 0; this.lagHoldM = 0;
        this.state = 'regrip'; this.tS = 0; return 'put-back';
      }
      // Drive45 w04: enter 'lower' at the mirror phase, not t=0.
      // Was tS=0: lower renders lerp(carryCentre, rest, ease(t))
      // (main.ts parcelCentreNow), so aborting in grasp (parcel
      // still on the step) or mid-lift teleported the parcel to
      // the chest carry centre and lowered it back from there.
      // handoffEase is symmetric (ease(1-x) = 1-ease(x)), so
      // lower t = 1-liftT (grasp: liftT 0) keeps parcel centre,
      // yaw, transit grips and spine hinge exactly where the
      // aborted lift frame left them; only the direction of
      // travel reverses. Hip dip is held and eased out over
      // the lower instead of snapping to 0.
      const c = CLASSES[this.cls];
      const liftT = this.state === 'grasp' ? 0
        : clamp(this.tS / c.liftS, 0, 1);
      // Pre-divide by the lower dip factor at the mirror phase
      // (1-ease(1-liftT) = ease(liftT)) so the held dip starts
      // at exactly the aborted frame's dip and decays to 0.
      this.dipHoldM = this.state === 'grasp'
        ? -c.anticipationDipM * clamp(this.tS / c.graspS, 0, 1)
        : -c.anticipationDipM * (1 - handoffEase(liftT))
          / Math.max(handoffEase(liftT), 1e-6);
      // Drive52 w05: only a grasp abort (lower already complete)
      // still owes its dip decay in release; a lift abort's dip
      // finishes decaying over the mirror lower. Lag snapshot
      // tapers over the remaining lower (denominator = the
      // (1-ease) factor at the mirror entry phase).
      this.dipReleaseM = this.state === 'grasp' ? this.dipHoldM : 0;
      this.lagHoldM = this.state === 'grasp' ? 0 : this.lag;
      this.lagHoldDenom = Math.max(handoffEase(liftT), 1e-6);
      this.mirrorLower = true; // yaw retraces too (lowerYaw)
      this.state = 'lower';
      this.tS = (1 - liftT) * this.dur();
      return 'put-back';
    }
    if (this.state === 'regrip') {
      this.mirrorLower = false; // regrip yaw is heading: normal lower
      this.dipHoldM = 0; this.dipReleaseM = 0; this.lagHoldM = 0;
      this.state = 'lower'; this.tS = 0; return 'put-back';
    }
    return 'none';
  }
  /** Put-down starts with a HANDOFF_S re-grip (Drive43 w02): hands
   *  and load blend from the steady carry pose back to the P01
   *  carry grips/centre before 'lower' runs exactly as before, so
   *  release still lands on the rest spot. gripHeightM (rest-spot
   *  grip height above the hero's ground) re-aims the spine hinge
   *  at where the parcel will actually land. */
  putDown(gripHeightM?: number) {
    if (this.state !== 'carry') return;
    if (gripHeightM !== undefined && Number.isFinite(gripHeightM))
      this.gripHeightM = gripHeightM;
    this.dipHoldM = 0; // normal put-down: no abort-held dip
    this.dipReleaseM = 0; this.lagHoldM = 0;
    this.mirrorLower = false;
    this.withdrawFrom = null; // normal release withdraw curves
    this.state = 'regrip'; this.tS = 0;
  }
  /** Drive42 w19: hard reset after an interrupted grasp/put-down
   *  (vehicle switch mid-animation). Ends in 'carry' when the hero
   *  still holds the parcel, else 'idle' — never idle-while-carrying:
   *  putDown() no-ops from idle, so a doorstep retry used to latch
   *  pickupMode='putdown' forever (foot speed cap 0, E consumed,
   *  delivery impossible until reload re-armed the FSM). */
  recover(carrying: boolean) {
    const cls = this.cls;
    this.abort();
    for (let i = 0; i < 200 && this.state !== 'idle'; i++) this.update(.05);
    if (carrying) {
      this.start(cls, .9);
      for (let i = 0; i < 200 && this.state !== 'carry'; i++) this.update(.05);
    }
  }
  private dur(): number {
    const c = CLASSES[this.cls];
    switch (this.state) {
      case 'align': return c.alignS;
      case 'reach': return c.reachS;
      case 'grasp': return c.graspS;
      case 'lift': return c.liftS;
      case 'regrip': return HANDOFF_S;
      case 'lower': return c.liftS * 0.9;
      case 'release': return c.graspS;
      case 'withdraw': return c.reachS * 0.8;
      default: return Infinity;
    }
  }
  /** gate (Drive44 w17 stance gate): while `hold` is true the FSM
   *  cannot leave align/regrip — the root has not reached stance
   *  yet (see StepIn/stanceGateOpen). `progress` (0..1 approach
   *  fraction) caps the state clock so the align pose (ikW,
   *  spine hinge) ramps with the walk-in instead of completing
   *  in alignS and then stoop-walking the remaining metres at
   *  full hinge. The clock never rewinds if progress dips
   *  (overshoot), it just pauses. Ungated calls (recover, tests,
   *  steady carry) behave exactly as before. */
  update(dt: number, gate?: { hold: boolean; progress: number }):
      PickupFrame {
    const c = CLASSES[this.cls];
    let event: PickupFrame['event'] = '';
    const held = !!gate?.hold
      && (this.state === 'align' || this.state === 'regrip');
    const prevTS = this.tS;
    this.tS += dt;
    if (held) {
      const cap = this.dur() * clamp(gate!.progress, 0, 1);
      if (this.tS > cap) this.tS = Math.max(cap, prevTS);
    }
    if (this.state === 'carry') this.carryS += dt;
    // Object inertia: spring-damper toward 0 lag, kicked at lift start
    // (stiff A, softer C — never jelly, T1 §4). Substepped at <=1/60
    // so a large dt cannot make the explicit spring explode/jelly.
    const stiff = this.cls === 'A' ? 90 : this.cls === 'B' ? 55 : 34;
    const lagSteps = Math.max(1, Math.min(60, Math.ceil(dt * 60)));
    const lagDt = dt / lagSteps;
    for (let i = 0; i < lagSteps; i++) {
      this.lagV += (-stiff * this.lag
        - 2 * Math.sqrt(stiff) * 0.7 * this.lagV) * lagDt;
      this.lag += this.lagV * lagDt;
    }
    if (this.tS >= this.dur() && !held) {
      // Carry the overshoot into the next state (Drive44 w04).
      // Resetting to 0 rendered one dead frame at every boundary
      // (position repeats the endpoint, velocity hitches to ~0
      // then resumes) and stretched the sequence by up to a frame
      // per state. Endpoints match across states, so advancing
      // the full dt is the continuous motion.
      this.tS -= this.dur();
      switch (this.state) {
        case 'align': this.state = 'reach'; break;
        case 'reach': this.state = 'grasp'; break;
        case 'grasp':
          this.state = 'lift'; event = 'grasp-closed';
          this.lagV = -(c.anticipationDipM + 0.02) * 6; // load takes up
          break;
        case 'lift': this.state = 'carry'; event = 'lifted'; break;
        case 'regrip': this.state = 'lower'; break;
        case 'lower': this.state = 'release'; break;
        case 'release':
          this.state = 'withdraw'; event = 'released';
          this.dipHoldM = 0; this.dipReleaseM = 0;
          this.lagHoldM = 0; this.mirrorLower = false; break;
        case 'withdraw': this.state = 'idle'; event = 'aborted'; break;
        default: break;
      }
    }
    const t = this.state === 'carry' || this.state === 'idle'
      ? 1 : clamp(this.tS / this.dur(), 0, 1);
    const attached = this.state === 'lift' || this.state === 'carry'
      || this.state === 'regrip' || this.state === 'lower';
    // Anticipation dip: ramps in over grasp, recovers over lift.
    const dip = this.state === 'grasp' ? -c.anticipationDipM * t
      : this.state === 'lift' ? -c.anticipationDipM * (1 - handoffEase(t))
      // Drive45 w04: abort-held dip eases out over the put-back
      // lower (and release, which a grasp abort reaches in one
      // frame since its lower is already complete); dipHoldM
      // is 0 on the normal regrip->lower path.
      : this.state === 'lower' ? this.dipHoldM * (1 - handoffEase(t))
      // Drive52 w05: release decays only the grasp-abort dip
      // (dipReleaseM); lift-abort dip already decayed to 0 over
      // the mirror lower — dipHoldM here was the -10m sink.
      : this.state === 'release'
        ? this.dipReleaseM * (1 - handoffEase(t))
      : 0;
    // ikW is CONTINUOUS across states (Drive44 w04): was align
    // t*0.35 then reach 1 — a 0.65 one-frame jump in arm-aim
    // slerp weight (plus hips/leg squat scale) at align->reach,
    // and linear withdraw snapped velocity at both ends.
    // Drive47 w03b: withdraw decays the abort snapshot (or the
    // normal-release defaults, which reproduce the old curves
    // exactly) instead of assuming full contact at t=0.
    const wf = this.withdrawFrom ?? { ikW: 1, spineF: 1,
      preshape: 1, preshapeEnd: 1, squatW: 1,
      gripE: [1, 1] as [number, number] };
    const wE = handoffEase(t);
    const ikW = this.state === 'idle' ? 0
      : this.state === 'align' ? handoffEase(t) * 0.35
      : this.state === 'reach' ? 0.35 + handoffEase(t) * 0.65
      : this.state === 'withdraw' ? wf.ikW * (1 - wE)
      : 1;
    const gripE: [number, number] = this.state === 'withdraw'
      ? [wf.gripE[0] * (1 - wE), wf.gripE[1] * (1 - wE)]
      : this.state === 'align' || this.state === 'idle' ? [0, 0]
      : this.state === 'reach'
        ? [reachEase(t), reachEase(Math.max(0,
            t - HAND_PHASE_LAG_S / c.reachS)
            / Math.max(.01, 1 - HAND_PHASE_LAG_S / c.reachS))]
      : [1, 1];
    return {
      state: this.state, t, ikW,
      preshape: this.state === 'reach' ? preshapeW(t, c.reachS)
        : this.state === 'align' ? 0
        : this.state === 'withdraw'
          ? wf.preshape + (wf.preshapeEnd - wf.preshape) * wE
        : 1,
      gripE,
      squatW: this.state === 'align' ? t
        : this.state === 'withdraw'
          ? wf.squatW + (1 - wf.squatW) * wE : 1,
      attached, hipDipM: dip, lagM: this.lag,
      lowerMirror: this.mirrorLower
        && (this.state === 'lower' || this.state === 'release'),
      lowerLagM: this.mirrorLower && this.state === 'lower'
        ? this.lagHoldM * (1 - handoffEase(t)) / this.lagHoldDenom
        : 0,
      // Spine hinge is CONTINUOUS across states (Drive43 w02):
      // align ramps in, lift recovers to 25%, regrip holds 25%
      // (main.ts blends the carry lean to exactly this), lower
      // re-hinges to full as the parcel descends, withdraw
      // recovers to 0. Was: full pitch switching on/off in one
      // frame at reach/lower/withdraw boundaries.
      spinePitchDeg: spinePitchDeg(this.gripHeightM) * (
        this.state === 'align' ? handoffEase(t) * 0.5
        : this.state === 'reach' ? 0.5 + handoffEase(t) * 0.5
        : this.state === 'grasp' || this.state === 'release' ? 1
        : this.state === 'lift' ? 1 - handoffEase(t) * 0.75
        : this.state === 'regrip' ? 0.25
        : this.state === 'lower' ? 0.25 + handoffEase(t) * 0.75
        : this.state === 'withdraw' ? wf.spineF * (1 - wE)
        : 0) + (this.state === 'carry' ? c.leanDeg * 0.6 : 0),
      event,
    };
  }
}

// Drive126 M4: ONE carry-speed table (was two cap systems that
// disagreed: heavy 1.4 vs 1.5, normal sprint 4.6 authored / 3.0
// effective). Sprint values = old effective speeds (no par break
// except heavy 1.4->1.5); B/C walk penalised = felt weight.
// `strained` had no consumer outside its own test — dropped
// (FSM strained getter for C-after-30s is separate, untouched).
export function carrySpeed(cls: PickupClass, sprint: boolean): number {
  const c = CLASSES[cls];
  return sprint ? c.carrySprintMps : c.carryWalkMps;
}
