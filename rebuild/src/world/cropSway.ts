// cropSway.ts — Drive63 lane11 + Drive66 lane09 + Drive67 lane09 + Drive68 lane09:
// crop wind sway + disturbance wake. Drive67 audit fix: the ONLY
// disturbance source was the player (one actor uniform + one wake
// lane), so an unridden horse / buffalo / goat / dog / NPC crossing
// a sarson field parted and shook exactly nothing — Ratin's "crops
// shake with horse passing" held only while riding it. The wake ring
// now has a reserved ambient lane (6 of 30 stamps; the player's 24
// and its 4.8 s span are untouched) and the shader takes a second
// live actor uniform for the nearest ambient body in crop, so a
// standing/grazing horse parts plants and a fleeing one shakes them
// and leaves a spring wake. Drive66 audit fixes (measured):
//   9. Live actor was a CIRCLE at the centre: a truck (footprint
//      half 2.1 m, nose ~3.2 m) had plants passing unparted through
//      cab/tail (dist 3.0 > radius 1.9 at standstill), same for the
//      horse's head/tail. Actor is now a capsule along heading
//      (uCropActorDir); halfLen 0 degrades to the old circle.
//  10. Crop dust never fired in crop: main emitted only on 'grass',
//      forward-thrown at fixed strength .5 — horse/foot through
//      sarson raised nothing. cropDustRate/Strength now cover
//      'crop' (pollen/straw) per mode+speed, spawned behind actor.
//  11. Plants sat outside the rusty theme: envMapIntensity default
//      1.0 (main caps .55, hero cloth .10), saturated #f7dc5a
//      flowers, instance tint brightening to 1.08. Palette/tint
//      below are dusty ochre/olive, tint never exceeds 1; testLoop
//      applies THEME_RECIPE.fodder env/roughness to plant mats.
//  12. Drive70: scrub grass tufts (testLoop, cap 1400, shoulders/
//      bunds/open grass — where tyres/hooves/feet actually pass)
//      had NO sway shader at all (statue-still beside swaying
//      crops, live actor passed through unparted) and sat outside
//      the theme: tones to [1.05,.92,.58] x k<=1.18 x tip
//      [.78,.82,.48] = tip albedo to .97/.89/.33, env default 1.0
//      capped .55 (6.9x fodder .08). Tufts now share this shader
//      (CROP_AMP_TUFT, uv.y root->tip) + TUFT_* dusty palette;
//      main stamps the wake on grass too so the trail recovers.
// Drive66 audit fixes (measured, see lane report):
//   5. Gust components advected at 15.6 / 13.5 m/s, the 1.71 rad/s
//      chop had NO spatial phase (whole field pulsed in lockstep)
//      and the per-plant flutter phase travelled UPWIND at 3.3 m/s.
//      All components now advect downwind at one 6 m/s breeze.
//   6. Actor radius was speed-blind (vehicle 1.9 m at 0 and at
//      30 m/s; strength saturated at 10 m/s). Radius + strength now
//      grow with speed: horse 1.8->2.7 m, vehicle 1.9->3.2 m.
//   7. Wake ring recycled stamps still at 41-69% amplitude (16
//      stamps spanned only 0.7-1.6 s of travel vs tau 1.8 s), so
//      plants behind popped upright. Ring is 24 and spacing is
//      speed-aware: the ring spans ~4.8 s at any speed.
//   8. Recovery was a monotone exponential — no spring. Wake amp is
//      now a damped spring (1.05 Hz, small overshoot past upright)
//      over a slow trample tail; shake pushes along the parting
//      direction instead of a fixed world diagonal, and the push
//      fades at the actor centre (dip, not a sideways singularity).
//
// Ratin: crops shake with wind / horse / driving. Drive60 w04 shipped
// the first cut inline in testLoop's plant shader: a fixed-direction
// gust bend plus ONE live actor uniform that parted/shook plants
// around the player. Verified gaps this module closes:
//   1. No wake: plants snapped upright the frame the actor left.
//      Now a capped ring of disturbance stamps trails the actor and
//      decays over seconds (tau 1.8 s, ~11% left at 4 s, gone ~6.3 s).
// Drive65 laneG: that decay was unreachable at speed — fixed stamp
// spacing (.72 m horse / .76 m vehicle) made the 16-stamp ring span
// only .69 s at gallop (16.7 m/s) / .61 s at 20 m/s driving, so
// stamps were recycled at amp .68-.71 and the trail snapped shut
// ~12 m behind instead of settling. Spacing now grows with speed
// (wakeSpacing) so the ring spans ~tau wherever continuity allows.
//   2. Strength floor .35 at standstill shook plants forever around a
//      stationary player. Now standing only parts (body displacement);
//      shake is gated on total influence, so it needs real motion.
//   3. Wind blew toward (+.88, -.47) while heroCloth/trees use
//      (+.92, +.40) — crops leaned against the cloth. One direction.
//   4. smoothstep(radius, 0.0, d) is GLSL-undefined (edge0 > edge1);
//      written as 1.0 - smoothstep(0.0, radius, d) everywhere.
//
// Perf contract (tested): plants stay one InstancedMesh per crop type
// (testLoop compaction, <90 m); sway is vertex-shader only; the wake
// is WAKE_MAX vec4 uniforms, CPU update is O(WAKE_MAX) writes into
// preallocated objects — no per-frame allocation anywhere here.
// This module is pure (no THREE): CPU mirrors below are the exact
// formulas cropSwayGlsl() emits, so tests measure what renders.

