// Drive42 w08: pickup/carry hand contact (handParcelMm) regression.
// Headless frame-pipeline model only — NOT a realism/feel pass.
// Run: node --experimental-strip-types src/world/carryContact.test.ts
//
// Drive41 capture: handParcel 113mm idle / 223mm walking (1.6 m/s,
// pitchDeg 2.7, carryErrMm 0 — IK hands exactly on target). Audit:
//  1. Floor ~100mm by construction: wrist midpoint is authored
//     .10 below / .01 behind the box centre (all parcel kinds).
//  2. Idle 113 = group pitch .035 (carry lean) pitching the IK
//     hands about the ground origin while heroLocal() placed the
//     parcel unpitched. Slope pitch .12 -> 171mm rendered.
//  3. Walking 223 = mostly probe artefact: b5Probe ran ~500 lines
//     BEFORE parcelMesh.position was rewritten, so it compared
//     this frame's hands with last frame's parcel: speed*frameDt
//     trail = 160mm at walk under the .1s dt clamp (SwiftShader
//     capture fps ~0-1), 27mm @60fps / 53mm @30fps real Chrome.
//  4. Rendered parcel also led the interpolated hero group by up
//     to (1-alpha)*speed/60 (raw sim v vs interp ix/iz/ih).
// Fix (main.ts): heroLocal/heroDir ride hero.group matrixWorld on
// foot; updateParcelMesh() runs before b5Probe; LoadLag delta is
// applied to hand targets too. This test models old vs new
// placement across pitch/roll/speed/frameDt and gates new <150mm
// walking (expect ~101mm = authored floor) with excess <40mm.
declare const process: { exit(code: number): never };
import { carryPose, LoadLag, type V3 } from './carryPose.ts';

let fails = 0;
const ok = (n: string, c: boolean, x = '') => {
  console.log(`${c ? 'PASS' : 'FAIL'} ${n} ${x}`); if (!c) fails++; };
const dist = (a: V3, b: V3) =>
  Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

// YXZ group rotation (yaw 0 here: heading south runway, Drive41
// shot 04): R = Rx(pitch) * Rz(roll), applied about ground origin.
const rot = (p: V3, pitch: number, roll: number): V3 => {
  const [x, y, z] = p;
  const x1 = x * Math.cos(roll) - y * Math.sin(roll);
  const y1 = x * Math.sin(roll) + y * Math.cos(roll);
  return [x1, y1 * Math.cos(pitch) - z * Math.sin(pitch),
    y1 * Math.sin(pitch) + z * Math.cos(pitch)];
};

interface Frame { oldProbe: number; oldRendered: number;
  next: number; excess: number }
// One steady-carry frame, hero walking +Z at `speed`, group at
// origin (interp), sim v ahead by (1-alpha)*speed/60 (alpha .5
// mid), parcel probe reading last frame's write (trails by
// speed*frameDt), LoadLag stepped at frameDt, gait phase swept
// by caller. Pelvis-drop-after-carry (<=12mm, assets foot IK) is
// added to `next` as a worst-case hand drop.
function frame(speed: number, pitch: number, roll: number,
               frameDt: number, phase: number, lag: LoadLag): Frame {
  const pose = carryPose({ kind: 'parcel-normal', speed, phase,
    carryT: 9, seed: .37 });
  const loadLagged = lag.step(pose.loadPos, 'parcel-normal', frameDt);
  const lagD = sub(loadLagged, pose.loadPos);
  const handMid: V3 = [(pose.handL[0] + pose.handR[0]) / 2,
    (pose.handL[1] + pose.handR[1]) / 2,
    (pose.handL[2] + pose.handR[2]) / 2];
  const handWorld = rot(handMid, pitch, roll); // IK hands: pitched
  const lead = .5 * speed / 60;                // raw v vs interp
  const oldRendered: V3 = [loadLagged[0], loadLagged[1],
    loadLagged[2] + lead];                    // heroLocal: unpitched
  const oldProbe: V3 = [oldRendered[0], oldRendered[1],
    oldRendered[2] - speed * frameDt];         // last frame's write
  const newParcel = rot(loadLagged, pitch, roll); // group matrixWorld
  const newHand = add(rot(add(handMid, lagD), pitch, roll),
    [0, -.012, 0]);                            // + foot-IK pelvis drop
  const expected = add(newParcel, rot([0, -.10, -.01], pitch, roll));
  return { oldProbe: dist(handWorld, oldProbe),
    oldRendered: dist(handWorld, oldRendered),
    next: dist(newHand, newParcel),
    excess: dist(newHand, expected) };
}

function sweep(speed: number, pitch: number, roll: number,
               frameDt: number) {
  const lag = new LoadLag();
  let m: Frame = { oldProbe: 0, oldRendered: 0, next: 0, excess: 0 };
  for (let i = 0; i < 600; i++) {
    const f = frame(speed, pitch, roll, frameDt,
      i * frameDt * speed / .95 * Math.PI, lag);
    if (i > 120) for (const k of Object.keys(m) as (keyof Frame)[])
      m[k] = Math.max(m[k], f[k]);
  }
  return m;
}
const mm = (v: number) => `${(v * 1000).toFixed(0)}mm`;

// Reproduce Drive41: idle pitch .035 -> ~113; walk 1.6, pitch
// .047, dt clamp .1 -> old probe ~223, new ~floor.
{
  const idle = sweep(0, .035, 0, 1 / 60);
  ok('repro idle handParcel ~113mm', idle.oldRendered > .105
    && idle.oldRendered < .12, mm(idle.oldRendered));
  const walk = sweep(1.6, .047, 0, .1);
  ok('repro Drive41 walk old probe >=200mm', walk.oldProbe >= .20,
    mm(walk.oldProbe));
  ok('walk new handParcel <150mm (dt clamp)', walk.next < .15,
    mm(walk.next));
  ok('walk new excess <40mm', walk.excess < .04, mm(walk.excess));
}
// Real-Chrome frame rates, slope, roll, sprint: new stays <150.
for (const [tag, speed, pitch, roll, dt] of [
  ['walk 60fps', 1.6, .047, 0, 1 / 60],
  ['walk 30fps', 1.6, .047, 0, 1 / 30],
  ['walk slope pitch .15', 1.6, .15, .03, 1 / 30],
  ['walk roll .08', 1.6, .047, .08, 1 / 30],
  ['run 2.8 30fps', 2.8, .06, 0, 1 / 30],
  ['sprint 4.6 30fps', 4.6, .08, 0, 1 / 30],
  ['sprint 4.6 dt clamp', 4.6, .08, 0, .1],
] as const) {
  const f = sweep(speed, pitch, roll, dt);
  ok(`${tag} new <150mm`, f.next < .15,
    `new=${mm(f.next)} excess=${mm(f.excess)} oldProbe=${mm(f.oldProbe)} oldRendered=${mm(f.oldRendered)}`);
  ok(`${tag} excess <40mm`, f.excess < .04, mm(f.excess));
}
// Old rendered (not just probe) breaks 150 on slope: the visual
// half of the bug, fixed by group-matrix placement.
{
  const f = sweep(1.6, .15, .03, 1 / 60);
  ok('old rendered slope >150mm (visual bug)', f.oldRendered > .15,
    mm(f.oldRendered));
}

console.log(fails ? `carryContact: ${fails} FAIL`
  : 'carryContact: ALL PASS');
process.exit(fails ? 1 : 0);
