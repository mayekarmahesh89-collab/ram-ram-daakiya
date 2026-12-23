// Drive37 A05 — animal life layer: head / ears / tail / breathing.
// Pure CPU pose engine, no THREE import: animals.ts owns geometry +
// shader, this owns *behaviour*. One AnimalLife per animal, stepped
// with the same dt as the herd sim; outputs are small angles (rad)
// + a 0..1 breath value, packed by animals.ts into two extra
// instanced attributes aLifeB=(earL,earR,tailSway,breath) and
// aLifeC=(headYaw,headPitch,tailLift,headRoll) — aLife itself is
// the A02 bovine jaw/blink/ear-alert channel, kept separate.
// Zero extra draw calls. Wired Drive38 (patch was Drive31-based).
//
// Sign conventions (animal-local, forward = +z, up = +y):
//   headYaw   + turns the head toward local +x
//   headPitch + nods down (added on top of the graze pitch)
//   headRoll  + tilts the poll toward local +x (dog curiosity)
//   earL/earR + flicks/droops/pins that ear outward-down,
//             - pricks it up/forward (attention)
//   tailSway  + swings the tail tip toward local +x
//   tailLift  + raises the tail, - tucks it (dog flee)
//   breath    0 = exhaled, 1 = full inhale (ribcage expansion)
// Deterministic: seeded LCG only, no Math.random, no Date. Same
// seed + same inputs => identical pose trace (unit-tested).

export type LifeSpecies = 'buffalo' | 'cow' | 'horse' | 'goat' | 'dog';
export type LifeState = 'graze' | 'idle' | 'walk' | 'flee' | 'look' | 'eat';

export interface LifeInput {
  state: LifeState;
  /** Ground speed m/s (0 standing). Drives breath exertion + nod. */
  speed: number;
  /** 0 head up .. 1 full graze (animals.ts a.graze). */
  graze: number;
  /** Gait phase rad (animals.ts a.phase) for walk head-nod sync. */
  gaitPhase?: number;
  /** Body yaw rate rad/s; tail + ears lag against it (inertia). */
  yawRate?: number;
  /** Player bearing in animal-local frame, rad, + toward local +x.
   *  Use relativeBearing() below. Omit when nobody is near. */
  playerBearing?: number;
  /** Player distance m. Omit / Infinity when far. */
  playerDist?: number;
}

export interface LifePose {
  headYaw: number; headPitch: number; headRoll: number;
  earL: number; earR: number;
  tailSway: number; tailLift: number;
  breath: number; breathRate: number; // breaths/min, for probes
  alert: number; // 0..1 startle envelope, for probes/tests
}

/** World offset (dx,dz) -> animal-local bearing (+ toward local +x).
 *  Body forward is (sin yaw, cos yaw); local +x in world is
 *  (cos yaw, -sin yaw) under THREE rotation-Y. */
export function relativeBearing(yaw: number, dx: number, dz: number): number {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return Math.atan2(dx * c - dz * s, dx * s + dz * c);
}

interface Params {
  breathRest: number; breathMax: number; // breaths/min
  fleeSpeed: number;                      // m/s = full exertion
  headYawMax: number; headOmega: number;  // rad, spring rad/s
  scanMean: number;                       // s between idle head scans
  earFlickMean: number; earFlickAmp: number;
  swishMean: number;                      // s between fly-swish bursts (0 = wag species)
  tailIdleAmp: number; tailIdleHz: number;
  tailLiftBase: number;
}
// Resting rates are field-plausible (bovine/equine ~12-16/min, goat
// ~22, dog ~24; dog pant + horse gallop breath run far higher).
const PARAMS: Record<LifeSpecies, Params> = {
  buffalo: { breathRest: 14, breathMax: 40, fleeSpeed: 3.5, headYawMax: .55,
    headOmega: 3.2, scanMean: 5.5, earFlickMean: 5, earFlickAmp: .8,
    swishMean: 4.5, tailIdleAmp: .12, tailIdleHz: .35, tailLiftBase: 0 },
  cow: { breathRest: 16, breathMax: 44, fleeSpeed: 4, headYawMax: .6,
    headOmega: 3.6, scanMean: 5, earFlickMean: 5.5, earFlickAmp: .8,
    swishMean: 5, tailIdleAmp: .12, tailIdleHz: .35, tailLiftBase: 0 },
  horse: { breathRest: 12, breathMax: 72, fleeSpeed: 6.5, headYawMax: .75,
    headOmega: 4.6, scanMean: 4, earFlickMean: 4, earFlickAmp: .7,
    swishMean: 4, tailIdleAmp: .1, tailIdleHz: .3, tailLiftBase: .05 },
  goat: { breathRest: 22, breathMax: 62, fleeSpeed: 3.8, headYawMax: .8,
    headOmega: 5.2, scanMean: 3.2, earFlickMean: 3.5, earFlickAmp: .6,
    swishMean: 0, tailIdleAmp: .22, tailIdleHz: 1.4, tailLiftBase: .38 },
  dog: { breathRest: 24, breathMax: 150, fleeSpeed: 4.6, headYawMax: .9,
    headOmega: 6.5, scanMean: 2.8, earFlickMean: 6, earFlickAmp: .45,
    swishMean: 0, tailIdleAmp: .3, tailIdleHz: 2.2, tailLiftBase: .28 },
};