/** Wind blows toward world (+x, +z); matches heroCloth windTarget. */
export const CROP_WIND_X = .92;
export const CROP_WIND_Z = .40;
/** Tip bend at full gust (m), uv.y = 1. Drive60 amplitudes kept. */
export const CROP_AMP_SARSON = .14;
export const CROP_AMP_STUBBLE = .11;
/** Scrub tuft tip bend (m): blades .5-.64 m, shorter/stiffer than sarson. */
export const CROP_AMP_TUFT = .045;
/** Wake ring cap: shader loop bound + uniform array size.
 *  Drive67: 24 player stamps (Drive66 law, unchanged) + 6 reserved
 *  ambient stamps (unridden animals / NPCs). Partitioned, so an
 *  ambient trail can never recycle the player's, or vice versa.
 *  Cost: +6 loop iterations/vertex; plants are 12 verts and
 *  compaction submits only <90 m instances (testLoop), so the worst
 *  case is ~11k plants x 12 x 30 = 4.0M trivial vertex iterations
 *  vs 3.2M before — fragment alpha-cards dominate by far. */
export const WAKE_PLAYER_MAX = 24;
export const WAKE_AMBIENT_MAX = 6;
export const WAKE_MAX = WAKE_PLAYER_MAX + WAKE_AMBIENT_MAX;
/** Trample-tail decay (s) under the recovery spring (wakeAmpAt). */
export const WAKE_TAU_S = 2.4;
/** Recovery spring: stalk oscillation ~1.05 Hz, envelope tau .55 s,
 *  carrying 70% of the stamp; the other 30% is the slow tail. */
export const WAKE_SPRING_RAD_S = 6.6;
export const WAKE_SPRING_TAU_S = .55;
export const WAKE_SPRING_SHARE = .7;
/** Below this a stamp is dead (written as 0, shader skips it). */
export const WAKE_CUTOFF = .03; // dead by ~6.3 s at amp 1
/** Parting push (m at uv.y = 1) and trample dip at influence 1. */
export const CROP_PART_M = .22;
export const CROP_DIP_M = .09;
/** Shake amplitude (m) at full influence; gated, see cropShake. */
export const CROP_SHAKE_M = .065; // along push dir (was diagonal)
/** Total influence cap (live actor + overlapping wake stamps). */
export const CROP_INFLUENCE_CAP = 1.15;

