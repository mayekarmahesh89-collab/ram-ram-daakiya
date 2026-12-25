// Drive58 w02 rideable horse + Drive60 w03: 60 km/h gallop, Space
// jump over fences, gait shake, two-point rider. Pure ride law
// (no THREE, no DOM). The rendered horse owns leg animation
// (animals.ts horseGait table + vertex shader, amp/freq/duty keyed
// to actual displacement speed); this module decides how fast,
// which way, and how high a RIDDEN horse moves.
//
// Speed honesty: 16.67 m/s = 60.0 km/h is racehorse sprint, not a
// village ghoda's cruise (real gallop ~40-48, canter ~25). Ratin
// asked for 60 by name (2026-12-22 voice), so Shift+W builds
// through canter to a genuine 60 on the HUD — 55 km/h in ~4.7 s /
// ~40 m, 60 in ~5.5 s (Drive63 lane05 measured; was 5.7/6.6 s),
// turns open to a ~40 m radius, braking from 60 needs ~25 m.
// Drive63 lane05: canter is a SUSTAINABLE gait, not just a speed
// passed through — W alone held from canter-or-faster settles at
// canter 6.5 (23 km/h, the fence-approach gait); W from rest/trot
// stays trot. Before, releasing Shift at any speed targeted trot,
// so the only jump approaches were 11 km/h trot (capsule crossing
// time longer than the clearance window: a 1.2 m fence was
// mathematically unclearable) or full gallop.
export const HORSE_RIDE = {
  mountRange: 1.6,
  trot: 3.2, canter: 6.5, gallop: 16.67, reverse: -1.2,
  jumpMinSpeed: 2.6,
  jumpClearMax: 1.35,
  jumpTuck: .58,
  // Drive67 lane11: seatY was 1.48, but the saddle top at the
  // sit point (animals.ts saddle ell, tack exempt from
  // shapeBarrel) is 1.62 and the barrel top ~1.55 — the butt
  // sat 14cm INSIDE the saddle, pelvis (seatY+.09=1.57) below
  // the saddle surface. seatY = saddle top - 10mm compression,
  // same band as vehicle cushions. Rein/stirrup shift with it
  // (+.13) so the lane15 reach model is unchanged; sole =
  // stirrupY-.145 = .965, seat-sole .645.
  seatY: 1.61,
  riderOriginY: 1.61 + .09 - .886,
  // Drive63 lane15 reach fix: rein (1.52, z.55) modelled
  // shoulder->wrist .70-.75m at every gait vs arm .544/clamp
  // .533 — hands stopped ~20cm short of the rein point, dangling
  // toward the withers. Stirrup ankle .82 modelled hip->ankle
  // .80 idle / .91 gallop (seatLift raises the pelvis, stirrup
  // stays) vs leg .776/clamp .760 — feet pulled up off the
  // stirrup. Rein hands now just above the withers (1.70, z.40:
  // modelled .51, elbows bent), stirrup ankle .98/x.33 (sole
  // .835, short jumping stirrup: modelled leg .64 idle / .76
  // gallop two-point). horseRide.test.ts gates both.
  stirrupY: 1.11, stirrupX: .33, stirrupZ: .02,
  reinY: 1.83, reinX: .16, reinZ: .40,
} as const;
export interface RideInput { throttle: number; steer: number;
  gallop: boolean; jump?: boolean;
  /** Drive67 lane03: ground under the hooves (height.ts surfaceAt
   *  grip/roll + water/mud depth + grade along heading). Absent =
   *  firm flat (unit tests, pre-Drive67 behaviour byte-identical). */
  ground?: RideGround }
export interface RideGround { grip: number; roll: number;
  water?: number; mud?: number; grade?: number }
/** Drive67 lane03 ground cap (m/s): the ridden horse was surface-
 *  blind — a full 60 km/h gallop through canal water, johad,
 *  flooded paddy and standing sarson, uphill = flat. Cap keys off
 *  rolling resistance cubed past kachcha (.35): pucca/kharanja/
 *  kachcha keep the honest 60 Ratin asked for, grass ~55, crop
 *  ~37, ploughed ~31; water/mud depth divides further (canal
 *  ~8 km/h wade, johad floor 1.6 m/s). Grip prices accel/brake/
 *  steer authority in stepHorseRide; grade prices gravity. */
