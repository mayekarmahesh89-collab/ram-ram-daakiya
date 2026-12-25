// colliders.ts — Drive28 B15 (L3 B1): collider registry core.
//
// Single source of truth for every visible solid (L3-colliders §2).
// Replaces the two anonymous global arrays
//   colliders:{x,z,r}[]  boxColliders:{x,z,hw,hd,rot}[]
// (src/world/testLoop.ts:471-474) which had no id, no Y/height, no
// material, no step-up, no visual link and no census — the root of
// "walk through things / invisible walls".
//
// Integration target: src/world/colliders.ts (lead wires main.ts /
// testLoop.ts; this module is pure, three-free, DOM-free so it runs
// under `node --experimental-strip-types` like src/sim/trace.test.ts).
//
// CONVENTIONS (match existing code exactly, do not "fix"):
//  - World XZ plane, Y up, metres. rot = THREE rotation.y.
//    local (lx,lz) -> world: wx = lx*cos(rot) + lz*sin(rot)
//                            wz = -lx*sin(rot) + lz*cos(rot)
//    inverse: lx = dx*cos(rot) - dz*sin(rot)
//             lz = dx*sin(rot) + dz*cos(rot)
//    (Same transform as circleBoxPush in src/sim/collision.ts; the
//    Drive7 mirror-rotation bug was using the forward map here.)
//  - obb / circle / heightfield shapes are centred on (x, z).
//  - capsule2d endpoints (ax,az)-(bx,bz) are OFFSETS from (x, z), so
//    update() can move a fence/parapet by moving (x, z) alone.
//    Use capsuleFromWorld() to build one from world endpoints.
//  - signedDist < 0 means penetration; |value| is the depth to the
//    nearest exit. This is the penetration probe's primitive (L3 §3).

import { obstacleResponse, knockScrub } from '../sim/obstacle.ts';

export type ColliderClass =
  | 'hard'        // walls, houses, handpump: never pass, stepUp 0
  | 'soft'        // crops, tufts, bund grass: slows/rustles, no push-out
  | 'pushable'    // crates, sacks, charpai legs?: solid, moves when hit
  | 'climbable'   // ladder, low wall, haystack: stepUp onto y1
  | 'steppable'   // bund, step, chabutra, charpai top: stepUp <= .35 Gate0
  | 'trigger'     // dialogue / mission zone: sensed, never solid
  | 'nonSolid';   // overhead sign, decal, tuft: census only, reason req.

export type ColliderMaterial =
  | 'brick' | 'mud' | 'wood' | 'iron' | 'straw' | 'crop'
  | 'water' | 'flesh' | 'stone' | 'concrete' | 'rope' | 'earth'
  // Open union: new materials don't need a core edit, but the known
  // set above autocompletes. Validation only requires non-empty.
  | (string & {});

export type Shape =
  | { kind: 'obb'; hw: number; hd: number; rot: number }
  | { kind: 'circle'; r: number }
  | { kind: 'capsule2d'; ax: number; az: number; bx: number; bz: number; r: number }
  | {
      kind: 'heightfield'; hw: number; hd: number; rot: number;
      /** Surface height at world (x,z). Omit = flat at y1.
       *  Terrain/bund/canal-bed owners pass heightAt here; the
       *  registry never imports terrain code itself. */
      heightAt?: (x: number, z: number) => number;
    };

export interface VisualLink {
  /** Measured world AABB [minX, minZ, maxX, maxZ] of the visual this
   *  collider stands for. Measured, not guessed — auditMismatch()
   *  fails hard colliders whose AABB disagrees with it (L3 §2b). */
  bounds: [number, number, number, number];
  /** Where the visual came from: GLB url, prop name, instancing loop… */
  src: string;
}

export interface Collider {
  /** Stable, unique, appears in every probe report: 'house-a@15,50'. */
  id: string;
  shape: Shape;
  x: number;
  z: number;
  /** Vertical span. THE axis the legacy arrays lacked: a 0.12m apron,
   *  a 0.32m chabutra and a house wall are no longer the same object. */
  y0: number;
  y1: number;
  cls: ColliderClass;
  material: ColliderMaterial;
  /** Max height an actor may climb onto y1 (0 = wall; .35 = Gate0
   *  bund/step/charpai contract). Required > 0 for steppable/climbable. */
  stepUp: number;
  visual?: VisualLink;
  /** Required iff cls === 'nonSolid'. "r=0 and hope" is now a throw. */
  nonSolidReason?: string;
  /** Seat / interactable / animal / destructible / vehicle hook id. */
  entity?: string;
  /** Drive29 w06: hard for hero, pushable/destructible for vehicles
   *  (probe manifest field; entity hooks own the actual motion). */
  vehiclePushable?: boolean;
  /** Drive62 lane04: dynamic prop (crate/sacks/charpai) with a live
   *  visual state (sim/roadProps.ts). registryContacts routes it to
   *  onPushable like cls 'pushable' — never a wall for any actor
   *  that can knock — while cls stays climbable/hard so hero climb,
   *  support and NPC push-out laws are unchanged. */
  knockable?: boolean;
  /** Drive29 w06: probe role tag, e.g. 'parapet'. */
  role?: string;
}

/** What callers pass to register(): stepUp defaults to 0. Everything
 *  else is required so a placement cannot silently omit height/class.
 *  visual may be omitted only when entity is set (dynamic things whose
 *  bounds change every frame); static solids must state their visual. */
export type ColliderInput = Omit<Collider, 'stepUp'> & { stepUp?: number };

export interface QueryOptions {
  /** Restrict to these classes. Overrides includeAll. */
  classes?: readonly ColliderClass[];
  /** Default query excludes 'nonSolid' and 'trigger' (they must never
   *  push anything out). Census/probe code passes includeAll: true. */
  includeAll?: boolean;
}

export interface LegacyCircle { x: number; z: number; r: number; id: string;
  cls: ColliderClass; y0: number; y1: number } // Drive30 w05 + Drive72 y0 (camera sightline)
export interface LegacyBox { x: number; z: number; hw: number; hd: number; rot: number; id: string;
  cls: ColliderClass; y0: number; y1: number }

/** Push-out contact, shape-compatible with collision.ts Push. */
export interface Contact {
  nx: number; nz: number; pen: number; id: string;
  /** Drive91 lane-porch: signed distance of the actor centre to
   *  the footprint (<0 = centre inside). obstacle.ts platform
   *  law: centre-inside = already on the platform, not mounting
   *  its edge — shallowest-exit normal alone flips inward past
   *  a deep platform's midline and re-traps the exit. */
  sd: number;
  /** Drive30 w05: class/top/stepUp ride along so the hero controller
   *  can decide climb-vs-push (world/stepUp.ts) without a second
   *  registry lookup per contact. Vehicle/NPC callers ignore them. */
  cls: ColliderClass; y0: number; y1: number; stepUp: number;
  /** Drive59 w05: obstacle mass/torque inputs (sim/obstacle.ts) —
   *  footprint/material/pushable ride along so vehicle resolve
   *  never treats a rock or bund as a house. */
  footprintR: number; material: string; vehiclePushable: boolean;
  /** Drive64 lane18: min half-thickness (see sim/obstacle.ts
   *  breakaway law); footprintR alone cannot tell a 5cm sign
   *  board (hw .85, hd .05) from a solid block. */
  thinM: number;
  /** Drive63 lane04: role rides along so vehicle resolve can give
   *  animal contact a flesh response (positional + closing-cancel,
   *  hitTest owns consequence) instead of house-wall crash law. */
  role?: string;
}

