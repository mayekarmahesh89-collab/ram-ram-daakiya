// Per-wheel suspension: every tyre has its own spring-damper travel over
// the ground height sampled at that wheel (bridge deck, canal bank,
// speed breaker, shoulder step, road roughness), plus load-transfer
// forcing so brake dive / accel squat / corner roll exist on flat road.
// Body heave/pitch/roll derive from the four wheel compressions — the
// body is not rigidly snapped to centre ground height (Gate0 fix:
// Ratin asked for every tyre individual suspension, tyres grounded).
export interface WheelState {
  travel: number;   // compression m, + = wheel pushed up into arch
  vel: number;      // travel velocity m/s
  ground: number;   // ground height under this wheel
  contact: boolean; // tyre on ground (travel within droop limit)
  load: number;     // drive8: relative tyre load, 1 = static, 0 = airborne
}
export interface SuspPose {
  heave: number; pitch: number; roll: number; // body pose offsets (rad)
  wheels: WheelState[]; // FL, FR, RL, RR (left = +x local, front = +z)
  loads: number[];      // drive8 per-wheel load (same order)
  contacts: boolean[];  // drive8 per-wheel contact
  loadScale: number;    // drive8 mean load clamped .55..1.25 — feed to
                        // Vehicle.loadScale for grip/brake/drive feedback
  bumps: number[];      // drive10 per-wheel bump input echo (m, FL FR RL RR)
  airborne: boolean;    // drive15: no tyre can reach ground — body ballistic
  // Drive28 B32 (L5 Task 5): fragile-parcel hit interface. hitVel =
  // peak |wheel travel velocity| this step (m/s), hitWheel = corner
  // index FL FR RL RR (-1 = no hit above .05). Damage system is
  // another squad's; this is the exported signal + threshold table.
  hitVel: number; hitWheel: number;
  // Drive28 B32: static load sag actually applied this step (m,
  // [front, rear] body drop from setLoadMass, smoothed).
  loadSag: [number, number];
}

/** Drive28 B32 fragile-parcel thresholds [proposed, calibrated on
 *  pickup trace profile 2026-12-20: flat 0, kachcha washboard 2cm
 *  @30 peakVel 1.10, pothole -8cm @30 1.17, bund 12cm ramped .6m
 *  one-wheel @30 1.27, breaker .085 @30 1.56 / @50 1.10, bund 12cm
 *  step face @30 5.38]. Eggs break on a hard breaker taken fast or
 *  any step face; matka survives breakers, dies on step faces /
 *  landings. Integrator: compare pose.hitVel per step, accumulate
 *  only rising-edge hits (hitVel crossing up) or one breaker frame
 *  counts ~10x. */
export const FRAGILE_HIT_VEL = { eggs: 1.8, matka: 2.6 } as const;

// Drive25 static squash (drive24/w07 §2.1): was identity at load 1
// (point contact, negative dq airborne/rear-in-dive = tyre taller
// than round). Static carcass deflection per vehicle/corner; render
// compensates centre by -dq so patch bottom is invariant — do NOT
// also drop mesh.position.y (double-count). Defaults keep existing
// 1-arg main.ts callers working (pickup values) until main passes
// id/corner + bulge scale.x/z.
export const STATIC_SQUASH: Record<string, [number, number]> = {
  // [front, rear] m at load 1
  pickup: [.012, .012], truck: [.013, .013], tractor: [.009, .016],
  auto: [.008, .008], scooter: [.006, .006], cycle: [.004, .004],
  sedan: [.011, .010], lorry: [.012, .013], bike: [.006, .007],
  bus: [.016, .018], ptruck: [.015, .017], thar: [.013, .013], rpickup: [.012, .012],
  willys: [.013, .013], ttruck: [.016, .018],
};
export const squashDelta = (load: number, id = 'pickup', corner = 0) =>
  (STATIC_SQUASH[id] ?? STATIC_SQUASH.pickup)[corner < 2 ? 0 : 1]
  * Math.max(0, Math.min(1.7, load)); // airborne load 0 = round tyre
// Drive37 X06 camber gain: a compressing independent wheel tucks its
// top toward the body centre (negative camber gain), a drooping wheel
// goes positive — the tyre visibly leans with its own travel instead
// of staying glued vertical to the shell. Solid-axle classes barely
// camber (truck/tractor), centre wheels never (lean owns two-wheelers,
// the auto front fork steers). Returns group-space rotation.z for the
// wheel wrap: left = +x, so compression on the left is +z-rotation
// (top moves -x, toward centre); right mirrors. GLB wraps sit under a
// rotY(PI) model node, which mirrors local z-rotation — assets.ts
// stamps wi.camberSign (-1 GLB / +1 fallback) and main multiplies.
// Cap 2.3deg: full pickup travel reads, arch clearance is untouched
// (patch-centre height moves r(1-cos) < 0.5mm, inside squash noise).
export const CAMBER_K: Record<string, number> = {
  pickup: 1, truck: .25, tractor: .15, auto: .6, scooter: 0, cycle: 0,
  sedan: 1, lorry: .4, bike: 0, bus: .2, ptruck: .25, thar: .8, rpickup: .9, willys: .35, ttruck: .25,
};
export const camberDelta = (travel: number, id = 'pickup', corner = 0,
  centre = false) => centre ? 0
  : Math.max(-.04, Math.min(.04,
      (corner % 2 === 0 ? 1 : -1) * (CAMBER_K[id] ?? .5) * travel * .32));
// Drive37 X06 sidewall bulge: squash (scale.y) without bulge reads as
// the tyre shrinking, not deforming. dq/r is the carcass strain; the
// sidewalls (x, axle direction) take most of it, the contact patch
// lengthens a little (z). Patch bottom stays invariant: scale.x/z do
// not move it, scale.y + centre compensation already own that.
export const bulgeScale = (dq: number, r: number) => {
  const q = r > 0 ? Math.max(0, Math.min(.08, dq / r)) : 0;
  return { x: 1 + q * .9, z: 1 + q * .35 };
};
// Drive42 w04: the ONE travel/load lookup for a rendered wheel.
// Non-centre wheels take their own corner verbatim; centre wheels
// (two-wheelers, auto front; corner = axle's left index 0/2) average
// their axle pair, which is the single physical tyre's travel.
// main.ts poseWheels previously inlined this as
// (travel[a]+travel[b])/(centre?2:1) with a=b=corner non-centre,
// i.e. 2x travel and 2x load on every traffic/parked corner wheel
// (patch error = the travel itself, squash at double load).
export const cornerTravelLoad = (travel: number[], loads: number[],
    corner: number, centre = false) => centre
  ? { travel: (travel[corner < 2 ? 0 : 2] + travel[corner < 2 ? 1 : 3]) / 2,
      load: (loads[corner < 2 ? 0 : 2] + loads[corner < 2 ? 1 : 3]) / 2 }
  : { travel: travel[corner], load: loads[corner] };
// Per-corner ground speed: left corners (even) slow in a left turn.
export const cornerSpeed = (fwd: number, yawRate: number, track: number,
  corner: number, centre: boolean) =>
  fwd - (centre ? 0 : yawRate * (corner % 2 === 0 ? track / 2 : -track / 2));
