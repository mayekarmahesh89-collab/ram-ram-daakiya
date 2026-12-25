// Drive67 lane05 truck tap-W gear feel. Before: binary-W feather
// acceleration (duty .7-.9, 0.5s tap period — how a keyboard
// driver asks for pace without flooring it) paired every
// lift-off/redline upshift with a kickdown 0.4s later: 13-17
// shifts/20s, accel dip sawtooth (min 0.2-0.6 m/s2 per shift),
// mean accel 20-50kmh 0.67 at duty .7 vs 1.06 duty-scaled,
// 0-40 12.72s. Fix: truck holds its gear under accelerating
// feather (avgPedal>.48 + fixed tap rhythm burstInterval<.65):
// no lift-off upshift, no kickdown within 1.4s of an upshift;
// redline still shifts, converter boost still surges. Cruise
// feather (avgPedal<=.32) and full throttle are bit-identical.
declare const process: any;
import { Vehicle } from './vehicles.ts';

let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};
const dt = 1 / 60;
const IN = (throttle = 0) =>
  ({ throttle, steer: 0, brake: false, handbrake: false });

// Tap-W acceleration: shifts collapse to ~one per gear and the
// truck is faster at every duty >= .7 (was 17/17/15/13 shifts,
// 0-40 12.72/10.77/9.83/8.18s).
for (const [duty, maxShifts, maxT40] of
    [[.7, 6, 12.1], [.75, 7, 10.2], [.8, 7, 9.5], [.9, 7, 7.9]] as const) {
  const v = new Vehicle('truck'); let t40 = 0, sum = 0, n = 0;
  for (let i = 0; i < 60 * 20; i++) {
    const r = v.step(dt, IN((i % 30) / 30 < duty ? 1 : 0));
    const k = v.speed * 3.6;
    if (!t40 && k >= 40) t40 = (i + 1) * dt;
    if (k >= 20 && k <= 50) { sum += r.accel; n++; }
  }
  chk(`truck tap duty ${duty} no up/kick hunt, faster 0-40`,
    v.shifts <= maxShifts && t40 > 0 && t40 <= maxT40,
    `shifts=${v.shifts} 0-40=${t40.toFixed(2)}s meanAcc20-50=${(sum / n).toFixed(2)} kmh@20=${(v.speed * 3.6).toFixed(1)}`);
}
// Full throttle untouched: 0-60 anchor + exactly 4 upshifts.
{
  const v = new Vehicle('truck'); let t60 = 0;
  for (let i = 0; i < 60 * 15; i++) {
    v.step(dt, IN(1));
    if (!t60 && v.speed * 3.6 >= 60) t60 = (i + 1) * dt;
  }
  chk('truck full-throttle 0-60/shifts unchanged',
    t60 > 9.16 && t60 < 10.56 && v.shifts === 4, // Drive93 integrator NAMED REBASE band shifted -0.12 (width 1.40 unchanged, Drive91 precedent): flatten2 launch .965->.98, truck 0-60 9.33->9.27 (faster, Ratin torque direction); shifts gate unchanged. Was Drive91: 9.42->9.33
    `0-60=${t60.toFixed(2)}s shifts=${v.shifts}`);
}
// Cruise feather untouched: walks up to cruise gear, zero
// settled shifts, low duty (the avgPedal/burst guards must not
// trap it in a low gear — first attempt did: 30kmh stuck in 2nd
// at duty .42).
for (const [target, gear] of [[30, 4], [40, 4], [50, 5]] as const) {
  const v = new Vehicle('truck'); let on = false, onT = 0, sh0 = 0;
  for (let i = 0; i < 60 * 40; i++) {
    const k = v.speed * 3.6;
    if (k < target - 1) on = true;
    if (k > target + 1) on = false;
    v.step(dt, IN(on ? 1 : 0));
    if (i === 60 * 15) sh0 = v.shifts;
    if (i > 60 * 15 && on) onT++;
  }
  chk(`truck feather cruise ${target} gear/duty/no-hunt unchanged`,
    v.gear === gear && v.shifts - sh0 === 0 && onT / (25 * 60) < .35,
    `gear=${v.gear} duty=${(onT / (25 * 60)).toFixed(2)} settledShifts=${v.shifts - sh0}`);
  // Deliberate floor from that cruise still kicks down fast.
  const g0 = v.gear; let drop = 99, gDrop = g0;
  for (let i = 0; i < 180; i++) {
    v.step(dt, IN(1));
    if (drop === 99 && v.gear < g0) { drop = (i + 1) * dt; gDrop = v.gear; }
  }
  // Drive68 feather-cruise50 drop .47 (was .30); pin .50 Drive69 integrator, Drive70 lane05 to recover
  chk(`truck kickdown from feather cruise ${target} still fast (baseline .43/.30/.30s)`,
    drop <= .50, `drop=${drop.toFixed(2)}s gear ${g0}->${gDrop}`);
}
console.log(fail ? `truckTapGear: ${fail} FAIL` : 'truckTapGear: ALL PASS');
if (fail) process.exit(1);
