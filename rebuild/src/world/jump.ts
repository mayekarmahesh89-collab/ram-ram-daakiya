// jump.ts — Drive61 wF: on-foot jump / crouch / mantle, realistic
// heights. Pure, three-free, DOM-free (same contract as stepUp.ts);
// main.ts owns input, registry queries and the pose adapter.
//
// Realism anchors (adult man, ~1.72m hero, no superhero numbers):
//  - Drive86: jump height/gravity are single-sourced in
//    jumpLaw.ts — the shipped GTA hop (v0 4.35, g 13.2, apex
//    .72m, airtime .66s), NOT the old 0.42m/2.87/9.81 law this
//    file used to define while main.ts ran heroActions. This
//    file's ballistic state is mantle/fall support; tryJump
//    must agree with the shipped hop if it is ever wired in.
//  - Carrying lowers it by JUMP_CARRY_V0_SCALE (apex x scale^2,
//    fragile a further .88x, heavy = no jump, as in main.ts).
//    Crouch-jump 0.8x apex.
//    Wading deeper than ankle (0.25m) = no jump at all.
//  - Crouch: hips drop ~0.34m (head ~1.38m), speed cap 0.95 m/s
//    (crouch-walk, not a sprint), no sprint while crouched.
//  - Mantle (hands on ledge, press up): ledge top 0.42-1.30m above
//    the feet. Below 0.42 step-up/jump already handles it; above
//    1.30 (above shoulder height 1.42 minus hand purchase) a man
//    cannot mantle without a pull-up bar — house walls (2.8m),
//    haystacks (3.2m) and handpump bodies stay unclimbable.
//    In-world targets: sacks 0.85, hauz 0.82, drum 0.88, clay
//    wall 0.75, dung stack 1.20, kirana counter 1.00, well rim
//    0.95. Ledges already walk-climbable (stepUp >= rise: charpai
//    0.53/0.55, crate 0.64/0.64) are NOT mantled — walking into
//    them already climbs, Space must not hijack that.
//  - Walking off a drop > 0.45m is a fall (gravity, landing dip),
//    not the step-down ease; <= 0.45 keeps the stride ease-down.
//  - Air control is weak by design: yaw x0.35, horizontal accel
//    capped 1.4 m/s^2, speed cannot exceed takeoff speed (no
//    mid-air sprint gain). Momentum is preserved, direction is
//    mostly committed at takeoff, like a real jump.
import { closestPoint2D, signedDist2D, type Collider } from './colliders.ts';
import { JUMP_G, JUMP_APEX_M, JUMP_CARRY_V0_SCALE, jumpPhase,
  landingSquash } from './jumpLaw.ts';

export const GRAVITY = JUMP_G;
export const JUMP_APEX = JUMP_APEX_M; // .717m, jumpLaw-derived
export const CROUCH_SPEED = 0.95;      // m/s crouch-walk cap
export const CROUCH_DROP = 0.34;       // hip/head drop at full crouch
export const MANTLE_MIN_RISE = 0.42;   // below: step-up / jump
export const MANTLE_MAX_RISE = 1.30;   // above: cannot mantle
export const MANTLE_REACH = 0.80;      // edge distance from centre
export const FALL_DROP = 0.45;         // support drop that = fall
export const AIR_YAW_K = 0.35;
export const AIR_ACCEL = 1.4;          // m/s^2 mid-air steer
const COYOTE_S = 0.12;
const BUFFER_S = 0.15;

export type CarryClass = 'none' | 'normal' | 'fragile' | 'heavy';

/** Jump apex for the load in his arms; 0 = cannot jump. */
export function jumpApex(carry: CarryClass, crouchW: number,
  waterDepth: number): number {
  if (waterDepth > 0.25) return 0; // thigh-deep: no takeoff
  const carryApex = JUMP_APEX * JUMP_CARRY_V0_SCALE ** 2;
  const base = carry === 'heavy' ? 0 // main.ts: heavy = no jump
    : carry === 'fragile' ? carryApex * 0.88 // he protects it
    : carry === 'normal' ? carryApex : JUMP_APEX;
  const wade = waterDepth > 0.08 ? 0.6 : 1; // ankle water drags
  return base * wade * (1 - 0.2 * Math.min(1, Math.max(0, crouchW)));
}

export interface MantleTarget {
  id: string; toX: number; toZ: number; toY: number; rise: number;
}

interface MantleRun extends MantleTarget {
  t: number; dur: number;
  fromX: number; fromZ: number; fromY: number;
}

export interface JumpState {
  mode: 'ground' | 'air' | 'mantle';
  /** Absolute feet Y while air/mantle; stale on ground. */
  y: number;
  vy: number;
  crouchW: number;   // 0..1 eased
  landDip: number;   // 0..1 landing absorption, decays
  coyoteT: number;
  bufferT: number;
  takeoffSpeed: number;
  mantle: MantleRun | null;
}

