// Drive62 lane05 — density wiring gate. Fixed authored sets are
// gated HERE (test time), not dropped at runtime. Two kinds of
// assertion: hard gates for sets that already comply (a new
// violation is a regression, full stop) and a ratchet for the
// grandfathered village core (violations may only shrink).
import { canPlace, audit, loopRoadSegs, firstFit } from './density.ts';
import { ROAD_SEGS, buildingPlaced, propPlaced, parkedPlaced,
  signPlaced, conePlaced, authoredPlaced, canPlaceNew, densityAudit,
  AUDIT_BASELINE } from './densityWiring.ts';
import { coneSpots, CONE_R } from '../sim/roadProps.ts';
import { LOOP } from './height.ts';
let n = 0; const ok = (c: boolean, m: string) => {
  if (!c) throw new Error(m); n++; };

// Adapter shape: single sources, expected cardinalities.
ok(buildingPlaced().length === 8, '8 registry buildings');
ok(propPlaced().length === 22, '22 ground props (stacked crate excluded)');
ok(parkedPlaced().length === 15, '15 parked seeds (Drive95 fleet)');
ok(signPlaced().length === 16, '24 boards deduped to 16 posts');
ok(conePlaced().length === 8, '8 cones');
ok(authoredPlaced().length === 69, '69 authored placements adapted (Drive95 fleet)');
ok(new Set(authoredPlaced().map(p => p.id)).size === 69, 'ids unique');

// Road approximation: closed ellipse polyline at LOOP halfWidth.
ok(ROAD_SEGS.length === 128, '128 road segments');
ok(ROAD_SEGS.every(s => s.halfWidth === LOOP.roadHalf), 'halfWidth = LOOP.roadHalf');
ok(Math.abs(ROAD_SEGS[0].x1) < 1e-9 && Math.abs(ROAD_SEGS[0].z1 - LOOP.b) < 1e-9,
  'seg 0 starts at north centreline (0, LOOP.b)');
ok(loopRoadSegs(95, 65, 4, 4).length === 4, 'loopRoadSegs honours n');

// Cone single source: exact pre-refactor testLoop formula.
ok(coneSpots(LOOP.b).every((c, i) =>
  c.id === `cone-${i}` && c.z === -LOOP.b &&
  c.x === (i % 2 ? 1.9 : -1.9) + (i - 3.5) * 7), 'coneSpots = old inline formula');
ok(CONE_R === .32, 'cone radius unchanged');

// HARD GATES: sets that comply today must keep complying.
// Parked seeds pairwise + road corridor, in authoring order.
{
  const acc: typeof parkedPlaced extends () => (infer T)[] ? T[] : never = [];
  for (const c of parkedPlaced()) {
    const v = canPlace(c, acc, ROAD_SEGS);
    ok(v.ok, `parked seed ${c.id} density-clean (${v.reason ?? ''})`);
    acc.push(c);
  }
  ok(audit(parkedPlaced(), ROAD_SEGS).length === 0, 'parked audit clean');
}
// Curve-sign posts pairwise + road (roadProp: corridor-exempt,
// spacing is the real check; chevron back-to-back deduped).
{
  const acc: ReturnType<typeof signPlaced> = [];
  for (const c of signPlaced()) {
    const v = canPlace(c, acc, ROAD_SEGS);
    ok(v.ok, `sign post ${c.id} density-clean (${v.reason ?? ''})`);
    acc.push(c);
  }
  ok(audit(signPlaced(), ROAD_SEGS).length === 0, 'sign audit clean');
}

// RATCHET: grandfathered core may only improve. Per-set pins so a
// fix in one set cannot mask a new violation in another.
ok(audit(buildingPlaced(), ROAD_SEGS).length <= 3, 'buildings audit <= 3');
ok(audit(propPlaced(), ROAD_SEGS).length <= 8, 'props audit <= 8');
ok(audit(conePlaced(), ROAD_SEGS).length <= 6,
  'cones audit <= 6 (slalom pairs, by design)');
ok(densityAudit().length <= AUDIT_BASELINE,
  `authored audit ${densityAudit().length} <= baseline ${AUDIT_BASELINE}`);

// canPlaceNew: the gate future fixed authoring must pass.
ok(!canPlaceNew({ id: 't-core', cls: 'prop', x: -2, z: 44, r: .5 }).ok,
  'new prop in chaupal core rejected');
ok(!canPlaceNew({ id: 't-road', cls: 'building', x: 0, z: LOOP.b, r: 4 }).ok,
  'new building on road centreline rejected');
ok(canPlaceNew({ id: 't-open', cls: 'prop', x: -80, z: -80, r: .5 }).ok,
  'new prop in open ground accepted');
ok(canPlaceNew({ id: 't-open-b', cls: 'building', x: -80, z: 80, r: 5 }).ok,
  'new building in open ground accepted');
ok(canPlaceNew({ id: 't-cone', cls: 'roadProp', x: 40, z: -LOOP.b, r: CONE_R }).ok,
  'knockable roadProp on carriageway accepted');

// firstFit: rejection-sampler primitive (trees.ts gates inline).
ok(firstFit([{ id: 'a', cls: 'prop', x: -2, z: 44, r: .5 },
             { id: 'b', cls: 'prop', x: -80, z: -80, r: .5 }],
  authoredPlaced(), ROAD_SEGS)?.id === 'b', 'firstFit skips congested candidate');
ok(firstFit([{ id: 'a', cls: 'prop', x: -2, z: 44, r: .5 }],
  authoredPlaced(), ROAD_SEGS) === null, 'firstFit null when none fit');

console.log(`densityWiring ALL PASS (${n}) audit=${densityAudit().length}/${AUDIT_BASELINE}`);
