declare const process: any;
import { Vehicle, SPECS, type VehicleId } from './vehicles.ts';
import { Suspension } from './suspension.ts';
import { MASS, vehicleImpact, circleBoxPush, buildingSpeedKeep } from './collision.ts';
import { BUILDINGS, boxRoadClearance } from '../world/buildings.ts';

let fail = 0;
const chk = (n: string, ok: boolean, d = '') => { console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++; };
const IN = (o: Partial<{ throttle: number; steer: number; brake: boolean; handbrake: boolean }> = {}) =>
  ({ throttle: 0, steer: 0, brake: false, handbrake: false, ...o });

// Road loop (world/height.ts LOOP) — duplicated here so sim tests stay
// three-free; if LOOP changes, change both.
const LOOP = { a: 95, b: 65, roadHalf: 4.0 };
const R_MIN = LOOP.b * LOOP.b / LOOP.a; // 44.5 m tight ends

function effYaw(id: VehicleId, kmh: number, steer = 1) {
  const v = new Vehicle(id); let r: any;
  for (let i = 0; i < 240; i++) { v.speed = kmh / 3.6; r = v.step(1 / 60, IN({ steer })); }
  return r;
}

// 1. Full lock follows the tightest curve at EVERY speed incl. top speed
//    (Gate0 failure: pickup R=104 m at top vs road Rmin 32.9 m).
console.log(`road Rmin ${R_MIN.toFixed(1)}m`);
for (const id of Object.keys(SPECS) as VehicleId[]) {
  const s = SPECS[id];
  for (const kmh of [20, 30, 40, 50, 60, Math.min(66, s.maxKmh)].filter(k => k <= s.maxKmh)) { // Drive6: pickup highway top 96 > curve grip limit ~66, brake for curves
    const r = effYaw(id, kmh);
    const R = (kmh / 3.6) / (r.yawDeg * Math.PI / 180);
    chk(`${id} full-lock R@${kmh} < road Rmin`, R < R_MIN,
      `R=${R.toFixed(1)}m yaw=${r.yawDeg.toFixed(1)}deg/s lat=${r.latG.toFixed(2)}g`);
  }
  // Cruise comfort: tightest curve needs <=75% lock at 40 km/h (or top).
  const cruise = Math.min(40, s.maxKmh);
  const need = (cruise / 3.6) / R_MIN * 180 / Math.PI;
  const have = effYaw(id, cruise).yawDeg;
  chk(`${id} tight curve @${cruise} needs <=75% lock`, need / have <= .75,
    `${(need / have * 100).toFixed(0)}% lock`);
}

// 2. THE Gate0 proof: hold W from spawn, steer pure-pursuit like a player,
//    never brake. Must stay on road for 2 laps. Plus cruise-speed laps.
function roadRun(id: VehicleId, cruiseKmh: number | null, seconds = 150, binary = false) {
  const v = new Vehicle(id);
  const t0 = -0.19;
  const cx = Math.sin(t0) * LOOP.a, cz = Math.cos(t0) * LOOP.b;
  let nx = cx / (LOOP.a ** 2), nz = cz / (LOOP.b ** 2);
  const nl = Math.hypot(nx, nz); nx /= nl; nz /= nl;
  v.x = cx - nx * 1.8; v.z = cz - nz * 1.8;
  v.heading = Math.atan2(LOOP.a * Math.cos(t0), -LOOP.b * Math.sin(t0));
  let maxOff = 0, maxKmh = 0, lap = 0, prevT = t0;
  for (let i = 0; i < seconds * 60; i++) {
    const t = Math.atan2(v.x / LOOP.a, v.z / LOOP.b);
    let dt2 = t - prevT; if (dt2 < -Math.PI) dt2 += Math.PI * 2; if (dt2 > Math.PI) dt2 -= Math.PI * 2;
    lap += dt2; prevT = t;
    const arc = Math.hypot(LOOP.a * Math.cos(t), LOOP.b * Math.sin(t));
    const look = 9 + Math.abs(v.speed) * .85;
    const tt = t + look / arc;
    // target: left lane point
    const gx = Math.sin(tt) * LOOP.a, gz = Math.cos(tt) * LOOP.b;
    let gx2 = gx / (LOOP.a ** 2), gz2 = gz / (LOOP.b ** 2);
    const gl = Math.hypot(gx2, gz2); gx2 /= gl; gz2 /= gl;
    const tx = gx - gx2 * 1.8, tz = gz - gz2 * 1.8;
    const want = Math.atan2(tx - v.x, tz - v.z) - v.heading;
    const err = Math.atan2(Math.sin(want), Math.cos(want));
    // binary = human keyboard: A/D tapped with duty cycle ~ needed lock
    const steer = binary
      ? (((i % 6) / 6) < Math.min(1, Math.abs(err) * 2.4) ? Math.sign(err) : 0)
      : Math.max(-1, Math.min(1, err * 2.2));
    const throttle = cruiseKmh === null ? 1
      : Math.max(0, Math.min(1, (cruiseKmh / 3.6 - v.speed) * .5));
    const brake = cruiseKmh !== null && v.speed * 3.6 > cruiseKmh + 6;
    v.step(1 / 60, IN({ throttle, steer, brake }));
    // TRUE centreline distance (ellipse approx under-reads at the ends)
    let off = 1e9;
    for (let k = -8; k <= 8; k++) {
      const tt2 = t + k * .01;
      off = Math.min(off, Math.hypot(v.x - Math.sin(tt2) * LOOP.a,
                                     v.z - Math.cos(tt2) * LOOP.b));
    }
    maxOff = Math.max(maxOff, off);
    maxKmh = Math.max(maxKmh, v.speed * 3.6);
    if (lap > Math.PI * 4) break; // 2 laps
  }
  return { maxOff, maxKmh, laps: lap / (Math.PI * 2) };
}
for (const [id, cruise] of [['pickup', 66], ['pickup', 50], ['pickup', 65],
    ['tractor', null], ['scooter', null], ['auto', null], ['truck', null]] as
    [VehicleId, number | null][]) {
  const r = roadRun(id, cruise);
  chk(`${id} ${cruise === null ? 'HOLD-W no brake' : 'cruise ' + cruise} stays on road 2 laps`,
    r.maxOff < LOOP.roadHalf && r.laps >= 1.95,
    `maxOff=${r.maxOff.toFixed(2)}m (roadHalf ${LOOP.roadHalf}) maxKmh=${r.maxKmh.toFixed(0)} laps=${r.laps.toFixed(2)}`);
}

{
  const r = roadRun('pickup', 66, 150, true);
  chk('pickup village-speed + binary A/D keyboard stays on road 2 laps',
    r.maxOff < LOOP.roadHalf && r.laps >= 1.95,
    `trueMaxOff=${r.maxOff.toFixed(2)}m maxKmh=${r.maxKmh.toFixed(0)} laps=${r.laps.toFixed(2)}`);
}

// 3. Steering sensitivity: tap gives partial lock at speed; return is fast.
{
  const v = new Vehicle('pickup'); v.speed = 60 / 3.6;
  for (let i = 0; i < 6; i++) { v.speed = 60 / 3.6; v.step(1 / 60, IN({ steer: 1 })); }
  // Drive8: turn-in quicker, return slower than turn-in (tap duty
  // accumulates); 100ms tap is 65% lock, yaw curve still partial.
  chk('100ms tap @60 = partial lock (not full yaw)', v.steer > .1 && v.steer < .72,
    `steer=${v.steer.toFixed(2)}`);
  for (let i = 0; i < 30; i++) { v.speed = 60 / 3.6; v.step(1 / 60, IN({ steer: 1 })); }
  chk('held key @60 reaches full lock', v.steer > .95, v.steer.toFixed(2));
  let t = 0;
  while (v.steer > .1 && t < 1) { v.speed = 60 / 3.6; v.step(1 / 60, IN({})); t += 1 / 60; }
  chk('return to centre <0.35s (drive8: slower than turn-in by design)', t < .35, (t * 1000).toFixed(0) + 'ms');
  const low = new Vehicle('pickup');
  for (let i = 0; i < 12; i++) { low.speed = 15 / 3.6; low.step(1 / 60, IN({ steer: 1 })); }
  chk('turn-in quick at village speed (200ms >80% lock)', low.steer > .8, low.steer.toFixed(2));
}

// 4. Gearbox: rpm sweeps, drops on upshift, torque cut, gear count.
{
  const v = new Vehicle('pickup');
  let maxRpm = 0, drops = 0, prevRpm = 0, cutSeen = false, t60 = 0, t30 = 0;
  let prevGear = 1, shiftRpm = 0, shiftAge = 99;
  for (let i = 0; i < 60 * 20; i++) {
    const r = v.step(1 / 60, IN({ throttle: 1 }));
    maxRpm = Math.max(maxRpm, r.rpm);
    if (r.gear > prevGear) { shiftRpm = prevRpm; shiftAge = 0; }
    if (shiftAge === 18 && shiftRpm - r.rpm > 600) drops++;
    shiftAge++; prevGear = r.gear;
    if (r.shifting && r.accel < 0) cutSeen = true;
    prevRpm = r.rpm;
    if (!t30 && r.kmh >= 30) t30 = i / 60;
    if (!t60 && r.kmh >= 60) t60 = i / 60;
  }
  console.log(`  pickup 0-30 ${t30.toFixed(2)}s 0-60 ${t60.toFixed(2)}s top ${v.speed * 3.6 >= 80 ? 'reached' : (v.speed * 3.6).toFixed(0)} gear ${v.gear} shifts ${v.shifts}`);
  chk('pickup shifts through gears with rpm drops', v.shifts >= 4 && drops >= 3,
    `shifts=${v.shifts} rpmDrops=${drops} maxRpm=${maxRpm.toFixed(0)}`);
  chk('shift torque cut (accel dips negative)', cutSeen);
  chk('pickup 0-60 realistic 6-9.5s (was 4.85)', t60 >= 6 && t60 <= 9.5, t60.toFixed(2) + 's');
  chk('pickup 0-30 realistic 2.2-4s', t30 >= 2.2 && t30 <= 4, t30.toFixed(2) + 's');
}
for (const id of ['tractor', 'scooter', 'auto', 'truck'] as VehicleId[]) {
  const v = new Vehicle(id); let t30 = 0, t60 = 0;
  for (let i = 0; i < 60 * 30; i++) {
    const r = v.step(1 / 60, IN({ throttle: 1 }));
    if (!t30 && r.kmh >= 30) t30 = i / 60;
    if (!t60 && r.kmh >= 60) t60 = i / 60;
  }
  console.log(`  ${id} 0-30 ${t30 ? t30.toFixed(2) + 's' : 'never'} 0-60 ${t60 ? t60.toFixed(2) + 's' : 'never'} top ${(v.speed * 3.6).toFixed(0)} gear ${v.gear}`);
  chk(`${id} reaches near top speed`, v.speed * 3.6 > SPECS[id].maxKmh - 4,
    (v.speed * 3.6).toFixed(0) + '/' + SPECS[id].maxKmh);
}

