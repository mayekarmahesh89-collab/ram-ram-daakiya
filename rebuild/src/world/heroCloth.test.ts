declare const process: any;
// heroCloth.test.ts — Drive32 w56. Run: node --experimental-strip-types
import { clothWeight, clothTarget, clothStep, clothDisp, clothColour,
  heroFallbackColour,
  CLOTH_LEVER, CLOTH_ZONE, clothZone, clothPack, satchelWeight,
  ZONE_SPRING, clothStepK, clothTargetZone, windGust, windTarget,
  gaitKick, seatedPin, frontPress, rippleAmp, dustAmount }
  from './heroCloth.ts';

let pass = 0, fail = 0;
const chk = (name: string, ok: boolean) => {
  if (ok) pass++; else { fail++; console.log('FAIL', name); }
};
const near = (a: number, b: number, eps = .01) => Math.abs(a - b) <= eps;

// Grounded: pinned at waist/shoulders/face/crown/legs/feet/hands.
chk('waist pinned', clothWeight('Hips', .98, .15) === 0);
chk('hem free', clothWeight('Hips', .66, .15) === 1);
chk('hem mid partial', near(clothWeight('Hips', .82, .15), .5, .02));
chk('shoulders pinned', clothWeight('Spine2', 1.30, .1) === 0);
chk('kurta body subtle', clothWeight('Spine', 1.0, .1) <= .12);
chk('pagdi crown rigid', clothWeight('Head', 1.70, -.08) === 0);
chk('face rigid', clothWeight('Head', 1.52, .10) === 0);
chk('pagdi tail moves', clothWeight('Head', 1.54, -.10) > .3);
chk('pagdi tail capped', clothWeight('Head', 1.54, -.15) <= .55);
for (const j of ['LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightHand',
  'RightArm', 'Neck', 'LeftToeBase'])
  chk(j + ' grounded', clothWeight(j, .8, 0) === 0);
chk('shawl sleeve partial',
  clothWeight('LeftForeArm', .95, 0) > 0
  && clothWeight('LeftForeArm', .95, 0) <= .3);

// Target law: trail at speed, flare on turn, clamped, breath at idle.
chk('idle still', near(clothTarget(0, 0, 0, 0, 0)[0], 0, 1e-9));
chk('walk trail', near(clothTarget(1.46, 0, 0, 0, 0)[0], .066, .005));
chk('sprint trail clamped', clothTarget(4.6, 3, 0, 0, 0)[0] <= .385);
chk('brake swings fwd', clothTarget(2, -6, 0, 0, 0)[0] < 0);
chk('left turn flare right', clothTarget(2, 0, 0, 1.5, 0)[1] < 0);
chk('breath passes', near(clothTarget(0, 0, 0, 0, .005)[0], .005, 1e-9));

// Spring: settles to target, bounded overshoot, dt-spike safe.
let p = 0, v = 0, peak = 0;
for (let i = 0; i < 240; i++) {
  [p, v] = clothStep(p, v, .2, 1 / 60); peak = Math.max(peak, p);
}
chk('spring settles', near(p, .2, .005));
chk('overshoot bounded', peak < .27);
[p, v] = clothStep(0, 0, .38, .5); // tab-switch dt spike
chk('dt spike finite+small', Number.isFinite(p) && Math.abs(p) < .1);
chk('disp sprint ~5cm', near(clothDisp(.38), .052, .004));
chk('disp lever', CLOTH_LEVER === .14 && clothDisp(0) === 0);

// Colour bands (linear, Drive58 w05 post-tint audit values).
const cream = clothColour(.58, .40, .27);
chk('cream pulled down sun-safe', cream[0] < .50 && cream[0] > .38);
chk('cream warmed', cream[2] / cream[0] < .27 / .58);
const pagdi = clothColour(.12, .030, .006);
chk('pagdi lifted+saturated',
  pagdi[0] > .12 && pagdi[1] / pagdi[0] < .030 / .12);
const kurta = clothColour(.024, .016, .013);
chk('kurta shadow lifted warm',
  kurta[0] > .034 && kurta[0] - kurta[2] > .024 - .013);
const skin = clothColour(.40, .165, .086);
chk('skin untouched', near(skin[0], .40, .01) && near(skin[1], .165, .01)
  && near(skin[2], .086, .01));
