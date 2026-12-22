// Drive28 B18 (L3-colliders B4): vehicle/NPC collider resolve with
// anti-tunnelling. Replaces the three hand-rolled 2-pass push-out loops
// in main.ts (resolveWorld footprint loop, resolveBodyWorld, the NPC
// world loop in stepNpcVehicles) with ONE path for player vehicle,
// traffic, parked and NPC bodies. Lead wires main.ts; this module is
// pure/three-free and does NOT touch impulse math (collision.ts
// vehicleImpact/scrape/sustainedPush are untouched — trace numbers
// must not move).
//
// Why tunnelling happened (L3 audit §1.5): discrete push-out, exactly
// 2 passes, residual never measured. At pickup top speed 160 km/h =
// 44.4 m/s a 60 Hz substep moves 0.74 m (knock/shove cases ~48 m/s =
// 0.8 m) against parapet circle-chains r.4 @1.2 m spacing (0.4 m
// surface gaps) and culvert r.35 @1.4 m (0.7 m gaps): a footprint
// circle can land past a post, or squeeze the gap, without ever
// registering penetration. Corner wedges could also end the substep
// still inside a collider, silently.
//
// Fix, three parts:
//  1. Swept substepping: the caller passes the PREVIOUS pose plus the
//     substep displacement; we interpolate in steps of <=0.25 m of
//     footprint-tip travel (translation + |dHeading|*(half+r)) and
//     resolve at every intermediate pose. A discrete test at spacing
//     s cannot tunnel through a shape whose contact window along the
//     path exceeds s; the smallest window here is cycle r.32 vs the
//     thinnest post r.14: 2*(.32+.14)=0.92 m >> 0.25 m. NPC r.35 vs
//     post r.14: 0.98 m. So <=0.25 m steps make tunnelling through
//     any current collider geometrically impossible, including the
//     parapet/culvert chains (gap-squeezing a legacy chain whose
//     surface gap exceeds the body width is a B2 capsule problem,
//     not tunnelling — see builder note).
//  2. Iterate-to-convergence: up to 4 Gauss-Seidel passes (push out
//     immediately, centre recomputed per shape, as Drive8 fixed),
//     stopping early when a pass applies no push > tolerance.
//  3. Residual measured + exposed: after the final pass we re-measure
//     the deepest remaining penetration WITHOUT applying it and
//     return it. `converged:false, residual>0.001` is an honest
//     unsatisfiable squeeze (body wider than the gap), never a
//     silent embed. Probe (B5) and HUD/debug can read it directly.
//
// Shapes are the L3 registry shapes flattened with position:
// registry Collider {id, cls, x, z, shape:{kind:'obb',hw,hd,rot}}
// maps to {kind:'obb', x, z, hw, hd, rot, id, cls}. Until B1/B2 land,
// legacyShapes() adapts the current colliders/boxColliders arrays so
// the lead can wire this today and swap the source later.
import { circleBoxPush, circleCirclePush, footprintOffsets,
         type Push } from './collision.ts';

export type ResolveShape =
  | { kind: 'circle'; x: number; z: number; r: number;
      id?: string; cls?: string }
  | { kind: 'obb'; x: number; z: number; hw: number; hd: number;
      rot: number; id?: string; cls?: string }
  | { kind: 'capsule2d'; ax: number; az: number; bx: number;
      bz: number; r: number; id?: string; cls?: string };

/** A body resolved against the world: vehicle footprint (dense
 *  circles along heading, same offsets as contact/spawn) or a person
 *  (half=0, r=.35 — NPC/hero class). One path for all of them. */
export interface ResolveBody {
  x: number; z: number; heading: number;
  half: number; // footprint half-length (0 = single circle)
  r: number;    // footprint / person radius
}

export interface ResolveContact {
  nx: number; nz: number; // push-out normal (unit, world)
  pen: number;            // deepest penetration vs this shape (m)
  off: number;            // footprint offset that touched (+nose/-tail)
  shapeIndex: number;     // index into the shapes array passed in
  id?: string;            // registry id when the shape carries one
  kind: ResolveShape['kind'];
}

