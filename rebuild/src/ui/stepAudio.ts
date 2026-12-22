// Drive37 X09 — footsteps + animal footfalls/voices, pure spec layer.
// No WebAudio/DOM/THREE: every number unit-tests headless under
// strip-types (audio.ts cannot, extensionless imports). GameAudio
// renders these plans; world/animals.ts emits the events.
//
// Why: pre-X09 hero footsteps had 5 voices for 14 surface kinds
// (kharanja brick, sand, mud, rocky all borrowed dirt/field), one
// instant-attack noise burst (click, no heel->toe), binary run gain,
// and animals moved in total silence — no hoof/paw contact at all,
// identical pitch on every moo/bark, no distance muffling.

/** One noise transient of a footstep (heel strike, then toe roll). */
export interface StepTransient {
  delay: number;        // s after footfall
  filter: 'lowpass' | 'bandpass' | 'highpass';
  freq: number; q: number;
  gain: number;         // pre-master peak at walk speed
  decay: number;        // s to near-silence
}
export interface FootstepSpec {
  heel: StepTransient;
  toe: StepTransient | null;  // null = single soft contact (sand/grass)
  thudHz: number;             // heel body thump start Hz, 0 = none
  thudGain: number;
  /** Extra squelch/splash tail (mud/water): delayed wet noise. */
  wet: StepTransient | null;
}

const T = (delay: number, filter: StepTransient['filter'], freq: number,
  q: number, gain: number, decay: number): StepTransient =>
  ({ delay, filter, freq, q, gain, decay });

/** Keyed by canonical SurfaceKind (world/height.ts) PLUS the legacy
 *  sound ids (tarmac/dirt/field) so old callers keep working.
 *  Gains pre-master; master is 0.18 behind a limiter, hero steps sit
 *  under engine but above ambience bed (~0.055). */
export const FOOTSTEPS: Record<string, FootstepSpec> = {
  // Pucca road: hard tap, clear heel thud, short toe tick.
  pucca: { heel: T(0, 'bandpass', 1050, 1.1, .15, .06),
    toe: T(.055, 'bandpass', 1600, 1.4, .05, .04),
    thudHz: 98, thudGain: .10, wet: null },
  // Kharanja brick paving: hollow clack, brighter + ringier than pucca.
  kharanja: { heel: T(0, 'bandpass', 1450, 2.2, .14, .07),
    toe: T(.06, 'bandpass', 2100, 2.6, .05, .05),
    thudHz: 120, thudGain: .06, wet: null },
  // Kachcha dirt track: dry crunch, the village default.
  kachcha: { heel: T(0, 'lowpass', 720, .7, .28, .12),
    toe: T(.07, 'lowpass', 520, .7, .12, .09),
    thudHz: 82, thudGain: .08, wet: null },
  // Patri silt shoulder: softer, dustier than kachcha.
  patri: { heel: T(0, 'lowpass', 560, .7, .24, .13),
    toe: T(.07, 'lowpass', 430, .7, .10, .10),
    thudHz: 76, thudGain: .07, wet: null },
  // Bund field ridge: grassy dirt, swish over crunch.
  bund: { heel: T(0, 'bandpass', 900, .6, .20, .14),
    toe: T(.07, 'bandpass', 1800, .6, .07, .12),
    thudHz: 72, thudGain: .06, wet: null },
  // Crop: stalk rustle dominates, foot barely thuds.
  crop: { heel: T(0, 'bandpass', 2600, .5, .16, .20),
    toe: T(.09, 'bandpass', 3400, .5, .09, .18),
    thudHz: 0, thudGain: 0, wet: null },
  // Ploughed clods: heavy dull crumble.
  ploughed: { heel: T(0, 'lowpass', 400, .8, .32, .16),
    toe: T(.08, 'lowpass', 320, .8, .14, .12),
    thudHz: 64, thudGain: .09, wet: null },
  // Sand: soft shush, no heel/toe split, no thud.
  sand: { heel: T(0, 'bandpass', 1100, .4, .15, .22),
    toe: null, thudHz: 0, thudGain: 0, wet: null },
  // Mud: dull plant + delayed squelch as the boot pulls free.
  mud: { heel: T(0, 'lowpass', 380, .8, .26, .14),
    toe: null, thudHz: 58, thudGain: .08,
    wet: T(.16, 'bandpass', 650, 1.8, .13, .20) },
  // Rocky: stone clatter — bright, spiky, short.
  rocky: { heel: T(0, 'bandpass', 1900, 1.8, .16, .07),
    toe: T(.05, 'bandpass', 2600, 2.2, .08, .06),
    thudHz: 90, thudGain: .05, wet: null },
  // Ford: shallow water over stone — splash + faint clack.
  ford: { heel: T(0, 'bandpass', 1500, .6, .26, .24),
    toe: T(.07, 'bandpass', 900, .8, .10, .12),
    thudHz: 0, thudGain: 0,
    wet: T(.13, 'bandpass', 2100, .5, .10, .22) },
  // Johad pond edge: deep soft splash, slow.
  johad: { heel: T(0, 'bandpass', 950, .5, .28, .34),
    toe: null, thudHz: 0, thudGain: 0,
    wet: T(.18, 'bandpass', 1400, .5, .12, .30) },
  grass: { heel: T(0, 'bandpass', 2300, .6, .13, .16),
    toe: T(.08, 'bandpass', 3000, .6, .05, .13),
    thudHz: 0, thudGain: 0, wet: null },
  water: { heel: T(0, 'bandpass', 1350, .6, .30, .27),
    toe: T(.08, 'bandpass', 1800, .5, .12, .20),
    thudHz: 0, thudGain: 0,
    wet: T(.15, 'bandpass', 2400, .5, .09, .24) },
};
// Legacy sound ids (height.ts SURFACES.sound, old callers/tests).
FOOTSTEPS.tarmac = FOOTSTEPS.pucca;
FOOTSTEPS.dirt = FOOTSTEPS.kachcha;
FOOTSTEPS.field = FOOTSTEPS.ploughed;

