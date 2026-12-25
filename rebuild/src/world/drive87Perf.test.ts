// Drive87 lane-perf: shadow decimation (indexed+soup), PERF_D87
// pins, leaf shadow subsample contract via constants.
// Run: node --experimental-strip-types src/world/drive87Perf.test.ts
declare const process: any;
import * as THREE from 'three';
import { decimateShadowGeometry } from './assets.ts';
import { PROPS_SHADOW_CELL_M, LEAF_SHADOW_EVERY, PERF_D87,
  SHADOW_PROXY_LAYER } from './perfCull.ts';
let pass = 0, fail = 0;
const ok = (c: boolean, m: string) => {
  c ? pass++ : fail++; if (!c) console.log('FAIL', m);
};
ok(PROPS_SHADOW_CELL_M === .12 && LEAF_SHADOW_EVERY === 3
  && SHADOW_PROXY_LAYER === 1, 'D87 shadow constants pinned');
ok(PERF_D87.dakgharShadowDrawsAfter === 1
  && PERF_D87.dakgharShadowDrawsBefore === 12,
  'dakghar shadow draws 12 -> 1 pinned');
ok(PERF_D87.propsShadowSpawnAfter
    < PERF_D87.propsShadowSpawnBefore / 2
  && PERF_D87.leafShadowSpawnAfter
    <= Math.ceil(PERF_D87.leafShadowSpawnBefore / LEAF_SHADOW_EVERY),
  'props/leaf shadow spawn cuts pinned');
ok(PERF_D87.spawn198Projected.draws === 167
  && PERF_D87.spawn198Projected.trisCeiling <= 350_000,
  'spawn198 projection 167 draws / <=346k tris (law draws bust)');

const tri = (g: THREE.BufferGeometry) =>
  (g.index ? g.index.count : g.attributes.position.count) / 3;
{ // indexed input (props chunks are welded+indexed)
  const g = new THREE.BoxGeometry(4, 2, 4, 48, 24, 48);
  const d = decimateShadowGeometry(g, PROPS_SHADOW_CELL_M);
  ok(tri(d) < tri(g), `indexed decimate ${tri(g)} -> ${tri(d)} tris`);
  ok(Object.keys(d.attributes).join() === 'position',
    'shadow geometry is position-only');
  ok(!!d.index && d.boundingSphere !== null,
    'shadow geometry indexed with bounding sphere');
}
{ // soup input (dakghar-style non-indexed prims)
  const g = new THREE.BoxGeometry(2, 2, 2, 16, 16, 16).toNonIndexed();
  const d = decimateShadowGeometry(g, .22);
  ok(tri(d) < tri(g) / 2, `soup decimate ${tri(g)} -> ${tri(d)} tris`);
}
{ // degenerate-safe: tiny geometry at coarse cell collapses, no NaN
  const g = new THREE.BoxGeometry(.05, .05, .05);
  const d = decimateShadowGeometry(g, .12);
  const p = d.getAttribute('position');
  let finite = true;
  for (let i = 0; i < p.count * 3; i++)
    if (!Number.isFinite(p.array[i])) finite = false;
  ok(finite, 'tiny geometry decimation stays finite');
}
console.log(`drive87Perf tests: ${pass} PASS / ${fail} FAIL`);
if (fail) process.exit(1);
