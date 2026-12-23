// Drive72 lane03 camera+jump (Ratin: camera angles glitch,
// bridge walking camera auto-changes, jumping bad). Root causes
// measured on HEAD 4c17247: (1) pull-in was pure XZ — bridge
// parapets (.88 m), abutments (top -.02 m) and wing walls
// occluded like houses: bridge walk collapsed lens to 0.21 m /
// y5.01, 5.16 m one-frame jump, 132deg deflect. Now height-
// aware sightline occlusion. (2) Slide-around arced 90deg at a
// standstill backed to a wall (trace shake rollWall .033) and
// unwound at 18.61 m/s (trace pull-out); slide now needs player
// motion/drag and unwind is tangential-capped. (3) Jump pose
// pitch snapped 13.3deg and squash .725 in one frame; pose
// channels ease, squash ramps, jump landing no longer thumps
// the lens. Includes Drive71 lane08 patch as base.
// Run: node --experimental-strip-types src/camera/drive72CameraJump.test.ts
import { ChaseCamera } from './chase.ts';
import { createJump, pressJump, releaseJump, stepJump, jumpPose }
  from '../world/heroActions.ts';

let fails = 0;
const ok = (n: string, c: boolean, x = '') => {
  console.log(`${c ? 'PASS' : 'FAIL'} ${n} ${x}`); if (!c) fails++; };
const mk = (bd = 5.5, pm = 1.6) => {
  const cam: any = { pos: { x: 0, y: 0, z: 0 }, roll: 0, fov: 58 };
  cam.position = { copy: (v: any) => { cam.pos = { ...v }; } };
  cam.lookAt = () => {}; cam.rotateZ = (a: number) => { cam.roll = a; };
  cam.updateProjectionMatrix = () => {};
  const c = new ChaseCamera(cam); c.baseDist = bd; c.pullMinDist = pm;
  return { c, cam };
};

// Bridge geometry as main passes it (testLoop colliders):
// parapet capsules -> legacy segment circles r.25 y[.1,.88],
// abutment boxes y[-.52,-.02], deck x=95 z[-5.3,5.3].
const bridgeObs: any[] = [], bridgeBoxes: any[] = [];
for (const e of [-1, 1]) for (let z = -5.3; z <= 5.31; z += .5)
  bridgeObs.push({ x: 95 + e * 4.35, z, r: .25, y0: .1, y1: .88 });
for (const zs of [-1, 1])
  bridgeBoxes.push({ x: 95, z: zs * 4.95, hw: 4.8, hd: .425, rot: 0, y0: -.52, y1: -.02 });
