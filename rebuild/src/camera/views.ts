// Drive65 laneF: driving camera views + speed-feel cue, pure numbers.
//
// Worst gap found: hood/driver views were ONE rigid anchor for the
// whole fleet (main.ts: fwd 1.6/.2, side +.38, up 1.15/1.35). Local
// +X is LEFT/passenger (seated.ts: driver -X), so the "driver" eye
// sat on the passenger side of every cab, 1.34 m BEHIND the truck
// seat (seat z 1.54, eye z .2: inside the cab rear/cargo), .73 m
// behind the lorry seat, .68 m ahead of the tractor seat inside the
// wheel/bonnet, and at y 1.35 in a truck whose head top is 2.04 /
// roof 2.295 — canopy/cab/hero occlusion made 2 of 5 views unusable
// on most of the fleet, and the hero (never hidden) filled the
// centre of the rest. Anchors below are per-vehicle, derived from
// the measured SEAT sockets (world/seated.ts) and FOOTPRINT
// half-lengths (main.ts): driver eye = seat + ~.58 up / ~.1-.22 fwd
// on the driver's own x; hood eye = over the bonnet/front cowl,
// inside the footprint nose. Hero is hidden in hood/driver (head
// would occlude the centre; GTA first-person does the same) and
// restored in chase/close/top/on-foot/riding/dialogue/entry.
import type { VehicleId } from '../sim/vehicles.ts';
import { speedShakeHz, effortShakeAmp } from './chase.ts'; // Drive68 lane08 rigid freq; Drive70 lane09 effort shake

export const CAM_VIEWS = ['chase', 'close', 'hood', 'driver', 'top'] as const;
export type CamView = typeof CAM_VIEWS[number];

export function nextCamView(cur: number, dir: 1 | -1): number {
  const n = CAM_VIEWS.length;
  return ((cur + dir) % n + n) % n;
}

export interface ViewAnchor {
  /** Vehicle-local eye: x driver(-)/passenger(+), y up, z fwd. */
  eye: [number, number, number];
  /** Look target drops this far below eye height at 12 m ahead. */
  lookDrop: number;
}

// seat (x,y,z) -> driver eye / hood eye. SEAT: cycle (0,.87,-.27)
// scooter (0,.87,-.08) tractor (0,1.37,-.48) auto (0,.680,.28) Drive126
// pickup (-.414,.698,.164) Drive86 x1.09 truck (-.45,1.12,1.54) sedan (-.43,.585,-.04)
// lorry (-.33,.712,.93) bike (0,.785,-.30). Drive71 lane11: sedan
// eye x -.39->-.43 onto the Drive66 seat/wheel centre (was the
// only eye off its seat x, 4cm toward the passenger). Nose (half+r): cycle .77
// scooter .90 tractor 1.80 auto 1.35 pickup 2.35 truck 3.20
// sedan 2.04 lorry 1.93 bike .96 — every hood eye sits behind it.
const ANCHORS: Record<VehicleId, { hood: ViewAnchor; driver: ViewAnchor }> = {
  cycle:   { driver: { eye: [0, 1.42, -.05], lookDrop: .8 },
             hood:   { eye: [0, 1.12, .62], lookDrop: 1.0 } },
  scooter: { driver: { eye: [0, 1.42, .10], lookDrop: .8 },
             hood:   { eye: [0, 1.18, .78], lookDrop: 1.0 } },
  tractor: { driver: { eye: [0, 1.95, -.30], lookDrop: .9 },
             hood:   { eye: [0, 1.78, 1.45], lookDrop: 1.1 } },
  auto:    { driver: { eye: [0, 1.34, .42], lookDrop: .8 },
             hood:   { eye: [0, 1.30, 1.05], lookDrop: 1.0 } },
  pickup:  { driver: { eye: [-.414, 1.22, .25] /* Drive90: x follows Drive86 scaled seat (was -.38) */, lookDrop: .8 },
             hood:   { eye: [0, 1.28, 2.05], lookDrop: 1.0 } },
  truck:   { driver: { eye: [-.45, 1.72, 1.64], lookDrop: .9 },
             hood:   { eye: [0, 2.02, 2.95], lookDrop: 1.1 } },
  sedan:   { driver: { eye: [-.43, 1.18, .12], lookDrop: .8 },
             hood:   { eye: [0, 1.12, 1.78], lookDrop: 1.0 } },
  lorry:   { driver: { eye: [-.33, 1.30, 1.03], lookDrop: .9 },
             hood:   { eye: [0, 1.72, 1.72], lookDrop: 1.1 } },
  bike:    { driver: { eye: [0, 1.38, -.08], lookDrop: .8 },
             hood:   { eye: [0, 1.15, .72], lookDrop: 1.0 } },
  bus:     { driver: { eye: [-.65, 1.95, 3.55], lookDrop: .9 },
             hood:   { eye: [0, 2.30, 4.45], lookDrop: 1.2 } },
  ptruck:  { driver: { eye: [-.55, 2.05, 2.50], lookDrop: .9 },
             hood:   { eye: [0, 2.35, 3.55], lookDrop: 1.1 } },
  thar:    { driver: { eye: [-.42, 1.55, .20], lookDrop: .8 },
             hood:   { eye: [0, 1.45, 1.85], lookDrop: 1.0 } },
  rpickup: { driver: { eye: [-.45, 1.52, .40], lookDrop: .8 },
             hood:   { eye: [0, 1.42, 2.25], lookDrop: 1.0 } },
  willys:  { driver: { eye: [-.38, 1.36, -.45], lookDrop: .8 },
             hood:   { eye: [0, 1.30, 1.45], lookDrop: 1.0 } },
  ttruck:  { driver: { eye: [-.55, 2.15, 3.00], lookDrop: .9 },
             hood:   { eye: [0, 2.45, 4.05], lookDrop: 1.1 } },
};

