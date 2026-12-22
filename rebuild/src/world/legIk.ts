// Drive37 A04 — animal leg IK / gait planner (near tier core).
//
// Pure TypeScript, zero imports, zero allocation in step() after
// construction (pose object is reused). Drop into rebuild/src/world/
// as legIk.ts; integrator wires it per README.md beside this file.
//
// Why this exists (T1-animals-realism §1/§4A/§5): shipped animals are
// rigid single-piece legs swung in the shader about the body centre —
// hooves sink/float ~16-20cm, skate ~50% at walk, never fold. This
// planner is the replacement brain for the near tier (<=6 skinned or
// part-built animals): it owns hoof targets, the clip (if any) owns
// spine/neck/tail base only. Far tier keeps instancing but should
// take phase offsets + amp/rate from farTierParams() so promotion
// does not pop.
//
// Method: phase-scheduled stepping with WORLD-LOCKED stance.
//  - A stance hoof is planted at a fixed world point: slip is zero by
//    construction, not by sweep==ground arithmetic (that is the far
//    tier approximation, w07 fix 5).
//  - Swing targets are Raibert-predicted: neutral hip footprint at
//    the predicted touchdown body pose, plus half the stance travel,
//    plus rotational velocity of that hip (turns shorten inside
//    strides automatically) and a lateral term (sidestep/dodge steps
//    sideways instead of fore-aft swinging while sliding).
//  - Gait bands (walk/trot/gallop-bound) blend continuously by
//    smoothed speed: duty factor, footfall phase offsets (circular
//    lerp), stride, lift, bob. No hard clip swaps, no phase jumps.
//  - Two-bone analytic IK per leg (upper/lower), pole forward for
//    forelegs (carpus), backward for hind (hock): legs fold in
//    swing, near-straight under load in stance. Fetlock compliance:
//    ankle drops under load, hoof pitches heel->toe through stance
//    and dorsiflexes in swing.
//  - Terrain: hoof plants sample heightAt(); body pitch/roll follow
//    the gradient sampled at shoulders/hips, clamped and smoothed.
//  - Idle: settle steps (one leg at a time) bring hooves back to
//    neutral after a stop or turn-in-place; optional rested hind
//    leg (cocked fetlock, hip dropped) for standing stock.
//
// Coordinates match animals.ts / three.js: Y up, local +Z forward,
// local +X is the animal's LEFT (facing +Z, right hand is -X), yaw
// with forward = (sin yaw, cos yaw) in XZ. Leg order LF RF LH RH.
// Shader part order in animals.ts geometry() is parts 2..5 =
// RF LF RH LH — farTierParams() returns offsets in that order.
//
// Species numbers mirror animals.ts SPEC (withers/leg/len, real
// metres) and T1 §5 gait table. If SPEC changes, change RIG here in
// the same commit or near/far tiers will disagree on size.

export type Species = 'buffalo' | 'cow' | 'horse' | 'goat' | 'dog';
export type LegId = 'LF' | 'RF' | 'LH' | 'RH';
export const LEGS: LegId[] = ['LF', 'RF', 'LH', 'RH'];

export interface Vec3 { x: number; y: number; z: number }

export interface RigSpec {
  withers: number;      // m, animals.ts SPEC.h
  leg: number;          // m, hip/shoulder height above ground (SPEC.leg)
  len: number;          // m, body length (SPEC.len)
  hipLat: number;       // m, |x| of hip/shoulder joints
  hipFore: number;      // m, z of shoulder joints (+), hips are -hipFore*hipBackRatio
  hipBackRatio: number;
  upper: number;        // m, upper segment (shoulder->carpus / hip->hock)
  lower: number;        // m, lower segment (carpus/hock -> fetlock)
  fetlock: number;      // m, fetlock -> hoof ground point, unloaded
  compliance: number;   // m, max fetlock drop under full load
  maxYawRate: number;   // rad/s body cap the planner assumes (T1 §4C)
  walkSpeed: number;    // m/s, SPEC.walk (reference)
  fleeSpeed: number;    // m/s, SPEC.flee (0 = immovable stock)
}

// Segment sums exceed leg height by ~10% so stance has a slight,
// living bend and swing has fold in reserve; a leg whose segments
// sum to exactly hip height can only ever be ramrod straight.
export const RIG: Record<Species, RigSpec> = {
  buffalo: { withers: 1.45, leg: .72, len: 2.3, hipLat: .30, hipFore: .78,
    hipBackRatio: .94, upper: .58, lower: .50, fetlock: .10, compliance: .035,
    maxYawRate: .6, walkSpeed: .55, fleeSpeed: 0 },
  cow: { withers: 1.32, leg: .68, len: 2.05, hipLat: .27, hipFore: .70,
    hipBackRatio: .94, upper: .52, lower: .48, fetlock: .09, compliance: .03,
    maxYawRate: .8, walkSpeed: .6, fleeSpeed: 0 },
  horse: { withers: 1.62, leg: .92, len: 2.35, hipLat: .26, hipFore: .80,
    hipBackRatio: .96, upper: .64, lower: .64, fetlock: .12, compliance: .04,
    maxYawRate: 1.2, walkSpeed: .8, fleeSpeed: 6.5 },
  goat: { withers: .76, leg: .42, len: .95, hipLat: .13, hipFore: .32,
    hipBackRatio: .94, upper: .32, lower: .31, fetlock: .06, compliance: .02,
    maxYawRate: 2.5, walkSpeed: .7, fleeSpeed: 3.8 },
  dog: { withers: .56, leg: .34, len: .85, hipLat: .11, hipFore: .29,
    hipBackRatio: .94, upper: .28, lower: .26, fetlock: .05, compliance: .018,
    maxYawRate: 2.5, walkSpeed: 1.1, fleeSpeed: 4.6 },
};