export interface ResolveResult {
  x: number; z: number; heading: number;
  hit: boolean;
  /** Deepest contact normal (drop-in for resolveBodyWorld's nx/nz). */
  nx: number; nz: number;
  /** Deepest penetration REMAINING after resolve (m). 0 = clean. */
  residual: number;
  converged: boolean;     // residual <= tolerance
  passes: number;         // convergence passes actually run (<= max)
  substeps: number;       // swept substeps actually run
  stepLen: number;        // max footprint-tip travel per substep (m)
  capped: boolean;        // substep cap hit: stepLen > maxStep, tunnel
                          // guarantee void — caller must split the move
  /** Positional correction applied beyond the requested displacement
   *  (lead shifts interp `prev` by this, as applyPush did). */
  correctionX: number; correctionZ: number;
  contacts: ResolveContact[]; // deepest contact per shape touched
}

export interface ResolveOpts {
  maxStep?: number;       // m of tip travel per swept substep (.25)
  maxSubsteps?: number;   // cost cap (32 = 8 m/substep at .25)
  maxPasses?: number;     // convergence passes (4, L3 B4)
  tolerance?: number;     // residual considered clean (.001, L3 §3)
  /** Skip shapes this returns false for (soft/steppable policy is the
   *  caller's: a pickup drives over a bund, an NPC walks through
   *  crops). Default skips only explicit nonSolid/trigger classes. */
  filter?: (s: ResolveShape) => boolean;
  /** Called for every push applied, in order, during the sweep.
   *  Player wiring: velocity response only (position is handled
   *  here) — ContactGate still dedups per normal per substep, so
   *  fresh/sustained semantics are unchanged. Must not move the body. */
  onContact?: (c: ResolveContact) => void;
}

export const RESOLVE_MAX_STEP = .25;
export const RESOLVE_TOLERANCE = .001;

const finite = (...ns: number[]) => ns.every(isFinite);

/** Swept substeps needed so footprint-tip travel per step <= maxStep.
 *  Tip travel = translation + rotation arc at (half+r): a spinning
 *  truck nose sweeps further than its centre. */
export function substepCount(dx: number, dz: number, dHeading: number,
    half: number, r: number, maxStep = RESOLVE_MAX_STEP,
    maxSubsteps = 32): { n: number; stepLen: number; capped: boolean } {
  if (!finite(dx, dz, dHeading, half, r) || maxStep <= 0)
    return { n: 1, stepLen: 0, capped: false };
  const travel = Math.hypot(dx, dz)
    + Math.abs(dHeading) * (Math.max(0, half) + Math.max(0, r));
  const want = Math.max(1, Math.ceil(travel / maxStep));
  const n = Math.min(want, Math.max(1, maxSubsteps));
  return { n, stepLen: travel / n, capped: want > n };
}

/** Push of one circle out of one shape, or null when clear.
 *  Reuses the trace-tested circleBoxPush/circleCirclePush math. */
export function shapePush(px: number, pz: number, r: number,
    s: ResolveShape): Push | null {
  switch (s.kind) {
    case 'circle':
      return circleCirclePush(px, pz, r, s);
    case 'obb':
      return circleBoxPush(px, pz, r, s);
    case 'capsule2d': {
      // Closest point on segment AB, then circle-vs-circle vs radius.
      const abx = s.bx - s.ax, abz = s.bz - s.az;
      const len2 = abx * abx + abz * abz;
      let t = len2 > 0 ? ((px - s.ax) * abx + (pz - s.az) * abz) / len2 : 0;
      t = Math.max(0, Math.min(1, t));
      return circleCirclePush(px, pz, r,
        { x: s.ax + abx * t, z: s.az + abz * t, r: s.r });
    }
  }
}

/** Broadphase reject: footprint circle (cx,cz,r) vs shape bounding
 *  circle, inlined with no allocation (hot loop: offsets x shapes x
 *  substeps; bound-object allocation cost 2.9ms/call vs 300 shapes
 *  in B18 perf smoke, inline is ~50x cheaper). */
function broadReject(cx: number, cz: number, r: number,
    s: ResolveShape): boolean {
  let bcx: number, bcz: number, br: number;
  if (s.kind === 'circle') { bcx = s.x; bcz = s.z; br = s.r; }
  else if (s.kind === 'obb') {
    bcx = s.x; bcz = s.z; br = Math.sqrt(s.hw * s.hw + s.hd * s.hd);
  } else {
    bcx = (s.ax + s.bx) / 2; bcz = (s.az + s.bz) / 2;
    const dx = s.bx - s.ax, dz = s.bz - s.az;
    br = Math.sqrt(dx * dx + dz * dz) / 2 + s.r;
  }
  const reach = br + r, ddx = cx - bcx, ddz = cz - bcz;
  return ddx * ddx + ddz * ddz >= reach * reach;
}

