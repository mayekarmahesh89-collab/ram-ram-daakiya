// Per-wheel suspension: every tyre has its own spring-damper travel over
// the ground height sampled at that wheel (bridge deck, canal bank,
// speed breaker, shoulder step, road roughness), plus load-transfer
// forcing so brake dive / accel squat / corner roll exist on flat road.
// Body heave/pitch/roll derive from the four wheel compressions — the
// body is not rigidly snapped to centre ground height (Gate0 fix:
// Ratin asked for every tyre individual suspension, tyres grounded).
export interface WheelState {
  travel: number;   // compression m, + = wheel pushed up into arch
  vel: number;      // travel velocity m/s
  ground: number;   // ground height under this wheel
  contact: boolean; // tyre on ground (travel within droop limit)
  load: number;     // drive8: relative tyre load, 1 = static, 0 = airborne
}
export interface SuspPose {
  heave: number; pitch: number; roll: number; // body pose offsets (rad)
  wheels: WheelState[]; // FL, FR, RL, RR (left = +x local, front = +z)
  loads: number[];      // drive8 per-wheel load (same order)
  contacts: boolean[];  // drive8 per-wheel contact
  loadScale: number;    // drive8 mean load clamped .55..1.25 — feed to
                        // Vehicle.loadScale for grip/brake/drive feedback
}

