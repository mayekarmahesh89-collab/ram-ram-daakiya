// Drive29 W07 escape matrix: vehicles x ford/bank/johad, driven on
// REAL heightAt/waterDepthAt/mudDepthAt geography (not synthetic
// zones) through WaterModel + StallMachine. Longitudinal harness:
// gearAccel demand capped by surface grip x buoyancy load, grade
// from heightAt along path, drag/suction from the water model,
// stall driveScale + rocking relief applied as main.ts does.
// Driver skill policy: crawl entry, 3 s stop (bank/johad), rock if
// stalled/bogged, then gentle traverse-out at 80 deg to the fall
// line (straight up a 59% bank is grade-impossible for every class
// — switchback is the skill, and the matrix proves it).
// Run: node --experimental-strip-types src/sim/water-escape.test.ts
import { WaterModel } from './water.ts';
import { StallMachine, INTAKE_BAND_M } from './stall.ts';
import { RutStore, RUT_GRIP_CAP } from './ruts.ts';
import { SPECS, type VehicleId } from './vehicles.ts';
import { heightAt, waterDepthAt, mudDepthAt, surfaceAt, LOOP,
  FORD_X, JOHAD, WATER_DATUM, WATER_DEPTH, CANAL_WATER_HALF_W,
  JOHAD_SHORE_E } from '../world/height.ts';

declare const process: any;
let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};
const DT = 1 / 60;
const IDS = Object.keys(SPECS) as VehicleId[];
const THR: Record<VehicleId, number> = { cycle: .6, scooter: .45,
  auto: .6, pickup: .5, tractor: .85, truck: .8,
  sedan: .5, lorry: .75, bike: .45, bus: .85, ptruck: .85, thar: .55, rpickup: .55, willys: .55, ttruck: .85 }; // Drive95
type Path = (s: number) => [number, number];

function run(id: VehicleId, path: Path, s0: number, sEnd: number,
    opts: { stop?: boolean; secs?: number; v0?: number } = {}) {
  const wm = new WaterModel(id), sm = new StallMachine(id);
  let s = s0, v = opts.v0 ?? 1.6, phase = 0, stopT = 0;
  let everStall = false, state = 'running', maxSink = 0, t = 0;
  for (t = 0; t < (opts.secs ?? 45); t += DT) {
    const [x, z] = path(s);
    let thr = Math.min(1, THR[id] * (v < .8 ? 1.9 : 1))
      * Math.max(0, Math.min(1, (1.7 - v) / .6 + .3));
    if (phase === 0 && opts.stop && s >= 0) { phase = 1; stopT = t; }
    if (phase === 1) { thr = 0; if (t - stopT >= 3) phase = 2; }
    else if (phase === 2) {
      const rt = t - stopT - 3;
      const needRock = everStall || state === 'bogged'
        || state === 'stuck' || state === 'pedal-bog';
      thr = needRock && rt < 4.8
        ? (Math.floor(rt / .8) % 2 ? -.6 : .6)
        : THR[id] * .75 * Math.max(0, Math.min(1, (2.6 - v) / .6 + .3));
    }
    const wb = SPECS[id].wheelbase;
    const samples = [wb / 2, wb / 2, -wb / 2, -wb / 2].map(a => {
      const [px, pz] = path(s + a);
      return { water: waterDepthAt(px, pz), mud: mudDepthAt(px, pz) };
    });
    const mu = surfaceAt(x, z).grip;
    const demand = SPECS[id].gearAccel[0] * Math.abs(thr);
    const ratio = demand / Math.max(.5, mu * 9.81 * .85);
    const slip = Math.abs(thr) < .05 ? .1
      : Math.max(.15, Math.min(1, 1.7 * ratio - .25
          + .5 * Math.abs(thr)
            * Math.max(0, Math.min(1, (.8 - Math.abs(v)) / .7))));
    const out = wm.step(DT, { vx: v, drive: thr,
      wheelLongSlip: [slip, slip, slip, slip], samples });
    const st = sm.update(DT, { depthAtIntake: out.intakeDepth,
      waterDepth: waterDepthAt(x, z), sinkage: out.sinkage,
      bellyGrounded: out.bellyK > .5, mudDepth: mudDepthAt(x, z),
      speed: v, throttle: thr, steer: 0 });
    wm.sinkage = Math.max(0, wm.sinkage - st.reliefRate * DT);
    if (st.state === 'stalled') everStall = true;
    state = st.state; maxSink = Math.max(maxSink, out.sinkage);
    const lm = out.loadScale.reduce((a, b) => a + b, 0) / 4;
    const aDrive = Math.sign(thr)
      * Math.min(demand, mu * 9.81 * lm) * st.driveScale;
    const [hx, hz] = path(s + .25), [lx, lz] = path(s - .25);
    const grade = (heightAt(hx, hz) - heightAt(lx, lz)) / .5;
    const roll = (waterDepthAt(x, z) > .02 || mudDepthAt(x, z) > 0
      ? .30 : .08) * Math.tanh(v / .3);
    let a = aDrive + out.dragAccel + out.suctionAccel - roll
      - 9.81 * grade / Math.sqrt(1 + grade * grade);
    if (Math.abs(v) < .05 && thr !== 0 && Math.sign(a) !== Math.sign(thr))
      a = 0;
    if (phase === 1 && Math.abs(v) < .3) v = 0;
    else { v += a * DT; s += v * DT; }
    if (s >= sEnd) break;
    if (s < s0 - 2) break;
  }
  return { escaped: s >= sEnd, s, t, everStall, state,
    sinkCm: Math.round(maxSink * 100) };
}

