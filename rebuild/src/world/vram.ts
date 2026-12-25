// vram.ts — Drive30 w05: first VRAM measurement vs the ≤96MB cap
// (Master Plan v2.0 §12; drive30-plan: "no trusted VRAM measurement
// exists at all"). renderer.info.memory only counts objects, so this
// walks the live scene and sums the bytes the GPU actually holds:
//   geometry  unique BufferAttribute objects + index + morph +
//             instanceMatrix arrays. THREE keys GPU buffers by
//             BufferAttribute identity (WebGLAttributes WeakMap), so
//             attribute objects SHARED across geometries (the 16
//             per-field bund/furrow meshes share one pos/uv/color/
//             normal set) upload ONCE and must count once — counting
//             per-geometry uuid overcounted Drive32 geo by 64.3MB.
//             Conversely cloned attributes (new object, same typed
//             array) DO upload again and count again.
//   textures  unique textures reachable from scene materials (every
//             slot), image w*h*bytesPerPixel, +1/3 for the mip chain
//             when mipmapped; cube/env faces counted per face
//   targets   drawing buffer (colour + depth/stencil) at the real
//             pixel ratio, plus each shadow map render target
// Drive32 w43: totalMB INCLUDES the MSAA pair when antialias is on;
// msaaMB is breakdown only, already inside totalMB.
// Not counted (stated, small): shader programs/uniform buffers,
// driver alignment/fragmentation.
// Pure traversal: no allocation beyond the seen-sets; main.ts caches
// it and recomputes at most every 2s / on memory-count change.
import * as THREE from 'three';

export interface VramReport {
  totalMB: number; geometryMB: number; textureMB: number;
  targetMB: number; msaaMB: number;
  geometries: number; textures: number;
  /** renderer.info.memory counts, for cross-checking the walk. */
  infoGeometries: number; infoTextures: number;
}

const MB = 1024 * 1024;
// THREE texture format -> bytes per texel (uncompressed formats this
// game ships; compressed/KTX2 would need block-size math here).
function bytesPerTexel(tex: THREE.Texture): number {
  let channels: number;
  switch (tex.format) {
    case THREE.RedFormat: channels = 1; break;
    case THREE.RGFormat: channels = 2; break;
    case THREE.RGBFormat: channels = 3; break;
    case THREE.DepthFormat: return 4;
    case THREE.DepthStencilFormat: return 4;
    default: channels = 4; // RGBAFormat and friends
  }
  // Drive34: texel size follows the component type, not just the
  // format. The PMREM env target (main.ts fromEquirectangular) is
  // RGBA HalfFloat = 8B/texel; counting 4 undercounted it by half
  // (~0.33MB at 336x256). FloatType (bone textures) is 16B RGBA.
  const typeBytes = tex.type === THREE.HalfFloatType ? 2
    : tex.type === THREE.FloatType ? 4 : 1;
  return channels * typeBytes;
}

function textureBytes(tex: THREE.Texture): number {
  const img: any = tex.image;
  if (!img) return 0;
  // Cube/env: image is an array of faces (or a PMREM target handled
  // as a render target by the caller, not a material slot).
  const faces: any[] = Array.isArray(img) ? img : [img];
  let bytes = 0;
  for (const f of faces) {
    const w = f?.width ?? f?.videoWidth ?? 0;
    const h = f?.height ?? f?.videoHeight ?? 0;
    if (!w || !h) continue;
    let b = w * h * bytesPerTexel(tex);
    const mipmapped = tex.generateMipmaps
      && tex.minFilter !== THREE.NearestFilter
      && tex.minFilter !== THREE.LinearFilter;
    if (mipmapped) b *= 4 / 3;
    bytes += b;
  }
  return bytes;
}

