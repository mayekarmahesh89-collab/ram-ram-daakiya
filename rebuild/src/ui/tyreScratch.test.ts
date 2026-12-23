// Drive61 wC tyre scratch tests: pure parameter mapping +
// renderer wiring against a mock AudioContext. Timbre itself is
// verified by ear in real Chrome, never here.
// Run: node --experimental-strip-types src/ui/tyreScratch.test.ts
declare const process: { exit(code: number): never };
import {
  aggregateTyreScratch, scratchEnvelopeStep, scratchSurfaceOf,
  TyreScratchVoice, tyreScratchParams,
  type TyreScratchInput,
} from './tyreScratch.ts';

let fails = 0;
const ok = (n: string, c: boolean, x = '') => {
  console.log(`${c ? 'PASS' : 'FAIL'} ${n} ${x}`); if (!c) fails++; };
const near = (a: number, b: number, eps = 1e-9) =>
  Math.abs(a - b) <= eps;

const base: TyreScratchInput = { slipAngleDeg: 0, longSlip: 0,
  loadRatio: 1, surface: 'tarmac', speedKmh: 50 };
const drift = (alpha: number, extra: Partial<TyreScratchInput> = {}) =>
  tyreScratchParams({ ...base, slipAngleDeg: alpha, ...extra });

// --- surface classification ---
ok('surface: pucca=tarmac, kachcha/kharanja/grass=dirt',
  scratchSurfaceOf('pucca') === 'tarmac'
  && scratchSurfaceOf('kachcha') === 'dirt'
  && scratchSurfaceOf('kharanja') === 'dirt'
  && scratchSurfaceOf('grass') === 'dirt');
ok('surface: mud/water/ford/crop=mud, unknown=dirt (never howls)',
  scratchSurfaceOf('mud') === 'mud'
  && scratchSurfaceOf('water') === 'mud'
  && scratchSurfaceOf('ford') === 'mud'
  && scratchSurfaceOf('crop') === 'mud'
  && scratchSurfaceOf('???') === 'dirt');

// --- slip angle gating / shape ---
ok('drift: normal cornering (4deg) silent',
  drift(4).gain === 0 && drift(4).mode === 'none');
const d10 = drift(10), d14 = drift(14), d18 = drift(18),
  d30 = drift(30);
ok('drift: gain+pitch rise onset->peak (10->14deg)',
  d14.gain > d10.gain && d14.hz > d10.hz && d14.mode === 'drift',
  `g ${d10.gain.toFixed(3)}->${d14.gain.toFixed(3)} `
  + `hz ${d10.hz.toFixed(0)}->${d14.hz.toFixed(0)}`);
ok('drift: past peak pitch droops + Q broadens (18->30deg scrub)',
  d30.hz < d18.hz && d30.q < d14.q,
  `hz ${d18.hz.toFixed(0)}->${d30.hz.toFixed(0)} q ${d30.q.toFixed(2)}`);
ok('drift: slow slide faint, fast slide howls (same angle)',
  drift(14, { speedKmh: 8 }).gain < d14.gain * 0.6
  && drift(14, { speedKmh: 90 }).gain > d14.gain);

// --- load ---
ok('load: airborne/unloaded tyre silent at any angle',
  drift(20, { loadRatio: 0 }).gain === 0
  && drift(20, { loadRatio: 0.01 }).gain === 0);
const lLight = drift(14, { loadRatio: 0.4 }),
  lHeavy = drift(14, { loadRatio: 1.6 });
ok('load: gain rises with load, pitch sags under heavy tyre',
  lLight.gain < d14.gain && d14.gain < lHeavy.gain
  && lHeavy.hz < drift(14, { loadRatio: 0.6 }).hz,
  `g ${lLight.gain.toFixed(3)}/${d14.gain.toFixed(3)}/`
  + `${lHeavy.gain.toFixed(3)}`);

// --- surface timbres at identical slip/load/speed ---
const sTar = drift(16), sDirt = drift(16, { surface: 'dirt' }),
  sMud = drift(16, { surface: 'mud' });
ok('surface: gain tarmac > dirt > mud',
  sTar.gain > sDirt.gain && sDirt.gain > sMud.gain,
  `${sTar.gain.toFixed(3)}/${sDirt.gain.toFixed(3)}/`
  + `${sMud.gain.toFixed(3)}`);
ok('surface: pitch+ceiling tarmac > dirt > mud',
  sTar.hz > sDirt.hz && sDirt.hz > sMud.hz
  && sTar.ceilingHz > sDirt.ceilingHz
  && sDirt.ceilingHz > sMud.ceilingHz);
ok('surface: mud has NO tone, squelch dominates; tarmac no squelch',
  sMud.toneGain === 0 && sMud.squelchGain > sMud.scratchGain * 0.5
  && sTar.squelchGain === 0 && sTar.toneGain > 0);
