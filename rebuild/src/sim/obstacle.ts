// Drive59 w05: collider mass/torque obstacle response — ONE reconciled
// law from Drive58 w11 (obstacle.ts rollover/push/block + scrub, tested)
// and Drive58 w12 (stepOver.ts farm/rocks, proposed/untested).
// Ratin 2026-12-22: "very small rocks stop whole vehicle/tractor",
// truck cannot enter farm; scooter/auto use the track gap.
//
// Root cause: resolveWorld treated EVERY registry contact as a house
// wall — same push-out + crumple for a 3 m house, a .34 m earth bund,
// a .29 m stone and a pushable crate. The one step-over law
// (VEHICLE_STEP_OVER_M=.20) sat below the bund crest (.34), so no
// vehicle could enter a field except at a gap — and the bund capsule
// was not even split at gaps (fixed in testLoop.ts, w12), so the gap
// was an invisible wall too.
//
// Reconciliation (what came from where):
//  - w11 core kept: per-vehicle profile x contact -> rollover (no
//    push-out, scrub decel scaled height/sqrt(mass)) / push
//    (vehiclePushable props for heavy gaadi) / block (house etc).
//    Continuous scrub beats w12's one-shot speed-keep + momentum/
//    throttle gate: no mid-crest ejection case to hack around, a
//    vehicle that scrubs to a stop on a bund can throttle off it,
//    and crawl entry (throttle, ~0 speed) works — w12 needed a
//    special case for that too.
//  - w12 height-above-base kept: stones sit on terrain
//    (y0=heightAt, y1=y0+.87*scale), so absolute y1 blocked sooner
//    on raised ground.
// Drive63 lane06 rock datum flip: the steppable free-slab bypass
// tested ABSOLUTE y1<=.20, so the same 18cm stone was rollover +
// full per-tyre lift on low ground (scooter/sedan/cycle launch)
// and a wall with zero lift on raised ground; a 29cm stone below
// datum was free for everyone, scrub included. One identity now:
// obstacleHeight() is THE exposed height — earth/stone obstacles
// are seat-registered (y0 = terrain seat, y1 = visual top), so
// exposed height is the span y1-y0 at ANY datum, and rockBump
// reads the same function, so visual = collider = bump. Only
// non-earth/stone ground slabs (decks/aprons/breakers/steps,
// buried bases, top at road datum) keep the absolute-top bypass.
//  - w12 material gate kept: only earth/stone steppables climb.
//    Mud chabutra (.32), haveli plinth (.34), brick peepal ring
//    (.39) are platforms, not terrain — they block every vehicle,
//    where pure w11 would have let a tractor climb the chabutra.
//  - Push height cap added (neither lane had it): vehiclePushable
//    also flags handpump (1.43 m iron) and dung stack (1.2 m);
//    push-through is only for low props (crate .64, sacks .85,
//    charpai .53). Taller pushable-flagged solids stay walls until
//    a real destructible/shove visual exists — driving THROUGH a
//    handpump would read worse than stopping.
// Pure/three-free; colliders.ts annotates contacts, main.ts applies
// scrub. Numbers first-principles, tune from Ratin's drive.
//
// Drive65 laneH (scrub was speed-blind): main.ts applies scrub as a
// decel for EVERY substep any footprint circle overlaps the obstacle
// and is closing, so the speed cost of a crossing was scrub*L/v —
// inversely proportional to entry speed. At crawl that is a wall in
// all but name: auto (1st-gear accel 1.55) pinned at full throttle
// on a crate (scrub cap 2.2), scooter/cycle netted ~0 pushing
// sacks/a sign post, a coasting truck at 1 m/s stopped ON the farm
// bund and a pickup at 2 m/s stopped on a 25 cm rock; at 14 m/s the
// same obstacles cost ~0.1 m/s. Climbing/shoving an obstacle is an
// energy/impulse cost, not a time cost: scrubAtSpeed() scales the
// decel by v/(v+2) (drag-like), so total dv over a crossing is
// ~scrub*L/(v+2) — bounded, similar to before at road speed
// (x.71 @5 m/s, x.88 @14), but at crawl the decel falls below any
// gaadi's drive accel and throttle always wins. Coast-crawl still
// stops on a big obstacle (dv budget is finite, no ghosting):
// scooter coasting 1 m/s into sacks stops in ~1.1 m; truck coasting
// 0.5 m/s stops on the bund, 1 m/s crests it at ~0.5 m/s.
import type { VehicleId } from './vehicles.ts';
import { MASS } from './collision.ts';

export interface ObstacleProfile {
  massKg: number;
  /** Highest earth/stone steppable (bund/khal/stone) this vehicle climbs, m above base. */
  climbM: number;
  /** Highest low hard/pushable solid it rolls over (small rock/kerb), m above base. */
  rollOverM: number;
  /** Largest footprint radius that still counts as "small". */
  smallR: number;
  /** Min mass to push through low vehiclePushable props. */
  pushMassKg: number;
  /** Drive70 lane10: highest SMALL ROUNDISH loose stone it bumps
   *  over (violently, excess scrub) instead of house-wall stopping.
   *  >= climbM; heavy gaadi = climbM (already climb the biggest
   *  scattered boulder .33). Drive79 laneN: caps cover the whole
   *  SMALL scattered-stone band (h<=.21, testLoop) for every gaadi
   *  — Ratin: small rocks still walled scooter/cycle/sedan/auto
   *  (34%/24%/21%/7% of stones). Only the few deliberate large
   *  boulders (h .26-.33) still block light gaadi; heavy climb. */
  stoneBumpM: number;
  /** Drive72 lane05: GLB-measured tyre radii (sim/vehicles.ts SPECS
   *  wheelRF/wheelR) + driven axle. A porch/veranda edge is a SQUARE
   *  RISER, not a bund slope: whether a tyre mounts it is h vs R of
   *  the LEADING axle (stepCapM below), which the material gate
   *  alone could not express — concrete veranda .286 / mud chabutra
   *  .32 / mud plinth .34 wall-stopped every vehicle, tractor rear
   *  tyre R .827 included (Ratin Drive72). */
  wheelRF: number;
  wheelRR: number;
  drivenAxle: 'front' | 'rear';
}

