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

// Drive70 lane03: per-person stroll profile. The only two ambient
// strollers (Ramesh/Sunita) shared identical cruise .95 m/s, radius
// 3 m and 4-10 s pause — same loop, different GLB. Ramesh the
// senior daakiya covers ground briskly and pauses briefly; Sunita
// ambles a smaller circuit near the school and lingers. Cruise
// stays near authored Walk_Loop speed (0.93-0.98) so stride-match
// slide stays in the Drive43 slow-stride band. Unknown names get
// the old shared profile exactly.
export interface StrollProfile { radius: number; cruise: number;
  pauseMin: number; pauseSpan: number }
export function strollProfile(name: string): StrollProfile {
  if (name === 'Ramesh')
    return { radius: 3.4, cruise: .98, pauseMin: 3, pauseSpan: 5 };
  if (name === 'Sunita')
    return { radius: 2.4, cruise: .78, pauseMin: 6, pauseSpan: 7 };
  return { radius: 3, cruise: .95, pauseMin: 4, pauseSpan: 6 };
}

// Drive71 lane16: home-return trigger distance. Station cast
// (Tau/Seth/Amro — no stroll) walk back once displaced past .8m;
// the two strollers keep 4m so home-return never fights a stroll
// target inside their radius (Ramesh 3.4 / Sunita 2.4). Was: main
// regex Ramphal|Banwari only, so Amro (Drive29 w10, the far
// mission target, no stroll) displaced 1.2-3.9m by a dodge/knock/
// helper-push idled there forever — even 4.1m stranded at 3.69m
// once she crossed back under 4 (sim, npcGait.test). Behind the
// Peepal house wall that is a delivery soft-lock: LOS gates talk
// and she never walks out. Unknown/transient names get the
// station law (a fled driver finishes the last metres home).
export function homeReturnThreshold(name: string): number {
  return name === 'Ramesh' || name === 'Sunita' ? 4 : .8;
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
export function npcArmSwing(phase01: number, gaitRate: number,
    ampMul = 1): { l: number; r: number } {
  const amp = Math.max(0, Math.min(.115, .088 * gaitRate)) *
    Math.max(.7, Math.min(1.3, ampMul)); // Drive61 per-NPC variation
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
export function npcCounterPose(phase01: number, gaitRate: number,
    ampMul = 1): { yaw1: number; yaw2: number; yaw3: number;
      yawNeck: number; roll1: number; roll2: number; roll3: number;
      rollNeck: number } {
  const pace = npcGaitPace(gaitRate) *
    Math.max(.7, Math.min(1.3, ampMul)); // Drive61 per-NPC variation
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
// Drive63 lane16: approach corridor half-widths. Gaadi keeps the
// Drive44 1.9 m. A ridden horse is narrower (animals SPEC capR
// .40 + NPC r .35 = .75 m contact), so its corridor is 1.05 m:
// a villager 1.2 m beside the horse's line is already clear and
// must not scatter. Mounting never clears onFoot (v mirrors the
// horse), so every NPC step-aside gate keyed on !onFoot was dead
// while riding — at a 16.7 m/s gallop the first reaction was the
// 1.1 m contact knock, and below 1.2 m/s stepPeople returns
// early, so a walking horse passed through the villager.
// approachCorridor is the single gate: null on foot (a walking
// hero is not a threat), horse corridor while riding, gaadi
// corridor while driving. Callers pass min(1.7, corridor) to
// lowSpeedAvoid so its vehicle corridor is unchanged.
export const VEHICLE_CORRIDOR = 1.9;
export const HORSE_CORRIDOR = 1.05;
export function approachCorridor(onFoot: boolean,
    riding: boolean): number | null {
  if (riding) return HORSE_CORRIDOR;
  return onFoot ? null : VEHICLE_CORRIDOR;
}
/** ahead/lateral of NPC relative to vehicle travel direction
 *  (reverse gear flips travel, heading stays the body yaw). */
export function vehicleThreat(nx: number, nz: number,
    vx: number, vz: number, heading: number, speed: number,
    corridor = VEHICLE_CORRIDOR): VehicleThreat {
  const dir = speed < 0 ? -1 : 1;
  const fx = Math.sin(heading) * dir, fz = Math.cos(heading) * dir;
  const dx = nx - vx, dz = nz - vz;
  const ahead = dx * fx + dz * fz;
  const lateral = dx * fz - dz * fx; // + = travel-right of centreline
  const sp = Math.abs(speed);
  return { ahead, lateral,
    inPath: ahead > -0.5 && Math.abs(lateral) < corridor,
    tArrive: sp > .01 ? ahead / sp : Infinity };
}
/** Dodge trigger: in corridor, closing, and early enough to clear
 *  (~0.9 s of travel, min 6 m, cap 13 m so a highway-speed pass
 *  does not scatter the whole chaupal). */
export function shouldDodge(nx: number, nz: number,
    vx: number, vz: number, heading: number, speed: number,
    corridor = VEHICLE_CORRIDOR): boolean {
  const sp = Math.abs(speed);
  if (sp <= 3.5) return false;
  const t = vehicleThreat(nx, nz, vx, vz, heading, speed, corridor);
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
  // Drive68 lane13: dodge range was a fixed 6.5 m — at 60 km/h a
  // villager in the path 10 m ahead (0.6 s to arrival) WAVED.
  // Scale with speed like shouldDodge (~0.9 s of travel, floor
  // the old 6.5 m crawl range, cap 14 m so a highway pass does
  // not scatter the chaupal); in-path beyond dodge range is a
  // look, never a wave at an oncoming gaadi.
  const sp = Math.abs(isFinite(vehicleSpeed) ? vehicleSpeed : 0);
  if (inPath && sp > 2
      && dist <= Math.min(14, Math.max(6.5, sp * .9))) return 'dodge';
  if (!inPath && dist >= 3.5 && dist <= 14 && npcSpeed < .3)
    return 'wave';
  return 'look';
}
/** Seconds before the wave clip starts: sound travel + noticing. */
export function waveDelay(dist: number, phase: number): number {
  const frac = ((phase * .618) % 1 + 1) % 1;
  return .12 + dist * .025 + frac * .45;
}

// ---- Drive61 wA: per-NPC variation, lean/bank, duck-walk fix ----
// Same-GLB villagers (Sunita/Amro/Kamla/Rajbala = npc-woman,
// Tau/Balwan/Driver = npc-farmer) were colour/silhouette/gait
// clones: castColour is keyed by GLB only and every walker ran
// the identical arm/counter law at the identical cadence.
// npcVariant is deterministic per name (no RNG: reload-stable,
// testable). Colour fields feed mergeSkinned's vertex bake
// (saturated cloth only — skin/hair/light cloth untouched, so
// faces and white pagdis keep their identity); bulkMul scales
// the body-bulk gains; armMul/counterMul/leanMul scale the
// procedural laws; cadenceMul is wired in main as
// authored/cadenceMul, i.e. a deliberate stride-match trade:
// clip ground speed = ground*cadenceMul, so |cadenceMul-1|
// <= .018 bounds the added slide to <=1.8% at/above authored
// (inside the old <2% gate) while a group desyncs over ~30
// steps instead of marching as one loop. Unknown names hash
// into the same bounded ranges; '' = identity (tests/hero).
export interface NpcVariant {
  hueShift: number;   // deg, saturated cloth only
  valMul: number; satMul: number;
  bulkMul: number; armMul: number; counterMul: number;
  leanMul: number; cadenceMul: number;
  // Drive126 lane-npc: identity fields. Variant used to rotate
  // saturated cloth only, so same-GLB villagers shared identical
  // face/skin/hair (4 women, 3 farmers = clones at dialogue
  // range). skinMul scales baked skin verts, hairGrey mixes hair
  // verts toward warm grey, clothWear drives material jitter +
  // shader dust (theme.ts NPC_DETAIL_LAW), pattern picks the
  // cloth weave pattern (0 plain/1 check/2 stripe/3 border).
  skinMul: number; hairGrey: number;
  clothWear: number; pattern: number;
  // Drive80 laneG (regen of Drive79 laneG): stature. Drive61 varied
  // colour/bulk/cadence but every same-GLB villager stood the
  // identical height (4 women 1.627m, 3 farmers 1.748m — elder Tau
  // as tall as Balwan, both over the 1.72m hero). heightMul scales
  // the whole group in personMesh (bundle + blob shadow are group
  // children, so they scale together); main multiplies authoredWalk
  // by it, because stride length scales with the body — cadence and
  // foot-slide are unchanged. Bounded +-3%: proportions stay the
  // GLB's own, nobody becomes a child or a giant. Sunita/Dadi = 1
  // exactly (Sunita is the personAnim FK probe subject; Dadi is
  // seat-pinned, scaling her would sink her into the charpai).
  heightMul: number;
}
const VARIANT_IDENTITY: NpcVariant = { hueShift: 0, valMul: 1,
  satMul: 1, bulkMul: 1, armMul: 1, counterMul: 1, leanMul: 1,
  cadenceMul: 1, heightMul: 1, skinMul: 1, hairGrey: 0,
  clothWear: .5, pattern: 0 };
const VARIANTS: Record<string, Partial<NpcVariant>> = {
  // npc-woman x4: dyes/builds differ + distinct skin/hair/wear/
  // pattern each (Sunita = identity anchor, FK probe subject)
  'Sunita':   {},
  'Amro':     { hueShift: 14, valMul: .92, bulkMul: 1.35,
                armMul: .85, counterMul: .9, leanMul: 1.15,
                cadenceMul: .985, heightMul: .97,
                skinMul: .94, hairGrey: .45, clothWear: .7,
                pattern: 3 },
  'Kamla':    { hueShift: -13, valMul: 1.06, satMul: 1.08,
                bulkMul: .8, armMul: 1.15, leanMul: .9,
                cadenceMul: 1.015, heightMul: 1.02,
                skinMul: .90, hairGrey: .05, clothWear: .9,
                pattern: 1 },
  'Rajbala':  { hueShift: 24, valMul: .96, satMul: .9,
                bulkMul: 1.15, armMul: .95, counterMul: 1.15,
                cadenceMul: 1.008, heightMul: .985,
                skinMul: 1.04, hairGrey: .15, clothWear: .55,
                pattern: 2 },
  // npc-farmer x3: saffron pagdi / olive kurta rotate apart
  'Tau Ramphal': { hueShift: -6, valMul: .95, bulkMul: 1.2,
                armMul: .9, leanMul: 1.1, cadenceMul: .99,
                heightMul: .97, skinMul: .92, hairGrey: .6,
                clothWear: .75, pattern: 2 },
  'Balwan':   { hueShift: 12, valMul: 1.05, bulkMul: 1.45,
                armMul: 1.12, counterMul: 1.1, cadenceMul: 1.012,
                heightMul: 1.02, skinMul: .88, hairGrey: 0,
                clothWear: .95, pattern: 1 },
  'Driver':   { hueShift: -16, valMul: .9, satMul: .92,
                bulkMul: .85, armMul: 1.05, leanMul: .95,
                cadenceMul: 1.018, heightMul: .99,
                skinMul: 1.02, hairGrey: .1, clothWear: .4,
                pattern: 0 },
  // single-GLB cast: mild individuality, identity stays close
  'Ramesh':   { hueShift: 8, armMul: 1.1, cadenceMul: 1.01,
                skinMul: .97, hairGrey: .2, clothWear: .3,
                pattern: 2 },
  'Seth Banwari': { hueShift: -8, valMul: 1.04, armMul: .88,
                leanMul: 1.12, cadenceMul: .988, heightMul: .99,
                skinMul: 1.07, hairGrey: .35, clothWear: .15,
                pattern: 3 },
  'Dadi Phoolwati': { hueShift: 10, valMul: .96, armMul: .85,
                cadenceMul: .982, skinMul: 1.03, hairGrey: .85,
                clothWear: .6, pattern: 3 },
};
export function npcVariant(name: string): NpcVariant {
  if (!name) return { ...VARIANT_IDENTITY };
  const known = VARIANTS[name];
  if (known) return { ...VARIANT_IDENTITY, ...known };
  let h = 2166136261;
  for (let i = 0; i < name.length; i++)
    h = ((h ^ name.charCodeAt(i)) * 16777619) >>> 0;
  const u = (shift: number) => ((h >> shift) & 255) / 255; // 0..1
  return { hueShift: (u(0) - .5) * 28, valMul: .92 + u(8) * .14,
    satMul: .92 + u(16) * .16, bulkMul: .85 + u(4) * .5,
    armMul: .87 + u(12) * .26, counterMul: .9 + u(20) * .2,
    leanMul: .9 + u(6) * .25, cadenceMul: .984 + u(14) * .032,
    heightMul: .97 + u(10) * .06,
    skinMul: .9 + u(18) * .16, hairGrey: u(22) * .5,
    clothWear: u(26), pattern: Math.floor(u(2) * 4) % 4 };
}

// Drive80 laneG: measured bind-pose crown per cast GLB (POSITION
// maxY parsed from the shipped files: dadi 1.552, woman 1.627,
// shopkeeper 1.687, postman 1.711, farmer 1.748; hero 1.72).
// Dialogue framing used a flat crown 1.72 / eye 1.58 for every
// non-Dadi NPC, aiming the two-shot 9.3cm over Sunita's head and
// under Balwan's. Crown/eye now follow the person (eye = crown
// -.14, the old 1.72/1.58 offset). Dadi keeps her seated
// constants in main (eye 1.28); npcCrownHeight('Dadi Phoolwati')
// is her standing bind height, not the seated read.
const CAST_CROWN_M: Record<string, number> = {
  'Ramesh': 1.711, 'Sunita': 1.627, 'Amro': 1.627, 'Kamla': 1.627,
  'Rajbala': 1.627, 'Tau Ramphal': 1.748, 'Balwan': 1.748,
  'Driver': 1.748, 'Seth Banwari': 1.687, 'Dadi Phoolwati': 1.552,
};
export function npcCrownHeight(name: string): number {
  return (CAST_CROWN_M[name] ?? 1.70) * npcVariant(name).heightMul;
}
export const npcEyeHeight = (name: string): number =>
  npcCrownHeight(name) - .14;

/** Drive61 spine lean (rad, + = top forward; FK sign: spine_01
 *  premultiply X+ moves Head +Z = facing, npc-woman/farmer).
 *  main.ts already pitches the whole group min(.07, gsp*.03)
 *  while walking, so this is only the missing spine component,
 *  smaller than heroLean to avoid double-lean: stroll .88 ->
 *  .015 spine + .026 group = 2.3deg total, dodge 1.7 -> .023 +
 *  .051 = 4.2deg. Loaded carriers lean less through the spine
 *  (bundle on head/shoulder, group pitch already carries it).
 *  Pace-gated like the counter pose; caller ramps by (1-idleW). */
export function npcLean(speed: number, gaitRate: number,
    carry: boolean, leanMul = 1): number {
  const base = Math.min(.024, .006 + .010 * Math.max(0, speed));
  return base * (carry ? .55 : 1) * npcGaitPace(gaitRate) *
    Math.max(.7, Math.min(1.3, leanMul));
}

/** Drive61 turn bank (rad, spine Z; FK sign: spine_01 Z+ moves
 *  Head -X = character's right, and group yawRate>0 is a right
 *  turn, so +yawRate banks right = into the turn). NPCs turned
 *  upright through corner-rounded steering. Lateral-accel
 *  scaled like hero bankFor but capped .06 (stroll pace, no
 *  sprint): stroll corner 1 rad/s -> .018, dodge turn capped
 *  .06 = 3.4deg. Caller smooths yawRate (tau ~.18s) so the
 *  dt*16 facing lerp cannot snap the spine, and ramps (1-idleW). */
export function npcBank(yawRate: number, speed: number,
    carry: boolean): number {
  const eff = Math.min(Math.abs(speed), NPC_DODGE_SPEED);
  const bank = Math.max(-.06, Math.min(.06, yawRate * eff * .02));
  return bank * (carry ? .6 : 1);
}

// Drive61 duck-walk fix, ported from Drive58 hero laws with
// NPC-rig bands measured by FK probe of the shipped GLBs
// (personMesh, Walk_Loop rate .95, woman+farmer): swing toe
// pitch mean -74/-73deg (ball vector (0,-.132,-.028): toe
// pointed down AND back, same ballet point as the hero's
// -77deg), stance ankle X +-108/+-117mm (216-234mm step
// width — human + kurta allowance, NO stance narrowing: the
// hero's 383mm waddle is not present here), swing toe X mean
// ~0 (no yaw splay to fix, hip-yaw skipped). Ankle height:
// stance mostly <.12m, toe-off .12-.16 (pitch -51..-65),
// full swing >.16 (pitch -65..-83, max ankle .29-.31).
// Walk_Carry_Loop is the same legs lower: ankle max .20,
// swing pitch -74 at ankle .16-.20. Signs FK-verified on
// npc-woman Idle (premultiply): foot X- = dorsiflex (toe up),
// thigh X- = hip flexion (knee forward), calf X+ = knee
// flexion — same signs as the hero laws.
const smooth01 = (x: number, a: number, b: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** Swing gate from ankle height (m): none in stance/push-off
 *  (<.13), full in swing (>.19; carry swing peaks ~.20, so
 *  loaded legs still get most of the correction). */
export function npcSwingGate(ankleH: number): number {
  return smooth01(ankleH, .13, .19);
}
/** Swing-foot dorsiflexion (rad, foot X offset). toePitch is
 *  SIGNED atan2(ballY-ankleY, ballZ-ankleZ) in group space
 *  (forward +Z): baked swing toe sits down-and-BACK at signed
 *  ~-102deg, past vertical, so the hero's hypot-pitch law
 *  would rotate it through straight-down and read worse
 *  (FK-verified: foot X- .45 took hypot pitch -67 -> -85
 *  while signed pitch improved -102 -> -76). RotX(theta)
 *  shifts signed pitch by -theta, so theta = pitch - target
 *  (-37deg human swing pitch, hero walk target), capped
 *  -1.0 rad: the ballet point needs ~65deg of correction to
 *  bring the toe forward/level, more than the hero's .62 cap
 *  (his toe was down-forward already). Swing-gated: stance
 *  sole and toe-off push-off untouched, ankle XZ does not
 *  move, so stride-match/slide are unchanged. */
export function npcFootDorsiflex(toePitch: number, ankleH: number,
    gaitRate: number): number {
  const theta = Math.max(-1.0, Math.min(0, toePitch + .65));
  return theta * npcSwingGate(ankleH) * npcGaitPace(gaitRate);
}
/** Knee drive (thigh X- hip flexion + calf X+ knee flexion)
 *  for the swing leg, smaller than the hero walk law
 *  (-.08/+.14): NPC stroll under a kurta/salwar. Thigh drive
 *  gates on the ankle travelling from behind the pelvis
 *  (zrel -.41..+.26 measured) to just ahead, fading before
 *  foot strike so the plant point stays the clip's own;
 *  shin flex gates on the ankle still trailing, lifting the
 *  foot through early swing. Forward only (rate>0). */
export function npcKneeDrive(ankleH: number, ankleZrel: number,
    gaitRate: number): { thigh: number; shin: number } {
  const pace = gaitRate < 0 ? 0 : npcGaitPace(gaitRate);
  const air = smooth01(ankleH, .14, .20);
  const drive = air * smooth01(ankleZrel, -.45, -.12) *
    (1 - smooth01(ankleZrel, .12, .28));
  const trail = air * (1 - smooth01(ankleZrel, -.05, .15));
  return { thigh: -.05 * drive * pace, shin: .10 * trail * pace };
}