export function horseGroundCap(g?: RideGround): number {
  if (!g) return HORSE_RIDE.gallop;
  const roll = Math.max(0, Math.min(1.6, g.roll));
  const water = Math.max(0, Math.min(1.5, g.water ?? 0));
  const mud = Math.max(0, Math.min(.4, g.mud ?? 0));
  const soft = Math.max(0, roll - .35);
  // Uphill cap: 6% grade ~53 km/h, 12% ~50, 20% ~45 (gravity
  // subtraction alone settled 59.9 at 12% — the gallop accel
  // reserve floor swallowed it). Downhill never raises the cap.
  return Math.max(1.6, HORSE_RIDE.gallop
    / (1 + 2.2 * soft ** 3) / (1 + 2.6 * water + 5 * mud)
    / (1 + 1.6 * Math.max(0, Math.min(.3, g.grade ?? 0))));
}
/** Drive67 lane03: no stepping off at canter/gallop or mid-jump
 *  (was: E/F at 60 km/h or airborne teleported the rider to the
 *  flank at v=0). Trot-and-under, hooves down = legal dismount. */
export const canDismount = (speed: number, airT = 0) =>
  airT <= 0 && Math.abs(speed) <= 3.4;
export interface RideState { x: number; z: number; yaw: number;
  speed: number; phase: number;
  y?: number; vy?: number; airT?: number; jumpCd?: number;
  jumpBuf?: number;
  /** Drive66 lane02: smoothed steer (yaw-rate onset was a step),
   *  landing-recovery timer, takeoff vy (true airtime for pose). */
  steerSm?: number; landT?: number; jumpVy0?: number;
  /** Drive68 lane03 transient: Space press that will NOT launch
   *  (buffer expired / hopeless press) — caller teaches why.
   *  Was silent: Space at standstill / in canal read as dead key. */
  jumpRefused?: 'slow' | 'ground' | null }
export type RideGait = 'idle' | 'walk' | 'trot' | 'canter' | 'gallop';
export function rideGait(speed: number): RideGait {
  const s = Math.abs(speed);
  return s < .15 ? 'idle' : s < 2 ? 'walk' : s < 4.8 ? 'trot'
    : s < 9.5 ? 'canter' : 'gallop';
}
export const rideSpeedFrac = (speed: number) =>
  Math.max(0, Math.min(1, Math.abs(speed) / HORSE_RIDE.gallop));
export function rideTargetSpeed(input: RideInput, speed = 0): number {
  if (input.throttle > 0) return input.gallop ? HORSE_RIDE.gallop
    : speed > 4.8 ? HORSE_RIDE.canter : HORSE_RIDE.trot;
  if (input.throttle < 0) return HORSE_RIDE.reverse;
  return 0;
}
/** Drive66 lane02 gait law, single source for legs + rider +
 *  camera (animals.ts horseGait wraps this; was two tables kept
 *  in sync by a test). Points: speed, leg amp (rad), cadence Hz,
 *  duty. Cadence saturates 2.20 Hz — stride LENGTH grows to
 *  7.58 m at 60 km/h. Between points amp/duty interpolate but
 *  cadence is DERIVED from the no-skate identity
 *  freq = v*duty/(2*legEff*sin(amp)), legEff .95 m, times a
 *  calibration k interpolating table/derived at the points
 *  (k .96-1.01): independent linear interpolation of all three
 *  left stance sweep 14% short of ground at 1.8-2.0 m/s and 6%
 *  short at 4.8 (hoof skate through every gait transition);
 *  derived cadence holds sweep vs ground within ~4% at every
 *  speed >= walk, exactly the table cadence at the points. */
export const HORSE_GAIT_PTS: [number, number, number, number][] = [
  [0, 0, 0, .60], [1.0, .46, .68, .60], [3.2, .55, 1.30, .40],
  [6.5, .62, 1.65, .28], [10, .70, 1.90, .23], [13.5, .75, 2.05, .20],
  [16.67, .80, 2.20, .18]];
