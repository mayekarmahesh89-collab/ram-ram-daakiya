// Drive35 brake-for-curve teaching. Physics is honest and stays so:
// pickup top 160 km/h is KEPT (Ratin), full lock at 100 km/h is
// R~89 m and at 160 far wider, while the tightest village curve
// (ellipse ends, world/height.ts LOOP) is R44.5 m — holding it at
// 100 would need ~1.77g. Nothing in game said so: the 66 km/h
// village curve limit lived only in trace.test.ts comments and the
// Shift emergency-brake tier only as "zor brake" in the hint. This
// pure director (pedalTeach pattern) owns WHEN the lesson shows and
// what it says; main.ts feeds pose/speed/keys and puts line() in
// the prompt stack. It never touches physics or caps speed.
//
// Drive43 w06: three-stage cue. The Drive35 warning fired only AT
// the planning brake point (90 km/h: 57 m / 2.3 s before the apex,
// 120: 101 m / 3.0 s — probe-measured), with no distance and no
// preview, and went silent the moment S was tapped however fast
// the vehicle still was. Now: an ADVISORY stage ~1.2 s of travel
// before the brake point (prepare, with metres), the BRAKE stage
// at the planning point (metres + target), and a LATE stage inside
// it that escalates to Shift even if the player is not braking yet.
// Physical advance/chevron boards (world/curveSigns.ts) carry the
// same 66 lesson in-world at 125/70 m before each tight end.
// Grip/physics untouched: 90-120 through R44.5 still needs
// 1.43-2.55 g and still runs wide — the teaching is to brake.
//
// Trigger maths (no false claims): scan the real ellipse ahead in
// the travel direction; each sample has a taught curve speed from
// a lateral budget below tyre grip. Warn at the last point where
// braking at a PLANNING decel (below the measured S-pedal average,
// trace §1b: S 100->66 = 28.3 m @0.78g avg, 160->66 = 99.8 m
// @0.84g; Shift 25.6/90.8 m) plus reaction distance still reaches
// that sample's curve speed. So the warning is early enough to act
// on with the ordinary S brake, and Shift is named as the stronger
// tier for when it is left late — never as a speed feature.
//
// Drive53 w04: the lesson still vanished in the two states where
// a 90-120 entry is already unmakeable. (1) Shift held in the
// LATE stage returned null however fast/doomed the entry was
// (120 km/h, tight sample 16 m away: Shift needs ~52 m to reach
// 66) — silence read as "handled". Now a late, still-fast Shift
// hold keeps instructing, and when even a 1.0g stop (above the
// measured Shift average, so the claim cannot be false on pucca)
// cannot reach the target before the apex, it says so
// and teaches taking the curve wide instead of implying 66 is
// still on. (2) Running wide off the tar (roadDist > 7 m) or
// yawing off the tangent killed the warning exactly as the
// pickup left the road at speed. A late warning now latches a
// short rescue line that survives leaving the tar while the
// vehicle is still well over target near the loop. Grip/physics
// untouched again: 66 still works, 90-120 still cannot hold
// R44.5 — only the teaching stopped lying by omission.
//
// Drive54 w03: the lesson assumed pucca grip everywhere inside
// roadNearM, but the shoulder ribbon (dRoad<=6.6) is kachcha
// (grip .82) and a straddle puts tyres on grass (.72): pinned
// full-lock at the taught 66 runs R~53 m on kachcha and R~68 m
// on grass (sim probe, brakeTeach.test.ts) — obeying the prompt
// still ran wide, and the 0.62g planning decel had no margin
// over the measured grass S average (0.62g, 100->50). Now the
// ctx carries the mean per-tyre surfaceGrip (main: v.surface.
// grip); taught speed, planning decel and the strong-brake
// floor all scale down on loose surfaces (never up: grip is
// capped at 1, so no surface teaches faster than 66). Pucca
// (absent/1) is numerically identical to before.
//
// Drive56 w07: the planning distance already grew on faded
// brakes, but the late-stage doomed floor did not — a fully
// faded pickup (maxFade .12) was told "dabaye rakho, 66 tak"
// in the ~3-5 m band where even an idealised 1.0g*(1-.12)
// stop cannot reach 66 before the apex (measured hot Shift
// 100->66 = 28.8 m vs faded floor 25.2 m, asserted in tests).
// The floor now scales by the same fade lead as the plan, and
// when fade is the decisive reason the line names it ("brake
// garam hai") instead of implying the entry was makeable;
// cold/absent fade is numerically identical to before.
import { LOOP, roadDist } from '../world/height.ts';

