import { TrafficEngineVoices, type TrafficSource } from './trafficAudio.ts'; // Drive32 w28
import { EXHAUST_PROFILES, exhaustVoicePlan } from './exhaustProfiles.ts'; // Drive61 wD
import { TyreScratchVoice, type TyreScratchParams } from './tyreScratch.ts'; // Drive61 wC
// Procedural WebAudio engine/vehicle sound. No assets, no AudioContext
// until resume() is called from a user gesture (autoplay policy + Ratin
// should never get blasted on page load). Master gain is deliberately
// modest (0.18) behind a compressor acting as a soft limiter.
//
// Model: RPM is derived from road speed (with gear steps where the vehicle
// has gears, so pitch drops on upshift like a real vehicle) plus throttle
// load (rev blip at standstill, harder bark under load). RPM is smoothed
// with a per-vehicle time constant — tractor/truck spool lazily, scooter
// snaps. Cycle has NO engine: chain noise + wind only.
import { SPECS, type VehicleId } from '../sim/vehicles.ts';
import {
  DEFAULT_AUDIO_SETTINGS, mergeAudioSettings, type AudioSettings,
} from './audioSettings.ts'; // Drive28 B58 (L9 B4)
import {
  HANDPUMPS, VillageSoundscape, spatialize, type Listener,
} from './soundscape.ts'; // Drive28 B58 placed village ambience
import { ANIMAL_VOICES, animalRenderMix } from './animalVoices.ts'; // Drive30 w03; Drive54 w07 mix
import { footstepSpec, varyStep, animalStepSpec, distanceLowpassHz,
  voicePitchMul, AUDIBLE_FLOOR, newStepBudget, stepBudgetTry,
  type StepBudget } from './stepAudio.ts'; // Drive37 X09; Drive43 voicePitchMul wired; Drive49 w09 budget

// Drive61 wD: engine/exhaust identity lives in exhaustProfiles.ts
// (shared with trafficAudio so player/NPC voices cannot drift);
// only the horn stays local to the player voice.
interface Profile {
  firing: number; wave: OscillatorType; harm: [number, number];
  subWave: OscillatorType; subRatio: number; subGain: number;
  filterIdle: number; filterMax: number;
  engineGain: number; noiseGain: number;
  putter: number; spoolS: number;
  hornHz: [number, number]; // dual-tone horn (second may equal first)
}
const HORN_HZ: Record<VehicleId, [number, number]> = {
  pickup: [440, 554], cycle: [2093, 2093], tractor: [330, 415],
  scooter: [660, 660], auto: [554, 554], truck: [370, 440],
  sedan: [440, 554], lorry: [370, 466], bike: [700, 700],
  bus: [330, 415], ptruck: [349, 440], thar: [466, 587], rpickup: [440, 523],
  willys: [392, 494], ttruck: [349, 440],
};
const PROFILES = Object.fromEntries(
  (Object.keys(HORN_HZ) as VehicleId[]).map(k => [k, {
    ...EXHAUST_PROFILES[k], hornHz: HORN_HZ[k],
  }])) as unknown as Record<VehicleId, Profile>;

const MASTER_GAIN = 0.18;

/** Drive57 w08 engine render mix. Profile engineGain is documented
 *  as the PEAK before master, but the old render stacked the
 *  fundamental at unity ON TOP of sub+harm gains: stack sums
 *  1.83 (scooter) .. 2.50 (tractor), so full-load engine peaked
 *  at 0.62..1.63 pre-master — 5.3..8.0 dB over plan, tractor/
 *  truck/pickup/auto all >1.0. Behind MASTER_GAIN 0.18 that is
 *  -10.7..-14.8 dBFS into a -18 dB / 8:1 compressor: the engine
 *  alone held the limiter in gain reduction continuously, so
 *  every crisp transient sharing the bus/master (screech onset,
 *  shift clunk, footstep heel, suspension thock) was squashed
 *  and pumped on the 0.25 s release. Same defect class as the
 *  Drive54 animal / Drive56 screech-tone mixes, on the loudest
 *  continuous voice. Partials are now normalised to sum 1 with
 *  their ratios preserved exactly (fund:sub:h2:h3 =
 *  1:subGain:harm[0]:harm[1]); putter AM peaks at 1 (base
 *  1-depth + depth), so the stack peak bound is engineLevel
 *  itself, max engineGain (x1.1 kickdown blip). Timbre/ratio
 *  unchanged; engine sits at its planned level and transients
 *  stop fighting the limiter — screech/footstep/clunk gain
 *  5-8 dB of relative crispness against the engine. */
export function engineRenderMix(kind: VehicleId | null):
    { fund: number; sub: number; harm: [number, number];
      stack: number; peak: number } {
  const p = kind ? PROFILES[kind] : null;
  if (!p) return { fund: 0, sub: 0, harm: [0, 0], stack: 0, peak: 0 };
  const stack = 1 + p.subGain + p.harm[0] + p.harm[1];
  return { fund: 1 / stack, sub: p.subGain / stack,
    harm: [p.harm[0] / stack, p.harm[1] / stack],
    stack, peak: p.engineGain };
}
const clamp01 = (x: number): number => Math.max(0, Math.min(1, x));
// Drive36 w10: tyre-roar weight per gaadi (chunky diesel tyres
// roar, scooter tyre whispers); pickup anchor 1 = Drive24 level.
const TYRE_GAIN: Record<VehicleId, number> = {
  pickup: 1, cycle: 0, tractor: 1.35, scooter: 0.55, auto: 0.8, truck: 1.45,
  sedan: 0.9, lorry: 1.2, bike: 0.7, bus: 1.6, ptruck: 1.55, thar: 1.25, rpickup: 1.1, willys: 1.2, ttruck: 1.6,
};

/** Drive63 lane08 speed-cue audio curves (Ratin: 80 vs 800 sound
 * the same). The old wind/tyre gains saturated at 160km/h and
 * their per-40kmh steps shrank (wind +.050 then +.020, tyre
 * +.023 then +.011 across 100/140/180). Village curve (<90kmh)
 * is bit-identical; above 90 a linear highway tail (soft-capped)
 * keeps every 40kmh step audible: wind .148/.215/.259 and tyre
 * base .109/.143/.177 at 100/140/180. Filter corners already
 * rose linearly with speed (350+14/kmh, 800+9/kmh) and stay.
 * Pure + exported so audio.test.ts gates the real curves. */
export function windLevelAt(speedKmh: number, cycle = false): number {
  const s = Math.max(0, isFinite(speedKmh) ? speedKmh : 0);
  // Drive72 lane09 (80 doesn't feel 80): wind at 80 was .096,
  // barely above 50's .045 in absolute gain. 45-95kmh shoulder
  // +.04 smoothstepped: 50:.049 80:.123 120:.233, town <=45
  // bit-identical, highway tail unchanged.
  const sh = Math.max(0, Math.min(1, (s - 45) / 50));
  return (0.16 * Math.pow(Math.min(1, s / 110), 1.6)
    + .04 * sh * sh * (3 - 2 * sh)
    + Math.min(.11, .0011 * Math.max(0, s - 90)))
    * (cycle ? 1.3 : 1);
}
/** Drive68 lane08 wind buffeting: steady-state wind was a fixed
 *  gain+filter per kmh, so 80 vs 160 differed only in loudness —
 *  a volume knob, not airflow. Real open-window/cycle wind gusts:
 *  depth grows past 50km/h (0 village, ~7% @80, 15% @120, 22%
 *  @160+, cycle x1.3 capped 28%), two incommensurate gust rates
 *  (1.7/4.3Hz) so it never pulses metronomically. Multiplier on
 *  windLevelAt; mean ~1, bounded [1-depth, 1+depth]. */
/** Drive70 lane09 open-air wind factor: only the cycle got the
 * x1.3 open-air multiplier, so a bike/scooter rider sitting IN
 * the airflow heard exactly the enclosed sedan's wind at the
 * same kmh, and the open-station tractor / open-side auto too.
 * Enclosed pickup/sedan/truck/lorry stay 1 (bit-identical);
 * cycle keeps its 1.3. Buffet depth follows the same openness. */
export function windOpenFactor(kind: VehicleId | null): number {
  switch (kind) {
    case 'cycle': return 1.3;
    case 'bike': return 1.35;
    case 'scooter': return 1.25;
    case 'tractor': return 1.15;
    case 'auto': return 1.1;
    default: return 1;
  }
}
export function windBuffet(speedKmh: number, tS: number,
    cycle = false): number {
  const s = Math.max(0, isFinite(speedKmh) ? speedKmh : 0);
  const t = isFinite(tS) ? tS : 0;
  const depth = Math.min(cycle ? .28 : .22,
    Math.max(0, (s - 50) / 110) * .22 * (cycle ? 1.3 : 1));
  if (depth <= 0) return 1;
  return 1 + depth * (.6 * Math.sin(t * 2 * Math.PI * 1.7)
    + .4 * Math.sin(t * 2 * Math.PI * 4.3 + 1.3));
}
export function tyreLevelAt(speedKmh: number): number {
  const s = Math.max(0, isFinite(speedKmh) ? speedKmh : 0);
  return 0.1 * Math.pow(Math.min(1, s / 90), 1.5)
    + Math.min(.085, .00085 * Math.max(0, s - 90));
}

/** Drive91 lane-sound 80-feel band separation. Wind (350+14/kmh)
 *  and tyre roar (800+9/kmh) band centres crossed at 90 km/h and
 *  sat 50 Hz apart at 80 (1470 vs 1520) — two noise voices stacked
 *  in one band read as one louder hiss, so the speed cue at
 *  exactly Ratin's 80 was level-only. Wind now rides low
 *  (320+11/kmh: 870@50, 1200@80, 1640@120), tyre hiss high
 *  (780+13/kmh: 1430@50, 1820@80, 2340@120), ~1.5x apart at every
 *  speed; gains (windLevelAt/tyreLevelAt pins) untouched. */
export function windFilterHz(speedKmh: number): number {
  const s = Math.max(0, isFinite(speedKmh) ? speedKmh : 0);
  return 320 + s * 11;
}
export function tyreFilterHz(speedKmh: number): number {
  const s = Math.max(0, isFinite(speedKmh) ? speedKmh : 0);
  return 780 + s * 13;
}

/** Drive69 lane09 limiter crackle: held on the rev limiter
 * (sim rpm bounce, vehicles LIMITER_HZ) a petrol gaadi pops
 * unburnt fuel through the exhaust on each cut; diesels govern
 * clean (no pops — their cue is the slow rpm thump alone) and
 * the CVT scooter/cycle have no stepped limiter. Rate only;
 * render reuses crackle() under the same stall gate as overrun
 * pops, gain small so the Drive57 peak bound is not the story
 * (transient, under the engine stack it punctuates). */
export function limiterPopRate(kind: VehicleId | null,
    rpmFrac: number, load: number): number {
  // Drive91 lane-sound: bus/ptruck are diesel-close/popRate 0 in
  // EXHAUST_PROFILES but were missing from this exclusion list, so
  // both popped unburnt fuel on the limiter like petrol gaadis.
  // Gate on the profile itself (single source of identity);
  // cycle/scooter stay excluded (no stepped limiter / CVT).
  if (!kind || kind === 'cycle' || kind === 'scooter'
      || EXHAUST_PROFILES[kind].popRate <= 0)
    return 0;
  const f = isFinite(rpmFrac) ? rpmFrac : 0;
  const l = isFinite(load) ? load : 0;
  return f > .84 && l > .6 ? 7 : 0;
}

/** Drive71 lane09: limiter pops rendered at one 750 Hz / .07 for
 *  every petrol gaadi, though EXHAUST_PROFILES already carries a
 *  per-kind pop voice (bike thump 320 Hz, sedan near-silent
 *  700 Hz/.03, auto 750/.12, pickup 900/.09). Ride that table so
 *  the limiter is identifiable like the overrun is. Bounded by
 *  the profile values themselves; non-limiter kinds = legacy. */
export function limiterPopVoice(kind: VehicleId | null):
    { hz: number; gain: number } {
  const p = kind ? EXHAUST_PROFILES[kind] : null;
  return p && p.popHz > 0
    ? { hz: p.popHz, gain: Math.max(.02, Math.min(.14, p.popGain)) }
    : { hz: 750, gain: .07 };
}

/** Drive36 w10 engine load sign. throttle<0 is BOTH service brake
 *  (forward) and reverse demand; |throttle| (Drive32 v04b) made
 *  hard forward braking bark at full load, open the filter and
 *  kill overrun. Forward brake = near-zero load, reverse/standstill
 *  reverse demand = lug. loadExtra (grade soot) only under power. */
export function engineLoad(throttle: number, signedKmh: number,
    loadExtra = 0): number {
  const thr = isFinite(throttle) ? throttle : 0;
  const kmh = isFinite(signedKmh) ? signedKmh : 0;
  const extra = clamp01(isFinite(loadExtra) ? loadExtra : 0);
  if (thr > 0) return clamp01(thr + extra);
  if (thr < 0 && kmh < -0.5) return clamp01(-thr * 0.85 + extra);
  if (thr < 0 && Math.abs(kmh) <= 0.5) return clamp01(-thr * 0.7);
  return clamp01(-thr * 0.1); // forward braking: engine-braking hint only
}

/** Drive42 w17 stall voice scale. sim/stall.ts has always emitted
 *  rpmScale "1 normal, sputter sag, 0 stalled (audio/HUD)" and
 *  .25 while cranking, but nothing consumed it: a drowned engine
 *  kept idling, and holding W while stalled gave full-load bark
 *  (engineLoad reads raw throttle) at idle pitch. rpm scales the
 *  rpmFrac (pitch sag toward idle); gain scales engine+exhaust
 *  level, floored at .3 while cranking so the starter churn is
 *  audible, exactly 0 stalled. NaN/absent = no info = running. */
export function stallVoiceScale(rpmScale = 1):
    { rpm: number; gain: number } {
  const s = clamp01(isFinite(rpmScale) ? rpmScale : 1);
  return { rpm: s, gain: s === 0 ? 0 : Math.max(0.3, s) };
}

/** Drive51 w07 stall-event one-shots. sim/stall.ts has emitted
 *  edge events since B25 with the contract `audio.onEvents(...)`,
 *  but main consumed only rpmScale (Drive42 w17): sputter/stalled/
 *  crank/restarted at least bend the continuous engine voice,
 *  while bogged/stuck/recovered/pedal-bog (rpmScale 1) were
 *  text-prompt-only — the gaadi sank into the nahar in silence.
 *  One plan per StallEvent; gains pre-master, under crash/shove.
 *  Engine events on the cycle (no engine) and any event on foot
 *  are misroutes and stay silent. Crank pulses span the sim's
 *  CRANK_S .8 s so starter churn ends when `restarted` fires. */
export interface StallEventPlan {
  gain: number; hz: number; to: number; dur: number;
  pulses: number; pulseGap: number;
  noiseHz: number; noiseGain: number;
}
export function stallEventPlan(event: string,
    kind: VehicleId | null): StallEventPlan | null {
  if (!kind) return null;
  const heavy = kind === 'tractor' || kind === 'truck';
  const light = kind === 'scooter' || kind === 'auto';
  const f = heavy ? 0.78 : light ? 1.3 : 1;      // pitch by mass
  const g = heavy ? 1.15 : light ? 0.85 : 1;     // level by mass
  const P = (gain: number, hz: number, to: number, dur: number,
      pulses: number, pulseGap: number, noiseHz: number,
      noiseGain: number): StallEventPlan => ({
    gain: gain * g, hz: hz * f, to: to * f, dur, pulses, pulseGap,
    noiseHz, noiseGain: noiseGain * g });
  switch (event) {
    case 'sputter':  // intake drowning: three coughs, pitch sagging
      return kind === 'cycle' ? null
        : P(0.13, 150, 78, 0.13, 3, 0.16, 700, 0.08);
    case 'stalled':  // final cough + die (rpmScale then holds 0)
      return kind === 'cycle' ? null
        : P(0.19, 118, 44, 0.34, 2, 0.22, 520, 0.10);
    case 'crank':    // starter churn across CRANK_S
      return kind === 'cycle' ? null
        : P(0.11, 96, 88, 0.14, 5, 0.16, 1500, 0.05);
    case 'restarted': // catch flare as rpmScale returns to 1
      return kind === 'cycle' ? null
        : P(0.15, 170, 430, 0.30, 1, 0, 900, 0.06);
    case 'bogged':   // mud suck as sinkage takes the wheels
      return P(0.16, 74, 40, 0.30, 1, 0, 380, 0.12);
    case 'stuck':    // belly-grounded thud, heaviest of the set
      return P(0.21, 58, 32, 0.42, 1, 0, 300, 0.13);
    case 'recovered': // soft release, deliberately not a jingle
      return P(0.07, 230, 350, 0.22, 1, 0, 800, 0.04);
    case 'pedal-bog': // cycle only: chain/mud squelch, no engine
      return kind === 'cycle'
        ? { gain: 0.10, hz: 0, to: 0, dur: 0.26, pulses: 2,
            pulseGap: 0.18, noiseHz: 950, noiseGain: 0.11 }
        : null;
    default: return null;
  }
}

