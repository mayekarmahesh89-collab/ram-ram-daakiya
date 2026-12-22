// Drive37 X09 step-audio spec tests. WebAudio rendering verified by
// ear in real Chrome, never here.
// Run: node --experimental-strip-types src/ui/stepAudio.test.ts
declare const process: { exit(code: number): never };
import { FOOTSTEPS, footstepSpec, footstepKind, stepSpeedGain, toeDelayScale,
  varyStep, ANIMAL_STEPS, animalStepSpec, footfallCrossings,
  distanceLowpassHz, voicePitchMul, AUDIBLE_FLOOR,
  newStepBudget, stepBudgetTry } from './stepAudio.ts';

let fails = 0;
const ok = (n: string, c: boolean, x = '') => {
  console.log(`${c ? 'PASS' : 'FAIL'} ${n} ${x}`); if (!c) fails++; };

// Every canonical SurfaceKind (height.ts) has its OWN voice now.
const kinds = ['pucca', 'kharanja', 'kachcha', 'patri', 'bund', 'crop',
  'ploughed', 'sand', 'mud', 'rocky', 'ford', 'johad', 'grass', 'water'];
ok('all 14 surface kinds voiced', kinds.every(k => !!FOOTSTEPS[k]));
ok('no two kinds share a spec object',
  new Set(kinds.map(k => FOOTSTEPS[k])).size === kinds.length);
ok('legacy ids alias', FOOTSTEPS.tarmac === FOOTSTEPS.pucca &&
  FOOTSTEPS.dirt === FOOTSTEPS.kachcha && FOOTSTEPS.field === FOOTSTEPS.ploughed);
ok('unknown surface falls back to kachcha',
  footstepSpec('lava') === FOOTSTEPS.kachcha);
ok('character: kharanja clacks brighter than pucca, mud squelches late',
  FOOTSTEPS.kharanja.heel.freq > FOOTSTEPS.pucca.heel.freq &&
  !!FOOTSTEPS.mud.wet && FOOTSTEPS.mud.wet!.delay >= .12 &&
  !!FOOTSTEPS.water.wet && !FOOTSTEPS.pucca.wet);
ok('soft surfaces have no thud, hard ones do',
  FOOTSTEPS.sand.thudGain === 0 && FOOTSTEPS.grass.thudGain === 0 &&
  FOOTSTEPS.pucca.thudGain > 0 && FOOTSTEPS.ploughed.thudHz < FOOTSTEPS.pucca.thudHz);
ok('all gains/decays sane', Object.values(FOOTSTEPS).every(s =>
  [s.heel, s.toe, s.wet].every(t => !t ||
    (t.gain > 0 && t.gain <= .35 && t.decay >= .03 && t.decay <= .4 &&
     t.freq >= 200 && t.freq <= 4000))));

// Speed law: continuous, monotonic, clamped, NaN-safe.
ok('speed gain monotonic + clamped',
  stepSpeedGain(.6) < stepSpeedGain(1.6) &&
  stepSpeedGain(1.6) < stepSpeedGain(4.6) &&
  stepSpeedGain(0) >= .35 && stepSpeedGain(30) <= 1.65 &&
  stepSpeedGain(NaN) === stepSpeedGain(0));
ok('toe delay compresses with speed',
  toeDelayScale(.8) > toeDelayScale(4.6) && toeDelayScale(30) >= .45);

// Variation: deterministic, bounded, heel before toe before wet.
const a = varyStep(FOOTSTEPS.mud, .3, 1.6), b = varyStep(FOOTSTEPS.mud, .3, 1.6);
ok('varyStep deterministic', JSON.stringify(a) === JSON.stringify(b));
ok('varyStep order heel<wet, gains scaled by speed',
  a.transients.length === 2 && a.transients[0].delay === 0 &&
  a.transients[1].delay > .1 &&
  varyStep(FOOTSTEPS.pucca, .5, 4.6).transients[0].gain >
  varyStep(FOOTSTEPS.pucca, .5, .8).transients[0].gain);
ok('varyStep freq within +-12% band',
  [0, .5, 1].every(r => { const f = varyStep(FOOTSTEPS.kachcha, r, 1.6)
    .transients[0].freq / FOOTSTEPS.kachcha.heel.freq;
    return f >= .88 && f <= 1.12; }));

// Animal footfalls: all species, mass ordering, click character.
ok('all 5 species have footfalls',
  ['buffalo', 'cow', 'horse', 'goat', 'dog'].every(sp => !!ANIMAL_STEPS[sp]));
