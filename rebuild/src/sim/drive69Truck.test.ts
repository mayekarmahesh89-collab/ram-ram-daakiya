// Drive69 lane04 truck-thrill: the Drive68 truck tune held, but
// the mini-truck (lorry, the other "truck" the player steals)
// never got the same pass, and W+S donuts died off tarmac.
// Before (bc205f0, flat 60Hz unless noted):
//   lorry 0-40/0-60 8.32/16.03s, thr.4 0-30 14.65s (dead pedal),
//     crop field cannot reach 30kmh in 60s (28.1 top),
//     burnout spin 9.0m/s, donut 39.7deg/s
//   truck donut: tarmac 58.0 but kachcha dirt 47.5, crop 34.7
//     deg/s — gripK scaled yaw linearly with surface grip, so
//     loose ground (where a donut should break free EASIER)
//     strangled it. Mud .45/silt must stay slow (digging).
//   truck anchors unchanged: 0-40 5.42, 0-60 9.60, donut 58.
// Run: node --experimental-strip-types src/sim/drive69Truck.test.ts
declare const process: any;
import { Vehicle, SPECS, type VehicleId } from './vehicles.ts';
import { WaterModel } from './water.ts';
import { StallMachine } from './stall.ts';
import { heightAt, surfaceAt, waterDepthAt, mudDepthAt, LOOP }
  from '../world/height.ts';

let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};
const dt = 1 / 60;
const IN = (t = 0, s = 0, e: any = {}) =>
  ({ throttle: t, steer: s, brake: false, handbrake: false, ...e });
const BURN = (s = 0) => IN(1, s, { burnout: true });
const CROP = { grip: .60, roll: 1, bump: 1 };
const DIRT = { grip: .82, roll: .35, bump: .45 }; // kachcha
const MUD = { grip: .45, roll: 1.25, bump: .7 };

function runTo(id: VehicleId, kmhT: number, thr = 1, surf?: any) {
  const v = new Vehicle(id); if (surf) v.surface = surf;
  let peak = 0;
  for (let i = 0; i < 60 * 60; i++) {
    peak = Math.max(peak, v.step(dt, IN(thr)).accel);
    if (v.speed * 3.6 >= kmhT) return { t: (i + 1) * dt, peak, v };
  }
  return { t: -1, peak, v };
}
function donut(id: VehicleId, surf?: any, ext = 1, secs = 12) {
  const v = new Vehicle(id); let r: any;
  for (let i = 0; i < 60 * secs; i++) {
    if (surf) v.surface = surf; v.extDriveScale = ext;
    r = v.step(dt, BURN(1));
  }
  return { v, r, yaw: v.yawRate * 57.3 };
}

// Lorry (mini-truck) accel thrill + hierarchy: brisk diesel,
// still behind truck, cap/brake identity untouched.
{
  const l40 = runTo('lorry', 40), l60 = runTo('lorry', 60);
  const t40 = runTo('truck', 40).t;
  // Drive79 laneA: peak capped 2.26->2.02 (drastic verdict) while
  // pace improved 0-60 12.92->12.67; peak band now 1.98..2.3.
  chk('Drive69/79 lorry 0-40<=7.4s 0-60<=14.0s peak 1.98..2.3',
    l40.t > 0 && l40.t <= 7.4 && l60.t > 0 && l60.t <= 14.0
      && l60.peak >= 1.98 && l60.peak <= 2.3 && l40.t > t40,
    `0-40=${l40.t.toFixed(2)}s 0-60=${l60.t.toFixed(2)}s peak=${l60.peak.toFixed(2)} truck40=${t40.toFixed(2)}`);
  const part = runTo('lorry', 30, .4);
  chk('Drive69 lorry part-throttle bite thr.4 0-30<=12.8s (was 14.65)',
    part.t > 0 && part.t <= 12.8, `0-30=${part.t.toFixed(2)}s`);
  const b = new Vehicle('lorry'); b.speed = 60 / 3.6;
  for (let i = 0; i < 900 && b.speed > .05; i++) b.step(dt, IN(-1));
  const dist = Math.hypot(b.x, b.z);
  chk('Drive79 lorry S-brake 60-0 anchor 22-34m, cap 88 (was 78)',
    dist >= 22 && dist <= 34 && SPECS.lorry.maxKmh === 88,
    `dist=${dist.toFixed(1)}m`);
}