function bridgeRun(x: number, turn: boolean) {
  const { c, cam } = mk(); c.snapTo(0, 5.5);
  let minD = 1e9, maxY = 0, maxJump = 0, maxDefl = 0, prev = { ...cam.pos };
  for (let i = 0; i < 60 * 14; i++) {
    const z = turn ? 0 : -9 + 1.6 * i / 60;
    const h = turn ? Math.max(0, (i - 120) / 60 * .8) : 0;
    c.update(1 / 60, i / 60, { x, y: .105, z }, h,
      turn ? 0 : 1.6, 0, true, bridgeObs, bridgeBoxes, 0, 1, null);
    minD = Math.min(minD, Math.hypot(cam.pos.x - x, cam.pos.z - z));
    maxY = Math.max(maxY, cam.pos.y);
    if (i > 60) maxJump = Math.max(maxJump, Math.hypot(
      cam.pos.x - prev.x, cam.pos.y - prev.y, cam.pos.z - prev.z));
    maxDefl = Math.max(maxDefl, Math.abs(c.viewYaw - c.yaw));
    prev = { ...cam.pos };
  }
  return { minD, maxY, maxJump, maxDefl };
}
{
  const centre = bridgeRun(95, false), edge = bridgeRun(98.8, false),
    turn = bridgeRun(95, true);
  ok('Drive72 bridge walk centre: no collapse/snap/deflect',
    centre.minD > 4 && centre.maxJump < .1 && centre.maxDefl < .05,
    `minD=${centre.minD.toFixed(2)} jump=${centre.maxJump.toFixed(3)} defl=${(centre.maxDefl * 57.3).toFixed(1)}deg`);
  ok('Drive72 bridge walk near parapet: camera unchanged',
    edge.minD > 4 && edge.maxJump < .1 && edge.maxDefl < .05,
    `minD=${edge.minD.toFixed(2)} jump=${edge.maxJump.toFixed(3)}`);
  ok('Drive72 bridge turn: bounded, no top-down',
    turn.minD > 3.5 && turn.maxY < 3.4 && turn.maxJump < .15,
    `minD=${turn.minD.toFixed(2)} maxY=${turn.maxY.toFixed(2)} jump=${turn.maxJump.toFixed(3)}`);
}
// Sightline: low fence/crate ignored, tall wall + overhead sign
// at lens height still occlude, high sign clears.
{
  const run = (boxes: any[]) => {
    const { c, cam } = mk(); c.snapTo(0, 5.5);
    for (let i = 0; i < 300; i++)
      c.update(1 / 60, i / 60, { x: 0, y: 0, z: 0 }, 0, 0, 0, true, [], boxes, 0, 0, null);
    return Math.hypot(cam.pos.x, cam.pos.z);
  };
  const fence = run([{ x: 0, z: -2.5, hw: 4, hd: .15, rot: 0, y0: 0, y1: 1.0 }]);
  const wall = run([{ x: 0, z: -2.5, hw: 4, hd: .3, rot: 0, y0: 0, y1: 3.2 }]);
  const signHi = run([{ x: 0, z: -2.5, hw: 4, hd: .1, rot: 0, y0: 3.4, y1: 4.2 }]);
  ok('Drive72 low fence does not move camera, tall wall does',
    fence > 4.5 && wall < 3, `fenceD=${fence.toFixed(2)} wallD=${wall.toFixed(2)}`);
  ok('Drive72 overhead sign above sightline ignored', signHi > 4.5,
    `signD=${signHi.toFixed(2)}`);
}
// Standstill wall: no unprompted arc; shake roll absorbs clamp;
// pull-out bounded (trace Drive19 scenarios).
{
  const wall = [{ x: 0, z: -2.8, hw: 6, hd: 2, rot: 0 }];
  const { c, cam } = mk(7.4, 3.4); let maxRoll = 0;
  for (let i = 0; i < 1200; i++) {
    c.addTrauma(1); cam.roll = 0;
    c.update(1 / 60, i / 60, { x: 0, y: 0, z: 0 }, 0, 0, 0, false, [], wall, 0, 0, null);
    maxRoll = Math.max(maxRoll, Math.abs(cam.roll));
  }
  ok('Drive72 standstill wall: centred pull-in, shake roll absorbs',
    Math.abs(c.viewYaw - c.yaw) < .02 && maxRoll > .05,
    `defl=${((c.viewYaw - c.yaw) * 57.3).toFixed(1)}deg roll=${maxRoll.toFixed(3)}`);
  const m = mk(7.4, 3.4), wall2 = [{ x: 0, z: -4, hw: 6, hd: 2, rot: 0 }];
  for (let i = 0; i < 300; i++)
    m.c.update(1 / 60, i / 60, { x: 0, y: 0, z: 0 }, 0, 0, 0, false, [], wall2, 0, 0, null);
  let prevZ = m.cam.pos.z, maxOut = 0;
  for (let i = 0; i < 300; i++) {
    m.c.update(1 / 60, 5 + i / 60, { x: 0, y: 0, z: 0 }, 0, 0, 0, false, [], [], 0, 0, null);
    maxOut = Math.max(maxOut, Math.abs(m.cam.pos.z - prevZ) * 60);
    prevZ = m.cam.pos.z;
  }
  ok('Drive72 pull-out bounded (was 18.61 m/s)', maxOut <= 3.4,
    `maxOut=${maxOut.toFixed(2)}m/s`);
}
// Jump measured: apex/air/landing + eased pose/squash + lens.
{
  const measure = (relAt: number, scale = 1) => {
    const s = createJump(0); pressJump(s);
    let apex = 0, air = 0, landVy = 0, prevPitch = 0, maxPitchStep = 0,
      prevSq = 0, maxSqStep = 0, peakSq = 0;
    for (let i = 0; i < 180; i++) {
      if (Math.abs(i / 60 - relAt) < 1 / 120) releaseJump(s);
      const ev = stepJump(s, 1 / 60, 0, true, scale);
      apex = Math.max(apex, ev.lift); if (s.air) air += 1 / 60;
      if (ev.landed) landVy = ev.fallSpeed;
      const p = jumpPose(s);
      maxPitchStep = Math.max(maxPitchStep, Math.abs(p.pitch - prevPitch));
      prevPitch = p.pitch;
      maxSqStep = Math.max(maxSqStep, Math.abs(s.squashEased - prevSq));
      prevSq = s.squashEased; peakSq = Math.max(peakSq, s.squashEased);
    }
    return { apex, air, landVy, maxPitchStep, maxSqStep, peakSq };
  };
  const full = measure(99), tap = measure(.08);
  ok('Drive72 jump full apex/air/landing measured',
    full.apex > .68 && full.apex < .75 && full.air > .58 && full.air < .72
      && Math.abs(full.landVy - 4.35) < .25,
    `apex=${full.apex.toFixed(3)} air=${full.air.toFixed(3)}s landVy=${full.landVy.toFixed(2)}`);
  ok('Drive72 jump pose eased (was 13.3deg/frame pitch, .725 squash)',
    full.maxPitchStep * 57.3 < 4 && full.maxSqStep < .2 && full.peakSq > .5,
    `pitchStep=${(full.maxPitchStep * 57.3).toFixed(1)}deg squashStep=${full.maxSqStep.toFixed(3)} peak=${full.peakSq.toFixed(2)}`);
  ok('Drive72 short hop lower + eased', tap.apex < .5 && tap.maxPitchStep * 57.3 < 4,
    `apex=${tap.apex.toFixed(3)}`);
  // Lens during a real jump: partial follow, no landing thump dip.
  const s = createJump(0);
  const { c, cam } = mk(); c.snapTo(0, 5.5);
  for (let i = 0; i < 180; i++) // settle framing before takeoff
    c.update(1 / 60, i / 60, { x: 0, y: 0, z: 0 }, 0, 0, 0, true, [], [], 0, 0, null);
  pressJump(s);
  let baseY = 0, maxRise = 0, minY = 1e9, prev = { ...cam.pos }, maxJump = 0;
  for (let i = 0; i < 240; i++) {
    const ev = stepJump(s, 1 / 60, 0, true, 1);
    c.update(1 / 60, i / 60, { x: 0, y: ev.lift, z: 0 }, 0, 0, 0, true, [], [], 0, 0, null);
    if (i === 0) { baseY = cam.pos.y; minY = baseY; }
    maxRise = Math.max(maxRise, cam.pos.y - baseY);
    minY = Math.min(minY, cam.pos.y);
    if (i > 2) maxJump = Math.max(maxJump, Math.hypot(
      cam.pos.x - prev.x, cam.pos.y - prev.y, cam.pos.z - prev.z));
    prev = { ...cam.pos };
  }
  ok('Drive72 jump lens partial follow, no thump dip/snap',
    maxRise > .15 && maxRise < .5 && baseY - minY < .05 && maxJump < .08,
    `rise=${maxRise.toFixed(3)} dip=${(baseY - minY).toFixed(3)} frame=${maxJump.toFixed(3)}`);
}
console.log(fails ? `DRIVE72 CAMERA-JUMP FAIL ${fails}` : 'DRIVE72 CAMERA-JUMP PASS');
if (fails) throw new Error(`drive72CameraJump.test: ${fails} FAIL`);
