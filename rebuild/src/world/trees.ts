import * as THREE from 'three';
import { LOOP, FIELD_RECTS, heightAt, roadDist, trackDist, johadE } from './height.ts';
import { FOOTPRINTS, SACRED_PEEPAL, SACRED_PEEPAL_COLLIDER, SACRED_TRUNK_K, visualOBB } from './buildings.ts';
import { canPlace, loopRoadSegs, type Placed } from './density.ts'; // Drive62 lane05
import { SHADOW_PROXY_LAYER, LEAF_SHADOW_EVERY } from './perfCull.ts'; // Drive87 shadow subsample

/**
 * Haryana village trees: neem, peepal, kikar (acacia).
 *
 * Everything is instanced. Drive27 W04: instances are bucketed into
 * spatial chunks per layer (cell size in build() calls below) with a
 * real bounding sphere each, so the renderer frustum-culls whole
 * chunks in BOTH the main and shadow passes — previously 5 unculled
 * meshes submitted all ~74k tree tris (+41k shadow) every frame
 * wherever the camera looked. Measured headless (spawn chase cam,
 * 58°/16:9): ~31k tris / 26 draws at spawn, ~29k / 23 avg over 8
 * loop viewpoints, shadow ~30k / 17 — tris roughly halved for ~+20
 * small draws; see hidden_files/drive27/w04.md. Branches/clusters
 * deliberately do not cast, so crown shade dapples instead of
 * stamping a disc. Layers:
 *   1. trunks          (bent, root-flared, ridged tapered cylinders,
 *      procedural bark map — Drive10)
 *   2. branches        (tapered cylinders + forks fanning to the clusters)
 *   3. canopy clusters (noise-displaced icosahedra + satellite lobes,
 *      vertex-colour top-light gradient + mottled leaf-mass map/bump
 *      — NOT spheres, NOT flat slabs)
 *   4. leaf cards      (alphaTest small-sprig foliage mass on cluster shells)
 *   5. contact discs   (Drive10: soft shade/litter ellipse under every
 *      trunk so trees stay grounded outside the sun shadow frustum)
 *
 * Hour 15 canopy breakup: core shrunk inside a denser shell of smaller
 * cards (inner tucked layer + protruding sprigs), more/smaller satellite
 * and hanging lobes (kept at horizon range too), stronger mottled
 * sun/shade vertex colour, haze cut so far crowns stay green not grey
 * discs, less far-crown flattening, thicker/longer branches reaching
 * into the foliage and paler bark so trunk-to-crown reads connected.
 * Paid for by fork/trunk trims; net tris within +20k of hour 14.
 *
 * Hour 13 de-lollipop: stronger trunk/branch taper + lobed buttress,
 * elliptical per-tree girth, branch fans get a deliberate gap sector and
 * grow longer/lower toward a per-tree bias side (no even umbrella fan),
 * one dominant offset top-fill instead of a centred dome stack, per-tree
 * hue family + sun-side grading, per-tree haze colour on the horizon,
 * denser/finer near-road leaf cards paid for by the dropped top-fill
 * cluster and trimmed satellites (tris neutral-to-down, draws same).
 *
 * Hour 10 LOD: detail falls with distance from the road loop (the
 * gameplay viewpoint) and with cluster size — far/small clusters get
 * fewer, slightly larger cards and fewer satellite lobes, near-road
 * crowns keep full density. Placement/colliders/draws unchanged.
 *
 * Species silhouettes:
 *   neem   — medium, dense mid-green oval dome, branches up at 35–60°
 *   peepal — big, thick short trunk, wide spreading light-green crown
 *   kikar  — leaning dark trunk, sparse flat umbrella top, olive foliage
 *
 * Placement matches src/world/testLoop.ts: elliptical road loop a=70, b=48,
 * road half-width 3.5 m (+ dirt shoulder to ~5.1 m). Trunks are kept
 * >= 8.2 m from the road centreline (canopy may shade the shoulder, never
 * blocks the carriageway), clear of the placed buildings, out of field
 * interiors (trees sit on field bunds / edges), and spaced from each other.
 * Zones: outer ring beyond the loop, inner field-edge grove, village shade
 * trees near the south buildings.
 *
 * Integration:
 *   const trees = makeTrees(scene);
 *   colliders.push(...trees.colliders);   // optional trunk collision
 *   trees.update(elapsedSeconds);         // optional gentle canopy sway
 * (Remove the inline tree block in testLoop.ts when wiring this in, or the
 *  village gets double trees.)
 */

export interface MakeTreesOptions {
  /** Total trees to place (default 88). */
  count?: number;
  /** Deterministic placement seed (default 20261219). */
  seed?: number;
}

export interface TreesResult {
  group: THREE.Group;
  /** Trunk colliders, same {x, z, r} shape as testLoop's `colliders`. */
  colliders: { x: number; z: number; r: number; y0?: number }[];
  treeCount: number;
  /** Instanced chunk meshes added = MAX draw calls (all chunks in
   *  frustum, excluding shadow pass); typical visible is far fewer. */
  drawCalls: number;
  /** Advance the canopy sway; safe to never call (trees stay still). */
  update: (elapsedSeconds: number) => void;
}

type Species = 'neem' | 'peepal' | 'kikar';

interface SpeciesSpec {
  trunkH: number;        // metres, before per-tree scale
  trunkR: number;        // trunk radius scale
  lean: number;          // max trunk lean, radians-ish
  branches: [number, number];
  elevDeg: [number, number];   // branch elevation range
  branchLen: [number, number];
  clusterR: [number, number];  // canopy cluster radius range
  clusterSquash: number;       // cluster y-scale factor (flat for kikar)
  topFill: number;             // extra crown-centre clusters
  droop: number;               // 0..1 how much foliage hangs below branch tips
  satelliteP: number;          // chance a cluster spawns a side lobe
  secondLobeP: number;         // chance of a second, smaller hanging lobe
  leafCardsPerCluster: number;
  trunkColors: number[];
  canopyColors: number[];      // darker base mass
  leafColors: number[];        // lighter spray cards
}

const SPECIES: Record<Species, SpeciesSpec> = {
  // Hour 9: crowns lowered/widened (lower branch elevation, longer
  // branches) so far trees read as spreading canopies, not lollipops;
  // colours desaturated toward dusty olive/grey-green multi-tone (the
  // old saturated greens + emissive read as one uniform neon under the
  // 4.0 sun). Satellite/second-lobe rates trimmed to pay for ~1.7x
  // smaller leaf cards (see leafTexture / addCluster).
  neem: {
    trunkH: 3.4, trunkR: 1.28, lean: 0.05,
    branches: [5, 7], elevDeg: [28, 54], branchLen: [2.1, 3.3],
    clusterR: [1.0, 1.45], clusterSquash: 0.9, topFill: 2,
    droop: 0.95, satelliteP: 0.84, secondLobeP: 0.42,
    leafCardsPerCluster: 43,
    trunkColors: [0x6a4c32, 0x78563a, 0x5a402b, 0x866242],
    canopyColors: [0x4a703c, 0x557a46, 0x416436, 0x5f844c, 0x507444, 0x476b3f],
    leafColors: [0x6d8f4c, 0x7b9c54, 0x5d7f42, 0x8aa65e, 0x94ac66, 0x63864f],
  },
  peepal: {
    trunkH: 2.9, trunkR: 1.78, lean: 0.03,
    branches: [6, 8], elevDeg: [13, 38], branchLen: [2.9, 4.5],
    clusterR: [1.15, 1.65], clusterSquash: 0.83, topFill: 2,
    droop: 0.4, satelliteP: 0.84, secondLobeP: 0.37,
    leafCardsPerCluster: 43,
    trunkColors: [0x5d4c3a, 0x6a5742, 0x504233, 0x75634c],
    canopyColors: [0x487040, 0x527a48, 0x3f6338, 0x5c844e, 0x4c7446, 0x43683d],
    leafColors: [0x82a264, 0x90b270, 0x72945c, 0xa0bc7a, 0x7d9d66, 0x8aa872],
  },
  kikar: {
    trunkH: 2.85, trunkR: 1.08, lean: 0.16,
    branches: [4, 6], elevDeg: [22, 46], branchLen: [2.4, 3.6],
    clusterR: [0.9, 1.3], clusterSquash: 0.6, topFill: 0,
    droop: 0.05, satelliteP: 0.52, secondLobeP: 0.14,
    leafCardsPerCluster: 23,
    trunkColors: [0x54402e, 0x604a36, 0x463628, 0x6b543e],
    canopyColors: [0x55683c, 0x607444, 0x4c5c34, 0x6a7c4c, 0x52663a],
    leafColors: [0x8a9862, 0x97a46e, 0x7c8c56, 0xa3ae78, 0x85925b],
  },
};

