// heroFootplant.ts — Drive37 W01 hero walk gait/footplant (pure).
//
// WP0 FK probe of shipped hero.glb (sha e08184e4, probe_clips.py in
// drive37/W01-walk): clips are in-place, loop seam 0mm.
//   Idle 4.00s near-static, hips sway 8mm, hands drift ~4cm.
//   Walk 1.30s (92spm), hips bob 40mm, sway 54mm, ankle Z excursion
//     .77m, flat-foot (toeY<.04) ankle back-speed mean 1.76 m/s vs
//     authored 1.46: stance sweep is sinusoidal (0 -> 1.9 -> 0), so
//     even a perfect average rate match surges/skates through stance.
//   Run 0.70s (171spm) is a REAL distinct sprint clip: bob 89mm,
//     contact ~12% of cycle per foot (flight ~76%), contact ankle
//     back-speed ~5.5 m/s (RUN_AUTHORED 5.55 confirmed), sole proxy
//     min +15mm (forefoot strike, never flat), arm swing baked and
//     asymmetric (hand Z range L .35 / R .51 run, L .30 / R .44 walk).
// No walk->run blend: cycle frequencies at stride-match differ ~2x
// (walk 1.47Hz vs run .72Hz at 2.8 m/s), a phase-locked blend would
// skate both feet; the .15s phase-synced crossfade + plant lock below
// is the honest fix until a ~2.8 m/s jog clip exists.
//
// Two laws, both driven by ACTUAL displacement (T1-hero-walk WP1/WP2):
//  1. Gait speed = frame displacement / sim time (collider push-out,
//     wall stop, knock and staging all count), not commanded v.speed.
//     Walking into a house previously marched at full cadence in place.
//  2. Stance foot plant lock: latch the ankle XZ at contact, IK the
//     leg to that world point for the whole stance, release on lift.
//     Cancels the sinusoidal stance surge the clip cannot fix by rate.
// Pure, three-free, DOM-free; unit-tested in heroFootplant.test.ts.

export interface PlantState {
  planted: boolean;
  x: number; z: number;   // latched plant point (world XZ)
  w: number;              // IK blend weight 0..1 (ramped, no pop)
  wp: number;             // Drive90 weight phase (w=smootherstep(wp))
  age: number;            // seconds since latch
  // Drive70 lane01: residual correction offset. A re-latch (age-out
  // after stopping, hip-reach release mid-stance, fresh latch with
  // residual weight) moved the plant point to the clip ankle while
  // the applied correction sat at the .22m cap, so the IK target —
  // and the foot — teleported up to 228mm in one frame (FK probe,
  // walk->stop and walk-start). The pre-latch correction is kept
  // here and decayed at PLANT_OFFSET_SPEED, so the foot glides the
  // same distance over ~150ms instead of snapping in 1 frame.
  ox: number; oz: number;
  // Drive71 lane02: lifted adjustment step. Drive70's gather was a
  // ground slide at .45 m/s, and its 40mm start threshold left a
  // <=40mm frozen offset for up to PLANT_MAX_AGE after a stop,
  // then a 1.4 m/s ground glide at age-out (FK probe, walk-stop:
  // feet frozen L -.040 / R -.071 rel origin 3.2-4.5s, then L
  // glided 32mm on the ground; settle 1.7-2.1s across phases).
  // Gather now lifts the foot on a sin arc (peak scaled by step
  // length), starts immediately past 40mm or after .30s stopped
  // past 15mm (idle ankle wander is <=9mm pp, so 15mm cannot
  // chase sway), and runs to an 8mm end deadband.
  gather: boolean;
  gatherTotal: number; // step length at gather start (m)
  // Drive91: gather/offset glide velocities. Both were linear
  // clamps: residual offset glided at 1.4 m/s then dead-
  // stopped, gather started at .3*vmax and stopped at
  // .3*vmax — foot target velocity steps at settle, the
  // walk-stop shuffle tell. Accel-limited now (stepPlant).
  gatherVel: number;
  offsetVel: number;
  lift: number;        // current IK target raise (m, smoothed)
  still: number;       // continuous stopped time (s)
}

export function createPlant(): PlantState {
  return { planted: false, x: 0, z: 0, w: 0, wp: 0, age: 0, ox: 0, oz: 0,
    gather: false, gatherTotal: 0, gatherVel: 0, offsetVel: 0,
    lift: 0, still: 0 };
}