function geometryBytes(geo: THREE.BufferGeometry,
  seenAttr: Set<object>): number {
  let bytes = 0;
  const add = (a: THREE.BufferAttribute | undefined) => {
    if (a?.array && !seenAttr.has(a)) {
      seenAttr.add(a); bytes += a.array.byteLength;
    }
  };
  const attrs = geo.attributes as Record<string, THREE.BufferAttribute>;
  for (const name in attrs) add(attrs[name]);
  add(geo.index ?? undefined);
  const morphs = geo.morphAttributes as Record<string, THREE.BufferAttribute[]>;
  for (const name in morphs)
    for (const a of morphs[name]) add(a);
  add((geo as any).instanceMatrix);
  add((geo as any).instanceColor);
  return bytes;
}

const TEX_SLOTS = [
  'map', 'alphaMap', 'aoMap', 'bumpMap', 'displacementMap', 'emissiveMap',
  'envMap', 'lightMap', 'metalnessMap', 'normalMap', 'roughnessMap',
  'specularMap', 'gradientMap', 'clearcoatMap', 'clearcoatNormalMap',
  'clearcoatRoughnessMap', 'sheenColorMap', 'sheenRoughnessMap',
  'transmissionMap', 'thicknessMap', 'iridescenceMap',
  'iridescenceThicknessMap', 'anisotropyMap', 'specularColorMap',
  'specularIntensityMap',
] as const;

export interface SceneBytes {
  geometryBytes: number; textureBytes: number;
  geometries: number; textures: number;
}

/** Geometry+texture bytes resident for a scene graph (no targets).
 *  Split out so headless Node measurement (buildWorld + GLB parse,
 *  no WebGL context) sums the same pools the runtime walk does. */
export function estimateSceneBytes(scene: THREE.Object3D): SceneBytes {
  const seenGeo = new Set<string>(), seenTex = new Set<string>();
  const seenAttr = new Set<object>();
  let geoBytes = 0, texBytes = 0;
  scene.traverse((o: any) => {
    // InstancedMesh instanceMatrix/Color are per-MESH buffers: count
    // every mesh even when several share one geometry (sarson+wheat
    // share a plant geometry; the old per-geometry gate dropped the
    // wheat pool, -0.20MB undercount).
    for (const a of [o.instanceMatrix, o.instanceColor])
      if (a?.array && !seenAttr.has(a)) {
        seenAttr.add(a); geoBytes += a.array.byteLength;
      }
    const geo = o.geometry as THREE.BufferGeometry | undefined;
    if (geo && !seenGeo.has(geo.uuid)) {
      seenGeo.add(geo.uuid);
      geoBytes += geometryBytes(geo, seenAttr);
    }
    const mats: any[] = Array.isArray(o.material) ? o.material
      : o.material ? [o.material] : [];
    for (const m of mats) for (const slot of TEX_SLOTS) {
      const tex = m[slot] as THREE.Texture | undefined;
      if (tex?.isTexture && !seenTex.has(tex.uuid)) {
        seenTex.add(tex.uuid);
        texBytes += textureBytes(tex);
      }
    }
    // Shadow maps: render target per casting light. Drive34: three's
    // WebGLShadowMap creates a plain WebGLRenderTarget (RGBA8 colour
    // texture + depth renderbuffer, depthBuffer default true), so
    // residency is 8B/texel, not 4 — the old count missed the depth
    // buffer entirely (4MB at shadow1024, 16MB at 2048).
    const shadow = o.shadow as THREE.LightShadow | undefined;
    if (shadow?.map) {
      const t = shadow.map;
      texBytes += t.width * t.height
        * (bytesPerTexel(t.texture) + (t.depthBuffer ? 4 : 0));
    }
  });
  // Scene environment/background textures live outside materials.
  const sc = scene as THREE.Scene;
  for (const tex of [sc.environment, sc.background] as any[]) {
    if (tex?.isTexture && !seenTex.has(tex.uuid)) {
      seenTex.add(tex.uuid);
      texBytes += textureBytes(tex);
    }
  }
  return { geometryBytes: geoBytes, textureBytes: texBytes,
    geometries: seenGeo.size, textures: seenTex.size };
}