/** Named village curve limit (trace.test.ts §1): highest speed the
 *  tightest R44.5 m curve is asserted full-lock takeable at. */
export const VILLAGE_CURVE_LIMIT_KMH = 66;
export const TIGHT_R_M = LOOP.b * LOOP.b / LOOP.a; // 44.5 m ends

export const BRAKE_TEACH = {
  // Lateral budget for the taught speed: capped at 0.78g (gives
  // 66 km/h at R44.5 m, matching the named limit with margin under
  // the pickup's 0.87g grip) and at 92% of a weaker vehicle's
  // grip, so truck/auto are taught their own lower number.
  latBudgetG: 0.78, gripFrac: 0.92,
  // Planning decel for the trigger: deliberately under the
  // measured S average (0.78-0.84g) so obeying the prompt on S
  // alone fits with room; Shift stops shorter still.
  planDecelG: 0.62,
  reactionS: 0.8,      // see prompt -> foot moves
  warnOverKmh: 4,      // don't nag within this of curve speed
  roadNearM: 7,        // on tar/shoulder: ellipse scan is truthful
  alignMin: 0.45,      // heading roughly along the loop tangent
  sampleM: 4,          // arc step of the look-ahead scan
  advisoryLeadS: 1.2,  // preview before the brake point (s travel)
  advisoryMinM: 25, advisoryMaxM: 45,
  advisoryArcMaxM: 140, // past this (160 km/h) brake stage is preview enough
  entryShowS: 7,       // village-entry sign line hold
  entryRearmKmh: 40,   // slow back under this to re-arm the sign
  // Drive53 w04 too-late honesty. strongFloorDecelG bounds the
  // "66 ab nahi hoga" claim: measured Shift averages 0.87-0.92g
  // (100/160 -> 66), so a stop needing more than the 1.0g floor
  // distance genuinely cannot reach target in time — the claim
  // is only made inside that floor, never on the planning decel.
  strongFloorDecelG: 1.0,
  // Arc from the first tight sample (distM's endpoint) to the
  // apex itself: 16-17 m in the stage trace below. The doomed
  // claim gates on distM + this, so it is about the apex, not
  // the sample — arriving at 66 between sample and apex is
  // never falsely called impossible.
  tightSampleToApexM: 16,
  stillFastOverKmh: 10, // over target by this = lesson not done
  rescueHoldS: 4,       // late-warning latch after leaving the tar
  rescueNearM: 45,      // rescue only near the loop it warned for
} as const;

/** Taught speed for a curve of radius rM on gripG tyres (km/h). */
export function curveSpeedKmh(rM: number, gripG: number): number {
  const lat = Math.min(BRAKE_TEACH.latBudgetG,
    BRAKE_TEACH.gripFrac * Math.max(0, gripG));
  return Math.sqrt(lat * 9.81 * Math.max(0, rM)) * 3.6;
}

/** Ellipse curvature radius at parameter t (x=a sin t, z=b cos t). */
export function loopRadiusM(t: number): number {
  const s = (LOOP.a * Math.cos(t)) ** 2 + (LOOP.b * Math.sin(t)) ** 2;
  return Math.pow(s, 1.5) / (LOOP.a * LOOP.b);
}