export const footstepSpec = (surface: string): FootstepSpec =>
  FOOTSTEPS[surface] ?? FOOTSTEPS.kachcha;

/** Drive52 w08 routing: which voice a boot actually gets. Main's
 *  blanket `depth > .04 ? 'water'` shadowed the ford/johad specs:
 *  the ford slab sits ~.22 m under the canal and surfaceAt only
 *  returns 'johad' at depth <= .25, so both wet specs were
 *  reachable only in a <=.04 m ring where their splash is wrong.
 *  Ford/johad kinds already encode wet ground — keep them; the
 *  water override still wins on every dry kind (canal bed read
 *  as mud/patri, flooded kachcha). NaN depth = dry. */
export function footstepKind(kind: string, depthM: number): string {
  if (kind === 'ford' || kind === 'johad') return kind;
  return isFinite(depthM) && depthM > .04 ? 'water' : kind;
}

/** Continuous speed law (was binary run x1.35): creep is quiet,
 *  sprint lands hard. speed m/s -> gain multiplier, clamped. */
export function stepSpeedGain(speed: number): number {
  const s = Math.abs(isFinite(speed) ? speed : 0);
  return Math.max(.35, Math.min(1.65, .45 + s * .28));
}
/** Toe delay shortens as cadence rises (heel-toe roll compresses). */
export function toeDelayScale(speed: number): number {
  const s = Math.abs(isFinite(speed) ? speed : 0);
  return Math.max(.45, Math.min(1, 1.15 - s * .13));
}

/** Deterministic per-step variation from a 0..1 roll: freq +-12%,
 *  gain 0.82..1.15. Same roll = same step (testable, no Math.random
 *  in the spec layer). */
export function varyStep(spec: FootstepSpec, roll: number,
  speed: number): { transients: StepTransient[]; thudHz: number;
  thudGain: number } {
  const r = Math.max(0, Math.min(1, isFinite(roll) ? roll : .5));
  const fMul = .88 + r * .24, gMul = (.82 + r * .33) * stepSpeedGain(speed);
  const td = toeDelayScale(speed);
  const out: StepTransient[] = [];
  const push = (t: StepTransient | null, isToe: boolean) => {
    if (!t) return;
    out.push({ ...t, freq: t.freq * fMul, gain: t.gain * gMul,
      delay: isToe ? t.delay * td : t.delay });
  };
  push(spec.heel, false); push(spec.toe, true); push(spec.wet, false);
  return { transients: out, thudHz: spec.thudHz * (.92 + r * .16),
    thudGain: spec.thudGain * gMul };
}

// ---- Animal footfalls -------------------------------------------------
export interface AnimalStepSpec {
  peak: number;      // pre-master at source
  knee: number;      // spatialize distance knee, m
  filter: 'lowpass' | 'bandpass';
  freq: number; q: number; decay: number;
  thudHz: number; thudGain: number; // body-weight thump, 0 = none
  /** Cloven/hoof double-click: second transient delay s, 0 = single. */
  clickDelay: number; clickGain: number;
}
/** Hoof/paw contact per species. Buffalo/cow = heavy dull thud,
 *  horse = hard clop + click, goat = light cloven double-tick,
 *  dog = soft paw pad (quietest, shortest knee). */
