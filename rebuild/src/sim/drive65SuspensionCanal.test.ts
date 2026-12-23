// Drive65 laneD: per-tyre suspension over rocks + canal/mud escape,
// measured through the real Suspension solver and the real
// Vehicle+WaterModel+StallMachine loop main.ts runs (per-tyre
// surfaces grip*gripScale, extDriveScale, suction/drag bleed
// clamped at zero, throttle*stallScale, grade along heading).
//
// Worst gap fixed here (water.ts bogK): the truck's wet-silt bog
// factor keyed on mud depth alone, so flooded-paddy mud (.08,
// waterDepth 0) read as canal silt and the truck was permanently
// stuck on flat dry field mud at part throttle — stop 3 s, 8 m
// target, thr .3/.45/.7 crept 3.2/1.7/0.8 m in 40 s, only
// full-throttle claw escaped (16.3 s): more throttle, less
// progress. height.ts contracts heavy classes to cross paddy
// rolling. After the wet gate: thr .3/.45/.7/1 escape 8 m in
// 12.5/9.2/9.1/9.2 s; canal times unchanged (truck straight
// full 17.0->16.9 s, pickup diag rock+gentle 13.0 s).
// Run: node --experimental-strip-types src/sim/drive65SuspensionCanal.test.ts
declare const process: any;
import { Suspension } from './suspension.ts';
import { wheelRockBumps } from './rockBump.ts';
import { Vehicle, SPECS, type VehicleId } from './vehicles.ts';
import { WaterModel } from './water.ts';
import { StallMachine } from './stall.ts';
import { heightAt, waterDepthAt, mudDepthAt, surfaceAt, LOOP,
  JOHAD } from '../world/height.ts';

let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};
const DT = 1 / 60;

// --- Per-tyre suspension: one rock under FL only -----------------
// Measured (probe, 2026-12-23): pickup h=.14 @25 travelPk
// [54,8,55,6]mm roll .30deg heave 7mm no contact loss; truck
// h=.20 @30 [96,13,93,10]mm roll .55deg; tractor h=.20 @20
// [70,18,52,7]mm roll 1.27deg (rigid front pivot answers more).
function rockRun(id: VehicleId, h: number, kmh: number) {
  const sp = SPECS[id], speed = kmh / 3.6;
  const susp = new Suspension(sp.suspHz, sp.suspTravel, sp.wheelbase,
    sp.track, sp.axleF, sp.axleR, sp.wheelHz,
    id === 'tractor', id === 'auto');
  const rocks = [{ x: sp.track / 2, z: 8, r: h / .87, y0: 0, y1: h,
    material: 'stone', cls: 'steppable' }];
  let trPk = [0, 0, 0, 0], rollPk = 0, pitchPk = 0, heavePk = 0, noC = 0;
  for (let t = 0; t < 20 / speed + 1; t += DT) {
    const z = speed * t;
    susp.setBumpInput(wheelRockBumps(id, sp, 0, z, 0, () => rocks));
    const pose = susp.step(DT, 0, z, 0, () => 0, 0, 0);
    pose.wheels.forEach((w, i) => {
      trPk[i] = Math.max(trPk[i], w.travel);
      if (t > .3 && !w.contact) noC++;
    });
    rollPk = Math.max(rollPk, Math.abs(pose.roll));
    pitchPk = Math.max(pitchPk, Math.abs(pose.pitch));
    heavePk = Math.max(heavePk, pose.heave);
  }
  return { trPk, rollPk, pitchPk, heavePk, noC };
}
for (const [id, h, kmh, flMin] of [['pickup', .14, 25, .04],
    ['truck', .20, 30, .07], ['tractor', .20, 20, .05]] as const) {
  const r = rockRun(id, h, kmh);
  const mm = (v: number) => Math.round(v * 1000);
  chk(`${id} FL rock h=${h} @${kmh}: FL travel independent, body rolls/pitches, contact kept`,
    r.trPk[0] > flMin && r.trPk[1] < r.trPk[0] * .5
    && r.trPk[3] < r.trPk[0] * .5 && r.rollPk > .003
    && r.pitchPk > .003 && r.heavePk > .004 && r.noC === 0,
    `travelPk=[${r.trPk.map(mm)}]mm roll=${(r.rollPk * 57.3).toFixed(2)}deg `
    + `pitch=${(r.pitchPk * 57.3).toFixed(2)}deg heave=${mm(r.heavePk)}mm noC=${r.noC}`);
}

// --- bogK unit identity: fresh wet silt not yet sheared (lane07), dry field mud does not bog --
for (const [label, s, lo, hi] of [
    ['dry field mud .08', { water: 0, mud: .08 }, .95, 1.01],
    ['wet canal silt .12', { water: .65, mud: .12 }, .85, 1.01], // Drive66 lane07: bogK is sinkage-faded, fresh truck driveScale ~.97 (was .3-.55 mud-presence); suction/claw envelope in canalTorque
    ['dry deep clay .25', { water: 0, mud: .25 }, .3, .55],
    ['ford .22/.03', { water: .22, mud: .03 }, .95, 1.01]] as const) {
  const m = new WaterModel('truck'); let o: any;
  for (let t = 0; t < 4; t += DT)
    o = m.step(DT, { vx: 0, drive: .45, wheelLongSlip: [.3, .3, .3, .3],
      samples: [s, s, s, s] });
  chk(`truck driveScale ${label} in [${lo},${hi}]`,
    o.driveScale >= lo && o.driveScale <= hi,
    `driveScale=${o.driveScale.toFixed(3)}`);
}