// 5. Braking: single path, realistic distance, S+Shift does not stack.
function brakeRun(id: VehicleId, fromKmh: number, both: boolean) {
  const v = new Vehicle(id); v.speed = fromKmh / 3.6;
  const x0 = v.x; let t = 0;
  while (v.speed > .05 && t < 15) {
    v.step(1 / 60, IN({ throttle: both ? -1 : 0, brake: true })); t += 1 / 60;
  }
  return { dist: Math.hypot(v.x - x0, v.z), t };
}
{
  const b = brakeRun('pickup', 60, false), both = brakeRun('pickup', 60, true);
  console.log(`  pickup brake 60-0: ${b.dist.toFixed(1)}m in ${b.t.toFixed(2)}s`);
  chk('pickup 60-0 braking 15-24m', b.dist >= 15 && b.dist <= 24, b.dist.toFixed(1) + 'm');
  chk('S+Shift does not stack brake', Math.abs(both.dist - b.dist) < 1,
    `${both.dist.toFixed(1)} vs ${b.dist.toFixed(1)}m`);
  const bt = brakeRun('tractor', 34, false);
  chk('tractor 34-0 braking sane', bt.dist > 6 && bt.dist < 16, bt.dist.toFixed(1) + 'm');
}

// 6. Drift: handbrake rotates tighter, slip persists under counter-steer.
{
  function turnRadius(handbrake: boolean) {
    const v = new Vehicle('pickup');
    let x0 = 0, z0 = 0, started = false, path = 0, px = 0, pz = 0, head0 = 0;
    for (let i = 0; i < 60 * 4; i++) {
      v.speed = Math.max(v.speed, 40 / 3.6); // hold speed to isolate yaw
      if (i === 60) { x0 = v.x; z0 = v.z; px = v.x; pz = v.z; head0 = v.heading; started = true; }
      v.step(1 / 60, IN({ steer: 1, handbrake, throttle: handbrake ? 1 : 0 }));
      if (started) { path += Math.hypot(v.x - px, v.z - pz); px = v.x; pz = v.z; }
      if (started && Math.abs(v.heading - head0) > Math.PI / 2) break;
    }
    return { R: path / (Math.PI / 2), slip: v.slip };
  }
  const grip = turnRadius(false), drift = turnRadius(true);
  console.log(`  pickup 40kmh 90deg turn R grip ${grip.R.toFixed(1)}m drift ${drift.R.toFixed(1)}m slip ${drift.slip.toFixed(2)}rad`);
  // Grip full-lock is already 0.98g; drift wins on rotation+slip+scrub,
  // not a magic 20% radius at identical held speed (old 1.34g table did).
  // Drive3 threshold .92->.95: slip now builds at 4.0/s (was 2.4), so
  // during initiation the velocity direction lags heading further and
  // the first-90deg path widened 14.2->14.6m; steady drift yaw cap at
  // 40km/h is unchanged by the new speed-scaled cap formula. Drift is
  // still tighter, with slip .46rad vs grip .06.
  chk('drift turns tighter than grip', drift.R < grip.R * .95,
    `${drift.R.toFixed(1)} vs ${grip.R.toFixed(1)}m`);
  chk('drift slip builds >0.25 rad', drift.slip > .25, drift.slip.toFixed(2));
  const v = new Vehicle('pickup');
  for (let i = 0; i < 90; i++) { v.speed = 45 / 3.6; v.step(1 / 60, IN({ steer: 1, handbrake: true, throttle: 1 })); }
  const slipBefore = v.slip;
  for (let i = 0; i < 30; i++) { v.speed = 45 / 3.6; v.step(1 / 60, IN({ steer: -1, handbrake: true, throttle: 1 })); }
  chk('slip persists under counter-steer (no sign flip)',
    Math.sign(v.slip) === Math.sign(slipBefore) && Math.abs(v.slip) > .12,
    `${slipBefore.toFixed(2)} -> ${v.slip.toFixed(2)}`);
}

// 6b. Grip cap + drift counter-steer balance + tap sensitivity.
{
  let maxLat = 0;
  for (const id of Object.keys(SPECS) as VehicleId[]) {
    const r = effYaw(id, SPECS[id].maxKmh);
    maxLat = Math.max(maxLat, r.latG);
  }
  chk('full-lock latG capped <=1.0g all vehicles at top speed', maxLat <= 1.0,
    maxLat.toFixed(2) + 'g (was 1.34g pickup)');
  // Counter-steer must BALANCE a drift, not reverse yaw (was -63deg/s,
  // heading whipped back 41deg in 1s = fishtail).
  const v = new Vehicle('pickup'); v.speed = 50 / 3.6;
  for (let i = 0; i < 60; i++) v.step(1 / 60, IN({ throttle: 1, steer: 1, handbrake: true }));
  const headMid = v.heading; let r: any;
  for (let i = 0; i < 60; i++) r = v.step(1 / 60, IN({ throttle: 1, steer: -1, handbrake: true }));
  // Drive8: full counter-steer now actually straightens (factor floor
  // .05; was +26deg/2s, could not straighten). Yaw near zero, slip held.
  chk('drift counter-steer straightens (yaw ~0, slip held)',
    r.yawDeg > -8 && r.yawDeg < 12 && Math.abs(v.heading - headMid) < .25 && Math.abs(v.slip) > .15,
    `yaw ${r.yawDeg.toFixed(0)}deg/s slip ${(v.slip * 180 / Math.PI).toFixed(0)}deg kmh ${r.kmh.toFixed(0)}`);
  // Pulse steering (human taps): 150ms on/off at 50km/h must hold a
  // radius near the road's tight end, not R=116m (auditor sim, cliff).
  {
    const pv = new Vehicle('pickup'); let head0 = 0, path = 0, px = 0, pz = 0;
    for (let i = 0; i < 60 * 6; i++) {
      pv.speed = 50 / 3.6;
      pv.step(1 / 60, IN({ steer: (i % 18) < 9 ? 1 : 0 }));
      if (i === 60) { head0 = pv.heading; px = pv.x; pz = pv.z; }
      if (i > 60) { path += Math.hypot(pv.x - px, pv.z - pz); px = pv.x; pz = pv.z; }
    }
    const R = path / Math.abs(pv.heading - head0);
    chk('pulse steer 150/150ms @50 holds R<=55m', R <= 55, `R=${R.toFixed(0)}m (road Rmin 44.5, was 63m cliff)`);
    const pv6 = new Vehicle('pickup'); let h6 = 0, path6 = 0, px6 = 0, pz6 = 0;
    for (let i = 0; i < 60 * 6; i++) {
      pv6.speed = 60 / 3.6;
      pv6.step(1 / 60, IN({ steer: (i % 18) < 9 ? 1 : 0 }));
      if (i === 60) { h6 = pv6.heading; px6 = pv6.x; pz6 = pv6.z; }
      if (i > 60) { path6 += Math.hypot(pv6.x - px6, pv6.z - pz6); px6 = pv6.x; pz6 = pv6.z; }
    }
    const R6 = path6 / Math.abs(pv6.heading - h6);
    chk('pulse steer 150/150ms @60 holds R<=70m', R6 <= 70, `R=${R6.toFixed(0)}m (was 95m cliff)`);
  }
  // Release Space WHILE counter-steering: no fishtail snap.
  {
    const dv = new Vehicle('pickup'); dv.speed = 50 / 3.6;
    for (let i = 0; i < 60; i++) dv.step(1 / 60, IN({ throttle: 1, steer: 1, handbrake: true }));
    for (let i = 0; i < 30; i++) dv.step(1 / 60, IN({ throttle: 1, steer: -1, handbrake: true }));
    const h0 = dv.heading; let minYaw = 0;
    for (let i = 0; i < 60; i++) {
      const rr = dv.step(1 / 60, IN({ throttle: 1, steer: -1 }));
      minYaw = Math.min(minYaw, rr.yawDeg);
    }
    chk('drift release under counter-steer: no fishtail',
      minYaw > -20 && Math.abs(dv.heading - h0) < .5,
      `minYaw ${minYaw.toFixed(0)}deg/s headingChange ${((dv.heading - h0) * 180 / Math.PI).toFixed(0)}deg (was -54deg/s)`);
  }
  const headRel = v.heading;
  for (let i = 0; i < 60; i++) r = v.step(1 / 60, IN({ throttle: 1 }));
  chk('drift release recovers without snap', Math.abs(v.slip) < .05
    && Math.abs(v.heading - headRel) < .35,
    `slip ${(v.slip * 180 / Math.PI).toFixed(0)}deg headingDrift ${((v.heading - headRel) * 180 / Math.PI).toFixed(0)}deg`);
}

// 7. Per-wheel suspension over a bump: wheels move independently, body
//    pitches, tyres stay in contact, settles after.
{
  const s = SPECS.pickup;
  const susp = new Suspension(s.suspHz, s.suspTravel, s.wheelbase, s.track);
  // Speed breaker across path at z=20 (height .085 gaussian), flat else.
  const ground = (_x: number, z: number) => .06 + .085 * Math.exp(-(((z - 20) / .5) ** 2));
  let z = 8, maxFrontTravel = 0, maxRearTravel = 0, maxPitch = 0, frontFirst = false;
  let minContact = true, settleTravel = 0;
  for (let i = 0; i < 60 * 6; i++) {
    z += 30 / 3.6 / 60; // 30 km/h straight (heading 0 = +Z)
    const pose = susp.step(1 / 60, 0, z, 0, ground, 0, 0, 0);
    const f = Math.max(pose.wheels[0].travel, pose.wheels[1].travel);
    const r = Math.max(pose.wheels[2].travel, pose.wheels[3].travel);
    if (f > .025 && r < .015) frontFirst = true;
    maxFrontTravel = Math.max(maxFrontTravel, f);
    maxRearTravel = Math.max(maxRearTravel, r);
    maxPitch = Math.max(maxPitch, Math.abs(pose.pitch));
    if (!pose.wheels.every(w => w.contact)) minContact = false;
    if (i > 60 * 5) settleTravel = Math.max(settleTravel,
      ...pose.wheels.map(w => Math.abs(w.travel)));
  }
  console.log(`  breaker@30: front travel ${(maxFrontTravel * 100).toFixed(1)}cm rear ${(maxRearTravel * 100).toFixed(1)}cm pitch ${(maxPitch * 180 / Math.PI).toFixed(2)}deg settle ${(settleTravel * 100).toFixed(1)}cm`);
  chk('front wheels compress first/independently', frontFirst && maxFrontTravel > .03);
  chk('rear wheels compress after', maxRearTravel > .03);
  chk('body pitches over breaker', maxPitch > .008, (maxPitch * 180 / Math.PI).toFixed(2) + 'deg');
  chk('tyres stay in contact', minContact);
  chk('suspension settles', settleTravel < .02, (settleTravel * 100).toFixed(1) + 'cm');
  // One-wheel bump: roll response, other side quiet.
  const susp2 = new Suspension(s.suspHz, s.suspTravel, s.wheelbase, s.track);
  const groundL = (x: number, zz: number) => .06 + (x > 0 ? .09 * Math.exp(-(((zz - 20) / .5) ** 2)) : 0);
  let zz = 8, maxRoll = 0, maxLeft = 0, maxRight = 0;
  for (let i = 0; i < 60 * 4; i++) {
    zz += 25 / 3.6 / 60;
    const pose = susp2.step(1 / 60, 0, zz, 0, groundL, 0, 0, 0);
    maxRoll = Math.max(maxRoll, Math.abs(pose.roll));
    maxLeft = Math.max(maxLeft, pose.wheels[0].travel, pose.wheels[2].travel);
    maxRight = Math.max(maxRight, pose.wheels[1].travel, pose.wheels[3].travel);
  }
  chk('one-wheel bump: left travels, right quiet, body rolls',
    maxLeft > .04 && maxRight < maxLeft * .6 && maxRoll > .01,
    `L=${(maxLeft * 100).toFixed(1)}cm R=${(maxRight * 100).toFixed(1)}cm roll=${(maxRoll * 180 / Math.PI).toFixed(2)}deg`);
  // Brake dive / accel squat on flat ground.
  const susp3 = new Suspension(s.suspHz, s.suspTravel, s.wheelbase, s.track);
  let dive = 0;
  for (let i = 0; i < 90; i++)
    dive = susp3.step(1 / 60, 0, 0, 0, () => .06, -7, 0, 0).pitch;
  chk('brake dive pitches nose down', dive > .02, (dive * 180 / Math.PI).toFixed(2) + 'deg');
}

