// Drive70 lane08 camera: approach-angle sweep around vehicles/
// houses (Ratin: camera flips/snaps near vehicles at certain
// angles; GTA auto chase, view change only on player ask).
// Finishes Drive69 lane08 slide-around + entry/drag/cycle gates,
// adds graze-trigger + endpoint-clear pull-in + centred unwind
// representations. Pre-fix sweep (base efeb533): turning beside
// a truck 57% of frames collapsed <1 m horiz, lens y4.90
// top-down; walking past a truck snapped 4.98 m in one frame at
// the inflated-footprint boundary; house-corner turn jumped
// 1.14 m. Run: node --experimental-strip-types
// src/camera/drive70Camera.test.ts
// @ts-ignore node builtin in test
import { readFileSync } from 'node:fs';
import { ChaseCamera } from './chase.ts';
import { rigidViewActive } from './views.ts';

let fails = 0;
const ok = (n: string, c: boolean, x = '') => {
  console.log(`${c ? 'PASS' : 'FAIL'} ${n} ${x}`); if (!c) fails++; };
const mkCam = (): any => ({
  position: { x: 0, y: 0, z: 0,
    copy(v: any) { this.x = v.x; this.y = v.y; this.z = v.z; } },
  lookAt() {}, rotateZ() {}, fov: 58, updateProjectionMatrix() {},
});
type Box = { x: number; z: number; hw: number; hd: number; rot: number };
function sweep(hero: (t: number) => { x: number; z: number },
    heading: (t: number) => number, boxes: Box[],
    o: { onFoot?: boolean; speed?: number | ((t: number) => number); dist?: number;
      pullMin?: number; secs?: number } = {}) {
  const cam = mkCam(), ch = new ChaseCamera(cam);
  const dist = o.dist ?? 5.5;
  ch.baseDist = dist; ch.pullMinDist = o.pullMin ?? 1.6;
  ch.pitch = o.onFoot === false ? .18 : .24;
  ch.snapTo(heading(0), dist);
  let minD = 1e9, maxY = 0, maxJump = 0, coll = 0, frames = 0;
  let prev: any = null;
  const secs = o.secs ?? 20;
  for (let i = 0; i < 60 * secs; i++) {
    const t = i / 60, h = hero(t);
    ch.update(1 / 60, t, { x: h.x, y: 0, z: h.z }, heading(t),
      typeof o.speed === 'function' ? o.speed(t) : o.speed ?? 0, 0, o.onFoot !== false, [], boxes, 0, 0, null);
    if (t >= 3) {
      const d = Math.hypot(cam.position.x - h.x,
        cam.position.z - h.z);
      minD = Math.min(minD, d); maxY = Math.max(maxY, cam.position.y);
      frames++; if (d < 1) coll++;
      if (prev) maxJump = Math.max(maxJump, Math.hypot(
        cam.position.x - prev.x, cam.position.y - prev.y,
        cam.position.z - prev.z));
    }
    prev = { ...cam.position };
  }
  return { minD, maxY, maxJump, collPct: 100 * coll / frames, ch, cam };
}
const truck: Box = { x: 0, z: 0, hw: 1.1, hd: 3.2, rot: 0 };
const house: Box = { x: 0, z: 0, hw: 3, hd: 2.5, rot: 0 };
// Turn-in-place sweep: beside/behind gaadi, beside/corner house,
// both directions, slow + fast. No collapse, no snap, no
// top-down. House corner runs two full rotations (unwind
// representation bug only showed on the second).
for (const dir of [1, -1]) for (const rate of [.5, 1.5])
  for (const [name, hero, box] of [
    ['beside truck', { x: 1.3, z: .8 }, truck],
    ['behind truck', { x: 0, z: -3.6 }, truck],
    ['beside house', { x: 3.4, z: 0 }, house],
    ['house corner', { x: 3.4, z: 2.9 }, house],
  ] as const) {
    const r = sweep(() => hero,
      t => t < 3 ? 0 : dir * (t - 3) * rate, [box]);
    ok(`Drive70 turn ${name} dir${dir} ${rate}rad/s no collapse/snap`,
      r.collPct === 0 && r.minD > 1.1 && r.maxY < 3.6
        && r.maxJump < .5,
      `minD=${r.minD.toFixed(2)} maxY=${r.maxY.toFixed(2)} `
        + `jump=${r.maxJump.toFixed(3)} coll=${r.collPct.toFixed(0)}%`);
  }
