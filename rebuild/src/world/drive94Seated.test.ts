// Drive94 lane-seated: remaining seated visibility after
// Drive93 rear windows. GLB triangle raycast (probe2 method:
// glass excluded, discard rects applied at hit point, head
// seat+.62..+.92 / torso +.25..+.55 grids, rest dist=base*.88,
// close .55x) BEFORE -> AFTER, dead-rear rest head/torso/grip:
// tractor pitch .24->.08 head 6->12/12 (canopy crown), auto
// rect crown strip 9->12/12, sedan rear-glass rect 8->11/12
// (12/12 fast), pickup cab-rear rect 9->12/12, ptruck cab
// window y0 1.85->1.70 torso 6->9/9 + grip hidden->visible.
// Close view (.55x) head/torso: bus bias 35->8deg 6/9->12/9,
// ptruck 45->8deg 1/0->10/9, rpickup 45->5deg 7/7->12/7,
// pickup 32->15deg 11/5->11/9, thar 38->45deg 9/3->12/6+grip,
// auto 42->45deg 5/7->6/8, lorry +45deg 12/0->12/3+grip.
// Residuals named: sedan torso 0/9, lorry torso 0/9, thar
// dead-rear torso 1/9 + grip hidden = driver seat-back /
// headrest, physical, not cut; auto close head 6/12 (canopy
// side) vs dead-rear close 9/12 trade stands. This suite gates
// the geometry/wiring behind those counts; it does not
// re-raycast GLBs. Headless math only; Gate0 UNPASSED until
// Ratin drives real Chrome.
declare const process: { exit(code: number): never };
import * as THREE from 'three';
import { CHASE_PITCH, CLOSE_YAW_BIAS, CLOSE_PITCH }
  from '../camera/chase.ts';
import { SEAT, driverReach } from './seated.ts';
import { REAR_WINDOWS, rearWindowDiscard, treatVehicle,
  mergeSameMaterial, buildFarProxy } from './assets.ts';

let fails = 0;
const ok = (n: string, c: boolean, x = '') => {
  console.log(`${c ? 'PASS' : 'FAIL'} ${n} ${x}`); if (!c) fails++; };

const BASE: Record<string, number> = { cycle: 5.6, scooter: 6,
  auto: 6.8, pickup: 7.4, tractor: 7.6, truck: 9.4, sedan: 7.2,
  lorry: 7.8, bike: 6.0, bus: 13.5, ptruck: 11.5, thar: 7.6,
  rpickup: 7.8, willys: 7.2, ttruck: 13.0 }; // Drive95 main chase dist
type V3 = [number, number, number];
const lensAt = (dist: number, pitch: number, bias: number): V3 =>
  [-Math.sin(bias) * Math.cos(pitch) * dist,
   1.6 + Math.sin(pitch) * dist,
   -Math.cos(bias) * Math.cos(pitch) * dist];

ok('Drive94 tractor pitch .08, close bias retune table',
  CHASE_PITCH.tractor === .08
  && CLOSE_YAW_BIAS.auto === .785 && CLOSE_YAW_BIAS.bus === .14
  && CLOSE_YAW_BIAS.ptruck === .14 && CLOSE_YAW_BIAS.pickup === .26
  && CLOSE_YAW_BIAS.rpickup === .09 && CLOSE_YAW_BIAS.thar === .785
  && CLOSE_YAW_BIAS.lorry === .785
  && !('sedan' in CLOSE_YAW_BIAS) && !('truck' in CLOSE_YAW_BIAS)
  && !('tractor' in CLOSE_YAW_BIAS));

// Tractor lens under canopy roof (2.45), behind tail (-1.81)
// at rest and at the 3.4m pull floor.
{
  const rest = lensAt(BASE.tractor * .88, CHASE_PITCH.tractor, 0);
  const floor = lensAt(3.4, CHASE_PITCH.tractor, 0);
  ok('tractor lens under canopy, behind tail rest+floor',
    rest[1] < 2.32 && rest[2] < -1.81 - 3
    && floor[1] < 2.32 && floor[2] < -1.81 - 1,
    `rest y${rest[1].toFixed(2)} z${rest[2].toFixed(2)} `
    + `floor y${floor[1].toFixed(2)} z${floor[2].toFixed(2)}`);
}

