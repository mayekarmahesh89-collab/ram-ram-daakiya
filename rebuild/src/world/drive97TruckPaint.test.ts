// Drive97 lane TRUCK-PAINT gate. Pins: ttruck truckmat* body
// materials get paint treatment (were untreated: no tint/clearcoat/
// env cap, white dead-map hole), ptruck/ttruck paintFix saturation,
// lorry small-truck spec (1st johad cap untouched, monotonic box).
// Run: node --experimental-strip-types src/world/drive97TruckPaint.test.ts
import * as THREE from 'three';
import { treatVehicle, paintFix } from './assets.ts';
import { SPECS } from '../sim/vehicles.ts';
declare const process: any;
let pass = 0, fail = 0;
const ok = (c: boolean, m: string) => {
  c ? pass++ : fail++; if (!c) console.log('FAIL', m);
};

// Synthetic ttruck: body mesh with truckmat0..3 prims + wheel mesh
// sharing truckmat4 (shipped GLB material layout, Drive97 audit).
{
  const root = new THREE.Group();
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const mats = [0, 1, 2, 3, 4].map(i => {
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff });
    m.name = `truckmat${i}`; return m;
  });
  const body = new THREE.Mesh(geo, mats);
  body.name = 'body'; root.add(body);
  const wheel = new THREE.Mesh(geo, mats[4]);
  wheel.name = 'wheel_FL'; root.add(wheel);
  treatVehicle(root, 'ttruck');
  const treated = body.material as THREE.MeshPhysicalMaterial[];
  // Drive125 truckpaint scoped: 0/3/4 paint, 1 glass, 2 null.
  for (const i of [0, 3, 4]) {
    ok(treated[i].userData.treatment === 'paint',
      `truckmat${i} paint-treated (${treated[i].userData.treatment})`);
    ok(treated[i].envMapIntensity === .55,
      `truckmat${i} env capped .55 (${treated[i].envMapIntensity})`);
    ok(treated[i].clearcoat === .20,
      `truckmat${i} enamel clearcoat .20 (${treated[i].clearcoat})`);
  }
  ok(treated[1].userData.treatment === 'glass', 'truckmat1 glass');
  ok(treated[2].userData.treatment === undefined, 'truckmat2 untreated');
  ok((wheel.material as THREE.Material).userData.treatment === 'tyre',
    'wheel truckmat4 stays tyre');
}

// paintFix saturation muls exist and stay warm (B never above R).
for (const id of ['ptruck', 'ttruck']) {
  const fix = paintFix(id, 'body');
  ok(!!fix?.mul && fix.mul[2] < fix.mul[0] && fix.mul[0] > 1,
    `${id} warm saturation mul ${JSON.stringify(fix)}`);
}

// Lorry: 1st johad cap + monotonic box + raised cap/pull.
{
  const l = SPECS.lorry;
  ok(l.gearAccel[0] === 1.90, `lorry 1st johad cap kept ${l.gearAccel[0]}`);
  ok(l.gearAccel.every((a, i) => i === 0 || a < l.gearAccel[i - 1]),
    `lorry gearAccel monotonic ${l.gearAccel}`);
  ok(l.gearAccel[3] >= 1.46 && l.gearAccel[4] >= 1.08, // #11/Q7 lorry dropped Drive125
    `lorry mid/top pull ${l.gearAccel}`);
  ok(l.maxKmh === 88 && l.shiftS === .30,
    `lorry cap/shift ${l.maxKmh}/${l.shiftS}`);
}

console.log(`drive97TruckPaint: ${pass} pass, ${fail} fail`);
if (fail) process.exit(1);
