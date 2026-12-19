// Vehicle-vehicle collision, momentum-based (Drive6, Ratin 2026-12-19:
// "collision to another car just directly stop our car. That's not how
// realistic physics works"). Old model: any footprint touch halved the
// player's speed instantly and slowed traffic x0.6 — a wall, not a car.
//
// Model: 2D rigid bodies, impulse along the contact normal with
// restitution, tangential friction impulse (scrape), angular kick from
// contact offset vs centre of mass. Masses are real-ish kg. Result:
// rear-ending a stopped equal car at 40 leaves you rolling ~17 km/h and
// shoves it to ~23; a glancing sideswipe costs a few km/h and deflects;
// head-on into a truck is the only near-stop. No instant zero unless
// physics says so.
import type { VehicleId } from './vehicles.ts';

export const MASS: Record<VehicleId, number> = {
  pickup: 2100, // Tacoma double cab
  cycle: 95,    // bike + rider
  tractor: 2600,
  scooter: 180, // scooter + rider
  auto: 650,    // auto-rickshaw + driver
  truck: 5200,  // loaded rusty truck
};

export interface Body {
  x: number; z: number; heading: number;
  vx: number; vz: number; mass: number;
  yawVel: number; // rad/s
  halfLen: number;
}
export interface Impact {
  dvx: number; dvz: number; yawKick: number; // for body A
  ovx: number; ovz: number; oYawKick: number; // for body B
  closingKmh: number; normalSpeed: number; // m/s along normal
  glancing: number; // 0 head-on .. 1 pure scrape
}

/** Angular kick from an impulse (sx,sz) applied at contact (cx,cz).
 *  Lever arm clamped to 65% of half-length (drive7: contact midpoint
 *  gave the light car a huge lever, 85-102deg spins). Drive8: lever
 *  .55->.65, inertia 1.15->.9 — offset hits barely rotated the player;
 *  callers integrate the kick as a decaying yaw rate (tau .45s), so a
 *  .3-.5 rad/s kick is an 8-13deg shove, not a spin-out. */
function yawKickAt(body: Body, cx: number, cz: number, sx: number, sz: number): number {
  let rx = cx - body.x, rz = cz - body.z;
  const lever = Math.hypot(rx, rz), maxLever = body.halfLen * .65;
  if (lever > maxLever) { rx *= maxLever / lever; rz *= maxLever / lever; }
  const inertia = body.mass * Math.max(.3, body.halfLen * body.halfLen) * .9;
  const kick = (rz * sx - rx * sz) / inertia; // note heading sign convention
  return Math.max(-.7, Math.min(.7, kick));
}
/** Moment arm of the contact normal about the body centre (clamped
 *  lever), for the effective-mass term below. */
function normalArm(body: Body, cx: number, cz: number, nx: number, nz: number): number {
  let rx = cx - body.x, rz = cz - body.z;
  const lever = Math.hypot(rx, rz), maxLever = body.halfLen * .65;
  if (lever > maxLever) { rx *= maxLever / lever; rz *= maxLever / lever; }
  return rx * nz - rz * nx; // r x n
}

/** Contact point = midpoint of the two footprint centres that touched.
 *  Drive9: caller passes the TRUE contact normal (cnx,cnz, pointing
 *  from A toward B — footprintContact in main.ts computes it from the
 *  touching circles). Centre-to-centre normal (the old fallback, kept
 *  for trace tests) made a T-bone near a truck's tail shove the truck
 *  forward along its length, because the centres' line runs diagonally
 *  nose-to-tail; the true normal is sideways, so the truck is pushed
 *  sideways and spun, as it should be. */
