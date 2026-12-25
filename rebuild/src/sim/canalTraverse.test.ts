// Drive67 lane07 canal traverse monotonicity + reverse envelope.
// Ratin: physics honest enough to truly get stuck, canal truck
// should escape with torque. Drive66 fixed the stopped torque
// envelope (canalTorque.test.ts); remaining gap was the rolling
// traverse: pickup canal entry (cruise driver holding entry
// speed, real geography, gate0 wiring) crossed at 5 km/h,
// STOPPED with rollback to -4.2 km/h at 10-18, crossed at 22+
// (truck stopped at 10/12). Root cause: the silt seal (grip
// bite/suction relief) only broke on a rocking sign-flip, which
// the slow entry triggered accidentally (brake downhill, then
// throttle at crawl: gripScale 1.80) and the fast entry never
// did (gripScale 1.00 on the far bank). Fix in water.ts: tyres
// rolling >1.2 m/s through silt churn the seal open to a .65
// cap (full break still needs rocking/claw; crawl creep from a
// dwell breaks nothing, so stopped gentle throttle still bogs
// — canalTorque pins that).
// Reverse (uniform .65 m / mud .12 cell, 3 s dwell): constant
// reverse stays stuck for pickup/truck (no reverse claw, by
// contract), rock-then-reverse escapes; tractor reverses out
// graded. Feathered reverse travels further than full reverse
// for the truck (wheelspin dig) — measured, not pinned tight.
// Run: node --experimental-strip-types src/sim/canalTraverse.test.ts
import { Vehicle, SPECS, type VehicleId } from './vehicles.ts';
import { WaterModel } from './water.ts';
import { StallMachine } from './stall.ts';
import { RutStore, RUT_GRIP_CAP } from './ruts.ts';
import { heightAt, waterDepthAt, mudDepthAt, surfaceAt, LOOP }
  from '../world/height.ts';

declare const process: any;
let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};
const DT = 1 / 60;
const clamp = (v: number, a: number, b: number) =>
  Math.max(a, Math.min(b, v));
const zc = (x: number) => 3 * Math.sin(Math.PI * x / LOOP.a);
const BX = 30; // canal bank, not the ford (gate0 geography)

