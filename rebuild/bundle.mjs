// Single-file zero-fetch bundle: inline the built JS and every GLB as
// base64 on window.__GLB_B64 (assets.ts parses in memory). The Muse web
// panel CSP blocks data:/blob: fetches, so the bundle must need ZERO
// network. Usage: node bundle.mjs <out.html>   (run npm run build first)
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const out = process.argv[2];
if (!out) { console.error('usage: node bundle.mjs <out.html>'); process.exit(1); }
let html = readFileSync(join(root, 'dist/index.html'), 'utf8');
const jsName = readdirSync(join(root, 'dist/assets')).find(f => f.endsWith('.js'));
const js = readFileSync(join(root, 'dist/assets', jsName), 'utf8');
const glbs = {};
for (const f of readdirSync(join(root, 'public/assets')).filter(f => f.endsWith('.glb')))
  glbs[f] = readFileSync(join(root, 'public/assets', f)).toString('base64');
const inject = `<script>window.__GLB_B64=${JSON.stringify(glbs)};</script>`;
html = html.replace(/<script type="module"[^>]*src="[^"]*"><\/script>/,
  () => inject + `<script type="module">${js.replace(/<\/script>/g, '<\\/script>')}</script>`);
if (!html.includes('__GLB_B64') || html.includes('src="./assets/'))
  throw new Error('bundle failed: external asset reference remains');
writeFileSync(out, html);
console.log(`bundled ${out} ${(html.length / 1048576).toFixed(1)}MB, ${Object.keys(glbs).length} GLBs inlined`);