// Walk past a parked gaadi (doorstep squeeze): was a 4.98 m
// one-frame overhead snap at the inflated boundary.
{
  const r = sweep(t => ({ x: 1.3,
      z: -7 + Math.min(14, Math.max(0, t - 3) * 1.6) }),
    () => 0, [truck], { secs: 14 });
  ok('Drive70 walk past truck: no boundary snap',
    r.maxJump < .15 && r.collPct === 0 && r.maxY < 3,
    `jump=${r.maxJump.toFixed(3)} minD=${r.minD.toFixed(2)}`);
}
// Slow driving manoeuvres: turn beside a gaadi + reverse beside
// a house (slide eligible <2.5 m/s; was jump 1.63 / 2.11 m).
{
  const r = sweep(() => ({ x: 2.6, z: 0 }),
    t => t < 3 ? 0 : (t - 3) * .4, [truck],
    { onFoot: false, speed: 2, dist: 9.4, pullMin: 4.6 });
  ok('Drive70 slow drive turn beside truck no snap',
    r.maxJump < .55 && r.collPct === 0,
    `jump=${r.maxJump.toFixed(3)} minD=${r.minD.toFixed(2)}`);
  const rv = sweep(() => ({ x: 4.2, z: 0 }), () => 0, [house],
    { onFoot: false, speed: t => t < 3 ? 0 : -1.5, dist: 7.4, pullMin: 3.4, secs: 12 });
  ok('Drive70 reverse beside house no snap',
    rv.maxJump < .55 && rv.collPct === 0,
    `jump=${rv.maxJump.toFixed(3)} minD=${rv.minD.toFixed(2)}`);
}
// Open ground: slide never engages, lens dead behind hero.
{
  const r = sweep(() => ({ x: 0, z: 0 }), () => .7, [], { secs: 6 });
  const lensYaw = Math.atan2(-r.cam.position.x, -r.cam.position.z);
  ok('Drive70 open ground lens dead behind (no deflect)',
    Math.abs(lensYaw - .7) < 1e-6
      && Math.abs(r.ch.viewYaw - .7) < 1e-6,
    `lensYaw=${lensYaw.toFixed(4)}`);
}
// Driving at speed: slide gated off, lens yaw stays chase yaw.
{
  const r = sweep(() => ({ x: 1.3, z: .8 }), () => 0, [truck],
    { onFoot: false, speed: 5, dist: 7.4, pullMin: 3.4, secs: 6 });
  ok('Drive70 driving-speed slide gated off',
    Math.abs(r.ch.viewYaw) < .02, `viewYaw=${r.ch.viewYaw.toFixed(3)}`);
}
// Jump/crouch lens (Drive69): partial jump follow, crouch intact.
function targetTrace(ty: (t: number) => number) {
  const cam = mkCam(), ch = new ChaseCamera(cam);
  ch.baseDist = 5.5; ch.pullMinDist = 1.6; ch.snapTo(0, 5.5);
  let base = 0, peak = 0, lo = 1e9;
  for (let i = 0; i < 600; i++) {
    const t = i / 60;
    ch.update(1 / 60, t, { x: 0, y: ty(t), z: 0 }, 0, 0, 0,
      true, [], [], 0, 0, null);
    if (i === 179) { base = cam.position.y; peak = base; lo = base; }
    if (t >= 3) { peak = Math.max(peak, cam.position.y);
      lo = Math.min(lo, cam.position.y); }
  }
  return { rise: peak - base, drop: base - lo };
}
{
  const v0 = Math.sqrt(2 * 9.81 * .42), T = 2 * v0 / 9.81;
  const j = targetTrace(t => { const u = t - 3;
    return u > 0 && u < T ? v0 * u - 4.905 * u * u : 0; });
  ok('Drive70 jump lens partial follow (was .347 of .42 apex)',
    j.rise > .1 && j.rise < .26 && j.drop < .09,
    `rise=${j.rise.toFixed(3)} dip=${j.drop.toFixed(3)}`);
  const c = targetTrace(t => t < 3 ? 0
    : t < 4.5 ? -Math.min(.32, .44 * (t - 3))
    : -.32 + Math.min(.32, .44 * (t - 4.5)));
  ok('Drive70 crouch lens drop intact .32',
    Math.abs(c.drop - .32) < .02, `drop=${c.drop.toFixed(3)}`);
}
// View change only on player ask: rigid views never own the lens
// during entry/exit/dialogue/on foot; main gates cycle + drag.
ok('Drive70 rigid views gated by entry/onFoot/dlg',
  rigidViewActive('hood', false, false, false)
  && rigidViewActive('top', false, false, false)
  && !rigidViewActive('hood', false, false, true)
  && !rigidViewActive('driver', true, false, false)
  && !rigidViewActive('top', false, true, false)
  && !rigidViewActive('chase', false, false, false)
  && !rigidViewActive('close', false, false, false));
{
  const main = readFileSync(new URL('../main.ts', import.meta.url),
    'utf8');
  ok('Drive70 main wires rigid gate + entry cycle/drag gates',
    main.includes('rigidViewActive(CAM_VIEWS[camView], onFoot, !!dlg, !!entry)')
    && main.includes('if (entry) return; // Drive70 lane08')
    && main.includes('&& !entry && (onFoot || camView < 2)'));
}
if (fails) throw new Error(`drive70Camera.test: ${fails} FAIL`);
console.log('drive70Camera.test: PASS');