export const OBSTACLE_PROFILE: Record<VehicleId, ObstacleProfile> = {
  // Bund crest .34, biggest scattered stone .29: tractor/truck/
  // pickup enter farms over the bund and roll small rocks;
  // auto/scooter/cycle bund-block and use the track gap — real.
  tractor: { massKg: MASS.tractor, climbM: .48, rollOverM: .42, smallR: .55, pushMassKg: 900, stoneBumpM: .48, wheelRF: .546, wheelRR: .827, drivenAxle: 'rear' },
  truck:   { massKg: MASS.truck,   climbM: .44, rollOverM: .38, smallR: .55, pushMassKg: 900, stoneBumpM: .44, wheelRF: .36, wheelRR: .36, drivenAxle: 'rear' },
  // Drive91 lane-porch: pickup tyre .364 -> .397, syncing the
  // Drive86 x1.09 rescale SPECS/assets already carry (this copy
  // was the only stale one of 13; drive91Porch pins SPECS ==
  // profile for every gaadi so a rescale cannot drift again).
  pickup:  { massKg: MASS.pickup,  climbM: .40, rollOverM: .32, smallR: .45, pushMassKg: 900, stoneBumpM: .40, wheelRF: .397, wheelRR: .397, drivenAxle: 'rear' },
  auto:    { massKg: MASS.auto,    climbM: .22, rollOverM: .18, smallR: .35, pushMassKg: 1400, stoneBumpM: .27, wheelRF: .238, wheelRR: .234, drivenAxle: 'rear' }, // Drive96 shipped-GLB tyre radii sync SPECS
  scooter: { massKg: MASS.scooter, climbM: .12, rollOverM: .10, smallR: .22, pushMassKg: 1400, stoneBumpM: .21, wheelRF: .23, wheelRR: .23, drivenAxle: 'rear' },
  cycle:   { massKg: MASS.cycle,   climbM: .14, rollOverM: .12, smallR: .22, pushMassKg: 1400, stoneBumpM: .22, wheelRF: .298, wheelRR: .332, drivenAxle: 'rear' },
  // Drive59 integrator w05xw07: sedan low car (bund-block, gap entry),
  // lorry mini-truck climbs like pickup, bike like scooter+.
  sedan:   { massKg: MASS.sedan,   climbM: .18, rollOverM: .15, smallR: .35, pushMassKg: 1400, stoneBumpM: .25, wheelRF: .31, wheelRR: .31, drivenAxle: 'front' },
  lorry:   { massKg: MASS.lorry,   climbM: .40, rollOverM: .32, smallR: .45, pushMassKg: 900, stoneBumpM: .40, wheelRF: .268, wheelRR: .268, drivenAxle: 'rear' },
  bike:    { massKg: MASS.bike,    climbM: .14, rollOverM: .12, smallR: .22, pushMassKg: 1400, stoneBumpM: .22, wheelRF: .309, wheelRR: .309, drivenAxle: 'rear' },
  bus:     { massKg: MASS.bus,     climbM: .42, rollOverM: .36, smallR: .55, pushMassKg: 900, stoneBumpM: .42, wheelRF: .495, wheelRR: .495, drivenAxle: 'rear' },
  ptruck:  { massKg: MASS.ptruck,  climbM: .44, rollOverM: .38, smallR: .55, pushMassKg: 900, stoneBumpM: .44, wheelRF: .495, wheelRR: .495, drivenAxle: 'rear' },
  thar:    { massKg: MASS.thar,    climbM: .46, rollOverM: .38, smallR: .50, pushMassKg: 900, stoneBumpM: .44, wheelRF: .44, wheelRR: .44, drivenAxle: 'rear' },
  rpickup: { massKg: MASS.rpickup, climbM: .40, rollOverM: .32, smallR: .45, pushMassKg: 900, stoneBumpM: .40, wheelRF: .36, wheelRR: .36, drivenAxle: 'rear' },
  willys:  { massKg: MASS.willys,  climbM: .46, rollOverM: .38, smallR: .50, pushMassKg: 900, stoneBumpM: .44, wheelRF: .425, wheelRR: .425, drivenAxle: 'rear' },
  ttruck:  { massKg: MASS.ttruck,  climbM: .44, rollOverM: .38, smallR: .55, pushMassKg: 900, stoneBumpM: .44, wheelRF: .468, wheelRR: .468, drivenAxle: 'rear' },
};

/** Low props only: crate .64 / sacks .85 / charpai .53 push;
 *  handpump 1.43 / dung stack 1.2 stay walls (see header). */
export const PUSH_MAX_TOP_M = .95;

/** Drive72 lane05 square-riser step cap for one axle, m, raised
 *  Drive79 laneK (Ratin: "houses still act as walls for vehicles,
 *  rear tyres should naturally go onto a house porch" — Drive72
 *  mounted only the tractor; pickup/truck rear caps .218/.216
 *  wall-stopped on the .286 veranda, the gaadi he actually
 *  reverses at a house). Driven axle with tyre squash + corner
 *  torque + a feather of momentum mounts h <= .82R (pickup rear
 *  .326 since Drive91 tyre sync, truck rear .295: veranda .286
 *  mounts rear-first, heavy scrub below prices it); a pushed
 *  (non-driven) axle, shoved by the driven one, h <= .68R
 *  (pickup front .270: nose-first at the porch still stops,
 *  reverse on as Ratin described).
 *  Absolute cap .36 unchanged: peepal ring .39 stays a wall for
 *  everyone. Drive82 lane11 truth table, Drive91 pickup row:
 *  chabutra .32 mounts tractor/bus/ptruck either way + thar/
 *  pickup rear (pickup was walled by the stale .364 tyre copy,
 *  cap .298, though its shipped .397 tyre mounts .326); plinth
 *  .34 mounts tractor/bus either way + ptruck/thar rear, pickup
 *  still blocks. Small-tyre gaadi unchanged: lorry
 *  rear .220 (riser above its .268 axle line), sedan front .254,
 *  auto/cycle/bike/scooter all < .286 — a 28.6cm square riser is
 *  a kerb to them, not a ramp. Axle absent = driven axle
 *  (classification-only callers; main passes travel direction). */