// Farm entry: lorry pulls through crop (was bogged <30kmh),
// real-geography bund crossing at crawl for truck + lorry.
{
  const f = runTo('lorry', 30, 1, CROP);
  chk('Drive69 lorry crop field 0-30<=7.8s (was unreachable, 28.1 top; integrator gear1 cap)',
    f.t > 0 && f.t <= 7.8, `0-30=${f.t.toFixed(2)}s`);
  for (const id of ['truck', 'lorry'] as VehicleId[]) {
    const v = new Vehicle(id); v.x = -38; v.z = -45; v.heading = 0;
    let minK = 99;
    for (let i = 0; i < 60 * 20 && v.z <= -22; i++) {
      v.grade = (heightAt(v.x, v.z + 2.2) - heightAt(v.x, v.z - 2.2)) / 4.4;
      v.surface = surfaceAt(v.x, v.z);
      v.step(dt, IN(1));
      if (i > 60) minK = Math.min(minK, v.speed * 3.6);
    }
    chk(`Drive69 ${id} farm entry from rest crosses bund into crop`,
      v.z > -22 && v.speed * 3.6 >= 18 && minK > 3,
      `z=${v.z.toFixed(1)} kmh=${(v.speed * 3.6).toFixed(1)} minKmh=${minK.toFixed(1)}`);
  }
}

// W+S burnout/donut: lorry parity, truck loose-surface donut
// breaks free, mud/silt still digs slow, tarmac anchors exact.
{
  const lb = new Vehicle('lorry'); let r: any;
  for (let i = 0; i < 600; i++) r = lb.step(dt, BURN(0));
  chk('Drive69 lorry burnout held, spin>=11 (was 9.0)',
    Math.hypot(lb.x, lb.z) <= 2.8 && (r.wheelSpin ?? 0) >= 11
      && r.rpmFrac >= .78,
    `walk=${Math.hypot(lb.x, lb.z).toFixed(2)}m spin=${(r.wheelSpin ?? 0).toFixed(1)}`);
  const ld = donut('lorry');
  chk('Drive69 lorry donut yaw>=48deg/s (was 39.7)',
    ld.yaw >= 48 && Math.abs(ld.v.heading * 57.3) >= 560,
    `yaw=${ld.yaw.toFixed(1)}deg/s heading=${(ld.v.heading * 57.3).toFixed(0)}deg`);
  const tar = donut('truck'), dirt = donut('truck', DIRT),
    crop = donut('truck', CROP), mud = donut('truck', MUD),
    silt = donut('truck', MUD, .3);
  chk('Drive69 truck donut dirt/crop breaks free (was 47.5/34.7)',
    dirt.yaw >= 50 && crop.yaw >= 40 && tar.yaw >= 55,
    `tar=${tar.yaw.toFixed(1)} dirt=${dirt.yaw.toFixed(1)} crop=${crop.yaw.toFixed(1)}deg/s`);
  chk('Drive69 truck donut mud/silt still digs slow (honesty kept)',
    mud.yaw < tar.yaw * .68 && silt.yaw < mud.yaw * .65
      && silt.v.wheelLongSlip[2] > .9,
    `mud=${mud.yaw.toFixed(1)} silt=${silt.yaw.toFixed(1)}deg/s`);
  // S-release launch, lorry: beats its own plain start.
  const launch = new Vehicle('lorry');
  for (let i = 0; i < 180; i++) launch.step(dt, BURN(0));
  let lt = 0;
  for (let i = 0; i < 900 && !lt; i++) { launch.step(dt, IN(1));
    if (launch.speed * 3.6 >= 30) lt = (i + 1) * dt; }
  const plain = runTo('lorry', 30).t;
  chk('Drive69 lorry S-release launch beats plain >=.35s to 30',
    plain - lt >= .35, `launch=${lt.toFixed(2)}s plain=${plain.toFixed(2)}s`);
}

