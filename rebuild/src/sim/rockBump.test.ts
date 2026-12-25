// Drive60 w07: per-tyre rock suspension gates. Measured through
// the real Suspension solver, not echoed: one rock under FL
// only must compress FL most, move body heave+roll, and leave
// the opposite tyres comparatively alone.
// Run: node --experimental-strip-types src/sim/rockBump.test.ts
declare const process: any;
import { rockLiftAt, rockEnvelope, wheelRockBumps } from './rockBump.ts';
import { Suspension } from './suspension.ts';
import { SPECS } from './vehicles.ts';
let fails = 0;
const chk = (n: string, ok: boolean, e = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${n} ${e}`); if (!ok) fails++;
};
const rock = { x: 0, z: 0, r: .25, y0: .4, y1: .4 + .18, material: 'stone', cls: 'steppable' };
// Profile: peak enveloped at centre, zero at contact radius,
// monotonic falloff, no stacking, blocked vehicle gets no lift.
const peak = rockLiftAt('pickup', [rock], 0, 0, .364);
chk('peak lift enveloped', Math.abs(peak - .18 * rockEnvelope(.364, .18)) < 1e-9
  && peak > .07 && peak < .12, `peak=${(peak * 1000).toFixed(0)}mm`);
chk('zero beyond contact radius',
  rockLiftAt('pickup', [rock], .25 + .6 * .364 + .01, 0, .364) === 0);
chk('monotonic falloff', rockLiftAt('pickup', [rock], .1, 0, .364)
  > rockLiftAt('pickup', [rock], .3, 0, .364));
chk('two rocks max not stack',
  rockLiftAt('pickup', [rock, rock], 0, 0, .364) === peak);
chk('tractor rear envelops more than pickup',
  rockLiftAt('tractor', [rock], 0, 0, .827) < peak);
chk('scooter blocked rock gives no lift',
  rockLiftAt('scooter', [{ ...rock, y1: .4 + .29 }], 0, 0, .23) === 0);
chk('non-stone / huge solid ignored',
  rockLiftAt('pickup', [{ ...rock, material: 'mud' }], 0, 0, .364) === 0
  && rockLiftAt('pickup', [{ ...rock, r: 2 }], 0, 0, .364) === 0);
// Drive pickup at 6 m/s, rock centred on FL tyre path only.
{
  const sp = SPECS.pickup, DT = 1 / 60;
  const susp = new Suspension(sp.suspHz, sp.suspTravel, sp.wheelbase,
    sp.track, sp.axleF, sp.axleR, sp.wheelHz, false, false);
  const rocks = [{ ...rock, x: sp.track / 2, z: 6, y0: 0, y1: .18 }];
  let trPk = [0, 0, 0, 0], rollPk = 0, heavePk = 0, loadDiffPk = 0;
  for (let t = 0; t < 2.5; t += DT) {
    const z = 6 * t;
    susp.setBumpInput(wheelRockBumps('pickup', sp, 0, z, 0, () => rocks));
    const pose = susp.step(DT, 0, z, 0, () => 0, 0, 0);
    pose.wheels.forEach((w, i) =>
      trPk[i] = Math.max(trPk[i], Math.abs(w.travel)));
    rollPk = Math.max(rollPk, Math.abs(pose.roll));
    heavePk = Math.max(heavePk, pose.heave);
    loadDiffPk = Math.max(loadDiffPk, pose.loads[0] - pose.loads[1]);
  }
  const mm = (v: number) => (v * 1000).toFixed(0) + 'mm';
  chk('FL tyre compresses over rock', trPk[0] > .04, `FL=${mm(trPk[0])}`);
  chk('opposite tyres comparatively alone',
    trPk[1] < trPk[0] * .65 && trPk[3] < trPk[0] * .65,
    `travelPk=[${trPk.map(mm).join(',')}]`);
  chk('body heaves and rolls accordingly',
    heavePk > .008 && rollPk > .004,
    `heave=${mm(heavePk)} roll=${(rollPk * 57.3).toFixed(2)}deg`);
  chk('FL load rises vs FR', loadDiffPk > .05, `dLoad=${loadDiffPk.toFixed(2)}`);
}
// Auto centre front: rock on centreline lifts both front
// corners equally (one physical tyre), rears stay near zero.
{
  const sp = SPECS.auto;
  const rocks = [{ ...rock, x: 0, z: sp.axleF, y0: 0, y1: .15 }];
  const b = wheelRockBumps('auto', sp, 0, 0, 0, () => rocks);
  chk('auto centre-front rock equal pair',
    b[0] > .06 && b[0] === b[1] && b[2] < b[0] * .3 && b[3] < b[0] * .3,
    `bumps=[${b.map(v => (v * 1000).toFixed(0)).join(',')}]mm`);
}
// Drive63 lane06 datum identity: bump lift is a function of the
// stone's exposed height only — same stone in a depression, on
// grade, or on raised ground lifts identically, and a stone that
// blocks (collider law) lifts exactly zero at every datum.
// Before: 18cm stone lifted scooter 163mm on low ground, 0 raised.
for (const h of [.14, .18, .29])
  for (const id of ['tractor', 'pickup', 'scooter', 'sedan'] as const) {
    const lifts = [-.4, 0, .4].map(y0 => rockLiftAt(id,
      [{ x: 0, z: 0, r: .25, y0, y1: y0 + h, material: 'stone', cls: 'steppable' }],
      0, 0, SPECS[id].wheelR));
    chk(`datum-invariant lift h=${h} ${id}`,
      Math.max(...lifts) - Math.min(...lifts) < 1e-9,
      `lifts=[${lifts.map(v => (v * 1000).toFixed(0)).join(',')}]mm`);
  }
// Drive79 laneN: 18cm is a SMALL rock — scooter bumps it with
// per-tyre lift at any datum (was wall+0); 29cm boulder still
// blocks with zero levitation.
chk('scooter 18cm small rock: lift at any datum, 29cm none',
  [-.4, 0, .4].every(y0 => rockLiftAt('scooter',
    [{ x: 0, z: 0, r: .21, y0, y1: y0 + .18, material: 'stone', cls: 'steppable' }],
    0, 0, SPECS.scooter.wheelR) > .03)
  && rockLiftAt('scooter',
    [{ x: 0, z: 0, r: .33, y0: 0, y1: .29, material: 'stone', cls: 'steppable' }],
    0, 0, SPECS.scooter.wheelR) === 0);
chk('tractor 14cm rock: per-tyre lift, not a stop',
  rockLiftAt('tractor',
    [{ x: 0, z: 0, r: .16, y0: -.4, y1: -.26, material: 'stone', cls: 'steppable' }],
    0, 0, SPECS.tractor.wheelR) > .03);
chk('pickup 14cm rock below datum lifts like on grade',
  Math.abs(rockLiftAt('pickup',
    [{ x: 0, z: 0, r: .16, y0: -.4, y1: -.26, material: 'stone', cls: 'steppable' }], 0, 0, SPECS.pickup.wheelR)
  - rockLiftAt('pickup',
    [{ x: 0, z: 0, r: .16, y0: 0, y1: .14, material: 'stone', cls: 'steppable' }], 0, 0, SPECS.pickup.wheelR)) < 1e-9);

// Drive64 lane05 enveloping: fraction reaching the centre grows
// with h/R (small stones swallowed, axle-height stones climbed). Was height-blind .84 on
// the pickup: 8cm stone = 67mm lift / 61mm travel @25km/h, 29cm
// stone = 243mm lift, both stops saturated, 9-10 droop-hang
// frames, sink -25mm.
chk('envelope grows with h/R, small stone mostly swallowed',
  rockEnvelope(.364, .08) < .4
  && rockEnvelope(.364, .08) < rockEnvelope(.364, .29)
  && rockEnvelope(.827, .29) < rockEnvelope(.364, .29)
  && .08 * rockEnvelope(.364, .08) < .03
  && .29 * rockEnvelope(.364, .29) < .29,
  `env08=${rockEnvelope(.364, .08).toFixed(2)} env29=${rockEnvelope(.364, .29).toFixed(2)}`);
// Solver gates, realistic placed stones (r = h/.87, testLoop),
// FL path at 25km/h: contact never lost, patch never sinks past
// the -5mm contact clamp (12mm allowance), stones up to 14cm
// never reach the bump stop. Lorry h=.29 excluded: stone taller
// than its axle, slam is the honest answer there.
for (const id of ['pickup', 'truck', 'tractor', 'lorry', 'sedan', 'auto'] as const)
  for (const h of [.08, .14, .20, .29]) {
    if ((id === 'sedan' && h > .14) || (id === 'auto' && h > .20)
      || (id === 'lorry' && h > .20)) continue; // blocked / axle-height
    const sp = SPECS[id], DT = 1 / 60, speed = 25 / 3.6;
    const wx = id === 'auto' ? 0 : sp.track / 2;
    const rocks = [{ x: wx, z: 8, r: h / .87, y0: 0, y1: h,
      material: 'stone', cls: 'steppable' }];
    const susp = new Suspension(sp.suspHz, sp.suspTravel, sp.wheelbase,
      sp.track, sp.axleF, sp.axleR, sp.wheelHz, id === 'tractor', id === 'auto');
    const ht = sp.track / 2, htF = id === 'auto' ? 0 : ht;
    const offs = [[htF, sp.axleF], [-htF, sp.axleF], [ht, sp.axleR], [-ht, sp.axleR]];
    let noC = 0, sink = 0, sat = 0, trPk = 0, hitPk = 0;
    for (let t = 0; t < 16 / speed + 2.5; t += DT) {
      const z = speed * t;
      const bumps = wheelRockBumps(id, sp, 0, z, 0, () => rocks);
      susp.setBumpInput(bumps);
      const pose = susp.step(DT, 0, z, 0, () => 0, 0, 0);
      hitPk = Math.max(hitPk, pose.hitVel);
      pose.wheels.forEach((w, i) => {
        if (!w.contact) noC++;
        if (w.travel >= sp.suspTravel - 1e-6) sat++;
        trPk = Math.max(trPk, w.travel);
        const err = pose.heave - pose.pitch * offs[i][1]
          + pose.roll * offs[i][0] + w.travel - Math.min(.3, bumps[i]);
        if (t > .5) sink = Math.min(sink, err);
      });
    }
    chk(`${id} rock h=${h} @25 contact/sink${h <= .14 ? '/no-stop' : ''}`,
      noC === 0 && sink > -.012 && (h > .14 || sat === 0),
      `noC=${noC} sink=${(sink * 1000).toFixed(0)}mm sat=${sat} trPk=${(trPk * 1000).toFixed(0)}mm hit=${hitPk.toFixed(2)}`);
    if (id === 'pickup' && h === .08)
      chk('pickup small rock is a thump, not a slam',
        trPk < .04 && hitPk < 1.0,
        `trPk=${(trPk * 1000).toFixed(0)}mm hit=${hitPk.toFixed(2)}`);
  }

console.log(fails ? `rockBump: ${fails} FAIL` : 'rockBump: ALL PASS');
if (fails) process.exit(1);