export const STEP_ABS_CAP_M = .36;
export type Axle = 'front' | 'rear';
export function stepCapM(id: VehicleId, axle?: Axle): number {
  const p = OBSTACLE_PROFILE[id];
  const a = axle ?? p.drivenAxle;
  const R = a === 'front' ? p.wheelRF : p.wheelRR;
  return Math.min(STEP_ABS_CAP_M, (a === p.drivenAxle ? .82 : .68) * R);
}
/** Largest step cap either axle (rockBump platform-lift gate: a
 *  trailing tyre already committed by the leading axle still gets
 *  its lift, never a sink). */
export const maxStepCapM = (id: VehicleId): number =>
  Math.max(stepCapM(id, 'front'), stepCapM(id, 'rear'));

export type ObstacleResponse = 'block' | 'rollover' | 'push';

export interface ObstacleContact {
  cls: string;
  y0: number;
  y1: number;
  /** Bounding footprint radius of the solid, m. */
  footprintR: number;
  vehiclePushable?: boolean;
  material?: string;
  /** Drive64 lane18: 'breakaway' = thin roadside furniture (curve
   *  sign post/board, ford marker post) tagged at registration.
   *  Role alone never ghosts a solid: obstacleResponse also caps
   *  thinM/footprint/span, so a mis-tagged wall still blocks. */
  role?: string;
  /** Min half-thickness of the footprint, m (circle/capsule r,
   *  obb min(hw,hd)); colliders.ts circleContact supplies it.
   *  Absent = unknown = fail-safe block for breakaway. */
  thinM?: number;
  /** Drive86 lane COLLISION: contact outward normal (colliders.ts
   *  circleContact) + actor travel direction (any magnitude).
   *  Together they tell mounting a platform edge (normal against
   *  travel) from descending / already-on it (normal with travel)
   *  — see the platform law. Absent = mounting assumed. */
  nx?: number; nz?: number; travelX?: number; travelZ?: number;
  /** Drive91 lane-porch: actor-centre signed distance to the
   *  footprint (colliders.ts Contact.sd; <0 = centre inside).
   *  Platform law: already-on vs mounting — see leaving below.
   *  Absent = unknown = normal-only law as before. */
  sd?: number;
}

/** THE exposed height of a contact, m. Earth/stone obstacles
 *  (bund/khal/track/stone/ford kerb/wash slab) are registered with
 *  y0 at their terrain seat and y1 at the visual top, so the span
 *  is the exposed height whatever the terrain datum — a stone in
 *  a depression and the same stone on a bund crest are the same
 *  obstacle. Everything else (ground slabs with buried bases,
 *  platforms, walls on plinths) measures top above the 0 datum,
 *  as before. rockBump.ts reads this too: visual = collider =
 *  bump, by construction. */
// Span subtraction noise is datum-dependent (0.58-0.40 =
// .18000000000000005): without this epsilon a stone exactly at a
// vehicle's climb limit flips rollover/block by terrain height.
const H_EPS = 1e-9;
export function obstacleHeight(c: ObstacleContact): number {
  return (c.material === 'earth' || c.material === 'stone')
    ? c.y1 - c.y0
    : c.y1 - Math.max(c.y0, 0);
}

/** Classify one registry contact for one vehicle. `scrub` is the
 *  decel (m/s^2) applied while crossing/pushing; 0 for block (wall
 *  response owns that) and for ground slabs under the legacy .20 m
 *  step-over (decks/aprons/breakers stay free). */
export function obstacleResponse(
  id: VehicleId, c: ObstacleContact, speedMps?: number, axle?: Axle,
): { response: ObstacleResponse; scrub: number } {
  const r = obstacleResponseRaw(id, c, axle);
  return speedMps === undefined ? r
    : { response: r.response, scrub: scrubAtSpeed(r.scrub, speedMps) };
}

/** Drive65 laneH: speed-aware scrub decel (see header). speedMps
 *  absent/non-finite = legacy raw scrub (classification-only
 *  callers: rockBump, tests). Classification never depends on
 *  speed: a house blocks at 0.5 and at 25 m/s alike. */
export const SCRUB_V0_MPS = 2;
export function scrubAtSpeed(scrub: number, speedMps?: number): number {
  if (speedMps === undefined || !Number.isFinite(speedMps)
      || !Number.isFinite(scrub)) return scrub;
  const v = Math.abs(speedMps);
  return scrub * v / (v + SCRUB_V0_MPS);
}

/** Drive126 authored porch-ramp tier riser by bay top h (the
 *  contact carries no tier index, so the shipped registry's tops
 *  are the key): house porch/veranda tiers top <=.286 riser .096,
 *  haveli chabutra tiers top <=.32 riser .107, haveli plinth bay
 *  top .34 riser .127. rockBump.ts platformLiftAt gates on this
 *  same riser so a blocked gaadi never levitates. A new bay top
 *  outside these bands must extend this table, not inherit .096. */
export const porchRampRiserM = (h: number): number =>
  h > .33 ? .127 : h > .30 ? .107 : .096;

