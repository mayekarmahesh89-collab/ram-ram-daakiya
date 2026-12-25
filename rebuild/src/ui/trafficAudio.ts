// Drive32 w28: traffic engine pan/doppler — the passing-gaadi voice
// Drive23 w17 / Drive32 w18 both left open ("traffic and NPCs are
// silent except honk-back; passing traffic is the biggest world-alive
// audio win; hornBack's distance/pan math is reusable").
//
// Two layers, same split as soundscape.ts so the law is unit-testable
// headless (no AudioContext in node):
//   1. Pure law: trafficVoicePlan(source, listener, listenerVel,
//      exposure, accel) -> {gain, pan, doppler, fundamental, ...}.
//      Distance/pan reuse soundscape.spatialize (knee curve + +-0.8
//      pan, heading convention forward=(sin h, cos h)).
//   2. TrafficEngineVoices: a fixed pool of TRAFFIC_VOICE_COUNT
//      persistent voices (main TRAFFIC_MAX = 4), keyed by a stable
//      source key so a hijack splice / respawn never morphs one
//      gaadi's voice into another's mid-pass. Voices feed GameAudio's
//      ducked continuous bus, so a crash ducks passing traffic with
//      the rest of the continuous mix (one-shots stay on master).
//
// Doppler is the real radial-velocity ratio, not a pitch LFO:
//   f' = f * (c + vListener.n) / (c + vSource.n),  n = listener->source
// (source approaching: vSource.n < 0, pitch up; receding: down).
// At village cruise (5.5-10 m/s) the swing is +-2-3% — subtle, and
// that is the point: the pass-by reads through pan + gain + the
// air-absorption lowpass closing as it leaves, with doppler signing
// approach vs departure. Player closing at speed makes it obvious.
// Ratio clamped [0.82, 1.22] so a knock-launched gaadi (traffic speed
// sanity cap 42 m/s) cannot siren.
//
// RPM: traffic has no sim gearbox, so rpm is derived from road speed
// against each kind's cruise reference (main spawn cruise: auto 7,
// scooter 9, tractor 5.5, pickup 10 m/s) and SPECS idle/redline —
// idle putter when braked to a stop for the hero, cruise pitch at
// cruise, capped well under redline (traffic is never flooring it).
// Firing/wave/harmonic/putter/filter anchors come from the shared
// exhaustProfiles table (Drive61 wD; were hand-mirrored copies of
// audio.ts PROFILES); idle/redline come from SPECS so they cannot
// drift (Drive24 w17 rule).
// Drive32 w51 (w39 flag 1): idle fundamentals (19.5-36 Hz) sit
// below laptop-speaker rolloff with most idle energy <60 Hz, so
// the voice also mirrors the player harm[1] 3rd-harmonic tap +
// 35 Hz highpass — but idle-weighted only (full stopped, fading
// to no tap + 6 Hz at cruise) so the w39-balanced pass-by level
// is unchanged. Replica proof in hidden_files/drive32/w51/.
import { SPECS, type VehicleId } from '../sim/vehicles.ts';
import { EXHAUST_PROFILES, exhaustVoicePlan } from './exhaustProfiles.ts';
import { spatialize, type Listener } from './soundscape.ts';

export const TRAFFIC_VOICE_COUNT = 4; // = main TRAFFIC_MAX
export const SPEED_OF_SOUND = 343; // m/s, ~20C
/** Below this pre-master gain a voice is faded out (inaudible under
 *  the ambience bed); it keeps tracking so re-entry is smooth. */
export const TRAFFIC_AUDIBLE_GAIN = 0.0035;

export interface TrafficSource {
  /** Stable identity across frames (main passes mesh.uuid). */
  key: string;
  kind: VehicleId;
  x: number; z: number;
  /** World velocity m/s (road + knock slide, main trafficVel). */
  vx: number; vz: number;
  /** Signed road speed m/s (engine rpm source; slide does not rev). */
  roadSpeed: number;
}

interface TrafficProfile {
  peak: number; // pre-master gain at d=0, cruise effort, exposure 1
  knee: number; // spatialize distance knee, m
  cruiseRef: number; // m/s traffic cruise (main spawn table)
  rpmFracCruise: number; // rpmFrac at cruiseRef
}

