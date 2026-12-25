// Drive177 lane-tacoma pins (tacoma/PATCH.md T1-T5): matte
// projector/lens/glass/mirror/body finishes (no glossy slab),
// lateral-noise paint shader pickup-only, trim value break off
// tyre black, rim env cap surviving merge. Synthetic prims only,
// same harness shape as drive96/97Tacoma; no new texture (T5:
// body map null; source-diff eyeball + bundle delta are the
// integrator's, not asserted here). Visual/feel UNPROVEN until
// Ratin Chrome (Gate0 open).
// Run: node --experimental-strip-types src/world/drive177Tacoma.test.ts
declare const process: any;
import * as THREE from 'three';
import { lampFinish, treatVehicle, mergeSameMaterial }
  from './assets.ts';
let fail = 0;
const ok = (n: string, c: boolean, d = '') => {
  console.log(c ? 'PASS' : 'FAIL', n, d); if (!c) fail++; };
const near = (a: number, b: number) => Math.abs(a - b) < .001;
const mat = (m: THREE.Mesh) =>
  m.material as THREE.MeshStandardMaterial;

// T1: per-lamp finishes exact; rear/turn/reverse unmoved (S5).
{
  const eq = (n: string, r: number, m: number, e: number) => {
    const f = lampFinish(n);
    return f.roughness === r && f.metalness === m && f.env === e;
  };
  ok('T1 lampFinish front/head/reverse/rear/turn exact',
    eq('front_lights', .62, 0, .25)
    && eq('headlights', .25, .35, .45)
    && eq('reverse_lights', .16, .05, .5)
    && eq('rear_lights', .2, .05, .45)
    && eq('turnsignal_lights', .2, .05, .45),
    JSON.stringify(lampFinish('headlights')));
}

// T2: lamp merge channels survive per-vertex (housing and lens
// now share env .25, so set membership alone proves nothing).
{
  const root = new THREE.Group();
  const prim = (matName: string, mesh: string) => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(.4, .1, .05),
      new THREE.MeshStandardMaterial({ name: matName }));
    o.name = mesh; root.add(o); return o;
  };
  prim('front_lights', 'pickup_front_lights');
  prim('headlights', 'pickup_headlights');
  prim('rear_lights', 'pickup_rear_lights');
  const turn = prim('turnsignal_lights', 'pickup_turnsignal_lights');
  prim('reverse_lights', 'pickup_reverse_lights');
  // Door stray shares the turn material under its own parent.
  const door = new THREE.Group(); door.name = 'door_hinge';
  const stray = new THREE.Mesh(new THREE.BoxGeometry(.1, .05, .03),
    turn.material);
  stray.name = 'door_driver_indicator'; door.add(stray);
  root.add(door);
  const lamps = treatVehicle(root, 'pickup');
  let merged: THREE.Mesh | undefined;
  root.traverse(o => {
    if ((o as THREE.Mesh).name === 'pickup_lamps-merged')
      merged = o as THREE.Mesh;
  });
  ok('T2 pickup_lamps-merged exists', !!merged);
  lamps.turnL.emissiveIntensity = .7;
  ok('T2 turnL/turnR independent proxies, turnDoor present',
    lamps.turnL.emissiveIntensity === .7
    && lamps.turnR.emissiveIntensity === 0
    && !!lamps.turnDoor);
  lamps.turnL.emissiveIntensity = 0;
  const fin = merged!.geometry.getAttribute('aLampFinish');
  const chan = merged!.geometry.getAttribute('aLampChannel');
  const envs = new Set<string>();
  for (let i = 0; i < fin.count; i++) envs.add(fin.getZ(i).toFixed(2));
  const chanFin = (ch: number, r: number, m: number, e: number) => {
    let n = 0;
    for (let i = 0; i < chan.count; i++) {
      if (chan.getX(i) !== ch) continue;
      n++;
      if (!near(fin.getX(i), r) || !near(fin.getY(i), m)
        || !near(fin.getZ(i), e)) return false;
    }
    return n > 0;
  };
  ok('T2 baked env set has housing .25 + projector .45',
    envs.has('0.25') && envs.has('0.45'), [...envs].join(','));
  ok('T2 head channel 5 all (.25,.35,.45), housing 6 (.62,0,.25)',
    chanFin(5, .25, .35, .45) && chanFin(6, .62, 0, .25));
}

