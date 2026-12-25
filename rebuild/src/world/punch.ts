// punch.ts — Drive79 laneP: on-foot punches with human flow.
// Pure logic, no THREE/DOM (heroActions.ts pattern): main.ts owns
// input/targets/root motion, assets.ts owns bones; this file owns
// the combo state machine, pose curves, stamina and NPC reaction
// numbers so they are unit-tested headless.
//
// Why procedural: hero.glb carries only Idle/Walk/Run clips (no
// punch clip exists in the shipped cast), NPC GLBs likewise. A
// punch is therefore a bone-offset layer over Idle_Loop, same
// discipline as heroLife talk/crouch (boneRot + undoOffsets in
// assets.ts, clock-spin invariant). HONEST CEILING: this can read
// as a believable village brawl — weight transfer, hip-before-
// shoulder sequencing, guard, planted feet — it cannot read as
// mocap. No finger bones (fist is palm placement), no facial
// reaction, no cloth-muscle secondary beyond the existing cloth
// springs, feet are planted by root-motion design not foot IK
// targets. A Mixamo/CMU punch clip retarget would beat this and
// should replace the pose layer if one is ever licensed in; the
// FSM/stamina/reaction numbers below would carry over unchanged.
//
// Human-flow rules encoded here (the anti-robot list):
//  1. Kinetic chain: pelvis yaws first, shoulders lag ~35ms,
//     arm extends last; head counter-yaws so eyes stay on target.
//  2. Anticipation is small and opposite (counter-rotate + dip),
//     strike is explosive ease-out, retract is slower than strike
//     and returns to GUARD, never to a hanging arm.
//  3. Weight transfers rear->lead foot through the strike
//     (pelvisShift), knees soften, pelvis drops; the non-punching
//     hand stays glued to the chin, elbow down.
//  4. Footwork: a short step-in during windup/strike (root
//     velocity profile integrating to stepM), then PLANTED in
//     recovery — no sliding while the arm retracts. A whiff
//     overextends: longer recovery + a small stumble-step back.
//     A landed punch cancels into the next combo hit sooner.
//  5. Combo is jab -> cross -> hook -> body, each with its own
//     timing/power/reach; inputs buffer 0.22s and only cancel
//     after the cancel point, so mashing cannot machine-gun and
//     a late press still flows. Combo window 0.55s after a hit
//     ends; letting it lapse resets to jab (guard bounce between).
//  6. Stamina: every punch costs, regen only after a delay, low
//     stamina = slower, weaker, guard droops. Exhausted presses
//     are refused with an event (caller teaches, no silent eat).

export type PunchKind = 'jab' | 'cross' | 'hook' | 'body';
export const COMBO: readonly PunchKind[] =
  ['jab', 'cross', 'hook', 'body'] as const;

