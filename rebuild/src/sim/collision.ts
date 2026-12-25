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
  sedan: 1250, lorry: 2100, // mini-lorry laden (kerb 1450 + load)
  bike: 210,    // motorcycle + rider
  bus: 11000, ptruck: 8500, thar: 1850, rpickup: 1750, // Drive79 laden heavy
  willys: 1250, ttruck: 14000, // Drive95 laden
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

/** Drive25 W10 momentum guard: a single NaN velocity/mass/contact
 *  used to flow through the impulse math (NaN <= 0 is false, so the
 *  separating check never fired) and poison the caller's vehicle
 *  state permanently. Non-finite or non-positive-mass input is
 *  "no contact", never a NaN impulse. Finite inputs are untouched:
 *  masses/restitution/caps are NOT retuned (w10 do-not-retune). */
function finiteBody(b: Body): boolean {
  return isFinite(b.x) && isFinite(b.z) && isFinite(b.vx) && isFinite(b.vz)
    && isFinite(b.heading) && isFinite(b.yawVel)
    && isFinite(b.mass) && b.mass > 0 && isFinite(b.halfLen) && b.halfLen > 0;
}

/** Drive42 w05: velocity of the contact point, incl. spin.
 *  vehicleImpact/scrapeFriction used centre velocity only, so a
 *  gaadi already yawing (parked/traffic yawVel, player yawRate) hit
 *  as if its corners were stationary: a tail swinging INTO you at
 *  yawVel*lever (0.85 rad/s x ~1.5m = 1.3 m/s) read vn<=0 =
 *  separating, no impulse, panels interpenetrated until separation
 *  shoved them apart. Heading + = nose toward +x from +z, so a point
 *  at r=(rx,rz) moves at yawVel*(rz,-rx) (same convention as
 *  yawKickAt). Zero yawVel = bit-identical to before. */
