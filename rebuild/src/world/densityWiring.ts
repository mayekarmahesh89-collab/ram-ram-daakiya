// Drive62 lane05 — density canPlace() wiring into authoring.
//
// density.ts shipped as a pure law with ZERO callers: every new
// prop/vehicle/building could still be authored into the chaupal
// crush and nothing objected. This module is the adapter layer:
// it turns the real authored registries into density Placed[]
// (single sources only, no copied coordinates) and exposes
//   canPlaceNew(c)  — the gate NEW fixed authoring must pass
//   densityAudit()  — grandfathered violations, report-only
// Fixed authored sets are gated at TEST time (densityWiring.test.ts
// ratchet), never dropped at runtime: silently losing a seeded
// fleet vehicle or a curve sign is worse than congestion.
// Rejection samplers gate at runtime instead (trees.ts placeTrees).
//
// Radii are measured/derived, not guessed:
//  building  area-equivalent r = 2*sqrt(hw*hd/pi) (footprint area
//            preserved; circumscribed hypot(hw,hd) would double-
//            count the empty corners of a 13x9.5m house)
//  prop      PROP_SPOTS r*s (r=0 stacked crate excluded: it rests
//            ON the crate below, same x/z by construction)
//  vehicle   hypot(wheelbase/2+wheelR, track/2+wheelR) from SPECS
//  sign      .15 post (boards are overhead, y1.25-1.55 centre)
//  cone      CONE_R, cls roadProp (knockable, road-exempt)
//
// NOT in authoredPlaced() (no pure-data single source to adapt
// without invasive extraction — see lane05 report): NPC cast
// (inline dialogue tuples in main.ts), animal homes (unexported
// SPEC in animals.ts, wander anchors not fixed placements),
// W70/chaupal/johad/tubewell detail sites and far haystacks/huts
// (inline place() literals in testLoop), seats/ladders/interior
// boxes (attached to buildings by construction), traffic/player
// parked (moving/player-chosen, poseClear-governed), stones/
// scrub/crops (sub-density-class dressing). canPlaceNew is
// therefore necessary, not sufficient: a pass does not prove a
// spot is clear of an NPC home or a moodha.
import { canPlace, audit, loopRoadSegs,
  type Placed, type RoadSeg, type Verdict } from './density.ts';
import { BUILDING_REGISTRY, PROP_SPOTS } from './buildings.ts';
import { PARKED_SEED } from './fleet.ts';
import { curveSigns } from './curveSigns.ts';
import { LOOP } from './height.ts';
import { SPECS } from '../sim/vehicles.ts';
import { coneSpots, CONE_R } from '../sim/roadProps.ts';

export const ROAD_SEGS: RoadSeg[] =
  loopRoadSegs(LOOP.a, LOOP.b, LOOP.roadHalf);

export const buildingPlaced = (): Placed[] => BUILDING_REGISTRY.map(b => {
  // Haveli Drive126 grew hd 3.5 -> 6.5 so the open darwaza courtyard
  // is a tree/height pad (visualHd). That disc is open ground, not a
  // blocking building: counting it newly flags parked sedan (8,26,
  // Drive75-pinned) and lorry (-14,31), both outside the walls.
  // Density disc stays the solid range so the ratchet stays 43.
  const hd = b.id === 'haveli' ? 3.5 : b.hd;
  return { id: b.id, cls: 'building' as const, x: b.x, z: b.z,
    r: 2 * Math.sqrt(b.hw * hd / Math.PI) };
});
export const propPlaced = (): Placed[] => PROP_SPOTS
  .filter(p => p.r > 0)
  .map(p => ({ id: `prop:${p.kind}@${p.x},${p.z}`, cls: 'prop' as const,
    x: p.x, z: p.z, r: p.r * p.s }));
export const parkedPlaced = (): Placed[] => PARKED_SEED.map(s => {
  const sp = SPECS[s.id];
  return { id: `parked:${s.id}`, cls: 'vehicle' as const, x: s.x, z: s.z,
    r: Math.hypot(sp.wheelbase / 2 + sp.wheelR, sp.track / 2 + sp.wheelR) };
});
/** 24 boards on 16 posts: chevron pairs are back-to-back on one
 *  post (curveSigns.test.ts pins this), so dedupe by spot or
 *  every shared post audits as a 0m self-collision. */
export const signPlaced = (): Placed[] => {
  const bySpot = new Map<string, Placed>();
  for (const s of curveSigns())
    bySpot.set(`${s.x.toFixed(2)},${s.z.toFixed(2)}`,
      { id: s.id, cls: 'roadProp', x: s.x, z: s.z, r: .15 });
  return [...bySpot.values()];
};
export const conePlaced = (): Placed[] => coneSpots(LOOP.b).map(c => ({
  id: c.id, cls: 'roadProp' as const, x: c.x, z: c.z, r: CONE_R }));

export const authoredPlaced = (): Placed[] => [
  ...buildingPlaced(), ...propPlaced(), ...parkedPlaced(),
  ...signPlaced(), ...conePlaced()];

/** Gate for NEW fixed authoring. Existing village is grandfathered
 *  (density.ts header): it audits dirty, so a candidate near the
 *  core will usually fail on a pre-existing neighbour — that is
 *  the congestion law working, not a bug. If a new site is
 *  intentionally clustered (kirana counter, chaupal moodhas),
 *  record the exemption in densityWiring.test.ts with a reason
 *  and raise AUDIT_BASELINE deliberately; do not bypass silently. */
export const canPlaceNew = (c: Placed): Verdict =>
  canPlace(c, authoredPlaced(), ROAD_SEGS);

/** Grandfathered violations in the authored set, report-only. */
export const densityAudit = (): string[] => audit(authoredPlaced(), ROAD_SEGS);

/** Ratchet baseline (Drive62 lane05, measured): audit() lines for
 *  authoredPlaced(). New authoring must not raise this; fixing a
 *  violation should lower it in the same change. Breakdown at
 *  baseline: buildings too close to each other/props they were
 *  deliberately sited beside (haveli/dakghar/house-b-nw core),
 *  props clustered by buildings, slalom cone pairs (3.2m < roadProp
 *  MIN_GAP 6, by design), one haystack in the road corridor.
 *  Exact per-set counts are pinned in densityWiring.test.ts. */
export const AUDIT_BASELINE = 43;
