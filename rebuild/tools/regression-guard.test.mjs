#!/usr/bin/env node
// Drive35 regression guard: walkfix + Drive20 minute-detail fixes must
// never silently drop (Ratin standing rule, 2026-12-20). Text/asset
// assertions only — feel still needs Ratin's Chrome (Gate0 unpassed).
// Bump EXPECTED_LABEL every drive, together with src/main.ts buildLabel
// and src/ui/hud.test.ts fixture. Invariants only: values other Drive35
// patches may legitimately move (animal sizes, vehicle tuning, VRAM
// base, bundle bytes) are NOT pinned here — their own suites own them.
// Pins an integrator must re-check after merges are listed in the
// drive35/regression REPORT.md. Usage: node tools/regression-guard.test.mjs [rebuildRoot]
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const EXPECTED_LABEL = 'Drive127+walkfix'; // Drive43
// Previous drive's label, derived so this file never carries the stale
// literal (bundle grep for it must stay x0; see label checks below).
const PREV_LABEL = `Drive${Number(EXPECTED_LABEL.match(/\d+/)[0]) - 1}+walkfix`;
// Walkfix hero identity: any byte change must be deliberate + paired
// with a gait sole-velocity re-measure (see gait check), never silent.
const EXPECTED_HERO_SHA256 = '0082c4c6ca8c309a9d8ded537fe185769da7bc545e3685dc643432574fba209f'; // packing-only re-pack: BIN sha256 identical to e08184e4 (geometry unchanged, gait pins still valid)
const EXPECTED_GLB_COUNT = 27; // credits 27/27 exact (Drive95 +horse/cow/dog/camel/willys/ttruck; camel now referenced)
const root = process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), '..');
const fails = [];
const ok = (cond, msg) => { if (!cond) fails.push(msg); };
const read = p => readFileSync(join(root, p), 'utf8');
const main = read('src/main.ts'), assets = read('src/world/assets.ts');
const gait = read('src/world/heroGait.ts'), audio = read('src/ui/audio.ts');
const testLoop = read('src/world/testLoop.ts'), bundle = read('bundle.mjs');

// Label: exactly one caller-owned buildLabel, matching hud fixture.
// Source preconditions for the bundle markers: main.ts is the only
// bundled label source (hud.test.ts/guard are not bundled, comments
// are stripped), so EXPECTED_LABEL x1 + PREV_LABEL x0 in main.ts
// implies bundle EXPECTED_LABEL x1 / PREV_LABEL x0. Bare 'Drive34'
// is NOT x0 in the bundle and must not be grepped as the marker:
// legitimate provenance strings remain (dakghar tread/postbox labels,
// animal shader comment, credits footer 'Drive34 rebase').
const count = (s, sub) => s.split(sub).length - 1;
const hudTest = read('src/ui/hud.test.ts');
const hudSrc = read('src/ui/hud.ts'); // Drive70 lane16: BUILD_LABEL single source
ok(main.includes('buildLabel: BUILD_LABEL'), 'main.ts must pass BUILD_LABEL (Drive70 single source)');
ok(count(hudSrc, EXPECTED_LABEL) === 1, `hud.ts ${EXPECTED_LABEL} count ${count(hudSrc, EXPECTED_LABEL)} != 1 (bundle marker x1)`);
ok(count(main, EXPECTED_LABEL) === 0 && count(main, PREV_LABEL) === 0, 'main.ts stale label literal present');
ok(count(hudSrc, PREV_LABEL) === 0, `hud.ts stale ${PREV_LABEL} present (bundle marker must be x0)`);
ok(hudTest.includes('BUILD_LABEL'), 'hud.test.ts fixture must use BUILD_LABEL');
ok(count(hudTest, PREV_LABEL) === 0, `hud.test.ts stale ${PREV_LABEL} present`);
ok(!/buildLabel: 'Drive\d+\+walkfix'/.test(main), 'literal buildLabel in main.ts (use BUILD_LABEL)');

