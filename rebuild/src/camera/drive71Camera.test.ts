// Drive71 lane08 camera: worst remaining flips/clips near
// vehicles/houses after Drive70. Expanded angle sweep found:
// turning beside a small circle (tree/pole r.35) snapped the
// lens 4.37 m overhead (clearAt's blanket 1.6 m skip blinded
// clearance to near-hero geometry, unwind crossed the trunk,
// hard cap teleported); traffic gaadi crossing the ray while
// hero turns 4.14 m; hero between truck and house 1.46 m;
// village-speed driving turn beside a house (slide gated off
// >2.5 m/s) collapsed 1.07 m/y5.48 with 1.70 m snap; fast
// mouse pitch flick teleported lens 0.87 m/frame (drag pitch
// raw, drag yaw already rate-capped). Run:
// node --experimental-strip-types src/camera/drive71Camera.test.ts
import { ChaseCamera } from './chase.ts';

let fails = 0;
const ok = (n: string, c: boolean, x = '') => {
  console.log(`${c ? 'PASS' : 'FAIL'} ${n} ${x}`); if (!c) fails++; };
const mkCam = (): any => ({
  position: { x: 0, y: 0, z: 0,
    copy(v: any) { this.x = v.x; this.y = v.y; this.z = v.z; } },
  lookAt() {}, rotateZ() {}, fov: 58, updateProjectionMatrix() {},
});
type Box = { x: number; z: number; hw: number; hd: number; rot: number };
type Circ = { x: number; z: number; r: number };
function sweep(hero: (t: number) => { x: number; z: number },
    heading: (t: number) => number, boxes: Box[], circs: Circ[] = [],
    o: { onFoot?: boolean; speed?: number; dist?: number;
      pullMin?: number; secs?: number;
      drag?: (t: number, ch: any) => void;
      dyn?: (t: number) => Box[] } = {}) {
  const cam = mkCam(), ch = new ChaseCamera(cam);
  const dist = o.dist ?? 5.5;
  ch.baseDist = dist; ch.pullMinDist = o.pullMin ?? 1.6;
  ch.pitch = o.onFoot === false ? .18 : .24;
  ch.snapTo(heading(0), dist);
  let minD = 1e9, maxY = 0, maxJump = 0, coll = 0, frames = 0, clip = 0;
  let prev: any = null;
  const secs = o.secs ?? 16;
  for (let i = 0; i < 60 * secs; i++) {
    const t = i / 60, h = hero(t);
    const bx = o.dyn ? o.dyn(t) : boxes;
    if (o.drag && t >= 3) o.drag(t, ch);
    ch.update(1 / 60, t, { x: h.x, y: 0, z: h.z }, heading(t),
      o.speed ?? 0, 0, o.onFoot !== false, circs, bx, 0, 0, null);
    if (t >= 3) {
      const d = Math.hypot(cam.position.x - h.x,
        cam.position.z - h.z);
      minD = Math.min(minD, d); maxY = Math.max(maxY, cam.position.y);
      frames++; if (d < 1) coll++;
      for (const b of bx) {
        const dx = cam.position.x - b.x, dz = cam.position.z - b.z;
        const c = Math.cos(b.rot), s = Math.sin(b.rot);
        if (Math.abs(dx * c - dz * s) < b.hw
          && Math.abs(dx * s + dz * c) < b.hd) clip++;
      }
      for (const q of circs)
        if (Math.hypot(cam.position.x - q.x,
          cam.position.z - q.z) < q.r) clip++;
      if (prev) maxJump = Math.max(maxJump, Math.hypot(
        cam.position.x - prev.x, cam.position.y - prev.y,
        cam.position.z - prev.z));
    }
    prev = { ...cam.position };
  }
  return { minD, maxY, maxJump, collPct: 100 * coll / frames, clip };
}
const truck: Box = { x: 0, z: 0, hw: 1.1, hd: 3.2, rot: 0 };
const house: Box = { x: 0, z: 0, hw: 3, hd: 2.5, rot: 0 };
const turn = (rate: number) => (t: number) =>
  t < 3 ? 0 : (t - 3) * rate;
