// Drive28 B6: NPC gait law, pure + trace-tested (no three import).
//
// Statue-glide rule (L1 acceptance): no NPC translates >0.05 m/s in an
// Idle/Sitting pose, except capped stagger lean. Three numbers enforce
// it together — changing one without the others reopens the glide:
//   1. walk hysteresis enter/exit at 0.08/0.05 m/s (was 0.34/0.22: the
//      tails translated up to 0.34 m/s in Idle at every stroll end);
//   2. clip rate = groundSpeed/authored, clamp [0.08, 3.2] (was cap
//      2.1: a 2.6 m/s dodge skated ~50%, an 8 m/s knock ~75%);
//   3. translation caps so ground speed never exceeds what the clip
//      can stride-match: dodge/flee 2.0 m/s (rate ~3.1), stagger
//      knock 3.0 m/s lean-scramble (no walk clip while staggering).
//
// Authored speeds = FK foot sweep of Walk_Carry_Loop (2.0 s loop):
// Ramesh sweep 0.645 m -> 0.64, Sunita 0.62 (Drive27 w02 probe);
// Tau 0.653 -> 0.65, Seth 0.638 -> 0.63 (B6 transplant FK probe,
// clip copied from postman with per-node rest re-base; see
// tools/transplant_walk_clip.py). Driver reuses the farmer GLB.
export const AUTHORED_WALK: Record<string, number> = {
  'Ramesh': 0.64, 'Sunita': 0.62, 'Tau Ramphal': 0.65,
  'Seth Banwari': 0.63, 'Driver': 0.65,
  // Drive32 w55: same GLBs reused under other names fell through to the
  // 0.63 default = 1.6-3.2% constant foot-slide (Amro/Kamla/Rajbala are
  // npc-woman 0.62, Balwan is npc-farmer 0.65). Key by GLB, not name,
  // if a cast table ever carries the url.
  'Amro': 0.62, 'Kamla': 0.62, 'Rajbala': 0.62, 'Balwan': 0.65,
};
export const authoredWalk = (name: string, carry = false) =>
  (AUTHORED_WALK[name] ?? 0.63) * (carry ? 1 : WALK_LOOP_AUTHORED_RATIO);
// Drive40: plain Walk_Loop baked into all 5 NPC GLBs from local CC0
// Quaternius UAL1 (tools/bake_npc_walk_loop.py, name-mapped, 65 rot +
// root/pelvis trans). FK foot sweep per NPC 0.59-0.65m over the
// 1.333s loop = authored 0.89-0.98 m/s, ratio to Walk_Carry_Loop
// (2.0s, same sweep) 1.49-1.50 on every GLB. Empty-handed stroll/
// dodge/flee/helper now swing arms (hand z-sweep .28-.34m vs carry
// .04m); grass carriers keep Walk_Carry_Loop.
export const WALK_LOOP_AUTHORED_RATIO = 1.5;
export const WALK_LOOP_DUR = 1.333;

// Drive51 w22: Walk_Carry_Loop only while actually loaded. Carrier
// state stays 'carry' on the empty return leg (1.25 m/s, bundle
// invisible, carryW ramped out), so keying the clip on state alone
// walked Kamla/Rajbala/Balwan home-to-field with arms pinned to an
// invisible bundle (hand sweep .04 m, no arm-swing boost, which is
// Walk_Loop-only in assets.ts). Empty leg takes Walk_Loop: authored
// ratio 1.5 = loop-duration ratio (2.0/1.333), so cadence and stride
// are unchanged across the switch, only the arms come back.
export function useCarryClip(state: string, loaded: boolean | undefined,
    hasCarry: boolean): boolean {
  return state === 'carry' && loaded === true && hasCarry;
}