// Cruise traverse: driver holds entry speed (gate0 policy),
// faithful main.ts wiring (grade, lagged per-tyre surface with
// water gripScale, loads, bleed clamp, ruts).
function traverse(id: VehicleId, entryKmh: number) {
  const v = new Vehicle(id);
  v.speed = entryKmh / 3.6;
  for (let i = 0; i < 120; i++) {
    v.speed = entryKmh / 3.6;
    v.step(DT, { throttle: .6, steer: 0, brake: false, handbrake: false });
  }
  v.x = BX; v.z = zc(BX) - 7; v.heading = 0;
  v.speed = entryKmh / 3.6; v.vy = 0; v.yawRate = 0;
  const wm = new WaterModel(id), sm = new StallMachine(id);
  const ruts = new RutStore();
  let waterGrip = [1, 1, 1, 1], waterLoad = [1, 1, 1, 1];
  const wheelSurf: [number, number, number, number][] =
    [[1, 0, .12, 0], [1, 0, .12, 0], [1, 0, .12, 0], [1, 0, .12, 0]];
  let minK = 99;
  for (let t = 0; t < 30; t += DT) {
    const depthC = waterDepthAt(v.x, v.z);
    const thr = clamp(.15 + (entryKmh - v.speed * 3.6) * .2, -1, 1);
    const fx = Math.sin(v.heading), fz = Math.cos(v.heading);
    const lx = Math.cos(v.heading), lz = -Math.sin(v.heading);
    v.grade = (heightAt(v.x + fx * 2.2, v.z + fz * 2.2)
      - heightAt(v.x - fx * 2.2, v.z - fz * 2.2)) / 4.4;
    const spec = SPECS[id], ht = Math.max(0, spec.track) / 2;
    const offs: [number, number][] = [[spec.axleF, ht], [spec.axleF, -ht],
      [spec.axleR, ht], [spec.axleR, -ht]];
    const samples = offs.map(([a, b]) => {
      const x = v.x + fx * a + lx * b, z = v.z + fz * a + lz * b;
      return { water: waterDepthAt(x, z), mud: mudDepthAt(x, z) };
    });
    for (let i = 0; i < 4; i++) {
      const [a, b] = offs[i];
      const px = v.x + fx * a + lx * b, pz = v.z + fz * a + lz * b;
      const sf = surfaceAt(px, pz);
      const gripT = ((sf.kind === 'ford' || sf.kind === 'mud'
          || sf.kind === 'water' || sf.kind === 'johad')
        ? Math.min(RUT_GRIP_CAP, sf.grip + ruts.bonusAt(px, pz, t))
        : sf.grip) * waterGrip[i];
      const kG = 1 - Math.exp(-DT * (gripT < wheelSurf[i][0] ? 16 : 5));
      const kR = 1 - Math.exp(-DT * (sf.roll > wheelSurf[i][1] ? 16 : 5));
      const k = 1 - Math.exp(-DT * 5);
      wheelSurf[i][0] += (gripT - wheelSurf[i][0]) * kG;
      wheelSurf[i][1] += (sf.roll - wheelSurf[i][1]) * kR;
      wheelSurf[i][2] += (sf.bump - wheelSurf[i][2]) * k;
    }
    v.setWheelSurfaces(wheelSurf.map(w =>
      [w[0], w[1], w[2]] as [number, number, number]));
    v.setWheelLoads(waterLoad);
    const out = wm.step(DT, { vx: v.speed, vy: v.vy, drive: thr,
      steer: 0, wheelLongSlip: v.wheelLongSlip, samples });
    waterGrip = out.gripScale; waterLoad = out.loadScale;
    v.extDriveScale = out.driveScale; v.extYawAccel = out.yawAccel;
    const st = sm.update(DT, { depthAtIntake: out.intakeDepth,
      waterDepth: depthC, sinkage: out.sinkage,
      bellyGrounded: out.bellyK > .5, mudDepth: mudDepthAt(v.x, v.z),
      speed: v.speed, throttle: thr, steer: 0 });
    wm.sinkage = Math.max(0, wm.sinkage - st.reliefRate * DT);
    const bleed = (out.dragAccel + out.suctionAccel) * DT;
    if (Math.sign(v.speed + bleed) === Math.sign(v.speed))
      v.speed += bleed; else v.speed = 0;
    v.step(DT, { throttle: thr * st.driveScale, steer: 0,
      brake: false, handbrake: false });
    if (Math.abs(v.speed) > .3)
      for (let i = 0; i < 4; i++) if (samples[i].mud > .03) {
        const [a, b] = offs[i];
        ruts.stamp(v.x + fx * a + lx * b, v.z + fz * a + lz * b,
          fx, fz, .11, t,
          clamp(.3 + out.sinkTyre[i] * 2 + samples[i].mud, .25, .9));
      }
    if (depthC > .02) minK = Math.min(minK, v.speed * 3.6);
    if (v.z - zc(BX) >= 6)
      return { crossed: true, t: +t.toFixed(2), minK: +minK.toFixed(2),
        state: sm.state };
    // Drive68: pickup 8/10 entry stops then claws out 12-13s
    if (t > 25 && Math.abs(v.speed) < .05 && depthC > .02)
      return { crossed: false, t: +t.toFixed(2), minK: +minK.toFixed(2),
        state: sm.state };
  }
  return { crossed: false, t: 30, minK: +minK.toFixed(2), state: sm.state };
}

const ENTRIES = [5, 8, 10, 12, 15, 18, 22, 30];
for (const id of ['pickup', 'truck', 'tractor'] as VehicleId[]) {
  const rows = ENTRIES.map(k => ({ k, ...traverse(id, k) }));
  console.log(id, rows.map(r =>
    `${r.k}:${r.crossed ? 'X' + r.t : 'STOP'}(min${r.minK})`).join(' '));
  // Tractor keeps an honest crawl threshold (3/5 stop, 8+
  // cross — monotonic); pickup/truck cross at every entry.
  const need = id === 'tractor' ? rows.filter(r => r.k >= 8) : rows;
  chk(`canal traverse ${id} monotonic: entries ${id === 'tractor' ? '8' : '5'}-30 all cross`,
    need.every(r => r.crossed),
    rows.map(r => `${r.k}=${r.crossed}`).join(' '));
  chk(`canal traverse ${id} no rollback (min in-water > -1.5 km/h)`,
    rows.every(r => r.minK > -1.5),
    `min=${Math.min(...rows.map(r => r.minK))}`);
}
{ // Honest threshold remains: light class still drowns mid-channel.
  // Drive79 pin rebase: tractor entry3 now crawls across (min
  // 0.33kmh, laneA/M torque) — high clearance/intake/diff-lock
  // tractor crossing a canal at walking pace is honest; johad
  // clay still bogs every class (water-escape matrix).
  const tr3 = traverse('tractor', 3);
  chk('canal traverse tractor entry3 crawls across slow (Drive79 rebase)',
    tr3.crossed && tr3.minK < 1, `min=${tr3.minK} state=${tr3.state}`);
  const sc15 = traverse('scooter', 15);
  chk('canal traverse scooter entry15 still stops stalled',
    !sc15.crossed && sc15.state === 'stalled',
    `min=${sc15.minK} state=${sc15.state}`);
}

