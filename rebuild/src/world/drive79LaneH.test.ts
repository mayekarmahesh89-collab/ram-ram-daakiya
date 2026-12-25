// Drive79 Lane H — sedan/bike seat+glass dark cells, Tacoma
// presence, horse suspension COM lift. Measured on shipped GLBs
// (UV-sampled palette texels): seat texMed sRGB(32,27,22) base
// .88/.84/.78 COLOR_0~.97 (eff ~.011 linear, dead map = white
// seat via the !vertexColors fallback gate); sedan glass eff
// ~(.012,.026,.033) after the 0x8fa5ad multiply. darkCellFix
// (lane11 pattern) sets dusty colours, map dropped every state.
// Horse: trot barrel never rose in suspension, gallop gathered
// suspension sat at lift 0 — horseBodyBob lift law fixed.
// Run: node --experimental-strip-types src/world/drive79LaneH.test.ts
import * as THREE from 'three';
import { treatVehicle, darkCellFix } from './assets.ts';
import { horseBodyBob, horsePhaseOffsets } from './animals.ts';
import { PARKED_SEED, vehicleLabel } from './fleet.ts';
import { SPECS } from '../sim/vehicles.ts';
declare const process: any;
let pass = 0, fail = 0;
const ok = (c: boolean, m: string) => {
  c ? pass++ : fail++; if (!c) console.log('FAIL', m);
};
const lum = (c: THREE.Color) => .2126 * c.r + .7152 * c.g + .0722 * c.b;
const prim = (matName: string, meshName: string,
    base: [number, number, number], decoded = true) => {
  const root = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ name: matName });
  mat.color.setRGB(...base);
  mat.map = decoded
    ? new THREE.DataTexture(new Uint8Array([32, 28, 24, 255]), 1, 1)
    : new THREE.Texture();
  if (decoded) (mat.map as THREE.DataTexture).needsUpdate = true;
  mat.vertexColors = true; // Digiboy prims carry COLOR_0
  mat.opacity = .42;
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);
  mesh.name = meshName; root.add(mesh);
  return { root, mesh };
};
const matOf = (mesh: THREE.Mesh) =>
  mesh.material as THREE.MeshStandardMaterial;

// Seat: sedan/bike/lorry, decoded AND dead map (dead was white).
for (const id of ['sedan', 'bike', 'lorry'] as const) {
  for (const decoded of [true, false]) {
    const p = prim('seat', 'static_seat', [.88, .84, .78], decoded);
    treatVehicle(p.root, id);
    const m = matOf(p.mesh);
    ok(m.map === null && m.color.getHex() === 0x4a3828,
      `${id} seat ${decoded ? 'decoded' : 'dead'} -> worn brown set`);
    ok(lum(m.color) > .021 * 1.5 && lum(m.color) < .12
      && m.color.r > m.color.b && m.roughness === .62
      && m.envMapIntensity === .3,
      `${id} seat separates from tyre/trim, leather finish lum=${lum(m.color).toFixed(3)}`);
  }
}
// Glass: sedan/lorry set dusty blue-grey, opacity/glint kept;
// pickup glass + bike (no glass prim) untouched scope.
for (const id of ['sedan', 'lorry'] as const) {
  for (const decoded of [true, false]) {
    const p = prim('glass', 'static_glass', [.094, .158, .179], decoded);
    treatVehicle(p.root, id);
    const m = matOf(p.mesh);
    ok(m.map === null && m.color.getHex() === 0x66787e
      && m.transparent && m.opacity >= .42 && m.opacity <= .55
      && m.roughness === .07 && m.envMapIntensity === .8,
      `${id} glass ${decoded ? 'decoded' : 'dead'} -> dusty blue-grey, glint kept`);
    ok(lum(m.color) > .08 && lum(m.color) < .25 && m.color.b > m.color.r,
      `${id} glasshouse separates from trim black lum=${lum(m.color).toFixed(3)}`);
  }
}
ok(darkCellFix('pickup', 'seat') === null
  && darkCellFix('pickup', 'glass') === null
  && darkCellFix('bike', 'glass') === null
  && darkCellFix('truck', 'seat') === null,
  'seat/glass fix scope is Digiboy sedan/bike/lorry only');
{ const p = prim('glass', 'pickup_glass', [.008, .013, .018]);
  treatVehicle(p.root, 'pickup');
  ok(!matOf(p.mesh).map && matOf(p.mesh).opacity === .42, // Drive96: dusty glass set, map dropped
    'pickup (Tacoma) glass dusty set (Drive96)'); }

