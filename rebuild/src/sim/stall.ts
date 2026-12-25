// B25/60 — Engine stall + bogged/stuck state + skill-escape contract.
// L4 (leads/L4-water.md) §2 datum + §W4.4 only. Pure, three-free,
// DOM-free: trace-testable exactly like sim/vehicles.ts.
//
// THE CONTRACT (v2 §7.4 tightening, L4 header): stuck must be
// escapable by skill in every water body shallower than the
// vehicle's stall depth, and unrecoverable only by depth.
// This module is where that sentence becomes state + numbers:
//   - depth < intake  => never `stuck`, never `stalled`; worst
//     state is `bogged`, and rocking/wiggling always produces
//     sinkage relief (see reliefRate) so skill always wins.
//   - depth >= intake sustained => stall (sputter first).
//   - `stuck` (needs W4.5 push/tow) only when stalled, or belly-
//     grounded in deep clay (johad, mudDepth >= .20). Belly in
//     canal silt is bogged-deep, still skill-escapable.
// No reset/teleport anywhere in this flow (L4 W4.5 acceptance).
//
// FEED (integrator, once per frame BEFORE Vehicle.step):
//   const out = stall.update(dt, feed);
//   input.throttle *= out.driveScale;   // brake/steer untouched
//   hud.prompt = out.prompt; audio.onEvents(out.events);
// feed.depthAtIntake is computed by main from W4.2/W4.3 truth:
//   waterDepthAt(intakeX, intakeZ) + sinkage - bowWaveLift(speed)
// i.e. a moving pickup's bow wave keeps its intake (.65) at canal
// depth (.65) breathing; stopping lets sinkage drown it. Splash /
// bow-wave transients are tolerated by the .6 s sustain timer.
// feed.sinkage / feed.bellyGrounded come from W4.3 (metres);
// this module returns reliefRate (m/s) for W4.3 to subtract from
// sinkage while the driver rocks/wiggles — B25 owns the skill
// detection, W4.3 owns the soil. Neither invents the other's half.

export type StallVehicleId =
  'pickup' | 'cycle' | 'tractor' | 'scooter' | 'auto' | 'truck'
  | 'sedan' | 'lorry' | 'bike' | 'bus' | 'thar' | 'ptruck' | 'rpickup'
  | 'willys' | 'ttruck';

// L4 §2 wading spec. W4.2 adds these to SPECS in vehicles.ts;
// duplicated here so B25 is testable before W4.2 lands — the
// integrator deletes this table and reads SPECS (values must
// match; trace asserts the §2 numbers so drift is loud).
// intake null = cycle: no engine to stall, pedal bog instead.
export const WADING: Record<StallVehicleId,
  { clearance: number; intake: number | null; pedalBog?: number }> = {
  cycle:   { clearance: .28, intake: null, pedalBog: .30 },
  scooter: { clearance: .12, intake: .35 },
  auto:    { clearance: .15, intake: .45 },
  pickup:  { clearance: .24, intake: .65 },
  tractor: { clearance: .40, intake: .95 },
  truck:   { clearance: .28, intake: .80 },
  sedan:   { clearance: .16, intake: .55 },
  lorry:   { clearance: .22, intake: .70 },
  bike:    { clearance: .18, intake: .45 },
  bus:     { clearance: .30, intake: .85 },
  ptruck:  { clearance: .34, intake: .90 },
  thar:    { clearance: .33, intake: .75 },
  rpickup: { clearance: .28, intake: .68 },
  willys:  { clearance: .32, intake: .72 },
  ttruck:  { clearance: .34, intake: .90 },
};

export type StallState =
  'running' | 'sputter' | 'stalled' | 'cranking'
  | 'bogged' | 'stuck' | 'pedal-bog';

export type StallEvent =
  'sputter' | 'stalled' | 'crank' | 'restarted'
  | 'bogged' | 'stuck' | 'recovered' | 'pedal-bog';

export interface StallFeed {
  depthAtIntake: number;  // m of water at intake point (see header)
  waterDepth: number;     // m, W4.2 waterDepthAt centre — the TRUE
                          // body depth, before sinkage/bow-wave.
                          // Contract key: waterDepth < intake is
                          // always skill-escapable, even if
                          // sinkage temporarily drowns the intake
                          // and stalls the engine (rock it clear,
                          // it cranks back). Only waterDepth >=
                          // intake is unrecoverable by depth.
  sinkage: number;        // m, W4.3 mud sinkage state
  bellyGrounded: boolean; // W4.3: sinkage ate the clearance
  mudDepth: number;       // m, W4.2 mudDepthAt at centre
  speed: number;          // m/s signed (Vehicle.speed)
  throttle: number;       // -1..1 driver demand, pre-gate
  steer: number;          // -1..1
  // W4.5 push/tow actually applying force this frame. The only
  // way out of `stuck` besides depth falling (tow to bank).
  externalRecovery?: boolean;
}

