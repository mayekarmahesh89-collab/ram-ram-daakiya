// ladders.ts — Drive61 wE: seedhi (bamboo ladder) to every roof.
//
// Pure, three-free, DOM-free (node --experimental-strip-types, like
// stepUp.ts). One ladder per BUILDING_REGISTRY entry, derived from
// the registry so a moved building takes its ladder with it.
// testLoop draws the rails/rungs from these specs (merged props
// draw, nonSolid collider: a ladder must never wall the yard) and
// main.ts owns the E verb / prompt / foot integration; the climb
// state machine, roof support and fall law live here so they are
// unit-tested without a browser (ladders.test.ts).
//
// Measured roof truth (GLB vertex audit, Drive61 wE):
//  - house-a/b: ridge z=0.35 y=5.272 (x -3.75..5.10), eaves
//    y=2.839 at z=3.95 (front) / z=-3.25 (back) — both slopes
//    rise 2.433 over 3.60 run. Walkable strip lx -3.55..3.55
//    stays inside the hips and clear of the Sintex tanks
//    (w70 lx +-4.3 r.58). Ladder on the front slope at lx=3.50:
//    rail-r (lx 3.24, hw .055) clears the front rail
//    (x 2.61..3.123, z 4.34..4.62) by 6cm. lx=3.4 put that
//    rail through the porch rail (probe L2). Base z=4.85 is
//    past the porch/rail line, top leans on the eave.
//  - dakghar: roof slab top y=3.64 (roof_concrete 3.42..3.64,
//    x +-5.25 z +-4.73), parapet walls to y=4.09. Ladder on the
//    east wall (front has door/steps/postbox/blade sign).
//    Walk bounds inset by hero r.35 from the parapet inner
//    faces (x +-4.65, z -4.13..4.13) so support, clamp and the
//    wall collider agree instead of fighting.
//  - haveli: cornice slab top y=7.10, kangura merlons to y=7.645.
//    Drive126 compound: ladder moves to the NEW back wall
//    (lz=-9.5, base lz=-10.55 outside the compound; the old base
//    lz=-4.55 lands inside back-2). Roof walk bounds cover the
//    compound with a courtyard hole (no walking on air over the
//    open courtyard). 5.5 sits in a merlon gap (integer x, .45 wide).
//
// Local frame = building frame (THREE rotY): local (lx,lz) ->
// world (x + lx cos + lz sin, z - lx sin + lz cos), the same map
// as buildings.ts placeholderSpec / colliders.ts. Heading
// convention: forward = (sin h, cos h), so facing local dir
// (dx,dz) is heading rotY + atan2(dx,dz).
import { BUILDING_REGISTRY, type RegistryEntry } from './buildings.ts';

export type RoofKind = 'pitched' | 'flat';
export interface RoofObstacle { lx: number; lz: number; r: number }
export interface Ladder {
  id: string;            // 'ladder:<buildingId>'
  buildingId: string;
  kind: RoofKind;
  /** Building centre + rotation (registry truth, copied). */
  cx: number; cz: number; rotY: number;
  /** Ladder foot / rail-top contact, building-local XZ. */
  baseL: readonly [number, number];
  topL: readonly [number, number];
  /** Feet height at the top of the climb (above parapet/eave). */
  topY: number;
  /** Where the top-out lands on the roof, building-local XZ. */
  topOutL: readonly [number, number];
  /** Flat roof plane height (pitched: roofYAt slope instead). */
  flatY: number;
  /** Walkable roof bounds, building-local. */
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  /** Flat roofs have a parapet: clamp inside. Pitched: edge = fall. */
  parapet: boolean;
  obstacles: readonly RoofObstacle[];
  /** Unit local direction from wall toward the yard. */
  outwardL: readonly [number, number];
}