/** Nominal surface grip for teaching: absent/NaN = pucca (1),
 *  capped at 1 so a grippier-than-tar claim can never teach a
 *  faster curve speed than the named 66 limit. */
export function teachSurfaceGrip(surfaceGrip?: number): number {
  return Number.isFinite(surfaceGrip)
    ? Math.min(1, Math.max(0.15, surfaceGrip!)) : 1;
}

/** Distance multiplier for faded pads: 1/(1-maxFade*fade01),
 *  loss capped at .25 (pickup full fade .12 -> 1.136). Absent/
 *  NaN/cold = 1, so unfaded teaching is bit-identical. */
export function brakeFadeLead(brakeFade01?: number,
    brakeMaxFade?: number): number {
  const fade = Number.isFinite(brakeFade01)
    ? Math.max(0, Math.min(1, brakeFade01!)) : 0;
  const maxFade = Number.isFinite(brakeMaxFade)
    ? Math.max(0, brakeMaxFade!) : 0;
  return 1 / (1 - Math.min(.25, maxFade * fade));
}

/** Planning braking distance from->to km/h at planDecelG (m).
 *  Longer than the measured S distance by construction. */
export function planBrakeM(fromKmh: number, toKmh: number,
    fadeLead = 1, surfaceGrip = 1): number {
  const dv2 = (fromKmh / 3.6) ** 2 - (toKmh / 3.6) ** 2;
  // X08: hot brakes need a longer lead — planning distance
  // scales by 1/(1-maxFade*fade01), capped at the class bound,
  // so the lesson never promises an unfaded stop on faded pads.
  const lead = Number.isFinite(fadeLead)
    ? Math.min(1.25, Math.max(1, fadeLead)) : 1;
  // Loose surface: measured S averages scale ~grip^0.75 (pucca
  // .80g, kachcha .71g, grass .62g @100->50); planning decel
  // scales the same way so the pucca margin survives off-tar.
  const decelG = BRAKE_TEACH.planDecelG
    * teachSurfaceGrip(surfaceGrip) ** 0.75;
  return dv2 <= 0 ? 0 : dv2 / (2 * decelG * 9.81) * lead;
}

/** Shortest distance (m) a strong-brake stop from->to km/h could
 *  conceivably take, at the 1.0g floor decel. Shorter than every
 *  measured Shift stop (asserted in brakeTeach.test.ts), so
 *  "cannot reach target in distM" is only claimed when true. */
export function strongBrakeFloorM(fromKmh: number, toKmh: number,
    surfaceGrip = 1, fadeLead = 1): number {
  const dv2 = (fromKmh / 3.6) ** 2 - (toKmh / 3.6) ** 2;
  // Same grip^0.75 scaling: floor stays above every measured
  // Shift average on that surface (asserted), so the doomed
  // claim stays true-only off-tar too. Drive56 w07: faded pads
  // scale the floor by the same lead as the plan (clamped as
  // in planBrakeM) — measured hot Shift still beats it.
  const lead = Number.isFinite(fadeLead)
    ? Math.min(1.25, Math.max(1, fadeLead)) : 1;
  const decelG = BRAKE_TEACH.strongFloorDecelG
    * teachSurfaceGrip(surfaceGrip) ** 0.75;
  return dv2 <= 0 ? 0 : dv2 / (2 * decelG * 9.81) * lead;
}

export interface BrakeTeachCtx {
  /** seated in a motor vehicle (not foot/cycle/dialogue/entry) */
  driving: boolean;
  x: number; z: number; heading: number; // rad, atan2(vx, vz) conv.
  speedKmh: number;                        // signed forward
  gripG: number; maxKmh: number;           // SPECS of current vehicle
  braking: boolean;        // S / Shift / STOP currently held
  strongBraking: boolean;  // Shift tier / STOP currently held
  coarse: boolean;
  surfaceGrip?: number;  // mean per-tyre nominal grip (1 pucca,
                         // .82 kachcha shoulder, .72 grass; absent=1)
  brakeFade01?: number;  // X08 fade01 0..1 (absent = cold)
  brakeMaxFade?: number; // X08 class bound (absent = 0)
  backLabel: string;       // bound brake key, e.g. 'S'
  strongLabel: string;     // bound strong-brake key, e.g. 'Shift'
}