const white = clothColour(1, 1, 1);
chk('pure white cannot survive', white[0] < .75 && white[2] < .65);
// Dead-atlas fallback identity: pagdi/skin/kurta/cream distinct,
// nothing near-white (the Ratin pure-white regression).
const fbPagdi = heroFallbackColour('Head', 1.65, 0);
const fbSkin = heroFallbackColour('Head', 1.48, .05);
const fbBeard = heroFallbackColour('Head', 1.42, .08);
const fbKurta = heroFallbackColour('Spine2', 1.15, .1);
const fbHem = heroFallbackColour('Hips', .8, .12);
const fbHand = heroFallbackColour('RightHand', .85, .05);
const fbJutti = heroFallbackColour('LeftFoot', .05, .1);
chk('fallback pagdi saffron', fbPagdi[0] > fbPagdi[1] * 3 && fbPagdi[0] > .3);
chk('fallback skin brown', fbSkin[0] > fbSkin[1] && fbSkin[1] > fbSkin[2]
  && fbSkin[0] < .45);
chk('fallback beard dark', Math.max(...fbBeard) < .06);
chk('fallback kurta dark', Math.max(...fbKurta) < .12);
chk('fallback hem warm cream not white',
  fbHem[0] > .35 && fbHem[2] / fbHem[0] < .55 && Math.min(...fbHem) < .3);
chk('fallback hand=skin, jutti dark',
  near(fbHand[0] / fbSkin[0], fbHand[1] / fbSkin[1], .05)
  && Math.max(...fbJutti) < .2);
for (const c of [fbPagdi, fbSkin, fbBeard, fbKurta, fbHem, fbHand, fbJutti])
  chk('fallback never near-white', Math.min(...c) < .65);
for (const c of [cream, pagdi, kurta, skin, white])
  chk('colour finite in range',
    c.every(x => Number.isFinite(x) && x >= 0 && x <= 1.2));


// ---- Drive37 X05 ----
// Zones + packing (measured hero.glb ranges in heroCloth header).
chk('zone hem', clothZone('Hips') === CLOTH_ZONE.hem);
chk('zone pagdi', clothZone('Head') === CLOTH_ZONE.pagdi);
chk('zone shawl', clothZone('LeftForeArm') === CLOTH_ZONE.shawl);
chk('zone leather satchel',
  clothZone('Spine1', 'BrownLeather') === CLOTH_ZONE.satchel
  && clothZone('Hips', 'DarkLeatherStrap') === CLOTH_ZONE.satchel);
const hemFront = clothPack('Hips', 0, .66, .15);
chk('pack hem front', hemFront[0] === 1 && hemFront[3] === 1
  && near(hemFront[2], 0, 1e-9));
const hemBack = clothPack('Hips', 0, .66, -.15);
chk('pack hem back', hemBack[3] === -1
  && near(Math.abs(hemBack[2]), Math.PI, 1e-9));
const hemLeft = clothPack('Hips', .2, .66, 0);
chk('pack hem left angle', near(hemLeft[2], Math.PI / 2, 1e-9));
chk('pack weight = w56 law',
  clothPack('Head', 0, 1.54, -.10)[0]
    === clothWeight('Head', 1.54, -.10));
chk('satchel bottom swings, top pinned',
  satchelWeight(.78) > .25 && satchelWeight(1.06) === 0
  && satchelWeight(1.40) === 0);
chk('pack leather weight',
  clothPack('Hips', .3, .78, 0, 'BrownLeather')[0] > .25);

// Zone springs: shawl trails most, satchel least; all settle.
chk('shawl target > hem > satchel at sprint', (() => {
  const t = (z: number) => clothTargetZone(z, 4.6, 0, 0, 0, 0)[0];
  return t(CLOTH_ZONE.shawl) > t(CLOTH_ZONE.hem)
    && t(CLOTH_ZONE.hem) > t(CLOTH_ZONE.satchel)
    && t(CLOTH_ZONE.satchel) <= ZONE_SPRING[CLOTH_ZONE.satchel].max;
})());
chk('pagdi clamp', clothTargetZone(CLOTH_ZONE.pagdi, 9, 9, 0, 0, 0)[0]
  <= ZONE_SPRING[CLOTH_ZONE.pagdi].max);
chk('breath stirs shawl not satchel',
  clothTargetZone(CLOTH_ZONE.shawl, 0, 0, 0, 0, .005)[0] > 0
  && clothTargetZone(CLOTH_ZONE.satchel, 0, 0, 0, 0, .005)[0] === 0);