const HOUSE = {
  kind: 'pitched' as RoofKind,
  baseL: [3.50, 4.85] as const, topL: [3.50, 4.02] as const, topY: 2.95,
  topOutL: [3.50, 3.45] as const, flatY: 0,
  bounds: { minX: -3.55, maxX: 3.55, minZ: -3.20, maxZ: 3.85 },
  parapet: false, obstacles: [] as RoofObstacle[],
  outwardL: [0, 1] as const,
  hole: undefined as { minX: number; maxX: number;
    minZ: number; maxZ: number } | undefined,
};
const DAKGHAR = {
  kind: 'flat' as RoofKind,
  baseL: [5.95, -1.0] as const, topL: [5.18, -1.0] as const, topY: 4.30,
  topOutL: [4.15, -1.0] as const, flatY: 3.64,
  bounds: { minX: -4.28, maxX: 4.28, minZ: -3.76, maxZ: 3.76 },
  parapet: true, obstacles: [] as RoofObstacle[],
  outwardL: [1, 0] as const,
  hole: undefined as { minX: number; maxX: number;
    minZ: number; maxZ: number } | undefined,
};
const HAVELI = {
  kind: 'flat' as RoofKind,
  baseL: [5.5, -10.55] as const, topL: [5.5, -9.85] as const, topY: 7.80,
  topOutL: [5.5, -8.95] as const, flatY: 7.10,
  bounds: { minX: -7.55, maxX: 7.55, minZ: -9.15, maxZ: 3.15 },
  parapet: true,
  obstacles: [
    { lx: -7.2, lz: 2.9, r: .95 }, { lx: 7.2, lz: 2.9, r: .95 }, // chhatris
    { lx: -7.2, lz: -8.9, r: .95 }, { lx: 7.2, lz: -8.9, r: .95 }, // back chhatris
    { lx: -5.5, lz: -7.6, r: .85 },                              // sintex
    { lx: 5.8, lz: -8.0, r: .40 },                               // dish pole
  ] as RoofObstacle[],
  outwardL: [0, -1] as const,
  // Open courtyard: no roof support over it (fall to gallery/floor).
  hole: { minX: -3.5, maxX: 3.5, minZ: -5.5, maxZ: .5 } as
    { minX: number; maxX: number; minZ: number; maxZ: number } | undefined,
};

/** One ladder per registry building. Houses share the front-slope
 *  spec (house-a/b share geometry, HOUSE_COLLIDERS). */
export const LADDERS: Ladder[] = BUILDING_REGISTRY.map((b: RegistryEntry) => {
  const spec = b.id === 'dakghar' ? DAKGHAR
    : b.id === 'haveli' ? HAVELI : HOUSE;
  return { id: 'ladder:' + b.id, buildingId: b.id,
    cx: b.x, cz: b.z, rotY: b.rotY, ...spec };
});

export const ladderByBuilding = (id: string): Ladder | undefined =>
  LADDERS.find(l => l.buildingId === id);

/** Building-local -> world XZ (THREE rotY map, see header). */
export function localToWorld(l: Ladder, lx: number, lz: number) {
  const c = Math.cos(l.rotY), s = Math.sin(l.rotY);
  return { x: l.cx + lx * c + lz * s, z: l.cz - lx * s + lz * c };
}
/** World XZ -> building-local (inverse map). */
export function worldToLocal(l: Ladder, x: number, z: number) {
  const c = Math.cos(l.rotY), s = Math.sin(l.rotY);
  const dx = x - l.cx, dz = z - l.cz;
  return { lx: dx * c - dz * s, lz: dx * s + dz * c };
}
/** Heading that faces the wall (climb facing). */
export const climbHeading = (l: Ladder): number =>
  l.rotY + Math.atan2(-l.outwardL[0], -l.outwardL[1]);

/** Rail-top height for the visual: handhold above the feet top. */
export const railTopY = (l: Ladder): number => l.topY + .85;
/** Horizontal lean: base -> top contact distance (visual + pose). */
export const leanDepth = (l: Ladder): number =>
  Math.hypot(l.topL[0] - l.baseL[0], l.topL[1] - l.baseL[1]);
/** Hero body height the ground rail collider must cover. */
export const RAIL_BODY_H = 1.7;
/** Lean reached at body height. The ground collider covers this,
 *  not the full lean AABB: that box cut the house porch rail and
 *  left a sub-diameter pocket against the haveli back wall. */
export const railBodyReach = (l: Ladder, bodyH = RAIL_BODY_H): number => {
  const top = railTopY(l);
  return leanDepth(l) * Math.min(bodyH, top) / top;
};

/** Roof surface height at building-local (lx,lz), or null outside
 *  the walkable bounds. Pitched: measured slope, ridge z=.35. */
export function roofYAt(l: Ladder, lx: number, lz: number): number | null {
  const b = l.bounds;
  if (lx < b.minX || lx > b.maxX || lz < b.minZ || lz > b.maxZ) return null;
  const hole = (l as { hole?: { minX: number; maxX: number;
    minZ: number; maxZ: number } }).hole;
  if (hole && lx > hole.minX && lx < hole.maxX
      && lz > hole.minZ && lz < hole.maxZ) return null;
  if (l.kind === 'flat') return l.flatY;
  return 5.272 - (2.433 / 3.60) * Math.abs(lz - 0.35);
}

export interface RoofSupport { y: number; id: string; ladder: Ladder }
/** Roof support under a hero whose feet are already near roof
 *  height. The footY gate is the whole safety story: a ground
 *  hero inside the footprint XZ (interior, veranda) must never
 *  be lifted to the roof, and vehicles/NPCs never query this —
 *  only the on-foot hero controller does, so the roof collider
 *  stays nonSolid for 2D resolve (buildings.ts HOUSE_COLLIDERS). */
