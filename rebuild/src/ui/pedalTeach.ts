// Drive32 w86: tap-W pedal teaching (w58 finding 4). Sprint beats a
// hold-W cycle on every measured route (hold ~15 km/h, tap-W at
// ~2 Hz 26-29, vehicles.ts tap()), and mission gold is calibrated
// to the tapped input — but the only teaching was the HUD hint
// "Tap W pedal tez", and the HUD is suppressed for the WHOLE
// opening first ride (w21), so a new player met the mechanic
// nowhere, held W (the natural input), and rode slower than
// running. This pure director owns WHEN the lesson shows, what it
// says, and when it retires; main.ts only feeds it taps/context
// and appends line() under the one opening prompt (or into the
// normal prompt stack after the opening / on rescue).
//
// Timing rules (just-in-time, never nagging):
//  - Arms on the first cycle mount; shows after a 1s settle (entry
//    animation / enter prompt clears first), only while actually
//    riding the cycle — never on foot, in dialogue, braking to a
//    stop, or in the last metres to the target where the
//    dismount/talk prompt owns the player's attention.
//  - Corrective escalation: W held continuously >2.5s with no tap
//    in the last 1.2s swaps the line to name the mistake
//    ("dabaye rakha hai — chhodo-dabao"). Mashing >~3.2 Hz (the
//    wobble tax in tap()) swaps to a slow-down line. Both revert
//    to the base line when the behaviour stops.
//  - Retires forever when a real rhythm is demonstrated (see
//    learned()), after a 2.5s praise line. Exposure cap: 40s of
//    shown time or 4 separate mounts without learning also retire
//    it — the HUD hint remains as the faint reminder, and a player
//    who prefers holding W is not nagged for the whole game.
//  - line() is a stable string per state (changes only on state
//    change), so the aria-live prompt is not re-announced per frame.

export interface PedalTeachCtx {
  /** seated on the cycle and able to pedal (not entry/dialogue) */
  onCycle: boolean;
  /** forward input currently held (W / ArrowUp / touch GAS) */
  throttleHeld: boolean;
  /** braking or reversing: lesson pauses, attention is elsewhere */
  braking: boolean;
  speedKmh: number;
  /** metres to current objective; lesson hides inside 8m */
  targetDist: number;
  coarse: boolean;
  /** bound forward-key label, e.g. 'W' (remap-aware, w10) */
  forwardLabel: string;
}

export const PEDAL_TEACH = {
  settleS: 0.3,       // Drive36 w08: entry anim already settled ~1s
  holdEscalateS: 1.5, // Drive36 w08: name the hold mistake sooner
  tapQuietS: 1.2,     // no tap this long + held = holding, not tapping
  praiseS: 2.5,
  exposureCapS: 40,
  mountCap: 4,
  nearHideM: 8,
  // Rhythm that counts as learned: >=7 taps in the last 6s with at
  // least 5 inter-tap intervals in the productive band. tap()
  // targets .14+.30f effort: 1.2Hz~19km/h, 2Hz~26, 2.5Hz~29,
  // >3.2Hz pays the wobble tax — so 0.30-0.85s intervals
  // (~1.2-3.3Hz) is the band worth certifying.
  learnTaps: 7, learnWindowS: 6, learnGoodIntervals: 5,
  goodLoS: 0.30, goodHiS: 0.85, mashHiS: 0.28,
} as const;

type Phase = 'armed' | 'teaching' | 'praise' | 'retired';

export class PedalTeach {
  private phase: Phase;
  private t = 0;              // director clock (s, ctx-driven)
  private mountT = -Infinity; // when current mount began
  private wasOnCycle = false;
  private mounts = 0;
  private shownS = 0;
  private holdS = 0;          // continuous throttle-held time
  private taps: number[] = []; // recent tap timestamps (director clock)
  private praiseT = 0;
  /** true once retired by demonstrated rhythm (persist this) */
  learned = false;
  /** true once retired for any reason (learned or exposure cap) */
  get retired() { return this.phase === 'retired'; }