ok('surface: dirt tone is a whisper of tarmac tone, scratch-led',
  sDirt.toneGain < sTar.toneGain * 0.25
  && sDirt.scratchGain > sDirt.toneGain * 4);
ok('surface: mud flutter slow churn (<=10Hz), tarmac stick-slip fast',
  sMud.flutterHz <= 10 && sTar.flutterHz >= 22);

// --- burnout distinct from drift ---
const burn = tyreScratchParams({ ...base, speedKmh: 0,
  longSlip: 0.9, burnout: 1, throttle: 1 });
ok('burnout: screeches at standstill (wheelspin, not ground speed)',
  burn.mode === 'burnout' && burn.gain > 0.2,
  `gain ${burn.gain.toFixed(3)} hz ${burn.hz.toFixed(0)}`);
ok('burnout: lower/broader than drift, slower attack, longer release',
  burn.hz < drift(18, { speedKmh: 90 }).hz
  && burn.q < d14.q
  && burn.attackTau > d14.attackTau
  && burn.releaseTau > d14.releaseTau);
ok('burnout: scratch-led (broadband), flutter faster than drift',
  burn.scratchGain / burn.gain > sTar.scratchGain / sTar.gain
  && burn.flutterHz > sTar.flutterHz);
ok('burnout: derived from throttle+long-slip at low speed',
  tyreScratchParams({ ...base, speedKmh: 6, longSlip: 0.85,
    throttle: 1 }).mode === 'burnout');
// Drive67 lane14 launch-chirp fade: measured pickup WOT long-slip
// .73@11 .70@14 .65@17 .60@20 km/h. Old kmh<14 gate: aggregate
// gain .264@11 -> 0@14 while still spinning. Now a hook-up fade.
{
  const chirp = (kmh: number, long: number) =>
    tyreScratchParams({ ...base, speedKmh: kmh, longSlip: long,
      throttle: 1 });
  const g11 = chirp(11, 0.73), g14 = chirp(14, 0.70),
    g17 = chirp(17, 0.65), g20 = chirp(20, 0.60);
  ok('launch chirp: no 14kmh cliff, fades as tyre hooks up',
    g11.gain > g14.gain && g14.gain > 0.1
    && g14.gain > g17.gain && g17.gain > 0.02
    && g17.gain > g20.gain && g20.gain > 0,
    [g11, g14, g17, g20].map(p => p.gain.toFixed(3)).join('/'));
  ok('launch chirp: silent >=28kmh (gear-2 drive slip never howls)',
    chirp(28, 0.55).gain === 0 && chirp(38, 0.48).gain === 0
    && chirp(60, 0.9).gain === 0);
  ok('launch chirp: part-throttle grip + brake demand stay silent',
    chirp(8, 0.46).gain === 0 // pickup thr .6 max long (measured)
    && tyreScratchParams({ ...base, speedKmh: 8, longSlip: 0.9,
      throttle: 0.4 }).gain === 0
    && tyreScratchParams({ ...base, speedKmh: 8, longSlip: 0.9,
      throttle: 1, brakePedal: 0.9 }).mode !== 'burnout');
}

// --- brake lock distinct from both ---
const lock60 = tyreScratchParams({ ...base, speedKmh: 60,
  longSlip: 0.9, brakePedal: 0.9 });
const lock15 = tyreScratchParams({ ...base, speedKmh: 15,
  longSlip: 0.9, brakePedal: 0.9 });
ok('lock: hard brake at speed = brakeLock, thin/high-Q, tone-led',
  lock60.mode === 'brakeLock' && lock60.q > d14.q
  && lock60.toneGain / lock60.gain
    > sTar.toneGain / sTar.gain);
ok('lock: pitch+gain FALL as speed drops (descending howl to stop)',
  lock15.hz < lock60.hz * 0.7 && lock15.gain < lock60.gain,
  `hz ${lock60.hz.toFixed(0)}->${lock15.hz.toFixed(0)}`);
ok('lock: silent at crawl and without brake demand',
  tyreScratchParams({ ...base, speedKmh: 2, longSlip: 0.9,
    brakePedal: 1 }).gain === 0
  && tyreScratchParams({ ...base, speedKmh: 60,
    longSlip: 0.9 }).gain === 0);
ok('lock: handbrake alone locks (drift initiation)',
  tyreScratchParams({ ...base, speedKmh: 40, longSlip: 0.85,
    handbrake: true }).mode === 'brakeLock');
ok('lock: ABS drops flutter to judder rate and deepens it',
  tyreScratchParams({ ...base, speedKmh: 60, longSlip: 0.9,
    brakePedal: 0.9, absPulse: 0.8 }).flutterHz <= 14
  && tyreScratchParams({ ...base, speedKmh: 60, longSlip: 0.9,
    brakePedal: 0.9, absPulse: 0.8 }).flutterDepth
    > lock60.flutterDepth);

