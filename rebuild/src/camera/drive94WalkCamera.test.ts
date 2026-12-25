// Drive94 lane WALK-CAMERA (Ratin live, Drive91+walkfix panel:
// "glitches when I'm even walking, screen literally moving too
// much, instability of the camera angles, just simple walk").
// Root cause: the Drive86 on-foot want law limit-cycled. It
// moved footWant the full remaining error just past its .03 rad
// deadband, so footWantRate = step/dt read up to 2.6 rad/s for
// a 2deg correction; turnLead added .09*that = 13deg of lead,
// footWant slewed past heading, sign flipped, repeat forever.
// Probe before fix: after ONE 0.25 s steer tap, chase yaw
// oscillated +-1.5deg at ~2.5 Hz indefinitely on a straight
// walk (lens yaw travel 114deg for an 18deg heading change,
// lens yaw accel 2007deg/s2). These gates pin the settle:
// a straight walk after any turn must be STILL, not swaying.
// Run: node --experimental-strip-types src/camera/drive94WalkCamera.test.ts
declare const process: { exit(code: number): never };
import { ChaseCamera } from './chase.ts';

let fails = 0;
const ok = (n: string, c: boolean, x = '') => {
  console.log(`${c ? 'PASS' : 'FAIL'} ${n} ${x}`); if (!c) fails++; };
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const DEG = 57.2958;

// Walk sim mirroring main.ts stepFoot yaw law (turnCap 2.2 rad/s
// at walk, yaw accel ease-in 7 / stop 16) + chase on foot at
// FOOT_CAM_DISTS[0] = 5.5, pullMinDist 1.6, pitch .24.
function walk(opts: {
  steer?: (t: number) => number; speed?: number;
  headingJitter?: number; terrain?: boolean; T?: number;
}) {
  const cam: any = {
    position: { x: 0, y: 0, z: 0,
      copy(v: any) { this.x = v.x; this.y = v.y; this.z = v.z; } },
    roll: 0, lookAt() {}, rotateZ(a: number) { this.roll = a; },
    fov: 58, updateProjectionMatrix() {} };
  const ch = new ChaseCamera(cam);
  ch.snapTo(0, 5.5); ch.pullMinDist = 1.6; ch.pitch = .24; ch.baseDist = 5.5;
  const speed = opts.speed ?? 1.6, T = opts.T ?? 10, dt = 1 / 60;
  let x = 0, z = 0, heading = 0, yawRate = 0, t = 0;
  let prevLens: number | null = null, prevRate = 0, prevY = 0;
  const m = { settlePP: 0, settleTravel: 0, settleRate: 0,
    maxRate: 0, maxAccel: 0, maxLag: 0, travel: 0, maxYVel: 0,
    fov: 58, roll: 0, endErr: 0 };
  let sMin = Infinity, sMax = -Infinity;
  for (let i = 0; i < T * 60; i++) {
    t += dt;
    const want = (opts.steer?.(t) ?? 0) * 2.2;
    const acc = Math.abs(want) > Math.abs(yawRate) ? 7 : 16;
    yawRate += Math.max(-acc * dt, Math.min(acc * dt, want - yawRate));
    heading += yawRate * dt;
    x += Math.sin(heading) * speed * dt;
    z += Math.cos(heading) * speed * dt;
    const ty = opts.terrain
      ? .06 * Math.sin(z * 1.4) + .04 * Math.sin(z * 3.7 + 1) : 0;
    const h = heading + (opts.headingJitter
      ? opts.headingJitter * Math.sin(i * 2.7) : 0);
    ch.update(dt, t, { x, y: ty, z }, h, speed, 0, true, [], [], 0, 1, null);
    const lens = Math.atan2(x - cam.position.x, z - cam.position.z);
    if (prevLens !== null && t > 1) {
      const rate = wrap(lens - prevLens) / dt;
      m.maxRate = Math.max(m.maxRate, Math.abs(rate));
      m.maxAccel = Math.max(m.maxAccel, Math.abs(rate - prevRate) / dt);
      m.travel += Math.abs(wrap(lens - prevLens));
      m.maxLag = Math.max(m.maxLag, Math.abs(wrap(heading - lens)));
      m.maxYVel = Math.max(m.maxYVel,
        Math.abs(cam.position.y - prevY) / dt);
      prevRate = rate;
      if (t > T - 4) { // settle window: last 4 s, straight walk
        sMin = Math.min(sMin, lens); sMax = Math.max(sMax, lens);
        m.settleTravel += Math.abs(wrap(lens - prevLens));
        m.settleRate = Math.max(m.settleRate, Math.abs(rate));
      }
    }
    prevLens = lens; prevY = cam.position.y;
    m.endErr = Math.abs(wrap(heading - lens));
  }
  m.settlePP = sMax - sMin; m.fov = cam.fov; m.roll = cam.roll;
  return m;
}

