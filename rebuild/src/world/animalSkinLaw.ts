// Drive95 lane-animals + Drive96 lane-horse: pure clip/pose law
// for the Sketchfab GLB skins (horse/cow/dog; camel idle lives
// in camelAmbient). No three import — node-testable like
// gaitEvents.
//
// Source-clip reality (measured from the downloaded GLBs):
// - Horse (Ayan): ONE clip, a 1.04 s gallop cycle, no walk/idle.
//   Drive95 weight-blended that gallop toward bind for walk/trot:
//   a slow-motion gallop with gallop footfalls (fore pair, then
//   hind pair) at walk speed, stance hoof sweeping ~0.42 m while
//   the body travelled 1.47 m/stride — heavy skate, wrong gait.
//   Drive96: legs are PROCEDURAL at walk/trot/canter (horsePose
//   below, driven by the sim gait phase so hoof dust/sound/rider
//   stay in sync), the authored clip is phase-locked to the same
//   sim phase and supplies spine/neck/tail/hair secondary motion
//   at low weight, rising to full weight only at gallop where
//   its authored spine flex beats a procedural leg override.
//   Idle = clip weight 0 + procedural angles 0 (bind stand, all
//   four hooves measured at y=0 in the GLB).
// - Cow (kenchoo/Zainnaufal): ONE 13.3 s idle/graze clip, legs
//   static. Walk adds a procedural hip/knee swing overlay in
//   animalSkins (cowLegSwing below); idle/graze is authored.
// - Dog (Animal Animator wolf -> street dog): real idle/walk/
//   trot/gallop/sniff/sit clips, crossfaded by speed/state.
import { horseGaitLaw } from './horseRide.ts';
import { horsePhaseOffsets, bovineGait } from './gaitEvents.ts';

export type SkinSpecies = 'horse' | 'cow' | 'dog';

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const sstep = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const fract = (x: number) => x - Math.floor(x);

/** Measured GLB geometry (probe of public/assets/horse.glb):
 *  fore pivot (upper_arm) y .96 m, hoof under it at bind; hind
 *  pivot (thigh) y 1.27 m, toe-bone radius from pivot 1.08 m.
 *  Local +X rotation on every leg bone swings the toe forward
 *  (+Z, head direction) — the hinge axis. Fore knee (forearm)
 *  folds negative, hind shin folds negative, hind foot (hock/
 *  fetlock) folds positive, matching the authored clip signs. */
export const HORSE_FORE_L = .88, HORSE_HIND_L = 1.07;
/** Toe-z sensitivity (m per rad, measured): knee/fetlock motion
 *  shifts the toe fore-aft; stance hip compensates so the toe
 *  track stays linear. [knee, fetlock] per leg type. */
const TOE_Z_SENS: [number, number][] = [[.45, .11], [.80, .39]];
export const HORSE_CLIP_DUR = 1.0417;
/** Clip phase offset: authored FL touchdown sits at clip frac
 *  ~.40, sim gallop FL touchdown at cyc .20 (offset .45, u =
 *  fract(cyc-off+.25)=0), so clip frac = cyc + .20 aligns them. */
export const HORSE_CLIP_PHASE_OFF = .20;

export interface HorseLegPose { hip: number; knee: number;
  fetlock: number; stance: boolean;
  /** Shoulder/hip slide down (m, world Y) cancelling pendulum
   *  arc lift at stance extremes — the scapula glide a real
   *  horse uses; capped so skinning stretch stays small. */
  drop: number }
export interface HorsePose {
  legs: HorseLegPose[]; // FL FR RL RR, local-X deltas (rad)
  bob: number; pitch: number; roll: number; neck: number;
  clipWeight: number; procWeight: number;
  amp: number; freq: number; duty: number; halfSweep: number;
  offsets: number[];
}

/** Clip weight by speed: a whisper of spine/tail at walk, full
 *  authored gallop only once procedural legs hand over. */
const CLIP_W: [number, number][] = [[0, 0], [.6, .07], [1.2, .09],
  [2.2, .11], [3.2, .14], [4.8, .22], [6.5, .34], [9.5, .75],
  [12, .92], [16.67, 1]];