export function estimateVram(
  scene: THREE.Scene, renderer: THREE.WebGLRenderer,
): VramReport {
  const { geometryBytes: geoBytes, textureBytes: texBytes,
    geometries, textures } = estimateSceneBytes(scene);
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const px = size.x * size.y;
  const targetBytes = px * 8; // RGBA8 colour + depth24/stencil8
  const msaaBytes = renderer.getContextAttributes()?.antialias ? targetBytes : 0;
  const total = geoBytes + texBytes + targetBytes + msaaBytes;
  return {
    totalMB: total / MB,
    geometryMB: geoBytes / MB,
    textureMB: texBytes / MB,
    targetMB: targetBytes / MB,
    msaaMB: msaaBytes / MB, // breakdown only; already inside totalMB
    geometries, textures,
    infoGeometries: renderer.info.memory.geometries,
    infoTextures: renderer.info.memory.textures,
  };
}

// Drive32 w43 — VRAM plan: shadow1024 default + pixel-ratio cap so
// base+shadow+framebuffer+MSAA stays within the 96MB cap.
// Drive34 recapture (spawn, all GLBs loaded): geo 25.2 + tex 34.2
// excl. shadow = 59.4MB base pool, +0.33 PMREM HalfFloat correction
// = ~59.7 — the old base 58 (w43 "measured 55.3") was already under
// the real pool, and shadow was counted 4B/texel not 8, so shipped
// 1080p residency was ~101.7MB against the 96 cap, not 96.0. With
// the honest base+shadow below, plan pr at 1080p is ~0.92; restoring
// pr>1 needs tex/geo cuts or a cap decision, not bookkeeping.
export const VRAM_CAP_MB = 96;
export const MAX_PIXEL_RATIO = 1.5;
// Drive36 w05: perf caps (Master Plan §12) in ONE place, defined on
// renderer.info.render totals — i.e. main + shadow pass submissions,
// what the GPU actually draws. Reports previously quoted "main tris"
// (~290k spawn) beside __state totals (282k incl. shadow), so
// "under cap" was unfalsifiable. Shadow staging measured 137 draws /
// ~317k tris: over both caps. Spawn headroom ~22 draws / ~18k tris.
// Drive126 lane-perf H4: code caps aligned to the Master-Plan /
// perf-gate law (150/350k); the old 130/300k code caps demoted
// to warning thresholds (Ratin may re-promote them to law —
// nothing here meets 130 as law). assessPerfBudget reads CAP.
export const DRAW_CAP = 150;
export const TRI_CAP = 350_000;
export const DRAW_WARN = 130;
export const TRI_WARN = 300_000;
export interface PerfBudget {
  draws: number; tris: number; vramMB: number;
  overDraws: boolean; overTris: boolean; overVram: boolean;
  ok: boolean;
}
export function assessPerfBudget(m: {
  draws: number; tris: number; vramMB: number;
}): PerfBudget {
  const overDraws = m.draws > DRAW_CAP;
  const overTris = m.tris > TRI_CAP;
  const overVram = m.vramMB > VRAM_CAP_MB;
  return { ...m, overDraws, overTris, overVram,
    ok: !overDraws && !overTris && !overVram };
}
// Drive126 lane-perf H4: honest re-base. Resident composition
// was ~83.98MiB (GLB capped + world pool + 18.67 decal pair)
// while the planner assumed 61 and shipped pr .924 at 1080p
// believing 96 (honest ~118.98). With the decal atlas
// (-13.33, truckPaint.ts) + hero diffuse cap (-4.00,
// assets.ts TEX_CAP) base = 83.98-13.33-4.00 = 66.65, so
// planRender solves pr ~.821 at 1080p, est 96.00 on paper.
// World-pool figure is stale (D87): re-census owed; pr floor
// .75 busts only if true base > 70.20.
export const VRAM_BASE_MB = 66.65; // geo+tex excl. shadow/target
export const shadowMapMB = (size: number) => size * size * 8 / MB; // RGBA8 colour + depth RB (Drive34)
export const drawingBufferMB = (cssW: number, cssH: number, pr: number) =>
  cssW * cssH * pr * pr * 8 / MB; // RGBA8 + depth24/stencil8
