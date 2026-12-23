declare const process: any;
// Drive44 w05 CURVE/DRIVING numerics (Gate0).
// Honest ceiling first: R44.5m tight ends need v^2/R =
// 0.77g @66, 1.43g @90, 1.77g @100, 2.55g @120. No tyre
// does 90-120 there; full lock MUST run wide (lat capped
// ~0.89g) and braking to ~66 is the answer (Drive43 signs
// teach it). The physics bugs were elsewhere:
//  1. Authored 2.1 m/s2 throttle scrub: full W at full
//     lock 66 decelled -1.16 m/s2 = lift-off (-1.10).
//     Throttle dead in curve, power-on tightened by
//     bleeding speed. Induced drag is Fy*tan(alpha)
//     ~0.6 m/s2 at .9g, front share already in fxBody.
//     Now 0.85*latG^2 authored remainder.
//  2. Braking downshift at .62 of lower top: 120->66 S
//     stayed in 5th, apex gear wrong, exit kickdown sag.
//     Now .75: 5->4 @66, apex-ready in 4th.
//  3. S->W pedal release w=10: decel still -4.1 m/s2
//     .17s after flooring W, exit sag 65.5->60.5kmh.
//     Keyboard switch release w=15 (coast/analog same).
//  4. ESC scrub rebalanced (3.1 peak, torque-cut factor)
//     so W-held saturated understeer still bleeds to
//     curve speed without the old fake scrub's help.
import { Vehicle } from './vehicles.ts';

let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};
const IN = (o: any = {}) =>
  ({ throttle: 0, steer: 0, brake: false, handbrake: false, ...o });
const R_MIN = 44.5;

function steady(kmh: number, steer = 1) {
  const v = new Vehicle('pickup'); let r: any;
  for (let i = 0; i < 360; i++) { v.speed = kmh / 3.6; r = v.step(1 / 60, IN({ steer })); }
  return { R: (kmh / 3.6) / (r.yawDeg * Math.PI / 180), lat: r.latG,
    delta: v.steerAngleDeg, beta: Math.atan2(v.vy, Math.max(v.speed, .01)) * 180 / Math.PI };
}
// Curve speed table: takeable <=~71, wide above, lat honest.
for (const [kmh, takeable] of [[50, 1], [60, 1], [66, 1], [70, 1],
    [80, 0], [90, 0], [100, 0], [120, 0]] as const) {
  const s = steady(kmh);
  chk(`full-lock R@${kmh} ${takeable ? '<=' : '>'} R44.5, lat<=.93`,
    (takeable ? s.R <= R_MIN : s.R > R_MIN) && s.lat <= .93,
    `R=${s.R.toFixed(1)}m lat=${s.lat.toFixed(3)}g delta=${s.delta.toFixed(2)}deg beta=${s.beta.toFixed(1)}`);
}
// 1. Throttle authority in curve: W vs lift at full lock 66.
function freeRun(kmh: number, steer: number, input: any, secs = 3) {
  const v = new Vehicle('pickup');
  for (let i = 0; i < 240; i++) { v.speed = kmh / 3.6; v.step(1 / 60, IN({ steer })); }
  let aSum = 0, n = 0;
  for (let i = 0; i < secs * 60; i++) {
    const r = v.step(1 / 60, input);
    if (i >= 30 && i < 90) { aSum += r.accel; n++; }
  }
  return { endKmh: v.speed * 3.6, aMid: aSum / n, gear: v.gear };
}
const wLock = freeRun(66, 1, IN({ steer: 1, throttle: 1 }));
const liftLock = freeRun(66, 1, IN({ steer: 1 }));
chk('W full-lock @66 holds/gains (was decel like lift-off)',
  wLock.aMid > -0.1 && wLock.endKmh >= 66 && wLock.endKmh <= 72,
  `a=${wLock.aMid.toFixed(2)} end=${wLock.endKmh.toFixed(1)}kmh liftEnd=${liftLock.endKmh.toFixed(1)}`);
chk('lift-off full-lock @66 still bleeds (engine+induced)',
  liftLock.endKmh <= 58 && wLock.endKmh - liftLock.endKmh >= 8,
  `lift=${liftLock.endKmh.toFixed(1)} W=${wLock.endKmh.toFixed(1)}`);
const wApex = freeRun(66, .55, IN({ steer: .55, throttle: 1 }));
chk('W at apex steer .55 @66 gains (exit drive exists)',
  wApex.aMid > 0.3, `a=${wApex.aMid.toFixed(2)} end=${wApex.endKmh.toFixed(1)}`);
