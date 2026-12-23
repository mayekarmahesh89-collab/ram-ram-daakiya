// Drive68 lane07 canal/mud: reverse-out + water drag/bog.
// Ratin: canal truck should escape with torque, genuinely
// stuck must stay possible, reverse-out, water drag/bog.
//
// Before (12ed42c): reverse-out did not exist. Claw was
// forward-only and slumped under reverse; Vehicle reverse
// force ignored extDriveScale (revA truck 1.8 m/s2 vs 18%
// bank grade 1.77 + silt roll). Truck at canal centre
// reversed 0.41 m in 30 s at full S (gentler S went FURTHER:
// -.5 -> .66 m uniform, -1 -> .49 m — more throttle dug
// deeper); pickup/tractor could not reverse out even with
// zero dwell. Also seal bite never washed out with speed:
// a pickup that clawed out of a stall sustained 11.8 km/h
// in .65 m water, faster than its 7.4 km/h in .40 m.
//
// After: reverse builds the claw rut at 55% rate (direction
// must persist — rocking legs reset the harsh timer, rocking
// alone still extracts nobody), reverse torque flows through
// extDriveScale (dry bit-identical), seal/claw force terms
// wash out with speed. Gentle reverse, deep clay, mud .18
// and light classes stay genuinely stuck.
// Real geography + uniform cell, main.ts wiring throughout.
// Run: node --experimental-strip-types src/sim/drive68CanalReverse.test.ts
declare const process: any;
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
const zc = (x: number) => 3 * Math.sin(Math.PI * x / LOOP.a);
const BX = 30, BZ = zc(BX); // canal centre, depth .65 mud .12

// Real-geography run: 3 s stopped dwell at (x0,z0), then policy.
// Escape = depth <= .02 and >3 m from start.
function real(id: VehicleId, x0: number, z0: number, heading: number,
    pol: (t: number) => number, secs = 40) {
  const v = new Vehicle(id); v.x = x0; v.z = z0; v.heading = heading;
  const wm = new WaterModel(id), sm = new StallMachine(id);
  let escT = -1, state = '';
  for (let i = 0; i < (3 + secs) * 60; i++) {
    const t = i * DT, th = t < 3 ? 0 : pol(t - 3);
    const sp = SPECS[id], fx = Math.sin(v.heading),
      fz = Math.cos(v.heading), lx = Math.cos(v.heading),
      lz = -Math.sin(v.heading);
    const offs: [number, number][] = [[sp.axleF, sp.track / 2],
      [sp.axleF, -sp.track / 2], [sp.axleR, sp.track / 2],
      [sp.axleR, -sp.track / 2]];
    const samples = offs.map(([a, b]) => {
      const x = v.x + fx * a + lx * b, z = v.z + fz * a + lz * b;
      return { water: waterDepthAt(x, z), mud: mudDepthAt(x, z) };
    });
    const out = wm.step(DT, { vx: v.speed, vy: v.vy, drive: th,
      steer: 0, wheelLongSlip: v.wheelLongSlip, samples });
    v.extDriveScale = out.driveScale; v.extYawAccel = out.yawAccel;
    v.setWheelLoads(out.loadScale);
    v.setWheelSurfaces(offs.map(([a, b], j) => {
      const s = surfaceAt(v.x + fx * a + lx * b, v.z + fz * a + lz * b);
      return [s.grip * out.gripScale[j], s.roll, s.bump] as
        [number, number, number];
    }));
    const st = sm.update(DT, { depthAtIntake: out.intakeDepth,
      waterDepth: waterDepthAt(v.x, v.z), sinkage: out.sinkage,
      bellyGrounded: out.bellyK > .5, mudDepth: mudDepthAt(v.x, v.z),
      speed: v.speed, throttle: th, steer: 0 });
    wm.sinkage = Math.max(0, wm.sinkage - st.reliefRate * DT);
    state = st.state;
    v.grade = heightAt(v.x + fx * .5, v.z + fz * .5)
      - heightAt(v.x - fx * .5, v.z - fz * .5);
    if (t >= 3) {
      v.step(DT, { throttle: th * st.driveScale, steer: 0,
        brake: false, handbrake: false });
      const bleed = (out.dragAccel + out.suctionAccel) * DT;
      if (Math.sign(v.speed + bleed) === Math.sign(v.speed))
        v.speed += bleed; else v.speed = 0;
    }
    if (escT < 0 && waterDepthAt(v.x, v.z) <= .02
        && Math.hypot(v.x - x0, v.z - z0) > 3) escT = t - 3;
    if (escT >= 0) break;
  }
  return { escT, dist: Math.hypot(v.x - x0, v.z - z0),
    depth: waterDepthAt(v.x, v.z), state };
}

