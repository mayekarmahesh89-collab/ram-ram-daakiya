// Drive78 lane12: tyre/engine sound mapping math.
// Ratin: tyre-scratch not great, exhaust identifiable per vehicle,
// drift screech realistic. Measured defects (see REPORT.md):
//  1. Village-speed screech triple speed-gated (drift gain .057
//     @15kmh alpha14 vs engine ~.45 same bus; lock .050 @10kmh
//     cliffing to .272 @16). Speed now gates once (slip-speed).
//  2. Exhaust AM depth overflow: tractor idle/full-load
//     putter+lope = 1.100 -> AM base -0.100, gain to -1.20x
//     engineLevel (phase-inverted, past peak bound).
//  3. Fundamental floor desync: auto idle fundamental floored
//     7.92->12Hz (traffic 16Hz) while putter AM ran at 7.92Hz.
// Pure plan math only — sound itself is UNVERIFIABLE headless;
// timbre verdict is Ratin's ear in real Chrome. Gate0 UNPASSED.
// Run: node --experimental-strip-types src/ui/drive78TyreEngineAudio.test.ts
declare const process: { exit(code: number): never };
import {
  aggregateTyreScratch, tyreScratchParams,
} from './tyreScratch.ts';
import {
  EXHAUST_KINDS, EXHAUST_PROFILES, exhaustVoicePlan,
} from './exhaustProfiles.ts';
import { trafficVoicePlan } from './trafficAudio.ts';
// @ts-ignore node builtin in test
import * as fs from 'node:fs';

let fail = 0;
const ok = (c: boolean, m: string, x = '') => {
  console.log(`${c ? 'PASS' : 'FAIL'} ${m} ${x}`);
  if (!c) fail++;
};
const near = (a: number, b: number, eps: number) =>
  Math.abs(a - b) <= eps;

const drift = (kmh: number, alpha = 14, beta = 14) =>
  tyreScratchParams({ slipAngleDeg: alpha, betaDeg: beta,
    longSlip: 0, loadRatio: 1, surface: 'tarmac', speedKmh: kmh,
    kind: 'pickup', gear: 2 });
const lock = (kmh: number) => tyreScratchParams({
  slipAngleDeg: 0, longSlip: 0.75, loadRatio: 1, surface: 'tarmac',
  speedKmh: kmh, brakePedal: 1, lockSlip: 0.75, kind: 'pickup' });

// --- 1. village-speed drift audible, anchors preserved ---
ok(near(drift(15).gain, 0.105, 0.01) && drift(15).gain > 0.09,
  'drift 15kmh/a14 gain ~.105 (was .057 triple-gated)',
  drift(15).gain.toFixed(3));
ok(drift(8).gain > 0.055 && drift(8).gain < 0.09
  && drift(5).gain > 0.04 && drift(5).gain < 0.07,
  'drift crawl scrub faint, not plateaued/silent',
  `${drift(5).gain.toFixed(3)}/${drift(8).gain.toFixed(3)}`);
ok(near(drift(30).gain, 0.173, 0.002)
  && near(drift(60).gain, 0.329, 0.002)
  && near(drift(60).hz, 1430, 3),
  'drift >=25kmh anchors bit-identical',
  `${drift(30).gain.toFixed(3)}/${drift(60).gain.toFixed(3)}`);
{
  let mono = true, prev = -1;
  for (const kmh of [5, 8, 12, 15, 20, 25, 30, 45, 60]) {
    const g = drift(kmh).gain;
    if (g < prev) mono = false;
    prev = g;
  }
  ok(mono, 'drift gain monotonic in speed (same slip)');
  mono = true; prev = -1;
  for (const a of [8, 10, 12, 14, 18]) {
    const g = drift(20, a, a).gain;
    if (g < prev) mono = false;
    prev = g;
  }
  ok(mono, 'drift gain monotonic in slip angle @20kmh');
}
ok(drift(8, 10, 2).gain < 0.015 && drift(30, 4, 4).gain === 0,
  'U-turn geometry / normal corner still quiet/silent',
  drift(8, 10, 2).gain.toFixed(3));
{
  const agg = aggregateTyreScratch([-1, 1].map(side => ({
    slipAngleDeg: 14, betaDeg: 14, longSlip: 0, loadRatio: 1,
    surface: 'tarmac' as const, speedKmh: 15, kind: 'pickup',
    side: side as -1 | 1 })));
  ok(agg.params.gain > 0.12 && agg.params.gain <= 0.6,
    'aggregate 2-tyre village drift > .12 (was ~.071)',
    agg.params.gain.toFixed(3));
}

// --- 2. brake-lock descending howl without the cliff ---
ok(lock(2).gain === 0 && lock(5).gain > 0.02 && lock(5).gain < 0.06
  && lock(10).gain > 0.12,
  'lock silent at crawl, audible @5, howling @10 (was .009/.050)',
  `${lock(5).gain.toFixed(3)}/${lock(10).gain.toFixed(3)}`);
