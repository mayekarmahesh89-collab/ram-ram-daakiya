// Drive37 X01 — canal extraction teaching. Drive37 physics (seal
// break + tread bite + low-range) made canal-centre extraction
// possible, but (for truck) only via a skilled 3-point turn the
// game never taught: V01 verifier measured plain rocking (the old
// stall.ts bogged prompt, "aage-peeche karo") taking 63-106 s /
// timing out at 140 s for truck, while the 3-point + diagonal
// exit extracts pickup/tractor/truck in ~26-34 s. The original
// header claimed straight up the bank (43-59% profile) was
// grade-impossible for every heavy class — Drive44 w06's escape
// matrix disproved that as a law: from a canal-centre stop,
// pickup and tractor DO climb straight out at full throttle
// (~16 s / ~13 s total, crank + own ruts; pinned in gate0).
// Drive58 w06 harsh-torque claw: truck straight now also
// climbs, but only after ~18 s of sustained full race
// (total ~25 s; before, stuck at 70 s) — diagonal (~33 s
// total incl. turn, attempt far shorter) stays the taught
// first move for truck. Wording is per-vehicle (ctx.id):
// pickup/tractor straight-first, hedged ("chadh sakti hai,
// pakka nahi"); truck diagonal-first, straight named as the
// slow harsh fallback, never "nahi chadhegi".
// Worse, the bogged prompt rarely even fires in the canal (sinkage
// relief keeps stall state 'running' through most of the builder
// probe), and say() toasts vanish in 4 s — too short to learn a
// manoeuvre. So this pure director (brakeTeach/pedalTeach pattern)
// owns WHEN the lesson shows and WHAT it says, as a persistent
// prompt-stack line, staged: turn first, diagonal exit once the
// nose is along the canal. It never touches physics.
//
// Taught inputs are the REAL digital keys, probe-verified
// (X01 probe-taught.log): full-throttle W+A forward leg / S+D
// reverse leg (steer +1 = A/left, -1 = D/right in main.ts; both
// legs yaw the nose the same way), flip each leg after ~1 m of
// travel or when she stops moving, then hold W keeping the nose
// diagonal up the bank. All three heavy classes extracted in
// 19-28 s at thr=+-1, both mirror directions, even with a 0.4 s
// human flip reaction — so the line must NOT say "halki race"
// for the legs. Light classes (cycle/scooter/auto) stay drowned
// by contract; teaching them this would be a false promise, so
// they keep the stall.ts push/tow prompt and never see this line.
import { LOOP, FORD_X, CULVERT_X } from '../world/height.ts';

export const CANAL_TEACH = {
  depthMinM: .35,     // canal centre .65; ford .22 never triggers
  offMaxM: 3.4,       // canal mud band; johad (off ~40) excluded
  slowKmh: 7,         // momentum crossing (15-30 km/h) stays quiet
  dwellS: 1.2,        // stopped/slow in deep water, not a splash
  exitAngleDeg: 28,   // heading this close to canal tangent = go
  turnAngleDeg: 40,   // fell back this far = teach the turn again
  keepDirDeg: 12,     // already turned this far: keep that side
} as const;

export interface CanalTeachCtx {
  /** seated, no dialogue/entry/diary */
  driving: boolean;
  /** pickup/tractor/truck — the classes skill can extract */
  heavy: boolean;
  /** vehicle id: pickup/tractor get straight-first hedged
   *  wording; truck/unknown get diagonal-first with the slow
   *  harsh straight fallback named (Drive58 w06). */
  id?: string;
  x: number; heading: number; // rad, atan2(vx, vz) convention
  depthM: number;             // waterDepthAt centre
  mudM: number;               // mudDepthAt centre
  canalOffM: number;          // signed canalOff(x, z)
  speedKmh: number;           // signed forward
  coarse: boolean;
  forwardLabel: string; backLabel: string;
  leftLabel: string; rightLabel: string;
}

