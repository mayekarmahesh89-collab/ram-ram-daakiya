// Drive32 v04 exhaust smoke model (pure, DOM-free).
// Audit finding: the tractor had NO visual exhaust at all — the
// dust pool only ever emitted tyre smoke/dust/spray, so a diesel
// lugging up a bank at full throttle looked identical to idle.
// Audio exhaust noise likewise rode throttle only (grade/lug/tow
// load invisible) and the tractor got petrol lift-off crackle.
// This model is the single source both consume: rate = puff
// emission 0..1, dark = soot 0..1 (0 pale haze, 1 black diesel
// smoke). Diesel truth encoded: idle = faint haze, smoke is a
// LOAD event (throttle x grade/lug/low-rpm torque backup),
// lift-off clears it (no overrun smoke), a shift dips it.
export interface ExhaustIn {
  throttle: number;   // -1..1 pedal (reverse counts as load)
  rpmFrac: number;    // 0 idle .. 1 redline
  grade: number;      // rise/run along heading (+ uphill)
  gear: number;       // 1-based
  shifting?: boolean;
  loadKg?: number;    // cargo mass (tow/parcel load smokes too)
}
export interface ExhaustOut { rate: number; dark: number }
const clamp01 = (x: number) => Math.max(0, Math.min(1, isFinite(x) ? x : 0));
const smooth01 = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t);
};
// Per-vehicle soot identity: open-stack diesel tractor smokes
// most, truck diesel next, petrol pickup/auto/scooter barely,
// cycle none. [idleRate, maxRate, maxDark]
const SOOT: Record<string, [number, number, number]> = {
  tractor: [.14, 1, 1], truck: [.10, .8, .85], auto: [.06, .45, .5],
  pickup: [.04, .3, .35], scooter: [.05, .4, .45], cycle: [0, 0, 0],
  sedan: [.04, .28, .32], lorry: [.09, .75, .8], bike: [.05, .42, .45],
  bus: [.11, .85, .88], ptruck: [.10, .82, .86], thar: [.05, .38, .42], rpickup: [.05, .36, .40],
  willys: [.06, .45, .48], ttruck: [.11, .85, .88],
};
export function exhaustSmoke(id: string, inp: ExhaustIn): ExhaustOut {
  const [idle, maxRate, maxDark] = SOOT[id] ?? SOOT.pickup;
  if (maxRate === 0) return { rate: 0, dark: 0 };
  const thr = clamp01(Math.abs(inp.throttle));
  const rpm = clamp01(inp.rpmFrac);
  // Load: pedal is necessary but not sufficient — the same full
  // pedal flat at cruise is clean, lugging uphill in a low gear
  // at falling rpm is black. Grade only counts against the
  // direction of travel demand (reverse up a bank: grade < 0
  // with throttle < 0 is the same lug).
  const gradeLoad = smooth01(.02, .15,
    inp.throttle < 0 ? -inp.grade : inp.grade);
  const lug = thr * (1 - rpm) * (inp.gear <= 2 ? 1 : .55);
  const cargo = clamp01((inp.loadKg ?? 0) / 400) * .35;
  const load = clamp01(thr * (.45 + .55 * gradeLoad) + lug * .55
    + cargo * thr);
  const rate = clamp01(idle + (maxRate - idle) * load
    * (.78 + .22 * rpm)) * (inp.shifting ? .45 : 1); // lug puffs dense at low rpm
  const dark = clamp01(maxDark * (.12 + .88 * load * load)
    * (inp.shifting ? .6 : 1));
  return { rate, dark };
}
/** Tractor vertical-stack tip, vehicle-local (forward +Z, left
 *  +X): measured off tractor.glb body_hull top vertices
 *  (-.31, 2.45, -.59) under the model's rotY=PI nose flip. */
export const TRACTOR_STACK: [number, number, number] = [.31, 2.45, .59];
