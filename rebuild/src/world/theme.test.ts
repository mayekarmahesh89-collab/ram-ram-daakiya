// Drive60 w06 theme unify gate: one rusty grade + hero-family PBR
// recipe for NPCs/animals/birds, no white fallback states.
declare const process: { exit(code: number): never };
import * as THREE from 'three';
import { themeGradeRGB, themeGradeHex, themeMaterial,
  attachThemeDetail, attachNpcDetail, NPC_DETAIL_LAW,
  npcFallbackColour, unifyPersonMaterials,
  themeGradePropsRGB,
  THEME_RECIPE, THEME_GRADE_GLSL } from './theme.ts';
import { HOUSE_INTERIOR_BOXES } from './houseInterior.ts';
import { BUILDINGS } from './buildings.ts';
// @ts-ignore node builtin in test
import { readFileSync } from 'node:fs';
import { Animals, COATS } from './animals.ts';
import { Birds, BIRD_SPEC } from './birds.ts';
let fails = 0;
const ok = (n: string, c: boolean, x = '') => {
  console.log(`${c ? 'PASS' : 'FAIL'} ${n} ${x}`); if (!c) fails++; };
const lum = (c: [number, number, number]) =>
  .2126 * c[0] + .7152 * c[1] + .0722 * c[2];

// Grade: pale authored colours land warm cream, never white.
for (const [name, rgb] of [
  ['FFF3E0 pajama', [1, .896, .745]],
  ['egret belly', (() => { const c = new THREE.Color(0xf7f5ee);
    return [c.r, c.g, c.b]; })()],
  ['pure white', [1, 1, 1]],
] as [string, [number, number, number]][]) {
  const g = themeGradeRGB(...rgb);
  ok(`grade ${name} capped warm cream`,
    Math.min(...g) < .72 && lum(g) < .76 && g[0] > g[2],
    g.map(v => v.toFixed(3)).join('/'));
}
// Grade: identity preserved for mid/dark colours (no repaint).
{
  const skin = themeGradeRGB(.30, .16, .08);
  ok('grade skin stays skin', skin[0] > skin[1] && skin[1] > skin[2]
    && Math.abs(lum(skin) - .19) < .03, skin.map(v => v.toFixed(3)).join('/'));
  const teal = themeGradeHex(0x2e6e66);
  ok('grade teal stays teal, dusted', teal.g > teal.r && teal.b > teal.r);
  const dark = themeGradeRGB(.01, .008, .006);
  ok('grade dark lifted warm, not crushed', dark[0] > .012 && dark[0] > dark[2]);
}
// Every animal coat + bird colour grades below white-clip.
{
  let worst = 0, worstName = '';
  for (const [sp, coats] of Object.entries(COATS))
    for (const c of coats)
      for (const hex of [c.base, c.belly, c.mark, c.patch]) {
        const g = themeGradeHex(hex), l = lum([g.r, g.g, g.b]);
        if (l > worst) { worst = l; worstName = `${sp}/${c.name}`; }
      }
  ok('all animal coats graded lum <.72', worst < .72,
    `worst=${worstName} ${worst.toFixed(3)}`);
  worst = 0; worstName = '';
  for (const [sp, s] of Object.entries(BIRD_SPEC))
    for (const hex of [s.body, s.head, s.wing, s.belly]) {
      const g = themeGradeHex(hex), l = lum([g.r, g.g, g.b]);
      if (l > worst) { worst = l; worstName = sp; }
    }
  ok('all bird colours graded lum <.72', worst < .72,
    `worst=${worstName} ${worst.toFixed(3)}`);
}
// GLSL twin constants pinned to the TS grade.
ok('GLSL grade twin constants', THEME_GRADE_GLSL.includes('0.48')
  && THEME_GRADE_GLSL.includes('0.40') && THEME_GRADE_GLSL.includes('0.86'));

// Recipe family anchored on hero cloth (env .10/rough .96).
for (const kind of ['cloth', 'hide', 'feather', 'fodder', 'plaster'] as const) {
  const m = themeMaterial(kind), r = THEME_RECIPE[kind];
  ok(`recipe ${kind} hero-family PBR`,
    m.isMeshPhysicalMaterial && m.vertexColors
    && m.envMapIntensity === r.envMapIntensity
    && r.envMapIntensity <= (kind === 'plaster' ? .18 : .14) // lane15 plaster .18, living <=.14
    && m.roughness >= .92 && m.metalness === 0 && m.sheen > 0
    && m.specularIntensity <= .34,
    `env=${m.envMapIntensity} rough=${m.roughness} sheen=${m.sheen}`);
}
ok('cloth recipe == hero cloth numbers',
  THEME_RECIPE.cloth.envMapIntensity === .10
  && THEME_RECIPE.cloth.roughness === .96
  && THEME_RECIPE.cloth.sheen === .16
  && THEME_RECIPE.cloth.specularIntensity === .22);

