import { armTitle, onTitleClear, titleBlocking } from './titleGate.ts';
// Drive28 B55 (L9 B1): opening director — pure state
// Drive36 w08: "sixty-second" holds only for tap-W (~45-48s total;
// pure hold-W ~64-66s, gold tap-only by design, missions.test).
// machine, no DOM/THREE, so beats are unit-testable headless and
// main.ts only wires spawn/prompt/HUD/press-pickup to it.
//
// Beats (Master Plan v2 Table 1, adapted to shipped geography):
//   wake      on foot south of Dakghar forecourt, hero+buffalo+cycle
//             +sign in frame 1, temple bell strikes ~1.2s, no HUD
//   ramesh    Ramesh calls unprompted (one line, the only UI)
//   pickup    one marker to Dakghar; parcel lifts ONLY on press
//   ride      staged postal cycle -> first delivery to AMRO, named
//             recipient at Peepal wala ghar (107.6m from Dakghar;
//             Drive29 w10 placed her — was a doorstep substitute)
//   delivered Amro's dialogue teaches Izzat, pay toast confirms;
//             HUD fades in staged
//             (objective -> minimap -> full), second parcel is
//             forced across the canal (Nahar kinare ghar, z=-44)
//   done/off  director never speaks again
// Returning saves (deliveries>=1, or any save with no openingBeat)
// are 'off' from frame 1: zero opening. A save WITH an openingBeat
// resumes that beat (reload mid-opening).

export type OpeningBeat =
  | 'wake' | 'ramesh' | 'pickup' | 'ride' | 'rescued' | 'delivered' | 'done' | 'off';

export const FIRST_DOOR = 4;  // Peepal wala ghar (52.3,-31.4) — Amro's door
export const SECOND_DOOR = 5; // Nahar kinare ghar (0,-44), canal z~0
/** Drive29 w10: first recipient is a person, not a doorstep. Amro
 *  stands at the Peepal wala ghar door point; cast index in main. */
export const AMRO = { name: 'Amro', role: 'Peepal wali Amro',
  x: 52.3, z: -31.4, castIdx: 5 } as const;
/** Amro teaches Izzat in dialogue (L9 B1: reacts/pays/teaches). */
export const AMRO_TEACH: [string, string][] = [
  ['hero', 'Ram Ram Amro ji! Dakghar se aapka parcel laya hoon.'],
  ['npc', 'Waah beta, time par! Sun — yehi Izzat hai: shor kam, kaam time par. Gaon yaad rakhta hai, phir darwaze khulte hain.'],
];
export const RAMESH_LINE =
  'Ramesh: “Oye naye daakiya! Pehla parcel Dakghar se utha — peepal wali Amro ka hai.”';
/** Drive51 w18: minimum seconds Ramesh's line stays up. Walking
 *  straight at Dakghar ends wake (moved>1.5) with dakgharDist
 *  already <3.4, so the proximity exit fired next frame — the
 *  teaching line flashed ~1 frame. Proximity may only end the
 *  beat after this long; the 6s idle exit and the carrying exit
 *  (pressed E, acted on it) are unchanged. */
export const RAMESH_MIN_S = 3;

/** Drive30 w01 staged opening geography (world metres). Was: spawn
 *  (-13,50) on the shop's east wall plane facing west along the front
 *  face — sign edge-on, Seth 1.1m away, staged cycle (-15.2,46.8)
 *  INSIDE the shop footprint (x -23..-13, z 39.5..48.48), and the
 *  chase camera easing in from pickup dist/yaw, so frame 1 could sit
 *  in/against geometry (Drive29 worst frame spawn-fresh). Now the
 *  hero stands south of the forecourt facing the door/sign, buffalo
 *  grazing left of the door path (step around her — immovable),
 *  postal cycle right, postbox behind it. Camera snaps behind the
 *  hero at on-foot dist (ChaseCamera.snapTo) before frame 1.
 *  Angles/distances gated in opening.test.ts. */