const clamp01 = (v: number) => v < 0 ? 0 : v > 1 ? 1 : v;
const smooth01 = (t: number) => { const c = clamp01(t);
  return c * c * (3 - 2 * c); };

/** Ambient gust 0..1 at a plant: heroCloth windGust's layered sines
 *  (~9 s + ~23 s + ~3.7 s chop, mean ~.45) made spatial. Every
 *  component advects downwind at the same 6 m/s breeze
 *  (k = omega / 6: wavelengths 54 / 140 / 22 m), so gust fronts
 *  visibly sweep the field; a slight crosswind phase on the chop
 *  breaks the fronts into patches instead of straight bands. */
export const CROP_WIND_SPEED = 6; // m/s, gust-front advection
export function cropGust(t: number, x: number, z: number): number {
  const along = CROP_WIND_X * x + CROP_WIND_Z * z; // downwind metres
  const cross = -CROP_WIND_Z * x + CROP_WIND_X * z;
  return clamp01(.45 + .30 * Math.sin(t * .70 - along * .117)
    + .18 * Math.sin(t * .27 + 1.7 - along * .045)
    + .12 * Math.sin(t * 1.71 + .6 - along * .285 + cross * .06));
}

/** Wind bend offset [dx, dz] (m) for one plant vertex. Root pinned
 *  (uv.y = 0 -> 0), quadratic up the stalk; never zero or reversed
 *  (calm floor .25 * .5 of amp) so the field is never statue-still,
 *  capped at amp so tips never fold flat. Mirrors the GLSL. */
export function cropWindBend(t: number, x: number, z: number,
    amp: number, uvY: number): [number, number] {
  // Flutter (0.25 Hz, +-25%): phase advects downwind at 6 m/s like
  // the gust (k_along = 1.6/6) with crosswind variation per plant;
  // the old x*.35+z*.41 phase travelled upwind at 3.3 m/s.
  const along = CROP_WIND_X * x + CROP_WIND_Z * z;
  const cross = -CROP_WIND_Z * x + CROP_WIND_X * z;
  const bend = amp * uvY * uvY * (.25 + .75 * cropGust(t, x, z))
    * (.75 + .25 * Math.sin(t * 1.6 - along * .267 + cross * .30));
  return [bend * CROP_WIND_X, bend * CROP_WIND_Z];
}

export type CropActorMode = 'foot' | 'horse' | 'vehicle';

/** Parting radius (m) around the actor centre, growing with speed:
 *  a galloping horse / fast vehicle throws a wider bow wave of
 *  disturbed crop than a standing one. Standstill radii are the
 *  body footprints (vehicle 1.9 reaches past the ~1.8 m tyre line);
 *  full radius at sprint 4.5 / gallop 12 / 18 m/s driving. */
export function cropActorRadius(mode: CropActorMode,
    speed = 0): number {
  const s = Math.abs(speed);
  if (mode === 'foot') return .8 + .25 * clamp01(s / 4.5);
  if (mode === 'horse') return 1.8 + .9 * clamp01(s / 12);
  return 1.9 + 1.3 * clamp01(s / 18);
}

/** Influence strength 0..1: body displacement at standstill (plants
 *  part around legs / horse barrel / vehicle body) rising with speed
 *  to full shake at sprint / gallop / fast field driving. */
export function cropActorStrength(mode: CropActorMode,
    speed: number): number {
  const s = Math.abs(speed);
  if (mode === 'foot') return .30 + .70 * clamp01(s / 4.5);
  if (mode === 'horse') return .45 + .55 * clamp01(s / 11);
  return .50 + .50 * clamp01(s / 15);
}

/** Ambient (non-player) bodies that disturb crops, Drive67.
 *  'stock' = buffalo/cow, 'small' = goat/dog, 'foot' = NPC person.
 *  Horse reuses the player-horse profile exactly (same barrel, same
 *  bow wave ridden or not). Stock is a touch narrower/slower to
 *  full shake (they amble, flee=0 in animals SPEC); small stock is
 *  below the sarson canopy (goat .76 m / dog .56 m vs ~1.0 m
 *  plants), so it parts a narrow slot and never reaches full shake
 *  strength — a dog threading sarson rattles stems, it does not
 *  flatten a swathe like a galloping horse. */
