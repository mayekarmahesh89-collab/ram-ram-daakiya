// Vehicle sim, fixed 60 Hz. Gate0 FAILED 2026-12-19 (Ratin, 1/100): full
// lock ran wide on normal curves, speed unrealistic, drift/brake/accel not
// real. Root cause in numbers: road ellipse was 70x48 m (tight-end radius
// 32.9 m) while pickup top speed 98 km/h had full-lock radius 104 m and
// 0-60 in 4.85 s — holding W put the player at an unfollowable speed in
// ~4 s. Binary keyboard + 75 ms linear ramp made the usable band dart.
// Handbrake added slip with zero yaw boost, widening the path.
//
// Fix model (GTA-arcade, village scale):
// - Road loop enlarged (world/height.ts LOOP 95x65, Rmin 44.5 m).
// - Yaw authority derived so full lock follows Rmin even at top speed,
//   with the tightest curve needing ~55-70% lock at cruise. SECOND FIX
//   same day (un-driven audit): authored table hit 1.34g/instant yaw,
//   drift counter-steer fishtailed, accel sports-car fast, suspension
//   load-transfer double-counted (tyres floated/sank +-8cm). Yaw is now
//   grip-capped kinematics + inertia lag, tops/accel realistic, drift
//   counter-steer balances rotation. See trace for numbers.
// - Keyboard steer: speed-sensitive ramp to lock (fast at village speed,
//   slower at speed so taps give partial lock), faster return/counter.
// - Real gearbox: per-gear top speeds + torque, RPM from gear, upshift
//   torque cut + jolt, downshift hysteresis, engine braking per gear.
// - Braking: single path (no S+Shift stacking), ramp-in, realistic decel.
// - Drift: handbrake multiplies yaw, slip persists under counter-steer.
// DRIVE4 (2026-12-19 evening, 3 verifier teams, still un-driven): pulse
// steering was a cliff (same 50% duty R=21m fast-tap vs 41m slow-tap),
// top speed needed 97% lock for Rmin, lift-off coasted at 1.27m/s2,
// binary-W feathering hunted gears (17 shifts/12s @30), shift jolt was
// a 214m/s3 square wave, handbrake-straight took 95.6m from 60. Fixes:
// first-order steer lag (duty=lock), pickup top 66 + overdrive 5th,
// drag/engine-brake rebalance, kickdown dwell+lockout, shaped torque
// cut/re-engage, stronger brakes (Shift=emergency), per-vehicle drift
// scrub, reverse/U-turn authority, gradient resistance.
// DRIVE5 (3 verifier teams on drive4): partial lock was fixed latG
// (82-92% duty at top speed, fixed rhythm spiralled wide under W),
// cruise feathering was a cliff (18% duty=30km/h, lift-off 0.5m/s2
// every gear), brakes 0.86g/no progression, kickdown dead zone at
// 45-in-5th, drift donut free, reverse tap-creep impossible,
// scooter out-accelerated pickup. Fixes below per section.
export type VehicleId = 'pickup' | 'cycle' | 'tractor' | 'scooter' | 'auto' | 'truck';
export interface Spec {
  id: VehicleId; wheelbase: number;
  track: number; wheelR: number; // visual/suspension geometry (GLB-measured)
  maxKmh: number; revKmh: number; brake: number;
  gripG: number;    // tyre lateral grip cap (g) — full-lock yaw can never
                    // exceed this, however hard the key is held
  steerDeg: number; // max front-wheel angle; kinematic Rmin = wb/tan(this)
  steerRamp: number;   // s to full lock at village speed (+.08 at top speed)
  steerReturn: number; // s back to centre / counter-steer
  yawTau: number;   // yaw inertia time constant s (body/tyre lag)
  axleF: number; axleR: number; // GLB axle offsets (+front/-rear); suspension
                    // samples ground AT the tyres, not +-wheelbase/2
  gearTops: number[];      // km/h at redline per gear (1 entry = direct/CVT)
  gearAccel: number[];     // m/s^2 at full throttle per gear (before drag)
  idleRpm: number; redline: number; shiftS: number;
  lean?: number; suspHz: number; suspTravel: number; wheelRF?: number; // front tyre radius if != wheelR (tractor)
  wheelHz?: number; // unsprung wheel spring rate (suspension.ts)
  yawCapDeg?: number; // body yaw-rate cap at village speed, shrinks with kmh (drive8)
  radiusFull: number; // drive9: full-lock path radius m at cruise speed (radius-based yaw)
  driftGain: number;  // drive9: handbrake drift authority 0..1 (cycle/tractor ~0)
}
export const SPECS: Record<VehicleId, Spec> = {
  // Pickup: village workhorse, GTA-brisk not sports car. Top 72 (village
  // road, Rmin 44.5m: full lock at top = 0.98g cap R~44m, cruise 50
  // needs ~44% lock), 0-60 ~8.5s through 5 gears.
  // Geometry = baked Tacoma GLB (drive3): wb 2.90, track 1.46, wheel
  // R .364, axles +1.516/-1.381 (measured off wheel_FL/RR pivots).
  // Drive6 Tacoma reference: ~2,100 kg, V6, real 0-60mph 6.5-7.5s,
  // real top ~177 km/h. Village scale: 6 gears, highway overdrive to
  // 96 km/h on a straight (gearing allows it, Ratin asked), but tyre
  // grip caps the R44.5m village curves at ~66 km/h — above that you
  // brake for the curve like a real truck, full lock runs wide.
  pickup: { id: 'pickup', wheelbase: 2.9, track: 1.46, wheelR: .364,
    // Drive8: grip .90->.85 (modern Tacoma tarmac, was fantasy), yawTau
    // .035->.09 (body takes a beat), gearing decoupled from village top:
    // 6th is a true overdrive (160), top 96 sits in 5th, cruise 50 in
    // 5th ~2260rpm instead of screaming 3861rpm in 4th.
    maxKmh: 96, revKmh: 10, brake: 6.4, gripG: .85, steerDeg: 42, steerRamp: .17, steerReturn: .17, yawTau: .09, axleF: 1.516, axleR: -1.381,
    gearTops: [24, 40, 58, 82, 115, 160], gearAccel: [3.45, 3.05, 2.45, 1.95, 1.4, .95], // drive9 1st trimmed: launch peak was 4.35m/s2, 0-60 ~6.5s
    idleRpm: 800, redline: 5200, shiftS: .24, suspHz: 1.5, suspTravel: .13, wheelHz: 11, yawCapDeg: 38, radiusFull: 23, driftGain: 1 },
  cycle: { id: 'cycle', wheelbase: 1.21, track: 0, wheelR: .32,
    maxKmh: 32, revKmh: 3, brake: 5.4, gripG: .6, steerDeg: 38, steerRamp: .12, steerReturn: .14, yawTau: .04, axleF: .6, axleR: -.6,
    gearTops: [32], gearAccel: [2.2],
    idleRpm: 0, redline: 1, shiftS: 0, lean: .45, suspHz: 2.2, suspTravel: .05, wheelHz: 14, yawCapDeg: 40, radiusFull: 16, driftGain: 0.05 },
  // Tractor: slow, torquey, 4 gears, long shift, soft long-travel suspension.
  tractor: { id: 'tractor', wheelbase: 2.18, track: 1.5, wheelR: .7,
    maxKmh: 34, revKmh: 8, brake: 4.3, gripG: .52, steerDeg: 36, steerRamp: .26, steerReturn: .30, yawTau: .09, axleF: 1.202, axleR: -.978,
    gearTops: [12, 19, 26, 34], gearAccel: [1.6, 1.4, 1.16, .88],
    idleRpm: 650, redline: 2200, shiftS: .34, suspHz: 1.1, suspTravel: .16, wheelRF: .38, wheelHz: 8, yawCapDeg: 30, radiusFull: 17, driftGain: 0.15 },
  scooter: { id: 'scooter', wheelbase: 1.34, track: 0, wheelR: .23,
    maxKmh: 58, revKmh: 6, brake: 6.6, gripG: .72, steerDeg: 36, steerRamp: .14, steerReturn: .13, yawTau: .065, axleF: .67, axleR: -.67,
    gearTops: [58], gearAccel: [2.15], // CVT: rpm flares, no steps (drive5: was out-accelerating pickup)
    idleRpm: 1400, redline: 7500, shiftS: 0, lean: .35, suspHz: 2.0, suspTravel: .07, wheelHz: 13, yawCapDeg: 44, radiusFull: 20, driftGain: 0.35 },
  auto: { id: 'auto', wheelbase: 2.0, track: 1.15, wheelR: .27,
    maxKmh: 54, revKmh: 9, brake: 5.9, gripG: .62, steerDeg: 34, steerRamp: .19, steerReturn: .20, yawTau: .06, axleF: 1.0, axleR: -1.0,
    gearTops: [20, 36, 58], gearAccel: [2.3, 1.85, 1.4], // drive8: top gear overdrive-ish, cruise rpm down
    idleRpm: 950, redline: 4600, shiftS: .26, suspHz: 1.7, suspTravel: .1, wheelHz: 12, yawCapDeg: 36, radiusFull: 19, driftGain: 0.5 },
  truck: { id: 'truck', wheelbase: 2.6, track: 1.69, wheelR: .36,
    maxKmh: 62, revKmh: 10, brake: 5.5, gripG: .68, steerDeg: 32, steerRamp: .24, steerReturn: .28, yawTau: .09, axleF: 1.467, axleR: -1.134,
    gearTops: [16, 28, 42, 60, 85], gearAccel: [2.1, 1.8, 1.45, 1.2, .95], // drive8: 5th overdrive
    idleRpm: 600, redline: 2600, shiftS: .36, suspHz: 1.2, suspTravel: .15, wheelHz: 9.5, yawCapDeg: 34, radiusFull: 25, driftGain: 0.6 },
};


