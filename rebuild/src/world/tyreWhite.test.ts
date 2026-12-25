// Drive59 w04 WHITE TYRES census gate (Ratin 2026-12-22: "vehicles
// still white tyres"). Drive58 w11 audit: every textured tyre GLB has
// white/absent baseColorFactor and no COLOR_0 — darkness lives only
// in the map — yet treatVehicle multiplied diffuse by (1.45,1.35,1.22).
// Decoded map: paled rubber. Dead/missing map (panel texture decode
// failure, the hero-white hole): white x1.45 clipped to pure white,
// and vehicles had no dead-map fallback or census row to catch it.
// This gate pins all three states: census FAILS the untreated
// white-base + dead-map tyre, and treatVehicle can never ship it.
// Run: node --experimental-strip-types src/world/tyreWhite.test.ts
import * as THREE from 'three';
import { treatVehicle, censusPerson, materialCensus } from './assets.ts';
declare const process: any;
let pass = 0, fail = 0;
const ok = (c: boolean, m: string) => { c ? pass++ : fail++; if (!c) console.log('FAIL', m); };
const near = (a: number, b: number, e = 1e-6) => Math.abs(a - b) < e;

const deadMap = () => new THREE.Texture(); // image never arrived
const decodedMap = () => {
  const t = new THREE.DataTexture(new Uint8Array([40, 40, 40, 255]), 1, 1);
  t.needsUpdate = true; return t;
};
const rootWith = (mat: THREE.MeshStandardMaterial, meshName = 'wheel_FL_tire') => {
  const root = new THREE.Group();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);
  mesh.name = meshName; root.add(mesh);
  return { root, mesh };
};
const matOf = (mesh: THREE.Mesh) =>
  mesh.material as THREE.MeshStandardMaterial;
const lastCensus = () => materialCensus[materialCensus.length - 1];
const FALLBACK = new THREE.Color(0x2e2a26); // fallbackTyreMat rubber

// 1. Census gate: untreated white-base + dead map FAILS census.
//    (Pre-Drive59 this exact state shipped: white x1.45 in sun.)
{
  const mat = new THREE.MeshStandardMaterial({ name: 'Tires' });
  mat.map = deadMap(); // base colour defaults white, as in the GLBs
  const { root } = rootWith(mat);
  censusPerson(root, 'assets/pickup.glb');
  const row = lastCensus();
  ok(row.whiteRisk === 1 && !row.ok,
    `census fails white-base + dead-map tyre (whiteRisk=${row.whiteRisk})`);
  ok(row.materials[0].map && !row.materials[0].mapDecoded,
    'census row records map present but not decoded');
}

// 2. Treated dead map: map dropped, fallback rubber, census passes.
{
  const mat = new THREE.MeshStandardMaterial({ name: 'Tires' });
  mat.map = deadMap();
  const { root, mesh } = rootWith(mat);
  treatVehicle(root, 'pickup');
  const m = matOf(mesh);
  ok(m.map === null && m.userData.tyreFallback === true,
    'dead-map tyre drops map + sets tyreFallback marker');
  ok(near(m.color.r, FALLBACK.r) && near(m.color.g, FALLBACK.g)
    && near(m.color.b, FALLBACK.b),
    `dead-map tyre is fallback rubber (${m.color.getHexString()})`);
  ok(Math.min(m.color.r, m.color.g, m.color.b) < .1,
    'fallback rubber nowhere near white');
  ok(m.metalness === 0 && near(m.roughness, .88),
    'tyre finish dielectric rough .88 (Drive96 law)');
  censusPerson(root, 'assets/pickup.glb');
  ok(lastCensus().whiteRisk === 0 && lastCensus().ok,
    'treated dead-map tyre passes census white gate');
}

// 3. Drive96: decoded map x TYRE_MUL[truck]=.45 (atlas texel
//    median sRGB 77-85 was the fleet's palest tyre) x warm ratio.
//    map kept, no channel above 1 (never brighter than source).
{
  const mat = new THREE.MeshStandardMaterial({ name: 'truck_rusty' });
  mat.map = decodedMap();
  const { root, mesh } = rootWith(mat);
  treatVehicle(root, 'truck');
  const m = matOf(mesh);
  ok(!!m.map && !m.userData.tyreFallback, 'decoded tyre keeps its map');
  ok(near(m.color.r, .432) && near(m.color.g, .414) && near(m.color.b, .387),
    `truck white base x TYRE_MUL .45 warm (${[m.color.r, m.color.g, m.color.b]})`);
  censusPerson(root, 'assets/truck.glb');
  ok(lastCensus().whiteRisk === 0, 'decoded-map tyre passes census');
}

