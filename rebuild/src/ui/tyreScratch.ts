// Drive61 wC: procedural tyre screech/scratch voice.
//
// Drop-in target: rebuild/src/ui/tyreScratch.ts (no imports; the
// pure mapping is unit-tested in tyreScratch.test.ts, the WebAudio
// renderer is verified by ear in real Chrome, never headless).
//
// Why a new voice instead of retuning setSkid(): Drive58's skid is
// ONE scalar level (max of lat/brake/launch/handbrake/burnout
// terms in main.ts) through one bandpass + tone pair. That scalar
// has already thrown away the three things that make a tyre sound
// real: WHICH slip (lateral angle vs longitudinal lock vs driven
// wheelspin), HOW HARD the tyre is loaded (wheelLoadsS exists in
// main, audio never sees it), and WHAT it is sliding on beyond a
// single muffle number (mud currently reads as "very muffled
// tarmac", so it faintly howls instead of squelching). This module
// takes slip angle x load x surface per tyre and returns a full
// voice plan; modes crossfade by weight, never hard-switch, so
// drift -> handbrake lock -> burnout morphs without a click or a
// timbre jump.
//
// Mode signatures (the distinctions a driver hears):
//  - drift:     pitch RISES with slip angle to the tyre peak
//               (~14deg), then droops and broadens (Q falls) in a
//               deep slide — past the peak the contact patch is
//               fully sliding, so the howl turns to scrub.
//  - burnout:   pitch rides WHEELSPIN, not ground speed (it
//               screeches at standstill), broader band, more
//               broadband scratch, faster flutter, slower attack
//               (spin-up) and longest release (smoke keeps
//               scrubbing as the wheel hooks up).
//  - brakeLock: pitch FALLS with road speed (descending howl into
//               the stop, silent at crawl), thinnest/highest Q,
//               strongest stick-slip tone; with ABS pulse the
//               flutter drops to judder rate and deepens.
//
// Surface signatures:
//  - tarmac: full howl, tone partials, 6.5 kHz ceiling.
//  - dirt:   howl mostly gone, energy moves to broadband gravel
//            scratch, pitch/Q down, 3.2 kHz ceiling.
//  - mud:    no tone at all; low squelch band + slow deep churn
//            AM, 1.5 kHz ceiling. Mud never howls.
//
// No harsh loop: the renderer runs TWO decorrelated noise sources
// (different playback rates, random loop offsets, 4 s pinkish
// buffer) under slow random-walk wander LFOs on filter frequency
// (+-4%) and scratch gain (+-8%), so no loop period is audible;
// a lowpass ceiling per surface plus gentle tanh saturation keep
// the top end from turning to hiss. Total planned peak
// (scratch + tone + squelch) is capped by construction <= 0.60
// pre-master, in line with Drive56's skid bound.

export type ScratchSurface = 'tarmac' | 'dirt' | 'mud';
export type ScratchMode = 'none' | 'drift' | 'burnout' | 'brakeLock';

/** Map a world/height.ts SurfaceKind (or its `sound` field) onto
 *  the three scratch timbres. Unknown kinds read as dirt — the
 *  safe middle: a wrong guess crunches, it never howls. */
export function scratchSurfaceOf(kind: string): ScratchSurface {
  switch (kind) {
    case 'pucca': case 'tarmac': return 'tarmac';
    case 'mud': case 'water': case 'ford': case 'johad':
    case 'crop': case 'ploughed': case 'field': return 'mud';
    default: return 'dirt'; // kharanja/kachcha/patri/bund/grass/
    // sand/rocky and anything unrecognised
  }
}

