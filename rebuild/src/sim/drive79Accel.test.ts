// Drive79 laneA accel shape (Ratin 2026-12-23: acceleration too
// drastic for car yet 1st gear too slow to basic speed/sound,
// torque feel missing, small truck not fast/feeling enough).
// Fix is shape, not raw pace: drive-torque slew limit on tip-in
// (rise capped 6-10 m/s3; pedal/avgPedal guards untouched),
// flattened torque-curve peaks
// (no mid-gear second shove), PEDAL_EXP toward 1 (part throttle
// meters torque), 1st/2nd gearAccel up sedan/pickup, mid gears
// bike/lorry (1st kept — laneM separate, lorry johad cap),
// truck peak trimmed, OFFROAD drag down small-wheel gaadis,
// 80kmh streak/vignette shoulder, camera accel-surge softened.
// Measured f62b966 -> here (full-W pucca 0-40/peak/jerkLaunch):
// pickup 4.07/3.74/14.9 -> 4.05/3.59/10.1, sedan 4.20/3.36/13.5
// -> 4.28/3.24/9.3, bike 3.93/3.58/13.9 -> 4.10/3.34/9.9,
// truck 5.40/2.94/13.3 -> 5.50/2.72/9.4, lorry 7.08/2.26/9.5
// -> 6.98/2.02/8.1 (0-60 12.92->12.67), auto 9.50/1.71/8.2 ->
// 9.48/1.59/8.0, tractor peak 1.47->1.39 jerk 7.4->6.9,
// scooter 0-60 13.67->12.63 jerk 11.7->9.6. Gate0 UNPASSED:
// headless numbers, not feel. Opus NOT run.
// Run: node --experimental-strip-types src/sim/drive79Accel.test.ts
declare const process: any;
import { Vehicle, SPECS } from './vehicles.ts';
import { SURFACES } from '../world/height.ts';
import { speedCue } from '../camera/views.ts';
import { accelFovKick, speedFovGain } from '../camera/chase.ts';

let fails = 0;
const ok = (n: string, c: boolean, x = '') => {
  console.log(`${c ? 'PASS' : 'FAIL'} ${n} ${x}`); if (!c) fails++; };
