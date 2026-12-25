// Drive32 w20: mission par/pay/Izzat economy — pure, three-free,
// trace-testable (same pattern as reputation.ts). main.ts owns state
// + save; this module owns the numbers so the pickup quote and the
// delivery settlement can never drift apart again.
//
// Audit of the Drive31 inline formulas (main.ts missionPar /
// missionBasePay / completeDelivery), all 12 targets measured from
// Dakghar (-18,50):
//  - par was 25 + .55*d: gold (.62*par) needed 0.34 m/s average for
//    Seth (6.0m) and 2.06 m/s for Amro (107.6m). Walk is 1.6, sprint
//    4.6, cycle top 8.9 m/s — gold/streak were near-automatic and
//    the timer taxed nobody. New par 16 + .40*d: Amro par 59.0s,
//    gold 36.6s (2.94 m/s straight-line, ~3.8 with route factor +
//    mount/dismount — a real cycle ride, not a stroll). Short hops
//    stay forgiving: fixed overhead dominates them by design.
//  - base pay was npc 30+2d vs door 40+.8d: the SAME Peepal point
//    paid Rs245 as Amro (npc) and Rs126 as a doorstep. Unified:
//    35 + 1.1d, +10 doorstep (no one to hand it to / confirm).
//    Amro Rs153, Seth Rs42 (unchanged), Peepal door Rs163,
//    Mistri door Rs61, Nahar door Rs150.
//  - late paid full base (par was decorative except streak/gold)
//    and the pickup toast quoted base*urgent*kind only — streak,
//    gold and Izzat-50 multipliers were invisible, gold's .62
//    threshold was communicated nowhere. Now: late = 70% base
//    chain, >2x par = 50%, and quotePay() previews late/par/gold
//    rupees from the exact settle() chain.
//  - a doorstep drop at Shor>45 (NPCs refuse there) still earned
//    streak + gold multiplier. Now the refusal band earns neither
//    streak, gold, nor Izzat (drop still completes — nobody home
//    to refuse it — but the gaon does not applaud).

export type MissionKind = 'npc' | 'door';
export type ParcelKind = '' | 'fragile' | 'heavy';

export const GOLD_FRAC = .62;      // gold = missionT <= GOLD_FRAC*par
export const URGENT_PAR = .72;      // urgent par multiplier
export const LATE_PAY = .7;        // >par pay multiplier
export const VERY_LATE_PAY = .5;   // >2*par pay multiplier
export const SHOR_BAND = 45;       // mirrors reputation SHOR_REFUSAL

export interface MissionSpec {
  kind: MissionKind; dist: number; urgent: boolean;
  parcelKind: ParcelKind; streak: number; izzat: number;
}
export interface Settlement {
  par: number; goldPar: number; gold: boolean; fast: boolean;
  late: boolean; band: boolean; pay: number; streak: number; izzatGain: number;
}

// Drive32 w58: dist is ROUTE distance, not straight-line. Canal
// (z~0) crossings are culvert track x=2 / ford x=-40 (height.ts
// TRACKS); measured routes (w58/measure.mjs, real Vehicle.step +
// surfaceAt): Peepal/Amro 158.7m route vs 107.6 straight (1.48x),
// Nahar 116.0 vs 95.7, Khet 103.7 vs 85.7. w20 par on straight-line
// gave Peepal gold 36.6s = measured tap-W cycle 36.4s door-to-door
// (zero margin), par 59s vs hold-W 55.8s; urgent gold 25.6s was
// below even scooter 25.7s. routeDist approximates the track
// polyline (approach leg + canal leg + exit leg, +-8% measured).
export function routeDist(fx: number, fz: number,
    tx: number, tz: number): number {
  const straight = Math.hypot(tx - fx, tz - fz);
  if ((fz > 6) === (tz > 6) && (fz < -6) === (tz < -6)) return straight;
  const via = (cx: number) => Math.abs(cx - fx)
    + Math.abs(tz - fz) + Math.abs(tx - cx);
  return Math.min(via(2), via(-40)); // culvert / ford
}
// Par recalibrated to measured door-to-door (mount+dismount incl):
// Peepal route 159m hold-W cycle 55.8s, tap-2Hz 36.4s, scooter
// 25.7s, sprint 34.8s; School 52m hold 22.0/tap ~17/sprint 11.6.
// par 14+.34d (was .42). Hold-W cruise rose from ~14.8 km/h to ~19
// km/h, above the 16.6 km/h foot sprint, so the old gold (48s on
// the 151.7m route) would have let a hold gold. New par 65.6,
// gold 40.7: tap 36.4 still gold, hold ~48s makes par and misses
// gold. Urgent x.72. Heavy x1.15, fragile x1.05.
export function parSeconds(dist: number, urgent: boolean,
    parcelKind: ParcelKind = ''): number {
  return (14 + .34 * Math.max(0, dist)) * (urgent ? URGENT_PAR : 1)
    * (parcelKind === 'heavy' ? 1.15 : parcelKind === 'fragile' ? 1.05 : 1);
}
// Pay flattened for Rs/min incl. the unpaid return leg (measured
// tap-cycle round trip): w20 Seth Rs42/8.8s = 286/min vs Peepal
// door Rs163/72.8s = 134/min — near hops out-earned far doors 2x.
// 18+1.35d (+10 door): Seth 26 (177/min), Peepal door 242
// (200/min), Amro 232, School 88, Mistri door 48, Nahar 185.
export function basePay(kind: MissionKind, dist: number): number {
  return Math.round(18 + 1.35 * Math.max(0, dist)) + (kind === 'door' ? 10 : 0);
}
const kindMult = (k: ParcelKind) =>
  k === 'fragile' ? 1.6 : k === 'heavy' ? 1.4 : 1;

