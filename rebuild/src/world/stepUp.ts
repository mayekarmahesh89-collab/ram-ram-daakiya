// stepUp.ts — Drive30 w05: hero step-up climbing (footY progression).
//
// Drive29 w06 registered every low solid with cls/stepUp/y0/y1 and
// registryContacts() learned height gating, but main.ts never passed
// footY: a 0.32m chabutra, 0.34m plinth, Dakghar apron/steps and the
// 0.14m interior floor all blocked (or sank) the hero exactly like a
// house wall. This module is the hero controller half of that
// contract (colliders.ts: "step-up climbing is the hero controller's
// job"): pure, three-free, DOM-free, unit-tested in stepUp.test.ts.
//
// Model: footY = terrainY + offset. Terrain (heightAt: bund crest,
// breaker hump, canal bank, furrows) is followed instantly via
// terrainY, so slopes never hover/lag; only the *step offset* above
// terrain eases, at a stride rate scaled by ground speed. Support is
// the highest steppable/climbable top (obb/circle furniture, steps,
// plinths, decks) under the hero centre or toe (centre + heading *
// TOE) whose rise from current footY fits its registered stepUp.
// The toe is sampled along facing AND along movement (backpedal /
// knock slide climb steps the hero is not facing, Drive56 w10)
// (Gate0: 0.35m steps yes, 0.45m wall no; climbable charpai/crate
// carry their own larger stepUp). Capsule steppables are terrain
// surfaces (bund/track/breaker): their height already lives in
// heightAt, so they never add support (that would double the crest
// and hover at the feathered edge) — but their contacts are still
// climb-suppressed so they never push the hero either.
import { signedDist2D, type Collider, type Contact } from './colliders.ts';

export const STEP_EPS = 1e-4;
/** Toe sample ahead of centre: the rise starts one short stride
 *  before the centre crosses the riser, so feet plant on the step
 *  instead of clipping through it while the offset catches up. */
export const TOE = 0.22;
/** Centre/toe may sit this far outside the footprint lip and still
 *  count as supported (edge stance, not hovering beside the step). */
export const LIP = 0.02;

export interface FootState {
  /** Eased height above terrainY (0 = standing on terrain). */
  offset: number;
  /** Drive91: offset velocity (m/s). The linear clamp stepped
   *  body Y velocity 0 -> 1.78 m/s (walk climb) / 2.6 (sprint)
   *  in one substep when the toe crossed a riser/deck edge, and
   *  back to 0 at arrival — the bridge/step lurch. Velocity is
   *  state now (accel-limited trapezoid, stepFootState). */
  vel: number;
  /** Support top the offset is easing toward (absolute Y). */
  supportY: number;
  supportId: string | null;
}

export const createFootState = (): FootState =>
  ({ offset: 0, vel: 0, supportY: 0, supportId: null });

/** Absolute feet height for height-gated contact queries. */
export const footYOf = (s: FootState, terrainY: number): number =>
  terrainY + s.offset;

/** A contact the hero climbs instead of being pushed by: registered
 *  steppable/climbable whose top is above the feet but within its
 *  stepUp. Everything else (hard, too-tall step, pushable) pushes. */
export function isClimbContact(c: Contact, footY: number): boolean {
  // Top at (within eps of) the feet counts as stood-on, not a wall:
  // footY = terrain + eased offset lands at y1 - 5e-17 in float, and
  // height gating (y >= y1) misses by that hair — without this the
  // chabutra centre shallowest-exit push teleports the hero 1.9m
  // (found in shipped-registry walk, Drive30 w05 verify-stepup).
  // Drive61 wF: stood-on top of ANY class (mantled sacks/hauz are
  // 'hard') is not a wall — same float-eps trap as above.
  if (Math.abs(c.y1 - footY) <= 0.02) return true;
  if (c.cls !== 'steppable' && c.cls !== 'climbable') return false;
  // Drive74 centre-inside slab: pen = heroR (.35) - signedDist, so
  // pen > .45 means the hero centre is >.10m INSIDE the footprint.
  // That is stood-in ground, not a riser (a riser contact keeps the
  // centre outside, pen <= .35): pushing by shallowest exit ejects
  // the hero through the nearest wall. Haveli floor top .40 vs
  // ground footY ~0: rise .40 > stepUp .35, so a hero placed/
  // knocked/teleported into the hall centre (-2,37) was pushed
  // north through the back wall to z34.1 (Drive73/74 tester frame
  // 01, exact both runs; walking in via door step .17 -> plinth
  // .34 -> floor .40 never triggered it). Suppress the push;
  // supportAt's matching exemption raises the feet onto the slab.
  if (c.pen > 0.45) return true;
  return c.y1 > footY - STEP_EPS
    && c.y1 - footY <= c.stepUp + STEP_EPS;
}

export interface Support { y: number; id: string | null }

/** Highest qualifying support top at (x,z) facing `heading`, or
 *  terrain itself. A top qualifies when centre or toe is over its
 *  footprint (within LIP) and it is reachable: rise from footY fits
 *  stepUp, or the feet are already at/above it (stepping down onto
 *  a lower step, standing on it). Tops at/below terrain never win —
 *  heightAt already accounts for that ground. */