export type CurveStage = 'advisory' | 'brake' | 'late';
export interface CurveWarning {
  targetKmh: number;  // taught speed for the tightest sample hit
  distM: number;      // arc distance to that tight sample
  late: boolean;      // inside planning distance: Shift territory
  stage: CurveStage;  // advisory (prepare) / brake (now) / late
  needM: number;      // planning brake + reaction distance (m)
}

/** Pure look-ahead: the warning owed at this pose/speed, or null.
 *  Exported for tests; the class adds entry-sign state on top. */
export function curveWarning(c: BrakeTeachCtx): CurveWarning | null {
  if (!c.driving || !(c.speedKmh > VILLAGE_CURVE_LIMIT_KMH * 0.6))
    return null;
  if (![c.x, c.z, c.heading, c.speedKmh].every(Number.isFinite))
    return null;
  if (roadDist(c.x, c.z) > BRAKE_TEACH.roadNearM) return null;
  const t0 = Math.atan2(c.x / LOOP.a, c.z / LOOP.b);
  // Unit tangent in +t direction; travel sign from heading.
  const tx = LOOP.a * Math.cos(t0), tz = -LOOP.b * Math.sin(t0);
  const tl = Math.hypot(tx, tz);
  const dot = (Math.sin(c.heading) * tx + Math.cos(c.heading) * tz) / tl;
  if (Math.abs(dot) < BRAKE_TEACH.alignMin) return null;
  const dir = dot > 0 ? 1 : -1;
  const reactM = c.speedKmh / 3.6 * BRAKE_TEACH.reactionS;
  const fadeLead = brakeFadeLead(c.brakeFade01, c.brakeMaxFade);
  // Effective grip on this surface: sim mu scales grip^1.3 plus
  // a bump loss; teaching uses grip^1.6 so the taught speed's
  // full-lock radius really fits R44.5 on kachcha/grass
  // (57/51 km/h; 66 there is R53/R68 — asserted in tests).
  const surf = teachSurfaceGrip(c.surfaceGrip);
  const effGripG = c.gripG * surf ** 1.6;
  // Scan far enough to cover braking to the tightest curve speed.
  const tightKmh = curveSpeedKmh(TIGHT_R_M, effGripG);
  const leadM = Math.min(BRAKE_TEACH.advisoryMaxM,
    Math.max(BRAKE_TEACH.advisoryMinM,
      c.speedKmh / 3.6 * BRAKE_TEACH.advisoryLeadS));
  const horizon = planBrakeM(c.speedKmh, tightKmh, fadeLead, surf) + reactM
    + leadM + 12;
  let hit: CurveWarning | null = null;
  let arc = 0, t = t0;
  while (arc <= horizon) {
    const cs = curveSpeedKmh(loopRadiusM(t), effGripG);
    // Only the tight ends teach: one memorable number (66 pickup),
    // not a progressive 75->70->66 as the bend tightens. At highway
    // speed the planning distance is so long this still fires
    // before gentler bends become unholdable.
    if (cs <= tightKmh + BRAKE_TEACH.warnOverKmh
        && c.speedKmh > cs + BRAKE_TEACH.warnOverKmh) {
      const need = planBrakeM(c.speedKmh, cs, fadeLead, surf) + reactM;
      // Teach the tight-end number itself, not this sample's:
      // braking to it by the sample also covers the apex beyond.
      if (!hit && arc <= need + leadM
          && (arc <= need || arc <= BRAKE_TEACH.advisoryArcMaxM))
        hit = { targetKmh: tightKmh, distM: arc, needM: need,
          late: arc <= need - reactM,
          stage: arc > need ? 'advisory'
            : arc <= need - reactM ? 'late' : 'brake' };
    }
    const stepT = BRAKE_TEACH.sampleM
      / Math.hypot(LOOP.a * Math.cos(t), LOOP.b * Math.sin(t));
    t += dir * stepT; arc += BRAKE_TEACH.sampleM;
  }
  return hit;
}