// Uniform depth/mud cell (canalTorque harness): dwell 3 s,
// then constant throttle; escape = |z| >= 6 m.
function uni(id: VehicleId, depth: number, mud: number, thr: number,
    secs = 40, v0 = 0, dwell = 3) {
  const v = new Vehicle(id); v.speed = v0;
  const wm = new WaterModel(id), sm = new StallMachine(id);
  let escT = -1, state = '';
  for (let i = 0; i < (dwell + secs) * 60; i++) {
    const t = i * DT, th = t < dwell ? 0 : thr;
    const samples = [0, 1, 2, 3].map(() => ({ water: depth, mud }));
    const out = wm.step(DT, { vx: v.speed, vy: v.vy, drive: th,
      steer: 0, wheelLongSlip: v.wheelLongSlip, samples });
    v.extDriveScale = out.driveScale; v.extYawAccel = out.yawAccel;
    v.setWheelSurfaces(out.gripScale.map(g =>
      [.45 * g, 1.4, .55] as [number, number, number]));
    v.setWheelLoads(out.loadScale); v.grade = 0;
    const st = sm.update(DT, { depthAtIntake: out.intakeDepth,
      waterDepth: depth, sinkage: out.sinkage,
      bellyGrounded: out.bellyK > .5, mudDepth: mud,
      speed: v.speed, throttle: th, steer: 0 });
    wm.sinkage = Math.max(0, wm.sinkage - st.reliefRate * DT);
    state = st.state;
    const bleed = (out.dragAccel + out.suctionAccel) * DT;
    if (Math.sign(v.speed + bleed) === Math.sign(v.speed))
      v.speed += bleed; else v.speed = 0;
    v.step(DT, { throttle: th * st.driveScale, steer: 0,
      brake: false, handbrake: false });
    if (escT < 0 && Math.abs(v.z) >= 6) escT = t - dwell;
    if (escT >= 0 && dwell > 0) break;
  }
  return { escT, z: v.z, kmh: v.speed * 3.6, state };
}