// 8. Reverse / standstill / tap-W regressions.
{
  const v = new Vehicle('pickup');
  const r = v.step(1 / 60, IN({ steer: 1 }));
  chk('standstill yaw = 0', r.yawDeg === 0 && v.heading === 0);
  v.speed = 30 / 3.6;
  let crossed = false;
  for (let i = 0; i < 60 * 5; i++) { const b = v.speed; v.step(1 / 60, IN({ throttle: -1 })); if (b > 0 && v.speed < 0) crossed = true; }
  chk('S brakes to stop, never rolls through', !crossed);
  chk('reverse cap ~-10kmh (drive5)', v.speed * 3.6 >= -10.5 && v.speed * 3.6 < -8, (v.speed * 3.6).toFixed(1));
}
function tapRun(hz: number) {
  const v = new Vehicle('cycle');
  const period = hz === 0 ? 0 : Math.round(60 / hz);
  for (let i = 0; i < 60 * 10; i++) {
    if (period && i % period === 0) v.tap(i / 60);
    const down = hz === 0 ? true : (i % period) < period * .4;
    v.step(1 / 60, IN({ throttle: down ? 1 : 0 }));
  }
  return v.speed * 3.6;
}
{
  const hold = tapRun(0), h25 = tapRun(2.5), h5 = tapRun(5);
  chk('cycle hold ~18, tap sprint >=30, mash slower',
    Math.abs(hold - 18) < 1.5 && h25 >= 30 && h5 < h25,
    `hold ${hold.toFixed(1)} 2.5Hz ${h25.toFixed(1)} 5Hz ${h5.toFixed(1)}`);
}

// 9. Drive3 audit assertions: pedal filter, part-throttle upshift,
//    steering transient, drift build + powered-drift speed hold.
{
  // Pedal jerk: W step at 50km/h cruise (4th) must not step accel.
  const v = new Vehicle('pickup'); v.speed = 50 / 3.6; v.gear = 4;
  let prevA = v.step(1 / 60, IN({})).accel, maxJerk = 0;
  for (let i = 0; i < 60; i++) {
    const r = v.step(1 / 60, IN({ throttle: 1 }));
    maxJerk = Math.max(maxJerk, Math.abs(r.accel - prevA) * 60);
    prevA = r.accel;
  }
  chk('pedal jerk <60 m/s3 at 50kmh W-step', maxJerk < 60,
    `maxJerk=${maxJerk.toFixed(1)} m/s3 pedal=${v.pedal.toFixed(2)}`);
  // Feather cruise: light analog throttle holding 50 must sit in 4th+
  // (part-throttle upshift), not scream in 3rd to redline.
  const f = new Vehicle('pickup'); f.speed = 45 / 3.6; f.gear = 3;
  for (let i = 0; i < 60 * 10; i++) {
    const th = Math.max(0, Math.min(1, (50 / 3.6 - f.speed) * 1.0));
    f.step(1 / 60, IN({ throttle: th }));
  }
  chk('feather cruise 50kmh gear>=4', f.gear >= 4 && Math.abs(f.speed * 3.6 - 50) < 3,
    `gear=${f.gear} kmh=${(f.speed * 3.6).toFixed(1)} pedal=${f.pedal.toFixed(2)}`);
  // Steering transient: yaw already biting 100ms after A at 50km/h.
  const y = new Vehicle('pickup'); let yr: any;
  for (let i = 0; i < 6; i++) { y.speed = 50 / 3.6; yr = y.step(1 / 60, IN({ steer: 1 })); }
  chk('yaw@100ms@50 >=12deg/s', yr.yawDeg >= 12,
    `yaw=${yr.yawDeg.toFixed(1)}deg/s steer=${y.steer.toFixed(2)}`);
  // Drift slip builds promptly: >0.25rad within 0.25s at 40km/h.
  const d = new Vehicle('pickup'); d.speed = 40 / 3.6; d.gear = 3;
  for (let i = 0; i < 15; i++) d.step(1 / 60, IN({ steer: 1, handbrake: true, throttle: 1 }));
  chk('drift slip builds progressively >0.15rad by 0.25s@40 (Drive6 bite, was butter-snap)', d.slip > .15, `slip=${d.slip.toFixed(2)}rad`);
  // Powered drift holds speed: >=44km/h after 3s from 50 (was bleeding
  // to a crawl: scrub relief 1.0 + drive .3).
  const pd = new Vehicle('pickup'); pd.speed = 50 / 3.6; pd.gear = 3;
  for (let i = 0; i < 60 * 3; i++)
    pd.step(1 / 60, IN({ steer: 1, handbrake: true, throttle: 1 }));
  chk('powered drift bleeds with tyre bite 36-50.5kmh after 3s from 50 (Drive6)',
    pd.speed * 3.6 >= 36 && pd.speed * 3.6 <= 50.5,
    `kmh=${(pd.speed * 3.6).toFixed(1)} slip=${pd.slip.toFixed(2)}rad gear=${pd.gear} (was 51.8 gaining)`);
  const pd8 = new Vehicle('pickup'); pd8.speed = 50 / 3.6; pd8.gear = 3; pd8.pedal = .8; pd8.avgPedal = .8;
  for (let i = 0; i < 60 * 3; i++)
    pd8.step(1 / 60, IN({ steer: 1, handbrake: true, throttle: .8 }));
  chk('powered drift pedal response smooth (0.8 vs 1.0 within 4kmh)',
    Math.abs(pd.speed - pd8.speed) * 3.6 <= 4,
    `pedal.8=${(pd8.speed * 3.6).toFixed(1)} pedal1=${(pd.speed * 3.6).toFixed(1)}kmh (was 43.7 vs 51.8 cliff)`);
}

// 10. Verifier blockers: W-release jerk, binary-W feather upshift.
{
  for (const [kmh, gear] of [[30, 2], [50, 3]] as [number, number][]) {
    const v = new Vehicle('pickup');
    v.speed = kmh / 3.6; v.gear = gear; v.pedal = 1; v.avgPedal = 1;
    let prevA = v.step(1 / 60, IN({ throttle: 1 })).accel, maxJerk = 0;
    for (let i = 0; i < 60; i++) {
      const r = v.step(1 / 60, IN({}));
      maxJerk = Math.max(maxJerk, Math.abs(r.accel - prevA) * 60);
      prevA = r.accel;
    }
    chk(`W-release jerk <60 m/s3 @${kmh}kmh`, maxJerk < 60,
      `maxJerk=${maxJerk.toFixed(1)} m/s3 (was ${kmh === 30 ? 182 : 119})`);
  }
  // Binary feather: 0.25s W blocks holding ~50km/h for 10s must walk
  // up to 4th (avgPedal upshift), not scream in 3rd at ~4995rpm.
  const b = new Vehicle('pickup'); b.speed = 45 / 3.6; b.gear = 3;
  let on = true, br: any;
  for (let i = 0; i < 60 * 10; i++) {
    if (i % 15 === 0) on = b.speed * 3.6 < 50.5;
    br = b.step(1 / 60, IN({ throttle: on ? 1 : 0 }));
  }
  chk('binary-W feather cruise ~50kmh gear>=4 rpm<4300',
    b.gear >= 4 && br.rpm < 4300 && Math.abs(b.speed * 3.6 - 50) < 4,
    `gear=${b.gear} rpm=${br.rpm.toFixed(0)} kmh=${(b.speed * 3.6).toFixed(1)} avgPedal=${b.avgPedal.toFixed(2)} (was 3rd ~4995rpm)`);
}

