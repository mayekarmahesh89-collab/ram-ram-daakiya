// Drive60 w07: per-tyre suspension over small rocks.
//
// Gap this closes: Suspension already gives every tyre its own
// spring-damper over groundAt sampled at that wheel, and bunds/
// breakers/kerbs live in heightAt — but the ~240 scattered
// stones (testLoop stone-*, scale .09-.33, tops .08-.29 m) are
// COLLIDERS ONLY. No tyre ever sampled one: with w11/w12 the
// vehicle would roll "through" a rock with zero travel, zero
// body motion — a ghost rock. Ratin 21:09: "per-tyre
// suspension over rocks".
//
// Model: each stone is a smooth dome of extra ground height at
// the tyre patch centre. Lift peaks at rock centre, falls to
// zero at contact radius a = rockR + .6*tyreR (patch enveloping
// length), cosine profile so ground vertical velocity — which
// Suspension turns into body heave/pitch/roll forcing — is
// continuous, no step-face slam. Peak lift is enveloped by
// rockEnvelope() below. Only rocks this
// vehicle can roll over (obstacle.ts) lift it: a rock that
// blocks a scooter must not also levitate it. Two rocks under
// one patch take the max, never stack.
// Fed to Suspension.setBumpInput per wheel (FL FR RL RR) by
// main.ts for player + traffic/parked; body heave/pitch/roll,
// travel, load and hitVel then follow from the existing
// per-tyre solver — no second body model.
import type { VehicleId } from './vehicles.ts';
import { obstacleResponse, obstacleHeight, maxStepCapM } from './obstacle.ts';

export interface RockLike {
  x: number; z: number; r: number; y0: number; y1: number;
  material: string; cls: string;
  /** Drive68 lane10: OBB stone (ford kerb .17x.26, johad wash
   *  slab .58x.43) — half extents + rot. r = hypot(hw,hd)
   *  (footprintR, as circleContact reports). Absent = circle. */
  hw?: number; hd?: number; rot?: number;
}
/** Drive64 lane05: fraction of stone height h that reaches the
 *  wheel centre. Was height-blind (1.02-.5R: pickup .84 at every
 *  stone size), so an 8cm stone lifted the pickup centre 67mm
 *  and used 61 of 130mm travel at 25km/h, a 20cm stone lifted
 *  168mm (past travel: bump-stop slam), and the biggest 29cm
 *  stone lifted 243mm — travel saturated both stops, patch
 *  sank -25mm, FL/RL hung at full droop 9-10 frames with the
 *  patch ~80mm in the air while the launched body settled.
 *  A real carcass/patch envelops a stone small against the
 *  tyre: the centre rise fraction grows with h/R (chord
 *  geometry, sqrt(h/2R)) — small stones are mostly swallowed,
 *  a stone approaching axle height must be climbed. Pickup:
 *  h .08/.14/.20/.29 -> lift 27/61/105/183mm; tractor rear
 *  (R .83) h .29 -> 122mm. Floor .3 keeps the smallest stones
 *  felt; cap .92 as before. Measured after (realistic r=h/.87,
 *  FL path, 10/25/40km/h): no contact loss and sink at the
 *  -5mm contact clamp for every vehicle/stone except lorry
 *  over h=.29 (stone taller than its .268 axle: still slams,
 *  correctly violent). */
export const rockEnvelope = (tyreR: number, h: number): number =>
  Math.max(.3, Math.min(.92,
    Math.sqrt(Math.max(0, h) / (2 * Math.max(.05, tyreR)))));

export function rockLiftAt(id: VehicleId, rocks: readonly RockLike[],
    x: number, z: number, tyreR: number): number {
  let lift = 0;
  for (const rk of rocks) {
    // Drive68 lane10: OBB stones were filtered out in main.ts
    // rocksNear (circle only), so a tyre rolled over a ford kerb
    // stone / wash slab with zero lift — ghost slab. Smallness
    // for an OBB is its longest half-extent, not hypot(hw,hd)
    // (wash slab .72 by hypot, .58 by half-extent).
    const obb = rk.hw !== undefined && rk.hd !== undefined;
    if (rk.material !== 'stone'
        || (obb ? Math.max(rk.hw!, rk.hd!) > .65 : rk.r > .55)) continue;
    if (rk.cls !== 'steppable' && rk.cls !== 'hard') continue;
    // Same exposed height the collider law judges (obstacle.ts):
    // bump peak is enveloped from exactly the height that decided
    // rollover-vs-block, at any terrain datum.
    const h = obstacleHeight({ cls: rk.cls, y0: rk.y0, y1: rk.y1,
      footprintR: rk.r, material: rk.material });
    if (!(h > .02) || h > .45) continue;
    // Drive70 lane10: thinM rides along (circle r, OBB min half-
    // extent, as colliders.ts circleContact reports) so the
    // small-stone bump band in obstacle.ts lifts the tyre too —
    // without it a scooter bumped over a 14cm stone ghost-flat.
    if (obstacleResponse(id, { cls: rk.cls, y0: rk.y0, y1: rk.y1,
        footprintR: rk.r, material: rk.material,
        thinM: obb ? Math.min(rk.hw!, rk.hd!) : rk.r }).response
        !== 'rollover') continue;
    let shape: number;
    if (obb) {
      // Plateau over the slab top, cosine enveloping falloff over
      // .6*tyreR outside its edge (patch enveloping length, as
      // circles): continuous lift, no step-face slam at the edge.
      const dx = x - rk.x, dz = z - rk.z;
      const co = Math.cos(rk.rot ?? 0), sn = Math.sin(rk.rot ?? 0);
      const lx = dx * co - dz * sn, lz = dx * sn + dz * co;
      const qx = Math.abs(lx) - rk.hw!, qz = Math.abs(lz) - rk.hd!;
      const dOut = Math.hypot(Math.max(qx, 0), Math.max(qz, 0));
      const fall = .6 * tyreR;
      if (dOut >= fall) continue;
      shape = Math.pow(.5 + .5 * Math.cos(Math.PI * dOut / fall), .75);
    } else {
      const a = rk.r + .6 * tyreR;
      const d = Math.hypot(x - rk.x, z - rk.z);
      if (d >= a) continue;
      shape = Math.pow(.5 + .5 * Math.cos(Math.PI * d / a), .75);
    }
    lift = Math.max(lift, h * rockEnvelope(tyreR, h) * shape);
  }
  return lift;
}