const wrapPi = (a: number) =>
  ((a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;

/** Heading along the canal centreline at station x (either way
 *  along it is the same line; angleToTangentDeg folds the sign). */
export function canalTangentHeading(x: number): number {
  const slope = 3 * Math.PI / LOOP.a * Math.cos(Math.PI * x / LOOP.a);
  return Math.atan2(1, slope); // tangent vector (1, slope)
}

/** 0 = nose along the canal, 90 = nose straight at the bank. */
export function angleToTangentDeg(heading: number, x: number): number {
  const d = Math.abs(wrapPi(heading - canalTangentHeading(x)));
  return Math.min(d, Math.PI - d) * 180 / Math.PI;
}

/** Which way to keep turning: +1 = yaw+ (fwd+left / rev+right,
 *  the builder-probe direction), -1 = its mirror. A driver who
 *  already turned partway keeps that side — reversing their
 *  progress mid-lesson would un-teach the manoeuvre. Near the
 *  fall line the probe direction is the default. */
export function canalTurnDir(heading: number, x: number): 1 | -1 {
  const fall = canalTangentHeading(x) - Math.PI / 2;
  const dev = wrapPi(heading - fall) * 180 / Math.PI;
  // dev folds at +-90 (nose along canal): sign still names the
  // side they turned toward from the nearest bank heading.
  const signed = dev > 90 ? dev - 180 : dev < -90 ? dev + 180 : dev;
  return signed < -CANAL_TEACH.keepDirDeg ? -1 : 1;
}

// ---- Drive43 w07: light-class push direction ----
// Cycle/scooter/auto drowned at canal centre are push territory,
// but pushCreep rolls the gaadi along its HEADING only: nosed
// across the canal, a push drives it straight at the 59% bank,
// where (recovery.ts, true grade charged) every light class
// fails even with a helper. The old prompt just said "dhakka do
// (paani se bahar)" — direction-blind, so auto read as
// unrecoverable. Two halves fix it: pushDirectionLine teaches
// along-channel, and pushYawStep is the mechanism that makes the
// lesson true — while Q is held on a light gaadi in the channel,
// the hero shoving at its end swings the nose toward the canal
// tangent (silt/water, light classes only; main.ts gates class +
// geography + facing), after which the same push creeps it along
// the channel at grade ~0. Without the yaw the line would teach
// an action the game cannot do.
export interface PushTeachCtx {
  x: number; heading: number; // candidate vehicle, atan2(vx, vz)
  depthM: number;             // waterDepthAt candidate centre
  mudM?: number;              // mudDepthAt candidate centre
  canalOffM: number;          // signed canalOff(candidate)
  needsHelper?: boolean;      // legacy: helper/tow truth needed
  id?: string;                // cycle/scooter/auto ramp truth below
}

/** Drive46 w07: geography band where the light-class push lesson
 *  + nose-swing apply. Was depth >= .35 (the heavy-lesson gate):
 *  a momentum crossing that dies on the far shoulder stops at
 *  canalOff ~2.2-2.5, depth .18-.32, mud .08 — nosed at a ~46%
 *  bank where pushCreep is 0 for cycle solo AND scooter+helper
 *  (measured 0.00 m in 120 s, x=30), yet no lesson showed and
 *  the swing never ran; the prompt fell back to direction-blind
 *  "(paani se bahar)". The shoulder is canal silt, so gate on
 *  silt + standing water instead of centre depth: mud >= .06
 *  excludes the ford causeway (depth .22, mud .03 — driveable,
 *  no lesson), depth >= .10 excludes the dry culvert/bridge
 *  decks (mud .12 under the deck profile, depth 0).
 *  Drive47 w07b: the dry mud shoulder just above that gate
 *  (off ~2.64-3.35, depth <.10, mud .08) was left as "restart
 *  territory" — measured false for scooter/auto at x=30: push
 *  straight up the bank is 0.00 m solo AND with helper, the
 *  seated drive-up upper bound (gearAccel x torque x converter,
 *  before roll/suction/grip) is under the sampled gradeA for
 *  auto (1.59 < 2.22 m/s2) and within mud rollForce of it for
 *  scooter, and reverse is re-entering the canal (centre depth
 *  .50 after 1 m). No lesson/swing fired there either, so the
 *  prompt was direction-blind "dhakka do" at a wall. The dry
 *  clause below admits that shoulder by offset instead of
 *  depth, but only off the crossings: within the deck/ford
 *  blend widths (height.ts deckWeight/fordWeight) the profile
 *  is a driveable deck/causeway, not the canal bank, so those
 *  x-zones stay quiet. Callers without an x sample keep the
 *  Drive46 band exactly (dry clause needs the station).
 *  Shared by pushDirectionLine and main.ts's swing gate so the
 *  lesson and the mechanism cannot drift apart again. Legacy
 *  callers without a mud sample keep the old depth gate. */
export const CANAL_PUSH = {
  depthMinM: .10, mudMinM: .06, offMaxM: CANAL_TEACH.offMaxM,
  dryOffMinM: 2.55, // dry silt shoulder above the waterline
} as const;
export function inCanalPushBand(depthM: number,
    mudM: number | undefined, canalOffM: number,
    xM?: number): boolean {
  if (Math.abs(canalOffM) > CANAL_PUSH.offMaxM) return false;
  if (mudM === undefined) return depthM >= CANAL_TEACH.depthMinM;
  if (mudM < CANAL_PUSH.mudMinM) return false;
  if (depthM >= CANAL_PUSH.depthMinM) return true;
  // Dry shoulder (Drive47 w07b): silt bank above the waterline,
  // off the culvert/bridge deck and ford blend zones.
  if (xM === undefined
    || Math.abs(canalOffM) < CANAL_PUSH.dryOffMinM) return false;
  if (Math.abs(xM - CULVERT_X) <= 4.8) return false;
  if (Math.abs(Math.abs(xM) - LOOP.a) <= 8.5) return false;
  if (Math.abs(xM - FORD_X) <= 3.5) return false;
  return true;
}

/** Shallow crossings where an along-channel push can end: the
 *  culvert deck (x=2), the ford causeway, the two bridge decks.
 *  Everywhere else the channel is .65 m deep for hundreds of
 *  metres, so "push along the canal" without a destination sent
 *  players the long way (from x=30: culvert 28 m west, bridge
 *  65 m east) or past the exit entirely (Drive44 w06). */
export const CANAL_EXITS = [
  { x: -LOOP.a, name: 'pul' }, { x: FORD_X, name: 'ford' },
  { x: 2, name: 'puliya' }, { x: LOOP.a, name: 'pul' },
] as const;
export function nearestCanalExit(x: number) {
  let best = CANAL_EXITS[0] as { x: number; name: string };
  for (const e of CANAL_EXITS)
    if (Math.abs(e.x - x) < Math.abs(best.x - x)) best = e;
  return { ...best, distM: Math.abs(best.x - x),
    dir: best.x >= x ? 'purab' as const : 'paschim' as const };
}

/** Push-direction lesson for a light gaadi in the canal, or null
 *  outside it (ford .22 and johad never trigger — same geography
 *  gate as the heavy lesson). */
export function pushDirectionLine(c: PushTeachCtx): string | null {
  if (!inCanalPushBand(c.depthM, c.mudM, c.canalOffM, c.x)) return null;
  // Drive44 w06 ramp truth (pushCreep at culvert/bridge ramp
  // grade .234, silt, channel footing, pinned in recovery.test):
  // cycle solo climbs it, scooter needs the helper for the ramp
  // (solo stalls at depth ~.6, both directions), auto cannot
  // climb it even with a helper — tow is its only exit, and the
  // line must say so instead of promising a push exit.
  const help = c.id === 'auto' || (c.needsHelper && !c.id)
    ? ' — auto dhakke se puliya nahi chadhegi: tractor rassi hi niklegi'
    : c.id === 'scooter'
    ? ' — scooter akele puliya ki chadhai par rukegi: madadgaar ya tractor rassi'
    : '';
  const exit = nearestCanalExit(c.x);
  const dest = '. Sabse paas ' + exit.name + ' ' + Math.round(exit.distM)
    + 'm ' + exit.dir + ' — usi taraf dhakka, paani kam hote hi '
    + 'baith ke chalao';
  if (angleToTangentDeg(c.heading, c.x) > CANAL_TEACH.turnAngleDeg)
    return 'Naak kinare ki taraf hai — Q dabaye rakho, dhakka naak ko '
      + 'nahar ke saath ghumayega; seedha kinara mat chadhao' + help + dest;
  return 'Naak nahar ke saath hai — Q dabaye nahar ke saath-saath '
    + 'dhakka do, kinare par seedha nahi' + help + dest;
}

// ---- Drive51 w05: seated light-class stuck line ----
// The push lesson above only shows ON FOOT beside the gaadi.
// Seated at canal centre, a scooter/auto driver got exactly one
// 4 s stall toast ("dhakka ya tractor se kinare tak le jao" —
// direction-blind, and "kinare tak" implies the straight bank
// pushCreep proves impossible) with no exit key and no
// persistent prompt-stack line (CanalTeach is heavy-only,
// recoveryPrompt seated non-tractor is ''); cycle pedal-bog was
// the same shape. The vehicle truly is stuck there by contract
// (intake .35/.45 vs centre .65, pedal bog .30) — that part is
// honest physics and stays. What was missing is the player
// understanding it and knowing the realistic escape while still
// seated: get out (current exit binding), then the SAME
// along-channel push truth the on-foot line teaches (reused
// verbatim so the two can never drift). Stateless geography +
// crawl gate: a momentum crossing (>3.6 km/h) and the ford
// (mud .03, outside the push band) stay quiet; a slow entry
// into intake-deep water hears the warning before the stall.
export interface LightCanalCtx {
  driving: boolean;      // seated, no dialogue/entry/diary
  id: string;            // cycle/scooter/auto only
  x: number; heading: number;
  depthM: number; mudM: number; canalOffM: number;
  speedKmh: number;      // signed forward
  stalled: boolean;      // StallMachine state === 'stalled'
  coarse: boolean;
  exitLabel: string;     // current exit binding (touch: F)
}
/** Intake / pedal-bog depths (stall.ts WADING): at/above these
 *  a stopped light gaadi cannot drive out, by contract. */
const LIGHT_DROWN_M: Record<string, number> = {
  cycle: .30, scooter: .35, auto: .45 };
export function lightCanalStuckLine(c: LightCanalCtx): string | null {
  const drown = LIGHT_DROWN_M[c.id];
  if (!c.driving || drown === undefined) return null;
  if (Math.abs(c.speedKmh) > 3.6) return null; // still moving: quiet
  // Below drown depth with a live engine, a seated creep along
  // the channel bed can still be a real extraction — only a
  // near-stop (or an actual stall) earns the get-out lesson.
  if (c.depthM < drown && !c.stalled
    && Math.abs(c.speedKmh) > 1.8) return null;
  if (!inCanalPushBand(c.depthM, c.mudM, c.canalOffM, c.x))
    return null; // ford / culvert deck / johad: not this lesson
  const push = pushDirectionLine({ x: c.x, heading: c.heading,
    depthM: c.depthM, mudM: c.mudM, canalOffM: c.canalOffM,
    id: c.id, needsHelper: c.id === 'auto' });
  if (!push) return null;
  const out = (c.coarse ? 'Tap ' : '') + c.exitLabel + ' utro — ';
  if (c.id === 'cycle')
    return 'Cycle nahar mein phas gayi — pedal se nahi niklegi. '
      + out + 'phir dhakka:\n' + push;
  if (c.stalled && c.depthM >= drown)
    return 'Engine band — paani intake se upar hai, race se '
      + 'nahi niklegi. ' + out + 'phir dhakka:\n' + push;
  if (c.depthM >= drown)
    return 'Paani intake se upar hai — rukte hi engine band '
      + 'hoga, race se nahi niklegi. ' + out + 'phir dhakka:\n'
      + push;
  // Shoulder / dry silt bank, engine alive: straight bank is
  // still grade-impossible for light classes (Drive46/47), and
  // reverse is back into the channel — teach exit + push, do
  // not promise a drive-out. A stalled-but-escapable restart
  // (depth < intake) changes none of that geometry.
  return 'Seedha kinara race se nahi chadhegi — ' + out
    + 'phir dhakka:\n' + push;
}

/** Drive45 w06: is the nose exit-ready for a push whose creep
 *  direction is heading x creepSign (main.ts dirSign: +1 hero at
 *  rear, -1 hero at front)? Angle-to-tangent alone said "ready"
 *  even creeping AWAY from the taught nearest exit — at x=30 a
 *  rear push settled east and crept 25.7 m in 30 s toward the
 *  65 m bridge while the line said "puliya 28m paschim, usi taraf
 *  dhakka"; only a front-end hero got the taught route. Ready =
 *  within exitAngleDeg of the tangent AND creep x-direction
 *  toward nearestCanalExit. */
export function pushExitReady(heading: number, x: number,
    creepSign: number): boolean {
  if (angleToTangentDeg(heading, x) > CANAL_TEACH.exitAngleDeg)
    return false;
  const creepSin = Math.sin(heading) * (creepSign < 0 ? -1 : 1);
  return nearestCanalExit(x).dir === 'purab' ? creepSin > 0
    : creepSin < 0;
}

/** Swing heading toward a canal-tangent direction at most
 *  maxRate rad/s, never overshooting. Without creepSign: nearest
 *  tangent sense (legacy). With creepSign (Drive45 w06): the
 *  sense whose creep direction (heading x creepSign) points at
 *  the nearest shallow exit the line teaches — the swing may be
 *  the long way round (nose already along-canal the wrong way),
 *  but the push then goes where the prompt said, from either
 *  end the hero stands at. */
export function pushYawStep(heading: number, x: number, dt: number,
    maxRate: number, creepSign?: number): number {
  if (!(dt > 0) || !Number.isFinite(dt) || !(maxRate > 0)
    || !Number.isFinite(heading)) return heading;
  const tan = canalTangentHeading(x);
  let d: number;
  if (creepSign === undefined) {
    const d1 = wrapPi(tan - heading), d2 = wrapPi(tan + Math.PI - heading);
    d = Math.abs(d1) <= Math.abs(d2) ? d1 : d2;
  } else {
    // Tangent heading tan creeps east (+x); tan+PI creeps west.
    const creepTarget = nearestCanalExit(x).dir === 'purab'
      ? tan : tan + Math.PI;
    const target = creepSign < 0 ? creepTarget + Math.PI : creepTarget;
    d = wrapPi(target - heading);
  }
  const step = Math.max(-maxRate * dt, Math.min(maxRate * dt, d));
  return heading + step;
}

/** Drive44 w06: hero arcs with the swinging nose. Drive43's yaw
 *  rotated the gaadi under a stationary hero: after ~77 deg of
 *  swing the creep direction had rotated away from the hero's
 *  facing, main.ts's facing>0.2 gate closed, and holding Q as
 *  taught did nothing after ~1 m (the pushSim test omitted the
 *  hero, so it passed a route the wiring could not do). The hero
 *  has hands on the gaadi's end and hauls it around, so his
 *  offset from the centre and his heading rotate by the same
 *  delta — facing, rear position (sideK) and push direction
 *  stay true through the whole swing. */
export function pushSwingHero(
    hero: { x: number; z: number; heading: number },
    centre: { x: number; z: number }, dHeading: number) {
  if (!Number.isFinite(dHeading) || dHeading === 0) return hero;
  const cos = Math.cos(dHeading), sin = Math.sin(dHeading);
  const ox = hero.x - centre.x, oz = hero.z - centre.z;
  return { x: centre.x + ox * cos + oz * sin,
    z: centre.z - ox * sin + oz * cos,
    heading: hero.heading + dHeading };
}

/** Drive49 w07: which way a held push rolls the gaadi.
 *  End hero (|sLong| past the sideK threshold): away from his
 *  end, as before. Beside hero: the old sign-of-sLong rule made
 *  the exact-centre stance a silent dead zone — sLong >= 0
 *  flipped dirSign against a hero facing along the nose, the
 *  facing>0.2 gate in main.ts closed, and holding Q did nothing
 *  with no message (measured 0.00 m / 60 s gate-blocked, all
 *  light classes, canal centre x=30); sLong -0.15 swung the
 *  nose then crept 0.00 m for auto+helper because sideK .6
 *  (330 N) is under silt resistance (459 N) and the swing arc
 *  preserves sLong forever. A beside hero pushes the way he
 *  FACES, and pushEndSeek below shuffles him round to that end
 *  while Q is held, so the taught hold-Q route self-corrects
 *  the stance instead of punishing it. */
export function pushDirSign(sLong: number, half: number,
    facingDot: number): 1 | -1 {
  if (Math.abs(sLong) > half * .5) return sLong < 0 ? 1 : -1;
  return facingDot >= 0 ? 1 : -1;
}

/** Drive49 w07: while Q is held on a light gaadi in the push
 *  band, the hero's hands stay on it and his feet shuffle round
 *  the corner to the push end (offset angle eases to the end
 *  angle, radius out to half+.5, arc speed capped at a silt
 *  shuffle 0.9 m/s; heading turns with the arc so the facing
 *  gate stays true). End hero is already there: no-op, radius
 *  never shrinks. Arc, not chord, so he rounds the corner
 *  instead of clipping through the body; main.ts world resolve
 *  stays the authority. Without this the beside stance above
 *  could never reach sideK 1 by holding Q as taught. */
export function pushEndSeek(
    hero: { x: number; z: number; heading: number },
    centre: { x: number; z: number }, heading: number,
    dirSign: number, half: number, dt: number) {
  if (!(dt > 0) || !Number.isFinite(dt)
    || !Number.isFinite(heading)) return hero;
  const ox = hero.x - centre.x, oz = hero.z - centre.z;
  const r = Math.hypot(ox, oz);
  if (r < .05) return hero;
  const endAngle = heading + (dirSign < 0 ? 0 : Math.PI);
  const dAng = wrapPi(endAngle - Math.atan2(ox, oz));
  const maxStep = .9 * dt / Math.max(r, .5); // arc speed cap
  const step = Math.max(-maxStep, Math.min(maxStep, dAng));
  const rTgt = Math.max(r, half + .5);
  const rNew = r + Math.max(-.9 * dt,
    Math.min(.9 * dt, rTgt - r));
  if (step === 0 && rNew === r) return hero;
  const a = Math.atan2(ox, oz) + step;
  // Heading eases toward the PUSH direction, not with the arc:
  // the swing rotates vehicle+hero one way while the seek arcs
  // the offset the other, and arc-coupled heading diverged ~90
  // deg from the nose in 1.75 s, closing the facing gate again
  // (measured besideSim gate 58.5/60 s). Rate-capped like the
  // arc; end hero already facing the push = no-op.
  const pushAngle = heading + (dirSign < 0 ? Math.PI : 0);
  const dHead = wrapPi(pushAngle - hero.heading);
  return { x: centre.x + Math.sin(a) * rNew,
    z: centre.z + Math.cos(a) * rNew,
    heading: hero.heading
      + Math.max(-maxStep, Math.min(maxStep, dHead)) };
}

export class CanalTeach {
  private dwell = 0;
  private active = false;
  private stage: 'turn' | 'exit' = 'turn';

  update(dt: number, c: CanalTeachCtx) {
    if (!(dt > 0) || !Number.isFinite(dt)) return;
    if (!c.driving || !c.heavy) { this.active = false; this.dwell = 0; return; }
    if (this.active) {
      // Out = dry AND mud-free (the gate0 traversed-out test), or
      // somehow well clear of the corridor (tow/push finished it).
      if ((c.depthM <= .02 && c.mudM <= 0) || Math.abs(c.canalOffM) > 6) {
        this.active = false; this.dwell = 0; this.stage = 'turn';
        return;
      }
      const ang = angleToTangentDeg(c.heading, c.x);
      if (ang <= CANAL_TEACH.exitAngleDeg) this.stage = 'exit';
      else if (ang >= CANAL_TEACH.turnAngleDeg) this.stage = 'turn';
      return;
    }
    // Trigger on geography + behaviour, NOT stall state: relief
    // keeps the machine 'running' through most of a real canal
    // extraction, so a bogged-gated lesson would never show.
    const stuckInCanal = c.depthM >= CANAL_TEACH.depthMinM
      && Math.abs(c.canalOffM) <= CANAL_TEACH.offMaxM
      && Math.abs(c.speedKmh) <= CANAL_TEACH.slowKmh;
    this.dwell = stuckInCanal ? this.dwell + dt : 0;
    if (this.dwell >= CANAL_TEACH.dwellS) {
      this.active = true; this.stage = 'turn';
      if (angleToTangentDeg(c.heading, c.x) <= CANAL_TEACH.exitAngleDeg)
        this.stage = 'exit';
    }
  }

  /** The lesson line for this frame, or null. Two short lines:
   *  the manoeuvre, then what "done turning" looks like. */
  line(c: CanalTeachCtx): string | null {
    if (!this.active || !c.driving || !c.heavy) return null;
    const fwd = c.coarse ? '▲' : c.forwardLabel;
    const back = c.coarse ? '▼' : c.backLabel;
    const left = c.coarse ? '◀' : c.leftLabel;
    const right = c.coarse ? '▶' : c.rightLabel;
    // Per-vehicle truth (gate0 escape matrix): pickup/tractor
    // straight climbs in ~5-9 s attempt; Drive63 lane12 low-range
    // bank torque: truck centre-straight 14.47s -> 6.28s, so truck
    // is straight-first too. Unknown heavies keep diagonal-first.
    const straightFirst = c.id === 'pickup' || c.id === 'tractor'
      || c.id === 'truck';
    if (this.stage === 'exit')
      return 'Ab naak tedhi hai — ' + fwd
        + ' dabaye kinare par tedha (diagonal) chadho'
        + (straightFirst ? '' : ', seedha ghumaya toh phir der lagegi') + '\n'
        + 'Phir ruk jaaye toh wahi 3-point mod dobara';
    const dir = canalTurnDir(c.heading, c.x);
    const fwdSteer = dir > 0 ? left : right;
    const revSteer = dir > 0 ? right : left;
    const legs = fwd + '+' + fwdSteer + ' aage, phir ' + back + '+'
      + revSteer
      + ' peeche — har baar ~1m ya rukne tak, naak nahar ke saath tedhi hone tak';
    if (straightFirst)
      // Drive68 lane07: sustained full reverse also backs out
      // the entry bank (slower than forward torque, gate0 +
      // drive68CanalReverse pins) — teach it as the second
      // option, diagonal still the fallback.
      return 'Nahar mein phas gayi — pehle seedha kinara try karo: '
        + fwd + ' full race dabaye rakho, chadh sakti hai, pakka nahi. '
        + 'Ya ' + back + ' full dabaye rakho — peeche bhi nikal '
        + 'sakti hai, der lagegi. '
        + 'Ruk jaaye toh 3-point mod karo:\n' + legs;
    return 'Nahar mein phas gayi — seedha ' + fwd
      + ' full race dabaye rakho toh bahut der mein chadh sakti hai, '
      + 'tedha mod jaldi hai. 3-point mod karo:\n' + legs;
  }
}