const CLASSES: readonly string[] = [
  'hard', 'soft', 'pushable', 'climbable', 'steppable', 'trigger', 'nonSolid',
];
/** Classes the legacy push-out arrays ever represented. soft/trigger/
 *  nonSolid are deliberately absent: deriving them into the legacy
 *  view would invent invisible walls in crops and dialogue zones. */
const LEGACY_SOLID: ReadonlySet<string> = new Set(['hard', 'pushable', 'climbable', 'steppable']);

export const CELL_SIZE = 4; // metres, L3 §2 spatial hash
const CELL_OFFSET = 32768;  // numeric key packing, cell index ±32767
const MAX_CELL = 30000;     // ±120km — far beyond the 800x800 map
const MAX_QUERY_CELLS = 1024; // 4km span cap: finite-but-huge r/bounds
                              // must not turn the cell walk into a hang

// Drive64 lane19 P0: query paths are per-frame hot paths fed by raw
// sim state. Throwing on a non-finite coordinate froze the game
// permanently (same throw before render, every frame). Queries now
// return empty and count/warn throttled; registration still throws
// (build-time census bug, not runtime state).
let badQueries = 0;
export const badColliderQueries = (): number => badQueries;
function badQuery(what: string): [] {
  badQueries++;
  if (badQueries === 1 || badQueries % 600 === 0)
    console.warn(`[colliders] bad ${what} ignored (count=${badQueries})`);
  return [];
}

function fail(id: string, msg: string): never {
  throw new Error(`collider '${id}': ${msg}`);
}
function finite(id: string, name: string, v: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) fail(id, `${name} must be finite, got ${v}`);
  return v;
}
function positive(id: string, name: string, v: number): number {
  finite(id, name, v);
  if (v <= 0) fail(id, `${name} must be > 0, got ${v} (zero-size = silent non-solid; use cls:'nonSolid' + reason)`);
  return v;
}

/** Validate + deep-copy + freeze. The registry stores only frozen
 *  copies, so a caller mutating its input object afterwards (the old
 *  placeGLB async-resize pattern) cannot silently move a collider;
 *  use registry.update() so the spatial hash stays truthful. */
export function validateCollider(input: ColliderInput): Collider {
  if (!input || typeof input !== 'object') throw new Error('collider: input must be an object');
  const id = input.id;
  if (typeof id !== 'string' || id.trim() === '') throw new Error('collider: id must be a non-empty string');
  finite(id, 'x', input.x); finite(id, 'z', input.z);
  finite(id, 'y0', input.y0); finite(id, 'y1', input.y1);
  if (input.y1 < input.y0) fail(id, `y1 (${input.y1}) < y0 (${input.y0})`);
  if (!CLASSES.includes(input.cls)) fail(id, `unknown cls '${input.cls}'`);
  if (typeof input.material !== 'string' || input.material.trim() === '') {
    fail(id, 'material must be a non-empty string');
  }
  const stepUp = input.stepUp ?? 0;
  finite(id, 'stepUp', stepUp);
  if (stepUp < 0) fail(id, `stepUp must be >= 0, got ${stepUp}`);
  if ((input.cls === 'steppable' || input.cls === 'climbable') && stepUp <= 0) {
    fail(id, `cls '${input.cls}' requires stepUp > 0 (Gate0 contract is 0.35)`);
  }
  if (input.cls === 'nonSolid') {
    if (typeof input.nonSolidReason !== 'string' || input.nonSolidReason.trim() === '') {
      fail(id, "cls 'nonSolid' requires nonSolidReason (overhead sign / decal / tuft …)");
    }
  } else if (input.nonSolidReason !== undefined) {
    fail(id, `nonSolidReason set but cls is '${input.cls}' — misclassification?`);
  }
  if (input.entity !== undefined && (typeof input.entity !== 'string' || input.entity.trim() === '')) {
    fail(id, 'entity must be a non-empty string when set');
  }

  const s = input.shape;
  if (!s || typeof s !== 'object') fail(id, 'shape is required');
  let shape: Shape;
  switch (s.kind) {
    case 'circle':
      shape = { kind: 'circle', r: positive(id, 'shape.r', s.r) };
      break;
    case 'obb':
      shape = {
        kind: 'obb',
        hw: positive(id, 'shape.hw', s.hw),
        hd: positive(id, 'shape.hd', s.hd),
        rot: finite(id, 'shape.rot', s.rot),
      };
      break;
    case 'capsule2d': {
      finite(id, 'shape.ax', s.ax); finite(id, 'shape.az', s.az);
      finite(id, 'shape.bx', s.bx); finite(id, 'shape.bz', s.bz);
      const r = positive(id, 'shape.r', s.r);
      // A zero-length capsule is a circle; forcing the caller to say
      // so keeps parapet/fence segments honest in the census.
      if (s.ax === s.bx && s.az === s.bz) fail(id, 'capsule2d endpoints coincide — use kind:circle');
      shape = { kind: 'capsule2d', ax: s.ax, az: s.az, bx: s.bx, bz: s.bz, r };
      break;
    }
    case 'heightfield': {
      if (s.heightAt !== undefined && typeof s.heightAt !== 'function') {
        fail(id, 'shape.heightAt must be a function when set');
      }
      shape = {
        kind: 'heightfield',
        hw: positive(id, 'shape.hw', s.hw),
        hd: positive(id, 'shape.hd', s.hd),
        rot: finite(id, 'shape.rot', s.rot),
        ...(s.heightAt ? { heightAt: s.heightAt } : {}),
      };
      break;
    }
    default:
      fail(id, `unknown shape kind '${(s as { kind?: unknown }).kind}'`);
  }

  let visual: VisualLink | undefined;
  if (input.visual !== undefined) {
    const b = input.visual.bounds;
    if (!Array.isArray(b) || b.length !== 4) fail(id, 'visual.bounds must be [minX,minZ,maxX,maxZ]');
    for (let i = 0; i < 4; i++) finite(id, `visual.bounds[${i}]`, b[i]);
    if (b[0] > b[2] || b[1] > b[3]) fail(id, `visual.bounds min > max: [${b.join(',')}]`);
    if (typeof input.visual.src !== 'string' || input.visual.src.trim() === '') {
      fail(id, 'visual.src must name where the visual came from');
    }
    visual = { bounds: [b[0], b[1], b[2], b[3]], src: input.visual.src };
    Object.freeze(visual.bounds); Object.freeze(visual);
  } else if (!input.entity) {
    fail(id, 'visual {bounds,src} is required for static solids (or set entity for dynamic ones)');
  }

  // Drive32 w09 zero walk-through guard: 'soft' is vegetation/cloth
  // only. A ground-based soft solid taller than a step (dung stack
  // 1.2m, sacks .85m, parcels 1.28m all shipped soft = hero walked
  // straight through) is a misclassification, not a design choice.
  if (input.cls === 'soft' && input.y0 < 0.35 && input.y1 > 0.5 &&
      !['crop', 'foliage', 'cloth'].includes(input.material)) {
    fail(id, `cls 'soft' material '${input.material}' y[${input.y0},${input.y1}] ` +
      `is a walk-through solid — use hard/climbable/pushable ` +
      `(soft is crop/foliage/cloth only)`);
  }
  // Same for a human-scale nonSolid spanning ground-to-head: the
  // Dakghar portal jambs shipped as one nonSolid census box and the
  // hero body overlapped the jamb visual by 0.30m. Census giants
  // (sky/horizon/crop-plants, area >20m2), overhead (y0>=0.35) and
  // flat decals (y1<=1.7) stay legal with their reason.
  if (input.cls === 'nonSolid' && input.y0 < 0.35 && input.y1 > 1.7) {
    const area = shape.kind === 'circle' ? Math.PI * shape.r * shape.r
      : shape.kind === 'capsule2d'
        ? 2 * shape.r * Math.hypot(shape.bx - shape.ax, shape.bz - shape.az)
        : 4 * shape.hw * shape.hd;
    if (area <= 20) fail(id,
      `cls 'nonSolid' y[${input.y0},${input.y1}] area ${area.toFixed(2)}m2 ` +
      `is a human-scale walk-through solid — register the solid parts ` +
      `hard and only the overhead/flush parts nonSolid`);
  }

  const c: Collider = {
    id, shape: Object.freeze(shape), x: input.x, z: input.z,
    y0: input.y0, y1: input.y1, cls: input.cls, material: input.material,
    stepUp, visual,
    ...(input.nonSolidReason !== undefined ? { nonSolidReason: input.nonSolidReason } : {}),
    ...(input.entity !== undefined ? { entity: input.entity } : {}),
    ...(input.vehiclePushable !== undefined ? { vehiclePushable: input.vehiclePushable } : {}),
    ...(input.knockable !== undefined ? { knockable: input.knockable } : {}),
    ...(input.role !== undefined ? { role: input.role } : {}),
  };
  return Object.freeze(c);
}

