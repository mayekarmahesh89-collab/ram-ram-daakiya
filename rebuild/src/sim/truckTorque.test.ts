// Drive59 w02 TRUCK TORQUE THRILL. Ratin: truck acceleration slow,
// no thrill, suspension/torque/brake/turn physics missing, canal
// escape harsh with torque. Drive58 burnout + canal patches were
// verified present in this base (burnout.test.ts / gate0 canal
// cells); this pass pushes the truck itself.
//
// Numeric before -> after (flat tarmac, full W from rest, 60Hz):
//   0-40 km/h   10.40s -> 6.12s   (was SLOWER than the auto, 9.55s;
//                hierarchy pickup 4.07 < scooter 5.98 < truck < auto)
//   0-60 km/h   21.10s -> 11.83s  (pickup reference 7.25s)
//   peak accel   1.63  -> 2.68 m/s2
//   top speed      62  -> 62 km/h (village identity kept; 5th
//                overdrive to 84 for feather cruise)
//   S brake 60-0 27.1m -> 25.4m (avg .56g, still demand-bound)
//   Shift 60-0   22.9m -> 21.5m
//   launch squat 0.73deg @1.45 m/s2 -> 1.46deg @2.6 m/s2
//   brake dive   1.71deg @-3.4 -> 2.59deg @-4.6 (S peak -5.8)
//   corner roll  2.86deg @.5g -> 3.01deg @.5g, 4.34deg @.72g
//   shift dip    accel floor 0.05 over .29s -> 0.34 vs ~2.1
//                pre-shift over .33s (deeper relative cut, manual
//                lever pause between shoves)
// Run: node --experimental-strip-types src/sim/truckTorque.test.ts
declare const process: any;
import { Vehicle, SPECS } from './vehicles.ts';
import { Suspension } from './suspension.ts';

let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};
const W = { throttle: 1, steer: 0, brake: false, handbrake: false };