export class BrakeTeach {
  private t = 0;
  private entryUntil = -Infinity; // sign line visible until (clock)
  private entryArmed = true;
  private wasOnRoad = false;
  private rescueUntil = -Infinity; // Drive53 w04 wide-running latch
  private rescueTargetKmh = VILLAGE_CURVE_LIMIT_KMH;

  update(dt: number, c: BrakeTeachCtx) {
    if (!(dt > 0) || !Number.isFinite(dt)) return;
    this.t += dt;
    if (!c.driving) {
      this.wasOnRoad = false; this.rescueUntil = -Infinity; return;
    }
    // Drive53 w04: latch the rescue lesson while a LATE warning
    // is live and the vehicle is still well over target, so it
    // survives running wide off the tar / off the tangent (both
    // null curveWarning) instead of vanishing at the road edge.
    const w = curveWarning(c);
    if (w && w.stage === 'late'
        && c.speedKmh > w.targetKmh + BRAKE_TEACH.stillFastOverKmh) {
      this.rescueUntil = this.t + BRAKE_TEACH.rescueHoldS;
      this.rescueTargetKmh = w.targetKmh;
    }
    const onRoad = roadDist(c.x, c.z) <= BRAKE_TEACH.roadNearM;
    // Village-entry sign: joining the loop road briskly, or first
    // crossing the village curve limit on it, teaches the envelope
    // once; re-arms only after slowing right down (no nag loop).
    if (this.entryArmed && onRoad
        && ((!this.wasOnRoad && c.speedKmh > 45)
          || c.speedKmh > VILLAGE_CURVE_LIMIT_KMH)) {
      this.entryUntil = this.t + BRAKE_TEACH.entryShowS;
      this.entryArmed = false;
    }
    if (c.speedKmh < BRAKE_TEACH.entryRearmKmh) this.entryArmed = true;
    this.wasOnRoad = onRoad;
  }

