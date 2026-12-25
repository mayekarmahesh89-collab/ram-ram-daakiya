// Drive126 lane-seats gates: ttruck tub/glass, willys tub, auto
// 76mm float, code-door entry clip, pickup head regression pin.
// Headless math/tables only; pixels owed, Gate0 UNPASSED.
declare const process: { exit(code: number): never };
import * as THREE from 'three';
import { SEAT, DRIVER_SURFACES, driverSurfaceErrors,
  driverReach, cabGlassState, SINGLE_ATLAS_CABS, CODE_DOORS }
  from './seated.ts';
import { DOOR_APERTURES, doorApertureDiscard, REAR_WINDOWS }
  from './assets.ts';
import { ENTRY, CODE_DOOR_IDS, buildEntry } from './entryPath.ts';
import { CHASE_PITCH, CLOSE_YAW_BIAS } from '../camera/chase.ts';

let fails = 0;
const ok = (n: string, c: boolean, x = '') => {
  console.log(`${c ? 'PASS' : 'FAIL'} ${n} ${x}`); if (!c) fails++; };

// Auto float: seat on shipped cushion, 10mm compression, reach ok.
ok('auto seat .680 vs cushion .690 (-10mm, was +76mm)',
  SEAT.auto.seat[1] === .680 && DRIVER_SURFACES.auto.seat === .690
  && ENTRY.auto.seat[1] === .680);
ok('driverSurfaceErrors empty (auto pin is shipped GLB now)',
  driverSurfaceErrors().length === 0,
  driverSurfaceErrors().join(';'));
{ const r = driverReach('auto');
  ok('auto arm/leg inside IK clamps after seat drop',
    r.arm < .533 && r.leg < .760, `arm ${r.arm.toFixed(3)} leg ${r.leg.toFixed(3)}`); }

// Ttruck glass: truckmat1 prim reads pane, not painted.
{ const g = new THREE.Group();
  const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ name: 'truckmat1' }));
  g.add(m);
  ok('ttruck cabGlassState pane via truckmat1',
    cabGlassState(g, 'ttruck') === 'pane'
    && !('ttruck' in SINGLE_ATLAS_CABS)); }

// Code doors: tables agree, aperture contains leaf sector, ENTRY
// door spec present, swing sampled both sides, root crosses only
// with doorT>0.9 (fully open before body plane, entryPath law).
for (const id of CODE_DOOR_IDS) {
  const d = CODE_DOORS[id]!, e = ENTRY[id];
  ok(`${id} code door tables agree`,
    !!d && !!e.door && e.kind === 'door'
    && Math.abs(e.door!.hinge[0] + d.x) < 1e-9
    && e.door!.hinge[2] === d.zFront
    && (DOOR_APERTURES[id]?.length ?? 0) === 2
    && doorApertureDiscard(id,
      { x: -d.x, y: (d.yBot + d.yTop) / 2, z: e.doorZ })
    && doorApertureDiscard(id,
      { x: d.x, y: (d.yBot + d.yTop) / 2, z: e.doorZ }));
  for (const side of [-1, 1] as const) {
    // Drive126 red-fix: crossDoor is the door angle at the first
    // body-plane CROSSING (outside -> inside transition, the
    // entryPath.test.ts Drive30 predicate), not the min over
    // every inside sample. The old min also sampled the settle
    // beat, where the seated root is inside halfWidth and the
    // door is deliberately pulled shut (doorT 1 -> 0) — cross
    // read 0.00 for all four code doors even though each leaf
    // was fully open (1.05) before the root crossed. Shut at
    // both ends is asserted instead, so settle closing stays
    // gated, not sampled as a crossing failure.
    let maxDoor = 0, crossDoor = -1, wasIn = false;
    const path = buildEntry(id, 'in',
      side * (e.halfWidth + .5), e.doorZ - .62, 0);
    for (let i = 0; i <= 240; i++) {
      const s = path.sample(i / 240);
      maxDoor = Math.max(maxDoor, s.doorAngle);
      const inside = Math.abs(s.x) < e.halfWidth;
      if (inside && !wasIn && crossDoor < 0) crossDoor = s.doorAngle;
      wasIn = inside;
    }
    ok(`${id} side ${side} door swings, open at body plane`,
      maxDoor > .9 && crossDoor > .9
      && path.sample(0).doorAngle === 0
      && path.sample(1).doorAngle === 0,
      `max ${maxDoor.toFixed(2)} cross ${crossDoor.toFixed(2)}`);
  }
}

// Pickup head: Drive94 geometry pinned so GAPS 0% cannot regress
// silently (rect + pitch .08 + close bias .26 = head 12/12 rest).
ok('pickup rear-window rect + chase pitch pinned',
  REAR_WINDOWS.pickup?.[0]?.y1 === 1.70
  && CHASE_PITCH.pickup === .08 && CLOSE_YAW_BIAS.pickup === .26);

console.log(fails ? `${fails} FAIL` : 'drive126Seats: PASS');
if (fails) process.exit(1);