export interface TyreScratchInput {
  /** Per-tyre slip angle, degrees (vehicles.wheelAlphaDeg[i]). */
  slipAngleDeg: number;
  /** Per-tyre longitudinal slip magnitude 0..~1
   *  (vehicles.wheelLongSlip[i]). */
  longSlip: number;
  /** Per-tyre vertical load, 1 = static nominal (main
   *  wheelLoadsS[i]); 0 = airborne/unloaded = silent. */
  loadRatio: number;
  surface: ScratchSurface;
  /** Ground speed, km/h (unsigned). */
  speedKmh: number;
  /** Stationary/rolling burnout intensity 0..1
   *  (readout.burnout, Drive58 w04). */
  burnout?: number;
  /** Service-brake pedal 0..1 (readout.brakePedal). */
  brakePedal?: number;
  handbrake?: boolean;
  throttle?: number;
  /** Contact-patch slip speed m/s if the caller knows it; else
   *  derived from speed x sin(alpha) / wheelspin / lock slide. */
  slipSpeedMs?: number;
  /** ABS pulse magnitude 0..1 (v.absPulse). */
  absPulse?: number;
  /** Drive64 lane17: this gaadi's locked-wheel long-slip
   *  (audio.LOCK_SLIP[kind], Drive43 measured). Lock energy is
   *  normalised by it — the old absolute ramp(.28,.78) re-broke
   *  Drive43 when this voice replaced setSkid: a locked tractor
   *  (lock slip .41) planned gain .010 vs pickup .493, scooter
   *  (.51) .072 — locked-axle screech dead/faint on exactly the
   *  gaadis Drive43 fixed. Absent/invalid = .75 pickup anchor. */
  lockSlip?: number;
  /** Drive68 lane13: body slip angle beta, degrees (main
   *  |v.slip| in deg). Absent = legacy alpha-only. Supplied, it
   *  separates a real slide (alpha+beta) from full-lock crawl
   *  geometry (alpha 10-16deg, beta <1-3.6deg, measured) which
   *  screeched at gain ~0.05 sustained in a U-turn. */
  betaDeg?: number;
  /** Drive68 lane13: current gear (readout.gear). Launch spin
   *  is a 1st-gear event; absent = legacy low-speed derivation. */
  gear?: number;
}

export interface TyreScratchParams {
  mode: ScratchMode;
  /** Crossfade weights, sum to 1 when audible, all 0 when none. */
  weights: { drift: number; burnout: number; brakeLock: number };
  /** 0..1 slip energy after angle/speed/load gating. */
  intensity: number;
  /** Total planned peak = scratch + tone + squelch, <= 0.60. */
  gain: number;
  /** Stick-slip centre frequency, Hz. */
  hz: number;
  q: number;
  /** Broadband scratch-noise gain (the "shhh-krr" body). */
  scratchGain: number;
  /** Stick-slip tonal partials gain (peak, flutter included). */
  toneGain: number;
  /** Low mud/wet squelch band gain. */
  squelchGain: number;
  squelchHz: number;
  /** Lowpass ceiling that keeps the voice from hissing. */
  ceilingHz: number;
  flutterHz: number;
  /** Flutter AM depth as a fraction of toneGain, 0..0.5. */
  flutterDepth: number;
  /** Gain envelope time constants, seconds. */
  attackTau: number;
  releaseTau: number;
  /** Pitch/Q smoothing time constant, seconds. */
  pitchTau: number;
}

const clamp01 = (x: number): number =>
  isFinite(x) ? Math.max(0, Math.min(1, x)) : 0;
const ramp01 = (x: number, a: number, b: number): number =>
  clamp01((x - a) / (b - a));
const smooth = (x: number): number => x * x * (3 - 2 * x);

interface SurfaceVoice {
  gain: number; hz: number; q: number; tone: number;
  scratch: number; squelch: number; ceilingHz: number;
}
const SURFACE: Record<ScratchSurface, SurfaceVoice> = {
  tarmac: { gain: 1, hz: 1, q: 1, tone: 1, scratch: 1,
    squelch: 0, ceilingHz: 6500 },
  dirt: { gain: 0.58, hz: 0.62, q: 0.45, tone: 0.12,
    scratch: 1.2, squelch: 0.1, ceilingHz: 3200 },
  mud: { gain: 0.34, hz: 0.44, q: 0.3, tone: 0,
    scratch: 0.75, squelch: 0.85, ceilingHz: 1500 },
};

