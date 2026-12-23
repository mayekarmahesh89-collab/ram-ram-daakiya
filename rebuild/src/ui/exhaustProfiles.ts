// Drive61 wD: per-vehicle identifiable exhaust/engine profiles.
//
// One pure table + voice-plan law (no WebAudio) consumed by BOTH the
// player voice (audio.ts) and passing traffic (trafficAudio.ts), so
// a gaadi's identity cannot drift between "mine" and "theirs" (the
// hand-duplicated anchors Drive24/32 already flagged twice).
//
// Why identity needs more than pitch: idle fundamentals cluster at
// 16-30 Hz, below laptop-speaker rolloff. Identity therefore rides
// on the combination of firing rate, putter (per-firing AM) depth,
// lope (firing-interval unevenness, half-rate AM), harmonic recipe,
// lowpass ceiling, exhaust band centre/Q, intake share, turbo
// whistle and overrun style. exhaustProfiles.test.ts proves every
// pair of kinds is parameter-distinct at idle / cruise / overrun.
//
// Fleet reality: the sim has 6 VehicleIds. Sedan and bike do not
// exist in sim or traffic yet; they are audio-only ExhaustKinds so
// the table is complete and ready to wire, without touching sim
// types. Idle/redline for real kinds come from SPECS (Drive24 rule);
// sedan/bike carry their own anchors until a sim spec exists.
//
// Peak budget (Drive57 invariant): harmonic partials are normalised
// to sum 1, putter+lope AM peaks at 1 (base 1-depth-lope), intake is
// carved out of the exhaust-noise budget, and turbo is a small sine
// counted in plan.peakBound. Nothing stacks on top unaccounted.
import { SPECS, type VehicleId } from '../sim/vehicles.ts';

export type ExhaustKind = VehicleId | 'sedan' | 'bike';
export type OverrunStyle =
  'crackle' | 'burble' | 'diesel-close' | 'thump-down' | 'none';

export interface ExhaustProfile {
  cylinders: number; // 0 = no engine (cycle)
  stroke: 2 | 4 | 0;
  /** Fundamental = rpm/60 * firing (cylinders/2 for 4-stroke,
   *  cylinders for 2-stroke). Tractor is a 3-cyl diesel: 1.5, not
   *  the 2 the old hand table used — that alone separates its thump
   *  rate from the 4-cyl pickup at any rpm. */
  firing: number;
  wave: OscillatorType;
  /** 2nd/3rd partial ratios vs fundamental (Drive24 recipe, kept
   *  for the 6 real kinds so engineRenderMix anchors hold). */
  harm: [number, number];
  subWave: OscillatorType;
  subRatio: number;
  subGain: number;
  idleRpm: number; redline: number;
  filterIdle: number; filterMax: number; // engine lowpass Hz
  engineGain: number; // planned peak, before master
  noiseGain: number; // exhaust+intake noise budget at full load
  /** Per-firing AM depth at idle (rendered in full now; the old
   *  render halved it, which flattened the single-cylinder chug
   *  that separates auto/scooter/tractor). Eases with rpm in plan. */
  putter: number;
  /** Firing-interval unevenness 0..1: half-firing-rate AM depth as
   *  a fraction of putter depth. The uneven thump of a 3-cyl diesel
   *  / big single; near zero on a refined sedan. */
  lope: number;
  spoolS: number; // rpm smoothing tau, seconds
  exhaustHz: number; // exhaust band centre at mid rpm/load
  exhaustQ: number;
  intakeShare: number; // share of noise budget that is intake bark at full load
  intakeHz: number;
  turboGain: number; // whistle peak at full load+rpm (diesels only)
  overrun: OverrunStyle;
  popRate: number; // overrun pops/sec at overrun=1 (0 = diesel/none)
  popGain: number; popHz: number;
  /** Filter move on lift-off: petrol opens, diesel closes down. */
  overrunFilterHz: number;
  overrunNoise: number; // extra exhaust noise at overrun=1
}

const spec = (k: VehicleId) => SPECS[k];

