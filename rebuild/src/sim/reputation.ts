// Drive28 B56 (L9 B2): Shor/Izzat systemic wiring — pure, three-free,
// trace-testable. main.ts owns the shor/izzat vars + save; this tracker
// only decides WHEN a noisy/kind act counts and WHY (cause string for
// HUD + NPC refusal memory). Every source has a per-source cooldown so
// none of them can be farmed; honk/wave/near-miss/push are per-NPC or
// per-vehicle on top of a small global gap (one honk, one consequence).

export const CHAUPAL = { x: -2, z: 41 }; // testLoop chaupal/haveli anchor
export const SHOR_REFUSAL = 45;          // parcel refused above this
export const SHOR_DECAY = 1.5;           // /s, paused in dialogue (main)

export type RepSource = 'rev' | 'drift' | 'honk' | 'near-miss'
  | 'chaupal-speed' | 'push-help' | 'wave-back' | 'violence';

export interface RepEvent {
  source: RepSource; shor: number; izzat: number;
  cause: string; at: number; key?: string;
}

export interface RepFrame {
  onFoot: boolean; vehicleId: string;
  kmh: number; speed: number; throttle: number; rpmFrac: number;
  x: number; z: number; screech: number;
  nearestNpcDist: number; nearestNpcName: string;
  nearMiss: { npc: string; clearance: number } | null; // clearance = gap past footprint, m
  push: { key: string; label: string } | null;         // on-foot, holding toward a stopped gaadi
}

const LOG_MAX = 64;

export class ShorTracker {
  log: RepEvent[] = [];
  lastCause = '';
  lastCauseAt = -1e9;
  private cd = new Map<string, number>();
  private revT = 0;
  private pushT = 0;
  private pushKey = '';

  private fire(key: string, cdSec: number, now: number, ev: RepEvent): RepEvent | null {
    if (now < (this.cd.get(key) ?? -1e9)) return null;
    this.cd.set(key, now + cdSec);
    if (ev.shor > 0) { this.lastCause = ev.cause; this.lastCauseAt = now; }
    this.log.push(ev);
    if (this.log.length > LOG_MAX) this.log.splice(0, this.log.length - LOG_MAX);
    return ev;
  }

  /** Existing violence sources (hijack/shove/hit) record their cause so
   *  a later refusal can name it. No delta here — main already applied it. */
  note(cause: string, now: number, shorDelta: number): void {
    this.lastCause = cause; this.lastCauseAt = now;
    this.log.push({ source: 'violence', shor: shorDelta, izzat: 0, cause, at: now });
    if (this.log.length > LOG_MAX) this.log.splice(0, this.log.length - LOG_MAX);
  }

  /** One honk vs one NPC. Close + elder (or close + rolling startle) =
   *  Shor; polite distance at low Shor, slow/stopped = wave-back Izzat.
   *  Cycle bell never earns Shor. Repeat honk at same NPC <9s = 0. */
  honk(now: number, o: { npc: string; dist: number; elder: boolean;
    idle: boolean; kmh: number; shor: number; vehicleId: string }): RepEvent | null {
    if (!o.idle || o.dist > 20) return null;
    if (o.vehicleId !== 'cycle' && o.dist <= 6.5 && (o.elder || o.kmh > 7.2)) {
      if (now < (this.cd.get('honk:global') ?? -1e9)) return null;
      const ev = this.fire('honk:' + o.npc, 9, now, {
        source: 'honk', shor: o.elder ? 7 : 5, izzat: 0, at: now,
        cause: o.elder ? o.npc + ' ke kaan ke paas horn bajaya'
                       : o.npc + ' ko horn se chaunka diya' });
      if (ev) this.cd.set('honk:global', now + 3);
      return ev;
    }
    if (o.dist >= 3.5 && o.shor <= 20 && o.kmh <= 15) {
      if (now < (this.cd.get('wave:global') ?? -1e9)) return null;
      const ev = this.fire('wave:' + o.npc, 60, now, {
        source: 'wave-back', shor: 0, izzat: 1, at: now,
        cause: o.npc + ' ne haath hilaya, tumne bhi Ram Ram kaha' });
      if (ev) this.cd.set('wave:global', now + 9);
      return ev;
    }
    return null;
  }