const NONE: TyreScratchParams = {
  mode: 'none', weights: { drift: 0, burnout: 0, brakeLock: 0 },
  intensity: 0, gain: 0, hz: 800, q: 2, scratchGain: 0,
  toneGain: 0, squelchGain: 0, squelchHz: 320, ceilingHz: 6500,
  flutterHz: 24, flutterDepth: 0, attackTau: 0.02,
  releaseTau: 0.14, pitchTau: 0.045,
};

/** Pure parameter mapping: slip angle x load x surface (+ mode
 *  hints) -> voice plan. NaN-safe; every output finite. */
export function tyreScratchParams(
    input: TyreScratchInput): TyreScratchParams {
  const surf = SURFACE[input.surface] ?? SURFACE.dirt;
  const load = isFinite(input.loadRatio) ? input.loadRatio : 1;
  // An unloaded/airborne tyre cannot screech, however big the
  // slip angle looks in the air.
  if (load <= 0.02) return { ...NONE, ceilingHz: surf.ceilingHz };
  const alpha = Math.abs(isFinite(input.slipAngleDeg)
    ? input.slipAngleDeg : 0);
  const long = clamp01(Math.abs(isFinite(input.longSlip)
    ? input.longSlip : 0));
  const kmh = Math.abs(isFinite(input.speedKmh) ? input.speedKmh : 0);
  const burn = clamp01(input.burnout ?? 0);
  const pedal = clamp01(input.brakePedal ?? 0);
  const abs = clamp01(Math.abs(input.absPulse ?? 0));

  // --- raw mode energies -------------------------------------------
  // Lateral: onset past ~6deg (below the tyre peak a cornering
  // tyre is quiet), full at the ~14deg peak. Speed floor keeps a
  // gali U-turn slide faintly audible, never a full howl.
  const lat = smooth(ramp01(alpha, 6, 14));
  // lane13 beta gate: floor 0.25 keeps front-plough scrub faint
  // (alpha 7-10, beta ~2) and crawl scrub a whisper; a true
  // drift (beta >8) is untouched.
  const betaGate = isFinite(input.betaDeg ?? NaN)
    ? 0.25 + 0.75 * ramp01(Math.abs(input.betaDeg as number), 3, 8)
    : 1;
  const driftRaw = lat * betaGate
    * (0.25 + 0.75 * ramp01(kmh, 5, 25));
  // Longitudinal lock: needs a brake demand (pedal or handbrake)
  // so launch wheelspin/cornering long-slip never reads as lock,
  // and fades out as the vehicle stops — a locked tyre at crawl
  // is silent, which is the descending-howl signature.
  const brakeDemand = Math.max(ramp01(pedal, 0.3, 0.6),
    input.handbrake ? 1 : 0);
  // Drive64 lane17: normalise by the gaadi's locked slip with
  // the Drive43 handbrake/brake-lock calibration (onset 60% of
  // locked, full 98%), so a locked axle is the same audible
  // event on every gaadi; slip-speed below still uses raw long,
  // so a slow tractor lock stays quieter than a fast pickup one.
  const lockRef = isFinite(input.lockSlip ?? NaN)
    && (input.lockSlip as number) > 0.05
    && (input.lockSlip as number) <= 1
    ? (input.lockSlip as number) : 0.75;
  const lockRaw = smooth(ramp01(long / lockRef, 0.60, 0.98))
    * brakeDemand * ramp01(kmh, 3, 16);
  // Burnout: explicit readout term; fallback derivation for a
  // driven wheel spinning under throttle (launch chirp / mud
  // extraction). Drive67 lane14: the old kmh<14 hard gate cut
  // the chirp dead mid-launch — measured pickup WOT aggregate
  // gain .264 @11 km/h (long .73) -> 0 @14 (long .70, still
  // spinning; audio.launchChirp's envelope runs to 28 km/h).
  // Fade the derived term out 14->28 km/h instead, so the tyre
  // audibly hooks up; >=28 stays silent, so sustained gear-2+
  // drive slip (pickup long .48-.62 @27-38) never howls.
  const gearOk = !isFinite(input.gear ?? NaN) || input.gear === 1; // Drive68 lane13
  const spin = (input.throttle ?? 0) > 0.5 && brakeDemand === 0 && gearOk
    ? smooth(ramp01(long / lockRef, 0.66, 1.0)) * 0.55 : 0;
  const burnDerived = spin * (1 - ramp01(kmh, 14, 28));
  const burnRaw = Math.max(burn, burnDerived);

  const energy = Math.max(driftRaw, lockRaw, burnRaw);
  if (energy <= 0.001) return { ...NONE, ceilingHz: surf.ceilingHz };
  const wSum = driftRaw + lockRaw + burnRaw;
  const w = { drift: driftRaw / wSum, burnout: burnRaw / wSum,
    brakeLock: lockRaw / wSum };
  const mode: ScratchMode = w.drift >= w.burnout
    && w.drift >= w.brakeLock ? 'drift'
    : w.burnout >= w.brakeLock ? 'burnout' : 'brakeLock';

  // Slip-speed audibility: a big angle at walking pace scrubs
  // quietly; the same angle at speed howls. Burnout slip speed
  // is wheelspin surface speed, hence the standstill voice.
  const speedMs = kmh / 3.6;
  const derivedSlipMs = Math.max(
    speedMs * Math.sin(Math.min(alpha, 60) * Math.PI / 180),
    // Drive67 lane14: wheelspin slip speed from the UNFADED spin
    // term — feeding the 14-28 km/h fade through velFactor too
    // squared it (gain ~energy^2.3) and re-made the cliff.
    Math.max(burnRaw, spin) * 9, lockRaw * speedMs * long);
  const slipMs = isFinite(input.slipSpeedMs ?? NaN)
    ? Math.abs(input.slipSpeedMs as number) : derivedSlipMs;
  const velFactor = 0.3 + 0.7 * ramp01(slipMs, 1, 6);
  const intensity = clamp01(energy * velFactor);

  // Load: louder with load (sqrt law, 1.0 at nominal), pitch
  // sags slightly under a heavily loaded tyre.
  const loadGain = 0.3 + 0.7 * Math.sqrt(Math.min(load, 1.6));
  const loadPitch = 1 - 0.05 * Math.max(-0.7, Math.min(0.8,
    load - 1));

  // --- pitch: geometric blend of mode signatures ------------------
  const deep = ramp01(alpha, 16, 30); // past-peak slide
  const driftHz = (720 + 980 * intensity) * (1 - 0.22 * deep);
  const burnHz = 600 + 560 * Math.max(intensity, burnRaw);
  const lockHz = (900 + 750 * intensity)
    * (0.5 + 0.5 * ramp01(kmh, 0, 55));
  // Drive69 lane09 slip-speed pitch tail: intensity (hence hz)
  // saturated once slipMs passed 6, so a 40 km/h drift and a
  // 140 km/h drift howled at the identical pitch — speed feel
  // absent in the screech exactly where Ratin asked for it.
  // Contact-patch slip speed keeps rising with road speed, so
  // drift/burnout pitch rides it past the old saturation:
  // x1.00 at slipMs<=6 (every village anchor bit-identical),
  // ~x1.09 at 120 km/h/18deg, ~x1.20 at 180, capped x1.30.
  // Brake-lock excluded: its descending-howl law already rides
  // road speed and must keep falling into the stop. Gain is
  // untouched, so the 0.60 peak cap cannot move.
  const slipPitch = 1 + .30 * (w.drift + w.burnout)
    * ramp01(slipMs, 6, 20);
  const hz = Math.exp(w.drift * Math.log(driftHz)
      + w.burnout * Math.log(burnHz)
      + w.brakeLock * Math.log(lockHz))
    * surf.hz * loadPitch * slipPitch;

  const q = (w.drift * (2 + 3.2 * intensity) * (1 - 0.35 * deep)
    + w.burnout * (1.1 + 1.2 * intensity)
    + w.brakeLock * (3 + 3 * intensity)) * surf.q;

  // --- gain split: scratch / tone / squelch, peak-capped ----------
  const gain = Math.min(0.6,
    0.5 * Math.pow(intensity, 1.3) * loadGain * surf.gain);
  const scratchR = (w.drift * 0.62 + w.burnout * 0.82
    + w.brakeLock * 0.55) * surf.scratch;
  const toneR = (w.drift * 0.38 + w.burnout * 0.2
    + w.brakeLock * 0.45) * surf.tone;
  const squelchR = surf.squelch
    * (0.5 + 0.5 * Math.max(w.drift, w.burnout));
  const rSum = scratchR + toneR + squelchR;

  // Flutter: stick-slip rate per mode; ABS drops lock flutter to
  // judder rate; mud churns slowly and deep.
  // Drive69 lane09: stick-slip flutter quickens with slip speed
  // on the same tail (drift/burnout share only, +35% cap).
  let flutterHz = (w.drift * (22 + 10 * intensity)
    + w.burnout * (34 + 14 * intensity)
    + w.brakeLock * (abs > 0.05 ? 12 : 26))
    * (1 + .35 * (w.drift + w.burnout) * ramp01(slipMs, 6, 20));
  let flutterDepth = (w.drift * 0.28 + w.burnout * 0.18
    + w.brakeLock * (abs > 0.05 ? 0.45 : 0.2)) * intensity;
  if (input.surface === 'mud') {
    flutterHz = Math.min(flutterHz, 7 + 3 * intensity);
    flutterDepth = Math.min(0.5, flutterDepth + 0.3 * intensity);
  }

  return {
    mode, weights: w, intensity, gain,
    hz: Math.max(120, Math.min(4200, hz)),
    q: Math.max(0.4, Math.min(7, q)),
    scratchGain: gain * scratchR / rSum,
    toneGain: gain * toneR / rSum,
    squelchGain: gain * squelchR / rSum,
    squelchHz: 260 + 240 * intensity,
    ceilingHz: surf.ceilingHz,
    flutterHz, flutterDepth: Math.min(0.5, flutterDepth),
    // Envelopes: lock bites fastest, burnout spins up slowest;
    // burnout release longest (hook-up scrub), lock shortest
    // (regrip is a clean cut), drift in between (catch/bite).
    attackTau: w.drift * 0.018 + w.burnout * 0.05
      + w.brakeLock * 0.012,
    releaseTau: w.drift * 0.14 + w.burnout * 0.22
      + w.brakeLock * 0.1,
    pitchTau: 0.045,
  };
}