function contactVel(b: Body, cx: number, cz: number): { vx: number; vz: number } {
  const rx = cx - b.x, rz = cz - b.z;
  return { vx: b.vx + b.yawVel * rz, vz: b.vz - b.yawVel * rx };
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
  if (!finiteBody(a) || !finiteBody(b) || !isFinite(cx) || !isFinite(cz)) return null;
  let nx: number, nz: number;
  const cd = cnx !== undefined && cnz !== undefined ? Math.hypot(cnx, cnz) : 0;
  if (cd > .01) { nx = cnx! / cd; nz = cnz! / cd; }
  else {
    nx = b.x - a.x; nz = b.z - a.z;
    const d = Math.hypot(nx, nz);
    if (d < .01) { nx = Math.sin(a.heading); nz = Math.cos(a.heading); }
    else { nx /= d; nz /= d; }
  }
  const ca = contactVel(a, cx, cz), cb = contactVel(b, cx, cz);
  const rvx = ca.vx - cb.vx, rvz = ca.vz - cb.vz;
  const vn = rvx * nx + rvz * nz; // closing speed along normal, at the contact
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
  // Drive12 light-body cap: mu*jn alone lets a heavy gaadi hand a
  // cycle/scooter up to ~0.27*vn of tangential dv per impact, renewed
  // every cooldown — the sideswipe glue (cycle 15->48.4 alongside a
  // 50km/h pickup, audit 2026-12-20 item 8). Panel friction cannot
  // accelerate the lighter body by more than ~0.35 m/s in one hit;
  // the rest of a glancing hit is deflection, not drag-along.
  const jtCap = Math.min(mu * jn, .35 * Math.min(a.mass, b.mass));
  jt = Math.max(-jtCap, Math.min(jtCap, jt));
  const tx = -nz, tz = nx;
  const ix = jn * nx + jt * tx, iz = jn * nz + jt * tz;
  // Drive16 glancing yaw: footprint-circle normals tilt diagonal at
  // the corners, so a 5cm side clip at 80km/h (lat 1.85, pen~0,
  // glancing .97) still read vn=5m/s at a near-max lever and spun
  // the gaadi 14deg — a kiss, not a spin (probe 2026-12-20). Real
  // panel contact at a corner mostly scrapes/deflects; the spin
  // belongs to square/offset hits. Scale both kicks by
  // (1-.7*glancing): clip .47->.15rad/s (~4deg), lat1.2 .70->.39,
  // head-on/offset (glancing~0) unchanged. Linear impulse (speed
  // retained, momentum) untouched.
  const kickScale = 1 - .7 * glancing;

  return {
    dvx: -ix / a.mass, dvz: -iz / a.mass, yawKick: yawKickAt(a, cx, cz, -ix, -iz) * kickScale,
    ovx: ix / b.mass, ovz: iz / b.mass, oYawKick: yawKickAt(b, cx, cz, ix, iz) * kickScale,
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
 *  common tangential velocity. Momentum-conserving split by mass.
 *  Normal (nx,nz) points from A toward B. Call every substep the
 *  contact persists and no fresh impulse fired.
 *
 *  Drive12 anti-glue caps (audit 2026-12-20 item 8: cycle 15->48.4
 *  alongside a 50km/h pickup in 3s of held contact). The old penalty
 *  normal force (up to 12000N — 12x a cycle+rider's weight) and
 *  3.5 m/s^2 relative-accel cap let panel friction tow a light body
 *  up to the heavy body's speed. Now: normal force is capped by a
 *  fraction of the LIGHTER body's weight (a cycle cannot be pressed
 *  into a pickup harder than its own tyres/frame allow — it deflects
 *  or falls, it is not towed), relative tangential accel <=1.1 m/s^2,
 *  and the lighter body's own tangential accel <=0.55 m/s^2, so 3s
 *  of held sideswipe gains a cycle at most ~6km/h, not 33. */
export function scrapeFriction(a: Body, b: Body, cx: number, cz: number,
                               nx: number, nz: number, pen: number, dt: number): Scrape | null {
  if (!finiteBody(a) || !finiteBody(b) || !isFinite(cx) || !isFinite(cz)
    || !isFinite(nx) || !isFinite(nz) || !isFinite(pen) || !isFinite(dt)) return null;
  const d = Math.hypot(nx, nz);
  if (d < .01 || pen <= 0 || dt <= 0) return null;
  nx /= d; nz /= d;
  const tx = -nz, tz = nx;
  const ca = contactVel(a, cx, cz), cb = contactVel(b, cx, cz);
  const vt = (ca.vx - cb.vx) * tx + (ca.vz - cb.vz) * tz; // A rel. B at contact, tangential
  if (Math.abs(vt) < .05) return null;
  const invM = 1 / a.mass + 1 / b.mass;
  const lightMass = Math.min(a.mass, b.mass);
  const normalForce = Math.min(12000, pen * 60000, .35 * lightMass * 9.81); // N
  const friction = .22 * normalForce; // N, panel-on-panel
  // Impulse magnitude: Coulomb, never reverse the slip, relative
  // tangential accel <=1.1 m/s^2, lighter-body accel <=0.55 m/s^2.
  const mag = Math.min(friction * dt, Math.abs(vt) / invM,
    1.1 * dt / invM, .55 * lightMass * dt);
  if (mag <= 0) return null;
  const s = Math.sign(vt) * mag; // friction on B along +t*s, on A opposite
  // Drive15 panel cam-apart: scrape was purely tangential — zero
  // lateral deflection velocity, so a sideswipe only separated by
  // positional push-out and re-penetrated next substep if the driver
  // held line (grind along the other gaadi). Overlapping panels cam
  // apart: normal impulse proportional to penetration, momentum-
  // conserving, lighter body's deflection accel capped ~1.2 m/s^2.
  const jn = Math.min(pen * 14000, 1.2 * lightMass) * dt;
  const ix = s * tx + jn * nx, iz = s * tz + jn * nz;
  return {
    dvx: -ix / a.mass, dvz: -iz / a.mass,
    yawKick: yawKickAt(a, cx, cz, -ix, -iz),
    ovx: ix / b.mass, ovz: iz / b.mass,
    oYawKick: yawKickAt(b, cx, cz, ix, iz),
    // Drive25 W10-A scrape intensity: was (mag/dt)/1600, mass-capped
    // via the light-body force cap, so a pickup sideswiping a cycle
    // at 50-vs-15 km/h read 0.033 (-46 dB, inaudible) while the same
    // rub pickup<->pickup was loud. Intensity is a SOUND/shor level,
    // not a force: derive it from tangential slip speed and
    // penetration, which is what panel rub actually sounds like.
    // Physics caps above untouched. 50-vs-15 pen .2 -> .858;
    // pen .02 kiss -> .143; |vt|<.05 already returned null above.
    intensity: Math.min(1, .25 + .75 * Math.min(1, Math.abs(vt) / 12))
             * Math.min(1, pen / .12),
  };
}

export interface SustainedPush {
  dvx: number; dvz: number; yawKick: number;
  ovx: number; ovz: number; oYawKick: number;
}
/** Drive15 creep push: throttling into a parked gaadi was a wall —
 *  impulse gate (normalSpeed>.35) + scrape (tangential only) +
 *  grind-pin + separation share scaled by closing meant 3s full
 *  throttle moved a parked equal pickup 0.03m, player pinned
 *  0.5km/h (probe 2026-12-20). Real bumper push: engine force
 *  through the contact rolls the parked gaadi. Normal (nx,nz)
 *  points A->B; `drive` 0..1 = throttle aligned into the contact.
 *  Two terms: closing-velocity cancellation split by mass (the
 *  sub-impulse-gate tap still transfers), plus engine push force
 *  4.2*mA capped so B's accel <=5 m/s^2, fading as B's normal
 *  speed passes the push target (max(A speed, 1.4*drive) capped
 *  2.2, +0.6) so it rolls away at creep pace, never launches.
 *  A's decel is load-capped (closing*.25 + 2.2*drive*dt): the
 *  engine/ground supply the rest, so A keeps creeping instead of
 *  stalling against its own push force. Caller must NOT also
 *  grind-pin A against a movable vehicle (that pin is for walls);
 *  separation share should floor at drive*.85 of inverse-mass so
 *  positional resolve moves B too. Sim (engine 2.5 m/s^2, parked
 *  roll friction 1.5+.55v): pickup->pickup 3.6m/3s @7.5km/h,
 *  ->truck 0.7m, tractor->truck 1.4m, scooter->pickup ~0. */
export function sustainedPush(a: Body, b: Body, cx: number, cz: number,
                              nx: number, nz: number, dt: number,
                              drive: number): SustainedPush | null {
  if (!finiteBody(a) || !finiteBody(b) || !isFinite(cx) || !isFinite(cz)
    || !isFinite(nx) || !isFinite(nz) || !isFinite(dt) || !isFinite(drive)) return null;
  const d = Math.hypot(nx, nz);
  if (d < .01 || dt <= 0) return null;
  nx /= d; nz /= d;
  const dr = Math.max(0, Math.min(1, drive));
  const av = a.vx * nx + a.vz * nz, bv = b.vx * nx + b.vz * nz;
  const closing = av - bv;
  if (closing <= -.02 && dr <= 0) return null;
  const invM = 1 / a.mass + 1 / b.mass;
  // Drive18 push-coupling rate cap (Drive17 worst #5: 20km/h centre
  // T-bone dead-stopped). The closing term killed 55% of closing
  // velocity PER SUBSTEP (dvA cap closing*.25/step, dt-independent):
  // a rigid glue with ~1.3-substep time constant, so the player
  // inherited the struck gaadi's full sideways tyre friction
  // (7.2 m/s^2) instead of a mass-shared, crumple-compliant load,
  // and separation/re-impact cycles drained the rest (probe
  // 2026-12-20, real Vehicle + stepParked replica: impact retained
  // 8.0km/h, +0.5s 3.3, +1s 0.0, parked disp 0.98m). Closing
  // coupling is now a dt-scaled relative accel (<=3.5 m/s^2, so
  // equal-mass coupling decel <=1.75 m/s^2 — panel/crumple
  // compliance, not a weld) and dvA splits: momentum part jClose/mA
  // in full, engine part load-capped as before (creep unchanged:
  // closing~0 gives dvA=2.2*drive*dt exactly as Drive15).
  const jClose = Math.min(Math.max(0, closing) * .55 / invM,
    3.5 * dt / invM);
  // Drive19 side-creep wall (W9 audit): throttling from standstill
  // into the SIDE of a parked equal pickup moved it 0.09m in 3s,
  // player pinned 0.0km/h — a house, not a gaadi (rear creep
  // 4.64m/3s). Two caps made it a wall: engine accel on B capped
  // 4.2-5 m/s^2, under B's sideways tyre friction (7.2), so B
  // never slid; and dvA total (jClose/mA uncapped + 2.2*dt engine
  // cap) summed ~3.3 m/s^2, the pickup's whole launch accel, so
  // A stalled at 0.05km/h. A bumper shove is direction-aware now:
  // lat2 = (normal . B-left)^2 (1 = pure side push, 0 = rear
  // push). Side push force rises to just over kinetic-mu*g on B
  // (7.8*mB, B-accel cap 5+2.8*lat2) but never past A's tractive
  // limit 8.5*mA, so a scooter still cannot shove a pickup
  // sideways and a pickup cannot slide a truck; fade target drops
  // (side slide creeps ~0.8 m/s, not a launch). A's total load
  // decel is capped while driving into the contact
  // ((2.6+4*closing)*clamp((mB/mA)^2.5,.35,1) m/s^2, blended by drive so
  // coast coupling is Drive18-exact): engine/ground supply the
  // rest, A creeps at shove pace instead of stalling, and the
  // closing term in the cap stops A accelerating through B.
  const latN = nx * Math.cos(b.heading) - nz * Math.sin(b.heading);
  const lat2 = latN * latN;
  const fadeW = .6 - .3 * lat2;
  const fade = Math.max(0, Math.min(1,
    (Math.min(Math.max(av, dr * (1.4 - .7 * lat2)), 2.2 - 1.3 * lat2)
      + fadeW - bv) / fadeW));
  const jEng = Math.min(
    dr * Math.min(Math.max(4.2 * a.mass, lat2 * 7.8 * b.mass),
      8.5 * a.mass),
    (5 + 2.8 * lat2) * b.mass) * fade * dt;
  const j = jClose + jEng;
  if (j <= 0) return null;
  let dvA = jClose / a.mass + Math.min(jEng / a.mass, dr * 2.2 * dt);
  if (dr > 0) {
    const loadCap = (2.6 + 4 * Math.max(0, closing))
      * Math.max(.35, Math.min(1, Math.pow(b.mass / a.mass, 4))) * dt; // Drive22 tractor side-creep stall
    dvA = Math.min(dvA, dr * loadCap + (1 - dr) * dvA);
  }
  return {
    dvx: -dvA * nx, dvz: -dvA * nz,
    yawKick: yawKickAt(a, cx, cz, -j * nx, -j * nz),
    ovx: j * nx / b.mass, ovz: j * nz / b.mass,
    oYawKick: yawKickAt(b, cx, cz, j * nx, j * nz),
  };
}

/** Drive18 positional separation share for body B (fraction of the
 *  penetration B absorbs; A absorbs 1-share). Was inline in main.ts
 *  as inverse-mass * clamp(closing/1.5): at the closing speeds of a
 *  sustained T-bone re-contact (~0.5 m/s) the struck gaadi took
 *  only ~17% of the push-out and the player 83%, so the player's
 *  POSITION was pinned at the struck side while the readout still
 *  showed speed — positional dead-stop glue on top of the velocity
 *  coupling. Now: full share once closing reaches the impulse gate
 *  class (0.4 m/s), boosted 1.4x inverse-mass (cap .85) for
 *  crumple compliance — the struck panel/gaadi gives way ahead of
 *  the nose instead of the nose stopping at the surface — while
 *  creep (closing~0) still scales by driveInto*driveFloor so a
 *  parked gaadi is not bulldozed by separation alone at a tap.
 *  Equal mass: closing>=.4 share .70 (was .17 at closing .5). */
export function separationShare(mA: number, mB: number, closing: number,
                                driveInto = 0, driveFloor = .85): number {
  const inv = mA / (mA + mB);
  const boost = Math.min(.85, inv * 1.4);
  const k = Math.max(0, Math.min(1,
    Math.max(Math.max(0, closing) / .4, driveInto * driveFloor)));
  return boost * k;
}

/** Drive18 fresh-impact gate. The 0.4s impulse cooldown alone let a
 *  sustained-contact T-bone re-fire a full restitution impulse the
 *  moment it expired (probe: second impact vn=1.66 at +0.41s,
 *  contact never broken, player 6.9->3.1km/h in one step — a second
 *  crash that never happened; crumple was already spent). An impulse
 *  is fresh only if contact actually broke for >0.15s, or the new
 *  closing is violent enough to be a genuinely new hit (vn>2.2,
 *  e.g. throttling back in / a third gaadi shoving you in).
 *  Otherwise sustainedPush/scrape carry the contact. */
export function freshImpact(contactGapSec: number, normalSpeed: number): boolean {
  return contactGapSec > .15 || normalSpeed > 2.2;
}

/** Drive18 traffic emergency swerve: desired lateral velocity
 *  (m/s, + = toward driver's left) when braking alone cannot avoid
 *  contact, else 0. Drive17 braking already sits at the physical
 *  limit inside emergency distance (impact speed = sqrt(v^2 -
 *  2*8.5*d) in replica), so an obstacle entering there still hits
 *  square; a real driver swerves. Fires only when the decel needed
 *  to stop before CONTACT (not the follow gap) exceeds the 8.0
 *  emergency tier — normal approaches that braking handles never
 *  swerve. Direction away from the obstacle's lateral offset
 *  (latSigned + = obstacle to the left); centred obstacle swerves
 *  right, toward road centre (traffic lane is offset left, the
 *  shoulder side has less room). Magnitude commits to clearing
 *  `clearance` (footprint radii sum + margin) by contact time,
 *  capped 3.8 m/s; caller drives knock lateral velocity toward it
 *  at <=7 m/s^2 and keeps full braking (brake-cut replica was
 *  strictly worse: hit faster AND cleared less). Replica
 *  (circle-pair contact): 20m/s obstacle@25m hit 26->19kmh clip,
 *  25@40 17->6, 10@10 offset .8m avoided; stops-clear cases
 *  unchanged (no swerve). */
export function trafficSwerveVel(speed: number, dist: number,
                                 contactDist: number, latSigned: number,
                                 clearance: number, follow = 0): number {
  const rel = Math.max(0, speed - Math.max(0, follow));
  const d = dist - contactDist;
  if (rel < 1 || d <= 0) return 0;
  const req = rel * rel / (2 * d); // decel to stop exactly at contact
  if (req <= 8.0) return 0;
  const need = clearance - Math.abs(latSigned);
  if (need <= 0) return 0;
  const ttc = d / rel;
  if (ttc < .25) return 0; // too late: brace, a swerve only clips worse
  const dir = latSigned > .4 ? -1 : latSigned < -.4 ? 1 : -1;
  return dir * Math.max(1.6, Math.min(3.8, 2.0 * need / Math.max(ttc, .35)));
}

/** Drive17 parked lateral (sideways-slide) friction decel, m/s^2.
 *  Was inline in main.ts stepParked as 7+.6|lat| UNCAPPED: a parked
 *  gaadi launched sideways at 9 m/s (60km/h T-bone) decelerated at
 *  12.4 m/s^2 and at 25 m/s (170 shunt) at 22 m/s^2 — 2.2g of tyre
 *  grip that does not exist, so it stopped in 3.8m/19m instead of
 *  sliding, and the player coupled into its side dead-stopped
 *  against that phantom grip. Drive16 capped the FORWARD parked
 *  decel at 4.6 for the same reason; lateral was left. Now capped
 *  at kinetic-mu*g class: 7.2 m/s^2 (~0.73g locked sideways slide)
 *  on tarmac, graded by surface grip^1.3 (the sim's effective-mu
 *  scaling: dirt 5.6, grass 4.7, field 3.7), so a side shunt
 *  slides the parked gaadi metres instead of it acting as a wall.
 *  The 7+.6|lat| rise is kept under the cap, so parking taps and
 *  creep side-pushes (lat <~0.3 m/s on tarmac) are unchanged. */
export function parkedLateralDecel(latSpeed: number, grip = 1): number {
  const g = Math.max(.15, Math.min(1.15, isFinite(grip) ? grip : 1));
  return Math.min(7 + Math.abs(latSpeed) * .6, 7.2 * Math.pow(g, 1.3));
}

/** Drive15 wall heading deflection rate (rad/s toward wall-parallel
 *  while in contact, closing). The missing scrape piece: velocity
 *  response preserved speed but heading stayed pointed into the
 *  house, so contact persisted 159/180 substeps and sustained
 *  friction ground 60->33kmh in 3s at 16deg coast. Killing the
 *  normal velocity instead was worse (tyre bite re-aims velocity
 *  into the wall, heading worsened 16->22deg in sim). A nose/tail
 *  panel contact yaws the gaadi parallel: rate grows with
 *  into-ness, scaled in by speed. Sim (real Vehicle, plane wall):
 *  16deg@60 coast keep 55%->83%, contact 159->27 substeps, heading
 *  16->-1deg; 30deg keep 33%->69%; 45deg@40 keep 8%->27% (heavy,
 *  correct); square-on unchanged (deflect cannot save a head-on).
 *  Caller rotates heading toward the nearer wall tangent by
 *  rate*dt, only while closing>.3 and |speed|>.5. */
export function wallDeflectRate(into: number, spd: number): number {
  const i = Math.max(0, Math.min(1, into));
  // Drive16 square-on fade: rate peaked AT into=1, so a head-on
  // hit kept rotating toward wall-parallel long after the crumple
  // (probe 2026-12-20, real Vehicle + resolveWorld replica: 170
  // head-on heading -39deg in 3s, 40km/h throttle-square -54deg
  // and driving off along the wall, 5km/h creep-square -23deg —
  // nose pinned, no steer, gaadi slowly turns itself). Deflection
  // is a glancing-panel effect: full rate to into=.65 (40deg),
  // smooth fade to 0 at .95 (72deg+ stays square, reverse out).
  const t = Math.max(0, Math.min(1, (i - .65) / .3));
  const fade = 1 - t * t * (3 - 2 * t);
  return (.35 + 1.3 * i) * fade * Math.min(1, Math.abs(spd) / 6);
}

/** Drive87 lane COLLISION: restitution of a gaadi body vs a hard
 *  wall (parked/traffic resolveBodyWorld callers). Was parked
 *  `v -= into*n*1.08` — a flat 8% bounce at ANY closing speed, so
 *  a truck launched at a house at 10 m/s rebounded .8 m/s like a
 *  ball, and only the LAST hit normal was answered (corner hit:
 *  velocity into the second wall survived, grinding). Cars
 *  crumple: slight spring at parking taps, dead at speed (same
 *  shape as vehicleImpact restitution). closing<=0 / non-finite
 *  = 0. Callers apply per distinct hit normal. */
export function wallRestitution(closing: number): number {
  if (!isFinite(closing) || closing <= 0) return 0;
  return closing < 1.5 ? .18 : Math.max(0, .18 - (closing - 1.5) * .03);
}

/** Footprint circle offsets along heading, spaced <=.75r so the
 *  scallop between circles is shallow. Old fixed [-half,0,+half]
 *  left pickup side half-width .64m at longitudinal .7 vs .95 at
 *  the circles — 0.31m of visual side overlap with NO contact
 *  (sideswipe ghosting at the scallop). Pickup now 5 circles
 *  step .7 (scallop .07m), truck 7. At 60Hz the largest closing
 *  step is ~1.1m (pickup 175 + truck 62 head-on) vs contact
 *  windows >=2.4m, so centre tunnelling cannot occur; only
 *  <=.13m edge clips could slip a substep, which the denser
 *  footprint + scrape cam-apart now catch on the next. */
export function footprintOffsets(half: number, r: number): number[] {
  const n = Math.max(2, Math.ceil(2 * half / (.75 * r)));
  const out: number[] = [];
  for (let i = 0; i <= n; i++) out.push(half - 2 * half * i / n);
  return out;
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
  const d2 = ddx * ddx + ddz * ddz;
  if (d2 >= r * r && (lx !== qx || lz !== qz)) return null; // early-out, no sqrt
  const d = Math.sqrt(d2);
  if (d >= r && d > .001) return null;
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
  const min = c.r + r, d2 = dx * dx + dz * dz;
  if (d2 >= min * min) return null; // early-out, no sqrt (denser footprint calls this more)
  const d = Math.sqrt(d2);
  if (d < .01) return { nx: 1, nz: 0, pen: min };
  return { nx: dx / d, nz: dz / d, pen: min - d };
}

/** NORMAL-component speed retained after a building contact (caller
 *  decomposes velocity; tangential uses wallTangentialKeep). `into`
 *  = head-on-ness 0..1 (sin of angle to the wall), `fresh` = first
 *  contact this impact (crumple), otherwise sustained scrape.
 *
 *  Drive12 proportional response (audit 2026-12-20 item 8: wall
 *  scrape cliff 16deg->25.0 vs 20deg->4.6km/h, Ratin: "collision
 *  directly stops car"). Fresh keep is a smooth power of `into` —
 *  no threshold anywhere: sin5/10/16/20/30deg -> .96/.90/.79/.71/.49
 *  of the (already small) normal component, tangential mostly
 *  survives, so a glancing hit retains ~95%+ of total speed and
 *  deflects along the wall. Sustained rates are ~3x gentler than
 *  Drive8/9 (.25+1.6into^2)/s, which — applied by resolveWorld 3x
 *  per substep — ground even a 5deg coast scrape to ~0 in 3s. These
 *  rates assume ONE response per substep (see ContactGate); calling
 *  3x/substep triples them and re-creates the direct stop. */
export function buildingSpeedKeep(into: number, fresh: boolean, dt: number): number {
  const i = Math.max(0, Math.min(1, into));
  if (fresh) return Math.max(.05, 1 - 1.45 * Math.pow(i, 1.5));
  return Math.exp(-(.08 + .7 * i * i) * dt);
}

/** TANGENTIAL-component keep for a building contact, companion to
 *  buildingSpeedKeep (was inline in main.ts resolveWorld:
 *  fresh 1-.25into^2, sustained exp(-(.45+1.2into^2)dt) — the .45/s
 *  base, tripled by 3 resolveWorld calls/substep, was the main
 *  scrape-to-a-dead-stop term). Fresh: panels kiss, forward speed
 *  essentially survives a glancing hit. Sustained: panel friction
 *  proportional to how hard you are pressed in (into^2), small base
 *  so a parallel rub still costs a little. One response/substep. */
export function wallTangentialKeep(into: number, fresh: boolean, dt: number): number {
  const i = Math.max(0, Math.min(1, into));
  if (fresh) return 1 - .18 * i * i;
  // Drive15: .12+.9i^2 -> .05+.6i^2. With heading deflection the
  // contact now ends in ~0.5s; while it lasts (steering held into
  // the wall) panel rub should bleed, not grind to a stop.
  return Math.exp(-(.05 + .6 * i * i) * dt);
}

/** Grind-pin keep for the forward-speed readout while driving INTO a
 *  wall/vehicle (was inline in main.ts, twice: resolveWorld rate 7,
 *  sustainedVehicleContact rate 6, both gated driveInto>.25 — a cliff
 *  at 14.5deg — and resolveWorld used sign(throttle||speed), so it
 *  pinned COASTING scrapes too). Drive12: THROTTLE-ONLY (coasting
 *  into a scrape is friction's job, above; no throttle = no pin),
 *  no threshold, rate proportional to driveInto^2: sin5/16/20/30/90
 *  deg -> 0.02/0.23/0.35/0.75/3.0 per second. Square-on throttling
 *  still pins the readout to a few km/h against engine accel;
 *  16 vs 20deg now differ by ~12% rate, not by a cliff. Returns 1
 *  (no-op) unless throttle and speed agree in sign (throttling out
 *  of the wall / braking must never pin). `driveInto` = -(forward ·
 *  contactNormal) * sign(throttle), 0..1. One response/substep. */
export function grindPinKeep(driveInto: number, throttle: number,
                             speed: number, dt: number): number {
  if (throttle === 0 || Math.sign(speed) !== Math.sign(throttle)) return 1;
  const i = Math.max(0, Math.min(1, driveInto));
  return Math.exp(-3 * i * i * dt);
}

/** One velocity response per substep, per distinct contact direction.
 *  resolveWorld is called 3x per 60Hz substep in main.ts (after the
 *  vehicle step, after traffic, final) so position push-out always
 *  has the last word — but velocity response (crumple/scrape/grind/
 *  audio) must fire once, or every dt-scaled rate above is tripled.
 *  Integrator: keep one module-level gate + substep counter; bump the
 *  counter once per fixed substep; in resolveWorld, position push
 *  stays unconditional per circle/call, and the velocity-response
 *  block (incl. grindPinKeep + scrape audio) runs only when
 *  tryRespond(nx,nz,substep) returns true. A second, genuinely
 *  different wall (normal dot <=.85, e.g. a corner) in the same
 *  substep still responds; the same wall via nose+centre+tail
 *  circles or via the 2nd/3rd resolveWorld call does not. Contact
 *  first appearing in a later call of the substep (traffic shove)
 *  still responds that substep, since no normal is recorded yet. */
export class ContactGate {
  private substep = -1;
  private normals: { nx: number; nz: number }[] = [];
  tryRespond(nx: number, nz: number, substep: number): boolean {
    if (substep !== this.substep) { this.substep = substep; this.normals = []; }
    if (this.normals.some(r => r.nx * nx + r.nz * nz > .85)) return false;
    this.normals.push({ nx, nz });
    return true;
  }
}

// ---- Drive13 traffic / people helpers ----
// Drive12 audit worst#4. The geometry lived inline in main.ts with
// three distinct bugs; the pure math lives here so it is probe-able,
// main.ts only wires poses/state in (see integrator notes in report).
export interface Footprint { half: number; r: number } // main.ts FOOTPRINT shape

/** Centre-to-centre stopping gap for traffic braking behind a parked
 *  gaadi. Old inline gap was halfA+halfB+1.6 — it forgot both footprint
 *  radii, so the zero-speed point sat INSIDE the contact distance
 *  whenever rA+rB>1.6: pickup->pickup stopped at 4.40m centre distance
 *  vs 4.70m contact (-0.30m surface gap = parked kiss / slow grind),
 *  pickup->truck -0.45m. New gap = full footprint extents + clearance,
 *  so the surface gap at standstill is exactly `clearance` (0.9m). */
export function footprintFollowGap(a: Footprint, b: Footprint, clearance = .9): number {
  return a.half + a.r + b.half + b.r + clearance;
}
/** Centre-to-person stopping gap (traffic braking for hero/NPC in lane).
 *  Old hero gap half+1.4 left only 0.10m surface gap for pickup/tractor
 *  (r=.95) — a bumper kiss. New: nose extent + person radius + clearance. */
export function personFollowGap(fp: Footprint, clearance = .9, personR = .35): number {
  return fp.half + fp.r + personR + clearance;
}
/** Approach speed profile shared by parked/hero/NPC braking: full cruise
 *  at gap+horizon, linear to followSpeed at gap, never below followSpeed
 *  (a rolling parked gaadi is followed, not rammed to a stop). With the
 *  gaps above the zero point is clear of the footprint, so the profile
 *  settles without contact; decel demand cruise/horizon*speed stays
 *  under traffic's 6.5 m/s^2 brake cap for cruise<=10, horizon>=18. */
export function approachTargetSpeed(cruise: number, ahead: number, gap: number,
                                    horizon: number, followSpeed = 0): number {
  const k = Math.max(0, Math.min(1, (ahead - gap) / Math.max(1, horizon)));
  return followSpeed + cruise * k;
}

// ---- Drive17 traffic braking anticipation ----
// Before: fixed 18-20m horizons and a linear target scaled by CRUISE,
// so a launched gaadi (drive16 overspeed to 42 m/s) saw a parked fleet
// only inside a horizon far shorter than its stopping distance
// (36 m/s needs ~100m at the 6.5 m/s^2 cap), and on the ellipse bends
// the straight-ahead lateral gate hid an in-lane parked gaadi until
// 17-26m of arc. Overspeed bleed-to-cruise already brakes at the cap
// in a straight line, so the chain impacts were the ones inside
// service stopping distance (close launch, obstacle entering the
// path, bend-hidden fleet) with no emergency tier, plus follow
// targets that could exceed cruise behind a fast leader. Now:
// lookahead scales with stopping distance, the approach profile is
// the constant-decel sqrt curve, and the decel cap grades up to an
// emergency tier only when the required decel demands it.
export const TRAFFIC_BRAKE_SERVICE = 6.5;   // m/s^2, normal cap (unchanged)
export const TRAFFIC_BRAKE_EMERGENCY = 8.5; // m/s^2, ~0.87g dry-tarmac panic tier
const TRAFFIC_BRAKE_COMFORT = 2.8;          // m/s^2, graded approach profile

/** Braking horizon beyond the stopping gap: at least minHorizon, and
 *  at least the stopping distance at current speed under the service
 *  cap plus an 8m margin (capped at 160m, under half the loop, so a
 *  gaadi parked on the far side never counts as ahead). */
export function trafficLookahead(speed: number, minHorizon: number): number {
  const v = Math.max(0, speed);
  return Math.min(160, Math.max(minHorizon,
    v * v / (2 * TRAFFIC_BRAKE_SERVICE) + 8));
}
/** Target speed approaching an obstacle `ahead` m away (centre to
 *  centre) that must be matched at followSpeed by `gap` m: the sqrt
 *  profile follow + sqrt(2*a*d) holds decel demand at the comfort
 *  rate all the way in (graded, no late panic), and the target never
 *  exceeds cruise — following a launched leader or rolling parked
 *  gaadi no longer accelerates traffic past its own cruise. */
export function trafficBrakeTarget(cruise: number, ahead: number, gap: number,
                                   followSpeed = 0): number {
  const follow = Math.max(0, followSpeed), d = ahead - gap;
  if (d <= 0) return Math.min(cruise, follow);
  return Math.min(cruise, follow + Math.sqrt(2 * TRAFFIC_BRAKE_COMFORT * d));
}
/** Decel cap for this obstacle: service cap normally, grading up to
 *  the emergency tier as the decel required to match followSpeed by
 *  the gap exceeds it (continuous in required decel, so braking
 *  firms up progressively instead of a panic-stop step). */
export function trafficBrakeDecel(speed: number, ahead: number, gap: number,
                                  followSpeed = 0): number {
  const rel = speed - Math.max(0, followSpeed);
  if (rel <= 0) return TRAFFIC_BRAKE_SERVICE;
  // 0.9 factor: braking at exactly the required decel eases off as
  // the discrete req recomputes and overshoots the gap by ~0.2m.
  const req = rel * rel / (2 * Math.max(1, (ahead - gap) * .9));
  return Math.max(TRAFFIC_BRAKE_SERVICE,
    Math.min(TRAFFIC_BRAKE_EMERGENCY, req));
}
/** Arc length along the traffic ellipse from angle aFrom forward to
 *  aTo (Simpson integral of the arc radius; aTo behind gives ~the
 *  full lap, which the lookahead cap then rejects). Lets braking see
 *  an in-lane parked gaadi around a bend at true path distance
 *  instead of only when the straight-ahead projection lines up. */
export function ellipseArcAhead(aFrom: number, aTo: number,
                                A: number, B: number): number {
  let delta = (aTo - aFrom) % (2 * Math.PI);
  if (delta < 0) delta += 2 * Math.PI;
  const f = (a: number) => Math.hypot(A * Math.cos(a), B * Math.sin(a));
  return delta / 6 * (f(aFrom) + 4 * f(aFrom + delta / 2) + f(aFrom + delta));
}

/** Deepest push of a person circle out of a vehicle footprint
 *  (DRIVE16: dense footprintOffsets, same as contact/spawn — the
 *  old 3 circles let a person stand in the side scallop, .31m
 *  inside a pickup / .72m inside a truck, with no push),
 *  normal pointing vehicle->person, or null when
 *  clear. Drive12: NPCs resolved only vs world colliders — villagers
 *  strolled/fled/staggered straight through parked and traffic gaadis
 *  (ghosting), and traffic braked for the hero but never for an NPC.
 *  Caller applies x+=nx*pen etc. every substep (positional, idempotent),
 *  then world-resolves so a push never embeds the NPC in a house. */
export function circleFootprintPush(px: number, pz: number, pr: number,
    qx: number, qz: number, qh: number, fp: Footprint): Push | null {
  const fx = Math.sin(qh), fz = Math.cos(qh);
  let best: Push | null = null;
  for (const off of footprintOffsets(fp.half, fp.r)) {
    const cx = qx + fx * off, cz = qz + fz * off;
    const dx = px - cx, dz = pz - cz, d = Math.hypot(dx, dz), min = fp.r + pr;
    if (d >= min) continue;
    let nx: number, nz: number;
    if (d > .01) { nx = dx / d; nz = dz / d; }
    else { // dead centre of a footprint circle: exit toward nearest side
      const ex = px - qx, ez = pz - qz, ed = Math.hypot(ex, ez);
      if (ed > .01) { nx = ex / ed; nz = ez / ed; }
      else { nx = -Math.cos(qh); nz = Math.sin(qh); } // driver side
    }
    const pen = min - d;
    if (!best || pen > best.pen) best = { nx, nz, pen };
  }
  return best;
}
/** Knock velocity for a person hit by a moving vehicle, or null for a
 *  slow bumper (closing <=1.2 m/s: positional push + carry only, no
 *  stagger/shor spam from a parked gaadi being walked into). Same
 *  numbers as stepPeople's player-vehicle knock (0.55*v + 1.6 along
 *  normal, capped 8 m/s) so traffic/parked hits feel like player hits. */
export function personVehicleKnock(push: Push, vx: number, vz: number):
    { kx: number; kz: number; closing: number } | null {
  const closing = -(vx * push.nx + vz * push.nz); // vehicle closing on person
  if (closing <= 1.2) return null;
  let kx = vx * .55 + push.nx * 1.6, kz = vz * .55 + push.nz * 1.6;
  const ksp = Math.hypot(kx, kz);
  if (ksp > 8) { kx *= 8 / ksp; kz *= 8 / ksp; }
  return { kx, kz, closing };
}

export interface ExitCandidate {
  x: number; z: number; vx: number; vz: number;
  homeX: number; homeZ: number; yaw: number; side: 'driver' | 'passenger' | 'rear';
}
/** Where a hijacked driver actually gets out. Old spawn was a fixed
 *  world offset (p.x+1.2, p.z) with fixed velocity (3.2,1.5), whatever
 *  the heading: for a pickup heading east/west the driver materialised
 *  0.75m INSIDE the footprint (surface dist -0.75), heading north/south
 *  overlapping it (0.25 < person r .35), then fled possibly through the
 *  gaadi. Candidates are heading-relative, driver side first (India
 *  RHD: local -X maps to world (-cos h, sin h)), each clear of the
 *  footprint by construction (surface dist .55 lateral / .55 rear,
 *  person r .35). Caller picks the first candidate that is world-clear
 *  (heroPenalty/footprint checks) so he never exits into a wall or a
 *  parked gaadi; flee velocity/home point away from the vehicle. */
export function driverExitCandidates(qx: number, qz: number, qh: number,
                                     fp: Footprint): ExitCandidate[] {
  const fx = Math.sin(qh), fz = Math.cos(qh);
  const dx = -Math.cos(qh), dz = Math.sin(qh); // driver-side direction
  const lat = fp.r + .55, fwd = Math.min(.6, fp.half * .35);
  const mk = (side: ExitCandidate['side'], ox: number, oz: number,
              vx: number, vz: number, hx: number, hz: number): ExitCandidate =>
    ({ x: qx + ox, z: qz + oz, vx, vz, homeX: qx + hx, homeZ: qz + hz,
       yaw: Math.atan2(vx, vz), side });
  return [
    mk('driver',    dx * lat + fx * fwd, dz * lat + fz * fwd,
       dx * 3.4 + fx * .6, dz * 3.4 + fz * .6, dx * 16 + fx * 4, dz * 16 + fz * 4),
    mk('passenger', -dx * lat + fx * fwd, -dz * lat + fz * fwd,
       -dx * 3.4 + fx * .6, -dz * 3.4 + fz * .6, -dx * 16 + fx * 4, -dz * 16 + fz * 4),
    mk('rear', -fx * (fp.half + fp.r + .55), -fz * (fp.half + fp.r + .55),
       -fx * 3.4 + dx * .8, -fz * 3.4 + dz * .8, -fx * 16 + dx * 4, -fz * 16 + dz * 4),
  ];
}

/** Cap on transient (hijack-fleeing) NPCs. Drive12: every hijack pushed
 *  a new driver into npcs[] and nothing ever removed one — 20 hijacks
 *  = 25 NPCs, 300 separation pairs (cast alone: 10), 20 extra animated
 *  GLB mixers updated per frame, forever. Returns indices of the OLDEST
 *  unprotected transient NPCs to remove so at most `maxTransient`
 *  remain; cast members (transient=false) and protected entries (e.g.
 *  the dialogue partner) are never returned. Caller removes scene
 *  groups and splices in descending index order. */
export const MAX_TRANSIENT_NPCS = 3;
export function npcCullIndices(
    entries: { transient: boolean; protected?: boolean }[],
    maxTransient = MAX_TRANSIENT_NPCS): number[] {
  const transientIdx = entries.map((e, i) => e.transient ? i : -1).filter(i => i >= 0);
  let excess = transientIdx.length - Math.max(0, maxTransient);
  const out: number[] = [];
  for (const i of transientIdx) {
    if (excess <= 0) break;
    if (entries[i].protected) continue; // stays; cap may be exceeded by protected only
    out.push(i); excess--;
  }
  return out;
}

// ---- Drive25 W10-A: impact feedback helpers (pure, trace-testable) ----
// Drive93 lane-sound: the crash half of that wiring finally
// landed as crashStrength() below (mass-aware); onImpact trauma
// sites still use min(1, vn/9) — feel, not sound, left alone.

/** Impact strength 0..1 from normal closing speed vn (m/s). Was
 *  min(1, vn/9): saturated at 32 km/h and a 2 km/h parking tap
 *  already read .06+floor trauma. Exponential: vn .54/2/4/9/20/47
 *  -> .074/.249/.435/.724/.943/.999. Non-finite/negative -> 0. */
export function impactStrength(vn: number): number {
  if (!isFinite(vn) || vn <= 0) return 0;
  return 1 - Math.exp(-vn / 7);
}
/** Drive93 lane-sound crash loudness by impulse/energy, wired in
 * main at every vehicle-pair + wall crash site. The old
 * min(1, vn/9) saturated at 9 m/s (32 km/h closing): a 32 and a
 * 90 km/h hit were the identical full-strength crash, and mass
 * never entered — cycle-cycle (reduced mass 48 kg) sounded like
 * bus-bus (5500 kg) at the same closing speed, ~115x the
 * dissipated energy. Strength now rides the Drive25 exponential
 * (pickup-pickup reduced mass 1050 kg = reference, bit-identical
 * to impactStrength there) scaled by (mu/1050)^1/4: energy
 * amplitude ~sqrt(mu) with perceptual compression. massB omitted
 * = immovable (wall), mu = massA. vn 9: cycle-cycle .45,
 * auto-auto .62, pickup-pickup .72, bus-bus .86, bus-wall .91;
 * vn 25 pickup .97 (headroom past 32 km/h restored). Plan math
 * only — timbre UNHEARD headless. NaN-safe. */
export function crashStrength(vn: number, massA: number,
    massB?: number): number {
  if (!isFinite(vn) || vn <= 0 || !isFinite(massA) || massA <= 0)
    return 0;
  const mu = massB !== undefined && isFinite(massB) && massB > 0
    ? massA * massB / (massA + massB) : massA;
  const f = Math.max(.35, Math.min(1.9, Math.pow(mu / 1050, .25)));
  return 1 - Math.exp(-vn / 7 * f);
}
/** Crash/scrape distance gain: 0/18/60/150 m -> 1/.5/.083/.014.
 *  Inverse-square-ish with an 18 m knee so village-scale hits stay
 *  present and cross-map NPC crashes stop sounding like the
 *  player's own. Non-finite distance -> 0 (silence, never NaN gain). */
export function audioDistGain(dist: number): number {
  if (!isFinite(dist)) return 0;
  const d = Math.max(0, dist);
  return 1 / (1 + (d / 18) * (d / 18));
}
/** Rider vehicles throw the hero off above a real hit: cycle/scooter
 *  only, normal closing > 2.2 m/s or total dv > 3 m/s. A vn 1.5 tap
 *  stays seated; pickup/truck never auto-bail. */
export function riderShouldFall(id: string, vn: number, dv: number): boolean {
  return (id === 'cycle' || id === 'scooter') && (vn > 2.2 || dv > 3);
}