export type CropAmbientKind = 'horse' | 'stock' | 'small' | 'foot';
export function cropAmbientRadius(kind: CropAmbientKind,
    speed = 0): number {
  const s = Math.abs(speed);
  if (kind === 'horse') return cropActorRadius('horse', s);
  if (kind === 'foot') return cropActorRadius('foot', s);
  if (kind === 'stock') return 1.5 + .6 * clamp01(s / 6);
  return .55 + .3 * clamp01(s / 4.5);
}
export function cropAmbientStrength(kind: CropAmbientKind,
    speed: number): number {
  const s = Math.abs(speed);
  if (kind === 'horse') return cropActorStrength('horse', s);
  if (kind === 'foot') return cropActorStrength('foot', s);
  if (kind === 'stock') return .45 + .45 * clamp01(s / 5);
  return .25 + .45 * clamp01(s / 4.5);
}

/** Capsule half-length (m) of the live actor along heading.
 *  Foot is a point; horse barrel+neck ~2.1 m; vehicle takes the
 *  collision footprint half (main FOOTPRINT: cycle .45 .. truck
 *  2.1) so parting covers the body the player sees, not just its
 *  centre. Wake stamps stay circles — the trail already traces
 *  the body's path. */
export function cropActorHalfLen(mode: CropActorMode,
    footprintHalf = 0): number {
  if (mode === 'foot') return 0;
  if (mode === 'horse') return 1.05;
  return Math.max(0, Math.min(2.4, footprintHalf));
}

/** Distance + push direction from the actor capsule segment to a
 *  plant: closest point on [centre-halfLen, centre+halfLen] along
 *  (dirX, dirZ). CPU mirror of the GLSL capsule; halfLen 0 is the
 *  old circle. Returns [dist, pushX, pushZ] (push unnormalised). */
export function cropCapsule(px: number, pz: number, ax: number,
    az: number, dirX: number, dirZ: number,
    halfLen: number): [number, number, number] {
  let dx = px - ax, dz = pz - az;
  const proj = Math.max(-halfLen,
    Math.min(halfLen, dx * dirX + dz * dirZ));
  dx -= dirX * proj; dz -= dirZ * proj;
  return [Math.hypot(dx, dz), dx, dz];
}

/** Live-actor influence at a plant (capsule falloff x strength);
 *  CPU mirror of the shader's cakA term. */
export function cropActorInfluence(px: number, pz: number,
    ax: number, az: number, dirX: number, dirZ: number,
    halfLen: number, radius: number, strength: number): number {
  const [d] = cropCapsule(px, pz, ax, az, dirX, dirZ, halfLen);
  return strength * (1 - smooth01(d / radius));
}

/** Dust emission rate (particles/s) for moving through crop/grass.
 *  'crop' is pollen/straw shaken off the plants (main colours it
 *  ochre): walking raises none, sprint a little, gallop/fast
 *  driving a real plume — capped so the shared 700 pool keeps
 *  room for tyre dust (vehicle crop also roosts from the tyres).
 *  'grass' keeps the Drive60 rate verbatim. Other surfaces: 0. */
export function cropDustRate(kind: string, mode: CropActorMode,
    speed: number): number {
  const s = Math.abs(speed);
  if (kind === 'grass') return s > 2 ? Math.min(26, 4 + s * 1.6) : 0;
  if (kind !== 'crop') return 0;
  if (mode === 'foot') return s > 2.5 ? Math.min(6, (s - 2.5) * 3) : 0;
  if (mode === 'horse') return s > 1.5
    ? Math.min(24, 3 + (s - 1.5) * 1.9) : 0;
  return s > 2 ? Math.min(30, 4 + (s - 2) * 1.7) : 0;
}