export interface TyreScratchSample extends TyreScratchInput {
  /** -1 left, +1 right (for the stereo centroid). */
  side: -1 | 1;
}

/** Aggregate per-tyre samples into one voice plan + pan. The
 *  loudest tyre sets the timbre; extra sliding tyres add level
 *  by root-sum-square (two tyres are louder than one, never
 *  twice as loud), capped at 1.25x the dominant tyre. */
export function aggregateTyreScratch(
    samples: readonly TyreScratchSample[]):
    { params: TyreScratchParams; pan: number } {
  let dom: TyreScratchParams | null = null;
  let rss = 0, panNum = 0, panDen = 0;
  for (const s of samples) {
    const p = tyreScratchParams(s);
    if (p.gain <= 0) continue;
    rss += p.gain * p.gain;
    panNum += s.side * p.gain;
    panDen += p.gain;
    if (!dom || p.gain > dom.gain) dom = p;
  }
  if (!dom) return { params: { ...NONE }, pan: 0 };
  const scale = Math.min(1.25, Math.sqrt(rss) / dom.gain);
  const params: TyreScratchParams = {
    ...dom,
    gain: Math.min(0.6, dom.gain * scale),
    scratchGain: dom.scratchGain * scale,
    toneGain: dom.toneGain * scale,
    squelchGain: dom.squelchGain * scale,
  };
  // Re-cap the split if the 0.6 ceiling bit.
  const split = params.scratchGain + params.toneGain
    + params.squelchGain;
  if (split > params.gain && split > 0) {
    const k = params.gain / split;
    params.scratchGain *= k;
    params.toneGain *= k;
    params.squelchGain *= k;
  }
  return { params,
    pan: panDen > 0 ? Math.max(-0.65, Math.min(0.65,
      panNum / panDen * 0.65)) : 0 };
}

