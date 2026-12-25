// Drive97 lane-tacoma: headlamp cluster (smoked projector diffuse,
// smoked lens cover + env cap, per-channel env baked through the
// lamp merge), Drive96 trim regex scoped to pickup, labels
// de-badged. Synthetic prims only; visual verdict owed (Gate0 open).
// Run: node --experimental-strip-types src/world/drive97Tacoma.test.ts
declare const process: any;
import * as THREE from 'three';
import { lampColour, treatVehicle } from './assets.ts';
import { vehicleLabel } from './fleet.ts';
let fail = 0;
const ok = (n: string, c: boolean, d = '') => {
  console.log(c ? 'PASS' : 'FAIL', n, d); if (!c) fail++; };

ok('housing dark, projector smoked chrome, warm emissive',
  lampColour('front_lights')!.color < 0x333333
  && lampColour('headlights')!.color === 0x8f979c
  && lampColour('headlights')!.emissive === 0xffe9b8);
ok('labels de-badged',
  vehicleLabel('pickup') === 'double-cab pickup'
  && vehicleLabel('thar') === 'off-road 4x4'
  && vehicleLabel('willys') === 'old army jeep'
  && vehicleLabel('ttruck') === 'heavy painted truck');

{
  const root = new THREE.Group();
  const prim = (mat: string, mesh: string) => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(.4, .1, .05),
      new THREE.MeshStandardMaterial({ name: mat }));
    o.name = mesh; root.add(o); return o;
  };
  prim('front_lights', 'pickup_front_lights');
  prim('headlights', 'pickup_headlights');
  prim('rear_lights', 'pickup_rear_lights');
  const lens = prim('headlights_glass', 'pickup_headlights_glass');
  const plastic = prim('plastic', 'pickup_plastic');
  treatVehicle(root, 'pickup');
  const lm = lens.material as THREE.MeshStandardMaterial;
  ok('lens smoked cover, opacity/env capped',
    lm.opacity === .10 && lm.envMapIntensity === .25
    && lm.roughness === .22
    && lm.color.r > .2 && lm.color.r < .55);
  const pm = plastic.material as THREE.MeshStandardMaterial;
  ok('pickup plastic matte trim (Drive96 kept)',
    pm.roughness === .92 && pm.metalness === 0
    && pm.envMapIntensity === .3);
  let merged: THREE.Mesh | undefined;
  root.traverse(o => {
    if ((o as THREE.Mesh).name === 'pickup_lamps-merged')
      merged = o as THREE.Mesh;
  });
  const fin = merged!.geometry.getAttribute('aLampFinish');
  const envs = new Set<string>();
  for (let i = 0; i < fin.count; i++) envs.add(fin.getZ(i).toFixed(2));
  ok('lamp merge bakes per-channel env (housing .25, projector .45)',
    fin.itemSize === 3 && envs.has('0.25') && envs.has('0.45'),
    [...envs].join(','));
  const sh: any = {
    vertexShader: '#include <common>\n#include <begin_vertex>',
    fragmentShader: '#include <common>\n'
      + '#include <envmap_common_pars_fragment>\n'
      + '#include <roughnessmap_fragment>\n'
      + '#include <metalnessmap_fragment>\n'
      + '#include <emissivemap_fragment>',
    uniforms: {},
  };
  (merged!.material as THREE.Material).onBeforeCompile(sh, null as any);
  ok('lamp shader reads env from varying',
    sh.fragmentShader.includes('#define envMapIntensity vLampFinish.z')
    && sh.vertexShader.includes('attribute vec3 aLampFinish'));
}
{
  // Drive96 trim regex must not repaint other gaadis.
  const root = new THREE.Group();
  const m = new THREE.MeshStandardMaterial(
    { name: 'plastic', color: 0x74302c });
  const o = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), m);
  o.name = 'sedan_plastic'; root.add(o);
  treatVehicle(root, 'sedan');
  ok('non-pickup plastic untreated (Drive97 scope)',
    (o.material as THREE.MeshStandardMaterial).color.getHex() === 0x74302c);
}
console.log(fail ? `drive97Tacoma: ${fail} FAIL` : 'drive97Tacoma: PASS');
process.exit(fail ? 1 : 0);
