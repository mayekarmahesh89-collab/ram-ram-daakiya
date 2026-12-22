// Drive57 w05 golden-hour guards: the grade must stay golden
// (low sun, long shadows, warm dust fog, fog-matched horizon,
// cool shade) and perf-safe (same two lights, same sky draw, same
// shadow map, no post pass), and the wiring must stay single-
// sourced (main.ts fog/exposure/uDawn from goldenLight.ts, never
// a hand-mirror again).
// Run: node --experimental-strip-types src/world/goldenLight.test.ts
// @ts-ignore node builtin in test
import { readFileSync } from 'node:fs';
// @ts-ignore node builtin in test
import { dirname, join } from 'node:path';
// @ts-ignore node builtin in test
import { fileURLToPath } from 'node:url';
import { GOLDEN, SKY_DAY, SKY_DAWN, ENV_STOPS, sunElevationDeg,
  sunAzimuthDeg, shadowLengthFactor, fogFactorAt, envSunUv,
  hexRgb, luminance, saturation, glslVec3 } from './goldenLight.ts';

let pass = 0;
const check = (cond: boolean, m: string) => {
  if (!cond) throw new Error(m); pass++;
};
const near = (a: number, b: number, tol: number, m: string) =>
  check(Math.abs(a - b) <= tol, `${m}: ${a} vs ${b} +- ${tol}`);

// --- Sun geometry: golden elevation, baked-grading azimuth kept ---
const elev = sunElevationDeg();
check(elev > 20 && elev < 26, `sun elevation ${elev} not golden-hour`);
near(elev, 23.5, 0.6, 'sun elevation');
check(sunElevationDeg([-58, 40, 32]) > elev + 5,
  'sun not actually lowered vs Drive56');
near(sunAzimuthDeg(), sunAzimuthDeg([-58, 40, 32]), 1.5,
  'azimuth moved: trees.ts baked sun-side grading would misalign');
const shLen = shadowLengthFactor();
check(shLen > 2.1 && shLen < 2.6, `shadow length factor ${shLen}`);
check(shLen > shadowLengthFactor([-58, 40, 32]) * 1.3,
  'shadows not >=30% longer than Drive56');

// --- Colour grade relationships ---
const sun = hexRgb(GOLDEN.sunColor), hemiSky = hexRgb(GOLDEN.hemiSky);
const hemiGnd = hexRgb(GOLDEN.hemiGround), fog = hexRgb(GOLDEN.fogColor);
check(sun[0] > sun[1] && sun[1] > sun[2], 'sun not warm-ordered R>G>B');
check(sun[2] / sun[0] < 0.68, 'sun not deep gold (B/R too high)');
check(hemiSky[2] > hemiSky[0], 'hemi sky fill not cool (shade contrast)');
check(hemiGnd[0] > hemiGnd[2], 'hemi ground bounce not warm earth');
check(fog[0] >= fog[1] && fog[1] > fog[2], 'fog not warm dust ordered');
check(saturation(fog) < 0.25, 'fog oversaturated (sand wash risk)');
check(GOLDEN.sunIntensity > 3.2 && GOLDEN.sunIntensity <= 3.6,
  'sun intensity outside authored band');
check(GOLDEN.hemiIntensity < 0.65 && GOLDEN.hemiIntensity >= 0.5,
  'hemi fill must model shade, not flatten or crush it');
check(GOLDEN.exposure < 1.05 && GOLDEN.exposure >= 0.98,
  'exposure must dip to pay for the stronger sun');

// --- Fog: core clear, depth across fields, horizon dissolved ---
check(fogFactorAt(60) === 0, 'village core (<60m) must stay unfogged');
check(fogFactorAt(90) > 0 && fogFactorAt(90) < 0.05,
  'house LOD swap at 90-120m should sit in first haze, not clear air');