// Launch + gears: strong shove, four manual shifts before 60,
// each a real torque pause (dip well under pre-shift accel,
// never negative on tarmac), hierarchy kept vs pickup/auto.
{
  const v = new Vehicle('truck');
  let t40 = 0, t60 = 0, peak = 0, dipMin = 9, preShift = 0;
  let lastAccel = 0; const shiftAt: number[] = [];
  for (let i = 0; i < 60 * 30; i++) {
    const r = v.step(1 / 60, W); const kmh = v.speed * 3.6;
    if (!t40 && kmh >= 40) t40 = i / 60;
    if (!t60 && kmh >= 60) { t60 = i / 60; break; }
    peak = Math.max(peak, r.accel);
    if (r.shifting) { dipMin = Math.min(dipMin, r.accel);
      if (!shiftAt.length || i / 60 - shiftAt[shiftAt.length - 1] > .5) {
        shiftAt.push(i / 60); preShift = Math.max(preShift, lastAccel); } }
    lastAccel = r.accel;
  }
  chk('truck 0-40 thrill band 5.0-6.8s (was 10.40, auto 9.55; Drive68 5.42)',
    t40 >= 5.0 && t40 <= 6.8, t40.toFixed(2) + 's');
  chk('truck 0-60 9.0-12.5s (was 21.10, pickup 7.25; Drive68 9.60)',
    t60 >= 9.0 && t60 <= 12.5, t60.toFixed(2) + 's');
  chk('truck peak launch accel 2.45-3.2 m/s2 (was 1.63; Drive79 laneM bite, Ratin torque missing, still < sedan/pickup)',
    peak >= 2.45 && peak <= 3.2, peak.toFixed(2));
  chk('truck 4 manual shifts before 60, spaced as gears',
    shiftAt.length === 4 && shiftAt[1] - shiftAt[0] > 1
      && shiftAt[2] - shiftAt[1] > 1.5 && shiftAt[3] - shiftAt[2] > 2,
    'shifts@' + shiftAt.map(t => t.toFixed(2)).join(','));
  chk('shift pause: dip <35% of pre-shift accel, never negative',
    dipMin >= 0 && dipMin < preShift * .35,
    `dip=${dipMin.toFixed(2)} pre=${preShift.toFixed(2)}`);
}
// Top speed + loaded pull: cap reached in 5th, 400kg costs time
// but does not bog (canal/grade torque headroom).
{
  for (const [kg, hi] of [[0, 6.8], [400, 7.8], [800, 9.0]] as const) {
    const v = new Vehicle('truck'); v.setLoadKg(kg); let t40 = 0;
    for (let i = 0; i < 1800; i++) { v.step(1 / 60, W);
      if (!t40 && v.speed * 3.6 >= 40) t40 = i / 60; }
    chk(`truck load ${kg}kg 0-40 <=${hi}s, top >=60`,
      t40 > 0 && t40 <= hi && v.speed * 3.6 >= 60 && v.gear >= 4,
      `0-40=${t40.toFixed(2)}s top=${(v.speed * 3.6).toFixed(1)} gear=${v.gear}`);
  }
}
// Braking sane: S longer than Shift, both longer than pickup
// (18.1m), neither a modern-car stop nor a lorry glide.
{
  const brake = (inp: any) => { const v = new Vehicle('truck');
    v.speed = 60 / 3.6; let t = 0;
    while (v.speed > .05 && t < 15) { v.step(1 / 60, inp); t += 1 / 60; }
    return { d: Math.hypot(v.x, v.z), t }; };
  const s = brake({ throttle: -1, steer: 0, brake: false, handbrake: false });
  const sh = brake({ throttle: 0, steer: 0, brake: true, handbrake: false });
  chk('truck S brake 60-0 23-28m (was 27.1)', s.d >= 23 && s.d <= 28,
    `${s.d.toFixed(1)}m ${s.t.toFixed(2)}s avgG=${(277.8 / (2 * s.d * 9.81)).toFixed(2)}`);
  chk('truck Shift brake 60-0 19-24m, beats S (was 22.9)',
    sh.d >= 19 && sh.d <= 24 && sh.d < s.d - 2,
    `${sh.d.toFixed(1)}m ${sh.t.toFixed(2)}s`);
}
// Body motion on flat road: squat/dive/roll visible in degrees,
// travel splits inside the 160mm spec, loads follow transfer.
{
  const sp = SPECS.truck;
  const pose = (accel: number, latG: number) => {
    const susp = new Suspension(sp.suspHz, sp.suspTravel, sp.wheelbase,
      sp.track, sp.axleF, sp.axleR, sp.wheelHz);
    let p: any; for (let i = 0; i < 180; i++)
      p = susp.step(1 / 60, 0, i * .2, 0, () => 0, accel, latG);
    return p;
  };
  const squat = pose(2.6, 0), dive = pose(-4.6, 0), roll = pose(0, .5);
  const deg = (r: number) => (r * 180 / Math.PI).toFixed(2) + 'deg';
  chk('launch squat >=1.3deg nose-up, rear travel loaded (was 0.73)',
    squat.pitch < -1.3 * Math.PI / 180
      && squat.wheels[2].travel > .025 && squat.wheels[0].travel < -.03
      && squat.loads[2] > 1.1 && squat.loads[0] < .9,
    `pitch=${deg(squat.pitch)} travelF=${(squat.wheels[0].travel * 1000).toFixed(0)}mm travelR=${(squat.wheels[2].travel * 1000).toFixed(0)}mm`);
  chk('brake dive >=2.4deg nose-down, front travel loaded (was 1.71)',
    dive.pitch > 2.4 * Math.PI / 180
      && dive.wheels[0].travel > .06 && dive.wheels[0].travel < sp.suspTravel
      && dive.loads[0] > 1.25 && dive.loads[2] < .8,
    `pitch=${deg(dive.pitch)} travelF=${(dive.wheels[0].travel * 1000).toFixed(0)}mm travelR=${(dive.wheels[2].travel * 1000).toFixed(0)}mm`);
  chk('corner roll >=3.0deg @.5g, outside loaded (was 2.86)',
    roll.roll > 3.0 * Math.PI / 180
      && roll.wheels[1].travel > .04 && roll.wheels[0].travel < -.04
      && roll.loads[1] > 1.12 && roll.loads[0] < .88,
    `roll=${deg(roll.roll)} travelL=${(roll.wheels[0].travel * 1000).toFixed(0)}mm travelR=${(roll.wheels[1].travel * 1000).toFixed(0)}mm`);
}
// Turn answers: full steer at 40 builds real latG/yaw without
// spinning or bleeding to a crawl (ponderous, not dead).
{
  const v = new Vehicle('truck'); v.speed = 40 / 3.6; let r: any;
  for (let i = 0; i < 240; i++)
    r = v.step(1 / 60, { throttle: .6, steer: 1, brake: false, handbrake: false });
  chk('truck turn @40: latG>=.45, yaw>=20deg/s, speed held',
    r.latG >= .45 && v.yawRate * 57.3 >= 20 && v.speed * 3.6 >= 36,
    `latG=${r.latG.toFixed(2)} yaw=${(v.yawRate * 57.3).toFixed(1)}deg/s kmh=${(v.speed * 3.6).toFixed(1)}`);
}

