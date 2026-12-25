// drive96Walk.test.ts — Drive96 lane-walk: composed trunk
// lean FK gate. Prior lean laws assumed the clips upright;
// FK on shipped hero.glb (240Hz translating probe) showed
// Walk_Loop inherent trunk pitch ~4.7deg, Run_Loop ~12.1deg, so on-screen totals incl. main.ts
// group tilt were walk cap 6.2deg, jog engage 14.7deg,
// sprint 16.7deg (human brisk ~3-5, jog/sprint ~5-10) while
// heroGait.test asserted 3.4/8.2. heroLean is now a
// correction toward total-lean targets. This gate measures
// the Hips->Spine2 vector on the real composed pose and adds
// the main.ts cruise group tilt arithmetically (accel/carry/
// slope excluded), and guards arm sweep, sprint flight
// (.444 Drive94) and planted-ankle slide so straightening
// the trunk cannot break the run. Gate0 UNPASSED: headless
// FK != Ratin Chrome feel.
declare const process: any;
// @ts-ignore node builtin in test
import { readFileSync } from 'node:fs';
// @ts-ignore node builtin in test
import { dirname, join } from 'node:path';
// @ts-ignore node builtin in test
import { fileURLToPath } from 'node:url';
import { gaitRate } from './heroGait.ts';

let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};
const pub = join(dirname(fileURLToPath(import.meta.url)),
  '..', '..', 'public', 'assets');
(globalThis as any).self = globalThis;
(globalThis as any).window = {
  __GLB_B64: { 'hero.glb': readFileSync(join(pub, 'hero.glb'))
    .toString('base64') }, fetch: globalThis.fetch };
const { personMesh } = await import('./assets.ts');

// main.ts cruise group tilt (b5Pitch lean term, flat ground,
// no accel/carry): .012 walk -> .045 run across 2.0-2.35.
const groupTiltDeg = (v: number) => {
  const u = Math.max(0, Math.min(1, (v - 2.0) / .35));
  const k = u * u * (3 - 2 * u);
  return (.012 * Math.min(1, v / 1.6) * (1 - k)
    + .045 * Math.min(1, v / 4.6) * k) * 180 / Math.PI;
};

async function probe(gait: string, v: number) {
  const p: any = personMesh('assets/hero.glb');
  for (let i = 0; i < 200 && !p.has(gait); i++)
    await new Promise(r => setTimeout(r, 25));
  if (!p.has(gait)) throw new Error(`hero never loaded ${gait}`);
  p.setAnim(gait);
  const dt = 1 / 240, rate = gaitRate(gait as any, v, false);
  let T = 0, air = 0, trunkSum = 0, n = 0;
  const handL: number[] = [], handR: number[] = [];
  const slides: number[] = [];
  let runL: number[] = [], runR: number[] = [];
  const flush = (run: number[]) => {
    if (run.length > 20) {
      const m = run.slice(7, -7);
      slides.push(Math.max(...m) - Math.min(...m));
    }
  };
  for (let t = 0; t < 10; t += dt) {
    p.group.position.z += v * dt;
    p.setRate(rate, v); p.update(dt, dt);
    if (t < 3) continue;
    p.group.updateMatrixWorld(true);
    const el = (s: string) =>
      p.group.getObjectByName(s).matrixWorld.elements;
    const hips = el('Hips'), sp2 = el('Spine2');
    trunkSum += Math.atan2(sp2[14] - hips[14],
      sp2[13] - hips[13]) * 180 / Math.PI;
    handL.push(el('LeftHand')[14] - hips[14]);
    handR.push(el('RightHand')[14] - hips[14]);
    if (Math.min(el('LeftToeBase')[13],
      el('RightToeBase')[13]) > .07) air += dt;
    const plant = p.plantState();
    if (plant[0] >= .99) runL.push(el('LeftFoot')[14]);
    else { flush(runL); runL = []; }
    if (plant[1] >= .99) runR.push(el('RightFoot')[14]);
    else { flush(runR); runR = []; }
    T += dt; n++;
  }
  const pp = (a: number[]) => Math.max(...a) - Math.min(...a);
  const trunk = trunkSum / n;
  return { trunk, total: trunk + groupTiltDeg(v),
    sweepL: pp(handL), sweepR: pp(handR), air70: air / T,
    slideMm: slides.length
      ? slides.reduce((a, b) => a + b, 0) / slides.length * 1000 : 0 };
}

const w05 = await probe('Walk_Loop', .5);
const w16 = await probe('Walk_Loop', 1.6);
const r235 = await probe('Run_Loop', 2.35);
const r36 = await probe('Run_Loop', 3.6);
const r50 = await probe('Run_Loop', 5.0);
for (const [n, r] of [['walk.5', w05], ['walk1.6', w16],
  ['run2.35', r235], ['run3.6', r36], ['run5.0', r50]] as const)
  console.log(n, JSON.stringify(Object.fromEntries(
    Object.entries(r).map(([k, x]) => [k, +x.toFixed(3)]))));

// Total trunk lean incl. group tilt (was 6.2 / 14.7 / 16.7).
chk('walk cap total lean 3-5deg (was 6.2)',
  w16.total >= 3 && w16.total <= 5, w16.total.toFixed(2));
chk('stroll total lean <=4.5deg', w05.total <= 4.5,
  w05.total.toFixed(2));
chk('jog engage total lean 5.5-9deg (was 14.7)',
  r235.total >= 5.5 && r235.total <= 9, r235.total.toFixed(2));
chk('3.6 total lean 6-10deg', r36.total >= 6 && r36.total <= 10,
  r36.total.toFixed(2));
chk('sprint total lean 7-11deg (was 16.7)',
  r50.total >= 7 && r50.total <= 11, r50.total.toFixed(2));
chk('lean grows with run speed (engage < sprint)',
  r235.total < r50.total,
  `${r235.total.toFixed(2)} -> ${r50.total.toFixed(2)}`);
// Guards: straightening must not break arms / flight / plant.
chk('run arm sweep kept L/R >=.48m, ratio >=.85',
  r50.sweepL >= .48 && r50.sweepR >= .48
    && Math.min(r50.sweepL, r50.sweepR)
      / Math.max(r50.sweepL, r50.sweepR) >= .85,
  `${r50.sweepL.toFixed(3)}/${r50.sweepR.toFixed(3)}`);
chk('walk arm sweep kept L/R >=.36m',
  w16.sweepL >= .36 && w16.sweepR >= .36,
  `${w16.sweepL.toFixed(3)}/${w16.sweepR.toFixed(3)}`);
// Sampling window differs from drive93Run (the <=.45
// authority); guard here is no-regression <=.46.
chk('sprint flight air70 <=.46 (Drive94 .444, drive93 gate)',
  r50.air70 <= .46, r50.air70.toFixed(3));
chk('planted ankle slide <=15mm walk+run',
  w16.slideMm <= 15 && r50.slideMm <= 15,
  `${w16.slideMm.toFixed(0)}/${r50.slideMm.toFixed(0)}mm`);
console.log(fail ? `drive96Walk: ${fail} FAIL`
  : 'drive96Walk: ALL PASS');
if (fail) process.exit(1);
