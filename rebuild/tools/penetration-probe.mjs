#!/usr/bin/env node
// B19/60 — Penetration probe (Drive28, Lead L3-colliders §3, builder B5 there).
//
// Four layers, zero = all pass:
//   L1 Census   every visible solid has a collider (or nonSolidReason),
//               every collider has a visual/entity, visual<->collider
//               mismatch audit (area >15% or surface deviation >0.10m on
//               hard class = FAIL), duplicate ids, r<=0, NaN.
//   L2 Static   grid 0.25m over proof triangle, 0.5m whole map: after
//               iterative resolve, residual penetration <=0.001m;
//               collider-vs-collider overlap report (whitelist w/ reason);
//               invisible-wall scan (collider >0.10m outside visual).
//   L3 Dynamic  seeded fuzz: hero walk/sprint/bail-slide (9m/s), cycle/
//               scooter/auto/pickup/tractor/truck at class top speed, NPC
//               wander — aimed at every hard collider from 16 directions +
//               random traverses (>=200k substeps default): no tunnelling
//               (segment vs shape), residual <=0.001m, corner-wedge escape
//               <=2s, step-up 0.35m climbed / 0.45m blocked, door gap
//               >=0.9m passable (wall beside it blocks), parapet not
//               squeezable (capsule or chain-gap check).
//   L4 Visual   emits ?colliders=1 overlay spec + screenshot matrix
//               manifest (8 angles x triangle districts) + a reproducible
//               camera pose per worst offender. Headless cannot take the
//               shots (B6 overlay builder does); L4 here is manifest-only
//               and says so. Headless PASS is necessary, never sufficient:
//               Ratin re-tests his exact walk-through spots in real Chrome.
//
// Input: a manifest JSON (see defaultManifest() for the schema) exported
// from the collider registry once B1/B2 land, or the built-in corrected
// proof-triangle fixture (positions from buildings.ts/testLoop.ts, shapes
// measured per L3 §1.3 instead of the current hand-guessed radii).
// Until the registry exists this probe proves the *contract* and catches
// planted faults; it does NOT prove the shipped world is clean.
//
// Resolve model = the L3 contract B3/B4 must implement: swept/substepped
// so travel <=0.25m per substep, iterate-to-convergence (max 4 passes),
// residual measured. Use --substep-travel=999 to model today's discrete
// 60Hz push-out and watch thin colliders tunnel.
//
// Usage:
//   node tools/penetration-probe.mjs [--manifest f.json] [--seed 28]
//        [--substeps 200000] [--out report.json] [--quick]
//        [--substep-travel 0.25] [--allow-unproven]
// Exit 0 = zero penetration, 1 = failures (worst-20 printed), 2 = usage.

import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const TOL = { residual: 0.001, surfaceDev: 0.10, areaMismatch: 0.15, stepUp: 0.35 };
const HERO_R = 0.35, HERO_H = 1.7;

// ---------- geometry: signed distance is the probe's primitive ----------
export function signedDist(s, x, z) {
  if (s.kind === 'circle') return Math.hypot(x - s.x, z - s.z) - s.r;
  if (s.kind === 'capsule') {
    const abx = s.bx - s.ax, abz = s.bz - s.az;
    const t = Math.max(0, Math.min(1,
      ((x - s.ax) * abx + (z - s.az) * abz) / (abx * abx + abz * abz || 1)));
    return Math.hypot(x - (s.ax + abx * t), z - (s.az + abz * t)) - s.r;
  }
  if (s.kind === 'obb') {
    const dx = x - s.x, dz = z - s.z, c = Math.cos(s.rot || 0), sn = Math.sin(s.rot || 0);
    const lx = dx * c - dz * sn, lz = dx * sn + dz * c; // world->local (collision.ts)
    const qx = Math.abs(lx) - s.hw, qz = Math.abs(lz) - s.hd;
    return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0);
  }
  throw new Error(`unknown shape kind ${s.kind}`);
}
function shapeArea(s) {
  if (s.kind === 'circle') return Math.PI * s.r * s.r;
  if (s.kind === 'obb') return 4 * s.hw * s.hd;
  const len = Math.hypot(s.bx - s.ax, s.bz - s.az);
  return 2 * s.r * len + Math.PI * s.r * s.r;
}
function shapeCentre(s) {
  return s.kind === 'capsule' ? [(s.ax + s.bx) / 2, (s.az + s.bz) / 2] : [s.x, s.z];
}
function shapeBoundR(s) {
  if (s.kind === 'circle') return s.r;
  if (s.kind === 'obb') return Math.hypot(s.hw, s.hd);
  return Math.hypot(s.bx - s.ax, s.bz - s.az) / 2 + s.r;
}
function perimeterPoints(s, n = 72) {
  const pts = [];
  if (s.kind === 'circle') {
    for (let i = 0; i < n; i++) { const a = i / n * 2 * Math.PI; pts.push([s.x + Math.cos(a) * s.r, s.z + Math.sin(a) * s.r]); }
  } else if (s.kind === 'obb') {
    const c = Math.cos(s.rot || 0), sn = Math.sin(s.rot || 0), per = n / 4;
    for (let i = 0; i < per; i++) {
      const u = -1 + 2 * i / per;
      for (const [lx, lz] of [[u * s.hw, -s.hd], [u * s.hw, s.hd], [-s.hw, u * s.hd], [s.hw, u * s.hd]])
        pts.push([s.x + lx * c + lz * sn, s.z - lx * sn + lz * c]);
    }
  } else {
    const len = Math.hypot(s.bx - s.ax, s.bz - s.az) || 1;
    const px = -(s.bz - s.az) / len, pz = (s.bx - s.ax) / len, per = n / 2;
    for (let i = 0; i < per; i++) {
      const t = i / (per - 1), cx = s.ax + (s.bx - s.ax) * t, cz = s.az + (s.bz - s.az) * t;
      pts.push([cx + px * s.r, cz + pz * s.r], [cx - px * s.r, cz - pz * s.r]);
    }
  }
  return pts;
}
function pushNormal(s, x, z) { // analytic; centre-inside exits shallowest face
  if (s.kind === 'circle') {
    const dx = x - s.x, dz = z - s.z, d = Math.hypot(dx, dz);
    return d > 1e-9 ? [dx / d, dz / d] : [1, 0];
  }
  if (s.kind === 'capsule') {
    const abx = s.bx - s.ax, abz = s.bz - s.az;
    const t = Math.max(0, Math.min(1,
      ((x - s.ax) * abx + (z - s.az) * abz) / (abx * abx + abz * abz || 1)));
    const dx = x - (s.ax + abx * t), dz = z - (s.az + abz * t), d = Math.hypot(dx, dz);
    if (d > 1e-9) return [dx / d, dz / d];
    const len = Math.hypot(abx, abz) || 1; return [-abz / len, abx / len];
  }
  const dx = x - s.x, dz = z - s.z, c = Math.cos(s.rot || 0), sn = Math.sin(s.rot || 0);
  const lx = dx * c - dz * sn, lz = dx * sn + dz * c;
  const qx = Math.max(-s.hw, Math.min(s.hw, lx)), qz = Math.max(-s.hd, Math.min(s.hd, lz));
  let nx, nz;
  if (lx !== qx || lz !== qz) { const d = Math.hypot(lx - qx, lz - qz); nx = (lx - qx) / d; nz = (lz - qz) / d; }
  else if (s.hw - Math.abs(lx) < s.hd - Math.abs(lz)) { nx = Math.sign(lx) || 1; nz = 0; }
  else { nx = 0; nz = Math.sign(lz) || 1; }
  return [nx * c + nz * sn, -nx * sn + nz * c]; // local -> world
}