export function viewAnchor(id: VehicleId, view: CamView): ViewAnchor | null {
  return view === 'hood' || view === 'driver' ? ANCHORS[id][view] : null;
}

/** Hero body occludes the lens centre in hood/driver; hide it only
 *  while actually driving in those views — never on foot, riding,
 *  in dialogue, or mid entry/exit animation. */
export function heroHiddenInView(view: CamView, onFoot: boolean,
    riding: boolean, dlg: boolean, entry: boolean): boolean {
  return (view === 'hood' || view === 'driver')
    && !onFoot && !riding && !dlg && !entry;
}

/** Drive65 laneF speed-feel cue: FOV/pullback/look-ahead (chase.ts)
 *  and wind/tyre (audio.ts) already separate 60/100/140/180, but
 *  there was NO peripheral/blur cue and NO speed shake — rigid
 *  hood/driver/top views in particular felt identical at 80 and
 *  160 apart from FOV. vignette = peripheral darkening opacity for
 *  a radial-gradient overlay (honest: not motion blur; a fullscreen
 *  backdrop blur is too costly on the no-GPU target and would blur
 *  the prompt). Onset 45 km/h so village driving is untouched,
 *  bounded .55 so the road centre/prompt stay readable; overlay
 *  sits BELOW prompt/dialogue z-order in main.ts. shakeAmp = rigid-
 *  view vibration amplitude (m), subtle, capped 12 mm. Reduced
 *  motion kills both, matching chase FOV/trauma behaviour. */
export function speedCue(kmh: number, reducedMotion = false):
    { vignette: number; streak: number } {
  if (reducedMotion || !isFinite(kmh)) return { vignette: 0, streak: 0 };
  const s = Math.abs(kmh);
  // Drive68 lane08: /115 saturated the vignette at 160km/h, so
  // 160 and 180 darkened identically. /135 keeps a step to 180
  // (80:.10 120:.27 160:.45 180:.55), village onset unchanged.
  const k = Math.max(0, Math.min(1, (s - 45) / 137)); // Drive79 laneA ex-lane04
  // Drive70 lane09 peripheral streaks: the vignette only DARKENED
  // the frame edge — nothing moved there, so 80 vs 160 differed by
  // shading, not flow (the cue peripheral vision actually reads).
  // streak = opacity of a radial conic-gradient smear overlay in
  // main.ts (masked to the outer ring, centre/prompt untouched,
  // honest smear not motion blur). Onset 50 so town (30) is clean:
  // .077 @80, .20 @120, .34 @160, cap .36 — steps the eye can rank
  // without the number. Reduced-motion kills it with the vignette.
  // Drive72 lane09: /115 left 80kmh streak at .077 (barely there
  // at the speed Ratin named). /95 pow1.1: 80:.100 120:.256,
  // cap/onset/town-clean unchanged.
  // Drive79 laneA ex-Drive78 lane04 (80 must read as 80):
  // vignette exponent 1.3->1.20 with /137 keeps the 160 anchor
  // and 180-160 step while 80 lifts .095->.107. Streak gains a
  // 55-120kmh shoulder bump (+.02 peak ~85, faded by 120):
  // 80 .101->.120, caps/onset/town-clean unchanged.
  const ss = (a: number, b: number, x: number) => {
    const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return t * t * (3 - 2 * t); };
  const streak = Math.min(.36,
    .36 * Math.pow(Math.max(0, (s - 50) / 95), 1.1)
    + .06 * ss(55, 85, s) /* Drive93: .075 tried, broke drive70Speed step pin (120-80 step .086<.1, cap .36 blocks 160) — pin named in REPORT, streak kept */ * (1 - ss(90, 120, s))); // Drive90: 80 must feel 80, shoulder .02->.045
  return { vignette: .55 * Math.pow(k, 1.20) // Drive90: 70-90 shoulder, 160 anchor/town unchanged
      + .05 * ss(55, 85, s) * (1 - ss(90, 130, s)) /* Drive93 */, streak };
}