/** Drive36 w10 ambience exposure: masking is engine presence +
 *  load + speed, not speed alone. Parked idling tractor no longer
 *  gets on-foot ambience; cycle at 32 keeps village audible. */
export function ambienceExposure(kind: VehicleId | null,
    kmh: number, load: number, indoor = 0, duck = 1): number {
  const wall = 1 - 0.65 * clamp01(isFinite(indoor) ? indoor : 0); // Drive68 lane13
  const dk = clamp01(isFinite(duck) ? duck : 1);
  // Drive67 lane14: on foot is not always stationary — riding
  // keeps onFoot=true in main (v mirrors the horse), so a gallop
  // got full on-foot ambience and (update() on-foot branch) no
  // wind at all. Walk/run speeds (<=15 km/h) keep exposure 1
  // exactly; above that it ducks like the cycle law, floored .3.
  if (!kind) {
    const k = Math.abs(isFinite(kmh) ? kmh : 0);
    return (k <= 15 ? 1 : Math.max(0.3, 1 - (k - 15) / 75)) * wall * dk;
  }
  const k = Math.abs(isFinite(kmh) ? kmh : 0);
  const l = clamp01(isFinite(load) ? load : 0);
  if (kind === 'cycle') return Math.max(0.35, 1 - k / 70) * wall * dk;
  return Math.max(0.1, Math.min(0.75,
    0.75 - 0.55 * clamp01(k / 55) - 0.2 * l)) * wall * dk;
}

/** Drive36 w10 wet splash voice plan: level = max per-tyre spray
 *  (sim water.ts, already speed/submergence scaled). Band noise
 *  brightens with road speed; silent dry. */
export function wetVoiceParams(level: number, kmh: number):
    { gain: number; hz: number } {
  const l = clamp01(isFinite(level) ? level : 0);
  const k = Math.abs(isFinite(kmh) ? kmh : 0);
  return { gain: 0.17 * Math.pow(l, 1.2), hz: 900 + Math.min(1800, k * 32) };
}

/** Drive16 skid/screech gate recalibrated .45 -> .12. The .45 gate
 *  was sized for the pre-drive12 inflated slipMag; main.ts now sends
 *  calibrated levels (normal corner/full-lock/launch ~0, S-brake
 *  ~.59, Shift brake/drift ~1, launch chirp ~.3), so .45 was a
 *  second threshold eating real events (hard-brake howl arrived at
 *  .34 audible). .12 is onset shaping only: mild slides (beta
 *  ~6deg) fade in faintly, calibrated events pass near full. */
export const SKID_GATE = 0.12;
export function skidAudibleLevel(level: number): number {
  const l = clamp01(isFinite(level) ? level : 0);
  if (l <= SKID_GATE) return 0;
  // Smoothstep rescale: quiet onset just past the gate, full at 1.
  const t = (l - SKID_GATE) / (1 - SKID_GATE);
  return t * t * (3 - 2 * t);
}

/** Drive36 w10 tyre voice plan. CONTRACT CHANGE: level is raw slip
 *  (main no longer pre-multiplies muffle — that plus SKID_GATE
 *  smoothstep made dirt 21% / grass ~0.3% of tarmac gain, not
 *  45%/18%). Surface gain applied ONCE here: tarmac 1, dirt .64,
 *  grass .47, with pitch/Q drop. Pitch/gain also ride road speed
 *  (anchors exact at 50 km/h: 1660 Hz/Q4.8/gain.48 at full slip);
 *  16 km/h howl sits lower/quieter than 110 km/h drift. */
export function skidVoiceParams(level: number, muffle = 1, kmh = 50):
    { gain: number; hz: number; q: number; toneGain: number;
      crunchGain: number } {
  const l = clamp01(isFinite(level) ? level : 0);
  const m = clamp01(isFinite(muffle) ? muffle : 1);
  const k = Math.abs(isFinite(kmh) ? kmh : 50);
  const speedHz = Math.max(0.82, Math.min(1.3, 0.75 + k * 0.005));
  const speedGain = Math.max(0.9, Math.min(1.15, 0.85 + k * 0.003));
  // Drive43: loose surfaces lose the howl, not just volume. Below
  // muffle .5 (dirt .45, grass .18) noise gain falls extra and the
  // tonal stick-slip layer (below) crossfades out entirely; the
  // energy returns as crunchGain (gravel spray band + rumble feed
  // in main), so a dirt drift crunches instead of quietly howling.
  const loose = m < 0.5 ? 0.55 + 0.9 * m : 1;
  const gain = Math.pow(l, 1.35) * 0.48 * (0.35 + 0.65 * m) * loose
    * speedGain;
  const toneMix = Math.max(0, Math.min(1, (m - 0.5) / 0.35));
  return {
    gain,
    hz: (680 + l * 980) * (0.55 + 0.45 * m) * speedHz,
    q: (1.6 + l * 3.2) * (0.45 + 0.55 * m),
    // Drive43 stick-slip tonal partials at hz / hz*2.02 under the
    // noise breath: peak 0.38x noise gain on tarmac (render mix
    // below enforces it), 0 on dirt/grass.
    toneGain: gain * 0.38 * toneMix * toneMix,
    crunchGain: Math.pow(l, 1.2) * 0.14 * (1 - m),
  };
}

/** Drive56 w02 screech tone render mix. The plan above promises
 *  a tonal peak of 0.38x the noise gain, but the old render
 *  stacked it unnormalised: partial gains 1 + 0.45 through a
 *  tone gain whose flutter LFO added a further +-30% of
 *  toneGain at full slip, so the tone actually peaked at
 *  1.45 * 1.3 = 1.885x toneGain (0.72x noise gain, 0.344
 *  pre-master at full tarmac slip, noise+tone bound 0.824
 *  into the limiter). The flutter depth also ignored the ABS
 *  judder factor, so judder ducked the base but not the
 *  flutter riding on it. This mix keeps the partial ratio
 *  (1 : 0.45) and the flutter depth ratio (0.3 x level of
 *  base, so the trough ratio is unchanged) but normalises
 *  both, making the rendered tone peak exactly
 *  toneGain x judder at every level. */
export function skidToneRenderMix(toneGain: number, level: number,
    judder = 1): { base: number; flutterDepth: number;
      partials: readonly [number, number] } {
  const tone = isFinite(toneGain) ? Math.max(0, toneGain) : 0;
  const l = clamp01(isFinite(level) ? level : 0);
  const j = clamp01(isFinite(judder) ? judder : 1);
  const depthRatio = 0.3 * l;
  const base = tone * j / (1 + depthRatio);
  return { base, flutterDepth: base * depthRatio,
    partials: [1 / 1.45, 0.45 / 1.45] };
}

/** Drive43 per-vehicle locked-wheel longitudinal slip (Drive42 w02
 *  measured rear long-slip at handbrake lock). The old hb/brake
 *  ramps were pickup-calibrated: tractor lock .41 never cleared
 *  SKID_GATE (silent), scooter barely. Normalising by the locked
 *  value makes a locked axle the same audible event on every
 *  gaadi. Cycle value is an estimate (no w02 measurement). */
export const LOCK_SLIP: Record<VehicleId, number> = {
  pickup: 0.75, cycle: 0.60, tractor: 0.41, scooter: 0.51,
  auto: 0.59, truck: 0.64, sedan: 0.72, lorry: 0.62, bike: 0.55,
  bus: 0.60, ptruck: 0.62, thar: 0.68, rpickup: 0.70, willys: 0.66, ttruck: 0.62,
};
const ramp01 = (x: number, a: number, b: number): number =>
  Math.max(0, Math.min(1, (x - a) / (b - a)));

/** Drive43 handbrake-lock screech term 0..0.70 from rear long-slip,
 *  per-vehicle normalised (see LOCK_SLIP). Locked axle = 0.70 on
 *  every gaadi (audible ~0.74); onset at 60% of locked slip. */
export function handbrakeTerm(kind: VehicleId, rearLongSlip: number): number {
  if (!isFinite(rearLongSlip)) return 0;
  return ramp01(rearLongSlip / LOCK_SLIP[kind], 0.60, 0.98) * 0.70;
}

/** Drive43 service-brake lock term from longitudinal slip, not
 *  combined utilisation (tractor/auto/truck hard stops never
 *  reached the old util>.68 gate and were silent). Pedal gate
 *  separates a real stop from launch/corner long-slip; speed gate
 *  keeps a standstill pedal press silent. Cap 0.75. */
export function brakeLockTerm(kind: VehicleId, maxLongSlip: number,
    brakePedal: number, speedMs: number): number {
  if (!isFinite(maxLongSlip) || !(brakePedal > 0.3)
      || !(Math.abs(speedMs) > 1.5)) return 0;
  return ramp01(maxLongSlip / LOCK_SLIP[kind], 0.60, 0.98) * 0.75
    * ramp01(brakePedal, 0.3, 0.6);
}

/** Drive43 brake pad/drum voice plan: light-pedal low-speed squeal
 *  (the village-speed brake sound), drums groan lower than discs,
 *  cycle rim-brake highest. Heat/warn raise gain+pitch so fade is
 *  heard before the pedal goes long. abs = |absPulse| 0..1 for
 *  judder depth. Gain capped 0.045 pre-master. */
export function brakeVoiceParams(kind: VehicleId | null, pedal: number,
    kmh: number, warn01 = 0, heat = 0, absPulse = 0):
    { gain: number; hz: number; abs: number } {
  const baseHz: Record<VehicleId, number> = { pickup: 3200, cycle: 3400,
    tractor: 1500, scooter: 3000, auto: 1600, truck: 1800,
    sedan: 3200, lorry: 1900, bike: 3000, bus: 1600, ptruck: 1700,
    thar: 2800, rpickup: 3000, willys: 2400, ttruck: 1700 };
  if (!kind || !isFinite(pedal) || pedal <= 0.12)
    return { gain: 0, hz: kind ? baseHz[kind] : 3000, abs: 0 };
  const k = Math.abs(isFinite(kmh) ? kmh : 0);
  const warn = clamp01(isFinite(warn01) ? warn01 : 0);
  const ht = clamp01(isFinite(heat) ? heat : 0);
  // Squeal window: light-mid pedal, rolling but not highway. A hard
  // stop is lock screech + ABS, not pad squeal; warn reopens it.
  const pedalWin = ramp01(pedal, 0.12, 0.25)
    * (1 - 0.75 * ramp01(pedal, 0.6, 0.9) * (1 - warn));
  const speedWin = ramp01(k, 2, 6) * (1 - ramp01(k, 28, 45));
  const gain = Math.min(0.045, 0.028 * pedalWin * speedWin
    * (0.55 + 0.45 * ht) * (1 + warn));
  return { gain, hz: baseHz[kind] * (1 + 0.18 * warn),
    abs: clamp01(Math.abs(isFinite(absPulse) ? absPulse : 0)) };
}

/** Drive47 w10b render gain for the brake squeal sine. update()
 *  used gain*(1-0.6*abs) + abs*0.012 unconditionally, but abs
 *  passes through even when the squeal window makes gain 0
 *  (highway >=45 km/h, crawl <=2 km/h): a hard ABS stop then
 *  rendered a constant 0.012 sine at baseHz (3200 Hz pickup)
 *  that the window exists to silence, and at 40 km/h/pedal 0.9
 *  it rendered 0.0102 against a plan gain of 0.00113 (9.0x).
 *  ABS judder must AM the squeal, not create it (absThump +
 *  skid judder are the hard-stop ABS cues). Scale the additive
 *  term by clamp01(gain/0.012): bit-identical to the old render
 *  wherever gain >= 0.012 (the in-window squeal, e.g. 0.0154 at
 *  pedal 0.35/15 km/h), exactly 0 when gain is 0, and the
 *  additive term never exceeds gain, so render <= 1.4*gain. */
export function brakeRenderGain(gain: number, abs: number): number {
  const g = isFinite(gain) ? Math.max(0, gain) : 0;
  const a = clamp01(Math.abs(isFinite(abs) ? abs : 0));
  return g * (1 - 0.6 * a) + a * 0.012 * clamp01(g / 0.012);
}

/** Drive34 launch-chirp plan (see body). */
export function launchChirp(longSlip: number, gear: number,
    kmh: number, throttle: number): number {
  // Drive34: keyed on LONGITUDINAL slip (wheelLongSlip = |fx|/capX),
  // not combined friction-ellipse utilisation. Util saturates in
  // ordinary gear-1/CVT cornering (probe: cycle@20 util .87,
  // scooter@25 .77, long slip .01/.15), so the old util term howled
  // through tight corners under throttle; straight pickup launch
  // long slip .74 = util .74, so the real chirp is unchanged.
  // Capped .7: a chirp, not a burnout howl. NaN-safe.
  if (!(throttle > 0) || gear !== 1 || !(kmh < 28)
      || !isFinite(longSlip)) return 0;
  return Math.max(0, Math.min(1, (longSlip - .62) / .33)) * .7;
}

/** Drive32 w18 reverse-gear whine plan. readout.kmh is unsigned
 *  (Math.abs in vehicles.ts), so reverse was inaudible-by-design:
 *  main now passes SIGNED kmh to update() (every existing use
 *  already Math.abs-es it). Geared fleet only: cycle has no
 *  gearbox, scooter CVT has no reverse whine. Gain stays well
 *  under idle engine level; pitch rides reverse speed. */
export function reverseWhine(signedKmh: number, kind: VehicleId | null):
    { gain: number; hz: number } {
  if (!kind || kind === 'cycle' || kind === 'scooter'
      || !isFinite(signedKmh) || signedKmh > -1.5)
    return { gain: 0, hz: 520 };
  const rev = clamp01((-signedKmh - 1.5) / 14);
  return { gain: 0.055 * Math.pow(rev, 0.8),
           hz: Math.min(1250, 520 + -signedKmh * 48) };
}

/** Drive32 w18 hold-to-honk cap: a stuck key / lost keyup must
 *  never drone forever. Release is scheduled at start; hornStop
 *  (main polls the KeyH key set every frame) normally beats it. */
export const HORN_HOLD_CAP_S = 2.5;

/** Drive32 w18 horn voice plan: dual-tone square softened by a
 *  detuned chorus partial per tone (the single square pair read
 *  harsh/kettle at 0.11 a side). Peak per tone 0.09+0.04 stays
 *  near the old 0.11; cycle stays a struck bell, no sustain. */
export function hornTonePlan(kind: VehicleId):
    { bell: boolean; tones: { hz: number; gain: number; detuneCents: number }[] } {
  const [a, b] = PROFILES[kind].hornHz;
  if (kind === 'cycle')
    return { bell: true, tones: [{ hz: a, gain: 0.22, detuneCents: 0 }] };
  const tones = [];
  for (const hz of [a, b]) {
    tones.push({ hz, gain: 0.09, detuneCents: 0 });
    tones.push({ hz, gain: 0.04, detuneCents: 7 });
  }
  return { bell: false, tones };
}

/** Drive46 w10 horn-back peak budget. One answering gaadi is dual
 *  square tones at vol each, so its peak is 2*vol (0.20 close).
 *  main rolls p=0.4 for every driver traffic within 30 m (max 4)
 *  with delays 0.35-1.05 s over a 0.34 s envelope, so answers can
 *  overlap: unbounded, four close answers peak 0.80 pre-master,
 *  3.1x the player's own horn peak (2*(0.09+0.04)=0.26) from
 *  supposedly distant traffic. Cap the summed peak of overlapping
 *  answers at one close answer (0.20): first answer unchanged,
 *  later overlapping answers scale into the remaining budget.
 *  overlapPeak = summed 2*vol of already-scheduled answers whose
 *  envelopes overlap this one. Returns per-tone vol; 0 = silent. */
export const HORN_BACK_PEAK_CAP = 0.20;
export function hornBackVol(distM: number, overlapPeak = 0): number {
  if (!isFinite(distM) || distM < 0) return 0;
  const vol = 0.10 * Math.min(1, 14 / Math.max(6, distM));
  const used = isFinite(overlapPeak) ? Math.max(0, overlapPeak) : 0;
  return Math.max(0, Math.min(vol, (HORN_BACK_PEAK_CAP - used) / 2));
}

/** Drive44 w11 gear-shift clunk plan. A shift was pitch-dip only:
 *  the tractor lever visibly reaches (main shiftT) and the torque
 *  cuts, but the box itself was silent. Mechanical thock + selector
 *  click, heaviest on tractor/truck, absent on cycle (no box) and
 *  scooter (CVT, shiftS 0 — shifting never fires there anyway).
 *  Kickdown (rpm rising into the shift) clicks brighter/louder
 *  than a lift-off upshift; load firms the thock. Gain pre-master,
 *  under the engine bark it punctuates. */