export interface GaitBand {
  name: 'walk' | 'trot' | 'gallop';
  /** Speed (m/s) at which this band is fully in force. Bands blend
   *  between neighbouring anchors; below the first, walk fades in
   *  from idle, above the last the last band holds. */
  anchor: number;
  duty: number;                 // stance fraction of cycle
  stride: number;               // m per full cycle at anchor speed
  lift: number;                 // m, swing hoof clearance (flat ground)
  bob: number;                  // m, body vertical bob amplitude
  bobCycles: number;            // bobs per stride cycle
  roll: number;                 // rad, lateral sway amplitude
  spineFlex: number;            // rad, spine pitch oscillation (gallop)
  /** Footfall phase offsets LF RF LH RH (touchdown at offset). */
  phase: [number, number, number, number];
}

// T1 §5 table, anchored at mid-band speeds. Walk = lateral sequence
// LH LF RH RF (4-beat, never diagonal pairs together). Trot =
// diagonal pairs LF+RH / RF+LH. Horse gallop = transverse
// LH RH LF RF with suspension (duty .28 => all-swing instants).
// Dog gallop = rotary (hind pair then fore pair, lead swaps read
// fine either way at game distance). Goat top band = bound/pronk
// (fore pair together, hind pair together) for startle flee.
// Buffalo/cow fleeSpeed is 0 in SPEC (immovable) but the trot band
// still exists: dodge/startle steps and any future trot-to-trough
// use it; the state machine decides speeds, the planner just gaits.
export const GAITS: Record<Species, GaitBand[]> = {
  buffalo: [
    { name: 'walk', anchor: .7, duty: .62, stride: 1.45, lift: .07,
      bob: .012, bobCycles: 2, roll: .022, spineFlex: 0,
      phase: [.25, .75, 0, .50] },
    { name: 'trot', anchor: 3.2, duty: .45, stride: 2.4, lift: .12,
      bob: .03, bobCycles: 2, roll: .012, spineFlex: .01,
      phase: [0, .50, .50, 0] },
  ],
  cow: [
    { name: 'walk', anchor: .7, duty: .62, stride: 1.35, lift: .07,
      bob: .012, bobCycles: 2, roll: .022, spineFlex: 0,
      phase: [.25, .75, 0, .50] },
    { name: 'trot', anchor: 3.5, duty: .42, stride: 2.5, lift: .12,
      bob: .032, bobCycles: 2, roll: .012, spineFlex: .01,
      phase: [0, .50, .50, 0] },
  ],
  horse: [
    { name: 'walk', anchor: 1.05, duty: .60, stride: 1.85, lift: .08,
      bob: .012, bobCycles: 2, roll: .02, spineFlex: 0,
      phase: [.25, .75, 0, .50] },
    { name: 'trot', anchor: 3.2, duty: .40, stride: 2.7, lift: .14,
      bob: .035, bobCycles: 2, roll: .008, spineFlex: .012,
      phase: [0, .50, .50, 0] },
    { name: 'gallop', anchor: 7.5, duty: .28, stride: 4.8, lift: .22,
      bob: .045, bobCycles: 1, roll: .006, spineFlex: .07,
      phase: [.45, .55, 0, .10] },
  ],
  goat: [
    { name: 'walk', anchor: .6, duty: .60, stride: .8, lift: .05,
      bob: .008, bobCycles: 2, roll: .025, spineFlex: 0,
      phase: [.25, .75, 0, .50] },
    { name: 'trot', anchor: 2.6, duty: .40, stride: 1.65, lift: .10,
      bob: .025, bobCycles: 2, roll: .01, spineFlex: .02,
      phase: [0, .50, .50, 0] },
    { name: 'gallop', anchor: 3.8, duty: .34, stride: 2.1, lift: .18,
      bob: .05, bobCycles: 1, roll: .005, spineFlex: .06,
      phase: [.06, .06, 0, 0] }, // bound/pronk: pairs together
  ],
  dog: [
    { name: 'walk', anchor: .9, duty: .60, stride: .72, lift: .045,
      bob: .008, bobCycles: 2, roll: .025, spineFlex: 0,
      phase: [.25, .75, 0, .50] },
    { name: 'trot', anchor: 2.5, duty: .42, stride: 1.45, lift: .08,
      bob: .022, bobCycles: 2, roll: .01, spineFlex: .02,
      phase: [0, .50, .50, 0] },
    { name: 'gallop', anchor: 6.0, duty: .30, stride: 3.0, lift: .16,
      bob: .05, bobCycles: 1, roll: .006, spineFlex: .08,
      phase: [.55, .45, 0, .10] }, // rotary
  ],
};