// Small circles (trees/poles/wells): was 4.37 m snap, 5% collapsed.
for (const r of [.35, .9]) {
  const q = sweep(() => ({ x: r + .4, z: 0 }), turn(1), [],
    [{ x: 0, z: 0, r }]);
  ok(`Drive71 turn beside circle r${r} no snap/collapse/clip`,
    q.maxJump < .35 && q.collPct === 0 && q.clip === 0 && q.minD > 3,
    `jump=${q.maxJump.toFixed(3)} minD=${q.minD.toFixed(2)} clip=${q.clip}`);
}
// Traffic gaadi crosses the ray while hero turns: was 4.14 m.
{
  const q = sweep(() => ({ x: 2, z: 0 }), turn(.6), [], [],
    { secs: 12, dyn: t => [{ x: 0,
      z: -16 + Math.min(32, Math.max(0, t - 3) * 6),
      hw: 1.1, hd: 3.2, rot: 0 }] });
  ok('Drive71 traffic crossing ray: no teleport',
    q.maxJump < .95 && q.collPct < 2,
    `jump=${q.maxJump.toFixed(3)} minD=${q.minD.toFixed(2)} clip=${q.clip}`);
}
// Hero between truck and house, turning: no clearing arc exists,
// passage must be a bounded retreat, not a 1.46 m snap. Clip
// frames are the honest remainder (corner through lens edge).
{
  const q = sweep(() => ({ x: 2.1, z: 0 }), turn(.8),
    [truck, { x: 6.1, z: 0, hw: 3, hd: 2.5, rot: 0 }]);
  ok('Drive71 sandwich truck|hero|house bounded retreat',
    q.maxJump < .75 && q.clip <= 12,
    `jump=${q.maxJump.toFixed(3)} minD=${q.minD.toFixed(2)} `
    + `coll=${q.collPct.toFixed(0)}% clip=${q.clip}`);
}
// Village-speed driving turn beside house: severe-collapse slide
// (turning only, <8 m/s). Was minD 1.07, y5.48, jump 1.70.
{
  const q = sweep(() => ({ x: 4.2, z: 0 }), turn(.5), [house], [],
    { onFoot: false, speed: 5, dist: 7.4, pullMin: 3.4 });
  ok('Drive71 driving turn beside house arcs, no collapse',
    q.minD > 3 && q.maxY < 3.4 && q.maxJump < .5,
    `jump=${q.maxJump.toFixed(3)} minD=${q.minD.toFixed(2)} `
    + `maxY=${q.maxY.toFixed(2)}`);
}
// Fast mouse pitch flick: applied pitch rate-capped like yaw.
for (const dy of [-60, 60]) {
  const q = sweep(() => ({ x: 1.3, z: .8 }), () => 0, [truck], [],
    { secs: 10, drag: (t, ch) => { if (t < 3.2) ch.drag(0, dy, t); } });
  ok(`Drive71 drag pitch flick dy${dy} no lens teleport`,
    q.maxJump < .3, `jump=${q.maxJump.toFixed(3)}`);
}
// Narrow alley turn: bounded jump, no clip (collapse in a 2.2 m
// alley is honest pull-in, snap is not).
{
  const g = 2.2;
  const q = sweep(() => ({ x: 0, z: 0 }), turn(.8),
    [{ x: -(g / 2 + 3), z: 0, hw: 3, hd: 6, rot: 0 },
     { x: g / 2 + 3, z: 0, hw: 3, hd: 6, rot: 0 }]);
  ok('Drive71 alley 2.2m turn bounded, no clip',
    q.maxJump < .65 && q.clip === 0,
    `jump=${q.maxJump.toFixed(3)} minD=${q.minD.toFixed(2)} `
    + `coll=${q.collPct.toFixed(0)}%`);
}
if (fails) throw new Error(`drive71Camera.test: ${fails} FAIL`);
console.log('drive71Camera.test: PASS');
