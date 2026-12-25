// Drive90 lane6 COLLISION residuals (base Drive89 7e87371).
// Ratin: small white rocks still walls, bridge wall/stuck, houses
// as walls/rear tyres onto porch, cones not walls, collisions
// momentum-realistic. Audit found Drive89 softstack mostly dead
// in-world: place() scales specs, so 11 of 12 haystacks exceeded
// its unscaled caps and stayed bus walls. Bridge wing walls (low
// long kerb, footprint=length) and buried abutment stubs (top
// -.02) also wall-stopped heavy gaadi at the bridge corner.
// Laws extended in obstacle.ts; rocks/cones/porchpost re-verified.
// Run: node --experimental-strip-types src/sim/drive90Collision.test.ts
declare const process: any;
// @ts-ignore node builtin
import { readFileSync } from 'node:fs';
import { obstacleResponse } from './obstacle.ts';
let fails = 0;
const chk = (n: string, ok: boolean, e = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${n} ${e}`); if (!ok) fails++;
};
const tl = readFileSync(new URL('../world/testLoop.ts', import.meta.url), 'utf8');
const bd = readFileSync(new URL('../world/buildings.ts', import.meta.url), 'utf8');
// Shipped placements pinned: core haystack scales + far scales.
chk('core haystack scales pinned (1.15/1/1.05/1.2)',
  bd.includes("kind:'haystack', x:-45, z:50, ry:.4, s:1.15")
  && bd.includes("kind:'haystack', x:87.5, z:-48, ry:.7, s:1.2"));
chk('far haystack max scale pinned (s1.5)',
  tl.includes("place('far-haystack@-28,-84', -28, -84, .4, 1.5"));
chk('bridge wingwall/abutment registrations pinned',
  tl.includes('bridge wing wall') && tl.includes('bridge abutment side stub'));

// Scaled stacks exactly as place() registers them (spec x s).
const core = (s: number) => ({ cls: 'hard', y0: 0, y1: 3.2 * s,
  footprintR: 1.69 * s, material: 'straw', thinM: 1.69 * s, role: 'softstack' });
const far = (s: number) => ({ cls: 'hard', y0: 0, y1: 3.1 * s,
  footprintR: 1.74 * s, material: 'straw', thinM: 1.74 * s, role: 'softstack' });
for (const s of [1, 1.05, 1.15, 1.2])
  for (const id of ['sedan', 'pickup', 'truck', 'bus'] as const)
    chk(`core hay s${s} ${id} plows, not wall`,
      obstacleResponse(id, core(s), 8).response === 'push');
for (const s of [1.2, 1.35, 1.5])
  for (const id of ['sedan', 'pickup', 'truck', 'bus'] as const)
    chk(`far hay s${s} ${id} plows, not wall`,
      obstacleResponse(id, far(s), 8).response === 'push');
for (const id of ['cycle', 'scooter', 'bike', 'auto'] as const)
  chk(`far hay s1.5 ${id} still solid`,
    obstacleResponse(id, far(1.5)).response === 'block');
// Bogging graded by size + mass, capped, never free.
const scrub = (id: any, c: any) => obstacleResponse(id, c).scrub;
chk('far-max scrub bus<truck<pickup<=sedan, cap 3.2',
  scrub('bus', far(1.5)) < scrub('truck', far(1.5))
  && scrub('truck', far(1.5)) < scrub('pickup', far(1.5))
  && scrub('pickup', far(1.5)) <= scrub('sedan', far(1.5))
  && scrub('sedan', far(1.5)) <= 3.2 + 1e-9,
  `bus=${scrub('bus', far(1.5)).toFixed(2)} sedan=${scrub('sedan', far(1.5)).toFixed(2)}`);
chk('bigger stack bogs more (far1.5 > core1, bus)',
  scrub('bus', far(1.5)) > scrub('bus', core(1)));
chk('softstack mis-tag/oversize still block bus',
  obstacleResponse('bus', { ...far(1.5), material: 'brick' }).response === 'block'
  && obstacleResponse('bus', { ...far(1.5), footprintR: 3.2 }).response === 'block'
  && obstacleResponse('bus', { ...far(1.5), y1: 5.5 }).response === 'block'
  && obstacleResponse('bus', { ...far(1.5), role: undefined }).response === 'block');

// Bridge corner: wing wall .44 wide/top .30/footprint 1.77.
const wing = { cls: 'hard', y0: -.34, y1: .3, footprintR: 1.77,
  material: 'concrete', thinM: .22 };
for (const id of ['pickup', 'lorry', 'rpickup', 'thar', 'tractor', 'truck', 'bus'] as const)
  chk(`wingwall ${id} mounts kerb, scrub>0`,
    obstacleResponse(id, wing).response === 'rollover'
    && obstacleResponse(id, wing).scrub > 0);
for (const id of ['sedan', 'auto', 'scooter', 'cycle', 'bike'] as const)
  chk(`wingwall ${id} still solid (rollOverM)`,
    obstacleResponse(id, wing).response === 'block');
chk('parapet containment unchanged (bridge+culvert, bus)',
  obstacleResponse('bus', { cls: 'hard', y0: .1, y1: .88, footprintR: 5.55,
    material: 'concrete', thinM: .25, role: 'parapet' }).response === 'block'
  && obstacleResponse('bus', { cls: 'hard', y0: .1, y1: .605, footprintR: 5.61,
    material: 'concrete', thinM: .21, role: 'parapet' }).response === 'block');
chk('low thin WOOD long solid still blocks pickup (material gate)',
  obstacleResponse('pickup', { ...wing, material: 'wood' }).response === 'block');
chk('low THICK long concrete still blocks bus (thin gate)',
  obstacleResponse('bus', { ...wing, thinM: .48 }).response === 'block');
// Buried abutment stub: top -.02, footprint .55.
const abut = { cls: 'hard', y0: -.52, y1: -.02, footprintR: .55,
  material: 'concrete', thinM: .35 };
for (const id of ['cycle', 'scooter', 'sedan', 'pickup', 'bus'] as const)
  chk(`buried abutment ${id} free, scrub 0 (no negative)`,
    obstacleResponse(id, abut).response === 'rollover'
    && obstacleResponse(id, abut).scrub === 0);

// Re-verify Ratin list on this base: rocks/cones/porchpost.
chk('small white rock h.21 scooter bumps, not wall',
  obstacleResponse('scooter', { cls: 'steppable', y0: .4, y1: .61,
    footprintR: .24, material: 'stone', thinM: .24 }).response === 'rollover');
chk('porchpost pickup snaps / cycle solid (Drive89 held)',
  obstacleResponse('pickup', { cls: 'hard', y0: .286, y1: 2.407,
    footprintR: .06, material: 'wood', thinM: .06, role: 'porchpost' }).response === 'push'
  && obstacleResponse('cycle', { cls: 'hard', y0: .286, y1: 2.407,
    footprintR: .06, material: 'wood', thinM: .06, role: 'porchpost' }).response === 'block');
chk('cone knockable spec pinned (pushable plastic, not hard)',
  tl.includes("cls: 'pushable', material: 'plastic', vehiclePushable: true"));

console.log(fails ? `drive90Collision: ${fails} FAIL` : 'drive90Collision: ALL PASS');
process.exit(fails ? 1 : 0);
