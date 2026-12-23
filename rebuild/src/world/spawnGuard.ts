// Drive63 lane03 (P1-7) — 1-9 / touch-gaadi vehicle spawn placement
// guard. Before this, poseClear (main.ts) only tested legacy
// colliders + fleet + NPCs: nothing stopped a fresh gaadi spawning
// in the canal/johad (water has no collider), in deep mud, on a
// canal bank, inside a building's visual footprint where the wall
// segments/floor left a gap a small vehicle fits through (eaves,
// veranda, door swing), or on an animal (role:'animal' colliders
// never enter the legacy view). findClearPose also searched only 13
// sparse offsets, so a blocked candidate usually meant a flat
// refusal with a generic "jagah nahi hai" even when open ground was
// a few metres away.
//
// Law: a spawn pose is valid only if the whole footprint (dense
// centreline circles x lateral edges, same footprintOffsets as
// contact) is clear of building visual OBBs, standing water, deep
// mud and steep bank slope — on top of main.ts poseClear (props,
// walls, fleet, traffic, NPCs, animals). If the asked-for spot is
// invalid, search expanding rings for the nearest valid open ground
// (mild preference for near-road/track ground) and say so honestly;
// if nothing within range is valid, refuse with the real reason.
// Pure + DOM-free: main.ts injects its poseClear/LOS as `classify`.
import { buildingObbDist, waterDepthAt, mudDepthAt, heightAt,
  roadDist, trackQuery, surfaceAt, LOOP } from './height.ts';
import { footprintOffsets } from '../sim/collision.ts';

export type SpawnBlock =
  'building' | 'water' | 'mud' | 'slope' | 'prop' | 'blocked';

export interface SpawnFootprint { half: number; r: number }

/** Standing water deeper than this under any footprint sample =
 *  no spawn. Ford causeway centre measures .024 m (drivable slab,
 *  surface 'ford'); canal bed .65 / johad 1.0 / ford edges .13+. */
export const SPAWN_WATER_MAX_M = .03;
/** Soft layer deeper than this = bogged on arrival (canal silt .12,
 *  inner bank .08, johad clay .25, flooded paddy .08; ford gravel
 *  .03 and sand track .04 stay spawnable). */
export const SPAWN_MUD_MAX_M = .05;
/** Height range across the footprint beyond this = bank/roof-edge
 *  slope, not open ground (canal bank ~1.12, johad rim ~1.32 over a
 *  truck footprint; road/field/ford <= .40). */
export const SPAWN_SLOPE_MAX_M = .85;
/** Clearance kept between footprint edge samples and a building
 *  visual OBB (eaves/porch included — never under the roofline). */
export const SPAWN_BUILDING_CLEAR_M = .1;
/** Relocation search radius from the asked-for candidate. */
export const SPAWN_SEARCH_MAX_M = 16;

/** Footprint sample points: dense centreline offsets x lateral
 *  edges/centre, so corners and sides are judged, not just the
 *  spine. Exported for tests. */
export function spawnSamples(x: number, z: number, heading: number,
                             fp: SpawnFootprint): [number, number][] {
  const fx = Math.sin(heading), fz = Math.cos(heading);
  const lx = fz, lz = -fx, out: [number, number][] = [];
  for (const off of footprintOffsets(fp.half, fp.r))
    for (const lat of [-fp.r, 0, fp.r])
      out.push([x + fx * off + lx * lat, z + fz * off + lz * lat]);
  return out;
}

/** Ground/geography blockers only (building footprint, water, mud,
 *  slope). Props/walls/fleet/people are main.ts poseClear's half;
 *  both must pass. Null = open ground. */
export function spawnGroundBlock(x: number, z: number, heading: number,
                                 fp: SpawnFootprint): SpawnBlock | null {
  if (!isFinite(x) || !isFinite(z) || !isFinite(heading)) return 'blocked';
  const pts = spawnSamples(x, z, heading, fp);
  for (const [px, pz] of pts)
    if (buildingObbDist(px, pz) < SPAWN_BUILDING_CLEAR_M) return 'building';
  for (const [px, pz] of pts)
    if (waterDepthAt(px, pz) > SPAWN_WATER_MAX_M) return 'water';
  for (const [px, pz] of pts)
    if (mudDepthAt(px, pz) > SPAWN_MUD_MAX_M) return 'mud';
  let mn = Infinity, mx = -Infinity;
  for (const [px, pz] of pts) {
    const h = heightAt(px, pz);
    if (h < mn) mn = h;
    if (h > mx) mx = h;
  }
  if (mx - mn > SPAWN_SLOPE_MAX_M) return 'slope';
  return null;
}

export const SEED_MUD_MAX_M = .01;
/** Drive75 sedan-reeds fix: seeded fleet ground must be DRY, stricter
 *  than a player spawn. The sedan seed relocated onto johad clay
 *  (surface 'johad', mud .047) because spawnGroundBlock allows mud
 *  <= .05 and never reads surface kind. Seed accept gate: no
 *  water/johad/mud surface, no standing water, mud <= .01 at any
 *  footprint sample — relocation can never land wet. */