ok(lock(5).gain < lock(10).gain && lock(10).gain < lock(16).gain
  && near(lock(16).gain, 0.272, 0.002)
  && near(lock(30).gain, 0.5, 0.002)
  && lock(10).hz < lock(30).hz,
  'lock gain/pitch still fall into the stop, >=16kmh unchanged',
  `${lock(16).gain.toFixed(3)}/${lock(30).gain.toFixed(3)}`);

// --- 3. exhaust AM depth can never phase-invert ---
{
  let worst = 0, worstAt = '';
  for (const k of EXHAUST_KINDS)
    for (let rf = 0; rf <= 1.001; rf += 0.05)
      for (let load = 0; load <= 1.001; load += 0.05)
        for (const overrun of [0, 1]) {
          const p = exhaustVoicePlan(k, { rpmFrac: rf, load, overrun });
          const sum = p.putterDepth + p.lopeDepth;
          if (sum > worst) { worst = sum; worstAt = `${k} rf${rf.toFixed(2)} load${load.toFixed(2)}`; }
        }
  ok(worst <= 0.92 + 1e-9,
    'putter+lope <= 0.92 every kind/rpm/load/overrun (was 1.100)',
    `worst ${worst.toFixed(3)} ${worstAt}`);
  const lug = exhaustVoicePlan('tractor', { rpmFrac: 0, load: 1 });
  ok(near(lug.putterDepth + lug.lopeDepth, 0.92, 1e-9)
    && near(lug.lopeDepth / lug.putterDepth, 0.55 * 0.5, 1e-9),
    'tractor lug: capped, lope/putter identity ratio preserved',
    `${lug.putterDepth.toFixed(3)}+${lug.lopeDepth.toFixed(3)}`);
  const idle = exhaustVoicePlan('tractor', { rpmFrac: 0, load: 0 });
  ok(near(idle.putterDepth, 0.6375, 1e-9),
    'tractor idle/no-load depth unchanged (below cap)',
    idle.putterDepth.toFixed(4));
}

// --- 4. fundamental = true firing rate, synced with putter ---
{
  let sync = true;
  for (const k of EXHAUST_KINDS) {
    if (k === 'cycle') continue;
    for (const rf of [0, 0.1, 0.25, 0.5, 1]) {
      const p = exhaustVoicePlan(k, { rpmFrac: rf, load: 0.5 });
      if (!near(p.fundamental, p.putterHz, 1e-9)) sync = false;
    }
  }
  ok(sync, 'fundamental == putterHz every engine/rpmFrac');
  const auto = exhaustVoicePlan('auto', { rpmFrac: 0, load: 0 });
  const bike = exhaustVoicePlan('bike', { rpmFrac: 0, load: 0 });
  ok(near(auto.fundamental, 950 / 120, 1e-9)
    && near(bike.fundamental, 1300 / 120, 1e-9),
    'auto/bike idle fundamental true 7.92/10.83Hz (was floored 12)',
    `${auto.fundamental.toFixed(2)}/${bike.fundamental.toFixed(2)}`);
  ok(exhaustVoicePlan('cycle', { rpmFrac: 0.5, load: 0 })
    .fundamental === 0, 'cycle fundamental still 0 (no engine)');
  const tAuto = trafficVoicePlan(
    { key: 'k', kind: 'auto', x: 0, z: 5, vx: 0, vz: 0, roadSpeed: 0 },
    { x: 0, z: 0, heading: 0 }, 0, 0, 1);
  ok(near(tAuto.fundamental, tAuto.putterHz, 1e-9)
    && tAuto.fundamental < 12,
    'traffic stopped auto fundamental synced (was 16 vs 9.74)',
    `${tAuto.fundamental.toFixed(2)}Hz`);
  // Renderer guards: no second hand floor drifting from the plan.
  const audio = fs.readFileSync(
    new URL('./audio.ts', import.meta.url), 'utf8');
  const traffic = fs.readFileSync(
    new URL('./trafficAudio.ts', import.meta.url), 'utf8');
  ok(!audio.includes('Math.max(12, (this.rpm / 60)')
    && !traffic.includes('Math.max(16, (rpm / 60)'),
    'renderers carry no fundamental floor');
}

// --- 5. peak budgets did not grow ---
{
  let okPeak = true;
  for (const k of EXHAUST_KINDS) {
    const prof = EXHAUST_PROFILES[k];
    for (const rf of [0, 0.5, 1]) for (const load of [0, 1]) {
      const p = exhaustVoicePlan(k, { rpmFrac: rf, load, overrun: 1 });
      if (p.peakBound > prof.engineGain + prof.noiseGain * 1.82
        + prof.turboGain + prof.overrunNoise + 1e-9) okPeak = false;
    }
  }
  ok(okPeak, 'exhaust peakBound within profile budget (grid)');
}

console.log(fail ? `${fail} FAIL` : 'drive78TyreEngineAudio ALL PASS');
process.exit(fail ? 1 : 0);