export const createJumpState = (): JumpState => ({
  mode: 'ground', y: 0, vy: 0, crouchW: 0, landDip: 0,
  coyoteT: 0, bufferT: 0, takeoffSpeed: 0, mantle: null,
});

/** Force back to grounded (vehicle enter/exit, seat, dialogue,
 *  teleport): vertical state must never leak across modes. */
export function resetJump(s: JumpState): void {
  s.mode = 'ground'; s.vy = 0; s.coyoteT = 0; s.bufferT = 0;
  s.mantle = null; s.crouchW = 0; s.landDip = 0;
}

/** Take off if grounded (or inside coyote time). Returns true on
 *  takeoff; in air it only arms the landing buffer. */
export function tryJump(s: JumpState, feetY: number, apex: number,
  groundSpeed: number): boolean {
  if (apex <= 0 || s.mode === 'mantle') return false;
  if (s.mode === 'air' && s.coyoteT <= 0) { s.bufferT = BUFFER_S; return false; }
  s.mode = 'air';
  s.y = feetY;
  s.vy = Math.sqrt(2 * GRAVITY * apex);
  s.takeoffSpeed = Math.abs(groundSpeed);
  s.coyoteT = 0; s.bufferT = 0;
  return true;
}

/** Support fell away under him (walked off a ledge): gravity from
 *  rest, with a short coyote window to still jump. */
export function startFall(s: JumpState, feetY: number,
  groundSpeed: number): void {
  if (s.mode !== 'ground') return;
  s.mode = 'air'; s.y = feetY; s.vy = 0;
  s.takeoffSpeed = Math.abs(groundSpeed);
  s.coyoteT = COYOTE_S;
}

export interface JumpEvents {
  /** Impact speed m/s on landing this step, else 0. */
  landedVy: number;
  mantleDone: boolean;
}

/** Advance vertical state one substep. `groundY` = support top
 *  under the hero now (terrain or step/ledge top, from stepUp
 *  supportAt at the current feet height). Crouch only builds on
 *  the ground; landing dip always decays. */
export function stepJump(s: JumpState, dt: number, groundY: number,
  crouchHeld: boolean): JumpEvents {
  const ev: JumpEvents = { landedVy: 0, mantleDone: false };
  const crouchWant = crouchHeld && s.mode === 'ground' ? 1 : 0;
  const k = 1 - Math.exp(-dt * 11); // crouch settles ~0.35s, no snap
  s.crouchW += (crouchWant - s.crouchW) * k;
  if (Math.abs(s.crouchW - crouchWant) < 0.005) s.crouchW = crouchWant;
  s.landDip *= Math.exp(-dt * 7);
  if (s.landDip < 0.01) s.landDip = 0;
  if (s.coyoteT > 0) s.coyoteT = Math.max(0, s.coyoteT - dt);
  if (s.bufferT > 0) s.bufferT = Math.max(0, s.bufferT - dt);

  if (s.mode === 'air') {
    // Exact ballistic substep (semi-implicit Euler shaved the
    // apex 0.42 -> 0.396 at 60Hz, a 6% height lie).
    s.y += s.vy * dt - 0.5 * GRAVITY * dt * dt;
    s.vy -= GRAVITY * dt;
    if (s.vy <= 0 && s.y <= groundY) {
      // Impact at the crossing, not step-end (overshoot read 3.02
      // for a 2.87 landing): v^2 = vImpact^2 + 2g*penetration.
      ev.landedVy = Math.sqrt(Math.max(0,
        s.vy * s.vy - 2 * GRAVITY * (groundY - s.y)));
      s.y = groundY; s.vy = 0; s.mode = 'ground';
      // Dip = landingSquash (jumpLaw): full hop lands at v0
      // (dip .725, same as heroActions squash), 1.2m ledge drop
      // at sqrt(2*g*1.2)=5.63 m/s (dip .94).
      s.landDip = landingSquash(ev.landedVy);
    }
  } else if (s.mode === 'mantle' && s.mantle) {
    s.mantle.t += dt;
    const p = mantlePose(s);
    if (p) s.y = p.y;
    if (s.mantle.t >= s.mantle.dur) {
      s.y = s.mantle.toY; s.vy = 0; s.mode = 'ground';
      s.landDip = Math.max(s.landDip, 0.35);
      s.mantle = null;
      ev.mantleDone = true;
    }
  }
  return ev;
}

/** Find a ledge worth mantling in front of the hero, or null.
 *  Pure geometry over registry candidates (caller queries a 1.6m
 *  radius, all solid classes). Rules: solid top in rise band,
 *  edge within reach, facing the face (not side-on), landing
 *  point 0.42m past the edge still on the top with headroom,
 *  not already walk-climbable, not an animal/interact entity. */
