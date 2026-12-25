// Drive32 w43: VRAM plan (shadow1024, pr~1.04 at 1080p, MSAA in) and
// hero cloth material gate (no metallic foil on kurta/pagdi).
// Run: node --experimental-strip-types src/world/vram.test.ts
import * as THREE from 'three';
import { planRender, shadowMapMB, drawingBufferMB, VRAM_CAP_MB, estimateSceneBytes, govStep, govPixelRatio, GOV_MAX_LEVEL, type GovState } from './vram.ts';
import { HERO_MAT, preserveHeroTextures, heroMapState, censusPerson,
  glbTexturePlan, materialCensus } from './assets.ts';
// @ts-ignore node builtin in test
import { readFileSync } from 'node:fs';
declare const process: any;
let pass = 0, fail = 0;
const ok = (c: boolean, m: string) => { c ? pass++ : fail++; if (!c) console.log('FAIL', m); };
const near = (a: number, b: number, e = .15) => Math.abs(a - b) < e;

// Headline: 1920x1080, dpr>=1.5, shadow1024 -> pr capped ~0.821
// (Drive126 honest base 66.65 + shadow 8MB colour+depth, room
// 21.35MB for target+MSAA; supersedes Drive34 base 61 / pr~0.92).
const hd = planRender({ cssW: 1920, cssH: 1080, devicePixelRatio: 2, shadowMapSize: 1024 });
ok(hd.capped && near(hd.pixelRatio, .821, .01), `1080p shadow1024 pr capped (${hd.pixelRatio})`);
ok(hd.estTotalMB <= VRAM_CAP_MB, `1080p est ${hd.estTotalMB.toFixed(1)}MB <= 96`);
ok(near(hd.shadowMB, 8) && near(shadowMapMB(2048), 32), 'shadow 1024=8MB 2048=32MB (colour+depth)');
ok(near(drawingBufferMB(1920, 1080, 1.5), 35.6), '1080p pr1.5 target 35.6MB');
// Shadow2048 (32MB colour+depth) at 1080p cannot fit the cap with
// the measured base: pr floors at .75 and est reports over honestly.
const hd2 = planRender({ cssW: 1920, cssH: 1080, devicePixelRatio: 2, shadowMapSize: 2048 });
ok(hd2.capped && hd2.pixelRatio === .75 && hd2.estTotalMB > VRAM_CAP_MB,
  `1080p shadow2048 floors ${hd2.pixelRatio.toFixed(2)} est ${hd2.estTotalMB.toFixed(1)} over cap`);
// Bigger viewport caps pr; small viewport / low dpr untouched.
const qhd = planRender({ cssW: 2560, cssH: 1440, devicePixelRatio: 2, shadowMapSize: 1024 });
ok(qhd.capped && qhd.pixelRatio === .75 && qhd.estTotalMB > VRAM_CAP_MB,
  `1440p floors pr${qhd.pixelRatio.toFixed(2)} est ${qhd.estTotalMB.toFixed(1)} over cap (Drive34 honest base)`);
const lap = planRender({ cssW: 1280, cssH: 720, devicePixelRatio: 1, shadowMapSize: 1024 });
ok(lap.pixelRatio === 1 && !lap.capped, 'dpr1 laptop untouched');
// ?pr honoured below the VRAM cap (720p cap pr ~1.232 on base
// 66.65); a 1.25 request is VRAM-capped, not honoured over cap.
const prReq = planRender({ cssW: 1280, cssH: 720, devicePixelRatio: 2, maxPixelRatio: 1.1 });
ok(prReq.pixelRatio === 1.1, '?pr= max honoured');
const pr125 = planRender({ cssW: 1280, cssH: 720, devicePixelRatio: 2, maxPixelRatio: 1.25 });
ok(pr125.capped && near(pr125.pixelRatio, 1.232, .01), '?pr=1.25 VRAM-capped');
// Absurd base: floor pr .75 and est honestly over cap (no silent mush).
const bust = planRender({ cssW: 1920, cssH: 1080, devicePixelRatio: 2, baseMB: 120 });
ok(bust.pixelRatio === .75 && bust.estTotalMB > VRAM_CAP_MB, 'base bust floors + reports over');