function obstacleResponseRaw(
  id: VehicleId, c: ObstacleContact, axle?: Axle,
): { response: ObstacleResponse; scrub: number } {
  const p = OBSTACLE_PROFILE[id];
  const h = obstacleHeight(c); // exposed height, datum-free for earth/stone
  if (!Number.isFinite(h) || !Number.isFinite(c.footprintR))
    return { response: 'block', scrub: 0 };
  // Drive90 lane6: buried top (h<=0) is not an obstacle. Bridge
  // abutment stubs (top -.02, footprint .55) wall-stopped a pickup
  // clipping the bridge corner on invisible buried concrete, and
  // gave a bus (smallR .55) negative scrub. Nothing exposed =
  // nothing to hit, for every gaadi.
  if (h <= 0) return { response: 'rollover', scrub: 0 };
  // Push cap is on the prop's own height (span), not absolute top:
  // a crate on a plinth is still a .64 crate (same datum flip).
  const canPush = !!c.vehiclePushable && p.massKg >= p.pushMassKg
    && c.y1 - c.y0 <= PUSH_MAX_TOP_M + H_EPS;
  // Drive94 lane COLLISION: census of the shipped registry (1121
  // colliders x obstacleResponse) found the last loose-prop walls
  // were UNTAGGED: chaupal moodha (cane stool .42/r.30), hookah
  // (brass .97/r.42), chai-tray/lota, house/haveli/far-hut
  // charpai/trunk/chauki/matka — an 11t bus dead-stopped on a
  // woven stool and a clay pot. Tagged 'smallprop' at their
  // registration sites; caps widened only to cover the shipped
  // band: span .95->1.05 (hookah .97; dung stack 1.2 / handpump
  // 1.43 stay walls), long-thin thin .5->.55 (haveli charpai bed
  // half-width .52; haystack thin 1.69 stays a wall).
  // Drive68 lane10: 'smallprop' = low loose village props that were
  // still house-walls for every gaadi (tubewell drum r.32/.88m,
  // ghadas clay pots r.55/.75m, akhara mugdar pair .75m, toka chaff
  // pile .52m, gada+rope .55m). A real drum rolls, pots smash,
  // chaff/mugdar shove aside: push-through + scrub graded by
  // height x footprint / vehicle mass (cap 2.2, speed-aware via
  // scrubAtSpeed upstream, so crawl+throttle always wins and road
  // speed retains most momentum). Caps keep it honest: span
  // <=.95 (handpump 1.43 / dung stack 1.2 stay walls), footprint
  // <=.85 — or long-and-thin (gada+rope obb footprint 1.66 but
  // thin .45: a rope coil is not a wall either) footprint<=1.7
  // with thin<=.5; haystack thin 1.69 stays a wall, thin known. Visuals are still static baked dressing (same known
  // limit as breakaway signs) — response only, no ghost claim.
  // Hero/NPC never reach here (no vehicle = legacy hard contact).
  if (c.role === 'smallprop' && c.thinM !== undefined
      && (c.cls === 'hard' || c.cls === 'climbable' || c.cls === 'pushable')
      && c.y1 - c.y0 <= 1.05 + H_EPS
      && c.thinM <= .75
      && (c.footprintR <= .85 || (c.thinM <= .55 && c.footprintR <= 1.7))) {
    const scrub = Math.min(2.2,
      (0.18 + 0.55 * Math.max(0, h) * c.footprintR)
        * Math.sqrt(2100 / p.massKg));
    return { response: 'push', scrub };
  }
  if (c.cls === 'steppable' || c.cls === 'climbable') {
    // Ground-slab bypass (deck/apron/breaker/step: top at road
    // datum, buried base) — never earth/stone: a stone whose top
    // happens to sit below .20 absolute is still a stone, judged
    // by exposed height against this vehicle's climb limit below.
    if (c.material !== 'earth' && c.material !== 'stone' && c.y1 <= .2)
      return { response: 'rollover', scrub: 0 };
    // Drive97 stacked floor skin: thin steppable skin on judged
    // platform = support, not riser (haveli floor blocked all).
    if (c.cls === 'steppable' && c.y0 > .02
        && c.y1 - c.y0 <= .12 + H_EPS
        && (c.material === 'concrete' || c.material === 'mud'
          || c.material === 'brick'))
      return { response: 'rollover', scrub: 0 };
    // Drive126 porch-ramp tiers: authored step bays at house
    // porches/verandas + haveli chabutra/plinth (buildings.ts /
    // testLoop.ts, role 'porch-ramp', tops .095/.19/.286 or
    // .107/.213/.32/.34). Judge the TIER RISER (porchRampRiserM:
    // .096 house / .107 chabutra / .127 plinth), not the absolute
    // top: a scooter tyre (R .23, climbM .12) cannot climb a .286
    // square riser and still cannot — it climbs three .096 steps
    // a real porch has, and still blocks at the .127 plinth riser.
    // (Red-fix: the shipped law hardcoded riser .12 == scooter
    // climbM, so the scooter mounted the plinth the design blocks
    // it at.) Gates keep it honest: role-tagged only, built
    // material, ground-based, top <= STEP_ABS_CAP_M (peepal ring
    // .39 stays a wall), riser inside both the axle step cap and
    // climbM. Scrub graded by riser/R like the platform law.
    // Residual: side-clipping a bay tier from ground reads as the
    // top tier — wall/posts behind still stop the body.
    if (c.role === 'porch-ramp' && c.cls === 'steppable'
        && c.y0 <= .02 && h <= STEP_ABS_CAP_M + H_EPS
        && (c.material === 'concrete' || c.material === 'mud'
          || c.material === 'brick')) {
      const riser = porchRampRiserM(h);
      const a2 = axle ?? p.drivenAxle;
      const R2 = a2 === 'front' ? p.wheelRF : p.wheelRR;
      if (riser <= Math.min(stepCapM(id, axle), p.climbM) + H_EPS)
        return { response: 'rollover',
          scrub: Math.min(2.2, 3 * (riser / R2) * (riser / R2)) };
      return { response: 'block', scrub: 0 };
    }
    // Terrain climbs (w12 material gate): earth bund/khal, stone —
    // SLOPES, judged by climbM. Built platforms are square risers,
    // judged by wheel radius below (Drive72 lane05).
    if ((c.material === 'earth' || c.material === 'stone')
        && h <= p.climbM + H_EPS) {
      // Scrub grows with crest height, shrinks with mass: tractor
      // (2600 kg) over .34 bund ~0.33 m/s^2, truck (5200) ~0.23,
      // pickup (2100) ~0.36. Torque pays, momentum helps; body
      // pitch comes from heightAt/suspension riding the profile.
      // Drive79 laneN: a loose stone is never free — graded dv
      // from h=0 (was scrub 0 under 20cm: ghost-flat speed over
      // small rocks, only the tyre lift showed). Earth bund law
      // unchanged; stone adds .5*h, mass-scaled, speed-aware
      // upstream so crawl+throttle still always wins.
      const scrub = (2.6 * Math.max(0, h - .2)
        + (c.material === 'stone' ? .5 * Math.max(0, h) : 0))
        * Math.sqrt(2100 / p.massKg);
      return { response: 'rollover', scrub };
    }
    // Drive72 lane05: built platform square riser (house veranda
    // .286 concrete, chaupal chabutra .32 mud, haveli plinth .34
    // mud). Was: material gate blocked EVERY vehicle — a 28.6cm
    // platform edge judged like the 2.84m wall behind it, tractor
    // rear tyre R .827 reversing onto the porch included. Now the
    // leading axle's tyre radius decides (stepCapM, Drive79 laneK
    // coefficients): tractor either way, pickup/truck rear-first
    // onto the veranda, light gaadi still meet a visible kerb.
    // Gates keep it honest:
    // steppable only (climbable furniture unchanged), built
    // materials only, ground-based only (y0<=.02; stacked floors
    // y0 .29/.34 excluded), h<=climbM as well as the step cap.
    // Wall/posts/porch-mass behind the platform are hard colliders
    // and still block the body — mount the porch, never the house.
    // Scrub graded by (h/R)^2 ONLY (Drive82 lane11: was x
    // sqrt(2100/mass) — wrong for a step: lift work and KE both
    // scale with mass, so mass cancels in dv and torque-per-mass
    // is what a bus lacks; the discount let an 11t bus mount the
    // veranda at raw .43 vs pickup 1.85. Mass discount stays on
    // impulse laws — baad/breakaway/stones — where momentum pays).
    // Anchored at pickup (2100kg reference): pickup rear veranda
    // 1.56 (Drive91 tyre .397; was 1.85 at stale .364), bus .98,
    // ptruck 1.00, truck rear 1.89,
    // tractor rear .36 / front .82, thar 1.27. Speed-aware
    // upstream so crawl+throttle still always wins, no pin.
    // Per-tyre lift follows the same gate (rockBump platformLiftAt)
    // so the tyre rides ON the platform, never sinks through it.
    if (c.cls === 'steppable' && c.y0 <= .02
        && (c.material === 'concrete' || c.material === 'mud'
          || c.material === 'brick') && h > .2) {
      const a = axle ?? p.drivenAxle;
      const R = a === 'front' ? p.wheelRF : p.wheelRR;
      if (h <= Math.min(stepCapM(id, axle), p.climbM) + H_EPS) {
        const scrub = Math.min(2.2, 3 * (h / R) * (h / R));
        return { response: 'rollover', scrub };
      }
      // Drive86 lane COLLISION (porch exit trap): the axle cap is a
      // MOUNTING law, but it was applied to every footprint circle
      // overlapping the platform, so a pickup that reversed onto
      // the .286 veranda (rear cap .298) met a WALL driving
      // forward off it (front cap .248) — mountable one way,
      // trapped the other, push-out shoving it by shallowest exit.
      // Descending a step is always possible: when the contact
      // normal points WITH travel (shallowest exit is the way the
      // gaadi is already going — leaving, or centre past the
      // platform midline) the platform is ground it is on, not a
      // riser it faces. Mounting first contact has normal against
      // travel and keeps the cap exactly (nose-first pickup still
      // stops). Cap stays STEP_ABS_CAP: peepal ring .39 is a wall
      // even descending (a .39 drop off a ring is a crash, and no
      // gaadi mounts it to be there). Scrub is nominal — main.ts
      // closing gate (vel.n<0) charges nothing while leaving.
      // Drive91 lane-porch: normal-with-travel is not enough on
      // a DEEP platform. Chaupal chabutra hd 1.7: a thar (rear
      // cap .36 mounts, front .299 blocks) reversing on puts its
      // tail circle past the midline, where the shallowest-exit
      // normal flips to point INTO the platform — driving
      // forward off then met the wall again, push-out shoving
      // it toward the haveli columns (measured in drive91Porch
      // registry trace; veranda hd .96 never flips, which is
      // why Drive86's exit test passed). Centre-inside
      // (sd<0) is the honest already-on test: a mounting
      // gaadi's leading circle centre is OUTSIDE at first
      // contact (push-out holds it at sd=r while blocked), so
      // this cannot be used to climb a kerb it should stop at;
      // it only frees a body already on the platform, any
      // direction, including turning on it. Travel still
      // required: classification-only callers unchanged.
      const tl = Math.hypot(c.travelX ?? 0, c.travelZ ?? 0);
      const leaving = tl > .01 && ((c.nx !== undefined && c.nz !== undefined
        && (c.nx * (c.travelX ?? 0) + c.nz * (c.travelZ ?? 0)) / tl > .35)
        || (c.sd !== undefined && c.sd < 0));
      if (leaving && h <= STEP_ABS_CAP_M + H_EPS)
        return { response: 'rollover',
          scrub: Math.min(2.2, .5 * (h / R) * (h / R)) };
    }
    // Drive70 lane10: a small roundish loose stone just above
    // climbM wall-stopped light gaadi with house crash law —
    // scooter pinned forever on a 14cm stone (median scattered
    // stone h~.13, ~240 of them), cycle/bike/sedan on 20cm.
    // Real wheel (R .23-.33) bumps over a point stone that size:
    // violent, not a wall. Band = climbM..stoneBumpM, shape-gated
    // so only loose stones qualify: footprint <=.35 and roundish
    // (thinM >= .75*footprintR; circle stone thinM=footprintR).
    // Ford kerb (thin .17/fp .31=.55), wash slab (.43/.72=.60)
    // and earth bund (material) keep blocking light gaadi, and
    // .25-.29 stones still block scooter/auto/cycle as before.
    // Excess-height scrub (cap 2.2, speed-aware upstream): crawl
    // + throttle wins, road speed pays real dv; rockBump lift
    // follows the same response, so travel/pitch/roll arrive too.
    if (c.material === 'stone' && c.thinM !== undefined
        && c.footprintR <= .35 && c.thinM >= .75 * c.footprintR
        && h <= p.stoneBumpM + H_EPS) {
      // Drive81 lane06: +.5h base term (same as climb band above).
      // Without it scrub FELL 62-94% crossing climbM (sedan stone
      // h.179 scrub .116 -> h.181 scrub .006): a bigger stone cost
      // less than a smaller one, near-ghost at bump-band entry.
      // Now continuous at climbM and monotonic in h. Excess coeff
      // 5 -> 3.5 so scrub at stoneBumpM stays ~the old values
      // (cycle h.20 coast pin props70 preserved, not rebased).
      const scrub = Math.min(2.2,
        (2.6 * Math.max(0, h - .2) + .5 * Math.max(0, h)
          + 3.5 * Math.max(0, h - p.climbM))
          * Math.sqrt(2100 / p.massKg));
      return { response: 'rollover', scrub };
    }
    if (canPush) return { response: 'push', scrub: pushScrub(p, h) };
    return { response: 'block', scrub: 0 };
  }
  if (c.cls === 'hard' || c.cls === 'pushable') {
    // Drive79 laneK: baad field fence (posts .11 + two rails,
    // capsule r.06 (Drive126; was .12), top .95-1.15, role 'baad')
    // wall-stopped EVERY
    // gaadi with house crash law — a 5.2t truck dead-stopped by a
    // wooden rail fence it would splinter through. Heavy/mid
    // gaadi (mass >= 900: tractor/truck/pickup/lorry/sedan) crash
    // through with scrub graded by mass (cap 2.2, speed-aware
    // upstream: crawl+throttle shoves through, road speed pays
    // real dv, never a dead stop). Light gaadi (auto/scooter/
    // bike/cycle) still meet a fence that stops them — use the
    // gate gap. Hero/NPC/horse never reach here (no vehicle =
    // hard contact; horse jump law reads the collider directly),
    // so the fence still stops a grounded gallop and a walker.
    // Caps keep a mis-tagged wall honest: thin + low span only
    // (footprintR is capsule length, meaningless here). Visual
    // is baked dressing, same known limit as breakaway signs:
    // response only, no splinter visual yet.
    if (c.role === 'baad' && c.thinM !== undefined
        && c.thinM <= .15 + H_EPS && c.y1 - c.y0 <= 1.3 + H_EPS
        && p.massKg >= 900) {
      const scrub = Math.min(2.2,
        (.55 + .8 * Math.max(0, h)) * Math.sqrt(2100 / p.massKg));
      return { response: 'push', scrub };
    }
    // Drive64 lane18 (Ratin: road objects must not act as walls):
    // a 6cm sign post / 5cm board / 9cm ford post wall-stopped
    // every gaadi with house crash law. Real ones bend/snap:
    // push-through + scrub graded by thinness and vehicle mass
    // (truck barely pays, cycle/scooter pay hard, capped 2.2 like
    // knockScrub — slowed, never dead-stopped on a post). Hero/NPC
    // never reach here (no vehicle = legacy hard contact), and
    // the caps keep walls/trees/poles (thin/footprint/span) and
    // any untagged prop exactly as before. NOTE: visual is still
    // static baked dressing — response only until signs get a
    // dynamic fall visual; see lane18 REPORT.
    // Drive67 lane10: caps widened thin .10->.15, span 1.75->2.75
    // so the other thin village poles snap too (bijuka scarecrow
    // r.15/2.45m in the field, kirana awning posts r.07/2.7m,
    // clothesline poles r.045/2.6m, kingfisher perch r.09) — all
    // wall-stopped a truck exactly like the sign did. Guardrails
    // still bite: electric pole (r.12 but 7m span) and tubewell
    // starter pole (r.12, 3.5m) block on span, trees/house walls
    // on thin/footprint, parapets are untagged concrete.
    if (c.role === 'breakaway' && c.thinM !== undefined
        && c.thinM <= .15 + H_EPS && c.footprintR <= .90
        && c.y1 - c.y0 <= 2.75 + H_EPS) {
      const scrub = Math.min(2.2,
        (.30 + 5 * c.thinM) * Math.sqrt(2100 / p.massKg));
      return { response: 'push', scrub };
    }
    // Drive87 lane COLLISION: milestone momentum. Drive86 made the
    // .42x.69 whitewashed marker solid (was ghost) — but hard for
    // EVERY gaadi meant an 11t bus / 5.2t truck dead-stopped on a
    // roadside stone with house crash law (Ratin: small white
    // rocks/cones not walls; collisions momentum-realistic). A
    // set-in-ground concrete marker cracks/topples under a heavy
    // gaadi (>=1750kg: rpickup/pickup/lorry/thar/tractor/truck/
    // ptruck/bus): push-through + mass-graded scrub, never a dead
    // stop. Light gaadi + sedan still meet it solid (a sedan
    // hitting set concrete is a real stop), hero/NPC solid (no
    // vehicle law). Caps keep a mis-tagged wall honest. Visual is
    // baked dressing, same known limit as baad/breakaway.
    if (c.role === 'milestone' && c.thinM !== undefined
        && c.thinM <= .25 + H_EPS && c.footprintR <= .4
        && c.y1 - c.y0 <= .95 + H_EPS && p.massKg >= 1750) {
      const scrub = Math.min(2.2,
        (.9 + .8 * Math.max(0, h)) * Math.sqrt(2100 / p.massKg));
      return { response: 'push', scrub };
    }
    // Drive89 lane COLLISION: soft stacks + porch posts were the
    // last house-walls. Haystack (straw r1.69/3.2m) and dung-cake
    // stack (1.2m, vehiclePushable since Drive32 but span>.95 cap
    // kept it a wall) dead-stopped an 11t bus like brick; a 12cm
    // wooden veranda post / front rail dead-stopped the pickup
    // that had just reversed onto the porch (Ratin: rear tyres
    // onto porch, collisions momentum-realistic). Role-gated so
    // untagged solids are unchanged: softstack (straw/dung only,
    // footprint/span caps) yields to sedan+ mass with heavy
    // bogging scrub graded by height/mass; porchpost (thin wood,
    // thin/footprint/span caps) snaps for >=900kg, light gaadi
    // still meet it solid. Hero/NPC never reach here. Visuals
    // baked dressing, same known limit as baad/breakaway.
    // Drive90 lane6: Drive89 caps (fp<=1.9/span<=3.4) were the
    // UNSCALED spec, but place() multiplies by placement scale:
    // core haystacks s1.15/1.2 (fp1.94/2.03, span3.68/3.84) and all
    // 8 far haystacks s1.2-1.5 (fp2.09-2.61, span3.72-4.65) stayed
    // brick walls for a bus — the law fired on 1 of 12 stacks.
    // Caps now cover the shipped scaled band (fp<=2.75/span<=4.8;
    // a mis-tagged bigger solid still blocks), and scrub pays for
    // plow DEPTH (footprint) as well as height, cap 3.2: far-max
    // stack raw sedan 3.20 (bogging) / pickup 3.95->3.2 / truck
    // 2.51 / bus 1.73, speed-aware upstream so crawl+throttle
    // shoves through and road speed pays real dv, never a wall.
    if (c.role === 'softstack'
        && (c.material === 'straw' || c.material === 'dung')
        && c.footprintR <= 2.75 && c.y1 - c.y0 <= 4.8 + H_EPS
        && p.massKg >= 1250) {
      const scrub = Math.min(3.2,
        (.9 + .55 * Math.max(0, h)
          + .35 * Math.max(0, c.footprintR - 1.2))
          * Math.sqrt(2100 / p.massKg));
      return { response: 'push', scrub };
    }
    if (c.role === 'porchpost' && c.thinM !== undefined
        && c.thinM <= .15 + H_EPS && c.footprintR <= .35
        && c.y1 - c.y0 <= 2.75 + H_EPS && p.massKg >= 900) {
      const scrub = Math.min(2.2,
        (.30 + 5 * c.thinM) * Math.sqrt(2100 / p.massKg));
      return { response: 'push', scrub };
    }
    // Drive94 lane COLLISION: hinged door leaves (14 dwellings,
    // main.ts addHouseDoor) were untagged hard wood — a 5cm panel
    // (hd .05, leaf .84-1.72m, span 1.92-2.78) wall-stopped every
    // gaadi incl. an 11t bus, so mounting the porch then meeting
    // the open leaf was a house wall again (Ratin: houses not
    // walls, collisions momentum-realistic). A wooden leaf snaps
    // off its hinges for >=900kg (sedan+; same mass gate/scrub as
    // porchpost); light gaadi still meet it solid, hero/NPC never
    // reach here. Caps keep a mis-tagged wall honest: thin panel
    // only (wall segments thin .09-.14 but footprint 1.65-6.26 and
    // no role), span <=2.9 (haveli leaf 2.78). Visual leaf stays
    // hinged (baked-dressing limit as baad/breakaway); scrubFx
    // answers the snap.
    if (c.role === 'doorleaf' && c.thinM !== undefined
        && c.thinM <= .08 + H_EPS && c.footprintR <= .90
        && c.y1 - c.y0 <= 2.9 + H_EPS && p.massKg >= 900) {
      const scrub = Math.min(2.2,
        (.30 + 5 * c.thinM) * Math.sqrt(2100 / p.massKg));
      return { response: 'push', scrub };
    }
    // Small low solid = rock/kerb/post base: roll over it. Tall
    // thin things (pole, tree, house wall) stay walls: height
    // gate, not just footprint, decides.
    // Drive90 lane6: footprintR of a capsule/obb is its LENGTH,
    // so a low LONG kerb wall-stopped everyone: bridge wing walls
    // (.44 wide, top .30, footprint 1.77) dead-stopped pickup/
    // truck/bus clipping the bridge corner (Ratin: bridge wall/
    // stuck). A thin (<=.30 half-width) concrete/brick solid at
    // or below this gaadi's rollOverM is a kerb it mounts, length
    // irrelevant — same lesson as baad. Parapets (h .88/.605)
    // stay containment walls for all; sedan/scooter rollOverM
    // (.15/.10) still stops them on the .30 wing wall. Scrub
    // clamped >=0 (buried tops handled above).
    if (h <= p.rollOverM + H_EPS && (c.footprintR <= p.smallR
        || (c.thinM !== undefined && c.thinM <= .30 + H_EPS
          && (c.material === 'concrete' || c.material === 'brick')))) {
      const scrub = 3.2 * Math.max(0, h) * Math.sqrt(2100 / p.massKg);
      return { response: 'rollover', scrub };
    }
    if (canPush) return { response: 'push', scrub: pushScrub(p, h) };
    return { response: 'block', scrub: 0 };
  }
  return { response: 'block', scrub: 0 };
}

