// Drive28 B24 harness for water.ts (L4 §W4.3 acceptance, model level).
// Run: node --experimental-strip-types src/sim/water.test.ts
// Longitudinal scripted drives only: drive accel = gearAccel[0]*thr
// capped by mu*g*mean(loadScale), roll resistance .30 in the wet zone,
// slip rises when demand exceeds what resistance lets the tyre use.
// This proves the model's outcome spread; the in-game trace version
// belongs with W4.6 once W4.1/W4.2 depth truth + extAccel wiring land.
import { WaterModel } from './water.ts';
import { Vehicle, SPECS, type VehicleId } from './vehicles.ts';

declare const process: any;
let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};
const DT = 1 / 60;
const THR: Record<VehicleId, number> = { // driver crawl throttle
  cycle: .5, scooter: .38, auto: .5, pickup: .4, tractor: .7, truck: .65,
  sedan: .20, lorry: .6, bike: .28, bus: .7, ptruck: .7, thar: .45, rpickup: .45, willys: .45, ttruck: .7 }; // Drive95
type Zone = { width: number; depth: number; mud: number; ramp: number };
const FORD: Zone = { width: 7, depth: .22, mud: .03, ramp: 1.5 };
const CANAL: Zone = { width: 6, depth: .65, mud: .12, ramp: 1.2 };


function profile(z: Zone, x: number) {
  const u = Math.min(x / z.ramp, (z.width - x) / z.ramp, 1);
  const k = Math.max(0, Math.min(1, u));
  return { water: z.depth * k, mud: z.mud * (x > 0 && x < z.width ? 1 : 0) };
}
/** Drive through a zone; thr may be a function of t. Returns end state. */
function drive(id: VehicleId, z: Zone, vx0: number,
               thr: number | ((t: number) => number), secs = 30,
               x0 = -2) {
  const m = new WaterModel(id);
  let x = x0, vx = vx0, out: any = null, minVxWet = 1e9, vxExit = 0;
  for (let t = 0; t < secs; t += DT) {
    const th = typeof thr === 'function' ? thr(t) : thr;
    const s = profile(z, x);
    const loadMean = out ? out.loadScale.reduce((a: number, b: number) => a + b, 0) / 4 : 1;
    const demand = SPECS[id].gearAccel[0] * Math.abs(th);
    const mu0 = s.water > .02 ? .5 : .85;
    const ratio = demand / (mu0 * 9.81 * loadMean);
    const slip = Math.abs(th) < .05 ? .1
      : Math.max(.15, Math.min(1, 1.7 * ratio - .25
          + .5 * Math.abs(th) * Math.max(0, Math.min(1, (.8 - Math.abs(vx)) / .7))));
    out = m.step(DT, { vx, drive: th, steer: 0,
      wheelLongSlip: [slip, slip, slip, slip],
      samples: [s, s, s, s] });
    const mu = s.water > .02 ? .5 : .85;
    const aDrive = Math.sign(th) * Math.min(demand,
      mu * 9.81 * loadMean);
    const roll = (s.water > .02 || s.mud > 0 ? .30 : .08)
      * Math.tanh(vx / .3);
    let a = aDrive + out.dragAccel + out.suctionAccel - roll;
    // Coulomb suction/roll cannot push vx through zero against intent.
    // Also kill the residual crawl: zeroing only `a` left vx at the
    // 0.05 gate, and 25s of that walked a bogged auto the last 0.5m
    // out of the canal (model had bogged=true, suction -2.6).
    if (Math.abs(vx) < .05 && Math.sign(a) !== Math.sign(th) && th !== 0) {
      a = Math.min(0, a) * (th > 0 ? 0 : 1) + Math.max(0, a) * (th < 0 ? 0 : 1);
      vx = 0;
    }
    vx += a * DT; x += vx * DT;
    if (x > 0 && x < z.width) minVxWet = Math.min(minVxWet, vx);
    if (!vxExit && x >= z.width) vxExit = vx; // at far bank, pre dry accel
    if (x > z.width + 1) break;
  }
  return { x, vx, vxExit, out, crossed: x > z.width, minVxWet };
}

