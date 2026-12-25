// Drive70 lane05: tap-W duty bridge. Fixed-rhythm W tapping is
// keyboard part-throttle, but pedal dumped every off-phase and
// engine braking ate the burst: duty-1/3 (0.5s period) truck
// equilibrated at 10kmh gear1 forever, pickup 29.7s / sedan
// 34.2s to 30kmh, while analog thr.33 cruises 62/75/66kmh.
// After: off-phase pedal bridged at duty*.45 (regular rhythm
// only, expires after one period) — tap ~ analog parity.
// Headless only; feel/Gate0 judged in Ratin's Chrome.
// Run: node --experimental-strip-types src/sim/drive70TapPedal.test.ts
declare const process: any;
import { Vehicle, type VehicleId } from './vehicles.ts';
let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};
const dt = 1 / 60;
const IN = (t = 0, s = 0, e: any = {}) =>
  ({ throttle: t, steer: s, brake: false, handbrake: false, ...e });

function tapRun(id: VehicleId, duty: number, period = 30) {
  const v = new Vehicle(id); const on = Math.round(period * duty);
  let t30 = -1;
  for (let i = 0; i < 3600; i++) {
    v.step(dt, IN(i % period < on ? 1 : 0));
    if (t30 < 0 && v.speed * 3.6 >= 30) t30 = (i + 1) * dt;
  }
  return { t30, kmh60: v.speed * 3.6 };
}
function analogRun(id: VehicleId, thr: number) {
  const v = new Vehicle(id); let t30 = -1;
  for (let i = 0; i < 3600; i++) {
    v.step(dt, IN(thr));
    if (t30 < 0 && v.speed * 3.6 >= 30) t30 = (i + 1) * dt;
  }
  return { t30, kmh60: v.speed * 3.6 };
}

for (const id of ['truck', 'pickup', 'sedan'] as VehicleId[]) {
  for (const duty of [.25, .33, .5]) {
    const tap = tapRun(id, duty), ana = analogRun(id, duty);
    chk(`${id} tap duty${duty} reaches 30 (was ${id === 'truck' && duty < .5 ? 'never/10kmh' : '29-34s'})`,
      tap.t30 > 0 && tap.t30 <= ana.t30 * 1.25 + .5,
      `tap=${tap.t30.toFixed(1)}s analog=${ana.t30.toFixed(1)}s`);
    chk(`${id} tap duty${duty} cruise ~ analog`,
      Math.abs(tap.kmh60 - ana.kmh60) <= 12,
      `tap=${tap.kmh60.toFixed(0)} analog=${ana.kmh60.toFixed(0)}kmh@60s`);
  }
  // Bridge expires: lift-off after tap cruise coasts down.
  const v = new Vehicle(id);
  for (let i = 0; i < 1800; i++) v.step(dt, IN(i % 30 < 10 ? 1 : 0));
  const k0 = v.speed * 3.6;
  for (let i = 0; i < 300; i++) v.step(dt, IN(0));
  chk(`${id} bridge expires on lift-off`, k0 - v.speed * 3.6 >= 4,
    `${k0.toFixed(0)} -> ${(v.speed * 3.6).toFixed(0)}kmh in 5s`);
  // Full-W anchor unchanged by bridge.
  const f = new Vehicle(id); let t60 = -1;
  for (let i = 0; i < 1800; i++) {
    f.step(dt, IN(1));
    if (t60 < 0 && f.speed * 3.6 >= 60) t60 = (i + 1) * dt;
  }
  const anchor = { truck: 9.48, pickup: 6.87, sedan: 7.30 } /* Drive126 laden/midrange: truck 9.27->9.48 sedan 7.07->7.30 measured; tol <.05 unchanged */ /* Drive93 integrator NAMED REBASE pickup 6.93->6.87 sedan 7.12->7.07 (flatten2 .945+.112, measured, tol <.05 unchanged) */ /* Drive93 integrator NAMED REBASE truck anchor 9.33->9.27 (flatten2 launch, measured 9.27, tol <.05 unchanged; Drive91 precedent). Drive91 measured rebase: flattened torqueCurve + mid-gear torque, 0-60 pickup 7.08->6.93 sedan 7.20->7.12; integrator truck 9.42->9.33 (lane-driving probe table, diesel flatten+bite), tol <.05 unchanged */[id as string]; // Drive90 integrator measured rebase: truck 9.47->9.42 (base measured 9.43, lane-driving torque S-build 9.42; tol <.05 unchanged, Drive79 precedent)
  chk(`${id} full-W 0-60 anchor`, Math.abs(t60 - (anchor ?? 0)) < .05,
    `${t60.toFixed(2)}s vs ${anchor}`);
}
console.log(fail ? `${fail} FAIL` : 'ALL PASS');
process.exit(fail ? 1 : 0);