function clipWeightAt(v: number): number {
  for (let i = 1; i < CLIP_W.length; i++) {
    if (v <= CLIP_W[i][0]) {
      const [v0, w0] = CLIP_W[i - 1], [v1, w1] = CLIP_W[i];
      return w0 + (w1 - w0) * (v - v0) / (v1 - v0); } }
  return 1;
}

/** Drive96 procedural horse gait. `phase` is the sim gait phase
 *  (radians, Animals.skinFeed): it already integrates the
 *  no-skate cadence law, reverses when backing, steps in place
 *  on turn-on-haunches and crawls airborne — the skin inherits
 *  all of that by posing from phase instead of its own clock.
 *
 *  Hoof trajectory per leg (u = fract(cyc-off+.25), u=0 is
 *  touchdown, offsets/duty from the sim tables: walk 4-beat
 *  lateral sequence duty .60, trot diagonal duty .40, canter
 *  3-beat duty .28):
 *  - stance: hoof z linear front->back, hip = asin(z/L), so
 *    hoof horizontal speed relative to the body is exactly
 *    -v (halfSweep = v*duty/(2*freq)) — no foot skate by
 *    construction, not by retiming a gallop clip.
 *  - swing: hip protracts past the touchdown angle then
 *    retracts into the plant (derivative matched to stance at
 *    touchdown, zero at liftoff), knee folds for clearance,
 *    fetlock counter-rotates so the hoof lands flat.
 *  - stance yield: small knee give after touchdown, fetlock
 *    extension into push-off at liftoff.
 *  Body bob/pitch/roll/neck nod are phase-locked harmonics;
 *  bob cancels most of the pendulum-arc hoof lift at stance
 *  extremes. procWeight fades the leg override out 7.5->11 m/s
 *  (authored gallop legs + spine take over; at 60 km/h the
 *  clip geometry cannot sweep 1.36 m in an 82 ms stance, so
 *  some skate is a geometry limit there, not a tuning miss). */