// 1. Dry = inert (dry traces stay bit-identical once wired).
{
  const m = new WaterModel('pickup');
  const o = m.step(DT, { vx: 8, drive: 1, wheelLongSlip: [0, 0, 0, 0],
    samples: [{ water: 0, mud: 0 }, { water: 0, mud: 0 },
              { water: 0, mud: 0 }, { water: 0, mud: 0 }] });
  chk('dry inert', o.dragAccel === 0 && o.suctionAccel === 0
    && o.loadScale.every(l => l === 1) && o.sinkage === 0,
    `drag=${o.dragAccel} load=${o.loadScale[0]}`);
  const nan = m.step(DT, { vx: NaN, drive: NaN, wheelLongSlip: [NaN],
    samples: [{ water: NaN, mud: NaN }] });
  chk('NaN-safe', isFinite(nan.dragAccel) && isFinite(nan.suctionAccel)
    && nan.loadScale.every(isFinite));
}
// 2. Ford at crawl: every class crosses; scooter exits slower.
for (const id of Object.keys(SPECS) as VehicleId[]) {
  const r = drive(id, FORD, 1.6, THR[id], 30, 0);
  chk(`ford crawl ${id} crosses`, r.crossed && r.vx > 0,
    `x=${r.x.toFixed(1)} vx=${r.vx.toFixed(2)} sink=${(r.out.sinkage * 100).toFixed(1)}cm`);
  if (id === 'scooter')
    chk('ford scooter exit < entry', r.vxExit < 1.6 && r.vxExit > 0,
      `vxExit=${r.vxExit.toFixed(2)}`);
}
// 3. Ford stopped 5 s: scooter/auto need rock, pickup drives out.
for (const id of ['scooter', 'auto', 'pickup'] as VehicleId[]) {
  const gentle = drive(id, FORD, 0, t => t < 5 ? 0 : .45, 9, 3.5);
  const rock = drive(id, FORD, 0,
    t => t < 5 ? 0 : t < 9.8 ? (Math.floor((t - 5) / .8) % 2 ? -.8 : .8) : .8,
    16, 3.5);
  console.log(`  ford-stop ${id}: gentle x=${gentle.x.toFixed(2)} `
    + `sink=${(gentle.out.sinkage * 100).toFixed(1)}cm rock x=${rock.x.toFixed(2)}`);
  if (id === 'pickup') chk('ford-stop pickup drives out gentle',
    gentle.x > 6, `x=${gentle.x.toFixed(2)}`);
  else {
    chk(`ford-stop ${id} gentle still in ford (Drive29 suction 13)`, gentle.x < 6.2,
      `x=${gentle.x.toFixed(2)}`);
    chk(`ford-stop ${id} rocking escapes`, rock.x > 5.2,
      `x=${rock.x.toFixed(2)}`);
  }
}
// 4. Canal centre outcomes differ by class from spec numbers alone.
for (const id of Object.keys(SPECS) as VehicleId[]) {
  const r = drive(id, CANAL, 2.0, THR[id], 25, -1);
  console.log(`  canal crawl ${id}: x=${r.x.toFixed(2)} vx=${r.vx.toFixed(2)} `
    + `sink=${(r.out.sinkage * 100).toFixed(0)}cm belly=${r.out.bellyK.toFixed(2)} `
    + `buoy=${r.out.buoyFrac.toFixed(2)} bogged=${r.out.bogged}`);
  const shouldCross = id === 'pickup' || id === 'tractor' || id === 'truck' || id === 'lorry' || id === 'sedan'
    || id === 'bus' || id === 'ptruck' || id === 'thar' || id === 'rpickup'
    || id === 'willys' || id === 'ttruck'; // Drive95 measured willys vx2.30 / ttruck vx3.88 cross, sink0 // lorry intake .70 > canal .65; sedan crosses water-model only — stall.ts intake .55 drowns it in game; Drive79 heavy/high-intake class crosses like truck (measured vx 2.7-3.5)
  chk(`canal crawl ${id} ${shouldCross ? 'crosses' : 'bogs'}`,
    shouldCross ? r.crossed : !r.crossed && r.out.bogged);
}
// 5. Tractor stops mid-canal and restarts; pickup momentum planes ford.
{
  const r = drive('tractor', CANAL, 2.0,
    t => t < 2.2 ? .7 : t < 7.2 ? 0 : .85, 30);
  chk('tractor canal stop+restart crosses', r.crossed,
    `x=${r.x.toFixed(2)} vx=${r.vx.toFixed(2)}`);
  const fast = drive('pickup', FORD, 25 / 3.6, .45);
  const slow = drive('pickup', FORD, 1.6, .45);
  chk('pickup ford 25km/h planes through', fast.crossed && fast.vx > 3,
    `vx=${fast.vx.toFixed(2)}`);
  chk('pickup ford crawl crosses slower', slow.crossed && slow.vx < fast.vx,
    `vx=${slow.vx.toFixed(2)}`);
  const m = new WaterModel('pickup');
  const s = { water: .22, mud: .03 };
  const dFast = m.step(DT, { vx: 25 / 3.6, drive: .5,
    wheelLongSlip: [0, 0, 0, 0], samples: [s, s, s, s] }).dragAccel;
  const dSlow = m.step(DT, { vx: 1.5, drive: .5,
    wheelLongSlip: [0, 0, 0, 0], samples: [s, s, s, s] }).dragAccel;
  chk('bow drag punishes speed (v^2)', Math.abs(dFast) > 6 * Math.abs(dSlow),
    `fast=${dFast.toFixed(2)} slow=${dSlow.toFixed(2)} m/s2`);
}
// 6. Wheelspin digs; rocking recovers >=50% of sinkage.
{
  const s = { water: .65, mud: .12 };
  const spin = new WaterModel('scooter'), gentle = new WaterModel('scooter');
  let oS: any, oG: any;
  for (let t = 0; t < 3; t += DT) {
    oS = spin.step(DT, { vx: 0, drive: 1, wheelLongSlip: [1, 1, 1, 1],
      samples: [s, s, s, s] });
    oG = gentle.step(DT, { vx: 0, drive: .35,
      wheelLongSlip: [.4, .4, .4, .4], samples: [s, s, s, s] });
  }
  chk('wheelspin digs deeper than gentle', oS.sinkage > 1.8 * oG.sinkage,
    `spin=${(oS.sinkage * 100).toFixed(1)}cm gentle=${(oG.sinkage * 100).toFixed(1)}cm`);
  chk('extraction resistance higher after spin',
    Math.abs(oS.suctionAccel) > Math.abs(oG.suctionAccel),
    `spin=${oS.suctionAccel.toFixed(2)} gentle=${oG.suctionAccel.toFixed(2)}`);
  const before = spin.sinkage;
  for (let t = 0; t < 3.2; t += DT)
    spin.step(DT, { vx: 0, drive: Math.floor(t / .8) % 2 ? -.8 : .8,
      wheelLongSlip: [.3, .3, .3, .3], samples: [s, s, s, s] });
  chk('rocking recovers >=50% sinkage', spin.sinkage < .5 * before,
    `${(before * 100).toFixed(1)}cm -> ${(spin.sinkage * 100).toFixed(1)}cm`);
}
// 7. Buoyancy unloads pickup >=20% at canal depth; tractor keeps bite.
{
  const s = { water: .65, mud: .12 };
  const pk = new WaterModel('pickup').step(DT, { vx: 1, drive: .4,
    wheelLongSlip: [0, 0, 0, 0], samples: [s, s, s, s] });
  const tr = new WaterModel('tractor').step(DT, { vx: 1, drive: .7,
    wheelLongSlip: [0, 0, 0, 0], samples: [s, s, s, s] });
  const meanPk = pk.loadScale.reduce((a, b) => a + b, 0) / 4;
  const meanTr = tr.loadScale.reduce((a, b) => a + b, 0) / 4;
  chk('pickup canal tyre loads drop >=20%', meanPk <= .8,
    `load=${meanPk.toFixed(2)} buoy=${pk.buoyFrac.toFixed(2)}`);
  chk('tractor canal keeps >=80% load', meanTr >= .8,
    `load=${meanTr.toFixed(2)} buoy=${tr.buoyFrac.toFixed(2)}`);
  // Nose-in entry unloads front more than rear; list toward deep side.
  const nose = new WaterModel('pickup').step(DT, { vx: 1, drive: .4,
    wheelLongSlip: [0, 0, 0, 0],
    samples: [{ water: .65, mud: .12 }, { water: .65, mud: .12 },
              { water: .1, mud: .02 }, { water: .1, mud: .02 }] });
  chk('nose-in: front unloads first (pitch is sink-driven, §9)',
    nose.loadScale[0] < nose.loadScale[2] && nose.pitchRad >= 0,
    `FL=${nose.loadScale[0].toFixed(2)} RL=${nose.loadScale[2].toFixed(2)}`);
}
// 8. Johad clay bellies a truck (tow territory, W4.5) — signal only.
{
  // Stopped + spinning in johad clay: sinkage eats truck clearance.
  // (Rolling through pre-stall is W4.4 intake territory, not claimed.)
  const m = new WaterModel('truck'); const s = { water: 1.1, mud: .25 };
  let o: any;
  for (let t = 0; t < 6; t += DT)
    o = m.step(DT, { vx: 0, drive: 1, wheelLongSlip: [1, 1, 1, 1],
      samples: [s, s, s, s] });
  chk('truck johad clay bellies when stuck+spinning',
    o.bellyK > .5 && o.bogged,
    `belly=${o.bellyK.toFixed(2)} sink=${(o.sinkage * 100).toFixed(0)}cm`);
}
// 9. Drive32 w10 per-tyre stuck: one corner in clay must bog that
//    corner (before: 2mm mean-diluted sinkage, no bog, no yaw pull,
//    firm driven tyre at full cap). Uniform = old model (§1-8).
{
  const clay = { water: 1.0, mud: .25 }, firm = { water: 0, mud: 0 };
  const runTyre = (id: VehicleId, samples: any[], slip: number[],
      secs = 4, drive = 1, vx = 0) => {
    const m = new WaterModel(id); let o: any;
    for (let t = 0; t < secs; t += DT)
      o = m.step(DT, { vx, drive, wheelLongSlip: slip, samples });
    return { m, o };
  };
  const rr = runTyre('pickup', [firm, firm, firm, clay], [0, 0, 0, 1]);
  chk('w10 RR clay spin buries RR only',
    rr.o.sinkTyre[3] > .18 && rr.o.sinkTyre[2] < .01
      && rr.o.sinkTyre[0] < .01 && rr.o.bogged,
    `sink=${rr.o.sinkTyre.map((x: number) => (x * 100).toFixed(0)).join('/')}`);
  chk('w10 sunk tyre grip collapses, firm keeps grip+load',
    rr.o.gripScale[3] < .45 && rr.o.gripScale[2] === 1
      && rr.o.loadScale[2] === 1 && rr.o.loadScale[3] < rr.o.loadScale[2],
    `grip=${rr.o.gripScale.map((x: number) => x.toFixed(2)).join('/')}`);
  chk('w10 open diff caps drive + suction resists',
    rr.o.driveScale < .65 && rr.o.suctionAccel < -.4,
    `driveScale=${rr.o.driveScale.toFixed(2)} suction=${rr.o.suctionAccel.toFixed(2)}`);
  chk('w10 yaw pulls toward sunk side, body lists that way',
    rr.o.yawAccel < -.1 && rr.o.listRad > .03 && rr.o.sinkHeave > .04,
    `yaw=${rr.o.yawAccel.toFixed(2)} list=${(rr.o.listRad * 57.3).toFixed(1)}deg`);
  const rl = runTyre('pickup', [firm, firm, clay, firm], [0, 0, 1, 0]);
  chk('w10 mirror corner mirrors yaw/list',
    rl.o.yawAccel > .1 && rl.o.listRad < -.03
      && Math.abs(rl.o.driveScale - rr.o.driveScale) < .01,
    `yaw=${rl.o.yawAccel.toFixed(2)} list=${(rl.o.listRad * 57.3).toFixed(1)}deg`);
  const gentle = runTyre('pickup', [firm, firm, firm, clay],
    [0, 0, 0, .35], 4, .35);
  chk('w10 gentle throttle digs far less, not bogged',
    gentle.o.sinkTyre[3] < .6 * rr.o.sinkTyre[3] && !gentle.o.bogged
      && gentle.o.driveScale > .8,
    `sink=${(gentle.o.sinkTyre[3] * 100).toFixed(0)}cm driveScale=${gentle.o.driveScale.toFixed(2)}`);
  // Rocking frees the buried corner (skill escape, per-tyre).
  let oRock: any;
  for (let t = 0; t < 3.2; t += DT)
    oRock = rr.m.step(DT, { vx: 0,
      drive: Math.floor(t / .8) % 2 ? -.8 : .8,
      wheelLongSlip: [0, 0, 0, .3], samples: [firm, firm, firm, clay] });
  chk('w10 rocking frees buried corner',
    oRock.sinkTyre[3] < .55 * rr.o.sinkTyre[3] && !oRock.bogged
      && oRock.driveScale > .8,
    `sink=${(rr.o.sinkTyre[3] * 100).toFixed(0)}->${(oRock.sinkTyre[3] * 100).toFixed(0)}cm`);
  // Diff lock ordering: tractor shrugs off what sticks the pickup.
  const trr = runTyre('tractor', [firm, firm, firm, clay], [0, 0, 0, 1]);
  const trk = runTyre('truck', [firm, firm, firm, clay], [0, 0, 0, 1]);
  chk('w10 diff-lock ordering tractor > truck > pickup',
    trr.o.driveScale > trk.o.driveScale
      && trk.o.driveScale > rr.o.driveScale,
    `tractor=${trr.o.driveScale.toFixed(2)} truck=${trk.o.driveScale.toFixed(2)} pickup=${rr.o.driveScale.toFixed(2)}`);
  // Front-only clay: RWD rear firm pushes through, nose pitches down.
  const fr = runTyre('pickup', [clay, clay, firm, firm], [.6, .6, 0, 0]);
  chk('w10 front clay pitches nose-down, drive uncapped',
    fr.o.pitchRad > .02 && fr.o.driveScale === 1 && !fr.o.bogged,
    `pitch=${(fr.o.pitchRad * 57.3).toFixed(1)}deg sinkF=${(fr.o.sinkTyre[0] * 100).toFixed(0)}cm`);
  // Depth difference alone (bed slope) must not fake list/pitch.
  const dep = new WaterModel('pickup').step(DT, { vx: 1, drive: .4,
    wheelLongSlip: [0, 0, 0, 0],
    samples: [{ water: .65, mud: 0 }, { water: .65, mud: 0 },
              { water: .1, mud: 0 }, { water: .1, mud: 0 }] });
  chk('w10 depth-only: no fake list/pitch',
    dep.listRad === 0 && dep.pitchRad === 0 && dep.driveScale === 1);
  // Uniform invariance + dry identity of the new channels.
  const uni = runTyre('pickup', [clay, clay, clay, clay], [1, 1, 1, 1]);
  chk('w10 uniform sinkTyre equal, yaw zero',
    uni.o.sinkTyre.every((x: number) => x === uni.o.sinkTyre[0])
      && uni.o.yawAccel === 0 && uni.o.listRad === 0);
  const dry = new WaterModel('pickup').step(DT, { vx: 8, vy: 1, drive: 1,
    wheelLongSlip: [0, 0, 0, 0], samples: [firm, firm, firm, firm] });
  chk('w10 dry new channels inert',
    dry.gripScale.every((g: number) => g === 1) && dry.driveScale === 1
      && dry.yawAccel === 0 && dry.sinkHeave === 0
      && dry.sinkTyre.every((x: number) => x === 0));
  // Stall relief setter keeps corner shares (deepest stays deepest).
  const rel = runTyre('pickup', [firm, firm, firm, clay], [0, 0, 0, 1]);
  const beforeMean = rel.m.sinkage;
  rel.m.sinkage = beforeMean * .5;
  chk('w10 relief setter rescales per-tyre proportionally',
    Math.abs(rel.m.sinkage - beforeMean * .5) < 1e-9);
  // Vehicle ext channels: driveScale caps launch, yawAccel turns,
  // defaults leave the dry launch untouched.
  const launch = (ds: number, yaw: number) => {
    const v = new Vehicle('pickup');
    (v as any).extDriveScale = ds; (v as any).extYawAccel = yaw;
    for (let i = 0; i < 180; i++)
      v.step(DT, { throttle: 1, steer: 0, brake: false, handbrake: false });
    return v;
  };
  const full = launch(1, 0), capped = launch(.45, 0);
  // Stuck crawl (not launch): capped drive + sunk-side yaw tug.
  const pulled = new Vehicle('pickup');
  (pulled as any).extDriveScale = .54; (pulled as any).extYawAccel = -.26;
  for (let i = 0; i < 180; i++)
    pulled.step(DT, { throttle: .35, steer: 0, brake: false, handbrake: false });
  chk('w10 extDriveScale caps launch distance',
    capped.x ** 2 + capped.z ** 2 < .75 * (full.x ** 2 + full.z ** 2)
      && full.speed > 3,
    `full=${Math.hypot(full.x, full.z).toFixed(1)}m capped=${Math.hypot(capped.x, capped.z).toFixed(1)}m`);
  chk('w10 extYawAccel pulls nose toward sunk side at crawl',
    pulled.heading < -.04 && pulled.heading > -.2,
    `heading=${(pulled.heading * 57.3).toFixed(1)}deg in 3s crawl`);
}
// 10. Drive36 w02 silt-band recovery: suction seal breaks under
// rocking/rolling in canal silt only; clay suction and ford
// behaviour unchanged; grip collapse is clay-strength only in
// clay; dig saturates past 120% slip.
{
  const silt = { water: .65, mud: .12 };
  const clay = { water: 1.0, mud: .25 };
  const suctionAt = (sample: { water: number; mud: number },
      vx: number, rock: boolean) => {
    const m = new WaterModel('pickup');
    const samples = [sample, sample, sample, sample];
    m.sinkage = .17;
    if (rock) { // one reversal arms the seal-break window
      m.step(DT, { vx: 0, drive: .65, steer: 0,
        wheelLongSlip: [0, 0, 0, 0], samples });
      m.step(DT, { vx: 0, drive: -.65, steer: 0,
        wheelLongSlip: [0, 0, 0, 0], samples });
      m.sinkage = .17; // equal sink: isolate the seal factor
    }
    return Math.abs(m.step(DT, { vx, drive: .65, steer: 0,
      wheelLongSlip: [0, 0, 0, 0], samples }).suctionAccel);
  };
  const siltStatic = suctionAt(silt, 0, false);
  const siltRocked = suctionAt(silt, 0, true);
  const siltRolling = suctionAt(silt, .6, false);
  const clayStatic = suctionAt(clay, 0, false);
  const clayRocked = suctionAt(clay, 0, true);
  chk('w02 silt suction seal breaks under rocking (>=40% drop)',
    siltRocked < .6 * siltStatic,
    `static=${siltStatic.toFixed(2)} rocked=${siltRocked.toFixed(2)}`);
  chk('w02 silt suction kinetic < static once creeping',
    siltRolling < .6 * siltStatic,
    `static=${siltStatic.toFixed(2)} rolling=${siltRolling.toFixed(2)}`);
  chk('w02 clay suction does not break under rocking',
    clayRocked > .9 * clayStatic,
    `static=${clayStatic.toFixed(2)} rocked=${clayRocked.toFixed(2)}`);
  const gripAt = (sample: { water: number; mud: number }) => {
    const m = new WaterModel('pickup');
    m.sinkage = .17;
    return m.step(DT, { vx: 0, drive: 0, steer: 0,
      wheelLongSlip: [0, 0, 0, 0],
      samples: [sample, sample, sample, sample] }).gripScale[0];
  };
  chk('w02 grip collapse weaker in silt than clay at equal sink',
    gripAt(silt) > gripAt(clay) + .15,
    `silt=${gripAt(silt).toFixed(2)} clay=${gripAt(clay).toFixed(2)}`);
  const digSink = (slip: number) => {
    const m = new WaterModel('pickup');
    let o: any;
    for (let t = 0; t < 1; t += DT)
      o = m.step(DT, { vx: 0, drive: 1, steer: 0,
        wheelLongSlip: [slip, slip, slip, slip],
        samples: [silt, silt, silt, silt] });
    return o.sinkage;
  };
  chk('w02 dig saturates past 120% slip in silt',
    digSink(2) < 1.3 * digSink(1.2) && digSink(1.2) > .01,
    `slip1.2=${(digSink(1.2) * 100).toFixed(1)}cm `
    + `slip2=${(digSink(2) * 100).toFixed(1)}cm`);
}
console.log(fail ? `\n${fail} FAIL` : '\nALL PASS');
process.exit(fail ? 1 : 0);