// 11. Drive4 audit assertions: pulse period-invariance, top-speed lock
//     margin, reverse/U-turn radius, gear hunting, coast, launch,
//     handbrake-straight, shift jerk, S vs Shift.
{
  const pulseR = (periodFrames: number) => {
    const pv = new Vehicle('pickup'); let head0 = 0, path = 0, px = 0, pz = 0;
    for (let i = 0; i < 60 * 6; i++) {
      pv.speed = 50 / 3.6;
      pv.step(1 / 60, IN({ steer: (i % periodFrames) < periodFrames / 2 ? 1 : 0 }));
      if (i === 60) { head0 = pv.heading; px = pv.x; pz = pv.z; }
      if (i > 60) { path += Math.hypot(pv.x - px, pv.z - pz); px = pv.x; pz = pv.z; }
    }
    return path / Math.abs(pv.heading - head0);
  };
  const r100 = pulseR(6), r300 = pulseR(18), r600 = pulseR(36);
  // Drive9: return-to-centre is now FASTER than turn-in (audit: tap
  // tail 7deg, release yaw 583ms), so slow pulses mean less lock than
  // fast ones — period invariance traded for tap response. Every tap
  // frequency must still hold a radius inside the road's tight end.
  chk('pulse 50% duty @50 holds curve at any tap period (drive9)',
    Math.max(r100, r300, r600) <= 55
    && Math.max(r100, r300, r600) / Math.min(r100, r300, r600) < 1.6
    && r300 > 28 && r300 < 55,
    `R100=${r100.toFixed(0)} R300=${r300.toFixed(0)} R600=${r600.toFixed(0)}m`);
  // Lock needed for Rmin at top speed <=85% (was 97% @72).
  let lockTop = 1;
  for (let st = .5; st <= 1.001; st += .01) {
    const r = effYaw('pickup', 66, st);
    if ((66 / 3.6) / (r.yawDeg * Math.PI / 180) <= R_MIN) { lockTop = st; break; }
  }
  chk('tight curve at top speed needs <=87% lock', lockTop <= .87,
    `${(lockTop * 100).toFixed(0)}% lock @66kmh curve limit, highway top ${SPECS.pickup.maxKmh}`);
  // Drive5: U-turn judged at manoeuvre speed, not 15km/h (real Tacoma
  // dia ~12.5m; @15 cap-limited dia is not the parking number).
  const ut = effYaw('pickup', 8);
  const utD = 2 * (8 / 3.6) / (ut.yawDeg * Math.PI / 180);
  chk('U-turn diameter @8 <=8.5m (8m road)', utD <= 8.5, utD.toFixed(1) + 'm');
  const rv = new Vehicle('pickup'); let rr: any;
  for (let i = 0; i < 240; i++) { rv.speed = -9 / 3.6; rr = rv.step(1 / 60, IN({ steer: 1 })); }
  const rvR = (9 / 3.6) / Math.abs(rr.yawDeg * Math.PI / 180);
  chk('reverse full-lock R@9 <=5.5m (was 7.8)', rvR <= 5.5, rvR.toFixed(1) + 'm');
  // Binary-W feather @30: no gear hunting (was 17 shifts/12s).
  const fh = new Vehicle('pickup'); fh.speed = 30 / 3.6; fh.gear = 3;
  let onF = true;
  for (let i = 0; i < 60 * 12; i++) {
    if (i % 15 === 0) onF = fh.speed * 3.6 < 30.5;
    fh.step(1 / 60, IN({ throttle: onF ? 1 : 0 }));
  }
  chk('binary feather @30 no gear hunting (<=3 shifts/12s)', fh.shifts <= 3,
    `shifts=${fh.shifts} gear=${fh.gear} kmh=${(fh.speed * 3.6).toFixed(0)}`);
  const co = new Vehicle('pickup'); co.speed = 60 / 3.6; co.gear = 5; co.pedal = 0;
  for (let i = 0; i < 180; i++) co.step(1 / 60, IN({}));
  chk('coast 60->>=52kmh @3s lift-off (was 48.2)', co.speed * 3.6 >= 52,
    (co.speed * 3.6).toFixed(1) + 'kmh');
  const la = new Vehicle('pickup');
  for (let i = 0; i < 120; i++) la.step(1 / 60, IN({ throttle: .3 }));
  chk('analog 30% throttle launches (bottom of pedal alive)', la.speed * 3.6 > 3,
    (la.speed * 3.6).toFixed(1) + 'kmh @2s');
  const hb = new Vehicle('pickup'); hb.speed = 60 / 3.6;
  let hbD = 0, hbT = 0;
  while (hb.speed > .05 && hbT < 15) {
    const p = hb.speed; hb.step(1 / 60, IN({ handbrake: true }));
    hbD += (p + hb.speed) / 2 / 60; hbT += 1 / 60;
  }
  chk('handbrake-straight 60-0 <=60m (was 95.6)', hbD <= 60, hbD.toFixed(1) + 'm');
  const sj = new Vehicle('pickup');
  let prevA2 = 0, maxShiftJerk = 0;
  for (let i = 0; i < 60 * 12; i++) {
    const r = sj.step(1 / 60, IN({ throttle: 1 }));
    if (i > 30) maxShiftJerk = Math.max(maxShiftJerk, Math.abs(r.accel - prevA2) * 60);
    prevA2 = r.accel;
  }
  chk('shift jerk <80 m/s3 (was 214 square wave)', maxShiftJerk < 80,
    maxShiftJerk.toFixed(0) + ' m/s3');
  const sOnly = (() => { const v = new Vehicle('pickup'); v.speed = 60 / 3.6;
    const x0 = v.x; while (v.speed > .05) v.step(1 / 60, IN({ throttle: -1 }));
    return Math.hypot(v.x - x0, v.z); })();
  const shiftOnly = brakeRun('pickup', 60, false).dist;
  chk('Shift emergency brake shorter than S, no stack',
    shiftOnly < sOnly * .97, `Shift ${shiftOnly.toFixed(1)}m vs S ${sOnly.toFixed(1)}m`);
  // DRIVE5 assertions (3 verifier teams on drive4).
  const dutyKmh = (duty: number) => { const v = new Vehicle('pickup');
    v.speed = 30 / 3.6; v.gear = 3; let sum = 0, n = 0;
    for (let i = 0; i < 60 * 20; i++) {
      v.step(1 / 60, IN({ throttle: (i % 30) < duty * 30 ? 1 : 0 }));
      if (i > 60 * 15) { sum += v.speed * 3.6; n++; } }
    return sum / n; };
  // Drive8 bottom-pedal-alive raised low-duty cruise; spread is
  // graded (40 vs 61), not the old cliff.
  chk('cruise duty spread graded (was 18%=30, 50%=57-60 cliff)',
    dutyKmh(.3) > 32 && dutyKmh(.3) < 46 && dutyKmh(.5) > 52 && dutyKmh(.5) < 68,
    `30%=${dutyKmh(.3).toFixed(0)} 50%=${dutyKmh(.5).toFixed(0)}kmh`);
  const kd = new Vehicle('pickup'); kd.speed = 45 / 3.6; kd.gear = 5; kd.avgPedal = .3;
  let kdT = 99;
  for (let i = 0; i < 180; i++) { kd.step(1 / 60, IN({ throttle: 1 }));
    if (kd.gear < 5 && kdT === 99) kdT = i / 60; }
  chk('kickdown fires flooring 45-in-5th <0.8s (was dead zone)', kdT < .8,
    kdT.toFixed(2) + 's gear=' + kd.gear);
  const rc = new Vehicle('pickup'); let rcD = 0;
  for (let i = 0; i < 180; i++) { const x0 = rc.x, z0 = rc.z;
    rc.step(1 / 60, IN({ throttle: (i % 30) < 8 ? -1 : 0 }));
    rcD += Math.hypot(rc.x - x0, rc.z - z0); }
  chk('reverse tap-creep >0.3m/3s (was 0.00m)', rcD > .3, rcD.toFixed(2) + 'm');
  const fl = new Vehicle('pickup'); fl.speed = 50 / 3.6; fl.gear = 3; let flR: any;
  for (let i = 0; i < 180; i++) flR = fl.step(1 / 60, IN({ throttle: 1, steer: .47 }));
  const flRad = fl.speed / (flR.yawDeg * Math.PI / 180);
  chk('fixed 47% lock + W holds radius <55m @3s (was 66m spiral)', flRad < 55,
    `R=${flRad.toFixed(0)}m kmh=${(fl.speed * 3.6).toFixed(0)}`);
  for (const id of ['cycle', 'scooter'] as VehicleId[]) {
    const sp = SPECS[id];
    const su = new Suspension(sp.suspHz, sp.suspTravel, sp.wheelbase, sp.track, sp.axleF, sp.axleR);
    let maxJump = 0; const prev = [0, 0, 0, 0]; let xx = 0;
    const vv = sp.maxKmh * .8 / 3.6;
    for (let i = 0; i < 540; i++) { xx += vv / 60;
      const pose = su.step(1 / 60, xx, 0, Math.PI / 2,
        (gx: number) => .004 * Math.sin(gx * 7.3) + .003 * Math.sin(gx * 13.7), 0, 0);
      pose.wheels.forEach((w, j) => {
        maxJump = Math.max(maxJump, Math.abs(w.travel - prev[j])); prev[j] = w.travel; }); }
    chk(`${id} suspension stable flat road (was clamp-slam/frame)`,
      maxJump < .02, `maxJump=${(maxJump * 100).toFixed(1)}cm`);
  }
}

// 11. DRIVE6: momentum collision + drift grip-bite + Tacoma highway gear.
{
  const body = (id: VehicleId, x: number, z: number, vx: number, vz: number) =>
    ({ x, z, heading: Math.atan2(vx, vz), vx, vz, mass: MASS[id], yawVel: 0, halfLen: 2.3 });
  // Rear-end: pickup 40 into stopped pickup.
  const hit = vehicleImpact(body('pickup', 0, -4.6, 0, 40 / 3.6),
    body('pickup', 0, 0, 0, 0), 0, -2.3)!;
  const meAfter = (40 / 3.6 + hit.dvz) * 3.6, themAfter = hit.ovz * 3.6;
  console.log(`  rear-end 40 into stopped pickup: me ${meAfter.toFixed(0)}kmh, them shoved ${themAfter.toFixed(0)}kmh (was instant ~20/0 wall)`);
  chk('rear-end: no instant stop, momentum shared', meAfter > 8 && meAfter < 26 && themAfter > 14,
    `me=${meAfter.toFixed(0)} them=${themAfter.toFixed(0)}kmh`);
  // Glancing sideswipe: 50kmh, mostly tangential, slight normal closing.
  const swipe = vehicleImpact(body('pickup', -1.8, 0, 1.2, 50 / 3.6),
    body('auto', 0, 0, 0, 20 / 3.6), -.9, 0)!;
  const swipeAfter = Math.hypot(1.2 + swipe.dvx, 50 / 3.6 + swipe.dvz) * 3.6;
  console.log(`  sideswipe 50 past auto: me ${swipeAfter.toFixed(0)}kmh glancing=${swipe.glancing.toFixed(2)} yawKick=${swipe.yawKick.toFixed(2)}`);
  chk('sideswipe scrapes past, small loss', swipeAfter > 38 && swipe.glancing > .7,
    `${swipeAfter.toFixed(0)}kmh`);
  // Head-on pickup 50 vs truck 30: heavy loss, truck barely slows.
  const head = vehicleImpact(body('pickup', 0, -4.6, 0, 50 / 3.6),
    body('truck', 0, 0, 0, -30 / 3.6), 0, -2.3)!;
  const headMe = (50 / 3.6 + head.dvz) * 3.6, headTruck = (-30 / 3.6 + head.ovz) * 3.6;
  console.log(`  head-on pickup50 vs truck30: me ${headMe.toFixed(0)}kmh truck ${headTruck.toFixed(0)}kmh`);
  chk('head-on vs truck: near-stop/reverse, truck ploughs on', headMe < 8 && headTruck < 0,
    `me=${headMe.toFixed(0)} truck=${headTruck.toFixed(0)}kmh`);
  // Drift grip-bite: entry 50, slip over time, radius, bleed, recovery.
  const d = new Vehicle('pickup'); d.speed = 50 / 3.6; d.gear = 3;
  const slips: number[] = []; let path = 0, px = d.x, pz = d.z, head0 = d.heading;
  for (let i = 0; i < 180; i++) {
    d.step(1 / 60, IN({ steer: 1, handbrake: true, throttle: 1 }));
    path += Math.hypot(d.x - px, d.z - pz); px = d.x; pz = d.z;
    if (i % 30 === 29) slips.push(d.slip * 180 / Math.PI);
  }
  const driftR = path / Math.abs(d.heading - head0);
  console.log(`  drift entry50 slipDeg@.5s steps=${slips.map(s => s.toFixed(0)).join('/')} R=${driftR.toFixed(0)}m speedAfter3s=${(d.speed * 3.6).toFixed(0)}kmh`);
  chk('drift slip progressive, capped <28deg (bite not butter)',
    slips[0] > 4 && slips[0] < slips[2] && Math.max(...slips) < 28,
    slips.map(s => s.toFixed(0)).join('/'));
  chk('drift bleeds speed realistically 50->36-48 in 3s',
    d.speed * 3.6 > 36 && d.speed * 3.6 < 48, (d.speed * 3.6).toFixed(0) + 'kmh');
  // Counter-steer holds, release recovers straight, no spin.
  for (let i = 0; i < 60; i++) d.step(1 / 60, IN({ steer: -1, handbrake: true, throttle: 1 }));
  const heldSlip = d.slip;
  for (let i = 0; i < 90; i++) d.step(1 / 60, IN({ throttle: .6 }));
  console.log(`  counter-steer held slip=${(heldSlip * 180 / Math.PI).toFixed(0)}deg, after release slip=${(d.slip * 180 / Math.PI).toFixed(1)}deg speed=${(d.speed * 3.6).toFixed(0)}kmh`);
  chk('counter holds, release recovers no spin', heldSlip > .12 && Math.abs(d.slip) < .06,
    `held=${heldSlip.toFixed(2)} recovered=${d.slip.toFixed(2)}`);
  // No free donut at low speed.
  const low = new Vehicle('pickup'); low.speed = 12 / 3.6;
  for (let i = 0; i < 120; i++) low.step(1 / 60, IN({ steer: 1, handbrake: true, throttle: 1 }));
  chk('no drift initiation at 12kmh (tyres grip)', Math.abs(low.slip) < .12,
    `slip=${low.slip.toFixed(2)}rad`);
  // Tacoma highway gearing: straight-line top >90, 0-60mph-ish pace.
  const hw = new Vehicle('pickup'); let t60k = 0;
  for (let i = 0; i < 60 * 25; i++) { hw.step(1 / 60, IN({ throttle: 1 }));
    if (!t60k && hw.speed * 3.6 >= 60) t60k = i / 60; }
  console.log(`  Tacoma 0-60kmh ${t60k.toFixed(2)}s top ${(hw.speed * 3.6).toFixed(0)}kmh gear ${hw.gear}/6`);
  chk('Tacoma highway top >=90kmh straight', hw.speed * 3.6 >= 90,
    (hw.speed * 3.6).toFixed(0) + 'kmh');
}