/** Drive183 gallop proc floor, UNMEASURED middle .40/.50/.60 sweep. */
export const HORSE_GALLOP_PROC_FLOOR = .5;
export function horsePose(speed: number, phase: number,
    airborne = false): HorsePose {
  const v = Number.isFinite(speed) ? Math.max(0, speed) : 0;
  const ph = Number.isFinite(phase) ? phase : 0;
  const law = horseGaitLaw(v);
  const { amp, freq, duty } = law;
  const offsets = horsePhaseOffsets(amp);
  const cyc = ph / (Math.PI * 2);
  // Drive126 Delta A: identity halfSweep uncapped in the return
  // (tests/dust read it); per-leg caps below bound the pose.
  // Gallop needs .682 m: fore L=.88 cannot reach it (asin .88),
  // hind L=1.07 can reach .66. One .60 cap under-swept both.
  const halfSweep = freq > .01 ? v * duty / (2 * freq) : 0;
  const moveB = sstep(.04, .4, v);
  const canterB = sstep(4.6, 6.5, v);
  const legs: HorseLegPose[] = [];
  for (let leg = 0; leg < 4; leg++) {
    const fore = leg < 2;
    const L = fore ? HORSE_FORE_L : HORSE_HIND_L;
    const hs = Math.min(halfSweep, fore ? .60 : .66);
    const A = Math.asin(Math.min(.92, hs / L));
    const u = fract(cyc - offsets[leg] + .25);
    let hip = 0, knee = 0, fetlock = 0;
    const stance = u < duty;
    if (stance) {
      const s = duty > 0 ? u / duty : 0;
      const zDes = hs * (1 - 2 * s);
      const hip0 = Math.asin(Math.max(-.92, Math.min(.92, zDes / L)));
      // Yield: knee gives under load early, recovers by liftoff.
      const give = Math.sin(Math.PI * Math.min(1, s * 1.35)) ** 2;
      knee = (fore ? -.10 : -.06) * give * moveB
        * Math.min(1, amp / .46);
      // Fetlock: flat hoof early, extension (toe-off) late.
      fetlock = fore
        ? -.35 * hip0 - .5 * knee + .26 * sstep(.72, 1, s) * moveB
        : -.30 * hip0 - .9 * knee - .18 * sstep(.72, 1, s) * moveB;
      // Compensate knee/fetlock toe-z shift: toe track linear.
      const [sk, sf] = TOE_Z_SENS[fore ? 0 : 1];
      hip = Math.asin(Math.max(-.92, Math.min(.92,
        (zDes - sk * Math.sin(knee) - sf * Math.sin(fetlock)) / L)));
    } else {
      const s = (u - duty) / Math.max(.05, 1 - duty);
      // Swing endpoints match stance endpoints exactly (hip
      // includes toe-z compensation, fetlock includes toe-off
      // extension) — mismatched formulas snapped the fetlock
      // .29 rad in one frame at liftoff (measured).
      const sf = TOE_Z_SENS[fore ? 0 : 1][1];
      const fetEnd = (fore ? .35 * A + .26 * moveB
        : .30 * A - .18 * moveB);
      const fetStart = (fore ? -.35 : -.30) * A;
      const hipStart = Math.asin(Math.max(-.92, Math.min(.92,
        (-hs - sf * Math.sin(fetEnd)) / L)));
      const hipEnd = Math.asin(Math.max(-.92, Math.min(.92,
        (hs - sf * Math.sin(fetStart)) / L)));
      // Protraction overshoot + retraction into the plant.
      // Derivative-matched B blows up at low duty (canter hip
      // overshoot measured 1.26 rad); cap it — a brief plant
      // scuff beats a foreleg kicked to 72 degrees.
      const B = Math.min(.30 * A,
        .8 * Math.tan(A) * (1 - duty) / (Math.PI * duty));
      hip = hipStart + (hipEnd - hipStart)
          * (.5 - .5 * Math.cos(Math.PI * s))
        + B * Math.sin(Math.PI * s)
        - .5 * B * Math.sin(2 * Math.PI * s);
      const fold = Math.sin(Math.PI * Math.pow(s, .92)) ** 1.15;
      const foldAmp = fore
        ? Math.min(1.0, .08 + amp * .38 + .22 * canterB)
        : Math.min(.85, .08 + amp * .35 + .22 * canterB);
      knee = -foldAmp * fold * moveB;
      fetlock = fore
        ? -.30 * hip - .55 * knee
        : -.25 * hip - 1.05 * knee;
      // Decay the toe-off extension into early swing.
      const fetBase0 = (fore ? -.30 : -.25) * hipStart;
      fetlock += (fetEnd - fetBase0) * (1 - s) ** 2.5;
    }
    const drop = Math.min(fore ? .050 : .045,
      .55 * L * (1 - Math.cos(hip))) * moveB;
    legs.push({ hip, knee, fetlock, stance, drop });
  }
  // Body bob/pitch/roll: harmonics least-squares fitted against
  // measured stance hoof heights on the real GLB bones (Drive96
  // probe, speeds .6-6.5 m/s), scaled by arc-lift factor g.
  // They cancel part of the pendulum arc; leg drop (above) and
  // a small mean body drop cancel most of the rest. Residual
  // stance hoof height is ~+-3 cm (was +8/-3 cm unfitted, and
  // the Drive95 gallop-blend floated hind hooves ~8 cm).
  const g = Math.min(1.8, (Math.min(halfSweep, .60) / .441) ** 2)
    * moveB; // .60: bob fit range, Delta A cap is per-leg
  const c1 = Math.cos(2 * Math.PI * cyc), s1 = Math.sin(2 * Math.PI * cyc);
  const c2 = Math.cos(4 * Math.PI * cyc), s2 = Math.sin(4 * Math.PI * cyc);
  const c4 = Math.cos(8 * Math.PI * cyc), s4 = Math.sin(8 * Math.PI * cyc);
  const bob = .8 * (g * (-.0005 * c1 - .0048 * s1 - .0104 * c2
      + .0104 * s2 + .0007 * c4 - .0191 * s4)
    + canterB * moveB * (-.0168 * c1 - .0092 * s1)) - .012 * g;
  const pitch = g * (.0087 * c1 - .0118 * s1 + .0071 * c2
      - .0179 * s2)
    + canterB * moveB * (-.0544 * c1 - .0004 * s1);
  const roll = .7 * g * (-.0299 * c1 - .0329 * s1 - .0300 * c2
    - .0021 * s2);
  const neck = moveB * ((1 - canterB)
    * .045 * Math.sin(4 * Math.PI * cyc + 2.4)
    + canterB * .07 * Math.sin(2 * Math.PI * cyc + .4));
  // Floor .4 even at 60 km/h: authored legs alone skate ~73%
  // of ground speed (measured); blending 40% procedural gallop
  // legs cuts that roughly in half while spine/neck/tail stay
  // authored. Airborne: pure clip suspension pose.
  // Drive126: floor .5 (was .4), middle of the Delta A sweep
  // .40/.50/.60. UNMEASURED: integrator bone-tracks all three
  // at 16.67 m/s and keeps the best median/p90; do not claim
  // gallop skate < 13.4% median / 44% p90 until measured.
  const procWeight = airborne ? 0
    : 1 - (1 - HORSE_GALLOP_PROC_FLOOR) * sstep(7.5, 11, v);
  const clipWeight = airborne
    ? Math.max(clipWeightAt(v), .9) : clipWeightAt(v);
  return { legs, bob, pitch, roll, neck, clipWeight, procWeight,
    amp, freq, duty, halfSweep, offsets };
}

