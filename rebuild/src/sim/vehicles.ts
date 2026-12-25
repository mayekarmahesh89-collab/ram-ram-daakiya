// Vehicle sim, fixed 60 Hz. Gate0 FAILED 2026-12-19 (Ratin, 1/100): full
// lock ran wide on normal curves, speed unrealistic, drift/brake/accel not
// real. Root cause in numbers: road ellipse was 70x48 m (tight-end radius
// 32.9 m) while pickup top speed 98 km/h had full-lock radius 104 m and
// 0-60 in 4.85 s — holding W put the player at an unfollowable speed in
// ~4 s. Binary keyboard + 75 ms linear ramp made the usable band dart.
// Handbrake added slip with zero yaw boost, widening the path.
//
// Fix model (GTA-arcade, village scale):
// - Road loop enlarged (world/height.ts LOOP 95x65, Rmin 44.5 m).
// - Yaw authority derived so full lock follows Rmin even at top speed,
//   with the tightest curve needing ~55-70% lock at cruise. SECOND FIX
//   same day (un-driven audit): authored table hit 1.34g/instant yaw,
//   drift counter-steer fishtailed, accel sports-car fast, suspension
//   load-transfer double-counted (tyres floated/sank +-8cm). Yaw is now
//   grip-capped kinematics + inertia lag, tops/accel realistic, drift
//   counter-steer balances rotation. See trace for numbers.
// - Keyboard steer: speed-sensitive ramp to lock (fast at village speed,
//   slower at speed so taps give partial lock), faster return/counter.
// - Real gearbox: per-gear top speeds + torque, RPM from gear, upshift
//   torque cut + jolt, downshift hysteresis, engine braking per gear.
// - Braking: single path (no S+Shift stacking), ramp-in, realistic decel.
// - Drift: handbrake multiplies yaw, slip persists under counter-steer.
// DRIVE4 (2026-12-19 evening, 3 verifier teams, still un-driven): pulse
// steering was a cliff (same 50% duty R=21m fast-tap vs 41m slow-tap),
// top speed needed 97% lock for Rmin, lift-off coasted at 1.27m/s2,
// binary-W feathering hunted gears (17 shifts/12s @30), shift jolt was
// a 214m/s3 square wave, handbrake-straight took 95.6m from 60. Fixes:
// first-order steer lag (duty=lock), pickup top 66 + overdrive 5th,
// drag/engine-brake rebalance, kickdown dwell+lockout, shaped torque
// cut/re-engage, stronger brakes (Shift=emergency), per-vehicle drift
// scrub, reverse/U-turn authority, gradient resistance.
// DRIVE5 (3 verifier teams on drive4): partial lock was fixed latG
// (82-92% duty at top speed, fixed rhythm spiralled wide under W),
// cruise feathering was a cliff (18% duty=30km/h, lift-off 0.5m/s2
// every gear), brakes 0.86g/no progression, kickdown dead zone at
// 45-in-5th, drift donut free, reverse tap-creep impossible,
// scooter out-accelerated pickup. Fixes below per section.
// DRIVE10 (sim only): dynamic bicycle model replaces authored yaw/slip.
// State (vx=legacy speed, vy lateral +left, yawRate r); per-axle
// Pacejka-lite curves (front asymptote .83, rear .56: front keeps
// biting, rear slide sustains), friction ellipse per axle, longitudinal
// + lateral load transfer with load sensitivity, 120 Hz substeps.
// Drift = handbrake rear-mu drop (ellipse saturates rear) held by
// counter-steer (extra lock only against the slide, rack limit is
// real) + 0.32 s rear-grip recovery ramp. No authored slip target,
// no isotropic lateral damping. Legacy speed/slip/slideX/Z stay
// synced for main.ts (slip = -beta, + = nose left of travel).
export type VehicleId = 'pickup' | 'cycle' | 'tractor' | 'scooter' | 'auto' | 'truck'
  | 'sedan' | 'lorry' | 'bike' // Drive59 Digiboy taxi / mini-lorry / motorcycle
  | 'bus' | 'thar' | 'ptruck' | 'rpickup'
  | 'willys' | 'ttruck'; // Drive95 Sketchfab keeps: Willys jeep / de-badged 2515 truck (CC BY, CREDITS.md); Drive79 kept-assets: Haryana bus / Thar-style 4x4 / decorated truck / rusty pickup (Mint CC0, slugs in CREDITS.md)
// Drive28 B31 parcel/cargo mass (L5 Task 4 + L9 §4: "the parcel
// changes how the vehicle drives" was unimplemented — boolean
// `loaded` existed in sim but main.ts never set it from parcel
// state). Load is now mass-graded: effect scales with
// loadKg / kerbKg, so the same 45kg bhari parcel is a rounding
// error in the pickup, real work on the scooter, and a handful
// on the cycle. Kerb = vehicle + rider/driver, village-realistic.
export const KERB_KG: Record<VehicleId, number> = {
  pickup: 2100, cycle: 85, tractor: 1800, scooter: 180, auto: 550, truck: 2600,
  sedan: 1250, lorry: 1450, bike: 210,
  bus: 9500, thar: 1750, ptruck: 6800, rpickup: 1650,
  willys: 1150, ttruck: 11500 }; // Drive95 +driver // Drive79 +driver // +driver; lorry = mini-truck kerb, load via setLoadKg
// Single-parcel masses wired from main.ts mission state. The
// 150kg / 400kg L5 acceptance classes are cargo loads (atta /
// cylinder class in the bed), reachable via setLoadKg, not a
// parcel the hero carries on his back.
export const PARCEL_KG = { normal: 12, fragile: 6, heavy: 45 } as const;
// Legacy boolean `loaded = true` (trace matrix cells) means the
// reference load ratio the old .78-taper / .88-mu constants were
// calibrated at (~400kg on the pickup). Direct assignment keeps
// working; setLoadKg is the graded path.
const LOAD_REF_RATIO = .19;
// Drive184 G6 PHYSICS_V2 slice1 (drive177): per-wheel omega/kappa
// shadow state, observation only. Default OFF; even ON never feeds
// fx/fy/yaw/speed in this slice, motion bit-identical either way.
export const PHYSICS_V2 = false;
const WHEEL_KAPPA_PEAK = .14;
const WHEEL_IW_PRIME = .02;
export interface Spec {
  id: VehicleId; wheelbase: number;
  track: number; wheelR: number; // visual/suspension geometry (GLB-measured)
  maxKmh: number; revKmh: number; brake: number;
  gripG: number;    // tyre lateral grip cap (g) — full-lock yaw can never
                    // exceed this, however hard the key is held
  steerDeg: number; // max front-wheel angle; kinematic Rmin = wb/tan(this)
  steerRamp: number;   // s to full lock at village speed (+.08 at top speed)
  steerReturn: number; // s back to centre / counter-steer
  yawTau: number;   // yaw inertia time constant s (body/tyre lag)
  axleF: number; axleR: number; // GLB axle offsets (+front/-rear); suspension
                    // samples ground AT the tyres, not +-wheelbase/2
  gearTops: number[];      // km/h at redline per gear (1 entry = direct/CVT)
  gearAccel: number[];     // m/s^2 at full throttle per gear (before drag)
  aero?: number;           // drag scale (default gearAccel[last]); set when
                           // top-gear power is tuned independently of drag
  idleRpm: number; redline: number; shiftS: number;
  lean?: number; leanGain?: number; leanTau?: number; leanMax?: number;
  suspHz: number; suspTravel: number; wheelRF?: number; // front tyre radius if != wheelR (tractor)
  wheelHz?: number; // unsprung wheel spring rate (suspension.ts)
  yawCapDeg?: number; // body yaw-rate cap at village speed, shrinks with kmh (drive8)
  radiusFull: number; // drive9/10: cruise full-lock radius scale (deltaCruise=atan(wb/(.82*radiusFull)))
  driftGain: number;  // drive9: handbrake drift authority 0..1 (cycle/tractor ~0)
  driveF?: number;    // Drive59 front-axle share of drive force (sedan FWD .85; absent = rear-drive)
  creep?: number;     // Drive59 idle-creep accel cap m/s^2 (manual/bike ~0; absent = converter default)
}
// Drive72 lane02 physics core (Ratin: accel bad, bike/sedan turn
// radius bad, offroad crawling, 80 not feeling 80). Kept after
// trace-gate bisection: sedan radiusFull 30->26 (bike 27 hit B28
// shelf, fleet-wide cut broke cliff/split/lean-wash gates);
// mid-gear gearAccel +4-8% sedan/lorry/tractor/auto/bike-2nd and
// PEDAL_EXP ~0.9 sedan/bike/auto/tractor (pickup/scooter reverted:
// feather-hunting + grade-clutch trace cells gate them; 1st gears
// untouched); OFFROAD drag down bike/sedan. Numbers: lane02 REPORT.
// Drive79 laneA accel shape (Ratin: too drastic yet 1st slow,
// torque feel missing, small truck not fast enough): tip-in
// torque slew limit + flattened torqueCurve peaks + PEDAL_EXP->~1;
// 1st/2nd gearAccel up pickup/sedan, mid gears bike/lorry (1st
// kept: laneM owns 1st-gear speed/sound, lorry 1st johad-capped),
// auto mid gears up. Bands: drive79Accel.test.ts.
export const SPECS: Record<VehicleId, Spec> = {
  // Pickup: village workhorse, GTA-brisk not sports car. Top 72 (village
  // road, Rmin 44.5m: full lock at top = 0.98g cap R~44m, cruise 50
  // needs ~44% lock), 0-60 ~8.5s through 5 gears.
  // Geometry = baked Tacoma GLB (drive3): wb 2.90, track 1.46, wheel
  // R .364, axles +1.516/-1.381 (measured off wheel_FL/RR pivots).
  // Drive6 Tacoma reference: ~2,100 kg, V6, real 0-60mph 6.5-7.5s,
  // real top ~177 km/h. Village scale: 6 gears, highway overdrive to
  // 96 km/h on a straight (gearing allows it, Ratin asked), but tyre
  // grip caps the R44.5m village curves at ~66 km/h — above that you
  // brake for the curve like a real truck, full lock runs wide.
  pickup: { id: 'pickup', wheelbase: 3.16, track: 1.59, wheelR: .397, // Drive86 truck x1.09 visual scale coordinates (wb/track/tyreR)
    // Drive8: grip .90->.85 (modern Tacoma tarmac, was fantasy), yawTau
    // .035->.09 (body takes a beat), gearing decoupled from village top:
    // 6th is a true overdrive (160), top 96 sits in 5th, cruise 50 in
    // 5th ~2260rpm instead of screaming 3861rpm in 4th.
    // Drive12: top 96->152 (real Tacoma ~177, Ratin asked; highway
    // straight only — grip still caps R44.5 village curves at ~66).
    // Safe only with the speed-sensitive delta cap below: full lock
    // at 152 is ~1.4deg of road wheel, lat ~0.87g, no twitch. 6th
    // is a tall overdrive (theoretical 220, drag-limited top 152,
    // ~3600rpm) so feather cruise <=65 stays in 5th instead of
    // hunting 5<->6 / kickdown on every W burst.
    // Drive13 topspeed: 152 was drag-settled but map-unreachable
    // (120@22.7s/491m, accel cliff 1.09->0.46 m/s2 at the 115
    // 5->6 upshift, 100-140 in 22.2s). Root cause: dragK scaled
    // with gearAccel[5], so top-gear power and drag were the same
    // knob. Aero is now decoupled (aero .95 = old drag, ~physical:
    // 0.27 m/s2 @96, 0.89 @175) and mid/top gears get real
    // midrange: 3rd/4th/5th/6th 2.45/1.95/1.4/.95 -> 2.6/2.02/
    // 1.58/1.08, 4th/5th tops stretched 82/115 -> 85/120 so 5th
    // pulls through 110-120 instead of dying into 6th at 115.
    // 1st/2nd untouched (launch peak 3.67, 0-60kmh 6.75s, no
    // absurd launch). Cap 175 (real ~177), drag-settled ~171
    // @~3850rpm in the 232 overdrive (kept >1.3*maxKmh so the
    // feather-cruise stay-in-5th floor still applies). Map reach:
    // 120@19.2s, ~134kmh by 640m (was 127), 100-140 22.2->16.1s.
    // Drive13 integrator: adopted the stronger Tacoma curve
    // (topspeed worker candidate) and raised the old @25s trace
    // band — Ratin asked realistic speed/acceleration; 0-100
    // ~12s is still slower than a real Tacoma (~8s).
    maxKmh: 168, revKmh: 10, brake: 6.4, gripG: .87, steerDeg: 44.5, steerRamp: .185, steerReturn: .17, yawTau: .09, axleF: 1.652, axleR: -1.505, // Drive86 wb x1.09 lock 42->46 overshot parking R3.19 vs pin3.35@5; Drive90 lock44.5=atan(wb/3.35)
    gearTops: [24, 40, 58, 88, 128, 232], gearAccel: [3.3, 2.78, 2.26, 1.68, 1.22, 0.78] /* Drive91 3rd/4th +4-5% rolling torque (60-80 pull), launch untouched */ /* laneA shape + laneI cap168 */, aero: 0.7, // Drive79 laneI cap 160->168 only; stronger box/aero broke trace jerk/feather/dirt gates (measured, reverted) // Drive25 w04 P1 HIGHWAY variant: maxKmh160/aero.70/gearTops232 per Ratin explicit Drive12/13 ask (coordinator); Bolero 148/.95/205 rejected, flagged. Hierarchy gearAccel as w04
    idleRpm: 800, redline: 5200, shiftS: .24, suspHz: 1.44, suspTravel: .13, wheelHz: 10.5, yawCapDeg: 38, radiusFull: 32, driftGain: 1 },
  // DRIVE16 cycle: brake 5.4->1.85 (demand x2.3 was ABS-cap-bound at
  // ~5.3 m/s2 avg from 25kmh, 4.6m — over-the-bars fantasy for a
  // cycle; now S peak ~4.3 total, ~3.7 avg, Shift a touch harder).
  // aero 1.07 decouples drag from gearAccel: dragK .0038 =
  // upright rider CdA~.55/85kg (was .0078, 2x physical, coast
  // 25->20 in 2.0s; now ~5s with freewheel + scaled rolling).
  cycle: { id: 'cycle', wheelbase: 1.21, track: 0, wheelR: .332, wheelRF: .298,
    maxKmh: 32, revKmh: 3, brake: 1.85, gripG: .6, steerDeg: 38, steerRamp: .12, steerReturn: .14, yawTau: .04, axleF: .6, axleR: -.6,
    gearTops: [32], gearAccel: [2.2], aero: 1.07,
    idleRpm: 0, redline: 1, shiftS: 0, lean: .45, leanGain: 1.05, leanTau: .10, leanMax: .60, suspHz: 2.2, suspTravel: .05, wheelHz: 14, yawCapDeg: 40, radiusFull: 25, driftGain: 0.05 },
  // Tractor: slow, torquey, 4 gears, long shift, soft long-travel suspension.
  tractor: { id: 'tractor', wheelbase: 2.18, track: 1.43, wheelR: .827, // Drive96 contact-centre track GLB 1.426 (was 1.5 pivot nominal); Drive21 GLB spin radii
    maxKmh: 34, revKmh: 6, brake: 2.1, gripG: .52, steerDeg: 36, steerRamp: .26, steerReturn: .30, yawTau: .09, axleF: 1.202, axleR: -.978, // Drive34 brake 3.4->2.1: rear-brake tractor demand-bound (was ABS-cap-bound, Shift avg 0.51g)
    gearTops: [12, 19, 26, 34], gearAccel: [1.3, 1.22, 1.04, 0.82],
    idleRpm: 650, redline: 2200, shiftS: .34, suspHz: 1.1, suspTravel: .16, wheelRF: .546, wheelHz: 8, yawCapDeg: 30, radiusFull: 20, driftGain: 0.15 },
  // Drive32 v05 twitchy: rack 36->41deg, ramp .11->.095, return .13->.115,
  // leanTau .065->.055; >=40kmh deltaCruise unchanged (blend endpoint).
  scooter: { id: 'scooter', wheelbase: 1.34, track: 0, wheelR: .23, // Drive21 split vs auto: twitchy, quicker
    maxKmh: 62, revKmh: 3, brake: 4.6 /* Drive126: scooter brake identity, was car-strong */, gripG: .76, steerDeg: 41, steerRamp: .095, steerReturn: .115, yawTau: .05, axleF: .67, axleR: -.67,
    gearTops: [62], gearAccel: [2.14], // CVT: Drive25 w04 P1/P2: 2.05 x legacy curve 1.046, torqueCurve==1; Drive63 taper shoulder: flat settle reaches 62 spec (was 54.9)
    idleRpm: 1400, redline: 7500, shiftS: 0, lean: .35, leanGain: .92, leanTau: .055, leanMax: .52, suspHz: 2.0, suspTravel: .07, wheelHz: 13, yawCapDeg: 44, radiusFull: 25, driftGain: 0.35 },
  // Drive32 v05: real auto front-wheel rack ~42deg (was 34, U-turn
  // R@10 4.1m); slow ramp .22 keeps it ponderous vs scooter .095.
  // Drive96 wheel-ground audit: shipped (meshopt/quantized) GLB
  // tyre centres/radii, not the pre-shrink pivots Drive95 read
  // (.205/1.04/.90): quantization recentred the eccentric wheel
  // geometry (centre was +38mm Y/-27mm Z off pivot) onto the
  // node, so the real tyre is rF .238 / rR .232-.236 at axle
  // 1.013/-.668, track .875. Sim .205 spun the visual 16% fast.
  auto: { id: 'auto', wheelbase: 1.681, track: .875, wheelR: .234, wheelRF: .238,
    maxKmh: 50, revKmh: 7, brake: 2.9, gripG: .67, steerDeg: 42, steerRamp: .22, steerReturn: .24, yawTau: .085, axleF: 1.013, axleR: -.668, // Drive34 brake 5.2->2.9: drum-brake 3-wheeler (was Shift avg 0.66g = grip cap)
    gearTops: [21, 36, 60] /* Drive91 2nd top must exceed 35 cruise or kickdown target is past redline (trace Drive12/19/25); Drive91-gear1: 1st top 21 is kick floor (19/18 measured auto24 kick NEVER, surge1.33<1.4 exemption) — torque, not shorter top (top18 exit3.03 but 0-20 3.58 worse) */, gearAccel: [1.937, 1.60, 1.10] /* Drive189: 1st peak 1.9824>1.98 cap trimmed; Drive177A auto zip in 2nd/3rd, 1st kick-floor kept */ /* Drive126 accel-identity: auto sustained 1st torque, tops [21,36,60] kept (kick floor), bite gain->0 below */ /* Drive91-gear1 sustained 1st torque, bite trimmed below: peak1.80->1.83@1.22s, a@.1/a@.3/jerkBite unchanged (slew-bound tip-in), g1 3.55->3.42, 0-40 8.78->8.62; 2nd/3rd near-kept: stronger broke lorry-gap + auto grass/crop top bands (measured) */, // Drive91: gear1 exit was 4.25s (Ratin 1st 3-4s slow) — shorter 1st/2nd + stronger low gears, bite gain trimmed below so peak cap holds; 2nd top 34 keeps kickdown landing floor under 1st top (Drive25 ratio-gap: floor scales with 2nd top) // Drive79 laneA: launch kept, mid gears up // Drive25 integrator: 1st top 20->24 closes auto24 kick ratio-gap; 0-40 9.68->9.55
    idleRpm: 950, redline: 4600, shiftS: 0.16 /* Drive177A auto quicker box */, /* Drive91 shorter 1st needs quicker box or 0-20 pays shift cut */ suspHz: 1.7, suspTravel: .1, wheelHz: 12, yawCapDeg: 36, radiusFull: 30, driftGain: 0.6 }, // Drive96 wb 1.681+gripG .67: B28 grip.82 step 64%->59% (radiusFull 32+ broke loose/margin lock)
  truck: { id: 'truck', wheelbase: 2.6, track: 1.69, wheelR: .36,
    // Drive59 w02 TRUCK TORQUE THRILL (Ratin: acceleration slow, no
    // thrill, suspension/torque/brake/turn physics missing). Before:
    // gearAccel 1.45..0.58 = 0-40 10.40s (SLOWER than the auto's
    // 9.55), 0-60 21.10s, peak accel 1.63 m/s2, squat 0.73deg —
    // a laden lorry, not the unladen mini-truck the player steals.
    // Diesel shove now: 1st/2nd ~1.75x, tapering up the box so it
    // stays clearly behind the pickup (0-60 7.25s) but pulls hard
    // off the line and through the village gears; gearTops stretched
    // so 60 is not sitting on the 4th-gear redline cliff (5th top
    // 84, not 88: landing-rpm floor put the feather 4->5 upshift
    // at 50.8kmh and killed the truck50 kickdown cell). aero pins
    // drag at the old gearAccel[last]=.58 value (Drive13 decoupling)
    // so coast/feather/top-settle drag is unchanged by the power.
    // maxKmh stays 62: village-vehicle identity (full-lock R at
    // top must stay under road Rmin; 68 broke HOLD-W/curve gates).
    // GearAccel scaled to keep 0-40 hierarchy pickup<scooter<truck
    // <auto. Brake 3.4->3.65:
    // S-pedal 60-0 was 27.1m; a faster truck gets a touch more
    // pedal, still demand-bound well under the grip cap (Drive34
    // identity: no modern-car stop). Steer ramp/return a beat
    // (steer ramp .21 tried: Drive17 truck@60 full-lock paint +
    // analog monotonic broke; .24/.28 kept). suspTravel
    // .15->.16: visible travel headroom for the bigger squat/dive.
    // Drive64 lane04 TOP-GEAR PULL (Ratin again: truck slow/no
    // thrill, gear feel absent, 80 vs 800 same). Measured Drive63:
    // launch fine (peak 2.68, 0-40 6.12) but 40-60 took 5.70s at
    // ~1.0 m/s2 (accel@55 ~0.9) — the village band wheezed, and
    // the 4->5 shift at 59 dropped into a weak 5th (.94) for the
    // last 3kmh to the 62 cap. Fix is torque, not gearing:
    // 3rd/4th/5th 1.62/1.26/.94 -> 1.68/1.70/1.10, tops unchanged
    // (5th 1.25+ hit the cap taper as a jerk-26..37 step at the
    // 4->5 re-engage, Drive19 dip gate; 1.10 keeps jerk 6).
    // Stretched tops (63/80, 66/88) were measured and rejected:
    // 4th top >60 puts the truck in 4th at 60-62, breaking
    // Drive17 paint@60, Drive21 analog-monotonic@62, Drive19
    // full-thr shift count (5th unreachable) and Drive22 load
    // rpm; HOLD-W also thinned to 3.91-4.11. Torque-only:
    // 0-60 11.82->10.45s, 40-60 5.70->4.40s, accel@55
    // ~0.9->1.41 m/s2, HOLD-W maxOff 3.21<4.0, feather-50
    // kickdown drop .30/held. 1st/2nd untouched: 0-40 6.05
    // keeps pickup<scooter<truck<auto, grade/canal torque same.
    // maxKmh stays 62 (HOLD-W village identity above; raising
    // it is a design call, lorry precedent 78 brake-for-curve).
    // Drive66 lane05: Ratin again (accel slow/no thrill, gear
    // feel absent). Audit found Drive64 left gearAccel
    // NON-monotonic (3rd 1.68 < 4th 1.70: upshift into MORE
    // nominal pull) and 0-60 still 10.45s (pickup 7.23).
    // 1st/2nd/3rd +6-10%, 4th kept (Drive64 top pull/HOLD-W),
    // 5th 1.10->1.14, shiftS .36->.32 (still manual-slow vs
    // pickup .24): monotonic box, 0-40 6.05->5.67, 0-60
    // 10.45->9.92, peak 2.68->2.80. Truck now edges the
    // scooter 0-40 (5.98; it already beat it 0-60 by 3.2s)
    // but stays well behind pickup/sedan/bike; tops/maxKmh
    // untouched for the HOLD-W/curve gates above.
    // Drive68 lane05 (Ratin again: truck slow/no thrill, no
    // GTA burnout/donut feel, cannot enter farm): gearAccel
    // 1st-3rd +~5% [2.52/2.18/1.92], 4th/5th kept
    // (stronger 4th/5th broke Drive19 dip jerk + Drive25
    // truck50 kickdown settle-gear cell),
    // brake 3.65->3.78
    // (3.85 broke Drive34 avg-g identity band). shiftS
    // stays .32: shortening to .29/.26 broke Drive19 4->5
    // re-engage jerk (25-28 > 20, cap-taper interaction).
    // Measured: 0-40 5.68->5.42, 0-60 9.93->9.60, peak
    // 2.80->2.94, S 60-0 25.4->24.7m (pickup 18.1, identity
    // kept), tops/maxKmh/steer untouched (HOLD-W gates).
    // Part-throttle + field pull below (PEDAL_EXP/OFFROAD);
    // burnout hold/donut/launch at the Drive58 regime.
    maxKmh: 62, revKmh: 10, brake: 3.78, gripG: .72, steerDeg: 32, steerRamp: .24, steerReturn: .28, yawTau: .09, axleF: 1.467, axleR: -1.134, // Drive34 brake 5.5->3.4: laden truck (was Shift avg 0.73g, modern-car stop)
    gearTops: [18, 30, 45, 60, 84], gearAccel: [2.44, 2.28, 1.98, 1.70, 1.10] /* Drive126: truck peak trimmed toward laden identity, 2nd/3rd pull kept (Ratin thrill) */ /* integrator: I 1.32 gave 4->5 shift jerk35, 1.15 keeps dip/jerk gate */, // laneA 1st-3rd + laneI 4th/5th pull
    aero: .58,    idleRpm: 600, redline: 2600, shiftS: 0.32, suspHz: 1.2, suspTravel: .16, wheelHz: 9.5, yawCapDeg: 34, radiusFull: 28, driftGain: 0.6 },
  // Drive59 sedan (Digiboy Kerala taxi, measured GLB: wb 2.45 track 1.53
  // wheelR .31 axles +1.25/-1.20, 4.07x2.04x1.65m). FWD manual petrol:
  // brisk not sports, grip-capped on village curves like pickup.
  sedan: { id: 'sedan', wheelbase: 2.45, track: 1.53, wheelR: .31,
    maxKmh: 132, revKmh: 10, brake: 6.0, gripG: .86, steerDeg: 40, steerRamp: .16, steerReturn: .16, yawTau: .08, axleF: 1.25, axleR: -1.20, // Drive72 lane04 steerDeg 38->40 (real sedan lock; Tacoma 42 on a longer wb)
    gearTops: [27, 48, 72, 102, 140] /* Drive91 sedan gear1 exit 2.70->shorter 1st */, gearAccel: [3.0, 2.38, 1.90, 1.44, 0.94] /* Drive126: sedan FWD family-car midrange, launch kept */ /* Drive91 3rd/4th torque */, aero: 0.62,
    idleRpm: 750, redline: 5800, shiftS: .22, suspHz: 1.6, suspTravel: .11, wheelHz: 11, yawCapDeg: 36, radiusFull: 26, driftGain: 0.85, driveF: .85, creep: .30 }, // Drive72 integrator reconcile: single radiusFull 26 (lane02 trace-bisected; lane04 25 superseded), steerDeg 40 kept
  // Drive59 lorry (Digiboy mini-truck, measured: wb 2.10 track 1.22
  // wheelR .268 axles +1.25/-.85, 3.87x1.85x1.85m). Small diesel, heavy
  // torque low down, slow box, drum brakes: pulls, does not hurry.
  lorry: { id: 'lorry', wheelbase: 2.10, track: 1.22, wheelR: .268,
    maxKmh: 88, revKmh: 8, brake: 3.9, gripG: .72, steerDeg: 36, steerRamp: .22, steerReturn: .26, yawTau: .09, axleF: 1.25, axleR: -.85,
    gearTops: [16, 30, 48, 70, 98], gearAccel: [1.9, 1.78, 1.62, 1.46, 1.08] /* Q7/drive97 floors: 4th>=1.46 5th>=1.08 (Drive126 1.36/1.02 dropped below; still monotonic, 1st johad-kept) */, aero: .80, // Drive79 laneI 1st kept 1.90 (johad escape), 2nd-5th diesel pull (0-60 was 12.93s) // Drive69 lane04 mini-truck thrill (was 1.85..66: 0-40 8.32s, slower than auto); integrator gear1 2.15->1.90: 2.15 spun/dug johad clay bogged (water-escape matrix FAIL), 1.90 escapes s=12, 0-40 7.18s kept
    idleRpm: 700, redline: 3200, shiftS: 0.3, suspHz: 1.3, suspTravel: .13, wheelHz: 9.5, yawCapDeg: 33, radiusFull: 27, driftGain: 0.5, creep: .45 },  // Drive59 bike (Digiboy commuter motorcycle, measured: wb 1.236
  // wheelR .309 axles +-.618, 1.94x.73x1.21m). Geared single, lean
  // like scooter but faster/taller-geared; no creep (clutch, not CVT).
  bike: { id: 'bike', wheelbase: 1.236, track: 0, wheelR: .309,
    maxKmh: 96, revKmh: 3, brake: 5.2 /* Drive126: commuter-bike brakes, was Tacoma-strong */, gripG: .80, steerDeg: 36, steerRamp: .10, steerReturn: .12, yawTau: .05, axleF: .618, axleR: -.618, // Drive72 integrator REVERT lane04 steerDeg 38->36: B28 shelf 78%/5kmh at 38+radius30
    gearTops: [30, 48, 68, 88, 112], gearAccel: [3.1, 2.88, 2.10, 1.68, 1.24] /* Drive126: bike quickest via 2nd/4th, 1st+curve kept (margin@64/donut pins) */ /* Drive91 bike mid-gear kept base: curve flatten alone broke steering-margin @64 when stacked */ /* Drive91 3rd/4th torque */, aero: 0.85, // Drive79 laneA: 1st kept, 2nd up
    idleRpm: 1300, redline: 9000, shiftS: .18, lean: .38, leanGain: 1.0, leanTau: .07, leanMax: .64, suspHz: 2.0, suspTravel: .09, wheelHz: 13, yawCapDeg: 46, radiusFull: 30, driftGain: 0.4, creep: 0 }, // Drive72 REVERT radiusFull 21->30 (B28 shelf 89%/5kmh); Drive73 lane02: lat-g demand law (below) supersedes radiusFull above 26kmh, radiusFull 30 kept as low-speed blend anchor. leanMax .55->.64: .55rad=atan(.61g) pegged from 20kmh, .64=atan(.75g) matches lat-g law's working lat
  // Drive79 kept-assets (GLB-measured geometry, nose -Z -> axleF +):
  // bus 2.5x3.1x9.11 wb5.38 wheelR.50; ptruck 2.44x3.34x7.32 wb4.01
  // wheelR.495; thar 1.91x2.01x3.87 wb2.28 wheelR.44; rpickup
  // 2.04x1.95x4.68 (lifted +.35) wb2.74 wheelR.36. Heavy bus/truck:
  // slow steer ramp, long yawTau, weak brake, low drift — mass feel,
  // not a big sedan. Seats/entry [proposed] from cab geometry,
  // screenshot gate owed (Gate0 unpassed).
  bus: { id: 'bus', wheelbase: 5.37, track: 2.06, wheelR: .495, // Drive96 GLB bbox rY .493-.496 (was .50), axleF mean 2.883
    maxKmh: 84, revKmh: 8, brake: 3.7, gripG: .62, steerDeg: 32 /* Drive82 lane10: grip below rollover .82g (slide before lift), air-brake bite, governor 84 */, steerRamp: .34, steerReturn: .34, yawTau: .22, axleF: 2.883, axleR: -2.487,
    gearTops: [15, 30, 46, 66, 95], gearAccel: [1.68, 1.39, 1.08, 0.85, 0.55] /* Drive91-gear1 as auto: peak1.74->1.79 (drive86 cap1.80), a@.1/jerkBite unchanged, g1 2.58->2.52, 0-40 9.15->8.88 */, aero: .50, // Drive91: gear1 exit was 3.13s, 0-60 17.4s — shorter low gears + diesel pull, bite trimmed for peak cap
    idleRpm: 650, redline: 2600, shiftS: 0.45, suspHz: 1.1, suspTravel: .18, wheelHz: 9, yawCapDeg: 24, radiusFull: 32, driftGain: .28 /* Drive81 lane05 rebase Drive83 lane01: was .15, below .25 latch, no drift @50 */, creep: 0 },
  ptruck: { id: 'ptruck', wheelbase: 4.01, track: 1.72, wheelR: .495,
    maxKmh: 82, revKmh: 8, brake: 3.8, gripG: .66, steerDeg: 34 /* Drive82 lane10: grip below rollover .75g, brake bite */, steerRamp: .30, steerReturn: .30, yawTau: .18, axleF: 2.09, axleR: -1.92,
    gearTops: [18, 32, 48, 66, 92], gearAccel: [1.85, 1.5, 1.2, 0.95, 0.68], aero: .55,
    idleRpm: 650, redline: 2800, shiftS: 0.42, suspHz: 1.2, suspTravel: .17, wheelHz: 9, yawCapDeg: 26, radiusFull: 30, driftGain: .30 /* Drive81 lane05 rebase Drive83 lane01: was .2 */, creep: 0 },
  thar: { id: 'thar', wheelbase: 2.28, track: 1.54, wheelR: .44,
    maxKmh: 132, revKmh: 10, brake: 5.3 /* Drive126 thar brake identity: lifted/offroad-tyre, below rpickup */, gripG: .86, steerDeg: 36, steerRamp: .16, steerReturn: .16, yawTau: .08, axleF: 1.22, axleR: -1.06,
    gearTops: [26, 44, 66, 94, 132, 168], gearAccel: [2.85, 2.38, 2.04, 1.56, 1.04, 0.72] /* Drive126 tarmac-slower is the roll-gated trim (crop shares this 3rd) */ /* Drive91 3rd/4th torque */, aero: 0.8,
    idleRpm: 800, redline: 4800, shiftS: .26, suspHz: 1.7, suspTravel: .16, wheelHz: 11, yawCapDeg: 36, radiusFull: 36 /* B28 monotonic: 30 spiked R42@60 then 37@66; 35 steering-margin */, driftGain: .45, creep: 0 },
  rpickup: { id: 'rpickup', wheelbase: 2.74, track: 1.55, wheelR: .36,
    maxKmh: 128, revKmh: 10, brake: 5.4 /* Drive126 rpickup brake identity: road-biased pickup, above thar */, gripG: .84, steerDeg: 40, steerRamp: .16, steerReturn: .16, yawTau: .08, axleF: 1.49, axleR: -1.25,
    gearTops: [26, 44, 66, 94, 130, 165], gearAccel: [3.0, 2.32, 1.92, 1.44, 0.96, 0.66] /* Drive126: rpickup rusty/heavier than Tacoma, not a clone */ /* Drive91 3rd/4th torque */, aero: 0.78,
    idleRpm: 800, redline: 5000, shiftS: .24 /* Drive189/177A rpickup road box quicker (pace-positive) */, suspHz: 1.6, suspTravel: .14, wheelHz: 11, yawCapDeg: 38, radiusFull: 31, driftGain: .8, creep: 0 },
  // Drive95 Sketchfab keeps (GLB-measured, nose -Z -> axleF +):
  // willys 1.78x1.51x3.50 wb2.035 track1.30 wheelR.42 open jeep,
  // low gearing, drum brakes; ttruck 2.53x3.40x8.93 wb4.88 (front
  // to rear-axle midpoint) track1.95 wheelR.48, laden 10-wheeler.
  willys: { id: 'willys', wheelbase: 2.035, track: 1.30, wheelR: .425, // Drive96 GLB bbox rY .421-.425 (was .42); tyres float 13mm, see WHEEL_GROUND_Y
    maxKmh: 88, revKmh: 8, brake: 4.2 /* Drive126 willys drum brakes */, gripG: .74, steerDeg: 36, steerRamp: .18, steerReturn: .18, yawTau: .09, axleF: 1.02, axleR: -1.013, // Drive95 integrator grip .78->.74: B28 radius monotonic (was R55 dip)
    gearTops: [24, 42, 64, 92], gearAccel: [2.5, 1.94, 1.46, 0.94] /* Drive126: willys low-geared jeep */, aero: 0.85,
    idleRpm: 620, redline: 4000, shiftS: 0.3, suspHz: 1.5, suspTravel: .15, wheelHz: 10, yawCapDeg: 36, radiusFull: 30, driftGain: .5, creep: 0 },
  // Drive96: shipped GLB tyre rY .468 (rZ .495 ellipse), centres
  // axleF 2.72, rear dual centres 1.41/2.75 (midpoint 2.08, not
  // the pre-shrink pivot midpoint 2.18); rear tyres float 20mm.
  ttruck: { id: 'ttruck', wheelbase: 4.80, track: 1.95, wheelR: .468,
    maxKmh: 82, revKmh: 8, brake: 3.6, gripG: .67, steerDeg: 32, steerRamp: .28, steerReturn: .28, yawTau: .20, axleF: 2.72, axleR: -2.08,
    gearTops: [16, 30, 45, 63, 88], gearAccel: [1.75, 1.42, 1.12, 0.88, 0.62], aero: .55,
    idleRpm: 650, redline: 2800, shiftS: 0.44, suspHz: 1.1, suspTravel: .17, wheelHz: 9, yawCapDeg: 25, radiusFull: 32, driftGain: .28, creep: 0 },
};


// Drive10 tyre/chassis params per vehicle (mass cancels: accel units).
// wf = static front weight fraction, cgH = CG height m, brakeBias =
// front brake share, B/C = Pacejka-lite sin(C*atan(B*alpha)) front/rear,
// hb = straight-line handbrake decel cap m/s^2, rollShareF = front
// share of lateral load transfer.
const PARAMS: Record<VehicleId, { wf: number; cgH: number; brakeBias: number;
  Bf: number; Cf: number; Br: number; Cr: number; hb: number; rollShareF: number }> = {
  pickup:  { wf: .54, cgH: .71, brakeBias: .65, Bf: 14, Cf: 1.22, Br: 12.5, Cr: 1.62, hb: 2.9, rollShareF: .52 }, // Drive86 cgH .65x1.09
  cycle:   { wf: .45, cgH: .95, brakeBias: .55, Bf: 11, Cf: 1.45, Br: 12, Cr: 1.60, hb: 1.8, rollShareF: .5 }, // Drive25 hb 1.8: Space=rear brake, still weaker than S both-wheel
  tractor: { wf: .35, cgH: .90, brakeBias: .45, Bf: 7, Cf: 1.30, Br: 8,  Cr: 1.50, hb: 1.4, rollShareF: .45 },
  scooter: { wf: .45, cgH: .55, brakeBias: .60, Bf: 11, Cf: 1.42, Br: 12, Cr: 1.60, hb: 2.0, rollShareF: .5 },
  auto:    { wf: .42, cgH: .66, brakeBias: .60, Bf: 9, Cf: 1.36, Br: 10, Cr: 1.58, hb: 2.2, rollShareF: .5 },
  truck:   { wf: .45, cgH: .95, brakeBias: .60, Bf: 8, Cf: 1.32, Br: 9,  Cr: 1.55, hb: 2.4, rollShareF: .52 },
  sedan:   { wf: .60, cgH: .55, brakeBias: .68, Bf: 15, Cf: 1.20, Br: 13, Cr: 1.58, hb: 2.6, rollShareF: .55 }, // FWD nose-heavy: front saturates first (power understeer)
  lorry:   { wf: .48, cgH: .80, brakeBias: .58, Bf: 8.5, Cf: 1.30, Br: 9.5, Cr: 1.52, hb: 2.2, rollShareF: .50 },
  bike:    { wf: .47, cgH: .62, brakeBias: .65, Bf: 12, Cf: 1.40, Br: 12.5, Cr: 1.58, hb: 2.2, rollShareF: .5 },
  bus:     { wf: .42, cgH: 1.25, brakeBias: .55, Bf: 7, Cf: 1.28, Br: 8, Cr: 1.50, hb: 1.8, rollShareF: .50 },
  ptruck:  { wf: .40, cgH: 1.15, brakeBias: .55, Bf: 7.5, Cf: 1.30, Br: 8.5, Cr: 1.52, hb: 2.0, rollShareF: .50 },
  thar:    { wf: .52, cgH: .72, brakeBias: .62, Bf: 11, Cf: 1.30, Br: 10.5, Cr: 1.55, hb: 2.6, rollShareF: .52 },
  rpickup: { wf: .53, cgH: .66, brakeBias: .64, Bf: 13, Cf: 1.25, Br: 11.5, Cr: 1.58, hb: 2.8, rollShareF: .52 },
  willys: { wf: .52, cgH: .62, brakeBias: .60, Bf: 10, Cf: 1.32, Br: 9.5, Cr: 1.55, hb: 2.2, rollShareF: .52 },
  ttruck: { wf: .38, cgH: 1.20, brakeBias: .54, Bf: 7.5, Cf: 1.30, Br: 8.5, Cr: 1.52, hb: 1.9, rollShareF: .50 },
};
// DRIVE13 per-vehicle drift params. Drive12 derived every drift term
// from driftGain/Bf, which mis-scaled by geometry: truck counter cap
// was ~1.8deg (pickup 4.7) so alpha_f never balanced the rear moment
// and beta collapsed 3.5-4s into a counter-hold; scooter (short wb,
// small rear moment arm) got the same tiny cap, alpha_f sat at -18deg,
// front moment spun beta to 40deg while vy*yawRate bled vx to a crawl.
// capK/capQ = counter-steer delta cap = capK*beta + capQ*beta^2.
// Quadratic is the stability term: a linear cap is bistable (beta
// under ~10deg decays and flips, beta over ~14deg grows to 29deg
// on the truck) because front moment must beat rear+wall at small
// beta (small delta, alpha_f biting) yet be checked at large beta
// (delta aiming along velocity). capSlope: cap change per unit
// counter-steer past .45 — negative on truck/scooter, where full
// counter aimed the wheels along velocity, alpha_f vanished and
// the slide flipped to the opposite drift, while partial counter
// held; balance angle must not grow with input magnitude there.
// counterFloor: minimum |delta| as a fraction of cap once
// countering — partial counter (-.25 truck) otherwise leaves
// delta fixed at 7.7deg while beta grows, alpha_f reaches -20deg
// and beta spins to 31deg; the floor aims the front wheels
// progressively along velocity as beta grows. blend = counter
// rack-travel blend;
// scrub = counter/neutral sideways scrub m/s^2 calibrated against
// each vehicle's in-gear drive accel (truck/auto drive ~1.4 cannot
// pay pickup's 2.6 scrub + vy*r rotation term); rearDrop = rear-mu
// drop under counter-hold (scooter keeps more rear bite: its rear
// moment arm is too short to check front yaw otherwise); wall =
// counter-hold beta soft-wall yaw damping (earlier/stronger on
// scooter/auto, later/weaker on truck so rotation sustains).
const DRIFT: Record<VehicleId, { capK: number; capQ: number; capSlope: number;
  counterFloor: number; blend: number; scrub: number; rearDrop: number;
  wallK: number; wallLo: number; wallHi: number; neutralK: number;
  assistK: number }> = {
  pickup:  { capK: .36, capQ: .70, capSlope: .20, counterFloor: .35, blend: 1,   scrub: 2.15, rearDrop: .64 /* Drive90 reds: was .58, thr.6 power-slide beta collapsed 8->4.8@3s post Drive86/87 scale; deeper rear drop sustains part-throttle slide, recovery thr.4 rear factor ~unchanged */, wallK: 5.5, wallLo: .15, wallHi: .27, neutralK: 1.6, assistK: 1.25 }, // DRIVE15 capSlope .12->.20: counter beta grades 11.7/11.3/10.6 @-.15/-.45/-1 (was flat ~11.3)
  cycle:   { capK: .18, capQ: 0,   capSlope: 0, counterFloor: 0, blend: .35, scrub: .10,  rearDrop: .08, wallK: 5.5, wallLo: .13, wallHi: .26, neutralK: .1, assistK: 1 },
  tractor: { capK: .32, capQ: 0,   capSlope: 0, counterFloor: 0, blend: .45, scrub: .30,  rearDrop: .18, wallK: 5.5, wallLo: .13, wallHi: .26, neutralK: .25, assistK: 1 },
  scooter: { capK: .38, capQ: 1.1, capSlope: -.20, counterFloor: .60, blend: .95, scrub: .80,  rearDrop: .34, wallK: 10, wallLo: .20, wallHi: .32, neutralK: .6, assistK: 3.0 },
  auto:    { capK: .42, capQ: .60, capSlope: -.08, counterFloor: .50, blend: .95, scrub: .32,  rearDrop: .66 /* Drive32 w06: counter-hold flipped at ~2.5s (beta 11->-12, yaw -55) at every counter grade; rearDrop .54->.72 + scrub .45->.32 held beta ~12deg (old wb2.0); Drive95 tuk wb1.707: rearDrop .66 holds beta 15.2, kmh 22.6 */, wallK: 8.0, wallLo: .19, wallHi: .30, neutralK: 1.0, assistK: 1.9 },
  sedan:   { capK: .34, capQ: .65, capSlope: .15, counterFloor: .35, blend: 1, scrub: 1.90, rearDrop: .52, wallK: 5.8, wallLo: .16, wallHi: .28, neutralK: 1.5, assistK: 1 },
  lorry:   { capK: .40, capQ: .80, capSlope: 0, counterFloor: .70, blend: .95, scrub: .75 /* Drive83 lane01: counter bleed 2.0kmh/5s weakest */, rearDrop: .62, wallK: 7.0, wallLo: .18, wallHi: .30, neutralK: 1.7, assistK: 1 },
  bike:    { capK: .36, capQ: .90, capSlope: -.15, counterFloor: .55, blend: .95, scrub: 1.15 /* Drive79 laneL counter-hold bleed */, rearDrop: .38, wallK: 9, wallLo: .20, wallHi: .32, neutralK: .7, assistK: 2.4 },
  bus:     { capK: .22, capQ: .35, capSlope: -.18, counterFloor: .45, blend: .9, scrub: .8, rearDrop: .76 /* Drive81 lane05 rebase .40->.72 + Drive83 lane01 .72->.76: candidate cap alone only delayed flip to ~5.5s (beta+5.0@5s,-0.8@6s); .76 holds beta+8.6@5s/+8.9@8s full, +9.4/-.45 */, wallK: 6.0, wallLo: .14, wallHi: .24, neutralK: 1.8, assistK: 1 },
  ptruck:  { capK: .34, capQ: .70, capSlope: 0, counterFloor: .65, blend: .92, scrub: .9, rearDrop: .72 /* Drive81 lane05 rebase: was .50 */, wallK: 6.4, wallLo: .16, wallHi: .27, neutralK: 1.8, assistK: 1 },
  thar:    { capK: .38, capQ: .80, capSlope: -.10 /* Drive83 lane01: was +.10, full counter flipped beta+12.2->-11.6@5s in aecf6a8 base */, counterFloor: .40, blend: 1, scrub: 2.1 /* already in base, lane05 thar-scrub */, rearDrop: .55 /* Drive83 lane01: was .48 (6c38b5b launch tune), lane05 context .55; .48+scrub2.1 flips counter-hold */, wallK: 5.8, wallLo: .15, wallHi: .27, neutralK: 1.5, assistK: 1 },
  rpickup: { capK: .37, capQ: .75, capSlope: .15, counterFloor: .38, blend: 1, scrub: 2.0, rearDrop: .55, wallK: 5.6, wallLo: .15, wallHi: .27, neutralK: 1.6, assistK: 1 },
  willys: { capK: .38, capQ: .80, capSlope: -.10, counterFloor: .40, blend: 1, scrub: 1.8, rearDrop: .55, wallK: 5.8, wallLo: .15, wallHi: .27, neutralK: 1.5, assistK: 1 },
  ttruck: { capK: .30, capQ: .60, capSlope: 0, counterFloor: .60, blend: .92, scrub: .85, rearDrop: .72, wallK: 6.4, wallLo: .15, wallHi: .26, neutralK: 1.8, assistK: 1 },
  truck:   { capK: .40, capQ: .85, capSlope: 0, counterFloor: .75, blend: .95, scrub: 1.15 /* Drive83 lane01: counter bleed 2.7kmh/5s */ /* Drive79 laneL: diesel torque paid old scrub and counter-hold gained speed */,  rearDrop: .68 /* integrator: w04 truck drive cut, power-slide beta 7.5->12.3 */, wallK: 6.8, wallLo: .185, wallHi: .30, neutralK: 1.9, assistK: 1 }, // DRIVE15 capQ 1.3->.85 (quadratic cap fed the beta pump), capSlope -.18->0, wall earlier, rearDrop deeper: counter -.25 peak 17.2->14.7, grading 14.2/12.7/12.0 @-.15/-.45/-1
};
// Drive21 pedal exponent per vehicle (was flat 1.25, cycle .35):
// bottom pedal was dead then cliff; full throttle bit-identical.
// Drive79 laneA (Ratin: acceleration too drastic per car): exp<1
// gave most torque in the first third of pedal travel — every W
// tap was a launch. Exps raised toward/just past 1 so part
// throttle meters torque; full-W steady state bit-identical.
// Truck/lorry keep a diesel-early bias (<1) but less extreme.
const PEDAL_EXP: Record<VehicleId, number> =
  { pickup: 1.0, cycle: .35, tractor: .88, scooter: 1.12, auto: .90, truck: .84,
    sedan: 1.06, lorry: .86, bike: .96, bus: .78, ptruck: .80, thar: .88, rpickup: 1.02, willys: .86, ttruck: .76 }; /* Drive177C throttle identity; pickup/truck/cycle kept, full-W bit-identical */
// Drive79 laneM first-gear bite (hand-merged with laneA: A keeps pedal
// shape, M keeps launch gain/flare; combined peak re-pinned in tests).
export const LAUNCH_BITE: Record<VehicleId,
  { gain: number; biteFrac: number }> = {
  // Drive86 lane-driving: biteFrac +.04-.06 (tractor kept) —
  // rpmFrac@.5s was .31-.40, gear1 sounded basic for its whole
  // 2-4s (Ratin 20:47); revs now flare nearer the bite point.
  // Fast-car gain trimmed (pickup .08->.02, sedan .14->.08,
  // bike .12->.06, thar/rpickup .10->.04): peak accel was the
  // drastic part; gearAccel[0] itself is johad-matrix-pinned
  // (sedan -5% bogged, thar -5% escaped — both wrong).
  // Drive90: fast-car gain trimmed further (peak was the drastic
  // part), auto/bus/lorry/ptruck gain up (gear1 3-4s class);
  // bite shape below carries early torque for all.
  pickup: { gain: 0, biteFrac: .50 }, cycle: { gain: 0, biteFrac: 0 },
  tractor: { gain: .18, biteFrac: .52 }, scooter: { gain: .16, biteFrac: .53 },
  auto: { gain: 0, biteFrac: .55 } /* Drive91-gear1 gearAccel up, bite down: tip-in slew-bound unchanged, peak later/sustained */, truck: { gain: .10, biteFrac: .54 },
  sedan: { gain: .03, biteFrac: .52 }, lorry: { gain: .21, biteFrac: .53 },
  bike: { gain: .02, biteFrac: .48 },
  bus: { gain: .015, biteFrac: .55 } /* Drive91-gear1 as auto */, ptruck: { gain: .16, biteFrac: .54 },
  thar: { gain: .01, biteFrac: .50 }, rpickup: { gain: .01, biteFrac: .50 },
  willys: { gain: .08, biteFrac: .52 }, ttruck: { gain: .14, biteFrac: .54 },
};
// Drive21 per-vehicle off-road identity: drag scales roll-dependent
// resistance, mu factor roll-gated -> tarmac bit-identical.
const OFFROAD: Record<VehicleId, { drag: number; mu: number }> = {
  tractor: { drag: .55, mu: 1.35 },
  // Drive72 lane09 (Ratin: offroad really slow): the workhorse pickup
  // paid full car-calibrated scrub (drag 1) while truck/lorry/tractor
  // got .82/.72/.55 — grass top 60.9 vs tarmac 157, accel@60 ~0.
  // Pickup .95/mu1.04 (big tyres, low gearing); small-wheel gaadis
  // keep a real penalty but not a wall (auto 1.25->1.04, scooter
  // 1.35->1.22, sedan 1.15->1.05, bike 1.30->1.18). Truck/lorry/
  // tractor/cycle unchanged (farm-entry + canal gates calibrated).
  pickup: { drag: .95, mu: 1.04 },
  truck:   { drag: .82, mu: 1.06 }, // Drive68 lane05 was drag1.1/mu.95: crop field bogged (0-30 8.45s, top 38.8) — a diesel truck entering a farm must pull through: now 0-30 5.77s, top 48.3, still well under grass/tarmac
  auto:   { drag: .98, mu: 1.02 }, // Drive90: grass 0-40 was 22.9s (probe surf); Drive79: offroad must not crawl
  scooter: { drag: 1.16, mu: .94 }, cycle:  { drag: .75, mu: .95 },
  sedan: { drag: 1.01, mu: .95 }, lorry: { drag: .90, /* laneI stronger box */ mu: 1.06 }, bike: { drag: 1.15, mu: .94 }, // Drive69 lorry was drag1.05/mu.96: crop field bogged under 30kmh — mini-truck must enter farm like truck (Drive68)
  bus: { drag: .90, mu: 1.00 }, ptruck: { drag: .86, mu: 1.04 }, // Drive91 field crawl (bus/ptruck field top ~30/37, 0-40 never); Drive90 bus grass pace
  thar: { drag: .72, mu: 1.18 }, rpickup: { drag: .92, mu: 1.05 }, // Drive79: bus bogs offroad, thar is the offroader
  willys: { drag: .74, mu: 1.16 }, ttruck: { drag: .88, mu: 1.10 }, // Drive95 jeep offroader / laden truck
};
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
// Drive126 DRIFT-SUSTAIN (GAPS blocker4): into/neutral W+A+Space
// bogs 3-11kmh by design (hbHoldDecay), but full counter-hold —
// the GTA technique that should sustain the donut — also bled
// through the village band (Drive93 full-counter tax boost +
// .75 scrub, no floor), so NO technique held speed and nothing
// taught counter-steer. Sustain cap: entry-relative, class-capped,
// reachable from village entries and surfaced via driftState/HUD.
// Counter-hold tax/scrub grade to zero at the cap (below), so
// speed settles AT the cap instead of bogging; into/neutral
// decay (Drive97 pins) is untouched. 0 = no sustain (cycle/
// tractor driftGain<.25, or entry too slow to latch honestly).
export function driftSustainKmh(id: VehicleId, entryKmh: number): number {
  const s = SPECS[id];
  if (s.driftGain < .25 || !(entryKmh >= 14)) return 0;
  // Round to 0.1: cap is an authored band/HUD number, and
  // .72*30 = 21.5999... in float, not the pinned 21.6.
  return Math.round((s.lean ? clamp(.72 * entryKmh, 14, 24)
    : KERB_KG[id] >= 4000 ? clamp(.68 * entryKmh, 15, 26)
    : clamp(.72 * entryKmh, 16, 32)) * 10) / 10;
}
// Drive25 w04 P2: torque curve vs in-gear frac. Was (.92+.18*frac):
// accel rose 20% to redline, no peak, top gears fantasy-strong.
// Petrol pickup peaks ~45% of gear top, diesels ~35%, both sag to
// redline so the upshift feels earned. Scooter/cycle shape lives in
// cvtTaper/effort ODE: curve == 1 (scooter gearAccel pre-scaled).
const torqueCurve = (id: VehicleId, frac: number) => {
  const f = clamp(Math.min(1, frac), 0, 1);
  // Drive79 laneA: peaks flattened (petrol 1.18->1.10, diesel
  // 1.18->1.10, auto/lorry 1.16->1.08, tractor 1.16->1.10) and
  // ends raised — the old mid-gear surge (+18% over launch) read
  // as a second shove after every shift. Mean torque ~-3%.
  return id === 'bike' ? .875 + .215 * Math.sin(Math.PI * f ** .75) /* Drive93: flatten tried .90/.17 and .885/.19, both broke steering-margin bike@64 (outMax 3.4/3.1>3.0) — bike curve kept, pin named in REPORT */
    : id === 'pickup' ? .945 + .112 * Math.sin(Math.PI * f ** .75) /* Drive177B reference kept bit-identical (Drive93 flatten2) */
    : id === 'sedan' ? .953 + .10 * Math.sin(Math.PI * f ** .85) /* Drive177B petrol peak later, rev to earn shift; base mean-preserving vs Drive172 .93 (measured -2.3% mean, 0-60 +0.14) */
    : id === 'thar' ? .96 + .09 * Math.sin(Math.PI * f ** .85) /* Drive177B diesel fat-early, sag to redline; base mean-preserving vs Drive172 .97 */
    : id === 'rpickup' ? .95 + .105 * Math.sin(Math.PI * f ** .80) /* Drive177B */
    : id === 'willys' ? .967 + .08 * Math.sin(Math.PI * f ** .90) /* Drive177B flat old carb, no surge */
    // Drive27 w03 tractor diesel: torque backup — peak same 1.16 but
    // earlier (~40% of gear top) and fatter at both ends (.92 vs .86
    // at launch/redline), so a climb that drags rpm down gains pull
    // instead of falling off a cliff. Upshift landings ~unchanged
    // (1->2 .63: 1.11 vs 1.12; 3->4 .77: 1.05 vs 1.05).
    : id === 'tractor' ? .985 + .07 * Math.sin(Math.PI * f ** .75) /* Drive93 flatten2 */
    // Drive59 w02 truck diesel: fatter at launch (.90 vs .86) and
    // peak earlier (~38% of gear top) — torque backup off the line
    // and out of the canal, sagging to .90 at redline so the manual
    // upshift is earned. Auto keeps the shared curve bit-identical.
    : id === 'truck' ? .98 + .098 * Math.sin(Math.PI * f ** .85) /* Drive177B truck kept bit-identical (Drive93 flatten2, drive68Truck pin) */
    : id === 'bus' ? .999 + .07 * Math.sin(Math.PI * f ** .90) /* Drive177B flattest, governor diesel */
    : id === 'ptruck' ? .989 + .085 * Math.sin(Math.PI * f ** .87) /* Drive177B */
    : id === 'ttruck' ? .995 + .075 * Math.sin(Math.PI * f ** .90) /* Drive177B */
    : id === 'auto' ? .96 + .07 * Math.sin(Math.PI * f ** .90) + .10 * f * (1 - f) /* Drive94 auto-only mid-gear torque: .955+.10sin -> .96+.07sin+.10f(1-f) (launch/peak/redline ~kept, mid fatter; g1 3.43->3.42 0-40 8.65->8.62 crop0-30 13.8->13.6, a.3/peak unchanged). Stronger variants measured+rejected: gearAccel up broke peak1.85/a.3/crop-top; +.03f broke auto24 hunt + drift bleed; auto torque is pin-boxed, see drive94 REPORT */
    : id === 'lorry'
      ? .955 + .10 * Math.sin(Math.PI * f ** .90) /* Drive93 flatten2 */
      : 1;
};
/** Drive69 lane09 rev-limiter chop rate (Hz) per gaadi. The
 * burnout flare (Drive65) and a top-gear redline hold (tractor
 * governor at its 34 km/h cap, sedan near 132) sat at a flat rpm
 * drone — comment in step() said "No limiter bounce yet". Real
 * limiters cut fuel/spark in pulses: diesels govern slow and
 * shallow, petrol/bike chop fast and deep. Cycle/scooter (CVT)
 * have no stepped limiter here. Pure table, gated in step(). */
export const LIMITER_HZ: Record<VehicleId, number> = {
  pickup: 10, cycle: 0, tractor: 5.5, scooter: 0, auto: 8,
  truck: 6, sedan: 10, lorry: 6.5, bike: 13,
  bus: 5.5, ptruck: 5.5, thar: 9, rpickup: 9.5, willys: 7, ttruck: 5.5,
};
const smooth01 = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t);
};
// Pacejka-lite: peaks ~7-9deg, falls to sin(C*pi/2) asymptote.
const tyreCurve = (alpha: number, B: number, C: number) => {
  const x = B * alpha; // E=-1.5: peak ~9deg without fantasy stiffness
  return Math.sin(C * Math.atan(x + 1.5 * (x - Math.atan(x))));
};

/** Drive72 lane02 Ackermann geometry: inner/outer front-wheel
 * angles (deg, + = left turn) for bicycle delta (deg). Bicycle
 * core keeps delta as the mean; this is the true per-wheel split
 * (cot(outer)-cot(inner) = track/wheelbase) for the visual wheels
 * and any per-wheel consumer. track 0 (leaners) = delta/delta. */
export const ackermannDeg = (spec: Spec, deltaDeg: number):
    { left: number; right: number } => {
  if (!isFinite(deltaDeg) || Math.abs(deltaDeg) < 1e-6 || spec.track <= 0)
    return { left: deltaDeg || 0, right: deltaDeg || 0 };
  const R = spec.wheelbase / Math.tan(deltaDeg * Math.PI / 180);
  const inner = Math.atan(spec.wheelbase
    / (Math.abs(R) - spec.track / 2)) * 180 / Math.PI;
  const outer = Math.atan(spec.wheelbase
    / (Math.abs(R) + spec.track / 2)) * 180 / Math.PI;
  return deltaDeg > 0 ? { left: inner, right: outer }
    : { left: -outer, right: -inner };
};

export interface Input { throttle: number; steer: number; brake: boolean; handbrake: boolean;
  // DRIVE15 analog brake pedal travel 0..1 (gamepad trigger / touch
  // slider). Optional + backward compatible: absent = legacy binary
  // (brake boolean = Shift emergency tier, throttle<0 = S tier, both
  // full depth; |throttle|<1 while rolling = analog S depth). When
  // present it is authoritative depth: >0 brakes even without the
  // boolean (S tier, or Shift tier if brake is also true), 0 = no
  // service brake. Keyboard S depth grading is internal (tap duty).
  brakeDepth?: number;
  // Drive58 w04 GTA burnout: W+S held together (main maps both
  // keys to throttle=1 + burnout). Front brakes hold the car,
  // rear tyres spin; A/D then rotates it around the front axle
  // (donut), releasing S launches. Ignored on cycle; at road
  // speed it resolves to plain S braking until crawl (below).
  burnout?: boolean }
export interface Readout {
  yawDeg: number; kmh: number; latG: number; lean: number; wheelDeg: number;
  gear: number; rpm: number; rpmFrac: number; shifting: boolean;
  accel: number; // longitudinal m/s^2 this step (suspension pitch forcing)
  // Drive10 additive (optional so main.ts readout literal still types):
  slipAngleDeg?: number; lateralSlip?: number; yawRate?: number;
  velAngle?: number;   wheelSlip?: number[]; steerDeg?: number; brakePedal?: number; absPulse?: number;
  // Drive28 B28: steering deflection readouts (deg, + = left) so
  // rut kickback / caster alignment are trace- and HUD-visible
  // instead of hiding inside steerDeg.
  kickDeg?: number; alignDeg?: number;
  // Drive51 w04: ESC intervention magnitude (m/s2 scrub incl.
  // torque cut, 0 = inactive) so HUD/audio can show the lamp
  // instead of the car braking invisibly (brakePedal stays 0).
  escScrub?: number;
  // Drive58 w04 burnout intensity 0..1 + rear tyre surface
  // speed m/s while spinning (marks/smoke/screech/wheel visual).
  burnout?: number; wheelSpin?: number;
  // Drive69 lane09: rev-limiter cut phase live this step (burnout
  // flare / top-gear redline hold) so HUD/audio can flash/chop in
  // sync with the rpm bounce instead of guessing from rpmFrac.
  limiter?: boolean;
  // Drive72 lane02 Ackermann inner/outer front-wheel angles (deg).
  wheelDegL?: number; wheelDegR?: number;
  // Drive184 slice1 shadow (present only when PHYSICS_V2) FL FR RL RR
  kappa?: number[]; omega?: number[];
  fxWheel?: number[]; fzNorm?: number[]; physicsV2?: boolean;
}

export class Vehicle {
  spec: Spec; id: VehicleId;
  x = 0; z = 0; heading = 0; speed = 0; steer = 0; slip = 0;
  slideX = 0; slideZ = 0; // world-space knock velocity from collisions (Drive6), tyre grip eats it
  cadence = 0; wobble = 0; loaded = false; private tapAge = 9; private brakeHold = false; private driveFilt = 0; // Drive22 cycle launch jerk
  loadKg = 0; // Drive28 B31: graded cargo/parcel mass, setLoadKg()
  /** Mass-graded load (Drive28 B31). Clamps 0..800kg, keeps the
   *  legacy `loaded` gate boolean in sync (any parcel counts for
   *  feather-hold etc.; the graded factors below decide how much
   *  it actually costs). Survives switch(): the parcel is on the
   *  hero, ratio recomputes against the new vehicle's kerb. */
  setLoadKg(kg: number) {
    this.loadKg = clamp(isFinite(kg) ? kg : 0, 0, 800);
    this.loaded = this.loadKg > 0;
    return this.loadKg;
  }
  /** loadKg/kerbKg; legacy loaded=true with no mass = reference. */
  get loadRatio() {
    return this.loadKg > 0 ? this.loadKg / KERB_KG[this.id]
      : this.loaded ? LOAD_REF_RATIO : 0;
  }
  // Drive cut: ~1/(1+1.25r) at launch (mass + rotating inertia),
  // only 8% of the cut tapers away by 75km/h — the old boolean
  // taper (.78 -> .92) let a loaded pickup settle just 2.1km/h
  // under the cap-bound empty top (157.3 vs 159.4); graded load
  // must still cost top speed (L5: >=5km/h at 400kg). Empty
  // (r=0) is exactly 1: unloaded traces bit-identical.
  private loadDrive(kmh: number) {
    const r = Math.min(this.loadRatio, .9);
    return 1 / (1 + 1.25 * r * (1 - .08 * smooth01(45, 75, kmh)));
  }
  // Tyre load sensitivity: mu falls to the old .88 at the
  // reference ratio and saturates there (patch model already
  // carries per-tyre load transfer; this is the cargo term).
  private loadMu() { return 1 - .12 * Math.min(1, this.loadRatio / LOAD_REF_RATIO); }
  // Brake heat: payload is pure extra kinetic energy.
  private loadHeat() { return 1 + .15 * Math.min(1.5, this.loadRatio / LOAD_REF_RATIO); }
  pedal = 0; // filtered throttle 0..1 (drive3): binary W must not step accel
  private driveSlew = 0; // Drive79 laneA torque slew state (m/s2)
  avgPedal = 0; // slow EMA (tau 2s): binary-W feathering counts as part throttle for upshifts
  mapPedal = 0; // Drive25 w04 P3: faster EMA (tau 1.2s) for upshift map ONLY; feather/kick discrimination keeps avgPedal
  gear = 1; rpm: number; shiftT = 0; shifts = 0;
  private lastTap = -Infinity; private revDelay = 0; private leanState = 0; private steerPrev = 0;
  private bikeTurnT = 9; private bikeSteerInPrev = 0; // Drive78 lane02 turn-in age
  private driftDir = 0;
  private catchT = 0; private catchK = 0; private catchDir = 0; // Drive21 catch, Drive22 closed-loop
  // DRIVE15 shaped brake pedal: brakePedal is pedal travel 0..1
  // driven by a critically-damped spring toward the demanded depth
  // (fast apply, slower release — see stepOnce). brakeTap* is the
  // keyboard-S duty estimator (duty = depth, like steer taps).
  brakePedal = 0; private brakePedalVel = 0;
  private brakeService = false; // Drive21: pedal charged by forward service braking
  absPulse = 0; // Drive21 ABS judder readout -1..1
  // DRIVE19 (W6) brake thermal state: brakeHeat is a normalised
  // disc/drum temperature proxy (0 cold, ~.33 after one pickup
  // 100-0, fade from .40), brakeFade 0..1 the resulting pad-mu
  // loss. Public so HUD/audio can warn (long pedal, smell) before
  // distances grow. Before this, 10x 100-0 stops were identical
  // to the metre — a loaded pickup on drums/discs fades 10-25%
  // over a repeated-stop cycle and far worse dragging a descent.
  brakeHeat = 0; brakeFade = 0;
  // DRIVE37 X08 (T1 brake-fade spec): brakeFade is fade01 0..1,
  // biting only above heat .55 (one cold 100-0 ends ~.38, zero
  // bite; ~3 back-to-back stops cross into fade). Distance growth
  // is BOUNDED per class (maxFade): pre-X08 fade was unbounded —
  // heat .83 stopped +39%, full fade 90.9m vs 49.0 cold (+85%),
  // so dragging a descent nearly doubled stopping distance with
  // no cap. Cycle/scooter/auto do not fade in v1 (unevidenced
  // brake laws; their heat stays 0). brakeWarn01 rises heat
  // .40->.55 so HUD can warn BEFORE any bite (teachable verb:
  // ease off, cool rolling — parked cools >2x slower).
  brakeWarn01 = 0;
  get brakeMaxFade() { return { pickup: .12, truck: .18,
    tractor: .08, scooter: .10, auto: .08, cycle: .06, /* Drive126: bounded fade for small brakes (was none) */
    sedan: .12, lorry: .16, bike: .10, bus: .20, ptruck: .20, thar: .12, rpickup: .12, willys: .14, ttruck: .20 }[this.id]; }
  private brakeTapDown = false; private brakeOnT = 0; private brakeOffT = 0;
  private brakeLastOn = 0; private brakeLastOff = 0; private brakeDuty = 0;
  private betaPrev = 0; private betaRateF = 0; // DRIVE14 transient beta-rate damping state
  private capState = 1; // DRIVE12 counter-cap fade (no wheel jump on catch)
  // --- Drive10 dynamic bicycle state ---
  vy = 0;        // body-frame lateral velocity m/s, + = sliding left
  yawRate = 0;   // rad/s, + = heading increasing (left turn forward)
  wheelSlip = [0, 0, 0, 0]; // per-tyre combined slip 0..1, FL FR RL RR
  // DRIVE17: per-tyre TRUE slip for screech/skid gating. wheelSlip is
  // friction-ellipse utilisation: full-lock grip-limit cornering
  // saturates it (.94-.99 pickup 50-80kmh) at only ~4deg slip angle,
  // so utilisation alone howled/painted in normal corners. Alpha past
  // the tyre-curve peak (~7-9deg) or longitudinal saturation is the
  // sliding that actually screeches/marks.
  wheelAlphaDeg = [0, 0, 0, 0]; // per-tyre slip angle, deg
  wheelLongSlip = [0, 0, 0, 0]; // per-tyre |fx|/capX, pre-ellipse
  wheelOmega = [0, 0, 0, 0]; wheelKappa = [0, 0, 0, 0];
  wheelFx = [0, 0, 0, 0]; wheelFzNorm = [1, 1, 1, 1];
  alphaFrontDeg = 0; alphaRearDeg = 0; // axle slip angles (audio/skid)
  steerAngleDeg = 0; // true front-wheel angle delta, deg (+ = left)
  // DRIVE18 caster/alignment deflection (rad, added to delta):
  // hands-off on split-mu the front wheels deflect under
  // aligning torque until the pull is cancelled and yaw settles
  // (see update at the asymMoment site). Zero on uniform
  // surfaces / while the driver steers or brakes.
  private alignDelta = 0;
  // Drive28 B28 rut kickback deflection (rad, added to delta):
  // fast tug toward a front-tyre rut/bund edge, distinct from the
  // slow hands-off caster settle above (which is gated off below
  // ~38km/h pickup, so a 30km/h rut previously kicked exactly 0).
  private kickDelta = 0;
  private kickHoldT = 0; private kickSign = 0; // washout (transient-only kick)
  rearGripFactor = 1; // 1 normal, ~0.50 full handbrake drift (pickup)
  burnout = 0; // Drive58 w04 W+S burnout intensity 0..1 (public: FX/HUD)
  private burnoutWant = false; private launchT = 0; // S-release launch window
  private limiterPhase = 0; private limiterOn = false; // Drive69 lane09
  private burnYaw = 0; // Drive63 lane12 smoothed donut yaw target (inertia)
  private kickVel = 0; // collision yaw shove, decays tau .45s
  surface = { grip: 1, roll: 0, bump: .12 }; // main SURF convention:
                 // grip multiplier, roll 0..1 rolling resistance,
                 // bump 0..1 roughness (tarmac 1/0/.12, field .6/1/1)
                 // Drive14: centre/mean surface; per-tyre truth in
                 // wheelSurfaces below when main feeds it.
  // Drive14 per-tyre surface (FL FR RL RR), null = centre-sample
  // setSurface() for all four (pre-Drive14 behaviour, bit-exact).
  wheelSurfaces: { grip: number; roll: number; bump: number }[] | null = null;
  private wheelLoadsIn: number[] | null = null; // setWheelLoads()
  private axPrev = 0; private ayPrev = 0; // filtered accel: load transfer
  private syncedSlip = 0; private syncedSlideX = 0; private syncedSlideZ = 0;
  private shiftCut = false;
  grade = 0; // road gradient rise/run along heading, set by main (bridges/banks)
  loadScale = 1; // drive8: main may set from suspension load (1 = static);
                 // multiplies tyre grip, brake and drive force
  // Drive32 w10 water/mud external channels (main stepWaterStall):
  // extDriveScale = open-diff cap from per-tyre mud sinkage (1 dry,
  // ~.5 one rear buried in clay); extYawAccel = sunk-side suction
  // yaw moment rad/s^2 (0 dry/symmetric). Defaults are exact
  // identities (*1 / +0) so every dry trace is bit-identical.
  extDriveScale = 1; extYawAccel = 0;
  axleLoadF = 1; axleLoadR = 1; // drive9: main sets from suspension axle
                 // loads (clamped .55..1.45); grip~front, brake~mean,
                 // drive~rear, all damped (.7+.3*load) in step()
  private shiftTorqueFloor = 0; // kickdown keeps some torque (converter)
  private overspeedCap = 0; private overspeedSlow = false; // switch/impact excess bleeding off, m/s
  private simT = 0; private kickT = 0; private lastShiftT = -9;
  private kickArmed = true; // one kickdown per floor-it; re-arms on sustained lift
  private holdKickDone = false; // Drive15 verifier: kick already used in this continuous hold
  // Drive14 bog trap: sustained full-throttle speed decay in a gear
  // whose lower neighbour could pull (loose surface / grade / load
  // pushed the car over an upshift it cannot hold) -> bog downshift
  // + upshift hold (hysteresis) in the recovered gear.
  private bogT = 0; private bogAccel = 0; private bogPrevSpeed = 0;
  private bogHoldGear = 0; private bogHoldRoll = 0;
  private bogHoldGrade = 0; // Drive27 w03: grade at bog downshift (tractor crest clear)
  private loadT = 0; // DRIVE18 part-throttle load-downshift timer
  // DRIVE19 load-hold: gear recovered by a load downshift is held
  // against part-throttle re-upshift while the load context lasts
  // (grade/roll at the downshift); without it the box hunted
  // 3<->2 every ~12.5s forever (auto thr.55 6% grade, 22 shifts
  // in 180s) — predNextAccel at the re-upshift was only -0.08,
  // inside the Drive18 -.15 inhibit. Clears on lift, grade/roll
  // easing, predNextAccel clearly positive (next gear pulls), or
  // speed past 1.08x the held top (descent). A redline exemption
  // at .985 of top reopened the hunt: 2nd hit 35.5/36 with pred
  // still negative, upshifted, and cycled 3<->2 (4 shifts/90s).
  private loadHoldGear = 0; private loadHoldGrade = 0;
  private loadHoldRoll = 0;
  // Drive12 gearbox-as-system: feather burst history (ended W-burst
  // durations + end times), lift timer for re-arm, floor-time snapshot
  // for kickdown validity, last kickdown time for upshift inhibit.
  private burstDurs: number[] = []; private burstEnds: number[] = [];
  private burstGears: number[] = []; private burstGear = 1;
  // Drive13: burst start/end road speed (kmh) for speed-overshoot /
  // predicted-burst-end discrimination, + converter-unlock boost.
  private burstStartKmh: number[] = []; private burstEndKmh: number[] = [];
  private convBoost = 1; private offT = 0; private snapOffT = 0;
  private burstStartT = -1; private liftT = 0; private lastKickT = -9;
  // Drive51 w06: true-lift timer (throttle <= .08) for bog/load-hold
  // clears. liftT above counts any throttle < .5 (kick re-arm
  // semantics: part throttle = not flooring it), so reusing it for
  // the holds cleared loadHold the step after a load downshift at
  // constant part throttle (liftT already >> 1.2s) — pickup thr.4
  // on 6% hunted 3<->4 every ~2.3s at pinned 32kmh, 13 shifts/20s,
  // exactly the cycle DRIVE19 load-hold exists to stop.
  private trueLiftT = 0;
  private kickSnapKmh = 0; private kickSnapGear = 1;
  private snapAvgPedal = 0; // Drive15: avgPedal at floor-time (surge-cap context)
  // Drive14 kickdown: shiftDur for driveA blending across the kick
  // window; fast-gate feather-kick suppression (see kickDue below).
  private shiftDur = 0; private pendingKickT = -9;
  private fastInhibited = false; private inhibitKmh = 0;
  private featherHoldGear = 0; // Drive15: gear held after a feather kick
  private featherHoldSticky = false; // Drive16: kick at avgPedal>=.9 = higher gear proven unsustainable
  private burstInterval = 9; // s between recent burst ends (duty ~0.5)
  private liftUpshifts = 0; // drive9: at most one lift-off upshift
  private brakeT = 0;       // drive9: continuous braking time (downshift lockout)
  private steerCommit = 0;  // drive12: signed tap-duty estimate (on/(on+off))
  private tapSign = 0; private tapDown = false; // keyboard tap state machine
  private tapOnT = 0; private tapOffT = 0;
  private lastOn = 0; private lastOff = 0; private tapStale = false;
  private tapInherited = false; // this press inherited commit magnitude
  private tapRhythmic = false; // integrator: press continues a tap rhythm
                                // (counter flip / stale restart), drive13
  private torqueScale = 1; private boostT = 0; private wasShifting = false;
  private revArmed = false; private shiftFromGear = 1;
  // Drive14 upshift feel + low-speed: throttle at upshift (floor/
  // duration/ramp scale with it), idle-creep latch (arms on first
  // throttle so a parked vehicle stays parked, then brake-release
  // creep like a real converter auto).
  private shiftThr = 0; private shiftIsUp = false;
  private creepArmed = false;
  private steerReleaseT = 1; // s since steer key released (pulse-bridge grace)
  private hbRamp = 0; // handbrake ramp-in (drive5: straight-line step)
  // DRIVE19 tap tail: hbHoldT = s Space held this press; on release
  // of a short press hbTailT/hbTailTarget carry a duration-graded
  // beta target so a tap rotates proportionally (see assist site).
  private hbHoldT = 0; private hbTailT = 0; private hbTailTarget = 0;
  private hbEntryKmh = 0; // Drive89: speed when Space was pressed
  private hbHoldDecay = 0; // Drive97: long-hold into/neutral decay 0..1, set below
  private hbTailDir = 0; private hbWas = false;
  private revForce = 0; // DRIVE16 filtered reverse drive force (was raw step)
  private creepRamp = 0; // DRIVE16 creep torque ramp (brake-release jerk)
  private revDwellDone = false; // DRIVE16 one engage dwell per S press
  private revTapT = 0; // DRIVE17 s of live reverse-tap intent (creep suppression)
  private revEngageDur = .07; // DRIVE18 engagement-ramp duration for revDelay
  private sBrakeLatch = false; // DRIVE18 S braking latched to standstill
  private revMoved = false; // DRIVE18 actually rolled back under R intent
  private engBrakeFilt = 0; // DRIVE18 filtered engine-brake blend in brakeDemand
  private engFilt = 0; // DRIVE19 coast-downshift engine-brake bite ramp
  private engPrevGear = 1; private engRampT = 0;
  constructor(id: VehicleId = 'pickup') {
    this.id = id; this.spec = SPECS[id]; this.rpm = this.spec.idleRpm;
  }
  /** Collision impulse (Drive6): decompose into forward speed change +
   *  lateral slide the tyres then bite against. No instant stop: the
   *  momentum math in collision.ts decides how much speed survives. */
  applyImpact(dvx: number, dvz: number, yawKick: number) {
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    const lx = fz, lz = -fx; // left vector
    this.speed += dvx * fx + dvz * fz;   // vx
    this.vy += dvx * lx + dvz * lz;      // lateral: tyres bite it back
    // Drive22: impact launch/bounce must not be eaten by maxKmh/
    // revKmh clamp next substep (cycle rear-ended 53->32 in one
    // step, scooter head-on bounce -49.5->-3 = dead stop). Bleed
    // linearly at drag pace; extend-only so scrape/push repeats
    // cannot reset a decaying launch cap downward.
    if (this.speed > this.spec.maxKmh / 3.6 || this.speed < -this.spec.revKmh / 3.6) {
      if (Math.sign(this.overspeedCap) !== Math.sign(this.speed)
          || Math.abs(this.speed) > Math.abs(this.overspeedCap)) {
        this.overspeedCap = this.speed; this.overspeedSlow = true;
      }
    }
    // Yaw kick enters yawRate state; tyre yaw damping eats it in
    // ~0.4s (integral ~8deg for a .35 kick), no spin-out.
    this.yawRate = clamp(this.yawRate + yawKick * .35, -.8, .8);
    this.kickVel = clamp(this.kickVel + yawKick, -.85, .85); // Drive22 offset-hit spin
    this.syncLegacy();
  }
  /** Body slip angle beta in DEGREES, legacy sign: + = nose left of
   *  travel (left drift +), = -atan2(vy, |vx|) in deg. */
  get slipAngle() {
    return -Math.atan2(this.vy, Math.max(Math.abs(this.speed), .001)) * 180 / Math.PI;
  }
  /** Drive25 (w02 2a): drift state for feedback (HUD/camera/audio/smoke).
   *  dir: latched slide direction (0 = grip); catchK: 0..1 catch
   *  authority; rear: rear grip factor 0..1 (bite progress). */
  get driftState() {
    // Drive126: caps surfaced, not just enforced — sustain cap
    // (kmh the counter-hold settles at), beta wall (deg, DRIFT
    // wallHi), yaw cap (deg/s, same rCap law as the yaw ceiling
    // below), decay01 (into/neutral bog progress) and entry kmh.
    // HUD chip + driftTeach prompt read these; tests pin bands.
    const vx = Math.abs(this.speed);
    const rCap = (this.steer * this.driftDir > .3 && vx < 9
        ? .86 + .14 * smooth01(9, 5, vx)
        : clamp(6.4 / Math.max(vx, 5), .88, .98))
      * Math.pow(2.9 / this.spec.wheelbase, .3);
    return { dir: this.driftDir, catchK: this.catchK,
             rear: this.rearGripFactor,
             sustainKmh: driftSustainKmh(this.id, this.hbEntryKmh),
             betaWallDeg: DRIFT[this.id].wallHi * 57.2958,
             yawCapDegS: rCap * 57.2958,
             decay01: this.hbHoldDecay, entryKmh: this.hbEntryKmh };
  }
  /** Lateral slip velocity m/s, + = sliding left (left drift < 0). */
  get lateralSlip() { return this.vy; }
  /** World velocity heading rad, same convention as heading
   *  (atan2(vx, vz)); = heading - slipAngle in rad while moving. */
  get velAngle() {
    const v = this.velocity();
    return Math.hypot(v.vx, v.vz) < .05 ? this.heading : Math.atan2(v.vx, v.vz);
  }
  /** Surface from main: grip multiplier (1 tarmac, .6 field), roll
   *  0..1 rolling resistance, bump 0..1 roughness. Centre-sample:
   *  clears any per-tyre surfaces (all four tyres = this surface). */
  setSurface(grip: number, roll: number, bump = 0) {
    this.surface = { grip: clamp(isFinite(grip) ? grip : 1, .15, 1.3),
      roll: clamp(isFinite(roll) ? roll : 0, 0, 1.5),
      bump: clamp(isFinite(bump) ? bump : 0, 0, 1.5) };
    this.wheelSurfaces = null;
  }
  /** Drive14 per-tyre surface truth: [grip, roll, bump] at FL FR
   *  RL RR, sampled by main at each tyre's contact patch (spec
   *  axleF/axleR/track offsets). Straddling a road edge now grips,
   *  drags and brakes per wheel: the loose side ploughs (yaw pull
   *  toward it coasting/driving), split-mu braking yaws toward the
   *  grippy side, and cornering capacity follows the loaded
   *  outside tyres' actual surface. `surface` keeps the mean for
   *  aggregate readers. Null/short input clears to centre-sample.
   *  All four equal = numerically identical to setSurface() (the
   *  step takes a uniform shortcut, no mean-of-equals rounding). */
  setWheelSurfaces(wheels: readonly (readonly [number, number, number])[]
      | null) {
    if (!wheels || wheels.length < 4) { this.wheelSurfaces = null; return; }
    this.wheelSurfaces = wheels.slice(0, 4).map(w => ({
      grip: clamp(isFinite(w[0]) ? w[0] : 1, .15, 1.3),
      roll: clamp(isFinite(w[1]) ? w[1] : 0, 0, 1.5),
      bump: clamp(isFinite(w[2]) ? w[2] : 0, 0, 1.5) }));
    const m = (f: (w: { grip: number; roll: number; bump: number }) => number) =>
      this.wheelSurfaces!.reduce((a, w) => a + f(w), 0) / 4;
    this.surface = { grip: m(w => w.grip), roll: m(w => w.roll),
      bump: m(w => w.bump) };
  }
  /** Per-wheel suspension loads (FL FR RL RR, 1 = static, 0 airborne)
   *  from Suspension pose; null clears back to axleLoadF/R. */
  setWheelLoads(loads: number[] | null) {
    this.wheelLoadsIn = loads && loads.length >= 4
      ? loads.slice(0, 4).map(l => clamp(isFinite(l) ? l : 1, 0, 2)) : null;
  }
  private ingestLegacy() {
    // main.ts writes speed/slip/slideX/Z directly (hijack, bail,
    // switch, dialogue). speed IS vx; slide/slip writes become vy.
    const lx = Math.cos(this.heading), lz = -Math.sin(this.heading);
    if (this.slideX !== this.syncedSlideX || this.slideZ !== this.syncedSlideZ)
      this.vy = this.slideX * lx + this.slideZ * lz;
    else if (this.slip !== this.syncedSlip)
      this.vy = -Math.tan(clamp(this.slip, -1.2, 1.2)) * Math.abs(this.speed);
  }
  private syncLegacy() {
    const lx = Math.cos(this.heading), lz = -Math.sin(this.heading);
    this.slip = -Math.atan2(this.vy, Math.max(Math.abs(this.speed), .001));
    if (Math.abs(this.speed) < .05 && Math.abs(this.vy) < .05) this.slip = 0;
    this.slideX = this.vy * lx; this.slideZ = this.vy * lz;
    this.syncedSlip = this.slip;
    this.syncedSlideX = this.slideX; this.syncedSlideZ = this.slideZ;
  }
  velocity() {
    this.ingestLegacy();
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    const lx = fz, lz = -fx;
    return { vx: fx * this.speed + lx * this.vy,
             vz: fz * this.speed + lz * this.vy };
  }
  switch(id: VehicleId) {
    this.id = id; this.spec = SPECS[id];
    this.steer = 0; this.cadence = 0; this.wobble = 0; this.tapAge = 9; this.brakeHold = false;
    this.vy = 0; this.yawRate = 0; this.rearGripFactor = 1; this.kickVel = 0;
    this.burnout = 0; this.burnoutWant = false; this.launchT = 0; this.burnYaw = 0;
    this.limiterPhase = 0; this.limiterOn = false; // Drive69 lane09
    this.wheelSlip = [0, 0, 0, 0]; this.wheelAlphaDeg = [0, 0, 0, 0];
    this.wheelLongSlip = [0, 0, 0, 0]; this.axPrev = 0; this.ayPrev = 0;
    { const rF = this.spec.wheelRF ?? this.spec.wheelR;
      this.wheelOmega = [this.speed / rF, this.speed / rF,
        this.speed / this.spec.wheelR, this.speed / this.spec.wheelR]; }
    this.wheelKappa = [0, 0, 0, 0]; this.wheelFx = [0, 0, 0, 0];
    this.wheelFzNorm = [1, 1, 1, 1];
    this.leanState = 0; this.steerPrev = 0; this.bikeTurnT = 9; this.bikeSteerInPrev = 0; this.driveSlew = 0; this.shiftT = 0; this.driftDir = 0; this.hbHoldT = 0; this.hbTailT = 0; this.hbWas = false; this.hbRamp = 0; this.capState = 1; this.betaPrev = 0; this.betaRateF = 0; this.pedal = 0; this.avgPedal = 0; this.mapPedal = 0; this.steerReleaseT = 1; this.alignDelta = 0; this.kickDelta = 0; this.kickHoldT = 0; this.kickSign = 0; this.catchT = 0; this.catchK = 0; this.catchDir = 0; this.lastTap = -Infinity;
    this.torqueScale = 1; this.boostT = 0; this.wasShifting = false; this.kickT = 0;
    this.shiftTorqueFloor = 0; this.loadScale = 1; this.creepArmed = false; this.shiftIsUp = false; this.revForce = 0; this.creepRamp = 0; this.revDwellDone = false; this.revTapT = 0;
    this.revDelay = 0; this.revEngageDur = .07; this.sBrakeLatch = false; this.revArmed = false; this.revMoved = false; this.engBrakeFilt = 0; this.engFilt = 0; this.engPrevGear = this.gear; this.engRampT = 0;
    this.axleLoadF = 1; this.axleLoadR = 1; this.extDriveScale = 1; this.extYawAccel = 0; this.kickArmed = true; this.holdKickDone = false;
    this.burstDurs = []; this.burstEnds = []; this.burstGears = []; this.burstStartT = -1;
    this.burstStartKmh = []; this.burstEndKmh = []; this.convBoost = 1;
    this.offT = 0; this.snapOffT = 0;
    this.liftT = 0; this.trueLiftT = 0; this.lastKickT = -9;
    this.bogT = 0; this.bogAccel = 0; this.bogPrevSpeed = this.speed;
    this.bogHoldGear = 0; this.bogHoldRoll = 0; this.bogHoldGrade = 0; this.loadT = 0;
    this.loadHoldGear = 0; this.loadHoldGrade = 0; this.loadHoldRoll = 0;
    this.shiftDur = 0; this.pendingKickT = -9;
    this.fastInhibited = false; this.inhibitKmh = 0; this.burstInterval = 9;
    this.featherHoldGear = 0; this.featherHoldSticky = false;
    this.liftUpshifts = 0; this.brakeT = 0; this.steerCommit = 0;
    this.brakePedal = 0; this.brakePedalVel = 0; this.brakeService = false; this.absPulse = 0;
    this.brakeHeat = 0; this.brakeFade = 0; this.brakeWarn01 = 0; // DRIVE19/X08 fresh vehicle, cold brakes
    this.brakeTapDown = false; this.brakeOnT = 0; this.brakeOffT = 0;
    this.brakeLastOn = 0; this.brakeLastOff = 0; this.brakeDuty = 0;
    this.tapSign = 0; this.tapDown = false;
    this.tapOnT = 0; this.tapOffT = 0; this.lastOn = 0; this.lastOff = 0;
    this.tapStale = false; this.tapInherited = false; this.tapRhythmic = false;
    this.syncLegacy();
    // Gear from road speed: switching at 60 used to reset to 1st and
    // shift-cut its way up with a torque spike (drive4 audit).
    const kmhSw = Math.abs(this.speed) * 3.6;
    this.gear = Math.max(1, this.spec.gearTops.findIndex(t => kmhSw < t * .92) + 1
      || this.spec.gearTops.length);
    this.rpm = this.spec.idleRpm;
    // Drive8: overspeed bleeds off over ~1s (engine braking/drag in a
    // slower vehicle), not an instant clamp 60->34 in one frame.
    this.overspeedCap = this.speed; this.overspeedSlow = false; // signed excess
  }
  /** Tap-W pedal (DRIVE16): cadence = pedalling effort 0..1.
   *  Each tap pulls effort toward a frequency target faster
   *  than it decays in stepOnce (tau 1.15s), so mean
   *  effort is a smooth, graded function of tap frequency — no
   *  dead band, no cliff. Before: target was 0 below 1.2Hz and the
   *  .25/s linear decay + .12 drive gate ate everything under
   *  ~1.75Hz (1.5Hz = 17.4kmh, 2Hz = 24.9, hold-W = 18 vs 31.9 tap
   *  sprint), and duty was irrelevant above 2Hz because cadence
   *  latched full drive between taps. DRIVE19 (W10 audit): hold-W
   *  had crept to a 26.4kmh equilibrium and 1Hz tapping (24.5) was
   *  SLOWER than holding — tap-W pedalling was pointless below
   *  ~1.7Hz, against the GTA spec (hold ~15, tap 28-32). Cruise
   *  effort .50->.23, pedal power 4.6e^1.12 -> 4.4e^1.28 with a
   *  steeper low-speed boost (launch kept), tap target
   *  .20+.28f -> .14+.30f. Measured 30s: hold 14.8, 1Hz 18.9,
   *  1.5Hz 22.7, 2Hz 25.9, 2.5Hz 28.7, 3Hz 30.2, 5Hz mash 27.0
   *  (wobble tax), steps <=4.1kmh, no cliff. */
  tap(now: number) {
    if (this.id !== 'cycle') return;
    // Drive32 v05: strokes against the brake/reverse bank nothing.
    if (this.brakeHold || this.speed < -.5) { this.lastTap = now; return; }
    this.tapAge = 0;
    const dt = now - this.lastTap;
    this.lastTap = now;
    if (!isFinite(dt) || dt > 1.2) { // Drive21: first stroke / pause (was 2.5, surge after coast)
      this.cadence = Math.max(this.cadence, .30); return;
    }
    const f = 1 / dt;
    // DRIVE17: target raised at low frequency, compressed at the
    // top (.16+.30f -> .20+.28f): uphill, speed is ~linear in
    // power (grade force constant) where flat speed goes as
    // P^1/3, so the same effort steps read 2x bigger in kmh on
    // a climb and 2->2.5Hz was a cliff there while flat was
    // graded. Low-frequency strokes now count for more, sprint
    // target barely moves (.91 -> .90 at 2.5Hz).
    const tgt = Math.min(.98, .14 + .30 * f);
    // Pull tau .38, faster than the 1.15s decay: with matched taus
    // mean effort settled at tgt/2 (decay toward 0/cruise between
    // taps is a second leak), compressing the whole freq range
    // into 12-17kmh. Faster pull => mean effort tracks tgt with
    // ripple shrinking as frequency rises.
    this.cadence += (tgt - this.cadence) * (1 - Math.exp(-dt / .38));
    if (f > 3.2) this.wobble = Math.min(1, this.wobble + (.20 + .10 * (f - 3.2)) * Math.min(1, dt * 4.5) * (1 + Math.min(this.loadRatio, 1))); // Drive22 mash tax; Drive28 B31 load amplifies; Drive32 v05 dt-scaled: near-simultaneous W+Up double-tap no longer saturates wobble in one stroke
  }
  step(dt: number, input: Input): Readout {
    // 120 Hz internal substeps: slip model is stiff near the limit;
    // frame dt (60Hz main, AUTO, 144Hz) must not change handling.
    this.ingestLegacy();
    const prevVx = this.speed;
    const n = Math.max(1, Math.ceil(dt / (1 / 120)));
    let r: Readout | null = null;
    for (let i = 0; i < n; i++) r = this.stepOnce(dt / n, input);
    const out = r as Readout;
    out.accel = dt > 0 ? (this.speed - prevVx) / dt : 0;
    return out;
  }
  private stepOnce(dt: number, input: Input): Readout {
    input = { ...input,
      steer: Math.max(-1, Math.min(1, input.steer || 0)),
      throttle: Math.max(-1, Math.min(1, input.throttle || 0)) };
    // Drive58 w04: burnout only engages at crawl. W+S at road
    // speed is S braking (GTA: you brake down, then it bites);
    // rolling backward fast, W is just the reverse brake. Cycle
    // has no driven-axle burnout: S wins outright.
    const hbBeatsBurnout = !!input.burnout && input.handbrake
      && this.id !== 'cycle'
      && (this.burnout > .01 || Math.abs(this.speed) < 1.2);
    // Drive125: S4b strip dropped — w08 lock: burnout survives Space held.
    if (input.burnout && (this.id === 'cycle' || this.speed > 4)) {
      input = { ...input, throttle: -1, burnout: false };
    } else if (input.burnout && this.speed < -1.5) {
      input = { ...input, burnout: false };
    }
    const s = this.spec;
    const prevSpeed = this.speed;

    // --- steering: speed-sensitive ramp. To lock: 0.13 s at village speed
    // rising to 0.42 s at top speed, so a tap at speed = partial lock
    // (GTA keyboard feel) instead of instant full yaw. Return to centre
    // and counter-steer are faster than turn-in. Analog/touch input below
    // full deflection is honoured proportionally.
    // Ramp by ABSOLUTE speed, return near-symmetric: the old stack
    // (slow ramp + fast return + steer^1.22 + yaw lag) made pulse
    // steering dead — 150ms on/off at 50km/h held R=116m, straight off
    // the R44.5m curve (auditor sim). Duty cycle must mean lock.
    const kmhAbs = Math.abs(this.speed) * 3.6;
    // DRIVE4: first-order lag toward the key. The ramp+grace+shaped-
    // return stack made pulse steering a cliff: same 50% duty gave
    // R=21m tapping at 100ms period vs R=41m at 1000ms (grace ate the
    // off-phase), duty 0.33->R95m vs 0.50->R32m @50. A lag makes mean
    // steer ~= duty at any tap frequency — duty means lock. Tau grows
    // with speed (tap at speed = partial lock), return/counter a
    // little faster so the wheel still centres in <0.25s.
    // Drive9: return-to-centre FASTER than turn-in (x0.62; drive8 x1.35
    // made a 100ms tap @50 swing 7deg, 87% of it after release, and
    // full-lock release yaw took 583ms to fall under 10%). Duty
    // steering survives because the steer curve exponent + radius
    // model keep mean curvature up (duty .33@50 R<=52, .5 R<=44 in
    // trace). Counter-steer (sign flip) stays fast so a slide can be
    // caught.
    // DRIVE12 keyboard shaping: edge-timing duty estimator replaces
    // the commit-EMA boost (audit item 11: duty .25 R39-47m by tap
    // period crossing road R44.5, ~17% mid-corner tightening as the
    // EMA built, duty .33 R33 vs analog .33 R45 @50 yet R67 vs R48
    // @66 from the commit speed-gate, 80% tap tail from commitAdd
    // persisting after key-up). Now binary taps are MEASURED:
    // duty = lastOn/(lastOn+lastOff) from completed key edges, and
    // while tapping the steer target IS that duty — bridged across
    // the off-phase — so duty d steers exactly like analog d at any
    // tap period, with no slow EMA to tighten mid-corner. First
    // press (no rhythm yet) and analog input pass through the lag
    // unchanged; holding past the expected on-time ramps the
    // target to full lock (intent to tighten); releasing after a
    // hold clears the estimate and the wheel centres fast, so a
    // single tap has no commit tail. Counter-steer / restart after
    // a missed bridge keeps the duty magnitude as provisional
    // target (no full-lock kick), re-measured from the next cycle.
    // Bridge = 1.05x last off-time (drive14: shorter bridge + decay tail, same stopping integral)
    // (cap .9s): continued tapping never dips, stopping decays
    // after ~one expected off-phase.
    // DRIVE14: commit = measured duty immediately (was .5 EMA
    // blend). The EMA lagged a duty CHANGE by ~2 tap cycles, so
    // a player adding lock mid-curve at 66km/h got half of it
    // for ~0.6s — adaptive tap-controller radial excursion
    // 5.1m @66 (200ms taps) vs 2.8m with exact duty, 9.1 -> 5.4
    // at 300ms taps. Steer tau still smooths cycle jitter.
    const rawSteer = input.steer;
    const binary = Math.abs(rawSteer) > .99;
    const keySign = binary ? Math.sign(rawSteer) : 0;
    let steerTgt = rawSteer;
    let bridgeDecay = false; // drive14: post-bridge release shaping
    if (!binary && rawSteer !== 0) { // analog: no tap state
      this.steerCommit = 0; this.tapSign = 0; this.tapDown = false;
      this.lastOn = 0; this.lastOff = 0; this.tapStale = false;
      this.tapInherited = false;
    } else if (keySign !== 0) {
      if (!this.tapDown || keySign !== this.tapSign) { // key-down edge
        this.tapRhythmic = keySign === this.tapSign && this.lastOn > 0 && this.tapOffT < 1.1;
        this.tapInherited = false;
        if (this.tapStale && this.steerCommit !== 0) {
          // Drive14: inherit only what release decay left — a restart
          // after a long pause is a fresh tap, not the old rhythm at
          // full magnitude (stale 50ms tap turned 4.87deg pre-drive13).
          const bridge = Math.min(.9, this.lastOff * 1.05 + .015);
          this.steerCommit = keySign * Math.abs(this.steerCommit)
            * Math.exp(-Math.max(0, this.tapOffT - bridge) / .06);
          this.tapStale = false; this.tapInherited = true;
        } else if (keySign === this.tapSign && this.steerCommit !== 0
            && this.lastOff > 0 && this.tapOffT < 1.1
            && this.tapOffT > Math.min(.9, this.lastOff * 1.05 + .015)) {
          // Drive14 missed bridge: one irregular long gap in a tap
          // rhythm used to collapse steer to ~0 (bridge expiry +
          // fast return tau) then halve the commit via duty measured
          // over the inflated off-phase. Inherit the decayed commit
          // as provisional instead; the next full cycle re-measures.
          // (Flooring at the duty blend was probed and rejected:
          // steer persisted after release, human-loop circle dev
          // @60 1.22->2.41m max.)
          const bridge = Math.min(.9, this.lastOff * 1.05 + .015);
          this.steerCommit *= Math.exp(-(this.tapOffT - bridge) / .06);
          this.tapInherited = true;
        } else if (keySign === this.tapSign && this.lastOn > 0
            && this.tapOffT > .02 && this.tapOffT < 1.1) {
          this.lastOff = this.tapOffT;
          const duty = this.lastOn / (this.lastOn + this.lastOff);
          this.steerCommit = keySign * duty; // DRIVE14 exact duty
        } else if (keySign !== this.tapSign) { // counter-steer
          this.tapInherited = this.steerCommit !== 0;
          this.steerCommit = this.steerCommit === 0 ? 0
            : keySign * Math.abs(this.steerCommit);
        }
        this.tapDown = true; this.tapSign = keySign;
        this.tapOnT = 0; this.tapOffT = 0;
      }
      this.tapOnT += dt;
      if (this.steerCommit !== 0
          && Math.sign(this.steerCommit) === keySign) {
        // DRIVE16: grace .04->.08, ramp 3.2->1.6/s — a human hold
        // that merely runs long vs the last tap was kicked toward
        // full lock; tightening intent still ramps, half as hard.
        const over = this.tapOnT - (this.lastOn + .04); // Drive23 tighten grace
        steerTgt = over <= 0 ? this.steerCommit
          : keySign * Math.min(1, Math.abs(this.steerCommit) + over * 1.6);
      } else steerTgt = keySign;
    } else { // key up
      if (this.tapDown) { // key-up edge
        this.tapDown = false;
        const wasHold = this.steerCommit !== 0
          && this.tapOnT > this.lastOn * 1.25 + .16;
        // DRIVE13 correction pulse: a press that inherited the
        // commit magnitude (counter flip / stale restart) and is
        // released within 130ms was a correction tap / single
        // tap, not a new rhythm — do not bridge the inherited
        // magnitude past release. Measured pre-fix: 33ms counter
        // tap after duty-.5 rhythm swung extra heading +6.85 ->
        // -1.38deg @50 (analog pulse: +2.80 -> +2.05, graded),
        // and a stale-restart 50ms tap turned 4.87deg vs 1.28deg
        // fresh.
        // Drive14: the 130ms clear/full-bridge cutoff was itself a
        // cliff — correction heading @50 went +0.69deg (100ms tap)
        // to -3.83deg (150ms). Grade it: bridged magnitude scales
        // with press duration (full only at >=450ms on-phase), so
        // counter-tap length maps monotonically to correction size
        // and a genuine opposite rhythm still establishes within
        // one measured cycle.
        const inheritScale = this.tapInherited
          ? Math.min(1, this.tapOnT / .45) : 1;
        const wasInherited = this.tapInherited;
        this.tapInherited = false;
        this.lastOn = this.tapOnT; this.tapOffT = 0;
        if (wasHold) {
          this.steerCommit = 0; this.lastOff = 0;
        }
        else if (wasInherited) {
          this.steerCommit *= inheritScale;
          if (Math.abs(this.steerCommit) < .02) {
            this.steerCommit = 0; this.lastOff = 0;
          }
        }
        else if (this.steerCommit !== 0 && this.lastOff > 0) {
          const duty = this.lastOn / (this.lastOn + this.lastOff);
          this.steerCommit = this.tapSign * duty; // DRIVE14 exact
        }
      }
      this.tapOffT += dt;
      if (this.steerCommit !== 0) {
        const bridge = Math.min(.9, this.lastOff * 1.05 + .015);
        if (this.tapOffT <= bridge) steerTgt = this.steerCommit;
        else {
          // Drive14 release shaping: bridge expiry dropped the
          // target straight to 0 and the fast return tau collapsed
          // steer .75->~0 within ~100ms of one irregular gap —
          // the car straightened mid-curve before the next tap.
          // Decay the bridged target (tau .06s) instead: stopping
          // tapping unwinds over ~0.25s, a late tap catches part of
          // the lock. Single taps (commit 0) keep the prompt tail.
          bridgeDecay = true;
          steerTgt = this.steerCommit
            * Math.exp(-(this.tapOffT - bridge) / .06);
          if (this.tapOffT > bridge + 1.2) {
            this.steerCommit = 0; this.tapSign = 0; this.tapStale = false;
            this.lastOn = 0; this.lastOff = 0;
          } else if (this.tapOffT > bridge + .35) this.tapStale = true;
        }
      } else steerTgt = 0;
    }
    // Return: fast after a short tap (prompt tail decay), slower
    // unwind after a sustained hold (rack unwinds, drift rotation
    // does not vanish the frame the key lifts).
    // DRIVE14: at curve speed the fast tap return (.28x) collapses
    // the wheel during the FIRST tap gap, before the duty
    // estimator has a rhythm to bridge: first-cycle mean steer
    // .24 vs duty .39 @66, a +2.1m radial entry offset vs analog
    // at the same lock that no later duty accuracy removes.
    // Return factor eases .28 -> .55 from 40 to 60km/h (village
    // tap tail unchanged; single 100ms tap @50 heading stays
    // under its 3.5deg gate), halving the entry deficit.
    // DRIVE15: .55 -> 1.00. The entry deficit seeds a slow
    // (~9s) radial limit cycle in a 300ms tap driver @66
    // (excursion grows to 5.6m by 15s); holding the wheel
    // through the first gap, with the ratio shelf below,
    // cuts it to 3.8m, mean |err| 2.0 -> 1.8 (@60: 3.4 ->
    // 2.7m, mean 1.65 -> 1.49). Cost: single-tap tail
    // heading @60 100ms 3.3 -> 5.0deg, still graded
    // 33<67<100<200ms and the @50 3.5deg gate holds
    // (return factor there ~.64).
    const counterSteerIn = steerTgt !== 0 && this.steer !== 0
      && Math.sign(steerTgt) !== Math.sign(this.steer);
    // Drive14 attack shaping: a fresh binary press at speed bit
    // almost like a hold — 33ms tap peaked steer .34 @60 (the whole
    // R44.5 curve needs .36), 100ms .71, so tap length barely
    // graded correction size and tapping overshot the curve.
    // Soften the attack tau of an uncommitted press, speed-scaled
    // (village turn-in unchanged), decaying as the press proves
    // itself a hold so held key still reaches lock in ~0.4s @60.
    // Committed rhythm taps (target = measured duty), counter-steer
    // and handbrake drift initiation keep the fast attack.
    // DRIVE16: soften .9->.60 and fade it out 62->72km/h, and the
    // short-tap return below holds longer at that speed (+.35 tau
    // factor): the first tap cycle at curve speed was starved
    // (attack-softened rise, wheel collapsed in the first gap),
    // seeding the radial limit cycle. Tap peaks @60 stay graded
    // (33ms .24, 100ms .58); <=60km/h return unchanged.
    const attack = binary && this.steerCommit === 0 && !this.tapRhythmic && !counterSteerIn
        && !input.handbrake
      ? 1 + .60 * smooth01(15, 55, kmhAbs) * (1 - .55 * smooth01(62, 72, kmhAbs)) * Math.exp(-this.tapOnT / .15)
      : 1;
    // DRIVE16 parking weight: return-to-centre at crawl was a snap
    // (pickup steer .95->.1 in 50ms @5kmh, tractor 83ms — caster
    // self-centring is weakest at parking speed, the wheel should
    // unwind over ~0.2s, not vanish) and held-key turn-in hit 95%
    // lock in 133ms at standstill (dry-steer twitch). Keyboard
    // only, fades out by 14kmh so village/curve tap feel and every
    // Drive14/15 tap gate (>=40kmh) are untouched; counter-steer
    // (3-point flip) stays fast.
    const parkW = 1 - smooth01(3, 14, kmhAbs);
    // Drive21 (W01): grade return by hold duration; .25s branch cut
    // tail heading 38% for 17ms more hold @66. lastOn=0 keeps .55.
    const retShort = this.lastOn > 0
      ? Math.max(.28 + .72 * smooth01(40, 60, kmhAbs) * smooth01(.035, .10, this.lastOn)
          + .35 * smooth01(62, 72, kmhAbs), (.55 + 1.5 * parkW) * .55)
      : Math.max(.55, (.55 + 1.5 * parkW) * .55);
    const retLong = Math.max(input.handbrake ? 2.6 : .55, .55 + 1.5 * parkW);
    const returnF = (retShort + (retLong - retShort) * smooth01(.18, .50, this.lastOn))
      * (this.steerCommit === 0 && this.lastOn > 0 ? 1 + .10 * (1 - smooth01(.18, .30, this.lastOn)) * smooth01(64, 70, kmhAbs) * (1 - smooth01(72, 80, kmhAbs)) : 1); // Drive22 tap peak70 .759->.699, return-comp keeps excursion
    // DRIVE17: committed-duty target tracked faster above
    // 66km/h (factor .45->.27 by 72): where grip is thin the
    // correction authority per duty step is weakest, so loop
    // phase lag costs the most excursion (400ms adaptive tap
    // driver @70 6.27->5.38m on top of the shelf tracking
    // below; <=66 exact).
    // DRIVE18: the 16s trace window hid a growing ~10s radial
    // limit cycle @70 (adaptive tap driver 300ms 3.80m @16s ->
    // 6.09m by 24s, 400ms 7.23m; duty saturates at 1.0 because
    // tightening authority is grip-capped at R42.9 while
    // loosening authority is not). Same controller on analog
    // excursions 11-21m, so the shelf's plant-gain reduction is
    // what keeps the tap loop bounded — deepen it (below) and
    // cut the entry seed: an uncommitted first press above
    // 66km/h tracks with tau x(1-.6*gate) so the first tap
    // cycle is not starved (attack softening already fades
    // 62-72; <=66 exact, committed rhythm/counter/analog
    // untouched). 300ms 3.16/4.78m @16/48s, 400ms 5.28/6.21m.
    // Drive35 pickup turn-in yaw lag @~100: three stacked lags made
    // full-lock t90 jump 333ms@80 -> 733@100 -> ~950@130/160 (heading
    // in first .5s halved 80->100 while steady yaw fell only 22%):
    // (1) this +.055 highway tau, (2) the Drive21 uncommitted-press
    // tau cut fading OUT 84-104 (tau0 .063s@80 -> .124@100 ->
    // .177@160), (3) Drive16 yaw-growth damping below dividing
    // rDot by up to ~9.5 near target >=110kmh. Fix (1)+(2) here:
    // highway tau +.055 -> +.022 and the Drive21 cut keeps half
    // its depth above ~105kmh instead of vanishing (tau0 ~.108@100
    // — Drive21 shape preserved <=~100 so 100ms tap peak @90 stays
    // .763 <= .78 gate — and ~.106@160 vs .177); every other
    // vehicle (tops <=62)
    // bit-identical. Steady delta/lat/R untouched — response only.
    const tauSteer = (.046 + .038 * Math.min(1, kmhAbs / 66) + .022 * smooth01(75, 140, kmhAbs))
      * (steerTgt === 0 ? returnF // integrator: short-tap tail fast
        : counterSteerIn ? .7
        : this.steerCommit !== 0 && (steerTgt === this.steerCommit || bridgeDecay)
          ? .45 - .26 * smooth01(66, 72, kmhAbs) : 1)
      * (s.steerRamp / .17) * attack
      * (binary && steerTgt !== 0 && !counterSteerIn ? 1 + .65 * parkW : 1)
      * (binary && this.steerCommit === 0 && !counterSteerIn
          ? 1 - (.42 - .17 * smooth01(64, 70, kmhAbs) * (1 - smooth01(72, 80, kmhAbs))) * smooth01(62, 74, kmhAbs)
              * Math.max(1 - smooth01(84, 104, kmhAbs), .5 * smooth01(90, 130, kmhAbs)) : 1); // Drive21 W01 + Drive35 floor (above)
    this.steer += (steerTgt - this.steer) * (1 - Math.exp(-dt / tauSteer));
    // Drive78 lane02: age of the current bike steer press (fresh
    // press / sign flip resets; release parks it). Gates the
    // turn-in feedforward + throttle trim below so both are
    // transient-only and settled pins stay bit-identical.
    if (Math.abs(input.steer) > .5) {
      if (Math.abs(this.bikeSteerInPrev) <= .5
          || Math.sign(input.steer) !== Math.sign(this.bikeSteerInPrev))
        this.bikeTurnT = 0; else this.bikeTurnT += dt;
    } else if (Math.abs(input.steer) <= .1) this.bikeTurnT = 9;
    else this.bikeTurnT += dt;
    this.bikeSteerInPrev = input.steer;

    // Drive58 w04 burnout state: intensity ramps in ~0.35s (tyres
    // break loose, not a switch), out faster on S-release so the
    // launch bites. Release edge with W still held arms the
    // launch window (stored wheel speed + hot rubber).
    const wantBurn = !!input.burnout && input.throttle > .5;
    if (this.burnoutWant && !wantBurn && !input.handbrake && input.throttle > .5
        && this.burnout > .35) this.launchT = .9;
    // Both pedals up after a burnout: stay put, no converter
    // creep walking the car away from its smoke patch.
    if (this.burnoutWant && !wantBurn && input.throttle <= .5
        && this.burnout > .35) this.creepArmed = false;
    this.burnoutWant = wantBurn;
    this.burnout += ((wantBurn ? 1 : 0) - this.burnout)
      * (1 - Math.exp(-dt / (wantBurn ? .16 : this.launchT > 0 ? .07 : .14)));
    if (!wantBurn && this.burnout < .01) this.burnout = 0;
    if (!wantBurn) this.burnYaw *= Math.exp(-dt / .2); // Drive63: no stale donut yaw on re-engage
    this.launchT = Math.max(0, this.launchT - dt);

    // --- pedal filter (drive3): throttle demand eases in/out
    // (tau .09 tip-in, .06 lift-off) so W is a pedal, not a switch —
    // accel and engine braking both follow `pedal`, killing the jerk
    // step. Brake/reverse read raw input (no filter on stopping) and
    // cycle tap-W bypasses (cadence is its own filter).
    // DRIVE15 brake depth resolution + shaped pedal. Before: binary
    // demand through a linear ramp whose shape (ramp^.7) has infinite
    // slope at bite, and on release the branch simply exited — force
    // cut in one frame, release jerk 451 m/s3 @60Hz (902 @120Hz),
    // apply 111/160. Depth was binary: no analog, tap duty meant
    // pulsed full force (mean decel period-dependent 2.4-3.7 at
    // duty .5). Now demanded depth resolves from (in priority order)
    // brakeDepth, Shift boolean (full, panic tier), keyboard-S tap
    // duty, analog |throttle| while rolling; the pedal itself is a
    // critically-damped spring (apply w=15.5, release w=12.5) so force
    // and its slope are continuous through apply, modulation,
    // release and re-apply. Residual pedal force keeps acting after
    // key-up (branch below) until it decays — release is a shaped
    // trail-off over ~0.25 s, not a cut. Depth->pedal is ^1.6
    // (pedal travel vs pressure: half travel ~50% max decel, top
    // quarter saturates into ABS like a real pedal).
    const depthIn = input.brakeDepth !== undefined
      && isFinite(input.brakeDepth)
      ? clamp(input.brakeDepth, 0, 1) : undefined;
    const sBinary = input.throttle <= -.99;
    const sAnalog = input.throttle < -.02 && !sBinary;
    // Keyboard-S tap-duty estimator (mirrors steer taps): measured
    // on/(on+off) from completed edges, bridged across the off-phase
    // so duty d holds a steady partial pedal at any tap period.
    // First press / sustained hold = full depth; holding past the
    // expected on-time ramps depth to full (intent to stop harder);
    // Shift or analog input clears the rhythm (panic/analog wins).
    let tapPedal = 1;
    if (sBinary && !input.brake && depthIn === undefined) {
      if (!this.brakeTapDown) { // key-down edge
        if (this.brakeDuty > 0 && this.brakeLastOn > 0
            && this.brakeOffT > .02 && this.brakeOffT < 1.1) {
          this.brakeLastOff = this.brakeOffT;
          this.brakeDuty = this.brakeLastOn
            / (this.brakeLastOn + this.brakeLastOff);
        }
        this.brakeTapDown = true; this.brakeOnT = 0; this.brakeOffT = 0;
      }
      this.brakeOnT += dt;
      if (this.brakeDuty > 0) {
        const over = this.brakeOnT - (this.brakeLastOn + .05);
        tapPedal = over <= 0 ? this.brakeDuty ** 1.3 * .75
          : Math.min(1, this.brakeDuty ** 1.3 * .75 + over * 2.2);
      }
    } else {
      if (this.brakeTapDown) { // key-up edge
        this.brakeTapDown = false;
        const wasHold = this.brakeDuty > 0
          && this.brakeOnT > this.brakeLastOn * 1.25 + .16;
        this.brakeLastOn = this.brakeOnT; this.brakeOffT = 0;
        if (wasHold || input.brake || depthIn !== undefined || sAnalog) {
          this.brakeDuty = 0; this.brakeLastOff = 0;
        } else if (this.brakeDuty > 0 && this.brakeLastOff > 0) {
          this.brakeDuty = this.brakeLastOn
            / (this.brakeLastOn + this.brakeLastOff);
        } else if (this.brakeLastOn < .45) {
          // Single short tap: arm a provisional rhythm so the NEXT
          // press is graded instead of biting full again; bridge
          // expiry below clears it if no second tap comes.
          this.brakeDuty = .5; this.brakeLastOff = this.brakeLastOn;
        }
      }
      this.brakeOffT += dt;
      if (this.brakeDuty > 0) {
        const bridge = Math.min(.9, this.brakeLastOff * 1.15 + .03);
        tapPedal = this.brakeOffT <= bridge ? this.brakeDuty ** 1.3 * .75 : 0;
        if (this.brakeOffT > bridge + .5) {
          this.brakeDuty = 0; this.brakeLastOn = 0; this.brakeLastOff = 0;
        }
      } else tapPedal = 0;
    }
    const brakeTierShift = input.brake;
    const pedalTarget = depthIn !== undefined ? depthIn ** 1.6 /* Drive24: saturation ~85% travel at scale 1.55 */
      : brakeTierShift ? 1
      : sBinary || tapPedal > 0 ? tapPedal // bridged across tap off-phase
      : sAnalog && this.speed > .05 ? Math.abs(input.throttle) ** 1.6 /* Drive24: saturation ~85% travel at scale 1.55 */
      : input.throttle > 0 && this.speed < -.05
        ? input.throttle ** 1.6 /* Drive24 W braking out of reverse, shaped too */
      : 0;
    // DRIVE18 S-brake latch: brakingNow used to end at speed .05,
    // handing the last cm/s to the reverse dwell PD (accel step
    // -0.54 -> -0.24) and then revForce ramped against clampZero
    // until the crossing dwell snapped accel -0.51 -> 0 (S final-
    // stop jerk 30-42 vs Shift 24, whose taper owns the stop to
    // vx=0). Latch S braking (set above crawl, cleared on lift or
    // standstill) so the same lowCap taper lands the S stop, then
    // reverse engagement ramps from ~0 accel. Jab from standstill
    // (speed 0) never latches; tap-duty off-gaps clear it, so tap
    // stops keep the residual-pedal path.
    if (input.throttle < 0 && this.speed > .12) this.sBrakeLatch = true;
    if (input.throttle >= 0 || this.speed <= 0) this.sBrakeLatch = false;
    // Drive71 lane07: S pressed at standstill is R intent
    // (revArmed). On a canal bank gravity creeps the vehicle
    // FORWARD past .05 m/s, which flipped S into service
    // brake: patch-capped brake demand cannot hold a -25%
    // silt bank, so it crept +0.3 km/h deeper for ~12 s
    // (truck) until claw grip built, and the lorry crept
    // until its intake stalled, then rolled to canal centre
    // (back 3.3 m) before cranking. Reverse torque was
    // frozen mid-engagement the whole time. Keep R engaged
    // while creep is crawl (<.35, the revTapT R-intent
    // bound); faster forward roll still S-brakes, and an
    // S-stop from speed never arms revArmed, so braking
    // feel is untouched. Drive85 reds: light class was
    // excluded (brake-hold at the edge), but measured at
    // 75b2835 the scooter nose-in edge stalls in ~1 s
    // (front .27 m water + sinkage > .35 intake), stall
    // driveScale=0 zeroes S, and patch-capped brake cannot
    // hold the -20..-28% silt bank as grip decays — it
    // slid back=3.12 m to canal centre. Brake-preserve
    // variants still slid 1.43 m. Including light class
    // in the exemption lets reverse torque + hill-hold
    // supplement fight the creep through the sputter
    // window: back=0.14 m, still stalled, no escape.
    const brakingNow = depthIn !== undefined ? depthIn > .01
      : input.brake || (input.throttle < 0
          && (this.speed > .05 || (this.sBrakeLatch && this.speed > 0))
          && !(this.revArmed && this.speed < .35));
    // Drive21 brakeService latch (S->W release cliff fix)
    if (brakingNow && this.speed > 1) this.brakeService = true;
    if (this.brakePedal < .02 || this.speed < -.35) this.brakeService = false;
    const brakeScaleS = this.id === 'cycle' ? 2.38 : 1.55; // Drive24 cycle demand-bound: keep 4.40 m/s2
    const brakeScaleShift = this.id === 'cycle' ? 2.54 : 1.85;
    { // critically-damped pedal spring; semi-implicit at <=120 Hz
      // Drive44 w05: S->W switch release. Release w=10 left the
      // pedal at .48 after .17s and decel at -4.1 m/s2 with W
      // already floored: braking 120->66 for the curve then
      // flooring W sagged 65.5->60.5kmh before pulling — apex
      // exit bog, throttle felt dead exactly where it should
      // drive out. A keyboard S->W switch is an unambiguous
      // foot move (analog depth / Shift overlap untouched):
      // release w 10->15 there, sag ~2kmh, jerk still capped
      // below. Coast release (S->nothing) bit-identical.
      const switchToW = input.throttle > 0 && depthIn === undefined
        && !input.brake && pedalTarget <= this.brakePedal;
      const w = pedalTarget > this.brakePedal ? (input.brake ? 15.5 : 13)
        : switchToW ? 15 : 10;
      this.brakePedalVel += (w * w * (pedalTarget - this.brakePedal)
        - 2 * w * this.brakePedalVel) * dt;
      // DRIVE18 apply-jerk cap: full-depth apply jerk was 83 S /
      // 88 Shift (demand scale x brake x pedalVel peak w/e, all
      // pre-saturation). Cap pedal velocity so demand slope
      // <= ~54 m/s3 apply / ~62 release on every vehicle; depth
      // and tap-duty targets (pedalVel peak below the cap) are
      // untouched, so depth grading is bit-identical. Demand
      // scale +3.5% below pays back the saturation delay.
      const jerkCap = (pedalTarget > this.brakePedal ? (input.brake ? 54 : 47) : switchToW ? 58 : 44) /* Drive32 w06: S peak decel at 267ms, jerk-capped ramp; Shift 54 unchanged; Drive44 S->W release 58 */
        / ((input.brake ? brakeScaleShift : brakeScaleS) * s.brake);
      this.brakePedalVel = clamp(this.brakePedalVel, -jerkCap, jerkCap);
      this.brakePedal += this.brakePedalVel * dt;
      if (this.brakePedal <= 0) { this.brakePedal = 0;
        if (this.brakePedalVel < 0) this.brakePedalVel = 0; }
      if (this.brakePedal >= 1) { this.brakePedal = 1;
        if (this.brakePedalVel > 0) this.brakePedalVel = 0; }
    }
    // DRIVE19/X08 brake cooling: airflow sets the time constant
    // (~30 s rolling, 100 s stopped heat-soak), so a rolling
    // cruise recovers a faded pedal but sitting at the bottom
    // of the descent does not. Heating is in brakeDemand
    // (service-brake power rate*|vx|); village stops (50-0 adds
    // ~.11 heat) never reach the .55 fade threshold.
    if (this.brakeHeat > 0) {
      // X08: tau ~30s rolling / 100s parked (was 27/100): fade
      // recovery is a rolling-cool verb, parked >3x slower;
      // village duty equilibrates far below the .55 bite line.
      // (45s rolling let a dragged descent self-heat to fade
      // saturation and creep 107kmh at depth .2 — measured.)
      const tauCool = 30 + 70 * Math.exp(-Math.abs(this.speed) / 7);
      this.brakeHeat *= Math.exp(-dt / tauCool);
      // Drive51 w04: snap threshold 1e-4 -> 1e-6. At 120 Hz
      // substeps a partial ESC intervention (steer .65 @90,
      // scrub ~1 m/s2) adds ~8e-5 heat/substep, so the old
      // snap wiped every increment before it could accumulate
      // (heat exactly 0 after 6 s of ESC braking; kharanja
      // full-lock likewise). Same trap as the Drive19 cruise
      // snap at line ~2194. 1e-6 still snaps a cooled disc to
      // exact 0, just after the increments have had their say.
      if (this.brakeHeat < 1e-6) this.brakeHeat = 0;
    }
    this.brakeFade = this.brakeMaxFade > 0
      ? smooth01(.55, .90, this.brakeHeat) : 0;
    this.brakeWarn01 = this.brakeMaxFade > 0
      ? smooth01(.40, .55, this.brakeHeat) : 0;
    if (this.id === 'cycle') {
      // DRIVE16: pedal was binary (any thr>0 = full 1.6m/s2 step,
      // jerk 96, analog thr.15 launched to 18kmh like thr1).
      // Filtered pedal + analog-scaled target below; tap-W cadence
      // still drives sprint through cadence, hold-W ~15kmh (DRIVE19).
      const cTgt = input.throttle > 0 ? Math.min(1, input.throttle * 1.6) : 0;
      this.pedal += (cTgt - this.pedal)
        * (1 - Math.exp(-dt / (cTgt > this.pedal ? .28 : .18)));
    }
    else {
      // drive5: W+Shift left pedal=1, releasing Shift surged +2.7m/s2
      let pedalTgt = brakingNow ? 0 : input.throttle > 0 ? input.throttle : 0;
      // Drive70 lane05 tap-W duty bridge (mirrors the DRIVE15
      // S-brake tap-duty estimator): fixed-rhythm W tapping is
      // keyboard part-throttle, but pedal dumped at tau .065 in
      // every off-phase and engine braking ate the burst, so
      // duty-1/3 tapping equilibrated at 10kmh in the truck
      // (pickup/sedan 30-54s to 30kmh) while analog thr.33
      // cruises at 62/75/66kmh — tapping to modulate speed in
      // the village was ~dead below duty .5. When the last
      // >=3 ended bursts form a regular rhythm (period
      // .2-.7s, spacing spread <35%, duty .18-.65) and the
      // current off-phase is still inside the expected period,
      // hold pedal at duty*.45 instead of 0 (on-phase surge to 1 makes mean pedal exceed the bridge level; .45 measured tap~analog parity): the off-phase
      // becomes part-throttle cruise, not lift-off. Speed-
      // triggered feather bursts (duty .7-.9, irregular
      // spacing) and any brake/reverse input are excluded;
      // bridge expires one period after the last burst end,
      // so a real lift-off still coasts/engine-brakes.
      if (pedalTgt === 0 && !brakingNow && input.throttle === 0
          && this.burstDurs.length >= 3 && this.speed > .3) {
        const n = this.burstEnds.length;
        const iv1 = this.burstEnds[n - 1] - this.burstEnds[n - 2];
        const iv2 = this.burstEnds[n - 2] - this.burstEnds[n - 3];
        const period = (iv1 + iv2) / 2;
        const dur = (this.burstDurs[n - 1] + this.burstDurs[n - 2]
          + this.burstDurs[n - 3]) / 3;
        const duty = period > 0 ? dur / period : 0;
        if (period >= .2 && period <= .7
            && Math.max(iv1, iv2) <= Math.min(iv1, iv2) * 1.35
            && duty >= .18 && duty <= .65
            && this.offT <= period * 1.15)
          pedalTgt = duty * .45;
      }
      // Drive14: tip-in tau .12 normally (duty-cruise grading
      // depends on it), but .06 once a full-throttle hold is
      // sustained past 0.10s from cruise (avgPedal low, not
      // fixed-duty rhythm) — that is kickdown demand, and the
      // slow pedal ramp was half the feather-burst length on
      // slow vehicles.
      // Drive15: fast path earlier/quicker (.04s, tau .04) and
      // interval threshold .65->.55 — dirt/grade feather cycles
      // repeat every .58-.62s (high drag crosses the band fast
      // both ways) and were misread as fixed-duty, so dirt
      // bursts got the slow pedal + delayed converter, ran
      // .40-.52s, fired the fast gate mid-burst and inhibited
      // it (clean drop .42-.52s). Fixed-duty rhythm (~.5s)
      // still excluded. Shorter bursts = lower gate = margin.
      // Cruise context only (burst history or part-throttle
      // cruise): a fresh W-step from coast/launch keeps the
      // .12 pedal (jerk gate 62.7>60 measured otherwise).
      const tau = pedalTgt > this.pedal
        ? (this.kickT > .04 && this.avgPedal < .6
            && this.burstInterval >= .55
            && (this.burstDurs.length >= 2 || this.avgPedal >= .12)
            ? .07
            // Drive86 lane-driving: gear1 launch pedal tau .16
            // was the real bite limiter (a@.1s ~1/3 of a@.3s
            // fleet-wide = gear1 feels dead, then surges).
            // Launch context only (gear1, <28kmh, full W):
            // cruise feather/kick guards keep .16 bit-identical.
            : this.gear === 1 && input.throttle > .85
              && Math.abs(this.speed) * 3.6 < 28
              && this.extDriveScale >= .99 && this.surface.grip >= .9
              ? (this.id === 'scooter' ? .13 : .10)
              : this.id === 'scooter' ? .20 : .16) : .065; // Drive25 w04 P8 pedal tau (Drive79: pedal itself untouched — avgPedal feather/kick guards are calibrated to it; tip-in smoothing lives in the driveTerm slew limiter below)
      this.pedal += (pedalTgt - this.pedal) * (1 - Math.exp(-dt / tau));
    }
    this.avgPedal += (this.pedal - this.avgPedal) * (1 - Math.exp(-dt / 2));
    this.mapPedal += (this.pedal - this.mapPedal) * (1 - Math.exp(-dt / 1.2)); // Drive25 w04 P3
    if (input.throttle > .05) this.creepArmed = true; // Drive14: D engaged
    // DRIVE16 creep ramp: torque built over ~0.3s after brake
    // release instead of stepping in on the branch switch
    // (brake-release jerk 212 -> 64 with taper alone).
    { const creepOn = this.creepArmed && s.gearTops.length > 1
        && this.gear === 1 && !input.handbrake && input.throttle >= 0
        && !brakingNow
        // DRIVE17: D-creep fought tap-reverse after driving
        // (armed pickup duty .1 crept FORWARD +3.9kmh, duty .4
        // balanced at ~0: reverse inching impossible once creep
        // was armed). Selector is in R while reverse-tap intent
        // is live (0.7s from last S at crawl) or still rolling
        // back; brake-release creep after an S stop resumes
        // once intent lapses, W clears it at once.
        && this.revTapT <= 0 && !(this.revArmed && this.speed < -.02) // DRIVE18 epsilon: revArmed at -1e-8m/s deadlocked creep
        && !this.revMoved; // DRIVE18 jabbed into R and rolled back: selector stays R until W (was creep-forward past start)
      this.creepRamp += ((creepOn ? 1 : 0) - this.creepRamp)
        * (1 - Math.exp(-dt / (creepOn ? .22 : .15))); }
    if (input.throttle > 0) { this.revArmed = false; this.revTapT = 0; this.revMoved = false; } // drive5: >=0 re-armed dwell every S-tap gap, creep impossible
    this.revTapT = Math.max(0, this.revTapT - dt);
    if (input.throttle < 0 && this.speed < .35) this.revTapT = .7; // DRIVE17 S at crawl/reverse = R intent
    if (this.revArmed && this.speed < -.012) this.revMoved = true; // DRIVE18
    if (input.throttle >= 0) { this.revForce *= Math.exp(-dt / (input.throttle > 0 ? .16 : .16)); // DRIVE16 verifier: .07 fade + .12 coast clamp made duty<=.25 reverse taps literally dead, duty.4 near cap — cliff
      this.revDwellDone = false;
      // DRIVE18: key-up mid-engagement — coast branches apply the
      // full revForce, so scale it by the engagement authority
      // reached: jab travel grades with jab length instead of
      // stepping up to un-gated torque at key-up.
      if (this.revDelay > 0) {
        const k = clamp(1 - this.revDelay / this.revEngageDur, 0, 1);
        this.revForce *= k * k * (3 - 2 * k);
        this.revDelay = 0;
      } }

    // --- gearbox: gear from road speed with hysteresis; upshift cuts
    // torque for shiftS (the pause/jolt), rpm drops to the next gear's
    // band. Downshift under braking/coast with engine braking.
    const kmhNow = Math.abs(this.speed) * 3.6;
    this.simT += dt;
    // Drive12 kickdown demand, discriminated by burst history. The
    // drive9 fixed 0.26s gate sat UNDER the natural feather-cruise
    // W-burst (0.27s avg, 0.30-0.53 max by vehicle): every feather
    // burst was a kickdown, lift-off upshifted back, 14-15 shifts/16s
    // of hunt. Now the gate adapts: with recent ended bursts
    // (keyboard feathering) it sits above the driver's own burst
    // length (avg*1.22+.03, .34-.68s), so a feather burst never
    // reaches it but a deliberate hold does; with no burst history
    // (analog cruise, fresh floor-it) it is a prompt 0.22s. One
    // kickdown per floor-it: re-arm needs a SUSTAINED lift (>=1.2s
    // below .5) — feather lifts (~0.8s) no longer re-arm every cycle.
    // Validity is snapshotted at floor-time (below), so accelerating
    // during the dwell cannot exit the valid-gear window.
    if (input.throttle > .85) {
      if (this.burstStartT < 0) {
        this.burstStartT = this.simT;
        this.kickSnapKmh = kmhNow; this.kickSnapGear = this.gear;
        this.burstGear = this.gear; this.snapOffT = this.offT;
        this.snapAvgPedal = this.avgPedal;
      }
      this.offT = 0;
      this.kickT += dt;
      // Drive16 bog trap via snapshot: continuous hold upshifted
      // at redline into a gear the surface/load cannot sustain
      // (truck42 dirt loaded: 3->4 at 42.4, then decaying at
      // full throttle, avgPedal .99) — kickSnapGear (3) never
      // matched again, bog accel (-.05) never reached the
      // -.12 bog threshold, drop = never. Re-snapshot when
      // speed has decayed materially below the floor-time
      // speed during the same continuous hold: demand is
      // unmet, judge kickdown validity from here. Never after
      // a kick in this hold (holdKickDone: one kick per
      // floor-it, Drive15 verifier fix preserved).
      if (this.gear !== this.kickSnapGear && !this.holdKickDone
          && this.kickT > 1 && kmhNow < this.kickSnapKmh - .5) {
        this.kickSnapGear = this.gear; this.kickSnapKmh = kmhNow;
        this.burstGear = this.gear;
      }
    } else {
      if (this.burstStartT >= 0) {
        // Holds >0.85s are not feather bursts; recording them would
        // poison the gate for the next 8s after any acceleration.
        const dur = this.simT - this.burstStartT;
        if (dur <= .85) {
          if (this.burstEnds.length)
            this.burstInterval = this.simT
              - this.burstEnds[this.burstEnds.length - 1];
          this.burstDurs.push(dur); this.burstEnds.push(this.simT);
          this.burstGears.push(this.burstGear);
          this.burstStartKmh.push(this.kickSnapKmh);
          this.burstEndKmh.push(kmhNow);
          if (this.burstDurs.length > 8) {
            this.burstDurs.shift(); this.burstEnds.shift(); this.burstGears.shift();
            this.burstStartKmh.shift(); this.burstEndKmh.shift();
          }
        }
        this.burstStartT = -1;
      }
      this.kickT = 0; this.offT += dt; this.holdKickDone = false;
    }
    while (this.burstEnds.length && this.simT - this.burstEnds[0] > 8) {
      this.burstEnds.shift(); this.burstDurs.shift(); this.burstGears.shift();
      this.burstStartKmh.shift(); this.burstEndKmh.shift();
    }
    // Gate keys off the LONGEST recent burst, not the average:
    // burst length grows as the box walks up (weaker accel in the
    // cruise gear), so an average dragged down by short low-gear
    // bursts let the first long cruise-gear burst kick (measured:
    // pickup 50 hunt cycle 5->3 every 4.6s on avg-gate).
    // 75th percentile, not max: block-feather occasionally holds W
    // for two decision blocks (0.5s outlier among 0.25s bursts) and
    // a max-gate then delays a deliberate floor-it to 0.55s.
    // Burst length scales inversely with gear accel: short bursts
    // recorded in low gears while the box walks up must be
    // normalised to the current gear, or the first long burst in
    // the cruise gear (0.38s pickup 5th) kicks before history has
    // learned it (measured hunt cycle on raw durations).
    const sorted = this.burstDurs.map((d, i) => d
      * s.gearAccel[this.burstGears[i] - 1] / s.gearAccel[this.gear - 1])
      .sort((a, b) => a - b);
    const featherP75 = sorted.length >= 4
      ? sorted[Math.floor(.75 * (sorted.length - 1))]
      : sorted.length ? sorted[sorted.length - 1] : 0;
    // Drive13: duration alone cannot beat the feather burst itself
    // (block-feather slow vehicles: 0.50s bursts -> 0.61s gate ->
    // 0.60s deliberate kick, the Drive12 worst). Two extra signals,
    // both keyed to where feather bursts END in road speed:
    // (1) predicted burst end: a feather burst lifts when speed
    // reaches its usual end band; from this hold's floor-time speed
    // and the bursts' own speed-gain rate, that moment is
    // predictable — holding materially past it is deliberate.
    // A long feather burst starts LOW (that is why it is long), so
    // its predicted end stays past its actual lift; a deliberate
    // hold starts near the band and outruns the prediction early.
    // (2) below-band floor: feather bursts start in a tight speed
    // band (the driver presses when speed sags to it). Flooring
    // from materially below that band is re-acceleration demand,
    // not cruise feathering — sustained 0.30s confirms it.
    // The unconditional duration gate alone is NOT safe once the
    // converter boost makes long bursts the minority: p75 falls
    // to the short burst and the gate fires inside an occasional
    // long burst (auto/truck block hunt, measured). So with burst
    // history the duration path must also clear the conditional
    // predicted end for THIS hold's start speed.
    // Drive14: discriminated gate tightened 1.10+.015 -> 1.03+.005
    // (converter shaping shortened bursts, so the margin over
    // burst length can shrink; inhibited deliberate drop was
    // 0.43s tractor clean-phase). Still above burst length, so
    // feather bursts do not reach it.
    const kickGate = featherP75 > 0
      ? clamp(featherP75 * 1.03 + .005, .27, .55)
      : .30; // Drive25 w04 P5: analog/no-history floor-drop minimum 0.30s (was .22: fired before intent readable)
    let discDue = this.kickT >= kickGate;
    if (this.burstDurs.length >= 4) {
      // Per-burst predictions, p75: pairing a short burst's low end
      // speed with a long burst's high gain rate under-predicts the
      // feather lift and kicks mid-burst (auto/truck block hunt).
      // Rate correction only for all-short burst histories: with
      // long bursts in the mix it under-predicts their lift and
      // kicks mid-burst (auto block hunt).
      const allShort = Math.max(...this.burstDurs) <= .32
        && this.kickSnapKmh >= Math.min(...this.burstStartKmh) - .12;
      const preds = this.burstDurs.map((d, i) => {
        const rate = clamp(
          (this.burstEndKmh[i] - this.burstStartKmh[i]) / Math.max(d, .05)
          * s.gearAccel[this.gear - 1] / s.gearAccel[this.burstGears[i] - 1],
          .4, 7);
        // x1.18: burst-average rate includes pedal ramp; a sustained
        // boosted hold gains speed faster than the burst average.
        return (this.burstEndKmh[i] + .15 - this.kickSnapKmh)
          / (rate * (allShort ? 1.18 : 1));
      }).sort((a, b) => a - b);
      const ends = [...this.burstEndKmh].sort((a, b) => a - b);
      const starts = [...this.burstStartKmh].sort((a, b) => a - b);
      const endP75 = ends[Math.floor(.75 * (ends.length - 1))];
      const predictedEnd = preds[Math.floor(.75 * (preds.length - 1))];
      // Margin grows with prediction spread: mixed short/long
      // burst histories (truck block) under-predict the long tail.
      const predMargin = allShort ? .02
        : .06 + (preds[preds.length - 1] - predictedEnd) * .6;
      // Drive14: predicted-end term capped at max(.36, gate) —
      // the uncapped prediction (burst-average rate incl pedal
      // ramp) overestimates a boosted deliberate hold and was
      // the binding term at 0.43s; cap stays above burst length
      // when bursts are long, so no mid-burst fire there.
      // Drive15 note: tightening this disc path (pred cap
      // .36->.30, overshoot +.16->+.04) was tried and REJECTED:
      // p75-normalised burst length underestimates cruise-gear
      // bursts on dirt/grade (fixed drag cost), so a disc gate
      // at/below .30 fires mid-burst while inhibited and the
      // kick/lift/upshift cycle repeats every ~2.5s (dirt hunt
      // 1->7 cells). Margin comes from burst shortening +
      // fast gate instead; disc stays the never-hunt fallback.
      discDue = this.kickT >= Math.max(kickGate,
          clamp(predictedEnd + predMargin, 0,
            Math.max(.36, featherP75 * 1.03 + .005)))
        // A feather burst can also start low after a long lift let
        // speed sag (block-decision phase, truck30/tractor20 hunt):
        // below-band fast path needs a short preceding lift, or a
        // snap far below the band that feather sag does not reach.
        || (this.kickT >= .30 && this.kickSnapKmh < starts[0] - .12
            && (this.snapOffT <= .45
                || this.kickSnapKmh < starts[0] - .45))
        || (this.kickT >= clamp(predictedEnd + .16, .29, .64)
            && kmhNow >= endP75 + .04);
    }
    // Drive14 fast gate + learn-from-lift: on slow vehicles the
    // feather burst itself is 0.43-0.45s (tractor/truck), so ANY
    // duration/speed discrimination that never fires mid-burst
    // caps deliberate drop at ~0.53s — a deliberate hold is
    // literally identical to a feather burst until the lift that
    // never comes. Adaptive boxes solve this by adapting: fire
    // fast (gate ~0.28-0.33s, drop <=~0.35s in every cell), and
    // if the driver lifts within 0.7s of the kick it was feather
    // — inhibit the fast path and fall back to the Drive13
    // discriminated gate above, which never hunts. Inhibition
    // is pattern-based, not timed (a timed expiry re-kicks
    // mid-feather-cruise: 2 settled shifts per expiry cycle):
    // it clears on a sustained lift (>=2s off throttle), road
    // speed leaving the feather band (>6km/h), or a deliberate
    // kick (hold sustained past 0.7s). Worst case is a deliberate
    // floor while inhibited: drop reverts to the discriminated
    // time, no worse than Drive13. With the converter shaping
    // below, feather bursts end under the fast gate in the
    // matrix cells, so inhibition is the safety net for
    // block-feather long bursts, not the normal path.
    if (this.pendingKickT > 0) {
      if (input.throttle < .5 && this.simT - this.pendingKickT <= .7) {
        this.fastInhibited = true; this.inhibitKmh = kmhNow;
        // Drive15 feather hold: a kick the driver immediately
        // lifts off was feather cruise in a gear too tall for
        // the surface/grade/load (dirt truck30: 4th bursts
        // .38s vs 3rd .23s). Hold the kicked gear while
        // feathering continues instead of upshifting back at
        // the 2s inhibit expiry and re-kicking next burst
        // (cycle every ~2.7s once re-arm stopped masking it).
        // Adaptive-box behaviour: stay in the gear that pulls.
        // Clears like inhibition (sustained lift, speed leaves
        // band) or on a deliberate sustained hold.
        // Marginal context only: on flat tarmac unloaded a
        // feather kick is phase luck, not a too-tall gear —
        // holding there strands cruise a gear low (matrix
        // drop = never, cruise rpm up).
        if (this.surface.roll > .08 || this.grade > .015
            || this.loaded || this.avgPedal >= .6)
          this.featherHoldGear = this.gear;
        this.pendingKickT = -9;
      } else if (this.simT - this.pendingKickT > .7) {
        this.fastInhibited = false;
        this.pendingKickT = -9;
      }
    }
    if (this.featherHoldGear > 0
        && (this.gear !== this.featherHoldGear || this.offT >= 2
            || Math.abs(kmhNow - this.inhibitKmh) > 6
            // Drive16: gain-clear was kickT>.7 && +1.5kmh, but
            // in combo cells (dirt/grass x loaded x grade) the
            // feather W burst itself is >.7s and gains ~2.5kmh
            // from kick speed to band top, so the hold cleared
            // inside every feather cycle: lift-off upshift,
            // sag, re-kick, 3-7 settled shifts/8s in 21/298
            // combo cells. A deliberate floor-it gains far
            // more, continuously: clear only on a sustained
            // continuous hold with +4kmh gained, or running
            // >8% past the held gear's top (downhill escape,
            // mirrors bogHold). Feather band gain (~2.5kmh,
            // throttle cycling) never clears it.
            || kmhNow > s.gearTops[this.featherHoldGear - 1] * 1.08
            || (this.kickT > 1.2 && kmhNow > this.inhibitKmh + 4)
            // Sustained floor pinned at the held gear's redline
            // (pickup55 grass: inhibit+4 is past the surface
            // equilibrium, so the gain-clear never fired and
            // 3rd sat at redline forever): deliberate, shift
            // up. Feather bursts are shorter / avgPedal lower.
            || (!this.featherHoldSticky && this.kickT > 2
                && this.avgPedal > .95
                && kmhNow >= s.gearTops[this.featherHoldGear - 1] * .99)))
      { this.featherHoldGear = 0; this.featherHoldSticky = false; }
    // Drive15: cap .33->.29, floor .28->.26. The .33 cap sat
    // exactly ON truck/tractor burst length (.32-.33s), so
    // ordinary bursts reached it, kicked, and inhibited the
    // fast path — clean drop then reverted to the 0.35s
    // discriminated gate with zero margin. Burst shortening
    // (pedal/converter response below) pulls p75 under the
    // new cap; where bursts stay long the learn-from-lift
    // inhibition/feather-hold bound the drop.
    const fastGate = featherP75 > 0
      ? clamp(featherP75 * 1.06 + .015, .26, .29)
      : kickGate;
    // No timed/age clear: measured hunt cycle (tractor 26:
    // 7 settled shifts/30s) when inhibition expired while
    // feathering continued and an occasional long burst
    // re-kicked. The discriminated gate below is tightened
    // instead so an inhibited deliberate floor still drops
    // ~0.35s.
    if (this.fastInhibited
        && (this.offT >= 2 || Math.abs(kmhNow - this.inhibitKmh) > 6))
      this.fastInhibited = false;
    const kickDue = discDue
      || (this.kickT >= fastGate && !this.fastInhibited);
    // Drive25 w04 P5: kickdown target = gear-1 by default; gear-2 only
    // when cruise rpm is deep in the basement (frac <.40) AND landing
    // sits <=82% of target top. Was lowest-valid-gear: double-jolt
    // every overtake (drop, bounce back 0.5s later). Caps: multi-gear
    // landing <=85% of top, single-gear <=100% (auto 35->2nd at 97%
    // is a real brief kick, held by the 1.4s dwell). Shared by
    // converter pre-boost and the kick itself so they agree.
    const kickTargetFor = (from: number, kmh: number) => {
      let target = from - 1;
      if (from >= 3 && kmh / s.gearTops[from - 1] < .40
          && kmh <= .82 * s.gearTops[from - 3]) target = from - 2;
      while (target < from
          && kmh > (from - target > 1 ? .85
            : this.id === 'auto' && target === 1 ? 1.15 : 1.00) * s.gearTops[target - 1])
          // Drive91 auto: 1st top 24->21 (gear1 exit 4.25->3.55s)
          // put auto20/24 kickdown cells past 1st top; a converter
          // 3-speed flashes past nominal top on kickdown (limiter
          // taper + dwell hold it), wide ratios need the headroom
        target++;
      return target; // === from means no valid kick
    };
    // Drive13 converter unlock: sustained full throttle from cruise
    // (avgPedal low = not already flat-out through the gears) with a
    // valid lower gear unlocks the converter BEFORE the gear drops:
    // torque multiplication past the target gear's accel (cap
    // 1.9x), rpm flares to match (below). Response is immediate
    // while discrimination runs, feather bursts gain speed faster
    // and so END sooner (shorter bursts -> lower gate), and at the
    // kick the boosted cruise-gear torque hands over to the lower
    // gear with no accel step. No valid target (ratio-gap cells,
    // flat-out upshift run where speed is past the lower gear's
    // top) = no boost, so launch/0-60 are untouched.
    // Drive14 shaping: stronger/faster unlock (x1.5, cap 2.05,
    // tau .035, fast torque chase below) so feather bursts on
    // slow vehicles end sooner (tractor 0.45->~0.32s) and the
    // discrimination gate can sit under 0.35s without firing
    // mid-burst. Onset delay adapts to burst rhythm: fixed-duty
    // cruise bursts repeat every ~0.5s and must NOT get unlock
    // torque every burst (duty grading: 50% duty cruised 82
    // instead of 75km/h) — delay 0.16s when burst interval
    // <0.65s; feather cruise (interval ~1s+) and analog floor
    // (no history) unlock at 0.02s.
    let convTgt = 1;
    // Drive15: delay threshold .65->.55 (dirt feather interval
    // .58-.62 was misread as fixed-duty, see pedal tau above).
    const convDelay = this.burstInterval < .55 ? .16 : .08; // Drive25 w04 P5
    if (input.throttle > .85 && this.kickT >= convDelay && this.gear > 1
        && s.gearTops.length > 1 && !brakingNow && !input.handbrake
        && this.avgPedal < .6 && this.speed > 0) {
      // Target prefers landing <=97.5% of its top (a 99% landing
      // redline-upshifts ~0.1s later: double jolt); fallback
      // allows live speed to 108% of top so boost does not die
      // mid-hold when speed crosses the target top before the
      // gate opens (tractor 26: boost died at t~0.3, accel
      // sagged 1.04->0.77), while a flat-out upshift run (speed
      // >> lower top) still gets no boost.
      const convTgtGear = kickTargetFor(this.gear, kmhNow);
      // 1.08 fallback kept: boost must not die mid-hold when speed
      // crosses target top before the gate opens.
      const convGear = convTgtGear < this.gear
        && kmhNow <= s.gearTops[convTgtGear - 1] * 1.08 ? convTgtGear : 0;
      if (convGear) {
        // Drive15 surge shaping: multiplier 1.5->1.65 / cap
        // 2.2 (slow vehicles need the burst shortening; their
        // surge is 1.5-2.0), but convTgt is capped so the
        // ESTIMATED net pre-drop accel stays ~<=2.5 m/s2 —
        // uncapped, pickup surged 4.36 (30-in-4th) / 3.71
        // (40-55-in-5th) before the drop, a lunge stronger
        // than the gear it was dropping into. Cap drive =
        // 2.42 + gradeA (downhill needs less boost for the
        // same net surge, uphill gets more) + roll-drag
        // estimate below. Loaded factor in estDrive keeps
        // net surge constant loaded vs unloaded.
        const estDrive = s.gearAccel[this.gear - 1]
          * torqueCurve(this.id, kmhNow / s.gearTops[this.gear - 1])
          * this.loadDrive(kmhNow) // Drive28 B31 graded load (was Drive15 boolean taper)
          * this.loadScale;
        // Roll/plough drag estimate (mirrors rollForce below):
        // allowance tracks actual surface drag at this speed,
        // so dirt60 keeps boost (drag ~1.5) while dirt30 is
        // capped (drag ~0.55, surge was 2.74).
        const rollEst = .08 + this.surface.roll * .38
          + (.95 + .85 * this.surface.roll) // Drive16 scrub reshape
            * Math.min(1, this.surface.roll * 3)
            * Math.tanh((Math.abs(this.speed)
              / (22 - 6 * this.surface.roll)) ** 2.3);
        // Drive21: cap unconditional — fresh floor-it surged 4.72
        // BEFORE the drop, ~3.0 after (kickdown read as a sag).
        // Cap 2.42+grade+rollEst keeps straddle pace via rollEst.
        const capDrive = ({ pickup: 2.00, auto: 1.55, truck: 1.70, tractor: 1.45, sedan: 2.00, lorry: 1.70, bike: 2.20, bus: 1.55, ptruck: 1.65, thar: 2.0, rpickup: 2.0, willys: 1.9, ttruck: 1.6 } as any)[this.id] // Drive25 w04 P5 per-vehicle; integrator raised slow caps (P5 1.15/1.25/1.05 starved burst-shortening, surge was .7-.9 vs 2.5 gate)
          + clamp(9.81 * this.grade, -2.5, 2.5) + rollEst;
        convTgt = clamp(Math.min(
          s.gearAccel[convGear - 1] / s.gearAccel[this.gear - 1]
            * (this.id === 'tractor' ? 1.15 : this.id === 'auto' ? 1.06 : 1.18), /* Drive25 w04 P5 */
          capDrive / Math.max(estDrive, .01)), 1, 1.85); // integrator: was 1.45 (P5), slow-vehicle bursts .40-.53s
      }
    }
    this.convBoost += (convTgt - this.convBoost)
      * (1 - Math.exp(-dt / (convTgt > this.convBoost ? .035 : .08)));

    this.liftT = input.throttle < .5 ? this.liftT + dt : 0;
    this.trueLiftT = input.throttle <= .08 ? this.trueLiftT + dt : 0; // Drive51 w06
    // Re-arm: sustained lift, or a brief lift once the last kickdown
    // is >5s old (an early-settle kick must not poison deliberate
    // kickdown for the whole cruise; the adaptive gate, not the
    // disarm, is what stops feather bursts kicking).
    // Drive14: also re-arm 5s after a kick regardless of lift —
    // a feather kick disarmed the box and a deliberate floor
    // starting in a burst phase never re-armed during the hold
    // (drop = never). Feather bursts stay protected by the
    // gates/inhibition above, not by the disarm.
    // Drive15: lift threshold 1.2->0.30s, plus a sustained
    // hold (>=0.35s) re-arms itself. Measured failures:
    // grade+3% auto33 feather-kicked 2.55s before a clean
    // floor; the 0.45s clean lift did not re-arm (needs
    // 1.2s), so the deliberate drop waited for the 5s timer
    // — 2.45s. Dirt+loaded+grade auto32 floored with no lift
    // at all (speed already below band) — 2.33s. Hunt
    // protection is gates/inhibition/feather-hold/snap-gear,
    // not the disarm (which only masked dirt hunt by
    // blocking every second cycle).
    // Verifier fix: sustained-hold/5s re-arm must not re-arm a
    // hold that already kicked — after the redline upshift the
    // snapshot gear matched again and the box hunted 5<->4 for
    // the whole floor-it (24 shifts/8s pickup@65). One kick
    // per continuous hold; lift clears holdKickDone.
    if (this.liftT >= .30
        || (!this.holdKickDone
            && (this.simT - this.lastKickT > 5 || this.kickT >= .35)))
      this.kickArmed = true;
    if (input.throttle > .1) this.liftUpshifts = 0;
    this.brakeT = brakingNow ? this.brakeT + dt : 0;
    // Drive14 bog detection: filtered longitudinal accel while flat
    // out. Decay must be sustained (0.65s, past the shift transient)
    // and road speed must be back inside the lower gear's range
    // (<95% of its top, so the downshift lands below redline with
    // pull in hand) — a car merely topping out in its highest
    // usable gear (speed above the lower top) never triggers.
    // (prevSpeed is this substep's start speed — longitudinal force
    // has not run yet here, so decay is measured across substeps.)
    const instAccel = dt > 0
      ? clamp((this.speed - this.bogPrevSpeed) / dt, -6, 6) : 0;
    this.bogPrevSpeed = this.speed;
    this.bogAccel += (instAccel - this.bogAccel)
      * (1 - Math.exp(-dt / .25));
    // DRIVE16: bog detection was full-throttle only, so a
    // part-throttle loose-surface upshift into a gear that
    // cannot hold speed decayed forever (grass thr.8 peak 60.9
    // settle 52.8 in 5th, field thr.6 peak 34.6 settle 28.3 in
    // 4th — a real auto downshifts and holds). Threshold .55:
    // below that the driver is asking for cruise, not pace.
    const bogging = s.gearTops.length > 1 && this.gear > 1
      && input.throttle > .55 && this.pedal > .5
      && !brakingNow && !input.handbrake && this.shiftT <= 0
      && this.simT - this.lastShiftT > .6
      && kmhNow < s.gearTops[this.gear - 2] * .95
      && this.bogAccel < -.12;
    this.bogT = bogging ? this.bogT + dt : 0;
    // DRIVE18 gear-change audit: the part-throttle grade lug trap.
    // Bog needs thr>.55 AND decay<-.12; coast downshift sits at 30%
    // of the lower top. Between them a part-throttle climb decayed
    // for tens of seconds at idle-ish rpm (truck thr.55 6%: 34->12
    // kmh in 4th over 37s, rpm 881; auto thr.55 6% settled lugging
    // 16.4kmh/1298rpm in 3rd; tractor thr.55 6% 19->5.3 in 3rd).
    // Two halves of one shift map: (a) predicted post-upshift accel
    // (next-gear drive at current pedal minus surface/grade/aero
    // drag, the extDrag estimate the dip floor already used) —
    // a powered part-throttle upshift into a gear that cannot hold
    // speed (pred<-.15) is inhibited, killing the upshift->bog-
    // downshift jolt pair on grades (pickup thr.7 8% 5->6@102 then
    // 6->5 1.2s later). Full throttle exempt (bog+hold own that
    // trap; grass top gear must still be reachable), lift-off
    // exempt (feather walk-up). (b) load downshift: throttle on,
    // not accelerating, speed fallen to 88% of the speed this box
    // upshifted at (same avgPedal factor + landing-rpm floor,
    // mirrored) sustained .45s -> drop one gear with bog-style
    // torque floor. 12% hysteresis under the upshift line, so no
    // immediate re-upshift; feather bands sit far above the line
    // and burst accel resets the timer.
    const vAbsG = Math.abs(this.speed), rollG = this.surface.roll;
    const ploughV0G = 23.4 - 12 * rollG;
    const extDragEst = (.08 + rollG * .38) * Math.tanh(vAbsG / .35)
      + (1.62 + .55 * rollG) * Math.min(1, rollG * 3)
        * Math.tanh((vAbsG / (20 - 8 * rollG)) ** 2.3)
      + (vAbsG > ploughV0G ? .92 * rollG / (rollG + .18)
          * Math.tanh(((vAbsG - ploughV0G) / (3.2 - 2 * rollG)) ** 2) : 0)
      + this.surface.bump * .12 * Math.tanh(vAbsG / .5)
        * Math.min(1, vAbsG / 8)
      + (s.aero ?? s.gearAccel[s.gearAccel.length - 1]) * .8
        / ((Math.min(s.maxKmh, 96) / 3.6) ** 2) * .35 * vAbsG * vAbsG
      + clamp(9.81 * this.grade, -2.5, 2.5);
    const predNextAccel = this.gear < s.gearTops.length
      ? s.gearAccel[this.gear]
          * torqueCurve(this.id, kmhNow / s.gearTops[this.gear])
          * this.loadDrive(kmhNow)
          * this.loadScale * Math.pow(Math.max(this.pedal, 0), PEDAL_EXP[this.id])
        - extDragEst
      : 1;
    const landingFloor = (fromGear: number) => Math.max( // Drive25 w04 P3: 1->2 was pinned 8.1kmh truck/6.9 tractor at every throttle, ~750rpm lug
      fromGear === 1 ? s.idleRpm + .18 * (s.redline - s.idleRpm)
      : fromGear === 2
        ? Math.min(1900, s.idleRpm + .30 * (s.redline - s.idleRpm))
      : fromGear + 1 === s.gearTops.length
        ? Math.min(1900, s.idleRpm + .45 * (s.redline - s.idleRpm))
        : Math.min(1900, s.idleRpm + .35 * (s.redline - s.idleRpm)),
      fromGear + 1 === s.gearTops.length
        && s.gearTops[fromGear] > s.maxKmh * 1.3 ? s.redline * .44 : 0);
    const upKmhPrev = this.gear > 1
      ? Math.max(s.gearTops[this.gear - 2]
            * (.38 + .48 * Math.pow(this.mapPedal, 1.3)),
          landingFloor(this.gear - 1) * s.gearTops[this.gear - 1]
            / s.redline)
      : 0;
    const loadCond = s.gearTops.length > 1 && this.gear > 1
      && input.throttle > .18 && this.pedal > .15
      && !brakingNow && !input.handbrake && this.shiftT <= 0
      && this.simT - this.lastShiftT > 1.0
      && (kmhNow < upKmhPrev * .88 || this.rpm < landingFloor(this.gear - 1)
        || (this.grade > .04 && this.rpm < landingFloor(this.gear - 1) * 1.08)) && this.bogAccel < .01; // Drive22 lug below landing floor
    this.loadT = loadCond ? this.loadT + dt : 0;
    // Upshift hold clears when the reason for it is gone: surface
    // improved materially, driver lifted for a beat (fresh demand
    // re-judged by kickdown/bog), speed ran past the held gear's
    // top (downhill), or the box left the held gear another way.
    if (this.bogHoldGear > 0 && (this.gear !== this.bogHoldGear
        || this.surface.roll < this.bogHoldRoll - .15
        || this.trueLiftT >= 1.2 // Drive51 w06: actual lift, not part throttle
        // Drive27 w03 tractor: crest clear — bog-hold had no grade
        // exit (load-hold does), so a tractor that bogged down on a
        // climb stayed pinned in the low gear past the crest until
        // lift/redline. Grade easing 3pts under the bog grade frees
        // the upshift; dirt-flat bogs (grade ~0) are untouched.
        || (this.id === 'tractor'
            && this.grade < this.bogHoldGrade - .03)
        || kmhNow > s.gearTops[this.bogHoldGear - 1] * 1.08))
      this.bogHoldGear = 0;
    const bogHold = this.bogHoldGear > 0 && this.gear === this.bogHoldGear
      && input.throttle > .5
      && kmhNow < s.gearTops[this.gear - 1] * 1.06;
    // DRIVE19 load-hold clear (see field): the recovered gear is
    // held only while the load that forced the downshift persists.
    // predNextAccel > .30 means the next gear now clearly pulls
    // (grade eased / speed rose into its band) — release before
    // the driver feels a stuck gear. Do not release at .985 of
    // top: that redline exemption upshifted auto 2nd at 35.5/36
    // on 6% thr.55 while pred was still negative, then 3rd decayed
    // and the box hunted (4 shifts/90s). Descent past 1.08x top
    // still clears, matching bog-hold; the taper below keeps a
    // held gear from running away with no rev wall.
    if (this.loadHoldGear > 0 && (this.gear !== this.loadHoldGear
        || this.surface.roll < this.loadHoldRoll - .15
        || this.grade < this.loadHoldGrade - .025
        || this.trueLiftT >= 1.2 // Drive51 w06: actual lift, not part throttle
        || predNextAccel > .30
        || kmhNow > s.gearTops[this.loadHoldGear - 1] * 1.08))
      this.loadHoldGear = 0;
    const loadHold = this.loadHoldGear > 0
      && this.gear === this.loadHoldGear && input.throttle > .08
      && kmhNow < s.gearTops[this.gear - 1] * 1.08;
    if (s.gearTops.length > 1 && this.speed >= 0) {
      if (this.shiftT > 0) this.shiftT -= dt;
      // Force 1st at walking pace (drive9: braking to a stop left the
      // box in 3rd/4th, relaunch bogged).
      else if (kmhNow < 3 && this.gear > 1 && input.throttle <= 0) {
        this.shiftFromGear = this.gear; this.gear = 1; this.shifts++;
        this.shiftT = 0; this.shiftCut = false; this.lastShiftT = this.simT;
      }
      // Part-throttle upshift: threshold reads avgPedal (slow EMA) so
      // binary-W feathering counts as part throttle. Drive9 factor
      // .42+.38*avg^1.5 (was .58+.22*): light-throttle shift rpm
      // ~2400 (was ~3100), and an rpm floor after the shift
      // (~1500-1600, scaled for low-redline vehicles) stops lugging
      // (truck feather 40 cruised 5th @1193rpm). NEVER upshift while
      // braking / throttle<0 / handbrake (drive9: 57-in-3rd + S
      // instantly upshifted 3->4). Lift-off gets at most ONE upshift
      // (was two, killing engine braking); binary feather re-arms
      // that allowance on every W burst, so feather cruise still
      // walks up in the W-off phase.
      else if (!input.handbrake && !brakingNow && input.throttle >= 0
               && this.gear < s.gearTops.length
               // Drive12: no part-throttle/lift-off upshift for 2s
               // after a kickdown (the hunt's return leg), and no
               // redline upshift in the first 0.5s in the kicked gear
               // unless well past its top — a kick landing at 95-99%
               // of the lower gear's top must hold a beat, not bounce.
               && !(input.throttle < .9 && this.simT - this.lastKickT < 2)
               && !(kmhNow >= s.gearTops[this.gear - 1] * .985
                    && this.simT - this.lastKickT < 1.4
                    // Drive14: dwell holds to 108% of top (w4);
                    // bog-recovered gear holds under power (w5).
                    && kmhNow < s.gearTops[this.gear - 1] * 1.12)
               && !bogHold && !loadHold
               // DRIVE18: no powered part-throttle upshift into a
               // gear that cannot hold speed on this grade/surface
               // (predNextAccel above); full throttle, lift-off and
               // redline exempt — at redline the box must shift
               // (no rev wall in the drive model: blocking it ran
               // pickup 3rd to 85kmh/47% past its top), the load
               // downshift line catches the decay after.
               // DRIVE19: -.15 -> -.10 — launch upshifts on a 6%
               // grade at pred -0.12 (auto/truck thr.4) decayed
               // straight back into a load downshift, cycling
               // 1<->2; legit part-throttle upshifts measure
               // pred >= -0.08 (tractor thr.3 3% 1->2) and the
               // load-hold above owns the -0.08 re-upshift case.
               && !(input.throttle > .08 && input.throttle < .99
                    && kmhNow < s.gearTops[this.gear - 1] * .985
                    && predNextAccel < -.04) // Drive21: pred -0.07 decayed back (spec+pedal)
               // Drive15 feather hold (above): no upshift back
               // (part-throttle or redline) while feathering in
               // the kicked gear; a deliberate hold that gains
               // speed out of the band clears it, then normal
               // upshift resumes. Drive16: the avgPedal<.85
               // guard bypassed the hold in exactly the combo
               // cells that need it (avgPedal .85-.94 when the
               // driver is flat-out most of the time just to
               // hold cruise on dirt/grass+loaded+grade) —
               // lift-off upshift at avgPedal .88, sag, re-kick.
               // The clear conditions above (sustained lift,
               // band exit, +4kmh continuous gain, 1.08x top)
               // are the escape, not avgPedal.
               && this.featherHoldGear !== this.gear
               && ((input.throttle < .99
                    && (input.throttle > .08
                        || (input.throttle === 0 && this.liftUpshifts < 1
                            && this.avgPedal > .15
                            // Drive67 lane05 truck (see kickdown
                            // inhibit below): hold gear under
                            // accelerating feather, redline shifts.
                            && !(this.id === 'truck'
                              && this.avgPedal > .48
                              && this.burstInterval < .65)))
                    && this.simT - this.lastShiftT > 0.9 // Drive25 w04 P3 anti-hunt lockout (was 1.4)
                    && kmhNow >= s.gearTops[this.gear - 1]
                       * (.38 + .48 * Math.pow(this.mapPedal, 1.3))
                    && s.redline * kmhNow / s.gearTops[this.gear]
                       // Landing-rpm floor, scaled by gear (flat
                       // ~1350-1550 forced tractor/truck 1->2 at
                       // 97-99% of gear top); overdrive floor keeps
                       // feather cruise <=65 in pickup 5th. Shared
                       // with the DRIVE18 load downshift above.
                       >= landingFloor(this.gear))
                   || kmhNow >= s.gearTops[this.gear - 1] * .985)) {
        const redlineUp = kmhNow >= s.gearTops[this.gear - 1] * .985;
        if (input.throttle === 0) this.liftUpshifts++;
        if (redlineUp && input.throttle > .85) this.kickArmed = false;
        this.shiftFromGear = this.gear;
        // Drive14: torque interruption scales with throttle. Was a
        // zero floor + 1.35*shiftS window at EVERY throttle: gentle
        // thr.25 upshifts sagged accel below zero for 0.42-0.52s
        // (pickup) / 0.63-0.80s (auto/truck/tractor) — the car
        // visibly slowed on every part-throttle shift, the opposite
        // of a converter auto (0.2-0.4s, torque mostly carried).
        // Floor .06 full-throttle (deep cut, perceptible) rising to
        // ~.25 at thr.25; window 1.35*shiftS full -> ~1.0 part.
        // shiftThr reads avgPedal too: a lift-off upshift inside
        // binary-W feathering must not hand the next W burst a
        // half-open torque path (duty-50% cruise 75->79kmh).
        this.shiftThr = clamp(Math.max(input.throttle,
          this.avgPedal), 0, 1); this.shiftIsUp = true;
        this.gear++; this.shifts++; this.shiftCut = true;
        // Drive15: dip was window 1.35*shiftS + slow torque ramps
        // + .06 floor = dipHalf .57-.67 tractor/truck, 5->6 pickup
        // aMin -.43 (drag at 126 against a dead torque path).
        // Converter autos carry torque through the shift (floor
        // ~.28 pickup full-throttle), manuals (tractor/truck)
        // cut deeper but the window shrinks ~30% so the pause
        // reads as a shift, not a stall. Floor bonus scales with
        // thr^2 so part-throttle/feather floors barely move.
        // Pickup low-gear dips were already in the auto band
        // (.35-.42s); only 5->6 (weak 6th + aero drag) and the
        // manuals were long, so pickup/auto windows barely move
        // (0-60/0-100 gates) and manuals shrink most.
        // Drive16 dip grading: the fixed floor ignored external
        // drag, so on dirt/grass/grade the cut torque path left
        // roll/plough/grade/aero (~1.5-2.3 m/s2) unopposed:
        // loaded-dirt pickup 3->4 aMin -1.18, grass -1.82,
        // truck 4->5 dipHalf .52s tar. A real box (converter
        // carrying torque, or a fast manual shift under load)
        // grades the interruption to the load: floor rises so
        // the dip bottoms near -0.28 m/s2 (jolt + rpm step
        // kept, no negative-accel lurch), capped so the cut
        // stays perceptible, and the window shrinks under high
        // drag. Full-throttle only (smoothstep on shiftThr):
        // part-throttle/feather floors are Drive14-tuned and a
        // carried torque path there speeds duty cruise.
        const extDrag = extDragEst; // DRIVE18: hoisted above
        const driveNext = s.gearAccel[this.gear - 1]
          * torqueCurve(this.id, kmhNow / s.gearTops[this.gear - 1])
          * this.loadDrive(kmhNow)
          * this.loadScale;
        const converter = this.id === 'pickup' || this.id === 'auto';
        const floorNeed = clamp((extDrag - .28) / Math.max(driveNext, .01),
          0, converter ? .65 : .58);
        const loadBlend = smooth01(.6, .95, this.shiftThr);
        // Drive42 w03: manual window must read heavy. Was .60 for
        // tractor/truck, which erased shiftS (.34/.36 vs pickup
        // .24): every box cut torque for ~0.21s at full throttle.
        // Tractor .88 / truck .80 of shiftS = .30/.29s windows;
        // pickup/auto bit-identical, floors unchanged (dip depth
        // same, duration longer — a manual pause, not a hole).
        const winF = (this.id === 'pickup' ? .88 - .30 * (1 - this.shiftThr) /* Drive25 w04 P4 */
          : this.id === 'auto' ? .82 - .26 * (1 - this.shiftThr)
          : this.id === 'tractor' ? .88 - .20 * (1 - this.shiftThr)
          // Drive59 w02 truck manual: .80->.92 of shiftS (.29->.33s
          // window) — with 1.75x drive the pause must read as a
          // heavy lever throw between shoves, not a blip.
          : .92 - .18 * (1 - this.shiftThr))
          * (1 - .25 * clamp((extDrag - .5) / 1.5, 0, 1) * loadBlend);
        this.shiftT = s.shiftS * winF;
        const floorBase = this.id === 'pickup' ? .38
          : this.id === 'auto' ? .36
          : this.id === 'truck' ? .18 : .26; // Drive25 w04 P4: dip perceptible, not a hole. Drive59 w02 truck .30->.18: deeper cut against the stronger gears (dip accel ~0.5 vs ~2.4 pre-shift), floorNeed still bounds it above -0.28 on loose/grade
        // DRIVE19 part-throttle dip grading: floorNeed targets
        // aMin -0.28 at FULL pedal and loadBlend is 0 below
        // shiftThr .6, so powered part-throttle overdrive shifts
        // sagged hard (pickup thr.55 5->6 aMin -0.23, dipHalf
        // 1.12s; truck thr.55 4->5 -0.16). A converter/manual box
        // at part throttle carries torque: floor rises so the dip
        // bottoms near -0.10 against the part-throttle drive
        // actually available (driveNext x shiftThr^1.25). Powered
        // shifts only (lift-off/feather floors unchanged — a
        // carried torque path there speeds duty cruise), fading
        // out as shiftThr approaches full so the full-throttle
        // cut and its gates are untouched.
        const partFloor = input.throttle > .08
          ? clamp((extDrag - .10) / Math.max(driveNext
              * Math.pow(Math.max(this.shiftThr, .15), PEDAL_EXP[this.id]), .01),
              0, converter ? .65 : .58)
            * (converter ? .85 : .65) * (1 - loadBlend)
          : 0;
        this.shiftTorqueFloor = Math.max(
          .18 + .50 * (1 - this.shiftThr) ** 1.5 /* Drive25 w04 P4 part-thr carry */
            + floorBase * this.shiftThr ** 2,
          floorNeed * loadBlend, partFloor);
        this.lastShiftT = this.simT;
      } else if (this.bogT >= .65) {
        // Drive14 bog downshift: flat out yet slowing in a gear the
        // surface/grade/load cannot sustain (dirt 5th decayed
        // 86.7->~73 forever, loaded grass 4th 57.1->50.9, +3% dirt
        // 86.7->62.9 — kickdown was disarmed by the redline upshift
        // and coast downshift sits at 30% of the lower top, so the
        // trap never escaped). Drop one gear with kickdown-style
        // torque floor, then HOLD that gear under power (bogHold
        // above) until surface/lift/downhill clears it. Still
        // bogging in the recovered gear re-triggers after the
        // shift transient, so a steep loose grade walks down.
        const floor = clamp(s.gearAccel[this.gear - 1]
          / s.gearAccel[this.gear - 2] * .92, .3, .95);
        this.shiftFromGear = this.gear; this.gear--;
        this.shiftT = Math.max(s.shiftS * .2,
          (this.torqueScale - floor) * s.shiftS * .6);
        this.shifts++; this.shiftCut = true;
        this.shiftTorqueFloor = floor; this.lastShiftT = this.simT;
        this.lastKickT = this.simT; this.kickArmed = false;
        this.bogHoldGear = this.gear; this.bogHoldRoll = this.surface.roll;
        this.bogHoldGrade = this.grade; // Drive27 w03 (tractor crest clear)
        this.bogT = 0;
      } else if (this.gear > 1 && !input.handbrake && !brakingNow
               && this.kickArmed && kickDue
               // Drive67 lane05 truck: no kickdown within 1.4s of an
               // upshift while avgPedal says accelerating feather
               // (duty>=.7 avgPedal>=.54, fixed tap rhythm; cruise
               // feather avgPedal <=.32, so a
               // deliberate floor from cruise still drops in ~.25s).
               // Before: lift-off/redline upshift paired with a
               // kickdown 0.4s later every gear under tap-W accel
               // (17 shifts/20s at duty .7, accel dip sawtooth,
               // mean accel 20-50kmh 0.67 vs 1.06 duty-scaled).
               // Converter boost still surges in the held gear.
               && !(this.id === 'truck' && this.shiftIsUp
                    && this.avgPedal > .48
                    && this.burstInterval < .65
                    && this.simT - this.lastShiftT < 1.4)
               && this.kickSnapGear === this.gear
               && this.kickSnapKmh / s.gearTops[this.gear - 1] < .90) {
        // Kickdown to the LOWEST VALID gear, validity judged at
        // FLOOR-TIME on the snapshot (drive12): the old kmh/0.88
        // window checked after the dwell was a dead zone at most
        // cruise speeds — tractor 25 (3rd top 26), auto 35 (2nd top
        // 36), truck 25/40/55 all sat above kmh/0.88, and dwell
        // acceleration carried borderline cells out of the window
        // before the gate opened. Window widened to ~1.00 of the
        // lower gear's top (landing at 95-99% redline is a real
        // brief kick; the 0.5s redline dwell + 2s upshift inhibit
        // above stop the bounce). Still never into a gear whose top
        // is under road speed (auto 40-in-3rd, pickup 60-in-4th
        // stay — ratio-gap cells where no lower gear exists below
        // redline and the current gear is already in its power band).
        // Torque floor .85: converter never fully lets go.
        // Drive14: prefer landing <=97.5% of target top (pickup
        // 40-in-5th kicked to 2nd at 99% redline and upshifted
        // back 0.1s later); 1.001 fallback keeps borderline cells
        // (auto 35, tractor 25) kicking to their only valid gear.
        const target = kickTargetFor(this.kickSnapGear, this.kickSnapKmh); // Drive25 w04 P5 (snapshot semantics kept)
        if (target < this.gear) {
          // Torque floor scaled to the gear jump (drive13): post-kick
          // accel (target gear x floor) lands just under pre-kick
          // boosted accel, and the shift window lasts long enough
          // for torqueScale to ramp down to the floor — a fixed .85
          // floor + .2*shiftS window left torqueScale ~1.1 at the
          // gear switch, an accel step (jerk >100 on multi-gear
          // kicks). Floor caps at 1.0 (accel continuity).
          // Drive15: floor factor .92->.68 — with surge capped
          // ~2.5 the .92 floor made the shift dip ~0.2 m/s2
          // (mushy, no jolt; blend product barely moves);
          // .68 restores a ~0.6 dip + recovery ramp while rpm
          // step is unchanged. Slow vehicles still cap at .95.
          const floor = clamp(s.gearAccel[this.gear - 1] * this.convBoost
            / s.gearAccel[target - 1] * .78, .3, .95); // Drive25 w04 P5
          this.shiftIsUp = false;
          this.shiftFromGear = this.gear; this.gear = target;
          this.shiftT = Math.max(s.shiftS * .2,
            (this.torqueScale - floor) * s.shiftS * .6);
          this.shiftDur = this.shiftT;
          this.shifts++; this.shiftCut = true;
          this.shiftTorqueFloor = floor; this.lastShiftT = this.simT;
          this.lastKickT = this.simT; this.pendingKickT = this.simT;
          this.kickArmed = false; this.kickT = 0; this.holdKickDone = true;
          // Drive15: heavy-feather/bog context (avgPedal>=.6:
          // driver mostly flat-out just to hold cruise on
          // dirt/grade/load) — hold the kicked gear from the
          // kick itself; lift-based detection misses these
          // because the W burst runs >.7s past the kick.
          if (this.avgPedal >= .6) {
            this.featherHoldGear = target;
            this.inhibitKmh = kmhNow; this.fastInhibited = true;
            // Drive16 sticky hold: kick under near-full average
            // demand (cruise at the lower gear's top on
            // grass/dirt+loaded: auto36/truck42) proves the
            // higher gear unsustainable — the redline clear
            // above must not upshift back into it and restart
            // the decay/re-kick cycle. Gain/band/lift clears
            // still escape if the surface improves.
            this.featherHoldSticky = this.avgPedal >= .9;
          }
        }
      } else if (this.loadT >= .45) {
        // DRIVE18 load downshift (see loadCond above): part-throttle
        // grade/surface lug — drop one gear, bog-style torque floor
        // so accel hands over without a step, rpm steps up audibly.
        const floor = clamp(s.gearAccel[this.gear - 1]
          / s.gearAccel[this.gear - 2] * .92, .3, .95);
        this.shiftFromGear = this.gear; this.shiftIsUp = false;
        this.gear--; this.shifts++; this.shiftCut = true;
        this.shiftT = Math.max(s.shiftS * .2,
          (this.torqueScale - floor) * s.shiftS * .6);
        this.shiftDur = this.shiftT;
        this.shiftTorqueFloor = floor; this.lastShiftT = this.simT;
        this.loadT = 0;
        // DRIVE19: hold the recovered gear (anti-hunt, see field).
        this.loadHoldGear = this.gear;
        this.loadHoldGrade = this.grade;
        this.loadHoldRoll = this.surface.roll;
      } else if (this.gear > 1 && !input.handbrake
               && ((brakingNow && this.brakeT >= .35
                    && this.simT - this.lastShiftT >= .35
                    // Drive44 w05: braking downshift at .75 of the
                    // lower gear's top (was .62). At .62 braking
                    // 120->66 for the village curve stayed in 5th
                    // (5->4 only @54), so apex gear was wrong and
                    // exit W paid a kickdown + speed sag mid-curve
                    // (66->61 before pulling). A real auto steps
                    // down under braking to keep the engine in
                    // its band: .75 lands 5->4 @66 (apex-ready,
                    // ~75% of 4th), 4->3 @43, 3->2 @30, 2->1 @18
                    // pickup. Hysteresis vs upshift (4->5 @87)
                    // stays wide; coast/feather thresholds and
                    // the tractor descent hold are untouched
                    // (braking branch only). Engine-braking step
                    // is ramped by engFilt (pedal<.1 under S).
                    // Drive55 w06: .75 put the 5->4 line at
                    // exactly 66.0 — the taught curve speed — so
                    // releasing S at 66 left apex gear to entry
                    // speed luck (W-accel entries 90/120 stayed
                    // 5th, 100/110 dropped to 4th; release at
                    // 67-68 always 5th, exit W paid kickdown).
                    // .80 completes the downshift at 70.4, just
                    // above the curve-speed band, so braking to
                    // the sign speed always lands apex-ready in
                    // 4th (~80% of its top, still wide of the
                    // 87 upshift). Same ratio other classes:
                    // truck 5->4 @48, auto 3->2 @28.8. No grip
                    // change: brake/lat caps untouched.
                    && kmhNow < s.gearTops[this.gear - 2] * (this.id === 'auto' ? .86 : .80)) /* Drive91 auto 3-speed wide ratios (59/33) + shorter 2nd: .80 landed 3->2 @26.4, apex 28 stayed 3rd; .86 -> @28.4 apex-ready */
                   || (!brakingNow && this.simT - this.lastShiftT > 1.2
                       && kmhNow < s.gearTops[this.gear - 2]
                          * (this.id === 'tractor' && this.grade < -.02
                              // Drive32 w67: a manual tractor box
                              // holds its gear on a descent; the
                              // car-auto coast threshold (.62 of
                              // lower top on lift) compounded the
                              // engine braking into a 3->2->1
                              // cascade to crawl. .30 still steps
                              // down near a stop. Braking branch
                              // above unchanged; flat/other
                              // vehicles bit-identical.
                              ? .30 : .42 + .20 * smooth01(.15, .05,
                              this.avgPedal))))) {
        // Downshift: under sustained braking step down every ~0.35s
        // (lockout) so a 60-0 stop ends in 1st ready to relaunch.
        // DRIVE18 coast threshold: was .38/.30 of the lower top —
        // rpm pinned at idle for the whole coast (truck 43kmh in
        // 5th downshifted at 23/16/11/6, rpm ~700; pickup coasted
        // 122->59 in 6th with no downshift at all). Now graded by
        // avgPedal: .30 while feathering (a flat .44 sat inside
        // the 25/40kmh feather bands: 16-17 hunt shifts/25s),
        // rising to .50 on sustained lift, landing ~half redline
        // with progressive engine-braking steps like a real box.
        this.shiftFromGear = this.gear; this.shiftIsUp = false;
        this.gear--; this.shiftT = s.shiftS * .7; this.shifts++; this.lastShiftT = this.simT;
        this.shiftTorqueFloor = 0;
        this.shiftCut = input.throttle > .1; // coast downshift: no dead pedal
      }
    }
    const shifting = this.shiftT > 0 && this.shiftCut;
    // DRIVE4 shaped shift: torque ramps out over ~70ms and back over
    // ~90ms with a small re-engage overshoot (the jolt), instead of a
    // square-wave cut (jerk 214m/s3, worse than the pedal-step limit).
    if (this.wasShifting && !shifting && this.shiftIsUp && this.shiftThr > .6) this.boostT = .16; // Drive60 w02 re-engage surge
    this.wasShifting = shifting;
    if (this.boostT > 0) this.boostT -= dt;
    const torqueTgt = shifting ? this.shiftTorqueFloor
      : (this.boostT > 0 ? 1 + .12 * Math.min(1, this.shiftThr) : 1) * this.convBoost; // Drive60 w02 graded surge 1.12 full thr
    // Drive12 jerk budget: accel swing across a shift is ~3.5m/s2
    // (pickup 1->2), so jerk <15 needs the torque ramp stretched to
    // ~0.30s out / ~0.35s back (scaled by shiftS: tractor/truck
    // shift slower and swing less). Was .14/.16 = 27.1m/s3 measured.
    // RPM step + 1.08 re-engage overshoot (the jolt) are kept, just
    // shaped over the longer ramp; upshift cut window extended
    // (shiftT*1.35 above) so the cut still completes and accel
    // still dips negative mid-shift.
    // Kickdown (floor > 0): torque falls ~2x faster so the floor is
    // reached inside the short window without a long accel sag
    // (analog-feather strong accel was .42-.45s, limit .35s).
    // Drive14: upshift ramp quickens at part throttle (w11);
    // converter-unlock chase faster (w4, kickdown drop limiter).
    const torqueRate = dt / (Math.max(s.shiftS, .18)
      * (shifting
        ? (this.shiftIsUp
             ? (this.id === 'pickup' ? .80 - .30 * (1 - this.shiftThr)
                : this.id === 'auto' ? .70 - .25 * (1 - this.shiftThr)
                // Drive42 w03: manual cut ramp was .55*shiftS
                // (~0.19s, same as pickup .80*.24) and recovery
                // .45*shiftS was the FASTEST of any box — the
                // heavy boxes shifted quickest. Tractor/truck
                // cut divisors .80/.72 (ramp ~0.27/0.26s);
                // jerk headroom is large (swing ~1 m/s2).
                : this.id === 'tractor' ? .80 - .15 * (1 - this.shiftThr)
                : .72 - .15 * (1 - this.shiftThr))
           : this.shiftTorqueFloor > 0 ? .57 : 1.25)
        // Drive15: converter torque chase .45->.24 pre-kick
        // (burst shortening; surge cap bounds jerk), scaled
        // to an absolute rate (slow-shift tractor/truck were
        // chase-limited, bursts .32s+), but .50 for post-shift
        // recovery — the fast chase there made a one-frame
        // +0.77 m/s2 re-engage step (jerk 46).
        : this.convBoost > 1.05
          ? (this.simT - this.lastShiftT < .35 ? .50
             : (this.burstDurs.length >= 2 || this.snapAvgPedal >= .12)
               ? .24 * Math.min(1, .24 / Math.max(s.shiftS, .18))
               : .45)
        : this.shiftIsUp
          ? (this.id === 'pickup' ? (this.shiftFromGear === 1 ? 1.45 : .95) - .22 * (1 - this.shiftThr) /* integrator: recovery jerk 22.2->~19; Drive79 laneM bite shifted 1->2 phase (jerk 22), 1->2 recovery divisor .95->1.45 only (fleet-wide broke slalom rms) */
             : this.id === 'auto' ? .70 - .20 * (1 - this.shiftThr)
             // Drive42 w03: manual re-engage .62/.58 (was .45).
             : this.id === 'tractor' ? .62 - .12 * (1 - this.shiftThr)
             : .58 - .12 * (1 - this.shiftThr)) : 1.45)); // Drive25 w04 P4 recovery
    this.torqueScale += Math.max(-torqueRate,
      Math.min(torqueRate, torqueTgt - this.torqueScale));
    // RPM: proportional to speed in gear; clutch slip flare at launch;
    // CVT scooter flares toward redline under throttle.
    if (this.id === 'cycle') this.rpm = 0;
    else if (s.gearTops.length === 1) { // CVT
      // DRIVE18: was .25+.75*max(speedFrac, thr*.8) — parked idle
      // read 2925rpm (spec 1400), full throttle screamed a flat
      // 6585rpm from 15 to 43kmh with no sweep, and coast at
      // 47kmh still read 6457. Variator rpm now blends throttle
      // demand with road speed: true idle parked, ~4330@15 /
      // 5365@30 / 6830@50 full throttle (audible build), coast
      // falls with speed (~4780@50 decaying).
      const tgt = s.idleRpm + (s.redline - s.idleRpm) *
        clamp(.26 * Math.max(0, input.throttle)
          // Drive79 laneM centrifugal-clutch engagement flare:
          // revs jump to the bite point (~.48 frac) on throttle
          // from rest instead of idling up with road speed,
          // fading out by 20kmh where the variator law owns it.
          + .22 * Math.max(0, input.throttle)
            * Math.max(0, 1 - kmhNow / 20)
          + .62 * Math.pow(Math.min(1, kmhNow / s.maxKmh), 1.25), 0, 1); // Drive25 w04 P6
      this.rpm += (tgt - this.rpm) * Math.min(1, dt * (tgt > this.rpm ? 6 : 3)); // Drive22 CVT pitch lag
    } else if (this.speed < 0) {
      // Reverse rpm (drive9: was dead — idle at 2km/h, 1083 @5): flares
      // with reverse throttle and |speed|, ~1800-2200 at the rev cap.
      const revTop = Math.min(2100, s.redline * .85);
      const frac = Math.min(1, .3 * Math.max(0, -input.throttle)
        + .85 * kmhNow / s.revKmh);
      const tgt = s.idleRpm + (revTop - s.idleRpm) * frac;
      this.rpm += (tgt - this.rpm) * Math.min(1, dt * 10);
    } else {
      const inGear = s.redline * kmhNow / s.gearTops[this.gear - 1]
        * (1 + (this.convBoost - 1) * .35); // Drive25 w04 P6 converter flare
      // Drive8: clutch flare RISES with road speed then hands over to
      // inGear (both monotonic => no launch bog dip; old flare fell
      // as speed rose, rpm dipped while accelerating).
      // Drive14: flare tapers above 1st — it held pickup part-
      // throttle 1->2 rpm at 2181 (drop only ~330, inaudible step);
      // converter slip cushions launch, it does not erase the
      // gear-change pitch drop once rolling in 2nd+.
      // Drive79 laneM bite flare (Ratin: basic sound 3-4s): was
      // capped at .42 redline x (.3+.7*kmh/12) — at standstill
      // only 30% of that, so rpm sat near idle (truck 832@.5s)
      // while the car pulled. Revs now flare straight to the
      // per-class bite/stall point (LAUNCH_BITE.biteFrac) on
      // throttle, rising slightly with road speed until inGear
      // overtakes (max() below, monotonic, no bog dip); gate
      // widened 11kmh -> 75% of 1st top so the handover is the
      // crossing, not a cutoff. Part throttle flares lower.
      const clutchRaw = input.throttle > 0
          && kmhNow < s.gearTops[0] * .75
        ? s.idleRpm + (s.redline * LAUNCH_BITE[this.id].biteFrac
            - s.idleRpm) * (.40 + .60 * input.throttle)
          * (1 + .18 * Math.min(1, kmhNow / 12)) : 0;
      // DRIVE18: taper .45 masked the rpm step of low-speed
      // downshifts under throttle (truck grade 4->3 read
      // 881->881rpm, shift inaudible). Converter boxes keep some
      // slip (.30), manuals are locked (.15) — landing rpm now
      // sits near true in-gear rpm and steps read both ways.
      const clutch = this.gear > 1 && clutchRaw > 0
        ? s.idleRpm + (clutchRaw - s.idleRpm)
          * (this.id === 'pickup' || this.id === 'auto' ? .30 : .15)
        : clutchRaw;
      const tgt = Math.max(s.idleRpm, Math.min(s.redline, Math.max(inGear, clutch)));
      // rpm falls fast on upshift (clutch), rises with speed otherwise
      this.rpm += (tgt - this.rpm) * Math.min(1, dt * (shifting ? 7 : tgt < this.rpm ? 9 : 12)); // Drive25 w04 P6: pitch arrives with pull, not before
    }

    // Drive58 w04: burnout revs — engine held against the front
    // brakes flares toward the top of 1st, not launch-clutch rpm.
    // Drive65 laneC: target .78 was never reached — the normal
    // in-gear/clutch pull above (dt*9..12 toward ~launch rpm)
    // fought the dt*25 flare to a .63-frac equilibrium on every
    // vehicle (truck 1851/2600rpm, pickup 3593/5200), so W+S
    // sounded held-back, not GTA. Flare now targets .88 and
    // blends at dt*60*burnout (the burnout-intensity ramp,
    // tau .16s, is the smoothing), so revs actually arrive;
    // on S-release the normal pull resumes from the flare,
    // giving the launch its rev hang. No limiter bounce yet.
    if (this.burnout > .01 && this.id !== 'cycle') {
      const tgt = s.idleRpm + (s.redline - s.idleRpm) * .88;
      this.rpm += (tgt - this.rpm)
        * Math.min(1, dt * 60) * this.burnout;
    }
    // Drive69 lane09 rev limiter: bounce, don't drone. Active
    // only where rpm is HELD at the ceiling — burnout flare
    // (frac ~.88) or top gear past .92 frac (tractor governor /
    // sedan top-end; every other gaadi caps below .92 in top).
    // Mid-gear redline still upshifts untouched, so launch/shift
    // traces are bit-identical. Cut phase pulls rpm toward a
    // lower frac at LIMITER_HZ; the burnout/in-gear pull above
    // fights it, so equilibrium bounce is ~3-4 frac points
    // (pickup ~145 rpm @10 Hz, tractor ~65 rpm @5.5 Hz) — pitch
    // chop + HUD bar bounce, floor stays >=.84 frac in burnout
    // (Drive65 >=.80 flare gate holds at every phase).
    this.limiterOn = false;
    if (this.id !== 'cycle' && s.gearTops.length > 1
        && input.throttle > .5 && LIMITER_HZ[this.id] > 0) {
      const frac = (this.rpm - s.idleRpm) / (s.redline - s.idleRpm);
      const burning = this.burnout > .5;
      const held = burning ? frac > .80
        : this.gear >= s.gearTops.length && frac > .92;
      if (held) {
        this.limiterPhase += dt * LIMITER_HZ[this.id];
        const cut = this.limiterPhase % 1 < .45;
        this.limiterOn = cut;
        const hi = burning ? .88 : .985;
        const diesel = this.id === 'tractor' || this.id === 'truck'
          || this.id === 'lorry';
        const tgt = s.idleRpm + (s.redline - s.idleRpm)
          * (cut ? hi - (diesel ? .055 : .085) : hi);
        this.rpm += (tgt - this.rpm) * Math.min(1, dt * 38);
      } else this.limiterPhase = 0;
    }

    // --- longitudinal demand (drive10): branches compute tyre force
    // demand per axle (accel units, mass cancels) + external accel
    // (aero/grade/rolling). The tyre model below clamps demand to the
    // friction ellipse, so braking/throttle in a turn costs lateral
    // grip and handbrake saturates the rear — no authored scrub.
    const P = PARAMS[this.id];
    const vx = this.speed;
    const beta = Math.atan2(this.vy, Math.max(Math.abs(vx), .001));
    const betaDeg = beta * 180 / Math.PI;
    const lowCommit = this.id !== 'bike' && this.id !== 'scooter'
      && input.handbrake && input.throttle > 0
      && !input.brake && !input.burnout && !hbBeatsBurnout
      && Math.abs(input.steer) > .3 && s.driftGain >= .25
      && vx >= 1.2 && vx < 4.5
      && (this.driftDir === 0 || input.steer * this.driftDir > 0);
    // DRIVE14: filtered |beta| growth rate (rad/s) for transient
    // yaw damping below; clamped so legacy slip writes (hijack/
    // switch teleports) cannot spike it.
    const betaRateInst = clamp(
      (Math.abs(beta) - Math.abs(this.betaPrev)) / Math.max(dt, 1e-4), -2, 2);
    this.betaRateF += (betaRateInst - this.betaRateF)
      * (1 - Math.exp(-dt / .05));
    this.betaPrev = beta;
    if (this.id === 'cycle') {
      // DRIVE16 effort ODE: W held (or the down-phase of a tap)
      // fills effort toward the cruise level .23*throttle (analog
      // partial throttle = gentler cruise); effort above cruise
      // (tap sprint) decays back toward it, effort with no input
      // decays to 0 — both tau 1.15s, so
      // stopping tapping coasts down smoothly instead of hitting
      // the old -1.5 m/s2 target-speed wall (31.6->23.1kmh in 2s).
      // Drive28 B31: a heavy load on the carrier wobbles on its
      // own (floor rises with load ratio, only while rolling);
      // mash wobble still decays to that floor, empty to 0.
      const loadWob = clamp((this.loadRatio - .15) * .35, 0, .55)
        * smooth01(.5, 2.5, Math.abs(vx));
      this.wobble = Math.max(loadWob, this.wobble - dt * .9);
      this.tapAge += dt;
      // Drive32 v05: pedalling against S-brake/reverse/Space stored
      // sprint effort (cadence .68 after 3s tap+brake) and launched
      // the cycle to 8kmh on release with no input. Braking kills
      // effort fast; taps during braking cannot bank a launch.
      const braking = input.throttle < 0 || input.brake || input.handbrake;
      this.brakeHold = braking;
      // Hold-W cruise .23 -> .30 (2026-12-25). .23 settled ~14.8 km/h,
      // under the 4.6 m/s foot sprint (16.6 km/h), so holding lost to
      // mashing Space. .30 settles ~19 km/h (above that sprint) and
      // stays under a 1 Hz tap, so the ladder is unchanged: hold makes
      // par, tap (2.5 Hz ~32 km/h) is still the gold attempt.
      const cruise = braking ? 0
        : input.throttle > 0 ? .30 * Math.min(1, input.throttle) : 0;
      // DRIVE17: effort persistence tau 1.15 -> 1.32s. Between
      // taps effort leaked toward 0/cruise, so mean effort (and
      // uphill speed, linear in power) stepped hard with tap
      // frequency; a rider's effort does not vanish in the
      // 0.3s gap of a 2Hz stroke. Longer persistence lifts
      // low-frequency mean effort most, compressing the
      // frequency response flat and uphill alike.
      const tau = this.cadence < cruise ? .30
        : braking ? .15
        // Drive32 v05 coast: no stroke for >.7s and W up = rider
        // stopped pedalling; effort must die (tau .35) instead of
        // ghost-driving 27->24.5kmh over 4s. Between taps at
        // >=1.2Hz the gap is <.83s, so the ladder is untouched.
        : cruise === 0 && this.tapAge > .7 ? .35 : 1.32; // DRIVE19 .55: hold launch 8kmh@4s, full-lock 6.2 (crawl-stall gate)
      this.cadence += (cruise - this.cadence) * (1 - Math.exp(-dt / tau));
      if (cruise === 0 && this.cadence < .001) this.cadence = 0; // DRIVE19: snap ate each 120Hz substep's rise when cruise<.067 (analog thr<.29 dead, cadence pinned 0)
    }
    // Drive12: aero drag is physical, it does not shrink because
    // the speed cap rose — reference speed capped at 96 keeps
    // dragK (and coast/feather/brake-to-stop) identical to drive11
    // for the pickup; top speed is drag+taper limited, not free.
    // Drive13: drag scale is spec.aero when set, NOT gearAccel[last]
    // — coupling them made raising top-gear power raise drag in
    // lockstep, so equilibrium top speed could never move.
    const dragK = (s.aero ?? s.gearAccel[s.gearAccel.length - 1]) * .8
      / ((Math.min(s.maxKmh, 96) / 3.6) ** 2) * .35;
    const drag = dragK * vx * Math.abs(vx);
    const gradeA = clamp(9.81 * this.grade, -2.5, 2.5);
    // DRIVE16 airborne authority: wheelLoads 0 = tyre in the air.
    // Old ext floor (.15+.85*load, min .15) left every patch ~15%
    // capacity airborne: full steer at 50kmh still turned the car
    // 10deg in 1s, S-brake still decelled ~1.5m/s2, Space+steer
    // rotated 18deg (drift assist has no tyre at all). Now ext
    // fades to 0 as load -> 0 (unchanged at load>=.25, so partial
    // unload/cornering traces are untouched), contactK (mean load,
    // full by .35 so one-axle-airborne gates keep their meaning)
    // gates the non-tyre terms below (roll drag, yaw/vy damping,
    // drift assist via rDot), and landing recovery is graded by
    // load returning through the fade instead of a step.
    const contactK = this.wheelLoadsIn
      ? smooth01(0, .35, (this.wheelLoadsIn[0] + this.wheelLoadsIn[1]
          + this.wheelLoadsIn[2] + this.wheelLoadsIn[3]) / 4) : 1;
    const extOf = (i: number, axleLoad: number) => this.wheelLoadsIn
      ? clamp(.15 + .85 * this.wheelLoadsIn[i], .15, 1.6)
        * smooth01(0, .25, this.wheelLoadsIn[i])
      : .7 + .3 * clamp(axleLoad, .55, 1.45);
    const braking = brakingNow && vx > 0;
    // DRIVE15 residual pedal: after key-up the shaped pedal is still
    // travelling back — its force must keep acting (that is the
    // release shaping), including against a W tip-in, until ~zero.
    // DRIVE16 residual only on release-to-coast/light throttle:
    // full W after rocking out of reverse re-bit the decaying
    // pedal at vx>.05 (accel +3.3 -> -0.2 step).
    const residualBrake = !brakingNow && this.brakePedal > .02
      && vx > .05 && this.brakeService; // Drive21 latch, was throttle<.5 cliff
    if (!brakingNow && !residualBrake) this.absPulse *= Math.exp(-dt / .05);
    // DRIVE19 tap grading: beta build is back-loaded (beta ~0 for
    // .2s while yaw builds, then ignites), so release timing was
    // binary — pickup betaPk 2.3deg @.15s tap vs 13.0 @.2s (70kmh),
    // 2.2 @.2 vs 13.1 @.25 (40kmh), then a dip @.4s (15.4->10.7).
    // A short press now leaves a .8s tail: rear stays loose and
    // the initiation PD keeps working toward a duration-graded
    // beta target (.1s~4deg, .2s~7, .3s~9.5, .5s~13), so tap
    // length grades rotation like GTA. Holds >=.85s (established
    // drift) get no tail: exit behaviour unchanged.
    if (input.handbrake) {
      // Drive32 w41 initiation: handbrake bite was back-loaded
      // (hbRamp tau .10 + rear tau .11 + beta-rate brake: pickup
      // beta@.3s ~1deg, t10 .60-1.05s vs GTA ~.3s bite). With
      // steer+throttle intent on a drift vehicle the ramp attacks
      // at tau .05; straight Space (no steer) bit-identical.
      this.hbRamp = Math.min(1, this.hbRamp + dt
        / (s.driftGain >= .25 && Math.abs(input.steer) > .3
            && input.throttle > 0 ? .05 : .10));
      if (!this.hbWas) this.hbEntryKmh = Math.abs(vx) * 3.6;
      this.hbHoldT += dt; this.hbTailT = 0;
    } else {
      if (this.hbWas && this.hbHoldT > .04 && this.hbHoldT < .85
          && Math.abs(vx) > 6 && s.driftGain >= .25
          && Math.abs(this.steer) > .1
          && input.throttle > .2 // Drive25 5f: no off-throttle tail rotation
          && (this.driftDir === 0 || Math.sign(this.steer) === this.driftDir)) {
        this.hbTailT = .8;
        this.hbTailDir = Math.sign(this.steer);
        this.hbTailTarget = (this.id === 'pickup' ? .258 : .24) * Math.pow( // Drive86 longer wb rotation
          smooth01(.03, .55, this.hbHoldT), .6);
      }
      this.hbHoldT = 0;
      this.hbRamp = Math.max(0, this.hbRamp - dt / .14);
      // Counter-steer after a tap is the player's catch: cancel
      // the tail at once or the loose rear pumps beta past the
      // tap target before the front can check it (pk 15.6 @.3s).
      if (this.hbTailT > 0 && this.steer * this.hbTailDir < -.1)
        this.hbTailT = 0;
      if (this.hbTailT > 0) this.hbTailT = Math.max(0, this.hbTailT - dt);
    }
    this.hbWas = input.handbrake;
    // Drive97 village-speed donut decay (Ratin: drift keeps
    // circling at village speed): Drive89/91 decay was gated
    // smooth01(32,42,hbEntryKmh), so a <=32kmh entry held
    // W+A+Space circled forever by design, and neutral-steer
    // W+Space had scrub/tax but no hold-time decay at all
    // (neutralK fed yaw indefinitely). Now: fast entry keeps
    // the Drive91 window bit-identical; village entry decays
    // later and gentler (4.2-7.0s, x.85) so the player still
    // gets about one full circle before the locked rear wins;
    // 32-42kmh blends. Any non-countering wheel (into-steer
    // or centred) decays; counter-hold is exempt (sustainable
    // but bleeding, Drive93/94) and the W+S+A burnout donut
    // (no handbrake) stays the sustainable circle. Computed
    // here, before every reader this step, so no reset needed:
    // hbHoldT=0 on release makes it 0.
    const hbEntryK = smooth01(32, 42, this.hbEntryKmh);
    this.hbHoldDecay = input.handbrake && input.throttle > 0
        && this.driftDir !== 0
        && this.steer * this.driftDir > -.08
      ? hbEntryK * smooth01(2.8, 4.6, this.hbHoldT)
        + (1 - hbEntryK) * .85 * smooth01(4.2, 7.0, this.hbHoldT)
      : 0;
    // --- Drive12 surface grip + braking (audit item 5), Drive13
    // off-road retune. Main's SURF grip (1 tarmac/.82 dirt/.72
    // grass/.6 field) is nominal: loose-surface tyre mu falls
    // faster than nominal once the patch is slipping/ploughing,
    // so effective mu scales with grip^1.3 (was grip^2: field mu
    // .31 capped rear drive at ~1.4 m/s^2, so the field top was a
    // 26.6 km/h crawl and full lock @40 ploughed R49.7). Now
    // pickup mu ~.97/.72/.59/.45 (bump included): full-lock R@40
    // orders tarmac 20.1 < dirt 22.5 < grass 27.0 < field 36.4 m,
    // and braking 60-0 still orders 20.2 < 21.1 < 24.7 < 31.6 m.
    // Drive14 per-tyre: wsurf[i] is the surface under tyre i (FL
    // FR RL RR); centre-sample mode repeats `surface` four times.
    // `uniform` (all four equal, incl. centre mode) takes the old
    // scalar formulas verbatim — tarmac traces bit-identical.
    // Non-uniform: aggregates are means of the per-tyre effective
    // values (muSurf/surfGripEff/roll/rollForce), and each tyre's
    // patch capacity below uses its own muWheel[i]/rollI[i].
    const wsurf = this.wheelSurfaces
      ?? [this.surface, this.surface, this.surface, this.surface];
    const uniform = wsurf.every(w => w.grip === wsurf[0].grip
      && w.roll === wsurf[0].roll && w.bump === wsurf[0].bump);
    // Drive58 w06: clamp 1.3->2.0 — grip >1.3 only occurs via
    // water.ts harsh-torque claw rut bite (surface grip <=1,
    // rut-capped .68 pre-multiplier); at 1.3 the claw's bite
    // was silently discarded and truck bank equilibrium never
    // broke (stuck s=1.93 at 70 s attempt, grade .283).
    const effI = wsurf.map(w => clamp(w.grip, 0, 2.0) ** 1.30);
    const bumpMuI = wsurf.map(w => 1 - .12 * Math.max(0, w.bump - .12)
      * Math.min(1, Math.abs(vx) / 12));
    const surfGripEff = uniform ? effI[0]
      : (effI[0] + effI[1] + effI[2] + effI[3]) / 4;
    const bumpMu = bumpMuI[0];
    const off = OFFROAD[this.id];
    const rollMean = (wsurf[0].roll + wsurf[1].roll + wsurf[2].roll + wsurf[3].roll) / 4;
    const offMuF = 1 + (off.mu - 1) * rollMean; // Drive21: 1 on tarmac
    const muSurf = s.gripG * 1.14 * this.loadMu()
      * this.loadScale * surfGripEff * bumpMu * offMuF
      * (this.wheelLoadsIn ? 1
         : .55 + .45 * clamp((this.axleLoadF + this.axleLoadR) / 2, .55, 1.45));
    // Per-tyre mu: muSurf's common factors with each tyre's own
    // grip/bump (muSurf itself is the uniform/aggregate value).
    // Uniform:
    // pinned to muSurf so patch capacities are bit-identical.
    const muCommon = s.gripG * 1.14 * this.loadMu()
      * this.loadScale * offMuF
      * (this.wheelLoadsIn ? 1
         : .55 + .45 * clamp((this.axleLoadF + this.axleLoadR) / 2, .55, 1.45));
    const muWheel = uniform ? [muSurf, muSurf, muSurf, muSurf]
      : effI.map((e, i) => muCommon * e * bumpMuI[i]);
    const muSurfAgg = uniform ? muSurf
      : (muWheel[0] + muWheel[1] + muWheel[2] + muWheel[3]) / 4;
    // Drive15 per-patch caps (Drive14 worst #7: brakeCap and the
    // steering delta cap still read the MEAN patch mu, TC read
    // muSurf = mean eff x FL bump, handbrake/driveBoost read mean
    // eff). Patch loads mirror the tyre loop (axPrev/ayPrev load
    // transfer, ext factor, load sensitivity) so caps follow the
    // loaded patches: brakeCap = sum of patch capX, latCap from
    // the LIMITING axle's load-weighted mu (front grass/rear
    // tarmac understeers at grass lat, not mean lat; rear grass
    // no longer lets the tarmac front demand a spin), roll drag
    // load-weighted per patch below. Uniform keeps every old
    // scalar formula verbatim (bit-identical traces).
    const patchFz = [0, 0, 0, 0], patchSens = [0, 0, 0, 0];
    {
      const fzF0w = P.wf * 9.81 / 2, fzR0w = (1 - P.wf) * 9.81 / 2;
      const dLongW = this.axPrev * P.cgH / s.wheelbase / 2;
      const dLatFW = s.track > .2
        ? this.ayPrev * (P.cgH / s.track) * P.rollShareF * .5 : 0;
      const dLatRW = s.track > .2
        ? this.ayPrev * (P.cgH / s.track) * (1 - P.rollShareF) * .5 : 0;
      const fzBaseW = [fzF0w - dLongW - dLatFW, fzF0w - dLongW + dLatFW,
                        fzR0w + dLongW - dLatRW, fzR0w + dLongW + dLatRW];
      for (let i = 0; i < 4; i++) {
        const ext = extOf(i, i < 2 ? this.axleLoadF : this.axleLoadR);
        patchFz[i] = Math.max(.02, fzBaseW[i] * ext);
        patchSens[i] = clamp(1 - .12 * (patchFz[i] / (i < 2 ? fzF0w : fzR0w) - 1),
          .7, 1.15);
      }
    }
    const patchW = patchFz.map((f, i) => f * patchSens[i]);
    const axleAgg = (vals: number[], j: number) =>
      (vals[j] * patchW[j] + vals[j + 1] * patchW[j + 1])
      / Math.max(patchW[j] + patchW[j + 1], 1e-6);
    const muAxleF = axleAgg(muWheel, 0), muAxleR = axleAgg(muWheel, 2);
    const rollAxleF = axleAgg(wsurf.map(w => w.roll), 0);
    const rollAxleR = axleAgg(wsurf.map(w => w.roll), 2);
    const effAxleF = axleAgg(effI, 0), effAxleR = axleAgg(effI, 2);
    const frontLimits = muAxleF <= muAxleR;
    const muLat = frontLimits ? muAxleF : muAxleR;
    const effLat = frontLimits ? effAxleF : effAxleR;
    const rollLat = frontLimits ? rollAxleF : rollAxleR;
    const effFront = (effI[0] + effI[1]) / 2; // exact when uniform
    const effRear = (effI[2] + effI[3]) / 2;
    // Hard ceiling on TOTAL service-brake decel (tyres + surface
    // drag): the old model stacked uncapped rolling resistance on
    // top of brake demand, so field stopped 27% SHORTER than tarmac
    // and 96-0 in a field averaged 1.09g. Brake demand below is net
    // of drag and capped here, so stopping distance orders
    // tarmac < dirt < grass < field at any entry speed.
    // Drive15: total patch longitudinal capacity (load transfer
    // puts the front patches in charge: front-grass stops longer
    // than rear-grass, mean mu had them near-equal). ext norm
    // mirrors brakeDemand's absCapSum (no double-counting
    // suspension compression already in muWheel's load factor).
    const brakeCap = uniform ? muSurfAgg * 9.81
      : (muWheel[0] * patchW[0] + muWheel[1] * patchW[1]
         + muWheel[2] * patchW[2] + muWheel[3] * patchW[3])
        / Math.max(1, (patchFz[0] + patchFz[1] + patchFz[2] + patchFz[3])
          / 9.81);
    // Surface drag / tyre connection: base ploughing resistance
    // (.08 tarmac, ~.21 dirt, ~.35 grass, ~.46 field m/s^2) plus
    // a saturating scrub whose rise speed falls with roll
    // (K 17.2 dirt / 14.4 grass / 12 field m/s, tanh of v^2.3 so
    // the wall arrives late but firm): small at crawl speed so a
    // field launch still moves, saturating so entering a field
    // at 96 scrubs at ~.34g, not >1g. Drive13 pickup probe
    // (full throttle, settled): 0-40 tarmac 3.85 / dirt 4.35 /
    // grass 6.33 s (was 12.4), tops 151.5 / 76.8 (4th, below the
    // 80.8 upshift) / 51.3 (peak 57.2, settles in 4th) / field
    // 38.7 km/h (was 26.6; 0-30 in 6.6 s, still heavy). Coast
    // 50 km/h for 3 s bleeds to 43.2 / 34.0 / 29.4 / 24.8.
    // Drive14 (plough wall below + bog downshift): 0-40 3.78 /
    // 4.27 / 6.23 s, tops peak=settle 175 / 79.9 (4th) / 58.5
    // (4th) / 38.7, dirt 60-70 3.57 s; coast unchanged except
    // field 24.1. Before: dirt peak 86.7 decayed in 5th, grass
    // topped ~80.
    // This drag is what the tyres feel coasting/driving; under
    // braking it is counted INSIDE brakeCap, never stacked.
    // Drive14: roll/rollForce aggregate = mean of per-tyre values;
    // uniform shortcut keeps the scalar formula bit-identical
    // (wsurf[0] is the shared surface; centre mode = this.surface).
    // Per-tyre plough wall (w5): high-speed soil/spray resistance,
    // onset falls with roll (69kmh dirt/54 grass/41 field), zero
    // on tarmac; each surface equilibrates inside a holdable gear
    // instead of peaking past a shift then bog-decaying.
    const roll = uniform ? wsurf[0].roll
      : (wsurf[0].roll + wsurf[1].roll + wsurf[2].roll + wsurf[3].roll) / 4;
    // DRIVE16 off-road held speed (Drive15 worst #6): sustained
    // full-throttle settle was dirt 79.9 / grass 58.3 / field
    // 37.7 km/h = 46/33/22% of the 175 tarmac top — grass drag
    // saturated ~2.35 m/s2 (Crr ~.24, mud) where dry grass is
    // ~.5-.8 and a dirt road ~.3-.5; entering grass at 130 the
    // car decayed to 45% and part-throttle dirt bogged in 5th
    // (thr.8 peak 60.9 settle 54.9 vs thr1 79.9). Reshape, not
    // just cut: scrub ceiling down ~25% and its rise later
    // (scrubK up), plough wall onset later (dirt 69->78, grass
    // 54->63, field 41->50 km/h) but coefficient kept, and
    // roughness drag now grows with roll^2 so the ploughed
    // field stays heavy at speed. Entry scrub at 96-170 and
    // coast-down are preserved (wall still firm), mid-speed
    // equilibrium rises to a believable fraction of road speed.
    // Tarmac (roll 0) is numerically identical.
    const rollForceI = wsurf.map(w => {
      // Drive72 lane09 mid-roll scrub cut (Ratin: offroad really
      // slow). Measured HEAD: grass scrub ceiling 1.55 m/s2
      // (Crr ~.16, deep mud) on top of roll*.38 + bump — pickup
      // grass accel@60 was 0.04 m/s2, coast bleed 1.79 m/s2 @60,
      // part-throttle (tap-W feather) grass top 38.6. Dry grass/
      // dirt-track Crr is ~.04-.08, not mud. Scrub x.72 for
      // roll<=.75 (kharanja/kachcha/patri/grass — the ground you
      // actually drive offroad on), easing back to x1 by roll
      // 1.15 so crop/ploughed/sand/mud/johad/water stay heavy and
      // the bog/canal identity is preserved. Plough wall, base
      // rolling and bump terms unchanged; tarmac (roll 0) exact.
      const scrubK72 = .72 + .28 * smooth01(.75, 1.15, w.roll);
      // Drive72 integrator reconcile lane02 firm-soil: deep firm
      // surfaces only (crop/ploughed roll>=.95, grip>.50) — lane09
      // scrubK72 owns mid-roll, so grass is NOT double-cut; mud/
      // sand/water (grip<=.50) firmK=0, stuck honesty untouched.
      const firmK = smooth01(.50, .66, w.grip)
        * smooth01(.75, .95, w.roll);
      const scrubMax = (.95 + .85 * w.roll) * Math.min(1, w.roll * 3)
        * scrubK72 * (1 - .36 * firmK); // Drive93 firm-soil up: crop/ploughed cliff (sedan crop 0-30 8.0 top47, auto 14.6/33); sand/mud/johad firmK=0, stuck honesty unchanged
      const scrubK = 22 - 6 * w.roll; // rise speed m/s
      const ploughV0 = 26 - 12 * w.roll; // m/s
      const plough = .92 * w.roll / (w.roll + .18) * (1 - .30 * firmK) // Drive93
        * (Math.abs(vx) > ploughV0
          ? Math.tanh(((Math.abs(vx) - ploughV0) / (3.2 - 2 * w.roll)) ** 2)
          : 0);
      const scrub = scrubMax * Math.tanh((Math.abs(vx) / scrubK) ** 2.3)
        + plough;
      // DRIVE16: car-calibrated plough/scrub at full strength made
      // dirt/grass/field hold-W identical to tarmac only because
      // the old target-speed wall overpowered it; with power-based
      // pedalling it would cap a cycle at ~9kmh in a field and
      // ~15 on dirt. A narrow cycle tyre at walking pace does not
      // plough like a truck tyre: scale .75 (tarmac Crr ~.007,
      // dirt/grass/field grade the top speed instead of a wall).
      // Drive21: base .08 keeps cycle .75; roll terms take off.drag
      // Drive72 lane09: bump base (.12) keeps its HEAD per-gaadi
      // scale (old OFFROAD.drag values, frozen) instead of the new
      // soil drag, so offroad identity cannot leak onto tarmac —
      // unscaled bump moved truck 4->5 dip jerk 6->39 (cap-taper
      // timing) and pickup pucca top 157.13->157.19.
      const bumpK = { pickup: 1, cycle: .75, tractor: .55, scooter: 1.35,
        auto: 1.25, truck: .82, sedan: 1.15, lorry: .72, bike: 1.30, bus: .70, ptruck: .75, thar: .90, rpickup: 1.0, willys: .95, ttruck: .72 }[this.id];
      return -.08 * Math.tanh(vx / .35) * (this.id === 'cycle' ? .75 : 1)
        - w.bump * .12 * bumpK * Math.tanh(vx / .5)
          * Math.min(1, Math.abs(vx) / 8)
        + (-(w.roll * .38) * Math.tanh(vx / .35)
          - Math.sign(vx) * scrub
          - w.bump * .35 * w.roll * w.roll * (1 - .36 * firmK) // Drive93
            * Math.tanh(vx / .5) * Math.min(1, Math.abs(vx) / 8)) * off.drag;
    });
    // Drive15: drag is load-weighted per patch (a loaded outside
    // tyre ploughs harder than its unloaded inside partner; the
    // /4 split over-yawed inside-loose corners into the turn).
    const fzSumW = patchFz[0] + patchFz[1] + patchFz[2] + patchFz[3];
    const rollForce = uniform ? rollForceI[0]
      : (patchFz[0] * rollForceI[0] + patchFz[1] * rollForceI[1]
         + patchFz[2] * rollForceI[2] + patchFz[3] * rollForceI[3])
        / Math.max(fzSumW, 1e-6);
    // Drive14 yaw moment from per-tyre drag asymmetry: each tyre
    // contributes its load-weighted drag at its lateral offset;
    // the loose side drags harder and pulls the nose toward it
    // (straddle pull). M = -leftOff * fx (left tyre pushed/
    // dragged forward rotates nose right). Uniform: zero.
    const halfTrack = Math.max(0, s.track) / 2;
    const rollMoment = uniform ? 0
      : -halfTrack * (patchFz[0] * rollForceI[0] - patchFz[1] * rollForceI[1]
        + patchFz[2] * rollForceI[2] - patchFz[3] * rollForceI[3])
        / Math.max(fzSumW, 1e-6);
    const aExt = -drag - gradeA + rollForce * contactK; // DRIVE16
    // External drag magnitude opposing motion (aero + surface),
    // excluding grade: gravity helping/hindering a stop is real.
    const extDragMag = Math.abs(rollForce) * contactK + Math.abs(drag);
    // Engine drive accel at full pedal (gearbox/torque curve/taper,
    // drive9 shape) and engine braking, shared by drive/handbrake.
    const aGear = shifting ? this.shiftFromGear : this.gear;
    const inGearFrac = s.gearTops.length > 1
      ? Math.min(1, kmhNow / s.gearTops[aGear - 1]) : .7;
    // Drive14 kick blend: during a kickdown window drive accel
    // blends old gear -> target gear in step with torqueScale's
    // ramp convBoost -> floor, so the product hands over
    // continuously (old*conv -> target*floor = old*conv*.92).
    // Before, aGear stayed on the old gear all window then
    // stepped to the target at window end at the same
    // torqueScale: a one-frame accel step, jerk 68-86 m/s3 on
    // pickup multi-gear kicks. Upshift needs no blend (torque
    // ramps to 0, step is 0->0). RPM step + accel dip/recover
    // (the jolt) are unchanged, just shaped.
    let gearDrive = s.gearAccel[aGear - 1] * torqueCurve(this.id, inGearFrac);
    if (shifting && this.shiftTorqueFloor > 0 && this.shiftDur > 0
        && this.gear !== this.shiftFromGear) {
      const p = clamp(1 - this.shiftT / this.shiftDur, 0, 1);
      const toFrac = Math.min(1, kmhNow / s.gearTops[this.gear - 1]);
      const toDrive = s.gearAccel[this.gear - 1] * torqueCurve(this.id, toFrac);
      gearDrive += (toDrive - gearDrive) * (p * p * (3 - 2 * p));
    }
    // DRIVE16 cycle drive = pedal power, not a speed wall: force
    // = min(launch cap, P/(v+.45) * surge) with P = 4.6*e^1.12
    // W/kg (game-strong rider: ~180W at hold-W cruise e=.50,
    // ~260W tap sprint e~.72 mean, 85kg rider+cycle+load;
    // literal 125W cruise took 14s to reach 20kmh — dead feel).
    // Equilibrium is where power meets aero+rolling+grade, so climbs, surfaces and load all
    // bite (before: hold-W did 18.0kmh up an 8% grade and on
    // grass, 0-30kmh tap sprint took 3.1s at 3.3 m/s2 peak).
    // Pure constant power approaches cruise with a ~12s tail
    // (hold-W was still at 16kmh after 12s), so surge boosts
    // force below the effort's cruise speed — a rider pushing
    // to get up to speed, settling once there. Launch cap
    // .55+1.6e keeps standing-start torque human.
    // DRIVE17: cap gains standing-pedal grade compensation
    // (+0.9*e*gradeA uphill). On a 12% grade the old cap at
    // hold effort (1.35) barely beat grade+rolling (1.24), so
    // hold/1.5Hz crawled at 3.7/4.3kmh after 10s while 2Hz
    // (cap 1.55+) broke away to 9.9 — a stall-threshold cliff,
    // not graded effort. A climbing rider stands on the pedals:
    // low-speed torque rises with the grade, power still sets
    // the equilibrium speed. Flat/downhill cap unchanged;
    // parked-hold branch (throttle 0) and rollback assist read
    // the same driveA and only gain margin.
    let driveA = this.id === 'cycle'
      ? Math.min(1.05 + 1.9 * this.cadence
            + .9 * this.cadence * Math.max(0, gradeA),
          // Drive63 lane08: tap-W settled 28.5@30s (2.5Hz) vs the 32
          // spec. Sprint shoulder on pedal power, cadence-gated so
          // hold-W (cad .30) and <=1.5Hz taps are bit-identical and
          // only a real sprint cadence (>=.45, ~2Hz+) gains power;
          // mash still pays the wobble tax below.
          4.4 * (1 + .48 * smooth01(.45, .75, this.cadence))
            * this.cadence ** 1.28 * (1 - .42 * this.wobble) /* Drive22 mash tax; Drive63 .38->.42 so mash cannot ride the sprint shoulder */
            * (1 / (1 + .85 * Math.min(this.loadRatio, 1.2))) /* Drive28 B31 graded cycle load */ / (Math.max(vx, 0) + .45)
            * (1 + 3.2 * Math.max(0,
                1 - Math.max(vx, 0) / (2.2 + 4.5 * this.cadence))
              + 2.2 * Math.max(0, /* Drive22 flat sprint build-up; 2026-12-25 surge floor 2.2->3.4 so hold-W clears the 16.6 km/h sprint by 10s without moving the 30s tap shoulder */
                1 - Math.max(vx, 0) / (3.4 + 7.0 * this.cadence))
              * clamp(1 - Math.max(0, gradeA) / .8, 0, 1)))
      : gearDrive
        // Drive15: loaded cut tapers with speed (.78 launch ->
        // .90 by 75kmh): mass costs launch accel, but top-end
        // pull is power/aero/plough-limited, so a flat .78 put
        // loaded-dirt equilibrium at 71.9 and 60-70 took 15.5s
        // asymptotic. Unloaded numbers bit-identical.
        * this.loadDrive(kmhNow)
        * this.loadScale
        * (.7 + .3 * clamp(this.axleLoadR, .55, 1.45))
        // Drive14 converter multiplication at part throttle/low
        // speed (stall torque ratio): bottom of pedal was dead
        // (thr.15 pickup 1.9kmh@4s, tractor thr.4 could not climb
        // 5%). Scaled by (1-pedal) so full-throttle launch peak /
        // 0-100 are untouched.
        * (1 + (.05 + .30 * (1 - this.pedal))
             * Math.max(0, 1 - kmhNow / 12))
        // Drive79 laneM clutch/converter bite torque (see
        // LAUNCH_BITE): 1st gear only, scaled by the filtered
        // pedal (jerk-safe, part-throttle bite grades down),
        // fading to zero by 60% of 1st top so mid-gear pull,
        // shift points and top speed are untouched. Scooter
        // centrifugal-clutch engagement fades by 18kmh.
        * (1 + (LAUNCH_BITE[this.id].gain
             // Burnout S-release: stored wheel speed + hot rubber
             // bite harder than a plain start (launchT window).
             + .12 * clamp(this.launchT / .9, 0, 1))
             * clamp(this.pedal, 0, 1)
             * (aGear === 1
                ? clamp(1 - kmhNow / (s.gearTops.length > 1
                    ? .6 * s.gearTops[0] : 18), 0, 1) : 0))
        // Drive27 w03 tractor hill torque (governor droop / torque
        // backup): 1st-gear launch drive was 1.30*.86*1.05 = 1.17
        // m/s2, so full throttle stalled/rolled back from a stop on
        // ~11% — a creep-gear diesel is traction-limited nearer
        // 20%. Uphill-only reserve in 1st (+38% max) / 2nd (+21%),
        // ramping in 2->12% grade, fading out by 14kmh so flat and
        // cruise numbers are bit-identical and 3rd/4th still lug
        // and load-downshift on a climb (heavy, not magic). Launch
        // net now ~+0.48 @12%, +0.18 @15%, stall ~18-20%; rolling at
        // peak torque 1st holds ~20%. predNextAccel deliberately
        // excludes the reserve: the box holds the low gear on a
        // climb unless the next gear clearly pulls without it.
        * (this.id === 'tractor' && aGear <= 2
            // Drive32 v04: reserve .38 was under-claimed — full
            // throttle from a stop rolled BACK on 20% (-1.1kmh,
            // -3.3m/12s) and loaded dirt 15% failed, though a
            // creep-gear diesel is traction-limited nearer 25%.
            // .62 in 1st (fade by 11kmh, so 15% settles ~10 not
            // cruise), 2nd keeps .55 of it. Flat/cruise/3rd-4th
            // bit-identical (grade+gear+speed gated).
            ? 1 + .62 * (aGear === 1 ? 1 : .55)
                * smooth01(.02, .16, this.grade)
                * clamp(1 - kmhNow / 11, 0, 1)
            : 1)
        // Drive63 lane12 truck/lorry low-range bank torque
        // (Ratin: canal truck escapes with torque). Before:
        // full W from rest failed at >=30% grade (rolled back
        // -1.7kmh; part-throttle -3.7kmh) — a stopped truck on
        // the canal bank face had no torque answer at all, only
        // the >9s silt claw. Same shape as the tractor reserve:
        // grade-gated (.06->.30, flat launch bit-identical),
        // 1st gear (2nd keeps .45), fading out by 8kmh so it
        // is crawl torque, not road speed. It multiplies INTO
        // driveA before the extDriveScale open-diff cap below,
        // so deep mud/water (cap <<1 + suction + stall) still
        // sticks honestly; on a grippy bank the patch cap is
        // the limit, as it should be.
        * ((this.id === 'truck' || this.id === 'lorry') && aGear <= 2
            ? 1 + (this.id === 'truck' ? .55 : .85)
                * (aGear === 1 ? 1 : .45)
                * smooth01(.06, .30, this.grade)
                * clamp(1 - kmhNow / 8, 0, 1)
            : 1);
    // Drive14 rev limiter in a bog-held gear: downhill pull would
    // otherwise run the held gear ~7% past its top, clear the
    // hold, upshift into the bog and hunt 4<->5 every ~10s
    // (measured sustained -4% dirt). Taper drive past the gear
    // top so held speed settles ~2% over; a genuinely steep
    // descent still runs past 1.08x top and clears the hold.
    // Drive32 w10: open-diff cap — buried driven patch caps axle
    // torque for both wheels (water.ts driveScale; 1 = dry).
    driveA *= clamp(isFinite(this.extDriveScale) ? this.extDriveScale : 1, 0, 4.6); // Drive37 low-range + Drive58 w06 harsh-torque claw (water.ts; >1.35 only after >9s sustained full throttle in silt)
    // Drive126 thar tarmac-slower: Drive91 3rd-gear torque (2.04
    // vs rpickup 1.92) wins the 44-66 band, so full-W 0-60 is
    // 7.47 against rpickup 7.55. gearAccel is shared with crop
    // (equilibrium in 3rd, top 63.7) — a table cut moves offroad.
    // Tarmac only (pucca roll 0; kharanja .18 and worse stay),
    // straight-line only (handbrake drift feed reads driveA),
    // fading across 3rd and out by 70 so 0-40, johad and the
    // top-end are untouched.
    if (this.id === 'thar' && this.surface.roll < .05
        && Math.abs(input.steer) < .02 && !input.handbrake) {
      const band = smooth01(43, 50, kmhNow) * (1 - smooth01(62, 70, kmhNow));
      driveA *= 1 - .14 * band;
    }
    // Same taper on a load-held gear. Without it the .985 redline
    // exemption was the only thing stopping 2nd running past its
    // top, and that exemption was the 3<->2 hunt. Settles ~2% over
    // top; a real descent still exceeds 1.08x and clears the hold.
    if ((this.bogHoldGear === this.gear || this.loadHoldGear === this.gear)
        && s.gearTops.length > 1
        && kmhNow > s.gearTops[this.gear - 1])
      driveA *= clamp(1 - (kmhNow / s.gearTops[this.gear - 1] - 1) * 10,
        .3, 1);
    const topFrac = kmhNow / s.maxKmh;
    // Drive12: taper .5->.25 — with physical drag restored, the
    // old taper made the 152 cap unreachable (equilibrium ~145);
    // gentler taper + drag still gives a soft, honest top end.
    // (taper applied at driveTerm below; driveA stays raw for the
    // handbrake drift feed — DRIVE16, see cvtTaper)
    // DRIVE16 grade: scooter CVT drive was flat to a hard 58 cap,
    // so the cap masked gravity — full throttle settled 58.0 flat,
    // 58.0 at +5% and 57.8 at +10% (20s), downhill gained nothing.
    // A small CVT is power-limited: thrust falls with road speed,
    // so equilibrium is power/drag/grade-set below the cap uphill
    // and past it downhill (cap bonus below). Flat settle ~56.
    // DRIVE17: 56.3 flat vs 58 spec — the taper tail, not power,
    // was the limit (drive .58 vs drag+roll .68 at 58), while
    // +10% settle 46.6 (topFrac .80) was right. Variator
    // shoulder: +.07 thrust bump localised to topFrac .86-1.0,
    // fading out by 1.10 so downhill equilibria/cap are as
    // Drive16 and +10% (bump 0) is bit-identical; flat settles
    // ~58, 0-40 untouched (bump 0 below 50kmh).
    // Applied to driveTerm only, not driveA: the handbrake drift
    // feed reads driveA and its initiation calibration (trace
    // gentle-initiation beta) must not move with road-power taper.
    // Drive63 lane08: Drive25 taper settled flat at 54.9 vs the 62
    // spec (Ratin: top speed never arrives). Variator shoulder:
    // max() of the old fall and a gentler tail that only wins past
    // topFrac .70 (43km/h), so launch/0-40/+10% settle (~43) are
    // bit-identical, drive at 55 rises .27->.57 of gearAccel (real
    // pull through the old wall), flat settles at the 62 spec, and
    // the tail rejoins the old curve by topFrac 1.17 so -10%
    // downhill (~72.8) is unchanged. Monotonic: max of two falls.
    const cvtTaper = this.id === 'scooter'
      ? Math.max(1 - .80 * smooth01(.42, 1.05, topFrac), // Drive79 laneA ex-lane04: 40-60 wheeze, launch untouched
          .68 - .60 * smooth01(.78, 1.30, topFrac))
      : topFrac > .88 ? 1 - .25 * ((topFrac - .88) / .12) ** 2 : 1;
    const driveRaw = driveA * cvtTaper * Math.pow(this.pedal, PEDAL_EXP[this.id]) * this.torqueScale; // Drive21 per-vehicle pedal exp
    // Drive79 laneA torque slew limit (Ratin: acceleration too
    // drastic): drive torque may RISE at most slew m/s3 — a real
    // throttle/clutch/converter builds torque over ~0.3s, it does
    // not step. Launch jerk was 13-15 m/s3 fleet-wide; slew caps
    // it ~8-11 while 0-40 barely moves (pedal/avgPedal guards,
    // gear logic and lift-off/shift-cut falls are untouched:
    // falling drive passes instantly). Kickdown converter boost
    // gets a faster slew so the deliberate floor-it still surges.
    // Speed-gated: full limit at launch/town tip-in (where the
    // drastic shove was felt), x3 by 55kmh so a rolling kickdown
    // keeps its jolt and straddle/slalom drive response is the
    // calibrated one (trace Drive14/18/22 cells).
    const slewGate = 1 + 2 * smooth01(30, 60, Math.abs(this.speed) * 3.6);
    // Drive86 lane-driving torque shape (Ratin 20:47: acceleration
    // too drastic YET gear1 too slow, torque feel missing). The
    // linear slew made a(t) a ramp: pickup a@.1s 1.19 -> a@.3s
    // 3.07 -> peak 3.73@.7s — nothing, then a surge, then sag.
    // A clutch/converter bites: fast build to ~half torque, then
    // a slower build to peak (concave). Gear1/low-speed/full-W
    // only: slew x1.85 at zero build fading to x.62 at full
    // build, so bite arrives ~.1s sooner while the final surge
    // into peak is gentler than the old linear ramp. Rolling
    // tip-in, part throttle, kickdown and lift-off untouched.
    const biteShape = this.gear === 1 && input.throttle > .85
        && Math.abs(this.speed) * 3.6 < 28 && driveRaw > this.driveSlew
        // Firm surface only: bite in johad clay dug sedan in
        // (escape matrix) and let thar traverse where it must
        // bog — mud wants feathered torque, tarmac wants bite.
        && this.extDriveScale >= .99 && this.surface.grip >= .9
        && driveRaw > .1
      ? (() => { const f = clamp(this.driveSlew / driveRaw, 0, 1);
          // Drive90 S-build blended by class: soft first frame,
          // strong mid build (bite by .1s, was ~40% of peak),
          // gentle final surge into a trimmed peak. Fast gaadis
          // (slew 10-11) blend less — full S pushed their
          // jerkBite 13.9->16.8 past the Drive86 cap 15; slow
          // gaadis (auto/bus/lorry, gear1 3-4s class) take it
          // whole. Truck jerkSurge-capped at base, shape only.
          const k = { pickup: .35, bike: .42, truck: .45, /* Drive91 jerkBite cap15: .55 gave 15.7/15.2 */ sedan: .70,
            thar: .70, rpickup: .70, willys: .72, ttruck: .78 }[this.id as string] ?? 1; // Drive91: a@.1 was 38-55% of peak, peak@.8-.95s (dead-then-surge); deeper S-build, peak/jerk caps unchanged
          return (1 - k) * (1.85 - 1.23 * f)
            + k * (.85 + 3.1 * f * (1 - f) - .28 * f); })() : 1;
    const slew = (this.convBoost > 1.05 ? 16
      : { pickup: 10.6, sedan: 9, bike: 11, /* Drive91 jerkBite 15.1->cap15 */ scooter: 6.5, auto: 7,
          truck: 8.5, lorry: 7.5, tractor: 7, cycle: 99, bus: 7.5, ptruck: 8, thar: 10, rpickup: 10.5, willys: 9, ttruck: 7.5 }[this.id])
      * slewGate * biteShape
      * (input.throttle > .85 ? 1 : 2.4) * dt; // analog part-throttle already metered; full-W step shaped
    this.driveSlew = driveRaw > this.driveSlew
      ? Math.min(driveRaw, this.driveSlew + slew) : driveRaw;
    let driveTerm = this.driveSlew; // laneA slew, then lane02 bike trim below
    // Drive78 lane02 bike turn-in throttle trim: held W+A from
    // ~40kmh climbed 39.7->46 in the first second (sim) while
    // lat sat .69 vs .76 coast — speed climb widens R=v^2/latg
    // faster than yaw builds, so the arc runs wide even though
    // the settled ceiling is fine. Friction-circle honesty:
    // at deep lock with lat already working, cap drive demand
    // (first second only, decaying with press age) so the
    // rear patch keeps lateral reserve and speed holds near
    // entry. Straight-line, partial-lock, handbrake/drift and
    // held-speed settled tests are untouched (steer/ay gated).
    if (this.id === 'bike' && input.throttle > 0 && !input.handbrake
        && this.driftDir === 0 && vx > 0) {
      const trimK = smooth01(.5, .9, Math.abs(this.steer))
        * smooth01(3.0, 5.2, Math.abs(this.ayPrev))
        * smooth01(24, 32, kmhNow) * (1 - smooth01(54, 64, kmhNow))
        * Math.exp(-this.bikeTurnT / .9); // fully transient: settled W spot pins bit-identical
      if (trimK > 0) driveTerm = Math.min(driveTerm,
        driveTerm * (1 - trimK) + 1.30 * trimK);
      // Curve-top entry hold. The transient trim above is fully
      // off by 64 (smooth01 54-64). Free W+full lock then climbs
      // 64->71 through 3rd/4th and the arc leaves the road
      // (steering-margin bike@64 outMax 4.0 > 3.0) even though
      // the same entry pinned at 64 stays inside (~0.5m). Shed
      // the excess drive once deep lock is already working above
      // the curve-top so speed cannot climb through the corner.
      // Opens above 64.15: pinned-64 steady/needLock/trace and
      // the <=45kmh turn-in pins (R 21.8 / climb 45.3) stay
      // bit-identical. Handbrake/drift excluded by the guard.
      const holdK = smooth01(.78, .95, Math.abs(this.steer))
        * smooth01(64.15, 65.0, kmhNow)
        * smooth01(3.5, 6.0, Math.abs(this.ayPrev));
      if (holdK > 0) driveTerm *= (1 - .55 * holdK);
    } // Drive21 per-vehicle pedal exp // DRIVE19 cycle: cadence already encodes effort, pedal^1.25 double-counted (analog .2 dead)
    // Drive14 engine braking scales with rpm in gear (was flat per
    // gear: pickup 4th/5th lift-off both ~0.68, idle-rpm 5th braked
    // like redline 5th). Near redline ~1.35x, near idle ~.55x, so
    // the downshift step and lift-off bite are perceptible per gear.
    const eng = this.id === 'cycle' ? 0 // DRIVE16 freewheel: no engine braking (was .3, half the coast drag)
      : s.gearTops.length > 1
      ? ({ pickup: 1.35, truck: 1.90, tractor: 1.75, auto: 1.25, sedan: 1.15, lorry: 1.70, bike: 1.50, bus: 2.0, ptruck: 1.95, thar: 1.45, rpickup: 1.40, willys: 1.45, ttruck: 1.95 } as any)[this.id] / this.gear * (.35 + .95 * Math.min(1, /* Drive25 w04 P7 */
          kmhNow / s.gearTops[this.gear - 1]) ** 1.3)
        // Drive32 v04 tractor descent: hold existed only in 1st —
        // lift-off in 3rd on -10% ran 19->25.2kmh, 4th pinned at
        // the 34kmh/redline clamp wall (accel exactly 0). Diesel
        // engine-braking on a descent is the tractor's identity:
        // graded x2.5 by -12% grade, flat bit-identical.
        // Drive32 w67: x2.5 in ALL gears over-braked 2nd/3rd —
        // lift-off 3rd@19 -10% cascaded 3->2->1 to a 3.6kmh crawl
        // (pk decel -2.08 m/s2, brake-pedal level), -6% crawled
        // too, yet -15% ran 17.4: steeper was slower, then a cliff.
        // 1st (creep hold) and 4th (wall hold) were right; scale
        // the grade bonus by gear [1,.5,.6,1] so each gear settles
        // near its entry speed on -10% (7.2/15.4/20.3 in 2/3/4).
        * (this.id === 'tractor'
            ? 1 + 1.5 * smooth01(.03, .12, -this.grade)
                * [1, .5, .6, 1][this.gear - 1] : 1) : .22;
    // Drive14: fade engine braking at crawl (was full by 7.9kmh) —
    // a converter at idle in 1st creeps, it does not engine-brake
    // itself to a stop; full bite from ~12kmh up.
    // Drive15: fade shifted up (.8/2.2 -> 1.25/2.0 m/s): engine
    // braking at creep speed (~.2 m/s2 at 4kmh) ate the idle
    // creep torque and capped creep at 3.9kmh however strong
    // creepMax was; a converter at idle does not engine-brake
    // against its own creep. Lift-off bite >=12kmh unchanged.
    // Drive27 w03 tractor descent: manual clutch-out in 1st holds a
    // hill at crawl, but the converter fade above (zero under
    // 1.25m/s) let idle descent run to ~7.6kmh on -6% before engine
    // braking bit. Tractor-only, descent-only (grade blend, so flat
    // creep/coast are bit-identical): fade starts at .45m/s, idle
    // 1st settles ~4.1kmh @-6%, ~5.4 @-10% — heavy engine hold.
    const engFade = this.id === 'tractor'
      ? clamp((Math.abs(vx) - 1.25) / 2.0, 0, 1)
        + (clamp((Math.abs(vx) - .45) / 1.4, 0, 1)
           - clamp((Math.abs(vx) - 1.25) / 2.0, 0, 1))
          * smooth01(.02, .06, -this.grade)
      : clamp((Math.abs(vx) - 1.25) / 2.0, 0, 1);
    const engNow = eng * Math.max(0, 1 - 3.2 * this.pedal) // Drive25 w04 P7: light-throttle overrun exists (out by pedal .31, was .17)
      * engFade * (shifting ? .3 : 1);
    // DRIVE19: coast downshift stepped engine braking in one
    // frame (pickup 2->1 @12kmh accel -0.84 -> -1.89, jerk ~63;
    // auto 2->1 Δ0.80) — shiftCut is false on coast downshifts
    // so the shifting*.3 softener never applied. Bite ramps over
    // ~0.25s after a coast downshift only; everywhere else
    // engFilt tracks engNow instantly (an always-on filter
    // lagged lift-off bite in feather/tap driving and broke
    // Drive15 kickdown-surge + Drive18 tap-excursion gates).
    if (this.gear < this.engPrevGear && this.pedal < .1)
      this.engRampT = .25;
    this.engPrevGear = this.gear;
    if (this.engRampT > 0) {
      this.engRampT -= dt;
      this.engFilt += (engNow - this.engFilt)
        * (1 - Math.exp(-dt / .09));
    } else this.engFilt = engNow;
    // Drive12 brake progression: S firm service brake, Shift the
    // emergency tier (cannot stack: single path, Shift wins).
    // Demand is NET of surface/aero drag and capped at brakeCap,
    // so the same pedal on dirt/grass/field stops progressively
    // longer instead of the drag inversion.
    // Drive13 ABS: Drive12 S stopped pickup 60-0 in 20.2m (real
    // Tacoma ~16-18m) AND painted lockup marks doing it — static
    // 65% front bias left the unloaded rear at wheelSlip .91
    // (main paints >.85) while the loaded front sat at .79.
    // Fix is distribution, not just demand: split brake force by
    // each axle's dynamic patch capacity (load transfer incl.
    // load sensitivity + suspension wheel loads, mirroring the
    // tyre loop below) so both axles work at equal utilisation,
    // and cap S utilisation at .84 of total patch capacity —
    // ABS holds the tyre at peak grip without lockup, so normal
    // braking never paints. S demand x1.60 / .11s ramp (pedal
    // request above the ABS ceiling, system modulates) then
    // delivers ~17.8m tarmac at ws~.84; Shift (x1.72, .09s ramp,
    // .95 utilisation) stays the shorter panic tier and may
    // leave marks. Loose surfaces: brakeCap binds first, so
    // utilisation sits well under the ABS ceiling there and the
    // tarmac<dirt<grass<field order is preserved.
    const brakeDemand = (scale: number, absUtil: number, extra = 0, panic = false) => {
      const rampShape = this.brakePedal; // DRIVE15 shaped pedal travel
      // DRIVE19 fade, part 1 (pedal goes long first): pad-mu loss
      // scales demand, so a faded partial pedal needs visibly more
      // travel for the same decel before full-pedal distance grows
      // (part 2, the torque ceiling below). Cold: bit-identical.
      // Drive35 Gate0: brake torque is fixed, mass is not —
      // demand decel divides by (1+loadRatio). Was absent: cold
      // loaded stops were bit-identical to empty for every
      // demand-bound class (cycle/auto/tractor/truck; only
      // grip-bound pickup/scooter felt load via loadMu).
      // Empty (ratio 0) is bit-identical; grip-bound classes
      // stay cap-bound, so no double-count with loadMu.
      const demand = s.brake * scale * rampShape * this.loadScale
        / (1 + this.loadRatio)
        * (.7 + .3 * clamp((this.axleLoadF + this.axleLoadR) / 2, .55, 1.45))
        // X08: per-class long-pedal term, NOT the old flat .35 —
        // at .35 demand bound even full-pedal stops (+30% pickup,
        // +27% truck at full fade, past every class bound).
        // Pressing harder must partly beat fade, with the torque
        // ceiling below as the hard bound; partial pedal still
        // goes visibly long (pickup depth-.5 +>15% hot). Truck/
        // tractor are demand-bound classes, so their coefficient
        // is smaller or demand alone busts their bound.
        * (1 - ({ pickup: .18, truck: .12, tractor: .08,
            scooter: 0, auto: 0, cycle: 0, sedan: .18, lorry: .12, bike: .10, bus: .10, ptruck: .11, thar: .16, rpickup: .17, willys: .16, ttruck: .11 }[this.id]) * this.brakeFade)
        + extra; // DRIVE15 engine-braking blend, inside the ABS cap
      // Combined-slip ceiling: lateral force already using the patch
      // (ayPrev, filtered) leaves only sqrt(cap^2-ay^2) for braking,
      // floored so a slide can still be braked to a stop. Straight
      // line ay~0: unchanged. Braking in a turn visibly costs lat
      // grip instead of the ellipse alone absorbing it. Drive13:
      // latUse x1.03 — ayPrev is filtered (tau ~.14s) and
      // under-reads instantaneous lateral load, and ABS/EBD
      // keeps a stability reserve in a turn; at x1.0 dynamic
      // bias preserved lat too well (drop only .07g).
      const latUse = clamp(Math.abs(this.ayPrev) / Math.max(brakeCap, .01) * 1.03, 0, .92);
      let combinedCap = Math.max(brakeCap * .34,
        brakeCap * Math.sqrt(1 - latUse * latUse));
      // DRIVE15 lean brake-in-turn: scooter @50 steer.7 S held spun
      // to beta 17.4deg / yaw 76deg/s (pickup 8.8/28 after Drive14
      // EBD). Root cause is load transfer, not bias: cgH/wb=.41
      // unloads the rear patch to ~40% static while lateral demand
      // still needs ~55% of ay from it, so the rear saturates and
      // beta runs away as speed (and deltaLim) falls. A leaned
      // tyre also cannot spend the full friction ellipse on braking
      // mid-corner (real ABS/EBD on two wheels backs off hard), so
      // the combined ceiling tightens with latUse on lean vehicles
      // only — straight-line (latUse~0) stopping is untouched and
      // non-lean EBD behaviour is bit-identical.
      if (s.lean) {
        const latAnt = Math.max(latUse, smooth01(.3, .8, Math.abs(this.steer))
          * .75 * smooth01(25, 45, kmhNow));
        // Drive46 w06: cycle cgH/wb=.79 (scooter .41) unloads the
        // rear patch ~2x harder under braking; scale tightening
        // by load-transfer ratio (scooter ~unchanged).
        combinedCap *= 1 - .45 * clamp((P.cgH / s.wheelbase) / .41, 1, 1.8)
          * smooth01(.35, .85, latAnt);
      }
      // Dynamic axle patch capacities (mirror tyre loop: fzBase
      // load transfer, ext suspension/axle factor, sens, muX).
      const fzF0 = P.wf * 9.81 / 2, fzR0 = (1 - P.wf) * 9.81 / 2;
      const dLong = this.axPrev * P.cgH / s.wheelbase / 2;
      const dLatF = s.track > .2
        ? this.ayPrev * (P.cgH / s.track) * P.rollShareF * .5 : 0;
      const dLatR = s.track > .2
        ? this.ayPrev * (P.cgH / s.track) * (1 - P.rollShareF) * .5 : 0;
      const fzBase = [fzF0 - dLong - dLatF, fzF0 - dLong + dLatF,
                      fzR0 + dLong - dLatR, fzR0 + dLong + dLatR];
      let capF = 0, capR = 0, extSum = 0;
      for (let i = 0; i < 4; i++) {
        const ext = extOf(i, i < 2 ? this.axleLoadF : this.axleLoadR);
        extSum += ext;
        const fz = Math.max(.02, fzBase[i] * ext);
        const sens = clamp(1 - .12 * (fz / (i < 2 ? fzF0 : fzR0) - 1), .7, 1.15);
        // Drive14: each patch's own mu (split-mu EBD: grippy side
        // takes more brake force; yaw moment in the tyre loop).
        if (i < 2) capF += muWheel[i] * fz * sens;
        else capR += muWheel[i] * fz * sens;
      }
      const capSum = capF + capR;
      // Ceiling must not double-count suspension compression:
      // muSurf already carries the axle-load factor, so ext>1
      // inflating capSum again gave 13.8m at sustained 1.45 load.
      // Unloading (ext<1) still lowers the ceiling (real patch).
      const absCapSum = capSum / Math.max(1, extSum / 4);
      // DRIVE19 soil-plough stack: Drive12 counted ALL surface
      // drag inside the brake cap (field stopped shorter than
      // tarmac before that), but it over-corrected — pressing S
      // in a field @100 added 0.14 m/s2 over coast (4.24 -> 4.38),
      // so the pedal felt dead exactly where a real locked/ABS
      // wheel builds a soil wedge and ploughing stacks on top of
      // tyre mu. A roll^2 share of the drag above the tarmac
      // baseline now stacks: field pk ~5.4 (0.55g, gravel/soil
      // ABS range), grass ~6.3, dirt/tarmac ~unchanged, ordering
      // tar<dirt<grass<field preserved with margin.
      const ploughStack = .30 * roll * roll
        * Math.max(0, extDragMag - .25);
      // DRIVE19/X08 fade, part 2 (torque ceiling): cold brake
      // torque capacity sits 8% above the ABS ceiling (never
      // binds cold); pad-mu loss pulls it through the ABS level
      // to the bounded X08 floor below
      // at full fade, so full-pedal stops lengthen only once the
      // pedal has already gone long. Shift's higher absUtil keeps
      // a higher faded ceiling — pressing harder partly beats
      // fade, as in a real truck, until travel runs out.
      // X08 bounded: ceiling factor 1.08 cold (never binds) ->
      // 1 - .8*maxFade at full fade, so stopping-distance growth
      // stays inside the class bound (pickup <=~12%, truck
      // <=~18%, tractor <=~8%) however hot the brakes get. Shift
      // keeps its higher absUtil ceiling: emergency tier fades
      // WITH the service circuit, never bypasses, never inverts.
      const fadeCeil = absUtil * absCapSum
        * (1.08 - (.08 + .8 * this.brakeMaxFade) * this.brakeFade)
        + extDragMag;
      const absCeil = absUtil * absCapSum + extDragMag + ploughStack;
      let total = Math.min(demand, combinedCap + ploughStack,
        absCeil, fadeCeil);
      // Drive21 ABS modulation: only saturated excess, mean-preserving
      const sat = clamp((demand / Math.max(absCeil, .01) - 1) * 2.5, 0, 1); // Drive24 scale 1.55: excess ratio smaller
      const absAmp = (panic ? .050 : .035) * sat
        * (1 - this.brakeFade) * smooth01(2.2, 4.5, Math.abs(vx));
      const absPhase = Math.sin(2 * Math.PI
        * (surfGripEff >= .9 ? 9 : 7.5) * this.simT);
      total = Math.min(total * (1 - absAmp * absPhase), absCeil, fadeCeil);
      this.absPulse = absAmp > 0 ? absPhase * (absAmp / .05) : 0;
      // DRIVE16 final-stop taper: full S held 0.82g to the last
      // cm/s then clampZero cut accel -8 -> 0 in one frame (stop
      // jerk 335-542, nose-dive snap-back; brake-release creep
      // re-bit at jerk 212 through the residual pedal). Real
      // drivers/ABS ease the last metre: rate caps at
      // .5+3.4|vx| (full force above ~11kmh), floored by downhill
      // gravity so a steep descent still stops and holds.
      // 60-0 grows ~0.1m, inside every band.
      // DRIVE17: linear cap still left ~0.65 m/s2 at the last
      // cm/s and the |v|<.02 snap deleted the rest in one frame
      // (Shift/depth final-stop jerk 92-103 vs S 17-28, whose
      // reverse-dwell PD masked it). Cap is now 4.6|vx|^.75:
      // stronger than linear down to ~1kmh (stopping distance
      // unchanged), decel -> 0 at standstill, taper jerk
      // da/dt <= ~25 through the bind. Downhill floor eases
      // .3 -> .12 at crawl so a steep-descent stop also lands
      // soft, still net-positive against gravity.
      const lowCap = Math.max(4.95 * Math.abs(vx) ** .75, // DRIVE18 4.6->4.95: buys back apply-jerk-cap distance, taper jerk at bind unchanged (~23)
        Math.max(0, -gradeA) + .12 + .18 * smooth01(0, .6, Math.abs(vx)));
      const rate = Math.min(Math.max(0, total - extDragMag), lowCap);
      // DRIVE19 heating: service-brake power per unit mass
      // (rate*|vx|); integral over a stop is the kinetic energy
      // the brakes absorbed, so a faded longer stop heats about
      // as much as a cold short one (self-limiting only via the
      // drag share). X08 k: pickup 100-0 adds ~.38 heat (warn
      // zone, zero bite), 3 back-to-back cross .55 into fade,
      // 10-stop cycle saturates fade01 with distance growth
      // inside the +12% class bound; 130-0 adds ~.65, so the
      // second highway stop already fades. Truck/tractor drum
      // brakes heat faster per unit energy; payload is pure
      // extra energy. Cycle/scooter/auto: no fade in v1.
      const heatK = { pickup: 1, cycle: .6, tractor: 1.2,
        scooter: .8, auto: .9, truck: 1.6, sedan: 1, lorry: 1.4, bike: .7, bus: 1.8, ptruck: 1.7, thar: 1.1, rpickup: 1.05, willys: 1.1, ttruck: 1.7 }[this.id]
        * this.loadHeat();
      this.brakeHeat = Math.min(2.2, this.brakeHeat
        + .00102 * heatK * rate * Math.abs(vx) * dt);
      // Drive14 EBD stability: equal-utilisation split saturates
      // the unloaded rear longitudinally in a turn, its lateral
      // force collapses and the car trail-brake spins (pickup
      // 60 steer.7 S held: beta 14.5deg, yaw 27->60deg/s; truck/
      // auto @50 beta ~14). Real EBD/ABS unloads the rear brake
      // as lateral load rises, preserving rear lateral grip at
      // the cost of front saturation/plow. Shift bias forward
      // with latUse: pickup beta 2.4/yaw 34, truck 3.8, auto 3.7,
      // straight-line (latUse~0) unchanged 17.7m. Cutting total
      // demand instead re-opened the spin (longer in the unstable
      // speed band). Scooter (lean) still beta ~17: separate.
      const biasF = Math.min(.92,
        (capSum > 1e-6 ? capF / capSum : P.brakeBias) + .20 * latUse);
      const dir = -Math.sign(vx || 1);
      return [dir * rate * biasF, dir * rate * (1 - biasF)] as const;
    };
    // DRIVE19: idle-creep torque computed once, shared by the
    // drive branch and the residual-brake branch. Was drive-
    // branch only: brake-hold release (Shift held at a standstill,
    // then released) stick-slipped — creep crossed the residual
    // branch's vx>.05 gate, full residual brake force stepped in
    // with no creep opposing it, speed fell back under the gate,
    // repeat until the pedal decayed (accel sawtooth +0.42/-0.55/
    // +0.68, jerk 29-51, all geared vehicles). Creep against the
    // decaying pedal is what a real converter does on release.
    let creepA = 0;
    if (this.creepArmed && s.gearTops.length > 1 && this.gear === 1
        && !input.handbrake && input.throttle >= 0
        && this.revTapT <= 0 && !(this.revArmed && vx < -.02) && !this.revMoved) { // DRIVE17/18 creep gates
      // Drive27 w03 tractor creep gear: idle governor feedforward.
      // Flat .56/1.15 settled ~3.6kmh but 6% grade (0.59+roll)
      // already beat idle torque — rollback in the one gear built
      // to crawl. Base .64 + .45*gradeA (capped): flat settle
      // ~3.4kmh (slower/heavier, in the 2.8-5.5 trace band), idle
      // climbs 6% at ~1.1kmh, holds ~10-12%, bounded rollback
      // ~-0.8kmh @15%. Downhill gets no bonus (engFade holds it).
      const creepMax = s.creep !== undefined ? s.creep // Drive59 manual/bike: no converter creep
        : this.id === 'tractor'
          ? .64 + .45 * clamp(gradeA, 0, 1.2)
        : this.id === 'truck' ? .68 : this.id === 'auto' ? .76 : .80; // DRIVE16: 8% grade creep was net-negative
      const creepV = this.id === 'tractor' ? 1.08
        : this.id === 'truck' ? 1.5
        : this.id === 'auto' ? 1.6 : 1.7; // m/s
      creepA = creepMax * clamp(1 - vx / creepV, 0, vx < 0 ? 1 : 1.25)
        * (1 - this.pedal)
        * (1 + .45 * smooth01(.3, 1, Math.abs(this.steer)))
        * this.creepRamp;
    }
    const absUtilS = { pickup: .855, cycle: .855, tractor: .78,
      scooter: .84, auto: .82, truck: .855, sedan: .855, lorry: .84, bike: .85, bus: .84, ptruck: .845, thar: .855, rpickup: .855, willys: .855, ttruck: .845 }[this.id]; // Drive24 tier split
    const absUtilShift = Math.min(.95, absUtilS + .11);
    let fxF = 0, fxR = 0, clampZero = false;
    let guardDrive = false, guardCoast = false, parkHold = false;
    if (this.id === 'cycle' && !this.creepArmed && input.throttle === 0 && !input.handbrake && Math.abs(vx) < .05 && Math.abs(this.grade) > .004) {
      const hold = -(aExt + this.vy * this.yawRate); // DRIVE16 verifier: parked cycle ran away on slopes (branch below pre-empted parkHold)
      fxF = hold * P.brakeBias; fxR = hold * (1 - P.brakeBias); parkHold = true;
    } else if (this.id === 'cycle' && !input.handbrake && !brakingNow && !residualBrake && this.hbRamp <= .01 && input.throttle >= 0 && vx >= -2.5) { // Drive21 hbRamp guard // DRIVE16 verifier: vx>=-.05 dropped cycle out of pedal branch once rolling back on a grade
      this.driveFilt += (driveA - this.driveFilt)
        * (driveA > this.driveFilt ? 1 - Math.exp(-dt / .07) : 1); // Drive22 jerk 97->17
      fxR = this.driveFilt + (vx < 0 ? clamp(-vx * 2, 0, .8) : 0); // DRIVE16 pedal force flows between taps; hill-hold assist vs rollback (analog thr.3 +8% rolled back -5.9kmh)
    } else if (input.handbrake && braking && Math.abs(vx) > 2 && Math.abs(beta) > .08) {
      // Trail-brake an established slide: ~35% brake, ellipse does
      // the rotation. Straight Space+S falls through to normal brake.
      const kTrail = smooth01(.08, .22, Math.abs(beta));
      const scaleN = input.brake ? brakeScaleShift : brakeScaleS;
      const utilN = Math.min(.95, (input.brake ? absUtilShift : absUtilS) + .03);
      [fxF, fxR] = brakeDemand(scaleN + ((input.brake ? .60 : .56) - scaleN) * kTrail,
        utilN + (.84 - utilN) * kTrail, 0, input.brake);
      clampZero = true;
    } else if (input.handbrake && !braking && Math.abs(vx) > .5) {
      // Handbrake: rear longitudinal lock demand. Drive is cut while
      // straight (Space+W stops like a brake) and feeds back as the
      // slide establishes (powered drift holds speed); lock demand
      // eases with beta because the locked patch is sliding sideways.
      // DRIVE12 GTA drift: driftFactor must NOT read instantaneous
      // beta alone — counter-steer dips beta, drive cut + full lock
      // brake then collapsed speed 25-30km/h and killed the slide
      // (audit item2). Established slide (driftDir latch) or steer
      // intent with throttle holds drive feed; straight Space+W
      // (no steer, no latch) still stops. Beta scrub below keeps
      // powered drift from accelerating away (butter).
      const countering = this.driftDir !== 0
        && this.steer * this.driftDir < 0;
      // Drive126 sustain floor: counter-hold bleed (tax boost +
      // scrub below) grades out across sustainKmh+-5, so correct
      // technique settles at the cap and a bogged car recovers
      // to it when the player counters late. Above cap+5 and for
      // into/neutral (countering false) sustainK=1: bit-identical.
      const sustainKmh = driftSustainKmh(this.id, this.hbEntryKmh);
      const sustainK = countering && sustainKmh > 0
        ? smooth01(sustainKmh - 5, sustainKmh + 5, Math.abs(vx) * 3.6) : 1;
      // DRIVE13: once latched, drive feed must not read steer
      // magnitude or instantaneous beta. Low-steer initiation
      // (steer .15) had intent ~.23 and beta-dips cut drive +
      // re-applied full rear lock, so beta/speed collapsed and
      // re-ignited in a 5-15deg oscillation; counter-hold beta
      // dipping under 7deg did the same slower. Latched +
      // Space+W = powered drift hold at any wheel position
      // (into/neutral/counter); straight Space+W never latches
      // (beta~0) and still stops. Initiation intent before the
      // latch is graded earlier (.03-.28 steer).
      const latched = this.driftDir !== 0;
      // Drive32 w41 donut: an ESTABLISHED slide held into-steer
      // (latched + Space+W) died at ~230deg/stop — drive-feed,
      // rear-drop, assist and wDyn windows all closed below
      // ~20kmh while scrub+rotation kept bleeding. Latched-into
      // extends the windows to crawl; initiation at 12kmh never
      // latches (latch needs >4.5m/s + beta>3.7deg) so the
      // no-drift@12 gate is untouched.
      const donut = latched && this.steer * this.driftDir > .3;
      // Drive89 lane-driving (Ratin: drift keeps circling, weight/
      // speed/pressure must govern): a held into-steer handbrake
      // settled into a perpetual ~13kmh R~4m donut (beta ~7deg,
      // yaw ~50deg/s, forever) — the locked rear never won.
      // GTA: handbrake held into lock scrubs to a crawl and the
      // rotation dies; the sustainable circle is the W+S+A
      // burnout donut, and sustainable drift is counter-hold.
      // So past ~2.8s of continuous into-steer hold the drive
      // feed decays and slip-work scrub (below) grows; entry,
      // tap, counter-hold and the first 2.8s are bit-identical.
      // Drive97: entry-speed gate removed (see hbHoldDecay):
      // slow entry now decays on the 4.2-7.0s village window,
      // neutral-steer hold decays too; fast entry unchanged.
      const donutDecay = this.hbHoldDecay;
      const feedWin = donut || lowCommit ? smooth01(1.0, 2.8, Math.abs(vx))
        : smooth01(3, 5.5, Math.abs(vx));
      const intent = input.throttle > 0
        ? Math.max(.88 * smooth01(.003, .08, Math.abs(this.steer)),
            countering ? .92 * smooth01(3, 7, Math.abs(betaDeg)) : 0,
            latched ? .92 : 0)
          * feedWin // no drift-feed at crawl (donut: established only)
          * (1 - (s.lean ? .95 : .9) * donutDecay) // Drive91 .8->.9 // Drive89: locked rear wins a long hold (lean: rear brake, no power donut)
          * (latched ? Math.max(.92, .2 + .8 * s.driftGain)
                     : .2 + .8 * s.driftGain) : 0;
      const driftFactor = Math.max(smooth01(3, 10, Math.abs(betaDeg)), intent,
          latched && input.throttle > 0
            ? .92 * feedWin * (1 - (s.lean ? .95 : .9) * donutDecay) : 0) // Drive91 .8->.9
        * (input.throttle > 0 ? 1 : .3);
      const driveAllow = 1 - this.hbRamp * (1 - driftFactor);
      // Rear lock bites less on loose surfaces (effective grip, not
      // nominal) and total handbrake+drag decel is capped under half
      // the service-brake ceiling: soil ploughing helps a locked
      // rear, it does not out-brake tarmac (drive12, audit item 5).
      // DRIVE16 crawl hb boost cycle/tractor: parking brake was
      // near-useless at crawl (hb stop from 8kmh: cycle 4.05m,
      // tractor 2.8m) but raising PARAMS hb bled their powered
      // drift 62% (trace gate). Boost only below ~18kmh.
      const hbEff = P.hb * ((this.id === 'cycle' || this.id === 'tractor')
        ? 1 + 1.4 * (1 - smooth01(2.5, 5, Math.abs(vx))) : 1);
      const hbRaw = hbEff * this.hbRamp * (1 - .85 * driftFactor)
        * (.3 + .7 * effRear) * this.loadScale // drive15: rear patches
        * (this.id === 'tractor' // Drive24: straight bite 1.4, steered drift keeps bleed cap
          ? 1 - .6 * smooth01(.3, .8, Math.abs(this.steer)) : 1);
      const hbDecel = Math.max(0,
        Math.min(hbRaw + extDragMag, brakeCap * .46) - extDragMag);
      // X08: handbrake heats the rear circuit at 0.3x service
      // rate, capped at heat .72 (fade01 ~.5): donut sessions
      // warm the pedal, they cannot cook it to full fade alone.
      // Drive126 gave auto/scooter/cycle a fade cap; the heat-rate
      // table omitted them, so undefined * hbDecel wrote NaN heat
      // and the next service brake NaN'd the state. Rates match
      // the service heatK table. ?? 1 keeps a future id finite.
      if (this.brakeMaxFade > 0 && this.brakeHeat < .72)
        this.brakeHeat = Math.min(.72, this.brakeHeat + .3 * .00102
          * (({ pickup: 1, tractor: 1.2, truck: 1.6, sedan: 1, lorry: 1.4, bike: .7, bus: 1.8, ptruck: 1.7, thar: 1.1, rpickup: 1.05, willys: 1.1, ttruck: 1.7, cycle: .6, scooter: .8, auto: .9 } as any)[this.id] ?? 1)
          * this.loadHeat() * hbDecel * Math.abs(vx) * dt);
      fxF = driveAllow * driveA * Math.pow(this.pedal, .55) * this.torqueScale
          * (s.driveF ?? 0); // Drive59 FWD front pull in HB drift
      fxR = driveAllow * driveA * Math.pow(this.pedal, .55) * this.torqueScale
          * (1 - (s.driveF ?? 0))
        - Math.sign(vx) * hbDecel
        - engNow * Math.sign(vx) * (1 - this.hbRamp) * (this.driftDir === 0 ? 1 : 0) // Drive21 apply surge: never decel less than coast
        // Sideways scrub: established slide bleeds against throttle
        // instead of gaining speed down the drift (into-steer was
        // 48->65kmh/5s); counter-hold balances near entry speed.
        // DRIVE13 per-vehicle scrub (DRIFT table): the old
        // 2.6*gainEff charged truck 1.87/auto 1.69/scooter 1.42
        // against ~1.4-2.2 drive accel plus the vy*yawRate
        // rotation term, so counter-holds bled 43->29kmh/3s
        // (truck) and died; pickup keeps a high scrub (its
        // 2.45 gear-3 drive can pay it, into-steer bleed band
        // in trace). Into-steer scrub is 45% of counter scrub.
        - Math.sign(vx) * DRIFT[this.id].scrub
          * (countering ? .75 * (.35 + .65 * sustainK) : Math.abs(this.steer) < .08 ? .75
            : .5 * (donut ? .30 + .70 * smooth01(2.5, 6, Math.abs(vx)) : 1)) // Drive25 5b scrub; w41 donut low-speed scrub relief (entry-speed bleed unchanged)
          * smooth01(4, 13, Math.abs(betaDeg))
          * (input.throttle > 0 ? 1 : .4)
        // Drive79 laneL slip-work tax: sideways tyres burn the
        // drive feed in proportion to slip angle and vehicle
        // mass, so a held drift always costs speed (truck
        // counter-hold GAINED 47->50kmh, bike/scooter circled
        // forever at entry speed) and part-throttle bleeds
        // faster than full — throttle modulation, not a free
        // perpetual circle. Into-steer/donut taxed lighter
        // (initiation bleed band), counter-hold full rate.
        - Math.sign(vx) * .06 * driveAllow * driveA
          * (countering ? 1 + (KERB_KG[this.id] >= 1600 ? 3.0 : this.id === 'auto' ? 5.2 : 2.4) * (s.lean ? 4.5 : 1) /* Drive126 lean 2.4->4.5: mass factor ~.39 starved lean tax, bike counter-hold@30 GAINED to 35.9 vs cap21.6; sustainK grades it out at/below cap, into/neutral untouched. Weight governs: heavy 3.0, sedan-class 2.4, auto 5.2 (counter-hold@30 gained 28->29 vs cap 21.6; 5.2 bleeds 27.5->26.4 beta held) (3.0 ended sedan 8s hold at 25.0, drive89 pin >25; 2.4 left pickup 28->28) */ * (1 - smooth01(34, 48, Math.abs(vx) * 3.6)) * sustainK /* Drive126: boost grades out at sustain cap — full counter settles at cap, not bog; above cap+5 unchanged (fade 34-48 kept: kb full-counter hold@50 37.8<38 trace pin) */ * smooth01(.5, .95, Math.abs(this.steer)) /* Drive93 integrator composed fix: boost is for FULL-counter circling (lane-feel protocol steer -1); partial counter -.45 thr.85 (trace Drive12/14/18/25) must keep speed/beta grading — unscaled boost bled pickup counter-hold 47->25kmh/5s and inverted counter grading. Partial counter = sustainable drift, full counter at village speed = decay. */ : 1 /* lean: mass factor ~.39 starved bike/scooter tax */) // Drive93: counter-hold at 30-entry GAINED speed/5s (pickup 28->32, bike 30->34 = perpetual circle; low-gear drive > fixed scrub). Tax scales drive/mass/beta, fades by 55kmh: 50/80 bleed + donut unchanged
          * Math.pow(this.pedal, .55) * this.torqueScale
          * smooth01(KERB_KG[this.id] >= 4000 ? 6 : 9, KERB_KG[this.id] >= 4000 ? 12 : 15, Math.abs(betaDeg)) // Drive94: bus/ptruck beta caps ~9-10deg, 9-15 gate starved tax to ~0 and counter-hold@30 GAINED 24.7->26.5 (circling); heavy gate 6-12, others bit-identical // deep slip pays, shallow drift sustainable
          * (countering ? 1.1 - .1 * smooth01(.15, .8, Math.abs(this.steer)) : Math.abs(this.steer) < .08 ? .8
            : donut && Math.abs(vx) < 5.5 ? .1 : .35) // established donut is the intentional circle
          * (.35 + 1.25 * Math.min(KERB_KG[this.id] / 2100, 1.3) ** 1.5)
          * (1 + .5 * Math.min(this.loadRatio, .5))
          * (1 - .85 * smooth01(45, 65, Math.abs(vx) * 3.6)) // highway drift already pays aero/scrub
        // Drive89 long-hold donut scrub: sideways locked rear
        // burns speed in proportion to hold time and mass, so
        // the circle tightens, slows and dies instead of
        // pirouetting at 13kmh forever (see donutDecay above).
        - Math.sign(vx) * 3.9 * donutDecay // Drive91 1.5->2.6 lane-curve, integrator 2.6->3.4, Drive93 3.4->3.9 (petrol flatten2 sedan donut end16>15): lane-driving torque feed held @80 end pu16/se18 >15 gate composed; window 2.8-4.6 (was 2.8-6)
          * smooth01(3, 8, Math.abs(betaDeg))
          * (.6 + .4 * Math.min(KERB_KG[this.id] / 2100, 1.3))
          * (s.lean ? 1.9 : 1); // CVT/lean feed is strong, scrub low
      if (residualBrake && vx > 0) { // Drive24 S-release->Space: decel never steps down
        const [rF, rR] = brakeDemand(brakeScaleS, absUtilS);
        fxF = rF; fxR = Math.min(fxR, rR);
      }
    } else if (input.handbrake && !braking) {
      // DRIVE16 PD hold: was -sign(vx||1)*6, which pushed a parked
      // car backwards 6.6cm on flat (sign(0)=+1) and stepped accel
      // at the |vx|=.5 branch edge (hb-stop jerk 172 truck).
      // Force now cancels external accel and damps vx to zero —
      // holds any grade the clamp allows, no drift, no step.
      fxR = clamp(-aExt - vx * 5, -6, 6); clampZero = true;
    } else if (this.hbRamp > .01 && !brakingNow && Math.abs(vx) > .5) {
      // Drive21 HB release trail: force follows hbRamp down (was
      // one-frame cut, jerk 132); drive feed mirrors main branch.
      const driftResid = this.driftDir !== 0 && input.throttle > 0
        ? .92 * smooth01(3, 5.5, Math.abs(vx)) : 0;
      const hbEff = P.hb * ((this.id === 'cycle' || this.id === 'tractor')
        ? 1 + 1.4 * (1 - smooth01(2.5, 5, Math.abs(vx))) : 1);
      const hbRaw = hbEff * this.hbRamp * (1 - .85 * driftResid)
        * (.3 + .7 * effRear) * this.loadScale
        * (this.id === 'tractor'
          ? 1 - .6 * smooth01(.3, .8, Math.abs(this.steer)) : 1);
      const hbDecel = Math.max(0,
        Math.min(hbRaw + extDragMag, brakeCap * .46) - extDragMag);
      fxF = (1 - this.hbRamp * (1 - driftResid))
          * driveA * Math.pow(this.pedal, .55) * this.torqueScale
          * (s.driveF ?? 0);
      fxR = (1 - this.hbRamp * (1 - driftResid))
          * driveA * Math.pow(this.pedal, .55) * this.torqueScale
          * (1 - (s.driveF ?? 0))
        - Math.sign(vx) * hbDecel
        - engNow * Math.sign(vx) * (1 - this.hbRamp)
        - Math.sign(vx) * DRIFT[this.id].scrub
          * (this.driftDir !== 0 && this.steer * this.driftDir < 0 ? .75 : this.driftDir !== 0 ? .8 : .45) // Drive25 5b
          * smooth01(4, 13, Math.abs(betaDeg))
          * (input.throttle > 0 ? 1 : .4);
      if (residualBrake && vx > 0) { // Drive24 S-release->Space: decel never steps down
        const [rF, rR] = brakeDemand(brakeScaleS, absUtilS);
        fxF = rF; fxR = Math.min(fxR, rR);
      }
      clampZero = true;
    } else if (brakingNow || residualBrake) {
      // brakingNow covers Shift/depth braking in reverse too
      // (brakeDemand dir flips); S-in-reverse is reverse drive,
      // brakingNow is false there by construction.
      // vx===0: hill-hold force (grade + vy*yaw creep), no dir-flip
      // oscillation around standstill, no roll-through sample.
      // DRIVE15 tier demand x2.30/x2.45 (was 1.60/1.72): the pedal
      // spring's apply integral is slightly lazier than the old
      // ramp^.7 bite; demand above the ABS ceiling crosses it
      // earlier, paying the integral back so stopping distances
      // hold (S 60-0 ~17.8 m, ABS util/ws unchanged .84/.95).
      // DRIVE18: engine-brake blend filtered (tau .10): a 2->1
      // downshift at ~10kmh stepped engNow and, at partial pedal
      // where demand is under the ABS cap, accel stepped with it
      // (truck depth.5 final-stop jerk 36). Full pedal absorbs
      // the step inside the cap either way.
      { const extraTgt = residualBrake && input.throttle > 0 ? 0
          : engNow * (1 - this.brakePedal);
        // Seed fast at apply start (pedal ~0: coast already had
        // full engine braking, continuity), filter thereafter.
        this.engBrakeFilt += (extraTgt - this.engBrakeFilt)
          * (1 - Math.exp(-dt / (this.brakePedal < .05 ? .012 : .10))); }
      if (vx !== 0) [fxF, fxR] = brakeDemand(
        input.brake ? brakeScaleShift : brakeScaleS,
        Math.min(.95, (input.brake ? absUtilShift : absUtilS)
          + (input.handbrake ? .03 : 0)), // straight Space+S bite
        this.engBrakeFilt, input.brake);
      else { const hold = -(aExt + this.vy * this.yawRate);
        fxF = hold * P.brakeBias; fxR = hold * (1 - P.brakeBias);
        guardCoast = true; } // creep (vy*yaw, FyF sinD) cannot roll through
      // Engine braking blends out as pedal pressure builds (it is
      // inside the ABS ceiling at full pedal, full in coast) —
      // otherwise apply-from-coast and release-to-coast both step
      // by engNow at the branch edge. Release-to-W: drive fades in
      // against the decaying pedal instead of stepping over it.
      // DRIVE16 drive fade: pressing S cut drive torque in one
      // frame (accel +3.3 -> -0.6, jerk 234 in stop-go/rocking)
      // because the branch switch dropped driveTerm while pedal
      // was still .77. Drive now fades out as brake pedal travel
      // builds (left-foot overlap ~0.15s); full pedal = no drive,
      // S-from-coast (pedal 0) bit-identical. engNow already
      // inside brakeDemand extra; squared = longer overlap.
      // DRIVE19 brake-hold release: residual force fades at crawl
      // (full above 0.7 m/s, quarter at the vx>.05 gate) and creep
      // torque acts against the decaying pedal, so pull-away is
      // one smooth build instead of the stick-slip sawtooth at
      // the gate (jerk 29-51 -> single digits, creepA above).
      if (residualBrake && vx > 0) {
        const crawl = .25 + .75 * smooth01(.05, .7, vx);
        fxF *= crawl; fxR *= crawl;
      }
      if (vx > 0) fxR += driveTerm * (1 - this.brakePedal ** 2);
      if (residualBrake) fxR += creepA;
      clampZero = true;
    } else if (input.throttle > 0
        && vx < (this.id === 'cycle' ? -1.25 : -3.2)) {
      // DRIVE16 threshold -.05 -> -1.25m/s: below that W is drive
      // torque fighting rollback (next branch), not a brake — the
      // old edge meant hill-start rollback past 5cm/s exited the
      // drive branch entirely and ran away to the reverse cap.
      // DRIVE17 -1.25 -> -3.2 (cycle keeps -1.25: its pedal
      // branch ends at -2.5): -1.25 was still inside the scooter
      // rollback equilibrium range, and this branch's force
      // (brake*1.17*thr^1.85) is far weaker than drive+clutch+
      // damper at light throttle, so crossing it dropped the
      // opposing force and rollback ran to the -11.4 cap (cliff
      // at ~15-17% grade). D-gear drive physics now owns
      // rollback up to -3.2m/s (past every flat rev cap); only
      // genuinely fast reverse still W-brakes first.
      // DRIVE15: shaped by the same pedal (was a one-frame step).
      // DRIVE16 taper with reverse speed: full 1.17x brake force
      // stepped in at the -1.25m/s branch edge (rocking jerk 375)
      // because brakePedal was already 1 from the S phase.
      const wBrake = Math.min(s.brake * 1.17 * this.brakePedal,
        -vx * 2.0);
      fxF = wBrake * P.brakeBias;
      fxR = wBrake * (1 - P.brakeBias) + this.revForce; // DRIVE16 reverse torque fades, not cut
      clampZero = true; // W brakes out of reverse first
    } else if ((input.throttle > 0 && vx >= -3.2)
        || (input.throttle === 0 && vx >= -3.2
          && this.creepArmed && this.id !== 'cycle')
        || (input.throttle === 0 && vx >= -.05)) {
      // Drive AND coast share this branch (pedal filter, no jerk step).
      // DRIVE17 thr0-armed edge -1.6 -> -3.2, same reason as the
      // W-brake edge above: scooter idle rollback equilibrium
      // sits past -1.6 on steep grades and the reverse-coast
      // fallback force is weaker, so settle jumped -4.9 -> -8
      // between 14% and 15% grade. Engine braking opposes
      // motion (sign(vx)): -engNow assumed vx>0 and PUSHED
      // rollback faster past |vx| 1.25, making the equilibrium
      // unstable exactly where the damper capped out.
      fxR = driveTerm - this.engFilt * Math.sign(vx || 1) + this.revForce; // DRIVE16 reverse fade; DRIVE19 ramped bite
      // Drive79 laneL slip-work tax, power-slide half: HB-off
      // counter+throttle had NO scrub, so full throttle gained
      // speed through the slide (truck 47->59kmh and flipped
      // out, pickup 46->56) — modulation was backwards. Same
      // mass/slip tax as the handbrake branch; grip driving
      // (no latch or beta<8deg) bit-identical.
      if (this.driftDir !== 0 && input.throttle > 0 && vx > 0)
        fxR -= .24 * driveTerm * smooth01(6, 12, Math.abs(betaDeg))
          * (.35 + 1.25 * Math.min(KERB_KG[this.id] / 2100, 1.3) ** 1.5)
          * (1 + .5 * Math.min(this.loadRatio, .5));
      // DRIVE17: armed tap-reverse coasts in this branch (vx>=-1.6)
      // with no R drag, so armed duty graded ~2.5x fresh. Mirror it.
      if (input.throttle === 0 && vx < 0 && this.revArmed)
        fxR += -Math.tanh(vx / .08) * .14 - vx * .55;
      // DRIVE14 traction limiting (loose-surface power oversteer):
      // gearAccel is engine-side demand, but on dirt/grass/field
      // it exceeds the driven patch (pickup field capXR ~2.0 vs
      // 2.9 demand in 3rd), so the friction ellipse saturated
      // (rear wheelSlip pinned 1.00 even at steer .1) and scaled
      // rear lateral force down with it — radius widened vs coast
      // and past steer ~.6 on field the rear collapsed outright
      // (beta 6-11deg slide-flip, 8 monotonic widening steps in
      // the held-speed sweep; launch-turn beta 10.2deg dirt).
      // Real TC caps driven-wheel longitudinal force at what the
      // patch has left AFTER lateral demand: fx <= capXR *
      // sqrt(U^2 - uY^2), uY = rear lateral utilisation (max of
      // steady-state ay share and last substep's rear slip-angle
      // curve value, so turn-in is covered before ayPrev rises).
      // U ~1.0 loose straight (peak thrust: straight-line pace
      // and loose tops are exactly the ellipse-limited values
      // they were, digging wheelspin included), tightening with
      // uY, beta and rear slip so the reserve grows as lateral
      // demand does and a building slide is caught by cutting
      // drive, not by hoping the ellipse recovers. Blend by
      // effective grip: tarmac (surfGripEff 1) is numerically
      // untouched (0-100/launch/drift identical), dirt partial,
      // grass/field full. Handbrake branch above is exempt —
      // deliberate Space drift still saturates the rear on purpose.
      if (fxR > 0 && this.id !== 'cycle') {
        const tcBlend = clamp((.92 - effRear) / .15, 0, 1); // drive15: driven patches
        if (tcBlend > 0) {
          // Rear patch capacities, mirroring the tyre loop below
          // (load transfer, ext factor, load sensitivity, muX/muRy).
          const fzR0 = (1 - P.wf) * 9.81 / 2;
          const dLong = this.axPrev * P.cgH / s.wheelbase / 2;
          const dLatR = s.track > .2
            ? this.ayPrev * (P.cgH / s.track) * (1 - P.rollShareF) * .5 : 0;
          let capXR = 0, capYR = 0;
          for (let i = 2; i < 4; i++) {
            const ext = extOf(i, this.axleLoadR);
            const fz = Math.max(.02,
              (fzR0 + dLong + (i === 2 ? -dLatR : dLatR)) * ext);
            const sens = clamp(1 - .12 * (fz / fzR0 - 1), .7, 1.15);
            capXR += muWheel[i] * fz * sens; // drive15 per patch
            capYR += muWheel[i] * 1.04 * (1 + .5 * wsurf[i].roll)
              * this.rearGripFactor * fz * sens;
          }
          const uY = clamp(Math.max(
            Math.abs(this.ayPrev) * (1 - P.wf) / Math.max(capYR, .01),
            Math.abs(tyreCurve(this.alphaRearDeg * Math.PI / 180, P.Br, P.Cr))),
            0, 1);
          const rearSlip = Math.max(this.wheelSlip[2], this.wheelSlip[3]);
          const U = 1.25 - .25 * tcBlend
            - tcBlend * (.18 * uY
              + .15 * smooth01(4, 10, Math.abs(betaDeg))
              + .06 * smooth01(.92, 1, rearSlip));
          const allow = capXR * Math.max(.30,
            Math.sqrt(Math.max(0, U * U - uY * uY)));
          if (fxR > allow) fxR = allow;
        }
      }
      // Drive14 idle creep: torque computed above as creepA
      // (DRIVE19, shared with the residual-brake branch).
      fxR += creepA;
      // Drive59 FWD (sedan): move driveF share of drive/engine-brake/
      // creep force to the front axle so the front friction ellipse
      // saturates first under power (power understeer). TC above caps
      // total demand on the rear-patch estimate; front-patch TC is v2.
      if (s.driveF) { fxF += fxR * s.driveF; fxR *= 1 - s.driveF; }
      // DRIVE16 scooter clutch drag: CVT bite at parking throttle
      // was dead (thr.15 full-lock 1.0kmh/24deg in 4s vs 3.3-4.0
      // for every other vehicle). Small launch-only drag torque,
      // gone by 8kmh / full pedal.
      // DRIVE19 split engagement: the single .04-.22 ramp put its
      // steepest force slope (2.6/unit thr) exactly in the bite
      // band thr .15-.2, where the rollback equilibrium has almost
      // no speed-slope to absorb it — settle jumped -3.49->-0.76kmh
      // thr .15->.2 on 9% grade. Shoes touch early and base drag
      // is in by thr .17, lockup rise waits until .23-.30 where
      // slip-drag slope (below) can absorb it. Levels at thr .15
      // (.255 vs .260 coeff) and thr>=.30 (.38) are preserved, so
      // light-throttle rollback, parking bite and thr .3 settle
      // are unchanged; thr .2 drag is lower, spreading the bite.
      if (this.id === 'scooter' && input.throttle > .04)
        fxR += (.45 * smooth01(.06, .17, this.pedal) /* Drive22 pedal-fed clutch, grade bite */
          + .15 * smooth01(.23, .30, this.pedal))
          * clamp(1 - vx / 2.2, 0, 1) * (1 - .5 * this.pedal);
      // DRIVE18 scooter stall-threshold grading: at thr>=.2 the
      // settle speed jumped from a forward creep to the rollback
      // damper plateau in ~1.5% of grade (thr.3: +0.2kmh @9.5%,
      // -3.2 @11%; thr.2: +0.3 @7%, -3.2 @9%). Between vx 0 and
      // the damper bite at -.85m/s (-3.06kmh) NO opposing force
      // depended on speed — drive+clutch are flat there (clutch
      // clamp caps at vx<=0) and rolling tanh saturates by
      // ~2.5kmh — so any grade past stall accelerated backwards
      // until the damper, however small the excess. An engaged
      // CVT clutch slipping backwards drags harder the faster
      // the wheel rolls against it: viscous term through the
      // dead band, capped where the damper takes over (force
      // continuous at both ends, monotonic in vx, so the
      // equilibrium grades through zero instead of jumping to
      // the plateau). Engagement fades in thr .15-.21 (clutch
      // bite rpm): idle/light-throttle rollback (Drive17 gates,
      // thr 0/.15) and every forward speed (vx>=0 term is 0)
      // are numerically untouched.
      // DRIVE19: that .15-.21 engagement was itself the remaining
      // step (Drive18 worst #3: thr .15->.2 on 9% grade settle
      // -3.49 -> -0.76kmh, chunk 2.73 vs .57/.77 for .2->.25/.3).
      // Bite band widened to thr .145-.26 and clutch-drag slope
      // moved out of the band (above): 9% chunks now
      // 1.46/1.52/1.08kmh per .05 thr, worst fine step .98kmh
      // per .01 thr (6% grade thr .14, was 1.66 @7.5%/.17).
      // Engagement at thr .15 is .006 (light rollback within
      // .01kmh of Drive18), full by .26 so thr .3 settle
      // (+0.16/-0.12/-0.34/-0.55 @9.5-11%) is bit-identical.
      if (this.id === 'scooter' && vx < 0)
        fxR += .65 * smooth01(.145, .26, this.pedal)
          * clamp(-vx, 0, .85);
      // DRIVE16 rollback damper: past ~3kmh backwards with drive
      // engaged (W held or creep armed) converter/clutch drag
      // caps rollback ~4-5kmh instead of accelerating to the
      // reverse cap (all vehicles hit -cap on 8-15% grades).
      // DRIVE17: the 1.3 hard cap made opposing force flat past
      // vx -1.35, so grades whose force exceeded cap+roll
      // (~14% scooter, no creep torque) had NO equilibrium and
      // ran away to the branch exit / reverse cap — settle
      // cliff, not grading. Slope now continues at .75 per m/s
      // past the cap point (softer than the 2.6 initial bite):
      // equilibrium exists and moves smoothly with grade to
      // 20%+; vehicles whose rollback eq sits before -1.35
      // (pickup/auto/truck creep) are numerically unchanged.
      if (vx < -.85 && this.id !== 'cycle'
          && (input.throttle > 0 || this.creepArmed))
        fxR += clamp((-vx - .85) * 2.6, 0, 1.3)
          + Math.max(0, -vx - 1.35) * .75;
      // DRIVE16 guardDrive removed: it clamped rollback to zero
      // below 8% grade (free hill-hold cliff) while >=8% ran
      // away. Drive+creep torque vs grade is now the honest
      // balance at every grade, damper caps the failure speed.
      // prevSpeed gate: guard killed established reverse
      // tap-creep on tractor/scooter/cycle (vx>-.05 clamped to 0
      // every step, duty.2 S taps dead) while stronger vehicles
      // escaped past -.05 — guard is for standstill coast only.
      // DRIVE17: guard also zeroed any tap-reverse creep that had
      // not escaped past -.05 m/s before key-up (duty .15 dead,
      // duty .2 = -1.8kmh: a cliff at the guard threshold, not
      // grading; tractor dead to duty .25 at short periods).
      // Established reverse under S intent (revArmed, already
      // moving back) is exempt; standstill coast (prevSpeed>=0)
      // and W-cleared rollback keep the hold exactly as before.
      guardCoast = input.throttle === 0 && this.pedal < .02
        && this.grade <= .04 && prevSpeed >= -.05 && this.id !== 'cycle' // DRIVE16 cycle tap-reverse
        && !(this.revArmed && (this.revTapT > 0 || this.revForce < -.04 || prevSpeed < -.02)); // DRIVE18: live R intent/torque exempt; stale epsilon revArmed still held
      // DRIVE16 rollback sanity: a never-driven (spawned/switched,
      // creep unarmed) vehicle is parked — handbrake/in-gear holds
      // it on a slope instead of wandering off (was: scooter on
      // -10% grade rolled to +11.4kmh in 4s with no input, pickup
      // +8.2; +5% rolled back -2.1). Once throttle arms creep the
      // Drive14 behaviour owns it: autos creep/hold 5%/roll back
      // 10%, scooter rolls like a real CVT at idle.
      if (!this.creepArmed && input.throttle === 0 && !input.handbrake
          && Math.abs(vx) < .05 && Math.abs(this.grade) > .004
          && !(this.revArmed && (this.revTapT > 0 || this.revForce < -.04))) { // DRIVE17 parkHold ate tap-reverse; DRIVE18 epsilon
        const hold = -(aExt + this.vy * this.yawRate);
        fxF = hold * P.brakeBias; fxR = hold * (1 - P.brakeBias);
        parkHold = true;
      }
      this.revDelay = 0;
    } else if (input.throttle < 0) {
      if (!this.revArmed && Math.abs(vx) <= .05) {
        // DRIVE18 engagement ramp, not dead dwell: Drive17's .07s
        // dwell still ate a whole <=66ms jab (0.000m, every
        // vehicle) and the .18s crossing dwell snapped accel at
        // expiry. revDelay is now ramp time: revForce builds
        // toward demand through it (below) while authority
        // smoothsteps 0->1 and the PD hold fades out, so jab
        // travel grades 16<33<50<66<100ms and S-stop -> reverse
        // accel is continuous through zero.
        this.revDelay = Math.max(this.revDelay, .07);
        this.revEngageDur = Math.max(this.revDelay, .07);
        this.revArmed = true;
      }
      // Drive68 lane07: reverse torque goes through the same
      // extDriveScale driveline cap as forward driveA. It
      // ignored it entirely: revA capped at 1.8 (truck) vs 18%
      // canal-bank grade (1.77) + silt roll, so reverse-out
      // was impossible at any throttle even with claw
      // driveScale 2.38 / grip x2.6 / sinkage 0 (stuck at
      // dz=-1.46 m forever). Dry (ext=1) bit-identical;
      // bogged ext<1 weakens reverse like forward (floor .35,
      // never dead), claw/seal ext>1 lets sustained reverse
      // torque climb the bank.
      const revK = clamp(isFinite(this.extDriveScale)
        ? this.extDriveScale : 1, .35, 2.5);
      if (this.revDelay > 0) {
        this.revDelay -= dt;
        const k = clamp(1 - this.revDelay / this.revEngageDur, 0, 1);
        const auth = k * k * (3 - 2 * k);
        const revA = (this.id === 'cycle' ? 1.25
          : this.id === 'tractor' ? 2.0 /* Drive32 v04: reverse is the lowest ratio — 1.45 could not reverse up 15% (creep pushed it forward +.2kmh) */ : this.id === 'scooter' ? 1.5
          : this.id === 'truck' ? 1.8 : this.id === 'lorry' ? 2.05 /* Drive69: reverse is lowest ratio; 1.9 could not back mini-truck out of canal silt */ : this.id === 'auto' ? 1.85 : 1.9) * revK;
        // Drive32 w35 fix: tractor grade FEEDFORWARD, not bonus.
        // PD gain 1.6 alone equilibrates where error*gain = gravity:
        // 15% -> error .92m/s -> settles -9.1kmh vs 6 cap (gate FAIL
        // measured w35). Shifting vTgt by grade*g/gain puts the
        // equilibrium AT the cap; reverse-up (grade<0) unchanged.
        const vTgt = -(s.revKmh / 3.6 + (this.id === 'tractor' ? 0 : clamp(this.grade, 0, .15) * 10))
          * Math.pow(Math.abs(input.throttle), 1.12)
          + (this.id === 'tractor' ? clamp(this.grade, 0, .2) * 9.81 / 1.6 : 0);
        // Drive71 lane07: Drive69 truck/lorry vTgt shift
        // (grade*g/gain, unscaled by throttle) REMOVED: union
        // with Drive70 throttle-graded demand feedforward
        // double-counted gravity — equilibrium reverse speed
        // overshot target by |grade|*g/gain (truck thr-.5
        // -10% settled -5.75 vs -4.6 target, -18% claw -6.88;
        // lorry -5.96 vs -3.68; full S pinned at rev cap
        // uphill). Single Drive70 feedforward saturates
        // demand at -revA on steep banks exactly as before
        // (demand clamp), equilibrium back AT target.
        const demand = clamp((vTgt - vx) * (this.id === 'cycle' ? 2.4 : this.id === 'tractor' ? 1.6 : 1.15)
          + Math.min(gradeA, 0), -revA, revA); // Drive70 lane07 grade feedforward; Drive71 sole + unscaled (equilibrium AT vTgt any thr; thr-scaled under-compensated gentle S, truck/lorry rolled fwd +5.3/+9.7kmh on -10/-18% once double FF removed) // Drive32 v04 tractor rev gain: grade equilibrium, not crawl
        this.revForce += (demand - this.revForce)
          * (1 - Math.exp(-dt / (this.id === 'cycle' ? .07 : .13)));
        // DRIVE16 PD hold, fading with authority (was full 1.17x
        // brake force the frame |vx| fell under .05: final-stop
        // accel spike -2.8, jerk 165, every S stop). Damps vx to
        // zero and holds grade while the selector engages.
        const hold = clamp(-(aExt + this.vy * this.yawRate)
          - vx * 5, -6, 6);
        fxF = hold * P.brakeBias * (1 - auth);
        fxR = hold * (1 - P.brakeBias) * (1 - auth)
          + this.revForce * auth;
        clampZero = vx > 0; // settle at 0 first, never roll through
      } else {
        // DRIVE16 reverse as a geared target speed, not raw torque:
        // was thr*gearAccel[0]*.45 unfiltered with no taper —
        // analog thr-.3 settled -8.2kmh pickup (near cap, parking
        // speed uncontrollable), full S stepped accel (jerk 52)
        // and slammed the cap, and tractor/scooter/truck could
        // not reverse up a 10% grade at all (reverse is the
        // lowest ratio: it must pull hardest). Now demanded force
        // tracks vTgt=-revCap*|thr|^1.12 (thr.3 ~ -2.6kmh pickup,
        // thr.5 ~ -4.6, full = cap) capped at per-vehicle revA
        // (all motor vehicles reverse up 10%), filtered tau .13.
        const revA = (this.id === 'cycle' ? 1.25 // DRIVE16 verifier: .55 could not reverse/hold cycle on 10% grade
          : this.id === 'tractor' ? 2.0 /* Drive32 v04: reverse is the lowest ratio — 1.45 could not reverse up 15% (creep pushed it forward +.2kmh) */ : this.id === 'scooter' ? 1.5
          : this.id === 'truck' ? 1.8 : this.id === 'lorry' ? 2.05 /* Drive69: reverse is lowest ratio; 1.9 could not back mini-truck out of canal silt */ : this.id === 'auto' ? 1.85 : 1.9) * revK;
        // Drive32 w35 fix: tractor grade FEEDFORWARD, not bonus.
        // PD gain 1.6 alone equilibrates where error*gain = gravity:
        // 15% -> error .92m/s -> settles -9.1kmh vs 6 cap (gate FAIL
        // measured w35). Shifting vTgt by grade*g/gain puts the
        // equilibrium AT the cap; reverse-up (grade<0) unchanged.
        const vTgt = -(s.revKmh / 3.6 + (this.id === 'tractor' ? 0 : clamp(this.grade, 0, .15) * 10))
          * Math.pow(Math.abs(input.throttle), 1.12)
          + (this.id === 'tractor' ? clamp(this.grade, 0, .2) * 9.81 / 1.6 : 0); // DRIVE16 downhill-reverse runaway (w5 cap bonus in target too); Drive71: no truck/lorry vTgt shift (double feedforward, see engage branch)
        const demand = clamp((vTgt - vx) * (this.id === 'cycle' ? 2.4 : this.id === 'tractor' ? 1.6 : 1.15)
          + Math.min(gradeA, 0), -revA, revA); // Drive70 lane07 grade feedforward; Drive71 sole + unscaled (equilibrium AT vTgt any thr; thr-scaled under-compensated gentle S, truck/lorry rolled fwd +5.3/+9.7kmh on -10/-18% once double FF removed) // Drive32 v04 tractor rev gain: grade equilibrium, not crawl // DRIVE16 verifier: cycle vTgt small, 1.15 gain demand < 10% grade force
        this.revForce += (demand - this.revForce)
          * (1 - Math.exp(-dt / (this.id === 'cycle' ? .07 : .13)));
        fxR = this.revForce;
        // Drive71 lane07 hill-hold supplement: R intent but
        // gravity still creeping the vehicle forward (canal
        // bank, rev torque patch-capped below grade force):
        // front service brake holds its share while rear
        // reverse torque claws — without it the Drive71
        // S-brake exemption rolled truck 1.8-2.5 m deeper
        // before escaping (faster, but uglier); with brake
        // alone it crept 12 s. Fades out as vx crosses 0
        // (hold damps to zero, never pushes reverse).
        if (vx > 0) fxF = clamp(-(aExt + this.vy * this.yawRate)
          - vx * 5, -6, 0) * P.brakeBias
          * smooth01(.6, .95, Math.abs(input.throttle)); // full-S escape only: gentle S bog contract untouched
        if (vx > 0) clampZero = true; // DRIVE16 settle at 0 first, never roll through in one frame
      }
    } else {
      // Reverse coast: settle at 0, never roll through.
      // DRIVE16 reverse coast .3 -> .14: tap-S duty grading was a
      // cliff (duty.2 mean -0.3kmh, duty.4 -5.7 pickup; tractor
      // duty.4 dead) because coast braking ate each tap.
      // DRIVE17: sign-step drag was static friction at crawl
      // (full .14 against a -.06 m/s creep); tanh shape keeps
      // the duty-grading drag at speed, fades it at inching pace.
      fxR = -Math.tanh(vx / .08) * Math.max(0, .14 * (1 - 2.4 * this.pedal))
        - vx * .55 + this.revForce; // DRIVE16 verifier: R engine-braking drag so tap duty grades mean reverse speed (was dead->near-cap cliff)
      clampZero = Math.abs(vx) < .015 && input.throttle === 0; // DRIVE16 verifier: .12 ate each tap's whole gain
    }
    // Rear grip drop + recovery ramp: handbrake cuts rear lateral mu
    // (pickup to 50%), release ramps back over ~0.32 s — instant
    // recovery is the snap-back fishtail. Low speed: no initiation.
    // DRIVE12: initiation intent graded .08-.5 steer (was .2-.85:
    // <=.25 dead, .4 first working drift = cliff), and once the
    // slide is established the rear STAYS loose while Space is held
    // whatever the wheel does — counter-steer/neutral is how a GTA
    // drift is held, not a straighten command (was: counter -.25
    // rear grip back to .85, rear bit, slide died ~1s). Coast
    // (no throttle) only half-loosens: slide decays, tail ~0.3s.
    // Into-steer stays graded (initiation gradient); counter-steer
    // gets full loose rear at any magnitude; neutral hold .85.
    const counteringR = this.driftDir !== 0
      && this.steer * this.driftDir < 0;
    // DRIVE13: latched slide keeps the rear loose at ANY steer
    // magnitude. Low-steer initiation had rearIntent ~.35
    // (steer .15), rear grip ~.83, so the slide died, the
    // initiation assist re-kicked it, and beta oscillated
    // 5-15deg; grading lives in initiation build speed, not
    // in re-gripping an established slide.
    const rearIntent = Math.max(
      // DRIVE13 pre-latch base raised (.30+.70*smooth(.08,.5)
      // left steer .15 rear grip ~.83: assist could not break
      // the rear loose, initiation was dead below steer .2).
      // DRIVE14 base .65->.80: at steer .08 rear grip stayed ~.67
      // and the assist could not break it loose before handbrake
      // decel bled speed under the assist window (initiation dead
      // <=.12 on truck/scooter/auto). Straight Space+W has no yaw
      // input, so a looser rear alone still just stops.
      .80 + .20 * smooth01(.03, .35, Math.abs(this.steer)),
      counteringR ? 1 : this.driftDir !== 0 ? .92 : 0)
      // Drive71 lane04: off-throttle half-loosen (.55) left a
      // speed hole in lift+Space+lock initiation — betaPk
      // truck 7.4deg@25 -> 2.1@30 -> 5.0@35, auto 2.8@25,
      // pickup 9.3@30 -> 3.0@37.5: at the crossover neither
      // the low-speed nor latched regime breaks the rear loose,
      // so the same input rotated or did nothing by speed.
      // Strong into-steer is initiation intent whatever the
      // throttle: grade .55 -> .90 with |steer| .5-.9.
      // Straight Space, neutral/counter hold (small steer)
      // and on-throttle are unchanged.
      * (input.throttle > 0 ? 1
        : .55 + .35 * smooth01(.5, .9, Math.abs(this.steer)));
    const gainEff = s.driftGain < .25 ? s.driftGain : .3 + .7 * s.driftGain;
    // DRIVE13 counter rear-mu drop is per-vehicle (DRIFT):
    // scooter rearGrip .46 under counter left its short rear
    // arm unable to check front yaw (beta 40deg); it now holds
    // ~.66. Truck drops to ~.42 so rotation sustains like the
    // pickup instead of the rear biting and unwinding beta.
    // DRIVE14: into-steer rear drop scales sub-linearly with
    // gainEff for drift vehicles — scooter (gainEff .55) kept
    // rear grip ~.77 and low-steer initiation died; cycle/tractor
    // (driftGain <.25) keep the near-zero drop by design.
    const gainEffR = s.driftGain < .25 ? gainEff : .55 + .45 * gainEff;
    // DRIVE15 into-steer rear-drop grading: latched rear stayed
    // fully loose at any into-steer magnitude, so beta equilibrium
    // was ~12deg from steer .12 up and ~9.5 at .08 — grading
    // compressed into .04-.12. Drop now scales with into-steer
    // magnitude (steer-only input, no beta feedback loop, so the
    // Drive13 collapse/re-ignite oscillation cannot return);
    // counter-steer and neutral hold keep the full loose rear.
    const rearGrade = this.driftDir !== 0 && Math.abs(this.steer) < .08
      ? 1 : clamp(.84 + .16 * smooth01(.14, .34, Math.abs(this.steer))
          + (1 - gainEffR) * .75, 0, 1); // soft-rear vehicles need more drop
    // Drive15 verifier: power-slide sustain — releasing Space
    // snapped beta 13.6->1.1deg in 0.5s (hbRamp gone, rear bit).
    // GTA: counter + throttle holds the slide. While latched,
    // countering, on power and beta established, keep ~62% of
    // the counter rear drop without handbrake; lift/straighten
    // (throttle<=.5 or no counter) restores grip and exits.
    // Drive79 laneL: graded, not binary — thr .3 used to exit
    // outright and thr .6 held full slide (modulation cliff);
    // rear drop now scales with pedal .18-.55 so feathering
    // the throttle shallows/deepens the slide continuously.
    // Drive93 throttle-beta bistable: smooth01(.30,.65) only
    // reached the rear-loose sustain threshold at thr~.6, and
    // the hard |beta|>.05 gate deleted the sustain outright
    // once beta dipped — part-throttle beta collapsed to ~1deg
    // and full slide pinned ~11deg, no intermediate angle on
    // pickup/sedan/truck/bike (tester RED). Grading now starts
    // at thr .05 and the beta gate fades (.02-.055) instead of
    // switching, so feathering shallows the slide continuously;
    // the throttle-graded PD below sets mid-throttle beta.
    const powerSlide = !input.handbrake && counteringR
      && input.steer * this.driftDir < 0
      && input.steer * this.driftDir > -.72 // Drive25 5a full counter after release catches
      ? smooth01(.05, .42, input.throttle)
        * smooth01(.02, .055, Math.abs(beta))
        // Gentle counter (<=.3) at part throttle is a recovery,
        // not a hold (Drive25 trace pin: steer -.3 thr.4 grip
        // ramp .4-.65s); sustain fades in .30-.42 counter.
        * smooth01(.30, .42, Math.abs(input.steer)) : 0;
    // Drive21: sustained near-full counter (>~0.6s) = catch command
    // Drive25 5a: full counter under Space+W is the HOLD (binary
    // keyboard cannot modulate -0.45); catch is full counter
    // after Space release or lift-off.
    const hardCounter = this.driftDir !== 0
      && this.steer * this.driftDir < -.72
      && (!input.handbrake || input.throttle <= .5);
    if (hardCounter) this.catchDir = -this.driftDir;
    // Drive79 laneL: once beta has died under hard counter the
    // catch is DONE — decay catchT so the straighten window
    // (delta cap below) releases over ~0.6s and steering
    // authority returns gradually, instead of the held
    // opposite lock snapping into a full opposite circle.
    const caught = this.catchT > .02 && this.driftDir === 0
      && !input.handbrake; // latch cleared = slide dead; timed release (grip beta re-rise must not re-arm)
    this.catchT = hardCounter && !caught ? this.catchT + dt
      : caught ? Math.max(0, this.catchT - dt * .38) // ~1s straighten window, then held lock turns honestly
      : input.steer * this.catchDir < .5
        ? Math.max(0, this.catchT - dt * 2.5) : this.catchT;
    this.catchK = smooth01(.15, .7, this.catchT);
    // Drive22: catch authority beta-gated (was open-loop timer: flip
    // 1.08s, yaw spike -66deg/s, opposite drift). catchK=brakes,
    // catchEff=authority that fades as slide dies.
    const catchEff = smooth01(.28, .95, this.catchT) * smooth01(.025, .10, Math.abs(beta));
    const donutR = this.driftDir !== 0
      && this.steer * this.driftDir > .3 && input.handbrake
      && input.throttle > 0; // Drive32 w41 established donut
    const rearWinBase = donutR || lowCommit ? smooth01(.8, 2.6, Math.abs(vx))
      : smooth01(2.5, 6.5, Math.abs(vx));
    // Drive126 bog recovery: rearWin closes below 23.4kmh
    // (6.5m/s), so a car bogged to ~11kmh by into-hold that
    // then counters got rear grip back, beta collapsed and
    // the slide flipped instead of recovering to the sustain
    // cap. Countering below the cap keeps the rear loose
    // (floor = 1-sustainK, full at cap-5, nil at cap+5 where
    // rearWin is already ~1). Into/neutral: counteringR
    // false, bit-identical.
    const sustainKmhR = driftSustainKmh(this.id, this.hbEntryKmh);
    const rearWin = counteringR && input.handbrake
        && input.throttle > 0 && sustainKmhR > 0
      ? Math.max(rearWinBase, 1 - smooth01(sustainKmhR - 5,
          sustainKmhR + 5, Math.abs(vx) * 3.6))
      : rearWinBase;
    const rearTarget = counteringR
      // Drive42 w02: paired low-speed rear-drop deepening (capped
      // by (1-rearDrop) so deep-drop auto/truck barely move; without
      // it alphaR regrips at 25-30kmh and beta dies under counter.
      ? 1 - DRIFT[this.id].rearDrop * (1 + .9
          * (1 - DRIFT[this.id].rearDrop)
          * smooth01(38, 24, Math.abs(vx) * 3.6)) * (1 - .5 * catchEff)
          * Math.max(this.hbRamp, powerSlide * (.85
              // Drive93 bike thr>=.9 flipped out (beta 12.9->-0.7
              // as speed climbed 46->60): shallow rearDrop (.38)
              // + full-drive rear load/front unload let the rear
              // bite. Deepen the power-slide drop at high throttle
              // in proportion to how shallow rearDrop is; deep-drop
              // truck/auto barely move, handbrake hold untouched.
              + .6 * (1 - DRIFT[this.id].rearDrop)
                * smooth01(.65, 1, input.throttle))) // Drive25 5a
          * rearWin * rearIntent
          // Drive79 laneL weight transfer: squat under power
          // loads the rear (full drop, deep slide), feathering
          // or lifting unloads it and the rear bites back —
          // beta answers the pedal instead of pinning ~12deg.
          * (input.handbrake ? .82 + .18 * clamp(this.pedal, 0, 1) : 1)
      : 1 - (donutR && this.id === 'truck' && Math.abs(vx) < 5 ? 1.5 : 1) // w69 truck donut beta 5.0: rear stays too hooked at crawl (grip ~.56); deeper drop only latched-donut <18kmh, initiation/counter exact
          * (.5 + .18 * smooth01(.35, .8, Math.abs(this.steer)) // w41 initiation bite: deeper rear drop while beta small + full steer, back to .5 settle as beta builds (overshoot/settle unchanged)
            * smooth01(.11, .04, Math.abs(beta))
            * (input.handbrake && input.throttle > 0 ? 1 : 0))
          * (1 - .75 * this.catchK) * Math.max(this.hbRamp, this.hbTailT > 0 ? Math.min(1, this.hbTailT / .5) : 0) * gainEffR * rearGrade
          * rearWin * rearIntent;
    if (rearTarget < this.rearGripFactor)
      this.rearGripFactor += (rearTarget - this.rearGripFactor)
        * (1 - Math.exp(-dt / (input.handbrake && input.throttle > 0
            && s.driftGain >= .25 && Math.abs(beta) < .14
            && (this.driftDir === 0
              || this.steer * this.driftDir > 0) ? .055 : .11))); // DRIVE13 tau .11; w41 .055 pre/early-latch into-steer initiation
    else this.rearGripFactor = Math.min(rearTarget,
      // Drive25 2e: bite slows in a deep slide (beta 12deg+: x0.55,
      // recovery .36s -> .65s) so exit unwinds instead of snapping;
      // shallow slide keeps the .32s clean regrip. Pairs with 5f.
      this.rearGripFactor + dt * (.50 / .32)
        * (1 - .7 * smooth01(.08, .20, Math.abs(beta))));

    // --- steering angle delta: keyboard lock is speed-sensitive
    // (42deg parking -> atan(wb/radiusFull) at cruise, so partial
    // lock radius is speed-stable and full lock follows R44.5 at
    // sensible speed), but counter-steer against an established
    // slide gets real rack travel (capped near balance angle) — without it the
    // front axle cannot balance yaw and every drift spins or plows.
    const kmhAbsNow = Math.abs(vx) * 3.6;
    // Drive12: exponent rises with speed (.72 village -> 1.27 at
    // 130+): partial lock at highway speed is proportionally gentler.
    // No commitAdd: duty equivalence lives in the steer target above.
    // DRIVE16: above ~72km/h the ratio remap at deltaDemand below
    // does the gentling (full-lock demand shrinks to ~1.2x the
    // grip-limit angle), so the exponent rise double-counted: it
    // crushed low lock (10% lock lat .27g @130 yet .42g @170 as
    // deltaLim fell under a fixed demand) while the soft-min
    // saturated everything past ~25% lock. Blend the exponent to
    // a near-linear 1.05 across the same band the remap uses, so
    // lock fraction maps ~proportionally to lat fraction at
    // 100-170.
    // DRIVE17 unwrap smoothing: that band was 72-92km/h linear,
    // so the whole ratio change (plus deltaLim's own 1/v^2 fall)
    // concentrated into 74-90: held steer .25 settled yaw fell
    // 19.0 -> 6.6deg/s (peak -6.6%/kmh, radius +11.8%/kmh) —
    // accelerating out of a curve suddenly unwrapped. Drive17
    // spread it smoothstep-in-log-speed over 65-130km/h, but
    // that left the remap only ~half engaged at 90: yaw
    // fractions @90 .585/.953/.999 at .25/.5/.75 lock (Drive16
    // .339/.687/.931), .25-lock yaw +73% — mid-band progression
    // compressed into the first quarter of travel again.
    // DRIVE18: restoring @90 fractions while holding the
    // accel-out slope is impossible if 65-70 stays put (yaw.25
    // 18.4deg/s @70 -> 6.6 @90 forces >=5%/kmh average), so
    // the ratio must start shrinking where deltaLim first
    // falls under deltaCruise (~54km/h). Pickup (only vehicle
    // past 70) now blends smoothstep-in-log-speed 56-98km/h
    // warped ^.65 — front-loaded, so dk/dlnv peaks early where
    // yaw sensitivity to k is smallest and tails off as it
    // grows. Fractions .25/.5/.75: @80 .382/.745/.959 (was
    // .692/.975/.998), @90 .340/.687/.931, @100 .336/.683/.925;
    // held-steer accel-out peak step .25 -3.29%/kmh (Drive17
    // -3.64, Drive16 -6.6), .5 -2.60 (was -2.41/-5.0). k=1
    // from 98 and exponent 1.05 there, so @130 fractions
    // .334/.676/.918, full lat .848g and tap ratios are
    // bit-identical to Drive17. Cost, named: analog lock for
    // R44.5 rises .38->.51 @66 and .49->.70 @70 (that IS the
    // restored progression — grip-limit curve, most of the
    // travel), kb needed duty held near Drive17 by the shelf
    // retune below; @70 tap excursion/human degrade (trace).
    // Other vehicles keep the Drive17 band verbatim (k~0 at
    // their tops; truck HOLD-W broke when it shared the band).
    const steerHsK = s.maxKmh > 70
      ? smooth01(Math.log(56), Math.log(98),
          Math.log(Math.max(kmhAbsNow, 1))) ** .65
      : smooth01(Math.log(65), Math.log(130),
          Math.log(Math.max(kmhAbsNow, 1)));
    const steerExpBase = .72 + .55 * smooth01(70, 130, kmhAbsNow);
    const steerExp = steerExpBase + (1.05 - steerExpBase) * steerHsK;
    const steerPow = Math.pow(Math.abs(this.steer), steerExp);
    // DRIVE16: shelf widened/deepened (A .07->.15, w .18->.28,
    // centre .5->.46, ramp 42-62 -> 38-58km/h). The Drive15 shelf
    // only flattened duty ~.36-.38; at 50km/h (A~.025) and on
    // gentler radii (duty .17-.21, p~.28) dR/d(duty) was still
    // -76..-210m/unit and the ±2m band .015-.034 duty — under one
    // tap-frame quantum. Now band @50 .034->.041, @60 .058->.071,
    // @66 .097->.101 (needed duty .38->.42), R65@66 .018->.021,
    // slope @60 -53->-46. Committed-target tau factor .55->.45
    // (duty steps tracked sooner, less loop phase lag). Analog
    // and full lock untouched (g(0)=0, g(1)=1); <=40km/h shelf
    // ~0. Probed and rejected: duty projection estimator, longer
    // bridge, slower committed tau — all worsened human excursion.
    // DRIVE15 ratio shelf: at curve speed the R44.5 operating point
    // sat at duty ~.36-.38 where dR/d(duty) ~ -84..-58m/unit — the
    // ±2m graded band was only .045-.070 duty wide, narrower than
    // one 300ms tap-frame quantum (.056), so a tap driver could
    // not land in the band and limit-cycled ±3m. Raising the
    // exponent alone does not widen the absolute duty band (the
    // operating point moves up in proportion), and odds-compression
    // steepens the mid slope (probed: band unchanged, excursion
    // worse). Use an S-shelf instead: g(p) = p - A*tanh((p-.5)/w),
    // renormalised to g(0)=0, g(1)=1 — slope at the operating
    // point (p~.48) falls to ~.70x, edges steepen into the
    // deltaLim soft-min that already saturates near full lock.
    // A ramps in 42->62km/h; village/drift-initiation untouched,
    // full-lock R unchanged (g(1)=1), needed duty ~unchanged.
    // Keyboard-only: analog stick/touch already has fine
    // resolution and fixed-gain pursuit (auto-drive) must not
    // lose partial-lock authority (probed: cruise 65/66 and
    // truck 2-lap holding broke with an always-on shelf).
    // Binary key now, a bridged duty commit, or a tap released
    // <0.6s ago counts as keyboard; analog input clears the
    // tap state above, so it never sees the shelf.
    const kbSteer = Math.abs(input.steer) > .99
      || this.steerCommit !== 0
      || (this.lastOn > 0 && this.tapOffT < .6);
    // DRIVE16: fade the shelf out 70-90km/h (low-duty tap
    // over-steer vs analog was the shelf's low-lock boost;
    // shelf exists for the 42-66 curve-holding band, above 70
    // the ratio remap gives resolution and duty must mean analog).
    // DRIVE17: at 70 the R44.5 operating point (duty .51,
    // steerPow .61) had walked off the shelf's flat centre
    // (.46) onto its steep upper flank, and grip is thin
    // (full-lock R42.9, lat .898g, alphaR -3.7deg near the
    // rear peak — probed: +0.2deg deltaLim slide-flips beta
    // to ~12deg, so no grip headroom to buy). The +/-2m duty
    // band was one-sided (lo .427, R42.5 unreachable) and tap
    // drivers limit-cycled: adaptive excursion 4.84m (300ms
    // taps) / 8.17m (400ms), human maxDev 3.52m. Track the
    // operating point instead: centre .46->.58 and depth
    // A .15->.22 gated in 66-72km/h (<=66 numerically exact,
    // so the 50/60/66 bands .052/.074/.101 are untouched),
    // fade retimed 72-84 so highway low-duty tap vs analog
    // is no worse than Drive16 (duty .2 @80 R97 vs analog
    // 106; was 99). Needed duty @70 .51->.39, lo-side band
    // .081->.093, excursion 3.61/5.38m, human 3.07m.
    // DRIVE18: the earlier ratio remap (above) moved the
    // R44.5 operating point up again — without retuning,
    // needed kb duty .42->.57 @66 and .40->.75 @70. Shelf
    // gate retimed 66-72 -> 60-70 and centre travel
    // .12->.19 (centre .65 @70, depth formula unchanged):
    // needed duty back to .40 @66 / .49 @70, band @66
    // .101->.131 wide, human @66 unchanged (1.69/0.88m).
    // Fade retimed 72-84 -> 70-79 so duty means analog in
    // the restored mid-band: tap/analog heading @80 was
    // 1.097-1.111 at duty .1-.25, now 1.001-1.025 at every
    // duty .1-.75 (@90/100 0.997-1.015, @130 unchanged).
    // Shelf boost at 70 is stronger than Drive17 (tap/analog
    // duty .5 1.17) — that is the kb-only price of holding
    // needed duty down while analog progression is restored;
    // @70 excursion/human still degrade (see trace).
    // Analog and full lock untouched (g(0)=0, g(1)=1).
    // DRIVE18 integration (W1+W2): W2 gate/centre/fade with
    // W1 depth .135 (A@70 .285): deeper shelf buys back part
    // of W2's @70 tap-excursion loss; fade 70-79 keeps
    // tap=analog @80+. Numbers in trace/report.
    const shelfGate = smooth01(this.id === 'pickup' ? 56 : 60, 70, kmhAbsNow); // Drive87 pickup shelf earlier: need60 .507->in .45-.50
    const shelfA = kbSteer ? (.20 + .06 * shelfGate)
      * smooth01(28, 44, kmhAbsNow)
      * (1 - smooth01(70, 79, kmhAbsNow)) : 0;
    const shelfC = .62 + .07 * shelfGate, shelfW = .30;
    const shelfT0 = Math.tanh(shelfC / shelfW);
    // DRIVE19 saturating kb curve @70 (W1): the deepened shelf
    // above has A/w = .35/.28 = 1.25 > 1 at 70, so its slope
    // goes NEGATIVE near centre — measured dutyR @70 was
    // non-monotonic (.4 duty R42.7, .5 R42.8, .75 R43.9: more
    // duty, wider radius), the operating point sat on the
    // steep low flank (lo-side ±2m band .039 duty, needed
    // duty .260 vs analog .701), and tap drivers limit-cycled
    // (40s adaptive 5.59/6.40m). Widening w / shallowing A
    // restored duty meaning (needed .59-.75, loW .09-.14) but
    // excursion and human got WORSE (16s up to 7.7/7.6, human
    // 4.5-6.1) — grip-capped tightening vs uncapped loosening
    // punishes a high operating duty. Instead blend in, gated
    // 66-70 and faded 70-79 (<=66 and analog bit-identical,
    // tap=analog @80+ preserved), a saturating S-boost
    // q = (p + 1.15*S(p))/2.15, S a tanh step centred p=.10
    // w=.07: steep rise early, flat at the operating point,
    // gentle at small duty, q(0)=0 q(1)=1 monotonic. Needed
    // duty .260->.293 (still far from analog .701 — named
    // cost, Ratin's dial), loW .039->.099, dutyR monotonic,
    // 16s excursion 3.57/6.40 -> 2.88/4.70, 40s 5.59/6.40
    // -> 4.70/4.99, human 3.41/2.15 -> 3.07/1.96, slower
    // human 4.16 -> 3.82; 54-cell robustness aggregate
    // (periods 200-500ms x FF x start offset) mean maxOut
    // 7.55->6.94, meanAbs 2.94->2.78. (400ms 40s is phase-
    // chaotic: a 16um start offset flips 5.15<->7.70 at
    // A=1.2/C=.10, hence A=1.15 chosen on aggregate+duty,
    // not a single phase.) Probed and rejected on
    // top: commit EMA/cap, committed-tau and entry-attack
    // retunes — all worse or phase-chaotic. Single-tap heading
    // @70 +0.04..0.18deg (33-200ms), held-key t90 unchanged.
    const satK = kbSteer ? smooth01(66, 70, kmhAbsNow) // Drive87: salvage 56-64 gate over-steered kb @60-66 (need66 .209 vs .38-.50); sat curve @70 only
      * (1 - smooth01(70, 79, kmhAbsNow)) : 0;
    const shelfAeff = shelfA * (1 - satK);
    const shelfNorm = 1 - shelfAeff
      * (shelfT0 + Math.tanh((1 - shelfC) / shelfW));
    let qShelf = (steerPow
      - shelfAeff * (Math.tanh((steerPow - shelfC) / shelfW) + shelfT0))
      / shelfNorm;
    // Drive21 (W01): shelfAeff>shelfW in 66.1-66.6km/h made qShelf
    // dip 0.0011 (more duty, wider R). Floor at peak; no-op else.
    if (shelfAeff > shelfW) {
      const pStar = shelfC - shelfW * Math.atanh(Math.sqrt(1 - shelfW / shelfAeff));
      const gStar = (pStar - shelfAeff * (Math.tanh((pStar - shelfC) / shelfW) + shelfT0)) / shelfNorm;
      qShelf = Math.max(qShelf, steerPow >= pStar ? gStar : 0);
    }
    const satS = (Math.tanh((steerPow - .10) / .07) + .89137) / 1.89137;
    const satA = this.id === 'pickup' ? 1.41 : 1.15; // Drive86 kb duty @70
    const qSat = (steerPow + satA * satS) / (1 + satA);
    const steerCurve = Math.sign(this.steer)
      * (qShelf + (qSat - qShelf) * satK);
    // DRIVE19 integration (W1+W2): W1 sat curve above is
    // kb-only gated 66-70 fade 70-79; W2 bump below is analog,
    // kb-excluded <72 blended 72-80. Disjoint below 72, so tap
    // excursion @70 and analog needed lock keep worker numbers;
    // 72-79 kb sees sat fading out as bump fades in (tap=analog
    // re-measured on integrated tree, see trace/report).
    // DRIVE19 analog mid-travel bump (Drive18 worst #2): the
    // restored progression left analog needed lock for R44.5 at
    // .51 @66 / .70 @70 while kb tap duty (shelf-boosted above)
    // needs only .30/.26 for the same curve — same corner, two
    // unrelated input fractions — and fixed 47% lock + W grew
    // R55->64m accelerating 50->74 as the ratio remapped under
    // a held stick. A raised-cosine bump on the analog curve,
    // centred .60 lock, zero at .22 and .98 (low-lock resolution
    // and full-lock lat cap untouched, derivative stays positive
    // so more lock never widens), gated in 50-64km/h and out
    // 90-102, buys back mid-travel authority only where normal
    // curves are held: needed lock and accel-out radius growth
    // fall (trace), @100+ fractions/lat ~Drive18-exact.
    // Measured (trace): needed R44.5 .511->.457 @66, .699->.621
    // @70, R100 @90 .541->.483; fixed .47+W R64.5->59.3m @3s;
    // tap=analog @80/90/100 .997-1.027 (Drive18 .997-1.026),
    // full-lock lat bit-identical, slope .5 -2.60->-2.57%/kmh.
    // Cost: .5-lock yaw fraction @90 .687->.760 (Drive17 .953),
    // @66 sensitivity spread +/-.05 lock 5.1->6.7m.
    // Keyboard is excluded below 72 (its shelf already prices
    // duty; tap bands/excursion stay Drive18-exact) and blended
    // in 72-80 so tap duty still means analog at 80/90/100.
    // No bump in a latched drift / under handbrake (counter cap
    // owns the wheel there) or on <=70km/h vehicles (their
    // Drive17 remap band is untouched, cf. truck HOLD-W).
    const bumpGate = s.maxKmh > 70 && this.driftDir === 0
        && !input.handbrake
      ? smooth01(50, 64, kmhAbsNow)
        * (1 - smooth01(90, 102, kmhAbsNow))
        * (kbSteer ? smooth01(72, 80, kmhAbsNow) : 1)
      : 0;
    const bumpS = Math.abs(this.steer);
    const bump = bumpGate > 0 && bumpS > .22 && bumpS < .98
      ? (this.id === 'pickup' ? .065 : .075) * bumpGate // Drive86 longer wb: mid-lock bump trimmed, fractions
        * .5 * (1 + Math.cos(Math.PI * (bumpS - .60) / .38))
      : 0;
    const effCurve = clamp(steerCurve
      + Math.sign(this.steer) * bump, -1, 1);
    const deltaCruise = Math.atan(s.wheelbase / (s.radiusFull * .82)); // slip angles eat ~22% of kinematic lock
    const steerDegRad = s.steerDeg * Math.PI / 180;
    // Drive28 B28 radius-shelf fix. The Drive16 linear-in-delta
    // blend (6-28kmh) collapsed full-lock delta 17.3deg@20 ->
    // 6.5deg@28 (pickup), so full-lock radius shelfed R10.0m@20
    // -> R20.4@25 -> R26.2@30 (+104% in one 5kmh step) then went
    // flat — the same shelf class L5 flagged (10->26m). Radius
    // ~1/delta, so blend LOG-delta linearly in speed instead:
    // radius then grows geometrically (~+32%/5kmh pickup), no
    // shelf, monotonic at every speed. Endpoints preserved:
    // full rack <=4kmh (parking/U-turn), deltaCruise at/above
    // blendEnd (40kmh, slow vehicles scaled to their top), so
    // every >=40kmh radius/lat/tap gate is bit-identical and
    // deltaLim still caps lat below that. Cost: more lock at
    // 25-35kmh than Drive16 (pickup delta ~11deg@30 vs 6.5,
    // R~15.5 vs 26.2, lat ~0.46g) — village curves tighten
    // instead of running wide; partial-lock fractions scale
    // with it (effCurve x deltaMaxTurn), duty still means lock.
    // Slow lean cycle blends past its 32kmh top (else radius
    // steps >60%/5kmh); tractor must reach cruise delta by
    // ~32 or full-lock+handbrake at 90% top slips 7deg
    // (drift-identity guard is beta<6, trace-gated).
    const blendEnd = s.lean && s.maxKmh < 36 ? 38
      : Math.min(40, Math.max(32, .9 * s.maxKmh));
    // Trail-brake freeze: the authored cap must not GROW as
    // braking bleeds speed (held .7 lock braking 50->25kmh
    // gained delta and yaw 62deg/s scooter / beta 6.4 pickup
    // — the wheel turning itself). Blend reads speed +
    // 14kmh at full pedal, so lock only ever holds/shrinks
    // under braking; no-brake radii bit-identical.
    const blendKmh = vx < 0 ? Math.min(kmhAbsNow, 7) // reverse = parking rack
      : kmhAbsNow + 14 * this.brakePedal;
    const blendU = clamp((blendKmh - 4) / (blendEnd - 4), 0, 1) ** 1.2; // ^1.2 keeps parking lock (U-turn dia) while radius steps stay geometric
    // Drive32 w27b kink fix (w05 REPORT): the blend reached
    // deltaCruise at blendEnd (40kmh) and stopped, while deltaLim
    // (grip) only bites ~55, so full-lock R stepped x1.38 35->40
    // then plateaued 40-50 (x1.01/x1.02) and latG DIPPED .50->.47
    // — authority collapsed at ~0.5g, steering cap not tyre. Fix
    // by raising post-join authority, not lowering pre-join (a
    // smoothstep blendU would widen R@30-35, Ratin's complaint):
    // from join=blendEnd-5, log-delta declines at a constant
    // -2%/kmh tail to deltaCruise (~50kmh pickup, where
    // deltaLim takes over), so R grows ~x1.11/5kmh and latG rises
    // monotonically toward the grip limit. <=join and >=tail-end
    // are bit-identical to Drive31; only the 35-50 band moves.
    // Cycle/tractor excluded (maxKmh<40): cycle blend already
    // runs past its 32kmh top (no plateau in range); tractor
    // tail measured full-lock+handbrake beta 3.2->8.8deg @30.6
    // (drift-identity guard beta<6), so its R@30=16.5 proposed
    // miss stands rather than break the guard. Trail-brake
    // freeze preserved: tail reads blendKmh like the blend. Cost: full-lock delta
    // 40-50 is larger (pickup 8.0deg@40 vs 6.5), partial-lock
    // fractions in that band scale with it (duty still = lock).
    const logDeltaBlend = Math.log(steerDegRad)
      + (Math.log(deltaCruise) - Math.log(steerDegRad)) * blendU;
    const tailJoin = blendEnd - 5;
    const logDeltaJoin = Math.log(steerDegRad)
      + (Math.log(deltaCruise) - Math.log(steerDegRad))
        * clamp((tailJoin - 4) / (blendEnd - 4), 0, 1) ** 1.2;
    const deltaMaxTurn = Math.exp(s.maxKmh < 40
      || blendKmh <= tailJoin ? logDeltaBlend
      : Math.max(Math.log(deltaCruise),
          logDeltaJoin - (this.id === 'pickup' ? .0188 : .02) * (blendKmh - tailJoin))) // Drive90 curve tail slope: lock44.5 parking fix trimmed cruise delta ~0.6%, restore lane-change settle
      // Drive90 reds village lock: Drive86 wb x1.09 widened pickup
      // full-lock R@30 14.7->15.0 (drive72Physics <=14.8 red);
      // radiusFull 32->31 restored R but broke trace tap bands
      // (needed duty .442->.411). +2.5% road-wheel angle gated
      // out by 38kmh restores village radius only; cruise,
      // tap duty and slalom @40+ are bit-identical. (+2.5% measured)
      // Integrator: composed on curve lock44.5/tail .0188 — R@30
      // re-measured (margin was .08m on reds-only tree).
      * (this.id === 'pickup' && vx >= 0 // forward only: reverse full-lock scrub pin
        ? 1 + .025 * smooth01(12, 26, blendKmh)
          * smooth01(38, 32, blendKmh) : 1); // zero at parking (curvePhysics R@5 pin), full 26-32
    // Counter-steer = steering against an established slide
    // (driftDir), not against geometric beta in a grip turn.
    const counterK = (this.driftDir !== 0 && this.steer * this.driftDir < 0
      ? smooth01(.03, .28, Math.abs(beta)) * smooth01(.05, .3, Math.abs(this.steer))
      : 0) * DRIFT[this.id].blend; // DRIVE13 per-vehicle (was .3+.7*driftGain)
    const counterCeil = Math.min(steerDegRad, 26 * Math.PI / 180);
    const deltaMax = deltaMaxTurn
      + Math.max(0, counterCeil - deltaMaxTurn) * counterK;
    // Drive12 MONOTONIC LOCK: deltaMaxTurn was speed-flat above
    // 24km/h (pickup 8.74deg at 30 and at 96 alike), so past ~55
    // full lock drove the front tyres well past their Pacejka peak
    // (alphaF -16deg, beta pinned ~10deg slide) and MORE lock gave
    // a WIDER radius (@72 steer .5 R42.6 beat full lock R48; @96
    // steer .25 was tightest) — Ratin's "cannot take normal curves".
    // Cap delta at the grip limit instead: deltaLim = kinematic
    // angle for R at latCap (gripG*.97, surface-scaled: pickup
    // ~0.87g honest) + ~0.9deg understeer (alphaF-alphaR at peak).
    // Algebraic soft-min between demanded delta and deltaLim, not
    // a hard clamp: village partial-lock mapping is near-unchanged
    // (deltaLim >= deltaCruise below ~47, soft-min only bites near
    // the limit), extra lock near the limit adds little but NEVER
    // widens the radius, and full-lock delta shrinks with speed
    // (pickup 8.7deg @30 -> 4.9 @66 -> 2.8 @96 -> 1.4 @152) so
    // highway steering stays stable. Understeer allowance scales
    // with 1/grip^2 (soft-tyre truck/tractor need more alpha to
    // reach their lower limit; stiff lean vehicles ~none — scooter
    // peaked at delta 2.2deg and slid beta 11deg past it).
    // Counter-steer blends back to the old rack travel (counterK)
    // — catching a slide still gets real angle, then the balance
    // cap below grades it.
    // DRIVE13 LOW-GRIP MONOTONIC: latCap scaled with NOMINAL grip
    // (clamp .45..1) while the tyres' effective mu scales grip^2
    // (muSurf), so on dirt/grass/field the cap demanded more lat
    // than the patch has: alphas blew past the rear Pacejka peak,
    // the rear force collapsed to its .56 asymptote and the car
    // slide-flipped (beta pinned ~11deg) — more lock then gave a
    // WIDER radius (pickup dirt@70 steer .5 R59.8 -> .6 R93.6
    // transient, settled slide R70 vs grip R65; 40 widening steps
    // across vehicles/speeds/surfaces, tarmac clean). latCap now
    // derives from muSurf itself (same .97/1.14 of mu as tarmac,
    // incl. bump/load/loaded scaling), so the demand/mu ratio —
    // and the alphas — match tarmac on every surface. Non-lean
    // gets (1+.30roll): the rear soil-berm boost below (muRy)
    // raises the achievable lat above muSurf; lean vehicles get
    // (1-.08roll) (Drive42 w01: .25 double-counted grip^1.3 in
    // muSurf — scooter lat util fell 86% tarmac -> 57% grass,
    // R45.8m@40; .08 keeps washout allowance, beta unchanged,
    // monotonicity held on all surfaces in probe). Tarmac
    // uniform is numerically identical to centre-sample.
    // DRIVE14 tight-curve margin (w1): @70 full lock ran wide on
    // R44.5 (R44.6) because this cap sat ~8% below tyre peak
    // (alphaF -4.0 vs 8.4deg peak). Non-lean .97->1.02 gated to
    // stiff-tyre (gripG>=.72 pickup) + tarmac; loose keeps
    // Drive13 calibration. Pickup latCap .825->.868g.
    // Drive15: non-uniform latCap from the limiting axle's
    // load-weighted mu/eff/roll (muLat/effLat/rollLat above),
    // same calibration shape; uniform verbatim.
    // Steer-gated: partial lock at modest lat, rear-loose
    // rotation is real (Drive14 trace gate steer.5@40 rear
    // yaw > tarmac); the cap only bites near full lock where
    // demand approaches the rear patch limit.
    const rearSplitK = uniform ? 1
      : 1 - .75 * Math.max(0, effAxleF - effAxleR)
          * smooth01(.5, .75, Math.abs(this.steer)); // Drive45 w05b
    // Drive52 w06 inside-loose split: berm boost + front-wash
    // allowance read load-weighted axle roll, so inside wheels
    // in mud/water (roll 1.25-1.4, grip .45) with the loaded
    // outside pair on pucca granted both as if the loaded
    // patches were loose. Demand lat .67g (pickup@50-66) then
    // saturates the inside rear past its Pacejka peak:
    // beta -10..-12deg slide capture, steer .5->.7 flips
    // beta -.5 -> -11.9 at the same R (more lock, no tighter,
    // just sliding); truck@40 / auto@30 same capture. Outside
    // drop (loaded pair loose) is clean (beta ~0, widens).
    // Berm/wash are loaded-patch phenomena: grade both rolls
    // to the OUTSIDE patches as lock builds (steer .35-.60,
    // earlier than rearSplitK so radius stays monotonic in
    // lock through the gate). Uniform: outside roll = roll.
    // Rear-only loose: outside front roll 0, boost still off.
    // Front-only loose: outside rear roll 0, boost now off
    // too (was granted via rollLat=rollAxleF). Both-loose /
    // outside-loose keep the full boost and wash allowance.
    const outGate = uniform ? 0
      : smooth01(.35, .60, Math.abs(this.steer));
    const outF = this.steer >= 0 ? 1 : 0; // outside front idx
    const rollOutF = wsurf[outF].roll;
    const rollOutR = wsurf[outF + 2].roll;
    const bermRoll = uniform ? roll
      : Math.min(rollLat, rollAxleF) * (1 - outGate)
        + Math.min(rollOutF, rollOutR) * outGate;
    const washRoll = uniform ? roll
      : rollAxleF * (1 - outGate) + rollOutF * outGate;
    // Berm/wash removal alone does not break the capture at
    // higher speed (pickup@60 beta -8.6, truck/auto unchanged):
    // inside plough drag (rollForce ~-3.7 m/s2/tyre at 55)
    // yaws the nose into the loose side (rollMoment) while
    // deltaLim still demands near-tarmac lat from the loaded
    // outside pair, so both axles run past the Pacejka peak
    // (alpha ~-13deg) in a spin equilibrium — W-held free
    // entry @66 rotates 331deg in 8 s. Bound demand by the
    // inside/outside eff split, but only for deep loose
    // inside (mud/water roll >=~1.1 vs pucca outside): grass
    // straddle (roll .7, clean) and water/patri canal edge
    // (eff split .32, clean) are untouched. Outside-loose,
    // rear/front-loose and uniform splits have effIn>=effOut
    // or rollIn low, so they are bit-identical.
    const inF = 1 - outF;
    const effIn = (effI[inF] + effI[inF + 2]) / 2;
    const effOut = (effI[outF] + effI[outF + 2]) / 2;
    const rollIn = (wsurf[inF].roll + wsurf[inF + 2].roll) / 2;
    const insideSplitK = uniform ? 1
      : 1 - .50 * Math.max(0, effOut - effIn)
          * smooth01(.9, 1.2, rollIn)
          * smooth01(.35, .60, effOut - effIn) * outGate;
    // Soft-tyre classes (truck Bf8/auto Bf9) still capture at
    // 50/40 with demand cut: the inside-drag yaw moment alone
    // equilibrates past the rear peak. That moment inherits
    // the pace-calibrated plough drag whole (Drive17 asymK
    // note; its 55-130 grading never reaches truck/auto curve
    // speeds). Grade the moment itself in the same deep
    // inside-loose/full-lock cell — hands-off straddle pull
    // (outGate 0) and every clean split keep full bite.
    const insideDragK = uniform ? 1
      : 1 - .60 * smooth01(.9, 1.2, rollIn)
          * smooth01(.35, .60, effOut - effIn) * outGate;
    const latCap = (uniform ? muSurfAgg : muLat) * (s.lean ? 1.02 - .05 * smooth01(50, 60, kmhAbsNow) /* Drive22 scooter @62 rear saturation flip beta12.4->2.2 */
        // Drive46 w06: cycle (lean .45, cgH/wb .79) full-lock
        // held @16kmh slide-flipped beta-10.9 (geometric beta
        // there is ~+8; scooter lean .35 +6.6) and brake-in-turn
        // 32->8 betaPk-7.3/yaw57. Its rear patch cannot balance
        // the scooter-calibrated 1.02 demand; grade lean demand
        // down with lean angle (cycle x.92, scooter unchanged).
        // Tarmac only: loose cycle beta was already clean and
        // patri R@25 gate (<=16m) needs the full demand there.
        - .10 * smooth01(.35, .45, s.lean)
          * smooth01(.8, .95, uniform ? surfGripEff : effLat)
        : .97 + .05 * smooth01(.8, 1, uniform ? surfGripEff : effLat)
          * smooth01(.72, .85, s.gripG)) / 1.14
      * (s.lean ? 1 - .08 * (uniform ? roll : rollLat)
                // Drive45 w05: berm boost needs BOTH axles loose.
                // Rear-only loose (front tarmac, rear grass/patri
                // off the road edge) made rollLat=.7 and demanded
                // ~21% more lat than the rear patch holds: rear
                // alpha past peak, beta~-12deg slide capture,
                // radius tightened @50 (R23.3 vs 27.6 uniform),
                // fishtail yaw 22-58deg/s on rear drop-off @60.
                // min(rollLat, rollAxleF): uniform verbatim,
                // both-loose ~unchanged, rear-only boost removed.
                : 1 + (this.id === 'pickup' ? .12 : .30) * bermRoll) // Drive86 pickup berm trim
      // Drive45 w05b: rear-balance cap. When the rear axle is
      // much looser than the front (eff split), total lat is
      // bounded by what the rear patch can balance, not by
      // muLat alone: front tarmac otherwise supplies .83g
      // total (pickup@60) while the grass rear collapses past
      // its peak -> beta~-12deg slide. Scale demand down with
      // the eff split (grass rear/tarmac front: x.81); uniform,
      // both-loose, front-loose and left/right split diff~0.
      * rearSplitK * insideSplitK; // Drive52 w06
    const rLim = (vx * vx) / Math.max(latCap * 9.81, .1);
    // Drive demand eats rear lateral grip through the friction
    // ellipse (scooter/truck hold-W plowed wide at lat .46/.56 vs
    // .70/.68 coasting), so the front needs more angle under power
    // to reach the same yaw — allowance grows with longitudinal
    // tyre demand, throttle only (braking keeps the tight cap:
    // trail-brake rotation stays bounded). Cycle excluded: pedal
    // demand is not tyre-limited drive and would re-open its
    // full-lock slide (radiusFull 16->21 fixed that state).
    // Drive13: boost scales with effective grip — on loose ground
    // the extra angle only pushes alpha past the peak (full-W
    // widening steps 49 -> 39 held-speed; tarmac unchanged).
    const driveBoostBase = input.throttle > 0 && !(s.lean && s.lean > .4)
      ? Math.min(.026, .011 * Math.max(0, fxF + fxR)) * effFront : 0; // drive15 front patches
    // Drive64 lane03 power-on full-lock widening: coast full lock
    // held R44.5 at truck62/pickup70, but W+A/D (how Ratin drives)
    // ran R47.6/45.2 — truck@60 W R45.2 lat .626 vs coast R39.9
    // lat .710, truck@50 +19% R. Load transfer (axPrev*cgH/wb)
    // unloads the front patch and the rear ellipse eats alphaR
    // (truck@60 alphaR -4.6 -> -3.3deg); the base boost above
    // only raised deltaLim, while deltaDemandFull (authored
    // speed cap) bound first at village speeds, so most of it
    // never reached the wheel. At curve speed + real lock the
    // allowance now scales with soft-tyre/high-CG need
    // ((12/Bf)^2 * cgH/wb: truck/lorry/auto >> pickup) capped
    // +0.92deg over base, and the same gated share is added to
    // deltaDemandFull below. Gate is steer x speed (an ayPrev
    // saturation gate was bistable: R cliff .65->.70 lock).
    // FWD sedan keeps its power-understeer identity, lean
    // vehicles and handbrake/drift are untouched, coast and
    // <=42km/h are bit-identical. Result W/coast R: truck@60
    // 1.13 -> 1.04, truck@62 R47.6 -> 43.6, pickup@70 1.06 ->
    // 1.01, lorry@78 1.25 -> 1.10; lat stays <= coast + .01g.
    // Drive68 lane06: per-vehicle audit found the Drive64 gate
    // left three classes running wide power-on at cruise/curve
    // speeds: lean bike/scooter were excluded outright (bike W
    // full-lock R54.6m @64 vs coast 40.7, lat only .59g of .80
    // grip — delta-starved, not grip-capped; scooter needed
    // .67 lock @58), and the flat +0.92deg cap starved the
    // soft-tyre/high-CG classes it was sized for (truck needed
    // .87 lock / .79 kb duty @62, full R44.1 barely inside
    // R44.5 and R49.0 with 800kg aboard; lorry .74 @60). The
    // allowance now includes lean (cycle top 32 < speed gate,
    // untouched; lean share graded by cgH/wheelbase so the
    // scooter does not overshoot its grip the way the bike
    // needs), the gate engages early (.25 lock) only where
    // need is real so the partial-lock operating point gains
    // margin without a mid-lock sensitivity cliff on the
    // pickup (its gate stays ~Drive64), and the cap scales
    // with need x (1+loadRatio) instead of flat +0.92deg
    // (pickup floor x1 = Drive64 cap). Result (W, R44.5):
    // every vehicle needs <=61% lock at cruise50 (or top) and
    // <=74% at its curve-top, kb duty <=58% cruise / <=72%
    // top, full-lock R<=43.3 at curve-top; laden truck@62
    // still saturates R45.6 (alpha peak — brake laden).
    // FWD sedan power-understeer identity, coast, <=42km/h
    // and drift/handbrake stay untouched.
    // steering-margin.test.ts gates all of it per vehicle.
    // Drive70 lane04: loose surfaces were the remaining hole.
    // The effFront gate smooth01(.65,.9) (eff=grip^1.3:
    // kharanja .90, kachcha .77, patri .68) plus the x effFront
    // boost scaling collapsed this allowance exactly where the
    // rear ellipse eats the most alpha, so holding W ran WIDER
    // than coast at cruise50 full lock — truck kachcha R38.6
    // coast -> 45.2 W, patri 44.7 -> 53.6; bike 40.1 -> 46.1 /
    // 51.3 -> 59.6; scooter/auto/lorry likewise past R44.5 on
    // kachcha — at lat only .43-.45g of .54-.66 muCap and
    // alphaF -3.2..-5.6deg (peak 7-9): delta-starved, not
    // grip-capped. Gate now smooth01(.40,.70,effFront) and the
    // boost share scales (1+1.2(1-effFront)) to offset the
    // x effFront shrink (pucca eff=1: bit-identical; sedan FWD
    // and cycle/tractor speed-gated paths unchanged). Result
    // cruise50 W full R: kachcha every vehicle <=43.4 (need
    // <=.90 lock, was >1.0 for five), patri 50.1-52.8 (was
    // 53.6-59.7; still wide at 50 on a canal bank — brake,
    // asserted as a band), beta <=1.8deg, alphaF <=6.4deg,
    // zero widening steps steer .3-1 on any surface.
    // steering-loose.test.ts gates it + drift/braking bands.
    // Drive71 lane04: that loose allowance is a village-curve
    // (cruise50) compensation; left on at highway speed it
    // re-opened the Drive17 yaw cliff on grass (pickup thr1
    // full-lock overshoot 60/70/80: 3.7/5.3/6.0% pre-Drive70
    // -> 5.4/5.5/6.51%, gate <=6.5; tar bit-identical). The
    // pre-Drive70 comment was right up there: extra loose
    // angle = overshoot, ESC owns recovery. So only the
    // loose INCREMENT (gate lift + boost share) tapers out
    // 54->68kmh back to the pre-Drive70 gate/share; <=54
    // (cruise50 kachcha/patri envelope) and pucca (eff=1,
    // both gates 1, share x1) are bit-identical to Drive70.
    const looseVillage = 1 - smooth01(54, 68, kmhAbsNow);
    const effGateOld = smooth01(.65, .9, effFront);
    const effGate = effGateOld + (smooth01(.40, .70, effFront)
      - effGateOld) * looseVillage;
    const driveNeed = (12 / P.Bf) ** 2 * (P.cgH / s.wheelbase / .3)
      * (1 + 1.0 * Math.min(this.loadRatio, .9)); // laden: more alpha eaten
    const driveSat = smooth01(.45 - .20 * clamp(driveNeed - .5, 0, 1),
        .85, Math.abs(this.steer)) // early only where need is real (pickup gate ~Drive64: no mid-lock cliff)
      // Drive73 lane02: bike gate opens at village curve speed
      // (30-46 vs 42-58): at 40 W full lock was delta-starved
      // (R26.6 lat .47) because this allowance was still shut.
      // Non-bike gate values unchanged (bit-identical fleet).
      * smooth01(this.id === 'bike' ? 30 : 42,
          this.id === 'bike' ? 46 : 58, kmhAbsNow)
      * (1 - smooth01(72, 86, kmhAbsNow)) // ESC owns >72 recovery
      * effGate // Drive70 loose allowance, Drive71 village-speed taper
      * (s.driveF || input.handbrake
          || this.driftDir !== 0 ? 0 : 1);
    const driveBoost = Math.min(
      driveBoostBase + .016 * clamp(driveNeed, 1, 2.8)
        * (s.lean ? clamp(P.cgH / s.wheelbase / .54, .6, 1) : 1)
        * driveSat * effFront * (1 + 1.2 * (1 - effFront) * looseVillage), // Drive70 share, Drive71 taper; pucca x1
      driveBoostBase * (1 + 3 * driveSat * driveNeed));
    const deltaLim = Math.atan(s.wheelbase / Math.max(rLim, .01))
      // Drive13: understeer allowance grows on loose surfaces
      // (front wash vs rear berm = bigger alphaF-alphaR at the
      // limit; lean allowance grows faster, its tarmac .1 factor
      // starved loose radii); without it the muSurf cap
      // over-widened low-grip radii (grass@40 full R35.3 vs
      // 32.2, field 58.2 vs 50.3, cycle grass@30 29.4 vs 26.0).
      + .020 * (0.85 / s.gripG) ** 2 /* Drive25 integrator coupling: w04 P7+aero.70 coast decel -1.42->-1.11 cost front load, full lat .905->.880, needed@70 .71->.84; allowance restores w01 point (.707/.903) */ * (Math.min(s.wheelbase, 2.9) / 2.9) // Drive86 cap allowance wb scaling (pickup lat/fractions)
        * (s.lean ? .1 * (1 + 8 * washRoll)
                  : 1 + 2 * washRoll) // drive15 front wash, Drive52 outside
        * (1 - .35 * smooth01(100, 150, kmhAbsNow))
        * rearSplitK // Drive45: allowance assumed rear berm bite
      // Drive62 lane06: bike deltaLim kinematic angle ~1/v^2 fell
      // below the ~3deg alpha its tyres need (lat .75g@60 -> .38g@96,
      // R189m at top). Alpha allowance floor, bike/high-speed only.
      // Drive78 lane05: bike coast full-lock cliff at 66->67
      // (R41.4 lat.820 -> R52.7 lat.669, +27%/1kmh; W held was
      // smooth R45.7->46.4 because driveBoost supplies the
      // alpha the lean .1 allowance starves coast of). A small
      // alpha bump gated 66-68.5, faded 71-77, lifts the
      // washed equilibrium back toward grip: R48.2/49.7/52.6
      // @68/70/72, lat <=.78, |beta|<=2.5. Larger bumps
      // (+.004 from 64, +.010) slide-flip the rear (beta-12);
      // <=66 and >=80 are bit-identical, fleet untouched.
      + (this.id === 'bike' ? .012 * smooth01(75, 95, kmhAbsNow)
          + .0032 * smooth01(66, 68.5, kmhAbsNow)
            * (1 - smooth01(71, 77, kmhAbsNow)) : 0)
      + driveBoost;
    // DRIVE15 lean trail-brake delta: as speed falls deltaLim grows
    // (rLim shrinks) and the front keeps demanding full lateral
    // force from a rear patch braking has unloaded — the scooter
    // spin above. Under service-brake pedal, a leaned vehicle
    // stands up and runs wider instead: deltaLim tightens with
    // pedal x lateral load. No pedal: unchanged.
    // Drive36 w01 trail-brake delta trade (non-lean, highway):
    // S+full lock @100 decelled only ~3.83m/s2 (combinedCap at
    // latUse .92, lat .885g) — barely better than holding W,
    // ~57m 100->66 vs 28.3m straight — because deltaLimEff
    // kept demanding max lateral force under the pedal and
    // Drive34 scrub excludes S (throttle<0). Trade lateral
    // for longitudinal like ESC/trail-brake: deltaLim x.66 at
    // full pedal/lock @95+ tarmac, lat ~.70g frees ~6.7m/s2
    // braking inside the same friction circle; gate fades
    // <78kmh so village curve authority returns as speed
    // bleeds. <=78kmh, steer<=.55, no-brake, loose surface
    // and every <=62kmh vehicle: bit-identical.
    const trailTrade = !s.lean && s.maxKmh > 80
        && !input.handbrake && this.driftDir === 0
      ? 1 - .34 * this.brakePedal * smooth01(78, 95, kmhAbsNow)
          * smooth01(.55, .85, Math.abs(this.steer))
          * smooth01(.8, .95, surfGripEff)
      : 1;
    const deltaLimEff = s.lean && this.brakePedal > .05 && !input.handbrake
      ? deltaLim * (1 - .45 * this.brakePedal
          * smooth01(.25, .75, Math.max(
              Math.abs(this.ayPrev) / Math.max(brakeCap, .01),
              smooth01(.3, .8, Math.abs(this.steer)) * .75
                * smooth01(25, 45, kmhAbsNow))))
      : deltaLim * trailTrade;
    // DRIVE16 high-speed ratio remap (Drive15 worst #2): above
    // 24km/h deltaMaxTurn was speed-flat (pickup 8.74deg), so at
    // highway speed the deltaLim soft-min did all the limiting
    // and lock saturated by ~25% (settled yaw 90% of full at
    // .25 lock @100/130, 96% at .20 @170; increments past .4
    // lock ~0.000 — dead plateau, then the whole response in
    // the first quarter of travel = snap). Real speed-sensitive
    // steering instead shrinks the ratio: blend full-lock demand
    // 72-92km/h from deltaMaxTurn down to 1.20x deltaLimEff
    // (surface/drive/lean-aware, so dirt and trail-brake remap
    // too; never above deltaMaxTurn). Full lock still demands
    // past the grip angle, so soft-min settle delta/lat are
    // ~unchanged (probe: full yaw/lat @100 17.43/.861 ->
    // ~17.3/.86), but partial lock now spreads across the whole
    // travel: yaw fraction ~.13/.34/.68/.93 at .1/.25/.5/.75
    // lock @130 instead of .31/.90/1.00/1.00. Counter-steer
    // rack travel (deltaMax blend below) is untouched.
    // DRIVE17: geometric (log-space) interpolation on the
    // log-speed steerHsK above — demandFull falls as a power
    // law of speed through the transition, so partial-lock yaw
    // unwinds at a near-constant %/kmh instead of cliffing
    // 74-90 then flattening. Endpoints identical: deltaMaxTurn
    // at k=0, 1.20x deltaLimEff at k=1 (Drive18: >=98km/h
    // pickup); full-lock settle
    // delta/lat are soft-min-set and ~unchanged throughout.
    const deltaDemandAuthored = Math.min(deltaMaxTurn,
      deltaMaxTurn * (1.20 * deltaLimEff / deltaMaxTurn) ** steerHsK)
      + driveBoost * driveSat;
    // Drive73 lane02 BIKE LAT-G STEERING. Drive72 reverted bike
    // radiusFull 21->30: shrinking the authored cruise radius
    // steepens the log-delta blend until the B28 shelf steps
    // 89%/5kmh — the authored ceiling is the wrong knob. Measured
    // on Drive72 (pucca full lock coast): R18.2 lat.69 @40,
    // R16.6 lat.58 @35, W-held R26.6 lat.47 @40, against grip
    // .80g (R16.5 @40 at .76g). The authored demand bound BELOW
    // deltaLim (latCap ~.81g, rLim 15.6m @40), so the lat-g cap
    // never bit in the village band. Fix: clamp the authored
    // demand between lat-g bounds derived from the cap itself
    // — a floor where it sags (0.95 x deltaLimEff lifts the
    // 30-42kmh demand to near the grip limit) and a ceiling
    // where it overshoots (authored demand slide-flipped the
    // rear, beta 12deg @45 lat .80; ceiling 0.88 x deltaLimEff
    // there; 1.45 elsewhere, where authored demand is honest
    // and soft-min settle is demand-insensitive).
    // Blended in log-space 26-36kmh so radius stays geometric
    // (no shelf step, B28 gate unrelaxed); parking untouched.
    // deltaLimEff already carries surface-scaled latCap (on
    // loose ground the floor sits below authored demand, so
    // loose radii stay authored/honest), split-surface cuts,
    // lean trail-brake shrink and the driveBoost allowance —
    // inherited, not duplicated. Excluded in reverse /
    // handbrake / latched drift (rack + counter cap own
    // delta). Non-bike: u=0, authored demand bit-identical.
    const bikeLatU = this.id === 'bike' && vx > 0
        && !input.handbrake && this.driftDir === 0
      ? smooth01(26, 36, kmhAbsNow) : 0;
    // Drive78 lane02 turn-in feedforward: delta demand anticipates
    // the lat the rider just asked for instead of waiting for
    // ay/yaw/lean to build through their stacked lags. Floor and
    // ceiling both lift by a decaying factor for ~1s after a
    // fresh press (full under power, half coasting), village
    // band only, fading out by 54kmh so the 40-45 flip guard
    // and highway honesty keep their settled values. Settled
    // (press age >~2s) is bit-identical Drive73.
    const bikeTurnFF = this.id === 'bike'
      ? .22 * Math.exp(-this.bikeTurnT / .55)
        * (input.throttle > 0 ? 1 : .5)
        * (1 - smooth01(46, 54, kmhAbsNow)) : 0;
    const bikeLatFloor = .95 * (1 + bikeTurnFF) * deltaLimEff;
    // Ceiling is a pucca flip guard: on loose ground authored
    // demand already runs wide of the (surface-cut) cap and
    // cutting it further only widens honest loose radii.
    const bikeLatCeil = (1.45 - .57 * smooth01(40, 45, kmhAbsNow)
        * (1 - smooth01(45, 52, kmhAbsNow))
      + .45 * (1 - smooth01(.85, .98, surfGripEff)))
      * (1 + .6 * bikeTurnFF) * deltaLimEff;
    const deltaDemandClamped = clamp(deltaDemandAuthored,
      Math.min(bikeLatFloor, bikeLatCeil), bikeLatCeil);
    const deltaDemandFull = bikeLatU > 0
      ? Math.exp(Math.log(deltaDemandAuthored) * (1 - bikeLatU)
          + Math.log(deltaDemandClamped) * bikeLatU)
      : deltaDemandAuthored;
    const deltaDemand = effCurve * deltaDemandFull;
    const deltaTurn = deltaDemand
      / (1 + (deltaDemand / deltaLimEff) ** 8) ** .125;
    let delta = deltaTurn
      + (effCurve * deltaMax - deltaTurn) * counterK;
    let counterFloorDelta = 0;
    if (this.driftDir !== 0 && this.steer * this.driftDir < 0) {
      // DRIVE12: counter-steer HOLDS the slide. Cap was .8*beta —
      // front wheels aimed along velocity, alpha_f~0, no front
      // force to balance the rear moment, yaw unwound and beta
      // collapsed (anti-GTA). Cap ~.5*beta keeps alpha_f biting
      // into the turn: front moment balances rear, beta/yaw hold
      // while heading rotates around the corner; more counter =
      // slower rotation, full counter still holds (keyboard).
      // DRIVE13: that .5 was pickup geometry. Alpha_f balance
      // needs |delta| ~= beta - a*yawRate/vx - alpha_target, so
      // short-wheelbase/soft-front vehicles need a larger,
      // quadratic cap (DRIFT capK/capQ)
      // (truck/scooter/auto, DRIFT table); the old gain/Bf
      // scaling gave them ~.18*beta, alpha_f -6..-18deg, truck
      // beta unwound and died, scooter beta spun to 40deg.
      // Pickup cap at beta 10deg is ~4.6deg, near the old value;
      // its sustain comes from scrub/intent floors + cap shape.
      // Drive28 B30 kachcha counter-hold: cap calibrated on tarmac
      // over-catches on loose ground at village speed — pickup
      // entry40 full counter (keyboard hold, Drive25 5a) beta decayed
      // 10.3->0.9deg in 3s then flipped to -12.6; scooter flipped
      // even at -.45 counter. Front patch on kachcha (grip .82)
      // needs less angle to balance the rear moment (rear berm
      // boost + lower mu), so scale the HOLD cap down as surface
      // grip falls, graded by counter magnitude. Handbrake-only:
      // catch/recovery (Space released, catchEff growth) untouched,
      // tarmac (surfGripEff 1) bit-identical.
      // Drive42 w02: counter-hold cap was speed-blind. Balance delta
      // ~= beta - a*yawRate/vx - alphaTarget, so at village speed
      // (25-35kmh) the 50kmh-calibrated cap over-catches: beta
      // decayed 11->0 in ~0.75s, latch cleared, held counter became
      // opposite into-steer and re-initiated a -12deg drift (pickup/
      // scooter/truck; gates only held at 47-50kmh). Scale cap down
      // below 42kmh; >=42 and Space-release catch bit-identical.
      const looseHoldK = input.handbrake
        ? (1 - .25 * smooth01(.95, .70, surfGripEff)
            * smooth01(.25, .70, Math.abs(this.steer)))
          * (1 - .3 * smooth01(42, 24, Math.abs(vx) * 3.6))
        : 1;
      // Drive32 w27b countersteer steady-R fix (w05: beta caught
      // 0.33s but steady radius 0.78s vs v2 0.7s). Measured cause
      // is not the .55 release below: capTgt ~ beta, so as beta
      // dies the cap collapses with it (pickup delta -8.1deg@.07s
      // -> -1.7deg@.37s), the latch clears at beta<1.6deg, and
      // the else-branch .35rad/s release then needs .24s to give
      // full counter delta back, plus yaw lag. Two catch-gated
      // changes: (1) cap floor grows with sustained hard counter
      // (catchT, not beta-gated catchEff which dies with beta),
      // so the wheel does not collapse through the catch;
      // (2) post-latch release is fast while the driver still
      // holds the catch direction. Counter-HOLD (Space+W) never
      // sets catchT, power-slide partial counter neither, so
      // hold sustain is untouched; releasing the wheel restores
      // the slow .35 unwind. Flip guard: floor tops at .097rad
      // (5.6deg, under cruise delta) and rear-bite/yaw-whip
      // catch terms are unchanged.
      const capFloor = .022 + .075 * smooth01(.1, .4, this.catchT);
      const capTgt = Math.max(capFloor,
        (.934 + DRIFT[this.id].capSlope * (Math.abs(this.steer) - .45))
          * (DRIFT[this.id].capK * Math.abs(beta)
             + DRIFT[this.id].capQ * beta * beta + .008)
          * looseHoldK
          * (1 + 1.0 * catchEff)); // Drive22 catch cap growth (was 1.6 open-loop)
      counterFloorDelta = DRIFT[this.id].counterFloor
        * smooth01(.08, .3, Math.abs(this.steer)) * capTgt;
      // Cap bites fast, releases slow: holding full counter past
      // the catch must not jump the wheel -1.7 -> -8.7deg in a frame.
      this.capState = capTgt < this.capState
        ? Math.max(capTgt, Math.min( // Drive25 5e wheel never past ~13deg on flip
            this.capState + (capTgt - this.capState) * (1 - Math.exp(-dt / .03)),
            capTgt * 2.2))
        : Math.min(capTgt, this.capState + (.55 + .6 * catchEff) * dt); // Drive25 5e faster release
    } else {
      // Drive32 w41: cap release .35rad/s strangled initiation
      // for ~0.7s after a false counter-cap crush (wheel 13->2deg
      // at 25kmh, beta pinned ~0 till .5s). Into-steer handbrake
      // initiation gets the lock back fast; catch-flip release
      // (countering branch above) unchanged.
      const catchRelease = input.steer * this.catchDir > .5
        ? 1.7 * smooth01(.08, .25, this.catchT) : 0; // w27b
      this.capState = Math.min(1, this.capState
        + ((input.handbrake && input.throttle > 0
            && s.driftGain >= .25 ? 1.4 : .35) + catchRelease) * dt); // w41+w27b union
    }
    // Drive28 B28 rut kickback: a front tyre dropping into a
    // rut/bund edge (per-tyre bump/roll up, grip down on one
    // side) tugs the wheel TOWARD that side within ~0.15s and
    // releases over ~0.5s after exit — the v2 Table 2 steering-
    // kickback contract, previously unproven (alignDelta is
    // gated off at rut speeds and takes 2.2s). Signal is the
    // FL-FR surface asymmetry main already feeds per tyre;
    // uniform surfaces give exactly 0, so every uniform trace
    // is bit-identical. Magnitude: 12cm-rut proxy (bump 1.0 vs
    // tarmac .12, grip .45, roll .5) -> ~1.7deg pickup @30kmh
    // hands-off; a dirt shoulder edge -> ~1.0deg. Gripping the
    // wheel (steer input) absorbs ~45%, speed fades it above
    // 55kmh (caster/power-steer), lean bars kick less, the
    // tractor's unassisted steering kicks most. Never in a
    // latched drift / handbrake / reverse / airborne, and
    // faded under the service brake (split-mu braking yaw
    // belongs to scrub-radius torque, cf. alignDelta gate).
    // TRANSIENT only: washout (tau 1.1s) while the asymmetry
    // persists same-sign, so kickback is the rut EDGE tug and
    // the Drive18 hands-off align settle still owns the
    // steady state (sustained kick broke straddle/corner-R
    // gates by fighting the settle indefinitely; a baseline-
    // adaptation version kicked -1deg on rut exit instead).
    {
      const asym = (wsurf[0].bump - wsurf[1].bump)
        + .4 * (wsurf[0].roll - wsurf[1].roll)
        + .5 * (wsurf[1].grip - wsurf[0].grip);
      if (Math.abs(asym) > .15 && Math.sign(asym) === this.kickSign)
        this.kickHoldT += dt;
      else { this.kickHoldT = 0; this.kickSign = Math.sign(asym); }
      const kickAuth = vx > 0 && !input.handbrake && this.driftDir === 0
        ? smooth01(8, 20, kmhAbsNow)
          * (1 - .9 * smooth01(45, 75, kmhAbsNow))
          * (1 - smooth01(75, 95, kmhAbsNow)) // no kick at highway straddle: align settle owns it
          * (1 - .45 * smooth01(.1, .6, Math.abs(input.steer)))
          * (1 - smooth01(.15, .5, this.brakePedal))
          * contactK : 0;
      const kickScale = s.lean ? .55
        : this.id === 'tractor' ? 1.15 : this.id === 'truck' ? .8 : 1;
      const kickTgt = kickAuth * kickScale * 2.15 * Math.PI / 180
        * Math.tanh(asym / .9) * Math.exp(-this.kickHoldT / 1.1);
      const kickTau = Math.abs(kickTgt) > Math.abs(this.kickDelta)
        ? .045 : .16; // fast tug, slower release
      this.kickDelta += (kickTgt - this.kickDelta)
        * (1 - Math.exp(-dt / kickTau));
    }
    // DRIVE18: alignment deflection rides on top of commanded
    // delta (hands-off split-mu settle, update below); never in
    // a latched drift / under handbrake, where the counter cap
    // above owns the wheel angle.
    if (this.driftDir === 0 && !input.handbrake)
      delta += this.alignDelta + this.kickDelta;
    // Drive32 w41 donut delta cap: full parking rack (29deg) at
    // 13kmh made the sustained donut a 79deg/s, R2.8m, beta6.5
    // pirouette. Latched into-steer below ~22kmh caps road wheel
    // ~17deg: wider, slower rotation, beta carries the slide.
    // Drive89: cap must survive latch-clear during long-hold
    // decay — beta dying at ~12kmh handed back full parking
    // rack and yaw spiked 86deg/s (bike) as a plain tight turn.
    if (((this.driftDir !== 0 && this.steer * this.driftDir > .3)
        || (this.hbHoldT > 2.8 && Math.abs(this.steer) > .3
          && (this.hbEntryKmh > 32 || this.hbHoldT > 4.2))) // Drive97: cap survives village decay latch-clear too
        && input.handbrake && input.throttle > 0 && Math.abs(vx) < 6.5) {
      // Drive32 w69: one cap for all mis-scaled by wheelbase —
      // scooter (wb1.34) donut yaw 83deg/s spinny at beta6.5,
      // truck beta only 5.0 (tight turn, not a slide; wider
      // rack probed w69: beta 4.7/yaw46 — worse, reverted;
      // truck fix is donut rear-drop below). Scooter tighter
      // rack: beta 6.5->10.0; pickup/auto/truck exact.
      const dBase = this.id === 'scooter' ? .17
        : this.id === 'bike' ? .15 // Drive89: wb1.24, .25 gave 77deg/s decay spike
        : .25;
      const dCap = dBase + .30 * smooth01(4.5, 6.5, Math.abs(vx));
      delta = clamp(delta, -dCap, dCap);
    }
    delta = clamp(delta, -this.capState, this.capState);
    // Drive79 laneL catch window: while a hard counter-steer
    // catch is completing (beta dying, Space released or
    // lifted), the road wheel aims along travel, not at full
    // opposite lock. Before: beta crossed zero with yaw
    // already -16..-34deg/s and holding the catch lock simply
    // circled the other way forever (no straight moment).
    // Fades with catchK decay above, so a deliberate opposite
    // turn still arrives — with weight, ~0.5s later.
    // Window authority reads catchT directly: catchK
    // (smooth .15-.7) builds after beta is already dead and
    // yaw already reversed (measured: window never engaged,
    // yaw -17deg/s at beta 2deg either way).
    if (this.catchT > .05 && input.steer * this.catchDir > 0
        && !input.handbrake && Math.abs(beta) < .12)
      delta *= 1 - .82 * smooth01(.08, .30, this.catchT)
        * smooth01(.12, .035, Math.abs(beta));
    if (counterFloorDelta > 0 && delta !== 0)
      delta = Math.sign(delta) * Math.max(Math.abs(delta),
        Math.min(this.capState, counterFloorDelta));
    this.steerAngleDeg = delta * 180 / Math.PI;

    // --- tyre model: per-wheel slip angles, Pacejka-lite, friction
    // ellipse, load transfer (longitudinal + lateral) with load
    // sensitivity. All forces in accel units (per unit mass).
    const wb = s.wheelbase;
    const a = (1 - P.wf) * wb, b = P.wf * wb; // CG to front/rear axle
    // Drive79 laneL: cargo mass is yaw inertia too — a loaded
    // gaadi rotates/catches slower (was: load changed drive/
    // mu only, drift rotation identical empty vs 400kg).
    const iz = (0.48 * wb) ** 2
      * (1 + .6 * Math.min(this.loadRatio, .6)); // yaw inertia per mass
    // muWheel[i] (drive12/14, above): per-tyre effective mu,
    // shared with the brake ceiling so lateral/longitudinal
    // limits agree patch by patch.
    // Front patch washes/ploughs first on loose surfaces while the
    // driven rear keeps biting (understeer ordering: full-lock
    // radius widens dirt<grass<field instead of the rear stepping
    // out and rotating the truck tighter, audit item 5 grass R15.6).
    // Drive13: rear boost .2 -> .5 roll (soil berm behind the
    // driven tyres). This is the slide-flip fix's other half:
    // alphaR at a given lat drops, so the rear stays on the rising
    // side of its curve instead of collapsing past the peak and
    // flipping beta to ~11deg. Front wash unchanged — raising it
    // also stabilised, but cost ~15% low-grip radius at partial
    // lock where the delta cap does not bite. Tarmac identical.
    // Drive14: wash/berm use each tyre's own roll (a front tyre
    // on grass washes while its tarmac partner still bites).
    // Uniform: wsurf[i].roll === roll, muWheel[i] === muSurf, so
    // these are the old muF/muRy/muX bit-for-bit.
    const muFI = muWheel.map((m, i) => m * .98 * (1 - .24 * wsurf[i].roll));
    const muRyI = muWheel.map((m, i) =>
      m * 1.04 * (1 + .5 * wsurf[i].roll) * this.rearGripFactor);
    const fzF0 = P.wf * 9.81 / 2, fzR0 = (1 - P.wf) * 9.81 / 2;
    const dLong = this.axPrev * P.cgH / wb / 2; // per tyre, +rear on accel
    const dLatF = s.track > .2
      ? this.ayPrev * (P.cgH / s.track) * P.rollShareF * .5 : 0;
    const dLatR = s.track > .2
      ? this.ayPrev * (P.cgH / s.track) * (1 - P.rollShareF) * .5 : 0;
    // FL FR RL RR; left offset +track/2. ayPrev>0 (left turn) loads right.
    const fzBase = [fzF0 - dLong - dLatF, fzF0 - dLong + dLatF,
                    fzR0 + dLong - dLatR, fzR0 + dLong + dLatR];
    const capX = [0, 0, 0, 0], capY = [0, 0, 0, 0], fz = [0, 0, 0, 0];
    const fzSens = [0, 0, 0, 0]; // drive14: load-only fx share base
    for (let i = 0; i < 4; i++) {
      const ext = extOf(i, i < 2 ? this.axleLoadF : this.axleLoadR);
      // DRIVE16: airborne patch has NO capacity (fz floor .02 left
      // ~.05m/s2 of phantom drive/brake); grounded floor unchanged.
      fz[i] = Math.max(ext <= 0 ? 0 : .02, fzBase[i] * ext);
      const sens = clamp(1 - .12 * (fz[i] / (i < 2 ? fzF0 : fzR0) - 1), .7, 1.15);
      fzSens[i] = fz[i] * sens;
      capX[i] = muWheel[i] * fz[i] * sens; // longitudinal mu: rear lock still bites
      capY[i] = (i < 2 ? muFI[i] : muRyI[i]) * fz[i] * sens;
    }
    const capXF = capX[0] + capX[1], capXR = capX[2] + capX[3];
    // DRIVE14 crawl fade: the kinematic blend below (wDyn) already
    // governs yaw/vy under ~19km/h, but lateral tyre force was NOT
    // faded — at parking speed the alpha denominator floor (1.2m/s)
    // plus stiff B turned a few cm/s of slip velocity into ~0.9 of
    // patch capacity, and the -FyF*sin(delta) scrub at 42deg lock
    // (~3m/s2) cancelled drive entirely: natural W+full-lock launch
    // stalled at 1.0kmh/27deg heading in 6s, S+full-lock reverse at
    // -0.5kmh (held-speed probes masked it), latG read 0.70g at
    // 5kmh where v^2/R is 0.06g. Fade Fy with the same wDyn weight:
    // identical above 5.2m/s, rolling-kinematic at crawl.
    // Drive32 w41: latched donut keeps dynamic vy/yaw at crawl
    // (kinematic vy settle -vy/.18 strangled beta below 19kmh).
    // Drive126 bog recovery, other half: countering below the
    // sustain cap gets the donut's wDyn floor — kinematic
    // blend (wDyn ~.3 at 11kmh) settled vy/yaw and killed
    // beta in <1s however loose the rear was, so late counter
    // straightened then flipped. Floor grades out by cap+5
    // (base wDyn is already 1 there). Into/neutral identical.
    const sustainKmhW = driftSustainKmh(this.id, this.hbEntryKmh);
    const wDyn = Math.max(smooth01(1.8, 5.2, Math.abs(vx)),
      this.driftDir !== 0 && this.steer * this.driftDir > .3
        && input.handbrake && input.throttle > 0
        ? .9 * smooth01(1.2, 2.5, Math.abs(vx))
      : this.driftDir !== 0 && this.steer * this.driftDir < 0
        && input.handbrake && input.throttle > 0 && sustainKmhW > 0
        ? .9 * smooth01(1.2, 2.5, Math.abs(vx))
          * (1 - smooth01(sustainKmhW - 5, sustainKmhW + 5,
              Math.abs(vx) * 3.6))
        : 0);
    let FyF = 0, FyR = 0, fxFout = 0, fxRout = 0;
    let surfMoment = 0; // drive14 surface-induced longitudinal yaw
    let alphaFSum = 0, alphaRSum = 0;
    for (let i = 0; i < 4; i++) {
      const front = i < 2;
      const leftOff = (i % 2 === 0 ? 1 : -1) * Math.max(0, s.track) / 2;
      const vxW = vx - this.yawRate * leftOff; // yaw splits wheel speeds
      let deltaW = 0;
      if (front && Math.abs(delta) > .002 && s.track > .2) {
        const R = wb / Math.tan(delta);
        deltaW = Math.atan(wb / (R - leftOff)); // Ackermann
      } else if (front) deltaW = delta;
      const vLat = front
        ? this.vy + a * this.yawRate - vxW * (s.lean ? Math.sin(deltaW)
            : Math.sin(deltaW) + (Math.tan(deltaW) - Math.sin(deltaW))
              * (1 - smooth01(24, 36, kmhAbsNow))) // Drive90 tan-space slip at parking/village lock (sin understates tan45 by 29%); sin exact >=36kmh, lean sin-calibrated
        : this.vy - b * this.yawRate;
      const alpha = Math.atan2(vLat, Math.sqrt(vxW * vxW + 1.44));
      if (front) alphaFSum += alpha; else alphaRSum += alpha;
      // Drive14 parking pace: Pacejka alpha at crawl (full lock,
      // vx~0) overstated scrub so hard that thr.3 full-lock pickup
      // sat at 0.2kmh / 6deg yaw in 6s — unparkable. Real tyre
      // rolls around its patch at crawl; lateral force ramps in
      // with the same 1.8-5.2m/s blend as the kinematic yaw model
      // (full force >=18.7kmh, drift/radius gates untouched).
      let fy = -capY[i] * tyreCurve(alpha,
        front ? P.Bf : P.Br, front ? P.Cf : P.Cr) * (front ? .15 + .85 * smooth01(2.6, 3.8, Math.abs(vx)) : .3 + .7 * smooth01(2.2, 3.8, Math.abs(vx))); // integrator crawl fade F/R; Drive57 w03 rear fade completes with the front (2.2-3.8m/s; was wDyn to 18.7kmh: rear capacity still ~15% faded at 15kmh while front full, cycle full-lock slide-captured beta-10.4@15 then cliffed R2.8->4.0/beta+4.2@16, scooter/pickup/auto R steps x1.41/x1.29/x1.20 at 12-14kmh)
      let fx = (front ? fxF : fxR)
        * (capX[i] / Math.max(front ? capXF : capXR, 1e-6));
      const fxDemand = fx; // Drive184 pre-ellipse demand (shadow)
      // Friction ellipse: combined slip cannot exceed the patch.
      const q = (fx / Math.max(capX[i], 1e-6)) ** 2
              + (fy / Math.max(capY[i], 1e-6)) ** 2;
      // DRIVE16: no skid marks / screech from a tyre in the air.
      const loadK = this.wheelLoadsIn ? clamp(extOf(i, 1) * 2.5, 0, 1) : 1;
      this.wheelSlip[i] = clamp(Math.sqrt(q), 0, 1) * loadK;
      this.wheelAlphaDeg[i] = alpha * 180 / Math.PI * loadK; // drive17
      this.wheelLongSlip[i] = Math.abs(fx) / Math.max(capX[i], 1e-6) * loadK;
      let ellK = 1;
      if (q > 1) { ellK = 1 / Math.sqrt(q); fx *= ellK; fy *= ellK; }
      if (PHYSICS_V2) {
        const rW = front ? (s.wheelRF ?? s.wheelR) : s.wheelR;
        const vRef = Math.max(Math.abs(vxW), 2);
        const kTyre = capX[i] / (WHEEL_KAPPA_PEAK * vRef);
        const u = this.wheelOmega[i] * rW;
        const uNext = (u + dt / WHEEL_IW_PRIME * (fxDemand + kTyre * vxW))
          / (1 + dt * kTyre / WHEEL_IW_PRIME);
        this.wheelOmega[i] = clamp(uNext / rW, -400, 400);
        this.wheelKappa[i] = clamp((uNext - vxW) / vRef, -2, 2);
        this.wheelFx[i] = fx;
        this.wheelFzNorm[i] = 4 * fz[i] / 9.81;
      }
      // Drive14 split-surface yaw moment: longitudinal force is
      // split by patch capacity, so on split mu the grippy side
      // brakes/drives harder and yaws the car toward it (braking)
      // or away from the loose side (drive). Only the SURFACE-
      // induced share deviation counts — actual capX share minus
      // the load-only (uniform-mu) share — so load-transfer
      // asymmetry on uniform tarmac adds exactly zero and every
      // pre-Drive14 trace is unchanged. M = -leftOff * fxSurf.
      if (!uniform && leftOff !== 0) {
        const j = front ? 0 : 2;
        const shareSurf = capX[i] / Math.max(front ? capXF : capXR, 1e-6)
          - fzSens[i] / Math.max(fzSens[j] + fzSens[j + 1], 1e-6);
        surfMoment += -leftOff * ellK * (front ? fxF : fxR) * shareSurf;
      }
      if (front) { FyF += fy; fxFout += fx; }
      else { FyR += fy; fxRout += fx; }
    }
    this.alphaFrontDeg = alphaFSum / 2 * 180 / Math.PI;
    this.alphaRearDeg = alphaRSum / 2 * 180 / Math.PI;
    const cosD = Math.cos(delta), sinD = Math.sin(delta);
    const fxBody = fxFout * cosD - FyF * sinD + fxRout;
    const fyBody = fxFout * sinD + FyF * cosD + FyR;
    // Drive14: + surfMoment (split-mu brake/drive yaw) +
    // rollMoment (loose-side drag pull); both zero when uniform.
    // DRIVE17: grade the asymmetric yaw moment with speed. The
    // per-tyre longitudinal drag is calibrated for pace (grass
    // settle 70kmh needs ~2.8m/s2 of plough/scrub at speed, far
    // past literal Crr), and its yaw coupling inherited that
    // exaggeration whole: left-grass straddle at 130kmh pulled
    // 10.7deg/3s hands-off coast (13.2 full throttle, x drift
    // 7.9m, yaw 4.1deg/s inside 0.5s, counter-steer -0.20 lock
    // to hold straight) — a lane departure before a player can
    // react, where the real cue is a firm, catchable tug.
    // Longitudinal forces are untouched (speed bleed, split-mu
    // brake distance, corner-R ordering, uniform settles all
    // bit-identical); only the moment is absorbed, as caster/
    // pneumatic-trail self-aligning and steering compliance do
    // at speed. Full strength <=55kmh (50kmh straddle gate
    // unchanged), ~45% at 130+ (only the pickup gets there).
    const asymK = 1 - .55 * smooth01(55, 130, kmhAbsNow);
    const asymM = (surfMoment + rollMoment) * asymK
      * insideDragK; // Drive52 w06 deep inside-loose grading
    let rDot = (a * (fxFout * sinD + FyF * cosD) - b * FyR
      + asymM) / iz;
    // DRIVE18 self-centring / alignment torque (Drive17 worst
    // #3 residual): asymK graded the moment's SIZE, but a
    // constant asymmetric moment still equilibrates at a
    // constant yaw rate (tyre damping balances it, beta ~0.4deg)
    // so hands-off heading grew without bound — grass-left
    // thr1 @80: yaw 3.0deg/s, heading 9.3deg/3s, 29deg/10s;
    // field-left @130 thr1: 8.3deg/3s, 28deg/10s; holding
    // straight took counter-steer -0.06..-0.11. A real front
    // axle is not locked at delta=0 hands-off: caster trail +
    // pneumatic trail deflect the wheels under aligning torque
    // until the lateral force couple cancels the drag couple
    // and the car tracks straight at a small crab angle.
    // Model that deflection as a state (alignDelta, applied to
    // delta above): feedforward to the cancelling angle
    // -M/wb*(1/Sf+1/Sr) (Sf/Sr = axle cornering stiffness from
    // patch caps x tyre-curve slope; ~-0.4deg road wheel for
    // the cells above) plus a slow integral trim on yaw rate
    // so the settle is exact even where the feedforward is
    // off. Authority is hands-off only (driver torque beats
    // caster: holding counter-steer still feels the pull and
    // the deflection unwinds), grows with speed (caster is
    // weak at parking pace, so the low-speed straddle tug and
    // the 50kmh coast gate keep their bite), and is gated OFF
    // under the service brake (scrub-radius brake torque
    // overwhelms caster — split-mu braking still yaws toward
    // the grippy side and demands counter-steer), handbrake /
    // latched drift, reverse, and uniform surfaces (asymM=0
    // there, so every uniform settle trace is bit-identical).
    {
      // Hands-off gate is WIDE (.02-.35 lock): alignment must
      // fade slower than commanded delta grows, or total wheel
      // angle vs steer input goes non-monotonic at highway
      // ratio (probed: field@130 held -.04 gave delta -.52deg
      // but -.10 gave -.34deg with a .03-.12 gate — more
      // counter-steer, less wheel). Feedforward is partial
      // (.75) and slow (tau 2.2s) with an integral trim:
      // the initial tug and a residual pull survive (counter-
      // steer still needed, just less), yaw settles over ~3s
      // instead of snapping straight in 0.4s.
      const handsOff = 1 - smooth01(.02, .35,
        Math.max(Math.abs(input.steer), Math.abs(this.steer)));
      // Speed gate is absolute for the pickup (38-65km/h) but
      // scales down for slow vehicles (tractor top 34 would
      // never reach it, yet its field straddle pulled
      // 15deg/3s hands-off; auto/truck similar at their cruise).
      const alignAuth = handsOff
        * smooth01(Math.min(38, .35 * s.maxKmh),
            Math.min(65, .65 * s.maxKmh), kmhAbsNow)
        * smooth01(.03, .15, Math.abs(asymM))
        * (1 - smooth01(.15, .5, this.brakePedal))
        * (vx > 0 && !input.handbrake && this.driftDir === 0
            ? contactK : 0);
      // Deflection bound scales with wheelbase/grip: soft-tyre
      // short vehicles need ~2.5deg of road wheel to cancel the
      // same couple (tractor field straddle), pickup ~0.6deg.
      const alignMax = Math.min(.05,
        .02 * (2.9 / wb) * (.85 / s.gripG));
      if (alignAuth > 0) {
        const Sf = (capY[0] + capY[1]) * P.Bf * P.Cf;
        const Sr = (capY[2] + capY[3]) * P.Br * P.Cr;
        const ff = Sf > 1 && Sr > 1
          ? clamp(-.75 * asymM / wb * (1 / Sf + 1 / Sr),
              -alignMax, alignMax) : 0;
        this.alignDelta += dt * (alignAuth
            * ((ff - this.alignDelta) / 2.2 - .24 * this.yawRate)
          - (1 - alignAuth) ** 2 * this.alignDelta / .35);
      } else {
        this.alignDelta *= Math.exp(-dt / .35);
      }
      this.alignDelta = clamp(this.alignDelta, -alignMax, alignMax);
    }
    // Yaw damping: small always (tyre relaxation), stronger settling
    // straight, spin-wall beyond ~35deg beta, recovery damping while
    // rear grip ramps back. Counter-steer authority does the holding.
    const settleDamp = .08
      + (input.steer === 0 ? (this.driftDir !== 0 ? 1.4 : 2.6) * smooth01(.04, .12, Math.abs(beta)) : 0) // Drive25 5f
      + (!input.handbrake && Math.abs(beta) > .09 ? .5 : 0);
    rDot -= settleDamp * this.yawRate;
    // DRIVE15 lean brake stability (ESC half of the scooter fix):
    // while the service pedal is down on a lean vehicle, yaw is
    // damped in proportion to beta and its growth rate — the
    // combined-cap + delta terms above remove most of the energy,
    // this catches the transient. Gated pedal>0.25 + no handbrake
    // so drift initiation/hold and grip cornering are untouched.
    // DRIVE18: same ESC half for non-lean (was lean-only). Holding
    // S+steer from a settled turn, deltaLim grows as speed falls
    // and the rear alpha collapsed past its peak: pickup betaPk
    // 12.6deg/yaw 50deg/s (70 steer.7), 12.8 (100 steer.5), auto
    // 11.6 (50 steer.7) — trail-brake spin under plain braking,
    // where ABS/ESC plows mildly. Beta-gated (>~3deg) so straight
    // braking and normal trail-brake rotation are untouched, and
    // handbrake-exempt so Space drift/trail-brake still rotates.
    // Now betaPk>25kmh <=~5deg pickup/auto/truck; the residual
    // ~9deg peak is <20kmh crawl geometry holding lock to a stop.
    if (this.brakePedal > .25 && !input.handbrake)
      rDot -= (s.lean
        ? 5.5 * smooth01(.05, .16, Math.abs(beta))
          + 4.0 * Math.max(0, this.betaRateF - .02)
            * smooth01(.04, .10, Math.abs(beta))
        : 6.0 * smooth01(.05, .16, Math.abs(beta))
          + 5.0 * Math.max(0, this.betaRateF - .02)
            * smooth01(.04, .10, Math.abs(beta))) * this.yawRate;
    // Beta soft wall: yaw damping grows past ~9deg beta — front
    // moment alone spins a held handbrake drift (equilibrium beta
    // still set by tyre forces + this damping, no slip target).
    // DRIVE12: stronger/earlier into-steer wall (30kmh steer .32
    // spun to a stop, beta 45deg); counter-steer keeps a softer
    // wall so the held slide can sit at GTA beta ~12-16deg.
    // DRIVE13 wall is per-vehicle under counter/neutral hold:
    // scooter/auto wall earlier+stronger (beta cap ~13-16deg,
    // was 40/22deg), truck later+weaker so its counter-hold
    // rotation sustains instead of damping out in 1-3s.
    // DRIVE18: counter wall + beta-rate gain scale with speed
    // (55-95kmh, village <=55 bit-identical). The counter cap
    // (~.5*beta) was calibrated at village speed where the
    // a*yawRate/vx term keeps alphaF near -4deg; at highway
    // speed that term shrinks, alphaF ran past the tyre peak
    // (-7deg @100, -14 @130 as beta pumped), front moment fell
    // to its asymptote and counter-hold beta ran away 15->37deg
    // @100 / 15->50 @130 in 5s while speed collapsed to 35-52.
    // Speed-scaled wall/beta-rate damping arrests the pump
    // without touching the cap grading: betaPk 15.4/15.8deg
    // @100/130 (cs -.25), settle ~12-14deg, speed held 63-85.
    // DRIVE15: counter-hold wall shifts with counter magnitude
    // (pivot -.45, the sustain protocol): gentle counter lets
    // beta sit higher, hard counter caps it lower — beta grades
    // with counter instead of settling ~flat/non-monotonic.
    const wallShift = counterK > 0
      ? -.02 * (clamp(Math.abs(this.steer), .15, 1) - .45)
        // Drive90 (Ratin: beta shallow ~15deg@80): counter-hold
        // wall was speed-blind, so the sustainable drift sat at
        // village angle at highway entry. Shift lo/hi later
        // graded 50->85kmh (<=50 bit-identical), easing back
        // past 95 so the Drive18 100/130 runaway guard keeps
        // most of its authority.
        + .065 * smooth01(50, 85, kmhAbsNow)
          * (1 - .45 * smooth01(95, 125, kmhAbsNow)) : 0;
    // Drive89 lane-driving: into-steer beta wall was speed-blind
    // — W+A+Space at 80kmh sat at the same ~13deg beta as at
    // 30, so entry speed/weight never showed in the angle.
    // Wall shifts +.05rad (~3deg) graded 55->85kmh, into-steer
    // handbrake only; <=55kmh and counter-hold bit-identical.
    // Drive91 pressure governs angle: into-steer beta peak was
    // pressure-blind (pickup@50 betaPk 12.6/12.7/12.8 at steer
    // .3/.6/1 and 12.9/12.8/12.8 at throttle .3/.6/1 — a feather
    // tap slid as deep as full W+A+Space, so weight/speed/
    // pressure did not govern). Wall now shifts with steer x
    // pedal pressure: full pressure deepens @speed (beta@80
    // pickup 16.6 cue-level -> deeper), part pressure walls
    // earlier (shallower, recoverable). Handbrake into-steer
    // only; counter-hold, grip cornering, low-speed donut
    // (<30kmh shift ~0) untouched.
    const pressK = smooth01(.25, 1, Math.abs(this.steer))
      * (.45 + .55 * smooth01(.15, .85, this.pedal));
    const wallSpeedShift = input.handbrake && counterK === 0
      // Drive90: .05->.13 graded from 50 (was 55), same 95+
      // ease-back as counter wall — into-steer beta@80 was
      // 14.3deg pickup, barely above @50's 12.8.
      ? .13 * smooth01(50, 85, kmhAbsNow)
          * (1 - .45 * smooth01(95, 125, kmhAbsNow))
        + .05 * pressK * smooth01(42, 75, kmhAbsNow)
          * (1 - .45 * smooth01(95, 125, kmhAbsNow))
        - .055 * (1 - pressK) * smooth01(30, 50, kmhAbsNow)
          * smooth01(.15, .3, Math.abs(this.steer)) : 0; // gentle initiation (<.2) untouched
    // Drive89: as the long-hold donut bleeds to crawl, yaw must
    // decay with speed, not spike (bike 82deg/s transient) —
    // weight/pressure govern rotation to the stop.
    // Drive97: same hbHoldDecay (village + neutral included).
    if (input.handbrake && this.driftDir !== 0
        && this.steer * this.driftDir > -.08)
      rDot -= (s.lean ? 10.0 : 2.2) // Drive91 lean 7->10: bike late yaw 63>62 cap
        * this.hbHoldDecay * this.yawRate;
    // Drive90 curve cliff: into-steer wall read |beta|, but at
    // village full lock beta is GEOMETRIC (+13-15deg pickup
    // 13-20kmh, CG velocity angle atan(b/R), rear alpha ~-1deg
    // grip) — wall damping 11*smooth(.16,.32,beta)*r pushed
    // dynamic equilibrium wide (R6.56@13) while kinematic blend
    // held R4.97@12: 1.32x step in 1kmh. Wall now reads
    // slide-side beta only (beta opposite steer, forward,
    // non-lean: lean wall is slide-capture guard, kept |beta|):
    // handbrake initiation/counter-hold unchanged, grip beta
    // free. R13 6.56->5.37, step 1.08x, alphaF/R -3.8/-2.8.
    rDot -= (counterK > 0
        || (input.handbrake && Math.abs(this.steer) < .08)
        ? DRIFT[this.id].wallK * (1 + 2.2 * smooth01(55, 95, kmhAbsNow))
            * smooth01(DRIFT[this.id].wallLo + wallShift,
                DRIFT[this.id].wallHi + wallShift, Math.abs(beta))
        : 11 * smooth01(.16 + wallSpeedShift, .32 + wallSpeedShift,
            vx > 0 && kmhAbsNow < 36 && !s.lean && this.steer !== 0 ? Math.max(0, -beta * Math.sign(this.steer)) : Math.abs(beta))) * this.yawRate;
    // DRIVE15 high-speed yaw overshoot (Drive14 worst #6): above
    // ~90km/h delta saturates at deltaLim by steer ~0.3, so the
    // road wheel steps in ~0.1s while beta/rear alpha need ~1s
    // to build (vy equilibrium grows with vx, tyre yaw damping
    // falls ~1/vx): full-lock yaw overshot settle 9%@96, 17%
    // @130, and at 170 coast the rear alpha crept past its
    // Pacejka peak (engine-brake load transfer unloads it),
    // rear force collapsed to its asymptote and beta flipped
    // to a 13.7deg slide at steer >=.25. ESC-style fix, gated
    // >80km/h, never under handbrake / latched drift / counter-
    // steer (sign check): one-sided yaw damping only ABOVE the
    // steady-state yaw the current delta can sustain (bicycle
    // model with understeer gradient, capped at the grip-limit
    // yaw): coast settle lat .90/.87g -> .86g @96/130 (R +4/+1%,
    // honest vs gripG .85), power-on pushes more (thr.5 lat
    // .85 -> .79, thr1 .77 — drive ellipse + ESC), transient
    // peak braked to <2% coast / <5% thr<=.5; plus a beta-
    // excess guard past
    // 3.4deg (normal high-speed settle beta <=3.1deg) that
    // arrests the 170 rear-collapse creep before alphaR peaks.
    // Village/curve speeds (<=70) and every other vehicle
    // (tops <=62) are numerically untouched.
    // DRIVE17 exactly-80 cliff: the hsK gate left <=80 raw, so
    // pinned-step overshoot PEAKED at exactly 80 (thr1 full lock
    // 17.1% tar / 28.3 grass / 41.2 field, thr0 4.5/32.0/46.4)
    // then collapsed by 90-110 as hsK ramped — the car felt
    // loosest at one speed. Fix grades in ONLY the near-target
    // freeze half of the Drive16 growth damping (below) from
    // 50km/h, highway vehicle only (maxKmh>80 = pickup; every
    // other vehicle stays bit-untouched, truck HOLD-W margin
    // was 3.80->4.15m when it was included). The ceiling and
    // beta guard stay on hsK: grading those in pulled settle
    // yaw down 2.4-5.8% at 60-85 (kus model under-predicts
    // settle there), widening full-lock radius. Freeze-only is
    // settle-neutral (rDot=0 at settle) and off below 78% of
    // target, so turn-in/tap response survives — full-bracket
    // grading dulled t90@60 steer.3 field .25->.67s and broke
    // tap excursion @66 (2.44->4.77m) + truck HOLD-W.
    if (!input.handbrake && this.driftDir === 0 && vx > 0
        && delta !== 0 && Math.sign(this.yawRate) === Math.sign(delta)) {
      const hsK = smooth01(80, 110, kmhAbsNow);
      const hsGrowBase = (this.id === 'pickup' ? 1.55 : 1.3) * smooth01(50, 82, kmhAbsNow) // Drive86 yaw damping longer wb
        * (s.maxKmh > 80 ? 1 : 0);
      if (Math.max(hsK, hsGrowBase) > 0) {
        // Understeer gradient grows with delta saturation: near
        // the grip limit alphaF-alphaR roughly doubles vs the
        // linear region, so a fixed Kus under-predicts partial-
        // steer settle yaw and would pull it down (steer .15
        // @170 lat .68 -> .56 with fixed Kus .0016).
        const sat = clamp(Math.abs(delta) / Math.max(deltaLim, 1e-4), 0, 1);
        const kusFull = (.00175 - .00045 * smooth01(90, 160, kmhAbsNow))
          * (2.9 / wb);
        // DRIVE16 kus recalibration (pinned settle grid 96/130/170
        // x thr 0/.5/1 x steer .15-1, tar/dirt/grass/field):
        // implied kus at full saturation is NOT the coast value
        // under power or on loose ground — tar thr1 .0035@170
        // (2.7x coast, drive ellipse eats the rear patch), grass
        // thr1 .0079, field thr1 .0123. The old kus (coast value
        // x1.5 loose) put rModel 15-45% above settle yaw there,
        // so the ceiling below never engaged and step overshoot
        // stayed 5.4% tar170 thr1 / 16-46% grass / ~35% field.
        // Fit vs implied kus: base saturates as sat^1.2; power
        // adds a sat-scaled term capped by surface bite (eff:
        // loose drive is mu-capped, less ellipse to eat); loose
        // front-wash is ADDITIVE quadratic in (1-eff), sat^.35,
        // growing as speed falls (alpha diff at a given lat is
        // bigger when deltaLim is bigger). Coast tarmac unchanged.
        const kus = .0003 * (2.9 / wb) + (kusFull - .0003 * (2.9 / wb))
            * Math.pow(sat, 1.2)
          + (.0021 * smooth01(.05, .85, input.throttle) * sat
              * surfGripEff
            + .044 * (1 - surfGripEff) ** 2 * Math.pow(sat, .35)
              * (1 + .55 * smooth01(150, 90, kmhAbsNow))) * (2.9 / wb);
        const rModel = vx * Math.tan(delta) / (wb + kus * vx * vx);
        // Power-on: drive force eats rear ellipse, alpha diff
        // grows, settle yaw sits lower for the same delta —
        // grip cap eases with throttle or thr.5 overshoot
        // stays 9-13% while coast is <5%.
        const rGrip = Math.sign(delta)
          * (.99 - .09 * smooth01(.1, .6, input.throttle)
            - .03 * smooth01(.6, 1, input.throttle))
          * latCap * 9.81 / vx;
        const rTgt = Math.abs(rModel) < Math.abs(rGrip) ? rModel : rGrip;
        const excess = Math.abs(this.yawRate) - Math.abs(rTgt);
        // DRIVE16: with the recalibrated kus, rModel can sit a
        // few % under true settle in some cells; a stiff ceiling
        // there would pull settle yaw down (dead steering). The
        // overshoot lives in the beta-lag transient (beta well
        // under its steady value for this lat), so brake excess
        // hard only while beta is still building and ease to a
        // soft guard once beta has arrived.
        const betaExp = .042 * clamp(Math.abs(rTgt) * vx
          / Math.max(latCap * 9.81, .1), 0, 1) + .004;
        const transientK = 1 - smooth01(.45, .95,
          Math.abs(beta) / betaExp);
        if (excess > 0)
          rDot -= Math.sign(this.yawRate) * (this.id === 'pickup' ? 120 + 370 * smooth01(95, 140, kmhAbsNow) : 110) * hsK // Drive88: softer @90 (W/coast x1.104), same 490 @140+
            * ((this.id === 'pickup' ? .55 + .45 * transientK : .2 + .8 * transientK)) * excess; // Drive86
        const betaExcess = Math.abs(beta) - .06;
        if (betaExcess > 0)
          rDot -= Math.sign(this.yawRate) * (this.id === 'pickup' ? 8 + 30 * smooth01(95, 140, kmhAbsNow) : 8) * hsK * betaExcess; // Drive86
        // DRIVE16 yaw-growth damping (Drive15 worst #6 residual):
        // the ceiling above only brakes yaw ABOVE rTgt, but rTgt
        // (grip ceiling / linear-kus model) sits 15-45% above the
        // actual settle yaw at partial steer, full throttle and
        // on loose surfaces (drive ellipse + front wash grow the
        // real understeer gradient 2-4x), so the transient peak
        // overshot settle without ever reaching the ceiling:
        // pinned step overshoot thr1 tar 5.4%@170 full lock,
        // 10.3%@130 steer.25, 14.9%@170 steer.15, grass 16-46%
        // @96-170. The overshoot is beta lag: yaw rises in ~0.15s,
        // rear alpha/beta need ~1s. Brake the yaw GROWTH itself
        // once yaw passes ~half the ceiling (initial turn-in
        // untouched): rDot scaled toward zero while yaw is still
        // building, exactly zero effect at settle (rDot=0) or on
        // release/counter (rDot sign flips), so settle yaw/radius
        // and steering authority are unchanged — only the approach
        // is critically damped like a real ESC/tyre-relaxation lag.
        if (rDot * Math.sign(this.yawRate) > 0) {
          const yawRatio = Math.abs(this.yawRate)
            / Math.max(Math.abs(rTgt), 1e-4);
          // Near-target freeze: on loose ground beta takes >1s to
          // build, so the early equilibrium yaw sits 10-15% above
          // settle and growth damping alone only delays the peak.
          // As yaw reaches the model target, growth is braked
          // almost to a hold while beta/alphaR catch up; tyre
          // moment then decays and yaw creeps the last few % to
          // settle. Below ~80% of target this term is off, so
          // turn-in response (t90) is preserved.
          // DRIVE17 graded freeze (hsGrowBase term): keyboard
          // duty taps must not see it — tap on-times are
          // 85-115ms and the bridged off-phase still builds yaw,
          // so gate on kbSteer + press age .12-.24s (a held key
          // is damped before the ~.35s overshoot peak; tap
          // excursion @66 stays at the 2.44m baseline). Analog
          // partial lock at curve speed keeps its response via
          // the sat gate (steer.3@60 t90/h1 unchanged on tar),
          // with a speed floor so low-sat steer.25 loose at
          // 79-85 (overshoot was 9.5% grass / 19% field @80)
          // is still caught. (1-hsK) hands over to the Drive16
          // term so >=110 is numerically identical to Drive16.
          // Result thr1 full lock overshoot 50-90kmh: tar
          // .6/1.9/1.7/2.4/1.5, grass 1.7/4.7/4.4/5.2/3.3,
          // field 6.2/7.0/4.8/5.0/2.9 @50/60/70/80/90 — no
          // peak at 80, settle yaw unchanged (<=0.1deg/s).
          const growFreeze = (this.id === 'pickup' ? 17 + 42 * smooth01(95, 140, kmhAbsNow) : 10) * (1.5 - 1.1 * surfGripEff) // Drive86
            * smooth01(this.id === 'pickup' ? .86 : .78,
                this.id === 'pickup' ? .99 : .98, yawRatio);
          // Drive88 yawlag: pickup freeze engages nearer target
          // (.86-.99 vs .78-.98). hsGrow 1.55/growFreeze 17 kept
          // for tap-driver/overshoot, but engaging at 78% of
          // target strangled held turn-in (t90 417/517ms @66/80,
          // gates 400/420). Nearer-target engagement: t90
          // 300/300, cliff overshoot tar<=0.8 grass<=1.1
          // field<=5.8, tap70 40s 5.17/7.28 (fences 5.2/8.5).
          // Cutting hsGrow/growFreeze instead broke tap70-16s
          // 400ms (6.9-9.8 vs fence 5.8, phase-chaotic).
          // Drive35: hsK bracket scaled .25 tarmac -> ~.43 field.
          // Unscaled it critically-damped turn-in into a ~1s creep
          // (t90 733ms@100, 950@160 full lock; analog .5 1067/1367)
          // to buy overshoot <=0.9% — steering read as not working
          // at highway speed. Overshoot risk lives on loose ground
          // (beta lag), so scale grows as surface grip falls; the
          // Drive17 hsGrowBase freeze (50-82kmh) is unscaled, and
          // settle yaw/R/lat are rDot=0 quantities, unchanged
          // (R89m@100 full lock stays honest). Measured after:
          // t90 367/383/383ms @100/130/160, overshoot 0.4/1.8/2.3%,
          // Drive16 cells tar170 0.0 / tar130st.25 1.2 / grass170
          // 3.4 / field170 5.2% (gates 2/2/6/6).
          rDot /= 1 + hsK * (.25 + .45 * (1 - surfGripEff))
            * (4.5 * (1 + 2.2 * (1 - surfGripEff))
              * smooth01(.28, .62, yawRatio) + growFreeze)
            + hsGrowBase * (1 - hsK) * growFreeze
              * (kbSteer ? smooth01(.12, .24, this.tapOnT)
                : Math.max(smooth01(.45, .85, sat),
                    smooth01(68, 84, kmhAbsNow)));
        }
      }
    }
    // DRIVE14/15 transient beta-rate yaw damping (tyre relaxation):
    // Drive15 counter gain 3.2->6.0, into 2.0->3.2, deadband
    // .05->.03: truck partial counter pumped beta 17.2->14.5
    // (growth ~.25rad/s outran the old term), now 14.7->13.5.
    // while |beta| is GROWING fast (initiation snap, counter-steer
    // pump) yaw is braked in proportion to growth rate; at steady
    // beta the term vanishes, so sustain equilibria are unmoved —
    // unlike a stronger beta wall, which would pull settle beta
    // down. Shrinking beta (catch/recovery) is never fought.
    if (input.handbrake && input.throttle > 0 && Math.abs(vx) > 6)
      rDot -= Math.sign(this.yawRate)
        * (this.driftDir !== 0 && this.steer * this.driftDir < 0
            ? (8.0 + 2.5 * (1 - smooth01(.3, .5, Math.abs(this.steer)))) // w41 partial-counter pump brake (truck -.25 peak 15.2 pump 2.1); w69 vy bite enters counter beta-higher, pump back to 2.0>1.95 gate — brake up, settle (betaRate~0) untouched
              * (1 + 2.0 * smooth01(55, 95, kmhAbsNow))
            : (3.2 + 7.0 * smooth01(.18, .45, this.betaRateF))
              * (this.driftDir === 0 ? .45 : 1)) // Drive21 snap brake; w41 halved pre-latch (it braked initiation itself, latched overshoot brake full)
        * Math.max(0, this.betaRateF - .03)
        * smooth01(.04, .10, Math.abs(beta));
    // Drive32 w41 tractor yaw: driftGain<.25 vehicles never latch
    // (beta ~0.6deg) yet Space rotated the tractor 41-44deg/s —
    // faster than its plain grip turn (~28) and past its own
    // (dead) yawCapDeg spec 30. Handbrake yaw beyond spec cap is
    // damped (heavy rear axle ploughs, does not pirouette);
    // plain steering, cycle lean turn (cap 40) untouched in
    // practice. Counter full-lock likewise capped, no flip-spin.
    if (s.driftGain < .25 && input.handbrake && s.yawCapDeg) {
      const yawCap = .90 * s.yawCapDeg * Math.PI / 180; // w41 equilibrium excess ~5deg over cap
      if (Math.abs(this.yawRate) > yawCap)
        rDot -= Math.sign(this.yawRate) * 26
          * (Math.abs(this.yawRate) - yawCap);
    }
    // Drive32 w69 scooter donut spin: latched into-steer yaw
    // equilibrated 83deg/s (beta6.5) — pirouette, not slide.
    // Tighter donut rack alone raised beta to 10 but yaw stayed
    // 81 (assist+tyre moment, not delta, sets it). Yaw brake
    // past ~57deg/s in the established donut only; initiation,
    // counter-hold and plain lean turn untouched.
    if (this.id === 'scooter' && this.driftDir !== 0
        && this.steer * this.driftDir > .3 && input.handbrake
        && input.throttle > 0 && Math.abs(this.yawRate) > .95)
      rDot -= Math.sign(this.yawRate) * 14
        * (Math.abs(this.yawRate) - .95);
    if (this.catchK > 0 && this.yawRate * this.catchDir > 0)
      rDot -= 3.5 * this.catchK * this.yawRate; // Drive22 catch yaw whip brake
    // Drive79 laneL yaw ceiling: as drift speed bleeds, yaw
    // rate must fall with it — before, into-steer HB yaw
    // ACCELERATED 25->61deg/s (pickup) / 85 (sedan) as speed
    // fell 46->15kmh, radius collapsing into a pirouette
    // circle. Cap scales with speed and wheelbase (heavy/
    // long = slower rotation); counter-hold yaw (15-30deg/s)
    // and initiation sit under it untouched.
    if (this.driftDir !== 0 && input.handbrake && input.throttle > 0) {
      // Drive86 lane-driving: the flat 1.25 donut cap let yaw
      // ACCELERATE as speed bled (sedan 28deg/s@46kmh ->
      // 76@16, R 26m -> 3.3m; thar pk 77, pickup 69) — Ratin:
      // "drift keeps circling, weight/speed/pressure govern".
      // Donut allowance now blends in only as speed falls to
      // crawl (<~20kmh) and tops at 1.00, wheelbase-scaled, so
      // rotation is speed/weight-governed through the bleed
      // and the settled donut is a slow circle, not a spin.
      // Counter-hold/initiation sit under the cap untouched.
      const rCap = (this.steer * this.driftDir > .3 && Math.abs(vx) < 9
          ? .86 + .14 * smooth01(9, 5, Math.abs(vx))
          : clamp(6.4 / Math.max(Math.abs(vx), 5), .88, .98))
        * Math.pow(2.9 / wb, .3);
      if (Math.abs(this.yawRate) > rCap)
        rDot -= Math.sign(this.yawRate) * 26
          * (Math.abs(this.yawRate) - rCap);
    }
    // Neutral hold: centred wheel + Space+W in an established slide
    // keeps rotating (front grip alone straightened it, then the
    // handbrake stopped the car — anti-GTA).
    if (input.handbrake && input.throttle > 0 && this.driftDir !== 0
        && Math.abs(this.steer) < .08 && beta * this.driftDir < 0)
      // DRIVE13 neutralK per vehicle: truck's 1.6*driftGain=.96
      // could not beat centre-wheel settle damping (2.68*yawRate)
      // with its soft front tyre, so neutral hold died in ~2s
      // while pickup/scooter/auto sustained.
      rDot += this.driftDir * DRIFT[this.id].neutralK
        * smooth01(3, 8, Math.abs(betaDeg))
        * (1 - .9 * this.hbHoldDecay); // Drive97 neutral decay
    // Drive126 bog recovery, yaw half: countering far below
    // the sustain cap, front counter moment + crawl fades
    // unwound beta 8->0 in ~1s (rear loose + wDyn floor were
    // not enough) and the held wheel flipped the slide into
    // hbHoldDecay. Same neutralK yaw feed, recovery band only
    // (full at cap-8, nil at cap, so counter-hold at/above
    // cap and into/neutral are bit-identical).
    if (input.handbrake && input.throttle > 0 && this.driftDir !== 0
        && this.steer * this.driftDir < 0 && beta * this.driftDir < 0) {
      const sustainKmhY = driftSustainKmh(this.id, this.hbEntryKmh);
      if (sustainKmhY > 0)
        rDot += this.driftDir * DRIFT[this.id].neutralK
          * smooth01(3, 8, Math.abs(betaDeg))
          * (1 - smooth01(sustainKmhY - 8, sustainKmhY,
              Math.abs(vx) * 3.6));
    }
    // Recovery yaw damping: release/coast must not whip (fishtail
    // minYaw was -35deg/s releasing Space under full counter).
    // Drive15 power-slide: counter + power + established beta
    // after Space release is a held slide, not a recovery.
    const powerSlideK = !input.handbrake && this.driftDir !== 0
      && input.steer * this.driftDir < 0
      && input.steer * this.driftDir > -.72 // Drive25 5a
      ? smooth01(.05, .42, input.throttle) // Drive93: match rear-drop grading
        * smooth01(.02, .055, Math.abs(beta))
        * smooth01(.30, .42, Math.abs(input.steer)) : 0;
    // Drive93: was powerSlideHold = K>.5 boolean — recovery yaw
    // damping and vy recK stepped off at K=.5 (thr~.475), one
    // half of the bistable switch. Both now fade with (1-K)
    // continuously; K=1 (full power-slide) and K=0 (lift/catch)
    // are unchanged.
    if (this.driftDir !== 0
        && (!input.handbrake || input.throttle <= 0))
      rDot -= (input.throttle <= 0 ? 3.0 : 2.5)
        * (1 - powerSlideK) * this.yawRate;
    // Drive93 throttle-beta PD: tyre forces alone are bistable
    // in the power-slide (same finding as partial-steer
    // initiation, Drive12/13): rear loose enough + drive
    // ellipse loaded pins beta ~11-14deg, anything less and
    // counter front moment + rear bite collapse beta to ~1deg
    // through the latch — measured pickup thr.55 rear grip
    // already full-drop .46 yet beta 9.2->1.0, thr.6 held
    // 10.6; no intermediate angle existed (tester RED, Ratin:
    // pressure should govern). Yaw moment now tracks a
    // throttle-graded beta target, soft PD like initiation:
    // strong hold-up against collapse, gentle unwind above
    // target. Fades out at lift (catch owns it), at full
    // throttle (natural law + rear deepening own it, bike
    // thr1), under handbrake (counter-hold untouched) and
    // at hard counter (catch command, Drive25 5a).
    if (!input.handbrake && this.driftDir !== 0 && vx > 3.5
        && input.steer * this.driftDir < 0
        && input.steer * this.driftDir > -.72) {
      const frac = Math.pow(smooth01(.12, .9, input.throttle), .8);
      const target = .23 * frac; // ~13.2deg at full pressure
      const rDes = clamp(5.5 / Math.max(Math.abs(vx), 4), .22, .55)
        * (.35 + .65 * frac);
      const rSigned = this.driftDir * this.yawRate;
      const gainEffP = s.driftGain < .25 ? s.driftGain
        : .3 + .7 * s.driftGain;
      // Authority scales with how little the tyres help:
      // shallow rearDrop (bike) and FWD (sedan, drive force
      // never eats the rear ellipse) collapse hardest at
      // part throttle and need the most PD moment.
      const auth = gainEffP * DRIFT[this.id].assistK
        * (1 + 1.2 * (1 - DRIFT[this.id].rearDrop)
           + (s.driveF ? .8 : 0) + (s.lean ? .9 : 0));
      // Floor for drift vehicles: truck/thar/lorry authority
      // ~0.95 ignited a full step later (thr .45-.5) than
      // pickup/sedan/bike, leaving a ~5deg jump per .05 thr.
      rDot += this.driftDir
        * (s.driftGain >= .25 ? Math.max(auth, 1.45) : auth)
        * smooth01(.08, .2, input.throttle)
        * smooth01(.30, .42, Math.abs(input.steer))
        * (1 - .7 * smooth01(.8, 1, input.throttle))
        * smooth01(3.5, 6.5, Math.abs(vx))
        * clamp(40 * (target - Math.abs(beta))
            - (rSigned > rDes ? 3.0 : 1.2) * (rSigned - rDes),
            -2.0, 4.6);
    }
    // Drift initiation assist (research 3.4): handbrake + steer at
    // speed gets a yaw impulse toward the steer, fading as beta
    // builds — legible initiation, hold/recovery stay physical.
    // DRIVE12: graded .08-.5 steer (was .18-.95: .25 assist ~0,
    // .4 suddenly 1.4 = initiation cliff), faster beta fade so
    // mid-steer cannot overshoot into a spin.
    const donutA = (this.driftDir !== 0
      && this.steer * this.driftDir > .3 && input.throttle > 0)
      || lowCommit;
    if (input.handbrake && Math.abs(vx) > (donutA ? 1.2 : 3.5) // Drive25 5d; w41 donut assist to crawl
        && (this.driftDir === 0 || Math.sign(this.steer) === this.driftDir)) {
      const gainEffA = s.driftGain < .25 ? s.driftGain : .3 + .7 * s.driftGain;
      if (Math.abs(this.steer) > .035 && input.throttle > 0
          && beta * this.steer <= .14) { // w41: grip-side beta at village lock (pickup25 betaInt +.10, delta15deg) gated assist OFF exactly when initiation needed it
        // Partial-steer initiation is bistable in tyre forces alone
        // (grip beta~0 or full drift beta~12, cliff at steer .2):
        // yaw moment tracks a steer-graded beta target. Full steer
        // and counter-hold stay tyre-settled, no target.
        // DRIVE13: the old assist was a stiff undamped spring
        // (gain 20-45/rad, clamp -2.5..5, target 4-11deg BELOW
        // the natural ~12deg equilibrium): it kicked beta up,
        // braked yaw as beta passed target, beta collapsed,
        // assist re-kicked — 5-15deg oscillation at steer
        // .12-.3, worst on scooter/auto. Now a soft PD: gain
        // 16/rad, yaw-rate damping toward the steady drift
        // rate for the target, target raised toward natural
        // equilibrium, and only gentle unwinding on overshoot
        // (clamp -1.6) so an established slide is tyre-held,
        // not fought by the assist. Latched drive/rear floors
        // (above) remove the collapse half of the cycle.
        // DRIVE15: target re-graded (.04 -> ~3.9deg, .08 -> ~6.4,
        // .12 -> ~8.3, .2 -> ~11, >=.35 full ~12.9; Drive14 curve
        // put .12 beta at ~9.8 vs 12.5 full — grading compressed)
        // with PD gain 18->26 + rear-drop grading (above): actual
        // beta@3s pickup 2.2/6.1/7.6/11.0, truck 2.4/6.6/8.1/11.2.
        // DRIVE14: the PD now
        // covers ALL into-steer, not just <.55: full-steer initiation
        // previously got only the undamped impulse below and peaked
        // beta 15.5-17.6deg before settling ~12 (overshoot +3.5..5).
        const target = .225 * Math.pow(
          smooth01(0, .35, Math.abs(this.steer)), .36)
          * (1.05 - .15 * surfGripEff) // Drive25 5c loose = more beta
          * (1 - .18 * smooth01(55, 100, kmhAbsNow));
        const rSigned = Math.sign(this.steer) * this.yawRate;
        // DRIVE14: rDes needs a floor — at the .08-steer target
        // (6.5deg) steady yaw is ~25deg/s, but 2.2*target = 14deg/s,
        // so the PD damping term cancelled its own initiation and
        // beta stalled at ~3.3deg under the latch.
        // Drive25 5c: rDes from a lat budget, not a fixed 31deg/s.
        const rDes = clamp(6.5 / Math.max(Math.abs(vx), 4), .26, .60)
          * (0.45 + 0.55 * smooth01(0, .35, Math.abs(this.steer)));
        // Asymmetric damping: gentle spin-up, firm overshoot
        // brake; assist fades once latched past 8deg so the
        // established slide is tyre-held, not assist-fought.
        // DRIVE14: latched fade stays .35 while beta is under target
        // (tyre-held sustain), but overshoot braking keeps .85
        // authority — fading the brake at 8deg was the overshoot.
        const assistScale = this.driftDir !== 0 && Math.abs(beta) > .14
          ? (Math.abs(beta) > target ? .85 : .35) : 1;
        // assistK: scooter partial-steer initiation was dead
        // below steer .2 (tiny front delta + low gainEffA).
        // DRIVE14 low-steer authority: at steer .08-.12 the front
        // delta is ~1deg and tyre yaw equilibrium sits at beta
        // ~2deg — the unboosted PD (clamp 3.2, gainEffA .55-.72 on
        // scooter/auto/truck) never reached the 3.7deg latch, so
        // gentle initiation was dead. DRIVE15 boost 2.6->4.0
        // fading by steer .30 (overshoot brake at .2 needs it);
        // the PD target/damping still cap beta at the graded
        // target, so this is initiation, not a spin kick.
        const lowBoost = 1 + 2.0 * (1 - smooth01(.04, .30, Math.abs(this.steer))); // Drive25 5c
        rDot += Math.sign(this.steer) * this.hbRamp * gainEffA * (1 - .9 * this.catchK) /* Drive22 no re-flick */
          * DRIFT[this.id].assistK * lowBoost
          * (donutA ? smooth01(.8, 2.6, Math.abs(vx))
             : smooth01(3.5, 6.5, Math.abs(vx))) * assistScale // Drive25 5d; w41 donut window
          * clamp(22 * (target + beta * Math.sign(this.steer)) // w41 signed error: grip-side beta (village lock) is distance-to-slide, not progress; slide-side identical to |beta| form
              - (rSigned > rDes ? 3.0
                  : 1.2 * (Math.abs(beta) < .55 * target ? .45 : 1)) // w41: PD damping fought spin-up below half target
                * (rSigned - rDes),
              -1.6, 2.2 + (0.9 + 0.6) /* w41 early seed +0.6 full-steer only (gentle initiation unchanged) */ * smooth01(.35, .8, Math.abs(this.steer))
                * smooth01(.10, .03, Math.abs(beta))); // Drive21 early seed
      } else if (beta * this.steer <= .02 && Math.abs(beta) < .09)
        rDot += Math.sign(this.steer) * 5.0 * this.hbRamp * gainEffA
          * Math.pow(smooth01(.05, .45, Math.abs(this.steer)), .65)
          * (donutA ? smooth01(.8, 2.6, Math.abs(vx))
             : smooth01(3.5, 6.5, Math.abs(vx))) * Math.exp(-Math.abs(beta) / .07); // Drive25 5d; w41 donut
    }
    // DRIVE19 tap tail assist: same PD shape as initiation, target
    // graded by press duration, only while steer stays into the
    // slide (counter/neutral cancels = player catch). Brakes
    // overshoot past the tap target so pk tracks duration.
    if (!input.handbrake && this.hbTailT > 0 && Math.abs(vx) > 3.5 // Drive25 5d rebase
        && input.throttle > .2 // Drive25 5f
        && Math.sign(this.steer) === this.hbTailDir
        && Math.abs(this.steer) > .1 && beta * this.hbTailDir <= Math.max(.06, this.hbTailTarget)) {
      const gainEffT = s.driftGain < .25 ? s.driftGain : .3 + .7 * s.driftGain;
      const rDesT = .15 + 1.75 * this.hbTailTarget;
      const rSignedT = this.hbTailDir * this.yawRate;
      rDot += this.hbTailDir * gainEffT * DRIFT[this.id].assistK
        * smooth01(3.5, 6.5, Math.abs(vx)) // Drive25 5d
        * Math.min(1, this.hbTailT / .35)
        * clamp(26 * (this.hbTailTarget - Math.abs(beta))
            - (rSignedT > rDesT ? 8.0 * smooth01(.4, .9, Math.abs(beta) / Math.max(this.hbTailTarget, .01)) : 1.2) * (rSignedT - rDesT),
            -5.0, 3.2);
    }
    // Low-speed kinematic blend: atan2 slip is jitter at parking
    // pace; blend to bicycle r = vx/L tan(delta), vy settles.
    // (wDyn computed with the tyre loop above, DRIVE14.)
    const rKin = vx / wb * Math.tan(delta);
    rDot = wDyn * rDot + (1 - wDyn) * ((rKin - this.yawRate) / .09);
    // Drive32 w10: sunk-side mud suction yaw (water.ts yawAccel, 0
    // dry/symmetric). Added AFTER the kinematic blend: the blend
    // would erase it at crawl, which is exactly where a buried
    // corner pivots the gaadi toward itself while rocking out.
    // Contact gate below still applies (airborne = no pull).
    rDot += clamp(isFinite(this.extYawAccel) ? this.extYawAccel : 0, -.6, .6);
    // DRIVE16: airborne yaw is ballistic — tyre moments, settle/
    // wall damping and the drift-initiation assist all need a
    // contact patch. Existing yawRate persists (faint aero decay);
    // steering/throttle/brake in the air change nothing until the
    // loads return, then authority fades back in with contactK.
    if (contactK < 1) rDot = contactK * rDot - (1 - contactK) * .02 * this.yawRate;
    // DRIVE12 recovery: an established slide ends promptly when
    // the player stops feeding it — coast (lift off, Space held or
    // not) tail ~0.3s was 1.33s pinned beta while speed died;
    // Space released under power decays a beat slower. Powered
    // Space+W hold (into/neutral/counter) gets NO recovery term:
    // that is the GTA hold. Centre-wheel straightening as before,
    // except neutral in a powered hold must not straighten it.
    const driftEnding = this.driftDir !== 0 // Drive93 continuous (1-K) fade, no hold boolean
      && (!input.handbrake || input.throttle <= 0);
    const recK = ((driftEnding
      ? (input.throttle <= 0 ? (input.handbrake ? 3.2 : 2.4)
          : 1.2 * (1 - powerSlideK)) : 0) // Drive25 5f unwind; laneL graded
      + 2.0 * catchEff) /* Drive22 catch vy damping */
      * (this.hbTailT > 0 && Math.sign(this.steer) === this.hbTailDir
          && Math.abs(beta) < this.hbTailTarget ? .4 : 1);
    const centreK = input.steer === 0
        && !(input.handbrake && input.throttle > 0 && this.driftDir !== 0)
      ? 1.6 * (1 - smooth01(.15, .3, Math.abs(beta))) : 0;
    // DRIVE17 parked lateral cap: the low-speed vy settle
    // (-vy/.18, uncapped) plus the standstill exp(-8dt) below
    // gave a parked gaadi shoved sideways at vy=4 a peak lateral
    // decel of 49 m/s^2 and 0.28m of slide — phantom grip, a
    // wall. Cap the settle at kinetic-mu*g (0.75*muSurf*g:
    // pickup ~7.1 tarmac, ~4.6 grass, surface-graded via muSurf);
    // it only bites |vy|>~1.3 m/s at crawl, so parking manoeuvres
    // (vy<<1) and rolling drift (wDyn=1) are untouched.
    const latCapParked = clamp(muSurf, .2, 1.1) * 9.81 * .75;
    let vyDot = wDyn * (fyBody - vx * this.yawRate
        - (recK + centreK) * this.vy)
      + (1 - wDyn) * -clamp(this.vy / .18, -latCapParked, latCapParked);
    // Drive32 w69 authored vy bite impulse (w41 residual: t10
    // .53-.77s vs GTA ~.3s; remaining delay was vy/yaw physical
    // lag, not gain). Handbrake+steer+throttle initiation only:
    // lateral accel toward the slide (vy sign opposite steer)
    // while slide-beta is still small, fading out by ~10deg so
    // settle/hold equilibria are tyre-held and untouched.
    // Gates preserve the named invariants: speed window opens
    // 4.2-6.0m/s (no-drift@12kmh=3.3m/s exactly zero), steer
    // grade .3-.8 (gentle .08-.2 initiation bit-identical),
    // counter-steer excluded (counter-hold untouched), impulse
    // only while Space held so tap length still grades it.
    if (input.handbrake && input.throttle > 0 && vx > 4.2
        && s.driftGain >= .25 && Math.abs(this.steer) > .3
        && (this.driftDir === 0 || this.steer * this.driftDir > 0)) {
      const slideBeta = -beta * Math.sign(this.steer);
      vyDot -= Math.sign(this.steer) * 3.6 * this.hbRamp
        * (.35 + .65 * smooth01(.04, .22, this.hbHoldT)) // w69: yaw must lead vy or short taps release beta-high/yaw-low and the tail PD brakes (.3s pk 7.3); held bite unchanged past .22s
        * smooth01(.3, .8, Math.abs(this.steer))
        * smooth01(4.2, 6.0, vx)
        * smooth01(.14, .04, slideBeta);
    } else if (!input.handbrake && this.hbTailT > 0
        && input.throttle > .2 && vx > 4.2
        && Math.sign(this.steer) === this.hbTailDir
        && Math.abs(this.steer) > .3) {
      // w69 tap-tail half: impulse-built beta at release sits
      // near the tail target while yaw is still high, so the
      // tail PD (rDes from target) brakes yaw instead of
      // igniting — .3s tap pk fell 10.9->7.3 @40 (gate >=8).
      // Same vy impulse through the tail, capped by the
      // duration-graded tail target itself, restores grading
      // toward the Drive19 targets (.1s~4/.3s~9.5/.5s~13deg).
      const slideBeta = -beta * this.hbTailDir;
      vyDot -= this.hbTailDir * 3.2 * Math.min(1, this.hbTailT / .35)
        * smooth01(.3, .8, Math.abs(this.steer))
        * smooth01(4.2, 6.0, vx)
        * smooth01(this.hbTailTarget, this.hbTailTarget - .08,
            slideBeta);
    }
    // DRIVE16: airborne lateral velocity is ballistic too (only
    // the body-frame rotation term survives; no grip scrub).
    if (contactK < 1) vyDot = contactK * vyDot
      + (1 - contactK) * (-vx * this.yawRate);
    // Drive49 w06b: ESC scrub magnitude, hoisted so its brake
    // share can heat (below). Value identical to the inline
    // Drive34/44 term it replaces in vxDot.
    // Drive51 w04: saturation gate is RELATIVE to latCap, not
    // absolute latG. The old smooth01(.62,.85,latG) was tuned
    // on pucca (latCap .887g, saturated lat .85-.89) and went
    // blind everywhere else: kharanja saturated lat .715 gave
    // gate ~.3 (W full-lock 100->72 in 6.6 s vs pucca 3.5 s,
    // heat ~0), kachcha/rocky lat ~.62 gate ~0 (7.7/5.5 s,
    // bleed left to roll drag alone), and a loaded pickup
    // (loadMu cuts latCap to .78g, saturated lat .779) took
    // 7.0 s vs 3.5 s empty — ESC weakest exactly when the
    // tyres are saturated on a worse surface / heavier load.
    // Ratio thresholds .70/.96 map to the old .62/.85 on
    // pucca (.70*.887=.62, .96*.887=.85), so pucca behaviour
    // is unchanged; latCap already carries surface/load/bump/
    // axle scaling. Scrub magnitude scales with available mu
    // (muSurfAgg normalised to pucca-empty = 1) so the
    // intervention stays inside the smaller friction circle
    // on loose ground instead of stacking a pucca-sized
    // brake force on grass lat (surfGripEff alone left rocky
    // combined at .79g vs muSurf ~.76g).
    // Drive51 w15: steer gate widened (.55,.85)->(.45,.95),
    // same centre .70. The old lower edge sat exactly on a
    // sustained analog input: steer .55 @90 (lat .74, ~83% of
    // latCap) got escScrub exactly 0 and W-held gained to
    // 97.4 km/h in 10 s, while .60 scrubbed .28 and ended
    // 85.3, .65 scrubbed 1.09 and ended 74.2 — a zero-to-
    // intervention cliff in steer space (real ESC grades on
    // yaw error/saturation, it does not switch at one stick
    // position). Wider span grades both tails: escPk @90 W
    // .45=0, .50=.02, .55=.26 (ends 88.8, still R~84 wide —
    // speed bleeds, grip is not faked), .60=.81, .65=1.47,
    // .70=2.12, .80=3.39, full lock 4.46 unchanged (gate 1
    // either way). Gentle steer <=.45 stays exactly 0 even
    // @110; saturation/speed gates untouched, so <=68 km/h
    // apex behaviour is unchanged.
    const escScrub = input.throttle >= 0 && this.driftDir === 0
        && !input.handbrake && vx > 0
      ? 3.1 * (1 + .55 * this.pedal) * smooth01(68, 84, kmhAbsNow)
        * smooth01(.70, .96,
            Math.abs(fyBody) / Math.max(latCap * 9.81, .1))
        * smooth01(.45, .95, Math.abs(this.steer))
        * Math.min(1, muSurfAgg / (s.gripG * 1.14))
        * (1 - smooth01(.15, .35, this.brakePedal)) : 0;
    // Drive49 w06b: ESC brakes a wheel, so repeated saturated-
    // understeer recoveries must warm that circuit — before
    // this they added exactly zero heat (probe: 20x W full-lock
    // 100->72, brakeHeat 0.000) and the next service stop was
    // stone cold, while handbrake stops already heated. Heat
    // only the brake share (base 3.1*gates; the .55*pedal part
    // is torque cut, not friction) at 0.6x service rate: ESC
    // brakes the front-outer wheel, the fade-critical circuit,
    // concentrated in one corner (handbrake's 0.3x is the rear
    // circuit); capped at heat .72 so ESC alone cannot cook
    // to full fade. One recovery ~.07 heat (far below .40 warn),
    // so cold/single-event driving is bit-identical; induced
    // drag above is tyre scrub and still adds no brake heat.
    if (escScrub > 0 && this.brakeMaxFade > 0 && this.brakeHeat < .72)
      this.brakeHeat = Math.min(.72, this.brakeHeat + .6 * .00102
        * (({ pickup: 1, tractor: 1.2, truck: 1.6, sedan: 1, lorry: 1.4, bike: .7, bus: 1.8, ptruck: 1.7, thar: 1.1, rpickup: 1.05, willys: 1.1, ttruck: 1.7, cycle: .6, scooter: .8, auto: .9 } as any)[this.id] ?? 1)
        * this.loadHeat() * (escScrub / (1 + .55 * this.pedal))
        * Math.abs(vx) * dt);
    const vxDot = fxBody + aExt + this.vy * this.yawRate
      // Drive44 w05: cornering induced drag, physical size.
      // Was a flat authored 2.1 m/s2 throttle scrub at lat>=.82g:
      // full W at full lock 66kmh DECELLED -1.16 m/s2, the same
      // as lift-off (-1.10) — throttle was dead in a curve and
      // power-on tightened the line by bleeding speed, the
      // opposite of a real pickup (power pushes wide, speed
      // holds/gains slowly). Induced drag is Fy*tan(alpha):
      // alpha~4deg at .9g, so ~0.55-0.65 m/s2 total, and fxBody
      // already carries the front share (-FyF*sin(delta) ~0.42)
      // plus the vy*yawRate term. The authored remainder is
      // therefore lat^2-graded (alpha grows with Fy) at
      // 0.85*latG^2: .63 @.86g, .39 @.68g (R44.5 apex), .21
      // @.5g. Measured after: W full-lock @66 a~-0.0..+0.3
      // (holds, pushes wide as speed creeps), W steer.57 apex
      // gains ~+0.9, lift-off bit-identical (throttle-gated).
      // The Drive34 ESC scrub below still owns >70kmh recovery.
      - (input.throttle > 0 && this.driftDir === 0 && !input.handbrake
        ? .85 * (Math.abs(fyBody) / 9.81) ** 2
          * smooth01(38, 52, kmhAbsNow) * Math.sign(vx) : 0)
      // Drive34 pickup-steering: saturated-understeer scrub/ESC.
      // Above village curve speed (~72) full lock is grip-capped
      // (R89m@100 at .89g; R44.5@100 would need 1.77g), so the
      // only honest way back onto a normal curve is bleeding
      // speed — but the scrub above was throttle-only, so
      // lifting off at 100 bled SLOWER than holding W (probe:
      // to-72 lift 7.8s/187m vs W 6.0s/147m). Real ESC cuts
      // torque and brakes a wheel under saturated understeer;
      // model that as extra longitudinal scrub graded by speed
      // past 70, lateral saturation and steer demand, W or
      // lift-off alike (S-brake already stops far harder and
      // is untouched; handbrake/drift excluded). Peak 2.2m/s2
      // keeps combined lat+long inside ~0.95g at .88g lat.
      // <=70km/h and every <=62km/h vehicle: bit-identical.
      // Drive36: service brake owns longitudinal force while
      // pedal is down — scrub stacking on Shift+full lock
      // pushed combined accel to ~1.09g > muSurf .99g. The
      // delta trade above pays Shift back inside the circle.
      // Drive44 w05: peak 2.2->3.1, gate 70-85 -> 68-84. The
      // old 2.1 throttle scrub was silently doing half this
      // recovery work; with induced drag now physical (.63),
      // W-held full lock equilibrated ~77kmh and never bled
      // to curve speed (Drive34 gate). ESC torque-cut+brake
      // must out-pull 4th/5th drive (~1.3) at saturation:
      // 3.1 peak gives net decel ~-1.5..-2 W-held, combined
      // lat+long <=~.95g (drive offsets part of the scrub);
      // lift-off combined stays <=~.97g at .86g lat. The
      // (1+.55*pedal) factor is the ESC torque cut: W-held
      // intervention first kills drive (~1.3 in 4th/5th)
      // before braking a wheel, lift-off has no drive to cut
      // and is unchanged. Without it W@100->72 took 5.0s/117m.
      - escScrub; // Drive49 w06b: hoisted above for brake heat
    const headingBefore = this.heading;
    this.yawRate += rDot * dt;
    this.vy += vyDot * dt;
    this.speed += vxDot * dt;
    if (clampZero && ((prevSpeed > 0 && this.speed < 0)
        || (prevSpeed < 0 && this.speed > 0))) {
      this.speed = 0;
      // DRIVE16: any forward->zero crossing under S re-arms the
      // engage dwell, so the frame settles at exactly 0 before
      // reverse torque builds (was prevSpeed>.3: taper/PD stop
      // crossed +0.002 -> -0.009 in one frame, roll-through).
      if (input.throttle < 0 && prevSpeed > 0 && !this.revDwellDone) {
        this.revDelay = Math.max(this.revDelay, .18); // DRIVE18: engagement ramp duration, not dead dwell
        this.revEngageDur = Math.max(this.revEngageDur, this.revDelay);
        this.revDwellDone = true; // once per press: full-lock scrub
        // jitter at standstill re-armed it forever, reverse never
        // engaged in a 3-point turn (tractor/scooter/cycle stuck)
      }
    }
    if (guardDrive && this.speed < 0) this.speed = 0;
    if (guardCoast && this.speed < 0) this.speed = 0;
    if (parkHold) this.speed = 0; // DRIVE16 parked on a slope stays
    // Overspeed (switch into slower vehicle) bleeds, never clamps.
    // DRIVE16 grade caps: gravity can push past the flat top
    // downhill (scooter CVT freewheel/coast; reverse downhill for
    // every vehicle) instead of the hard clamp eating the grade.
    // Uphill needs no cap change: power taper + grade force set a
    // lower equilibrium. Other forward caps stay rev-limiter hard.
    const capF = Math.max(s.maxKmh / 3.6
      + (this.id === 'scooter' ? clamp(-this.grade, 0, .15) * 30 : 0),
      this.overspeedCap);
    const capR = Math.max(s.revKmh / 3.6 + clamp(this.grade, 0, .15) * 10,
      -this.overspeedCap);
    const decay = Math.exp(-dt / .45);
    if (this.overspeedSlow) { // Drive22 impact bleed 4m/s2, not tau phantom brake
      const lim = this.overspeedCap > s.maxKmh / 3.6 ? s.maxKmh / 3.6
        : this.overspeedCap < -s.revKmh / 3.6 ? -s.revKmh / 3.6 : 0;
      this.overspeedCap += clamp(lim - this.overspeedCap, -4 * dt, 4 * dt);
      if (this.overspeedCap === lim) this.overspeedSlow = false;
    } else this.overspeedCap = this.overspeedCap > s.maxKmh / 3.6
      ? s.maxKmh / 3.6 + (this.overspeedCap - s.maxKmh / 3.6) * decay
      : this.overspeedCap < -s.revKmh / 3.6
        ? -s.revKmh / 3.6 + (this.overspeedCap + s.revKmh / 3.6) * decay
        : this.overspeedCap * decay;
    this.speed = clamp(this.speed, -capR, capF);
    if (Math.abs(this.speed) < .02 && input.throttle === 0
        && !input.handbrake && Math.abs(this.grade) <= .04
        // Drive14: armed creep must be allowed to pull away from 0.
        && !(this.creepArmed && s.gearTops.length > 1 && this.gear === 1)
        // DRIVE17: reverse torque still flowing (tap gap) pulls away backward.
        && !(this.revForce < -.04 && this.speed < 0)) {
      // DRIVE17: decay instead of one-frame speed=0 (final-stop jerk spike).
      this.speed = Math.abs(this.speed) < .0012 ? 0
        : this.speed * Math.exp(-dt / .09);
      // DRIVE17: standstill vy settle only for jitter-scale vy;
      // a knock slide (|vy|>.35) decays under the capped vyDot
      // above, not this exp(-8dt) (which alone was 8*vy m/s^2).
      if (Math.abs(this.vy) < .35) this.vy *= Math.exp(-dt * 8);
      this.yawRate *= Math.exp(-dt * 8);
    }
    // Drive58 w04 burnout/donut regime (authored, GTA): front
    // brakes hold the car to a creep while the rear tyres spin
    // (wheelLongSlip/wheelSlip truth below feeds marks, smoke
    // and screech in main). Steer grades yaw rate; vy is set so
    // the FRONT axle is the pivot (vy = -yawRate*axleF), so A/D
    // walks the rear around in continuous circles instead of
    // the whole car translating sideways. Straight W+S just
    // creeps forward against the brakes.
    if (this.burnout > .01) {
      const b = this.burnout;
      // Drive63 lane12: grip floor .55 -> .30 (mud/water .45,
      // johad .40 donut at ~half tarmac yaw, not near-full), and
      // extDriveScale (open-diff mud cap, 1 dry) scales the
      // authored regime: spinning in canal silt digs (slip truth
      // below still .96, sinkage/spray read it) instead of
      // donutting on the spot. Slope: front-brake hold loses to
      // gravity past ~20% grade — creep goes negative (dragging
      // rollback) on a 59% bank face instead of creeping UP it,
      // and donut yaw fades on the face. Flat tarmac unchanged.
      // Drive69 lane04: loose-but-firm ground (kachcha .82,
      // grass .72, crop .60) breaks the rear free EASIER than
      // tarmac, yet linear gripK strangled the donut there
      // (truck dirt 47.5/crop 34.7 vs tarmac 58deg/s). Map
      // grip through a shoulder: mud/johad/water (.40-.45)
      // keep the old .45 digging factor and silt still scales
      // by extDriveScale; tarmac bit-identical (factor 1).
      const gripK = (.45 + .55 * smooth01(.42, .78, this.surface.grip))
        * clamp(isFinite(this.extDriveScale) ? this.extDriveScale : 1, .15, 1);
      const slopeK = clamp(1 - Math.max(0, Math.abs(this.grade) - .15) * .9, .45, 1);
      // Drive63 lane12: table +~18% vs Drive58 — burnYaw
      // smoothing + blend settles ~15% under target, so this
      // restores the measured donut rates (pickup ~58deg/s)
      // with the reversal inertia kept.
      const maxYaw = { pickup: 1.35, truck: 1.38, auto: .75, /* Drive126 donut identity: auto tippy-slow */ // Drive65 laneC truck 1.0->1.30 (42->54deg/s); Drive68 lane05 ->1.38: settled ~58deg/s, pickup parity, centre tighter (creep below)
        scooter: .18, tractor: .22, cycle: 0, /* Drive126: CVT scooter/tractor pivot-creep, no donut */
        sedan: .35, lorry: 1.18, bike: 1.42, bus: .30, ptruck: .38, thar: 1.25, rpickup: 1.30, willys: 1.25, ttruck: .38 } /* Drive126: FWD sedan ploughs, heavy fleet slow-pivot; RWD/bike donut kept */[this.id] * gripK * slopeK; // Drive69 lorry .94->1.18 donut parity (39.7deg/s) // Drive59 w07 rebase: Drive58 maps predated new ids (undefined = NaN yaw)
      const yawTgt = Math.sign(this.steer)
        * Math.pow(Math.abs(this.steer), .8) * maxYaw;
      // Drive63 lane12: inertia lives in the TARGET state.
      // The old per-substep pins (+.35 yaw / +.12 speed,vy at
      // 120Hz) flipped donut yaw +58 -> -58deg/s with a 0.03s
      // zero cross on counter-steer — no inertia,
      // uncontrollable; a plain tau approach instead loses to
      // tyre yaw damping (steady donut 23deg/s, creep drives
      // off at 2.5kmh — measured). So burnYaw smooths toward
      // the steer target at tau .30s (counter-steer reversal
      // ~0.2s, steer-release spin-down with real heading
      // carry), and yawRate/speed/vy blend hard to the
      // authored targets as before.
      this.burnYaw += (yawTgt - this.burnYaw)
        * (1 - Math.exp(-dt / .30));
      const kB = Math.min(1, dt * 24) * Math.min(1, b * 1.5);
      this.yawRate += (this.burnYaw - this.yawRate) * kB;
      // Donut creep lower (.36-.24|steer|): forward creep while
      // rotating walks the pivot in a circle of radius
      // creep/yaw — at .20m/s the pickup centre reached 3.73m.
      // Drive66 lane05: .36->.24 base: walk 4.34->3.19m/10s.
      // Drive68 lane05: .24->.17 base (-.11|steer|): front
      // brakes HOLD it GTA-style, walk 2.51m/10s at .91kmh,
      // donut orbit tighter. Slope term unchanged.
      const creep = clamp((.17 - .11 * Math.abs(this.steer)) * gripK
        - clamp(this.grade, -.6, .6) * 1.1, -.45, .55);
      this.speed += (creep - this.speed) * kB;
      // vy pivot from ACTUAL yawRate, not burnYaw: blend vs
      // tyre damping settles yawRate ~15% under burnYaw, and
      // the mismatch walked the donut centre to 3.71m.
      this.vy += (-this.yawRate * s.axleF - this.vy) * kB;
      // Drive59 w07: driven axle spins/smokes — sedan is FWD
      // (driveF .85), so its FRONT tyres take the .96 slip and
      // the held rears the .55, mirror of the rear-drive fleet.
      const drv = (s.driveF ?? 0) > .5 ? [0, 1] : [2, 3];
      const held = (s.driveF ?? 0) > .5 ? [2, 3] : [0, 1];
      for (const i of drv) {
        this.wheelLongSlip[i] = Math.max(this.wheelLongSlip[i], .96 * b);
        this.wheelSlip[i] = Math.max(this.wheelSlip[i], .98 * b);
      }
      for (const i of held) {
        this.wheelLongSlip[i] = Math.max(this.wheelLongSlip[i], .55 * b);
        this.wheelSlip[i] = Math.max(this.wheelSlip[i], .60 * b);
      }
      this.alphaRearDeg = -Math.sign(this.yawRate) * 18 * b;
      this.rearGripFactor = Math.min(this.rearGripFactor, 1 - .55 * b);
      this.brakePedal = Math.max(this.brakePedal, .85 * b);
    }
    // Drive58 w04 S-release launch: stored wheel speed bites.
    // Extra drive on top of normal 1st-gear pull, decaying over
    // .9s; vy straightens so a donut release launches along the
    // nose, rear slip stays high while it hooks up (marks/smoke
    // trail the launch, then clean grip).
    if (this.launchT > 0 && input.throttle > .5 && !input.handbrake) {
      const f = this.launchT / .9;
      const launchK = clamp(isFinite(this.extDriveScale)
        ? this.extDriveScale : 1, .1, 1); // Drive63 lane12
      this.speed += { pickup: 2.6, truck: 2.85, auto: 1.6, /* Drive126 launch identity */ // Drive65/66 1.6->2.45; Drive68 lane05 plain start faster again (gain .41s) -> 2.85 restores >=.42s launch margin
        scooter: 1.2, tractor: .5, cycle: 0,
        sedan: 2.4, lorry: 2.1, bike: 2.8, bus: 1.2, ptruck: 1.3, thar: 2.5, rpickup: 2.5, willys: 2.5, ttruck: 1.3 }[this.id] * f * launchK * dt; // Drive69 lorry launch 1.5->2.1 // Drive59 w07
      this.vy *= Math.exp(-dt * 2.2);
      // Drive63 lane12: launch slip on the DRIVEN axle (sedan
      // FWD front, was rear-only so its launch painted/smoked
      // the wrong tyres); boost itself scaled by the mud
      // open-diff cap above via launchK (no S-release launch
      // out of deep silt — it digs, honestly).
      const drvL = (s.driveF ?? 0) > .5 ? [0, 1] : [2, 3];
      for (const i of drvL) {
        this.wheelLongSlip[i] = Math.max(this.wheelLongSlip[i], .85 * f);
        this.wheelSlip[i] = Math.max(this.wheelSlip[i], .90 * f);
      }
    }
    this.heading += (this.yawRate + this.kickVel) * dt;
    const hMid = headingBefore + (this.yawRate + this.kickVel) * dt / 2;
    this.kickVel *= Math.exp(-dt / .65); // Drive22 yaw shove integral
    const fxw = Math.sin(hMid), fzw = Math.cos(hMid);
    this.x += (fxw * this.speed + fzw * this.vy) * dt;
    this.z += (fzw * this.speed - fxw * this.vy) * dt;
    // Filtered accel for next substep's load transfer.
    // Drive47 w06: exclude gravity (gradeA) from axPrev. Axle
    // load transfer follows TYRE longitudinal force, not total
    // dv/dt: on a grade the mg*sin(theta)*h terms cancel
    // (Fzf = (mg*cos(theta)*lr - m*fx*h)/wb), so a constant-
    // speed climb loads the REAR (downhill) axle, not the
    // front. Counting -gradeA as braking decel unloaded the
    // rear patch uphill until lean vehicles slide-captured at
    // full lock on a 5% grade (scooter lift-in-turn betaPk
    // 14.9deg, S brake-in-turn uphill LONGER than flat
    // 2.62->3.25s; cycle pinned beta +1.1 -> -14.1 between
    // 4-5% grade). Flat (gradeA=0) is bit-identical.
    // Exclusion fades out above road grades (12-25%): canal
    // bank (~59%) water/traction calibrations were tuned around
    // the old transfer (truck canal entry15 flipped stopped ->
    // crossed with the full fix). Drive48 rebalance probe:
    // fades completing by 15/18/22/25% all PASS gate0-water-
    // brake; extending fade to 25-40% or 40-59% FAILS truck15,
    // full exclusion FAILS truck15. Boundary is fade-complete
    // by ~25% grade; 12-25% kept (road grades <=12% fully
    // physics-correct, bank calibration preserved).
    const kF = Math.min(1, dt * 7);
    this.axPrev += (fxBody + aExt
      + gradeA * (1 - smooth01(.12, .25, Math.abs(this.grade)))
      - this.axPrev) * kF;
    this.ayPrev += (fyBody - this.ayPrev) * kF;
    // DRIVE12 latch: sets at ~5deg beta (graded initiation .15-.25
    // must latch to hold), persists through counter/neutral while
    // Space+W feed it, clears once beta dies after release/coast
    // (was: counter-steer kept a stale latch forever) or at crawl.
    if (input.handbrake && Math.abs(beta) > .065 && Math.abs(this.speed) > (lowCommit ? 1.2 : 4.5) // Drive25 5d
        // Drive32 w41 false latch: grip-turn beta at village speed
        // (pickup25 beta -3.6deg, nose-out) latched dir OPPOSITE
        // the steer, so counter-cap crushed the wheel 13->2deg
        // and assist gated off — initiation dead till ~.5s.
        // Small beta against strong steer is grip, not a slide;
        // a real counter-held slide (beta>5.7deg) still latches.
        && !(Math.abs(beta) < .16 && beta * this.steer > 0
          && this.yawRate * this.steer > 0))
      this.driftDir = -Math.sign(beta);
    else if (this.driftDir !== 0 && beta * this.driftDir > .09)
      this.driftDir = 0; // Drive25 5f flipped slide, stale latch
    // DRIVE13: also clear when beta has genuinely died under
    // Space+W (hysteresis .065 set / .028 clear). The old latch
    // persisted forever after a catch, pinning the counter cap
    // at its floor and the rear loose while the car gripped
    // and turned the wrong way; clearing lets a held counter
    // re-initiate the other way or grip normally.
    else if (Math.abs(beta) < .028 || Math.abs(this.speed)
        < (input.handbrake && input.throttle > 0
            && this.steer * this.driftDir > .3 ? 1.2 : 3)) // w41 donut latch to crawl
      this.driftDir = 0;
    this.syncLegacy();

    let lean = 0;
    if (s.lean) {
      // Drive21: cycle leans more+slower, scooter quicker+less
      const kmhNow2 = Math.abs(this.speed) * 3.6;
      let leanTarget = Math.atan2(fyBody, 9.81) * (s.leanGain ?? 1)
        + (this.steer - this.steerPrev) / Math.max(dt, 1e-4) * .06;
      if (this.id === 'cycle')
        leanTarget += .06 * Math.sin(this.simT * 2.2)
          * smooth01(8, 3, kmhNow2) * this.steer
          + this.wobble * .05 * Math.sin(this.simT * 9);
      leanTarget = clamp(leanTarget, -(s.leanMax ?? .6), s.leanMax ?? .6);
      this.leanState += (leanTarget - this.leanState)
        * (1 - Math.exp(-dt / (s.leanTau ?? .04)));
      lean = this.leanState;
    }
    this.steerPrev = this.steer;
    // Drive67 lane08 speedometer honesty: ground speed, not the
    // longitudinal component. In a 30deg drift the old readout
    // under-read true velocity by 15% (indicated 140 = travelling
    // 162) while chase FOV/pullback already keyed on velMag — the
    // number disagreed with the feel exactly when sliding. Straight
    // line (vy~0) is bit-identical, so accel/top-speed traces hold.
    const kmh = Math.hypot(this.speed, this.vy) * 3.6;
    return {
      yawDeg: (this.yawRate + this.kickVel) * 180 / Math.PI,
      kmh, // Drive91 latG honesty: actual body ay (vyDot+vx*yawRate),
      // not tyre force fyBody — below ~19kmh wDyn blends vy, so
      // fyBody read 0.70g @13kmh full lock vs v^2/R 0.24g (2.9x).
      // >=20kmh steady vyDot~0 so readout == v^2/R as before;
      // physics/ayPrev load transfer untouched.
      latG: (vyDot + vx * this.yawRate) / 9.81, lean,
      wheelDeg: this.steerAngleDeg, // true wheel angle, no 1.6x lie
      wheelDegL: ackermannDeg(s, this.steerAngleDeg).left,
      wheelDegR: ackermannDeg(s, this.steerAngleDeg).right,
      gear: this.gear, rpm: this.rpm,
      rpmFrac: s.redline > 1 ? clamp(
        (this.rpm - s.idleRpm) / (s.redline - s.idleRpm), 0, 1) : 0,
      shifting, accel: dt > 0 ? (this.speed - prevSpeed) / dt : 0,
      slipAngleDeg: this.slipAngle, lateralSlip: this.vy,
      yawRate: this.yawRate, velAngle: this.velAngle,
      wheelSlip: [...this.wheelSlip], steerDeg: this.steerAngleDeg,
      brakePedal: this.brakePedal, absPulse: this.absPulse,
      kickDeg: this.kickDelta * 180 / Math.PI,
      alignDeg: this.alignDelta * 180 / Math.PI,
      escScrub,
      burnout: this.burnout, limiter: this.limiterOn, // Drive69 lane09
      wheelSpin: this.burnout * { pickup: 13, truck: 13, auto: 11, // Drive65 laneC truck 10->13m/s surface speed (marks/smoke/wheel visual read it)
        scooter: 12, tractor: 7, cycle: 0,
        sedan: 12, lorry: 11.5, bike: 14, bus: 10, ptruck: 11, thar: 13, rpickup: 13, willys: 13, ttruck: 11 }[this.id], // Drive59 w07; Drive69 lorry spin 9->11.5
      ...(PHYSICS_V2 ? { kappa: [...this.wheelKappa],
        omega: [...this.wheelOmega], fxWheel: [...this.wheelFx],
        fzNorm: [...this.wheelFzNorm], physicsV2: true } : {}),
    };
  }
}