export interface PunchSpec {
  kind: PunchKind;
  side: 'L' | 'R';        // punching hand (orthodox: lead = left)
  durS: number;           // full cycle at fresh stamina
  contactS: number;       // fist reaches full extension / hit test
  cancelS: number;        // buffered next punch may start here
  stamina: number;        // cost 0..100 pool
  reachM: number;         // centre dist: FK fist ~.60 + step + r.3
                          // (Drive81: was 1.35-1.60, hit ~.6m past fist)
  arcCos: number;         // min facing dot to connect
  power: number;          // 1 = solid cross
  stepM: number;          // step-in distance over windup+strike
  hipYaw: number;         // rad at contact; hero +Z fwd, +X left:
                          // left-side-forward = negative Y yaw
  shoulderYaw: number;    // rad at contact (lags hip, larger)
  lean: number;           // spine pitch rad at contact (+ fwd)
  dropM: number;          // pelvis drop at contact
  shiftM: number;         // pelvis lateral shift at contact
                          // (+ toward lead/left foot)
  guardDrop: number;      // how far the OTHER hand may sag (0=chin)
}
export const PUNCHES: Record<PunchKind, PunchSpec> = {
  // Jab: fast, short, mostly arm+shoulder, small step, sets range.
  jab: { kind: 'jab', side: 'L', durS: .36, contactS: .13,
    cancelS: .20, stamina: 7, reachM: 1.05, arcCos: .55,
    power: .55, stepM: .16, hipYaw: -.16, shoulderYaw: -.30,
    lean: .06, dropM: .015, shiftM: .030, guardDrop: 0 },
  // Cross: rear hand, full hip rotation, weight onto lead foot,
  // rear heel pivots (knee/heel channels in pose).
  cross: { kind: 'cross', side: 'R', durS: .44, contactS: .17,
    cancelS: .26, stamina: 10, reachM: 1.10, arcCos: .60,
    power: .85, stepM: .24, hipYaw: .34, shoulderYaw: .52,
    lean: .10, dropM: .025, shiftM: .055, guardDrop: .05 },
  // Hook: lead hand arcs in, elbow bent at contact, torso unwinds
  // the other way, lateral weight shift, shorter reach, wider arc.
  hook: { kind: 'hook', side: 'L', durS: .48, contactS: .20,
    cancelS: .30, stamina: 12, reachM: .95, arcCos: .35,
    power: 1.0, stepM: .12, hipYaw: -.42, shoulderYaw: -.62,
    lean: .08, dropM: .035, shiftM: .045, guardDrop: .08 },
  // Body: rear hand digs low, deep dip + lean, finisher; longest
  // recovery, the one you feel in your legs afterwards.
  body: { kind: 'body', side: 'R', durS: .54, contactS: .22,
    cancelS: .38, stamina: 14, reachM: 1.00, arcCos: .50,
    power: 1.15, stepM: .20, hipYaw: .40, shoulderYaw: .58,
    lean: .24, dropM: .075, shiftM: .060, guardDrop: .10 },
};

export const STAMINA = {
  max: 100,
  regenPerS: 15,          // after regenDelayS with no punch
  regenDelayS: .75,
  exhaustedBelow: 14,     // press refused under this (event fired)
  tiredBelow: 35,         // slow/weak/droopy under this
  tiredSpeed: .80,        // punch clock scale when tired
  tiredPower: .72,
  bufferS: .22,           // input buffer
  comboWindowS: .55,      // after a punch ends, next keeps combo
  whiffRecover: 1.22,     // recovery stretch on a miss
  hitRecover: .84,        // recovery shrink on a connect
  guardHoldS: 1.1,        // guard stays up this long after combo
  blendS: .11,           // Drive87 pose carryover (see startPunch)
} as const;

export interface PunchState {
  active: PunchKind | null;
  idx: number;            // combo index of active / next punch
  t: number;              // seconds into active punch (scaled clock)
  buffer: number;         // buffered press seconds left
  comboWindow: number;    // seconds left to continue the combo
  guardT: number;         // seconds guard remains up (idle)
  stamina: number;
  sincePunch: number;     // for regen delay
  contactFired: boolean;
  contactHit: boolean | null; // caller sets via registerContact
  speed: number;          // clock scale locked at punch start
  powerScale: number;     // locked at punch start
  // Drive87: rendered pose at the instant this punch started
  // (or ended — tired guard droop snapped weight 1 -> .55 in
  // one frame at punch end), blended out over STAMINA.blendS
  // of real time (blendT, advanced in stepPunch). Null = no
  // carryover (fresh/frozen/hand-built states pose raw).
  blendFrom: PunchPose | null;
  blendT: number;
  exhaustedFlash: number; // HUD/teach timer after a refused press
}
export const createPunch = (): PunchState => ({
  active: null, idx: 0, t: 0, buffer: 0, comboWindow: 0, guardT: 0,
  stamina: STAMINA.max, sincePunch: 99, contactFired: false,
  contactHit: null, speed: 1, powerScale: 1, exhaustedFlash: 0,
  blendFrom: null, blendT: 0,
});
export const punchBusy = (s: PunchState): boolean => s.active !== null;
export const punchTired = (s: PunchState): boolean =>
  s.stamina < STAMINA.tiredBelow;

/** Punch button pressed (edge). Buffers during a punch; starts
 *  immediately when idle and legal. Returns what happened so the
 *  caller can teach/refuse honestly instead of eating the press. */
