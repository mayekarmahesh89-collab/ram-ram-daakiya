// Drive60 w06 — one rusty theme for hero, NPCs, animals, birds.
//
// What was mismatched (measured at Drive58 HEAD 2f42dc8):
//  - Hero: textured MeshPhysicalMaterial, cloth recipe env .10 /
//    rough .96 / sheen .16 warm / specular .22, albedo tint
//    [.72,.66,.58] + cloth-shader cream pull-down (assets HERO_MAT).
//  - NPCs: merged vertex colours on MeshPhysicalMaterial but
//    envMapIntensity left at the default 1.0 (10x the hero's env
//    light; main.ts's .55 cap traverse runs before the cast is
//    added), no texture/normal/weave detail, and light-cloth verts
//    bake up to FFF3E0 (linear 1.0/.90/.75, ~1% of verts pale
//    min-channel >.62) so pajama/pagdi clip toward white in sun
//    while the hero's cream is pulled down. Saturated cast dyes
//    (magenta dupatta, teal, maroon) also sat outside the hero's
//    dusty warm family.
//  - Animals + birds + fodder + grass bundles: MeshLambertMaterial
//    (no PBR, no env, no specular; fake emissive fresnel sheen on
//    animals) — a different lighting response from every person,
//    so stock read as flat clay beside the hero. Pale coats
//    (cow 0xe3ded2, goat 0xe0d8c8, marks 0xefe8d6, egret
//    0xf2f0e8/0xf7f5ee) had no pull-down at all and no census:
//    tools/material-census.mjs only ever covered people GLBs.
//  - Fallback: a white NPC prim (white material, no COLOR_0, no
//    map — the exact hero white-bug shape) baked straight through
//    mergeSkinned to a white villager; census reported it but
//    nothing fixed it. mergeSkinned early-returns (<2 meshes or
//    merge failure) also left raw GLB materials untouched.
//
// The unify: one grade + one material recipe family, applied at
// bake/palette level (zero extra draws/tris/textures):
//  themeGradeRGB — linear-space dusty grade: 14% desaturate
//    toward luma, warm multiply, soft-knee albedo cap (lum knee
//    .48, slope .40 above it, so FFF3E0 -> ~.74/.64/.50 cream at
//    hero-cream albedo level and egret/cow white -> warm cream,
//    never sun-clipped white; first harness shot at knee .52
//    still read cow/goat white, hence .48), tiny
//    warm dark-lift so hair/hide shade keeps form.
//  themeMaterial — MeshPhysicalMaterial recipes keyed to the
//    hero cloth numbers (env .08-.14, rough .92-.98, warm sheen,
//    low specular) for cloth/hide/feather/fodder.
//  attachThemeDetail — procedural weave/fur/feather micro-noise
//    in the fragment shader from local position (the NPC/bird
//    stand-in for the hero atlas weave; distance-faded like the
//    hero cloth weave so it cannot moire at range).
//  npcFallbackColour — identity colours by person+bone for a
//    white-risk prim, so a dead-colour NPC is a dressed villager,
//    never white (mirror of heroFallbackColour for the hero).
import * as THREE from 'three';

export type ThemeKind = 'cloth' | 'hide' | 'feather' | 'fodder' | 'plaster';

/** Hero cloth recipe (assets HERO_MAT BalochHero) is the anchor;
 *  every other living surface stays within a whisper of it. */
export const THEME_RECIPE: Record<ThemeKind, {
  roughness: number; envMapIntensity: number; sheen: number;
  sheenRoughness: number; specularIntensity: number }> = {
  cloth:   { roughness: .96, envMapIntensity: .10, sheen: .16,
             sheenRoughness: .92, specularIntensity: .22 },
  // Hide/feather env+specular match hero cloth, not above it:
  // first harness shot, env .14/spec .34 brightened pale cow
  // past its Lambert read (whiter, wrong direction).
  hide:    { roughness: .92, envMapIntensity: .10, sheen: .16,
             sheenRoughness: .88, specularIntensity: .24 },
  feather: { roughness: .94, envMapIntensity: .10, sheen: .16,
             sheenRoughness: .90, specularIntensity: .22 },
  fodder:  { roughness: .98, envMapIntensity: .08, sheen: .10,
             sheenRoughness: .95, specularIntensity: .16 },
  // Drive78 lane15: unmapped vertex-colour built world (merged
  // props incl. haveli, knockables, house interiors, silhouettes)
  // was the last unthemed family: MeshStandardMaterial roughness
  // .92, envMapIntensity default 1.0 capped to .55 in main.ts
  // (5.5x hero cloth .10), albedo never graded — haveli lime
  // [.78,.68,.50] lum .688, house-interior cream [.86,.79,.64]
  // lum .794, x1.08 bake noise on top, beside graded people
  // capped at lum ~.68 with env .10. That is Ratin's "houses
  // same/white, theme not matching" cell. Plaster sits between
  // cloth and the GLB houses' env .35 (mapped, next cell):
  // matte limewash/wood/cane, whisper of sheen, env .18.
  plaster: { roughness: .94, envMapIntensity: .18, sheen: .06,
             sheenRoughness: .95, specularIntensity: .16 },
};
export const THEME_SHEEN_COLOUR = 0xffe0b8; // hero sheenColor