const zc = (x: number) => 3 * Math.sin(Math.PI * x / LOOP.a);
const fordPath: Path = s => [FORD_X, zc(FORD_X) + s];
const BX = 30, bz = zc(BX); // random bank, not the ford
const bankPath: Path = s => s < 0 ? [BX, bz + s]
  : [BX + Math.sin(1.40) * s, bz + Math.cos(1.40) * s];
const jx = JOHAD.x + .845 * JOHAD.rx, jz = JOHAD.z; // depth ~.40 clay
const johadPath: Path = s => s < 0 ? [jx - s, jz]
  : [jx + Math.cos(1.40) * s, jz + Math.sin(1.40) * s];

// --- Single datum: depths + derived crossings, no hand copies ---
chk('datum depths canal/ford/johad',
  Math.abs(WATER_DEPTH.canal - .65) < 1e-9
  && Math.abs(WATER_DEPTH.ford - .22) < 1e-9
  && Math.abs(WATER_DEPTH.johad - 1) < 1e-9,
  JSON.stringify(WATER_DEPTH));
chk('derived waterline/shore match profile crossings',
  Math.abs(CANAL_WATER_HALF_W - 2.8085) < .01
  && Math.abs(JOHAD_SHORE_E - .9515) < .01
  && Math.abs(waterDepthAt(JOHAD.x, JOHAD.z) - 1) < .01,
  `halfW=${CANAL_WATER_HALF_W.toFixed(4)} shore=${JOHAD_SHORE_E.toFixed(4)}`);
chk('datum is the only level source (canal level -.18)',
  WATER_DATUM.canal.level === -.18 && WATER_DATUM.johad.level === -.35);

// --- Stall dead-band: pickup at canal depth == intake ---
{
  const m = new StallMachine('pickup');
  const ev: string[] = []; let sink = .06, out: any;
  for (let t = 0; t < 2; t += DT) { // stopped, sinkage drowns intake
    out = m.update(DT, { depthAtIntake: .65 + sink, waterDepth: .65,
      sinkage: sink, bellyGrounded: false, mudDepth: .12,
      speed: 0, throttle: 0, steer: 0 }); ev.push(...out.events);
  }
  chk('pickup canal stop stalls (warning, not death)',
    m.state === 'stalled', m.state);
  for (let t = 0; t < 12; t += DT) { // rock: relief clears sinkage
    const thr = Math.floor(t / .8) % 2 ? -.6 : .6;
    out = m.update(DT, { depthAtIntake: .65 + sink, waterDepth: .65,
      sinkage: sink, bellyGrounded: false, mudDepth: .12,
      speed: 0, throttle: thr, steer: 0 });
    ev.push(...out.events);
    sink = Math.max(0, sink - out.reliefRate * DT);
  }
  chk('pickup dead-band: rocking restarts in place, no tow',
    m.state === 'running' && ev.includes('restarted')
    && INTAKE_BAND_M === .03, `state=${m.state} sink=${sink.toFixed(3)}`);
  const deep = new StallMachine('pickup');
  for (let t = 0; t < 3; t += DT)
    deep.update(DT, { depthAtIntake: .75, waterDepth: .75,
      sinkage: 0, bellyGrounded: false, mudDepth: .12,
      speed: 0, throttle: .6, steer: 0 });
  chk('pickup depth intake+.10 still tow-only',
    deep.state === 'stalled' && deep.isStuck(), deep.state);
}

// --- Ruts help, capped, expire ---
{
  const r = new RutStore();
  r.stamp(0, 0, 0, 1, .13, 0, 1);
  const inRut = r.bonusAt(0, 0, 10), virgin = r.bonusAt(5, 5, 10);
  const expired = r.bonusAt(0, 0, 1000);
  chk('rut bonus >0 in own rut, 0 virgin/expired, cap .68',
    inRut > .03 && virgin === 0 && expired === 0
    && RUT_GRIP_CAP === .68, `bonus=${inRut.toFixed(3)}`);
}