export interface RockSpec {
  track: number; axleF: number; axleR: number;
  wheelR: number; wheelRF?: number;
}
/** Per-wheel bump input FL FR RL RR at the exact sample points
 *  Suspension.step uses (auto front centreline, two-wheelers
 *  track 0 = front/rear pair share the centre tyre). rocksNear
 *  supplies candidate circle colliders near a point (main.ts:
 *  registry.query radius 1.1 — covers max contact radius
 *  .33+.6*.83=.83). Front tyres use wheelRF (tractor .546). */
export function wheelRockBumps(id: VehicleId, sp: RockSpec,
    x: number, z: number, heading: number,
    rocksNear: (x: number, z: number) => readonly RockLike[],
): [number, number, number, number] {
  return wheelBumps(id, sp, x, z, heading, rocksNear, () => []);
}

/** Drive72 lane05: built-platform candidate (house veranda .286,
 *  chabutra .32, haveli plinth .34). OBB (hw/hd/rot) or circle (r),
 *  as registered; main.ts platformsNear supplies them. */
export interface PlatformLike {
  x: number; z: number; r?: number;
  hw?: number; hd?: number; rot?: number;
  y0: number; y1: number; material: string; cls: string;
}
/** Per-tyre lift onto a square-riser platform: exact circle-vs-
 *  corner geometry. Signed distance d to the footprint (negative
 *  inside): lift = h inside; for 0<=d<=a=sqrt(2Rh-h^2) (corner
 *  contact travel) lift = h + sqrt(R^2-d^2) - R — 0 at first
 *  corner contact, h when the patch centre crosses the edge.
 *  Tractor rear (R .827) rises over a=.63m, front (R .546) over
 *  a=.48m: per-tyre pitch/roll from the existing solver. Gate
 *  mirrors obstacle.ts platform law (steppable built material,
 *  ground-based, .20<h<=vehicle max step cap): a vehicle the
 *  contact law blocks gets NO levitation, and decks/aprons
 *  <=.20 (height already in heightAt) never double-lift. Max
 *  over platforms, never stacked. */
export function platformLiftAt(id: VehicleId,
    platforms: readonly PlatformLike[],
    x: number, z: number, tyreR: number): number {
  let lift = 0;
  const cap = maxStepCapM(id);
  for (const pf of platforms) {
    if (pf.cls !== 'steppable' || pf.y0 > .02) continue;
    if (pf.material !== 'concrete' && pf.material !== 'mud'
        && pf.material !== 'brick') continue;
    const h = pf.y1;
    if (!(h > .2) || h > cap + 1e-9 || h >= tyreR) continue;
    let d: number;
    if (pf.hw !== undefined && pf.hd !== undefined) {
      const dx = x - pf.x, dz = z - pf.z;
      const co = Math.cos(pf.rot ?? 0), sn = Math.sin(pf.rot ?? 0);
      const lx = dx * co - dz * sn, lz = dx * sn + dz * co;
      const qx = Math.abs(lx) - pf.hw, qz = Math.abs(lz) - pf.hd;
      d = Math.hypot(Math.max(qx, 0), Math.max(qz, 0))
        + Math.min(Math.max(qx, qz), 0);
    } else if (pf.r !== undefined) {
      d = Math.hypot(x - pf.x, z - pf.z) - pf.r;
    } else continue;
    if (d <= 0) { lift = Math.max(lift, h); continue; }
    const a = Math.sqrt(2 * tyreR * h - h * h);
    if (d >= a) continue;
    lift = Math.max(lift, h + Math.sqrt(tyreR * tyreR - d * d) - tyreR);
  }
  return lift;
}

/** Per-wheel bump FL FR RL RR: max(rock lift, platform lift) per
 *  tyre at the exact Suspension.step sample points. */
export function wheelBumps(id: VehicleId, sp: RockSpec,
    x: number, z: number, heading: number,
    rocksNear: (x: number, z: number) => readonly RockLike[],
    platformsNear: (x: number, z: number) => readonly PlatformLike[],
): [number, number, number, number] {
  const fx = Math.sin(heading), fz = Math.cos(heading);
  const lx = fz, lz = -fx; // left vector, as Suspension.step
  const ht = Math.max(0, sp.track) / 2, htF = id === 'auto' ? 0 : ht;
  const offs: [number, number, number][] = [
    [htF, sp.axleF, sp.wheelRF ?? sp.wheelR],
    [-htF, sp.axleF, sp.wheelRF ?? sp.wheelR],
    [ht, sp.axleR, sp.wheelR], [-ht, sp.axleR, sp.wheelR]];
  return offs.map(([ox, oz, r]) => {
    const wx = x + lx * ox + fx * oz, wz = z + lz * ox + fz * oz;
    return Math.max(rockLiftAt(id, rocksNear(wx, wz), wx, wz, r),
      platformLiftAt(id, platformsNear(wx, wz), wx, wz, r));
  }) as [number, number, number, number];
}
