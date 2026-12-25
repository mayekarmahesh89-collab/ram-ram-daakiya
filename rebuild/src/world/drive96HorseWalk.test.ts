// Drive96 lane-horse: procedural horse walk/trot/canter gait
// (animalSkinLaw.horsePose) replacing the Drive95 slow-motion
// gallop weight-blend. Gates: footfall sequence per gait, duty,
// no-skate identity, stance toe-track linearity, swing fold,
// angle bounds/continuity, clip/proc weight handover, reverse,
// GLB bone census. Hoof-level metrics on the real GLB bones
// (stance vz 3-13% of ground speed vs 103-128% for the old
// blend) are in the lane REPORT.md probe, not re-run here.
// Run: node --experimental-strip-types src/world/drive96HorseWalk.test.ts
declare const process: any;
// @ts-ignore node builtin in strip-types test
import { readFileSync } from 'node:fs';
import { horsePose, HORSE_FORE_L, HORSE_HIND_L }
  from './animalSkinLaw.ts';

let fails = 0;
const ok = (c: boolean, m: string) => {
  console.log(c ? 'PASS' : 'FAIL', m); if (!c) fails++;
};
const near = (a: number, b: number, e: number) =>
  Math.abs(a - b) <= e;

// Footfall sequence: touchdown cycle frac = offset - .25 (mod 1).
function touchdowns(v: number): number[] {
  const p = horsePose(v, 0);
  return p.offsets.map(o => ((o - .25) % 1 + 1) % 1);
}
{ // walk 1.0 m/s: 4-beat lateral sequence, quarter-cycle apart
  const td = touchdowns(1.0), p = horsePose(1.0, 0);
  ok(near(p.duty, .60, .01), `walk duty .60 (${p.duty.toFixed(2)})`);
  ok(new Set(td.map(t => t.toFixed(2))).size === 4,
    `walk 4 distinct footfalls FL/FR/RL/RR=${td.map(t => t.toFixed(2))}`);
  const sorted = [...td].sort((a, b) => a - b);
  ok(sorted.every((t, i) => near(t, i * .25, .02)),
    'walk footfalls quarter-cycle apart (not gallop pairs)');
}
{ // trot 3.2: diagonal pairs together, duty .40
  const td = touchdowns(3.2), p = horsePose(3.2, 0);
  ok(near(p.duty, .40, .01), `trot duty .40 (${p.duty.toFixed(2)})`);
  ok(near(td[0], td[3], .01) && near(td[1], td[2], .01)
    && near(Math.abs(td[0] - td[1]), .5, .01),
    `trot diagonal pairs FL+RR / FR+RL (${td.map(t => t.toFixed(2))})`);
}
{ // canter 6.5: 3-beat (diagonal pair together), duty .28
  const td = touchdowns(6.5), p = horsePose(6.5, 0);
  ok(near(p.duty, .28, .01), `canter duty .28 (${p.duty.toFixed(2)})`);
  ok(near(td[0], td[3], .01)
    && new Set(td.map(t => t.toFixed(2))).size === 3,
    `canter 3-beat (${td.map(t => t.toFixed(2))})`);
}

// No-skate identity + stride: halfSweep = v*duty/(2*freq),
// stride length v/freq grows walk->gallop, cadence saturates.
for (const v of [.6, 1.0, 1.6, 3.2, 4.8, 6.5]) {
  const p = horsePose(v, 0);
  ok(near(p.halfSweep, v * p.duty / (2 * p.freq), .001),
    `no-skate halfSweep at ${v} m/s (${p.halfSweep.toFixed(3)} m)`);
}
ok(horsePose(1, 0).freq > .6 && horsePose(1, 0).freq < .75
  && horsePose(16.67, 0).freq <= 2.25,
  'cadence walk ~.68Hz, gallop saturates ~2.2Hz (stride grows)');

// Stance toe track: toe-z proxy L*sin(hip) (+knee/fetlock sens)
// must move backward at ~ground speed through mid-stance.
const SENS: [number, number][] = [[.45, .11], [.80, .39]];
for (const v of [1.0, 3.2, 6.5]) {
  const p0 = horsePose(v, 0), N = 480, dt = 1 / (p0.freq * N);
  let worst = 0, n = 0;
  for (let leg = 0; leg < 4; leg++) {
    const L = leg < 2 ? HORSE_FORE_L : HORSE_HIND_L;
    const [sk, sf] = SENS[leg < 2 ? 0 : 1];
    let prev: number | null = null;
    for (let i = 0; i <= N; i++) {
      const phase = 2 * Math.PI * i / N, p = horsePose(v, phase);
      const lp = p.legs[leg];
      const z = L * Math.sin(lp.hip) + sk * Math.sin(lp.knee)
        + sf * Math.sin(lp.fetlock);
      const u = ((i / N - p.offsets[leg] + .25) % 1 + 1) % 1;
      if (prev !== null && lp.stance) {
        const s = u / p.duty;
        if (s > .2 && s < .8) {
          worst = Math.max(worst,
            Math.abs((z - prev) / dt + v) / v); n++;
        }
      }
      prev = z;
    }
  }
  ok(n > 40 && worst < .06,
    `stance toe vz within 6% of ground at ${v} m/s (worst ${(worst * 100).toFixed(1)}%)`);
}

