// Drive37 A04 trace: node --experimental-strip-types legIk.test.ts
// Simulates bodies driven at constant / ramped / turning velocity
// and measures what Ratin would see: stance slip, sink/float,
// footfall order, fold, suspension, settle. Headless PASS here is
// necessary, not sufficient — real-Chrome verdict still owed (T1 §7).
declare const process: { exit(code: number): never };
import { GaitPlanner, blendGait, farTierParams, solveTwoBone,
  RIG, LEGS, type Species, type LegId } from './legIk.ts';

let fails = 0;
const ok = (n: string, c: boolean, x = '') => {
  console.log(`${c ? 'PASS' : 'FAIL'} ${n} ${x}`); if (!c) fails++; };
const DT = 1 / 60;
const flat = () => 0;

interface SimResult {
  maxSlip: number;        // m/s, stance hoof horizontal speed
  maxSink: number;        // m below terrain in stance
  maxFloat: number;       // m above terrain in stance (excl. clamp)
  touchdowns: { t: number; leg: LegId }[];
  maxSwingFold: number;   // rad, knee bend in swing
  minStanceBend: number;  // rad, knee bend in stance (small=straight)
  suspensionFrac: number; // fraction of frames with 0 legs in stance
  maxHoofJump: number;    // m per frame, continuity
  maxSegErr: number;      // m, IK segment length error
  nan: boolean;
  finalNeutralErr: number;
}

function sim(sp: Species, secs: number,
    drive: (t: number) => { vx: number; vz: number; yaw: number;
      yawRate: number; mud?: number; restLeg?: LegId | null },
    heightAt: (x: number, z: number) => number = flat,
    warmup = 1.5): SimResult {
  const p = new GaitPlanner(sp, .13);
  let x = 0, z = 0, yaw = 0;
  const r: SimResult = { maxSlip: 0, maxSink: 0, maxFloat: 0,
    touchdowns: [], maxSwingFold: 0, minStanceBend: 9,
    suspensionFrac: 0, maxHoofJump: 0, maxSegErr: 0, nan: false,
    finalNeutralErr: 0 };
  let prevHoof = [{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 },
    { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }];
  let prevStance = [true, true, true, true];
  let susp = 0, frames = 0;
  const rig = RIG[sp];
  for (let t = 0; t < secs; t += DT) {
    const d = drive(t);
    yaw = d.yaw;
    x += d.vx * DT; z += d.vz * DT;
    const pose = p.step(DT, { x, z, yaw, vx: d.vx, vz: d.vz,
      yawRate: d.yawRate, heightAt, mud: d.mud, restLeg: d.restLeg });
    const live = t > warmup;
    if (live) { frames++;
      if (pose.legs.every(L => !L.stance)) susp++; }
    pose.legs.forEach((L, i) => {
      if (![L.hoof.x, L.hoof.y, L.hoof.z, L.knee.x, L.knee.y]
          .every(Number.isFinite)) r.nan = true;
      const jump = Math.hypot(L.hoof.x - prevHoof[i].x,
        L.hoof.y - prevHoof[i].y, L.hoof.z - prevHoof[i].z);
      if (live && t > warmup + DT) r.maxHoofJump =
        Math.max(r.maxHoofJump, jump);
      if (live && L.stance && prevStance[i]) {
        const slip = Math.hypot(L.hoof.x - prevHoof[i].x,
          L.hoof.z - prevHoof[i].z) / DT;
        r.maxSlip = Math.max(r.maxSlip, slip);
        const gy = heightAt(L.hoof.x, L.hoof.z);
        r.maxSink = Math.max(r.maxSink, gy - L.hoof.y);
        if (!L.reachClamped)
          r.maxFloat = Math.max(r.maxFloat, L.hoof.y - gy);
      }
      // Knee bend angle between upper and lower segments.
      const ax = L.hip.x - L.knee.x, ay = L.hip.y - L.knee.y,
        az = L.hip.z - L.knee.z;
      const bx = L.ankle.x - L.knee.x, by = L.ankle.y - L.knee.y,
        bz = L.ankle.z - L.knee.z;
      const cos = (ax * bx + ay * by + az * bz) /
        (Math.hypot(ax, ay, az) * Math.hypot(bx, by, bz) || 1);
      const bend = Math.PI - Math.acos(Math.max(-1, Math.min(1, cos)));
      if (live && !L.stance) r.maxSwingFold =
        Math.max(r.maxSwingFold, bend);
      if (live && L.stance && L.u > .3 && L.u < .7)
        r.minStanceBend = Math.min(r.minStanceBend, bend);
      r.maxSegErr = Math.max(r.maxSegErr,
        Math.abs(Math.hypot(ax, ay, az) - rig.upper),
        Math.abs(Math.hypot(bx, by, bz) - rig.lower));
      if (L.event === 'touchdown' && live)
        r.touchdowns.push({ t, leg: L.id });
      prevHoof[i] = { ...L.hoof }; prevStance[i] = L.stance;
    });
    if (t + DT >= secs) { // neutral error at end (idle settle check)
      const sinY = Math.sin(yaw), cosY = Math.cos(yaw);
      r.finalNeutralErr = Math.max(...pose.legs.map((L, i) => {
        const left = i === 0 || i === 2, fore = i < 2;
        const nx = (left ? 1 : -1) * rig.hipLat * 1.12;
        const nz = fore ? rig.hipFore : -rig.hipFore * rig.hipBackRatio;
        return Math.hypot(L.hoof.x - (x + nx * cosY + nz * sinY),
          L.hoof.z - (z - nx * sinY + nz * cosY));
      }));
    }
  }
  r.suspensionFrac = frames ? susp / frames : 0;
  return r;
}
const straight = (speed: number) => () =>
  ({ vx: 0, vz: speed, yaw: 0, yawRate: 0 }); // yaw 0 => forward +Z