// Canal escape, real geography (drive68 harness): lorry full
// throttle forward AND reverse out of canal centre with torque;
// gentle reverse stays bogged (genuinely stuck stays possible).
{
  const zc = (x: number) => 3 * Math.sin(Math.PI * x / LOOP.a);
  const BX = 30, BZ = zc(BX);
  const real = (id: VehicleId, thr: number, secs = 40) => {
    const v = new Vehicle(id); v.x = BX; v.z = BZ; v.heading = 0;
    const wm = new WaterModel(id), sm = new StallMachine(id);
    let escT = -1;
    for (let i = 0; i < (3 + secs) * 60; i++) {
      const t = i * dt, th = t < 3 ? 0 : thr;
      const sp = SPECS[id], fx = Math.sin(v.heading),
        fz = Math.cos(v.heading), lx = Math.cos(v.heading),
        lz = -Math.sin(v.heading);
      const offs: [number, number][] = [[sp.axleF, sp.track / 2],
        [sp.axleF, -sp.track / 2], [sp.axleR, sp.track / 2],
        [sp.axleR, -sp.track / 2]];
      const out = wm.step(dt, { vx: v.speed, vy: v.vy, drive: th,
        steer: 0, wheelLongSlip: v.wheelLongSlip,
        samples: offs.map(([a, b]) => {
          const x = v.x + fx * a + lx * b, z = v.z + fz * a + lz * b;
          return { water: waterDepthAt(x, z), mud: mudDepthAt(x, z) };
        }) });
      v.extDriveScale = out.driveScale; v.extYawAccel = out.yawAccel;
      v.setWheelLoads(out.loadScale);
      v.setWheelSurfaces(offs.map(([a, b], j) => {
        const s = surfaceAt(v.x + fx * a + lx * b, v.z + fz * a + lz * b);
        return [s.grip * out.gripScale[j], s.roll, s.bump] as
          [number, number, number];
      }));
      const st = sm.update(dt, { depthAtIntake: out.intakeDepth,
        waterDepth: waterDepthAt(v.x, v.z), sinkage: out.sinkage,
        bellyGrounded: out.bellyK > .5, mudDepth: mudDepthAt(v.x, v.z),
        speed: v.speed, throttle: th, steer: 0 });
      wm.sinkage = Math.max(0, wm.sinkage - st.reliefRate * dt);
      v.grade = heightAt(v.x + fx * .5, v.z + fz * .5)
        - heightAt(v.x - fx * .5, v.z - fz * .5);
      if (t >= 3) {
        v.step(dt, { throttle: th * st.driveScale, steer: 0,
          brake: false, handbrake: false });
        const bleed = (out.dragAccel + out.suctionAccel) * dt;
        if (Math.sign(v.speed + bleed) === Math.sign(v.speed))
          v.speed += bleed; else v.speed = 0;
      }
      if (escT < 0 && waterDepthAt(v.x, v.z) <= .02
          && Math.hypot(v.x - BX, v.z - BZ) > 3) escT = t - 3;
      if (escT >= 0) break;
    }
    return { escT, dist: Math.hypot(v.x - BX, v.z - BZ),
      depth: waterDepthAt(v.x, v.z) };
  };
  const fwd = real('lorry', 1, 35), rev = real('lorry', -1, 40);
  chk('Drive69 lorry canal full-throttle escapes fwd + reverse',
    fwd.escT > 0 && fwd.escT < 32 && rev.escT > 0 && rev.escT < 38,
    `fwd=${fwd.escT.toFixed(1)}s rev=${rev.escT.toFixed(1)}s`);
  const gentle = real('lorry', -.5, 25);
  chk('Drive69 lorry canal gentle reverse stays bogged (torque req.)',
    gentle.escT < 0 && gentle.depth > .3,
    `dist=${gentle.dist.toFixed(2)}m depth=${gentle.depth.toFixed(2)}`);
  const tk = real('truck', 1, 30);
  chk('Drive69 truck canal forward escape anchor kept',
    tk.escT > 0 && tk.escT < 28, `fwd=${tk.escT.toFixed(1)}s`);
}

console.log(fail ? `drive69Truck: ${fail} FAIL` : 'drive69Truck: ALL PASS');
if (fail) process.exit(1);
