// Drive19: no three import — structural types only, so the trace
// suite (src/sim/trace.test.ts, must run without node_modules) can
// drive ChaseCamera with a fake cam and gate the numeric behaviour
// (shake bound, reverse deadband, drift look, pull-in/OBB clearance,
// stranded-yaw recovery) that was probe-only through drive18.
// THREE.PerspectiveCamera / Vector3 satisfy these shapes as-is.
export type Vec3Like = { x: number; y: number; z: number };
export type ChaseCamLike = {
  position: { copy(v: Vec3Like): unknown };
  lookAt(x: number, y: number, z: number): void;
  rotateZ(angle: number): void;
  fov: number;
  updateProjectionMatrix(): void;
};

// Unified auto camera (plan): always behind velocity, engage 0.5 m/s, zero
// grace, drag is temporary and springs back over ~1.2 s, reverse swing with
// hysteresis, speed FOV/pullback, obstacle pull-in so the camera does not
// clip through buildings/trees. No stacked lags: yaw has heading-rate
// feedforward and camera position is set directly (only yaw/dist smooth;
// pull-in smooths a distance fraction, never yaw, so alignment feel is
// unchanged).
import { JUMP_THUMP_SUPPRESS_DROP_M } from '../world/jumpLaw.ts';
export const CAM = {
  engage: 0.5, grace: 0, springback: 1.2, slipLeadMax: 0.15,
  // Drive12 hard cap on TOTAL camera yaw rate (align, feedforward,
  // correction and drag springback combined): 4.2 rad/s = 241deg/s.
  // Was: big-error correction alone capped 7.5 rad/s (430deg/s reverse
  // whip), feedforward/springback stacked on top uncapped. yawAccel
  // (rad/s^2) ramps the rate up to the cap instead of jumping 0->cap in
  // one frame, so a reverse swing starts as an arc, not a whip crack;
  // deceleration toward the target is never accel-limited (no overshoot).
  maxYawRate: 4.2, yawAccel: 24,
  // Drive86 on-foot want slew/deadband, Drive94 law fix: the old
  // slew moved footWant the FULL remaining error whenever it sat
  // just past the .03 deadband, so footWantRate = step/dt read
  // up to 2.6 rad/s for a 2deg correction; turnLead then added
  // .09*2.6 = 13deg of lead, footWant slewed past heading, the
  // sign flipped, and the loop limit-cycled FOREVER after any
  // steer tap (probe: chase yaw +-1.5deg at ~2.5 Hz, lens sway
  // +-0.5deg, on a straight walk — Ratin Drive91: screen moving
  // too much / camera angles unstable just walking). Now the
  // want approaches exponentially (gain footWantGain, rate still
  // capped at footWantSlew so a heading snap cannot whip it),
  // the lead rides a low-passed heading rate (exogenous, no
  // feedback path), and the deadband only kills sub-degree
  // micro-chase. Every stage is first-order: no overshoot, no
  // cycle, settle is monotonic.
  footWantSlew: 2.6, footWantDeadband: 0.005, footGainMax: 4.5,
  footWantGain: 12, // Drive95 integrator: base lag 12.4deg>12.03 bound, gain10->12 lag 10.3
  // Landing thump: max dip (m) and duration.
  thumpDip: 0.35, thumpTime: 0.45,
  // pull-in: pad added to each obstacle radius (near plane is 0.1, so 0.35
  // keeps the lens clear of the wall), closest the camera may get to the
  // target, smoothing rates (fast in so a swing into a wall barely clips,
  // slower out so leaving a wall does not pop), extra height at full pull.
  pullPad: 0.35, pullMin: 1.2, pullInRate: 16, pullOutRate: 6, pullLift: 2.2, // h14: 45/s snapped 2.9m in one frame
  // Drive13: exponential pull smoothing has unbounded initial velocity
  // (probe: wall appearing 5m behind moved the camera 0.59m in one
  // frame = 36m/s; clearing a wall lunged it back at 14.8m/s). Cap the
  // pull distance velocity (fast in, gentle out), sample the obstacle
  // ray where the swing will point in pullLead seconds so a 240deg/s
  // reverse swing starts pulling before the wall enters the ray (probe:
  // 0.35m actual wall penetration for ~0.2s without it), and hard-cap
  // the smoothed fraction at wantFrac + pullSlack/dist so the lens can
  // never sit more than pullSlack past the inflated entry point
  // (pullSlack < pullPad, so it stays clear of the real geometry).
  pullInSpeed: 16, pullOutSpeed: 3.2, pullSlack: 0.22, pullLead: 0.2, // drive16 lead .12->.2 with split hard cap below
  // Drive13: S must be held this long at a standstill/slow roll before
  // the reverse swing starts (actual reverse speed <-0.25 starts it
  // immediately, W cancels immediately). Probe: a 0.25s S tap swung
  // the camera 41deg and a 0.4s tap 77deg for a parking shuffle that
  // never really reversed.
  revIntentTime: 0.35, // Drive94: was .14 — a .3s S tap at a standstill (car never moved) swung the lens 22deg at 138deg/s and back (Ratin: driving camera glitches / automatic changes). Actual reverse speed <-0.25 still engages at once, so a genuine reverse is undelayed; only the no-motion intent path waits longer.
  // Drive18: trauma shake must keep this much clearance to real
  // geometry (near plane 0.1 + 0.02). Pull-in alone only guarantees
  // pullPad - pullSlack = 0.13 m in a transient (hard cap rides
  // pullSlack past the inflated entry), and the raw shake reaches
  // 0.226 m horizontally, so an unbound shake could put the lens
  // ~0.10 m inside a wall it had just been pulled clear of (probe:
  // transient wall shaken clearance -0.015 m, reverse swing
  // 0.062 m < near plane). See the directional clamp in update().
  shakeMargin: 0.12,
};

/** Drive51 w17: per-vehicle rest chase pitch (main.ts sets
 *  chase.pitch from this beside baseDist/pullMinDist; on foot .24).
 *  Pickup only: at the old .24 the dead-rear lens (0,3.15,-6.33 at
 *  rest) looks down ONTO the cab roof and the hero head band
 *  (9x5 grid, y1.21-1.53, x seat+-.10, z.21) raycasts 0% visible
 *  against the real pickup GLB + interior tub (Drive49 w15 low-back
 *  bench got torso to ~25-33%; head stayed 0%, roof occludes).
 *  Pitch .12 lowers the rest lens to (0,2.38,-6.47) so the ray
 *  threads the slanted rear glass (y1.14-1.52, z-.90..-.59) under
 *  the cab-back top edge (y1.52, z-.84): head grid 0% -> 44%
 *  (rows to y1.33; pagdi top still roof-hidden, honest partial),
 *  torso grid unchanged 33%, same at 50 km/h dist. .10 buys no
 *  more head, .08 (56%) puts the lens only .47m over the 1.65m
 *  roof — .12 is the knee. No interior clip: rest lens is 4.05m
 *  behind the tail (z-2.42) and .73m over the roof; even at the
 *  3.4m pull floor it sits z-3.38/y2.01, clear of both.
 *  Drive52 w02 truck .18: w17's "cargo occludes at every pitch"
 *  was a solid-body probe artefact — cargo top y1.42 is below
 *  the head band; the real occluder was the cab rear wall
 *  behind the rear glass (alpha-cut island offset, head sliver
 *  18%). assets.ts now discards that wall inside the pane rect
 *  (x+-.62, y1.62-2.08, z.97), and pitch .18 threads the whole
 *  head grid (y1.69-2.01, x-.55..-.35, z1.47) through it:
 *  45/45=100% rest + 50 km/h, torso top row 20%. At .24 the
 *  pagdi-top row rays at y2.09-2.10 at the pane, above its
 *  2.08 top (84%); .20 clears by 0-6mm only, .18 by ~1cm.
 *  Rest lens (0,3.08,-8.14): .79m over the 2.295 cab roof,
 *  5.56m behind the tail; pull floor (4.6m) y2.42/z-4.53,
 *  still behind/above. Lower lens = less top-down, road-ahead
 *  framing kept (lookAt unchanged). */
export const CHASE_PITCH: Record<string, number> = {
  cycle: .24, scooter: .24, bike: .24,
  // Drive94 tractor .24->.08: canopy roof (daak_roofM y2.32-2.45)
  // hid the crown rows dead-rear at .24 (head 6/12, torso 9/9,
  // GLB raycast); .08 lens y2.13 sits under the canopy rear edge
  // and threads head 12/12 + torso 9/9 + grip, rest and close,
  // pull-floor (3.4m) y1.87/z-3.39 behind the -1.81 tail.
  // Road-ahead reads under the open canopy, lookAt unchanged.
  tractor: .08,
  // Drive90 lane7 GLB triangle raycast (raw shell, glass excluded,
  // head grid seat+.62..+.92 x seat+-.10, rest dist=base*.88):
  // pickup .12->.08 head 6->9/12 (Drive86 x1.09 scale raised the
  // crown into the roof shadow again; .08 rest lens y2.12 still
  // .32 over the 1.80 roof, pull-floor y1.87 behind the tail),
  // sedan .14->.08 head 5->8/12, lorry .20->.12 head 1->3/12
  // (close view 2->6/12), rpickup .14->.12 head 3->4/12 +
  // close 4->6/12. Gains hold at 50 km/h dist. Truck .18 stands
  // (runtime rear-wall discard, Drive52; raw-GLB probe reads 0
  // by design).
  // Drive93 lane-seated: auto/bus/ptruck head was 0/12 dead-rear
  // at EVERY pitch .05-.24 AND every chase-plausible bias (auto
  // first light 32deg, ptruck 42deg — a permanent bias that size
  // wrecks centred driving, Drive91). The occluder is a wall
  // where the real gaadi has a window: auto canopy rear, bus
  // rear, ptruck cargo-rear + cab-rear, lorry/rpickup cab rear
  // (assets.ts REAR_WINDOWS discard + seated.ts glass pane, the
  // Drive52 truck precedent generalised). GLB triangle raycast
  // with the discard rects applied (quantized-accessor probe;
  // sedan/lorry now readable, counts reproduce Drive90 exactly
  // for pickup/sedan/lorry/rpickup): dead-rear rest head/torso
  // auto .24->.08 pitch 0/0 -> 9/12+6/9 (crown row still roof-
  // hidden, honest), bus .22->.08 0/0 -> 12/12+9/9, ptruck
  // .20->.08 0/0 -> 12/12+6/9, lorry .12 3/0 -> 12/0, rpickup
  // .12 4/4 -> 12/5. Holds at close (.55x) and fast (1.12x)
  // dist: auto 9/6 + 9/3, bus 12/9 + 9/9. Lens trades named:
  // auto rest y2.08 still .30 over the 1.78 canopy, pull-floor
  // (3m) y1.84/z-2.99 behind the -1.31 tail; bus rest y2.55
  // sits UNDER the 3.09 roof (road-ahead now reads THROUGH the
  // rear window/interior/windshield instead of over the roof —
  // Ratin Chrome verdict owed), pull-floor y2.20/z-7.48 behind
  // the -4.56 tail; ptruck rest y2.41 under the 3.34 cargo top,
  // pull-floor y2.08/z-5.98 behind the -3.67 tail. No yaw bias
  // added to chase: centred driving untouched, HUD unchanged.
  pickup: .08, truck: .18, sedan: .08, lorry: .12,
  auto: .08, bus: .08, ptruck: .08, thar: .14, rpickup: .12, willys: .12, ttruck: .08,
};

/** Drive91 lane-seated: CLOSE view ('paas se') rear-3/4 driver-side
 *  bias for cabs whose hero is dead-rear invisible. GLB triangle
 *  raycast (Drive90 method, glass excluded, head seat+.62..+.92 /
 *  torso +.25..+.55 grids; pickup/rpickup dead-rear counts exactly
 *  reproduce Drive90: 9/12 and 4/12 rest): auto head 0/12 at every
 *  pitch AND every bias <=25deg (canopy rear/sides), first light
 *  32deg (3/12), 42deg = 6/12 head + 8/9 torso at close pitch .08;
 *  bus 0/12 dead-rear, 35deg close pitch .08 = 6/12 + 9/9 (side
 *  windows); ptruck cargo box + cab door: 0 until 42deg, 45deg =
 *  2/12 head, torso 0/9 at EVERY angle (architectural, not faked);
 *  pickup 32deg close = 11/12 head (crown row finally threads the
 *  side glass; torso 9->6, named trade), rpickup 45deg = 6/12+8/9
 *  (dead-rear 6/12+8/9 close, head same, angle shows the driver),
 *  thar 38deg = 12/12+5/9 (dead-rear torso 0/9). A permanent chase
 *  bias this size would wreck centred driving/road-ahead framing
 *  (bus chase pitch .08+bias16deg reads head 3/12 but the lens
 *  sits y2.55 UNDER the 3.09 roof), so chase stays dead-rear and
 *  honest; the view the player picks to look at the gaadi/hero is
 *  the one that can actually see him. Bias sign: + = lens swings
 *  to the driver (-X) side (lens x = -sin(yaw+bias)*dist).
 *  Sedan/lorry not listed: Drive93 quantized-accessor probe now
 *  reads them — lorry bias HURTS (head 3/12 dead-rear, 0 at
 *  >=20deg; cab-rear window discard instead, head 12/12), sedan
 *  close 32deg = 7/12+1/9 vs dead-rear close 7/12+0/9 (no gain
 *  worth offset driving; chase head already 8/12). */
export const CLOSE_YAW_BIAS: Record<string, number> = {
  // Drive94 retune (close dist .55x, rear windows now cut):
  // the Drive91 big biases were for solid rear walls and now
  // point the close lens at pillars/cargo side — bus 35deg
  // 6/12+9/9 vs 8deg 12/12+9/9, ptruck 45deg 1/12+0/9 vs 8deg
  // 10/12+9/9+grip, rpickup 45deg 7/12+7/9 vs 5deg 12/12+7/9,
  // pickup 32deg 11/12+5/9 vs 15deg 11/12+9/9. Thar goes the
  // other way: 38deg 9/12+3/9, 45deg 12/12+6/9+grip (side
  // glass past the seat-back/headrest that blocks dead-rear
  // torso 1/9 — physical, not cut). Auto 42->45deg 5/7->6/8
  // (canopy side opening; dead-rear close 9/6 named trade,
  // close view is the driver-side look). Lorry added 45deg:
  // head 12/12 stands, torso 0->3/9 + grip past the seat back.
  auto: .785, bus: .14, ptruck: .14,
  pickup: .26, rpickup: .09, thar: .785, lorry: .785, willys: .26, ttruck: .14,
};
/** Close pitch where the chase pitch cannot thread the side
 *  opening (auto canopy / bus side windows / ptruck cab window);
 *  unlisted cabs keep CHASE_PITCH in close view. */
export const CLOSE_PITCH: Record<string, number> = {
  auto: .08, bus: .08, ptruck: .08,
};

// atan2 form: the ((a+3pi)%2pi)-pi shortcut breaks for a < -3pi (JS %
// keeps the dividend's sign), which sustained left turns / disengaged
// rotation can reach since heading accumulates unbounded.
const wrapPi = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Drive63 lane08 speed-cue curves (Ratin: 80 vs 800 feel the same).
 * FOV already had a linear tail (Drive60, +2.6deg/20kmh at every
 * speed) but look-ahead hard-capped at 104km/h and pullback at
 * 113km/h, so 120/140/180 framed identically. Both now keep their
 * village curve bit-identical below the old cap and add a soft
 * exponential tail above it: distinguishable per 20kmh step, with
 * a bounded asymptote so the tail cannot run away into
 * fisheye/nausea territory. Pure + exported so chase.test.ts
 * gates the numbers, not a replica.
 * Drive64 lane13 audit (0-180, per-20kmh steps): FOV kept its
 * +2.6deg step and wind/tyre/filter corners their linear steps,
 * but the exp tails decayed — look step 1.44m (village) ->
 * 0.18m at 160-180, pullback 0.19 -> 0.12 — and shake had NO
 * speed term at all (trauma/horse only), so a smooth highway at
 * 180 was glass-still like 80. Look/pull now add a small capped
 * linear tail (the FOV/wind pattern: step floor, hard bound
 * look <=9.55m, pullback <=2.3m; at 180 look 8.61->8.86m,
 * pull 1.72->1.83m, steps 0.25/0.15m), and speedShakeAmp/Hz add
 * road-texture micro-vibration: silent <=40kmh (village/on-foot
 * untouched), vertical peak 1.1cm @80, 2.2 @120, 3.9 @180
 * (constant +0.56cm/20kmh step, capped 5cm), freq 11.6Hz @80
 * -> 16.1 @180. Rendered through the trauma clearance clamp
 * below, so it can never shake the lens into a wall; gated by
 * reducedMotion, on-foot, and frameSpd (reverse caps ~4kmh). */
// Drive72 lane09 (Ratin: 80 doesn't feel 80): the old gain was
// front-loaded — +5.67deg already at town 30, only +3.95deg more
// 50->80, so village framing was wide and 80 read like 50. Gain
// reshaped: town term smaller/slower, linear tail kept, plus a
// 45-100kmh smoothstep shoulder where speed sensation must rank:
// 30:+4.87 (was 5.67) 50:+7.70 (8.44) 80:+13.77 (12.39)
// 120:+20.0 (17.6) 160:+25.2 (22.8); 50->80 step 3.95->6.07deg,
// per-20kmh step stays >=2.6deg everywhere (chase.test gate).
export const speedFovGain = (kmh: number): number => {
  const k = Math.max(0, isFinite(kmh) ? kmh : 0);
  const sh = Math.max(0, Math.min(1, (k - 45) / 55));
  return 1.2 * (1 - Math.exp(-k / 18)) + .13 * k
    + 3.2 * sh * sh * (3 - 2 * sh);
};
export const speedLookAhead = (velMag: number): number =>
  velMag * .26 <= 7.5 ? velMag * .26
    : 7.5 + 1.6 * (1 - Math.exp(-(velMag - 7.5 / .26) / 18))
      + Math.min(.45, .012 * (velMag - 7.5 / .26)); // lane13 linear tail