// Tacoma present: seeded on Dakghar track near spawn, labelled,
// and the fleet carries exactly one seed per type incl sedan/bike.
{
  const tac = PARKED_SEED.filter(s => s.id === 'pickup');
  ok(tac.length === 1 && tac[0].x === -3 && tac[0].z === 51
    && vehicleLabel('pickup') === 'double-cab pickup',
    'pickup seeded (-3,51) + labelled double-cab pickup');
  ok(PARKED_SEED.some(s => s.id === 'sedan')
    && PARKED_SEED.some(s => s.id === 'bike'),
    'sedan + bike seeded in village');
  // Faster/realistic numbers as measured (laneA owns accel):
  ok(SPECS.sedan.maxKmh === 132 && SPECS.bike.maxKmh === 96
    && SPECS.pickup.maxKmh === 168 /* laneI deliberate cap */,
    `tops sedan/bike/Tacoma ${SPECS.sedan.maxKmh}/${SPECS.bike.maxKmh}/${SPECS.pickup.maxKmh}kmh pinned (change = deliberate)`);
}

// Horse body bob: trot rises in BOTH diagonal suspensions
// (peaks near cyc .165/.665), walk drop-only, gallop extended
// peak + smaller gathered bump, canter lift kept.
{
  const bob = (spd: number, cyc: number) =>
    horseBodyBob(spd, cyc * Math.PI * 2);
  const scan = (spd: number) => Array.from({ length: 200 },
    (_, i) => bob(spd, i / 200));
  const trot = scan(3.2), walk = scan(1.0), gal = scan(16.67);
  ok(Math.max(...trot) > .008 && Math.max(...trot) < .03,
    `trot suspension lift ${(Math.max(...trot) * 100).toFixed(1)}cm`);
  ok(bob(3.2, .165) > .005 && bob(3.2, .665) > .005
    && bob(3.2, .165) > bob(3.2, .415),
    'trot lift peaks in both suspensions, trough at diagonal stance');
  ok(Math.max(...walk) <= .001,
    `walk drop-only (no suspension) max=${Math.max(...walk).toFixed(3)}`);
  ok(Math.max(...gal) > .07 && bob(16.67, .61) > .015
    && bob(16.67, .61) < Math.max(...gal) * .6,
    `gallop extended peak ${(Math.max(...gal) * 100).toFixed(1)}cm + gathered bump ${(bob(16.67, .61) * 100).toFixed(1)}cm`);
  ok(Math.max(...scan(6.5)) > .015, 'canter suspension lift kept');
  // Footfall order sanity (touchdown cyc = off-.25): gallop
  // RL,RR,FL,FR transverse; trot diagonal pairs together.
  const td = (amp: number) => horsePhaseOffsets(amp)
    .map(o => ((o - .25) % 1 + 1) % 1);
  const g = td(.80), t = td(.55);
  ok(g[2] < g[3] && g[3] > .7 && g[0] > .1 && g[0] < g[1],
    `gallop transverse RL/RR/FL/FR td=${g.map(x => x.toFixed(2)).join('/')}`);
  ok(Math.abs(t[0] - t[3]) < .01 && Math.abs(t[1] - t[2]) < .01,
    `trot diagonal pairs td=${t.map(x => x.toFixed(2)).join('/')}`);
}
console.log(`drive79LaneH: ${pass} PASS / ${fail} FAIL`);
process.exit(fail ? 1 : 0);