/** Asymmetric one-pole envelope step (attack/release taus from
 *  the plan). Pure, so envelope shape is unit-testable. */
export function scratchEnvelopeStep(prev: number, target: number,
    dt: number, attackTau: number, releaseTau: number): number {
  const p = isFinite(prev) ? prev : 0;
  const t = isFinite(target) ? target : 0;
  const step = isFinite(dt) ? Math.max(0, Math.min(dt, 0.1)) : 0;
  const tau = Math.max(0.001, t > p ? attackTau : releaseTau);
  const next = p + (t - p) * (1 - Math.exp(-step / tau));
  return t === 0 && next < 0.004 ? 0 : next;
}

// --- WebAudio renderer ----------------------------------------------

/** Continuous procedural voice. Construct once (on the ducked
 *  bus, beside the existing skid nodes), call update() per frame
 *  with the aggregated plan, dispose() on teardown. All gains
 *  start at 0; nothing sounds until a plan says so. */
export class TyreScratchVoice {
  private ctx: BaseAudioContext;
  private sources: AudioBufferSourceNode[] = [];
  private oscs: OscillatorNode[] = [];
  private scratchFilter: BiquadFilterNode;
  private scratchGain: GainNode;
  private squelchFilter: BiquadFilterNode;
  private squelchGain: GainNode;
  private toneGain: GainNode;
  private toneOsc: OscillatorNode[] = [];
  private flutter: OscillatorNode;
  private flutterDepth: GainNode;
  private ceiling: BiquadFilterNode;
  private panner: StereoPannerNode;
  private wanderDepth: GainNode;
  private prevGain = 0;
  private disposed = false;

