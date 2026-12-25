// Drive78 lane03 camera (Ratin: camera changes automatically
// walking on bridge / glitchy angles near vehicles; Drive76
// tester: haveli E-exit camera high top-down, hero cropped
// bottom-left). Measured on base f62b966:
//  (1) Bridge parapets already height-aware (Drive72) and a
//      straight bridge walk is clean — but beside a parked
//      gaadi the slide arc engaged/released on one threshold
//      with no dwell/side commitment, and allowed reach stepping
//      at the silhouette lunged pull-in at 16 m/s: heading wiggle
//      by a truck on the bridge jumped the lens .275 m/frame.
//      Now: release hysteresis (clearance > 1.6*pad + reach
//      > 95%, or .5 s dwell), committed-side search penalty,
//      on-foot pull-in capped 7.5 m/s while the endpoint is
//      clear, on-foot arc-engage tangential cap. Wiggle jump
//      .275 -> .145, straight bridge walk mode flips stay 0.
//  (2) Haveli E-exit called chase.alignTo(), inert on foot, so
//      chase yaw kept the inside heading and orbited the exit;
//      the interior glide blends toward that chase pose and
//      dragged the lens to 0.55 m horiz / y4.1 top-down for
//      seconds, hero cropped. Now tryHouse reframes behind the
//      hero through the door (reframeBehind); the interior lens
//      still glides, to a stable target. The haveli section
//      falls back to alignTo when reframeBehind is absent, so
//      it fails on the base wiring, not just on a missing API.
// Run: node --experimental-strip-types src/camera/drive78Camera.test.ts
import { ChaseCamera } from './chase.ts';
import { clampInteriorCamera, stepInteriorLens, interiorExitTarget,
  HAVELI_ROOM } from '../world/dakghar.ts';

let fails = 0;
const ok = (n: string, c: boolean, x = '') => {
  console.log(`${c ? 'PASS' : 'FAIL'} ${n} ${x}`); if (!c) fails++; };
const mk = (bd = 5.5, pm = 1.6) => {
  const cam: any = { pos: { x: 0, y: 0, z: 0 },
    look: { x: 0, y: 0, z: 0 }, fov: 58 };
  cam.position = { copy: (v: any) => { cam.pos = { ...v }; } };
  cam.lookAt = (x: number, y: number, z: number) =>
    { cam.look = { x, y, z }; };
  cam.rotateZ = () => {}; cam.updateProjectionMatrix = () => {};
  const c = new ChaseCamera(cam); c.baseDist = bd; c.pullMinDist = pm;
  return { c, cam };
};
// Hero head/feet NDC (fov 58, aspect 16/9): |x|,|y| < 1 = in frame.
function ndc(cam: any, p: any) {
  const f = [cam.look.x - cam.pos.x, cam.look.y - cam.pos.y,
    cam.look.z - cam.pos.z];
  const fl = Math.hypot(...f) || 1, fw = f.map(v => v / fl);
  let r = [-fw[2], 0, fw[0]]; // cross(fw, up)
  const rl = Math.hypot(...r) || 1; r = r.map(v => v / rl);
  const up = [r[1] * fw[2] - r[2] * fw[1], r[2] * fw[0] - r[0] * fw[2],
    r[0] * fw[1] - r[1] * fw[0]];
  const d = [p.x - cam.pos.x, p.y - cam.pos.y, p.z - cam.pos.z];
  const zc = d[0] * fw[0] + d[1] * fw[1] + d[2] * fw[2];
  const t = Math.tan(58 * Math.PI / 360);
  return { x: (d[0] * r[0] + d[1] * r[1] + d[2] * r[2]) / (zc * t * 16 / 9),
    y: (d[0] * up[0] + d[1] * up[1] + d[2] * up[2]) / (zc * t), z: zc };
}
const heroInFrame = (cam: any, hx: number, gy: number, hz: number) => {
  const head = ndc(cam, { x: hx, y: gy + 1.7, z: hz });
  const feet = ndc(cam, { x: hx, y: gy, z: hz });
  return { head, feet,
    ok: head.z > 0 && Math.abs(head.x) < .85 && Math.abs(head.y) < .9
      && Math.abs(feet.x) < .85 && Math.abs(feet.y) < .95 };
};