// Dead-rear sightline from rest lens to a hero point must
// thread every rect of the gaadi (segment crossing at each
// rect mid-plane inside the rect + discard twin agrees).
const threads = (id: string, p: V3): boolean => {
  const lens = lensAt(BASE[id] * .88, CHASE_PITCH[id], 0);
  return (REAR_WINDOWS[id] ?? []).every(w => {
    const zm = (w.z0 + w.z1) / 2;
    const t = (zm - lens[2]) / (p[2] - lens[2]);
    const px = lens[0] + t * (p[0] - lens[0]);
    const py = lens[1] + t * (p[1] - lens[1]);
    return t > 0 && t < 1 && px >= w.x0 && px <= w.x1
      && py >= w.y0 && py <= w.y1
      && rearWindowDiscard(id, { x: px, y: py, z: zm });
  });
};
for (const id of ['auto', 'bus', 'ptruck', 'lorry', 'rpickup',
    'pickup']) {
  const s = SEAT[id as keyof typeof SEAT];
  ok(`${id} crown+head sightlines thread rear window(s)`,
    threads(id, [s.seat[0], s.seat[1] + .92, s.seat[2]])
    && threads(id, [s.seat[0], s.seat[1] + .77, s.seat[2]]));
}
// Sedan/truck crown ray passes over the rect top (roof edge /
// pagdi row, probe-visible or named residual); head threads.
for (const id of ['sedan', 'truck']) {
  const s = SEAT[id as keyof typeof SEAT];
  ok(`${id} head sightline threads rear window`,
    threads(id, [s.seat[0], s.seat[1] + .77, s.seat[2]]));
}
// Torso + hands where the window now reaches them (ptruck cab
// y0 1.70, bus/rpickup/auto windows); seat-back gaadis
// (sedan/lorry/thar torso) are named residuals, not asserted.
// rpickup torso/grip rays pass under its window over the open
// bed (probe torso 5/9 + grip visible), so no thread assert.
for (const id of ['ptruck', 'bus']) {
  const s = SEAT[id as keyof typeof SEAT];
  ok(`${id} torso+grip sightlines thread rear window(s)`,
    threads(id, [s.seat[0], s.seat[1] + .40, s.seat[2]])
    && threads(id, s.gripL as V3) && threads(id, s.gripR as V3));
}
ok('auto grip sightline threads canopy window',
  threads('auto', SEAT.auto.gripL as V3)
  && threads('auto', SEAT.auto.gripR as V3));
ok('sedan grip sightline threads rear-glass rect',
  threads('sedan', SEAT.sedan.gripL as V3));

// Hands on wheel/handle within IK clamps, every gaadi (the
// position half of visibility: no standing, no hover — butt
// and sole surfaces are gated by seated.test DRIVER_SURFACES).
for (const id of Object.keys(BASE)) {
  const r = driverReach(id as keyof typeof SEAT);
  ok(`${id} hands within IK reach straight+lock`,
    r.arm <= .533 && r.leg <= .760,
    `arm=${r.arm.toFixed(3)} leg=${r.leg.toFixed(3)}`);
}

// Close lens stays driver-side rear for every biased gaadi.
for (const [id, bias] of Object.entries(CLOSE_YAW_BIAS)) {
  const lens = lensAt(BASE[id] * .55 * .88,
    CLOSE_PITCH[id] ?? CHASE_PITCH[id], bias);
  ok(`${id} close lens driver-side rear`,
    lens[0] < 0 && lens[2] < 0,
    `lens=${lens.map(v => v.toFixed(2)).join(',')}`);
}

