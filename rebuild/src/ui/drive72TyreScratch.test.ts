// Drive72 lane06: tyre-scratch renderer calibration.
// Ratin: "scratching tyre sound not great". Measured at HEAD:
// rendered tone RMS was 2.6x scratch (drift) / 3.9x (brake-lock)
// though the plan split says scratch-led — a triangle whistle,
// not rubber. These tests pin the calibrated render mix
// (scratchRenderMix) so the split cannot silently invert again.
// Timbre itself is UNHEARD headless; Chrome ear check owed.
declare const process: { exit(code: number): never };
import {
  scratchRenderMix, TyreScratchVoice, tyreScratchParams,
  type TyreScratchInput, type TyreScratchParams,
} from './tyreScratch.ts';
// @ts-ignore node builtin in test
import * as fs from 'node:fs';

let fail = 0;
const ok = (c: boolean, m: string, x = '') => {
  if (!c) { fail++; console.log('FAIL', m, x); } };
const near = (a: number, b: number, eps: number) =>
  Math.abs(a - b) <= eps;

const base: TyreScratchInput = { slipAngleDeg: 16, betaDeg: 12,
  longSlip: 0, loadRatio: 1, surface: 'tarmac', speedKmh: 50,
  gear: 3 };
const drift = tyreScratchParams(base);
const full = tyreScratchParams({ ...base, slipAngleDeg: 26,
  speedKmh: 80 });
const burn = tyreScratchParams({ ...base, slipAngleDeg: 0,
  speedKmh: 0, longSlip: 0.9, burnout: 1, throttle: 1, gear: 1 });
const lock = tyreScratchParams({ ...base, slipAngleDeg: 0,
  speedKmh: 60, longSlip: 0.9, brakePedal: 0.9 });
const dirt = tyreScratchParams({ ...base, surface: 'dirt' });
const mud = tyreScratchParams({ ...base, surface: 'mud' });

// Plan anchors untouched (renderer-only lane; lane09 composes).
ok(near(drift.hz, 1402, 2) && near(drift.gain, 0.312, 0.002)
  && near(drift.scratchGain, 0.194, 0.002)
  && near(drift.toneGain, 0.119, 0.002),
  'plan anchor drift a16/50k unchanged',
  `${drift.hz.toFixed(0)}Hz gain ${drift.gain.toFixed(3)}`);
ok([drift, full, burn, lock, dirt, mud]
  .every(p => p.gain <= 0.6), 'plan cap <=0.60 all modes/surfaces');

// Estimated rendered RMS from the offline calibration constants:
// howl unit 0.19/sqrt(Q+0.5), grit unit 0.19, squelch 0.13,
// tone 0.17 x toneGain. (Replica-measured; see REPORT.md.)
const est = (p: TyreScratchParams) => {
  const m = scratchRenderMix(p);
  const howl = m.howlGain * 0.19 / Math.sqrt(m.howlQ + 0.5);
  const grit = m.gritGain * 0.19;
  const scr = Math.sqrt(howl * howl + grit * grit);
  return { m, howl, grit, scr, tone: 0.17 * p.toneGain,
    squ: m.squelchGain * 0.13 };
};
for (const [name, p] of [['drift', drift], ['full', full],
    ['burnout', burn], ['lock', lock], ['dirt', dirt],
    ['mud', mud]] as const) {
  const e = est(p);
  ok(near(e.howl, 0.30 * p.scratchGain, 0.02 * p.scratchGain + 1e-9),
    `${name}: howl RMS = 0.30x scratchGain at any Q`,
    e.howl.toFixed(4));
}
// The headline fix: tone is a minority resonance, never the voice.
// Old rendered ratios: drift 2.61, lock 3.93, burnout 0.83.
ok(est(drift).tone / est(drift).scr < 0.35,
  'drift tone/scratch RMS <0.35 (was 2.61)',
  (est(drift).tone / est(drift).scr).toFixed(2));
ok(est(lock).tone / est(lock).scr < 0.45,
  'lock tone/scratch RMS <0.45 (was 3.93)',
  (est(lock).tone / est(lock).scr).toFixed(2));