function pushScrub(p: ObstacleProfile, h: number): number {
  // Shoving a crate/sack stack: real decel, never a dead stop
  // for a 2-5 t vehicle; taller stack = more work.
  return Math.min(2.2, (0.7 + h) * Math.sqrt(2100 / p.massKg));
}

/** Drive62 lane04: scrub for a KNOCKABLE prop (crate/sacks/charpai,
 *  colliders.ts knockable flag). Heavy gaadi already paid pushScrub
 *  via obstacleResponse 'push'; light ones (auto/scooter/sedan/bike/
 *  cycle) used to wall-stop — now they knock the prop aside and pay
 *  the same shove decel instead (cap 2.2 m/s^2: a scooter hitting
 *  grain sacks slows hard, never dead-stops on a sack). */
export function knockScrub(id: VehicleId, c: ObstacleContact,
    speedMps?: number): number {
  // Drive71 lane10: every gaadi on the knock path in
  // colliders.ts) paid pushScrub — (0.7+h)*sqrt(2100/m) capped
  // 2.2 — so EVERY knockable saturated the cap for cycle/
  // scooter/auto/bike: a 12kg charpai (.53m wood) scrubbed an
  // auto exactly like 100kg grain sacks (.85m burlap), and the
  // auto's 2.2 decel exceeded its 1.55 full-throttle accel at
  // road speed. Grade by prop bulk (height x footprint, footprint
  // capped so a long charpai is not a wall) and material mass
  // feel (burlap grain > wood > cardboard parcels): sacks still
  // cap a cycle and nearly stop a scooter at crawl, a crate/
  // charpai costs a light gaadi a hard shove, not a wall in
  // decel form. Heavy gaadi overpaid too (pickup coast 3 m/s
  // through a 15kg crate exited 2.08, dv .92; truck through
  // parcels scrub 1.26 for 20kg cardboard): a knockable prop
  // moves away, so its scrub is a graded shove, not the
  // bulldoze pushScrub — that law stays for non-knockable
  // vehiclePushable solids via obstacleResponse. Speed-aware
  // upstream as before.
  const bulk = .10 + .38 * Math.max(0, obstacleHeight(c))
    * Math.min(1, Math.max(0, c.footprintR));
  const matK = c.material === 'burlap' ? 1.15
    : c.material === 'wood' ? .8
    : c.material === 'cardboard' ? .55
    : c.material === 'plastic' ? .3 : .9;
  const raw = Math.min(2.2, bulk * matK
    * Math.sqrt(2100 / OBSTACLE_PROFILE[id].massKg));
  return scrubAtSpeed(raw, speedMps);
}

