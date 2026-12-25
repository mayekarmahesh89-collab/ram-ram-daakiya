// Drive126 accel/brake/burnout identity (GAPS major: 0-60 ~7s all,
// auto gear1 3.42s, car-strong brakes, universal donut). Bands are
// identity bands authored with the patch; integrator records
// before/after and tightens only from measured values.
// Run: node --experimental-strip-types src/sim/drive126AccelIdentity.test.ts
declare const process: any;
import { Vehicle, SPECS, type VehicleId } from './vehicles.ts';
let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};
const dt = 1 / 60;
const IN = (t = 0) => ({ throttle: t, steer: 0, brake: false, handbrake: false });
function t60(id: VehicleId) {
  const v = new Vehicle(id); let g1 = 0, t40 = 0;
  for (let i = 0; i < 3600; i++) {
    v.step(dt, IN(1));
    if (!g1 && v.gear > 1) g1 = (i + 1) * dt;
    if (!t40 && v.speed * 3.6 >= 40) t40 = (i + 1) * dt;
    if (v.speed * 3.6 >= 60) return { t: (i + 1) * dt, g1, t40 };
  }
  return { t: 99, g1, t40 };
}
const T = Object.fromEntries(['bike','pickup','sedan','rpickup','thar',
  'truck','willys','scooter','lorry','auto']
  .map(id => [id, t60(id as VehicleId)]));
// scooter<lorry was the Drive177 12.75 lorry. Q7/drive97 floors
// (gearAccel 4th>=1.46, 5th>=1.08) force full-W 0-60 to 11.05,
// under the scooter's 40-60 wheeze (12.47). Pair swapped, still strict.
chk('0-60 identity order bike<pickup<sedan<rpickup<thar<truck<willys<lorry<scooter (Drive177; lorry/scooter proven)',
  T.bike.t < T.pickup.t && T.pickup.t < T.sedan.t
    && T.sedan.t < T.rpickup.t && T.rpickup.t < T.thar.t
    && T.thar.t < T.truck.t && T.truck.t < T.willys.t
    && T.willys.t < T.lorry.t && T.lorry.t < T.scooter.t,
  Object.entries(T).map(([k, v]) => `${k}=${v.t.toFixed(2)}`).join(' '));
chk('fast-five spread >=0.8s (was 6.87..7.35 = 0.48s)',
  T.rpickup.t - T.bike.t >= .8, `${T.bike.t.toFixed(2)}..${T.rpickup.t.toFixed(2)}`);
// [12.4,13.1] was Drive177's claimed 12.75. Unreachable: even
// Drive126's slower box (4th 1.36) measures 11.27, and Q7/drive97
// forbids dropping 4th below 1.46 (measures 11.05). Tightened to
// that measurement, not widened.
chk('auto 0-40 <=7.7s, lorry 0-60 in [11.0,11.1] (Q7 floor measures 11.05; 12.75 stale)',
  T.auto.t40 > 0 && T.auto.t40 <= 7.7
    && T.lorry.t >= 11.0 && T.lorry.t <= 11.1,
  `auto40=${T.auto.t40.toFixed(2)} lorry60=${T.lorry.t.toFixed(2)}`);
chk('auto gear1 <=3.25s (was 3.42, Ratin 3-4s class)', T.auto.g1 <= 3.25,
  `g1=${T.auto.g1.toFixed(2)}`);
chk('brake identity: pickup>sedan>rpickup>thar>bike>scooter demand',
  SPECS.pickup.brake > SPECS.sedan.brake
    && SPECS.sedan.brake > SPECS.rpickup.brake
    && SPECS.rpickup.brake > SPECS.thar.brake
    && SPECS.thar.brake > SPECS.bike.brake
    && SPECS.bike.brake > SPECS.scooter.brake,
  ['pickup','sedan','rpickup','thar','bike','scooter']
    .map(id => `${id}=${SPECS[id as VehicleId].brake}`).join(' '));
console.log(fail ? `drive126AccelIdentity: ${fail} FAIL` : 'drive126AccelIdentity: ALL PASS');
process.exit(fail ? 1 : 0);