for (const z of [CLOTH_ZONE.hem, CLOTH_ZONE.pagdi, CLOTH_ZONE.shawl,
                 CLOTH_ZONE.satchel]) {
  const sp = ZONE_SPRING[z];
  let p2 = 0, v2 = 0, pk = 0;
  for (let i = 0; i < 300; i++) {
    [p2, v2] = clothStepK(p2, v2, .2, 1 / 60, sp.k, sp.c);
    pk = Math.max(pk, p2);
  }
  chk(`zone ${z} spring settles bounded`,
    near(p2, .2, .005) && pk < .30);
}
// Zones genuinely diverge under the same input (not one sheet).
chk('zone phase divergence', (() => {
  const run = (z: number) => {
    const sp = ZONE_SPRING[z]; let p2 = 0, v2 = 0;
    for (let i = 0; i < 18; i++) // 0.3s into a sprint start
      [p2, v2] = clothStepK(p2, v2,
        clothTargetZone(z, 4.6, 3, 0, 0, 0)[0], 1 / 60, sp.k, sp.c);
    return Math.sin(p2) * sp.lever;
  };
  const hem = run(CLOTH_ZONE.hem), shawl = run(CLOTH_ZONE.shawl),
    sat = run(CLOTH_ZONE.satchel);
  return shawl > hem * 1.2 && sat < hem * .6 && hem > .01;
})());

// Wind: bounded gust, calm+peak exist, direction signs sane.
let gMin = 1, gMax = 0, gSum = 0;
for (let i = 0; i < 3600; i++) {
  const g = windGust(i / 10);
  gMin = Math.min(gMin, g); gMax = Math.max(gMax, g); gSum += g;
}
chk('gust bounded with calm and peak',
  gMin >= 0 && gMin < .25 && gMax <= 1 && gMax > .8);
chk('gust mean sane', gSum / 3600 > .3 && gSum / 3600 < .6);
// Facing -wind (yaw such that forward opposes wind): cloth trails.
chk('headwind trails cloth back', (() => {
  const yaw = Math.atan2(-.92, -.40); // forward = -wind dir
  return windTarget(CLOTH_ZONE.shawl, yaw, 1)[0] > .03;
})());
chk('tailwind pushes cloth forward', (() => {
  const yaw = Math.atan2(.92, .40);
  return windTarget(CLOTH_ZONE.shawl, yaw, 1)[0] < -.03;
})());
chk('satchel barely answers wind',
  Math.abs(windTarget(CLOTH_ZONE.satchel, 0, 1)[0])
    < Math.abs(windTarget(CLOTH_ZONE.shawl, 0, 1)[0]) * .3);

// Gait kick: zero idle, alternates per step, lift never negative.
chk('gait kick idle zero',
  gaitKick(.25, 0).every(x => x === 0)
  && gaitKick(.25, .2).every(x => x === 0));
chk('gait kick alternates', gaitKick(.125, 1.46)[0] > .01
  && gaitKick(.375, 1.46)[0] < -.01);
chk('gait lift bounded nonneg', (() => {
  for (let i = 0; i <= 100; i++) {
    const [lat, lift] = gaitKick(i / 100, 4.6);
    if (lift < 0 || lift > .025 || Math.abs(lat) > .03) return false;
  }
  return true;
})());

// Seated pin / front press / ripple / dust.
chk('seated hem pinned, pagdi free',
  near(seatedPin(CLOTH_ZONE.hem, 1), .12, 1e-9)
  && seatedPin(CLOTH_ZONE.pagdi, 1) === 1
  && seatedPin(CLOTH_ZONE.hem, 0) === 1);
chk('front press at speed', near(frontPress(1, 3), .55, .01)
  && near(frontPress(-1, 3), 1.25, .01)
  && frontPress(1, 0) === 1 && frontPress(0, 3) === 1);
chk('ripple leather zero, shawl gusty',
  rippleAmp(CLOTH_ZONE.satchel, 6, 1) === 0
  && rippleAmp(CLOTH_ZONE.shawl, 0, 1)
    > rippleAmp(CLOTH_ZONE.hem, 0, 1)
  && rippleAmp(CLOTH_ZONE.hem, 6, 0) < .025);
chk('dust hem edge only',
  dustAmount(CLOTH_ZONE.hem, .66) === .5
  && dustAmount(CLOTH_ZONE.hem, .98) === 0
  && dustAmount(CLOTH_ZONE.pagdi, .66) === 0
  && dustAmount(CLOTH_ZONE.satchel, .66) === 0);

console.log(`heroCloth: ${pass} PASS, ${fail} FAIL`);
if (fail) process.exit(1);