// --- IK unit: segment lengths + pole side + reach clamp ---
{
  const knee = { x: 0, y: 0, z: 0 }, ankle = { x: 0, y: 0, z: 0 };
  solveTwoBone(0, .92, 0, 0, .12, .1, .5, .48, 0, 0, 1, knee, ankle);
  ok('IK foreleg knee poles forward', knee.z > .05, `kneeZ=${knee.z.toFixed(3)}`);
  solveTwoBone(0, .92, 0, 0, .12, -.1, .5, .48, 0, 0, -1, knee, ankle);
  ok('IK hind hock poles backward', knee.z < -.05, `kneeZ=${knee.z.toFixed(3)}`);
  solveTwoBone(0, .92, 0, 0, -2, 0, .5, .48, 0, 0, 1, knee, ankle);
  ok('IK unreachable target clamps, no stretch',
    Math.abs(Math.hypot(ankle.y - .92) - .979) < .01 &&
    Math.abs(Math.hypot(knee.y - .92, knee.z) - .5) < .01,
    `ankleY=${ankle.y.toFixed(3)}`);
}

// --- Gait blend sanity vs T1 §5 ---
{
  const hw = blendGait('horse', 1.05), ht = blendGait('horse', 3.2),
    hg = blendGait('horse', 7.5);
  ok('horse duty walk>trot>gallop', hw.duty > ht.duty && ht.duty > hg.duty,
    `${hw.duty}/${ht.duty}/${hg.duty}`);
  ok('horse freq in T1 bands',
    Math.abs(1.05 / hw.stride - .57) < .15 &&
    Math.abs(3.2 / ht.stride - 1.35) < .25 &&
    Math.abs(7.5 / hg.stride - 1.85) < .35,
    `f=${(1.05 / hw.stride).toFixed(2)}/${(3.2 / ht.stride).toFixed(2)}/${(7.5 / hg.stride).toFixed(2)}Hz`);
  const f = farTierParams('buffalo', .55);
  const sweep = 2 * RIG.buffalo.leg * Math.sin(f.amp);
  const ground = .55 * Math.PI / f.rate;
  ok('far tier sweep==ground (w07 law kept)',
    Math.abs(sweep - ground) < 1e-9, `sweep=${sweep.toFixed(3)}`);
  ok('far tier walk offsets are 4-beat, not diagonal-only',
    new Set(f.offsets.map(o => o.toFixed(2))).size === 4,
    f.offsets.map(o => (o / (2 * Math.PI)).toFixed(2)).join(','));
}

