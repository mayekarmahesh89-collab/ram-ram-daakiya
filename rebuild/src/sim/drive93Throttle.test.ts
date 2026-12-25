// Drive93 lane-throttle: throttle pressure must grade drift
// beta, not switch it (tester RED since Drive90, Ratin
// 2026-12-23 20:47 "weight/speed/pressure should govern").
// Base f9d4b9b (Drive91+walkfix): drift79 setup beta vs
// throttle 0/.15/.3/.45/.55/.6/.7/.85/1 jumped 9.5-14.1deg
// in one step (pickup 1.0@.55 -> 10.6@.6, sedan 9.9,
// truck 11.9, bike 14.1) and bike thr1 flipped out to
// -0.7deg@60kmh. No intermediate angle existed.
// Gate0 UNPASSED: headless != feel; Ratin in real Chrome
// decides. Thresholds are the tester gate, not relaxed.
// Run: node --experimental-strip-types src/sim/drive93Throttle.test.ts
declare const process: any;
import { Vehicle, SPECS, type VehicleId } from './vehicles.ts';
let fail = 0, pass = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d);
  if (ok) pass++; else fail++;
};
const dt = 1 / 60;
const entry = (id: VehicleId) => {
  const v = new Vehicle(id); v.speed = 50 / 3.6;
  const tops = SPECS[id].gearTops;
  v.gear = Math.max(1, tops.findIndex(t => 50 < t * .92) + 1 || tops.length);
  return v;
};
// drift79 setup: 50kmh, 1.2s handbrake initiate steer+1,
// then counter-steer -.45 at fixed throttle, beta at 3s.
const betaAt = (id: VehicleId, thr: number, secs = 3) => {
  const v = entry(id);
  for (let i = 0; i < 72; i++)
    v.step(dt, { throttle: 1, steer: 1, brake: false, handbrake: true });
  for (let i = 0; i < secs * 60; i++)
    v.step(dt, { throttle: thr, steer: -.45, brake: false, handbrake: false });
  return v.slipAngle;
};

// Tester gate, exact sweep, the four named vehicles:
// intermediate angle 3-8deg in thr .3-.7, no >6deg step,
// thr1 holds >8deg (bike flip-out included).
for (const id of ['pickup', 'sedan', 'truck', 'bike'] as VehicleId[]) {
  const betas = [0, .15, .3, .45, .55, .6, .7, .85, 1]
    .map(thr => betaAt(id, thr));
  const mid = betas.slice(2, 7).some(b => b >= 3 && b <= 8);
  const maxJump = Math.max(...betas.slice(1)
    .map((b, i) => Math.abs(b - betas[i])));
  chk(`${id} throttle grades beta (tester gate)`,
    mid && maxJump <= 6 && betas[8] > 8,
    `beta=${betas.map(b => b.toFixed(1)).join('/')} maxJump=${maxJump.toFixed(1)}`);
  // Mid-throttle angle is an equilibrium, not a slow collapse:
  // still there at 6s; full throttle still held at 6s.
  const b45 = betaAt(id, .45, 6), b1 = betaAt(id, 1, 6);
  chk(`${id} mid/full beta sustained at 6s`,
    b45 >= 3 && b45 <= 8.5 && b1 > 8,
    `beta6s thr.45=${b45.toFixed(1)} thr1=${b1.toFixed(1)}`);
}

// Whole fleet continuity: fine sweep through the ignition
// band (.25-.65 in .05 steps) plus ends. No vehicle may
// jump >5.5deg per .05 throttle (base: 9.5-14.1 per .1 on
// the four named; measured Drive93 worst 5.0 auto).
// Drift vehicles must also grade: beta@.45 in 3-8.5deg,
// beta@1 >8deg, lift (thr0) exits to <3deg.
const THR = [0, .15, .25, .3, .35, .4, .45, .5, .55, .6, .65, .85, 1];
for (const id of Object.keys(SPECS) as VehicleId[]) {
  const betas = THR.map(thr => betaAt(id, thr));
  const maxJump = Math.max(...betas.slice(1)
    .map((b, i) => Math.abs(b - betas[i])));
  const drift = SPECS[id].driftGain >= .25;
  const at = (thr: number) => betas[THR.indexOf(thr)];
  chk(`${id} throttle-beta continuous (fine sweep)`,
    maxJump <= 5.5 && (!drift
      || (at(.45) >= 3 && at(.45) <= 8.5 && at(1) > 8
        && Math.abs(at(0)) < 3)),
    `beta=${betas.map(b => b.toFixed(1)).join('/')} maxJump=${maxJump.toFixed(1)}`);
}
console.log(fail ? `${fail} FAIL / ${pass} PASS` : `ALL PASS (${pass})`);
process.exit(fail ? 1 : 0);
