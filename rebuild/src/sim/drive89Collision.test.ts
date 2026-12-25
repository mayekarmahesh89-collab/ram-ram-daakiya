// Drive89 lane COLLISION (bridge/rocks/porch/cones audit on
// Drive88 9e31d6e). Bridge end-to-end, cones, small rocks, porch
// mount+exit, milestone momentum, house/hut entry (14/14) and
// bridge camera all re-verified green on base; remaining
// house-walls were soft/thin things: haystack + dung stack
// dead-stopped a bus, 12cm veranda post/front rail dead-stopped
// the pickup on the porch. Role-gated momentum laws in
// obstacle.ts (softstack/porchpost); untagged = unchanged.
// Run: node --experimental-strip-types src/sim/drive89Collision.test.ts
declare const process: any;
// @ts-ignore node builtin
import { readFileSync } from 'node:fs';
import { obstacleResponse } from './obstacle.ts';
let fails = 0;
const chk = (n: string, ok: boolean, e = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${n} ${e}`); if (!ok) fails++;
};
const bd = readFileSync(new URL('../world/buildings.ts', import.meta.url), 'utf8');
const tl = readFileSync(new URL('../world/testLoop.ts', import.meta.url), 'utf8');
chk('porchpost tags pinned (post+rail, role plumbed)',
  bd.includes("role: 'porchpost'") && tl.includes('role: sp.role'));
chk('softstack tags pinned (hay/far-hay/dung)',
  (tl.match(/role: 'softstack'/g) ?? []).length === 3);

const hay = { cls: 'hard', y0: 0, y1: 3.2, footprintR: 1.69,
  material: 'straw', thinM: 1.69, role: 'softstack' };
const dung = { cls: 'hard', y0: 0, y1: 1.2, footprintR: 1.19,
  material: 'dung', thinM: .45, vehiclePushable: true, role: 'softstack' };
const post = { cls: 'hard', y0: .286, y1: 2.407, footprintR: .06,
  material: 'wood', thinM: .06, role: 'porchpost' };
const rail = { cls: 'hard', y0: 0, y1: 1.2, footprintR: .29,
  material: 'wood', thinM: .14, role: 'porchpost' };
for (const id of ['sedan', 'rpickup', 'pickup', 'tractor', 'truck', 'bus'] as const) {
  const r = obstacleResponse(id, hay, 8);
  chk(`${id} plows haystack, bogging scrub`, r.response === 'push' && r.scrub > .5,
    `scrub=${r.scrub.toFixed(2)}`);
  chk(`${id} shoves dung stack`, obstacleResponse(id, dung, 8).response === 'push');
}
for (const id of ['cycle', 'scooter', 'bike', 'auto'] as const) {
  chk(`${id} haystack still solid`, obstacleResponse(id, hay).response === 'block');
  chk(`${id} dung still solid`, obstacleResponse(id, dung).response === 'block');
  chk(`${id} veranda post still solid`, obstacleResponse(id, post).response === 'block');
}
for (const id of ['sedan', 'pickup', 'tractor', 'truck', 'bus'] as const) {
  chk(`${id} veranda post snaps, not wall`,
    obstacleResponse(id, post, 3).response === 'push');
  chk(`${id} front rail snaps, not wall`,
    obstacleResponse(id, rail, 3).response === 'push');
}
chk('hay scrub mass-graded bus<pickup<sedan',
  obstacleResponse('bus', hay).scrub < obstacleResponse('pickup', hay).scrub
  && obstacleResponse('pickup', hay).scrub <= obstacleResponse('sedan', hay).scrub,
  `bus=${obstacleResponse('bus', hay).scrub.toFixed(2)} pickup=${obstacleResponse('pickup', hay).scrub.toFixed(2)} sedan=${obstacleResponse('sedan', hay).scrub.toFixed(2)}`);
// Caps: mis-tagged wall / iron / oversize still block everyone.
chk('softstack brick mis-tag blocks bus',
  obstacleResponse('bus', { ...hay, material: 'brick' }).response === 'block');
// Drive90 lane6 PIN CHANGE: fp2.5 is a shipped scaled far
// haystack (s1.45), no longer oversize; true oversize fp3.2.
chk('softstack oversize blocks bus',
  obstacleResponse('bus', { ...hay, footprintR: 3.2 }).response === 'block');
chk('porchpost thick mis-tag blocks bus',
  obstacleResponse('bus', { ...post, thinM: .4, footprintR: .4 }).response === 'block');
chk('untagged hay/post unchanged (block)',
  obstacleResponse('bus', { ...hay, role: undefined }).response === 'block'
  && obstacleResponse('pickup', { ...post, role: undefined }).response === 'block');
// Deliberate solids stay: parapet containment, iron handpump/postbox.
chk('bridge parapet still solid for bus (containment)',
  obstacleResponse('bus', { cls: 'hard', y0: .1, y1: .88, footprintR: 5.3,
    material: 'concrete', thinM: .25, role: 'parapet' }).response === 'block');
chk('handpump iron still solid for truck',
  obstacleResponse('truck', { cls: 'hard', y0: 0, y1: 1.43, footprintR: .71,
    material: 'iron', thinM: .42, vehiclePushable: true }).response === 'block');

console.log(fails ? `drive89Collision: ${fails} FAIL` : 'drive89Collision: ALL PASS');
process.exit(fails ? 1 : 0);