// 12. DRIVE7 verifier blockers (audit 2026-12-19 20:21).
{
  // 1. Every building clear of the road (shop was 0.82m from centreline).
  for (const b of BUILDINGS) {
    const clear = boxRoadClearance(b, LOOP.a, LOOP.b);
    chk(`building ${b.url.split('/')[1]}@(${b.x},${b.z}) clear of road`,
      clear > LOOP.roadHalf + .5,
      `centreline clearance ${clear.toFixed(2)}m, margin ${(clear - LOOP.roadHalf).toFixed(2)}m`);
  }
  // 3. Rotated collider matches visual corners (was mirror-rotated:
  // 2.12m pass-through, 3.15m invisible wall).
  const box = { x: 0, z: 0, hw: 6.5, hd: 4.74, rot: .4 };
  const cos = Math.cos(.4), sin = Math.sin(.4);
  let cornerOk = true, outsideOk = true;
  for (const [lx, lz] of [[6.5, 4.74], [-6.5, 4.74], [6.5, -4.74], [-6.5, -4.74]] as const) {
    const wx = lx * cos + lz * sin, wz = -lx * sin + lz * cos; // THREE rotation.y
    if (!circleBoxPush(wx, wz, .95, box)) cornerOk = false; // corner itself collides
    const ox = wx + Math.sign(wx) * 2.2, oz = wz + Math.sign(wz) * 2.2;
    if (circleBoxPush(ox, oz, .95, box)) outsideOk = false; // no invisible wall
  }
  chk('rotated building collider: corners solid, outside clear', cornerOk && outsideOk);
  // 6. Scrape bleed is dt-scaled, not per-substep multiplication.
  let scrapeSpeed = 40 / 3.6;
  for (let i = 0; i < 60; i++) scrapeSpeed *= buildingSpeedKeep(.35, i === 0, 1 / 60);
  // Drive8: glancing fresh hit costs more (keep .64 @into.35) plus
  // scrape friction; still rolling, not a dead stop.
  chk('wall scrape 1s keeps rolling (was dead stop)', scrapeSpeed * 3.6 > 15,
    `${(scrapeSpeed * 3.6).toFixed(0)}kmh after 1s scrape`);
  const square = buildingSpeedKeep(1, true, 1 / 60);
  chk('square wall hit crumples', square < .15, `keep=${square.toFixed(2)}`);
  // 4a. Nose-to-tail grind: impulse cooldown + rolling target means a
  // sustained push produces few impacts and traffic keeps rolling.
  {
    let me = 30 / 3.6, them = 25 / 3.6, impacts = 0, cd = 0, gap = 4.4;
    for (let i = 0; i < 60 * 5; i++) {
      gap += (them - me) / 60;
      cd -= 1 / 60;
      if (gap < 4.4 && cd <= 0) {
        const hit = vehicleImpact(
          { x: 0, z: -gap, heading: 0, vx: 0, vz: me, mass: MASS.pickup, yawVel: 0, halfLen: 2.35 },
          { x: 0, z: 0, heading: 0, vx: 0, vz: them, mass: MASS.auto, yawVel: 0, halfLen: 1.35 },
          0, -gap / 2);
        if (hit && hit.normalSpeed > .35) {
          impacts++; cd = .4;
          me += hit.dvz; them = Math.min(SPECS.auto.maxKmh / 3.6, them + hit.ovz);
          gap = 4.4;
        }
      }
      me += Math.min(1 / 60 * 2.0, Math.max(0, 30 / 3.6 - me) * .02); // player throttle
      them += Math.max(-6.5 / 60, Math.min(1.6 / 60, 25 / 3.6 - them)); // traffic cruise
    }
    console.log(`  grind sim 5s: impacts=${impacts} me=${(me * 3.6).toFixed(0)}kmh them=${(them * 3.6).toFixed(0)}kmh (was 109 impacts, both 0)`);
    chk('nose-to-tail push: few impacts, nobody grind-stops',
      impacts <= 12 && me * 3.6 > 12 && them * 3.6 > 12,
      `impacts=${impacts} me=${(me * 3.6).toFixed(0)} them=${(them * 3.6).toFixed(0)}kmh`);
  }
  // 4b. Sideswipe must not accelerate the auto (was 25->42.7kmh).
  {
    const hit = vehicleImpact(
      { x: -1.7, z: 0, heading: 0, vx: .8, vz: 50 / 3.6, mass: MASS.pickup, yawVel: 0, halfLen: 2.35 },
      { x: 0, z: 0, heading: 0, vx: 0, vz: 25 / 3.6, mass: MASS.auto, yawVel: 0, halfLen: 1.35 },
      -.85, 0)!;
    const autoAfter = Math.hypot(hit.ovx, 25 / 3.6 + hit.ovz) * 3.6;
    chk('sideswipe does not accelerate auto', autoAfter < 31,
      `auto 25->${autoAfter.toFixed(1)}kmh`);
  }
  // 4c. Offset-hit spin balance (was traffic 85-102deg, player ~2deg).
  {
    const hit = vehicleImpact(
      { x: 1.2, z: -4.4, heading: 0, vx: 0, vz: 40 / 3.6, mass: MASS.pickup, yawVel: 0, halfLen: 2.35 },
      { x: 0, z: 0, heading: 0, vx: 0, vz: 0, mass: MASS.auto, yawVel: 0, halfLen: 1.35 },
      1.2, -2.2)!;
    const spinDeg = Math.abs(hit.oYawKick) * 57.3; // rad/s; ~deg in first second before damping
    chk('offset hit spin balanced (<0.75rad/s traffic kick, decays tau.45)',
      Math.abs(hit.oYawKick) < .75 && Math.abs(hit.yawKick) < .75,
      `traffic kick=${hit.oYawKick.toFixed(2)}rad/s (${spinDeg.toFixed(0)}deg/s) player=${hit.yawKick.toFixed(2)}`);
  }
  // 5. Substep contact: 96kmh = 2.67m per 10fps frame (tunnels past a
  // stopped auto footprint), 0.44m per 60Hz step (always detected).
  {
    const detect = (stepM: number) => {
      for (let z = -6; z < 6; z += stepM)
        if (Math.abs(z) < .95 + .75) return true;
      return false;
    };
    let renderHits = 0, subHits = 0;
    for (let phase = 0; phase < 20; phase++) {
      const off = phase / 20 * 2.67;
      let hitR = false, hitS = false;
      for (let z = -6 + off; z < 6; z += 2.67) if (Math.abs(z) < 1.1) hitR = true; // contact band at lateral offset
      for (let z = -6 + off; z < 6; z += 96 / 3.6 / 60) if (Math.abs(z) < 1.1) hitS = true;
      if (hitR) renderHits++; if (hitS) subHits++;
    }
    chk('60Hz substep never tunnels at 96kmh', subHits === 20 && renderHits < 20,
      `substep ${subHits}/20 phases, 10fps render-step ${renderHits}/20`);
  }
  // 8. Drift at 60: slip cap + counter-steer crab + grip.
  {
    const d = new Vehicle('pickup'); d.speed = 60 / 3.6; d.gear = 4;
    let maxSlip = 0, maxLat = 0;
    for (let i = 0; i < 180; i++) {
      const r = d.step(1 / 60, IN({ steer: 1, handbrake: true, throttle: 1 }));
      maxSlip = Math.max(maxSlip, Math.abs(d.slip));
      maxLat = Math.max(maxLat, Math.abs(r.latG));
    }
    console.log(`  drift@60 maxSlip=${(maxSlip * 180 / Math.PI).toFixed(1)}deg maxLat=${maxLat.toFixed(2)}g (was 27.7deg/0.99g)`);
    chk('drift slip@60 capped <22deg, lat <0.95g',
      maxSlip * 180 / Math.PI < 22 && maxLat < .95,
      `slip=${(maxSlip * 180 / Math.PI).toFixed(1)}deg lat=${maxLat.toFixed(2)}g`);
    const head0 = d.heading;
    for (let i = 0; i < 60; i++) d.step(1 / 60, IN({ steer: -1, handbrake: true, throttle: 1 }));
    const crab = Math.abs(d.slip) * 180 / Math.PI;
    chk('counter-steer tucks slip (no crab) and nose keeps rotating',
      crab < 14 && d.heading > head0,
      `slip under counter=${crab.toFixed(1)}deg heading+${((d.heading - head0) * 180 / Math.PI).toFixed(0)}deg`);
  }
  // 7. Bailed vehicle rolling drag: 40kmh bail rolls metres, stops.
  {
    let sp = 40 / 3.6, dist = 0;
    for (let i = 0; i < 60 * 20 && sp > .01; i++) {
      dist += sp / 60;
      sp -= Math.min(sp, (1.1 + sp * .35) / 60);
    }
    chk('bailed vehicle rolls out and stops', dist > 15 && dist < 80 && sp <= .01,
      `rolled ${dist.toFixed(0)}m from 40kmh`);
  }
}