export interface BlendedGait {
  duty: number; stride: number; lift: number; bob: number;
  bobCycles: number; roll: number; spineFlex: number;
  phase: [number, number, number, number];
  /** 0 at/below walk anchor .. 1 at top band; for clip blending. */
  intensity: number;
  name: 'idle' | 'walk' | 'trot' | 'gallop';
}

const clamp = (v: number, lo: number, hi: number) =>
  v < lo ? lo : v > hi ? hi : v;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => t * t * (3 - 2 * t);
/** Circular lerp for phase offsets in [0,1): shortest way round. */
function lerpPhase(a: number, b: number, t: number): number {
  let d = b - a; d -= Math.round(d);
  const v = a + d * t; return v - Math.floor(v);
}

/** Blend gait bands by speed. Pure; writes into `out` if given.
 *  Stride grows with speed inside a band (animals lengthen stride
 *  first, frequency second — T1 §5 rule 2): stride scales as
 *  sqrt(speed/anchor) clamped, so frequency rises slower than speed. */
export function blendGait(sp: Species, speed: number,
    out?: BlendedGait): BlendedGait {
  const bands = GAITS[sp];
  const g: BlendedGait = out ?? { duty: 0, stride: 0, lift: 0, bob: 0,
    bobCycles: 2, roll: 0, spineFlex: 0, phase: [0, 0, 0, 0],
    intensity: 0, name: 'idle' };
  let lo = bands[0], hi = bands[0], t = 0;
  if (speed <= bands[0].anchor) { lo = hi = bands[0]; }
  else if (speed >= bands[bands.length - 1].anchor) {
    lo = hi = bands[bands.length - 1];
  } else {
    for (let i = 0; i < bands.length - 1; i++)
      if (speed >= bands[i].anchor && speed <= bands[i + 1].anchor) {
        lo = bands[i]; hi = bands[i + 1];
        t = smooth((speed - lo.anchor) / (hi.anchor - lo.anchor));
        break;
      }
  }
  g.duty = lerp(lo.duty, hi.duty, t);
  g.lift = lerp(lo.lift, hi.lift, t);
  g.bob = lerp(lo.bob, hi.bob, t);
  g.bobCycles = lerp(lo.bobCycles, hi.bobCycles, t);
  g.roll = lerp(lo.roll, hi.roll, t);
  g.spineFlex = lerp(lo.spineFlex, hi.spineFlex, t);
  for (let i = 0; i < 4; i++)
    g.phase[i] = lerpPhase(lo.phase[i], hi.phase[i], t);
  const anchor = lerp(lo.anchor, hi.anchor, t);
  const baseStride = lerp(lo.stride, hi.stride, t);
  g.stride = baseStride *
    clamp(Math.sqrt(Math.max(speed, .01) / anchor), .55, 1.25);
  g.intensity = bands.length > 1
    ? clamp((speed - bands[0].anchor) /
        (bands[bands.length - 1].anchor - bands[0].anchor), 0, 1) : 0;
  g.name = speed < .05 ? 'idle' : t < .5 ? lo.name : hi.name;
  return g;
}

/** Far-tier shader parameters, same gait law as near tier so the
 *  promotion boundary is invisible. amp/rate are the w07
 *  sweep==ground law (amp = min(.62, .34+.07*speed),
 *  rate = pi*speed/(2*leg*sin amp)) — retained because the far
 *  puppet has no planted hoof to lock. offsets are per-leg phase
 *  offsets in animals.ts shader part order (parts 2..5 = RF LF RH
 *  LH), replacing the shipped diagonal-only 0/pi split so a walking
 *  herd shows the 4-beat sequence even at distance. kneeFold is
 *  the swing fold amplitude (rad) for the two-segment far leg
 *  (T1 §4B): fold peaks mid-swing, zero in stance. */
export function farTierParams(sp: Species, speed: number): {
  amp: number; rate: number; offsets: [number, number, number, number];
  kneeFold: number; duty: number;
} {
  const leg = RIG[sp].leg;
  const amp = speed > 0 ? Math.min(.62, .34 + .07 * speed) : 0;
  const rate = speed > 0 && amp > 0
    ? Math.PI * speed / (2 * leg * Math.sin(amp)) : 0;
  const g = blendGait(sp, speed);
  // LF RF LH RH -> RF LF RH LH, cycles -> radians for the shader.
  const o = g.phase, TAU = Math.PI * 2;
  return { amp, rate, duty: g.duty,
    offsets: [-o[1] * TAU, -o[0] * TAU, -o[3] * TAU, -o[2] * TAU],
    kneeFold: .55 + .45 * g.intensity };
}

/** Analytic two-bone IK. Hip H, ankle target F, segment lengths
 *  a (upper) and b (lower), pole direction P (unit-ish, world).
 *  Writes knee into `knee`, returns the (possibly reach-clamped)
 *  ankle actually solved for via `ankleOut`. No iteration, no alloc.
 *  Reach clamp pulls the ankle toward the hip along H->F: a hoof
 *  that cannot reach lifts/shortens, it never stretches the leg. */
