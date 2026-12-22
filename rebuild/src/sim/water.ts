// Drive28 B24 (Lead L4 §W4.3): per-tyre submersion, hydrodynamic drag,
// buoyancy, mud sinkage/suction, belly grounding. Pure model, no DOM,
// no world imports: the caller feeds per-tyre samples.
//
// Drive32 w10: sinkage is now PER-TYRE state, not one scalar from
// mean mud/slip. Before: one rear tyre in johad clay (mud .25, full
// spin, other three firm) sank 2mm in 4s — mudMean/slipMean diluted
// it 4x and slip^3 diluted it again — so a corner could never bog,
// list was faked from water-depth difference (bed slope the
// suspension already follows) and never consumed, and the firm
// driven tyre pulled at full cap (locked-diff fantasy). Now:
// - each tyre digs/creeps/dwells/relieves on its OWN mud + slip +
//   ground pressure (tractor front narrow/small vs rear wide/big);
// - extraction suction is per-tyre, summed; the asymmetric part is
//   a real yaw moment toward the sunk side (yawAccel);
// - a sunk tyre's mu collapses (gripScale, mud shear failure) and
//   its load unloads as the belly takes weight on that corner,
//   while firm corners keep load and grip to pull with;
// - open-diff limit (driveScale): driven-axle torque is capped by
//   the weaker rear patch, blended by per-class diff lock (tractor
//   lock pedal ~.8, truck .55, pickup LSD .3, auto open .25,
//   cycle/scooter single driven wheel = 1). One rear in clay +
//   one on firm now genuinely sticks a pickup; rocking frees it.
// - list/pitch/heave from real per-tyre sinkage (body pose inputs).
// Uniform samples (all four equal) reproduce the Drive28/29 scalar
// model exactly: every aggregate is a mean/effective value that
// collapses to the old number when the tyres agree, so the ford/
// canal/johad outcome matrix and escape harness are unchanged.
//
// INTEGRATION (main.ts stepWaterStall):
//   out.loadScale[i]  -> setWheelLoads multiplier (buoyancy+belly)
//   out.gripScale[i]  -> updateSurface grip multiplier per tyre
//   out.driveScale    -> Vehicle.extDriveScale (open-diff cap)
//   out.yawAccel      -> Vehicle.extYawAccel (sunk-side pull)
//   drag+suction      -> velocity bleed, never through zero vs intent
//   latDragAccel      -> vy bleed, never through zero
//   sinkHeave/listRad/pitchRad -> body pose (heave-, roll+, pitch+)
//   intakeDepth/bogged/bellyK/sinkage(mean) -> StallMachine inputs;
//   stall relief writes model.sinkage (setter rescales per-tyre
//   state proportionally, deepest corner keeps its share).
import { SPECS, type VehicleId } from './vehicles.ts';
import { MASS } from './collision.ts';

export interface TyreSample { water: number; mud: number } // metres at patch
export interface WaterInput {
  vx: number; vy?: number;           // body-frame m/s (+fwd, +left)
  drive: number;                     // signed drive intent -1..1
  steer?: number;                    // -1..1
  wheelLongSlip: readonly number[];  // FL FR RL RR, Vehicle.wheelLongSlip
  samples: readonly TyreSample[];    // FL FR RL RR
}
export interface WaterOut {
  subDepth: number[];      // water depth at each patch, m
  subFrac: number[];       // submerged fraction of tyre diameter 0..1
  sinkTyre: number[];      // per-tyre sinkage state, m (FL FR RL RR)
  gripScale: number[];     // per-tyre mu multiplier (sunk = shear fail)
  loadScale: number[];     // multiply into setWheelLoads (1 = dry)
  dragAccel: number;       // hydrodynamic, signed m/s^2 opposing vx
  latDragAccel: number;    // signed m/s^2 opposing vy
  suctionAccel: number;    // mud/belly extraction resistance, signed
  suctionTyre: number[];   // per-tyre extraction mag, m/s^2 at patch
  driveScale: number;      // open-diff driven-axle cap 0..1 (1 = dry)
  yawAccel: number;        // rad/s^2 toward sunk/draggy side (+ = left)
  sinkage: number;         // mean sinkage, m (stall/legacy scalar)
  sinkHeave: number;       // body drop = mean sinkage, m
  bellyK: number;          // 0 clear .. 1 belly grounded
  bogged: boolean;         // deep sinkage at crawl: skill-escape zone
  buoyFrac: number;        // fraction of weight carried by buoyancy
  bowRise: number;         // bow-wave depth rise at the nose, m
  intakeDepth: number;     // front depth + bow + front sinkage (stall)
  listRad: number; pitchRad: number; // pose: roll/pitch to ADD (rad)
  spray: number[];         // per-tyre spray intensity 0..1 (W4.6)
}