export const OPENING_STAGE = {
  spawn: { x: -16.2, z: 54.0 },
  /** face Dakghar door/sign (-18, 48.5) */
  heading: Math.atan2(-18 - -16.2, 48.5 - 54.0),
  cycle: { x: -15.9, z: 52.2, heading: Math.PI / 2 }, // facing east, ready
  // Drive32 w02: was (-19.7,50.4) — capsule east end reached x-18.5,
  // inside the door column (x-18.9..-17.1) and on the spawn->door
  // path: black blob blocking the doorway in Drive31b-01/03/04. Now
  // west on the forecourt apron, still side profile head-east, 22.5deg
  // left of frame-1 axis (camera-measured), capsule east edge x~-20.2
  // clears the door column by >1.2m. Look-up beat still fires: hero
  // passes <5m on the door path (pickup fallback regardless).
  buffalo: { x: -21.3, z: 51.2, yaw: 1.45 }, // w03 yaw: true E-W profile to spawn cam (was 1.2, head quartering away)
  // Drive32 w02: horse was home-jittered around (-24,54), centre
  // 43.7deg off the frame-1 axis = exactly the 16:9 half-FOV, cropped
  // at the left edge (Drive31b-01). Staged deterministically at
  // 34.5deg left, profile head-east; body edge ~40deg, fully in frame.
  // West of the buffalo with capsule clearance, clear of dung stack
  // (-26,50) and house-b-nw east edge (~-27.5).
  horse: { x: -23.8, z: 52.0, yaw: 1.85 }, // w03 yaw: profile, head ENE toward hero (was 1.15, rump to camera)
  sign: { x: -18, z: 48.89 }, // Drive34: GLB fascia (DAKGHAR_SIGNS)
  bellAt: 1.2, // seconds into wake: temple bell, once
  ramesh: { x: -15.4, z: 49.8 } // integrator: w31 -14.2,50.4 was 27deg off frame-1 cam, failed its own gate, // w31 staged in frame 1
} as const;
export type OpeningEvent = 'templeBell' | 'buffaloLook' | 'rescue';
export type RescueReason = 'timeout' | 'wander' | 'vehicle' | 'cycle';
// Drive36 w08: pickupS 60->45, idle HUD suppression 69s->54s.
export const OPENING_RESCUE = { pickupS: 45, rideS: 120, totalS: 150,
  wrongVehicleS: 4, farS: 3, lostCycleS: 5,
  wanderM: 55, targetFarM: 150, cycleFarM: 45 } as const;

/** w21: 8-way screen-relative bearing glyph for the opening prompt.
 *  The HUD/minimap (and their bearing arrow) are suppressed for the
 *  whole first ride, so "Amro · 105m" gave distance with NO direction
 *  across a 107.6m canal-crossing route — the 60s opening was blind.
 *  deg: 0 = ahead (camera), +90 = screen-right, 180 = behind. */
export function bearingArrow(deg: number): string {
  if (!Number.isFinite(deg)) return '↑';
  const arrows = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'];
  return arrows[((Math.round(deg / 45) % 8) + 8) % 8];
}

const BEATS: OpeningBeat[] = ['wake', 'ramesh', 'pickup', 'ride', 'rescued', 'delivered', 'done', 'off'];

/** Decide the starting beat from save shape. `saved` is the raw
 *  (clamped-in-main) save object or null; `forceFresh` = ?fresh. */
export function openingStartBeat(saved: any, forceFresh: boolean): OpeningBeat {
  if (forceFresh || !saved) return 'wake';
  const b = saved.openingBeat;
  if (BEATS.includes(b)) {
    if (b === 'done' || b === 'off') return 'off';
    // Delivered already but beat not closed: finish the fade-in.
    if ((saved.deliveries | 0) >= 1 && b !== 'delivered') return 'delivered';
    return b;
  }
  return 'off'; // legacy/returning save: never replay the opening
}

export interface OpeningCtx {
  carrying: boolean;
  deliveries: number;
  /** metres moved from spawn (wake ends early if player walks) */
  moved: number;
  /** distance to Dakghar parcel point */
  dakgharDist: number;
  /** distance to staged buffalo (w01 look-up beat); omit = far */
  buffaloDist?: number;
  /** w31 rescue ctx; omit = no trigger (old callers/tests) */
  onFoot?: boolean;
  vehicleId?: string;
  targetDist?: number; // metres to current objective
  cycleDist?: number; // metres to nearest cycle (Infinity = lost)
}

