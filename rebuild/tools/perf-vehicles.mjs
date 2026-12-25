// Lane-perf vehicle census: real GLBs through treatVehicle +
// mergeSameMaterial + buildFarProxy (same order as vehicleMesh).
// Usage (cwd=rebuild): node tools/perf-vehicles.mjs [out.json]
import { build } from 'esbuild';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const entry = `
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { readFileSync } from 'node:fs';
import { treatVehicle, mergeSameMaterial, buildFarProxy } from './src/world/assets.ts';
import { attachTruckPaint } from './src/world/truckPaint.ts';
const IDS = ['cycle','scooter','auto','tractor','pickup','truck','sedan','lorry','bike','bus','ptruck','thar','rpickup','willys','ttruck']; // Drive95 +willys/ttruck
const tris = m => (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count)/3;
const rows = [];
for (const id of IDS) {
  const buf = readFileSync('public/assets/'+id+'.glb');
  const _l = new GLTFLoader(); _l.setMeshoptDecoder(MeshoptDecoder);
  const gltf = await _l.parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset+buf.byteLength), '');
  const model = gltf.scene;
  // Node cannot decode embedded textures (map=null), which would
  // let mergeSameMaterial merge mapped prims the browser keeps
  // separate. Restore map presence from the GLB material table
  // with dummy textures so merge eligibility matches the browser.
  const clen = buf.readUInt32LE(12);
  const gj = JSON.parse(buf.subarray(20, 20+clen).toString('utf8'));
  const dummy = new THREE.Texture({ width: 2, height: 2 }); // decoded
  const byName = new Map((gj.materials??[]).map(m=>[m.name,m]));
  model.traverse(o=>{ if(!o.isMesh) return;
    for (const mat of (Array.isArray(o.material)?o.material:[o.material])) {
      const src = byName.get(mat?.name); if (!src || !mat) continue;
      if (src.pbrMetallicRoughness?.baseColorTexture && !mat.map) mat.map = dummy;
      if (src.normalTexture && !mat.normalMap) mat.normalMap = dummy;
      if (src.pbrMetallicRoughness?.metallicRoughnessTexture) {
        if (!mat.roughnessMap) mat.roughnessMap = dummy;
        if (!mat.metalnessMap) mat.metalnessMap = dummy; }
      if (src.emissiveTexture && !mat.emissiveMap) mat.emissiveMap = dummy;
    } });
  model.traverse(o=>{ if(o.isMesh){o.castShadow=true;o.receiveShadow=true;} });
  const raw = []; model.traverse(o=>{ if(o.isMesh) raw.push(o); });
  const lampsRec = treatVehicle(model, id, 0);
  attachTruckPaint(model, id); // vehicleMesh order (Drive80)
  mergeSameMaterial(model);
  const detail = model.userData.detailMeshes ?? [];
  const farDetail = model.userData.farDetailMeshes ?? [];
  model.traverse(o=>{ if(!o.isMesh) return;
    if(/lamp.*-merged$/i.test(o.name) && !detail.includes(o)){o.castShadow=false;detail.push(o);}
    else if(/rim.*-merged$/i.test(o.name) && !farDetail.includes(o)){o.castShadow=false;farDetail.push(o);} });
  const { proxy, core, shadowProxy } = buildFarProxy(model, detail, farDetail);
  const near=[], det=[], far=[];
  model.traverse(o=>{ if(!o.isMesh) return;
    if(o.parent===proxy||o.parent===shadowProxy) return;
    const mat=o.material;
    const rec={name:o.name,parent:o.parent?.name||o.parent?.type,mat:Array.isArray(mat)?'array':(mat?.name||mat?.type),mapped:!!(mat&&!Array.isArray(mat)&&(mat.map||mat.normalMap||mat.roughnessMap||mat.metalnessMap)),tris:Math.round(tris(o)),cast:!!o.castShadow,detail:detail.includes(o),farDetail:farDetail.includes(o)};
    near.push(rec); });
  rows.push({id, rawDraws:raw.length, nearDraws:near.length,
    nearTris:near.reduce((a,r)=>a+r.tris,0),
    detailDraws:near.filter(r=>r.detail).length,
    farDetailDraws:near.filter(r=>r.farDetail).length,
    coreDraws:core.length, proxyDraws:proxy.children.length,
    proxyTris:proxy.children.reduce((a,m)=>a+Math.round(tris(m)),0),
    shadowDraws:shadowProxy.children.length,
    shadowTris:shadowProxy.children.reduce((a,m)=>a+Math.round(tris(m)),0),
    shadowBytes:shadowProxy.children.reduce((a,m)=>a+Object.values(m.geometry.attributes).reduce((x,at)=>x+at.array.byteLength,0)+(m.geometry.index?.array.byteLength??0),0),
    proxyBytes:proxy.children.reduce((a,m)=>a+Object.values(m.geometry.attributes).reduce((x,at)=>x+at.array.byteLength,0)+(m.geometry.index?.array.byteLength??0),0),
    lampChannels:Object.keys(lampsRec), meshes:near});
}
console.log(JSON.stringify(rows));
`;
const outfile = join(mkdtempSync(join(tmpdir(), 'veh-')), 'bundle.mjs');
await build({ stdin: { contents: entry, resolveDir: process.cwd(), loader: 'ts' },
  bundle: true, platform: 'node', format: 'esm', outfile, logLevel: 'warning' });
const grad = { addColorStop() {} };
const ctx2d = new Proxy({}, { get: (t, k) => {
  if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => grad;
  if (k === 'measureText') return () => ({ width: 10 });
  if (k === 'getImageData' || k === 'createImageData') return (x,y,w,h)=>({data:new Uint8ClampedArray(w*h*4),width:w,height:h});
  return typeof k === 'string' ? () => {} : undefined;
}, set: () => true });
globalThis.document = { createElement: () => ({ width:0,height:0,style:{},getContext:()=>ctx2d,addEventListener(){} }), body:{append(){}} };
globalThis.window = globalThis; globalThis.self = globalThis;
globalThis.location = { search:'' };
// Image stub: texture decode is irrelevant to draw census; the
// map object must exist so mapped-material merge rules bite.
globalThis.Image = class { set src(v) { this._src = v;
  queueMicrotask(() => this.onload && this.onload()); } get src() { return this._src; } };
let captured=''; const orig=console.log;
console.log=(...a)=>{captured+=a.join(' ')+'\n';};
try { await import(pathToFileURL(outfile).href); } finally { console.log=orig; }
const rows = JSON.parse(captured.trim().split('\n').at(-1));
let T={raw:0,near:0,nearTris:0,proxy:0,proxyTris:0,shadow:0,shadowTris:0};
for (const r of rows) {
  console.log(r.id.padEnd(9),'raw',r.rawDraws,'near',r.nearDraws,r.nearTris,'tris detail',r.detailDraws,'farDetail',r.farDetailDraws,'core',r.coreDraws,'proxy',r.proxyDraws,r.proxyTris,'shadow',r.shadowDraws,r.shadowTris);
  T.raw+=r.rawDraws;T.near+=r.nearDraws;T.nearTris+=r.nearTris;T.proxy+=r.proxyDraws;T.proxyTris+=r.proxyTris;T.shadow+=r.shadowDraws;T.shadowTris+=r.shadowTris;
}
console.log('TOTAL one-of-each', JSON.stringify(T));
if (process.argv[2]) { const {writeFileSync}=await import('node:fs'); writeFileSync(process.argv[2], JSON.stringify(rows,null,1)); }
process.exit(0);