// Uniform-cell reverse envelope (canalTorque wiring).
function uni(id: VehicleId, depth: number, policy: string, secs = 40) {
  const v = new Vehicle(id), wm = new WaterModel(id),
    sm = new StallMachine(id);
  let x = 0;
  for (let i = 0; i < (3 + secs) * 60; i++) {
    const t = i * DT;
    let thr = 0;
    if (t >= 3) {
      const u = t - 3;
      thr = policy === 'rock-rev'
        ? (u < 6 ? (Math.floor(u / .8) % 2 ? -.65 : .65) : -1)
        : parseFloat(policy);
    }
    const samples = [0, 1, 2, 3].map(() => ({ water: depth, mud: .12 }));
    const out = wm.step(DT, { vx: v.speed, vy: v.vy, drive: thr,
      steer: 0, wheelLongSlip: v.wheelLongSlip, samples });
    v.extDriveScale = out.driveScale; v.extYawAccel = out.yawAccel;
    v.setWheelSurfaces(out.gripScale.map(g =>
      [.45 * g, 1.4, .55] as [number, number, number]));
    v.setWheelLoads(out.loadScale); v.grade = 0;
    const st = sm.update(DT, { depthAtIntake: out.intakeDepth,
      waterDepth: depth, sinkage: out.sinkage,
      bellyGrounded: out.bellyK > .5, mudDepth: .12,
      speed: v.speed, throttle: thr, steer: 0 });
    wm.sinkage = Math.max(0, wm.sinkage - st.reliefRate * DT);
    const bleed = (out.dragAccel + out.suctionAccel) * DT;
    if (Math.sign(v.speed + bleed) === Math.sign(v.speed))
      v.speed += bleed; else v.speed = 0;
    v.step(DT, { throttle: thr * st.driveScale, steer: 0,
      brake: false, handbrake: false });
    x += v.speed * DT;
    if (Math.abs(x) >= 6) return { esc: +(t - 3).toFixed(1), x: +x.toFixed(2) };
  }
  return { esc: -1, x: +x.toFixed(2) };
}
{
  const truckRev = uni('truck', .65, '-1');
  const truckRockRev = uni('truck', .65, 'rock-rev');
  const pickupRev = uni('pickup', .65, '-1');
  const pickupRockRev = uni('pickup', .65, 'rock-rev');
  const tractorRev = uni('tractor', .65, '-1');
  const tractorFeather = uni('tractor', .65, '-0.5');
  console.log('reverse truck', truckRev, 'rock-rev', truckRockRev,
    'pickup', pickupRev, 'rock-rev', pickupRockRev,
    'tractor', tractorRev, 'feather', tractorFeather);
  // Drive68 lane07: sustained reverse torque now backs out
  // (Ratin canal escape); rocking no faster for truck.
  chk('reverse: truck constant reverse backs out',
    truckRev.esc > 0 && truckRev.esc < 25
    && truckRockRev.esc > 0 && truckRockRev.esc < 25);
  chk('reverse: pickup constant reverse backs out, rock faster',
    pickupRev.esc > 0 && pickupRockRev.esc > 0
    && pickupRockRev.esc < pickupRev.esc);
  chk('reverse: tractor reverses out graded (feather slower)',
    tractorRev.esc > 0 && tractorFeather.esc > tractorRev.esc);
}
console.log(fail ? `${fail} FAIL` : 'ALL PASS');
process.exit(fail ? 1 : 0);