// --- Bridge: parapets/abutments as main passes them (Drive72).
const bridgeObs: any[] = [], bridgeBoxes: any[] = [];
for (const e of [-1, 1]) for (let z = -5.3; z <= 5.31; z += .5)
  bridgeObs.push({ x: 95 + e * 4.35, z, r: .25, y0: .1, y1: .88 });
for (const zs of [-1, 1])
  bridgeBoxes.push({ x: 95, z: zs * 4.95, hw: 4.8, hd: .425,
    rot: 0, y0: -.52, y1: -.02 });
const sedan = { x: 97.6, z: 0, hw: .85, hd: 2.04, rot: 0, y0: 0, y1: 1.5 };
const auto = { x: 97.4, z: 0, hw: .75, hd: 1.35, rot: 0, y0: 0, y1: 1.85 };
const truck = { x: 97.8, z: 0, hw: 1.1, hd: 3.2, rot: 0, y0: 0, y1: 3 };

function bridgeRun(name: string, fn: (i: number) => any,
    boxes: any[], secs = 14) {
  const { c, cam } = mk(); c.snapTo(fn(0).h, 5.5);
  let prev = { ...cam.pos }, maxJump = 0, minHoriz = 9, maxY = 0,
    flips = 0, mode = false, signFlips = 0, prevSign = 0,
    framed = true, worstNdc = 0;
  for (let i = 0; i < 60 * secs; i++) {
    const s = fn(i);
    c.update(1 / 60, i / 60, { x: s.x, y: .105, z: s.z }, s.h,
      s.spd ?? 1.6, 0, true, bridgeObs, boxes, 0, 1, null);
    const horiz = Math.hypot(cam.pos.x - s.x, cam.pos.z - s.z);
    const d = c.viewYaw - c.yaw;
    if (i > 60) {
      maxJump = Math.max(maxJump, Math.hypot(cam.pos.x - prev.x,
        cam.pos.y - prev.y, cam.pos.z - prev.z));
      const m = Math.abs(d) > .3 || horiz < 2.5;
      if (m !== mode) { flips++; mode = m; }
      if (Math.abs(d) > .2) {
        const sg = Math.sign(d);
        if (prevSign && sg !== prevSign) signFlips++;
        prevSign = sg;
      }
      const hf = heroInFrame(cam, s.x, .105, s.z);
      framed = framed && hf.ok;
      worstNdc = Math.max(worstNdc, Math.abs(hf.head.x),
        Math.abs(hf.head.y), Math.abs(hf.feet.y));
    }
    minHoriz = Math.min(minHoriz, horiz);
    maxY = Math.max(maxY, cam.pos.y);
    prev = { ...cam.pos };
  }
  ok(name, flips === 0 && signFlips === 0 && framed
    && maxJump < .1 && minHoriz > 3.5 && maxY < 3.4,
    `flips=${flips} signFlips=${signFlips} jump=${maxJump.toFixed(3)} `
    + `minHoriz=${minHoriz.toFixed(2)} maxY=${maxY.toFixed(2)} `
    + `worstNDC=${worstNdc.toFixed(2)}`);
}
bridgeRun('Drive78 bridge walk centre: no mode flip, hero in frame',
  i => ({ x: 95, z: -9 + 1.6 * i / 60, h: 0 }), bridgeBoxes);
bridgeRun('Drive78 bridge walk near parapet: no mode flip',
  i => ({ x: 98.8, z: -9 + 1.6 * i / 60, h: 0 }), bridgeBoxes);
bridgeRun('Drive78 bridge walk past parked sedan: no mode flip',
  i => ({ x: 95.9, z: -9 + 1.6 * i / 60, h: 0 }),
  [...bridgeBoxes, sedan]);
