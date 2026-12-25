// Drive79 laneL drift: countersteer catch, slip-work tax,
// throttle modulation, yaw ceiling. Before (f62b966): catch
// swapped straight into an opposite full-lock circle (yaw
// -17deg/s already at beta 2deg, heading -23deg 1.5s after
// catch), counter-hold truck GAINED speed 47->50kmh and
// bike/scooter circled at entry speed forever, throttle
// modulation was a cliff (thr.3 exit / thr.6 full hold,
// truck thr1 flipped out), into-steer yaw accelerated
// 25->61deg/s as speed bled (pirouette).
declare const process: any;
import { Vehicle, SPECS, type VehicleId } from './vehicles.ts';
let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};
const dt = 1 / 60;
const I = (throttle: number, steer: number, handbrake = false) =>
  ({ throttle, steer, brake: false, handbrake });
const entry = (id: VehicleId, kmh = 50) => {
  const v = new Vehicle(id); v.speed = kmh / 3.6;
  const tops = SPECS[id].gearTops;
  v.gear = Math.max(1, tops.findIndex(t => kmh < t * .92) + 1 || tops.length);
  return v;
};
const initiate = (id: VehicleId) => {
  const v = entry(id);
  for (let i = 0; i < 72; i++) v.step(dt, I(1, 1, true));
  return v;
};

// Catch: full counter + lift straightens with a straight
// window; heading 1s after catch stays near catch heading.
for (const id of ['pickup', 'sedan', 'truck'] as VehicleId[]) {
  const v = initiate(id); const h0 = v.heading;
  let straight = 0, yawAtBeta2 = 99;
  for (let i = 0; i < 60; i++) {
    v.step(dt, I(0, -1));
    if (Math.abs(v.slipAngle) < 2 && Math.abs(v.yawRate * 57.3) < 8)
      straight += dt;
    if (yawAtBeta2 === 99 && Math.abs(v.slipAngle) < 2)
      yawAtBeta2 = v.yawRate * 57.3;
  }
  const dh = (v.heading - h0) * 57.3;
  chk(`${id} catch straightens (window + bounded heading@1s)`,
    straight >= .08 && Math.abs(dh) <= 12 && Math.abs(yawAtBeta2) <= 14,
    `window=${straight.toFixed(2)}s dh@1s=${dh.toFixed(0)}deg yaw@beta2=${yawAtBeta2.toFixed(0)}/s`);
  // Release the wheel at catch: goes straight, no circle.
  const v2 = initiate(id);
  for (let i = 0; i < 30; i++) v2.step(dt, I(0, -1));
  const h1 = v2.heading;
  for (let i = 0; i < 120; i++) v2.step(dt, I(0, 0));
  chk(`${id} catch+release goes straight`,
    Math.abs(v2.yawRate * 57.3) < 3
      && Math.abs((v2.heading - h1) * 57.3) < 15,
    `yaw=${(v2.yawRate * 57.3).toFixed(1)}/s dh=${((v2.heading - h1) * 57.3).toFixed(0)}deg`);
}

// Counter-hold costs speed on every drift vehicle (no free
// perpetual circle), beta still sustained (GTA hold intact).
for (const id of ['pickup', 'sedan', 'truck', 'auto', 'bike',
  'scooter', 'lorry'] as VehicleId[]) {
  const v = initiate(id); const k0 = v.speed * 3.6;
  for (let i = 0; i < 300; i++) v.step(dt, I(1, -1, true));
  chk(`${id} counter-hold bleeds, beta sustained`,
    v.speed * 3.6 < k0 - 1.5 && Math.abs(v.slipAngle) > 7,
    `${k0.toFixed(0)}->${(v.speed * 3.6).toFixed(0)}kmh/5s beta=${v.slipAngle.toFixed(1)}`);
}

// Throttle modulation graded: part throttle shallows/dies
// slower than lift, full holds; no truck full-throttle flip.
{
  const betaAt = (id: VehicleId, thr: number, secs = 3) => {
    const v = initiate(id);
    for (let i = 0; i < secs * 60; i++) v.step(dt, I(thr, -.45));
    return { beta: v.slipAngle, kmh: v.speed * 3.6,
      yaw: v.yawRate * 57.3 };
  };
  const p0 = betaAt('pickup', 0), p3 = betaAt('pickup', .3),
    p6 = betaAt('pickup', .6), p1 = betaAt('pickup', 1);
  chk('pickup throttle modulation graded (exit/shallow/hold)',
    Math.abs(p0.beta) < 3 && p6.beta > 8 && p1.beta > 8
      && p1.kmh < 56,
    `beta thr0/.3/.6/1=${[p0, p3, p6, p1].map(x => x.beta.toFixed(1)).join('/')} kmh@1=${p1.kmh.toFixed(0)}`);
  const t1 = betaAt('truck', 1);
  chk('truck full-throttle power-slide does not flip out',
    t1.beta > 2 && t1.yaw > -6,
    `beta=${t1.beta.toFixed(1)} yaw=${t1.yaw.toFixed(0)}/s kmh=${t1.kmh.toFixed(0)}`);
}

// Into-steer yaw does not pirouette as speed bleeds; beta
// capped; speed bleeds (energy cost).
{
  const v = entry('pickup'); let yawPk = 0, betaPk = 0;
  for (let i = 0; i < 480; i++) {
    v.step(dt, I(1, 1, true));
    if (i > 180) yawPk = Math.max(yawPk, Math.abs(v.yawRate * 57.3));
    betaPk = Math.max(betaPk, Math.abs(v.slipAngle));
  }
  chk('pickup into-steer drift: yaw capped, beta capped, bleeds',
    yawPk <= 74 && betaPk <= 16 && v.speed * 3.6 < 25,
    `yawPk>3s=${yawPk.toFixed(0)}/s betaPk=${betaPk.toFixed(1)} endKmh=${(v.speed * 3.6).toFixed(0)}`);
}

// Mass: loaded pickup bleeds more in counter-hold and
// catches slower than empty (weight pressure / yaw inertia).
{
  const hold = (kg: number) => {
    const v = initiate('pickup'); v.setLoadKg(kg);
    const k0 = v.speed * 3.6;
    for (let i = 0; i < 300; i++) v.step(dt, I(1, -1, true));
    return k0 - v.speed * 3.6;
  };
  chk('loaded pickup drift bleeds more than empty',
    hold(400) > hold(0) + .5,
    `bleed empty=${hold(0).toFixed(1)} loaded400=${hold(400).toFixed(1)}kmh/5s`);
}

// Tyre marks/sound sync: rear slip angle (scratch/paint
// input) is high in hold and collapses on catch exit.
{
  const v = initiate('pickup');
  for (let i = 0; i < 60; i++) v.step(dt, I(1, -1, true));
  const alphaHold = Math.abs(v.alphaRearDeg);
  for (let i = 0; i < 60; i++) v.step(dt, I(0, 0));
  chk('rear slip angle collapses on exit (marks/screech follow)',
    alphaHold > 4 && Math.abs(v.alphaRearDeg) < 2.5,
    `alphaR hold=${alphaHold.toFixed(1)} exit=${Math.abs(v.alphaRearDeg).toFixed(1)}deg`);
}
console.log(fail ? `${fail} FAIL` : 'ALL PASS');
process.exit(fail ? 1 : 0);