/** Settle one completed delivery. `streak`/`izzat` are pre-delivery
 *  values; returned streak is the post-delivery streak. NPC delivery
 *  cannot happen at shor>45 (refused in dialogue); doorstep can. */
let activeQuote: { gold: number; par: number; late: number; parS: number; goldS: number } | null = null;
export function activePayQuote() { return activeQuote; }

export function settle(spec: MissionSpec, missionT: number,
    shor: number): Settlement {
  activeQuote = null;
  const par = parSeconds(spec.dist, spec.urgent, spec.parcelKind);
  const goldPar = GOLD_FRAC * par;
  const band = shor > SHOR_BAND; // refusal band: no applause
  // Drive48 (w08 P3): missionT<=0 is not a delivery time (hand-edited
  // save restoring carrying+missionT=0 at target) — no gold/fast/streak.
  const timed = missionT > 0;
  const gold = timed && missionT <= goldPar && !band;
  const fast = timed && missionT <= par && !band;
  const late = missionT > par;
  const streak = fast ? Math.min(5, spec.streak + 1) : 0;
  const pay = Math.round(basePay(spec.kind, spec.dist)
    * (1 + .1 * streak) * (gold ? 1.25 : 1)
    * (spec.urgent ? 1.5 : 1) * kindMult(spec.parcelKind)
    * (spec.izzat >= 50 ? 1.1 : 1)
    * (missionT > 2 * par ? VERY_LATE_PAY : late ? LATE_PAY : 1));
  const izzatGain = (shor <= 20 ? 3 : shor <= SHOR_BAND ? 1 : 0)
    + (fast ? 1 : 0) + (gold ? 1 : 0);
  return { par, goldPar, gold, fast, late, band, pay, streak, izzatGain };
}

/** Pickup-quote preview: exact rupees for a gold / on-par / late
 *  finish at current streak+Izzat (Izzat can still move en route —
 *  violence — so the Izzat-50 leg is a preview, not a promise).
 *  Drive36 w11: settle at LIVE shor, not 0 — a Shor-band doorstep
 *  earns no gold/streak, and the quote used to promise both. Shor
 *  decaying en route makes a band quote a floor, never a lie. */
export function quotePay(spec: MissionSpec, shor = 0):
    { gold: number; par: number; late: number; parS: number; goldS: number } {
  const parS = parSeconds(spec.dist, spec.urgent, spec.parcelKind);
  const goldPar = GOLD_FRAC * parS;
  const q = {
    gold: settle(spec, goldPar, shor).pay, // at goldPar, not 0 (Drive48 P3 guard)
    par: settle(spec, parS, shor).pay,
    late: settle(spec, parS + 1, shor).pay,
    parS, goldS: GOLD_FRAC * parS,
  };
  activeQuote = q;
  return q;
}

/** Diary best-time key. Was bare kind ('npc'/'door'): a 6m Seth hop
 *  set a ~5s best no 107m Amro run could ever beat. Distance
 *  buckets keep bests comparable; keys fit sanitizeBestTimes. */
/** Drive42 w19: is the E/tap parcel press legal right now? Mirrors
 *  main.ts tryParcel exactly (pickup <2.6m at Dakghar, doorstep
 *  <3.2m, foot speed <2.2) so the prompt can never promise a press
 *  tryParcel refuses. Carrying to an NPC is NEVER a parcel press —
 *  talk (T / prompt tap) owns it. Was: prompt counted NPC range as
 *  parcel-near, showed 'E — parcel darwaze par do', stole the tap
 *  action from the talk line, and tryParcel returned false: touch
 *  players (no T button) could not deliver to any NPC after the
 *  opening. `dist` = to Dakghar parcel when !carrying, else to the
 *  mission point. Opening talk-near is computed separately in main.
 *  Drive47 w15: losClear + facingDeg<=70 mirror tryParcel's pickup
 *  gates on BOTH branches — doorstep had neither, so E/prompt could
 *  deliver through a house wall from the far side within 3.2m
 *  (talk got its LOS gate in Drive44 w12; doorstep did not). */
export function parcelPressLegal(o: { carrying: boolean;
    kind: MissionKind; dist: number; speed: number;
    losClear: boolean; facingDeg: number }): boolean {
  if (Math.abs(o.speed) >= 2.2) return false;
  if (!o.losClear || o.facingDeg > 70) return false;
  if (!o.carrying) return o.dist < 2.6;
  return o.kind === 'door' && o.dist < 3.2;
}

export function bestKey(kind: MissionKind, dist: number): string {
  return kind + '-' + (dist < 30 ? 'near' : dist < 70 ? 'mid' : 'far');
}