const clamp = (v: number, lo: number, hi: number) =>
  v < lo ? lo : v > hi ? hi : v;

export class AnimalLife {
  readonly pose: LifePose = { headYaw: 0, headPitch: 0, headRoll: 0,
    earL: 0, earR: 0, tailSway: 0, tailLift: 0,
    breath: 0, breathRate: 0, alert: 0 };
  private p: Params; private sp: LifeSpecies;
  private rngState: number;
  private t = 0;
  // head spring + scan target
  private headYaw = 0; private headYawVel = 0;
  private scanYaw = 0; private scanT: number;
  private shakeT = -1; private shakeNext: number; // horse head-shake
  // ears: base pose (smoothed) + flick envelope per ear
  private earBase = 0; private earFlop = 0;
  private flickT = [-1, -1]; private flickNext: [number, number];
  private flickAmp = [.7, .7];
  // tail spring (inertia) + swish burst clock
  private tailSway = 0; private tailVel = 0; private tailLift: number;
  private swishT = -1; private swishNext: number;
  // breathing
  private breathPhase: number; private breathRate: number;
  private alertEnv = 0;

  constructor(species: LifeSpecies, seed = 1) {
    this.sp = species; this.p = PARAMS[species];
    this.rngState = (Math.floor(Math.abs(seed) * 2654435761) >>> 0) || 1;
    this.scanT = 1 + this.rng() * this.p.scanMean;
    this.flickNext = [this.rng() * this.p.earFlickMean,
      this.rng() * this.p.earFlickMean];
    this.swishNext = 1 + this.rng() * Math.max(1, this.p.swishMean);
    this.shakeNext = 14 + this.rng() * 20;
    this.breathPhase = this.rng();
    this.breathRate = this.p.breathRest;
    this.tailLift = this.p.tailLiftBase;
    this.pose.breathRate = this.breathRate;
    this.pose.tailLift = this.tailLift;
  }

  private rng(): number { // LCG, same family as animals.ts herd rng
    this.rngState = (this.rngState * 1103515245 + 12345) & 0x7fffffff;
    return this.rngState / 0x7fffffff;
  }
  /** Exponential-ish interval around a mean (never a metronome). */
  private interval(mean: number): number {
    return mean * (0.35 + -Math.log(1 - this.rng() * 0.92));
  }

  /** Startle: honk, near-miss, hit, notice(). Ears prick first,
   *  head snaps up, breath catches, tail clamps/tucks briefly. */
  alert(strength = 1): void {
    this.alertEnv = Math.max(this.alertEnv, clamp(strength, 0, 1));
    // A startled animal stops mid-flick and orients both ears.
    this.flickT = [-1, -1];
  }