// --- Per-species walk: the Drive35 failure framing ---
const ALL: Species[] = ['buffalo', 'cow', 'horse', 'goat', 'dog'];
for (const sp of ALL) {
  const v = RIG[sp].walkSpeed;
  const r = sim(sp, 12, straight(v), flat, 5); // steady gait, past seed transient
  ok(`${sp} walk stance slip ~0 (world-locked)`, r.maxSlip < .02,
    `slip=${r.maxSlip.toFixed(4)}m/s`);
  ok(`${sp} walk no sink/float >2cm`, r.maxSink < .02 && r.maxFloat < .02,
    `sink=${(r.maxSink * 100).toFixed(1)}cm float=${(r.maxFloat * 100).toFixed(1)}cm`);
  ok(`${sp} walk legs fold in swing, straighter in stance`,
    r.maxSwingFold > .35 && r.minStanceBend < r.maxSwingFold,
    `fold=${r.maxSwingFold.toFixed(2)} stanceBend=${r.minStanceBend.toFixed(2)}rad`);
  ok(`${sp} walk IK segments exact, no NaN, hoof continuous`,
    r.maxSegErr < .002 && !r.nan && r.maxHoofJump < .09,
    `segErr=${r.maxSegErr.toFixed(4)} jump=${r.maxHoofJump.toFixed(3)}m/f`);
  // 4-beat lateral sequence: touchdown order cycles LH LF RH RF.
  const order = r.touchdowns.slice(0, 12).map(d => d.leg);
  const seq = ['LH', 'LF', 'RH', 'RF'];
  const idx = order.map(l => seq.indexOf(l));
  const cyclic = idx.every((v2, i) => i === 0 ||
    v2 === (idx[i - 1] + 1) % 4 || v2 === idx[i - 1]);
  ok(`${sp} walk footfalls lateral-sequence 4-beat`, cyclic && order.length >= 8,
    order.join('>'));
}

// --- Trot diagonal + gallop suspension ---
{
  const r = sim('horse', 8, straight(3.2));
  const td = r.touchdowns;
  let diag = 0, pairs = 0;
  for (let i = 0; i < td.length; i++) for (let j = i + 1; j < td.length; j++)
    if (Math.abs(td[i].t - td[j].t) < .06) { pairs++;
      const a = td[i].leg, b = td[j].leg;
      if ((a === 'LF' && b === 'RH') || (a === 'RH' && b === 'LF') ||
          (a === 'RF' && b === 'LH') || (a === 'LH' && b === 'RF')) diag++; }
  ok('horse trot diagonal pairs land together', pairs > 4 && diag === pairs,
    `pairs=${pairs} diag=${diag} slip=${r.maxSlip.toFixed(3)}`);
  ok('horse trot slip ~0, no sink', r.maxSlip < .02 && r.maxSink < .02);
}
{
  const r = sim('horse', 8, straight(6.5)); // SPEC flee
  ok('horse gallop has suspension (all hooves off ground)',
    r.suspensionFrac > .03, `susp=${(r.suspensionFrac * 100).toFixed(0)}%`);
  ok('horse gallop slip ~0, no sink, continuous',
    r.maxSlip < .03 && r.maxSink < .02 && r.maxHoofJump < .26 && !r.nan, // swing hoof ~2x body speed at gallop
    `slip=${r.maxSlip.toFixed(3)} jump=${r.maxHoofJump.toFixed(3)}`);
  const order = r.touchdowns.slice(0, 10).map(d => d.leg).join('>');
  ok('horse gallop transverse order LH RH .. LF RF',
    /LH>RH/.test(order) && /LF>RF/.test(order), order);
}
{
  const r = sim('dog', 8, straight(4.6));
  ok('dog flee gallop suspension + slip ~0',
    r.suspensionFrac > .02 && r.maxSlip < .03 && !r.nan,
    `susp=${(r.suspensionFrac * 100).toFixed(0)}% slip=${r.maxSlip.toFixed(3)}`);
  const g = sim('goat', 8, straight(3.8));
  ok('goat flee bound slip ~0, no sink',
    g.maxSlip < .03 && g.maxSink < .02 && !g.nan,
    `slip=${g.maxSlip.toFixed(3)}`);
}

// --- Speed ramp walk->trot->gallop->stop, settle to neutral ---
{
  const drive = (t: number) => {
    const v = t < 2 ? .8 : t < 5 ? .8 + (t - 2) * 2 : t < 7 ? 6.8
      : t < 9 ? 6.8 - (t - 7) * 3.4 : 0;
    return { vx: 0, vz: Math.max(0, v), yaw: 0, yawRate: 0 };
  };
  const r = sim('horse', 13, drive, flat, .5);
  ok('ramp up/down no NaN, slip stays ~0', !r.nan && r.maxSlip < .05,
    `slip=${r.maxSlip.toFixed(3)} jump=${r.maxHoofJump.toFixed(3)}`);
  ok('stop settles hooves to neutral (<8cm)',
    r.finalNeutralErr < .08, `err=${(r.finalNeutralErr * 100).toFixed(1)}cm`);
}

