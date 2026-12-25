// drive93Run.test.ts — Drive93 lane-run: run float/clip FK gate.
// Real hero.glb through personMesh, translating +z at ground
// speed, law rate from gaitRate. Contact = toe joint Y < .07
// (sole proxy: raw clip toe min 35mm, sole ~30mm below toe
// joint); both-air = min toe > .07. Before (Drive91 f9d4b9b):
// air70 .517/.574/.632, contact 171/143/114ms, slide
// 45/29/17mm, hips 32-48mm HIGHER in contact than airborne
// (anti-phase bob) at 2.35/3.6/5.0 m/s. Gate0 UNPASSED:
// headless FK != Ratin Chrome feel.
declare const process: any;
// @ts-ignore node builtin in test
import { readFileSync } from 'node:fs';
// @ts-ignore node builtin in test
import { dirname, join } from 'node:path';
// @ts-ignore node builtin in test
import { fileURLToPath } from 'node:url';
import { gaitRate, RUN_AIR70_FK_ENGAGE, RUN_AIR70_FK_SPRINT,
  plantDemandM } from './heroGait.ts';
import { JUMP_APEX_M, JUMP_AIR_S, JUMP_LAND_VY } from './jumpLaw.ts';

let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};
const pub = join(dirname(fileURLToPath(import.meta.url)),
  '..', '..', 'public', 'assets');
const b64 = (f: string) => readFileSync(join(pub, f)).toString('base64');
(globalThis as any).self = globalThis;
(globalThis as any).window = {
  __GLB_B64: { 'hero.glb': b64('hero.glb') }, fetch: globalThis.fetch };
const { personMesh } = await import('./assets.ts');

async function probe(v: number) {
  const p: any = personMesh('assets/hero.glb');
  for (let i = 0; i < 200 && !p.has('Run_Loop'); i++)
    await new Promise(r => setTimeout(r, 25));
  if (!p.has('Run_Loop')) throw new Error('hero never loaded Run_Loop');
  p.setAnim('Run_Loop');
  const dt = 1 / 240, rate = gaitRate('Run_Loop', v, false);
  let air = 0, T = 0, onsets = 0, hC = 0, nC = 0, hA = 0, nA = 0;
  let hipsMin = 9, hipsMax = -9;
  const durs: number[] = [], slides: number[] = [];
  const inC = [false, false], c0 = [0, 0], zMin = [0, 0], zMax = [0, 0];
  for (let t = 0; t < 11; t += dt) {
    p.group.position.z += v * dt;
    p.setRate(rate, v); p.update(dt, dt);
    if (t < 3) continue;
    p.group.updateMatrixWorld(true);
    const el = (n: string) =>
      p.group.getObjectByName(n).matrixWorld.elements;
    const toeL = el('LeftToeBase')[13], toeR = el('RightToeBase')[13];
    const hips = el('Hips')[13], mn = Math.min(toeL, toeR); T += dt;
    if (mn > .07) { air += dt; hA += hips; nA++; }
    else { hC += hips; nC++; }
    hipsMin = Math.min(hipsMin, hips); hipsMax = Math.max(hipsMax, hips);
    [['Left', toeL], ['Right', toeR]].forEach(([pre, toe]: any, s) => {
      const az = el(pre + 'Foot')[14], c = toe < .07;
      if (c && !inC[s]) { inC[s] = true; c0[s] = t; zMin[s] = zMax[s] = az; onsets++; }
      if (c && inC[s]) {
        zMin[s] = Math.min(zMin[s], az); zMax[s] = Math.max(zMax[s], az);
      }
      if (!c && inC[s]) {
        inC[s] = false; durs.push(t - c0[s]); slides.push(zMax[s] - zMin[s]);
      }
    });
  }
  const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
  const cad = onsets / T * 60;
  return { air70: air / T, contact: avg(durs), slide: avg(slides),
    cad, stride: v / (cad / 60), hipsC: hC / nC, hipsA: hA / nA,
    hipsPP: hipsMax - hipsMin };
}

const e = await probe(2.35), m = await probe(3.6), s = await probe(5.0);
console.log('engage', JSON.stringify(e), '\nmid', JSON.stringify(m),
  '\nsprint', JSON.stringify(s));