/** Drive67 lane10: scrub dedup key — ONE scrub per physical prop
 *  per substep. Collider ids are `group:part` (curve-sign-x:post +
 *  :board are one sign; field-3:bund-0/-1/-2 are one bund ring;
 *  ford-kerb:-1,0.00.. is one kerb line), so main.ts dedups scrub
 *  on the group, not the part. Before, a truck through a curve
 *  sign paid post+board scrub twice for one snap, and bund-corner
 *  crossings paid two bund runs. Ids without ':' are their own
 *  group. Distinct props keep distinct groups (stone-5:stone,
 *  crate@x,z:crate), so a field of rocks still scrubs per rock. */
export const scrubGroupKey = (id: string): string => {
  const i = id.indexOf(':');
  return i > 0 ? id.slice(0, i) : id;
};

/** Drive69 lane10: leading-circle scrub gate for traffic/parked
 *  bodies (resolveBodyWorld). Player resolveWorld has charged
 *  scrub since Drive67 (leading footprint circle only, one per
 *  prop group); traffic/parked resolve passed vehicle+speed but
 *  NO onScrub, so colliders.ts dropped the scrub on the floor —
 *  traffic bulldozed crates/sacks/signs/rocks at zero cost and a
 *  shoved parked gaadi slid through a sack stack for free, while
 *  the player paid for the same contact. Same law, body form:
 *  scrub only from the footprint circle leading in the body's
 *  velocity direction (nose forward, tail in reverse; a pure
 *  lateral shove is a glancing side-swipe, no scrub — player
 *  parity), caller dedups per scrubGroupKey and checks closing. */
