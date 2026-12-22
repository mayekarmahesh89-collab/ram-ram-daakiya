// Drive28 B58 tests: pure scheduler/settings/spatial math only —
// WebAudio rendering is verified by ear in real Chrome (L9 B4 accept),
// never claimed from this file. Run:
//   node --experimental-strip-types src/ui/soundscape.test.ts
import {
  PLACE_SOURCES, SoundscapeScheduler, spatialize, voicePitchFor,
} from './soundscape.ts';
import {
  DEFAULT_AUDIO_SETTINGS, mergeAudioSettings, sanitizeAudioSettings,
} from './audioSettings.ts';

let fails = 0;
const ok = (cond: boolean, label: string) => {
  if (!cond) { fails++; console.error('FAIL', label); }
};
const near = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) <= eps;

// --- settings schema (shared with B59/B60, persisted in save) ---
ok(JSON.stringify(sanitizeAudioSettings(undefined)) ===
   JSON.stringify(DEFAULT_AUDIO_SETTINGS), 'no settings block -> defaults (old save)');
ok(JSON.stringify(sanitizeAudioSettings('junk')) ===
   JSON.stringify(DEFAULT_AUDIO_SETTINGS), 'junk settings -> defaults');
const s = sanitizeAudioSettings({ master: 2, music: -1, sfx: 0.5, muted: true });
ok(s.master === 1 && s.music === 0 && s.sfx === 0.5 && s.muted,
   'settings clamped, mute kept');
ok(sanitizeAudioSettings({ master: NaN }).master === 1, 'NaN master -> default');
const m = mergeAudioSettings(DEFAULT_AUDIO_SETTINGS, { master: 0.4 });
ok(m.master === 0.4 && m.sfx === 1 && !m.muted, 'partial merge keeps rest');

// --- level law: no placed peak over the -6dB-under-cruise cap ---
for (const src of PLACE_SOURCES)
  ok(src.peak <= 0.12, `${src.kind} peak ${src.peak} <= 0.12 cap`);

// --- spatialize: distance curve + pan sign (main.ts heading conv.) ---
const at = spatialize({ x: -12, z: 49.5, heading: 0 }, -12, 49.5, 16, 0.07);
ok(near(at.gain, 0.07) && at.pan === 0, 'at source: full peak, centre');
const knee = spatialize({ x: 0, z: 0, heading: 0 }, 0, 16, 16, 0.08);
ok(near(knee.gain, 0.04), 'at knee distance: half gain');
// Facing +z (heading 0): a source at -x is on the right hand.
ok(spatialize({ x: 0, z: 0, heading: 0 }, -10, 0, 20, 0.1).pan > 0.7,
   'heading 0, source -x -> pan right');
ok(spatialize({ x: 0, z: 0, heading: 0 }, 10, 0, 20, 0.1).pan < -0.7,
   'heading 0, source +x -> pan left');
// Facing +x (heading pi/2): source ahead pans centre, +z is right.
ok(near(spatialize({ x: 0, z: 0, heading: Math.PI / 2 }, 10, 0, 20, 0.1).pan, 0, 1e-9),
   'heading pi/2, source ahead -> centre');
ok(spatialize({ x: 0, z: 0, heading: Math.PI / 2 }, 0, 10, 20, 0.1).pan > 0.7,
   'heading pi/2, source +z -> pan right');

