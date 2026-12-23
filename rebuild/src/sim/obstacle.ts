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
   *  >= climbM; heavy gaadi = climbM (already roll the biggest
   *  scattered stone .29). Light caps stay below the .25-.29
   *  stones that must still block them. */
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
  pickup:  { massKg: MASS.pickup,  climbM: .40, rollOverM: .32, smallR: .45, pushMassKg: 900, stoneBumpM: .40, wheelRF: .364, wheelRR: .364, drivenAxle: 'rear' },
  auto:    { massKg: MASS.auto,    climbM: .22, rollOverM: .18, smallR: .35, pushMassKg: 1400, stoneBumpM: .26, wheelRF: .27, wheelRR: .27, drivenAxle: 'rear' },
  scooter: { massKg: MASS.scooter, climbM: .12, rollOverM: .10, smallR: .22, pushMassKg: 1400, stoneBumpM: .17, wheelRF: .23, wheelRR: .23, drivenAxle: 'rear' },
  cycle:   { massKg: MASS.cycle,   climbM: .14, rollOverM: .12, smallR: .22, pushMassKg: 1400, stoneBumpM: .20, wheelRF: .298, wheelRR: .332, drivenAxle: 'rear' },
  // Drive59 integrator w05xw07: sedan low car (bund-block, gap entry),
  // lorry mini-truck climbs like pickup, bike like scooter+.
  sedan:   { massKg: MASS.sedan,   climbM: .18, rollOverM: .15, smallR: .35, pushMassKg: 1400, stoneBumpM: .24, wheelRF: .31, wheelRR: .31, drivenAxle: 'front' },
  lorry:   { massKg: MASS.lorry,   climbM: .40, rollOverM: .32, smallR: .45, pushMassKg: 900, stoneBumpM: .40, wheelRF: .268, wheelRR: .268, drivenAxle: 'rear' },
  bike:    { massKg: MASS.bike,    climbM: .14, rollOverM: .12, smallR: .22, pushMassKg: 1400, stoneBumpM: .20, wheelRF: .309, wheelRR: .309, drivenAxle: 'rear' },
};

/** Low props only: crate .64 / sacks .85 / charpai .53 push;
 *  handpump 1.43 / dung stack 1.2 stay walls (see header). */
export const PUSH_MAX_TOP_M = .95;

/** Drive72 lane05 square-riser step cap for one axle, m. Driven
 *  axle torque about the riser corner (~W*sqrt(2Rh-h^2)) mounts
 *  h <= .60R; a pushed (non-driven) axle, shoved by the driven
 *  one, h <= .55R; absolute cap .36 so the peepal ring (.39) and
 *  anything taller stays a wall for everyone. Tractor: rear .36
 *  (abs cap), front .300 — mounts veranda .286 either way, mounts
 *  chabutra .32 / haveli plinth .34 rear-first only. Pickup/truck
 *  rear .218/.216: a small 21cm step rear-first, veranda kerb
 *  blocks. Every other cap sits under the .20 slab bypass, so no
 *  light gaadi behaviour moves. Axle absent = driven axle
 *  (classification-only callers; main passes travel direction). */