// Peak law: louder than placed ambience (<=0.12, soundscape) because
// a gaadi passing 4 m from the hero IS the loudest thing in the
// village, quieter than the player's own engine at load (~0.45).
// Diesel tractor/truck carry furthest (knee), scooter least.
// Identity (firing/wave/harm/putter/lope/filter/exhaust band) is
// NOT duplicated here any more: EXHAUST_PROFILES owns it (wD).
const TRAFFIC_PROFILES: Record<VehicleId, TrafficProfile> = {
  pickup: { peak: 0.30, knee: 14, cruiseRef: 10, rpmFracCruise: 0.28 },
  cycle: { peak: 0, knee: 8, cruiseRef: 5, rpmFracCruise: 0 },
  tractor: { peak: 0.34, knee: 16, cruiseRef: 5.5, rpmFracCruise: 0.42 },
  scooter: { peak: 0.22, knee: 11, cruiseRef: 9, rpmFracCruise: 0.55 },
  auto: { peak: 0.28, knee: 13, cruiseRef: 7, rpmFracCruise: 0.5 },
  truck: { peak: 0.36, knee: 17, cruiseRef: 8, rpmFracCruise: 0.45 },
  sedan: { peak: 0.28, knee: 14, cruiseRef: 10, rpmFracCruise: 0.30 },
  lorry: { peak: 0.34, knee: 16, cruiseRef: 7, rpmFracCruise: 0.48 },
  bike: { peak: 0.24, knee: 11, cruiseRef: 9, rpmFracCruise: 0.45 },
  bus: { peak: 0.38, knee: 18, cruiseRef: 7, rpmFracCruise: 0.48 },
  ptruck: { peak: 0.37, knee: 17, cruiseRef: 7, rpmFracCruise: 0.46 },
  thar: { peak: 0.31, knee: 14, cruiseRef: 10, rpmFracCruise: 0.32 },
  rpickup: { peak: 0.30, knee: 14, cruiseRef: 10, rpmFracCruise: 0.30 },
  willys: { peak: 0.32, knee: 14, cruiseRef: 9, rpmFracCruise: 0.38 },
  ttruck: { peak: 0.38, knee: 17, cruiseRef: 7, rpmFracCruise: 0.46 },
};

const clamp = (x: number, lo: number, hi: number): number =>
  isFinite(x) ? Math.max(lo, Math.min(hi, x)) : lo;
const clamp01 = (x: number): number => clamp(x, 0, 1);

/** Radial doppler ratio. n points listener -> source; source
 *  approaching has vSource.n < 0 (denominator < c, pitch up),
 *  listener moving toward the source has vListener.n > 0 (pitch
 *  up). Coincident/NaN input = 1 (no shift, never NaN pitch). */
export function dopplerRatio(
  listener: Listener, lvx: number, lvz: number,
  sx: number, sz: number, svx: number, svz: number,
): number {
  const dx = sx - listener.x, dz = sz - listener.z;
  const dist = Math.hypot(dx, dz);
  if (!(dist > 0.01) || !isFinite(svx + svz + lvx + lvz)) return 1;
  const nx = dx / dist, nz = dz / dist;
  const vsN = svx * nx + svz * nz;
  const vlN = lvx * nx + lvz * nz;
  return clamp((SPEED_OF_SOUND + vlN) / (SPEED_OF_SOUND + vsN), 0.82, 1.22);
}

/** Traffic rpm from road speed: near idle stopped (braked for the
 *  hero, still puttering), rpmFracCruise at cruise, capped 0.75 of
 *  the idle->redline span however hard it is knocked. */
export function trafficRpm(kind: VehicleId, roadSpeed: number): number {
  const p = TRAFFIC_PROFILES[kind], spec = SPECS[kind];
  const frac = clamp(0.06 + (p.rpmFracCruise - 0.06)
    * (Math.abs(isFinite(roadSpeed) ? roadSpeed : 0) / p.cruiseRef), 0, 0.75);
  return spec.idleRpm + (spec.redline - spec.idleRpm) * frac;
}

export interface TrafficVoicePlan {
  gain: number; pan: number; dist: number; doppler: number;
  rpm: number; fundamental: number; harmHz: number;
  harmGain: number; // Drive94 effort-tilted 2nd/fund ratio
  harm3Hz: number; harm3Gain: number; highpassHz: number;
  putterHz: number; putterDepth: number;
  lopeHz: number; lopeDepth: number; // Drive61 wD uneven thump
  filterHz: number; noiseGain: number; noiseHz: number;
}

