#!/usr/bin/env node
// Drive35 manifest audit: the numbers penetration-probe.mjs hides
// behind its squeeze exemption + auto-whitelist. Usage:
//   node tools/export-collider-manifest.mjs collider-manifest.json
//   node tools/drive35-manifest-audit.mjs collider-manifest.json
// Prints: unwhitelisted overlaps WITH penetration depth, whitelist
// census by reason, hero/truck squeeze pockets (grid resolve,
// residual >1cm, worst spots + blocking ids), tree collider radii,
// body-height nonSolids (walk-through candidates), door gaps.
import { readFileSync } from 'node:fs';
import { signedDist } from './penetration-probe.mjs';

const m = JSON.parse(readFileSync(process.argv[2] || 'collider-manifest.json', 'utf8'));
const centre = s => s.kind === 'capsule' ? [(s.ax + s.bx) / 2, (s.az + s.bz) / 2] : [s.x, s.z];
const boundR = s => s.kind === 'circle' ? s.r
  : s.kind === 'obb' ? Math.hypot(s.hw, s.hd)
  : Math.hypot(s.bx - s.ax, s.bz - s.az) / 2 + s.r;
function perimeter(s, n = 72) {
  const pts = [];
  if (s.kind === 'circle') for (let i = 0; i < n; i++) {
    const a = i / n * 2 * Math.PI; pts.push([s.x + Math.cos(a) * s.r, s.z + Math.sin(a) * s.r]);
  } else if (s.kind === 'obb') {
    const c = Math.cos(s.rot || 0), sn = Math.sin(s.rot || 0), per = n / 4;
    for (let i = 0; i < per; i++) { const u = -1 + 2 * i / per;
      for (const [lx, lz] of [[u * s.hw, -s.hd], [u * s.hw, s.hd], [-s.hw, u * s.hd], [s.hw, u * s.hd]])
        pts.push([s.x + lx * c + lz * sn, s.z - lx * sn + lz * c]); }
  } else {
    const len = Math.hypot(s.bx - s.ax, s.bz - s.az) || 1;
    const px = -(s.bz - s.az) / len, pz = (s.bx - s.ax) / len;
    for (let i = 0; i < n / 2; i++) { const t = i / (n / 2 - 1);
      const cx = s.ax + (s.bx - s.ax) * t, cz = s.az + (s.bz - s.az) * t;
      pts.push([cx + px * s.r, cz + pz * s.r], [cx - px * s.r, cz - pz * s.r]); }
  }
  return pts;
}
// Penetration depth of A into B: deepest perimeter/centre sample.
const penDepth = (A, B) => Math.max(0,
  -Math.min(...perimeter(A.collider).map(([x, z]) => signedDist(B.collider, x, z)),
            signedDist(B.collider, ...centre(A.collider)),
            ...perimeter(B.collider).map(([x, z]) => signedDist(A.collider, x, z)),
            signedDist(A.collider, ...centre(B.collider))));

const solid = m.entries.filter(e => e.collider
  && !['soft', 'nonSolid', 'trigger'].includes(e.cls));
const wl = new Set(m.overlapWhitelist.map(([a, b]) => [a, b].sort().join('|')));
const byReason = {};
for (const [, , r] of m.overlapWhitelist)
  byReason[r.replace(/'[^']+'/, "'<group>'")] = (byReason[r.replace(/'[^']+'/, "'<group>'")] || 0) + 1;
console.log(`entries=${m.entries.length} solid=${solid.length} doors=${m.doors.length} ` +
  m.doors.map(d => `${d.id}@(${d.x},${d.z}) w=${d.width}`).join(' '));
console.log(`whitelisted overlaps=${m.overlapWhitelist.length}`, byReason);
let overlaps = 0; const unwhite = [];
for (let i = 0; i < solid.length; i++) for (let j = i + 1; j < solid.length; j++) {
  const A = solid[i], B = solid[j];
  const [ax, az] = centre(A.collider), [bx, bz] = centre(B.collider);
  if (Math.hypot(ax - bx, az - bz) > boundR(A.collider) + boundR(B.collider)) continue;
  const pen = penDepth(A, B);
  if (pen > 0.01) { overlaps++;
    if (!wl.has([A.id, B.id].sort().join('|')))
      unwhite.push({ pair: `${A.id} x ${B.id}`, pen: +pen.toFixed(3),
        at: [+((ax + bx) / 2).toFixed(2), +((az + bz) / 2).toFixed(2)] });
  }
}
console.log(`solid overlaps (pen>1cm)=${overlaps} unwhitelisted=${unwhite.length}`);
for (const u of unwhite.sort((a, b) => b.pen - a.pen))
  console.log(`  OVERLAP ${u.pair} pen=${u.pen}m mid=(${u.at})`);