  /** Per-frame continuous sources. Returns 0..n events for main to apply. */
  update(dt: number, now: number, f: RepFrame): RepEvent[] {
    const out: RepEvent[] = [];
    const chaupalDist = Math.hypot(f.x - CHAUPAL.x, f.z - CHAUPAL.z);
    const add = (ev: RepEvent | null) => { if (ev) out.push(ev); };

    // Revving at a standstill near people: sustained 0.8s, not a blip,
    // not the cycle (no engine), not while actually launching.
    const revving = !f.onFoot && f.vehicleId !== 'cycle' && f.throttle > 0
      && Math.abs(f.speed) < .5 && f.rpmFrac > .65 && f.nearestNpcDist < 10;
    this.revT = revving ? this.revT + dt : 0;
    if (this.revT >= .8) {
      add(this.fire('rev', 12, now, { source: 'rev', shor: 6, izzat: 0, at: now,
        cause: f.nearestNpcName + ' ke saamne khade-khade race di' }));
      this.revT = 0;
    }

    // Drift / tyre screech where the village can hear it.
    if (!f.onFoot && f.screech > .45 && (chaupalDist < 22 || f.nearestNpcDist < 15))
      add(this.fire('drift', 10, now, { source: 'drift', shor: 6, izzat: 0, at: now,
        cause: chaupalDist < 22 ? 'chaupal ke paas drift maara'
                                : 'mohalle mein tyre cheekhe' }));

    // Speed past the chaupal (where elders sit).
    if (!f.onFoot && f.kmh > 40 && chaupalDist < 18)
      add(this.fire('chaupal-speed', 15, now, { source: 'chaupal-speed',
        shor: 5, izzat: 0, at: now, cause: 'chaupal ke saamne 40+ ki raftaar' }));

    // Near-miss: cleared a person by <1.2m at >25km/h (a hit is the
    // existing person-knock source, clearance <=0.05 never double-counts).
    if (!f.onFoot && f.nearMiss && f.kmh > 25
        && f.nearMiss.clearance > .05 && f.nearMiss.clearance < 1.2)
      add(this.fire('near-miss:' + f.nearMiss.npc, 15, now, {
        source: 'near-miss', shor: 8, izzat: 0, at: now,
        cause: f.nearMiss.npc + ' ke bilkul paas se kaat ke nikle' }));

    // Push a stopped gaadi on foot: hold toward it 1.5s. Izzat, and main
    // nudges the vehicle off via ev.key. Per-vehicle 90s anti-farm.
    if (f.onFoot && f.push) {
      if (f.push.key !== this.pushKey) { this.pushKey = f.push.key; this.pushT = 0; }
      this.pushT += dt;
      if (this.pushT >= 1.5) {
        add(this.fire('push:' + f.push.key, 90, now, { source: 'push-help',
          shor: 0, izzat: 2, at: now, key: f.push.key,
          cause: f.push.label + ' ko dhakka diya — gaon ne dekha' }));
        this.pushT = 0;
      }
    } else { this.pushT = 0; this.pushKey = ''; }

    return out;
  }

  /** Cause a refusing NPC can name; stale causes (>120s) fall back. */
  refusalCause(now: number): string {
    return this.lastCause && now - this.lastCauseAt <= 120
      ? this.lastCause : 'gaon bhar mein shor macha rakha hai';
  }

  /** Izzat gossip for the `again` pool; null below 25. */
  gossip(izzat: number): string | null {
    return izzat >= 50 ? 'Poora gaon kehta hai — daakiya aaya toh parcel pakka.'
      : izzat >= 25 ? 'Chaupal par tumhari baat hoti hai, achhi wali.'
      : null;
  }
}

/** Threshold-legible HUD Shor (was `Shor n/45` against a 100 cap). */
export function hudShor(shor: number): string {
  if (shor < 2) return '';
  const n = Math.round(shor);
  return shor > SHOR_REFUSAL
    ? 'Shor ' + n + ' · parcel band (' + Math.ceil((shor - SHOR_REFUSAL) / SHOR_DECAY) + 's)'
    : 'Shor ' + n + ' · ' + SHOR_REFUSAL + ' par parcel band';
}