export function solveTwoBone(
    hx: number, hy: number, hz: number,
    fx: number, fy: number, fz: number,
    a: number, b: number,
    px: number, py: number, pz: number,
    knee: Vec3, ankleOut: Vec3): void {
  let dx = fx - hx, dy = fy - hy, dz = fz - hz;
  let d = Math.hypot(dx, dy, dz);
  const maxD = (a + b) * .999, minD = Math.abs(a - b) * 1.05 + .01;
  if (d < 1e-6) { dx = 0; dy = -1; dz = 0; d = 1; }
  const dc = clamp(d, minD, maxD);
  const s = dc / d;
  dx *= s; dy *= s; dz *= s; d = dc;
  ankleOut.x = hx + dx; ankleOut.y = hy + dy; ankleOut.z = hz + dz;
  // Distance from hip along H->F to the knee plane (law of cosines).
  const along = (a * a - b * b + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, a * a - along * along));
  const ux = dx / d, uy = dy / d, uz = dz / d;
  // Pole component perpendicular to H->F, normalised.
  const pd = px * ux + py * uy + pz * uz;
  let qx = px - pd * ux, qy = py - pd * uy, qz = pz - pd * uz;
  const q = Math.hypot(qx, qy, qz);
  if (q < 1e-6) { // pole parallel to leg: fall back to any perpendicular
    qx = -uy; qy = ux; qz = 0;
    const q2 = Math.hypot(qx, qy, qz) || 1; qx /= q2; qy /= q2; qz /= q2;
  } else { qx /= q; qy /= q; qz /= q; }
  knee.x = hx + ux * along + qx * h;
  knee.y = hy + uy * along + qy * h;
  knee.z = hz + uz * along + qz * h;
}

export interface PlannerInput {
  /** Body ground position (world). y is derived from heightAt. */
  x: number; z: number;
  yaw: number;
  /** ACTUAL body velocity (displacement/dt after separation,
   *  colliders, pushes) — never intended velocity. This is what
   *  keeps legs truthful during dodges and stalls (w07 fix 5). */
  vx: number; vz: number;
  yawRate: number;             // rad/s, actual
  heightAt: (x: number, z: number) => number;
  /** 0 dry .. 1 deep mud/shallow water: stride shortens, lift
   *  rises (T1 §5 rule 5). State machine also caps speed. */
  mud?: number;
  /** Rested hind leg while idle (standing stock), or null. */
  restLeg?: LegId | null;
}

export interface LegPose {
  id: LegId;
  hip: Vec3; knee: Vec3; ankle: Vec3; hoof: Vec3;
  stance: boolean;
  /** 0..1 through current stance or swing. */
  u: number;
  /** 0..1 weight on this leg (fetlock drop, dust, audio). */
  load: number;
  fetlockDrop: number;         // m
  hoofPitch: number;           // rad, + toe-down roll-off
  /** Touchdown/liftoff events this step (hoof dust, sound). */
  event: 'touchdown' | 'liftoff' | null;
  reachClamped: boolean;
}

export interface AnimalPose {
  legs: [LegPose, LegPose, LegPose, LegPose]; // LF RF LH RH
  bodyY: number;               // world y of body origin (ground+bob)
  bob: number;                 // m, signed offset from neutral
  roll: number; pitch: number; // rad, add to body orientation
  spineFlex: number;           // rad, signed, for neck/tail coupling
  gait: BlendedGait;
  freq: number;                // Hz, current stride frequency
  speedSmooth: number;
  phase: number;               // 0..1 global stride phase
}

interface LegState {
  stance: boolean;
  planted: Vec3;               // world hoof point while stance
  from: Vec3; to: Vec3;        // swing endpoints (world)
  swingT: number; swingDur: number;
  stanceT: number;             // s since touchdown
  idleStep: boolean;
  prevLocal: number;           // last local phase, for edge detect
  load: number;
}

const TAU = Math.PI * 2;

export class GaitPlanner {
  readonly species: Species;
  private rig: RigSpec;
  private legs: LegState[];
  private phase = 0;
  private speedSmooth = 0;
  private gait: BlendedGait = blendGait('horse', 0);
  private pitchSm = 0; private rollSm = 0;
  private restAmt = 0;
  private seeded = false;
  private time = 0;
  readonly pose: AnimalPose;