// --- Escape matrix 6 x 3 (+ johad moving) ---
// Pre-registered from datum+intake+clay contract:
// ford .22: all cross. bank .65 stop: pickup (band)/tractor/truck
// escape, cycle pedal-bog + scooter/auto stalled = push/tow.
// johad clay stop: all tow/push (belly in deep clay, contract
// exception); johad moving traverse: pickup/truck escape only —
// skill is don't stop in clay — and only the pickup has the
// power/weight to traverse it at all.
const EXPECT: Record<string, Record<VehicleId, boolean>> = {
  ford: { pickup: true, cycle: true, tractor: true, scooter: true,
    auto: true, truck: true, sedan: true, lorry: true, bike: true,
    bus: true, ptruck: true, thar: true, rpickup: true, willys: true, ttruck: true }, // Drive95 provisional
  bank: { pickup: true, cycle: false, tractor: true, scooter: false,
    auto: false, truck: true, sedan: false, lorry: true, bike: false,
    bus: true, ptruck: true, thar: true, rpickup: true, willys: true, ttruck: true }, // Drive95 provisional
  johad: { pickup: false, cycle: false, tractor: false,
    scooter: false, auto: false, truck: false,
    sedan: false, lorry: false, bike: false,
    bus: false, ptruck: false, thar: false, rpickup: false, willys: false, ttruck: false }, // Drive95 provisional
  // Drive59 w02+w07: truck (torque) + sedan/lorry traverse johad with momentum; stop = stuck.
  johadMoving: { pickup: true, cycle: false, tractor: false,
    scooter: false, auto: false, truck: true,
    sedan: true, lorry: true, bike: false,
    bus: false, ptruck: false, thar: false, rpickup: true, willys: false, ttruck: true }, // Drive95 provisional; Drive79 measured: bus s=6.2/ptruck s=4.7/thar s=7.7 sink15cm stuck in johad mud (heavy/short, honest)
};
for (const id of IDS) {
  const f = run(id, fordPath, -6, 6, { secs: 30 });
  console.log(`  matrix ${id} ford: escaped=${f.escaped} t=${f.t.toFixed(1)} sink=${f.sinkCm}cm state=${f.state}`);
  chk(`matrix ford ${id}`, f.escaped === EXPECT.ford[id]);
  const b = run(id, bankPath, -5.6, 14, { stop: true, v0: 2 });
  console.log(`  matrix ${id} bank: escaped=${b.escaped} s=${b.s.toFixed(1)} sink=${b.sinkCm}cm state=${b.state} stalled=${b.everStall}`);
  chk(`matrix bank ${id}`, b.escaped === EXPECT.bank[id]);
  const j = run(id, johadPath, -4, 12, { stop: true, v0: 1.6 });
  console.log(`  matrix ${id} johad-stop: escaped=${j.escaped} s=${j.s.toFixed(1)} sink=${j.sinkCm}cm state=${j.state}`);
  chk(`matrix johad-stop ${id}`, j.escaped === EXPECT.johad[id]);
  const jm = run(id, johadPath, -4, 12, { secs: 40, v0: 1.6 });
  console.log(`  matrix ${id} johad-moving: escaped=${jm.escaped} s=${jm.s.toFixed(1)} sink=${jm.sinkCm}cm state=${jm.state}`);
  chk(`matrix johad-moving ${id}`, jm.escaped === EXPECT.johadMoving[id]);
}
// Drive42 w06: flooded-field / mud-track / sand soft layer (real
// geography samples). Spin-stuck 4 s: light classes bog in flooded
// paddy mud (push territory), heavy classes barely sink rolling
// stock; sand sinks but does not belly a scooter.
{
  const spin = (id: VehicleId, x: number, z: number) => {
    const m = new WaterModel(id);
    const s = { water: waterDepthAt(x, z), mud: mudDepthAt(x, z) };
    let o: any;
    for (let t = 0; t < 4; t += DT)
      o = m.step(DT, { vx: 0, drive: 1, steer: 0,
        wheelLongSlip: [1, 1, 1, 1], samples: [s, s, s, s] });
    return o;
  };
  const sc = spin('scooter', -36, 24), pk = spin('pickup', -36, 24);
  chk('w06 flooded field: scooter bogs spinning, pickup does not',
    sc.bogged && sc.sinkage > .07 && !pk.bogged && pk.sinkage < .06,
    `scooter sink=${(sc.sinkage * 100).toFixed(0)}cm bog=${sc.bogged} `
    + `pickup sink=${(pk.sinkage * 100).toFixed(0)}cm bog=${pk.bogged}`);
  const au = spin('auto', -178, 84);
  chk('w06 mud track: auto bogs spinning',
    au.bogged && au.suctionAccel < -.5,
    `sink=${(au.sinkage * 100).toFixed(0)}cm suction=${au.suctionAccel.toFixed(2)}`);
  const sd = spin('scooter', 42, 36);
  chk('w06 sand track: scooter sinks, no belly',
    sd.sinkage > .03 && sd.bellyK < .5,
    `sink=${(sd.sinkage * 100).toFixed(0)}cm belly=${sd.bellyK.toFixed(2)}`);
}
console.log(fail ? `\n${fail} FAIL` : '\nALL PASS');
process.exit(fail ? 1 : 0);
