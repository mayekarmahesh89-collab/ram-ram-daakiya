// Drive93 lane-animals: pure gait tables + hoof-event law (no THREE,
// no DOM) so the numeric gait spec is testable without the renderer
// (animals.ts imports three; this module does not). Tables moved
// verbatim from animals.ts, which re-exports them — single source,
// shaders still hardcode mirrors (pinned by animals.test.ts).
// Leg order everywhere: FL FR RL RR. u = fract(cyc - off + .25)
// for horse/goat/dog, u = fract(cyc - off) for bovine; u=0 is
// touchdown, u=duty is liftoff.
import { horseGaitLaw } from './horseRide.ts';
const sstep = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t); };

/** Drive38 A01 / Drive62 lane08 horse footfall offsets (fraction of
 *  stride cycle): walk lateral sequence RL,FL,RR,FR quarter-cycle
 *  apart; trot diagonal pairs; canter 3-beat; transverse gallop
 *  RL,RR,FL,FR (right lead). */
export const HORSE_PHASES = { walk: [.25, .75, 0, .5],
  trot: [0, .5, .5, 0], canter: [.33, .66, 0, .33],
  gallop: [.45, .55, 0, .1] };
export function horsePhaseOffsets(amp: number): number[] {
  const tb = sstep(.47, .54, amp), cb = sstep(.575, .62, amp),
    gb = sstep(.65, .69, amp);
  return HORSE_PHASES.walk.map((w, i) => {
    const trot = w + (HORSE_PHASES.trot[i] - w) * tb;
    const canter = trot + (HORSE_PHASES.canter[i] - trot) * cb;
    return canter + (HORSE_PHASES.gallop[i] - canter) * gb; });
}
/** Horse duty (stance fraction) from amp, mirror of the shader and
 *  of HORSE_GAIT_PTS in horseRide.ts: .60 walk, .40 trot, .28
 *  canter/gallop, .18 at the 60 km/h sprint (stance ~82 ms). */
export function horseDuty(amp: number): number {
  return amp < .55 ? .60 + (.40 - .60) * sstep(.46, .55, amp)
    : amp < .62 ? .40 + (.28 - .40) * sstep(.55, .62, amp)
    : amp < .70 ? .28 + (.23 - .28) * sstep(.62, .70, amp)
    : .23 + (.18 - .23) * sstep(.70, .80, amp);
}
/** Drive44 w07 goat/dog duty from amp (shader mirror). */
export function gaitDuty(amp: number): number {
  return Math.max(.30, Math.min(.60, 1.168 - 1.4 * amp));
}
export function boundBlend(amp: number): number {
  // Drive93: was (amp-.44)/.16 — bound started before the trot
  // blend finished (amp .50), so a trotting dog's diagonal pairs
  // were smeared .10-.16 cycle apart and pure trot never existed.
  // Bound now starts where trot completes; flee amp .61-.62 still
  // reaches ~1. Shader mirror: bound=smoothstep(.50,.62,amp).
  const u = Math.max(0, Math.min(1, (amp - .50) / .12));
  return u * u * (3 - 2 * u);
}
/** Drive42 w09 goat/dog footfalls: 4-beat walk -> diagonal trot ->
 *  dog transverse gallop / goat pronk, blended by amp. */
export function smallStockPhaseOffsets(sp: 'goat' | 'dog',
    amp: number): number[] {
  const walk = [.25, .75, 0, .5], trot = [0, .5, .5, 0]; // FL FR RL RR
  const bound = sp === 'dog' ? [.42, .50, 0, .08] : [0, 0, 0, 0];
  const u = Math.max(0, Math.min(1, (amp - .42) / .08));
  const tb = u * u * (3 - 2 * u), bb = boundBlend(amp);
  return walk.map((w, i) =>
    (w + (trot[i] - w) * tb) * (1 - bb) + bound[i] * bb);
}
/** Bovine touchdown cycle fractions FL FR RL RR (u=fract(cyc-off),
 *  so touchdown cyc = off): lateral sequence, duty ~.61 at walk. */