export function pressPunch(s: PunchState, canPunch: boolean):
  'started' | 'buffered' | 'exhausted' | 'refused' {
  if (!canPunch) return 'refused';
  if (s.active) { s.buffer = STAMINA.bufferS; return 'buffered'; }
  if (s.stamina < STAMINA.exhaustedBelow) {
    s.exhaustedFlash = .9; return 'exhausted';
  }
  startPunch(s);
  return 'started';
}
function startPunch(s: PunchState, keepCombo = false): void {
  // Drive87 pose carryover: snapshot the CURRENT rendered pose
  // (idle guard-down, guard-up, or the previous punch mid-cancel
  // at 75-94% extension) before any state changes, then blend
  // from it in punchPose. Without this a combo cancel teleported
  // the fist from near-full extension to guard in one frame
  // (measured 2.25 rad arm-flex delta at 60Hz) and a first punch
  // snapped weight 0->1 / arms hanging->guard instantly — the
  // robotic pop in Ratin's punch flow. Snapshot bounce phase is
  // timeS=0 (<=.06 rad guard-lift error, inside the blend).
  s.blendFrom = punchPose(s, 0); s.blendT = 0;
  if (!keepCombo && s.comboWindow <= 0) s.idx = 0;      // lapsed: back to jab
  const spec = PUNCHES[COMBO[s.idx]];
  s.active = spec.kind; s.t = 0;
  s.contactFired = false; s.contactHit = null;
  s.buffer = 0; s.comboWindow = 0; s.sincePunch = 0;
  const tired = punchTired(s);
  s.speed = tired ? STAMINA.tiredSpeed : 1;
  s.powerScale = tired ? STAMINA.tiredPower : 1;
  s.stamina = Math.max(0, s.stamina - spec.stamina);
  s.guardT = STAMINA.guardHoldS;
}
/** Caller hit-test result at the contact event. A connect lets
 *  the combo flow (shorter recovery); a whiff overextends. */
export function registerContact(s: PunchState, hit: boolean): void {
  if (s.active && s.contactHit === null) s.contactHit = hit;
}
export interface PunchEvent {
  started: PunchKind | null;   // combo cancel started this step
  contact: PunchKind | null;   // hit-test moment (once per punch)
  ended: PunchKind | null;
  whiffed: boolean;            // ended with no connect
}
/** Advance. dt real seconds; the punch clock scales by stamina
 *  speed locked at start (no mid-punch tempo jump). */
export function stepPunch(s: PunchState, dt: number): PunchEvent {
  const ev: PunchEvent = { started: null, contact: null,
    ended: null, whiffed: false };
  if (!(dt > 0)) return ev;
  s.sincePunch += dt;
  if (s.blendFrom) { // Drive87 carryover clock (real seconds)
    s.blendT += dt;
    if (s.blendT >= STAMINA.blendS) s.blendFrom = null;
  }
  s.exhaustedFlash = Math.max(0, s.exhaustedFlash - dt);
  if (!s.active) {
    s.comboWindow = Math.max(0, s.comboWindow - dt);
    if (s.comboWindow === 0) s.idx = 0;
    s.guardT = Math.max(0, s.guardT - dt);
    if (s.sincePunch > STAMINA.regenDelayS)
      s.stamina = Math.min(STAMINA.max,
        s.stamina + STAMINA.regenPerS * dt);
    return ev;
  }
  const spec = PUNCHES[s.active];
  const prev = s.t;
  s.t += dt * s.speed;
  s.buffer = Math.max(0, s.buffer - dt * s.speed);
  if (!s.contactFired && prev < spec.contactS
      && s.t >= spec.contactS) {
    s.contactFired = true; ev.contact = spec.kind;
  }
  // Recovery length depends on connect/whiff once known; before
  // the caller answers (same frame) assume neutral.
  const recover = s.contactHit === true ? STAMINA.hitRecover
    : s.contactHit === false ? STAMINA.whiffRecover : 1;
  const dur = spec.contactS
    + (spec.durS - spec.contactS) * recover;
  const cancelAt = spec.contactS
    + (spec.cancelS - spec.contactS) * recover;
  // Buffered combo cancel: only after cancel point, only if the
  // next punch is affordable (else the press dies honestly and
  // the guard stays up — no free exhausted combo).
  if (s.buffer > 0 && s.t >= cancelAt && s.idx < COMBO.length - 1) {
    const next = PUNCHES[COMBO[s.idx + 1]];
    if (s.stamina >= STAMINA.exhaustedBelow
        || s.stamina >= next.stamina) {
      s.idx++; startPunch(s, true); ev.started = s.active;
      return ev;
    }
    s.buffer = 0; s.exhaustedFlash = .9;
  }
  if (s.t >= dur) {
    ev.ended = spec.kind;
    ev.whiffed = s.contactHit !== true;
    // Drive87: snapshot end pose before clearing active so the
    // idle guard (tired droop cap .55) blends in, not snaps.
    s.blendFrom = punchPose(s, 0); s.blendT = 0;
    s.active = null; s.t = 0;
    s.idx = s.idx >= COMBO.length - 1 ? 0 : s.idx + 1;
    s.comboWindow = STAMINA.comboWindowS;
    s.guardT = STAMINA.guardHoldS;
    // A press buffered late in recovery still flows if legal.
    if (s.buffer > 0 && s.stamina >= STAMINA.exhaustedBelow) {
      startPunch(s, true); ev.started = s.active;
    } else s.buffer = 0;
  }
  return ev;
}
/** Drain stamina from outside (sprint sharing the pool, if the
 *  caller ever wires it). Clamped, never negative. */
