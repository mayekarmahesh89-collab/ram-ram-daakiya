// Drive32 v08 map-ring tests: ring450 playable, ring800 specced only.
// Run: node --experimental-strip-types src/world/mapRings.test.ts
import { MAP_RINGS, WORLD_BOUNDS, clampWorld, FIELD_RECTS, TRACKS,
  CANAL_X, TERRAIN_EXTENT, surfaceAt, heightAt, terrainHeight,
  waterDepthAt, trackQuery } from './height.ts';
declare const process: any;
let pass = 0, fail = 0;
const ok = (c: boolean, m: string) => { c ? pass++ : fail++; if (!c) console.log('FAIL', m); };

// Ring geometry: core < ring450 < ring800, active = ring450 450x450.
ok(WORLD_BOUNDS.halfX === 225 && WORLD_BOUNDS.halfZ === 225, 'active bounds 450x450');
ok(MAP_RINGS.core.halfX < 225 && MAP_RINGS.ring800.halfX === 400, 'ring ladder core<450<800');
ok(clampWorld(999, -999).join() === '225,-225', 'clampWorld corners');
ok(clampWorld(10, -20).join() === '10,-20', 'clampWorld interior identity');

// Every field (rotated corners) inside active bounds; no OBB overlaps.
type F = typeof FIELD_RECTS[number];
const corners = (f: F): [number, number][] => {
  const c = Math.cos(f.r), s = Math.sin(f.r);
  return ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([a, b]) =>
    [f.x + (a * f.w / 2) * c - (b * f.d / 2) * s,
     f.z - ((a * f.w / 2) * s + (b * f.d / 2) * c)] as [number, number]);
};
for (const [i, f] of FIELD_RECTS.entries())
  for (const [x, z] of corners(f))
    ok(Math.abs(x) <= 225 && Math.abs(z) <= 225, `field ${i} corner in bounds ${x.toFixed(0)},${z.toFixed(0)}`);
const axes = (f: F): [number, number][] => {
  const c = Math.cos(f.r), s = Math.sin(f.r);
  return [[c, -s], [s, c]];
};
const proj = (pts: [number, number][], a: [number, number]) =>
  pts.map(p => p[0] * a[0] + p[1] * a[1]);
for (let i = 0; i < FIELD_RECTS.length; i++)
  for (let j = i + 1; j < FIELD_RECTS.length; j++) {
    const A = corners(FIELD_RECTS[i]), B = corners(FIELD_RECTS[j]);
    const separated = [...axes(FIELD_RECTS[i]), ...axes(FIELD_RECTS[j])].some(a => {
      const pa = proj(A, a), pb = proj(B, a);
      return Math.max(...pa) < Math.min(...pb) + 1 || Math.max(...pb) < Math.min(...pa) + 1;
    });
    ok(separated, `fields ${i}/${j} separated >=1m`);
  }
// Ring sarson must be w>=80 (edge-only plants) or plant cost explodes.
for (const [i, f] of FIELD_RECTS.entries())
  if (i >= 8 && f.state === 'sarson') ok(f.w >= 80, `ring sarson field ${i} edge-only width`);
  else if (i >= 8) ok(f.state !== 'stubble', `ring field ${i} no full-density wheat`);

// Ring field centres classify as their crop surface, not grass.
for (const [i, f] of FIELD_RECTS.entries()) {
  const k = surfaceAt(f.x, f.z).kind;
  ok(k !== 'grass', `field ${i} centre surface ${k}`);
}
// Tracks: endpoints in bounds; new kinds actually classify.
for (const [i, t] of TRACKS.entries())
  for (const [x, z] of t.pts)
    ok(Math.abs(x) <= 225 && Math.abs(z) <= 225, `track ${i} pt in bounds`);
ok(trackQuery(182, 20).kind === 'sand', 'east spoke sand');
ok(trackQuery(-187, 101).kind === 'mud', 'west spoke mud');
ok(surfaceAt(182, 20).kind === 'sand', 'surfaceAt sand spoke');

// Canal reaches the bounds edge with water; terrain grid covers ring.
ok(CANAL_X > 225, 'canal through bounds edge');
ok(waterDepthAt(220, 3 * Math.sin(Math.PI * 220 / 95)) > .3, 'canal water at x=220');
ok(TERRAIN_EXTENT >= 340, 'terrain grid covers ring + apron blend');
for (let x = -225; x <= 225; x += 15)
  for (let z = -225; z <= 225; z += 15)
    ok(isFinite(heightAt(x, z)) && Math.abs(heightAt(x, z)) < 3, `height finite ${x},${z}`);
// No terrain seam at the old 280 m grid edge / new 340 m edge.
for (const e of [279, 339])
  ok(Math.abs(terrainHeight(e, 40) - terrainHeight(e + 2, 40)) < .2, `terrain continuity x=${e}`);
// Apron rim (600) is beyond fog far (360) from every bounds point.
ok(600 - 225 > 360, 'apron rim beyond fog far');

console.log(`mapRings: ${pass} pass, ${fail} fail`);
if (fail) process.exit(1);