/** Soft-knee albedo cap: lum above the knee compresses, hue ratios
 *  preserved (scale all channels). Exported for the census/test. */
export const THEME_KNEE = .48, THEME_KNEE_SLOPE = .40;
export function themeGradeRGB(r: number, g: number, b: number):
    [number, number, number] {
  const lum = .2126 * r + .7152 * g + .0722 * b;
  // Dusty desaturate: cast dyes/coats keep identity, lose toy pop.
  let cr = lum + (r - lum) * .86;
  let cg = lum + (g - lum) * .86;
  let cb = lum + (b - lum) * .86;
  // Warm rusty multiply (hero tint family, gentler: NPC/animal
  // albedo is already authored warm, hero atlas was not).
  cr *= 1.03; cg *= .985; cb *= .90;
  const lum2 = .2126 * cr + .7152 * cg + .0722 * cb;
  if (lum2 > THEME_KNEE) {
    const s = (THEME_KNEE + (lum2 - THEME_KNEE) * THEME_KNEE_SLOPE) / lum2;
    cr *= s; cg *= s; cb *= s;
  }
  // Warm dark-lift (hero cloth shader lifts shawl darks the same
  // way): shade side keeps form instead of crushing to black.
  const lift = Math.max(0, 1 - lum2 / .10);
  cr += .006 * lift; cg += .004 * lift; cb += .002 * lift;
  return [Math.max(0, cr), Math.max(0, cg), Math.max(0, cb)];
}
/** Grade an sRGB hex through linear working space (THREE.Color
 *  hex is sRGB -> linear-srgb working by default in r170). */
export function themeGradeHex(hex: number): THREE.Color {
  const c = new THREE.Color(hex);
  const [r, g, b] = themeGradeRGB(c.r, c.g, c.b);
  return new THREE.Color(r, g, b);
}
/** Grade for unmapped vertex-colour albedo (props/haveli/interior
 *  bake). Same rusty grade as living surfaces; authored glow
 *  (any channel >1.05, e.g. lamp globes [1.2,1,.62]) passes
 *  through — >1 is emissive-look, not albedo, and capping it
 *  would kill the only bright point in a dark interior. */
export function themeGradePropsRGB(r: number, g: number, b: number):
    [number, number, number] {
  if (Math.max(r, g, b) > 1.05) return [r, g, b];
  return themeGradeRGB(r, g, b);
}
/** GLSL twin of themeGradeRGB for shader-side palettes (animal
 *  coat chunk). Keep constants in sync — theme.test.ts pins both. */
export const THEME_GRADE_GLSL = `
vec3 themeGrade(vec3 c) {
  float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = lum + (c - lum) * 0.86;
  c *= vec3(1.03, 0.985, 0.90);
  float lum2 = dot(c, vec3(0.2126, 0.7152, 0.0722));
  if (lum2 > 0.48) c *= (0.48 + (lum2 - 0.48) * 0.40) / lum2;
  c += vec3(0.006, 0.004, 0.002) * max(0., 1. - lum2 / 0.10);
  return max(c, vec3(0.));
}`;

/** One PBR material family for every living surface. Vertex
 *  colours carry identity (NPC bake / coat palette / bird bake);
 *  this carries the shared sun/env/sheen response. */
export function themeMaterial(kind: ThemeKind,
    opts: { side?: THREE.Side; name?: string } = {}):
    THREE.MeshPhysicalMaterial {
  const r = THEME_RECIPE[kind];
  const mat = new THREE.MeshPhysicalMaterial({
    vertexColors: true, roughness: r.roughness, metalness: 0,
    envMapIntensity: r.envMapIntensity,
    sheen: r.sheen, sheenRoughness: r.sheenRoughness,
    sheenColor: new THREE.Color(THEME_SHEEN_COLOUR),
    specularIntensity: r.specularIntensity,
    side: opts.side ?? THREE.FrontSide,
  });
  mat.name = opts.name ?? `theme-${kind}`;
  mat.userData.themeKind = kind; // qa-hook: theme census reads recipe off material
  return mat;
}

