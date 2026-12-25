// Drive59 w05: reconciled rocks/farm collider gates (w11 obstacle +
// w12 stepOver cases). Run:
//   node --experimental-strip-types src/sim/obstacle.test.ts
declare const process: any;
import { obstacleResponse, obstacleHeight, knockScrub, scrubAtSpeed } from './obstacle.ts';
import { registry, registryContacts, VEHICLE_STEP_OVER_M } from '../world/colliders.ts';

let fails = 0;
const chk = (name: string, ok: boolean, extra = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${extra}`);
  if (!ok) fails++;
};
const bund = { cls: 'steppable', y0: 0, y1: .34, footprintR: 22, material: 'earth' };
const khal = { cls: 'steppable', y0: 0, y1: .32, footprintR: 3.7, material: 'earth' };
const rock = { cls: 'hard', y0: 0, y1: .25, footprintR: .18, material: 'stone' };
// Biggest scattered stone (.87*.33=.29) sitting on raised terrain:
// absolute y1 .79 must not block — height above base is the law (w12).
const bigStoneRaised = { cls: 'steppable', y0: .5, y1: .5 + .87 * .33,
  footprintR: .33, material: 'stone' };
const kerb = { cls: 'hard', y0: 0, y1: .17, footprintR: .31, material: 'concrete' };
const crate = { cls: 'climbable', y0: 0, y1: .64, footprintR: .61, vehiclePushable: true, material: 'wood' };
const sacks = { cls: 'hard', y0: 0, y1: .85, footprintR: .9, vehiclePushable: true, material: 'burlap' };
const charpai = { cls: 'climbable', y0: 0, y1: .53, footprintR: 1.06, vehiclePushable: true, material: 'wood' };
const handpump = { cls: 'hard', y0: 0, y1: 1.43, footprintR: .71, vehiclePushable: true, material: 'iron' };
const dung = { cls: 'hard', y0: 0, y1: 1.2, footprintR: 1.19, vehiclePushable: true, material: 'dung' };
const chabutra = { cls: 'steppable', y0: 0, y1: .32, footprintR: 5.5, material: 'mud' };
const plinth = { cls: 'steppable', y0: 0, y1: .34, footprintR: 9.1, material: 'mud' };
const peepalRing = { cls: 'steppable', y0: 0, y1: .39, footprintR: 1.65, material: 'brick' };
const pole = { cls: 'hard', y0: 0, y1: 7, footprintR: .12, material: 'wood' };
const house = { cls: 'hard', y0: 0, y1: 3, footprintR: 4, material: 'brick' };
const houseWallOnPlinth = { cls: 'hard', y0: .34, y1: 6.9, footprintR: 3.6, material: 'brick' };
const haystack = { cls: 'hard', y0: 0, y1: 3.2, footprintR: 1.69, material: 'straw' };
const apron = { cls: 'steppable', y0: 0, y1: .12, footprintR: 5, material: 'concrete' };

// CASE farm entry: truck/tractor (and pickup) over the bund, scrub
// graded, never a wall-stop, never free.
for (const id of ['tractor', 'truck', 'pickup'] as const) {
  const r = obstacleResponse(id, bund);
  chk(`${id} enters farm over bund`, r.response === 'rollover' && r.scrub > 0 && r.scrub < 1,
    `scrub=${r.scrub.toFixed(2)}`);
  chk(`${id} crosses khal bank`, obstacleResponse(id, khal).response === 'rollover');
}
// CASE scooter/auto use gap: bund itself blocks them.
for (const id of ['auto', 'scooter', 'cycle'] as const)
  chk(`${id} bund blocks (use track gap)`,
    obstacleResponse(id, bund).response === 'block');
chk('tractor bund scrub < pickup (mass pays)',
  obstacleResponse('tractor', bund).scrub < obstacleResponse('pickup', bund).scrub);
chk('truck bund scrub < tractor (5200kg)',
  obstacleResponse('truck', bund).scrub < obstacleResponse('tractor', bund).scrub);

// CASE small rocks don't stop tractor/truck.
for (const id of ['tractor', 'truck', 'pickup'] as const) {
  chk(`${id} rolls small rock`, obstacleResponse(id, rock).response === 'rollover');
  chk(`${id} rolls biggest stone on raised terrain`,
    obstacleResponse(id, bigStoneRaised).response === 'rollover');
}
chk('scooter .25 rock blocks', obstacleResponse('scooter', rock).response === 'block');
chk('auto biggest stone blocks', obstacleResponse('auto', bigStoneRaised).response === 'block');
chk('auto rolls kerb', obstacleResponse('auto', kerb).response === 'rollover');
chk('legacy slab free for all',
  obstacleResponse('scooter', apron).response === 'rollover'
  && obstacleResponse('scooter', apron).scrub === 0);

// CASE crates push (heavy), light blocks; tall pushable-flagged
// solids (handpump/dung) stay walls — no driving through iron.
for (const id of ['tractor', 'truck', 'pickup'] as const) {
  chk(`${id} pushes crate`, obstacleResponse(id, crate).response === 'push');
  chk(`${id} pushes sacks`, obstacleResponse(id, sacks).response === 'push');
  chk(`${id} pushes charpai`, obstacleResponse(id, charpai).response === 'push');
  chk(`${id} handpump still blocks`, obstacleResponse(id, handpump).response === 'block');
  chk(`${id} dung stack still blocks`, obstacleResponse(id, dung).response === 'block');
}
chk('cycle crate blocks', obstacleResponse('cycle', crate).response === 'block');
chk('auto sacks block', obstacleResponse('auto', sacks).response === 'block');
chk('scooter crate blocks', obstacleResponse('scooter', crate).response === 'block');

// CASE houses still block. Drive72 lane05: built platforms are
// square risers judged by leading-tyre radius — tractor (rear
// R .827, default driven axle) mounts chabutra/plinth, every
// other gaadi still meets a kerb, peepal ring blocks everyone.
for (const id of ['tractor', 'truck', 'pickup', 'auto', 'scooter', 'cycle'] as const) {
  chk(`${id} house blocks`, obstacleResponse(id, house).response === 'block');
  chk(`${id} house wall on plinth blocks`,
    obstacleResponse(id, houseWallOnPlinth).response === 'block');
  chk(`${id} pole blocks`, obstacleResponse(id, pole).response === 'block');
  chk(`${id} haystack blocks`, obstacleResponse(id, haystack).response === 'block');
  chk(`${id} brick peepal ring blocks`, obstacleResponse(id, peepalRing).response === 'block');
  if (id === 'tractor') {
    chk('tractor mounts mud chabutra rear-first (Drive72)',
      obstacleResponse(id, chabutra).response === 'rollover');
    chk('tractor mounts mud plinth rear-first (Drive72)',
      obstacleResponse(id, plinth).response === 'rollover');
  } else if (id === 'pickup') {
    // Drive91 lane-porch: tyre sync .364->.397, rear cap .326
    // mounts chabutra .32 rear-first; plinth .34 still blocks.
    chk('pickup mounts mud chabutra rear-first (Drive91)',
      obstacleResponse(id, chabutra).response === 'rollover');
    chk('pickup mud plinth blocks', obstacleResponse(id, plinth).response === 'block');
  } else {
    chk(`${id} mud chabutra blocks`, obstacleResponse(id, chabutra).response === 'block');
    chk(`${id} mud plinth blocks`, obstacleResponse(id, plinth).response === 'block');
  }
}

// Registry integration: bund capsule split at a track gap (testLoop
// registers full-height runs only). Scooter/auto: wall at the bund,
// nothing at the gap. Tractor: scrub at the bund, nothing at gap.
// No-vehicle caller: legacy wall (hero/NPC law untouched).
registry.clear();
const bundRun = (id: string, ax: number, bx: number) =>
  registry.register({ id, x: (ax + bx) / 2, z: 0,
    shape: { kind: 'capsule2d', ax: ax - (ax + bx) / 2, az: 0,
      bx: bx - (ax + bx) / 2, bz: 0, r: .85 },
    y0: 0, y1: .34, cls: 'steppable', material: 'earth', stepUp: .35,
    visual: { bounds: [ax - .85, -.85, bx + .85, .85], src: 'test bund' } } as any);
bundRun('field-0:bund-0', -20, -3);   // gap x in (-3, 3): no capsule
bundRun('field-0:bund-0-2', 3, 20);
let scrubs = 0;
const tractorHits = registryContacts(-10, 0, .95, undefined, 1.7,
  { vehicle: 'tractor', onScrub: () => scrubs++ });
chk('registry: tractor at bund = scrub, no wall',
  tractorHits.length === 0 && scrubs === 1, `hits=${tractorHits.length} scrubs=${scrubs}`);
chk('registry: truck at bund = no wall',
  registryContacts(10, 0, 1.1, undefined, 1.7, { vehicle: 'truck' }).length === 0);
chk('registry: scooter at bund = wall',
  registryContacts(-10, 0, .35, undefined, 1.7, { vehicle: 'scooter' }).length === 1);
chk('registry: auto at bund = wall',
  registryContacts(10, 0, .75, undefined, 1.7, { vehicle: 'auto' }).length === 1);
chk('registry: scooter through gap = clear',
  registryContacts(0, 0, .35, undefined, 1.7, { vehicle: 'scooter' }).length === 0);
chk('registry: auto through gap = clear',
  registryContacts(0, 0, .75, undefined, 1.7, { vehicle: 'auto' }).length === 0);
chk('registry: no vehicle = legacy wall',
  registryContacts(-10, 0, .35).length === 1);
// Crate + house through the registry, not just the pure law.
registry.register({ id: 'crate@0,10:crate', x: 0, z: 10,
  shape: { kind: 'obb', hw: .43, hd: .43, rot: 0 },
  y0: 0, y1: .64, cls: 'climbable', material: 'wood', stepUp: .64,
  vehiclePushable: true,
  visual: { bounds: [-.43, 9.57, .43, 10.43], src: 'test crate' } } as any);
registry.register({ id: 'house@20,10:walls', x: 20, z: 10,
  shape: { kind: 'obb', hw: 3, hd: 2.5, rot: 0 },
  y0: 0, y1: 3, cls: 'hard', material: 'brick', stepUp: 0,
  visual: { bounds: [17, 7.5, 23, 12.5], src: 'test house' } } as any);
let pushScrubs = 0;
chk('registry: truck pushes crate (scrub, no wall)',
  registryContacts(0, 10, 1.1, undefined, 1.7,
    { vehicle: 'truck', onScrub: () => pushScrubs++ }).length === 0 && pushScrubs === 1);
chk('registry: scooter crate = wall',
  registryContacts(0, 10, .35, undefined, 1.7, { vehicle: 'scooter' }).length === 1);
chk('registry: truck house = wall',
  registryContacts(20, 10, 1.1, undefined, 1.7, { vehicle: 'truck' }).length === 1);
registry.clear();

// Drive62 lane04: knockable crate/sacks — every vehicle knocks and
// pays scrub (light gaadi no longer wall-stop), hero climb is not a
// shove, no-onPushable callers (NPCs) keep the old wall law.
chk('knockScrub: cycle pays on sacks', knockScrub('cycle', sacks) > 0);
// Drive71 lane10: knockable scrub is a graded shove, below the
// bulldoze pushScrub (prop moves away; see obstacle.ts).
chk('knockScrub: truck crate graded below push scrub',
  knockScrub('truck', crate) > 0
  && knockScrub('truck', crate) < obstacleResponse('truck', crate).scrub);
chk('knockScrub: scooter pays more than truck',
  knockScrub('scooter', crate) > knockScrub('truck', crate));
registry.register({ id: 'crate@0,20:crate', x: 0, z: 20,
  shape: { kind: 'obb', hw: .43, hd: .43, rot: 0 },
  y0: 0, y1: .64, cls: 'climbable', material: 'wood', stepUp: .64,
  vehiclePushable: true, knockable: true,
  visual: { bounds: [-.43, 19.57, .43, 20.43], src: 'test crate' } } as any);
registry.register({ id: 'sacks@10,20:sacks', x: 10, z: 20,
  shape: { kind: 'obb', hw: .75, hd: .5, rot: 0 },
  y0: 0, y1: .85, cls: 'hard', material: 'burlap', stepUp: 0,
  vehiclePushable: true, knockable: true,
  visual: { bounds: [9.25, 19.5, 10.75, 20.5], src: 'test sacks' } } as any);
let knocks = 0, kScrub = 0;
const knockOpts = (vehicle: string) => ({ vehicle,
  onPushable: () => knocks++,
  onScrub: (_c: any, scrub: number) => { kScrub = scrub; } });
chk('registry: scooter knocks crate (no wall, scrub paid)',
  registryContacts(0, 20, .35, undefined, 1.7, knockOpts('scooter')).length === 0
  && knocks === 1 && kScrub > 0);
chk('registry: cycle knocks sacks (no wall)',
  registryContacts(10, 20, .3, undefined, 1.7, knockOpts('cycle')).length === 0
  && knocks === 2);
chk('registry: NPC (no onPushable) still blocked by crate',
  registryContacts(0, 20, .35, undefined, 1.7,
    { skipLowSteppable: true }).length === 1);
chk('registry: hero step-up on crate is climb, not knock',
  registryContacts(0, 20, .35, 0, 1.7,
    { onPushable: () => knocks++ }).length === 1 && knocks === 2);
chk('registry: hero shoves sacks (knock, no wall)',
  registryContacts(10, 20, .35, 0, 1.7,
    { onPushable: () => knocks++ }).length === 0 && knocks === 3);
registry.clear();

// Drive63 lane06 rock datum flip: same stone, any terrain datum
// (depression / grade / raised) = same response + same scrub.
// Before: absolute y1<=.2 bypass made an 18cm stone free-rollover
// for scooter/sedan on low ground, a wall on raised ground, and a
// 29cm stone below datum free (scrub 0) for everyone.
for (const h of [.10, .14, .18, .29])
  for (const id of ['tractor', 'pickup', 'scooter', 'sedan', 'auto', 'cycle'] as const) {
    const rs = [-.4, 0, .4].map(y0 => obstacleResponse(id,
      { cls: 'steppable', y0, y1: y0 + h, footprintR: .25, material: 'stone' }));
    chk(`datum-invariant stone h=${h} ${id}`,
      rs.every(r => r.response === rs[0].response
        && Math.abs(r.scrub - rs[0].scrub) < 1e-9),
      rs.map(r => `${r.response}/${r.scrub.toFixed(2)}`).join(' '));
  }
chk('obstacleHeight stone = span at any datum',
  obstacleHeight({ cls: 'steppable', y0: -.4, y1: -.22, footprintR: .25, material: 'stone' }) === .18
  || Math.abs(obstacleHeight({ cls: 'steppable', y0: -.4, y1: -.22, footprintR: .25, material: 'stone' }) - .18) < 1e-9);
// Small rock (<~15cm): tractor/pickup roll over, graded scrub
// (Drive79 laneN: was scrub 0 = free), any datum.
for (const id of ['tractor', 'pickup'] as const)
  for (const y0 of [-.4, 0, .4]) {
    const r = obstacleResponse(id, { cls: 'steppable', y0, y1: y0 + .14, footprintR: .16, material: 'stone' });
    chk(`${id} rolls 14cm rock y0=${y0} (no full stop)`,
      r.response === 'rollover' && r.scrub > 0 && r.scrub < .2);
  }
// Large rock (29cm, biggest scattered): light gaadi blocks,
// tractor/pickup roll over but pay scrub — honestly, any datum.
for (const id of ['scooter', 'sedan', 'auto', 'cycle'] as const)
  chk(`${id} 29cm rock blocks below datum`,
    obstacleResponse(id, { cls: 'steppable', y0: -.4, y1: -.11, footprintR: .33, material: 'stone' }).response === 'block');
for (const id of ['tractor', 'pickup'] as const) {
  const r = obstacleResponse(id, { cls: 'steppable', y0: -.4, y1: -.11, footprintR: .33, material: 'stone' });
  chk(`${id} 29cm rock below datum rolls + scrubs`, r.response === 'rollover' && r.scrub > .15,
    `scrub=${r.scrub.toFixed(2)}`);
}
// Ford kerb identity (span .19 seat-true): auto climbs, scooter blocks.
chk('auto climbs ford kerb .19', obstacleResponse('auto',
  { cls: 'steppable', y0: -.36, y1: -.17, footprintR: .31, material: 'stone' }).response === 'rollover');
chk('scooter ford kerb .19 blocks', obstacleResponse('scooter',
  { cls: 'steppable', y0: -.36, y1: -.17, footprintR: .31, material: 'stone' }).response === 'block');
// Ground slabs keep the datum bypass: concrete apron/deck free.
chk('concrete deck below datum still free', obstacleResponse('scooter',
  { cls: 'steppable', y0: -.3, y1: .1, footprintR: 5, material: 'concrete' }).response === 'rollover');
// Registry path exactly as main.ts vehicle resolve calls it
// (stepOverM + vehicle): stone must reach obstacleResponse, not
// be pre-skipped as a ground slab on low ground.
for (const [id, h, y0, wantWall] of [
  // Drive79 laneN: scooter h.18 small stone bumps, not wall.
  ['scooter', .18, 0, false], ['scooter', .18, .4, false],
  ['scooter', .29, -.4, true], ['tractor', .14, 0, false],
  ['tractor', .14, -.4, false], ['pickup', .14, .4, false],
] as const) {
  registry.clear();
  registry.register({ id: 'stone-0:stone', x: 0, z: 0,
    shape: { kind: 'circle', r: .25 }, y0, y1: y0 + h,
    cls: 'steppable', material: 'stone', stepUp: .35,
    visual: { bounds: [-.25, -.25, .25, .25], src: 'test stone' } } as any);
  const hits = registryContacts(0, 0, .35, undefined, 1.7,
    { skipRole: 'animal', stepOverM: VEHICLE_STEP_OVER_M, vehicle: id });
  chk(`registry ${id} stone h=${h} y0=${y0} wall=${wantWall}`,
    (hits.length > 0) === wantWall, `hits=${hits.length}`);
}
registry.clear();

// Drive64 lane18: breakaway road furniture. Sign post/board and
// ford post push-through + scrub for EVERY gaadi (never wall),
// graded by mass; untagged/thick/tall/wall-shaped still block;
// hero/NPC (no vehicle) still hard-blocked via registry.
const signPost = { cls: 'hard', y0: 0, y1: 1.25, footprintR: .06,
  thinM: .06, material: 'iron', role: 'breakaway' };
const signBoard = { cls: 'hard', y0: .85, y1: 1.65, footprintR: .63,
  thinM: .05, material: 'iron', role: 'breakaway' };
const fordPost = { cls: 'hard', y0: 0, y1: .95, footprintR: .09,
  thinM: .09, material: 'concrete', role: 'breakaway' };
for (const id of ['tractor','truck','pickup','auto','scooter','cycle','sedan','lorry','bike'] as const)
  for (const [nm, c] of [['signPost',signPost],['signBoard',signBoard],['fordPost',fordPost]] as const) {
    const r = obstacleResponse(id, c);
    chk(`${id} breakaway ${nm} push+scrub`, r.response === 'push' && r.scrub > 0 && r.scrub <= 2.2,
      `scrub=${r.scrub.toFixed(2)}`);
  }
chk('breakaway scrub: cycle > scooter > truck',
  obstacleResponse('cycle', signPost).scrub > obstacleResponse('scooter', signPost).scrub
  && obstacleResponse('scooter', signPost).scrub > obstacleResponse('truck', signPost).scrub);
chk('untagged sign post still blocks (fail-safe)',
  obstacleResponse('truck', { ...signPost, role: undefined }).response === 'block');
chk('breakaway without thinM blocks (fail-safe)',
  obstacleResponse('truck', { ...signPost, thinM: undefined }).response === 'block');
chk('mis-tagged house wall blocks (footprint cap)',
  obstacleResponse('truck', { cls:'hard', y0:0, y1:2.84, footprintR:6.26,
    thinM:.086, material:'brick', role:'breakaway' }).response === 'block');
chk('mis-tagged pole blocks (thin cap .12>.10)',
  obstacleResponse('truck', { ...pole, thinM:.12, role:'breakaway' }).response === 'block');
chk('mis-tagged ladder rail blocks (span cap)',
  obstacleResponse('truck', { cls:'hard', y0:0, y1:3.8, footprintR:.48,
    thinM:.055, material:'wood', role:'breakaway' }).response === 'block');
// Parcels 1.28m: over PUSH_MAX_TOP so obstacle push law alone would
// block — knockable routing (registry) + knockScrub is the law.
const parcels = { cls:'hard', y0:0, y1:1.28, footprintR:.96,
  vehiclePushable:true, material:'cardboard' };
chk('parcels knockScrub pays, capped', knockScrub('scooter', parcels) > 0
  && knockScrub('scooter', parcels) <= 2.2);
registry.clear();
registry.register({ id:'curve-sign-x:post', x:0, z:0,
  shape:{kind:'circle',r:.06}, y0:0, y1:1.25, cls:'hard',
  material:'iron', role:'breakaway',
  visual:{bounds:[-.06,-.06,.06,.06],src:'test sign post'} } as any);
registry.register({ id:'dakghar-forecourt:parcels', x:10, z:0,
  shape:{kind:'obb',hw:.75,hd:.6,rot:0}, y0:0, y1:1.28, cls:'hard',
  material:'cardboard', vehiclePushable:true, knockable:true,
  visual:{bounds:[9.25,-.6,10.75,.6],src:'test parcels'} } as any);
let bScrubs=0, bKnocks=0;
chk('registry: scooter through sign post = scrub, no wall',
  registryContacts(0,0,.35,undefined,1.7,{vehicle:'scooter',
    onScrub:()=>bScrubs++}).length===0 && bScrubs===1);
chk('registry: hero at sign post = wall (no vehicle)',
  registryContacts(0,0,.35,0,1.7,{}).length===1);
chk('registry: scooter knocks parcels = no wall',
  registryContacts(10,0,.35,undefined,1.7,{vehicle:'scooter',
    onPushable:()=>bKnocks++, onScrub:()=>bScrubs++}).length===0 && bKnocks===1);
chk('registry: NPC at parcels = wall (no onPushable)',
  registryContacts(10,0,.35,undefined,1.7,{skipLowSteppable:true}).length===1);
registry.clear();

// Drive65 laneH: speed-aware scrub. Crossing sim replicates main.ts:
// scrub decel every substep while closing/overlapping, contact
// travel L = obstacle width + footprint length (nose contact ->
// tail centre past obstacle centre). Entry speeds 0.5..14 m/s.
{
  const sign = { cls:'hard', y0:0, y1:1.25, footprintR:.06, thinM:.06,
    material:'iron', role:'breakaway' };
  // Legacy/classification invariance: no speed = raw scrub, and
  // response class never flips with speed.
  chk('scrubAtSpeed legacy absent speed = raw',
    scrubAtSpeed(2.2) === 2.2 && scrubAtSpeed(2.2, NaN) === 2.2);
  chk('scrubAtSpeed 0 at standstill, monotonic, ->raw at speed',
    scrubAtSpeed(2.2, 0) === 0 && scrubAtSpeed(2.2, 1) < scrubAtSpeed(2.2, 5)
    && scrubAtSpeed(2.2, 5) < scrubAtSpeed(2.2, 14)
    && scrubAtSpeed(2.2, 14) > 1.9 && scrubAtSpeed(2.2, -5) === scrubAtSpeed(2.2, 5));
  for (const v of [0, .5, 2, 8, 25]) {
    chk(`class speed-invariant @${v}m/s (house/pole block, bund/rock/sign pass)`,
      obstacleResponse('truck', house, v).response === 'block'
      && obstacleResponse('truck', pole, v).response === 'block'
      && obstacleResponse('truck', bund, v).response === 'rollover'
      && obstacleResponse('pickup', rock, v).response === 'rollover'
      && obstacleResponse('scooter', sign, v).response === 'push');
  }
  // Crossing: decel re-read at current speed each substep, as main.
  const cross = (scrubAt: (v: number) => number, L: number,
      v0: number, accel = 0) => {
    let v = v0, x = 0; const dt = 1 / 240;
    for (let t = 0; t < 30 && x < L; t += dt) {
      v += (accel - (v > 0 ? scrubAt(v) : 0)) * dt;
      if (v < 0) v = 0;
      x += v * dt;
      if (v <= .001 && accel <= scrubAt(.01)) break;
    }
    return { exit: v, dist: x, through: x >= L };
  };
  const speeds = [.5, 1, 2, 4, 8, 14];
  // Crawl bulldoze: full-throttle light gaadi must get THROUGH
  // knockable/breakaway props (was: auto pinned on crate, scooter
  // net ~0 on sacks, cycle net 0 on sign post).
  const bulldoze: [string, (v: number) => number, number, number][] = [
    ['auto full-throttle through crate', v => knockScrub('auto', crate, v), 2.7, 1.55],
    ['scooter full-throttle through sacks', v => knockScrub('scooter', sacks, v), 2.5, 2.14],
    ['scooter feather (1.0) through sacks', v => knockScrub('scooter', sacks, v), 2.5, 1.0],
    ['cycle through sign post', v => obstacleResponse('cycle', sign, v).scrub, 1.5, 2.2],
    ['truck feather (.6) over farm bund', v => obstacleResponse('truck', bund, v).scrub, 6.15, .6],
    ['tractor feather (.6) over farm bund', v => obstacleResponse('tractor', bund, v).scrub, 3.6, .6],
  ];
  for (const [name, at, L, acc] of bulldoze)
    for (const v0 of [.5, 1, 2]) {
      const r = cross(at, L, v0, acc);
      chk(`${name} @${v0}m/s`, r.through && r.exit > v0 * .85,
        `exit=${r.exit.toFixed(2)} dist=${r.dist.toFixed(2)}`);
    }
  // Coast crossings: dv bounded and shrinking with entry speed;
  // no dead-stop from road speed, no ghost at crawl.
  const coast: [string, (v: number) => number, number][] = [
    ['truck coast bund', v => obstacleResponse('truck', bund, v).scrub, 6.15],
    ['tractor coast bund', v => obstacleResponse('tractor', bund, v).scrub, 3.6],
    ['pickup coast rock .25', v => obstacleResponse('pickup', rock, v).scrub, 4.7],
    ['scooter coast sacks', v => knockScrub('scooter', sacks, v), 2.5],
  ];
  for (const [name, at, L] of coast) {
    const rows = speeds.map(v0 => cross(at, L, v0));
    console.log(`  ${name}: ` + speeds.map((v0, i) =>
      `${v0}->${rows[i].through ? rows[i].exit.toFixed(2) : 'stop@' + rows[i].dist.toFixed(1)}`).join(' '));
    chk(`${name}: through from 4m/s up, dv < 30% of entry`,
      rows.slice(3).every((r, i) => r.through && r.exit > speeds[i + 3] * .7));
    chk(`${name}: crawl coast still pays (no ghost)`,
      !rows[0].through || rows[0].exit < .45);
  }
  chk('truck coast 1m/s crests bund (was stop@2.2m)',
    cross(v => obstacleResponse('truck', bund, v).scrub, 6.15, 1).through);
  chk('pickup coast 2m/s rolls rock (was stop@2.5m)',
    cross(v => obstacleResponse('pickup', rock, v).scrub, 4.7, 2).through);
  // Registry wiring: vehicleSpeed reaches scrub; absent = legacy.
  registry.clear();
  registry.register({ id:'curve-sign-y:post', x:0, z:0,
    shape:{kind:'circle',r:.06}, y0:0, y1:1.25, cls:'hard',
    material:'iron', role:'breakaway',
    visual:{bounds:[-.06,-.06,.06,.06],src:'test sign post'} } as any);
  const seen: number[] = [];
  registryContacts(0,0,.35,undefined,1.7,{vehicle:'scooter',
    onScrub:(_c,s)=>seen.push(s)});
  registryContacts(0,0,.35,undefined,1.7,{vehicle:'scooter', vehicleSpeed:1,
    onScrub:(_c,s)=>seen.push(s)});
  registryContacts(0,0,.35,undefined,1.7,{vehicle:'scooter', vehicleSpeed:10,
    onScrub:(_c,s)=>seen.push(s)});
  chk('registry vehicleSpeed scales scrub (legacy>crawl, road~legacy)',
    seen.length === 3 && seen[1] < seen[0] * .4 && seen[2] > seen[0] * .8,
    seen.map(s=>s.toFixed(2)).join('/'));
  registry.clear();
}


console.log(fails ? `obstacle: ${fails} FAIL` : 'obstacle: ALL PASS');
if (fails) process.exit(1);
