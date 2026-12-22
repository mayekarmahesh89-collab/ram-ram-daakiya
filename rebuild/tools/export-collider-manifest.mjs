#!/usr/bin/env node
// Drive29 w06: export the SHIPPED collider registry as a penetration-
// probe manifest by actually running buildWorld() headlessly (canvas/
// window stubs; GLB loads fail async after export, so the manifest is
// the t=0 registry: measured registry extents + placeholder visuals,
// exactly what a player collides with before GLBs arrive).
// Usage: node tools/export-collider-manifest.mjs [out.json]
// Then:  node tools/penetration-probe.mjs --manifest out.json --seed 29
import { build } from 'esbuild';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const entry = `
  import * as THREE from 'three';
  import { buildWorld } from './src/world/testLoop.ts';
  import { registry, exportManifest } from './src/world/colliders.ts';
  const scene = new THREE.Scene();
  buildWorld(scene);
  const manifest = exportManifest({
    name: 'shipped registry (buildWorld headless, t=0 placeholder state)',
    bounds: { minX: -170, maxX: 170, minZ: -140, maxZ: 140 },
    triangle: [[-18, 50], [-2, 44.7], [-40, 2]],
  });
  console.log(JSON.stringify({ census: registry.census(), manifest }));
`;
const dir = mkdtempSync(join(tmpdir(), 'collider-manifest-'));
const outfile = join(dir, 'bundle.mjs');
await build({
  stdin: { contents: entry, resolveDir: process.cwd(), loader: 'ts' },
  bundle: true, platform: 'node', format: 'esm', outfile,
  logLevel: 'warning',
});
// Canvas/window stubs must exist before the bundle evaluates.
const grad = { addColorStop() {} };
const ctx2d = new Proxy({}, { get: (t, k) => {
  if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => grad;
  if (k === 'measureText') return () => ({ width: 10 });
  if (k === 'getImageData') return (x, y, w, h) =>
    ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h });
  if (k === 'createImageData') return (w, h) =>
    ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h });
  return typeof k === 'string' ? () => {} : undefined;
}, set: () => true });
globalThis.document = {
  createElement: () => ({ width: 0, height: 0, style: {},
    getContext: () => ctx2d, addEventListener() {} }),
  body: { append() {} },
};
globalThis.window = globalThis;
globalThis.location = { search: '' };
globalThis.performance = globalThis.performance || { now: () => Date.now() };

let captured = '';
const origLog = console.log;
console.log = (...a) => { captured += a.join(' ') + '\n'; };
try { await import(pathToFileURL(outfile).href); }
finally { console.log = origLog; }
const { census, manifest } = JSON.parse(captured.trim().split('\n').at(-1));
const out = process.argv[2] || 'collider-manifest.json';
writeFileSync(out, JSON.stringify(manifest, null, 1));
console.log(`registry census: ${JSON.stringify(census)}`);
console.log(`manifest: ${manifest.entries.length} entries, ` +
  `${manifest.doors.length} doors, ` +
  `${manifest.overlapWhitelist.length} whitelisted overlaps -> ${out}`);
process.exit(0); // pending GLB load promises must not hold the export