ok('mass ordering buffalo>horse>goat>dog peak',
  ANIMAL_STEPS.buffalo.peak > ANIMAL_STEPS.horse.peak &&
  ANIMAL_STEPS.horse.peak > ANIMAL_STEPS.goat.peak &&
  ANIMAL_STEPS.goat.peak > ANIMAL_STEPS.dog.peak);
ok('horse/goat cloven click, buffalo/dog single',
  ANIMAL_STEPS.horse.clickDelay > 0 && ANIMAL_STEPS.goat.clickGain > .5 &&
  ANIMAL_STEPS.buffalo.clickDelay === 0 && ANIMAL_STEPS.dog.clickDelay === 0);
ok('unknown species null', animalStepSpec('dragon') === null);

// Phase crossings: plants at pi/2, 3pi/2 per cycle.
const TAU = Math.PI * 2;
ok('one cycle = 2 footfalls', footfallCrossings(0, TAU) === 2);
ok('half cycle from plant = 1', footfallCrossings(Math.PI / 2, Math.PI / 2 + Math.PI) === 1);
ok('no movement / backwards / NaN = 0',
  footfallCrossings(1, 1) === 0 && footfallCrossings(2, 1) === 0 &&
  footfallCrossings(NaN, 5) === 0);
ok('dt spike counts truth (3 cycles = 6)',
  footfallCrossings(0, TAU * 3) === 6);
ok('walk cadence sane: horse .8m/s leg .92 -> ~0.9 footfalls/s', (() => {
  const rate = .8 * 3.4 / .92; // animals.ts phase law
  return Math.abs(footfallCrossings(0, rate * 10) / 10 - .94) < .15; })());

// Distance muffling + per-individual pitch.
ok('lowpass falls with distance, floored',
  distanceLowpassHz(0) > distanceLowpassHz(10) &&
  distanceLowpassHz(10) > distanceLowpassHz(40) &&
  distanceLowpassHz(500) >= 500 && distanceLowpassHz(NaN) > 0);
ok('pitch mul stable per seed, in band, varies by individual',
  voicePitchMul('buffalo-0') === voicePitchMul('buffalo-0') &&
  voicePitchMul('buffalo-0') !== voicePitchMul('buffalo-1') &&
  ['cow-0', 'dog-3', 'horse-1', 'goat-4'].every(s => {
    const m = voicePitchMul(s); return m >= .92 && m <= 1.08; }));
ok('audible floor positive', AUDIBLE_FLOOR > 0 && AUDIBLE_FLOOR < .01);

// Drive49 w09 footfall budget: herd calling every frame for 2 s.
// Old inline decay re-decayed elapsed time on blocked calls:
// 40 accepts @60fps, 44 @240fps (refractory-only 20-22/s).
// Fixed: burst + 14/s leak = 34, fps-independent >=60fps.
{
  const herd = (fps: number) => {
    const b = newStepBudget(); let n = 0;
    for (let i = 0; i < fps * 2; i++)
      if (stepBudgetTry(b, i / fps)) n++;
    return n;
  };
  ok('budget herd 2s = 34 @60/120/240fps (was 40/40/44)',
    herd(60) === 34 && herd(120) === 34 && herd(240) === 34,
    `60:${herd(60)} 120:${herd(120)} 240:${herd(240)}`);
  ok('budget herd 2s @30fps <= 34 (frame-quantised refractory)',
    herd(30) <= 34, `30:${herd(30)}`);
  const b = newStepBudget();
  ok('budget refractory 45ms + NaN safe',
    stepBudgetTry(b, 0) && !stepBudgetTry(b, .044)
    && stepBudgetTry(b, .045) && !stepBudgetTry(b, NaN));
  // Sparse single animal never throttled: 2/s for 10 s all pass.
  const s = newStepBudget(); let n = 0;
  for (let i = 0; i < 20; i++) if (stepBudgetTry(s, i * .5)) n++;
  ok('budget sparse 2/s unthrottled', n === 20, `${n}/20`);
}

// Drive52 w08 routing: ford slab (~.22m under canal) and johad
// ring (kind only at depth <=.25) were shadowed by main's blanket
// depth>.04 water override; dry kinds in water still splash.
ok('w08 footstepKind: ford/johad keep wet spec, dry kind floods',
  footstepKind('ford', .22) === 'ford'
  && footstepKind('johad', .2) === 'johad'
  && footstepKind('mud', .2) === 'water'
  && footstepKind('kachcha', .05) === 'water'
  && footstepKind('kachcha', .04) === 'kachcha'
  && footstepKind('pucca', NaN) === 'pucca');

console.log(fails ? `${fails} FAIL` : 'ALL PASS');
process.exit(fails ? 1 : 0);