// footprintOffsets is pure in (half,r); cache the arrays (called per
// pose per substep otherwise).
let lastOffHalf = -1, lastOffR = -1, lastOffs: number[] = [0];
function offsetsFor(half: number, r: number): number[] {
  if (half <= 0) return [0];
  if (half !== lastOffHalf || r !== lastOffR) {
    lastOffHalf = half; lastOffR = r;
    lastOffs = footprintOffsets(half, r);
  }
  return lastOffs;
}

function defaultFilter(s: ResolveShape): boolean {
  return s.cls !== 'nonSolid' && s.cls !== 'trigger';
}

interface Acc {
  contacts: Map<number, ResolveContact> | null;
  hit: boolean; nx: number; nz: number; deepest: number;
  passes: number;
}

/** Convergence resolve at one pose. Mutates pos {x,z}; returns the
 *  measured residual. Shared by resolvePose and every swept substep.
 *  Candidate prefilter: one body-centre broadphase over all shapes,
 *  then passes iterate offsets x candidates only (legacy list is
 *  ~300 shapes; offsets x all x substeps was 1.4ms/call in B18 perf
 *  smoke, candidates bring it under the L3 0.5ms/substep budget).
 *  If pushes move the body >0.3m from the selection pose (deep
 *  penetration pop-out), candidates are recomputed and passes rerun,
 *  so a shape outside the first selection can never be silently
 *  embedded by a large correction. */
interface PreCandidates { list: number[]; selX: number; selZ: number;
  margin: number }
function selectCandidates(cx: number, cz: number, reach0: number,
    shapes: readonly ResolveShape[],
    filter?: ResolveOpts['filter']): number[] {
  const out: number[] = [];
  for (let i = 0; i < shapes.length; i++) {
    const s = shapes[i];
    if (filter ? !filter(s)
        : (s.cls === 'nonSolid' || s.cls === 'trigger')) continue;
    if (!broadReject(cx, cz, reach0, s)) out.push(i);
  }
  return out;
}

function resolveAtPose(pos: { x: number; z: number }, heading: number,
    half: number, r: number, shapes: readonly ResolveShape[],
    opts: Required<Pick<ResolveOpts, 'maxPasses' | 'tolerance'>>
      & ResolveOpts, acc: Acc, pre?: PreCandidates): number {
  const filter = opts.filter;
  const offs = offsetsFor(half, r);
  const fx = Math.sin(heading), fz = Math.cos(heading);
  const reach0 = half + r + .3; // candidate margin beyond footprint
  let anyHit = false;
  let candidates: number[] = [];
  for (let recompute = 0; ; recompute++) {
    // Swept callers pre-select once around the travel midpoint;
    // reuse while the body stays within the selection margin.
    candidates = (pre && recompute === 0
        && Math.hypot(pos.x - pre.selX, pos.z - pre.selZ) <= pre.margin)
      ? pre.list
      : selectCandidates(pos.x, pos.z, reach0, shapes, filter);
    const selX = pos.x, selZ = pos.z;
    for (let pass = 0; pass < opts.maxPasses; pass++) {
      acc.passes = Math.max(acc.passes, pass + 1);
      let maxApplied = 0;
      for (const off of offs) {
        for (const i of candidates) {
          const s = shapes[i];
          const cx = pos.x + fx * off, cz = pos.z + fz * off;
          if (broadReject(cx, cz, r, s)) continue;
          const push = shapePush(cx, cz, r, s);
          if (!push || !(push.pen > 0) || !finite(push.nx, push.nz)) continue;
          pos.x += push.nx * push.pen;
          pos.z += push.nz * push.pen;
          anyHit = true;
          if (push.pen > maxApplied) maxApplied = push.pen;
          const contact: ResolveContact = {
            nx: push.nx, nz: push.nz, pen: push.pen, off,
            shapeIndex: i, id: s.id, kind: s.kind };
          acc.contacts ??= new Map();
          const prevC = acc.contacts.get(i);
          if (!prevC || push.pen > prevC.pen) acc.contacts.set(i, contact);
          if (push.pen > acc.deepest) {
            acc.deepest = push.pen; acc.nx = push.nx; acc.nz = push.nz;
          }
          acc.hit = true;
          opts.onContact?.(contact);
        }
      }
      if (maxApplied <= opts.tolerance) break; // converged this pose
    }
    const moved = Math.hypot(pos.x - selX, pos.z - selZ);
    if (moved <= .3 || recompute >= 2) break;
  }
  if (!anyHit) return 0;
  // Measure residual honestly: deepest penetration still present,
  // without applying it. Only paid when contact actually happened.
  // Candidates are current within the 0.3m margin by construction;
  // a body still moving after 2 recomputes gets a full-list measure.
  let residual = 0;
  const measure = (i: number) => {
    const s = shapes[i];
    for (const off of offs) {
      const cx = pos.x + fx * off, cz = pos.z + fz * off;
      if (broadReject(cx, cz, r, s)) continue;
      const push = shapePush(cx, cz, r, s);
      if (push && push.pen > residual) residual = push.pen;
    }
  };
  for (const i of candidates) measure(i);
  return residual;
}

