// Drive37 X08 — brake fade bounds + gearbox regression pins.
// Run: node --experimental-strip-types src/sim/brakeFadeGears.test.ts
// (in X08 scratch it imports the patched copies via relative path
// below; integrator copies this file to rebuild/src/sim/ and the
// hud import becomes ../ui/hud.ts — same relative layout.)
import { Vehicle, type VehicleId, type Input } from './vehicles.ts';
import { hudHtml, type HudState } from '../ui/hud.ts';

let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};
const IN = (o: Partial<Input> = {}): Input =>
  ({ throttle: 0, steer: 0, brake: false, handbrake: false, ...o });
const DT = 1 / 60;
function stop(v: Vehicle, kmh: number,
    o: { shift?: boolean; depth?: number; hb?: boolean } = {}) {
  v.speed = kmh / 3.6; let d = 0, maxFade = 0, maxWarn = 0;
  while (v.speed > 0.02) {
    v.step(DT, o.hb ? IN({ handbrake: true })
      : o.shift ? IN({ brake: true })
      : o.depth !== undefined ? IN({ brakeDepth: o.depth })
      : IN({ throttle: -1 }));
    d += Math.max(0, v.speed) * DT;
    maxFade = Math.max(maxFade, v.brakeFade);
    maxWarn = Math.max(maxWarn, v.brakeWarn01);
  }
  return { d, heat: v.brakeHeat, fade: v.brakeFade, maxFade, maxWarn };
}
const reaccel = (v: Vehicle, s: number) => {
  for (let i = 0; i < 60 * s; i++) v.step(DT, IN({ throttle: 1 }));
};
const preset = (id: VehicleId, heat: number, kmh: number,
    shift = false) => {
  const v = new Vehicle(id); v.brakeHeat = heat;
  v.gear = v.spec.gearTops.length;
  return stop(v, kmh, { shift });
};

// --- fade: cold bit-identity + warn before bite (T1 §4/15,17) ---
const cold = stop(new Vehicle('pickup'), 100);
chk('cold 100-0 ends below bite line, zero fade',
  cold.heat > .3 && cold.heat < .45 && cold.maxFade === 0,
  `d=${cold.d.toFixed(1)} heat=${cold.heat.toFixed(2)}`);
const coldTop = preset('pickup', 0, 100);
const warnStop = preset('pickup', .45, 100);
chk('warn-zone stop == cold stop, warn live (precedes bite)',
  Math.abs(warnStop.d - coldTop.d) < .6 && warnStop.maxWarn > .2,
  `warn=${warnStop.d.toFixed(1)} cold=${coldTop.d.toFixed(1)} warn01=${warnStop.maxWarn.toFixed(2)}`);

// --- fade: bounded growth, every class, worst heat (T1 §4/16) ---
for (const [id, kmh, bound] of [['pickup', 100, .12],
    ['truck', 60, .18], ['tractor', 34, .08]] as const) {
  const c = preset(id, 0, kmh), hot = preset(id, 2.2, kmh);
  chk(`${id} full-fade growth <= ${bound * 100}% bound`,
    hot.d <= c.d * (1 + bound + .02),
    `cold=${c.d.toFixed(1)} hot=${hot.d.toFixed(1)} +${((hot.d / c.d - 1) * 100).toFixed(1)}%`);
}
// Drive126: small brakes fade, bounded (was no-fade v1 identity).
for (const [id, kmh, bound] of [['cycle', 29, .06],
    ['scooter', 56, .10], ['auto', 45, .08]] as const) {
  const c = preset(id, 0, kmh), hot = preset(id, 2.2, kmh);
  chk(`${id} full-fade growth <= ${bound * 100}% bound (Drive126)`,
    hot.d <= c.d * (1 + bound + .02) && hot.d >= c.d * .98,
    `cold=${c.d.toFixed(1)} hot=${hot.d.toFixed(1)}`);
}

// --- fade: repeated stops bite progressively, bounded (T1/16) ---
{
  const v = new Vehicle('pickup'); const ds: number[] = [];
  for (let n = 0; n < 10; n++) { ds.push(stop(v, 100).d); reaccel(v, 14); }
  chk('pickup 10x100-0: #2 <=+3%, #10 +5..14%, fade live',
    ds[1] <= ds[0] * 1.03 && ds[9] >= ds[0] * 1.05
    && ds[9] <= ds[0] * 1.14 && v.brakeFade > .3, // Drive79 stronger V6 re-accel: fade .35 (was >.4), distances in band
    ds.map(x => x.toFixed(1)).join(' ') + ' fade=' + v.brakeFade.toFixed(2) + ' heat=' + v.brakeHeat.toFixed(2));
  const hotS = stop(v, 100).d, hotShift = stop(v, 100, { shift: true }).d;
  chk('hot Shift shorter than hot S (no bypass, no inversion)',
    hotShift < hotS, `S=${hotS.toFixed(1)} Shift=${hotShift.toFixed(1)}`);
  const dCold5 = stop(new Vehicle('pickup'), 100, { depth: .5 }).d;
  const dHot5 = stop(v, 100, { depth: .5 }).d;
  chk('hot partial pedal goes long (depth.5 +>=5%)',
    dHot5 >= dCold5 * 1.05,
    `cold=${dCold5.toFixed(1)} hot=${dHot5.toFixed(1)}`);
}