export const speedPullback = (frameSpd: number): number =>
  frameSpd * .035 <= 1.1 ? frameSpd * .035
    : 1.1 + .9 * (1 - Math.exp(-(frameSpd - 1.1 / .035) / 16))
      + Math.min(.3, .006 * (frameSpd - 1.1 / .035)); // lane13 linear tail
export const speedShakeAmp = (kmh: number): number =>
  // Drive72 lane09: onset 40->35, slope .00028->.00036 — 80kmh
  // shake 1.12->1.62cm (was town-glass at the speed Ratin named),
  // 50kmh .28->.54cm, cap .05m and clearance clamp unchanged.
  Math.min(.05, .00036 * Math.max(0,
    (isFinite(kmh) ? kmh : 0) - 35)); // lane13: m, vertical peak
export const speedShakeHz = (kmh: number): number =>
  8 + .045 * Math.max(0, Math.min(200, isFinite(kmh) ? kmh : 0));

/** Drive70 lane09 effort shake: every speed cue keyed on absolute
 * kmh, so a gaadi flat-out at its OWN top felt like a town cruise
 * in a faster one — tractor governed at 34 and truck at 62 had
 * ZERO chase shake (onset 40) / .62cm, auto at 50 .28cm, while
 * Ratin's verdict was truck/tractor top = no thrill. Mechanical
 * vibration is effort, not airflow: +1.2cm smoothstepped over the
 * last 22% of THIS gaadi's top (main.ts chase.topKmh = SPECS
 * maxKmh, 0 on foot/riding/cycle), summed under the existing
 * .05m cap so pickup at 160 gains only .05-.0336 headroom and
 * town cruising in any gaadi (frac<.78) is bit-identical.
 * Wind/vignette/FOV stay absolute-kmh (airflow is airflow). */
export const effortShakeAmp = (kmh: number, topKmh: number): number => {
  if (!isFinite(kmh) || !isFinite(topKmh) || topKmh <= 0) return 0;
  const k = Math.max(0, Math.min(1, (Math.abs(kmh) / topKmh - .78) / .22));
  return .012 * k * k * (3 - 2 * k);
};

/** Drive68 lane08 accel surge (Ratin: speed/gear feel absent).
 *  Speed FOV alone cannot tell launching from cruising at the same
 *  kmh, nor braking from cruising: FOV was a pure function of
 *  speed, so 80 accelerating hard framed like 80 coasting. Kick
 *  rides longitudinal accel (readout.accel, main.ts): full launch
 *  (~3 m/s2) +3.3deg and +.54m camera lag, hard brake (~-6)
 *  -2.2deg (narrowing reads as decel; half rate so braking never
 *  fisheye-inverts) and -.72m push-in. Fades to 0 at cruise/top
 *  speed where accel -> 0, so steady-state framing is unchanged.
 *  Smoothed in update() (tau .25s); reduced-motion/on-foot = 0. */
export const accelFovKick = (accel: number): number => {
  // Drive72 lane09 (Ratin: acceleration no thrill): launch surge
  // was +3.3deg max smoothed tau .25 — a 3 m/s2 launch framed
  // like a cruise. Gain 1.1->1.45/m/s2 cap 4.3deg, brake half-
  // rate kept; steady cruise (accel~0) still exactly 0.
  const a = isFinite(accel) ? Math.max(-7, Math.min(4, accel)) : 0;
  // Drive79 laneA: gain 1.45->1.15, cap 4.3->3.6 — camera surge
  // was amplifying every tip-in (Ratin: too drastic); steady-
  // speed FOV untouched so 80 still reads as 80.
  return a >= 0 ? Math.min(3.6, 1.15 * a) : Math.max(-2.6, .65 * a);
};
export const accelDistKick = (accel: number): number =>
  .18 * (isFinite(accel) ? Math.max(-4, Math.min(3.5, accel)) : 0); // Drive79 laneA dist surge softened with FOV kick

/** Drive32 w33 proof camera (?cam= / ?camera=, w32 report defect 3:
 *  staging only ever framed the rear view, but the B32 butt/feet gate
 *  needs side+rear, and a bare chase.yaw offset is undone within a
 *  second by standstill stranded-yaw recovery / the on-foot want).
 *  main.ts therefore overrides the lens AFTER chase.update while a
 *  proof cam is set; normal play (no param) is untouched. Pure parse:
 *  yawOffset is added to the vehicle/seat heading, camera sits at
 *  target - (sin,cos)(heading+offset)*dist (chase convention), so
 *  offset 0 = rear, -90deg = LEFT side (+X, passenger side: bench-l /
 *  bed-l / mudguard-l / cab seats live there), +90deg = right side.
 *  Values: rear|back, side (=side-l)|side-l|left, side-r|right,
 *  rear3q (-45, rear-left), front3q (-135, front-left), front, or a
 *  bare number = offset degrees. Optional ',<distM>' suffix clamps
 *  2.5..14m (null = main's per-vehicle default). Unknown = null:
 *  no override, normal chase — never guess a view. */
export interface ProofCam {
  label: string; yawOffset: number; dist: number | null;
}
export function parseProofCam(value: string | null): ProofCam | null {
  if (value === null) return null;
  const [nameRaw, distRaw, ...rest] = value.trim().toLowerCase().split(',');
  if (rest.length) return null;
  let dist: number | null = null;
  if (distRaw !== undefined) {
    dist = Number(distRaw);
    if (!isFinite(dist) || dist <= 0) return null;
    dist = Math.max(2.5, Math.min(14, dist));
  }
  const named: Record<string, number> = {
    rear: 0, back: 0, side: -90, 'side-l': -90, left: -90,
    'side-r': 90, right: 90, rear3q: -45, 'rear-3q': -45,
    front3q: -135, 'front-3q': -135, front: 180,
  };
  const deg = nameRaw in named ? named[nameRaw]
    : nameRaw !== '' && isFinite(Number(nameRaw)) ? Number(nameRaw)
    : null;
  if (deg === null) return null;
  return { label: nameRaw, yawOffset: deg * Math.PI / 180, dist };
}

export class ChaseCamera {
  yaw = 0; pitch = .24; dist = 8;
  yawBias = 0; // Drive91: close-view rear-3/4 lens bias (main.ts, CLOSE_YAW_BIAS; 0 = dead-rear, bit-identical)
  /** Final view yaw incl. drag offset (HUD bearing arrow, Drive25 W25). */
  get viewYaw(): number { return this.yaw + this.dragYaw + this.yawBiasS + this.deflect; } // Drive91: incl. close bias, arrow = real lens yaw // Drive69 lane08: incl. slide-around offset, arrow stays camera-relative
  get isDragging(): boolean { return this.dragging; } // Drive239 movement P0-1
  baseDist = 8.5; pullMinDist = 3.4; // h14: per-vehicle framing/pull floor, set by main.ts
  pullbackScale = 1; // Drive66 lane08: close view scales speed pullback too (main.ts .55), else close/chase framing converged at speed (ratio .55->.64 by 180)
  accelIn = 0; // Drive68 lane08: longitudinal accel m/s2 (main.ts readout.accel; 0 on foot/riding)
  topKmh = 0; // Drive70 lane09: this gaadi's SPECS.maxKmh for effort shake (0 = off: foot/riding/cycle)
  private accelS = 0; // smoothed accel for surge FOV/dist (tau .25s)
  private dragYaw = 0; private dragPitch = 0; private dragging = false;
  private dragPitchS = 0; // Drive71 lane08: applied drag pitch, rate-capped (below)
  private prevEndpointClear = Infinity; // Drive71 lane08: last frame lens-endpoint clearance, slows the arc into geometry
  private prevYawForPos: number | null = null; // Drive72 lane03: yaw-follow component of lens arc (unwind cap below)
  private prevTargetXZ: { x: number; z: number } | null = null; // Drive72: measured target rate (callers may pass speed=0 while moving)
  private pitchS = .24; // Drive51 w17: smoothed pitch (vehicle switch eases, no .77m lens pop)
  private yawBiasS = 0; // Drive91: smoothed close bias (view switch glides, no orbit pop)
  private prevHeading: number | null = null;
  private prevVelAngle: number | null = null; // drive13: drift feedforward
  private reversing = false; private anticip = 0; private revCommit = false; private rollS = 0; // Drive24 w06 // Drive22 smoothed steer anticipation
  private revK = 0; // Drive27 w12: smoothed reversing blend (look/FOV/dist)
  private lookS = 0; // Drive57 w04: smoothed look-ahead magnitude (m)
  private ffRateS = 0; // Drive27 w12: low-passed feedforward yaw rate
  private footWant: number | null = null; // Drive86 slewed on-foot want
  private footWantRate = 0; // Drive86 slewed-want rate (on-foot ff)
  private footHeadRateS = 0; // Drive94 low-passed heading rate (on-foot turn lead)
  private revIntentT = 0; // drive13: held-S time before reverse swing
  // Smoothed fraction of `dist` the pull-in currently allows (1 = clear).
  // A fraction, not an absolute distance, so when clear the speed pullback
  // in `dist` passes through with zero added lag.
  private pullFrac = 1;
  private deflect = 0; // Drive69 lane08: slide-around yaw offset (rad), see pull-in below
  // Drive78 lane03 slide hysteresis: last engaged arc + its side +
  // seconds since the trigger last fired. Engage/release thresholds
  // differ (below) and the arc is held through short clear gaps, so
  // grazing a vehicle/parapet boundary cannot flip the camera mode
  // frame-to-frame (Ratin: camera changes walking the bridge /
  // glitchy angles near vehicles).
  private slideWant = 0; private slideSide = 0; private slideHoldT = Infinity;
  // Drive96 parking slide-arc v2: rate-limited effDist floor + lift cap
  // state (floor/lift must never step the lens in one frame).
  private slideFloorS = 0; private slideLiftCapS = 99; private slideLiftFloorS = 0;
  private parkFloorLatch = false; private parkFloorClearT = 0; // Drive125 #5 latch
  private posYawS: number | null = null; // Drive69 lane08: continuous lens yaw (arcs around bodywork, never flips through it)
  private alignTarget: number | null = null; // drive8: eased re-enter alignment; drive12: pending until completed/satisfied, never expires
  private alignExplicit = false; // drive15: alignTo() (E re-enter) always ends behind the nose; recovery aligns re-pick their side
  private intentDir = 0; // drive15: last throttle sign, for stranded-yaw side choice
  private yawRate = 0; // drive12: last applied total yaw rate, for accel ramp
  private smoothY: number | null = null; // drive4: breaker bob filter
  private thumpT = Infinity; private thumpAmp = 0;
  private prevY: number | null = null; private prevVy = 0;
  // Highest target.y since the current fall began (drop accumulation).
  private fallPeak: number | null = null;
  private trauma = 0; // drive10 impact shake 0..1 (decays ~1.4/s, offset ~trauma^2)
  private shakePhase = 0; // lane13 speed-vibration phase (accumulated: freq rides speed, no phase jump)
  cam: ChaseCamLike;
  // Drive34: rest FOV, set by main.ts per aspect (58 landscape /
  // 74 portrait). Was hard-coded 58 here while main.ts reset
  // cam.fov to 58/74 after every update (dialogue ease-out), so
  // the speed widening below never reached a rendered frame and
  // portrait rest FOV was fought frame-by-frame. Chase owns FOV.
  baseFov = 58;
  dragSensitivity = 1;  // Drive29 w10 settings (0.4..2.5)
  reducedMotion = false; // w10: no trauma/thump/FOV kick
  constructor(cam: ChaseCamLike) { this.cam = cam; }

  drag(dx: number, dy: number, _now: number) {
    this.dragging = true;
    const k = this.dragSensitivity;
    this.dragYaw = Math.max(-2.6, Math.min(2.6, this.dragYaw - dx * .005 * k));
    this.dragPitch = Math.max(-.25, Math.min(.45, this.dragPitch + dy * .003 * k));
  }
  releaseDrag() { this.dragging = false; }

  /** Drive8: ease yaw behind `heading` instead of snapping (E re-enter
   *  could jump the camera up to 180° in one frame). Drive12: the align
   *  stays pending until it completes behind the car at standstill/low
   *  speed, or normal driving/reversing satisfies it — a steer tap, a
   *  brief roll, or elapsed time no longer strands it part-way. */
  /** Drive30 w01: hard-settle behind `heading` at `dist` for spawn/
   *  teleport, so frame 1 is the framed shot — not an ease-in from
   *  the previous vehicle's dist/yaw/pull state that can start the
   *  lens inside geometry (Drive29 spawn-fresh). Clears every
   *  transient (drag/align/reverse/trauma/height filter). */
  snapTo(heading: number, dist: number) {
    this.yaw = heading; this.baseDist = dist;
    this.dist = dist * .88; // lowK rest framing: no ease-in slide
    this.dragYaw = 0; this.dragPitch = 0; this.dragPitchS = 0; this.dragging = false; this.prevEndpointClear = Infinity;
    this.pitchS = this.pitch; // w17: spawn frame already at pitch
    this.yawBiasS = this.yawBias; // Drive91: spawn frame already at close bias
    this.alignTarget = null; this.alignExplicit = false;
    this.reversing = false; this.revIntentT = 0; this.revCommit = false;
    this.revK = 0; this.anticip = 0; this.rollS = 0; this.ffRateS = 0;
    this.lookS = 0;
    this.yawRate = 0; this.pullFrac = 1; this.deflect = 0; this.slideWant = 0; this.slideSide = 0; this.slideHoldT = Infinity; this.slideFloorS = 0; this.slideLiftCapS = 99; this.slideLiftFloorS = 0; this.parkFloorLatch = false; this.parkFloorClearT = 0; this.posYawS = null; this.prevYawForPos = null; this.prevTargetXZ = null; this.trauma = 0; this.shakePhase = 0; this.accelS = 0;
    this.smoothY = null; this.prevHeading = heading;
    this.footWant = heading; this.footWantRate = 0; this.footHeadRateS = 0; // Drive86/94
    this.prevVelAngle = null; this.thumpT = Infinity; this.thumpAmp = 0;
    this.prevY = null; this.prevVy = 0; this.fallPeak = null;
  }
  alignTo(heading: number) { this.footWant = null; this.footWantRate = 0; this.footHeadRateS = 0; this.alignTarget = heading; this.alignExplicit = true; this.reversing = false; this.revIntentT = 0; this.revCommit = false; this.anticip = 0; this.rollS = 0; this.revK = 0; this.ffRateS = 0; this.parkFloorLatch = false; this.parkFloorClearT = 0; } // Drive25 w06 P2-4: no stale reverse state across enter/switch; Drive126: no stale parking-floor latch either

  /** Drive78 lane03: reframe directly behind the hero for an E
   *  step-through teleport (haveli/dakghar/house/hut door). The old
   *  wiring called alignTo(), which is inert on foot (alignActive
   *  requires !onFoot), so chase yaw kept whatever heading the hero
   *  had inside (facing the back wall = 180deg off) and orbited the
   *  exit for seconds; the interior glide target blends toward that
   *  orbiting chase pose, dragging the lens to 0.55 m horiz / y4.1
   *  top-down with the hero cropped at the frame edge (Drive76
   *  tester, probe-measured). The hero already teleports through
   *  the door, so settle yaw/pitch/pull/deflect behind the new
   *  heading at once; the interior lens still GLIDES to the (now
   *  stable) blended target, so the visible lens never pops. */
  reframeBehind(heading: number, dist: number) {
    this.pitch = .24; // on-foot pitch, whatever the last vehicle set
    this.yawBias = 0; // Drive91: on foot is never close-biased
    this.snapTo(heading, dist);
  }

  /** Landing thump (plan): brief damped camera dip. Integrator may call
   *  this on touchdown (strength 0..1); update() also auto-detects a fall
   *  stopping from target.y. main.ts passes real ground height
   *  (heightAt: road .06, bridge deck .105, canal bank crest .42), so
   *  the drops that exist are ~.25-.42 m bank-to-grade, not airborne
   *  falls: detection is drop-accumulation based (below), with the
   *  fast-fall path kept for any future airborne physics. */
  /** Drive10 impact shake: add trauma on collision (0..1 from closing
   *  speed). Offset scales trauma^2 so taps barely nudge, big hits kick. */
  addTrauma(strength: number) {
    if (this.reducedMotion) { this.trauma = 0; return; } // w10
    if (isFinite(strength))
      this.trauma = Math.min(1, this.trauma + Math.max(0, strength));
  }

  thump(strength = 1) {
    if (this.reducedMotion) { this.thumpAmp = 0; return; } // w10
    this.thumpAmp = Math.max(this.thumpAmp, Math.max(0, Math.min(1, strength)));
    this.thumpT = 0;
  }