export interface HorseClipLaw { weight: number; timeScale: number }
/** Compat wrapper (Drive95 tests/callers): clip weight from the
 *  Drive96 law; timeScale is the phase-lock equivalent — the
 *  clip now plays at the sim cadence, so timeScale = freq x
 *  clip duration (1.0 = authored cadence). Airborne holds the
 *  suspension pose (sim phase crawls at .3x in the air). */
export function horseClipLaw(speed: number,
    airborne = false): HorseClipLaw {
  const p = horsePose(speed, 0, airborne);
  return { weight: p.clipWeight,
    timeScale: airborne ? .18 : p.freq * HORSE_CLIP_DUR };
}

export type DogClip = 'idle' | 'sniff' | 'sit' | 'walk' | 'trot' | 'gallop';
export interface DogClipLaw { clip: DogClip; timeScale: number }
/** Dog clip by sim speed/state. Stationary: sniff while the sim
 *  grazes/sniffs, sit for a seed-stable share of long idles
 *  (idleT = seconds stationary), else idle. Moving clips retime
 *  toward ground speed, clamped so legs never blur or crawl. */
export function dogClipLaw(speed: number, state: string,
    idleT: number, seed: number, prev = ''): DogClipLaw {
  const s = Number.isFinite(speed) ? Math.max(0, speed) : 0;
  // Drive125 B2: +-15% hysteresis so boundary hover cannot flicker.
  const rank: Record<string, number> = { idle: 0, sniff: 0, sit: 0,
    walk: 1, trot: 2, gallop: 3 };
  const pr = rank[prev] ?? -1;
  const edge = (base: number, lvl: number) =>
    base * (pr >= lvl ? .85 : pr >= 0 && pr < lvl ? 1.15 : 1);
  if (s > edge(3.4, 3)) return { clip: 'gallop',
    timeScale: Math.min(2.1, Math.max(.8, s / 4.2)) };
  if (s > edge(1.55, 2)) return { clip: 'trot',
    timeScale: Math.min(2, Math.max(.7, s / 2.1)) };
  if (s > edge(.18, 1)) return { clip: 'walk',
    timeScale: Math.min(2.2, Math.max(.6, s / .95)) };
  if (state === 'graze' || state === 'eat')
    return { clip: 'sniff', timeScale: 1 };
  if (idleT > 9 && ((seed * 7.13) % 1) < .45)
    return { clip: 'sit', timeScale: 1 };
  return { clip: 'idle', timeScale: 1 };
}

/** Drive125 Q1+Q2 cow gait (probed 2026-12-24 on cow.glb FK:
 *  local +X hip swings toe +Z toward head on all 4 legs;
 *  knee +X toe forward/up, so fore carpus folds -, hind +;
 *  pivot->toe L fore ~.93 hind ~.87). Stance hoof z linear,
 *  hip=asin(z/L): hoof speed exactly -v. Swing hip=-amp*cos
 *  (continuous both ends), knee sin envelope. amp carries
 *  duty: asin(stride*duty/(2L)) (omitting duty over-sweeps
 *  66% at walk). leg 0..3 = FL FR RL RR, u=0 touchdown. */
