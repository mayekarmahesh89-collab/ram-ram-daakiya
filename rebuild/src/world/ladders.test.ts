// Drive61 wE: ladders to roofs — registry coverage, attach gates,
// climb up/down to roof/ground, roof support bounds, parapet clamp,
// edge drop. Run: node --experimental-strip-types src/world/ladders.test.ts
declare const process: any;
import { LADDERS, ladderByBuilding, localToWorld, worldToLocal,
  climbHeading, railTopY, leanDepth, railBodyReach, roofYAt, roofSupportAt,
  clampToRoof, nearestLadder, attachStance, LadderClimb, climbPose,
  stepFall, CLIMB_UP_MPS } from './ladders.ts';
import { BUILDING_REGISTRY, HOUSE_COLLIDERS, ellipseDist, PROP_SPOTS } from './buildings.ts';
import { FAR_HUTS, HUT_INNER } from './farHuts.ts';
import { HAVELI_FLOOR } from './dakghar.ts';
import { WALLS } from './haveli2.ts';

let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};
const near = (a: number, b: number, e = 1e-9) => Math.abs(a - b) <= e;

// Every registry building has exactly one ladder, on its centre.
chk('one ladder per registry building',
  LADDERS.length === BUILDING_REGISTRY.length
  && BUILDING_REGISTRY.every(b => ladderByBuilding(b.id)?.cx === b.x
    && ladderByBuilding(b.id)?.cz === b.z
    && ladderByBuilding(b.id)?.rotY === b.rotY),
  `${LADDERS.length} ladders / ${BUILDING_REGISTRY.length} buildings`);
chk('6 pitched houses + dakghar + haveli flat',
  LADDERS.filter(l => l.kind === 'pitched').length === 6
  && ladderByBuilding('dakghar')!.kind === 'flat'
  && ladderByBuilding('haveli')!.kind === 'flat');

// Local<->world roundtrip + climb heading faces the wall.
for (const l of LADDERS) {
  const w = localToWorld(l, 1.3, -2.1), back = worldToLocal(l, w.x, w.z);
  const a = attachStance(l);
  // Facing = -outward (wall normal), not building centre: offset
  // ladders (haveli lx5.5) legitimately face past the centre.
  const dh = Math.abs(Math.sin(a.heading) * a.outX
    + Math.cos(a.heading) * a.outZ + 1);
  chk(`${l.buildingId} transform roundtrip + stance faces building`,
    near(back.lx, 1.3, 1e-9) && near(back.lz, -2.1, 1e-9) && dh < 1e-9,
    `dh=${dh.toFixed(2)}`);
  chk(`${l.buildingId} rails lean + handhold above feet top`,
    leanDepth(l) > .5 && leanDepth(l) < 1.0 && railTopY(l) > l.topY);
}

// Placement audit: stance clear of the road loop (LOOP a95 b65
// roadHalf 4.0, height.ts) and of every prop spot, so the seedhi
// never stands in traffic or inside a charpai/crate.
for (const l of LADDERS) {
  const a = attachStance(l);
  const propD = Math.min(...PROP_SPOTS.map(p =>
    Math.hypot(p.x - a.x, p.z - a.z)));
  chk(`${l.buildingId} stance off-road + prop-clear`,
    ellipseDist(a.x, a.z, 95, 65) > 6 && propD > 2,
    `road=${ellipseDist(a.x, a.z, 95, 65).toFixed(1)} prop=${propD.toFixed(1)}`);
}

// Measured roof heights.
const house = LADDERS.find(l => l.kind === 'pitched')!;
chk('house ridge 5.272 / eave 2.839 / slope monotone',
  near(roofYAt(house, 0, .35)!, 5.272, 1e-9)
  && near(roofYAt(house, 0, 3.95 - .15)!, 2.839 + .15 * 2.433 / 3.6, 1e-6)
  && roofYAt(house, 0, 1)! > roofYAt(house, 0, 3)!);
chk('house strip clear of sintex lx+-4.3 and hips',
  roofYAt(house, 4.3, 1.6) === null && roofYAt(house, -4.3, 1.6) === null
  && roofYAt(house, 3.4, 3.45) !== null);
// Dakghar GLB: roof_concrete top 3.640, lime parapet cap 4.090
// (registry h, wall collider). Clearance 0.45 — roof under the
// parapet, not inside it. Old haveli half required roofYAt(0,0)
// === 7.10; Drive126 courtyard hole makes (0,0) null. Cornice
// walk plane is still 7.10 on the ranges (measured 7.10 at
// (0, 2) and (0, -7.5)).
{
  const dak = ladderByBuilding('dakghar')!;
  const hav = ladderByBuilding('haveli')!;
  const parapet = BUILDING_REGISTRY.find(b => b.id === 'dakghar')!.h;
  chk('dakghar roof 3.64 under parapet 4.09, haveli cornice 7.10',
    roofYAt(dak, 0, 0) === 3.64
    && parapet === 4.09
    && roofYAt(dak, 0, 0)! < parapet
    && roofYAt(hav, 0, 0) === null
    && roofYAt(hav, 0, 2) === 7.10
    && roofYAt(hav, 0, -7.5) === 7.10);
}
for (const l of LADDERS) {
  const y = roofYAt(l, l.topOutL[0], l.topOutL[1]);
  chk(`${l.buildingId} top-out lands on walkable roof below climb top`,
    y !== null && Math.abs(y - l.topY) < 1.0, `land=${y?.toFixed(2)} top=${l.topY}`);
}

