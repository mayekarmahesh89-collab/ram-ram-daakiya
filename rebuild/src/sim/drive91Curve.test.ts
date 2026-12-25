// Drive91 lane-curve (Ratin: drift keeps circling, weight/
// speed/pressure govern, W+A+Space GTA drift, beta@80 16.6
// cue-level, sedan/bike turning radius, 80 must feel 80).
// Base e364a1d audit: into-steer beta peak pressure-blind
// (pickup@50 12.6/12.7/12.8 steer .3/.6/1; 12.9/12.8/12.8
// thr .3/.6/1); held W+A+Space@50 rotated 298deg still
// 9.5kmh@8s, @80 still 35kmh beta-10.8@8s (decay 2.8-6s).
// Fix: pressure-graded into-steer beta wall (full pressure
// deepens @speed, part pressure shallower) + donut decay
// 2.8-4.6s, feed cut .9, scrub 2.6. Counter-hold, grip
// cornering, low-entry donut, turning A/B/C untouched.
// Gate0 UNPASSED; headless != feel, Ratin Chrome decides.
// Run: node --experimental-strip-types src/sim/drive91Curve.test.ts
declare const process: any;
import { Vehicle, type VehicleId } from './vehicles.ts';
let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};
const IN = (o: any = {}) =>
  ({ throttle: 0, steer: 0, brake: false, handbrake: false, ...o });
const beta = (v: any) =>
  Math.atan2(v.vy, Math.max(Math.abs(v.speed), .01)) * 180 / Math.PI;
function held(id: VehicleId, k0: number, thr: number, steer: number,
    secs = 8, load = 0) {
  const v = new Vehicle(id); if (load) v.setLoadKg(load);
  v.speed = k0 / 3.6; const h0 = v.heading; let bPk = 0;
  for (let i = 0; i < secs * 60; i++) {
    v.step(1 / 60, IN({ throttle: thr, steer, handbrake: true }));
    bPk = Math.max(bPk, Math.abs(beta(v)));
  }
  return { bPk, rot: Math.abs(v.heading - h0) * 180 / Math.PI,
    endK: v.speed * 3.6, bEnd: beta(v) };
}
// Pressure governs angle (was flat ~12.8 at every pressure).
{
  const s3 = held('pickup', 50, 1, .3), s6 = held('pickup', 50, 1, .6),
    s1 = held('pickup', 50, 1, 1);
  chk('steer pressure grades betaPk@50 (.3<.6<1, spread>=2)',
    s3.bPk < s6.bPk && s6.bPk < s1.bPk && s1.bPk - s3.bPk >= 2,
    `${s3.bPk.toFixed(1)}/${s6.bPk.toFixed(1)}/${s1.bPk.toFixed(1)}`);
  const t3 = held('pickup', 50, .3, 1), t6 = held('pickup', 50, .6, 1);
  chk('throttle pressure grades betaPk@50 (.3<.6<1)',
    t3.bPk < t6.bPk && t6.bPk < s1.bPk,
    `${t3.bPk.toFixed(1)}/${t6.bPk.toFixed(1)}/${s1.bPk.toFixed(1)}`);
}
// Beta@80 deeper than cue-level 16.6, weight grades it.
{
  const pu = held('pickup', 80, 1, 1), se = held('sedan', 80, 1, 1),
    tr = held('truck', 80, 1, 1);
  chk('betaPk@80 pickup>=17.5 sedan>=19 truck shallower (weight)',
    pu.bPk >= 17.5 && se.bPk >= 19 && tr.bPk < pu.bPk - 2,
    `pu${pu.bPk.toFixed(1)} se${se.bPk.toFixed(1)} tr${tr.bPk.toFixed(1)}`);
  chk('held W+A+Space@80 dies (end<=15kmh, was 35 pickup)',
    pu.endK <= 15 && se.endK <= 15,
    `pu end${pu.endK.toFixed(0)} rot${pu.rot.toFixed(0)} se end${se.endK.toFixed(0)} rot${se.rot.toFixed(0)}`);
}
// Held into-steer@50 dies sooner, less circling; load governs.
{
  const pu = held('pickup', 50, 1, 1), ld = held('pickup', 50, 1, 1, 8, 400);
  chk('held@50 pickup dead by 8s rot<=270 (was 298/9.5kmh)',
    pu.endK <= 3 && pu.rot <= 270,
    `end${pu.endK.toFixed(1)} rot${pu.rot.toFixed(0)}`);
  chk('load 400kg rotates less (weight governs, was 269 vs 298)',
    ld.rot < pu.rot - 20, `load rot${ld.rot.toFixed(0)} empty${pu.rot.toFixed(0)}`);
}
// Counter-hold still the sustainable drift; low donut intact.
{
  const v = new Vehicle('pickup'); v.speed = 50 / 3.6;
  for (let i = 0; i < 60; i++)
    v.step(1 / 60, IN({ throttle: 1, steer: 1, handbrake: true }));
  for (let i = 0; i < 420; i++)
    v.step(1 / 60, IN({ throttle: 1, steer: -1, handbrake: true }));
  chk('counter-hold@50 sustainable (end>35, |beta|>9)',
    v.speed * 3.6 > 35 && Math.abs(beta(v)) > 9,
    `end${(v.speed * 3.6).toFixed(0)} beta${beta(v).toFixed(1)}`);
  const d = held('pickup', 30, 1, 1);
  chk('low-entry (30) donut circles then dies by 8s (Drive97)',
    d.endK < 8 && d.rot >= 180 && d.rot <= 540,
    `end${d.endK.toFixed(0)} rot${d.rot.toFixed(0)}`);
}
// Sedan/bike radius honesty (turning A/B/C NOT applied):
// lat readout = v^2/R, inside grip, no fake tightening.
for (const [id, k, rLo, rHi] of [['sedan', 40, 17, 20],
    ['sedan', 80, 50, 62], ['bike', 40, 15, 18],
    ['bike', 50, 23, 30]] as const) {
  const v = new Vehicle(id); let r: any;
  for (let i = 0; i < 360; i++) { v.speed = k / 3.6; r = v.step(1 / 60, IN({ steer: 1 })); }
  const R = (k / 3.6) / Math.abs(r.yawDeg * Math.PI / 180);
  chk(`${id}@${k} R in [${rLo},${rHi}], lat honest v2/R`,
    R >= rLo && R <= rHi
      && Math.abs(r.latG - (k / 3.6) ** 2 / R / 9.81) <= .01,
    `R${R.toFixed(1)} lat${r.latG.toFixed(3)}`);
}
console.log(fail ? `drive91Curve: ${fail} FAIL` : 'drive91Curve: ALL PASS');
process.exit(fail ? 1 : 0);