export function drainStamina(s: PunchState, amount: number): void {
  s.stamina = Math.max(0, Math.min(STAMINA.max,
    s.stamina - Math.max(0, amount || 0)));
  if (amount > 0) s.sincePunch = Math.min(s.sincePunch, .2);
}

// ---- Pose ------------------------------------------------------------
// Channels assets.ts maps onto Mixamo bones. Arm lift = upperarm
// forward swing rad (0 hanging, ~1.5 horizontal forward), flex =
// elbow bend rad (0 straight, ~2.05 fist at chin in guard),
// pronate = forearm twist rad, abduct = arm out from ribs rad.
export interface ArmPose { lift: number; flex: number;
  pronate: number; abduct: number }
export interface PunchPose {
  weight: number;         // 0..1 layer weight (guard in/out)
  guardW: number;         // 0..1 hands-up amount
  armL: ArmPose; armR: ArmPose;
  hipYaw: number; shoulderYaw: number; headYaw: number;
  spinePitch: number; spineRoll: number;
  pelvisDropM: number; pelvisShiftM: number;
  kneeLead: number; kneeRear: number;  // extra bend rad
  heelRear: number;       // 0..1 rear heel pivot lift (cross/body)
  stepVelMps: number;     // root forward velocity (footwork)
  latVelMps: number;      // root lateral velocity (+ = lead side)
  bounce: number;         // guard bounce phase amount 0..1
}
// Drive81 lane07 FK on hero.glb: old GUARD (.72/2.02/.16) put
// fists at sternum (0.43m below Head joint, elbows flared x.32
// chicken-wing) — lift 1.5 is NOT horizontal on this rig.
// 1.25/2.45/-.05: fists 0.25 below Head, dz .12, elbows x.26
// tucked. Chin-tight guard is unreachable via this flex axis
// (forearm folds down-in); this is the honest ceiling w/o IK.
const GUARD: ArmPose = { lift: 1.25, flex: 2.45, pronate: .25,
  abduct: -.05 };
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const easeInOut = (x: number) => {
  const t = clamp01(x); return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerpArm = (a: ArmPose, b: ArmPose, t: number): ArmPose => ({
  lift: lerp(a.lift, b.lift, t), flex: lerp(a.flex, b.flex, t),
  pronate: lerp(a.pronate, b.pronate, t),
  abduct: lerp(a.abduct, b.abduct, t),
});
/** Strike extension 0..1 for a punch at time t: small negative
 *  anticipation, explosive rise to contact, brief settle with a
 *  touch of overshoot decay, slower retract to guard. Exported
 *  for tests (monotone rise, retract slower than strike). */
export function extensionAt(spec: PunchSpec, t: number,
  recover = 1): number {
  // Drive87: windup .45 -> .25 of contact time and the strike
  // easeOut-cubic -> smootherstep. Cubic front-loaded so hard
  // that a jab went 0 -> 55% extension in ONE 60Hz frame
  // (max rate 41/s at the windup boundary, fist teleporting
  // out of the anticipation dip). Smootherstep is a velocity
  // bell (zero at launch and at contact, peak mid-strike,
  // first frame ~5% jab) — a fist that accelerates like a
  // human arm — and the shorter windup keeps extension ~.99
  // at the contact hit-test despite the gentler launch.
  const windup = spec.contactS * .25;
  // Drive90: anticipation was -.08*sin(pi t/windup): extension
  // velocity jumped 0 -> -7.7/s (jab) at t=0 and +7.7 -> 0 at
  // the windup/strike boundary, and the full 8% pull-back
  // landed inside one 60Hz frame. sin^2 keeps depth/timing,
  // velocity zero at both ends (peak mid-windup, same 7.7/s).
  if (t < windup) // anticipation: pull back ~8% + dip (pose adds)
    return -.08 * Math.sin(Math.PI * t / windup) ** 2;
  if (t < spec.contactS) {
    const x = clamp01((t - windup) / (spec.contactS - windup));
    return x * x * x * (x * (x * 6 - 15) + 10);
  }
  const dur = spec.contactS + (spec.durS - spec.contactS) * recover;
  const x = clamp01((t - spec.contactS) / Math.max(.01, dur - spec.contactS));
  // Hold/settle first 18% of recovery (fist stays out, body
  // absorbs), then ease back. Retract >> strike duration.
  // Drive89: hold settle was LINEAR (1 -> .96): extension
  // velocity jumped 0 -> -.57..-1.15/s in the contact frame
  // (smootherstep strike arrives at zero velocity) and back
  // to 0 at hold-end where easeInOut retract starts — a fist
  // hitch at the exact moment of impact, every punch.
  // Smootherstep keeps the same endpoints/timing (.96 at
  // x=.18) with zero velocity at both ends.
  if (x < .18) { const u = x / .18;
    return 1 - .04 * u * u * u * (u * (u * 6 - 15) + 10); }
  return .96 * (1 - easeInOut((x - .18) / .82));
}
/** Full pose for the current state. timeS = wall clock for the
 *  guard bounce (caller passes simT). Idle with guard down =
 *  weight 0 (layer off, idle life owns the arms). */
export function punchPose(s: PunchState, timeS: number): PunchPose {
  const raw = rawPunchPose(s, timeS);
  const from = s.blendFrom;
  if (!from || s.blendT >= STAMINA.blendS) return raw;
  // Drive87 carryover blend (startPunch snapshot): every pose
  // channel eases from the previous rendered pose; root
  // step/lat velocity is NOT blended — the new punch's footwork
  // profile owns root motion from t=0 (step-in integral and
  // planted-recovery laws unchanged).
  const k = easeInOut(s.blendT / STAMINA.blendS);
  const mix = (a: number, b: number) => lerp(a, b, k);
  const mixArm = (a: ArmPose, b: ArmPose): ArmPose => ({
    lift: mix(a.lift, b.lift), flex: mix(a.flex, b.flex),
    pronate: mix(a.pronate, b.pronate),
    abduct: mix(a.abduct, b.abduct) });
  return { weight: mix(from.weight, raw.weight),
    guardW: mix(from.guardW, raw.guardW),
    armL: mixArm(from.armL, raw.armL),
    armR: mixArm(from.armR, raw.armR),
    hipYaw: mix(from.hipYaw, raw.hipYaw),
    shoulderYaw: mix(from.shoulderYaw, raw.shoulderYaw),
    headYaw: mix(from.headYaw, raw.headYaw),
    spinePitch: mix(from.spinePitch, raw.spinePitch),
    spineRoll: mix(from.spineRoll, raw.spineRoll),
    pelvisDropM: mix(from.pelvisDropM, raw.pelvisDropM),
    pelvisShiftM: mix(from.pelvisShiftM, raw.pelvisShiftM),
    kneeLead: mix(from.kneeLead, raw.kneeLead),
    kneeRear: mix(from.kneeRear, raw.kneeRear),
    heelRear: mix(from.heelRear, raw.heelRear),
    stepVelMps: raw.stepVelMps, latVelMps: raw.latVelMps,
    bounce: mix(from.bounce, raw.bounce) };
}
function rawPunchPose(s: PunchState, timeS: number): PunchPose {
  const tired = punchTired(s);
  const guardCap = tired ? .55 : 1;   // tired guard droops
  // Drive90: |sin| cusp flipped guard-lift velocity sign in
  // one frame at every bounce zero (Drive89 residual). sin^2
  // has the same period/range, derivative zero at min/max.
  const bounce = Math.sin(timeS * 5.2) ** 2;
  if (!s.active) {
    // Drive91: guard expiry was linear — layer weight (and
    // every guard channel) velocity stepped 0 -> 2.86/s when
    // the .35s expiry window opened and dead-stopped at 0.
    // Smootherstep keeps the window/endpoints, velocity zero
    // at both ends.
    const gp = clamp01(s.guardT / .35);
    const gw = gp * gp * gp * (gp * (gp * 6 - 15) + 10)
      * guardCap * (s.guardT > 0 ? 1 : 0);
    const drop = (1 - gw) * .5 + (tired ? .18 : 0);
    const arm = (side: 'L' | 'R'): ArmPose => ({
      lift: GUARD.lift * gw + .06 * bounce * gw
        + (side === 'L' ? .05 : 0),
      flex: GUARD.flex * gw + .35 * (1 - gw),
      pronate: GUARD.pronate * gw,
      abduct: GUARD.abduct + .05 * (1 - gw),
    });
    return { weight: gw, guardW: gw, armL: arm('L'), armR: arm('R'),
      hipYaw: -.10 * gw, shoulderYaw: -.16 * gw,
      headYaw: .10 * gw, spinePitch: .07 * gw + drop * .06,
      spineRoll: .02 * gw, pelvisDropM: .030 * gw,
      pelvisShiftM: .012 * gw,
      kneeLead: .16 * gw, kneeRear: .13 * gw, heelRear: .25 * gw,
      stepVelMps: 0, latVelMps: 0, bounce: bounce * gw };
  }
  const spec = PUNCHES[s.active];
  const recover = s.contactHit === true ? STAMINA.hitRecover
    : s.contactHit === false ? STAMINA.whiffRecover : 1;
  const ext = extensionAt(spec, s.t, recover);
  const extHip = extensionAt(spec, s.t + .035, recover); // hip leads
  const extSh = extensionAt(spec, s.t - .0, recover);
  const extArm = extensionAt(spec, Math.max(0, s.t - .008), recover); // Drive87 lag .015->.008 (smootherstep launch)
  const windup = spec.contactS * .25; // Drive87: matches extensionAt
  const anticip = s.t < windup // Drive90 sin^2, see extensionAt
    ? Math.sin(Math.PI * s.t / windup) ** 2 : 0;
  // Punching arm target at full extension per kind. Hook stays
  // bent and swings across (abduct up, pronate down); body digs
  // low (lift smaller, lean/drop carry it).
  // Drive81 lane07 FK contact (rel Head joint): jab/cross old
  // lift 1.50 landed chest-high (dy -.24); 1.82 -> dy -.08,
  // dz .60, elbow 160-163deg. Hook old dy -.29/elbow 127deg
  // read straight; 1.65/1.45/.45 -> dy -.18, elbow 105deg,
  // fist arcs past centre (dx -.15). Body 1.30 -> dy -.42
  // (solar plexus, was hip-height -.53).
  const strike: ArmPose = spec.kind === 'hook'
    ? { lift: 1.65, flex: 1.45, pronate: -.15, abduct: .45 }
    : spec.kind === 'body'
      ? { lift: 1.30, flex: .28, pronate: .85, abduct: .20 }
      : { lift: 1.82, flex: .10, pronate: .95, abduct: .12 };
  const punchArm = lerpArm(GUARD, strike, clamp01(extArm));
  if (extArm < 0) { // anticipation pull-back
    punchArm.lift += extArm * .5; punchArm.flex -= extArm * .6;
  }
  // Guard hand: glued to chin, tiny counter-pump opposite the
  // strike, sags only as spec/tiredness allow.
  const guardArm: ArmPose = {
    lift: GUARD.lift - spec.guardDrop * clamp01(ext)
      - (tired ? .14 : 0) + .03 * bounce,
    flex: GUARD.flex - spec.guardDrop * .8 * clamp01(ext)
      - (tired ? .25 : 0),
    pronate: GUARD.pronate, abduct: GUARD.abduct + .04 * clamp01(ext),
  };
  const lead = spec.side === 'L';
  // Footwork velocity: bell over windup+strike integrating to
  // ~stepM, zero in recovery (planted). Whiff: small backward
  // stumble step late in recovery. Hook steps slightly lateral.
  let stepVel = 0, latVel = 0;
  if (s.t < spec.contactS) {
    // Drive90: step bell was 1.5*sin(pi*min(1,1.15x)): it
    // integrated to only 83% of stepM (foot landed 17% short
    // of spec every punch), ended at 87% of contact time, and
    // its acceleration jumped at t=0. 30x^2(1-x)^2 (derivative
    // of smootherstep) integrates to exactly stepM, velocity
    // AND acceleration zero at launch and at contact — the
    // lead foot plants as the fist lands. Peak 1.875x mean
    // (was 1.5x), same step distance/timing.
    const x = clamp01(s.t / spec.contactS);
    stepVel = spec.stepM / spec.contactS * 30 * x * x
      * (1 - x) * (1 - x) * s.speed;
    if (spec.kind === 'hook') latVel = stepVel * .45;
  } else if (s.contactHit === false) {
    const dur = spec.contactS
      + (spec.durS - spec.contactS) * recover;
    const x = clamp01((s.t - spec.contactS)
      / Math.max(.01, dur - spec.contactS));
    // Drive90 sin^2 stumble: same peak, zero velocity slope
    // at contact/end (was sin cusp); distance 21% shorter.
    stepVel = -.35 * Math.sin(Math.PI * x) ** 2 * s.speed;
  }
  const hipYaw = lerp(-.10, spec.hipYaw, clamp01(extHip))
    - anticip * .05 * Math.sign(spec.hipYaw || 1);
  const shoulderYaw = lerp(-.16, spec.shoulderYaw, clamp01(extSh))
    - anticip * .07 * Math.sign(spec.shoulderYaw || 1);
  return {
    weight: 1, guardW: 1,
    armL: lead ? punchArm : guardArm,
    armR: lead ? guardArm : punchArm,
    hipYaw, shoulderYaw,
    headYaw: -shoulderYaw * .55,       // eyes stay on target
    spinePitch: lerp(.07, spec.lean, clamp01(ext))
      + anticip * .03,
    spineRoll: (lead ? -.05 : .05) * clamp01(ext),
    pelvisDropM: lerp(.030, .030 + spec.dropM, clamp01(extHip))
      + anticip * .012,
    pelvisShiftM: lerp(.012, spec.shiftM, clamp01(extHip))
      - anticip * .014,                 // load rear, transfer lead
    kneeLead: .16 + .22 * clamp01(extHip),
    kneeRear: .13 + (lead ? .05 : .18) * clamp01(extHip),
    heelRear: lead ? .25 : .25 + .75 * clamp01(extHip),
    stepVelMps: stepVel, latVelMps: latVel,
    bounce: bounce * (1 - clamp01(ext)),
  };
}

// ---- Target + NPC reaction ------------------------------------------
export interface PunchCandidate {
  id: string; distM: number; facingDot: number; losClear: boolean;
}
/** Nearest connectable target for this punch, or null (whiff).
 *  Reach includes target body radius via caller distM = centre
 *  distance; arc widens for the hook, tightens for the cross. */
export function pickPunchTarget(spec: PunchSpec,
  cands: readonly PunchCandidate[]): PunchCandidate | null {
  let best: PunchCandidate | null = null;
  for (const c of cands) {
    if (!c.losClear || c.distM > spec.reachM) continue;
    if (c.facingDot < spec.arcCos && c.distM > .75) continue;
    if (!best || c.distM < best.distM) best = c;
  }
  return best;
}
export interface HitReaction {
  impulseMps: number;     // knockback speed along punch dir
  staggerS: number;
  headSnap: number;       // rad, peak
  torsoPitch: number;     // rad backward peak
  armFlail: number;       // 0..1
  composureLoss: number;
  composureAfter: number;
  down: boolean;          // composure spent: sits/falls, gets up
  flee: boolean;          // hurt enough to run/scold from range
  hitStopS: number;       // brief freeze for weight (caller scales)
}
/** Reaction numbers. composure 0..100 per NPC (caller stores);
 *  facingDot = punch dir . NPC facing (1 = hit square in front,
 *  -1 = sucker punch from behind: worse). Elder/seated callers
 *  pass scale < 1 — laneP never knocks Dadi off her charpai. */
export function hitReaction(spec: PunchSpec, powerScale: number,
  composure: number, facingDot: number, scale = 1): HitReaction {
  const power = spec.power * Math.max(.3, Math.min(1.2, powerScale));
  const sucker = facingDot < -.2 ? 1.3 : facingDot > .6 ? .9 : 1;
  const loss = (spec.kind === 'jab' ? 11 : spec.kind === 'cross'
    ? 19 : spec.kind === 'hook' ? 25 : 29) * power * sucker * scale;
  const after = Math.max(0, composure - loss);
  const down = after <= 0 && scale >= 1;
  return {
    impulseMps: (1.1 + 1.9 * power) * sucker * Math.pow(scale, 1.4),
    staggerS: Math.min(2.2, .55 + .75 * power * sucker) * scale,
    headSnap: Math.min(.62, .30 * power * sucker) * scale,
    torsoPitch: Math.min(.38, .20 * power * sucker) * scale,
    armFlail: Math.min(1, .45 + .5 * power) * scale,
    composureLoss: loss, composureAfter: after,
    down, flee: !down && after < 38 && scale >= 1,
    hitStopS: .028 + .035 * power,
  };
}
export interface HitReactPose {
  weight: number; headPitch: number; headYaw: number;
  spinePitch: number; spineRoll: number;
  armLift: number; armFlex: number; // both arms flail/guard
  pelvisDropM: number;
}
/** Reaction pose at t seconds after contact, magnitude 0..~1.3,
 *  side = direction head snaps (+1/-1). Spring decay: snap back,
 *  overshoot forward, settle into a guarded hunch — not a sine
 *  wobble and not a statue lean. Duration ~0.9s. */
export function hitReactPose(t: number, mag: number,
  side: number): HitReactPose {
  const m = Math.max(0, Math.min(1.3, mag));
  if (!(t >= 0) || t > .95 || m === 0)
    return { weight: 0, headPitch: 0, headYaw: 0, spinePitch: 0,
      spineRoll: 0, armLift: 0, armFlex: 0, pelvisDropM: 0 };
  const snap = Math.exp(-t * 5.5) * Math.cos(t * 11);
  // Drive91: rise was linear — head-pitch velocity stepped
  // 0 -> -7.0 rad/s in the contact frame (NPC head teleport-
  // starts its snap). Smootherstep: same 70ms to full snap,
  // velocity zero at contact and at full rise.
  const rp = clamp01(t / .07);
  const rise = rp * rp * rp * (rp * (rp * 6 - 15) + 10);
  const guard = easeInOut(clamp01((t - .25) / .45)); // hands come up
  const fade = 1 - easeInOut(clamp01((t - .75) / .2));
  return {
    weight: fade,
    headPitch: -.55 * m * snap * rise + .16 * m * guard,
    headYaw: .45 * m * side * snap * rise,
    spinePitch: -.30 * m * snap * rise + .20 * m * guard,
    spineRoll: .14 * m * side * snap * rise,
    armLift: (.85 * rise * (1 - guard * .35)) * m,
    armFlex: (0.5 * rise + 1.15 * guard) * m,
    pelvisDropM: .045 * m * guard + .02 * m * rise,
  };
}
