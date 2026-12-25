// Drive93 lane-seated: seated hero visible dead-rear + rear-3/4.
// GLB triangle raycast (quantized-accessor probe, glass excluded,
// head seat+.62..+.92 / torso +.25..+.55 grids, rest dist=base*.88)
// BEFORE: auto/bus/ptruck head 0/12 at every pitch .05-.24 and
// every chase-plausible bias (auto first light 32deg, ptruck
// 42deg, ptruck torso 0/9 at every angle); lorry 3/12, rpickup
// 4/12. AFTER rear-window discard rects (assets REAR_WINDOWS) +
// chase pitch .08 auto/bus/ptruck: auto 9/12+6/9, bus 12/12+9/9,
// ptruck 12/12+6/9, lorry 12/12+0/9, rpickup 12/12+5/9 dead-rear
// rest; holds close (.55x) and fast (1.12x) dist. This suite
// gates the geometry that makes those counts true (sightline
// through each rect, hero bbox in the rear frustum, hands on
// grips within IK reach, pane + shader wiring) — it does not
// re-raycast GLBs. Headless math only; Gate0 UNPASSED until
// Ratin drives real Chrome (bus lens under roof + ptruck cargo
// window are his verdicts to make).
declare const process: { exit(code: number): never };
import * as THREE from 'three';
import { CHASE_PITCH, CLOSE_YAW_BIAS, CLOSE_PITCH }
  from '../camera/chase.ts';
import { SEAT, driverReach, ensureRearWindowPanes } from './seated.ts';
import { REAR_WINDOWS, rearWindowDiscard, treatVehicle }
  from './assets.ts';

let fails = 0;
const ok = (n: string, c: boolean, x = '') => {
  console.log(`${c ? 'PASS' : 'FAIL'} ${n} ${x}`); if (!c) fails++; };

// main.ts chase framing tables (baseDist / pullMinDist).
const BASE: Record<string, number> = { cycle: 5.6, scooter: 6,
  auto: 6.8, pickup: 7.4, tractor: 7.6, truck: 9.4, sedan: 7.2,
  lorry: 7.8, bike: 6.0, bus: 13.5, ptruck: 11.5, thar: 7.6,
  rpickup: 7.8 };
const PULL: Record<string, number> = { cycle: 2.2, scooter: 2.4,
  auto: 3, pickup: 3.4, tractor: 3.4, truck: 4.6, sedan: 3.4,
  lorry: 3.6, bike: 2.4, bus: 7.5, ptruck: 6.0, thar: 3.6,
  rpickup: 3.8 };
const IDS = Object.keys(BASE);

ok('Drive93 chase pitch auto/bus/ptruck .08, others stand',
  CHASE_PITCH.auto === .08 && CHASE_PITCH.bus === .08
  && CHASE_PITCH.ptruck === .08 && CHASE_PITCH.pickup === .08
  && CHASE_PITCH.sedan === .08 && CHASE_PITCH.lorry === .12
  && CHASE_PITCH.rpickup === .12 && CHASE_PITCH.truck === .18
  && CHASE_PITCH.thar === .14 && CHASE_PITCH.cycle === .24);

// Lens law (Drive90/91 method): y=1.6+sin(pitch)*dist, rear -Z,
// driver-side bias swings lens to -X. lookAt target (0,1.4,0)
// = chase rest aim (target.y+1.4, lookAhead 0 at rest).
type V3 = [number, number, number];
const lensAt = (dist: number, pitch: number, bias: number): V3 =>
  [-Math.sin(bias) * Math.cos(pitch) * dist,
   1.6 + Math.sin(pitch) * dist,
   -Math.cos(bias) * Math.cos(pitch) * dist];
// Project to NDC, fov 58 landscape 16/9 (chase rest framing).
const ndc = (lens: V3, p: V3): [number, number, number] => {
  const f = norm(sub([0, 1.4, 0], lens));
  const r = norm(cross(f, [0, 1, 0])), u = cross(r, f);
  const d = sub(p, lens), z = dot(d, f);
  const t = Math.tan(58 * Math.PI / 360);
  return [dot(d, r) / (z * t * 16 / 9), dot(d, u) / (z * t), z];
};
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V3): V3 => { const l = Math.hypot(...a);
  return [a[0] / l, a[1] / l, a[2] / l]; };

