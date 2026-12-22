// Drive30 w03 animal voice specs — pure table, no WebAudio/DOM, so
// levels/durations unit-test headless (audio.ts itself uses vite-
// style extensionless imports and cannot load under strip-types).
// GameAudio.animal() in audio.ts renders these; ids are emitted by
// world/animals.ts onSound (honk look-up, vehicle hit, ambient).

/** Drive30 w03 animal voices (ids emitted by world/animals.ts
 *  onSound: honk look-up, vehicle hit, sparse ambient). Pure spec
 *  table so levels/durations are unit-tested headless; GameAudio.
 *  animal() renders it. Peak law mirrors soundscape placed sources
 *  (<=0.12 pre-master at source) except hit yelp/bark which must
 *  cut through engine noise at contact distance — capped 0.18.
 *  knee = distance-gain knee (spatialize curve), metres. */
export interface AnimalVoice {
  wave: OscillatorType; f0: number; f1: number; dur: number;
  peak: number; knee: number;
  filter: BiquadFilterType; filterHz: number; q: number;
  /** Tremolo/bleat AM rate Hz + depth 0..1 (0 = none). */
  amHz: number; amDepth: number;
  /** Noise-breath mix 0..1 (snort is mostly noise). */
  noise: number; pulses: number;
}
export const ANIMAL_VOICES: Record<string, AnimalVoice> = {
  // Desi cow moo: low saw gliding down, muffled, long.
  'cow-moo': { wave: 'sawtooth', f0: 118, f1: 82, dur: .95, peak: .12,
    knee: 16, filter: 'lowpass', filterHz: 620, q: .8, amHz: 6, amDepth: .25, noise: .08, pulses: 1 },
  // Buffalo snort: breath blast, barely pitched.
  'buffalo-snort': { wave: 'sine', f0: 74, f1: 58, dur: .38, peak: .12,
    knee: 12, filter: 'bandpass', filterHz: 480, q: .7, amHz: 0, amDepth: 0, noise: .85, pulses: 2 },
  // Goat bleat: nasal square, fast vibrato AM is the bleat.
  'goat-bleat': { wave: 'square', f0: 640, f1: 470, dur: .48, peak: .10,
    knee: 13, filter: 'bandpass', filterHz: 1250, q: 1.6, amHz: 19, amDepth: .55, noise: .05, pulses: 1 },
  // Street dog bark: two short descending yaps.
  'dog-bark': { wave: 'sawtooth', f0: 390, f1: 210, dur: .13, peak: .14,
    knee: 15, filter: 'bandpass', filterHz: 920, q: 1.1, amHz: 0, amDepth: 0, noise: .18, pulses: 2 },
  // Dog yelp (hit): high rising-falling cry, must read over engine.
  'dog-yelp': { wave: 'sawtooth', f0: 880, f1: 620, dur: .30, peak: .18,
    knee: 15, filter: 'bandpass', filterHz: 1800, q: 1.4, amHz: 28, amDepth: .4, noise: .05, pulses: 1 },
  // Horse neigh: whinny = pitch arc + strong tremolo.
  'horse-neigh': { wave: 'sawtooth', f0: 720, f1: 430, dur: .85, peak: .12,
    knee: 18, filter: 'bandpass', filterHz: 1500, q: 1.2, amHz: 24, amDepth: .5, noise: .12, pulses: 1 },
  // Drive37 X09: buffalo bellow — the deep moo the snort never was.
  'buffalo-bellow': { wave: 'sawtooth', f0: 92, f1: 64, dur: 1.05, peak: .13,
    knee: 18, filter: 'lowpass', filterHz: 480, q: .9, amHz: 5, amDepth: .3, noise: .10, pulses: 1 },
  // Horse snort: short breath blast, alert/approach.
  'horse-snort': { wave: 'sine', f0: 180, f1: 120, dur: .30, peak: .11,
    knee: 12, filter: 'bandpass', filterHz: 800, q: .7, amHz: 0, amDepth: 0, noise: .8, pulses: 2 },
  // Dog whine: curious/pleading, the trot-up-to-player voice.
  'dog-whine': { wave: 'sine', f0: 620, f1: 880, dur: .42, peak: .08,
    knee: 10, filter: 'bandpass', filterHz: 1600, q: 1.2, amHz: 11, amDepth: .35, noise: .03, pulses: 1 },
};

/** Drive54 w07 render mix, fractions of the spatialised peak.
 *  The old render stacked components unnormalised: fundamental
 *  (1-noise) + Drive43 low-voice partials (.5/.25 of that) + noise
 *  summed to 1.69 for cow-moo / 1.68 for buffalo-bellow, and the
 *  AM LFO was ADDED to the envelope gain at amDepth*.35, so moo/
 *  bellow rendered at 1.84-1.85x their spec peak (0.22-0.24
 *  pre-master, past the <=0.12 placed-source law, into the
 *  limiter) while the bleat/whinny tremolo that IS the voice
 *  only dipped to a .68-.70 trough ratio against the spec's
 *  .45-.50 — and, depth being absolute, it outlived the decaying
 *  envelope and phase-flipped the tail. This plan keeps every
 *  component ratio (partial shares, noise share) but normalises
 *  their sum to 1, and expresses tremolo as a series multiplier
 *  env +/- am with env+am = 1 and trough ratio
 *  (env-am)/(env+am) = 1-amDepth exactly, at every point of the
 *  envelope. Peak bound is therefore the spec peak, no more. */
export interface AnimalRenderMix {
  osc: number; harm2: number; harm3: number; noise: number;
  /** Series tremolo node: base gain env, LFO depth am. */
  env: number; am: number;
}
export function animalRenderMix(v: AnimalVoice): AnimalRenderMix {
  const clamp01 = (x: number) =>
    isFinite(x) ? Math.max(0, Math.min(1, x)) : 0;
  const noise = clamp01(v.noise), tone = 1 - noise;
  const low = v.f0 < 200; // Drive43 laptop-rolloff partials
  const raw = {
    osc: tone,
    harm2: low ? tone * .5 : 0,
    harm3: low ? tone * .25 : 0,
    noise,
  };
  const sum = raw.osc + raw.harm2 + raw.harm3 + raw.noise;
  const d = clamp01(v.amDepth);
  return {
    osc: raw.osc / sum, harm2: raw.harm2 / sum,
    harm3: raw.harm3 / sum, noise: raw.noise / sum,
    env: 1 - d / 2, am: d / 2,
  };
}
