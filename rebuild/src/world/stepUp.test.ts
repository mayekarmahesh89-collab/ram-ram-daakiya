// stepUp.test.ts — Drive30 w05 hero step-up climbing tests.
// Run: node --experimental-strip-types src/world/stepUp.test.ts
declare const process: any;
import { ColliderRegistry, registryContacts, registry } from './colliders.ts';
import {
  createFootState, footYOf, isClimbContact, supportAt, stepFootState,
  snapFootState,
} from './stepUp.ts';

let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};
const near = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) <= eps;

// Fixture mirrors shipped registrations: chabutra .32/stepUp .35,
// steps .16, plinth .34, charpai climbable .53/.55, crate .64/.64,
// bund capsule .34 (terrain), house wall hard, too-tall step .45.
const reg = new ColliderRegistry();
const vis = (x: number, z: number, e: number) =>
  ({ bounds: [x - e, z - e, x + e, z + e] as [number, number, number, number], src: 'test' });
reg.register({ id: 'chabutra', shape: { kind: 'obb', hw: 5.2, hd: 1.7, rot: 0 },
  x: -2, z: 44.7, y0: 0, y1: 0.32, cls: 'steppable', material: 'mud', stepUp: 0.35, visual: vis(-2, 44.7, 5.2) });
reg.register({ id: 'steps', shape: { kind: 'obb', hw: 1.1, hd: 0.35, rot: 0 },
  x: -2, z: 46.75, y0: 0, y1: 0.16, cls: 'steppable', material: 'mud', stepUp: 0.35, visual: vis(-2, 46.75, 1.1) });
reg.register({ id: 'wall', shape: { kind: 'obb', hw: 5, hd: 0.2, rot: 0 },
  x: -2, z: 40, y0: 0, y1: 3, cls: 'hard', material: 'brick', visual: vis(-2, 40, 5) });
reg.register({ id: 'tall-step', shape: { kind: 'obb', hw: 1, hd: 1, rot: 0 },
  x: 10, z: 0, y0: 0, y1: 0.45, cls: 'steppable', material: 'concrete', stepUp: 0.35, visual: vis(10, 0, 1) });
reg.register({ id: 'charpai', shape: { kind: 'obb', hw: 0.485, hd: 0.95, rot: 0 },
  x: 20, z: 0, y0: 0, y1: 0.53, cls: 'climbable', material: 'wood', stepUp: 0.55, visual: vis(20, 0, 1) });
reg.register({ id: 'veranda', shape: { kind: 'obb', hw: 2, hd: 1, rot: 0 },
  x: 30, z: 0, y0: 0, y1: 0.32, cls: 'steppable', material: 'mud', stepUp: 0.35, visual: vis(30, 0, 2) });
reg.register({ id: 'bund', shape: { kind: 'capsule2d', ax: -5, az: 0, bx: 5, bz: 0, r: 0.85 },
  x: 0, z: 20, y0: 0, y1: 0.34, cls: 'steppable', material: 'earth', stepUp: 0.35, visual: vis(0, 20, 6) });
const cands = (x: number, z: number) =>
  reg.query(x, z, 0.5, { classes: ['steppable', 'climbable'] });