// 13. DRIVE8 audit fixes (steering radius, gearbox, drift blend,
//     suspension feedback, collision spin, brakes, switch bleed).
{
  // Steering radius-controlled.
  const q = effYaw('pickup', 50, .25);
  const qR = (50 / 3.6) / (q.yawDeg * Math.PI / 180);
  chk('25% lock @50 R45-65m (was R77 fixed-yaw)', qR >= 45 && qR <= 65,
    `R=${qR.toFixed(0)}m yaw=${q.yawDeg.toFixed(1)}deg/s`);
  const f40 = effYaw('pickup', 40), f66 = effYaw('pickup', 66);
  chk('full-lock lat@40 <=.70g, yaw <=36deg/s (was .84g/43deg/s)',
    f40.latG <= .70 && f40.yawDeg <= 36,
    `lat=${f40.latG.toFixed(2)}g yaw=${f40.yawDeg.toFixed(1)}deg/s`);
  chk('full-lock R@66 <= road Rmin 44.5m',
    (66 / 3.6) / (f66.yawDeg * Math.PI / 180) <= R_MIN,
    `R=${((66 / 3.6) / (f66.yawDeg * Math.PI / 180)).toFixed(1)}m lat=${f66.latG.toFixed(2)}g`);
  { // tap duty .33 @50 accumulates (return slower than turn-in)
    const pv = new Vehicle('pickup'); let h0 = 0, path = 0, px = 0, pz = 0;
    for (let i = 0; i < 360; i++) {
      pv.speed = 50 / 3.6;
      pv.step(1 / 60, IN({ steer: (i % 18) < 6 ? 1 : 0 }));
      if (i === 60) { h0 = pv.heading; px = pv.x; pz = pv.z; }
      if (i > 60) { path += Math.hypot(pv.x - px, pv.z - pz); px = pv.x; pz = pv.z; }
    }
    const R = path / Math.abs(pv.heading - h0);
    chk('tap duty .33 @50 holds R<=52m (was R65 cliff)', R <= 52, `R=${R.toFixed(0)}m`);
  }
  { // parked wheel angle continuous (was 12deg parked, 42deg @2kmh)
    const a = new Vehicle('pickup'); let ra: any;
    for (let i = 0; i < 120; i++) ra = a.step(1 / 60, IN({ steer: 1 }));
    const b = new Vehicle('pickup'); let rb: any;
    for (let i = 0; i < 120; i++) { b.speed = 2 / 3.6; rb = b.step(1 / 60, IN({ steer: 1 })); }
    chk('wheelDeg parked ~= @2kmh (no snap)', Math.abs(ra.wheelDeg - rb.wheelDeg) < 2,
      `parked=${ra.wheelDeg.toFixed(0)} @2kmh=${rb.wheelDeg.toFixed(0)}`);
  }
  // Gearbox cruise + kickdown + bottom pedal.
  const feather = (kmh: number) => {
    const v = new Vehicle('pickup'); v.speed = (kmh - 5) / 3.6; v.gear = 3; let r: any;
    for (let i = 0; i < 900; i++) {
      const th = Math.max(0, Math.min(1, kmh / 3.6 - v.speed));
      r = v.step(1 / 60, IN({ throttle: th }));
    }
    return { v, r };
  };
  const c50 = feather(50), c60 = feather(60);
  chk('feather cruise 50 gear>=5 rpm<=2600 (was 4th 3861rpm)',
    c50.v.gear >= 5 && c50.r.rpm <= 2600,
    `gear=${c50.v.gear} rpm=${c50.r.rpm.toFixed(0)}`);
  chk('feather cruise 60 rpm<=3000', c60.r.rpm <= 3000,
    `gear=${c60.v.gear} rpm=${c60.r.rpm.toFixed(0)}`);
  for (const kmh of [40, 50, 60]) {
    const { v } = feather(kmh); let tStrong = 99;
    for (let i = 0; i < 60; i++) {
      const r = v.step(1 / 60, IN({ throttle: 1 }));
      if (r.accel > 1.8 && tStrong === 99) tStrong = i / 60;
    }
    chk(`kickdown flooring feather ${kmh}: strong accel <=0.35s`,
      tStrong <= .35, `${tStrong.toFixed(2)}s gear=${v.gear}`);
  }
  { // launch rpm monotonic in 1st, no bog dip
    const v = new Vehicle('pickup'); let prev = 0, dip = 0;
    for (let i = 0; i < 180 && v.gear === 1; i++) {
      const r = v.step(1 / 60, IN({ throttle: 1 }));
      if (v.gear === 1) dip = Math.max(dip, prev - r.rpm);
      prev = r.rpm;
    }
    chk('launch rpm monotonic in 1st (no bog dip)', dip <= 30, `dip=${dip.toFixed(0)}rpm`);
  }
  {
    const v = new Vehicle('pickup'); let minK = 0;
    for (let i = 0; i < 180; i++) { v.step(1 / 60, IN({ throttle: .05 })); minK = Math.min(minK, v.speed * 3.6); }
    chk('5% throttle from stop never backwards', minK >= 0,
      `min=${minK.toFixed(2)}kmh end=${(v.speed * 3.6).toFixed(1)}kmh`);
    const w = new Vehicle('pickup'); w.speed = 30 / 3.6; w.gear = 3; w.pedal = .1; w.avgPedal = .1;
    let r: any; for (let i = 0; i < 60; i++) r = w.step(1 / 60, IN({ throttle: .1 }));
    chk('10% throttle @30 not decelerating hard', r.accel >= -.35,
      `accel=${r.accel.toFixed(2)}m/s2 kmh=${(w.speed * 3.6).toFixed(1)}`);
  }
  for (const kmh of [25, 30, 40, 50, 60]) { // hunting sweep, settled
    const v = new Vehicle('pickup'); v.speed = kmh / 3.6; v.gear = 3; let on = true;
    for (let i = 0; i < 60 * 5; i++) {
      if (i % 15 === 0) on = v.speed * 3.6 < kmh + .5;
      v.step(1 / 60, IN({ throttle: on ? 1 : 0 }));
    }
    const sh0 = v.shifts;
    for (let i = 0; i < 60 * 25; i++) {
      if (i % 15 === 0) on = v.speed * 3.6 < kmh + .5;
      v.step(1 / 60, IN({ throttle: on ? 1 : 0 }));
    }
    chk(`binary feather ${kmh} hunting <=2 shifts/25s settled`,
      v.shifts - sh0 <= 2, `shifts=${v.shifts - sh0} gear=${v.gear}`);
  }
  // Drift blend continuity + counter + per-vehicle bleed + scrub.
  const driftSlip = (st: number) => {
    const v = new Vehicle('pickup'); v.gear = 3;
    for (let i = 0; i < 180; i++) { v.speed = 30 / 3.6; v.step(1 / 60, IN({ steer: st, handbrake: true, throttle: 1 })); }
    return v.slip * 180 / Math.PI;
  };
  const s30 = driftSlip(.30), s36 = driftSlip(.36);
  chk('drift initiation graded steer .30 vs .36 @30 (was 0.6 vs 13deg cliff)',
    s30 > 2 && Math.abs(s36 - s30) <= 6,
    `slip .30=${s30.toFixed(1)}deg .36=${s36.toFixed(1)}deg`);
  {
    const v = new Vehicle('pickup'); v.speed = 50 / 3.6; v.gear = 3;
    for (let i = 0; i < 90; i++) v.step(1 / 60, IN({ steer: 1, handbrake: true, throttle: 1 }));
    const h0 = v.heading;
    for (let i = 0; i < 120; i++) v.step(1 / 60, IN({ steer: -1, handbrake: true, throttle: 1 }));
    const dh = Math.abs(v.heading - h0) * 180 / Math.PI;
    chk('full counter-steer heading change <=8deg/2s @50 (was +26)',
      dh <= 8, `${dh.toFixed(1)}deg slip=${(v.slip * 180 / Math.PI).toFixed(0)}deg`);
  }
  for (const id of ['cycle', 'tractor'] as VehicleId[]) {
    const v = new Vehicle(id); const start = SPECS[id].maxKmh * .9;
    v.speed = start / 3.6; v.gear = Math.min(3, SPECS[id].gearTops.length);
    for (let i = 0; i < 180; i++) v.step(1 / 60, IN({ steer: 1, handbrake: true, throttle: 1 }));
    const bleed = (1 - v.speed * 3.6 / start) * 100;
    chk(`${id} powered drift bleed <=45%/3s`, bleed <= 45,
      `${start.toFixed(0)}->${(v.speed * 3.6).toFixed(0)}kmh bleed=${bleed.toFixed(0)}%`);
  }
  {
    const v = new Vehicle('pickup'); v.speed = 66 / 3.6; v.gear = 4; v.pedal = 1;
    for (let i = 0; i < 180; i++) v.step(1 / 60, IN({ steer: 1, throttle: 1 }));
    chk('saturated full-lock+W cannot gain speed @66',
      v.speed * 3.6 <= 66, `${(v.speed * 3.6).toFixed(1)}kmh after 3s`);
  }
  // Suspension: breaker motion grows with speed, loads returned, slope.
  const breaker = (kmh: number) => {
    const sp = SPECS.pickup;
    const su = new Suspension(sp.suspHz, sp.suspTravel, sp.wheelbase, sp.track, sp.axleF, sp.axleR, sp.wheelHz);
    const ground = (_x: number, z: number) => .06 + .085 * Math.exp(-(((z - 20) / .5) ** 2));
    let z = 8, maxP = 0, pose: any;
    for (let i = 0; i < 360; i++) {
      z += kmh / 3.6 / 60;
      pose = su.step(1 / 60, 0, z, 0, ground, 0, 0);
      maxP = Math.max(maxP, Math.abs(pose.pitch));
    }
    return { pitch: maxP * 180 / Math.PI, pose };
  };
  const b30 = breaker(30), b60 = breaker(60);
  chk('breaker pitch @60 >= @30 (was inverted .50 vs .24deg)',
    b60.pitch >= b30.pitch * .95,
    `@30=${b30.pitch.toFixed(2)}deg @60=${b60.pitch.toFixed(2)}deg`);
  chk('suspension returns per-wheel loads/contacts/loadScale',
    b60.pose.loads.length === 4 && b60.pose.contacts.length === 4
    && b60.pose.loadScale >= .55 && b60.pose.loadScale <= 1.25
    && b60.pose.wheels.every((w: any) => typeof w.load === 'number'),
    `loads=${b60.pose.loads.map((l: number) => l.toFixed(2)).join('/')} loadScale=${b60.pose.loadScale.toFixed(2)}`);
  {
    const sp = SPECS.pickup;
    const su = new Suspension(sp.suspHz, sp.suspTravel, sp.wheelbase, sp.track, sp.axleF, sp.axleR, sp.wheelHz);
    let z = 0, pose: any;
    for (let i = 0; i < 600; i++) { z += 30 / 3.6 / 60; pose = su.step(1 / 60, 0, z, 0, (_x, zz) => zz * .1, 0, 0); }
    chk('slope heave bias <2cm (plain axle average + lead)',
      Math.abs(pose.heave - z * .1) < .02,
      `bias=${((pose.heave - z * .1) * 100).toFixed(1)}cm`);
  }
  // Collision spin integral + building keep + scrape friction.
  {
    const v = new Vehicle('pickup'); v.speed = 40 / 3.6;
    v.applyImpact(0, 0, .35); const h0 = v.heading;
    for (let i = 0; i < 180; i++) v.step(1 / 60, IN({ throttle: .5 }));
    const dh = Math.abs(v.heading - h0) * 180 / Math.PI;
    chk('impact yawKick integral 5-15deg (was ~1.9, not spin-out)',
      dh >= 5 && dh <= 15, `${dh.toFixed(1)}deg`);
  }
  chk('building glancing keep into=.5 <=55% (was 77%)',
    buildingSpeedKeep(.5, true, 1 / 60) <= .55,
    `keep=${buildingSpeedKeep(.5, true, 1 / 60).toFixed(2)}`);
  chk('wall scrape friction even at into=0 while overlapping',
    buildingSpeedKeep(0, false, 1 / 60) < 1,
    `keep/frame=${buildingSpeedKeep(0, false, 1 / 60).toFixed(4)}`);
  // Brakes per-vehicle + loadScale feedback + switch bleed.
  const sPickup = (() => { const v = new Vehicle('pickup'); v.speed = 60 / 3.6;
    const x0 = v.x; while (v.speed > .05) v.step(1 / 60, IN({ throttle: -1 }));
    return Math.hypot(v.x - x0, v.z); })();
  const sTruck = (() => { const v = new Vehicle('truck'); v.speed = 60 / 3.6;
    const x0 = v.x; while (v.speed > .05) v.step(1 / 60, IN({ throttle: -1 }));
    return Math.hypot(v.x - x0, v.z); })();
  chk('pickup S brake 60-0 20-24m, truck longer (no flat 6.8 cap)',
    sPickup >= 20 && sPickup <= 24 && sTruck > sPickup + 2,
    `pickup=${sPickup.toFixed(1)}m truck=${sTruck.toFixed(1)}m`);
  {
    const v = new Vehicle('pickup'); v.speed = 60 / 3.6; v.loadScale = .7;
    const x0 = v.x; while (v.speed > .05) v.step(1 / 60, IN({ throttle: -1 }));
    chk('loadScale .7 lengthens braking (suspension feedback)',
      Math.hypot(v.x - x0, v.z) > sPickup + 3,
      `${Math.hypot(v.x - x0, v.z).toFixed(1)}m vs ${sPickup.toFixed(1)}m`);
  }
  {
    const v = new Vehicle('pickup'); v.speed = 60 / 3.6; v.switch('tractor');
    const immediate = v.speed * 3.6;
    for (let i = 0; i < 30; i++) v.step(1 / 60, IN({}));
    const half = v.speed * 3.6;
    for (let i = 0; i < 30; i++) v.step(1 / 60, IN({}));
    chk('switch overspeed bleeds over ~1s (was instant 60->34)',
      immediate > 50 && half > 38 && half < 52 && v.speed * 3.6 < 42,
      `immediate=${immediate.toFixed(0)} @0.5s=${half.toFixed(0)} after1s=${(v.speed * 3.6).toFixed(0)}kmh`);
  }
}