export function findMantle(cands: readonly Collider[], x: number,
  z: number, heading: number, feetY: number,
  minRise = MANTLE_MIN_RISE): MantleTarget | null {
  const fx = Math.sin(heading), fz = Math.cos(heading);
  let best: MantleTarget | null = null;
  let bestScore = Infinity;
  for (const c of cands) {
    if (c.cls !== 'hard' && c.cls !== 'climbable'
      && c.cls !== 'pushable' && c.cls !== 'steppable') continue;
    if (c.shape.kind === 'capsule2d' || c.shape.kind === 'heightfield') continue;
    if (c.role === 'animal') continue;
    if (c.entity?.startsWith('interact:')) continue;
    const rise = c.y1 - feetY;
    if (rise < minRise || rise > MANTLE_MAX_RISE) continue;
    if (c.stepUp >= rise - 1e-4) continue; // walk-climb already
    const sd = signedDist2D(c, x, z);
    if (sd > MANTLE_REACH || sd < -0.10) continue; // edge in reach, not inside
    const cp = closestPoint2D(c, x, z);
    // Facing the face: outward normal must oppose facing.
    if (-(cp.nx * fx + cp.nz * fz) < 0.55) continue;
    const toX = cp.x + fx * 0.42, toZ = cp.z + fz * 0.42;
    if (signedDist2D(c, toX, toZ) > -0.14) continue; // top too shallow to stand
    // Headroom + no taller solid occupying the landing spot.
    let blocked = false;
    for (const o of cands) {
      if (o === c || o.cls === 'soft' || o.cls === 'trigger'
        || o.cls === 'nonSolid') continue;
      if (o.y1 <= c.y1 + 0.05) continue;          // not above the top
      if (o.y0 >= c.y1 + 1.55) continue;          // overhead, clear
      if (signedDist2D(o, toX, toZ) < 0.20) { blocked = true; break; }
    }
    if (blocked) continue;
    const score = Math.abs(sd - 0.35) + rise * 0.1; // nearest face wins
    if (score < bestScore) {
      bestScore = score;
      best = { id: c.id, toX, toZ, toY: c.y1, rise };
    }
  }
  return best;
}

export function startMantle(s: JumpState, t: MantleTarget,
  x: number, z: number, feetY: number): void {
  s.mode = 'mantle'; s.vy = 0; s.coyoteT = 0; s.bufferT = 0;
  s.y = feetY;
  s.mantle = { ...t, t: 0,
    dur: 0.38 + t.rise * 0.28, // 0.85m ledge = 0.62s press-up
    fromX: x, fromZ: z, fromY: feetY };
}

/** Mantle body position this instant: XZ eases in, feet rise on a
 *  press-up curve (fast hands-plant lift, slow top-out settle,
 *  small overshoot clearance so toes clear the lip). */
export function mantlePose(s: JumpState):
  { x: number; z: number; y: number; k: number } | null {
  const m = s.mantle;
  if (!m) return null;
  const k = Math.min(1, m.t / m.dur);
  const xz = k * k * (3 - 2 * k);
  const lift = Math.min(1, k / 0.72);
  const yK = lift * lift * (3 - 2 * lift);
  const clear = Math.sin(Math.min(1, k) * Math.PI) * 0.03;
  return {
    x: m.fromX + (m.toX - m.fromX) * xz,
    z: m.fromZ + (m.toZ - m.fromZ) * xz,
    y: m.fromY + (m.toY - m.fromY) * yK + clear * (k < 1 ? 1 : 0),
    k,
  };
}

export interface JumpPose {
  /** 0..1 for the pickup-IK squat solver (hips -0.5m at 1). */
  squat01: number;
  spinePitchDeg: number;
}

/** Procedural pose targets (no jump/crouch clip in hero.glb):
 *  crouch = deep squat + hinge; air = leg tuck (more rising,
 *  reaching down falling) + lean; mantle = deep press-up squat
 *  mid-move easing to stand; landing dip adds absorption. */
export function jumpPose(s: JumpState): JumpPose {
  let squat = 0, pitch = 0;
  if (s.mode === 'mantle' && s.mantle) {
    const k = Math.min(1, s.mantle.t / s.mantle.dur);
    squat = 0.25 + 0.55 * Math.sin(k * Math.PI);
    pitch = 38 - 26 * k;
  } else if (s.mode === 'air') {
    const tuck = s.vy > 0 ? 0.42
      : Math.max(0.16, 0.42 + 0.20 * jumpPhase(s.vy)); // jumpLaw phase
    squat = tuck;
    pitch = 10 + Math.min(12, Math.abs(s.vy) * 2.5);
  } else {
    squat = s.crouchW * 0.62; // solver: 0.5*smooth(.62)=0.34m hip drop
    pitch = s.crouchW * 24;
  }
  squat = Math.min(0.92, squat + s.landDip * 0.45);
  pitch += s.landDip * 14;
  return { squat01: squat, spinePitchDeg: pitch };
}
