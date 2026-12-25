#!/usr/bin/env node
// Drive32 w53 licence/credits bundle gate (node-native; no python3 needed).
// Closes w25 gate holes: (1) presence-only bundle check passed wrong/stale
// TASL + brand names; (2) --check ignored unknown/new GLBs; (3) footer MIT /
// false "CREDITS.md shipped" claim / CREDITS desync were ungated; (4)
// `npm run build` (vite/dist ship path) ran no credit check at all.
// Usage: node tools/credits-gate.mjs [root] [--bundle <file.html>] [--dist <dir>]
// Exit 1 listing EVERY failure. META is tools/provenance.json (also loaded
// by tools/restore-glb-credits.py). Numeric tris / image-size / posed-bbox
// claims in each modification note are measured from the GLB; a stale
// number fails the build. Brand scan covers node, material, and image
// names, plus VEHICLE_LABEL values.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { loadProvenance, metaMap, measureGlb, claimMismatches, BRAND_RE } from './provenance.mjs';

const args = process.argv.slice(2);
const flags = new Set(['--bundle', '--dist']);
let root = '.';
for (let i = 0; i < args.length; i++) {
  if (flags.has(args[i])) { i++; continue; }
  if (!args[i].startsWith('--')) root = args[i];
}
const opt = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const fails = []; const fail = m => fails.push(m);
const read = p => existsSync(p) ? readFileSync(p, 'utf8') : (fail(`missing ${p}`), '');

let doc;
try { doc = loadProvenance(root); }
catch (e) { fail(`provenance table unreadable: ${e.message}`); }
const META = doc ? metaMap(doc) : {};

// 1. GLB census: exact set, exact TASL, no internal brand names,
//    measured tris / image sizes / posed bbox match modification claims.
const assetsDir = join(root, 'public/assets');
const present = existsSync(assetsDir) ? readdirSync(assetsDir).filter(f => f.endsWith('.glb')).sort() : [];
for (const f of present) if (!META[f]) fail(`${f}: UNKNOWN GLB not in credits META — add TASL (or own-work entry) + CREDITS/footer before shipping`);
for (const f of Object.keys(META)) if (!present.includes(f)) fail(`${f}: in META but missing from public/assets`);
for (const [f, [title, author, lic, source, mods]] of Object.entries(META)) {
  const p = join(assetsDir, f); if (!existsSync(p)) continue;
  const buf = readFileSync(p);
  if (buf.toString('ascii', 0, 4) !== 'glTF') { fail(`${f}: not a GLB`); continue; }
  let measured;
  try { measured = measureGlb(buf); }
  catch (e) { fail(`${f}: JSON chunk unparseable: ${e.message}`); continue; }
  const j = measured.json;
  const a = j.asset ?? {}, ex = a.extras ?? {};
  const wantCopy = `"${title}" by ${author}, ${lic}`;
  if (a.copyright !== wantCopy) fail(`${f}: asset.copyright ${a.copyright ? 'wrong/stale' : 'MISSING (stripped?)'} — want ${wantCopy}`);
  const wantEx = { title, author, license: lic, source, modifications: mods };
  for (const k of Object.keys(wantEx)) if (ex[k] !== wantEx[k]) fail(`${f}: extras.${k} ${ex[k] ? 'wrong/stale' : 'MISSING'} — want ${wantEx[k]}`);
  for (const msg of claimMismatches(f, mods, measured)) fail(msg);
  const brands = [];
  for (const [kind, list] of Object.entries(measured.names)) {
    for (const name of list) if (BRAND_RE.test(name)) brands.push(`${kind}:${name}`);
  }
  if (brands.length) fail(`${f}: internal brand names remain: ${[...new Set(brands)].join(', ')}`);
}
// Player-facing labels. Keys (thar, bus) are internal ids; values are the HUD.
const fleet = read(join(root, 'src/world/fleet.ts'));
const labelBlock = fleet.match(/export const VEHICLE_LABEL[\s\S]*?};/)?.[0] ?? '';
if (!labelBlock) fail('VEHICLE_LABEL missing from src/world/fleet.ts');
else for (const m of labelBlock.matchAll(/:\s*'([^']*)'/g)) {
  if (BRAND_RE.test(m[1])) fail(`VEHICLE_LABEL brand name: ${m[1]}`);
}