// --- Drive64 lane17 per-vehicle lock normalisation ---
// LOCK_SLIP values (audio.ts Drive43 measured): locked long-slip
// per gaadi. Absolute ramp made tractor lock gain .010 (dead).
const lockAt = (lockSlip: number, kmh: number) =>
  tyreScratchParams({ ...base, speedKmh: kmh, longSlip: lockSlip,
    brakePedal: 1, lockSlip });
const tractorLock = lockAt(0.41, 34), scooterLock = lockAt(0.51, 40),
  pickupLock = lockAt(0.75, 40);
ok('lock norm: locked tractor/scooter audible, near pickup',
  tractorLock.mode === 'brakeLock' && tractorLock.gain > 0.25
  && scooterLock.gain > 0.35
  && tractorLock.gain > pickupLock.gain * 0.5,
  `tractor ${tractorLock.gain.toFixed(3)} scooter `
  + `${scooterLock.gain.toFixed(3)} pickup `
  + `${pickupLock.gain.toFixed(3)}`);
ok('lock norm: unnormalised tractor lock stays the dead cue',
  tyreScratchParams({ ...base, speedKmh: 34, longSlip: 0.41,
    brakePedal: 1 }).gain < tractorLock.gain * 0.2);
ok('lock norm: onset at 60% of locked slip, silent below',
  tyreScratchParams({ ...base, speedKmh: 34, longSlip: 0.41 * 0.55,
    brakePedal: 1, lockSlip: 0.41 }).gain === 0
  && tyreScratchParams({ ...base, speedKmh: 34,
    longSlip: 0.41 * 0.8, brakePedal: 1,
    lockSlip: 0.41 }).gain > 0.05);
ok('lock norm: handbrake lock on tractor speaks too',
  tyreScratchParams({ ...base, speedKmh: 25, longSlip: 0.41,
    handbrake: true, lockSlip: 0.41 }).gain > 0.2);
ok('lock norm: invalid lockSlip falls back to pickup anchor',
  tyreScratchParams({ ...base, speedKmh: 40, longSlip: 0.75,
    brakePedal: 1, lockSlip: NaN }).gain === pickupLock.gain
  && tyreScratchParams({ ...base, speedKmh: 40, longSlip: 0.75,
    brakePedal: 1, lockSlip: 0 }).gain === pickupLock.gain);

// --- blending / caps / NaN safety over a grid ---
const blend = tyreScratchParams({ ...base, slipAngleDeg: 16,
  longSlip: 0.85, brakePedal: 0.8 });
ok('blend: drift+lock crossfade, weights sum to 1',
  blend.weights.drift > 0.1 && blend.weights.brakeLock > 0.1
  && near(blend.weights.drift + blend.weights.burnout
    + blend.weights.brakeLock, 1));
let capOk = true, splitOk = true, finiteOk = true;
for (const surface of ['tarmac', 'dirt', 'mud'] as const)
  for (const alpha of [0, 8, 14, 24, 40])
    for (const loadRatio of [0, 0.3, 1, 1.8])
      for (const extra of [{}, { burnout: 1, throttle: 1 },
          { brakePedal: 1, longSlip: 1 }]) {
        const p = tyreScratchParams({ ...base, surface,
          slipAngleDeg: alpha, loadRatio, ...extra });
        if (p.gain > 0.6) capOk = false;
        if (!near(p.scratchGain + p.toneGain + p.squelchGain,
            p.gain, 1e-9)) splitOk = false;
        if (![p.gain, p.hz, p.q, p.flutterHz].every(isFinite))
          finiteOk = false;
      }
ok('grid: peak capped <=0.60, split sums to gain, all finite',
  capOk && splitOk && finiteOk);
const nan = tyreScratchParams({ slipAngleDeg: NaN, longSlip: NaN,
  loadRatio: NaN, surface: 'tarmac', speedKmh: NaN,
  burnout: NaN, brakePedal: NaN });
ok('NaN inputs: finite plan, no NaN gain/pitch',
  isFinite(nan.gain) && isFinite(nan.hz) && nan.gain === 0);

// --- envelopes ---
ok('envelope: lock attack bites, burnout release lingers',
  scratchEnvelopeStep(0, 1, 0.05, 0.012, 0.1) > 0.95
  && scratchEnvelopeStep(1, 0, 0.05, 0.05, 0.22) > 0.75);
ok('envelope: NaN dt holds, release snaps to true zero',
  scratchEnvelopeStep(0.5, 1, NaN, 0.02, 0.14) === 0.5
  && scratchEnvelopeStep(0.003, 0, 0.05, 0.02, 0.14) === 0);