export function horseGaitLaw(speed: number):
    { amp: number; freq: number; duty: number } {
  const v = Math.max(0, Math.min(HORSE_RIDE.gallop, speed));
  const P = HORSE_GAIT_PTS;
  for (let i = 1; i < P.length; i++) {
    if (v > P[i][0]) continue;
    const [v0, a0, f0, d0] = P[i - 1], [v1, a1, f1, d1] = P[i];
    const t = (v - v0) / (v1 - v0);
    const amp = a0 + (a1 - a0) * t, duty = d0 + (d1 - d0) * t;
    // Drive78 lane09: below walk, linear freq + linear amp made
    // stance sweep ~v^2 (measured -51% at 0.5 m/s: stride length
    // frozen at the 1 m/s value, hooves skating through every
    // mount/crawl start). Derived no-skate cadence instead,
    // calibrated to hit the walk point exactly: cadence ~0.66 Hz
    // with amp -> 0 is short-stepping, sweep error = walk's -4%.
    if (v <= 1) return { amp, duty, freq: v <= 0 ? 0
      : v * duty / (2 * .95 * Math.sin(amp))
        * (f1 * 2 * .95 * Math.sin(a1) / (v1 * d1)) };
    const k = (vv: number, aa: number, ff: number, dd: number) =>
      ff * 2 * .95 * Math.sin(aa) / (vv * dd);
    const kk = k(v0, a0, f0, d0) + (k(v1, a1, f1, d1)
      - k(v0, a0, f0, d0)) * t;
    // max(): derived cadence dips .005 Hz under the walk point
    // just past 1 m/s; the linear floor keeps cadence monotonic.
    return { amp, duty, freq: Math.min(f1, Math.max(f0 + (f1 - f0) * t,
      v * duty / (2 * .95 * Math.sin(amp)) * kk)) }; }
  const [, amp, freq, duty] = P.at(-1)!; return { amp, freq, duty };
}
export const rideGaitFreq = (speed: number) =>
  horseGaitLaw(Math.abs(speed)).freq;
/** Apex ~1.05 m trot, ~1.13 m canter, ~1.25 m gallop; airtime
 *  ~0.93-1.0 s; speed buys distance: ~3 m trot, ~6.5 m canter,
 *  ~17 m at 60 km/h. Drive63 lane05 raised the base arc (was
 *  4.25+.55f, trot apex .92): with per-end pitch clearance below,
 *  trot clears a 1.0 m baad and canter a 1.2 m fence with a real
 *  takeoff window; 1.2 m from trot stays honestly near-impossible
 *  (real horses jump that from canter). */
export function jumpLaunchVy(speed: number): number {
  return 4.45 + .50 * rideSpeedFrac(speed);
}
export const jumpApex = (speed: number) =>
  jumpLaunchVy(speed) ** 2 / (2 * 9.81);
/** Drive67 lane03: takeoff footing. Deep water/silt swallows the
 *  launch entirely (no 1.1 m leap out of the canal); soft ground
 *  shaves vy. Returns 0 = jump refused. */
export function jumpGroundFactor(g?: RideGround): number {
  if (!g) return 1;
  const water = g.water ?? 0, mud = g.mud ?? 0;
  if (water > .28 || mud > .14) return 0;
  return Math.max(.55, Math.min(1, 1 - .45 * water - 1.2 * mud
    - .12 * Math.max(0, g.roll - .7)));
}
/** Fence clearance at one capsule station: offset + = forehand,
 *  - = hindquarters. Body pitch (nose up rising, down falling)
 *  lifts the forehand early and the hindquarters late — the
 *  bascule — so each end clears at a different arc moment.
 *  Drive63 lane05: whole-horse centre-y clearance made the
 *  2.36 m capsule need y+tuck>=top for the entire crossing
 *  (.79 s at trot vs a .47 s window over 1.2 m: unclearable,
 *  landing astride pinned the horse). Per-end pitch is what
 *  opens a real window at canter. */
