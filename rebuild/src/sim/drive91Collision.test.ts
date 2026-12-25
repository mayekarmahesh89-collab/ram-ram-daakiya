// Drive91 lane COLLISION visual response (base Drive90 e364a1d).
// Worst: softstack/bridge-kerb were response-only — Drive90 wing
// wall mounts in obstacle.ts but per-tyre lift measured 0 at kerb
// centre (rock=stone-only, platform=steppable-only): pickup drove
// through .30m visible concrete flat. Haystack plow / sign snap
// changed speed only, no dust/shake. Fix: kerbLiftAt (rockBump,
// gated by the contact law) + scrubFx law (obstacle) wired in
// main onScrub with per-id throttle. Rocks/porch/bridge re-checked.
// Run: node --experimental-strip-types src/sim/drive91Collision.test.ts
declare const process: any;
// @ts-ignore node builtin
import { readFileSync } from 'node:fs';
import { obstacleResponse, scrubFx } from './obstacle.ts';
import { kerbLiftAt, wheelBumps } from './rockBump.ts';
import { SPECS } from './vehicles.ts';
let fails = 0;
const chk = (n: string, ok: boolean, e = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${n} ${e}`); if (!ok) fails++;
};
const near = (a: number, b: number, t = 1e-9) => Math.abs(a - b) <= t;
const main = readFileSync(new URL('../main.ts', import.meta.url), 'utf8');
chk('main wires kerbsNear into both wheelBumps + scrubFx throttle',
  (main.match(/kerbsNear\)/g) ?? []).length >= 2
  && main.includes('scrubFxSeen') && main.includes("fxLaw.kind === 'straw'"));

// Bridge wing wall exactly as registered: capsule r.22, y -.34..30,
// footprintR 1.55+.22=1.77, concrete hard. Segment along z here.
const wing = { x: 0, z: 0, ax: 0, az: -1.55, bx: 0, bz: 1.55, r: .22,
  y0: -.34, y1: .3, material: 'concrete', cls: 'hard',
  thinM: .22, footprintR: 1.77 };
for (const id of ['pickup', 'lorry', 'rpickup', 'thar', 'tractor',
    'truck', 'bus', 'ptruck'] as const) {
  const R = SPECS[id].wheelR;
  chk(`wing kerb ${id} tyre lift = top .30 inside (was 0)`,
    near(kerbLiftAt(id, [wing], 0, 0, R), .3),
    `lift=${kerbLiftAt(id, [wing], 0, 0, R).toFixed(3)} R=${R}`);
}
for (const id of ['sedan', 'auto', 'scooter', 'cycle', 'bike'] as const)
  chk(`wing kerb ${id} blocked => no levitation`,
    kerbLiftAt(id, [wing], 0, 0, SPECS[id].wheelR) === 0);
// Ramp: monotonic approach, zero beyond corner travel, bounded slope.
{
  const R = SPECS.pickup.wheelR, a = Math.sqrt(2 * R * .3 - .09);
  const at = (d: number) => kerbLiftAt('pickup', [wing], .22 + d, 0, R);
  chk('kerb ramp 0 at/after corner travel, >0 inside it',
    at(a) === 0 && at(a + .2) === 0 && at(a * .5) > .05
    && at(.01) > at(a * .5) && at(a * .5) > at(a * .9),
    `a=${a.toFixed(3)} mid=${at(a * .5).toFixed(3)}`);
  let maxSlope = 0;
  for (let d = 0; d < a; d += .005)
    maxSlope = Math.max(maxSlope, Math.abs(at(d + .005) - at(d)) / .005);
  chk('kerb ramp slope bounded (no step-face slam)', maxSlope < 1.6,
    `maxSlope=${maxSlope.toFixed(2)}`);
  chk('kerb lift never stacks (max, not sum)',
    near(kerbLiftAt('pickup', [wing, wing], 0, 0, R), .3));
}
// Parapet / buried stub / wood / thick concrete: no lift, ever.
chk('parapet .88 + culvert .605 no lift (bus)',
  kerbLiftAt('bus', [{ ...wing, y0: .1, y1: .88, r: .25, thinM: .25,
    footprintR: 5.55 }], 0, 0, SPECS.bus.wheelR) === 0
  && kerbLiftAt('bus', [{ ...wing, y0: .1, y1: .605, r: .21,
    thinM: .21, footprintR: 5.61 }], 0, 0, SPECS.bus.wheelR) === 0);
chk('buried abutment top -.02 no lift (pickup)',
  kerbLiftAt('pickup', [{ x: 0, z: 0, hw: .35, hd: .425, rot: 0,
    y0: -.52, y1: -.02, material: 'concrete', cls: 'hard',
    thinM: .35, footprintR: .55 }], 0, 0, SPECS.pickup.wheelR) === 0);
chk('low wood / thick concrete long solid: no lift (gates held)',
  kerbLiftAt('pickup', [{ ...wing, material: 'wood' }], 0, 0,
    SPECS.pickup.wheelR) === 0
  && kerbLiftAt('bus', [{ ...wing, r: .48, thinM: .48 }], 0, 0,
    SPECS.bus.wheelR) === 0);
// Per-tyre: pickup straddling kerb line gets one-side lift (roll),
// other side 0 — suspension solver turns that into body roll.
{
  const sp = SPECS.pickup;
  // heading 0 (+z fwd), left = +x; kerb segment along z at x=track/2
  const k = { ...wing, x: sp.track / 2, ax: sp.track / 2,
    bx: sp.track / 2 };
  const b = wheelBumps('pickup', sp, 0, 0, 0, () => [], () => [],
    () => [k]);
  chk('wheelBumps one-side kerb: FL/RL .30, FR/RR 0 (roll input)',
    near(b[0], .3) && near(b[2], .3) && b[1] === 0 && b[3] === 0,
    `bumps=${b.map(v => v.toFixed(3)).join('/')}`);
  const b0 = wheelBumps('pickup', sp, 0, 0, 0, () => [], () => []);
  chk('wheelBumps without kerbsNear = pre-Drive91 (all 0 here)',
    b0.every(v => v === 0));
}

// scrubFx law: plow continuous, snap burst, kerb scrape; bounded.
const hay = { role: 'softstack', material: 'straw', cls: 'hard' };
const fxHay = scrubFx(hay, 'push', 8)!;
chk('softstack plow FX: straw dust, throttled, small trauma',
  !!fxHay && fxHay.kind === 'straw' && fxHay.dust >= 3
  && fxHay.intervalS === .12 && fxHay.trauma <= .05,
  JSON.stringify(fxHay));
// Trauma equilibrium: add per interval vs decay 1.4/s (chase.ts).
chk('plow trauma equilibrium bounded <.3 (shudder, not crash)',
  fxHay.trauma / (1.4 * fxHay.intervalS) < .3,
  `eq=${(fxHay.trauma / (1.4 * fxHay.intervalS)).toFixed(2)}`);
chk('dung stack FX = earth, crawl/block = no FX',
  scrubFx({ ...hay, material: 'dung' }, 'push', 8)?.kind === 'earth'
  && scrubFx(hay, 'push', .3) === null
  && scrubFx(hay, 'block', 8) === null);
for (const role of ['breakaway', 'baad', 'porchpost', 'milestone',
    'smallprop']) {
  const fx = scrubFx({ role, material: 'wood', cls: 'hard' },
    'push', 8)!;
  chk(`snap FX ${role}: burst, .6s interval, trauma<.25`,
    !!fx && fx.intervalS === .6 && fx.dust >= 5 && fx.trauma < .25);
}
const fxKerb = scrubFx({ material: 'concrete', cls: 'hard' },
  'rollover', 5)!;
chk('kerb mount FX: grey scrape, .35s interval',
  !!fxKerb && fxKerb.kind === 'grey' && fxKerb.intervalS === .35);
chk('ordinary bund/rock/knockable: no FX (lift/visual already)',
  scrubFx({ material: 'earth', cls: 'steppable' }, 'rollover', 8) === null
  && scrubFx({ material: 'stone', cls: 'steppable' }, 'rollover', 8) === null
  && scrubFx({ material: 'burlap', cls: 'climbable' }, 'push', 8) === null);
chk('FX grades with speed, capped',
  scrubFx(hay, 'push', 2)!.dust < scrubFx(hay, 'push', 9)!.dust
  && scrubFx(hay, 'push', 30)!.trauma <= .05
  && scrubFx(hay, 'push', -8)!.kind === 'straw'); // reverse plow too

// Re-verify Ratin list held on this base (no regression by FX/lift).
chk('small white rock h.21 scooter bumps; porchpost pickup snaps',
  obstacleResponse('scooter', { cls: 'steppable', y0: .4, y1: .61,
    footprintR: .24, material: 'stone', thinM: .24 }).response === 'rollover'
  && obstacleResponse('pickup', { cls: 'hard', y0: .286, y1: 2.407,
    footprintR: .06, material: 'wood', thinM: .06,
    role: 'porchpost' }).response === 'push');
chk('house wall still blocks bus; veranda rear-mount held (scrub>0)',
  obstacleResponse('bus', { cls: 'hard', y0: 0, y1: 2.838,
    footprintR: 2, material: 'brick', thinM: .15 }).response === 'block'
  && obstacleResponse('pickup', { cls: 'steppable', y0: 0, y1: .286,
    footprintR: 1.5, material: 'concrete', thinM: .5 },
    undefined, 'rear').response === 'rollover');

console.log(fails ? `drive91Collision: ${fails} FAIL`
  : 'drive91Collision: ALL PASS');
process.exit(fails ? 1 : 0);