// Squeeze pockets: iterative deepest-push resolve (main.ts contract:
// 12 passes, re-query) on a grid; residual = still penetrating.
const blockers = m.entries.filter(e => e.collider && e.cls === 'hard');
const hash = new Map(), CELL = 8;
for (const e of blockers) {
  const [cx, cz] = centre(e.collider), R = boundR(e.collider) + 2;
  for (let gx = Math.floor((cx - R) / CELL); gx <= Math.floor((cx + R) / CELL); gx++)
    for (let gz = Math.floor((cz - R) / CELL); gz <= Math.floor((cz + R) / CELL); gz++) {
      const k = gx + ',' + gz; (hash.get(k) || hash.set(k, []).get(k)).push(e);
    }
}
function resolve(x, z, r) {
  let worst = null;
  for (let pass = 0; pass < 12; pass++) {
    const near = hash.get(Math.floor(x / CELL) + ',' + Math.floor(z / CELL)) || [];
    let deep = null;
    for (const e of near) {
      const sd = signedDist(e.collider, x, z);
      if (sd < r && (!deep || sd < deep.sd)) deep = { e, sd };
    }
    if (!deep) return { x, z, residual: 0, id: null };
    worst = deep;
    // push along numeric gradient of signedDist (away from shape)
    const h = 0.01, s0 = deep.sd;
    let gx = signedDist(deep.e.collider, x + h, z) - s0;
    let gz = signedDist(deep.e.collider, x, z + h) - s0;
    const gl = Math.hypot(gx, gz);
    if (gl < 1e-9) { gx = 1; gz = 0; } else { gx /= gl; gz /= gl; }
    x += gx * (r - s0); z += gz * (r - s0);
  }
  const near = hash.get(Math.floor(x / CELL) + ',' + Math.floor(z / CELL)) || [];
  let residual = 0, id = null;
  for (const e of near) { const sd = signedDist(e.collider, x, z);
    if (r - sd > residual) { residual = r - sd; id = e.id; } }
  return { x, z, residual, id: id || worst?.e.id };
}
for (const [name, r, step] of [['hero r=.35', .35, .5], ['truck r=1.1', 1.1, 1]]) {
  let pts = 0, pockets = 0; const worst = [];
  for (let x = m.bounds.minX; x <= m.bounds.maxX; x += step)
    for (let z = m.bounds.minZ; z <= m.bounds.maxZ; z += step) {
      pts++;
      const res = resolve(x, z, r);
      if (res.residual > 0.01) { pockets++;
        worst.push({ residual: +res.residual.toFixed(3), id: res.id,
          from: [+x.toFixed(1), +z.toFixed(1)],
          to: [+res.x.toFixed(2), +res.z.toFixed(2)] });
      }
    }
  worst.sort((a, b) => b.residual - a.residual);
  console.log(`${name}: grid=${pts} squeeze-pocket pts=${pockets} ` +
    `(${(100 * pockets / pts).toFixed(2)}%) worst:`);
  for (const w of worst.slice(0, 8))
    console.log(`  residual=${w.residual}m vs ${w.id} from (${w.from}) -> (${w.to})`);
}
const trees = m.entries.filter(e => e.id.startsWith('tree-') && e.collider?.kind === 'circle')
  .sort((a, b) => b.collider.r - a.collider.r);
console.log(`trees=${trees.length} collider r top: ` + trees.slice(0, 6)
  .map(e => `${e.id} r=${e.collider.r.toFixed(2)}@(${e.collider.x.toFixed(1)},${e.collider.z.toFixed(1)})`).join(' '));
const ghosts = m.entries.filter(e => e.cls === 'nonSolid' && e.collider
  && e.y0 < 1.7 && e.y1 > 0.35 && boundR(e.collider) < 20);
console.log(`body-height nonSolids (walk-through, excl. sky/horizon/crop): ${ghosts.length}`);
for (const e of ghosts) console.log(`  GHOST ${e.id} y[${e.y0},${e.y1}] ${e.nonSolidReason || ''}`);