// Layout facts from their single sources (Drive10: the hand copies
// here had drifted — shop was [-18,55] vs the placed [-18,44], so a
// tree could legally plant itself beside the real shop).
const FIELDS = FIELD_RECTS; // rotation ignored for clearance, as before
const ROAD_SEGS = loopRoadSegs(LOOP.a, LOOP.b, LOOP.roadHalf); // Drive62 lane05

interface Spot { x: number; z: number; species: Species; scale: number; rotY: number }

// --- deterministic RNG (mulberry32) ---------------------------------------
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// --- placement -------------------------------------------------------------
const roadDistance = roadDist; // exact (height.ts), was 360-sample approx

function placeTrees(count: number, rand: () => number): Spot[] {
  const spots: Spot[] = [];
  const pick = <T,>(arr: readonly T[]): T => arr[(rand() * arr.length) | 0];
  const weighted = (table: [Species, number][]): Species => {
    let r = rand() * table.reduce((n, [, w]) => n + w, 0);
    for (const [sp, w] of table) { r -= w; if (r <= 0) return sp; }
    return table[0][0];
  };

  const acceptable = (x: number, z: number, species: Species, scale: number): boolean => {
    if (Math.abs(x) > 218 || Math.abs(z) > 218) return false; // v08 ring450 (was core 165/135)
    if (roadDistance(x, z) < 8.2) return false;               // clear of carriageway+shoulder
    if (Math.abs(z - 3 * Math.sin(Math.PI * x / LOOP.a)) < 6.5) return false; // canal + bank toe (testLoop)
    if (trackDist(x, z).d < 5) return false;                  // tracks stay clear
    if (johadE(x, z) < 1.25) return false;                    // B39 johad basin/ghat
    for (const b of FOOTPRINTS) {
      if (Math.hypot(x - b.x, z - b.z) < Math.max(b.hw, b.hd) + 2.5) return false;
    }
    for (const f of FIELDS) {                                 // bunds/edges, not crop rows
      if (Math.abs(x - f.x) < f.w / 2 - 2.5 && Math.abs(z - f.z) < f.d / 2 - 2.5) return false;
    }
    const minGap = (species === 'peepal' ? 10.5 : 7) * scale;
    for (const s of spots) {
      if (Math.hypot(x - s.x, z - s.z) < Math.max(minGap, 6.5 * s.scale)) return false;
    }
    // Drive62 lane05 density wiring: this rejection sampler is the
    // one authoring site that can gate on canPlace() at runtime
    // without dropping fixed content (a rejected candidate just
    // resamples, guard is count*60). Checked LAST, after the
    // stricter local rules, so it adds only the budget rules the
    // local checks lack (20m cell count/footprint, 40m open disc)
    // and cannot move any currently-accepted tree: local tree gap
    // >=5.6m and road clearance 8.2m both exceed canPlace's need
    // (trunk r .54-1.49 + MIN_GAP.tree 4; corridor 4+1.2+r<=6.7).
    // r = nominal trunk collider 0.62*trunkR*scale (girth is drawn
    // later, in build()). Sacred peepal still bypasses acceptable()
    // entirely, as before. Buildings/props are NOT in `existing`:
    // gating trees against building r+6m would re-layout the
    // village grove — integrator decision, not a silent lane change.
    const placed: Placed[] = spots.map((s, i) => ({ id: `tree-${i}`,
      cls: 'tree', x: s.x, z: s.z, r: 0.62 * SPECIES[s.species].trunkR * s.scale }));
    return canPlace({ id: 'tree-candidate', cls: 'tree', x, z,
      r: 0.62 * SPECIES[species].trunkR * scale }, placed, ROAD_SEGS).ok;
  };

  const add = (x: number, z: number, species: Species): boolean => {
    const scale = species === 'peepal' ? 1.0 + rand() * 0.35
      : species === 'kikar' ? 0.8 + rand() * 0.35
      : 0.85 + rand() * 0.4;
    if (!acceptable(x, z, species, scale)) return false;
    spots.push({ x, z, species, scale, rotY: rand() * Math.PI * 2 });
    return true;
  };

  // Village shade trees near the south buildings / lanes (hand-placed,
  // still run through the same clearance checks).
  const village: [number, number, Species][] = [
    [-27, 61, 'peepal'], [-7, 64, 'neem'], [24, 68, 'neem'], [46, 60, 'kikar'],
    [-44, 63, 'neem'], [4, 73, 'peepal'], [-14, 76, 'neem'], [30, 76, 'kikar'],
    [-52, -26, 'neem'], [52, -27, 'peepal'], [10, -74, 'neem'], [-11, -75, 'kikar'],
  ];
  for (const [x, z, sp] of village) {
    if (spots.length >= count) break;
    add(x + (rand() - 0.5) * 2, z + (rand() - 0.5) * 2, sp);
  }

  // Ring + inner zones, offset along the ellipse normal so the road
  // clearance holds on both straights and curves. ~30% of outer trees
  // anchor to an earlier tree to form groves instead of even sprinkling.
  let guard = 0;
  while (spots.length < count && guard++ < count * 60) {
    const outer = rand() < 0.58;
    let x: number, z: number;
    if (outer && spots.length > 14 && rand() < 0.3) {
      const anchor = pick(spots);
      const a = rand() * Math.PI * 2, d = 8 + rand() * 6;
      x = anchor.x + Math.cos(a) * d;
      z = anchor.z + Math.sin(a) * d;
      if (roadDistance(x, z) < 8.2) continue;
      // grove members must stay on the same side of the road as the anchor
      const side = (px: number, pz: number) => (px / LOOP.a) ** 2 + (pz / LOOP.b) ** 2 > 1;
      if (side(x, z) !== side(anchor.x, anchor.z)) continue;
    } else {
      const a = rand() * Math.PI * 2;
      const cx = Math.sin(a) * LOOP.a, cz = Math.cos(a) * LOOP.b;
      let nx = cx / (LOOP.a * LOOP.a), nz = cz / (LOOP.b * LOOP.b);
      const nl = Math.hypot(nx, nz); nx /= nl; nz /= nl;
      const offset = outer ? 10.5 + rand() * 20 : -(10.5 + rand() * 16);
      x = cx + nx * offset;
      z = cz + nz * offset;
    }
    const species = outer
      ? weighted([['kikar', 4], ['neem', 4], ['peepal', 2]])
      : weighted([['neem', 5], ['peepal', 2], ['kikar', 3]]);
    add(x, z, species);
  }
  // Drive32 v07: sacred chaupal peepal, hand-audited site west of the
  // chabutra (ring/shrine in testLoop). Appended AFTER random placement
  // so no existing tree's rand sequence or position shifts; bypasses
  // acceptable() deliberately (2.1m from chabutra edge is the point --
  // elders sit in its shade). Trunk collider comes from the normal path.
  // Crown reach into Dakghar/haveli is pruned in build() (Drive33).
  spots.push({ x: SACRED_PEEPAL.x, z: SACRED_PEEPAL.z, species: 'peepal',
    scale: SACRED_PEEPAL.scale, rotY: SACRED_PEEPAL.rotY });
  const ring: [number, number, Species][] = [
    [-145, -125, 'peepal'], [145, -128, 'neem'], [-148, 128, 'kikar'],
    [148, 125, 'peepal'], [-212, -28, 'neem'], [212, 38, 'kikar'],
    [0, -205, 'peepal'], [-60, 205, 'neem'], [70, 202, 'kikar'],
    [-205, 150, 'peepal'], [205, -150, 'neem'], [-30, -192, 'kikar'],
    [122, -196, 'neem'], [-198, -152, 'kikar'],
  ];
  ring.forEach(([x, z, sp], i) => {
    const scale = .95 + ((Math.sin(i * 37.7) + 1) / 2) * .3;
    if (acceptable(x, z, sp, scale))
      spots.push({ x, z, species: sp, scale, rotY: (i * 2.399) % (Math.PI * 2) });
  });
  return spots;
}