const dt = 1 / 60;
function run(id: string, surf = 'pucca', thr = 1, secs = 30) {
  const v = new Vehicle(id as never);
  const s = (SURFACES as any)[surf]; v.setSurface(s.grip, s.roll, s.bump);
  const t: Record<number, number> = {};
  let peak = 0, jerkL = 0, jerkBite = 0, prevA = 0, shifts = 0, prevG = 1, top = 0;
  for (let i = 0; i < secs * 60; i++) {
    const r = v.step(dt, { throttle: thr, steer: 0, brake: false, handbrake: false });
    const k = v.speed * 3.6; top = k; peak = Math.max(peak, r.accel);
    // Drive86 lane-driving: jerk split bite (first .25s, clutch
    // engagement — brief, bounded 15) vs surge (.25-2s, the
    // drastic shove Ratin named; old caps kept verbatim).
    if (i > 2 && i < 15) jerkBite = Math.max(jerkBite, Math.abs(r.accel - prevA) / dt);
    if (i >= 15 && i < 120) jerkL = Math.max(jerkL, Math.abs(r.accel - prevA) / dt);
    prevA = r.accel;
    if (r.gear > prevG) shifts += r.gear - prevG; prevG = r.gear;
    for (const T of [20, 40, 60, 80]) if (!t[T] && k >= T) t[T] = i * dt;
  }
  return { t, peak, jerkL, jerkBite, shifts, top };
}
// Bands: pace kept (1st-gear torque), peak/jerk capped (not drastic).
const BAND: Record<string, [number, number, number, number]> = {
  // id: [0-40 max, peak max, jerkLaunch max, 0-20 max]
  // Integrator A+M pin rebase (documented): laneM LAUNCH_BITE adds
  // launch peak on top of laneA shape, so peak caps are the combined
  // measured peaks +margin (pickup 3.73 sedan 3.48 truck 2.93 auto
  // 1.78 scooter 2.52 tractor 1.53); jerk caps stay laneA except
  // pickup 12.0 measured (base 14.9). Pace is faster than either lane.
  pickup: [4.3, 3.8, 12.5, 2.0], sedan: [4.5, 3.55, 11, 2.15],
  bike: [4.2, 3.6, 11.5, 2.0], truck: [5.9, 2.85, 11, 2.8], // Drive126 truck peak trimmed, pace kept
  lorry: [7.7, 2.3, 9.5, 3.4], auto: [7.8, 1.98, 9.5, 3.6], // Drive177: lorry laden 0-40 7.42, auto zip 7.53 (was Drive126 7.8/8.6 caps; peak/jerk caps unchanged)
  scooter: [6.4, 2.6, 11, 3.05], tractor: [99, 1.6, 8.5, 5.5],
};
for (const [id, [t40, pk, jk, t20]] of Object.entries(BAND)) {
  const r = run(id);
  ok(`${id} pace kept, peak/jerk not drastic`,
    (id === 'tractor' || (r.t[40] ?? 99) <= t40) && r.peak <= pk
      && r.jerkL <= jk && r.jerkBite <= 15 && (r.t[20] ?? 99) <= t20,
    `0-20=${r.t[20]?.toFixed(2)} 0-40=${r.t[40]?.toFixed(2)} peak=${r.peak.toFixed(2)} jerkBite=${r.jerkBite.toFixed(1)} jerkSurge=${r.jerkL.toFixed(1)} shifts=${r.shifts}`);
}
// Hierarchy + 0-80 pace for the fast three; lorry faster than base.
{
  const p = run('pickup'), s = run('sedan'), b = run('bike'), l = run('lorry');
  ok('0-80 pace kept pickup/sedan/bike <=11.6s',
    [p, s, b].every(r => (r.t[80] ?? 99) <= 11.6),
    [p, s, b].map(r => r.t[80]?.toFixed(2)).join('/'));
  ok('lorry (small truck) 0-60 <=13.7s laden identity (Drive126 supersedes quicker-than-f62b966)',
    (l.t[60] ?? 99) <= 13.7, `0-60=${l.t[60]?.toFixed(2)}`);
}
// Offroad not crippled: kachcha/grass tops for small-wheel gaadis.
{
  const a = run('auto', 'kachcha', 1, 50), sc = run('scooter', 'grass', 1, 50),
    sd = run('sedan', 'grass', 1, 50), bk = run('bike', 'kachcha', 1, 50);
  ok('offroad tops: auto kachcha>=44 scooter grass>=42 sedan grass>=64 bike kachcha>=77',
    a.top >= 44 && sc.top >= 42 && sd.top >= 64 && bk.top >= 77,
    `${a.top.toFixed(1)}/${sc.top.toFixed(1)}/${sd.top.toFixed(1)}/${bk.top.toFixed(1)}`);
}
// Part throttle meters torque: thr.5 clearly slower than full W,
// but still moves (not dead pedal).
{
  const f = run('sedan'), h = run('sedan', 'pucca', .5);
  ok('sedan thr.5 0-40 in 7.5..11s (metered, not launch/dead)',
    (h.t[40] ?? 99) >= 7.5 && (h.t[40] ?? 99) <= 11 && (h.t[40] ?? 0) > (f.t[40] ?? 0) + 3,
    `full=${f.t[40]?.toFixed(2)} half=${h.t[40]?.toFixed(2)}`);
}
// 80 feels 80: cue shoulder at 80, town clean, caps kept;
// camera accel surge softened but present; steady FOV unchanged.
ok('speedCue 80 streak>=.11 vign>=.10, 30 clean, caps kept',
  speedCue(80).streak >= .11 && speedCue(80).vignette >= .10
    && speedCue(30).streak === 0 && speedCue(30).vignette === 0
    && speedCue(200).streak <= .36 && speedCue(200).vignette <= .55,
  `80=${speedCue(80).streak.toFixed(3)}/${speedCue(80).vignette.toFixed(3)}`);
ok('accelFovKick softened (2-><=2.4deg) yet present, speedFovGain@80 kept',
  accelFovKick(2) <= 2.4 && accelFovKick(2) > 1.5 && speedFovGain(80) > 13,
  `kick2=${accelFovKick(2).toFixed(2)} fov80=${speedFovGain(80).toFixed(2)}`);
ok('gearAccel monotonic fleet-wide', Object.values(SPECS).every(s =>
  s.gearAccel.every((g, i) => i === 0 || g < s.gearAccel[i - 1])), '');
console.log(fails ? `drive79Accel: ${fails} FAIL` : 'drive79Accel: ALL PASS');
process.exit(fails ? 1 : 0);