/** Dust puff strength 0..1 (size/rise in main spawnDust), growing
 *  with speed per mode instead of the old fixed .5. */
export function cropDustStrength(mode: CropActorMode,
    speed: number): number {
  const s = Math.abs(speed);
  if (mode === 'foot') return .3;
  if (mode === 'horse') return .35 + .45 * clamp01(s / 12);
  return .4 + .6 * clamp01(s / 15);
}

/** Rusty-theme crop palette (Drive68): dusty ochre sarson flowers
 *  and olive-brown stems in the hero/NPC/animal family (theme.ts
 *  grade: desaturate + warm + cap), replacing saturated #f7dc5a /
 *  #6d8438 toy greens. Field-plane speckle shares `flowers` so
 *  plants and field read as one crop at distance. */
export const CROP_PALETTE = {
  sarsonStem: '#5a6230', wheatStem: '#9a7c46',
  wheatHead: '#c8a75a', leaf: '#66713a',
  flowers: ['#c99a3a', '#b8892f', '#d3ac52'],
} as const;

/** Per-instance plant tint for hash k in [0,1): warm rusty range,
 *  every channel <= 1 (old tint brightened to 1.08/1.04 and pushed
 *  blue .92, lifting plants out of the dusty grade). */
export function cropInstanceTint(k: number): [number, number, number] {
  const c = clamp01(k);
  return [.84 + .14 * c, .86 + .10 * c, .66 + .16 * c];
}

/** Rusty-theme scrub tufts (Drive70): dusty olive/straw instance
 *  tones + blade root->tip gradient, in the crop/grass-tex family
 *  (#75834c ground, CROP_PALETTE leaf). Old tones reached
 *  [1.05,.92,.58] with k to 1.18 and tip [.78,.82,.48] — effective
 *  tip albedo .97/.89/.33, near-white lime beside dusty crops.
 *  Now every tone channel <= .78, spread <= .34, and
 *  grassTuftTint caps the instance factor at 1.02, so worst tip
 *  albedo is .78*1.02*.64 = .51 — lit olive, never clipping. */
export const TUFT_TONES: readonly (readonly [number, number, number])[] = [
  [.52, .58, .34], [.72, .64, .40], [.44, .52, .32],
  [.78, .68, .44], [.58, .60, .36],
];
export const TUFT_ROOT: readonly [number, number, number] = [.26, .30, .18];
export const TUFT_TIP: readonly [number, number, number] = [.62, .64, .40];
/** Instance tint for tone index + hash k in [0,1): factor .84-1.02
 *  (old .82-1.18 brightened past the grade). Index wraps safely. */
export function grassTuftTint(toneIdx: number, k: number):
    [number, number, number] {
  const tone = TUFT_TONES[((toneIdx % TUFT_TONES.length)
    + TUFT_TONES.length) % TUFT_TONES.length];
  const f = .84 + .18 * clamp01(k);
  return [tone[0] * f, tone[1] * f, tone[2] * f];
}

/** Shake gate: 0 at standing/walking influence, full at 1. A still
 *  player parts plants silently; only real disturbance rattles them.
 *  Wake stamps decay through this gate, so the shake dies before
 *  the parting does — recovery reads as settle, then straighten. */
/** Drive68 lane03: airborne actor wash. A horse jumping OVER
 *  sarson was trampling it at full strength (live actor + wake
 *  stamps all through the arc). Live parting scales down with
 *  hoof height (wash only, floor .25); wake stamps are the
 *  caller's to suppress until touchdown. */
export function cropAirScale(hoofY: number): number {
  return hoofY <= 0 ? 1 : Math.max(.25, 1 - hoofY * .55);
}

export function cropShake(influence: number): number {
  return smooth01((influence - .5) / .5)
    * Math.min(influence, CROP_INFLUENCE_CAP);
}

