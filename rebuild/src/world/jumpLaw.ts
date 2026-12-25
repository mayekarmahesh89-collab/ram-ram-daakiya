// jumpLaw.ts — Drive86 lane WALK: SINGLE SOURCE for the on-foot jump.
//
// Before this, the hop was defined three inconsistent ways:
// jump.ts apex 0.42 m / v0 2.87 / air 0.59 s (dead in main.ts —
// only its mantle state runs), heroActions v0 4.35 at g 13.2
// (apex 0.72 m, air 0.66 s — the hop main.ts actually ships,
// clearing the .64 m crate), and chase.ts comments citing both.
// Pose normalisation, landing squash/dip and camera-thump
// suppression were each tuned to a different jump. Everything
// now derives from the two numbers below; change the hop here
// and pose/dip/thump/tests follow. No GLB/bone/clip changes
// (walkfix/Drive20 guardrail). Pure, three-free, DOM-free.
export const JUMP_V0 = 4.35;   // takeoff velocity m/s (shipped hop)
export const JUMP_G = 13.2;    // gravity m/s^2 (heavier than 9.81: snappy arc)
export const JUMP_APEX_M = JUMP_V0 * JUMP_V0 / (2 * JUMP_G); // 0.717 m
export const JUMP_AIR_S = 2 * JUMP_V0 / JUMP_G;              // 0.659 s
/** Touchdown speed of a full hop back to takeoff height = v0. */
export const JUMP_LAND_VY = JUMP_V0;
/** Early Space release caps rise at this vy (short hop). */
export const JUMP_RELEASE_CUT_VY = JUMP_V0 * 0.368;          // 1.60 m/s
/** Parcel in arms: takeoff scale (apex scales with its square). */
export const JUMP_CARRY_V0_SCALE = 0.82;
/** Air-pose phase: +1 takeoff, 0 apex, -1 full-hop touchdown. */
export const jumpPhase = (vy: number): number =>
  Math.max(-1, Math.min(1, vy / JUMP_V0));
/** Landing squash/dip 0..1 from touchdown speed. A full hop
 *  (4.35 m/s) reads 0.725 — the Drive72-tuned value, previously
 *  fallSpeed/6 in heroActions and landedVy/4.5 in jump.ts. */
export const landingSquash = (fallSpeed: number): number =>
  Math.min(1, Math.max(0, fallSpeed) / (JUMP_V0 * 1.38));
/** On-foot drops below this are a normal hop landing: camera
 *  must not thump (squash + footstep sell it). Was a bare 1.1 m
 *  in chase.ts; 1.53x apex keeps that value (1.097 m) derived. */
export const JUMP_THUMP_SUPPRESS_DROP_M = JUMP_APEX_M * 1.53;