/** Procedural micro-detail (weave/fur/feather grain) from local
 *  position, distance-faded. Composes with an existing
 *  onBeforeCompile (birds wing flap is vertex-only; NPC cloth has
 *  none). Animals fold their detail into the coat chunk instead
 *  (their fragment replaces color_fragment wholesale). */
export function attachThemeDetail(mat: THREE.Material, scale = 90) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, renderer) => {
    if (prev) prev(sh, renderer);
    sh.vertexShader = 'varying vec3 vThemePos;\n' + sh.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n vThemePos = position;');
    sh.fragmentShader = 'varying vec3 vThemePos;\n'
      + 'float themeHash(vec3 p) { return fract(sin(dot(p, '
      + 'vec3(127.1, 311.7, 74.7))) * 43758.5453); }\n'
      + sh.fragmentShader.replace('#include <color_fragment>',
        `#include <color_fragment>
        { // Drive60 w06 micro grain: two-octave value noise on
          // local pos, +-3.5% albedo, faded past dialogue range.
          vec3 tp = vThemePos * ${scale.toFixed(1)};
          float grain = themeHash(floor(tp)) * .6
            + themeHash(floor(tp * 2.7)) * .4;
          float fade = clamp(6.0 / max(length(vViewPosition), 0.1),
            0.0, 1.0);
          diffuseColor.rgb *= 1.0 + (grain - .5) * .07 * fade; }`);
  };
  const prevKey = mat.customProgramCacheKey?.bind(mat);
  mat.customProgramCacheKey = () =>
    `theme-detail-${scale}` + (prevKey ? `+${prevKey()}` : '');
  return mat;
}

// Drive126 lane-npc: zone-aware NPC detail. attachThemeDetail's
// isotropic hash grain treated face and kurta identically; the
// hero atlas separates skin/cloth/hair per-pixel. Merged NPCs
// carry aZone per vertex (assets mergeSkinned bake: 0 cloth,
// 1 skin, 2 hair, 3 light cloth) so one material/one draw can
// still read weave on cloth, fine grain on skin, streaks in
// hair. Amps are LAW (test-pinned): detail must never out-shout
// the baked dye or lift albedo toward white-clip; env response
// stays themeMaterial cloth (.10 = hero, never above).
export const NPC_DETAIL_LAW = {
  clothWeaveAmp: .05,   // +-5% crosshatch
  patternDarken: .14,   // check/stripe/border max darken
  skinGrainAmp: .02,    // +-2% fine grain
  hairStreakAmp: .06,   // +-6% strand streaks
  lightWeaveAmp: .03,   // +-3% pagdi/pajama weave
  wearDesat: .12,       // cloth-only dust desat at wear=1
  fadeDist: 6,          // m, same fade as attachThemeDetail
} as const;
export function attachNpcDetail(mat: THREE.Material,
    o: { seed: number; pattern: number; wear: number }) {
  const prev = mat.onBeforeCompile;
  const L = NPC_DETAIL_LAW;
  mat.onBeforeCompile = (sh, renderer) => {
    if (prev) prev(sh, renderer);
    sh.uniforms.uNpcSeed = { value: o.seed };
    sh.uniforms.uNpcPattern = { value: o.pattern };
    sh.uniforms.uNpcWear = { value: o.wear };
    sh.vertexShader = 'attribute float aZone;\n'
      + 'varying vec3 vNpcPos; varying float vNpcZone;\n'
      + sh.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\n vNpcPos = position;'
        + '\n vNpcZone = aZone;');
    sh.fragmentShader = 'varying vec3 vNpcPos;\n'
      + 'varying float vNpcZone;\n'
      + 'uniform float uNpcSeed; uniform float uNpcPattern;\n'
      + 'uniform float uNpcWear;\n'
      + 'float npcHash(vec3 p) { return fract(sin(dot(p, '
      + 'vec3(127.1, 311.7, 74.7)) + uNpcSeed) * 43758.5453); }\n'
      + sh.fragmentShader.replace('#include <color_fragment>',
        `#include <color_fragment>
        { float fade = clamp(${L.fadeDist.toFixed(1)} / max(length(vViewPosition), 0.1), 0.0, 1.0);
          vec3 p = vNpcPos;
          if (vNpcZone < 0.5) { // cloth: weave + pattern + wear
            float weave = sin(p.x * 420.0) * sin(p.y * 420.0);
            float pat = 0.0;
            if (uNpcPattern > 0.5 && uNpcPattern < 1.5)
              pat = step(0.5, fract(p.x * 14.0)) * step(0.5, fract(p.y * 14.0));
            else if (uNpcPattern > 1.5 && uNpcPattern < 2.5)
              pat = step(0.72, fract(p.y * 18.0));
            else if (uNpcPattern > 2.5)
              pat = step(0.12, p.y) * step(p.y, 0.20)
                  + step(1.35, p.y) * step(p.y, 1.45);
            float grain = npcHash(floor(p * 110.0)) - 0.5;
            diffuseColor.rgb *= 1.0 + (weave * ${L.clothWeaveAmp} + grain * 0.05) * fade;
            diffuseColor.rgb *= 1.0 - min(pat, 1.0) * ${L.patternDarken} * fade;
            float lum = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
            diffuseColor.rgb = mix(diffuseColor.rgb,
              vec3(lum) * vec3(1.05, 0.98, 0.88),
              uNpcWear * ${L.wearDesat} * fade);
          } else if (vNpcZone < 1.5) { // skin: fine grain only
            float grain = npcHash(floor(p * 260.0)) - 0.5;
            diffuseColor.rgb *= 1.0 + grain * ${L.skinGrainAmp * 2} * fade;
          } else if (vNpcZone < 2.5) { // hair: strand streaks
            float streak = sin(atan(p.x, p.z) * 36.0 + p.y * 90.0);
            diffuseColor.rgb *= 1.0 + streak * ${L.hairStreakAmp} * fade;
          } else { // light cloth: quiet weave, never brighter
            float weave = sin(p.x * 420.0) * sin(p.y * 420.0);
            diffuseColor.rgb *= 1.0 - abs(weave) * ${L.lightWeaveAmp} * fade;
          } }`);
  };
  const prevKey = mat.customProgramCacheKey?.bind(mat);
  mat.customProgramCacheKey = () =>
    `npc-detail-${o.pattern}` + (prevKey ? `+${prevKey()}` : '');
  return mat;
}