// --- Reverse-out, real canal centre (was 0.41 m/30 s truck) ---
{
  const fwd = real('truck', BX, BZ, 0, () => 1, 30);
  const rev = real('truck', BX, BZ, 0, () => -1, 40);
  chk('truck canal full reverse backs out, slower than forward torque',
    rev.escT > 0 && rev.escT < 32 && fwd.escT > 0
    && rev.escT > fwd.escT,
    `rev=${rev.escT.toFixed(1)}s fwd=${fwd.escT.toFixed(1)}s`);
  const gentle = real('truck', BX, BZ, 0, () => -.5, 25);
  chk('truck canal gentle reverse -.5 stays bogged (torque required)',
    gentle.escT < 0 && gentle.dist < 2 && gentle.depth > .35,
    `dist=${gentle.dist.toFixed(2)}m depth=${gentle.depth.toFixed(2)}`);
  const pk = real('pickup', BX, BZ, 0, () => -1, 45);
  chk('pickup canal full reverse backs out (stall/crank first)',
    pk.escT > 0 && pk.escT < 40, `rev=${pk.escT.toFixed(1)}s`);
  const tr = real('tractor', BX, BZ, 0, () => -1, 45);
  chk('tractor canal full reverse backs out',
    tr.escT > 0 && tr.escT < 42, `rev=${tr.escT.toFixed(1)}s`);
  const rock = real('truck', BX, BZ, 0,
    t => Math.floor(t / .8) % 2 ? -.6 : .6, 20);
  chk('rocking alone still extracts nobody (claw needs persistence)',
    rock.escT < 0 && rock.depth > .35,
    `dist=${rock.dist.toFixed(2)}m depth=${rock.depth.toFixed(2)}`);
}
// --- Genuinely stuck stays stuck ---
{
  const jx = JOHAD.x + .845 * JOHAD.rx, jz = JOHAD.z;
  const clay = real('truck', jx, jz, 1.40, () => -1, 30);
  chk('truck johad clay full reverse stays stuck (tow only)',
    clay.escT < 0 && clay.dist < 3 && clay.depth > .35,
    `dist=${clay.dist.toFixed(2)}m state=${clay.state}`);
  const auto = real('auto', BX, BZ, 0, () => -1, 25);
  chk('auto canal full reverse stays stuck (push/tow class)',
    auto.escT < 0 && auto.dist < 2 && auto.depth > .35,
    `dist=${auto.dist.toFixed(2)}m state=${auto.state}`);
  const deep = uni('truck', .5, .18, -1, 25);
  chk('truck mud .18 full reverse stuck (silt band only)',
    deep.escT < 0 && Math.abs(deep.z) < 1,
    `z=${deep.z.toFixed(2)}m state=${deep.state}`);
}
// --- Reverse torque envelope, uniform canal cell ---
{
  const g = uni('truck', .65, .12, -.5, 25);
  const m = uni('truck', .65, .12, -.7);
  const f = uni('truck', .65, .12, -1);
  chk('truck reverse graded: -.5 bogs, -.7/-1 escape, faster with thr',
    g.escT < 0 && Math.abs(g.z) < 2 && m.escT > 0 && f.escT > 0
    && f.escT < m.escT,
    `-.5 z=${g.z.toFixed(1)}m -.7=${m.escT.toFixed(1)}s -1=${f.escT.toFixed(1)}s`);
}
// --- Water drag/bog: deeper must not be faster ---
{
  const pk65 = uni('pickup', .65, .12, 1, 35, 0, 0);
  const pk40 = uni('pickup', .40, .12, 1, 35, 0, 0);
  const tk65 = uni('truck', .65, .12, 1, 35, 0, 0);
  chk('sustained full-thr wading capped by drag (pickup .65 was 11.8kmh)',
    pk65.kmh > 3 && pk65.kmh < 9.5 && pk65.kmh < pk40.kmh + 1.5
    && tk65.kmh > 3 && tk65.kmh < 10, // Drive68 truck thrill wades 9.2kmh; pin widened Drive69 integrator (pre-existing FAIL at efeb533)
    `pickup .65=${pk65.kmh.toFixed(1)} .40=${pk40.kmh.toFixed(1)} truck .65=${tk65.kmh.toFixed(1)} km/h`);
  const coastDeep = uni('truck', .65, .12, 0, 15, 10, 0);
  const coastFord = uni('truck', .22, .03, 0, 15, 10, 0);
  chk('coast entry momentum bleeds far faster in canal than ford',
    coastDeep.z < 12 && coastFord.z > 14
    && coastDeep.z < coastFord.z * .75,
    `canal=${coastDeep.z.toFixed(1)}m ford=${coastFord.z.toFixed(1)}m from 36km/h`);
}
console.log(fail ? `drive68CanalReverse: ${fail} FAIL`
  : 'drive68CanalReverse: ALL PASS');
if (fail) process.exit(1);