// Drive63 lane12 low-range bank torque: full W from rest on a
// steep grade (canal bank face) now torques out at crawl;
// before, >=30% grade rolled back -1.7kmh (part-throttle
// -3.7kmh) with no torque answer. Grade-gated, so the flat
// numbers above are untouched. Deep mud still sticks: low
// surface grip (patch cap) or low extDriveScale (open-diff
// mud cap, multiplies after the reserve) cannot climb.
{
  const climb = (grade: number, thr: number,
      grip = 1, ext = 1, id: 'truck' | 'lorry' = 'truck') => {
    const v = new Vehicle(id);
    for (let i = 0; i < 600; i++) { v.grade = grade;
      v.surface = { grip, roll: grip < .6 ? 1.25 : 0, bump: .6 };
      v.extDriveScale = ext;
      v.step(1 / 60, { throttle: thr, steer: 0, brake: false,
        handbrake: false }); }
    return v;
  };
  for (const grade of [.35, .5]) {
    const v = climb(grade, 1);
    chk(`truck torques out grade=${grade} from rest (lane12)`,
      v.speed * 3.6 > 4 && Math.hypot(v.x, v.z) > 8,
      `kmh=${(v.speed * 3.6).toFixed(1)} dist=${Math.hypot(v.x, v.z).toFixed(1)}m/10s`);
  }
  const feather = climb(.4, .6);
  // Drive68 lane05: pedal exp .86 gives thr.6 real diesel
  // bite, so feather now crawls UP the bank instead of
  // merely holding it — torque answer, not rollback.
  chk('truck feather throttle torques up bank, no rollback (lane12+Drive68)',
    feather.speed * 3.6 > 0 && feather.speed * 3.6 < 7,
    `kmh=${(feather.speed * 3.6).toFixed(1)} (was -3.7, then hold ~0)`);
  const lorry = climb(.4, 1, 1, 1, 'lorry');
  chk('lorry torques out grade=.4 from rest (lane12)',
    lorry.speed * 3.6 > 3 && Math.hypot(lorry.x, lorry.z) > 6,
    `kmh=${(lorry.speed * 3.6).toFixed(1)} dist=${Math.hypot(lorry.x, lorry.z).toFixed(1)}m/10s`);
  const mudGrip = climb(.45, 1, .45);
  const mudCap = climb(.45, 1, 1, .3);
  chk('deep mud still sticks: grip cap + open-diff cap (lane12)',
    mudGrip.speed < 0 && mudCap.speed < 0,
    `grip.45 kmh=${(mudGrip.speed * 3.6).toFixed(1)} ext.3 kmh=${(mudCap.speed * 3.6).toFixed(1)}`);
}

