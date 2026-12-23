#!/usr/bin/env node
// Drive32 w53 licence/credits bundle gate (node-native; no python3 needed).
// Closes w25 gate holes: (1) presence-only bundle check passed wrong/stale
// TASL + brand names; (2) --check ignored unknown/new GLBs; (3) footer MIT /
// false "CREDITS.md shipped" claim / CREDITS desync were ungated; (4)
// `npm run build` (vite/dist ship path) ran no credit check at all.
// Usage: node tools/credits-gate.mjs [root] [--bundle <file.html>] [--dist <dir>]
// Exit 1 listing EVERY failure. META must stay in sync with
// tools/restore-glb-credits.py (the fixer); this gate alarms on drift.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
const CCBY = 'CC-BY-4.0 (https://creativecommons.org/licenses/by/4.0/)';
const CC0 = 'CC0-1.0 (https://creativecommons.org/publicdomain/zero/1.0/)';
const META = {
 'hero.glb': ['baloch men with turban realistic model','ALVID GD (https://sketchfab.com/ALVIDGD)',CCBY,'https://sketchfab.com/ALVIDGD','rigged (incl. cloth bones), rescaled, textures downscaled, pagdi recoloured, original satchel/letters added, idle/walk/run clips baked'],
 'pickup.glb': ['Toyota Tacoma TRD','LagzDesign (https://sketchfab.com/LagzDesign)',CCBY,'https://sketchfab.com/3d-models/toyota-tacoma-trd-f13b2c73a13147a69a6d2a83f72b2505','repainted/weathered maroon-rust, rescaled, driver door split on hinge, tyre texture downscaled; no brand badges on shipped model'],
 'truck.glb': ['RUSTY TRUCK','randombug (https://sketchfab.com/randombug)',CCBY,'https://sketchfab.com/3d-models/rusty-truck-0e44906698d74142a58cd90addbba927','body merged, wheels split/repivoted, driver door cut/split on hinge, rescaled, lettering bands + plate painted over, texture downscaled'],
 'tractor.glb': ['Tractor','le0tard (https://sketchfab.com/le0tard)',CCBY,'https://sketchfab.com/3d-models/tractor-278fc1e0516c401eba358d3aa2e55635','wheels split/repivoted, steering rim split, decimated 24759->16638 tris, colour grade, textures downscaled to 256/128'],
 'scooter.glb': ['Old Scooter','Nadia Ribitis (https://sketchfab.com/ribitis)',CCBY,'https://sketchfab.com/3d-models/old-scooter-5e9b5072b2224ba982366490ad5f31d9','plinth dropped, wheels/steer split, steering straightened, rescaled, plate/badge/sticker marks painted out, texture downscaled to 384'],
 'auto.glb': ['Low Poly Autorickshaw aka TukTuk','Nirmal.Justin (https://sketchfab.com/Nirmal.Justin)',CCBY,'https://sketchfab.com/3d-models/low-poly-autorickshaw-aka-tuktuk-c7c87455ad014b3f9fc8c9fb2d164a61','rescaled, wheels/steering split, texture downscaled to 384'],
 'house-a.glb': ['Rural Brick House with Barn and Chicken Coop','Vitalii.Sandula (https://sketchfab.com/Vitalii.Sandula)',CCBY,'https://sketchfab.com/3d-models/rural-brick-house-with-barn-and-chicken-coop-4708a315b2ff42d08c55c6f5d5ca7c21','tint variant A, rescaled, textures downscaled to 512/256 atlases'],
 'dakghar.glb': ['Dakghar (Sarsonpur post office)','Ram Ram, Daakiya! team','Original work, all rights reserved','in-house procedural model (Drive32 w24 build, w88 re-export, Drive34 rebase)','sign textures rendered with Noto Sans Devanagari (SIL OFL 1.1) and DejaVu Sans (permissive); generic postal signage, no third-party model or texture assets'],
 'sedan.glb': ['Calicut 3D Pack — Kerala taxi','Digiboy (https://digiboy.in)',CCBY,'https://digiboy.in','mirrored to right-hand drive, re-axed to nose -Z, static parts merged, wheels/steering/door repivoted, repainted/weathered, plate/text painted out'],
 'lorry.glb': ['Calicut 3D Pack — Kerala mini truck','Digiboy (https://digiboy.in)',CCBY,'https://digiboy.in','mirrored to right-hand drive, re-axed to nose -Z, static parts merged, wheels/steering/door repivoted, repainted/weathered, plate/text painted out'],
 'bike.glb': ['Calicut 3D Pack — Kerala motorcycle','Digiboy (https://digiboy.in)',CCBY,'https://digiboy.in','mirrored to right-hand drive, re-axed to nose -Z, static parts merged, wheels/steering/door repivoted, repainted/weathered, plate/text painted out'],
 'cycle.glb': ['Delivery Bicycle (Canal Town and Windmill)','3DAssets.dev',CC0,'https://3dassets.dev/assets/canal-town-and-windmill-delivery-bicycle-13493bc2','repainted, fork/bar split to steer, crate/sack resized, rescaled, textures downscaled'],
};
for (const n of ['npc-dadi.glb','npc-farmer.glb','npc-postman.glb','npc-shopkeeper.glb','npc-woman.glb'])
  META[n] = ['Universal Base Characters + Universal Animation Library (derivative)','Quaternius (https://quaternius.itch.io/universal-base-characters)',CC0,'https://quaternius.itch.io/universal-base-characters','clothing/hair/colours/proportions built in-house, clips retargeted/transplanted'];