/** Build a capsule collider from WORLD segment endpoints (parapet,
 *  fence, wall-with-door segment). Stores offsets from the midpoint. */
export function capsuleFromWorld(
  rest: Omit<ColliderInput, 'shape' | 'x' | 'z'>,
  ax: number, az: number, bx: number, bz: number, r: number,
): ColliderInput {
  const x = (ax + bx) / 2, z = (az + bz) / 2;
  return { ...rest, x, z, shape: { kind: 'capsule2d', ax: ax - x, az: az - z, bx: bx - x, bz: bz - z, r } };
}

/** World AABB [minX,minZ,maxX,maxZ] of the collider footprint. */
export function colliderAABB(c: Collider): [number, number, number, number] {
  const s = c.shape;
  switch (s.kind) {
    case 'circle':
      return [c.x - s.r, c.z - s.r, c.x + s.r, c.z + s.r];
    case 'capsule2d': {
      const ax = c.x + s.ax, az = c.z + s.az, bx = c.x + s.bx, bz = c.z + s.bz;
      return [Math.min(ax, bx) - s.r, Math.min(az, bz) - s.r,
              Math.max(ax, bx) + s.r, Math.max(az, bz) + s.r];
    }
    case 'obb':
    case 'heightfield': {
      const cos = Math.abs(Math.cos(s.rot)), sin = Math.abs(Math.sin(s.rot));
      const ex = s.hw * cos + s.hd * sin;
      const ez = s.hw * sin + s.hd * cos;
      return [c.x - ex, c.z - ez, c.x + ex, c.z + ez];
    }
  }
}

/** 2D signed distance from point to footprint. <0 inside (depth to
 *  nearest exit), 0 on surface, >0 outside. Exact for circle / obb /
 *  capsule; heightfield returns distance to its patch rectangle. */
export function signedDist2D(c: Collider, px: number, pz: number): number {
  const s = c.shape;
  switch (s.kind) {
    case 'circle':
      const dx = px - c.x, dz = pz - c.z;
      return Math.sqrt(dx * dx + dz * dz) - s.r;
    case 'capsule2d': {
      const ax = c.x + s.ax, az = c.z + s.az;
      const abx = s.bx - s.ax, abz = s.bz - s.az;
      const len2 = abx * abx + abz * abz;
      let t = len2 > 0 ? ((px - ax) * abx + (pz - az) * abz) / len2 : 0;
      t = Math.max(0, Math.min(1, t));
      const dx = px - (ax + abx * t), dz = pz - (az + abz * t);
      return Math.sqrt(dx * dx + dz * dz) - s.r;
    }
    case 'obb':
    case 'heightfield': {
      const dx = px - c.x, dz = pz - c.z;
      const cos = Math.cos(s.rot), sin = Math.sin(s.rot);
      const lx = dx * cos - dz * sin, lz = dx * sin + dz * cos;
      const qx = Math.abs(lx) - s.hw, qz = Math.abs(lz) - s.hd;
      const ox = Math.max(qx, 0), oz = Math.max(qz, 0);
      const outside = Math.sqrt(ox * ox + oz * oz);
      const inside = Math.min(Math.max(qx, qz), 0);
      return outside + inside;
    }
  }
}

/** Signed distance, optionally at height y.
 *  - y omitted: pure 2D footprint distance (legacy / probe grid).
 *  - y given, extruded shapes (circle/obb/capsule): true distance to
 *    the [y0,y1] extrusion — above a chabutra (y>y1) is clear, under
 *    an overhead sign (y<y0) is clear, inside is -depth to the
 *    nearest of {side, top, bottom} exit.
 *  - y given, heightfield: vertical distance to the surface inside
 *    the patch (y - heightAt), Euclidean approximation outside it.
 *    Terrain owners should still use heightAt directly for footing;
 *    this exists so the probe has one primitive for every shape. */
export function signedDist(c: Collider, px: number, pz: number, y?: number): number {
  const d2 = signedDist2D(c, px, pz);
  if (y === undefined) return d2;
  if (c.shape.kind === 'heightfield') {
    const surf = c.shape.heightAt ? c.shape.heightAt(px, pz) : c.y1;
    if (d2 <= 0) return y - surf;
    return Math.hypot(d2, y - surf);
  }
  const dy = y < c.y0 ? c.y0 - y : y > c.y1 ? y - c.y1 : 0;
  if (d2 > 0 || dy > 0) return Math.hypot(Math.max(d2, 0), dy);
  // Inside the extrusion: depth to shallowest exit.
  return -Math.min(-d2, y - c.y0, c.y1 - y);
}

/** Closest point on/in the footprint + outward normal there.
 *  Inside points get the shallowest-exit boundary point. */