// --- support selection ---
{
  const s = supportAt(cands(-2, 44.7), -2, 44.7, Math.PI, 0.02, 0.02);
  chk('on chabutra: support .32', s.y === 0.32 && s.id === 'chabutra', JSON.stringify(s));
  const toe = supportAt(cands(-2, 46.55), -2, 46.55, Math.PI, 0.02, 0.02);
  chk('toe over chabutra lip: support .32 before centre crosses',
    toe.y === 0.32, JSON.stringify(toe));
  const beside = supportAt(cands(-2, 47.5), -2, 47.5, Math.PI, 0.02, 0.02);
  chk('beside steps facing away support is steps/terrain only',
    beside.y <= 0.16, JSON.stringify(beside));
  // Riser approach: centre outside the footprint (south edge z=1).
  const tall = supportAt(cands(10, 1.3), 10, 1.3, Math.PI, 0, 0);
  chk('0.45m step riser with stepUp .35: no support (wall)', tall.y === 0 && !tall.id);
  // Drive74: centre deep inside = stood-in ground, top supports
  // regardless of rise (haveli floor ejection, below).
  const tallIn = supportAt(cands(10, 0), 10, 0, 0, 0, 0);
  chk('Drive74 centre-inside 0.45 slab: support .45 (stood-in)',
    tallIn.y === 0.45 && tallIn.id === 'tall-step', JSON.stringify(tallIn));
  const tallFromStep = supportAt(cands(10, 0), 10, 0, 0, 0, 0.16);
  chk('0.45m top from 0.16 step: reachable', tallFromStep.y === 0.45);
  const ch = supportAt(cands(20, 0), 20, 0, 0, 0, 0);
  chk('climbable charpai .53 support', ch.y === 0.53 && ch.id === 'charpai');
  const bund = supportAt(cands(0, 20), 0, 20, 0, 0.34, 0.34);
  chk('bund capsule adds no support over terrain crest', bund.y === 0.34 && !bund.id);
  const down = supportAt(cands(-2, 46.75), -2, 46.75, 0, 0.02, 0.32);
  chk('stepping down chabutra->steps: support .16', down.y === 0.16);
}

// --- Drive56 w10: backpedal / slide onto a step ---
// stepFoot backpedals at -1.2 m/s with heading unchanged, and a
// knock slide can carry the hero sideways/backwards. The toe sample
// must follow MOVEMENT, not just facing: facing-only sampling left
// support at terrain until the centre crossed the riser, so the
// feet sank/clipped through the step top while climbing backwards.
{
  // Facing south (0), backpedalling north (moveHeading pi), centre
  // 0.15m outside the veranda south edge (z=1): movement toe is over
  // the top, facing toe points away from it.
  const back = supportAt(cands(30, 1.15), 30, 1.15, 0, 0, 0, Math.PI);
  chk('backpedal toe over veranda lip: support .32 before centre crosses',
    back.y === 0.32 && back.id === 'veranda', JSON.stringify(back));
  // Sideways knock slide: facing south, sliding east onto the west
  // edge (x=28) from x=27.85.
  const side = supportAt(cands(27.85, 0), 27.85, 0, 0, 0, 0, Math.PI / 2);
  chk('sideways slide toe over veranda lip: support .32',
    side.y === 0.32 && side.id === 'veranda', JSON.stringify(side));
  // No movement heading (standing, facing away): no phantom support.
  const still = supportAt(cands(30, 1.15), 30, 1.15, 0, 0, 0);
  chk('standing facing away: support stays terrain', still.y === 0 && !still.id);
  // Progression: backpedal at 1.2 m/s from z=1.6; by the time the
  // centre crosses the riser (z=1) the feet must already be most of
  // the way up, not sunk at terrain inside the step footprint.
  const st = createFootState(); let fy = 0, fyAtRiser = -1;
  for (let z = 1.6; z >= 0; z -= 1.2 / 60) {
    fy = stepFootState(st,
      supportAt(cands(30, z), 30, z, 0, 0, fy, Math.PI), 0, 1 / 60, 1.2);
    if (fyAtRiser < 0 && z <= 1) fyAtRiser = fy;
  }
  chk('backpedal climb: footY >= .25 when centre crosses riser',
    fyAtRiser >= 0.25, `footY@riser=${fyAtRiser.toFixed(3)}`);
  chk('backpedal climb: settles on .32 top', near(fy, 0.32, 0.005),
    `footY=${fy.toFixed(3)}`);
}

