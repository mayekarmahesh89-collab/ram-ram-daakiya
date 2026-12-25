declare const process: any;
// Drive72 lane02 physics core: steering radius (radiusFull),
// part-throttle bite (PEDAL_EXP) + mid-gear pull, firm-soil
// offroad (crop/grass not crawling, mud still heavy), Ackermann
// geometry, speed-feel cue steps. Bands are measured-after with
// headroom; baseline (HEAD 4c17247) values in lane02 REPORT.
import { Vehicle, SPECS, ackermannDeg, type VehicleId } from './vehicles.ts';
import { speedFovGain, speedShakeAmp } from '../camera/chase.ts';

let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};
const IN = (o: any = {}) =>
  ({ throttle: 0, steer: 0, brake: false, handbrake: false, ...o });
const SURF: Record<string, [number, number, number]> = {
  pucca: [1, 0, .12], kachcha: [.82, .35, .45], grass: [.72, .7, .7],
  crop: [.60, 1, 1], mud: [.45, 1.25, .7],
};
function run(id: VehicleId, surf: string, secs: number, thr = 1) {
  const v = new Vehicle(id); const t: Record<number, number> = {};
  for (let i = 0; i < secs * 60; i++) {
    v.setSurface(...SURF[surf]); v.step(1 / 60, IN({ throttle: thr }));
    for (const k of [30, 40, 60])
      if (t[k] === undefined && v.speed * 3.6 >= k) t[k] = (i + 1) / 60;
  }
  return { t, top: v.speed * 3.6 };
}
function steadyR(id: VehicleId, kmh: number) {
  const v = new Vehicle(id); let r: any;
  for (let i = 0; i < 360; i++) {
    v.speed = kmh / 3.6; v.setSurface(...SURF.pucca);
    r = v.step(1 / 60, IN({ steer: 1 }));
  }
  return { R: (kmh / 3.6) / (r.yawDeg * Math.PI / 180), lat: r.latG };
}

// Steering: full-lock R@30 tightened, lat uses grip but <= cap.
// Sedan/bike tightened (radiusFull); fleet bands = baseline
// no-regression (fleet-wide cut broke cliff/split/margin gates).
for (const [id, rMax] of [['pickup', 14.8], ['sedan', 13], ['bike', 11.6],
    ['scooter', 11.2], ['truck', 15.3], ['auto', 13.5], ['lorry', 13.6],
    ['tractor', 17]] as [VehicleId, number][]) {
  const r = steadyR(id, 30);
  chk(`${id} full-lock R@30 <= ${rMax}m, lat<=0.85g`,
    r.R <= rMax && r.lat <= .85, `R=${r.R.toFixed(1)} lat=${r.lat.toFixed(2)}`);
}
for (const [id, rMax] of [['pickup', 28.5], ['sedan', 25], ['bike', 27]] as [VehicleId, number][]) {
  const r = steadyR(id, 50);
  chk(`${id} full-lock R@50 <= ${rMax}m`, r.R <= rMax, `R=${r.R.toFixed(1)}`);
}
// Highway honesty kept: full lock @80 still runs wide of R44.5.
chk('pickup R@80 > 44.5 (brake-for-curve kept)',
  steadyR('pickup', 80).R > 44.5, `R=${steadyR('pickup', 80).R.toFixed(1)}`);

// Ackermann: inner > outer, cot identity, leaner/zero identity.
for (const id of ['pickup', 'sedan', 'truck', 'auto'] as VehicleId[]) {
  const s = SPECS[id], a = ackermannDeg(s, 20);
  const cot = 1 / Math.tan(a.right * Math.PI / 180)
    - 1 / Math.tan(a.left * Math.PI / 180);
  chk(`${id} Ackermann inner>outer, cot=track/wb`,
    a.left > 20 && a.right < 20
      && Math.abs(cot - s.track / s.wheelbase) < 1e-9,
    `L=${a.left.toFixed(1)} R=${a.right.toFixed(1)}`);
}
chk('Ackermann leaner/zero/NaN identity',
  ackermannDeg(SPECS.bike, 15).left === 15
    && ackermannDeg(SPECS.pickup, 0).left === 0
    && ackermannDeg(SPECS.pickup, NaN).left === 0);

// Accel full W + part throttle.
for (const [id, t60] of [['pickup', 7.5], ['sedan', 7.6], ['bike', 7.1]] as [VehicleId, number][]) {
  const a = run(id, 'pucca', 15);
  chk(`${id} 0-60 <= ${t60}s`, (a.t[60] ?? 99) <= t60,
    `0-40=${a.t[40]?.toFixed(2)} 0-60=${a.t[60]?.toFixed(2)}`);
}
// auto 9.6: gearAccel reverted for loose need-lock gate (reconcile)
for (const [id, t40] of [['scooter', 6.2], ['auto', 9.6], ['lorry', 7.3]] as [VehicleId, number][]) {
  const a = run(id, 'pucca', 15);
  chk(`${id} 0-40 <= ${t40}s`, (a.t[40] ?? 99) <= t40,
    `0-40=${a.t[40]?.toFixed(2)}`);
}
for (const [id, t40] of [['sedan', 10.40], ['bike', 8.7]] as [VehicleId, number][]) { // sedan 9.0->10.40: Drive126 family-car midrange, measured 10.33
  const a = run(id, 'pucca', 20, .5);
  chk(`${id} thr.5 0-40 <= ${t40}s (part-throttle bite)`,
    (a.t[40] ?? 99) <= t40, `0-40=${a.t[40]?.toFixed(2)}`);
}

// Offroad: firm soil pulls, mud stays heavy, kachcha pace kept.
for (const [id, topMin] of [['pickup', 50], ['sedan', 42], ['bike', 45],
    ['scooter', 34], ['auto', 26], ['truck', 50], ['lorry', 44]] as [VehicleId, number][]) {
  const a = run(id, 'crop', 30);
  chk(`${id} crop top >= ${topMin}kmh`, a.top >= topMin,
    `top=${a.top.toFixed(0)} 0-30=${a.t[30]?.toFixed(1) ?? '>30'}`);
}
chk('sedan grass top >= 60', run('sedan', 'grass', 30).top >= 60,
  `top=${run('sedan', 'grass', 30).top.toFixed(0)}`);
chk('pickup mud top <= 38 (stuck honesty kept)',
  run('pickup', 'mud', 30).top <= 38,
  `top=${run('pickup', 'mud', 30).top.toFixed(0)}`);
chk('pickup kachcha top >= 74 (dirt pace kept)',
  run('pickup', 'kachcha', 30).top >= 74,
  `top=${run('pickup', 'kachcha', 30).top.toFixed(0)}`);

// Speed feel: 40->80 separation, village silence, caps.
chk('FOV gain 80-40 >= 5.4deg, 80 >= 13.5',
  speedFovGain(80) - speedFovGain(40) >= 5.4 && speedFovGain(80) >= 13.5,
  [40, 80, 160].map(k => speedFovGain(k).toFixed(1)).join('/'));
chk('shake lane09 law onset35, >=1.6cm@80, cap .05 (reconcile: lane09 shake wins)',
  speedShakeAmp(35) === 0 && speedShakeAmp(80) >= .016
    && speedShakeAmp(400) === .05,
  [40, 80, 120].map(k => (speedShakeAmp(k) * 100).toFixed(2)).join('/'));

console.log(fail ? `DRIVE72-PHYSICS FAIL ${fail}` : 'DRIVE72-PHYSICS PASS');
process.exit(fail ? 1 : 0);