/** One source -> voice parameters. exposure 0..1 is the caller's
 *  masking law (full on foot, ducked under the player's own
 *  engine+wind at speed, mirroring updateAmbience). accel m/s^2
 *  (road-speed derivative, smoothed by the renderer) opens the
 *  filter under load and closes it braking, like the player voice. */
export function trafficVoicePlan(
  src: TrafficSource, listener: Listener, lvx: number, lvz: number,
  exposure: number, accel = 0,
): TrafficVoicePlan {
  const p = TRAFFIC_PROFILES[src.kind];
  const speed = Math.abs(isFinite(src.roadSpeed) ? src.roadSpeed : 0);
  const speedFrac = clamp01(speed / p.cruiseRef);
  const load = clamp01(0.35 + (isFinite(accel) ? accel : 0) * 0.25);
  const sp = spatialize(listener, src.x, src.z, p.knee, p.peak);
  // Effort: idle is quieter than cruise at the same distance, so a
  // gaadi braking to a stop beside the hero settles, not just slows.
  const effort = 0.55 + 0.45 * speedFrac;
  const gain = sp.gain * effort * clamp01(exposure);
  const doppler = dopplerRatio(listener, lvx, lvz, src.x, src.z, src.vx, src.vz);
  const rpm = trafficRpm(src.kind, src.roadSpeed);
  const ep = EXHAUST_PROFILES[src.kind];
  // Drive78 lane12: true firing rate, no 16Hz floor (stopped
  // auto 9.74Hz was rendered 16Hz against 9.74Hz putter AM).
  const fundamental = (rpm / 60) * ep.firing * doppler;
  const spec = SPECS[src.kind];
  const rpmFrac = spec.redline > spec.idleRpm
    ? (rpm - spec.idleRpm) / (spec.redline - spec.idleRpm) : 0;
  // Shared identity plan: same filter/putter/lope/exhaust band the
  // player voice renders for this kind (wD).
  const xplan = exhaustVoicePlan(src.kind, { rpmFrac, load,
    accel: isFinite(accel) ? accel : 0 }); // Drive68 lane13 pull
  const baseFilter = xplan.filterHz;
  // Air absorption: highs die with distance (hornBack law, gentler),
  // so approach brightens and departure muffles even at equal gain.
  const airCap = clamp(3800 - sp.dist * 38, 650, 3800);
  // w51 idle sub-bass fix (w39 flag 1): stopped, the full player
  // harm[1] tap + 35 Hz highpass carry idle pitch into the
  // 60-400 Hz band laptop speakers reproduce and strip the <60 Hz
  // energy that only pumps the compressor; both fade linearly
  // with speedFrac (tap off, highpass 6 Hz near-transparent at
  // cruise) so pull-away crossfades as the fundamental itself
  // rises into the audible band and cruise balance is untouched.
  const idleWeight = 1 - speedFrac;
  return {
    gain, pan: sp.pan, dist: sp.dist, doppler, rpm,
    fundamental, harmHz: fundamental * 2,
    // Drive94: 2nd-harmonic ratio rides the shared plan tilt
    // (was static ep.harm[0] in the renderer); harm3 idle tap
    // below keeps its legacy law/pins.
    harmGain: xplan.partials.fund > 0
      ? xplan.partials.harm[0] / xplan.partials.fund : ep.harm[0],
    harm3Hz: fundamental * 3,
    harm3Gain: ep.harm[1] * idleWeight,
    highpassHz: 6 + 29 * idleWeight,
    // Putter AM rate doppler-shifts with the carrier (it is part of
    // the emitted waveform), depth mirrors the player voice.
    putterHz: Math.max(4, (rpm / 60) * ep.firing) * doppler,
    // Full plan depth (was halved): a passing tractor/auto now
    // chugs like the player's own, easing with rpm in the plan.
    putterDepth: xplan.putterDepth,
    lopeHz: Math.max(2, (rpm / 60) * ep.firing) * doppler / 2,
    lopeDepth: xplan.lopeDepth,
    filterHz: Math.min(baseFilter, airCap),
    // Tyre/exhaust whoosh inside the voice gain: the pass-by body.
    noiseGain: 0.55 * Math.pow(speedFrac, 1.2),
    // Exhaust band per kind (nasal auto high, diesel low), opening
    // with speed; was one 650+55*speed law for every gaadi (wD).
    noiseHz: clamp(xplan.exhaustHz * (1.1 + 0.7 * speedFrac),
      240, 2200) * doppler,
  };
}

