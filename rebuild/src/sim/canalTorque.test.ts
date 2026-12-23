// Drive66 lane07 canal torque envelope. Ratin: canal truck
// should escape with torque; genuinely stuck in mud/water must
// stay possible. Faithful main.ts wiring (Vehicle + WaterModel
// + StallMachine, bleed clamp, extDriveScale, per-tyre grip
// .45*gripScale, loads=loadScale) on a uniform depth/mud cell:
// dwell 3 s stopped, then constant throttle, escape = 6 m.
// Uniform cell is harsher than the real canal (depth/mud never
// shallow toward a bank); gate0-water-brake owns real geography.
//
// Before (93e66d3): truck thr .85 moved 0.4 m in 40 s at every
// depth .20-.65 (binary claw: drive>.85, >9 s dead, then grip
// x5/drive x4.55, 5.5 m/s2 launch, 22 km/h sustained in .65 m);
// 3 s dwell sank it 14.6 cm and stalled it at canal depth;
// pickup at depth=intake never restarted on sustained torque.
// After: graded envelope below (measured, bounds loose).
// Run: node --experimental-strip-types src/sim/canalTorque.test.ts
import { Vehicle, type VehicleId } from './vehicles.ts';
import { WaterModel } from './water.ts';
import { StallMachine } from './stall.ts';

declare const process: any;
let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};
const DT = 1 / 60;
function run(id: VehicleId, depth: number, mud: number, thr: number,
    grade = 0, secs = 40) {
  const v = new Vehicle(id), wm = new WaterModel(id),
    sm = new StallMachine(id);
  let tEsc = -1, maxDrive = 0, maxGrip = 0, state = '';
  for (let i = 0; i < (3 + secs) * 60; i++) {
    const t = i * DT, th = t < 3 ? 0 : thr;
    const samples = [0, 1, 2, 3].map(() => ({ water: depth, mud }));
    const out = wm.step(DT, { vx: v.speed, vy: v.vy, drive: th,
      steer: 0, wheelLongSlip: v.wheelLongSlip, samples });
    v.extDriveScale = out.driveScale; v.extYawAccel = out.yawAccel;
    v.setWheelSurfaces(out.gripScale.map(g =>
      [.45 * g, 1.4, .55] as [number, number, number]));
    v.setWheelLoads(out.loadScale); v.grade = grade;
    const st = sm.update(DT, { depthAtIntake: out.intakeDepth,
      waterDepth: depth, sinkage: out.sinkage,
      bellyGrounded: out.bellyK > .5, mudDepth: mud,
      speed: v.speed, throttle: th, steer: 0 });
    wm.sinkage = Math.max(0, wm.sinkage - st.reliefRate * DT);
    const bleed = (out.dragAccel + out.suctionAccel) * DT;
    if (Math.sign(v.speed + bleed) === Math.sign(v.speed))
      v.speed += bleed; else v.speed = 0;
    v.step(DT, { throttle: th * st.driveScale, steer: 0,
      brake: false, handbrake: false });
    maxDrive = Math.max(maxDrive, out.driveScale);
    maxGrip = Math.max(maxGrip, ...out.gripScale); state = st.state;
    if (v.z >= 6) { tEsc = t - 3; break; }
  }
  return { esc: tEsc >= 0, tEsc, dist: v.z, state, maxDrive, maxGrip };
}

// Truck torque envelope at canal depth: gentle bogs, torque
// grades out (measured .5 stuck .4m, .7 10.8s, .85 9.0s, 1 8.2s).
{
  const g = run('truck', .65, .12, .5, 0, 25);
  const m = run('truck', .65, .12, .7);
  const h = run('truck', .65, .12, .85);
  const f = run('truck', .65, .12, 1);
  chk('truck canal gentle thr.5 bogs (skill/torque required)',
    !g.esc && g.dist < 2, `dist=${g.dist.toFixed(1)}m`);
  chk('truck canal torque graded: .7/.85/1 escape, faster with thr',
    m.esc && h.esc && f.esc && f.tEsc < h.tEsc && h.tEsc < m.tEsc
    && f.tEsc < 14,
    `.7=${m.tEsc.toFixed(1)}s .85=${h.tEsc.toFixed(1)}s 1=${f.tEsc.toFixed(1)}s`);
  chk('truck claw multipliers capped (was drive 4.55/grip 5)',
    f.maxDrive < 2.6 && f.maxGrip < 2.7,
    `drive=${f.maxDrive.toFixed(2)} grip=${f.maxGrip.toFixed(2)}`);
  const shallow = run('truck', .2, .12, .85);
  chk('truck ankle-deep silt thr.85 escapes (was 0.4m/40s)',
    shallow.esc && shallow.tEsc < 14, `${shallow.tEsc.toFixed(1)}s`);
}
// Depth envelope: depth=intake is harsh-eventual on sustained
// torque (claw clears sinkage, crank, torque out ~20s);
// depth beyond intake+band stays tow-only.
{
  const pk = run('pickup', .65, .12, 1);
  chk('pickup depth=intake full torque eventual escape',
    pk.esc && pk.tEsc > 12 && pk.tEsc < 35, `${pk.tEsc.toFixed(1)}s`);
  const deep = run('pickup', .8, .12, 1, 0, 25);
  chk('pickup depth>intake+band stays stuck (tow only)',
    !deep.esc && deep.dist < 1 && deep.state === 'stalled',
    `dist=${deep.dist.toFixed(1)}m state=${deep.state}`);
  const tr = run('truck', .8, .12, .5, 0, 25);
  chk('truck depth=intake gentle stays stuck', !tr.esc,
    `dist=${tr.dist.toFixed(1)}m state=${tr.state}`);
}
// Slope envelope in canal silt: torque climbs .2 grade,
// .3 constant grade in .65m water is genuinely stuck
// (real bank face is ~1.5m of .08 mud, gate0 owns that).
{
  const g2 = run('truck', .65, .12, 1, .2);
  const g3 = run('truck', .65, .12, 1, .3, 25);
  chk('truck canal grade.2 full torque climbs out',
    g2.esc && g2.tEsc < 18, `${g2.tEsc.toFixed(1)}s`);
  chk('truck canal grade.3 constant stays stuck', !g3.esc,
    `dist=${g3.dist.toFixed(1)}m`);
}
// Mud envelope: canal silt escapable, deep mud/clay genuinely
// stuck even at full torque (belly), ford gravel easy.
{
  const silt = run('truck', .5, .12, 1);
  const deep = run('truck', .5, .18, 1, 0, 25);
  const clay = run('truck', .5, .25, 1, 0, 25);
  chk('truck silt escapable, mud.18/clay.25 stuck at full thr',
    silt.esc && !deep.esc && !clay.esc && clay.state === 'stuck',
    `silt=${silt.tEsc.toFixed(1)}s deep=${deep.dist.toFixed(1)}m clay=${clay.dist.toFixed(1)}m/${clay.state}`);
  const pk = run('pickup', .5, .12, .5);
  chk('pickup silt thr.5 escapes (feathering works)',
    pk.esc && pk.tEsc < 12, `${pk.tEsc.toFixed(1)}s`);
}
console.log(fail ? `canalTorque: ${fail} FAIL` : 'canalTorque: ALL PASS');
if (fail) process.exit(1);