export function canClearFence(topY: number, y: number,
    airborne: boolean, offset = 0, vy = 0): boolean {
  return airborne && topY <= HORSE_RIDE.jumpClearMax
    && y + HORSE_RIDE.jumpTuck + jumpPitch(vy, airborne) * offset
      >= topY;
}
/** Body pitch over arc (rad, + nose up). Renderer negates (Euler-x).
 *  Drive66 lane02: render pitch ramps in over the first .16 s of
 *  air and decays through a .35 s landing recovery — was a pure
 *  vy function, so the barrel snapped 0 -> +.36 rad (21 deg) in
 *  the takeoff substep and -.34 -> 0 in the touchdown substep.
 *  Callers that pass only (vy, airborne) get the full bascule
 *  value canClearFence prices; renderers pass airT/landT. */
export const LAND_RECOVER = .35;
export function jumpPitch(vy: number, airborne: boolean,
    airT = 1, landT = 0): number {
  if (airborne) {
    const t = Math.max(0, Math.min(1, airT / .16));
    return Math.max(-.34, Math.min(.36, vy * .075))
      * t * t * (3 - 2 * t); }
  if (landT > 0) { // forelegs compress, barrel settles level
    const f = Math.max(0, Math.min(1, landT / LAND_RECOVER));
    return -.30 * f - .06 * Math.sin(Math.PI * (1 - f)); }
  return 0;
}
/** Drive66 lane02: jump-pose fraction from TRUE airtime
 *  (2*vy0/g: .92 s trot, 1.01 s at 60) — was airT/.98 fixed, so
 *  a trot jump's pose ended at frac .92 (forelegs never reached,
 *  fold never released) and gallop overran past 1. */
export const jumpAirFrac = (airT: number, jumpVy0: number) =>
  airT > 0 && jumpVy0 > 0
    ? Math.max(0, Math.min(1, airT / (2 * jumpVy0 / 9.81))) : -1;
/** Leg/neck pose over arc; pure mirror of shader jump branch.
 *  frac 0 takeoff..1 touchdown; swing + = hoof swept back. */
export function horseJumpPose(frac: number): { foreSwing: number;
    hindSwing: number; foreFold: number; hindFold: number;
    neckStretch: number } {
  const f = Math.max(0, Math.min(1, frac));
  const sstep = (a: number, b: number, x: number) => {
    const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return t * t * (3 - 2 * t); };
  const tuck = Math.sin(Math.PI * Math.min(1, f * 1.15));
  const reach = sstep(.62, .95, f);
  return {
    foreSwing: .55 * tuck - .75 * reach,
    hindSwing: .85 * (1 - sstep(.05, .45, f)) + .15 * tuck - .35 * reach,
    foreFold: 1.15 * tuck * (1 - reach * .8),
    hindFold: .55 * tuck + .35 * reach,
    neckStretch: Math.sin(Math.PI * f),
  };
}
/** One ride step: trot ~1.2 s build; Shift stretches to 60 over
 *  ~5.5 s tapering (5.0 -> 1.7 m/s^2, 55 km/h at ~4.7 s); S brakes
 *  5.5 (60->0 ~3 s, ~25 m) then reverses; coast drag grows with
 *  speed; W held from canter+ settles at canter. Turn radius
 *  ~4 m trot / ~10 m canter / ~40 m at 60; near-zero turn in air,
 *  no drive/brake in air, landing keeps 96% speed. */
/** Yaw rate (rad/s) at full smoothed steer: R ~4 m trot /
 *  ~10 m canter / ~40 m at 60 (lat ~.72 g, rider roll prices it
 *  in riderBob). Near-zero authority in the air. */