interface Voice {
  key: string | null; kind: VehicleId | null;
  lastRoadSpeed: number; accelSm: number; lastGain: number;
  osc: OscillatorNode; harmOsc: OscillatorNode; harmGain: GainNode;
  harm3Osc: OscillatorNode; harm3Gain: GainNode;
  filter: BiquadFilterNode; highpass: BiquadFilterNode;
  putterGain: GainNode;
  putterLfo: OscillatorNode; putterDepth: GainNode;
  lopeLfo: OscillatorNode; lopeDepth: GainNode; // Drive61 wD
  noiseGain: GainNode; noiseFilter: BiquadFilterNode;
  gain: GainNode; pan: StereoPannerNode;
}

/** Fixed pool of passing-engine voices on GameAudio's ducked bus.
 *  Per voice: fundamental + 2nd harmonic -> lowpass -> putter AM,
 *  plus idle-weighted 3rd harmonic (w51) and a 6-35 Hz highpass
 *  after the putter (player-voice order), plus bandpassed tyre
 *  noise, -> gain -> pan -> bus. 15 nodes x 4, always running at
 *  gain 0 when unassigned/far (no start/stop
 *  churn, no click on entry). */
export class TrafficEngineVoices {
  private voices: Voice[] = [];

  constructor(ctx: AudioContext, dest: AudioNode, noiseBuf: AudioBuffer) {
    for (let i = 0; i < TRAFFIC_VOICE_COUNT; i++) {
      const osc = ctx.createOscillator();
      const harmOsc = ctx.createOscillator();
      const harmGain = ctx.createGain(); harmGain.gain.value = 0;
      const harm3Osc = ctx.createOscillator();
      const harm3Gain = ctx.createGain(); harm3Gain.gain.value = 0;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass'; filter.Q.value = 1.0; filter.frequency.value = 500;
      // w51: 35 Hz at idle -> 6 Hz at cruise (plan.highpassHz),
      // Q0.5 exactly as the player engine highpass in audio.ts.
      const highpass = ctx.createBiquadFilter();
      highpass.type = 'highpass'; highpass.Q.value = 0.5;
      highpass.frequency.value = 35;
      const putterGain = ctx.createGain(); putterGain.gain.value = 1;
      const putterLfo = ctx.createOscillator(); putterLfo.type = 'sine';
      const putterDepth = ctx.createGain(); putterDepth.gain.value = 0;
      putterLfo.connect(putterDepth).connect(putterGain.gain);
      const lopeLfo = ctx.createOscillator(); lopeLfo.type = 'sine';
      const lopeDepth = ctx.createGain(); lopeDepth.gain.value = 0;
      lopeLfo.connect(lopeDepth).connect(putterGain.gain);
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = noiseBuf; noiseSrc.loop = true;
      const noiseFilter = ctx.createBiquadFilter();
      noiseFilter.type = 'bandpass'; noiseFilter.Q.value = 0.6;
      noiseFilter.frequency.value = 800;
      const noiseGain = ctx.createGain(); noiseGain.gain.value = 0;
      const gain = ctx.createGain(); gain.gain.value = 0;
      const pan = ctx.createStereoPanner();
      osc.connect(filter);
      harmOsc.connect(harmGain).connect(filter);
      harm3Osc.connect(harm3Gain).connect(filter);
      filter.connect(putterGain).connect(highpass).connect(gain);
      noiseSrc.connect(noiseFilter).connect(noiseGain).connect(gain);
      gain.connect(pan).connect(dest);
      osc.start(); harmOsc.start(); harm3Osc.start(); putterLfo.start(); lopeLfo.start();
      // Random loop offset per voice (Drive24 w17 decorrelation).
      noiseSrc.start(0, Math.random() * 2);
      this.voices.push({
        key: null, kind: null, lastRoadSpeed: 0, accelSm: 0, lastGain: 0,
        osc, harmOsc, harmGain, harm3Osc, harm3Gain,
        filter, highpass, putterGain, putterLfo,
        putterDepth, lopeLfo, lopeDepth,
        noiseGain, noiseFilter, gain, pan,
      });
    }
  }