export class Suspension {
  wheels: WheelState[] = [0, 1, 2, 3].map(() =>
    ({ travel: 0, vel: 0, ground: 0, contact: true, load: 1 }));
  private prevGround = [0, 0, 0, 0]; private groundPrimed = false;
  private prevX = 0; private prevZ = 0;
  private wheelHz: number;
  private heave = 0; private pitch = 0; private roll = 0;
  private heaveVel = 0; private pitchVel = 0; private rollVel = 0;
  private primed = false;
  private hz: number; private maxTravel: number;
  private wheelbase: number; private track: number;
  private axleF: number; private axleR: number;
  // Drive8: wheel (unsprung) spring Hz per vehicle — cycle 14, pickup
  // 11, tractor 8 (spec.wheelHz). Optional param; when omitted it is
  // derived from body hz so existing main.ts construction still gets
  // per-vehicle rates (body hz 1.1 tractor->8, 1.5 pickup->11, 2.2
  // cycle->14).
  private static deriveWheelHz(hz: number) {
    return hz <= 1.15 ? 8 : hz <= 1.3 ? 9.5 : hz <= 1.6 ? 11
      : hz <= 1.8 ? 12 : hz <= 2.1 ? 13 : 14;
  }
  constructor(hz: number, maxTravel: number, wheelbase: number, track: number,
              axleF = wheelbase / 2, axleR = -wheelbase / 2, wheelHz?: number) {
    this.hz = hz; this.maxTravel = maxTravel;
    this.wheelbase = wheelbase; this.track = track;
    this.axleF = axleF; this.axleR = axleR;
    this.wheelHz = wheelHz ?? Suspension.deriveWheelHz(hz);
  }
  reset(hz: number, maxTravel: number, wheelbase: number, track: number,
        axleF = wheelbase / 2, axleR = -wheelbase / 2, wheelHz?: number) {
    this.hz = hz; this.maxTravel = maxTravel;
    this.wheelbase = wheelbase; this.track = track;
    this.axleF = axleF; this.axleR = axleR;
    this.wheelHz = wheelHz ?? Suspension.deriveWheelHz(hz);
    for (const w of this.wheels) { w.travel = 0; w.vel = 0; w.contact = true; w.load = 1; }
    this.heave = this.pitch = this.roll = 0; this.primed = false;
    this.groundPrimed = false;
    this.heaveVel = this.pitchVel = this.rollVel = 0;
  }
  /**
   * Step at fixed dt. groundAt samples world height; (x,z,heading) is the
   * vehicle centre; accel = longitudinal m/s^2 (+ forward), latG signed
   * (+ = turning left). Two-wheelers (track 0) sample front/rear only and
   * roll comes from lean, handled by caller.
   */
  step(dt: number, x: number, z: number, heading: number,
       groundAt: (x: number, z: number) => number,
       accel: number, latG: number, _steerSign = 0): SuspPose {
    const fx = Math.sin(heading), fz = Math.cos(heading);
    const lx = fz, lz = -fx; // left vector
    const ht = Math.max(0, this.track) / 2;
    // FL, FR, RL, RR at the GLB axles (pickup +1.74/-1.16, not +-1.45:
    // sampling 29cm behind the tyres gave +-55mm breaker sink/float).
    const offs: [number, number][] = [[ht, this.axleF], [-ht, this.axleF],
      [ht, this.axleR], [-ht, this.axleR]];
    // Wheel (unsprung) spring is much faster than body heave: tyre must
    // track the ground or the patch visibly sinks/floats over a breaker
    // (was hz=body rate: patch error -7.6..+10.2cm at 20-60km/h).
    // DRIVE5: wheel rate decoupled from body hz + 4 substeps. Was
    // hz*5.5 semi-implicit at 60Hz: cycle 12.1Hz / scooter 11Hz gave
    // omega*dt>1.15, numerically unstable — wheels slammed clamp to
    // clamp every frame on flat road (patch +-6-8cm, 539 vel sign
    // flips/9s). 12Hz zeta .5 substepped: patch ~+-2cm, no ringing.
    const omega = 2 * Math.PI * this.wheelHz; // drive8 per-vehicle
    const zeta = .5;
    let sum = 0, frontG = 0, rearG = 0, leftG = 0, rightG = 0;
    let frontGV = 0, rearGV = 0, leftGV = 0, rightGV = 0; // ground vert vel
    for (let i = 0; i < 4; i++) {
      const [ox, oz] = offs[i];
      const wx = x + lx * ox + fx * oz, wz = z + lz * ox + fz * oz;
      const g = groundAt(wx, wz);
      const w = this.wheels[i];
      w.ground = g;
      // Travel target = ground minus body-plane height at this wheel.
      // Load transfer enters ONLY through pitchT/rollT body pose below;
      // adding it here too double-counted: braking saturated travel at
      // +-13cm (rear tyres lifted off the road visually) while pitch
      // was only 3.4deg. Now dive/roll compress the loaded side and
      // every patch stays on its ground.
      const axleH = this.heave - this.pitch * oz + this.roll * ox;
      const target = Math.max(-this.maxTravel, Math.min(this.maxTravel,
        g - axleH));
      // Spring-damper toward target compression, 4 substeps (stability).
      const sub = dt / 4;
      for (let k = 0; k < 4; k++) {
        const a = omega * omega * (target - w.travel) - 2 * zeta * omega * w.vel;
        w.vel += a * sub;
        w.travel += w.vel * sub;
      }
      w.travel = Math.max(-this.maxTravel * 1.15,
        Math.min(this.maxTravel * 1.15, w.travel));
      w.contact = w.travel > -this.maxTravel * .92;
      sum += w.travel;
      if (oz > 0) frontG += g; else rearG += g;
      if (ox > 0) leftG += g; else rightG += g;
      // Ground vertical velocity at this tyre (drive8 forcing below).
      const gv = this.groundPrimed && dt > 0
        ? Math.max(-3, Math.min(3, (g - this.prevGround[i]) / dt)) : 0;
      this.prevGround[i] = g;
      if (oz > 0) frontGV += gv; else rearGV += gv;
      if (ox > 0) leftGV += gv; else rightGV += gv;
    }
    this.groundPrimed = true;
    // Body pose from wheel compressions, itself spring-smoothed so the
    // shell has mass (does not teleport with each wheel).
    // Drive8: plain axle average (max-axle bias gave slope heave bias
    // +2.7cm and one-axle lift). Breaker reaction now comes from
    // ground-velocity feedforward below, which scales WITH speed —
    // was inverted (faster breaker = less body motion: pitch .50deg
    // @30 vs .24deg @60) because the body spring saw a shorter bump.
    const avgGV = (frontGV + rearGV) / 4;
    // Progressive bump-stop (drive9): travel past 80% of max feeds
    // heave/pitch/roll with a quadratic excess, so a wheel slamming
    // its stop shoves the body instead of the travel just clamping
    // silently. Zero in normal travel — statics patch error stays ~0.
    const bump = this.wheels.map(w => {
      const ex = Math.abs(w.travel) - .8 * this.maxTravel;
      return ex > 0 ? Math.sign(w.travel) * ex * ex / (.2 * this.maxTravel) : 0;
    });
    const bumpHeave = (bump[0] + bump[1] + bump[2] + bump[3]) / 4;
    const bumpPitch = -Math.atan2(((bump[0] + bump[1]) - (bump[2] + bump[3])) / 2,
      this.wheelbase);
    const bumpRoll = this.track > .2
      ? Math.atan2(((bump[0] + bump[2]) - (bump[1] + bump[3])) / 2, this.track)
      : 0;
    // Ramp-tracking lead: body spring lags a rising road by ~2z/w;
    // lead cancels most of it (slope heave bias was -4.8cm).
    const heaveT = (frontG + rearG) / 4 + bumpHeave
      + Math.max(-.06, Math.min(.06, avgGV * .09));
    // Pose as rotation.x / rotation.z directly. Ground rise at front =
    // nose up (rotation.x negative, forward is +Z); braking dive and
    // cornering roll come from load transfer, opposite sign to ground.
    // DRIVE4 compliance: body takes ~70% of the ground slope, wheel
    // travel absorbs the rest (canal bank was a rigid 15.3deg tilt).
    // Load-transfer gains scale with softness: tall/soft tractor/truck
    // read stiffest with one-size gains (tractor dive was 1.49deg).
    const soft = Math.pow(1.5 / this.hz, .7);
    // DRIVE5: compliance .7->.85, roll 3.55->~5.4deg/g (real Tacoma
    // 5-7), pitch gain up — body motion was too small/fast to read.
    const pitchT = -.85 * Math.atan2((frontG - rearG) / 2, this.wheelbase)
      + bumpPitch
      + Math.max(-.06 * soft, Math.min(.06 * soft, -accel * .0075 * soft))
      - Math.max(-.04, Math.min(.04, ((frontGV - rearGV) / 2) * .045));
    const rollT = (this.track > .2
      ? .85 * Math.atan2((leftG - rightG) / 2, this.track) : 0)
      + bumpRoll
      + (this.track > .2
        ? Math.max(-.11 * soft, Math.min(.11 * soft, latG * .095 * soft)) : 0);
    const body = (cur: number, vel: number, tgt: number, f: number,
                  zeta = .5) => {
      const o = 2 * Math.PI * f;
      vel += (o * o * (tgt - cur) - 2 * zeta * o * vel) * dt;
      return [cur + vel * dt, vel] as const;
    };
    if (!this.primed) { this.heave = heaveT; this.primed = true; }
    // Ground-velocity momentum forcing (drive8): tyres striking a
    // breaker shove the body; impulse integral is height change, but
    // delivered faster at speed so peak motion grows with speed
    // instead of shrinking (target feedforward was spring-filtered).
    // Gain scales with road speed: front/rear impulses cancel sooner
    // at speed, so unscaled forcing still shrank with speed.
    const spd = dt > 0 ? Math.hypot(x - this.prevX, z - this.prevZ) / dt : 0;
    const vScale = Math.max(.6, Math.min(5.5, Math.pow(spd / 8.33, 2.4))); // drive9 cap up: breaker pitch @60 must not shrink vs @30
    this.heaveVel += avgGV * dt * 2.2 * vScale;
    this.pitchVel -= ((frontGV - rearGV) / 2) * dt * 1.5 * vScale;
    if (this.track > .2)
      this.rollVel += ((leftGV - rightGV) / 2) * dt * 1.3 * vScale;
    this.prevX = x; this.prevZ = z;
    [this.heave, this.heaveVel] = body(this.heave, this.heaveVel, heaveT, this.hz * .9);
    // Drive9: pitch/roll springs hz x0.9 (was x0.65, peak ~0.55s late
    // over a breaker) with zeta .65 so the faster response settles
    // without ringing.
    [this.pitch, this.pitchVel] = body(this.pitch, this.pitchVel, pitchT, this.hz * .9, .65);
    [this.roll, this.rollVel] = body(this.roll, this.rollVel, rollT, this.hz * .9, .65);
    // Per-wheel load (drive8 feedback): compression + load transfer.
    // Braking (accel<0) loads the front, cornering loads the outside.
    const loads = this.wheels.map((w, i) => {
      const front = i < 2, left = i % 2 === 0;
      const transfer = (front ? -accel : accel) * .04
        + (this.track > .2 ? (left ? -latG : latG) * .22 : 0);
      w.load = w.contact
        ? Math.max(.05, Math.min(2, 1 + w.travel / (this.maxTravel * 1.6) + transfer))
        : 0;
      return w.load;
    });
    const meanLoad = loads.reduce((a, b) => a + b, 0) / 4;
    return { heave: this.heave, pitch: this.pitch, roll: this.roll,
      wheels: this.wheels, loads,
      contacts: this.wheels.map(w => w.contact),
      loadScale: Math.max(.55, Math.min(1.25, meanLoad)) };
  }
}