// Roof support: only for feet already near roof height.
{
  const dak = ladderByBuilding('dakghar')!;
  const c = localToWorld(dak, 0, 0);
  chk('roof support at roof height, none at ground/interior height',
    roofSupportAt(c.x, c.z, 3.64)?.y === 3.64
    && roofSupportAt(c.x, c.z, .14) === null
    && roofSupportAt(c.x, c.z, 0) === null);
  const out = localToWorld(dak, 9, 0);
  chk('no roof support outside footprint', roofSupportAt(out.x, out.z, 3.64) === null);
  const ridge = localToWorld(house, 0, .35);
  chk('pitched support follows slope height',
    near(roofSupportAt(ridge.x, ridge.z, 5.0)!.y, 5.272, 1e-9)
    && roofSupportAt(ridge.x, ridge.z, 2.0) === null);
}

// Attach gates: range + facing at ground, top-out range on roof.
for (const l of LADDERS) {
  const a = attachStance(l);
  const up = nearestLadder(a.x, a.z, a.heading, 0);
  const away = nearestLadder(a.x + a.outX * .9, a.z + a.outZ * .9, a.heading + Math.PI, 0);
  const far = nearestLadder(a.x + a.outX * 3, a.z + a.outZ * 3, a.heading, 0);
  chk(`${l.buildingId} attach legal facing wall, not away/far`,
    up?.ladder === l && up.mode === 'up' && away === null && far === null);
  const t = localToWorld(l, l.topOutL[0], l.topOutL[1]);
  const ry = roofYAt(l, l.topOutL[0], l.topOutL[1])!;
  const down = nearestLadder(t.x, t.z, 0, ry);
  const groundAtTop = nearestLadder(t.x, t.z, 0, 0);
  chk(`${l.buildingId} roof re-attach at top-out, not from ground`,
    down?.ladder === l && down.mode === 'down'
    && (groundAtTop === null || groundAtTop.mode === 'up'));
}

// Climb up: reaches roof, pose rises monotonically, lands on support.
for (const l of LADDERS) {
  const c = new LadderClimb();
  c.attach(l, false);
  let ev: string | null = null, prevY = -1, mono = true, steps = 0;
  while (!ev && steps < 60 * 30) {
    ev = c.step(1 / 60, 1); steps++;
    const p = c.pose();
    if (p && c.state === 'climbing') { if (p.y < prevY - 1e-9) mono = false; prevY = Math.max(prevY, p.y); }
  }
  const land = localToWorld(l, l.topOutL[0], l.topOutL[1]);
  const ry = roofYAt(l, l.topOutL[0], l.topOutL[1])!;
  chk(`${l.buildingId} W climb -> roof in ${(steps / 60).toFixed(1)}s`,
    ev === 'roof' && !c.active && mono
    && steps / 60 > l.topY / CLIMB_UP_MPS
    && roofSupportAt(land.x, land.z, ry)?.ladder === l);
  // And back down: roof attach -> topIn -> S -> ground stance.
  const d = new LadderClimb();
  d.attach(l, true);
  let ev2: string | null = null, steps2 = 0, sawClimbing = false;
  while (!ev2 && steps2 < 60 * 30) {
    ev2 = d.step(1 / 60, -1); steps2++;
    if (d.state === 'climbing') sawClimbing = true;
  }
  chk(`${l.buildingId} S climb -> ground (topIn first)`,
    ev2 === 'ground' && !d.active && sawClimbing);
  // Holding nothing mid-climb: stays put, no drift, no soft-lock.
  const h = new LadderClimb(); h.attach(l, false);
  for (let i = 0; i < 60; i++) h.step(1 / 60, 1);
  const t0 = h.t;
  for (let i = 0; i < 120; i++) h.step(1 / 60, 0);
  chk(`${l.buildingId} idle hold keeps t, phase counts metres`,
    h.t === t0 && h.phase > .9 && h.pose()!.moving === false);
}