  step(dtRaw: number, inp: LifeInput): LifePose {
    const dt = isFinite(dtRaw) ? clamp(dtRaw, 0, 0.1) : 0; // hitch/NaN-proof
    if (dt <= 0) return this.pose;
    this.t += dt;
    const p = this.p, sp = this.sp;
    const speed = Math.max(0, inp.speed || 0);
    const graze = clamp(inp.graze || 0, 0, 1);
    const fleeing = inp.state === 'flee';
    const moving = speed > 0.15;
    const pDist = inp.playerDist ?? Infinity;
    const playerNear = pDist < 9 && inp.playerBearing !== undefined &&
      isFinite(inp.playerBearing);
    this.alertEnv = Math.max(0, this.alertEnv - dt / 1.6);

    // ---- breathing: rate eases toward exertion target; waveform
    // inhales over 40% of the cycle, exhales + rests over 60%.
    const exert = clamp(speed / p.fleeSpeed, 0, 1);
    let rateWant = p.breathRest + (p.breathMax - p.breathRest) *
      exert * exert * (fleeing ? 1 : 0.55);
    if (this.alertEnv > 0.55) rateWant *= 0.35; // breath catch
    else if (this.alertEnv > 0.05) rateWant *= 1.35; // rebound
    this.breathRate += (rateWant - this.breathRate) *
      Math.min(1, dt * (rateWant > this.breathRate ? 0.9 : 0.35));
    this.breathPhase = (this.breathPhase +
      dt * this.breathRate / 60) % 1;
    const bp = this.breathPhase;
    const wave = bp < 0.4 ? Math.sin(bp / 0.4 * Math.PI / 2)
      : Math.pow(Math.cos((bp - 0.4) / 0.6 * Math.PI / 2), 1.35);
    const breathAmp = fleeing ? 1 : graze > 0.5 ? 0.95 : 0.82;
    const breath = clamp(wave * breathAmp, 0, 1);

    // ---- head target: graze sweep > player attention > idle scan.
    let yawWant: number;
    if (fleeing) yawWant = 0;
    else if (graze > 0.45 && !playerNear) {
      // Muzzle sweeps side to side tearing grass; never metronomic:
      // two incommensurate sines.
      yawWant = (Math.sin(this.t * 0.55) * 0.7 +
        Math.sin(this.t * 0.23 + 1.7) * 0.3) * p.headYawMax * 0.62 * graze;
    } else if (playerNear && (inp.state === 'look' || inp.state === 'idle'
        || sp === 'dog')) {
      yawWant = clamp(inp.playerBearing!, -p.headYawMax, p.headYawMax);
    } else if (moving) {
      yawWant = Math.sin(this.t * 0.31) * p.headYawMax * 0.22;
    } else {
      this.scanT -= dt;
      if (this.scanT <= 0) { // saccade to a new point of interest
        this.scanT = this.interval(p.scanMean);
        this.scanYaw = (this.rng() * 2 - 1) * p.headYawMax * 0.78;
        if (this.rng() < 0.25) this.scanYaw *= 0.25; // often just ahead
      }
      yawWant = this.scanYaw;
    }
    // Critically-damped-ish spring; alert stiffens it (snap up/round).
    const omega = p.headOmega * (1 + this.alertEnv * 1.1);
    const acc = omega * omega * (yawWant - this.headYaw) -
      2 * 0.92 * omega * this.headYawVel;
    this.headYawVel = clamp(this.headYawVel + acc * dt, -3.2, 3.2);
    this.headYaw = clamp(this.headYaw + this.headYawVel * dt,
      -p.headYawMax, p.headYawMax);

    // Horse head-shake: rare, brief, unmistakably equine.
    let shake = 0;
    if (sp === 'horse' && !moving && graze < 0.4) {
      this.shakeNext -= dt;
      if (this.shakeNext <= 0 && this.shakeT < 0) {
        this.shakeT = 0; this.shakeNext = 16 + this.rng() * 26; }
    }
    if (this.shakeT >= 0) {
      this.shakeT += dt;
      const k = this.shakeT / 0.85;
      if (k >= 1) this.shakeT = -1;
      else shake = Math.sin(k * Math.PI * 7) * 0.16 * Math.sin(k * Math.PI);
    }

    // Head pitch (additive): walk nod synced to gait, graze tear-tug,
    // alert raise, breath micro-bob. All small — the graze pitch in
    // the shader does the big motion.
    let pitch = (breath - 0.5) * 0.022;
    if (moving && inp.gaitPhase !== undefined)
      // Drive66: dog bound fore td ph~4.2-4.7 (was 1.6-2.1 under
      // the reversed u), so the 1x nod flips to stay head-down
      // over fore stance; goat/bovine 2x is shift-invariant.
      pitch += (sp === 'dog' ? -Math.sin(inp.gaitPhase)
        : Math.sin(inp.gaitPhase * 2)) *
        (fleeing ? 0.05 : 0.032);
    if (graze > 0.45 && !moving)
      pitch += Math.pow(Math.max(0, Math.sin(this.t * 1.45)), 3) *
        0.07 * graze; // tear tug
    pitch -= this.alertEnv * 0.2 * (0.35 + graze * 0.65); // head up
    if (fleeing) pitch -= sp === 'dog' ? 0.06 : 0.1;
    // Dog curiosity tilt when watching a near player, standing.
    const rollWant = sp === 'dog' && playerNear && !moving && !fleeing
      ? 0.3 * Math.sign(inp.playerBearing! || 1) *
        clamp(1 - Math.abs(inp.playerBearing!) / 1.2, 0, 1)
      : 0;
    this.pose.headRoll += (rollWant - this.pose.headRoll) *
      Math.min(1, dt * 3.5);

    // ---- ears: base pose by state + independent flicks + flop lag.
    let earWant = 0.05;
    if (graze > 0.5 || inp.state === 'eat') earWant = 0.24; // relaxed out
    if (playerNear && inp.state === 'look') earWant = -0.3; // orient
    if (fleeing) earWant = 0.58; // pinned back
    earWant -= this.alertEnv * 0.75; // prick overrides everything
    this.earBase += (earWant - this.earBase) *
      Math.min(1, dt * (this.alertEnv > 0.3 ? 14 : 4));
    // Floppy-ear lag (dog/goat): ears trail head yaw velocity.
    const flopWant = (sp === 'dog' || sp === 'goat')
      ? clamp(-this.headYawVel * 0.1, -0.3, 0.3) : 0;
    this.earFlop += (flopWant - this.earFlop) * Math.min(1, dt * 7);
    const ear = [0, 0];
    for (let i = 0; i < 2; i++) {
      if (this.flickT[i] < 0 && !fleeing && this.alertEnv < 0.4) {
        this.flickNext[i] -= dt;
        if (this.flickNext[i] <= 0) {
          this.flickT[i] = 0;
          this.flickNext[i] = this.interval(p.earFlickMean);
          this.flickAmp[i] = p.earFlickAmp * (0.65 + this.rng() * 0.55);
        }
      }
      let flick = 0;
      if (this.flickT[i] >= 0) {
        this.flickT[i] += dt;
        const k = this.flickT[i] / 0.17; // ~170 ms fly flick
        if (k >= 1) this.flickT[i] = -1;
        else flick = Math.pow(Math.sin(k * Math.PI), 1.4) * this.flickAmp[i];
      }
      ear[i] = clamp(this.earBase + flick + this.earFlop *
        (i === 0 ? 1 : -1), -0.85, 1.15);
    }

    // ---- tail: spring with inertia; species wag/swish drives it.
    let swayWant: number, liftWant = p.tailLiftBase;
    if (sp === 'dog') {
      const aroused = playerNear && !fleeing;
      const hz = fleeing ? 1.2 : aroused ? 5.4 : moving ? 3.1 : 2.2;
      const amp = fleeing ? 0.07 : aroused ? 0.58 : moving ? 0.34 : 0.3;
      swayWant = Math.sin(this.t * hz * Math.PI * 2) * amp;
      liftWant = fleeing ? -0.55 : aroused ? 0.48 : 0.28;
    } else if (sp === 'goat') {
      const hz = fleeing ? 0.8 : graze > 0.4 ? 2.6 : 1.4;
      swayWant = Math.sin(this.t * hz * Math.PI * 2) *
        (fleeing ? 0.05 : 0.24);
      liftWant = fleeing ? 0.05 : 0.38;
    } else { // buffalo/cow/horse: idle drift + fly-swish bursts
      swayWant = Math.sin(this.t * p.tailIdleHz * Math.PI * 2) *
        p.tailIdleAmp;
      if (fleeing) { swayWant *= 0.3; liftWant = sp === 'horse' ? 0.32 : 0.12; }
      else {
        this.swishNext -= dt;
        if (this.swishNext <= 0 && this.swishT < 0) {
          this.swishT = 0;
          this.swishNext = this.interval(p.swishMean);
        }
      }
      if (this.swishT >= 0) {
        this.swishT += dt;
        const dur = 1.5, k = this.swishT / dur;
        if (k >= 1) this.swishT = -1;
        else swayWant += Math.sin(k * Math.PI * 2 * 2.3) * 0.62 *
          Math.sin(k * Math.PI); // 2-3 fast sweeps, eased ends
      }
      if (this.alertEnv > 0.4) swayWant *= 0.25; // clamped still
    }
    // Inertia: tail is a spring chasing swayWant, forced opposite
    // body yaw (turn left, tail swings right, then settles).
    // Spring must be stiff vs the drive freq or wag/swish attenuate
    // to nothing (dog 5.4 Hz wag needs omega >> 34 rad/s).
    const tOmega = sp === 'dog' ? 55 : sp === 'goat' ? 26 : 13;
    // Substepped: stiff wag spring at frame dt would go unstable.
    for (let sub = 0; sub < 3; sub++) {
      const h = dt / 3;
      const tAcc = tOmega * tOmega * (swayWant - this.tailSway) -
        2 * 0.45 * tOmega * this.tailVel -
        (inp.yawRate || 0) * (sp === 'dog' ? 1.2 : 2.6);
      this.tailVel = clamp(this.tailVel + tAcc * h, -14, 14);
      this.tailSway = clamp(this.tailSway + this.tailVel * h, -0.95, 0.95);
    }
    this.tailLift += (liftWant - this.tailLift) * Math.min(1, dt * 3);

    const o = this.pose;
    o.headYaw = clamp(this.headYaw + shake, -p.headYawMax - 0.2,
      p.headYawMax + 0.2);
    o.headPitch = clamp(pitch, -0.42, 0.3);
    o.earL = ear[0]; o.earR = ear[1];
    o.tailSway = this.tailSway; o.tailLift = clamp(this.tailLift, -0.7, 0.7);
    o.breath = breath; o.breathRate = this.breathRate;
    o.alert = this.alertEnv;
    return o;
  }
}
