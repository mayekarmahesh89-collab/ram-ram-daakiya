// No map congestion (Ratin 2026-12-22): spacing density budget.
// Pure placement law — every NEW prop/vehicle/animal/NPC spawn point is
// checked here before it is authored into the world. Existing authored
// village is grandfathered; audit() reports, canPlace() gates new content.
export type DensityClass = 'building'|'vehicle'|'animal'|'npc'|'prop'|'tree'|'roadProp';
export interface Placed { id: string; cls: DensityClass; x: number; z: number; r: number; }
export interface RoadSeg { x1: number; z1: number; x2: number; z2: number; halfWidth: number; }

// Minimum centre-to-centre gap (m) beyond both radii, by pair class.
export const MIN_GAP: Record<DensityClass, number> = {
  building: 6, vehicle: 4, animal: 3, npc: 1.2, prop: 1.5, tree: 4, roadProp: 6,
};
// Per 20x20m cell caps: count and blocking-footprint fraction.
export const CELL = 20;
export const CELL_MAX_COUNT = 14;
export const CELL_MAX_FOOTPRINT = 0.35; // buildings+vehicles+trees only
const BLOCKING: DensityClass[] = ['building','vehicle','tree'];
// Clear corridor: nothing but roadProp (knockable) inside road halfWidth+margin.
export const ROAD_MARGIN = 1.2;
// Open-space guarantee: any 40m disc in the core keeps >=55% free ground.
export const OPEN_DISC_R = 40, OPEN_MIN_FREE = 0.55;

const distSeg = (px:number,pz:number,s:RoadSeg) => {
  const dx=s.x2-s.x1, dz=s.z2-s.z1, L=dx*dx+dz*dz||1;
  const t=Math.max(0,Math.min(1,((px-s.x1)*dx+(pz-s.z1)*dz)/L));
  return Math.hypot(px-(s.x1+t*dx), pz-(s.z1+t*dz));
};
export interface Verdict { ok: boolean; reason?: string; }
export function canPlace(c: Placed, existing: Placed[], roads: RoadSeg[] = []): Verdict {
  for (const e of existing) {
    const need = c.r + e.r + Math.max(MIN_GAP[c.cls], MIN_GAP[e.cls]);
    if (Math.hypot(c.x-e.x, c.z-e.z) < need)
      return { ok:false, reason:`too close to ${e.id} (${e.cls}): need ${need.toFixed(1)}m` };
  }
  if (c.cls !== 'roadProp') for (const s of roads)
    if (distSeg(c.x,c.z,s) < s.halfWidth + ROAD_MARGIN + c.r)
      return { ok:false, reason:'inside road clear corridor' };
  const cell = existing.filter(e =>
    Math.floor(e.x/CELL)===Math.floor(c.x/CELL) && Math.floor(e.z/CELL)===Math.floor(c.z/CELL));
  if (cell.length + 1 > CELL_MAX_COUNT)
    return { ok:false, reason:`cell count cap ${CELL_MAX_COUNT} exceeded` };
  if (BLOCKING.includes(c.cls)) {
    const fp = [...cell.filter(e=>BLOCKING.includes(e.cls)), c]
      .reduce((a,e)=>a+Math.PI*e.r*e.r,0) / (CELL*CELL);
    if (fp > CELL_MAX_FOOTPRINT)
      return { ok:false, reason:`cell footprint ${(fp*100).toFixed(0)}% > ${CELL_MAX_FOOTPRINT*100}%` };
  }
  const near = existing.filter(e=>Math.hypot(c.x-e.x,c.z-e.z)<OPEN_DISC_R && BLOCKING.includes(e.cls));
  const free = 1 - near.reduce((a,e)=>a+Math.PI*e.r*e.r,0)/(Math.PI*OPEN_DISC_R*OPEN_DISC_R);
  if (free < OPEN_MIN_FREE) return { ok:false, reason:`open-space disc only ${(free*100).toFixed(0)}% free` };
  return { ok:true };
}
export function audit(all: Placed[], roads: RoadSeg[] = []): string[] {
  const out: string[] = [];
  for (let i=0;i<all.length;i++) {
    const v = canPlace(all[i], all.filter((_,j)=>j!==i), roads);
    if (!v.ok) out.push(`${all[i].id}: ${v.reason}`);
  }
  return out;
}

/** Road corridor segments for an elliptical loop (height.ts LOOP:
 *  centreline (a sin t, b cos t)). canPlace() speaks straight
 *  segments; the village road is an ellipse, so authoring gates
 *  must approximate it or they silently check no road at all.
 *  128 segments: chord sagitta on the tight end (R44.5) is ~7mm,
 *  far inside ROAD_MARGIN. Pure: caller passes LOOP values, this
 *  module stays dependency-free. */
export function loopRoadSegs(a: number, b: number, halfWidth: number,
    n = 128): RoadSeg[] {
  const out: RoadSeg[] = [];
  for (let i = 0; i < n; i++) {
    const t = i / n * Math.PI * 2, u = (i + 1) / n * Math.PI * 2;
    out.push({ x1: a * Math.sin(t), z1: b * Math.cos(t),
      x2: a * Math.sin(u), z2: b * Math.cos(u), halfWidth });
  }
  return out;
}
/** Rejection-sampler wiring: first candidate canPlace() accepts,
 *  or null. Samplers that already resample on rejection (trees)
 *  gate through this/canPlace without changing their counts;
 *  fixed authored sets must NOT silently drop entries through it
 *  (a missing fleet vehicle/sign is worse than congestion) —
 *  those are gated at test time, see densityWiring.ts. */
export function firstFit(cands: Placed[], existing: Placed[],
    roads: RoadSeg[] = []): Placed | null {
  for (const c of cands) if (canPlace(c, existing, roads).ok) return c;
  return null;
}
