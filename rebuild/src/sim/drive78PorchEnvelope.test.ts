// Drive78 lane06: platform corner-lift carcass enveloping.
// Before (rigid circle): lift slope at first corner contact
// a/(R-h) = 1.15 tractor rear / 1.84 front / 2.10 pickup — wheel
// centre vertical speed jumps past road speed instantly; measured
// reverse-climb at 1.5 m/s: tractor plinth .34 front travel
// 158/160mm hitVel 1.96, veranda .286 132mm/1.54, pickup step .21
// rear 106/130mm/1.75. After h*u^1.3 enveloping: 148/1.33,
// 122/1.11, 101/1.38; pitch peak and settled heave unchanged.
// Run: node --experimental-strip-types src/sim/drive78PorchEnvelope.test.ts
declare const process: any;
import { platformLiftAt, wheelBumps } from './rockBump.ts';
import { Suspension } from './suspension.ts';
import { SPECS, type VehicleId } from './vehicles.ts';
let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};
const plat = (h: number) => ({ x: 0, z: -5, hw: 6, hd: 5, rot: 0,
  y0: 0, y1: h, material: 'concrete', cls: 'steppable' }); // covers z<=0
// Endpoints + monotonic + bounded slope + bounded enveloping lag.
for (const [id, R, h] of [['tractor', .827, .286], ['tractor', .546, .286],
    ['tractor', .546, .34], ['pickup', .364, .21]] as const) {
  const a = Math.sqrt(2 * R * h - h * h);
  const lift = (d: number) => platformLiftAt(id, [plat(h)], 0, d, R); // z=d>0 outside
  let mono = true, maxSlope = 0, maxLag = 0, prev = Infinity;
  for (let d = 0; d <= a; d += .002) {
    const l = lift(d);
    if (l > prev + 1e-9) mono = false;
    if (d > 0) maxSlope = Math.max(maxSlope, (prev - l) / .002);
    const exact = h + Math.sqrt(R * R - d * d) - R;
    maxLag = Math.max(maxLag, exact - l);
    prev = l;
  }
  chk(`${id} R${R} h${h} endpoints/monotonic`,
    Math.abs(lift(0) - h) < 1e-9 && lift(a + .01) === 0 && mono);
  chk(`${id} R${R} h${h} lift slope bounded (was ${(a / (R - h)).toFixed(2)})`,
    maxSlope < 1.45, `maxSlope=${maxSlope.toFixed(2)}`);
  chk(`${id} R${R} h${h} enveloping lag bounded`,
    maxLag > 0 && maxLag < .11 * h, `lag=${(maxLag * 1000).toFixed(0)}mm`);
}
// Solver: reverse (rear-first) climb at 1.5 m/s, heading 0, v<0.
function climb(id: VehicleId, h: number) {
  const sp = SPECS[id];
  const s = new Suspension(sp.suspHz, sp.suspTravel, sp.wheelbase, sp.track,
    sp.axleF, sp.axleR, sp.wheelHz, id === 'tractor', false);
  let z = 4, travPk = [0, 0, 0, 0], hit = 0, pitch = 0, last: any = null;
  for (let i = 0; i < 8 * 60; i++) {
    s.setBumpInput(wheelBumps(id, sp, 0, z, 0, () => [], () => [plat(h)]));
    const p = s.step(1 / 60, 0, z, 0, () => 0, 0, 0); last = p;
    p.wheels.forEach((w: any, j: number) =>
      travPk[j] = Math.max(travPk[j], w.travel));
    hit = Math.max(hit, p.hitVel);
    pitch = Math.max(pitch, Math.abs(p.pitch));
    z -= 1.5 / 60;
  }
  return { travPk, hit, pitch, endHeave: last.heave };
}
{
  const t = climb('tractor', .286);
  chk('tractor rev veranda: travel/hitVel down, settles on top',
    t.travPk[0] < .13 && t.travPk[2] < .095 && t.hit < 1.25
    && Math.abs(t.endHeave - .286) < .005 && t.pitch > .12,
    `travF=${(t.travPk[0] * 1000).toFixed(0)} travR=${(t.travPk[2] * 1000).toFixed(0)} hit=${t.hit.toFixed(2)} pitch=${(t.pitch * 57.3).toFixed(2)}deg`);
  const tp = climb('tractor', .34);
  chk('tractor rev plinth: no bump-stop slam at 1.5m/s',
    tp.travPk[0] < .152 && tp.hit < 1.45 && Math.abs(tp.endHeave - .34) < .005,
    `travF=${(tp.travPk[0] * 1000).toFixed(0)}/160 hit=${tp.hit.toFixed(2)}`);
  const pk = climb('pickup', .21);
  chk('pickup rev step: travel/hitVel down, settles on top',
    pk.travPk[2] < .104 && pk.hit < 1.5 && Math.abs(pk.endHeave - .21) < .005,
    `travR=${(pk.travPk[2] * 1000).toFixed(0)}/130 hit=${pk.hit.toFixed(2)}`);
}
console.log(fail ? `drive78PorchEnvelope: ${fail} FAIL`
  : 'drive78PorchEnvelope: ALL PASS');
if (fail) process.exit(1);