  constructor(ctx: BaseAudioContext, destination: AudioNode) {
    this.ctx = ctx;
    // 4 s pinkish noise (one-pole lowpassed white, normalised):
    // less hiss than the shared white buffer, long enough that
    // with detune + wander the loop never reads as a loop.
    const len = Math.floor(ctx.sampleRate * 4);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let lp = 0, peak = 0;
    for (let i = 0; i < len; i++) {
      lp += 0.32 * ((Math.random() * 2 - 1) - lp);
      data[i] = lp;
      peak = Math.max(peak, Math.abs(lp));
    }
    if (peak > 0) for (let i = 0; i < len; i++) data[i] /= peak;

    this.ceiling = ctx.createBiquadFilter();
    this.ceiling.type = 'lowpass';
    this.ceiling.frequency.value = 6500;
    this.ceiling.Q.value = 0.5;
    // Gentle tanh glue: rounds stick-slip peaks instead of
    // letting them spike into the master limiter.
    const shaper = ctx.createWaveShaper();
    const curve = new Float32Array(257);
    for (let i = 0; i < curve.length; i++) {
      const x = i / (curve.length - 1) * 2 - 1;
      curve[i] = Math.tanh(1.4 * x) / Math.tanh(1.4);
    }
    shaper.curve = curve;
    this.panner = ctx.createStereoPanner();
    this.ceiling.connect(shaper).connect(this.panner)
      .connect(destination);

    this.scratchFilter = ctx.createBiquadFilter();
    this.scratchFilter.type = 'bandpass';
    this.scratchFilter.frequency.value = 900;
    this.scratchFilter.Q.value = 2;
    this.scratchGain = ctx.createGain();
    this.scratchGain.gain.value = 0;
    this.scratchFilter.connect(this.scratchGain)
      .connect(this.ceiling);

    this.squelchFilter = ctx.createBiquadFilter();
    this.squelchFilter.type = 'lowpass';
    this.squelchFilter.frequency.value = 380;
    this.squelchFilter.Q.value = 1.4;
    this.squelchGain = ctx.createGain();
    this.squelchGain.gain.value = 0;
    this.squelchFilter.connect(this.squelchGain)
      .connect(this.ceiling);

    // Two decorrelated noise feeds: scratch band + squelch band
    // get different playback rates and loop offsets.
    const rates = [0.97, 1.031];
    for (let i = 0; i < 2; i++) {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.playbackRate.value = rates[i];
      src.connect(i === 0 ? this.scratchFilter
        : this.squelchFilter);
      src.start(0, Math.random() * 4);
      this.sources.push(src);
    }

    // Stick-slip tonal partials hz / hz*2.02 (Drive43 ratio),
    // flutter-AM'd; base normalised so tone peak = toneGain.
    this.toneGain = ctx.createGain();
    this.toneGain.gain.value = 0;
    this.toneGain.connect(this.ceiling);
    const partials = [1 / 1.45, 0.45 / 1.45];
    for (let i = 0; i < 2; i++) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = 900 * (i === 0 ? 1 : 2.02);
      const og = ctx.createGain();
      og.gain.value = partials[i];
      osc.connect(og).connect(this.toneGain);
      osc.start();
      this.toneOsc.push(osc);
      this.oscs.push(osc);
    }
    this.flutter = ctx.createOscillator();
    this.flutter.type = 'sine';
    this.flutter.frequency.value = 24;
    this.flutterDepth = ctx.createGain();
    this.flutterDepth.gain.value = 0;
    this.flutter.connect(this.flutterDepth)
      .connect(this.toneGain.gain);
    this.flutter.start();
    this.oscs.push(this.flutter);