// Drive64 lane04 TOP-GEAR PULL. Drive63 measured: 0-60 11.82s,
// 40-60 5.70s, 4->5 shift dip at 59kmh, 5th used 59-62 only.
// Torque-only fix: 3rd/4th/5th gearAccel up, tops unchanged
// (stretched tops broke Drive17/19/21/22 trace cells).
{
  const v = new Vehicle('truck');
  let t40 = 0, t60 = 0, a55 = 0;
  for (let i = 0; i < 60 * 20; i++) {
    const r = v.step(1 / 60, W); const kmh = v.speed * 3.6;
    if (!t40 && kmh >= 40) t40 = i / 60;
    if (!a55 && kmh >= 55 && !r.shifting) a55 = r.accel;
    if (!t60 && kmh >= 60) { t60 = i / 60; break; }
  }
  chk('Drive64 truck 0-60 <=10.7s (was 11.82), 40-60 <=4.6s (was 5.70)',
    t60 > 0 && t60 <= 10.7 && t60 - t40 <= 4.6,
    `0-60=${t60.toFixed(2)}s 40-60=${(t60 - t40).toFixed(2)}s`);
  chk('Drive64 truck accel@55 >=1.25 m/s2 (was ~0.9)',
    a55 >= 1.25 && v.gear === 5, `a55=${a55.toFixed(2)} gear=${v.gear}`);
  // Feather/part-throttle still finds the 5th overdrive and
  // settles at the cap; full-W top unchanged (HOLD-W identity).
  const p = new Vehicle('truck');
  for (let i = 0; i < 60 * 40; i++)
    p.step(1 / 60, { throttle: .5, steer: 0, brake: false, handbrake: false });
  chk('Drive64 truck part-throttle reaches 5th overdrive, cap 62',
    p.gear === 5 && p.speed * 3.6 >= 60,
    `kmh=${(p.speed * 3.6).toFixed(1)} gear=${p.gear}`);
}

// Drive66 lane05: monotonic box + thrill. Drive64 left
// gearAccel 3rd 1.68 < 4th 1.70 (upshift into more nominal
// pull) and 0-60 10.45s. Now [2.40,2.08,1.84,1.70,1.14],
// shiftS .36->.32: 0-20 2.65->2.52, 0-40 6.05->5.67,
// 0-60 10.45->9.92, peak 2.68->2.80, tops/maxKmh kept.
{
  const ga = SPECS.truck.gearAccel;
  chk('Drive66 truck gearAccel monotonic decreasing (was 1.68<1.70)',
    ga.every((a, i) => i === 0 || a < ga[i - 1])
      && SPECS.truck.shiftS <= .32,
    `gearAccel=${ga.join('/')} shiftS=${SPECS.truck.shiftS}`);
  const v = new Vehicle('truck');
  let t20 = 0, t60 = 0, peak = 0, pg = 1, minDrop = 1e9;
  let cur: { at: number; min: number } | null = null;
  for (let i = 0; i < 60 * 15; i++) {
    const r = v.step(1 / 60, W); const kmh = v.speed * 3.6;
    peak = Math.max(peak, r.accel);
    if (!t20 && kmh >= 20) t20 = i / 60;
    if (!t60 && kmh >= 60) t60 = i / 60;
    if (v.gear !== pg) { cur = { at: v.rpm, min: 1e9 }; pg = v.gear; }
    if (cur) { cur.min = Math.min(cur.min, v.rpm);
      if (!r.shifting && v.rpm > cur.min + 60) {
        minDrop = Math.min(minDrop, cur.at - cur.min); cur = null; } }
  }
  chk('Drive66/79/126 truck 0-20 <=2.6s, 0-60 <=10.1s, peak 2.55..2.85 (126 laden peak identity, pace kept)',
    t20 > 0 && t20 <= 2.6 && t60 > 0 && t60 <= 10.1 && peak >= 2.55 && peak <= 2.85,
    `0-20=${t20.toFixed(2)}s 0-60=${t60.toFixed(2)}s peak=${peak.toFixed(2)}`);
  chk('Drive66 truck every upshift rpm drop >=450 (gear step audible)',
    minDrop >= 450, `minDrop=${Math.round(minDrop)}rpm`);
}

console.log(fail ? `truckTorque: ${fail} FAIL` : 'truckTorque: ALL PASS');
if (fail) process.exit(1);