  constructor(species: Species, seedPhase = 0) {
    this.species = species;
    this.rig = RIG[species];
    this.phase = ((seedPhase % 1) + 1) % 1;
    this.legs = LEGS.map(() => ({
      stance: true, planted: { x: 0, y: 0, z: 0 },
      from: { x: 0, y: 0, z: 0 }, to: { x: 0, y: 0, z: 0 },
      swingT: 0, swingDur: .3, stanceT: 0, idleStep: false,
      prevLocal: 0, load: .25,
    }));
    const mk = (id: LegId): LegPose => ({ id,
      hip: { x: 0, y: 0, z: 0 }, knee: { x: 0, y: 0, z: 0 },
      ankle: { x: 0, y: 0, z: 0 }, hoof: { x: 0, y: 0, z: 0 },
      stance: true, u: 0, load: 0, fetlockDrop: 0, hoofPitch: 0,
      event: null, reachClamped: false });
    this.pose = { legs: [mk('LF'), mk('RF'), mk('LH'), mk('RH')],
      bodyY: 0, bob: 0, roll: 0, pitch: 0, spineFlex: 0,
      gait: this.gait, freq: 0, speedSmooth: 0, phase: this.phase };
  }

  /** Local hip offset for leg i (LF RF LH RH). +X left, +Z forward. */
  private hipLocal(i: number, out: Vec3): void {
    const r = this.rig;
    const left = i === 0 || i === 2, fore = i < 2;
    out.x = (left ? 1 : -1) * r.hipLat;
    // Hip/shoulder joint inside the barrel, above belly clearance
    // (SPEC.leg): elbow/stifle live up in the body mass.
    out.y = r.leg + (r.withers - r.leg) * .38;
    out.z = fore ? r.hipFore : -r.hipFore * r.hipBackRatio;
  }