export const WALK_ENTER = 0.08;   // m/s, Idle -> Walk_Carry
export const WALK_EXIT = 0.05;    // m/s, Walk_Carry -> Idle (L1 gate)
export const WALK_RATE_MAX = 3.2;
// Drive43 w01: 2.0 -> 1.7. No NPC run clip and no NPC footplant, so
// 2.0 was Walk_Loop at rate ~2.15 / ~194spm with sinusoidal stance
// surge uncancelled; 1.7 = rate ~1.83 / ~165spm (drive42b flaw 4
// interim; real fix is NPC plant lock, per-rig bands unmeasured).
export const NPC_DODGE_SPEED = 1.7;    // walker dodge/flee cap
export const NPC_LEANHOP_SPEED = 1.5;  // non-walker dodge (no clip)
export const NPC_STAGGER_CAP = 2.0;    // w55: was 3.0 = 3 m/s statue-slide
                                      // in Idle pose for ~1.2 m; 2.0 is
                                      // stride-matchable (rate<=3.2) so a
                                      // fast stagger plays Walk_Carry as
                                      // a scramble (see main blocked law)
export const NPC_HOME_SPEED = 0.9;     // walk-home cruise
// Drive37 W03: believable accel caps (m/s^2). Carriers/home/flee used
// to teleport velocity (carrier 0->1.25 and corner direction snaps in
// one frame; flee exponential steer peaked at 6 m/s^2 then crept).
// A villager reaches stroll in ~0.6 s, a loaded carrier slower, a
// startled flee fast but not instant. Steering through
// approachVelocity also rounds waypoint corners instead of snapping
// the travel direction across the facing (sideways skate arc).
export const NPC_ACCEL_STROLL = 1.2;
export const NPC_ACCEL_HOME = 1.3;
export const NPC_ACCEL_CARRY = 1.5;    // loaded ghaas bundle
export const NPC_ACCEL_CARRY_EMPTY = 2.0;
export const NPC_ACCEL_FLEE = 3.0;
export const NPC_ACCEL_SIDESTEP = 4.5; // gaadi bearing down: urgent

/** Walk-clip on/off with hysteresis. blocked = talking/seated/stagger. */
export function npcWalking(prev: boolean, sp: number, canWalk: boolean,
    blocked: boolean): boolean {
  if (!canWalk || blocked) return false;
  return sp > (prev ? WALK_EXIT : WALK_ENTER);
}

/** Clip rate for ground speed. Drive43 w01 slow-stride law, gentler
 *  than the hero's: NPCs have NO plant lock, so every point of
 *  cadence lift below authored is visible average slide. Exponent
 *  .8 (rate = pow(sp/authored, .8) below authored, exact linear
 *  at/above): stroll .88 m/s barely moves (85 -> 86spm, slide ~1%),
 *  slow .45 lifts 44 -> 50spm at ~16% slide during accel/decel
 *  ramps only (cruise speeds sit at/above authored). The drive42b
 *  report's ".35 exponent" would slide MORE, not less (smaller
 *  exponent = stronger lift); .8 is the no-plant-safe direction. */
export function npcWalkRate(sp: number, authored: number): number {
  const x = sp / authored;
  const rate = x >= 1 ? x : Math.pow(Math.max(0, x), .8);
  return Math.max(0.08, Math.min(WALK_RATE_MAX, rate));
}

/** Scale a velocity to at most `max` m/s, direction preserved. */
export function capVelocity(vx: number, vz: number, max: number):
    { vx: number; vz: number } {
  const sp = Math.hypot(vx, vz);
  return sp > max && sp > 0 ? { vx: vx * max / sp, vz: vz * max / sp }
    : { vx, vz };
}

/** Move velocity toward a wanted velocity, |dv| capped at
 *  maxAccel*dt (vector cap: corners round, speed dips slightly
 *  mid-turn like a real step-turn instead of pivoting at full pace). */