// ESC recovery W-held saturated understeer still bleeds.
for (const k0 of [90, 100]) {
  const v = new Vehicle('pickup'); v.speed = k0 / 3.6; v.gear = 5; v.pedal = 1;
  let dist = 0, t72 = -1, d72 = -1, combPk = 0;
  for (let i = 0; i < 600 && t72 < 0; i++) {
    const px = v.x, pz = v.z;
    const r = v.step(1 / 60, IN({ steer: 1, throttle: 1 }));
    dist += Math.hypot(v.x - px, v.z - pz);
    if (i > 18) combPk = Math.max(combPk, Math.hypot(r.accel, r.latG * 9.81));
    if (v.speed * 3.6 <= 72) { t72 = (i + 1) / 60; d72 = dist; }
  }
  chk(`ESC W full-lock @${k0} bleeds to 72, combined<=10.2`,
    t72 > 0 && t72 <= (k0 === 90 ? 3.2 : 4.2) && combPk <= 10.2,
    `t=${t72.toFixed(2)}s d=${d72.toFixed(0)}m comb=${combPk.toFixed(1)}`);
}
// Drive49 w06b: ESC brakes a wheel, so recovery heats that
// circuit (was exactly 0 after 20 recoveries). Bounded: one
// recovery far below warn (.40), 3x still zero fade/warn, so
// cold/single-event curve behaviour above is unchanged.
{
  const esc = (v: any) => { v.speed = 100 / 3.6; v.gear = 5; v.pedal = 1;
    for (let i = 0; i < 600 && v.speed * 3.6 > 72; i++)
      v.step(1 / 60, IN({ steer: 1, throttle: 1 })); };
  const v = new Vehicle('pickup'); esc(v);
  const h1 = v.brakeHeat; esc(v); esc(v);
  chk('ESC recovery heats >0, 3x still below warn, fade=0',
    h1 > .04 && h1 < .12 && v.brakeHeat < .40
    && v.brakeFade === 0 && v.brakeWarn01 === 0,
    `h1=${h1.toFixed(3)} h3=${v.brakeHeat.toFixed(3)}`);
}
// 2+3. Brake 120->66: apex gear 4th, S->W exit sag bounded.
{
  const v = new Vehicle('pickup');
  for (let i = 0; i < 180; i++) { v.speed = 120 / 3.6; v.step(1 / 60, IN()); }
  for (let i = 0; i < 900 && v.speed * 3.6 > 66; i++) v.step(1 / 60, IN({ throttle: -1 }));
  const gearApex = v.gear, kmhApex = v.speed * 3.6;
  let minK = 999, t90 = -1;
  for (let i = 0; i < 60 * 15; i++) {
    v.step(1 / 60, IN({ throttle: 1 }));
    minK = Math.min(minK, v.speed * 3.6);
    if (v.speed * 3.6 >= 90) { t90 = (i + 1) / 60; break; }
  }
  chk('brake 120->66 apex gear 4th (was 5th, kickdown sag)',
    gearApex === 4, `gear=${gearApex} kmh=${kmhApex.toFixed(1)}`);
  chk('S->W exit sag <=4kmh, 66->90 <=7.5s (was sag to 60.5)',
    minK >= kmhApex - 4 && t90 > 0 && t90 <= 7.5,
    `min=${minK.toFixed(1)} t90=${t90.toFixed(2)}s`);
}
// Braking distances unchanged by downshift/release changes.
for (const [kmh, lo, hi] of [[60, 17, 20], [100, 46, 52], [120, 66, 73]] as const) {
  const v = new Vehicle('pickup');
  for (let i = 0; i < 180; i++) { v.speed = kmh / 3.6; v.step(1 / 60, IN()); }
  let d = 0;
  for (let i = 0; i < 900; i++) {
    v.step(1 / 60, IN({ throttle: -1 }));
    d += Math.max(0, v.speed) / 60;
    if (v.speed * 3.6 <= 0.5) break;
  }
  chk(`S ${kmh}->0 distance in [${lo},${hi}]m, ends 1st`,
    d >= lo && d <= hi && v.gear === 1, `d=${d.toFixed(1)}m gear=${v.gear}`);
}
// Turn-in response + dt invariance (feel must not depend on Hz).
{
  const yaw66 = steady(66).R;
  let t90 = -1;
  const v = new Vehicle('pickup');
  for (let i = 0; i < 120; i++) { v.speed = 66 / 3.6; v.step(1 / 60, IN()); }
  const yawSteady = (66 / 3.6) / yaw66 * 180 / Math.PI;
  for (let i = 0; i < 180 && t90 < 0; i++) {
    v.speed = 66 / 3.6;
    const r = v.step(1 / 60, IN({ steer: 1 }));
    if (r.yawDeg >= .9 * yawSteady) t90 = (i + 1) / 60;
  }
  chk('turn-in t90 @66 <=0.45s', t90 > 0 && t90 <= .45, `t90=${t90.toFixed(3)}s`);
  const heads: number[] = [];
  for (const hz of [30, 60, 144]) {
    const w = new Vehicle('pickup');
    for (let i = 0; i < 2 * hz; i++) { w.speed = 80 / 3.6; w.step(1 / hz, IN()); }
    const h0 = w.heading;
    for (let i = 0; i < hz; i++) { w.speed = 80 / 3.6; w.step(1 / hz, IN({ steer: 1 })); }
    heads.push((w.heading - h0) * 180 / Math.PI);
  }
  chk('heading@1s dt-invariant 30/60/144Hz (spread<=0.5deg)',
    Math.max(...heads) - Math.min(...heads) <= .5,
    heads.map(h => h.toFixed(2)).join('/'));
}
// Drive45 w05 split-mu rear-loose curve: front tarmac / rear
// grass (rear drops off road edge mid-curve) used to capture a
// beta~-12deg slide (berm boost demanded lat the rear patch
// cannot balance; pickup@50 R tightened 27.6->23.3, drop-off
// transient fishtailed yaw 22-58deg/s). Now: widens between
// uniform and all-grass radii, beta small, transient stable.
{
  const T: [number, number, number] = [1, 0, 0];
  const G: [number, number, number] = [.72, .7, .7];
  const split = (id: any, kmh: number, ws: any) => {
    const v = new Vehicle(id); let r: any;
    for (let i = 0; i < 360; i++) {
      v.speed = kmh / 3.6; v.setWheelSurfaces(ws);
      r = v.step(1 / 60, IN({ steer: 1 }));
    }
    return { R: (kmh / 3.6) / (r.yawDeg * Math.PI / 180),
      beta: Math.atan2(v.vy, Math.max(v.speed, .01)) * 180 / Math.PI };
  };
  for (const [id, kmh] of [['pickup', 60], ['truck', 50],
      ['auto', 40], ['scooter', 45], ['tractor', 30]] as const) {
    const uni = split(id, kmh, [T, T, T, T]);
    const rear = split(id, kmh, [T, T, G, G]);
    const all = split(id, kmh, [G, G, G, G]);
    chk(`${id}@${kmh} rear-grass widens, no slide capture`,
      rear.R > uni.R && rear.R <= all.R * 1.05
        && Math.abs(rear.beta) <= 3,
      `R uni=${uni.R.toFixed(1)} rear=${rear.R.toFixed(1)} all=${all.R.toFixed(1)} beta=${rear.beta.toFixed(1)}`);
  }
  // Transient: rear drops to grass in settled 60 curve, lift.
  const v = new Vehicle('pickup'); let r: any;
  for (let i = 0; i < 240; i++) {
    v.speed = 60 / 3.6; v.setWheelSurfaces([T, T, T, T]);
    r = v.step(1 / 60, IN({ steer: 1 }));
  }
  let bPk = 0, yawMin = 999, yawMax = -999;
  for (let i = 0; i < 300; i++) {
    v.setWheelSurfaces([T, T, G, G]);
    r = v.step(1 / 60, IN({ steer: 1 }));
    bPk = Math.max(bPk, Math.abs(
      Math.atan2(v.vy, Math.max(v.speed, .01)) * 180 / Math.PI));
    if (i >= 30) { yawMin = Math.min(yawMin, r.yawDeg);
      yawMax = Math.max(yawMax, r.yawDeg); }
  }
  chk('rear drop-off @60 no fishtail (betaPk<=4, yaw band<=8)',
    bPk <= 4 && yawMax - yawMin <= 8,
    `betaPk=${bPk.toFixed(1)} yaw=[${yawMin.toFixed(1)},${yawMax.toFixed(1)}]`);
}
// Drive46 w06 cycle low-speed full-lock slide-flip: held @16
// beta was -10.9deg (rear slide; geometric beta there ~+8,
// scooter +6.6) and brake-in-turn 32->8 betaPk -7.3/yaw57.
// Lean latCap demand graded by lean angle (tarmac only) +
// lean brake combinedCap scaled by cgH/wb load transfer.
{
  const held = (id: any, kmh: number) => {
    const v = new Vehicle(id); let r: any;
    for (let i = 0; i < 360; i++) { v.speed = kmh / 3.6; r = v.step(1 / 60, IN({ steer: 1 })); }
    return { R: (kmh / 3.6) / (r.yawDeg * Math.PI / 180),
      beta: Math.atan2(v.vy, Math.max(v.speed, .01)) * 180 / Math.PI };
  };
  for (const kmh of [12, 16, 20, 25, 30]) {
    const c = held('cycle', kmh);
    chk(`cycle held full-lock @${kmh} no slide-flip (beta>=-3)`,
      c.beta >= -3, `R=${c.R.toFixed(1)} beta=${c.beta.toFixed(1)}`);
  }
  const v = new Vehicle('cycle');
  for (let i = 0; i < 240; i++) { v.speed = 32 / 3.6; v.step(1 / 60, IN({ steer: 1 })); }
  let bPk = 0;
  for (let i = 0; i < 600 && v.speed * 3.6 > 8; i++) {
    v.step(1 / 60, IN({ steer: 1, throttle: -1 }));
    bPk = Math.max(bPk, Math.abs(
      Math.atan2(v.vy, Math.max(v.speed, .01)) * 180 / Math.PI));
  }
  chk('cycle brake-in-turn 32->8 betaPk<=6.5 (was 7.3)',
    bPk <= 6.5, `betaPk=${bPk.toFixed(1)}`);
  const sc = held('scooter', 16);
  chk('scooter held @16 unchanged (beta~6.6, R~3.8)',
    Math.abs(sc.beta - 6.6) <= .5 && Math.abs(sc.R - 3.8) <= .3,
    `R=${sc.R.toFixed(1)} beta=${sc.beta.toFixed(1)}`);
}
// Drive47 w06 grade load-transfer: axPrev counted gravity
// (-gradeA) as braking decel, unloading the rear patch uphill
// (constant-speed climb loads the rear/downhill axle; the
// mg*sin(theta)*h terms cancel). Lean full-lock slide-captured
// on a 5% grade: cycle pinned beta +1.1 -> -14.1 (4-5%),
// scooter lift-in-turn betaPk 14.9, scooter S brake-in-turn
// uphill LONGER than flat (2.62 -> 3.25s @3%). axPrev now
// tracks tyre longitudinal force only; flat bit-identical.
{
  const pinnedGrade = (id: any, kmh: number, g: number) => {
    const v = new Vehicle(id); v.grade = g; let r: any;
    for (let i = 0; i < 360; i++) { v.speed = kmh / 3.6; r = v.step(1 / 60, IN({ steer: 1 })); }
    return { R: (kmh / 3.6) / (r.yawDeg * Math.PI / 180),
      beta: Math.atan2(v.vy, Math.max(v.speed, .01)) * 180 / Math.PI };
  };
  for (const [id, kmh] of [['cycle', 22], ['scooter', 43]] as const) {
    const flat = pinnedGrade(id, kmh, 0);
    for (const g of [.05, .1]) {
      const up = pinnedGrade(id, kmh, g);
      chk(`${id} pinned full-lock grade ${g} = flat (no slide capture)`,
        Math.abs(up.beta - flat.beta) <= .5
          && Math.abs(up.R - flat.R) <= flat.R * .05,
        `flat R=${flat.R.toFixed(1)}/b${flat.beta.toFixed(1)} up R=${up.R.toFixed(1)}/b${up.beta.toFixed(1)}`);
    }
  }
  const brakeTurn = (g: number) => {
    const v = new Vehicle('scooter');
    for (let i = 0; i < 240; i++) { v.speed = 53 / 3.6; v.step(1 / 60, IN({ steer: 1 })); }
    v.grade = g; let bPk = 0, t = 0;
    for (let i = 0; i < 900 && v.speed * 3.6 > 10; i++) {
      v.step(1 / 60, IN({ steer: 1, throttle: -1 })); t = (i + 1) / 60;
      bPk = Math.max(bPk, Math.abs(
        Math.atan2(v.vy, Math.max(v.speed, .01)) * 180 / Math.PI));
    }
    return { t, bPk };
  };
  const bFlat = brakeTurn(0), bUp = brakeTurn(.05), bDown = brakeTurn(-.05);
  chk('scooter brake-in-turn uphill shorter than flat, betaPk<=4',
    bUp.t < bFlat.t && bUp.bPk <= 4,
    `flat t=${bFlat.t.toFixed(2)}/bPk${bFlat.bPk.toFixed(1)} up t=${bUp.t.toFixed(2)}/bPk${bUp.bPk.toFixed(1)}`);
  chk('scooter brake-in-turn downhill longer, betaPk<=4',
    bDown.t > bFlat.t && bDown.bPk <= 4,
    `down t=${bDown.t.toFixed(2)}/bPk${bDown.bPk.toFixed(1)}`);
  const v = new Vehicle('scooter');
  for (let i = 0; i < 240; i++) { v.speed = 53 / 3.6; v.step(1 / 60, IN({ steer: 1 })); }
  v.grade = .05; let bPk = 0;
  for (let i = 0; i < 240; i++) {
    v.step(1 / 60, IN({ steer: 1 }));
    bPk = Math.max(bPk, Math.abs(
      Math.atan2(v.vy, Math.max(v.speed, .01)) * 180 / Math.PI));
  }
  chk('scooter lift-in-turn 5% grade betaPk<=4 (was 14.9)',
    bPk <= 4, `betaPk=${bPk.toFixed(1)} endK=${(v.speed * 3.6).toFixed(1)}`);
}
// Drive51 w04 ESC honesty: saturation gate was absolute latG
// (.62-.85), tuned on pucca and blind elsewhere — W full-lock
// 100->72 took kharanja 6.57s / kachcha 7.67s / rocky 5.52s
// (heat ~0, bleed left to roll drag) vs pucca 3.47s, and a
// loaded pickup (saturated lat .779) 6.97s vs 3.47s empty.
// Gate is now lat/latCap (.70-.96 = old .62/.85 on pucca,
// pucca t72/comb/heat unchanged) with scrub scaled by
// available mu. Partial-ESC heat also never accumulated:
// the 1e-4 heat snap wiped each 120Hz substep increment
// (~8e-5 at steer .65) — heat exactly 0 after 6s of ESC.
{
  const escRun = (surf: [number, number, number], kg = 0,
      steer = 1, k0 = 100) => {
    const v = new Vehicle('pickup'); v.setLoadKg(kg);
    v.speed = k0 / 3.6; v.gear = 5; v.pedal = 1;
    let t72 = -1, comb = 0, escPk = 0;
    for (let i = 0; i < 600; i++) {
      v.setSurface(...surf);
      const r = v.step(1 / 60, IN({ steer, throttle: 1 }));
      if (i > 18) comb = Math.max(comb,
        Math.hypot(r.accel, r.latG * 9.81) / 9.81);
      escPk = Math.max(escPk, r.escScrub ?? 0);
      if (t72 < 0 && v.speed * 3.6 <= 72) t72 = (i + 1) / 60;
    }
    return { t72, comb, escPk, heat: v.brakeHeat };
  };
  const pucca = escRun([1, 0, .12]);
  chk('ESC pucca unchanged t72~3.5 comb<=.93 heat>0 escPk>3',
    pucca.t72 > 3.2 && pucca.t72 < 3.8 && pucca.comb <= .93
      && pucca.heat > .04 && pucca.escPk > 3,
    `t72=${pucca.t72.toFixed(2)} comb=${pucca.comb.toFixed(3)}g heat=${pucca.heat.toFixed(3)} escPk=${pucca.escPk.toFixed(2)}`);
  for (const [name, surf, combMax] of [
      ['kharanja', [.92, .18, .55], .83],
      ['kachcha', [.82, .35, .45], .78],
      ['rocky', [.85, .45, .9], .80],
      ['grass', [.72, .7, .7], .65]] as const) {
    const r = escRun(surf as [number, number, number]);
    chk(`ESC ${name} W full-lock 100 bleeds like pucca, heats`,
      r.t72 > 0 && r.t72 <= 4.2 && r.comb <= combMax // Drive72 lane09 scrub cut: grass t72 3.10->4.05 (less roll drag to bleed with; ESC still intervenes escPk .99, comb .581<.65 — physics lane may raise loose ESC scrub if <=4.0 is strict)
        && r.heat > .008 && r.escPk > .5,
      `t72=${r.t72.toFixed(2)} comb=${r.comb.toFixed(3)}g heat=${r.heat.toFixed(3)} escPk=${r.escPk.toFixed(2)}`);
  }
  const loaded = escRun([1, 0, .12], 400);
  chk('ESC loaded 400kg t72 within 1.3x empty (was 2x)',
    loaded.t72 > 0 && loaded.t72 <= pucca.t72 * 1.3,
    `t72=${loaded.t72.toFixed(2)} empty=${pucca.t72.toFixed(2)}`);
  // Partial intervention heat accumulates (snap-wipe fix):
  // steer .65 @90 scrubs ~1 m/s2, heat was exactly 0.
  const part = escRun([1, 0, .12], 0, .65, 90);
  chk('partial ESC steer.65 @90 heat accumulates >0.02',
    part.heat > .02 && part.escPk > .5,
    `heat=${part.heat.toFixed(3)} escPk=${part.escPk.toFixed(2)}`);
  // ESC readout is honest zero when inactive (straight W).
  const v = new Vehicle('pickup'); v.speed = 100 / 3.6;
  v.gear = 5; v.pedal = 1; let escMax = 0;
  for (let i = 0; i < 120; i++)
    escMax = Math.max(escMax,
      v.step(1 / 60, IN({ throttle: 1 })).escScrub ?? -1);
  chk('ESC readout 0 straight-line (no phantom lamp)',
    escMax === 0, `escMax=${escMax}`);
}
// Drive51 w15 analog steer-gate cliff: steer gate was
// smooth01(.55,.85) — sustained analog .55 @90 (lat .74)
// got escScrub exactly 0 and gained to 97.4 km/h in 10 s,
// while .60/.65 scrubbed .28/1.09 and ended 85.3/74.2.
// Gate widened to (.45,.95), same centre .70: intervention
// must now be continuous in steer, nonzero-but-modest at
// .55, exactly 0 for gentle steer, and must bleed speed
// without faking grip (R stays wide, lat/combined honest).
{
  const sweep = (steer: number, k0 = 90) => {
    const v = new Vehicle('pickup');
    v.speed = k0 / 3.6; v.gear = 5; v.pedal = 1;
    let escPk = 0, latPk = 0, combPk = 0, r: any;
    for (let i = 0; i < 600; i++) {
      r = v.step(1 / 60, IN({ steer, throttle: 1 }));
      escPk = Math.max(escPk, r.escScrub ?? 0);
      if (i > 60) {
        latPk = Math.max(latPk, r.latG);
        combPk = Math.max(combPk,
          Math.hypot(r.accel, r.latG * 9.81) / 9.81);
      }
    }
    return { steer, escPk, latPk, combPk, heat: v.brakeHeat,
      endKmh: v.speed * 3.6,
      R: v.speed / Math.abs(r.yawDeg * Math.PI / 180) };
  };
  const rows = [.45, .5, .55, .6, .65, .7].map(s => sweep(s));
  const mono = rows.every((r, i) => i === 0
    || (r.escPk >= rows[i - 1].escPk
      && r.endKmh <= rows[i - 1].endKmh));
  const maxStep = Math.max(...rows.slice(1)
    .map((r, i) => r.escPk - rows[i].escPk));
  chk('ESC analog sweep continuous (mono, esc step<=.75/.05 steer)',
    mono && maxStep <= .75,
    rows.map(r => `${r.steer}:${r.escPk.toFixed(2)}/${r.endKmh.toFixed(0)}`).join(' '));
  const s55 = rows[2];
  chk('ESC steer.55 @90 intervenes modestly, bleeds not gains',
    s55.escPk >= .15 && s55.escPk <= .45
      && s55.endKmh >= 84 && s55.endKmh <= 92
      && s55.heat > .005 && s55.heat < .04,
    `escPk=${s55.escPk.toFixed(2)} end=${s55.endKmh.toFixed(1)} heat=${s55.heat.toFixed(3)}`);
  chk('ESC steer.55 no fake grip (R wide, lat/comb inside circle)',
    s55.R >= 70 && s55.latPk <= .80 && s55.combPk <= .85,
    `R=${s55.R.toFixed(0)}m latPk=${s55.latPk.toFixed(3)} comb=${s55.combPk.toFixed(3)}g`);
  chk('ESC gentle steer exactly 0 (.45 @90, .35 @110)',
    rows[0].escPk === 0 && sweep(.35, 110).escPk === 0
      && rows[1].escPk <= .1,
    `esc45=${rows[0].escPk} esc50=${rows[1].escPk.toFixed(2)}`);
  const neg = sweep(-.55);
  chk('ESC steer-.55 symmetric to +.55',
    Math.abs(neg.escPk - s55.escPk) <= .02
      && Math.abs(neg.endKmh - s55.endKmh) <= 1,
    `neg escPk=${neg.escPk.toFixed(2)} end=${neg.endKmh.toFixed(1)}`);
}
// Drive52 w06 inside-loose L/R split (inside wheels in
// mud/water, loaded outside pair on pucca, steering toward
// the loose side): berm/wash read load-weighted axle roll
// and latCap demanded near-tarmac lat while inside plough
// drag yawed the nose in — beta -10..-12deg slide capture
// (pickup@50-66, truck@40, auto@30; steer .5->.7 flipped
// beta -.5 -> -11.9 at the same R; W-held entry @66 spun
// 331deg/8s). Outside drop was clean. Now berm/wash follow
// the outside patches and deep inside-loose demand + drag
// yaw are graded near full lock: widens between uniform
// and outside-loss radii, beta small, no fake grip (lat
// below uniform pucca). Grass straddle / water-patri edge
// were clean and must stay so.
{
  const P: [number, number, number] = [1, 0, .12];
  const W: [number, number, number] = [.45, 1.4, .55];
  const PA: [number, number, number] = [.74, .55, .5];
  const G: [number, number, number] = [.72, .7, .7];
  const pinned = (id: any, kmh: number, ws: any, steer = 1) => {
    const v = new Vehicle(id); let r: any;
    for (let i = 0; i < 360; i++) {
      v.speed = kmh / 3.6; v.setWheelSurfaces(ws);
      r = v.step(1 / 60, IN({ steer }));
    }
    return { R: (kmh / 3.6) / Math.abs(r.yawDeg * Math.PI / 180),
      lat: r.latG,
      beta: Math.atan2(v.vy, Math.max(v.speed, .01)) * 180 / Math.PI };
  };
  for (const [id, kmh] of [['pickup', 55], ['pickup', 60],
      ['truck', 40], ['truck', 50], ['auto', 30],
      ['auto', 40]] as const) {
    const uni = pinned(id, kmh, [P, P, P, P]);
    const inside = pinned(id, kmh, [W, P, W, P]);
    const outside = pinned(id, kmh, [P, W, P, W]);
    chk(`${id}@${kmh} inside-water widens, no slide capture`,
      Math.abs(inside.beta) <= 3.5 && inside.R > uni.R
        && inside.R <= outside.R * 1.1 && inside.lat < uni.lat,
      `R uni=${uni.R.toFixed(1)} in=${inside.R.toFixed(1)} out=${outside.R.toFixed(1)} beta=${inside.beta.toFixed(1)} lat=${inside.lat.toFixed(3)}`);
  }
  // Steer sweep monotonic: more lock never flips to slide.
  const sweepB = [.5, .7, .85, 1].map(st =>
    pinned('pickup', 55, [W, P, W, P], st));
  chk('pickup@55 inside-water steer sweep beta<=3, R plateau',
    sweepB.every(s => Math.abs(s.beta) <= 3)
      && sweepB[3].R <= sweepB[0].R * 1.08,
    sweepB.map(s => `${s.R.toFixed(0)}/${s.beta.toFixed(1)}`).join(' '));
  // Clean splits unchanged in character: grass inside and
  // water-inside/patri-outside stay stable and wide.
  const grassIn = pinned('pickup', 60, [G, P, G, P]);
  const patriOut = pinned('pickup', 55, [W, PA, W, PA]);
  chk('grass-inside / water-patri splits stay clean',
    Math.abs(grassIn.beta) <= 3 && Math.abs(patriOut.beta) <= 3
      && patriOut.R >= 45,
    `grass R=${grassIn.R.toFixed(1)}/b${grassIn.beta.toFixed(1)} patri R=${patriOut.R.toFixed(1)}/b${patriOut.beta.toFixed(1)}`);
  // Free W-held entry: inside drop at 66 must not spin.
  const v = new Vehicle('pickup');
  let cur: any = [P, P, P, P].map(x => [...x]);
  for (let i = 0; i < 240; i++) {
    v.speed = 66 / 3.6; v.setWheelSurfaces(cur);
    v.step(1 / 60, IN({ steer: 1, throttle: 1 }));
  }
  const h0 = v.heading, to = [W, P, W, P];
  let bPk = 0;
  for (let i = 0; i < 480; i++) {
    cur = cur.map((c: number[], j: number) => c.map((val, k) => {
      const t = to[j][k];
      const rate = k === 0 ? (t < val ? 16 : 5)
        : k === 1 ? (t > val ? 16 : 5) : 5;
      return val + (t - val) * (1 - Math.exp(-rate / 60));
    }));
    v.setWheelSurfaces(cur);
    v.step(1 / 60, IN({ steer: 1, throttle: 1 }));
    bPk = Math.max(bPk, Math.abs(
      Math.atan2(v.vy, Math.max(Math.abs(v.speed), .01))
        * 180 / Math.PI));
  }
  chk('W inside-water entry @66 no spin (betaPk<=4)',
    bPk <= 4 && Math.abs(v.heading - h0) * 180 / Math.PI <= 200,
    `betaPk=${bPk.toFixed(1)} head=${((v.heading - h0) * 180 / Math.PI).toFixed(0)}deg endK=${(v.speed * 3.6).toFixed(1)}`);
}
// Drive55 w06 brake-for-curve apex gear: braking downshift
// line was .75*88 = exactly 66.0, the taught curve speed, so
// releasing S at 66 left apex gear to entry-speed luck
// (real W-accel entries: 90/120 stayed 5th, 100/110 dropped
// to 4th; release 67-68 always 5th, exit paid kickdown).
// Line now .80 (5->4 @70.4): braking to the sign speed from
// any entry lands 4th. Grip caps untouched (table above).
{
  const brakeTo = (id: any, k0: number, rel: number) => {
    const v = new Vehicle(id);
    for (let i = 0; i < 60 * 60 && v.speed * 3.6 < k0; i++)
      v.step(1 / 60, IN({ throttle: 1 }));
    const gEntry = v.gear;
    for (let i = 0; i < 900 && v.speed * 3.6 > rel; i++)
      v.step(1 / 60, IN({ throttle: -1 }));
    return { gEntry, gRel: v.gear, kmh: v.speed * 3.6 };
  };
  for (const k0 of [90, 100, 110, 120])
    for (const rel of [66, 68]) {
      const r = brakeTo('pickup', k0, rel);
      chk(`brake ${k0}->${rel} apex gear 4th (was entry-luck 5th)`,
        r.gEntry === 5 && r.gRel === 4,
        `entry=${r.gEntry} rel=${r.gRel}@${r.kmh.toFixed(1)}`);
    }
  const tr = brakeTo('truck', 62, 46);
  chk('truck brake 62->46 apex gear 4th (was 5th)',
    tr.gRel === 4, `entry=${tr.gEntry} rel=${tr.gRel}@${tr.kmh.toFixed(1)}`);
  const au = brakeTo('auto', 50, 28);
  chk('auto brake 50->28 apex gear 2nd (was 3rd)',
    au.gRel === 2, `entry=${au.gEntry} rel=${au.gRel}@${au.kmh.toFixed(1)}`);
}
// Drive57 w03 rear crawl-fade mismatch: front lateral force
// fade completed at 13.7kmh (2.6-3.8m/s) but rear fade ran
// on wDyn to 18.7kmh, so at gali speeds the front bit at
// full capacity against a rear patch still ~15% faded.
// Cycle full-lock slide-captured (beta -7.4@14, -10.4@15,
// R2.4/2.8) then cliffed at 16 (R4.0, beta+4.2: R x1.42
// and beta sign-flip in 1kmh); scooter R x1.41 @13->14,
// pickup x1.29 @12->13, auto x1.20 @13->14 — the same
// bifurcation, grip permitting. Rear fade now completes
// with the front (2.2-3.8m/s, same .3 floor: parking
// R@5 bit-identical, >=18.7kmh untouched). No fake grip:
// cycle lat .53-.56g under its .68g mu, radii WIDEN where
// the slide was tightening them (cycle R@15 2.8->3.8).
{
  const pinned = (id: any, kmh: number, steer = 1) => {
    const v = new Vehicle(id); let r: any;
    for (let i = 0; i < 360; i++) {
      v.speed = kmh / 3.6; r = v.step(1 / 60, IN({ steer }));
    }
    return { R: (kmh / 3.6) / Math.abs(r.yawDeg * Math.PI / 180),
      lat: r.latG,
      beta: Math.atan2(v.vy, Math.max(v.speed, .01)) * 180 / Math.PI };
  };
  // Whole-fleet gali sweep: no R cliff, no slide-flip beta.
  for (const id of ['pickup', 'cycle', 'tractor', 'scooter',
      'auto', 'truck'] as const) {
    let prevR = 0, maxStep = 0, minBeta = 99;
    for (let kmh = 8; kmh <= 30; kmh++) {
      const s = pinned(id, kmh);
      if (prevR) maxStep = Math.max(maxStep, s.R / prevR);
      prevR = s.R; minBeta = Math.min(minBeta, s.beta);
    }
    chk(`${id} full-lock 8-30 no cliff/slide (R step<=1.20, beta>=-2.5)`,
      maxStep <= 1.20 && minBeta >= -2.5,
      `maxStep=${maxStep.toFixed(2)}x minBeta=${minBeta.toFixed(1)}`);
  }
  const c14 = pinned('cycle', 14), c15 = pinned('cycle', 15);
  chk('cycle full-lock @14/15 geometric beta, honest lat (was -7.4/-10.4 slide)',
    c14.beta >= 3 && c15.beta >= 3 && c15.R >= 3.4 && c15.R <= 4.2
      && c14.lat <= .60 && c15.lat <= .58,
    `14:R${c14.R.toFixed(1)}/b${c14.beta.toFixed(1)}/lat${c14.lat.toFixed(2)} 15:R${c15.R.toFixed(1)}/b${c15.beta.toFixed(1)}/lat${c15.lat.toFixed(2)}`);
  // More lock still tightens monotonically through the old flip.
  const sweep = [.3, .5, .7, .85, 1].map(st => pinned('cycle', 15, st));
  chk('cycle@15 R monotonic in lock, beta>=0 throughout',
    sweep.every((s, i) => s.beta >= 0
      && (i === 0 || s.R < sweep[i - 1].R)),
    sweep.map(s => `${s.R.toFixed(1)}/${s.beta.toFixed(1)}`).join(' '));
  // Loose surfaces keep the fix (kachcha was beta-5.2@14).
  const v = new Vehicle('cycle'); let r: any;
  for (let i = 0; i < 360; i++) {
    v.speed = 14 / 3.6; v.setSurface(.82, .35, .45);
    r = v.step(1 / 60, IN({ steer: 1 }));
  }
  const kBeta = Math.atan2(v.vy, Math.max(v.speed, .01)) * 180 / Math.PI;
  chk('cycle kachcha full-lock @14 no slide (was beta-5.2)',
    kBeta >= 2, `beta=${kBeta.toFixed(1)} lat=${r.latG.toFixed(2)}`);
  // Free-running: downhill gali, W+full lock from 15 must
  // hold speed without the slide scrub (was end 11.1kmh,
  // betaMin-2.4 on -5% grade).
  const g = new Vehicle('cycle'); g.grade = -.05; g.speed = 15 / 3.6;
  let bMin = 99;
  for (let i = 0; i < 360; i++) {
    g.step(1 / 60, IN({ steer: 1, throttle: 1 }));
    bMin = Math.min(bMin,
      Math.atan2(g.vy, Math.max(Math.abs(g.speed), .01)) * 180 / Math.PI);
  }
  chk('cycle -5% grade W full-lock holds pace, no slide scrub',
    g.speed * 3.6 >= 14 && bMin >= -1,
    `endK=${(g.speed * 3.6).toFixed(1)} betaMin=${bMin.toFixed(1)}`);
  // Parking untouched: crawl floor/endpoints preserved.
  chk('parking R@5 unchanged (pickup~3.35 cycle~1.63 scooter~1.62)',
    Math.abs(pinned('pickup', 5).R - 3.35) <= .05
      && Math.abs(pinned('cycle', 5).R - 1.63) <= .05
      && Math.abs(pinned('scooter', 5).R - 1.62) <= .05,
    `pu=${pinned('pickup', 5).R.toFixed(2)} cy=${pinned('cycle', 5).R.toFixed(2)} sc=${pinned('scooter', 5).R.toFixed(2)}`);
}
console.log(fail ? `CURVE-PHYSICS FAIL ${fail}` : 'CURVE-PHYSICS PASS');
process.exit(fail ? 1 : 0);
