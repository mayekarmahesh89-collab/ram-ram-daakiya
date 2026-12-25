// Drive97 lane-bus: swinging leaves + shell/glass aperture,
// tyre-through-floor arch boxes, seat split/aisle, cab dials.
// Run: node --experimental-strip-types src/world/drive97Bus.test.ts
declare const process: any;
import * as THREE from 'three';
import { dressVehicle, setDoorAngle, BUS_INTERIOR } from './seated.ts';
import { busDoorDiscard } from './assets.ts';
import { buildEntry, doorstep, ENTRY } from './entryPath.ts';
let fail = 0;
const chk = (n: string, ok: boolean, d = '') => {
  console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++;
};

const grp = new THREE.Group();
dressVehicle(grp, 'bus');
dressVehicle(grp, 'bus'); // idempotent
const leaves: Record<string, THREE.Object3D> = {};
grp.traverse(o => {
  if (/^bus_door_leaf_/.test(o.name)) leaves[o.name] = o;
});
// Leaves are meshes inside hinge groups; hinge is the parent.
const hingeOf = (name: string) => {
  let found: THREE.Object3D | undefined;
  grp.traverse(o => {
    if (o.name === name) found = o.parent ?? undefined;
  });
  return found;
};
const drv = hingeOf('bus_door_leaf_driver');
const pas = hingeOf('bus_door_leaf_passenger');
chk('two hinged leaves, idempotent dress',
  !!drv && !!pas
  && grp.children.filter(c => c.name === 'bus_door_panel')
    .length === 1);
chk('hinges at front jamb z3.92, leaf plane |x|1.172',
  !!drv && !!pas
  && Math.abs(drv.position.z - 3.92) < 1e-9
  && Math.abs(pas.position.z - 3.92) < 1e-9
  && Math.abs(drv.position.x + 1.172) < 1e-9
  && Math.abs(pas.position.x - 1.172) < 1e-9);
// Swing sign: passenger leaf tip must move +X (outward),
// driver leaf tip -X; the other leaf stays shut.
setDoorAngle(grp, 1.65, 1);
chk('passenger leaf opens outward, driver shut',
  !!pas && Math.abs(pas.rotation.y + 1.65) < 1e-9
  && !!drv && drv.rotation.y === 0,
  `pas=${pas?.rotation.y} drv=${drv?.rotation.y}`);
setDoorAngle(grp, 1.65, -1);
chk('driver leaf opens outward, passenger shut',
  !!drv && Math.abs(drv.rotation.y - 1.65) < 1e-9
  && !!pas && pas.rotation.y === 0);
setDoorAngle(grp, 0);
chk('setDoorAngle 0 shuts both (attachSeated law)',
  !!drv && !!pas && drv.rotation.y === 0 && pas.rotation.y === 0);

// Aperture discard: door sector cut both sides, neighbouring
// shell/windshield/rear untouched.
chk('aperture cuts passenger + driver door sector',
  busDoorDiscard({ x: 1.16, y: 1.0, z: 3.65 })
  && busDoorDiscard({ x: -1.16, y: 1.8, z: 3.65 })
  && busDoorDiscard({ x: 1.10, y: 1.0, z: 3.26 }));
chk('aperture spares arch sliver, side panel, windshield',
  !busDoorDiscard({ x: 1.16, y: .60, z: 3.26 })
  && !busDoorDiscard({ x: 1.16, y: 1.0, z: 2.90 })
  && !busDoorDiscard({ x: 0, y: 1.8, z: 4.45 })
  && !busDoorDiscard({ x: 0, y: 1.0, z: 3.65 }));

// Entry: doorAngle reaches near max on BOTH sides and returns
// to shut; doorstep stands rear-clear of the leaf arc.
for (const side of [-1, 1] as const) {
  const d = doorstep('bus', side);
  const p = buildEntry('bus', 'in', d.x, d.z, 0);
  let maxA = 0;
  for (let i = 0; i <= 240; i++)
    maxA = Math.max(maxA, p.sample(i / 240).doorAngle);
  chk(`bus entry side ${side} swings leaf, ends shut/seated`,
    p.side === side && maxA > 1.4
    && p.sample(1).doorAngle === 0
    && p.sample(1).seatedW === 1,
    `maxAngle=${maxA.toFixed(2)} dur=${p.dur.toFixed(2)}`);
}
chk('bus doorstep rear of door sector (leaf-arc clear)',
  doorstep('bus', 1).z < ENTRY.bus.doorZ - .5
  && doorstep('bus', -1).z === doorstep('bus', 1).z);

// Interior: arch boxes over both axles, dials, split seats.
const interior = grp.children.find(
  c => c.name === 'bus_interior') as THREE.Mesh;
const ipos = interior.geometry.attributes.position;
const hasVertNear = (x: number, y: number, z: number,
    tol = .03, xtol = .5, ztol = .35) => {
  for (let i = 0; i < ipos.count; i++)
    if (Math.abs(ipos.getX(i) - x) < xtol
        && Math.abs(ipos.getY(i) - y) < tol
        && Math.abs(ipos.getZ(i) - z) < ztol) return true;
  return false;
};
chk('front + rear wheel-arch boxes present both sides',
  hasVertNear(1.0, 1.12, 2.86, .03, .15, .55)
  && hasVertNear(-1.0, 1.12, 2.86, .03, .15, .55)
  && hasVertNear(1.0, 1.12, -2.49, .03, .15, .60)
  && hasVertNear(-1.0, 1.12, -2.49, .03, .15, .60));
chk('arch top below passenger cushion underside',
  1.12 < BUS_INTERIOR.seatTopY - .11 + .02);
chk('dash dials on cowl rear face',
  hasVertNear(-.78, 1.48, 3.94, .07, .07, .03)
  && hasVertNear(-.52, 1.48, 3.94, .07, .07, .03));
chk('pedals ahead of foot sockets',
  hasVertNear(-.62, .94, 4.02, .10, .08, .05));
chk('split cushions: aisle edge at |x|.25 (aisle .50)',
  hasVertNear(.25, BUS_INTERIOR.seatTopY, BUS_INTERIOR.rowZ0,
    .03, .03, .25));
chk('interior tri budget still sane (<4.3k measured)',
  ipos.count / 3 < 4300, `tris=${ipos.count / 3}`);

console.log(fail ? `FAILURES ${fail}` : 'ALL PASS');
process.exit(fail ? 1 : 0);