// --- Turn in place (buffalo yaw cap) + lateral dodge ---
{
  let yaw = 0;
  const r = sim('buffalo', 7, () => { yaw += .6 * DT;
    return { vx: 0, vz: 0, yaw, yawRate: .6 }; }, flat, 1);
  ok('buffalo turn-in-place steps, slip ~0, no sink',
    r.touchdowns.length >= 4 && r.maxSlip < .02 && r.maxSink < .02 && !r.nan,
    `steps=${r.touchdowns.length} slip=${r.maxSlip.toFixed(3)}`);
}
{
  // Cow sidesteps sideways (+X) at 1.1m/s while facing +Z: hooves
  // must travel sideways, not fore-aft swing over a lateral slide.
  const r = sim('cow', 7, () => ({ vx: 1.1, vz: 0, yaw: 0, yawRate: 0 }));
  ok('cow lateral dodge slip ~0 (steps sideways)',
    r.maxSlip < .02 && r.touchdowns.length >= 6 && !r.nan,
    `slip=${r.maxSlip.toFixed(3)} steps=${r.touchdowns.length}`);
}

// --- Slope + undulating terrain planting ---
{
  const hill = (x: number, z: number) =>
    .35 * Math.sin(z * .22) + .18 * Math.sin(x * .3 + 1.7);
  const r = sim('cow', 10, straight(.6), hill);
  ok('cow undulating ground: hooves plant on terrain',
    r.maxSink < .02 && r.maxFloat < .03 && r.maxSlip < .02 && !r.nan,
    `sink=${(r.maxSink * 100).toFixed(1)}cm float=${(r.maxFloat * 100).toFixed(1)}cm`);
  const slope = (_x: number, z: number) => z * .18; // ~10deg uphill
  const r2 = sim('horse', 8, straight(.8), slope);
  ok('horse uphill plant, no sink/float blowout',
    r2.maxSink < .02 && r2.maxFloat < .04 && !r2.nan,
    `sink=${(r2.maxSink * 100).toFixed(1)} float=${(r2.maxFloat * 100).toFixed(1)}cm`);
}

// --- Mud: shorter stride, higher lift, still planted ---
{
  const dry = blendGait('buffalo', .55);
  const r = sim('buffalo', 8, () =>
    ({ vx: 0, vz: .45, yaw: 0, yawRate: 0, mud: 1 }));
  ok('buffalo mud walk planted, no slip/sink',
    r.maxSlip < .02 && r.maxSink < .02 && !r.nan,
    `dryStride=${dry.stride.toFixed(2)}`);
}

// --- Idle rest leg + determinism ---
{
  const mk = () => { const p = new GaitPlanner('horse', .2);
    let pose = p.step(DT, { x: 0, z: 0, yaw: .4, vx: 0, vz: 0,
      yawRate: 0, heightAt: flat, restLeg: 'RH' });
    for (let t = 0; t < 4; t += DT)
      pose = p.step(DT, { x: 0, z: 0, yaw: .4, vx: 0, vz: 0,
        yawRate: 0, heightAt: flat, restLeg: 'RH' });
    return pose; };
  const a = mk(), b = mk();
  const rh = a.legs[3], lh = a.legs[2];
  ok('idle rested hind: fetlock cocked, load shed, hip roll',
    rh.fetlockDrop > lh.fetlockDrop + .02 && rh.load < lh.load &&
    Math.abs(a.roll) > .01,
    `dropRH=${rh.fetlockDrop.toFixed(3)} dropLH=${lh.fetlockDrop.toFixed(3)} roll=${a.roll.toFixed(3)}`);
  ok('deterministic (same inputs, same pose)',
    JSON.stringify(a.legs.map(l => l.hoof)) ===
    JSON.stringify(b.legs.map(l => l.hoof)));
  ok('leg order LF RF LH RH', a.legs.map(l => l.id).join() === LEGS.join());
}

// --- Perf smoke: 6 near animals, 60s of frames ---
{
  const herd: Species[] = ['horse', 'buffalo', 'cow', 'horse', 'dog', 'goat'];
  const planners = herd.map((sp, i) => new GaitPlanner(sp, i * .17));
  const t0 = Date.now();
  for (let f = 0; f < 3600; f++)
    planners.forEach((p, i) => p.step(DT, { x: i * 3, z: f * .02,
      yaw: .2, vx: 0, vz: 1.2, yawRate: .05,
      heightAt: (x, z) => .1 * Math.sin(x + z) }));
  const ms = Date.now() - t0;
  ok('perf: 6 animals x 3600 frames well under 0.8ms/frame budget',
    ms / 3600 < .8, `${(ms / 3600).toFixed(3)}ms/frame for 6 animals`);
}

console.log(fails ? `\n${fails} FAIL` : '\nALL PASS');
process.exit(fails ? 1 : 0);