export function approachVelocity(vx: number, vz: number,
    wx: number, wz: number, maxAccel: number, dt: number):
    { vx: number; vz: number } {
  const dvx = wx - vx, dvz = wz - vz, dv = Math.hypot(dvx, dvz);
  const cap = maxAccel * Math.max(0, dt);
  if (dv <= cap || dv === 0) return { vx: wx, vz: wz };
  return { vx: vx + dvx / dv * cap, vz: vz + dvz / dv * cap };
}

/** Gait speed for clip rate: rate-limit the displacement-derived
 *  ground speed so a one-frame collider push-out / knock teleport
 *  (10 cm in a frame reads as 6.8 m/s) cannot slam the clip to the
 *  3.2 rate cap for a frame and lurch the legs. Limits sit above
 *  every real accel cap above (attack 5, release 7 m/s^2: a knock
 *  stop is faster than a start), so sustained motion tracks exactly
 *  and stride-match is unchanged outside the spike frame. */
export function gaitSpeed(prev: number, sp: number, dt: number): number {
  const lim = (sp > prev ? 5 : 7) * Math.max(0, dt);
  return prev + Math.max(-lim, Math.min(lim, sp - prev));
}

/** Steering velocity toward a target: cruise speed, ease inside 1 m. */
export function seekVelocity(x: number, z: number, tx: number, tz: number,
    cruise: number): { vx: number; vz: number; dist: number } {
  const dx = tx - x, dz = tz - z, dist = Math.hypot(dx, dz);
  if (dist < 0.01) return { vx: 0, vz: 0, dist };
  const sp = Math.min(cruise, dist);
  return { vx: dx / dist * sp, vz: dz / dist * sp, dist };
}

// Drive42 w10: stroll pause radius. Was a flat 7 m whenever the
// player was on foot, so the only villagers who stroll (Ramesh/
// Sunita) froze before a walking player ever got close enough to
// READ the Walk_Loop arm swing (hand sweep .29-.34 m peak-peak is
// ~5% of frame height at 7 m, less head-on) — Drive41's walk proof
// was forced distant. Ambient stroll now pauses at 3.4 m (just
// outside the 3.2 m talk prompt; idle damp carries the last step
// into talk range), so approaching on foot you watch the walk,
// then they stop to talk. The parcel target keeps the full 7 m:
// delivery must never become a chase. Home-return already had no
// pause at all, so close walk-bys are precedented in-world.
export const STROLL_PAUSE_ONFOOT = 3.4;
export const STROLL_PAUSE_TARGET = 7;
export function strollWait(dist: number, onFoot: boolean,
    carryingTarget: boolean): boolean {
  return carryingTarget ? dist < STROLL_PAUSE_TARGET
    : onFoot && dist < STROLL_PAUSE_ONFOOT;
}

// Drive42 w10: additive arm-swing boost for plain Walk_Loop only
// (never Walk_Carry_Loop: loaded hands stay on the load). FK of the
// shipped GLBs: hand fore-aft sweep .28-.34 m peak-peak, anti-phase
// to the same-side foot (corr -.95/-.96), hand_l z-max at clip
// phase .55. That is a correct relaxed swing but reads small at
// stroll pace (clip rate ~.9, loop ~1.48 s) because clip amplitude
// is fixed while timeScale only slows it. Boost is an upperarm
// local-X offset (post-multiply; FK-probed +X moves the hand +Z,
// .042 m per .1 rad on npc-woman) phased to the clip's own hand
// extrema, pace-scaled modestly (Drive50 w13: slope .10->.06, cap
// .14->.09 — the old boost stacked 8deg on the baked swing and read
// as marching at dodge pace). Drive54 w09: slope .06->.088, cap
// .09->.115, NOT a bigger swing — it exactly repays the hand travel
// the counter-yaw trim below removes from the thorax (FK npc-woman
// stroll hand sweep .332/.345 m before, .333/.345 after; dodge
// .358/.370 both ways), so the swing moves from trunk twist to the
// shoulder joint, where a human's comes from. Pure law
// here; assets.ts applies it through boneRot/undoOffsets so the
// clock-spin invariant holds.
export const ARM_SWING_PHASE_L = 0.55; // clip frac of hand_l z-max
export function npcArmSwing(phase01: number, gaitRate: number):
    { l: number; r: number } {
  const amp = Math.max(0, Math.min(.115, .088 * gaitRate));
  const a = amp * Math.cos((phase01 - ARM_SWING_PHASE_L) * Math.PI * 2);
  return { l: a, r: -a };
}

