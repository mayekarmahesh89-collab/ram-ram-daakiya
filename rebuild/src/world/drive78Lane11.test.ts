// Drive78 lane11 sedan/bike visuals + turning (Ratin: sedan very
// bad/boxy, bike not proper, sedan/bike turning radius poor,
// white tyres historically). Audit measured on shipped GLBs:
// sedan 14,540 tris / bike 18,382 (real Digiboy models, not
// boxes) but trim+rim sit on near-black palette cells — trim
// eff ~sRGB(30,25,20), sedan rim darker than its tyre — so
// wheels read as black discs and the bike as a black blob;
// dead palette map flipped the same prims pale greige.
// darkCellFix drops the map and sets dusty warm darks. Turning
// numbers pinned as measured: kinematic Rmin is already tighter
// than real (sedan 2.92m, bike 1.70m) and village-band full-lock
// radius is grip-bound, so no steering change is made here —
// these pins stop a silent regression either way.
// Run: node --experimental-strip-types src/world/drive78Lane11.test.ts
import * as THREE from 'three';
import { treatVehicle, darkCellFix } from './assets.ts';
import { Vehicle, SPECS } from '../sim/vehicles.ts';
declare const process: any;
let pass = 0, fail = 0;
const ok = (c: boolean, m: string) => {
  c ? pass++ : fail++; if (!c) console.log('FAIL', m);
};
const lum = (c: THREE.Color) => .2126 * c.r + .7152 * c.g + .0722 * c.b;
// Treated tyre effective linear luminance (base .027/.023/.019
// x .88/.84/.78 darken x COLOR_0 ~.88): the black trim/rim must
// separate from, and never approach white.
const TYRE_LUM = .021;

const prim = (matName: string, meshName: string,
    base: [number, number, number], decoded = true) => {
  const root = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ name: matName });
  mat.color.setRGB(...base);
  mat.map = decoded
    ? new THREE.DataTexture(new Uint8Array([32, 28, 24, 255]), 1, 1)
    : new THREE.Texture(); // dead map: image never arrived
  if (decoded) (mat.map as THREE.DataTexture).needsUpdate = true;
  mat.vertexColors = true;
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);
  mesh.name = meshName; root.add(mesh);
  return { root, mesh };
};
const matOf = (mesh: THREE.Mesh) =>
  mesh.material as THREE.MeshStandardMaterial;

// Trim: sedan/bike/lorry, decoded AND dead palette map.
for (const [id, mesh] of [['sedan', 'trim'], ['bike', 'fork_trim'],
    ['lorry', 'trim']] as const) {
  for (const decoded of [true, false]) {
    const p = prim('trim', mesh, [.66, .62, .56], decoded);
    treatVehicle(p.root, id);
    const m = matOf(p.mesh);
    ok(m.map === null && m.color.getHex() === 0x453d33,
      `${id} trim ${decoded ? 'decoded' : 'dead'} map -> dusty dark set`);
    ok(lum(m.color) > TYRE_LUM * 1.8 && lum(m.color) < .12
      && m.color.r > m.color.b,
      `${id} trim separates from tyre black, warm, not pale lum=${lum(m.color).toFixed(3)}`);
    ok(m.metalness === 0 && m.roughness >= .8
      && m.envMapIntensity === .55,
      `${id} trim matte dielectric, env capped`);
  }
}
// Rim: sedan/lorry hub reads inside the tyre, never a pale disc.
for (const id of ['sedan', 'lorry'] as const) {
  for (const decoded of [true, false]) {
    const p = prim('rim', 'FL_rim', [.62, .58, .50], decoded);
    treatVehicle(p.root, id);
    const m = matOf(p.mesh);
    ok(m.map === null && m.color.getHex() === 0x5c554b,
      `${id} rim ${decoded ? 'decoded' : 'dead'} map -> dusty steel set`);
    ok(lum(m.color) > TYRE_LUM * 2.5
      && Math.max(m.color.r, m.color.g, m.color.b) < .2,
      `${id} rim hub brighter than tyre, nowhere near white lum=${lum(m.color).toFixed(3)}`);
    ok(m.metalness === .45 && m.roughness === .42,
      `${id} rim worn-alloy finish kept`);
  }
}
// Bike rim palette cell is bright (eff ~.061) — untouched path:
// map kept, Drive64 cap still applies. Non-Digiboy trim untouched.
{
  const p = prim('rim', 'F_rim', [.62, .58, .50]);
  treatVehicle(p.root, 'bike');
  const m = matOf(p.mesh);
  ok(!!m.map && Math.max(m.color.r, m.color.g, m.color.b) <= .300001,
    'bike rim keeps bright palette cell + cap');
  const q = prim('trim', 'trim', [.66, .62, .56]);
  treatVehicle(q.root, 'pickup');
  ok(!!matOf(q.mesh).map, 'pickup trim-named prim untouched');
  ok(darkCellFix('bike', 'rim') === null
    && darkCellFix('pickup', 'trim') === null
    && darkCellFix('sedan', 'trim') === 0x453d33,
    'darkCellFix scope is Digiboy sedan/bike/lorry only');
}

// Turning radius pins (measured Drive78, speed-pinned coast,
// full lock; bands +-15%): kinematic lock + steady radius.
const kinR = (id: 'sedan' | 'bike') => SPECS[id].wheelbase
  / Math.tan(SPECS[id].steerDeg * Math.PI / 180);
ok(Math.abs(kinR('sedan') - 2.92) < .05,
  `sedan kinematic Rmin ${kinR('sedan').toFixed(2)}m (real sedan ~3.8)`);
ok(Math.abs(kinR('bike') - 1.70) < .05,
  `bike kinematic Rmin ${kinR('bike').toFixed(2)}m`);
function steady(id: 'sedan' | 'bike', kmh: number, steer = 1) {
  const v = new Vehicle(id); let r: any;
  for (let i = 0; i < 480; i++) {
    v.speed = kmh / 3.6;
    r = v.step(1 / 60, { throttle: 0, steer, brake: false,
      handbrake: false });
  }
  return { R: (kmh / 3.6) / Math.abs(r.yawDeg * Math.PI / 180),
    lat: Math.abs(r.latG) };
}
const BANDS: Record<string, [number, number][]> = {
  sedan: [[10, 4.0], [20, 7.4], [40, 18.6]],
  bike: [[10, 2.5], [20, 5.1], [40, 16.5]],
};
for (const id of ['sedan', 'bike'] as const) {
  let prev = 0;
  for (const [kmh, want] of BANDS[id]) {
    const s = steady(id, kmh);
    ok(s.R > want * .85 && s.R < want * 1.15 && s.R > prev,
      `${id} full-lock R@${kmh} ${s.R.toFixed(1)}m ~${want} monotonic`);
    ok(s.lat < SPECS[id].gripG + .02,
      `${id} lat@${kmh} ${s.lat.toFixed(2)} inside grip ${SPECS[id].gripG}`);
    prev = s.R;
  }
  const partial = [.25, .5, .75, 1].map(st => steady(id, 20, st).R);
  ok(partial.every((R, i) => i === 0 || R < partial[i - 1]),
    `${id} more lock never wider @20 ${partial.map(R => R.toFixed(1)).join('/')}`);
}
console.log(`drive78Lane11: ${pass} PASS / ${fail} FAIL`);
process.exit(fail ? 1 : 0);