bridgeRun('Drive78 bridge walk past parked auto: no mode flip',
  i => ({ x: 95.9, z: -9 + 1.6 * i / 60, h: 0 }),
  [...bridgeBoxes, auto]);
// Heading wiggle beside a truck on the bridge: the arc may engage
// (ray genuinely crosses the truck) but must not lunge/flip side.
{
  const { c, cam } = mk(); c.snapTo(0, 5.5);
  let prev = { ...cam.pos }, maxJump = 0, minHoriz = 9,
    signFlips = 0, prevSign = 0, framed = true;
  for (let i = 0; i < 60 * 20; i++) {
    const h = .9 * Math.sin(i / 60 * 1.1);
    c.update(1 / 60, i / 60, { x: 95.4, y: .105, z: 0 }, h, 0, 0,
      true, bridgeObs, [truck], 0, 0, null);
    const d = c.viewYaw - c.yaw;
    if (i > 120) {
      maxJump = Math.max(maxJump, Math.hypot(cam.pos.x - prev.x,
        cam.pos.y - prev.y, cam.pos.z - prev.z));
      minHoriz = Math.min(minHoriz,
        Math.hypot(cam.pos.x - 95.4, cam.pos.z));
      if (Math.abs(d) > .2) {
        const sg = Math.sign(d);
        if (prevSign && sg !== prevSign) signFlips++;
        prevSign = sg;
      }
      framed = framed && heroInFrame(cam, 95.4, .105, 0).ok;
    }
    prev = { ...cam.pos };
  }
  ok('Drive78 bridge heading wiggle by truck: no lunge/side-flip '
    + '(was jump .275)', maxJump < .18 && signFlips === 0
    && minHoriz > 3.5 && framed,
    `jump=${maxJump.toFixed(3)} signFlips=${signFlips} `
    + `minHoriz=${minHoriz.toFixed(2)}`);
}

