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

// Drive72 lane06: Ratin "scratching tyre sound not great".
// Measured offline (numpy replica of this renderer, steady plans):
// the planned scratch:tone split was fictional in rendered RMS —
// toneGain is oscillator PEAK, scratchGain multiplies bandpassed
// pinkish noise at RMS ~0.09-0.15 of its gain, so rendered tone
// RMS was 2.6x scratch in a tarmac drift and 3.9x in brake-lock
// (plan says 0.62x / 0.82x). The ear got a pure triangle whistle
// with hiss under it, regular sine flutter, one coherent pitch,
// and no broadband tread-scratch layer at all; dirt/mud rendered
// 3-5x quieter than their plan ratios. Fix is renderer-only
// (scratchRenderMix below): Q-compensated howl-band gain so
// scratch RMS actually carries its planned share, a grit band at
// 2.6x hz (ceiling-scaled: tarmac scratch, dirt gravel, mud
// ~none), squelch gain calibrated, tone demoted to a detuned
// minority resonance, and sine flutter/wander replaced by
// noise-driven irregular AM + pitch jitter (stick-slip is not a
// tremolo). Plan math/anchors/caps untouched, so Drive71 lane09
// per-gaadi voice factors (unintegrated at HEAD) compose through
// unchanged. Timbre UNHEARD in Chrome — levels/spectra measured
// offline only; ear check owed.

// Drive78 lane12: village-speed screech was triple speed-gated.
// Measured pickup tarmac alpha14/beta14: gain .017 @5kmh, .057
// @15, .173 @30 vs engineLevel ~.45 on the same bus — a real
// village drift whispered under the engine. Speed entered three
// times: driftRaw (0.25+0.75*ramp(kmh,5,25)) x velFactor (slip-
// speed ramp) x gain^1.3; brake-lock likewise (lock gain .009
// @5kmh, .050 @10, .272 @16 — a 5.4x cliff for 1.6x speed).
// Fix: speed gates ONCE, through slip-speed velFactor (tapered
// below 1 m/s so crawl scrub stays faint, not plateaued);
// driftRaw drops its kmh factor, lockRaw's stop-fade narrows to
// ramp(kmh,2.5,7) (silent <=2.5kmh crawl preserved). Anchors
// >=25kmh drift / >=16kmh lock bit-identical (drive71/72 pins
// hold); 15kmh drift .057->.105, lock @10kmh .050->.177.
// Timbre UNHEARD headless; ear check owed in real Chrome.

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
  /** Drive71 lane09: which gaadi's tyres these are (v.id). The
   *  plan was vehicle-blind: a tractor's lug tyres, a cycle's
   *  skinny rubber and a truck all howled at the identical
   *  1534 Hz / gain .424 in the same 60 km/h drift (measured),
   *  while exhaust identity has been per-vehicle since Drive61.
   *  Absent/unknown = pickup anchor, bit-identical legacy. */
  kind?: string;
}

/** Drive71 lane09 per-vehicle screech identity, factors on the
 *  pickup anchor (1 = legacy bit-identical). Grounded in tyre
 *  size/contact patch (SPECS wheelR): big lug/deep-tread rubber
 *  scrubs low, broad and tone-poor; skinny two-wheeler rubber
 *  chirps high, thin and quieter. hz/q/gain/tone/flutter. */