export function rideYawRate(speed: number, steerSm: number,
    airborne = false): number {
  return steerSm * (Math.abs(speed) < .15 ? .55
    : 1.0 / (1 + Math.abs(speed) * .082)) * (airborne ? .22 : 1);
}
export function stepHorseRide(s: RideState, dt: number,
    input: RideInput): RideState {
  const d = Math.max(0, Math.min(.1, dt));
  // Drive67 lane03: ground caps the target (60 stays reachable on
  // firm ground only); grip/grade/jump-footing priced below.
  const gnd = input.ground;
  const cap = horseGroundCap(gnd);
  const grip = gnd ? Math.max(.2, Math.min(1, gnd.grip)) : 1;
  let target = rideTargetSpeed(input, s.speed);
  if (target > 0) target = Math.min(target, cap);
  let y = s.y ?? 0, vy = s.vy ?? 0, airT = s.airT ?? 0;
  let landT = Math.max(0, (s.landT ?? 0) - d);
  let jumpVy0 = s.jumpVy0 ?? 0;
  let jumpCd = Math.max(0, (s.jumpCd ?? 0) - d);
  // Drive63 lane05 jump buffer: a Space press up to .40 s before
  // touchdown / cooldown end / reaching jump speed is remembered,
  // not eaten (hero jump already buffers; horse did not). A press
  // at standstill still cannot hop: buffer dies before trot builds
  // to jumpMinSpeed.
  const prevBuf = s.jumpBuf ?? 0;
  let jumpBuf = input.jump ? .40
    : Math.max(0, prevBuf - d);
  const jumpF = jumpGroundFactor(gnd);
  let jumpRefused: 'slow' | 'ground' | null = null;
  if (jumpBuf > 0 && airT <= 0 && jumpCd <= 0 && jumpF > 0
      && s.speed >= HORSE_RIDE.jumpMinSpeed) {
    vy = jumpVy0 = jumpLaunchVy(s.speed) * jumpF;
    airT = 1e-4; y = 0; jumpBuf = 0; landT = 0;
  } else if (input.jump && airT <= 0 && jumpF <= 0) {
    jumpRefused = 'ground'; jumpBuf = 0; // canal/mud: no launch ever
  } else if (input.jump && airT <= 0 && s.speed < 1.2
      && input.throttle <= 0) {
    jumpRefused = 'slow'; jumpBuf = 0; // standing: buffer can't save it
  } else if (prevBuf > 0 && jumpBuf <= 0 && airT <= 0) {
    // Buffered press expired unlaunched (still under jump speed
    // after .40 s of build, or footing turned to soup).
    jumpRefused = jumpF <= 0 ? 'ground'
      : s.speed < HORSE_RIDE.jumpMinSpeed ? 'slow' : null;
  }
  const braking = input.throttle < 0 && s.speed > .3;
  // No drive/brake in the air: hooves off ground cannot add speed
  // (was: canter jump with Shift held landed at 8.45 from 6.5).
  // Drive66 lane02 landing recovery: drive rate halved for
  // LAND_RECOVER after touchdown (first stride re-gathers; was
  // full gallop accel the substep after a 1.2 m drop).
  // Drive67: entering soft/wet ground above its cap drags hard
  // (ploughing, not a wall: rate capped 7 m/s^2, momentum carries
  // the horse metres into the canal before it is wading); drive
  // and brake authority scale with grip (mud stops longer).
  const excess = s.speed - cap;
  const groundDrag = gnd && excess > 0 && airT <= 0
    ? Math.min(7, Math.max(3.4, excess * (.18
        + 1.6 * (gnd.water ?? 0) + 3 * (gnd.mud ?? 0)
        + .3 * Math.max(0, gnd.roll - .7)))) : 0;
  const rate = (airT > 0 ? 0
    : braking ? 5.5 * (.55 + .45 * grip)
    : target > s.speed
      ? (input.gallop ? Math.max(1.4, 5.0 - Math.abs(s.speed) * .20)
          : 2.6) * (.5 + .5 * grip)
    : target < s.speed
      ? Math.max(input.throttle === 0
          ? 1.1 + Math.abs(s.speed) * .07 : 3.4, groundDrag)
      : groundDrag) * (landT > 0 && !braking ? .45 : 1);
  let speed = s.speed + Math.max(-rate * d,
    Math.min(rate * d, target - s.speed));
  // Drive67: grade gravity, grounded only. Uphill gallop settles
  // under 60; downhill never overspeeds past it (rider checks).
  if (gnd?.grade && airT <= 0)
    speed = Math.max(HORSE_RIDE.reverse, Math.min(HORSE_RIDE.gallop,
      speed - 9.81 * Math.max(-.3, Math.min(.3, gnd.grade)) * d));
  if (airT > 0) {
    vy -= 9.81 * d; y += vy * d; airT += d;
    if (y <= 0 && vy < 0) {
      y = 0; vy = 0; airT = 0; jumpCd = .15; speed *= .96;
      landT = LAND_RECOVER;
    }
  }
  // Drive66 lane02: steer slews at 4/s (full lock in .25 s) —
  // was raw input, so yaw rate stepped 0 -> .42 rad/s at 60 km/h
  // in one substep, a heading kink with no lean build-up.
  const steerIn = Math.max(-1, Math.min(1, input.steer));
  const steerSm = (s.steerSm ?? 0) + Math.max(-4 * d,
    Math.min(4 * d, steerIn - (s.steerSm ?? 0)));
  const yaw = s.yaw + rideYawRate(speed, steerSm, airT > 0)
    * (airT > 0 ? 1 : .6 + .4 * grip) * d; // Drive67: mud rein
  return { x: s.x + Math.sin(yaw) * speed * d,
    z: s.z + Math.cos(yaw) * speed * d, yaw, speed,
    // Gait phase crawls in the air (legs hold the jump pose, not
    // gallop cycles): was full cadence, 13.6 rad over a 60 km/h
    // jump, so touchdown stride phase was arbitrary.
    // Drive67: phase is SIGNED — backing at -1.2 m/s cycled the
    // legs forward (+9.9 rad over 2 s) while the body went back,
    // stance hooves skating at 2x ground speed.
    phase: s.phase + d * rideGaitFreq(speed) * Math.PI * 2
      * Math.sign(speed) * (airT > 0 ? .3 : 1),
    y, vy, airT, jumpCd, jumpBuf, steerSm, landT, jumpVy0,
    jumpRefused };
}
/** Drive63 lane05 wall/fence impact scrub, pure: resolveStatic
 *  pushes the capsule out but never touched rideSpd, so a gallop
 *  into a house pinned at z=wall with the HUD still reading
 *  60 km/h forever, and steering away launched instantly at 60;
 *  landing astride a fence stuck the same way. Caller measures
 *  actual/intended forward displacement over the resolve; below
 *  .85 the speed is pulled toward ratio*speed at <=14 m/s^2
 *  (head-on 60->0 in ~1.2 s pinned, trot astride in ~.23 s, then
 *  S-reverse / standstill turn frees the horse). Glancing scrapes
 *  (ratio>=.85) keep speed. Reverse and airborne are exempt:
 *  backing out of a fence must not scrub, and an airborne push is
 *  the fence-clip case the arc law already prices. */