// T3 + T5: body/bed finish, noise shader, key, baked attrs;
// sedan control proves pickup-only scope (S2).
{
  const paintFrag = (m: THREE.Mesh) => {
    const sh: any = {
      vertexShader: '#include <begin_vertex>',
      fragmentShader: '#include <clipping_planes_fragment>\n'
        + '#include <map_fragment>\n'
        + '#include <roughnessmap_fragment>',
      uniforms: {},
    };
    (m.material as THREE.Material).onBeforeCompile(sh, null as any);
    return sh.fragmentShader as string;
  };
  const root = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.4, 4),
    new THREE.MeshStandardMaterial(
      { name: 'body', color: 0x74302c }));
  body.position.y = .9; body.name = 'pickup_body';
  const bed = new THREE.Mesh(new THREE.BoxGeometry(1.8, .5, 1.6),
    new THREE.MeshStandardMaterial(
      { name: 'bed', color: 0x74302c }));
  bed.position.set(0, .8, 1.2); bed.name = 'pickup_bed';
  root.add(body, bed);
  treatVehicle(root, 'pickup');
  const bp = body.material as THREE.MeshPhysicalMaterial;
  const dp = bed.material as THREE.MeshPhysicalMaterial;
  ok('T3 body physical rough .60 clearcoat .15/.55, map null (T5)',
    bp.isMeshPhysicalMaterial && bp.roughness === .60
    && bp.clearcoat === .15 && bp.clearcoatRoughness === .55
    && bp.map === null,
    `r${bp.roughness} cc${bp.clearcoat}/${bp.clearcoatRoughness}`);
  ok('T3 bed rough .68 clearcoat .0525',
    dp.roughness === .68 && near(dp.clearcoat, .0525),
    `r${dp.roughness} cc${dp.clearcoat}`);
  const frag = paintFrag(body);
  ok('T3 noise injected, tacN before roughness, discard kept',
    frag.includes('tacVal(vModelPos.xz')
    && frag.includes('max(tacN - .5, 0.) * .3')
    && frag.indexOf('float tacN')
      < frag.indexOf('roughnessFactor = clamp')
    && frag.includes('discard;')
    && frag.includes('vModelPos.x >='));
  ok('T3 cache key exact, aModelPos + aPaintDust baked',
    bp.customProgramCacheKey()
      === 'drive93-paint-dust+rear-window-pickup'
        + '+drive177-tacoma-noise'
    && !!body.geometry.getAttribute('aModelPos')
    && !!body.geometry.getAttribute('aPaintDust')
    && !!bed.geometry.getAttribute('aModelPos')
    && !!bed.geometry.getAttribute('aPaintDust'));
  const sroot = new THREE.Group();
  const sbody = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.4, 4),
    new THREE.MeshStandardMaterial(
      { name: 'body', color: 0x74302c }));
  sbody.name = 'sedan_body'; sroot.add(sbody);
  treatVehicle(sroot, 'sedan');
  ok('T3 sedan control: no tacVal, plain rear-window key',
    !paintFrag(sbody).includes('tacVal')
    && (sbody.material as THREE.Material).customProgramCacheKey()
      === 'drive93-paint-dust+rear-window-sedan');
}