// Drive34: dakghar.glb is the deliberate own-work entry (original
// procedural model; licence has no URL — CREDITS check below treats
// the parenthetical licence URL as optional for own work). Unknown
// GLBs still fail.

const args = process.argv.slice(2);
const root = args.find(a => !a.startsWith('--')) ?? '.';
const opt = k => { const i = args.indexOf(k); return i >= 0 ? args[i+1] : null; };
const fails = []; const fail = m => fails.push(m);
const read = p => existsSync(p) ? readFileSync(p, 'utf8') : (fail(`missing ${p}`), '');

// 1. GLB census: exact set, exact TASL, no internal brand names.
const assetsDir = join(root, 'public/assets');
const present = existsSync(assetsDir) ? readdirSync(assetsDir).filter(f => f.endsWith('.glb')).sort() : [];
for (const f of present) if (!META[f]) fail(`${f}: UNKNOWN GLB not in credits META — add TASL (or own-work entry) + CREDITS/footer before shipping`);
for (const f of Object.keys(META)) if (!present.includes(f)) fail(`${f}: in META but missing from public/assets`);
for (const [f, [title, author, lic, source, mods]] of Object.entries(META)) {
  const p = join(assetsDir, f); if (!existsSync(p)) continue;
  const buf = readFileSync(p);
  if (buf.toString('ascii',0,4) !== 'glTF') { fail(`${f}: not a GLB`); continue; }
  let j; try { j = JSON.parse(buf.toString('utf8', 20, 20 + buf.readUInt32LE(12))); }
  catch (e) { fail(`${f}: JSON chunk unparseable: ${e.message}`); continue; }
  const a = j.asset ?? {}, ex = a.extras ?? {};
  const wantCopy = `"${title}" by ${author}, ${lic}`;
  if (a.copyright !== wantCopy) fail(`${f}: asset.copyright ${a.copyright ? 'wrong/stale' : 'MISSING (stripped?)'} — want ${wantCopy}`);
  const wantEx = { title, author, license: lic, source, modifications: mods };
  for (const k of Object.keys(wantEx)) if (ex[k] !== wantEx[k]) fail(`${f}: extras.${k} ${ex[k] ? 'wrong/stale' : 'MISSING'} — want ${wantEx[k]}`);
  const brands = [];
  (function walk(o){ if (Array.isArray(o)) o.forEach(walk);
    else if (o && typeof o === 'object') for (const [k,v] of Object.entries(o)) {
      if (k === 'name' && typeof v === 'string' && /tacoma|vespa|nadia/i.test(v)) brands.push(v); walk(v); } })
    (Object.fromEntries(Object.entries(j).filter(([k]) => k !== 'asset')));
  if (brands.length) fail(`${f}: internal brand names remain: ${[...new Set(brands)].join(', ')}`);
}
// 2. CREDITS copies in sync + complete (title/author/source/MIT per work).
const norm = s => s.replace(/\s+/g,' ');
const creditsRaw = read(join(root, 'CREDITS.md')); const credits = norm(creditsRaw);
const pubCredits = read(join(root, 'public/CREDITS.md'));
if (creditsRaw && pubCredits && creditsRaw !== pubCredits) fail('CREDITS.md != public/CREDITS.md (desync)');
const works = [...new Map(Object.values(META).map(v => [v[0]+v[1], v])).values()];
for (const [title, author, lic, source] of works) {
  const licUrl = lic.match(/\((https:[^)]+)\)/)?.[1]; // own work: no licence URL
  for (const s of [...title.replace(' (derivative)','').split(' + '), author.split(' (')[0], source, ...(licUrl ? [licUrl] : [])])
    if (!credits.includes(s)) fail(`CREDITS.md missing: ${s}`);
}
for (const s of ['Permission is hereby granted','THE SOFTWARE IS PROVIDED','Copyright © 2010-2024 three.js authors'])
  if (!credits.includes(s)) fail(`CREDITS.md missing three.js MIT text: ${s}`);