// ---------- spatial hash (4m cells, as L3 §2 registry query) ----------
function shapeAABB(s) {
  if (s.kind === 'circle') return [s.x - s.r, s.z - s.r, s.x + s.r, s.z + s.r];
  if (s.kind === 'capsule') return [Math.min(s.ax, s.bx) - s.r, Math.min(s.az, s.bz) - s.r,
    Math.max(s.ax, s.bx) + s.r, Math.max(s.az, s.bz) + s.r];
  const c = Math.abs(Math.cos(s.rot || 0)), sn = Math.abs(Math.sin(s.rot || 0));
  const ex = s.hw * c + s.hd * sn, ez = s.hw * sn + s.hd * c;
  return [s.x - ex, s.z - ez, s.x + ex, s.z + ez];
}
class Hash {
  constructor(entries) {
    this.cell = 4; this.map = new Map(); this.entries = entries;
    for (const e of entries) {
      if (!e.collider) continue;
      // Drive32 w09: blocks() always rejects soft/nonSolid/trigger,
      // so indexing them only pollutes every query — the shipped
      // census giants (sky hw380, horizon hw260, crop-plants hw150)
      // each landed in tens of thousands of cells and made
      // probe:shipped too slow to gate. Insert by AABB, not bound
      // circle (long capsules/OBBs). Query results for blocking
      // entries are identical: sd<=r implies AABBs overlap.
      if (['soft', 'nonSolid', 'trigger'].includes(e.cls)) continue;
      const [x0, z0, x1, z1] = shapeAABB(e.collider);
      for (let ix = Math.floor(x0 / this.cell); ix <= Math.floor(x1 / this.cell); ix++)
        for (let iz = Math.floor(z0 / this.cell); iz <= Math.floor(z1 / this.cell); iz++) {
          const k = ix + ',' + iz;
          if (!this.map.has(k)) this.map.set(k, []);
          this.map.get(k).push(e);
        }
    }
  }
  query(x, z, r) {
    const out = new Set();
    for (let ix = Math.floor((x - r) / this.cell); ix <= Math.floor((x + r) / this.cell); ix++)
      for (let iz = Math.floor((z - r) / this.cell); iz <= Math.floor((z + r) / this.cell); iz++)
        for (const e of this.map.get(ix + ',' + iz) || []) out.add(e);
    return out;
  }
}