// 4. Clamp: a base already lifted past 1 (the old 1.45 state, e.g.
//    double-treatment) can never survive — clamped then darkened.
{
  const mat = new THREE.MeshStandardMaterial({ name: 'Tires' });
  mat.color.setRGB(1.45, 1.35, 1.22);
  mat.map = decodedMap();
  const { root, mesh } = rootWith(mat);
  treatVehicle(root, 'pickup');
  const m = matOf(mesh);
  ok(near(m.color.r, 2.4) && near(m.color.g, 2.3) && near(m.color.b, 2.15),
    'over-1 base clamped to 1 before TYRE_MUL[pickup]=2.5 (Drive96 lift of sRGB-24 map)');
}

// 5. No map at all (cycle flat iron .16/.17/.19): fallback rubber,
//    not the old mid-grey-132 lift.
{
  const mat = new THREE.MeshStandardMaterial({ name: 'iron' });
  mat.color.setRGB(.16, .17, .19);
  const { root, mesh } = rootWith(mat, 'wheel_F_tire');
  treatVehicle(root, 'cycle');
  const m = matOf(mesh);
  ok(m.userData.tyreFallback === true
    && near(m.color.r, FALLBACK.r) && near(m.color.b, FALLBACK.b),
    'unmapped cycle tyre takes fallback rubber');
}

// 6. Atlas separation: ONE white-base material shared body + wheel
//    (auto/scooter/truck), dead map. Wheel clone goes fallback-dark;
//    body clone is paint and must not inherit the tyre fallback.
{
  const atlas = new THREE.MeshStandardMaterial({ name: 'auto_paint' });
  atlas.map = deadMap();
  const root = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), atlas);
  body.name = 'body';
  const wheel = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), atlas);
  wheel.name = 'wheel_FL';
  root.add(body, wheel);
  treatVehicle(root, 'auto');
  const wm = matOf(wheel), bm = matOf(body);
  ok(wm !== bm, 'atlas cloned per treatment (body/tyre separate)');
  ok(wm.userData.tyreFallback === true
    && Math.min(wm.color.r, wm.color.g, wm.color.b) < .1,
    'atlas wheel dead-map -> dark rubber, never white');
  ok(!bm.userData.tyreFallback, 'atlas body not tyre-fallbacked');
}

// 7. Vertex-coloured tyre (Digiboy ships today): base x TYRE_MUL,
//    capped .05 linear (pale base x pale COLOR_0 cannot ship grey).
{
  const mat = new THREE.MeshStandardMaterial(
    { name: 'Tires', vertexColors: true });
  mat.color.setRGB(.2, .2, .2);
  const { root, mesh } = rootWith(mat);
  treatVehicle(root, 'pickup');
  const m = matOf(mesh);
  ok(!m.userData.tyreFallback && near(m.color.r, .05)
    && near(m.color.b, .05 * .86 / .96),
    'vertex-coloured tyre capped .05 linear, hue ratio kept (Drive96)');
}

// 8. Drive63 lane15: every vehicle, representative GLB tyre
//    material/mesh names (audit of shipped GLBs), dead + decoded
//    map. No treated tyre may be white, lifted past source, or
//    metallic — scooter/tractor/sedan/lorry/bike were ungated.
{
  const cases: [string, string, string, boolean][] = [
    // id, material name, mesh name, vertexColours (Digiboy)
    ['cycle', 'iron', 'wheel_F_mesh', false],
    ['scooter', 'scooter_weathered', 'wheel_F_mesh', false],
    ['auto', 'auto_paint', 'wheel_RL', false],
    ['pickup', 'Tires', 'wheel_FL_tire', false],
    ['truck', 'truck_rusty', 'wheel_FL', false],
    ['tractor', 'daak_frontTireM', 'wheel_FL', false],
    ['sedan', 'tyre', 'FL_tyre', true],
    ['lorry', 'tyre', 'FL_tyre', true],
    ['bike', 'tyre', 'F_tyre', true],
  ];
  for (const [id, matName, meshName, vc] of cases) {
    for (const decoded of [false, true]) {
      const mat = new THREE.MeshStandardMaterial(
        { name: matName, vertexColors: vc });
      if (vc) mat.color.setRGB(.027, .023, .019); // Digiboy tyre base
      mat.map = decoded ? decodedMap() : deadMap();
      const { root, mesh } = rootWith(mat, meshName);
      treatVehicle(root, id);
      const m = matOf(mesh);
      const lum = .2126 * m.color.r + .7152 * m.color.g + .0722 * m.color.b;
      ok(m.metalness === 0 && near(m.roughness, .88) &&
         Math.max(m.color.r, m.color.g, m.color.b) <= 2.5 &&
         (decoded || vc ? lum < 2.6 : Math.min(m.color.r, m.color.g, m.color.b) < .1),
        `${id} tyre ${decoded ? 'decoded' : 'dead'} map: dark dielectric, never white (lane15) lum=${lum.toFixed(3)}`);
      censusPerson(root, `assets/${id}.glb`);
      ok(lastCensus().whiteRisk === 0,
        `${id} tyre ${decoded ? 'decoded' : 'dead'} passes census (lane15)`);
    }
  }
}