export function supportAt(
  cands: readonly Collider[], x: number, z: number, heading: number,
  terrainY: number, footY: number, moveHeading?: number,
): Support {
  const tx = x + Math.sin(heading) * TOE, tz = z + Math.cos(heading) * TOE;
  // Drive56 w10: also sample a toe along the actual movement
  // direction. Backpedalling (S key, heading unchanged) and knock
  // slides carry the hero onto steps facing/sideways away from
  // them; facing-only sampling kept support at terrain until the
  // centre crossed the riser (footY .05 at a .32 top = 27cm of
  // feet sunk through the step). Omit moveHeading when standing.
  const mx = moveHeading === undefined ? tx
    : x + Math.sin(moveHeading) * TOE;
  const mz = moveHeading === undefined ? tz
    : z + Math.cos(moveHeading) * TOE;
  let best: Support = { y: terrainY, id: null };
  for (const c of cands) {
    // Drive61 wF: hard/pushable tops (sacks .85, hauz .82, dung
    // stack 1.20) support the hero only once his feet are already
    // at/above the top — mantled onto, dropped onto, or falling
    // past the lip. From below they stay walls (rise rule below
    // would also reject them: stepUp 0); this clause is what lets
    // him STAND and walk on a mantled ledge instead of sinking
    // through it and being pushed out sideways.
    const hardTop = c.cls === 'hard' || c.cls === 'pushable';
    if (c.cls !== 'steppable' && c.cls !== 'climbable' && !hardTop) continue;
    if (hardTop && footY < c.y1 - 0.03) continue;
    if (c.shape.kind === 'capsule2d' || c.shape.kind === 'heightfield') continue;
    if (c.y1 <= best.y + STEP_EPS) continue;
    // Drive74: centre deep inside the footprint (signedDist < -.10)
    // is stood-in ground — accept the top regardless of rise, or
    // the feet stay sunk under the slab isClimbContact now refuses
    // to push out of (haveli floor .40 from ground footY, above).
    // Drive126 cap: exemption only for low slabs (rise <= .45).
    // Without the cap a ground hero under the haveli gallery slab
    // (top 3.51, centre deep inside its footprint) was lifted
    // through the gallery; stair treads overhead likewise.
    // Riser approaches (centre outside) keep the stepUp gate.
    if (c.y1 > footY + STEP_EPS && c.y1 - footY > c.stepUp + STEP_EPS
      && (signedDist2D(c, x, z) >= -0.10
        || c.y1 - footY > .45)) continue;
    if (signedDist2D(c, x, z) > LIP && signedDist2D(c, tx, tz) > LIP
      && signedDist2D(c, mx, mz) > LIP) continue;
    best = { y: c.y1, id: c.id };
  }
  return best;
}

/** Advance the offset toward support. Rise is one stride (~0.18s for
 *  a 0.32m chabutra at walk, faster at sprint so the feet keep up
 *  with the body); stepping down is a touch quicker than up but
 *  never a teleport (no hover, no snap through the riser). Returns
 *  the new absolute footY. */
export function stepFootState(
  s: FootState, support: Support, terrainY: number,
  dt: number, groundSpeed: number,
): number {
  s.supportY = support.y;
  s.supportId = support.id;
  const want = Math.max(0, support.y - terrainY);
  const spd = Math.min(4.6, Math.abs(groundSpeed));
  const rate = want > s.offset
    ? Math.min(2.75, 0.9 + spd * 0.55)  // climb (Drive91 sprint cap 2.6->2.75: trapezoid ramp/brake time repaid at sprint only, walk rate unchanged)
    : Math.min(3.2, 1.6 + spd * 0.35);  // step down
  // Drive91 trapezoid: peak 1.25x the old linear rate, accel
  // sized so ramp+brake each take ~1/4 of the climb (A =
  // 4.69*rate^2/|d|, capped 25..80): same ~duration and
  // toe-anticipation clearance as linear (backpedal/sprint
  // pins hold), but offset velocity is continuous at riser
  // entry, arrival and direction reversal instead of
  // stepping 0 -> rate -> 0. Braking curve sqrt(2A|d|) lands
  // vel -> 0 on the support; overshoot clamps exact.
  // 4 internal substeps: at 60Hz semi-implicit Euler applied
  // the end-of-frame velocity to the whole frame (frame-avg
  // velocity still stepped at entry/arrival); substepping
  // makes the rendered increment the true trapezoid integral.
  const h = Math.max(0, dt) / 4;
  for (let i = 0; i < 4 && h > 0; i++) {
    const d = want - s.offset, ad = Math.abs(d);
    if (ad < 1e-4) { s.offset = want; s.vel = 0; break; }
    const cap = rate * 1.25;
    // Accel also capped at 28x rate: a .105m deck edge braked
    // at the flat 80 cap (body Y decel 80 m/s2 for ~20ms);
    // sprint climb keeps ~77 so completion distance holds.
    const acc = Math.min(80, 28 * rate, Math.max(25,
      4.69 * rate * rate / Math.max(ad, .05)));
    const vWant = Math.sign(d)
      * Math.min(cap, Math.sqrt(2 * acc * ad));
    s.vel += Math.max(-acc * h, Math.min(acc * h, vWant - s.vel));
    const step = s.vel * h;
    if (Math.abs(step) >= ad && Math.sign(step) === Math.sign(d)) {
      s.offset = want; s.vel = 0; break;
    } else s.offset += step;
  }
  if (Math.abs(s.offset) < 1e-4) s.offset = 0;
  return footYOf(s, terrainY);
}

/** Teleport/exit/spawn: land exactly on the support, no ease-in from
 *  wherever the feet were before (vehicle seat, save restore). */
export function snapFootState(
  s: FootState, support: Support, terrainY: number,
): number {
  s.supportY = support.y;
  s.supportId = support.id;
  s.offset = Math.max(0, support.y - terrainY);
  s.vel = 0; // Drive91: snap carries no climb velocity
  return footYOf(s, terrainY);
}