  // `obstacles` (optional, world colliders as XZ circles, treated as
  // vertical cylinders) enables pull-in; omit it and behaviour is exactly
  // as before. The integrator passes the world's colliders here.
  update(dt: number, now: number, target: Vec3Like, heading: number, speed: number, slip: number, onFoot: boolean, obstacles?: { x: number; z: number; r: number; y0?: number; y1?: number }[],
         boxes?: { x: number; z: number; hw: number; hd: number; rot: number; y0?: number; y1?: number }[],
         steerIn = 0, throttleIn = 0, velAngle: number | null = null) { // drive12: steer no longer cancels align (automatic camera, no mouse)
    // Reverse swing on throttle INTENT (drive9): waiting for speed<-0.25
    // then arcing at soft gain took 1.35s to get behind the velocity and
    // 1.42s back. Pressing S at a standstill / slow roll starts the
    // swing now; pressing W while reversing swings back before the car
    // has stopped. Speed hysteresis remains as the no-input fallback.
    if (throttleIn !== 0 && !onFoot) this.intentDir = Math.sign(throttleIn);
    if (!onFoot) { this.footWant = null; this.footWantRate = 0; this.footHeadRateS = 0; } // Drive86/94: no stale want across modes
    if (onFoot) { this.reversing = false; this.revIntentT = 0; }
    else if (throttleIn > 0) { // Drive94 hysteresis: W cancels the reverse view only once the gaadi is no longer rolling back fast; a W tap mid-reverse-roll used to flip the want 180deg and back (probe: throttle wiggle at -1.5m/s = 1968deg lens travel). Blocked/standstill (speed ~0) still cancels at once.
      if (speed > -0.5) this.reversing = false;
      this.revIntentT = 0; }
    else if (throttleIn < 0) {
      // Drive13: held-S intent delay (see CAM.revIntentTime) so a tap
      // to creep/brake does not swing the camera; once actually
      // reversing the swing starts at once. Intent also accumulates
      // while braking from speed, so a held S that brakes through to
      // reverse swings as early as before (probe FWD->REV regressed
      // 0.93 -> 1.10s when the delay only counted below 0.8m/s).
      if (speed < 0.35) this.revIntentT += Math.max(0, dt); // Drive94: was 2.5 — braking pre-armed intent so the swing engaged still rolling FORWARD (brake-to-stop lens spike 36deg/s; slow crawl brake 85deg/s). Intent arms only in the final crawl; genuine reverse engages on speed <-0.25 regardless, held S at a standstill engages after revIntentTime.
      if (speed < 0.15
          && (speed < -0.25 || this.revIntentT >= CAM.revIntentTime))
        this.reversing = true;
      else if (speed > 0.5) this.reversing = false; // Drive94: was >-0.05, S held in a slow forward creep flipped the mode off/on
    } else {
      this.revIntentT = 0;
      // Drive25 w06 P0-1: commitment gates the swing itself, not just
      // recovery. An uncommitted S tap/brake released while still
      // coasting backward must abort home, not keep swinging to the
      // reverse view (probe: 0.4s tap peaked 147.8deg after release,
      // 0.5s tap stayed in reverse view). Genuine committed reverse
      // coast keeps the reverse view.
      if (speed < -0.25 && this.revCommit) this.reversing = true;
      else if (speed > -0.05 || !this.revCommit) this.reversing = false;
    }

    // Drive24 w06 P0-1: commitment is earned by real reverse speed,
    // not yaw position — a >=0.4s S tap used to swing past 80deg and
    // recoverySide then kept the reverse view at rest.
    if (speed < -1.0) this.revCommit = true;
    if (speed > 0.5 || (throttleIn > 0 && speed > -0.5) || onFoot) this.revCommit = false; // Drive94: W tap while still rolling back must not drop commitment (mode flip-flop)
    // Drive24 w06: true velocity magnitude. `speed` is longitudinal
    // vx; in a slide the gaadi travels vx/cos(slip) (+15% at 30deg),
    // so dist/FOV/drift-gate under-read exactly in drift.
    const velMag = Math.abs(speed) / Math.cos(Math.min(.6, Math.abs(slip)));
    // Drive27 w12: frameSpd/lookAhead keyed on the raw `reversing`
    // boolean stepped in one frame on a W tap / abort release
    // (probe: aim point teleported 2.0 m, ~3.5deg pitch snap; FOV
    // target +1.6deg, dist target +0.32 m). Blend over ~0.15 s tau;
    // steady reverse/forward framing is unchanged.
    this.revK += ((this.reversing ? 1 : 0) - this.revK)
      * (1 - Math.exp(-Math.max(0, dt) / .15));
    const frameSpd = velMag + (Math.min(velMag, 1.0) - velMag) * this.revK; // P1-5 reverse framing
    // clamp: max authored yaw is 80 deg/s (1.4 rad/s); anything faster is
    // a heading discontinuity (teleport/switch/dialogue), not a turn, and
    // must not whip the camera through feedforward in one frame
    const headingRate = this.prevHeading === null || dt <= 0 ? 0
      : Math.max(-2.5, Math.min(2.5, wrapPi(heading - this.prevHeading) / dt));
    this.prevHeading = heading;
    // Drive13: velocity-direction rate for drift feedforward. During
    // drift entry the velocity direction rotates opposite the nose
    // (slip building), so heading feedforward pushed the camera
    // nose-ward, +10deg off velocity at 0.5s in probe.
    const velJump = velAngle === null || !isFinite(velAngle)
      || this.prevVelAngle === null ? Infinity
      : Math.abs(wrapPi(velAngle - this.prevVelAngle));
    const velRate = velJump === Infinity || dt <= 0 || velJump > 1.0
        || onFoot || Math.abs(speed) < .5 ? headingRate // Drive24: stale/flipped velAngle must not feed forward
      : Math.max(-2.5, Math.min(2.5, wrapPi(velAngle! - this.prevVelAngle!) / dt));
    if (velAngle !== null && isFinite(velAngle)) this.prevVelAngle = velAngle;

    // Drive12 align never strands. Drive9 cancelled it on a steer tap,
    // speed above engage, or 1.2s expiry, and standstill has no normal
    // correction to finish it (audit: tap @0.1s -> 152deg stranded).
    // Now it stays pending: at standstill/low speed with no throttle it
    // actively completes behind the car (target tracks current heading,
    // steer taps ignored); while driving/reversing the normal camera
    // owns yaw and the align is only satisfied once that camera is
    // genuinely behind the car (forward) or behind the reverse swing —
    // otherwise it resumes and completes when the gaadi stops again.
    // Drive14 stranded-camera recovery: a short S tap (or W tap
    // mid-reverse-swing) ending in a stop left yaw stranded mid-swing
    // forever — standstill has no correction branch and no align was
    // pending (probe, real Vehicle: S 0.5s tap -> 69deg off at rest,
    // S 1.2s + W 0.3s tap -> 121deg; auto camera, no mouse recovery
    // but driving off). At a standstill with no throttle, if yaw is
    // stranded between behind-car and behind-reverse, ease to the
    // NEAREST of the two via the align machinery below. A completed
    // reverse swing (yaw ~heading+PI, stays looking back) and a
    // normal stop (~0deg) are untouched; drag look-around excluded.
    // Drive15: side choice must respect how the gaadi is actually
    // moving / was last driven, not just nearest. Probe: yaw stranded
    // 100deg while rolling FORWARD at 0.3 m/s swung to the reverse
    // view; a W tap from reverse view (yaw 135deg at release, rolling
    // forward to a stop) swung back to 180deg — nearest-side undid the
    // driver's intent. Rolling direction (else last throttle intent)
    // wins once the swing toward that side has
    // genuinely begun (within 2.4 rad of it — a 0.3 s S tap only moves
    // yaw ~20deg, 2.8 rad from reverse, so taps still settle back
    // behind the nose per drive13); else nearest.
    const recoverySide = () => {
      const errH = Math.abs(wrapPi(heading - this.yaw));
      const dir = speed > .15 ? 1 : speed < -.15 ? -1 : this.intentDir;
      // Asymmetric: behind-the-nose is home. A W tap from reverse view
      // reaches recovery at yaw ~123deg (errH 2.15) and must continue
      // home; an S tap reaches it at yaw ~57deg and must
      // settle back home, not commit to reverse view (drive13).
      if (dir > 0 && errH < 2.4) return 0;
      // Drive25 w06 P0-1: reverse view only if committed (real
      // reverse speed seen). The Drive24 errR < 0.35 loophole let a
      // post-release swing that merely ARRIVED near reverse (or a
      // blocked-reverse S hold that never moved) stay there forever.
      if (this.revCommit) return Math.PI;
      return 0;
    };
    if (this.alignTarget === null && !onFoot && !this.dragging
        && throttleIn === 0 && Math.abs(speed) < CAM.engage) {
      const errH = wrapPi(heading - this.yaw);
      // Drive18: deadband .12 -> .03 rad. A W tap out of reverse view
      // landing 3.6-6.2deg off home (align already satisfied at
      // <.15 rad during the tap) never re-armed recovery and sat
      // stranded off-centre at rest forever (probe; 10 Hz frame
      // rate landed 4.7deg off the same way). 1.7deg still ignores
      // a centred stop; the align ease (tau ~0.125 s) centres the
      // rest gently.
      // Drive25 w06 P0-1: near-reverse only counts as settled if
      // committed. Blocked-reverse S hold (never moved, yaw ~179deg,
      // errR 0.81deg in probe) otherwise never re-arms recovery and
      // stays in reverse view after release despite recoverySide().
      if (Math.abs(errH) > .03
          && (Math.abs(wrapPi(heading + Math.PI - this.yaw)) > .03
            || !this.revCommit)) {
        this.alignTarget = heading + recoverySide();
        this.alignExplicit = false;
      }
    }
    const yaw0 = this.yaw, dragYaw0 = this.dragYaw;
    let rollTgt = 0; // Drive24 w06 P2-6
    const alignActive = this.alignTarget !== null && !onFoot // Drive21: no stale align on foot
      && Math.abs(speed) < CAM.engage && throttleIn === 0;
    if (alignActive && dt > 0) {
      // Behind the car as it sits now. Explicit alignTo (E re-enter)
      // always ends behind the nose; a recovery align re-picks its
      // side every frame (drive15) so a W/S tap that interrupts it
      // flips the destination instead of the stale side dragging the
      // camera back where the driver just left.
      if (!onFoot) this.alignTarget = heading
        + (this.alignExplicit ? 0 : recoverySide());
      const err = wrapPi(this.alignTarget! - this.yaw);
      if (Math.abs(err) < .002) { this.alignTarget = null; this.alignExplicit = false; } // done (<0.12deg)
      else {
        const step = err * (1 - Math.exp(-dt * 8));
        const cap = CAM.maxYawRate * dt;
        this.yaw += Math.max(-cap, Math.min(cap, step));
      }
    } else if (onFoot || Math.abs(speed) >= CAM.engage || throttleIn !== 0
        || (Math.abs(speed) >= .15 && Math.abs(headingRate) > .02)) { // throttleIn: reverse swing starts at standstill, not at engage speed // drive5: parking-speed heading change accumulated 1:1 as lag
      // Drive27 w12: slip = -atan2(vy, |vx|) is ill-defined near a
      // stop (vy residual .25 at .3 m/s reads -40deg) and sign-flips
      // rolling back; unclamped it swung yaw 34.6deg sideways on a
      // W pull-away (probe). Fade/clamp the forward want's slip by
      // forward speed; full drift speeds and the reverse want
      // (raw slip * k below) are untouched.
      const effSlip = Math.max(-.6, Math.min(.6, slip))
        * Math.max(0, Math.min(1, speed / 2));
      const lead = Math.max(-.09, Math.min(.09, effSlip * .55)); // Drive22 velocity-aligned, was nose-aligned cancel
      // Drive9 small yaw lead into the turn (heading-rate anticipates
      // where the nose is going; capped ~5deg so it never feels glued).
      const turnLead = Math.max(-.09, Math.min(.09, headingRate * .09));
      // Drive12 velocity-aligned drift camera: in a held drift the
      // camera sits exactly behind where the gaadi is TRAVELLING (road
      // ahead centred, nose visibly angled). Drive10 blended only .78
      // toward velocity and kept the nose-lead, leaving the camera
      // 15-18deg off velocity (audit item 9). Now the lead/turn-lead
      // fade out as slip grows and want == velAngle once |slip| >= .35;
      // at |slip| = .1 this equals the non-drift want, so entry is
      // continuous. Disabled reversing/on-foot/low speed (velAngle
      // flips there and would whip the swing). Falls back to
      // heading-slip when the sim does not supply velAngle.
      const amp = .06 * Math.min(1, velMag / 5)
        * (1 - .45 * Math.min(1, Math.max(0, (velMag - 18) / 22)));
      const aTgt = onFoot ? 0 : steerIn * amp * (this.reversing ? -1 : 1);
      this.anticip += (aTgt - this.anticip) * (1 - Math.exp(-Math.max(0, dt)
        / (Math.abs(aTgt) > Math.abs(this.anticip) ? .10
          : Math.abs(steerIn) < .05 ? .15 : .22))); // Drive24: centred-steer release .22->.15
      // Drive24 w06 P0-2: cap the lead stack (was +9.1deg nose-ward
      // at drift entry, collapsing to +1.7 in hold = entry lurch).
      const stack = Math.max(-.10, Math.min(.10, lead + turnLead + this.anticip));
      let want = onFoot ? heading + turnLead
        : heading - effSlip + stack; // h14: behind VELOCITY
      if (onFoot) {
        // Drive94: turn lead from a low-passed heading rate
        // (tau .15 s), never from footWantRate — the old lead
        // fed the want's own step/dt back into the want and
        // limit-cycled (see CAM). Heading jitter +-0.02 rad/
        // frame finite-differences to +-1.2 rad/s alternating;
        // the low-pass cuts that to ~0.07 rad/s, lead ~0.4deg.
        this.footHeadRateS += (headingRate - this.footHeadRateS)
          * (1 - Math.exp(-Math.max(0, dt) / .15));
        want = heading + Math.max(-.09, Math.min(.09,
          this.footHeadRateS * .09));
        // Drive94: exponential approach + rate cap (see CAM).
        // First on-foot frame adopts raw want (no slew from a
        // stale vehicle heading); a heading snap then rotates
        // want at most footWantSlew, decaying as it closes, and
        // feedforward below rides this (now smooth) rate.
        if (this.footWant === null || dt <= 0) {
          this.footWant = want; this.footWantRate = 0;
        } else {
          const d = wrapPi(want - this.footWant);
          const step = Math.abs(d) <= CAM.footWantDeadband ? 0
            : Math.max(-CAM.footWantSlew * dt, Math.min(
                CAM.footWantSlew * dt,
                d * (1 - Math.exp(-dt * CAM.footWantGain))));
          this.footWant += step;
          this.footWantRate = step / dt;
        }
        want = this.footWant;
      }
      if (this.reversing) { // Drive21: true reverse velocity angle
        const k = Math.max(0, Math.min(1, (-speed - .25) / .75));
        want = heading + Math.PI + wrapPi(slip) * k
          + Math.max(-.10, Math.min(.10, turnLead * (1 - k) + this.anticip));
      }
      let driftK = 0;
      // Drive27 w12: speed > 0 gate + blend by driftK. Was: want = va
      // outright once |slip| > .06, so rolling BACK with slip (W tap /
      // abort release, reversing=false, va ~ heading+PI) swung the
      // camera to the reverse view (-162deg probe) against driver
      // intent, and at low speed va noise whipped the want even
      // though driftK ~ 0. Now driftK=1 hold is identical (want==va),
      // entry/exit and the .06 gate are continuous.
      if (!onFoot && !this.reversing && speed > 0 && Math.abs(slip) > .06) { // Million W08 continuous gate
        const va = velAngle !== null && isFinite(velAngle) ? velAngle : heading - effSlip;
        // Drive16: full velocity alignment by |slip| .20 rad (was .35):
        // drift-entry camera sat 9.3deg ahead of velocity (toward the
        // nose) for ~0.3s; now 6.0deg, hold lag unchanged ~1.5deg,
        // fast-corner lag -4.4->-0.8deg. Slip <.06 rad untouched.
        driftK = Math.min(1, (Math.abs(slip) - .06) / .14) * Math.min(1, Math.max(0, (velMag - 1.5) / 3));
        const driftWant = va + stack * (1 - driftK) * (1 - driftK); // Drive24: quadratic fade, no countersteer retain; hold want == va
        want += wrapPi(driftWant - want) * driftK;
      }
      rollTgt = Math.max(-.03, Math.min(.03,
        -headingRate * Math.min(velMag, 20) * .0015)) * (1 - driftK)
        + Math.max(-.03, Math.min(.03, -effSlip * .12)) * driftK; // Drive24 P2-6 <=1.7deg
      if (onFoot || this.reversing) rollTgt = 0;
      // feedforward carries most of the turn; feedback cleans the rest.
      // Steady-state lag in a sustained turn ~3deg at Rmin@50, ~7deg at
      // full lock (drive3 softer gains; measured, verifier 2026-12-19).
      // Drive3: less feedforward (.8->.55) + softer feedback (3.6->2.6):
      // camera trails the turn with visible weight instead of rotating
      // locked to the nose (glued camera hid the steering transient).
      // Drive9: big errors (reverse swing, drift recovery) get faster
      // feedback; small-error driving feel is unchanged. Drive12: the
      // cap is maxYawRate for every error size (was 7.5 rad/s = 430deg/s
      // on big errors — the reverse whip), and the total-rate clamp
      // below also bounds feedforward stacking on top of it.
      // Drive13: in a held drift the velocity direction rotates with
      // the nose, and the .55 feedforward left the camera a steady
      // 5deg off velocity at 31deg/s yaw (probe) — road exit off-centre
      // exactly when the driver is looking for it. Feedforward rises
      // to .85 at full driftK (lag ~1.7deg); normal cornering weight
      // is unchanged.
      // Drive27 w12: low-pass the finite-difference feedforward rate
      // (tau .05 s, DC gain 1 so sustained-turn/drift-hold lag is
      // unchanged). Raw velRate amplifies va/vy jitter by 1/dt:
      // +-1deg va noise at 10 Hz gave yaw-rate jitter sd 25.8deg/s
      // (probe); the filter cuts that ~3x for ~50 ms ff delay.
      const ffRate = onFoot ? this.footWantRate // Drive86: slewed, snap-free
        : headingRate * (1 - driftK) + velRate * driftK;
      this.ffRateS += (ffRate - this.ffRateS)
        * (1 - Math.exp(-Math.max(0, dt) / .05));
      this.yaw += this.ffRateS
        * dt * (onFoot ? .85 // Drive94: footWantRate is smooth now; .55 left ~14deg trailing lag in a full-lock walk turn, .85 leaves ~5deg and cannot overshoot (err' = .15*W' - gain*err)
          : .55 + .3 * Math.max(driftK, this.reversing ? 1 : 0)); // Drive22 reverse lag 4.8->~1.7deg
      const err = wrapPi(want - this.yaw);
      // Gain ramps 2.6 (small driving errors, unchanged feel) to 10
      // (reverse swing / drift recovery) across |err| .08-.5 rad.
      // Drive12: was a step at .5 rad, so the swing tail suddenly
      // dropped to the soft gain at 28deg off and crawled the last
      // degrees (t5 1.37s at the 240deg/s cap).
      const gainRaw = 2.6 + 7.4 * Math.min(1, Math.max(0, (Math.abs(err) - .08) / .42));
      const gain = onFoot ? Math.min(gainRaw, CAM.footGainMax) : gainRaw; // Drive86
      const corr = err * (1 - Math.exp(-Math.max(0, dt) * gain));
      const cap = CAM.maxYawRate * Math.max(0, dt);
      this.yaw += Math.max(-cap, Math.min(cap, corr));
      // Drive12: a pending align is satisfied only once driving (or a
      // held reverse swing) has genuinely put the camera behind the
      // car / behind the reverse direction; otherwise it stays pending
      // and completes at the next standstill (see alignActive above).
      if (this.alignTarget !== null
          && ((!this.reversing && (speed >= CAM.engage || throttleIn > 0)
                && Math.abs(wrapPi(heading - this.yaw)) < .15)
            || (this.reversing && (speed <= -CAM.engage || throttleIn < 0)
                && Math.abs(wrapPi(heading + Math.PI - this.yaw)) < .15))) {
        this.alignTarget = null; this.alignExplicit = false;
      }
    } else this.ffRateS *= Math.exp(-Math.max(0, dt) / .05); // w12: no stale ff across a stop
    if (!this.dragging && dt > 0) {
      // spring back over ~1.2 s (90% returned), starting at release;
      // snap the exponential tail to exactly zero
      const k = Math.exp(-dt * (Math.log(10) / CAM.springback));
      this.dragYaw *= k; this.dragPitch *= k;
      if (Math.abs(this.dragYaw) < 5e-4) this.dragYaw = 0;
      if (Math.abs(this.dragPitch) < 5e-4) this.dragPitch = 0;
    }
    // Drive12 total yaw-rate clamp + accel ramp, applied to the
    // COMBINED yaw+dragYaw movement this frame so no combination
    // (feedforward + correction + springback) can exceed maxYawRate
    // (~241deg/s), and the rate ramps up at yawAccel instead of
    // jumping 0->cap in one frame (smooth reverse-swing onset).
    // Deceleration toward the target and stopping are never limited,
    // so there is no overshoot; a direction reversal restarts the ramp
    // from zero. Yaw and springback deltas scale together, preserving
    // their relative direction; both still complete, just bounded.
    if (dt > 0) {
      const delta = (this.yaw - yaw0) + (this.dragYaw - dragYaw0);
      const desiredRate = delta / dt;
      let rate = desiredRate;
      if (desiredRate * this.yawRate < 0)
        rate = Math.sign(desiredRate)
          * Math.min(Math.abs(desiredRate), CAM.yawAccel * dt);
      else if (Math.abs(desiredRate) > Math.abs(this.yawRate))
        rate = Math.sign(desiredRate)
          * Math.min(Math.abs(desiredRate),
                     Math.abs(this.yawRate) + CAM.yawAccel * dt);
      const capRate = this.reversing ? 3.6 : CAM.maxYawRate; // Drive24 P1-4: 206deg/s reverse, no whip
      rate = Math.max(-capRate, Math.min(capRate, rate));
      if (delta !== 0 && rate !== desiredRate) {
        const scale = (rate * dt) / delta;
        this.yaw = yaw0 + (this.yaw - yaw0) * scale;
        this.dragYaw = dragYaw0 + (this.dragYaw - dragYaw0) * scale;
      }
      this.yawRate = rate;
    } else this.yawRate = 0;
    // Landing detection from target.y. The world is flat with sampled
    // surface heights (main heightAt), so a "landing" is a continuous
    // descent of >=.16 m (canal bank crest -> grade is .25-.42 m; road
    // edge steps are .03-.06 m and must not thump, however fast the
    // one-frame vy looks) that then stops, having actually been
    // falling (prevVy < -.45 m/s: walking down a bank is ~-.55,
    // driving off one at speed -1..-3, creeping -.2). Strength scales
    // with drop and fall speed; a genuine fast fall (prevVy < -2.5,
    // future airborne physics) thumps harder. A big one-frame jump
    // from not-falling is a teleport/vehicle switch, never a landing:
    // reset, no thump. (Verified offline against bank/road/deck/
    // teleport height traces.)
    const ty = isFinite(target.y) ? target.y : (this.prevY ?? 0);
    if (dt > 0 && this.prevY !== null && this.fallPeak !== null) {
      const dy = ty - this.prevY, vy = dy / dt;
      if (Math.abs(dy) > 1.5 || (Math.abs(dy) > .15 && Math.abs(this.prevVy) < .55)) { // h12 verifier: .16-.25m enter/exit teleport must not thump
        this.fallPeak = ty; this.prevVy = 0;
      } else {
        if (ty > this.fallPeak) this.fallPeak = ty;
        const drop = this.fallPeak - ty;
        // Drive72 lane03 + Drive86: a normal jump landing on foot
        // (drop < JUMP_THUMP_SUPPRESS_DROP_M = 1.53x jump apex,
        // jumpLaw) must not thump the lens like a
        // vehicle bank drop — squash + footstep already sell it;
        // the dip stacked on smoothY's fall chase and the world
        // nodded at every touchdown. Roof/ledge falls still thump.
        if (vy >= -.4 && drop >= .16 && this.prevVy < -2.5
            && !(onFoot && drop < JUMP_THUMP_SUPPRESS_DROP_M))
          this.thump(Math.min(1, -this.prevVy / 8));
        else if (vy >= -.4 && drop >= .16 && this.prevVy < -.45
            && !(onFoot && drop < JUMP_THUMP_SUPPRESS_DROP_M))
          this.thump(Math.min(1, drop / .45) * Math.min(1, .3 - this.prevVy / 2.5));
        if (vy >= -.05) this.fallPeak = ty; // grounded/rising: next fall starts here
        this.prevVy = vy;
      }
    } else if (this.fallPeak === null) this.fallPeak = ty;
    this.prevY = ty;
    this.thumpT += Math.max(0, dt);
    // damped dip: down fast, one small rebound, gone by thumpTime
    const thumpDip = this.thumpT < CAM.thumpTime
      ? this.thumpAmp * CAM.thumpDip * 3.0 * Math.sin(Math.PI * this.thumpT / CAM.thumpTime) // h14: envelope peaked at .33x, dip was 11cm invisible
        * Math.exp(-3 * this.thumpT / CAM.thumpTime) : 0;
    if (this.thumpT >= CAM.thumpTime) this.thumpAmp = 0;
    const yaw = this.yaw + this.dragYaw;
    // Drive91: ease the close-view bias (tau .22, cap .9 rad/s —
    // explicit V/C view switch, frame-1 lens arc <=~10cm at bus
    // close dist, settle ~1s; bias 0 = bit-identical dead-rear).
    // Position/pull/slide machinery rides yawPos; lookAt keeps the
    // unbiased yaw so the gaadi stays framed, not pushed off-centre.
    { const step = ((isFinite(this.yawBias) ? this.yawBias : 0) - this.yawBiasS)
        * (1 - Math.exp(-Math.max(0, dt) / .22));
      const cap = .9 * Math.max(0, dt);
      this.yawBiasS += Math.max(-cap, Math.min(cap, step)); }
    const yawPos = yaw + this.yawBiasS;
    // Drive51 w17: ease toward the per-vehicle pitch (tau .3s);
    // pitch unchanged (.24 on foot/cycle/scooter/auto/tractor) = bit-identical.
    // Drive90 lane7: rate-cap the step (.35 rad/s) — the wider
    // .24->.08 switch delta moved the lens 5.5cm in frame 1
    // under the bare tau ease; capped, frame 1 is ~3.8cm and
    // settle is still <1s. Same law as dragPitchS below.
    { const step = (this.pitch - this.pitchS)
        * (1 - Math.exp(-Math.max(0, dt) / .3));
      const cap = .35 * Math.max(0, dt);
      this.pitchS += Math.max(-cap, Math.min(cap, step)); }
    // Drive71 lane08: drag pitch was applied raw — a fast mouse
    // flick (dy 60px/frame) teleported the lens 0.87 m/frame
    // vertically, while drag YAW is already rate-capped via
    // posYawS (3 rad/s). Ease + cap applied pitch at 2.5 rad/s;
    // steady drag framing identical, springback unchanged.
    { const step = (this.dragPitch - this.dragPitchS)
        * (1 - Math.exp(-Math.max(0, dt) / .07));
      const cap = 2.5 * Math.max(0, dt);
      this.dragPitchS += Math.max(-cap, Math.min(cap, step)); }
    const pitch = Math.max(.05, Math.min(.75, this.pitchS + this.dragPitchS));
    // Drive13 low-speed framing: full baseDist at a standstill (7.4m
    // pickup) put the camera outside a 5.5m-radius parking turn and
    // into the houses on village lanes, vehicle small in frame. Sit
    // 12% closer at rest, easing to full distance by 25km/h; the
    // existing 2.5/s smoothing makes stop/start a slow push, not a pump.
    // High-speed pullback cap .7 -> 1.1 (reached ~113km/h): probe had
    // distance identical at 96 and 152km/h, speed sensation plateaued
    // on the highway exactly where the Tacoma now runs.
    const lowK = .88 + .12 * Math.min(1, frameSpd / 7);
    // Drive68 lane08: smooth accel once per frame for surge FOV +
    // dist lag/push-in (accelFovKick). On foot/reduced-motion the
    // target is 0 so the surge eases out, never snaps off.
    const accelTgt = onFoot || this.reducedMotion ? 0
      : (isFinite(this.accelIn) ? this.accelIn : 0);
    this.accelS += (accelTgt - this.accelS)
      * (1 - Math.exp(-Math.max(0, dt) / .16)); // Drive72 lane09 tau .25->.16: surge lands with the shove, not after it
    const wantDist = this.baseDist * lowK + accelDistKick(this.accelS)
      + speedPullback(frameSpd)
      * (isFinite(this.pullbackScale) ? Math.max(0, Math.min(1, this.pullbackScale)) : 1); // Drive66 lane08 // drive5 muted; Drive63 tail past 113kmh
    this.dist += (wantDist - this.dist) * (1 - Math.exp(-Math.max(0, dt) * 2.5));

    // Obstacle pull-in: cast the XZ segment target -> desired camera
    // position against each obstacle circle (vertical cylinder, so height
    // is ignored) and cap the horizontal reach at the nearest entry point.
    // Runs after yaw/pitch/dist are settled, so it composes with drag,
    // reverse swing and speed pullback without touching any of them.
    const cosPitch = Math.cos(pitch);
    const horizDist = this.dist * cosPitch;
    // Drive72 lane03 HEIGHT-AWARE OCCLUSION (Ratin: bridge walking
    // camera auto-changes). Pull-in was pure XZ: bridge parapets
    // (top .88 m), abutments (top -.02 m!), wing walls (.30 m),
    // fences, crates and bunds all occluded like houses, so
    // walking the bridge collapsed the lens to 0.21 m / y5.01 with
    // a 5.16 m one-frame jump and 132deg deflect (probe). An
    // obstacle whose top sits below the lens->look sightline at
    // its entry point cannot hide the hero or clip the lens, so
    // it must not move the camera at all; same for overhead
    // geometry whose underside clears the sightline. No y1 =
    // tall (legacy callers/tests unchanged). Sightline: look
    // ty+1.4 at the target rising to the unpulled lens height.
    const sightYAt = (tEnter: number) => {
      const lookY = ty + 1.4;
      const lensY = ty + 1.6 + Math.sin(pitch) * this.dist;
      const k = horizDist > 1e-6
        ? Math.max(0, Math.min(1, tEnter / horizDist)) : 1;
      return lookY + (lensY - lookY) * k;
    };
    const clearOfSight = (o: { y0?: number; y1?: number },
        tEnter: number) => {
      if (o.y1 === undefined && o.y0 === undefined) return false;
      const sy = sightYAt(tEnter);
      return (o.y1 !== undefined && o.y1 <= sy - .18)
        || (o.y0 !== undefined && o.y0 >= sy + .18);
    };
    // Drive13: allowed horizontal reach along a sampled yaw, so the
    // swing-lead sample below can reuse the exact same ray tests.
    const allowedAt = (sampleYaw: number) => {
    let allowedHoriz = horizDist;
    if (obstacles && obstacles.length && horizDist > 1e-6) {
      // Unit XZ direction from target toward the desired camera position.
      const ux = -Math.sin(sampleYaw), uz = -Math.cos(sampleYaw);
      for (const o of obstacles) {
        if (!(o.r >= 0)) continue; // also skips NaN radius
        const R = o.r + CAM.pullPad;
        const dx = o.x - target.x, dz = o.z - target.z;
        const tc = dx * ux + dz * uz; // centre's distance along the ray
        if (!(tc > -R && tc < horizDist + R)) continue; // behind / beyond
        const perp2 = dx * dx + dz * dz - tc * tc;
        if (!(perp2 < R * R)) continue; // ray misses the circle
        if (clearOfSight(o, Math.max(0, tc - o.r))) continue; // Drive72 low/overhead
        const enter = tc - Math.sqrt(R * R - perp2);
        // Drive42 w16: enter < 0 (target inside the INFLATED circle)
        // must test the REAL circle, not the centre direction. The
        // tc > 0 heuristic collapsed the lens to 0.21 m horiz / y 6.6
        // top-down on a pad-only graze (ray perp 0.5 vs r 0.3, never
        // crosses geometry), and the box twin below let a diagonal
        // ray cross a long wall with no pull-in at all (centre away,
        // lens full-distance beyond the wall end, gaadi occluded).
        // Pull only if the segment crosses real geometry, to
        // realEnter - pullPad (0 when entry is already behind the
        // target); a pad-only graze keeps full distance (lens still
        // > near plane from geometry, shake clamp guards the rest).
        if (enter < 0) {
          if (perp2 < o.r * o.r) {
            const half = Math.sqrt(o.r * o.r - perp2);
            if (tc + half > 0)
              allowedHoriz = Math.min(allowedHoriz,
                Math.max(0, tc - half - CAM.pullPad));
          }
          continue;
        }
        // Drive70 lane08: inflated entry alone must not collapse
        // the lens when the ray misses REAL geometry and the lens
        // endpoint itself clears the pad (walking past a gaadi:
        // entry jumps full->~0 at the inflated boundary, lens
        // teleported 4.98 m overhead; hero was visible and the
        // endpoint 0.7 m clear the whole time). Pull for a real
        // crossing (to realEnter-pad) or an endpoint hugging the
        // geometry (inflated entry, as before); a mid-segment
        // graze with a clear endpoint is GTA-normal.
        if (perp2 < o.r * o.r) {
          const half = Math.sqrt(o.r * o.r - perp2);
          if (tc + half > 0)
            allowedHoriz = Math.min(allowedHoriz,
              Math.max(0, tc - half - CAM.pullPad));
        } else {
          const exx = target.x + ux * horizDist - o.x;
          const ezz = target.z + uz * horizDist - o.z;
          if (Math.hypot(exx, ezz) - o.r < CAM.pullPad
              && enter < allowedHoriz) allowedHoriz = enter;
        }
      }
    }
    // Drive8: buildings are OBBs — circle colliders alone let the camera
    // clip through house walls/corners. Slab ray test in box-local space
    // (inverse THREE rotation, same convention as sim/collision.ts),
    // box inflated by pullPad.
    if (boxes && boxes.length && horizDist > 1e-6) {
      const ux = -Math.sin(sampleYaw), uz = -Math.cos(sampleYaw);
      for (const b of boxes) {
        const dx = target.x - b.x, dz = target.z - b.z;
        if (dx * dx + dz * dz > (horizDist + Math.hypot(b.hw, b.hd) + CAM.pullPad) ** 2) continue;
        const cos = Math.cos(b.rot), sin = Math.sin(b.rot);
        const ox = dx * cos - dz * sin, oz = dx * sin + dz * cos; // origin, local
        const lx = ux * cos - uz * sin, lz = ux * sin + uz * cos; // ray dir, local
        const slab = (pad: number): [number, number] | null => {
          let lo = -Infinity, hi = Infinity;
          for (const [o, d, half] of [[ox, lx, b.hw + pad], [oz, lz, b.hd + pad]] as const) {
            if (Math.abs(d) < 1e-9) { if (Math.abs(o) > half) return null; continue; }
            let t1 = (-half - o) / d, t2 = (half - o) / d;
            if (t1 > t2) [t1, t2] = [t2, t1];
            if (t1 > lo) lo = t1;
            if (t2 < hi) hi = t2;
            if (lo > hi) return null;
          }
          return [lo, hi];
        };
        const hit = slab(CAM.pullPad);
        if (!hit || hit[1] < 0) continue; // box behind the camera ray
        if (clearOfSight(b, Math.max(0, hit[0]))) continue; // Drive72 low/overhead
        const tMin = hit[0];
        if (tMin < 0) { // Drive42 w16: inside inflated box — test REAL
          // box (see circle branch): pad-only graze (driving parallel
          // 0.2 m off a house wall) keeps full distance instead of
          // collapsing top-down; a diagonal ray that truly crosses
          // the wall pulls in even when the box centre lies away
          // from the camera direction (was: no pull, gaadi occluded
          // behind the wall end at full distance).
          const real = slab(0);
          if (real && real[1] > 0 && real[0] < horizDist)
            allowedHoriz = Math.min(allowedHoriz,
              Math.max(0, real[0] - CAM.pullPad));
          continue;
        }
        // Drive70 lane08: same endpoint-clear graze rule as the
        // circle branch above (see there). Real crossing pulls to
        // realEnter-pad; endpoint inside the pad pulls to the
        // inflated entry; otherwise the graze does not collapse
        // the lens at the inflated boundary.
        const real = slab(0);
        if (real && real[1] > 0 && real[0] < horizDist) {
          allowedHoriz = Math.min(allowedHoriz,
            Math.max(0, real[0] - CAM.pullPad));
        } else {
          const exx = ox + lx * horizDist, ezz = oz + lz * horizDist;
          const qx = Math.max(Math.abs(exx) - b.hw, 0);
          const qz = Math.max(Math.abs(ezz) - b.hd, 0);
          if (Math.hypot(qx, qz) < CAM.pullPad
              && tMin < allowedHoriz) allowedHoriz = tMin;
        }
      }
    }
    return allowedHoriz;
    };
    // Drive70 lane08: clearance of the target->lens segment to REAL
    // geometry (0 = crosses). allowedAt alone is discontinuous at
    // the inflated-box boundary: walking past a truck at x1.3
    // (0.2 m off the bodywork) the pad-graze rule kept full
    // distance inside the inflated footprint, then one frame past
    // its front edge the inflated entry collapsed to ~0 and the
    // hard cap teleported the lens 4.98 m overhead in one frame,
    // staying collapsed for seconds while walking away. Clearance
    // is continuous through that boundary, so the slide-around
    // below triggers on a graze (clearance < pad) BEFORE the snap
    // and arcs the lens a degree or two around the corner instead.
    const clearAt = (sampleYaw: number, cap = Infinity) => { // cap: early-out once below it (callers only compare vs pad fractions)
      let clear = Infinity;
      // Measure from 1.6 m out ONLY for doorstep geometry (hero
      // within pullPad of its surface: 0.2 m off the bodywork
      // caps segment clearance no matter the arc, so including
      // the first stretch makes every clearing arc look like a
      // graze and the slide never engages). Drive71 lane08: the
      // blanket 1.6 m skip blinded clearance to everything near
      // the hero — beside a tree/pole circle (r.35, surface
      // 0.4 m away) the unwind path straight through the trunk
      // sampled as clear, then allowedNow collapsed at the real
      // silhouette and the lens teleported 4.37 m overhead.
      // Non-doorstep geometry is measured from the hero: its
      // surface is >= pullPad away, so it cannot cap clearance
      // below the .8*pad clearing threshold by proximity alone.
      const skip = Math.min(horizDist, 1.6);
      const sx = target.x - Math.sin(sampleYaw) * skip;
      const sz = target.z - Math.cos(sampleYaw) * skip;
      const ex = target.x - Math.sin(sampleYaw) * horizDist;
      const ez = target.z - Math.cos(sampleYaw) * horizDist;
      const segPt = (px: number, pz: number,
          ax0: number, az0: number) => {
        const vx = ex - ax0, vz = ez - az0;
        const L2 = vx * vx + vz * vz;
        const t = L2 > 1e-9 ? Math.max(0, Math.min(1,
          ((px - ax0) * vx + (pz - az0) * vz) / L2)) : 0;
        return Math.hypot(px - ax0 - vx * t, pz - az0 - vz * t);
      };
      if (obstacles) for (const o of obstacles) {
        if (!(o.r >= 0)) continue;
        if (clearOfSight(o, 0)) continue; // Drive72: below look line everywhere
        const doorstep = Math.hypot(o.x - target.x, o.z - target.z)
          - o.r < CAM.pullPad;
        clear = Math.min(clear, segPt(o.x, o.z,
          doorstep ? sx : target.x, doorstep ? sz : target.z) - o.r);
        if (clear < cap) return clear;
      }
      if (boxes) for (const b of boxes) {
        if (clearOfSight(b, 0)) continue; // Drive72: below look line everywhere
        const dx = target.x - b.x, dz = target.z - b.z;
        if (dx * dx + dz * dz
            > (horizDist + Math.hypot(b.hw, b.hd) + CAM.pullPad) ** 2)
          continue;
        // Local frame (same convention as allowedAt): segment vs
        // AABB distance = 0 on intersect, else min over the four
        // edges of segment-segment distance (endpoint sampling of
        // both segments covers the convex case's closest pair
        // only at endpoints, so do the proper 2D seg-seg).
        const cos = Math.cos(b.rot), sin = Math.sin(b.rot);
        // Drive71 lane08: doorstep test as for circles above.
        const hx = Math.abs(dx * cos - dz * sin) - b.hw;
        const hz = Math.abs(dx * sin + dz * cos) - b.hd;
        // Boxes keep a wider doorstep (.6): walking past a gaadi
        // corner at .4 m surface distance, full-segment clearance
        // triggered a 3 rad/s arc (0.218 m/frame, Drive70 walk-
        // past regression); the skip segment is the tuned path.
        const doorstep = Math.hypot(Math.max(hx, 0), Math.max(hz, 0))
          + Math.min(Math.max(hx, hz), 0) < .6;
        const wx = doorstep ? sx : target.x;
        const wz = doorstep ? sz : target.z;
        const ax = (wx - b.x) * cos - (wz - b.z) * sin;
        const az = (wx - b.x) * sin + (wz - b.z) * cos;
        const bx = (ex - b.x) * cos - (ez - b.z) * sin;
        const bz = (ex - b.x) * sin + (ez - b.z) * cos;
        const segSeg = (cx: number, cz: number,
            ddx: number, ddz: number) => {
          const rx = bx - ax, rz = bz - az, sx = ddx - cx, sz = ddz - cz;
          const den = rx * sz - rz * sx;
          if (Math.abs(den) > 1e-12) {
            const t = ((cx - ax) * sz - (cz - az) * sx) / den;
            const u = ((cx - ax) * rz - (cz - az) * rx) / den;
            if (t >= 0 && t <= 1 && u >= 0 && u <= 1) return 0;
          }
          const ptSeg = (px: number, pz: number, qx: number,
              qz: number, wx: number, wz: number) => {
            const vx = wx - qx, vz = wz - qz, L2 = vx * vx + vz * vz;
            const t = L2 > 1e-9 ? Math.max(0, Math.min(1,
              ((px - qx) * vx + (pz - qz) * vz) / L2)) : 0;
            return Math.hypot(px - qx - vx * t, pz - qz - vz * t);
          };
          return Math.min(ptSeg(ax, az, cx, cz, ddx, ddz),
            ptSeg(bx, bz, cx, cz, ddx, ddz),
            ptSeg(cx, cz, ax, az, bx, bz),
            ptSeg(ddx, ddz, ax, az, bx, bz));
        };
        const hw = b.hw, hd = b.hd;
        // Segment endpoint inside the box = crossing.
        if ((Math.abs(ax) < hw && Math.abs(az) < hd)
            || (Math.abs(bx) < hw && Math.abs(bz) < hd)) return 0;
        clear = Math.min(clear,
          segSeg(-hw, -hd, hw, -hd), segSeg(hw, -hd, hw, hd),
          segSeg(hw, hd, -hw, hd), segSeg(-hw, hd, -hw, -hd));
        if (clear < cap) return clear;
      }
      return clear;
    };
    // Drive96: lens-ENDPOINT clearance at an arbitrary yaw/horizontal
    // radius (same circle/box math as the endpoint block below, which
    // now calls this). Segment blockage != endpoint blockage: a lens
    // whose endpoint clears geometry may hold radius while arcing
    // even though the sight segment is briefly occluded.
    const endpointClearAt = (sampleYaw: number, horizR: number,
        lensY?: number) => {
      let clear = Infinity;
      const ex = target.x - Math.sin(sampleYaw) * horizR;
      const ez = target.z - Math.cos(sampleYaw) * horizR;
      if (obstacles) for (const o of obstacles) {
        if (!(o.r >= 0)) continue;
        if (clearOfSight(o, horizR)) continue;
        // Drive96: lens above the roof is not inside the geometry
        // (sandwich probe: target penetrates the house footprint,
        // floored lens + lift sits over the roof, not in the wall).
        if (lensY !== undefined && o.y1 !== undefined
            && lensY > o.y1 + .05) continue;
        clear = Math.min(clear, Math.hypot(ex - o.x, ez - o.z) - o.r);
      }
      if (boxes) for (const b of boxes) {
        if (clearOfSight(b, horizR)) continue;
        if (lensY !== undefined && b.y1 !== undefined
            && lensY > b.y1 + .05) continue;
        const dx = ex - b.x, dz = ez - b.z;
        if (dx * dx + dz * dz
            > (Math.hypot(b.hw, b.hd) + Math.max(CAM.shakeMargin, horizR)) ** 2
            && Math.hypot(dx, dz) - Math.hypot(b.hw, b.hd) > CAM.pullPad)
          continue;
        const cos = Math.cos(b.rot), sin = Math.sin(b.rot);
        const lx = Math.abs(dx * cos - dz * sin) - b.hw;
        const lz = Math.abs(dx * sin + dz * cos) - b.hd;
        clear = Math.min(clear,
          Math.hypot(Math.max(lx, 0), Math.max(lz, 0))
            + Math.min(Math.max(lx, lz), 0));
      }
      return clear;
    };
    // Drive126: segment target->floored endpoint vs TALL geometry
    // only (y1 below the floored lens = over-roof, y0 above it =
    // overhead: both skipped, same height law as endpointClearAt).
    // A fresh village-speed floor may hold radius only if this
    // segment does not cross a wall the endpoint happens to clear
    // beyond it (Drive42 diagonal long-wall: endpoint clear,
    // segment crosses, horiz 1.82 — why Drive125 restricted the
    // village floor to latch-extension only).
    const floorSegmentClear = (sampleYaw: number, horizR: number,
        lensY: number) => {
      const ex = target.x - Math.sin(sampleYaw) * horizR;
      const ez = target.z - Math.cos(sampleYaw) * horizR;
      const vx = ex - target.x, vz = ez - target.z;
      const tall = (o: { y0?: number; y1?: number }) =>
        !(o.y1 !== undefined && lensY > o.y1 + .05)
        && !(o.y0 !== undefined && lensY < o.y0 - .05);
      if (obstacles) for (const o of obstacles) {
        if (!(o.r >= 0) || !tall(o)) continue;
        const L2 = vx * vx + vz * vz;
        const t = L2 > 1e-9 ? Math.max(0, Math.min(1,
          ((o.x - target.x) * vx + (o.z - target.z) * vz) / L2)) : 0;
        if (Math.hypot(o.x - target.x - vx * t,
            o.z - target.z - vz * t) < o.r) return false;
      }
      if (boxes) for (const b of boxes) {
        if (!tall(b)) continue;
        const cos = Math.cos(b.rot), sin = Math.sin(b.rot);
        const ax = (target.x - b.x) * cos - (target.z - b.z) * sin;
        const az = (target.x - b.x) * sin + (target.z - b.z) * cos;
        const bx = (ex - b.x) * cos - (ez - b.z) * sin;
        const bz = (ex - b.x) * sin + (ez - b.z) * cos;
        let lo = 0, hi = 1, hit = true;
        for (const [a, d, half] of [[ax, bx - ax, b.hw],
            [az, bz - az, b.hd]] as const) {
          if (Math.abs(d) < 1e-9) { if (Math.abs(a) > half) hit = false; continue; }
          let t1 = (-half - a) / d, t2 = (half - a) / d;
          if (t1 > t2) [t1, t2] = [t2, t1];
          lo = Math.max(lo, t1); hi = Math.min(hi, t2);
          if (lo > hi) hit = false;
        }
        if (hit) return false;
      }
      return true;
    };
    // Drive69 lane08 slide-around (Ratin: camera changes at certain
    // angles near vehicles). Pull-in alone is discontinuous at a
    // parked gaadi's silhouette: hero beside a truck (doorstep,
    // x1.3) turning at .5 rad/s spent 57% of frames collapsed to
    // 0.21 m horiz / y4.90 top-down, because the ray entry jumps
    // from full distance (miss) to ~0.2 m (corner hit) in one
    // degree and the hard cap teleports the lens up. GTA slides
    // the lens AROUND the bodywork instead: when the straight ray
    // would collapse below 62% of horizDist (on foot / slow
    // manoeuvre only — at driving speed pull-in+lift is brief and
    // a sideways swing would fight steering), search yaw offsets
    // for the smallest arc that restores >=92% reach, preferring
    // the side already chosen (hysteresis, no flip-flop centred
    // behind a truck). Offset eases (tau .12 s, cap 3 rad/s);
    // pull-in below still runs along the deflected ray, so the
    // lens can never clip while the arc catches up. Clear ray =
    // want 0, so open-ground framing is bit-identical.
    let wantDeflect = 0;
    const allowedBase = allowedAt(yawPos);
    // Drive70 lane08: graze trigger (see clearAt) — slide before
    // the inflated-boundary snap, not after it. Only computed in
    // the slide-eligible regime; open ground clearance is large
    // and framing stays bit-identical.
    // Drive71 lane08: slide was gated off above 2.5 m/s, so a
    // village-speed turn beside a house (5 m/s, .5 rad/s) had no
    // arc to take: pull-in collapsed to 1.07 m / y5.48 top-down
    // with a 1.70 m one-frame snap. Severe collapse (<40% reach)
    // now slides at up to 8 m/s too — GTA arcs around the house;
    // graze trigger stays slow-only (below) and highway speed
    // keeps pull-in only, so steering is not fought at pace.
    const slowSlide = onFoot || Math.abs(speed) < 2.5;
    // Turning only: straight-line collapse at speed is brief
    // (pull-in handles it, Drive42 wall/tree cases); a sustained
    // turn beside a house is where the arc must take over.
    // Drive72 lane03: slide-around only while the PLAYER is
    // moving/turning/dragging (or an arc is already committed).
    // At a standstill backed to a long wall it arced the lens
    // 90deg sideways unprompted (trace shake scenario: roll
    // clamp never bound, rollWall .033) and unwound at
    // 3 rad/s x 6.3 m = 18.6 m/s when the wall cleared (trace
    // pull-out). Stationary occlusion is pull-in+lift: stable,
    // centred, and the shake clamp guards it as designed.
    const targetRate = this.prevTargetXZ !== null && dt > 0
      ? Math.hypot(target.x - this.prevTargetXZ.x,
          target.z - this.prevTargetXZ.z) / dt : 0;
    // Drive72: first frame / teleport — no settled framing to
    // protect, so the hard cap below must engage uncapped
    // (Drive71 deferral left a spawn lens beyond a wall for
    // ~0.4 s, trace shake/pull-in worst -6.84 m).
    const camTeleport = this.prevTargetXZ === null || targetRate > 25;
    this.prevTargetXZ = { x: target.x, z: target.z };
    // Drive126: playerMoving is REAL motion only. Counting
    // |deflect|>.05 made an engaged arc self-sustaining: slow
    // reverse toward a wall, stop, and the Drive72 standstill
    // guard below could never fire — lens stranded ~70deg
    // sideways forever (playtest125 P0-1). The arc now unwinds
    // home at a standstill; floor retention at a stop rides
    // parkFloorLatch instead (floorActive below), not deflect.
    const playerMoving = Math.abs(speed) > .12 || targetRate > .12
      || Math.abs(headingRate) > .03 || this.dragging;
    const slideEligible = horizDist > 1e-6 && (slowSlide
      || (Math.abs(speed) < 8 && Math.abs(headingRate) > .12
        && allowedBase < horizDist * .4));
    // Drive78: cap = engage threshold (early-out below it is
    // exact enough to trigger; at/above it the full min is
    // measured, so the release threshold below stays exact).
    const clearBase = slideEligible ? clearAt(yawPos, CAM.pullPad * .9) : Infinity;
    // Trigger hysteresis: once committed to an arc, keep sliding
    // until the straight ray is near-full — dropping to want=0 at
    // 62% unwound the lens back through the truck (h155 probe).
    // Drive78 lane03: that was the only hysteresis. The graze
    // trigger itself (clearance < .315 m) engaged/disengaged on
    // the same threshold with no dwell, and the search result
    // could toggle arc/0 at a silhouette boundary, so walking the
    // bridge past a parked gaadi (or wiggling heading beside one)
    // flipped the camera mode repeatedly (probe: heading wiggle
    // by a truck on the bridge, 6 mode flips / 4.5 rad deflect
    // travel in 20 s, lens jumps .275 m/frame). The jump was
    // radial: allowed reach is discontinuous at a silhouette, so
    // when the ray crossed, pull-in lunged in at 16 m/s for two
    // frames before the arc caught up (on-foot pull-in cap
    // below). Release only on a genuinely clear ray
    // (clearance > 1.6*pad AND reach > 95%) or a .5 s dwell
    // since the trigger last fired, and the committed side is
    // penalised against flipping for the whole hold, not only
    // once |deflect| > .4.
    // Drive96 slice A: early, predictive trigger in the slow
    // manoeuvre regime (not reversing). The old trigger waited for
    // reach <62% / graze <.9 pad while radial pull-in started at
    // <100% reach, so pull-in had a head start the arc never
    // recovered (sandwich probe: collapse to .22 m). Engage the
    // search at the same 92% reach a full arc targets, on a wider
    // graze, or where the ray will point in .35 s of sustained
    // parking turn. Release hysteresis unchanged; open ground
    // (clear ray, no turn into geometry) never triggers.
    // Driving only: on-foot slide already works (Drive70/71/78
    // gates); early trigger + floor there regressed walk-past-truck
    // (jump .089->.407, minD 4.70->.27) in probe.
    // Drive183 G6 camera revPark (drive177): parking regime in
    // reverse only after swing substantially complete + slow
    // genuine reverse; transit/S-tap/fast reverse legacy-identical.
    const revPark = !onFoot && this.reversing && speed < -0.25
      && speed > -2.5
      && Math.abs(wrapPi(this.yaw - (heading + Math.PI))) < 0.35;
    const parkSlide = !onFoot && Math.abs(speed) < 2.5
      && (!this.reversing || revPark);
    const slideTrigger = slideEligible
      && ((parkSlide && (allowedBase < horizDist * .92
            || clearBase < CAM.pullPad * 1.6
            || allowedAt(yawPos + headingRate * .35) < horizDist * .92))
        || (slowSlide && clearBase < CAM.pullPad * .9)
        || allowedBase < Math.min(horizDist,
          Math.max(this.pullMinDist * cosPitch * 1.15,
            horizDist * (Math.abs(this.deflect) > .4 ? .92 : .62))));
    if (slideTrigger) {
      // Drive96 slice B: one scoring rule for full AND partial arcs
      // (was two tiers: partial picked max allowedAt alone, cost only
      // breaking +-.05 m ties, so the opposite side won for +.06 m of
      // reach and crossed the bodywork, and path clearance to the
      // candidate was never sampled). Score = effective radius
      // - .35*|off| (nearer arcs win ties / continuity); while an
      // arc is committed, opposite-side candidates need >1.5 m of
      // value gain over the best same-side candidate; top-3 by score
      // get a path-clearance penalty/bonus (4 samples, bounded cost).
      type Cand = { off: number; value: number; full: boolean; score: number };
      const cands: Cand[] = [];
      const committed = this.slideSide !== 0 ? this.slideSide
        : Math.sign(this.deflect);
      // Search to 150deg: beside a long truck the same-side clearing
      // arc grows past 90deg as the hero turns; capping at 86deg
      // forced a side flip through the bodywork (~1 s collapsed).
      if (parkSlide) for (let m = .03; m <= 2.621; m += .06) for (const sgn of [1, -1]) {
        const off = sgn * m, allow = allowedAt(yawPos + off);
        // A clearing arc must also clear the graze (clearance
        // >= .8 pad), else the lens parks on the silhouette and
        // the boundary snap returns on exit (Drive70).
        const full = allow >= horizDist * .92
          && clearAt(yawPos + off, CAM.pullPad * .8) >= CAM.pullPad * .8;
        const value = Math.min(allow, horizDist);
        cands.push({ off, value, full, score: value - .35 * m
          - (committed !== 0 && Math.sign(off) !== committed ? .18 : 0) });
      }
      const hardCommit = committed !== 0
        && (Math.abs(this.deflect) > .4 || this.slideHoldT < .5);
      let eligible = cands;
      if (hardCommit) {
        const bestSame = Math.max(-Infinity, ...cands
          .filter(c => Math.sign(c.off) === committed)
          .map(c => c.value));
        eligible = cands.filter(c => Math.sign(c.off) === committed
          || c.value > bestSame + 1.5);
      }
      eligible.sort((a, b) => b.score - a.score);
      // Path penalty for the top-3 only (<=12 clearAt calls, slide
      // frames only): crossing geometry en route to the candidate
      // is heavily penalised, a clear path bonused.
      const fromYaw = this.posYawS ?? (yawPos + this.deflect);
      for (const c of eligible.slice(0, 3)) {
        const toYaw = yawPos + c.off + 2 * Math.PI
          * Math.round((fromYaw - (yawPos + c.off)) / (2 * Math.PI));
        let minClear = Infinity;
        for (let i = 1; i <= 4; i++)
          minClear = Math.min(minClear, clearAt(
            fromYaw + (toYaw - fromYaw) * i / 5, CAM.pullPad * .8));
        if (minClear <= 0) c.score -= 2;
        else if (minClear >= CAM.pullPad * .8) c.score += .3;
      }
      eligible.sort((a, b) => b.score - a.score);
      const best = eligible[0];
      // +.05 rad past the arc (full or partial): deflect lag
      // otherwise parks the ray exactly on the silhouette corner.
      if (parkSlide && best && (best.full || best.value > allowedBase + .1))
        wantDeflect = best.off + Math.sign(best.off) * .05;
      else if (!parkSlide) {
        // Legacy two-tier search outside the parking regime: v2
        // scoring on foot collapsed turn-beside-circle (minD
        // 4.70->.26, jump 1.10) — on-foot/village/reverse keep the
        // Drive70/71/78-proven selection exactly.
        let fullCost = Infinity, fullOff = 0;
        let partCost = Infinity, partOff = 0, partAllow = -1;
        for (let m = .03; m <= 2.621; m += .06) for (const sgn of [1, -1]) {
          const off = sgn * m, allow = allowedAt(yawPos + off);
          const cost = m + (committed !== 0
            && Math.sign(off) !== committed
            ? .18 + (Math.abs(this.deflect) > .4
                || this.slideHoldT < .5 ? 2.0 : 0) : 0);
          if (allow >= horizDist * .92
              && clearAt(yawPos + off, CAM.pullPad * .8) >= CAM.pullPad * .8) {
            if (cost < fullCost) { fullCost = cost; fullOff = off; }
          } else if (allow > partAllow + .05
              || (allow > partAllow - .05 && cost < partCost)) {
            partCost = cost; partOff = off;
            partAllow = Math.max(partAllow, allow);
          }
        }
        if (fullCost < Infinity)
          wantDeflect = fullOff + Math.sign(fullOff) * .05;
        else if (partAllow > allowedBase + .1) wantDeflect = partOff;
      }
      // Drive78 hold bookkeeping: record a real arc; a search that
      // momentarily finds nothing better at the boundary keeps the
      // held arc instead of toggling the mode off for a frame.
      if (wantDeflect !== 0) {
        this.slideWant = wantDeflect;
        this.slideSide = Math.sign(wantDeflect);
        this.slideHoldT = 0;
      } else if (this.slideWant !== 0 && this.slideHoldT < .5
          && playerMoving) wantDeflect = this.slideWant;
    } else {
      // Drive78 release hysteresis: hold the arc through short
      // clear gaps / boundary chatter; release only on a
      // genuinely clear ray or after the .5 s dwell. Leaving
      // slide eligibility (driving speed) releases at once, as
      // before — pull-in owns the lens there.
      this.slideHoldT += Math.max(0, dt);
      const genuinelyClear = slideEligible
        && clearBase > CAM.pullPad * 1.6
        && allowedBase > horizDist * .95;
      if (this.slideWant !== 0 && slideEligible && playerMoving
          && this.slideHoldT < .5 && !genuinelyClear)
        wantDeflect = this.slideWant;
      else if (genuinelyClear || this.slideHoldT >= .5
          || !slideEligible) {
        this.slideWant = 0; this.slideSide = 0;
      }
    }
    // Drive72: at a standstill only a SMALL clearing arc may
    // engage (<=.55 rad, e.g. lens grazing a wall corner at
    // spawn/reverse-swing start, trace clearance bound); a
    // big arc (90deg around a long wall) is the unprompted
    // camera change Ratin reported — pull-in+lift owns that.
    if (!playerMoving && Math.abs(wantDeflect) > .55) wantDeflect = 0;
    // Smooth the LENS yaw in continuous space, not the offset:
    // hero turning beside a truck pins the lens south, then the
    // clearing arc moves to the north side — offset smoothing
    // flipped deflect -1.5 -> +1.5 straight through the truck
    // (~1 s collapsed). Choosing the 2pi representation of the
    // desired lens yaw nearest the current lens yaw arcs it
    // around the east side instead. Clear ray: desired = yaw,
    // same continuity, so unwind never crosses bodywork either.
    let deflectRate = 0;
    const desiredPosYaw = yawPos + wantDeflect;
    if (this.posYawS === null) this.posYawS = desiredPosYaw;
    // Representation bias: continue arcing the way deflect is
    // already going (desired opposite the lens is a coin flip
    // otherwise, and the losing flip crosses the truck).
    // Drive70 lane08: centre the candidate representations on the
    // current lens yaw first — yaw accumulates unbounded over
    // sustained turns, and with raw k in [-1,1] the long-way-round
    // representation fell out of the candidate set on the second
    // rotation at a house corner (unwind crossed the house again,
    // 3.20 m jump, after the first rotation was fixed).
    const centred = desiredPosYaw + 2 * Math.PI
      * Math.round((this.posYawS - desiredPosYaw) / (2 * Math.PI));
    let wrapped = centred, bestScore = Infinity;
    for (const k of [-1, 0, 1]) {
      const cand = centred + k * 2 * Math.PI;
      let score = Math.abs(cand - this.posYawS)
        - (this.deflect !== 0
          && Math.sign(cand - this.posYawS) === -Math.sign(this.deflect)
          ? .5 : 0);
      // Committed arc: sample the unwind path itself. The short
      // way home can cross the truck even when both endpoints are
      // clear (h155 probe); a clear path beats a shorter blocked
      // one by a wide margin.
      if (Math.abs(this.deflect) > .4 && horizDist > 1e-6) {
        // Drive70 lane08: sample CLEARANCE, not allowed reach —
        // endpoint-clear grazes now report full reach even when
        // the unwind path crosses bodywork, which chose the
        // through-truck flip behind a gaadi (3.69 m one-frame
        // jump). A crossing path is penalised, a clear path
        // bonused, so the lens arcs the long way around.
        let minClear = Infinity;
        for (let i = 1; i < 8; i++)
          minClear = Math.min(minClear, clearAt(
            this.posYawS + (cand - this.posYawS) * i / 8,
            CAM.pullPad * .8));
        if (minClear >= CAM.pullPad * .8) score -= 1.2;
        else if (minClear <= 0) score += 4; // > short-way + bias advantage, else unwind crosses the house corner (3.20 m jump)
      }
      if (score < bestScore) { bestScore = score; wrapped = cand; }
    }
    if (dt > 0) {
      const step = (wrapped - this.posYawS)
        * (1 - Math.exp(-dt / .08));
      // Drive71 lane08: ease the arc as the lens endpoint nears
      // geometry (last frame's clearance): at full 3 rad/s the
      // endpoint's tangential speed carries it deep into a truck
      // side between frames while radial pull-in retreats along
      // the wrong axis, exiting via cap snap / corner clip.
      // Floor .3 keeps the lens following a turning hero.
      const arcK = isFinite(this.prevEndpointClear)
        ? Math.max(.3, Math.min(1,
            (this.prevEndpointClear + .02) / .2)) : 1;
      const cap = 3 * dt * arcK;
      let applied = Math.max(-cap, Math.min(cap, step));
      // Drive72 lane03: cap the UNWIND (deflect shrinking toward
      // a clear ray) at pull-out tangential speed. The 3 rad/s
      // arc cap is 18.6 m/s of lens travel at pickup distance —
      // the trace pull-out pop. Yaw-follow (hero turning in the
      // open) is not capped: only the deflect-reduction part.
      const yawFollow = this.prevYawForPos === null ? 0
        : wrapPi(yawPos - this.prevYawForPos);
      // Drive78 lane03: cap the deflect-change component on ENGAGE
      // too, not only unwind — on foot. Engaging the arc ran at
      // the raw 3 rad/s cap = 14 m/s tangential at foot distance
      // (probe: .275 m/frame lens travel wiggling heading beside
      // a truck on the bridge — the glitchy angle change). Engage
      // budget 10 m/s tangential + turn rate (deflect must
      // still change as the arc geometry rotates in a sustained
      // turn / traffic crossing, Drive70/71 gates; radial
      // pull-in guards
      // clipping while the arc catches up). In a gaadi the arc
      // keeps the raw cap: a reverse swing beside a house needs
      // the fast arc or the lens crosses the wall and hard-cap
      // snaps (Drive70 reverse gate, jump .27 -> 1.00 when the
      // engage cap applied there). Unwind keeps pullOutSpeed +
      // full turn-rate allowance, as Drive72. Open ground
      // (deflect ~0, want 0) is untouched.
      if (wantDeflect === 0 && Math.abs(this.deflect) > .02) {
        const dComp = applied - yawFollow;
        if (dComp * this.deflect < 0) {
          // Drive126: unwind bonus (Drive125 walkcam probe:
          // village-4 settle 77.5->2.0deg; on-foot/reverse gated
          // out so walk-past + Drive70 swing stay bit-identical).
          const maxStep = ((CAM.pullOutSpeed
            + (this.reversing || onFoot ? 0 : 2.2 * Math.abs(this.deflect)))
            / Math.max(horizDist, 1) + Math.abs(headingRate)) * dt;
          applied = yawFollow + Math.max(-maxStep,
            Math.min(maxStep, dComp));
        }
      } else if (wantDeflect !== 0 && (onFoot
          || ((!this.reversing || revPark) && (Math.abs(speed) < 2.5
            || this.parkFloorLatch || this.slideFloorS > .01)))) {
        // Drive94: slow parking manoeuvre gets the on-foot engage
        // budget too (was raw 3 rad/s = ~20 m/s tangential at
        // pickup dist; parking turn beside a house: lens rate
        // 172deg/s, dist collapse .22 m). Reverse swing keeps the
        // raw cap (Drive70 gate: capped arc crosses the wall and
        // hard-cap snaps). Radial pull-in guards clipping meanwhile.
        const dComp = applied - yawFollow;
        const maxStep = (10 / Math.max(horizDist, 1)
          + Math.abs(headingRate)) * dt;
        applied = yawFollow + Math.max(-maxStep,
          Math.min(maxStep, dComp));
      }
      this.posYawS += applied; deflectRate = applied / dt - this.yawRate;
    } else this.posYawS = wrapped;
    const posYaw = this.posYawS;
    this.prevYawForPos = yawPos;
    this.deflect = wrapPi(posYaw - yawPos);
    const allowedNow = allowedAt(posYaw); // drive16: hard cap uses this, not the lead sample
    // Drive96 slice C: endpoint floor. While a slide arc is engaged
    // in the slow manoeuvre regime and the lens ENDPOINT at the
    // floor radius clears real geometry by > shakeMargin, radial
    // pull-in may not dive below slideFloor — the sight segment may
    // be briefly occluded (GTA-normal) but the lens does not
    // collapse onto the tail and lift does not take over framing.
    // If the floor endpoint is not clear, no floor: Drive17 law
    // exactly (a fixed floor would embed the lens in the wall).
    // Standstill/reverse/highway: no floor (pull-in+lift / raw caps).
    const slideFloor = Math.max(1.8, .55 * this.pullMinDist);
    const arcEngaged = wantDeflect !== 0 || Math.abs(this.deflect) > .15;
    // Raw lift at the floor radius, and the lift needed for the
    // floored lens to clear any roof over its endpoint. In the
    // sandwich the target itself penetrates the house footprint:
    // no arc value exists (allowedAt = 0 at every offset) and the
    // floor endpoint is inside the XZ footprint, but floored lens
    // + raw lift sits over the roof. Floor therefore also engages
    // on severe collapse with no arc, provided the floored lens
    // clears geometry in XZ or over its roof; lift cap rises just
    // enough to clear that roof (never above raw lift).
    // Drive126 close view: roof-clearance lift is geometry, not
    // framing. Close scales baseDist/pullback .55x but pullMinDist
    // (vehicle footprint) rightly stays, so pulledFloor off the
    // close dist shrank rawLiftFloor below roof height, the
    // endpoint test failed inside the house XZ, and the floor
    // never engaged (close minD 0.22m, playtest125 P0-2). Budget
    // lift off the chase-equivalent dist (dist/pullbackScale);
    // chase (scale 1) is bit-identical.
    const floorRefDist = this.dist
      / Math.max(.55, Math.min(1, isFinite(this.pullbackScale)
        ? this.pullbackScale : 1));
    const pulledFloor = Math.max(0, 1 - slideFloor / Math.max(floorRefDist, 1e-6));
    const rawLiftFloor = pulledFloor * pulledFloor * CAM.pullLift
      + Math.max(0, this.pullMinDist - slideFloor) * .9;
    // Drive126 red-fix: roof-clearance lift may exceed the
    // pull-law lift at the floor radius by up to pullPad. Auto
    // (pullMin 3.0, slideFloor clamped 1.8) budgets rawLiftFloor
    // 2.19 vs 2.376 needed over a 4 m roof: endpoint test failed
    // inside the footprint, floor dropped, lens collapsed to
    // 0.22 m for 196f — strictly worse than sitting pullPad
    // higher over the roof. Bounded, so a tall roof still fails
    // the endpoint test and pull-in law owns it (no top-down
    // over a haveli). Segment guard below stays at rawLiftFloor
    // (conservative Drive42 wall-crossing law).
    const liftBudget = rawLiftFloor + CAM.pullPad;
    const floorBaseY = ty + 1.6 + Math.sin(pitch) * slideFloor;
    // Drive125 #5 latch + Drive126 fresh village engage: floor
    // holds through the 2.5 m/s regime cliff until clear-ray
    // dwell .4s, speed >4.5 ONCE the ray has recovered, on-foot
    // or teleport. Fresh engage at village speed (2.5-5.5 m/s,
    // playtest125 P0-3: 0.22m/261f at 3-8 m/s) additionally
    // requires actual translation (targetRate: Drive42 static
    // target at speed-param 5 stays pull-in law), severe
    // collapse, endpoint clear, AND segment clear of tall
    // geometry (floorSegmentClear — the Drive42 wall-crossing
    // that got fresh engage restricted in Drive125). Village
    // entry enters the latch; a clear ray while the base/village
    // floor is active must not pre-arm the release dwell.
    // Endpoint scan only when a floor can engage or is decaying
    // (open/highway frames stay bit-identical, zero added cost).
    const floorCandidate = parkSlide || this.parkFloorLatch
      || this.slideFloorS > 0
      || (!onFoot && !this.reversing && targetRate > .12
        && Math.abs(speed) >= 2.5 && Math.abs(speed) < 5.5
        && allowedNow < slideFloor);
    const floorEndpointClearM = floorCandidate
      ? endpointClearAt(posYaw, slideFloor * cosPitch,
          floorBaseY + liftBudget) : Infinity;
    const baseFloorActive = parkSlide && playerMoving && !camTeleport
      && (arcEngaged || allowedNow < slideFloor)
      && floorEndpointClearM > CAM.shakeMargin;
    const villageFresh = !onFoot && !this.reversing && !camTeleport
      && targetRate > .12 && Math.abs(speed) >= 2.5
      && Math.abs(speed) < 5.5 && allowedNow < slideFloor
      && floorEndpointClearM > CAM.shakeMargin
      && floorSegmentClear(posYaw, slideFloor * cosPitch,
        floorBaseY + rawLiftFloor);
    if (baseFloorActive || villageFresh) this.parkFloorLatch = true;
    // Drive189 R4: latch must carry the whole three-point
    // (reverse->forward->reverse); clear-dwell release during the
    // second reverse swing decayed slideFloorS 1.87->0.43, then
    // the ray hit the house and pullFrac dove .80->.16 at
    // 16 m/s (minD .80, yJump .354). Hold the latch (not the
    // arc: revPark swing-transit law unchanged) while genuinely
    // reversing slow; floorActive still needs arc/allowed +
    // endpoint-clear, so open-ground reverse framing is unmoved.
    this.parkFloorClearT = allowedNow > slideFloor + .6
        && !baseFloorActive && !villageFresh
        && !(this.reversing && speed < -0.25 && speed > -2.5)
      ? this.parkFloorClearT + Math.max(0, dt) : 0;
    if (onFoot || camTeleport
        || (Math.abs(speed) > 4.5 && allowedNow > slideFloor)
        || this.parkFloorClearT > .4) this.parkFloorLatch = false;
    const villageFloor = (this.parkFloorLatch || villageFresh)
      && !onFoot && !this.reversing && playerMoving
      && Math.abs(speed) < 5.5 && allowedNow < slideFloor;
    // Latch holds the floor through a stop-mid-sandwich (and the
    // standstill deflect unwind) now that playerMoving no longer
    // counts deflect; entry still requires real motion above.
    const floorActive = (baseFloorActive || this.parkFloorLatch || villageFloor)
      && (playerMoving || this.parkFloorLatch)
      && !onFoot && !camTeleport
      && (arcEngaged || allowedNow < slideFloor)
      && floorEndpointClearM > CAM.shakeMargin;
    let roofLift = 0;
    if (floorActive) {
      const ex = target.x - Math.sin(posYaw) * slideFloor * cosPitch;
      const ez = target.z - Math.cos(posYaw) * slideFloor * cosPitch;
      const need = (clear: number, y1?: number) => {
        // Approach margin 1.3 (was 1.0): close-auto 45deg bias
        // swings the endpoint into the footprint faster than
        // the lift floor could rise from a 1.0 trigger (4 clip
        // frames, Y3.63-3.95 under a 4 m roof).
        if (clear <= 1.3 && y1 !== undefined)
          roofLift = Math.max(roofLift, y1 + .12 - floorBaseY);
      };
      if (obstacles) for (const o of obstacles)
        if (o.r >= 0) need(Math.hypot(ex - o.x, ez - o.z) - o.r, o.y1);
      if (boxes) for (const b of boxes) {
        const dx = ex - b.x, dz = ez - b.z;
        const cos = Math.cos(b.rot), sin = Math.sin(b.rot);
        const lx = Math.abs(dx * cos - dz * sin) - b.hw;
        const lz = Math.abs(dx * sin + dz * cos) - b.hd;
        need(Math.hypot(Math.max(lx, 0), Math.max(lz, 0))
          + Math.min(Math.max(lx, lz), 0), b.y1);
      }
    }
    // Rate-limit floor/lift-cap state so late activation (arc finds
    // a clear floor endpoint after a dive) never steps the lens.
    { const tgt = floorActive ? slideFloor : 0;
      // Drive126 vertical pop (0.77m/frame, playtest125 P1-4):
      // floor decay at pullInSpeed 16 vanished the effDist
      // backstop in ~0.1s and lift (dY/deffDist ~ -.82) snapped
      // the lens up. Decay at pullOutSpeed; fast decay only
      // teleport/on-foot or endpoint actually inside geometry.
      // Lift cap likewise holds while latched, not just while
      // floorActive flickers on.
      const step = (tgt > this.slideFloorS ? CAM.pullOutSpeed
        : (camTeleport || onFoot || floorEndpointClearM < 0)
          ? CAM.pullInSpeed : CAM.pullOutSpeed) * Math.max(0, dt);
      this.slideFloorS += Math.max(-step, Math.min(step,
        tgt - this.slideFloorS));
      const capTgt = (floorActive || this.parkFloorLatch)
        ? Math.max(1.6, Math.min(roofLift, liftBudget)) : 99;
      // Snap cap down on activation, else cap descending from 99
      // at 4 m/s never binds during the dive (probe maxY 5.19 vs
      // 4.12 roof-clear target). Drive126 red-fix: the snap bound
      // must cover the CURRENT effective lift, which is
      // min(max(raw, slideLiftFloorS), cap) — not min(raw, cap).
      // When the endpoint left the roof approach margin
      // (roofLift 2.371 -> 0, capTgt 1.6) the old bound snapped
      // cap 2.371 -> 1.600 in one frame while slideLiftFloorS
      // still held lift at 2.371: the 0.766 m/frame Y-pop
      // (D10/close pickup/thar/auto). Bound by max(raw at the
      // floored effDist, slideLiftFloorS) and the cap then
      // descends at the 4 m/s capStep — no Y step, ever.
      if (floorActive) this.slideLiftCapS = Math.min(this.slideLiftCapS,
        Math.max(capTgt, this.slideLiftFloorS,
          (1 - this.pullFrac) ** 2 * CAM.pullLift
          + Math.max(0, this.pullMinDist
            - Math.max(this.dist * this.pullFrac, this.slideFloorS)) * .9));
      const capStep = 4 * Math.max(0, dt);
      this.slideLiftCapS += Math.max(-capStep, Math.min(capStep,
        capTgt - this.slideLiftCapS));
      // Lift FLOOR for roof clearance: raw lift mid-dive is below
      // roofLift (probe: lens entered house XZ at Y3.70 < roof 4,
      // next frame uncapped cap snapped it .45 m). Rise at
      // 3.75 m/s (was 3; with the 1.3 approach margin above,
      // close-auto min Y inside house XZ is 4.12 = roof+.12,
      // clip 4f -> 0; 6 m/s regressed accel-out clip) from
      // activation so the lens is over the roof before its
      // endpoint crosses the footprint.
      const liftFloorTgt = floorActive
        ? Math.min(roofLift, liftBudget) : 0;
      const lfStep = 3.75 * Math.max(0, dt);
      this.slideLiftFloorS += Math.max(-lfStep, Math.min(lfStep,
        liftFloorTgt - this.slideLiftFloorS)); }
    let allowedHoriz = allowedNow;
    // Drive13 swing lead: also cast where the camera yaw is heading
    // (yawRate is the clamped total rate, drag springback included) so
    // pull-in starts before a fast swing carries the lens into a wall.
    // Drive69 lane08: lead must ride the DEFLECTED ray's rate.
    // yawRate alone sampled where the undeflected yaw was heading
    // (into the truck) while deflect cancelled it, so allowedHoriz
    // stayed collapsed and pull-out never recovered while turning
    // beside a gaadi (lens pinned 1.17 m for seconds).
    const swingLead = (this.yawRate + deflectRate) * CAM.pullLead;
    if (Math.abs(swingLead) > .02)
      allowedHoriz = Math.min(allowedHoriz, allowedAt(posYaw + swingLead));
    // Convert the horizontal cap back to a `dist` fraction (same pitch),
    // never closer than pullMin to the target even if the obstacle is.
    const minFrac = Math.min(1, this.pullMinDist / this.dist); // h14: floor from vehicle centre must clear its half-length
    // Drive9: when the ray is truly blocked BEFORE the floor (backed
    // up to a house), the floor embedded the camera inside the wall.
    // Allow pulling below the floor to CAM.pullMin, compensated by
    // extra lift below so it looks down over the tail, not into it.
    const blockedBeforeFloor = allowedHoriz < this.pullMinDist * cosPitch;
    // DRIVE17: the CAM.pullMin floor itself embedded the lens when
    // the obstacle entry was closer than 1.2m of horizontal reach
    // (probe: target 0.8m off a parked truck's end, camera floored
    // at 1.2m behind target = 0.37m INSIDE the truck; side scallop
    // target 2.3m from truck centre left 0.03m clearance vs the
    // 0.35 pad). The floor may not exceed the allowed reach (+slack,
    // matching the hard cap below): pull closer and let lift carry
    // the framing instead of sitting inside the bodywork.
    const allowedFrac = horizDist > 1e-6
      ? Math.max(0, Math.min(1, allowedHoriz / horizDist)) : 1;
    let floorFrac = blockedBeforeFloor
      ? Math.min(1, CAM.pullMin / this.dist,
          allowedFrac + CAM.pullSlack / Math.max(this.dist, 1e-6))
      : minFrac;
    if (floorActive) // Drive96: radial floor from endpoint clearance
      floorFrac = Math.max(floorFrac,
        Math.min(1, slideFloor / Math.max(this.dist, 1e-6)));
    const wantFrac = horizDist > 1e-6
      ? Math.max(floorFrac, Math.min(1, allowedHoriz / horizDist)) : 1;
    const rate = wantFrac < this.pullFrac ? CAM.pullInRate : CAM.pullOutRate;
    // Drive13: velocity-cap the pull movement (see CAM.pullInSpeed),
    // then hard-cap past the inflated entry point by pullSlack so
    // smoothing lag can never leave the lens inside real geometry.
    // The hard cap only bites when allowed shrinks faster than the
    // capped smoothing can follow (fast swing, teleport/spawn); in
    // normal driving allowed moves continuously and it never engages.
    const pullFrac0 = this.pullFrac; // Drive71 lane08: frame-start, caps total pull travel below
    let pullDelta = (wantFrac - this.pullFrac)
      * (1 - Math.exp(-Math.max(0, dt) * rate));
    // Drive71 lane08: endpoint near/inside geometry (arcing into
    // a truck corner between house and gaadi): radial retreat at
    // pullInSpeed loses to the endpoint's tangential speed and
    // the lens ends deep inside, exiting via cap snap. Retreat
    // 2.5x faster while the endpoint is inside/at geometry — still
    // velocity-capped (no teleport), clip exits in 1-2 frames.
    // Drive78 lane03: on foot with a clear endpoint, 16 m/s
    // pull-in is a visible lunge toward the hero when allowed
    // reach steps at a silhouette (bridge wiggle probe: .275
    // m/frame for two frames, endpoint never near geometry).
    // 9 m/s still outruns walking/turning geometry approach
    // and the slide arc; endpoint at/inside geometry keeps the
    // full Drive71 retreat, and in a gaadi (reverse swing into
    // a wall) pull-in speed is unchanged.
    // Drive96 slice C: couple radial pull-in to arc progress. While
    // the arc is engaged and not yet arrived and the endpoint
    // itself clears geometry, cap the lunge at 2.5 m/s (was 7.5):
    // the arc no longer has to win a sprint against the dive. The
    // moment the endpoint nears geometry, existing law resumes
    // exactly — clipping protection untouched, only dive slowed.
    const arcNotArrived = wantDeflect !== 0
      && Math.abs(wrapPi(desiredPosYaw - (this.posYawS ?? desiredPosYaw))) > .15;
    const pullInNow = this.prevEndpointClear < .02 && !floorActive
      ? CAM.pullInSpeed * 2.5
      : (parkSlide || this.parkFloorLatch || villageFloor
          || this.slideFloorS > .01)
          && (arcNotArrived || floorActive)
          && this.prevEndpointClear > CAM.pullPad
        ? 2.5
      : floorActive && this.prevEndpointClear > -.5
        ? 7.5 // Drive96: dive only to the proven-clear floor, not 16 m/s pop
      : (onFoot || revPark || (!this.reversing && Math.abs(speed) < 2.5))
          && this.prevEndpointClear > CAM.pullPad
        ? 7.5 : CAM.pullInSpeed; // Drive94 slow manoeuvre = on-foot lunge cap; endpoint near geometry: full retreat (sandwich/traffic gates)
    const maxPullDelta = (pullDelta < 0 ? pullInNow : CAM.pullOutSpeed)
      * Math.max(0, dt) / Math.max(this.dist, 1e-6);
    pullDelta = Math.max(-maxPullDelta, Math.min(maxPullDelta, pullDelta));
    this.pullFrac += pullDelta;
    // Drive16: hard cap from the ACTUAL yaw ray only. Capping from
    // the lead-sampled wantFrac snapped the camera up to 1.60m in
    // one frame when the lead ray crossed a house corner (reverse
    // swing / 3-point turn) — the lead sample now only starts the
    // smoothed pull earlier (pullLead .2), the cap still guarantees
    // the lens never sits past the real entry point + pullSlack.
    // Probe: max jump 1.60->0.46m, 3-point 0.98->0.47m, min wall
    // clearance 0.18-0.24m in those swings (was 0.30-0.32, never <0).
    const fracNow = horizDist > 1e-6
      ? Math.max(floorFrac, Math.min(1, allowedNow / horizDist)) : 1;
    // Drive19: cap from the actual-ray allowed fraction, not
    // fracNow. When blocked before the floor, floorFrac already
    // includes the slack (allowedFrac + pullSlack/dist, drive17),
    // so capping at
    // fracNow + pullSlack/dist counted it twice: with the entry
    // point <~1.2 m out (backed to a house, spawn/teleport, swing
    // into a close wall) the transient lens sat pullPad -
    // 2*pullSlack*cos(pitch) = -0.077 m INSIDE the wall for the
    // first frames, and the shake clamp (allow >= 0, no worsening)
    // could not pull it back out. allowedFrac + slack/dist is
    // still >= floorFrac by construction, so steady framing is
    // unchanged; transient clearance is now the steady bound
    // pullPad - pullSlack*cos(pitch) = 0.136 m. Trace-gated.
    // Drive71 lane08: allowedNow is discontinuous at a REAL
    // silhouette whose entry sits near the target (hero beside a
    // tree/pole circle r.35, between truck and house, traffic
    // gaadi crossing the ray): one frame the endpoint-clear graze
    // keeps full reach, next frame the ray clips real geometry
    // and allowedNow ~= 0, so this hard cap teleported the lens
    // 4.37 m (circle) / 4.14 m (traffic) / 1.46 m (sandwich)
    // overhead in one frame. The cap exists to keep the lens out
    // of geometry — when the lens ENDPOINT itself clears real
    // geometry by > shakeMargin, only the view segment is briefly
    // occluded, and the velocity-capped pull smoothing above
    // (16 m/s) brings the lens in over ~0.3 s with no snap and
    // no clip. Endpoint inside/near geometry (spawn in a wall,
    // obstacle reaching the lens): cap engages exactly as before.
    // Drive96: endpoint clearance via endpointClearAt (extracted
    // above, same math). Judged at frame-start radius: the smoothed
    // endpoint can already be inside a corner it swung into this
    // frame, which read as spawn-in-wall and uncapped the snap.
    const endpointClear = endpointClearAt(posYaw,
      cosPitch * this.dist * Math.max(this.pullFrac, pullFrac0),
      ty + 1.6 + Math.sin(pitch)
        * Math.max(this.dist * this.pullFrac, this.slideFloorS)
        + Math.min(Math.max((1 - this.pullFrac) ** 2 * CAM.pullLift
          + Math.max(0, this.pullMinDist
            - Math.max(this.dist * this.pullFrac, this.slideFloorS)) * .9,
          this.slideLiftFloorS), this.slideLiftCapS));
    // Engage at pullPad, not shakeMargin: a lens arcing at
      // 3 rad/s covers the last 0.12 m to a wall inside one
      // frame and arrives already inside (uncapped snap);
      // starting the rate-limited retreat at pullPad keeps the
      // endpoint out (probe sandwich/traffic clip=0).
      // Drive96: floor active + endpoint clear of geometry: the
      // segment-based hard cap must not snap the lens below the
      // floor for a merely-occluded sight segment.
      if (fracNow < 1 && (endpointClear <= CAM.pullPad || camTeleport)
          && !(floorActive && endpointClear > CAM.shakeMargin
            && !camTeleport)) {
      // Drive71 lane08: endpoint near but not inside geometry
      // (lens arcing through the blocked side between truck and
      // house, where no clearing arc exists): the cap engaging
      // at shakeMargin still snapped 1.38 m in one frame.
      // Rate-limit the cap so TOTAL pull travel this frame stays
      // within pullInSpeed — the lens retreats at 16 m/s, faster
      // than traffic/obstacle approach. A shallow corner clip
      // (clear > -.2, arcing into a truck corner) stays
      // rate-limited too: uncapping there was the 1.38 m snap,
      // and the retreat exits the corner in 2-3 frames. Only a
      // DEEP endpoint arrived at in one frame (spawn/teleport
      // inside a wall: last frame clear, now <-.2) teleports out
      // via the uncapped cap; arcing in gradually (last frame
      // already near/inside) stays rate-limited.
      // Drive72: no slack on the spawn/teleport cap — radial
      // slack on an oblique face is worth less perpendicular
      // clearance (reverse-swing bearing 150 frame 0: .118 m
      // vs .13 bound); settled framing keeps its slack.
      const capFrac = Math.min(1, allowedNow / horizDist)
        + (camTeleport ? 0 : CAM.pullSlack)
          / Math.max(this.dist, 1e-6);
      this.pullFrac = Math.min(this.pullFrac, camTeleport
          || (endpointClear < -.2 && this.prevEndpointClear > 0
            && !floorActive && this.slideFloorS <= .01)
            // Drive96/126: floor (incl. decaying backstop) bounds
            // the retreat — uncapped cap on floor exit was the
            // 0.77m vertical snap (effDist step, XZ jump 0.04m)
        ? capFrac
        : Math.max(capFrac, pullFrac0
            - pullInNow * Math.max(0, dt)
              / Math.max(this.dist, 1e-6)));
    }
    this.prevEndpointClear = endpointClear;
    // DRIVE17: same floor fix for the final distance — when blocked
    // before the floor, effDist may go below CAM.pullMin down to the
    // actual-ray allowed reach (hard cap above bounds pullFrac to
    // allowed+slack, so this never re-embeds the lens).
    const effMin = blockedBeforeFloor
      ? Math.min(CAM.pullMin, Math.max(0, allowedNow) / cosPitch)
      : CAM.pullMin;
    const effDist = Math.max(effMin, this.dist * this.pullFrac,
      this.slideFloorS); // Drive96 rate-limited floor backstop
    // Raise as the pull hardens (quadratic: negligible for a graze, ~1.7 m
    // at minimum distance) so a camera backed into a wall looks down over
    // the hero/vehicle instead of into its back.
    const pulled = 1 - this.pullFrac;
    // Drive96: lift cap while the floor is active (<=1.6 m vs ~5 m
    // collapsed / ~2.6 m uncapped at the floor): see over the tail
    // at slideFloor, not top-down. Rate-limited via slideLiftCapS.
    const lift = Math.min(Math.max(pulled * pulled * CAM.pullLift
      + Math.max(0, this.pullMinDist - effDist) * .9,
      this.slideLiftFloorS), this.slideLiftCapS); // drive9 below-floor lift

    // Camera Y rides the filtered body height, not raw centre ground:
    // a breaker at 50 bobbed the camera 8.5cm in 0.12s (drive4).
    // Drive69 lane08 jump/crouch: on foot the lens followed 83% of
    // the jump apex (jumpLaw .72 m; comment said .42 pre-Drive86)
    // — hero barely left the frame
    // centre, the world bobbed instead. Rising on foot eases at
    // tau .45 (partial follow, hero rises in frame, landing dip
    // unchanged); falling/crouch/terrain/driving keep tau .15, so
    // crouch drop (.32 m) and canal-bank framing are untouched.
    if (this.smoothY === null || Math.abs(ty - this.smoothY) > 1) this.smoothY = ty;
    else this.smoothY += (ty - this.smoothY)
      * (1 - Math.exp(-Math.max(0, dt)
        // Drive94: on foot .45 up / .15 down rectified terrain
        // undulation into a sawtooth world-bob (falling tracked
        // 3x faster than rising). .35/.25 keeps the partial jump
        // follow (Drive69) with far less rectification; driving
        // keeps .15 both ways (breaker filter, drive4).
        / (onFoot ? (ty > this.smoothY ? .35 : .25) : .15)));
    const p: Vec3Like = {
      x: target.x - Math.sin(posYaw) * cosPitch * effDist,
      y: Math.max(1.2, this.smoothY + Math.sin(pitch) * effDist + 1.6 + lift - thumpDip),
      z: target.z - Math.cos(posYaw) * cosPitch * effDist,
    };
    // Drive10 trauma shake: layered-sine jitter (no per-frame random =
    // no white-noise buzz), applied to position + roll after lookAt.
    // Drive18: bound the positional shake by the clearance actually
    // available at the unshaken lens position, directionally: only
    // the component TOWARD each nearby obstacle is clamped (to
    // clearance - shakeMargin, never below zero), so the shake
    // slides along a wall instead of dying against it, and in open
    // space it is bit-identical to drive10. Obstacles/boxes are the
    // same lists pull-in uses, measured to REAL geometry (no
    // pullPad). For convex geometry the endpoint clearance is then
    // >= min(base clearance, shakeMargin): d(p+s) >= d(p) + s.n for
    // the outward normal n. The player's own gaadi is not in those
    // lists, so add a proxy circle around the target: radius
    // .75*pullMinDist contains every footprint box corner (worst
    // hypot(hw,hd)/pullMinDist = .745, pickup) yet at the pull
    // floor the lens sits pullMinDist*cos(pitch) out, clearance
    // >= .22*pullMinDist, so it never binds in normal framing —
    // only below-floor overhead shots lose the toward-target
    // component. Ground: downward shake capped by height above the
    // filtered target ground. Whatever positional shake the clamp
    // removes is handed to the roll below (rotation about the lens
    // cannot clip), so a wall hit still kicks.
    this.trauma = Math.max(0, this.trauma - Math.max(0, dt) * 1.4);
    const shake = this.trauma * this.trauma;
    // Drive64 lane13: speed micro-vibration (see speedShakeAmp).
    // frameSpd already caps reverse framing ~1m/s, so reverse and
    // village speeds stay still; phase accumulates at the
    // speed-riding freq instead of sin(now*freq) phase jumps.
    const spdKmh = frameSpd * 3.6;
    const spdAmp = onFoot || this.reducedMotion ? 0
      : Math.min(.05, speedShakeAmp(spdKmh)
        + effortShakeAmp(spdKmh, this.topKmh)); // Drive70 lane09
    if (spdAmp > 0) this.shakePhase = (this.shakePhase
      + Math.max(0, dt) * 2 * Math.PI * speedShakeHz(spdKmh))
      % (2 * Math.PI);
    let shakeK = 1; // fraction of XZ shake surviving the clamp
    if (shake > .0004 || spdAmp > 0) {
      const st = now * 47, ph = this.shakePhase;
      let sx = shake * .16 * Math.sin(st * 1.13)
        + spdAmp * .45 * Math.sin(ph * .83 + 1.7);
      let sy = shake * .11 * Math.sin(st * 1.71 + 2.1)
        + spdAmp * Math.sin(ph);
      let sz = shake * .16 * Math.cos(st * .97 + .7)
        + spdAmp * .35 * Math.cos(ph * 1.13 + .4);
      // [nx, nz, allowedToward] per nearby obstacle; only geometry
      // within shake reach (.226 max XZ) + margin can bind.
      const cons: [number, number, number][] = [];
      const near = CAM.shakeMargin + .27; // lane13: +.04 speed-shake XZ reach
      if (obstacles) for (const o of obstacles) {
        if (!(o.r >= 0)) continue;
        if ((o.y1 !== undefined && o.y1 <= p.y - CAM.shakeMargin)
          || (o.y0 !== undefined && o.y0 >= p.y + CAM.shakeMargin))
          continue; // Drive72: lens above/below it, shake cannot clip
        const dx = p.x - o.x, dz = p.z - o.z, rr = o.r + near;
        const d2 = dx * dx + dz * dz;
        if (d2 > rr * rr || d2 < 1e-12) continue;
        const d = Math.sqrt(d2);
        cons.push([dx / d, dz / d,
          Math.max(0, d - o.r - CAM.shakeMargin)]);
      }
      if (boxes) for (const b of boxes) {
        if ((b.y1 !== undefined && b.y1 <= p.y - CAM.shakeMargin)
          || (b.y0 !== undefined && b.y0 >= p.y + CAM.shakeMargin))
          continue; // Drive72: lens above/below it, shake cannot clip
        const dx = p.x - b.x, dz = p.z - b.z;
        const rr = Math.hypot(b.hw, b.hd) + near;
        if (dx * dx + dz * dz > rr * rr) continue;
        const cos = Math.cos(b.rot), sin = Math.sin(b.rot);
        const lx = dx * cos - dz * sin, lz = dx * sin + dz * cos;
        const ex = Math.abs(lx) - b.hw, ez = Math.abs(lz) - b.hd;
        let nlx: number, nlz: number, clear: number;
        if (ex > 0 || ez > 0) { // outside: closest point on the box
          const qx = lx - Math.max(-b.hw, Math.min(b.hw, lx));
          const qz = lz - Math.max(-b.hd, Math.min(b.hd, lz));
          clear = Math.hypot(qx, qz);
          if (clear < 1e-9) continue;
          nlx = qx / clear; nlz = qz / clear;
        } else { // inside: nearest face's outward normal, no worsening
          clear = Math.max(ex, ez);
          if (ex > ez) { nlx = Math.sign(lx) || 1; nlz = 0; }
          else { nlx = 0; nlz = Math.sign(lz) || 1; }
        }
        if (clear >= near) continue;
        // local -> world is the transpose of the transform above
        cons.push([nlx * cos + nlz * sin, -nlx * sin + nlz * cos,
          Math.max(0, clear - CAM.shakeMargin)]);
      }
      { // own-gaadi proxy circle (see above)
        const dx = p.x - target.x, dz = p.z - target.z;
        const d = Math.hypot(dx, dz), clear = d - .75 * this.pullMinDist;
        if (d > 1e-6 && clear < near)
          cons.push([dx / d, dz / d,
            Math.max(0, clear - CAM.shakeMargin)]);
      }
      const rawXZ = Math.hypot(sx, sz);
      if (cons.length && rawXZ > 1e-9) {
        // Project out the excess toward-component per constraint;
        // iterate for corners (clamping against one wall can push
        // into the next), then a final scale-down guarantees every
        // constraint holds even in an acute corner where the
        // projections converge slowly.
        for (let pass = 0; pass < 8; pass++) {
          let worst = 0;
          for (const [nx, nz, allow] of cons) {
            const dot = sx * nx + sz * nz;
            if (dot < -allow) {
              worst = Math.max(worst, -allow - dot);
              sx += (-allow - dot) * nx;
              sz += (-allow - dot) * nz;
            }
          }
          if (worst < 1e-7) break;
        }
        let k = 1;
        for (const [nx, nz, allow] of cons) {
          const dot = sx * nx + sz * nz;
          if (dot < -allow && dot < 0) k = Math.min(k, allow / -dot);
        }
        if (k < 1) { sx *= k; sz *= k; }
        shakeK = Math.min(1, Math.hypot(sx, sz) / rawXZ);
      }
      sy = Math.max(sy,
        -Math.max(0, p.y - this.smoothY! - CAM.shakeMargin));
      p.x += sx; p.y += sy; p.z += sz;
    }
    this.cam.position.copy(p);
    // Drive10 look-ahead: aim point slides ahead of the gaadi with
    // speed along camera yaw, so corners enter frame earlier; zero on
    // foot / reversing (aim stays on the hero/tail). Drive13: cap
    // 5.5 -> 7.5m and rate .24 -> .26 — the old cap was reached at
    // 82km/h, so at the Tacoma's 152km/h top the aim point was only
    // 0.13s of travel ahead and framing was identical to 96km/h
    // (probe: same dist/FOV/NDC). 7.5m is 0.18s at top speed and
    // puts the gaadi in the lower third, GTA highway framing.
    // Drive15: aim distance from |velocity|, not longitudinal speed —
    // in a held slide the gaadi travels speed/cos(slip) along the
    // camera yaw, so the aim point sat ~12% short at 28deg slip.
    const fwdLook = speed > 0 ? speedLookAhead(velMag) : 0; // Drive63 tail past 104kmh
    const revLook = Math.min(2.5, Math.abs(speed) * .8); // Drive25 w06 P1-3: .35 gave only 0.95m at -9.7km/h (gate 1.5-2.5m); .8 gives 2.2m at -10km/h, 0.8m at creep
    const lookWant = onFoot ? 0
      : fwdLook + (revLook - fwdLook) * this.revK; // Drive27 w12: no aim teleport on flip
    // Drive57 w04: look-ahead was the ONLY speed-coupled framing
    // channel with no smoothing (dist 2.5/s, FOV 3/s, revK tau .15,
    // pitch tau .3): it tracked instantaneous velMag, so a collision
    // stop at 50 km/h teleported the aim point 3.61 m in one frame
    // (~4.8deg pitch snap, on top of trauma shake), exiting to foot
    // snapped the same 3.61 m, and +-2 m/s 5 Hz speed/slip jitter
    // shook the aim with sd 0.37 m (0.26 m/frame). Exponential
    // smoothing, tau .18 s (frame-rate exact, mean-preserving):
    // collision frame delta 0.32 m / ~0.3deg, jitter sd ~0.06 m,
    // settled <5 cm within 1 s, and steady-state framing is
    // bit-identical (50 km/h 3.61 m, reverse 10 km/h 2.22 m);
    // a 0->50 km/h 4 s accel ramp lags the authored aim by
    // ~0.16 m (<5%), the price of not snapping. Symmetric on
    // purpose: asymmetric grow/shrink rectifies speed jitter into
    // a biased aim. snapTo() zeroes it (spawn frame is at rest).
    this.lookS += (lookWant - this.lookS)
      * (1 - Math.exp(-Math.max(0, dt) / .18));
    const lookAhead = this.lookS;
    // lookAt dips less than the camera, so the thump reads as a nod
    this.cam.lookAt(target.x + Math.sin(yaw) * lookAhead,
      this.smoothY + 1.4 - thumpDip * .4,
      target.z + Math.cos(yaw) * lookAhead);
    // Drive10 speed FOV +8..14deg across the village speed range
    // (saturating curve: +7 @36km/h, +11 @72, +12.5 @96) — FOV carries
    // speed feel, pullback doesn't (drive5). Drive13: the saturating
    // curve gave only +1.6deg from 96 to 152km/h (probe), so speed
    // feel flatlined on the highway; add a smoothstepped +4deg that
    // only engages above 72km/h forward (village framing untouched,
    // reverse/on-foot never widen).
    // Drive18: roll absorbs whatever positional shake the clearance
    // clamp removed (shakeK 1 = untouched, .035 rad as drive10;
    // fully clamped against a wall .075 rad = 4.3deg at full trauma).
    this.rollS += (rollTgt - this.rollS) * (1 - Math.exp(-Math.max(0, dt) * 4));
    this.cam.rotateZ(this.rollS + (shake > .0004
      ? shake * (.035 + .04 * (1 - shakeK)) * Math.sin(now * 53 + 1.3) : 0)
      + spdAmp * .18 * Math.sin(this.shakePhase * 1.13 + .9)); // lane13 roll vibe, <=.4deg @180
    // Drive63 lane08: dead hiK/hi2 (Drive13/16 smoothsteps, unused
    // since the Drive60 linear FOV tail) removed.
    // Drive34: widen from baseFov; portrait (74) takes half the
    // gain — its vertical is already wide, the full +17.9deg at
    // 152 km/h would read as fisheye (74->82.9, not 91.9).
    // Landscape targets are bit-identical to drive10/13/16.
    const kmhF = frameSpd * 3.6; // Drive60 w02 non-saturating: linear tail .13deg/kmh, 40->120 keeps widening ~2.6/20kmh
    const gain = (speedFovGain(kmhF) + accelFovKick(this.accelS))
      * (this.baseFov > 58 ? .5 : 1); // Drive68 lane08 accel surge
    const fov = this.reducedMotion || onFoot ? this.baseFov // w10 + Drive94: walk/sprint speed changes pumped FOV +0.9..2.9deg; on foot the angle stays put
      : this.baseFov + gain;
    const newFov = this.cam.fov + (fov - this.cam.fov) * (1 - Math.exp(-Math.max(0, dt) * 3));
    if (Math.abs(newFov - this.cam.fov) > .01) {
      this.cam.fov = newFov;
      this.cam.updateProjectionMatrix();
    }
  }
}