/** Drive68 lane08 rigid-view (hood/driver) vibration. Was a fixed
 *  47 rad/s sine capped at 12mm and saturated from 160km/h: same
 *  buzz at 80 (4.6mm) as a village lane, identical 160 vs 180.
 *  A rigidly mounted eye should vibrate MORE than the damped
 *  chase lens and start earlier: onset 25km/h, 1.54cm @80,
 *  2.66 @120, 3.78 @160, capped 4.5cm; freq rides speedShakeHz
 *  (11.6Hz @80 -> 16.1 @180) phase-accumulated by the caller so
 *  freq changes never phase-jump. Reduced motion kills it. */
export function rigidShake(kmh: number, reducedMotion = false,
    topKmh = 0): { amp: number; hz: number } {
  if (reducedMotion || !isFinite(kmh)) return { amp: 0, hz: 0 };
  const s = Math.abs(kmh);
  return {
    // Drive70 lane09: + effortShakeAmp (chase.ts) so hood/driver in
    // a tractor flat-out at 34 buzzes 1.45cm, not the old .25cm.
    amp: Math.min(.045, .00032 * Math.max(0, s - 25) // Drive72 lane09 rigid buzz slope up (80: 1.54->1.76cm, 160<180 still separates)
      + effortShakeAmp(s, topKmh)),
    hz: speedShakeHz(s),
  };
}

/** Drive67 lane08 top-view speed framing. The rigid top view was
 * one fixed frame (26 m up, 2 m back, look 4 m ahead) at every
 * speed: chase FOV widening was its only speed cue, and ground
 * preview ahead of the gaadi fell 1.55 s @60 km/h -> 1.02 @100 ->
 * 0.81 @140 -> 0.69 @180 (landscape FOV curve) — at highway speed
 * an obstacle entered the top edge <0.8 s before arrival, so the
 * view Ratin cycles to was least usable exactly where speed feel
 * matters. Frame now opens with speed: height/look-ahead step
 * every 40 km/h (h +2.4 m, look +2.8 m per step 60->180), preview
 * holds ~1.5-1.7 s across 60/100/140/180, pitch stays >=62deg
 * (still a top view, not an oblique chase), height >=26 m so it
 * can never clip cab/ground. <=40 km/h is bit-identical to the
 * old frame (village untouched); bounded past 200. Pure numbers;
 * main.ts applies them in the camView===4 branch. */
export function topViewFrame(kmh: number):
    { height: number; back: number; look: number } {
  const s = isFinite(kmh) ? Math.max(0, Math.min(200, Math.abs(kmh))) : 0;
  return {
    height: 26 + Math.min(9, .06 * Math.max(0, s - 60)),
    back: 2 + Math.min(2.5, .015 * Math.max(0, s - 60)),
    look: 4 + Math.min(13, .07 * Math.max(0, s - 40)),
  };
}
/** Drive68 lane08 rigid-view look-ahead (m). Hood/driver aimed at
 *  a fixed 12m point at every speed, so the road rushed under a
 *  frozen horizon. Aim slides out with speed (12m village,
 *  18 @80, 24 @120, 30 @160+) with lookDrop held, so the horizon
 *  rises and near road flow fills the lower frame at speed. */
export function rigidLookAhead(kmh: number): number {
  const s = isFinite(kmh) ? Math.abs(kmh) : 0;
  return 12 + Math.min(18, Math.max(0, s - 40) * .15);
}

/** Drive68 lane08 gear-shift camera kick. A shift was rpm pitch +
 *  clunk + a silent HUD digit (hero arm reach is hidden in
 *  hood/driver), so gear feel read as absent. Torque cut on
 *  upshift dives the nose: -0.014 rad pitch + 2cm dip; kickdown
 *  squats: +0.010 rad. 0.32s sine envelope, zero outside, so it
 *  composes after chase/rigid/top framing in main.ts and can
 *  never latch. dir: +1 upshift, -1 downshift. */