// --- climb-contact decision (push vs climb) ---
{
  const contact = (id: string, cls: any, y1: number, stepUp: number) =>
    ({ nx: 0, nz: 1, pen: 0.1, sd: 0.9, id, cls, y0: 0, y1, stepUp, // Drive91 integrator: porch Contact.sd required; sd>0 centre-outside riser fixture
      footprintR: 1, thinM: 1, material: 'earth', vehiclePushable: false });
  chk('chabutra contact climbs', isClimbContact(contact('c', 'steppable', 0.32, 0.35), 0.02));
  chk('plinth .34 climbs', isClimbContact(contact('p', 'steppable', 0.34, 0.35), 0));
  chk('0.45 step blocks', !isClimbContact(contact('t', 'steppable', 0.45, 0.35), 0));
  chk('wall blocks', !isClimbContact(contact('w', 'hard', 3, 0), 0));
  chk('charpai climbs', isClimbContact(contact('ch', 'climbable', 0.53, 0.55), 0));
  chk('stood-on top (footY=y1) suppressed, never shallowest-exit push',
    isClimbContact(contact('c', 'steppable', 0.32, 0.35), 0.32));
  chk('float hair below top (y1-5e-17) suppressed',
    isClimbContact(contact('c', 'steppable', 0.32, 0.35), 0.32 - 5e-17));
  chk('bund capsule contact suppressed (terrain)', isClimbContact(contact('b', 'steppable', 0.34, 0.35), 0.05));
  // Drive74: centre-inside slab contact (pen .35+.10) suppressed
  // even when rise > stepUp; riser pen <= .35 still blocks above.
  const deep = { ...contact('haveli-floor', 'steppable', 0.40, 0.35), pen: 2.5 };
  chk('Drive74 centre-inside haveli floor contact suppressed',
    isClimbContact(deep, 0));
  const deepHard = { ...contact('wall', 'hard', 3, 0), pen: 2.5 };
  chk('Drive74 centre-inside hard wall still pushes',
    !isClimbContact(deepHard, 0));
}

// --- footY progression: walk onto chabutra, across, off ---
{
  const st = createFootState();
  let footY = 0.02, maxJump = 0, prev = footY;
  // Walk north (heading pi) from z=47.6 to 43 at walk speed 1.6.
  for (let z = 47.6; z >= 43; z -= 1.6 / 60) {
    const sup = supportAt(cands(-2, z), -2, z, Math.PI, 0.02, footY);
    footY = stepFootState(st, sup, 0.02, 1 / 60, 1.6);
    maxJump = Math.max(maxJump, Math.abs(footY - prev)); prev = footY;
  }
  chk('walk onto chabutra: footY reaches .32', near(footY, 0.32, 0.005), `footY=${footY.toFixed(3)}`);
  chk('no teleport: max per-substep footY change < 4cm', maxJump < 0.04, `max=${maxJump.toFixed(3)}`);
  // Walk off the south edge back to terrain.
  for (let z = 43; z <= 48.5; z += 1.6 / 60) {
    const sup = supportAt(cands(-2, z), -2, z, 0, 0.02, footY);
    footY = stepFootState(st, sup, 0.02, 1 / 60, 1.6);
  }
  chk('walk off: footY returns to terrain, offset 0',
    near(footY, 0.02, 0.005) && st.offset === 0, `footY=${footY.toFixed(3)} off=${st.offset}`);
  // Sprint climb keeps up: .32 rise completes within 0.35m of travel.
  const st2 = createFootState(); let fy2 = 0.02, dist = 0;
  for (let z = 46.6; z >= 44.7 && fy2 < 0.315; z -= 4.6 / 60, dist += 4.6 / 60) {
    fy2 = stepFootState(st2, supportAt(cands(-2, z), -2, z, Math.PI, 0.02, fy2), 0.02, 1 / 60, 4.6);
  }
  chk('sprint climb completes within 0.6m travel', fy2 >= 0.315 && dist < 0.6,
    `footY=${fy2.toFixed(3)} dist=${dist.toFixed(2)}`);
  // Terrain slope: offset stays 0, footY tracks terrain instantly.
  const st3 = createFootState();
  const fy3 = stepFootState(st3, { y: -0.8, id: null }, -0.8, 1 / 60, 1.6);
  chk('canal bank descent: footY = terrain, no hover lag', fy3 === -0.8 && st3.offset === 0);
  // Snap on exit/teleport.
  const st4 = createFootState();
  chk('snap lands on support exactly',
    snapFootState(st4, { y: 0.32, id: 'chabutra' }, 0.02) === 0.32 && near(st4.offset, 0.30));
  chk('footYOf = terrain + offset', near(footYOf(st4, 0.02), 0.32));
}