export interface RenderPlan {
  pixelRatio: number; shadowMapSize: number;
  targetMB: number; msaaMB: number; shadowMB: number; estTotalMB: number;
  capped: boolean; // true when VRAM, not dpr/maxPr, set the ratio
  overCap: boolean; // Drive36 w05: est busts cap even at pr floor .75
}
export function planRender(opts: {
  cssW: number; cssH: number; devicePixelRatio?: number;
  maxPixelRatio?: number; shadowMapSize?: number;
  baseMB?: number; capMB?: number; antialias?: boolean;
}): RenderPlan {
  const shadowMapSize = opts.shadowMapSize === 2048 ? 2048 : 1024;
  const capMB = opts.capMB ?? VRAM_CAP_MB;
  const baseMB = opts.baseMB ?? VRAM_BASE_MB;
  const shadowMB = shadowMapMB(shadowMapSize);
  const want = Math.min(opts.devicePixelRatio || 1,
    opts.maxPixelRatio ?? MAX_PIXEL_RATIO);
  const px = Math.max(1, opts.cssW * opts.cssH);
  const roomMB = Math.max(0, capMB - baseMB - shadowMB);
  const bytesPerPx = opts.antialias === false ? 8 : 16;
  const prCap = Math.sqrt(roomMB * MB / (px * bytesPerPx));
  // Floor .75: below that text/HUD-adjacent 3D is mush; if base alone
  // busts the cap the plan says so via estTotalMB > capMB instead of
  // silently rendering at postage-stamp resolution.
  const pixelRatio = Math.max(.75, Math.min(want, prCap));
  const targetMB = drawingBufferMB(opts.cssW, opts.cssH, pixelRatio);
  const msaaMB = opts.antialias === false ? 0 : targetMB;
  const estTotalMB = baseMB + shadowMB + targetMB + msaaMB;
  return { pixelRatio, shadowMapSize, targetMB, msaaMB, shadowMB,
    estTotalMB,
    capped: prCap < want - 1e-9,
    overCap: estTotalMB > capMB + 1e-9 };
}

// Drive177 S1 FPS governor, levels 0-3 only (shadow step dropped):
// pr multipliers on the planRender ratio, never above it (VRAM cap
// already solved there). Trades softness for frame time under
// sustained load; does not fix the dt 0.1s slow-motion floor below
// 10fps. Thresholds authored, unmeasured until Ratin's Chrome
// (__state.gov + fps). dwellS is SIGNED: + slow dwell, - fast
// dwell, so a direction flip resets it instead of carrying credit
// across (slow 1.9s then fast must not count toward recovery).
export interface GovState { level: number; emaMs: number;
  dwellS: number; coolS: number; }
export const GOV_PR_MULT = [1, .92, .84, .76] as const;
export const GOV_PR_FLOOR = .60;          // absolute, any level
export const GOV_MAX_LEVEL = 3;
export function govStep(s: GovState, frameMs: number, dtS: number)
  : { state: GovState; changed: boolean } {
  // EMA, tau 0.5s, frame-time weighted (refresh-rate independent)
  const a = 1 - Math.exp(-dtS / .5);
  const emaMs = s.emaMs + (frameMs - s.emaMs) * a;
  let { level, dwellS, coolS } = s;
  coolS = Math.max(0, coolS - dtS);
  const slow = emaMs > 20, fast = emaMs < 13.5;
  dwellS = slow ? (dwellS > 0 ? dwellS + dtS : dtS)
    : fast ? (dwellS < 0 ? dwellS - dtS : -dtS) : 0;
  let changed = false;
  if (coolS === 0 && slow && dwellS >= 2 && level < GOV_MAX_LEVEL) {
    level++; changed = true; dwellS = 0; coolS = 2;   // step down
  } else if (coolS === 0 && fast && dwellS <= -6 && level > 0) {
    level--; changed = true; dwellS = 0; coolS = 4;   // recover slow
  }
  return { state: { level, emaMs, dwellS, coolS }, changed };
}
export const govPixelRatio = (planPr: number, level: number) =>
  Math.max(GOV_PR_FLOOR,
    planPr * GOV_PR_MULT[Math.min(level, GOV_MAX_LEVEL)]);
