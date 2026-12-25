// Drive86 lane-perf: far-proxy uint16-uv regression, shadow-proxy
// layer/caster contract, parked tier constants.
// Run: node --experimental-strip-types src/world/drive86Perf.test.ts
declare const process: any;
import * as THREE from 'three';
import { buildFarProxy } from './assets.ts';
import { PARKED_PROXY_CULL_M, PARKED_FAR_CULL_M, SHADOW_PROXY_LAYER,
  VEHICLE_DETAIL_CULL_M, VEHICLE_FAR_CULL_M, PERF_D86 } from './perfCull.ts';
let pass = 0, fail = 0;
const ok = (c: boolean, m: string) => {
  c ? pass++ : fail++; if (!c) console.log('FAIL', m);
};
ok(PARKED_PROXY_CULL_M === 35 && PARKED_FAR_CULL_M === 30
  && PARKED_PROXY_CULL_M < VEHICLE_DETAIL_CULL_M
  && PARKED_FAR_CULL_M < VEHICLE_FAR_CULL_M,
  'parked tier 35/30 inside player/traffic 70/55');
ok(PERF_D86.shadowOneOfEachAfter.draws
    < PERF_D86.shadowOneOfEachBefore.draws / 2
  && PERF_D86.shadowOneOfEachAfter.tris
    < PERF_D86.shadowOneOfEachBefore.tris / 7,
  'D86 shadow one-of-each 51/152386 -> 24/21059 pinned');

// Synthetic sedan-like model: one prim float32 uv, one prim
// normalized-uint16 uv (the Digiboy/Mint mix that silently
// killed the proxy), one single-prim body case.
function box(w: number, h: number, d: number, seg: number,
    uv16: boolean, mat: THREE.Material) {
  const g = new THREE.BoxGeometry(w, h, d, seg, seg, seg);
  if (uv16) {
    const uv = g.getAttribute('uv');
    const out = new Uint16Array(uv.count * 2);
    for (let i = 0; i < uv.count; i++) {
      out[i * 2] = Math.round(uv.getX(i) * 65535);
      out[i * 2 + 1] = Math.round(uv.getY(i) * 65535);
    }
    g.setAttribute('uv', new THREE.BufferAttribute(out, 2, true));
  }
  const m = new THREE.Mesh(g, mat);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
{
  const model = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color: 0x884422 });
  const trim = new THREE.MeshStandardMaterial({ color: 0x222222 });
  model.add(box(1.8, .6, 4.4, 24, false, paint));
  model.add(box(1.7, .5, 2, 24, true, trim));
  const { proxy, core, shadowProxy } = buildFarProxy(model, [], []);
  ok(core.length === 2 && proxy.children.length >= 1,
    `uint16-uv mix still builds proxy (core ${core.length})`);
  ok(shadowProxy.children.length >= 1
    && shadowProxy.children.every(m =>
      (m as THREE.Mesh).castShadow
      && m.layers.mask === (1 << SHADOW_PROXY_LAYER)),
    'shadow proxy casters on shadow layer only');
  ok(proxy.children.every(m => !(m as THREE.Mesh).castShadow),
    'far proxy itself does not cast (shadow proxy covers it)');
  const tri = (m: THREE.Object3D) => {
    const g = (m as THREE.Mesh).geometry;
    return (g.index ? g.index.count : g.attributes.position.count) / 3;
  };
  const coreTris = core.reduce((a, m) => a + tri(m), 0);
  const shTris = shadowProxy.children.reduce((a, m) => a + tri(m), 0);
  ok(shTris < coreTris, `shadow tris ${shTris} < core ${coreTris}`);
}
{ // single-prim body (bus case): proxy must build despite core=1
  const model = new THREE.Group();
  model.add(box(2.5, 3, 10, 64, true,
    new THREE.MeshStandardMaterial({ color: 0xaa6633 })));
  const { core, shadowProxy } = buildFarProxy(model, [], []);
  ok(core.length === 1 && shadowProxy.children.length === 1,
    'single-prim body gets proxy+shadow proxy (was core<3 veto)');
}
console.log(`drive86Perf tests: ${pass} PASS / ${fail} FAIL`);
if (fail) process.exit(1);