    // Wander: two incommensurate slow LFOs summed onto the
    // scratch filter frequency — the band breathes +-4% so a
    // sustained drift never sits on one harsh resonant pitch.
    this.wanderDepth = ctx.createGain();
    this.wanderDepth.gain.value = 0;
    this.wanderDepth.connect(this.scratchFilter.frequency);
    for (const hz of [0.13, 0.071]) {
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = hz;
      const d = ctx.createGain();
      d.gain.value = 0.5;
      lfo.connect(d).connect(this.wanderDepth);
      lfo.start();
      this.oscs.push(lfo);
    }
  }

  update(p: TyreScratchParams, pan = 0): void {
    if (this.disposed) return;
    const t = this.ctx.currentTime;
    const gainTau = p.gain > this.prevGain
      ? p.attackTau : p.releaseTau;
    this.prevGain = p.gain;
    this.scratchGain.gain.setTargetAtTime(p.scratchGain, t,
      gainTau);
    this.squelchGain.gain.setTargetAtTime(p.squelchGain, t,
      gainTau);
    // Tone peak (base + flutter) = toneGain exactly, as Drive56.
    const depth = Math.min(0.5, Math.max(0, p.flutterDepth));
    const base = p.toneGain / (1 + depth);
    this.toneGain.gain.setTargetAtTime(base, t, gainTau);
    this.flutterDepth.gain.setTargetAtTime(base * depth, t,
      gainTau);
    this.flutter.frequency.setTargetAtTime(p.flutterHz, t,
      p.pitchTau);
    this.scratchFilter.frequency.setTargetAtTime(p.hz, t,
      p.pitchTau);
    this.scratchFilter.Q.setTargetAtTime(p.q, t, p.pitchTau);
    this.squelchFilter.frequency.setTargetAtTime(p.squelchHz, t,
      p.pitchTau);
    this.ceiling.frequency.setTargetAtTime(p.ceilingHz, t,
      p.pitchTau);
    this.wanderDepth.gain.setTargetAtTime(p.hz * 0.04, t,
      p.pitchTau);
    for (let i = 0; i < this.toneOsc.length; i++)
      this.toneOsc[i].frequency.setTargetAtTime(
        p.hz * (i === 0 ? 1 : 2.02), t, p.pitchTau);
    this.panner.pan.setTargetAtTime(
      Math.max(-0.65, Math.min(0.65, isFinite(pan) ? pan : 0)),
      t, 0.05);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const s of this.sources) { try { s.stop(); } catch { /* already stopped */ } }
    for (const o of this.oscs) { try { o.stop(); } catch { /* already stopped */ } }
    this.panner.disconnect();
  }
}