export function shiftKick(ageS: number, dir: number):
    { pitch: number; dip: number } {
  if (!isFinite(ageS) || ageS < 0 || ageS > .32 || !dir)
    return { pitch: 0, dip: 0 };
  const env = Math.sin(Math.PI * ageS / .32);
  // Drive72 lane09 gear surge: dip was -0.8deg/2cm — invisible
  // against road pitch. Upshift -1.15deg/3cm, kickdown squat
  // +.8deg; envelope/window unchanged, still cannot latch.
  return dir > 0
    ? { pitch: -.020 * env, dip: -.03 * env }
    : { pitch: .014 * env, dip: .012 * env };
}

/** Drive68 lane12: view names a player can read. cycleCam used to
 *  toast the raw English enum ('Camera: hood') once, then nothing
 *  on screen said which view was live — hood vs driver was
 *  guesswork after the toast faded. Labels feed both the toast
 *  and the persistent HUD cam chip (hud.ts camLabel). */
export const CAM_VIEW_LABELS: Record<CamView, string> = {
  chase: 'peeche se', close: 'paas driver-side', hood: 'bonnet se', // Drive91: close is rear-3/4 driver-side where the hero hides dead-rear
  driver: 'driver seat', top: 'upar se',
};
export const camViewLabel = (v: CamView): string => CAM_VIEW_LABELS[v];

/** Drive68 lane12: on-foot camera distance cycle (V). V was dead
 *  on foot (C is crouch there), so the 5.5 m chase was the only
 *  foot framing — crouched hero subtends ~13° and there was no
 *  closer look, no wider survey. Normal stays first/default so
 *  spawn framing is unchanged; paas 4.0 m for crouch/door work,
 *  door 7.5 m to read the lane. Interior clamp still overrides. */
export const FOOT_CAM_DISTS = [5.5, 4.0, 7.5] as const;
export const FOOT_CAM_LABELS = ['normal', 'paas', 'door'] as const;
export function nextFootCam(cur: number, dir: 1 | -1): number {
  const n = FOOT_CAM_DISTS.length;
  return ((cur + dir) % n + n) % n;
}

/** Drive68 lane12: rigid hood/driver eye rides the BODY, not the
 *  terrain. Was gy (terrain at centre) + eye.y: over a breaker or
 *  crest launch the body heaved/pitched/rolled around a
 *  terrain-locked lens — bonnet swung into/away from the eye and
 *  airborne the gaadi rose out of its own driver view. bodyY is
 *  mesh.position.y (heave - sink, absolute), pitch/roll are
 *  mesh.rotation.x/z. Height of a body-local point follows the
 *  suspension convention (axleH = heave - pitch*oz + roll*ox):
 *  eyeY = bodyY + ey - sin(pitch)*ez + sin(roll)*ex. Flat road
 *  (bodyY ~= gy, pitch/roll ~0) reproduces the old eye exactly.
 *  Gaze pitches with the body at half rate, capped +-0.06 rad
 *  effective, so a 7° crest does not swing the horizon 1.5 m at
 *  the 12 m look point. Non-finite inputs fall back to level. */
export function rigidEyeY(a: ViewAnchor, bodyY: number,
    pitch: number, roll: number): { eyeY: number; lookY: number } {
  const fin = (v: number) => Number.isFinite(v) ? v : 0;
  const [ex, ey, ez] = a.eye;
  const p = Math.max(-.35, Math.min(.35, fin(pitch)));
  const r = Math.max(-.35, Math.min(.35, fin(roll)));
  const eyeY = fin(bodyY) + ey - Math.sin(p) * ez + Math.sin(r) * ex;
  const gazeP = Math.max(-.06, Math.min(.06, p));
  return { eyeY, lookY: eyeY - a.lookDrop - Math.sin(gazeP) * 6 };
}

/** Drive69 lane08: rigid hood/driver/top actually owns the lens.
 *  Was main.ts `!onFoot && camView>=2 && !dlg` — entry/exit keeps
 *  onFoot=false for the whole door animation, so re-entering in
 *  hood view cut to the bonnet eye mid-swing with the hero (kept
 *  visible by heroHiddenInView's entry gate) filling the lens,
 *  and exiting in top view watched the step-down from 26 m.
 *  Chase owns entry/exit; rigid resumes once seated. */
export function rigidViewActive(view: CamView, onFoot: boolean,
    dlg: boolean, entry: boolean): boolean {
  return (view === 'hood' || view === 'driver' || view === 'top')
    && !onFoot && !dlg && !entry;
}