/** Min metres between wake stamps. Floor keeps crawl stamp-free
 *  (~7 m trail on foot); above it spacing grows with speed so the
 *  WAKE_MAX ring spans ~WAKE_TAU_S of travel (oldest stamp then
 *  recycles at amp ~e^-1, not .7) — gallop trail 11.5 -> 28.8 m,
 *  10 m/s driving 12.2 -> 18 m. Capped at radius: at spacing =
 *  radius the midpoint between stamps still sums both falloffs
 *  (2 x .5) to full amp, so the trail never turns dotted. */
export function wakeSpacing(radius: number, speed = 0,
    ring = WAKE_PLAYER_MAX): number {
  // Drive66 lane09: span ~4.8s (spring+tail), cap 1.25 radius.
  // Drive67: `ring` is the caller's lane size — the ambient lane's
  // 6 stamps space wider (capped at 1.25r, so a fleeing horse's
  // trail is ~18 m / ~2.8 s and recycles at amp ~.09, a faint pop
  // on a secondary trail) instead of stealing player stamps.
  const want = Math.abs(speed) * 4.8 / ring;
  return Math.min(radius * 1.25, Math.max(.45, radius * .4, want));
}

/** Stamp amplitude at an age (s). Exact shader-side value: CPU
 *  writes this into the uniform each frame, shader just reads .w. */
export function cropPushWeight(dist: number): number {
  return smooth01(dist / .35);
}

/** Stamp amplitude: recovery spring + trample tail (Drive66 lane09).
 *  Cutoff on envelope so zero-crossing does not kill the stamp. */
export function wakeAmpAt(amp0: number, ageS: number): number {
  if (ageS < 0) return amp0;
  const spring = WAKE_SPRING_SHARE
    * Math.exp(-ageS / WAKE_SPRING_TAU_S);
  const tail = (1 - WAKE_SPRING_SHARE)
    * Math.exp(-ageS / WAKE_TAU_S);
  if (amp0 * (spring + tail) < WAKE_CUTOFF) return 0;
  return amp0 * (spring * Math.cos(WAKE_SPRING_RAD_S * ageS) + tail);
}

export interface WakeUniform { x: number; y: number; z: number; w: number }

/** Disturbance wake: preallocated ring of stamps. stamp() and
 *  update() allocate nothing; update writes into caller-owned
 *  uniform objects (THREE.Vector4 in testLoop) in place. */
export class CropWake {
  private readonly sx = new Float32Array(WAKE_MAX);
  private readonly sz = new Float32Array(WAKE_MAX);
  private readonly sr = new Float32Array(WAKE_MAX);
  private readonly samp = new Float32Array(WAKE_MAX);
  private readonly sbirth = new Float64Array(WAKE_MAX);
  private head = 0; // player lane [0, WAKE_PLAYER_MAX)
  private ahead = 0; // ambient lane offset [0, WAKE_AMBIENT_MAX)
  private lastX = 1e9; private lastZ = 1e9;
  /** Stamps alive at the last update() (perf/test readout). */
  active = 0;

  /** Drop a stamp if the actor moved far enough from the last one.
   *  Returns whether a stamp was written. Oldest stamp in the lane
   *  is recycled once it is full — trails are capped, never grow,
   *  and the lanes cannot evict each other (Drive67).
   *  Ambient stamps are caller-gated: several animals share the
   *  lane, so a single last-position spacing check would either
   *  block a second animal or pass every frame; the caller tracks
   *  each body's last stamp position against wakeSpacing(r, v, 6)
   *  and only calls when due. */
  stamp(x: number, z: number, radius: number, strength: number,
      now: number, speed = 0,
      lane: 'player' | 'ambient' = 'player'): boolean {
    let i: number;
    if (lane === 'ambient') {
      i = WAKE_PLAYER_MAX + this.ahead;
      this.ahead = (this.ahead + 1) % WAKE_AMBIENT_MAX;
    } else {
      const dx = x - this.lastX, dz = z - this.lastZ;
      const sp = wakeSpacing(radius, speed);
      if (dx * dx + dz * dz < sp * sp) return false;
      i = this.head; this.head = (this.head + 1) % WAKE_PLAYER_MAX;
      this.lastX = x; this.lastZ = z;
    }
    this.sx[i] = x; this.sz[i] = z; this.sr[i] = radius;
    this.samp[i] = clamp01(strength); this.sbirth[i] = now;
    return true;
  }

