// Drive86 lane-truck: Tacoma headlights wrong/different + small,
// Indian truck paint hidden/duplicated. Pins: housing vs projector
// lamp split, x1.09 visual scale + fallback/TRAFFIC_FIT seats,
// duplicate rear card gone from truck/pickup, decal env cap.
// Run: node --experimental-strip-types src/world/drive86TruckTacoma.test.ts
declare const process: any;
// @ts-ignore node builtin in test
import { readFileSync } from 'node:fs';
import { lampColour, VEHICLE_VISUAL_SCALE, fallbackVehicle }
  from './assets.ts';
let fail = 0;
const ok = (n: string, c: boolean, d = '') => {
  console.log(c ? 'PASS' : 'FAIL', n, d); if (!c) fail++; };

// Housing dark smoked, projector bright: not one cream slab.
{
  const front = lampColour('front_lights')!;
  const head = lampColour('headlights')!;
  ok('front_lights housing dark', front.color < 0x333333,
    `0x${front.color.toString(16)}`);
  ok('headlights projector smoked chrome + warm emissive (Drive97)',
    head.color > 0x606060 && head.color < 0xb0b0b0
    && head.emissive === 0xffe9b8);
  ok('housing emissive dimmer hue than projector (DRL, not beam)',
    front.emissive !== head.emissive);
  ok('other lamp hues unchanged',
    lampColour('rear_lights')!.emissive === 0xd81a08
    && lampColour('turnsignal_lights')!.emissive === 0xe07a10);
}
// Scale: GLB 1.65H x1.09 = 1.80 roof (hero 1.62, door 1.80);
// fallback cab top matches, footprint is full-size Tacoma.
{
  ok('pickup visual scale 1.09', VEHICLE_VISUAL_SCALE.pickup === 1.09);
  ok('scaled roof 1.80m', Math.abs(1.652 * 1.09 - 1.80) < .01);
  const { group } = fallbackVehicle('pickup');
  let maxY = 0, maxZ = 0;
  group.traverse((o: any) => {
    if (!o.isMesh) return;
    o.geometry.computeBoundingBox();
    const b = o.geometry.boundingBox;
    maxY = Math.max(maxY, o.position.y + b.max.y);
    maxZ = Math.max(maxZ, Math.abs(o.position.z)
      + Math.max(Math.abs(b.min.z), Math.abs(b.max.z)));
  });
  ok('fallback cab top ~1.78 (was 1.66)', maxY > 1.72 && maxY < 1.85,
    `top=${maxY.toFixed(2)}`);
  ok('fallback half-length ~2.54 (was 2.10)', maxZ > 2.45,
    `half=${maxZ.toFixed(2)}`);
}
// Wiring pins.
{
  const main = readFileSync(new URL('../main.ts', import.meta.url), 'utf8');
  const assets = readFileSync(new URL('./assets.ts', import.meta.url), 'utf8');
  const paint = readFileSync(new URL('./truckPaint.ts', import.meta.url), 'utf8');
  ok('scale applied to loaded model',
    assets.includes('model.scale.setScalar(vScale)'));
  ok('TRAFFIC_FIT pickup seats scaled (beam at projector)',
    main.includes('frontZ: 2.45, headX: .65, headY: 1.04'));
  ok('duplicate rear card auto-only (truck paint unhidden, '
    + 'Tacoma tailgate clean)',
    main.includes("if (group.userData.truckArt || id !== 'auto') return;"));
  ok('truck paint decal env capped .35',
    paint.includes('envMapIntensity: .35'));
}
console.log(fail ? `drive86TruckTacoma: ${fail} FAIL`
  : 'drive86TruckTacoma: PASS');
process.exit(fail ? 1 : 0);