// Shader wiring: DoubleSide interior on single-sided atlas
// window gaadis + thar, bed discard, array-material bake.
const synth = (matName: string, meshName: string,
    shared?: THREE.MeshStandardMaterial) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(2, 3, 9),
    shared ?? new THREE.MeshStandardMaterial({ name: matName }));
  m.name = meshName; return m;
};
const shaderOf = (mat: THREE.MeshStandardMaterial) => {
  const sh: any = { vertexShader: '#include <begin_vertex>',
    fragmentShader: '#include <map_fragment>\n'
      + '#include <roughnessmap_fragment>\n'
      + '#include <clipping_planes_fragment>' };
  mat.onBeforeCompile?.(sh, null as any);
  return sh;
};
for (const id of ['bus', 'ptruck', 'rpickup', 'thar', 'sedan',
    'pickup']) {
  const model = new THREE.Group();
  // Atlas gaadis share one material body+wheels (paint clone
  // only exists when the material is shared, as in the GLBs).
  const shared = new THREE.MeshStandardMaterial(
    { name: id === 'sedan' ? 'body_paint'
      : id === 'pickup' ? 'body' : 'Material_0' });
  const body = synth(shared.name, 'body', shared);
  model.add(body, synth(shared.name, 'wheel_RL', shared));
  treatVehicle(model, id);
  const mat = body.material as THREE.MeshStandardMaterial;
  ok(`${id} body DoubleSide interior`,
    mat.side === THREE.DoubleSide, `side=${mat.side}`);
}
{ // bed prim on a window gaadi discards in the rect too
  const model = new THREE.Group();
  const bed = synth('bed', 'bed');
  model.add(bed);
  treatVehicle(model, 'rpickup');
  const mat = bed.material as THREE.MeshStandardMaterial;
  ok('rpickup bed discard shader + aModelPos baked',
    shaderOf(mat).fragmentShader.includes('discard')
    && !!bed.geometry.getAttribute('aModelPos'));
}
{ // array-material body prim still bakes aModelPos
  const model = new THREE.Group();
  const m = new THREE.Mesh(new THREE.BoxGeometry(2, 3, 9),
    [new THREE.MeshStandardMaterial({ name: 'Material_0' }),
     new THREE.MeshStandardMaterial({ name: 'trim' })]);
  m.name = 'body';
  model.add(m);
  treatVehicle(model, 'bus');
  ok('bus array-material prim bakes aModelPos',
    !!m.geometry.getAttribute('aModelPos'));
}
{ // tyre clone stays single-sided (no fill cost on rubber)
  const model = new THREE.Group();
  const shared = new THREE.MeshStandardMaterial(
    { name: 'Material_0' });
  const wheel = synth('Material_0', 'wheel_RL', shared);
  model.add(synth('Material_0', 'body', shared), wheel);
  treatVehicle(model, 'bus');
  ok('bus tyre clone DoubleSide (Drive125 #8 opaque tyre law)',
    (wheel.material as THREE.MeshStandardMaterial).side
      === THREE.DoubleSide);
}

// Merge: biggest prim is a shaderless tyre, small paint prim
// carries the window shader — merged soup must keep it.
{
  const model = new THREE.Group();
  const shared = new THREE.MeshStandardMaterial(
    { name: 'Material_0' });
  const body = synth('Material_0', 'body', shared);
  const wheel = new THREE.Mesh(
    new THREE.BoxGeometry(1, 1, 1, 6, 6, 6), shared);
  wheel.name = 'wheel_RL';
  model.add(body, wheel);
  treatVehicle(model, 'bus');
  // Force one merge band (roughness) so paint+tyre soup together.
  (body.material as THREE.MeshStandardMaterial).roughness = .5;
  (wheel.material as THREE.MeshStandardMaterial).roughness = .5;
  mergeSameMaterial(model);
  const merged = model.children.find(c =>
    c.name.endsWith('-merged')) as THREE.Mesh | undefined;
  const mat = merged?.material as THREE.MeshStandardMaterial;
  ok('merge keeps rear-window shader from non-base prim',
    !!merged && !!mat
    && shaderOf(mat).fragmentShader.includes('discard')
    && !!merged.geometry.getAttribute('aModelPos'),
    `merged=${merged?.name}`);
}

// Far proxy: window shader + aModelPos/aPaintDust survive
// decimation (windows no longer fail solid at the far tier).
{
  const model = new THREE.Group();
  const shared = new THREE.MeshStandardMaterial(
    { name: 'Material_0' });
  model.add(synth('Material_0', 'body', shared),
    synth('Material_0', 'wheel_RL', shared));
  treatVehicle(model, 'bus');
  const { proxy, core } = buildFarProxy(model, [], []);
  const mesh = proxy.children[0] as THREE.Mesh | undefined;
  const mat = mesh?.material as THREE.MeshStandardMaterial;
  ok('far proxy carries window shader + shader attrs',
    core.length > 0 && !!mesh && !!mat
    && shaderOf(mat).fragmentShader.includes('discard')
    && !!mesh.geometry.getAttribute('aModelPos')
    && !!mesh.geometry.getAttribute('aPaintDust'),
    `core=${core.length} proxyMeshes=${proxy.children.length}`);
}

console.log(fails ? `drive94Seated: ${fails} FAIL`
  : 'drive94Seated: ALL PASS');
process.exit(fails ? 1 : 0);
