// Drive57 w05 — Haryana golden-hour light, one authored grade.
// Pure (no three import) so the guard test runs under strip-types;
// testLoop.ts builds sun/hemi/fog/env/sky from these values and
// main.ts lerps fog/exposure/sky-dawn from the same constants, so
// the day preset can never drift between the two files again (the
// old FOG_DAY in main.ts was a hand-mirror of testLoop's fog, and
// the sky shader's uDawn uniform was returned but never driven —
// dawn fog sat under a full day sky).
//
// What was wrong (Drive56): sun at 31 deg elevation (shadow only
// 1.66x object height, mid-afternoon not golden), pale green-cream
// fog starting at 115 m (no aerial perspective across the village,
// horizon hazed green), sky horizon band greener/darker than the
// fog colour so the ground edge seamed against it, sun glow too
// weak to read as a sun, env gradient azimuth-blind (paint/glass
// reflected the same sky on the sun side and the shade side), and
// hemi fill strong enough (.65) to flatten the shade side.
//
// The grade: sun lowered to ~23.5 deg on (nearly) the SAME azimuth
// — trees.ts bakes sun-side crown grading for the old azimuth, so
// azimuth moves <1 deg while shadows stretch to ~2.3x height.
// Warmer/deeper sun, cooler+weaker hemi sky with stronger warm
// ground bounce (shade goes blue-brown, not flat grey), warm dust
// fog pulled in to 85-340 m (village core <60 m untouched, fields
// and horizon tree line gain depth), sky horizon matched to the
// fog colour, a real forward-scatter sun glow + warm azimuth
// wedge, sun-side warm blob baked into the env equirect, and a
// 1/255 dither so the big sky gradient cannot band. Perf: same
// two lights, same one sky draw (380/16/8), same shadow map, no
// post pass, no new textures (env canvas is the existing 256x128).

export type RGB = readonly [number, number, number];

export const GOLDEN = {
  // Sun direction (target -> sun). Azimuth preserved from
  // (-58,40,32): atan2(z,x) moves 151.1 -> 150.6 deg.
  sunOffset: [-64, 32, 36] as const,
  sunColor: 0xffd2a0,        // deeper gold than 0xffe0b8 (B/R .63)
  sunIntensity: 3.45,        // was 3.2; exposure dip below pays
  hemiSky: 0x9fc3e8,         // cooler shade fill than 0xa9c9e2
  hemiGround: 0x9a7a4e,      // warm earth bounce, was 0x8a7a54
  hemiIntensity: 0.58,       // was .65: shade models, not flat
  fogColor: 0xdfd6ae,        // warm dust straw, was green 0xd6dfba
  fogNear: 85,               // was 115: depth starts past the core
  fogFar: 340,               // was 360: horizon fully dissolved
  background: 0xd9cf9f,      // fallback = horizon band, not blue
  exposure: 1.02,            // was 1.05: ACES highlight headroom
  envIntensity: 0.55,        // was 0.5 (materials cap at .55 too)
  // Dawn-fog preset (G key), lerped by main.ts fogK.
  dawnFogColor: 0xdfe3d2,    // paler/cooler than day dust
  dawnFogNear: 26,
  dawnFogFar: 145,
  dawnExposure: 0.98,
} as const;

/** Sky-dome palettes, display-space (raw ShaderMaterial bypasses
 *  tone mapping/colour space, so these land on screen as written).
 *  Day horizon matches the fog colour so the ground edge dissolves;
 *  dawn is the same sky paled toward milk-white. */
export const SKY_DAY = {
  horizon: [0.86, 0.82, 0.66] as RGB,   // ~= fog 0xdfd6ae
  mid: [0.52, 0.68, 0.84] as RGB,
  zenith: [0.22, 0.44, 0.72] as RGB,
  below: [0.55, 0.52, 0.38] as RGB,     // warm earth under horizon
  warmWedge: [0.98, 0.72, 0.42] as RGB, // sun-azimuth dust glow
  coolSide: [0.68, 0.76, 0.82] as RGB,  // anti-sun horizon
  haze: [0.88, 0.83, 0.65] as RGB,
  cirrus: [0.97, 0.95, 0.92] as RGB,
  sunGlow: [1.0, 0.66, 0.34] as RGB,
} as const;
export const SKY_DAWN = {
  horizon: [0.87, 0.87, 0.79] as RGB,
  mid: [0.68, 0.75, 0.82] as RGB,
  zenith: [0.55, 0.65, 0.76] as RGB,
  below: [0.62, 0.62, 0.52] as RGB,
  warmWedge: [0.94, 0.80, 0.60] as RGB,
  coolSide: [0.76, 0.81, 0.84] as RGB,
  haze: [0.88, 0.88, 0.80] as RGB,
  cirrus: [0.96, 0.96, 0.95] as RGB,
  sunGlow: [1.0, 0.78, 0.52] as RGB,
} as const;

/** Env-equirect gradient stops (canvas, sRGB): zenith -> horizon
 *  dust -> earth. The sun blob is drawn on top at envSunUv(). */
export const ENV_STOPS = [
  [0, '#4a76b0'], [0.42, '#9db8c4'], [0.5, '#e3d3a4'],
  [0.56, '#c9b183'], [1, '#7a5c38'],
] as const;

const DEG = 180 / Math.PI;
export function sunElevationDeg(o: readonly number[] = GOLDEN.sunOffset) {
  return Math.atan2(o[1], Math.hypot(o[0], o[2])) * DEG;
}
export function sunAzimuthDeg(o: readonly number[] = GOLDEN.sunOffset) {
  return Math.atan2(o[2], o[0]) * DEG;
}
/** Shadow length per metre of object height at this elevation. */
export function shadowLengthFactor(o: readonly number[] = GOLDEN.sunOffset) {
  return Math.hypot(o[0], o[2]) / o[1];
}
/** Linear fog factor (three Fog) at a distance. */
export function fogFactorAt(distM: number, near = GOLDEN.fogNear,
    far = GOLDEN.fogFar) {
  return Math.min(1, Math.max(0, (distM - near) / (far - near)));
}
/** Where the sun sits in the env equirect canvas, [u, vFromTop].
 *  Mirrors three's equirectUv: u = atan2(z,x)/2pi + .5,
 *  v = asin(y/|o|)/pi + .5 measured from the bottom. */
export function envSunUv(o: readonly number[] = GOLDEN.sunOffset) {
  const len = Math.hypot(o[0], o[1], o[2]);
  return [
    Math.atan2(o[2], o[0]) / (2 * Math.PI) + 0.5,
    1 - (Math.asin(o[1] / len) / Math.PI + 0.5),
  ] as const;
}
export const hexRgb = (hex: number): RGB =>
  [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
export const luminance = (c: RGB) =>
  0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
export const saturation = (c: RGB) =>
  Math.max(...c) - Math.min(...c);
/** GLSL vec3 literal for a palette colour (3 dp, always dotted). */
export const glslVec3 = (c: RGB) =>
  `vec3(${c.map(v => v.toFixed(3)).join(',')})`;