export interface PlantObs {
  ankleX: number; ankleZ: number;
  soleDist: number;    // skinned sole height above ground plane (m)
  ankleDist: number;   // ankle height above ground plane (m)
  orgX: number; orgZ: number; // group origin (body centre) world XZ
  // Drive42 w07: ankle fore-aft velocity RELATIVE to the body
  // (+forward) and body fore-aft velocity. Sole/ankle height alone
  // cannot tell stance from late swing: Walk sole is <22mm from
  // phase .81 (ankle z-.17, swinging forward +2.2 m/s at rate 1)
  // through heel strike, so the old latch fired in swing and the
  // lock dragged the foot up to the .22m correction cap short of
  // its placement. Stance ankle sweeps BACK relative to travel;
  // swing ankle moves WITH travel. Sign test works in reverse too.
  ankleFwdVel: number;
  originFwdVel: number;
  hipX: number; hipZ: number; // UpLeg joint world XZ (reach release)
  // Drive94: hip height above ground plane (same frame as
  // ankleDist). Reach release is leg geometry, not a constant:
  // max horizontal hip-ankle = sqrt(leg^2 - dy^2). Optional for
  // synthetic callers (absent = old .46 constant).
  hipDist?: number;
  dt: number;
  enabled: boolean;    // false seated/entry/non-gait: release fast
}

export interface PlantOut {
  targetX: number; targetZ: number; // IK ankle target XZ
  lift: number; // IK ankle target raise above ground plane (m)
  w: number;
  planted: boolean;
  event: 'plant' | 'release' | null;
}

// Contact bands measured against the w45 sole/ankle gates: stance sole
// <20mm / ankle <.205; swing transits sole heights at ankle .24-.33.
// Latch slightly inside stance, release well outside it (hysteresis,
// so the weight cannot flicker at heel-strike/toe-off).
export const PLANT_SOLE_ON = .022, PLANT_SOLE_OFF = .048;
export const PLANT_ANKLE_ON = .21, PLANT_ANKLE_OFF = .27;
export const PLANT_MAX_REACH = .62;  // plant farther than this = stale
export const PLANT_MAX_AGE = 1.4;    // s; idle stand re-latches silently
export const PLANT_MAX_CORR = .22;   // cap XZ correction (no leg stretch pop)
// Drive42 w07: release when the plant falls this far (XZ) from the
// hip joint. Leg is .776m, hip-ankle vertical ~.64m late stance, so
// horizontal reach runs out at ~.44m; the old .62m origin-reach
// release let two-bone IK clamp ~55mm short at toe-off (ankle
// dragged forward/up). .46 releases into the natural toe roll.
export const PLANT_MAX_HIP_REACH = .46;
// Drive94 lane-run: .46 assumed hip-ankle dy ~.64m (flat stance).
// At sprint toe-off the ankle rises on a plantarflexed toe
// (ankleDist ~.30, dy ~.56) and the same .776m leg honestly
// reaches .54m horizontal — the constant released the plant
// ~80mm before the leg ran out, truncating push-off. Reach now
// from measured dy, capped [.40,.58], leg .776 at 99% (IK reach
// .999, never a straight-leg pop). Walk dy ~.64-.70 reads
// .40-.46, i.e. unchanged-or-tighter there.
export function plantMaxHipReach(hipDist?: number,
                                 ankleDist?: number): number {
  if (hipDist === undefined || ankleDist === undefined)
    return PLANT_MAX_HIP_REACH;
  const dy = Math.abs(hipDist - ankleDist);
  const horiz = Math.sqrt(Math.max(0, .776 * .776 - dy * dy));
  return clamp(horiz * .99, .40, .58);
}
// Drive70 lane01: residual-offset decay speed (m/s) after a
// re-latch, and stopped-gather speed: while the body is stopped
// (|originFwdVel| < .08, same near-zero band as the sweep test) a
// plant left >40mm from the clip ankle — the frozen split stance
// after walk->stop, held until the 1.4s age-out snapped it —
// migrates toward the ankle at shuffle speed, so the feet gather
// to neutral shortly after stopping. Never migrates while
// travelling: stance lock is untouched at walk/run speed.
export const PLANT_OFFSET_SPEED = 1.4;
export const PLANT_GATHER_SPEED = .45;
export const PLANT_GATHER_MIN = .04;
// Drive71 lane02 lifted-step constants (see PlantState). Peak
// lift .16x step length capped 42mm (human adjustment step
// ~30-50mm for a .3-.45m gather, ~10mm for a 3cm settle);
// step speed peaks 2.6x step length capped .95 m/s with a
// sin ease, so a .45m gather takes ~.64s airborne instead of
// 1.0s of ground slide, a 15cm step ~.5s.
export const PLANT_GATHER_END = .008;
export const PLANT_GATHER_LATE_MIN = .015;
export const PLANT_GATHER_LATE_T = .30;
export const PLANT_GATHER_LIFT = .042;