// --- scheduler: places are identifiable by which events fire ---
const seeded = () => { let a = 42; return () =>
  (a = (a * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff; };
function runAt(x: number, z: number, seconds: number, dusk = 0) {
  const sch = new SoundscapeScheduler(seeded());
  const kinds = new Map<string, number>();
  let cont: Record<string, number> = {};
  for (let t = 0; t < seconds; t += 1 / 60) {
    const r = sch.update({ x, z, heading: 0 }, 1 / 60, 1, dusk);
    for (const e of r.events) {
      kinds.set(e.kind, (kinds.get(e.kind) ?? 0) + 1);
      ok(e.gain >= 0.004 && e.gain <= 0.12, `event ${e.kind} gain in range`);
      ok(Math.abs(e.pan) <= 0.8, `event ${e.kind} pan clamped`);
    }
    cont = Object.fromEntries(r.continuous.map(c => [c.kind, c.gain]));
  }
  return { kinds, cont };
}
const dakghar = runAt(-18, 50, 90);
ok((dakghar.kinds.get('templeBell') ?? 0) >= 2, 'Dakghar: temple bell heard');
ok((dakghar.kinds.get('tapriKettle') ?? 0) >= 1, 'Dakghar: tapri kettle heard');
ok((dakghar.cont.tapriHiss ?? 0) > 0.02, 'Dakghar: tapri hiss present');
ok((dakghar.cont.canalWater ?? 0) < 0.005, 'Dakghar: canal water ~absent');
const canal = runAt(2, 0, 90);
ok((canal.cont.canalWater ?? 0) > 0.07, 'canal: water dominant');
ok((canal.cont.tapriHiss ?? 0) < 0.002, 'canal: no tapri hiss');
ok((canal.kinds.get('tapriKettle') ?? 0) === 0, 'canal: kettle inaudible, dropped');
const field = runAt(-34, 26, 30);
ok((field.cont.tubewell ?? 0) > 0.1, 'field: tubewell chug dominant');
const day = runAt(-18, 50, 60, 0), dusk = runAt(-18, 50, 60, 1);
ok((day.cont.crickets ?? 0) === 0 && (day.kinds.get('owl') ?? 0) === 0,
   'daytime: dusk layer silent');
ok((dusk.cont.crickets ?? 0) > 0.04, 'dusk: crickets up');
// Exposure ducking: at speed everything sparse drops under threshold
// or scales down (engine owns the mix while driving).
{
  const sch = new SoundscapeScheduler(seeded());
  let maxGain = 0;
  for (let t = 0; t < 90; t += 1 / 60)
    for (const e of sch.update({ x: -18, z: 50, heading: 0 }, 1 / 60, 0.12, 0).events)
      maxGain = Math.max(maxGain, e.gain);
  ok(maxGain <= 0.12 * 0.12 + 1e-9, 'driving exposure ducks placed events');
}

// --- voice blips: stable, distinct per cast member ---
const cast = ['Tau Ramphal', 'Dadi Phoolwati', 'Sunita', 'Ramesh', 'Seth Banwari'];
const pitches = cast.map(voicePitchFor);
ok(new Set(pitches).size === cast.length, `cast pitches distinct: ${pitches}`);
ok(voicePitchFor('Tau Ramphal') === pitches[0], 'pitch stable across calls');
ok(voicePitchFor('Daakiya (tum)') === 185, 'hero pitch fixed');

// --- perf: scheduler update well under 0.5 ms/frame (L9 B4 accept) ---
{
  const sch = new SoundscapeScheduler(seeded());
  const N = 20000, t0 = performance.now();
  for (let i = 0; i < N; i++)
    sch.update({ x: i % 80 - 40, z: 50, heading: i * 0.01 }, 1 / 60, 1, 0.5);
  const perFrame = (performance.now() - t0) / N;
  console.log(`scheduler update: ${perFrame.toFixed(4)} ms/frame (budget 0.5)`);
  ok(perFrame < 0.5, 'scheduler under CPU budget');
}


// Drive30 w01: authored opening strike cues the rng bell out to its
// max interval (38s) — no double-strike seconds after the beat.
{
  const sch = new SoundscapeScheduler(seeded());
  sch.cue('templeBell');
  let bells = 0;
  for (let t = 0; t < 30; t += 1 / 60)
    bells += sch.update({ x: -16.2, z: 54.6, heading: -2.86 }, 1 / 60, 1, 0)
      .events.filter(e => e.kind === 'templeBell').length;
  ok(bells === 0, 'cued bell silent for 30s after opening strike');
}
if (fails) throw new Error(fails + ' FAILURES');
console.log('B58 soundscape tests PASS');
