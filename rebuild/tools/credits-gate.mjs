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
 'auto.glb': ['Autorikshaw - Indian Tuk Tuk','bhagathartworks (https://sketchfab.com/bhagathartworks)',CCBY,'https://sketchfab.com/3d-models/autorikshaw-indian-tuk-tuk-5775d012693741008acff9dad410e92d','wheels split/repivoted, dusty weathering, texture downscaled to 512; handlebar, steering column and grips authored in-house and added (source model had no usable handlebar); Drive95 integrator bundle-fit: simplified to 6238 tris, textures 256, EXT_meshopt_compression+KHR_mesh_quantization'],
 'willys.glb': ['Willys jeep RIGGED','flossycat (https://sketchfab.com/Ahmed.Mahmoud1)',CCBY,'https://sketchfab.com/3d-models/willys-jeep-rigged-8630ce940c884057a82c9cd39998fd53','re-axed nose -Z, rescaled, decimated, wheels split/repivoted, dusty weathering, textures downscaled to 512; Drive95 integrator bundle-fit: simplified to 12555 tris, textures 256, EXT_meshopt_compression+KHR_mesh_quantization'],
 'ttruck.glb': ['2515 truck (de-badged)','danieljorge435 (https://sketchfab.com/danieljorge435)',CCBY,'https://sketchfab.com/3d-models/tata-2515-be4e08a68a0441f8a41619c3abd73a3a','de-badged/genericised, un-rotated, rescaled, decimated, wheels split/repivoted, dusty weathering, textures downscaled to 512; Drive95 integrator bundle-fit: simplified to 13723 tris, textures 256, EXT_meshopt_compression+KHR_mesh_quantization'],
 'house-a.glb': ['Rural Brick House with Barn and Chicken Coop','Vitalii.Sandula (https://sketchfab.com/Vitalii.Sandula)',CCBY,'https://sketchfab.com/3d-models/rural-brick-house-with-barn-and-chicken-coop-4708a315b2ff42d08c55c6f5d5ca7c21','tint variant A, rescaled, textures downscaled to 512/256 atlases'],
 'dakghar.glb': ['Dakghar (Sarsonpur post office)','Ram Ram, Daakiya! team','Original work, all rights reserved','in-house procedural model (Drive32 w24 build, w88 re-export, Drive34 rebase)','sign textures rendered with Noto Sans Devanagari (SIL OFL 1.1) and DejaVu Sans (permissive); generic postal signage, no third-party model or texture assets'],
 'sedan.glb': ['Calicut 3D Pack — Kerala taxi','Digiboy (https://digiboy.in)',CCBY,'https://digiboy.in','mirrored to right-hand drive, re-axed to nose -Z, static parts merged, wheels/steering/door repivoted, repainted/weathered, plate/text painted out'],
 'lorry.glb': ['Calicut 3D Pack — Kerala mini truck','Digiboy (https://digiboy.in)',CCBY,'https://digiboy.in','mirrored to right-hand drive, re-axed to nose -Z, static parts merged, wheels/steering/door repivoted, repainted/weathered, plate/text painted out'],
 'bike.glb': ['Calicut 3D Pack — Kerala motorcycle','Digiboy (https://digiboy.in)',CCBY,'https://digiboy.in','mirrored to right-hand drive, re-axed to nose -Z, static parts merged, wheels/steering/door repivoted, repainted/weathered, plate/text painted out'],
 'bus.glb': ['Indian State Transport Bus','Mint (https://mint.gg)',CC0,'https://mint.gg/free-3d-models/indian-state-transport-bus','Haryana Roadways repaint/weathering, wheels split/repivoted, rescaled to 2.5x3.1x9.11m'],
 'thar.glb': ['Off-Road 4x4 Vehicle','Mint (https://mint.gg)',CC0,'https://mint.gg/free-3d-models/off-road-4x4-vehicle','rusty repaint, wheels separated/repivoted, scaled'],
 'ptruck.glb': ['Pakistani Decorated Truck','Mint (https://mint.gg)',CC0,'https://mint.gg/free-3d-models/pakistani-decorated-truck','dust/rust patina, wheels separated/repivoted, scaled'],
 'rpickup.glb': ['Rusty Old Pickup Truck','Mint (https://mint.gg)',CC0,'https://mint.gg/free-3d-models/rusty-old-pickup-truck','rusty repaint, wheels split/repivoted, rescaled, lifted +0.35m'],
 'horse.glb': ['Animated Rigged Horse With Saddle','Ayan (https://sketchfab.com/ayanahmadbutt)',CCBY,'https://sketchfab.com/3d-models/animated-rigged-horse-with-saddle-b08743c2c4734fb98a4e0a2f5767c318','decimated 32124->11638 tris, parts merged by material (bay coat/saddle leather/dark tack), coat lightened from near-black maroon to dusty bay, rescaled x0.41 to real metres (2.29x2.07m, saddle top 1.60m), head +Z, ground Y=0; single gallop clip retimed/weight-blended for walk/trot/canter in code; Drive95 integrator bundle-fit: simplified to 6499 tris, textures 256, EXT_meshopt_compression+KHR_mesh_quantization'],
 'cow.glb': ['Cow','kenchoo (https://sketchfab.com/kenchoo), after Zainnaufal (https://skfb.ly/oOQCO, original deleted)',CCBY,'https://sketchfab.com/3d-models/cow-4fe2c9d43532498081a30f1794758954','decimated 29345->9999 tris, morph targets dropped, diffuse downscaled to 512 and dust-regraded (desat/warm/cream lift), normal/occlusion maps dropped, rescaled to 1.40m tall, head +Z, ground Y=0; source clip is idle/graze only, walk leg-swing added procedurally in code; Drive95 integrator bundle-fit: simplified to 5998 tris, textures 256, EXT_meshopt_compression+KHR_mesh_quantization'],
 'dog.glb': ['Gray Wolf (Northwestern Wolf) Rigged, Animated','Animal Animator (https://sketchfab.com/animalanimator), AnimalAnimator.com','Attribution License (credit and link AnimalAnimator.com; CC BY 4.0 not asserted, licence screenshot owed)','https://sketchfab.com/3d-models/gray-wolf-northwestern-wolf-rigged-animated-747ff8f2e4ca4a4c8df2ae315db97c7b','converted to Indian street dog: decimated 271237->26400 tris, fur shells merged, diffuse downscaled to 512 and tan dusty retexture (desat/warm), normal/roughness/occlusion maps dropped, rescaled to 0.70m tall, head +Z, ground Y=0, 6 of 10 clips kept (idle/walk/trot/gallop/sniff/sit); Drive95 integrator bundle-fit: simplified to 15506 tris, textures 256, EXT_meshopt_compression+KHR_mesh_quantization'],
 'camel.glb': ['Camel (Download the original glb)','kenchoo (https://sketchfab.com/kenchoo), after yankobe (https://skfb.ly/oOOyz, original deleted)',CCBY,'https://sketchfab.com/3d-models/camel-download-the-original-glb-05a0854fb54d4e34a100016545cc69e5','decimated 79165->11979 tris, morph targets dropped, diffuse downscaled to 512 and sandy dust-regraded, teeth/tongue/eyes merged to one dark material, rescaled to 2.17m tall, head +Z, ground Y=0; replaces Drive94 static Mint camel; Drive95 integrator bundle-fit: simplified to 6586 tris, textures 256, EXT_meshopt_compression+KHR_mesh_quantization'],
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
