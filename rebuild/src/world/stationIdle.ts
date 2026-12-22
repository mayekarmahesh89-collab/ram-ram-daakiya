// Drive44 w14: station-NPC idle beats, pure schedule law (no three).
//
// W12 worst: the three station cast members (the ones who do not
// stroll) had one-note idle life — Tau Ramphal played Farm_Watering
// forever, Seth Banwari toggled Pour_Chai/Interact on a metronomic
// 9 s clock, Amro stood in permanent Idle_Loop. A player who watches
// any of them for half a minute sees the loop, not a person.
//
// Fix is authored beats, not randomness: each station has a fixed
// cycle of named beats (work / rest / talk / greet) with irregular
// durations, a facing offset and a clip rate, so the same clip read
// twice in a cycle is a different moment (watering the far row
// slower, turned toward the sarson, vs the near row brisk). Pure
// function of (name, simT, phase): deterministic for captures, no
// state to save, phase (cast index stagger in main) desyncs the
// three cycles and their lengths (44.6 / 55.5 / 41.5 s) share no
// small common period, so they never fall into lockstep.
//
// Beat durations are near whole multiples of the shipped clip loops
// (GLB probe: Farm_Watering 3.8 s, Pour_Chai 2.2, Interact 2.0,
// Idle_Talking_Loop 2.933, Idle_Loop 2.5, RamRam_Greeting 1.8) at
// the beat rate, so cuts land near a loop boundary instead of
// mid-gesture. Only clips that exist in that NPC's GLB are authored
// (farmer has no talking loop; woman has no work clip) — the test
// pins the inventory so a beat can never silently fall back to
// Idle_Loop in setAnim.
//
// Attentive: when the player stands close on foot the station NPC
// pauses the beat and faces them in plain Idle (main already turns
// the body to a nearby on-foot player). Without it Seth kept pouring
// chai at a customer standing at his counter and Amro kept chatting
// to the lane with the daakiya in front of her. The latch has
// hysteresis so boundary jitter cannot flip the clip every frame.
export interface StationBeat {
  id: string;        // authored moment, unique within the cycle
  clip: string;      // must exist in that NPC's GLB (test-pinned)
  dur: number;       // seconds this beat owns the idle
  rate: number;      // clip rate: same clip, different energy
  yawOff: number;    // facing offset from station anchor, rad
}

const B = (id: string, clip: string, dur: number, rate: number,
  yawOff: number): StationBeat => ({ id, clip, dur, rate, yawOff });

export const STATION_BEATS: Record<string, readonly StationBeat[]> = {
  // Tau at the field edge: waters a row, rests and reads the sarson,
  // waters the next row turned the other way, greets the lane once,
  // rests in shade, waters slow, checks the road. Watering is ~61%
  // of the cycle (was 100%), never more than 11.4 s unbroken.
  'Tau Ramphal': [
    B('water-near-row', 'Farm_Watering', 11.4, 1.0, -0.35),
    B('rest-sarson', 'Idle_Loop', 5.4, 0.92, 0.45),
    B('water-far-row', 'Farm_Watering', 7.2, 1.06, 0.20),
    B('greet-lane', 'RamRam_Greeting', 1.8, 1.0, 0.60),
    B('rest-shade', 'Idle_Loop', 5.7, 0.88, -0.55),
    B('water-slow-row', 'Farm_Watering', 8.1, 0.94, -0.10),
    B('look-road', 'Idle_Loop', 5.0, 1.0, 0.10),
  ],
  // Seth behind the counter: pours, ledger, calls a customer in,
  // rests, pours brisk, stocks the shelf, greets a regular, pours
  // slow, haggles, rests. Replaces the 9 s Pour/Interact toggle:
  // four clips, no beat over 7.2 s, durations all over the place.
  'Seth Banwari': [
    B('pour-kulhad', 'Pour_Chai', 6.6, 1.0, -0.25),
    B('ledger', 'Interact', 6.3, 0.95, 0.30),
    B('call-customer', 'Idle_Talking_Loop', 5.9, 1.0, -0.50),
    B('rest-counter', 'Idle_Loop', 5.6, 0.90, 0.15),
    B('pour-brisk', 'Pour_Chai', 4.1, 1.08, -0.10),
    B('stock-shelf', 'Interact', 6.7, 0.90, 0.55),
    B('greet-regular', 'RamRam_Greeting', 1.8, 1.0, -0.45),
    B('pour-slow', 'Pour_Chai', 7.2, 0.92, 0.0),
    B('haggle', 'Idle_Talking_Loop', 5.6, 1.05, 0.35),
    B('rest-street', 'Idle_Loop', 5.7, 0.88, -0.20),
  ],
  // Amro at the peepal door: the woman GLB has no work clip, so her
  // life is door-watch / neighbour baat / shade rest / a short
  // call across the lane / greet, told apart by facing and rate.
  // Talking is ~37% (was 0%), idle ~58% (was 100%), and no idle
  // stretch runs past 8.5 s unbroken (wrap included).
  'Amro': [
    B('door-watch', 'Idle_Loop', 7.5, 1.0, -0.40),
    B('neighbour-baat', 'Idle_Talking_Loop', 6.2, 0.95, 0.50),
    B('peepal-rest', 'Idle_Loop', 8.5, 0.88, 0.15),
    B('call-across', 'Idle_Talking_Loop', 2.8, 1.05, -0.60),
    B('greet-passer', 'RamRam_Greeting', 1.8, 1.0, -0.30),
    B('lane-watch', 'Idle_Loop', 8.2, 0.92, 0.35),
    B('sarson-baat', 'Idle_Talking_Loop', 6.5, 0.90, 0.20),
  ],
};