export const COW_TOUCHDOWN = [.25, .75, 0, .5];
export const COW_SIM_LEG = .6936;
export const COW_FORE_L = .93, COW_HIND_L = .87;
export interface CowLegPose { hip: number; knee: number;
  stance: boolean; drop: number }
export interface CowPose { legs: CowLegPose[]; grazeW: number;
  moveB: number; amp: number; duty: number; freq: number;
  halfSweep: number }
export function cowPose(speed: number, phase: number): CowPose {
  const v = Number.isFinite(speed) ? Math.max(0, speed) : 0;
  const ph = Number.isFinite(phase) ? phase : 0;
  const gait = bovineGait(v, COW_SIM_LEG);
  const duty = gait.duty, freq = gait.rate / (Math.PI * 2);
  const stride = freq > .01 ? v / freq : 0;
  const halfSweep = stride * duty / 2;
  const moveB = sstep(.04, .4, v);
  const grazeW = .25 + .75 * (1 - sstep(.1, .5, v));
  const cyc = ph / (Math.PI * 2);
  const legs: CowLegPose[] = [];
  for (let leg = 0; leg < 4; leg++) {
    const fore = leg < 2;
    const L = fore ? COW_FORE_L : COW_HIND_L;
    const amp = Math.asin(Math.max(-.92, Math.min(.92,
      stride * duty * moveB / (2 * L))));
    const u = fract(cyc - COW_TOUCHDOWN[leg]);
    let hip = 0, knee = 0;
    const stance = u < duty;
    if (stance) {
      const z = halfSweep * moveB * (1 - 2 * u / duty);
      hip = Math.asin(Math.max(-.92, Math.min(.92, z / L)));
    } else {
      const sw = (u - duty) / Math.max(.05, 1 - duty);
      hip = -amp * Math.cos(Math.PI * sw);
      knee = (fore ? -1 : 1)
        * Math.max(0, Math.sin(Math.PI * sw)) * amp * 1.15;
    }
    const drop = stance
      ? Math.min(.05, .55 * L * (1 - Math.cos(hip))) : 0;
    legs.push({ hip, knee, stance, drop });
  }
  return { legs, grazeW, moveB,
    amp: Math.asin(Math.max(-.92, Math.min(.92,
      stride * duty / (2 * COW_FORE_L)))),
    duty, freq, halfSweep };
}
export function cowLegSwing(leg: number, phase: number,
    speed: number): { hip: number; knee: number } {
  const p = cowPose(speed, phase).legs[leg & 3];
  return { hip: p.hip, knee: p.knee };
}

/** Shared quadruped leg (camel; cow keeps its probed inline
 *  form). u=0 touchdown, u=duty liftoff; stance hoof z linear
 *  +halfSweep->-halfSweep, hip=asin(z/L) so stance hoof speed
 *  is exactly -v when halfSweep carries duty. Swing
 *  hip=-amp*cos(pi*sw), knee sin envelope, 0 at both ends. */
export interface QuadLegPose { hip: number; knee: number;
  stance: boolean }
function quadLeg(u: number, duty: number, halfSweep: number,
    legLen: number, moveB: number, kneeSign: number): QuadLegPose {
  const amp = Math.asin(Math.max(-.92, Math.min(.92,
    halfSweep * moveB / legLen)));
  if (u < duty) {
    const z = halfSweep * moveB * (1 - 2 * u / duty);
    return { hip: Math.asin(Math.max(-.92, Math.min(.92,
      z / legLen))), knee: 0, stance: true }; }
  const sw = (u - duty) / Math.max(.05, 1 - duty);
  return { hip: -amp * Math.cos(Math.PI * sw),
    knee: kneeSign * Math.max(0, Math.sin(Math.PI * sw))
      * amp * .9, stance: false };
}