// 9. Drive63 lane15 seat/cloth dead-map white hole + chrome clamp
//    + rusty paint variants + fallback tyre/hub.
{
  for (const [matName, meshName] of [['seat_leather', 'body'],
      ['canvas_sack', 'body'], ['seat', 'seat']] as const) {
    const mat = new THREE.MeshStandardMaterial({ name: matName });
    mat.map = deadMap(); // white base + dead map, as shipped
    const { root, mesh } = rootWith(mat, meshName);
    treatVehicle(root, 'cycle');
    const m = matOf(mesh);
    ok(m.map === null && m.userData.seatFallback === true &&
       Math.min(m.color.r, m.color.g, m.color.b) < .35,
      `${matName} dead map -> worn fallback, never white (lane15) ${m.color.getHexString()}`);
  }
  { // decoded seat map keeps authored colour
    const mat = new THREE.MeshStandardMaterial({ name: 'seat_leather' });
    mat.map = decodedMap();
    const { root, mesh } = rootWith(mat, 'body');
    treatVehicle(root, 'cycle');
    ok(!!matOf(mesh).map && !matOf(mesh).userData.seatFallback,
      'decoded seat map kept (lane15)');
  }
  { // chrome lift clamped <=1, warm (blue lift smallest)
    const mat = new THREE.MeshStandardMaterial({ name: 'chrome' });
    mat.color.setRGB(.95, .95, .95);
    const { root, mesh } = rootWith(mat, 'trim_mesh');
    treatVehicle(root, 'pickup');
    const m = matOf(mesh);
    ok(Math.max(m.color.r, m.color.g, m.color.b) <= 1,
      `chrome clamped <=1 (lane15) ${[m.color.r, m.color.g, m.color.b].map(v => v.toFixed(2))}`);
  }
}
{
  const { PAINT_VARIANTS, fallbackVehicle } = await import('./assets.ts');
  for (const [id, variants] of Object.entries(PAINT_VARIANTS)) {
    ok(variants.length === 3, `${id} 3 paint variants (lane15)`);
    for (const [r, g, b] of variants)
      ok(b <= r + .02 && Math.max(r, g, b) <= 1.18 && Math.min(r, g, b) >= .5,
        `${id} variant [${r},${g},${b}] rusty-warm, no blue lift (lane15)`);
  }
  for (const id of ['cycle', 'scooter', 'auto', 'pickup', 'truck',
      'tractor', 'sedan', 'lorry', 'bike']) {
    const { group } = fallbackVehicle(id);
    const mats = new Set<string>();
    let tyreDark = false, hubDusty = false;
    group.traverse(o => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const m = mesh.material as THREE.MeshStandardMaterial;
      mats.add(m.color.getHexString());
      if (m.color.getHexString() === '2e2a26') tyreDark = true;
      if (m.color.getHexString() === '7a7268') hubDusty = true;
    });
    ok(tyreDark && hubDusty,
      `${id} fallback dark tyre + dusty hub (lane15)`);
  }
}


// Drive64 lane10: Digiboy rim base (.62,.58,.50) x COLOR_0 .88
// survived the dusty-steel lerp at ~.41 linear (pale disc in the
// dark tyre). Rim luminance capped .30; pickup rim_color untouched.
{
  const mat = new THREE.MeshStandardMaterial({ name: 'rim' });
  mat.color.setRGB(.62, .58, .50); mat.map = decodedMap();
  const { root, mesh } = rootWith(mat, 'FL_rim');
  treatVehicle(root, 'sedan');
  const m = matOf(mesh);
  ok(Math.max(m.color.r, m.color.g, m.color.b) <= .300001,
    `Digiboy rim capped dusty steel (${[m.color.r,m.color.g,m.color.b].map(v=>v.toFixed(3))})`);
  const mat2 = new THREE.MeshStandardMaterial({ name: 'rim_color' });
  mat2.color.setRGB(.30, .29, .27);
  const r2 = rootWith(mat2, 'wheel_FL_rim_color');
  treatVehicle(r2.root, 'pickup');
  const m2 = matOf(r2.mesh);
  ok(m2.color.r > .12 && m2.color.r < .18, // Drive96: dusty steel, was .247 pale disc
    `pickup rim_color dusty steel (${m2.color.r.toFixed(3)})`);
}
console.log(`tyre-white census tests: ${pass} PASS / ${fail} FAIL`);
process.exit(fail ? 1 : 0);
