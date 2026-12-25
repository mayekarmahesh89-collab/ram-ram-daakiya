// Drive91 lane-vehicles: Tacoma lamp finish split (matte housing
// vs chrome projector, env caps), body-paint sill dust/sun-fade
// bake, truck-board relief + bump. Code/material only, no new
// assets. Visual/feel UNPROVEN until Ratin Chrome (Gate0 open).
// Run: node --experimental-strip-types src/world/drive91Vehicles.test.ts
declare const process: any;
// @ts-ignore node builtin in test
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { lampFinish, paintDustMix, treatVehicle, mergeSameMaterial }
  from './assets.ts';
import { TRUCK_PAINT_BUMP, TRUCK_PAINT_PANELS } from './truckPaint.ts';
let fail = 0;
const ok = (n: string, c: boolean, d = '') => {
  console.log(c ? 'PASS' : 'FAIL', n, d); if (!c) fail++; };

// Lamp finish: housing matte/dark-env, projector reflective.
{
  const housing = lampFinish('front_lights');
  const proj = lampFinish('headlights');
  ok('housing matte, dielectric, low env',
    housing.roughness >= .55 && housing.metalness === 0
    && housing.env <= .3, JSON.stringify(housing));
  ok('projector matte chrome, env capped',
    proj.roughness === .25 && proj.metalness === .35
    && proj.env === .45, JSON.stringify(proj));
  ok('tail/turn lenses glossy, env capped <1',
    lampFinish('rear_lights').roughness <= .25
    && lampFinish('turnsignal_lights').env < 1
    && lampFinish('reverse_lights').env < 1);
}
// Dust band shape: sill strong, waist clean, roof fade only.
{
  ok('dust at sill ~1', paintDustMix(.2)[0] > .99);
  ok('dust gone at waist', paintDustMix(.9)[0] === 0);
  ok('dust monotonic', paintDustMix(.4)[0] > paintDustMix(.7)[0]);
  ok('no fade low, fade capped high',
    paintDustMix(.5)[1] === 0 && paintDustMix(2)[1] === .5);
}
// Synthetic Tacoma-like model: paint bake in root space (door
// prim offset proves local position is not trusted), lamp merge
// carries finish + env cap, mergeSameMaterial keeps dust+shader.
{
  const model = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.4, 4),
    new THREE.MeshStandardMaterial({ name: 'body', color: 0x74302c }));
  body.position.y = .9; body.name = 'pickup_body';
  const housing = new THREE.Mesh(new THREE.BoxGeometry(1.5, .11, .1),
    new THREE.MeshStandardMaterial({ name: 'front_lights' }));
  housing.position.set(0, .95, -2); housing.name = 'pickup_front_lights';
  const proj = new THREE.Mesh(new THREE.BoxGeometry(1.36, .04, .06),
    new THREE.MeshStandardMaterial({ name: 'headlights' }));
  proj.position.set(0, .95, -2.02); proj.name = 'pickup_headlights';
  const tail = new THREE.Mesh(new THREE.BoxGeometry(1.5, .2, .08),
    new THREE.MeshStandardMaterial({ name: 'rear_lights' }));
  tail.position.set(0, .9, 2); tail.name = 'pickup_rear_lights';
  model.add(body, housing, proj, tail);
  const lamps = treatVehicle(model, 'pickup');
  const dust = body.geometry.getAttribute('aPaintDust');
  ok('paint geometry cloned + aPaintDust baked', !!dust
    && dust.count === body.geometry.getAttribute('position').count);
  let maxDust = 0, minDust = 1;
  for (let i = 0; i < dust.count; i++) {
    maxDust = Math.max(maxDust, dust.getX(i));
    minDust = Math.min(minDust, dust.getX(i));
  }
  ok('sill dusty, roof clean in one prim',
    maxDust > .9 && minDust === 0, `${minDust}..${maxDust}`);
  ok('paint shader key drive91+94 rear-window pickup',
    // Drive94: pickup gained a cab rear-window rect, so its
    // paint shader is dust+discard, keyed accordingly.
    (body.material as THREE.Material).customProgramCacheKey()
      === 'drive93-paint-dust+rear-window-pickup+drive177-tacoma-noise');
  ok('lamp proxies survive merge',
    !!lamps.head && !!lamps.head2 && !!lamps.tail);
  let merged: THREE.Mesh | undefined;
  model.traverse(o => {
    if ((o as THREE.Mesh).name === 'pickup_lamps-merged')
      merged = o as THREE.Mesh;
  });
  ok('lamp merge exists, env capped .45', !!merged
    && (merged!.material as THREE.MeshStandardMaterial)
      .envMapIntensity === .45);
  ok('aLampFinish carries per-channel env (Drive97)',
    merged!.geometry.getAttribute('aLampFinish').itemSize === 3);
  const fin = merged!.geometry.getAttribute('aLampFinish');
  const roughs = new Set<string>();
  for (let i = 0; i < fin.count; i++)
    roughs.add(fin.getX(i).toFixed(2));
  ok('per-channel roughness baked (housing .62 + projector .25)',
    roughs.has('0.62') && roughs.has('0.25'),
    [...roughs].join(','));
  // Shader text compiles structurally (chunk anchors present).
  const sh: any = {
    vertexShader: '#include <common>\n#include <begin_vertex>',
    fragmentShader: '#include <common>\n#include <clipping_planes_fragment>\n'
      + '#include <map_fragment>\n#include <roughnessmap_fragment>\n'
      + '#include <metalnessmap_fragment>\n#include <emissivemap_fragment>',
    uniforms: {},
  };
  (merged!.material as THREE.Material).onBeforeCompile(sh, null as any);
  ok('lamp shader injects finish override',
    sh.fragmentShader.includes('roughnessFactor = vLampFinish.x')
    && sh.vertexShader.includes('attribute vec3 aLampFinish'));
  const sh2: any = {
    vertexShader: '#include <begin_vertex>',
    fragmentShader: '#include <clipping_planes_fragment>\n'
      + '#include <map_fragment>\n#include <roughnessmap_fragment>',
    uniforms: {},
  };
  (body.material as THREE.Material).onBeforeCompile(sh2, null as any);
  ok('paint shader injects dust mix + roughness',
    sh2.fragmentShader.includes('vPaintDust.x * .38')
    && sh2.vertexShader.includes('attribute vec2 aPaintDust'));
  mergeSameMaterial(model); // must not throw / strip hooks
  ok('mergeSameMaterial survives dust geometry', true);
}
// Truck paint relief pins.
{
  ok('bump scale subtle', TRUCK_PAINT_BUMP > 0 && TRUCK_PAINT_BUMP <= .03);
  ok('panels truck+lorry+ttruck (Drive125)',
    Object.keys(TRUCK_PAINT_PANELS).sort().join() === 'lorry,truck,ttruck');
  const paint = readFileSync(new URL('./truckPaint.ts', import.meta.url), 'utf8');
  // Drive94: bumpMap is the map object itself (was a cloned
  // texture = a second full-canvas GPU upload per panel).
  ok('board detail wired side+rear',
    paint.includes('boardDetail(g, 2048, 1024)')
    && paint.includes('boardDetail(g, 1536, 1024)')
    && paint.includes('bumpMap: map'));
  const main = readFileSync(new URL('../main.ts', import.meta.url), 'utf8');
  ok('overlay lamp env capped', main.includes(
    'envMapIntensity: .45 }); // Drive91: overlay lenses'));
}
console.log(fail ? `drive91Vehicles: ${fail} FAIL`
  : 'drive91Vehicles: PASS');
process.exit(fail ? 1 : 0);