export function rideImpactScrub(speed: number, ratio: number,
    dt: number, airborne: boolean): number {
  if (airborne || speed <= 0 || ratio >= .85) return speed;
  const target = Math.max(0, ratio) * speed;
  return Math.max(target, speed - 14 * Math.max(0, dt));
}
/** Drive66 lane02 capsule-vs-capsule spine contact (segment-
 *  segment closest points). Normal points from B toward A (the
 *  direction A must yield). The old 3-station circle resolve
 *  either pinned a head-on gallop dead with no hit event or
 *  slid it around a flank still at 60 km/h, victim a statue. */
export function capsuleContact(ax: number, az: number, ayaw: number,
    aHalf: number, aR: number, bx: number, bz: number, byaw: number,
    bHalf: number, bR: number):
    { pen: number; nx: number; nz: number; dist: number } | null {
  const a1x = ax - Math.sin(ayaw) * aHalf, a1z = az - Math.cos(ayaw) * aHalf;
  const d1x = Math.sin(ayaw) * 2 * aHalf, d1z = Math.cos(ayaw) * 2 * aHalf;
  const b1x = bx - Math.sin(byaw) * bHalf, b1z = bz - Math.cos(byaw) * bHalf;
  const d2x = Math.sin(byaw) * 2 * bHalf, d2z = Math.cos(byaw) * 2 * bHalf;
  const rx = a1x - b1x, rz = a1z - b1z;
  const a = d1x * d1x + d1z * d1z, e = d2x * d2x + d2z * d2z;
  const f = d2x * rx + d2z * rz, c = d1x * rx + d1z * rz;
  const b = d1x * d2x + d1z * d2z, den = a * e - b * b;
  let s = den > 1e-9 ? Math.max(0, Math.min(1, (b * f - c * e) / den)) : 0;
  let t = e > 1e-9 ? (b * s + f) / e : 0;
  if (t < 0) { t = 0; s = a > 1e-9 ? Math.max(0, Math.min(1, -c / a)) : 0; }
  else if (t > 1) { t = 1;
    s = a > 1e-9 ? Math.max(0, Math.min(1, (b - c) / a)) : 0; }
  const dx = a1x + d1x * s - (b1x + d2x * t);
  const dz = a1z + d1z * s - (b1z + d2z * t);
  const dist = Math.hypot(dx, dz), pen = aR + bR - dist;
  if (pen <= 0) return null;
  // Spines crossing: exit laterally, toward A's centre side.
  const latx = Math.cos(ayaw), latz = -Math.sin(ayaw);
  const side = (ax - bx) * latx + (az - bz) * latz >= 0 ? 1 : -1;
  return { pen, dist, nx: dist > 1e-6 ? dx / dist : latx * side,
    nz: dist > 1e-6 ? dz / dist : latz * side };
}
/** Fraction of ride speed a herd hit scrubs off, once per
 *  contact entry: effective victim mass mass*sqrt(brace)
 *  (planted stock anchors through its legs) vs horse+rider
 *  555 kg, capped .65 — a buffalo at 60 leaves a ~21 km/h
 *  stagger, not a dead stop and not 60-through. Closing-speed
 *  factor halves a trot nudge vs a gallop; creep (<=.4 m/s) is
 *  positional only; glancing side-swipes halve again. */