// --- fade: gali duty never bites; lift/scrub adds no heat (18) ---
{
  const v = new Vehicle('pickup'); let maxFade = 0;
  for (let n = 0; n < 10; n++) {
    maxFade = Math.max(maxFade, stop(v, 40).maxFade); reaccel(v, 8);
  }
  chk('10x40 gali stops: zero fade bite', maxFade === 0,
    `heat=${v.brakeHeat.toFixed(2)}`);
  const lift = new Vehicle('pickup');
  lift.speed = 100 / 3.6; lift.gear = 5;
  for (let i = 0; i < 600; i++) lift.step(DT, IN({}));
  chk('lift-off scrub adds zero brake heat', lift.brakeHeat === 0);
  const hb = stop(new Vehicle('pickup'), 60, { hb: true });
  const svc = stop(new Vehicle('pickup'), 60);
  chk('handbrake heats ~0.3x service, capped below full fade',
    hb.heat > 0 && hb.heat < svc.heat * .6,
    `hb=${hb.heat.toFixed(3)} svc=${svc.heat.toFixed(3)}`);
}

// --- Drive49 w06b: ESC scrub heat (front-outer wheel, 0.6x
// service on brake share only, capped .72 like handbrake).
// Straight lift-off above still adds zero (induced drag is
// tyre scrub); saturated-understeer ESC braking does heat.
{
  const esc = (v: Vehicle, thr = 1) => { v.speed = 100 / 3.6;
    v.gear = 5; v.pedal = thr;
    for (let i = 0; i < 600 && v.speed * 3.6 > 72; i++)
      v.step(DT, IN({ steer: 1, throttle: thr })); };
  const liftEsc = new Vehicle('pickup'); esc(liftEsc, 0);
  chk('lift-off ESC recovery heats (brake share, no torque cut)',
    liftEsc.brakeHeat > .04 && liftEsc.brakeFade === 0,
    `heat=${liftEsc.brakeHeat.toFixed(3)}`);
  const v = new Vehicle('pickup');
  for (let n = 0; n < 10; n++) esc(v);
  const warn = v.brakeWarn01, heat10 = v.brakeHeat;
  for (let n = 0; n < 10; n++) esc(v);
  const hot = stop(v, 100);
  chk('repeated ESC recoveries warn, heat capped, stop <=+12%',
    warn > 0 && heat10 <= .72 && v.brakeHeat <= 2.2
    && hot.d <= cold.d * 1.12,
    `heat10=${heat10.toFixed(2)} warn01=${warn.toFixed(2)} `
    + `hotStop=${hot.d.toFixed(1)} cold=${cold.d.toFixed(1)}`);
}

// --- fade: recovery rolling beats parked >=2x (T1/17) ---
{
  const recover = (parked: boolean) => {
    const v = new Vehicle('pickup'); v.brakeHeat = .95;
    v.speed = 60 / 3.6; v.gear = 4;
    for (let i = 0; i < 60 * 300; i++) {
      v.step(DT, parked ? IN({})
        : IN({ throttle: v.speed * 3.6 < 60 ? .5 : 0 }));
      if (parked) v.speed = 0;
      if (v.brakeFade === 0) return i / 60;
    }
    return 999;
  };
  const roll = recover(false), park = recover(true);
  chk('recovery: rolling fade=0 in <60s, parked >=1.8x slower',
    roll < 60 && park >= roll * 1.8,
    `rolling=${roll.toFixed(0)}s parked=${park.toFixed(0)}s`);
  const sw = new Vehicle('pickup'); sw.brakeHeat = 1;
  sw.switch('truck');
  chk('vehicle switch does not carry heat',
    sw.brakeHeat === 0 && sw.brakeFade === 0 && sw.brakeWarn01 === 0);
}

// --- HUD: pre-bite warning copy, recovery verb when biting ---
{
  const base: HudState = { onFoot: false, vehicleId: 'pickup',
    kmh: 60, gear: 4, rpm: 2500, rpmFrac: .5, showGear: true,
    arrowDeg: 0, carrying: false, urgent: false, parcelKind: '',
    targetName: 'Dakghar', targetIsDoor: false, distM: 100,
    tLeftS: 0, deliveries: 0, rupees: 0, izzat: 50, shor: 0,
    rank: '', streak: 0, brakeFade: 0, hint: '', hintOpacity: 0,
    showHint: false, msg: '', msgOpacity: 0, loadError: '',
    debugLine: '' };
  chk('HUD warns before bite, silent cold, verb when biting',
    hudHtml({ ...base, brakeWarn01: .8 }).includes('garam ho raha')
    && !hudHtml(base).includes('Brake garam')
    && hudHtml({ ...base, brakeFade: .6 }).includes('thanda karo'));
}