// 1. THE bug: one steer tap, then straight walk must settle still.
{
  const m = walk({ steer: t => t > 3 && t < 3.25 ? 1 : 0 });
  ok('Drive94 tap-then-straight: lens settle sway <0.2deg pp (was ~1deg cycle)',
    m.settlePP * DEG < .2, `pp=${(m.settlePP * DEG).toFixed(3)}deg`);
  ok('Drive94 tap-then-straight: settle yaw travel <1deg/4s (was ~40deg)',
    m.settleTravel * DEG < 1, `travel=${(m.settleTravel * DEG).toFixed(3)}deg`);
  ok('Drive94 tap-then-straight: settle yaw rate <2deg/s',
    m.settleRate * DEG < 2, `rate=${(m.settleRate * DEG).toFixed(2)}deg/s`);
  ok('Drive94 tap: total lens travel ~ heading change, no oscillation',
    m.travel * DEG < 30, `travel=${(m.travel * DEG).toFixed(1)}deg`);
  ok('Drive94 tap: lens yaw accel <700deg/s2 (was 2007)',
    m.maxAccel * DEG < 700, `accel=${(m.maxAccel * DEG).toFixed(0)}deg/s2`);
  ok('Drive94 tap: settles behind hero <1deg',
    m.endErr * DEG < 1, `err=${(m.endErr * DEG).toFixed(2)}deg`);
}
// 2. Held turn then release: same stillness, bounded lag/rate.
{
  const m = walk({ steer: t => t > 3 && t < 4 ? 1 : 0 });
  ok('Drive94 hold-turn settle sway <0.2deg pp', m.settlePP * DEG < .2,
    `pp=${(m.settlePP * DEG).toFixed(3)}deg`);
  ok('Drive94 hold-turn max lag <26deg, lens rate <140deg/s',
    m.maxLag * DEG < 26 && m.maxRate * DEG < 140,
    `lag=${(m.maxLag * DEG).toFixed(1)} rate=${(m.maxRate * DEG).toFixed(0)}`);
}
// 3. Heading jitter (collider push-out) must not sway the lens.
{
  const m = walk({ headingJitter: .02 });
  ok('Drive94 heading jitter +-0.02rad: lens rate <3deg/s',
    m.maxRate * DEG < 3, `rate=${(m.maxRate * DEG).toFixed(2)}deg/s`);
}
// 4. Straight open walk: zero yaw motion, no roll, FOV pinned.
{
  const m = walk({});
  ok('Drive94 straight walk: lens yaw travel <0.5deg, roll 0',
    m.travel * DEG < .5 && Math.abs(m.roll) < 1e-9,
    `travel=${(m.travel * DEG).toFixed(3)}deg roll=${m.roll}`);
  const s = walk({ speed: 5 });
  ok('Drive94 sprint on foot: FOV stays base 58 (was +2.9deg pump)',
    Math.abs(s.fov - 58) < .05, `fov=${s.fov.toFixed(2)}`);
}
// 5. Terrain undulation: vertical lens velocity bounded.
{
  const m = walk({ terrain: true });
  ok('Drive94 terrain wiggle: lens Y vel <0.35m/s (was .29 asym sawtooth)',
    m.maxYVel < .35, `yVel=${m.maxYVel.toFixed(2)}m/s`);
}
console.log(fails ? `${fails} FAIL` : 'ALL PASS');
process.exit(fails ? 1 : 0);
