// heroCloth.ts — Drive32 w56 hero cloth/kurta/pagdi quality.
// w07 proved the Drive27 cloth springs are DEAD CODE on the shipped
// hero.glb: CLOTH_BONES (SkirtFront/Back/Left/Right, ShawlTip,
// PagdiTail, Satchel) — none of those bones exist (25 nodes, 22
// joints, verified again w56). Kurta hem / pagdi tail / satchel are
// rigid-skinned, so the hero's cloth never moves relative to the
// body: the stiff, statue read Ratin keeps rejecting.
//
// Fix without touching the GLB (licence/credit in asset.extras and
// CREDITS.md stay byte-identical; no re-export, no reweight risk):
// per-vertex cloth weight baked at load from bind position + dominant
// joint (this module, pure), one spring (the Drive27 target law) in
// assets.ts updateCloth, displacement in the BalochHero material's
// vertex shader after skinning. Grounded by construction: weight is
// ZERO at waist, shoulders, face, hands, pajama legs and feet — only
// free cloth edges move (kurta hem, pagdi tail, left sleeve/shawl),
// max ~5cm at sprint trail, ~5mm breath flutter at idle. If a future
// GLB ships real cloth bones, they still run (assets.ts keeps both);
// set CLOTH_SHADER_MAX=0 there to hand over fully.
//
// Colour audit (w56, atlas sampled per-vertex by dominant joint,
// sRGB means + harness shots): kurta/pajama/sleeves cream
// .91/.80/.70 (the white-clip risk under sun: tint .84 still leaves
// ~.76 — the "totally white" read), dark shawl/vest over torso+left
// arm .20-.31 (folds crush), pagdi .45/.23/.11 (saffron, healthy),
// skin hands .77/.53/.41. One atlas
// material carries all of it, so clothColour() below (mirrored in
// the fragment shader, linear space) separates by colour band:
// cream cloth pulled down + warmed (never white), pagdi saturation
// kept, shawl darks lifted warm so weave/folds read, skin band
// untouched. Plus a procedural weave multiply (no new texture).
// Pure, three-free, DOM-free; unit-tested in heroCloth.test.ts.

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
/** Smooth 0 at a -> 1 at b (a>b allowed: descending ramp). */
export function ramp(x: number, a: number, b: number): number {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

/** Cloth sway weight 0..1 for one bind-pose vertex.
 *  joint = dominant skin joint name, y/z = bind metres (hero 1.72m,
 *  +z front, hem bottom y~.66, waist y~.98, pagdi y 1.50-1.72). */
export function clothWeight(joint: string, y: number, z: number): number {
  switch (joint) {
    case 'Hips': // kurta skirt/hem: pinned at waist, free at hem edge
      return ramp(y, .98, .66);
    case 'Spine': case 'Spine1': case 'Spine2': // kurta body lag only
      return .12 * ramp(y, 1.30, 1.00);
    case 'Head': // pagdi tail: back (z<0), lower wrap only; crown and
      // face stay rigid on the head (grounded, no helmet wobble)
      return .55 * ramp(z, -.01, -.10) * ramp(y, 1.66, 1.52)
        * ramp(y, 1.44, 1.52);
    case 'LeftArm': case 'LeftForeArm': // dark shawl/sleeve over left arm
      return .30 * ramp(y, 1.25, .95);
    default: // legs/feet/hands/right sleeve/neck: planted or gripped
      return 0;
  }
}

/** Spring target (rad, Drive27 law) from body motion. px = trail-back
 *  (+ when accelerating/speeding forward), pz = swing-left. */
export function clothTarget(speedFwd: number, accelFwd: number,
                            accelLat: number, yawRate: number,
                            breath: number): [number, number] {
  const max = .38;
  const tx = Math.max(-max, Math.min(max,
    accelFwd * .03 + speedFwd * .045)) + breath;
  const tz = Math.max(-max, Math.min(max,
    -accelLat * .03 - yawRate * .06));
  return [tx, tz];
}

/** One semi-implicit spring step, 2 substeps (Drive27 k/c for skirt).
 *  Returns [p, v]. Stable for dt<=1/30, settles ~1s, no overshoot
 *  beyond ~1.3x target (tested). */
export function clothStep(p: number, v: number, target: number,
                          dt: number): [number, number] {
  const k = 55, c = 10, d = Math.min(dt, 1 / 30);
  for (let i = 0; i < 2; i++) {
    const hh = d / 2;
    v += ((target - p) * k - v * c) * hh; p += v * hh;
  }
  return [p, v];
}

/** Hem displacement (m) for a spring angle: sin*lever, lever .14m
 *  (waist->hem). Sprint trail .38rad -> ~5.2cm; idle breath .005rad
 *  -> sub-mm (flutter term in shader carries idle life). */
export const CLOTH_LEVER = .14;
export const clothDisp = (angle: number) => Math.sin(angle) * CLOTH_LEVER;

/** Colour-band cloth grade, LINEAR rgb in/out (shader mirror in
 *  assets.ts — keep constants in sync; test pins the bands).
 *  Bands from the header audit converted to linear, after the
 *  Drive58 w05 tint (.72,.66,.58): cream pajama ~(.58,.40,.27),
 *  pagdi ~(.12,.030,.006), kurta ~(.024,.016,.013), skin
 *  ~(.40,.165,.086) must pass through (sat ~.79, cream gate shut). */
export function clothColour(r: number, g: number, b: number):
    [number, number, number] {
  const lum = .2126 * r + .7152 * g + .0722 * b;
  const sat = (Math.max(r, g, b) - Math.min(r, g, b))
    / Math.max(Math.max(r, g, b), 1e-4);
  // Cream cloth (pajama/right sleeve): high lum, low sat -> pull
  // down 30% and warm (blue down 40%) so sun 3.45 + ACES cannot
  // clip it to the pure-white kurta Ratin reported; it stays the
  // palest cloth, just not a white-out. Gate lowered with the
  // deeper tint (lum .42, not .52) or the pull never engages.
  const cream = ramp(lum, .22, .42) * ramp(sat, .68, .45);
  r *= 1 - .30 * cream; g *= 1 - .30 * cream; b *= 1 - .40 * cream;
  // Pagdi saffron: strongly red-dominant -> saturation + slight lift
  // so the recolour survives distance/fog instead of muddying.
  const pagdi = ramp(r, .05, .12) * ramp(g / Math.max(r, 1e-4), .45, .25);
  const pr = r * 1.12, pg = g * .92, pb = b * .80;
  r += (pr - r) * pagdi; g += (pg - g) * pagdi; b += (pb - b) * pagdi;
  // Kurta darks: warm shadow lift, strongest at black, gone by
  // mid-tone — folds/weave read instead of a black slab. Skin and
  // cream lum are far above the gate, untouched.
  const dark = ramp(lum, .10, .02);
  r += .014 * dark; g += .010 * dark; b += .007 * dark;
  return [r, g, b];
}

/** Drive58 w05 dead-atlas fallback, LINEAR rgb by dominant joint +
 *  bind y/z. When the BalochHero map cannot decode in the panel
 *  (blob:/CSP class), one flat fallback colour made skin, kurta
 *  and pagdi a single pale mass — Ratin's "pure white character".
 *  Baking these per-vertex keeps the identity readable with no
 *  texture at all: saffron pagdi, brown skin/beard, dark shawl
 *  kurta over cream sleeve/hem/pajama, dark jutti. No channel
 *  pair is near-white; cream is warm and sun-safe. */
export function heroFallbackColour(joint: string, y: number, z: number):
    [number, number, number] {
  const pagdi: [number, number, number] = [.42, .10, .012];
  const skin: [number, number, number] = [.34, .13, .058];
  const beard: [number, number, number] = [.035, .022, .014];
  const kurta: [number, number, number] = [.075, .045, .030];
  const cream: [number, number, number] = [.46, .34, .20];
  const pajama: [number, number, number] = [.52, .40, .25];
  const jutti: [number, number, number] = [.16, .07, .03];
  let c: [number, number, number];
  if (joint === 'Head') c = y >= 1.52 ? pagdi
    : (z > .02 && y < 1.46 ? beard : skin);
  else if (joint === 'Neck' || /Hand$/.test(joint)) c = skin;
  else if (/^Left(Arm|ForeArm|Shoulder)$/.test(joint)) c = kurta; // shawl side
  else if (/^Right(Arm|ForeArm|Shoulder)$/.test(joint)) c = cream;
  else if (/^Spine/.test(joint)) c = kurta;
  else if (joint === 'Hips') c = y >= .98 ? kurta : cream; // waist/hem
  else if (/UpLeg$|Leg$/.test(joint)) c = pajama;
  else if (/Foot$|ToeBase$/.test(joint)) c = jutti;
  else c = kurta;
  const shade = .88 + .12 * Math.max(0, Math.min(1, y / 1.7));
  return [c[0] * shade, c[1] * shade, c[2] * shade];
}

// ---- Drive37 X05: cloth realism pass -------------------------------------
// w56 proved cloth can move; it still read as ONE rigid sheet: a single
// sway vector translated hem + pagdi tail + shawl in lockstep, flutter
// was a constant-amplitude standing wave, seated vehicle speed trailed
// the kurta hem 5cm through the seat, the front panel never pressed to
// the legs, footfalls never kicked the hem, there was no wind, and the
// satchel (BrownLeather, x .18-.35, y .78-1.08 on hero.glb) was rigid
// against a swaying hem. X05: per-zone springs (the dead Drive27
// CLOTH_BONES k/c/max/wind table, finally live in the shader path),
// gait-coupled hem kick, ambient gusts, seated pinning, front-press /
// back-flare, travelling ripple with fold shading, hem dust, and a
// distance-faded weave (the 1400-cycle weave moires at range).
// Measured on shipped hero.glb (X05 probe): BalochHero 6448 verts,
// Hips hem y .66-1.04, Head/pagdi y 1.39-1.72 z -.17..10, LeftArm
// 807 verts (shawl) vs RightArm 94, satchel leather y .78-1.08.

export const CLOTH_ZONE = { hem: 0, pagdi: 1, shawl: 2, body: 3,
  satchel: 4 } as const;

/** Zone for a dominant joint (+ material for the leather satchel). */
export function clothZone(joint: string, mat = 'BalochHero'): number {
  if (mat === 'BrownLeather' || mat === 'DarkLeatherStrap')
    return CLOTH_ZONE.satchel;
  switch (joint) {
    case 'Hips': return CLOTH_ZONE.hem;
    case 'Head': return CLOTH_ZONE.pagdi;
    case 'LeftArm': case 'LeftForeArm': return CLOTH_ZONE.shawl;
    case 'Spine': case 'Spine1': case 'Spine2': return CLOTH_ZONE.body;
    default: return CLOTH_ZONE.body; // weight 0 there; zone inert
  }
}

/** Satchel/strap sway weight: bag bottom (y .78) swings a little on
 *  its strap, strap top (y 1.40) and torso crossing stay pinned.
 *  Leather is heavy: cap .30, spring below is stiff/quick. */
export function satchelWeight(y: number): number {
  return .30 * ramp(y, 1.06, .78);
}

/** Packed per-vertex cloth attribute [weight, zone, angle, front].
 *  angle = atan2(x, z): 0 front, +PI/2 his left, +-PI back — drives
 *  the travelling ripple phase. front = z/.15 clamped -1..1 — drives
 *  front-press/back-flare. Weight law unchanged from w56 for cloth;
 *  leather takes satchelWeight. */
export function clothPack(joint: string, x: number, y: number,
                          z: number, mat = 'BalochHero'):
    [number, number, number, number] {
  const zone = clothZone(joint, mat);
  const w = zone === CLOTH_ZONE.satchel
    ? satchelWeight(y) : clothWeight(joint, y, z);
  return [w, zone, Math.atan2(x, z),
    Math.max(-1, Math.min(1, z / .15))];
}

/** Per-zone spring law (Drive27 CLOTH_BONES table): shawl softest and
 *  trails most, pagdi tail light/quick, satchel heavy/small. lever =
 *  metres of displacement at 1 rad (hem .14 = w56 CLOTH_LEVER). */
export const ZONE_SPRING: Record<number,
    { k: number; c: number; max: number; wind: number; lever: number }> = {
  [CLOTH_ZONE.hem]:     { k: 55, c: 10, max: .38, wind: .8,  lever: .14 },
  [CLOTH_ZONE.pagdi]:   { k: 70, c: 11, max: .30, wind: .7,  lever: .10 },
  [CLOTH_ZONE.shawl]:   { k: 38, c: 8,  max: .50, wind: 1,   lever: .18 },
  [CLOTH_ZONE.body]:    { k: 55, c: 10, max: .38, wind: .5,  lever: .14 },
  [CLOTH_ZONE.satchel]: { k: 90, c: 14, max: .16, wind: .15, lever: .12 },
};

/** clothStep with explicit k/c (zone springs). Same integrator. */
export function clothStepK(p: number, v: number, target: number,
                           dt: number, k: number, c: number):
    [number, number] {
  const d = Math.min(dt, 1 / 30);
  for (let i = 0; i < 2; i++) {
    const hh = d / 2;
    v += ((target - p) * k - v * c) * hh; p += v * hh;
  }
  return [p, v];
}

/** Zone spring target: w56 law scaled by the zone's wind factor and
 *  clamped to its max. Breath only stirs light cloth (wind >= .7). */
export function clothTargetZone(zone: number, speedFwd: number,
    accelFwd: number, accelLat: number, yawRate: number,
    breath: number): [number, number] {
  const s = ZONE_SPRING[zone] ?? ZONE_SPRING[CLOTH_ZONE.hem];
  const tx = Math.max(-s.max, Math.min(s.max,
    accelFwd * .03 + speedFwd * .045 * s.wind))
    + (s.wind >= .7 ? breath : 0);
  const tz = Math.max(-s.max, Math.min(s.max,
    -accelLat * .03 - yawRate * .06 * s.wind));
  return [tx, tz];
}

/** Ambient gust 0..1, deterministic layered sines (~9s + ~23s +
 *  ~3.7s chop): calm spells and real gusts, never a metronome.
 *  Mean ~.45. Drives flutter amplitude + wind target offset. */
export function windGust(t: number): number {
  const g = .45 + .30 * Math.sin(t * .70)
    + .18 * Math.sin(t * .27 + 1.7) + .12 * Math.sin(t * 1.71 + .6);
  return clamp01(g);
}

/** Ambient wind target offset [dTx, dTz] (rad) for a zone: wind
 *  blows toward world (+.8, +.35) normalized (matches tree sway
 *  bias); cloth streams downwind, so a headwind (wind toward
 *  -forward) trails cloth back (+tx) and a wind toward his left
 *  swings it left (+tz). yaw: forward = (sin, cos), left =
 *  (cos, -sin) as in assets.ts updateCloth. Peak ~.05 rad at full
 *  gust on the shawl — visible at idle, lost under sprint trail. */
export function windTarget(zone: number, yaw: number, gust: number):
    [number, number] {
  const s = ZONE_SPRING[zone] ?? ZONE_SPRING[CLOTH_ZONE.hem];
  const wx = .92, wz = .40; // normalized-ish (.8,.35)
  const fwd = wx * Math.sin(yaw) + wz * Math.cos(yaw);
  const left = wx * Math.cos(yaw) - wz * Math.sin(yaw);
  const a = .055 * gust * s.wind;
  return [-a * fwd, a * left];
}

/** Gait-coupled hem kick [latM, liftM] from clip phase 0..1.
 *  Footfalls at phase ~0 and ~.5 (W01 probe: heel-strike ph ~0);
 *  each step shoves the hem sideways away from the planting leg
 *  and lifts it briefly — the cue that sells cloth over legs.
 *  Zero below .3 m/s (idle), full by walk 1.46, bounded at sprint. */
export function gaitKick(phase: number, speed: number):
    [number, number] {
  const amp = ramp(Math.abs(speed), .3, 1.46)
    * (1 + .5 * ramp(Math.abs(speed), 1.46, 4.6));
  const a = phase * Math.PI * 4; // two steps per cycle
  return [Math.sin(a) * .016 * amp,
    Math.max(0, Math.sin(a - .7)) ** 2 * .013 * amp];
}

/** Seated pin factor per zone at seat weight 0..1: kurta hem is
 *  trapped under thighs/on the seat (near-pinned), body mostly,
 *  satchel half (rests on hip/seat), shawl partly free, pagdi tail
 *  fully free — it streams in vehicle wind, which is correct. */
export function seatedPin(zone: number, seatW: number): number {
  const w = clamp01(seatW);
  switch (zone) {
    case CLOTH_ZONE.hem: return 1 - .88 * w;
    case CLOTH_ZONE.body: return 1 - .70 * w;
    case CLOTH_ZONE.satchel: return 1 - .50 * w;
    case CLOTH_ZONE.shawl: return 1 - .25 * w;
    default: return 1; // pagdi
  }
}

/** Front-press / back-flare multiplier on hem trail at speed:
 *  moving forward presses the front panel to the legs (x.55) and
 *  flares the back panel (x1.25); sides billow between. Shader
 *  mirror in assets.ts — keep constants in sync. */
export function frontPress(front: number, speedFwd: number): number {
  const s = ramp(speedFwd, .5, 3);
  return 1 - .45 * ramp(front, 0, 1) * s
           + .25 * ramp(-front, 0, 1) * s;
}

/** Travelling-ripple amplitude (m) by zone/speed/gust: hem ripples
 *  grow with speed, pagdi/shawl answer gusts even at idle, satchel
 *  (leather) never ripples. Caps keep silhouette honest. */
export function rippleAmp(zone: number, speed: number,
                          gust: number): number {
  const sp = Math.min(Math.abs(speed), 6);
  switch (zone) {
    case CLOTH_ZONE.hem: return .003 + .0028 * sp + .004 * gust;
    case CLOTH_ZONE.pagdi: return .002 + .0012 * sp + .005 * gust;
    case CLOTH_ZONE.shawl: return .003 + .0022 * sp + .007 * gust;
    case CLOTH_ZONE.body: return .001 + .0008 * sp;
    default: return 0; // satchel
  }
}

/** Hem dust 0..~.5: village dust on the lowest kurta edge only
 *  (zone hem, bind y .80 -> .66), warm tint in the fragment
 *  shader. Pagdi/shawl/body/leather stay clean. */
export function dustAmount(zone: number, y: number): number {
  return zone === CLOTH_ZONE.hem ? .5 * ramp(y, .80, .66) : 0;
}