const f120 = fogFactorAt(120), f180 = fogFactorAt(180), f280 = fogFactorAt(280);
check(f120 > 0.08 && f120 < 0.2, `fog@120m ${f120}`);
check(f180 > 0.3 && f180 < 0.45, `fog@180m ${f180}`);
check(f280 > 0.7, `ground edge 280m only ${f280} fogged`);
check(fogFactorAt(340) === 1 && fogFactorAt(450) === 1, 'far fog not total');
check(GOLDEN.dawnFogNear < GOLDEN.fogNear
  && GOLDEN.dawnExposure < GOLDEN.exposure, 'dawn preset not paler/closer');

// --- Sky palette: horizon dissolves into fog, zenith deep blue ---
for (let i = 0; i < 3; i++)
  near(SKY_DAY.horizon[i], fog[i], 0.06, `sky horizon ch${i} vs fog`);
check(SKY_DAY.zenith[2] > SKY_DAY.zenith[0] + 0.3, 'zenith not deep blue');
check(luminance(SKY_DAY.zenith) < luminance(SKY_DAY.horizon) - 0.25,
  'no horizon-to-zenith luminance falloff');
check(SKY_DAY.warmWedge[0] > SKY_DAY.warmWedge[2] + 0.4,
  'sun wedge not warm');
check(SKY_DAY.coolSide[2] > SKY_DAY.coolSide[0], 'anti-sun side not cool');
check(saturation(SKY_DAWN.zenith) < saturation(SKY_DAY.zenith),
  'dawn sky not paler than day');
check(luminance(SKY_DAWN.horizon) >= luminance(SKY_DAY.horizon),
  'dawn horizon darker than day (dhundh should pale)');
for (const pal of [SKY_DAY, SKY_DAWN])
  for (const c of Object.values(pal))
    check(c.every(v => v >= 0 && v <= 1), 'palette channel out of range');

// --- Env sun blob placement (three equirectUv mirror) ---
const [su, sv] = envSunUv();
check(su > 0.85 && su < 0.97, `env sun u ${su} (west-northwest sun)`);
check(sv > 0.3 && sv < 0.45, `env sun v ${sv} (above horizon line)`);
check(ENV_STOPS[0][0] === 0 && ENV_STOPS[ENV_STOPS.length - 1][0] === 1,
  'env stops must span the equirect');
check(glslVec3([0.86, 0.82, 0.66]) === 'vec3(0.860,0.820,0.660)',
  'glslVec3 format');

// --- Wiring / perf guards (source census) ---
const here = dirname(fileURLToPath(import.meta.url));
const world = readFileSync(join(here, 'testLoop.ts'), 'utf8');
const main = readFileSync(join(here, '..', 'main.ts'), 'utf8');
const count = (s: string, sub: string) => s.split(sub).length - 1;
check(count(world, 'new THREE.DirectionalLight') === 1,
  'exactly one directional sun (perf)');
check(count(world, 'new THREE.HemisphereLight') === 1,
  'exactly one hemisphere fill (perf)');
check(count(world, 'new THREE.PointLight') === 2
  && !/new THREE\.(SpotLight|RectAreaLight)/.test(world),
  'light count grew past sun+hemi+2 authored lamps (perf)');
check(world.includes('new THREE.SphereGeometry(380, 16, 8)'),
  'sky dome tessellation grew (perf)');
check(world.includes('GOLDEN.fogColor') && world.includes('GOLDEN.sunColor')
  && world.includes('envSunUv()'), 'testLoop not single-sourced');
check(!world.includes('0xd6dfba') && !main.includes('0xd6dfba'),
  'old green fog hex still present');
check(main.includes('skyMat.uniforms.uDawn.value = fogK'),
  'uDawn not driven by fogK (dead uniform regression)');
check(main.includes('GOLDEN.fogNear') && main.includes('GOLDEN.exposure'),
  'main fog/exposure not single-sourced');
check(world.includes('pow(s, 800.0)') && world.includes('/ 255.0'),
  'sun core / dither missing from sky shader');
check(!/EffectComposer|UnrealBloom|ShaderPass/.test(world + main),
  'post pass added (perf budget)');

console.log(`goldenLight: PASS (${pass} checks, elev ${elev.toFixed(1)}deg, `
  + `shadow x${shLen.toFixed(2)}, fog@120/180/280m `
  + `${f120.toFixed(2)}/${f180.toFixed(2)}/${f280.toFixed(2)})`);