  /** The lesson line for this frame, or null. Curve warning first
   *  (it is the actionable one); entry sign only when no warning. */
  line(c: BrakeTeachCtx): string | null {
    if (!c.driving) return null;
    const brake = c.coarse ? '▼' : c.backLabel;
    const strong = c.coarse ? 'STOP' : c.strongLabel;
    const w = curveWarning(c);
    if (w) {
      const target = Math.floor(w.targetKmh);
      // Metres to the tight sample, rounded to 5 m so the prompt
      // does not jitter every frame; never claim closer than 5 m.
      const dist = Math.max(5, Math.round(w.distM / 5) * 5);
      // On the strong tier in time (advisory/brake stage, or
      // already near target): they found it; stay quiet. Late
      // and still fast is NOT handled — Drive53 w04: keep the
      // hold instruction, and say plainly when 66 can no longer
      // be reached before the tight sample even at the 1.0g
      // floor (apex distance), so the lesson is "hold + wide"
      // instead of silence implying the entry is saved.
      if (c.strongBraking) {
        if (w.stage !== 'late'
            || c.speedKmh <= target + BRAKE_TEACH.stillFastOverKmh)
          return null;
        // Drive56 w07: faded pads lengthen even the idealised
        // floor; if fade alone tips a reachable entry into
        // doomed, name the hot brakes so the lesson is "brake
        // earlier / cool them", not "Shift will still save it".
        const apexM = w.distM + BRAKE_TEACH.tightSampleToApexM;
        const coldFloor = strongBrakeFloorM(
          c.speedKmh, w.targetKmh, c.surfaceGrip);
        const fadedFloor = strongBrakeFloorM(c.speedKmh,
          w.targetKmh, c.surfaceGrip,
          brakeFadeLead(c.brakeFade01, c.brakeMaxFade));
        if (apexM >= fadedFloor)
          return `Mod ~${dist}m — ${strong} zor brake dabaye rakho, ${target} km/h tak`;
        return apexM >= coldFloor
          ? `⚠⚠ ${target} km/h ab nahi hoga — brake garam hai, ${strong} zor brake dabaye rakho, mod chauda lo`
          : `⚠⚠ ${target} km/h ab nahi hoga — ${strong} zor brake dabaye rakho, mod chauda lo`;
      }
      // On loose surface the 66 parenthetical would contradict
      // the lower target: name the reason instead.
      const loose = target < VILLAGE_CURVE_LIMIT_KMH
        ? ' (kachchi satah — grip kam, 66 wala hisaab nahi)'
        : ` (gaon ke mod ${VILLAGE_CURVE_LIMIT_KMH} km/h)`;
      if (w.stage === 'advisory')
        return c.braking ? null // already preparing: lesson applied
          : `Aage tez mod ~${dist}m — ${target} km/h ke liye ${brake} brake tayyar rakho`
            + loose;
      if (c.braking)
        return w.late
          ? `Mod ~${dist}m aa raha hai — ${target} km/h tak! ${strong} = zor (emergency) brake, ${brake} se tez rokega`
          // Braking in time but still well over target: say HOLD
          // it — a tap must not read as "done" (Drive43 w06).
          : c.speedKmh > target + BRAKE_TEACH.stillFastOverKmh
            ? `Mod ~${dist}m — ${brake} brake dabaye rakho, ${target} km/h tak`
            : null;
      return w.late
        ? `⚠⚠ Mod ~${dist}m — ABHI ${strong} zor (emergency) brake, ${target} km/h tak!`
        : `⚠ Mod ~${dist}m — ${target} km/h tak ${brake} brake karo`
          + loose.replace(')', `; ${strong} = zor/emergency brake)`);
    }
    // Drive53 w04 rescue: no live warning (off the tar / off the
    // tangent after running wide) but a late warning latched
    // moments ago and the vehicle is still well over target near
    // the loop — the brake lesson must not vanish at the road
    // edge. Bounded by the latch clock, the speed gate and
    // rescueNearM, so it cannot nag a recovered/slow/far driver.
    if (this.t < this.rescueUntil
        && c.speedKmh > this.rescueTargetKmh
          + BRAKE_TEACH.stillFastOverKmh
        && Number.isFinite(c.x) && Number.isFinite(c.z)
        && roadDist(c.x, c.z) <= BRAKE_TEACH.rescueNearM) {
      const target = Math.floor(this.rescueTargetKmh);
      if (c.strongBraking)
        return `⚠⚠ ${strong} zor brake dabaye rakho — ${target} km/h tak, mod chauda lo`;
      return c.braking
        ? `⚠⚠ Raftaar zyada hai — ${strong} zor (emergency) brake, ${target} km/h tak, mod chauda lo`
        : `⚠⚠ Raftaar zyada hai — ABHI ${strong} zor (emergency) brake, ${target} km/h tak, mod chauda lo`;
    }
    if (this.t < this.entryUntil)
      return `Gaon ki sadak: mod ${VILLAGE_CURVE_LIMIT_KMH} km/h tak`
        + ` — ${brake} brake, ${strong} zor (emergency) brake`
        + (c.maxKmh > VILLAGE_CURVE_LIMIT_KMH
          ? `; ${Math.round(c.maxKmh)} seedhi sadak ke liye hai, mod ke liye nahi`
          : '');
    return null;
  }
}