// --- geometry --------------------------------------------------------------
/**
 * Smooth normals for a non-indexed geometry: average face normals over
 * vertices that share a position. PolyhedronGeometry is non-indexed, so
 * plain computeVertexNormals() gives flat face normals = faceted blobs;
 * this welds shading without changing the triangle count.
 */
function smoothNormals(geo: THREE.BufferGeometry): void {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const acc = new Map<string, [number, number, number]>();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const ab = new THREE.Vector3(), ac = new THREE.Vector3(), n = new THREE.Vector3();
  const key = (i: number) =>
    `${pos.getX(i).toFixed(4)},${pos.getY(i).toFixed(4)},${pos.getZ(i).toFixed(4)}`;
  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1);
    c.fromBufferAttribute(pos, i + 2);
    n.crossVectors(ab.subVectors(b, a), ac.subVectors(c, a));
    for (let k = 0; k < 3; k++) {
      const e = acc.get(key(i + k)) ?? [0, 0, 0];
      e[0] += n.x; e[1] += n.y; e[2] += n.z;
      acc.set(key(i + k), e);
    }
  }
  const normals = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const e = acc.get(key(i)) ?? [0, 1, 0];
    const l = Math.hypot(e[0], e[1], e[2]) || 1;
    normals.set([e[0] / l, e[1] / l, e[2] / l], i * 3);
  }
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
}

