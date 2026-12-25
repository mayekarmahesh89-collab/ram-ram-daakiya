// Drive93 lane-tyre: screech gain must BUILD, not switch.
// Tester red (Drive91): @80kmh pickup gain by beta 0/4/8/12/16/
// 22/30 = 0/0/.023/.303/.500/.500/.500 — 13.4x cliff beta8->12,
// near-silent shallow slide then full howl. Ratin 2026-12-23:
// tyre-scratch not great, highly realistic, drift W+A+Space.
// Fix (tyreScratch.ts): lat = ramp(alpha,4,14)^0.80 (concave
// onset shoulder, alpha>=14 anchors bit-identical) + betaGate
// smoothstepped 2->9deg. Gain stays 0.5*intensity^1.3 x load x
// surface x voice, capped 0.60 — monotonic in slip/beta/speed/
// load, per-surface factors unchanged.
// BOUND STATED: in every sweep below (beta 0..30 in 1deg steps),
// wherever the previous gain >= 0.01 (audible floor; below it a
// ratio is onset-from-silence, bounded instead by the absolute
// step), the 1deg step ratio is <= 2.5x, and the absolute 1deg
// step is <= 0.10 gain. Tester gate also pinned: beta8 >= .04
// and beta8->12 <= 4x @80kmh.
// Plan math only — sound UNHEARD headless; Gate0 UNPASSED.
// Run: node --experimental-strip-types src/ui/drive93Tyre.test.ts
declare const process: { exit(code: number): never };
import { tyreScratchParams } from './tyreScratch.ts';

let fail = 0;
const ok = (c: boolean, m: string, x = '') => {
  console.log(`${c ? 'PASS' : 'FAIL'} ${m} ${x}`); if (!c) fail++;
};

type Surf = 'tarmac' | 'dirt' | 'mud';
const g = (alpha: number, beta: number | undefined, kmh: number,
    load = 1, surface: Surf = 'tarmac') => tyreScratchParams({
  slipAngleDeg: alpha, betaDeg: beta, longSlip: .2, loadRatio: load,
  surface, speedKmh: kmh, kind: 'pickup' }).gain;

// --- tester gate, exact setup ---
{
  const gains = [0, 4, 8, 12, 16, 22, 30].map(b => g(b, b, 80));
  ok(g(8, 8, 80) >= .04 && g(12, 12, 80) / g(8, 8, 80) <= 4,
    'tester gate: beta8 audible, beta8->12 <=4x @80',
    `gains=${gains.map(x => x.toFixed(3)).join('/')} `
    + `ratio=${(g(12, 12, 80) / g(8, 8, 80)).toFixed(2)}x`);
  ok(g(4, 4, 80) === 0 && g(6, 6, 80) > .01 && g(6, 6, 80) < g(8, 8, 80),
    'onset: cornering 4deg silent, 6deg faint build',
    `g6=${g(6, 6, 80).toFixed(3)}`);
  // alpha>=14 anchors bit-identical to pre-fix (drive78/90 pins)
  ok(Math.abs(g(14, 14, 80) - .444) < .002
    && Math.abs(g(16, 16, 80) - .500) < .002
    && Math.abs(g(12, 12, 80) - .296) < .01,
    'deep-slide loudness preserved (12/14/16deg)',
    [12, 14, 16].map(b => g(b, b, 80).toFixed(3)).join('/'));
}

// --- numeric sweep beta 0..30, 1deg steps: bound + monotonic ---
function sweep(label: string, fn: (deg: number) => number) {
  const gs = Array.from({ length: 31 }, (_, d) => fn(d));
  const mono = gs.every((x, i) => i === 0 || x >= gs[i - 1] - 1e-12);
  let maxRatio = 0, at = -1, maxAbs = 0;
  for (let i = 1; i <= 30; i++) {
    maxAbs = Math.max(maxAbs, gs[i] - gs[i - 1]);
    if (gs[i - 1] >= .01 && gs[i] / gs[i - 1] > maxRatio) {
      maxRatio = gs[i] / gs[i - 1]; at = i;
    }
  }
  ok(mono && maxRatio <= 2.5 && maxAbs <= .10
    && gs.every(x => x <= .6),
    `sweep ${label}: monotonic, step<=2.5x (prev>=.01), cap .6`,
    `maxRatio=${maxRatio.toFixed(2)}x@${at}deg `
    + `maxAbsStep=${maxAbs.toFixed(3)} `
    + `g8/12/16/30=${[8, 12, 16, 30].map(d => gs[d].toFixed(3)).join('/')}`);
  return gs;
}
for (const kmh of [15, 30, 50, 80, 120])
  sweep(`alpha=beta ${kmh}kmh tarmac`, d => g(d, d, kmh));
sweep('alpha-only (no beta) 80kmh', d => g(d, undefined, 80));
sweep('beta-only alpha14 80kmh', d => g(14, d, 80));
sweep('beta-only alpha10 50kmh', d => g(10, d, 50));
sweep('load 0.4 80kmh', d => g(d, d, 80, .4));
sweep('load 1.6 80kmh', d => g(d, d, 80, 1.6));
sweep('dirt 80kmh', d => g(d, d, 80, 1, 'dirt'));
sweep('mud 80kmh', d => g(d, d, 80, 1, 'mud'));

// --- speed / load / surface grading preserved at shallow slip ---
ok(g(8, 8, 30) < g(8, 8, 50) && g(8, 8, 50) < g(8, 8, 80)
  && g(8, 8, 30) > .03,
  'shallow slide graded by speed, audible @30',
  [30, 50, 80].map(k => g(8, 8, k).toFixed(3)).join('/'));
ok(g(10, 10, 80, .4) < g(10, 10, 80, 1)
  && g(10, 10, 80, 1) < g(10, 10, 80, 1.6),
  'shallow slide graded by load',
  [.4, 1, 1.6].map(l => g(10, 10, 80, l).toFixed(3)).join('/'));
ok(g(10, 10, 80, 1, 'tarmac') > g(10, 10, 80, 1, 'dirt')
  && g(10, 10, 80, 1, 'dirt') > g(10, 10, 80, 1, 'mud'),
  'per-surface gain order tarmac>dirt>mud at shallow slip',
  (['tarmac', 'dirt', 'mud'] as Surf[])
    .map(s => g(10, 10, 80, 1, s).toFixed(3)).join('/'));
// crawl geometry still faint (lane13 pins, re-asserted here)
ok(g(15.7, 3.6, 11) < .025 && g(10, 2, 8) < .015,
  'full-lock crawl / U-turn scrub still faint',
  `crawl=${g(15.7, 3.6, 11).toFixed(3)} uturn=${g(10, 2, 8).toFixed(3)}`);
// W+A+Space: handbrake lock voice still howls (unchanged path),
// drift component now already audible before the lock bites.
{
  const lock = tyreScratchParams({ slipAngleDeg: 10, betaDeg: 12,
    longSlip: .75, loadRatio: 1, surface: 'tarmac', speedKmh: 40,
    handbrake: true, throttle: 1, lockSlip: .75, kind: 'pickup' });
  ok(lock.gain > .3 && g(10, 12, 40) > .05,
    'W+A+Space lock howls; pre-lock drift already audible',
    `lock=${lock.gain.toFixed(3)} driftOnly=${g(10, 12, 40).toFixed(3)}`);
}

console.log(fail ? `drive93Tyre: ${fail} FAIL` : 'drive93Tyre: ALL PASS');
process.exit(fail ? 1 : 0);