// Drive20 minute-detail markers (file/line evidence in regression REPORT).
ok(/SKID_MAX = 6000/.test(main), 'SKID_MAX != 6000 (Million W04)');
ok(main.includes('Million W10: capture BEFORE zeroing'), 'hijack momentum marker gone (W10)');
ok(main.includes('lastSteerKey') && read('src/ui/gtaControls.ts').includes("lastSteerKey === 'KeyA' || lastSteerKey === 'ArrowLeft'"), 'last-key-wins steering gone'); // Drive79 laneO moved law to gtaControls.ts
ok(main.includes("addEventListener('pagehide', () => saveNow())"), 'pagehide save gone (W31)');
ok(audio.includes('Million W33') && audio.includes('Million W17'), 'audio W33/W17 fixes gone');
ok(testLoop.includes('Million W18 dome follows camera'), 'sky dome seam fix gone (W18)');
ok(main.includes("'HORN OK PLEASE'"), 'tailgate lettering gone');
ok(/dragYaw/.test(read('src/camera/chase.ts')), 'camera drag orbit gone');
ok(/BalochHero:\s+\{ mr: \[0,/.test(assets), 'hero cloth metalness != 0 (de-metal)');
ok(assets.includes('attachClothShader') && assets.includes('aCloth'), 'w56 cloth shader gone');

// Walkfix gait law constants are paired with the w30b hero.glb.
ok(gait.includes('WALK_AUTHORED = 1.43') && gait.includes('RUN_AUTHORED = 5.55'), 'gait authored speeds changed — re-measure hero.glb sole velocity');

// Hero asset: Drive20 corruption class (JOINTS_0 type vs stride), clips, identity.
const hero = readFileSync(join(root, 'public/assets/hero.glb'));
const sha = createHash('sha256').update(hero).digest('hex');
console.log(`hero.glb sha256 ${sha} (${hero.length} B)`);
ok(sha === EXPECTED_HERO_SHA256,
  `hero.glb sha256 ${sha} != pinned walkfix ${EXPECTED_HERO_SHA256} — hero bytes changed: re-measure gait sole velocity and update pin + WALK/RUN_AUTHORED deliberately, never silently`);
const j = JSON.parse(hero.toString('utf8', 20, 20 + hero.readUInt32LE(12)));
ok(hero.toString('ascii', 0, 4) === 'glTF' && hero.readUInt32LE(8) === hero.length, 'hero.glb header/length bad');
const anims = (j.animations ?? []).map(a => a.name).sort();
ok(JSON.stringify(anims) === JSON.stringify(['Idle_Loop', 'Run_Loop', 'Walk_Loop']), `hero clips ${anims} != Idle/Walk/Run`);
const joints = j.skins?.[0]?.joints?.length ?? 0;
ok(joints === 22, `hero joints ${joints} != 22`);
for (const mesh of j.meshes ?? []) for (const prim of mesh.primitives) {
  for (const attr of ['JOINTS_0', 'WEIGHTS_0']) {
    if (!(attr in prim.attributes)) continue;
    const acc = j.accessors[prim.attributes[attr]], bv = j.bufferViews[acc.bufferView];
    const compBytes = { 5121: 1, 5123: 2, 5126: 4 }[acc.componentType];
    ok(compBytes !== undefined, `${attr} componentType ${acc.componentType} unexpected`);
    ok(bv.byteLength >= acc.count * 4 * compBytes, `${attr} buffer too small for declared type (Drive20 uint16-into-uint8 class)`);
  }
}

// Zero-fetch invariants: bundle guard + panel reject, no dynamic GLB paths.
for (const s of ['__PANEL_BUNDLE__', '__GLB_B64', 'zero-fetch panel bundle: blocked fetch', 'WebSocket', 'EventSource', 'sendBeacon'])
  ok(bundle.includes(s), `bundle.mjs zero-fetch guard missing: ${s}`);
ok(assets.includes('panel bundle missing embedded GLB'), 'assets.ts panel missing-GLB reject gone');
const refs = new Set();
const walk = d => { for (const e of readdirSync(join(root, d), { withFileTypes: true })) {
  const p = `${d}/${e.name}`;
  if (e.isDirectory()) walk(p);
  else if (/\.ts$/.test(e.name)) for (const m of read(p).matchAll(/assets\/([\w.-]+\.glb)/g)) refs.add(m[1]);
} };
walk('src');
const present = readdirSync(join(root, 'public/assets')).filter(f => f.endsWith('.glb')).sort();
ok(JSON.stringify([...refs].sort()) === JSON.stringify(present),
  `GLB census mismatch referenced=${[...refs].sort()} present=${present} (credits ${EXPECTED_GLB_COUNT}/${EXPECTED_GLB_COUNT})`);
// Credits 18/18 exact: census count pinned, not just referenced==present
// (a GLB added/removed on both sides must move credits-gate META +
// CREDITS.md + footer + this count together, deliberately).
ok(present.length === EXPECTED_GLB_COUNT && refs.size === EXPECTED_GLB_COUNT,
  `GLB count referenced=${refs.size} present=${present.length} != ${EXPECTED_GLB_COUNT} (credits ${EXPECTED_GLB_COUNT}/${EXPECTED_GLB_COUNT} exact)`);

if (fails.length) { console.error(`REGRESSION GUARD FAIL (${fails.length}):\n- ` + fails.join('\n- ')); process.exit(1); }
console.log(`REGRESSION GUARD PASS: ${EXPECTED_LABEL} x1/${PREV_LABEL} x0, walkfix hero sha pinned, Drive20 markers, hero skinning header, zero-fetch, credits ${present.length}/${EXPECTED_GLB_COUNT} GLBs`);