// Hero seated bbox per vehicle: butt on seat surface, crown
// seat+.92 (pagdi), shoulders/knees/grips inside x+-.23,
// z seat-.15 (back) .. seat+.45 (knees/grips lean).
for (const id of IDS) {
  const s = SEAT[id as keyof typeof SEAT];
  const head: V3 = [s.seat[0], s.seat[1] + .77, s.seat[2]];
  const torso: V3 = [s.seat[0], s.seat[1] + .40, s.seat[2]];
  const corners: V3[] = [];
  for (const dx of [-.23, .23]) for (const dy of [0, .92])
    for (const dz of [-.15, .45])
      corners.push([s.seat[0] + dx, s.seat[1] + dy, s.seat[2] + dz]);
  // Dead-rear chase (bias 0) + rear-3/4 close (Drive91 bias).
  const views: [string, V3][] = [
    ['dead-rear chase', lensAt(BASE[id] * .88, CHASE_PITCH[id], 0)],
    ['rear-3/4 close', lensAt(BASE[id] * .55 * .88,
      CLOSE_PITCH[id] ?? CHASE_PITCH[id], CLOSE_YAW_BIAS[id] ?? 0)],
  ];
  for (const [vn, lens] of views) {
    const hn = ndc(lens, head), tn = ndc(lens, torso);
    const cn = corners.map(c => ndc(lens, c));
    const intersects = cn.some(c => c[2] > 0
      && Math.abs(c[0]) <= 1 && Math.abs(c[1]) <= 1);
    ok(`${id} hero bbox in ${vn} frustum, head+torso centred`,
      intersects && hn[2] > 0 && Math.abs(hn[0]) < .6
      && Math.abs(hn[1]) < .8 && Math.abs(tn[0]) < .6
      && Math.abs(tn[1]) < .8,
      `headNDC=${hn[0].toFixed(2)},${hn[1].toFixed(2)} `
      + `torsoNDC=${tn[0].toFixed(2)},${tn[1].toFixed(2)}`);
  }
  // Hands on handle/wheel: grips ahead of seat, centred on the
  // driver for wheel gaadis, modelled demand inside IK clamps
  // (arm .533 / leg .760) straight AND full lock.
  const reach = driverReach(id as keyof typeof SEAT);
  const gripC = (s.gripL[0] + s.gripR[0]) / 2;
  ok(`${id} hands on ${s.wheel ? 'wheel' : 'handle'} within reach`,
    s.gripL[2] > s.seat[2] && s.gripR[2] > s.seat[2]
    && (!s.wheel || Math.abs(gripC - s.seat[0]) < .02)
    && reach.arm <= .533 && reach.leg <= .760,
    `gripC=${gripC.toFixed(2)} seatX=${s.seat[0]} `
    + `arm=${reach.arm.toFixed(3)} leg=${reach.leg.toFixed(3)}`);
}

// Rear-window sightlines: dead-rear rest ray lens->head centre
// must pass through EVERY rect of the gaadi (ptruck: cargo
// window then cab window), and rects stay window-sized.
for (const [id, rects] of Object.entries(REAR_WINDOWS)) {
  const s = SEAT[id as keyof typeof SEAT];
  const lens = lensAt(BASE[id] * .88, CHASE_PITCH[id], 0);
  const head: V3 = [s.seat[0], s.seat[1] + .77, s.seat[2]];
  for (const [i, w] of rects.entries()) {
    // Segment point where z crosses the rect mid-plane.
    const zm = (w.z0 + w.z1) / 2;
    const t = (zm - lens[2]) / (head[2] - lens[2]);
    const px = lens[0] + t * (head[0] - lens[0]);
    const py = lens[1] + t * (head[1] - lens[1]);
    ok(`${id} rear window ${i} threads dead-rear head sightline`,
      t > 0 && t < 1 && px >= w.x0 && px <= w.x1
      && py >= w.y0 && py <= w.y1
      && rearWindowDiscard(id, { x: px, y: py, z: zm }),
      `at z${zm.toFixed(2)} ray=(${px.toFixed(2)},${py.toFixed(2)}) `
      + `rect x${w.x0}..${w.x1} y${w.y0}..${w.y1}`);
    ok(`${id} rear window ${i} is window-sized, not a body hole`,
      // Drive94: height cap .8->.95 named — ptruck cab rect is
      // .90 tall (y0 1.70) so torso+grip thread it (6/9->9/9);
      // every other rect stays <=.75. Depth cap .7->.8 named —
      // auto slab z1 -.60 covers the sloped canopy crown strip
      // (head 9->12/12); slab depth is not aperture size.
      w.x1 - w.x0 <= 1.45 && w.y1 - w.y0 <= .95
      && w.z1 - w.z0 <= .8 && w.y0 >= 1.18);
  }
}
// No window where the hero is already sightline-clear / open.
ok('no rear window on open/clear gaadis',
  // Drive94: sedan/pickup rear glass was painted body, now cut
  // (head sedan 8->11/12, pickup 9->12/12 dead-rear).
  !REAR_WINDOWS.cycle && !REAR_WINDOWS.scooter && !REAR_WINDOWS.bike
  && !REAR_WINDOWS.tractor && !REAR_WINDOWS.thar
  && !!REAR_WINDOWS.pickup && !!REAR_WINDOWS.sedan);