export const EXHAUST_PROFILES: Record<ExhaustKind, ExhaustProfile> = {
  // Petrol 4-cyl pickup: mid growl, intake bark under load, light
  // crackle on lift-off, gear steps audible through rpm.
  pickup: {
    cylinders: 4, stroke: 4, firing: 2, wave: 'sawtooth',
    harm: [0.45, 0.22], subWave: 'square', subRatio: 0.5, subGain: 0.35,
    idleRpm: spec('pickup').idleRpm, redline: spec('pickup').redline,
    filterIdle: 500, filterMax: 2600, engineGain: 0.5, noiseGain: 0.1,
    putter: 0.1, lope: 0.1, spoolS: 0.03,
    exhaustHz: 650, exhaustQ: 1.1, intakeShare: 0.45, intakeHz: 950,
    turboGain: 0, overrun: 'crackle', popRate: 9, popGain: 0.09,
    popHz: 900, overrunFilterHz: 450, overrunNoise: 0.04,
  },
  // No engine: chain only (see chain fields of the plan).
  cycle: {
    cylinders: 0, stroke: 0, firing: 0, wave: 'sine',
    harm: [0, 0], subWave: 'sine', subRatio: 1, subGain: 0,
    idleRpm: 0, redline: 1,
    filterIdle: 400, filterMax: 400, engineGain: 0, noiseGain: 0,
    putter: 0, lope: 0, spoolS: 0.1,
    exhaustHz: 3000, exhaustQ: 2.5, intakeShare: 0, intakeHz: 0,
    turboGain: 0, overrun: 'none', popRate: 0, popGain: 0,
    popHz: 0, overrunFilterHz: 0, overrunNoise: 0,
  },
  // 3-cyl diesel tractor: deepest putter + strongest lope, muffled
  // filter that barely opens, low exhaust band, faint turbo under
  // load, lift-off just closes down (no petrol crackle, Drive32).
  tractor: {
    cylinders: 3, stroke: 4, firing: 1.5, wave: 'sawtooth',
    harm: [0.7, 0.45], subWave: 'sine', subRatio: 0.5, subGain: 0.35,
    idleRpm: spec('tractor').idleRpm, redline: spec('tractor').redline,
    filterIdle: 260, filterMax: 750, engineGain: 0.65, noiseGain: 0.11,
    putter: 0.75, lope: 0.55, spoolS: 0.11,
    exhaustHz: 320, exhaustQ: 0.8, intakeShare: 0.05, intakeHz: 500,
    turboGain: 0.022, overrun: 'diesel-close', popRate: 0, popGain: 0,
    popHz: 0, overrunFilterHz: -120, overrunNoise: 0,
  },
  // Single 2-stroke scooter: square buzz, bright filter, ring-ding
  // 3rd harmonic, CVT hang (rpm law in sim), hard burble/pop
  // overrun — the loudest lift-off signature in the fleet.
  scooter: {
    cylinders: 1, stroke: 2, firing: 1, wave: 'square',
    harm: [0.25, 0.4], subWave: 'sawtooth', subRatio: 2, subGain: 0.18,
    idleRpm: spec('scooter').idleRpm, redline: spec('scooter').redline,
    filterIdle: 700, filterMax: 3400, engineGain: 0.34, noiseGain: 0.08,
    putter: 0.34, lope: 0.12, spoolS: 0.04,
    exhaustHz: 1150, exhaustQ: 1.6, intakeShare: 0.2, intakeHz: 1400,
    turboGain: 0, overrun: 'burble', popRate: 26, popGain: 0.16,
    popHz: 1100, overrunFilterHz: 700, overrunNoise: 0.09,
  },
  // Single-cylinder auto-rickshaw: nasal mid band (high Q), strong
  // chug at a lower firing rate than the scooter at the same rpm,
  // saw vs square, putt-putt idle, moderate burble.
  auto: {
    cylinders: 1, stroke: 4, firing: 0.5, wave: 'sawtooth',
    harm: [0.55, 0.35], subWave: 'square', subRatio: 0.5, subGain: 0.3,
    idleRpm: spec('auto').idleRpm, redline: spec('auto').redline,
    filterIdle: 450, filterMax: 1800, engineGain: 0.46, noiseGain: 0.09,
    putter: 0.58, lope: 0.3, spoolS: 0.07,
    exhaustHz: 780, exhaustQ: 2.2, intakeShare: 0.15, intakeHz: 850,
    turboGain: 0, overrun: 'burble', popRate: 11, popGain: 0.12,
    popHz: 750, overrunFilterHz: 350, overrunNoise: 0.05,
  },
  // 6-cyl diesel truck: smoother than tractor (more firings, less
  // putter/lope), deep sub, audible turbo whistle rising with
  // load x rpm, airy exhaust band, spool-down lift-off.
  truck: {
    cylinders: 6, stroke: 4, firing: 3, wave: 'sawtooth',
    harm: [0.65, 0.4], subWave: 'sine', subRatio: 0.5, subGain: 0.35,
    idleRpm: spec('truck').idleRpm, redline: spec('truck').redline,
    filterIdle: 240, filterMax: 950, engineGain: 0.6, noiseGain: 0.12,
    putter: 0.25, lope: 0.08, spoolS: 0.1,
    exhaustHz: 420, exhaustQ: 0.7, intakeShare: 0.05, intakeHz: 550,
    turboGain: 0.05, overrun: 'diesel-close', popRate: 0, popGain: 0,
    popHz: 0, overrunFilterHz: -100, overrunNoise: 0,
  },
  lorry: {
    cylinders: 4, stroke: 4, firing: 2, wave: 'sawtooth',
    harm: [0.68, 0.42], subWave: 'sine', subRatio: 0.5, subGain: 0.35,
    idleRpm: spec('lorry').idleRpm, redline: spec('lorry').redline,
    filterIdle: 200, filterMax: 650, engineGain: 0.52, noiseGain: 0.14,
    putter: 0.58, lope: 0.3, spoolS: 0.14,
    exhaustHz: 290, exhaustQ: 1.6, intakeShare: 0.02, intakeHz: 420,
    turboGain: 0, overrun: 'diesel-close', popRate: 0, popGain: 0,
    popHz: 0, overrunFilterHz: -80, overrunNoise: 0,
  },
  // Audio-only sedan: quietest, smoothest, soft wave, muffled band,
  // near-silent overrun — identifiable by refinement.
  sedan: {
    cylinders: 4, stroke: 4, firing: 2, wave: 'triangle',
    harm: [0.28, 0.1], subWave: 'sine', subRatio: 0.5, subGain: 0.22,
    idleRpm: spec('sedan').idleRpm, redline: spec('sedan').redline, // Drive68 lane13: was stale 750/6000 vs SPECS 750/5800
    filterIdle: 420, filterMax: 2100, engineGain: 0.32, noiseGain: 0.05,
    putter: 0.03, lope: 0.05, spoolS: 0.05,
    exhaustHz: 480, exhaustQ: 0.9, intakeShare: 0.25, intakeHz: 800,
    turboGain: 0, overrun: 'crackle', popRate: 1.5, popGain: 0.03,
    popHz: 700, overrunFilterHz: 150, overrunNoise: 0.008,
  },
  // Audio-only bike: big single 4-stroke thump, deep putter + lope,
  // strong low harmonic, thumps down on lift-off.
  bike: {
    cylinders: 1, stroke: 4, firing: 0.5, wave: 'sawtooth',
    harm: [0.6, 0.3], subWave: 'sine', subRatio: 0.5, subGain: 0.4,
    idleRpm: spec('bike').idleRpm, redline: spec('bike').redline, // Drive68 lane13: was stale 1100/8000 vs SPECS 1300/9000
    filterIdle: 380, filterMax: 2400, engineGain: 0.44, noiseGain: 0.09,
    putter: 0.68, lope: 0.5, spoolS: 0.035,
    exhaustHz: 380, exhaustQ: 1.3, intakeShare: 0.3, intakeHz: 900,
    turboGain: 0, overrun: 'thump-down', popRate: 5, popGain: 0.13,
    popHz: 320, overrunFilterHz: 180, overrunNoise: 0.03,
  },
};