// Drive96: rendered wheel-node Y. basePosY is in model-local
// units; travel/dq are world metres. A visually scaled model
// (Tacoma x1.09) must divide travel/dq by the scale (yScale =
// 1/scale, stamped on wheelInfo by assets.ts) or the patch
// over-travels by the scale factor against the body heave.
export const wheelNodeY = (basePosY: number, travel: number,
  dq: number, yScale = 1) => basePosY + (travel - dq) * yScale;
// Drive96: traffic/parked front-wheel steer visual. poseWheels
// spun traffic tyres but never steered them (straight wheels
// through every loop turn). Bicycle delta from yaw rate / speed,
// + = left (same convention as readout.wheelDeg), gated off at
// parking creep and clamped to the vehicle's rack.
export const trafficSteerRad = (wheelbase: number, steerDeg: number,
  fwd: number, yawRate: number) => {
  if (!isFinite(fwd) || !isFinite(yawRate) || Math.abs(fwd) < .5) return 0;
  const cap = steerDeg * Math.PI / 180;
  return Math.max(-cap, Math.min(cap,
    Math.atan(wheelbase * yawRate / fwd)));
};

// Drive79 laneR: per-vehicle suspension character. Until now only
// hz/travel/wheelHz differed — damper zeta, dive/roll gains, slope
// compliance, bump-stop onset, ground-velocity shove and load-
// transfer trim were one-size formulas, so scooter and bike dived
// identically (2.36deg @-6), sedan matched pickup, lorry rolled
// 7.8deg/g and every vehicle settled on a porch at heave 143mm.
// Each profile is the vehicle's spring/damper/attitude identity:
// zetaC/R/F = wheel damper compression/rebound/falling-edge,
// bodyZ/attZ = heave and pitch/roll damping, pitchK/rollK = rad
// per m/s2 / per g of load transfer (caps alongside), comp =
// fraction of ground slope the body takes, bumpOn = bump-stop
// onset as a fraction of travel, gvK = ground-velocity shove
// scale (mass), loadLong/loadLat = per-wheel load trim gains
// (~cgH/wheelbase, cgH/track), bodyHzK = body rate vs spec hz,
// travF/travR = front/rear travel split vs spec suspTravel.
// Pickup values reproduce the Drive75 baseline exactly.
export interface SuspProfile {
  zetaC: number; zetaR: number; zetaF: number;
  bodyZ: number; attZ: number;
  pitchK: number; pitchCap: number; rollK: number; rollCap: number;
  comp: number; bumpOn: number; gvK: number;
  loadLong: number; loadLat: number; bodyHzK: number;
  travF: number; travR: number;
}
export const SUSP_PROFILES: Record<string, SuspProfile> = {
  // Tacoma: baseline, soft long-travel, rolls ~5.9deg/g.
  pickup: { zetaC: .55, zetaR: .65, zetaF: .45, bodyZ: .50, attZ: .65,
    pitchK: .0084, pitchCap: .068, rollK: .098, rollCap: .140, // Drive90: Drive87 /1.09 cut dive 2.89->2.65 + roll 2.95->2.71 (=thar); pitch restored (angle is felt), roll part-restored: .103 lifts inside-rear (comb load 0.00, trace), .098 keeps 0.40
    comp: .85, bumpOn: .80, gvK: 1.00, loadLong: .025, loadLat: .120,
    bodyHzK: .90, travF: 1.00, travR: 1.00 },
  // Cycle: tyre flex only, underdamped buzz, rider mass high
  // (big load transfer, little body pitch), short front travel.
  cycle: { zetaC: .38, zetaR: .48, zetaF: .35, bodyZ: .45, attZ: .55,
    pitchK: .0050, pitchCap: .045, rollK: 0, rollCap: 0,
    comp: .85, bumpOn: .75, gvK: .90, loadLong: .040, loadLat: 0,
    bodyHzK: .95, travF: 1.00, travR: 1.00 },
  // Tractor: rigid front pivot, rear tyre is the spring — dead
  // damping, almost no dive/roll, long rear travel, mass shrugs
  // off ground shove.
  tractor: { zetaC: .70, zetaR: .80, zetaF: .45, bodyZ: .65, attZ: .80,
    pitchK: .0036, pitchCap: .035, rollK: .044, rollCap: .070,
    comp: .97, bumpOn: .90, gvK: .80, loadLong: .034, loadLat: .130,
    bodyHzK: 1.25, travF: .70, travR: 1.15 },
  // Scooter: twitchy — short wheelbase fork dive, underdamped
  // patter, bottoms early, quick body rate.
  scooter: { zetaC: .42, zetaR: .55, zetaF: .38, bodyZ: .45, attZ: .55,
    pitchK: .0095, pitchCap: .075, rollK: 0, rollCap: 0,
    comp: .88, bumpOn: .70, gvK: .95, loadLong: .034, loadLat: 0,
    bodyHzK: 1.00, travF: .95, travR: 1.10 },
  // Auto: narrow 3-wheeler, tippy roll, rear pair carries the
  // load split, soft wallow.
  auto: { zetaC: .50, zetaR: .60, zetaF: .42, bodyZ: .45, attZ: .58,
    pitchK: .0085, pitchCap: .070, rollK: .135, rollCap: .170,
    comp: .86, bumpOn: .75, gvK: .90, loadLong: .030, loadLat: .230, // Drive95/96 tuk track .875 (was 1.15): loadLat up, rear split kept
    bodyHzK: .92, travF: 1.10, travR: 1.05 }, // Drive95 travF .90->1.10 rock h.20 contact; Drive96 tyre r .234
  // Truck: laden leaf springs — slow wallow, strong dive under
  // its own brake, tall-body roll (Drive59 >=3deg @.5g pin),
  // late bump stop, long rear travel.
  truck: { zetaC: .50, zetaR: .70, zetaF: .45, bodyZ: .42, attZ: .70,
    pitchK: .0095, pitchCap: .075, rollK: .105, rollCap: .130,
    comp: .88, bumpOn: .85, gvK: .70, loadLong: .032, loadLat: .140,
    bodyHzK: .85, travF: .95, travR: 1.10 },
  // Sedan: firmest car — least dive/roll, best damped, settles
  // in one bounce, early progressive bump stop.
  sedan: { zetaC: .60, zetaR: .75, zetaF: .50, bodyZ: .62, attZ: .75,
    pitchK: .0068, pitchCap: .055, rollK: .072, rollCap: .100,
    comp: .82, bumpOn: .70, gvK: .85, loadLong: .020, loadLat: .095,
    bodyHzK: .95, travF: 1.05, travR: .95 },
  // Lorry: mini-truck, tall and narrow — rolls more than the
  // truck, strong load transfer, soft leaf settle.
  lorry: { zetaC: .48, zetaR: .68, zetaF: .42, bodyZ: .45, attZ: .62,
    pitchK: .0090, pitchCap: .072, rollK: .110, rollCap: .145,
    comp: .87, bumpOn: .82, gvK: .80, loadLong: .036, loadLat: .160,
    bodyHzK: .87, travF: .95, travR: 1.08 },
  // Bike: longer travel and real damping vs the scooter at the
  // same hz — controlled dive, settles, front travel longest.
  bike: { zetaC: .55, zetaR: .70, zetaF: .48, bodyZ: .55, attZ: .65,
    pitchK: .0080, pitchCap: .065, rollK: 0, rollCap: 0,
    comp: .86, bumpOn: .75, gvK: 1.05, loadLong: .030, loadLat: 0,
    bodyHzK: .95, travF: 1.10, travR: 1.00 },
  // Drive79 kept-assets: bus/ptruck leaf-spring heavy, thar soft 4x4.
  bus: { zetaC: .46, zetaR: .66, zetaF: .40, bodyZ: .40, attZ: .68,
    pitchK: .010, pitchCap: .070, rollK: .115, rollCap: .135,
    comp: .90, bumpOn: .86, gvK: .68, loadLong: .034, loadLat: .150,
    bodyHzK: .82, travF: .92, travR: 1.12 },
  ptruck: { zetaC: .48, zetaR: .68, zetaF: .42, bodyZ: .42, attZ: .68,
    pitchK: .0098, pitchCap: .074, rollK: .110, rollCap: .138,
    comp: .89, bumpOn: .85, gvK: .70, loadLong: .033, loadLat: .145,
    bodyHzK: .84, travF: .94, travR: 1.10 },
  thar: { zetaC: .52, zetaR: .68, zetaF: .46, bodyZ: .52, attZ: .66,
    pitchK: .0085, pitchCap: .068, rollK: .095, rollCap: .125,
    comp: .86, bumpOn: .80, gvK: .88, loadLong: .028, loadLat: .120,
    bodyHzK: .90, travF: 1.08, travR: 1.05 },
  rpickup: { zetaC: .55, zetaR: .70, zetaF: .48, bodyZ: .56, attZ: .70,
    pitchK: .0075, pitchCap: .060, rollK: .082, rollCap: .112,
    comp: .84, bumpOn: .76, gvK: .90, loadLong: .024, loadLat: .105,
    bodyHzK: .92, travF: 1.04, travR: 1.0 },
  willys: { zetaC: .50, zetaR: .66, zetaF: .44, bodyZ: .48, attZ: .64,
    pitchK: .0090, pitchCap: .072, rollK: .105, rollCap: .135,
    comp: .87, bumpOn: .82, gvK: .85, loadLong: .030, loadLat: .130,
    bodyHzK: .88, travF: 1.08, travR: 1.05 },
  ttruck: { zetaC: .47, zetaR: .67, zetaF: .41, bodyZ: .41, attZ: .69,
    pitchK: .010, pitchCap: .072, rollK: .112, rollCap: .136,
    comp: .90, bumpOn: .86, gvK: .68, loadLong: .034, loadLat: .148,
    bodyHzK: .95, travF: .93, travR: 1.11 },
};
// Signature fallback so existing main.ts construction (hz/travel/
// track/rigid/centreFront, no id) resolves the right profile;
// drive79Suspension.test pins every SPECS signature to its id, so
// a spec retune fails loudly instead of silently going generic.
const SUSP_SIGNATURES: [string, number, number, number, boolean, boolean][] = [
  // id, hz, travel, track, rigid, centreFront (SPECS f62b966)
  ['pickup', 1.44, .13, 1.59, false, false], // Drive86 x1.09 track
  ['cycle', 2.2, .05, 0, false, false],
  ['tractor', 1.1, .16, 1.43, true, false], // Drive96 contact track
  ['scooter', 2.0, .07, 0, false, false],
  ['auto', 1.7, .10, .875, false, true], // Drive96 shipped tuk-tuk track
  ['truck', 1.2, .16, 1.69, false, false],
  ['sedan', 1.6, .11, 1.53, false, false],
  ['lorry', 1.3, .13, 1.22, false, false],
  ['bike', 2.0, .09, 0, false, false],
  ['bus', 1.1, .18, 2.06, false, false],
  ['ptruck', 1.2, .17, 1.72, false, false],
  ['thar', 1.7, .16, 1.54, false, false],
  ['rpickup', 1.6, .14, 1.55, false, false],
  ['willys', 1.5, .15, 1.30, false, false],
  ['ttruck', 1.1, .17, 1.95, false, false],
];
export const suspProfileFor = (hz: number, travel: number, track: number,
    rigid: boolean, centreFront: boolean, id?: string): SuspProfile => {
  if (id && SUSP_PROFILES[id]) return SUSP_PROFILES[id];
  const hit = SUSP_SIGNATURES.find(([, h, t, tr, r, c]) =>
    Math.abs(h - hz) < .01 && Math.abs(t - travel) < .001
    && Math.abs(tr - track) < .01 && r === rigid && c === centreFront);
  return SUSP_PROFILES[hit ? hit[0] : 'pickup'];
};