export function herdScrubFrac(otherMass: number, brace: number,
    closing: number, glancing = false): number {
  if (closing <= .4) return 0;
  const eff = otherMass * Math.sqrt(Math.max(1, brace));
  const frac = Math.min(.65, eff / (555 + eff))
    * Math.min(1, .35 + closing / 9);
  return glancing ? frac * .5 : frac;
}
export function horseSurfaceDist(px: number, pz: number,
    hx: number, hz: number, yaw: number,
    capHalf = .78, capR = .40): number {
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  const relx = px - hx, relz = pz - hz;
  const along = Math.max(-capHalf, Math.min(capHalf, relx * fx + relz * fz));
  return Math.hypot(relx - fx * along, relz - fz * along) - capR;
}
/** Rider: trot posts, canter rocks, gallop two-point (seat lifted,
 *  folded over withers). Jump deepens fold, landing dips the seat.
 *  Drive66 lane02: gait poses BLEND across speed windows — was a
 *  hard rideGait switch, so accelerating through 4.8 m/s snapped
 *  the seat up to 6.0 cm in one frame (trot post -> canter rock)
 *  and 1.7 cm at 9.5. Windows avoid the table speeds, so poses
 *  at trot/canter/gallop are unchanged. Roll prices lateral g
 *  (atan(v*yawRate/g), 55% taken by the rider, cap .38 rad) —
 *  was a flat .16 cap while 60 km/h full lock pulls .72 g.
 *  Phase must be the LEG phase (animals syncs ridePhase to it);
 *  gallop bob shares the spine-pitch sin(ph+1.2) term. */