export const bodyScrubApplies = (off: number, half: number,
  velFwd: number, velMag: number): boolean =>
  velMag > .05 && Number.isFinite(off) && Number.isFinite(velFwd)
  && off * (velFwd / velMag) >= half - .01;

/** Drive91 lane COLLISION: visual answer for response-only laws.
 *  Softstack plow / breakaway+baad+porchpost snap / milestone
 *  topple / bridge-kerb mount changed speed only — the gaadi
 *  ghosted through an intact haystack/sign/kerb with no dust, no
 *  shake (integrator worst-list: "response only, no snap/plow
 *  visual"). Baked merged visuals still cannot fall apart
 *  code-only, but the CONTACT can answer: pure law here, main.ts
 *  spawns from its existing dust pool + chase trauma, throttled
 *  per collider id by intervalS (substeps are 60/s; unthrottled
 *  would flood the 700-particle pool and pin trauma at 1 —
 *  trauma decays 1.4/s, so continuous plow .04 per .12s settles
 *  ~.24, shake ~trauma^2 = .06, a shudder not a crash).
 *  kind: 'straw' = ochre crop dust, 'grey' = concrete/wood snap
 *  dust (smoke-grey pool colour), 'earth' = surface dust.
 *  Null = no FX: block (wall law owns impact), crawl <0.5 m/s
 *  (a shove, not a plow), ordinary bund/rock rollover (tyre
 *  lift + skid dust already answer those), knockable props
 *  (dynamic visual already moves). Speed-graded, capped. */