// Hero cloth: every non-brass spec dielectric, matte, low env/spec.
for (const [name, s] of Object.entries(HERO_MAT)) {
  const [mt, rg, env, , specular, sheen] = s.mr;
  if (name === 'Brass') { ok(mt > .5, 'brass stays metal'); continue; }
  ok(mt === 0 && rg >= .74 && env <= .18 && specular <= .35,
    `${name} dielectric matte (mt${mt} rg${rg} env${env} spec${specular})`);
  void sheen;
}
ok(HERO_MAT.BalochHero.mr[1] >= .95 && HERO_MAT.BalochHero.mr[4] <= .25
  && HERO_MAT.BalochHero.mr[5] > 0, 'cloth = NPC recipe rough/spec/sheen');
// preserveHeroTextures actually converts cloth to Physical + nulls MR maps.
const cloth = new THREE.MeshStandardMaterial({ name: 'BalochHero' });
cloth.metalness = .9995; cloth.roughness = .9994; // shipped GLB factors
cloth.metalnessMap = new THREE.Texture(); cloth.roughnessMap = new THREE.Texture();
const brass = new THREE.MeshStandardMaterial({ name: 'Brass' });
const root = new THREE.Group();
root.add(new THREE.Mesh(new THREE.BufferGeometry(), cloth));
root.add(new THREE.Mesh(new THREE.BufferGeometry(), brass));
preserveHeroTextures(root);
const [cm, bm] = root.children.map(c => (c as THREE.Mesh).material as any);
ok(cm.isMeshPhysicalMaterial && cm.metalness === 0 && cm.roughness >= .95
  && cm.specularIntensity <= .25 && cm.sheen > 0 && !cm.metalnessMap && !cm.roughnessMap,
  'cloth converted physical, MR maps nulled');
ok(bm.isMeshStandardMaterial && !bm.isMeshPhysicalMaterial && bm.metalness > .5,
  'brass stays standard metal');