const clamp = (x: number, a: number, b: number) =>
  Math.max(a, Math.min(b, x));

export function stepPlant(s: PlantState, o: PlantObs): PlantOut {
  const dt = clamp(o.dt, 0, .05);
  let event: PlantOut['event'] = null;
  // Drive70 lane01: correction applied last frame (capped, as
  // returned then). If this call re-latches the plant onto the
  // ankle, the difference becomes the residual offset (below).
  let pcx = (s.x - o.ankleX) * s.w, pcz = (s.z - o.ankleZ) * s.w;
  const pd = Math.hypot(pcx, pcz);
  if (pd > PLANT_MAX_CORR) { pcx *= PLANT_MAX_CORR / pd; pcz *= PLANT_MAX_CORR / pd; }
  pcx += s.ox; pcz += s.oz;
  let relatched = false;
  // Contact + sweeping back against travel (see PlantObs). Near-zero
  // travel (idle/shuffle) only rejects a fast swing-through.
  const sweeping = Math.abs(o.originFwdVel) < .08
    ? Math.abs(o.ankleFwdVel) < .4
    : o.ankleFwdVel * o.originFwdVel < 0;
  // Drive45 w03 handover gap (walk-b plantW=[0,0]): the old plant
  // releases on hip-reach/lift before the incoming ankle sweep has
  // fully reversed, so both weights decayed to 0 mid-handover.
  // Imminent contact closes it: sole already <16mm, ankle low, and
  // forward ankle velocity (travel direction) decelerated below
  // .45 m/s — heel strike is happening now, latch at this ankle.
  // Late swing (+2.2 m/s, sole 7-15mm) is still rejected.
  const imminent = Math.abs(o.originFwdVel) >= .08
    && o.soleDist < .016 && o.ankleDist < .20
    && o.ankleFwdVel * Math.sign(o.originFwdVel) < .45;
  const canLatch = o.soleDist < PLANT_SOLE_ON
    && o.ankleDist < PLANT_ANKLE_ON && (sweeping || imminent);
  if (!o.enabled) {
    if (s.planted) { s.planted = false; event = 'release'; }
  } else if (!s.planted) {
    if (canLatch) {
      s.planted = true; s.x = o.ankleX; s.z = o.ankleZ; s.age = 0; relatched = true;
      event = 'plant';
    }
  } else {
    s.age += dt;
    const reach = Math.hypot(s.x - o.orgX, s.z - o.orgZ);
    const hipReach = Math.hypot(s.x - o.hipX, s.z - o.hipZ);
    // Drive94: ankle height alone is not lift when the toe is
    // still planted — sprint push-off ankle rises to ~.30m on
    // a plantarflexed toe with soleDist ~0; the old ankle band
    // released the plant mid-push-off. Sole clearly off, or
    // ankle high AND sole past the latch band, is lift.
    const lift = o.soleDist > PLANT_SOLE_OFF
      || (o.ankleDist > PLANT_ANKLE_OFF
        && o.soleDist > PLANT_SOLE_ON);
    // Drive71 lane02: stopped with the plant already within
    // the gather deadband of the ankle, age-out has nothing
    // to refresh — the old re-latch glided the foot that
    // <=15mm on the ground every PLANT_MAX_AGE forever in
    // idle (FK: 7mm glide ~1.35s after settling). Reset age
    // silently; larger offsets are the gather's job, and
    // travelling age-out (slow stance) is untouched.
    if (s.age > PLANT_MAX_AGE && !lift
        && Math.abs(o.originFwdVel) < .08
        && Math.hypot(o.ankleX - s.x, o.ankleZ - s.z)
          <= PLANT_GATHER_LATE_MIN)
      s.age = 0;
    const ageOut = s.age > PLANT_MAX_AGE;
    const maxHipReach = plantMaxHipReach(o.hipDist, o.ankleDist);
    if (lift || reach > PLANT_MAX_REACH
        || hipReach > maxHipReach || ageOut) {
      s.planted = false; event = 'release';
      // Idle stand / slow walk: age release while still in contact
      // re-latches at the current ankle, not skate. The contact
      // test uses the OFF bands: at 0.5 m/s stance outlasts
      // PLANT_MAX_AGE with ankle in the .21-.27 hysteresis gap, and
      // the old ON-band test dropped the plant mid-stance (30%
      // flat-stance target slide in FK sim). Reach releases do NOT
      // re-latch: that ratcheted the plant backward through toe-off.
      const ageRelatch = ageOut && !lift && sweeping
        && o.soleDist < PLANT_SOLE_OFF && o.ankleDist < PLANT_ANKLE_OFF
        && hipReach <= maxHipReach;
      if ((canLatch && reach <= PLANT_MAX_REACH
          && hipReach <= maxHipReach) || ageRelatch) {
        s.planted = true; s.x = o.ankleX; s.z = o.ankleZ; s.age = 0; relatched = true;
        event = 'plant';
      }
    }
  }
  // Drive70 lane01 stopped gather + Drive71 lane02 lifted step
  // (see PlantState). Runs before the age-out can fire, so the
  // split stance left by a stop gathers to the idle ankle
  // instead of freezing for up to PLANT_MAX_AGE then snapping.
  // Age resets while gathering so age-out cannot re-latch
  // mid-step. Never gathers while travelling: stance lock is
  // untouched at walk/run speed, and a step interrupted by
  // walking again just decays its lift (below).
  const stopped = Math.abs(o.originFwdVel) < .08;
  s.still = o.enabled && stopped ? s.still + dt : 0;
  let liftTarget = 0;
  if (o.enabled && s.planted && stopped) {
    const gx = o.ankleX - s.x, gz = o.ankleZ - s.z;
    const gd = Math.hypot(gx, gz);
    if (!s.gather && (gd > PLANT_GATHER_MIN
        || (s.still > PLANT_GATHER_LATE_T
          && gd > PLANT_GATHER_LATE_MIN))) {
      s.gather = true; s.gatherTotal = gd;
    }
    if (s.gather) {
      if (gd <= PLANT_GATHER_END) {
        s.gather = false; s.gatherVel = 0;
      } else {
        s.gatherTotal = Math.max(s.gatherTotal, gd);
        const prog = clamp(1 - gd / s.gatherTotal, 0, 1);
        const arc = Math.sin(Math.PI * prog);
        const vmax = clamp(2.6 * s.gatherTotal, .34, .95);
        // Drive91: accel-limited gather velocity (7 m/s2)
        // toward the old profile, end-tapered by remaining
        // distance so the foot plants instead of stopping
        // dead from .3*vmax at the 8mm deadband.
        // 4 substeps so frame-avg velocity is the integral,
        // not end-of-frame velocity (stepUp Drive91 note).
        for (let i = 0; i < 4; i++) {
          const hx = o.ankleX - s.x, hz = o.ankleZ - s.z;
          const hd = Math.hypot(hx, hz);
          if (hd <= PLANT_GATHER_END) break;
          const hp = clamp(1 - hd / s.gatherTotal, 0, 1);
          const vWant = Math.min(
            vmax * (.3 + .7 * Math.sin(Math.PI * hp)), 13 * hd);
          s.gatherVel += clamp(vWant - s.gatherVel,
            -7 * dt / 4, 7 * dt / 4);
          const step = Math.min(hd, s.gatherVel * dt / 4);
          s.x += hx / hd * step; s.z += hz / hd * step;
        }
        s.age = 0;
        liftTarget = clamp(.16 * s.gatherTotal, .010,
          PLANT_GATHER_LIFT) * arc;
      }
    }
  } else {
    s.gather = false; s.gatherVel = 0;
  }
  // Drive70 lane01: a (re-)latch this call moved the plant onto
  // the ankle; keep the previously applied correction as a
  // residual offset so the target is continuous, then decay it.
  if (relatched) { s.ox = pcx; s.oz = pcz; s.offsetVel = 0; }
  const od = Math.hypot(s.ox, s.oz);
  if (od > 0) {
    // Drive91: accel-limited decay (18 m/s2, braking curve
    // sqrt(2*A*od)): glide speed ramps in/out instead of
    // stepping 0 -> 1.4 m/s at re-latch and 1.4 -> 0 at
    // settle. Peak speed and direction unchanged; a .22m
    // residual settles in ~.21s (was .16 linear).
    const cap = PLANT_OFFSET_SPEED * (o.enabled ? 1 : 3);
    for (let i = 0; i < 4; i++) { // substeps: see gather note
      const dNow = Math.hypot(s.ox, s.oz);
      if (dNow <= 0) { s.offsetVel = 0; break; }
      const vWant = Math.min(cap, Math.sqrt(36 * dNow));
      s.offsetVel += clamp(vWant - s.offsetVel,
        -18 * dt / 4, 18 * dt / 4);
      const decay = Math.min(dNow, s.offsetVel * dt / 4);
      s.ox -= s.ox / dNow * decay; s.oz -= s.oz / dNow * decay;
      if (decay >= dNow) { s.offsetVel = 0; break; }
    }
  } else s.offsetVel = 0;
  // Drive71 lane02: a residual-offset glide while stopped (the
  // age-out path the late gather mostly pre-empts) also lifts
  // a little instead of dragging; rate-limited below, so the
  // lift can never pop the foot up in one frame. Lift rises
  // at .30 m/s (sin arc derivative peaks ~.22), falls at .55
  // (landing / interrupted step), faster when disabled
  // (seated/entry beats own the legs).
  if (o.enabled && stopped && !s.gather && od > .01)
    liftTarget = Math.max(liftTarget, clamp(.25 * od, 0, .02));
  s.lift += clamp(liftTarget - s.lift,
    -(o.enabled ? .55 : 1.2) * dt, .30 * dt);
  if (s.lift < .0005 && liftTarget === 0) s.lift = 0;
  // Weight ramps: in over ~28ms (Drive45 w03, was 35: correction
  // is zero at latch by construction, so faster-in is not a snap;
  // full weight inside 2 frames at 60fps), out over ~110ms (was
  // 80: bridges the handover so plantW never reads [0,0] mid-walk,
  // toe-off roll preserved). Disabled = fast out.
  // Drive55 w01: the 110ms bridge only earns its keep while the
  // toe is still rolling on the ground (release by ankle height,
  // sole still low). Once the sole is clearly lifted
  // (> PLANT_SOLE_OFF) the same slow decay kept IK pulling the
  // swing foot back toward the old plant (and assets.ts down by
  // w*soleDist) for ~100ms — toe-drag after toe-off. Clear lift
  // decays in ~55ms instead: w ~.39 at 33ms (was .70), free by
  // ~55ms, still gradual enough to avoid a target snap. The
  // incoming foot latches in double support before this, so the
  // handover bridge is not reopened.
  const clearLift = !s.planted && o.soleDist > PLANT_SOLE_OFF;
  // Drive90: weight ramped LINEARLY, so IK-target velocity
  // jumped at both ramp ends (dw/dt 0 -> 35.7/s at latch,
  // -> 0 at w=1 with correction ~10-40mm already accrued =
  // .4-1.4 m/s target-velocity step; same at release).
  // Phase + smootherstep keeps durations (clear-lift .055 ->
  // .045 so frame-1 release w=.71 still beats the old linear
  // .70 and the foot is free sooner, 45ms) with dw/dt zero
  // at latch, full weight, and free. Peak dw/dt 1.875/T.
  const dur = s.planted ? .028
    : o.enabled ? (clearLift ? .045 : .11) : .03;
  s.wp = clamp(s.wp + (s.planted ? dt / dur : -dt / dur), 0, 1);
  const wp = s.wp;
  s.w = wp * wp * wp * (wp * (wp * 6 - 15) + 10);
  // Target: ankle XZ pulled toward the plant by w, correction
  // capped; residual re-latch offset added inside the same cap
  // (cap scaling is continuous, so it cannot reintroduce a snap).
  let dx = (s.x - o.ankleX) * s.w + s.ox;
  let dz = (s.z - o.ankleZ) * s.w + s.oz;
  const d = Math.hypot(dx, dz);
  if (d > PLANT_MAX_CORR) { dx *= PLANT_MAX_CORR / d; dz *= PLANT_MAX_CORR / d; }
  return { targetX: o.ankleX + dx, targetZ: o.ankleZ + dz,
    lift: s.lift * s.w,
    w: s.w, planted: s.planted, event };
}

/** Actual-displacement ground velocity in heading frame.
 *  simDt <= 0 (no substep ran) or a teleport-sized jump returns null:
 *  caller keeps the previous smoothed value, never a spike. */
export function displacementSpeed(
    x0: number, z0: number, x1: number, z1: number,
    simDt: number, heading: number):
    { vf: number; vl: number; mag: number } | null {
  if (!(simDt > 0)) return null;
  const vx = (x1 - x0) / simDt, vz = (z1 - z0) / simDt;
  const mag = Math.hypot(vx, vz);
  if (!isFinite(mag) || mag > 14) return null; // teleport/save-load
  const fx = Math.sin(heading), fz = Math.cos(heading);
  return { vf: vx * fx + vz * fz, vl: vx * fz - vz * fx, mag };
}

/** EMA for displacement velocity: tau 70ms kills substep quantisation
 *  at 144Hz (0/1 substep frames) without lagging start/stop feel;
 *  a >2.5 m/s jump (bail/knock) snaps so legs scramble immediately. */
export function smoothSpeed(prev: number, target: number, dt: number): number {
  if (Math.abs(target - prev) > 2.5) return target;
  const k = 1 - Math.exp(-clamp(dt, 0, .05) / .07);
  return prev + (target - prev) * k;
}