export const ANIMAL_STEPS: Record<string, AnimalStepSpec> = {
  buffalo: { peak: .20, knee: 11, filter: 'lowpass', freq: 340, q: .8,
    decay: .16, thudHz: 54, thudGain: .16, clickDelay: 0, clickGain: 0 },
  cow: { peak: .17, knee: 11, filter: 'lowpass', freq: 400, q: .8,
    decay: .14, thudHz: 62, thudGain: .13, clickDelay: .035, clickGain: .35 },
  horse: { peak: .19, knee: 14, filter: 'bandpass', freq: 1250, q: 1.6,
    decay: .09, thudHz: 78, thudGain: .10, clickDelay: .045, clickGain: .55 },
  goat: { peak: .10, knee: 9, filter: 'bandpass', freq: 1750, q: 2.0,
    decay: .06, thudHz: 0, thudGain: 0, clickDelay: .04, clickGain: .7 },
  dog: { peak: .07, knee: 8, filter: 'lowpass', freq: 650, q: .7,
    decay: .07, thudHz: 0, thudGain: 0, clickDelay: 0, clickGain: 0 },
};
export const animalStepSpec = (sp: string): AnimalStepSpec | null =>
  ANIMAL_STEPS[sp] ?? null;

/** Leg-shader phase (animals.ts) swings diagonal pairs as
 *  sin(phase) / sin(phase+pi); a pair plants at its forward extreme,
 *  phase = pi/2 and 3pi/2 (mod 2pi). Returns how many plant
 *  crossings lie in (prev, next] — 0, 1, or more on a dt spike.
 *  Caller caps audible footfalls; this only counts truth. */
export function footfallCrossings(prev: number, next: number): number {
  if (!isFinite(prev) || !isFinite(next) || next <= prev) return 0;
  const count = (off: number) =>
    Math.floor((next - off) / (Math.PI * 2)) -
    Math.floor((prev - off) / (Math.PI * 2));
  return count(Math.PI / 2) + count(Math.PI * 1.5);
}

// ---- Shared spatial/voice law ----------------------------------------
/** Air absorption: distant voices/footfalls lose top end, not just
 *  gain (pre-X09 a moo at 30 m was as bright as at 3 m). Hz. */
export function distanceLowpassHz(dist: number): number {
  const d = Math.max(0, isFinite(dist) ? dist : 0);
  return Math.max(500, 9000 / (1 + d * .16));
}
/** Per-individual pitch: stable hash of a seed string -> 0.92..1.08,
 *  so buffalo-0 does not moo at buffalo-1's exact pitch forever. */
export function voicePitchMul(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619);
  }
  return .92 + ((h >>> 0) % 1000) / 1000 * .16;
}
/** Audible gate shared by animal voices + footfalls: below this
 *  pre-master gain a one-shot is inaudible under ambience and must
 *  not eat rate limits / voice budget. */
export const AUDIBLE_FLOOR = .004;

/** Drive49 w09 animal-footfall voice budget: min 45 ms between
 *  contacts, burst cap 6, leak 14/s sustained. Pure state machine
 *  (was inline in GameAudio.animalStep, untestable). The old code
 *  decayed `voices` by (t - lastAcceptedAt) * 14 on EVERY audible
 *  call without advancing that stamp on blocked calls, so the
 *  same elapsed time was decayed again each frame — quadratically
 *  at high fps. A herd calling every frame for 2 s got 40 accepts
 *  at 60 fps / 44 at 240 fps (20-22/s, the 45 ms refractory alone)
 *  instead of the intended 34 (burst + 14/s); at 30 fps it
 *  accidentally got 30. Decay now keys off its own stamp, updated
 *  on every try, so elapsed time decays exactly once. */
export interface StepBudget {
  lastAt: number;   // last ACCEPTED footfall (refractory stamp)
  decayAt: number;  // last decay accounting (every try)
  voices: number;   // leaky count
}
export const newStepBudget = (): StepBudget =>
  ({ lastAt: -9, decayAt: -9, voices: 0 });
export function stepBudgetTry(b: StepBudget, t: number): boolean {
  if (!isFinite(t)) return false;
  b.voices = Math.max(0, b.voices - Math.max(0, t - b.decayAt) * 14);
  b.decayAt = Math.max(b.decayAt, t);
  if (t - b.lastAt < .045 || b.voices >= 6) return false;
  b.lastAt = t; b.voices++;
  return true;
}