// Drive33: shared attribute objects count once (bund/furrow fields);
// cloned attributes count again; per-mesh instance buffers always count.
{
  const pos = new THREE.Float32BufferAttribute(new Float32Array(300), 3);
  const mk = (p: THREE.BufferAttribute) => {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', p);
    g.setIndex([0, 1, 2]); return g;
  };
  const sc = new THREE.Scene();
  sc.add(new THREE.Mesh(mk(pos))); sc.add(new THREE.Mesh(mk(pos)));
  const shared = estimateSceneBytes(sc).geometryBytes;
  ok(shared === 300 * 4 + 2 * 3 * 2, `shared attr counted once (${shared}B)`);
  const sc2 = new THREE.Scene();
  sc2.add(new THREE.Mesh(mk(pos))); sc2.add(new THREE.Mesh(mk(pos.clone())));
  ok(estimateSceneBytes(sc2).geometryBytes === 2 * 300 * 4 + 2 * 3 * 2,
    'cloned attr counted again (separate GPU buffer)');
  const sc3 = new THREE.Scene();
  const plant = mk(pos);
  sc3.add(new THREE.InstancedMesh(plant, new THREE.MeshBasicMaterial(), 10));
  sc3.add(new THREE.InstancedMesh(plant, new THREE.MeshBasicMaterial(), 5));
  ok(estimateSceneBytes(sc3).geometryBytes
    === 300 * 4 + 3 * 2 + (10 + 5) * 16 * 4,
    'both instanced meshes sharing one geometry counted');
}
// Drive34 census: texel size follows component type (PMREM env is
// RGBA HalfFloat = 8B/texel); shadow RT counts colour + depth RB.
{
  const sc = new THREE.Scene();
  const pmrem = new THREE.Texture({ width: 336, height: 256 } as any);
  pmrem.type = THREE.HalfFloatType; pmrem.generateMipmaps = false;
  pmrem.minFilter = THREE.LinearFilter;
  sc.add(new THREE.Mesh(new THREE.BufferGeometry(),
    new THREE.MeshBasicMaterial({ map: pmrem })));
  ok(estimateSceneBytes(sc).textureBytes === 336 * 256 * 8,
    'HalfFloat RGBA counted 8B/texel');
  const sc2 = new THREE.Scene();
  const sun = new THREE.DirectionalLight();
  (sun.shadow as any).map = new THREE.WebGLRenderTarget(1024, 1024);
  sc2.add(sun);
  ok(estimateSceneBytes(sc2).textureBytes === 1024 * 1024 * 8,
    'shadow RT counted colour+depth 8B/texel');
}
// ---- Drive58 w05 WHITE CHARACTER regression ----
// GLTFLoader nulls a failed texture: BalochHero arrives map=null,
// colour white, no COLOR_0. Old sniff read that as legacy and
// mergeSkinned baked white verts; census exempted vertexColours.
{
  const bones = ['Head', 'Spine2', 'Hips', 'RightHand'].map(n => {
    const b = new THREE.Bone(); b.name = n; return b;
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(
    [0, 1.65, 0, 0, 1.15, .1, 0, .8, .12, .25, .85, .05], 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(
    [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(
    [0, 0, 0, 0, 0, 0, 0, 0], 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(
    [0, 0, 0, 0, 1, 0, 0, 0, 2, 0, 0, 0, 3, 0, 0, 0], 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(
    [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], 4));
  const mat = new THREE.MeshStandardMaterial({ name: 'BalochHero' });
  mat.metalness = .9995; // shipped GLB factor; map null = dead decode
  const body = new THREE.SkinnedMesh(geo, mat);
  body.add(bones[0]); body.bind(new THREE.Skeleton(bones));
  const heroRoot = new THREE.Group(); heroRoot.add(body);
  ok(heroMapState(heroRoot, 'assets/hero.glb') === 'dead-map',
    'null-map BalochHero is dead-map, never legacy merge');
  ok(heroMapState(heroRoot, 'assets/npc-farmer.glb') === 'legacy',
    'npc url stays legacy');
  preserveHeroTextures(heroRoot);
  const pm = body.material as any;
  const col = geo.getAttribute('color');
  ok(pm.vertexColors && !!col && pm.userData.b1Fallback,
    'dead atlas bakes vertex identity colours + fallback marker');
  const v = (i: number) => [col.getX(i), col.getY(i), col.getZ(i)];
  ok(v(0)[0] > v(0)[1] * 3, `pagdi saffron (${v(0).map(x => x.toFixed(2))})`);
  ok(Math.max(...v(1)) < .12, `kurta dark (${v(1).map(x => x.toFixed(2))})`);
  ok(v(2)[0] > .35 && Math.min(...v(2)) < .3,
    `hem warm cream not white (${v(2).map(x => x.toFixed(2))})`);
  ok(v(3)[0] > v(3)[1] && v(3)[1] > v(3)[2] && v(3)[0] < .45,
    `hand skin brown (${v(3).map(x => x.toFixed(2))})`);
  censusPerson(heroRoot, 'assets/hero.glb');
  // Census must flag the old merged-white state it used to pass.
  const whiteGeo = new THREE.BufferGeometry();
  whiteGeo.setAttribute('position',
    new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3));
  whiteGeo.setAttribute('color',
    new THREE.Float32BufferAttribute([1, 1, 1, 1, 1, 1, 1, 1, 1], 3));
  const whiteMesh = new THREE.Mesh(whiteGeo,
    new THREE.MeshPhysicalMaterial({ vertexColors: true }));
  const whiteRoot = new THREE.Group(); whiteRoot.add(whiteMesh);
  censusPerson(whiteRoot, 'assets/hero.glb');
  const last = materialCensus[materialCensus.length - 1];
  ok(last.whiteRisk === 1 && !last.ok,
    'census flags white material x white vertex colours');
  const heroRow = materialCensus.find(r => r.person === 'hero'
    && r.materials.some(m => m.name === 'BalochHero'));
  ok(!!heroRow && heroRow.whiteRisk === 0,
    'fallback-coloured hero passes census white gate');
}
// Embedded-texture recovery plan on the shipped hero.glb: the
// bytes needed to bypass blob-fetch are all in the bundle.
{
  const bytes = new Uint8Array(readFileSync('public/assets/hero.glb'));
  const plan = glbTexturePlan(bytes);
  const slot = (m: string, sl: string) =>
    plan.find(x => x.material === m && x.slot === sl);
  const base = slot('BalochHero', 'map');
  ok(!!base && base.image === 'baloch_basecolor_1024'
    && base.bytes[0] === 0xff && base.bytes[1] === 0xd8
    && base.bytes.length > 100000,
    `hero baseColor recoverable from GLB bytes (${base?.bytes.length}B jpeg)`);
  ok(!!slot('BalochHero', 'normalMap') && !!slot('BrownLeather', 'map')
    && !!slot('EnvelopePaper', 'map') && !slot('Brass', 'map'),
    'normal/leather/envelope planned, authored-flat brass skipped');
  ok(glbTexturePlan(new Uint8Array([1, 2, 3])).length === 0,
    'garbage bytes plan empty, never throws');
}
// Drive177 S1 governor (pure, no renderer; max level 3, pr only).
{
  const run = (s: GovState, ms: number, secs: number) => {
    let st = s;
    for (let t = 0; t < secs; t += ms / 1000)
      st = govStep(st, ms, ms / 1000).state;
    return st;
  };
  const init: GovState = { level: 0, emaMs: 16.7, dwellS: 0, coolS: 0 };
  // (1) 25ms frames: no step before 2s slow dwell, step 0->1 after.
  const early = run(init, 25, 1.9);
  ok(early.level === 0, `gov 25ms no step at 1.9s (level ${early.level})`);
  const stepped = run(early, 25, 1);
  ok(stepped.level === 1, `gov 25ms steps 0->1 (level ${stepped.level})`);
  // (2) 16ms frames never step.
  ok(run(init, 16, 10).level === 0, 'gov 16ms never steps');
  // (3) Recovery: 6s under 13.5ms, one level only.
  const rec0: GovState = { level: 2, emaMs: 12, dwellS: 0, coolS: 0 };
  const recEarly = run(rec0, 12, 5.9);
  ok(recEarly.level === 2, `gov no recovery before 6s (level ${recEarly.level})`);
  const rec = run(recEarly, 12, .5);
  ok(rec.level === 1, `gov recovers one level (level ${rec.level})`);
  // (4a) Alternating 19/21ms does not oscillate/step.
  let alt = init;
  for (let i = 0; i < 1200; i++)
    alt = govStep(alt, i % 2 ? 21 : 19, 1 / 60).state;
  ok(alt.level === 0, `gov 19/21ms alternating no step (level ${alt.level})`);
  // (4b) Direction flip resets dwell: slow credit must not carry
  // into fast dwell (and vice versa).
  const flip = govStep({ level: 1, emaMs: 25, dwellS: 1.95, coolS: 0 },
    5, .5).state;
  ok(near(flip.dwellS, -.5, .001) && flip.level === 1,
    `gov slow->fast flip resets dwell (${flip.dwellS.toFixed(2)})`);
  const flip2 = govStep({ level: 1, emaMs: 12, dwellS: -5.9, coolS: 0 },
    25, .5).state;
  ok(near(flip2.dwellS, .5, .001) && flip2.level === 1,
    `gov fast->slow flip resets dwell (${flip2.dwellS.toFixed(2)})`);
  // (5) Caps at level 3; pr floor .60.
  ok(GOV_MAX_LEVEL === 3, `gov max level 3 (${GOV_MAX_LEVEL})`);
  ok(run({ level: 3, emaMs: 25, dwellS: 0, coolS: 0 }, 25, 5).level === 3,
    'gov level caps at 3 under sustained 25ms');
  ok(govPixelRatio(.75, 3) === .60,
    `gov pr floor .60 (${govPixelRatio(.75, 3)})`);
  // (6) govPixelRatio never exceeds plan, level 0 = plan.
  ok([0, 1, 2, 3].every(l => govPixelRatio(.821, l) <= .821)
    && near(govPixelRatio(.821, 0), .821, 1e-9),
    'gov pr never exceeds plan ratio');
}
console.log(`vram/hero-mat tests: ${pass} PASS / ${fail} FAIL`);
if (fail) process.exit(1);