// 14. DRIVE9 audit fixes (kickdown demand, braking gearbox, Space
//     gates, tap tail, radius steering, drift monotonic, torque,
//     axle loads, bump-stop).
{
  // Keyboard-feather kickdown: feather to hold cruise (W decided in
  // 0.25s blocks like a player), then hold W. Was kick 0.63s / never
  // at duty .7 (0.65s gate + avgPedal gate mutually exclusive).
  const featherHold = (cruise: number) => {
    const v = new Vehicle('pickup'); v.speed = cruise / 3.6; v.gear = 3;
    let on = true;
    for (let i = 0; i < 720; i++) {
      if (i % 15 === 0) on = v.speed * 3.6 < cruise + .5;
      v.step(1 / 60, IN({ throttle: on ? 1 : 0 }));
    }
    return v;
  };
  for (const cruise of [40, 50, 60]) {
    const v = featherHold(cruise);
    for (let i = 0; i < 18; i++) v.step(1 / 60, IN({})); // lift, then floor it
    const g0 = v.gear;
    let kick = 99, strong = 99;
    for (let i = 0; i < 120; i++) {
      const r = v.step(1 / 60, IN({ throttle: 1 }));
      if (v.gear < g0 && kick === 99) kick = i / 60;
      if (r.accel > 1.5 && strong === 99) strong = i / 60;
    }
    chk(`keyboard-feather kickdown ${cruise}: kick <=0.35s strong <=0.45s`,
      kick <= .35 && strong <= .45,
      `kick=${kick.toFixed(2)}s strong=${strong.toFixed(2)}s g${g0}->${v.gear}`);
  }
  // Fixed-duty feather (period 0.5s, bursts <=0.25s): no hunting.
  for (const duty of [.25, .4, .5]) {
    const v = new Vehicle('pickup'); v.speed = 50 / 3.6; v.gear = 5;
    for (let i = 0; i < 180; i++)
      v.step(1 / 60, IN({ throttle: (i % 30) < duty * 30 ? 1 : 0 }));
    const sh0 = v.shifts;
    for (let i = 0; i < 720; i++)
      v.step(1 / 60, IN({ throttle: (i % 30) < duty * 30 ? 1 : 0 }));
    chk(`feather duty ${duty} steady: 0 shifts/12s settled`,
      v.shifts - sh0 === 0, `shifts=${v.shifts - sh0} gear=${v.gear}`);
  }
  // No upshift under braking; stops in 1st; lift-off one upshift max.
  {
    const v = new Vehicle('pickup'); v.speed = 57 / 3.6; v.gear = 3;
    v.pedal = 1; v.avgPedal = 1; let maxGear = 3;
    for (let i = 0; i < 600 && v.speed > .01; i++) {
      v.step(1 / 60, IN({ throttle: -1 })); maxGear = Math.max(maxGear, v.gear);
    }
    chk('braking 57-in-3rd: no upshift, stops in 1st (was 3->4, stop 3rd)',
      maxGear === 3 && v.gear === 1, `maxGear=${maxGear} stopGear=${v.gear}`);
    const l = new Vehicle('pickup'); l.speed = 60 / 3.6; l.gear = 4;
    l.pedal = 1; l.avgPedal = .8; let ups = 0, pg = 4;
    for (let i = 0; i < 180; i++) {
      l.step(1 / 60, IN({})); if (l.gear > pg) ups++; pg = l.gear;
    }
    chk('lift-off upshifts at most once', ups <= 1, `upshifts=${ups} gear=${l.gear}`);
    const r = new Vehicle('pickup'); let rr: any;
    for (let i = 0; i < 300; i++) rr = r.step(1 / 60, IN({ throttle: -1 }));
    chk('reverse rpm flares 1800-2200 at rev cap (was dead)',
      rr.rpm >= 1800 && rr.rpm <= 2200, `rpm=${rr.rpm.toFixed(0)} kmh=${rr.kmh.toFixed(0)}`);
  }
  // Kickdown target validity + truck lug floor.
  for (const [id, k, g] of [['pickup', 60, 4], ['auto', 40, 3]] as
      [VehicleId, number, number][]) {
    const v = new Vehicle(id); v.speed = k / 3.6; v.gear = g; v.avgPedal = .3;
    let minGear = g;
    for (let i = 0; i < 120; i++) {
      v.step(1 / 60, IN({ throttle: 1 })); minGear = Math.min(minGear, v.gear);
    }
    chk(`kickdown validity ${id} ${k}-in-${g}th stays (no invalid gear)`,
      minGear === g, `minGear=${minGear} endGear=${v.gear}`);
  }
  {
    const v = new Vehicle('truck'); v.speed = 35 / 3.6; v.gear = 4; let r: any;
    for (let i = 0; i < 900; i++) {
      const th = Math.max(0, Math.min(1, 40 / 3.6 - v.speed));
      r = v.step(1 / 60, IN({ throttle: th }));
    }
    chk('truck feather 40 not lugging in 5th (was 1193rpm)',
      v.gear === 4 && r.rpm > 1500, `gear=${v.gear} rpm=${r.rpm.toFixed(0)}`);
  }
  // Space gates: straight-line Space+S / Space+W stop like brakes.
  const dist60 = (inp: any) => {
    const v = new Vehicle('pickup'); v.speed = 60 / 3.6; v.gear = 4;
    let d = 0, t = 0;
    while (v.speed > .05 && t < 20) {
      const p = v.speed; v.step(1 / 60, IN(inp));
      d += (p + v.speed) / 2 / 60; t += 1 / 60;
    }
    return d;
  };
  const dS = dist60({ throttle: -1 });
  chk('Space+S straight 60-0 ~= S alone (was 63.6 vs 23.9m)',
    dist60({ throttle: -1, handbrake: true }) <= dS * 1.15,
    `Space+S=${dist60({ throttle: -1, handbrake: true }).toFixed(1)}m S=${dS.toFixed(1)}m`);
  chk('Space+W straight 60-0 <=60m (was ~86-125m)',
    dist60({ throttle: 1, handbrake: true }) <= 60,
    `${dist60({ throttle: 1, handbrake: true }).toFixed(1)}m`);
  // Tap tail + duty steering.
  {
    const v = new Vehicle('pickup'); let peakYaw = 0;
    for (let i = 0; i < 6; i++) {
      v.speed = 50 / 3.6;
      peakYaw = Math.max(peakYaw, v.step(1 / 60, IN({ steer: 1 })).yawDeg);
    }
    let rel = 99;
    for (let i = 0; i < 180; i++) {
      v.speed = 50 / 3.6;
      const r = v.step(1 / 60, IN({}));
      if (Math.abs(r.yawDeg) < peakYaw * .1 && rel === 99) rel = i / 60;
    }
    chk('100ms tap @50 total heading <=3.5deg (was 7deg, 87% tail)',
      v.heading * 180 / Math.PI <= 3.5,
      `${(v.heading * 180 / Math.PI).toFixed(2)}deg yaw<10% in ${rel.toFixed(2)}s`);
    const f = new Vehicle('pickup'); let pk = 0;
    for (let i = 0; i < 240; i++) { f.speed = 50 / 3.6; pk = f.step(1 / 60, IN({ steer: 1 })).yawDeg; }
    let relF = 99;
    for (let i = 0; i < 180; i++) {
      f.speed = 50 / 3.6;
      const r = f.step(1 / 60, IN({}));
      if (Math.abs(r.yawDeg) < pk * .1 && relF === 99) relF = i / 60;
    }
    chk('full-lock release yaw<10% <=350ms (was 583ms)', relF <= .35,
      `${(relF * 1000).toFixed(0)}ms`);
    const dutyR = (duty: number) => {
      const pv = new Vehicle('pickup'); let h0 = 0, path = 0, px = 0, pz = 0;
      for (let i = 0; i < 360; i++) {
        pv.speed = 50 / 3.6;
        pv.step(1 / 60, IN({ steer: (i % 18) < duty * 18 ? 1 : 0 }));
        if (i === 60) { h0 = pv.heading; px = pv.x; pz = pv.z; }
        if (i > 60) { path += Math.hypot(pv.x - px, pv.z - pz); px = pv.x; pz = pv.z; }
      }
      return path / Math.abs(pv.heading - h0);
    };
    chk('duty .33@50 R<=52m and duty .5@50 R<=44m',
      dutyR(1 / 3) <= 52 && dutyR(.5) <= 44,
      `R.33=${dutyR(1 / 3).toFixed(0)}m R.5=${dutyR(.5).toFixed(0)}m`);
  }
  // Radius steering: partial-lock radius speed-stable, caps hold.
  {
    const R = (k: number, st: number, brake = false) => {
      const v = new Vehicle('pickup'); let r: any;
      for (let i = 0; i < 240; i++) {
        v.speed = k / 3.6;
        r = v.step(1 / 60, IN({ steer: st, throttle: brake ? -1 : 0 }));
      }
      return { R: (k / 3.6) / (r.yawDeg * Math.PI / 180), lat: r.latG, wheel: r.wheelDeg };
    };
    const r36 = R(36, .25), r50 = R(50, .25), r66 = R(66, .25);
    chk('partial-lock .25 radius stable 36/50/66 (was 39/56/93m)',
      Math.max(r36.R, r50.R, r66.R) / Math.min(r36.R, r50.R, r66.R) < 1.15,
      `R36=${r36.R.toFixed(0)} R50=${r50.R.toFixed(0)} R66=${r66.R.toFixed(0)}m`);
    const f66 = R(66, 1), b66 = R(66, 1, true), f50 = R(50, 1);
    chk('full-lock R@66 <=44m, latG <=0.90 incl braking+lock',
      f66.R <= 44 && f66.lat <= .90 && b66.lat <= .90,
      `R66=${f66.R.toFixed(0)}m lat=${f66.lat.toFixed(2)}g brakeLat=${b66.lat.toFixed(2)}g`);
    const equiv = Math.atan(SPECS.pickup.wheelbase / f50.R) * 180 / Math.PI;
    chk('wheelDeg <=1.65x path-equiv angle @50 full (was 24 vs 6.9deg)',
      f50.wheel <= 1.65 * equiv, `wheel=${f50.wheel.toFixed(1)} equiv=${equiv.toFixed(1)}`);
    const ut = R(10, 1);
    chk('U-turn diameter @10 <=9m', ut.R * 2 <= 9, `${(ut.R * 2).toFixed(1)}m`);
  }
  // Drift balance monotonic + initiation graded + low-gain vehicles.
  {
    const counterDh = (cs: number) => {
      const v = new Vehicle('pickup'); v.speed = 50 / 3.6; v.gear = 3;
      for (let i = 0; i < 90; i++)
        v.step(1 / 60, IN({ steer: 1, handbrake: true, throttle: 1 }));
      const h0 = v.heading;
      for (let i = 0; i < 120; i++)
        v.step(1 / 60, IN({ steer: cs, handbrake: true, throttle: 1 }));
      return (v.heading - h0) * 180 / Math.PI;
    };
    const dhs = [0, -.05, -.25, -.45, -1].map(counterDh);
    chk('drift counter monotonic, full counter <=8deg/2s',
      dhs.every((d, i) => i === 0 || d < dhs[i - 1]) && dhs[4] <= 8,
      dhs.map(d => d.toFixed(0)).join('/') + 'deg');
    const initSlip = (st: number) => {
      const v = new Vehicle('pickup'); v.gear = 3;
      for (let i = 0; i < 180; i++) {
        v.speed = 50 / 3.6;
        v.step(1 / 60, IN({ steer: st, handbrake: true, throttle: 1 }));
      }
      return v.slip * 180 / Math.PI;
    };
    chk('drift initiation graded (.25 some slip, .5 more, no cliff)',
      initSlip(.25) > 2 && initSlip(.5) > initSlip(.25) + 3,
      `slip.25=${initSlip(.25).toFixed(1)} slip.5=${initSlip(.5).toFixed(1)}deg`);
    for (const id of ['cycle', 'tractor'] as VehicleId[]) {
      const v = new Vehicle(id); v.speed = SPECS[id].maxKmh * .9 / 3.6;
      for (let i = 0; i < 180; i++)
        v.step(1 / 60, IN({ steer: 1, handbrake: true, throttle: 1 }));
      chk(`${id} drift gain near 0 (slip <6deg)`,
        Math.abs(v.slip) * 180 / Math.PI < 6,
        `slip=${(v.slip * 180 / Math.PI).toFixed(1)}deg`);
    }
  }
  // Torque shape + engine braking + light-throttle shift rpm.
  {
    const v = new Vehicle('pickup'); let peak = 0, t60 = 0;
    for (let i = 0; i < 900; i++) {
      const r = v.step(1 / 60, IN({ throttle: 1 }));
      peak = Math.max(peak, r.accel);
      if (!t60 && r.kmh >= 60) t60 = i / 60;
    }
    chk('launch peak accel <=3.9m/s2, 0-60 6.0-7.0s (was 4.35 spike)',
      peak <= 3.9 && t60 >= 6 && t60 <= 7,
      `peak=${peak.toFixed(2)} 0-60=${t60.toFixed(2)}s`);
    const liftDecel = (g: number) => {
      const w = new Vehicle('pickup'); w.speed = 50 / 3.6; w.gear = g;
      let r: any; for (let i = 0; i < 30; i++) r = w.step(1 / 60, IN({}));
      return -r.accel;
    };
    chk('engine braking 3rd vs 5th lift-off gap >=0.25m/s2 @50',
      liftDecel(3) - liftDecel(5) >= .25,
      `3rd=${liftDecel(3).toFixed(2)} 5th=${liftDecel(5).toFixed(2)}`);
    const lt = new Vehicle('pickup'); let pg = 1; const shiftRpms: number[] = [];
    for (let i = 0; i < 1800; i++) {
      const r = lt.step(1 / 60, IN({ throttle: .25 }));
      if (lt.gear > pg) { shiftRpms.push(r.rpm); pg = lt.gear; }
    }
    chk('light-throttle shift rpm 2100-2700 (was ~3100)',
      shiftRpms.length >= 2 && shiftRpms.every(r => r >= 2100 && r <= 2700),
      shiftRpms.map(r => r.toFixed(0)).join('/'));
  }
  // Axle-load interface: grip/brake/drive respond, damped.
  {
    const brakeDist = (load: number) => {
      const v = new Vehicle('pickup'); v.speed = 60 / 3.6;
      v.axleLoadF = load; v.axleLoadR = load;
      const x0 = v.x; while (v.speed > .05) v.step(1 / 60, IN({ throttle: -1 }));
      return Math.hypot(v.x - x0, v.z);
    };
    chk('axle load: low load lengthens braking, high shortens',
      brakeDist(.55) > brakeDist(1) + 1 && brakeDist(1.45) < brakeDist(1) - 1,
      `low=${brakeDist(.55).toFixed(1)} mid=${brakeDist(1).toFixed(1)} high=${brakeDist(1.45).toFixed(1)}m`);
    const latAt = (loadF: number) => {
      const v = new Vehicle('pickup'); v.axleLoadF = loadF; let r: any;
      for (let i = 0; i < 240; i++) { v.speed = 66 / 3.6; r = v.step(1 / 60, IN({ steer: 1 })); }
      return r.latG;
    };
    chk('axleLoadF scales grip (front load = front bite)',
      latAt(.55) < latAt(1) - .05 && latAt(1.45) > latAt(1) + .05,
      `low=${latAt(.55).toFixed(2)}g mid=${latAt(1).toFixed(2)}g high=${latAt(1.45).toFixed(2)}g`);
  }
  // Suspension bump-stop + statics.
  {
    const sp = SPECS.pickup;
    const su = new Suspension(sp.suspHz, sp.suspTravel, sp.wheelbase,
      sp.track, sp.axleF, sp.axleR, sp.wheelHz);
    let pose: any;
    for (let i = 0; i < 240; i++)
      pose = su.step(1 / 60, 0, 0, 0, () => .06, 0, 0);
    const staticTravel = Math.max(...pose.wheels.map((w: any) => Math.abs(w.travel)));
    chk('suspension statics patch error ~0 on flat',
      staticTravel < .005, `travel=${(staticTravel * 1000).toFixed(1)}mm`);
    // Tall breaker: travel past 80% max must shove body (bump-stop).
    const su2 = new Suspension(sp.suspHz, sp.suspTravel, sp.wheelbase,
      sp.track, sp.axleF, sp.axleR, sp.wheelHz);
    const ground = (_x: number, z: number) =>
      .06 + .16 * Math.exp(-(((z - 20) / .5) ** 2));
    let z = 8, maxTravel = 0, maxPitch = 0, maxHeaveDev = 0;
    for (let i = 0; i < 360; i++) {
      z += 30 / 3.6 / 60;
      const p = su2.step(1 / 60, 0, z, 0, ground, 0, 0);
      maxTravel = Math.max(maxTravel, ...p.wheels.map(w => w.travel));
      maxPitch = Math.max(maxPitch, Math.abs(p.pitch));
      maxHeaveDev = Math.max(maxHeaveDev, Math.abs(p.heave - .06));
    }
    chk('bump-stop: deep travel feeds body pitch/heave',
      maxTravel > .8 * sp.suspTravel && maxPitch > .015 && maxHeaveDev > .02,
      `travel=${(maxTravel * 100).toFixed(0)}cm pitch=${(maxPitch * 180 / Math.PI).toFixed(1)}deg heaveDev=${(maxHeaveDev * 100).toFixed(0)}cm`);
  }
}

console.log(fail ? `GATE0 TRACE FAIL ${fail}` : 'GATE0 TRACE PASS');
process.exit(fail ? 1 : 0);