// Lens clearance at the new pitches: behind the tail at rest
// and pull floor; auto still over its canopy, bus/ptruck lens
// under roof/cargo top (named trade, sightline is through the
// window now).
const TAIL: Record<string, number> = { auto: -1.31, bus: -4.56,
  ptruck: -3.67 };
for (const id of Object.keys(TAIL)) {
  const rest = lensAt(BASE[id] * .88, CHASE_PITCH[id], 0);
  const floor = lensAt(PULL[id], CHASE_PITCH[id], 0);
  ok(`${id} chase lens behind tail at rest + pull floor`,
    rest[2] < TAIL[id] - 3 && floor[2] < TAIL[id] - 1.5,
    `rest y${rest[1].toFixed(2)} z${rest[2].toFixed(2)} `
    + `floor y${floor[1].toFixed(2)} z${floor[2].toFixed(2)}`);
}
ok('auto lens over canopy, bus/ptruck under roof (through window)',
  lensAt(BASE.auto * .88, .08, 0)[1] > 1.78 + .25
  && lensAt(BASE.bus * .88, .08, 0)[1] < 3.09
  && lensAt(BASE.ptruck * .88, .08, 0)[1] < 3.34);

// Pane wiring: one clear-glass pane mesh per window gaadi,
// idempotent, aperture-sized.
for (const id of Object.keys(REAR_WINDOWS)) {
  const grp = new THREE.Group();
  ensureRearWindowPanes(grp, id as keyof typeof SEAT);
  ensureRearWindowPanes(grp, id as keyof typeof SEAT);
  const panes = grp.children.filter(c => c.name === 'rear_window_pane');
  const mat = panes[0]
    ? (panes[0] as THREE.Mesh).material as THREE.MeshStandardMaterial
    : null;
  ok(`${id} rear pane once, clear glass, no shadow`,
    panes.length === 1 && !!mat && mat.transparent
    && mat.opacity <= .1 && !mat.depthWrite
    && !(panes[0] as THREE.Mesh).castShadow,
    `opacity=${mat?.opacity}`);
}

// Shader wiring: treatVehicle on a synthetic bus (paint body)
// and lorry (paint + trim) bakes aModelPos and the material
// shader discards inside the rects.
const synth = (matName: string, meshName: string,
    shared?: THREE.MeshStandardMaterial) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(2, 3, 9),
    shared ?? new THREE.MeshStandardMaterial({ name: matName }));
  m.name = meshName; return m;
};
for (const [id, matName] of [['bus', 'Material_0'],
    ['lorry', 'body_paint'], ['lorry', 'trim'],
    ['auto', 'auto_paint']] as const) {
  const model = new THREE.Group();
  const shared = new THREE.MeshStandardMaterial({ name: matName });
  const body = synth(matName, 'body', shared);
  // Atlas gaadis share the material with wheels (paint class).
  model.add(body, synth(matName, 'wheel_RL', shared));
  treatVehicle(model, id);
  const mat = body.material as THREE.MeshStandardMaterial;
  const sh: any = { vertexShader: '#include <begin_vertex>',
    fragmentShader: '#include <map_fragment>\n'
      + '#include <roughnessmap_fragment>\n'
      + '#include <clipping_planes_fragment>' };
  mat.onBeforeCompile?.(sh, null as any);
  ok(`${id}/${matName} discard shader + aModelPos baked`,
    sh.fragmentShader.includes('discard')
    && sh.vertexShader.includes('aModelPos')
    && !!body.geometry.getAttribute('aModelPos'),
    `cacheKey=${mat.customProgramCacheKey?.()}`);
}

console.log(fails ? `drive93Seated: ${fails} FAIL`
  : 'drive93Seated: ALL PASS');
process.exit(fails ? 1 : 0);