export function riderBob(speed: number, phase: number,
    jumpFrac = -1, steer = 0, landFrac = -1, saddleBob = 0):
    { bob: number; lean: number; seatLift: number; roll: number } {
  // Drive70 lane02: bob = saddleBob (animals horseBodyBob, the
  // barrel's actual vertical motion) + RELATIVE seat motion.
  // Was an independent +-7.5 cm gallop sine against a saddle
  // moving -1.8..+9.0 cm on a different phase/shape: feet swung
  // -7.5..+6.5 cm vs the stirrup tread, seat gap oscillated
  // 4.5..18.5 cm per stride at 60. Canter/gallop relative rock
  // is now +-1.8/+-2.2 cm (two-point rider follows the saddle);
  // trot posting stays full (posting IS relative motion).
  const v = Math.abs(speed), frac = rideSpeedFrac(speed);
  const latG = v * Math.abs(rideYawRate(speed, 1)) / 9.81;
  const roll = -steer * Math.min(.38,
    Math.atan(latG) * .55 + .04 * Math.min(1, v / 6.5));
  const pose = (g: RideGait) => g === 'idle'
      ? { bob: 0, lean: .04, seatLift: 0 }
    : g === 'walk' ? { bob: Math.sin(phase * 2) * .006, lean: .06,
        seatLift: 0 }
    : g === 'trot' ? { bob: -Math.abs(Math.sin(phase)) * .035 + .018,
        lean: .14, seatLift: .01 }
    : g === 'canter' ? { bob: Math.sin(phase + 1.2) * .018, lean: .26,
        seatLift: .035 }
    : { bob: Math.sin(phase + 1.2) * (.014 + .008 * frac),
        lean: .30 + .24 * frac, seatLift: .05 + .07 * frac };
  const ss = (a: number, b: number) => { const t = Math.max(0,
    Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  const mix = (p: any, q: any, t: number) => ({
    bob: p.bob + (q.bob - p.bob) * t,
    lean: p.lean + (q.lean - p.lean) * t,
    seatLift: p.seatLift + (q.seatLift - p.seatLift) * t });
  let out = { ...mix(mix(mix(mix(pose('idle'), pose('walk'),
      ss(.10, .50)), pose('trot'), ss(1.7, 2.3)),
      pose('canter'), ss(4.3, 5.3)),
      pose('gallop'), ss(8.8, 10.2)), roll };
  if (jumpFrac >= 0) { // relative rock damps, saddle term kept
    const env = Math.sin(Math.PI * Math.max(0, Math.min(1, jumpFrac)));
    out = { ...out, bob: out.bob * .4 + env * .05,
      lean: out.lean + env * .38, seatLift: out.seatLift + env * .09 };
  }
  if (landFrac >= 0) { // seat dips into the recovery stride
    const env = Math.sin(Math.PI * Math.max(0, Math.min(1, landFrac)));
    out = { ...out, bob: out.bob - env * .05,
      lean: out.lean + env * .12, seatLift: out.seatLift * (1 - env * .5) };
  }
  return { ...out, bob: out.bob + saddleBob };
}
/** Camera: opens to 10.8 m at 60, gait-freq shake amp (m) for the
 *  caller to apply. FOV widening is chase.ts speed law (~+9 deg
 *  at 16.7 m/s already). */
export function rideCamera(speed: number, y = 0):
    { dist: number; pitch: number; pullMin: number; targetY: number;
      shakeAmp: number; shakeHz: number } {
  const t = rideSpeedFrac(speed);
  // Drive67 lane11: targetY 1.30->1.44 with the seat raise
  // (rider chest ~2.1; 1.30 aimed under the saddle).
  return { dist: 6.4 + 4.4 * t, pitch: .22 - .05 * t,
    pullMin: 2.6 + 1.2 * t, targetY: 1.44 + y * .85,
    shakeAmp: Math.abs(speed) < .15 ? 0 : .006 + .045 * t * t,
    shakeHz: rideGaitFreq(speed) };
}
export function rideEffects(speed: number, airborne = false):
    { dust: number; wind: number } {
  const t = rideSpeedFrac(speed);
  return { dust: airborne ? .15 : Math.max(0, (t - .25) / .75) ** 1.5,
    wind: t * t };
}
export function dismountSpot(x: number, z: number, yaw: number,
    side: -1 | 1 = 1): { x: number; z: number; yaw: number } {
  const lx = Math.cos(yaw) * side, lz = -Math.sin(yaw) * side;
  const off = .40 + .35 + .25;
  return { x: x + lx * off, z: z + lz * off, yaw };
}