export class Suspension {
  wheels: WheelState[] = [0, 1, 2, 3].map(() =>
    ({ travel: 0, vel: 0, ground: 0, contact: true, load: 1 }));
  private prevGround = [0, 0, 0, 0]; private groundPrimed = false;
  private bumpIn = [0, 0, 0, 0]; // drive10 setBumpInput, m per wheel
  private prevX = 0; private prevZ = 0;
  private wheelHz: number;
  private heave = 0; private pitch = 0; private roll = 0;
  private heaveVel = 0; private pitchVel = 0; private rollVel = 0;
  private primed = false;
  private landT = 0; // drive18 landing-damping latch (s remaining)
  private sag = 0; // drive19 partial-support gravity sag 0..1
  // Drive28 B32 load sag: target/current [front, rear] body drop (m)
  // from setLoadMass; current lags target (tau .4s) so loading a
  // parcel settles the body instead of teleporting it.
  private loadSagT: [number, number] = [0, 0];
  private loadSag: [number, number] = [0, 0];
  private airborne = false; // drive15 ballistic heave (jump/crest/gap)
  private hz: number; private maxTravel: number;
  private prof: SuspProfile = SUSP_PROFILES.pickup; // Drive79 laneR
  private tm = (i: number) => this.maxTravel * (i < 2 ? this.prof.travF : this.prof.travR);
  private rigid = false; // v04b tractor rigid axle
  private centreFront = false; // X06 auto: front tyre is on the centreline
  private wheelbase: number; private track: number;
  // Drive79 laneR: roll gain is per-vehicle (prof.rollK); the
  // Drive32 track^2 formula is superseded by the profile table.
  private axleF: number; private axleR: number;
  // Drive8: wheel (unsprung) spring Hz per vehicle — cycle 14, pickup
  // 11, tractor 8 (spec.wheelHz). Optional param; when omitted it is
  // derived from body hz so existing main.ts construction still gets
  // per-vehicle rates (body hz 1.1 tractor->8, 1.5 pickup->11, 2.2
  // cycle->14).
  private static deriveWheelHz(hz: number) {
    return hz <= 1.15 ? 8 : hz <= 1.3 ? 9.5 : hz <= 1.6 ? 11
      : hz <= 1.8 ? 12 : hz <= 2.1 ? 13 : 14;
  }
  constructor(hz: number, maxTravel: number, wheelbase: number, track: number,
              axleF = wheelbase / 2, axleR = -wheelbase / 2, wheelHz?: number,
              rigid = false, centreFront = false, id?: string) {
    this.hz = hz; this.maxTravel = maxTravel; this.rigid = rigid;
    this.prof = suspProfileFor(hz, maxTravel, track, rigid, centreFront, id);
    this.centreFront = centreFront;
    this.wheelbase = wheelbase; this.track = track;
    this.axleF = axleF; this.axleR = axleR;
    this.wheelHz = wheelHz ?? Suspension.deriveWheelHz(hz);
  }
  reset(hz: number, maxTravel: number, wheelbase: number, track: number,
        axleF = wheelbase / 2, axleR = -wheelbase / 2, wheelHz?: number,
        rigid = false, centreFront = false, id?: string) {
    this.hz = hz; this.maxTravel = maxTravel; this.rigid = rigid;
    this.prof = suspProfileFor(hz, maxTravel, track, rigid, centreFront, id);
    this.centreFront = centreFront;
    this.wheelbase = wheelbase; this.track = track;
    this.axleF = axleF; this.axleR = axleR;
    this.wheelHz = wheelHz ?? Suspension.deriveWheelHz(hz);
    for (const w of this.wheels) { w.travel = 0; w.vel = 0; w.contact = true; w.load = 1; }
    this.bumpIn = [0, 0, 0, 0];
    this.heave = this.pitch = this.roll = 0; this.primed = false;
    this.airborne = false; this.landT = 0; this.sag = 0;
    this.loadSagT = [0, 0]; this.loadSag = [0, 0]; // Drive28 B32
    this.groundPrimed = false;
    this.heaveVel = this.pitchVel = this.rollVel = 0;
  }
  /** Per-wheel bump input (drive10): extra ground height in metres
   *  at FL FR RL RR, added to the sampled ground each step. Main can
   *  feed surface roughness per tyre; null/omitted clears. The
   *  resulting per-wheel loads feed Vehicle.setWheelLoads(). */
  setBumpInput(bumps: number[] | null) {
    // Drive72 lane05: clamp .30 -> .45 — platform lift is .286
    // (veranda) to .34 (haveli plinth); .30 sank the tyre 2-4cm
    // into chabutra/plinth tops. Still a finite poison guard.
    this.bumpIn = bumps && bumps.length >= 4
      ? bumps.slice(0, 4).map(b => isFinite(b) ? Math.max(-.45, Math.min(.45, b)) : 0)
      : [0, 0, 0, 0];
  }
  /** Drive28 B32 (L5 Task 5): parcel/load mass -> static sag.
   *  kg = added load (0 clears); rearShare = fraction carried by
   *  the rear axle (pickup bed .7, cab .45); vehicleMassKg = kerb
   *  mass for the axle-mass ratio (pickup ~1600 [proposed default;
   *  integrator passes per-vehicle kerb mass when wiring parcels]).
   *  Sag per axle = static deflection g/(2pi*hz)^2 x addedAxleMass /
   *  kerbAxleMass (kerb split assumed 54/46 front/rear, pickup wf),
   *  capped at 60% of travel so a 400kg load cannot sit on the bump
   *  stops. Pickup +400kg rearShare .7: rear sag ~4.2cm, front
   *  ~1.5cm (L5 acceptance: rear >= 2cm). Applied in step() as a
   *  heave/pitch target offset, so travel compresses by the sag
   *  and every patch stays on its ground. */
  setLoadMass(kg: number, rearShare = .7, vehicleMassKg = 1600) {
    const m = isFinite(kg) ? Math.max(0, Math.min(1200, kg)) : 0;
    const rs = Math.max(0, Math.min(1, rearShare));
    const vm = Math.max(80, vehicleMassKg);
    const stat = 9.81 / (2 * Math.PI * this.hz) ** 2;
    const cap = .6 * this.maxTravel;
    this.loadSagT = [
      Math.min(cap, stat * (m * (1 - rs)) / (vm * .54)),
      Math.min(cap, stat * (m * rs) / (vm * .46)),
    ];
  }
  /**
   * Step at fixed dt. groundAt samples world height; (x,z,heading) is the
   * vehicle centre; accel = longitudinal m/s^2 (+ forward), latG signed
   * (+ = turning left). Two-wheelers (track 0) sample front/rear only and
   * roll comes from lean, handled by caller.
   */
  step(dt: number, x: number, z: number, heading: number,
       groundAt: (x: number, z: number) => number,
       accel: number, latG: number, _steerSign = 0): SuspPose {
    const fx = Math.sin(heading), fz = Math.cos(heading);
    const lx = fz, lz = -fx; // left vector
    const ht = Math.max(0, this.track) / 2;
    // FL, FR, RL, RR at the GLB axles (pickup +1.74/-1.16, not +-1.45:
    // sampling 29cm behind the tyres gave +-55mm breaker sink/float).
    // X06: auto front tyre sits on the centreline — sampling it at
    // +-track/2 read ground 57cm beside the tyre: a ridge under the
    // tyre was invisible (travel 0 on +90mm) and a ridge beside it
    // lifted the wheel. Both front corners now sample x=0 (the
    // 4-tyre abstraction keeps its load split; travel is the tyre's).
    const htF = this.centreFront ? 0 : ht;
    const offs: [number, number][] = [[htF, this.axleF], [-htF, this.axleF],
      [ht, this.axleR], [-ht, this.axleR]];
    const grounds = offs.map(([ox, oz], i) =>
      groundAt(x + lx * ox + fx * oz, z + lz * ox + fz * oz) + this.bumpIn[i]);
    // Drive18 spawn/switch priming: pose starts ON the ground plane
    // under the tyres (same .85 compliance as pitchT/rollT), travel at
    // its static residual. Was: heave primed to heaveT, whose pose
    // ground is capped at heave+maxTravel — spawning/resetting on a
    // canal bank (.46) started heave at 130mm (cycle 51mm), travel
    // slammed to the bump stop then drooped -50..-85mm while the body
    // overshot +60..69mm; a cycle reset on a 10% slope never recovered
    // (rear tyre hung at full droop, body balanced on the front wheel,
    // pitch -0.95deg instead of -4.85). Flat-road spawn unchanged.
    if (!this.primed) {
      this.primed = true;
      this.heave = (grounds[0] + grounds[1] + grounds[2] + grounds[3]) / 4;
      const comp0 = this.prof.comp; // Drive79 laneR (tractor .97 rigid)
      this.pitch = -comp0 * Math.atan2(
        (grounds[0] + grounds[1] - grounds[2] - grounds[3]) / 2, this.wheelbase);
      this.roll = this.track > .2 ? comp0 * Math.atan2(
        this.rigid || this.centreFront ? grounds[2] - grounds[3] // rear axle sets roll
          : (grounds[0] + grounds[2] - grounds[1] - grounds[3]) / 2,
        this.track) : 0;
      for (let i = 0; i < 4; i++) {
        const [ox, oz] = offs[i];
        const raw = grounds[i] - (this.heave - this.pitch * oz + this.roll * ox);
        this.wheels[i].travel =
          Math.max(-this.tm(i), Math.min(this.tm(i), raw));
        this.wheels[i].vel = 0;
      }
    }
    // Wheel (unsprung) spring is much faster than body heave: tyre must
    // track the ground or the patch visibly sinks/floats over a breaker
    // (was hz=body rate: patch error -7.6..+10.2cm at 20-60km/h).
    // DRIVE5: wheel rate decoupled from body hz + 4 substeps. Was
    // hz*5.5 semi-implicit at 60Hz: cycle 12.1Hz / scooter 11Hz gave
    // omega*dt>1.15, numerically unstable — wheels slammed clamp to
    // clamp every frame on flat road (patch +-6-8cm, 539 vel sign
    // flips/9s). 12Hz zeta .5 substepped: patch ~+-2cm, no ringing.
    // Drive16: x1.15 wheel rate — patch float over a one-wheel 90mm
    // bump @80 was 39mm (tyre visibly off the falling edge),
    // breaker@60 40mm, pothole sink -46mm; x1.15: 31/34/-33mm,
    // cycle/scooter flat maxJump <11mm (gate <20), travel caps
    // unchanged. x1.3 then tracked better still (27mm) but the
    // opposite tyre's travel over a one-wheel bump rose past the
    // trace independence ratio (.48->.68, gate <.6).
    // Drive25 (drive24/w07 §2.2): x1.30 WITH the target lead below
    // — re-probed independence .37->.47 pickup @50 one-wheel (all
    // vehicles <.6), breaker float @60 33->29 pickup / 45->28
    // tractor. The old x1.3 rejection was without target lead;
    // revert omega alone first if independence trips. Spec wheelHz
    // ratios per vehicle are preserved.
    const omega = 2 * Math.PI * this.wheelHz * 1.30;
    let sum = 0, frontG = 0, rearG = 0, leftG = 0, rightG = 0;
    let frontN = 0, rearN = 0, leftN = 0, rightN = 0; // drive15 supported counts
    let frontGV = 0, rearGV = 0, leftGV = 0, rightGV = 0; // ground vert vel
    let support = 0; // drive15 tyres whose ground is within droop reach
    const raws = [0, 0, 0, 0]; // drive18 ground vs body plane per tyre
    const pgs = [0, 0, 0, 0]; // drive19 pose ground per tyre (sag blend)
    for (let i = 0; i < 4; i++) {
      const [ox, oz] = offs[i];
      const g = grounds[i]; // drive10 bump input included above
      const w = this.wheels[i];
      w.ground = g;
      // Travel target = ground minus body-plane height at this wheel.
      // Load transfer enters ONLY through pitchT/rollT body pose below;
      // adding it here too double-counted: braking saturated travel at
      // +-13cm (rear tyres lifted off the road visually) while pitch
      // was only 3.4deg. Now dive/roll compress the loaded side and
      // every patch stays on its ground.
      const axleH = this.heave - this.pitch * oz + this.roll * ox;
      const raw = g - axleH; raws[i] = raw;
      if (raw > -this.tm(i)) support++;
      let target = Math.max(-this.tm(i), Math.min(this.tm(i), raw));
      // Drive25 target lead (drive24/w07 §2.2): anticipate falling
      // ground so the tyre droops with the falling edge instead of
      // floating off it. Rising/step faces get 0 (min(0,...));
      // teleport/respawn is groundPrimed=false, so no phantom lead.
      if (this.groundPrimed && dt > 0)
        target += Math.max(-.035, Math.min(0, (g - this.prevGround[i]) / dt * .025));
      // Spring-damper toward target compression, 4 substeps (stability).
      // Drive15 asymmetric damping, like a real damper (rebound stiffer
      // than compression): zeta .5 both ways rang after a breaker
      // (6 travel sign flips, -57mm droop overshoot = tyre bouncing
      // off the road). Compression .55 / rebound .65 (probed: droop
      // overshoot -57->-45mm, washboard travel -32->-26mm, breaker
      // patch error unchanged; stiffer rebound slowed droop follow
      // on falling ground and floated the patch instead).
      const sub = dt / 4;
      for (let k = 0; k < 4; k++) {
        const zeta = w.vel > 0 ? this.prof.zetaC : (raw < w.travel - .02 ? this.prof.zetaF : this.prof.zetaR); // Drive79 laneR per-vehicle damper (Drive21 falling-edge)
        const a = omega * omega * (target - w.travel) - 2 * zeta * omega * w.vel;
        w.vel += a * sub;
        w.travel += w.vel * sub;
      }
      // Drive15 hard bump/droop stop at spec travel (was 1.15x: landing
      // slammed travel to 150mm on a 130mm spec — tyre up through the
      // arch, and droop -149mm hung below the droop limit). Kill the
      // outward velocity at the stop; the bump-stop feed below shoves
      // the body instead, which is what a real stop does.
      if (w.travel > this.tm(i)) { w.travel = this.tm(i); if (w.vel > 0) w.vel = 0; }
      if (w.travel < -this.tm(i)) { w.travel = -this.tm(i); if (w.vel < 0) w.vel = 0; }
      // Drive18 tyre contact constraint: the patch cannot penetrate
      // the ground. Travel is a spring state, so on touchdown (wheel
      // at full droop, body falling) and at a step face the spring
      // lagged 40-60ms behind the ground and the tyre visibly sank
      // -32..-61mm through the surface before compressing. A real
      // tyre contacts and the wheel centre follows the ground minus
      // ~5mm of carcass squash (Drive25: was 12mm, which read as
      // sink once static squash above carries the visible
      // deflection); compression past that is suspension travel,
      // which the spring above still owns. Float (travel above
      // raw) is NOT clamped: droop lag off a crest/breaker is a
      // genuinely airborne tyre.
      if (raw <= this.tm(i) && w.travel < raw - .005) {
        w.travel = raw - .005;
        if (w.vel < 0) w.vel = 0;
      }
      w.contact = w.travel > -this.tm(i) * .92 && raw > -this.tm(i);
      sum += w.travel;
      // Drive15 pose ground: only supported tyres pose the body. Raw
      // avg made the body sink 556mm into a 500mm gap and pitch
      // 22.6deg chasing a crest exit slope; a tyre at full droop
      // exerts no force. Unsupported corners are excluded from the
      // pose averages below (clamping them to heave-maxTravel instead
      // ratcheted the body down frame by frame over a 3m gap: -298mm).
      // Supported ground is still capped at axle-plane+maxTravel so a
      // step wall cannot teleport heaveT (cap vs heave alone clipped
      // the front axle on a 10% slope: heave bias -2.7cm).
      const pg = Math.min(axleH + this.tm(i), g); pgs[i] = pg;
      const sup = raw > -this.tm(i);
      if (sup) {
        if (oz > 0) { frontG += pg; frontN++; } else { rearG += pg; rearN++; }
        // X06: centre corners (ox=0) carry no roll information; the
        // rear pair alone sets roll slope for the auto.
        if (ox > 0) { leftG += pg; leftN++; }
        else if (ox < 0) { rightG += pg; rightN++; }
      }
      // Ground vertical velocity at this tyre (drive8 forcing below),
      // supported tyres only, from pose ground so a gap edge is not a
      // +-3m/s phantom shove.
      const gv = sup && this.groundPrimed && dt > 0
        ? Math.max(-3, Math.min(3, (pg - this.prevGround[i]) / dt)) : 0;
      this.prevGround[i] = pg;
      if (oz > 0) frontGV += gv; else rearGV += gv;
      if (ox > 0) leftGV += gv; else if (ox < 0) rightGV += gv;
    }
    this.groundPrimed = true;
    // Body pose from wheel compressions, itself spring-smoothed so the
    // shell has mass (does not teleport with each wheel).
    // Drive8: plain axle average (max-axle bias gave slope heave bias
    // +2.7cm and one-axle lift). Breaker reaction now comes from
    // ground-velocity feedforward below, which scales WITH speed —
    // was inverted (faster breaker = less body motion: pitch .50deg
    // @30 vs .24deg @60) because the body spring saw a shorter bump.
    const avgGV = support > 0 ? (frontGV + rearGV) / support : 0;
    const fGV = frontN ? frontGV / frontN : 0, rGV = rearN ? rearGV / rearN : 0;
    const lGV = leftN ? leftGV / leftN : 0, rgtGV = rightN ? rightGV / rightN : 0;
    // Progressive bump-stop (drive9): travel past 80% of max feeds
    // heave/pitch/roll with a quadratic excess, so a wheel slamming
    // its stop shoves the body instead of the travel just clamping
    // silently. Zero in normal travel — statics patch error stays ~0.
    const bump = this.wheels.map((w, i) => {
      const ex = Math.abs(w.travel) - this.prof.bumpOn * this.tm(i);
      // Drive15 denominator .2->.1 maxTravel: travel now hard-stops at
      // spec, so the old gain lost the overshoot travel it fed on
      // (150mm slam gave 81mm feed; capped 130mm gave 26mm). The stop
      // must shove the body up on landing, not swallow the hit.
      return ex > 0 ? Math.sign(w.travel) * ex * ex / (.1 * this.tm(i)) : 0;
    });
    const bumpHeave = (bump[0] + bump[1] + bump[2] + bump[3]) / 4;
    const bumpPitch = -Math.atan2(((bump[0] + bump[1]) - (bump[2] + bump[3])) / 2,
      this.wheelbase);
    const bumpRoll = this.track > .2
      ? Math.atan2(((bump[0] + bump[2]) - (bump[1] + bump[3])) / 2, this.track)
      : 0;
    // Drive18 penetration feed: ground higher than body plane +
    // maxTravel (step taller than the travel, hard landing with the
    // body below grade) means the tyre is through the surface and
    // the bump stop is carrying the body — that excess must lift/
    // pitch/roll the body target directly, not wait for the pose
    // average (pg is capped at axleH+maxTravel, so heaveT could
    // never ask for the full step: 150mm step at crawl sank the
    // patch -61mm pickup / -102 cycle / -89 scooter / -73 auto,
    // ramp-drop landing -86..-162mm). Zero whenever every tyre is
    // within its travel, so normal driving is untouched.
    const pen = raws.map((r, i) => Math.max(0, r - this.tm(i)));
    const penHeave = (pen[0] + pen[1] + pen[2] + pen[3]) / 4;
    const penPitch = -Math.atan2(((pen[0] + pen[1]) - (pen[2] + pen[3])) / 2,
      this.wheelbase);
    const penRoll = this.track > .2
      ? Math.atan2(((pen[0] + pen[2]) - (pen[1] + pen[3])) / 2, this.track)
      : 0;
    // Ramp-tracking lead: body spring lags a rising road by ~2z/w;
    // lead cancels most of it (slope heave bias was -4.8cm).
    let heaveT = (support > 0 ? (frontG + rearG) / support : this.heave)
       + bumpHeave + penHeave + Math.max(-.06, Math.min(.06, avgGV * .09));
    // Pose as rotation.x / rotation.z directly. Ground rise at front =
    // nose up (rotation.x negative, forward is +Z); braking dive and
    // cornering roll come from load transfer, opposite sign to ground.
    // DRIVE4 compliance: body takes ~70% of the ground slope, wheel
    // travel absorbs the rest (canal bank was a rigid 15.3deg tilt).
    // Load-transfer gains scale with softness: tall/soft tractor/truck
    // read stiffest with one-size gains (tractor dive was 1.49deg).
    // Drive79 laneR: gains/caps/compliance are the profile's, not
    // a softness formula (pickup reproduces Drive75 numbers).
    const comp = this.prof.comp;
    // DRIVE5: compliance .7->.85, roll 3.55->~5.4deg/g (real Tacoma
    // 5-7), pitch gain up — body motion was too small/fast to read.
    // Drive59 w02: pitch .0075->.0084 (cap .06->.068 soft-scaled),
    // roll .095->.100 (cap .13->.14). Ratin: suspension/torque/
    // brake/turn physics missing — measured truck squat was 0.73deg
    // at full launch, dive 1.71deg, roll 2.86deg @.5g: present in
    // code, invisible on screen. Bigger gains (.011/.115) broke
    // the Drive14 pickup band (dive 4.03deg, inside-rear load 0
    // under brake+corner), so the visible gain comes mostly from
    // the truck's stronger accel/decel acting through a modest
    // gain rise: truck squat ~1.6deg at launch peak, dive ~2.6deg
    // at S-brake decel, roll ~3.1deg @.5g. Travel splits stay
    // inside spec travel (truck brake front ~65mm of 160mm).
    // Slope terms only when both axles/sides are supported; with an
    // axle over a gap the grounded axle + bump stops set the attitude.
    let pitchT = (frontN && rearN
        ? -comp * Math.atan2(frontG / frontN - rearG / rearN, this.wheelbase) : 0)
      + bumpPitch + penPitch
      + Math.max(-this.prof.pitchCap, Math.min(this.prof.pitchCap, -accel * this.prof.pitchK))
      // Drive16: gv differential only when both axles are supported —
      // an unsupported axle reads gv=0 against the supported axle's
      // climb rate, a phantom nose-down torque at a crest exit.
      - (frontN && rearN ? Math.max(-.04, Math.min(.04, (fGV - rGV) * .045)) : 0);
    let rollT = (this.track > .2 && leftN && rightN
      ? comp * Math.atan2(this.rigid && rearN === 2 ? pgs[2] - pgs[3] : leftG / leftN - rightG / rightN, this.track) : 0)
      + (bumpRoll + penRoll) * (this.rigid ? .5 : 1)
      + (this.track > .2
        ? Math.max(-this.prof.rollCap, Math.min(this.prof.rollCap, latG * this.prof.rollK)) : 0); // Drive79 laneR (was Drive32 track formula)
    // Drive28 B32 load sag: smooth toward target, then drop heave
    // and pitch nose-up by the rear-front differential (pitch
    // rotation.x negative = nose up). Travel targets above were
    // solved against last frame's pose, so compression follows
    // over the next frames; patches stay grounded via contact clamp.
    if (dt > 0) {
      const k = Math.min(1, dt / .4);
      this.loadSag = [this.loadSag[0] + (this.loadSagT[0] - this.loadSag[0]) * k,
                      this.loadSag[1] + (this.loadSagT[1] - this.loadSag[1]) * k];
    }
    heaveT -= (this.loadSag[0] + this.loadSag[1]) / 2;
    pitchT -= Math.atan2(this.loadSag[1] - this.loadSag[0], this.wheelbase);
    // Drive19 partial-support gravity sag: Drive15 excluded
    // unsupported corners from the pose so the body would not dive
    // into a gap at speed — but sustained, that levitates: stopped
    // with the left tyres over a 250mm ledge the pickup held roll
    // -2.0deg with both left patches 68mm in the air forever (auto
    // over 150mm: 10mm float, roll -2.0 instead of -6.3; front axle
    // over a 460mm canal edge: nose-down only 1.0deg, patches
    // 277mm up; diagonal plateau: level, 144mm float). Spawn-primed
    // on the same ledge it sat correctly (roll -15deg, patch 0) —
    // only the driving transition was broken. Gravity wins at
    // crawl, momentum at speed: sag blends the pose target toward
    // the all-corner ground-plane pose (same .85 compliance),
    // ramping over .35s of partial support scaled by a speed gate
    // (full at rest, zero by 25km/h, so crest/gap/canal crossings
    // at speed keep the Drive15 behaviour bit-for-bit). Once the
    // sagging corner reaches its ground it is supported again and
    // the normal slope pose — nearly the same plane — takes over.
    // Delta caps keep a deep hole from asking for a flip.
    // Only when the hanging corner's ground is genuinely below the
    // supported ground: a corner unsupported because the body
    // overshot above a step face must not drag the body down into
    // the step (150mm step @8 sank the patch -54mm pickup).
    let supG = 0, unsupMin = Infinity, supTravMax = 0;
    for (let i = 0; i < 4; i++)
      if (raws[i] > -this.maxTravel) {
        supG += grounds[i];
        supTravMax = Math.max(supTravMax, this.wheels[i].travel);
      } else unsupMin = Math.min(unsupMin, grounds[i]);
    // Nor start while a supported corner is on its bump stop /
    // penetrating (climbing a step face): the body is being shoved
    // up, not hanging. Start-only gate: sagging itself compresses
    // the supported side, and resetting mid-sag oscillated (cycle
    // front ledge stuck at pitch 7.2deg, diagonal float 93mm).
    if (support > 0 && support < 4
        && (this.sag > 0 || supTravMax < .85 * this.maxTravel)
        && unsupMin < supG / support - .5 * this.maxTravel) {
      const spdNow = dt > 0 ? Math.hypot(x - this.prevX, z - this.prevZ) / dt : 0;
      const gate = Math.max(0, Math.min(1, 1 - spdNow / 7));
      this.sag = Math.min(1, this.sag + dt / .35 * gate);
    } else if (support === 0) this.sag = 0;
    // Decay, not reset, when support is regained: instant reset
    // limit-cycled the truck diagonal warp (heave 139<->240mm,
    // ~4s period) as the target jumped between ground-plane and
    // supported-only poses at the droop boundary. The blend is
    // near-identity with all four supported, so decaying is safe.
    else this.sag = Math.max(0, this.sag - dt / .5);
    if (this.sag > 0) {
      const hg = grounds.map((g, i) => raws[i] > -this.maxTravel ? pgs[i] : g);
      const cap = (v: number, c: number) => Math.max(-c, Math.min(c, v));
      const heaveG = (hg[0] + hg[1] + hg[2] + hg[3]) / 4 + bumpHeave + penHeave;
      const pitchG = -comp * Math.atan2((hg[0] + hg[1] - hg[2] - hg[3]) / 2,
        this.wheelbase)
        + Math.max(-this.prof.pitchCap, Math.min(this.prof.pitchCap, -accel * this.prof.pitchK));
      const rollG = (this.track > .2
        ? comp * Math.atan2(this.rigid || this.centreFront ? hg[2] - hg[3] : (hg[0] + hg[2] - hg[1] - hg[3]) / 2, this.track) : 0)
        + (this.track > .2
          ? Math.max(-this.prof.rollCap, Math.min(this.prof.rollCap, latG * this.prof.rollK)) : 0);
      heaveT += this.sag * cap(heaveG - heaveT, .40);
      pitchT += this.sag * cap(pitchG - pitchT, .32);
      rollT += this.sag * cap(rollG - rollT, .36);
    }
    const body = (cur: number, vel: number, tgt: number, f: number,
                  zeta = .5) => {
      const o = 2 * Math.PI * f;
      vel += (o * o * (tgt - cur) - 2 * zeta * o * vel) * dt;
      return [cur + vel * dt, vel] as const;
    };
    // Drive15 airborne: no tyre can reach the ground (jump, crest
    // launch, gap). The body is ballistic — gravity on heave, attitude
    // held with damped angular velocity — instead of spring-chasing
    // the ground avg (was: sink 556mm into a 500mm gap, pitch 7.2deg,
    // crest exit pitch 22.6deg, then travel slam 150mm on landing).
    // Entry keeps heaveVel, so a crest launch arcs; exit is the first
    // tyre back within droop reach, and landing compression/bump-stop
    // absorb the fall. Partial support (front over a gap) stays on
    // the springs: the grounded axle still carries the body.
    const wasAirborne = this.airborne;
    this.airborne = support === 0;
    const spd = dt > 0 ? Math.hypot(x - this.prevX, z - this.prevZ) / dt : 0;
    this.prevX = x; this.prevZ = z;
    if (this.airborne) {
      this.heaveVel = Math.max(-12, this.heaveVel - 9.81 * dt);
      this.heave += this.heaveVel * dt;
      // Drive16 damp 2.5->6/s: launch pitchVel rotated the body to
      // 15.4deg nose-down in a 0.65s flight (ramp drop @80), landing
      // nose-first; 6/s + the gv gate below lands at 6.1deg, settle
      // .68->.55s, travel cap 120->107mm.
      const damp = Math.max(0, 1 - 6 * dt); // attitude holds, no slow flip
      this.pitchVel *= damp; this.rollVel *= damp;
      this.pitch = Math.max(-.35, Math.min(.35, this.pitch + this.pitchVel * dt));
      this.roll = Math.max(-.35, Math.min(.35, this.roll + this.rollVel * dt));
    } else {
      // Ground-velocity momentum forcing (drive8): tyres striking a
      // breaker shove the body; impulse integral is height change, but
      // delivered faster at speed so peak motion grows with speed
      // instead of shrinking (target feedforward was spring-filtered).
      // Gain scales with road speed: front/rear impulses cancel sooner
      // at speed, so unscaled forcing still shrank with speed.
      // Drive15: scaled by support fraction — a tyre over a gap
      // strikes nothing and must not shove the body.
      const vScale = Math.max(.6, Math.min(5.5, Math.pow(spd / 8.33, 2.4))) // drive9 cap up: breaker pitch @60 must not shrink vs @30
        * (support / 4);
      // Drive25 (drive24/w07 §2.2): heave gv gain 2.2->1.0 — body
      // launch, not pitch/roll, was floating tyres off the breaker
      // falling edge.
      this.heaveVel += avgGV * dt * 1.0 * vScale * this.prof.gvK; // Drive79 laneR mass
      // Drive16: pitch/roll gv forcing gated on both axles/sides
      // supported (see pitchT): a tyre in the air exerts no torque.
      // Ungated, crest exit fed pitchVel to its 1 rad/s cap every
      // flight. Roll gain 1.3->2.0: one-wheel bump roll was 0.74deg
      // @80 (body barely answered a single tyre), now 0.96deg;
      // pothole roll .78->.98, field rollPk .29->.37.
      // Drive18 gain 2.0->2.6: at village speeds the body still
      // barely answered one tyre (one-wheel 90mm rollPk pickup .82 /
      // truck .86 / tractor .75deg @27-50 vs 1.15-1.33 static on an
      // 80mm block); now .95/1.01/.78, opposite-tyre travel ratio
      // still <.35, patch float +1mm.
      // Drive25 village pitch answer: gaussian bump centred
      // 40km/h (11m/s), mirrors the Drive21 village roll term
      // below; @20/@60 nearly untouched. Closes the @40 pitch dip
      // (pickup 1.52->1.96deg probed) without a vScale exponent cut.
      if (frontN && rearN) this.pitchVel -= (fGV - rGV) * dt * 1.5 * vScale * this.prof.gvK
        * (1 + .6 * Math.exp(-(((spd - 11) / 4.5) ** 2)));
      if (this.track > .2 && leftN && rightN)
        this.rollVel += (lGV - rgtGV) * dt * 2.6 * vScale * this.prof.gvK
          * (this.rigid ? .5 : 1) // Drive32 v04 front pivot
          * (1 + .6 * Math.max(0, 1 - spd / 16)); // Drive21 village roll answer
      // Drive15 velocity caps: sustained steep climb fed the forcing
      // every frame and rocketed the body (crest heave 1.9m, pitch
      // rotating in the air). Body vertical speed beyond road-follow
      // need and angular speed beyond ~57deg/s are forcing artefacts,
      // not suspension motion.
      const vCap = 2 + spd * .25;
      this.heaveVel = Math.max(-vCap, Math.min(vCap, this.heaveVel));
      this.pitchVel = Math.max(-1, Math.min(1, this.pitchVel));
      this.rollVel = Math.max(-1, Math.min(1, this.rollVel));
      // Landing: falling fast onto the springs needs near-critical
      // heave damping or the body bounces back off the bump stops
      // (zeta .5 overshoot). Normal driving keeps zeta .5.
      // Drive18: latch it for .6s after touchdown. wasAirborne is true
      // for exactly one frame and heaveVel is usually >-1 by the
      // second, so damping fell back to .5 mid-compression and the
      // body bottomed through the grade on every landing (drop .5m:
      // heave -31..-56mm below ground, patch sink -32..-52mm, all
      // vehicles). Pitch/roll get the same latch at zeta .85 so a
      // one-axle landing does not porpoise.
      if (wasAirborne) this.landT = .6;
      else if (this.landT > 0) this.landT -= dt;
      const landing = this.landT > 0;
      // Drive18 bump-stop rate: penetration feed alone barely moved
      // the step/canal-bank sink (body spring lag dominated: canal
      // bank @25 patch -64..-104mm for 13-20 frames, all vehicles).
      // A real bump stop is a much stiffer spring, so body rate
      // rises with penetration depth (x3 at 40mm) and damping with
      // it; zero penetration = normal rate, untouched.
      const maxPen = Math.max(pen[0], pen[1], pen[2], pen[3]);
      const bodyHz = this.hz * this.prof.bodyHzK // Drive79 laneR (tractor 1.25 rigid)
        * (1 + Math.min(2, maxPen / .04));
      const heaveZeta = landing || this.heaveVel < -1 ? .95
        : maxPen > 0 ? .8 : this.prof.bodyZ; // Drive79 laneR
      [this.heave, this.heaveVel] = body(this.heave, this.heaveVel, heaveT, bodyHz, heaveZeta);
      // Drive9: pitch/roll springs hz x0.9 (was x0.65, peak ~0.55s late
      // over a breaker) with zeta .65 so the faster response settles
      // without ringing.
      const attZeta = landing ? .85 : maxPen > 0 ? .8
        : this.prof.attZ; // Drive79 laneR (tractor .8 no spring ring)
      [this.pitch, this.pitchVel] = body(this.pitch, this.pitchVel, pitchT, bodyHz, attZeta);
      [this.roll, this.rollVel] = body(this.roll, this.rollVel, rollT, bodyHz, attZeta);
    }
    // Drive18 contact constraint, post-body: travel above was solved
    // against last frame's heave/pitch/roll, then the body moved —
    // on touchdown it falls ~45mm in one frame, so the patch still
    // sank -32..-52mm in the rendered pose even with the in-loop
    // clamp. Re-clamp against the final body plane (same 5mm
    // squash, Drive25); airborne tyres (raw far below droop) are
    // untouched.
    for (let i = 0; i < 4; i++) {
      const [ox, oz] = offs[i], w = this.wheels[i];
      const raw = w.ground - (this.heave - this.pitch * oz + this.roll * ox);
      if (raw <= this.tm(i) && w.travel < raw - .005) {
        w.travel = Math.min(this.tm(i), raw - .005);
        if (w.vel < 0) w.vel = 0;
      }
      // Drive50 w16: contact was decided in the wheel loop against
      // last frame's body plane; if the body then rose (step-face
      // pen/bump shove) a tyre past full droop still reported
      // contact + load .65, feeding grip/skid slip for a tyre in
      // the air. Re-decide against the final plane, same rule.
      w.contact = w.travel > -this.tm(i) * .92
        && raw > -this.tm(i);
    }
    // Per-wheel load (drive8 feedback): compression + load transfer.
    // Braking (accel<0) loads the front, cornering loads the outside.
    // Drive12 calibration: travel already encodes roll/pitch pose, so
    // stacking full transfer on full travel double-counted (pickup
    // @.87g read FL/FR/RL/RR .81/1.85/.17/1.20 — rear-inside near
    // lift-off; physical per-tyre ratio is ~.65/1.35). Gains halved:
    // @.8g ~.74/1.26, braking -6 m/s2 front ~1.35 / rear ~.65, field
    // bump travel +-4cm still moves load ~+-.12. Vehicle.step also
    // carries its own ax/ay transfer in fzBase, so this signal must
    // stay a feedback trim, not a second full transfer (main damps
    // it again before setWheelLoads).
    const loads = this.wheels.map((w, i) => {
      const front = i < 2, left = i % 2 === 0;
      const transfer = (front ? -accel : accel) * this.prof.loadLong
        + (this.track > .2 ? (left ? -latG : latG) * this.prof.loadLat : 0);
      w.load = w.contact
        ? Math.max(.05, Math.min(2, 1 + w.travel / (this.tm(i) * 2.6) + transfer))
        : 0;
      return w.load;
    });
    const meanLoad = loads.reduce((a, b) => a + b, 0) / 4;
    // Drive28 B32 fragile hit signal (see SuspPose.hitVel).
    let hitVel = 0, hitWheel = -1;
    this.wheels.forEach((w, i) => {
      if (Math.abs(w.vel) > hitVel) { hitVel = Math.abs(w.vel); hitWheel = i; }
    });
    if (hitVel < .05) hitWheel = -1;
    return { heave: this.heave, pitch: this.pitch, roll: this.roll,
      wheels: this.wheels, loads, bumps: [...this.bumpIn],
      airborne: this.airborne, hitVel, hitWheel,
      loadSag: [...this.loadSag] as [number, number],
      contacts: this.wheels.map(w => w.contact),
      loadScale: Math.max(.55, Math.min(1.25, meanLoad)) };
  }
}