export const EXHAUST_KINDS = Object.keys(EXHAUST_PROFILES) as ExhaustKind[];

const clamp = (x: number, lo: number, hi: number): number =>
  isFinite(x) ? Math.max(lo, Math.min(hi, x)) : lo;
const clamp01 = (x: number): number => clamp(x, 0, 1);

export interface ExhaustPlanInput {
  rpmFrac: number; // 0 idle .. 1 redline (sim gearbox / traffic law)
  load: number; // signed-load law output 0..1 (audio.engineLoad)
  overrun?: number; // lift-off character 0..1, decays in caller
  gear?: number; // 1-based; higher gear = slightly closed note
  /** Drive68 lane13: longitudinal accel in travel direction, m/s^2
   *  (readout.accel sign-flipped in reverse; traffic road-speed
   *  derivative). Absent = neutral (legacy anchors unchanged). */
  accel?: number;
  speedKmh?: number; // cycle chain / freewheel only
  pedalling?: boolean; // cycle: driving the chain vs coasting
  braking?: boolean; // cycle: brake is not freewheel (Drive36 w10)
}

export interface ExhaustVoicePlan {
  rpm: number;
  fundamental: number; // Hz (0 for cycle)
  /** Normalised partial gains, sum 1 (fund/sub/h2/h3). */
  partials: { fund: number; sub: number; harm: [number, number] };
  /** Weighted partial-frequency ratio; timbre centroid signature. */
  harmonicCentroid: number;
  engineLevel: number; // planned stack peak before master
  filterHz: number;
  putterHz: number; putterDepth: number;
  lopeHz: number; lopeDepth: number;
  exhaustGain: number; exhaustHz: number; exhaustQ: number;
  intakeGain: number; intakeHz: number;
  turboGain: number; turboHz: number;
  popRate: number; popGain: number; popHz: number; // per second at this overrun
  overrunStyle: OverrunStyle;
  /** Cycle chain (0 for engines): click/ratchet rate, AM depth,
   *  band centre, level. Silent at standstill. */
  chainRateHz: number; chainDepth: number;
  chainHz: number; chainGain: number;
  /** Worst-case simultaneous peak: engine stack + noise budget
   *  actually rendered + turbo. Bounded per profile (test). */
  peakBound: number;
}