export function shiftClunkPlan(kind: VehicleId | null,
    kickdown: boolean, load: number):
    { gain: number; thudHz: number; clickHz: number; decay: number }
    | null {
  if (!kind || kind === 'cycle' || kind === 'scooter') return null;
  const base: Record<string, [number, number, number]> = {
    // [gain, thudHz, clickHz]
    pickup: [0.10, 150, 1900], auto: [0.11, 135, 1650],
    tractor: [0.17, 95, 1150], truck: [0.16, 88, 1050],
    sedan: [0.09, 155, 2000], lorry: [0.15, 100, 1200], bike: [0.08, 180, 2400],
    bus: [0.18, 80, 950], ptruck: [0.17, 84, 1000], thar: [0.12, 130, 1700], rpickup: [0.11, 140, 1850],
    willys: [0.14, 115, 1500], ttruck: [0.18, 82, 980],
  };
  const [g, thud, click] = base[kind];
  const l = clamp01(isFinite(load) ? load : 0);
  return {
    gain: g * (0.7 + 0.45 * l) * (kickdown ? 1.15 : 1),
    thudHz: thud, clickHz: click * (kickdown ? 1.18 : 1),
    decay: kind === 'tractor' || kind === 'truck' ? 0.16 : 0.11,
  };
}

/** Drive93 lane-sound shift direction from the PHYSICS gear,
 * not an rpm-ratio guess. The old kickdown test
 * (rpmTarget > audioRpm*1.08) rode spool lag: measured auto
 * 28 km/h kickdown ratio was 1.083 — a 0.3% margin deciding
 * blip (x1.1) vs clutch dip (x0.45), and any slower-spool
 * gaadi / shallower kick flipped it. update() already receives
 * readout.gear every frame and the gear changes on the same
 * step shifting rises (probe: every up/kick edge), so direction
 * is exact: gear down = kickdown/downshift, gear up = upshift.
 * Gear unchanged (edge caught mid-shift, stale caller) falls
 * back to the legacy rpm ratio. */
export function shiftIsKickdown(prevGear: number, gear: number,
    rpmTarget: number, audioRpm: number): boolean {
  if (isFinite(prevGear) && isFinite(gear) && gear !== prevGear)
    return gear < prevGear;
  return rpmTarget > audioRpm * 1.08;
}

/** Drive44 w11 suspension creak / bottom-out plan from SuspPose
 *  hitVel (peak |wheel travel velocity|, sim/suspension.ts B32 —
 *  computed every step, consumed by nobody: breakers, potholes and
 *  landings were camera-thump + rumble only). Calibration anchors
 *  from that file: flat 0, kachcha washboard @30 peak 1.10,
 *  pothole 1.17, bund 1.27, breaker 1.56 @30 / 1.10 @50, step
 *  face 5.38. Creak onset 0.85 keeps washboard chatter sparse
 *  (trigger refractory does the rest); >=1.9 is bump-stop country
 *  and thumps. Cycle/scooter forks creak lighter and higher. */
export const SUSP_CREAK_ONSET = 0.85;
export function suspCreakPlan(kind: VehicleId | null, hitVel: number):
    { gain: number; hz: number; decay: number; bottom: boolean }
    | null {
  if (!kind || !isFinite(hitVel) || hitVel < SUSP_CREAK_ONSET)
    return null;
  const t = clamp01((hitVel - SUSP_CREAK_ONSET) / 1.1);
  const light = kind === 'cycle' || kind === 'scooter';
  const heavy = kind === 'tractor' || kind === 'truck';
  return {
    gain: (light ? 0.035 : heavy ? 0.075 : 0.06) * (0.35 + 0.65 * t)
      + (hitVel >= 1.9 ? 0.07 : 0),
    hz: (light ? 720 : heavy ? 330 : 460) * (1 + 0.25 * t),
    decay: 0.14 + 0.12 * t,
    bottom: hitVel >= 1.9,
  };
}

/** Drive44 w11 suspension trigger edge: hitVel stays over onset
 *  for ~10 frames per breaker (suspension.ts B32 note), so fire
 *  on the upward crossing only, with a refractory so washboard
 *  cannot machine-gun but the rear axle (~0.34 s behind the front
 *  at village speed) still gets its own creak. Pure: caller owns
 *  prevHitVel/lastAt state. */
export function suspTrigger(prevHitVel: number, hitVel: number,
    sinceLastS: number): boolean {
  return isFinite(prevHitVel) && isFinite(hitVel)
    && prevHitVel < SUSP_CREAK_ONSET && hitVel >= SUSP_CREAK_ONSET
    && sinceLastS >= 0.3;
}

/** Drive44 w11 landing thump plan: airborne -> contact. Mirrors
 *  main's camera thump gate (airT > .12 s) so ear and eye agree;
 *  a crest skim under that stays silent. hitVel at touchdown
 *  firms it when the suspension also slams. */
export function landingPlan(kind: VehicleId | null, airS: number,
    hitVel: number): { gain: number; thudHz: number } | null {
  if (!kind || !isFinite(airS) || airS <= 0.12) return null;
  const t = clamp01((airS - 0.12) / 0.45);
  const hit = clamp01((isFinite(hitVel) ? hitVel : 0) / 2.5);
  const mass = kind === 'tractor' || kind === 'truck' ? 1.25
    : kind === 'cycle' || kind === 'scooter' ? 0.55 : 1;
  return { gain: Math.min(0.3, (0.08 + 0.16 * t + 0.08 * hit) * mass),
    thudHz: kind === 'cycle' || kind === 'scooter' ? 110 : 72 };
}

/** Drive44 w11 parcel cardboard plan. Pickup/delivery had only
 *  the reward jingle — the box itself never sounded, though the
 *  FSM has exact grasp-closed / released contact events (main
 *  ignored grasp-closed entirely). Grasp = soft cardboard scuff;
 *  release = set-down thud. Heavy lands lower/louder; fragile is
 *  lighter with a contents rattle (rendered as a second tick). */
export function parcelThudPlan(parcelKind: string,
    phase: 'grasp' | 'release'):
    { gain: number; thudHz: number; decay: number; rattle: boolean } {
  const heavy = parcelKind === 'heavy', fragile = parcelKind === 'fragile';
  const set = phase === 'release';
  return {
    gain: (set ? 0.16 : 0.07) * (heavy ? 1.35 : fragile ? 0.7 : 1),
    thudHz: heavy ? 78 : fragile ? 130 : 102,
    decay: set ? 0.2 : 0.12,
    rattle: fragile,
  };
}

/** Drive44 w11 canal-entry splash plan. setWet's continuous spray
 *  voice fades in, so driving off the bank into the nahar had no
 *  entry transient — the single most dramatic water moment.
 *  Fire only on a dry->wet jump at road speed: bogged wheelspin
 *  spray at standstill and slow ford wading stay on the
 *  continuous voice. Re-arm requires drying below 0.10 first
 *  (caller compares against previous level), refractory in caller. */
export function splashEntryPlan(prevWet: number, wet: number,
    kmh: number): { gain: number; hz: number } | null {
  if (!isFinite(prevWet) || !isFinite(wet) || !isFinite(kmh))
    return null;
  if (prevWet >= 0.1 || wet <= 0.32 || Math.abs(kmh) <= 7) return null;
  const t = clamp01((wet - 0.32) / 0.5)
    * clamp01((Math.abs(kmh) - 7) / 25);
  return { gain: 0.08 + 0.13 * t, hz: 1100 + 900 * t };
}

/** Drive70 lane15 impact material plan. crash() was material-blind:
 *  a villager/animal hit, a brick wall, a wooden fence and a
 *  vehicle-vehicle hit all rendered the same panel crunch +
 *  metallic ring partials (s>.35) — hitting a person rang like
 *  sheet metal. Pure plan: 'metal' reproduces the legacy numbers
 *  exactly (vehicle callers unchanged); body = soft low thud, no
 *  ring, duller/shorter crunch; masonry = deep thud + gritty
 *  low crunch, no ring; wood = hollow knock (higher thud, short
 *  crunch, no ring). strength is post-distance 0..1. */
export type ImpactMaterial = 'metal' | 'masonry' | 'body' | 'wood';
export interface ImpactPlan {
  thudHz: number; thudEndHz: number; thudGain: number;
  crunchHz: number; crunchEndHz: number; crunchGain: number;
  crunchDecayS: number; ringGain: number; duck: number;
}
export function impactPlan(material: ImpactMaterial,
    strength: number): ImpactPlan {
  const s = clamp01(isFinite(strength) ? strength : 0);
  // Drive91 lane-sound tap curve: gain floors made a parking tap
  // (s=.04, ~1.3 km/h closing past the .35 m/s gate) thud at
  // .272 = 34% of a full crash (.80) and duck the mix .37 — taps
  // boomed like hits. Perceptual factor on thud/crunch/duck:
  // .41 @s.04, .47 @.1, .61 @.25, .80 @.5, exactly 1 @s>=.8 so
  // hard hits (and the lane15 s=.8 exact pin) are bit-identical.
  const f = 0.35 + 0.65 * Math.pow(Math.min(1, s / 0.8), 0.8);
  const plan = ((): ImpactPlan => { switch (material) {
    case 'body': return {
      thudHz: 82 + s * 30, thudEndHz: 34, thudGain: 0.22 + s * 0.42,
      crunchHz: 420 + s * 500, crunchEndHz: 160,
      crunchGain: 0.05 + s * 0.20, crunchDecayS: 0.12 + s * 0.08,
      ringGain: 0, duck: 0.25 + s * 0.45 };
    case 'masonry': return {
      thudHz: 96 + s * 36, thudEndHz: 32, thudGain: 0.28 + s * 0.58,
      crunchHz: 620 + s * 800, crunchEndHz: 180,
      crunchGain: 0.14 + s * 0.46, crunchDecayS: 0.22 + s * 0.18,
      ringGain: 0, duck: 0.35 + s * 0.6 };
    case 'wood': return {
      thudHz: 170 + s * 70, thudEndHz: 72, thudGain: 0.18 + s * 0.34,
      crunchHz: 1100 + s * 900, crunchEndHz: 320,
      crunchGain: 0.08 + s * 0.30, crunchDecayS: 0.10 + s * 0.08,
      ringGain: 0, duck: 0.28 + s * 0.5 };
    default: return { // metal = legacy crash() numbers, exact
      thudHz: 110 + s * 50, thudEndHz: 38, thudGain: 0.25 + s * 0.55,
      crunchHz: 900 + s * 1600, crunchEndHz: 240,
      crunchGain: 0.12 + s * 0.5, crunchDecayS: 0.2 + s * 0.18,
      ringGain: s > 0.35 ? 0.035 * s : 0, duck: 0.35 + s * 0.6 };
  } })();
  plan.thudGain *= f; plan.crunchGain *= f; plan.duck *= f;
  return plan;
}

/** Drive93 lane-sound crash peak budget (Drive57 invariant on
 * the loudest one-shot): impactPlan gains stack — metal s=1
 * thud .80 + crunch .62 + 3 ring partials .105 = 1.525
 * pre-master, masonry 1.46, before engine/scratch/scrape share
 * the bus; only the compressor caught it. Render scale caps
 * the summed peak at 1.1 (still the loudest voice; engine
 * peakBound <= ~0.84) preserving thud:crunch:ring ratios.
 * Plan gains themselves unchanged (s=.8 exact pins hold);
 * scale is 1 for s <= ~0.6 metal, so taps/mid hits identical. */
export const IMPACT_PEAK_CAP = 1.1;
export function impactPeakScale(plan: ImpactPlan): number {
  const sum = plan.thudGain + plan.crunchGain + 3 * plan.ringGain;
  return sum > IMPACT_PEAK_CAP ? IMPACT_PEAK_CAP / sum : 1;
}

/** Drive91 lane-sound crash/scrape spatialisation for main.ts
 *  call sites. Non-player pairs (traffic-parked, traffic-traffic,
 *  parked-parked) called crash()/scrape() with dist=0/pan=0, so a
 *  crash anywhere on the map sounded at the player's ear at full
 *  strength and ducked the mix; the three body-thud sites panned
 *  with the opposite sign to soundscape.spatialize (mirrored).
 *  Sign here = spatialize: heading 0 facing +z, source at -x is
 *  screen-right (pan +). NaN-safe: bad input = at listener. */
export function crashSpatial(lx: number, lz: number, heading: number,
    cx: number, cz: number): { dist: number; pan: number } {
  const dx = (isFinite(cx) ? cx : lx) - lx;
  const dz = (isFinite(cz) ? cz : lz) - lz;
  const dist = Math.hypot(dx, dz);
  if (!(dist > 0.01) || !isFinite(heading)) return { dist: 0, pan: 0 };
  const pan = Math.max(-0.8, Math.min(0.8,
    (-dx * Math.cos(heading) + dz * Math.sin(heading)) / dist * 0.8));
  return { dist, pan };
}
/** Drive70 lane15 scrape timbre: wall rub (masonry) is gritty and
 *  low, panel-on-panel (metal) harsh and high. scrape() stored
 *  only level, so both rendered the same 1500-2900 Hz band. */
export function scrapeFilterHz(material: ImpactMaterial,
    level: number): number {
  const l = clamp01(isFinite(level) ? level : 0);
  return material === 'masonry' ? 800 + l * 700
    : material === 'wood' ? 1000 + l * 800
    : 1500 + l * 1400; // metal/body legacy
}

export class GameAudio {
  private ctx: AudioContext | null = null;
  // Drive28 B58 bus split: `master` is now the SFX bus (every existing
  // one-shot/continuous voice already connects here, unchanged);
  // `out` carries the calibrated MASTER_GAIN x settings.master and
  // the music bus (stings) joins there, so SFX slider never ducks a
  // sting and master slider/mute govern everything.
  private master: GainNode | null = null;
  private out: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private soundscape: VillageSoundscape | null = null;
  private settings: AudioSettings = { ...DEFAULT_AUDIO_SETTINGS };
  private listener: Listener = { x: -18, z: 50, heading: 0 };
  private dusk = 0; // day-cycle hook (0 = late afternoon today)
  private indoor = 0; // Drive68 lane13 walls 0..1 (setListener)
  private ambDuck = 1; // lane13 dialogue duck (setListener)
  private muted = false;
  private pendingBell = false; // Drive30 w01 opening bell before first gesture
  private kind: VehicleId | null = null;
  private trafficVoices: TrafficEngineVoices | null = null; // Drive32 w28

  // Persistent engine graph (built once in resume()).
  private osc: OscillatorNode | null = null;
  private fundGain: GainNode | null = null; // Drive57 w08 normalised fundamental
  private harmOsc: OscillatorNode[] = []; // Drive24 W17 2x/3x partials
  private harmGain: GainNode[] = [];
  private sub: OscillatorNode | null = null;
  private subGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private putterGain: GainNode | null = null;
  private putterLfo: OscillatorNode | null = null;
  private putterDepth: GainNode | null = null;
  private engineGain: GainNode | null = null;
  private exhaustGain: GainNode | null = null;
  private exhaustFilter: BiquadFilterNode | null = null;
  private formantFilter: BiquadFilterNode[] = []; // Drive183
  private formantGain: GainNode[] = [];
  // Drive61 wD identity layers: lope AM, turbo whistle, intake bark.
  private lopeLfo: OscillatorNode | null = null;
  private lopeDepth: GainNode | null = null;
  private turboOsc: OscillatorNode | null = null;
  private turboGain: GainNode | null = null;
  private intakeGain: GainNode | null = null;
  private intakeFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private chainGain: GainNode | null = null;
  private chainAm: GainNode | null = null;
  private chainDepth: GainNode | null = null;
  private chainFilter: BiquadFilterNode | null = null;
  private skidGain: GainNode | null = null;
  private scratchVoice: TyreScratchVoice | null = null; // Drive61 wC
  private skidFilter: BiquadFilterNode | null = null;
  private skidLevel = 0;
  // Drive43 screech variety: stick-slip tonal partials + flutter,
  // stereo pan from per-tyre slip centroid, gravel crunch band.
  private skidPan: StereoPannerNode | null = null;
  private skidToneOsc: OscillatorNode[] = [];
  private skidToneGain: GainNode | null = null;
  private skidFlutterDepth: GainNode | null = null;
  private skidCrunchGain: GainNode | null = null;
  // Drive43 brake pad/drum squeal + ABS judder state (setBrake).
  private brakeOsc: OscillatorNode | null = null;
  private brakeGain: GainNode | null = null;
  private brakeState = { pedal: 0, absPulse: 0, warn: 0, heat: 0 };
  private lastAbsThumpAt = -9;
  private scrapeGain: GainNode | null = null;
  private scrapeFilter: BiquadFilterNode | null = null;
  private scrapePan: StereoPannerNode | null = null; // Drive25 W10-B
  private scrapeLevel = 0;
  private scrapeMaterial: ImpactMaterial = 'metal'; // lane15
  private rumbleGain: GainNode | null = null;
  private rumbleFilter: BiquadFilterNode | null = null;
  private rumbleLevel = 0; private rumbleRough = 0;
  private tyreLevel = 0; // Drive24 W17 tarmac-ness 0..1 for tyre roar
  private tyreGain: GainNode | null = null;
  private wetGain: GainNode | null = null; // Drive36 w10 splash voice
  private wetFilter: BiquadFilterNode | null = null;
  private wetLevel = 0; private lastKmh = 0; // w10 splash + skid speed
  private wasShifting = false; private shiftGain = 0.45; // w10 up-dip/down-blip latch
  private prevGear = 1; // Drive93 shift direction from physics gear
  private lastClunkAt = -9; // Drive44 w11 shift-clunk refractory
  private prevHitVel = 0; private lastCreakAt = -9; // w11 susp trigger
  private suspAirS = 0; private suspWasAir = false; // w11 landing edge
  private lastSplashAt = -9; // w11 canal-entry refractory
  private revOsc: OscillatorNode | null = null; // Drive32 w18 reverse whine
  private revGain: GainNode | null = null;
  private hornNodes: { oscs: OscillatorNode[]; gain: GainNode } | null = null;
  private tyreFilter: BiquadFilterNode | null = null;
  private bus: GainNode | null = null; // Drive24 W17 ducked continuous bus
  private appliedKind: VehicleId | null = null; // osc.type set on change only
  private crankT = 0; private crankDur = 0.4; // Drive24 starter crank
  private overrun = 0; // Drive24 lift-off character 0..1, decays
  private lastCrashAt = -9;
  private lastStallAt: Record<string, number> = {}; // Drive51 w07 per-event refractory
  private lastAnimalAt: Record<string, number> = {}; // w03 per-voice rate limit
  private stepBudget: StepBudget = newStepBudget(); // X09 footfall budget, Drive49 w09
  private lastCrashS = 0; // Drive25 W10-B2: strength of last sounded crash
  private noiseBuf: AudioBuffer | null = null;
  // Drive10 detail: ambience bed + impact duck.
  private duckGain: GainNode | null = null;
  private ambGain: GainNode | null = null;   // village pink-noise bed
  private leafGain: GainNode | null = null;  // wind-in-trees band
  private leafFilter: BiquadFilterNode | null = null;
  private ambT = 0; private birdT = 2.5; private stepAlt = false;