// T4: trim/mirror/glass/rim exact + sedan controls; rim env
// cap survives mergeSameMaterial (group-min env).
{
  const root = new THREE.Group();
  const prim = (matName: string, mesh: string, hex = 0x808080,
      parent: THREE.Object3D = root) => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(.4, .1, .05),
      new THREE.MeshStandardMaterial(
        { name: matName, color: hex }));
    o.name = mesh; parent.add(o); return o;
  };
  const plastic = prim('plastic', 'pickup_plastic', 0x161413);
  const dark = prim('dark', 'pickup_dark', 0x000000);
  const mirrors = prim('mirrors', 'pickup_mirrors', 0x9aa0a4);
  const glass = prim('glass', 'pickup_glass', 0x141c20);
  const lens = prim('headlights_glass',
    'pickup_headlights_glass', 0x202020);
  const wheel = new THREE.Group(); wheel.name = 'wheel_FL';
  root.add(wheel);
  const rimSrc = new THREE.MeshStandardMaterial(
    { name: 'rim_color', color: 0x8a857c });
  const rim = new THREE.Mesh(new THREE.BoxGeometry(.3, .3, .1),
    rimSrc);
  rim.name = 'wheel_FL_rim_color'; wheel.add(rim);
  const rim2 = new THREE.Mesh(new THREE.BoxGeometry(.3, .3, .1),
    rimSrc);
  rim2.name = 'wheel_FL_rim_color2'; wheel.add(rim2);
  treatVehicle(root, 'pickup');
  const exact = (m: THREE.Mesh, hex: number, r: number,
      metal: number, env: number) => mat(m).color.getHex() === hex
    && mat(m).roughness === r && mat(m).metalness === metal
    && mat(m).envMapIntensity === env;
  ok('T4 plastic 0x453c33/.92/0/.3, dark 0x2b251f/.95/0/.3',
    exact(plastic, 0x453c33, .92, 0, .3)
    && exact(dark, 0x2b251f, .95, 0, .3));
  ok('T4 mirrors 0x6a6e70/.4/.3/.35, glass 0x46565c/.16/.1/.4 op .42',
    exact(mirrors, 0x6a6e70, .4, .3, .35)
    && exact(glass, 0x46565c, .16, .1, .4)
    && mat(glass).opacity === .42);
  ok('T1/T4 no Tacoma finish rough <.15 (lens .22 incl.)',
    [lampFinish('headlights').roughness, mat(lens).roughness,
      mat(glass).roughness, mat(mirrors).roughness]
      .every(r => r >= .15)
    && mat(lens).roughness === .22
    && mat(lens).envMapIntensity === .25
    && mat(lens).opacity === .10);
  ok('T4 rim rough .5 metal .35 env .4, colour max <.17 linear',
    mat(rim).roughness === .5 && mat(rim).metalness === .35
    && mat(rim).envMapIntensity === .4
    && Math.max(mat(rim).color.r, mat(rim).color.g,
      mat(rim).color.b) < .17,
    mat(rim).color.toArray().map(x => x.toFixed(3)).join(','));
  mergeSameMaterial(root);
  let rimMerged: THREE.Mesh | undefined;
  root.traverse(o => {
    if ((o as THREE.Mesh).name === 'wheel_FL_rim_color-merged')
      rimMerged = o as THREE.Mesh;
  });
  ok('T4 rim-merged env === .4 after mergeSameMaterial',
    !!rimMerged && mat(rimMerged!).envMapIntensity === .4);
  // Controls: fleet glass/plastic/rim unmoved.
  const sroot = new THREE.Group();
  const sprim = (matName: string, mesh: string, hex: number) => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(.4, .1, .05),
      new THREE.MeshStandardMaterial(
        { name: matName, color: hex }));
    o.name = mesh; sroot.add(o); return o;
  };
  const sglass = sprim('glass', 'sedan_glass', 0x141c20);
  const splastic = sprim('plastic', 'sedan_plastic', 0x74302c);
  const srim = sprim('rim_color', 'sedan_rim_color', 0x8a857c);
  treatVehicle(sroot, 'sedan');
  ok('T4 sedan controls: glass .07/.8, plastic kept, rim env .55',
    mat(sglass).roughness === .07
    && mat(sglass).envMapIntensity === .8
    && mat(splastic).color.getHex() === 0x74302c
    && mat(srim).envMapIntensity === .55);
}
console.log(fail ? `drive177Tacoma: ${fail} FAIL`
  : 'drive177Tacoma: PASS');
process.exit(fail ? 1 : 0);
