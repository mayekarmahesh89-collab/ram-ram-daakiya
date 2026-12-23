// Drive32 w28 traffic engine pan/doppler tests: pure law + pool
// assignment against a stub AudioContext. Actual sound is verified
// by ear in real Chrome, never claimed from this file. Run:
//   node --experimental-strip-types src/ui/trafficAudio.test.ts
declare const process: { exit(code: number): never };
import {
  TRAFFIC_AUDIBLE_GAIN, TRAFFIC_VOICE_COUNT, TrafficEngineVoices,
  dopplerRatio, trafficRpm, trafficVoicePlan, type TrafficSource,
} from './trafficAudio.ts';

let fails = 0;
const ok = (n: string, c: boolean, x = '') => {
  console.log(`${c ? 'PASS' : 'FAIL'} ${n} ${x}`); if (!c) fails++;
};
const near = (a: number, b: number, eps: number) => Math.abs(a - b) <= eps;
const L = { x: 0, z: 0, heading: 0 }; // forward +z, right -x (spatialize)
const src = (p: Partial<TrafficSource>): TrafficSource => ({
  key: 'k', kind: 'auto', x: 0, z: 20, vx: 0, vz: 0, roadSpeed: 7, ...p,
});

// --- doppler law ---
ok('stationary source+listener: ratio 1',
  dopplerRatio(L, 0, 0, 0, 30, 0, 0) === 1);
ok('approaching 10m/s pitches up ~+3%',
  near(dopplerRatio(L, 0, 0, 0, 30, 0, -10), 343 / 333, 1e-9),
  dopplerRatio(L, 0, 0, 0, 30, 0, -10).toFixed(4));
ok('receding 10m/s pitches down ~-2.8%',
  near(dopplerRatio(L, 0, 0, 0, 30, 0, 10), 343 / 353, 1e-9));
ok('listener closing on parked gaadi pitches up',
  near(dopplerRatio(L, 0, 10, 0, 30, 0, 0), 353 / 343, 1e-9));
ok('head-on closing both ways compounds',
  dopplerRatio(L, 0, 15, 0, 40, 0, -10) > 343 / 333);
ok('tangential pass at closest point: no shift',
  near(dopplerRatio(L, 0, 0, 4, 0, 0, 10), 1, 1e-9));
ok('knock-launch absurdity clamped 1.22 / 0.82',
  dopplerRatio(L, 0, 60, 0, 30, 0, -42) === 1.22
  && dopplerRatio(L, 0, -60, 0, 30, 0, 42) === 0.82);
ok('coincident / NaN input = 1, never NaN pitch',
  dopplerRatio(L, 0, 0, 0, 0, 5, 5) === 1
  && dopplerRatio(L, NaN, 0, 0, 30, 0, -10) === 1);

// --- rpm law: idle stopped, cruise pitch at cruise, capped ---
ok('stopped traffic idles near SPECS idle (auto 950)',
  trafficRpm('auto', 0) > 950 && trafficRpm('auto', 0) < 1250,
  trafficRpm('auto', 0).toFixed(0));
ok('rpm monotonic in road speed, reverse knock uses |speed|',
  trafficRpm('pickup', 10) > trafficRpm('pickup', 5)
  && trafficRpm('pickup', -10) === trafficRpm('pickup', 10));
ok('rpm capped under redline however hard knocked',
  trafficRpm('auto', 42) <= 950 + 0.75 * (4600 - 950));
// Drive61 wD anchor change: tractor firing 2 -> 1.5 (3-cyl diesel)
// and auto 1 -> 0.5 (single 4-stroke) in the shared exhaust table,
// so cruise fundamentals drop (tractor ~43 -> ~33 Hz, auto ~46 ->
// ~23 Hz; harmonics/putter carry the pitch). Bands moved with them.
for (const [kind, cruise, lo, hi] of [
  ['auto', 7, 18, 30], ['scooter', 9, 65, 95], ['tractor', 5.5, 27, 40],
  ['pickup', 10, 55, 80], ['truck', 8, 60, 90],
] as const) {
  const plan = trafficVoicePlan(
    src({ kind, roadSpeed: cruise, x: 0, z: 0 }), L, 0, 0, 1);
  ok(`${kind} cruise fundamental in band`, plan.fundamental >= lo
    && plan.fundamental <= hi, plan.fundamental.toFixed(1) + 'Hz');
}