/** Pure voice plan: idle / full-load / overrun are distinct regimes
 *  per kind, not one formula with a gain knob. All inputs clamped,
 *  NaN-safe, never NaN out. */
export function exhaustVoicePlan(
  kind: ExhaustKind, input: ExhaustPlanInput,
): ExhaustVoicePlan {
  const p = EXHAUST_PROFILES[kind];
  const rpmFrac = clamp01(input.rpmFrac);
  const load = clamp01(input.load);
  const overrun = clamp01(input.overrun ?? 0);
  const gear = clamp(Math.round(input.gear ?? 1), 1, 8);
  const speed = Math.abs(isFinite(input.speedKmh ?? 0)
    ? (input.speedKmh ?? 0) : 0);
  const rpm = p.idleRpm + (p.redline - p.idleRpm) * rpmFrac;
  const fundamental = p.firing > 0
    ? Math.max(12, (rpm / 60) * p.firing) : 0;
  const stack = 1 + p.subGain + p.harm[0] + p.harm[1];
  const partials = {
    fund: 1 / stack, sub: p.subGain / stack,
    harm: [p.harm[0] / stack, p.harm[1] / stack] as [number, number],
  };
  const harmonicCentroid = partials.fund + partials.sub * p.subRatio
    + partials.harm[0] * 2 + partials.harm[1] * 3;
  // Higher gear at the same rpm is a lazier, more closed note.
  const gearFactor = 1 - 0.035 * (gear - 1);
  // Drive68 lane13 pull: level was load-saturated (full throttle =
  // max engineLevel in every gear at any accel: pickup accel falls
  // 3.7 -> 1.2 m/s^2 1st->4th, truck capped at 62 accel 0, yet the
  // note never settled). Pull = accel vs this gear's full-throttle
  // gearAccel; hard pull keeps the planned peak (factor <= 1, so
  // the Drive57 limiter bound cannot grow), settled/capped/coast
  // closes ~12%. Lug guard: full load, low rpm, no accel is an
  // engine working hardest (hill/mud), not settling — keep bark.
  // Absent accel = neutral 1 (traffic/legacy callers unchanged
  // until they pass it; player + traffic now do).
  const gearAccelRef = SPECS[kind as VehicleId]?.gearAccel[
    Math.min(gear, SPECS[kind as VehicleId].gearAccel.length) - 1] ?? 1;
  const hasAccel = isFinite(input.accel ?? NaN);
  const accel = hasAccel ? (input.accel as number) : 0;
  const pull01 = hasAccel
    ? clamp01(accel / Math.max(0.2, 0.9 * gearAccelRef)) : 1;
  const lug01 = hasAccel
    ? clamp01((load - 0.7) / 0.3) * clamp01((0.6 - rpmFrac) / 0.3)
      * clamp01((0.6 - accel) / 0.8) : 0;
  const pullFactor = 0.88 + 0.12 * Math.max(pull01, lug01 * 0.95);
  const filterHz = Math.max(120,
    (p.filterIdle + (p.filterMax - p.filterIdle)
      * clamp01(rpmFrac * 0.7 + load * 0.45)
      + overrun * p.overrunFilterHz) * gearFactor
      * (0.92 + 0.08 * Math.max(pull01, lug01 * 0.95)));
  const engineLevel = p.engineGain
    * (0.45 + 0.55 * Math.max(load, rpmFrac * 0.6))
    * pullFactor * Math.max(0.9, 1 - 0.02 * (gear - 1));
  // Putter is an idle/low-rpm character: full depth at idle, easing
  // as firings blur together; load sharpens each pulse slightly.
  const putterDepth = p.putter * (1 - 0.45 * rpmFrac)
    * (0.85 + 0.3 * load) * (1 - 0.25 * overrun);
  const lopeDepth = putterDepth * p.lope * 0.5;
  const putterHz = p.firing > 0
    ? Math.max(4, (rpm / 60) * p.firing) : 0;
  // Noise budget: exhaust + intake share it (intake bark grows with
  // load, carved out of the same budget — peak does not grow).
  const noiseTotal = p.noiseGain * (0.3 + load) * (0.4 + rpmFrac)
    + overrun * p.overrunNoise;
  const intakeGain = noiseTotal * p.intakeShare * load;
  const exhaustGain = Math.max(0, noiseTotal - intakeGain)
    * gearFactor * pullFactor; // lane13 pull settles exhaust too
  const exhaustHz = p.exhaustHz
    * (0.75 + 0.5 * rpmFrac + 0.35 * load - 0.15 * overrun);
  const turboGain = p.turboGain * Math.pow(load, 1.5)
    * (0.3 + 0.7 * rpmFrac) * (1 - overrun);
  const turboHz = 2400 + 5200 * rpmFrac * (0.4 + 0.6 * load);
  // Cycle chain: pedal-cadence clicks under drive, faster freewheel
  // ratchet coasting, muted tick braking, silent at standstill.
  const isCycle = kind === 'cycle';
  const chainRateHz = !isCycle || speed <= 0.2 ? 0
    : input.pedalling ? clamp(2 + speed * 0.35, 2, 14)
    : input.braking ? 4 + speed * 0.3
    : clamp(4 + speed * 0.9, 4, 32);
  const chainDepth = !isCycle || speed <= 0.2 ? 0
    : input.pedalling ? 0.18 + 0.2 * load
    : input.braking ? 0.15 : 0.55;
  const chainGain = isCycle
    ? clamp01(speed / 32) * (0.05 + 0.1 * load) : 0;
  return {
    rpm, fundamental, partials, harmonicCentroid, engineLevel,
    filterHz, putterHz, putterDepth,
    lopeHz: putterHz / 2, lopeDepth,
    exhaustGain, exhaustHz, exhaustQ: p.exhaustQ,
    intakeGain, intakeHz: p.intakeHz * (0.8 + 0.6 * load),
    turboGain, turboHz,
    popRate: overrun > 0.3 ? p.popRate * overrun : 0,
    popGain: p.popGain * overrun, popHz: p.popHz,
    overrunStyle: p.overrun,
    chainRateHz, chainDepth,
    chainHz: clamp(2400 + speed * 45, 2400, 3800), chainGain,
    peakBound: engineLevel + noiseTotal + turboGain,
  };
}
