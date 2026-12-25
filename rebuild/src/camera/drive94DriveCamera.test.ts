// Drive94 lane WALK-CAMERA extension (Ratin live 10:16 GMT:
// "driving camera angles also glitch, automatic camera changes
// depending what he's doing, lots of glitches, no glitch in
// driving camera"). Probe before fix (pickup framing, 60 fps):
//  - brake to a stop with S held: reverse swing engaged at
//    +0.35 m/s still rolling forward, lens rate spike 36deg/s
//  - 0.3 s S tap at a standstill, car never moved: lens swung
//    22deg at 138deg/s and back
//  - throttle wiggle while rolling back at -1.5 m/s: want
//    flipped 180deg each tap, 1968deg lens travel in 13 s
//  - slow crawl brake in creep traffic: 85deg/s flip spike
// Fix is mode hysteresis only: genuine reverse (speed <-0.25)
// still engages at once and swings at the gated rate; taps,
// brake-stops and W taps mid-reverse-roll no longer flip it.
// Run: node --experimental-strip-types src/camera/drive94DriveCamera.test.ts
declare const process: { exit(code: number): never };
import { ChaseCamera } from './chase.ts';

let fails = 0;
const ok = (n: string, c: boolean, x = '') => {
  console.log(`${c ? 'PASS' : 'FAIL'} ${n} ${x}`); if (!c) fails++; };
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const DEG = 57.2958;

type S = { speed?: number; throttle?: number; steer?: number;
  headingRate?: number; slip?: number };
function drive(script: (t: number) => S, boxes: any[] = [], T = 14) {
  const cam: any = {
    position: { x: 0, y: 0, z: 0,
      copy(v: any) { this.x = v.x; this.y = v.y; this.z = v.z; } },
    roll: 0, lookAt() {}, rotateZ(a: number) { this.roll = a; },
    fov: 58, updateProjectionMatrix() {} };
  const ch = new ChaseCamera(cam);
  ch.snapTo(0, 7.4); ch.pullMinDist = 3.4; ch.pitch = .08; ch.baseDist = 7.4;
  let x = 0, z = 0, heading = 0, t = 0;
  let prevLens: number | null = null, prevRate = 0, prevSign = 0;
  const m = { maxRate: 0, maxAccel: 0, travel: 0, flips: 0, endLens: 0 };
  for (let i = 0; i < T * 60; i++) {
    const dt = 1 / 60; t += dt; const s = script(t);
    heading += (s.headingRate ?? 0) * dt;
    const sp = s.speed ?? 0;
    x += Math.sin(heading) * sp * dt; z += Math.cos(heading) * sp * dt;
    ch.update(dt, t, { x, y: 0, z }, heading, sp, s.slip ?? 0, false,
      [], boxes, s.steer ?? 0, s.throttle ?? 0, heading);
    const lens = Math.atan2(x - cam.position.x, z - cam.position.z);
    if (prevLens !== null && t > 1) {
      const rate = wrap(lens - prevLens) / dt;
      m.maxRate = Math.max(m.maxRate, Math.abs(rate));
      m.maxAccel = Math.max(m.maxAccel, Math.abs(rate - prevRate) / dt);
      m.travel += Math.abs(wrap(lens - prevLens));
      const sgn = Math.sign(rate);
      if (sgn && prevSign && sgn !== prevSign && Math.abs(rate) > .05) m.flips++;
      if (sgn) prevSign = sgn;
      prevRate = rate;
    }
    prevLens = lens; m.endLens = lens;
  }
  return m;
}

{ // brake to stop, S held through the stop, then sit
  const m = drive(t => ({ speed: t < 3 ? 11 : t < 5 ? 11 - (t - 3) * 5.5 : 0,
    throttle: t < 3 ? 1 : t < 5 ? -1 : 0 }));
  ok('Drive94 brake-to-stop: no reverse flip (travel <2deg, was 4 + 36deg/s spike)',
    m.travel * DEG < 2 && m.maxRate * DEG < 10,
    `travel=${(m.travel * DEG).toFixed(2)}deg rate=${(m.maxRate * DEG).toFixed(1)}deg/s`);
}
{ // S tap at standstill, car never moves
  const m = drive(t => ({ speed: 0, throttle: t > 3 && t < 3.3 ? -1 : 0 }));
  ok('Drive94 S tap .3s standstill: lens still (travel <1deg, was 22deg @138deg/s)',
    m.travel * DEG < 1, `travel=${(m.travel * DEG).toFixed(2)}deg`);
}
{ // throttle wiggle while rolling back
  const m = drive(t => ({ speed: -1.5,
    throttle: Math.floor(t / .5) % 2 ? 1 : -1 }));
  ok('Drive94 W/S wiggle rolling back: no flip-flop (travel <90deg, was 1968)',
    m.travel * DEG < 90 && m.flips === 0,
    `travel=${(m.travel * DEG).toFixed(0)}deg flips=${m.flips}`);
}
{ // creep traffic: crawl brake, release, creep forward, repeat
  const m = drive(t => { const ph = t % 4.5;
    return ph < 1.5 ? { speed: 2 - ph * 1.33, throttle: -1 }
      : ph < 2.5 ? { speed: 0, throttle: 0 }
      : { speed: (ph - 2.5) * 1, throttle: 1 }; });
  ok('Drive94 creep traffic: no camera flips (travel <2deg, was 27 @85deg/s)',
    m.travel * DEG < 2 && m.maxRate * DEG < 10,
    `travel=${(m.travel * DEG).toFixed(2)}deg rate=${(m.maxRate * DEG).toFixed(1)}deg/s`);
}
{ // genuine reverse still swings fully, then W pull-away swings home
  const m = drive(t => ({ speed: t < 3 ? 0 : t < 5 ? -2.8 : t < 6 ? 0 : 6,
    throttle: t < 3 ? 0 : t < 5 ? -1 : 1 }));
  ok('Drive94 genuine reverse + pull-away: full swing both ways, settles home',
    m.travel * DEG > 300 && Math.abs(wrap(m.endLens)) * DEG < 2,
    `travel=${(m.travel * DEG).toFixed(0)}deg end=${(Math.abs(wrap(m.endLens)) * DEG).toFixed(2)}deg`);
}
{ // straight drive: no yaw wander beyond speed-shake micro motion
  const m = drive(() => ({ speed: 13.9, throttle: 1 }));
  ok('Drive94 straight 50kmh: lens rate <5deg/s, no flips',
    m.maxRate * DEG < 5 && m.flips === 0,
    `rate=${(m.maxRate * DEG).toFixed(1)}deg/s`);
}
{ // parking turn beside house+truck: slide engage bounded
  const m = drive(t => ({ speed: 1.4, throttle: 1, steer: 1,
      headingRate: t > 3 && t < 7 ? .5 : 0 }),
    [{ x: 5, z: 8, hw: 2.5, hd: 3, rot: 0, y1: 4 },
     { x: -4, z: 14, hw: 1, hd: 2.6, rot: 0, y1: 2.6 }]);
  ok('Drive94 parking turn near geometry: lens rate <110deg/s (was 172)',
    m.maxRate * DEG < 110, `rate=${(m.maxRate * DEG).toFixed(0)}deg/s`);
}
console.log(fails ? `${fails} FAIL` : 'ALL PASS');
process.exit(fails ? 1 : 0);