// --- registry integration: height gating + climb suppression ---
{
  registry.clear();
  registry.register({ id: 'chabutra', shape: { kind: 'obb', hw: 5.2, hd: 1.7, rot: 0 },
    x: -2, z: 44.7, y0: 0, y1: 0.32, cls: 'steppable', material: 'mud', stepUp: 0.35, visual: vis(-2, 44.7, 5.2) });
  registry.register({ id: 'wall', shape: { kind: 'obb', hw: 5, hd: 0.2, rot: 0 },
    x: -2, z: 40, y0: 0, y1: 3, cls: 'hard', material: 'brick', visual: vis(-2, 40, 5) });
  const atEdge = registryContacts(-2, 46.55, 0.35, 0.02);
  chk('edge contact carries cls/y1/stepUp for climb decision',
    atEdge.length === 1 && atEdge[0].cls === 'steppable' && atEdge[0].y1 === 0.32
    && isClimbContact(atEdge[0], 0.02), JSON.stringify(atEdge));
  chk('standing on top: height gating clears contact',
    registryContacts(-2, 44.7, 0.35, 0.32).length === 0);
  const wallHit = registryContacts(-2, 40.45, 0.35, 0.32);
  chk('wall still pushes hero on chabutra-height feet',
    wallHit.length === 1 && !isClimbContact(wallHit[0], 0.32));
  registry.clear();
}

// --- Drive74 haveli floor: centre-inside ejection regression ---
// Shipped registrations (testLoop place('haveli')): plinth top .34,
// floor slab y[.34,.40] hw7.65 hd3.15 centre (-2,38), back wall
// z34.675. Hero placed at hall centre (-2,37) with ground footY ~0
// (tester teleport): floor rise .40 > stepUp .35 made the slab a
// wall and shallowest-exit pushed him north through the back wall
// to z34.1. Walking in (step .17 -> plinth .34 -> floor .40) was
// always fine. Centre-inside slab must support, never push.
{
  registry.clear();
  registry.register({ id: 'haveli:plinth', shape: { kind: 'obb', hw: 8.3, hd: 3.8, rot: 0 },
    x: -2, z: 38, y0: 0, y1: 0.34, cls: 'steppable', material: 'mud', stepUp: 0.35, visual: vis(-2, 38, 8.3) });
  registry.register({ id: 'haveli:floor', shape: { kind: 'obb', hw: 7.65, hd: 3.15, rot: 0 },
    x: -2, z: 38, y0: 0.34, y1: 0.40, cls: 'steppable', material: 'mud', stepUp: 0.35, visual: vis(-2, 38, 7.65) });
  registry.register({ id: 'haveli:wall-back', shape: { kind: 'obb', hw: 8, hd: 0.175, rot: 0 },
    x: -2, z: 34.675, y0: 0.34, y1: 6.9, cls: 'hard', material: 'brick', visual: vis(-2, 34.675, 8) });
  const hcands = registry.query(-2, 37, 0.5,
    { classes: ['steppable', 'climbable', 'hard', 'pushable'] });
  const hsup = supportAt(hcands, -2, 37, Math.PI, 0, 0);
  chk('Drive74 haveli centre (-2,37) ground footY: support floor .40',
    hsup.y === 0.40 && hsup.id === 'haveli:floor', JSON.stringify(hsup));
  const hcontacts = registryContacts(-2, 37, 0.35, 0);
  const hpush = hcontacts.filter(p => !isClimbContact(p, 0));
  chk('Drive74 haveli centre: floor contact present but climb-suppressed',
    hcontacts.some(p => p.id === 'haveli:floor' && p.pen > 0.45)
    && hpush.length === 0,
    JSON.stringify(hcontacts.map(p => [p.id, +p.pen.toFixed(2)])));
  // Riser side unchanged: outside the floor south edge at ground
  // footY, the .40 top is still a wall (door-step route owns entry).
  const rsup = supportAt(registry.query(-2, 41.45, 0.5,
    { classes: ['steppable', 'climbable'] }), -2, 41.45, Math.PI, 0, 0);
  chk('Drive74 haveli floor riser from ground: no .40 support',
    rsup.y < 0.40, JSON.stringify(rsup));
  registry.clear();
}

console.log(fail ? `stepUp: ${fail} FAIL` : 'stepUp: all PASS');
process.exit(fail ? 1 : 0);