/** L4 §2 wading spec. width/fill = hull geometry: open tractor/
 *  cycle displace almost nothing, sealed pickup most. diffLock =
 *  how much of the open-diff cap the driveline defeats (lock pedal /
 *  LSD); cycle/scooter drive one wheel, so no diff to limit. */
export const WADE: Record<VehicleId, { clearance: number; intake: number;
  width: number; tyreW: number; fill: number; diffLock: number }> = {
  cycle:   { clearance: .28, intake: .30, width: .35, tyreW: .06, fill: .05, diffLock: 1 },
  scooter: { clearance: .12, intake: .35, width: .48, tyreW: .10, fill: .12, diffLock: 1 },
  auto:    { clearance: .15, intake: .45, width: 1.30, tyreW: .14, fill: .15, diffLock: .25 },
  pickup:  { clearance: .24, intake: .65, width: 1.90, tyreW: .26, fill: .32, diffLock: .30 },
  tractor: { clearance: .40, intake: .95, width: 1.95, tyreW: .34, fill: .16, diffLock: .80 },
  truck:   { clearance: .28, intake: .80, width: 2.15, tyreW: .28, fill: .30, diffLock: .55 },
};
const clamp = (v: number, a: number, b: number) =>
  Math.max(a, Math.min(b, isFinite(v) ? v : 0));
const smooth01 = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t);
};

export class WaterModel {
  private sink = [0, 0, 0, 0]; // per-tyre sinkage FL FR RL RR, m
  private flood = 0;        // cabin flooding 0..1 kills buoyancy slowly
  private driveSign = 0; private steerPrev = 0; private rockCool = 0;
  private rockSuppress = 0;
  // Drive37: silt seal state 0..1. Rocking breaks the seal; it
  // stays broken while the driver keeps working (drive intent or
  // rolling) and only re-sets during a stopped, no-drive dwell.
  // Was a 1.2s rockSuppress timer: seal re-formed mid-extraction
  // at crawl, suction returned to full, and pickup/tractor/truck
  // sat immobile facing the bank (Drive36 QUEUE pin).
  private sealBroken = 0;
  readonly id: VehicleId; readonly clearance: number;
  constructor(id: VehicleId, clearance = WADE[id].clearance) {
    this.id = id; this.clearance = clearance;
  }
  /** Mean sinkage (stall scalar). Setter = stall relief channel:
   *  rescales every tyre proportionally so the deepest corner
   *  keeps its share instead of relief flattening the list. */
  get sinkage() { return (this.sink[0] + this.sink[1]
    + this.sink[2] + this.sink[3]) / 4; }
  set sinkage(v: number) {
    const m = this.sinkage, t = clamp(v, 0, .35);
    if (m > 1e-9) { const k = t / m;
      for (let i = 0; i < 4; i++) this.sink[i] *= k; }
    else for (let i = 0; i < 4; i++) this.sink[i] = t;
  }
  reset() { this.sink = [0, 0, 0, 0]; this.flood = 0; this.driveSign = 0;
    this.sealBroken = 0; this.rockSuppress = 0; this.rockCool = 0; }

