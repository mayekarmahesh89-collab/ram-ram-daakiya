// Drive94 lane-sound: exhaust identity under load + screech by
// slip/load. Measured defects at b18c09d9 (probe, plan math):
// (1) exhaust harmonic centroid STATIC idle=cruise=WOT=overrun
//     every kind (pickup 1.354, tractor 1.570); player rendered
//     static engineRenderMix, never plan.partials.
// (2) screech load: load .03 gain .187 (42% nominal) then 0 at
//     load .02 (touch/lift step .187); tone share/Q/flutter
//     load-invariant.
// (3) combined slip ignored: alpha14/beta14/80 identical for
//     longSlip 0..0.8 (power slide = coast slide).
// Anchors bit-identical: exhaust load=0, screech load=1 and
// longSlip<=0.30. Sound UNHEARD headless; ear = Ratin in Chrome.
// Run: node --experimental-strip-types src/ui/drive94Sound.test.ts
declare const process: { exit(code: number): never };
import { EXHAUST_KINDS, EXHAUST_PROFILES, exhaustVoicePlan }
  from './exhaustProfiles.ts';
import { tyreScratchParams } from './tyreScratch.ts';
import { trafficVoicePlan } from './trafficAudio.ts';
// @ts-ignore node builtin in test
import * as fs from 'node:fs';

let fail = 0;
const ok = (c: boolean, m: string, x = '') => {
  console.log(`${c ? 'PASS' : 'FAIL'} ${m} ${x}`); if (!c) fail++;
};
const near = (a: number, b: number, e = 1e-9) => Math.abs(a - b) <= e;

// --- exhaust effort tilt ---
{
  const idle = (k: typeof EXHAUST_KINDS[number]) =>
    exhaustVoicePlan(k, { rpmFrac: 0, load: 0 });
  const wot = (k: typeof EXHAUST_KINDS[number]) =>
    exhaustVoicePlan(k, { rpmFrac: .85, load: 1 });
  // load=0 anchor: partials = legacy static recipe exactly
  ok(EXHAUST_KINDS.every(k => {
    const p = EXHAUST_PROFILES[k], v = idle(k);
    const st = 1 + p.subGain + p.harm[0] + p.harm[1];
    return near(v.partials.fund, 1 / st)
      && near(v.partials.sub, p.subGain / st)
      && near(v.partials.harm[0], p.harm[0] / st)
      && near(v.partials.harm[1], p.harm[1] / st);
  }), 'exhaust: idle partials bit-identical to legacy recipe');
  const petrol = EXHAUST_KINDS.filter(k =>
    EXHAUST_PROFILES[k].popRate > 0);
  const diesel = EXHAUST_KINDS.filter(k =>
    EXHAUST_PROFILES[k].popRate === 0 && k !== 'cycle');
  ok(petrol.every(k =>
    wot(k).harmonicCentroid > idle(k).harmonicCentroid + .05),
    'exhaust: every petrol centroid rises >=.05 idle->WOT',
    petrol.map(k => `${k} ${idle(k).harmonicCentroid.toFixed(3)}->${wot(k).harmonicCentroid.toFixed(3)}`).join(' '));
  ok(diesel.every(k =>
    wot(k).harmonicCentroid < idle(k).harmonicCentroid - .03
    && wot(k).partials.sub > idle(k).partials.sub),
    'exhaust: every diesel deepens idle->WOT (centroid down, sub up)',
    diesel.map(k => `${k} ${idle(k).harmonicCentroid.toFixed(3)}->${wot(k).harmonicCentroid.toFixed(3)}`).join(' '));
  // identity separation widens under load: closest petrol/diesel
  // centroid gap at WOT exceeds idle gap for the confusable pair
  ok(wot('pickup').harmonicCentroid - wot('tractor').harmonicCentroid
      > idle('pickup').harmonicCentroid
        - idle('tractor').harmonicCentroid + .15,
    'exhaust: pickup/tractor centroid separation widens under load',
    `idle ${(idle('pickup').harmonicCentroid - idle('tractor').harmonicCentroid).toFixed(3)} wot ${(wot('pickup').harmonicCentroid - wot('tractor').harmonicCentroid).toFixed(3)}`);
  ok(EXHAUST_KINDS.every(k => {
    const v = wot(k);
    return near(v.partials.fund + v.partials.sub
      + v.partials.harm[0] + v.partials.harm[1], 1)
      && v.peakBound <= EXHAUST_PROFILES[k].engineGain
        + EXHAUST_PROFILES[k].noiseGain * 2.6
        + EXHAUST_PROFILES[k].turboGain + 1e-9;
  }), 'exhaust: WOT partials sum 1, peak bound not grown');
  // lug (low rpm, full load) still tilts: diesel grunt present
  const lug = exhaustVoicePlan('tractor', { rpmFrac: .1, load: 1 });
  ok(lug.harmonicCentroid < idle('tractor').harmonicCentroid - .02,
    'exhaust: tractor lug deepens vs idle',
    `${idle('tractor').harmonicCentroid.toFixed(3)}->${lug.harmonicCentroid.toFixed(3)}`);
  // wiring: player renders plan partials; traffic harmGain tilts
  const audio = fs.readFileSync(new URL('./audio.ts', import.meta.url), 'utf8');
  ok(audio.includes('plan.partials.fund')
    && audio.includes('plan.partials.harm[i]'),
    'wiring: player renders plan.partials (not static mix)');
  const src = { kind: 'pickup' as const, x: 5, z: 0, vx: 0, vz: 0,
    roadSpeed: 40, key: 't' };
  const L = { x: 0, z: 0, fx: 0, fz: 1, heading: 0 };
  const cruise = trafficVoicePlan(src as never, L, 0, 0, 1, 0);
  const pull = trafficVoicePlan(src as never, L, 0, 0, 1, 3);
  ok(pull.harmGain > cruise.harmGain,
    'wiring: traffic harmGain rises under accel load',
    `${cruise.harmGain.toFixed(3)}->${pull.harmGain.toFixed(3)}`);
}