/** Unit-height trunk, base at origin: root flare, bark ridges, gentle bend. */
function trunkGeometry(): THREE.BufferGeometry {
  // 8 radial x 3 height segments: 64 tris (was 80); the flare/bend
  // curves are gentle enough that the lost ring is invisible
  const geo = new THREE.CylinderGeometry(0.11, 0.46, 1, 8, 2); // hard taper; 48 tris (was 64)
  geo.translate(0, 0.5, 0);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const cols = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const ang = Math.atan2(z, x);
    const ridge = 1 + 0.13 * Math.sin(ang * 7 + y * 3.2) + 0.06 * Math.sin(ang * 13 - y * 2.0);
    // lobed buttress roots (3 uneven lobes), not a uniform cone skirt
    const lobe = 0.2 + 0.42 * (0.5 + 0.5 * Math.sin(ang * 3 + 0.8)) ** 1.5;
    const flare = 1 + lobe * Math.max(0, 1 - y * 4.5) ** 2;
    pos.setX(i, x * ridge * flare + 0.2 * y * y);            // bend
    pos.setZ(i, z * ridge * flare + 0.05 * y * y);
    // bark shading baked in: dark in the ridge grooves / at the base,
    // warm-lit up the trunk — reads as volume, not a painted pole
    const shade = 0.46 + 0.42 * y + 0.24 * Math.sin(ang * 7 + y * 2.5)
      + 0.1 * Math.sin(ang * 13 - y * 4.0);
    cols.set([shade * 1.05, shade * 0.94, shade * 0.82], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  return geo;
}

/** Unit-height branch, base at origin. Open-ended (ends hide in
 *  trunk/canopy), 5-sided, ONE height segment: 10 tris vs 20, which
 *  pays for the denser leaf-card shell. Branches are mostly buried in
 *  foliage, so the lost mid-ring curve is invisible; smooth shading
 *  hides the low side count. */
function branchGeometry(): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(0.075, 0.23, 1, 5, 1, true); // taper, tip thick enough to reach into crown
  geo.translate(0, 0.5, 0);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const cols = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    pos.setX(i, pos.getX(i) + 0.16 * y * y);
    const shade = 0.56 + 0.4 * y;                           // dark base, pale twig tips
    cols.set([shade * 1.05, shade * 0.94, shade * 0.82], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  return geo;
}

/** Radius-1 canopy cluster: displaced icosahedron, lumpy not spherical. */
function clusterGeometry(): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1, 0) // Drive26 W01/W16 -64k tris, cards carry surface;
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const cols = new Float32Array(pos.count * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    // displacement is a pure function of direction, so duplicated
    // (non-indexed) vertices stay welded. Two octaves + a lump term so
    // no two silhouette arcs match.
    // amplitudes tamed (hour 10): at the old spread the displaced core
    // regularly poked through the card shell and swallowed the cards,
    // leaving a solid faceted blob; now the shell forms the surface
    const n = 1
      + 0.24 * Math.sin(v.x * 5.1 + v.y * 3.3)
      + 0.16 * Math.sin(v.y * 6.7 - v.z * 4.2)
      + 0.11 * Math.sin(v.z * 8.3 + v.x * 2.9)
      + 0.09 * Math.sin(v.x * 11.0 + v.z * 7.0)
      + 0.06 * Math.sin(v.y * 14.0 - v.x * 9.0)
      + 0.13 * Math.sin(v.x * 3.1 - v.z * 5.3 + 1.7); // one big asymmetric bulge
    // domed top, tucked underside: a foliage mass, not a squashed ball.
    // Lower rim pulled in and down a touch so lobes read as hanging skirt.
    const yScale = v.y >= 0 ? 1.1 : 0.66;
    const rim = v.y < -0.35 ? 0.82 : 1;
    // one-sided stretch so no cluster is radially symmetric
    const stretch = 1 + 0.16 * Math.max(0, v.x) - 0.1 * Math.max(0, -v.z);
    pos.setXYZ(i, v.x * n * rim * stretch, v.y * n * yScale, v.z * n * rim);
    // baked top-light with real contrast: sunlit warm yellow-green crown
    // (values >1 so the top actually catches the late sun), deep cool
    // green underside (never black), patchy sides — multiplied by the
    // per-instance species colour
    const t = (v.y + 1) / 2;
    // strong mottling: neighbouring facets must differ like leaf masses,
    // not blend into one smooth balloon gradient. Top stays <= ~1.0 so
    // the 4.0 sun cannot blow it out; underside is deep cool green.
    const patch = 0.24 * Math.sin(v.x * 9.0 - v.z * 6.0 + v.y * 4.0)
      + 0.15 * Math.sin(v.z * 13.0 + v.x * 8.0 - v.y * 5.0)
      + 0.09 * Math.sin(v.x * 17.0 + v.y * 11.0);
    // hour 10: floor lifted again (0.42->0.52 underside) and patch
    // contrast widened — near crowns read as one dark mass because
    // instance colour x vertex colour x texture all multiply down.
    // Top clamped <=1.02 so the 4.0 sun still cannot blow it out;
    // underside tinted cool (blue up, red down), crown warm.
    const base = Math.min(1.04, Math.max(0.3, 0.5 + 0.48 * t ** 1.5 + patch));
    // warm sun patches vs cool shade patches, not one gradient
    const warm = 0.1 * Math.sin(v.x * 7.0 + v.z * 5.0 - v.y * 3.0);
    cols.set([base * (0.7 + 0.42 * t + warm), base, base * (0.94 - 0.38 * t - warm * 0.7)], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  smoothNormals(geo); // NOT computeVertexNormals: non-indexed => facets
  return geo;
}

/**
 * Foliage-mass texture: ~150 SHORT sprigs (18-44 px stems, 5-11 px
 * leaflets) scattered over the card with radial falloff, over dark
 * shadow clumps, plus fine speckle. The old texture fanned 27 long
 * fronds from one base point, so every card read as a 1 m fern.
 * At the new ~1.5 m card size a leaflet is ~5-9 cm — neem scale.
 * Drawn near-neutral (luminance + slight warm/cool tint) so the
 * per-instance colour tints without green-on-green saturation.
 * Null outside a browser.
 */
function leafTexture(): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const s = 256;
  const cv = document.createElement('canvas');
  cv.width = cv.height = s;
  const c = cv.getContext('2d');
  if (!c) return null;
  c.clearRect(0, 0, s, s);
  let seed = 1234567;
  const r = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const cx = s / 2, cy = s / 2;
  // point in the card disc, density falling off toward a ragged rim
  const discPoint = (maxR: number): [number, number, number] => {
    for (;;) {
      const a = r() * Math.PI * 2;
      const rad = Math.sqrt(r()) * maxR;
      if (rad < maxR * 0.72 || r() < 1 - (rad / maxR - 0.72) * 2.6) {
        return [cx + Math.cos(a) * rad, cy + Math.sin(a) * rad, rad / maxR];
      }
    }
  };
  // 1. shadow clumps behind everything: depth mass in the gaps,
  //    desaturated dark so cards never read as flat bright cutouts
  for (let i = 0; i < 42; i++) { // fewer: sky gaps between sprigs
    // each clump = 3 small overlapping ellipses kept inside the disc:
    // single big ellipses showed as smooth dark discs at the rim
    const [x, y] = discPoint(s * 0.34);
    const shade = 84 + ((r() * 38) | 0);
    c.fillStyle = `rgba(${(shade * 0.86) | 0},${shade},${(shade * 0.74) | 0},0.36)`;
    for (let k = 0; k < 3; k++) {
      const w = 5 + r() * 10, h = w * (0.55 + r() * 0.5);
      c.save();
      c.translate(x + (r() - 0.5) * 16, y + (r() - 0.5) * 16);
      c.rotate(r() * Math.PI);
      c.beginPath();
      c.ellipse(0, 0, w, h, 0, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }
  }
  // 2. short sprigs: stem + paired small leaflets, pointing loosely
  //    outward from the card centre with wide angular jitter
  for (let sprig = 0; sprig < 215; sprig++) {
    const [bx, by, rim] = discPoint(s * 0.44);
    const outward = Math.atan2(by - cy, bx - cx);
    const ang = outward + (r() - 0.5) * 1.9;
    const len = 13 + r() * 21 * (1 - rim * 0.35);
    const tx = bx + Math.cos(ang) * len, ty = by + Math.sin(ang) * len;
    c.strokeStyle = 'rgba(96,100,72,0.75)';
    c.lineWidth = 1.2;
    c.beginPath(); c.moveTo(bx, by); c.lineTo(tx, ty); c.stroke();
    const leaflets = 6 + ((r() * 5) | 0);
    // per-sprig tone family: mostly mid, some sunlit warm, some cool shade
    const family = r();
    for (let k = 1; k <= leaflets; k++) {
      const t = k / leaflets;
      const px = bx + (tx - bx) * t, py = by + (ty - by) * t;
      const size = (3.8 + r() * 4.6) * (1 - t * 0.3);
      for (const side of [-1, 1]) {
        const la = ang + side * (0.75 + r() * 0.45);
        let shade = 138 + ((r() * 108) | 0);
        let warm = 0.9 + r() * 0.14, cool = 0.8 + r() * 0.14;
        if (family < 0.16) { shade = 198 + ((r() * 57) | 0); warm = 1.04; }       // sunlit tips
        else if (family > 0.82) { shade = 102 + ((r() * 52) | 0); cool = 0.94; }  // cool shade
        c.fillStyle = `rgb(${Math.min(255, shade * warm) | 0},${shade},${(shade * cool) | 0})`;
        c.save();
        c.translate(px, py);
        c.rotate(la);
        c.beginPath();
        c.ellipse(size * 0.55, 0, size * 0.58, size * 0.2, 0, 0, Math.PI * 2);
        c.fill();
        c.restore();
      }
    }
  }
  // 3. fine speckle: single tiny leaves, breaks up any remaining
  //    sprig pattern and softens the rim
  for (let i = 0; i < 340; i++) {
    const [x, y] = discPoint(s * 0.48);
    const size = 2.0 + r() * 3.6;
    const shade = 112 + ((r() * 138) | 0);
    const warm = 0.88 + r() * 0.2;
    c.fillStyle = `rgb(${Math.min(255, shade * warm) | 0},${shade},${(shade * (0.76 + r() * 0.18)) | 0})`;
    c.save();
    c.translate(x, y);
    c.rotate(r() * Math.PI * 2);
    c.beginPath();
    c.ellipse(0, 0, size * 0.6, size * 0.22, 0, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Drive10 bark map: vertical fissured ridges, near-neutral luminance
 *  so per-instance species tint still decides the colour. Trunk/branch
 *  cylinder UVs run v along the length, so ridges drawn vertical in
 *  canvas run up the trunk. Null outside a browser. */
function barkTexture(): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const s = 256, cv = document.createElement('canvas');
  cv.width = cv.height = s;
  const c = cv.getContext('2d');
  if (!c) return null;
  let seed = 97531;
  const r = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  c.fillStyle = '#b8a894'; c.fillRect(0, 0, s, s);
  for (let i = 0; i < 90; i++) { // ridge plates between fissures
    const x = r() * s, w = 4 + r() * 14, tone = 150 + ((r() * 70) | 0);
    c.fillStyle = `rgba(${tone},${(tone * .9) | 0},${(tone * .76) | 0},${.35 + r() * .4})`;
    for (const dx of x < 18 ? [-s, 0] : x > s - 18 ? [0, s] : [0])
      c.fillRect(x + dx, 0, w, s);
  }
  c.lineCap = 'round';
  for (let i = 0; i < 130; i++) { // dark wandering fissures
    let x = r() * s, y = -10;
    c.strokeStyle = `rgba(52,40,28,${.35 + r() * .4})`;
    c.lineWidth = .8 + r() * 2.2;
    c.beginPath(); c.moveTo(x, y);
    while (y < s + 10) { y += 18 + r() * 30; x += (r() - .5) * 9; c.lineTo(x, y); }
    c.stroke();
  }
  for (let i = 0; i < 500; i++) { // lichen/dust flecks
    c.fillStyle = r() < .5 ? 'rgba(210,198,170,.5)' : 'rgba(96,84,64,.5)';
    c.beginPath(); c.arc(r() * s, r() * s, .6 + r() * 1.8, 0, 7); c.fill();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Drive10 canopy-core map: opaque mottled leaf-mass speckle. The
 *  displaced icosahedron core was smooth-shaded vertex colour only —
 *  a balloon wherever the card shell gapped. Near-neutral green-grey
 *  luminance multiplies instance x vertex colour; also used as bump
 *  so the core breaks up under low sun. Null outside a browser. */
function canopyTexture(): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const s = 256, cv = document.createElement('canvas');
  cv.width = cv.height = s;
  const c = cv.getContext('2d');
  if (!c) return null;
  let seed = 13579;
  const r = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  c.fillStyle = '#a8b394'; c.fillRect(0, 0, s, s);
  for (let i = 0; i < 260; i++) { // soft mass blotches, wrapped
    const x = r() * s, y = r() * s, rad = 14 + r() * 44;
    const dark = r() < .55;
    for (const dx of [-s, 0, s]) for (const dy of [-s, 0, s]) {
      const g = c.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, rad);
      g.addColorStop(0, dark ? `rgba(70,88,54,${.25 + r() * .3})`
        : `rgba(206,218,168,${.2 + r() * .28})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g;
      c.beginPath(); c.arc(x + dx, y + dy, rad, 0, 7); c.fill();
    }
  }
  for (let i = 0; i < 5200; i++) { // individual leaf flecks
    const tone = 92 + ((r() * 128) | 0);
    c.fillStyle = `rgba(${(tone * .86) | 0},${tone},${(tone * .68) | 0},${.4 + r() * .5})`;
    c.save();
    c.translate(r() * s, r() * s);
    c.rotate(r() * Math.PI);
    c.beginPath();
    c.ellipse(0, 0, 1.6 + r() * 3.4, .8 + r() * 1.5, 0, 0, 7);
    c.fill();
    c.restore();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Drive10 contact-disc alpha: soft radial falloff, slightly ragged
 *  rim so the shade pool never reads as a stamped ellipse. */
function contactTexture(): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const s = 128, cv = document.createElement('canvas');
  cv.width = cv.height = s;
  const c = cv.getContext('2d');
  if (!c) return null;
  const img = c.createImageData(s, s);
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const dx = (x / s - .5) * 2, dy = (y / s - .5) * 2;
    const rr = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
    const rim = .92 + .05 * Math.sin(a * 5 + 1.3) + .03 * Math.sin(a * 9);
    const t = Math.max(0, Math.min(1, (rim - rr) / .62));
    const v = Math.round(t * t * (3 - 2 * t) * 255), k = (y * s + x) * 4;
    img.data[k] = img.data[k + 1] = img.data[k + 2] = v; img.data[k + 3] = 255; // alphaMap reads green
  }
  c.putImageData(img, 0, 0);
  return new THREE.CanvasTexture(cv);
}

// Drive33 foliage-in-interior: placement clearance is trunk-only
// (acceptable() keeps trunks outside a footprint circle, and the
// sacred peepal bypasses it), but a peepal crown reaches ~7m from
// its trunk: the chaupal peepal put leaf cards 2.7m inside the
// Dakghar east liner at eye height, and more into the haveli.
// Moving or shrinking it loses the chaupal shade tree and shifts
// every placement audit, so prune after generation instead: drop
// any branch/cluster/leaf instance intersecting a registry
// building's visual OBB volume. Post-generation filter only --
// rand sequence, spots, colliders and contact discs untouched, so
// no other tree moves; the crown reads pruned back from the wall.
const BUILDING_VOLUMES = FOOTPRINTS.map(b => {
  const v = visualOBB(b), cos = Math.cos(b.rotY), sin = Math.sin(b.rotY);
  return { cx: b.x + v.cx * cos + v.cz * sin,
           cz: b.z - v.cx * sin + v.cz * cos,
           cos, sin, hw: v.hw, hd: v.hd, h: v.h };
});
function sphereHitsBuilding(cx: number, cy: number, cz: number, r: number): boolean {
  for (const b of BUILDING_VOLUMES) {
    const dx = cx - b.cx, dz = cz - b.cz;
    const lx = dx * b.cos - dz * b.sin, lz = dx * b.sin + dz * b.cos;
    const ex = Math.max(Math.abs(lx) - b.hw, 0);
    const ez = Math.max(Math.abs(lz) - b.hd, 0);
    const ey = Math.max(-cy, 0, cy - b.h);
    if (ex * ex + ey * ey + ez * ez < r * r) return true;
  }
  return false;
}

// --- main ------------------------------------------------------------------
export function makeTrees(parent: THREE.Object3D, options: MakeTreesOptions = {}): TreesResult {
  const rand = rng(options.seed ?? 20261219);
  const spots = placeTrees(options.count ?? 88, rand); // +14 v08 ring trees inside placeTrees
  const group = new THREE.Group();
  group.name = 'trees';

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  // Per-tree haze (set in the spot loop): outer/horizon trees fade
  // toward dusty grey-sage by a varied amount, so the far tree line
  // is not a row of identical saturated silhouettes. Static per
  // instance — kept mild (<= ~0.38) so it still reads as dusty
  // olive variation if the player drives out to one.
  let haze = 0;
  const hazeColor = new THREE.Color(0x93a58c);
  const pickColor = (cols: number[]) => {
    color.setHex(cols[(rand() * cols.length) | 0]);
    if (haze > 0) color.lerp(hazeColor, haze);
    return color;
  };

  interface Inst { matrix: THREE.Matrix4; color: THREE.Color }
  const trunks: Inst[] = [], branches: Inst[] = [], clusters: Inst[] = [], leafCards: Inst[] = [];
  const contactDiscs: { x: number; z: number; r: number; rot: number }[] = [];
  const colliders: { x: number; z: number; r: number; y0?: number }[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  const dir = new THREE.Vector3(), end = new THREE.Vector3(), forkDir = new THREE.Vector3(), quat = new THREE.Quaternion();

  const push = (list: Inst[], col: THREE.Color) => {
    dummy.updateMatrix();
    list.push({ matrix: dummy.matrix.clone(), color: col.clone() });
  };

  for (const spot of spots) {
    const spec = SPECIES[spot.species];
    const s = spot.scale;
    // Independent height/width factors: squat-wide and tall-narrow
    // trees mix in the same grove instead of one scaled silhouette
    // repeated (the horizon lollipop row). Crown width also feeds
    // cluster spread below, so tall trees are not bare poles.
    const tall = 0.78 + rand() * 0.54;          // 0.78-1.32: horizon heights vary
    let wide = 0.8 + rand() * 0.68;             // 0.80-1.48
    const trunkH = spec.trunkH * s * tall;
    const dist = Math.hypot(spot.x, spot.z);
    // per-tree haze amount AND target (sage / blue-grey / dusty olive):
    // the far tree line must not fade to one identical silhouette colour
    haze = THREE.MathUtils.clamp((dist - 52) / 62, 0, 1) * (0.03 + rand() * 0.15);
    hazeColor.setHex([0x7e9470, 0x75907a, 0x8a9668, 0x6f8a66][(rand() * 4) | 0]);
    // per-tree hue family: warm yellow-green / cool deep / dusty trees
    // stand side by side; within-crown jitter then reads as leaf masses
    const treeHue = (rand() - 0.5) * 0.055;
    const treeLight = (rand() - 0.5) * 0.075;
    const treeSat = (rand() - 0.5) * 0.14;
    // LOD detail by distance from the road loop: full density within
    // 16 m of the centreline (the crowns the player actually passes),
    // tapering to 0.42 by ~28 m. Cards grow as their count falls so
    // crown coverage/silhouette hold; only leaflet scale coarsens,
    // which is invisible at that range.
    const detail = THREE.MathUtils.clamp(1 - (roadDistance(spot.x, spot.z) - 16) / 20, 0.42, 1);
    const cardGrow = Math.min(1.38, 1 / Math.sqrt(detail));
    wide *= 1 + 0.07 * (1 - detail); // far crowns slightly wider, NOT flattened discs
    const leanA = rand() * Math.PI * 2;
    const lean = spec.lean * (0.4 + rand() * 0.6);
    // girth anti-correlates with height (tall = slimmer) and the trunk
    // cross-section is elliptical per tree: no two pole silhouettes match
    const girth = THREE.MathUtils.clamp(1.16 - (tall - 0.78) * 0.5 + (rand() - 0.5) * 0.3, 0.7, 1.24);
    const ellip = 0.84 + rand() * 0.32;
    // Drive36 w04: sacred peepal flare is buried in its brick ring;
    // generic flare radius there was a .61m invisible wall blocking
    // the ring + shrine (probe FAIL 2). Override r/y0 only -- rand
    // sequence above is untouched, no placement/crown shift.
    const sacred = spot.x === SACRED_PEEPAL.x && spot.z === SACRED_PEEPAL.z;
    colliders.push(sacred
      ? { x: spot.x, z: spot.z, r: SACRED_PEEPAL_COLLIDER.r, y0: SACRED_PEEPAL_COLLIDER.y0 }
      : { x: spot.x, z: spot.z, r: 0.62 * spec.trunkR * s * girth }); // covers elliptical girth + buttress flare
    // Shade/litter pool sized to the crown, derived only from spot/spec
    // (no rand() — the generation sequence must not shift).
    contactDiscs.push({ x: spot.x, z: spot.z,
      r: (2.1 + spec.clusterR[1]) * s * (0.8 + wide * 0.28), rot: spot.rotY });

    // trunk (Drive51 w13: sacred trunk x/z scaled by SACRED_TRUNK_K
    // so its bark fits the whitewash/collider r.76 -- unscaled it
    // reached 1.42m at ring height, .57m of walk-through skin;
    // see buildings.ts. Height/lean/crown unchanged.)
    const trunkK = sacred ? SACRED_TRUNK_K : 1;
    dummy.position.set(spot.x, -0.05, spot.z);
    dummy.rotation.set(Math.cos(leanA) * lean, spot.rotY, Math.sin(leanA) * lean);
    dummy.scale.set(spec.trunkR * s * girth * ellip * trunkK, trunkH,
      spec.trunkR * s * girth * (2 - ellip) * trunkK);
    push(trunks, pickColor(spec.trunkColors));

    // crown centre follows the trunk bend + lean, roughly
    const crownX = spot.x + Math.sin(leanA) * lean * trunkH * 0.6;
    const crownZ = spot.z + Math.cos(leanA) * lean * trunkH * 0.6;

    // per-tree crown bias direction: branches grow longer/lower and
    // lobes hang toward it; the opposite side stays shorter with a
    // sky notch — crowns lean one way, never centred domes
    const biasAz = rand() * Math.PI * 2;
    const biasMag = (0.3 + rand() * 0.7) * s * wide; // clamped: crown reach vs 8.2m road clearance
    const biasX = Math.cos(biasAz) * biasMag, biasZ = Math.sin(biasAz) * biasMag;

    const addCluster = (cx: number, cy: number, cz: number, rScale: number, satellite = false) => {
      const r = (spec.clusterR[0] + rand() * (spec.clusterR[1] - spec.clusterR[0])) * s * rScale;
      dummy.position.set(cx, cy, cz);
      dummy.rotation.set(rand() * 1.2, rand() * Math.PI * 2, rand() * 1.2);
      // core 0.80r (was 0.88r): dark inner mass sitting INSIDE the
      // card shell, so alpha gaps between cards show depth/sky
      // instead of a solid faceted surface. Far trees (fewer cards /
      // satellites) get up to +7% core to hold crown volume.
      const coreK = 0.65 * (1 + 0.24 * (1 - detail)); // dark inner mass; cards form the surface
      // anisotropy: ~1 in 4 lobes stretches into a horizontal tongue,
      // others vary independently per axis — no repeated ball arcs
      const elong = rand() < 0.24 ? 1.35 + rand() * 0.45 : 0.8 + rand() * 0.5;
      dummy.scale.set(
        r * coreK * elong * (0.8 + wide * 0.25),
        r * coreK * spec.clusterSquash * (0.74 + rand() * 0.54),
        r * coreK * (0.78 + rand() * 0.55) * (0.8 + wide * 0.25),
      );
      // per-cluster tone: wide hue/sat/lightness jitter, higher
      // clusters sunlit — many leaf masses, not one flat colour
      const cc = pickColor(spec.canopyColors);
      // sun-side grading across the crown (warm/lit vs cool/shade side)
      const sunK = THREE.MathUtils.clamp(
        ((cx - spot.x) * 0.62 + (cz - spot.z) * 0.38) / (3.2 * s), -1, 1);
      cc.offsetHSL(treeHue + (rand() - 0.5) * 0.08 - sunK * 0.014,
        treeSat + (rand() - 0.5) * 0.18,
        treeLight + (rand() - 0.5) * 0.16 + 0.02 + sunK * 0.062
        + THREE.MathUtils.clamp((cy - trunkH) / (3 * s), -0.6, 1) * 0.04);
      push(clusters, cc);

      // Small dense cards on the cluster shell. ~1.7x the old count
      // at ~0.7x the old size (avg 1.51 m vs 2.16 m), paid for by
      // fewer satellite lobes + cheaper trunk/branch geometry.
      // Card count scales with cluster area (sizeK: bare 0.48-scale
      // and satellite lobes no longer carry a full-size shell) and
      // with road-distance detail. Near full-size clusters keep 30.
      const sizeK = 0.45 + 0.55 * Math.min(1, rScale) ** 1.2;
      const nCards = Math.max(4, Math.round(
        spec.leafCardsPerCluster * (satellite ? 0.52 : 1) * sizeK * detail));
      const zAxis = new THREE.Vector3(0, 0, 1);
      const radial = new THREE.Vector3();
      const phase = rand() * Math.PI * 2;
      for (let k = 0; k < nCards; k++) {
        // Stratified golden-angle shell (pure random clumped and left
        // bare patches): even coverage, jittered so no pattern shows.
        // Shell 1.04-1.3r hugs the core — the old 1.12-1.4r halo of
        // big cards floated off the crown like fern fronds.
        const t = (k + rand()) / nCards;
        const th = phase + k * 2.39996 + (rand() - 0.5) * 0.7;
        const ph = Math.acos(1 - t * 1.85);
        // ragged shell: tucked cards + occasional protruding sprig
        // break the clean spherical outline at the silhouette edge
        const shell = rand() < 0.3 ? r * (0.76 + rand() * 0.22) // inner layer over the core
          : r * (0.98 + rand() * 0.34 + (rand() < 0.14 ? 0.2 : 0)); // outer + protruding sprigs
        radial.set(Math.sin(ph) * Math.cos(th), Math.cos(ph), Math.sin(ph) * Math.sin(th));
        dummy.position.set(
          cx + radial.x * shell * (0.85 + wide * 0.2),
          cy + radial.y * shell * spec.clusterSquash - spec.droop * rand() * 0.35 * s,
          cz + radial.z * shell * (0.85 + wide * 0.2),
        );
        // face outward (random orientation left most cards edge-on /
        // invisible), then roll + stronger tilt so cards sit at
        // varied angles like leaf masses, not flat billboards
        dummy.quaternion.setFromUnitVectors(zAxis, radial);
        dummy.rotateZ(rand() * Math.PI * 2);
        dummy.rotateX((rand() - 0.5) * 1.3);
        dummy.rotateY((rand() - 0.5) * 0.6);
        // bimodal size (fine sprigs among leaf masses); near-road cards
        // shrink ~12% since their count rose — finer, not just more
        const cs = (rand() < 0.28 ? 0.52 + rand() * 0.3 : 0.92 + rand() * 0.52)
          * s * (0.6 + 0.4 * Math.min(1, rScale)) * cardGrow * (0.84 + 0.18 * (1 - detail));
        dummy.scale.set(cs, cs * (0.78 + rand() * 0.42), cs);
        const lc = pickColor(spec.leafColors);
        // wide multi-tone jitter + position tone: warm sunlit cards on
        // top, cool darker (never black) underside, plus ~10% bright
        // glint and ~12% deep-shade outliers so one crown holds many
        // leaf masses instead of averaging to a single dark tone
        const glint = rand() < 0.1 ? 0.09 : rand() < 0.12 ? -0.07 : 0;
        const cardSun = radial.x * 0.62 + radial.z * 0.38; // -1 shade side .. 1 sun side
        lc.offsetHSL(
          treeHue + (rand() - 0.5) * 0.085 - cardSun * 0.016
            + (radial.y < -0.25 ? 0.018 : radial.y > 0.35 ? -0.016 : 0),
          treeSat + (rand() - 0.5) * 0.2,
          treeLight + (rand() - 0.5) * 0.2 + 0.015 + glint + cardSun * 0.068
            + (radial.y > 0.35 ? 0.06 : radial.y < -0.25 ? -0.065 : radial.y * 0.04));
        push(leafCards, lc);
      }
      dummy.quaternion.identity();

      // satellite lobes hanging off the sides (biased low by species droop
      // = neem skirt, peepal spread, kikar stays a flat umbrella), so the
      // crown edge is scalloped and irregular instead of a clean slab rim
      if (!satellite && rand() < spec.satelliteP * (0.45 + 0.55 * detail)) { // lobes break horizon silhouettes too
        const a = rand() < 0.65 ? biasAz + (rand() - 0.5) * 2.6 : rand() * Math.PI * 2;
        const d = r * (0.88 + rand() * 0.55);
        addCluster(
          cx + Math.cos(a) * d,
          cy + (rand() - 0.5 - spec.droop * 0.5) * r * 1.05,
          cz + Math.sin(a) * d,
          rScale * 0.5,
          true,
        );
      }
      // second, smaller lobe hanging lower still — the drooping outer
      // curtain that makes a neem read as a neem from the road
      if (!satellite && rand() < spec.secondLobeP * (0.35 + 0.65 * detail)) {
        const a = rand() < 0.7 ? biasAz + (rand() - 0.5) * 2.2 : rand() * Math.PI * 2;
        const d = r * (0.95 + rand() * 0.55);
        addCluster(
          cx + Math.cos(a) * d,
          cy - r * (0.55 + spec.droop * 0.55) + (rand() - 0.5) * r * 0.4,
          cz + Math.sin(a) * d,
          rScale * 0.36,
          true,
        );
      }
    };

    // branches fan out; a cluster sits at (nearly) every branch end, so the
    // crown reads as foliage on wood, not a ball on a stick
    const nBranches = spec.branches[0] + ((rand() * (spec.branches[1] - spec.branches[0] + 1)) | 0);
    // deliberate gap sector in the fan: a sky notch on one side of every
    // crown, instead of branches evenly spaced like umbrella spokes
    const gapAz = rand() * Math.PI * 2, gapHalf = 0.22 + rand() * 0.38;
    for (let b = 0; b < nBranches; b++) {
      let az = spot.rotY + ((b + rand() * 0.9) / nBranches) * Math.PI * 2;
      let gapDiff = Math.atan2(Math.sin(az - gapAz), Math.cos(az - gapAz));
      if (Math.abs(gapDiff) < gapHalf) az += (gapDiff >= 0 ? 1 : -1) * (gapHalf - Math.abs(gapDiff) + 0.06);
      // bias side: branches longer, lower, heavier; far side shorter/higher
      const sideK = Math.cos(az - biasAz);
      const elev = THREE.MathUtils.degToRad(
        spec.elevDeg[0] + rand() * (spec.elevDeg[1] - spec.elevDeg[0])) - sideK * 0.13;
      // branches fork lower on the trunk: canopy mass overlaps the
      // trunk top instead of perching above a bare pole (lollipop);
      // lower forks throw the longest limbs
      const startFrac = 0.4 + rand() * 0.54;
      const startY = trunkH * startFrac;
      const len = (spec.branchLen[0] + rand() * (spec.branchLen[1] - spec.branchLen[0]))
        * s * (0.82 + wide * 0.22) * (1 + 0.18 * sideK) * (1.14 - 0.28 * startFrac);
      dir.set(Math.cos(az) * Math.cos(elev), Math.sin(elev), Math.sin(az) * Math.cos(elev));
      // branch roots sit on the bent trunk surface, not the axis
      const bend = 0.2 * spec.trunkR * s * girth * trunkK * startFrac * startFrac; // w13: roots on the (sacred-scaled) bent trunk
      const rootX = crownX + Math.cos(spot.rotY) * bend, rootZ = crownZ - Math.sin(spot.rotY) * bend;
      dummy.position.set(rootX, startY, rootZ);
      quat.setFromUnitVectors(up, dir);
      dummy.quaternion.copy(quat);
      // thickness follows length/girth: short limbs are stout, long whippy
      const thick = s * Math.sqrt(girth) * THREE.MathUtils.clamp(1.75 - len / (spec.branchLen[1] * s) * 0.8, 0.85, 1.6);
      dummy.scale.set(thick * 1.18, len * 1.16, thick * 1.18); // tip buried in foliage, no floating crown
      push(branches, pickColor(spec.trunkColors).clone().multiplyScalar(0.86));
      dummy.quaternion.identity();

      end.copy(dir).multiplyScalar(len * 0.96);
      // fork twigs: near trees get a second forklet (visible wood in
      // crown gaps), far trees often skip the fork entirely (invisible
      // at horizon range) — branch tris stay neutral-to-down overall
      const nForks = detail > 0.78 && rand() < 0.28 ? 2 : detail < 0.55 && rand() < 0.65 ? 0 : 1;
      for (let f = 0; f < nForks; f++) {
        const az2 = az + (f === 0 ? 1 : -1) * (0.25 + rand() * 0.65);
        const elev2 = elev + 0.18 + rand() * 0.55;
        forkDir.set(Math.cos(az2) * Math.cos(elev2), Math.sin(elev2), Math.sin(az2) * Math.cos(elev2));
        const forkAt = 0.45 + rand() * 0.3;
        dummy.position.set(rootX + end.x * forkAt, startY + end.y * forkAt, rootZ + end.z * forkAt);
        quat.setFromUnitVectors(up, forkDir);
        dummy.quaternion.copy(quat);
        const fThick = thick * (0.52 + rand() * 0.22);
        dummy.scale.set(fThick, len * (0.42 + rand() * 0.34), fThick); // forks reach their lobes
        push(branches, pickColor(spec.trunkColors).clone().multiplyScalar(0.8));
        dummy.quaternion.identity();
      }

      // foliage mass hangs below the branch tip by species droop, so the
      // branch wood stays visible above/inside the crown edge
      // ~15% of branch ends stay near-bare: visible twig gaps in the crown
      const bare = rand() < 0.15;
      addCluster(
        rootX + biasX * 0.7 + end.x + (rand() - 0.5) * 0.9,
        startY + end.y - spec.droop * (0.68 + rand() * 0.5) * s * (1 + 0.25 * sideK)
          + (rand() - 0.5) * 0.8,
        rootZ + biasZ * 0.7 + end.z + (rand() - 0.5) * 0.9,
        bare ? 0.44 : (0.74 + rand() * 0.36) * (1 + 0.16 * sideK),
      );
    }
    // top fill: ONE dominant lobe thrown toward the bias side + one
    // smaller, lower counter-lobe (was 3 centred dome clusters = the
    // lollipop ball; dropping one pays for the denser near leaf cards)
    for (let k = 0; k < spec.topFill; k++) {
      const dom = k === 0;
      addCluster(
        crownX + biasX * (dom ? 1.7 : -0.5) + (rand() - 0.5) * 2.2 * s * (0.8 + wide * 0.3),
        trunkH + (dom ? 0.1 + rand() * 1.0 : -0.25 + rand() * 0.65) * s, // overlaps trunk top
        crownZ + biasZ * (dom ? 1.7 : -0.5) + (rand() - 0.5) * 2.2 * s * (0.8 + wide * 0.3),
        dom ? 0.92 + rand() * 0.32 : 0.54 + rand() * 0.26,
      );
    }
  }

  // gentle wind sway, injected into canopy + leaf materials
  const uTime = { value: 0 };
  const addSway = (mat: THREE.MeshStandardMaterial, amp: number) => {
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = uTime;
      shader.vertexShader = 'uniform float uTime;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         #ifdef USE_INSTANCING
           float swayPhase = instanceMatrix[3].x * 0.35 + instanceMatrix[3].z * 0.41;
           float swayH = smoothstep(1.5, 7.0, instanceMatrix[3].y);
           float swayAmt = ${amp.toFixed(3)} * swayH * (0.6 + 0.4 * sin(uTime * 0.37 + swayPhase));
           transformed.x += sin(uTime * 1.25 + swayPhase) * swayAmt;
           transformed.z += cos(uTime * 0.95 + swayPhase * 1.3) * swayAmt * 0.7;
         #endif`,
      );
    };
    mat.customProgramCacheKey = () => `tree-sway-${amp}`;
  };

  // canopy core smooth-shaded (h14: flat facets read as low-poly geometry);
  // leaf cards + low emissive carry the leaf-mass read, not facet tone.
  const barkTex = barkTexture();
  const barkMat = new THREE.MeshStandardMaterial({
    ...(barkTex ? { map: barkTex, bumpMap: barkTex, bumpScale: 0.25 } : {}),
    roughness: 0.95, vertexColors: true,
  });
  const canopyTex = canopyTexture();
  const canopyMat = new THREE.MeshStandardMaterial({
    ...(canopyTex ? { map: canopyTex, bumpMap: canopyTex, bumpScale: 0.2 } : {}),
    roughness: 1, vertexColors: true, // h14: flat facets read as low-poly geometry, not leaf mass
    emissive: 0x121f0c, emissiveIntensity: 0.04, // low: saturated emissive flattened shade to uniform green
  });
  addSway(canopyMat, 0.06);
  const tex = leafTexture();
  const leafMat = new THREE.MeshStandardMaterial({
    ...(tex ? { map: tex } : {}),
    alphaTest: tex ? 0.26 : 0, // more sky gaps; higher would mip-erode far cards
    side: THREE.DoubleSide,
    roughness: 1,
    emissive: 0x14220d, emissiveIntensity: 0.04, // h14: .13 killed sun modelling (lollipop)
  });
  addSway(leafMat, 0.085);

  // Drive27 W04 spatial chunking, superseded Drive30 w02: chunk
  // bounding spheres still submitted whole 48m cells of leaf cards to
  // the shadow pass (4 shadow-only chunks at Dakghar) and paid a draw
  // per occupied cell per layer. Now ONE InstancedMesh per layer;
  // testLoop registers each for per-instance compaction
  // (updateWorldInstances: camera + shadow frustum), so submitted
  // instances are exactly the on-screen / shadow-casting ones and
  // each layer costs 1 main + (casters) 1 shadow draw. Callers that
  // never compact submit every instance (frustumCulled=false).
  // Contact discs stay one global mesh: 1.8k tris is not worth
  // ~20 extra transparent draws.
  let chunkMeshes = 0;
  const build = (
    name: string, geo: THREE.BufferGeometry, mat: THREE.Material,
    list: Inst[], castShadow = true, pruneMargin?: number, pruneSegment = false,
  ): THREE.InstancedMesh[] => {
    if (pruneMargin !== undefined) {
      geo.computeBoundingSphere();
      const bs = geo.boundingSphere!;
      const c = new THREE.Vector3(), p = new THREE.Vector3(),
        q = new THREE.Quaternion(), sc = new THREE.Vector3(),
        tip = new THREE.Vector3();
      list = list.filter(inst => {
        inst.matrix.decompose(p, q, sc);
        if (pruneSegment) { // branch capsule: base->tip segment, sampled
          tip.set(0.16, 1, 0).applyMatrix4(inst.matrix);
          const r = 0.23 * Math.max(Math.abs(sc.x), Math.abs(sc.z)) + 0.15;
          for (let t = 0; t <= 24; t++) {
            c.lerpVectors(p, tip, t / 24);
            if (sphereHitsBuilding(c.x, c.y, c.z, r)) return false;
          }
          return true;
        }
        c.copy(bs.center).applyMatrix4(inst.matrix);
        const r = bs.radius * Math.max(Math.abs(sc.x), Math.abs(sc.y),
          Math.abs(sc.z)) + pruneMargin;
        return !sphereHitsBuilding(c.x, c.y, c.z, r);
      });
    }
    const mesh = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((inst, i) => {
      mesh.setMatrixAt(i, inst.matrix);
      mesh.setColorAt(i, inst.color);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    mesh.name = `trees-${name}`;
    mesh.frustumCulled = false; // per-instance compaction culls (above)
    group.add(mesh);
    chunkMeshes += 1;
    return [mesh];
  };

  build('trunks', trunkGeometry(), barkMat, trunks);
  build('branches', branchGeometry(), barkMat, branches, false, 0, true); // h14: dappled crown shadow, not solid disc
  build('clusters', clusterGeometry(), canopyMat, clusters, false, 0.06); // h14: leaf cards cast the crown shadow; margin = sway amp
  // Drive87 lane-perf: main leaf cards no longer cast. Crown
  // shadow comes from a 1-in-LEAF_SHADOW_EVERY instanced proxy on
  // SHADOW_PROXY_LAYER (spawn leaf shadow 10,012 -> ~3,338 tris;
  // dapple sparser, A/B owed). testLoop compaction registers the
  // proxy like any tree pool (shadowKeep from castShadow), and
  // the main pool stops submitting shadow-keep instances too.
  const leafGeo = new THREE.PlaneGeometry(1, 1);
  const leaves = build('leafCards', leafGeo, leafMat, leafCards, false, 0.085); // margin = sway amp
  // Subset of the PRUNED main pool (build() dropped in-building
  // cards), read back from its instance matrices.
  const mainLeaves = leaves[0];
  const shadowCount = Math.ceil(mainLeaves.count / LEAF_SHADOW_EVERY);
  const leafShadow = new THREE.InstancedMesh(leafGeo, leafMat,
    shadowCount);
  { const m4 = new THREE.Matrix4();
    for (let i = 0; i < shadowCount; i++) {
      mainLeaves.getMatrixAt(i * LEAF_SHADOW_EVERY, m4);
      leafShadow.setMatrixAt(i, m4);
    } }
  leafShadow.instanceMatrix.needsUpdate = true;
  leafShadow.castShadow = true; leafShadow.receiveShadow = false;
  leafShadow.name = 'trees-leafCards-shadow';
  leafShadow.frustumCulled = false; // compaction culls per instance
  leafShadow.layers.set(SHADOW_PROXY_LAYER);
  group.add(leafShadow);
  chunkMeshes += 1;
  if (tex) {
    // alpha-tested shadows, so leaf cards don't cast solid rectangles
    const depthMat = new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.26,
    });
    leafShadow.customDepthMaterial = depthMat;
  }

  // Contact discs (+1 draw, 12 tris/tree): dark shade/litter pool at
  // heightAt+.025, above field/wear decals, below the road ribbon.
  // Real leaf-card shadows only exist inside the sun frustum; this
  // keeps every trunk planted at any distance.
  const contactTex = contactTexture();
  const discGeo = new THREE.CircleGeometry(1, 12); // Drive46 w02: alpha rim fades out, 12-gon invisible (-8 tris/tree)
  discGeo.rotateX(-Math.PI / 2);
  const discs = new THREE.InstancedMesh(discGeo, new THREE.MeshStandardMaterial({
    color: 0x2e2a18, roughness: 1, transparent: true, opacity: 0.42,
    ...(contactTex ? { alphaMap: contactTex } : {}),
    depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -3, // B11 ladder L3 (testLoop.ts)
  }), contactDiscs.length);
  contactDiscs.forEach((d, i) => {
    dummy.position.set(d.x, Math.min(heightAt(d.x, d.z), 0.025) + 0.03, d.z); // above wear decals, below tar
    dummy.rotation.set(0, d.rot, 0);
    dummy.scale.set(d.r, 1, d.r * 0.82);
    dummy.updateMatrix();
    discs.setMatrixAt(i, dummy.matrix);
  });
  discs.instanceMatrix.needsUpdate = true;
  discs.receiveShadow = true;
  discs.frustumCulled = false; // global by design (see chunking note)
  discs.name = 'trees-contactDiscs';
  discs.renderOrder = 3; // B11 L3: above wear L2, below water/patches
  group.add(discs);

  parent.add(group);
  return {
    group,
    colliders,
    treeCount: spots.length,
    drawCalls: chunkMeshes + 1, // + contact discs
    update: (elapsedSeconds: number) => { uTime.value = elapsedSeconds; },
  };
}