export function closestPoint2D(
  c: Collider, px: number, pz: number,
): { x: number; z: number; nx: number; nz: number; sd: number } {
  const s = c.shape;
  const sd = signedDist2D(c, px, pz);
  if (s.kind === 'circle' || s.kind === 'capsule2d') {
    let cx = c.x, cz = c.z;
    if (s.kind === 'capsule2d') {
      const ax = c.x + s.ax, az = c.z + s.az;
      const abx = s.bx - s.ax, abz = s.bz - s.az;
      const len2 = abx * abx + abz * abz;
      let t = len2 > 0 ? ((px - ax) * abx + (pz - az) * abz) / len2 : 0;
      t = Math.max(0, Math.min(1, t));
      cx = ax + abx * t; cz = az + abz * t;
    }
    let nx = px - cx, nz = pz - cz;
    const d = Math.sqrt(nx * nx + nz * nz);
    if (d < 1e-9) {
      // Point on the spine/centre: exit perpendicular to the segment
      // (or +x for a circle). Deterministic, never NaN.
      if (s.kind === 'capsule2d') {
        const abx = s.bx - s.ax, abz = s.bz - s.az;
        const l = Math.sqrt(abx * abx + abz * abz) || 1;
        nx = -abz / l; nz = abx / l;
      } else { nx = 1; nz = 0; }
    } else { nx /= d; nz /= d; }
    return { x: cx + nx * s.r, z: cz + nz * s.r, nx, nz, sd };
  }
  // obb / heightfield patch, in local space then back to world.
  const dx = px - c.x, dz = pz - c.z;
  const cos = Math.cos(s.rot), sin = Math.sin(s.rot);
  const lx = dx * cos - dz * sin, lz = dx * sin + dz * cos;
  let qx = Math.max(-s.hw, Math.min(s.hw, lx));
  let qz = Math.max(-s.hd, Math.min(s.hd, lz));
  let lnx: number, lnz: number;
  if (lx !== qx || lz !== qz) {
    lnx = lx - qx; lnz = lz - qz;
    const d = Math.sqrt(lnx * lnx + lnz * lnz) || 1;
    lnx /= d; lnz /= d;
  } else {
    // Inside: shallowest face (same choice as circleBoxPush).
    const ex = s.hw - Math.abs(lx), ez = s.hd - Math.abs(lz);
    if (ex < ez) { lnx = Math.sign(lx) || 1; lnz = 0; qx = lnx * s.hw; qz = lz; }
    else { lnx = 0; lnz = Math.sign(lz) || 1; qx = lx; qz = lnz * s.hd; }
  }
  return {
    x: c.x + qx * cos + qz * sin,
    z: c.z - qx * sin + qz * cos,
    nx: lnx * cos + lnz * sin,
    nz: -lnx * sin + lnz * cos,
    sd,
  };
}

/** Circle (actor/footprint, centre px,pz radius r) vs collider.
 *  Generalises circleCirclePush / circleBoxPush to every shape with
 *  identical normal/pen semantics; null when clear (sd >= r).
 *  y = actor feet height, height = actor height: contact only when
 *  the vertical spans [y, y+height] and [y0,y1] overlap, so standing
 *  ON a steppable (feet at y1) or walking UNDER a sign (head below
 *  y0) is clear. Omit y for legacy pure-2D behaviour.
 *  NOTE: step-up *climbing* is the hero controller's job (L3 B3);
 *  this only reports contact. A steppable whose y1-feet <= stepUp
 *  will still report contact here — B3 decides to climb, not push. */
export function circleContact(
  c: Collider, px: number, pz: number, r: number, y?: number, height = 1.7,
): Contact | null {
  if (y !== undefined && c.shape.kind !== 'heightfield') {
    if (y >= c.y1 || y + height <= c.y0) return null;
  }
  const cp = closestPoint2D(c, px, pz);
  if (cp.sd >= r) return null;
  const sh = c.shape;
  const footprintR = sh.kind === 'circle' ? sh.r
    : sh.kind === 'capsule2d'
      ? Math.hypot(sh.bx - sh.ax, sh.bz - sh.az) / 2 + sh.r
      : Math.hypot(sh.hw, sh.hd);
  const thinM = sh.kind === 'circle' || sh.kind === 'capsule2d'
    ? sh.r : Math.min(sh.hw, sh.hd);
  return { nx: cp.nx, nz: cp.nz, pen: r - cp.sd, sd: cp.sd, id: c.id,
    cls: c.cls, y0: c.y0, y1: c.y1, stepUp: c.stepUp,
    footprintR, thinM, material: c.material,
    vehiclePushable: !!c.vehiclePushable,
    ...(c.role !== undefined ? { role: c.role } : {}) };
}

export interface MismatchAudit {
  id: string;
  /** |collider AABB area - visual AABB area| / visual AABB area. */
  areaMismatch: number;
  /** Largest single-edge disagreement between the two AABBs, metres.
   *  This is the invisible-wall / pass-through measure. */
  maxEdgeDeviation: number;
  pass: boolean;
  reason: string;
}

/** L3 §2(b): hard colliders must match their measured visual bounds —
 *  area mismatch >15% OR surface deviation >0.10m = FAIL. Compared
 *  AABB-to-AABB on purpose: footprint-area would fail every true
 *  circle (pi/4 of its bounds) while AABB catches the real faults
 *  (charpai visual 0.97x1.9 vs legacy circle r1.05 AABB 2.1x2.1).
 *  Non-hard classes and entity colliders without visual bounds pass
 *  with the reason stated; whitelisting a hard failure belongs in a
 *  comment at the registration site with the number, not here. */
export function auditMismatch(
  c: Collider, opts: { areaTol?: number; edgeTol?: number } = {},
): MismatchAudit {
  const areaTol = opts.areaTol ?? 0.15;
  const edgeTol = opts.edgeTol ?? 0.10;
  if (!c.visual) {
    return { id: c.id, areaMismatch: 0, maxEdgeDeviation: 0, pass: true,
             reason: 'no visual bounds (entity collider) — census by entity id' };
  }
  const a = colliderAABB(c), b = c.visual.bounds;
  const areaA = Math.max(0, a[2] - a[0]) * Math.max(0, a[3] - a[1]);
  const areaB = Math.max(0, b[2] - b[0]) * Math.max(0, b[3] - b[1]);
  const areaMismatch = areaB > 0 ? Math.abs(areaA - areaB) / areaB : (areaA > 0 ? Infinity : 0);
  const maxEdgeDeviation = Math.max(
    Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]),
    Math.abs(a[2] - b[2]), Math.abs(a[3] - b[3]));
  if (c.cls !== 'hard') {
    return { id: c.id, areaMismatch, maxEdgeDeviation, pass: true,
             reason: `cls '${c.cls}' exempt from hard mismatch gate` };
  }
  const pass = areaMismatch <= areaTol && maxEdgeDeviation <= edgeTol;
  return {
    id: c.id, areaMismatch, maxEdgeDeviation, pass,
    reason: pass ? 'within tolerance'
      : `area ${(areaMismatch * 100).toFixed(1)}% (tol ${areaTol * 100}%), ` +
        `edge ${maxEdgeDeviation.toFixed(3)}m (tol ${edgeTol}m) — invisible wall or pass-through`,
  };
}

interface Record_ {
  c: Collider;
  cells: number[];
  stamp: number;
}

export class ColliderRegistry {
  private byId = new Map<string, Record_>();
  private hash = new Map<number, Set<Record_>>();
  private queryStamp = 0;
  private legacyDirty = true;
  private legacyCircleArr: LegacyCircle[] = [];
  private legacyBoxArr: LegacyBox[] = [];

  get size(): number { return this.byId.size; }
  has(id: string): boolean { return this.byId.has(id); }
  get(id: string): Collider | undefined { return this.byId.get(id)?.c; }
  /** Every registered collider, registration order. Census source. */
  all(): Collider[] { return [...this.byId.values()].map(r => r.c); }

  census(): { total: number; byClass: Record<string, number>; byShape: Record<string, number> } {
    const byClass: Record<string, number> = {};
    const byShape: Record<string, number> = {};
    for (const { c } of this.byId.values()) {
      byClass[c.cls] = (byClass[c.cls] ?? 0) + 1;
      byShape[c.shape.kind] = (byShape[c.shape.kind] ?? 0) + 1;
    }
    return { total: this.byId.size, byClass, byShape };
  }