// Drive54 w09: NPC thorax counter-roll / counter-yaw trim, plain
// Walk_Loop only (assets.ts gates it with the arm boost; never
// Walk_Carry_Loop — loaded hands stay on the load). FK probe of all
// five shipped NPC GLBs (Walk_Loop, identical on every rig — same
// baked clip): pelvis roll 4.9deg pp but shoulder-line roll 5.5deg
// pp at corr +1.00 with the pelvis (rigid seesaw, worse than the
// hero clip's ratio), pelvis yaw only 4.0deg pp but shoulder yaw
// 19.9deg pp — the clip already counter-rotates the thorax ~5x the
// pelvis, so unlike the hero (frozen 1.1deg shoulders, Drive44)
// adding hero-sign counter-yaw would push shoulders to ~25deg pp
// of trunk twist. Human stroll: thorax roll ~half pelvis, shoulder
// yaw ~10-15deg pp, head stabilised (baked head roll .7 / yaw
// 4.1deg pp already is). Law, phased to the arm-swing signal
// s=cos(phase-.55) and the pelvis-roll signal r=cos(phase-.50)
// (roll extrema FK-measured at clip frac .50/.00, all rigs):
//   yaw total +.04*s rad through spine_01/02/03 (.22/.33/.45,
//   upper thorax leads; FK sign: spine Y+ turns the left shoulder
//   BACK, trimming the baked excess when the left hand is fwd),
//   roll total -.03*r rad (.30/.35/.35; spine Z- opposes the
//   pelvis roll), neck countering 75% of both totals so the baked
//   head stabilisation survives the spine offsets.
// FK-composed on npc-woman at stroll: shoulder roll 5.5 -> 2.7deg
// pp (~half pelvis), shoulder yaw 19.9 -> 14.8, head roll .7 ->
// 1.7, head yaw 4.1 -> 3.4, hand sweep unchanged (arm boost above
// repays it). Pace gate mirrors hero gaitPace (Drive51 w02: clip
// pose amplitude is rate-invariant, so full by rate .55, none
// below .15 shuffle start); caller also ramps by (1-idleW).
export const COUNTER_ROLL_PHASE = 0.50; // clip frac of pelvis-roll max
export function npcGaitPace(rate: number): number {
  return Math.max(0, Math.min(1, (Math.abs(rate) - .15) / .40));
}
export function npcCounterPose(phase01: number, gaitRate: number):
    { yaw1: number; yaw2: number; yaw3: number; yawNeck: number;
      roll1: number; roll2: number; roll3: number; rollNeck: number } {
  const pace = npcGaitPace(gaitRate);
  const yaw = .04 * pace *
    Math.cos((phase01 - ARM_SWING_PHASE_L) * Math.PI * 2);
  const roll = -.03 * pace *
    Math.cos((phase01 - COUNTER_ROLL_PHASE) * Math.PI * 2);
  return { yaw1: yaw * .22, yaw2: yaw * .33, yaw3: yaw * .45,
    yawNeck: -yaw * .75,
    roll1: roll * .30, roll2: roll * .35, roll3: roll * .35,
    rollNeck: -roll * .75 };
}

