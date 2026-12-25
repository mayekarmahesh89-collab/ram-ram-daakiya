#!/usr/bin/env node
// Drive82 lane05 perf gate — dependency-free GLB draw/tri ratchet.
// Why: perf law is <=150 draws / <=350k tris per frame (main+shadow),
// but the only frame census (tools/perf-census.mjs) is world-only,
// not in the test chain, and imports esbuild which is NOT a declared
// dependency (it resolves today only as vite's hoisted transitive).
// The Drive59 residual it adds (54 draws/67,876 tris) predates the
// 13-vehicle seeded fleet: one-of-each near fleet alone models at
// ~131 main draws / 171k tris, and the Drive75 tester worst frame
// was 246 draws / 315,639 tris with shadows OFF. The law is already
// bust; this gate therefore RATCHETS: any GLB prim/tri growth, any
// uncensused GLB, or fleet-model growth fails the chain, and the
// law bust is printed every run until a shadows-ON census passes.
// It does not claim the law passes. Lower a ceiling in the same
// commit that lands a measured reduction; never raise one silently.
// Usage: node tools/perf-gate.mjs [assetsDir]   (default public/assets)
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

// Raw GLB ceilings measured 2026-12-23 (drive82 lane05 census):
// draws = primitives x mesh-node references (pre-runtime-merge upper
// bound; mergeSkinned/mergeSameMaterial/lamp-merge cut NPC/vehicle
// runtime draws below raw — see REPORT), tris = indexed tri count.
export const CEILINGS = {
  'auto.glb': [5, 7606], // Drive125 tuk handlebar assembly measured
  'bike.glb': [13, 18382], 'bus.glb': [6, 19140], // Drive84 cab-glass +1 draw, accept owed
  'cycle.glb': [14, 3790], 'dakghar.glb': [13, 4674], 'hero.glb': [7, 8452],
  'house-a.glb': [4, 3309], 'lorry.glb': [19, 20956],
  'npc-dadi.glb': [37, 4150], 'npc-farmer.glb': [2, 4140],
  'npc-postman.glb': [49, 4152], 'npc-shopkeeper.glb': [2, 4128],
  'npc-woman.glb': [34, 4156], 'pickup.glb': [30, 12924],
  'ptruck.glb': [6, 19143], 'rpickup.glb': [6, 19022], // Drive84 cab-glass +1 draw each
  'scooter.glb': [4, 3644], 'sedan.glb': [19, 14540],
  'thar.glb': [5, 19482], 'tractor.glb': [12, 10994], 'truck.glb': [8, 4637],
  // Drive95 Sketchfab animal skins (replace procedural clay bodies;
  // instances: horse x2, cow x3, dog x4, camel x2, distance-culled
  // at 72 m in animalSkins; camel ceiling also closes the Drive94
  // uncensused-camel FAIL).
  'horse.glb': [3, 6499], 'cow.glb': [1, 5998],
  'dog.glb': [5, 15506], 'camel.glb': [2, 6586],
  // Drive95 Sketchfab vehicles (integrator meshopt bundle-fit tris).
  'willys.glb': [11, 12555], 'ttruck.glb': [11, 13723],
};
// Modelled near (<55 m) runtime main draws, one of each seeded type.
// Drive94 lane-perf: MEASURED per type with tools/perf-vehicles.mjs
// (real GLBs through treat+decals+merge+proxy), replacing the stale
// modelled rows (cycle 10->8, sedan/lorry 19->17/20 incl. decals,
// bike 13->10, truck 8->11 incl. decals, pickup 20->17 after the
// lamp majority-parent merge fix). Ceiling lowered 134 -> 128 in
// the same commit as the measured reduction, per gate law.
export const FLEET_NEAR_DRAWS = { cycle: 8, scooter: 4, auto: 5,
  tractor: 12, pickup: 19, truck: 9, sedan: 17, lorry: 18, bike: 10,
  bus: 6, ptruck: 6, thar: 5, rpickup: 6, willys: 11, ttruck: 12 };
  // Drive126 lane-perf H2: truck/lorry/ttruck decals merged
  // 3 panels -> 1 atlas mesh each (truckPaint.ts), so -2/type
  // (census counts meshes; lane spec's -1 assumed side panels
  // already shared a draw — they did not). Rows modelled from
  // construction, perf-vehicles re-census owed before quoting
  // as measured. Seats lane runtime adds (willys/ttruck tubs
  // +2+2, code doors +3x4) are NOT in this tool's count, same
  // exclusion as existing tubs/bus leaves: census 148 < 150
  // law is NOT whole-frame compliance.
  // Drive125 measured perf-vehicles composed: near 154, proxy 50,
  // shadow 15. Pickup +2 tacoma trim, auto +1 handlebar, ttruck
  // +3 decals; seated tubs/bus leaves are runtime adds not in tool.
  // Drive95 measured (perf-vehicles, 15 types): auto 6->4 (Sketchfab
  // tuk-tuk single mesh+wheels), +willys 11 +ttruck 11 new seeded types.
  // Drive96 tyre law: near still 148 (cycle tyre/spoke split merges
  // back matte); auto tyre opaque law puts wheels in core/proxy/
  // shadow in the perf tool too (was BLEND-excluded 0/0/0; browser
  // prep() already made them opaque) — proxy 44->45, shadow 15->16
  // one-of-each, willys proxy 3->2 (spare joins tyre/rim groups).