  /** Write x, z, radius, decayed amp into out[0..WAKE_MAX). */
  update(now: number, out: WakeUniform[]): void {
    let active = 0;
    for (let i = 0; i < WAKE_MAX; i++) {
      const a = wakeAmpAt(this.samp[i], now - this.sbirth[i]);
      if (a !== 0) active++;
      const o = out[i];
      o.x = this.sx[i]; o.y = this.sz[i]; o.z = this.sr[i]; o.w = a;
    }
    this.active = active;
  }

  /** Total signed wake influence -CAP..CAP at a plant (CPU mirror
   *  of the shader loop; live actor not included). Negative during
   *  the spring overshoot: the push has reversed past upright. */
  influence(x: number, z: number, now: number): number {
    let sum = 0;
    for (let i = 0; i < WAKE_MAX; i++) {
      const a = wakeAmpAt(this.samp[i], now - this.sbirth[i]);
      if (a === 0) continue;
      const d = Math.hypot(x - this.sx[i], z - this.sz[i]);
      sum += a * (1 - smooth01(d / this.sr[i]));
    }
    return Math.max(-CROP_INFLUENCE_CAP,
      Math.min(sum, CROP_INFLUENCE_CAP));
  }
}

/** World xz offset -> plant-local xz offset (Drive64 lane11 audit).
 *  begin_vertex runs BEFORE project_vertex applies instanceMatrix,
 *  and every plant instance carries a hash yaw (0..pi) + xz scale
 *  .85-1.35 (testLoop plant()). Adding a world-space wind/parting
 *  offset straight to `transformed` therefore rotated it by that
 *  yaw and scaled it: wind leaned a different way per plant (half
 *  the field against the cloth) and parting pushed sideways/into
 *  the actor as often as away. The GLSL below builds the offset in
 *  world space, then converts with the instance basis columns:
 *  col0.xz = s*(cos yaw, -sin yaw), col2.xz = s*(sin yaw, cos yaw)
 *  (three Y-rotation), so local = [dot(col0,w), dot(col2,w)] / s^2.
 *  This mirror is that formula; the test forward-transforms it
 *  back through the same columns and demands the world offset. */
export function cropWorldToLocal(dx: number, dz: number,
    yaw: number, scale: number): [number, number] {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return [(c * dx - s * dz) / scale, (s * dx + c * dz) / scale];
}

/** Vertex-shader snippet injected after begin_vertex in the plant
 *  materials. Requires uniforms uCropT (s), uCropActor (player:
 *  x, z, radius, strength), uCropActorDir (player capsule dirX,
 *  dirZ, halfLen, 0), uCropActor2 (nearest ambient body in
 *  crop, same layout, strength 0 = none; radius must stay > 0 or
 *  smoothstep(0, 0, d) is undefined), uCropWake[WAKE_MAX].
 *  Constants interpolate from above so GLSL and CPU mirrors cannot
 *  drift. Loop is compile-time bounded; dead stamps skip cheap.
 *  All offsets are built in WORLD xz, then converted to plant-local
 *  (cropWorldToLocal) because instanceMatrix is applied later. */