// 3. Footer (the only credits a single-file bundle carries): MIT + TASL, no lie.
function checkShell(html0, where) {
  if (!html0) return; const html = norm(html0);
  if (/CREDITS\.md shipped with the game/.test(html)) fail(`${where}: FALSE claim "CREDITS.md shipped with the game" (single-file bundle does not carry it)`);
  for (const s of ['Permission is hereby granted','THE SOFTWARE IS PROVIDED','three.js authors'])
    if (!html.includes(s)) fail(`${where}: missing three.js MIT notice: ${s} (MIT requires copyright+permission in all copies)`);
  for (const [title, author, , source] of works) {
    if (!html.includes(title.replace(' + Universal Animation Library (derivative)',''))) fail(`${where}: footer missing title ${title}`);
    if (!html.includes(author.split(' (')[0].split(' (author')[0])) fail(`${where}: footer missing author ${author}`);
    if (!html.includes(source.replace('https://',''))) fail(`${where}: footer missing source ${source}`);
  }
  const block = html.match(/<details id="credits">[\s\S]*?<\/details>/)?.[0] ?? '';
  if (/href=/.test(block)) fail(`${where}: credits footer has href= (breaks bundle zero-fetch shell assertion)`);
}
checkShell(read(join(root, 'index.html')), 'index.html');
// 4. Optional shipped artifacts.
const bundle = opt('--bundle'); if (bundle) checkShell(read(bundle), bundle);
const dist = opt('--dist');
if (dist) {
  if (read(join(dist,'CREDITS.md')) !== pubCredits) fail('dist/CREDITS.md != public/CREDITS.md');
  checkShell(read(join(dist,'index.html')), 'dist/index.html');
  const dglbs = existsSync(join(dist,'assets')) ? readdirSync(join(dist,'assets')).filter(f=>f.endsWith('.glb')).sort() : [];
  if (JSON.stringify(dglbs) !== JSON.stringify(present)) fail(`dist GLB set ${dglbs} != public set ${present}`);
}
// 5. META drift vs the python fixer (if present).
const fixer = join(root, 'tools/restore-glb-credits.py');
if (existsSync(fixer)) { const t = readFileSync(fixer,'utf8');
  for (const [title,,,source] of works) if (!t.includes(title) || !t.includes(source))
    fail(`META drift: restore-glb-credits.py lacks ${title} / ${source}`); }

if (fails.length) { console.error(`CREDITS GATE FAIL (${fails.length}):\n- ` + fails.join('\n- ')); process.exit(1); }
console.log(`CREDITS GATE PASS: ${present.length}/${Object.keys(META).length} GLBs exact TASL, CREDITS in sync, footer MIT+TASL, no false claim`);