export const BOVINE_OFFSETS = [.25, .75, 0, .5];

export type HoofKind = 'strike' | 'liftoff';
export interface HoofEvent { leg: number; kind: HoofKind; at: number }
/** Drive93: hoof strike/liftoff events crossed between two gait
 *  cycle positions (cycles, any real; forward motion only, delta
 *  in (0,.5] — a bigger jump is a teleport/reset, not footfalls).
 *  shift = -.25 horse/goat/dog, 0 bovine (see header). Events are
 *  the ONLY moments dust may spawn: a continuous emitter reads as
 *  smoke, real dust kicks at plant and especially at push-off. */
export function hoofEvents(prevCyc: number, cyc: number,
    offsets: number[], duty: number, shift: number): HoofEvent[] {
  const d = cyc - prevCyc;
  if (!(d > 0) || d > .5) return [];
  const out: HoofEvent[] = [];
  offsets.forEach((off, leg) => {
    for (const [kind, base] of [['strike', off + shift],
        ['liftoff', off + shift + duty]] as [HoofKind, number][]) {
      // first occurrence of base (mod 1) strictly after prevCyc
      const k = Math.floor(prevCyc - base) + 1;
      const at = base + k;
      if (at <= cyc) out.push({ leg, kind, at });
    }
  });
  return out.sort((a, b) => a.at - b.at);
}
/** Drive93 dust strength 0..1 for one hoof event. Nothing below a
 *  walk (a standing/grazing animal raises no dust); push-off
 *  (liftoff) kicks more than plant once galloping, plant dominates
 *  at trot where the diagonal pair lands together. Saturates by
 *  ~9 m/s so the 60 km/h sprint is a plume, not a white-out. */
export function hoofDustStrength(speed: number, kind: HoofKind): number {
  if (speed < 1.1) return 0;
  const base = Math.min(1, (speed - 1.1) / 7.9);
  const kick = kind === 'liftoff'
    ? .55 + .65 * sstep(3.5, 9, speed)
    : 1.05 - .45 * sstep(3.5, 9, speed);
  return Math.min(1, base * kick);
}
/** Feet on the ground at cycle fraction cyc (u convention above). */
export function supportCount(cyc: number, offsets: number[],
    duty: number, shift: number): number {
  let n = 0;
  for (const off of offsets) {
    const u = ((cyc - off - shift) % 1 + 1) % 1;
    if (u < duty) n++;
  }
  return n;
}
/** Drive93 tail lag (m of lateral tip sway), pure mirror of the
 *  horse shader tail term: the tail streams behind the spine
 *  pitch (pitch ~ -sin(ph+1.2) at gallop) with ~1.1 rad phase lag
 *  instead of hanging rigid or swaying on the idle clock. Zero at
 *  walk/trot (idle swish owns those), full at sprint. */
export function horseTailLag(amp: number, ph: number): number {
  const galB = sstep(.56, .615, amp), sprintB = sstep(.62, .80, amp);
  return .055 * galB * (0.6 + 0.4 * sprintB) * Math.sin(ph - 1.1);
}

// --- moved verbatim from animals.ts (Drive93) ---
export function quadrupedLegPose(u: number, amp: number, duty: number,
    foldMax = Math.min(.70, amp * 1.25)) { // Drive64: no .35 floor — envelope-ramp amp folds proportionally
  const uu = ((u % 1) + 1) % 1;
  let f: number, fold = 0;
  const stance = uu < duty;
  if (stance) f = 1 - 2 * uu / duty;
  else { const t = (uu - duty) / (1 - duty);
    f = -1 + 2 * t * t * (3 - 2 * t);
    fold = foldMax * Math.sin(Math.PI * t); }
  const rot = -Math.asin(Math.max(-1, Math.min(1, Math.sin(amp) * f)));
  const stretch = stance ? Math.min(1.12, 1 / Math.cos(rot)) : 1;
  return { rot, fold, stance, duty, stretch };
}