// Drive44 w12: vehicle-threat geometry. The old dodge/sidestep/horn
// startle all pushed RADIALLY away from the vehicle centre. For a
// villager dead ahead in the lane that vector points along the
// vehicle's travel direction: they sprinted down the lane in front
// of the gaadi and stayed in the footprint until hit. It also fired
// for villagers behind or well beside the vehicle (robotic scatter),
// and only inside a flat 6 m, so at 60 km/h the reaction began
// 0.36 s before arrival — physically un-clearable. Law: project
// onto the travel axis; dodge only inside the path corridor with
// time-to-arrive headroom, and step LATERALLY away from the
// centreline (the short way out of the footprint).
export interface VehicleThreat { ahead: number; lateral: number;
  inPath: boolean; tArrive: number }
/** ahead/lateral of NPC relative to vehicle travel direction
 *  (reverse gear flips travel, heading stays the body yaw). */
export function vehicleThreat(nx: number, nz: number,
    vx: number, vz: number, heading: number, speed: number): VehicleThreat {
  const dir = speed < 0 ? -1 : 1;
  const fx = Math.sin(heading) * dir, fz = Math.cos(heading) * dir;
  const dx = nx - vx, dz = nz - vz;
  const ahead = dx * fx + dz * fz;
  const lateral = dx * fz - dz * fx; // + = travel-right of centreline
  const sp = Math.abs(speed);
  return { ahead, lateral,
    inPath: ahead > -0.5 && Math.abs(lateral) < 1.9,
    tArrive: sp > .01 ? ahead / sp : Infinity };
}
/** Dodge trigger: in corridor, closing, and early enough to clear
 *  (~0.9 s of travel, min 6 m, cap 13 m so a highway-speed pass
 *  does not scatter the whole chaupal). */
export function shouldDodge(nx: number, nz: number,
    vx: number, vz: number, heading: number, speed: number): boolean {
  const sp = Math.abs(speed);
  if (sp <= 3.5) return false;
  const t = vehicleThreat(nx, nz, vx, vz, heading, speed);
  return t.inPath && t.ahead < Math.min(13, Math.max(6, sp * .9));
}
/** Lateral escape velocity at `cap`: perpendicular to travel, away
 *  from centreline; dead-centre ties break by `tieSide` (per-NPC
 *  phase parity in main, so two villagers split instead of stacking
 *  on the same verge). 15% forward carry so the step reads as a
 *  hurried sidestep, not a sideways statue slide; total = cap. */
export function dodgeVelocity(nx: number, nz: number,
    vx: number, vz: number, heading: number, speed: number,
    cap: number, tieSide: 1 | -1 = 1): { vx: number; vz: number } {
  const dir = speed < 0 ? -1 : 1;
  const fx = Math.sin(heading) * dir, fz = Math.cos(heading) * dir;
  const t = vehicleThreat(nx, nz, vx, vz, heading, speed);
  const side = Math.abs(t.lateral) < .12 ? tieSide : Math.sign(t.lateral);
  const rx = fz * side, rz = -fx * side; // travel-right * side
  const lat = Math.sqrt(1 - .15 * .15);
  return { vx: (rx * lat + fx * .15) * cap,
           vz: (rz * lat + fz * .15) * cap };
}

// Drive44 w12: horn reaction. Was: every idle villager within 20 m
// waved in the same frame (chorus), including walkers whose greet
// clip was then overridden by Walk_Loop (dead wave, cooldown still
// burned). Now: startle only if actually in the path; wave only
// standing villagers at readable range, delayed by distance +
// per-person phase so the greeting ripples instead of snapping.
export type HornReaction = 'dodge' | 'wave' | 'look';
export function hornReaction(dist: number, npcSpeed: number,
    inPath: boolean, vehicleSpeed: number): HornReaction {
  if (inPath && dist < 6.5 && Math.abs(vehicleSpeed) > 2) return 'dodge';
  if (dist >= 3.5 && dist <= 14 && npcSpeed < .3) return 'wave';
  return 'look';
}
/** Seconds before the wave clip starts: sound travel + noticing. */
export function waveDelay(dist: number, phase: number): number {
  const frac = ((phase * .618) % 1 + 1) % 1;
  return .12 + dist * .025 + frac * .45;
}