function prepare(body: ResolveBody, shapes: readonly ResolveShape[],
    opts: ResolveOpts) {
  return {
    maxPasses: Math.max(1, opts.maxPasses ?? 4),
    tolerance: opts.tolerance ?? RESOLVE_TOLERANCE,
    half: Math.max(0, body.half), r: Math.max(0, body.r),
  };
}

function finish(body: ResolveBody, pos: { x: number; z: number },
    heading: number, wantX: number, wantZ: number, residual: number,
    substeps: number, stepLen: number, capped: boolean,
    tolerance: number, acc: Acc): ResolveResult {
  return {
    x: pos.x, z: pos.z, heading,
    hit: acc.hit, nx: acc.nx, nz: acc.nz,
    residual, converged: residual <= tolerance,
    passes: acc.passes, substeps, stepLen, capped,
    correctionX: pos.x - wantX, correctionZ: pos.z - wantZ,
    contacts: acc.contacts ? [...acc.contacts.values()] : [],
  };
}

const newAcc = (): Acc => ({
  contacts: null, hit: false, nx: 0, nz: 0, deepest: 0, passes: 0 });

/** Discrete convergence resolve at the body's current pose.
 *  Drop-in for resolveBodyWorld / NPC world loop. NOTE: pose-only
 *  resolve cannot detect tunnelling that already happened (body
 *  already past the post) — use resolveSwept with the previous pose
 *  wherever a displacement is known. */
export function resolvePose(body: ResolveBody,
    shapes: readonly ResolveShape[], opts: ResolveOpts = {}): ResolveResult {
  const acc = newAcc();
  const pos = { x: body.x, z: body.z };
  if (!finite(body.x, body.z, body.heading, body.half, body.r))
    return finish(body, pos, body.heading, body.x, body.z,
      Infinity, 1, 0, false, opts.tolerance ?? RESOLVE_TOLERANCE, acc);
  const p = prepare(body, shapes, opts);
  const residual = resolveAtPose(pos, body.heading, p.half, p.r,
    shapes, { ...opts, maxPasses: p.maxPasses,
    tolerance: p.tolerance }, acc);
  return finish(body, pos, body.heading, body.x, body.z,
    residual, 1, 0, false, p.tolerance, acc);
}

/** Swept resolve: move `body` (at its PREVIOUS pose) by displacement
 *  (dx,dz,dHeading) in <=maxStep tip-travel substeps, resolving at
 *  the start pose and every intermediate pose. This is the
 *  anti-tunnelling path for player/traffic/parked/NPC alike: pass
 *  prev pose + (new-prev) from the integrator. Tangential motion
 *  survives contact (push-out projects the remainder along the
 *  surface), so wall slide/scrape feel is preserved; velocity
 *  response stays the caller's via onContact. */
