import { verbsRevealed } from './verbGate.ts';
// Drive126 DRIFT-SUSTAIN teaching (GAPS blocker4). W+A+Space
// held into-steer bogs 3-11kmh (hbHoldDecay, by design) and
// nothing in game named the GTA technique that sustains the
// donut: keep W+Space, counter-steer (ulta ghumao) and the
// slide settles at the sustain cap (vehicles.driftSustainKmh,
// surfaced in driftState/HUD). This pure director (pedalTeach/
// brakeTeach pattern) owns WHEN the lesson shows; main.ts feeds
// driftState/keys and puts line() in the prompt stack under
// canal/brake. It never touches physics.
//
// Timing: fires only inside a latched slide on W+Space.
// Into/neutral hold >=0.7s -> name the counter key + cap.
// Bogged (<12kmh, still into) -> escalate: counter now and
// speed comes back (sustain floor recovery). Countering below
// cap-3 -> hold line. Countering within +-3 of cap for 3s
// cumulative -> praise, retire learned. Exposure cap 45s of
// shown time retires unlearned (hint/HUD chip remain).
export interface DriftTeachCtx {
  driving: boolean;      // seated motor vehicle, not dlg/entry
  dir: number;           // driftState.dir (+1 left slide, -1 right, 0 grip)
  steer: number;         // input steer -1..1 (+ = left key)
  handbrake: boolean; throttle: number;
  kmh: number; sustainKmh: number; // driftState cap, 0 = none
  coarse: boolean;
  leftLabel: string; rightLabel: string;
  forwardLabel: string; handbrakeLabel: string;
}
export const DRIFT_TEACH = {
  intoShowS: .7, bogKmh: 12, praiseS: 2.5,
  learnSustainS: 3, exposureCapS: 45,
} as const;
type Phase = 'teaching' | 'praise' | 'retired';
export class DriftTeach {
  private phase: Phase;
  private intoT = 0; private sustainT = 0;
  private shownS = 0; private praiseT = 0;
  learned = false;
  get retired() { return this.phase === 'retired'; }
  constructor(alreadyLearned = false) {
    this.phase = alreadyLearned ? 'retired' : 'teaching';
    this.learned = alreadyLearned;
  }
  private countering(c: DriftTeachCtx) {
    return c.dir !== 0 && c.steer * c.dir < -.3;
  }
  private live(c: DriftTeachCtx) {
    return c.driving && c.dir !== 0 && c.handbrake
      && c.throttle > 0 && c.sustainKmh > 0;
  }
  update(dt: number, c: DriftTeachCtx) {
    if (!(dt > 0) || !Number.isFinite(dt)) return;
    if (this.phase === 'praise') {
      this.praiseT += dt;
      if (this.praiseT >= DRIFT_TEACH.praiseS) this.phase = 'retired';
      return;
    }
    if (this.phase !== 'teaching') return;
    if (!this.live(c)) { this.intoT = 0; return; }
    if (this.countering(c)) {
      this.intoT = 0;
      if (Math.abs(c.kmh - c.sustainKmh) <= 3) {
        this.sustainT += dt;
        if (this.sustainT >= DRIFT_TEACH.learnSustainS) {
          this.learned = true; this.phase = 'praise'; this.praiseT = 0;
          return;
        }
      }
    } else this.intoT += dt;
    if (this.line(c)) this.shownS += dt;
    if (this.shownS >= DRIFT_TEACH.exposureCapS) this.phase = 'retired';
  }
  line(c: DriftTeachCtx): string | null {
    if (!verbsRevealed()) return null;
    if (this.phase === 'praise')
      return c.driving ? 'Bas! Yahi donut hai — ulta steer, raftaar pakki 🍩' : null;
    if (this.phase !== 'teaching' || !this.live(c)) return null;
    const counter = c.coarse ? (c.dir > 0 ? '▶' : '◀')
      : c.dir > 0 ? c.rightLabel : c.leftLabel;
    const cap = Math.round(c.sustainKmh);
    if (this.countering(c))
      return c.kmh < c.sustainKmh - 3
        ? `Aise hi rakho — ${counter} ulta, ${c.forwardLabel}+${c.handbrakeLabel} dabaye rakho, raftaar ${cap} km/h tak wapas aayegi`
        : null; // at cap: HUD chip carries it, prompt stays quiet
    if (this.intoT < DRIFT_TEACH.intoShowS) return null;
    return c.kmh < DRIFT_TEACH.bogKmh
      ? `Gaadi bog gayi — ab ${counter} ulta ghumao, ${c.forwardLabel}+${c.handbrakeLabel} rakho, donut ${cap} km/h pe chalega`
      : `Donut chalana hai? ${counter} ulta ghumao (counter-steer), ${c.forwardLabel}+${c.handbrakeLabel} rakho — ${cap} km/h pe ghumegi, bog nahi hogi`;
  }
}