// Detail shader composes with a prior onBeforeCompile.
{
  const m = themeMaterial('cloth');
  m.onBeforeCompile = sh => { sh.vertexShader =
    sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n // prior'); };
  attachThemeDetail(m, 110);
  const sh = { vertexShader: '#include <begin_vertex>',
    fragmentShader: '#include <color_fragment>' } as any;
  m.onBeforeCompile(sh, null as any);
  ok('detail shader composes + grain chunk',
    sh.vertexShader.includes('// prior')
    && sh.vertexShader.includes('vThemePos')
    && sh.fragmentShader.includes('themeHash')
    && sh.fragmentShader.includes('vViewPosition'));
}

// NPC white fallback: dressed identity, never white, per bone.
for (const key of ['farmer', 'dadi', 'woman', 'postman', 'shopkeeper']) {
  const torso = npcFallbackColour(key, 'spine_02');
  const head = npcFallbackColour(key, 'Head');
  const legs = npcFallbackColour(key, 'thigh_l');
  ok(`fallback ${key} dressed, no white`,
    [torso, head, legs].every(c => Math.min(...c) < .72 && lum(c) > .02),
    `torso=${torso.map(v => v.toFixed(2)).join('/')}`);
}
// unifyPersonMaterials fixes a raw white GLB person in place.
{
  const g = new THREE.Group();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .4 }));
  g.add(mesh);
  const fixes = unifyPersonMaterials(g, 'farmer');
  const m = mesh.material as THREE.MeshStandardMaterial;
  ok('unify raw white person -> theme cloth + fallback',
    fixes >= 3 && m.envMapIntensity === .10 && m.roughness === .96
    && Math.min(m.color.r, m.color.g, m.color.b) < .72
    && m.userData.b1Fallback === true,
    `fixes=${fixes} colour=${m.color.getHexString()}`);
}

