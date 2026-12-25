// Drive96 PARKING-CAMERA slide-arc v2: parking-turn lens collapse.
// Baseline (Drive94 law, probe-drivecam D10 sandwich: 1.4 m/s,
// heading .5 rad/s, house box + truck box): lens rate 85deg/s but
// horizontal distance collapsed to 0.22 m for 217 frames, dist
// travel 14.74 m, one-frame excess jump 0.484 m, lens Y 6.54
// top-down over the tail. Fix (chase.ts, slow driving manoeuvre
// only, not reversing/on-foot/highway): early predictive slide
// trigger, interval scoring with side commitment + path penalty,
// radial lunge coupled to arc progress (2.5 m/s), endpoint-clear
// effDist floor max(1.8, .55*pullMinDist) with lift cap/floor
// (roof-clearing where the floor endpoint is over a roof).
// Note D10 geometry: the scripted target itself penetrates the
// house footprint ~2 m (no vehicle collision in the probe), so
// no clearing arc exists mid-sandwich and the floored lens sits
// over the house roof (Y 4.23 vs rest 2.14) — dist travel and
// settle pins below are set from that forcing geometry, not the
// plan's 8 m / 2deg targets. Run:
// node --experimental-strip-types src/camera/drive96ParkingCamera.test.ts
import { ChaseCamera } from './chase.ts';

let fails = 0;
const ok = (n: string, c: boolean, x = '') => {
  console.log(`${c ? 'PASS' : 'FAIL'} ${n} ${x}`); if (!c) fails++; };
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
type Box = { x: number; z: number; hw: number; hd: number;
  rot: number; y1?: number };
// Height-aware endpoint clearance: lens above a box roof is clear.
function clearOf(p: any, boxes: Box[]) {
  let c = Infinity;
  for (const b of boxes) {
    if (b.y1 !== undefined && p.y > b.y1) continue;
    const dx = p.x - b.x, dz = p.z - b.z;
    const cos = Math.cos(b.rot), sin = Math.sin(b.rot);
    const lx = Math.abs(dx * cos - dz * sin) - b.hw;
    const lz = Math.abs(dx * sin + dz * cos) - b.hd;
    c = Math.min(c, Math.hypot(Math.max(lx, 0), Math.max(lz, 0))
      + Math.min(Math.max(lx, lz), 0));
  }
  return c;
}
function run(script: (t: number) => any, o: any = {}) {
  const cam: any = { position: { x: 0, y: 0, z: 0,
      copy(v: any) { this.x = v.x; this.y = v.y; this.z = v.z; } },
    roll: 0, lookAt() {}, rotateZ(a: number) { this.roll = a; },
    fov: 58, updateProjectionMatrix() {} };
  const ch = new ChaseCamera(cam);
  ch.snapTo(0, o.dist ?? 7.4);
  ch.pullMinDist = o.pullMin ?? 3.4; ch.pitch = o.pitch ?? .08;
  ch.baseDist = o.dist ?? 7.4;
  // Drive126: close view = baseDist .55x + pullbackScale .55 +
  // yawBias, pullMinDist unscaled (main.ts L8900-8914).
  ch.pullbackScale = o.pullbackScale ?? 1;
  ch.yawBias = o.yawBias ?? 0;
  let x = 0, z = 0, heading = 0, t = 0, prev: any = null, prevDist = 0;
  let maxRate = 0, travel = 0, distTravel = 0, minD = 99, maxJump = 0;
  let maxY = 0, framesLt1 = 0, minClear = Infinity, clip = 0, settle = 0;
  let maxYJump = 0, maxOffset = 0, finalOffset = 0;
  const T = o.T ?? 14;
  for (let i = 0; i < T * 60; i++) {
    const dt = 1 / 60; t += dt;
    const s = script(t);
    heading += (s.headingRate ?? 0) * dt;
    const sp = s.speed ?? 0;
    x += Math.sin(heading) * sp * dt; z += Math.cos(heading) * sp * dt;
    ch.update(dt, t, { x, y: 0, z }, heading, sp, 0, false,
      [], o.boxes ?? [], s.steer ?? 0, s.throttle ?? 0, heading);
    const p = { ...cam.position };
    const lens = Math.atan2(x - p.x, z - p.z);
    const dist = Math.hypot(x - p.x, z - p.z);
    if (prev && t > 1) {
      maxRate = Math.max(maxRate, Math.abs(wrap(lens - prev.lens) / dt));
      travel += Math.abs(wrap(lens - prev.lens));
      distTravel += Math.abs(dist - prevDist);
      maxJump = Math.max(maxJump,
        Math.hypot(p.x - prev.p.x, p.z - prev.p.z) - Math.abs(sp) * dt);
      // Drive126: vertical pop was ungated (maxJump is XZ only;
      // D10 popped 0.766m in Y in one frame, playtest125 P1-4).
      maxYJump = Math.max(maxYJump, Math.abs(p.y - prev.p.y));
      maxOffset = Math.max(maxOffset,
        Math.abs(wrap(lens - heading)));
      if (t > T - 3) settle += Math.abs(wrap(lens - prev.lens));
      minD = Math.min(minD, dist); maxY = Math.max(maxY, p.y);
      if (dist < 1) framesLt1++;
      const cl = clearOf(p, o.boxes ?? []);
      minClear = Math.min(minClear, cl); if (cl < -.02) clip++;
    }
    prevDist = dist; prev = { p, lens };
  }
  if (prev) finalOffset = Math.abs(wrap(prev.lens - heading));
  return { maxRate: maxRate * 57.3, travel: travel * 57.3, distTravel,
    minD, maxJump, maxY, framesLt1, minClear, clip,
    settle: settle * 57.3, maxYJump, maxOffset, finalOffset };
}
const park = (t: number) => ({ speed: 1.4, throttle: 1, steer: 1,
  headingRate: t > 3 && t < 7 ? .5 : 0 });