// Parapet clamp: flat roofs keep hero inside + out of furniture;
// pitched roofs do not clamp (edge = fall).
{
  const hav = ladderByBuilding('haveli')!;
  const beyond = localToWorld(hav, 20, -20);
  const cl = clampToRoof(hav, beyond.x, beyond.z);
  const loc = worldToLocal(hav, cl.x, cl.z);
  chk('haveli parapet clamp inside bounds',
    loc.lx <= hav.bounds.maxX && loc.lz >= hav.bounds.minZ);
  // Old probe (-5.5, -1.6) was the pre-Drive126 tank: measured
  // push-out 0 (1.3e-15), so >= .84 failed. Visual cylinder r.78
  // and the roof obstacle r.85 both sit at (-5.5, -7.6). Centre
  // push-out measures 0.85.
  const tank = localToWorld(hav, -5.5, -7.6);
  const pushed = worldToLocal(hav,
    clampToRoof(hav, tank.x, tank.z).x, clampToRoof(hav, tank.x, tank.z).z);
  chk('haveli sintex push-out',
    near(Math.hypot(pushed.lx + 5.5, pushed.lz + 7.6), .85));
  const hp = localToWorld(house, 9, 9);
  const same = clampToRoof(house, hp.x, hp.z);
  chk('pitched roof never clamps', same.x === hp.x && same.z === hp.z);
}

// Edge drop: fall strictly decreases, lands exactly, bounded time.
{
  let y = 5.272, vy = 0, landed = false, steps = 0, mono = true;
  while (!landed && steps < 600) {
    const r = stepFall(y, vy, 1 / 60, 0);
    if (r.y > y) mono = false;
    y = r.y; vy = r.vy; landed = r.landed; steps++;
  }
  chk('ridge drop lands on terrain <2s, monotone',
    landed && y === 0 && mono && steps < 120, `${(steps / 60).toFixed(2)}s`);
  const mid = stepFall(2, 0, 1 / 60, 0);
  chk('let-go mid-climb starts falling, no hover', !mid.landed && mid.y < 2 && mid.vy < 0);
}

// Climb pose: alternating reach, lean into ladder.
{
  const p0 = climbPose(0, true), p1 = climbPose(.16, true);
  chk('climb pose alternates reach + leans in',
    p0.lean > 0 && Math.abs(p0.roll) < .01 && Math.abs(p1.roll) > .04
    && p0.reachL + p0.reachR <= 1 && p1.reachL + p1.reachR <= 1);
}

// Probe L2/L3: house rail must miss the porch rail, haveli rail
// must leave a hero-width pocket, porchpost stays a legal snap.
{
  const span = (a0: number, a1: number, b0: number, b1: number) =>
    Math.min(a1, b1) - Math.max(a0, b0);
  const fr = HOUSE_COLLIDERS.find(c => c.name === 'front-rail')! as {
    cx: number; cz: number; hw: number; hd: number; role: string; y0: number; y1: number;
  };
  const house = LADDERS.find(l => l.buildingId.startsWith('house-'))!;
  const reach = railBodyReach(house);
  const hw = .055, hd = reach / 2 + .06, dx = .26, dz = reach / 2;
  const cx = house.baseL[0] - dx, cz = house.baseL[1] - dz;
  const ox = span(cx - hw, cx + hw, fr.cx - fr.hw, fr.cx + fr.hw);
  const oz = span(cz - hd, cz + hd, fr.cz - fr.hd, fr.cz + fr.hd);
  chk('house ladder lx moved off the porch rail', house.baseL[0] === 3.5);
  chk('house rail-r misses front-rail', ox <= 0 || oz <= 0,
    `overlap x ${ox.toFixed(3)} z ${oz.toFixed(3)}`);
  chk('house rail-r x gap >= 4cm', (cx - hw) - (fr.cx + fr.hw) >= .04,
    `${((cx - hw) - (fr.cx + fr.hw)).toFixed(3)}`);
  const thin = Math.min(fr.hw, fr.hd), fp = Math.hypot(fr.hw, fr.hd);
  chk('front-rail still a legal porchpost snap',
    fr.role === 'porchpost' && thin <= .15 && fp <= .35 && fr.y1 - fr.y0 <= 2.75,
    `thin ${thin.toFixed(3)} fp ${fp.toFixed(3)} span ${(fr.y1 - fr.y0).toFixed(2)}`);
  const hav = ladderByBuilding('haveli')!;
  const havReach = railBodyReach(hav);
  const tip = hav.baseL[1] + havReach + .06;
  const back = WALLS.find(w => w.id === 'back-0')!;
  const pocket = back.z0 - tip;
  chk('haveli rail pocket wider than hero', pocket >= .70, pocket.toFixed(3));
  const hut = FAR_HUTS.find(h => h.id === 'far-hut@138,-58')!;
  const floor = hut.baseY + HUT_INNER.floorY * hut.s;
  chk('high hut floor is above a y=0 step', floor > .35, floor.toFixed(3));
  chk('high hut floor rise from terrain is a step', floor - hut.baseY <= .35);
  chk('haveli floor is above a y=0 step', HAVELI_FLOOR.top > .35);
}

console.log(fail ? `\nladders: ${fail} FAIL` : '\nladders: ALL PASS');
process.exit(fail ? 1 : 0);