export function vehicleImpact(a: Body, b: Body, cx: number, cz: number,
                              cnx?: number, cnz?: number): Impact | null {
  let nx: number, nz: number;
  const cd = cnx !== undefined && cnz !== undefined ? Math.hypot(cnx, cnz) : 0;
  if (cd > .01) { nx = cnx! / cd; nz = cnz! / cd; }
  else {
    nx = b.x - a.x; nz = b.z - a.z;
    const d = Math.hypot(nx, nz);
    if (d < .01) { nx = Math.sin(a.heading); nz = Math.cos(a.heading); }
    else { nx /= d; nz /= d; }
  }
  const rvx = a.vx - b.vx, rvz = a.vz - b.vz;
  const vn = rvx * nx + rvz * nz; // closing speed along normal
  if (vn <= 0) return null; // separating already
  const vt = -rvx * nz + rvz * nx; // tangential relative speed
  const relSpeed = Math.hypot(rvx, rvz);
  const glancing = relSpeed > .1 ? Math.abs(vt) / relSpeed : 0;

  // Restitution: cars crumple, they don't bounce. Slightly springy at
  // parking taps, dead at speed.
  const e = vn < 1.5 ? .3 : Math.max(.08, .3 - vn * .02);
  const invM = 1 / a.mass + 1 / b.mass;
  // Drive9 severity by contact point: effective mass at the contact,
  // 1/m + (r x n)^2/I per body. A square rear-end (r parallel n) keeps
  // full shove; a T-bone near the tail or an offset corner hit spends
  // part of the impulse on spin instead of pure translation, so the
  // struck vehicle rotates away rather than being launched whole.
  const armA = normalArm(a, cx, cz, nx, nz), armB = normalArm(b, cx, cz, nx, nz);
  const inertiaA = a.mass * Math.max(.3, a.halfLen * a.halfLen) * .9;
  const inertiaB = b.mass * Math.max(.3, b.halfLen * b.halfLen) * .9;
  const invMeff = invM + armA * armA / inertiaA + armB * armB / inertiaB;
  const jn = (1 + e) * vn / invMeff; // normal impulse magnitude
  // Tangential friction: panels scrape, tyres grip sideways. Capped by
  // Coulomb mu * jn so a sideswipe drags but never glues.
  const mu = .25; // Drive7: .45 sideswipe dragged auto 25->42.7kmh (energy from nowhere)
  let jt = vt / invM; // impulse to cancel tangential slip
  jt = Math.max(-mu * jn, Math.min(mu * jn, jt));
  const tx = -nz, tz = nx;
  const ix = jn * nx + jt * tx, iz = jn * nz + jt * tz;

  return {
    dvx: -ix / a.mass, dvz: -iz / a.mass, yawKick: yawKickAt(a, cx, cz, -ix, -iz),
    ovx: ix / b.mass, ovz: iz / b.mass, oYawKick: yawKickAt(b, cx, cz, ix, iz),
    closingKmh: relSpeed * 3.6, normalSpeed: vn, glancing,
  };
}

export interface Scrape {
  dvx: number; dvz: number; yawKick: number;
  ovx: number; ovz: number; oYawKick: number;
  intensity: number; // 0..1 friction force, for audio/shor hooks
}
/** Drive9 sustained scrape friction. A parallel sideswipe has vn<=0,
 *  so vehicleImpact returned null and the panels slid through each
 *  other silently at full speed (bulldoze with no cost). While the
 *  footprints overlap, tangential friction drags both bodies toward a
 *  common tangential velocity: force = mu * (penalty normal force
 *  from overlap depth), capped so the relative tangential speed can
 *  change at most ~3.5 m/s^2 (a light car is dragged along, not
 *  glued/instantly matched). Momentum-conserving split by mass.
 *  Normal (nx,nz) points from A toward B. Call every substep the
 *  contact persists and no fresh impulse fired. */
export function scrapeFriction(a: Body, b: Body, cx: number, cz: number,
                               nx: number, nz: number, pen: number, dt: number): Scrape | null {
  const d = Math.hypot(nx, nz);
  if (d < .01 || pen <= 0 || dt <= 0) return null;
  nx /= d; nz /= d;
  const tx = -nz, tz = nx;
  const vt = (a.vx - b.vx) * tx + (a.vz - b.vz) * tz; // A relative to B, tangential
  if (Math.abs(vt) < .05) return null;
  const invM = 1 / a.mass + 1 / b.mass;
  const normalForce = Math.min(12000, pen * 60000); // N, penalty spring
  const friction = .35 * normalForce; // N
  // Impulse magnitude: Coulomb, but never reverse the slip and never
  // change relative tangential speed faster than 3.5 m/s^2.
  const mag = Math.min(friction * dt, Math.abs(vt) / invM, 3.5 * dt / invM);
  if (mag <= 0) return null;
  const s = Math.sign(vt) * mag; // friction on B along +t*s, on A opposite
  return {
    dvx: -s * tx / a.mass, dvz: -s * tz / a.mass,
    yawKick: yawKickAt(a, cx, cz, -s * tx, -s * tz),
    ovx: s * tx / b.mass, ovz: s * tz / b.mass,
    oYawKick: yawKickAt(b, cx, cz, s * tx, s * tz),
    intensity: Math.max(0, Math.min(1, friction / 4200)),
  };
}