// --- aggregation ---
const one = aggregateTyreScratch([{ ...base, slipAngleDeg: 16,
  side: -1 }]);
const two = aggregateTyreScratch([
  { ...base, slipAngleDeg: 16, side: -1 },
  { ...base, slipAngleDeg: 16, side: -1 }]);
ok('aggregate: two sliding tyres louder, <=1.25x, pan to their side',
  two.params.gain > one.params.gain
  && two.params.gain <= one.params.gain * 1.25 + 1e-9
  && one.pan < -0.5);
ok('aggregate: airborne tyres ignored, empty = silence',
  aggregateTyreScratch([{ ...base, slipAngleDeg: 20,
    loadRatio: 0, side: 1 }]).params.gain === 0
  && aggregateTyreScratch([]).params.mode === 'none');

// --- renderer wiring (mock ctx; timbre unheard headless) ---
interface Param { value: number; calls: number[];
  setTargetAtTime(v: number): void }
const mkParam = (): Param => ({ value: 0, calls: [],
  setTargetAtTime(v: number) { this.value = v; this.calls.push(v); } });
const stopped: string[] = [];
const rates: number[] = [];
interface MockNode {
  kind: string; type: string; buffer: unknown; loop: boolean;
  curve: unknown; gain: Param; frequency: Param; Q: Param;
  pan: Param; playbackRate: Param;
  connect(d: unknown): unknown; disconnect(): void;
  start(): void; stop(): void;
}
const mkNode = (kind: string): MockNode => ({
  kind, type: '', buffer: null, loop: false,
  curve: null, gain: mkParam(), frequency: mkParam(),
  Q: mkParam(), pan: mkParam(), playbackRate: mkParam(),
  connect(d: unknown) { return d; },
  disconnect() { /* mock */ },
  start(this: MockNode) {
    if (kind === 'src') rates.push(this.playbackRate.value); },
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
ok('renderer: two decorrelated noise loops (detuned rates)',
  rates.length === 2 && rates[0] !== rates[1],
  rates.join('/'));
voice.update(sTar, -0.4);
voice.update({ ...sMud }, 0.2);
voice.dispose();
ok('renderer: update+dispose run, sources/oscs stopped',
  stopped.filter((k) => k === 'src').length === 2
  && stopped.filter((k) => k === 'osc').length >= 4);

// --- Drive68 lane13 beta gate + per-gaadi launch spin ---
{
  // Measured full-lock crawl: alpha 15.7 beta 3.6 gain was .050;
  // scooter alpha 13.6 beta 0.5 gain was .046 (U-turn howl).
  const crawl = tyreScratchParams({ ...base, speedKmh: 11,
    slipAngleDeg: 15.7, betaDeg: 3.6 });
  const crawlNoBeta = tyreScratchParams({ ...base, speedKmh: 11,
    slipAngleDeg: 15.7 });
  const driftB = tyreScratchParams({ ...base, speedKmh: 50,
    slipAngleDeg: 16, betaDeg: 12 });
  ok('lane13 beta: full-lock crawl scrub faint, true drift untouched',
    crawl.gain < crawlNoBeta.gain * .5 && crawl.gain < .025
    && near(driftB.gain, drift(16).gain),
    `crawl ${crawl.gain.toFixed(3)} was ${crawlNoBeta.gain.toFixed(3)}`);
  // Measured launches (gear1, full throttle): long/lockSlip.
  const launch = (longSlip: number, lockSlip: number, kmh: number,
      gear = 1) => tyreScratchParams({ ...base, speedKmh: kmh,
    longSlip, lockSlip, throttle: 1, gear });
  const pk = launch(.73, .75, 11), tr = launch(.56, .64, 8.5),
    se = launch(.57, .72, 9.7), bi = launch(.60, .55, 10);
  ok('lane13 launch: truck/sedan/bike chirp audible (was ~0)',
    tr.gain > .05 && se.gain > .01 && bi.gain > .05
    && pk.gain > tr.gain,
    `pk ${pk.gain.toFixed(3)} tr ${tr.gain.toFixed(3)} se ${se.gain.toFixed(3)} bi ${bi.gain.toFixed(3)}`);
  ok('lane13 launch: gear2 grip + partial throttle + highway silent',
    launch(.54, .75, 31, 2).gain === 0
    && tyreScratchParams({ ...base, speedKmh: 8, longSlip: .73,
        lockSlip: .75, throttle: .4, gear: 1 }).gain < pk.gain * .3
    && launch(.73, .75, 60).gain === 0);
  ok('lane13 launch: chirp fades as it hooks up (11 -> 22 km/h)',
    launch(.55, .75, 22).gain < pk.gain * .4);
}

console.log(fails ? `\n${fails} FAILURES` : '\nALL PASS');
if (fails) process.exit(1);