  private cellKey(cx: number, cz: number): number {
    if (Math.abs(cx) > MAX_CELL || Math.abs(cz) > MAX_CELL) {
      throw new RangeError(`collider registry: cell (${cx},${cz}) outside supported ±${MAX_CELL * CELL_SIZE}m`);
    }
    return (cx + CELL_OFFSET) * 65536 + (cz + CELL_OFFSET);
  }
  private cellsFor(aabb: [number, number, number, number]): number[] {
    const x0 = Math.floor(aabb[0] / CELL_SIZE), x1 = Math.floor(aabb[2] / CELL_SIZE);
    const z0 = Math.floor(aabb[1] / CELL_SIZE), z1 = Math.floor(aabb[3] / CELL_SIZE);
    const out: number[] = [];
    for (let cx = x0; cx <= x1; cx++) {
      for (let cz = z0; cz <= z1; cz++) out.push(this.cellKey(cx, cz));
    }
    return out;
  }
  private insert(rec: Record_): void {
    for (const k of rec.cells) {
      let set = this.hash.get(k);
      if (!set) { set = new Set(); this.hash.set(k, set); }
      set.add(rec);
    }
  }
  private eject(rec: Record_): void {
    for (const k of rec.cells) {
      const set = this.hash.get(k);
      if (set) { set.delete(rec); if (set.size === 0) this.hash.delete(k); }
    }
  }

  /** Register exactly once. Throws on duplicate id / invalid spec —
   *  a second registration of the same solid is a census bug, and a
   *  silent skip is how walk-throughs shipped. Returns the stored
   *  frozen collider. */
  register(input: ColliderInput): Collider {
    const c = validateCollider(input);
    if (this.byId.has(c.id)) fail(c.id, 'duplicate id — every visible solid registers exactly once');
    const rec: Record_ = { c, cells: this.cellsFor(colliderAABB(c)), stamp: 0 };
    this.byId.set(c.id, rec);
    this.insert(rec);
    if (c.role !== 'animal') this.legacyDirty = true; // w03: see rebuildLegacy
    return c;
  }

  registerAll(inputs: Iterable<ColliderInput>): Collider[] {
    // Validate everything first: a bad batch registers nothing,
    // rather than half a village with a hole in the census.
    const validated = [...inputs].map(validateCollider);
    const seen = new Set<string>();
    for (const c of validated) {
      if (seen.has(c.id) || this.byId.has(c.id)) fail(c.id, 'duplicate id in registerAll batch');
      seen.add(c.id);
    }
    return validated.map(c => this.register(c));
  }

  /** Remove by id. GLB load-fail path (L3 §2c): the collider dies
   *  with its visual, same frame — no invisible wall left behind.
   *  Returns false when absent (idempotent for cleanup paths). */
  remove(id: string): boolean {
    const rec = this.byId.get(id);
    if (!rec) return false;
    this.eject(rec);
    this.byId.delete(id);
    if (rec.c.role !== 'animal') this.legacyDirty = true;
    return true;
  }

  clear(): void {
    this.byId.clear();
    this.hash.clear();
    this.legacyDirty = true;
  }

  /** Move/reshape a dynamic collider (vehicle, NPC, animal, pushable,
   *  GLB re-measure). Validates the merged spec BEFORE touching the
   *  hash, so a rejected update leaves the old collider intact. */
  update(id: string, patch: Partial<Omit<ColliderInput, 'id'>>): Collider {
    const rec = this.byId.get(id);
    if (!rec) fail(id, 'update of unregistered collider');
    const merged: ColliderInput = { ...rec.c, ...patch, id };
    let c: Collider;
    try {
      c = validateCollider(merged);
    } catch (e) {
      // Drive64 lane19: dynamic updates run per frame (animals, door
      // leaves). A non-finite patch is poisoned runtime state, not a
      // census bug: keep the last good collider, never throw into
      // the frame loop. Other validation errors still throw.
      if (!String((e as Error)?.message ?? e).includes('must be finite'))
        throw e;
      badQuery(`update '${id}'`);
      return rec.c;
    }
    const cells = this.cellsFor(colliderAABB(c));
    const wasAnimal = rec.c.role === 'animal';
    this.eject(rec);
    rec.c = c;
    rec.cells = cells;
    this.insert(rec);
    // w03: animals update every frame; dirtying legacy each time
    // would rebuild the static view O(n) per refreshLegacy() call.
    if (!wasAnimal || c.role !== 'animal') this.legacyDirty = true;
    return c;
  }

  private wanted(c: Collider, opts?: QueryOptions): boolean {
    if (opts?.classes) return opts.classes.includes(c.cls);
    if (opts?.includeAll) return true;
    return c.cls !== 'nonSolid' && c.cls !== 'trigger';
  }