/** Identity fallback for a white-risk NPC prim (white material,
 *  no COLOR_0, no map): dressed villager by person + dominant
 *  bone, linear RGB already theme-graded. Mirror of the hero's
 *  heroFallbackColour; cast dye hues match castColour targets. */
const NPC_FALLBACK: Record<string, { kurta: number; legs: number;
    head: number }> = {
  farmer:     { kurta: 0x6e7a3a, legs: 0xd8c8a8, head: 0xd97c2e },
  dadi:       { kurta: 0x7e2a30, legs: 0xcabfa8, head: 0xa83a5e },
  woman:      { kurta: 0x2e6e66, legs: 0xd8c8a8, head: 0x2e2a26 },
  postman:    { kurta: 0x7a7a52, legs: 0x8a7a5c, head: 0x4a3a2c },
  shopkeeper: { kurta: 0x6e2430, legs: 0xe0d0ae, head: 0x3a2e24 },
  hero:       { kurta: 0x3a4a7a, legs: 0xd8c8a8, head: 0xd97c2e },
};
export function npcFallbackColour(key: string, bone: string):
    [number, number, number] {
  const p = NPC_FALLBACK[key] ?? NPC_FALLBACK.farmer;
  const skin = /^(hand|index|middle|pinky|ring|thumb)_/.test(bone)
    || bone === 'neck_01';
  const hex = skin ? 0x9a6a4a
    : bone === 'Head' ? p.head
    : /^(thigh|calf|foot)_/.test(bone) ? p.legs
    : p.kurta;
  const c = themeGradeHex(hex);
  return [c.r, c.g, c.b];
}

/** Unify raw (unmerged) person materials in place: hero-cloth
 *  env/roughness response + white-risk fallback colour. Used on
 *  mergeSkinned's early-return paths so no person ever renders
 *  with stock GLB materials beside the hero. Returns fixes made. */
export function unifyPersonMaterials(model: THREE.Object3D,
    key: string): number {
  let fixes = 0;
  model.traverse(o => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
      const std = mat as THREE.MeshStandardMaterial;
      if (!std.isMeshStandardMaterial) continue;
      const r = THEME_RECIPE.cloth;
      if (std.envMapIntensity !== r.envMapIntensity) {
        std.envMapIntensity = r.envMapIntensity; fixes++;
      }
      if (std.roughness < .9) { std.roughness = r.roughness; fixes++; }
      const c = std.color;
      const hasVerts = !!m.geometry?.getAttribute?.('color');
      if (c && !std.map && !hasVerts
          && Math.min(c.r, c.g, c.b) >= .8) {
        const [fr, fg, fb] = npcFallbackColour(key, 'spine_02');
        c.setRGB(fr, fg, fb);
        std.userData.b1Fallback = true; // qa-hook: census white-fallback marker (assets censusPerson)
        fixes++;
      }
      std.needsUpdate = true;
    }
  });
  return fixes;
}