  /** Per-frame. sources = driver traffic only (caller filters);
   *  listener velocity is world m/s for doppler. Loudest
   *  TRAFFIC_VOICE_COUNT sources win; the rest stay silent. */
  update(sources: TrafficSource[], listener: Listener,
         lvx: number, lvz: number, exposure: number, dt: number): void {
    const step = clamp(dt, 0, 0.1);
    const seen = new Set<string>();
    const planned = sources
      .filter(s => s && !seen.has(s.key) && seen.add(s.key)
        && TRAFFIC_PROFILES[s.kind].peak > 0)
      .map(s => ({ s, plan: trafficVoicePlan(s, listener, lvx, lvz, exposure) }))
      .sort((a, b) => b.plan.gain - a.plan.gain)
      .slice(0, TRAFFIC_VOICE_COUNT);
    const liveKeys = new Set(planned.map(p => p.s.key));
    // Voices whose gaadi left (hijack/respawn/far cut) fade and free.
    for (const v of this.voices) {
      if (v.key !== null && !liveKeys.has(v.key)) {
        v.key = null; v.kind = null; v.lastGain = 0; v.accelSm = 0;
        v.gain.gain.setTargetAtTime(0, v.osc.context.currentTime, 0.08);
      }
    }
    for (const { s } of planned) {
      let v = this.voices.find(x => x.key === s.key);
      let assigned = false;
      if (!v) {
        v = this.voices.find(x => x.key === null)
          ?? this.voices.reduce((a, b) => (a.lastGain <= b.lastGain ? a : b));
        v.key = s.key; v.kind = null; v.accelSm = 0;
        v.lastRoadSpeed = s.roadSpeed; assigned = true;
      }
      // Accel from road-speed derivative (load/filter character);
      // smoothed so brake-light flicker does not chirp the filter.
      const accelRaw = step > 0
        ? clamp((s.roadSpeed - v.lastRoadSpeed) / step, -6, 6) : 0;
      v.accelSm += (accelRaw - v.accelSm) * (1 - Math.exp(-step / 0.25));
      v.lastRoadSpeed = s.roadSpeed;
      const plan = trafficVoicePlan(s, listener, lvx, lvz, exposure, v.accelSm);
      const t = v.osc.context.currentTime;
      if (v.kind !== s.kind) {
        v.kind = s.kind;
        const wave = EXHAUST_PROFILES[s.kind].wave;
        v.osc.type = wave; v.harmOsc.type = wave; v.harm3Osc.type = wave;
      }
      // Drive94: effort tilt varies per frame, not only on kind
      // change (the old static ep.harm[0] could set once).
      v.harmGain.gain.setTargetAtTime(plan.harmGain, t, 0.05);
      const audible = plan.gain >= TRAFFIC_AUDIBLE_GAIN;
      v.lastGain = audible ? plan.gain : 0;
      // Gain tc slower on (re)assignment: a stolen voice dips in as
      // the new gaadi instead of morphing pitch at full level.
      v.gain.gain.setTargetAtTime(v.lastGain, t, assigned ? 0.09 : 0.06);
      v.pan.pan.setTargetAtTime(plan.pan, t, 0.03);
      v.osc.frequency.setTargetAtTime(plan.fundamental, t, 0.045);
      v.harmOsc.frequency.setTargetAtTime(plan.harmHz, t, 0.045);
      // w51: tap gain + highpass corner ride idleWeight per frame
      // (braking in / pulling away crossfades, no switching click).
      v.harm3Osc.frequency.setTargetAtTime(plan.harm3Hz, t, 0.045);
      v.harm3Gain.gain.setTargetAtTime(plan.harm3Gain, t, 0.05);
      v.highpass.frequency.setTargetAtTime(plan.highpassHz, t, 0.06);
      v.putterLfo.frequency.setTargetAtTime(plan.putterHz, t, 0.045);
      v.putterDepth.gain.setTargetAtTime(plan.putterDepth, t, 0.06);
      v.lopeLfo.frequency.setTargetAtTime(plan.lopeHz, t, 0.045);
      v.lopeDepth.gain.setTargetAtTime(plan.lopeDepth, t, 0.06);
      v.putterGain.gain.setTargetAtTime(
        1 - plan.putterDepth - plan.lopeDepth, t, 0.06);
      v.filter.frequency.setTargetAtTime(plan.filterHz, t, 0.06);
      v.noiseGain.gain.setTargetAtTime(plan.noiseGain, t, 0.06);
      v.noiseFilter.frequency.setTargetAtTime(plan.noiseHz, t, 0.045);
    }
  }
}