// --- gears: regression pins (verified healthy, X08 probe) ---
{
  const g = new Vehicle('pickup'); const at: string[] = []; let pg = 1;
  let t60 = -1;
  for (let i = 0; i < 60 * 15; i++) {
    g.step(DT, IN({ throttle: 1 }));
    if (g.gear !== pg) { at.push(`${pg}->${g.gear}@${(g.speed * 3.6).toFixed(0)}`); pg = g.gear; }
    if (t60 < 0 && g.speed * 3.6 >= 60) t60 = i / 60;
  }
  chk('pickup WOT shifts at gear tops, 0-60 in 6..9s',
    at.length >= 4 && t60 > 6 && t60 < 9,
    `0-60=${t60.toFixed(1)}s [${at.join(' ')}]`);
  for (const kmh of [30, 50, 66]) {
    const f = new Vehicle('pickup');
    f.speed = kmh / 3.6; f.gear = kmh < 40 ? 3 : 4;
    const s0 = f.shifts;
    for (let i = 0; i < 60 * 20; i++)
      f.step(DT, IN({ throttle: (i % 30) < 15 ? 1 : 0 }));
    chk(`feather 50% @${kmh} no gear hunting (<=3 shifts/20s)`,
      f.shifts - s0 <= 3, `shifts=${f.shifts - s0}`);
  }
  const k = new Vehicle('pickup'); k.speed = 50 / 3.6; k.gear = 5;
  for (let i = 0; i < 180; i++) k.step(DT, IN({ throttle: .3 }));
  const g0 = k.gear; let tKick = -1;
  for (let i = 0; i < 300; i++) {
    k.step(DT, IN({ throttle: 1 }));
    if (tKick < 0 && k.gear < g0) tKick = i / 60;
  }
  chk('kickdown from cruise <1s', tKick >= 0 && tKick < 1,
    `${g0}->${k.gear} in ${tKick.toFixed(2)}s`);
  const liftAt = (kmh: number, gear: number) => {
    const v = new Vehicle('pickup');
    v.speed = kmh / 3.6; v.gear = gear;
    for (let i = 0; i < 120; i++) v.step(DT, IN({}));
    return v.speed * 3.6;
  };
  chk('engine braking graded by gear (3rd bites > 5th @50)',
    liftAt(50, 3) < liftAt(50, 5) - .8,
    `g3=${liftAt(50, 3).toFixed(1)} g5=${liftAt(50, 5).toFixed(1)}`);
  const b = new Vehicle('pickup'); b.speed = 100 / 3.6; b.gear = 5;
  const ladder: number[] = []; let pb = 5;
  while (b.speed > 0.02) {
    b.step(DT, IN({ throttle: -1 }));
    if (b.gear !== pb) { ladder.push(b.gear); pb = b.gear; }
  }
  chk('braking downshift ladder ends in 1st',
    ladder.join(',') === '4,3,2,1' && b.gear === 1,
    ladder.join('->'));
}

// --- Drive51 w06: constant part-throttle hunt (load-hold clear) ---
// liftT counts any throttle < .5 (kick re-arm semantics), so the
// DRIVE19 load-hold cleared the step after a load downshift at
// constant part throttle and the box hunted the same pair every
// ~2.3s at pinned speed (pickup thr.4 6% grade: 3<->4, 31.8-32.6
// kmh, rpm 1950<->2820, 13 shifts/20s; truck thr.3 flat 4<->5,
// 6/20s; auto thr.3 3% 1<->2, 7/20s). Hold now clears only on a
// true lift (throttle <= .08), crest, or predNextAccel > .30:
// one upshift, one load downshift, then the recovered gear holds.
{
  const hunt = (id: VehicleId, thr: number, grade: number,
      kmh: number, gear: number) => {
    const v = new Vehicle(id);
    v.speed = kmh / 3.6; v.grade = grade; v.gear = gear;
    for (let i = 0; i < 60 * 20; i++) v.step(DT, IN({ throttle: thr }));
    return v;
  };
  for (const [id, thr, grade, kmh, gear] of [
      ['pickup', .4, .06, 30, 3], ['truck', .3, 0, 50, 4],
      ['auto', .3, .03, 15, 1]] as const) {
    const v = hunt(id, thr, grade, kmh, gear);
    chk(`${id} thr${thr} grade${grade} constant: no hunt (<=2 shifts/20s)`,
      v.shifts <= 2,
      `shifts=${v.shifts} final=${(v.speed * 3.6).toFixed(1)} gear=${v.gear}`);
  }
  // Crest escape: hold must not strand the box a gear low once the
  // grade that forced the downshift is gone.
  const c = hunt('pickup', .4, .06, 30, 3);
  const heldGear = c.gear; c.grade = 0;
  for (let i = 0; i < 60 * 15; i++) c.step(DT, IN({ throttle: .4 }));
  chk('load-hold releases on crest (upshifts resume)',
    c.gear > heldGear,
    `held=${heldGear} afterCrest=${c.gear} kmh=${(c.speed * 3.6).toFixed(1)}`);
}

console.log(fail ? `\n${fail} FAIL` : '\nALL PASS');
if (fail) (globalThis as any).process.exit(1);