export const SCRATCH_VOICE: Record<string,
    { hz: number; q: number; gain: number; tone: number;
      flutter: number }> = {
  pickup:  { hz: 1,    q: 1,    gain: 1,    tone: 1,    flutter: 1 },
  sedan:   { hz: 1.06, q: 1.12, gain: .92,  tone: 1.12, flutter: 1.02 },
  lorry:   { hz: .86,  q: .84,  gain: 1.02, tone: .78,  flutter: .88 },
  truck:   { hz: .78,  q: .78,  gain: 1.06, tone: .68,  flutter: .82 },
  tractor: { hz: .56,  q: .58,  gain: .84,  tone: .34,  flutter: .66 },
  auto:    { hz: .96,  q: .92,  gain: .86,  tone: .88,  flutter: .94 },
  bike:    { hz: 1.17, q: 1.08, gain: .8,   tone: 1.08, flutter: 1.1 },
  scooter: { hz: 1.29, q: 1.16, gain: .7,   tone: 1.18, flutter: 1.18 },
  cycle:   { hz: 1.46, q: 1.3,  gain: .36,  tone: .5,   flutter: 1.3 },
  bus:     { hz: .72,  q: .72,  gain: 1.10, tone: .62,  flutter: .78 },
  ptruck:  { hz: .75,  q: .75,  gain: 1.08, tone: .65,  flutter: .80 },
  thar:    { hz: .90,  q: .90,  gain: 1.04, tone: .86,  flutter: .92 },
  rpickup: { hz: .93,  q: .96,  gain: 1.02, tone: .94,  flutter: .97 }, // Drive85 reds: .96 collided auto .96 (distinct-pitch FAIL); .93: thar .90 < rpickup < auto .96
  willys:  { hz: .87,  q: .88,  gain: 1.05, tone: .82,  flutter: .90 },
  ttruck:  { hz: .735, q: .735, gain: 1.09, tone: .635, flutter: .79 },
};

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
  const voice = SCRATCH_VOICE[input.kind ?? ''] ?? SCRATCH_VOICE.pickup; // lane09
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
  // Drive93 tyre-gain: the old lat=smooth(ramp(alpha,6,14)) put
  // almost all its rise in 8->12deg, and gain=intensity^1.3
  // (velFactor rising too) turned that into a 13.4x gain cliff
  // beta8->12 @80kmh (tester red: shallow slide near-silent,
  // then full howl, no audible build). A real tyre starts to
  // sing well before the peak and builds roughly exponentially
  // in dB per degree. lat is now a concave power ramp onset
  // 4deg (normal cornering <=4 still exactly silent) to full at
  // the ~14deg peak, so every alpha>=14 anchor (drive71/72/78/
  // 90 gains, hz) is bit-identical; only the onset shoulder
  // moves. Measured @80 alpha=beta: gain 6/8/10/12deg =
  // .023/.092/.185/.300 (was 0/.023/.128/.303), beta8->12 ratio
  // 3.24x (was 13.4x), max 1deg step <=2.40x wherever the
  // previous gain >=.01, 15-120kmh (drive93Tyre sweep).
  // Drive78 lane12: no kmh factor here — slip-speed velFactor
  // below is the one speed gate (gali U-turn stays faint via
  // betaGate + taper).
  const lat = Math.pow(ramp01(alpha, 4, 14), 0.80);
  // lane13 beta gate, Drive93 smoothed: floor 0.25 keeps
  // front-plough scrub faint (alpha 7-10, beta ~2) and crawl
  // scrub a whisper; a true drift (beta >=9) is untouched.
  // The old linear ramp(3,8) kinked at both ends and, through
  // gain^1.3, stepped 1.84x/deg at its foot; smoothstep over
  // 2->9 caps the beta-only step at ~1.50x/deg (alpha14 @80).
  const betaGate = isFinite(input.betaDeg ?? NaN)
    ? 0.25 + 0.75 * smooth(ramp01(
        Math.abs(input.betaDeg as number), 2, 9))
    : 1;
  const driftRaw = lat * betaGate; // Drive78 lane12: see header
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
  // Drive78 lane12: stop-fade ramp(2.5,7), was ramp(3,16) — the
  // wide ramp triple-gated low-speed lock into silence/cliff;
  // slip-speed velFactor already carries the descending howl.
  const lockRaw = smooth(ramp01(long / lockRef, 0.60, 0.98))
    * brakeDemand * ramp01(kmh, 2.5, 7);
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
  // Drive78 lane12: below 1 m/s slip taper 0.12->0.30 (was a
  // flat 0.30 floor, which plateaued crawl scrub at the 15kmh
  // level once the drift kmh factor went); >=1 m/s unchanged.
  let velFactor = slipMs < 1 ? 0.12 + 0.18 * slipMs
    : 0.3 + 0.7 * ramp01(slipMs, 1, 6);
  // Drive125 Q6 S3a velFactor floor DROPPED: every floor height broke
  // crawl-plateau / 15kmh anchor / slow-faint pins (measured .128 vs .105).
  // Drive94 lane-sound combined slip: longSlip was IGNORED in a
  // drift — measured alpha14/beta14/80kmh identical gain/hz/q/
  // split for longSlip 0..0.8, coast or power (gear2), so a
  // power slide sounded exactly like a coast slide. Excess
  // longitudinal slip above 0.30 (legacy anchors at longSlip
  // .2/.3 bit-identical) now adds slip energy in proportion to
  // the drift share: intensity up, voice broader/scratchier
  // below. Pure longitudinal (alpha~0, w.drift~0) untouched —
  // burnout/lock paths keep sole ownership there.
  const comb = ramp01(long, 0.30, 0.85) * w.drift;
  const intensity = clamp01(energy * velFactor * (1 + 0.22 * comb));

  // Drive94 load law: old 0.3+0.7*sqrt(load) gave a tyre at
  // load 0.03 (just above the 0.02 airborne cutoff) gain .187
  // = 42% of nominal at alpha14/80, then 0 at load 0.02 — a
  // 0.187 step as a bouncing wheel touched/lifted, and inside
  // tyres in a drift nearly as loud as loaded outside ones.
  // Saturating exponential through the origin, anchored 1.0 at
  // nominal load (every load=1 anchor bit-identical): load
  // .03/.1/.25/.4/.6/1/1.6 -> .065/.203/.444/.616/.798/1/1.116
  // (was .42/.52/.65/.74/.84/1/1.185); touch/lift step <=.02.
  const loadGain = (1 - Math.exp(-1.9 * Math.min(load, 2.2)))
    / (1 - Math.exp(-1.9));
  // Pitch: light tyre chirps higher, loaded sags (anchor 1.0
  // at load=1; was clamped flat below load 0.3).
  const loadPitch = 1 - 0.07 * Math.max(-0.95, Math.min(0.8,
    load - 1));
  // Load timbre (was invariant: tone share .380, Q, flutter at
  // every load): loaded patch stick-slips with a stronger,
  // narrower tone and deeper flutter; light patch is broader
  // scratch. All factors 1.0 at load=1.
  const loadClamped = Math.max(0, Math.min(1.5, load));
  const loadTone = 0.5 + 0.5 * loadClamped;
  const loadQ = 0.75 + 0.25 * Math.max(0, Math.min(1.6, load));
  const loadFlutter = 0.7 + 0.3 * loadClamped;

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
    * surf.hz * loadPitch * slipPitch * voice.hz
    * (1 + 0.06 * comb); // lane09; Drive94 combined-slip pitch

  const q = (w.drift * (2 + 3.2 * intensity) * (1 - 0.35 * deep)
    + w.burnout * (1.1 + 1.2 * intensity)
    + w.brakeLock * (3 + 3 * intensity)) * surf.q * voice.q
    * loadQ * (1 - 0.18 * comb); // lane09; Drive94 load/combined

  // --- gain split: scratch / tone / squelch, peak-capped ----------
  const gain = Math.min(0.6, // lane09 voice.gain inside the same cap
    0.5 * Math.pow(intensity, 1.3) * loadGain * surf.gain * voice.gain);
  // Drive90 deep-beta voice: betaGate/lat saturate by beta 8 /
  // alpha 14, so a shallow 12deg slide and the deeper ~18-22deg
  // slide now reachable at 80 sounded identical. Past beta 14
  // the patch is fully sliding sideways: energy moves tone ->
  // broadband scratch (howl turns to scrub), total gain/cap
  // unchanged, beta<=14 bit-identical.
  const deepBeta = isFinite(input.betaDeg ?? NaN)
    ? ramp01(Math.abs(input.betaDeg as number), 14, 24) : 0;
  const scratchR = (w.drift * 0.62 * (1 + .30 * deepBeta)
    + w.burnout * 0.82
    + w.brakeLock * 0.55) * surf.scratch
    * (1 + 0.35 * comb); // Drive94 power slide scrubs broader
  const toneR = (w.drift * 0.38 * (1 - .35 * deepBeta)
    + w.burnout * 0.2
    + w.brakeLock * 0.45) * surf.tone * voice.tone
    * loadTone * (1 - 0.20 * comb); // lane09; Drive94 load tone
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
    * (1 + .35 * (w.drift + w.burnout) * ramp01(slipMs, 6, 20))
    * voice.flutter * (1 + 0.15 * comb); // lane09; Drive94
  let flutterDepth = (w.drift * 0.28 + w.burnout * 0.18
    + w.brakeLock * (abs > 0.05 ? 0.45 : 0.2)) * intensity
    * loadFlutter; // Drive94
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
// Drive72 lane06: calibrated render mix. Pure, so the rendered
// scratch/tone/squelch balance is unit-testable without audio.
// Calibration (offline replica, 48 kHz, this buffer/biquads):
//  - howl band unit RMS ~= 0.19/sqrt(Q+0.5); gain below makes
//    howl RMS ~= 0.30 x scratchGain at any Q (was ~0.09x).
//  - grit band (Q 0.65) unit RMS ~= 0.19; RMS ~= 0.17 x
//    scratchGain x ceiling factor (mud ceiling 1500 -> x0.23,
//    so mud gains no grit howl; dirt 3200 -> x0.49 gravel).
//  - squelch lowpass unit RMS ~= 0.13; RMS ~= 0.29 x squelchGain.
//  - tone partials RMS ~= 0.17 x toneGain (was 0.37x): tone is
//    now ~0.27x scratch RMS in a drift, ~0.36x in brake-lock
//    (tone-led by plan, minority in render), ~0.11x burnout.
//  - AM noise (pinkish through lowpass at flutter cutoff) raw
//    RMS ~= 0.0039*sqrt(cutoffHz); depth gains divide by it so
//    flutterDepth means RMS modulation fraction, irregularly.
// Overall mix RMS at steady plans stays within ~0.5 dB of the
// old renderer on tarmac drift (loudness was not the complaint);
// dirt/mud rise toward their plan ratios. Rendered peak at the
// loudest plan (burnout) ~= 0.58 pre-master, inside the 0.60
// plan cap the old renderer never actually reached (peak 0.34).
export interface ScratchRenderMix {
  howlGain: number; howlQ: number;
  gritGain: number; gritHz: number; gritQ: number;
  squelchGain: number;
  /** Tone base gain (peak = toneBase x (1+flutterDepth) at AM
   *  crest ~ toneGain x 0.62). */
  toneBase: number;
  /** Effective stick-slip rate: plan flutter above 30 Hz is
   *  compressed (burnout plan 51.6 Hz sine tremolo read as a
   *  buzz, not stick-slip; renders ~37.6 Hz irregular). */
  flutterHz: number;
  amCutoffHz: number;
  toneAmDepth: number; scratchAmDepth: number;
  gritAmDepth: number; squelchAmDepth: number;
  /** RMS pitch jitter / slow wander, Hz at the fundamental. */
  jitterDepthHz: number; wanderDepthHz: number;
}