  /** Colliders whose footprint signed distance to (x,z) is <= r,
   *  via the 4m spatial hash. Exact filter, not cell approximation:
   *  result is identical to brute force over all() (fuzz-tested).
   *  Order is hash order — callers needing determinism sort by id. */
  query(x: number, z: number, r: number, opts?: QueryOptions): Collider[] {
    if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(r) || r < 0)
      return badQuery(`query x/z/r (${x},${z},${r})`);
    const stamp = ++this.queryStamp;
    const out: Collider[] = [];
    // Hot path (called per footprint circle per substep): inline cell
    // walk, no intermediate array, class filter resolved once.
    const classes = opts?.classes ? new Set<string>(opts.classes) : null;
    const includeAll = !!opts?.includeAll;
    const cx0 = Math.floor((x - r) / CELL_SIZE), cx1 = Math.floor((x + r) / CELL_SIZE);
    const cz0 = Math.floor((z - r) / CELL_SIZE), cz1 = Math.floor((z + r) / CELL_SIZE);
    if (Math.abs(cx0) > MAX_CELL || Math.abs(cx1) > MAX_CELL ||
        Math.abs(cz0) > MAX_CELL || Math.abs(cz1) > MAX_CELL ||
        cx1 - cx0 > MAX_QUERY_CELLS || cz1 - cz0 > MAX_QUERY_CELLS)
      return badQuery(`query (${x},${z},r=${r}) outside supported range`);
    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cz = cz0; cz <= cz1; cz++) {
        const set = this.hash.get((cx + CELL_OFFSET) * 65536 + (cz + CELL_OFFSET));
        if (!set) continue;
        for (const rec of set) {
          if (rec.stamp === stamp) continue;
          rec.stamp = stamp;
          const c = rec.c;
          if (classes ? !classes.has(c.cls)
              : !includeAll && (c.cls === 'nonSolid' || c.cls === 'trigger')) continue;
          if (signedDist2D(c, x, z) <= r) out.push(c);
        }
      }
    }
    return out;
  }

  /** Colliders whose footprint AABB intersects the given AABB.
   *  Probe/camera broadphase; exact shape test is the caller's. */
  queryAABB(
    minX: number, minZ: number, maxX: number, maxZ: number, opts?: QueryOptions,
  ): Collider[] {
    if (![minX, minZ, maxX, maxZ].every(Number.isFinite) || minX > maxX || minZ > maxZ ||
        maxX - minX > MAX_QUERY_CELLS * CELL_SIZE ||
        maxZ - minZ > MAX_QUERY_CELLS * CELL_SIZE ||
        Math.abs(minX) > MAX_CELL * CELL_SIZE || Math.abs(maxX) > MAX_CELL * CELL_SIZE ||
        Math.abs(minZ) > MAX_CELL * CELL_SIZE || Math.abs(maxZ) > MAX_CELL * CELL_SIZE)
      return badQuery(`queryAABB bounds [${minX},${minZ},${maxX},${maxZ}]`);
    const stamp = ++this.queryStamp;
    const out: Collider[] = [];
    for (const k of this.cellsFor([minX, minZ, maxX, maxZ])) {
      const set = this.hash.get(k);
      if (!set) continue;
      for (const rec of set) {
        if (rec.stamp === stamp) continue;
        rec.stamp = stamp;
        if (!this.wanted(rec.c, opts)) continue;
        const a = colliderAABB(rec.c);
        if (a[0] <= maxX && a[2] >= minX && a[1] <= maxZ && a[3] >= minZ) out.push(rec.c);
      }
    }
    return out;
  }

  /** Deepest circle contact at a pose, or null. Convenience for
   *  resolve loops; full multi-contact resolution is L3 B3/B4. */
  deepestContact(
    px: number, pz: number, r: number, y?: number, height = 1.7,
    opts?: QueryOptions,
  ): Contact | null {
    if (!Number.isFinite(px) || !Number.isFinite(pz) || !Number.isFinite(r) ||
        r < 0 || (y !== undefined && !Number.isFinite(y)) ||
        !Number.isFinite(height)) { badQuery('deepestContact'); return null; }
    let best: Contact | null = null;
    for (const c of this.query(px, pz, r, opts)) {
      if (c.cls === 'soft' || c.cls === 'trigger' || c.cls === 'nonSolid') continue;
      const hit = circleContact(c, px, pz, r, y, height);
      if (hit && (!best || hit.pen > best.pen)) best = hit;
    }
    return best;
  }

  // ---- Legacy derived views (migration bridge, L3 B1) ----
  // Identity-stable arrays: `export const colliders =
  // registry.legacyCircles()` keeps working while registrations
  // change contents in place. Call once per substep before resolving
  // (O(1) when clean) so dynamic register/remove is picked up.
  // Do not mutate the returned arrays.
  //
  // Mapping: circle -> legacy circle; obb -> legacy box; capsule ->
  // chain of circles spaced <= r apart (scallop <= 0.134r, ids
  // '<id>#seg<i>') — lossy, exists only until B4 resolves capsules
  // natively; heightfield -> nothing (terrain footing is heightAt).
  // Only LEGACY_SOLID classes appear (see above).

  private rebuildLegacy(): void {
    if (!this.legacyDirty) return;
    this.legacyDirty = false;
    this.legacyCircleArr.length = 0;
    this.legacyBoxArr.length = 0;
    for (const { c } of this.byId.values()) {
      // Drive30 w03: dynamic animal capsules never enter the legacy
      // view — main.ts snapshots it for camera obstacles, so a moving
      // buffalo would leave an invisible camera wall at its spawn.
      // Hot paths query the registry hash; legacy is static-only.
      if (c.role === 'animal' || !LEGACY_SOLID.has(c.cls)) continue;
      const s = c.shape;
      if (s.kind === 'circle') {
        this.legacyCircleArr.push({ x: c.x, z: c.z, r: s.r, id: c.id, cls: c.cls, y0: c.y0, y1: c.y1 });
      } else if (s.kind === 'obb') {
        this.legacyBoxArr.push({ x: c.x, z: c.z, hw: s.hw, hd: s.hd, rot: s.rot, id: c.id, cls: c.cls, y0: c.y0, y1: c.y1 });
      } else if (s.kind === 'capsule2d') {
        // Drive29 w06: low steppable capsules (bunds/tracks/breakers)
        // had no legacy collider and must not flood legacy loops.
        if ((c.cls === 'steppable' || c.cls === 'climbable') && c.y1 <= 0.35) continue;
        const ax = c.x + s.ax, az = c.z + s.az, bx = c.x + s.bx, bz = c.z + s.bz;
        const len = Math.hypot(bx - ax, bz - az);
        const n = Math.min(32, Math.max(1, Math.ceil(len / s.r)));
        for (let i = 0; i <= n; i++) {
          const t = i / n;
          this.legacyCircleArr.push({
            x: ax + (bx - ax) * t, z: az + (bz - az) * t, r: s.r,
            id: `${c.id}#seg${i}`, cls: c.cls, y0: c.y0, y1: c.y1,
          });
        }
      }
      // heightfield: intentionally no legacy entry.
    }
  }

  legacyCircles(): LegacyCircle[] { this.rebuildLegacy(); return this.legacyCircleArr; }
  legacyBoxes(): LegacyBox[] { this.rebuildLegacy(); return this.legacyBoxArr; }
}


// ---- Drive29 w06: singleton registry + openings + manifest export ----
// B15 core above is unchanged except: Collider gained optional
// vehiclePushable/role (probe manifest fields), and the legacy view
// skips low steppable/climbable capsules (bunds/tracks/breakers had
// no legacy collider; chaining a 44m bund at spacing r would add
// ~50 circles per bund to every legacy loop) and caps capsule chains
// at 32 segments. Hot resolve paths must use registryContacts()
// (spatial hash) below, not the legacy arrays.
export const registry = new ColliderRegistry();
export const register = (c: ColliderInput): Collider => registry.register(c);
export const unregister = (id: string): boolean => registry.remove(id);
export const update = (id: string, patch: Partial<Omit<ColliderInput, 'id'>>): Collider =>
  registry.update(id, patch);
/** Legacy derived views (identity-stable; contents refresh on change). */
export const colliders: LegacyCircle[] = registry.legacyCircles();
export const boxColliders: LegacyBox[] = registry.legacyBoxes();
export const refreshLegacy = (): void => { registry.legacyCircles(); registry.legacyBoxes(); };

/** World AABB of a shape at (x,z) — the visual.bounds convention
 *  auditMismatch() expects (B16 assumed local extents; that would
 *  fail every rotated house against itself). */
export function visualBounds(shape: Shape, x: number, z: number):
  [number, number, number, number] {
  return colliderAABB({ id: 'visual', shape, x, z, y0: 0, y1: 1,
    cls: 'hard', material: 'brick', stepUp: 0 });
}

/** Contacts for a circle agent, deepest first, via the spatial hash.
 *  Classes soft/trigger/nonSolid never push. Height gating only when
 *  footY is supplied: overhead (y0 >= footY+height) and stood-on
 *  (footY >= y1) colliders are skipped. Step-up climbing is NOT
 *  decided here — hero controller owns footY progression; until it
 *  lands main.ts passes no footY and low steppables block exactly as
 *  the legacy arrays did (no walk-through regression). */
/** Drive44 w16: ground-slab step-over for wheeled bodies. Steppable
 *  slabs with top <= 0.20m are ground surface, not walls: bridge/
 *  culvert decks (.10), dakghar apron (.12) / floor (.14), track
 *  segments (.06), speed breakers (.085), door steps (.17). Without
 *  this, vehicle resolve (no footY) treated a deck centre as pen
 *  5.55m and the dakghar floor/apron pair oscillated a truck centre
 *  through the postbox (seed-29 probe TUNNEL — not a substep-size
 *  fault: travel cap .10 still tunnelled). Drive59 w05: bunds/khal/
 *  stones are rollover+scrub for vehicles that can climb them
 *  (opts.vehicle, sim/obstacle.ts); Drive72 lane05: built platforms
 *  (veranda/chabutra/plinth) rollover+scrub for a leading axle whose
 *  tyre radius mounts the riser (opts.vehicleAxle), block otherwise.
 *  Hero climb (.35) and NPC
 *  skipLowSteppable laws are unchanged. Probe blocks() mirrors. */
