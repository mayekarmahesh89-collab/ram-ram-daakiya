// Drive72 lane05: porch/veranda square-riser climb (Ratin: houses
// still walls for vehicles, tractor rear tyres on porch should climb
// naturally). Destination: src/sim/drive72Porch.test.ts
// Run: node --experimental-strip-types src/sim/drive72Porch.test.ts
declare const process: any;
import { obstacleResponse, stepCapM } from './obstacle.ts';
import { platformLiftAt, wheelBumps } from './rockBump.ts';
import { Suspension } from './suspension.ts';
import { SPECS } from './vehicles.ts';
import { registry, registryContacts, VEHICLE_STEP_OVER_M }
  from '../world/colliders.ts';

let fails = 0;
const chk = (n: string, ok: boolean, e = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${n} ${e}`); if (!ok) fails++;
};
const near = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) <= eps;

// Shipped geometry (buildings.ts HOUSE_COLLIDERS / testLoop.ts).
const veranda = { cls: 'steppable', y0: 0, y1: .286, footprintR: 5.62, material: 'concrete' };
const chabutra = { cls: 'steppable', y0: 0, y1: .32, footprintR: 5.47, material: 'mud' };
const haveliPlinth = { cls: 'steppable', y0: 0, y1: .34, footprintR: 9.12, material: 'mud' };
const peepal = { cls: 'steppable', y0: 0, y1: .39, footprintR: 1.65, material: 'brick' };
const smallStep = { cls: 'steppable', y0: 0, y1: .21, footprintR: 2, material: 'concrete' };
const wall = { cls: 'hard', y0: 0, y1: 2.838, footprintR: 6.26, thinM: .086, material: 'brick' };
const porchMass = { cls: 'hard', y0: 0, y1: 1.56, footprintR: 1.07, thinM: .60, material: 'brick' };
const post = { cls: 'hard', y0: .286, y1: 2.407, footprintR: .06, thinM: .06, material: 'wood' };
const ALL = ['tractor', 'truck', 'pickup', 'auto', 'scooter', 'cycle',
  'sedan', 'lorry', 'bike'] as const;

// --- Step caps are wheel-radius law, not a flat allowance ---
chk('tractor rear cap = abs .36 (0.60*.827 capped)',
  near(stepCapM('tractor', 'rear'), .36));
chk('tractor front cap = abs .36 (0.68*.546 capped, Drive79 laneK)',
  near(stepCapM('tractor', 'front'), .36),
  `cap=${stepCapM('tractor', 'front').toFixed(3)}`);
chk('pickup rear cap > front cap (driven axle)',
  stepCapM('pickup', 'rear') > stepCapM('pickup', 'front'));
chk('sedan front cap > rear cap (FWD)',
  stepCapM('sedan', 'front') > stepCapM('sedan', 'rear'));
chk('pickup/truck rear cap mounts veranda, front cap does not (Drive79)',
  stepCapM('pickup', 'rear') >= .286 && stepCapM('pickup', 'front') < .286
  && stepCapM('truck', 'rear') >= .286 && stepCapM('truck', 'front') < .286);
chk('light gaadi caps below veranda .286 both axles',
  ALL.filter(id => !['tractor', 'pickup', 'truck'].includes(id)).every(id =>
    stepCapM(id, 'front') < .286 && stepCapM(id, 'rear') < .286));

// --- Porch/platform climb: tractor mounts, others see a kerb ---
for (const axle of ['rear', 'front'] as const) {
  const r = obstacleResponse('tractor', veranda, undefined, axle);
  chk(`tractor ${axle}-first mounts veranda .286 (rollover+scrub)`,
    r.response === 'rollover' && r.scrub > .1 && r.scrub < 1,
    `scrub=${r.scrub.toFixed(2)}`);
}
chk('tractor rear scrub < front scrub (bigger tyre, driven)',
  obstacleResponse('tractor', veranda, undefined, 'rear').scrub
  < obstacleResponse('tractor', veranda, undefined, 'front').scrub);
chk('tractor rear mounts chabutra .32 + haveli plinth .34',
  obstacleResponse('tractor', chabutra, undefined, 'rear').response === 'rollover'
  && obstacleResponse('tractor', haveliPlinth, undefined, 'rear').response === 'rollover');
chk('tractor front mounts chabutra .32 (pushed axle, Drive79 cap)',
  obstacleResponse('tractor', chabutra, undefined, 'front').response === 'rollover');
for (const id of ALL) {
  chk(`${id} peepal ring .39 blocks both axles`,
    obstacleResponse(id, peepal, undefined, 'rear').response === 'block'
    && obstacleResponse(id, peepal, undefined, 'front').response === 'block');
  if (!['tractor', 'pickup', 'truck'].includes(id))
    chk(`${id} veranda .286 blocks (visible kerb, small tyre)`,
      obstacleResponse(id, veranda, undefined, 'rear').response === 'block'
      && obstacleResponse(id, veranda, undefined, 'front').response === 'block');
  if (id === 'pickup' || id === 'truck')
    chk(`${id} veranda mounts rear-first, blocks nose-first (Drive79)`,
      obstacleResponse(id, veranda, undefined, 'rear').response === 'rollover'
      && obstacleResponse(id, veranda, undefined, 'front').response === 'block');
}
// Small step .21: pickup/truck climb it either axle (Drive79 caps
// .248/.245 front); the veranda .286 is the rear-first-only case.
for (const id of ['pickup', 'truck'] as const) {
  chk(`${id} rear-first climbs small step .21 + scrub`,
    obstacleResponse(id, smallStep, undefined, 'rear').response === 'rollover'
    && obstacleResponse(id, smallStep, undefined, 'rear').scrub > 0);
  chk(`${id} front-first climbs small step .21`,
    obstacleResponse(id, smallStep, undefined, 'front').response === 'rollover');
}
chk('sedan/scooter small step .21 blocks',
  obstacleResponse('sedan', smallStep, undefined, 'front').response === 'block'
  && obstacleResponse('scooter', smallStep, undefined, 'rear').response === 'block');
// Stacked floor (y0=.29) is not a ground platform: no climb verdict.
chk('stacked slab y0=.29 blocks tractor (gate y0<=.02)',
  obstacleResponse('tractor',
    { cls: 'steppable', y0: .29, y1: .58, footprintR: 5, material: 'concrete' },
    undefined, 'rear').response === 'block');
// Climbable furniture is not a platform.
chk('climbable concrete .286 blocks tractor (cls gate)',
  obstacleResponse('tractor', { ...veranda, cls: 'climbable' },
    undefined, 'rear').response === 'block');

// --- Wall still blocks the body, every vehicle, both directions ---
for (const id of ALL)
  for (const [nm, c] of [['house wall', wall], ['porch mass 1.56', porchMass],
      ['veranda post', post]] as const)
    chk(`${id} ${nm} blocks`,
      obstacleResponse(id, c, undefined, 'rear').response === 'block'
      && obstacleResponse(id, c, undefined, 'front').response === 'block');

// --- Registry scene: veranda + wall behind it (house-local, rot 0).
// Veranda obb centre z=-3.56 hd .96 (edge z=-4.52, wall z=-2.46);
// tractor footprint r .95 reversing tail-first from z=-8 toward wall.
registry.clear();
registry.register({ id: 'house:veranda', x: 0, z: -3.56,
  shape: { kind: 'obb', hw: 5.535, hd: .96, rot: 0 },
  y0: 0, y1: .286, cls: 'steppable', material: 'concrete', stepUp: .35,
  visual: { bounds: [-5.535, -4.52, 5.535, -2.6], src: 'test veranda' } } as any);
registry.register({ id: 'house:wall-back-e', x: 2.087, z: -2.46,
  shape: { kind: 'obb', hw: 3.997, hd: .14, rot: 0 },
  y0: 0, y1: 2.838, cls: 'hard', material: 'brick', stepUp: 0,
  visual: { bounds: [-1.91, -2.6, 6.084, -2.32], src: 'test wall' } } as any);
const vehOpts = (vehicle: string, vehicleAxle: 'front' | 'rear', onScrub?: any) =>
  ({ stepOverM: VEHICLE_STEP_OVER_M, vehicle, vehicleAxle,
     vehicleSpeed: -1, onScrub });
let scrubs = 0;
// Tail footprint circle centre on the veranda edge, reversing:
chk('registry: tractor tail on veranda = scrub, no wall push',
  registryContacts(2, -4.52, .95, undefined, 1.7,
    vehOpts('tractor', 'rear', () => scrubs++)).length === 0 && scrubs === 1);
let pScrubs = 0;
chk('registry: pickup tail on veranda = scrub, no wall push (Drive79)',
  registryContacts(2, -4.52, .95, undefined, 1.7,
    vehOpts('pickup', 'rear', () => pScrubs++)).length === 0 && pScrubs === 1);
chk('registry: pickup nose on veranda = wall (reverse on)',
  registryContacts(2, -4.52, .95, undefined, 1.7,
    vehOpts('pickup', 'front')).length === 1);
// Tail circle pushed to the wall behind the veranda: body stops there.
const wallHits = registryContacts(2, -3.2, .95, undefined, 1.7,
  vehOpts('tractor', 'rear'));
chk('registry: tractor body stops at wall behind veranda',
  wallHits.length === 1 && wallHits[0].id === 'house:wall-back-e',
  `hits=${wallHits.map(h => h.id).join(',')}`);
// No invisible walls: beside the veranda / clear of the house = clear.
chk('registry: beside veranda clear for tractor',
  registryContacts(8, -3.56, .95, undefined, 1.7,
    vehOpts('tractor', 'rear')).length === 0);
chk('registry: hero at veranda still gets climb contact (not ghost)',
  registryContacts(2, -3.56, .35, 0, 1.7, {}).length >= 1);
registry.clear();

// --- Per-tyre lift: exact corner geometry, per-tyre radius ---
const plat = { x: 0, z: 0, hw: 5.535, hd: .96, rot: 0,
  y0: 0, y1: .286, material: 'concrete', cls: 'steppable' };
// Tyre centre approaching edge z=-.96 from outside (z < -.96).
const liftAt = (id: any, R: number, dOut: number, p: any = plat) =>
  platformLiftAt(id, [p], 0, -.96 - dOut, R);
const aRear = Math.sqrt(2 * .827 * .286 - .286 * .286);
const aFront = Math.sqrt(2 * .546 * .286 - .286 * .286);
chk('rear lift zero before corner contact', liftAt('tractor', .827, aRear + .01) === 0);
chk('rear lift full .286 with patch centre inside edge',
  near(platformLiftAt('tractor', [plat], 0, -.9, .827), .286));
chk('rear lift monotonic over corner travel',
  liftAt('tractor', .827, .5) < liftAt('tractor', .827, .25)
  && liftAt('tractor', .827, .25) < liftAt('tractor', .827, .05)
  && liftAt('tractor', .827, .05) < .286);
chk('front corner travel shorter/steeper than rear', aFront < aRear
  && (liftAt('tractor', .546, .05) - liftAt('tractor', .546, .3))
   > (liftAt('tractor', .827, .05) - liftAt('tractor', .827, .3)));
chk('pickup rear tyre lifts full .286 on veranda (Drive79)',
  near(platformLiftAt('pickup', [plat], 0, 0, .364), .286));
chk('blocked vehicle gets no lift (sedan on veranda)',
  platformLiftAt('sedan', [plat], 0, 0, .31) === 0);
chk('peepal .39 gives tractor no lift',
  platformLiftAt('tractor', [{ ...plat, y1: .39, material: 'brick' }],
    0, 0, .827) === 0);
chk('deck/apron .12 gives no lift (heightAt owns it, no double)',
  platformLiftAt('tractor', [{ ...plat, y1: .12 }], 0, 0, .827) === 0);
chk('two platforms max, never stack',
  near(platformLiftAt('tractor', [plat, plat], 0, 0, .827), .286));

// wheelBumps: tractor reversing, rear tyres on veranda, front off.
// Heading 0 (+z front), centre z=-2.2: rear axle z=-3.178 (inside
// veranda z -4.52..-2.6), front axle z=-0.998 (clear, past wall line
// in this lift-only scene — wall contact is the registry test above).
{
  const sp = SPECS.tractor;
  // Integrator fix (lane05 authored unexecuted): tractor wb 2.18 >
  // plat depth 1.92, so rear-inside implies front is on the far
  // corner arc, not 0. z=.02: rear centre -.958 inside (full .286),
  // front centre 1.222, d=.262 past far edge (partial corner lift).
  const b = wheelBumps('tractor', sp, 0, .02, 0, () => [], () => [plat]);
  chk('rear tyres lifted .286 full, front partial corner lift (pitch pose)',
    near(b[2], .286) && near(b[3], .286)
      && b[0] > .15 && b[0] < .25 && near(b[0], b[1]),
    `bumps=[${b.map(v => v.toFixed(3)).join(',')}]`);
  // One-side: platform under right side only -> roll asymmetry.
  const half = { ...plat, x: -2.8, hw: 2.7 }; // covers x<=-0.1 only
  const b2 = wheelBumps('tractor', sp, 0, .02, 0, () => [], () => [half]);
  chk('one-side platform lifts RR full, RL 0 (roll pose)',
    near(b2[3], .286) && b2[2] === 0,
    `bumps=[${b2.map(v => v.toFixed(3)).join(',')}]`);
}

// Suspension solver: crawl-reverse tractor onto veranda at 0.8 m/s.
// Rear tyres mount, body heaves/pitches, contact kept, finite.
{
  const sp = SPECS.tractor, DT = 1 / 60;
  const susp = new Suspension(sp.suspHz, sp.suspTravel, sp.wheelbase,
    sp.track, sp.axleF, sp.axleR, sp.wheelHz, true, false);
  let heavePk = 0, pitchPk = 0, finite = true, contactFrac = 0, n = 0;
  for (let t = 0; t < 4.8; t += DT) {
    const z = -3.5 + .8 * t; // rear axle crosses edge z=-.96 at t~4.4s
    susp.setBumpInput(wheelBumps('tractor', sp, 0, z, 0,
      () => [], () => [plat]));
    const pose = susp.step(DT, 0, z, 0, () => 0, 0, 0);
    heavePk = Math.max(heavePk, pose.heave);
    pitchPk = Math.max(pitchPk, Math.abs(pose.pitch));
    finite = finite && Number.isFinite(pose.heave + pose.pitch + pose.roll);
    contactFrac += pose.wheels.filter((w: any) => w.contact).length / 4;
    n++;
  }
  chk('suspension: body heaves onto porch (rear up)',
    heavePk > .05 && finite, `heavePk=${(heavePk * 1000).toFixed(0)}mm`);
  chk('suspension: pitch follows rear climb', pitchPk > .02,
    `pitchPk=${(pitchPk * 57.3).toFixed(2)}deg`);
  chk('suspension: tyres keep contact through climb',
    contactFrac / n > .8, `contact=${(contactFrac / n).toFixed(2)}`);
}

// --- Scrub law: crawl+throttle wins, coast pays bounded dv ---
{
  const cross = (v0: number, accel: number) => {
    let v = v0, x = 0; const dt = 1 / 240;
    for (let t = 0; t < 30 && x < 2.5; t += dt) {
      const scrub = obstacleResponse('tractor', veranda, v, 'rear').scrub;
      v += (accel - (v > 0 ? scrub : 0)) * dt;
      if (v < 0) v = 0;
      x += v * dt;
      if (v <= .001 && accel <= obstacleResponse('tractor', veranda, .01, 'rear').scrub) break;
    }
    return { exit: v, through: x >= 2.5 };
  };
  chk('tractor feather throttle reverses onto porch from crawl',
    cross(.5, .6).through && cross(.5, .6).exit > .4);
  chk('tractor coast 2m/s mounts porch, bounded dv',
    cross(2, 0).through && cross(2, 0).exit > 1.2,
    `exit=${cross(2, 0).exit.toFixed(2)}`);
}

// --- Regression: farm / rocks / cones / crates / signs unchanged ---
const bund = { cls: 'steppable', y0: 0, y1: .34, footprintR: 22, material: 'earth' };
for (const id of ['tractor', 'truck', 'pickup'] as const)
  chk(`${id} still enters farm over bund`,
    obstacleResponse(id, bund).response === 'rollover');
for (const id of ['auto', 'scooter', 'cycle'] as const)
  chk(`${id} bund still blocks (track gap)`,
    obstacleResponse(id, bund).response === 'block');
const bigStone = { cls: 'steppable', y0: .5, y1: .5 + .87 * .33,
  footprintR: .33, material: 'stone' };
chk('tractor rolls biggest stone, scooter blocks it',
  obstacleResponse('tractor', bigStone).response === 'rollover'
  && obstacleResponse('scooter', bigStone).response === 'block');
registry.clear();
registry.register({ id: 'cone-0:cone', x: 0, z: 0,
  shape: { kind: 'circle', r: .32 }, y0: 0, y1: .75,
  cls: 'pushable', material: 'plastic', knockable: true,
  visual: { bounds: [-.32, -.32, .32, .32], src: 'test cone' } } as any);
let knocks = 0;
chk('cone knocked, never a wall (scooter)',
  registryContacts(0, 0, .35, undefined, 1.7,
    { vehicle: 'scooter', onPushable: () => knocks++ }).length === 0
  && knocks === 1);
registry.clear();
const crate = { cls: 'climbable', y0: 0, y1: .64, footprintR: .61,
  vehiclePushable: true, material: 'wood' };
chk('tractor pushes crate, cycle blocks it',
  obstacleResponse('tractor', crate).response === 'push'
  && obstacleResponse('cycle', crate).response === 'block');
const signPost = { cls: 'hard', y0: 0, y1: 1.25, footprintR: .06,
  thinM: .06, material: 'iron', role: 'breakaway' };
chk('breakaway sign still push-through for tractor',
  obstacleResponse('tractor', signPost).response === 'push');

console.log(fails ? `drive72Porch: ${fails} FAIL` : 'drive72Porch: ALL PASS');
if (fails) process.exit(1);