// --- Real-vehicle escape loop (main.ts wiring) -------------------
function runReal(id: VehicleId, x0: number, z0: number, heading: number,
    policy: (t: number) => number, secs: number,
    target: (v: Vehicle) => boolean) {
  const v = new Vehicle(id); v.x = x0; v.z = z0; v.heading = heading;
  const wm = new WaterModel(id), sm = new StallMachine(id);
  let maxSink = 0, state = '', tEsc = -1;
  for (let t = 0; t < secs; t += DT) {
    const thr = t < 3 ? 0 : policy(t - 3); // 3 s stopped dwell first
    const sp = SPECS[id], fx = Math.sin(v.heading), fz = Math.cos(v.heading);
    const lx = Math.cos(v.heading), lz = -Math.sin(v.heading);
    const offs: [number, number][] = [[sp.axleF, sp.track / 2],
      [sp.axleF, -sp.track / 2], [sp.axleR, sp.track / 2],
      [sp.axleR, -sp.track / 2]];
    const samples = offs.map(([a, b]) => {
      const x = v.x + fx * a + lx * b, z = v.z + fz * a + lz * b;
      return { water: waterDepthAt(x, z), mud: mudDepthAt(x, z) };
    });
    const out = wm.step(DT, { vx: v.speed, vy: (v as any).vy ?? 0,
      drive: thr, steer: 0, wheelLongSlip: v.wheelLongSlip, samples });
    v.extDriveScale = out.driveScale; v.extYawAccel = out.yawAccel;
    v.setWheelLoads(out.loadScale);
    v.setWheelSurfaces(offs.map(([a, b], i) => {
      const s = surfaceAt(v.x + fx * a + lx * b, v.z + fz * a + lz * b);
      return [s.grip * out.gripScale[i], s.roll, s.bump] as
        [number, number, number];
    }));
    const st = sm.update(DT, { depthAtIntake: out.intakeDepth,
      waterDepth: waterDepthAt(v.x, v.z), sinkage: out.sinkage,
      bellyGrounded: out.bellyK > .5, mudDepth: mudDepthAt(v.x, v.z),
      speed: v.speed, throttle: thr, steer: 0 });
    wm.sinkage = Math.max(0, wm.sinkage - st.reliefRate * DT);
    state = st.state; maxSink = Math.max(maxSink, out.sinkage);
    v.grade = heightAt(v.x + fx * .5, v.z + fz * .5)
      - heightAt(v.x - fx * .5, v.z - fz * .5);
    if (t >= 3) {
      v.step(DT, { throttle: thr * st.driveScale, steer: 0,
        brake: false, handbrake: false });
      const bleed = (out.dragAccel + out.suctionAccel) * DT;
      if (Math.sign(v.speed + bleed) === Math.sign(v.speed))
        v.speed += bleed; else v.speed = 0;
    }
    if (target(v)) { tEsc = t; break; }
  }
  return { tEsc, dist: Math.hypot(v.x - x0, v.z - z0), maxSink, state };
}
const zc = (x: number) => 3 * Math.sin(Math.PI * x / LOOP.a);
const BX = 30, bz = zc(BX);
const rockGentle = (t: number) =>
  t < 4.8 ? (Math.floor(t / .8) % 2 ? -.6 : .6) : .45;

// Regression: truck crosses flat flooded-paddy mud at gentle
// throttle (was stuck at thr .3-.7, only full claw escaped).
for (const thr of [.3, .45]) {
  const r = runReal('truck', -36, 24, Math.PI / 2, () => thr, 30,
    v => v.x >= -28);
  chk(`truck dry field mud thr=${thr} escapes 8m (was stuck 40s)`,
    r.tEsc > 0 && r.tEsc < 20,
    `escT=${r.tEsc.toFixed(1)}s sink=${(r.maxSink * 100).toFixed(0)}cm`);
}
// Canal torque escapes unchanged: truck straight full throttle
// (harsh claw), pickup taught diagonal rock+gentle.
{
  const r = runReal('truck', BX, bz, 0, () => 1, 45, v => v.z >= bz + 5);
  chk('truck canal straight full torque escapes to crest',
    r.tEsc > 0 && r.tEsc < 30,
    `escT=${r.tEsc.toFixed(1)}s sink=${(r.maxSink * 100).toFixed(0)}cm`);
}
{
  const r = runReal('pickup', BX, bz, 1.40, rockGentle, 45,
    v => Math.hypot(v.x - BX, v.z - bz) >= 10);
  chk('pickup canal diagonal rock+gentle escapes 10m',
    r.tEsc > 0 && r.tEsc < 25,
    `escT=${r.tEsc.toFixed(1)}s sink=${(r.maxSink * 100).toFixed(0)}cm`);
}
// Honest stuck stays stuck: johad deep clay (truck full torque)
// and light auto in canal (push/tow territory) do not escape.
{
  const jx = JOHAD.x + .845 * JOHAD.rx, jz = JOHAD.z;
  const r = runReal('truck', jx, jz, 1.40, () => 1, 35,
    v => Math.hypot(v.x - jx, v.z - jz) >= 10);
  chk('truck johad clay stop stays honestly stuck',
    r.tEsc < 0 && r.dist < 6,
    `dist=${r.dist.toFixed(1)}m/35s sink=${(r.maxSink * 100).toFixed(0)}cm state=${r.state}`);
}
{
  const r = runReal('auto', BX, bz, 1.40, rockGentle, 35,
    v => Math.hypot(v.x - BX, v.z - bz) >= 10);
  chk('auto canal stop stays stuck (push/tow class)',
    r.tEsc < 0 && r.dist < 3,
    `dist=${r.dist.toFixed(1)}m/35s sink=${(r.maxSink * 100).toFixed(0)}cm state=${r.state}`);
}
console.log(fail ? `\n${fail} FAIL` : '\nALL PASS');
process.exit(fail ? 1 : 0);