export const VEHICLE_STEP_OVER_M = .2;
export function registryContacts(px: number, pz: number, r: number,
  footY?: number, height = 1.7,
  opts?: { skipRole?: string; skipLowSteppable?: boolean;
    stepOverM?: number; skipId?: string;
    vehicle?: string;
    /** Drive72 lane05: leading axle by travel direction (reverse =
     *  'rear') for the square-riser platform law (sim/obstacle.ts
     *  stepCapM). Absent = driven axle. */
    vehicleAxle?: 'front' | 'rear';
    /** Drive65 laneH: actor speed m/s for speed-aware scrub
     *  (sim/obstacle.ts scrubAtSpeed). Absent = legacy raw scrub. */
    vehicleSpeed?: number;
    /** Drive86 lane COLLISION: actor travel direction (any
     *  magnitude) for the platform descending law (obstacle.ts):
     *  mounting a porch edge vs driving off it. Absent = mounting. */
    vehicleTravel?: { x: number; z: number };
    onScrub?: (c: Contact, scrub: number, kind: string) => void;
    /** Return false to decline the knock (Drive86: NPCs knock
     *  cones only, crates/sacks stay solid for them); the contact
     *  then falls through to the normal solid law. Void/true =
     *  knocked, contact swallowed as before. */
    onPushable?: (id: string) => boolean | void | number; // number = legacy push-count callbacks, only ===false declines
  }): Contact[] {
  if (!Number.isFinite(px) || !Number.isFinite(pz) || !Number.isFinite(r) ||
      r < 0 || (footY !== undefined && !Number.isFinite(footY)) ||
      !Number.isFinite(height) ||
      (opts?.stepOverM !== undefined && !Number.isFinite(opts.stepOverM)))
    return badQuery(`registryContacts (${px},${pz},${r})`);
  const out: Contact[] = [];
  for (const c of registry.query(px, pz, r)) {
    // Drive63 lane04 (P1-8): vehicle resolve no longer skips role
    // 'animal' — that left hitTest's centre test as the only law and
    // a creeping gaadi drove through the horse. The capsule now
    // blocks positionally for every actor; main.ts gives animal
    // contacts a flesh response (no crash/deflect) and hitTest
    // still owns dv/scatter/shor. skipRole remains for callers
    // that truly want census-style exclusion.
    if (opts?.skipRole && c.role === opts.skipRole) continue;
    if (opts?.skipId && c.id === opts.skipId) continue; // Drive58 w02 own horse
    // Drive30 w03: villagers step over bunds/track/chabutra (y1<=.35
    // Gate0 step-up contract). Without this NPC push-out pinned
    // grass carriers against field bund capsules forever (verified
    // headless: 120s, 0m progress). Hero resolve does NOT pass
    // this — his climb law is isClimbContact. Vehicles pass
    // stepOverM instead (ground slabs only, VEHICLE_STEP_OVER_M).
    if (opts?.skipLowSteppable && c.cls === 'steppable' && c.y1 <= .35) continue;
    // Drive63 lane06: earth/stone steppables are NOT ground slabs —
    // a stone top below .20 absolute (low/depressed terrain) must
    // still reach obstacleResponse, or the registry pre-skips it
    // and the same stone is ghost on low ground, wall on raised
    // ground (rock datum flip). Track/bund/stone judged there by
    // exposed height; decks/aprons/breakers keep the slab skip.
    if (opts?.stepOverM !== undefined && c.cls === 'steppable' &&
        c.material !== 'earth' && c.material !== 'stone' &&
        c.y1 <= opts.stepOverM) continue;
    if (c.cls === 'soft' || c.cls === 'trigger' || c.cls === 'nonSolid') continue;
    if (c.shape.kind === 'heightfield') continue;
    const hit = circleContact(c, px, pz, r, footY, height);
    if (!hit) continue;
    // Drive62 lane04: knockable props (crate/sacks/charpai) take the
    // cone path — onPushable knocks the dynamic visual, never a
    // wall — plus vehicle scrub (light gaadi included: they knock
    // and pay decel instead of wall-stopping, obstacle knockScrub).
    // Hero exception: stepping UP onto a climbable crate/charpai is
    // a climb (stepUp law), not a shove; fall through to the normal
    // contact main.ts filters via isClimbContact.
    // Drive63 lane04: animals are cls 'pushable' when they flee
    // (horse/goat/dog) but they are bodies, not knockable props —
    // routing them to onPushable swallowed the contact into
    // knockRoadProp (no-op for animal: ids) and the hero walked
    // through the horse. Only real props take the cone path.
    if (opts?.onPushable && c.role !== 'animal'
        && (c.cls === 'pushable' || c.knockable)) {
      const climb = footY !== undefined && c.cls === 'climbable'
        && c.y1 > footY - .02 && c.y1 - footY <= c.stepUp + .02;
      if (!climb) {
        if (opts.onPushable(c.id) === false) {
          // Declined knock: solid for this actor (NPC vs crate).
          // Fall through to obstacle/block law below.
        } else {
          if (opts.vehicle && c.knockable && opts.onScrub)
            opts.onScrub(hit, knockScrub(opts.vehicle as never, hit,
              opts.vehicleSpeed), 'push');
          continue;
        }
      }
    }
    if (opts?.vehicle) {
      const { response, scrub } = obstacleResponse(
        opts.vehicle as never,
        opts.vehicleTravel ? { ...hit, travelX: opts.vehicleTravel.x,
          travelZ: opts.vehicleTravel.z } : hit,
        opts.vehicleSpeed, opts.vehicleAxle);
      if (response !== 'block') {
        if (scrub > 0) opts.onScrub?.(hit, scrub, response);
        continue; // roll over / push through: not a wall
      }
    }
    out.push(hit);
  }
  out.sort((a, b) => b.pen - a.pen);
  return out;
}

// ---- Openings (door gaps in wall-segment colliders) ----
export interface Opening {
  id: string; x: number; z: number;
  /** Unit direction of travel through the gap (outside -> inside). */
  dirX: number; dirZ: number; width: number;
  /** Threshold the door-row hero already stands at. A floor seated
   *  on terrain, or stacked a few cm above a climbed plinth, is not
   *  a wall. Omit and the probe walks from y=0. */
  sillY?: number;
}
export const openings: Opening[] = [];
export function registerOpening(o: Opening): Opening {
  if (!(o.width >= 0.9)) throw new Error(`opening '${o.id}': width ${o.width} < 0.9m`);
  if (Math.abs(Math.hypot(o.dirX, o.dirZ) - 1) > 1e-6)
    throw new Error(`opening '${o.id}': dir must be unit`);
  if (openings.some(p => p.id === o.id)) throw new Error(`opening '${o.id}': duplicate`);
  openings.push(o);
  return o;
}
export function clearOpenings(): void { openings.length = 0; }
export function unregisterOpening(id: string): void {
  const i = openings.findIndex(p => p.id === id);
  if (i >= 0) openings.splice(i, 1);
}

// ---- Penetration-probe manifest (tools/penetration-probe.mjs) ----
type ProbeShape =
  | { kind: 'circle'; x: number; z: number; r: number }
  | { kind: 'obb'; x: number; z: number; hw: number; hd: number; rot: number }
  | { kind: 'capsule'; ax: number; az: number; bx: number; bz: number; r: number };