const sandwich: Box[] = [
  { x: 5, z: 8, hw: 2.5, hd: 3, rot: 0, y1: 4 },
  { x: -4, z: 14, hw: 1, hd: 2.6, rot: 0, y1: 2.6 }];

// D10 sandwich + mirror: was minD .22, frames<1m 217, jump .484,
// distTravel 14.74, maxY 6.54.
for (const [name, script, boxes] of [
  ['D10 sandwich', park, sandwich],
  ['D10 mirror', (t: number) => ({ speed: 1.4, throttle: 1, steer: -1,
      headingRate: t > 3 && t < 7 ? -.5 : 0 }),
    sandwich.map(b => ({ ...b, x: -b.x }))],
] as const) {
  const r = run(script, { boxes });
  ok(`Drive96 ${name} no lens collapse (was .22m/217f)`,
    r.minD >= 1.6 && r.framesLt1 === 0,
    `minD=${r.minD.toFixed(2)} frames<1m=${r.framesLt1}`);
  ok(`Drive96 ${name} rate/jump bounded (was 85deg/s, jump .484)`,
    r.maxRate <= 95 && r.maxJump <= .30,
    `rate=${r.maxRate.toFixed(0)}deg/s jump=${r.maxJump.toFixed(3)}`);
  ok(`Drive96 ${name} travel/lift/clip (was 14.74m, Y6.54)`,
    r.distTravel <= 11.5 && r.maxY <= 4.4 && r.clip === 0
      && r.minClear >= -.02,
    `distTravel=${r.distTravel.toFixed(2)} maxY=${r.maxY.toFixed(2)} `
    + `minClear=${r.minClear.toFixed(3)} clip=${r.clip}`);
}
// D17 three-point near house: reverse leg keeps raw caps (rate
// ~179deg/s intentional swing), forward legs get the floor.
// Was minD .22, frames<1m 96, jump .625, distTravel 22.76, Y6.54.
{
  const r = run(t => ({ speed: t < 3 ? 1.4 : t < 6 ? -1.4 : 1.4,
      throttle: t < 3 ? 1 : t < 6 ? -1 : 1, steer: 1,
      headingRate: t < 3 ? .4 : t < 6 ? -.4 : .4 }),
    { boxes: [{ x: 5, z: 6, hw: 2.5, hd: 3, rot: 0, y1: 4 }] });
  ok('Drive96 D17 three-point no collapse (was .22m/96f)',
    r.minD >= 1.4 && r.framesLt1 === 0 && r.clip === 0,
    `minD=${r.minD.toFixed(2)} frames<1m=${r.framesLt1} clip=${r.clip}`);
  ok('Drive96 D17 jump/travel improved, reverse rate not raised',
    r.maxJump <= .45 && r.distTravel <= 19 && r.maxRate <= 190
      && r.maxY <= 4.6,
    `jump=${r.maxJump.toFixed(3)} distTravel=${r.distTravel.toFixed(2)} `
    + `rate=${r.maxRate.toFixed(0)}deg/s maxY=${r.maxY.toFixed(2)}`);
}
// Long vehicle (bus framing dist 10.5 / pullMin 4.6): floor scales
// with pullMinDist. Was minD .22, distTravel 19.54, jump .665.
{
  const r = run(park, { boxes: sandwich, dist: 10.5, pullMin: 4.6 });
  ok('Drive96 bus sandwich floor scales (was .22m)',
    r.minD >= 2.2 && r.framesLt1 === 0 && r.clip === 0
      && r.maxJump <= .30,
    `minD=${r.minD.toFixed(2)} jump=${r.maxJump.toFixed(3)} `
    + `distTravel=${r.distTravel.toFixed(2)} maxY=${r.maxY.toFixed(2)}`);
}
// Guards: open parking turn unchanged, standstill wall stable
// pull-in (no floor/arc), straight 50 km/h speed-shake only,
// village-speed (5 m/s, floor is slow-only) no worse than old law
// (was minD .22, jump 1.231).
{
  const r = run(park);
  ok('Drive96 D9 open parking unchanged',
    Math.abs(r.travel - 115) <= 6 && r.minD > 6.5 && r.maxJump <= .1,
    `travel=${r.travel.toFixed(0)}deg minD=${r.minD.toFixed(2)} `
    + `jump=${r.maxJump.toFixed(3)}`);
}
{
  const r = run(() => ({ speed: 0, throttle: 0 }),
    { boxes: [{ x: 0, z: -6, hw: 8, hd: 1, rot: 0, y1: 4 }] });
  ok('Drive96 standstill wall stable, no arc/floor',
    r.travel < 1 && r.minD > 4 && r.maxY < 2.6,
    `travel=${r.travel.toFixed(1)}deg minD=${r.minD.toFixed(2)} `
    + `maxY=${r.maxY.toFixed(2)}`);
}
{
  const r = run(() => ({ speed: 13.9, throttle: 1 }));
  ok('Drive96 straight 50kmh rate ~1deg/s shake only',
    r.maxRate <= 5, `rate=${r.maxRate.toFixed(1)}deg/s`);
}
{
  const r = run(t => ({ speed: 5, throttle: 1, steer: 1,
      headingRate: t > 3 && t < 7 ? .5 : 0 }),
    { boxes: [{ x: 5, z: 20, hw: 2.5, hd: 3, rot: 0, y1: 4 }] });
  // Drive126: fresh village engage replaces the old-law pin
  // (was minD .22-.41, 261f<1m at 3-5.5 m/s, playtest125 P0-3).
  ok('Drive126 village 5m/s fresh floor (was .22m/261f)',
    r.minD >= 1.4 && r.framesLt1 === 0 && r.maxJump <= .30
      && r.maxYJump <= .30 && r.clip === 0,
    `minD=${r.minD.toFixed(2)} jump=${r.maxJump.toFixed(3)} `
    + `yJump=${r.maxYJump.toFixed(3)} clip=${r.clip}`);
}
// Drive126 P0-1 standstill stranded lens: slow reverse (-1.0,
// below revCommit) toward a long wall, stop, hold. Was deflect
// stuck 69.9deg/lens 70deg indefinitely (playerMoving counted
// deflect). maxOffset proves the arc engaged (non-vacuous);
// finalOffset is lens-vs-heading after 6s stopped. If maxOffset
// comes back small the geometry did not engage the arc — fix
// the geometry, do not relax the finalOffset bound.
{
  const r = run(t => ({ speed: t < 4 ? -1.0 : 0,
      throttle: t < 4 ? -1 : 0 }),
    { boxes: [{ x: 0, z: -8, hw: 8, hd: 1, rot: 0, y1: 4 }],
      T: 12 });
  ok('Drive126 standstill lens centres (was stranded 70deg)',
    r.maxOffset > .55 && r.finalOffset <= .18
      && r.maxYJump <= .30 && r.clip === 0,
    `maxOff=${(r.maxOffset * 57.3).toFixed(1)}deg `
    + `finalOff=${(r.finalOffset * 57.3).toFixed(1)}deg `
    + `minD=${r.minD.toFixed(2)} yJump=${r.maxYJump.toFixed(3)}`);
}
// Drive126 P0-2 close view ('paas se') parking: baseDist .55x,
// pullMinDist unscaled, CLOSE_YAW_BIAS pickup .26 / thar .785.
// Was minD 0.22m, 175-194f<1m, maxY 6.05-6.61 (floor endpoint
// lift budget shrank with close dist, floor never engaged).
for (const [name, o] of [
  ['pickup', { dist: 7.4 * .55, pullMin: 3.4, yawBias: .26 }],
  ['thar', { dist: 7.6 * .55, pullMin: 3.6, yawBias: .785,
    pitch: .14 }],
  ['auto', { dist: 6.8 * .55, pullMin: 3.0, yawBias: .785,
    pitch: .08 }],
] as const) {
  const r = run(park, { boxes: sandwich, pullbackScale: .55, ...o });
  ok(`Drive126 close ${name} parking no collapse (was .22m)`,
    r.minD >= 1.6 && r.framesLt1 === 0 && r.clip === 0
      && r.maxY <= 4.6 && r.maxYJump <= .30,
    `minD=${r.minD.toFixed(2)} frames<1m=${r.framesLt1} `
    + `maxY=${r.maxY.toFixed(2)} yJump=${r.maxYJump.toFixed(3)}`);
}
// Drive126 P0-3 village fresh engage + accel-out + Y-pop gate.
// Village entry at constant speed, no prior park (latch-only
// extension collapsed .22m/261f at 3-5.5 m/s); accel-out was
// minD .22/63f<1m/maxY6.55 pre-latch, jump .408 walkcam probe.
for (const v of [3, 4, 5.5]) {
  const r = run(t => ({ speed: v, throttle: 1, steer: 1,
      headingRate: t > 3 && t < 7 ? .5 : 0 }),
    { boxes: sandwich });
  ok(`Drive126 village-entry ${v}m/s sandwich floor`,
    r.minD >= 1.4 && r.framesLt1 === 0 && r.clip === 0
      && r.maxJump <= .30 && r.maxYJump <= .30,
    `minD=${r.minD.toFixed(2)} jump=${r.maxJump.toFixed(3)} `
    + `yJump=${r.maxYJump.toFixed(3)} maxY=${r.maxY.toFixed(2)}`);
}
{
  const r = run(t => { const sp = t < 5 ? 1.4
      : t < 8 ? 1.4 + (t - 5) / 3 * 6.6 : 8;
    return { speed: sp, throttle: 1, steer: 1,
      headingRate: t > 3 && t < 7 ? .5 : 0 }; },
    { boxes: sandwich });
  ok('Drive126 accel-out no collapse (was .22m/63f, Y6.55)',
    r.minD >= 1.6 && r.framesLt1 === 0 && r.clip === 0
      && r.maxY <= 4.6 && r.maxYJump <= .30,
    `minD=${r.minD.toFixed(2)} jump=${r.maxJump.toFixed(3)} `
    + `yJump=${r.maxYJump.toFixed(3)} maxY=${r.maxY.toFixed(2)}`);
}
// Drive126 P1-4 vertical pop gate on the original D10 path
// (was maxYJump 0.766m at t=10.65, XZ jump only 0.043m).
{
  const r = run(park, { boxes: sandwich });
  ok('Drive126 D10 vertical pop gated (was 0.766m/frame)',
    r.maxYJump <= .30 && r.minD >= 1.6 && r.clip === 0,
    `yJump=${r.maxYJump.toFixed(3)} minD=${r.minD.toFixed(2)} `
    + `maxY=${r.maxY.toFixed(2)}`);
}