export function seedDryBlock(x: number, z: number, heading: number,
                             fp: SpawnFootprint): SpawnBlock | null {
  const base = spawnGroundBlock(x, z, heading, fp);
  if (base) return base;
  for (const [px, pz] of spawnSamples(x, z, heading, fp)) {
    const kind = surfaceAt(px, pz).kind;
    if (kind === 'water' || kind === 'johad') return 'water';
    if (kind === 'mud' || mudDepthAt(px, pz) > SEED_MUD_MAX_M)
      return 'mud';
    if (waterDepthAt(px, pz) > 0) return 'water';
  }
  return null;
}

/** Metres from the nearest road/track edge (0 on road, shoulder or
 *  track). Relocation prefers ground near a route without demanding
 *  the traffic lane itself. */
export function spawnRouteEdgeDist(x: number, z: number): number {
  const track = trackQuery(x, z);
  const d = Math.min(roadDist(x, z) - LOOP.roadHalf,
                     track.d - track.half);
  return Math.max(0, Math.min(d, 40));
}

export interface SpawnSearch {
  /** Chosen pose, or null = refuse (nothing valid in range). */
  pose: { x: number; z: number } | null;
  /** Why the asked-for candidate was invalid (null = it was fine). */
  fromBlock: SpawnBlock | null;
  /** Metres the pose moved from the candidate (0 = as asked). */
  dist: number;
  relocated: boolean;
}

/** Nearest-valid search. `classify(x,z)` returns null for a valid
 *  pose, else the block reason (ground + props + LOS, caller's
 *  composition). The candidate itself is tried first and returned
 *  untouched when valid — relocation never happens gratuitously.
 *  Rings expand deterministically in the heading frame; candidates
 *  are scored by distance plus a mild route-proximity term so a
 *  bank/field-edge spot near the road beats an equally near spot
 *  deep in a field, but never by teleporting far. */
export function searchSpawnPose(
  x: number, z: number, heading: number,
  classify: (x: number, z: number) => SpawnBlock | null,
  maxDist = SPAWN_SEARCH_MAX_M,
): SpawnSearch {
  const fromBlock = classify(x, z);
  if (!fromBlock)
    return { pose: { x, z }, fromBlock: null, dist: 0, relocated: false };
  const fx = Math.sin(heading), fz = Math.cos(heading);
  const lx = fz, lz = -fx;
  let best: { x: number; z: number; dist: number; score: number } | null =
    null;
  for (const ring of [1.5, 3, 4.5, 6, 7.5, 9, 11, 13, 16]) {
    if (ring > maxDist) break;
    // A farther ring can only win on route preference, worth at
    // most ~3 m of score; stop once it cannot beat the incumbent.
    if (best && ring > best.score + 3) break;
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * Math.PI * 2;
      const lat = Math.cos(a) * ring, fwd = Math.sin(a) * ring;
      const cx = x + lx * lat + fx * fwd, cz = z + lz * lat + fz * fwd;
      if (classify(cx, cz)) continue;
      const score = ring + .3 * Math.min(spawnRouteEdgeDist(cx, cz), 10);
      if (!best || score < best.score)
        best = { x: cx, z: cz, dist: ring, score };
    }
  }
  if (!best)
    return { pose: null, fromBlock, dist: 0, relocated: false };
  return { pose: { x: best.x, z: best.z }, fromBlock,
           dist: best.dist, relocated: true };
}

const BLOCK_LABEL: Record<SpawnBlock, string> = {
  building: 'ghar ke andar/chhat ke neeche',
  water: 'paani mein',
  mud: 'keechad mein',
  slope: 'dhalaan pe',
  prop: 'samaan/gaadi se takra ke',
  blocked: 'band jagah mein',
};

/** Honest HUD line when the gaadi was moved to open ground. */
export function spawnRelocatedMsg(id: string, dist: number,
                                  fromBlock: SpawnBlock | null): string {
  const why = fromBlock ? BLOCK_LABEL[fromBlock] : 'wahan';
  return `Gaadi ${why} nahi khadi ho sakti — ${Math.round(dist)}m door ` +
    `khuli jagah pe khadi ki: ${id}`;
}

/** Honest HUD line when no valid ground is in range: name the real
 *  blocker and where to go, instead of a generic refusal. */
export function spawnRejectMsg(fromBlock: SpawnBlock | null,
                               coarse: boolean): string {
  const key = coarse ? '🚗' : '1-9';
  switch (fromBlock) {
    case 'building':
      return `Ghar ke andar gaadi nahi aayegi — bahar khuli jagah ya ` +
        `road pe jaake ${key} dabao`;
    case 'water':
      return `Paani mein gaadi nahi khadi hogi — kinare ya road pe ` +
        `jaake ${key} dabao`;
    case 'mud':
      return `Keechad mein gaadi phas jayegi — pakki jagah ya road ` +
        `pe jaake ${key} dabao`;
    case 'slope':
      return `Dhalaan pe gaadi nahi khadi hogi — samtal jagah ya ` +
        `road pe jaake ${key} dabao`;
    case 'prop':
      return `Yahan samaan/gaadi hai — thoda aage khuli jagah pe ` +
        `jaake ${key} dabao`;
    default:
      return `Jagah nahi hai — thoda aage khuli jagah pe jaake ${key} dabao`;
  }
}