  /** `alreadyLearned` = persisted flag from a previous session. */
  constructor(alreadyLearned = false) {
    this.phase = alreadyLearned ? 'retired' : 'armed';
    this.learned = alreadyLearned;
  }

  /** A fresh pedal tap (keyboard W keydown / touch GAS press).
   *  Auto-repeat never reaches here (main guards e.repeat), so a
   *  held key correctly registers as ONE tap then silence. */
  noteTap() {
    if (this.phase === 'retired' || this.phase === 'praise') return;
    this.taps.push(this.t);
    this.taps = this.taps.filter(x => this.t - x <= PEDAL_TEACH.learnWindowS);
    if (this.rhythmLearned()) {
      this.learned = true;
      this.phase = 'praise'; this.praiseT = 0;
    }
  }

  private intervals(): number[] {
    const out: number[] = [];
    for (let i = 1; i < this.taps.length; i++)
      out.push(this.taps[i] - this.taps[i - 1]);
    return out;
  }
  private rhythmLearned(): boolean {
    if (this.taps.length < PEDAL_TEACH.learnTaps) return false;
    const good = this.intervals().filter(
      d => d >= PEDAL_TEACH.goodLoS && d <= PEDAL_TEACH.goodHiS).length;
    return good >= PEDAL_TEACH.learnGoodIntervals;
  }
  /** Mashing: last 4 intervals all under the wobble-tax threshold. */
  private mashing(): boolean {
    const iv = this.intervals().slice(-4);
    return iv.length === 4 && iv.every(d => d < PEDAL_TEACH.mashHiS);
  }
  private holding(): boolean {
    const lastTap = this.taps.length ? this.taps[this.taps.length - 1] : -Infinity;
    return this.holdS >= PEDAL_TEACH.holdEscalateS
      && this.t - lastTap >= PEDAL_TEACH.tapQuietS;
  }

  update(dt: number, c: PedalTeachCtx) {
    if (!(dt > 0) || !Number.isFinite(dt)) return;
    this.t += dt;
    if (c.onCycle && !this.wasOnCycle) {
      this.mounts++; this.mountT = this.t; this.holdS = 0;
      if (this.phase === 'armed') this.phase = 'teaching';
    }
    this.wasOnCycle = c.onCycle;
    this.holdS = c.onCycle && c.throttleHeld && !c.braking
      ? this.holdS + dt : 0;
    if (this.phase === 'praise') {
      this.praiseT += dt;
      if (this.praiseT >= PEDAL_TEACH.praiseS) this.phase = 'retired';
      return;
    }
    if (this.phase !== 'teaching') return;
    if (this.line(c)) this.shownS += dt;
    if (this.shownS >= PEDAL_TEACH.exposureCapS
        || this.mounts > PEDAL_TEACH.mountCap)
      this.phase = 'retired';
  }

  /** The lesson line for this frame, or null when it should not
   *  show. Pure read of state + ctx; safe to call every frame. */
  line(c: PedalTeachCtx): string | null {
    if (this.phase === 'praise')
      return c.onCycle ? 'Bas! Yahi taal hai — pedal aise hi chalega 🚲' : null;
    if (this.phase !== 'teaching' || !c.onCycle || c.braking) return null;
    if (this.t - this.mountT < PEDAL_TEACH.settleS) return null;
    if (c.targetDist < PEDAL_TEACH.nearHideM) return null;
    const key = c.coarse ? '▲' : c.forwardLabel;
    if (this.mashing())
      return `Bahut tez dabaa rahe ho — taal rakho, ${key} ~2 baar/sec`;
    if (this.holding())
      return `${key} dabaye rakha hai — chhodo-dabao, chhodo-dabao! Taal se tez chalegi`;
    return `${key} dabaa-dabaa ke pedal karo — dabaye rakhne se dheere, taal (~2/sec) se tez`;
  }
}