  step(dtIn: number, inp: WaterInput): WaterOut {
    const dt = clamp(dtIn, 0, .05), s = SPECS[this.id], w = WADE[this.id];
    const vx = clamp(inp.vx, -30, 60), vy = clamp(inp.vy ?? 0, -20, 20);
    const drive = clamp(inp.drive, -1, 1), steer = clamp(inp.steer ?? 0, -1, 1);
    const depth = [0, 1, 2, 3].map(i => clamp(inp.samples[i]?.water ?? 0, 0, 3));
    const mud = [0, 1, 2, 3].map(i => clamp(inp.samples[i]?.mud ?? 0, 0, 1));
    const slip = [0, 1, 2, 3].map(i => clamp(inp.wheelLongSlip[i] ?? 0, 0, 2));
    const mean = (a: number[]) => (a[0] + a[1] + a[2] + a[3]) / 4;
    const dMean = mean(depth);
    const rF = s.wheelRF ?? s.wheelR, radii = [rF, rF, s.wheelR, s.wheelR];
    const subFrac = depth.map((d, i) => clamp(d / (2 * radii[i]), 0, 1));

    // --- Per-tyre sinkage state ------------------------------------
    // Cap from the soft layer under THAT tyre: ford gravel .03
    // barely sinks, canal silt .12 swallows a scooter's clearance,
    // johad clay .25 bellies everything but a tractor. A firm tyre
    // never sinks and sheds its rut fast (climbed out = left behind).
    const massK = clamp(900 / MASS[this.id], .35, 1.9);
    const sinkMax = mud.map(m =>
      Math.min(m * 1.9, this.clearance * 1.2, .30));
    const mudK = mud.map(m => clamp(m / .12, 0, 1.8)); // canal silt = 1
    // Ground pressure per tyre: width scales with radius (tractor
    // front is narrow/small and cuts in; the wide rear floats).
    const pressK = radii.map(r => clamp(
      MASS[this.id] / (4 * w.tyreW * Math.pow(r / s.wheelR, .7) * 2 * r)
        / 1100, .8, 1.6));
    // Rocking is a whole-vehicle driver action; relief lands only
    // on tyres actually in mud (firm corners have nothing to free).
    const sign = Math.abs(drive) > .25 ? Math.sign(drive) : 0;
    this.rockCool = Math.max(0, this.rockCool - dt);
    this.rockSuppress = Math.max(0, this.rockSuppress - dt);
    const rocking = sign !== 0 && this.driveSign !== 0
      && sign !== this.driveSign && Math.abs(vx) < 1.4
      && this.rockCool === 0;
    if (rocking) { this.rockCool = .45; this.rockSuppress = 1.2;
      this.sealBroken = 1; }
    // Seal re-sets only in a stopped dwell with no drive intent
    // (tau ~6s); working the gaadi keeps the silt broken up.
    if (Math.abs(vx) < .25 && Math.abs(drive) < .15)
      this.sealBroken *= Math.exp(-dt / 6);
    if (sign !== 0) this.driveSign = sign;
    const wiggle = dt > 0 ? Math.abs(steer - this.steerPrev) / dt : 0;
    // Drive36 w02 canal recovery: silt band factor. 1 in canal silt
    // (.12) / inner bank (.08), 0 at ford gravel (.03) and johad
    // clay (.25). Silt resistance was priced four times (surface
    // grip .45 x full clay grip-collapse x buoyancy/belly unload x
    // Coulomb suction) while dig outran rocking relief, so the
    // contract-escapable classes (pickup band, tractor, truck)
    // were immobile at canal centre. All three fixes below are
    // siltK-gated: ford and deep clay are bit-identical.
    // Integrator fix-forward (measured): ungated silt relief let
    // cycle/scooter/auto crawl out too (canal crawl spread FAIL),
    // while heavy classes still could not extract. Gate relief by
    // massK (heavy footprint classes pickup/tractor/truck = 1,
    // light drowned classes = 0) and take w02 fallback ladder
    // (a) seal .55->.70 (b) grip factor .65->.80.
    const heavyK = clamp((1.05 - massK) / .55, 0, 1);
    const siltK = mud.map(m =>
      smooth01(.05, .09, m) * smooth01(.20, .14, m) * heavyK);
    for (let i = 0; i < 4; i++) {
      if (sinkMax[i] <= .002) { this.sink[i] *= Math.exp(-dt * 2); continue; }
      const head = 1 - this.sink[i] / sinkMax[i];
      // Digging is cubic in THIS tyre's slip: the spinning driven
      // wheel excavates its own hole; its firm partner does not.
      // Drive36 w02: excavation saturates past ~120% slip (was
      // slip^3 to 8x at slip 2, re-digging ~6.8cm per rock
      // half-cycle vs ~4.4cm relief) and silt digs slower than
      // clay, so rocking relief can finally get ahead in silt.
      const dig = .13 * Math.min(slip[i], 1.2) ** 3
        * (1 - .85 * siltK[i]) * Math.abs(drive) * mudK[i]
        * clamp(massK, .5, 1.4) * head;
      // Pressure creep in deep mud at crawl (canal silt/johad clay,
      // not ford gravel): even rolling slowly, weight sinks it.
      const creep = .011 * (1 - .7 * siltK[i]) * pressK[i] * mudK[i] * smooth01(.06, .12, mud[i])
        * clamp(1 - Math.abs(vx) / 2, 0, 1)
        * (this.rockSuppress > 0 ? 0 : 1) * head;
      // Stopped dwell: parked weight squeezes water out, suction
      // sets. Only when truly stopped, not while trying to drive.
      const dwell = Math.abs(vx) < .25 && Math.abs(drive) < .15
        ? .045 * pressK[i] * Math.sqrt(mudK[i]) * head : 0;
      this.sink[i] += (dig + creep + dwell) * dt;
      if (rocking) this.sink[i] *= .74 - .25 * siltK[i]; // silt-heavy rocking frees more
      // Steering wiggle breaks front suction sideways (rear gets
      // half through the body); rolling at low slip climbs the
      // rut wall back out — per tyre, so a rolling firm side
      // does not levitate the buried corner.
      if (wiggle > 1.6 && slip[i] < .5)
        this.sink[i] *= Math.exp(-dt * .55 * (i < 2 ? 1 : .5));
      if (Math.abs(vx) > .45 && slip[i] < .38)
        this.sink[i] *= Math.exp(-dt * .5);
      this.sink[i] = clamp(this.sink[i], 0, sinkMax[i]);
    }
    this.steerPrev = steer;
    const sinkMean = mean(this.sink);
    const sinkPeak = Math.max(...this.sink);
    // Effective sink for belly/hull contact: rigid body tilts, so
    // one buried corner grounds the belly near it long before the
    // mean reaches clearance. Uniform: peak = mean = old scalar.
    const sinkEff = sinkMean + .5 * (sinkPeak - sinkMean);
    const bellyK = smooth01(this.clearance * .55, this.clearance, sinkEff);
    const bellyTyre = this.sink.map(v =>
      smooth01(this.clearance * .55, this.clearance, v));

    // --- Buoyancy + per-corner load --------------------------------
    const hullSub = clamp(dMean + sinkMean - this.clearance, 0, .6);
    this.flood = clamp(this.flood + (hullSub > .08 ? dt / 25 : -dt / 8), 0, 1);
    const hullLen = s.wheelbase + 1.3;
    const displaced = hullLen * w.width * hullSub * w.fill
      * (1 - .55 * this.flood); // m^3, rho=1000 kg/m^3
    const buoyFrac = clamp(displaced * 1000 / MASS[this.id], 0, .72);
    // Allocate by local depth so a nose-in entry unloads the front;
    // belly unload lands on the sunk corner(s) that grounded it,
    // firm corners keep their load (and their pull).
    const loadScale = depth.map((d, i) => {
      const share = dMean > .01 ? clamp(d / dMean, 0, 1.8) : 0;
      const bellyShare = sinkEff > .005
        ? clamp(this.sink[i] / sinkEff, 0, 1.6) : 1;
      return clamp((1 - buoyFrac * share)
        * (1 - .5 * bellyK * bellyShare), .15, 1);
    });

    // --- Per-tyre grip collapse (mud shear failure) -----------------
    // A tyre sunk toward clearance in soft mud shears the layer
    // instead of gripping it: mu falls to ~.3 of surface value.
    // Shallow ford sinkage barely bites; dry/firm = exactly 1.
    // Drive36 w02: full shear collapse is a clay phenomenon; it
    // saturated at canal silt (mud .12), stacking on surface grip
    // .45 + load unload + suction until pickup drive cap (~.47
    // m/s2) was under half its suction. Silt factor 1 -> .35;
    // ford (.25) and clay (1) unchanged.
    // Drive37 tread bite: once rocking has broken the silt seal,
    // a heavy class's tread/rut wall bites ABOVE the water
    // surface grip (.45) — that surface value already prices
    // silt, and stacking it with buoyancy unload + suction +
    // roll 1.4 left drive cap (~1.0 m/s2 pickup) under grade+
    // suction+roll at crawl, so no yaw-at-crawl was possible
    // (rKin = vx/wb*tan(delta) = 0 at vx=0). Bite is siltK +
    // seal gated: ford/clay/light classes bit-identical, and
    // gentle throttle from a dwell (seal intact) still bogs.
    const gripScale = this.sink.map((v, i) => clamp(
      (1 - .72 * smooth01(.02, this.clearance, v)
        * clamp(mud[i] / .12, 0, 1) * (1 - .80 * siltK[i]))
      * (1 + .80 * siltK[i] * this.sealBroken), .18, 1.75));

    // --- Open-diff driven-axle cap ----------------------------------
    // All classes drive the rear pair (cycle/scooter: one wheel,
    // duplicated patches). Torque through an open diff is capped
    // by the weaker patch: total = 2*min(cap) instead of sum(cap).
    // Cap proxy = grip x load at each rear patch; diffLock blends
    // back toward sum(cap). Equal patches (incl. dry) = exactly 1.
    const capR = [gripScale[2] * loadScale[2], gripScale[3] * loadScale[3]];
    const openK = capR[0] + capR[1] > 1e-6
      ? 2 * Math.min(capR[0], capR[1]) / (capR[0] + capR[1]) : 1;
    // Drive37 low-range: seal-broken silt lets the driver use
    // low-range/clutch-slip torque multiplication (patch cap in
    // vehicles still limits force). Truck 1st-gear demand at
    // part throttle was under bank grade alone; without this it
    // crept the final shoulder for ~25s. Dry/clay/ford: x1.
    const driveScale = clamp(w.diffLock + (1 - w.diffLock) * openK, 0, 1)
      * (1 + .35 * mean(siltK) * this.sealBroken);

    // --- Hydrodynamic drag ------------------------------------------
    const bowRise = .15 * (1 - Math.exp(-((vx / 4.2) ** 2)))
      * clamp(dMean / .3, 0, 1);
    const tyreArea = depth.map((d, i) =>
      w.tyreW * Math.min(d + bowRise * (i < 2 ? 1 : .4), 2 * radii[i]));
    const tyreAreaSum = tyreArea.reduce((a, b) => a + b, 0);
    const hullArea = w.width * clamp(hullSub + bowRise, 0, .75);
    const area = Math.max(hullArea, tyreAreaSum)
      + .3 * Math.min(hullArea, tyreAreaSum);
    const dragAccel = -.5 * 1000 * 1.05 * area * vx * Math.abs(vx)
      / MASS[this.id];
    const latDragAccel = -1.9 * mean(subFrac) * vy
      * clamp(Math.abs(vy) / 2, .25, 1);

    // --- Per-tyre mud suction / extraction resistance ----------------
    // Coulomb breakaway per patch: grows with that tyre's sinkage
    // and mud depth, its own belly term, plus mud bulldozing
    // (ploughing the soft layer, present before any sinkage).
    // Total = mean (uniform = old scalar formula verbatim).
    // Drive36 w02: silt suction is a seal — breakaway while
    // stopped and un-rocked, ~45% once rocking breaks it
    // (rockSuppress window) or the tyre is creeping (kinetic).
    // Static silt suction unchanged, so gentle throttle from a
    // dwell still bogs and skill is still required; clay suction
    // never breaks (johad stays tow-only); ford unchanged.
    const suctionTyre = this.sink.map((v, i) => {
      const breakK = 1 - .70 * siltK[i] * Math.max(
        this.sealBroken,
        clamp(this.rockSuppress / 1.2, 0, 1),
        smooth01(.10, .50, Math.abs(vx)));
      return clamp(
        ((13 * v * (.35 + .65 * Math.min(mudK[i], 1.4))
          + 1.15 * bellyTyre[i] * clamp(mud[i] / .1, 0, 1.6)) * massK
        + 1.6 * mud[i] * massK * smooth01(.02, .12, mud[i]))
        * breakK, 0, 4.5);
    });
    const suckMag = clamp(mean(suctionTyre), 0, 2.8);
    const resistDir = Math.abs(vx) > .08 ? Math.sign(vx)
      : Math.sign(drive);
    const gate = smooth01(0, .35, Math.abs(vx) + Math.abs(drive) * .5);
    const suctionAccel = -resistDir * suckMag * gate;

    // --- Yaw pull toward the sunk/draggy side ------------------------
    // Asymmetric longitudinal resistance at left/right patches is a
    // yaw moment: drag on the left pulls the nose left. Suction
    // (per patch, /4 each) + submerged-tyre drag share. Zero when
    // symmetric or track=0; fades at speed (steering compliance
    // absorbs it, same reasoning as vehicles asymK).
    let yawAccel = 0;
    if (s.track > .2) {
      const iz = (0.48 * s.wheelbase) ** 2;
      let moment = 0;
      for (let i = 0; i < 4; i++) {
        const leftOff = (i % 2 === 0 ? 1 : -1) * s.track / 2;
        const fSuck = -resistDir * suctionTyre[i] / 4 * gate;
        const fDrag = tyreAreaSum > 1e-6
          ? dragAccel * .5 * tyreArea[i] / tyreAreaSum : 0;
        moment += -leftOff * (fSuck + fDrag);
      }
      yawAccel = clamp(moment / iz, -.6, .6)
        * (1 - .55 * smooth01(8, 20, Math.abs(vx)));
    }

    // --- Attitude + bogged + feedback signals ------------------------
    // List/pitch from sinkage difference only: water-depth
    // difference is bed slope, which suspension already follows —
    // counting it here double-tilted the body. Signs are pose-add:
    // rotation.z + lifts the left side, rotation.x + drops nose.
    const track = Math.max(.4, s.track);
    const sinkL = (this.sink[0] + this.sink[2]) / 2;
    const sinkR = (this.sink[1] + this.sink[3]) / 2;
    const sinkF = (this.sink[0] + this.sink[1]) / 2;
    const sinkRear = (this.sink[2] + this.sink[3]) / 2;
    const listRad = s.track > .2
      ? -Math.atan((sinkL - sinkR) / track) * .85 : 0;
    const pitchRad = Math.atan((sinkF - sinkRear)
      / Math.max(.8, s.wheelbase)) * .85;
    // Bogged: effective sink deep vs its cap, OR the driven axle
    // buried (one rear corner counts — that is the stuck case),
    // OR belly grounded. Uniform collapses to the old criterion.
    const mudEff = mean(mud) + .5 * (Math.max(...mud) - mean(mud));
    const sinkMaxEff = Math.min(mudEff * 1.9, this.clearance * 1.2, .30);
    const rearCap = (sinkMax[2] + sinkMax[3]) / 2;
    const bogged = Math.abs(vx) < .35 && (
      (sinkMaxEff > .01 && sinkEff > .55 * sinkMaxEff)
      || (rearCap > .01 && sinkRear > .55 * rearCap)
      || bellyK > .5);
    return {
      subDepth: depth, subFrac, sinkTyre: [...this.sink],
      gripScale, loadScale, dragAccel, latDragAccel,
      suctionAccel, suctionTyre, driveScale, yawAccel,
      sinkage: sinkMean, sinkHeave: sinkMean, bellyK, bogged,
      buoyFrac, bowRise,
      // Drive35 Gate0: bow wave DROPS the water at the intake
      // (trough behind the bow wave, stall.ts contract: depth +
      // sinkage - bowWaveLift; B25 double lift .08 at speed).
      // Was +bowRise: a pickup moving through the .65 canal
      // (intake .65) stalled mid-channel at 15 km/h entry even
      // though depth == intake is the skill-escapable band.
      // .55*bowRise ~= .03-.08 lift at wading speeds; stopped
      // bowRise=0, so stop-and-sink still drowns the intake.
      intakeDepth: Math.max(0, Math.max(depth[0], depth[1])
        + Math.max(this.sink[0], this.sink[1]) - .55 * bowRise),
      listRad, pitchRad,
      spray: subFrac.map((f, i) => clamp(
        f * Math.abs(vx) / 6 + slip[i] * this.sink[i] * 1.2, 0, 1)),
    };
  }
}