// --- Haveli E-exit: replicate main.ts interior glide wiring.
function haveliExit(name: string, inside: any, post: (i: number) => any) {
  const { c, cam } = mk(); c.snapTo(Math.PI, 5.5);
  const walls = [
    { x: -6.44, z: 41.3, hw: 3.56, hd: .175, rot: 0, y0: .34, y1: 6.9 },
    { x: 2.44, z: 41.3, hw: 3.56, hd: .175, rot: 0, y0: .34, y1: 6.9 },
    { x: -9.8, z: 38, hw: .175, hd: 3.15, rot: 0, y0: .34, y1: 6.9 },
    { x: 5.8, z: 38, hw: .175, hd: 3.15, rot: 0, y0: .34, y1: 6.9 },
    { x: -2, z: 34.7, hw: 8, hd: .175, rot: 0, y0: .34, y1: 6.9 },
    { x: 3.6, z: 35.1, hw: 1.18, hd: .32, rot: 0, y0: .4, y1: 2.83 },
    { x: -7.4, z: 35.1, hw: 1.06, hd: .28, rot: 0, y0: .4, y1: 2.69 }];
  const cols = [-8.25, -5.75, -3.25, -.75, 1.75, 4.25]
    .map(x => ({ x, z: 42.3, r: .17, y0: 0, y1: 3.5 }));
  let lens: any = null;
  const frame = (i: number, s: any) => {
    c.baseDist = 5.5; c.pullMinDist = 1.6; c.pitch = .24;
    c.update(1 / 60, i / 60, { x: s.x, y: s.gy, z: s.z }, s.h, s.spd,
      0, true, cols, walls, 0, s.spd ? 1 : 0, null);
    const chasePos = { ...cam.pos };
    const ic = clampInteriorCamera(cam.pos, { x: s.x, z: s.z }, s.h,
      HAVELI_ROOM);
    if (ic.blend > 0) {
      if (!lens) lens = ic.blend >= 1
        ? { x: ic.x, y: ic.y, z: ic.z } : { ...cam.pos };
      lens = stepInteriorLens(lens, ic, 1 / 60, HAVELI_ROOM,
        { x: s.x, z: s.z });
      cam.pos = { ...lens };
      cam.look = { x: ic.lookX, y: s.gy + ic.lookY, z: ic.lookZ };
    } else if (lens) {
      lens = stepInteriorLens(lens,
        interiorExitTarget(lens, chasePos, HAVELI_ROOM), 1 / 60,
        HAVELI_ROOM, { x: s.x, z: s.z });
      cam.pos = { ...lens };
      // main.ts glide-out look: mid-body while lens close (Drive78)
      const glideD = Math.hypot(lens.x - s.x, lens.z - s.z);
      cam.look = { x: s.x, y: s.gy + 1.3 - .3 * Math.max(0,
        Math.min(1, (4.7 - glideD) / 3.5)), z: s.z };
      if (Math.hypot(lens.x - chasePos.x, lens.y - chasePos.y,
          lens.z - chasePos.z) < .05) lens = null;
    }
  };
  for (let i = 0; i < 240; i++) frame(i, inside);
  // E step-through: hero teleports to (-2, 42.10) heading south;
  // main.ts now reframes behind the hero (alignTo on base).
  const s0 = post(0);
  if ((c as any).reframeBehind) (c as any).reframeBehind(s0.h, 5.5);
  else c.alignTo(s0.h);
  let prev = { ...cam.pos }, maxJump = 0, maxY = 0, minHoriz = 9,
    framed = true, worstHeadX = 0, behindAt2s = 0;
  for (let i = 0; i < 360; i++) {
    const s = post(i);
    frame(240 + i, s);
    maxJump = Math.max(maxJump, Math.hypot(cam.pos.x - prev.x,
      cam.pos.y - prev.y, cam.pos.z - prev.z));
    prev = { ...cam.pos };
    if (i >= 30) { // settled half-second after the door teleport
      maxY = Math.max(maxY, cam.pos.y);
      minHoriz = Math.min(minHoriz,
        Math.hypot(cam.pos.x - s.x, cam.pos.z - s.z));
      const hf = heroInFrame(cam, s.x, s.gy, s.z);
      framed = framed && hf.ok;
      worstHeadX = Math.max(worstHeadX, Math.abs(hf.head.x));
    }
    if (i === 120) // lens behind hero: dot(lens-hero, forward) < 0
      behindAt2s = (cam.pos.x - s.x) * Math.sin(s.h)
        + (cam.pos.z - s.z) * Math.cos(s.h);
  }
  ok(name, framed && maxY < 3.3 && minHoriz > 1.0 && maxJump < .25
    && behindAt2s < -1.2,
    `maxY=${maxY.toFixed(2)} minHoriz=${minHoriz.toFixed(2)} `
    + `jump=${maxJump.toFixed(3)} worstHeadX=${worstHeadX.toFixed(2)} `
    + `behind@2s=${behindAt2s.toFixed(2)}`);
}
haveliExit('Drive78 haveli E-exit stand (was facing N inside): '
  + 'reframed behind hero, in frame',
  { x: -2, z: 40.25, h: Math.PI, gy: .4, spd: 0 },
  () => ({ x: -2, z: 42.1, h: 0, gy: .34, spd: 0 }));
haveliExit('Drive78 haveli E-exit then walk east: in frame, no top-down',
  { x: -2, z: 40.25, h: 0, gy: .4, spd: 0 },
  i => ({ x: -2 + 1.6 * i / 60, z: 42.1, h: Math.PI / 2, gy: .34, spd: 1.6 }));
haveliExit('Drive78 haveli E-exit then walk south: in frame, behind hero',
  { x: 3, z: 38, h: -Math.PI / 2, gy: .4, spd: 0 },
  i => ({ x: -2, z: 42.1 + 1.6 * i / 60, h: 0, gy: .34, spd: 1.6 }));

console.log(fails ? `DRIVE78 CAMERA FAIL ${fails}` : 'DRIVE78 CAMERA PASS');
if (fails) throw new Error(`drive78Camera.test: ${fails} FAIL`);
