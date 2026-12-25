// Drive35 Gate0 contract probe: ford/water-stall + loaded braking.
//
// Water half drives the REAL Vehicle + WaterModel + StallMachine on
// REAL heightAt/waterDepthAt/mudDepthAt/surfaceAt geography, wired
// the way main.ts wires them (grade sample, per-tyre surface with
// lagged water gripScale, stepWaterStall bleed, throttle*driveScale,
// extDriveScale/extYawAccel, wheel loads = water loadScale).
// Omissions vs main: suspension pose loads (static 1 x water
// scale) and world collision resolve. Rut bonus IS modelled.
//
// Braking half: tarmac (default surface), cold brakes unless the
// repeat-stop fade probe says otherwise, S pedal (throttle -1) and
// Shift emergency (brake true), empty vs class cargo load.
// Run: node --experimental-strip-types src/sim/gate0-water-brake.test.ts
import { Vehicle, SPECS, KERB_KG, type VehicleId } from './vehicles.ts';
import { WaterModel, WADE } from './water.ts';
import { StallMachine, WADING } from './stall.ts';
import { pushCreep, towStep, footingFactor, ROPE_LEN } from './recovery.ts';
import { RutStore, RUT_GRIP_CAP } from './ruts.ts';
import { heightAt, waterDepthAt, mudDepthAt, surfaceAt, LOOP,
  FORD_X, JOHAD } from '../world/height.ts';

declare const process: any;
let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};
const DT = 1 / 60;
const IDS: VehicleId[] = ['cycle', 'scooter', 'auto', 'pickup',
  'tractor', 'truck'];
const clamp = (v: number, a: number, b: number) =>
  Math.max(a, Math.min(b, v));
const f2 = (v: number) => +v.toFixed(2);
const f3 = (v: number) => +v.toFixed(3);

// ---------------------------------------------------------------- water
type Scenario = 'ford' | 'canal' | 'johad';
const zc = (x: number) => 3 * Math.sin(Math.PI * x / LOOP.a);
const BX = 30;                       // canal bank, not the ford
const JX = JOHAD.x + .845 * JOHAD.rx; // johad clay point, depth ~.40
// s = metres along travel direction from channel/clay centre.
function place(id: VehicleId, sc: Scenario, s: number, kmh: number) {
  const v = new Vehicle(id);
  // Warm up gear/rpm/pedal at the entry speed (speed pinned), then
  // teleport to the approach: entry state, not a cold gearbox.
  v.speed = kmh / 3.6;
  for (let i = 0; i < 120; i++) {
    v.speed = kmh / 3.6;
    v.step(DT, { throttle: .6, steer: 0, brake: false, handbrake: false });
  }
  if (sc === 'ford') { v.x = FORD_X; v.z = zc(FORD_X) + s; v.heading = 0; }
  if (sc === 'canal') { v.x = BX; v.z = zc(BX) + s; v.heading = 0; }
  if (sc === 'johad') { v.x = JX - s; v.z = JOHAD.z; v.heading = -Math.PI / 2; }
  v.speed = kmh / 3.6; v.vy = 0; v.yawRate = 0;
  return v;
}
const sOf = (v: Vehicle, sc: Scenario) =>
  sc === 'ford' ? v.z - zc(FORD_X)
  : sc === 'canal' ? v.z - zc(BX) : JX - v.x;