// --- screech by load ---
const drift = (o: object = {}) => tyreScratchParams({
  slipAngleDeg: 14, betaDeg: 14, longSlip: 0, loadRatio: 1,
  surface: 'tarmac', speedKmh: 80, kind: 'pickup', ...o });
{
  ok(near(drift().gain, .444, .002) && near(drift().hz, 1614, 2),
    'screech: load=1 anchor unchanged (.444/1614Hz)',
    `${drift().gain.toFixed(3)}/${drift().hz.toFixed(0)}`);
  const loads = [.03, .1, .25, .4, .6, 1, 1.3, 1.6];
  const gs = loads.map(l => drift({ loadRatio: l }).gain);
  ok(gs.every((g, i) => i === 0 || g > gs[i - 1])
    && gs[0] < drift().gain * .1 && gs[2] < drift().gain * .55,
    'screech: gain graded by load, light tyre faint',
    loads.map((l, i) => `${l}:${gs[i].toFixed(3)}`).join(' '));
  ok(drift({ loadRatio: .021 }).gain < .025
    && drift({ loadRatio: .02 }).gain === 0,
    'screech: touch/lift step <=.025 (was .187)',
    `g(.021)=${drift({ loadRatio: .021 }).gain.toFixed(3)}`);
  const light = drift({ loadRatio: .25 }), heavy = drift({ loadRatio: 1.6 });
  ok(light.toneGain / light.gain < drift().toneGain / drift().gain
    && heavy.toneGain / heavy.gain > drift().toneGain / drift().gain
    && light.q < drift().q && heavy.q > drift().q
    && light.hz > drift().hz && heavy.hz < drift().hz
    && light.flutterDepth < heavy.flutterDepth,
    'screech: load timbre (tone/Q/flutter up, pitch down with load)',
    `toneShare ${(light.toneGain / light.gain).toFixed(3)}/${(drift().toneGain / drift().gain).toFixed(3)}/${(heavy.toneGain / heavy.gain).toFixed(3)} q ${light.q.toFixed(2)}/${drift().q.toFixed(2)}/${heavy.q.toFixed(2)} hz ${light.hz.toFixed(0)}/${drift().hz.toFixed(0)}/${heavy.hz.toFixed(0)}`);
}

// --- combined slip ---
{
  const ls = [0, .3, .45, .6, .8].map(x => drift({ longSlip: x }));
  ok(near(ls[0].gain, ls[1].gain) && near(ls[0].hz, ls[1].hz),
    'combined: longSlip<=.30 legacy bit-identical');
  ok(ls[4].gain > ls[1].gain + .04 && ls[4].hz > ls[1].hz * 1.05
    && ls[4].q < ls[1].q
    && ls[4].scratchGain / ls[4].gain > ls[1].scratchGain / ls[1].gain
    && ls[4].flutterHz > ls[1].flutterHz,
    'combined: power slide louder/higher/broader/scratchier',
    ls.map(p => `${p.gain.toFixed(3)}/${p.hz.toFixed(0)}Hz/q${p.q.toFixed(2)}`).join(' '));
  // shallow drift + spin builds earlier (alpha10)
  const a10 = (x: number) => tyreScratchParams({ slipAngleDeg: 10,
    betaDeg: 10, longSlip: x, loadRatio: 1, surface: 'tarmac',
    speedKmh: 50, kind: 'pickup' });
  ok(a10(.7).gain > a10(0).gain * 1.15,
    'combined: shallow power slide builds >15%',
    `${a10(0).gain.toFixed(3)}->${a10(.7).gain.toFixed(3)}`);
  // pure longitudinal straight line: no new voice (burnout/lock own it)
  ok(tyreScratchParams({ slipAngleDeg: 0, betaDeg: 0, longSlip: .8,
    loadRatio: 1, surface: 'tarmac', speedKmh: 60,
    kind: 'pickup' }).gain === 0,
    'combined: straight-line longSlip alone still silent');
  // cap + finite across grid
  let capOk = true;
  for (const l of [0, .1, .5, 1, 1.8]) for (const x of [0, .5, 1])
    for (const a of [6, 14, 30]) {
      const p = drift({ loadRatio: l, longSlip: x, slipAngleDeg: a, betaDeg: a });
      if (!(p.gain <= .6 && isFinite(p.hz) && isFinite(p.q))) capOk = false;
    }
  ok(capOk, 'combined/load grid: gain <=.60 cap, finite');
}

console.log(fail ? `drive94Sound: ${fail} FAIL` : 'drive94Sound: ALL PASS');
process.exit(fail ? 1 : 0);