export interface StallOut {
  state: StallState;
  driveScale: number;  // multiply throttle demand by this
  rpmScale: number;    // 1 normal, sputter sag, 0 stalled (audio/HUD)
  reliefRate: number;  // m/s sinkage relief for W4.3 to apply
  rockLevel: number;   // 0..1 rocking rhythm quality (HUD/VFX)
  prompt: string | null; // Hinglish verb, never a reset button
  events: StallEvent[];  // edge-triggered, this frame only
}

const clamp = (v: number, a: number, b: number) =>
  Math.max(a, Math.min(b, isFinite(v) ? v : 0));

// L4 W4.4 numbers, named so trace can pin them.
export const STALL_SUSTAIN_S = .6;   // intake submerged > this = stall
export const SPUTTER_AFTER_S = .25;  // warning sag before it dies
export const RESTART_HYST_M = .10;   // restart only below intake-.10
export const CRANK_S = .8;           // crank delay once shallow enough
export const DEEP_CLAY_M = .20;      // johad clay .25 vs canal silt .12
export const INTAKE_BAND_M = .03;    // Drive29 dead-band: true depth
// within this above intake (pickup canal .65 == intake .65) is
// skill-escapable: stall warns, rocking clears sinkage/bow excess,
// crank restarts. Only depth > intake+band is tow-only. Without the
// band, 1 mm of sinkage at canal centre flipped pickup from fine to
// permanently dead — a cliff, not physics.
const BOG_ENTER = .50;  // sinkage/clearance to enter bogged
const BOG_EXIT = .35;   // hysteresis: leave below this
const ROCK_WINDOW: [number, number] = [.35, 2.5]; // s between reversals

export class StallMachine {
  readonly id: StallVehicleId;
  private clearance: number;
  private intake: number | null;
  private pedalBogDepth: number;
  state: StallState = 'running';
  private subT = 0;       // s intake continuously submerged
  private crankT = 0;     // s cranking in shallow-enough water
  private wasBogged = false;
  private rock = 0;       // 0..1 rhythm level
  private lastThrSign = 0;
  private sinceFlip = 99; // s since last throttle sign flip
  private lastSteerSign = 0;
  private sinceSteerFlip = 99;

  constructor(id: StallVehicleId,
    spec: { clearance: number; intake: number | null; pedalBog?: number }
      = WADING[id]) {
    this.id = id;
    this.clearance = spec.clearance;
    this.intake = spec.intake;
    this.pedalBogDepth = spec.pedalBog ?? Infinity;
  }

  reset() { // vehicle switch / respawn only — never a stuck escape
    this.state = 'running'; this.subT = 0; this.crankT = 0;
    this.wasBogged = false; this.rock = 0;
    this.lastThrSign = 0; this.sinceFlip = 99;
    this.lastSteerSign = 0; this.sinceSteerFlip = 99;
  }