export const stationCycle = (name: string): number =>
  (STATION_BEATS[name] ?? []).reduce((s, b) => s + b.dur, 0);

/** Beat owning time t for a station NPC, or null for anyone else
 *  (strollers, Dadi, carriers, drivers keep their existing idle).
 *  Exact-name match: Balwan/Kamla reuse the farmer/woman GLBs as
 *  grass carriers and must not inherit a station cycle. */
export function stationBeat(name: string, t: number, phase = 0,
    attentive = false): StationBeat | null {
  const beats = STATION_BEATS[name];
  if (!beats) return null;
  if (attentive)
    return { id: 'attentive', clip: 'Idle_Loop', dur: 0, rate: 0.95, yawOff: 0 };
  const cycle = stationCycle(name);
  const tt = Number.isFinite(t) ? t : 0;
  const pp = Number.isFinite(phase) ? phase : 0;
  let x = (tt + pp) % cycle;
  if (x < 0) x += cycle;
  for (const b of beats) {
    if (x < b.dur) return b;
    x -= b.dur;
  }
  return beats[beats.length - 1]; // float dust at the cycle seam
}

// Drive56 w09: beat facing turn. yawOff jumps up to 1.15 rad
// (Tau greet-lane .60 -> rest-shade -.55; Seth stock-shelf .55
// -> greet-regular -.45 steps 1.00, Amro door-watch -.40 ->
// neighbour-baat .50 steps .90) in the same frame
// the clip cuts: the new gesture (pour/greet/water) started
// facing the old task's direction, then the whole body pivoted
// on planted feet through it (main yaw ease dt*3.2, ~1 s to
// settle). Blend yawOff with a smoothstep centred on each beat
// boundary (+-0.45 s, vs the .3 s clip crossfade): the turn
// starts as the old gesture reaches its loop boundary and
// finishes just after the new clip starts, so facing is never
// a full jump behind the gesture and wantYaw is continuous.
// Shortest beat is 1.8 s > 2*0.45, so windows never overlap and
// mid-beat facing is exactly the authored offset. Pure.
export const BEAT_TURN_HALF = 0.45; // s each side of a boundary
export function stationBeatYaw(name: string, t: number, phase = 0,
    attentive = false): number | null {
  const beats = STATION_BEATS[name];
  if (!beats) return null;
  if (attentive) return 0;
  const cycle = stationCycle(name);
  const tt = Number.isFinite(t) ? t : 0;
  const pp = Number.isFinite(phase) ? phase : 0;
  let x = (tt + pp) % cycle;
  if (x < 0) x += cycle;
  const smooth = (u: number) => u * u * (3 - 2 * u);
  for (let i = 0; i < beats.length; i++) {
    const b = beats[i];
    if (x >= b.dur) { x -= b.dur; continue; }
    const prev = beats[(i + beats.length - 1) % beats.length];
    const next = beats[(i + 1) % beats.length];
    if (x < BEAT_TURN_HALF) { // head: finishing prev -> this turn
      const s = smooth((BEAT_TURN_HALF + x) / (2 * BEAT_TURN_HALF));
      return prev.yawOff + (b.yawOff - prev.yawOff) * s;
    }
    const remain = b.dur - x;
    if (remain < BEAT_TURN_HALF) { // tail: starting this -> next
      const s = smooth((BEAT_TURN_HALF - remain) / (2 * BEAT_TURN_HALF));
      return b.yawOff + (next.yawOff - b.yawOff) * s;
    }
    return b.yawOff;
  }
  return beats[beats.length - 1].yawOff; // float dust at the seam
}

// Attentive latch: engage inside 4.2 m (just outside the 3.2 m talk
// prompt, so they have already paused when the prompt appears),
// release past 5.0 m. Spawn is 6.2 m from Seth / 8.4 m from Tau, so
// the opening frame keeps its authored idle life.
export const ATTENTIVE_ENTER = 4.2;
export const ATTENTIVE_EXIT = 5.0;
export function attentiveLatch(prev: boolean, dist: number): boolean {
  if (!Number.isFinite(dist)) return false;
  return prev ? dist < ATTENTIVE_EXIT : dist < ATTENTIVE_ENTER;
}