// --- gain / pan / filter law ---
const nearPlan = trafficVoicePlan(src({ x: -4, z: 0 }), L, 0, 0, 1);
const farPlan = trafficVoicePlan(src({ x: -40, z: 0 }), L, 0, 0, 1);
ok('pass at 4m prominent, 40m faint, 120m inaudible',
  nearPlan.gain > 0.2 && farPlan.gain > TRAFFIC_AUDIBLE_GAIN
  && farPlan.gain < 0.04
  && trafficVoicePlan(src({ x: -120, z: 0 }), L, 0, 0, 1).gain
    < TRAFFIC_AUDIBLE_GAIN,
  `${nearPlan.gain.toFixed(3)}/${farPlan.gain.toFixed(3)}`);
ok('pan: right side (+), left side (-), clamped +-0.8',
  nearPlan.pan === 0.8
  && trafficVoicePlan(src({ x: 4, z: 0 }), L, 0, 0, 1).pan === -0.8
  && trafficVoicePlan(src({ x: 0, z: 20 }), L, 0, 0, 1).pan === 0);
ok('exposure ducks linearly (own-engine masking)',
  near(trafficVoicePlan(src({ x: -4, z: 0 }), L, 0, 0, 0.35).gain,
    nearPlan.gain * 0.35, 1e-9));
ok('stopped idle quieter than cruise at same distance',
  trafficVoicePlan(src({ x: -4, z: 0, roadSpeed: 0 }), L, 0, 0, 1).gain
    < nearPlan.gain * 0.7);
ok('cycle has no engine voice',
  trafficVoicePlan(src({ kind: 'cycle', x: -4, z: 0 }), L, 0, 0, 1).gain === 0);
ok('air absorption: filter closes with distance',
  trafficVoicePlan(src({ kind: 'scooter', x: 0, z: 60, roadSpeed: 9 }),
    L, 0, 0, 1).filterHz
  < trafficVoicePlan(src({ kind: 'scooter', x: 0, z: 8, roadSpeed: 9 }),
    L, 0, 0, 1).filterHz);
ok('load opens filter (accelerating vs braking)',
  trafficVoicePlan(src({}), L, 0, 0, 1, 2).filterHz
  > trafficVoicePlan(src({}), L, 0, 0, 1, -3).filterHz);
ok('tyre whoosh grows with speed, silent stopped',
  trafficVoicePlan(src({ roadSpeed: 0 }), L, 0, 0, 1).noiseGain === 0
  && nearPlan.noiseGain > 0.4);

// --- w51 idle harmonic/highpass law (w39 flag 1) ---
for (const [kind, cruise, harm3] of [
  ['pickup', 10, 0.22], ['tractor', 5.5, 0.45], ['scooter', 9, 0.4],
  ['auto', 7, 0.35], ['truck', 8, 0.4],
] as const) {
  const idle = trafficVoicePlan(
    src({ kind, roadSpeed: 0, x: -3.5, z: 0 }), L, 0, 0, 1);
  const cr = trafficVoicePlan(
    src({ kind, roadSpeed: cruise, x: -5, z: 0 }), L, 0, 0, 1);
  const half = trafficVoicePlan(
    src({ kind, roadSpeed: cruise / 2, x: -5, z: 0 }), L, 0, 0, 1);
  ok(`${kind} idle: full harm[1] tap + 35Hz highpass`,
    near(idle.harm3Gain, harm3, 1e-9) && idle.highpassHz === 35
    && near(idle.harm3Hz, idle.fundamental * 3, 1e-9),
    `${idle.harm3Gain} ${idle.highpassHz}Hz fund ${idle.fundamental.toFixed(1)}Hz`);
  ok(`${kind} cruise: tap off, highpass 6Hz (pass-by unchanged)`,
    cr.harm3Gain === 0 && cr.highpassHz === 6);
  ok(`${kind} half cruise: tap/highpass fade halfway`,
    near(half.harm3Gain, harm3 / 2, 1e-9) && half.highpassHz === 20.5);
}
ok('cycle harm3 tap silent even stopped',
  trafficVoicePlan(src({ kind: 'cycle', roadSpeed: 0, x: -4, z: 0 }),
    L, 0, 0, 1).harm3Gain === 0);

// --- pass-by trajectory: pan swings, pitch drops through closest ---
{
  // Auto passes 4 m to the hero's right at cruise 7 m/s, +z travel.
  const at = (z: number) => trafficVoicePlan(
    src({ x: -4, z, vz: 7, roadSpeed: 7 }), L, 0, 0, 1);
  const before = at(-25), closest = at(0), after = at(25);
  ok('pass-by: gain peaks at closest approach',
    closest.gain > before.gain * 3 && closest.gain > after.gain * 3);
  ok('pass-by: doppler up before, ~1 at closest, down after',
    before.doppler > 1.015 && near(closest.doppler, 1, 0.002)
    && after.doppler < 0.985,
    `${before.doppler.toFixed(3)}->${closest.doppler.toFixed(3)}->${after.doppler.toFixed(3)}`);
  ok('pass-by: fundamental drops through the pass',
    before.fundamental > after.fundamental * 1.03);
  ok('pass-by: pan holds right side, centred ahead/behind axis',
    before.pan > 0 && closest.pan === 0.8 && after.pan > 0);
}