function probeShape(c: Collider): ProbeShape | null {
  const s = c.shape;
  if (s.kind === 'circle') return { kind: 'circle', x: c.x, z: c.z, r: s.r };
  if (s.kind === 'obb') return { kind: 'obb', x: c.x, z: c.z, hw: s.hw, hd: s.hd, rot: s.rot };
  if (s.kind === 'capsule2d') return { kind: 'capsule',
    ax: c.x + s.ax, az: c.z + s.az, bx: c.x + s.bx, bz: c.z + s.bz, r: s.r };
  return null; // heightfield: footing via heightAt, never a wall
}
function probeSd(s: ProbeShape, x: number, z: number): number {
  if (s.kind === 'circle') return Math.hypot(x - s.x, z - s.z) - s.r;
  if (s.kind === 'capsule') {
    const abx = s.bx - s.ax, abz = s.bz - s.az;
    const t = Math.max(0, Math.min(1,
      ((x - s.ax) * abx + (z - s.az) * abz) / (abx * abx + abz * abz || 1)));
    return Math.hypot(x - (s.ax + abx * t), z - (s.az + abz * t)) - s.r;
  }
  const dx = x - s.x, dz = z - s.z, co = Math.cos(s.rot), sn = Math.sin(s.rot);
  const lx = dx * co - dz * sn, lz = dx * sn + dz * co;
  const qx = Math.abs(lx) - s.hw, qz = Math.abs(lz) - s.hd;
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0);
}
function probePerimeter(s: ProbeShape, n = 36): [number, number][] {
  const pts: [number, number][] = [];
  if (s.kind === 'circle') {
    for (let i = 0; i < n; i++) { const a = i / n * 2 * Math.PI;
      pts.push([s.x + Math.cos(a) * s.r, s.z + Math.sin(a) * s.r]); }
  } else if (s.kind === 'obb') {
    const co = Math.cos(s.rot), sn = Math.sin(s.rot), per = n / 4;
    for (let i = 0; i < per; i++) { const u = -1 + 2 * i / per;
      for (const [lx, lz] of [[u * s.hw, -s.hd], [u * s.hw, s.hd],
                              [-s.hw, u * s.hd], [s.hw, u * s.hd]] as const)
        pts.push([s.x + lx * co + lz * sn, s.z - lx * sn + lz * co]); }
  } else {
    const len = Math.hypot(s.bx - s.ax, s.bz - s.az) || 1;
    const px = -(s.bz - s.az) / len, pz = (s.bx - s.ax) / len, per = n / 2;
    for (let i = 0; i < per; i++) { const t = i / (per - 1);
      const cx = s.ax + (s.bx - s.ax) * t, cz = s.az + (s.bz - s.az) * t;
      pts.push([cx + px * s.r, cz + pz * s.r], [cx - px * s.r, cz - pz * s.r]); }
  }
  return pts;
}
const probeCentre = (s: ProbeShape): [number, number] =>
  s.kind === 'capsule' ? [(s.ax + s.bx) / 2, (s.az + s.bz) / 2] : [s.x, s.z];
const probeBoundR = (s: ProbeShape): number =>
  s.kind === 'circle' ? s.r
  : s.kind === 'obb' ? Math.hypot(s.hw, s.hd)
  : Math.hypot(s.bx - s.ax, s.bz - s.az) / 2 + s.r;

export interface ManifestOpts {
  name: string;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  triangle: [number, number][];
}
/** Export the shipped registry as a penetration-probe manifest.
 *  visual shape = measured collider shape (registration sites measure
 *  both from the same geometry constants; auditMismatch() gates the
 *  AABB in-game). Heightfields export as nonSolid+reason (origCls
 *  preserved) because the probe has no heightfield shape and footing
 *  is heightAt, not push-out. Overlap whitelist is generated ONLY
 *  for justified categories (stacked y-disjoint, same construction
 *  group id-prefix, low steppable ground furniture); anything else
 *  stays unwhitelisted and fails the probe until fixed. */
export function exportManifest(opts: ManifestOpts) {
  // Drive30 w03: the probe manifest is the STATIC shipped registry.
  // Animal colliders move every frame; exporting their t=0 pose would
  // fail the probe on wherever a cow happened to stand (and whitelist
  // nothing real). Their penetration is runtime-resolved + unit-tested.
  const entries = registry.all().filter(c => c.role !== 'animal').map(c => {
    const shape = probeShape(c);
    const base: Record<string, unknown> = {
      id: c.id, cls: c.cls, material: c.material,
      y0: c.y0, y1: c.y1, stepUp: c.stepUp,
      visual: shape ?? { kind: 'obb', x: c.x, z: c.z,
        hw: (c.shape as { hw: number }).hw, hd: (c.shape as { hd: number }).hd, rot: 0 },
      collider: shape,
    };
    if (c.entity) base.entity = c.entity;
    if (c.vehiclePushable) base.vehiclePushable = true;
    if (c.knockable) base.knockable = true;
    if (c.role) base.role = c.role;
    if (c.nonSolidReason) base.nonSolidReason = c.nonSolidReason;
    if (!shape) { // heightfield
      base.origCls = c.cls; base.cls = 'nonSolid';
      base.nonSolidReason = 'heightfield surface: footing/slope via heightAt, never push-out';
    }
    return base;
  });
  const solid = entries.filter(e => e.collider &&
    !['soft', 'nonSolid', 'trigger'].includes(e.cls as string));
  const group = (id: string) => id.includes(':') ? id.split(':')[0] : null;
  const overlapWhitelist: [string, string, string][] = [];
  for (let i = 0; i < solid.length; i++) for (let j = i + 1; j < solid.length; j++) {
    const A = solid[i], B = solid[j];
    const sa = A.collider as ProbeShape, sb = B.collider as ProbeShape;
    const [ax, az] = probeCentre(sa), [bx, bz] = probeCentre(sb);
    if (Math.hypot(ax - bx, az - bz) > probeBoundR(sa) + probeBoundR(sb)) continue;
    const inside = probePerimeter(sa).some(([px, pz]) => probeSd(sb, px, pz) < -0.01) ||
      probePerimeter(sb).some(([px, pz]) => probeSd(sa, px, pz) < -0.01) ||
      probeSd(sb, ax, az) < -0.01 || probeSd(sa, bx, bz) < -0.01;
    if (!inside) continue;
    const yDisjoint = (A.y1 as number) <= (B.y0 as number) + 0.02 ||
                      (B.y1 as number) <= (A.y0 as number) + 0.02;
    const sameGroup = group(A.id as string) !== null &&
      group(A.id as string) === group(B.id as string);
    const lowStep = (e: Record<string, unknown>) =>
      ['steppable', 'climbable'].includes(e.cls as string) &&
      (e.y1 as number) - (e.y0 as number) <= 0.35;
    const reason = yDisjoint ? 'stacked: y spans disjoint/touching'
      : sameGroup ? `same construction group '${group(A.id as string)}' (butt joints)`
      : (lowStep(A) || lowStep(B)) ? 'low steppable ground furniture (top <=0.35m, stepped over)'
      : null;
    if (reason) overlapWhitelist.push([A.id as string, B.id as string, reason]);
  }
  return {
    name: opts.name, bounds: opts.bounds, triangle: opts.triangle,
    entries, doors: openings.map(o => ({ ...o })), overlapWhitelist,
  };
}