export function resolveSwept(body: ResolveBody, dx: number, dz: number,
    dHeading: number, shapes: readonly ResolveShape[],
    opts: ResolveOpts = {}): ResolveResult {
  const acc = newAcc();
  const pos = { x: body.x, z: body.z };
  const wantX = body.x + dx, wantZ = body.z + dz;
  const endHeading = body.heading + dHeading;
  if (!finite(body.x, body.z, body.heading, body.half, body.r,
      dx, dz, dHeading))
    return finish(body, pos, body.heading, body.x, body.z,
      Infinity, 1, 0, false, opts.tolerance ?? RESOLVE_TOLERANCE, acc);
  const p = prepare(body, shapes, opts);
  const { n, stepLen, capped } = substepCount(dx, dz, dHeading,
    p.half, p.r, opts.maxStep ?? RESOLVE_MAX_STEP,
    opts.maxSubsteps ?? 32);
  const o = { ...opts, maxPasses: p.maxPasses, tolerance: p.tolerance };
  // One candidate selection around the travel midpoint for the whole
  // sweep (margin covers half the travel + correction slack).
  const travel = Math.hypot(dx, dz);
  const pre: PreCandidates = {
    list: selectCandidates(body.x + dx / 2, body.z + dz / 2,
      p.half + p.r + travel / 2 + .3, shapes, opts.filter),
    selX: body.x + dx / 2, selZ: body.z + dz / 2,
    margin: travel / 2 + .3 };
  // Start pose first: a body shoved into a wall last substep gets
  // the world-last-word treatment before it moves again.
  let residual = resolveAtPose(pos, body.heading, p.half, p.r,
    shapes, o, acc, pre);
  for (let i = 1; i <= n; i++) {
    // Carry the RESOLVED position forward, never re-aim at the
    // original line: a target line through a post centre would cross
    // the centre inside the contact window and push-out would flip
    // to the far side (tunnelling inside one swept call). From a
    // resolved pose (centre distance >= r+R >= .46 for the smallest
    // body/post pair) a <=.25 m step cannot reach the centre, so
    // push-out always exits the near side. Tangential step component
    // still applies in full from the surface: wall slide preserved,
    // normal component absorbed per substep.
    pos.x += dx / n;
    pos.z += dz / n;
    residual = resolveAtPose(pos, body.heading + dHeading * (i / n),
      p.half, p.r, shapes, o, acc, pre);
  }
  return finish(body, pos, endHeading, wantX, wantZ,
    residual, n, stepLen, capped, p.tolerance, acc);
}

/** Remove the into-surface component of a velocity for each distinct
 *  contact normal, preserving tangential slide. NPC/traffic knock
 *  velocity wiring: without this the velocity keeps pressing into
 *  the wall every substep (jitter / gap squeeze, L3 §1.6 class).
 *  Player vehicle keeps its richer applyPush response — do not
 *  replace that with this. */
export function cancelIntoVelocity(vx: number, vz: number,
    contacts: readonly { nx: number; nz: number }[]):
    { vx: number; vz: number } {
  if (!finite(vx, vz)) return { vx: 0, vz: 0 };
  const seen: { nx: number; nz: number }[] = [];
  for (const c of contacts) {
    if (!finite(c.nx, c.nz)) continue;
    if (seen.some(s => s.nx * c.nx + s.nz * c.nz > .85)) continue;
    seen.push(c);
    const vn = vx * c.nx + vz * c.nz;
    if (vn < 0) { vx -= vn * c.nx; vz -= vn * c.nz; }
  }
  return { vx, vz };
}

/** A vehicle footprint as one capsule2d shape (nose-tail segment,
 *  r = footprint r): the true side surface, no scallop. Lets an NPC
 *  resolve vs world + vehicles in a single resolveSwept call.
 *  (Vehicle-vs-vehicle impulse stays on footprintContact +
 *  collision.ts — untouched.) */
export function footprintCapsule(x: number, z: number, heading: number,
    fp: { half: number; r: number }, id?: string): ResolveShape {
  const fx = Math.sin(heading), fz = Math.cos(heading);
  return { kind: 'capsule2d',
    ax: x - fx * fp.half, az: z - fz * fp.half,
    bx: x + fx * fp.half, bz: z + fz * fp.half, r: fp.r, id };
}

/** Adapt the legacy anonymous arrays (testLoop colliders /
 *  boxColliders) to ResolveShape[]. Reuses `out` entries in place —
 *  keep one array, refresh it when lengths change (placeGLB mutates
 *  box entries in place on load, so refresh per frame is safest;
 *  ~hundreds of field copies, no allocation after warm-up). */
export function legacyShapes(
    circles: readonly { x: number; z: number; r: number }[],
    boxes: readonly { x: number; z: number; hw: number; hd: number;
      rot: number }[],
    out: ResolveShape[] = []): ResolveShape[] {
  let i = 0;
  for (const c of circles) {
    const e = out[i];
    if (e && e.kind === 'circle') { e.x = c.x; e.z = c.z; e.r = c.r; }
    else out[i] = { kind: 'circle', x: c.x, z: c.z, r: c.r };
    i++;
  }
  for (const b of boxes) {
    const e = out[i];
    if (e && e.kind === 'obb') {
      e.x = b.x; e.z = b.z; e.hw = b.hw; e.hd = b.hd; e.rot = b.rot;
    } else out[i] = { kind: 'obb', x: b.x, z: b.z, hw: b.hw,
      hd: b.hd, rot: b.rot };
    i++;
  }
  out.length = i;
  return out;
}
