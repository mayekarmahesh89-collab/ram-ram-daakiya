// Drive30 w03 animal audio spec tests: pure table + spatial law.
// WebAudio rendering is verified by ear in real Chrome, never here.
// Run: node --experimental-strip-types src/ui/animalAudio.test.ts
declare const process: { exit(code: number): never };
import { ANIMAL_VOICES, animalRenderMix } from './animalVoices.ts';
import { spatialize } from './soundscape.ts';

let fails = 0;
const ok = (n: string, c: boolean, x = '') => {
  console.log(`${c ? 'PASS' : 'FAIL'} ${n} ${x}`); if (!c) fails++; };

// Every id animals.ts can emit has a voice; no orphan voices.
const emitted = ['cow-moo', 'buffalo-snort', 'goat-bleat',
  'dog-bark', 'dog-yelp', 'horse-neigh',
  'buffalo-bellow', 'horse-snort', 'dog-whine']; // Drive37 X09
ok('all emitted ids have voices', emitted.every(id => !!ANIMAL_VOICES[id]));
ok('no orphan voices', Object.keys(ANIMAL_VOICES)
  .every(id => emitted.includes(id)), Object.keys(ANIMAL_VOICES).join(','));
ok('peaks within placed-source law (yelp cap .18)',
  Object.entries(ANIMAL_VOICES).every(([id, v]) =>
    v.peak <= (id === 'dog-yelp' ? .18 : .14) && v.peak > 0));
ok('durations/freq sane', Object.values(ANIMAL_VOICES).every(v =>
  v.dur >= .1 && v.dur <= 1.1 && v.f0 > 40 && v.f1 > 40 && v.knee >= 10));
ok('species character: moo low/long, bleat AM, snort noise',
  ANIMAL_VOICES['cow-moo'].f0 < 150 && ANIMAL_VOICES['cow-moo'].dur > .8 &&
  ANIMAL_VOICES['goat-bleat'].amHz >= 15 &&
  ANIMAL_VOICES['buffalo-snort'].noise > .7 &&
  ANIMAL_VOICES['dog-bark'].pulses === 2);
// Distance law: contact loud, 30m faint, pan sides correct.
const L = { x: 0, z: 0, heading: 0 };
const moo = ANIMAL_VOICES['cow-moo'];
const near = spatialize(L, 0, 3, moo.knee, moo.peak);
const far = spatialize(L, 0, 30, moo.knee, moo.peak);
ok('gain falls with distance', near.gain > far.gain * 3,
  `near=${near.gain.toFixed(3)} far=${far.gain.toFixed(3)}`);
ok('pan clamped, sides signed',
  spatialize(L, -10, 0, moo.knee, moo.peak).pan > 0 &&
  spatialize(L, 10, 0, moo.knee, moo.peak).pan < 0);
// Unknown id has no spec => GameAudio.animal() no-ops on it (and
// pre-resume/muted); that guard is code-reviewed, not run here —
// audio.ts cannot load under strip-types (extensionless imports).
ok('unknown id has no voice spec', !ANIMAL_VOICES['dragon-roar']);
// Drive54 w07 render mix: component sum + tremolo peak must equal
// the spec peak exactly (was 1.84-1.85x for moo/bellow), trough
// ratio must equal 1-amDepth (was .68 bleat / .70 neigh against
// spec .45/.50), and component ratios must be preserved.
const mixes = Object.entries(ANIMAL_VOICES)
  .map(([id, v]) => [id, v, animalRenderMix(v)] as const);
ok('render peak bound = spec peak for every voice',
  mixes.every(([, v, m]) => Math.abs(
    v.peak * (m.osc + m.harm2 + m.harm3 + m.noise) * (m.env + m.am)
    - v.peak) < 1e-9),
  mixes.map(([id, v, m]) => `${id}=${(v.peak * (m.osc + m.harm2
    + m.harm3 + m.noise) * (m.env + m.am)).toFixed(3)}`).join(' '));
ok('tremolo trough ratio = 1-amDepth, never negative',
  mixes.every(([, v, m]) => m.env - m.am >= 0 && Math.abs(
    (m.env - m.am) / (m.env + m.am) - (1 - v.amDepth)) < 1e-9));
const mooMix = animalRenderMix(ANIMAL_VOICES['cow-moo']);
ok('moo partial/noise ratios preserved under normalisation',
  Math.abs(mooMix.harm2 / mooMix.osc - .5) < 1e-9 &&
  Math.abs(mooMix.harm3 / mooMix.osc - .25) < 1e-9 &&
  Math.abs(mooMix.noise / mooMix.osc - .08 / .92) < 1e-9,
  `osc=${mooMix.osc.toFixed(3)} harm2=${mooMix.harm2.toFixed(3)}`);
ok('non-low voices get no partials; snort stays noise-led',
  mixes.every(([, v, m]) => v.f0 >= 200
    ? m.harm2 === 0 && m.harm3 === 0 : m.harm2 > 0) &&
  animalRenderMix(ANIMAL_VOICES['buffalo-snort']).noise > .7);
ok('no-AM voices render at env 1, am 0',
  mixes.every(([, v, m]) => v.amHz > 0 || (m.env === 1 && m.am === 0)));
console.log(fails ? `${fails} FAIL` : 'ALL PASS');
process.exit(fails ? 1 : 0);