// Swing fold + bounds + continuity (no pops) per gait.
for (const v of [1.0, 3.2, 6.5]) {
  let maxHip = 0, maxStep = 0, foldOk = true, dropOk = true;
  let prev = horsePose(v, 0);
  for (let i = 1; i <= 480; i++) {
    const p = horsePose(v, 2 * Math.PI * i / 480);
    p.legs.forEach((lp, leg) => {
      maxHip = Math.max(maxHip, Math.abs(lp.hip));
      if (!lp.stance && lp.knee > .01) foldOk = false;
      if (lp.drop < 0 || lp.drop > .051) dropOk = false;
      maxStep = Math.max(maxStep,
        Math.abs(lp.hip - prev.legs[leg].hip),
        Math.abs(lp.knee - prev.legs[leg].knee));
    });
    prev = p;
  }
  ok(maxHip < .85, `hip swing bounded at ${v} m/s (${maxHip.toFixed(2)} rad)`);
  ok(foldOk, `swing knee always folds (never hyperextends) at ${v}`);
  ok(dropOk, `leg drop capped at ${v}`);
  ok(maxStep < .03,
    `pose continuous at ${v} m/s (max step ${maxStep.toFixed(3)} rad/frame@480)`);
}

// Idle = bind stand; weights hand over walk->gallop; airborne.
{
  const idle = horsePose(0, 1.3);
  ok(idle.legs.every(l => l.hip === 0 && l.knee === 0
    && l.drop === 0) && idle.clipWeight === 0 && idle.bob === 0,
    'idle is bind stand (no frozen gallop frame, no bob)');
  ok(horsePose(1, 0).clipWeight < .15
    && horsePose(3.2, 0).clipWeight < .2
    && horsePose(16.67, 0).clipWeight === 1,
    'clip weight whisper at walk/trot, full at gallop');
  ok(horsePose(1, 0).procWeight === 1
    && horsePose(6.5, 0).procWeight === 1
    && near(horsePose(16.67, 0).procWeight, .5, .01),
    'procedural legs full walk-canter, 50% blend (Delta A, unmeasured)');
  const air = horsePose(6.5, 0, true);
  ok(air.procWeight === 0 && air.clipWeight >= .9,
    'airborne: clip suspension pose, no leg cycling');
  let mono = true, prevW = -1;
  for (const v of [0, .6, 1.2, 2.2, 3.2, 4.8, 6.5, 9.5, 12, 16.67]) {
    const w = horsePose(v, 0).clipWeight;
    if (w < prevW) mono = false; prevW = w;
  }
  ok(mono, 'clip weight monotonic in speed');
  ok(horsePose(NaN, NaN).clipWeight === 0
    && horsePose(1, NaN).legs.every(l => Number.isFinite(l.hip)),
    'NaN-safe');
}

// Reverse: phase running backward reverses footfall order.
{
  const order = (dir: number) => {
    const seen: number[] = []; let prev = horsePose(1, 0);
    for (let i = 1; i <= 960; i++) {
      const p = horsePose(1, dir * 2 * Math.PI * i / 480);
      p.legs.forEach((lp, leg) => {
        if (lp.stance && !prev.legs[leg].stance) seen.push(leg);
      });
      prev = p;
    }
    return seen.slice(0, 4).join(',');
  };
  const fwd = order(1).split(','), rev = order(-1).split(',');
  // Reverse sequence must be the forward cycle traversed
  // backward (any rotation): consecutive pairs reversed.
  const pairs = new Set(fwd.map((a, i) =>
    `${a}>${fwd[(i + 1) % 4]}`));
  ok(rev.length === 4 && rev.every((a, i) =>
    pairs.has(`${rev[(i + 1) % 4]}>${a}`)),
    `backing reverses footfall order (${order(1)} -> ${order(-1)})`);
}

// Periodicity: pose(phase + 2pi) == pose(phase).
{
  const a = horsePose(3.2, 1.7), b = horsePose(3.2, 1.7 + 2 * Math.PI);
  ok(a.legs.every((l, i) => near(l.hip, b.legs[i].hip, 1e-9)
    && near(l.knee, b.legs[i].knee, 1e-9)),
    'pose periodic in sim phase');
}

// GLB census: bones the overlay needs exist; one gallop clip.
{
  const buf = readFileSync(new URL('../../public/assets/horse.glb',
    import.meta.url));
  const g = JSON.parse(buf.toString('utf8', 20,
    20 + buf.readUInt32LE(12)));
  const names = g.nodes.map((n: any) => n.name ?? '');
  for (const re of [/^upper_arm\.L/, /^forearm\.L/, /^hand\.L/,
      /^upper_arm\.R/, /^forearm\.R/, /^hand\.R/, /^thigh\.L/,
      /^shin\.L/, /^foot\.L/, /^thigh\.R/, /^shin\.R/, /^foot\.R/,
      /^spine\.010/])
    ok(names.some((n: string) => re.test(n)), `horse.glb bone ${re}`);
  ok(g.animations.length === 1
    && g.animations[0].name === 'gallop',
    'horse.glb single gallop clip (procedural walk is code)');
}

console.log(fails ? `${fails} FAILURES` : 'ALL PASS');
process.exit(fails ? 1 : 0);