export function bovineGait(speed: number, leg: number) {
  const amp = Math.min(.58, .40 + speed * .06);
  const duty = Math.max(.52, Math.min(.64, 1.04 - amp));
  const rate = speed > 0
    ? Math.PI * speed * duty / (Math.max(.3, leg) * Math.sin(amp)) : 0;
  return { amp, rate, duty };
}

export function bovineLegPose(u: number, amp: number) {
  // Drive44 w07: delegates to the shared quadrupedLegPose (same
  // math bovine pioneered Drive37, now horse/goat/dog too).
  return quadrupedLegPose(u, amp,
    Math.max(.52, Math.min(.64, 1.04 - amp)));
}

export function horseSprintBlend(amp: number): number {
  return sstep(.62, .80, amp);
}

export function horseLegPose(u: number, amp: number) {
  return quadrupedLegPose(u, amp, horseDuty(amp));
}

export function horseBodyBob(spd: number, phase: number,
    breath = .5): number {
  if (spd <= .08) return (breath - .5) * .008;
  const amp = horseGaitLaw(spd).amp;
  let wSum = 0, drop = 0;
  for (const off of horsePhaseOffsets(amp)) {
    const pose = horseLegPose(phase / (Math.PI * 2) - off + .25, amp);
    if (!pose.stance) continue;
    wSum++; drop += 1 - Math.cos(pose.rot); }
  // Drive79 laneH suspension COM lift: was gallop-only
  // (spd>4.5, one half-wave), so at trot the barrel only ever
  // dropped (support-drop <=0) and never rose through the two
  // diagonal suspension phases (airborne cyc .15-.25/.65-.75 at
  // duty .40) — flat-bottomed bob under a posting rider; and at
  // gallop the gathered suspension (all hooves off cyc .48-.75
  // in the rendered footfall table) sat at lift 0 for a quarter
  // stride, body glued to the floor while airborne. Trot lift
  // is |sin| (peaks cyc .165/.665 = both suspensions, 25mm);
  // canter/gallop keeps the extended-suspension half-wave
  // (peak cyc .165, 30->90mm by sprint) plus a smaller gathered
  // bump (peak cyc .61, 35% of sprint lift). Walk unchanged
  // (trotB 0 at amp .46: no suspension at walk, drop only).
  const trotB = sstep(.47, .54, amp), galB = sstep(.56, .615, amp);
  const sprint = horseSprintBlend(amp);
  const liftAmp = .025 * trotB * (1 - galB)
    + (.03 + .06 * sprint) * galB;
  const liftWave = (1 - galB) * Math.abs(Math.sin(phase + .53))
    + galB * (Math.max(0, Math.sin(phase + .53))
      + .35 * sprint * Math.max(0, Math.sin(phase - 2.26)));
  return (wSum ? -Math.min(.018, .25 * 1.02 * drop / wSum) : 0)
    + liftAmp * liftWave;
}

export function horseHeadNod(amp: number, ph: number): number {
  const trotB = sstep(.47, .54, amp), galB = sstep(.56, .615, amp);
  const moveB = sstep(.03, .20, amp);
  return (.04 * Math.sin(ph * 2 + 1.1) * (1 - trotB)
    + .025 * Math.sin(ph * 2) * trotB * (1 - galB)
    - .07 * Math.sin(ph) * galB) * moveB; // Drive66: gallop fore td ph~4.4-5.0, nod max between them; trot 2x term fades out (was full at gallop, shifting peak)
}

export function horseBodyRoll(amp: number, ph: number): number {
  const trotB = sstep(.47, .54, amp), galB = sstep(.56, .615, amp);
  const moveB = sstep(.03, .20, amp);
  return -(.024 * (1 - trotB) + .012 * trotB * (1 - galB)
    + .004 * galB) * Math.cos(ph) * moveB;
}