  private rpm = 0; // smoothed
  private load = 0; // smoothed 0..1

  static latest: GameAudio | null = null;
  constructor() { GameAudio.latest = this; }
  static resumeLatest(): void { void GameAudio.latest?.resume(); }

  /** Call from a user gesture (click/keydown). Safe to call repeatedly. */
  async resume(): Promise<void> {
    if (!this.ctx) { this.build(); // Million W33: hidden tab must not drone forever
      document.addEventListener('visibilitychange', () => { if (!this.ctx) return; if (document.hidden) void this.ctx.suspend(); else void this.ctx.resume(); }); }
    if (this.ctx && this.ctx.state !== 'running') await this.ctx.resume();
  }

  setMuted(muted: boolean): void { this.setSettings({ muted }); }

  /** Drive28 B58: persisted audio settings (schema in audioSettings.ts,
   *  shared with diary/accessibility UI). Safe before resume(): values
   *  are stored and applied in build(). Defaults = today's mix. */
  getSettings(): AudioSettings { return { ...this.settings }; }
  setSettings(patch: Partial<AudioSettings>): void {
    this.settings = mergeAudioSettings(this.settings, patch);
    this.muted = this.settings.muted;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.out?.gain.setTargetAtTime(
      this.muted ? 0 : MASTER_GAIN * this.settings.master, t, 0.03);
    this.master?.gain.setTargetAtTime(this.settings.sfx, t, 0.03);
    this.musicBus?.gain.setTargetAtTime(this.settings.music, t, 0.03);
  }

  /** Drive28 B58: listener pose for placed ambience + dusk 0..1 for
   *  the crickets/owl layer (stub until the day cycle lands). */
  setListener(x: number, z: number, heading: number, dusk = 0,
      indoor = 0, duck = 1): void { // Drive68 lane13 walls/dialogue
    this.listener = { x, z, heading };
    this.dusk = Math.max(0, Math.min(1, isFinite(dusk) ? dusk : 0));
    this.indoor = clamp01(isFinite(indoor) ? indoor : 0);
    this.ambDuck = clamp01(isFinite(duck) ? duck : 1);
  }

  /** Drive28 B58 dialogue voice-blip, pitched per speaker. */
  voiceBlip(speakerName: string, lineChars = 40): void {
    if (!this.muted) this.soundscape?.voiceBlip(speakerName, lineChars);
  }

  /** Drive28 B58 rank/unlock sting (music bus). */
  sting(kind: 'rank' | 'unlock'): void {
    if (!this.muted) this.soundscape?.sting(kind);
  }

  /** Drive30 w01 opening temple bell. Before the first user gesture
   *  there is no AudioContext (autoplay policy): hold the strike and
   *  sound it on the first update() after resume, never drop it. */
  templeBell(): void {
    if (this.muted) return;
    if (this.soundscape && this.ctx?.state === 'running')
      this.soundscape.templeBell(this.listener);
    else this.pendingBell = true; }

  /** Drive28 B58 handpump interact: squeak+splash if a pump prop
   *  (buildings.ts positions) is within 3 m. Returns whether it fired
   *  so the caller can say() only on a real interact. */
  handpumpNear(x: number, z: number, heading: number): boolean {
    if (!this.soundscape || this.muted) return false;
    let best: { gain: number; pan: number; dist: number } | null = null;
    for (const [px, pz] of HANDPUMPS) {
      const s = spatialize({ x, z, heading }, px, pz, 6, 0.1);
      if (!best || s.dist < best.dist) best = s;
    }
    if (!best || best.dist > 3) return false;
    this.soundscape.handpump(Math.max(0.05, best.gain), best.pan);
    return true;
  }


  /** Drive51 w07: render sim/stall.ts edge events (contract in
   *  that file's header, unconsumed until now — see stallEventPlan).
   *  One-shots on master like crash/footstep, so a crash duck does
   *  not swallow the stall cough. Per-event refractory guards a
   *  substep burst / vehicle-switch machine reset re-firing. */
  onStallEvents(events: readonly string[],
      kind: VehicleId | null): void {
    if (!this.ctx || !this.master || this.muted) return;
    const ctx = this.ctx, t = ctx.currentTime;
    for (const ev of events) {
      const plan = stallEventPlan(ev, kind);
      if (!plan || t - (this.lastStallAt[ev] ?? -9) < 0.35) continue;
      this.lastStallAt[ev] = t;
      for (let i = 0; i < plan.pulses; i++) {
        const at = t + i * plan.pulseGap;
        const fade = 1 - i * 0.14; // coughs/churn decay, not stack
        if (plan.hz > 0) {
          const osc = ctx.createOscillator(), og = ctx.createGain();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(plan.hz, at);
          osc.frequency.exponentialRampToValueAtTime(
            Math.max(30, plan.to), at + plan.dur);
          og.gain.setValueAtTime(0, at);
          og.gain.linearRampToValueAtTime(plan.gain * fade, at + 0.015);
          og.gain.exponentialRampToValueAtTime(0.0001, at + plan.dur);
          osc.connect(og).connect(this.master);
          osc.start(at); osc.stop(at + plan.dur + 0.03);
        }
        if (plan.noiseGain > 0 && this.noiseBuf) {
          const src = ctx.createBufferSource();
          src.buffer = this.noiseBuf;
          const f = ctx.createBiquadFilter();
          f.type = 'lowpass'; f.frequency.value = plan.noiseHz;
          const ng = ctx.createGain();
          ng.gain.setValueAtTime(0, at);
          ng.gain.linearRampToValueAtTime(
            plan.noiseGain * fade, at + 0.02);
          ng.gain.exponentialRampToValueAtTime(0.0001, at + plan.dur);
          src.connect(f).connect(ng).connect(this.master);
          src.start(at, Math.random() * 1.5);
          src.stop(at + plan.dur + 0.03);
        }
      }
    }
  }