export interface Input { throttle: number; steer: number; brake: boolean; handbrake: boolean }
export interface Readout {
  yawDeg: number; kmh: number; latG: number; lean: number; wheelDeg: number;
  gear: number; rpm: number; rpmFrac: number; shifting: boolean;
  accel: number; // longitudinal m/s^2 this step (suspension pitch forcing)
}

export class Vehicle {
  spec: Spec; id: VehicleId;
  x = 0; z = 0; heading = 0; speed = 0; steer = 0; slip = 0;
  slideX = 0; slideZ = 0; // world-space knock velocity from collisions (Drive6), tyre grip eats it
  cadence = 0; wobble = 0; loaded = false;
  pedal = 0; // filtered throttle 0..1 (drive3): binary W must not step accel
  avgPedal = 0; // slow EMA (tau 2s): binary-W feathering counts as part throttle for upshifts
  gear = 1; rpm: number; shiftT = 0; shifts = 0;
  private lastTap = -Infinity; private revDelay = 0; private leanState = 0;
  private brakeRamp = 0; private driftDir = 0; private yawRate = 0; // rad/s, inertia-lagged
  private shiftCut = false; private recoverT = 0; private recoverDir = 0;
  grade = 0; // road gradient rise/run along heading, set by main (bridges/banks)
  loadScale = 1; // drive8: main may set from suspension load (1 = static);
                 // multiplies tyre grip, brake and drive force
  axleLoadF = 1; axleLoadR = 1; // drive9: main sets from suspension axle
                 // loads (clamped .55..1.45); grip~front, brake~mean,
                 // drive~rear, all damped (.7+.3*load) in step()
  private kickVel = 0; // decaying collision yaw rate rad/s (tau .45s)
  private driftBlend = 0; // 0 grip .. 1 full drift, smooth initiation
  private shiftTorqueFloor = 0; // kickdown keeps some torque (converter)
  private overspeedCap = 0; // switch() excess speed bleeding off, m/s
  private simT = 0; private kickT = 0; private lastShiftT = -9;
  private kickArmed = true; // drive9: one kickdown per floor-it; re-arms on lift
  private liftUpshifts = 0; // drive9: at most one lift-off upshift
  private brakeT = 0;       // drive9: continuous braking time (downshift lockout)
  private steerCommit = 0;  // drive9: signed EMA of binary steer (tap-duty boost)
  private driftHold = false; // drive9: established-drift latch (blend floor)
  private torqueScale = 1; private boostT = 0; private wasShifting = false;
  private revArmed = false; private shiftFromGear = 1;
  private steerReleaseT = 1; // s since steer key released (pulse-bridge grace)
  private hbRamp = 0; // handbrake ramp-in (drive5: straight-line step)
  constructor(id: VehicleId = 'pickup') {
    this.id = id; this.spec = SPECS[id]; this.rpm = this.spec.idleRpm;
  }
  /** Collision impulse (Drive6): decompose into forward speed change +
   *  lateral slide the tyres then bite against. No instant stop: the
   *  momentum math in collision.ts decides how much speed survives. */
  applyImpact(dvx: number, dvz: number, yawKick: number) {
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    const fwd = dvx * fx + dvz * fz;
    this.speed += fwd;
    this.slideX += dvx - fwd * fx; this.slideZ += dvz - fwd * fz;
    // Drive8: kick is a decaying yaw-rate state (tau .45s), not a
    // one-frame yawRate blip the yaw lag ate (integral was ~1.9deg).
    // Cap .55 rad/s => worst integral ~14deg, a shove not a spin-out.
    this.kickVel = Math.max(-.55, Math.min(.55, this.kickVel + yawKick));
    // A hard lateral shove steps the rear out a little; grip recovers it.
    const lat = dvx * fz - dvz * fx;
    this.slip += Math.max(-.3, Math.min(.3, lat * .04));
  }
  velocity() {
    const dir = this.heading - this.slip;
    return { vx: Math.sin(dir) * this.speed + this.slideX,
             vz: Math.cos(dir) * this.speed + this.slideZ };
  }
  switch(id: VehicleId) {
    this.id = id; this.spec = SPECS[id];
    this.steer = 0; this.slip = 0; this.slideX = 0; this.slideZ = 0; this.cadence = 0; this.wobble = 0;
    this.leanState = 0; this.shiftT = 0; this.driftDir = 0; this.yawRate = 0; this.pedal = 0; this.avgPedal = 0; this.steerReleaseT = 1;
    this.torqueScale = 1; this.boostT = 0; this.wasShifting = false; this.kickT = 0;
    this.kickVel = 0; this.driftBlend = 0; this.shiftTorqueFloor = 0; this.loadScale = 1;
    this.axleLoadF = 1; this.axleLoadR = 1; this.kickArmed = true;
    this.liftUpshifts = 0; this.brakeT = 0; this.steerCommit = 0; this.driftHold = false;
    // Gear from road speed: switching at 60 used to reset to 1st and
    // shift-cut its way up with a torque spike (drive4 audit).
    const kmhSw = Math.abs(this.speed) * 3.6;
    this.gear = Math.max(1, this.spec.gearTops.findIndex(t => kmhSw < t * .92) + 1
      || this.spec.gearTops.length);
    this.rpm = this.spec.idleRpm;
    // Drive8: overspeed bleeds off over ~1s (engine braking/drag in a
    // slower vehicle), not an instant clamp 60->34 in one frame.
    this.overspeedCap = this.speed; // signed excess
  }
  /** Tap-W pedal: monotonic. 2 Hz beats hold, 2.5-3 Hz reaches sprint,
   *  >4 Hz plateaus with wobble — never collapses, mashing never wins. */
  tap(now: number) {
    if (this.id !== 'cycle') return;
    const dt = now - this.lastTap;
    this.lastTap = now;
    if (!isFinite(dt) || dt > .8) { this.cadence += (.15 - this.cadence) * .5; return; }
    const f = 1 / dt, tgt = Math.max(0, Math.min(1, (f - 1.2) / 1.3));
    this.cadence += (tgt - this.cadence) * .5;
    if (f > 4) this.wobble = Math.min(1, this.wobble + .25);
    else if (f > 3.5) this.wobble = Math.min(1, this.wobble + .12);
  }
  step(dt: number, input: Input): Readout {
    input = { ...input,
      steer: Math.max(-1, Math.min(1, input.steer || 0)),
      throttle: Math.max(-1, Math.min(1, input.throttle || 0)) };
    const s = this.spec;
    const prevSpeed = this.speed;

    // --- steering: speed-sensitive ramp. To lock: 0.13 s at village speed
    // rising to 0.42 s at top speed, so a tap at speed = partial lock
    // (GTA keyboard feel) instead of instant full yaw. Return to centre
    // and counter-steer are faster than turn-in. Analog/touch input below
    // full deflection is honoured proportionally.
    // Ramp by ABSOLUTE speed, return near-symmetric: the old stack
    // (slow ramp + fast return + steer^1.22 + yaw lag) made pulse
    // steering dead — 150ms on/off at 50km/h held R=116m, straight off
    // the R44.5m curve (auditor sim). Duty cycle must mean lock.
    const kmhAbs = Math.abs(this.speed) * 3.6;
    // DRIVE4: first-order lag toward the key. The ramp+grace+shaped-
    // return stack made pulse steering a cliff: same 50% duty gave
    // R=21m tapping at 100ms period vs R=41m at 1000ms (grace ate the
    // off-phase), duty 0.33->R95m vs 0.50->R32m @50. A lag makes mean
    // steer ~= duty at any tap frequency — duty means lock. Tau grows
    // with speed (tap at speed = partial lock), return/counter a
    // little faster so the wheel still centres in <0.25s.
    // Drive9: return-to-centre FASTER than turn-in (x0.62; drive8 x1.35
    // made a 100ms tap @50 swing 7deg, 87% of it after release, and
    // full-lock release yaw took 583ms to fall under 10%). Duty
    // steering survives because the steer curve exponent + radius
    // model keep mean curvature up (duty .33@50 R<=52, .5 R<=44 in
    // trace). Counter-steer (sign flip) stays fast so a slide can be
    // caught.
    const counterSteerIn = input.steer !== 0 && this.steer !== 0
      && Math.sign(input.steer) !== Math.sign(this.steer);
    const tauSteer = (.065 + .045 * Math.min(1, kmhAbs / 66))
      * (input.steer === 0 ? .6 : counterSteerIn ? .8 : 1)
      * (s.steerRamp / .17);
    this.steer += (input.steer - this.steer) * (1 - Math.exp(-dt / tauSteer));
    // Tap-duty commit: EMA (tau 1s) of BINARY steer only. Repeated
    // keyboard taps accumulate curvature authority (duty means lock)
    // while a single 100ms tap (commit ~0.1) and analog partial lock
    // (commit 0) are untouched — drive9 fast return alone broke duty
    // steering (duty .33@50 R70m vs <=52 target).
    const commitTgt = Math.abs(input.steer) > .99 ? input.steer : 0;
    this.steerCommit += (commitTgt - this.steerCommit)
      * (1 - Math.exp(-dt / .9));

    // --- pedal filter (drive3): throttle demand eases in/out
    // (tau .09 tip-in, .06 lift-off) so W is a pedal, not a switch —
    // accel and engine braking both follow `pedal`, killing the jerk
    // step. Brake/reverse read raw input (no filter on stopping) and
    // cycle tap-W bypasses (cadence is its own filter).
    const brakingNow = input.brake || (input.throttle < 0 && this.speed > .05);
    if (this.id === 'cycle') this.pedal = input.throttle > 0 ? 1 : 0;
    else {
      // drive5: W+Shift left pedal=1, releasing Shift surged +2.7m/s2
      const pedalTgt = brakingNow ? 0 : input.throttle > 0 ? input.throttle : 0;
      const tau = pedalTgt > this.pedal ? .12 : .085; // drive8: .15 made kickdown strong-accel late (>0.35s)
      this.pedal += (pedalTgt - this.pedal) * (1 - Math.exp(-dt / tau));
    }
    this.avgPedal += (this.pedal - this.avgPedal) * (1 - Math.exp(-dt / 2));
    if (input.throttle > 0) this.revArmed = false; // drive5: >=0 re-armed dwell every S-tap gap, creep impossible

    // --- gearbox: gear from road speed with hysteresis; upshift cuts
    // torque for shiftS (the pause/jolt), rpm drops to the next gear's
    // band. Downshift under braking/coast with engine braking.
    const kmhNow = Math.abs(this.speed) * 3.6;
    this.simT += dt;
    // Drive9 kickdown demand: held W >=0.30s IS the demand (feather
    // bursts are short, <0.3s). Drive8's 0.65s sustained gate + the
    // avgPedal<.65 gate were mutually exclusive for keyboard feather
    // cruise (duty .7 avgPedal ~.64, holding W raised it past .65
    // before .65s elapsed) — kickdown was dead, no kick in 4s. Now:
    // one kickdown per floor-it (kickArmed, re-armed by lifting below
    // .5, disarmed by a kickdown or a full-throttle redline upshift),
    // no avgPedal gate, no time-since-upshift gate.
    this.kickT = input.throttle > .85 ? this.kickT + dt : 0;
    if (input.throttle < .5) this.kickArmed = true;
    if (input.throttle > .1) this.liftUpshifts = 0;
    this.brakeT = brakingNow ? this.brakeT + dt : 0;
    if (s.gearTops.length > 1 && this.speed >= 0) {
      if (this.shiftT > 0) this.shiftT -= dt;
      // Force 1st at walking pace (drive9: braking to a stop left the
      // box in 3rd/4th, relaunch bogged).
      else if (kmhNow < 3 && this.gear > 1 && input.throttle <= 0) {
        this.shiftFromGear = this.gear; this.gear = 1; this.shifts++;
        this.shiftT = 0; this.shiftCut = false; this.lastShiftT = this.simT;
      }
      // Part-throttle upshift: threshold reads avgPedal (slow EMA) so
      // binary-W feathering counts as part throttle. Drive9 factor
      // .42+.38*avg^1.5 (was .58+.22*): light-throttle shift rpm
      // ~2400 (was ~3100), and an rpm floor after the shift
      // (~1500-1600, scaled for low-redline vehicles) stops lugging
      // (truck feather 40 cruised 5th @1193rpm). NEVER upshift while
      // braking / throttle<0 / handbrake (drive9: 57-in-3rd + S
      // instantly upshifted 3->4). Lift-off gets at most ONE upshift
      // (was two, killing engine braking); binary feather re-arms
      // that allowance on every W burst, so feather cruise still
      // walks up in the W-off phase.
      else if (!input.handbrake && !brakingNow && input.throttle >= 0
               && this.gear < s.gearTops.length
               && ((input.throttle < .99
                    && (input.throttle > .08
                        || (input.throttle === 0 && this.liftUpshifts < 1
                            && this.avgPedal > .15))
                    && this.simT - this.lastShiftT > 1.2 // anti-hunt lockout
                    && kmhNow >= s.gearTops[this.gear - 1]
                       * (.42 + .38 * Math.pow(this.avgPedal, 1.5))
                    && s.redline * kmhNow / s.gearTops[this.gear]
                       >= Math.max(Math.min(1550, s.idleRpm + .45 * (s.redline - s.idleRpm)),
                          // true overdrive top gear (pickup 6th): feather
                          // cruise 60 in 6th made W bursts long enough to
                          // kickdown-hunt; stay in 5th until ~71km/h
                          this.gear + 1 === s.gearTops.length
                            && s.gearTops[this.gear] > s.maxKmh * 1.3
                            ? s.redline * .44 : 0))
                   || kmhNow >= s.gearTops[this.gear - 1] * .985)) {
        const redlineUp = kmhNow >= s.gearTops[this.gear - 1] * .985;
        if (input.throttle === 0) this.liftUpshifts++;
        if (redlineUp && input.throttle > .85) this.kickArmed = false;
        this.shiftFromGear = this.gear;
        this.gear++; this.shiftT = s.shiftS; this.shifts++; this.shiftCut = true;
        this.shiftTorqueFloor = 0; this.lastShiftT = this.simT;
      } else if (this.gear > 1 && !input.handbrake && !brakingNow
               && this.kickArmed && this.kickT >= .30
               && kmhNow / s.gearTops[this.gear - 1] < .75) {
        // Kickdown to the LOWEST VALID gear: never into a gear whose
        // top is under kmh/0.88 (drive9: 60-in-4th kicked to 3rd top
        // 58, instantly re-upshifted, accel -0.19; auto 40-in-3rd
        // kicked to 2nd top 36). No valid lower gear = stay.
        // Torque floor .55: converter never fully lets go, strong
        // accel lands <=0.45s from flooring it.
        let target = this.gear;
        for (let g = 1; g < this.gear; g++)
          if (s.gearTops[g - 1] >= kmhNow / .88) { target = g; break; }
        if (target < this.gear) {
          this.shiftFromGear = this.gear; this.gear = target;
          this.shiftT = s.shiftS * .2; this.shifts++; this.shiftCut = true;
          this.shiftTorqueFloor = .85; this.lastShiftT = this.simT;
          this.kickArmed = false; this.kickT = 0;
        }
      } else if (this.gear > 1 && !input.handbrake
               && ((brakingNow && this.brakeT >= .35
                    && this.simT - this.lastShiftT >= .35
                    && kmhNow < s.gearTops[this.gear - 2] * .62)
                   || (!brakingNow && this.simT - this.lastShiftT > 1.2
                       && kmhNow < s.gearTops[this.gear - 2]
                          * (this.avgPedal < .15 ? .38 : .30)))) {
        // Downshift: under sustained braking step down every ~0.35s
        // (lockout) so a 60-0 stop ends in 1st ready to relaunch;
        // coast downshift sits well below the part-throttle upshift
        // point (hysteresis, no hunting).
        this.shiftFromGear = this.gear;
        this.gear--; this.shiftT = s.shiftS * .7; this.shifts++; this.lastShiftT = this.simT;
        this.shiftTorqueFloor = 0;
        this.shiftCut = input.throttle > .1; // coast downshift: no dead pedal
      }
    }
    const shifting = this.shiftT > 0 && this.shiftCut;
    // DRIVE4 shaped shift: torque ramps out over ~70ms and back over
    // ~90ms with a small re-engage overshoot (the jolt), instead of a
    // square-wave cut (jerk 214m/s3, worse than the pedal-step limit).
    if (this.wasShifting && !shifting) this.boostT = .12;
    this.wasShifting = shifting;
    if (this.boostT > 0) this.boostT -= dt;
    const torqueTgt = shifting ? this.shiftTorqueFloor : this.boostT > 0 ? 1.08 : 1;
    const torqueRate = dt / (shifting ? .14 : .16); // drive5: .07/.09 still jerk 54m/s3 on 1->2
    this.torqueScale += Math.max(-torqueRate,
      Math.min(torqueRate, torqueTgt - this.torqueScale));
    // RPM: proportional to speed in gear; clutch slip flare at launch;
    // CVT scooter flares toward redline under throttle.
    if (this.id === 'cycle') this.rpm = 0;
    else if (s.gearTops.length === 1) { // CVT
      const tgt = s.idleRpm + (s.redline - s.idleRpm) *
        Math.min(1, .25 + .75 * Math.max(kmhNow / s.maxKmh, input.throttle * .8));
      this.rpm += (tgt - this.rpm) * Math.min(1, dt * 3);
    } else if (this.speed < 0) {
      // Reverse rpm (drive9: was dead — idle at 2km/h, 1083 @5): flares
      // with reverse throttle and |speed|, ~1800-2200 at the rev cap.
      const revTop = Math.min(2100, s.redline * .85);
      const frac = Math.min(1, .3 * Math.max(0, -input.throttle)
        + .85 * kmhNow / s.revKmh);
      const tgt = s.idleRpm + (revTop - s.idleRpm) * frac;
      this.rpm += (tgt - this.rpm) * Math.min(1, dt * 10);
    } else {
      const inGear = s.redline * kmhNow / s.gearTops[this.gear - 1];
      // Drive8: clutch flare RISES with road speed then hands over to
      // inGear (both monotonic => no launch bog dip; old flare fell
      // as speed rose, rpm dipped while accelerating).
      const clutch = input.throttle > 0 && kmhNow < 16
        ? s.idleRpm + (s.redline * .55 - s.idleRpm)
          * Math.min(1, .3 + .7 * kmhNow / 12) * (.45 + .55 * input.throttle) : 0;
      const tgt = Math.max(s.idleRpm, Math.min(s.redline, Math.max(inGear, clutch)));
      // rpm falls fast on upshift (clutch), rises with speed otherwise
      this.rpm += (tgt - this.rpm) * Math.min(1, dt * (tgt < this.rpm ? 16 : 20)); // drive4: crisp drop, redline actually reached
    }

    // --- longitudinal ---
    let targetSpeed = s.maxKmh / 3.6;
    if (this.id === 'cycle') {
      this.cadence = Math.max(0, this.cadence - dt * .25);
      this.wobble = Math.max(0, this.wobble - dt * .9);
      const pedalling = input.throttle > 0 || this.cadence > .12;
      targetSpeed = (pedalling ? Math.max(18, 18 + 17 * this.cadence - 9 * this.wobble) : 0) / 3.6;
    }
    // Aero+rolling drag scaled so top gear still pulls to maxKmh.
    // DRIVE4: drag no longer caps top speed (that made lift-off coast
    // at 1.27m/s2 @60 — a brake pedal — and deadened the bottom half
    // of the pedal). Top speed is capped by the torque taper below.
    const dragK = s.gearAccel[s.gearAccel.length - 1] * .8 / ((s.maxKmh / 3.6) ** 2) * .35;
    const drag = dragK * this.speed * Math.abs(this.speed) + .08 * Math.sign(this.speed);
    const gradeA = Math.max(-2.5, Math.min(2.5, 9.81 * this.grade));
    const braking = input.brake || (input.throttle < 0 && this.speed > .05);
    // drive5: S ramp .28s = progression (gentle braking exists), Shift
    // .10s = emergency. Was .12s to 0.86g, a 0.1s tap shed 2km/h.
    this.brakeRamp = braking ? Math.min(1, this.brakeRamp + dt / (input.brake ? .10 : .28))
                             : Math.max(0, this.brakeRamp - dt / .08);
    this.hbRamp = input.handbrake ? Math.min(1, this.hbRamp + dt / .15)
                                  : Math.max(0, this.hbRamp - dt / .08);
    if (this.id === 'cycle' && !input.handbrake && input.throttle >= 0 && this.cadence > .12) {
      if (this.speed < targetSpeed) this.speed += (1.6 + 2.2 * this.cadence) * dt; // drive4: tap cycle was fastest thing in village (0-30 1.9s)
      else this.speed = Math.max(targetSpeed, this.speed - 1.5 * dt);
    } else if (input.handbrake && braking && Math.abs(this.speed) > 2
               && (this.driftBlend > .3 || Math.abs(this.slip) > .08)) {
      // Trail-brake drift: S tightens an ESTABLISHED slide at ~35%
      // brake while slip/yaw stay in drift mode. Drive9 gate: Space+S
      // in a straight line used to take this branch and stop from 60
      // in 63.6m (S alone 23.9m) — no drift, no trail-brake, it falls
      // through to the normal brake path below.
      const dec = s.brake * .35 * this.brakeRamp * this.loadScale
        * (.7 + .3 * Math.max(.55, Math.min(1.45,
            (this.axleLoadF + this.axleLoadR) / 2))) * dt;
      this.speed -= Math.sign(this.speed) * Math.min(Math.abs(this.speed), dec);
    } else if (input.handbrake && !braking && Math.abs(this.speed) > .5) {
      // Drift scrub: firm but not a wall; throttle keeps some drive so a
      // powered slide can be held (GTA), full hold only at standstill.
      // Powered drift (verifier blocker retune): relief 1.9/drive .45
      // GAINS speed (50->51.8kmh/3s) with a feathering cliff (pedal
      // .8->43.7 vs 1.0->51.8). Lower base scrub + gentler relief/drive
      // sustains or slowly bleeds at full pedal and responds smoothly:
      // net @50 gear3 = -1.45+.55+.63 = -.27 m/s2 full pedal,
      // -.51 at pedal .8 (no cliff, no upshift amplification).
      // DRIVE4: scrub is per-vehicle + slip-scaled (a 28deg slide bled
      // exactly like straight rolling; Space alone from 60 took 95.6m).
      // Straight-line handbrake = rear lock ~2.8m/s2.
      // Drive8: cycle/tractor scrub was a wall (powered drift bleed
      // 100%/76% in 3s); light/slow vehicles now bleed <=~35%.
      const base = { pickup: 1.05, tractor: .75, scooter: 1.05, auto: .95, truck: 1.1, cycle: .5 }[this.id];
      // Drive6 tyre bite: lateral resistance grows hard with slip angle
      // (sin term x4 vs drive5) — the tyres are dragging sideways
      // through grip, not skating on butter. Throttle feeds drive
      // against that bite, so pedal modulates radius/speed instead of
      // the slide being frictionless and free.
      // Drive8: scrub blends continuously with steer (was a cliff at
      // |steer| .15: straight 2.8 vs drift ~1.6 in one frame).
      const ss = Math.max(0, Math.min(1, (Math.abs(this.steer) - .1) / .4));
      const scrubBlend = Math.max(this.driftBlend, ss * ss * (3 - 2 * ss));
      // Drive9: drive relief ONLY in an established drift. Space+W in
      // a straight line used to get pedal relief + drive feed against
      // a 2.6 scrub and took ~86-125m to stop from 60; straight-line
      // handbrake is a rear lock (~2.9m/s2) whatever the pedal does.
      // Steer commitment (ss) also counts so cycle/tractor (driftGain
      // ~0, blend stays low) still get powered-scrub relief in a turn.
      const powered = this.driftBlend > .3 || ss > .5;
      const scrub = Math.max(.15, (1 - scrubBlend) * 2.9 * this.hbRamp
          + scrubBlend * (base + 1.55 * Math.sin(Math.abs(this.slip))
            + .9 * Math.abs(this.yawRate))
        - (powered ? .35 * this.pedal : 0));
      this.speed -= Math.sign(this.speed) * Math.min(Math.abs(this.speed), scrub * dt);
      if (powered && input.throttle > 0 && !shifting)
        this.speed += s.gearAccel[this.gear - 1] * .30 * this.pedal * dt;
    } else if (input.handbrake && !braking) {
      this.speed -= Math.sign(this.speed) * Math.min(Math.abs(this.speed), 6 * dt);
    } else if (braking) {
      // ONE brake path: S and Shift never stack (was 18 m/s^2 = 1.84 g).
      // Brakes oppose motion in reverse too (no one-step snap to 0).
      // Shift (input.brake) is the emergency brake x1.12; S is the
      // normal brake. They never stack (single path, max wins).
      // drive5: pickup 6.2 (rusty, ~22m 60-0 S / ~18m Shift emergency
      // x1.25); drag add-on dropped (was 0.86g sports-car, Shift +0.7m).
      // Drive8: flat 6.8 cap made every vehicle peak identically.
      // Per-vehicle spec.brake is the S peak, Shift x1.18 emergency.
      const dec = s.brake * (input.brake ? 1.18 : 1) * this.brakeRamp
        * this.loadScale
        * (.7 + .3 * Math.max(.55, Math.min(1.45,
            (this.axleLoadF + this.axleLoadR) / 2))) * dt; // drive9 axle loads
      this.speed = this.speed > 0 ? Math.max(0, this.speed - dec)
                                  : Math.min(0, this.speed + dec);
      if (this.speed === 0 && input.throttle < 0) this.revDelay = Math.max(this.revDelay, .15);
    } else if (input.throttle > 0 && this.speed < -.05) {
      this.speed = Math.min(0, this.speed + s.brake * dt); // W brakes out of reverse first
    } else if (input.throttle >= 0 && this.speed >= -.05) {
      // Drive AND coast share this branch (verifier blocker): the old
      // coast branch dropped the drive term in one frame on W-release
      // (jerk 182 m/s3 @30). Now the drive term decays with the pedal
      // state (tau .06) and engine braking ramps in as pedal falls —
      // press and release are both filtered, no branch switch.
      if (this.id === 'cycle' && this.speed >= targetSpeed && input.throttle > 0) {
        // Cycle hold-W cap: no drive past hold speed (cadence branch
        // above owns pedalling decay); pedal bypasses the filter.
      } else {
        // Torque curve (drive9 flattened .92+.18frac, was .8+.38frac):
        // launch spiked 4.35m/s2, post-shift bogged 1.76@40 then
        // surged 2.61@50. During the cut, torque still comes from the
        // OLD gear's curve (clutch opens before the ratio changes) —
        // otherwise the gearAccel step stacks on the torque ramp.
        const aGear = shifting ? this.shiftFromGear : this.gear;
        const inGearFrac = s.gearTops.length > 1
          ? Math.min(1, kmhNow / s.gearTops[aGear - 1]) : .7;
        let a = this.id === 'cycle' ? 1.6 + 2.2 * this.cadence
          : s.gearAccel[aGear - 1] * (.92 + .18 * inGearFrac)
            * (this.loaded ? .78 : 1) * this.loadScale
            * (.7 + .3 * Math.max(.55, Math.min(1.45, this.axleLoadR))) // drive9 rear load
            * (1 + .05 * Math.max(0, 1 - kmhNow / 12)); // drive9: launch mult trimmed .6->.05 (peak was 4.35m/s2)
        // Top-speed torque taper (replaces drag cap, drive4).
        const topFrac = kmhNow / s.maxKmh;
        if (topFrac > .88) a *= 1 - .5 * ((topFrac - .88) / .12) ** 2; // drive5: taper from .8 felt like limiter 6km/h early
        // Pedal-filtered drive through the shaped torque scale (shift
        // cut/re-engage); engine braking fades out fast as the pedal
        // comes in (bottom of pedal is alive: 30% throttle launches).
        const eng = s.gearTops.length > 1 ? 1.9 / this.gear : .3; // drive9: per-gear engine braking distinct (3rd vs 5th lift-off gap >=0.25m/s2 @50, was 0.13)
        // drive5: torque ~ pedal^1.35 so binary-W taps give part torque (1.7 killed 30% launch)
        // (cruise duty was a cliff: 18% duty held 30, natural tapping
        // put you at 55-66 = Gate0 unfollowable regime).
        // Drive8 bottom of pedal alive: exponent 1.35->1.25, engine
        // brake fades by 25% pedal and with road speed (5% throttle
        // from stop used to drive BACKWARDS through zero).
        const engNow = eng * Math.max(0, 1 - 4.0 * this.pedal)
          * Math.min(1, Math.abs(this.speed) / 2.2) * (shifting ? .3 : 1);
        this.speed += (a * Math.pow(this.pedal, 1.25) * this.torqueScale - drag
          - engNow - gradeA) * dt;
        if (input.throttle > 0 && prevSpeed >= 0 && this.speed < 0
            && this.grade < .08) this.speed = 0; // never backwards on throttle
        if (input.throttle === 0 && this.pedal < .02 && this.speed < 0 && this.grade <= .04) this.speed = 0; // drive5: rollback on steep bank
      }
      this.revDelay = 0;
    } else if (input.throttle < 0) {
      // Consistent stop->reverse dwell however speed crossed zero
      // (was 0s for tractor/auto/truck, 0.37s pickup — frame luck).
      if (!this.revArmed && Math.abs(this.speed) <= .05) {
        this.revDelay = Math.max(this.revDelay, .15); this.revArmed = true;
      }
      if (this.revDelay > 0) { // dwell: settle to a full stop first
        this.revDelay -= dt;
        this.speed = Math.sign(this.speed)
          * Math.max(0, Math.abs(this.speed) - s.brake * dt);
      } else this.speed += (input.throttle * s.gearAccel[0] * .45 - drag - gradeA) * dt; // drive5: reverse was 1.6m/s2 to 14km/h
    } else {
      // Reverse coast only (forward coast is the unified branch above):
      // sign-based decel so it settles at 0, never rolls through.
      const eng = .3 // drive5: reverse coast eng 1.1 in 1st killed tap-creep
        * Math.max(0, 1 - 2.4 * this.pedal);
      this.speed += (-Math.sign(this.speed) *
        Math.min(Math.abs(this.speed) / Math.max(dt, 1e-9), eng + Math.abs(drag))
        - gradeA) * dt;
      if (Math.abs(this.speed) < .02 && input.throttle === 0) this.speed = 0;
    }
    // Corner scrub: saturated tyres bleed speed (was free: full lock
    // circled at top speed forever, slip 5deg, zero loss).
    const latPrev = Math.abs(this.speed * this.yawRate) / 9.81;
    if (!braking && !input.handbrake && latPrev > .25)
      this.speed -= Math.sign(this.speed) * Math.min(Math.abs(this.speed),
        3.4 * latPrev * latPrev * dt); // drive8: 1.9 < drive force, saturated full-lock+W still gained speed
    // Overspeed (switch into slower vehicle): excess bleeds tau .45s,
    // ~gone in 1s, instead of the old instant clamp. Signed: reverse
    // excess only raises the reverse cap, never the forward one.
    const capF = Math.max(s.maxKmh / 3.6, this.overspeedCap);
    const capR = Math.max(s.revKmh / 3.6, -this.overspeedCap);
    const decay = Math.exp(-dt / .45);
    this.overspeedCap = this.overspeedCap > s.maxKmh / 3.6
      ? s.maxKmh / 3.6 + (this.overspeedCap - s.maxKmh / 3.6) * decay
      : this.overspeedCap < -s.revKmh / 3.6
        ? -s.revKmh / 3.6 + (this.overspeedCap + s.revKmh / 3.6) * decay
        : this.overspeedCap * decay;
    this.speed = Math.max(-capR, Math.min(capF, this.speed));
    const kmh = Math.abs(this.speed) * 3.6;

    // --- yaw: RADIUS-based (drive9). Drive8 partial lock was a fixed
    // yaw fraction of a grip/yaw-capped full lock, so the same steer
    // gave R39m @36 and R56m @50 and R93m @66 (braking tightened the
    // radius by itself; wheel visual 24deg vs path-equiv 6.9deg — the
    // wheels lied, Gate0 pattern). Now steer commands CURVATURE:
    // kappa = steerCurve / Rlock, Rlock blending from the kinematic
    // parking radius (wb/tan(steerDeg), U-turn dia <=9m) at walking
    // pace to spec.radiusFull at cruise, so partial-lock radius is
    // roughly speed-stable until the grip cap (latG <= gripG, friction
    // circle under braking) takes over. Full lock @66 pickup is
    // grip-capped R~40m < road Rmin 44.5; faster entries brake.
    const vAbs = Math.abs(this.speed);
    const steerCurve = Math.sign(this.steer) * Math.pow(Math.abs(this.steer), .65);
    const steerEff = steerCurve; // slip visuals follow the same curve
    const smooth = (a: number, b: number, x: number) => {
      const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
      return t * t * (3 - 2 * t);
    };
    const rKin = s.wheelbase / Math.tan(s.steerDeg * Math.PI / 180);
    const rLock = rKin + (s.radiusFull - rKin) * smooth(8, 38, kmh);
    // Drift initiation is a BLEND, not a switch. Drive9: initiation
    // graded from steer .12 (steer .25 = some slip, .5 = more, no
    // cliff), an ESTABLISHED slide (slip built) holds blend ~.85
    // whatever the steer does — drive8 held .45 neutral but .9 under
    // counter-steer, so counter -0.25 rotated MORE than neutral
    // (+33 vs +30deg/2s, non-monotonic). driftGain ~0 for
    // cycle/tractor (was slip14deg/yaw28 @29 on a cycle).
    const initBlend = input.handbrake
      ? smooth(.12, .55, Math.abs(this.steer)) * smooth(4, 7, vAbs)
        * s.driftGain : 0;
    if (input.handbrake && initBlend > .04 && this.driftDir === 0)
      this.driftDir = Math.sign(this.steer);
    else if (!input.handbrake && Math.abs(this.slip) < .05) this.driftDir = 0;
    const counter = this.driftDir !== 0 && this.steer * this.driftDir < -.2;
    if (this.driftBlend > .65) this.driftHold = true;
    if (!input.handbrake) this.driftHold = false;
    let blendTgt = 0;
    if (input.handbrake && this.driftDir !== 0 && vAbs > 2)
      blendTgt = Math.max(initBlend,
        this.driftHold ? .85 * s.driftGain : 0);
    this.driftBlend += (blendTgt - this.driftBlend)
      * Math.min(1, dt * (blendTgt > this.driftBlend ? 14 : 3.5));
    if (!input.handbrake) this.driftBlend *= Math.exp(-dt * 4);
    // Recovery window outlives slip decay (fishtail guard).
    if (!input.handbrake && this.driftDir !== 0 && Math.abs(this.slip) > .1) {
      this.recoverT = 1.2; this.recoverDir = this.driftDir;
    } else if (this.recoverT > 0) this.recoverT -= dt;
    // Friction circle + load scales on grip (drive9: front axle load,
    // damped; braking scales lat cap down — latG stays <=0.90).
    const grip = s.gripG * (this.loaded ? .88 : 1) * this.loadScale
      * (.7 + .3 * Math.max(.55, Math.min(1.45, this.axleLoadF)))
      * (braking && !input.handbrake
        ? Math.sqrt(Math.max(.3, 1 - .45 * this.brakeRamp * this.brakeRamp)) : 1);
    const gripYaw = vAbs > .1 ? grip * 9.81 / vAbs : Infinity;
    const yawCap = Math.max(24, (s.yawCapDeg ?? 38) - .11 * kmh) * Math.PI / 180;
    const commitMag = Math.abs(this.steerCommit);
    const commitAdd = Math.sign(this.steerCommit) === Math.sign(this.steer)
        || this.steer === 0
      ? Math.sign(this.steerCommit) * .5
          * (commitMag * commitMag) / (commitMag * commitMag + .12)
          * Math.exp(-Math.max(0, commitMag - .45) * 3)
          * smooth(.15, .25, commitMag) * smooth(.01, .08, Math.abs(this.steer))
          * (1 - .85 * smooth(52, 64, kmh)) : 0;
    const effCurve = Math.max(-1, Math.min(1, steerCurve + commitAdd));
    const kappaYaw = vAbs * effCurve / rLock;
    let yawTarget = Math.sign(kappaYaw)
      * Math.min(Math.abs(kappaYaw), gripYaw, yawCap);
    if (this.driftBlend > .01 && this.driftDir !== 0) {
      // Drift yaw: nose rotates up to .88g lateral. Counter-steer
      // factor is monotonic in steer*driftDir (drive9): graded from
      // -0.05, balance near -0.45, full counter straightens
      // (heading <=8deg/2s). Neutral factor .42, full lock 1.
      const base = Math.min(vAbs / rLock * 1.35, .88 * 9.81 / Math.max(vAbs, .1),
        (.58 + .35 * Math.min(1, vAbs / 14)) * grip / .95);
      const sRel = this.steer * this.driftDir;
      const factor = sRel >= 0 ? .42 + .58 * sRel
        : Math.max(.02, .42 * Math.pow(1 + sRel, 1.3));
      const driftYaw = this.driftDir * base * factor;
      yawTarget = yawTarget * (1 - this.driftBlend) + driftYaw * this.driftBlend;
    }
    // Drift-release recovery: cap opposite yaw (no fishtail snap,
    // exit yaw >= -15deg/s).
    if (this.recoverT > 0 && Math.sign(yawTarget) === -this.recoverDir
        && !input.handbrake)
      yawTarget = -this.recoverDir * Math.min(Math.abs(yawTarget), .16);
    if (this.speed < 0) // parking reverse: gentle rotation, R~5m
      yawTarget = Math.sign(yawTarget) * Math.min(Math.abs(yawTarget), .55);
    if (vAbs < .3) yawTarget = 0;
    // Yaw inertia lag; on steer release the body settles faster
    // (drive9 tau .04 vs .09: tap tail / full-lock release).
    const yawTauEff = input.steer === 0 ? Math.min(s.yawTau, .035)
      : Math.abs(yawTarget) > Math.abs(this.yawRate) ? s.yawTau * 1.2 : s.yawTau;
    this.yawRate += (yawTarget - this.yawRate) * (1 - Math.exp(-dt / yawTauEff));
    const yaw = this.yawRate * Math.sign(this.speed || 1);
    this.heading += (yaw + this.kickVel) * dt;
    this.kickVel *= Math.exp(-dt / .45); // collision spin decays, no spin-out

    // Slip: blended like yaw. Drift slip scales with steer commitment
    // (.55+.45|steer|) so .30 vs .36 steer grades smoothly; counter-
    // steer tucks the angle in but never flips it.
    const normalSlip = steerEff * Math.min(.09, vAbs * .005);
    const driftSlip = this.driftDir * Math.min(.36, .13 + vAbs * .015)
      * (.55 + .45 * Math.abs(this.steer))
      * (counter ? .68 : .82 + .18 * this.pedal);
    const slipTarget = normalSlip * (1 - this.driftBlend)
      + driftSlip * this.driftBlend;
    const slipRate = this.driftBlend > .05 ? 5.5 : this.driftDir !== 0 ? 3.4 : 4.5;
    this.slip += (slipTarget - this.slip) * Math.min(1, dt * slipRate);

    const dir = this.heading - this.slip;
    this.x += (Math.sin(dir) * this.speed + this.slideX) * dt;
    this.z += (Math.cos(dir) * this.speed + this.slideZ) * dt;
    // Tyre bite eats collision slide: lateral grip ~0.7g of scrub, so a
    // shove deflects and dies in ~0.5s instead of ice-skating (Drive6).
    const slideMag = Math.hypot(this.slideX, this.slideZ);
    if (slideMag > .01) {
      const eat = Math.min(slideMag, 6.5 * dt + slideMag * 2.2 * dt);
      this.slideX -= this.slideX / slideMag * eat;
      this.slideZ -= this.slideZ / slideMag * eat;
    } else { this.slideX = 0; this.slideZ = 0; }

    let lean = 0;
    if (s.lean) {
      const leanTarget = Math.atan(Math.abs(this.speed) * Math.abs(yaw) / 9.81)
        * Math.sign(yaw || this.steer || 1);
      this.leanState += (leanTarget - this.leanState) * Math.min(1, dt / .04);
      lean = this.leanState;
    }
    // Front-wheel angle from the PATH radius (drive9): equiv angle
    // atan(wb/Rpath), shown at 1.6x so it reads, never more — drive8
    // showed 24deg while the path equiv was 6.9deg (wheels lied).
    // Continuous at standstill (kappa from steer/rKin), counter-steer
    // in a drift shows against the yaw, blended by driftBlend.
    const kappaPath = vAbs < .3 ? steerCurve / rKin : this.yawRate / vAbs;
    let wheelDeg = Math.max(-s.steerDeg, Math.min(s.steerDeg,
      1.6 * Math.atan(s.wheelbase * kappaPath) * 180 / Math.PI));
    if (this.driftBlend > .08 && this.driftDir !== 0
        && this.steer * this.driftDir < 0) {
      const counterDeg = this.steer
        * Math.min(s.steerDeg, 16 + 18 * Math.exp(-vAbs / 8));
      wheelDeg = wheelDeg * (1 - this.driftBlend)
        + counterDeg * this.driftBlend;
    }
    return {
      yawDeg: (yaw + this.kickVel) * 180 / Math.PI,
      kmh, latG: this.speed * yaw / 9.81, lean, // signed: roll/lean follow real lateral accel, not steer sign
      wheelDeg,
      gear: this.gear, rpm: this.rpm,
      rpmFrac: s.redline > 1 ? Math.max(0, Math.min(1,
        (this.rpm - s.idleRpm) / (s.redline - s.idleRpm))) : 0,
      shifting, accel: dt > 0 ? (this.speed - prevSpeed) / dt : 0,
    };
  }
}