ok(est(burn).tone / est(burn).scr < 0.2,
  'burnout tone/scratch RMS <0.20 (was 0.83)',
  (est(burn).tone / est(burn).scr).toFixed(2));
ok(est(drift).scr > 0.06 && est(full).scr > est(drift).scr,
  'scratch RMS carries the voice and rises with slip/speed');
// Surface rendered balance follows plan ratios (old dirt/mud
// rendered 3-5x quieter than plan): mix RMS est tarmac>dirt>mud,
// dirt >=0.45x tarmac, mud squelch-led and tone-free.
const mixRms = (p: TyreScratchParams) => {
  const e = est(p);
  return Math.sqrt(e.scr ** 2 + e.tone ** 2 + e.squ ** 2); };
ok(mixRms(drift) > mixRms(dirt) && mixRms(dirt) > mixRms(mud)
  && mixRms(dirt) > 0.45 * mixRms(drift)
  && mixRms(mud) > 0.2 * mixRms(drift),
  'surface mix RMS tarmac>dirt>mud near plan ratios',
  [drift, dirt, mud].map(p => mixRms(p).toFixed(3)).join('/'));
ok(est(mud).squ > est(mud).scr && mud.toneGain === 0,
  'mud squelch-led, no tone (never howls)');
// Grit band: present on tarmac, gravel on dirt, ~none on mud;
// always under the surface ceiling.
ok(est(drift).grit > 0.4 * est(drift).howl
  && scratchRenderMix(dirt).gritGain
    < scratchRenderMix(drift).gritGain
  && est(mud).grit < 0.2 * est(mud).howl,
  'grit tarmac>dirt>>mud');
ok([drift, dirt, mud, burn, lock].every(p =>
  scratchRenderMix(p).gritHz <= Math.max(950, p.ceilingHz * 0.75)
  && scratchRenderMix(p).gritHz >= 900),
  'gritHz inside ceiling');
// Broader howl than plan Q (rubber, not alarm), clamped.
ok(scratchRenderMix(lock).howlQ <= 3
  && scratchRenderMix(lock).howlQ < lock.q
  && scratchRenderMix(mud).howlQ >= 0.9,
  'howlQ = plan q/2 clamped 0.9..3');
// Flutter: burnout 51.6 Hz plan compresses, mud churn untouched.
ok(burn.flutterHz > 50 && scratchRenderMix(burn).flutterHz < 40
  && scratchRenderMix(burn).flutterHz > 30,
  'burnout flutter 51.6 -> ~37.6 irregular, not buzz',
  scratchRenderMix(burn).flutterHz.toFixed(1));
ok(scratchRenderMix(mud).flutterHz === mud.flutterHz,
  'mud flutter unchanged');
// Silence in = silence out; NaN plan = finite mix.
const silent = tyreScratchParams({ ...base, slipAngleDeg: 2 });
const sm = scratchRenderMix(silent);
ok(sm.howlGain === 0 && sm.gritGain === 0 && sm.toneBase === 0
  && sm.toneAmDepth === 0 && sm.jitterDepthHz === 0,
  'silent plan renders silent, no AM/jitter leak');
const nanMix = scratchRenderMix({ ...drift, hz: NaN, q: NaN,
  scratchGain: NaN, toneGain: NaN, flutterHz: NaN,
  flutterDepth: NaN, intensity: NaN, gain: NaN });
ok(Object.values(nanMix).every(isFinite), 'NaN plan finite mix');
// Grid: mix finite + bounded at every slip/load/surface/speed.
let gridOk = true;
for (const surface of ['tarmac', 'dirt', 'mud'] as const)
  for (const slipAngleDeg of [0, 8, 14, 24, 40])
    for (const loadRatio of [0, 0.3, 1, 1.8])
      for (const speedKmh of [0, 20, 60, 140]) {
        const m = scratchRenderMix(tyreScratchParams({
          ...base, surface, slipAngleDeg, loadRatio, speedKmh,
          longSlip: 0.9, brakePedal: 0.9, burnout: 0.5,
          throttle: 1 }));
        if (!Object.values(m).every(isFinite)
          || m.howlGain < 0 || m.gritGain < 0 || m.toneBase < 0)
          gridOk = false;
      }