export function roofSupportAt(x: number, z: number,
    footY: number): RoofSupport | null {
  for (const l of LADDERS) {
    const { lx, lz } = worldToLocal(l, x, z);
    const y = roofYAt(l, lx, lz);
    if (y === null) continue;
    if (footY < y - .85) continue; // not up here: ground/interior
    return { y, id: 'roof:' + l.buildingId, ladder: l };
  }
  return null;
}

/** Parapet clamp + roof-furniture push-out, world XZ in/out.
 *  Flat roofs only; pitched roofs return the point unchanged
 *  (walking off the eave is a fall, handled by stepFall). */
export function clampToRoof(l: Ladder, x: number, z: number) {
  if (!l.parapet) return { x, z };
  let { lx, lz } = worldToLocal(l, x, z);
  const b = l.bounds;
  lx = Math.max(b.minX, Math.min(b.maxX, lx));
  lz = Math.max(b.minZ, Math.min(b.maxZ, lz));
  for (const o of l.obstacles) {
    const dx = lx - o.lx, dz = lz - o.lz, d = Math.hypot(dx, dz);
    if (d < o.r) {
      const k = d > 1e-6 ? o.r / d : 0;
      lx = o.lx + (d > 1e-6 ? dx * k : o.r);
      lz = o.lz + (d > 1e-6 ? dz * k : 0);
    }
  }
  // Push-out may shove past the parapet in a corner: re-clamp.
  lx = Math.max(b.minX, Math.min(b.maxX, lx));
  lz = Math.max(b.minZ, Math.min(b.maxZ, lz));
  return localToWorld(l, lx, lz);
}

export interface LadderNear { ladder: Ladder; mode: 'up' | 'down'; dist: number }
/** Nearest legal ladder interaction at (x,z) facing `heading`
 *  with feet at `footY`. Ground: near the attach stance and
 *  facing the wall (or point-blank, where facing is moot).
 *  Roof: near the top-out landing, any facing — E is deliberate
 *  and the prompt names the verb. Main.ts adds the session gates
 *  (on foot, no dialogue/entry/carrying/opening/sit/riding). */
export function nearestLadder(x: number, z: number, heading: number,
    footY: number): LadderNear | null {
  let best: LadderNear | null = null;
  for (const l of LADDERS) {
    if (footY < .6) {
      const a = attachStance(l);
      const d = Math.hypot(a.x - x, a.z - z);
      if (d > 1.35) continue;
      const dot = Math.sin(heading) * -a.outX + Math.cos(heading) * -a.outZ;
      if (d > .7 && dot < .35) continue; // facing away: no promise
      if (!best || d < best.dist) best = { ladder: l, mode: 'up', dist: d };
    } else if (footY > 1.8) {
      const t = localToWorld(l, l.topOutL[0], l.topOutL[1]);
      const d = Math.hypot(t.x - x, t.z - z);
      if (d > 1.25) continue;
      const ry = roofYAt(l, l.topOutL[0], l.topOutL[1]);
      if (ry === null || Math.abs(footY - ry) > .9) continue;
      if (!best || d < best.dist) best = { ladder: l, mode: 'down', dist: d };
    }
  }
  return best;
}

/** Ground stance in front of the ladder foot, facing the wall. */
export function attachStance(l: Ladder) {
  const lx = l.baseL[0] + l.outwardL[0] * .45;
  const lz = l.baseL[1] + l.outwardL[1] * .45;
  const w = localToWorld(l, lx, lz);
  const c = Math.cos(l.rotY), s = Math.sin(l.rotY);
  return { x: w.x, z: w.z, heading: climbHeading(l),
    outX: l.outwardL[0] * c + l.outwardL[1] * s,
    outZ: -l.outwardL[0] * s + l.outwardL[1] * c };
}

export const CLIMB_UP_MPS = 1.05;
export const CLIMB_DOWN_MPS = 1.25;
export const TOP_OUT_S = .55;
export type ClimbState = 'idle' | 'climbing' | 'topOut' | 'topIn';
export type ClimbEvent = 'roof' | 'ground' | null;
export interface ClimbPose { x: number; z: number; y: number;
  heading: number; phase: number; moving: boolean }

/** Climb state machine. t = feet height / topY along the rails;
 *  phase = metres climbed (drives the alternating reach sway).
 *  W (input +1) up, S (-1) down; reaching the top runs the
 *  top-out transition onto the roof, reaching the bottom
 *  detaches at the attach stance. Attach from the roof runs
 *  topIn (back over the parapet/eave) then climbing down.
 *  No soft-lock: every state reaches idle by holding one key,
 *  and main.ts E-detach mid-climb drops into stepFall. */
export class LadderClimb {
  state: ClimbState = 'idle';
  ladder: Ladder | null = null;
  t = 0;              // 0 = ground, 1 = climb top
  phase = 0;          // metres climbed, signed
  vel = 0;            // current vertical m/s (anim rate)
  private trans = 0;  // topOut/topIn progress 0..1