// --- pool assignment against a stub graph ---
class StubParam { value = 0; targets: number[] = [];
  setTargetAtTime(v: number) { this.value = v; this.targets.push(v); } }
class StubNode {
  context: unknown; type = ''; loop = false; buffer: unknown = null;
  gain = new StubParam(); frequency = new StubParam();
  Q = new StubParam(); pan = new StubParam();
  connect(n: unknown) { return n; } start() { /* stub */ }
}
class StubCtx {
  currentTime = 0;
  createOscillator() { const n = new StubNode(); n.context = this; return n; }
  createGain() { const n = new StubNode(); n.context = this; return n; }
  createBiquadFilter() { const n = new StubNode(); n.context = this; return n; }
  createStereoPanner() { const n = new StubNode(); n.context = this; return n; }
  createBufferSource() { const n = new StubNode(); n.context = this; return n; }
}
{
  const ctx = new StubCtx();
  const voices = new TrafficEngineVoices(
    ctx as never, new StubNode() as never, {} as never);
  const gains = () => (voices as never as { voices: { key: string | null;
    gain: StubNode }[] }).voices.map(v => [v.key, v.gain.gain.value]);
  const fleet = (keys: string[]) => keys.map((key, i) => src({
    key, kind: (['auto', 'scooter', 'tractor', 'pickup'] as const)[i % 4],
    x: -6 - i * 3, z: 0, vz: 7, roadSpeed: 7 }));
  voices.update(fleet(['a', 'b', 'c', 'd']), L, 0, 0, 1, 1 / 60);
  ok('pool: 4 traffic get 4 audible voices',
    gains().every(([, g]) => (g as number) > TRAFFIC_AUDIBLE_GAIN),
    JSON.stringify(gains()));
  voices.update(fleet(['b', 'c', 'd']), L, 0, 0, 1, 1 / 60); // hijack 'a'
  ok('pool: hijacked gaadi voice fades/free, others keep identity',
    gains().filter(([k]) => k === null).length === 1
    && ['b', 'c', 'd'].every(k => gains().some(([g]) => g === k)));
  voices.update(fleet(['b', 'c', 'd', 'e', 'f']), L, 0, 0, 1, 1 / 60);
  ok('pool: >4 sources capped at voice count, loudest win',
    gains().filter(([k]) => k !== null).length === TRAFFIC_VOICE_COUNT);
  voices.update([], L, 0, 0, 1, 1 / 60);
  ok('pool: empty road silences every voice',
    gains().every(([k, g]) => k === null && g === 0));
  voices.update([src({ key: 'x', kind: 'cycle', x: -4, z: 0 })],
    L, 0, 0, 1, 1 / 60);
  ok('pool: cycle source never takes a voice',
    gains().every(([k]) => k === null));
  voices.update([src({ key: 'far', x: 0, z: 200 })], L, 0, 0, 1, NaN);
  ok('pool: far source tracked but inaudible, NaN dt safe',
    gains().some(([k, g]) => k === 'far' && g === 0));
}
{
  const ctx = new StubCtx();
  const voices = new TrafficEngineVoices(
    ctx as never, new StubNode() as never, {} as never);
  const node = () => (voices as never as { voices: {
    key: string | null; harm3Gain: StubNode;
    highpass: StubNode }[] }).voices.find(v => v.key === 'idle1')!;
  voices.update([src({ key: 'idle1', x: -3.5, z: 0, roadSpeed: 0 })],
    L, 0, 0, 1, 1 / 60);
  ok('graph idle: highpass 35Hz, harm3 gain at auto harm[1]',
    node().highpass.type === 'highpass'
    && node().highpass.frequency.value === 35
    && near(node().harm3Gain.gain.value, 0.35, 1e-9));
  voices.update([src({ key: 'idle1', x: -3.5, z: 0, roadSpeed: 7 })],
    L, 0, 0, 1, 1 / 60);
  ok('graph cruise: highpass 6Hz, harm3 gain faded to 0',
    node().highpass.frequency.value === 6
    && node().harm3Gain.gain.value === 0);
}

console.log(fails ? `\n${fails} FAIL` : '\nALL PASS');
if (fails) process.exit(1);