ok(gridOk, 'grid mix finite/non-negative');
// Drive71 lane09 composition: per-gaadi voice factors multiply
// hz/q/gain/tone/flutter before this renderer; simulate tractor
// (hz .56) vs cycle (hz 1.46) scaling of the same drift plan.
const scaled = (hzF: number, qF: number, gF: number,
    tF: number): TyreScratchParams => ({ ...drift,
  hz: drift.hz * hzF, q: drift.q * qF, gain: drift.gain * gF,
  scratchGain: drift.scratchGain * gF,
  toneGain: drift.toneGain * gF * tF });
const tractorM = scratchRenderMix(scaled(0.56, 0.58, 0.84, 0.34));
const cycleM = scratchRenderMix(scaled(1.46, 1.3, 0.36, 0.5));
ok(tractorM.gritHz < scratchRenderMix(drift).gritHz
  && cycleM.gritHz > scratchRenderMix(drift).gritHz
  && tractorM.toneBase < scratchRenderMix(drift).toneBase,
  'lane09 voice factors compose: tractor low/tone-poor, cycle high');

// Renderer wiring (mock ctx): 2 noise feeds, 4 detuned partials,
// no sine flutter/wander oscs, update+dispose clean.
interface Param { value: number; calls: number[];
  setTargetAtTime(v: number): void }
const mkParam = (): Param => ({ value: 0, calls: [],
  setTargetAtTime(v: number) { this.value = v; this.calls.push(v); } });
const stopped: string[] = []; const rates: number[] = [];
const oscFreqs: number[] = [];
interface MockNode {
  kind: string; type: string; buffer: unknown; loop: boolean;
  curve: unknown; gain: Param; frequency: Param; Q: Param;
  pan: Param; playbackRate: Param;
  connect(d: unknown): unknown; disconnect(): void;
  start(): void; stop(): void;
}
const mkNode = (kind: string): MockNode => ({
  kind, type: '', buffer: null, loop: false, curve: null,
  gain: mkParam(), frequency: mkParam(), Q: mkParam(),
  pan: mkParam(), playbackRate: mkParam(),
  connect(d: unknown) { return d; },
  disconnect() { /* mock */ },
  start(this: MockNode) {
    if (kind === 'src') rates.push(this.playbackRate.value);
    if (kind === 'osc') oscFreqs.push(this.frequency.value); },
  stop() { stopped.push(kind); },
});
const mockCtx = {
  currentTime: 0, sampleRate: 48000,
  createBuffer: (_c: number, len: number) =>
    ({ getChannelData: () => new Float32Array(len) }),
  createBufferSource: () => mkNode('src'),
  createBiquadFilter: () => mkNode('filter'),
  createGain: () => mkNode('gain'),
  createOscillator: () => mkNode('osc'),
  createStereoPanner: () => mkNode('pan'),
  createWaveShaper: () => mkNode('shaper'),
};
const voice = new TyreScratchVoice(
  mockCtx as unknown as BaseAudioContext,
  mkNode('dest') as unknown as AudioNode);
ok(rates.length === 2 && rates[0] !== rates[1],
  'two decorrelated noise feeds', rates.join('/'));
ok(oscFreqs.length === 4,
  'four tone partials, no sine flutter/wander oscs',
  oscFreqs.join('/'));
voice.update(drift, -0.4);
voice.update(mud, 0.2);
voice.update(silent, 0);
voice.dispose();
ok(stopped.filter(k => k === 'src').length === 2
  && stopped.filter(k => k === 'osc').length === 4,
  'dispose stops sources+partials');
// Wiring guards: audio/main unchanged by this lane.
const audio = fs.readFileSync(
  new URL('./audio.ts', import.meta.url), 'utf8');
const main = fs.readFileSync(
  new URL('../main.ts', import.meta.url), 'utf8');
ok(audio.includes('new TyreScratchVoice(ctx, this.bus)'),
  'audio constructs voice on ducked bus (unchanged)');
ok(main.includes('aggregateTyreScratch(')
  && main.includes('audio.setTyreScratch(agg.params, agg.pan)'),
  'main per-tyre feed unchanged (zero lane09 main conflict)');

console.log(fail ? `${fail} FAIL` : 'drive72TyreScratch ALL PASS');
process.exit(fail ? 1 : 0);