export const FLEET_NEAR_CEILING = 148; // Drive126 decal merge modelled, re-census owed; whole-frame law still bust
export const LAW = { draws: 150, tris: 350_000 };

export function glbStats(path) {
  const buf = readFileSync(path);
  if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error(path + ': not GLB');
  const clen = buf.readUInt32LE(12);
  const g = JSON.parse(buf.subarray(20, 20 + clen).toString('utf8'));
  const refs = new Map();
  for (const n of g.nodes ?? []) if (n.mesh !== undefined)
    refs.set(n.mesh, (refs.get(n.mesh) ?? 0) + 1);
  let draws = 0, tris = 0;
  (g.meshes ?? []).forEach((mesh, mi) => {
    const r = refs.get(mi) ?? 0;
    for (const pr of mesh.primitives ?? []) {
      const cnt = pr.indices !== undefined
        ? g.accessors[pr.indices].count
        : g.accessors[pr.attributes.POSITION].count;
      draws += r;
      if ((pr.mode ?? 4) === 4) tris += r * Math.floor(cnt / 3);
    }
  });
  return { draws, tris };
}

export function census(dir = 'public/assets') {
  const errors = [], rows = [];
  const onDisk = readdirSync(dir).filter(f => f.endsWith('.glb')).sort();
  for (const f of onDisk) if (!(f in CEILINGS))
    errors.push(f + ': uncensused GLB (add a ceiling row with its cost)');
  for (const [f, [cd, ct]] of Object.entries(CEILINGS)) {
    if (!onDisk.includes(f)) { errors.push(f + ': ceiling row but file missing'); continue; }
    const s = glbStats(join(dir, f));
    rows.push({ file: f, ...s, ceilingDraws: cd, ceilingTris: ct });
    if (s.draws > cd) errors.push(`${f}: draws ${s.draws} > ceiling ${cd}`);
    if (s.tris > ct) errors.push(`${f}: tris ${s.tris} > ceiling ${ct}`);
  }
  const fleet = Object.values(FLEET_NEAR_DRAWS).reduce((a, b) => a + b, 0);
  if (fleet > FLEET_NEAR_CEILING)
    errors.push(`fleet near model ${fleet} > ceiling ${FLEET_NEAR_CEILING}`);
  return { rows, errors, fleetNearDraws: fleet,
    totalDraws: rows.reduce((a, r) => a + r.draws, 0),
    totalTris: rows.reduce((a, r) => a + r.tris, 0) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const c = census(process.argv[2]);
  for (const r of [...c.rows].sort((a, b) => b.draws - a.draws))
    console.log(r.file.padEnd(22), String(r.draws).padStart(3), 'draws',
      String(r.tris).padStart(6), 'tris');
  console.log(`GLB total (all once, raw): ${c.totalDraws} draws / ${c.totalTris} tris`);
  console.log(`fleet near model (15 types): ${c.fleetNearDraws} main draws ` +
    `(ceiling ${FLEET_NEAR_CEILING}) — law is ${LAW.draws} draws / ${LAW.tris} tris ` +
    'for the WHOLE frame main+shadow: still bust (Drive75 worst 246 draws ' +
    'shadows-OFF); this gate ratchets, it does not pass the law.');
  for (const e of c.errors) console.log('FAIL', e);
  console.log(c.errors.length ? `perf-gate: ${c.errors.length} FAIL` : 'perf-gate: PASS (ratchet)');
  process.exit(c.errors.length ? 1 : 0);
}