// Engage jog: human flight range, long plant, no skate blowout.
chk('engage air70 <=.45 human jog (was .517)', e.air70 <= .45,
  e.air70.toFixed(3));
chk('engage contact >=190ms (was 171)', e.contact >= .190,
  (e.contact * 1000).toFixed(0) + 'ms');
chk('engage ankle slide <=75mm (was 45)', e.slide <= .075,
  (e.slide * 1000).toFixed(0) + 'mm');
chk('engage cadence 165-185, stride .72-.90',
  e.cad >= 165 && e.cad <= 185 && e.stride >= .72 && e.stride <= .90,
  `${e.cad.toFixed(0)}spm ${e.stride.toFixed(2)}m`);
// Mid-band.
chk('3.6 air70 <=.42 (Drive94, was .574 Drive91)', m.air70 <= .42, m.air70.toFixed(3));
chk('3.6 contact >=155ms, slide <=75mm (was 143/29)',
  m.contact >= .155 && m.slide <= .075,
  `${(m.contact * 1000).toFixed(0)}ms ${(m.slide * 1000).toFixed(0)}mm`);
// Sprint: Drive94 stance retarget (heroRunStance + hips
// drop + geometry plant reach) broke the Drive93 clip
// ceiling FK .554 -> .446; gate is the human <=.45 itself,
// same threshold as drive91Tester red #5. No softening.
chk('sprint air70 <=.45 human (Drive94, was .632/.554)',
  s.air70 <= .45, s.air70.toFixed(3));
chk('sprint contact >=140ms, slide <=60mm (was 114/17)',
  s.contact >= .140 && s.slide <= .060,
  `${(s.contact * 1000).toFixed(0)}ms ${(s.slide * 1000).toFixed(0)}mm`);
chk('sprint cadence 190-220, stride 1.35-1.60',
  s.cad >= 190 && s.cad <= 220 && s.stride >= 1.35 && s.stride <= 1.60,
  `${s.cad.toFixed(0)}spm ${s.stride.toFixed(2)}m`);
// Bob phase: hips must dip in contact, rise airborne (was
// inverted +32..48mm). PP bounded (was 55-85mm).
chk('hips dip in contact, rise in air, all speeds',
  e.hipsC < e.hipsA - .01 && m.hipsC < m.hipsA - .01
    && s.hipsC < s.hipsA - .01,
  `${e.hipsC.toFixed(3)}/${e.hipsA.toFixed(3)} ` +
  `${m.hipsC.toFixed(3)}/${m.hipsA.toFixed(3)} ` +
  `${s.hipsC.toFixed(3)}/${s.hipsA.toFixed(3)}`);
chk('hips bob pp <=60mm (was 55-85)',
  e.hipsPP <= .06 && m.hipsPP <= .06 && s.hipsPP <= .06,
  [e, m, s].map(x => (x.hipsPP * 1000).toFixed(0)).join('/') + 'mm');
// Measured constants cannot drift from shipped clip.
chk('RUN_AIR70_FK constants match FK +-0.04',
  Math.abs(e.air70 - RUN_AIR70_FK_ENGAGE) <= .04
    && Math.abs(s.air70 - RUN_AIR70_FK_SPRINT) <= .04,
  `${e.air70.toFixed(3)}/${RUN_AIR70_FK_ENGAGE} ` +
  `${s.air70.toFixed(3)}/${RUN_AIR70_FK_SPRINT}`);
chk('plant demand proxy <=.22 whole band',
  [2.0, 2.35, 3.0, 3.6, 4.6, 5.0].every(v =>
    plantDemandM('Run_Loop', v) <= .22));
// Jump arc sane (shipped jumpLaw, unchanged by this lane):
// apex .717m clears .64m crate, air .659s, land vy = v0.
chk('jump arc apex/air/land sane',
  Math.abs(JUMP_APEX_M - .717) < .01 && Math.abs(JUMP_AIR_S - .659) < .01
    && JUMP_LAND_VY === 4.35,
  `apex=${JUMP_APEX_M.toFixed(3)} air=${JUMP_AIR_S.toFixed(3)}`);
console.log(fail ? `drive93Run: ${fail} FAIL` : 'drive93Run: ALL PASS');
if (fail) process.exit(1);