interface WaterRun {
  id: VehicleId; sc: Scenario; entryKmh: number; mode: string;
  entryAtWaterKmh: number | null; outcome: string; t: number;
  sFinal: number; maxDepth: number; maxIntake: number; maxSinkCm: number;
  minKmhInWater: number | null; states: string[];
  stallAt: string | null; stallKmh: number | null;
  finalState: string; finalKmh: number;
  pushMs: number; push2Ms: number; towAccel: number;
  attemptS: number; // phase-2 start -> outcome (escape attempt)
  finalSinkCm: number; finalDepth: number;
}
function runWater(id: VehicleId, sc: Scenario, entryKmh: number,
    mode: 'traverse' | 'stop-recover-fwd' | 'stop-recover-switch'
    | 'placed-stop-switch' | 'centre-straight' | 'centre-reverse'
    | 'centre-rock',
    opts: { exitThr?: number; want?: number } = {}): WaterRun {
  const placed = mode === 'placed-stop-switch';
  const s0 = placed ? 0 : sc === 'johad' ? -4 : -7;
  const v = place(id, sc, s0, entryKmh);
  if (placed) v.speed = 0; // already stopped at the clay point:
  // driving in, no class can actually stop there (see report)
  const wm = new WaterModel(id), sm = new StallMachine(id);
  const ruts = new RutStore();
  let waterGrip = [1, 1, 1, 1], waterLoad = [1, 1, 1, 1];
  const wheelSurf: [number, number, number, number][] =
    [[1, 0, .12, 0], [1, 0, .12, 0], [1, 0, .12, 0], [1, 0, .12, 0]];
  let phase = placed ? 1 : 0, phaseT = placed ? -1 : 0, t = 0,
    attemptStart = -1,
    rocks = 0, stallState = 'running';
  // Drive37 3-point-turn driver state (switch modes only).
  let legDir = 1, legS = 0, legT = 0, stallT = 0, turnFrom = 0;
  const switchMode = mode === 'stop-recover-switch' || placed;
  let entryAtWaterKmh: number | null = null, maxDepth = 0,
    maxIntake = 0, maxSink = 0, minKmhInWater: number | null = null;
  const states: string[] = []; let stallAt: string | null = null;
  let stallKmh: number | null = null;
  let outcome = 'timeout';
  const goalS = sc === 'johad' ? 16 : 6; // johad: far (west) shore
  for (t = 0; t < 90; t += DT) {
    const s = sOf(v, sc), depthC = waterDepthAt(v.x, v.z);
    // --- driver policy ---
    let thr = 0, steer = 0, brake = false, handbrake = false;
    // Driver holds the entry speed on approach (brakes downhill).
    const targetKmh = mode === 'traverse' ? entryKmh
      : Math.min(entryKmh, 6, Math.max(0, -s * 2.5)); // crawl, brake early
    const cruise = clamp(.15 + (targetKmh - v.speed * 3.6) * .2, -1, 1);
    if (mode === 'traverse') thr = cruise;
    else if (phase === 0) { thr = cruise;
      if (s >= -.3) { phase = 1; phaseT = -1; } }
    else if (phase === 1) { // brake to a stop, dwell 3 s stopped
      if (Math.abs(v.speed) > .08) { thr = -1; brake = true; }
      else { thr = 0; brake = true; handbrake = true;
        if (phaseT < 0) phaseT = t; }
      if (phaseT >= 0 && t - phaseT >= 3) { phase = 2; phaseT = t;
        attemptStart = t;
        legDir = 1; legS = s; legT = t; turnFrom = v.heading; }
    } else if (phase === 2 && switchMode) {
      // Drive37 skill: real 3-point turn in the channel. Long
      // legs (flip on 1.1m travel / stall / 3.5s), steer flips
      // with direction so yaw accumulates the same way on both
      // legs (fwd+steer+ and rev+steer- both yaw+; Drive36 had
      // the sign backwards and 0.8s legs travelled ~0.3m, so
      // heading never left the bank fall line). Turn ~66deg
      // before traversing: grade along heading then falls
      // inside drive cap. Johad clay: same skill, seal/bite
      // are silt-gated off, so it must still stick.
      thr = legDir * .7; steer = legDir > 0 ? 1 : -1;
      if (Math.abs(v.speed) < .12) stallT += DT; else stallT = 0;
      if ((Math.abs(s - legS) > 1.1 || stallT > .6 || t - legT > 3.5)
          && t - legT > .5) { legDir *= -1; legS = s; legT = t; stallT = 0; }
      if (v.heading - turnFrom >= 1.15 || t - phaseT > 30) {
        phase = 3; phaseT = t; rocks++; }
    } else if (phase === 2 && mode === 'centre-rock') {
      // Drive44 w06: rocking alone (fwd/rev .8 s legs, steer with
      // direction, no 3-point turn) from a centre stop. Relief
      // may restart the pickup; extraction is the diagonal's job.
      const rt = t - phaseT;
      thr = Math.floor(rt / .8) % 2 ? -.65 : .65;
      steer = thr < 0 ? -1 : 1;
    } else if (phase === 2 && (mode === 'centre-straight'
        || mode === 'centre-reverse')) {
      // Drive43 w07: after the 3 s centre stop, hold FULL throttle
      // straight at the far bank / full reverse back at the near
      // bank, no steering, no rocking — the two naive escapes a
      // player tries first. Light classes must stay stuck in both
      // (drowned intake / pedal-bog), not just under the skilled
      // switchback driver above.
      thr = mode === 'centre-straight' ? 1 : -1; steer = 0;
    } else if (phase === 2) { // ford fwd: rock 6 s, drive out
      const rt = t - phaseT;
      thr = Math.floor(rt / .8) % 2 ? -.65 : .65;
      steer = thr < 0 ? -1 : 1;
      if (rt >= 6) { phase = 3; phaseT = t; rocks++; }
    } else if (mode === 'stop-recover-fwd') { thr = .7; steer = 0; }
    else { // switchback traverse-out at ~80 deg to the fall line
      // (straight up a 59% bank is grade-impossible for every
      // class; traversing is the skill the contract credits).
      const want = opts.want ?? 1.40; // mostly +x, slight +z/east-out
      let dh = want - v.heading;
      dh = ((dh + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      steer = clamp(dh * 2.2, -1, 1);
      // Full throttle only at creep on the bank shoulder.
      thr = opts.exitThr ?? (Math.abs(v.speed) < .5 ? 1 : .6);
      // Skill loop: if the exit bogs/stalls, rock again (relief
      // only flows while rocking) instead of holding full race.
      if (rocks < 6 && t - phaseT > 4 && Math.abs(v.speed) < .25) {
        phase = 2; phaseT = t; legDir = 1; legS = s; legT = t;
        turnFrom = v.heading; }
    }
    // --- main.ts wiring ---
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
    for (let i = 0; i < 4; i++) { // updateSurface, lagged grip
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
    const out = wm.step(DT, { vx: v.speed, vy: v.vy, drive: thr, steer,
      wheelLongSlip: v.wheelLongSlip, samples });
    waterGrip = out.gripScale; waterLoad = out.loadScale;
    v.extDriveScale = out.driveScale; v.extYawAccel = out.yawAccel;
    const st = sm.update(DT, { depthAtIntake: out.intakeDepth,
      waterDepth: depthC, sinkage: out.sinkage,
      bellyGrounded: out.bellyK > .5, mudDepth: mudDepthAt(v.x, v.z),
      speed: v.speed, throttle: thr, steer });
    wm.sinkage = Math.max(0, wm.sinkage - st.reliefRate * DT);
    stallState = st.state;
    if (!states.includes(st.state)) states.push(st.state);
    if (st.events.includes('stalled') && !stallAt) {
      stallKmh = f2(v.speed * 3.6);
      stallAt = `t=${t.toFixed(1)}s s=${s.toFixed(1)}m depth=${depthC.toFixed(2)}m `
        + `intake=${out.intakeDepth.toFixed(2)}m v=${(v.speed * 3.6).toFixed(1)}kmh`; }
    const bleed = (out.dragAccel + out.suctionAccel) * DT;
    // Drive42 shipped clamp (main.ts stepWaterStall): bleed is
    // pure resistance and never reverses the gaadi, throttle or
    // not. This harness kept the old |thr| exception until
    // Drive43 w07 — align it so centre-stop evidence is the
    // shipped path, not a near copy.
    if (Math.sign(v.speed + bleed) === Math.sign(v.speed))
      v.speed += bleed; else v.speed = 0;
    v.step(DT, { throttle: thr * st.driveScale, steer, brake,
      handbrake });
    if (Math.abs(v.speed) > .3) // main stamps ruts in mud
      for (let i = 0; i < 4; i++) if (samples[i].mud > .03) {
        const [a, b] = offs[i];
        ruts.stamp(v.x + fx * a + lx * b, v.z + fz * a + lz * b,
          fx, fz, .11, t,
          clamp(.3 + out.sinkTyre[i] * 2 + samples[i].mud, .25, .9));
      }
    // --- bookkeeping ---
    if (entryAtWaterKmh === null && depthC > .02)
      entryAtWaterKmh = v.speed * 3.6;
    if (depthC > .02)
      minKmhInWater = Math.min(minKmhInWater ?? 1e9, v.speed * 3.6);
    maxDepth = Math.max(maxDepth, depthC);
    maxIntake = Math.max(maxIntake, out.intakeDepth);
    maxSink = Math.max(maxSink, out.sinkage);
    const sNow = sOf(v, sc);
    if (mode !== 'stop-recover-switch' && sNow >= goalS) {
      outcome = 'crossed'; break; }
    if (mode === 'centre-reverse' && phase === 2 && sNow <= -goalS) {
      outcome = 'crossed-back'; break; }
    // Centre-reverse/rock get a bounded 20 s full-throttle
    // attempt after the dwell; centre-straight gets 70 s
    // (Drive58 w06 harsh eventual torque: truck needs ~18 s of
    // sustained full throttle; light classes must still be
    // stuck at 70 s, honestly drowned). In channel then = stuck.
    if ((mode === 'centre-straight' || mode === 'centre-reverse'
      || mode === 'centre-rock')
      && phase === 2 && t - phaseT > (mode === 'centre-straight' ? 70 : 20)) {
      outcome = depthC > .02 ? 'stuck' : 'escaped-channel'; break; }
    if ((mode === 'stop-recover-switch' || placed) && phase === 3
        && depthC < .02 && mudDepthAt(v.x, v.z) === 0) {
      outcome = 'traversed-out'; break; }
    if (mode === 'traverse' && t > 8 && Math.abs(v.speed) < .05
        && depthC > .02) { outcome = 'stopped-in-water'; break; }
    if (phase >= 2 && t > (mode === 'centre-straight' ? 85 : 50)) {
      outcome = 'stuck'; break; }
    if (phase === 3 && t - phaseT > 25) {
      outcome = Math.abs(v.speed) < .3 ? 'stuck' : 'timeout-moving'; break; }
  }
  const mudF = mudDepthAt(v.x, v.z), depthF = waterDepthAt(v.x, v.z);
  const foot = footingFactor(depthF, mudF);
  return { id, sc, entryKmh, mode,
    entryAtWaterKmh: entryAtWaterKmh === null ? null : f2(entryAtWaterKmh),
    outcome, t: f2(t), sFinal: f2(sOf(v, sc)), maxDepth: f3(maxDepth),
    maxIntake: f3(maxIntake), maxSinkCm: f2(maxSink * 100),
    minKmhInWater: minKmhInWater === null ? null : f2(minKmhInWater),
    states, stallAt, stallKmh, finalState: sm.state, finalKmh: f2(v.speed * 3.6),
    pushMs: f2(pushCreep(id, mudF, foot, 0).speed),
    push2Ms: f2(pushCreep(id, mudF, foot, 2).speed),
    towAccel: f2(towStep(id, ROPE_LEN + 1, 0, mudF).accel),
    finalSinkCm: f2(wm.sinkage * 100), finalDepth: f3(depthF),
    attemptS: f2(attemptStart >= 0 ? t - attemptStart : t) };
}

// Synthetic stall-depth sweep: uniform depth, canal silt mud .12,
// at rest, no throttle, 8 s dwell (sinkage sets, sustain timer runs).
function stallDepth(id: VehicleId, mud: number) {
  for (let d = 0; d <= 1.101; d += .05) {
    const wm = new WaterModel(id), sm = new StallMachine(id);
  const ruts = new RutStore();
    let intake = 0;
    for (let t = 0; t < 8; t += DT) {
      const out = wm.step(DT, { vx: 0, drive: 0,
        wheelLongSlip: [0, 0, 0, 0],
        samples: [0, 1, 2, 3].map(() => ({ water: d, mud })) });
      intake = out.intakeDepth;
      const st = sm.update(DT, { depthAtIntake: out.intakeDepth,
        waterDepth: d, sinkage: out.sinkage,
        bellyGrounded: out.bellyK > .5, mudDepth: mud,
        speed: 0, throttle: 0, steer: 0 });
      wm.sinkage = Math.max(0, wm.sinkage - st.reliefRate * DT);
    }
    if (sm.state === 'stalled' || sm.state === 'pedal-bog'
        || sm.state === 'stuck')
      return { depth: f2(d), state: sm.state, intake: f3(intake),
        sinkCm: f2(wm.sinkage * 100) };
  }
  return { depth: null, state: 'never', intake: 0, sinkCm: 0 };
}

// ---------------------------------------------------------------- braking
const LOAD_KG: Record<VehicleId, number> = { cycle: 45, scooter: 45,
  auto: 150, pickup: 400, tractor: 400, truck: 800,
  sedan: 200, lorry: 500, bike: 45, bus: 1500, ptruck: 1200, thar: 300, rpickup: 350, willys: 300, ttruck: 1500 }; // Drive95
function brakeRun(id: VehicleId, fromKmh: number, loadKg: number,
    mode: 'S' | 'Shift', keep?: Vehicle) {
  const v = keep ?? new Vehicle(id);
  if (!keep) v.setLoadKg(loadKg);
  v.x = 0; v.z = 0; v.heading = 0; v.speed = fromKmh / 3.6;
  let t = 0, peak = 0, prev = v.speed, crossed = false;
  while (v.speed > .05 && t < 30) {
    v.step(DT, mode === 'S'
      ? { throttle: -1, steer: 0, brake: false, handbrake: false }
      : { throttle: 0, steer: 0, brake: true, handbrake: false });
    t += DT;
    if (t > .1) peak = Math.max(peak, (prev - v.speed) / DT);
    if (v.speed < -.05) crossed = true;
    prev = v.speed;
  }
  const dist = Math.hypot(v.x, v.z), v0 = fromKmh / 3.6;
  return { dist: f2(dist), t: f2(t), avgDecel: f2(v0 * v0 / (2 * dist)),
    avgG: f3(v0 * v0 / (2 * dist) / 9.81), peakDecel: f2(peak),
    heat: f3(v.brakeHeat), fade: f3(v.brakeFade), crossed };
}

// ---------------------------------------------------------------- run
if (process.env.GATE0_VARIANTS) {
  for (const id of ['pickup', 'tractor', 'truck', 'cycle'] as VehicleId[])
    for (const exitThr of [.35, .6, .9])
      for (const want of [1.0, 1.4]) {
        const r = runWater(id, 'canal', 8, 'stop-recover-switch',
          { exitThr, want });
        console.log(`variant canal-stop ${id} thr=${exitThr} want=${want} `
          + `${r.outcome} t=${r.t} s=${r.sFinal} sinkMax=${r.maxSinkCm} `
          + `sinkFin=${r.finalSinkCm} depthFin=${r.finalDepth} `
          + `states=${r.states.join('/')} final=${r.finalState}`);
      }
  process.exit(0);
}
console.log('=== WATER: ford traverse, entry speeds (real geography) ===');
const fordRuns: WaterRun[] = [];
for (const id of IDS) for (const kmh of [5, 15, 30]) {
  const r = runWater(id, 'ford', kmh, 'traverse'); fordRuns.push(r);
  console.log(`ford ${id} entry${kmh} atWater=${r.entryAtWaterKmh}kmh `
    + `${r.outcome} t=${r.t}s minInWater=${r.minKmhInWater}kmh `
    + `maxDepth=${r.maxDepth}m maxIntake=${r.maxIntake}m sink=${r.maxSinkCm}cm `
    + `states=${r.states.join('/')} stall=${r.stallAt ?? '-'}`);
}
console.log('=== WATER: ford stop-at-centre 3s, rock, drive out ===');
const fordStop: WaterRun[] = [];
for (const id of IDS) {
  const r = runWater(id, 'ford', 8, 'stop-recover-fwd'); fordStop.push(r);
  console.log(`ford-stop ${id} ${r.outcome} t=${r.t}s s=${r.sFinal} `
    + `maxIntake=${r.maxIntake}m sink=${r.maxSinkCm}cm `
    + `states=${r.states.join('/')} final=${r.finalState} stall=${r.stallAt ?? '-'}`);
}
console.log('=== WATER: canal bank (non-ford, depth .65) traverse ===');
const canalRuns: WaterRun[] = [];
for (const id of IDS) for (const kmh of [5, 15, 30]) {
  const r = runWater(id, 'canal', kmh, 'traverse'); canalRuns.push(r);
  console.log(`canal ${id} entry${kmh} atWater=${r.entryAtWaterKmh}kmh `
    + `${r.outcome} t=${r.t}s s=${r.sFinal} minInWater=${r.minKmhInWater}kmh `
    + `maxDepth=${r.maxDepth}m maxIntake=${r.maxIntake}m sink=${r.maxSinkCm}cm `
    + `states=${r.states.join('/')} final=${r.finalState} stall=${r.stallAt ?? '-'}`);
}
console.log('=== WATER: canal stop-at-centre, rock, switchback out ===');
const canalStop: WaterRun[] = [];
for (const id of IDS) {
  const r = runWater(id, 'canal', 8, 'stop-recover-switch'); canalStop.push(r);
  console.log(`canal-stop ${id} ${r.outcome} t=${r.t}s s=${r.sFinal} `
    + `maxIntake=${r.maxIntake}m sink=${r.maxSinkCm}cm states=${r.states.join('/')} `
    + `final=${r.finalState} stall=${r.stallAt ?? '-'} `
    + `push=${r.pushMs} push+2=${r.push2Ms} towA=${r.towAccel}`);
}
// Drive43 w07: light classes stopped at canal centre, naive
// full-throttle straight / reverse attempts (shipped Vehicle.step
// path, same wiring as canalStop above). Switchback-stuck was
// already pinned; straight/reverse were probe-only (Drive42 canal
// report #1), so a retune could have made the centre escapable
// head-on without any shipped test noticing.
console.log('=== WATER: canal centre stop, light classes straight/reverse ===');
const canalCentre: WaterRun[] = [];
for (const id of ['cycle', 'scooter', 'auto', 'pickup', 'tractor', 'truck'] as VehicleId[])
  for (const mode of ['centre-straight', 'centre-reverse'] as const) {
    const r = runWater(id, 'canal', 8, mode);
    canalCentre.push(r);
    console.log(`canal-centre ${id} ${mode} ${r.outcome} t=${r.t}s attempt=${r.attemptS}s `
      + `s=${r.sFinal} depthFin=${r.finalDepth} sink=${r.maxSinkCm}cm `
      + `states=${r.states.join('/')} final=${r.finalState} `
      + `push=${r.pushMs} push+2=${r.push2Ms} towA=${r.towAccel}`);
  }
console.log('=== WATER: canal centre stop, rocking alone ===');
const canalRock: WaterRun[] = [];
for (const id of ['scooter', 'pickup', 'tractor'] as VehicleId[]) {
  const r = runWater(id, 'canal', 8, 'centre-rock');
  canalRock.push(r);
  console.log(`canal-rock ${id} ${r.outcome} t=${r.t}s s=${r.sFinal} `
    + `depthFin=${r.finalDepth} states=${r.states.join('/')} final=${r.finalState}`);
}
console.log('=== WATER: johad clay traverse toward centre ===');
const johadRuns: WaterRun[] = [];
for (const id of IDS) for (const kmh of [5, 15]) {
  const r = runWater(id, 'johad', kmh, 'traverse'); johadRuns.push(r);
  console.log(`johad ${id} entry${kmh} atWater=${r.entryAtWaterKmh}kmh `
    + `${r.outcome} t=${r.t}s s=${r.sFinal} maxDepth=${r.maxDepth}m `
    + `maxIntake=${r.maxIntake}m sink=${r.maxSinkCm}cm `
    + `states=${r.states.join('/')} final=${r.finalState} stall=${r.stallAt ?? '-'}`);
}
console.log('=== WATER: johad clay placed-stop (depth~.40), rock, switchback ===');
const johadStop: WaterRun[] = [];
for (const id of IDS) {
  const r = runWater(id, 'johad', 8, 'placed-stop-switch'); johadStop.push(r);
  console.log(`johad-stop ${id} ${r.outcome} t=${r.t}s s=${r.sFinal} `
    + `maxDepth=${r.maxDepth}m maxIntake=${r.maxIntake}m sink=${r.maxSinkCm}cm `
    + `states=${r.states.join('/')} final=${r.finalState} stall=${r.stallAt ?? '-'} `
    + `push=${r.pushMs} push+2=${r.push2Ms} towA=${r.towAccel}`);
}
console.log('=== WATER: synthetic stall depth at rest (8s dwell) ===');
const stallSweep: Record<string, any> = {};
for (const id of IDS) {
  const silt = stallDepth(id, .12), clay = stallDepth(id, .25);
  stallSweep[id] = { silt, clay };
  console.log(`stall-depth ${id} intake=${WADING[id].intake ?? 'none'} `
    + `clear=${WADE[id].clearance} silt: ${silt.state}@${silt.depth}m `
    + `(intakeDepth=${silt.intake} sink=${silt.sinkCm}cm) `
    + `clay: ${clay.state}@${clay.depth}m (sink=${clay.sinkCm}cm)`);
}

console.log('=== BRAKING: empty vs loaded, tarmac, cold ===');
const brakeRows: any[] = [];
const PRIMARY_KMH: Record<VehicleId, number> = { cycle: 30, scooter: 60,
  auto: 50, pickup: 60, tractor: 34, truck: 60,
  sedan: 60, lorry: 50, bike: 60, bus: 50, ptruck: 50, thar: 60, rpickup: 60, willys: 60, ttruck: 50 }; // Drive95
for (const id of IDS) {
  const speeds = id === 'pickup' ? [60, 100] : [PRIMARY_KMH[id]];
  for (const kmh of speeds) for (const mode of ['S', 'Shift'] as const) {
    const e = brakeRun(id, kmh, 0, mode);
    const l = brakeRun(id, kmh, LOAD_KG[id], mode);
    const p45 = LOAD_KG[id] === 45 ? null : brakeRun(id, kmh, 45, mode);
    brakeRows.push({ id, kmh, mode, loadKg: LOAD_KG[id],
      kerbKg: KERB_KG[id], empty: e, loaded: l, parcel45: p45 });
    console.log(`brake ${id} ${kmh}-0 ${mode} empty ${e.dist}m ${e.t}s `
      + `avg=${e.avgDecel}m/s2 (${e.avgG}g) peak=${e.peakDecel} | `
      + `+${LOAD_KG[id]}kg ${l.dist}m ${l.t}s avg=${l.avgDecel} (${l.avgG}g) `
      + `peak=${l.peakDecel} delta=${f2(l.dist - e.dist)}m `
      + `(${f2((l.dist / e.dist - 1) * 100)}%)`
      + (p45 ? ` | +45kg ${p45.dist}m` : ''));
  }
}
console.log('=== BRAKING: repeat-stop fade, 5x 60-0 S, heat kept ===');
const fadeRows: any[] = [];
for (const id of ['scooter', 'pickup', 'truck'] as VehicleId[])
  for (const kg of [0, LOAD_KG[id]]) {
    const v = new Vehicle(id); v.setLoadKg(kg);
    const ds: number[] = [];
    for (let i = 0; i < 5; i++) {
      // Normalise gear/pedal at 60 before each stop (fresh-vehicle
      // gear-1 state otherwise makes stop 1 the odd one out).
      for (let j = 0; j < 60; j++) { v.speed = 60 / 3.6;
        v.step(DT, { throttle: 0, steer: 0, brake: false,
          handbrake: false }); }
      ds.push(brakeRun(id, 60, kg, 'S', v).dist);
    }
    fadeRows.push({ id, kg, ds, heat: f3(v.brakeHeat),
      fade: f3(v.brakeFade) });
    console.log(`fade ${id} +${kg}kg dists=${ds.join('/')}m `
      + `heat=${f3(v.brakeHeat)} fade=${f3(v.brakeFade)}`);
  }

if (process.env.GATE0_JSON)
  console.log('JSON ' + JSON.stringify({ fordRuns, fordStop, canalRuns,
    canalStop, canalCentre, canalRock, johadRuns, johadStop, stallSweep,
    brakeRows, fadeRows }));

// ------------------------------------------------------------- contract
// Ford (.22m gravel) is the designed crossing: every class, every
// entry speed, no stall, and a stop in the middle is recoverable.
for (const r of fordRuns) {
  chk(`ford ${r.id} entry${r.entryKmh} crosses, never stalls`,
    r.outcome === 'crossed' && !r.states.includes('stalled')
    && !r.states.includes('stuck'),
    `${r.outcome} states=${r.states.join('/')}`);
}
for (const r of fordStop)
  chk(`ford-stop ${r.id} rocks/drives out, never stuck`,
    r.outcome === 'crossed' && !r.states.includes('stuck'),
    `${r.outcome} states=${r.states.join('/')}`);
// Canal centre (.65m silt): scooter/auto intakes (.35/.45) drown —
// truly stuck, push/tow territory. Pickup intake == depth: band
// restart. Tractor/truck intakes (.95/.80) stay dry: no stall.
{
  const by = (id: VehicleId) => canalStop.find(r => r.id === id)!;
  for (const id of ['scooter', 'auto'] as VehicleId[])
    chk(`canal-stop ${id} truly stuck (stalled, no self-recovery)`,
      by(id).outcome === 'stuck' && by(id).states.includes('stalled'),
      `${by(id).outcome}/${by(id).finalState}`);
  // Drive36 w02: canal-centre recovery contract. Depth .65 in
  // silt: pickup (intake band) stalls, rocks, cranks and drives
  // out; tractor/truck (intakes above depth) drive out; the
  // drowned classes (cycle pedal-bog, scooter/auto stalled) stay
  // stuck but keep a working push/tow exit. Was QUEUE-pinned
  // immobile for all 6 (suction/grip/dig equilibrium in silt).
  // Drive36 measured extraction still failing; Drive37 root
  // causes: seal re-formed after 1.2s, silt priced 4x in drive
  // cap, rocking steer sign backwards + legs too short to yaw.
  // Drive37: seal-broken silt bite + low-range + 3-point-turn
  // skill extracts all three heavy classes (measured total
  // incl. approach+dwell: pickup ~29s, tractor ~26s, truck
  // ~34s). QUEUE pin retired; do not re-pin without a probe.
  chk('canal-stop pickup cranks, rocks, traverses out by skill',
    by('pickup').outcome === 'traversed-out'
    && by('pickup').states.includes('cranking'),
    `${by('pickup').outcome} t=${by('pickup').t} states=${by('pickup').states.join('/')}`);
  for (const id of ['tractor', 'truck'] as VehicleId[])
    chk(`canal-stop ${id} traverses out by skill (3-point + switchback)`,
      by(id).outcome === 'traversed-out',
      `${by(id).outcome} t=${by(id).t} sink=${by(id).maxSinkCm}cm`);
  for (const id of ['cycle', 'scooter', 'auto'] as VehicleId[])
    chk(`canal-stop ${id} stays stuck, push/tow exit works`,
      by(id).outcome === 'stuck'
      && (by(id).pushMs > 0 || by(id).push2Ms > 0
        || by(id).towAccel > 0),
      `${by(id).outcome} push=${by(id).pushMs} `
      + `push+2=${by(id).push2Ms} towA=${by(id).towAccel}`);
  for (const id of ['tractor', 'truck'] as VehicleId[])
    chk(`canal-stop ${id} never stalls (intake above .65m)`,
      !by(id).states.includes('stalled'),
      `states=${by(id).states.join('/')} outcome=${by(id).outcome}`);
}
// Drive43 w07 centre-stop naive escapes: full throttle straight
// at the far bank and full reverse at the near bank, 20 s each,
// must leave every light class stuck IN the channel (final depth
// still canal-deep, displacement bounded) in its drowned state —
// cycle pedal-bog, scooter/auto stalled — with push/tow exit the
// only way out. Bounds are loose vs measured s/depth so the pin
// is the contract, not a trace snapshot.
for (const r of canalCentre.filter(r =>
    r.id === 'cycle' || r.id === 'scooter' || r.id === 'auto')) {
  const drowned = r.id === 'cycle'
    ? r.states.includes('pedal-bog') : r.states.includes('stalled');
  chk(`canal-centre ${r.id} ${r.mode} stuck in channel, push/tow only`,
    r.outcome === 'stuck' && drowned && r.finalDepth > .35
    && Math.abs(r.sFinal) < 2.5
    && (r.pushMs > 0 || r.push2Ms > 0 || r.towAccel > 0),
    `${r.outcome} s=${r.sFinal} depthFin=${r.finalDepth} `
    + `states=${r.states.join('/')} push=${r.pushMs} `
    + `push+2=${r.push2Ms} towA=${r.towAccel}`);
}
// Drive44 w06 + Drive58 w06 heavy escapes, same centre stop:
// straight sustained full throttle climbs out
// for all three, but harsh and class-graded — measured attempt
// (dwell-end -> crossed): tractor ~5.4 s (dry intake), pickup
// ~8.8 s (crank + own ruts), truck ~17.7 s (harsh-torque claw:
// >9 s continuous full race before the rut even starts; before
// w06 truck straight was stuck at a 70 s attempt). Diagonal
// switchback totals measured 25.6/27.2/33.4 s incl.
// approach+dwell, so CanalTeach keeps diagonal-first for truck.
// Rocking alone extracts nobody, pickup included.
for (const r of canalCentre.filter(r =>
    r.id === 'pickup' || r.id === 'tractor' || r.id === 'truck')) {
  const straightClimbs = r.mode === 'centre-straight';
  // Drive68 lane07 reverse-out: sustained full reverse now
  // excavates its own rut (reverse claw at 55% rate) and
  // reverse torque flows through extDriveScale, so heavy
  // classes back out the entry bank — slower than forward.
  // Measured 20 s attempt: truck escaped (s=-4.01 depth 0),
  // pickup nearly out (s=-2.47 depth .198, cranked), tractor
  // climbing (s=-1.88 depth .458). Was: all stuck s<0.5
  // depth>.63 (reverse force ignored extDriveScale, revA 1.8
  // vs 18% bank grade + roll). Full escape times pinned in
  // drive68CanalReverse.test.ts; light-class reverse above
  // stays stuck/push-tow.
  chk(`canal-centre ${r.id} ${r.mode} ${straightClimbs ? 'climbs out' : 'backs out (slow)'}`,
    straightClimbs
      ? r.finalDepth <= .02 && r.outcome !== 'stuck'
      : r.sFinal < -1.5 && r.finalDepth < .55,
    `${r.outcome} attempt=${r.attemptS}s s=${r.sFinal} depthFin=${r.finalDepth} states=${r.states.join('/')}`);
}
{ // Measured escape times per class (bounds loose vs measured).
  const att = (id: VehicleId) => canalCentre.find(r =>
    r.id === id && r.mode === 'centre-straight')!.attemptS;
  // Drive63 lane12: truck low-range bank torque (Ratin: canal
  // truck escapes with torque) — centre-straight attempt
  // 14.47s -> 6.28s measured, now tractor < truck < pickup
  // (pickup pays stall/crank, truck intake stays dry). Deep
  // johad-stop truck still stuck (asserted below); reverse
  // still stuck. Old pin (truck 13-30s, slowest) retired.
  // Drive66 lane07 torque envelope (graded claw, sinkage-gated
  // truck bogK, silt dwell halved): measured truck 3.88s <
  // pickup 4.83s < tractor 5.18s — truck/pickup torque now
  // beats the tractor's low gearAccel; ordering pin updated,
  // bounds loose vs measured. Reverse/rocking/light pins and
  // johad-stop stuck below are unchanged.
  // Drive68 lane07 seal/claw speed-wash: pickup attempt
  // 4.83 -> 6.1 s, tractor 5.18 -> 5.67 s (order swapped,
  // both still harsh-eventual); truck 5.15 s still fastest.
  chk('canal torque times: truck fastest, all harsh (lane07/68)',
    att('tractor') > 3 && att('tractor') < 12
    && att('pickup') > 3 && att('pickup') < 12
    && att('truck') > 2 && att('truck') < 10
    && att('truck') < att('pickup')
    && att('truck') < att('tractor'),
    `attempt tractor=${att('tractor')}s pickup=${att('pickup')}s truck=${att('truck')}s`);
  const sw = (id: VehicleId) => canalStop.find(r => r.id === id)!.t;
  // Drive66 lane07 measured: pickup 20.7 < truck 24.7 <
  // tractor 25.5 (was truck slowest 28.7).
  chk('canal switchback times: all heavy out, tractor slowest',
    ['tractor', 'pickup', 'truck'].every(id =>
      sw(id as VehicleId) > 18 && sw(id as VehicleId) < 42)
    && sw('pickup') < sw('tractor') && sw('truck') < sw('tractor'), // Drive68 lane07 reverse: pickup/truck order swapped 24.07/23.62, tractor slowest is the law
    `total tractor=${sw('tractor')}s pickup=${sw('pickup')}s truck=${sw('truck')}s`);
  for (const r of canalCentre.filter(r => r.mode === 'centre-straight'
      && (r.id === 'cycle' || r.id === 'scooter' || r.id === 'auto')))
    chk(`canal-centre ${r.id} straight still stuck after 70s attempt`,
      r.outcome === 'stuck' && r.attemptS >= 65 && r.finalDepth > .35,
      `attempt=${r.attemptS}s depthFin=${r.finalDepth}`);
}
for (const r of canalRock)
  chk(`canal-rock ${r.id} rocking alone does not extract`,
    r.outcome === 'stuck' && r.finalDepth > .35
    && Math.abs(r.sFinal) < 2.5,
    `${r.outcome} s=${r.sFinal} depthFin=${r.finalDepth} states=${r.states.join('/')}`);
{
  const ct = (id: VehicleId, kmh: number) =>
    canalRuns.find(r => r.id === id && r.entryKmh === kmh)!;
  // Drive36 measured: tractor crosses at 15, truck only 30.
  // Drive66 lane07: sinkage-gated bogK means a rolling truck
  // keeps its torque until it actually sinks — traverse is
  // now monotonic (5/15/30 all cross; was 5 cross, 15 stop,
  // 30 cross). Stopped-in-canal gentle throttle still bogs
  // (canalTorque.test.ts envelope).
  chk('canal traverse: tractor and truck cross 15+ (lane07)',
    ct('tractor', 30).outcome === 'crossed'
    && ct('truck', 30).outcome === 'crossed'
    && ct('tractor', 15).outcome === 'crossed'
    && ct('truck', 15).outcome === 'crossed');
  chk('canal traverse pickup: no stall while moving (bow trough)',
    ct('pickup', 30).stallKmh === null
    && ct('pickup', 15).stallKmh === null
    && ct('pickup', 5).stallKmh === null,
    `stallKmh 5/15/30=${ct('pickup', 5).stallKmh}/`
    + `${ct('pickup', 15).stallKmh}/${ct('pickup', 30).stallKmh}`);
  chk('canal traverse scooter/auto stall in channel at all entries',
    [5, 15, 30].every(k => ct('scooter', k).states.includes('stalled')
      && ct('auto', k).states.includes('stalled')));
}
// Johad clay stop: deep-clay belly gate — skill alone must not
// free every class; at least the low-clearance classes stay stuck.
{
  const stuck = johadStop.filter(r => r.outcome === 'stuck');
  chk('johad clay stop truly sticks >=4 of 6 classes',
    stuck.length >= 4, stuck.map(r => r.id).join(','));
}
// Braking: load never shortens the stop; distances sane per class.
for (const row of brakeRows) {
  chk(`brake ${row.id} ${row.kmh}-0 ${row.mode} loaded >= empty+5%`,
    row.loaded.dist >= row.empty.dist * 1.05,
    `${row.empty.dist} -> ${row.loaded.dist}m`);
  chk(`brake ${row.id} ${row.kmh}-0 ${row.mode} avg-g sane, no roll-through`,
    row.empty.avgG > .15 && row.empty.avgG < .95
    && row.loaded.avgG > .12 && row.loaded.avgG < .95
    && !row.empty.crossed && !row.loaded.crossed,
    `empty=${row.empty.avgG}g loaded=${row.loaded.avgG}g`);
}
console.log(fail ? `\n${fail} FAIL` : '\nALL PASS');
process.exit(fail ? 1 : 0);