export const STEP_ABS_CAP_M = .36;
export type Axle = 'front' | 'rear';
export function stepCapM(id: VehicleId, axle?: Axle): number {
  const p = OBSTACLE_PROFILE[id];
  const a = axle ?? p.drivenAxle;
  const R = a === 'front' ? p.wheelRF : p.wheelRR;
  return Math.min(STEP_ABS_CAP_M, (a === p.drivenAxle ? .60 : .55) * R);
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

function obstacleResponseRaw(
  id: VehicleId, c: ObstacleContact, axle?: Axle,
): { response: ObstacleResponse; scrub: number } {
  const p = OBSTACLE_PROFILE[id];
  const h = obstacleHeight(c); // exposed height, datum-free for earth/stone
  if (!Number.isFinite(h) || !Number.isFinite(c.footprintR))
    return { response: 'block', scrub: 0 };
  // Push cap is on the prop's own height (span), not absolute top:
  // a crate on a plinth is still a .64 crate (same datum flip).
  const canPush = !!c.vehiclePushable && p.massKg >= p.pushMassKg
    && c.y1 - c.y0 <= PUSH_MAX_TOP_M + H_EPS;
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
      && c.y1 - c.y0 <= PUSH_MAX_TOP_M + H_EPS
      && c.thinM <= .75
      && (c.footprintR <= .85 || (c.thinM <= .5 && c.footprintR <= 1.7))) {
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
    // Terrain climbs (w12 material gate): earth bund/khal, stone —
    // SLOPES, judged by climbM. Built platforms are square risers,
    // judged by wheel radius below (Drive72 lane05).
    if ((c.material === 'earth' || c.material === 'stone')
        && h <= p.climbM + H_EPS) {
      // Scrub grows with crest height, shrinks with mass: tractor
      // (2600 kg) over .34 bund ~0.33 m/s^2, truck (5200) ~0.23,
      // pickup (2100) ~0.36. Torque pays, momentum helps; body
      // pitch comes from heightAt/suspension riding the profile.
      const scrub = 2.6 * Math.max(0, h - .2) * Math.sqrt(2100 / p.massKg);
      return { response: 'rollover', scrub };
    }
    // Drive72 lane05: built platform square riser (house veranda
    // .286 concrete, chaupal chabutra .32 mud, haveli plinth .34
    // mud). Was: material gate blocked EVERY vehicle — a 28.6cm
    // platform edge judged like the 2.84m wall behind it, tractor
    // rear tyre R .827 reversing onto the porch included. Now the
    // leading axle's tyre radius decides (stepCapM): tractor
    // mounts, pickup/truck mount a small 21cm step rear-first,
    // light gaadi still meet a visible kerb. Gates keep it honest:
    // steppable only (climbable furniture unchanged), built
    // materials only, ground-based only (y0<=.02; stacked floors
    // y0 .29/.34 excluded), h<=climbM as well as the step cap.
    // Wall/posts/porch-mass behind the platform are hard colliders
    // and still block the body — mount the porch, never the house.
    // Scrub graded by (h/R)^2 and mass (torque pays): tractor rear
    // veranda .32, front .74, pickup rear 21cm step 1.00 m/s^2 raw,
    // speed-aware upstream so crawl+throttle always wins.
    // Per-tyre lift follows the same gate (rockBump platformLiftAt)
    // so the tyre rides ON the platform, never sinks through it.
    if (c.cls === 'steppable' && c.y0 <= .02
        && (c.material === 'concrete' || c.material === 'mud'
          || c.material === 'brick')
        && h > .2 && h <= Math.min(stepCapM(id, axle), p.climbM) + H_EPS) {
      const a = axle ?? p.drivenAxle;
      const R = a === 'front' ? p.wheelRF : p.wheelRR;
      const scrub = Math.min(2.2,
        3 * (h / R) * (h / R) * Math.sqrt(2100 / p.massKg));
      return { response: 'rollover', scrub };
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
      const scrub = Math.min(2.2,
        (2.6 * Math.max(0, h - .2) + 5 * Math.max(0, h - p.climbM))
          * Math.sqrt(2100 / p.massKg));
      return { response: 'rollover', scrub };
    }
    if (canPush) return { response: 'push', scrub: pushScrub(p, h) };
    return { response: 'block', scrub: 0 };
  }
  if (c.cls === 'hard' || c.cls === 'pushable') {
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
    // Small low solid = rock/kerb/post base: roll over it. Tall
    // thin things (pole, tree, house wall) stay walls: height
    // gate, not just footprint, decides.
    if (h <= p.rollOverM + H_EPS && c.footprintR <= p.smallR) {
      const scrub = 3.2 * h * Math.sqrt(2100 / p.massKg);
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