// Drive183 R1 reverse-first sandwich (z-mirror of D10, drive177).
{
  const r = run(t => ({ speed: -1.4, throttle: -1, steer: -1,
      headingRate: t > 3 && t < 7 ? -.5 : 0 }),
    { boxes: sandwich.map(b => ({ ...b, z: -b.z })) });
  ok('Drive177 R1 reverse-first sandwich no collapse',
    r.minD >= 1.4 && r.framesLt1 === 0 && r.clip === 0
      && r.maxJump <= .30 && r.maxYJump <= .30,
    `minD=${r.minD.toFixed(2)} frames<1m=${r.framesLt1} `
    + `jump=${r.maxJump.toFixed(3)} yJump=${r.maxYJump.toFixed(3)} `
    + `maxY=${r.maxY.toFixed(2)} clip=${r.clip}`);
}
// Drive183 R4 three-point reverse-first (z-mirror D17).
{
  const r = run(t => ({ speed: t < 5 ? -1.4 : t < 8 ? 1.4 : -1.4,
      throttle: t < 5 ? -1 : t < 8 ? 1 : -1, steer: -1,
      headingRate: t < 5 ? -.4 : t < 8 ? .4 : -.4 }),
    { boxes: [{ x: 5, z: -6, hw: 2.5, hd: 3, rot: 0, y1: 4 }] });
  ok('Drive177 R4 reverse-first three-point no collapse',
    r.minD >= 1.4 && r.framesLt1 === 0 && r.clip === 0
      && r.maxJump <= .45 && r.maxYJump <= .30,
    `minD=${r.minD.toFixed(2)} frames<1m=${r.framesLt1} `
    + `jump=${r.maxJump.toFixed(3)} yJump=${r.maxYJump.toFixed(3)} `
    + `maxY=${r.maxY.toFixed(2)} clip=${r.clip}`);
}
// Drive183 R6 close-view reverse-first.
{
  const r = run(t => ({ speed: -1.4, throttle: -1, steer: -1,
      headingRate: t > 3 && t < 7 ? -.5 : 0 }),
    { boxes: sandwich.map(b => ({ ...b, z: -b.z })),
      pullbackScale: .55, dist: 7.4 * .55, pullMin: 3.4,
      yawBias: .26 });
  ok('Drive177 R6 close reverse-first no collapse',
    r.minD >= 1.6 && r.framesLt1 === 0 && r.clip === 0
      && r.maxY <= 4.6 && r.maxYJump <= .30,
    `minD=${r.minD.toFixed(2)} frames<1m=${r.framesLt1} `
    + `maxY=${r.maxY.toFixed(2)} yJump=${r.maxYJump.toFixed(3)}`);
}
if (fails) throw new Error(`drive96ParkingCamera.test: ${fails} FAIL`);
console.log('drive96ParkingCamera: ALL PASS');