// ---------- blocking / resolve model (B3/B4 contract) ----------
function blocks(e, agent) {
  if (!e.collider) return false;
  if (['soft', 'nonSolid', 'trigger'].includes(e.cls)) return false;
  // sim/obstacle.ts porchpost: thinM<=0.15, footprintR<=0.35,
  // span<=2.75, mass>=900 snaps (push). A heavy vehicle crossing
  // that post is the snap, not a tunnel. Caps stay the runtime
  // caps — a fat mis-tagged wall still blocks. massKg matches
  // sim/collision.ts MASS.
  if (agent.kind === 'vehicle' && (agent.massKg ?? 0) >= 900 &&
      e.role === 'porchpost' && porchpostLegal(e)) return false;
  // Drive32 w09: vehiclePushable is NOT exempt. No destructible/
  // pushable entity hook exists in runtime — registryContacts blocks
  // vehicles on charpai/crate/handpump/cone exactly like the hero —
  // so exempting them here blessed drive-through/wedge pockets the
  // shipped resolve actually hits. The flag stays in the manifest
  // for the future hook; when that hook lands, exempt it here and
  // in runtime in the same change.
  if ((e.y0 ?? 0) >= agent.footY + agent.height) return false;      // overhead
  // Drive44 w16: wheeled bodies step over ground slabs (steppable
  // top <=0.20m: decks/apron/floor/track/breakers) — runtime law
  // VEHICLE_STEP_OVER_M in colliders.ts, passed by main.ts vehicle
  // resolve. Modelling them as walls made the dakghar floor/apron
  // pair oscillate a truck centre through the postbox (seed-29
  // TUNNEL at 17.3m/s; substep travel .10 still tunnelled, so it
  // was never a step-size fault). Bunds/chabutra (.32-.34) still
  // block vehicles HERE (probe stays conservative); runtime since
  // Drive72 lane05 lets a tractor mount chabutra/plinth rear-first
  // (sim/obstacle.ts stepCapM) — probe modelling it as a wall is
  // the safe direction (no false pass), kept deliberately.
  if (agent.kind === 'vehicle' && e.cls === 'steppable' &&
      (e.y1 ?? 1) <= 0.20) return false;
  const rise = (e.y1 ?? 1) - agent.footY;
  if (agent.canStep && rise > 0 && rise <= TOL.stepUp + 1e-9 &&
      (e.stepUp ?? 0) >= rise - 1e-9 && ['steppable', 'climbable'].includes(e.cls))
    return false;                                                    // climbed
  return (e.y1 ?? 1) > agent.footY + 0.02;
}
function porchpostLegal(e) {
  const c = e.collider;
  if (!c) return false;
  let thinM, footprintR;
  if (c.kind === 'obb') {
    thinM = Math.min(c.hw, c.hd);
    footprintR = Math.hypot(c.hw, c.hd);
  } else if (c.kind === 'circle') {
    thinM = footprintR = c.r;
  } else return false;
  const span = (e.y1 ?? 0) - (e.y0 ?? 0);
  return thinM <= 0.15 + 1e-9 && footprintR <= 0.35 && span <= 2.75 + 1e-9;
}
function resolve(hash, agent, x, z) {
  let residual = 0;
  // iterate to convergence: 4 passes oscillate in corner pockets
  // (haveli/chabutra corner left 0.019m residual) — B4 take note
  for (let pass = 0; pass < 12; pass++) {
    // deepest-first each pass: stacked shapes (charpai on chabutra)
    // oscillate under naive sequential order and never converge
    const hits = [];
    for (const e of hash.query(x, z, agent.r + 1)) {
      if (!blocks(e, agent)) continue;
      const pen = agent.r - signedDist(e.collider, x, z);
      if (pen > 0) hits.push([pen, e]);
    }
    if (!hits.length) break;
    hits.sort((a, b) => b[0] - a[0]);
    // Drive29 w06: deepest-only per pass. Applying every push in a
    // pass ejects the centre THROUGH thin colliders in pockets
    // (chabutra push -> centre inside veranda column -> column push
    // exits far side = tunnel). Deepest-first iteration converges
    // without crossing; 12 passes is the budget.
    const [, e] = hits[0];
    const pen = agent.r - signedDist(e.collider, x, z);
    if (pen > 0) {
      const [nx, nz] = pushNormal(e.collider, x, z);
      x += nx * pen; z += nz * pen;
    }
  }
  // true residual after final position; squeeze = wedged between two
  // colliders with opposing normals (gap < agent diameter): a world-
  // design signal, not a penetration fault — no position satisfies both
  let worst = 0, worstId = null; const pens = [];
  for (const e of hash.query(x, z, agent.r + 1)) {
    if (!blocks(e, agent)) continue;
    const pen = agent.r - signedDist(e.collider, x, z);
    if (pen > 0) pens.push([pen, e, pushNormal(e.collider, x, z)]);
    if (pen > worst) { worst = pen; worstId = e.id; }
  }
  // >=2 simultaneous penetrations after convergence passes = pocket/
  // squeeze (gap narrower than agent): world-design warning, counted.
  // Single-collider residual = resolve genuinely failed: a failure.
  // Drive29 w06: pocket = residual plus another blocking collider in
  // near-contact (gap < agent diameter class): no position satisfies
  // both, even if only one is penetrating at the sampled instant.
  let near = 0;
  for (const e of hash.query(x, z, agent.r + 1)) {
    if (!blocks(e, agent)) continue;
    if (agent.r - signedDist(e.collider, x, z) > -0.05) near++;
  }
  const squeeze = pens.length >= 2 || (pens.length >= 1 && near >= 2);
  return { x, z, residual: Math.max(0, worst), worstId, squeeze };
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const camPose = (x, z, back = 6, h = 3) => ({
  pos: [+(x + back).toFixed(2), h, +(z + back).toFixed(2)], lookAt: [x, 0.8, z],
});

// ---------- L1 census ----------
function layer1(m, fail) {
  const seen = new Set(); let covered = 0;
  for (const e of m.entries) {
    if (seen.has(e.id)) fail('L1', e.id, 'duplicate registry id', shapeCentre(e.visual || e.collider || { x: 0, z: 0 }));
    seen.add(e.id);
    const nums = JSON.stringify(e).match(/-?\d+\.?\d*(e[+-]?\d+)?/gi) || [];
    if (nums.some(v => !Number.isFinite(+v)) || /NaN|Infinity/.test(JSON.stringify(e)))
      fail('L1', e.id, 'non-finite value in entry', [0, 0]);
    if (!e.visual && !e.entity) {
      fail('L1', e.id, 'collider with no visual/entity — invisible wall (GLB load-fail class)',
        e.collider ? shapeCentre(e.collider) : [0, 0], 1);
      continue;
    }
    if (!e.collider) {
      if (e.cls === 'nonSolid' && e.nonSolidReason) { covered++; continue; }
      fail('L1', e.id, 'visible solid has no collider and no nonSolidReason (r=0 silent skip)',
        shapeCentre(e.visual), 1);
      continue;
    }
    const c = e.collider;
    if ((c.kind !== 'obb' && !(c.r > 0)) || (c.kind === 'obb' && !(c.hw > 0 && c.hd > 0))) {
      fail('L1', e.id, `degenerate collider (${c.kind} r=${c.r ?? '-'} hw=${c.hw ?? '-'} hd=${c.hd ?? '-'}) — r=0 prop`,
        shapeCentre(e.visual), 1);
      continue;
    }
    covered++;
    if (e.cls === 'nonSolid' && !e.nonSolidReason)
      fail('L1', e.id, 'nonSolid without reason', shapeCentre(e.visual));
    // mismatch audit: visual perimeter vs collider surface
    if (e.visual && e.cls === 'hard') {
      let gap = 0, wall = 0; // visual outside collider / collider outside visual
      for (const [px, pz] of perimeterPoints(e.visual)) gap = Math.max(gap, signedDist(c, px, pz));
      for (const [px, pz] of perimeterPoints(c)) wall = Math.max(wall, signedDist(e.visual, px, pz));
      const areaDev = Math.abs(shapeArea(c) - shapeArea(e.visual)) / shapeArea(e.visual);
      if (gap > TOL.surfaceDev)
        fail('L1', e.id, `visual extends ${gap.toFixed(3)}m beyond collider — walk-through skin`, shapeCentre(e.visual), gap);
      if (wall > TOL.surfaceDev)
        fail('L1', e.id, `collider extends ${wall.toFixed(3)}m beyond visual — invisible wall`, shapeCentre(e.visual), wall);
      if (areaDev > TOL.areaMismatch)
        fail('L1', e.id, `collider/visual area mismatch ${(areaDev * 100).toFixed(1)}% > 15%`, shapeCentre(e.visual), areaDev);
    }
    if (['steppable', 'climbable'].includes(e.cls) && (e.y1 ?? 0) > 0 && (e.y1 ?? 0) <= TOL.stepUp &&
        (e.stepUp ?? 0) < (e.y1 ?? 0) - 1e-9)
      fail('L1', e.id, `steppable top y1=${e.y1} but stepUp=${e.stepUp ?? 0} — cannot climb`, shapeCentre(e.visual));
    // Drive32 w09: soft/nonSolid walk-through skins. Registry
    // validateCollider throws on these at registration; L1 catches
    // them in any manifest that bypassed the registry. Soft is
    // vegetation/cloth only (dung/sacks/parcels shipped soft and
    // the hero walked through 0.85-1.28m solids); a human-scale
    // nonSolid spanning ground-to-head is a solid in census
    // clothing (Dakghar portal jambs, 0.30m body overlap).
    if (e.cls === 'soft' && (e.y0 ?? 0) < 0.35 && (e.y1 ?? 0) > 0.5 &&
        !['crop', 'foliage', 'cloth'].includes(e.material))
      fail('L1', e.id, `soft '${e.material}' y[${e.y0},${e.y1}] is a walk-through solid — hard/climbable/pushable (soft = crop/foliage/cloth)`,
        shapeCentre(e.visual), e.y1);
    if (e.cls === 'nonSolid' && (e.y0 ?? 0) < 0.35 && (e.y1 ?? 0) > 1.7 &&
        shapeArea(c) <= 20)
      fail('L1', e.id, `nonSolid y[${e.y0},${e.y1}] area ${shapeArea(c).toFixed(2)}m2 is a human-scale walk-through solid — register solid parts hard`,
        shapeCentre(e.visual), e.y1);
  }
  return { solids: m.entries.length, covered, coveragePct: +(100 * covered / Math.max(1, m.entries.length)).toFixed(2) };
}

// ---------- L2 static grid ----------
function layer2(m, hash, fail, opts) {
  const agent = { r: HERO_R, height: HERO_H, footY: 0, canStep: true };
  const tri = m.triangle, b = m.bounds;
  const inTri = (x, z) => {
    const [[ax, az], [bx, bz], [cx, cz]] = tri;
    const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
    const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d;
    const v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d;
    return u >= 0 && v >= 0 && u + v <= 1;
  };
  let points = 0, maxRes = 0;
  const probePoint = (x, z) => {
    points++;
    const r = resolve(hash, agent, x, z);
    if (r.residual > maxRes) maxRes = r.residual;
    // Drive29 w06: pocket squeeze (gap < hero diameter between two
    // colliders) is a world-design warning, not penetration — same
    // rule L3 already applies. Single-collider residual still fails.
    if (r.residual > TOL.residual && !r.squeeze)
      fail('L2', r.worstId, `static residual penetration ${r.residual.toFixed(4)}m after resolve`, [x, z], r.residual);
  };
  const triStep = opts.quick ? 0.5 : 0.25, mapStep = opts.quick ? 1 : 0.5;
  const xs = tri.map(p => p[0]), zs = tri.map(p => p[1]);
  for (let x = Math.min(...xs); x <= Math.max(...xs); x += triStep)
    for (let z = Math.min(...zs); z <= Math.max(...zs); z += triStep)
      if (inTri(x, z)) probePoint(x, z);
  for (let x = b.minX; x <= b.maxX; x += mapStep)
    for (let z = b.minZ; z <= b.maxZ; z += mapStep)
      if (!inTri(x, z)) probePoint(x, z);
  // collider-vs-collider overlap (whitelist pairs justified in manifest)
  const wl = new Set((m.overlapWhitelist || []).map(([a, c]) => [a, c].sort().join('|')));
  let overlaps = 0;
  const solid = m.entries.filter(e => e.collider && !['soft', 'nonSolid', 'trigger'].includes(e.cls));
  for (let i = 0; i < solid.length; i++) for (let j = i + 1; j < solid.length; j++) {
    const A = solid[i], B = solid[j];
    const [ax, az] = shapeCentre(A.collider), [bx, bz] = shapeCentre(B.collider);
    if (Math.hypot(ax - bx, az - bz) > shapeBoundR(A.collider) + shapeBoundR(B.collider)) continue;
    const inside = perimeterPoints(A.collider, 36).some(([px, pz]) => signedDist(B.collider, px, pz) < -0.01) ||
                   perimeterPoints(B.collider, 36).some(([px, pz]) => signedDist(A.collider, px, pz) < -0.01) ||
                   signedDist(B.collider, ax, az) < -0.01 || signedDist(A.collider, bx, bz) < -0.01;
    if (inside) {
      overlaps++;
      if (!wl.has([A.id, B.id].sort().join('|')))
        fail('L2', `${A.id} x ${B.id}`, 'collider-vs-collider overlap, not whitelisted', [ax, az], 0.01);
    }
  }
  return { gridPoints: points, triStep, mapStep, maxResidual: +maxRes.toFixed(5), overlaps };
}

// ---------- L3 dynamic fuzz ----------
// Drive36 w04: speeds = ceil(SPECS.maxKmh/3.6), r = main.ts FOOTPRINT
// r. Was: truck 28m/s (100.8km/h vs shipped maxKmh 62 -- the
// dakghar:postbox TUNNEL fail was at 1.63x top speed), tractor/auto/
// scooter over top speed, pickup 33 under its 44.4 top speed.
const AGENTS = [
  { name: 'hero-walk', kind: 'person', speed: 1.6, r: HERO_R, height: HERO_H, canStep: true },
  { name: 'hero-sprint', kind: 'person', speed: 4.6, r: HERO_R, height: HERO_H, canStep: true },
  { name: 'hero-bail-slide', kind: 'person', speed: 9, r: HERO_R, height: HERO_H, canStep: true },
  { name: 'npc-wander', kind: 'person', speed: 1.4, r: HERO_R, height: HERO_H, canStep: true },
  { name: 'cycle', kind: 'vehicle', speed: 8.9, r: 0.32, height: 1.8, canStep: false, massKg: 95 },
  { name: 'scooter', kind: 'vehicle', speed: 17.3, r: 0.35, height: 1.6, canStep: false, massKg: 180 },
  { name: 'auto', kind: 'vehicle', speed: 13.9, r: 0.75, height: 1.9, canStep: false, massKg: 650 },
  { name: 'pickup', kind: 'vehicle', speed: 44.5, r: 0.95, height: 1.9, canStep: false, massKg: 2100 },
  { name: 'tractor', kind: 'vehicle', speed: 9.5, r: 0.95, height: 2.4, canStep: false, massKg: 2600 },
  { name: 'truck', kind: 'vehicle', speed: 17.3, r: 1.1, height: 3, canStep: false, massKg: 5200 },
];
function simulate(hash, agent, x, z, vx, vz, seconds, opts, target = null) {
  // returns {x,z,substeps,maxResidual,tunnel,contact,squeeze}
  const dt = 1 / 60;
  const travelCap = opts.substepTravel ?? 0.25;
  const sub = Math.max(1, Math.ceil(agent.speed * dt / travelCap));
  let maxResidual = 0, maxResNS = 0, tunnel = null, contact = false, steps = 0, squeeze = false, contactT = -1;
  const a = { ...agent, footY: agent.footY ?? 0 };
  for (let t = 0; t < seconds; t += dt) {
    for (let s = 0; s < sub; s++) {
      steps++;
      const px = x, pz = z;
      x += vx * dt / sub; z += vz * dt / sub;
      // Drive32 w09: segmentMinSd() result was computed per substep
      // and never read (target tunnel check below recomputes its
      // own segment) — dead scan removed, verdict unchanged.
      const r = resolve(hash, a, x, z);
      if (r.residual > maxResidual) maxResidual = r.residual;
      if (!r.squeeze && r.residual > maxResNS) maxResNS = r.residual;
      if (r.squeeze && r.residual > TOL.residual) squeeze = true;
      if (target) { // Drive29 w06: tunnelling = centre crosses the
        // TARGET shape interior and exits the far side. (Was: any
        // shape interior + crossing target centre plane — false
        // positives in dense clusters where the agent legitimately
        // goes around/through a door gap beside the target.)
        const [cx, cz] = shapeCentre(target.collider);
        const before = (px - cx) * vx + (pz - cz) * vz, after = (r.x - cx) * vx + (r.z - cz) * vz;
        let tMin = Infinity;
        const segLen = Math.hypot(x - px, z - pz), tn = Math.max(1, Math.ceil(segLen / 0.05));
        for (let i = 0; i <= tn; i++)
          tMin = Math.min(tMin, signedDist(target.collider, px + (x - px) * i / tn, pz + (z - pz) * i / tn));
        if (tMin < -0.05 && before < 0 && after > 0 && !r.squeeze)
          tunnel = { id: target.id, depth: a.r - tMin };
      }
      if (Math.hypot(r.x - x, r.z - z) > 0.001) {
        contact = true; if (contactT < 0) contactT = t;
      }
      x = r.x; z = r.z;
      if (tunnel) return { x, z, substeps: steps, maxResidual, maxResNS, tunnel, contact, squeeze };
    }
    // Drive36 w04: settle 0.1s after FIRST contact, not 0.5s absolute.
    // Constant velocity is kept (conservative vs production velocity
    // kill), but t>0.5 forced a 14m truck plough through clusters
    // long after contact at ~0.05s -- aimed test became traverse test.
    if (opts.stopOnContact && contactT >= 0 && t - contactT > 0.1) break;
  }
  return { x, z, substeps: steps, maxResidual, maxResNS, tunnel, contact, squeeze };
}
function layer3(m, hash, fail, opts) {
  const rng = mulberry32(opts.seed ?? 28);
  let substeps = 0, aimedRuns = 0, maxResidual = 0, maxResNS = 0, squeezes = 0;
  const targets = m.entries.filter(e => e.collider &&
    (e.cls === 'hard' || (['steppable', 'climbable'].includes(e.cls) && (e.y1 ?? 0) > TOL.stepUp)));
  // aimed: every hard collider x 16 directions x agent classes.
  // Deterministic cap for huge registries (reported, never silent).
  // Drive32 w09: loop order dir->agent->target so a budget cut
  // still covers EVERY target (fewer dirs) instead of the first
  // ~40 targets at all 16 dirs; full-budget run set is identical.
  // Run-up 1.5m (was 3m): approach speed is constant, tunnel/
  // residual verdicts unchanged, slow agents stop burning substeps
  // walking empty ground.
  const budget = opts.aimedBudget ?? 60000;
  outer:
  for (let d = 0; d < 16; d++) {
    const ang = d / 16 * 2 * Math.PI, dx = Math.cos(ang), dz = Math.sin(ang);
    for (const ag of AGENTS) {
      for (const e of targets) {
        if (!blocks(e, { ...ag, footY: 0 })) continue; // climbed step
        if (aimedRuns >= budget) break outer;
        const [cx, cz] = shapeCentre(e.collider), R = shapeBoundR(e.collider);
        const sx = cx + dx * (R + ag.r + 1.5), sz = cz + dz * (R + ag.r + 1.5);
        const run = simulate(hash, ag, sx, sz, -dx * ag.speed, -dz * ag.speed, 4, { ...opts, stopOnContact: true }, e);
        aimedRuns++; substeps += run.substeps;
        maxResidual = Math.max(maxResidual, run.maxResidual);
        maxResNS = Math.max(maxResNS, run.maxResNS);
        if (run.tunnel)
          fail('L3', e.id, `${ag.name} TUNNELLED through from dir ${d}/16 at ${ag.speed}m/s`, [run.x, run.z], run.tunnel.depth);
        if (run.squeeze) squeezes++;
        if (run.maxResNS > TOL.residual)
          fail('L3', e.id, `${ag.name} residual ${run.maxResNS.toFixed(4)}m dir ${d}/16`, [run.x, run.z], run.maxResNS);
        // corner-wedge escape: hero sprint contact must escape <=2s
        if (ag.name === 'hero-sprint' && run.contact && !run.tunnel) {
          let escaped = false, esc = null;
          for (const rot of [0, Math.PI / 4, -Math.PI / 4, Math.PI / 2, -Math.PI / 2]) {
            const ca = Math.cos(rot), sa = Math.sin(rot);
            esc = simulate(hash, { ...ag, speed: 1.6 }, run.x, run.z,
              (dx * ca - dz * sa) * 1.6, (dz * ca + dx * sa) * 1.6, 2, opts);
            substeps += esc.substeps;
            if (signedDist(e.collider, esc.x, esc.z) >= ag.r + 0.05) { escaped = true; break; }
          }
          if (!escaped)
            fail('L3', e.id, `corner-wedge: hero cannot escape within 2s any steer dir (dir ${d}/16)`, [esc.x, esc.z], 0.05);
        }
      }
    }
  }
  // random traverses to the substep floor
  const floor = opts.substeps ?? 200000;
  let traverses = 0;
  while (substeps < floor) {
    const ag = AGENTS[Math.floor(rng() * AGENTS.length)];
    let x = m.bounds.minX + rng() * (m.bounds.maxX - m.bounds.minX);
    let z = m.bounds.minZ + rng() * (m.bounds.maxZ - m.bounds.minZ);
    const ang = rng() * 2 * Math.PI;
    const run = simulate(hash, ag, x, z, Math.cos(ang) * ag.speed, Math.sin(ang) * ag.speed, 6, opts);
    traverses++; substeps += run.substeps;
    maxResidual = Math.max(maxResidual, run.maxResidual);
    maxResNS = Math.max(maxResNS, run.maxResNS);
    if (run.squeeze) squeezes++;
    if (run.maxResNS > TOL.residual)
      fail('L3', 'random-traverse', `${ag.name} residual ${run.maxResNS.toFixed(4)}m`, [run.x, run.z], run.maxResNS);
    if (traverses > 20000) break;
  }
  // step-up contract: canonical 0.35 climbs, 0.45 blocks (isolated scene)
  const stepScene = h => {
    const entry = { id: `step-${h}`, cls: h <= TOL.stepUp ? 'steppable' : 'hard',
      y0: 0, y1: h, stepUp: h <= TOL.stepUp ? TOL.stepUp : 0,
      visual: { kind: 'obb', x: 0, z: 0, hw: 2, hd: 0.5, rot: 0 },
      collider: { kind: 'obb', x: 0, z: 0, hw: 2, hd: 0.5, rot: 0 } };
    return new Hash([entry]);
  };
  const hero = AGENTS[1];
  const climb = simulate(stepScene(0.35), hero, 0, -3, 0, hero.speed, 2, opts);
  if (climb.z < 0.5) fail('L3', 'step-up-0.35', 'hero blocked by 0.35m step/bund (must climb)', [climb.x, climb.z], 0.35);
  const block = simulate(stepScene(0.45), hero, 0, -3, 0, hero.speed, 2, opts);
  if (block.z > -0.5) fail('L3', 'step-up-0.45', 'hero climbed 0.45m wall (must block)', [block.x, block.z], 0.45);
  // doors: through the gap passes, beside it blocks
  let doorsTested = 0;
  for (const door of m.doors || []) {
    doorsTested++;
    if (door.width < 0.9) fail('L3', door.id, `door gap ${door.width}m < 0.9m`, [door.x, door.z], 0.9 - door.width);
    const walker = { ...AGENTS[0], footY: door.sillY ?? 0 };
    const thru = simulate(hash, walker, door.x - door.dirX * 3, door.z - door.dirZ * 3,
      door.dirX * AGENTS[0].speed, door.dirZ * AGENTS[0].speed, 6, opts);
    substeps += thru.substeps;
    const passed = (thru.x - door.x) * door.dirX + (thru.z - door.z) * door.dirZ > 1;
    if (!passed) fail('L3', door.id, 'hero cannot pass through door gap', [thru.x, thru.z], 0.1);
    const px = -door.dirZ, pz = door.dirX, off = door.width / 2 + 1;
    const beside = simulate(hash, walker, door.x + px * off - door.dirX * 3, door.z + pz * off - door.dirZ * 3,
      door.dirX * AGENTS[0].speed, door.dirZ * AGENTS[0].speed, 6, opts);
    substeps += beside.substeps;
    if ((beside.x - door.x) * door.dirX + (beside.z - door.z) * door.dirZ > 0.5)
      fail('L3', door.id, 'hero passed through wall beside door', [beside.x, beside.z], 0.1);
  }
  if (!doorsTested && !opts.allowUnproven)
    fail('L3', 'doors', 'no door gaps in manifest — enterable-building row unproven (B7)', [0, 0], 0.01);
  // parapet squeeze: capsule is continuous; legacy circle chains must not gap
  let parapets = 0;
  const chains = {};
  for (const e of m.entries) {
    if (e.role !== 'parapet' || !e.collider) continue;
    parapets++;
    if (e.collider.kind === 'circle') (chains[e.chain || e.id] ||= []).push(e);
  }
  for (const [chain, circles] of Object.entries(chains)) {
    const sorted = circles.sort((a, b) => a.collider.x - b.collider.x || a.collider.z - b.collider.z);
    for (let i = 1; i < sorted.length; i++) {
      const A = sorted[i - 1].collider, B = sorted[i].collider;
      const gap = Math.hypot(A.x - B.x, A.z - B.z) - A.r - B.r;
      if (gap >= 2 * HERO_R)
        fail('L3', chain, `parapet circle-chain surface gap ${gap.toFixed(2)}m >= hero diameter — squeezable`,
          [A.x, A.z], gap);
    }
  }
  if (!parapets && !opts.allowUnproven)
    fail('L3', 'parapet', 'no parapet colliders in manifest — squeeze row unproven', [0, 0], 0.01);
  return { aimedRuns, aimedBudget: budget, targets: targets.length, traverses, squeezes,
           substeps, maxResidual: +maxResidual.toFixed(5),
           maxResNS: +maxResNS.toFixed(5), doorsTested, parapets };
}

// ---------- L4 visual-proof manifest ----------
function layer4(m, worst) {
  const colours = { hard: 'red', steppable: 'green', climbable: 'green', soft: 'yellow',
                    pushable: 'blue', nonSolid: 'grey', trigger: 'grey' };
  const districts = [...m.triangle.map(([x, z], i) => ({ name: `triangle-vertex-${i}`, x, z })),
    { name: 'triangle-centroid',
      x: m.triangle.reduce((s, p) => s + p[0], 0) / 3,
      z: m.triangle.reduce((s, p) => s + p[1], 0) / 3 }];
  const shots = [];
  for (const d of districts) for (let a = 0; a < 8; a++) {
    const ang = a / 8 * 2 * Math.PI;
    shots.push({ district: d.name, angleDeg: a * 45,
      url: `?colliders=1&cam=${(d.x + Math.cos(ang) * 18).toFixed(1)},8,${(d.z + Math.sin(ang) * 18).toFixed(1)}`,
      camera: { pos: [+(d.x + Math.cos(ang) * 18).toFixed(2), 8, +(d.z + Math.sin(ang) * 18).toFixed(2)],
                lookAt: [d.x, 0.8, d.z] } });
  }
  return { status: 'manifest-only — screenshots owed by B6 overlay builder; headless PASS never signs off',
           overlay: { flag: '?colliders=1', colours }, screenshotMatrix: shots,
           worstOffenderPoses: worst.map(w => ({ id: w.id, layer: w.layer, camera: w.camera })) };
}

// ---------- fixture: corrected proof triangle (see header) ----------
export function defaultManifest() {
  const E = (id, cls, shape, extra = {}) => ({ id, cls, visual: shape, collider: structuredClone(shape),
    y0: 0, y1: 2, material: 'brick', stepUp: 0, ...extra });
  const obb = (x, z, hw, hd, rot = 0) => ({ kind: 'obb', x, z, hw, hd, rot });
  const circ = (x, z, r) => ({ kind: 'circle', x, z, r });
  const caps = (ax, az, bx, bz, r) => ({ kind: 'capsule', ax, az, bx, bz, r });
  return {
    name: 'proof-triangle-fixture (corrected shapes; positions from buildings.ts/testLoop.ts)',
    bounds: { minX: -100, maxX: 100, minZ: -70, maxZ: 70 },
    // Dakghar -> chaupal/haveli -> canal ford (johad not landed yet, L3 §1)
    triangle: [[-18, 50], [-2, 44.7], [0, 2]],
    entries: [
      E('house-a@15,50', 'hard', obb(15, 50, 6.5, 4.74, Math.PI + 0.15), { y1: 5 }),
      E('haveli@-2,38', 'hard', obb(-2, 38, 8, 3.5), { y1: 5 }),
      E('chabutra@-2,44.7', 'steppable', obb(-2, 44.7, 5.2, 1.7), { y1: 0.32, stepUp: 0.35, material: 'mud' }),
      E('charpai#1', 'steppable', obb(-5.2, 44.7, 0.485, 0.95, 0.12), { y0: 0.32, y1: 0.82, stepUp: 0.35, vehiclePushable: true, material: 'wood', entity: 'seat' }),
      E('charpai#2', 'steppable', obb(1.2, 44.9, 0.485, 0.95, 1.42), { y0: 0.32, y1: 0.82, stepUp: 0.35, vehiclePushable: true, material: 'wood', entity: 'seat' }),
      E('charpai-dadi@-11,54', 'steppable', obb(-11, 54, 0.485, 0.95, Math.PI / 2), { y1: 0.5, stepUp: 0.35, vehiclePushable: true, material: 'wood', entity: 'seat-dadi' }),
      E('handpump@-10,51', 'hard', circ(-10, 51, 0.3), { y1: 1.1, vehiclePushable: true, material: 'iron' }),
      E('haystack@-45,50', 'hard', circ(-45, 50, 1.6), { y1: 2.6, material: 'straw' }),
      E('dung-stack@-26,50', 'hard', circ(-26, 50, 1.25), { y1: 1.2, vehiclePushable: true, material: 'mud' }),
      E('crate@-12.5,52', 'hard', circ(-12.5, 52, 0.62), { y1: 0.64, vehiclePushable: true, material: 'wood' }),
      E('cone@5,55', 'hard', circ(5, 55, 0.32), { y1: 0.6, vehiclePushable: true, material: 'plastic' }),
      E('pole@7.4,36', 'hard', circ(7.4, 36, 0.12), { y1: 6, material: 'iron' }),
      E('dakghar-wall-l', 'hard', obb(-20.5, 50, 2, 0.15), { y1: 3 }),
      E('dakghar-wall-r', 'hard', obb(-15.5, 50, 2, 0.15), { y1: 3 }),
      E('bund@20,20', 'steppable', caps(20, 20, 30, 20, 0.4), { y1: 0.35, stepUp: 0.35, material: 'mud' }),
      E('low-wall@10,30', 'hard', obb(10, 30, 2, 0.2), { y1: 0.45 }),
      E('parapet-bridge-s', 'hard', caps(-14, 3.6, -4, 3.6, 0.25), { y1: 1, material: 'concrete', role: 'parapet' }),
      E('stone@24,58', 'steppable', circ(24, 58, 0.15), { y1: 0.12, stepUp: 0.35, material: 'stone' }),
      E('crop-soft@30,55', 'soft', circ(30, 55, 2), { y1: 1, material: 'crop' }),
      { id: 'sign-overhead@-18,47', cls: 'nonSolid', visual: obb(-18, 47, 1.2, 0.1),
        collider: null, y0: 2.6, y1: 3.2, material: 'wood',
        nonSolidReason: 'overhead sign, bottom 2.6m above head clearance' },
    ],
    doors: [{ id: 'dakghar-door', x: -18, z: 50, dirX: 0, dirZ: 1, width: 1.0 }],
    overlapWhitelist: [
      ['charpai#1', 'chabutra@-2,44.7', 'charpai sits ON chabutra (y .32)'],
      ['charpai#2', 'chabutra@-2,44.7', 'charpai sits ON chabutra (y .32)'],
    ],
  };
}

// ---------- runner ----------
export function runProbe(manifest, opts = {}) {
  const failures = [];
  const fail = (layer, id, msg, at = [0, 0], severity = 0) =>
    failures.push({ layer, id, msg, x: +at[0].toFixed(2), z: +at[1].toFixed(2),
                    severity: +(+severity).toFixed(4), camera: camPose(at[0], at[1]) });
  const hash = new Hash(manifest.entries);
  const L1 = layer1(manifest, fail);
  const L2 = layer2(manifest, hash, fail, opts);
  const L3 = layer3(manifest, hash, fail, opts);
  const worst = [...failures].sort((a, b) => b.severity - a.severity).slice(0, 20);
  const L4 = layer4(manifest, worst);
  const byLayer = l => failures.filter(f => f.layer === l).length;
  return {
    probe: 'penetration-probe B19/60 (L3 §3)', manifest: manifest.name || 'unnamed',
    seed: opts.seed ?? 28, substepTravelCap: opts.substepTravel ?? 0.25,
    verdict: failures.length === 0 ? 'ZERO — all layers pass' : `FAIL — ${failures.length} failures`,
    layers: { L1: { ...L1, failures: byLayer('L1') }, L2: { ...L2, failures: byLayer('L2') },
              L3: { ...L3, failures: byLayer('L3') }, L4 },
    worst20: worst, failures,
    caveat: 'Headless PASS is necessary, never sufficient — Ratin re-tests exact walk-through spots in real Chrome (Gate0).',
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2), opt = {};
  for (let i = 0; i < args.length; i++) {
    const [k, v] = args[i].split('=');
    const val = v ?? args[++i];
    if (k === '--manifest') opt.manifest = val;
    else if (k === '--seed') opt.seed = +val;
    else if (k === '--substeps') opt.substeps = +val;
    else if (k === '--out') opt.out = val;
    else if (k === '--substep-travel') opt.substepTravel = +val;
    else if (k === '--aimed-budget') opt.aimedBudget = +val;
    else if (k === '--quick') { opt.quick = true; opt.substeps = opt.substeps ?? 20000; i--; }
    else if (k === '--allow-unproven') { opt.allowUnproven = true; i--; }
    else { console.error(`unknown arg ${k}`); process.exit(2); }
  }
  const manifest = opt.manifest ? JSON.parse(readFileSync(opt.manifest, 'utf8')) : defaultManifest();
  const t0 = Date.now();
  const report = runProbe(manifest, opt);
  report.elapsedMs = Date.now() - t0;
  if (opt.out) writeFileSync(opt.out, JSON.stringify(report, null, 2));
  console.log(`${report.verdict}  seed=${report.seed}  ${report.elapsedMs}ms  manifest=${report.manifest}`);
  console.log(`L1 census ${report.layers.L1.coveragePct}% (${report.layers.L1.covered}/${report.layers.L1.solids}) failures=${report.layers.L1.failures}`);
  console.log(`L2 grid ${report.layers.L2.gridPoints}pts maxResidual=${report.layers.L2.maxResidual}m overlaps=${report.layers.L2.overlaps} failures=${report.layers.L2.failures}`);
  console.log(`L3 aimed ${report.layers.L3.aimedRuns} runs/${report.layers.L3.targets} targets, traverses=${report.layers.L3.traverses}, substeps=${report.layers.L3.substeps}, maxResidual=${report.layers.L3.maxResidual}m squeezes=${report.layers.L3.squeezes} failures=${report.layers.L3.failures}`);
  console.log(`L4 ${report.layers.L4.status}; ${report.layers.L4.screenshotMatrix.length} shots in matrix`);
  for (const w of report.worst20)
    console.log(`  [${w.layer}] ${w.id} @(${w.x},${w.z}) ${w.msg}`);
  if (opt.out) console.log(`report -> ${opt.out}`);
  process.exit(report.failures.length ? 1 : 0);
}