export function horseBarrelShrink(amp: number, ph: number): number {
  return 1 - .12 * sstep(.56, .615, amp) * Math.max(0, -Math.sin(ph));
}

/** Drive94 turn bank (rad, local z-roll for writeMatrices). Was:
 *  horse matrix roll was slope-only and the shader barrel roll is
 *  gait-phase only, so a cantering/galloping horse cornered bolt
 *  upright — the single most visible "on rails" tell at speed
 *  (real bank at 60 km/h on a ~40 m radius is atan(v^2/rg) ~35deg;
 *  a horse also leans less than a bike, legs stay under the mass).
 *  Half the physics angle, capped 11.5deg, gated in from trot so
 *  walk pivots / turn-on-haunches stay level. Sign: yawRate>0 is
 *  a right turn (forward (sin,cos), right (cos,-sin) — see
 *  slopePitchRoll), right side is local +x, and positive z-roll
 *  lifts +x, so leaning INTO a right turn is negative roll.
 *  Whole-body matrix roll pivots at the ground origin between
 *  the hooves: at the cap the outer hoof lifts ~3.5 cm — inside
 *  the suspension bob already in the gait, and far less wrong
 *  than cornering upright. */
export function horseTurnLean(speed: number, yawRate: number): number {
  const gate = sstep(1.8, 4.5, Math.abs(speed));
  if (!gate || !isFinite(yawRate)) return 0;
  const lean = Math.atan(Math.abs(speed) * yawRate / 9.81) * .5;
  return -Math.max(-.20, Math.min(.20, lean)) * gate;
}

/** Drive94 herd alarm: what a bystander animal does when a
 *  herd-mate is shoved or hit. Was: nothing — shove/hitTest moved
 *  only the victim (the witness field is for village NPCs), so a
 *  goat could be knocked down beside grazing herd-mates who never
 *  lifted a head, and a yelping dog scattered nobody. Real stock:
 *  small stock bolts from a close violent incident, big stock and
 *  horses go head-up alert (they do not flee a herd-mate's
 *  trouble), distance and severity scale both. severity 0..1
 *  (shove ~.75, vehicle hit .5-1 by speed). Pure + deterministic:
 *  no rng draws, so staging sequences elsewhere cannot shift. */
export type AlarmReaction = 'flee' | 'look' | 'none';
export function alarmReaction(
    sp: 'buffalo' | 'cow' | 'horse' | 'goat' | 'dog',
    dist: number, severity: number): AlarmReaction {
  const sev = Math.max(0, Math.min(1, severity));
  if (sev <= 0 || !isFinite(dist)) return 'none';
  if (sp === 'dog' || sp === 'goat') {
    if (dist <= 3 + 4 * sev) return 'flee'; // 6 m shove, 7 m hit
    return dist <= 9 + 5 * sev ? 'look' : 'none';
  }
  const lookR = sp === 'horse' ? 10 + 6 * sev : 8 + 4 * sev;
  return dist <= lookR ? 'look' : 'none';
}
/** Drive94 alarm bolt direction: away from the incident, fanned
 *  +-0.35 rad by seed parity so a scattering pair does not bolt
 *  in lockstep down one line (same seed-tiebreak idiom as the
 *  dodge/horn laws). Unit vector. */
export function alarmFleeDir(ax: number, az: number,
    ix: number, iz: number, seed: number): { dx: number; dz: number } {
  let dx = ax - ix, dz = az - iz;
  const d = Math.hypot(dx, dz);
  if (d < 1e-6) { dx = Math.sin(seed); dz = Math.cos(seed); }
  else { dx /= d; dz /= d; }
  const fan = (Math.floor(seed) % 2 ? 1 : -1) * .35;
  const c = Math.cos(fan), s = Math.sin(fan);
  return { dx: dx * c - dz * s, dz: dx * s + dz * c };
}