  /**
   * Per-frame update. vehicleKind null = on foot (engine/wind fade out).
   * speedKmh SIGNED since Drive32 w18 (negative = reversing, feeds
   * the reverse whine; all other uses Math.abs it). throttle -1..1
   * (negative = brake/reverse), dt seconds. stallRpmScale is
   * sim/stall.ts rpmScale (w17, see stallVoiceScale).
   * No-op until resume() has run.
   */
  update(vehicleKind: VehicleId | null, speedKmh: number, throttle: number, dt: number,
         simRpmFrac = -1, shifting = false, loadExtra = 0,
         stallRpmScale = 1, gear = 1, accel = NaN): void {
    // Drive64 lane17 gear; Drive68 lane13 accel (travel-direction
    // m/s^2, NaN = neutral) feeds the exhaust pull law — the
    // player voice was the only engine not accel-matched
    // (traffic voices already derived load from accel).
    // Drive32 v04 loadExtra: grade/lug soot load (sim/exhaust dark)
    // so exhaust noise barks uphill, not only with pedal position.
    // Drive16: seated 1-6 switch carried the old vehicle's smoothed
    // rpm/load into the new profile (scooter redline -> tractor idled
    // at ~1078rpm pitch 0.5s later while HUD showed 650). Reset so
    // the new engine starts at its own idle, like entering on foot.
    if (vehicleKind !== this.kind) {
      this.hornStop(); // Drive32 w18: held horn never survives a gaadi swap
      this.rpm = 0; this.load = 0; this.overrun = 0;
      // Drive44 w11: shift/suspension latches must not survive a
      // swap or exit-mid-shift — a stale wasShifting swallowed the
      // next shift's dip (and would swallow its clunk); stale
      // airborne state would thump on entering a parked gaadi.
      this.wasShifting = false; this.prevHitVel = 0;
      this.prevGear = gear; // Drive93: swap is not a shift
      this.suspAirS = 0; this.suspWasAir = false;
      // Drive24 W17 starter crank on entering/switching (not cycle):
      // pitch/level ramp in update() instead of idle fading from silence.
      this.crankDur = vehicleKind === 'tractor' || vehicleKind === 'truck' ? 0.55 : 0.4;
      this.crankT = vehicleKind && vehicleKind !== 'cycle' && Math.abs(speedKmh) < 5 ? this.crankDur : 0; // no fake stall on seated switch at speed
    }
    this.kind = vehicleKind;
    if (!this.ctx || !this.osc || !this.sub || !this.engineGain) return;
    if (this.pendingBell && this.ctx.state === 'running' && !this.muted) {
      this.pendingBell = false; this.soundscape?.templeBell(this.listener); }
    this.lastKmh = speedKmh; // Drive36 w10: setSkid reads road speed
    this.updateAmbience(vehicleKind, Math.abs(speedKmh), dt);
    // Drive28 B58 placed village layer; same exposure law as
    // updateAmbience (full on foot, ducked under engine+speed).
    // Drive32 w18: not gated on muted — out gain is 0 when muted,
    // and freezing the scheduler made unmute resume mid-gust with
    // stale timers. Events rendered while muted are inaudible.
    this.soundscape?.update(this.listener, dt,
      ambienceExposure(vehicleKind, speedKmh, this.load,
        this.indoor, this.ambDuck), // w10 load-aware; lane13 walls
      this.dusk);
    const t = this.ctx.currentTime;
    const tc = 0.04; // param smoothing; avoids zipper noise at 60 Hz calls
    const speed = Math.abs(speedKmh);

    if (!vehicleKind) {
      this.engineGain.gain.setTargetAtTime(0, t, 0.08);
      // Drive67 lane14: wind follows ground speed on foot too
      // (main passes v.speed, which mirrors the horse while
      // riding — a gallop was windless). Exposed-rider factor
      // matches the cycle's x1.3; walk speed stays near-silent
      // (windLevelAt(6,true) ~.002), gallop ~57 km/h ~.073.
      this.windGain?.gain.setTargetAtTime(
        windLevelAt(speed, true), t, 0.1);
      this.windFilter?.frequency.setTargetAtTime(
        windFilterHz(speed), t, tc);
      this.chainGain?.gain.setTargetAtTime(0, t, 0.08);
      this.exhaustGain?.gain.setTargetAtTime(0, t, 0.08);
      for (const g of this.formantGain) g.gain.setTargetAtTime(0, t, 0.08); // Drive183 no drone on foot
      this.turboGain?.gain.setTargetAtTime(0, t, 0.08); // wD
      this.intakeGain?.gain.setTargetAtTime(0, t, 0.08); // wD
      this.setSkid(0); this.scrapeLevel = 0; this.setRumble(0, 0, 0);
      // Drive24: setRumble is store-only now; update() is sole writer,
      // so the on-foot branch must zero the gains itself.
      this.rumbleGain?.gain.setTargetAtTime(0, t, 0.06);
      this.tyreGain?.gain.setTargetAtTime(0, t, 0.08);
      this.revGain?.gain.setTargetAtTime(0, t, 0.06); // w18 reverse whine
      this.scrapeGain?.gain.setTargetAtTime(0, t, 0.05);
      this.wetGain?.gain.setTargetAtTime(0, t, 0.08); // w10 splash
      this.brakeGain?.gain.setTargetAtTime(0, t, 0.06); // Drive43
      this.rpm = 0;
      return;
    }

    const p = PROFILES[vehicleKind];
    const speedFrac = clamp01(speed / SPECS[vehicleKind].maxKmh);
    // Drive36 w10: signed load (engineLoad) — forward braking must
    // not bark; reverse lug kept. See helper.
    const loadTarget = engineLoad(throttle, speedKmh, loadExtra);
    const step = Math.max(0, Math.min(dt, 0.1));
    // Drive24 W17 lift-off: throttle released from load at speed ->
    // overrun (filter opens, exhaust crackles) instead of the mix
    // just closing to the 0.45 floor. Decays ~0.5 s.
    if (loadTarget < 0.2 && this.load > 0.5 && speed > 18) this.overrun = 1; // w10 lift+brake too
    this.overrun *= Math.exp(-step * 2.2);
    if (loadTarget > 0.3) this.overrun = 0;
    // Drive36 w10: bark attacks fast (tau .06), hangs on lift (tau .18).
    this.load += (loadTarget - this.load)
      * (1 - Math.exp(-step / (loadTarget > this.load ? 0.06 : 0.18)));

    // RPM comes from the sim gearbox (Gate0 fix): pitch drop, torque cut
    // and jolt are the same event. Fallback derivation only if caller
    // does not supply it.
    let rpmFrac: number;
    if (simRpmFrac >= 0) rpmFrac = clamp01(simRpmFrac);
    else {
      rpmFrac = speedFrac;
      const loadBoost = vehicleKind === 'scooter' ? 0.55 : 0.3;
      rpmFrac = clamp01(rpmFrac + this.load * loadBoost * (1 - speedFrac * 0.7));
      if (throttle < 0) rpmFrac *= 0.75;
    }

    const stall = stallVoiceScale(stallRpmScale); // w17 pitch sag
    rpmFrac *= stall.rpm;
    const spec = SPECS[vehicleKind];
    const rpmTarget = spec.idleRpm + (spec.redline - spec.idleRpm) * rpmFrac;
    if (this.rpm === 0) this.rpm = spec.idleRpm; // start at idle, not silence-sweep
    // Drive36 w10 latch shift direction before the spool snap;
    // Drive93 direction from physics gear (shiftIsKickdown),
    // not the spool-lag rpm ratio (auto kick margin was 0.3%).
    if (shifting && !this.wasShifting) {
      const kickdown = shiftIsKickdown(this.prevGear, gear,
        rpmTarget, this.rpm);
      this.shiftGain = kickdown ? 1.1 : 0.45;
      // Drive44 w11 selector clunk on the same edge as the dip.
      // Speed gate kills spawn/swap phantoms (box resets to 1st
      // at standstill without shifting); refractory vs gear hunt.
      if (speed > 1.5 && t - this.lastClunkAt >= 0.18) {
        this.lastClunkAt = t;
        this.shiftClunk(vehicleKind, kickdown);
      }
    } else if (!shifting && gear !== this.prevGear
        && speed > 1.5 && t - this.lastClunkAt >= 0.18) {
      // Drive93 coast downshift: sim shiftCut=false at throttle
      // <=.1 (no dead pedal), so readout.shifting never rises
      // and the box changed gear silently — pitch glide only
      // (measured auto 3->2 @22 km/h, 2->1 @13, bus 4->3 @28.5,
      // all shifting=false). Clunk only, no dip/blip: torque
      // was not cut. Load is low on coast, plan gain follows.
      this.lastClunkAt = t;
      this.shiftClunk(vehicleKind, gear < this.prevGear);
    }
    this.wasShifting = shifting;
    this.prevGear = gear; // Drive93
    // Drive9: bypass spool smoothing while shifting — the gear-change
    // pitch drop must land as a crisp step with the torque cut, not a
    // 90ms glide arriving after the jolt.
    if (shifting) this.rpm = rpmTarget;
    else this.rpm += (rpmTarget - this.rpm) * (1 - Math.exp(-step / p.spoolS));

    // --- Engine voice ---
    // Drive24 W17 crank: fundamental sweeps up from ~55% as the starter
    // catches; level factor applied to engineLevel below.
    let crankF = 1;
    if (this.crankT > 0) {
      this.crankT = Math.max(0, this.crankT - step);
      const prog = 1 - this.crankT / this.crankDur;
      crankF = 0.55 + 0.45 * prog * prog;
    }
    // Drive24 W17 detune wander +-0.4%: a perfectly periodic saw is the
    // main synth tell. Slow two-sine walk, no per-frame random zipper.
    const wander = 1 + 0.004 * Math.sin(t * 2.3) * Math.sin(t * 0.71 + 1.3);
    // Drive78 lane12: true firing rate, no 12Hz floor (auto idle
    // 7.92Hz, bike 10.83Hz) so harmonics sync with putter AM.
    const fundamental = (this.rpm / 60) * p.firing * crankF * wander;
    const tcF = shifting ? 0.008 : tc; // drive9: crisp pitch step on shift
    // Drive24: osc.type only on vehicle change (per-frame assignment can
    // reset phase on some engines; free to avoid).
    if (this.appliedKind !== vehicleKind) {
      this.appliedKind = vehicleKind;
      this.osc.type = p.wave;
      this.sub.type = p.subWave;
      for (const h of this.harmOsc) h.type = p.wave;
    }
    this.osc.frequency.setTargetAtTime(fundamental, t, tcF);
    this.sub.frequency.setTargetAtTime(fundamental * p.subRatio, t, tcF);
    // Drive61 wD: one plan drives filter/putter/lope/exhaust/
    // intake/turbo/pops/chain per kind (fundamental stays on the
    // smoothed rpm so crank sweep, wander and shift step hold).
    // Drive64 lane17: gear was a dead plan input (tested in
    // exhaustProfiles.test, never passed): higher gear now
    // closes the note per the plan law (filter/exhaust x
    // 1-.035/gear) on top of the rpm step. Cycle/scooter gear 1.
    const plan = exhaustVoicePlan(vehicleKind, {
      rpmFrac, load: this.load, overrun: this.overrun, gear, accel,
      speedKmh: speed, pedalling: throttle > 0.05,
      braking: throttle < -0.05,
    });
    // Drive57 w08 normalised partials (sum 1) so engineLevel is
    // the true stack peak; Drive94 lane-sound: render the PLAN
    // partials (effort-tilted recipe) instead of the static
    // engineRenderMix table, which never changed with load/rpm.
    // At load=0 plan partials are bit-identical to that table.
    this.fundGain?.gain.setTargetAtTime(plan.partials.fund, t, tc);
    this.subGain?.gain.setTargetAtTime(plan.partials.sub, t, tc);
    // Drive24 W17 harmonic stack (2x/3x) into the same filter/putter.
    for (let i = 0; i < this.harmOsc.length; i++) {
      this.harmOsc[i].frequency.setTargetAtTime(fundamental * (i + 2), t, tcF);
      this.harmGain[i]?.gain.setTargetAtTime(plan.partials.harm[i], t, tc);
    }
    // Overrun filter move is per style now: petrol opens, diesel
    // closes down (was a generic +500 Hz for everything).
    this.engineFilter?.frequency.setTargetAtTime(plan.filterHz, t, tc);
    // Idle is audible but quiet; load is what makes it bark.
    const engineLevel = vehicleKind === 'cycle'
      ? 0
      : plan.engineLevel
        * (shifting ? this.shiftGain : 1) // w10 clutch dip / kickdown blip
        * stall.gain // w17 stalled = silent, cranking = churn
        * (this.crankT > 0 ? 0.35 + 0.65 * (1 - this.crankT / this.crankDur) : 1);
    this.engineGain.gain.setTargetAtTime(engineLevel, t, tc);

    // Putter AM: chug at firing rate; depth from profile. On the cycle the
    // same LFO ticks the chain when coasting (freewheel), silent pedalling.
    const putterHz = vehicleKind === 'cycle'
      ? Math.max(1, plan.chainRateHz) // pedal clicks / freewheel ratchet
      // Drive24 W17: chug at firing rate (comment always said so; code
      // ran at rpm/60, half-rate on tractor/pickup, third on truck).
      : Math.max(4, (this.rpm / 60) * p.firing) * crankF;
    this.putterLfo?.frequency.setTargetAtTime(putterHz, t, tc);
    // Drive61 wD: putter depth rendered in full (was halved, which
    // flattened the chug), easing with rpm in the plan; lope adds
    // half-rate unevenness. Base = 1-depth-lope so AM peaks at 1.
    const depth = vehicleKind === 'cycle' ? plan.chainDepth
      : plan.putterDepth;
    const lope = vehicleKind === 'cycle' ? 0 : plan.lopeDepth;
    this.putterDepth?.gain.setTargetAtTime(depth, t, tc);
    this.lopeLfo?.frequency.setTargetAtTime(
      Math.max(1, putterHz / 2), t, tc);
    this.lopeDepth?.gain.setTargetAtTime(lope, t, tc);
    this.putterGain?.gain.setTargetAtTime(1 - depth - lope, t, tc);
    this.chainDepth?.gain.setTargetAtTime(depth, t, tc);
    this.chainAm?.gain.setTargetAtTime(1 - depth, t, tc);

    // Drive61 wD exhaust identity: per-kind band centre/Q (was one
    // 300+fundamental*6 law for all), intake bark carved from the
    // same noise budget, diesel turbo whistle under load. All ride
    // the shift dip/blip and stall scaling like the engine stack.
    const voiceScale = (shifting ? this.shiftGain : 1) * stall.gain;
    this.exhaustGain?.gain.setTargetAtTime(
      Math.max(0, plan.exhaustGain - plan.formantGain[0]
        - plan.formantGain[1]) * voiceScale, t, tc); // Drive183 carve
    for (let i = 0; i < 2; i++) {
      if (plan.formantHz[i] > 0)
        this.formantFilter[i]?.frequency.setTargetAtTime(
          plan.formantHz[i], t, tc);
      this.formantGain[i]?.gain.setTargetAtTime(
        plan.formantGain[i] * voiceScale, t, tc);
    }
    this.exhaustFilter?.frequency.setTargetAtTime(plan.exhaustHz, t, tc);
    if (this.exhaustFilter) this.exhaustFilter.Q.value = plan.exhaustQ;
    this.intakeGain?.gain.setTargetAtTime(
      plan.intakeGain * voiceScale, t, tc);
    this.intakeFilter?.frequency.setTargetAtTime(
      Math.max(200, plan.intakeHz), t, tc);
    this.turboGain?.gain.setTargetAtTime(
      plan.turboGain * voiceScale, t, 0.09); // spool lag, not zipper
    this.turboOsc?.frequency.setTargetAtTime(plan.turboHz, t, 0.09);
    // Overrun pops per style: scooter burbles hard, pickup crackles
    // lightly, bike thumps low, diesels/cycle popRate 0 (silent).
    if (plan.popRate > 0 && stall.gain > 0
        && Math.random() < step * plan.popRate)
      this.crackle(this.overrun, plan.popGain, plan.popHz);
    // Drive69 lane09: limiter pops ride the rpm bounce (petrol
    // only, see limiterPopRate); pitch chop is the sim's.
    const limPop = limiterPopRate(vehicleKind, rpmFrac, this.load);
    if (limPop > 0 && stall.gain > 0
        && Math.random() < step * limPop)
      { const pv = limiterPopVoice(vehicleKind); // lane09 per-gaadi pop
        this.crackle(.7, pv.gain, pv.hz); }

    // Drive9 panel scrape: level set by scrape() each contact substep,
    // decays here so it stops when contact ends.
    this.scrapeLevel *= Math.exp(-step * 7);
    this.scrapeGain?.gain.setTargetAtTime(this.scrapeLevel * 0.14, t, 0.03);
    this.scrapeFilter?.frequency.setTargetAtTime(scrapeFilterHz(this.scrapeMaterial, this.scrapeLevel), t, 0.03); // lane15

    // Drive10 surface rumble: lowpassed noise, level/roughness set per
    // frame by setRumble() from the surface model (field > dirt > grass).
    this.rumbleGain?.gain.setTargetAtTime(this.rumbleLevel * 0.22, t, 0.06);
    this.rumbleFilter?.frequency.setTargetAtTime(90 + this.rumbleRough * 260 + speed * 2.2, t, 0.06);

    // --- Wind / tyre: every vehicle, grows with speed squared-ish ---
    const windOpen = windOpenFactor(vehicleKind); // Drive70 lane09
    const windLevel = windLevelAt(speed) * windOpen
      * windBuffet(speed, t, windOpen > 1.05); // Drive63 tail + Drive68 buffeting + Drive70 open-air /* Million W17 absolute kmh, not top-speed fraction (w10 kept) */
    this.windGain?.gain.setTargetAtTime(windLevel, t, tc);
    this.windFilter?.frequency.setTargetAtTime(windFilterHz(speed), t, tc);

    // Drive24 W17 tyre roar: distinct tarmac hiss under the wind
    // (800-1600 Hz, ~speed^1.5), faded out off-road where rumble owns
    // the surface voice. tyreLevel = tarmac-ness from setRumble().
    const tyre = vehicleKind === 'cycle' ? 0
      : this.tyreLevel * TYRE_GAIN[vehicleKind]
        * tyreLevelAt(speed); // Drive63 tail
    this.tyreGain?.gain.setTargetAtTime(tyre, t, tc);
    this.tyreFilter?.frequency.setTargetAtTime(tyreFilterHz(speed), t, tc);
    // Drive36 w10 wet splash (level stored by setWet from spray).
    const wet = wetVoiceParams(this.wetLevel, speed);
    this.wetGain?.gain.setTargetAtTime(wet.gain, t, tc);
    this.wetFilter?.frequency.setTargetAtTime(wet.hz, t, tc);

    // Drive32 w18 reverse-gear whine (signed kmh, see reverseWhine).
    const rev = reverseWhine(speedKmh, vehicleKind);
    this.revGain?.gain.setTargetAtTime(rev.gain, t, tc);
    this.revOsc?.frequency.setTargetAtTime(rev.hz, t, tc);

    // Drive43 pad/drum squeal + fade warning (brakeVoiceParams);
    // ABS judder AMs the squeal at the sim pulse and thumps per
    // pulse peak — the recognisable hard-brake sound, was absent.
    const bv = brakeVoiceParams(vehicleKind, this.brakeState.pedal,
      speed, this.brakeState.warn, this.brakeState.heat,
      this.brakeState.absPulse);
    this.brakeGain?.gain.setTargetAtTime(
      brakeRenderGain(bv.gain, bv.abs), t, 0.03); // w10b: no ABS sine leak
    this.brakeOsc?.frequency.setTargetAtTime(bv.hz, t, tc);
    if (bv.abs > 0.72 && t - this.lastAbsThumpAt > 0.09
        && this.brakeState.pedal > 0.3 && speed > 5) {
      this.lastAbsThumpAt = t; this.absThump();
    }

    // --- Cycle chain: metallic band noise, louder pedalling under load ---
    this.chainGain?.gain.setTargetAtTime(plan.chainGain, t, tc);
    this.chainFilter?.frequency.setTargetAtTime(plan.chainHz, t, tc);
  }