// Animals: hide PBR, no Lambert anywhere, draws/tris unchanged.
{
  const herd = new Animals({ seed: 29009 });
  let lambert = 0, hide = 0, shaderOk = true;
  herd.group.traverse((o: any) => {
    if (!o.isMesh) return;
    if (o.material?.isMeshLambertMaterial) lambert++;
    if (String(o.name).startsWith('animals-')) {
      if (o.material?.isMeshPhysicalMaterial
        && o.material.envMapIntensity === THEME_RECIPE.hide.envMapIntensity)
        hide++;
      const sh = { vertexShader: '#include <begin_vertex>',
        fragmentShader: '#include <color_fragment>\n#include <emissivemap_fragment>' };
      o.material.onBeforeCompile(sh);
      if (!sh.fragmentShader.includes('themeGrade')
        || !sh.fragmentShader.includes('fur = coatNoise')
        || !sh.fragmentShader.includes('tone > 4.5')
        || !sh.fragmentShader.includes('hide pale compression')) shaderOk = false;
    }
  });
  ok('animals hide PBR x5, zero Lambert', hide === 5 && lambert === 0,
    `hide=${hide} lambert=${lambert}`);
  ok('animal coat shader: grade + fur grain wired', shaderOk);
  ok('animals draws/tris unchanged', herd.stats().draws === 5
    && herd.stats().tris === 17394, JSON.stringify(herd.stats()));
}
// Birds: feather PBR + detail wraps flap shader.
{
  const birds = new Birds({});
  let lambert = 0, feather = 0, shaderOk = true;
  birds.group.traverse((o: any) => {
    if (!o.isMesh) return;
    if (o.material?.isMeshLambertMaterial) lambert++;
    if (String(o.name).startsWith('birds-')) {
      if (o.material?.isMeshPhysicalMaterial
        && o.material.envMapIntensity === THEME_RECIPE.feather.envMapIntensity)
        feather++;
      const sh = { vertexShader: '#include <begin_vertex>',
        fragmentShader: '#include <color_fragment>' };
      o.material.onBeforeCompile(sh);
      if (!sh.vertexShader.includes('aFlap')
        || !sh.fragmentShader.includes('themeHash')) shaderOk = false;
    }
  });
  ok('birds feather PBR x7, zero Lambert', feather === 7 && lambert === 0,
    `feather=${feather} lambert=${lambert}`);
  ok('bird shader: flap + feather grain composed', shaderOk);
}
// Drive78 lane15: unmapped built world (props/haveli/interiors/
// silhouettes) joins the rusty family. Measured outliers before:
// haveli lime [.78,.68,.50] lum .688, interior lime [.82,.74,.58]
// lum .746, interior cream [.86,.79,.64] lum .794, all x1.08 bake
// noise, env 1.0 capped .55 (5.5x hero cloth).
{
  const m = themeMaterial('plaster');
  ok('plaster recipe between cloth and GLB houses',
    m.isMeshPhysicalMaterial && m.vertexColors
    && m.envMapIntensity === .18 && m.roughness === .94
    && m.envMapIntensity > THEME_RECIPE.cloth.envMapIntensity
    && m.envMapIntensity < .35,
    `env=${m.envMapIntensity} rough=${m.roughness}`);
  for (const [name, c] of [
    ['haveli lime', [.78, .68, .50]],
    ['interior lime', [.82, .74, .58]],
    ['interior cream', [.86, .79, .64]],
    ['cream2 chaupal', [.80, .72, .55]],
    ['marigoldY', [.88, .68, .12]],
  ] as [string, [number, number, number]][]) {
    const g = themeGradePropsRGB(c[0] * 1.08, c[1] * 1.08, c[2] * 1.08);
    ok(`props grade ${name} capped warm, identity kept`,
      lum(g) < .65 && g[0] > g[2] && lum(g) > .35, // <.65: below graded-white .684 even at x1.08 noise
      `lum ${lum(c).toFixed(3)}->${lum(g).toFixed(3)}`);
  }
  // Mid/dark props barely move (terra/dust/wood identity).
  const terra = themeGradePropsRGB(.55, .24, .13);
  ok('props grade terra stays terra',
    terra[0] > terra[1] && terra[1] > terra[2]
    && Math.abs(lum(terra) - .298) < .03,
    terra.map(v => v.toFixed(3)).join('/'));
  // Authored glow passes through untouched.
  const glow = themeGradePropsRGB(1.2, 1.0, .62);
  ok('props grade lamp glow exempt', glow[0] === 1.2 && glow[1] === 1.0);
  // Every shipped interior box grades below white-clip (bulb exempt).
  let worst = 0, worstName = '';
  for (const bx of HOUSE_INTERIOR_BOXES) {
    if (bx.name === 'lamp-bulb') continue;
    const l = lum(themeGradePropsRGB(...bx.c));
    if (l > worst) { worst = l; worstName = bx.name; }
  }
  ok('all house-interior boxes graded lum <.62', worst < .62,
    `worst=${worstName} ${worst.toFixed(3)}`);
  // Wiring pin: the four bake/material choke points use the grade
  // + plaster recipe; no raw .92 vertex-colour standard material
  // remains for props/interior/knockable/silhouette in testLoop.
  const tl = readFileSync(new URL('./testLoop.ts', import.meta.url), 'utf8');
  ok('testLoop plaster wiring x4 grade x4',
    (tl.match(/themeMaterial\('plaster'/g) ?? []).length === 4
    && (tl.match(/themeGradePropsRGB/g) ?? []).length >= 4
    && !/vertexColors: true, roughness: \.92/.test(tl));
}
// Drive81 lane14: six GLB houses, six distinct rusty tints (was
// 3+3 exact clones of two tints on one geometry). Bounded: wall
// luminance never above the A-family cap, warm r>g>b order kept.
{
  const houses = BUILDINGS.filter(b => b.id.startsWith('house-'));
  let minDist = 1e9, worstLum = 0, warm = true;
  for (const h of houses) {
    const w = h.tint!.wall;
    worstLum = Math.max(worstLum, lum(w));
    if (!(w[0] > w[1] && w[1] > w[2])) warm = false;
  }
  for (let i = 0; i < houses.length; i++)
    for (let j = i + 1; j < houses.length; j++) {
      const a = houses[i].tint!.wall, b = houses[j].tint!.wall;
      minDist = Math.min(minDist, Math.hypot(
        a[0] - b[0], a[1] - b[1], a[2] - b[2]));
    }
  ok('6 houses 6 distinct wall tints, rusty-bounded',
    houses.length === 6 && minDist > .04 && worstLum <= .66 && warm,
    `minDist=${minDist.toFixed(3)} worstLum=${worstLum.toFixed(3)}`);
}
// Drive126 lane-npc detail law: amps capped, env never above
// hero cloth, shader is zone-aware (aZone) not zone-blind grain.
{
  const L = NPC_DETAIL_LAW;
  ok('npc detail amps within law',
    L.clothWeaveAmp <= .05 && L.patternDarken <= .14
    && L.skinGrainAmp <= .02 && L.hairStreakAmp <= .06
    && L.lightWeaveAmp <= .03 && L.wearDesat <= .12
    && L.fadeDist === 6);
  const m = themeMaterial('cloth');
  attachNpcDetail(m, { seed: 7, pattern: 1, wear: .9 });
  ok('npc detail env pinned to hero cloth .10',
    m.envMapIntensity === .10
    && m.customProgramCacheKey().includes('npc-detail-1'));
}
console.log(fails ? `THEME FAIL ${fails}` : 'THEME OK');
process.exit(fails ? 1 : 0);