export class OpeningDirector {
  beat: OpeningBeat;
  t = 0; // seconds in current beat
  rescueReason: RescueReason | null = null; // w31, for trace/say
  private total = 0; // w31 seconds HUD-suppressed this session
  private wrongT = 0; private farT = 0; private cycleT = 0; // w31 grace timers
  private events: OpeningEvent[] = [];
  private bellFired = false;
  private buffaloFired = false;
  private holdTitle = false;
  constructor(start: OpeningBeat) { this.beat = start;
    // Resumed past wake: bell already struck in the earlier session.
    if (start !== 'wake') this.bellFired = true;
    // First visit waits on a click/key so the wake bell is inside a
    // gesture (autoplay). Node tests have no document, so they don't hold.
    if (start === 'wake' && titleBlocking()) {
      this.holdTitle = true;
      onTitleClear(() => { this.holdTitle = false; this.t = 0; this.total = 0; });
      armTitle();
    } }
  /** One-shot ambient beats for main to render (bell audio, buffalo
   *  look-up). Drained by caller; each fires at most once. */
  takeEvents(): OpeningEvent[] { const e = this.events; this.events = []; return e; }
  get active() { return this.beat !== 'off' && this.beat !== 'done'; }
  get rescued() { return this.beat === 'rescued'; } // w31 HUD back, beat still owns teach/pay
  /** Drive51 w18: parcel before vehicle. The staged cycle stands
   *  1.8m from spawn, inside E-enter range, while the parcel is
   *  5.0m away — E at spawn mounted the cycle and skipped the
   *  parcel entirely (prompt never promised it; one-prompt rule).
   *  main's tryEnter refuses while this holds, and (Drive51 w21)
   *  switchVehicle too — 1-6/touch gaadi was the same skip.
   *  Ride/rescued and
   *  later beats are free: carrying, or rescue already gave up
   *  scripting the player. */
  enterBlocked(carrying: boolean): boolean {
    return !carrying && (this.beat === 'wake' || this.beat === 'ramesh'
      || this.beat === 'pickup');
  }
  /** HUD/minimap hidden through wake/pickup. Ride keeps the map and
   *  route arrow up across the canal; rescue still runs (scripted). */
  get suppressHud() {
    return this.holdTitle || this.beat === 'wake' || this.beat === 'ramesh'
      || this.beat === 'pickup';
  }
  private get scripted() {
    return this.suppressHud || this.beat === 'ride';
  }
  /** Staged fade-in after delivery: 0 none, 1 HUD, 2 +minimap, 3 full. */
  get hudStage(): number {
    if (this.suppressHud) return 0;
    if (this.beat !== 'delivered' && this.beat !== 'rescued') return 3;
    return this.t < 1.5 ? 1 : this.t < 3.5 ? 2 : 3;
  }
  private go(b: OpeningBeat) { this.beat = b; this.t = 0; }
  private rescue(reason: RescueReason) {
    if (!this.scripted) return;
    this.rescueReason = reason; this.go('rescued');
    this.events.push('rescue'); }
  update(dt: number, c: OpeningCtx) {
    if (!this.active || !Number.isFinite(dt) || dt <= 0) return;
    if (this.holdTitle) return;
    this.t += dt;
    if (this.scripted) this.total += dt; // w31 total cap
    // Drive30 w01 ambient beats, deterministic (was: bell on the
    // soundscape rng 2-15s, buffalo wherever its wander took it).
    // Bell strikes in wake; walking off early carries it into ramesh
    // rather than losing it. Buffalo looks up as the hero closes in
    // (or at pickup, whichever first) — she never moves for him.
    if (!this.bellFired && (this.beat === 'ramesh'
        || (this.beat === 'wake' && this.t >= OPENING_STAGE.bellAt))) {
      this.bellFired = true; this.events.push('templeBell'); }
    if (!this.buffaloFired && this.beat !== 'ride' && this.beat !== 'delivered'
        && this.beat !== 'rescued'
        && ((c.buffaloDist ?? 99) < 5 || this.beat === 'pickup')) {
      this.buffaloFired = true; this.events.push('buffaloLook'); }
    switch (this.beat) {
      case 'wake':
        if (c.carrying) this.go('ride');
        else if (this.t >= 3 || c.moved > 1.5) this.go('ramesh');
        break;
      case 'ramesh':
        if (c.carrying) this.go('ride');
        else if (this.t >= 6 || (this.t >= RAMESH_MIN_S && c.dakgharDist < 3.4)) this.go('pickup'); // w01 spawn 4.9m out; w18 min-display, no 1-frame flash
        break;
      case 'pickup':
        if (c.carrying) this.go('ride');
        break;
      case 'ride':
        if (c.deliveries >= 1 && !c.carrying) this.go('delivered');
        break;
      case 'rescued': // w31: HUD back, but Amro teach/pay still ahead
        if (c.deliveries >= 1 && !c.carrying) this.go('delivered');
        break;
      case 'delivered':
        if (this.t >= 8) this.go('done');
        break;
    }
    // w31 rescue checks run AFTER normal transitions, so picking up
    // or delivering on the boundary frame wins over the timeout.
    // Grace timers reset the moment the condition clears (accidental
    // 1-6 press, brief detour, walking the last stretch to Amro).
    if (this.scripted) {
      const R = OPENING_RESCUE;
      this.wrongT = c.onFoot === false && c.vehicleId && c.vehicleId !== 'cycle'
        ? this.wrongT + dt : 0; // hijack / 1-6 switch before delivery
      this.farT = (!c.carrying && c.dakgharDist > R.wanderM)
        || (c.carrying && (c.targetDist ?? 0) > R.targetFarM)
        ? this.farT + dt : 0; // wandered off the scripted route
      this.cycleT = this.beat === 'ride' && c.carrying && c.onFoot
        && (c.cycleDist ?? 0) > R.cycleFarM && (c.targetDist ?? 0) > 30
        ? this.cycleT + dt : 0; // lost the cycle, Amro still far
      if (this.wrongT >= R.wrongVehicleS) this.rescue('vehicle');
      else if (this.farT >= R.farS) this.rescue('wander');
      else if (this.cycleT >= R.lostCycleS) this.rescue('cycle');
      else if ((this.beat === 'pickup' && this.t >= R.pickupS)
          || (this.beat === 'ride' && this.t >= R.rideS)
          || this.total >= R.totalS) this.rescue('timeout');
    }
  }
  /** The ONE prompt allowed on screen during the opening, or null.
   *  `near` = press-parcel is legal right now (main computes range/
   *  speed); `targetDist` = metres to current objective. */
  prompt(o: { coarse: boolean; near: boolean; carrying: boolean;
              onFoot: boolean; targetDist: number; targetName: string;
              bearingDeg?: number; // w21 camera-relative, see bearingArrow
              enterNear?: boolean; // w21 a legal vehicle-enter is in reach
              tooFast?: boolean; // w21 in parcel range, too fast to press
              // Drive44 w13: CURRENT binding labels (main passes
              // bindingLabel(settings,...)); omitted = defaults.
              // Coarse ignores them: touch E/F buttons emit canonical
              // codes and are labelled E/F whatever the remap.
              labels?: { enter?: string; exit?: string; talk?: string } }): string | null {
    const enter = o.labels?.enter ?? 'E', exit = o.labels?.exit ?? 'F',
      talk = o.labels?.talk ?? 'T';
    const press = o.coarse ? 'Tap' : enter;
    const dist = Math.max(0, Math.round(o.targetDist));
    const arrow = o.bearingDeg === undefined ? '' : ' ' + bearingArrow(o.bearingDeg);
    switch (this.beat) {
      case 'wake': return null; // no UI at all
      case 'ramesh':
        // w18: min-display must not hide a live parcel press —
        // at the step during the hold, the press rides under the line.
        return o.near ? RAMESH_LINE + '\n' + press + ' — parcel uthao'
          : RAMESH_LINE;
      case 'pickup':
        if (o.near) return `${press} — parcel uthao`;
        if (o.tooFast) return 'Dheere! Parcel uthane ruko';
        return `Dakghar${arrow} — parcel uthao · ${dist}m`;
      case 'ride':
        if (o.near) return o.coarse ? `Tap — ${o.targetName} se baat karo`
          : `${talk} — ${o.targetName} se baat karo`;
        if (!o.onFoot && o.targetDist < 6) return `${o.coarse ? 'Tap F' : exit} — utar ke parcel do`;
        // w21: entering was never taught in the opening (vehicle
        // prompt + hint both suppressed) — name the key/button.
        if (o.onFoot && o.enterNear)
          return `${o.coarse ? 'Tap E' : enter} — gaadi pe baitho · ${o.targetName}${arrow} ${dist}m`;
        return o.onFoot && o.targetDist > 25
          ? `Cycle pe baitho (${o.coarse ? 'E dabao' : enter}) — dabaye rakho (par), dabaa-dabaa gold — ${o.targetName}${arrow} · ${dist}m`
          : `${o.targetName}${arrow} · ${dist}m`;
      default: return null; // delivered/done/off: normal prompts resume
    }
  }
}
