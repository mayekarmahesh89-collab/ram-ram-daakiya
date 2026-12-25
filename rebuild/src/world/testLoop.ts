import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'; // Drive29 W12 poles+arms merge
import { loadGLTF, reportLoadError, decimateShadowGeometry } from './assets';
import { makeTrees } from './trees';
import { LOOP, BREAKERS, BREAKER_H, FIELD_RECTS, TRACKS, trackDist, CANAL_PROFILE, canalHeight, fordWeight, JOHAD, johadE, johadHeight, WATER_Y, CANAL_WATER_HALF_W, JOHAD_SHORE_E, FORD_X, CULVERT_X, CANAL_X, fieldRepeat, fieldRowSpacing, fieldRidgeOffsets, heightAt, surfaceAt, roadDist, groundHeight, roadSurfaceHeight, CROP_STATES, BUND_PROFILE, FIELD_TROUGH_Y, furrowHalfStrip, fieldEndFade, bundGapK, fieldVertexY, canalOff, terrainHeight } from './height';
import { BUILDINGS, HAVELI, FOOTPRINTS, PROP_SPOTS, CHAUPAL_MOODHAS, MOODHA_H, SACRED_PEEPAL, TUBEWELL, HOUSE_COLLIDERS, placeholderSpec, censusBuilding, type BuildingPlacement, type CensusEntry } from './buildings';
import { register, unregister, update, registry, registryContacts, refreshLegacy, visualBounds,
  registerOpening, unregisterOpening, clearOpenings,
  type Collider, type ColliderInput, type Shape } from './colliders';
import { dakgharWallSegments, interiorColliders, POSTBOX, DAKGHAR_STEPS, DAKGHAR_SIGNS, isPlinthTopTri, plinthTopRing, isDakgharDoorLeafTri, HAVELI_FLOOR } from './dakghar'; // w08 colliders + Drive34 GLB forecourt/signs + Drive35 plinth-top cut
import { nextLod, nextTrim, silhouetteSpec, type LodState } from './houseLod'; // w08 + Drive43 trim cull
import { HOUSE_DOOR, houseDoorWorld, houseFrontDoorWorld,
  houseInteriorBoxesFor, houseVariantColliders } from './houseInterior'; // Drive59 w01 + Drive126 variants/front door
import { specBoxes, ALL_WALLS, SUPPORTS, ALL_DOORS, UPPER_DOORS,
  FLOOR_Y, UPPER_Y, CEIL_Y } from './haveli2'; // Drive126 compound
import { FAR_HUTS, HUT_BOXES, HUT_COLLIDERS, HUT_DOOR, HUT_INNER, hutDoorWorld } from './farHuts'; // Drive67 lane01 enterable far huts
import { curveSigns } from './curveSigns'; // Drive43 w06 brake-for-curve boards
import { CROP_CULL_M, CANOPY_DETAIL_CULL_M, gridCullKey,
  GRID_CULL_NEAR_M, GRID_CULL_FAR_M, SHADOW_PROXY_LAYER,
  PROPS_SHADOW_CELL_M } from './perfCull'; // Drive44 w02 + Drive64 lane14 grid cull + Drive87 props shadow
import { CropWake, WAKE_MAX, CROP_AMP_SARSON, CROP_AMP_STUBBLE,
  CROP_AMP_TUFT, CROP_PALETTE, cropInstanceTint, TUFT_TONES,
  TUFT_ROOT, TUFT_TIP, grassTuftTint,
  cropSwayGlsl } from './cropSway'; // Drive63 lane11 wind + wake
import { THEME_RECIPE, themeMaterial, themeGradePropsRGB } from './theme'; // Drive68 crop mats; Drive78 lane15 plaster unify
import { propsChunkKey, PROPS_CHUNKS } from './propsChunk'; // Drive44 w15 props core+outer split
import { makeProp, knockProp, stepProp, coneSpots, CONE_R, type PropState, type PropKind } from '../sim/roadProps'; // Drive62 lane04+lane05
import { GOLDEN, SKY_DAY, SKY_DAWN, ENV_STOPS, envSunUv, glslVec3 } from './goldenLight'; // Drive57 w05 golden grade
import { W70_TOKA, W70_AKHARA, W70_KIRANA, W70_KHEL, W70_BIJUKA,
  W70_SINTEX, w70RoofY } from './w70'; // Drive32 w70 Haryana detail
import { LADDERS, localToWorld as ladderLocalToWorld, climbHeading, railTopY, leanDepth, railBodyReach } from './ladders'; // Drive61 wE
import { BAAD_RUNS, baadPosts, baadLen } from './baadFences'; // Drive69 lane06 jumpable baad
export { LOOP };
// Knockable props: cones (Drive59) + crates/sacks/charpai (Drive62
// lane04 — was merged static soup, light vehicles wall-stopped and
// heavy ones scrubbed through the visual). Dynamic state +
// InstancedMesh per kind, never walls; collider and instance matrix
// follow the state (sim/roadProps.ts profiles own the mass feel).
export const propStates: PropState[] = [];
const propMeshes = new Map<PropKind, THREE.InstancedMesh>();
let coneMesh: THREE.InstancedMesh | null = null;
const propDummy = new THREE.Object3D();
export function knockRoadProp(id: string, vx: number, vz: number,
  ax?: number, az?: number, shove?: boolean, actorMassKg?: number) {
  const c = propStates.find(k => k.id === id);
  if (c) knockProp(c, vx, vz, { ax, az, shove, actorMassKg });
}
/** Support height under a prop: terrain, haveli chabutra top .32
 *  (centre -2,44.7 hw5.2 hd1.7 — seats.ts), or the crate below a
 *  stacked crate while both are home. */
function propGroundY(c: PropState): number {
  let g = heightAt(c.x, c.z);
  if (c.x > -7.2 && c.x < 3.2 && c.z > 43 && c.z < 46.4) g = Math.max(g, .32);
  if (c.supportId) {
    const sup = propStates.find(k => k.id === c.supportId);
    if (sup && Math.hypot(sup.x - sup.homeX, sup.z - sup.homeZ) < .5
      && Math.hypot(c.x - c.homeX, c.z - c.homeZ) < .5)
      g = Math.max(g, c.homeY);
  }
  return g;
}
function syncProp(c: PropState) {
  const a = c.tip * 1.45;
  // Half-extent along the tip direction in prop frame: lift so the
  // tipping body pivots on its edge instead of sinking a corner.
  const lx = c.tipDirX * Math.cos(c.yaw) - c.tipDirZ * Math.sin(c.yaw);
  const lz = c.tipDirX * Math.sin(c.yaw) + c.tipDirZ * Math.cos(c.yaw);
  const ext = Math.abs(lx) * c.colHw + Math.abs(lz) * c.colHd;
  const d = propDummy;
  if (c.kind === 'cone') {
    d.position.set(c.x, heightAt(c.x, c.z) + .38 - c.tip * .18, c.z);
    d.scale.set(1, 1, 1);
  } else {
    d.position.set(c.x, c.y + ext * Math.sin(a), c.z);
    d.scale.set(c.scale, c.scale, c.scale);
  }
  d.rotation.set(c.tipDirZ * a, c.yaw, -c.tipDirX * a);
  d.updateMatrix();
  const mesh = c.kind === 'cone' ? coneMesh : propMeshes.get(c.kind);
  mesh?.setMatrixAt(c.idx, d.matrix);
  // Collider follows the visual (centre offset rotated by yaw,
  // place() law); tipped top grows toward the lying extent.
  const cos = Math.cos(c.yaw), sin = Math.sin(c.yaw);
  const cx = c.x + c.colDx * cos + c.colDz * sin;
  const cz = c.z - c.colDx * sin + c.colDz * cos;
  if (c.kind === 'cone') registry.update(c.id, { x: cx, z: cz });
  else registry.update(c.id, { x: cx, z: cz,
    shape: { kind: 'obb', hw: c.colHw, hd: c.colHd, rot: c.yaw },
    y0: c.y, y1: c.y + c.top * (1 - c.tip) + 2 * ext * c.tip });
}
export function updateRoadProps(dt: number) {
  const touched = new Set<THREE.InstancedMesh>();
  // Drive69 lane10: sliding props collide with the hard world
  // (was: cone/crate ghosted through houses/trees until friction
  // stopped them). Blocker = deepest hard contact, excluding
  // dynamic props themselves (cone-vs-crate stays knock law, not
  // a wall), animals (flesh), and yield-role furniture
  // (breakaway signs / smallprop drum-pots give way, as they do
  // for vehicles). Steppable/climbable (bund/chabutra/crate-top)
  // never block: groundY owns support height.
  const propIds = new Set(propStates.map(c => c.id));
  for (const c of propStates) {
    const moving = Math.hypot(c.vx, c.vz) > .25;
    const block = moving ? (x: number, z: number, r: number) => {
      for (const h of registryContacts(x, z, r, c.y,
          Math.max(.3, c.top), { skipId: c.id }))
        if (h.cls === 'hard' && !propIds.has(h.id)
            && h.role !== 'animal' && h.role !== 'breakaway'
            && h.role !== 'smallprop') return h;
      return null;
    } : undefined;
    if (!stepProp(c, dt, propGroundY(c), block) && dt > 0) continue;
    syncProp(c);
    const mesh = c.kind === 'cone' ? coneMesh : propMeshes.get(c.kind);
    if (mesh) touched.add(mesh);
  }
  for (const m of touched) {
    m.instanceMatrix.needsUpdate = true;
    // Drive70 lane16: pools frustum-cull on a sphere covering the
    // live instances (was frustumCulled=false: 6 pools x main+shadow
    // submitted every frame, even wholly off-screen). Recomputed
    // only when a prop actually moved; <=8 instances per pool.
    m.computeBoundingSphere();
  }
}

// Phase 2 world: textured PBR ground/roads (procedural canvas maps, no flat
// colour slabs), field patches, salvage-GLB houses/shop, instanced trees /
// poles / cones so draw calls stay inside the <=150 budget.
// Ground/lighting pass: desaturated dry Haryana grass/earth with large-scale
// vertex-colour variation, feathered field edges with earthen bund ridges,
// warm late-afternoon sun/sky/fog, worn dusty road shoulders. Road/village
// pass: faded centre/edge paint, branching cracks + tar seams, dust spill
// feathered over the tar edges, and merged village props (haystacks,
// charpais, handpumps, dung-cake stacks, crates, sacks) in one draw.

let seed = 20261219;
const rand = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;

// Deterministic value noise for large-scale tint variation (no extra draws).
const hash2 = (x: number, z: number) => {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
function vnoise(x: number, z: number) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  return hash2(xi, zi) * (1 - u) * (1 - v) + hash2(xi + 1, zi) * u * (1 - v)
    + hash2(xi, zi + 1) * (1 - u) * v + hash2(xi + 1, zi + 1) * u * v;
}
const fbm = (x: number, z: number) => vnoise(x, z) * .65 + vnoise(x * 2.7 + 13.1, z * 2.7 + 7.3) * .35;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

// Drive28 B13 (L2 T6 + L8 T3): CSM-lite, NOT full CSM (L8: no CSM until
// worst frame <=300k tris / <=130 draws). One 2048^2 map, +-44 m box
// (texel 88/2048 = 4.30 cm, unchanged), but the outer 8 m of the box
// fades shadow -> lit in the shader, so a house crossing the edge
// lightens over ~8 m of travel instead of gaining/losing its whole
// shadow in one frame (L2 "pops whole streets"). Full-strength shadow
// radius is therefore 36 m in light space; contact discs / baked AO
// already carry grounding beyond the box (trees.ts discs, main.ts
// vehicle discs). Widening the box instead would coarsen every texel.
export const SHADOW_HALF = 44;               // m, ortho half-extent
export const SHADOW_FADE_M = 8;              // m of edge fade inside box
export const SUN_OFFSET = new THREE.Vector3(...GOLDEN.sunOffset); // Drive57 w05: 23.5deg golden, azimuth kept
let shadowFadeInstalled = false;
function installShadowEdgeFade() {
  if (shadowFadeInstalled) return;
  shadowFadeInstalled = true;
  // Patch getShadow() in the shared chunk BEFORE first render compiles
  // any program (buildWorld runs before the first frame). First
  // occurrence only: getPointShadow() has the same return line and
  // must not get a planar-edge fade. Guarded: if a three upgrade
  // renames the anchor, warn and ship unfaded rather than break.
  const chunk = THREE.ShaderChunk.shadowmap_pars_fragment;
  const anchor = 'return mix( 1.0, shadow, shadowIntensity );';
  if (!chunk.includes(anchor) || chunk.includes('b13Fade')) {
    if (!chunk.includes('b13Fade'))
      console.warn('B13: shadow fade anchor missing, edge fade OFF');
    return;
  }
  const fadeUv = (SHADOW_FADE_M / (2 * SHADOW_HALF)).toFixed(4);
  THREE.ShaderChunk.shadowmap_pars_fragment = chunk.replace(anchor,
    `vec2 b13Edge = min( shadowCoord.xy, 1.0 - shadowCoord.xy );\n` +
    `\t\tfloat b13Fade = smoothstep( 0.0, ${fadeUv}, min( b13Edge.x, b13Edge.y ) );\n` +
    `\t\tshadow = mix( 1.0, shadow, b13Fade );\n\t\t` + anchor);
}
// Snap the follow target in LIGHT space at texel granularity. The old
// 0.5 m world-axis snap (main.ts) let the texel grid slide diagonally
// under static geometry (edge swim, L2 T6). Projecting (x,0,z) onto
// the plane perpendicular to the sun direction and quantising along
// light right/up by exactly one texel keeps the grid world-locked:
// the shadow camera only ever translates by whole texels.
const _sunDirN = SUN_OFFSET.clone().normalize();
const _lightRight = new THREE.Vector3(0, 1, 0).cross(_sunDirN).normalize();
const _lightUp = _sunDirN.clone().cross(_lightRight).normalize();
const _snapTmp = new THREE.Vector3();
export function snapSunToTexel(sun: THREE.DirectionalLight, x: number, z: number) {
  const texel = (2 * SHADOW_HALF) / sun.shadow.mapSize.x;
  _snapTmp.set(x, 0, z);
  const along = _snapTmp.dot(_sunDirN);
  const r = Math.round(_snapTmp.dot(_lightRight) / texel) * texel;
  const u = Math.round(_snapTmp.dot(_lightUp) / texel) * texel;
  sun.target.position.copy(_sunDirN).multiplyScalar(along)
    .addScaledVector(_lightRight, r).addScaledVector(_lightUp, u);
  sun.position.copy(sun.target.position).add(SUN_OFFSET);
  sun.target.updateMatrixWorld();
}
const smooth = (a: number, b: number, v: number) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
type RGB = [number, number, number];
const mix3 = (a: RGB, b: RGB, t: number): RGB =>
  [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** Bake per-vertex tint from local XY (plane geometries) into a colour attr. */
function vertexTint(geo: THREE.BufferGeometry, fn: (x: number, y: number) => RGB) {
  const p = geo.getAttribute('position'), col: number[] = [];
  for (let i = 0; i < p.count; i++) col.push(...fn(p.getX(i), p.getY(i)));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return geo;
}

function canvasTexture(size: number, draw: (c: CanvasRenderingContext2D, s: number) => void, repeat = 1) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size;
  draw(cv.getContext('2d')!, size);
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
const speckle = (c: CanvasRenderingContext2D, s: number, n: number, cols: string[], rMax = 2.2) => {
  for (let i = 0; i < n; i++) {
    c.fillStyle = cols[(rand() * cols.length) | 0];
    c.globalAlpha = .25 + rand() * .55;
    c.beginPath(); c.arc(rand() * s, rand() * s, .6 + rand() * rMax, 0, 7); c.fill();
  }
  c.globalAlpha = 1;
};
/** Soft radial blotches (rgb = "r,g,b") so surfaces break up at mid scale.
 *  Drawn wrapped at 9 offsets so big blotches tile without a clipped seam. */
const blotch = (c: CanvasRenderingContext2D, s: number, n: number, rgb: string, aMax: number, rMin: number, rMax: number) => {
  for (let i = 0; i < n; i++) {
    const x = rand() * s, y = rand() * s, r = rMin + rand() * (rMax - rMin);
    const a = aMax * (.5 + rand() * .5);
    for (const dx of [-s, 0, s]) for (const dy of [-s, 0, s]) {
      const g = c.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
      g.addColorStop(0, `rgba(${rgb},${a})`);
      g.addColorStop(1, `rgba(${rgb},0)`);
      c.fillStyle = g; c.beginPath(); c.arc(x + dx, y + dy, r, 0, 7); c.fill();
    }
  }
};

// Drive31 w1 VRAM: asphaltTex()/dirtTex()/patchAlphaTex() were called
// 3x/5x/2x, each uploading a duplicate canvas texture (2.67+1.0+0.33MB).
// Memoise the FIRST generated texture and return it thereafter. The
// generator still runs on every call (and its throwaway texture is
// disposed un-uploaded) so shared rand() consumption — and therefore
// every downstream placement — is bit-identical to before.
const memoTex = (gen: () => THREE.CanvasTexture) => {
  let first: THREE.CanvasTexture | undefined;
  return (fresh = false) => {
    const t = gen();
    if (fresh) return t; // caller mutates repeat: needs its own upload
    if (!first) first = t; else t.dispose();
    return first;
  };
};
const asphaltTex = memoTex(() => canvasTexture(512, (c, s) => {
  // h15: dusty grey-brown Haryana tar. Old #45423d (~0.06 linear) rendered
  // near-black against sunlit fields and the paint floated on it; this base
  // (~0.13 linear) is sun-bleached, dust-filmed asphalt. Cracks/seams below
  // stay at their dark values so they still read as fissures in it.
  c.fillStyle = '#6a6156'; c.fillRect(0, 0, s, s);
  speckle(c, s, 5200, ['#7d7466', '#575046', '#8a7f6e', '#4a443c']);
  blotch(c, s, 26, '152,132,100', .22, 30, 110); // dust washed onto the tar
  blotch(c, s, 18, '52,48,42', .17, 24, 90);     // dark tar / oil staining
  // Tar repairs: irregular feathered blobs, never rectangles. Each is an
  // ellipse-squashed radial gradient clipped to a jittered polygon, at
  // varied rotation/scale/opacity; centres stay inset so tiling never
  // slices a patch into a hard seam.
  for (let i = 0; i < 9; i++) {
    const x = 78 + rand() * (s - 156), y = 78 + rand() * (s - 156);
    const r = 34 + rand() * 44, dark = i % 3 !== 2;
    const rgb = dark ? '46,43,39' : '114,104,90';
    c.save(); c.translate(x, y); c.rotate(rand() * Math.PI); c.scale(1, .45 + rand() * .35);
    const g = c.createRadialGradient(0, 0, r * .15, 0, 0, r);
    g.addColorStop(0, `rgba(${rgb},${.42 + rand() * .3})`);
    g.addColorStop(.72, `rgba(${rgb},${.22 + rand() * .18})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    c.fillStyle = g; c.beginPath();
    const pts = 11, ph = rand() * 7;
    for (let k = 0; k <= pts; k++) {
      const a = k / pts * Math.PI * 2;
      const rr = r * (.82 + .13 * Math.sin(a * 3 + ph) + .07 * Math.sin(a * 7 + ph * 2));
      const px = Math.cos(a) * rr, py = Math.sin(a) * rr;
      if (k === 0) c.moveTo(px, py); else c.lineTo(px, py);
    }
    c.fill(); c.restore();
  }
  speckle(c, s, 1400, ['#7d7466', '#575046', '#8a7f6e'], 1.5); // aggregate over repairs
  c.globalAlpha = .40; c.strokeStyle = '#2a2721'; c.lineWidth = .85; // darker than lifted base; faint hairlines, not scribbles
  for (let i = 0; i < 9; i++) {
    c.beginPath(); let x = rand() * s, y = rand() * s; c.moveTo(x, y);
    for (let k = 0; k < 6; k++) { x += (rand() - .5) * 44; y += (rand() - .5) * 44; c.lineTo(x, y); }
    c.stroke();
  }
  c.globalAlpha = 1;
}));
const grassTex = () => canvasTexture(512, (c, s) => {
  // Dry, desaturated olive/khaki — Haryana scrub-grass, not lawn green.
  // Stronger, larger mid-scale blotches (tile is ~10 m) so variation reads
  // at driving distance instead of averaging to one flat sheet.
  c.fillStyle = '#75834c'; c.fillRect(0, 0, s, s);
  blotch(c, s, 30, '158,146,90', .30, 70, 200);  // parched straw patches
  blotch(c, s, 24, '130,106,68', .28, 55, 160);  // bare earth showing through
  blotch(c, s, 22, '88,108,58', .30, 60, 170);   // greener hollows
  blotch(c, s, 42, '150,140,88', .20, 28, 90);
  blotch(c, s, 30, '128,106,70', .18, 22, 70);
  speckle(c, s, 9000, ['#828f55', '#67763f', '#93995e', '#a8a06b', '#5d6f3c'], 1.6);
  speckle(c, s, 420, ['#8a7a4a', '#77683e', '#9c8a58', '#6d5c36'], 4);
  // Fine blade strokes + pale seed heads so the ground has near-field
  // texture at walking distance (tile ~10 m, blade ~15-40 cm). Local RNG:
  // consuming the shared rand() here would shift every later placement.
  // Strokes near an edge are redrawn wrapped so the tile stays seamless.
  let gs = 1357911;
  const gr = () => (gs = (gs * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const blades = ['#5d6f3c', '#87975a', '#a8a06b', '#6d7f45', '#97854f', '#7c8a4e'];
  c.lineWidth = 1.4; c.lineCap = 'round';
  for (let i = 0; i < 6500; i++) {
    const x = gr() * s, y = gr() * s, len = 3 + gr() * 5, lean = (gr() - .5) * 3.4;
    c.strokeStyle = blades[(gr() * blades.length) | 0];
    c.globalAlpha = .16 + gr() * .26;
    for (const dx of x < 8 ? [-s, 0] : x > s - 8 ? [0, s] : [0])
      for (const dy of y < 10 ? [0, s] : [0]) {
        c.beginPath(); c.moveTo(x + dx, y + dy); c.lineTo(x + dx + lean, y + dy - len); c.stroke();
      }
  }
  // Tuft clumps: a dark root shadow with 5-9 blades fanning up from one
  // point (~20-45 cm across). Single blade strokes minify to flat tone at
  // driving distance; clump-scale light/dark contrast is what survives
  // the mip chain and breaks the near-road sheet into scrub texture.
  // Bare-earth micro-patches between tufts do the same for dry ground.
  for (let i = 0; i < 300; i++) {
    const x = gr() * s, y = gr() * s, rx = 3 + gr() * 8, ry = rx * (.4 + gr() * .35);
    c.fillStyle = gr() < .6 ? '#7d643c' : '#8f7748';
    c.globalAlpha = .14 + gr() * .22;
    for (const dx of x < 12 ? [-s, 0] : x > s - 12 ? [0, s] : [0])
      for (const dy of y < 8 ? [0, s] : y > s - 8 ? [-s, 0] : [0]) {
        c.beginPath(); c.ellipse(x + dx, y + dy, rx, ry, gr() * 3, 0, 7); c.fill();
      }
  }
  c.lineWidth = 1.7;
  for (let i = 0; i < 1050; i++) {
    const x = gr() * s, y = gr() * s, dry = gr() < .38;
    const n = 5 + (gr() * 5 | 0), spread = 3 + gr() * 5;
    for (const dx of x < 14 ? [-s, 0] : x > s - 14 ? [0, s] : [0])
      for (const dy of y < 16 ? [0, s] : [0]) {
        c.fillStyle = '#46542e'; c.globalAlpha = .30 + gr() * .25;
        c.beginPath(); c.ellipse(x + dx, y + dy, spread * .8, spread * .34, 0, 0, 7); c.fill();
        for (let b = 0; b < n; b++) {
          const bx = x + dx + (gr() - .5) * spread * 1.4;
          const len = 6 + gr() * 8, lean = (gr() - .5) * 7;
          c.strokeStyle = dry ? (gr() < .5 ? '#b3a266' : '#97854f')
            : (gr() < .5 ? '#55683a' : '#7c8a4e');
          c.globalAlpha = .34 + gr() * .34;
          c.beginPath(); c.moveTo(bx, y + dy);
          c.quadraticCurveTo(bx + lean * .3, y + dy - len * .6, bx + lean, y + dy - len);
          c.stroke();
        }
      }
  }
  c.fillStyle = '#cbb877';
  for (let i = 0; i < 340; i++) {
    c.globalAlpha = .18 + gr() * .26;
    c.beginPath(); c.arc(gr() * s, gr() * s, .8 + gr() * .7, 0, 7); c.fill();
  }
  c.globalAlpha = 1;
}, 46); // ~12.2 m tile: mid-scale blotches survive minification
const dirtTex = memoTex(() => canvasTexture(256, (c, s) => {
  c.fillStyle = '#97805c'; c.fillRect(0, 0, s, s);
  blotch(c, s, 22, '122,100,68', .22, 24, 80);
  blotch(c, s, 16, '178,152,106', .20, 20, 70); // pale dust
  speckle(c, s, 3200, ['#b08f5e', '#866a44', '#c2a26e', '#755a38'], 2.6);
  // Drive10: embedded pebbles (shadow + lit cap, so shoulders/bunds/
  // banks read as stony earth at tyre distance, not coloured sand) and
  // hairline dry-mud cracks. Local RNG only — shared rand() would shift
  // every downstream placement.
  let ds = 24681357;
  const dr = () => (ds = (ds * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let i = 0; i < 260; i++) {
    const x = dr() * s, y = dr() * s, r = 1.2 + dr() * 3.2;
    for (const dx of x < 6 ? [-s, 0] : x > s - 6 ? [0, s] : [0])
      for (const dy of y < 6 ? [0, s] : y > s - 6 ? [-s, 0] : [0]) {
        c.globalAlpha = .35; c.fillStyle = '#5d4a30';
        c.beginPath(); c.ellipse(x + dx + r * .35, y + dy + r * .45, r, r * .72, dr() * 3, 0, 7); c.fill();
        c.globalAlpha = .5 + dr() * .35;
        c.fillStyle = ['#b7a888', '#9c8a6c', '#c4b294', '#8a7a5e'][(dr() * 4) | 0];
        c.beginPath(); c.ellipse(x + dx, y + dy, r * .92, r * .66, dr() * 3, 0, 7); c.fill();
        c.globalAlpha = .5; c.fillStyle = '#e2d4b2';
        c.beginPath(); c.ellipse(x + dx - r * .3, y + dy - r * .28, r * .38, r * .24, 0, 0, 7); c.fill();
      }
  }
  c.globalAlpha = .3; c.strokeStyle = '#5a4630'; c.lineWidth = 1;
  for (let i = 0; i < 22; i++) {
    c.beginPath(); let x = dr() * s, y = dr() * s; c.moveTo(x, y);
    for (let k = 0; k < 5; k++) { x += (dr() - .5) * 36; y += (dr() - .5) * 36; c.lineTo(x, y); }
    c.stroke();
  }
  c.globalAlpha = 1;
}));
/** Weathered grey concrete: aggregate speckle, tonal blotches, faint rain
 *  streaks and hairline cracks. Neutral grey so vertex tint alone decides
 *  parapet vs cap vs wet abutment (the old bridge reused the brown dirt
 *  map, which is why it read as timber). */
const concreteTex = () => canvasTexture(256, (c, s) => {
  c.fillStyle = '#9d9991'; c.fillRect(0, 0, s, s);
  blotch(c, s, 20, '96,94,88', .20, 26, 95);    // damp / dirt staining
  blotch(c, s, 16, '192,188,178', .16, 22, 80); // sun-bleached patches
  speckle(c, s, 4600, ['#8b877f', '#aaa69d', '#7e7a72', '#b5b1a8', '#948f85'], 1.8);
  // Rain streaks run down the canvas (= down parapet/abutment faces).
  for (let i = 0; i < 26; i++) {
    const x = rand() * s, y = rand() * s * .6, len = 40 + rand() * 130;
    c.fillStyle = rand() < .7 ? 'rgba(84,82,76,1)' : 'rgba(178,174,164,1)';
    c.globalAlpha = .05 + rand() * .07;
    c.fillRect(x, y, 1.5 + rand() * 3.5, len);
  }
  c.globalAlpha = .28; c.strokeStyle = '#6d6a63'; c.lineWidth = 1;
  for (let i = 0; i < 5; i++) { // hairline shrinkage cracks
    c.beginPath(); let x = rand() * s, y = rand() * s; c.moveTo(x, y);
    for (let k = 0; k < 5; k++) { x += (rand() - .5) * 34; y += rand() * 30; c.lineTo(x, y); }
    c.stroke();
  }
  c.fillStyle = '#74716a'; // formwork pinholes
  for (let i = 0; i < 70; i++) {
    c.globalAlpha = .18 + rand() * .25;
    c.beginPath(); c.arc(rand() * s, rand() * s, .7 + rand() * 1.1, 0, 7); c.fill();
  }
  c.globalAlpha = 1;
});
/** Canal water detail map: elongated flow streaks along canvas X (the
 *  channel direction), dark wet bands at both canvas edges (= banks).
 *  Multiplies the vertex-colour depth gradient. Hour-11 distance pass:
 *  the old thin streaks/glints minified away and the strip read as one
 *  dark flat band in stills, so everything here is LARGE scale — the
 *  tile now spans 11 m of channel (see wUv), streaks are 3-9 px wide
 *  (13-40 cm) and up to a full tile long, and a broad warm sun-glint
 *  band runs down the centre third so a bright lane survives
 *  minification even where individual dashes average out. Scrolled
 *  along U at render time for the flowing look. */
const waterTex = () => canvasTexture(256, (c, s) => {
  // Light green-brown base (sediment-laden irrigation water, not teal):
  // paired with the raised vertex colours the mean water now sits well
  // above the wet bank line instead of merging with it.
  c.fillStyle = '#a9b294'; c.fillRect(0, 0, s, s);
  blotch(c, s, 14, '70,88,62', .34, 44, 130);   // deep green pools
  blotch(c, s, 12, '196,200,166', .28, 36, 110); // pale sky-reflection patches
  blotch(c, s, 12, '128,116,70', .30, 38, 120);  // brown sediment clouds
  // Broad sun-glint lane: a soft warm band across the centre third
  // (canvas Y = across the channel, so it stays put while U scrolls).
  // This is the feature that reads at 60 m+; dashes below only texture it.
  const lane = c.createLinearGradient(0, s * .16, 0, s * .84);
  lane.addColorStop(0, 'rgba(255,240,205,0)');
  lane.addColorStop(.32, 'rgba(255,240,205,.30)');
  lane.addColorStop(.5, 'rgba(255,246,220,.46)');
  lane.addColorStop(.68, 'rgba(255,240,205,.30)');
  lane.addColorStop(1, 'rgba(255,240,205,0)');
  c.fillStyle = lane; c.fillRect(0, s * .16, s, s * .68);
  // Flow streaks: few, long, WIDE, high-contrast — pale current lines
  // against dark slow water. Thin strokes were the minification failure.
  c.lineCap = 'round';
  for (let i = 0; i < 110; i++) {
    const y = rand() * s, x = rand() * s, len = 90 + rand() * 190;
    const pale = rand() < .58;
    c.strokeStyle = pale ? '#f2f4e2' : '#33452f';
    c.globalAlpha = pale ? .30 + rand() * .34 : .30 + rand() * .32;
    c.lineWidth = 3 + rand() * 6.5;
    const dy = (rand() - .5) * 7;
    c.beginPath(); c.moveTo(x, y);
    c.quadraticCurveTo(x + len / 2, y + dy, x + len, y + dy * .4);
    c.stroke();
    if (x + len > s) { // wrap so scrolling never shows a seam
      c.beginPath(); c.moveTo(x - s, y);
      c.quadraticCurveTo(x - s + len / 2, y + dy, x - s + len, y + dy * .4); c.stroke();
    }
  }
  // Sun-glint dashes inside the lane: long and thick enough (30-100 px
  // x 3-6 px) to still register as bright breaks in a distant still.
  for (let i = 0; i < 90; i++) {
    const y = s * (.26 + rand() * .48), x = rand() * s, len = 30 + rand() * 72;
    c.strokeStyle = rand() < .75 ? '#fff6dc' : '#eef2da';
    c.globalAlpha = .42 + rand() * .38;
    c.lineWidth = 2.6 + rand() * 3.6;
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + len, y + (rand() - .5) * 3); c.stroke();
    if (x + len > s) {
      c.beginPath(); c.moveTo(x - s, y); c.lineTo(x - s + len, y); c.stroke();
    }
  }
  // Foam patches (not flecks), denser toward the banks: elongated
  // ellipses a few px across so the waterline sparkles at distance.
  c.fillStyle = '#eef2e0';
  for (let i = 0; i < 170; i++) {
    const edgeBias = Math.pow(rand(), 1.5);
    const y = (rand() < .5 ? edgeBias : 1 - edgeBias) * s;
    c.globalAlpha = .22 + rand() * .34;
    c.beginPath();
    c.ellipse(rand() * s, y, 3 + rand() * 8, 1.2 + rand() * 2.2, 0, 0, 7);
    c.fill();
  }
  // Wet darkening at both banks (canvas top/bottom = channel edges):
  // wider and darker than before, with a pale foam line just inside it
  // so the water's edge is a crisp dark-then-bright boundary at range.
  for (const top of [true, false]) {
    const g = c.createLinearGradient(0, top ? 0 : s, 0, top ? s * .24 : s * .76);
    g.addColorStop(0, 'rgba(18,28,20,.88)');
    g.addColorStop(.55, 'rgba(30,44,32,.55)');
    g.addColorStop(1, 'rgba(38,52,44,0)');
    c.globalAlpha = 1; c.fillStyle = g;
    c.fillRect(0, top ? 0 : s * .76, s, s * .24);
    c.fillStyle = 'rgba(240,244,224,.5)';
    c.fillRect(0, top ? s * .205 : s * .775, s, s * .02);
  }
  c.globalAlpha = 1;
});
const fieldTex = (base: string, row: string, crop = '') => canvasTexture(256, (c, s) => {
  c.fillStyle = base; c.fillRect(0, 0, s, s);
  // Crop strips / irrigation bays: full-height bands partitioning the
  // tile exactly, so they wrap seamlessly and read as patchwork at
  // distance instead of one averaged sheet. Local RNG only — consuming
  // the shared rand() here would shift every later placement.
  let fs = 987654 + base.charCodeAt(1) * 131 + row.charCodeAt(2) * 17;
  const fr = () => (fs = (fs * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const strips = ['255,240,190', '70,58,30', '120,140,70', '150,110,60'];
  for (let x = 0; x < s;) {
    const w = Math.min(s - x, 26 + fr() * 52);
    c.fillStyle = `rgba(${strips[(fr() * strips.length) | 0]},${.05 + fr() * .10})`; // h15: faint bays, not checker bands
    c.fillRect(x, 0, w, s);
    x += w;
  }
  // h15: rows were the checkerboard/corrugation at distance (0.85-alpha
  // furrow + bright ridge every ~0.4 m moires). Keep the rhythm, halve the
  // contrast, narrower furrow; repeat 6->4 below widens spacing to ~0.6 m.
  for (let x = 0; x < s; x += 14) {
    c.fillStyle = row; c.globalAlpha = .40; c.fillRect(x, 0, 4, s);
    c.fillStyle = '#e8dcb0'; c.globalAlpha = .13; c.fillRect(x + 5, 0, 2.5, s);
    c.fillStyle = '#2e2412'; c.globalAlpha = .15; c.fillRect(x + 12, 0, 2, s);
  }
  // Drive10: crop actually growing on the ridges — clumps of short
  // strokes centred on each ridge line (canvas x=8+14k, the same phase
  // heightAt bumps and the ridge strips sit on), stubble flecks in the
  // furrows, and bare dirt patches where the crop failed. Local RNG.
  for (let rx = 8; rx < s; rx += 14) {
    for (let y = 2; y < s; y += 5 + fr() * 7) {
      if (fr() < .18) continue; // gaps in the row
      const cx = rx + (fr() - .5) * 3, n = 4 + (fr() * 4 | 0);
      c.lineWidth = 1.3; c.lineCap = 'round';
      for (let b = 0; b < n; b++) {
        const bx = cx + (fr() - .5) * 4.5, len = 3.5 + fr() * 5;
        c.strokeStyle = fr() < .55 ? 'rgba(52,66,30,1)' : fr() < .5 ? 'rgba(196,178,110,1)' : 'rgba(96,112,52,1)';
        c.globalAlpha = .3 + fr() * .4;
        c.beginPath(); c.moveTo(bx, y);
        c.quadraticCurveTo(bx + (fr() - .5) * 2, y - len * .6, bx + (fr() - .5) * 4, y - len);
        c.stroke();
      }
    }
  }
  c.fillStyle = 'rgba(226,208,160,1)'; // pale stubble in furrows
  for (let i = 0; i < 500; i++) {
    c.globalAlpha = .14 + fr() * .25;
    c.fillRect(fr() * s, fr() * s, 1 + fr() * 2, 2.5 + fr() * 4);
  }
  c.globalAlpha = 1;
  if (crop === 'sarson') { // flower speckle clustered on ridge lines
    for (let i = 0; i < 2600; i++) {
      const rx = 8 + 14 * ((fr() * 19) | 0);
      c.fillStyle = CROP_PALETTE.flowers[(fr() * 3) | 0]; // Drive68 dusty ochre
      c.globalAlpha = .5 + fr() * .45;
      c.beginPath(); c.arc(rx + (fr() - .5) * 10, fr() * s, 1 + fr() * 1.6, 0, 7); c.fill();
    }
    c.globalAlpha = 1;
  } else if (crop === 'wheat') {
    for (let i = 0; i < 900; i++) { c.fillStyle = 'rgba(200,167,90,1)'; c.globalAlpha = .3 + fr() * .4; // Drive68 wheatHead rgb
      c.fillRect(fr() * s, fr() * s, 1.5, 4 + fr() * 5); }
    c.globalAlpha = 1;
  }
  blotch(c, s, 20, '140,118,74', .30, 26, 90); // h15: organic variation carries the field now rows are faint
  blotch(c, s, 10, '106,84,52', .26, 18, 60);  // failed-crop dirt patches
  speckle(c, s, 2200, [base, row], 2);
}, 1);
/** Shared feather mask: opaque centre fading out over the outer ~13%,
 *  with the fade line wobbled by low-frequency noise so the crop edge
 *  bites in and out like a real field margin instead of a ruled inset. */
const fieldAlphaTex = () => {
  const s = 256, cv = document.createElement('canvas'); cv.width = cv.height = s;
  const c = cv.getContext('2d')!, img = c.createImageData(s, s);
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const d = Math.min(x, y, s - 1 - x, s - 1 - y) / s
      + (vnoise(x * .02 + 3.1, y * .02 + 7.7) - .5) * .055
      + (vnoise(x * .07 + 9.2, y * .07 + 1.3) - .5) * .02;
    const v = Math.round(smooth(0, .13, d) * 255), k = (y * s + x) * 4;
    img.data[k] = img.data[k + 1] = img.data[k + 2] = v; img.data[k + 3] = 255;
  }
  c.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv); // linear data: no sRGB tag
  tex.anisotropy = 4;
  return tex;
};
/** Feather mask for road patch decals: radial falloff with an irregular,
 *  angle-jittered rim so no patch ever reads as a rectangle/slab. */
const patchAlphaTex = memoTex(() => {
  const s = 256, cv = document.createElement('canvas'); cv.width = cv.height = s;
  const c = cv.getContext('2d')!, img = c.createImageData(s, s);
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const dx = (x / s - .5) * 2, dy = (y / s - .5) * 2;
    const r = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
    const rim = .86 + .09 * Math.sin(a * 3 + 1.7) + .05 * Math.sin(a * 7 + .4);
    const v = Math.round(smooth(rim, rim - .55, r) * 255), k = (y * s + x) * 4;
    img.data[k] = img.data[k + 1] = img.data[k + 2] = v; img.data[k + 3] = 255;
  }
  c.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv); // linear data: no sRGB tag
  tex.anisotropy = 4;
  return tex;
});

/**
 * Elliptical ribbon (road loop) with UVs running along its length.
 * Seven columns across so `tint(t, col)` can grade centre -> edge
 * (dusty asphalt edges, shoulder feathering into grass).
 */
function ribbon(halfWidth: number, offset: number, y: number, material: THREE.Material,
  tint?: (t: number, col: number) => RGB, uRepeat = 90,
  cols = [-1, -.82, -.7, -.55, -.35, 0, .35, .55, .7, .82, 1]) { // B36 denser cols for camber
  const seg = 160;
  const pos: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [];
  for (let i = 0; i <= seg; i++) {
    const a = i / seg * Math.PI * 2;
    const cx = Math.sin(a) * LOOP.a, cz = Math.cos(a) * LOOP.b;
    let nx = cx / (LOOP.a * LOOP.a), nz = cz / (LOOP.b * LOOP.b);
    const nl = Math.hypot(nx, nz); nx /= nl; nz /= nl;
    const ox = cx + nx * offset, oz = cz + nz * offset;
    for (const cf of cols) {
      const vx = ox + nx * halfWidth * cf, vz = oz + nz * halfWidth * cf;
      // B36: vertex y = physics road surface + lift (camber/macro identical)
      pos.push(vx, roadSurfaceHeight(vx, vz) + y, vz);
      uv.push(i / seg * uRepeat, (cf + 1) / 2);
      if (tint) col.push(...tint(i / seg, cf));
    }
    if (i < seg) for (let j = 0; j < cols.length - 1; j++) {
      const k = i * cols.length + j;
      idx.push(k, k + 1, k + cols.length, k + 1, k + cols.length + 1, k + cols.length);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (tint) geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx); geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = true;
  return mesh;
}


// Drive29 w06: collider registry wiring (L3-colliders B1+B2+B7).
// Anonymous legacy arrays are gone as a source of truth; every
// placement registers exactly once with id/measured shape/y0-y1/cls/
// material or an explicit nonSolidReason. colliders/boxColliders are
// registry derived views for legacy consumers (camera/debug/pose
// checks); hot resolve in main.ts uses registryContacts() (hash).
export { colliders, boxColliders, registry, openings } from './colliders';
type Cls = Collider['cls']; type Mat = Collider['material'];
type RegOpts = { stepUp?: number; entity?: string; nonSolidReason?: string;
  vehiclePushable?: boolean; knockable?: boolean; role?: string };
const reg = (c: ColliderInput) => register(c);
const regCircle = (id: string, x: number, z: number, r: number, y0: number,
  y1: number, cls: Cls, material: Mat, src: string, o: RegOpts = {}) => {
  const shape: Shape = { kind: 'circle', r };
  return reg({ id, shape, x, z, y0, y1, cls, material, stepUp: o.stepUp ?? 0,
    visual: { bounds: visualBounds(shape, x, z), src }, ...o });
};
const regObb = (id: string, x: number, z: number, hw: number, hd: number,
  rot: number, y0: number, y1: number, cls: Cls, material: Mat, src: string,
  o: RegOpts = {}) => {
  const shape: Shape = { kind: 'obb', hw, hd, rot };
  return reg({ id, shape, x, z, y0, y1, cls, material, stepUp: o.stepUp ?? 0,
    visual: { bounds: visualBounds(shape, x, z), src }, ...o });
};
/** Capsule from WORLD endpoints (converted to centre offsets, B15). */
const regCapsule = (id: string, ax: number, az: number, bx: number,
  bz: number, r: number, y0: number, y1: number, cls: Cls, material: Mat,
  src: string, o: RegOpts = {}) => {
  const x = (ax + bx) / 2, z = (az + bz) / 2;
  const shape: Shape = { kind: 'capsule2d', ax: ax - x, az: az - z,
    bx: bx - x, bz: bz - z, r };
  return reg({ id, shape, x, z, y0, y1, cls, material, stepUp: o.stepUp ?? 0,
    visual: { bounds: visualBounds(shape, x, z), src }, ...o });
};
const regNonSolid = (id: string, x: number, z: number, hw: number, hd: number,
  y0: number, y1: number, material: Mat, src: string, reason: string) =>
  regObb(id, x, z, hw, hd, 0, y0, y1, 'nonSolid', material, src,
    { nonSolidReason: reason });
const regHeightfield = (id: string, x: number, z: number, hw: number,
  hd: number, y0: number, y1: number, material: Mat, src: string) => {
  const shape: Shape = { kind: 'heightfield', hw, hd, rot: 0 };
  return reg({ id, shape, x, z, y0, y1, cls: 'steppable', material,
    stepUp: .35, visual: { bounds: visualBounds(shape, x, z), src } });
};

// Drive28 B9 (L2 T2): bounds census + load state, exported for the
// proof-triangle harness / dev console. Census runs on every GLB load;
// a mismatch >2% is a loud console.error here and a build failure in
// trace for the registry values themselves (censusBuilding unit checks).
export const buildingCensus: CensusEntry[] = [];
export const buildingLoadState: { id: string; state: 'placeholder' | 'loaded' | 'failed-placeholder' }[] = [];
// Drive29 w08 house LOD registry; main.ts calls updateHouseLod per frame.
export const houseLods: { id: string; x: number; z: number; state: LodState;
  sil: THREE.Object3D }[] = [];
// Integrator (w08 x w12): full houses are InstancedMesh slots, not
// scene objects — hiding `m` did nothing. LOD state lives here;
// updateHouseInstances compaction excludes silhouette placements.
const houseLodState = new Map<string, LodState>();
export function updateHouseLod(camX: number, camZ: number) {
  for (const h of houseLods) {
    const next = nextLod(h.state, Math.hypot(camX - h.x, camZ - h.z));
    if (next !== h.state) { h.state = next;
      houseLodState.set(h.id, next);
      h.sil.visible = next === 'silhouette'; }
  }
}

// Drive29 W12 (draws <=130 avg): repeated house GLBs are ONE InstancedMesh
// per prim, not one clone per placement. house-a x3 + house-b x3, 4 prims
// each: 24 main + 12 shadow draws -> 8 main + 4 shadow (wall/roof cast,
// B13 trim rule unchanged). Per-house tint moves from a cloned material
// colour to instanceColor (same product: baseColor x tint). Instances span
// the map, so frustumCulled=false (a geometry-only sphere would cull live
// houses; a whole-set sphere would almost never cull anyway) — the 8 draws
// are paid every frame, still far under the 24+12 worst case they replace.
// QA: census/loadState/colliders stay per placement; scene objects are
// named building-instanced:<url>:<material> with userData.buildingIds.
const houseInstances = new Map<string, THREE.InstancedMesh[]>();
// Per-placement instance data for compaction (below): matrix + tint are
// rewritten into compacted slots each frame, so instanceColor must be
// stored per placement, not only in the InstancedMesh.
interface HouseInstanceEntry { id: string; x: number; z: number; rotY: number;
  tint?: BuildingPlacement['tint']; loaded: boolean }
const houseInstanceData = new Map<string, HouseInstanceEntry[]>();
const _houseFrustum = new THREE.Frustum();
const _houseMat = new THREE.Matrix4();
const _houseSphere = new THREE.Sphere(new THREE.Vector3(), 9.5);
const _housePos = new THREE.Vector3(), _houseQuat = new THREE.Quaternion();
const _houseEuler = new THREE.Euler(), _houseScale = new THREE.Vector3(1, 1, 1);
const _houseColour = new THREE.Color();
/** Drive29 W12 compaction: InstancedMesh has no per-instance culling, so
 *  unculled instances submitted every house's tris every frame (measured
 *  chaupal tris UP vs culled clones). Rewrite only the placements that
 *  are in the camera frustum (sphere r9.5 covers hw6.5/hd4.34/h5.27
 *  + cz offset) or in the SUN shadow frustum, into slots [0..count),
 *  hide the mesh at 0. Drive32 w11: the shadow keep was "within 58m
 *  of camera" — wrong centre and wrong radius (shadow box is +-44m
 *  around the PLAYER, corner 62m out, camera 5-9m behind player),
 *  so a caster behind/off-camera inside the shadow box could be
 *  compacted out and its shadow vanish/pop by viewing angle, while
 *  houses <58m outside both frustums were submitted for nothing.
 *  Now the actual shadow frustum decides (updateMatrices first:
 *  shadow.camera matrices are otherwise last frame's, set only by
 *  the renderer's shadow pass). No sun (tests) = old 58m fallback.
 *  6 placements: trivial CPU. Call once per frame
 *  before render (main.ts). Draws stay 4 prims/type when any house of
 *  the type is live, 0 when none is. */
const _houseShadowFrustum = new THREE.Frustum();
// Drive43 w08: per-house trim-prim state (houseLod nextTrim, 90/82 m).
const houseTrimState = new Map<string, boolean>();
export function updateHouseInstances(cam: THREE.PerspectiveCamera,
    sun?: THREE.DirectionalLight) {
  cam.updateMatrixWorld();
  _houseFrustum.setFromProjectionMatrix(_houseMat.multiplyMatrices(
    cam.projectionMatrix, cam.matrixWorldInverse));
  if (sun) { sun.shadow.updateMatrices(sun);
    _houseShadowFrustum.setFromProjectionMatrix(_houseMat.multiplyMatrices(
      sun.shadow.camera.projectionMatrix,
      sun.shadow.camera.matrixWorldInverse)); }
  for (const [url, set] of houseInstances) {
    const entries = houseInstanceData.get(url) ?? [];
    const live: HouseInstanceEntry[] = [];
    const camLiveIds = new Set<string>();
    for (const e of entries) {
      if (!e.loaded || houseLodState.get(e.id) === 'silhouette') continue;
      _houseSphere.center.set(e.x, 2.6, e.z);
      const inCam = _houseFrustum.intersectsSphere(_houseSphere);
      const inShadow = sun ? _houseShadowFrustum.intersectsSphere(_houseSphere)
        : cam.position.distanceToSquared(_houseSphere.center) < 58 * 58;
      if (!inCam && !inShadow) continue;
      live.push(e);
      if (inCam) camLiveIds.add(e.id);
    }
    // Drive43 w08 trim far cull: trim is 2,793 of 3,309 tris/house
    // and casts no shadow, so past 90 m only wall/roof/glass submit.
    // Drive64 lane14: shadow-only houses (in the sun box, off
    // camera) also paid trim+glass in the main pass — those prims
    // cast nothing, so they only need camera-live slots. Sort
    // trim-eligible camera houses first, then other camera houses,
    // then shadow-only: trim draws prefix [0..trimLive), other
    // non-casting prims [0..camLive), casting prims all live.
    // Slot order is otherwise free — tint/matrix are per placement.
    for (const e of live) houseTrimState.set(e.id, nextTrim(
      houseTrimState.get(e.id) ?? true,
      Math.hypot(cam.position.x - e.x, cam.position.z - e.z)));
    const tier = (e: HouseInstanceEntry) => camLiveIds.has(e.id)
      ? (houseTrimState.get(e.id) ? 2 : 1) : 0;
    live.sort((a, b) => tier(b) - tier(a));
    const trimLive = live.filter(e => tier(e) === 2).length;
    const camLive = camLiveIds.size;
    for (const im of set) {
      const mn = (im.material as THREE.MeshStandardMaterial).name;
      live.forEach((e, i) => {
        im.setMatrixAt(i, _houseMat.compose(
          _housePos.set(e.x, 0, e.z),
          _houseQuat.setFromEuler(_houseEuler.set(0, e.rotY, 0)),
          _houseScale));
        const t = /glass|curtain/.test(mn) ? e.tint?.curtain
          : e.tint?.[/roof/.test(mn) ? 'roof' : /trim/.test(mn) ? 'trim' : 'wall'];
        im.setColorAt(i, t ? _houseColour.setRGB(t[0], t[1], t[2])
                           : _houseColour.setRGB(1, 1, 1));
      });
      // Casting prims keep every live slot (shadow-keep); non-
      // casting prims only camera-live slots (trim: also trim-on).
      im.count = im.castShadow ? live.length
        : /trim/.test(mn) ? trimLive : camLive;
      im.visible = im.count > 0;
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
    }
  }
}

// Drive30 w02 instance compaction for global InstancedMesh pools that
// paid every instance every frame (frustumCulled=false by necessity):
// horizon tree line (200 x 102 tris = 20.4k), scrub tufts (~940 x 5),
// ground-wear decals (~525 x 2). Same pattern as house compaction:
// rewrite frustum-live (and, for tufts, <85m) instances into slots
// [0..count). One draw per pool either way; submitted tris drop to
// what is actually on screen. Call once per frame before render.
interface Compactable { mesh: THREE.InstancedMesh;
  matrices: THREE.Matrix4[]; colours: THREE.Color[] | null;
  centres: THREE.Vector3[]; radii: number[]; maxDist: number;
  shadowKeep: boolean }
const compactables: Compactable[] = [];
let _compactPose: Float64Array | null = null; // Drive35 pose-skip cache
function registerCompactable(mesh: THREE.InstancedMesh,
    centres: THREE.Vector3[], radii: number[], maxDist = Infinity,
    shadowKeep = false) {
  const matrices: THREE.Matrix4[] = [], colours: THREE.Color[] = [];
  const m = new THREE.Matrix4(), c = new THREE.Color();
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, m); matrices.push(m.clone());
    if (mesh.instanceColor) { mesh.getColorAt(i, c); colours.push(c.clone()); }
  }
  compactables.push({ mesh, matrices,
    colours: mesh.instanceColor ? colours : null, centres, radii, maxDist, shadowKeep });
  // Drive35 perf-hold: compaction rewrites these buffers every frame;
  // they were StaticDrawUsage, and needsUpdate with no update range
  // re-uploads the WHOLE capacity array (37,755 instances across pools
  // vs ~6.6k live at spawn = ~2.8MB/frame) even though only the live
  // prefix [0..count) is ever drawn. Dynamic usage + live-prefix
  // update ranges (in updateWorldInstances) cut that to ~0.5MB/frame
  // with identical submitted instances. New pool invalidates the
  // pose-skip cache below so it compacts on the next frame.
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.instanceColor?.setUsage(THREE.DynamicDrawUsage);
  _compactPose = null;
}
// Drive34: bund/furrow fields are 11-14k tris each and frustum culling
// alone submits every field the camera can see across the map (spawn:
// 6 far fields = 67k of 347k main-pass tris, nearest points 99-191m).
// Furrow crests are 12-18cm, bund crest 34cm; past ~95m nearest-point
// they are 1-2px tint stripes the field plane's map/bump already
// carries, and fog starts at 115m. Same precedent as crop plants
// (96m) and scrub tufts (85m). Hysteresis stops threshold flicker.
export const BUND_CULL_NEAR_M = 95, BUND_CULL_FAR_M = 103;
interface DistanceCullable { mesh: THREE.Mesh; centre: THREE.Vector3;
  radius: number; nearM?: number; farM?: number;
  // Drive71 lane15: tight world AABB + hysteresis state kept OFF
  // mesh.visible (visible now also carries the AABB frustum test,
  // so reading it back would corrupt the near/far hysteresis).
  box: THREE.Box3; on: boolean }
function distCullBox(mesh: THREE.Mesh): THREE.Box3 {
  if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
  mesh.updateMatrixWorld(true);
  return mesh.geometry.boundingBox!.clone()
    .applyMatrix4(mesh.matrixWorld).expandByScalar(.05);
}
const distanceCullables: DistanceCullable[] = [];
// Drive68 lane14 AABB cull for static merged meshes. three frustum-
// culls by bounding SPHERE in both passes; village-scale merged
// chunks (props core/outer, ground, field planes) have spheres far
// larger than their AABBs, so sphere false-positives submit to
// main/shadow for nothing (census: mean -0.4 draws/-311 tris per
// pose, max -2/-1,972; spawn198 -1/-276). AABB-vs-frustum is
// conservative (box contains every triangle), so hiding a mesh
// whose AABB misses main AND shadow, and clearing castShadow when
// its AABB misses the shadow frustum, cannot change a pixel.
// Excludes distance-culled meshes (bunds/tracks/banks/interiors own
// their visible flag), instanced pools (compaction owns them),
// animated/shader-displaced meshes (canal-water, sky) and GLBs.
interface AabbCullable { mesh: THREE.Mesh; box: THREE.Box3; cast: boolean }
const aabbCullables: AabbCullable[] = [];
const AABB_CULL_PREFIX = /^(props-|ground-|crops-field-merged-|bridge-|decals-edge-cracks$|road$)/;
function collectAabbCullables(scene: THREE.Scene) {
  scene.updateMatrixWorld(true);
  scene.traverse(o => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || (m as THREE.InstancedMesh).isInstancedMesh) return;
    if (!AABB_CULL_PREFIX.test(m.name)) return;
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
    const box = m.geometry.boundingBox!.clone().applyMatrix4(m.matrixWorld);
    box.expandByScalar(.05); // epsilon: never clip an edge triangle
    aabbCullables.push({ mesh: m, box, cast: m.castShadow });
  });
}
const _compactFrustum = new THREE.Frustum();
const _compactMat = new THREE.Matrix4();
const _compactSphere = new THREE.Sphere();
const _shadowFrustum = new THREE.Frustum();
export function updateWorldInstances(cam: THREE.PerspectiveCamera,
    sun?: THREE.DirectionalLight) {
  cam.updateMatrixWorld();
  if (sun) sun.shadow.camera.updateMatrixWorld();
  // Drive35 pose-skip: compaction is a pure function of camera pose +
  // projection + shadow-camera pose. If all three are within 2cm /
  // ~0.1% of the pose last compacted at (cumulative, so error never
  // grows), the live set can differ only for instances within that
  // sliver of a frustum/maxDist edge — re-running would rewrite and
  // re-upload identical buffers. Skipping makes idle/dialogue/static
  // frames ~free; any real movement re-compacts as before. Bund
  // hysteresis below is likewise pose-only, so it skips with it.
  {
    const ce = cam.matrixWorld.elements, pe = cam.projectionMatrix.elements;
    const se = sun ? sun.shadow.camera.matrixWorld.elements : null;
    const pose = _compactPose;
    let same = !!pose && Math.abs(pose[16] - pe[0]) < 1e-4
      && Math.abs(pose[17] - pe[5]) < 1e-4 && (se ? pose[34] === 1 : pose[34] === 0);
    if (same && pose) {
      // translation entries (12..14) in metres; rotation entries are
      // unitless — 5e-4 ≈ 0.03°, ~6cm of edge drift at 110m maxDist.
      const off = (a: Float64Array, b: ArrayLike<number>, o: number) => {
        for (let i = 0; i < 16; i++)
          if (Math.abs(a[o + i] - b[i]) > (i >= 12 && i <= 14 ? .02 : 5e-4))
            return true;
        return false;
      };
      if (off(pose, ce, 0) || (se && off(pose, se, 18))) same = false;
    }
    if (same) return;
    _compactPose = new Float64Array(35);
    _compactPose.set(ce); _compactPose[16] = pe[0]; _compactPose[17] = pe[5];
    if (se) { _compactPose.set(se, 18); _compactPose[34] = 1; }
  }
  _compactFrustum.setFromProjectionMatrix(_compactMat.multiplyMatrices(
    cam.projectionMatrix, cam.matrixWorldInverse));
  if (sun) { sun.shadow.camera.updateMatrixWorld();
    _shadowFrustum.setFromProjectionMatrix(_compactMat.multiplyMatrices(
      sun.shadow.camera.projectionMatrix,
      sun.shadow.camera.matrixWorldInverse)); }
  for (const cp of compactables) {
    let n = 0;
    for (let i = 0; i < cp.matrices.length; i++) {
      _compactSphere.center.copy(cp.centres[i]);
      _compactSphere.radius = cp.radii[i];
      const inShadow = cp.shadowKeep && !!sun
        && _shadowFrustum.intersectsSphere(_compactSphere);
      if (!inShadow) {
        // Drive35: maxDist (one distance²) before the 6-plane frustum
        // test — same live set, cheaper reject for far crop/tuft pools.
        // Drive34: maxDist culls camera submission only; a shadow-keep
        // instance inside the shadow frustum must survive regardless
        // of camera distance or its shadow pops out from under it.
        if (cp.maxDist !== Infinity
          && cam.position.distanceToSquared(cp.centres[i])
            > cp.maxDist * cp.maxDist) continue;
        if (!_compactFrustum.intersectsSphere(_compactSphere)) continue;
      }
      cp.mesh.setMatrixAt(n, cp.matrices[i]);
      if (cp.colours) cp.mesh.setColorAt(n, cp.colours[i]);
      n++;
    }
    cp.mesh.count = n;
    cp.mesh.visible = n > 0;
    // Drive35: upload only the live prefix (see registerCompactable).
    // Clearing first is safe: every call rewrites [0..n) in full, and
    // slots >= n are never drawn. n=0 draws nothing, upload nothing.
    const im = cp.mesh.instanceMatrix;
    im.clearUpdateRanges();
    if (n > 0) { im.addUpdateRange(0, n * 16); im.needsUpdate = true; }
    if (cp.mesh.instanceColor) {
      const ic = cp.mesh.instanceColor;
      ic.clearUpdateRanges();
      if (n > 0) { ic.addUpdateRange(0, n * 3); ic.needsUpdate = true; }
    }
  }
  for (const dc of distanceCullables) {
    const nearest = cam.position.distanceTo(dc.centre) - dc.radius;
    dc.on = dc.on
      ? nearest <= (dc.farM ?? BUND_CULL_FAR_M)
      : nearest <= (dc.nearM ?? BUND_CULL_NEAR_M);
    // Drive71 lane15: distance-on is not frustum-on. These meshes
    // (bunds/tracks/banks/interiors, none cast) were submitted
    // whenever their bounding SPHERE touched the frustum — bund
    // spheres are field-sized (r = hypot(w,d)/2+2), so a whole
    // 13,864-tri field submitted with its AABB wholly off-screen
    // (census bridge-e-h270). AABB-vs-frustum is conservative:
    // hiding on AABB miss cannot change a pixel. Caster guard
    // mirrors the AABB registry below if one ever gains cast.
    dc.mesh.visible = dc.on && (_compactFrustum.intersectsBox(dc.box)
      || (dc.mesh.castShadow && (!sun
        || _shadowFrustum.intersectsBox(dc.box))));
  }
  // Drive68 lane14: AABB cull (see registry note). Pure function of
  // the same pose, so it rides the pose-skip above. Without a sun,
  // casters stay visible/casting (shadow state unknown, not culled).
  for (const ac of aabbCullables) {
    const inMain = _compactFrustum.intersectsBox(ac.box);
    const inShadow = ac.cast && !!sun && _shadowFrustum.intersectsBox(ac.box);
    ac.mesh.visible = inMain || inShadow || (ac.cast && !sun);
    if (ac.cast && sun) ac.mesh.castShadow = inShadow;
  }
}

function placeGLB(scene: THREE.Scene, b: BuildingPlacement) {
  // Collider from the registry OBB (centre offset rotated into world),
  // solid from t=0 — and now matched by a visible placeholder from t=0,
  // so a slow or failed GLB is a clay massing box, never an invisible
  // wall (L2 T2; was: collider sync, visual only in .then, failure =
  // solid invisible house forever).
  const cos0 = Math.cos(b.rotY), sin0 = Math.sin(b.rotY);
  // Drive29 w06: registered pre-load at measured registry extents,
  // matched by the placeholder visual; re-measured via update() on
  // load (hash stays truthful). Load-fail keeps placeholder+collider
  // together — never an invisible wall, never a walk-through clay box.
  if (b.enterable && b.id === 'dakghar') { // Drive34: was /shop/ on url — renaming the GLB would have silently sealed the building
    // Drive29 integrator (w06 x w08): Dakghar perimeter wall segments +
    // interior solids in the REGISTRY (w08 pushed legacy boxColliders,
    // which are now derived views — hot resolve would never see them).
    dakgharWallSegments().forEach((w, i) =>
      regObb(`${b.id}:wall-${i}`, w.x, w.z, w.hw, w.hd, w.rot, 0, b.h,
        'hard', 'brick', 'dakghar wall segment (w08)'));
    interiorColliders().forEach((w, i) =>
      regObb(`${b.id}:interior-${i}`, w.x, w.z, w.hw, w.hd, w.rot, .14, 2.2,
        'hard', 'wood', 'dakghar interior solid (w08)'));
    // Drive30 w05: interior floor (GLB floor slab 9.3x8.26, top
    // y=.14) is a steppable support — without it hero feet sank 12cm
    // into the floor visual (terrain .02) once inside.
    regObb(`${b.id}:floor`, -18, 44, 4.65, 4.13, 0, 0, .14,
      'steppable', 'concrete', 'dakghar interior floor top .14 (w08)',
      { stepUp: .35 });
    registerOpening({ id: 'dakghar-door', x: -18, z: 48.48,
      dirX: 0, dirZ: -1, width: 1.8 });
    // Drive34: GLB entrance treads are steppable supports at their
    // exact visual tops; red post box is a hard collider (GLB
    // COL_postbox). Door path |x+18|<0.9 stays clear. (Replaces the
    // Drive32 portal step/jamb colliders, deleted with shop.glb.)
    DAKGHAR_STEPS.forEach((st, i) =>
      regObb(`${b.id}:step-${i}`, st.x, st.z, st.hw, st.hd, 0, 0, st.top,
        'steppable', 'concrete', 'dakghar GLB entrance tread (Drive34)',
        { stepUp: .35 }));
    regObb(`${b.id}:postbox`, POSTBOX.x, POSTBOX.z, POSTBOX.hw, POSTBOX.hd,
      0, 0, 1.15, 'hard', 'iron', 'dakghar post box (Drive34)');
  } else if (b.lods.includes('silhouette')) {
    // Drive44 w10: house-a/b composite (buildings HOUSE_COLLIDERS) —
    // wall/porch/rail/posts hard, veranda+plinth steppable, roof
    // nonSolid overhead. Was one union OBB: invisible wall 2.14m
    // behind the back wall / 1.20m in front of the front wall.
    // Drive126: + per-house variant partition/furniture colliders.
    for (const sp of [...HOUSE_COLLIDERS, ...houseVariantColliders(b)]) {
      const wx = b.x + sp.cx * cos0 + sp.cz * sin0;
      const wz = b.z - sp.cx * sin0 + sp.cz * cos0;
      const o = { stepUp: sp.stepUp, nonSolidReason: sp.nonSolidReason, role: sp.role };
      if (sp.r !== undefined)
        regCircle(`${b.id}:${sp.name}`, wx, wz, sp.r, sp.y0, sp.y1,
          sp.cls, sp.material, b.url, o);
      else
        regObb(`${b.id}:${sp.name}`, wx, wz, sp.hw!, sp.hd!, b.rotY,
          sp.y0, sp.y1, sp.cls, sp.material, b.url, o);
    }
    // Drive59 w01: registered door opening (probe door row + prompt
    // truth) and the interior shell/furniture as ONE merged
    // vertex-coloured draw per house, house-local boxes rotated to
    // the placement. Present from t=0 like the colliders; the clay
    // placeholder hides it until the GLB lands.
    const door = houseDoorWorld(b);
    registerOpening({ id: `${b.id}-door`, x: door.x, z: door.z,
      dirX: door.dirX, dirZ: door.dirZ, width: HOUSE_DOOR.width });
    const frontDoor = houseFrontDoorWorld(b);
    registerOpening({ id: `${b.id}-front-door`, x: frontDoor.x,
      z: frontDoor.z, dirX: frontDoor.dirX, dirZ: frontDoor.dirZ,
      width: HOUSE_DOOR.width });
    {
      const geos: THREE.BufferGeometry[] = [];
      for (const bx of houseInteriorBoxesFor(b)) {
        const g = new THREE.BoxGeometry(bx.w, bx.h, bx.d).toNonIndexed();
        g.translate(bx.x, bx.y, bx.z);
        const col: number[] = [];
        for (let i = 0; i < g.getAttribute('position').count; i++)
          col.push(...themeGradePropsRGB(bx.c[0], bx.c[1], bx.c[2])); // lane15: interior lime/cream lum .75/.79 ungraded -> rusty cap (lamp glow >1.05 passes)
        g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
        geos.push(g);
      }
      const merged = mergeGeometries(geos)!;
      merged.computeBoundingSphere();
      const interior = new THREE.Mesh(merged,
        themeMaterial('plaster', { name: 'theme-plaster-interior' })); // lane15 env .18, was default 1.0->.55 cap
      interior.name = `house-interior:${b.id}`;
      interior.position.set(b.x, 0, b.z); interior.rotation.y = b.rotY;
      interior.receiveShadow = true;
      scene.add(interior);
      // Drive63 lane14: interior shell/furniture (360 tris/house)
      // submitted through walls from across the village. Nearest-
      // point cull 38/45 m: inside/doorway range always shows;
      // past 45 m the doorway aperture is a few px and the dark
      // interior read is unchanged. Spawn: both frustum houses cull.
      interior.visible = false;
      distanceCullables.push({ mesh: interior,
        centre: new THREE.Vector3(b.x, 1.5, b.z), radius: 7,
        nearM: 38, farM: 45, box: distCullBox(interior), on: false });
    }
  } else {
    regObb(b.id, b.x + b.cx * cos0 + b.cz * sin0,
      b.z - b.cx * sin0 + b.cz * cos0, b.hw, b.hd, b.rotY, 0, b.h,
      'hard', 'brick', b.url);
  }
  const spec = placeholderSpec(b);
  const placeholder = new THREE.Mesh(
    new THREE.BoxGeometry(spec.w, spec.h, spec.d),
    new THREE.MeshStandardMaterial({ color: 0xb3a284, roughness: 1, metalness: 0 }));
  placeholder.name = `placeholder:${b.id}`;
  placeholder.userData.buildingId = b.id; // qa-hook: census/QA building marker
  placeholder.position.set(spec.x, spec.h / 2, spec.z);
  placeholder.rotation.y = spec.rotY;
  placeholder.castShadow = true; placeholder.receiveShadow = true;
  placeholder.frustumCulled = b.cull !== 'never'; // box sphere is exact; landmarks never cull
  scene.add(placeholder);
  const loadState = { id: b.id, state: 'placeholder' as const };
  buildingLoadState.push(loadState);
  const siblings = BUILDINGS.filter(x => x.url === b.url && !x.targetW);
  const instanced = siblings.length > 1 && !b.targetW;
  const slot = siblings.indexOf(b);
  loadGLTF(b.url).then(gltf => {
    const m = gltf.scene.clone(true);
    if (b.id === 'dakghar') {
      // Drive35: unbury the checker floor. The GLB terracotta_dado
      // plinth top (y=.22, full footprint) covers the checker slab
      // (top y=.14) — the salmon-washed "floor" was that plane.
      // Drop its 2 tris, re-lay as ring+threshold (dakghar.ts).
      // Geometry is cloned first (GLTF cache shares it); if the
      // measured predicate does not match exactly 2 tris the prim
      // is left untouched rather than bricking the building.
      m.traverse(o => { const mm = o as THREE.Mesh;
        if (!mm.isMesh) return;
        const mat = (Array.isArray(mm.material) ? mm.material[0]
          : mm.material) as THREE.MeshStandardMaterial;
        if (mat?.name !== 'terracotta_dado' || !mm.geometry.index) return;
        const src = mm.geometry, pos = src.getAttribute('position');
        if (!pos || !src.getAttribute('normal') || !src.getAttribute('uv'))
          return;
        const idx = src.index!.array, keep: number[] = [];
        let dropped = 0;
        for (let k = 0; k + 2 < idx.length; k += 3) {
          const tri = [0, 1, 2].map(j => { const vi = idx[k + j];
            return [pos.getX(vi), pos.getY(vi), pos.getZ(vi)] as const; });
          if (isPlinthTopTri(tri)) dropped++;
          else keep.push(idx[k], idx[k + 1], idx[k + 2]);
        }
        if (dropped !== 2) { console.warn(
          `dakghar plinth-top cut skipped: matched ${dropped} tris, want 2`);
          return; }
        const geo = src.clone(), ring = plinthTopRing();
        const base = pos.count, nRing = ring.positions.length / 3;
        const cat = (name: string, itemSize: number, extra: number[]) => {
          const a = src.getAttribute(name), out = new Float32Array(
            (base + nRing) * itemSize);
          out.set(a.array as Float32Array);
          out.set(extra, base * itemSize);
          geo.setAttribute(name,
            new THREE.Float32BufferAttribute(out, itemSize));
        };
        cat('position', 3, ring.positions);
        cat('normal', 3, Array.from({ length: nRing }, () => [0, 1, 0]).flat());
        cat('uv', 2, ring.uvs);
        for (let i = 0; i < nRing; i++) keep.push(base + i);
        geo.setIndex(keep);
        geo.computeBoundingBox(); geo.computeBoundingSphere();
        mm.geometry = geo;
      });
      // Drive64 lane08: drop the GLB's baked open door leaf +
      // handle (dakghar.ts isDakgharDoorLeafTri, measured 82
      // sal_wood + 28 flat_metal tris). It duplicated main.ts's
      // hinged B/tap leaf — two leaves open, and a shut hinged
      // door still showed the baked leaf open inside. Exact-count
      // guard like the plinth cut: a re-export that moves the
      // leaf leaves the prim untouched rather than deleting
      // frame/furniture tris. Geometry cloned (cache shared).
      m.traverse(o => { const mm = o as THREE.Mesh;
        if (!mm.isMesh || !mm.geometry.index) return;
        const mat = (Array.isArray(mm.material) ? mm.material[0]
          : mm.material) as THREE.MeshStandardMaterial;
        const want = mat?.name === 'sal_wood' ? 82
          : mat?.name === 'flat_metal' ? 28 : 0;
        if (!want) return;
        const src = mm.geometry, pos = src.getAttribute('position');
        if (!pos) return;
        const idx = src.index!.array, keep: number[] = [];
        let dropped = 0;
        for (let k = 0; k + 2 < idx.length; k += 3) {
          let cx = 0, cy = 0, cz = 0;
          for (let j = 0; j < 3; j++) { const vi = idx[k + j];
            cx += pos.getX(vi); cy += pos.getY(vi); cz += pos.getZ(vi); }
          if (isDakgharDoorLeafTri(cx / 3, cy / 3, cz / 3)) dropped++;
          else keep.push(idx[k], idx[k + 1], idx[k + 2]);
        }
        if (dropped !== want) { console.warn(
          `dakghar door-leaf cut skipped: ${mat.name} matched ` +
          `${dropped} tris, want ${want}`); return; }
        mm.geometry = src.clone(); mm.geometry.setIndex(keep);
        mm.geometry.computeBoundingBox();
        mm.geometry.computeBoundingSphere();
      });
    }
    // Drive87 lane-perf: non-instanced building (dakghar) shadow
    // exact-merge proxy. 12 cast prims paid 12 shadow draws for
    // ~4.6k tris; one position-only merged mesh on
    // SHADOW_PROXY_LAYER casts the identical depth (same tris,
    // FrontSide like the treated prims, no alphaTest prims cast).
    // Main prims castShadow=false; main camera never draws layer
    // 1. Runs after the treat traverse below sets castShadow —
    // see installBuildingShadowProxy call there.
    const installBuildingShadowProxy = () => {
      if (instanced) return;
      m.updateWorldMatrix(true, true);
      const casters: THREE.Mesh[] = [];
      m.traverse(o => { const mm = o as THREE.Mesh;
        if (mm.isMesh && mm.castShadow) casters.push(mm); });
      if (casters.length < 3) return;
      const parts: THREE.BufferGeometry[] = [];
      for (const mm of casters) {
        const src = mm.geometry.index
          ? mm.geometry.toNonIndexed() : mm.geometry;
        const pos = src.getAttribute('position');
        const g = new THREE.BufferGeometry();
        const arr = new Float32Array(pos.count * 3);
        for (let i = 0; i < pos.count; i++) {
          arr[i * 3] = pos.getX(i); arr[i * 3 + 1] = pos.getY(i);
          arr[i * 3 + 2] = pos.getZ(i);
        }
        g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
        g.applyMatrix4(mm.matrixWorld); // m still at origin here
        parts.push(g);
      }
      const merged = mergeGeometries(parts, false);
      if (!merged) return; // prims keep casting, no visual change
      merged.computeBoundingSphere();
      const proxy = new THREE.Mesh(merged,
        new THREE.MeshBasicMaterial({ side: THREE.FrontSide }));
      proxy.name = `building-shadow-proxy:${b.id}`;
      proxy.castShadow = true; proxy.receiveShadow = false;
      proxy.frustumCulled = false; // landmark never culls (B9)
      proxy.layers.set(SHADOW_PROXY_LAYER);
      for (const mm of casters) mm.castShadow = false;
      m.add(proxy);
    };
    { // Clone per placement: GLTF cache shares materials across houses,
      // per-house tint on a shared material would recolour every house.
      const seen = new Map<THREE.Material, THREE.Material>();
      const treat = (src: THREE.Material): THREE.Material => {
        let mat = seen.get(src); if (mat) return mat;
        mat = src.clone(); seen.set(src, mat);
        const m2 = mat as THREE.MeshStandardMaterial, n = m2.name;
        m2.envMapIntensity = .35;
        if (m2.map) m2.map.anisotropy = 4;
        if (/glass/.test(n) && !/curtain/.test(n)) { // glazing: real glass, not alphaTest slab
          m2.transparent = true; m2.opacity = .5; m2.alphaTest = 0;
          m2.depthWrite = false; m2.roughness = .08; m2.metalness = .1;
          m2.side = THREE.DoubleSide; // B11: glazing only
          if (b.id === 'dakghar') { // w54 warm glazing intent on GLB window_glass
            m2.color.set(0xd6c096); m2.opacity = .25; m2.roughness = .15;
          } else m2.color.multiply(new THREE.Color(0x8fa5ad));
        } else if (/curtain/.test(n)) {
          m2.color.multiply(new THREE.Color(.25, .24, .22)); m2.roughness = .25;
          m2.side = THREE.FrontSide; // B11: GLBs ship every material doubleSided
        } else {
          // B11 (L2 T4): opaque house/shop materials FrontSide. DoubleSide
          // rendered interiors through walls, doubled shadow-acne surface,
          // and made camera-inside-wall see a room that does not exist.
          // Risk: open-shell prim (eave underside) would hole - proof
          // matrix must shoot eaves from below/behind before sign-off.
          m2.side = THREE.FrontSide;
          // Drive34: dakghar GLB materials are authored (flat_metal
          // rough .5/metal .65, signs .6) — the house .95 flattening
          // would kill the postbox/brass read; keep authored values.
          if (b.id !== 'dakghar') m2.roughness = /roof/.test(n) ? .88 : .95;
          // W12: instanced houses carry tint in instanceColor, not here.
          const t = instanced ? undefined
            : b.tint?.[/roof/.test(n) ? 'roof' : /trim/.test(n) ? 'trim' : 'wall'];
          if (t) m2.color.multiply(new THREE.Color(t[0], t[1], t[2]));
          if (m2.transparent) { m2.alphaTest = .45; m2.transparent = false; }
        }
        return mat;
      };
      m.traverse(o => { const mm = o as THREE.Mesh; if (mm.isMesh) {
        mm.material = Array.isArray(mm.material) ? mm.material.map(treat) : treat(mm.material);
        const mn = (Array.isArray(mm.material) ? mm.material[0] : mm.material).name;
        // B13 cast trim (L2 T6): wall+roof cast the house silhouette;
        // trim/curtain/glass do not. Measured in the GLBs: house trim
        // alone is 3,794 of 4,318 tris (doors/windows/columns) x6
        // houses = 22.8k shadow-pass tris for detail the 4.3 cm texel
        // mostly aliases away; glass_curtain 12 tris x6. Shop keeps
        // wall/environments/roof/irons/tiles/wood casting (only its
        // glass was already off) until a screenshot proves otherwise.
        // Drive34 dakghar: 13 prims cast (sign planes included, tiny).
        mm.castShadow = !/glass|curtain|trim/.test(mn);
        mm.receiveShadow = true;
        // B9 culling: landmarks never cull; houses sphere padded 10%.
        // W12: instanced prims never cull (see registry note) and share
        // the cached geometry — no per-placement clone/pad.
        if (b.cull === 'never' || instanced) mm.frustumCulled = false;
        else {
          mm.geometry = mm.geometry.clone();
          mm.geometry.computeBoundingSphere();
          if (mm.geometry.boundingSphere) mm.geometry.boundingSphere.radius *= 1.1;
          mm.frustumCulled = true;
        }
      } });
    }
    installBuildingShadowProxy(); // Drive87: after castShadow treat
    { // Drive31 w02 census root cause: shop.glb is the only
      // KHR_mesh_quantization asset; GLTFLoader denormalizes the
      // accessor min/max ([-1,1] in file) a second time, leaving
      // geometry.boundingBox = +/-3e-5 (a point). Box3.setFromObject
      // then measured node translations only (6.52m), targetW scaled
      // the shop 1.533x instead of 0.829x — an 18.5m-wide, 7.6m-tall
      // Dakghar swallowing sign, door gap and interior — and the
      // bounds census flagged all 6 fields. Recompute bounds from
      // the (correctly denormalized) position attribute first.
      m.traverse(o => { const mm = o as THREE.Mesh;
        if (mm.isMesh && mm.geometry.getAttribute('position')?.normalized) {
          mm.geometry.computeBoundingBox();
          mm.geometry.computeBoundingSphere();
        } });
    }
    if (b.targetW) {
      const size = new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3());
      m.scale.setScalar(b.targetW / Math.max(size.x, size.z));
      m.position.y -= new THREE.Box3().setFromObject(m).min.y;
    }
    // B9 bounds census: per-prim box union vs registry OBB, 2%.
    const bb = new THREE.Box3(); let prims = 0;
    m.traverse(o => { const mm = o as THREE.Mesh; if (mm.isMesh) {
      prims++; bb.union(new THREE.Box3().setFromObject(mm)); } });
    const size = bb.getSize(new THREE.Vector3());
    const centre = bb.getCenter(new THREE.Vector3());
    const census = censusBuilding(b, { hw: size.x / 2, hd: size.z / 2, h: size.y,
      cx: centre.x, cz: centre.z, baseY: bb.min.y, prims });
    buildingCensus.push(census);
    if (!census.ok) console.error(`[census] ${b.id} bounds mismatch >2%`, census.mismatches);
    const cos = Math.cos(b.rotY), sin = Math.sin(b.rotY);
    // Drive44 w10: silhouette houses keep the pre-registered composite
    // (census above still gates the GLB union at 2%); overwriting with
    // the measured union OBB here was what re-sealed the veranda/front
    // strip on every load. Other non-enterable GLBs re-measure as before.
    if (!b.enterable && !b.lods.includes('silhouette')) { // enterable walls are fixed world segments (w08)
      const shape: Shape = { kind: 'obb', hw: size.x / 2, hd: size.z / 2, rot: b.rotY };
      const wx = b.x + centre.x * cos + centre.z * sin;
      const wz = b.z - centre.x * sin + centre.z * cos;
      update(b.id, { x: wx, z: wz, y1: size.y, shape,
        visual: { bounds: visualBounds(shape, wx, wz), src: b.url } });
      refreshLegacy();
    }
    m.position.x = b.x; m.position.z = b.z; m.rotation.y = b.rotY;
    if (instanced) {
      // W12: first loaded sibling builds the InstancedMesh set from its
      // treated prims (node transforms are identity in house-a/b GLBs;
      // prim world matrix is folded in anyway via updateWorldMatrix).
      // All siblings share one cached loadGLTF promise, so every slot is
      // filled in the same tick; slots still start scale-0 so a partial
      // failure can never park a house at the origin.
      let set = houseInstances.get(b.url);
      if (!set) {
        set = [];
        m.updateWorldMatrix(true, true);
        const prims: THREE.Mesh[] = [];
        m.traverse(o => { const mm = o as THREE.Mesh; if (mm.isMesh) prims.push(mm); });
        for (const mm of prims) {
          const mat = (Array.isArray(mm.material) ? mm.material[0] : mm.material) as THREE.MeshStandardMaterial;
          // Drive59 w01: the GLB trim door leaf (slatted panel in the
          // veranda door opening, centroid x[-3.05,-2.0] y[.3,1.4]
          // z[-2.65,-2.5]) would seal the now-enterable doorway
          // visually; drop those tris from a cloned geometry (cache
          // shared) — houseInterior adds an open leaf inside instead.
          // Drive126: same cut for the FRONT door bay x[-2.79,-1.55]
          // y[.2,2.3] z[3.3,3.65] on every prim (wall + trim), so the
          // porch door is a real aperture, not a leaf over solid wall.
          // PROOF GATE: integrator must census dropped tris per prim;
          // if the front wall is one quad spanning the bay (centroid
          // outside it) this drops 0 and the bay must be tri-clipped
          // before shipping — never ship a walk-through visual wall.
          if (mm.geometry.index) {
            const src = mm.geometry, pos = src.getAttribute('position');
            const idx = src.index!.array, keep: number[] = [];
            let droppedFront = 0;
            for (let k = 0; k + 2 < idx.length; k += 3) {
              let cx = 0, cy = 0, cz = 0;
              for (let j = 0; j < 3; j++) { const vi = idx[k + j];
                cx += pos.getX(vi); cy += pos.getY(vi); cz += pos.getZ(vi); }
              cx /= 3; cy /= 3; cz /= 3;
              if (/trim/.test(mat.name) && cx > -3.05 && cx < -2.0
                  && cy > .3 && cy < 1.4 && cz > -2.65 && cz < -2.5)
                continue;
              if (cx > -2.79 && cx < -1.55 && cy > .2 && cy < 2.3
                  && cz > 3.3 && cz < 3.65) { droppedFront++; continue; }
              keep.push(idx[k], idx[k + 1], idx[k + 2]);
            }
            if (droppedFront > 0) console.warn(
              `house front-door tri cut: ${mat.name} dropped ${droppedFront}`);
            if (keep.length < idx.length) {
              mm.geometry = src.clone(); mm.geometry.setIndex(keep);
            }
          }
          const im = new THREE.InstancedMesh(mm.geometry, mat, siblings.length);
          im.name = `building-instanced:${b.url}:${mat.name}`;
          im.userData.buildingIds = siblings.map(x => x.id); // qa-hook: instanced house placements
          im.castShadow = mm.castShadow; im.receiveShadow = true;
          im.frustumCulled = false;
          const zero = new THREE.Matrix4().makeScale(0, 0, 0);
          for (let i = 0; i < siblings.length; i++) {
            im.setMatrixAt(i, zero);
            im.setColorAt(i, new THREE.Color(1, 1, 1));
          }
          scene.add(im); set.push(im);
        }
        houseInstances.set(b.url, set);
      }
      let entries = houseInstanceData.get(b.url);
      if (!entries) { entries = siblings.map(x => ({ id: x.id, x: x.x, z: x.z,
        rotY: x.rotY, tint: x.tint, loaded: false }));
        houseInstanceData.set(b.url, entries); }
      entries[slot].loaded = true;
      const mat4 = new THREE.Matrix4().compose(
        new THREE.Vector3(b.x, 0, b.z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, b.rotY, 0)),
        new THREE.Vector3(1, 1, 1));
      for (const im of set) {
        im.setMatrixAt(slot, mat4);
        const mn = (im.material as THREE.MeshStandardMaterial).name;
        const t = /glass|curtain/.test(mn) ? b.tint?.curtain
          : b.tint?.[/roof/.test(mn) ? 'roof' : /trim/.test(mn) ? 'trim' : 'wall'];
        im.setColorAt(slot, t ? new THREE.Color(t[0], t[1], t[2])
                              : new THREE.Color(1, 1, 1));
        im.instanceMatrix.needsUpdate = true;
        if (im.instanceColor) im.instanceColor.needsUpdate = true;
      }
    } else {
      m.name = `building:${b.id}`; m.userData.buildingId = b.id; // qa-hook: census/QA building marker
      scene.add(m);
    }
    scene.remove(placeholder);
    placeholder.geometry.dispose();
    (placeholder.material as THREE.Material).dispose();
    (loadState as { state: string }).state = 'loaded';
    if (b.id === 'dakghar') {
      // Drive34: interior is in the GLB (counter, pigeonholes,
      // shelf, sacks, fan, ceiling); the salvage-shop glass-hide,
      // SHOP_CUTS triangle clip, own glazing panes and
      // INTERIOR/PORTAL merged box mesh are deleted with shop.glb.
      // Warm point lights stay so the room reads at dawn (w54
      // two-lamp intent; second lamp under the GLB tube light at
      // (-18,2.99,41.8)); distance-limited, no shadow.
      const lamp = new THREE.PointLight(0xffb066, 18, 14, 1.7); // w54 warmer/softer (22 washed palette to white)
      lamp.position.set(-18, 2.5, 44.6); scene.add(lamp);
      const lamp2 = new THREE.PointLight(0xffa860, 10, 9, 1.7);
      lamp2.position.set(-18, 2.7, 41.8); scene.add(lamp2);
    }
    if (b.lods.includes('silhouette')) {
      // Drive29 w08 far-LOD silhouette (houseLod.ts): wall box + roof
      // prism at the exact visual OBB, tinted like the house, 1 draw,
      // castShadow so the far shadow silhouette survives. Hidden
      // until updateHouseLod switches at >=120m (105m back, hysteresis).
      const sp = silhouetteSpec(b), sg: THREE.BufferGeometry[] = [];
      // Drive42 w12: wall box = measured wall rect (inset from the
      // roof/porch OBB), offset in the silhouette local frame.
      const wall = new THREE.BoxGeometry(sp.wallHw * 2, sp.eaveH, sp.wallHd * 2).toNonIndexed();
      wall.translate(sp.wallCx, sp.eaveH / 2, sp.wallCz); sg.push(wall);
      const roof = new THREE.CylinderGeometry(0, Math.hypot(sp.hw, sp.hd), sp.roofH, 4, 1)
        .toNonIndexed();
      roof.applyMatrix4(new THREE.Matrix4().compose(
        new THREE.Vector3(0, sp.eaveH + sp.roofH / 2, 0),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 4, 0)),
        new THREE.Vector3(sp.hw / Math.hypot(sp.hw, sp.hd) * Math.SQRT2, 1,
          sp.hd / Math.hypot(sp.hw, sp.hd) * Math.SQRT2)));
      sg.push(roof);
      const spos: number[] = [], snor: number[] = [], scol: number[] = [];
      const tintWall = b.tint?.wall ?? [1, 1, 1], tintRoof = b.tint?.roof ?? [1, 1, 1];
      sg.forEach((g, gi) => {
        const t = gi === 0 ? tintWall : tintRoof;
        for (const v of g.getAttribute('position').array) spos.push(v);
        for (const v of g.getAttribute('normal').array) snor.push(v);
        for (let i = 0; i < g.getAttribute('position').count; i++)
          scol.push(...themeGradePropsRGB(.72 * t[0], .62 * t[1], .50 * t[2])); // lane15
      });
      const sgeo = new THREE.BufferGeometry();
      sgeo.setAttribute('position', new THREE.Float32BufferAttribute(spos, 3));
      sgeo.setAttribute('normal', new THREE.Float32BufferAttribute(snor, 3));
      sgeo.setAttribute('color', new THREE.Float32BufferAttribute(scol, 3));
      sgeo.computeBoundingSphere();
      if (sgeo.boundingSphere) sgeo.boundingSphere.radius *= 1.1;
      const sil = new THREE.Mesh(sgeo,
        themeMaterial('plaster', { name: 'theme-plaster-silhouette' })); // lane15
      sil.name = `silhouette:${b.id}`;
      // OBB centre offset rotated into world, same formula as
      // placeholderSpec/regObb (houses cz=0 since Drive42 w12).
      sil.position.set(b.x + sp.cx * Math.cos(b.rotY) + sp.cz * Math.sin(b.rotY), 0,
        b.z - sp.cx * Math.sin(b.rotY) + sp.cz * Math.cos(b.rotY));
      sil.rotation.y = b.rotY;
      sil.castShadow = true; sil.receiveShadow = true; sil.visible = false;
      scene.add(sil);
      houseLods.push({ id: b.id, x: b.x, z: b.z, state: 'full', sil });
    }
  }).catch(e => { console.warn('building GLB failed, placeholder kept', b.id, b.url, e);
    // Drive44 w10: placeholder is the full union-OBB clay box, so on
    // load-fail the house composite (which lets the hero onto the
    // veranda) would be a walk-into-clay mismatch — swap back to the
    // single union OBB that matches the placeholder visual.
    if (b.lods.includes('silhouette')) {
      for (const sp of [...HOUSE_COLLIDERS,
          ...houseVariantColliders(b)])
        unregister(`${b.id}:${sp.name}`);
      unregisterOpening(`${b.id}-door`); // Drive59 w01: placeholder seals it
      unregisterOpening(`${b.id}-front-door`);
      regObb(b.id, b.x + b.cx * cos0 + b.cz * sin0,
        b.z - b.cx * sin0 + b.cz * cos0, b.hw, b.hd, b.rotY, 0, b.h,
        'hard', 'brick', b.url);
      refreshLegacy();
    }
    (loadState as { state: string }).state = 'failed-placeholder';
    reportLoadError(b.url.split('/').pop() ?? b.url, e); }); // drive8: HUD, not console-only invisible wall
}

// Drive28 B11 DEPTH LADDER (z-fight discipline, L2 T4). Every ground
// decal gets a unique (renderOrder, polygonOffsetFactor, Units); units
// break head-on ties, factor breaks grazing ties. Bottom->top:
//  L1 fields y.015 RO1 -1/-1 | L2 wear y.04 RO2 -1/-2 |
//  L3 tree discs RO3 -1/-3 (trees.ts) | L4 water y.045 RO4 -1/-4 |
//  L5 road patches y.072 RO5 -2/-5 | L6 cracks y.078 RO6 -2/-6 opaque |
//  L7 edge paint y.082 RO7 -2/-7 opaque | L8 dash y.086 RO8 -2/-8 |
//  L9 contact discs RO9 -2/-9 (main.ts) | L10 skid RO10 -2/-10 (main.ts) |
//  L11 dust RO11 (main.ts). Opaque base ribbons: tracks -1/-12,
//  canal banks -1/-13 (relief geometry, offset only vs ground beneath).
// New decal? Take the next free rung, never reuse one. Geometry first:
// facade/decal layers sit >=5cm apart (haveli stack >=8cm); offset is
// the tie-breaker, not a substitute for separation.
// Drive46 w02 perf trim: split an indexed world-space geometry into
// spatial chunks (shared attributes, subset index, exact subset
// bounding sphere) so frustum culling can drop whole chunks that a
// single world-spanning sphere submitted from every viewpoint.
// Triangles/vertices/material are untouched: a culled chunk is
// wholly outside the frustum, so the image is identical.
function chunkGeometry(geo: THREE.BufferGeometry,
    keyOf: (cx: number, cy: number, cz: number) => number): THREE.BufferGeometry[] {
  const pos = geo.attributes.position, idx = geo.index!;
  const buckets = new Map<number, number[]>();
  for (let t = 0; t < idx.count; t += 3) {
    let x = 0, y = 0, z = 0;
    for (let k = 0; k < 3; k++) { const v = idx.getX(t + k);
      x += pos.getX(v); y += pos.getY(v); z += pos.getZ(v); }
    const key = keyOf(x / 3, y / 3, z / 3);
    const b = buckets.get(key) ?? []; b.push(idx.getX(t), idx.getX(t + 1), idx.getX(t + 2));
    buckets.set(key, b);
  }
  return [...buckets.entries()].sort((a, b) => a[0] - b[0]).map(([, indices]) => {
    const g = new THREE.BufferGeometry();
    for (const name of Object.keys(geo.attributes))
      g.setAttribute(name, geo.attributes[name]);
    g.setIndex(indices);
    const min = new THREE.Vector3(Infinity, Infinity, Infinity);
    const max = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
    const v = new THREE.Vector3();
    for (const vi of indices) { v.fromBufferAttribute(pos, vi);
      min.min(v); max.max(v); }
    g.boundingSphere = new THREE.Sphere(
      min.clone().add(max).multiplyScalar(.5), min.distanceTo(max) / 2);
    return g;
  });
}
// Drive49 w14 VRAM: world colour+normal attributes are Float32x3
// (census: colour 2.320MB + normal 2.325MB of the 12.33MB buildWorld
// geometry pool). Half-float halves both (-2.32MB resident) with max
// abs error ~5e-4 (colour range 0.017..1.538 — Uint8 normalised would
// clamp the >1 field tints, half-float does not; normal angular error
// <0.03deg). Position/uv stay Float32 (uv runs to 140 tiles, half eps
// there is a visible texture shift). Runs once at end of buildWorld,
// before first render/upload; shared attribute objects (chunked
// fields/bunds/water) convert once and every referencing geometry is
// repointed. Nothing after buildWorld writes geometry colour/normal
// (compaction rewrites instance buffers only), and Float16
// get/setXYZ convert correctly if anything ever reads them back.
function halfFloatColourNormal(scene: THREE.Scene) {
  const done = new Map<THREE.BufferAttribute, THREE.Float16BufferAttribute>();
  scene.traverse((o: any) => {
    const geo = o.geometry as THREE.BufferGeometry | undefined;
    if (!geo) return;
    for (const name of ['color', 'normal']) {
      const a = geo.attributes[name] as THREE.BufferAttribute | undefined;
      if (!a || a.itemSize !== 3 || !(a.array instanceof Float32Array))
        continue;
      let half = done.get(a);
      if (!half) {
        const bits = new Uint16Array(a.array.length);
        for (let i = 0; i < a.array.length; i++)
          bits[i] = THREE.DataUtils.toHalfFloat(a.array[i]);
        half = new THREE.Float16BufferAttribute(bits, 3);
        done.set(a, half);
      }
      geo.setAttribute(name, half);
    }
  });
}

export const cropActor = { value: new THREE.Vector4(0, 0, 1, 0) }; // Drive60 w04 x,z,radius,strength (radius >0: smoothstep(0,0,d) is GLSL-undefined)
// Drive67 lane09: nearest ambient body in crop (unridden horse/
// stock/small/NPC), same layout; strength 0 = none. Radius stays
// > 0 for the same smoothstep reason.
export const cropActor2 = { value: new THREE.Vector4(0, 0, 1, 0) };
// Drive68 lane09: player capsule (dirX, dirZ, halfLen, 0) so
// horse/truck part crops along the whole body, not just centre.
export const cropActorDir = { value: new THREE.Vector4(0, 1, 0, 0) };
// Drive70: one sway clock shared by crop plants + scrub tufts
// (was local to the crop block, so tufts could not join the shader).
export const cropTimeU = { value: 0 };
// Drive63 lane11: disturbance wake uniforms (x, z, radius, decayed
// amp), preallocated once; disturbCrops stamps, tickCropWake decays.
// Both allocation-free; shader loop bound is WAKE_MAX (cropSway.ts).
export const cropWakeU = { value: Array.from({ length: WAKE_MAX },
  () => new THREE.Vector4(0, 0, 1, 0)) };
const cropWake = new CropWake();
export function disturbCrops(x: number, z: number, radius: number,
    strength: number, nowS: number, speed = 0): void {
  cropWake.stamp(x, z, radius, strength, nowS, speed);
}
/** Drive67: ambient-lane stamp (caller-gated per body, see
 *  CropWake.stamp); never evicts the player's trail. */
export function disturbCropsAmbient(x: number, z: number,
    radius: number, strength: number, nowS: number): void {
  cropWake.stamp(x, z, radius, strength, nowS, 0, 'ambient');
}
export function tickCropWake(nowS: number): void {
  cropWake.update(nowS, cropWakeU.value);
}
export function buildWorld(scene: THREE.Scene,
    opts: { shadowMapSize?: number } = {}) { // Drive32 w03: 1024 option (VRAM)
  // Drive46 w02: speed breakers + electric poles + curve-sign
  // posts/backings bake into ONE static vertex-coloured mesh
  // (was 4 instanced draws; same triangles/transforms/colours,
  // now also cast their thin shadows). Baked at their original
  // sites below, merged after the signs.
  const dressing: THREE.BufferGeometry[] = [];
  // Drive29 w06: registry is rebuilt with the world (idempotent).
  registry.clear(); clearOpenings();
  regNonSolid('sky-dome', 0, 0, 380, 380, 0, 380, 'earth', 'sky dome',
    'sky dome shader shell, follows camera, never solid');
  regHeightfield('ground', 0, 0, 600, 600, -2, 2, 'earth', 'ground plane + v08 outer apron');
  regNonSolid('horizon-tree-line', 0, 0, 300, 300, 0, 18, 'foliage', // v08: ring at 252-300 m, outside 225 m bounds
    'instanced horizon trees',
    'distant horizon dressing beyond playable bounds, no trunk collision');

  // Drive29 w06 census: data-driven surfaces register from the same
  // height.ts tables that place their geometry.
  FIELD_RECTS.forEach((f, fi) => {
    const cropH = f.state === 'sarson' ? 1.1 : f.state === 'flooded' ? .05 : .45;
    regObb(`field-${fi}:crop`, f.x, f.z, f.w / 2, f.d / 2, f.r, 0, cropH,
      'soft', 'crop', `field ${f.state} plants`, { entity: `field:${fi}` });
    regHeightfield(`field-${fi}:furrows`, f.x, f.z, f.w / 2, f.d / 2,
      0, .2, 'earth', `field ${f.state} furrow ridges`);
    const cos = Math.cos(f.r), sin = Math.sin(f.r);
    const corner = (lx: number, ly: number): [number, number] =>
      [f.x + lx * cos - ly * sin, f.z - (lx * sin + ly * cos)];
    const cs: [number, number][] = [[-f.w/2,-f.d/2],[f.w/2,-f.d/2],
      [f.w/2,f.d/2],[-f.w/2,f.d/2]].map(([lx, ly]) => corner(lx, ly));
    for (let e = 0; e < 4; e++) {
      const [ax, az] = cs[e], [bx, bz] = cs[(e + 1) % 4];
      // Drive59 w05 (w12): split the bund capsule where an authored
      // track gap feathers the drawn crest to track level
      // (bundGapK). The old single capsule stayed a .34 wall across
      // the gap — visual said "drive in here", collider said no —
      // which is the ONLY farm entry scooter/auto have. Sample ~1m;
      // register full-height runs only. No gap on an edge = one run
      // = the old id/shape, census-stable where nothing crosses.
      const len = Math.hypot(bx - ax, bz - az);
      const steps = Math.max(1, Math.round(len));
      let runStart = -1, run = 0, startedAtGap = false;
      const flush = (endStep: number, atGap: boolean) => {
        if (runStart < 0) return;
        const trim = .85 / len;
        const t0 = runStart / steps + (startedAtGap ? trim : 0);
        const t1 = endStep / steps - (atGap ? trim : 0);
        if (t1 > t0) {
          regCapsule(`field-${fi}:bund-${e}${run ? `-${run + 1}` : ''}`,
            ax + (bx - ax) * t0, az + (bz - az) * t0,
            ax + (bx - ax) * t1, az + (bz - az) * t1,
            .85, 0, .34, 'steppable', 'earth',
            'bund ridge BUND_PROFILE crest .34', { stepUp: .35 });
          run++;
        }
        runStart = -1; startedAtGap = false;
      };
      for (let s = 0; s < steps; s++) {
        const mx = ax + (bx - ax) * (s + .5) / steps;
        const mz = az + (bz - az) * (s + .5) / steps;
        if (bundGapK(mx, mz) > .35) {
          if (runStart < 0) { runStart = s; startedAtGap = s > 0; }
        } else flush(s, true);
      }
      flush(steps, false);
    }
  });
  regNonSolid('crop-plants', 0, 0, 215, 215, 0, 1.2, 'crop', // v08 ring450 belt
    'instanced sarson/wheat cross-fans',
    'alpha-card crop plants, soft field entry above carries the class');
  regHeightfield('road-loop', 0, 0, LOOP.a + 7, LOOP.b + 7, 0, .1,
    'tar', 'asphalt loop + shoulder ribbons');
  regNonSolid('road-paint', 0, 0, LOOP.a + 4, LOOP.b + 4, 0, .09, 'tar',
    'edge paint + centre dashes', 'flat paint decals on tar');
  regNonSolid('road-decals', 0, 0, LOOP.a + 7, LOOP.b + 7, 0, .08, 'tar',
    'repair patches, cracks, wear decals', 'flat ground decals');
  regNonSolid('scrub-tufts', 0, 0, 215, 215, 0, .5, 'foliage', // v08 census extent (scatter radius unchanged)
    'instanced grass tufts', 'soft vegetation clumps, drive/walk through');
  TRACKS.forEach((t, ti) => {
    for (let i = 0; i + 1 < t.pts.length; i++) {
      const [ax, az] = t.pts[i], [bx, bz] = t.pts[i + 1];
      regCapsule(`track-${ti}:seg-${i}`, ax, az, bx, bz, t.half, 0, .06,
        'steppable', 'earth', `dirt track ${t.kind}`, { stepUp: .35 });
    }
  });
  BREAKERS.forEach((bt, bi) => {
    const cx = Math.sin(bt) * LOOP.a, cz = Math.cos(bt) * LOOP.b;
    const heading = Math.atan2(LOOP.a * Math.cos(bt), -LOOP.b * Math.sin(bt));
    const lx = Math.cos(heading), lz = -Math.sin(heading);
    // Drive126 lane WORLD: segment half 3.15 + r .55 = visual hump
    // end 3.7 (cylinder length roadHalf*2-.6); was half 3.7, round
    // cap reached 4.25 — .55m of invisible steppable tar on each
    // shoulder past the drawn hump end.
    const half = LOOP.roadHalf - .3 - .55;
    regCapsule(`speed-breaker-${bi}`, cx - lx * half, cz - lz * half,
      cx + lx * half, cz + lz * half, .55, 0, BREAKER_H,
      'steppable', 'tar', 'speed breaker hump', { stepUp: .35 });
  });

  // Drive57 w05 golden hour (goldenLight.ts owns every value; main.ts
  // lerps fog/exposure/uDawn from the same constants). Low warm sun
  // raking across the gali, cool shade fill + warm earth bounce,
  // dust fog from 85 m so fields/horizon gain aerial depth while
  // the village core (<60 m) stays clear.
  scene.background = new THREE.Color(GOLDEN.background); // fallback = horizon band
  scene.fog = new THREE.Fog(GOLDEN.fogColor, GOLDEN.fogNear, GOLDEN.fogFar);
  installShadowEdgeFade(); // B13: before any program compiles
  const sunDir = SUN_OFFSET.clone();
  const sun = new THREE.DirectionalLight(GOLDEN.sunColor, GOLDEN.sunIntensity);
  sun.position.copy(sunDir); sun.castShadow = true;
  // Drive86: vehicle shadow proxies live on SHADOW_PROXY_LAYER
  // (main camera never enables it, so they cast but never draw).
  sun.shadow.camera.layers.enable(SHADOW_PROXY_LAYER);
  // Drive32 w03: shadow1024 option — 8MB vs 32MB at 2048 (RGBA8
  // colour + depth, Drive34), the lever that keeps VRAM <=96MB at
  // pr~0.924/1080p (vram.ts planRender; cap/pr call is Ratin's).
  // snapSunToTexel already quantises by mapSize; normalBias scales
  // with texel size or 8.6cm texels acne on walls/hero cloth.
  const shadowMapSize = opts.shadowMapSize === 2048 ? 2048 : 1024; // w43 default 1024
  sun.shadow.mapSize.set(shadowMapSize, shadowMapSize);
  Object.assign(sun.shadow.camera, { left: -SHADOW_HALF, right: SHADOW_HALF, top: SHADOW_HALF, bottom: -SHADOW_HALF, near: 25, far: 140 }); // drive25 w21 // h14: was 96m frustum=4.7cm texels
  sun.shadow.bias = -0.00015;
  sun.shadow.normalBias = 0.02 * (2048 / shadowMapSize); // w03 texel-scaled
  scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight(GOLDEN.hemiSky, GOLDEN.hemiGround, GOLDEN.hemiIntensity); scene.add(hemi);
  // h14 gradient environment + Drive57 w05 sun blob: clearcoat
  // paint/glass/chrome reflect a warm sky on the sun side and a
  // cool one opposite (was azimuth-blind). One-time 256x128 canvas;
  // main.ts PMREMs it. Blob wraps in u so the seam cannot show.
  { const c = document.createElement('canvas'); c.width = 256; c.height = 128;
    const g = c.getContext('2d')!, gr = g.createLinearGradient(0, 0, 0, 128);
    for (const [at, col] of ENV_STOPS) gr.addColorStop(at, col);
    g.fillStyle = gr; g.fillRect(0, 0, 256, 128);
    const [su, sv] = envSunUv();
    for (const du of [-256, 0, 256]) {
      const rg = g.createRadialGradient(su * 256 + du, sv * 128, 2,
        su * 256 + du, sv * 128, 90);
      rg.addColorStop(0, 'rgba(255,214,150,.95)');
      rg.addColorStop(.25, 'rgba(255,190,110,.45)');
      rg.addColorStop(1, 'rgba(255,180,100,0)');
      g.fillStyle = rg; g.fillRect(0, 0, 256, 128);
    }
    const env = new THREE.CanvasTexture(c);
    env.mapping = THREE.EquirectangularReflectionMapping; env.colorSpace = THREE.SRGBColorSpace;
    scene.environment = env; scene.environmentIntensity = GOLDEN.envIntensity; }

  // Gradient sky dome (+1 draw). Colours are display-space palette
  // values from goldenLight.ts: a raw ShaderMaterial skips
  // tone-mapping/colour-space chunks, so what is written here is
  // what lands on screen. uDawn is driven by main.ts fogK.
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(380, 16, 8), // Drive46 w02: gradient is fragment-shader, dome tessellation invisible (-736 tris)
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { sunDir: { value: sunDir.clone().normalize() }, uDawn: { value: 0 } },
      vertexShader: `varying vec3 vDir;
        void main(){ vDir = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `varying vec3 vDir; uniform vec3 sunDir; uniform float uDawn;
        void main(){
          vec3 d = normalize(vDir);
          // Dust horizon (fog-matched) -> blue mid -> deep zenith;
          // blue arrives within a few degrees, not at 28 degrees.
          vec3 col = mix(mix(${glslVec3(SKY_DAY.horizon)}, ${glslVec3(SKY_DAWN.horizon)}, uDawn),
                         mix(${glslVec3(SKY_DAY.mid)}, ${glslVec3(SKY_DAWN.mid)}, uDawn), smoothstep(.008,.15,d.y));
          col = mix(col, mix(${glslVec3(SKY_DAY.zenith)}, ${glslVec3(SKY_DAWN.zenith)}, uDawn), smoothstep(.13,.55,d.y));
          col = mix(mix(${glslVec3(SKY_DAY.below)}, ${glslVec3(SKY_DAWN.below)}, uDawn), col, smoothstep(-.08,.006,d.y));
          // Azimuthal grade: warm dust wedge around the sun, cooler
          // horizon opposite — the sky has a direction, like real
          // evening light, instead of one beige ring.
          float az = dot(normalize(d.xz), normalize(sunDir.xz));
          float warm = pow(max(az, 0.0), 2.5) * (1.0 - smoothstep(0.0,.22,d.y));
          col = mix(col, mix(${glslVec3(SKY_DAY.warmWedge)}, ${glslVec3(SKY_DAWN.warmWedge)}, uDawn), warm * .55 * (1.0 - .45 * uDawn));
          float cool = pow(max(-az, 0.0), 2.0) * (1.0 - smoothstep(0.0,.18,d.y));
          col = mix(col, mix(${glslVec3(SKY_DAY.coolSide)}, ${glslVec3(SKY_DAWN.coolSide)}, uDawn), cool * .35);
          // Suspended-dust haze hugging the horizon (thicker toward
          // the sun) so the tree line sits IN air, and faint
          // stretched cirrus above ~7 degrees, warm-lit sun-side.
          float haze = exp(-max(d.y, 0.0) * 14.0);
          col = mix(col, mix(${glslVec3(SKY_DAY.haze)}, ${glslVec3(SKY_DAWN.haze)}, uDawn), haze * (.18 + .26 * max(az, 0.0)));
          float cir = sin(d.x * 9.0 + d.y * 46.0 + sin(d.z * 7.0) * 2.4)
                    * sin(d.z * 5.0 - d.y * 30.0 + sin(d.x * 6.0) * 1.8);
          float cirMask = smoothstep(.10, .30, d.y) * (1.0 - smoothstep(.45, .85, d.y));
          vec3 cirCol = mix(${glslVec3(SKY_DAY.cirrus)}, ${glslVec3(SKY_DAY.warmWedge)}, max(az, 0.0) * .45);
          col = mix(col, cirCol, smoothstep(.55, .95, cir) * cirMask * .12);
          // Forward scattering: broad warm aureole + tight core so
          // looking west reads as looking toward a low sun. Dawn
          // fog damps it (sun behind dhundh, not a clear disc).
          float s = max(dot(d, sunDir), 0.0);
          float glow = pow(s, 4.0) * .10 + pow(s, 24.0) * .22
                     + pow(s, 180.0) * .35 + pow(s, 800.0) * .55;
          col += mix(${glslVec3(SKY_DAY.sunGlow)}, ${glslVec3(SKY_DAWN.sunGlow)}, uDawn)
               * glow * (1.0 - .55 * uDawn);
          // 1/255 hash dither: the big smooth gradient must not band.
          float dith = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898,78.233))) * 43758.5453);
          col += (dith - .5) / 255.0;
          gl_FragColor = vec4(min(col, vec3(.98)), 1.0);
        }`,
    }));
  sky.name = 'sky'; sky.renderOrder = -1; sky.frustumCulled = false;
  sky.onBeforeRender = (_r, _s, camera) => { sky.position.copy(camera.position); }; // Million W18 dome follows camera, no parallax seam
  scene.add(sky);

  // Ground: segmented plane, large-scale vertex tint blends green hollows,
  // parched straw and bare earth so the tiled map never reads as one flat
  // neon sheet. Same single draw as before.
  // 84 segs (+3.7k tris vs 72) so the ~20 m mid-scale tint below has
  // vertices to live on; large-scale dry/earth zones stay as before.
  const groundGeo = vertexTint(new THREE.PlaneGeometry(560, 560, 112, 112) /* B36 5m nodes = terrain grid */, (x, y) => {
    const dry = smooth(.30, .70, fbm(x * .011 + 3.1, y * .011 + 1.7) * .72
      + fbm(x * .045 + 11.2, y * .045 + 6.4) * .28);
    const earth = smooth(.56, .8, fbm(x * .03 + 9.4, y * .03 + 4.2) * .7
      + fbm(x * .07 + 1.9, y * .07 + 12.6) * .3);
    const bright = (.78 + .38 * fbm(x * .055 + 5.5, y * .055 + 8.8))
      * (.90 + .20 * fbm(x * .13 + 2.6, y * .13 + 9.9)); // ~18 m + ~7 m scrub patchiness
    // Mid-distance patchwork (~25-45 m): alternating straw / green /
    // earth swathes so the plain breaks up at driving distance instead
    // of averaging to one sheet between the road and the horizon.
    const patch = fbm(x * .024 + 14.6, y * .024 + 2.9);
    const patch2 = fbm(x * .042 + 6.8, y * .042 + 15.4);
    let t = mix3([.68, .90, .56], [1.14, 1.00, .66], dry);   // green -> straw
    t = mix3(t, [1.16, 1.02, .64], smooth(.58, .82, patch) * .55);       // parched swathe
    t = mix3(t, [.58, .92, .50], smooth(.60, .84, patch2) * .5);         // green hollow swathe
    t = mix3(t, [.98, .79, .54], earth * .7);                // -> bare earth
    return [t[0] * bright, t[1] * bright, t[2] * bright];
  });
  { // B36: displace ground vertices by groundHeight (plane local z -> world y;
    // world z = -plane y after rotation.x=-PI/2). Mesh = physics macro surface.
    const pa = groundGeo.attributes.position;
    for (let i = 0; i < pa.count; i++)
      pa.setZ(i, groundHeight(pa.getX(i), -pa.getY(i)));
    pa.needsUpdate = true; groundGeo.computeVertexNormals();
  }
  const gTex = grassTex(); gTex.anisotropy = 8; // grazing-angle tuft detail by the road
  groundGeo.rotateX(-Math.PI / 2);
  // Drive32 v08 outer apron: coarse 1200 m sheet under the 560 m
  // inner ground (+1 draw, 4.6k tris) so the 225 m ring450 bounds
  // never face a ground edge: rim is 375 m past the bounds, beyond
  // fog far 360 from every playable point. Displaced by the same
  // groundHeight (clamped at the 340 m terrain grid), sunk 9 cm so
  // the inner sheet always wins the overlap; rim fades to -0.4 m.
  { // Drive46 w02: 24 segs (was 48, -3,456 tris): the apron only
    // shows past the 280 m inner edge, ~67% fogged there; merged
    // into the ground mesh below (same material, -1 draw).
    const apronGeo = vertexTint(new THREE.PlaneGeometry(1200, 1200, 24, 24), (x, y) => {
      const dry = smooth(.30, .70, fbm(x * .011 + 3.1, y * .011 + 1.7));
      const t = mix3([.68, .90, .56], [1.14, 1.00, .66], dry);
      return [t[0], t[1], t[2]];
    });
    const pa = apronGeo.attributes.position;
    for (let i = 0; i < pa.count; i++) {
      const x = pa.getX(i), z = -pa.getY(i);
      const cx = Math.max(-335, Math.min(335, x)), cz = Math.max(-335, Math.min(335, z));
      const rim = smooth(340, 600, Math.max(Math.abs(x), Math.abs(z)));
      pa.setZ(i, groundHeight(cx, cz) * (1 - rim) - .09 - .31 * rim);
    }
    pa.needsUpdate = true; apronGeo.computeVertexNormals();
    apronGeo.rotateX(-Math.PI / 2);
    const groundMat = new THREE.MeshStandardMaterial({ map: gTex, bumpMap: gTex, bumpScale: .12, roughness: 1, vertexColors: true }); // h14 relief
    // Drive53 w06: inner sheet (25,088 tris, one mesh submitted in
    // full from every viewpoint) chunked by triangle centroid —
    // centre 280x280 m as one chunk (always in frame from the
    // playable rect) + 140 m outer cells frustum-culled per pass.
    // Exact triangle partition, shared attributes/material, image
    // unchanged, no pop (sphere test is conservative). Census
    // (buildWorld, main+shadow): spawn ground submitted
    // 26,240 -> 15,264 tris / 1 -> 6 draws. The apron
    // rides the centre chunk (its sphere already spans the map, so
    // it submitted every frame anyway; merging it there is -1 draw
    // vs a separate apron mesh at zero tri cost). Centre verts are
    // sliced/remapped before the merge so the shared 12.8k-vertex
    // pool is not duplicated into resident VRAM.
    const chunks = chunkGeometry(groundGeo, (cx, _cy, cz) =>
      Math.abs(cx) <= 140 && Math.abs(cz) <= 140 ? 0
        : 1 + Math.min(3, Math.max(0, Math.floor((cx + 280) / 140)))
          + 4 * Math.min(3, Math.max(0, Math.floor((cz + 280) / 140))));
    chunks.forEach((chunk, ci) => {
      let geo = chunk;
      if (ci === 0) { // centre chunk (key 0 sorts first) + apron
        const remap = new Map<number, number>();
        const idx: number[] = [];
        for (let i = 0; i < chunk.index!.count; i++) {
          const v = chunk.index!.getX(i);
          let n = remap.get(v);
          if (n === undefined) { n = remap.size; remap.set(v, n); }
          idx.push(n);
        }
        const sliced = new THREE.BufferGeometry();
        for (const name of Object.keys(chunk.attributes)) {
          const a = chunk.attributes[name], data: number[] = [];
          for (const v of remap.keys())
            for (let k = 0; k < a.itemSize; k++) data.push(a.array[v * a.itemSize + k]);
          sliced.setAttribute(name, new THREE.Float32BufferAttribute(data, a.itemSize));
        }
        sliced.setIndex(idx);
        geo = mergeGeometries([sliced, apronGeo])!;
        geo.computeBoundingSphere();
      }
      const ground = new THREE.Mesh(geo, groundMat);
      ground.name = ci === 0 ? 'ground-centre' : `ground-outer-${ci}`;
      ground.receiveShadow = true; scene.add(ground);
    }); }

  // Distant tree line (1 draw, ~102 tris/tree, fewer of them): ONE
  // instanced unit tree — short thick tapered trunk, three branch hints
  // reaching into five displaced canopy lobes (three icosa + two cheap
  // octa hanging lobes front/back) whose undersides sag at different
  // heights. The old three flat-bottomed lobes sat at 0.44-0.94 of tree
  // height on a long bare trunk and read as lollipop discs in stills;
  // now the canopy spans ~0.32-0.94, is ~1.3x wider than the instance
  // width, and no two lobe bottoms share a line. Placement is
  // cluster-noise gated (shared by both rows, so gaps line up and sky
  // shows through) with bigger groves/gaps and a lower keep rate —
  // wider crowns fill the groves, emptier arcs stay empty. Outer row is
  // paler/desaturated sage; fog adds the rest of the aerial perspective.
  // Vertex colour carries trunk-vs-canopy, instance colour the haze tone
  // (three multiplies both). Outside the shadow frustum: cast/receive off.
  {
    const parts: THREE.BufferGeometry[] = [];
    const paint = (geo: THREE.BufferGeometry, tint: RGB, shade: (y: number) => number) => {
      const p = geo.getAttribute('position'), col: number[] = [];
      for (let i = 0; i < p.count; i++) {
        const s = shade(p.getY(i));
        col.push(tint[0] * s, tint[1] * s, tint[2] * s);
      }
      geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      parts.push(geo.index ? geo.toNonIndexed() : geo);
    };
    const bark: RGB = [.50, .42, .36];
    const trunk = new THREE.CylinderGeometry(.027, .048, .37, 4, 1, true);
    trunk.translate(0, .185, 0); paint(trunk, bark, () => .8);
    // Branch hints splayed toward the side/front lobes (3-seg, cheap).
    for (const [rx, rz] of [[0, -.72], [0, .64], [.58, -.18]] as const) {
      const br = new THREE.CylinderGeometry(.011, .023, .35, 3, 1, true);
      br.translate(0, .175, 0); br.rotateX(rx); br.rotateZ(rz); br.translate(0, .30, 0);
      paint(br, bark, () => .85);
    }
    const lobe = (cx: number, cy: number, cz: number, r: number,
      sx: number, sy: number, sz: number, tint: RGB, droop: number, octa = false) => {
      const geo = octa ? new THREE.OctahedronGeometry(r, 0) : new THREE.IcosahedronGeometry(r, 0);
      const p = geo.getAttribute('position'), v = new THREE.Vector3();
      const shadeY: number[] = [];
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i);
        const d = v.clone().normalize();
        const n = 1 + .23 * Math.sin(d.x * 5.1 + d.y * 3.3 + cx * 9)
          + .16 * Math.sin(d.y * 6.7 - d.z * 4.2) + .11 * Math.sin(d.z * 8.3 + d.x * 2.9);
        v.multiplyScalar(n);
        // Sagging, uneven underside (per-lobe droop + sideways sag) —
        // never the shared flat disc bottom that made lollipops.
        if (v.y < 0) v.y *= droop + .14 * Math.sin(d.x * 4.1 + cz * 7);
        shadeY.push(clamp01(v.y / r * .5 + .5));
        p.setXYZ(i, v.x, v.y, v.z);
      }
      geo.scale(sx, sy, sz); geo.translate(cx, cy, cz);
      geo.computeVertexNormals();
      const col: number[] = [];
      for (const t of shadeY) { const s = .46 + .5 * t; col.push(tint[0] * s, tint[1] * s, tint[2] * s); }
      geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      parts.push(geo); // polyhedron geometry is already non-indexed
    };
    lobe(0, .63, 0, .33, 1.42, .95, 1.12, [.96, 1.02, .90], .60);
    // Drive63 lane14: side lobes icosa(20) -> octa(8): 102 -> 78
    // tris/tree. Ring sits 252-302 m out, 65-80% fogged; displaced
    // octa silhouette already carries the front/back lobes.
    lobe(-.35, .50, .04, .24, 1.28, .92, 1.05, [.84, .92, .80], .74, true);
    lobe(.36, .54, -.05, .23, 1.22, .90, 1.08, [1.02, 1.04, .92], .68, true);
    lobe(.10, .44, .27, .17, 1.25, .85, 1.10, [.90, .97, .84], .82, true);
    lobe(-.17, .47, -.25, .16, 1.20, .85, 1.05, [.80, .89, .78], .80, true);
    // Merge parts into one geometry (position/normal/color concat).
    const pos: number[] = [], nor: number[] = [], colA: number[] = [];
    for (const g of parts) {
      pos.push(...g.getAttribute('position').array);
      nor.push(...g.getAttribute('normal').array);
      colA.push(...g.getAttribute('color').array);
    }
    const treeGeo = new THREE.BufferGeometry();
    treeGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    treeGeo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    treeGeo.setAttribute('color', new THREE.Float32BufferAttribute(colA, 3));

    type Spot = { x: number; z: number; h: number; w: number; outer: boolean; fill?: boolean };
    const spots: Spot[] = [];
    const gapAt = (a: number) => fbm(Math.cos(a) * 1.55 + 7.3, Math.sin(a) * 1.55 + 2.6);
    for (const outer of [false, true]) {
      const slots = outer ? 140 : 170;
      for (let i = 0; i < slots; i++) {
        const a = (i + .15 + rand() * .7) / slots * Math.PI * 2;
        // Cluster gate: dense groves where gap noise is low, real sky
        // gaps where it is high (same function both rows). Lower
        // frequency = longer groves and longer empty arcs; lower keep
        // rate pays for the two extra lobes per tree (wider crowns
        // still fill the groves).
        const keep = .04 + .96 * smooth(.82, .46, gapAt(a));
        if (rand() > keep) continue;
        // v08: circular rows outside the 225 m square bounds (was
        // 198/158 ellipse, inside ring450 = drive-through trees).
        const rx = (outer ? 286 : 252) + rand() * (outer ? 16 : 14);
        const rz = (outer ? 286 : 252) + rand() * (outer ? 16 : 12);
        let h = (outer ? 11 : 9.5) + Math.pow(rand(), 1.5) * (outer ? 7 : 6); // +~18% for the extra 54 m
        if (rand() < .08) h += 2.5; // occasional tall peepal
        if (!outer && Math.abs(Math.cos(a) * rz) < 10) continue; // canal corridor gap
        spots.push({ x: Math.sin(a) * rx, z: Math.cos(a) * rz, h,
          w: h * (.74 + rand() * .38), outer });
      }
    }
    // Hour-11 fill pass: the cluster gate above left whole azimuth arcs
    // bare (empty horizon at frame edges) and lone survivors there read
    // as flat discs. Walk 96 azimuth bins; where the gap noise says
    // "empty arc", plant one tree — a pair of overlapping crowns in the
    // emptiest bins, so the silhouette is a lumpy merged mass, never a
    // single disc — at mid/far radius, paler with distance. Shapes are
    // deliberately mixed (squat-wide, tall-narrow, normal) with wider
    // squash/stretch in the instance loop below. Hash-placed only: no
    // rand() consumed, so every downstream placement is unchanged.
    // Gap noise runs high (median ~.70, keep-rate there only ~.3), so
    // the fill threshold sits at .68: 59 extra instances x 102 tris
    // ~= +6.0k tris, same 1 draw.
    for (let bin = 0; bin < 96; bin++) {
      const a = (bin + hash2(bin, 21.3)) / 96 * Math.PI * 2;
      const gap = gapAt(a);
      if (gap < .68 || hash2(bin, 4.4) < .16) continue; // groves full; keep a few sky gaps
      const pair = gap > .78;
      for (let k = 0; k < (pair ? 2 : 1); k++) {
        const aa = a + (k ? (hash2(bin, 6.1) - .5) * .05 : 0);
        const far = k === 1 || hash2(bin + k * 131, 8.8) > .5;
        const rx = (far ? 288 : 256) + hash2(bin + k * 57, 11.2) * 16; // v08 ring450 horizon
        const rz = (far ? 288 : 256) + hash2(bin + k * 57, 12.6) * 16;
        const roll = hash2(bin + k * 71, 14.9);
        const h = roll < .3 ? 6.5 + hash2(bin + k, 15.3) * 2.8        // squat wide crown
          : roll > .78 ? 13 + hash2(bin + k, 16.7) * 4.5              // tall narrow peepal
          : 8.5 + hash2(bin + k, 17.9) * 5;                           // normal
        const w = h * (roll < .3 ? 1.02 + hash2(bin + k, 18.4) * .38
          : roll > .78 ? .5 + hash2(bin + k, 19.1) * .24
          : .7 + hash2(bin + k, 19.8) * .42);
        spots.push({ x: Math.sin(aa) * rx, z: Math.cos(aa) * rz, h, w, outer: far, fill: true });
      }
    }
    const line = new THREE.InstancedMesh(treeGeo,
      new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true, vertexColors: true }),
      spots.length);
    const dummy = new THREE.Object3D(), col = new THREE.Color();
    const haze = new THREE.Color(0x93ac7e); // h15: green haze, not grey-sage
    const innerTones = [0x4e6844, 0x58744a, 0x405a3c, 0x637a44, 0x516a4a]; // h15: deeper/saturated, survives fog as green
    const outerTones = [0x4c6448, 0x56704e, 0x445c42, 0x5e7450, 0x4f684c]; // h15: was pale sage -> grey discs after ~70% beige fog
    spots.forEach((s, i) => {
      // Fill trees draw from hash2, not rand(), so appending them does
      // not shift any downstream placement; original spots keep the
      // exact rand() sequence (and transforms) they had before.
      const rr = (sd: number) => s.fill ? hash2(i, sd) : rand();
      dummy.position.set(s.x, terrainHeight(s.x, s.z) - .15, s.z); // v08: macro terrain at ring radius
      // Fill trees lean more and squash/stretch far wider per axis, so
      // no two horizon crowns share a disc silhouette.
      const lean = s.fill ? .17 : .07;
      dummy.rotation.set((rr(31.1) - .5) * lean, rr(32.7) * Math.PI * 2, (rr(33.9) - .5) * lean);
      dummy.scale.set(
        s.w * (s.fill ? .76 + hash2(i, 34.3) * .58 : .86 + hash2(i, 3.7) * .36),
        s.h * (s.fill ? .76 + hash2(i, 35.9) * .52 : .9 + hash2(i, 8.1) * .2),
        s.w * (s.fill ? .7 + rr(36.1) * .58 : .8 + rr(36.1) * .3));
      dummy.updateMatrix(); line.setMatrixAt(i, dummy.matrix);
      const tones = s.outer ? outerTones : innerTones;
      col.setHex(tones[(rr(37.3) * tones.length) | 0])
        .offsetHSL((rr(38.9) - .5) * .02, (rr(39.7) - .5) * .03, (rr(40.3) - .5) * .045)
        .multiplyScalar(s.fill ? .60 + hash2(i, 41.1) * .34 : .8 + hash2(i, 5.3) * .38);
      // Fill trees are mostly far singles/pairs: haze-wash them harder
      // so they sit behind the grove line instead of popping as discs.
      if (s.fill) col.lerp(haze, .05 + hash2(i, 42.7) * .11); // h15: fog does the hazing now
      else if (hash2(i, 9.9) > .8) col.lerp(haze, .12); // occasional haze-washed crown
      line.setColorAt(i, col);
    });
    line.instanceMatrix.needsUpdate = true;
    if (line.instanceColor) line.instanceColor.needsUpdate = true;
    line.name = 'trees-horizon'; line.frustumCulled = false;
    scene.add(line);
    registerCompactable(line,
      spots.map(sp => new THREE.Vector3(sp.x, sp.h * .45, sp.z)),
      spots.map(sp => Math.max(sp.w, sp.h) * .8));
  }

  // Fields: muted crop palette, feathered alpha edges, per-vertex tint
  // variation, and a shared earthen bund ridge (one merged mesh, +1 draw)
  // sitting over each boundary like a real Haryana field bund.
  // Geometry + crop state from height.ts FIELD_RECTS/CROP_STATES
  // (B37: surfaceAt, furrow height, tint and plants share one state;
  // no parallel palette here to drift). Sarson yellow-green, stubble
  // pale straw, sown dark seedbed with green rows, ploughed brown,
  // flooded blue-green water — readable as states at 30 m.
  const fields = FIELD_RECTS.map((f) =>
    [f.x, f.z, f.w, f.d, f.r, CROP_STATES[f.state].tint[0],
     CROP_STATES[f.state].tint[1]] as
    [number, number, number, number, number, string, string]);
  const alphaMap = fieldAlphaTex();
  const bundPos: number[] = [], bundUv: number[] = [], bundCol: number[] = [], bundIdx: number[] = [];
  // Drive46 w02: inner small field planes merge by crop state
  // below (shared texture, repeat baked into UVs, world-baked
  // geometry); ring fields keep per-field frustum culling; the
  // two w>=90 fields chunk into 3 strips so a whole field behind
  // the camera frustum-culls (spawn-south: field-7 plane+bunds
  // were 11,840 tris submitted from behind the camera through
  // one huge bounding sphere).
  const smallFieldGeos = new Map<string, THREE.BufferGeometry[]>();
  const smallFieldMats = new Map<string, THREE.MeshStandardMaterial>();
  const bundRanges: [number, number][] = []; // Drive30 w02 per-field index ranges
  for (const [fi, [x, z, w, d, r, base, row]] of fields.entries()) {
    const bundStart = bundIdx.length;
    const rect = FIELD_RECTS[fi], crop = rect.state;
    const cos = Math.cos(r), sin = Math.sin(r);
    // Local (lx,ly) -> world, height = micro profile + macro terrain
    // + farm swell, canal/johad carve applied (Drive32 w14
    // fieldVertexY — exactly heightAt's composition, visual=physics;
    // far-field ridges/bunds now dip into the canal cut instead of
    // bridging it at y~.15).
    const toWorld = (lx: number, ly: number, h: number): [number, number, number] => {
      const wx = x + lx * cos - ly * sin, wz = z - (lx * sin + ly * cos);
      return [wx, fieldVertexY(rect, lx, ly, h), wz];
    };
    // Drive32 w14: ~3 m vertices (was 12x9 = up to 8 m) so the trough
    // plane actually samples fieldSwell + the canal dip it now rides.
    const geo = vertexTint(new THREE.PlaneGeometry(w, d,
      Math.ceil(w / 3), Math.ceil(d / 3)), (lx, ly) => {
      // Two-scale patchwork: broad dry/green zones plus ~8 m variation,
      // with a hue swing (straw-yellow dry patches, deeper green wet
      // ones) so fields stop reading as one flat tinted sheet.
      const n = fbm((x + lx) * .035 + 2.2, (z + ly) * .035 + 6.1);
      const m = fbm((x + lx) * .11 + 7.7, (z + ly) * .11 + 3.3);
      const b = .68 + .42 * n + .22 * m;
      const dry = smooth(.55, .8, n * .7 + m * .3);
      let t = mix3([.88, 1.02, .82], [1.16, 1.04, .70], dry);
      // Margin fade: outer ~15% sinks toward dull grass-earth so the
      // alpha feather lands on a colour already close to the ground.
      const edgeD = Math.min(w / 2 - Math.abs(lx), d / 2 - Math.abs(ly));
      t = mix3([.72, .78, .55], t, smooth(0, 3.2, edgeD));
      return [b * t[0], b * t[1], b * t[2]];
    });
    { // Trough plane rides terrain + swell + canal dip (fieldVertexY,
      // mesh position.y already carries FIELD_TROUGH_Y) instead of
      // floating/sinking against heightAt.
      const pa = geo.attributes.position;
      for (let vi = 0; vi < pa.count; vi++)
        pa.setZ(vi, fieldVertexY(rect, pa.getX(vi), pa.getY(vi),
          FIELD_TROUGH_Y) - FIELD_TROUGH_Y);
      geo.computeVertexNormals();
    }
    const fieldMat = (tex: THREE.Texture) => new THREE.MeshStandardMaterial({
      map: tex, bumpMap: tex,
      bumpScale: crop === 'flooded' ? .04 : .18, // flooded = water sheen
      alphaMap, transparent: true, depthWrite: false,
      roughness: crop === 'flooded' ? .3 : 1,
      vertexColors: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    });
    // Drive63 lane14: ALL field planes merge by crop state (was:
    // w>=90 / ring fields one mesh each, 4 extra draws at spawn,
    // every one submitted there anyway). UV repeat baked per field
    // like the small fields; same texture/material/triangles. Cost:
    // a merged pool's sphere spans the map, so off-frame fields in
    // the pool submit (~+4.6k tris worst heading) — draws bind
    // harder than tris after the lane14 tri cuts.
    {
      if (!smallFieldMats.has(crop)) {
        const tex = fieldTex(base, row,
          crop === 'sarson' ? 'sarson' : crop === 'stubble' ? 'wheat' : '');
        smallFieldMats.set(crop, fieldMat(tex));
      }
      const [rx, ry] = fieldRepeat(rect), uvA = geo.attributes.uv;
      for (let vi = 0; vi < uvA.count; vi++)
        uvA.setXY(vi, uvA.getX(vi) * rx, uvA.getY(vi) * ry);
      geo.applyMatrix4(new THREE.Matrix4().compose(
        new THREE.Vector3(x, FIELD_TROUGH_Y, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, r)),
        new THREE.Vector3(1, 1, 1)));
      const list = smallFieldGeos.get(crop) ?? [];
      list.push(geo); smallFieldGeos.set(crop, list);
    }

    // Bund strip around this field (toWorld above is the field-mesh
    // transform + fieldVertexY, shared with the ridge strips).
    const corners: [number, number][] = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];
    for (let e = 0; e < 4; e++) {
      const [ax, ay] = corners[e], [bx, by] = corners[(e + 1) % 4];
      const ex = bx - ax, ey = by - ay, len = Math.hypot(ex, ey);
      let ix = -ey / len, iy = ex / len; // edge normal; flip to point inward
      if (ix * -(ax + bx) / 2 + iy * -(ay + by) / 2 < 0) { ix = -ix; iy = -iy; }
      const baseIdx = bundPos.length / 3, steps = Math.max(2, Math.round(len / 3));
      // B37: heights are BUND_PROFILE verbatim (crest .34 m, the height
      // heightAt returns) — no wobble/hK on geometry, tint still
      // breathes so it reads hand-built, not extruded. At an authored
      // track gap the crest feathers down by bundGapK per vertex
      // (same factor as physics): ribbon never buried, no wall.
      const tints: RGB[] = [[.60, .66, .48], [.72, .72, .52],
        [.86, .90, .62], [.70, .70, .52], [.64, .68, .50]];
      for (let sIdx = 0; sIdx <= steps; sIdx++) {
        const t = sIdx / steps, px = ax + ex * t, py = ay + ey * t;
        const tK = .84 + .32 * fbm(px * .3 + x, py * .3 + z + 8);
        const [gx, , gz] = toWorld(px, py, 0);
        const gapK = bundGapK(gx, gz);
        BUND_PROFILE.forEach(([off, h], ri) => {
          bundPos.push(...toWorld(px + ix * off, py + iy * off,
            FIELD_TROUGH_Y + (h - FIELD_TROUGH_Y) * gapK));
          bundUv.push(t * len / 2.5, off + .85);
          const tint = tints[ri];
          bundCol.push(tint[0] * tK, tint[1] * tK, tint[2] * tK);
        });
        if (sIdx < steps) for (let j = 0; j < 4; j++) {
          const k = baseIdx + sIdx * 5 + j;
          bundIdx.push(k, k + 5, k + 1, k + 1, k + 5, k + 6);
        }
      }
    }
    // B37 furrow ridges (same merged bund draw): 5-column strips on
    // the exact ridge phase heightAt bumps (fieldRidgeOffsets), crest
    // = trough + CROP_STATES[crop].furrowH (12-18 cm; flooded 2 cm),
    // column heights [0,.55,1,.55,0] = furrowProfile's knots, end
    // taper = fieldEndFade — the tyre rides the rows it sees.
    // Length knots at fieldEndFade's kink (+-55% of half-depth) so
    // linear strip interpolation = physics fade between knots.
    // ~600 rows x 3 segs x 8 tris ~= 14.4k tris (was 4.8k), +0 draws.
    const baseRgb: RGB = [parseInt(base.slice(1, 3), 16) / 255,
      parseInt(base.slice(3, 5), 16) / 255, parseInt(base.slice(5, 7), 16) / 255];
    const halfStrip = furrowHalfStrip(rect), furrowH = CROP_STATES[crop].furrowH;
    const colsR: [number, number, number][] = [ // [offset/halfStrip, heightK, tintK]
      [-1, 0, .72], [-.5, .55, 1.0], [0, 1, 1.22], [.5, .55, 1.0], [1, 0, .8],
    ];
    const endLy = d / 2 - .5;
    // Drive32 w14 knots: every ~6 m (was 4 knots total — up to 20 m
    // chords straight-lining over swell/terrain/canal while physics
    // sampled continuously), plus fieldEndFade's kink, plus canal-
    // crossing knots per ridge so the strip dips through the carve
    // profile instead of bridging it. +~15k tris across all fields,
    // frustum-culled per field, +0 draws.
    const baseKnots: number[] = [-endLy];
    for (let ly = -endLy + 6; ly < endLy - 1; ly += 6) baseKnots.push(ly);
    baseKnots.push(-.55 * endLy, .55 * endLy, endLy);
    for (const lx of fieldRidgeOffsets(rect)) {
      const knots = [...baseKnots];
      { // canal centreline crossing of this ridge (bisection on canalOff)
        const offAt = (ly: number) => canalOff(
          x + lx * cos - ly * sin, z - (lx * sin + ly * cos));
        let lo = -endLy, hi = endLy;
        if (offAt(lo) * offAt(hi) < 0) {
          for (let it = 0; it < 14; it++) {
            const mid = (lo + hi) / 2;
            if (offAt(lo) * offAt(mid) <= 0) hi = mid; else lo = mid;
          }
          const lyC = (lo + hi) / 2;
          for (const o of [-6, -3.5, 0, 3.5, 6])
            if (Math.abs(lyC + o) < endLy) knots.push(lyC + o);
        }
      }
      knots.sort((a, b) => a - b);
      const lyKnots = knots.filter((v, i) => i === 0 || v - knots[i - 1] > .4);
      const start = bundPos.length / 3, segs = lyKnots.length - 1;
      for (let si = 0; si <= segs; si++) {
        const ly = lyKnots[si];
        const endFade = fieldEndFade(rect, ly);
        const wobK = .9 + .2 * fbm(lx * .8 + x, ly * .14 + z);
        for (const [offK, hK2, tk] of colsR) {
          // Per-column edge fade = heightAt's smooth01(0,.6,edge)
          // (was end-only: side-margin crests drew full height while
          // physics faded them, tyres sank ~2 cm through the margin
          // ridges; swell now also needs the column's own lx).
          const edgeK = smooth(0, .6, Math.min(
            w / 2 - Math.abs(lx + offK * halfStrip), d / 2 - Math.abs(ly)));
          const endK = endFade * edgeK;
          bundPos.push(...toWorld(lx + offK * halfStrip, ly,
            FIELD_TROUGH_Y + furrowH * hK2 * endK));
          bundUv.push(ly / 2.5, (lx + offK * halfStrip) / 2.5);
          const k = tk * wobK * (.55 + .45 * endK);
          bundCol.push(baseRgb[0] * k * 1.5, baseRgb[1] * k * 1.5, baseRgb[2] * k * 1.5);
        }
        if (si < segs) for (let j = 0; j < 4; j++) {
          const k2 = start + si * 5 + j;
          bundIdx.push(k2, k2 + 5, k2 + 1, k2 + 1, k2 + 5, k2 + 6);
        }
      }
    }
    bundRanges.push([bundStart, bundIdx.length]);
  }
  // Drive30 w02: bunds+furrows were ONE 23.4k-tri mesh with a whole-map
  // bounding sphere, submitted in full wherever the camera looked. Now
  // one mesh per field, each with its own index range + bounding
  // sphere: frustum culling drops the fields behind the camera
  // (~-18k tris at Dakghar for +0-2 draws).
  // Drive33 VRAM: each field now gets its OWN sliced vertex set
  // (remapped from the shared pool, values bit-identical, normals
  // still computed once on the full index first). Total attribute
  // bytes are unchanged, but per-field vertex counts (<6.6k) fit a
  // Uint16 index instead of Uint32 over the 102.5k-vertex pool:
  // -0.78MB real VRAM, zero visual change. (The old shared-attribute
  // form also made the VRAM census overcount 16x; vram.ts now dedupes
  // by attribute identity either way.)
  for (const [crop, geos] of smallFieldGeos) {
    const f = new THREE.Mesh(mergeGeometries(geos)!,
      smallFieldMats.get(crop)!);
    f.name = 'crops-field-merged-' + crop; f.renderOrder = 1;
    f.receiveShadow = true; scene.add(f);
  }
  const bundNor = (() => { // normals once, on the full index
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(bundPos, 3));
    g.setIndex(bundIdx);
    g.computeVertexNormals();
    return g.getAttribute('normal').array as Float32Array; })();
  const bundTex = dirtTex();
  const bundMat = new THREE.MeshStandardMaterial({
    map: bundTex, bumpMap: bundTex, bumpScale: .1, roughness: 1, vertexColors: true });
  fields.forEach(([x, z, w, d], fi) => {
    const [i0, i1] = bundRanges[fi];
    if (i1 <= i0) return;
    const remap = new Map<number, number>();
    const pos: number[] = [], uv: number[] = [], col: number[] = [],
      nor: number[] = [], idx: number[] = [];
    for (let i = i0; i < i1; i++) {
      const v = bundIdx[i];
      let n = remap.get(v);
      if (n === undefined) {
        n = remap.size; remap.set(v, n);
        pos.push(bundPos[v * 3], bundPos[v * 3 + 1], bundPos[v * 3 + 2]);
        uv.push(bundUv[v * 2], bundUv[v * 2 + 1]);
        col.push(bundCol[v * 3], bundCol[v * 3 + 1], bundCol[v * 3 + 2]);
        nor.push(bundNor[v * 3], bundNor[v * 3 + 1], bundNor[v * 3 + 2]);
      }
      idx.push(n);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setIndex(idx); // Uint16 while per-field verts < 65536
    // Drive46 w02: w>=90 fields chunk into 3 strips along local x
    // (centroid world -> local lx via the inverse field rotation),
    // each with its own sphere + distance cull.
    // Drive53 w06: inner small fields un-merged from the Drive46
    // west/east pairs (0+2, 1+3) back to per-field meshes. The pair
    // sphere submitted both fields whenever either was in frame and
    // distance-culled as one; per-field spheres + distance culls
    // drop the off-frame/far field. Census (buildWorld,
    // main+shadow): spawn -3,728 tris / +1 draw, bridge-east the
    // west pair distance-culls outright. Same triangles either way.
    const cosF = Math.cos(FIELD_RECTS[fi].r), sinF = Math.sin(FIELD_RECTS[fi].r);
    const chunks = w >= 90
      ? chunkGeometry(geo, (cx, _cy, cz) => {
          const lx = (cx - x) * cosF - (cz - z) * sinF;
          return lx < -w / 6 ? 0 : lx < w / 6 ? 1 : 2;
        })
      : [geo];
    for (const chunk of chunks) {
      if (w < 90) chunk.boundingSphere = new THREE.Sphere(
        new THREE.Vector3(x, 0, z), Math.hypot(w, d) / 2 + 2);
      const bunds = new THREE.Mesh(chunk, bundMat);
      bunds.name = 'crops-bunds-furrows-' + fi;
      bunds.receiveShadow = true; scene.add(bunds);
      bunds.visible = false; // updateWorldInstances owns it (hysteresis from far)
      distanceCullables.push({ mesh: bunds,
        centre: chunk.boundingSphere!.center,
        radius: chunk.boundingSphere!.radius,
        box: distCullBox(bunds), on: false });
    }
  });

  // Sarson + wheat plants (Drive25 W22, in-file: no new module allowed):
  // 3-quad cross-fan alpha plants on ridge crests, hash-placed (no rand()),
  // chunked per ~24 m tile for frustum + distance culling (Drive27 W05),
  // Drive63 lane11: wind gust + actor/wake parting in cropSway.ts.
  {
    const cropTex = (sarson: boolean) => {
      const cv = document.createElement('canvas'); cv.width = cv.height = 256;
      const c = cv.getContext('2d')!;
      let fs = sarson ? 424243 : 515151;
      const fr = () => (fs = (fs * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
      c.lineCap = 'round';
      for (let i = 0; i < 7; i++) {
        const tx = 128 + (i - 3) * 26 + (fr() - .5) * 14;
        c.strokeStyle = sarson ? CROP_PALETTE.sarsonStem : CROP_PALETTE.wheatStem; c.lineWidth = 3;
        c.beginPath(); c.moveTo(128, 256);
        c.quadraticCurveTo(128 + (tx - 128) * .4, 170, tx, sarson ? 120 : 90); c.stroke();
        if (!sarson) { c.strokeStyle = CROP_PALETTE.wheatHead; c.lineWidth = 5;
          c.beginPath(); c.moveTo(tx, 95); c.lineTo(tx + (fr() - .5) * 8, 30 + fr() * 30); c.stroke(); }
      }
      if (sarson) for (let i = 0; i < 240; i++) {
        const y = 8 + Math.pow(fr(), 1.4) * 130;
        c.fillStyle = CROP_PALETTE.flowers[(fr() * 3) | 0];
        c.globalAlpha = .75 + fr() * .25;
        c.beginPath(); c.arc(128 + (fr() - .5) * (250 - y), y, 3 + fr() * 4.5, 0, 7); c.fill();
      }
      for (let i = 0; i < 60; i++) { c.fillStyle = CROP_PALETTE.leaf; c.globalAlpha = .8;
        c.beginPath(); c.arc(40 + fr() * 176, 140 + fr() * 110, 3 + fr() * 5, 0, 7); c.fill(); }
      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; return tex;
    };
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    for (let q = 0; q < 3; q++) {
      const a = q * Math.PI / 3, dx = Math.cos(a) * .19, dz = Math.sin(a) * .19, b = pos.length / 3;
      pos.push(-dx, 0, -dz, dx, 0, dz, dx * .55, 1, dz * .55, -dx * .55, 1, -dz * .55);
      uv.push(0, 0, 1, 0, 1, 1, 0, 1); idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    const plantGeo = new THREE.BufferGeometry();
    plantGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    plantGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    plantGeo.setIndex(idx); plantGeo.computeVertexNormals();
    const plantMat = (sarson: boolean, amp: number) => {
      // Drive68: rusty-theme fodder response (env .08 vs default
      // 1.0 / main's generic .55 cap; hero cloth anchor is .10) so
      // crops sit in the same dusty grade as hero/NPCs/animals.
      const m = new THREE.MeshStandardMaterial({ map: cropTex(sarson), alphaTest: .35,
        side: THREE.DoubleSide, roughness: THEME_RECIPE.fodder.roughness,
        envMapIntensity: THEME_RECIPE.fodder.envMapIntensity });
      m.onBeforeCompile = (sh) => {
        sh.uniforms.uCropT = cropTimeU; sh.uniforms.uCropActor = cropActor;
        sh.uniforms.uCropActor2 = cropActor2; // Drive67 ambient body
        sh.uniforms.uCropActorDir = cropActorDir; // Drive68 capsule
        sh.uniforms.uCropWake = cropWakeU;
        sh.vertexShader = ('uniform float uCropT; uniform vec4 uCropActor;'
          + ' uniform vec4 uCropActor2; uniform vec4 uCropActorDir;'
          + ` uniform vec4 uCropWake[${WAKE_MAX}];\n`)
          + sh.vertexShader.replace('#include <begin_vertex>',
            '#include <begin_vertex>' + cropSwayGlsl(amp));
      };
      m.customProgramCacheKey = () => `crop-${sarson ? 'sarson' : 'wheat'}`;
      return m;
    };
    const dummyC = new THREE.Object3D(), colC = new THREE.Color();
    // Drive27 W05 chunking, superseded Drive30 w02: ONE InstancedMesh
    // per crop type (8,173 sarson + 2,838 wheat plants) registered for
    // per-instance compaction (updateWorldInstances: camera frustum +
    // <90m, Drive44 w02 was 96m; fog from 115m and the field texture
    // rows carry colour beyond — census budget in perfCull.ts).
    // Chunked tiles paid a draw per tile and submitted whole tiles;
    // now 1 draw per crop type and only on-screen plants submit.
    // Placement/hash untouched — near-field look identical.
    const plant = (sarson: boolean, fieldIdx: number[], edgeOnly: number[]) => {
      type P = { x: number; z: number; s: number; h: number; rot: number; k: number };
      const list: P[] = [];
      for (const fi of fieldIdx) {
        const f = FIELD_RECTS[fi], cos = Math.cos(f.r), sin = Math.sin(f.r);
        for (const lx of fieldRidgeOffsets(f))
          for (let ly = -f.d / 2 + 1.2; ly < f.d / 2 - 1.2; ly += .45) {
            const edge = Math.min(f.w / 2 - Math.abs(lx), f.d / 2 - Math.abs(ly));
            if (edgeOnly.includes(fi) && edge > 2.2) continue;
            const h1 = hash2(fi * 977 + lx * 13.7, ly * 7.9);
            if (!edgeOnly.includes(fi) && h1 < .25) continue;
            const jx = lx + (hash2(lx, ly + fi) - .5) * .16;
            const jy = ly + (hash2(ly, lx - fi) - .5) * .2;
            list.push({ x: f.x + jx * cos - jy * sin, z: f.z - (jx * sin + jy * cos),
              s: .85 + hash2(jx * 3, jy) * .5,
              h: (sarson ? 1.0 : .85) * (.85 + hash2(jy * 3, jx) * .3),
              rot: hash2(jx + jy, fi) * Math.PI, k: hash2(jy - jx, fi * 3) });
          }
      }
      const mesh = new THREE.InstancedMesh(plantGeo,
        plantMat(sarson, sarson ? CROP_AMP_SARSON : CROP_AMP_STUBBLE), list.length);
      list.forEach((pl, i) => {
        dummyC.position.set(pl.x, heightAt(pl.x, pl.z) - .02, pl.z);
        dummyC.rotation.set(0, pl.rot, 0); dummyC.scale.set(pl.s, pl.h, pl.s);
        dummyC.updateMatrix(); mesh.setMatrixAt(i, dummyC.matrix);
        mesh.setColorAt(i, colC.setRGB(...cropInstanceTint(pl.k))); // Drive68 rusty, <=1
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.name = 'crops-plants-' + (sarson ? 'sarson' : 'wheat');
      mesh.receiveShadow = true; mesh.frustumCulled = false; // compaction culls
      mesh.onBeforeRender = () => { cropTimeU.value = performance.now() / 1000; };
      scene.add(mesh);
      registerCompactable(mesh,
        list.map(pl => new THREE.Vector3(pl.x, .5, pl.z)),
        list.map(() => 1.2), CROP_CULL_M);
      return list.length;
    };
    // B37: plant sets derive from crop state, not hardcoded indices —
    // sarson fields get flowering plants (far ones edge-only), the
    // stubble field gets short straw plants; sown/ploughed/flooded
    // get none (seedbed/bare/water read from tint + furrows).
    const sarsonIdx = FIELD_RECTS.map((f, i) => f.state === 'sarson' ? i : -1)
      .filter((i) => i >= 0);
    const stubbleIdx = FIELD_RECTS.map((f, i) => f.state === 'stubble' ? i : -1)
      .filter((i) => i >= 0);
    const nSarson = plant(true, sarsonIdx,
      sarsonIdx.filter((i) => FIELD_RECTS[i].w >= 80));
    const nWheat = plant(false, stubbleIdx, []);
    (window as unknown as { __crops: unknown }).__crops =
      { sarson: nSarson, wheat: nWheat, tris: (nSarson + nWheat) * 6,
        chunks: 2, sentinel: 0 }; // Drive30 w02: one mesh per crop type
  }

  // Shoulder: dusty worn dirt by the tar feathering out to grassy earth,
  // with along-length wear variation. Asphalt: pale dust at the edges,
  // darker polished wheel tracks, patchy along its length.
  const wear = (t: number) => .88 + .22 * fbm(t * 46 + 1.3, 4.7);
  const shoulderTex = dirtTex();
  // Drive46 w02: shoulder ribbon merges into the dirt-tracks mesh
  // below (same memoised dirt texture/vertex colours, -1 draw).
  const shoulderGeo = ribbon(6.6, 0, .002,
    new THREE.MeshStandardMaterial({ map: shoulderTex, bumpMap: shoulderTex, bumpScale: .12, roughness: 1, vertexColors: true }),
    (t, cf) => {
      // Dust by the tar, then a long feather (cf .62->1 = 3.8->6.1 m)
      // into olive grass-earth so the ribbon edge dissolves into the
      // ground instead of ending on a visible dirt/grass seam. The
      // feather line itself wobbles with along-length noise.
      const a = Math.abs(cf), wgt = wear(t);
      const wob = (fbm(t * 90 + 3.3, cf * 2.1) - .5) * .14;
      let c = mix3([.80, .73, .62], [.68, .72, .52], smooth(.55, .82, a + wob));
      // Drive10 crumbled gravel edge: pale stony band just off the tar
      // (cf .60-.73 = 4.0-4.8 m), broken up along its length so the
      // tar->dirt transition reads as spilled aggregate, not a stripe.
      const gravel = smooth(.58, .64, a) * (1 - smooth(.70, .80, a + wob))
        * (.35 + .65 * fbm(t * 150 + 6.1, cf * 3.3));
      c = mix3(c, [1.02, .96, .82], gravel * .8);
      c = mix3(c, [.52, .72, .42], smooth(.8, 1, a + wob)); // -> grass tone
      return [c[0] * wgt, c[1] * wgt, c[2] * wgt];
    }, 140).geometry;
  const roadMesh = ribbon(LOOP.roadHalf, 0, 0,
    (() => { const a = asphaltTex(); a.anisotropy = 8; return new THREE.MeshStandardMaterial({ map: a, bumpMap: a, bumpScale: .06, roughness: .94, vertexColors: true }); })(), // h14 relief; Drive68 lane08 aniso 4->8: grazing road texture mip-mushed to a sheet, killing texture flow at speed (grass already 8)
    (t, cf) => {
      const a = Math.abs(cf), wgt = .86 + .28 * fbm(t * 60 + 8.1, 2.9); // h15: patchier wear along length
      let c: RGB = [.99, .97, .94];
      c = mix3(c, [.85, .84, .85], smooth(.25, .55, a) * (1 - smooth(.62, .9, a))); // polished wheel tracks
      c = mix3(c, [1.16, 1.05, .87], smooth(.52, .85, fbm(t * 34 + 5.2, cf * 1.7)) * .38); // dust-filmed stretches
      c = mix3(c, [1.15, 1.07, .92], smooth(.7, 1, a));                              // dusty edges
      return [c[0] * wgt, c[1] * wgt, c[2] * wgt];
    });
  roadMesh.name = 'road'; scene.add(roadMesh);
  { // Dirt tracks (height.ts TRACKS): one merged ribbon mesh, +1 draw.
    const pos: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [];
    const cols: [number, number][] = [[-1, .62], [-.55, .8], [0, .92], [.55, .8], [1, .62]];
    // Drive32 w13: one merged mesh/draw, per-kind vertex tint so the
    // surface the tyres feel is the surface drawn — kharanja brick-red,
    // patri pale silt, sand palest, kachcha the old dirt tone.
    const TINT: Record<string, [number, number, number]> = {
      kachcha: [1.02, .94, .78], kharanja: [1.08, .72, .58],
      patri: [1.06, .98, .82], sand: [1.14, 1.04, .84],
      bund: [.94, .9, .68], rocky: [.92, .9, .88],
    };
    for (const t of TRACKS) for (let i = 0; i < t.pts.length - 1; i++) {
      const [ax, az] = t.pts[i], [bx, bz] = t.pts[i + 1];
      const len = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / len, nz = (bx - ax) / len;
      // Drive32 w13b: ribbon step 1 m (kharanja .5 m for its .46 m
      // brick-judder wavelength). Was 4 m / 2.5 m: the straight ribbon
      // chord vs analytic heightAt differed up to 23 cm on the phirni
      // canal-bank arcs and 11 cm on crest patri -- tyres visibly
      // sinking through / floating over the drawn lane. At 1 m the
      // arcs are <=26 mm (canal crest kink still ~72 mm, profile
      // break, not step). ~8k ribbon tris total, same merged draw.
      const stepLen = t.kind === 'kharanja' ? .5 : 1;
      const steps = Math.max(2, Math.round(len / stepLen)), base0 = pos.length / 3;
      const tint = TINT[t.kind] ?? TINT.kachcha;
      const wobAmp = t.kind === 'kharanja' ? .02 : .06; // brick lane edges straighter
      for (let sIdx = 0; sIdx <= steps; sIdx++) {
        const u = sIdx / steps, cx = ax + (bx - ax) * u, cz = az + (bz - az) * u;
        const wob = 1 + wobAmp * Math.sin(u * len * .8 + i * 2.1);
        for (const [cf, k] of cols) {
          const tx = cx + nx * cf * t.half * wob, tz = cz + nz * cf * t.half * wob;
          pos.push(tx, heightAt(tx, tz) - .005, tz); // B36 tracks ride terrain
          uv.push(u * len / 3, (cf + 1) / 2);
          const v = k * (.9 + .2 * fbm(cx * .3, cz * .3));
          col.push(tint[0] * v, tint[1] * v, tint[2] * v);
        }
        if (sIdx < steps) for (let j = 0; j < 4; j++) {
          const k = base0 + sIdx * 5 + j;
          idx.push(k, k + 5, k + 1, k + 1, k + 5, k + 6);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx); geo.computeVertexNormals();
    const tex = dirtTex(); tex.anisotropy = 8; // Drive68 lane08 track texture flow at grazing angle (was 4)
    const tracksMat = new THREE.MeshStandardMaterial({
      map: tex, bumpMap: tex, bumpScale: .1, roughness: 1, vertexColors: true,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -12 }); // B11 base: y.035 only 5mm over shoulder .03
    // Drive63 lane14: was ONE frustumCulled=false mesh, all 16,720
    // tris every frame; quadrant partition -> 14,352 at spawn.
    // Drive64 lane14: 42 m grid partition + 110/118 m nearest-point
    // distance cull (perfCull gridCullKey): Node model on this
    // geometry, spawn proof cam 14,352/3 draws -> 6,583/9, pose
    // mean 5,205. Exact partition, shared attributes/material.
    for (const chunk of chunkGeometry(mergeGeometries([geo, shoulderGeo])!,
        (cx, _cy, cz) => gridCullKey(cx, cz))) {
      const tracks = new THREE.Mesh(chunk, tracksMat);
      tracks.name = 'decals-dirt-tracks'; tracks.receiveShadow = true;
      scene.add(tracks);
      tracks.visible = false; // updateWorldInstances owns it
      distanceCullables.push({ mesh: tracks,
        centre: chunk.boundingSphere!.center,
        radius: chunk.boundingSphere!.radius,
        nearM: GRID_CULL_NEAR_M, farM: GRID_CULL_FAR_M,
        box: distCullBox(tracks), on: false });
    }
  }
  // Paint is worn, not freshly laid: edge lines fade in long noise-driven
  // stretches toward bare tar/dust (vertex tint, same 2 draws), and centre
  // dashes are feathered alpha planes — tapered, chipped ends instead of
  // pristine white slabs — with per-instance fade from bright to gone.
  const edgeMat = new THREE.MeshStandardMaterial({ roughness: .95, vertexColors: true,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -7 }); // B11 L7: was no offset, 4mm over cracks
  const edgeTint = (side: number) => (t: number, cf: number): RGB => {
    const gone = smooth(.58, .8, fbm(t * 74 + side * 17.3, side * 3.1 + 1.4));
    const dust = smooth(.45, .75, fbm(t * 118 + side * 9.7, 6.2));
    // h15: weathered paint ~0.5 linear vs lifted tar ~0.13 — visible but
    // sitting IN the road; 'gone' lands on the tar value itself.
    let c = mix3([.52, .49, .39], [.15, .14, .12], gone * .92); // paint -> bare tar
    c = mix3(c, [.40, .34, .24], dust * .45);                    // dust film over paint
    const rim = 1 - .18 * Math.abs(cf);
    return [c[0] * rim, c[1] * rim, c[2] * rim];
  };
  // Drive30 w02: edge lines (3 cols, -5.1k tris) merge with the crack
  // mesh below into ONE draw — both opaque vertex-coloured road paint;
  // the merged mesh takes the edge rung (B11 L7, above cracks L6).
  const edgeGeo = mergeGeometries([1, -1].map(s =>
    ribbon(.09, s * (LOOP.roadHalf - .35), .022, edgeMat, edgeTint(s), 90, [-1, 0, 1]).geometry))!;
  const dashGeo = new THREE.PlaneGeometry(.3, 2.3); dashGeo.rotateX(-Math.PI / 2);
  // Drive68 lane08 road flow: 44 dashes over the ~507m loop =
  // one dash per 11.5m, so at 80km/h the centreline pulsed only
  // ~1.9x/s and many dashes fade to gone — the road surface gave
  // almost no speed flow. 88 (same single instanced draw) halves
  // spacing to 5.75m: 3.9 pulses/s @80, 7.7 @160, each step
  // readable; dash length/fade law unchanged.
  const dash = new THREE.InstancedMesh(dashGeo, new THREE.MeshStandardMaterial({
    transparent: true, opacity: .94, depthWrite: false, roughness: .95,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8, // B11 L8 (factor -3->-2: less bleed through tyres at grazing)
  }), 88);
  const dummy = new THREE.Object3D();
  const dashCol = new THREE.Color();
  for (let i = 0; i < 88; i++) {
    const a = i / 88 * Math.PI * 2;
    dummy.position.set(Math.sin(a) * LOOP.a, roadSurfaceHeight(Math.sin(a) * LOOP.a, Math.cos(a) * LOOP.b) + .026, Math.cos(a) * LOOP.b);
    dummy.rotation.y = Math.atan2(LOOP.a * Math.cos(a), -LOOP.b * Math.sin(a));
    dummy.scale.set(.85 + rand() * .4, 1, .8 + rand() * .3);
    dummy.updateMatrix(); dash.setMatrixAt(i, dummy.matrix);
    const fade = fbm(i * .37 + 2.9, 8.4); // stretches of road keep/lose paint together
    const c = fade > .72 ? mix3([.26, .25, .20], [.34, .31, .24], rand())   // nearly gone (h15 grounded)
      : fade > .45 ? mix3([.40, .38, .30], [.48, .44, .34], rand())        // dusty, thin
      : mix3([.56, .53, .43], [.66, .62, .50], rand());                    // surviving paint
    dash.setColorAt(i, dashCol.setRGB(c[0], c[1], c[2]));
  }
  dash.instanceMatrix.needsUpdate = true;
  if (dash.instanceColor) dash.instanceColor.needsUpdate = true;
  dash.name = 'decals-dashes'; dash.receiveShadow = true; dash.renderOrder = 8; scene.add(dash); // B11 L8
  // Speed breakers (functional: height.ts BREAKERS gives each tyre its
  // own travel; geometry is a low tar hump with worn paint stripes).
  // Drive30 w02: hump+stripes merged into one vertex-coloured geometry,
  // instanced x4 — was 4 hump + 16 stripe meshes (up to 20 draws).
  {
    const paint = (g: THREE.BufferGeometry, hex: number) => {
      const c = new THREE.Color(hex), n = g.getAttribute('position').count;
      const col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.deleteAttribute('uv');
      return g.index ? g.toNonIndexed() : g;
    };
    const bGeo = new THREE.CylinderGeometry(.55, .55, LOOP.roadHalf * 2 - .6, 12, 1);
    bGeo.rotateZ(Math.PI / 2); bGeo.scale(1, BREAKER_H / .55, 1);
    const parts = [paint(bGeo, 0x3a3833)];
    for (let i = -3; i <= 3; i += 2)
      parts.push(paint(new THREE.BoxGeometry(.5, .012, .34)
        .translate(i * 1.05, BREAKER_H + .009, 0), 0xb8a888));
    const breakerGeo = mergeGeometries(parts)!;
    BREAKERS.forEach((bt) => {
      const cx = Math.sin(bt) * LOOP.a, cz = Math.cos(bt) * LOOP.b;
      dummy.position.set(cx, roadSurfaceHeight(cx, cz) - .005, cz);
      dummy.rotation.set(0, Math.atan2(LOOP.a * Math.cos(bt), -LOOP.b * Math.sin(bt)), 0);
      dummy.scale.set(1, 1, 1); dummy.updateMatrix();
      dressing.push(breakerGeo.clone().applyMatrix4(dummy.matrix));
    });
  }
  dummy.scale.set(1, 1, 1); dummy.rotation.set(0, 0, 0);

  // Road repair + dust-spill decals (+1 draw, ~124 tris): feathered
  // irregular patches (radial alphaMap, asphalt map so they carry
  // aggregate) scattered along the loop at varied rotation/scale/tone.
  // The last 28 instances are dust washed from the shoulders onto the tar
  // edges — long, pale, feathered tongues hugging both edges, never
  // rectangular slabs. Below the edge lines/dashes in Y so paint stays on
  // top; depthWrite off + polygonOffset avoids z-fighting.
  {
    const N = 62;
    const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
    const patches = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({
      map: asphaltTex(), alphaMap: patchAlphaTex(), transparent: true, opacity: .55,
      depthWrite: false, roughness: .96,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -5, // B11 L5
    }), N);
    const col = new THREE.Color();
    const centres: THREE.Vector3[] = [], radii: number[] = [];
    for (let i = 0; i < N; i++) {
      const a = rand() * Math.PI * 2;
      const cx = Math.sin(a) * LOOP.a, cz = Math.cos(a) * LOOP.b;
      let nx = cx / (LOOP.a * LOOP.a), nz = cz / (LOOP.b * LOOP.b);
      const nl = Math.hypot(nx, nz); nx /= nl; nz /= nl;
      const dustSpill = i >= 34;
      const w = dustSpill ? 1.3 + rand() * 1.3 : 1.6 + rand() * 1.9;
      const len = dustSpill ? 6 + rand() * 6 : 2.6 + rand() * 3.2;
      const off = dustSpill
        ? (rand() < .5 ? -1 : 1) * (2.45 + rand() * .8) // centred on the tar edge
        : (rand() * 2 - 1) * Math.max(0, LOOP.roadHalf - .3 - w / 2);
      dummy.position.set(cx + nx * off, roadSurfaceHeight(cx + nx * off, cz + nz * off) + .012, cz + nz * off);
      dummy.rotation.set(0, Math.atan2(LOOP.a * Math.cos(a), -LOOP.b * Math.sin(a))
        + (rand() - .5) * (dustSpill ? .16 : .5), 0);
      dummy.scale.set(w, 1, len);
      dummy.updateMatrix(); patches.setMatrixAt(i, dummy.matrix);
      centres.push(dummy.position.clone());
      radii.push(Math.max(w, len) * .75); // > half-diagonal (.707*max): frustum-exact, no pop-in
      if (dustSpill) {
        // Instance colour >1 lifts the dark asphalt map to pale road dust.
        const k = .85 + rand() * .4; // h15: scaled down for lifted asphalt base, same pale-dust result
        col.setRGB(1.55 * k, 1.32 * k, .94 * k);
      } else if (rand() < .72) col.setRGB(.42 + rand() * .2, .41 + rand() * .18, .39 + rand() * .16);
      else col.setRGB(.92 + rand() * .22, .86 + rand() * .18, .74 + rand() * .14);
      patches.setColorAt(i, col);
    }
    patches.instanceMatrix.needsUpdate = true;
    if (patches.instanceColor) patches.instanceColor.needsUpdate = true;
    patches.name = 'decals-road-patches'; patches.receiveShadow = true; patches.renderOrder = 5; patches.frustumCulled = false; // B11 L5 (was RO2, shared with cracks/discs)
    scene.add(patches);
    // Drive49 w08b: last uncompacted instanced pool. No maxDist and
    // no shadowKeep (receive-only, castShadow=false): compaction is
    // frustum-exact, so visible patches are identical, off-screen
    // ones (0-124 tris) stop submitting; +0 draws (visible=count>0
    // can only drop the draw when none are on screen).
    registerCompactable(patches, centres, radii);
    dummy.scale.set(1, 1, 1); dummy.rotation.set(0, 0, 0); // poles/cones reuse dummy
  }

  // Cracks + tar seams (+1 draw, ~900 tris): one merged mesh of tapered
  // ribbon strips following the road's own tangent/normal frame, so every
  // crack stays on the tar. Hairline branching cracks wander laterally;
  // longitudinal and transverse tar seams (the dark bitumen lines where
  // resurfacing strips meet / patches were sealed) run straighter and
  // wider with a slight sheen. Sits above repair decals, below paint.
  {
    const pos: number[] = [], nor: number[] = [], colA: number[] = [], idx: number[] = [];
    const roadPt = (a: number, off: number): [number, number] => {
      const cx = Math.sin(a) * LOOP.a, cz = Math.cos(a) * LOOP.b;
      let nx = cx / (LOOP.a * LOOP.a), nz = cz / (LOOP.b * LOOP.b);
      const nl = Math.hypot(nx, nz); nx /= nl; nz /= nl;
      return [cx + nx * off, cz + nz * off];
    };
    const arcRate = (a: number) => Math.hypot(LOOP.a * Math.cos(a), LOOP.b * Math.sin(a));
    const strip = (pts: [number, number][], width: number, tint: RGB) => {
      const base = pos.length / 3;
      pts.forEach(([x, z], k) => {
        const [px, pz] = pts[Math.max(0, k - 1)], [qx, qz] = pts[Math.min(pts.length - 1, k + 1)];
        let dx = qx - px, dz = qz - pz;
        const dl = Math.hypot(dx, dz) || 1; dx /= dl; dz /= dl;
        const taper = .18 + .82 * Math.sin(Math.PI * (k + .5) / pts.length);
        const hw = width * taper / 2, shade = .68 + .26 * fbm(x * .8, z * .8);
        pos.push(x + dz * hw, .078, z - dx * hw, x - dz * hw, .078, z + dx * hw);
        nor.push(0, 1, 0, 0, 1, 0);
        colA.push(tint[0] * shade, tint[1] * shade, tint[2] * shade,
          tint[0] * shade, tint[1] * shade, tint[2] * shade);
        if (k < pts.length - 1) {
          const v = base + k * 2;
          idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
        }
      });
    };
    const clampOff = (o: number) => Math.max(-3.05, Math.min(3.05, o));
    // Branching hairline cracks, mostly along the driving direction.
    for (let i = 0; i < 52; i++) {
      const a0 = rand() * Math.PI * 2;
      let off = (rand() * 2 - 1) * 2.7, s = 0;
      const drift = (rand() - .5) * .55, steps = 5 + (rand() * 4 | 0);
      const pts: [number, number][] = [];
      for (let k = 0; k < steps; k++) {
        pts.push(roadPt(a0 + s / arcRate(a0), off));
        s += .8 + rand() * 1.1;
        off = clampOff(off + drift + (rand() - .5) * .5);
      }
      // Vertex colours are LINEAR: the asphalt map (#6a6156 sRGB) lands at
      // ~0.13 linear, so pale tints would be brighter than the
      // tar and read as pale scratches. Keep cracks at roughly a third of
      // the asphalt luminance so they read as dark fissures; the worn
      // paint dashes/edge lines (~0.5) stay clear by contrast.
      const dark: RGB = rand() < .7 ? [.030, .028, .024] : [.044, .040, .033]; // h15: ~1/4 of lifted tar luminance, fissure not ink
      strip(pts, .015 + rand() * .022, dark);
      if (rand() < .45) { // short branch splitting off mid-crack
        const mid = pts[2 + (rand() * (pts.length - 3) | 0)];
        // Branch roughly along the road so it stays on the tar.
        const ang = Math.atan2(-LOOP.b * Math.sin(a0), LOOP.a * Math.cos(a0))
          + (rand() - .5) * 1.2, bl = .6 + rand() * .9;
        const bpts: [number, number][] = [mid];
        for (let k = 1; k <= 3; k++) {
          const t = k / 3;
          bpts.push([mid[0] + Math.cos(ang) * bl * t + (rand() - .5) * .22,
            mid[1] + Math.sin(ang) * bl * t + (rand() - .5) * .22]);
        }
        strip(bpts, .012 + rand() * .016, dark);
      }
    }
    // Tar seams: longitudinal strip joints + transverse sealed joints.
    for (let i = 0; i < 30; i++) {
      const a0 = rand() * Math.PI * 2, tint: RGB = [.033, .030, .026]; // worn bitumen, see crack note
      if (rand() < .62) {
        let off = (rand() < .5 ? -1 : 1) * (.3 + rand() * 2.3), s = 0;
        const len = 6 + rand() * 9, pts: [number, number][] = [];
        while (s < len) {
          pts.push(roadPt(a0 + s / arcRate(a0), off));
          s += 1.4 + rand() * .8;
          off = clampOff(off + (rand() - .5) * .14);
        }
        strip(pts, .042 + rand() * .034, tint);
      } else {
        const pts: [number, number][] = [];
        for (let off = -2.9 + rand() * .5; off < 3; off += .65 + rand() * .3)
          pts.push(roadPt(a0 + (rand() - .5) * .004, clampOff(off)));
        strip(pts, .036 + rand() * .028, tint);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colA, 3));
    geo.setIndex(idx);
    edgeGeo.deleteAttribute('uv'); // cracks have no uv; edgeMat has no map
    const cracks = new THREE.Mesh(mergeGeometries([edgeGeo, geo])!, edgeMat);
    cracks.name = 'decals-edge-cracks'; cracks.receiveShadow = true;
    cracks.renderOrder = 7; cracks.frustumCulled = false; // B11 L7 (edge rung)
    scene.add(cracks);
  }

  // Ground wear / dry patches (+1 draw, ~620 tris): one instanced layer of
  // feathered irregular decals (patchAlphaTex rim, dirt map at 3x repeat so
  // speckle stays fine) tinted per instance — parched straw, bare earth,
  // dark green hollows, pale dust. Three populations: scattered mid-field
  // patches (kept off the road band and mostly out of crop fields),
  // elongated dirt wear along both road shoulders, and trampled earth
  // around the village buildings. y=.04 sits over the shoulder ribbon
  // (.03) and fields (.015) but under the asphalt (.06), so shoulder
  // patches feather under the tar edge instead of painting over it.
  {
    type Patch = { x: number; z: number; w: number; len: number; rot: number; c: RGB };
    const list: Patch[] = [];
    const straw: RGB = [1.28, 1.14, .72], earth: RGB = [1.06, .88, .65],
      hollow: RGB = [.52, .76, .40], dust: RGB = [1.32, 1.22, .96],
      trampled: RGB = [1.14, .96, .70];
    const vary = (c: RGB): RGB => { const k = .88 + rand() * .24; return [c[0] * k, c[1] * k, c[2] * k]; };
    const inField = (x: number, z: number) => fields.some(([fx, fz, w, d]) =>
      Math.abs(x - fx) < w / 2 + 2 && Math.abs(z - fz) < d / 2 + 2);
    // Scattered dry/earth/hollow patches across the grass.
    for (let i = 0, tries = 0; i < 165 && tries < 700; tries++) {
      const a = rand() * Math.PI * 2, r = 14 + Math.pow(rand(), .7) * 165;
      const x = Math.sin(a) * r, z = Math.cos(a) * r * .86;
      if (roadDist(x, z) < 8.5) continue;
      if (inField(x, z) && rand() < .7) continue;
      const big = rand() < .3;
      const w = big ? 9 + rand() * 9 : 4 + rand() * 6;
      const roll = rand();
      list.push({ x, z, w, len: w * (.55 + rand() * .8), rot: rand() * Math.PI,
        c: vary(roll < .42 ? straw : roll < .72 ? earth : hollow) });
      i++;
    }
    // Dirt wear hugging the shoulders, stretched along the driving line.
    for (let i = 0; i < 78; i++) {
      const a = rand() * Math.PI * 2;
      const cx = Math.sin(a) * LOOP.a, cz = Math.cos(a) * LOOP.b;
      let nx = cx / (LOOP.a * LOOP.a), nz = cz / (LOOP.b * LOOP.b);
      const nl = Math.hypot(nx, nz); nx /= nl; nz /= nl;
      const off = (4.7 + rand() * 2.6) * (rand() < .5 ? -1 : 1);
      list.push({ x: cx + nx * off, z: cz + nz * off,
        w: 2.6 + rand() * 2.4, len: 6 + rand() * 8,
        rot: Math.atan2(LOOP.a * Math.cos(a), -LOOP.b * Math.sin(a)) + (rand() - .5) * .35,
        c: vary(rand() < .55 ? trampled : rand() < .5 ? dust : straw) });
    }
    // Trampled earth around buildings / village centre.
    const homes: [number, number][] = FOOTPRINTS.map(b => [b.x, b.z] as [number, number]);
    homes.push([-18, 50], [-2, 44.7]); // Dakghar ring, chaupal
    for (let i = 0; i < 56; i++) {
      const [hx, hz] = homes[(rand() * homes.length) | 0];
      const a = rand() * Math.PI * 2, r = 3 + rand() * 11;
      const x = hx + Math.sin(a) * r, z = hz + Math.cos(a) * r;
      if (roadDist(x, z) < 5.5) continue;
      const w = 4.5 + rand() * 6.5;
      list.push({ x, z, w, len: w * (.6 + rand() * .7), rot: rand() * Math.PI,
        c: vary(rand() < .6 ? trampled : earth) });
    }
    // Near-road scrub band: small dark-olive / straw / earth patches
    // hugging both shoulders (5.2-10 m out) so the grass the driver
    // actually looks at is broken scrub, not a flat sheet. Same draw,
    // +~360 tris. Hash-placed: no rand() consumed, nothing downstream
    // shifts. Elongated along the road, denser where noise clusters.
    for (let i = 0; i < 210; i++) {
      const a = hash2(i, 61.7) * Math.PI * 2;
      if (fbm(Math.cos(a) * 3.1 + 8.8, Math.sin(a) * 3.1 + 2.2) < .34
        && hash2(i, 62.3) < .6) continue; // clustered, with bare stretches
      const cx = Math.sin(a) * LOOP.a, cz = Math.cos(a) * LOOP.b;
      let nx = cx / (LOOP.a * LOOP.a), nz = cz / (LOOP.b * LOOP.b);
      const nl = Math.hypot(nx, nz); nx /= nl; nz /= nl;
      const off = (5.2 + Math.pow(hash2(i, 63.9), 1.4) * 5.2)
        * (hash2(i, 64.1) < .5 ? -1 : 1);
      const roll = hash2(i, 65.3), k = .85 + hash2(i, 66.7) * .3;
      const base: RGB = roll < .44 ? [.36, .56, .28]      // dark scrub hollow
        : roll < .72 ? [1.22, 1.08, .68]                   // parched straw
        : roll < .9 ? [.98, .80, .58]                      // bare earth
        : [.55, .74, .40];                                 // greener tuft ground
      list.push({ x: cx + nx * off, z: cz + nz * off,
        w: 1.3 + hash2(i, 67.1) * 2.1, len: 2.6 + hash2(i, 68.9) * 4.2,
        rot: Math.atan2(LOOP.a * Math.cos(a), -LOOP.b * Math.sin(a))
          + (hash2(i, 69.7) - .5) * .7,
        c: [base[0] * k, base[1] * k, base[2] * k] });
    }
    // Mid-distance patchwork: large (11-24 m) muted straw/earth/green
    // swathes 25-195 m out, hash-placed (no rand() consumed) into the
    // same instanced draw. Kept off the road band, the canal corridor
    // (|z| < 9 covers bend + widened banks) and crop fields, so they
    // only break up the open grass the driver sees at range.
    for (let i = 0; i < 110; i++) {
      const a = hash2(i, 71.3) * Math.PI * 2;
      const r = 25 + Math.pow(hash2(i, 72.9), .8) * 170;
      const x = Math.sin(a) * r, z = Math.cos(a) * r * .88;
      const w = 11 + hash2(i, 73.7) * 13, roll = hash2(i, 74.1);
      const hw = w * .55; // corner-aware: whole swathe off road/canal/fields
      if (roadDist(x, z) < 11 + hw || Math.abs(z) < 9 + hw || inField(x, z)
        || inField(x - hw, z - hw) || inField(x + hw, z - hw)
        || inField(x - hw, z + hw) || inField(x + hw, z + hw)) continue;
      const base: RGB = roll < .4 ? [1.24, 1.10, .70]       // parched straw
        : roll < .68 ? [.44, .68, .34]                        // green hollow
        : roll < .88 ? [1.02, .84, .60]                       // bare earth
        : [.62, .82, .44];                                    // fresh grass
      const k = .86 + hash2(i, 75.3) * .28;
      list.push({ x, z, w, len: w * (.5 + hash2(i, 76.7) * .75),
        rot: hash2(i, 77.9) * Math.PI, c: [base[0] * k, base[1] * k, base[2] * k] });
    }
    const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
    const dirt = dirtTex(true); dirt.repeat.set(3, 3); // fresh: repeat mutated
    const wearMesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({
      map: dirt, alphaMap: patchAlphaTex(), transparent: true, opacity: .5,
      depthWrite: false, roughness: 1,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, // B11 L2
    }), list.length);
    const col = new THREE.Color();
    list.forEach((p, i) => {
      dummy.position.set(p.x, heightAt(p.x, p.z) + .015, p.z);
      dummy.rotation.set(0, p.rot, 0);
      dummy.scale.set(p.w, 1, p.len);
      dummy.updateMatrix(); wearMesh.setMatrixAt(i, dummy.matrix);
      wearMesh.setColorAt(i, col.setRGB(p.c[0], p.c[1], p.c[2]));
    });
    wearMesh.instanceMatrix.needsUpdate = true;
    if (wearMesh.instanceColor) wearMesh.instanceColor.needsUpdate = true;
    wearMesh.name = 'decals-ground-wear'; wearMesh.receiveShadow = true; wearMesh.renderOrder = 2; wearMesh.frustumCulled = false;
    scene.add(wearMesh);
    registerCompactable(wearMesh,
      list.map(p => new THREE.Vector3(p.x, 0, p.z)),
      list.map(p => Math.max(p.w, p.len) * .75));
    dummy.scale.set(1, 1, 1); dummy.rotation.set(0, 0, 0); // poles/cones reuse dummy
  }

  // Drive10 scrub tufts (+1 draw, ~950 instances x 5 tris = ~4.8k):
  // real 3D grass clumps where the driver actually looks — both
  // shoulders, field bunds, open grass — so off-road tyres pass
  // through vegetation with parallax instead of over a painted sheet.
  // Five tapered blades fanned per clump, dark root -> lit tip vertex
  // gradient, per-instance olive/straw/dry tint. Hash-placed (no
  // rand() consumed, nothing downstream shifts), grounded on
  // heightAt, kept off tar/crop interiors/canal banks/buildings via
  // surfaceAt. No castShadow (tiny, dappled tree shade carries it);
  // receiveShadow so they sit in shade instead of glowing through it.
  {
    const bladePos: number[] = [], bladeNor: number[] = [], bladeCol: number[] = [],
      bladeUv: number[] = []; // Drive70 uv.y root->tip for cropSwayGlsl
    for (let b = 0; b < 5; b++) {
      const a = b / 5 * Math.PI * 2 + .5, dx = Math.cos(a), dz = Math.sin(a);
      const px = -dz, pz = dx, bw = .045, lean = .16 + (b % 3) * .05, bh = .5 + (b % 2) * .14;
      const root: RGB = [...TUFT_ROOT], tip: RGB = [...TUFT_TIP]; // Drive70 dusty (was tip .78/.82/.48)
      const quad: [number, number, number, RGB][] = [
        [dx * .05 - px * bw, 0, dz * .05 - pz * bw, root],
        [dx * .05 + px * bw, 0, dz * .05 + pz * bw, root],
        [dx * lean, bh, dz * lean, tip],
      ];
      quad.forEach(([vx, vy, vz, vc], qi) => {
        bladePos.push(vx, vy, vz); bladeNor.push(0, 1, 0); bladeCol.push(...vc);
        bladeUv.push(qi * .5, qi === 2 ? 1 : 0); // root pinned, tip sways
      });
    }
    const tuftGeo = new THREE.BufferGeometry();
    tuftGeo.setAttribute('position', new THREE.Float32BufferAttribute(bladePos, 3));
    tuftGeo.setAttribute('normal', new THREE.Float32BufferAttribute(bladeNor, 3));
    tuftGeo.setAttribute('color', new THREE.Float32BufferAttribute(bladeCol, 3));
    tuftGeo.setAttribute('uv', new THREE.Float32BufferAttribute(bladeUv, 2));
    type Tuft = { x: number; z: number; s: number; rot: number; c: RGB };
    const tufts: Tuft[] = [];
    const tuftTones = TUFT_TONES; // Drive70 dusty olive/straw (cropSway)
    const tryTuft = (x: number, z: number, i: number, salt: number) => {
      if (tufts.length >= 1400) return; // v08: +ring450 band below
      const surf = surfaceAt(x, z);
      if (['pucca','kharanja','crop','ploughed','water','mud','ford','johad'].includes(surf.kind)) return; // B39 wet kinds
      if (trackDist(x, z).d < 2.6) return;
      if (Math.abs(x) <= CANAL_X
        && Math.abs(z - 3 * Math.sin(Math.PI * x / LOOP.a)) < 6.2) return;
      for (const b of FOOTPRINTS)
        if (Math.hypot(x - b.x, z - b.z) < Math.max(b.hw, b.hd) + 1.5) return;
      const toneIdx = (hash2(i, salt + 1) * tuftTones.length) | 0;
      tufts.push({ x, z, s: .5 + hash2(i, salt + 3) * .75,
        rot: hash2(i, salt + 4) * Math.PI * 2,
        c: grassTuftTint(toneIdx, hash2(i, salt + 2)) }); // factor <=1.02
    };
    // Shoulder band: dense near the tar edge, thinning outward.
    for (let i = 0; i < 620; i++) {
      const a = hash2(i, 81.3) * Math.PI * 2;
      if (fbm(Math.cos(a) * 2.6 + 4.4, Math.sin(a) * 2.6 + 9.1) < .3
        && hash2(i, 82.7) < .55) continue; // clustered scrub, bare stretches
      const cx = Math.sin(a) * LOOP.a, cz = Math.cos(a) * LOOP.b;
      let nx = cx / (LOOP.a * LOOP.a), nz = cz / (LOOP.b * LOOP.b);
      const nl = Math.hypot(nx, nz); nx /= nl; nz /= nl;
      const off = (4.7 + Math.pow(hash2(i, 83.9), 1.6) * 9.5)
        * (hash2(i, 84.1) < .5 ? -1 : 1);
      tryTuft(cx + nx * off, cz + nz * off, i, 85);
    }
    // Field bunds/margins: tufts colonise the earthen ring.
    for (let i = 0; i < 300; i++) {
      const f = FIELD_RECTS[(hash2(i, 91.7) * FIELD_RECTS.length) | 0];
      const per = 2 * (f.w + f.d), t = hash2(i, 92.3) * per;
      let lx: number, ly: number;
      if (t < f.w) { lx = -f.w / 2 + t; ly = -f.d / 2; }
      else if (t < f.w + f.d) { lx = f.w / 2; ly = -f.d / 2 + t - f.w; }
      else if (t < 2 * f.w + f.d) { lx = f.w / 2 - (t - f.w - f.d); ly = f.d / 2; }
      else { lx = -f.w / 2; ly = f.d / 2 - (t - 2 * f.w - f.d); }
      const out = .4 + hash2(i, 93.1) * 1.8;
      lx += Math.sign(lx) * (Math.abs(lx) >= f.w / 2 - .01 ? out : 0);
      ly += Math.sign(ly) * (Math.abs(ly) >= f.d / 2 - .01 ? out : 0);
      const cos = Math.cos(f.r), sin = Math.sin(f.r);
      tryTuft(f.x + lx * cos - ly * sin, f.z - (lx * sin + ly * cos), i, 95);
    }
    // Open grass, sparse with distance.
    for (let i = 0; i < 340; i++) {
      const a = hash2(i, 101.3) * Math.PI * 2;
      const r = 16 + Math.pow(hash2(i, 102.9), .75) * 150;
      tryTuft(Math.sin(a) * r, Math.cos(a) * r * .88, i, 105);
    }
    // Drive32 v08 ring450 band: hash-placed square ring 145-222 m,
    // appended so core tufts keep their exact placements; compaction
    // (85 m) means only the local band ever submits.
    for (let i = 0; i < 520; i++) {
      const x = (hash2(i, 201.3) - .5) * 444, z = (hash2(i, 202.9) - .5) * 444;
      if (Math.max(Math.abs(x), Math.abs(z)) < 145) continue;
      tryTuft(x, z, i + 1000, 205);
    }
    // Drive70: tufts join the crop sway/part/shake shader (wind +
    // player capsule + ambient + wake; was statue-still, actor
    // passed through) on the fodder theme recipe (env .08, was
    // default 1.0 capped .55 = 6.9x beside the crops).
    const tuftMat = new THREE.MeshStandardMaterial({
      vertexColors: true, side: THREE.DoubleSide,
      roughness: THEME_RECIPE.fodder.roughness,
      envMapIntensity: THEME_RECIPE.fodder.envMapIntensity });
    tuftMat.onBeforeCompile = (sh) => {
      sh.uniforms.uCropT = cropTimeU; sh.uniforms.uCropActor = cropActor;
      sh.uniforms.uCropActor2 = cropActor2;
      sh.uniforms.uCropActorDir = cropActorDir;
      sh.uniforms.uCropWake = cropWakeU;
      sh.vertexShader = ('uniform float uCropT; uniform vec4 uCropActor;'
        + ' uniform vec4 uCropActor2; uniform vec4 uCropActorDir;'
        + ` uniform vec4 uCropWake[${WAKE_MAX}];\n`)
        + sh.vertexShader.replace('#include <begin_vertex>',
          '#include <begin_vertex>' + cropSwayGlsl(CROP_AMP_TUFT));
    };
    tuftMat.customProgramCacheKey = () => 'grass-tuft-crop-sway';
    const tuftMesh = new THREE.InstancedMesh(tuftGeo, tuftMat, tufts.length);
    tuftMesh.onBeforeRender = () => { cropTimeU.value = performance.now() / 1000; };
    const tCol = new THREE.Color();
    tufts.forEach((t, i) => {
      dummy.position.set(t.x, heightAt(t.x, t.z) - .02, t.z);
      dummy.rotation.set(0, t.rot, 0);
      dummy.scale.set(t.s, t.s * (.75 + hash2(i, 111.7) * .5), t.s);
      dummy.updateMatrix(); tuftMesh.setMatrixAt(i, dummy.matrix);
      tuftMesh.setColorAt(i, tCol.setRGB(t.c[0], t.c[1], t.c[2]));
    });
    tuftMesh.instanceMatrix.needsUpdate = true;
    if (tuftMesh.instanceColor) tuftMesh.instanceColor.needsUpdate = true;
    tuftMesh.name = 'decals-scrub-tufts'; tuftMesh.receiveShadow = true; tuftMesh.frustumCulled = false;
    scene.add(tuftMesh);
    registerCompactable(tuftMesh,
      tufts.map(t => new THREE.Vector3(t.x, .3, t.z)),
      tufts.map(() => 1), 85); // 0.5m tufts past 85m are sub-pixel in fog
    dummy.scale.set(1, 1, 1); dummy.rotation.set(0, 0, 0);
  }

  for (const b of BUILDINGS) placeGLB(scene, b); // Drive7: shop off road centreline, audited in trace

  const trees = makeTrees(scene);
  { // Drive30 w02: per-instance compaction inside tree chunks. Chunk
    // bounding spheres submitted whole 48m cells of leaf cards to the
    // shadow pass (4 shadow-only chunks, 8.7k tris at Dakghar); now
    // only instances in the camera or shadow frustum are submitted.
    const m4 = new THREE.Matrix4(), v = new THREE.Vector3(),
      q = new THREE.Quaternion(), sc = new THREE.Vector3();
    trees.group.traverse(o => {
      const im = o as THREE.InstancedMesh;
      if (!im.isInstancedMesh) return; // Drive46 w02: contact discs
      // compact too (frustum-only, no maxDist: far trunks stay
      // planted; behind-camera discs no longer submit).
      const centres: THREE.Vector3[] = [], radii: number[] = [];
      for (let i = 0; i < im.count; i++) {
        im.getMatrixAt(i, m4); m4.decompose(v, q, sc);
        centres.push(v.clone());
        radii.push(Math.max(sc.x, sc.y, sc.z) * 1.2 + .3);
      }
      // Drive34: leaf cards and branches are canopy detail; past
      // CANOPY_DETAIL_CULL_M (Drive44 w02: 100m, was 110m; fog from
      // 115m) the cluster mass carries the silhouette. Clusters/
      // trunks stay uncapped: far canopy mass + trunk shadows.
      // Census budget: perfCull.ts.
      const maxDist = im.name.startsWith('trees-leafCards')
        || im.name === 'trees-branches' ? CANOPY_DETAIL_CULL_M : Infinity;
      registerCompactable(im, centres, radii, maxDist, im.castShadow);
    });
  }
  trees.colliders.forEach((t, i) =>
    // Drive36 w04: t.y0 only for sacred peepal (trunk emerges from
    // ring top .39; hero body/vehicle height gates still block).
    regCircle(`tree-${i}`, t.x, t.z, t.r, t.y0 ?? 0, 6, 'hard', 'wood',
      t.y0 ? 'sacred peepal trunk above ring (whitewash r.76)'
           : 'tree trunk (trees.ts measured girth)'));
  regNonSolid('tree-crowns', 0, 0, 218, 218, 2.2, 14, 'foliage', // v08 ring trees
    'tree canopies', 'canopy above head clearance, trunk entry blocks');

  // Drive29 W12: pole+arm merged into ONE instanced geometry with vertex
  // colours (was 2 instanced draws + 1 shadow; now 1 + 1, arm casts too —
  // 18 thin boxes in the shadow pass, a real arm shadow). Colours are the
  // old material colours in linear space. Traffic cones move into the
  // merged props mesh below (was 1 instanced + 1 shadow draw).
  const poleGeo = (() => {
    const paint = (g: THREE.BufferGeometry, c: [number, number, number]) => {
      const n = g.getAttribute('position').count, col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) col.set(c, i * 3);
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      return g.index ? g.toNonIndexed() : g;
    };
    return mergeGeometries([
      paint(new THREE.CylinderGeometry(.09, .12, 7, 6), [.115, .082, .055]),
      paint(new THREE.BoxGeometry(1.7, .09, .09).translate(0, 3.1, 0),
        [.075, .055, .038]),
    ])!;
  })();
  poleGeo.deleteAttribute('uv');
  for (let i = 0; i < 18; i++) {
    const a = i / 18 * Math.PI * 2;
    const x = Math.sin(a) * (LOOP.a + 7), z = Math.cos(a) * (LOOP.b + 7);
    dummy.position.set(x, 3.5, z); dummy.rotation.set(0, a, 0); dummy.updateMatrix();
    dressing.push(poleGeo.clone().applyMatrix4(dummy.matrix));
    regCircle(`pole-${i}`, x, z, .12, 0, 7, 'hard', 'wood',
      'electric pole trunk r.09-.12 measured');
    regNonSolid(`pole-${i}:arm`, x, z, .85, .05, 6.55, 6.65, 'wood',
      'pole crossarm', 'overhead crossarm at 6.6m');
  }
  dummy.rotation.set(0, 0, 0);

  // Drive43 w06: brake-for-curve boards (world/curveSigns.ts owns
  // placement: advance 115/60 m + outside chevrons at both R44.5
  // ends, both directions; taught limit 66, grip untouched).
  // 3 instanced draws (posts, backings, faces), no shadow cast —
  // thin boards, contact shadow would cost a 4th draw for nothing.
  // Face texture: yellow board, black chevrons pointing right +
  // "66"; left-bend approaches mirror the instance (DoubleSide +
  // backing box occludes the reversed back face).
  {
    const signs = curveSigns();
    const faceTex = canvasTexture(512, (c, sz) => {
      c.fillStyle = '#e8b91c'; c.fillRect(0, 0, sz, sz);
      c.strokeStyle = '#191919'; c.lineWidth = 22;
      c.strokeRect(14, 14, sz - 28, sz - 28);
      c.fillStyle = '#191919';
      for (let i = 0; i < 3; i++) { // chevrons >>>
        const x = 56 + i * 92;
        c.beginPath();
        c.moveTo(x, 92); c.lineTo(x + 74, 196); c.lineTo(x, 300);
        c.lineTo(x + 40, 300); c.lineTo(x + 114, 196); c.lineTo(x + 40, 92);
        c.closePath(); c.fill();
      }
      c.font = 'bold 150px sans-serif'; c.textAlign = 'center';
      c.fillText('66', sz / 2, 468);
    });
    faceTex.wrapS = faceTex.wrapT = THREE.ClampToEdgeWrapping;
    // Drive46 w02: posts+backings bake into the static dressing
    // mesh (vertex colours = the old material colours, linear).
    const paintGeo = (g: THREE.BufferGeometry, hex: number) => {
      const c = new THREE.Color(hex), n = g.attributes.position.count;
      const col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.deleteAttribute('uv');
      return g.index ? g.toNonIndexed() : g;
    };
    const postGeo = paintGeo(new THREE.CylinderGeometry(.045, .055, 1, 6), 0x4a4d4f);
    const backingGeo = paintGeo(new THREE.BoxGeometry(1, 1, .05), 0x8a8578);
    const faces = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshStandardMaterial({ map: faceTex, roughness: .65,
        side: THREE.DoubleSide }),
      signs.length);
    faces.name = 'curve-sign-faces';
    const seenPost = new Set<string>();
    signs.forEach((sg, i) => {
      const gy = groundHeight(sg.x, sg.z);
      dummy.rotation.set(0, sg.yaw, 0);
      dummy.position.set(sg.x, gy + sg.boardY / 2, sg.z);
      dummy.scale.set(1, sg.boardY, 1); dummy.updateMatrix();
      dressing.push(postGeo.clone().applyMatrix4(dummy.matrix));
      dummy.position.set(sg.x, gy + sg.boardY, sg.z);
      dummy.scale.set(sg.boardW, sg.boardH, 1); dummy.updateMatrix();
      dressing.push(backingGeo.clone().applyMatrix4(dummy.matrix));
      // Face 45 mm in front of the backing, mirrored for left bends.
      dummy.position.set(sg.x + Math.sin(sg.yaw) * .045,
        gy + sg.boardY, sg.z + Math.cos(sg.yaw) * .045);
      dummy.scale.set(sg.turn === 'left' ? -sg.boardW : sg.boardW,
        sg.boardH, 1);
      dummy.updateMatrix(); faces.setMatrixAt(i, dummy.matrix);
      // Colliders: one post + one board per unique spot. Chevron
      // pairs are back-to-back at the same spot: same x/z/W/H/Y,
      // yaw differing by pi, so their board OBBs are the identical
      // volume (one physical board, two faces) — registering both
      // was a duplicate collider and 16 unwhitelisted board/post
      // overlaps in the seed-29 penetration probe. One collider
      // per spot is the visual truth; the pair identity is pinned
      // in curveSigns.test.ts.
      const key = `${sg.x.toFixed(2)},${sg.z.toFixed(2)}`;
      if (!seenPost.has(key)) {
        seenPost.add(key);
        // Drive64 lane18: breakaway road furniture (sim/obstacle.ts)
        // — 6cm post / 5cm board bend/snap for a gaadi + scrub,
        // never a house wall; hero/NPC still hard-blocked.
        regCircle(`${sg.id}:post`, sg.x, sg.z, .06, gy, gy + sg.boardY,
          'hard', 'iron', 'curve sign post r.045-.055 measured',
          { role: 'breakaway' });
        regObb(`${sg.id}:board`, sg.x, sg.z, sg.boardW / 2, .05, sg.yaw,
          gy + sg.boardY - sg.boardH / 2, gy + sg.boardY + sg.boardH / 2,
          'hard', 'iron', 'curve sign board measured W/H',
          { role: 'breakaway' });
      }
    });
    faces.instanceMatrix.needsUpdate = true;
    faces.computeBoundingSphere(); scene.add(faces);
    dummy.scale.set(1, 1, 1); dummy.rotation.set(0, 0, 0);
  }
  // Drive69 lane06: baad fences (baadFences.ts owns placement):
  // posts + two rails per run bake into the dressing soup (no new
  // draw), one hard capsule per run at rail-top height so the
  // ridden horse's Space jump (canClearFence per-end bascule)
  // clears it and a grounded gallop stops/scrubs honestly.
  {
    const paintBaad = (g: THREE.BufferGeometry,
        c: [number, number, number]) => {
      const n = g.getAttribute('position').count;
      const col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) col.set(c, i * 3);
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.deleteAttribute('uv');
      return g.index ? g.toNonIndexed() : g;
    };
    for (const r of BAAD_RUNS) {
      const len = baadLen(r);
      const yaw = Math.atan2(-(r.bz - r.az), r.bx - r.ax);
      for (const post of baadPosts(r)) {
        const gy = heightAt(post.x, post.z);
        dummy.position.set(post.x, gy + r.topY / 2 - .04, post.z);
        dummy.rotation.set(0, yaw, post.lean);
        dummy.scale.set(1, 1, 1); dummy.updateMatrix();
        dressing.push(paintBaad(
          new THREE.BoxGeometry(.11, r.topY + .08, .11),
          [.16 * post.tone, .10 * post.tone, .055 * post.tone])
          .applyMatrix4(dummy.matrix));
      }
      const mx = (r.ax + r.bx) / 2, mz = (r.az + r.bz) / 2;
      const gy = heightAt(mx, mz);
      for (const ry of [r.topY - .045, r.topY * .55]) {
        dummy.position.set(mx, gy + ry, mz);
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.set(1, 1, 1); dummy.updateMatrix();
        dressing.push(paintBaad(
          new THREE.BoxGeometry(len, .07, .05), [.20, .13, .07])
          .applyMatrix4(dummy.matrix));
      }
      // Drive126 lane WORLD: r .06 = post half-width .055 + .005;
      // was .12, protruding .065-.095m past the .11 posts / .05
      // rails on both faces and .12m past each end post into the
      // gate gap. thinM .06 stays inside the baad law cap (.15).
      regCapsule(r.id, r.ax, r.az, r.bx, r.bz, .06, 0, r.topY,
        'hard', 'fence',
        `baad posts+rails top ${r.topY}m field-${r.field}`,
        { role: 'baad' });
    }
    dummy.rotation.set(0, 0, 0);
  }
  // Drive51 w09: static dressing (breakers+poles+sign posts/
  // backings, baked above) no longer gets its own mesh: its
  // material was identical to propsMat (vertexColors, roughness
  // .92, no map) and its geometries are non-indexed pos/normal/
  // colour soup, so it appends verbatim to the props soup below
  // and partitions into the same 9 chunks. Same triangles,
  // colours, cast/receive; -1 main -1 shadow draw at spawn, and
  // dressing tris in culled chunks now cull with them.

  // Village props (43,536 tris, 9 core+outer chunk meshes since
  // Drive44 w15 — see propsChunk.ts): haystacks, charpais, handpumps,
  // dung-cake stacks, slatted crates and grain sacks merged into
  // vertex-coloured meshes (per-vertex tint noise so nothing reads as flat
  // plastic). Every prop sits by a building, clear of the road loop and
  // the spawn (-18, ~46); solid props register colliders.
  {
    const geos: THREE.BufferGeometry[] = [];
    type Add = (geo: THREE.BufferGeometry, c: RGB, m?: THREE.Matrix4) => void;
    const M = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0,
      sx = 1, sy = sx, sz = sx) => new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
      new THREE.Vector3(sx, sy, sz));
    // Drive29 w06: place() requires measured collider specs (local
    // frame, scaled/rotated with the visual). No r=0 silent skip:
    // a prop with no spec is a type error, a nonSolid needs a reason.
    type LocalSpec = {
      name: string; dx?: number; dz?: number; rot?: number;
      shape: { kind: 'circle'; r: number }
        | { kind: 'obb'; hw: number; hd: number }
        | { kind: 'capsule'; ax: number; az: number; bx: number; bz: number; r: number };
      y0: number; y1: number; cls: Cls; material: Mat;
      stepUp?: number; entity?: string; vehiclePushable?: boolean;
      knockable?: boolean;
      role?: string; nonSolidReason?: string;
    };
    const place = (id: string, x: number, z: number, ry: number, s: number,
      specs: LocalSpec[], build: (add: Add) => void, y = 0) => {
      const propM = M(x, y, z, 0, ry, 0, s);
      const add: Add = (geo, c, m = new THREE.Matrix4()) => {
        const g = geo.index ? geo.toNonIndexed() : geo;
        g.applyMatrix4(m); g.applyMatrix4(propM);
        const p = g.getAttribute('position'), old = g.getAttribute('color');
        const col: number[] = [];
        for (let i = 0; i < p.count; i++) {
          const n = .9 + .18 * fbm(p.getX(i) * 1.7 + p.getY(i) * 2.3, p.getZ(i) * 1.7);
          const b: RGB = old ? [old.getX(i), old.getY(i), old.getZ(i)] : [1, 1, 1];
          col.push(...themeGradePropsRGB(
            c[0] * b[0] * n, c[1] * b[1] * n, c[2] * b[2] * n)); // lane15 rusty grade at the one props-soup choke point (haveli lime .688 -> ~.56)
        }
        g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
        geos.push(g);
      };
      build(add);
      const cos = Math.cos(ry), sin = Math.sin(ry);
      const toWorld = (lx: number, lz: number): [number, number] =>
        [x + (lx * cos + lz * sin) * s, z + (-lx * sin + lz * cos) * s];
      for (const sp of specs) {
        const [wx, wz] = toWorld(sp.dx ?? 0, sp.dz ?? 0);
        const o: RegOpts = { stepUp: sp.stepUp, entity: sp.entity,
          vehiclePushable: sp.vehiclePushable, knockable: sp.knockable,
          role: sp.role, nonSolidReason: sp.nonSolidReason };
        const y0 = y + sp.y0 * s, y1 = y + sp.y1 * s;
        if (sp.shape.kind === 'circle')
          regCircle(`${id}:${sp.name}`, wx, wz, sp.shape.r * s, y0, y1,
            sp.cls, sp.material, id, o);
        else if (sp.shape.kind === 'obb')
          regObb(`${id}:${sp.name}`, wx, wz, sp.shape.hw * s, sp.shape.hd * s,
            ry + (sp.rot ?? 0), y0, y1, sp.cls, sp.material, id, o);
        else {
          const [ax, az] = toWorld(sp.shape.ax, sp.shape.az);
          const [bx, bz] = toWorld(sp.shape.bx, sp.shape.bz);
          regCapsule(`${id}:${sp.name}`, ax, az, bx, bz, sp.shape.r * s,
            y0, y1, sp.cls, sp.material, id, o);
        }
      }
    };
    // Measured from builder geometry above (not hand-guessed radii):
    // charpai bed .97x1.9 top .53 (was r1.05 circle = .56m invisible
    // wall); handpump base+spout+bucket x[-.42,.72], handle to x-.94;
    // crate .86 sq top .64 (stacked crate was r=0); cone/pole in stage 2.
    const PROP_SPECS: Record<string, LocalSpec[]> = {
      haystack: [{ name: 'stack', shape: { kind: 'circle', r: 1.69 },
        y0: 0, y1: 3.2, cls: 'hard', material: 'straw', role: 'softstack' }],
      // Drive62 lane04: knockable = dynamic visual + onPushable
      // routing (colliders.ts); cls stays climbable/hard so hero
      // climb/support and NPC laws are unchanged.
      charpai: [{ name: 'bed', shape: { kind: 'obb', hw: .485, hd: .95 },
        y0: 0, y1: .53, cls: 'climbable', material: 'wood', stepUp: .55,
        vehiclePushable: true, knockable: true }],
      handpump: [
        { name: 'body', dx: .15, shape: { kind: 'obb', hw: .57, hd: .42 },
          y0: 0, y1: 1.43, cls: 'hard', material: 'iron', vehiclePushable: true },
        { name: 'handle', shape: { kind: 'capsule', ax: -.1, az: 0, bx: -.88, bz: 0, r: .07 },
          y0: 1.2, y1: 1.88, cls: 'hard', material: 'iron', vehiclePushable: true }],
      // Drive32 w09: was cls 'soft' — hero walked through the 1.2m
      // stack. Hard like haystack; vehiclePushable flags the future
      // destructible hook (runtime still blocks vehicles today).
      dungStack: [{ name: 'stack', dx: .15, shape: { kind: 'obb', hw: 1.1, hd: .45 },
        y0: 0, y1: 1.2, cls: 'hard', material: 'dung', vehiclePushable: true, role: 'softstack' }],
      crate: [{ name: 'crate', shape: { kind: 'obb', hw: .43, hd: .43 },
        y0: 0, y1: .64, cls: 'climbable', material: 'wood', stepUp: .64,
        vehiclePushable: true, knockable: true }],
      sacks: [{ name: 'sacks', dx: .3, shape: { kind: 'obb', hw: .75, hd: .5 },
        y0: 0, y1: .85, cls: 'hard', material: 'burlap', vehiclePushable: true,
        knockable: true }],
      farHaystack: [{ name: 'stack', shape: { kind: 'circle', r: 1.74 },
        y0: 0, y1: 3.1, cls: 'hard', material: 'straw', role: 'softstack' }],
      // Drive67 lane01: far huts are enterable — wall segments with
      // a real door gap + floor/furniture (farHuts.ts HUT_COLLIDERS),
      // was one solid 'walls' OBB sealing a painted door.
      farHut: HUT_COLLIDERS.map(sp => ({
        name: sp.name, dx: sp.dx, dz: sp.dz,
        shape: { kind: 'obb' as const, hw: sp.hw, hd: sp.hd },
        y0: sp.y0, y1: sp.y1, cls: sp.cls, material: sp.material,
        stepUp: sp.stepUp, nonSolidReason: sp.nonSolidReason,
        role: sp.role })),
    };
    const wood: RGB = [.20, .12, .06], woodPale: RGB = [.32, .21, .11],
      rope: RGB = [.38, .29, .16], dungC: RGB = [.16, .11, .06];

    const haystack = (add: Add) => {
      const pts = [[.02, 0], [1.42, 0], [1.62, .45], [1.48, 1.15], [1.12, 1.9],
        [.62, 2.55], [.16, 3.05], [.02, 3.2]].map(([x, y]) => new THREE.Vector2(x, y));
      const geo = new THREE.LatheGeometry(pts, 16);
      const p = geo.getAttribute('position'), col: number[] = [];
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x);
        const bulge = 1 + .045 * Math.sin(a * 7 + y * 2.6) + .03 * Math.sin(a * 13 - y * 4);
        p.setX(i, x * bulge); p.setZ(i, z * bulge);
        // Straw bands: pale dry top, darker settled base, streaky sides.
        const t = clamp01(y / 3.2), streak = .82 + .3 * fbm(a * 2.4 + 5, y * 1.3);
        const c = mix3([.42, .30, .13], [.74, .57, .26], t);
        col.push(c[0] * streak, c[1] * streak, c[2] * streak);
      }
      geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      geo.computeVertexNormals();
      add(geo, [1, 1, 1]);
      for (const [ry, rr] of [[.8, 1.58], [1.55, 1.3], [2.25, .9]] as const)
        add(new THREE.TorusGeometry(rr, .028, 5, 22), [.36, .27, .14],
          M(0, ry, 0, Math.PI / 2));
      add(new THREE.CylinderGeometry(.035, .05, .8, 6), wood, M(.06, 3.35, 0, 0, 0, .16));
    };
    const charpai = (add: Add) => {
      for (const sx of [-1, 1]) for (const sz of [-1, 1])
        add(new THREE.CylinderGeometry(.04, .055, .48, 7), wood,
          M(sx * .42, .24, sz * .88));
      for (const sx of [-1, 1])
        add(new THREE.BoxGeometry(.07, .09, 1.9), wood, M(sx * .45, .47, 0));
      for (const sz of [-1, 1])
        add(new THREE.BoxGeometry(.97, .09, .07), wood, M(0, .47, sz * .92));
      // Woven rope bed: crossing strips, faded red/blue border cords.
      for (let i = 0; i < 7; i++)
        add(new THREE.BoxGeometry(.06, .028, 1.8),
          i === 0 || i === 6 ? [.40, .11, .08] : rope, M(-.39 + i * .13, .515, 0));
      for (let i = 0; i < 13; i++)
        add(new THREE.BoxGeometry(.86, .024, .055),
          i % 4 === 0 ? [.16, .18, .22] : [.36, .27, .15],
          M(0, .5 + (i % 2) * .012, -.84 + i * .14));
    };
    const handpump = (add: Add) => {
      const iron: RGB = [.05, .14, .11], ironDark: RGB = [.10, .12, .11];
      add(new THREE.CylinderGeometry(.36, .42, .2, 12), [.52, .50, .45], M(0, .1, 0));
      add(new THREE.CylinderGeometry(.085, .11, 1.05, 10), iron, M(0, .68, 0));
      add(new THREE.BoxGeometry(.36, .3, .26), iron, M(0, 1.28, 0));
      add(new THREE.CylinderGeometry(.055, .07, .62, 8), iron, M(.3, 1.08, 0, 0, 0, -1.05));
      add(new THREE.CylinderGeometry(.05, .06, .3, 8), ironDark, M(.52, .86, 0));
      add(new THREE.CylinderGeometry(.028, .035, 1.2, 7), ironDark, M(-.44, 1.56, 0, 0, 0, 1.02));
      add(new THREE.SphereGeometry(.06, 8, 6), wood, M(-.88, 1.82, 0));
      add(new THREE.CylinderGeometry(.016, .016, .62, 5), ironDark, M(-.2, 1.18, .09, 0, 0, .5));
      add(new THREE.CylinderGeometry(.17, .13, .3, 11), [.30, .32, .34], M(.55, .15, .12));
      add(new THREE.CylinderGeometry(.15, .15, .03, 11), [.10, .18, .20], M(.55, .29, .12));
    };
    const dungStack = (add: Add) => {
      // Cakes leaning in rows as they dry, plus a flat stored pile.
      for (let row = 0; row < 3; row++) for (let k = 0; k < 4; k++)
        add(new THREE.CylinderGeometry(.27, .27, .07, 11),
          mix3(dungC, [.40, .28, .15], rand()),
          M((k - 1.5) * .5 + (rand() - .5) * .05, .3 + row * .43, row * .045,
            1.22 + (rand() - .5) * .12, 0, (rand() - .5) * .14, 1, 1, .92));
      for (let i = 0; i < 6; i++)
        add(new THREE.CylinderGeometry(.28, .28, .07, 11),
          mix3(dungC, [.38, .26, .14], rand()),
          M(.95 + (rand() - .5) * .14, .05 + i * .075, .25 + (rand() - .5) * .14,
            (rand() - .5) * .1, rand() * 3, (rand() - .5) * .1));
    };
    const crate = (add: Add) => {
      add(new THREE.BoxGeometry(.76, .56, .76), [.26, .18, .09], M(0, .3, 0));
      for (const y of [.13, .31, .49]) {
        for (const sz of [-1, 1])
          add(new THREE.BoxGeometry(.84, .11, .04), woodPale, M(0, y, sz * .4));
        for (const sx of [-1, 1])
          add(new THREE.BoxGeometry(.04, .11, .84), woodPale, M(sx * .4, y, 0));
      }
      for (const sx of [-1, 1]) for (const sz of [-1, 1])
        add(new THREE.BoxGeometry(.08, .62, .08), wood, M(sx * .39, .31, sz * .39));
      for (const sz of [-1, 1])
        add(new THREE.BoxGeometry(.86, .05, .09), wood, M(0, .61, sz * .39));
      for (const sx of [-1, 1])
        add(new THREE.BoxGeometry(.09, .05, .86), wood, M(sx * .39, .61, 0));
    };
    const sacks = (add: Add) => {
      const burlap: RGB = [.40, .30, .17];
      add(new THREE.SphereGeometry(.44, 11, 8), burlap, M(0, .34, 0, 0, .4, 0, 1, .8, .85));
      add(new THREE.CylinderGeometry(.1, .17, .22, 8), [.44, .34, .21], M(.03, .72, 0, 0, 0, .18));
      add(new THREE.SphereGeometry(.38, 11, 8), [.36, .26, .15],
        M(.62, .3, .3, 0, 1.2, 0, 1, .78, .85));
      add(new THREE.CylinderGeometry(.09, .15, .2, 8), burlap, M(.65, .63, .3, 0, 0, -.15));
    };

    // Drive24 haveli (merged props draw, +0 draws, ~3.4k tris): two-storey
    // limewash landmark, veranda+arches, jharokha, chhatris, chaupal
    // chabutra in front. Local frame: front = +z, ground y=0.
    // Drive126 compound: haveli2 specBoxes() draws every wall (outer
    // shell with darwaza gap, ground+upper partitions, lintels,
    // frames), gallery/upper floors, stairs, railing and tulsi in
    // this same merged draw (+0 draws). The shipped hall shell boxes
    // below are deleted where specBoxes replaces them — no coplanar
    // double walls. Roof is four slabs around the open courtyard.
    const haveli = (add: Add) => {
      const lime: RGB = [.78, .68, .50], terra: RGB = [.55, .24, .13],
        must: RGB = [.72, .50, .14], neem: RGB = [.16, .28, .14],
        post: RGB = [.48, .12, .08], dust: RGB = [.42, .32, .20],
        dark: RGB = [.05, .04, .03], brass: RGB = [.55, .38, .16],
        khaki: RGB = [.45, .42, .26];
      const B = (w: number, h: number, d: number, c: RGB,
        x: number, y: number, z: number, ry = 0, rx = 0) =>
        add(new THREE.BoxGeometry(w, h, d), c, M(x, y, z, rx, ry, 0));
      for (const bx of specBoxes())
        B(bx.w, bx.h, bx.d, bx.c as RGB, bx.x, bx.y, bx.z);
      B(16.6, .34, 13.6, dust, 0, .17, -3);             // compound plinth (.34 step-up contract)
      B(1.76, 3.4, .35, lime, 0, 5.2, 3.325);           // darwaza lintel 3.5..6.9
      // Roof slabs around the open courtyard x[-3.5,3.5] z[-5.5,.5].
      B(16, .25, 3, lime, 0, 6.9, 2);                   // front range roof
      B(16, .25, 4, lime, 0, 6.9, -7.5);                // back range roof
      B(4.5, .25, 6, lime, -5.75, 6.9, -2.5);           // west range roof
      B(4.5, .25, 6, lime, 5.75, 6.9, -2.5);            // east range roof
      B(15.3, .06, 6.3, dust, 0, .37, 0);               // interior floor
      B(2.2, .17, .7, dust, 0, .085, 3.95);             // door step
      // Terracotta dado as proud panels (was solid box across the door).
      B(7.28, 1.15, .1, terra, -4.44, 1.07, 3.53);
      B(7.28, 1.15, .1, terra, 4.44, 1.07, 3.53);
      B(16.16, 1.15, .1, terra, 0, 1.07, -9.53);        // back dado
      B(.1, 1.15, 13.16, terra, -8.03, 1.07, -3);       // west dado
      B(.1, 1.15, 13.16, terra, 8.03, 1.07, -3);        // east dado
      // String course + cornice as perimeter bands (never solid
      // slabs over the courtyard).
      for (const [w, d, x, z] of [[16.3, .3, 0, 3.5], [16.3, .3, 0, -9.5],
          [.3, 13.3, -8, -3], [.3, 13.3, 8, -3]] as const)
        B(w, .22, d, terra, x, 3.62, z);
      for (const [w, d, x, z] of [[16.5, .5, 0, 3.5], [16.5, .5, 0, -9.5],
          [.5, 13.5, -8, -3], [.5, 13.5, 8, -3]] as const)
        B(w, .3, d, terra, x, 6.95, z);
      B(15.2, .16, 1.9, terra, 0, 3.78, 4.05);          // veranda chhajja
      // Kangura parapet merlons, front/back/sides.
      for (let x = -7.5; x <= 7.51; x += 1) for (const mz of [3.55, -9.55])
        B(.45, .55, .18, lime, x, 7.37, mz);
      for (let z = -8.5; z <= 2.51; z += 1) for (const sx of [-1, 1])
        B(.18, .55, .45, lime, sx * 7.9, 7.37, z);
      // Corner chhatris (front + back pairs): columns + dome + finial.
      for (const sx of [-1, 1]) for (const cz2 of [2.9, -8.9]) {
        for (const ox of [-.55, .55]) for (const oz of [-.55, .55])
          add(new THREE.CylinderGeometry(.09, .11, 1.1, 7), lime,
            M(sx * 7.2 + ox, 7.65, cz2 + oz));
        B(1.7, .14, 1.7, terra, sx * 7.2, 8.27, cz2);
        add(new THREE.SphereGeometry(.88, 12, 7, 0, Math.PI * 2, 0, Math.PI / 2),
          terra, M(sx * 7.2, 8.34, cz2, 0, 0, 0, 1, .82, 1));
        add(new THREE.SphereGeometry(.13, 8, 6), brass, M(sx * 7.2, 9.18, cz2));
      }
      // Veranda: 6 columns, capitals, arches between (torus upper half).
      for (let i = 0; i < 6; i++) {
        const x = -6.25 + i * 2.5;
        add(new THREE.CylinderGeometry(.14, .17, 3.0, 9), lime, M(x, 2.0, 4.3));
        B(.44, .22, .44, terra, x, 3.58, 4.3);
        B(.4, .3, .4, dust, x, .65, 4.3);
        if (i < 5) add(new THREE.TorusGeometry(1.25, .11, 6, 14, Math.PI),
          lime, M(x + 1.25, 2.42, 4.3));
      }
      // Centre door: real hinged leaves in main.ts (Drive60 w08 B/tap);
      // Drive63 lane10 removed the static flat leaves that duplicated
      // them (visible twice open, still flat when shut). Toran stays.
      B(2.5, .3, .18, must, 0, 3.62, 3.56);             // lintel band
      for (let i = 0; i < 9; i++)                        // marigold toran
        add(new THREE.SphereGeometry(.09, 7, 5), i % 2 ? post : must,
          M(-1 + i * .25, 3.38 - Math.sin(i / 8 * Math.PI) * .16, 3.66));
      // Windows: dark recess + neem shutters + frame + mini-chhajja.
      const win = (x: number, y: number, w: number, h: number) => {
        B(w + .24, h + .24, .1, terra, x, y, 3.52);       // B11 frame front 3.57 (7cm)
        B(w, h, .12, dark, x, y, 3.59);                   // B11 dark front 3.65 (8cm over frame, was 4cm)
        B(w * .46, h * .94, .06, neem, x - w * .26, y, 3.70); // B11 shutter front 3.73 (8cm over dark, was 5cm)
        B(w * .46, h * .94, .06, neem, x + w * .26, y, 3.70, .45); // one ajar
        B(w + .5, .12, .55, terra, x, y + h / 2 + .2, 3.72);
      };
      for (const x of [-5, -2.5, 2.5, 5]) win(x, 2.15, 1.1, 1.6);   // ground
      for (const x of [-6.25, -3.75, 3.75, 6.25]) win(x, 5.25, 1.0, 1.5); // upper
      for (const sx of [-1, 1]) for (const z of [-7.5, -4, -1.8, 1.8]) { // sides
        B(.12, 1.5, 1.0, dark, sx * 8.03, 2.6, z);
        B(.12, 1.3, .9, dark, sx * 8.03, 5.3, z);
      }
      // Centre jharokha: platform, brackets, railing, canopy dome.
      B(2.7, .18, 1.05, terra, 0, 4.42, 4.02);
      for (const ox of [-1, 0, 1]) B(.16, 1.0, .16, dust, ox, 3.95, 3.85, 0, .65);
      B(1.5, 2.1, .12, dark, 0, 5.5, 3.56);             // B11 jharokha recess front 3.62
      for (let i = 0; i < 7; i++) B(.07, .62, .07, khaki, -1.2 + i * .4, 4.82, 4.5);
      B(2.7, .09, .09, khaki, 0, 5.16, 4.5);
      B(3.0, .15, 1.3, terra, 0, 6.32, 4.05);
      add(new THREE.SphereGeometry(1.05, 12, 7, 0, Math.PI * 2, 0, Math.PI / 2),
        terra, M(0, 6.4, 4.05, 0, 0, 0, 1.35, .62, 1));
      add(new THREE.SphereGeometry(.11, 8, 6), brass, M(0, 7.12, 4.05));
      // Roof life: sintex tank + dish. East clothesline (yard detail).
      add(new THREE.CylinderGeometry(.78, .78, 1.15, 12), [.04, .07, .05],
        M(-5.5, 7.68, -7.6));
      add(new THREE.ConeGeometry(.85, .3, 12), [.06, .09, .06], M(-5.5, 8.4, -7.6));
      add(new THREE.CylinderGeometry(.04, .04, 1.0, 6), khaki, M(5.8, 7.6, -8));
      add(new THREE.ConeGeometry(.58, .26, 12), [.5, .5, .47],
        M(5.8, 8.2, -7.85, 1.05));
      for (const sz of [-1, 1])
        add(new THREE.CylinderGeometry(.035, .045, 2.6, 6), dust, M(9.4, 1.3, sz * 2));
      B(.03, .03, 4.0, dark, 9.4, 2.52, 0);
      B(.04, .95, 1.15, must, 9.4, 2.0, -1.25);
      B(.04, .8, .95, post, 9.4, 2.08, .1);
      B(.04, .9, 1.05, [.62, .58, .46], 9.4, 2.02, 1.35);
      // Chaupal chabutra in front + centre steps (collider in P0d).
      B(10.4, .32, 3.4, dust, 0, .16, 6.7);
      B(10.55, .14, 3.55, terra, 0, .07, 6.7);
      // Drive126 porch-ramp step tiers at the darwaza bay.
      B(3.4, .213, .4, dust, 0, .1065, 8.6);
      B(3.8, .107, .4, dust, 0, .0535, 9.0);
      // Drive34 interior dressing: the hall was bare lime planes
      // (inner faces x=+-7.65, z=+-3.15, floor top .40, ceiling
      // underside 3.51 = string-course slab). Same merged props
      // draw (+0 draws), existing box/cylinder/cone geometry only,
      // every panel >=.03 thick and proud of its wall face (no
      // coplanar decals, no new GLB/fetch). Centre aisle x -1..1
      // door->back kept clear; furniture colliders in place() below;
      // Dakghar interior + its camera clamp untouched.
      const woodI: RGB = [.30, .19, .10], woodPaleI: RGB = [.46, .32, .17],
        creamI: RGB = [.82, .72, .52], indigo: RGB = [.17, .23, .40],
        limeDark: RGB = [.68, .56, .39];
      // Terracotta dado + wood skirting cap + mustard/post frieze
      // on all four inner faces (front dado split around the door
      // gap and the open leaves at x=+-1.35).
      // Drive126: back dressing moves to the back-range courtyard
      // face (z=-5.5 wall); the old hall back wall at z=-3.325 is gone.
      B(11.15, .92, .08, terra, 2.075, .86, -5.41);
      B(11.15, .07, .11, woodI, 2.075, 1.355, -5.395);
      B(11.15, .30, .06, must, 2.075, 3.18, -5.42);
      B(11.15, .09, .06, post, 2.075, 2.96, -5.42);
      B(15.3, .30, .06, must, 0, 3.18, 3.12);
      B(15.3, .09, .06, post, 0, 2.96, 3.12);
      for (const sx of [-1, 1]) {
        B(.08, .92, 6.3, terra, sx * 7.61, .86, 0);
        B(.11, .07, 6.3, woodI, sx * 7.595, 1.355, 0);
        B(5.75, .92, .08, terra, sx * 4.775, .86, 3.11);
        B(5.75, .07, .11, woodI, sx * 4.775, 1.355, 3.095);
        B(.06, .30, 6.3, must, sx * 7.62, 3.18, 0);
        B(.06, .09, 6.3, post, sx * 7.62, 2.96, 0);
      }
      // Pilasters break the remaining beige spans (back + sides).
      for (const px of [-3, 0, 3])
        B(.30, 3.11, .07, limeDark, px, 1.955, -5.415);
      for (const sx of [-1, 1]) for (const pz of [-3, 0, 3])
        B(.07, 3.11, .30, limeDark, sx * 7.615, 1.955, pz);
      // Ceiling beams/panels: front range only (courtyard is open sky).
      for (const bx of [-6, -3, 0, 3, 6]) B(.24, .26, 2.65, woodI, bx, 3.38, 1.825);
      for (const bx of [-4.5, -1.5, 1.5, 4.5])
        B(2.66, .05, 2.6, creamI, bx, 3.485, 1.825);
      // Interior window frames + closed neem shutters, aligned with
      // the exterior windows (front x=+-2.5/+-5 y2.15, sides z=+-1.8
      // y2.6): from inside these walls were blank lime.
      for (const wx of [-5, -2.5, 2.5, 5]) {
        B(1.36, 1.86, .07, woodI, wx, 2.15, 3.115);
        for (const sx of [-1, 1]) B(.56, 1.62, .05, neem, wx + sx * .29, 2.15, 3.085);
        for (const sy of [1.72, 2.58]) B(1.14, .07, .04, woodPaleI, wx, sy, 3.05);
        B(1.5, .09, .16, woodPaleI, wx, 1.18, 3.08);
      }
      for (const sx of [-1, 1]) for (const wz of [-1.8, 1.8]) {
        B(.07, 1.74, 1.26, woodI, sx * 7.615, 2.6, wz);
        for (const sz of [-1, 1]) B(.05, 1.5, .54, neem, sx * 7.585, 2.6, wz + sz * .28);
        B(.16, .09, 1.4, woodPaleI, sx * 7.58, 1.68, wz);
      }
      // Charpais against both side walls: legs, woven banded top,
      // folded blanket, pillow (true 3D, not a slab).
      const charpaiI = (cx: number, cz: number, blanket: RGB) => {
        for (const ox of [-.42, .42]) for (const oz of [-.88, .88])
          B(.09, .40, .09, woodI, cx + ox, .60, cz + oz);
        B(.98, .09, 1.98, khaki, cx, .825, cz);
        for (const ox of [-.46, .46]) B(.07, .14, 1.98, woodI, cx + ox, .80, cz);
        for (let i = 0; i < 5; i++)
          B(.90, .03, .16, i % 2 ? must : post, cx, .885, cz - .72 + i * .36);
        B(.86, .08, .72, blanket, cx, .91, cz + .48);
        B(.62, .13, .34, creamI, cx, .935, cz - .74);
      };
      charpaiI(-7.02, -1.15, indigo);
      charpaiI(7.02, 1.05, post);
      // Almari (back-east): carcass, inset doors, brass knobs,
      // cornice + plinth.
      B(2.2, 2.3, .55, woodI, 5.6, 1.55, -2.87);
      for (const sx of [-1, 1]) {
        B(.96, 2.02, .05, woodPaleI, 5.6 + sx * .53, 1.52, -2.575);
        B(.07, .07, .07, brass, 5.6 + sx * .10, 1.52, -2.53);
      }
      B(2.36, .13, .64, woodI, 5.6, 2.765, -2.87);
      B(2.3, .16, .6, woodI, 5.6, .48, -2.87);
      // Open shelf (back-west): uprights, 3 boards, brass/terra
      // pots, folded cloth, book row, quilts.
      for (const sx of [-1, 1]) B(.08, 2.2, .5, woodI, -5.4 + sx, 1.5, -2.9);
      B(2.08, .09, .52, woodI, -5.4, 2.645, -2.9);
      for (const sy of [.72, 1.32, 1.92]) B(1.96, .07, .46, woodPaleI, -5.4, sy, -2.9);
      add(new THREE.CylinderGeometry(.15, .18, .34, 10), brass, M(-5.95, .925, -2.9));
      add(new THREE.CylinderGeometry(.13, .16, .30, 10), terra, M(-5.5, .905, -2.9));
      B(.55, .11, .36, indigo, -4.85, .81, -2.9);
      B(.5, .11, .34, must, -4.85, .92, -2.9);
      for (let i = 0; i < 5; i++)
        B(.09, .42, .30, [post, indigo, must, neem, terra][i], -6.05 + i * .13, 1.565, -2.9);
      add(new THREE.CylinderGeometry(.10, .13, .26, 10), brass, M(-4.85, 1.485, -2.9));
      B(.72, .16, .40, post, -5.75, 2.035, -2.9);
      B(.66, .14, .38, creamI, -5.75, 2.185, -2.9);
      // Trunk (sandook) back-centre-west + chauki table east of rug.
      B(1.5, .6, .62, woodI, -2.9, .70, -2.78);
      B(1.58, .11, .68, woodPaleI, -2.9, 1.055, -2.78);
      for (const sx of [-1, 1]) B(.09, .72, .70, dark, -2.9 + sx * .5, .74, -2.78);
      B(.16, .2, .05, brass, -2.9, .88, -2.44);
      B(1.15, .08, .75, woodPaleI, 2.7, .98, -.7);
      for (const ox of [-.48, .48]) for (const oz of [-.28, .28])
        B(.08, .56, .08, woodI, 2.7 + ox, .68, -.7 + oz);
      B(.42, .07, .30, post, 2.45, 1.055, -.75);
      B(.36, .06, .26, creamI, 2.45, 1.12, -.75);
      add(new THREE.CylinderGeometry(.09, .12, .24, 10), brass, M(3.05, 1.14, -.62));
      // Framed paintings (back-range courtyard wall) + calendar posters (front wall,
      // between windows): frame/canvas/motif layers, each proud.
      for (const [px, c1] of [[-1.8, indigo], [1.8, must]] as const) {
        B(1.08, 1.38, .06, woodI, px, 2.25, -5.42);
        B(.92, 1.22, .04, creamI, px, 2.25, -5.385);
        B(.92, .34, .03, c1, px, 2.62, -5.36);
        B(.5, .5, .03, post, px, 2.02, -5.36);
      }
      for (const sx of [-1, 1]) {
        B(.72, 1.0, .05, creamI, sx * 3.75, 2.2, 3.125);
        B(.72, .24, .04, post, sx * 3.75, 2.58, 3.09);
        B(.5, .08, .04, indigo, sx * 3.75, 2.18, 3.09);
        B(.5, .08, .04, must, sx * 3.75, 1.98, 3.09);
      }
      // Layered rug centre + hanging lamp over it (shade bottom
      // 2.77, clear of heads; bulb colour matches Dakghar lamp).
      B(4.7, .03, 3.3, post, 0, .415, -.25);
      B(4.3, .032, 2.9, creamI, 0, .416, -.25);
      B(3.8, .034, 2.4, indigo, 0, .417, -.25);
      B(.04, .55, .04, dark, 0, 3.24, -.25);
      add(new THREE.ConeGeometry(.34, .3, 12), terra, M(0, 2.92, -.25));
      add(new THREE.SphereGeometry(.11, 10, 8), [1.2, 1.0, .62], M(0, 2.74, -.25));
    };
    // Dakghar forecourt (Drive25 W20, merged props +0 draws): post-red
    // pillar postbox, parcel/mail-bag stacks, apron slab + steps.
    // Local frame = world offset from ring (-18,50); door path x -19..-17 clear.
    const forecourt = (add: Add) => {
      const post: RGB = [.48, .12, .08], dark: RGB = [.05, .04, .03],
        cream: RGB = [.78, .68, .50], slab: RGB = [.45, .35, .22];
      add(new THREE.BoxGeometry(10, .12, 2.6), slab, M(0, .06, -.1)); // apron, front face z=48.48
      add(new THREE.BoxGeometry(3, .09, .55), slab, M(0, .045, 1.45));
      add(new THREE.BoxGeometry(3, .09, .55), slab, M(0, .13, 1.0));
      // Pillar postbox at (-14.5,52.5)
      add(new THREE.CylinderGeometry(.30, .34, 1.1, 14), post, M(3.5, .55, 2.5));
      add(new THREE.SphereGeometry(.31, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), dark, M(3.5, 1.1, 2.5));
      add(new THREE.BoxGeometry(.4, .07, .06), dark, M(3.5, .92, 2.83)); // slot (B11 front 2.86 vs drum 2.80)
      add(new THREE.BoxGeometry(.34, .22, .04), cream, M(3.5, .62, 2.85)); // plate (B11 front 2.87)
      add(new THREE.CylinderGeometry(.38, .42, .12, 14), dark, M(3.5, .06, 2.5));
      // Drive64 lane18: parcel stack + mail bags are NO LONGER
      // static soup here — they are dynamic knockable props
      // (parcelStack/mailBagStack builders below, same geometry
      // recentred on their collider centres) so the visual moves
      // when knocked instead of light gaadi wall-stopping on
      // cardboard/burlap and heavy ones scrubbing through it.
    };
    // Local frame = collider centre; world centres (-21.2,49.85)
    // parcels / (-15.45,49.95) mail bags (forecourt -18,50 + spec
    // dx/dz). Geometry identical to the old static forecourt.
    const parcelStack = (add: Add) => {
      const post: RGB = [.48, .12, .08], parcel: RGB = [.52, .40, .24];
      const parcels: [number, number, number, number][] = [
        [-3.5, .34, -.4, .1], [-2.85, .32, -.3, -.2], [-3.2, .74, -.35, .3],
        [-3.6, .3, .25, .5], [-3.0, .67, .15, -.1], [-3.3, 1.07, -.2, .15]];
      for (const [px, py, pz, ry] of parcels) {
        add(new THREE.BoxGeometry(.62, .42, .5), parcel,
          M(px + 3.2, py, pz + .15, 0, ry, 0));
        add(new THREE.BoxGeometry(.70, .09, .58), post,
          M(px + 3.2, py + .1, pz + .15, 0, ry, 0)); // B11 stripe 4cm proud
      }
    };
    const mailBagStack = (add: Add) => {
      const bag: RGB = [.42, .36, .22];
      // Drive35 positions (shifted -.75x/-.15z vs GLB postbox/kirana).
      for (const [px, pz, ry] of [[2.25, -.55, .4], [2.9, -.35, 1.2], [2.55, .15, 2.1]] as const) {
        add(new THREE.SphereGeometry(.42, 11, 8), bag,
          M(px - 2.55, .34, pz + .05, 0, ry, 0, 1, .82, .88));
        add(new THREE.CylinderGeometry(.1, .17, .22, 8), bag,
          M(px - 2.55, .72, pz + .05, 0, 0, .15));
      }
    };
    // South village (shop/houses), north + flank houses. All >=6 m from a
    // building centre and well clear of the road band and spawn.
    const builders: Record<string, (add: Add) => void> =
      { haystack, charpai, handpump, dungStack, crate, sacks,
        parcels: parcelStack, mailbags: mailBagStack };
    // Drive62 lane04: crate/sacks/charpai are dynamic (InstancedMesh
    // below), not merged soup. Their builders use no rand(), so the
    // static props' rand sequence is unchanged. Seat charpais reset
    // home sooner (static seat anchors, seats.ts).
    const DYN_KINDS: PropKind[] = ['crate', 'sacks', 'charpai',
      'parcels', 'mailbags']; // Drive64 lane18 +dakghar stacks
    const dynCount: Record<string, number> = {};
    propStates.length = 0;
    const addDynState = (kind: PropKind, id: string, x: number, z: number,
      ry: number, s: number, y: number, spec: LocalSpec, entity?: string) => {
      const idx = dynCount[kind] ?? 0; dynCount[kind] = idx + 1;
      propStates.push(makeProp(kind, id, x, z, { homeY: y, yaw: ry,
        scale: s, idx,
        colDx: (spec.dx ?? 0) * s, colDz: (spec.dz ?? 0) * s,
        colHw: spec.shape.kind === 'obb' ? spec.shape.hw * s : .32,
        colHd: spec.shape.kind === 'obb' ? spec.shape.hd * s : .32,
        top: (spec.y1 - spec.y0) * s,
        resetT: entity?.startsWith('seat:') ? 12 : undefined }));
    };
    for (const pr of PROP_SPOTS) {
      const specs = PROP_SPECS[pr.kind].map(sp => ({ ...sp,
        entity: pr.kind === 'charpai' && pr.y
          ? (pr.x < 0 ? 'seat:chaupal-west' : 'seat:chaupal-east') : sp.entity }));
      const dyn = DYN_KINDS.includes(pr.kind as PropKind);
      place(`${pr.kind}@${pr.x},${pr.z}`, pr.x, pr.z, pr.ry, pr.s, specs,
        dyn ? () => {} : builders[pr.kind], pr.y ?? 0);
      if (dyn) addDynState(pr.kind as PropKind,
        `${pr.kind}@${pr.x},${pr.z}:${specs[0].name}`,
        pr.x, pr.z, pr.ry, pr.s, pr.y ?? 0, specs[0], specs[0].entity);
    }
    // Stacked crate rests on the crate below it: knock the lower
    // one away (or the upper off) and the upper falls (stepProp).
    for (const c of propStates) if (c.kind === 'crate' && c.homeY > 0) {
      const sup = propStates.find(k => k !== c && k.kind === 'crate'
        && k.homeY === 0
        && Math.hypot(k.homeX - c.homeX, k.homeZ - c.homeZ) < 1);
      if (sup) c.supportId = sup.id;
    }
    // Drive126 haveli compound colliders: generated from haveli2
    // ALL_WALLS (outer + ground/upper partitions, door gaps cut) and
    // SUPPORTS (gallery/upper floors, stair treads, railing, tulsi)
    // so visual = collider by construction. The 1.76m darwaza gap
    // is a registered opening (probe door row); internal door leaves
    // are dynamic in main.ts (HAVELI_LEAVES).
    place('haveli', HAVELI.x, HAVELI.z, 0, 1, [
      { name: 'plinth', dz: -3.15, shape: { kind: 'obb', hw: 8.3, hd: 6.65 },
        y0: 0, y1: .34, cls: 'steppable', material: 'mud', stepUp: .35 },
      { name: 'plinth-front-w', dx: -5, dz: 3.65, shape: { kind: 'obb', hw: 3.3, hd: .15 },
        y0: 0, y1: .34, cls: 'steppable', material: 'mud', stepUp: .35 },
      { name: 'plinth-front-e', dx: 5, dz: 3.65, shape: { kind: 'obb', hw: 3.3, hd: .15 },
        y0: 0, y1: .34, cls: 'steppable', material: 'mud', stepUp: .35 },
      { name: 'plinth-bay', dz: 3.65, shape: { kind: 'obb', hw: 1.7, hd: .15 },
        y0: 0, y1: .34, cls: 'steppable', material: 'mud', stepUp: .35,
        role: 'porch-ramp' },
      // Drive66 lane04: interior floor slab support (visual top
      // .40); without it feet sank 6cm to the plinth top .34.
      { name: 'floor', dz: -3, shape: { kind: 'obb', hw: HAVELI_FLOOR.hw,
          hd: HAVELI_FLOOR.hd },
        y0: .34, y1: HAVELI_FLOOR.top, cls: 'steppable',
        material: 'mud', stepUp: .35 },
      ...ALL_WALLS.map((w): LocalSpec => ({
        name: `wall-${w.id}`, dx: (w.x0 + w.x1) / 2,
        dz: (w.z0 + w.z1) / 2,
        shape: { kind: 'obb', hw: (w.x1 - w.x0) / 2,
          hd: (w.z1 - w.z0) / 2 },
        y0: w.y0, y1: w.y1, cls: 'hard', material: 'brick' })),
      ...SUPPORTS.map((s): LocalSpec => ({
        name: `sup-${s.id}`, dx: (s.x0 + s.x1) / 2,
        dz: (s.z0 + s.z1) / 2,
        shape: { kind: 'obb', hw: (s.x1 - s.x0) / 2,
          hd: (s.z1 - s.z0) / 2 },
        y0: s.y0, y1: s.y1, cls: s.cls, material: 'concrete',
        stepUp: s.stepUp })),
      ...ALL_DOORS.filter(d => d.id !== 'darwaza').map((d): LocalSpec => {
        const upper = UPPER_DOORS.includes(d);
        const y0 = (upper ? UPPER_Y : FLOOR_Y) + d.height;
        return { name: `lintel-${d.id}`, dx: d.x, dz: d.z,
          shape: { kind: 'obb',
            hw: d.wall === 'x' ? d.width / 2 : .09,
            hd: d.wall === 'z' ? d.width / 2 : .09 },
          y0, y1: upper ? CEIL_Y : UPPER_Y, cls: 'nonSolid',
          material: 'brick',
          nonSolidReason: 'haveli door lintel above head clearance' };
      }),
      { name: 'lintel', dz: 3.325, shape: { kind: 'obb', hw: .88, hd: .175 },
        y0: 3.5, y1: 6.9, cls: 'nonSolid', material: 'brick',
        nonSolidReason: 'door lintel above 3.5m head clearance' },
      { name: 'roof', dz: -3, shape: { kind: 'obb', hw: 8.25, hd: 6.75 },
        y0: 6.9, y1: 9.3, cls: 'nonSolid', material: 'brick',
        nonSolidReason: 'cornice/parapet/chhatri roof furniture overhead' },
      // door leaves: dynamic colliders in main.ts (Drive63 lane10
      // removed static duplicates; shut leaf blocks, open clears).
      { name: 'door-step', dz: 3.95, shape: { kind: 'obb', hw: 1.1, hd: .35 },
        y0: 0, y1: .17, cls: 'steppable', material: 'mud', stepUp: .35 },
      { name: 'interior', dz: -3, shape: { kind: 'obb', hw: 7.65, hd: 6.15 },
        y0: .34, y1: 3, cls: 'trigger', material: 'brick',
        entity: 'haveli-interior' },
      ...[-6.25, -3.75, -1.25, 1.25, 3.75, 6.25].map((cx, i): LocalSpec => ({
        name: `veranda-column-${i}`, dx: cx, dz: 4.3,
        shape: { kind: 'circle', r: .17 }, y0: 0, y1: 3.5,
        cls: 'hard', material: 'brick' })),
      { name: 'veranda-roof', dz: 4.05, shape: { kind: 'obb', hw: 7.6, hd: .95 },
        y0: 3.6, y1: 3.95, cls: 'nonSolid', material: 'brick',
        nonSolidReason: 'veranda chhajja overhead, columns block below' },
      { name: 'jharokha', dz: 4.02, shape: { kind: 'obb', hw: 1.35, hd: .55 },
        y0: 4.3, y1: 6.9, cls: 'nonSolid', material: 'brick',
        nonSolidReason: 'jharokha balcony overhead' },
      { name: 'chabutra-w', dx: -3.45, dz: 6.7, shape: { kind: 'obb', hw: 1.75, hd: 1.7 },
        y0: 0, y1: .32, cls: 'steppable', material: 'mud', stepUp: .35,
        entity: 'chaupal' },
      { name: 'chabutra-e', dx: 3.45, dz: 6.7, shape: { kind: 'obb', hw: 1.75, hd: 1.7 },
        y0: 0, y1: .32, cls: 'steppable', material: 'mud', stepUp: .35,
        entity: 'chaupal' },
      { name: 'chabutra-bay', dz: 6.7, shape: { kind: 'obb', hw: 1.7, hd: 1.7 },
        y0: 0, y1: .32, cls: 'steppable', material: 'mud', stepUp: .35,
        entity: 'chaupal', role: 'porch-ramp' },
      { name: 'chabutra-step-2', dz: 8.6, shape: { kind: 'obb', hw: 1.7, hd: .2 },
        y0: 0, y1: .213, cls: 'steppable', material: 'mud', stepUp: .35,
        role: 'porch-ramp' },
      { name: 'chabutra-step-1', dz: 9.0, shape: { kind: 'obb', hw: 1.9, hd: .2 },
        y0: 0, y1: .107, cls: 'steppable', material: 'mud', stepUp: .35,
        role: 'porch-ramp' },
      // Drive67 lane10: thin poles snap for a gaadi (breakaway),
      // hero/NPC still blocked. Same law as curve signs.
      { name: 'clothesline-pole-l', dx: 9.4, dz: -2, shape: { kind: 'circle', r: .045 },
        y0: 0, y1: 2.6, cls: 'hard', material: 'wood', role: 'breakaway' },
      { name: 'clothesline-pole-r', dx: 9.4, dz: 2, shape: { kind: 'circle', r: .045 },
        y0: 0, y1: 2.6, cls: 'hard', material: 'wood', role: 'breakaway' },
      { name: 'clothes', shape: { kind: 'capsule', ax: 9.4, az: -2, bx: 9.4, bz: 2, r: .06 },
        y0: 1.5, y1: 2.5, cls: 'soft', material: 'cloth' },
      // Drive34 interior furniture colliders = visuals above
      // (local frame; floor top .40). Wall panels/frieze/pilasters/
      // shutters are flush dressing on the existing wall colliders.
      { name: 'charpai-w', dx: -7.02, dz: -1.15, shape: { kind: 'obb', hw: .52, hd: 1.02 },
        y0: .4, y1: .95, cls: 'climbable', material: 'wood', stepUp: .55, role: 'smallprop' },
      { name: 'charpai-e', dx: 7.02, dz: 1.05, shape: { kind: 'obb', hw: .52, hd: 1.02 },
        y0: .4, y1: .95, cls: 'climbable', material: 'wood', stepUp: .55, role: 'smallprop' },
      { name: 'almari', dx: 5.6, dz: -2.87, shape: { kind: 'obb', hw: 1.18, hd: .32 },
        y0: .4, y1: 2.83, cls: 'hard', material: 'wood' },
      { name: 'shelf', dx: -5.4, dz: -2.9, shape: { kind: 'obb', hw: 1.06, hd: .28 },
        y0: .4, y1: 2.69, cls: 'hard', material: 'wood' },
      { name: 'trunk', dx: -2.9, dz: -2.78, shape: { kind: 'obb', hw: .79, hd: .36 },
        y0: .4, y1: 1.11, cls: 'hard', material: 'wood', role: 'smallprop' },
      { name: 'chauki', dx: 2.7, dz: -.7, shape: { kind: 'obb', hw: .6, hd: .4 },
        y0: .4, y1: 1.02, cls: 'hard', material: 'wood', role: 'smallprop' },
      { name: 'rug', dz: -.25, shape: { kind: 'obb', hw: 2.35, hd: 1.65 },
        y0: .4, y1: .44, cls: 'nonSolid', material: 'rope',
        nonSolidReason: 'rug over interior floor; floor/plinth carry support' },
      { name: 'lamp', dz: -.25, shape: { kind: 'circle', r: .34 },
        y0: 2.63, y1: 3.51, cls: 'nonSolid', material: 'iron',
        nonSolidReason: 'hanging lamp overhead, shade bottom 2.77m' },
      { name: 'beams', dz: 1.825, shape: { kind: 'obb', hw: 7.65, hd: 1.325 },
        y0: 3.25, y1: 3.51, cls: 'nonSolid', material: 'wood',
        nonSolidReason: 'ceiling beams/panels overhead, walls block below' },
    ], haveli);
    registerOpening({ id: 'haveli-door', x: HAVELI.x, z: HAVELI.z + 3.5,
      dirX: 0, dirZ: -1, width: 1.76, sillY: HAVELI_FLOOR.top });
    place('dakghar-forecourt', -18, 50, 0, 1, [
      { name: 'apron', dz: -.1, shape: { kind: 'obb', hw: 5, hd: 1.3 },
        y0: 0, y1: .12, cls: 'steppable', material: 'concrete', stepUp: .35 },
      { name: 'step-1', dz: 1.45, shape: { kind: 'obb', hw: 1.5, hd: .275 },
        y0: 0, y1: .09, cls: 'steppable', material: 'concrete', stepUp: .35 },
      { name: 'step-2', dz: 1.0, shape: { kind: 'obb', hw: 1.5, hd: .275 },
        y0: 0, y1: .175, cls: 'steppable', material: 'concrete', stepUp: .35 },
      { name: 'postbox', dx: 3.5, dz: 2.5, shape: { kind: 'circle', r: .42 },
        y0: 0, y1: 1.41, cls: 'hard', material: 'iron',
        entity: 'interact:postbox' },
      // Drive64 lane18: knockable dynamic (visual = parcelStack/
      // mailBagStack instanced meshes below, collider follows).
      { name: 'parcels', dx: -3.2, dz: -.15, shape: { kind: 'obb', hw: .75, hd: .6 },
        y0: 0, y1: 1.28, cls: 'hard', material: 'cardboard',
        vehiclePushable: true, knockable: true },
      { name: 'mail-bags', dx: 2.55, dz: -.05, shape: { kind: 'obb', hw: .85, hd: .55 },
        y0: 0, y1: .85, cls: 'hard', material: 'burlap',
        vehiclePushable: true, knockable: true },
    ], forecourt);
    // State origin = collider/visual centre (tip pivot), so the
    // addDynState spec carries dx/dz 0 unlike the place() spec.
    addDynState('parcels', 'dakghar-forecourt:parcels', -21.2, 49.85,
      0, 1, 0, { name: 'parcels', shape: { kind: 'obb', hw: .75, hd: .6 },
        y0: 0, y1: 1.28, cls: 'hard', material: 'cardboard' });
    addDynState('mailbags', 'dakghar-forecourt:mail-bags', -15.45, 49.95,
      0, 1, 0, { name: 'mail-bags', shape: { kind: 'obb', hw: .85, hd: .55 },
        y0: 0, y1: .85, cls: 'hard', material: 'burlap' });
    // Dadi's charpai: climbable seat entity (was r=0 walk-through).
    // Dialogue walk-to mark must target beside the seat, not through it.
    place('charpai-dadi@-11,54', -11, 54, Math.PI / 2, 1,
      PROP_SPECS.charpai.map(sp => ({ ...sp, entity: 'seat:dadi' })), () => {});
    addDynState('charpai', 'charpai-dadi@-11,54:bed', -11, 54, Math.PI / 2,
      1, 0, PROP_SPECS.charpai[0], 'seat:dadi');
    // Drive62 lane04 dynamic visuals: one InstancedMesh per kind
    // (crate x6, sacks x3, charpai x4 = +3 draws +3 shadow; their
    // ~4.5k tris leave the chunked soup). Template = the SAME
    // builder output baked at origin (colour noise at local coords,
    // so instances share the tint pattern — per-instance tint
    // breaks the repetition). Material matches propsMat below.
    // Initial matrices land via updateRoadProps(0) at the cones.
    propMeshes.clear();
    for (const kind of DYN_KINDS) {
      const parts: THREE.BufferGeometry[] = [];
      const addLocal: Add = (geo, c, m = new THREE.Matrix4()) => {
        const g = geo.index ? geo.toNonIndexed() : geo;
        g.applyMatrix4(m);
        const pp = g.getAttribute('position'), old = g.getAttribute('color');
        const col: number[] = [];
        for (let i = 0; i < pp.count; i++) {
          const n = .9 + .18 * fbm(pp.getX(i) * 1.7 + pp.getY(i) * 2.3,
            pp.getZ(i) * 1.7);
          const b: RGB = old ? [old.getX(i), old.getY(i), old.getZ(i)]
            : [1, 1, 1];
          col.push(...themeGradePropsRGB(
            c[0] * b[0] * n, c[1] * b[1] * n, c[2] * b[2] * n)); // lane15: knockables match the static soup they left
        }
        g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
        parts.push(g);
      };
      builders[kind](addLocal);
      const tPos: number[] = [], tNor: number[] = [], tCol: number[] = [];
      for (const g of parts) {
        for (const v of g.getAttribute('position').array) tPos.push(v);
        for (const v of g.getAttribute('normal').array) tNor.push(v);
        for (const v of g.getAttribute('color').array) tCol.push(v);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(tPos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(tNor, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(tCol, 3));
      const mesh = new THREE.InstancedMesh(geo,
        themeMaterial('plaster', { name: 'theme-plaster-knockable' }), // lane15
        dynCount[kind] ?? 0);
      mesh.name = `knockable-${kind}`;
      mesh.castShadow = true; mesh.receiveShadow = true;
      // Drive70 lane16: cull via instance-covering boundingSphere
      // (updateRoadProps refreshes it whenever a prop moves).
      const tint = new THREE.Color();
      for (const st of propStates) if (st.kind === kind) {
        const h = hash2(st.homeX * 3.1, st.homeZ * 2.7);
        tint.setRGB(.88 + .2 * h, .86 + .18 * h, .84 + .16 * h);
        mesh.setColorAt(st.idx, tint);
      }
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      propMeshes.set(kind, mesh);
      scene.add(mesh);
    }


    // Drive32 w70 remaining Haryana detail (w61 audit minus v07 pack:
    // hookah/peepal-ring/johad/tubewell are v07's). All merged into
    // this props draw (+0 draws, ~3.9k tris) except the kirana sign
    // canvas (+1 draw, 2 tris). No rand(): existing props never shift.
    const ironG: RGB = [.07, .24, .14], ironR: RGB = [.42, .14, .08],
      conc: RGB = [.55, .52, .45], brickC: RGB = [.50, .29, .17],
      mudC: RGB = [.40, .30, .18], strawC: RGB = [.62, .48, .22],
      waterC: RGB = [.30, .48, .44], blackC: RGB = [.04, .06, .05];
    const BX = (add: Add) => (w: number, h: number, d: number, c: RGB,
      x: number, y: number, z: number, ry = 0, rx = 0, rz = 0) =>
      add(new THREE.BoxGeometry(w, h, d), c, M(x, y, z, rx, ry, rz));

    // Toka (chaff cutter): flywheel + spokes, blade housing, feed
    // chute with green fodder, chaff pile. Local +x = chute mouth.
    const toka = (add: Add) => {
      const B = BX(add);
      for (const sz of [-1, 1]) { // A-frame legs + side rails
        B(.09, 1.0, .09, wood, -.45, .5, sz * .34, 0, 0, .22);
        B(.09, 1.0, .09, wood, .45, .5, sz * .34, 0, 0, -.22);
        B(1.15, .08, .07, wood, 0, .32, sz * .36);
      }
      B(1.2, .07, .8, woodPale, 0, .98, 0); // bed
      add(new THREE.TorusGeometry(.55, .05, 6, 18), ironR,
        M(-.52, .95, 0, 0, Math.PI / 2, 0)); // flywheel, plane YZ
      for (let i = 0; i < 3; i++)
        B(.05, 1.04, .05, ironR, -.52, .95, 0, 0, i * Math.PI / 3, 0);
      add(new THREE.CylinderGeometry(.09, .09, .3, 8), ironG,
        M(-.52, .95, 0, 0, 0, Math.PI / 2)); // hub (axis x)
      B(.06, .34, .06, wood, -.72, 1.28, .3, 0, .5, 0); // crank arm
      add(new THREE.CylinderGeometry(.035, .035, .26, 6), woodPale,
        M(-.72, 1.42, .42, Math.PI / 2)); // crank grip
      B(.55, .62, .72, ironG, .28, 1.28, 0); // blade housing
      B(.6, .08, .78, ironR, .28, 1.62, 0, 0, 0, -.12); // housing lid
      B(.95, .07, .56, woodPale, .95, 1.12, 0, 0, 0, -.28); // feed chute
      for (const sz of [-1, 1]) B(.95, .16, .05, wood, .95, 1.2, sz * .28, 0, 0, -.28);
      for (let i = 0; i < 5; i++) // fodder stalks in the chute
        add(new THREE.CylinderGeometry(.022, .03, .8, 5), [.22, .38, .12],
          M(1.05, 1.28 + (i % 2) * .05, -.18 + i * .09, 0, 0, 1.85));
      add(new THREE.ConeGeometry(.68, .52, 11), strawC, M(1.35, .26, .55));
      add(new THREE.ConeGeometry(.45, .36, 9), [.55, .42, .2], M(1.0, .18, .95));
    };
    place('toka', W70_TOKA.x, W70_TOKA.z, W70_TOKA.ry, 1, [
      { name: 'frame', shape: { kind: 'obb', hw: .95, hd: .48 },
        y0: 0, y1: 1.66, cls: 'hard', material: 'iron', entity: 'interact:toka' },
      { name: 'chaff', dx: 1.25, dz: .7, shape: { kind: 'circle', r: .7 },
        y0: 0, y1: .52, cls: 'climbable', material: 'straw', stepUp: .55,
        role: 'smallprop' }, // Drive68 lane10 chaff pile shoves, not a wall
    ], toka);

    // Akhara (kushti pit): sunken mud disc, raised rim, mugdar pair,
    // gada, rope coil. Steppable circle = the pit itself, no walls.
    const akhara = (add: Add) => {
      const B = BX(add), r = W70_AKHARA.r;
      add(new THREE.CylinderGeometry(r, r + .25, .14, 26), mudC, M(0, .02, 0));
      add(new THREE.CylinderGeometry(r - .45, r - .45, .06, 24),
        [.48, .36, .22], M(0, .1, 0)); // raked inner mud
      add(new THREE.TorusGeometry(r - .05, .17, 6, 26), [.36, .26, .15],
        M(0, .1, 0, Math.PI / 2, 0, 0, 1, 1, .55)); // border ridge
      for (const [mx, mz, ry] of [[-2.2, 1.9, .6], [-1.7, 2.35, .95]] as const) {
        add(new THREE.CylinderGeometry(.035, .045, .85, 6), wood,
          M(mx, .42, mz, 1.25, ry, 0)); // mugdar handle, leaning
        add(new THREE.CylinderGeometry(.13, .19, .55, 9), woodPale,
          M(mx + Math.sin(ry) * .35, .2, mz + Math.cos(ry) * .35, 1.25, ry, 0));
      }
      add(new THREE.SphereGeometry(.21, 10, 8), ironR, M(2.35, .22, 1.6)); // gada head
      add(new THREE.CylinderGeometry(.03, .04, .8, 6), wood,
        M(2.1, .35, 1.35, .9, 0, .7)); // gada handle
      add(new THREE.TorusGeometry(.34, .07, 6, 16), rope,
        M(2.5, .1, -1.4, Math.PI / 2)); // rope coil
      add(new THREE.CylinderGeometry(.11, .14, .3, 9), [.45, .36, .2],
        M(-2.6, .15, -1.2)); // lota
      B(1.1, .1, .4, brickC, 0, .16, -r + .1); // entry slab, south rim
    };
    place('akhara', W70_AKHARA.x, W70_AKHARA.z, 0, 1, [
      { name: 'pit', shape: { kind: 'circle', r: W70_AKHARA.r },
        y0: 0, y1: .16, cls: 'steppable', material: 'mud', stepUp: .2,
        entity: 'akhara' },
      { name: 'mugdar', dx: -1.95, dz: 2.15, shape: { kind: 'obb', hw: .55, hd: .4 },
        y0: 0, y1: .75, cls: 'hard', material: 'wood', role: 'smallprop' }, // Drive68 lane10
      { name: 'gada-rope', dx: 2.4, dz: .1, shape: { kind: 'obb', hw: .45, hd: 1.6 },
        y0: 0, y1: .55, cls: 'climbable', material: 'iron', stepUp: .55,
        role: 'smallprop' }, // Drive68 lane10 (footprint cap in obstacle.ts still guards)
    ], akhara);

    // Bijuka (scarecrow) x3: pole + crossbar (bird perch, birds.ts),
    // shirt/dhoti, matka head with pagdi, straw hands, tin cans.
    const bijuka = (shirt: RGB, dhoti: RGB) => (add: Add) => {
      const B = BX(add);
      add(new THREE.CylinderGeometry(.045, .06, 3.0, 7), wood, M(0, 1.1, 0));
      B(1.6, .07, .07, wood, 0, 1.98, 0); // crossbar = arms
      B(.52, .72, .3, shirt, 0, 1.58, 0); // shirt torso
      for (const sx of [-1, 1]) {
        B(.62, .2, .22, shirt, sx * .52, 1.9, 0, 0, 0, sx * .18); // sleeves
        add(new THREE.ConeGeometry(.13, .42, 7), strawC,
          M(sx * .88, 1.78, 0, 0, 0, sx * 1.9)); // straw hands
        add(new THREE.CylinderGeometry(.07, .07, .16, 8), conc,
          M(sx * .68, 1.62, .06)); // hanging tin can
      }
      add(new THREE.ConeGeometry(.34, .85, 10), dhoti, M(0, .82, 0)); // dhoti
      add(new THREE.SphereGeometry(.21, 11, 8), [.42, .27, .16], M(0, 2.22, 0));
      add(new THREE.TorusGeometry(.19, .085, 6, 13), [.72, .42, .1],
        M(0, 2.36, 0, Math.PI / 2, 0, .18)); // pagdi
      B(.3, .05, .05, [.1, .08, .06], 0, 2.2, .19); // painted moustache band
    };
    const bijukaTones: [RGB, RGB][] = [
      [[.55, .3, .14], [.62, .58, .46]], [[.2, .32, .4], [.5, .42, .28]],
      [[.48, .16, .2], [.66, .6, .48]]];
    W70_BIJUKA.forEach((b, i) =>
      place(`bijuka-${i}`, b.x, b.z, b.ry, 1, [
        { name: 'pole', shape: { kind: 'circle', r: .15 },
          y0: 0, y1: 2.45, cls: 'hard', material: 'wood',
          role: 'breakaway' }, // Drive67 lane10: scarecrow in the field snaps, not a wall
        // Drive126 lane WORLD: dhoti cone (r .34, y .40-1.25) and
        // shirt torso (.52x.30, y 1.22-1.94) had NO collider — hero/
        // NPC/horse clipped .11-.19m into the body either side of
        // the r .15 pole (ghost prop). smallprop keeps gaadi on the
        // push law (spans .90/.72 <= 1.05, thin .30/.15, fp .30);
        // pole breakaway unchanged. Sleeves/hands y>=1.55 stay
        // nonSolid arms below (above hero head clearance).
        { name: 'dhoti', shape: { kind: 'circle', r: .30 },
          y0: .35, y1: 1.25, cls: 'hard', material: 'cloth',
          role: 'smallprop' },
        { name: 'torso', shape: { kind: 'obb', hw: .26, hd: .15 },
          y0: 1.22, y1: 1.94, cls: 'hard', material: 'cloth',
          role: 'smallprop' },
        { name: 'arms', shape: { kind: 'capsule', ax: -.85, az: 0, bx: .85, bz: 0, r: .2 },
          y0: 1.55, y1: 2.1, cls: 'nonSolid', material: 'cloth',
          nonSolidReason: 'scarecrow sleeves/straw hands above head clearance' },
      ], bijuka(...bijukaTones[i])));

    // Kirana frontage at Seth (-12,49.5): counter, shelf jars behind,
    // hanging packet strips, tarazu, cantilevered tin awning (back
    // posts only: front poles would pierce the crate/sack dressing).
    const kirana = (add: Add) => {
      const B = BX(add);
      B(2.6, .92, .6, wood, 0, .46, 0); // counter
      B(2.74, .07, .72, woodPale, 0, .96, 0); // counter top
      for (let i = 0; i < 5; i++) // painted front panels
        B(.42, .62, .04, i % 2 ? [.16, .34, .3] : [.62, .4, .14],
          -1.02 + i * .51, .48, .32);
      for (const sx of [-1, 1]) { // shelf uprights + back posts
        B(.08, 1.95, .5, wood, sx * 1.28, .98, -.62);
        add(new THREE.CylinderGeometry(.05, .06, 2.7, 7), wood,
          M(sx * 1.5, 1.35, -.72));
        B(.06, .06, 1.9, wood, sx * 1.5, 2.42, .12, 0, .32, 0); // strut
      }
      const jarTones: RGB[] = [[.72, .5, .14], [.55, .2, .12], [.25, .45, .2],
        [.7, .62, .4], [.4, .25, .45], [.75, .35, .1]];
      for (const sy of [.55, 1.15, 1.72]) {
        B(2.6, .06, .5, woodPale, 0, sy, -.62); // shelf board
        for (let i = 0; i < 6; i++)
          add(new THREE.CylinderGeometry(.11, .11, .34, 8),
            jarTones[(i + (sy > 1 ? 2 : 0)) % 6], M(-1.05 + i * .42, sy + .2, -.62));
      }
      B(3.4, .06, 1.95, [.45, .48, .46], 0, 2.62, .12, 0, .3, 0); // tin awning
      B(3.4, .05, .3, ironR, 0, 2.34, 1.02, 0, .3, 0); // awning front band
      for (let i = 0; i < 8; i++) // hanging packet strips
        B(.17, .52, .03, jarTones[i % 6], -1.32 + i * .38, 1.98, .92,
          0, .06 * ((i % 3) - 1), .04 * ((i % 2) * 2 - 1));
      // Tarazu (balance scale) on the counter
      add(new THREE.CylinderGeometry(.025, .04, .55, 6), ironR, M(-.85, 1.27, .05));
      B(.72, .035, .035, ironR, -.85, 1.56, .05, 0, 0, .07);
      for (const sx of [-1, 1])
        add(new THREE.ConeGeometry(.15, .07, 10), [.55, .4, .16],
          M(-.85 + sx * .34, 1.38 + sx * .025, .05, Math.PI));
      add(new THREE.SphereGeometry(.3, 10, 7), [.4, .3, .17],
        M(.95, 1.12, -.05, 0, .4, 0, 1, .62, .85)); // grain sack on counter
      B(.5, .34, .36, [.52, .4, .24], .35, 1.17, .08, .2); // biscuit carton
    };
    place('kirana', W70_KIRANA.x, W70_KIRANA.z, W70_KIRANA.ry, 1, [
      { name: 'counter', shape: { kind: 'obb', hw: 1.37, hd: .36 },
        y0: 0, y1: 1.0, cls: 'hard', material: 'wood', entity: 'interact:kirana' },
      { name: 'shelves', dz: -.62, shape: { kind: 'obb', hw: 1.32, hd: .27 },
        y0: 0, y1: 1.95, cls: 'hard', material: 'wood' },
      { name: 'post-l', dx: -1.5, dz: -.72, shape: { kind: 'circle', r: .07 },
        y0: 0, y1: 2.7, cls: 'hard', material: 'wood', role: 'breakaway' },
      { name: 'post-r', dx: 1.5, dz: -.72, shape: { kind: 'circle', r: .07 },
        y0: 0, y1: 2.7, cls: 'hard', material: 'wood', role: 'breakaway' },
      { name: 'awning', dz: .12, shape: { kind: 'obb', hw: 1.7, hd: 1.0 },
        y0: 2.25, y1: 2.85, cls: 'nonSolid', material: 'iron',
        nonSolidReason: 'tin awning + packet strips overhead, posts block below' },
    ], kirana);
    // Kirana sign: the one canvas-texture draw in this pack (+1, 2 tris).
    {
      const c = document.createElement('canvas'); c.width = 512; c.height = 128;
      const g = c.getContext('2d')!;
      g.fillStyle = '#f3e2b3'; g.fillRect(0, 0, 512, 128);
      g.strokeStyle = '#b81f26'; g.lineWidth = 8; g.strokeRect(6, 6, 500, 116);
      g.textAlign = 'center'; g.fillStyle = '#14532d';
      g.font = '900 52px system-ui, sans-serif';
      g.fillText('SETH BANWARI KIRANA', 256, 58);
      g.fillStyle = '#b81f26'; g.font = '800 34px system-ui, sans-serif';
      g.fillText('chai · chini · atta · namak', 256, 104);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.9, .72),
        new THREE.MeshStandardMaterial({ map: tex, roughness: .85 }));
      sign.position.set(W70_KIRANA.x, 2.02, W70_KIRANA.z + 1.06);
      sign.name = 'kirana-sign'; scene.add(sign);
    }

    // Khel (cattle trough) by the v07 tubewell: brick walls, water
    // top, fodder heap. v07's hauz is the pump tank; this is where
    // buffalo actually drink (w61 item 4, not in v07).
    const khel = (add: Add) => {
      const B = BX(add);
      B(2.5, .52, .16, brickC, 0, .26, .34); B(2.5, .52, .16, brickC, 0, .26, -.34);
      B(.16, .52, .84, brickC, -1.17, .26, 0); B(.16, .52, .84, brickC, 1.17, .26, 0);
      for (const sz of [-1, 1]) B(2.62, .09, .2, conc, 0, .55, sz * .38);
      for (const sx of [-1, 1]) B(.2, .09, .56, conc, sx * 1.21, .55, 0);
      B(2.2, .05, .56, waterC, 0, .52, 0); // water top inside rim strips
      B(2.5, .1, .84, conc, 0, .05, 0); // base plinth
      add(new THREE.ConeGeometry(.55, .5, 10), [.35, .42, .16], M(1.75, .25, .3));
      add(new THREE.CylinderGeometry(.17, .13, .3, 10), [.3, .32, .34],
        M(-1.65, .15, .45)); // bucket
      B(.9, .07, .5, woodPale, -1.55, .2, -.35, .4, 0, .35); // leaning plank
    };
    place('khel', W70_KHEL.x, W70_KHEL.z, W70_KHEL.ry, 1, [
      { name: 'trough', shape: { kind: 'obb', hw: 1.31, hd: .48 },
        y0: 0, y1: .6, cls: 'hard', material: 'concrete', entity: 'interact:khel' },
      { name: 'fodder', dx: 1.75, dz: .3, shape: { kind: 'circle', r: .55 },
        y0: 0, y1: .5, cls: 'soft', material: 'straw' },
    ], khel);

    // Sintex tanks x6 on the GLB houses (haveli already has one):
    // black tank + lid + ribs + overflow pipe on a steel stand whose
    // legs land on the silhouette pyramid (w70RoofY), so the tank
    // cannot float when the far-LOD silhouette swaps in at 120m.
    BUILDINGS.filter(b => b.lods.includes('silhouette')).forEach((b, i) => {
      const lx = (i % 2 ? -1 : 1) * W70_SINTEX.lx, lz = b.cz + W70_SINTEX.lz;
      const cos = Math.cos(b.rotY), sin = Math.sin(b.rotY);
      const wx = b.x + lx * cos + lz * sin, wz = b.z - lx * sin + lz * cos;
      const top = W70_SINTEX.standTop;
      place(`sintex-${b.id}`, wx, wz, b.rotY, 1, [
        { name: 'tank', shape: { kind: 'circle', r: .68 },
          y0: 3.6, y1: top + W70_SINTEX.h + .3, cls: 'nonSolid',
          material: 'iron',
          nonSolidReason: 'roof tank + stand overhead, house walls block below' },
      ], (add: Add) => {
        const B = BX(add);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
          const footY = w70RoofY(lx + sx * .45, lz + sz * .45) - .18;
          add(new THREE.CylinderGeometry(.04, .04, top - footY, 6),
            [.3, .3, .3], M(sx * .45, (top + footY) / 2, sz * .45));
        }
        B(1.15, .08, 1.15, conc, 0, top - .04, 0); // stand slab
        add(new THREE.CylinderGeometry(W70_SINTEX.r, W70_SINTEX.r,
          W70_SINTEX.h, 14), blackC, M(0, top + W70_SINTEX.h / 2, 0));
        for (const ry of [.28, .62, .95])
          add(new THREE.TorusGeometry(W70_SINTEX.r + .015, .025, 5, 16),
            [.1, .13, .11], M(0, top + ry, 0, Math.PI / 2)); // ribs
        add(new THREE.ConeGeometry(W70_SINTEX.r + .06, .26, 14),
          [.07, .1, .08], M(0, top + W70_SINTEX.h + .13, 0)); // lid
        add(new THREE.CylinderGeometry(.035, .035, 1.5, 6), conc,
          M(W70_SINTEX.r + .12, top + .3, 0)); // overflow pipe
        B(.3, .22, .04, [.62, .58, .46], 0, top + .55, W70_SINTEX.r + .02);
      });
    });

    // Drive61 wE: bamboo seedhi leaning on every registry roof
    // (ladders.ts owns placement/climb/roof truth). Same merged
    // props draw (+0 draws): two weathered rails + pale rungs +
    // rope lashings, rusty village palette. Builder frame: origin
    // at the ladder foot, +z toward the wall, rails lean by
    // leanDepth over railTopY (handhold above the parapet/eave).
    // Collider is nonSolid on purpose: the base must not wall the
    // yard for hero/vehicle/NPC 2D resolve; the E verb + climb
    // state machine are the interaction, roof support is the
    // hero controller's height-gated query (ladders.roofSupportAt).
    for (const lad of LADDERS) {
      const base = ladderLocalToWorld(lad, lad.baseL[0], lad.baseL[1]);
      const lean = leanDepth(lad), railY = railTopY(lad);
      const reach = railBodyReach(lad);
      const railLen = Math.hypot(railY, lean);
      const tilt = Math.atan2(lean, railY);
      place(lad.id, base.x, base.z, climbHeading(lad), 1, [
        // Body-height footprint, not the full lean AABB. The full
        // box cut the house porch rail (L2) and left a pocket the
        // hero could not leave at the haveli back wall (L3).
        { name: 'rail-l', dx: -.26, dz: reach / 2,
          shape: { kind: 'obb', hw: .055, hd: reach / 2 + .06 },
          y0: 0, y1: railY, cls: 'hard', material: 'wood',
          entity: lad.id },
        { name: 'rail-r', dx: .26, dz: reach / 2,
          shape: { kind: 'obb', hw: .055, hd: reach / 2 + .06 },
          y0: 0, y1: railY, cls: 'hard', material: 'wood',
          entity: lad.id },
        { name: 'rungs', dz: lean / 2,
          shape: { kind: 'obb', hw: .32, hd: lean / 2 + .06 },
          y0: .35, y1: railY, cls: 'nonSolid', material: 'wood',
          entity: lad.id,
          nonSolidReason: 'bamboo ladder rungs overhead, climb interactable' },
      ], (add: Add) => {
        for (const sx of [-1, 1])
          add(new THREE.CylinderGeometry(.042, .05, railLen, 7),
            wood, M(sx * .26, railY / 2, lean / 2, tilt));
        for (let y = .34; y < lad.topY; y += .32) {
          const z = lean * y / railY;
          add(new THREE.CylinderGeometry(.027, .027, .56, 6),
            woodPale, M(0, y, z, 0, 0, Math.PI / 2));
          if (Math.round(y / .32) % 3 === 0)
            for (const sx of [-1, 1])
              add(new THREE.TorusGeometry(.055, .016, 5, 9),
                rope, M(sx * .26, y, z, tilt - Math.PI / 2));
        }
      });
    }

    // Distant field furniture (same merged draw, ~0.9k tris,
    // colliders = true visual bounds, no rand()): cheap haystacks in the far fields and mud
    // huts near the horizon so the empty field/horizon band has scale
    // cues. All clear of the road loop and the canal (z ~ 0).
    const farHaystack = (add: Add) => {
      const pts = [[.02, 0], [1.5, 0], [1.66, .5], [1.35, 1.5], [.8, 2.4],
        [.18, 3.0], [.02, 3.1]].map(([x, y]) => new THREE.Vector2(x, y));
      const geo = new THREE.LatheGeometry(pts, 9);
      const p = geo.getAttribute('position'), col: number[] = [];
      for (let i = 0; i < p.count; i++) {
        const t = clamp01(p.getY(i) / 3.1);
        const c = mix3([.40, .28, .12], [.72, .55, .25], t);
        col.push(c[0], c[1], c[2]);
      }
      geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      geo.computeVertexNormals();
      add(geo, [1, 1, 1]);
    };
    // Drive67 lane01: real wall segments + interior (farHuts.ts
    // HUT_BOXES) in the same merged props draw; thatch cone and
    // outer silhouette unchanged. Matka pot is the one round piece.
    const farHut = (add: Add) => {
      for (const bx of HUT_BOXES)
        add(new THREE.BoxGeometry(bx.w, bx.h, bx.d), bx.c,
          M(bx.x, bx.y, bx.z));
      add(new THREE.ConeGeometry(3.15, 1.8, 4), [.32, .22, .12],
        M(0, 3.5, 0, 0, Math.PI / 4, 0, 1, 1, .8)); // thatch pyramid roof
      add(new THREE.CylinderGeometry(.17, .24, .6, 10), [.45, .25, .14],
        M(1.5, .42, 1.05)); // matka water pot (= matka collider)
      add(new THREE.CylinderGeometry(.13, .13, .05, 10), [.30, .20, .11],
        M(1.5, .745, 1.05)); // matka lid
    };
    // Far furniture measured (was double-scaled r: far haystack
    // blocked r3.83 around a r2.49 visual; far hut was a circle).
    place('far-haystack@-28,-84', -28, -84, .4, 1.5, PROP_SPECS.farHaystack, farHaystack);
    place('far-haystack@34,-70', 34, -70, 1.9, 1.25, PROP_SPECS.farHaystack, farHaystack);
    place('far-haystack@-112,-18', -112, -18, .8, 1.4, PROP_SPECS.farHaystack, farHaystack);
    place('far-haystack@118,18', 118, 18, 2.4, 1.5, PROP_SPECS.farHaystack, farHaystack);
    place('far-haystack@-18,88', -18, 88, 1.2, 1.35, PROP_SPECS.farHaystack, farHaystack);
    place('far-haystack@42,74', 42, 74, .2, 1.2, PROP_SPECS.farHaystack, farHaystack);
    place('far-haystack@-88,52', -88, 52, 2.8, 1.3, PROP_SPECS.farHaystack, farHaystack);
    place('far-haystack@92,-52', 92, -52, 1.6, 1.45, PROP_SPECS.farHaystack, farHaystack);
    // Drive67 lane01: seated on terrain (baseY = heightAt centre;
    // was y=0, floating/buried up to .37m) with a registered door
    // opening per hut (probe door row + prompt truth, as houses).
    for (const hut of FAR_HUTS) {
      place(hut.id, hut.x, hut.z, hut.rotY, hut.s,
        PROP_SPECS.farHut, farHut, hut.baseY);
      const door = hutDoorWorld(hut);
      registerOpening({ id: `${hut.id}-door`, x: door.x, z: door.z,
        dirX: door.dirX, dirZ: door.dirZ,
        width: HUT_DOOR.width * hut.s,
        sillY: hut.baseY + HUT_INNER.floorY * hut.s });
    }

    // Drive32 v07 Haryana detail: chaupal life, sacred peepal ring,
    // johad shore, tubewell. Same merged props draw (+0 draws, ~4k
    // tris), hash2 only (no rand() sequence shift), measured colliders
    // via place(). Sites: buildings.ts CHAUPAL_MOODHAS/SACRED_PEEPAL/
    // TUBEWELL; moodha seats registered in seats.ts from same data.
    const brass: RGB = [.55, .38, .16], cane: RGB = [.55, .38, .18],
      caneDark: RGB = [.38, .25, .11], terra2: RGB = [.52, .27, .14],
      cream2: RGB = [.80, .72, .55], marigold: RGB = [.85, .45, .08],
      marigoldY: RGB = [.88, .68, .12], mauli: RGB = [.62, .10, .08];
    const moodhaAt = (add: Add, x: number, z: number, ry: number) => {
      // Woven moodha: cane drum, rope rings, vertical weave, flat top.
      add(new THREE.CylinderGeometry(.24, .30, MOODHA_H, 11), cane,
        M(x, .32 + MOODHA_H / 2, z, 0, ry, 0));
      for (const [ryy, rr] of [[.40, .295], [.54, .275], [.68, .255]] as const)
        add(new THREE.TorusGeometry(rr, .024, 5, 16), caneDark,
          M(x, ryy, z, Math.PI / 2));
      for (let i = 0; i < 8; i++) {
        const a = ry + i / 8 * Math.PI * 2;
        add(new THREE.BoxGeometry(.055, MOODHA_H * .92, .025), caneDark,
          M(x + Math.cos(a) * .275, .32 + MOODHA_H / 2, z + Math.sin(a) * .275,
            0, -a + Math.PI / 2, 0));
      }
      add(new THREE.CylinderGeometry(.255, .255, .045, 11),
        [.62, .45, .22], M(x, .32 + MOODHA_H - .01, z));
    };
    const chaupalDetail = (add: Add) => {
      // Dari rug on the chabutra (top .32): deep-red field, mustard
      // border, woven stripes. Local frame = world offset from (-2,44.7).
      add(new THREE.BoxGeometry(5.6, .035, 2.0), [.40, .09, .07],
        M(.4, .338, .65));
      for (const sz of [-1, 1])
        add(new THREE.BoxGeometry(5.6, .042, .14), [.72, .50, .14],
          M(.4, .34, .65 + sz * .93));
      for (let i = 0; i < 6; i++)
        add(new THREE.BoxGeometry(.16, .042, 1.72),
          i % 2 ? [.16, .20, .30] : [.62, .42, .16],
          M(-1.9 + i * .92, .34, .65));
      for (const m of CHAUPAL_MOODHAS)
        moodhaAt(add, m.x + 2, m.z - 44.7, m.facing);
      // Hookah between the moodhas: brass base, stem, chillum + ember,
      // hose looped on the dari.
      const hx = 0, hz = .65;
      add(new THREE.SphereGeometry(.17, 12, 8), brass,
        M(hx, .45, hz, 0, 0, 0, 1, .78, 1));
      add(new THREE.CylinderGeometry(.045, .07, .16, 8), brass,
        M(hx, .60, hz));
      add(new THREE.CylinderGeometry(.026, .026, .52, 7), [.30, .20, .10],
        M(hx, .88, hz));
      add(new THREE.CylinderGeometry(.085, .035, .14, 9), terra2,
        M(hx, 1.20, hz));
      add(new THREE.CylinderGeometry(.07, .07, .025, 9), [.95, .38, .06],
        M(hx, 1.275, hz));
      add(new THREE.TorusGeometry(.36, .028, 6, 16, Math.PI * 1.25),
        [.22, .14, .08], M(hx + .30, .40, hz + .18, Math.PI / 2, 0, .6));
      add(new THREE.CylinderGeometry(.02, .028, .22, 6), brass,
        M(hx + .62, .42, hz - .12, 0, 0, 1.25));
      // Chai tray + kettle + glasses, steel lota beside the dari.
      add(new THREE.CylinderGeometry(.29, .25, .035, 12), brass,
        M(.95, .375, 1.25));
      add(new THREE.SphereGeometry(.13, 11, 8), [.42, .44, .46],
        M(.88, .50, 1.22, 0, 0, 0, 1, .9, 1));
      add(new THREE.CylinderGeometry(.022, .035, .20, 6), [.42, .44, .46],
        M(1.02, .55, 1.22, 0, 0, -.85));
      add(new THREE.TorusGeometry(.085, .016, 5, 10, Math.PI),
        [.10, .08, .06], M(.88, .60, 1.22));
      for (const [gx, gz] of [[1.12, 1.38], [1.16, 1.14], [.72, 1.42]] as const)
        add(new THREE.CylinderGeometry(.034, .028, .09, 8), [.78, .48, .16],
          M(gx, .44, gz));
      add(new THREE.SphereGeometry(.13, 11, 8), [.55, .58, .60],
        M(2.45, .43, 1.30, 0, 0, 0, 1, .92, 1));
      add(new THREE.CylinderGeometry(.07, .09, .07, 9), [.55, .58, .60],
        M(2.45, .55, 1.30));
    };
    place('chaupal-detail', -2, 44.7, 0, 1, [
      { name: 'dari', dx: .4, dz: .65, shape: { kind: 'obb', hw: 2.8, hd: 1.0 },
        y0: .32, y1: .36, cls: 'nonSolid', material: 'cloth',
        nonSolidReason: 'rug on chabutra; chabutra collider carries support' },
      ...CHAUPAL_MOODHAS.map((m, i): LocalSpec => ({
        name: `moodha-${i}`, dx: m.x + 2, dz: m.z - 44.7,
        shape: { kind: 'circle', r: .30 }, y0: .32, y1: .32 + MOODHA_H,
        cls: 'climbable', material: 'cane', stepUp: .45, role: 'smallprop',
        entity: `seat:chaupal-moodha-${i}` })),
      { name: 'hookah', dx: .15, dz: .7, shape: { kind: 'circle', r: .42 },
        y0: .32, y1: 1.29, cls: 'hard', material: 'brass', role: 'smallprop',
        entity: 'interact:hookah' },
      { name: 'chai-tray', dx: .95, dz: 1.25, shape: { kind: 'circle', r: .30 },
        y0: .32, y1: .68, cls: 'hard', material: 'brass', role: 'smallprop' },
      { name: 'lota', dx: 2.45, dz: 1.30, shape: { kind: 'circle', r: .14 },
        y0: .32, y1: .59, cls: 'hard', material: 'iron', role: 'smallprop' },
    ], chaupalDetail);

    // Sacred peepal ring: brick chabutra around the trunk (tree itself
    // is instanced via trees.ts SACRED_PEEPAL), whitewash + mauli thread
    // + marigold garland on the trunk, shrine niche, diyas, leaf litter.
    const peepalRing = (add: Add) => {
      add(new THREE.CylinderGeometry(2.35, 2.5, .05, 20), [.34, .30, .14],
        M(0, .025, 0)); // leaf-litter pool
      add(new THREE.CylinderGeometry(1.55, 1.65, .34, 18), terra2,
        M(0, .17, 0));
      add(new THREE.CylinderGeometry(1.58, 1.58, .13, 18), cream2,
        M(0, .27, 0)); // whitewash band, proud of brick
      add(new THREE.CylinderGeometry(1.42, 1.42, .05, 18), [.48, .38, .24],
        M(0, .365, 0)); // worn top
      add(new THREE.BoxGeometry(1.1, .17, .55), [.48, .38, .24],
        M(0, .085, 1.85)); // south step
      add(new THREE.CylinderGeometry(.70, .76, 1.15, 14), cream2,
        M(0, .92, 0)); // trunk whitewash (trunk r~.55-65 proud inside)
      add(new THREE.TorusGeometry(.72, .022, 5, 20), mauli,
        M(0, 1.32, 0, Math.PI / 2));
      add(new THREE.TorusGeometry(.73, .018, 5, 20), mauli,
        M(0, 1.40, 0, Math.PI / 2));
      for (let i = 0; i < 14; i++) { // marigold garland, sagging loop
        const a = i / 14 * Math.PI * 2;
        add(new THREE.SphereGeometry(.058, 7, 5),
          i % 2 ? marigold : marigoldY,
          M(Math.cos(a) * .76, 1.62 - Math.abs(Math.sin(a)) * .10,
            Math.sin(a) * .76));
      }
      // Shrine niche on the east rim: back, cheeks, slab roof, diya.
      const sx = 1.18;
      add(new THREE.BoxGeometry(.10, .72, .62), terra2, M(sx + .28, .72, 0));
      for (const sz of [-1, 1])
        add(new THREE.BoxGeometry(.56, .72, .09), terra2,
          M(sx, .72, sz * .30));
      add(new THREE.BoxGeometry(.72, .09, .78), [.55, .24, .13],
        M(sx, 1.13, 0));
      add(new THREE.BoxGeometry(.05, .34, .30), mauli, M(sx + .22, .72, 0));
      add(new THREE.CylinderGeometry(.09, .05, .06, 9), terra2,
        M(sx - .05, .42, 0));
      add(new THREE.ConeGeometry(.035, .11, 7), [.98, .55, .10],
        M(sx - .05, .52, 0));
      for (let i = 0; i < 4; i++) { // diyas on the ring edge
        const a = .7 + i * 1.45;
        const dx = Math.cos(a) * 1.32, dz = Math.sin(a) * 1.32;
        add(new THREE.CylinderGeometry(.085, .045, .055, 9), terra2,
          M(dx, .42, dz));
        add(new THREE.ConeGeometry(.032, .10, 7), [.98, .55, .10],
          M(dx, .51, dz));
      }
    };
    place('peepal-ring', SACRED_PEEPAL.x, SACRED_PEEPAL.z, 0, 1, [
      { name: 'chabutra', shape: { kind: 'circle', r: 1.65 },
        y0: 0, y1: .39, cls: 'steppable', material: 'brick', stepUp: .35,
        entity: 'peepal-chabutra' },
      { name: 'step', dz: 1.85, shape: { kind: 'obb', hw: .55, hd: .28 },
        y0: 0, y1: .17, cls: 'steppable', material: 'brick', stepUp: .35 },
      { name: 'shrine', dx: 1.25, shape: { kind: 'obb', hw: .38, hd: .39 },
        y0: .39, y1: 1.18, cls: 'hard', material: 'brick',
        entity: 'interact:peepal-shrine' },
      { name: 'litter', shape: { kind: 'circle', r: 2.5 },
        y0: 0, y1: .05, cls: 'nonSolid', material: 'leaf',
        nonSolidReason: 'leaf litter decal disc, walk/drive over' },
    ], peepalRing);

    // Johad shore detail: reed/cattail beds (ghat sector kept clear),
    // lily pads + lotus on the water, washing slabs + ghadas at the
    // ghat, kingfisher perch, buffalo wallow on the SE clay.
    const johadDetail = (add: Add) => {
      for (let i = 0; i < 34; i++) {
        const a = i / 34 * Math.PI * 2 + hash2(i, 71.3) * .12;
        if (Math.abs(Math.atan2(Math.sin(a - Math.PI), Math.cos(a - Math.PI))) < .58)
          continue; // west ghat: steps + washing stay open
        const e = .93 + hash2(i, 71.9) * .05;
        const x = Math.cos(a) * e * JOHAD.rx, z = Math.sin(a) * e * JOHAD.rz;
        const by = johadHeight(JOHAD.x + x, JOHAD.z + z);
        for (let b = 0; b < 5; b++) {
          const hb = i * 5 + b, hgt = .65 + hash2(hb, 72.7) * .5;
          const lean = (hash2(hb, 73.1) - .5) * .35;
          const g = .75 + hash2(hb, 73.7) * .5;
          add(new THREE.ConeGeometry(.035, hgt, 5),
            [.26 * g, .42 * g, .16 * g],
            M(x + (hash2(hb, 74.3) - .5) * .5, by + hgt / 2,
              z + (hash2(hb, 74.9) - .5) * .5, lean, 0, lean * .7));
        }
        if (i % 2 === 0) { // cattail head
          const hgt = .95 + hash2(i, 75.3) * .35;
          add(new THREE.CylinderGeometry(.016, .02, hgt, 5), [.30, .40, .16],
            M(x + .18, by + hgt / 2, z + .1, .08, 0, -.06));
          add(new THREE.CylinderGeometry(.038, .038, .24, 7), [.30, .17, .08],
            M(x + .18 - .08 * hgt * .5, by + hgt - .05, z + .1));
        }
      }
      for (let i = 0; i < 14; i++) { // lily pads on the water (-.35)
        const a = hash2(i, 76.1) * Math.PI * 2, e = .34 + hash2(i, 76.7) * .4;
        const x = Math.cos(a) * e * JOHAD.rx, z = Math.sin(a) * e * JOHAD.rz;
        const r = .20 + hash2(i, 77.3) * .20;
        add(new THREE.CylinderGeometry(r, r * .92, .025, 9),
          [.15, .33, .13], M(x, -.335, z, 0, hash2(i, 77.9) * 3, 0));
        if (i % 5 === 0) { // lotus: pink petals + yellow heart
          for (let p = 0; p < 5; p++) {
            const pa = p / 5 * Math.PI * 2;
            add(new THREE.SphereGeometry(.07, 7, 5), [.82, .48, .55],
              M(x + Math.cos(pa) * .07, -.27, z + Math.sin(pa) * .07,
                0, 0, 0, 1, .65, 1));
          }
          add(new THREE.SphereGeometry(.045, 7, 5), marigoldY,
            M(x, -.25, z));
        }
      }
      // Washing slabs tilted into the ghat water + ghada pots on rim.
      for (const [lx, lz, ry] of [[-8.55, -1.5, .2], [-8.8, 1.6, -.15]] as const)
        add(new THREE.BoxGeometry(1.15, .13, .85), [.18, .16, .13], // laneN rusty grey wash slab
          M(lx, johadHeight(JOHAD.x + lx, JOHAD.z + lz) + .10, lz, .16, ry, 0));
      for (const [lx, lz, tip] of [[-9.7, 2.9, 0], [-9.25, 3.35, 0],
        [-9.85, 2.35, 1.35]] as const) {
        const gy = johadHeight(JOHAD.x + lx, JOHAD.z + lz);
        add(new THREE.SphereGeometry(.24, 11, 8), terra2,
          M(lx, gy + .20, lz, tip, 0, 0, 1, .95, 1));
        add(new THREE.CylinderGeometry(.085, .12, .16, 9), terra2,
          M(lx, gy + (tip ? .22 : .46), lz + (tip ? .24 : 0), tip, 0, 0));
      }
      // Kingfisher perch on the east shore + buffalo wallow SE clay.
      add(new THREE.CylinderGeometry(.035, .05, 1.7, 6), [.32, .22, .12],
        M(8.6, .35, -2.8, .12, 0, -.10));
      add(new THREE.CylinderGeometry(.022, .03, .85, 5), [.32, .22, .12],
        M(8.52, 1.12, -2.8, 0, 0, 1.25));
      add(new THREE.CylinderGeometry(1.8, 1.95, .06, 16), [.20, .15, .09],
        M(6.4, -.20, 4.3, 0, 0, 0, 1, 1, .78));
      add(new THREE.TorusGeometry(1.72, .10, 6, 20), [.30, .23, .13],
        M(6.4, -.17, 4.3, Math.PI / 2, 0, 0, 1, .78, 1));
    };
    place('johad-detail', JOHAD.x, JOHAD.z, 0, 1, [
      { name: 'reeds-lilies', shape: { kind: 'obb', hw: JOHAD.rx, hd: JOHAD.rz },
        y0: -.35, y1: 1.1, cls: 'nonSolid', material: 'reed',
        nonSolidReason: 'reeds/lilies/wallow on water+clay; wading reads heightfield' },
      // Drive63 lane06: seat-true span (visual box centre
      // johadHeight+.10, .13 thick => top +.165, exposed .165);
      // was y0=-.3/y1=.05 absolute, span .35 with slab-a top 15cm
      // above its visual — obstacleHeight() reads the span.
      { name: 'wash-slab-a', dx: -8.55, dz: -1.5,
        shape: { kind: 'obb', hw: .58, hd: .43 },
        y0: johadHeight(JOHAD.x - 8.55, JOHAD.z - 1.5),
        y1: johadHeight(JOHAD.x - 8.55, JOHAD.z - 1.5) + .165,
        cls: 'steppable', material: 'stone', stepUp: .35 },
      { name: 'wash-slab-b', dx: -8.8, dz: 1.6,
        shape: { kind: 'obb', hw: .58, hd: .43 },
        y0: johadHeight(JOHAD.x - 8.8, JOHAD.z + 1.6),
        y1: johadHeight(JOHAD.x - 8.8, JOHAD.z + 1.6) + .165,
        cls: 'steppable', material: 'stone', stepUp: .35 },
      { name: 'ghadas', dx: -9.6, dz: 2.85, shape: { kind: 'circle', r: .55 },
        y0: 0, y1: .75, cls: 'hard', material: 'clay', role: 'smallprop' }, // Drive68 lane10 pots smash
      { name: 'perch', dx: 8.6, dz: -2.8, shape: { kind: 'circle', r: .09 },
        y0: -.4, y1: 1.25, cls: 'hard', material: 'wood',
        role: 'breakaway' }, // Drive67 lane10: thin perch pole snaps
    ], johadDetail);

    // Tubewell at the sarson field corner: brick kotha, motor + pump,
    // delivery pipe gushing into a hauz, khal channel into the field,
    // starter box on a pole with cable. Local +x = into the field.
    const tubewell = (add: Add) => {
      const brick: RGB = [.52, .30, .18], conc: RGB = [.58, .55, .48],
        motorG: RGB = [.07, .26, .15], pipe: RGB = [.38, .42, .45],
        dark2: RGB = [.06, .05, .04];
      const B = (w: number, h: number, d: number, c: RGB,
        x: number, y: number, z: number, ry = 0, rx = 0, rz = 0) =>
        add(new THREE.BoxGeometry(w, h, d), c, M(x, y, z, rx, ry, rz));
      // Kotha (pump house)
      B(2.3, 2.3, 2.0, brick, -1.4, 1.15, -.7);
      B(2.34, .5, 2.04, cream2, -1.4, .25, -.7); // whitewash dado
      B(2.62, .18, 2.32, conc, -1.4, 2.39, -.7); // roof slab
      B(2.62, .22, .14, brick, -1.4, 2.58, .39);
      B(2.62, .22, .14, brick, -1.4, 2.58, -1.79);
      B(.14, .22, 2.32, brick, -2.64, 2.58, -.7);
      B(.14, .22, 2.32, brick, -.16, 2.58, -.7);
      B(.86, 1.78, .10, [.16, .30, .20], -1.75, .95, .33); // door
      B(.08, .08, .06, brass, -1.45, .95, .40);
      B(.62, .5, .08, dark2, -.75, 1.72, .32); // vent
      for (let i = 0; i < 3; i++) B(.62, .05, .05, pipe, -.75, 1.58 + i * .15, .37);
      B(1.15, .34, .06, cream2, -1.4, 2.02, .33); // name plate
      B(1.15, .09, .07, mauli, -1.4, 2.15, .33);
      // Plinth, motor, pump volute, bore + delivery pipe
      B(1.7, .28, 1.15, conc, .75, .14, .15);
      add(new THREE.CylinderGeometry(.33, .33, .95, 13), motorG,
        M(.45, .68, .15, 0, 0, Math.PI / 2));
      for (let i = 0; i < 5; i++)
        add(new THREE.TorusGeometry(.345, .028, 5, 14), [.05, .18, .11],
          M(.12 + i * .17, .68, .15, 0, Math.PI / 2, 0));
      B(.34, .22, .34, motorG, .45, 1.10, .15); // terminal box
      add(new THREE.CylinderGeometry(.40, .40, .34, 14), [.10, .20, .22],
        M(1.22, .68, .15, 0, 0, Math.PI / 2)); // volute
      add(new THREE.CylinderGeometry(.10, .12, .85, 9), pipe,
        M(1.55, .42, .62)); // bore pipe
      add(new THREE.CylinderGeometry(.11, .11, 1.15, 9), pipe,
        M(1.95, .98, .55, 0, 0, Math.PI / 2)); // delivery pipe
      add(new THREE.TorusGeometry(.20, .11, 7, 10, Math.PI / 2), pipe,
        M(1.42, .98, .55, 0, Math.PI / 2, 0));
      // Hauz tank + gush arc + splash
      B(1.75, .78, .16, brick, 3.15, .39, .02);
      B(1.75, .78, .16, brick, 3.15, .39, 1.42);
      B(.16, .78, 1.56, brick, 2.32, .39, .72);
      B(.16, .78, 1.56, brick, 3.98, .39, .72);
      B(1.55, .08, 1.28, [.30, .48, .44], 3.15, .64, .72); // hauz water
      add(new THREE.TorusGeometry(.42, .065, 7, 12, Math.PI * .62),
        [.68, .80, .76], M(2.72, .72, .55, 0, 0, -.35));
      add(new THREE.CylinderGeometry(.30, .38, .07, 11), [.85, .90, .86],
        M(3.05, .70, .60));
      // Khal channel into the field: mud banks + water strip
      B(7.2, .30, .38, [.40, .30, .17], 7.6, .15, .02);
      B(7.2, .30, .38, [.40, .30, .17], 7.6, .15, 1.42);
      B(7.2, .07, 1.02, [.32, .50, .45], 7.6, .20, .72);
      // Starter pole + box + cable to kotha/motor, drum, bucket, coil
      add(new THREE.CylinderGeometry(.06, .08, 3.5, 8), [.30, .24, .16],
        M(-3.1, 1.75, 1.1));
      B(.42, .58, .20, [.45, .47, .48], -3.1, 1.55, .96);
      add(new THREE.SphereGeometry(.045, 7, 5), [.65, .10, .06],
        M(-3.2, 1.62, .84));
      add(new THREE.SphereGeometry(.045, 7, 5), [.10, .45, .14],
        M(-3.0, 1.62, .84));
      add(new THREE.CylinderGeometry(.018, .018, 2.6, 5), dark2,
        M(-2.45, 3.05, .55, .95, 0, .95));
      add(new THREE.CylinderGeometry(.018, .018, 3.4, 5), dark2,
        M(-1.15, 2.15, .75, 1.05, 0, 1.15));
      add(new THREE.CylinderGeometry(.30, .30, .88, 12), [.12, .22, .48],
        M(-.35, .44, 1.35));
      add(new THREE.CylinderGeometry(.17, .13, .30, 10), [.30, .32, .34],
        M(2.15, .15, 1.75));
      add(new THREE.TorusGeometry(.34, .07, 7, 16), [.08, .08, .08],
        M(-2.35, .10, .85, Math.PI / 2));
    };
    place('tubewell', TUBEWELL.x, TUBEWELL.z, TUBEWELL.ry, 1, [
      { name: 'kotha', dx: -1.4, dz: -.7, shape: { kind: 'obb', hw: 1.31, hd: 1.16 },
        y0: 0, y1: 2.7, cls: 'hard', material: 'brick',
        entity: 'tubewell-kotha' },
      { name: 'motor', dx: .75, dz: .15, shape: { kind: 'obb', hw: .85, hd: .58 },
        y0: 0, y1: 1.22, cls: 'hard', material: 'iron',
        entity: 'interact:tubewell-motor' },
      { name: 'hauz', dx: 3.15, dz: .72, shape: { kind: 'obb', hw: .95, hd: .86 },
        y0: 0, y1: .82, cls: 'hard', material: 'brick' },
      { name: 'khal', dx: 7.6, dz: .72, shape: { kind: 'obb', hw: 3.6, hd: .90 },
        y0: 0, y1: .32, cls: 'steppable', material: 'earth', stepUp: .35 },
      { name: 'starter-pole', dx: -3.1, dz: 1.1, shape: { kind: 'circle', r: .12 },
        y0: 0, y1: 3.5, cls: 'hard', material: 'wood' },
      { name: 'drum', dx: -.35, dz: 1.35, shape: { kind: 'circle', r: .32 },
        y0: 0, y1: .88, cls: 'hard', material: 'iron', role: 'smallprop' }, // Drive68 lane10 drum rolls
      { name: 'cable', dx: -1.8, dz: .7, shape: { kind: 'obb', hw: 1.6, hd: .8 },
        y0: 1.8, y1: 3.5, cls: 'nonSolid', material: 'iron',
        nonSolidReason: 'starter cable overhead above head clearance' },
    ], tubewell);

    // Drive10 scattered stones (same merged props draw, ~240 x 8 tris
    // = ~1.9k, castShadow already on): half-buried displaced octahedra
    // along shoulders, bunds and open grass — the small hard detail
    // that sells tyre-to-ground contact off-road. Hash-placed, no
    // rand() consumed; surfaceAt keeps them off tar and crop rows.
    const stoneGeo = (i: number) => {
      const g = new THREE.OctahedronGeometry(1, 0);
      const pp = g.getAttribute('position');
      for (let v = 0; v < pp.count; v++) {
        const k = .78 + hash2(i * 7 + v, 121.3) * .45;
        pp.setXYZ(v, pp.getX(v) * k, pp.getY(v) * k, pp.getZ(v) * (.78 + hash2(i * 7 + v, 122.9) * .45));
      }
      g.computeVertexNormals();
      return g;
    };
    // Drive79 laneN: rusty grey-brown, NOT white. Old tones
    // (.44-.66 linear = .70-.84 sRGB) read as white rocks in sun
    // (Ratin). These are linear values like every other prop
    // (wood .20): sRGB ~.38-.52, warm grey with rust/dust cast.
    const stoneTones: RGB[] = [[.15, .12, .09], [.19, .14, .10], [.11, .10, .09], [.23, .16, .11]];
    let stones = 0;
    for (let i = 0; i < 520 && stones < 240; i++) {
      let x: number, z: number;
      if (i % 5 < 3) { // shoulder gravel spill
        const a = hash2(i, 131.7) * Math.PI * 2;
        const cx = Math.sin(a) * LOOP.a, cz = Math.cos(a) * LOOP.b;
        let nx = cx / (LOOP.a * LOOP.a), nz = cz / (LOOP.b * LOOP.b);
        const nl = Math.hypot(nx, nz); nx /= nl; nz /= nl;
        const off = (4.4 + Math.pow(hash2(i, 132.3), 1.5) * 6)
          * (hash2(i, 133.1) < .5 ? -1 : 1);
        x = cx + nx * off; z = cz + nz * off;
      } else { // open grass / field margins
        const a = hash2(i, 134.9) * Math.PI * 2;
        const r = 14 + Math.pow(hash2(i, 135.7), .8) * 145;
        x = Math.sin(a) * r; z = Math.cos(a) * r * .88;
      }
      const surf = surfaceAt(x, z);
      if (['pucca','kharanja','crop','ploughed','water','mud','ford','johad'].includes(surf.kind)) continue; // B39 wet kinds
      if (trackDist(x, z).d < 2.6) continue;
      if (Math.abs(x) <= CANAL_X
        && Math.abs(z - 3 * Math.sin(Math.PI * x / LOOP.a)) < 6.2) continue;
      // Drive79 laneN size census/fix: was sc .09-.33 (h .08-.29,
      // r=sc) for ALL ~240 — a third of them axle-height walls
      // for a scooter, and no rock was honestly large. Now ~13/14
      // are SMALL (sc .07-.24, h .06-.21: roll/bump per-tyre for
      // every gaadi, obstacle.ts stoneBumpM) and ~1/14 (~17) are
      // LARGE boulders (sc .30-.38, h .26-.33, r .30-.38: block
      // light gaadi, tractor/truck/pickup/lorry climb with lift).
      const large = stones % 14 === 13;
      const sc = large ? .30 + hash2(i, 136.3) * .08
        : .07 + Math.pow(hash2(i, 136.3), 2) * .17;
      place(`stone-${stones}`, x, z, hash2(i, 137.9) * Math.PI * 2, sc,
        [{ name: 'stone', shape: { kind: 'circle', r: 1 }, y0: 0, y1: .87,
           cls: 'steppable', material: 'stone', stepUp: .35 }], (add) => {
        add(stoneGeo(i), stoneTones[(hash2(i, 138.7) * stoneTones.length) | 0],
          M(0, .32, 0, 0, 0, 0, 1, .55, 1));
      }, heightAt(x, z) - .015);
      stones++;
    }

    // Drive29 W12: slalom cones (was InstancedMesh 1 main + 1 shadow)
    // and the B11 shop-glass backing plane (was +1 draw in placeGLB)
    // merged into this props mesh: same transforms, colliders, colours
    // (linear-space equivalents; props roughness .92 vs cone .7 — cones
    // read a touch matter, no shape/placement change).
    // (propStates cleared at the PROP_SPOTS loop above; spots from
    // coneSpots single source, Drive62 lane05)
    coneSpots(LOOP.b).forEach((cs, i) => {
      place(cs.id, cs.x, cs.z, 0, 1,
        [{ name: 'cone', shape: { kind: 'circle', r: CONE_R }, y0: 0, y1: .75,
           cls: 'pushable', material: 'plastic', vehiclePushable: true }],
        () => {});
      propStates.push(makeProp('cone', `${cs.id}:cone`, cs.x, cs.z,
        { idx: i }));
    });
    // Drive80 laneG: a traffic cone, not a party hat. Was one
    // ConeGeometry(.32,.75) in solid glossy orange — no base
    // flange, no reflective band, 8 identical instances, glossier
    // (rough .7) than every rusty prop around it. Same total
    // .75m height / centred origin / collider / syncProp law;
    // truncated body + square base + faded cream band (rusty
    // palette, not fresh white), vertex colours, dusty rough
    // .82, env .25 (props family), per-instance warm tint like
    // the other knockable kinds. Still 1 draw + 1 shadow.
    const conePart = (geo: THREE.BufferGeometry,
        c: [number, number, number], y: number) => {
      const g = geo.index ? geo.toNonIndexed() : geo;
      g.translate(0, y, 0);
      const n = g.getAttribute('position').count;
      const col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) col.set(c, i * 3);
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      return g;
    };
    const coneGeo = mergeGeometries([
      conePart(new THREE.BoxGeometry(.40, .045, .40),
        [.42, .15, .05], -.3525),               // base flange
      conePart(new THREE.CylinderGeometry(.065, .235, .73, 14),
        [.55, .20, .06], .01),                  // truncated body
      conePart(new THREE.CylinderGeometry(.132, .171, .16, 14, 1, true),
        [.72, .66, .52], .02),                  // faded band, ~7mm proud
    ])!;
    coneMesh = new THREE.InstancedMesh(coneGeo,
      new THREE.MeshStandardMaterial({ vertexColors: true,
        roughness: .82, envMapIntensity: .25 }), 8);
    coneMesh.castShadow = true; coneMesh.name = 'knockable-cones';
    { const tint = new THREE.Color();
      coneSpots(LOOP.b).forEach((cs, i) => {
        const h = hash2(cs.x * 3.1, cs.z * 2.7);
        tint.setRGB(.88 + .2 * h, .86 + .18 * h, .84 + .16 * h);
        coneMesh!.setColorAt(i, tint);
      });
      if (coneMesh.instanceColor) coneMesh.instanceColor.needsUpdate = true;
    }
    scene.add(coneMesh); updateRoadProps(0);
    // Integrator: w12 merged B11 backing plane DELETED — w08 enterable
    // Dakghar removed it because it blocked the doorway.

    const pos: number[] = [], nor: number[] = [], colA: number[] = [];
    for (const g of [...geos, ...dressing]) { // w09 dressing verbatim
      for (const v of g.getAttribute('position').array) pos.push(v);
      for (const v of g.getAttribute('normal').array) nor.push(v);
      for (const v of g.getAttribute('color').array) colA.push(v);
    }
    // Drive33 VRAM: index the merged props by exact-duplicate vertex
    // welding. The soup repeats every shared vertex; keys are the
    // exact float values, so every triangle is bit-identical, and
    // attribute VRAM drops ~2.4MB (index is Uint16 while unique
    // verts < 65536).
    // Drive44 w15: weld per spatial chunk instead of one mesh. The
    // single frustumCulled=false mesh submitted all 43,536 tris in
    // main + shadow from every viewpoint (87,072); 9 core+outer
    // chunks (propsChunk.ts) with frustumCulled=true let both passes
    // cull whole chunks — spawn-south 72,310 tris / 9 draws. Exact
    // triangle partition by centroid, shared material, image
    // unchanged, no pop (sphere test is conservative).
    const buckets = new Map<string, number[]>();
    for (const name of PROPS_CHUNKS) buckets.set(name, []);
    for (let t = 0; t < pos.length / 9; t++) {
      const cx = (pos[t * 9] + pos[t * 9 + 3] + pos[t * 9 + 6]) / 3;
      const cz = (pos[t * 9 + 2] + pos[t * 9 + 5] + pos[t * 9 + 8]) / 3;
      buckets.get(propsChunkKey(cx, cz))!.push(t);
    }
    const propsMat = themeMaterial('plaster',
      { name: 'theme-plaster-props' }); // lane15: env .18/rough .94, was env 1.0->.55 cap
    for (const [name, triIdx] of buckets) {
      if (triIdx.length === 0) continue;
      const weld = new Map<string, number>();
      const wPos: number[] = [], wNor: number[] = [], wCol: number[] = [],
        wIdx: number[] = [];
      for (const t of triIdx) for (let k = 0; k < 3; k++) {
        const v = t * 3 + k;
        const key = pos[v * 3] + ',' + pos[v * 3 + 1] + ',' + pos[v * 3 + 2]
          + ',' + nor[v * 3] + ',' + nor[v * 3 + 1] + ',' + nor[v * 3 + 2]
          + ',' + colA[v * 3] + ',' + colA[v * 3 + 1] + ',' + colA[v * 3 + 2];
        let n = weld.get(key);
        if (n === undefined) {
          n = weld.size; weld.set(key, n);
          wPos.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]);
          wNor.push(nor[v * 3], nor[v * 3 + 1], nor[v * 3 + 2]);
          wCol.push(colA[v * 3], colA[v * 3 + 1], colA[v * 3 + 2]);
        }
        wIdx.push(n);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(wPos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(wNor, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(wCol, 3));
      geo.setIndex(wIdx);
      geo.computeBoundingSphere();
      const props = new THREE.Mesh(geo, propsMat);
      props.name = name; props.castShadow = false; props.receiveShadow = true;
      props.frustumCulled = true;
      scene.add(props);
      // Drive87 lane-perf: sole props caster is a .12m-decimated
      // position-only proxy on SHADOW_PROXY_LAYER (spawn props
      // shadow 39,652 -> 19,339 tris). Name keeps the props-
      // prefix so AABB cull toggles visible/castShadow by the
      // shadow frustum exactly as it did for the main mesh;
      // main camera (layer 0) never draws it.
      const shadowProxy = new THREE.Mesh(
        decimateShadowGeometry(geo, PROPS_SHADOW_CELL_M), propsMat);
      shadowProxy.name = name + '-shadow';
      shadowProxy.castShadow = true; shadowProxy.receiveShadow = false;
      shadowProxy.frustumCulled = true;
      shadowProxy.layers.set(SHADOW_PROXY_LAYER);
      scene.add(shadowProxy);
    }
    // Drive34: fascia/blade/notice signs are textured planes in
    // dakghar.glb; the canvas sign planes are deleted. Non-solid
    // registry records stay, at the measured GLB sign bounds.
    {
      const sg = DAKGHAR_SIGNS;
      regNonSolid('dakghar-sign', sg.fascia.x, sg.fascia.z, sg.fascia.hw, sg.fascia.hd,
        sg.fascia.y0, sg.fascia.y1, 'wood',
        'Dakghar fascia sign (GLB)', 'fascia on parapet, overhead, wall collider behind');
      regNonSolid('dakghar-blade', sg.blade.x, sg.blade.z, sg.blade.hw, sg.blade.hd,
        sg.blade.y0, sg.blade.y1, 'wood',
        'Dakghar blade sign (GLB)', 'perpendicular two-faced blade sign overhead at east corner');
      regNonSolid('dakghar-board', sg.board.x, sg.board.z, sg.board.hw, sg.board.hd,
        sg.board.y0, sg.board.y1, 'wood',
        'notice board (GLB)', 'flush board on Dakghar wall, wall collider behind');
      regNonSolid('dakghar-cycle-hoops', -20.1, 49.9, 1.0, .1, 0, .8, 'iron',
        'cycle hoops (GLB)', 'thin hoops west of steps, no collider (ghost)');
    }
  }

  // Canal (+4 draws, ~3.6k tris): a straight-ish irrigation channel running
  // east-west through the gap between the interior fields (z ~ 0, gentle
  // S-bend that returns to z=0 exactly where it crosses the road loop at
  // x = +/-70), out through the flank fields to the fog. It cuts across
  // the single-ellipse monotony and is visible from most of the loop.
  // One merged mesh carries the levee banks, mud bed and reed tufts (dirt
  // map x vertex tint); the bridges are two further merged meshes —
  // weathered concrete (slab fascia, capped parapets, abutments, wing
  // walls, worn paint) and an asphalt deck top continuous with the road —
  // because sharing the banks' brown dirt map made them read as striped
  // timber planks. One merged strip is the water, its flow-streak map
  // scrolled along the channel at render time. Bank profile flattens to
  // grade at the two road crossings so no levee crest pokes through the
  // bridge decks, which sit just above the asphalt (deck top y=.105 vs
  // road .06, eased by approach ramps). B39: channel is CARVED (bed
  // -.83, water -.18, ford causeway -.40, johad basin + ghat at
  // JOHAD) and centreline colliders are DELETED — entry by geometry
  // at ford/ghat/bank slope, escapable by skill, never invisible wall.
  // Parapet/abutment/culvert concrete colliders stay (visible).
  {
    const bendZ = (x: number) => 3 * Math.sin(Math.PI * x / LOOP.a);
    const bendSlope = (x: number) => 3 * Math.PI / LOOP.a * Math.cos(Math.PI * x / LOOP.a);
    // Cross-section: [offset from centreline, height, tint multiplier].
    // Wet inner bank / mud bed are near-black against the pale dry crest
    // and the now-lighter water, so the channel cross-section (pale
    // levee -> dark wet edge -> bright glint lane) reads at distance.
    // B39 carved profile (height.ts CANAL_PROFILE, 13 cols): pale
    // crest -> wet mud band -> dark silt bed under the waterline.
    const canalTint: RGB[] = [[.54,.92,.44],[.88,.92,.62],[1.09,1.01,.72],
      [.38,.44,.29],[.11,.14,.10],[.09,.12,.09],[.08,.11,.08],
      [.09,.12,.09],[.11,.14,.10],[.38,.44,.29],
      [1.09,1.01,.72],[.88,.92,.62],[.54,.92,.44]];
    const profile = CANAL_PROFILE.map(([off, h], i) => [off, h, canalTint[i]] as [number, number, RGB]);
    const pos: number[] = [], uv: number[] = [], colA: number[] = [], idx: number[] = [];
    const pushVert = (x: number, y: number, z: number, u: number, v: number, c: RGB) => {
      pos.push(x, y, z); uv.push(u, v); colA.push(c[0], c[1], c[2]);
      return pos.length / 3 - 1;
    };
    const X0 = -CANAL_X, X1 = CANAL_X, STEP = 4.1, cols = profile.length;
    // B39: extra stations at ford/culvert/bridges so the 4 m causeway
    // and deck blends are sampled, not aliased by the 4.1 m grid.
    const xs: number[] = [];
    for (let xi = 0; xi <= 100; xi++) xs.push(X0 + xi * STEP);
    for (const fx of [FORD_X - 3.5, FORD_X - 2, FORD_X, FORD_X + 2, FORD_X + 3.5,
      CULVERT_X - 2.3, CULVERT_X + 2.3, -99.6, -90.4, 90.4, 99.6]) xs.push(fx);
    xs.sort((a, b) => a - b);
    for (let xi = 0; xi < xs.length; xi++) { const x = xs[xi];
      const zc = bendZ(x), slope = bendSlope(x), nl = Math.hypot(1, slope);
      const nx = -slope / nl, nz = 1 / nl; // profile normal in XZ
      const fw = fordWeight(x);
      for (const [off, , tint] of profile) {
        // Wobble only on the outer bank: inner slope/bed stay phase-
        // locked to canalHeight (mesh = physics within ~1 cm).
        const wob = 1 + .05 * Math.sin(x * .21 + off * 1.7) * smooth(3.4, 5.6, Math.abs(off));
        const k = .76 + .44 * fbm(x * .13 + 4.4, off * 1.15 + 1.2);
        const gravel: RGB = [.74, .69, .58]; // ford causeway wet gravel
        const t = fw > 0 && Math.abs(off) <= 4.4
          ? mix3(tint, gravel, fw * .85) : tint;
        pushVert(x + nx * off * wob, canalHeight(x, off),
          zc + nz * off * wob, x / 6, (off + 5.6) / 3.2,
          [t[0] * k, t[1] * k, t[2] * k]);
      }
      if (xi < xs.length - 1) {
        const base = xi * cols;
        for (let j = 0; j < cols - 1; j++) {
          const a = base + j;
          idx.push(a, a + 1, a + cols, a + 1, a + cols + 1, a + cols); // up-facing
        }
      }
    }
    // B39 ford kerb stones + guide posts (merged, +0 draws): visible
    // edge of the causeway; kerb colliders are the stones themselves.
    const pushBox = (cx: number, cy: number, cz: number,
      sx: number, sy: number, sz: number, tint: RGB) => {
      const F: [number, number, number][][] = [
        [[-1,1,-1],[1,1,-1],[1,1,1],[-1,1,1]], [[-1,-1,1],[1,-1,1],[1,-1,-1],[-1,-1,-1]],
        [[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1]], [[1,-1,1],[-1,-1,1],[-1,1,1],[1,1,1]],
        [[-1,-1,1],[-1,-1,-1],[-1,1,-1],[-1,1,1]], [[1,-1,-1],[1,-1,1],[1,1,1],[1,1,-1]]];
      for (const f of F) {
        const ids = f.map(([fx, fy, fz]) => pushVert(
          cx + fx * sx / 2, cy + fy * sy / 2, cz + fz * sz / 2, 0, 0, tint));
        idx.push(ids[0], ids[1], ids[2], ids[0], ids[2], ids[3]);
      }
    };
    // Drive29 w06 canal census: banks heightfield, water trigger
    // capsules along the bend (NO centreline invisible wall), reeds
    // nonSolid. Wading/stuck physics reads heightAt/water depth.
    regHeightfield('canal-banks', 0, 0, CANAL_X, 6.2, -1.2, .4, 'earth',
      'canal bank relief mesh');
    regHeightfield('johad-banks', JOHAD.x, JOHAD.z, JOHAD.rx * 1.3,
      JOHAD.rz * 1.3, -1, .4, 'earth', 'johad bowl relief mesh');
    for (let wi = 0; wi < 40; wi++) {
      const ax = -CANAL_X + wi * (2 * CANAL_X / 40);
      const bx = -CANAL_X + (wi + 1) * (2 * CANAL_X / 40);
      regCapsule(`canal-water-${wi}`, ax, bendZ(ax), bx, bendZ(bx), 2.81,
        -.6, WATER_Y.canal, 'trigger', 'water', 'canal water surface',
        { entity: 'water:canal' });
    }
    regCircle('johad-water', JOHAD.x, JOHAD.z, (JOHAD.rx + JOHAD.rz) / 2,
      -.8, WATER_Y.johad, 'trigger', 'water', 'johad water disc',
      { entity: 'water:johad' });
    regNonSolid('canal-reeds', 0, 0, CANAL_X, 5.6, -.2, .9, 'foliage',
      'canal reed clumps', 'soft reed vegetation on banks');
    for (const e of [-1, 1]) for (let off = -4.2; off <= 4.21; off += 1.05) {
      const kx = FORD_X + e * 2.15, kz = bendZ(kx) + off;
      pushBox(kx, canalHeight(kx, off) + .07, kz, .34, .24, .52, [.20, .17, .13]); // laneN rusty grey (was near-white)
      // Drive63 lane06: y0 = terrain seat, span = visual exposed
      // .19 (box bottom buried .05); was span .24.
      regObb(`ford-kerb:${e},${off.toFixed(2)}`, kx, kz, .17, .26, 0,
        canalHeight(kx, off), canalHeight(kx, off) + .19,
        'steppable', 'stone', 'ford kerb stone .34x.52', { stepUp: .35 });
    }
    for (const e of [-1, 1]) for (const zs of [-1, 1]) {
      const px = FORD_X + e * 2.35, pz = bendZ(px) + zs * 4.9;
      pushBox(px, canalHeight(px, zs * 4.9) + .45, pz, .13, .95, .13, [.92, .90, .84]);
      pushBox(px, canalHeight(px, zs * 4.9) + .82, pz, .15, .18, .15, [1.25, .38, .30]);
      regCircle(`ford-post:${e},${zs}`, px, pz, .09,
        canalHeight(px, zs * 4.9), canalHeight(px, zs * 4.9) + .95,
        'hard', 'concrete', 'ford marker post .13 sq',
        { role: 'breakaway' }); // Drive64 lane18: 9cm marker, not a wall
    }
    // B39 johad basin + ghat (merged into banks draw): radial rings
    // displaced by johadHeight — mesh = physics; clay ring dark,
    // rim bund grassy. Water disc joins the water strip below.
    {
      const rings = [0, .3, .55, .7, .78, .84, .9, .94, .97, 1.0, 1.05, 1.1, 1.14, 1.22, 1.3];
      const SEG = 56, base0 = pos.length / 3;
      for (const e of rings) for (let i = 0; i < SEG; i++) {
        const a = i / SEG * Math.PI * 2;
        const x = JOHAD.x + Math.cos(a) * e * JOHAD.rx;
        const z = JOHAD.z + Math.sin(a) * e * JOHAD.rz;
        const tint: RGB = e < .88 ? [.10, .13, .09] : e < 1.0 ? [.30, .26, .17]
          : e < 1.1 ? [.62, .58, .40] : [.54, .92, .44];
        const k = .8 + .35 * fbm(x * .3, z * .3);
        pushVert(x, johadHeight(x, z), z, x / 6, z / 6,
          [tint[0] * k, tint[1] * k, tint[2] * k]);
      }
      for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < SEG; i++) {
        const a = base0 + r * SEG + i, b = base0 + r * SEG + (i + 1) % SEG;
        idx.push(a, b, a + SEG, b, b + SEG, a + SEG);
      }
    }
    // Reed clumps on the inner banks, hour-11 softening: the old tall
    // (.85-1.5 m) saturated single-triangle blades read as green spikes.
    // Now clumps are gated by low-frequency noise (dense beds in runs,
    // bare wet bank between), each clump is a low dark-olive mound mass
    // plus 6 short (.42-.8 m), wide, blunt-tipped trapezoid blades
    // fanned in X and Z with a strong droop lean, in desaturated
    // olive/straw tones. Hash-placed (no rand()), skipped at bridges.
    // 70 clumps x 13 tris = 910 tris vs ~440 before, same merged draw.
    // Hour-13 density: attempts every ~1.45 m (was 2.2), gate .52->.46,
    // and ~40% of clumps sit on the outer crest/apron (off 3.3-4.3,
    // base y .30) so both levee lines carry vegetation, not just the
    // waterline. Bridge exclusion widened 10->11 m; nothing here can
    // reach the road corridor. ~+0.8k tris in the same merged draw.
    for (let i = 0; i < 262; i++) {
      const x = -189 + i * 1.45 + hash2(i, 7.1) * 1.0;
      if (Math.abs(Math.abs(x) - LOOP.a) < 11) continue;
      if (Math.abs(x - FORD_X) < 4 || Math.abs(x - CULVERT_X) < 4) continue;
      const side = hash2(i, 5.9) < .5 ? -1 : 1;
      // Clump gate: beds where the noise is high on this side, gaps
      // elsewhere — clustering is what stops the picket-fence look.
      if (fbm(x * .045 + side * 3.7, side * 1.9 + 5.1) < .46) continue;
      const outer = hash2(i, 10.7) < .4;
      const off = side * (outer ? 3.8 + hash2(i, 9.4) * .9 : 2.9 + hash2(i, 9.4) * .35), zc = bendZ(x);
      const by = canalHeight(x, off) + .02; // B39 carved bank height
      const slope = bendSlope(x), nl = Math.hypot(1, slope);
      const bx = x - slope / nl * off, bz = zc + off / nl;
      // Low mound mass under the blades (wide, dark) so the clump has a
      // soft body instead of bare spikes rising from the mud.
      const mg = .8 + hash2(i, 6.3) * .35;
      const mc: RGB = [.24 * mg, .38 * mg, .18 * mg];
      const mw = .55 + hash2(i, 6.9) * .3, mh = .3 + hash2(i, 7.7) * .16;
      const m0 = pushVert(bx - mw, by, bz - side * .1, 0, 0, mc);
      const m1 = pushVert(bx + mw, by, bz - side * .1, 0, 0, mc);
      const m2 = pushVert(bx + (hash2(i, 8.3) - .5) * .3, by + mh, bz + side * .14, 0, 1,
        [mc[0] * 1.25, mc[1] * 1.2, mc[2] * 1.1]);
      idx.push(m0, m1, m2);
      for (let b = 0; b < 6; b++) {
        const hb = i * 6 + b;
        const lean = (hash2(hb, 1.7) - .5) * .7, hgt = (.42 + hash2(hb, 2.9) * .38) * (outer ? .8 : 1);
        const w = .11 + hash2(hb, 3.1) * .05; // wide base, blunt tip below
        const ox = (b - 2.5) * .16 + (hash2(hb, 3.7) - .5) * .08;
        const oz = (hash2(hb, 4.3) - .5) * .3;
        const g = .8 + hash2(hb, 4.1) * .45;
        // Desaturated olive -> straw-green tip (was neon [.36,.82,.30]).
        const c: RGB = [.30 * g, .5 * g, .22 * g];
        const tip: RGB = [c[0] * 1.55, c[1] * 1.28, c[2] * 1.15];
        const droop = side * (.18 + hash2(hb, 4.9) * .22);
        const v0 = pushVert(bx + ox - w, by, bz + oz, 0, 0, c);
        const v1 = pushVert(bx + ox + w, by, bz + oz + .05, 0, 0, c);
        const v2 = pushVert(bx + ox + lean * .5 + w * .34, by + hgt, bz + oz + droop, 0, 1, tip);
        const v3 = pushVert(bx + ox + lean * .5 - w * .34, by + hgt * .94, bz + oz + droop, 0, 1, tip);
        idx.push(v0, v1, v2, v0, v2, v3);
      }
    }
    // Bridge colliders (geometry below, after the banks mesh): parapet
    // lines plug the road-corridor sides, abutment side stubs + wing
    // walls plug the bank corners. The corridor itself stays OPEN.
    // Bridge colliders measured from the addBox geometry below:
    // parapet = ONE capsule per side (was r.4 chain, .4m gaps),
    // deck steppable, abutment stubs + wing walls hard. Group id prefix
    // 'bridge-e/w:' whitelists butt joints in the probe manifest.
    for (const s of [-1, 1]) {
      const bx = s * LOOP.a, g = s < 0 ? 'bridge-w' : 'bridge-e';
      regObb(`${g}:deck`, bx, 0, 4.45, 5.3, 0, 0, .1, 'steppable',
        'concrete', 'bridge deck slab', { stepUp: .35 });
      for (const e of [-1, 1]) {
        regCapsule(`${g}:parapet-${e}`, bx + e * 4.35, -5.15, bx + e * 4.35, 5.15,
          .25, .1, .88, 'hard', 'concrete', 'bridge parapet cap .5 wide',
          { role: 'parapet' });
      }
      for (const zs of [-1, 1]) {
        for (const e of [-1, 1]) {
          // Drive79 lane F (Ratin: bridge wall, vehicles stuck): the
          // abutment was ONE hard OBB hw 4.8 spanning the whole road
          // corridor under each deck end (top y=-.02). Walk crossed
          // (footY .06-.105 gates it out) but vehicle resolve passes
          // no footY, so every gaadi wall-stopped on buried concrete
          // at both ends of both bridges. Side stubs only now: inner
          // edge |dx|=4.10 flush with the parapet inner face, outer
          // 4.80 = visual abutment edge; the centre visual is under
          // deck/approach ramp, never a surface an actor meets.
          regObb(`${g}:abutment-${e},${zs}`, bx + e * 4.45, zs * 4.95,
            .35, .425, 0, -.52, -.02, 'nonSolid', 'concrete',
            'bridge abutment side stub',
            // Drive126 lane WORLD: top -.02 is buried — gaadi already
            // roll over free (obstacle buried-top law) and hero footY
            // gates it out, but NPC/animal resolve passes no footY,
            // so the stub was an invisible wall on the bank patri.
            // Parapet + wing wall carry the visible solid; census
            // entry stays, class tells the truth.
            { nonSolidReason: 'buried abutment top -.02 under deck/bank; parapet+wingwall block above' });
          const dirX = e * .52, dirZ = zs * .855;
          const wx = bx + e * 4.65 + dirX * 1.45, wz = zs * 5.05 + dirZ * 1.45;
          regCapsule(`${g}:wingwall-${e},${zs}`,
            wx - dirX * 1.355, wz - dirZ * 1.355, wx + dirX * 1.355, wz + dirZ * 1.355,
            .22, -.34, .3, 'hard', 'concrete', 'bridge wing wall');
        }
      }
    }
    const bankGeo = new THREE.BufferGeometry();
    bankGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    bankGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    bankGeo.setAttribute('color', new THREE.Float32BufferAttribute(colA, 3));
    bankGeo.setIndex(idx); bankGeo.computeVertexNormals();
    const bankMat = new THREE.MeshStandardMaterial({
      map: dirtTex(), roughness: 1, vertexColors: true, side: THREE.DoubleSide, // B11: banks stay DoubleSide (open relief shell, underside visible in channel)
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -13,
    });
    // B13 cast trim: banks are terrain, not casters. World-spanning +
    // frustumCulled=false meant the whole canal bank geometry was
    // vertex-shaded in the shadow pass every frame for a sub-texel
    // self-shadow; bridge parapets (conc, below) still cast, banks
    // still receive. Revisit if chunking (L8 T3b) splits this mesh.
    // Drive46 w02: x-bands with frustum culling (was one
    // frustumCulled=false mesh submitting the whole 410 m canal
    // from every viewpoint; same triangles/material, cast off).
    // Drive51 w09: 4 bands -> 3 (centre band merged): the two
    // centre bands were both in frame at spawn, so the split
    // cost +1 draw there and saved no tris; outer bands stay
    // separate so far reaches still cull. Spawn tris unchanged.
    // Drive52 w07: 3 bands -> 1. Census (buildWorld, spawn, all
    // four headings, main+shadow): all 3 bands submit in every
    // spawn view (their spheres span the canal bend), so the
    // split costs +2 draws and saves 0 tris at spawn; whole
    // banks are only 6,364 tris, so the far-reach cull it gave
    // up is worth at most ~1.3k tris in a far district. Draws
    // are the binding budget. Same triangles/material.
    {
      // Drive63 lane14 x-third split: spawn census still submitted
      // all 6,364 tris/3 draws (band spheres span the canal bend
      // and intersect the frustum). Drive64 lane14: 42 m grid
      // partition + 110/118 m nearest-point distance cull
      // (perfCull gridCullKey): Node model spawn 6,364/3 ->
      // 2,614/5, pose mean 1,779. Same triangles/material.
      for (const chunk of chunkGeometry(bankGeo,
          (cx, _cy, cz) => gridCullKey(cx, cz))) {
        const m = new THREE.Mesh(chunk, bankMat);
        m.name = 'canal-banks'; m.receiveShadow = true; scene.add(m);
        m.visible = false; // updateWorldInstances owns it
        distanceCullables.push({ mesh: m,
          centre: chunk.boundingSphere!.center,
          radius: chunk.boundingSphere!.radius,
          nearM: GRID_CULL_NEAR_M, farM: GRID_CULL_FAR_M,
          box: distCullBox(m), on: false });
      }
    }

    // Bridges (+2 draws, ~570 tris): both crossings merged into one
    // concrete mesh + one asphalt mesh. Face-local UVs at true scale
    // (concrete tile 2.4 m, asphalt 4.2 m matching the road ribbon's
    // along-length tile) so no face smears into planks; vertex tint
    // separates cap / parapet / wet abutment / groove / worn paint.
    {
      type Part = { pos: number[]; uv: number[]; col: number[]; idx: number[] };
      const conc: Part = { pos: [], uv: [], col: [], idx: [] };
      const asph: Part = { pos: [], uv: [], col: [], idx: [] };
      const FACES: [number, number, number][][] = [
        [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]],
        [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]],
        [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]],
        [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]],
        [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]],
        [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]],
      ];
      // Box with unshared corners (flat faces), optional yaw for wing
      // walls. UV axes follow the face plane, never a world projection.
      const addBox = (p: Part, cx: number, cy: number, cz: number,
        sx: number, sy: number, sz: number, tint: RGB, uvScale: number, rotY = 0) => {
        const vary = .94 + .1 * hash2(cx * 1.31 + sx, cz * 1.73 + sz);
        const cos = Math.cos(rotY), sin = Math.sin(rotY);
        FACES.forEach((f, fi) => {
          const ids = f.map(([fx, fy, fz]) => {
            const lx = fx * sx / 2, ly = fy * sy / 2, lz = fz * sz / 2;
            p.pos.push(cx + lx * cos + lz * sin, cy + ly, cz - lx * sin + lz * cos);
            const [u, v] = fi < 2 ? [lz, ly] : fi < 4 ? [lx, lz] : [lx, ly];
            p.uv.push((u + cx * .37) * uvScale, (v + cz * .29) * uvScale);
            p.col.push(tint[0] * vary, tint[1] * vary, tint[2] * vary);
            return p.pos.length / 3 - 1;
          });
          p.idx.push(ids[0], ids[1], ids[2], ids[0], ids[2], ids[3]);
        });
      };
      const CONC = 1 / 2.4, ASPH = 1 / 4.2;
      const parapet: RGB = [1, .99, .95], cap: RGB = [1.15, 1.13, 1.08],
        slab: RGB = [.96, .95, .92], wetConc: RGB = [.79, .78, .75],
        groove: RGB = [.46, .46, .44], paint: RGB = [1.48, 1.41, 1.10],
        dashPaint: RGB = [1.58, 1.53, 1.28];
      for (const s of [-1, 1]) {
        const bx = s * LOOP.a;
        // Deck slab: concrete fascia seen from the canal, top y=.10.
        addBox(conc, bx, .03, 0, 8.9, .14, 10.6, slab, CONC);
        // Asphalt running surface between the parapets, top y=.105,
        // plus approach ramps easing down to the road ribbon (y=.06).
        addBox(asph, bx, .0875, 0, 8.0, .035, 10.6, [1, 1, 1], ASPH);
        for (const zs of [-1, 1]) {
          const base = asph.pos.length / 3;
          const quad: [number, number, number][] = [
            [bx - 4.0, .105, zs * 5.3], [bx + 4.0, .105, zs * 5.3],
            [bx + 4.0, .064, zs * 6.55], [bx - 4.0, .064, zs * 6.55]];
          for (const [x, y, z] of quad) {
            asph.pos.push(x, y, z);
            asph.uv.push((x - bx) * ASPH, z * ASPH);
            asph.col.push(.97, .97, .96);
          }
          if (zs > 0) asph.idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
          else asph.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
        }
        // Worn paint continuing the road's edge lines + centre dashes
        // across the deck (concrete map showing through = chipped paint).
        for (const e of [-1, 1])
          addBox(conc, bx + e * 3.65, .108, 0, .18, .016, 10.6, paint, CONC);
        for (const dz of [-3.4, 3.4])
          addBox(conc, bx, .108, dz, .3, .016, 2.2, dashPaint, CONC);
        for (const e of [-1, 1]) {
          // Solid parapet with overhanging cap, shadow groove and
          // expansion joints — reads as cast concrete, not stacked planks.
          addBox(conc, bx + e * 4.35, .44, 0, .34, .68, 10.6, parapet, CONC);
          addBox(conc, bx + e * 4.35, .83, 0, .5, .1, 10.8, cap, CONC);
          addBox(conc, bx + e * 4.35, .63, 0, .37, .055, 10.6, groove, CONC);
          for (const jz of [-2.65, 0, 2.65])
            addBox(conc, bx + e * 4.35, .44, jz, .37, .68, .06, groove, CONC);
        }
        for (const zs of [-1, 1]) {
          // Abutment under each deck end, wider than the slab, darker
          // (damp) concrete; wing walls flare out along the banks.
          addBox(conc, bx, -.27, zs * 4.95, 9.6, .5, .85, wetConc, CONC);
          for (const e of [-1, 1]) {
            const dirX = e * .52, dirZ = zs * .855, rotY = Math.atan2(dirX, dirZ);
            const wx = bx + e * 4.65 + dirX * 1.45, wz = zs * 5.05 + dirZ * 1.45;
            addBox(conc, wx, -.05, wz, .35, .58, 3.1, [.88, .87, .84], CONC, rotY);
            addBox(conc, wx, .27, wz, .45, .07, 3.15, cap, CONC, rotY);
          }
        }
      }
      const buildPart = (p: Part, mat: THREE.Material, cast: boolean,
          name: string) => {
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(p.pos, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(p.uv, 2));
        geo.setAttribute('color', new THREE.Float32BufferAttribute(p.col, 3));
        geo.setIndex(p.idx); geo.computeVertexNormals();
        // Drive46 w02: west bridge / culvert / east bridge chunks
        // frustum-cull independently (was frustumCulled=false:
        // both bridges submitted main+shadow from spawn).
        // Drive52 w07: chunks deleted. Census (buildWorld, spawn,
        // all four headings): all 3 conc chunks submit main+shadow
        // and all 3 asph chunks submit main in EVERY spawn view
        // (chunk spheres intersect both frustums from spawn), so
        // chunking costs +6 draws and saves 0 tris there. Whole
        // bridges are 708 conc + 44 asph tris; unchunked worst
        // case elsewhere is +1,460 submitted tris for -6 draws.
        // Same triangles/material/cast/receive.
        if (name === 'bridge-asph') {
          // Drive53 w06: deck asphalt merges into the road ribbon
          // mesh (same asphalt map/roughness/vertex colours; the
          // road material's bump now applies to the deck too, which
          // is the same surface). -1 draw in every frame; the road
          // sphere already submits every frame, so the 44 deck tris
          // ride it at zero extra tri cost wherever the deck was
          // submitted before (worst +44 where it used to cull).
          roadMesh.geometry = mergeGeometries([roadMesh.geometry, geo])!;
          roadMesh.geometry.computeBoundingSphere();
          return;
        }
        const mesh = new THREE.Mesh(geo, mat);
        mesh.name = name;
        mesh.castShadow = cast; mesh.receiveShadow = true;
        scene.add(mesh);
      };
      addBox(conc, CULVERT_X, .02, .2, 4.4, .16, 13.0, slab, CONC);
      addBox(asph, CULVERT_X, .0875, .2, 4.0, .035, 13.0, [1, 1, 1], ASPH);
      for (const e of [-1, 1]) {
        addBox(conc, CULVERT_X + e * 2.2, .32, .2, .3, .45, 10.6, parapet, CONC);
        addBox(conc, CULVERT_X + e * 2.2, .57, .2, .42, .07, 10.8, cap, CONC);
      }
      buildPart(conc, new THREE.MeshStandardMaterial({
        map: concreteTex(), roughness: .93, vertexColors: true }), true,
        'bridge-conc');
      buildPart(asph, new THREE.MeshStandardMaterial({
        map: asphaltTex(), roughness: .94, vertexColors: true }), false,
        'bridge-asph');
    }

    // Water strip: width breathes along its length; five columns grade
    // wet dark bank edge -> shallow -> deep centre (vertex colour, divided
    // by the streak map's mid-grey base so final tones stay deep canal
    // green, not flat bright teal), with algae patches at the edges and
    // slow flow bands along the length. The streak map scrolls along U
    // (~0.3 m/s) via onBeforeRender — no main.ts tick needed — and the low
    // roughness lets the sun glint travel as the camera does. B39 y=-.18 sits
    // over the carved bed (-.83) / ford (-.40), under bridge decks,
    // and above the ground-wear decals (.04, renderOrder 2) so dirt
    // patches never paint over the water.
    const wPos: number[] = [], wUv: number[] = [], wCol: number[] = [], wIdx: number[] = [];
    // Drive53 w06: step 2.05 -> 4.1 m (same endpoints, -800 tris).
    // Bend chord error at 4.1 m is ~7 mm (bend curvature
    // 3*(pi/95)^2); flow/algae vertex bands are ~18 m wavelength,
    // ford foam still samples x=-40.9 (fordWeight 1). Johad disc
    // 56 -> 40 segments (-128 tris): shore ring stays the datum
    // ellipse, 40-gon chord sagitta at rx~14 m is ~4 cm under the
    // shore reeds/bank overlap.
    const WSTEP = 4.1, WCOLS = 5;
    for (let wi = 0; wi <= 100; wi++) { const x = X0 + wi * WSTEP;
      const zc = bendZ(x), slope = bendSlope(x), nl = Math.hypot(1, slope);
      const nx = -slope / nl, nz = 1 / nl;
      const halfW = CANAL_WATER_HALF_W * (.35 + .65 * (1 - smooth(196, CANAL_X, Math.abs(x)))); // Drive29 datum waterline
      // Large-scale brightness bands along the length (~18 m apart,
      // plus slow fbm patches) so the strip breaks into bright/dark
      // reaches in stills at range, not just via the scrolling map.
      const flow = .78 + .58 * Math.pow(.5 + .5 * Math.sin(x * .35 + Math.sin(x * .09) * 2.2), 2)
        * (.8 + .4 * fbm(x * .03 + 8.8, 3.6));
      const algae = smooth(.58, .82, fbm(x * .07 + 6.3, 2.2));
      // Light green-brown canal tones, roughly double the old values:
      // with the lighter streak map the mean water now reads as sunlit
      // sediment-green against the near-black wet bank, the centre
      // column is warmest/brightest under the texture's glint lane, and
      // the edge columns stay dark so the waterline keeps its contrast.
      const edge = mix3([.13, .24, .15], [.2, .34, .14], algae * .8);
      const shallow: RGB = [.33, .54, .35], deep: RGB = [.37, .58, .38];
      const cols: [number, RGB][] = [[-1, edge], [-.55, shallow],
        [0, [deep[0] * 1.22, deep[1] * 1.14, deep[2] * 1.02]], [.55, shallow], [1, edge]];
      const foam = fordWeight(x); // B39 pale lap over the causeway
      for (const [cf, c0] of cols) {
        const c = foam > 0 ? mix3(c0, [.85, .92, .80], foam * .55) : c0;
        wPos.push(x + nx * cf * halfW, WATER_Y.canal, zc + nz * cf * halfW);
        wUv.push(x / 11, (cf + 1) / 2); // 11 m tile: streaks stay large at range
        wCol.push(c[0] * flow, c[1] * flow, c[2] * flow);
      }
      if (wi < 100) {
        const base = wi * WCOLS;
        for (let j = 0; j < WCOLS - 1; j++) {
          const a = base + j;
          wIdx.push(a, a + 1, a + WCOLS, a + 1, a + WCOLS + 1, a + WCOLS); // up-facing
        }
      }
    }
    { // Johad water disc (same draw): shore ring = JOHAD_SHORE_E (datum)
      const rings = [0, .4, .7, .88, JOHAD_SHORE_E], SEG = 40, base0 = wPos.length / 3; // datum shore
      for (const e of rings) for (let i = 0; i < SEG; i++) {
        const a = i / SEG * Math.PI * 2;
        const x = JOHAD.x + Math.cos(a) * e * JOHAD.rx;
        const z = JOHAD.z + Math.sin(a) * e * JOHAD.rz;
        const c: RGB = e > .9 ? [.16, .28, .16] : [.34, .52, .36];
        wPos.push(x, WATER_Y.johad, z); wUv.push(x / 11, z / 11);
        wCol.push(c[0], c[1], c[2]);
      }
      for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < SEG; i++) {
        const a = base0 + r * SEG + i, b = base0 + r * SEG + (i + 1) % SEG;
        wIdx.push(a, a + SEG, b, b, a + SEG, b + SEG);
      }
    }
    const waterGeo = new THREE.BufferGeometry();
    waterGeo.setAttribute('position', new THREE.Float32BufferAttribute(wPos, 3));
    waterGeo.setAttribute('uv', new THREE.Float32BufferAttribute(wUv, 2));
    waterGeo.setAttribute('color', new THREE.Float32BufferAttribute(wCol, 3));
    waterGeo.setIndex(wIdx); waterGeo.computeVertexNormals();
    const wTex = waterTex();
    wTex.anisotropy = 8; // grazing-angle streaks survive minification better
    const waterMat = new THREE.MeshStandardMaterial({
      map: wTex, bumpMap: wTex, bumpScale: .16, // gentle relief; strong bump minified to noise
      // Roughness .09 gave a needle-thin specular that vanished in
      // stills; .24 spreads the sun glint into a broad lane.
      vertexColors: true, roughness: .24, metalness: 0,
      transparent: true, opacity: .97, emissive: 0x0b140a, depthWrite: false, // B11: was writing depth (transparent) - occluded dust/contact behind it
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4, // B11 L4: y.045 only 5mm over wear .04
    });
    // Flowing water: scroll the streak map downstream (+x). Tile is 11 m,
    // so 0.028 tile/s ~ 0.3 m/s — a lazy irrigation current.
    // Drive51 w09: x-bands deleted (was Drive46 4 bands). Whole
    // water strip + johad disc is 1,120 tris (Drive53 w06 step
    // trim, was 2,048); banding saved
    // <=1.5k tris at cost of +2 draws at spawn (3 bands in
    // frame). Draws bind, tris do not: one mesh, same material/
    // renderOrder/scroll, +296 tris submitted at spawn.
    {
      const m = new THREE.Mesh(waterGeo, waterMat);
      m.name = 'canal-water';
      m.onBeforeRender = () => { wTex.offset.x = -(performance.now() * 0.000028) % 1; };
      m.receiveShadow = true; m.renderOrder = 4; scene.add(m);
    }

    // B39: centreline channel colliders DELETED (L4 invisible wall).
    // Entry/exit is geometry: ford causeway, ghat steps, bank slope.
    // Only visible concrete remains: parapet/abutment (above), culvert
    // sides (below), ford kerb stones + guide posts (above).
    // Culvert: parapet capsules (was r.35 chain @1.4m = .7m gaps,
    // exactly hero diameter) + steppable deck.
    regObb('culvert:deck', CULVERT_X, .2, 2.2, 6.5, 0, 0, .1, 'steppable',
      'concrete', 'culvert deck slab', { stepUp: .35 });
    for (const e of [-1, 1])
      regCapsule(`culvert:parapet-${e}`, CULVERT_X + e * 2.2, .2 - 5.19,
        CULVERT_X + e * 2.2, .2 + 5.19, .21, .1, .605, 'hard', 'concrete',
        'culvert parapet cap .42 wide', { role: 'parapet' });
  }
  collectAabbCullables(scene); // Drive68 lane14 AABB cull registry
  halfFloatColourNormal(scene); // Drive49 w14: -2.32MB VRAM (above)
  refreshLegacy(); // Drive29 w06: legacy views truthful from frame 1

  return { sun, trees, hemi, skyMat: sky.material as THREE.ShaderMaterial };
}