  get active(): boolean { return this.state !== 'idle'; }

  attach(l: Ladder, fromRoof: boolean): void {
    this.ladder = l;
    this.phase = 0; this.vel = 0; this.trans = 0;
    if (fromRoof) { this.state = 'topIn'; this.t = 1; }
    else { this.state = 'climbing'; this.t = 0; }
  }
  detach(): void {
    this.state = 'idle'; this.ladder = null; this.vel = 0;
  }

  step(dt: number, input: number): ClimbEvent {
    const l = this.ladder;
    if (!l || dt <= 0) return null;
    if (this.state === 'topOut' || this.state === 'topIn') {
      this.vel = 0;
      this.trans += dt / TOP_OUT_S;
      if (this.trans < 1) return null;
      this.trans = 0;
      if (this.state === 'topOut') { this.detach(); return 'roof'; }
      this.state = 'climbing'; this.t = 1;
      return null;
    }
    if (this.state !== 'climbing') return null;
    const dir = input > 0 ? 1 : input < 0 ? -1 : 0;
    this.vel = dir * (dir > 0 ? CLIMB_UP_MPS : CLIMB_DOWN_MPS);
    if (dir === 0) return null;
    const dy = this.vel * dt;
    this.phase += Math.abs(dy);
    this.t += dy / l.topY;
    if (this.t >= 1) {
      this.t = 1; this.state = 'topOut'; this.trans = 0; this.vel = 0;
    } else if (this.t <= 0) {
      this.t = 0; this.detach(); return 'ground';
    }
    return null;
  }

  /** Hero origin (feet) pose for the current state. Body stands
   *  .28m out from the rail plane, easing to the .45m attach
   *  stance at the bottom so detach does not pop. */
  pose(): ClimbPose | null {
    const l = this.ladder;
    if (!l) return null;
    const heading = climbHeading(l);
    const climbPoint = (t: number) => {
      const out = .28 + .17 * (1 - Math.min(1, t * 4));
      const lx = l.baseL[0] + (l.topL[0] - l.baseL[0]) * t
        + l.outwardL[0] * out;
      const lz = l.baseL[1] + (l.topL[1] - l.baseL[1]) * t
        + l.outwardL[1] * out;
      const w = localToWorld(l, lx, lz);
      return { x: w.x, z: w.z, y: t * l.topY };
    };
    if (this.state === 'climbing') {
      const p = climbPoint(this.t);
      return { ...p, heading, phase: this.phase, moving: this.vel !== 0 };
    }
    // topOut: climb top -> roof landing; topIn: reverse. Arc
    // clears the parapet/eave (dakghar wall top 4.09 vs feet
    // 4.30 -> 3.64: without the arc the feet clip the wall top
    // and resolveWorld shoves the hero mid-transition).
    const top = climbPoint(1);
    const landW = localToWorld(l, l.topOutL[0], l.topOutL[1]);
    const landY = roofYAt(l, l.topOutL[0], l.topOutL[1]) ?? l.flatY;
    const k = this.state === 'topOut' ? this.trans : 1 - this.trans;
    const e = k * k * (3 - 2 * k); // smoothstep
    return {
      x: top.x + (landW.x - top.x) * e,
      z: top.z + (landW.z - top.z) * e,
      y: top.y + (landY - top.y) * e + Math.sin(k * Math.PI) * .32,
      heading, phase: this.phase, moving: true,
    };
  }
}

/** Alternating reach sway for the climb pose (no climb clip in
 *  hero.glb: Walk_Loop legs + this lean/roll reads as climbing
 *  until a real clip lands). phase = metres climbed; one full
 *  left-right cycle per two rungs (~.64m). */
export function climbPose(phase: number, moving: boolean) {
  const a = phase / .64 * Math.PI * 2;
  const amp = moving ? 1 : .35;
  return {
    lean: .16,                              // into the ladder
    roll: Math.sin(a) * .055 * amp,         // weight side to side
    bob: Math.abs(Math.sin(a)) * .03 * amp, // step-up lift
    reachL: Math.max(0, Math.sin(a)),       // 0..1 hand reach, for IK later
    reachR: Math.max(0, -Math.sin(a)),
  };
}

/** Controlled drop law: walking off a pitched eave or letting
 *  go mid-climb. Gravity is game-feel (16, terminal 11), no
 *  damage — the landing is a stumble line in main.ts, never a
 *  soft-lock: y strictly decreases to groundY. */
export function stepFall(y: number, vy: number, dt: number,
    groundY: number): { y: number; vy: number; landed: boolean } {
  vy = Math.max(-11, vy - 16 * Math.max(0, dt));
  y += vy * Math.max(0, dt);
  if (y <= groundY) return { y: groundY, vy: 0, landed: true };
  return { y, vy, landed: false };
}