export function cropSwayGlsl(amp: number): string {
  const f = (v: number) => v.toFixed(3);
  return `
          #ifdef USE_INSTANCING
            float cph = instanceMatrix[3].x * .35 + instanceMatrix[3].z * .41;
            float calong = ${f(CROP_WIND_X)} * instanceMatrix[3].x
              + ${f(CROP_WIND_Z)} * instanceMatrix[3].z;
            float ccross = -${f(CROP_WIND_Z)} * instanceMatrix[3].x
              + ${f(CROP_WIND_X)} * instanceMatrix[3].z;
            float cgust = clamp(.45 + .30 * sin(uCropT * .70 - calong * .117)
              + .18 * sin(uCropT * .27 + 1.7 - calong * .045)
              + .12 * sin(uCropT * 1.71 + .6 - calong * .285
                + ccross * .06), 0.0, 1.0);
            float cbend = ${f(amp)} * uv.y * uv.y * (.25 + .75 * cgust)
              * (.75 + .25 * sin(uCropT * 1.6 - calong * .267
                + ccross * .30));
            vec2 coff = cbend * vec2(${f(CROP_WIND_X)}, ${f(CROP_WIND_Z)});
            vec2 cpush = vec2(0.0); float cak = 0.0;
            vec2 cad = instanceMatrix[3].xz - uCropActor.xy;
            // Drive68 capsule: closest point on the body segment
            // (dir.xy, halfLen z; 0 = old centre circle).
            cad -= uCropActorDir.xy * clamp(
              dot(cad, uCropActorDir.xy),
              -uCropActorDir.z, uCropActorDir.z);
            float cdist = length(cad);
            float cakA = uCropActor.w
              * (1.0 - smoothstep(0.0, uCropActor.z, cdist));
            cpush += cad / max(cdist, .001) * cakA
              * smoothstep(0.0, .35, cdist);
            cak += cakA;
            // Drive67: nearest ambient body (unridden horse/stock/
            // small/NPC) parts + shakes exactly like the player;
            // strength 0 when none is in crop near the player.
            vec2 cad2 = instanceMatrix[3].xz - uCropActor2.xy;
            float cdist2 = length(cad2);
            float cakA2 = uCropActor2.w
              * (1.0 - smoothstep(0.0, uCropActor2.z, cdist2));
            cpush += cad2 / max(cdist2, .001) * cakA2
              * smoothstep(0.0, .35, cdist2);
            cak += cakA2;
            for (int ci = 0; ci < ${WAKE_MAX}; ci++) {
              vec4 cs = uCropWake[ci];
              if (abs(cs.w) <= .001) continue; // signed: spring overshoot
              vec2 csd = instanceMatrix[3].xz - cs.xy;
              float csdist = length(csd);
              float csk = cs.w * (1.0 - smoothstep(0.0, cs.z, csdist));
              cpush += csd / max(csdist, .001) * csk
                * smoothstep(0.0, .35, csdist);
              cak += csk;
            }
            float cpl = length(cpush);
            if (cpl > ${f(CROP_INFLUENCE_CAP)})
              cpush *= ${f(CROP_INFLUENCE_CAP)} / cpl;
            cak = clamp(cak, -${f(CROP_INFLUENCE_CAP)},
              ${f(CROP_INFLUENCE_CAP)});
            // Shake (3.3 Hz) along the parting direction, not a
            // fixed world diagonal; gate dies as the spring settles.
            vec2 cdir = cpl > .001 ? cpush / cpl : vec2(.707, -.707);
            float cshake = sin(uCropT * 21.0 + cph * 7.0)
              * ${f(CROP_SHAKE_M)}
              * smoothstep(.5, 1.0, cak) * cak;
            coff += (cpush * ${f(CROP_PART_M)}
              + cdir * cshake) * uv.y;
            // World -> plant-local (see cropWorldToLocal): basis
            // columns carry yaw*scale, |col0.xz|^2 = scale^2.
            vec2 ccol0 = instanceMatrix[0].xz;
            vec2 ccol2 = instanceMatrix[2].xz;
            transformed.xz += vec2(dot(ccol0, coff), dot(ccol2, coff))
              / max(dot(ccol0, ccol0), .0001);
            transformed.y -= ${f(CROP_DIP_M)} * clamp(cak, 0.0, 1.0) * uv.y
              / max(instanceMatrix[1].y, .0001);
          #endif`;
}