  update(dtRaw: number, f: StallFeed): StallOut {
    const dt = clamp(dtRaw, 0, .1);
    const events: StallEvent[] = [];
    const depth = Math.max(0, f.depthAtIntake || 0);
    const sinkFrac = clamp((f.sinkage || 0) / this.clearance, 0, 2);
    const slow = Math.abs(f.speed) < 1.2;

    // --- skill detection: rocking = throttle sign reversals at
    // crawl in a human rhythm; wiggle = steer reversals likewise.
    // Holding full throttle (wheelspin dig, W4.3) builds nothing.
    this.sinceFlip += dt; this.sinceSteerFlip += dt;
    const thrSign = f.throttle > .25 ? 1 : f.throttle < -.25 ? -1 : 0;
    if (thrSign !== 0 && this.lastThrSign !== 0
        && thrSign !== this.lastThrSign && slow) {
      if (this.sinceFlip >= ROCK_WINDOW[0]
          && this.sinceFlip <= ROCK_WINDOW[1])
        this.rock = clamp(this.rock + .34, 0, 1);
      this.sinceFlip = 0;
    } else if (thrSign !== 0 && this.lastThrSign === 0) {
      this.sinceFlip = Math.min(this.sinceFlip, ROCK_WINDOW[1]);
    }
    if (thrSign !== 0) this.lastThrSign = thrSign;
    const steerSign = f.steer > .5 ? 1 : f.steer < -.5 ? -1 : 0;
    if (steerSign !== 0 && this.lastSteerSign !== 0
        && steerSign !== this.lastSteerSign && slow
        && this.sinceSteerFlip >= .3 && this.sinceSteerFlip <= 2)
      this.rock = clamp(this.rock + .12, 0, 1); // wiggle helps, less
    if (steerSign !== 0) {
      if (steerSign !== this.lastSteerSign) this.sinceSteerFlip = 0;
      this.lastSteerSign = steerSign;
    }
    // Rhythm decays if the driver stops working it (~2.5 s tau).
    this.rock *= Math.exp(-dt / 2.5);
    // Relief only bites when actually bogged in mud; on dry road
    // rocking is just driving. Full rhythm frees ~4 cm/s of
    // sinkage — a canal-bogged scooter (sink ~6 cm) rocks out in
    // seconds, johad clay belly (sink >= clearance) cannot be
    // relieved past the stuck gate below.
    // Deep-clay belly and drowned intake do not yield to rocking:
    // relief is exactly zero there, so `stuck` cannot be skilled
    // away — only W4.5 push/tow (externalRecovery) or depth
    // falling releases it. Everywhere shallower, relief > 0
    // whenever the driver rocks: that asymmetry is the contract.
    const escapableDepth = this.intake !== null
      && (f.waterDepth ?? depth) <= this.intake + INTAKE_BAND_M;
    const unrecoverable = (f.bellyGrounded
        && (f.mudDepth || 0) >= DEEP_CLAY_M && !f.externalRecovery)
      || (this.intake !== null && !escapableDepth
        && (this.state === 'stalled' || this.state === 'cranking'));
    // While stalled-by-sinkage in escapable water, relief runs
    // all the way to zero sinkage (not just bog-exit): the
    // intake must fully clear before the crank below can fire.
    const stalledEscapable = escapableDepth
      && (this.state === 'stalled' || this.state === 'cranking');
    const reliefRate = !unrecoverable
        && (sinkFrac > BOG_EXIT || stalledEscapable)
        && (f.mudDepth || 0) > .01
      ? this.rock * .04 : 0;

    const prev = this.state;
    let driveScale = 1, rpmScale = 1, prompt: string | null = null;

    if (this.intake === null) {
      // Cycle: no stall ever. Pedal bog + feet down past .30 m.
      if (depth > this.pedalBogDepth) {
        this.state = 'pedal-bog';
        driveScale = .35;
        prompt = 'Pair neeche karo — pedal phas raha hai, dhakka do';
        if (prev !== 'pedal-bog') events.push('pedal-bog');
      } else if ((sinkFrac >= BOG_ENTER
          || (prev === 'bogged' && sinkFrac >= BOG_EXIT)) && slow) {
        // Drive52 w08: entry was silent (no event, unlike engine
        // bogged + cycle pedal-bog/recovered) and had no BOG_EXIT
        // hysteresis, so the state/prompt flapped at sinkFrac .50.
        this.state = 'bogged';
        prompt = 'Aage-peeche karo — rocking se niklegi';
        if (prev !== 'bogged') events.push('bogged');
      } else {
        this.state = 'running';
        if (prev === 'pedal-bog' || prev === 'bogged')
          events.push('recovered');
      }
      return this.out(events, driveScale, rpmScale, reliefRate, prompt);
    }

    // --- stall / restart (engine vehicles) ---
    const submerged = depth > this.intake;
    if (this.state !== 'stalled' && this.state !== 'cranking') {
      // Sustain timer: splash/bow-wave transients (<.6 s) never
      // stall; timer also bleeds off fast when shallow so repeated
      // splashes don't accumulate into a fake stall.
      this.subT = submerged
        ? this.subT + dt
        : Math.max(0, this.subT - dt * 3);
      if (this.subT > STALL_SUSTAIN_S) {
        this.state = 'stalled'; this.crankT = 0;
        events.push('stalled');
      }
    }
    if (this.state === 'stalled' || this.state === 'cranking') {
      driveScale = 0; rpmScale = 0;
      // L4 hysteresis intake-.10 — but if the true water itself
      // sits inside that band (shallower than intake, deeper
      // than intake-.10), intake-.10 is unreachable by rocking
      // and the contract dies. Then restart once the sinkage
      // excess over true depth is cleared (+.02), capped at
      // intake-.02 so the intake is genuinely out of the water.
      const restartDepth = Math.min(this.intake - .001,
        Math.max(this.intake - RESTART_HYST_M,
          (f.waterDepth ?? depth) + .001));
      // V6 dead-band fix: true water in (intake-.02, intake) must
      // still restart once sinkage excess clears (contract:
      // waterDepth < intake is always skill-escapable).
      const shallowEnough = depth < restartDepth
        || ((f.waterDepth ?? depth) <= this.intake + INTAKE_BAND_M
          && depth <= (f.waterDepth ?? depth) + .001);
      if (!shallowEnough) {
        // Drive52 w08: re-drowning mid-crank was silent (only the
        // first stall spoke); the starter churn just stopped.
        if (prev === 'cranking') events.push('stalled');
        this.state = 'stalled'; this.crankT = 0;
        // Drowned by sinkage in escapable water: teach rocking.
        // Drowned by true depth: teach push/tow (W4.5).
        prompt = (f.waterDepth ?? depth) <= this.intake + INTAKE_BAND_M
          ? 'Engine band, par paani kam hai — aage-peeche karo, '
            + 'steering ghuma ke naak tedhi karo, intake upar aate hi start hogi'
          : 'Engine band — paani intake se upar hai, race se '
            + 'nahi niklegi. Utar ke dhakka do, ya tractor rassi '
            + 'se bahar le jao'; // Drive51 w05: was "kinare tak" — straight-bank implication pushCreep proves false in the canal; direction lesson is canalTeach's persistent line
      } else {
        if (this.state === 'stalled') events.push('crank');
        this.state = 'cranking';
        this.crankT += dt;
        rpmScale = .25; // starter churn, audio/HUD only
        prompt = 'Start ho rahi hai…';
        if (this.crankT >= CRANK_S) {
          this.state = 'running'; this.subT = 0; this.crankT = 0;
          driveScale = 1; rpmScale = 1; prompt = null;
          events.push('restarted');
        }
      }
      // Stalled = stuck class: skill alone cannot restart a
      // drowned intake; depth must fall (push/tow, W4.5). But the
      // state stays 'stalled' so HUD/audio tell the truth; the
      // stuck *gate* is exposed via isStuck() below.
      return this.out(events, driveScale, rpmScale, reliefRate, prompt);
    }

    // --- running / sputter / bogged / stuck ---
    const deepClayBelly = f.bellyGrounded
      && (f.mudDepth || 0) >= DEEP_CLAY_M && !f.externalRecovery;
    if (deepClayBelly && slow) {
      this.state = 'stuck';
      prompt = 'Pet phas gaya hai — tractor ki rassi lagegi';
      if (prev !== 'stuck') events.push('stuck');
    } else if (this.subT > SPUTTER_AFTER_S) {
      this.state = 'sputter';
      // Sag deepens as the sustain timer fills: .25 s -> 1.0,
      // .6 s -> ~.45, then it dies. Driver feels the warning and
      // can still reverse out — that window IS the skill.
      const k = (this.subT - SPUTTER_AFTER_S)
        / (STALL_SUSTAIN_S - SPUTTER_AFTER_S);
      driveScale = 1 - .55 * clamp(k, 0, 1);
      rpmScale = 1 - .5 * clamp(k, 0, 1);
      prompt = 'Engine ghut raha hai — peeche niklo, rukna mat!';
      if (prev !== 'sputter') events.push('sputter');
    } else if ((sinkFrac >= BOG_ENTER && slow)
        || (this.wasBogged && sinkFrac >= BOG_EXIT && slow)) {
      this.state = 'bogged';
      // Drive37 X01: rocking alone does not extract from the
      // canal (V01: 63-140 s / stuck); steering the nose diagonal
      // (3-point turn) is the skill. ui/canalTeach stages the keys
      // in the prompt stack; this toast must not contradict it.
      prompt = 'Aage-peeche rocking karo, steering bhi ghumao — '
        + 'naak tedhi karke niklo, seedha full race se aur phasegi';
      if (prev !== 'bogged') events.push('bogged');
    } else {
      this.state = 'running';
      if (prev === 'bogged' || prev === 'stuck' || prev === 'sputter')
        events.push('recovered');
    }
    this.wasBogged = this.state === 'bogged' || this.state === 'stuck';
    return this.out(events, driveScale, rpmScale, reliefRate, prompt);
  }

  /** Needs W4.5 recovery (push/tow): stalled, or belly in deep
   *  clay. Everything else is skill-escapable — the contract. */
  isStuck(): boolean {
    return this.state === 'stalled' || this.state === 'stuck';
  }

  private out(events: StallEvent[], driveScale: number,
    rpmScale: number, reliefRate: number,
    prompt: string | null): StallOut {
    return { state: this.state, driveScale, rpmScale, reliefRate,
      rockLevel: this.rock, prompt, events };
  }
}