  step(dt: number, inp: PlannerInput): AnimalPose {
    dt = clamp(dt, 0, .1);
    this.time += dt;
    const r = this.rig, pose = this.pose;
    const speed = Math.hypot(inp.vx, inp.vz);
    // Effective gait speed includes turning: a buffalo pivoting in
    // place still steps, at a rate set by hip arc speed.
    const turnSpeed = Math.abs(inp.yawRate) * r.hipFore;
    const effSpeed = Math.max(speed, turnSpeed);
    const tau = .18;
    this.speedSmooth += (effSpeed - this.speedSmooth) *
      (1 - Math.exp(-dt / tau));
    if (effSpeed < .03 && this.speedSmooth < .05) this.speedSmooth = 0;
    const mud = clamp(inp.mud ?? 0, 0, 1);
    blendGait(this.species, this.speedSmooth, this.gait);
    const g = this.gait;
    if (mud > 0) { g.stride *= 1 - .35 * mud; g.lift *= 1 + .8 * mud; }
    const moving = this.speedSmooth > .06;
    const freq = moving ? this.speedSmooth / Math.max(.2, g.stride) : 0;
    pose.freq = freq; pose.speedSmooth = this.speedSmooth;
    if (moving) this.phase = (this.phase + freq * dt) % 1;
    pose.phase = this.phase;

    const sinY = Math.sin(inp.yaw), cosY = Math.cos(inp.yaw);
    // Body orientation from terrain gradient (shoulders vs hips,
    // left vs right), smoothed, clamped so a ditch edge does not
    // snap the spine. Downhill head-raise is neck layer's job.
    const gx = inp.x, gz = inp.z;
    const hF = inp.heightAt(gx + sinY * r.hipFore, gz + cosY * r.hipFore);
    const hB = inp.heightAt(gx - sinY * r.hipFore, gz - cosY * r.hipFore);
    const hL = inp.heightAt(gx + cosY * r.hipLat * 2, gz - sinY * r.hipLat * 2);
    const hR = inp.heightAt(gx - cosY * r.hipLat * 2, gz + sinY * r.hipLat * 2);
    const pitchWant = clamp(Math.atan2(hB - hF, 2 * r.hipFore), -.35, .35);
    const rollWant = clamp(Math.atan2(hL - hR, 4 * r.hipLat), -.3, .3);
    const kSm = 1 - Math.exp(-dt / .25);
    this.pitchSm += (pitchWant - this.pitchSm) * kSm;
    this.rollSm += (rollWant - this.rollSm) * kSm;

    // Rest leg eases in only while genuinely idle.
    const restWant = !moving && inp.restLeg ? 1 : 0;
    this.restAmt += (restWant - this.restAmt) * (1 - Math.exp(-dt / .8));

    // Body bob/roll/spine from gait phase. Walk roll sways toward
    // the supporting side; trot/gallop nearly level. Turn roll
    // leans into the turn, capped (650kg does not bank like a bike).
    const bobAmp = g.bob * clamp(this.speedSmooth / .5, 0, 1);
    pose.bob = moving
      ? -bobAmp * Math.cos(TAU * g.bobCycles * this.phase)
      : Math.sin(this.time * 1.1) * .004; // breathing-ish idle
    const sway = moving ? g.roll * Math.sin(TAU * this.phase) : 0;
    const turnRoll = clamp(-inp.yawRate * speed * .012, -.05, .05);
    pose.roll = this.rollSm + sway + turnRoll +
      (inp.restLeg === 'LH' ? 1 : inp.restLeg === 'RH' ? -1 : 0) *
        .026 * this.restAmt;
    pose.pitch = this.pitchSm;
    pose.spineFlex = moving
      ? g.spineFlex * Math.sin(TAU * this.phase - .6) : 0;
    const groundY = inp.heightAt(gx, gz);
    pose.bodyY = groundY + pose.bob;

    // Neutral hoof footprint + hip world positions this frame.
    // Hip world includes pitch/roll so IK and body agree.
    const cosP = Math.cos(pose.pitch), sinP = Math.sin(pose.pitch);
    const cosR = Math.cos(pose.roll), sinR = Math.sin(pose.roll);
    const hipLocal: Vec3 = tmpA, hipWorld: Vec3[] = tmpHips;
    const neutral: Vec3[] = tmpNeutral;
    for (let i = 0; i < 4; i++) {
      this.hipLocal(i, hipLocal);
      // roll about local Z, then pitch about local X, then yaw.
      let lx = hipLocal.x * cosR - hipLocal.y * sinR;
      let ly = hipLocal.x * sinR + hipLocal.y * cosR;
      let lz = hipLocal.z;
      const py = ly * cosP - lz * sinP;
      const pz = ly * sinP + lz * cosP;
      ly = py; lz = pz;
      // Spine flexion shifts fore/hind hips fore-aft in antiphase
      // (gathered vs extended gallop); zero at walk.
      const spineShift = g.spineFlex * r.len * 0.9 *
        Math.sin(TAU * (this.phase - .25)) * (i < 2 ? 1 : -1);
      lz += spineShift;
      hipWorld[i].x = gx + lx * cosY + lz * sinY;
      hipWorld[i].y = pose.bodyY + ly;
      hipWorld[i].z = gz - lx * sinY + lz * cosY;
      // Neutral hoof: under the hip, slightly wider than hip line
      // (stock stands a touch base-wide), on the terrain.
      const nx = hipLocal.x * 1.12, nz = hipLocal.z;
      neutral[i].x = gx + nx * cosY + nz * sinY;
      neutral[i].z = gz - nx * sinY + nz * cosY;
      neutral[i].y = inp.heightAt(neutral[i].x, neutral[i].z);
    }
    if (!this.seeded) {
      // Seed each leg in its correct gait state (stance progress /
      // mid-swing) so footfalls are in slot from frame one; seeding
      // all four planted synchronises them and the pattern never
      // recovers cleanly. Promotion from far tier passes its phase
      // as seedPhase and lands here.
      const sd = moving ? g.duty / Math.max(freq, .01) : .5;
      const wd = moving ? (1 - g.duty) / Math.max(freq, .01) : .38;
      for (let i = 0; i < 4; i++) {
        const L = this.legs[i];
        const local = ((this.phase - g.phase[i]) % 1 + 1) % 1;
        L.prevLocal = local;
        if (!moving || local < g.duty) {
          L.stance = true;
          const u = moving ? local / g.duty : .5;
          L.stanceT = u * sd;
          const leadT = clamp(sd * (.5 - u),
            -r.leg * .72 / Math.max(speed, .01),
            r.leg * .72 / Math.max(speed, .01));
          L.planted.x = neutral[i].x + inp.vx * leadT;
          L.planted.z = neutral[i].z + inp.vz * leadT;
          L.planted.y = inp.heightAt(L.planted.x, L.planted.z);
        } else {
          L.stance = false; L.idleStep = false;
          const u = (local - g.duty) / (1 - g.duty);
          L.swingDur = clamp(wd, .10, .95); L.swingT = u * L.swingDur;
          const cap = r.leg * .72;
          const trail = Math.min(sd * .5, cap / Math.max(speed, .01));
          L.from.x = neutral[i].x - inp.vx * (trail + L.swingT);
          L.from.z = neutral[i].z - inp.vz * (trail + L.swingT);
          L.from.y = inp.heightAt(L.from.x, L.from.z);
          const rem = L.swingDur - L.swingT;
          L.to.x = neutral[i].x + inp.vx * (rem + trail);
          L.to.z = neutral[i].z + inp.vz * (rem + trail);
          L.to.y = inp.heightAt(L.to.x, L.to.z);
        }
      }
      this.seeded = true;
    }

    const stanceDur = moving ? g.duty / Math.max(freq, .01) : .5;
    // Plan-view reach radius from hip: leg sweep plus spine
    // extension at gallop/bound (without it a dog's gallop stride
    // is geometrically impossible for its leg length).
    const hipY = r.leg + (r.withers - r.leg) * .38;
    const segSum = r.upper + r.lower;
    const vert = Math.max(.1, hipY - r.fetlock) + g.bob;
    const segReach = Math.sqrt(Math.max(.01,
      segSum * segSum - vert * vert));
    const maxReach = segReach * .85 + g.spineFlex * r.len * .2;
    const swingDur = moving ? (1 - g.duty) / Math.max(freq, .01) : .38;
    let idleSwinging = this.legs.some(L => !L.stance && L.idleStep);

    for (let i = 0; i < 4; i++) {
      const L = this.legs[i], P = pose.legs[i];
      P.event = null;
      const local = ((this.phase - g.phase[i]) % 1 + 1) % 1;
      // Rotational velocity of this hip: omega x r (yaw only).
      this.hipLocal(i, hipLocal);
      // Hip world offset from body centre:
      const ox = hipWorld[i].x - gx, oz = hipWorld[i].z - gz;
      // v_rot = omega(Y) x offset = (omega*oz, -omega*ox) for
      // forward=(sin,cos) convention with yaw increasing CCW from
      // above in XZ (three.js rotationY). Sign verified in tests
      // by turn-in-place stepping direction.
      const vrx = inp.yawRate * oz, vrz = -inp.yawRate * ox;
      const hvx = inp.vx + vrx, hvz = inp.vz + vrz;

      if (L.stance) {
        L.stanceT += dt;
        // Liftoff when local phase crosses duty (moving), or when
        // the planted hoof is stranded far from neutral (stop,
        // turn, push): idle/settle step, one leg at a time.
        const crossed = moving && ((L.prevLocal < g.duty && local >= g.duty) ||
          // Touchdown drifted past its phase slot: cap stance
          // duration or the leg waits a whole extra cycle.
          L.stanceT > stanceDur * 1.15);
        const dxn = L.planted.x - neutral[i].x;
        const dzn = L.planted.z - neutral[i].z;
        const offN = Math.hypot(dxn, dzn);
        // Emergency liftoff only: schedule missed (speed collapsed
        // mid-stance) or reach limit hit at gallop. A plain offset
        // threshold synchronises all four legs and destroys the
        // footfall pattern — that was the shipped puppet's disease
        // in a new form; phase schedule owns normal liftoff.
        const strandThr = Math.min(segReach * .82,
          r.leg * (.52 + .5 * g.intensity));
        // Only trailing/lateral offset strands a leg: a hoof that
        // just landed ahead of neutral at gallop is at full lead,
        // not stranded — liftoff there collapses foreleg duty.
        const along = speed > .01
          ? (dxn * inp.vx + dzn * inp.vz) / speed : 0;
        const lateral = Math.sqrt(Math.max(0, offN * offN - along * along));
        const strandOff = speed > .01
          ? Math.max(-along, lateral) : offN;
        const stranded = moving && strandOff > strandThr &&
          (L.stanceT > stanceDur * .35 || strandOff > segReach * .85);
        const settle = !moving && !idleSwinging &&
          Math.hypot(dxn, dzn) > r.leg * .07;
        if (crossed || stranded || settle) {
          L.stance = false; L.idleStep = !moving;
          if (L.idleStep) idleSwinging = true;
          L.swingT = 0;
          L.swingDur = clamp(swingDur, .10, .95);
          if (moving && freq > .01) {
            // Re-lock to the footfall schedule: swing lasts until
            // this leg's next touchdown slot. At steady gait that
            // equals the scheduled swing; after a disturbance
            // (push, dodge, gait blend) it stretches/compresses
            // one swing instead of drifting out of pattern forever.
            let until = (((g.phase[i] - this.phase) % 1) + 1) % 1 / freq;
            if (until < L.swingDur * .35) until += 1 / freq;
            L.swingDur = clamp(until, .12, 1.0);
          }
          L.from.x = L.planted.x; L.from.y = L.planted.y;
          L.from.z = L.planted.z;
          // Raibert target: neutral at predicted touchdown pose
          // plus half the stance travel of THIS hip (linear +
          // rotational), so the hoof lands ahead and sweeps back
          // through neutral at mid-stance. Lateral velocity is
          // included: dodge steps land sideways.
          const td = L.swingDur;
          let tx = neutral[i].x + hvx * (td + stanceDur * .5);
          let tz = neutral[i].z + hvz * (td + stanceDur * .5);
          // Reach clamp in plan view: never target beyond a
          // comfortable stride radius from predicted hip.
          const phx = hipWorld[i].x + inp.vx * td;
          const phz = hipWorld[i].z + inp.vz * td;
          const rx = tx - phx, rz = tz - phz;
          const rd = Math.hypot(rx, rz), maxR = maxReach;
          if (rd > maxR) { tx = phx + rx / rd * maxR;
            tz = phz + rz / rd * maxR; }
          L.to.x = tx; L.to.z = tz;
          L.to.y = inp.heightAt(tx, tz);
          P.event = 'liftoff';
        }
      }
      if (!L.stance) {
        // Mid-swing retarget: if the body braked or accelerated
        // since liftoff, the original target lands out of reach
        // and the hoof drags on touchdown. Re-aim with current
        // velocity until the last quarter of swing, then commit.
        if (moving && !L.idleStep && L.swingT < L.swingDur * .75) {
          const rem = Math.max(0, L.swingDur - L.swingT);
          let tx = neutral[i].x + hvx * (rem + stanceDur * .5);
          let tz = neutral[i].z + hvz * (rem + stanceDur * .5);
          const phx = hipWorld[i].x + inp.vx * rem;
          const phz = hipWorld[i].z + inp.vz * rem;
          const rx = tx - phx, rz = tz - phz;
          const rd = Math.hypot(rx, rz);
          if (rd > maxReach) { tx = phx + rx / rd * maxReach;
            tz = phz + rz / rd * maxReach; }
          const k = 1 - Math.exp(-dt / .08);
          L.to.x += (tx - L.to.x) * k;
          L.to.z += (tz - L.to.z) * k;
          L.to.y = inp.heightAt(L.to.x, L.to.z);
        }
        L.swingT += dt;
        const u = clamp(L.swingT / L.swingDur, 0, 1);
        if (u >= 1) {
          L.stance = true; L.stanceT = 0; L.idleStep = false;
          L.planted.x = L.to.x; L.planted.z = L.to.z;
          L.planted.y = inp.heightAt(L.to.x, L.to.z);
          P.event = 'touchdown';
        }
      }
      L.prevLocal = local;

      // --- Resolve hoof world position for this frame ---
      let hoofX: number, hoofY: number, hoofZ: number, u: number;
      if (L.stance) {
        hoofX = L.planted.x; hoofY = L.planted.y; hoofZ = L.planted.z;
        u = moving ? clamp(L.stanceT / stanceDur, 0, 1) : .5;
        // Load curve: rises after touchdown, peaks mid-stance,
        // unloads to toe-off. Gallop peaks higher (fewer legs down).
        const peak = .55 + .65 * (1 - g.duty);
        const target = moving
          ? peak * Math.pow(Math.sin(Math.PI * clamp(u, 0, 1)), .7)
          : .25;
        L.load += (target - L.load) * Math.min(1, dt * 18);
        // Hoof pitch: flat-ish at touchdown, rolls over toe late.
        P.hoofPitch = moving ? lerp(-.10, .34, smooth(clamp((u - .55) / .45, 0, 1)))
          : 0;
      } else {
        u = clamp(L.swingT / L.swingDur, 0, 1);
        const e = smooth(u);
        hoofX = lerp(L.from.x, L.to.x, e);
        hoofZ = lerp(L.from.z, L.to.z, e);
        const liftH = (L.idleStep ? r.leg * .10 : g.lift) *
          (1 + mud * .6);
        // Clearance over the higher endpoint + terrain between:
        // sample midpoint ground so a ridge/step edge is cleared.
        const midY = inp.heightAt((L.from.x + L.to.x) / 2,
          (L.from.z + L.to.z) / 2);
        const baseY = Math.max(lerp(L.from.y, L.to.y, e),
          midY - liftH * .4);
        hoofY = baseY + liftH * Math.pow(Math.sin(Math.PI * u), .85);
        L.load += (0 - L.load) * Math.min(1, dt * 18);
        P.hoofPitch = lerp(.30, -.12, smooth(u)); // toe drag -> reach
      }
      // Rested hind leg: hoof drawn forward/under, fetlock cocked.
      const isRest = inp.restLeg === LEGS[i] && i >= 2;
      if (isRest && L.stance) {
        const fwd = r.leg * .30 * this.restAmt;
        hoofX += sinY * fwd; hoofZ += cosY * fwd;
        hoofY = inp.heightAt(hoofX, hoofZ);
        P.hoofPitch = .5 * this.restAmt;
        L.load *= 1 - .55 * this.restAmt;
      }
      P.stance = L.stance; P.u = u; P.load = clamp(L.load, 0, 1.4);
      P.fetlockDrop = r.compliance * clamp(L.load, 0, 1.2) +
        (isRest ? r.fetlock * .45 * this.restAmt : 0);
      P.hip.x = hipWorld[i].x; P.hip.y = hipWorld[i].y;
      P.hip.z = hipWorld[i].z;
      P.hoof.x = hoofX; P.hoof.y = hoofY; P.hoof.z = hoofZ;
      // Ankle target above hoof by fetlock length minus drop.
      const ankleY = hoofY + Math.max(.02, r.fetlock - P.fetlockDrop);
      // Pole: forelegs knee forward, hind hock backward, in body
      // frame; slight outward splay so knees clear the barrel.
      const poleSign = i < 2 ? 1 : -1;
      const outSign = (i === 0 || i === 2) ? 1 : -1;
      const plx = outSign * .18, plz = poleSign;
      const poleX = plx * cosY + plz * sinY;
      const poleZ = -plx * sinY + plz * cosY;
      solveTwoBone(P.hip.x, P.hip.y, P.hip.z,
        hoofX, ankleY, hoofZ, r.upper, r.lower,
        poleX, -.15, poleZ, P.knee, P.ankle);
      P.reachClamped =
        Math.hypot(P.ankle.x - hoofX, P.ankle.y - ankleY,
          P.ankle.z - hoofZ) > .001;
      if (P.reachClamped) { // hoof follows the solved ankle down
        P.hoof.x = P.ankle.x; P.hoof.z = P.ankle.z;
        P.hoof.y = Math.max(hoofY,
          P.ankle.y - Math.max(.02, r.fetlock - P.fetlockDrop));
      }
    }
    return pose;
  }
}

// Scratch (module-level: planners are stepped sequentially on one
// thread; do not re-enter step() from heightAt).
const tmpA: Vec3 = { x: 0, y: 0, z: 0 };
const tmpHips: Vec3[] = [0, 1, 2, 3].map(() => ({ x: 0, y: 0, z: 0 }));
const tmpNeutral: Vec3[] = [0, 1, 2, 3].map(() => ({ x: 0, y: 0, z: 0 }));
