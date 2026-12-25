// Drive28 B33 zero-reader harness (L5 Task 6 / v2 dead-code law):
// a lamp record with zero readers = build failure. Static source
// checks only (no three/DOM): producer in assets.ts, consumer in
// main.ts, all three fleets driven, emissive ratios, blink rate,
// tyre metalness 0, >=3 distinct paint variants per vehicle.
import { readFileSync } from 'node:fs';
const root = new URL('../', import.meta.url);
const assets = readFileSync(new URL('src/world/assets.ts', root), 'utf8');
const main = readFileSync(new URL('src/main.ts', root), 'utf8');
let fail = 0;
const chk = (n, ok, d = '') => { console.log(ok ? 'PASS' : 'FAIL', n, d); if (!ok) fail++; };

chk('producer: assets writes userData.lamps', /userData\.lamps\s*=/.test(assets));
const readers = (main.match(/userData\.lamps/g) || []).length;
chk('zero-reader: main reads userData.lamps', readers >= 1, `readers=${readers}`);
chk('driveLamps drives modelled brake/tail/reverse/head/turn',
  ['lamps.brake', 'lamps.tail', 'lamps.reverse', 'lamps.head', 'lamps.turn']
    .every(k => main.includes(k)));
chk('Drive79 overlay lamps suppressed when modelled lenses exist',
  /Object\.keys\(modelledLamps\)\.length > 0/.test(main));
chk('driveLamps called for player+parked+traffic',
  (main.match(/driveLamps\(/g) || []).length >= 4, // def + 3 fleets
  `calls=${(main.match(/driveLamps\(/g) || []).length}`);

const em = main.match(/LAMP_EMISSIVE = \{([^}]+)\}/)?.[1] ?? '';
const val = k => parseFloat(em.match(new RegExp(k + ':\\s*([0-9.]+)'))?.[1] ?? 'NaN');
chk('brake emissive >=3x tail', val('brake') >= 3 * val('tail'),
  `brake=${val('brake')} tail=${val('tail')}`);
chk('parked emissive <=0.12', val('parked') <= .12, `parked=${val('parked')}`);
const hz = parseFloat(main.match(/LAMP_BLINK_HZ = ([0-9.]+)/)?.[1] ?? 'NaN');
chk('indicator blink 1.4-1.8Hz', hz >= 1.4 && hz <= 1.8, `${hz}Hz`);

const tyre = assets.match(/kind === 'tyre'\) \{([\s\S]*?)\} else if/)?.[1] ?? '';
chk('tyre metalness 0', /mat\.metalness = 0;/.test(tyre));
chk('tyre roughness >=.85', parseFloat(tyre.match(/mat\.roughness = ([0-9.]+)/)?.[1] ?? '0') >= .85);

for (const id of ['pickup', 'tractor', 'cycle', 'scooter', 'auto', 'truck']) {
  const row = assets.match(new RegExp(id + ':\\s*\\[\\[(.*?)\\]\\],'))?.[1] ?? '';
  const variants = row.split('], [').map(v => v.trim()).filter(Boolean);
  chk(`paint variants ${id} >=3 distinct`, variants.length >= 3 &&
    new Set(variants).size === variants.length, `${variants.length} variants`);
}
chk('variant wired: vehicleMesh(id, variant) + traffic/switch spawns',
  /vehicleMesh\(id: string, variant/.test(assets) &&
  (main.match(/(spawn)?[vV]ehicleMesh\([^)]*paintVariantSeq/g) || []).length >= 2);

console.log(fail ? `LAMP HARNESS FAIL ${fail}` : 'LAMP HARNESS PASS');
process.exit(fail ? 1 : 0);