export interface ScrubFx {
  dust: number; strength: number;
  kind: 'straw' | 'grey' | 'earth';
  trauma: number; intervalS: number;
}
export function scrubFx(
  c: { role?: string; material?: string; cls: string },
  response: ObstacleResponse, speedMps: number,
): ScrubFx | null {
  const v = Math.abs(speedMps);
  if (response === 'block' || !Number.isFinite(v) || v < .5)
    return null;
  const g = Math.min(1, v / 9); // 0..1 grade, full by ~32 km/h
  if (c.role === 'softstack' && response === 'push')
    return { dust: 3 + Math.round(3 * g), strength: .5 + .8 * g,
      kind: c.material === 'dung' ? 'earth' : 'straw',
      trauma: .02 + .03 * g, intervalS: .12 };
  if (response === 'push' && (c.role === 'breakaway'
      || c.role === 'baad' || c.role === 'porchpost'
      || c.role === 'milestone' || c.role === 'smallprop'
      || c.role === 'doorleaf'))
    // Snap/topple burst: interval .6s > pass-through time of a
    // thin prop, so one burst per prop, never a dust hose.
    return { dust: 5 + Math.round(6 * g), strength: .6 + .8 * g,
      kind: c.role === 'milestone' ? 'grey' : 'earth',
      trauma: .08 + .14 * g, intervalS: .6 };
  if (response === 'rollover' && c.cls === 'hard'
      && (c.material === 'concrete' || c.material === 'brick'))
    // Bridge wing-wall kerb mount (Drive90 law): concrete scrape
    // puff + thump-grade trauma, once per mount (interval .35s).
    return { dust: 2 + Math.round(3 * g), strength: .4 + .6 * g,
      kind: 'grey', trauma: .04 + .06 * g, intervalS: .35 };
  return null;
}