/** Camel pacing law: ipsilateral pairs FL+RL / FR+RR, slight
 *  fore lead, duty .55. No-skate identity freq =
 *  v*duty/(2*halfSweep), halfSweep = L*sin(amp): root speed
 *  MUST equal `speed` or the stance hoof skates by the gap.
 *  Geometry FK-measured from camel.glb node hierarchy
 *  2026-12-24 (JSON only, skinned verts unchecked): hip pivots
 *  FrontLeg/BackLeg y=1.057, foot joints y=.071 => L=.99;
 *  hinge is local Y (not X): +Y swings toe -Z on .L, +Z on .R
 *  => hip sign -1 left / +1 right for +hip = toe forward.
 *  Knee (FrontUpLeg/BackUpLeg) hinge local X, +X toe -Z both
 *  sides; fore fold sign +, hind - (PROBE: hind unverified).
 *  Foot joints are root-level, NOT leg descendants: caller
 *  must counter-rotate them or the ankle tears (camelAmbient).
 *  leg 0..3 = FL FR RL RR. */
export const CAMEL_TOUCHDOWN = [0, .5, .06, .56];
export const CAMEL_DUTY = .55, CAMEL_AMP = .30;
export const CAMEL_LEG_L = .99;
export const CAMEL_HIP_SIGN = [-1, 1, -1, 1]; // FL FR RL RR
export interface CamelPose { legs: QuadLegPose[]; moveB: number;
  duty: number; freq: number; halfSweep: number; amp: number }
export function camelPose(speed: number, phase: number): CamelPose {
  const v = Number.isFinite(speed) ? Math.max(0, speed) : 0;
  const ph = Number.isFinite(phase) ? phase : 0;
  const halfSweep = CAMEL_LEG_L * Math.sin(CAMEL_AMP);
  const freq = v > .01 ? v * CAMEL_DUTY / (2 * halfSweep) : 0;
  const moveB = sstep(.03, .35, v);
  const cyc = ph / (Math.PI * 2);
  const legs: QuadLegPose[] = [];
  for (let leg = 0; leg < 4; leg++) {
    const p = quadLeg(fract(cyc - CAMEL_TOUCHDOWN[leg]),
      CAMEL_DUTY, halfSweep, CAMEL_LEG_L, moveB, leg < 2 ? 1 : -1);
    legs.push({ ...p, hip: CAMEL_HIP_SIGN[leg] * p.hip }); }
  return { legs, moveB, duty: CAMEL_DUTY, freq, halfSweep,
    amp: CAMEL_AMP };
}

/** GLB skin cull: beyond this the procedural-era distance hides
 *  the skin and stops its mixer (village sightlines are <70 m;
 *  the ridden horse is always near). */
export const SKIN_CULL_M = 72;
export function skinLive(distM: number, ridden: boolean): boolean {
  return ridden || (Number.isFinite(distM) && distM <= SKIN_CULL_M);
}
/** Drive126 far law: root ALWAYS visible (the Drive125 half-fix
 *  kept the root drawn but froze yaw/pose past 72 m while the
 *  sim walked on = statue-slide). Past SKIN_FAR_M the mixer/
 *  pose tick at 10 Hz if moving, freeze if stationary, shadows
 *  off; resume inside SKIN_NEAR_M. 12 m hysteresis centred on
 *  the old 72 m cull: boundary hover cannot flicker. Ridden or
 *  NaN distance fails visible/near, never ghost. skinLive above
 *  stays as the compat pin; new callers use skinNearStep. */
export const SKIN_FAR_M = 78;
export const SKIN_NEAR_M = 66;
export function skinNearStep(near: boolean, distM: number,
    ridden: boolean): boolean {
  if (ridden || !Number.isFinite(distM)) return true;
  return near ? distM <= SKIN_FAR_M : distM < SKIN_NEAR_M;
}

/** Drive183 far tick: bound root travel/pose tick <=.2m; idle 2Hz;
 * remainder preserved clamped. */
export function farTickStep(acc: number, dt: number, spd: number):
    { tick: boolean; stepDt: number; acc: number } {
  const interval = spd > .18 ? Math.min(.1, .2 / spd) : .5;
  const a = acc + Math.max(0, Number.isFinite(dt) ? dt : 0);
  if (a < interval) return { tick: false, stepDt: 0, acc: a };
  return { tick: true, stepDt: Math.min(.5, a),
    acc: Math.min(a - interval, .1) };
}