export function scratchRenderMix(p: TyreScratchParams):
    ScratchRenderMix {
  const fin = (x: number, d: number) => isFinite(x) ? x : d;
  const sg = Math.max(0, fin(p.scratchGain, 0));
  const tg = Math.max(0, fin(p.toneGain, 0));
  const sq = Math.max(0, fin(p.squelchGain, 0));
  const hz = Math.max(80, fin(p.hz, 800));
  const ceil = Math.max(400, fin(p.ceilingHz, 6500));
  const fd = Math.max(0, Math.min(0.5, fin(p.flutterDepth, 0)));
  const howlQ = Math.max(0.9, Math.min(3,
    fin(p.q, 2) * 0.5)); // broader than plan Q: rubber, not alarm
  const howlGain = sg * 1.58 * Math.sqrt(howlQ + 0.5);
  const gritHz = Math.min(Math.max(hz * 2.6, 900),
    Math.max(950, ceil * 0.75));
  const gritGain = sg * 0.88
    * Math.max(0.12, Math.min(1, ceil / 6500));
  const squelchGain = sq * 2.2;
  const toneBase = tg * 0.62 / (1 + fd);
  const fl = Math.max(0, fin(p.flutterHz, 24));
  const flutterHz = fl <= 30 ? fl : 30 + (fl - 30) * 0.35;
  const amCutoffHz = Math.max(4, flutterHz * 1.6);
  const amRms = 0.0039 * Math.sqrt(amCutoffHz);
  const audible = Math.min(1, Math.max(0, fin(p.gain, 0)) * 4);
  return {
    howlGain, howlQ, gritGain, gritHz, gritQ: 0.65,
    squelchGain, toneBase, flutterHz, amCutoffHz,
    toneAmDepth: toneBase * fd * 0.8 / amRms,
    scratchAmDepth: howlGain * fd * 0.2475 / amRms,
    gritAmDepth: gritGain * fd * 0.2475 / amRms,
    squelchAmDepth: squelchGain * fd * 0.3 / amRms,
    jitterDepthHz: hz * 0.008
      * (0.4 + 0.6 * Math.max(0, Math.min(1,
        fin(p.intensity, 0)))) * audible / amRms,
    wanderDepthHz: hz * 0.02 * audible / 0.003,
  };
}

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
  private gritFilter: BiquadFilterNode;
  private gritGain: GainNode;
  private squelchFilter: BiquadFilterNode;
  private squelchGain: GainNode;
  private toneGain: GainNode;
  private toneOsc: OscillatorNode[] = [];
  private amFilter: BiquadFilterNode;
  private amToneDepth: GainNode;
  private amScratchDepth: GainNode;
  private amGritDepth: GainNode;
  private amSquelchDepth: GainNode;
  private jitterDepth: GainNode;
  private wanderDepth: GainNode;
  private ceiling: BiquadFilterNode;
  private panner: StereoPannerNode;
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
    // Gentle tanh glue, near-unity at small signal (Drive72:
    // the old tanh(1.4x)/tanh(1.4) boosted small signals x1.58,
    // so rendered levels never matched the plan either way).
    const shaper = ctx.createWaveShaper();
    const curve = new Float32Array(257);
    for (let i = 0; i < curve.length; i++) {
      const x = i / (curve.length - 1) * 2 - 1;
      curve[i] = Math.tanh(1.1 * x) / 1.1;
    }
    shaper.curve = curve;
    this.panner = ctx.createStereoPanner();
    this.ceiling.connect(shaper).connect(this.panner)
      .connect(destination);

    const band = (type: BiquadFilterType, hz: number,
        q: number): [BiquadFilterNode, GainNode] => {
      const f = ctx.createBiquadFilter();
      f.type = type; f.frequency.value = hz; f.Q.value = q;
      const g = ctx.createGain(); g.gain.value = 0;
      f.connect(g).connect(this.ceiling);
      return [f, g];
    };
    [this.scratchFilter, this.scratchGain] =
      band('bandpass', 900, 2);
    // Drive72 grit band: broadband tread scratch above the howl.
    [this.gritFilter, this.gritGain] = band('bandpass', 2400, 0.65);
    [this.squelchFilter, this.squelchGain] =
      band('lowpass', 380, 1.4);

    // Irregular stick-slip AM + pitch jitter + slow wander, all
    // noise-driven (Drive72: replaces sine flutter/wander LFOs,
    // whose regularity read as tremolo/alarm). Fed from the
    // squelch noise feed, decorrelated from the scratch feed.
    this.amFilter = ctx.createBiquadFilter();
    this.amFilter.type = 'lowpass';
    this.amFilter.frequency.value = 40;
    this.amFilter.Q.value = 0.5;
    const depth = (from: AudioNode, to: AudioParam): GainNode => {
      const g = ctx.createGain(); g.gain.value = 0;
      from.connect(g).connect(to);
      return g;
    };
    this.toneGain = ctx.createGain();
    this.toneGain.gain.value = 0;
    this.toneGain.connect(this.ceiling);
    this.amToneDepth = depth(this.amFilter, this.toneGain.gain);
    this.amScratchDepth =
      depth(this.amFilter, this.scratchGain.gain);
    this.amGritDepth = depth(this.amFilter, this.gritGain.gain);
    this.amSquelchDepth =
      depth(this.amFilter, this.squelchGain.gain);
    this.jitterDepth =
      depth(this.amFilter, this.scratchFilter.frequency);
    const wanderFilter = ctx.createBiquadFilter();
    wanderFilter.type = 'lowpass';
    wanderFilter.frequency.value = 0.6;
    wanderFilter.Q.value = 0.5;
    this.wanderDepth =
      depth(wanderFilter, this.scratchFilter.frequency);

    // Two decorrelated noise feeds: scratch+grit share one (their
    // bands barely overlap), squelch+AM+wander the other.
    const rates = [0.97, 1.031];
    for (let i = 0; i < 2; i++) {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.playbackRate.value = rates[i];
      if (i === 0) {
        src.connect(this.scratchFilter);
        src.connect(this.gritFilter);
      } else {
        src.connect(this.squelchFilter);
        src.connect(this.amFilter);
        src.connect(wanderFilter);
      }
      src.start(0, Math.random() * 4);
      this.sources.push(src);
    }

    // Stick-slip resonance partials (Drive72): detuned
    // fundamental pair (beating ~0.7% — two contact patches,
    // never one pure whistle) + 2.02 + quiet 3.01, weights
    // normalised so tone peak = toneBase x (1+flutterDepth).
    const ratios = [1, 1.007, 2.02, 3.01];
    const weights = [0.58, 0.34, 0.3, 0.12];
    const wSum = weights.reduce((a, b) => a + b, 0);
    for (let i = 0; i < ratios.length; i++) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = 900 * ratios[i];
      const og = ctx.createGain();
      og.gain.value = weights[i] / wSum;
      osc.connect(og).connect(this.toneGain);
      // Pitch jitter/wander ride the fundamental pair in Hz;
      // upper partials keep their ratio to the plan hz.
      if (i < 2) {
        this.jitterDepth.connect(osc.frequency);
        this.wanderDepth.connect(osc.frequency);
      }
      osc.start();
      this.toneOsc.push(osc);
      this.oscs.push(osc);
    }
  }

  update(p: TyreScratchParams, pan = 0): void {
    if (this.disposed) return;
    const t = this.ctx.currentTime;
    const gainTau = p.gain > this.prevGain
      ? p.attackTau : p.releaseTau;
    this.prevGain = p.gain;
    const m = scratchRenderMix(p);
    this.scratchGain.gain.setTargetAtTime(m.howlGain, t, gainTau);
    this.gritGain.gain.setTargetAtTime(m.gritGain, t, gainTau);
    this.squelchGain.gain.setTargetAtTime(m.squelchGain, t,
      gainTau);
    this.toneGain.gain.setTargetAtTime(m.toneBase, t, gainTau);
    this.amFilter.frequency.setTargetAtTime(m.amCutoffHz, t,
      p.pitchTau);
    this.amToneDepth.gain.setTargetAtTime(m.toneAmDepth, t,
      gainTau);
    this.amScratchDepth.gain.setTargetAtTime(m.scratchAmDepth, t,
      gainTau);
    this.amGritDepth.gain.setTargetAtTime(m.gritAmDepth, t,
      gainTau);
    this.amSquelchDepth.gain.setTargetAtTime(m.squelchAmDepth, t,
      gainTau);
    this.jitterDepth.gain.setTargetAtTime(m.jitterDepthHz, t,
      p.pitchTau);
    this.wanderDepth.gain.setTargetAtTime(m.wanderDepthHz, t,
      p.pitchTau);
    this.scratchFilter.frequency.setTargetAtTime(p.hz, t,
      p.pitchTau);
    this.scratchFilter.Q.setTargetAtTime(m.howlQ, t, p.pitchTau);
    this.gritFilter.frequency.setTargetAtTime(m.gritHz, t,
      p.pitchTau);
    this.gritFilter.Q.setTargetAtTime(m.gritQ, t, p.pitchTau);
    this.squelchFilter.frequency.setTargetAtTime(p.squelchHz, t,
      p.pitchTau);
    this.ceiling.frequency.setTargetAtTime(p.ceilingHz, t,
      p.pitchTau);
    const ratios = [1, 1.007, 2.02, 3.01];
    for (let i = 0; i < this.toneOsc.length; i++)
      this.toneOsc[i].frequency.setTargetAtTime(
        p.hz * ratios[i], t, p.pitchTau);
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