// 2. CREDITS copies in sync + complete (title/author/source/MIT per work).
const norm = s => s.replace(/\s+/g, ' ');
const creditsRaw = read(join(root, 'CREDITS.md')); const credits = norm(creditsRaw);
const pubCredits = read(join(root, 'public/CREDITS.md'));
if (creditsRaw && pubCredits && creditsRaw !== pubCredits) fail('CREDITS.md != public/CREDITS.md (desync)');
if (/w11 REPORT\.md/.test(creditsRaw)) fail('CREDITS.md still links missing w11 REPORT.md');
const works = [...new Map(Object.values(META).map(v => [v[0] + v[1] + v[3], v])).values()];
for (const [title, author, lic, source, mods] of works) {
  const licUrl = lic.match(/\((https:[^)]+)\)/)?.[1]; // own work: no licence URL
  for (const s of [...title.replace(' (derivative)', '').split(' + '), author.split(' (')[0], source, ...(licUrl ? [licUrl] : [])])
    if (!credits.includes(s)) fail(`CREDITS.md missing: ${s}`);
  if (mods && !credits.includes(norm(mods))) fail(`CREDITS.md missing modification claim: ${mods.slice(0, 80)}`);
}
for (const s of ['Permission is hereby granted', 'THE SOFTWARE IS PROVIDED', 'Copyright © 2010-2024 three.js authors'])
  if (!credits.includes(s)) fail(`CREDITS.md missing three.js MIT text: ${s}`);
// 3. Footer (the only credits a single-file bundle carries): MIT + TASL, no lie.
function checkShell(html0, where) {
  if (!html0) return; const html = norm(html0);
  if (/CREDITS\.md shipped with the game/.test(html)) fail(`${where}: FALSE claim "CREDITS.md shipped with the game" (single-file bundle does not carry it)`);
  for (const s of ['Permission is hereby granted', 'THE SOFTWARE IS PROVIDED', 'three.js authors'])
    if (!html.includes(s)) fail(`${where}: missing three.js MIT notice: ${s} (MIT requires copyright+permission in all copies)`);
  for (const [title, author, , source] of works) {
    if (!html.includes(title.replace(' + Universal Animation Library (derivative)', ''))) fail(`${where}: footer missing title ${title}`);
    if (!html.includes(author.split(' (')[0].split(' (author')[0])) fail(`${where}: footer missing author ${author}`);
    if (!html.includes(source.replace('https://', ''))) fail(`${where}: footer missing source ${source}`);
  }
  const block = html.match(/<details id="credits">[\s\S]*?<\/details>/)?.[0] ?? '';
  if (/href=/.test(block)) fail(`${where}: credits footer has href= (breaks bundle zero-fetch shell assertion)`);
}
checkShell(read(join(root, 'index.html')), 'index.html');
// 4. Optional shipped artifacts.
const bundle = opt('--bundle'); if (bundle) checkShell(read(bundle), bundle);
const dist = opt('--dist');
if (dist) {
  if (read(join(dist, 'CREDITS.md')) !== pubCredits) fail('dist/CREDITS.md != public/CREDITS.md');
  checkShell(read(join(dist, 'index.html')), 'dist/index.html');
  const dglbs = existsSync(join(dist, 'assets')) ? readdirSync(join(dist, 'assets')).filter(f => f.endsWith('.glb')).sort() : [];
  if (JSON.stringify(dglbs) !== JSON.stringify(present)) fail(`dist GLB set ${dglbs} != public set ${present}`);
}
// 5. META drift vs the python fixer (must load the same table, not a fork).
const fixer = join(root, 'tools/restore-glb-credits.py');
if (existsSync(fixer)) {
  const t = readFileSync(fixer, 'utf8');
  if (!t.includes('provenance.json')) fail('META drift: restore-glb-credits.py does not load tools/provenance.json');
  if (/6238|16638|2\.5x3\.1x9\.11/.test(t)) fail('META drift: restore-glb-credits.py still hardcodes a stale measured claim');
}

if (fails.length) { console.error(`CREDITS GATE FAIL (${fails.length}):\n- ` + fails.join('\n- ')); process.exit(1); }
console.log(`CREDITS GATE PASS: ${present.length}/${Object.keys(META).length} GLBs exact TASL, CREDITS in sync, footer MIT+TASL, no false claim`);