  /** Drive32 w18 hold-to-honk: hornStart on press, hornStop on
   *  release (main polls the KeyH key set each frame, so keyboard,
   *  touch and blur/key-clear all release through one path).
   *  Reactions/Shor stay on the press in main honk() — holding
   *  does not re-trigger them. Cycle bell is struck, not held.
   *  A release is always scheduled at HORN_HOLD_CAP_S so a lost
   *  keyup can never drone. Pressing while muted/on foot no-ops;
   *  unmuting mid-hold does not start the horn (press again). */
  private hornAt = -9;
  hornStart(): void {
    if (!this.ctx || !this.master || this.muted || !this.kind) return;
    if (this.hornNodes) return; // already sounding: no stacked horns
    const t = this.ctx.currentTime;
    if (t - this.hornAt < .12) return; // w17: no stacked horns
    this.hornAt = t;
    const plan = hornTonePlan(this.kind);
    if (plan.bell) {
      // Bell: bright sine + harmonic, fast decay, struck twice.
      const a = plan.tones[0].hz;
      for (const dt of [0, 0.16]) {
        for (const [hz, g] of [[a, 0.22], [a * 2.76, 0.07]] as const) {
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          osc.type = 'sine';
          osc.frequency.value = hz;
          gain.gain.setValueAtTime(g, t + dt);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + dt + 0.45);
          osc.connect(gain).connect(this.master);
          osc.start(t + dt);
          osc.stop(t + dt + 0.5);
        }
      }
      return;
    }
    // Sustained dual-tone + chorus through a softening lowpass
    // (bare square harmonics read kettle, w17 audit).
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 3000; lp.Q.value = 0.5;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(1, t + 0.015);
    lp.connect(gain).connect(this.master);
    const oscs: OscillatorNode[] = [];
    for (const tone of plan.tones) {
      const osc = this.ctx.createOscillator();
      const og = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.value = tone.hz;
      osc.detune.value = tone.detuneCents;
      og.gain.value = tone.gain;
      osc.connect(og).connect(lp);
      osc.start(t);
      osc.stop(t + HORN_HOLD_CAP_S + 0.05);
      oscs.push(osc);
    }
    this.hornNodes = { oscs, gain };
    this.scheduleHornRelease(t + HORN_HOLD_CAP_S);
  }

  private scheduleHornRelease(at: number): void {
    if (!this.hornNodes) return;
    const g = this.hornNodes.gain.gain;
    g.setValueAtTime(1, Math.max(this.ctx!.currentTime, at - 0.08));
    g.linearRampToValueAtTime(0, at);
  }

  /** Release a held horn. Idempotent; safe before resume(). */
  hornStop(): void {
    if (!this.ctx || !this.hornNodes) return;
    const { oscs, gain } = this.hornNodes;
    this.hornNodes = null;
    const t = this.ctx.currentTime;
    gain.gain.cancelScheduledValues(t);
    gain.gain.setValueAtTime(gain.gain.value, t);
    gain.gain.linearRampToValueAtTime(0, t + 0.06);
    for (const osc of oscs) { try { osc.stop(t + 0.1); } catch { /* already stopped */ } }
  }

  /** Tap horn (compat): start + release at the old fixed 0.38 s. */
  horn(): void {
    this.hornStart();
    if (this.ctx && this.hornNodes)
      this.scheduleHornRelease(this.ctx.currentTime + 0.38);
  }

  /** Tyre skid level 0..1 (drift slip / handbrake / hard cornering).
   *  Call every frame; bandpassed noise whose pitch rides the level.
   *  Stored pre-build so the first frames after resume() are correct. */
  setTyreScratch(p: TyreScratchParams, pan: number) { this.scratchVoice?.update(p, pan); } // Drive61 wC
  setSkid(level: number, dt = 1 / 60, muffle = 1, pan = 0,
      absPulse = 0): void { // Drive21 envelope; w18 muffle; Drive43 pan+ABS
    // Gate first (see skidAudibleLevel): main sends ~0 for normal
    // cornering/gentle braking, calibrated levels for real events.
    // Then asymmetric smoothing per frame: fast
    // attack so a drift onset bites, slower release (~0.15s) so the
    // howl doesn't chatter when slip oscillates around the gate.
    // Nonlinear gain (quiet onset, howl at full slip) and pitch/Q
    // climbing with slip so a deepening drift audibly tightens.
    const target = skidAudibleLevel(level);
    const tau = target > this.skidLevel ? .016 : .13;
    // Drive32 w18: a NaN/negative dt poisoned skidLevel forever
    // (exp of NaN); clamp like update() clamps its step.
    const step = isFinite(dt) ? Math.max(0, Math.min(dt, 0.1)) : 0;
    this.skidLevel += (target - this.skidLevel) * (1 - Math.exp(-step / tau));
    if (target === 0 && this.skidLevel < 0.004) this.skidLevel = 0;
    if (!this.ctx || !this.skidGain || !this.skidFilter) return;
    const t = this.ctx.currentTime;
    // Drive32 w18 surface timbre via skidVoiceParams (tarmac
    // anchors identical to Drive24; gain .48 kept, see there).
    // Drive43: ABS judder AMs the lock screech too; tonal partials
    // + crunch + pan render the variety (see skidVoiceParams).
    const voice = skidVoiceParams(this.skidLevel, muffle, this.lastKmh); // w10 speed pitch
    const abs = clamp01(Math.abs(isFinite(absPulse) ? absPulse : 0));
    const judder = 1 - 0.45 * abs;
    this.skidGain.gain.setTargetAtTime(voice.gain * judder, t, 0.04);
    this.skidFilter.frequency.setTargetAtTime(voice.hz, t, 0.04);
    this.skidFilter.Q.setTargetAtTime(voice.q, t, 0.04);
    // Drive56 w02: normalised tone mix (peak = toneGain x judder);
    // flutter depth rides level, deep slip stick-slips harder.
    const toneMix = skidToneRenderMix(voice.toneGain, this.skidLevel,
      judder);
    this.skidToneGain?.gain.setTargetAtTime(toneMix.base, t, 0.04);
    this.skidFlutterDepth?.gain.setTargetAtTime(
      toneMix.flutterDepth, t, 0.04);
    for (let i = 0; i < this.skidToneOsc.length; i++)
      this.skidToneOsc[i].frequency.setTargetAtTime(
        voice.hz * (i === 0 ? 1 : 2.02), t, 0.04);
    this.skidCrunchGain?.gain.setTargetAtTime(voice.crunchGain, t, 0.04);
    this.skidPan?.pan.setTargetAtTime(
      Math.max(-0.65, Math.min(0.65, isFinite(pan) ? pan : 0)), t, 0.05);
  }

  /** Drive43 brake state feed (main, per frame): pedal travel,
   *  sim absPulse -1..1, brakeWarn01, brakeHeat. Store-only;
   *  update() renders squeal/judder/thump. */
  setBrake(pedal: number, absPulse: number, warn01: number,
      heat: number): void {
    this.brakeState = {
      pedal: clamp01(isFinite(pedal) ? pedal : 0),
      absPulse: isFinite(absPulse) ? Math.max(-1, Math.min(1, absPulse)) : 0,
      warn: clamp01(isFinite(warn01) ? warn01 : 0),
      heat: clamp01(isFinite(heat) ? heat : 0),
    };
  }

  /** Drive43 ABS pulse thump: 55 Hz body knock per judder peak. */
  private absThump(): void {
    if (!this.ctx || !this.bus || this.muted) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(58, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.07);
    g.gain.setValueAtTime(0.08, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    osc.connect(g).connect(this.bus); osc.start(t); osc.stop(t + 0.11);
  }

  /** Drive43 handbrake ratchet: 5 clicks over ~120 ms on press,
   *  single clunk on release. Cycle lever squeak is lighter/higher.
   *  Main calls on the Space edge only. */
  handbrakeRatchet(release = false): void {
    if (!this.ctx || !this.master || this.muted || !this.noiseBuf
        || !this.kind) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const cycle = this.kind === 'cycle';
    const clicks = release ? 1 : cycle ? 2 : 5;
    for (let i = 0; i < clicks; i++) {
      const at = t + i * 0.03;
      const src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.Q.value = 6;
      bp.frequency.value = (cycle ? 2600 : release ? 650 : 1800)
        * (0.92 + Math.random() * 0.16);
      const g = ctx.createGain();
      const peak = release ? 0.09 : cycle ? 0.035 : 0.055;
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(peak, at + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.03);
      src.connect(bp).connect(g).connect(this.master);
      src.start(at, Math.random() * 1.5); src.stop(at + 0.05);
    }
  }

  /** Drive44 w11 one-shot thock: sine body drop + noise click
   *  through a bandpass. Shared by shift clunk / parcel / landing
   *  so the three mechanical contacts share one render path. */
  private thock(gain: number, thudHz: number, clickHz: number,
      decay: number, pan = 0, delayS = 0): void {
    if (!this.ctx || !this.master || this.muted) return;
    const ctx = this.ctx, t = ctx.currentTime + delayS;
    const out = ctx.createStereoPanner();
    out.pan.value = Math.max(-0.65, Math.min(0.65, pan));
    out.connect(this.master);
    const osc = ctx.createOscillator(), og = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(thudHz, t);
    osc.frequency.exponentialRampToValueAtTime(thudHz * 0.55, t + decay);
    og.gain.setValueAtTime(0, t);
    og.gain.linearRampToValueAtTime(gain, t + 0.004);
    og.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    osc.connect(og).connect(out); osc.start(t); osc.stop(t + decay + 0.03);
    if (this.noiseBuf) {
      const src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.Q.value = 2.2; bp.frequency.value = clickHz;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(gain * 0.55, t + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, t + decay * 0.7);
      src.connect(bp).connect(g).connect(out);
      src.start(t, Math.random() * 1.5); src.stop(t + decay);
    }
  }

  /** Drive44 w11 gear-selector clunk (plan: shiftClunkPlan). */
  private shiftClunk(kind: VehicleId, kickdown: boolean): void {
    const plan = shiftClunkPlan(kind, kickdown, this.load);
    if (plan) this.thock(plan.gain, plan.thudHz, plan.clickHz,
      plan.decay);
  }

  /** Drive44 w11 suspension feed (main, per frame): SuspPose
   *  hitVel/hitWheel/airborne. Creak on the hitVel upward crossing
   *  (suspTrigger), landing thump on airborne->contact. On foot /
   *  pre-resume the state still advances so unmute/enter cannot
   *  replay a stale edge; rendering guards itself. */
  setSuspension(hitVel: number, hitWheel: number, airborne: boolean,
      dt: number): void {
    const hv = isFinite(hitVel) ? Math.max(0, hitVel) : 0;
    const step = isFinite(dt) ? Math.max(0, Math.min(dt, 0.1)) : 0;
    const now = this.ctx?.currentTime ?? 0;
    // Drive45 w09 audit: landing thump supersedes the creak/
    // bottom-out on the touchdown frame (both are ~70 Hz thocks;
    // stacked they summed to 0.445 pre-master), and no creak
    // while airborne — droop travel velocity is not a contact.
    // main already zeroes skid/rumble/wet airborne; this feed
    // was the one contact voice left ungated. prevHitVel still
    // advances below, so the suppressed edge cannot replay.
    const landing = !airborne && this.suspWasAir && this.kind
      ? landingPlan(this.kind, this.suspAirS, hv) : null;
    if (this.kind && !airborne && !landing
        && suspTrigger(this.prevHitVel, hv, now - this.lastCreakAt)) {
      const plan = suspCreakPlan(this.kind, hv);
      if (plan && this.ctx && !this.muted) {
        this.lastCreakAt = now;
        // Wheels FL FR RL RR: left corners pan left (skidPan sign).
        const pan = hitWheel === 0 || hitWheel === 2 ? -0.35
          : hitWheel === 1 || hitWheel === 3 ? 0.35 : 0;
        if (plan.bottom) this.thock(plan.gain, 68, 520, 0.2, pan);
        else this.creak(plan.gain, plan.hz, plan.decay, pan);
      }
    }
    this.prevHitVel = hv;
    if (airborne && this.kind) { this.suspAirS += step; }
    else {
      if (landing) this.thock(landing.gain, landing.thudHz, 420, 0.24);
      this.suspAirS = 0;
    }
    this.suspWasAir = airborne && !!this.kind;
  }

  /** Drive44 w11 leaf-spring/fork creak: pitched squeak gliding
   *  down through a narrow band + faint noise, panned to corner. */
  private creak(gain: number, hz: number, decay: number,
      pan: number): void {
    if (!this.ctx || !this.master || this.muted) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const out = ctx.createStereoPanner(); out.pan.value = pan;
    out.connect(this.master);
    const osc = ctx.createOscillator(), bp = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(hz * 1.25, t);
    osc.frequency.exponentialRampToValueAtTime(hz * 0.8, t + decay);
    bp.type = 'bandpass'; bp.Q.value = 4; bp.frequency.value = hz;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + decay * 0.3);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    osc.connect(bp).connect(g).connect(out);
    osc.start(t); osc.stop(t + decay + 0.03);
  }

  /** Drive44 w11 parcel cardboard contact (main: FSM grasp-closed
   *  / released). Fragile adds a contents rattle tick. */
  parcelThud(parcelKind: string, phase: 'grasp' | 'release'): void {
    const plan = parcelThudPlan(parcelKind, phase);
    this.thock(plan.gain, plan.thudHz, 780, plan.decay);
    if (plan.rattle)
      this.thock(plan.gain * 0.4, 210, 2400, 0.07, 0, 0.07);
  }

  /** Drive44 w11 canal-entry splash transient (plan:
   *  splashEntryPlan): broad noise burst sweeping down + a
   *  delayed droplet patter, over the continuous spray voice. */
  private splashEntry(gain: number, hz: number): void {
    if (!this.ctx || !this.master || this.muted || !this.noiseBuf)
      return;
    const ctx = this.ctx, t = ctx.currentTime;
    for (const [at, g0, f0, dur] of
        [[0, gain, hz, 0.42], [0.16, gain * 0.45, hz * 1.5, 0.3]] as const) {
      const src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.Q.value = 0.6;
      bp.frequency.setValueAtTime(f0, t + at);
      bp.frequency.exponentialRampToValueAtTime(f0 * 0.45, t + at + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t + at);
      g.gain.linearRampToValueAtTime(g0, t + at + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t + at + dur);
      src.connect(bp).connect(g).connect(this.master);
      src.start(t + at, Math.random() * 1.5); src.stop(t + at + dur + 0.03);
    }
  }

  /** Drive10 off-road rumble: level 0..1 (surface roughness x speed,
   *  computed by caller), rough 0..1 selects the filter corner —
   *  grass is a soft thrum, ploughed field a harsh clatter. */
  setRumble(level: number, rough: number, tyre = 0): void {
    // Drive24 W17 P0: store-only. This used to also write gain/filter,
    // overwriting update()'s speed-brightened filter (90+rough*260+
    // speed*2.2) every frame because main calls update() then
    // setRumble() — the speed term was dead code. update() is now the
    // sole writer of rumble/tyre params; values land next frame.
    this.rumbleLevel = clamp01(isFinite(level) ? level : 0);
    this.rumbleRough = clamp01(isFinite(rough) ? rough : 0);
    this.tyreLevel = clamp01(((isFinite(tyre) ? tyre : 0) - .45) / .55); // w17: muffle .45=dirt => roar 0 off tarmac
  }

  /** Drive36 w10 wet splash level 0..1 (max per-tyre spray/bow from
   *  main). Store-only like setRumble; update() writes the voice. */
  setWet(level: number): void {
    const next = clamp01(isFinite(level) ? level : 0);
    // Drive44 w11 entry transient on the dry->wet jump (road
    // speed from update()'s lastKmh; setWet is called after it).
    // Refractory + dry re-arm stop bank-edge spray oscillation
    // retriggering; state advances while muted/pre-resume.
    const plan = splashEntryPlan(this.wetLevel, next, this.lastKmh);
    const now = this.ctx?.currentTime ?? 0;
    if (plan && this.kind && now - this.lastSplashAt >= 1.2) {
      this.lastSplashAt = now;
      this.splashEntry(plan.gain, plan.hz);
    }
    this.wetLevel = next;
  }

  /** Overrun pop burst; rate/gain/band per kind from the plan
   *  (Drive61 wD; was one generic crackle for every petrol gaadi). */
  private crackle(strength: number, popGain = 0.1, popHz = 900): void {
    if (!this.ctx || !this.noiseBuf) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.Q.value = 1.4;
    bp.frequency.value = popHz * (0.8 + Math.random() * 0.5);
    const g = ctx.createGain();
    g.gain.setValueAtTime(popGain * (0.6 + 0.4 * strength), t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
    src.connect(bp).connect(g).connect(this.bus ?? this.master!);
    src.start(t, Math.random() * 1.5); src.stop(t + 0.07);
  }

  /** Drive9 sustained panel scrape (sideswipe / wall rub): harsh
   *  high band noise, level 0..1. Call every substep contact
   *  persists; update() decays it when calls stop. Drive25 W10-B:
   *  optional dist/pan spatialise it (18 m knee, same curve as
   *  collision.ts audioDistGain; pan -1 left .. +1 right, clamped
   *  .8). Defaults keep every existing caller byte-identical in
   *  behaviour. The loudest scrape owns the pan, so the player's
   *  own rub (dist 0) always wins over a distant NPC scrape. The
   *  pan node sits on the ducked bus (continuous voice, W17), NOT
   *  master. */
  scrape(level: number, dist = 0, pan = 0,
      material: ImpactMaterial = 'metal'): void {
    const d = isFinite(dist) ? Math.max(0, dist) : Infinity;
    const l = clamp01(isFinite(level) ? level : 0) / (1 + (d / 18) * (d / 18));
    if (l >= this.scrapeLevel) this.scrapeMaterial = material; // lane15 loudest owns timbre
    if (l >= this.scrapeLevel && this.scrapePan)
      this.scrapePan.pan.value = Math.max(-.8, Math.min(.8, isFinite(pan) ? pan : 0));
    this.scrapeLevel = Math.max(this.scrapeLevel, l);
  }

  /** Crash/thok: strength 0..1 from closing speed. Noise crunch through
   *  a falling bandpass + body thud + short metallic partials on hard
   *  hits. Rate-limited so grinding contacts don't machine-gun.
   *  Drive25 W10-B: optional dist/pan spatialise it (18 m knee =
   *  collision.ts audioDistGain; pan clamped .8; one-shot, so the
   *  pan node feeds master, not the ducked bus). The audibility
   *  threshold applies AFTER distance gain and BEFORE the
   *  rate-limit stamp, so an inaudible distant crash neither ducks
   *  the mix nor eats the player's own crash. B2 guard: within the
   *  90 ms rate-limit window a crash still sounds if it is
   *  materially stronger (>.25) than the last one — a mid-distance
   *  NPC crash (post-gain ~.2) no longer silently swallows the
   *  player's own hit 50 ms later; equal/weaker repeats stay
   *  rate-limited. Defaults: existing callers unchanged. */
  crash(strength: number, dist = 0, pan = 0,
      material: ImpactMaterial = 'metal'): void { // lane15
    if (!this.ctx || !this.master || this.muted) return;
    const d = isFinite(dist) ? Math.max(0, dist) : Infinity;
    const s = clamp01(isFinite(strength) ? strength : 0) / (1 + (d / 18) * (d / 18));
    if (s < 0.03) return;
    const t = this.ctx.currentTime;
    if (t - this.lastCrashAt < 0.09 && s <= this.lastCrashS + .25) return;
    this.lastCrashAt = t; this.lastCrashS = s;
    const plan = impactPlan(material, s); // lane15 material voice
    const peak = impactPeakScale(plan); // Drive93 summed-peak cap
    this.duck(plan.duck); // drive10: mix ducks under the hit
    const out = this.ctx.createStereoPanner();
    out.pan.value = Math.max(-.8, Math.min(.8, isFinite(pan) ? pan : 0));
    out.connect(this.master);
    // Body thud.
    const osc = this.ctx.createOscillator();
    const oGain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(plan.thudHz, t);
    osc.frequency.exponentialRampToValueAtTime(plan.thudEndHz, t + 0.22);
    oGain.gain.setValueAtTime(plan.thudGain * peak, t); // Drive93
    oGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
    osc.connect(oGain).connect(out);
    osc.start(t); osc.stop(t + 0.3);
    // Panel crunch.
    if (this.noiseBuf) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.Q.value = 0.8;
      bp.frequency.setValueAtTime(plan.crunchHz, t);
      bp.frequency.exponentialRampToValueAtTime(plan.crunchEndHz, t + 0.18 + s * 0.15);
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(plan.crunchGain * peak, t); // Drive93
      nGain.gain.exponentialRampToValueAtTime(0.0001, t + plan.crunchDecayS);
      src.connect(bp).connect(nGain).connect(out);
      src.start(t, Math.random() * 1.5);
      src.stop(t + 0.45);
    }
    // Metallic ring only when it's a real hit, not a parking tap.
    if (plan.ringGain > 0) for (const hz of [1240, 1870, 2630]) { // lane15 metal only
      const m = this.ctx.createOscillator();
      const mGain = this.ctx.createGain();
      m.type = 'square';
      m.frequency.value = hz * (0.94 + Math.random() * 0.12);
      mGain.gain.setValueAtTime(plan.ringGain * peak, t); // Drive93
      mGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      m.connect(mGain).connect(out);
      m.start(t); m.stop(t + 0.2);
    }
  }

  /** Drive10 impact duck: brief master dip so a hit punches through
   *  the engine instead of stacking on top of it. strength 0..1. */
  duck(strength: number): void {
    if (!this.ctx || !this.duckGain) return;
    const t = this.ctx.currentTime;
    const depth = 1 - Math.min(0.75, Math.max(0, strength) * 0.7);
    this.duckGain.gain.cancelScheduledValues(t);
    this.duckGain.gain.setValueAtTime(depth, t);
    this.duckGain.gain.setTargetAtTime(1, t + 0.05, 0.22);
  }

  /** Drive37 X09 footstep: heel strike -> toe roll (+ wet squelch/
   *  splash tail on mud/water), per-surface-kind spec from
   *  stepAudio.ts (14 kinds, was 5 borrowed voices), continuous
   *  speed gain, 3ms attack (was instant = click). `surface` accepts
   *  a SurfaceKind or legacy sound id; run kept for old callers. */
  footstep(surface: string, run = false, speed = run ? 4.2 : 1.6): void {
    if (!this.ctx || !this.master || this.muted || !this.noiseBuf) return;
    const t = this.ctx.currentTime;
    this.stepAlt = !this.stepAlt;
    const pan = this.ctx.createStereoPanner();
    pan.pan.value = this.stepAlt ? -0.18 : 0.18;
    pan.connect(this.master);
    const plan = varyStep(footstepSpec(surface), Math.random(), speed);
    for (const tr of plan.transients) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const f = this.ctx.createBiquadFilter();
      f.type = tr.filter; f.frequency.value = tr.freq; f.Q.value = tr.q;
      const g = this.ctx.createGain();
      const at = t + tr.delay;
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(tr.gain, at + .003);
      g.gain.exponentialRampToValueAtTime(0.0001, at + tr.decay);
      src.connect(f).connect(g).connect(pan);
      src.start(at, Math.random() * 1.5); src.stop(at + tr.decay + .03);
    }
    if (plan.thudGain > 0) { // heel body thump under the crunch
      const osc = this.ctx.createOscillator(), og = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(plan.thudHz, t);
      osc.frequency.exponentialRampToValueAtTime(plan.thudHz * .58, t + .08);
      og.gain.setValueAtTime(0, t);
      og.gain.linearRampToValueAtTime(plan.thudGain, t + .004);
      og.gain.exponentialRampToValueAtTime(0.0001, t + .09);
      osc.connect(og).connect(pan); osc.start(t); osc.stop(t + .11);
    }
  }

  /** Drive37 X09 animal footfall (hoof/paw) at world (x,z), emitted
   *  by animals.ts on leg-phase plant crossings as `step-<species>`.
   *  Spatialised + distance-muffled; global budget (min 45ms apart,
   *  max ~14/s sustained via leaky count) so a fleeing herd is a
   *  rumble of contacts, not 60 stacked one-shots. */
  animalStep(sp: string, x: number, z: number): void {
    const v = animalStepSpec(sp);
    if (!v || !this.ctx || !this.master || this.muted || !this.noiseBuf) return;
    const t = this.ctx.currentTime;
    const spz = spatialize(this.listener, x, z, v.knee, v.peak);
    if (spz.gain < AUDIBLE_FLOOR) return;
    if (!stepBudgetTry(this.stepBudget, t)) return;
    const ctx = this.ctx;
    const pan = ctx.createStereoPanner(); pan.pan.value = spz.pan;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = distanceLowpassHz(spz.dist);
    lp.connect(pan).connect(this.master);
    const vary = .9 + Math.random() * .2;
    const hit = (at: number, gain: number) => {
      const src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
      const f = ctx.createBiquadFilter();
      f.type = v.filter; f.frequency.value = v.freq * vary; f.Q.value = v.q;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(gain, at + .003);
      g.gain.exponentialRampToValueAtTime(0.0001, at + v.decay);
      src.connect(f).connect(g).connect(lp);
      src.start(at, Math.random() * 1.5); src.stop(at + v.decay + .03);
    };
    hit(t, spz.gain);
    if (v.clickDelay > 0) hit(t + v.clickDelay, spz.gain * v.clickGain);
    if (v.thudGain > 0) {
      const osc = ctx.createOscillator(), og = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(v.thudHz * vary, t);
      osc.frequency.exponentialRampToValueAtTime(v.thudHz * .6, t + .1);
      og.gain.setValueAtTime(0, t);
      og.gain.linearRampToValueAtTime(spz.gain / v.peak * v.thudGain, t + .005);
      og.gain.exponentialRampToValueAtTime(0.0001, t + .13);
      osc.connect(og).connect(lp); osc.start(t); osc.stop(t + .15);
    }
  }

  /** Drive30 w03 animal vocalisation at world (x,z), spatialised
   *  against the listener pose setListener() maintains. Unknown id,
   *  muted, or pre-resume = silent no-op (animals.ts fires regardless).
   *  Per-voice 0.4s rate limit: a honked goat herd must not stack
   *  five bleats into one clipped blast; different species may layer. */
  animal(id: string, x: number, z: number, seed = ''): void {
    if (id.startsWith('step-')) { this.animalStep(id.slice(5), x, z); return; }
    const v = ANIMAL_VOICES[id];
    if (!v || !this.ctx || !this.master || this.muted) return;
    const t = this.ctx.currentTime;
    if (t - (this.lastAnimalAt[id] ?? -1) < .4) return;
    const sp = spatialize(this.listener, x, z, v.knee, v.peak);
    if (sp.gain < AUDIBLE_FLOOR) return; // inaudible: don't eat the rate limit
    this.lastAnimalAt[id] = t;
    const ctx = this.ctx;
    const out = ctx.createGain();
    const pan = ctx.createStereoPanner();
    pan.pan.value = sp.pan;
    out.connect(pan).connect(this.master);
    const filt = ctx.createBiquadFilter();
    filt.type = v.filter; filt.frequency.value = v.filterHz; filt.Q.value = v.q;
    // X09 air absorption: far voices muffle, not just quieten.
    const air = ctx.createBiquadFilter();
    air.type = 'lowpass'; air.frequency.value = distanceLowpassHz(sp.dist);
    filt.connect(air).connect(out);
    // Drive43 per-individual pitch: voicePitchMul(seed) was defined
    // + tested since X09 but never called — every buffalo mooed at
    // identical pitch. Seed = animal id (buffalo-0...); per-call
    // jitter narrowed to +-3% so individuals stay recognisable.
    const pitch = (seed ? voicePitchMul(seed) : 1)
      * (.97 + Math.random() * .06);
    const mix = animalRenderMix(v); // Drive54 w07 normalised peak
    for (let pulse = 0; pulse < v.pulses; pulse++) {
      const at = t + pulse * (v.dur + .07);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(sp.gain, at + Math.min(.05, v.dur * .25));
      g.gain.setValueAtTime(sp.gain, at + v.dur * .55);
      g.gain.exponentialRampToValueAtTime(.0001, at + v.dur);
      // Drive54 w07 tremolo is a series multiplier (env +/- am,
      // env+am=1), not an LFO added to the envelope gain: depth
      // scales with the envelope, trough = 1-amDepth of peak,
      // and the tail can never phase-flip negative.
      if (v.amHz > 0) {
        const amGain = ctx.createGain(); amGain.gain.value = mix.env;
        g.connect(amGain).connect(filt);
        const lfo = ctx.createOscillator(), depth = ctx.createGain();
        lfo.type = 'sine'; lfo.frequency.value = v.amHz;
        depth.gain.value = mix.am;
        lfo.connect(depth).connect(amGain.gain);
        lfo.start(at); lfo.stop(at + v.dur + .03);
      } else g.connect(filt);
      const osc = ctx.createOscillator();
      osc.type = v.wave;
      // Neigh/yelp arc up first; moo/bleat/bark glide down.
      const arc = id === 'horse-neigh' || id === 'dog-yelp' || id === 'dog-whine';
      osc.frequency.setValueAtTime(v.f0 * pitch, at);
      if (arc) osc.frequency.exponentialRampToValueAtTime(v.f0 * pitch * 1.45, at + v.dur * .3);
      osc.frequency.exponentialRampToValueAtTime(v.f1 * pitch, at + v.dur);
      const oscGain = ctx.createGain();
      oscGain.gain.value = mix.osc;
      osc.connect(oscGain).connect(g);
      osc.start(at); osc.stop(at + v.dur + .03);
      // Drive43 low voices (cow/buffalo f0 64-118 Hz is under laptop
      // rolloff): 2nd/3rd partials carry the pitch, like engine harm.
      for (const [ratio, pg] of [[2, mix.harm2], [3, mix.harm3]] as const) {
        if (pg <= 0) continue;
        const h = ctx.createOscillator(), hg = ctx.createGain();
        h.type = v.wave; hg.gain.value = pg;
        h.frequency.setValueAtTime(v.f0 * pitch * ratio, at);
        h.frequency.exponentialRampToValueAtTime(v.f1 * pitch * ratio, at + v.dur);
        h.connect(hg).connect(g); h.start(at); h.stop(at + v.dur + .03);
      }
      if (v.noise > 0 && this.noiseBuf) {
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuf;
        const nGain = ctx.createGain();
        nGain.gain.value = mix.noise;
        src.connect(nGain).connect(g);
        src.start(at, Math.random() * 1.5); src.stop(at + v.dur + .03);
      }
    }
  }

  private hornBackVoices: { start: number; end: number; peak: number }[] = [];
  /** Drive10 traffic honk-back: distant, lowpassed, panned horn.
   *  Drive46 w10: overlapping answers share HORN_BACK_PEAK_CAP
   *  (see hornBackVol); non-overlapping answers are unaffected. */
  hornBack(kind: VehicleId, distM: number, panV: number, delayS = 0): void {
    if (!this.ctx || !this.master || this.muted) return;
    const now = this.ctx.currentTime;
    const t = now + (isFinite(delayS) ? Math.max(0, delayS) : 0);
    this.hornBackVoices = this.hornBackVoices.filter(v => v.end > now);
    const overlap = this.hornBackVoices
      .filter(v => v.start < t + 0.34 && t < v.end)
      .reduce((sum, v) => sum + v.peak, 0);
    const vol = hornBackVol(distM, overlap);
    if (vol <= 0) return;
    this.hornBackVoices.push({ start: t, end: t + 0.34, peak: 2 * vol });
    const [a, b] = PROFILES[kind].hornHz;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = Math.max(700, 3200 - distM * 55);
    const pan = this.ctx.createStereoPanner();
    pan.pan.value = Math.max(-0.8, Math.min(0.8, isFinite(panV) ? panV : 0));
    lp.connect(pan).connect(this.master);
    for (const hz of [a, b]) {
      const osc = this.ctx.createOscillator(), g = this.ctx.createGain();
      osc.type = kind === 'cycle' ? 'sine' : 'square';
      osc.frequency.value = hz;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.02);
      g.gain.setValueAtTime(vol, t + 0.22);
      g.gain.linearRampToValueAtTime(0, t + 0.34);
      osc.connect(g).connect(lp); osc.start(t); osc.stop(t + 0.38);
    }
  }

  /** Drive32 w28 passing-traffic engine voices (pan/doppler law in
   *  trafficAudio.ts). Call every frame with driver traffic poses +
   *  world velocities; listener velocity feeds doppler, exposure is
   *  the caller's own-engine masking law (1 on foot). No-op before
   *  resume(); runs while muted (out gain governs, state stays
   *  fresh for the unmute frame, cf. w18 ambience timers). */
  updateTraffic(sources: TrafficSource[], x: number, z: number,
                heading: number, lvx: number, lvz: number,
                exposure: number, dt: number): void {
    this.trafficVoices?.update(sources, { x, z, heading },
      lvx, lvz, exposure, dt);
  }

  // Ambience bed: pink-ish village hush + gusting wind-in-trees, loudest
  // on foot / at a standstill, ducked under engine+speed. Birds (koel,
  // crow, sparrow) scheduled sparsely, quieter from a moving gaadi.
  private updateAmbience(kind: VehicleId | null, kmh: number, dt: number): void {
    // Drive32 w18: run while muted too (out gain 0; bird() guards
    // itself) so ambT/birdT stay honest and unmute does not resume
    // mid-gust. Gain writes while muted are inaudible and keep the
    // bed at the right level for the unmute frame.
    if (!this.ctx || !this.ambGain) return;
    const t = this.ctx.currentTime;
    this.ambT += Math.max(0, dt);
    const exposure = ambienceExposure(kind, kmh, this.load,
      this.indoor, this.ambDuck); // w10 one law; lane13 walls/duck
    const gust = 0.65 + 0.35 * Math.sin(this.ambT * 0.37) * Math.sin(this.ambT * 0.11 + 1.7);
    this.ambGain.gain.setTargetAtTime(0.055 * exposure, t, 0.4);
    this.leafGain?.gain.setTargetAtTime(0.05 * exposure * gust, t, 0.5);
    this.leafFilter?.frequency.setTargetAtTime(650 + 450 * gust, t, 0.5);
    this.birdT -= Math.max(0, dt);
    if (this.birdT <= 0) {
      // Drive32 w18 dawn layer: main passes fogOn as dusk, so
      // subah ki dhundh is bird-heavy (interval up to 45% shorter)
      // and the soundscape crickets/owl gate opens with it.
      this.birdT = (3.5 + Math.random() * 8) * (1 - 0.45 * this.dusk);
      if (exposure > 0.25) this.bird(exposure);
    }
  }

  private bird(exposure: number): void {
    if (!this.ctx || !this.master || this.muted) return;
    const ctx = this.ctx, t = ctx.currentTime + 0.05;
    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.random() * 1.4 - 0.7;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 4200; // distance softens
    lp.connect(pan).connect(this.master);
    const vol = 0.05 * exposure;
    // Drive43: koel only. Crow/sparrow used to caw/chatter from a
    // random pan (possibly inside a house); they now call from the
    // real bird via birdCall() gated on birds.audibleBirds(). Koel
    // has no visible bird (birds.ts), so it stays the reserved
    // positionless layer.
    const roll = 0;
    if (roll < 0.4) {
      // Koel: rising two-note "ku-oo", second note higher, twice.
      for (const [dt0, base] of [[0, 620], [0.55, 680]] as const)
        for (const [dt1, f0, f1] of [[0, base, base * 1.28], [0.24, base * 1.32, base * 1.72]] as const) {
          const o = ctx.createOscillator(), g = ctx.createGain();
          o.type = 'sine';
          o.frequency.setValueAtTime(f0, t + dt0 + dt1);
          o.frequency.exponentialRampToValueAtTime(f1, t + dt0 + dt1 + 0.18);
          g.gain.setValueAtTime(0, t + dt0 + dt1);
          g.gain.linearRampToValueAtTime(vol, t + dt0 + dt1 + 0.04);
          g.gain.exponentialRampToValueAtTime(0.0001, t + dt0 + dt1 + 0.22);
          o.connect(g).connect(lp); o.start(t + dt0 + dt1); o.stop(t + dt0 + dt1 + 0.26);
        }
    } else if (roll < 0.65) {
      // Crow: harsh descending caw x2 (saw through narrow band).
      for (const dt0 of [0, 0.38]) {
        const o = ctx.createOscillator(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(980, t + dt0);
        o.frequency.exponentialRampToValueAtTime(620, t + dt0 + 0.16);
        bp.type = 'bandpass'; bp.frequency.value = 1400; bp.Q.value = 2.2;
        g.gain.setValueAtTime(vol * 0.9, t + dt0);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dt0 + 0.2);
        o.connect(bp).connect(g).connect(lp); o.start(t + dt0); o.stop(t + dt0 + 0.24);
      }
    } else {
      // Sparrow/maina chatter: 3-5 short high chirps.
      const n = 3 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i++) {
        const o = ctx.createOscillator(), g = ctx.createGain();
        const at = t + i * (0.11 + Math.random() * 0.05);
        const f0 = 2900 + Math.random() * 900;
        o.type = 'sine';
        o.frequency.setValueAtTime(f0, at);
        o.frequency.exponentialRampToValueAtTime(f0 * 0.72, at + 0.06);
        g.gain.setValueAtTime(vol * 0.7, at);
        g.gain.exponentialRampToValueAtTime(0.0001, at + 0.075);
        o.connect(g).connect(lp); o.start(at); o.stop(at + 0.09);
      }
    }
  }

  /** Drive43 real-bird call at world (x,z): species voice from the
   *  actual bird main polled via birds.audibleBirds() — chicken
   *  cluck (occasional rooster crow), peacock cry, parakeet
   *  screech, crow caw, sparrow chatter, pigeon coo; egret silent.
   *  Spatialised + air-muffled like animal voices. */
  birdCall(species: string, x: number, z: number): void {
    if (!this.ctx || !this.master || this.muted || species === 'egret')
      return;
    const knee = species === 'peacock' ? 30 : 20;
    const peak = species === 'peacock' ? 0.09
      : species === 'chicken' ? 0.07 : 0.055;
    const sp = spatialize(this.listener, x, z, knee, peak);
    if (sp.gain < AUDIBLE_FLOOR) return;
    const ctx = this.ctx, t = ctx.currentTime + 0.03;
    const vol = sp.gain * (1 - 0.65 * this.indoor)
      * this.ambDuck; // lane13: real birds muffle through walls too
    const pan = ctx.createStereoPanner(); pan.pan.value = sp.pan;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = distanceLowpassHz(sp.dist);
    lp.connect(pan).connect(this.master);
    const tone = (hz: number, to: number, at: number, dur: number,
        g: number, type: OscillatorType = 'sine') => {
      const o = ctx.createOscillator(), og = ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(hz, t + at);
      o.frequency.exponentialRampToValueAtTime(Math.max(40, to), t + at + dur);
      og.gain.setValueAtTime(0, t + at);
      og.gain.linearRampToValueAtTime(g, t + at + 0.02);
      og.gain.exponentialRampToValueAtTime(0.0001, t + at + dur);
      o.connect(og).connect(lp); o.start(t + at); o.stop(t + at + dur + 0.03);
    };
    const jit = 0.94 + Math.random() * 0.12;
    switch (species) {
      case 'chicken':
        if (Math.random() < 0.18) { // rooster crow: rising-falling arc
          tone(720 * jit, 1180 * jit, 0, 0.28, vol, 'sawtooth');
          tone(1180 * jit, 760 * jit, 0.3, 0.42, vol, 'sawtooth');
        } else for (let i = 0; i < 3; i++) // cluck-cluck-cluck
          tone(620 * jit, 380 * jit, i * 0.16, 0.09, vol * 0.8, 'square');
        break;
      case 'peacock': // may-awe x2 (was fixed-anchor soundscape cry)
        for (const dt0 of [0, 0.65]) {
          tone(1500 * jit, 1150 * jit, dt0, 0.22, vol * 0.8, 'sawtooth');
          tone(1250 * jit, 820 * jit, dt0 + 0.24, 0.34, vol, 'sawtooth');
        } break;
      case 'parakeet': // harsh descending screech x2
        for (const dt0 of [0, 0.22])
          tone(3400 * jit, 2100 * jit, dt0, 0.14, vol * 0.7, 'sawtooth');
        break;
      case 'crow':
        for (const dt0 of [0, 0.38])
          tone(980 * jit, 620 * jit, dt0, 0.18, vol * 0.9, 'sawtooth');
        break;
      case 'pigeon': // soft coo
        tone(320 * jit, 260 * jit, 0, 0.3, vol * 0.7);
        tone(300 * jit, 250 * jit, 0.38, 0.26, vol * 0.55);
        break;
      default: { // sparrow chatter
        const n = 3 + Math.floor(Math.random() * 3);
        for (let i = 0; i < n; i++) {
          const f0 = (2900 + Math.random() * 900) * jit;
          tone(f0, f0 * 0.72, i * 0.12, 0.07, vol * 0.7);
        } }
    }
  }

  /** Drive43 scatter wing-flutter (birds onScatter): band noise
   *  AM'd at wingbeat rate, gain by flock size, at the scatter
   *  point. Chickens/peacocks heavier + slower than sparrows. */
  scatterFlutter(species: string, count: number, x: number, z: number): void {
    if (!this.ctx || !this.master || this.muted || !this.noiseBuf) return;
    const sp = spatialize(this.listener, x, z, 18,
      Math.min(0.14, 0.05 + count * 0.015));
    if (sp.gain < AUDIBLE_FLOOR) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const heavy = species === 'chicken' || species === 'peacock';
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
    src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.Q.value = 0.7;
    bp.frequency.value = heavy ? 900 : 1600;
    const g = ctx.createGain();
    const dur = heavy ? 0.9 : 0.65;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(sp.gain, t + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const lfo = ctx.createOscillator(), depth = ctx.createGain();
    lfo.type = 'sine'; lfo.frequency.value = heavy ? 8 : 12;
    depth.gain.value = sp.gain * 0.45;
    lfo.connect(depth).connect(g.gain);
    const pan = ctx.createStereoPanner(); pan.pan.value = sp.pan;
    src.connect(bp).connect(g).connect(pan).connect(this.master);
    src.start(t, Math.random() * 1.5); src.stop(t + dur + 0.05);
    lfo.start(t); lfo.stop(t + dur + 0.05);
    if (species === 'chicken') this.birdCall('chicken', x, z); // alarm cluck
  }

  /** Drive25 W26 pickup/delivery jingle: 3 rising sines, pitch lifts
   *  with streak (0 = pickup). Same ctx/muted guard as shove(). */
  reward(streak: number): void {
    if (!this.ctx || !this.master || this.muted) return;
    const t = this.ctx.currentTime, lift = Math.min(5, Math.max(0, streak)) * 40;
    [660, 880, 1175].forEach((hz, i) => {
      const osc = this.ctx!.createOscillator(), g = this.ctx!.createGain();
      osc.type = 'sine'; osc.frequency.value = hz + lift;
      const at = t + i * .09;
      g.gain.setValueAtTime(.0001, at);
      g.gain.exponentialRampToValueAtTime(.16, at + .015);
      g.gain.exponentialRampToValueAtTime(.0001, at + .28);
      osc.connect(g).connect(this.master!);
      osc.start(at); osc.stop(at + .3);
    });
  }

  /** Shove/hijack thud: pitch-dropping sine + lowpassed noise burst. */
  shove(): void {
    if (!this.ctx || !this.master || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(130, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.16);
    gain.gain.setValueAtTime(0.5, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    osc.connect(gain).connect(this.master);
    osc.start(t);
    osc.stop(t + 0.22);

    if (this.noiseBuf) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 500;
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.28, t);
      nGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
      src.connect(filter).connect(nGain).connect(this.master);
      src.start(t, Math.random() * 1.5);
      src.stop(t + 0.16);
    }
  }

  private build(): void {
    const ctx = new AudioContext();
    this.ctx = ctx;

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 8;
    comp.connect(ctx.destination);
    // Drive28 B58: out = calibrated master x settings; master = SFX
    // bus at settings.sfx; music bus joins at out (see field note).
    this.out = ctx.createGain();
    this.out.gain.value = this.muted ? 0 : MASTER_GAIN * this.settings.master;
    this.out.connect(comp);
    this.master = ctx.createGain();
    this.master.gain.value = this.settings.sfx;
    this.master.connect(this.out);
    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = this.settings.music;
    this.musicBus.connect(this.out);
    // Drive24 W17 P0 bus split: continuous voices -> bus -> duck ->
    // master; one-shots (crash/horn/footstep/bird/shove) -> master
    // directly. Before, master -> duck -> comp ducked EVERYTHING, so
    // crash() attenuated its own transient ~66% at full strength.
    this.bus = ctx.createGain();
    this.duckGain = ctx.createGain();
    this.bus.connect(this.duckGain).connect(this.master);
    // Drive32 w18: placed ambience joins the ducked bus (it was on
    // master, so tubewell/canal/bell rode OVER a crash while the
    // generic amb/leaf bed ducked under it). Voice-blip/handpump
    // duck briefly under a hit too: the hit punches through, as
    // intended. Stings stay on musicBus, unducked.
    this.soundscape = new VillageSoundscape(ctx, this.bus, this.musicBus);

    // Shared white-noise buffer (2 s), looped by every noise voice.
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
    const noise = (): AudioBufferSourceNode => {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      // Drive24 W17: random loop offset per voice. All 8 looped voices
      // shared one buffer started in phase = correlated hiss/comb
      // colouration when wind+skid+rumble stack in a dirt drift.
      src.start(0, Math.random() * 2);
      return src;
    };

    // Engine: osc + sub -> filter -> putter AM -> engineGain -> master.
    this.osc = ctx.createOscillator();
    this.fundGain = ctx.createGain(); // Drive57 w08 (was unity stack)
    this.fundGain.gain.value = 0;
    this.sub = ctx.createOscillator();
    this.subGain = ctx.createGain();
    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.Q.value = 1.1;
    this.putterGain = ctx.createGain();
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    this.osc.connect(this.fundGain).connect(this.engineFilter); // w08
    this.sub.connect(this.subGain).connect(this.engineFilter);
    // Drive24 W17 harmonic partials + 35 Hz highpass so inaudible sub
    // energy stops pumping the compressor on laptop speakers.
    this.harmOsc = [ctx.createOscillator(), ctx.createOscillator()];
    this.harmGain = [ctx.createGain(), ctx.createGain()];
    for (let i = 0; i < 2; i++) {
      this.harmGain[i].gain.value = 0;
      this.harmOsc[i].connect(this.harmGain[i]).connect(this.engineFilter);
      this.harmOsc[i].start();
    }
    const engineHp = ctx.createBiquadFilter();
    engineHp.type = 'highpass'; engineHp.frequency.value = 35; engineHp.Q.value = 0.5;
    this.engineFilter.connect(this.putterGain).connect(engineHp)
      .connect(this.engineGain).connect(this.bus);
    this.osc.start();
    this.sub.start();

    // Putter LFO modulates putterGain.gain around its base value.
    this.putterLfo = ctx.createOscillator();
    this.putterLfo.type = 'sine';
    this.putterDepth = ctx.createGain();
    this.putterDepth.gain.value = 0;
    this.putterLfo.connect(this.putterDepth).connect(this.putterGain.gain);
    this.putterLfo.start();

    // Exhaust noise.
    this.exhaustFilter = ctx.createBiquadFilter();
    this.exhaustFilter.type = 'bandpass';
    this.exhaustFilter.Q.value = 0.7;
    this.exhaustGain = ctx.createGain();
    this.exhaustGain.gain.value = 0;
    noise().connect(this.exhaustFilter).connect(this.exhaustGain).connect(this.bus);
    for (let i = 0; i < 2; i++) { // Drive183 fixed formant bands
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass'; f.Q.value = 2.5; f.frequency.value = 160;
      const g = ctx.createGain(); g.gain.value = 0;
      noise().connect(f).connect(g).connect(this.bus);
      this.formantFilter.push(f); this.formantGain.push(g);
    }

    // Drive61 wD: lope AM (half firing rate into putterGain),
    // intake bark band, turbo whistle sine. Gains start 0 and are
    // plan-driven in update(); peak counted in plan.peakBound.
    this.lopeLfo = ctx.createOscillator();
    this.lopeLfo.type = 'sine';
    this.lopeDepth = ctx.createGain();
    this.lopeDepth.gain.value = 0;
    this.lopeLfo.connect(this.lopeDepth).connect(this.putterGain.gain);
    this.lopeLfo.start();
    this.intakeFilter = ctx.createBiquadFilter();
    this.intakeFilter.type = 'bandpass';
    this.intakeFilter.Q.value = 0.9;
    this.intakeFilter.frequency.value = 900;
    this.intakeGain = ctx.createGain();
    this.intakeGain.gain.value = 0;
    noise().connect(this.intakeFilter).connect(this.intakeGain).connect(this.bus);
    this.turboOsc = ctx.createOscillator();
    this.turboOsc.type = 'sine';
    this.turboOsc.frequency.value = 3000;
    this.turboGain = ctx.createGain();
    this.turboGain.gain.value = 0;
    this.turboOsc.connect(this.turboGain).connect(this.bus);
    this.turboOsc.start();

    // Wind/tyre noise.
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.Q.value = 0.5;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    noise().connect(this.windFilter).connect(this.windGain).connect(this.bus);

    // Drive24 W17 tyre roar voice (gain/filter driven in update()).
    this.tyreFilter = ctx.createBiquadFilter();
    this.tyreFilter.type = 'bandpass';
    this.tyreFilter.Q.value = 0.6;
    this.tyreFilter.frequency.value = 1000;
    this.tyreGain = ctx.createGain();
    this.tyreGain.gain.value = 0;
    noise().connect(this.tyreFilter).connect(this.tyreGain).connect(this.bus);

    // Drive36 w10 wet splash: band noise on the ducked bus.
    this.wetFilter = ctx.createBiquadFilter();
    this.wetFilter.type = 'bandpass'; this.wetFilter.Q.value = 0.7;
    this.wetFilter.frequency.value = 1200;
    this.wetGain = ctx.createGain();
    this.wetGain.gain.value = 0;
    noise().connect(this.wetFilter).connect(this.wetGain).connect(this.bus);

    // Cycle chain: high metallic band, through the putter AM for
    // freewheel ticking (engineGain is 0 on the cycle, so route chain
    // via putterGain into its own gain, not through engineGain).
    this.chainFilter = ctx.createBiquadFilter();
    this.chainFilter.type = 'bandpass';
    this.chainFilter.Q.value = 2.5;
    this.chainGain = ctx.createGain();
    this.chainGain.gain.value = 0;
    this.chainAm = ctx.createGain();
    noise().connect(this.chainFilter).connect(this.chainAm).connect(this.chainGain).connect(this.bus);
    // Share the LFO: second depth tap into chainAm.gain.
    this.chainDepth = ctx.createGain();
    this.chainDepth.gain.value = 0;
    this.putterLfo.connect(this.chainDepth).connect(this.chainAm.gain);

    // Tyre skid: narrow band noise, gain driven by setSkid() per frame.
    // Drive43: + stick-slip tonal partials (hz, hz*2.02, flutter AM
    // 27 Hz) + gravel crunch band, all through a stereo pan fed by
    // per-tyre slip centroid — front-plough vs rear drift vs brake
    // lock no longer one identical mono hiss.
    this.skidFilter = ctx.createBiquadFilter();
    this.skidFilter.type = 'bandpass';
    this.skidFilter.Q.value = 2.2;
    this.skidFilter.frequency.value = 900;
    this.skidGain = ctx.createGain();
    this.skidGain.gain.value = Math.pow(this.skidLevel, 1.35) * 0.48; // Drive24: match runtime formula (was stale *0.16)
    this.skidPan = ctx.createStereoPanner();
    this.skidPan.connect(this.bus);
    this.scratchVoice = new TyreScratchVoice(ctx, this.bus); // Drive61 wC
    noise().connect(this.skidFilter).connect(this.skidGain).connect(this.skidPan);
    this.skidToneGain = ctx.createGain();
    this.skidToneGain.gain.value = 0;
    this.skidToneGain.connect(this.skidPan);
    this.skidToneOsc = [ctx.createOscillator(), ctx.createOscillator()];
    for (let i = 0; i < 2; i++) {
      const og = ctx.createGain();
      // Drive56 w02: partials normalised to sum 1 (was 1 + 0.45).
      og.gain.value = skidToneRenderMix(0, 0).partials[i];
      this.skidToneOsc[i].type = 'triangle';
      this.skidToneOsc[i].frequency.value = 900 * (i === 0 ? 1 : 2.02);
      this.skidToneOsc[i].connect(og).connect(this.skidToneGain);
      this.skidToneOsc[i].start();
    }
    const flutter = ctx.createOscillator();
    flutter.type = 'sine'; flutter.frequency.value = 27;
    this.skidFlutterDepth = ctx.createGain();
    this.skidFlutterDepth.gain.value = 0;
    flutter.connect(this.skidFlutterDepth).connect(this.skidToneGain.gain);
    flutter.start();
    const crunchFilter = ctx.createBiquadFilter();
    crunchFilter.type = 'bandpass'; crunchFilter.Q.value = 0.6;
    crunchFilter.frequency.value = 3200; // gravel spray band
    this.skidCrunchGain = ctx.createGain();
    this.skidCrunchGain.gain.value = 0;
    noise().connect(crunchFilter).connect(this.skidCrunchGain)
      .connect(this.skidPan);
    // Drive43 brake pad/drum squeal osc (gain/freq in update()).
    this.brakeOsc = ctx.createOscillator();
    this.brakeOsc.type = 'sine'; this.brakeOsc.frequency.value = 3000;
    this.brakeGain = ctx.createGain(); this.brakeGain.gain.value = 0;
    this.brakeOsc.connect(this.brakeGain).connect(this.bus);
    this.brakeOsc.start();

    // Surface rumble: lowpassed noise (tyre carcass / loose ground).
    this.rumbleFilter = ctx.createBiquadFilter();
    this.rumbleFilter.type = 'lowpass';
    this.rumbleFilter.Q.value = 0.9;
    this.rumbleFilter.frequency.value = 160;
    this.rumbleGain = ctx.createGain();
    this.rumbleGain.gain.value = this.rumbleLevel * 0.22;
    noise().connect(this.rumbleFilter).connect(this.rumbleGain).connect(this.bus);

    // Drive32 w18 reverse-gear whine: triangle, gain/freq in update().
    this.revOsc = ctx.createOscillator();
    this.revOsc.type = 'triangle';
    this.revOsc.frequency.value = 520;
    this.revGain = ctx.createGain();
    this.revGain.gain.value = 0;
    this.revOsc.connect(this.revGain).connect(this.bus);
    this.revOsc.start();

    // Panel scrape: harsh high band, gain driven by scrape()/update().
    this.scrapeFilter = ctx.createBiquadFilter();
    this.scrapeFilter.type = 'bandpass';
    this.scrapeFilter.Q.value = 1.1;
    this.scrapeFilter.frequency.value = 1900;
    this.scrapeGain = ctx.createGain();
    this.scrapeGain.gain.value = 0;
    noise().connect(this.scrapeFilter).connect(this.scrapeGain)
      .connect(this.scrapePan = ctx.createStereoPanner()).connect(this.bus); // W10-B: pan on ducked bus

    // Drive10 ambience: village hush = noise through steep lowpass
    // (pink-ish), wind-in-trees = gusting bandpass. Gains driven by
    // updateAmbience(); start silent so spawn is never blasted.
    const ambFilter = ctx.createBiquadFilter();
    ambFilter.type = 'lowpass'; ambFilter.frequency.value = 380; ambFilter.Q.value = 0.4;
    this.ambGain = ctx.createGain(); this.ambGain.gain.value = 0;
    noise().connect(ambFilter).connect(this.ambGain).connect(this.bus);
    this.leafFilter = ctx.createBiquadFilter();
    this.leafFilter.type = 'bandpass'; this.leafFilter.frequency.value = 800; this.leafFilter.Q.value = 0.45;
    this.leafGain = ctx.createGain(); this.leafGain.gain.value = 0;
    noise().connect(this.leafFilter).connect(this.leafGain).connect(this.bus);

    // Drive32 w28 passing-traffic voices on the ducked continuous
    // bus (a crash ducks them with engine/wind/ambience).
    this.trafficVoices = new TrafficEngineVoices(ctx, this.bus, buf);
  }
}