// ---- World collision helpers (Drive7) ----
// Building colliders were mirror-rotated: the world->local transform in
// main.ts used the forward THREE rotation instead of its inverse, so a
// house rotated +0.4 had its collider at -0.4 — 2.12m pass-through
// corners on one side, 3.15m invisible walls on the other.
// THREE rotation.y=rot maps local (lx,lz) -> world
//   wx = lx cos rot + lz sin rot
//   wz = -lx sin rot + lz cos rot
// Inverse (world -> local):
//   lx = dx cos rot - dz sin rot
//   lz = dx sin rot + dz cos rot
export interface BoxCollider { x: number; z: number; hw: number; hd: number; rot: number }
export interface Push { nx: number; nz: number; pen: number }

/** Circle vs oriented box. Returns push-out normal (world) + depth, or
 *  null when clear. Centre-inside exits via the shallowest face. */
export function circleBoxPush(px: number, pz: number, r: number, b: BoxCollider): Push | null {
  const dx = px - b.x, dz = pz - b.z;
  const cos = Math.cos(b.rot), sin = Math.sin(b.rot);
  const lx = dx * cos - dz * sin, lz = dx * sin + dz * cos;
  const qx = Math.max(-b.hw, Math.min(b.hw, lx));
  const qz = Math.max(-b.hd, Math.min(b.hd, lz));
  let ddx = lx - qx, ddz = lz - qz;
  const d = Math.hypot(ddx, ddz);
  if (d >= r) return null;
  let pen: number;
  if (d > .001) { ddx /= d; ddz /= d; pen = r - d; }
  else {
    const ex = b.hw - Math.abs(lx), ez = b.hd - Math.abs(lz);
    if (ex < ez) { ddx = Math.sign(lx) || 1; ddz = 0; pen = ex + r; }
    else { ddx = 0; ddz = Math.sign(lz) || 1; pen = ez + r; }
  }
  // local normal -> world (forward THREE rotation)
  return { nx: ddx * cos + ddz * sin, nz: -ddx * sin + ddz * cos, pen };
}

/** Circle vs circle collider push, or null when clear. */
export function circleCirclePush(px: number, pz: number, r: number,
    c: { x: number; z: number; r: number }): Push | null {
  const dx = px - c.x, dz = pz - c.z;
  const d = Math.hypot(dx, dz), min = c.r + r;
  if (d >= min) return null;
  if (d < .01) return { nx: 1, nz: 0, pen: min };
  return { nx: dx / d, nz: dz / d, pen: min - d };
}

/** Speed retained after a building contact. `into` = head-on-ness
 *  0..1 (1 = square), `fresh` = first contact this impact (crumple),
 *  otherwise a sustained scrape: dt-scaled scrub only, so sliding
 *  along a wall no longer multiplies speed to zero every substep
 *  (Drive6: scrape stopped dead in <0.5s). */
export function buildingSpeedKeep(into: number, fresh: boolean, dt: number): number {
  // Drive8: glancing hit kept 77% speed at into=.5 (into^2 curve too
  // soft in the middle). into^1.4 with 1.55 gain: .3->.69, .5->.41,
  // .7->.06, 1->.05. Sustained scrape bleeds even at into~0 (panel
  // friction while overlapping, regardless of normal-velocity sign —
  // caller must invoke it while in contact, not only into>.05).
  if (fresh) return Math.max(.05, 1 - 1.55 * Math.pow(Math.max(0, into), 1.4));
  return Math.exp(-(.25 + into * into * 1.6) * dt);
}
