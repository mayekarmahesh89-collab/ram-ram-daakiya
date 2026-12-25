import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'; // Drive95: 7 Sketchfab GLBs ship EXT_meshopt_compression (bundle fit)
import { clone as skeletonClone } from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { clothPack, clothTargetZone, clothStepK, windGust, windTarget,
  heroFallbackColour,
  gaitKick, rippleAmp, ZONE_SPRING, CLOTH_ZONE } from './heroCloth.ts'; // w56 + Drive37 X05
import { createPlant, stepPlant } from './heroFootplant.ts'; // Drive37 W01
import { breathScaleFor, counterYawPhase, heroArmBoost, heroArmWidth, heroCounterRoll, heroCounterYaw, heroFootDorsiflex, heroHipYaw, heroKneeDrive, heroRunStance, heroLean, heroRunArmBoost, heroStanceNarrow, heroPelvisDamp, heroBobDamp, heroFlightWarp, RUN_WARP_TAU_S, heroElbowFlex, heroCrouchPose, heroAirPose, heroGaitWeights, GAIT_FADE_S, gaitFadePhaseOffsetS, gaitRate as heroGaitRate, runWarpAtSpeed } from './heroGait.ts'; // Drive89 fade/phase law // Drive37 W02 + Drive43/44 walk life + Drive49 run arms + Drive56 w05 arm width + Drive58 w06 duck-walk laws + Drive60 w01 pelvis/flight/elbow/jump-crouch
import { handFrameQuat, palmAngleDeg } from './palmFrame.ts'; // Drive37 S01
import { carryBlend, type CarryPose } from './carryPose.ts'; // Drive38 P02 setCarry
import type { PunchPose, HitReactPose } from './punch.ts'; // Drive79 laneP punches
import { npcArmSwing, npcCounterPose, npcVariant, npcLean, npcBank,
  npcFootDorsiflex, npcKneeDrive, type NpcVariant } from './npcGait.ts'; // +Drive61 wA
import { VEHICLE_FAR_CULL_M, VEHICLE_DETAIL_CULL_M, PARKED_PROXY_CULL_M,
  PARKED_FAR_CULL_M, SHADOW_PROXY_LAYER, isVehicleFarDetail } from './perfCull.ts';
import { themeGradeRGB, themeMaterial, attachNpcDetail,
  npcFallbackColour,
  unifyPersonMaterials } from './theme.ts';
import { attachTruckPaint } from './truckPaint.ts'; // Drive80 laneJ truck art decals

// Salvage GLBs (deploy set, 2026-12-14): real-world metres, ground origin y=0,
// nose -Z for every vehicle. We wrap each in a group rotated PI so the game
// convention holds: forward = +Z local, heading 0 = +Z world.
const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder); // Drive95 meshopt GLBs; plain GLBs unaffected
const cache = new Map<string, Promise<GLTF>>();

/** Drive8: every GLB load failure (vehicle/person/building) lands here
 *  so main.ts can surface it in the HUD — a failed house was an invisible
 *  wall, a failed person an invisible villager, console-only before. */
export const loadErrors: string[] = [];
export function reportLoadError(what: string, err: unknown) {
  const msg = `${what}: ${err instanceof Error ? err.message : String(err)}`;
  if (!loadErrors.includes(msg)) loadErrors.push(msg);
}

// Drive28 B1 material census (Master Plan v2.0 §7.1/§12: zero untextured-
// white states, census row per state walk/seated/enter/exit/hijack).
// Materials never swap per state in person paths, so each person's rows
// share one fingerprint; the row set still fails loudly if a person loads
// white-risk or a state row is missing. Offline twin/build gate:
// tools/material-census.mjs. Integrator: surface materialCensus in
// __state/bundle report; loadErrors already reach the HUD.
export const CENSUS_STATES = ['walk', 'seated', 'enter', 'exit', 'hijack'] as const;
export interface MaterialCensusRow {
  person: string; state: string; url: string;
  materials: { name: string; colour: [number, number, number];
    map: boolean; mapDecoded: boolean; colourSpace: string;
    vertexColours: boolean; vertexMean: [number, number, number];
    whiteRisk: boolean; fallback: boolean;
    // Drive60 w06 theme census: recipe actually on the material,
    // so a person drifting off the hero cloth response is visible.
    kind: string; envMapIntensity: number; roughness: number }[];
  whiteRisk: number; ok: boolean;
}
export const materialCensus: MaterialCensusRow[] = [];
if (typeof window !== 'undefined')
  (window as unknown as { __materialCensus: MaterialCensusRow[] })
    .__materialCensus = materialCensus;

/** A map object is not a decoded map: panel blob:/CSP failure leaves a
 *  Texture whose image never arrived, and the old sniff passed it, so the
 *  hero rendered default-white silently. Decoded = real pixels present. */
export function mapDecoded(map: THREE.Texture | null | undefined): boolean {
  const img = map?.image as { width?: number; height?: number;
    complete?: boolean; data?: { length?: number } } | undefined;
  if (!img || img.complete === false) return false;
  if ((img.width ?? 0) > 0 && (img.height ?? 0) > 0) return true;
  return (img.data?.length ?? 0) > 0; // DataTexture-style payload
}

/** White-risk: near-white albedo with nothing carrying colour — no decoded
 *  map and no vertex colours. Authored pale paper is tinted in HERO_MAT. */
export function censusPerson(model: THREE.Object3D, url: string) { // exported for white-gate test
  const seen = new Map<string, MaterialCensusRow['materials'][number]>();
  model.traverse(o => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
      if (seen.has(mat.uuid)) continue;
      const std = mat as THREE.MeshStandardMaterial;
      const c = std.color ?? new THREE.Color(1, 1, 1);
      const decoded = mapDecoded(std.map);
      // Drive58 w05: vertexColours used to exempt a material from
      // the white gate sight-unseen — the merged white hero (white
      // material x white baked verts) passed census. Sample the
      // actual baked mean; effective albedo = colour x vertex mean.
      const vMean: [number, number, number] = [1, 1, 1];
      const colAttr = m.geometry?.getAttribute?.('color');
      if (std.vertexColors && colAttr?.count) {
        const stride = Math.max(1, Math.floor(colAttr.count / 512));
        let n = 0; vMean[0] = vMean[1] = vMean[2] = 0;
        for (let i = 0; i < colAttr.count; i += stride) {
          vMean[0] += colAttr.getX(i); vMean[1] += colAttr.getY(i);
          vMean[2] += colAttr.getZ(i); n++;
        }
        vMean[0] /= n; vMean[1] /= n; vMean[2] /= n;
      }
      const eff = [c.r * vMean[0], c.g * vMean[1], c.b * vMean[2]];
      const row = { name: std.name || '(unnamed)',
        colour: [+c.r.toFixed(3), +c.g.toFixed(3), +c.b.toFixed(3)] as
          [number, number, number],
        map: !!std.map, mapDecoded: decoded,
        colourSpace: std.map?.colorSpace ?? '',
        vertexColours: !!std.vertexColors,
        vertexMean: vMean.map(v => +v.toFixed(3)) as [number, number, number],
        whiteRisk: !decoded && Math.min(...eff) >= .80,
        fallback: !!std.userData?.b1Fallback,
        kind: std.userData?.themeKind ?? std.type,
        envMapIntensity: std.envMapIntensity ?? 1,
        roughness: std.roughness ?? 1 };
      seen.set(mat.uuid, row);
    }
  });
  const materials = [...seen.values()];
  const whiteRisk = materials.filter(r => r.whiteRisk).length;
  for (const state of CENSUS_STATES)
    materialCensus.push({ person: castKey(url), state, url, materials,
      whiteRisk, ok: whiteRisk === 0 });
  if (whiteRisk)
    reportLoadError(url.split('/').pop() ?? url,
      new Error(`material census: ${whiteRisk} white-risk material(s) ` +
        materials.filter(r => r.whiteRisk).map(r => r.name).join(',')));
}

// Single-file bundle (real-pickup fix): the bundler injects every GLB as a
// base64 string on window.__GLB_B64 keyed by basename. Ratin's Muse web
// panel blocked the previous data:-URI fetch (CSP/iframe), so the pickup
// GLB failed there while headless file:// passed and he drove the red
// fallback box. Decoding embedded base64 + GLTFLoader.parse needs ZERO
// network/fetch/XHR, so no CSP can block it. Dev/server builds have no
// embedded map and fall through to the normal URL load.
declare global { interface Window { __GLB_B64?: Record<string, string>; __PANEL_BUNDLE__?: boolean } }
// B54: panel bundle = zero-fetch; a missing GLB is a bundling bug and
// must reject loudly (HUD load error), never network-fallback to a box.
const PANEL = typeof window !== 'undefined'
  && (!!window.__PANEL_BUNDLE__ || !!window.__GLB_B64);

// GLTFLoader.parse turns embedded GLB textures into blob: URLs and
// ImageBitmapLoader fetch()es them — also CSP-blockable in the panel
// (white/untextured models). Capture every Blob behind its object URL
// and serve fetch(blob:...) from memory: no network, no CSP surface.
if (typeof window !== 'undefined' && typeof URL !== 'undefined') {
  const captured = new Map<string, Blob>();
  const origCreate = URL.createObjectURL.bind(URL);
  URL.createObjectURL = (obj: Blob | MediaSource) => {
    const u = origCreate(obj);
    if (obj instanceof Blob) captured.set(u, obj);
    return u;
  };
  const origFetch = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input
      : input instanceof URL ? input.href : input.url;
    const blob = captured.get(url);
    if (blob) return Promise.resolve(new Response(blob));
    if (PANEL && !/^(blob:|data:)/.test(url))
      return Promise.reject(new Error(`zero-fetch panel bundle: blocked fetch ${url}`));
    return origFetch(input, init);
  };
}

function embeddedGLB(url: string): string | undefined {
  const map = typeof window !== 'undefined' ? window.__GLB_B64 : undefined;
  if (!map) return undefined;
  return map[url.split('/').pop() ?? url] ?? map[url];
}

function embeddedBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

/** Drive62 lane10: bundle.mjs gzips each GLB before base64
 *  (8.89 MB -> 4.36 MB of base64 at Drive62 sizes). Inflate with the
 *  native DecompressionStream — no fetch/XHR/eval, so the panel
 *  zero-fetch guard is untouched. Plain (pre-Drive62) payloads are
 *  detected by the missing gzip magic and pass through unchanged,
 *  so old bundles/dev maps keep working. A browser without
 *  DecompressionStream (pre-2023) rejects loudly via loadGLTF's
 *  caller-visible error path instead of silently boxing. */
async function embeddedBytesAsync(b64: string): Promise<Uint8Array> {
  const bytes = embeddedBytes(b64);
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return bytes; // plain GLB
  if (typeof DecompressionStream === 'undefined')
    throw new Error('gzip GLB payload needs DecompressionStream ' +
      '(Chrome 80+/Safari 16.4+) — rebuild bundle without gzip');
  const stream = new Blob([bytes.slice()]).stream()
    .pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

// Drive58 w05 WHITE CHARACTER root cause: GLTFLoader swallows a
// failed texture decode (loadTextureImage catch -> null), so a
// panel blob:/CSP failure erased the map AND the evidence it ever
// existed. heroMapState then read "legacy", mergeSkinned baked the
// BalochHero material colour (no baseColorFactor = white, no
// COLOR_0) into every vertex, and castColour's Quaternius bone
// bands do not match the Mixamo rig — pure white skin/kurta/pagdi.
// Recovery: re-decode the embedded image bytes directly
// (createImageBitmap on a Blob, else a data: URL <img>) — neither
// path fetches a blob: URL, so the panel CSP class cannot block
// it. Any slot still dead after this gets coloured fallbacks in
// preserveHeroTextures, never white.
export interface GlbTexSlot { material: string;
  slot: 'map' | 'normalMap'; image: string; mime: string;
  wrapS: number; wrapT: number; bytes: Uint8Array }
/** Material -> embedded image plan from raw GLB bytes. Only
 *  uniquely-named materials (a name collision cannot be mapped
 *  back to scene materials safely). Pure; unit-tested on hero.glb. */
export function glbTexturePlan(bytes: Uint8Array): GlbTexSlot[] {
  try {
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (dv.getUint32(0, true) !== 0x46546c67) return [];
    const jlen = dv.getUint32(12, true);
    const j = JSON.parse(new TextDecoder().decode(
      bytes.subarray(20, 20 + jlen)));
    const binOff = 20 + jlen + 8;
    const names = (j.materials ?? []).map((m: any) => m.name ?? '');
    const out: GlbTexSlot[] = [];
    for (const mat of j.materials ?? []) {
      if (!mat.name || names.filter((n: string) => n === mat.name).length > 1)
        continue;
      const slots: [GlbTexSlot['slot'], any][] = [
        ['map', mat.pbrMetallicRoughness?.baseColorTexture],
        ['normalMap', mat.normalTexture]];
      for (const [slot, ref] of slots) {
        const tex = ref && j.textures?.[ref.index];
        const img = tex && j.images?.[tex.source];
        const bv = img && j.bufferViews?.[img.bufferView];
        if (!img || !bv?.byteLength) continue;
        const off = binOff + (bv.byteOffset ?? 0);
        const samp = tex.sampler !== undefined ? j.samplers?.[tex.sampler] : undefined;
        out.push({ material: mat.name, slot,
          image: img.name ?? String(tex.source),
          mime: img.mimeType ?? 'image/jpeg',
          wrapS: samp?.wrapS ?? 10497, wrapT: samp?.wrapT ?? 10497,
          bytes: bytes.subarray(off, off + bv.byteLength) });
      }
    }
    return out;
  } catch { return []; }
}
async function decodeEmbeddedImage(bytes: Uint8Array, mime: string):
    Promise<CanvasImageSource> {
  const blob = new Blob([bytes.slice()], { type: mime });
  if (typeof createImageBitmap !== 'undefined') {
    try { return await createImageBitmap(blob); } catch { /* img path */ }
  }
  let bin = '';
  for (let i = 0; i < bytes.length; i += 32768)
    bin += String.fromCharCode(...bytes.subarray(i, i + 32768));
  const img = new Image();
  img.src = `data:${mime};base64,${btoa(bin)}`;
  await img.decode();
  return img;
}
/** Fill any null/dead map/normalMap slot from the GLB's own bytes.
 *  Returns slots recovered. Never throws: fallbacks cover failure. */
export async function recoverEmbeddedTextures(
    scene: THREE.Object3D, bytes: Uint8Array): Promise<number> {
  const plan = glbTexturePlan(bytes);
  if (!plan.length) return 0;
  const byName = new Map<string, THREE.MeshStandardMaterial[]>();
  scene.traverse(o => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
      const std = mat as THREE.MeshStandardMaterial;
      if (!std.name) continue;
      const list = byName.get(std.name) ?? [];
      if (!list.some(x => x.uuid === std.uuid)) list.push(std);
      byName.set(std.name, list);
    }
  });
  let recovered = 0;
  for (const slot of plan) {
    const mats = (byName.get(slot.material) ?? [])
      .filter(std => !mapDecoded(std[slot.slot]));
    if (!mats.length) continue;
    try {
      const image = await decodeEmbeddedImage(slot.bytes, slot.mime);
      for (const std of mats) {
        const tex = new THREE.Texture(image as any);
        tex.flipY = false; // glTF UV convention, as GLTFLoader sets
        tex.name = slot.image;
        tex.colorSpace = slot.slot === 'map'
          ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        tex.wrapS = slot.wrapS === 33071 ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
        tex.wrapT = slot.wrapT === 33071 ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
        tex.anisotropy = 4; tex.needsUpdate = true;
        std[slot.slot] = tex; std.needsUpdate = true; recovered++;
      }
    } catch { /* preserveHeroTextures fallback colours cover it */ }
  }
  if (recovered) console.info(
    `recovered ${recovered} embedded texture slot(s) without blob fetch`);
  return recovered;
}

export function loadGLTF(url: string): Promise<GLTF> {
  let p = cache.get(url);
  if (!p) {
    const b64 = embeddedGLB(url);
    if (b64) {
      p = embeddedBytesAsync(b64).then(async bytes => {
        const gltf = await loader.parseAsync(
          bytes.buffer as ArrayBuffer, '');
        await recoverEmbeddedTextures(gltf.scene, bytes);
        return gltf;
      });
    } else if (PANEL) {
      p = Promise.reject(new Error(
        `panel bundle missing embedded GLB: ${url} — rebuild with bundle.mjs (zero-fetch)`));
    } else {
      // Retry once (drive3): a transient fetch/parse failure must not
      // strand the player on the fallback body forever. On final failure
      // evict the cache entry so a later spawn can try again; callers
      // surface the error (vehicleMesh sets userData.loadError -> HUD).
      p = loader.loadAsync(url).catch(() => loader.loadAsync(url));
    }
    p = p.then(gltf => { canonicaliseSharedTextures(gltf.scene);
      capVehicleTextures(gltf.scene); return gltf; });
    cache.set(url, p);
    p.catch(() => { if (cache.get(url) === p) cache.delete(url); });
  }
  return p;
}


// Drive31 w1 VRAM: house-a.glb and house-b.glb embed byte-identical
// wall/roof + trim atlases; each GLB load uploaded its own GPU copy
// (6.67MB duplicate at old sizes, 1.67MB after Drive31 resize).
// Canonicalise by texture name (GLTFLoader sets texture.name from the
// image name): later loads reuse the first texture object, so three.js
// shares one WebGLTexture (same source + params). Allowlist only —
// same-named textures elsewhere are not assumed identical.
const SHARED_TEX = new Set(['wall_roof_atlas_512', 'trim_atlas_256',
  'wall_roof_atlas_1024', 'trim_atlas_1024']); // pre/post-resize names
const sharedTex = new Map<string, THREE.Texture>();
function canonicaliseSharedTextures(root: THREE.Object3D) {
  root.traverse(o => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
      const std = mat as THREE.MeshStandardMaterial;
      for (const slot of ['map', 'normalMap', 'roughnessMap', 'metalnessMap'] as const) {
        const tex = std[slot];
        if (!tex || !SHARED_TEX.has(tex.name)) continue;
        const canon = sharedTex.get(tex.name);
        if (!canon) sharedTex.set(tex.name, tex);
        else if (canon !== tex) std[slot] = canon as never;
      }
    }
  });
}

// Drive87 lane-perf VRAM: Mint bus/ptruck/thar each ship 8.00MB of
// textures (1024 diffuse 5.33MB w/ mips + 512 normal + 512 orm at
// 1.33MB each; tools/vram-measure.mjs). Cap ptruck/thar diffuse to
// 512 and all three normal/orm data maps to 256 at load: -14.0MB
// resident. Bus diffuse stays 1024 (Haryana livery text is the
// identity read) and dakghar fascia are not in the allowlist.
// Drive126 lane-perf H3 (VRAM Option A): hero basecolor
// 1024->512 (-4.00MiB resident; screenshot gate hero close-up).
// capVehicleTextures runs on every loadGLTF, hero included;
// key is the GLB image name (verified in hero.glb header). Canvas redraw of the decoded image; texture params
// (flipY/wrap/colourSpace) are untouched, mips regenerate. No
// document (Node tests) = no-op. Visual softness A/B owed.
const TEX_CAP: Record<string, number> = {
  baloch_basecolor_1024: 512, // Drive126 hero diffuse cap
  tex_truck_diffuse: 512, tex_offroad_diffuse: 512,
  normal: 256, tex_truck_normal: 256, tex_offroad_normal: 256,
  orm: 256, tex_truck_orm: 256, tex_offroad_orm: 256,
};
const cappedTex = new Set<string>();
function capVehicleTextures(root: THREE.Object3D) {
  if (typeof document === 'undefined') return;
  root.traverse(o => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
      const std = mat as THREE.MeshStandardMaterial;
      for (const slot of ['map', 'normalMap', 'roughnessMap',
        'metalnessMap'] as const) {
        const tex = std[slot];
        const cap = tex && TEX_CAP[tex.name];
        if (!tex || !cap || cappedTex.has(tex.uuid)) continue;
        const img = tex.image as { width?: number; height?: number };
        if (!img?.width || !img.height
          || Math.max(img.width, img.height) <= cap) continue;
        const k = cap / Math.max(img.width, img.height);
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.width * k));
        c.height = Math.max(1, Math.round(img.height * k));
        const g = c.getContext('2d');
        if (!g) continue;
        g.drawImage(img as CanvasImageSource, 0, 0, c.width, c.height);
        tex.image = c; tex.needsUpdate = true;
        cappedTex.add(tex.uuid);
      }
    }
  });
}

/** Drive87: position-only vertex-cluster decimation for shadow
 *  proxies (indexed or soup input). Depth pass reads position
 *  only, so normal/uv/color would be pure VRAM waste. Cluster
 *  centroid like decimateCluster; degenerate tris dropped. */
export function decimateShadowGeometry(geo: THREE.BufferGeometry,
    cell: number): THREE.BufferGeometry {
  const pos = geo.getAttribute('position');
  const clusters = new Map<string, number>();
  const outPos: number[] = [], counts: number[] = [];
  const remap = new Uint32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const key = Math.round(x / cell) + ',' + Math.round(y / cell)
      + ',' + Math.round(z / cell);
    let idx = clusters.get(key);
    if (idx === undefined) {
      idx = counts.length; clusters.set(key, idx); counts.push(0);
      outPos.push(0, 0, 0);
    }
    remap[i] = idx; counts[idx]++;
    outPos[idx * 3] += x; outPos[idx * 3 + 1] += y;
    outPos[idx * 3 + 2] += z;
  }
  for (let i = 0; i < counts.length; i++) {
    outPos[i * 3] /= counts[i]; outPos[i * 3 + 1] /= counts[i];
    outPos[i * 3 + 2] /= counts[i];
  }
  const idxArr: number[] = [];
  const src = geo.index;
  const n = src ? src.count : pos.count;
  for (let t = 0; t + 2 < n; t += 3) {
    const a = remap[src ? src.getX(t) : t];
    const b = remap[src ? src.getX(t + 1) : t + 1];
    const c = remap[src ? src.getX(t + 2) : t + 2];
    if (a !== b && b !== c && a !== c) idxArr.push(a, b, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position',
    new THREE.Float32BufferAttribute(outPos, 3));
  g.setIndex(idxArr);
  g.computeBoundingSphere();
  return g;
}

function prep(root: THREE.Object3D) {
  root.traverse(o => {
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      m.castShadow = true; m.receiveShadow = true;
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      for (const mat of mats) if (mat.transparent) { mat.alphaTest = .45; mat.transparent = false; }
    }
  });
}


// Cast colour separation (hour13). The salvage cast is one warm family:
// hero kurta, skin and satchel share a hue, and farmer pagdi / dadi dupatta /
// shopkeeper kurta / postman khaki all read yellow-mustard in the sun, so the
// six people blur together. Hue alone cannot split kurta from skin, but the
// dominant bone can (verified against the GLBs' bind pose 2026-12-19: spine/
// upperarm/lowerarm = kurta, thigh/calf = pajama/salwar, Head = pagdi/hair/
// face, hand/fingers = skin). So recolour clothing by bone+hue band per
// person, preserving each vertex's baked value/saturation shading, and give
// skin/hair/light-cloth their own per-person tones. No geometry change.
interface CastProfile {
  skin: [number, number, number]; hair: [number, number, number];
  lightHead: [number, number, number]; lightLegs: [number, number, number];
  // Contrast exponent for light head cloth (1 = plain tint). >1 stretches
  // the baked fold shading apart instead of just darkening it.
  headPow: number;
}
const CAST: Record<string, CastProfile> = {
  // Hero skin bakes far darker than every NPC (0.165 vs 0.32-0.42 red);
  // lift it toward the cast without making him the fairest man in the gaon.
  // Hour15: his pagdi baked tan (.66-.83 red, fold shading included) but
  // read as a white blob — those sRGB-ish vertex values are used as linear
  // albedo, so sun+ACES clipped every fold to white and swallowed the
  // face. Pull it down to warm cream (darker + warmer than the pajama,
  // which goes lighter + cooler) and stretch the fold contrast with
  // headPow so wrap shading survives the sun.
  hero:       { skin: [1.38, 1.30, 1.18], hair: [1.7, 1.45, 1.2],
                lightHead: [.58, .54, .58], lightLegs: [.78, .76, .72],
                headPow: 1.35 },
  farmer:     { skin: [.96, .92, .90], hair: [1.5, 1.3, 1.15],
                lightHead: [.98, .94, .86], lightLegs: [.96, .92, .84],
                headPow: 1 },
  dadi:       { skin: [1.05, 1.02, 1.0], hair: [1.4, 1.3, 1.2],
                lightHead: [1.05, 1.05, 1.09], lightLegs: [.95, .92, .88],
                headPow: 1 },
  woman:      { skin: [1.03, 1.0, .98], hair: [1.35, 1.25, 1.45],
                lightHead: [.97, .94, .90], lightLegs: [.97, .94, .90],
                headPow: 1 },
  postman:    { skin: [.98, .95, .93], hair: [1.5, 1.35, 1.2],
                lightHead: [.95, .93, .87], lightLegs: [.94, .92, .86],
                headPow: 1 },
  // Seth's pajama bakes near-white (FFF3E0); pull it to cream so the legs
  // stop reading as white pipes under the kurta.
  shopkeeper: { skin: [1.06, 1.03, 1.0], hair: [1.5, 1.35, 1.2],
                lightHead: [.96, .93, .86], lightLegs: [.82, .78, .70],
                headPow: 1 },
};
function castKey(url: string): string {
  for (const k of Object.keys(CAST)) if (url.includes(k)) return k;
  return 'farmer';
}
// HSV helpers on linear RGB (hue is space-invariant enough for banding).
function hueSat(r: number, g: number, b: number): [number, number, number] {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d > 1e-6) {
    if (mx === r) h = ((g - b) / d) % 6;
    else if (mx === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60; if (h < 0) h += 360;
  }
  return [h, mx > 1e-6 ? d / mx : 0, mx];
}
function fromHSV(h: number, s: number, v: number): [number, number, number] {
  const c = v * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = v - c;
  const seg = Math.floor(h / 60) % 6;
  const rgb: [number, number, number][] = [
    [c, x, 0], [x, c, 0], [0, c, x], [0, x, c], [x, 0, c], [c, 0, x]];
  const [r, g, b] = rgb[seg];
  return [r + m, g + m, b + m];
}
// Recolour one baked vertex. `bone` is its dominant joint; returns new RGB.
function castColour(key: string, bone: string,
                    r: number, g: number, b: number): [number, number, number] {
  const p = CAST[key];
  const [h, s, v] = hueSat(r, g, b);
  const head = bone === 'Head';
  const skinBone = head || bone === 'clavicle_l' || bone === 'clavicle_r' ||
    /^(hand|index|middle|pinky|ring|thumb)_/.test(bone) ||
    (bone === 'neck_01' && key !== 'dadi' && key !== 'shopkeeper') ||
    (key === 'farmer' && /^lowerarm_/.test(bone)); // others wear full sleeves
  const clothBone = head || bone === 'neck_01' || bone === 'pelvis' ||
    /^spine_|^upperarm_|^lowerarm_|^thigh_|^calf_/.test(bone);
  // Hair/beard: near-black on the head. Lift to dark brown (dadi's grey is
  // light cloth below) so it stops reading as a black helmet.
  if (head && v < .07 && r > 0 && b / r < .5)
    return [Math.min(.09, r * p.hair[0]), Math.min(.07, g * p.hair[1]),
            Math.min(.06, b * p.hair[2])];
  // Skin: warm family, moderate green ratio, some blue. Yellow cloth has
  // g/r > .5 and kurta orange has b/r < .06, so neither lands here.
  if (skinBone && r > g && g > b && r < .55 &&
      g / r > .28 && g / r < .5 && b / r > .06 && b / r < .32)
    return [r * p.skin[0], g * p.skin[1], b * p.skin[2]];
  // Light cloth: white pagdi, cream pajama/dhoti, dadi's grey hair. Tint
  // head vs legs apart so hero pagdi and pajama stop being one white mass.
  if (clothBone && r > .3 && Math.min(r, g, b) > .12 && b / r > .235) {
    const t = head ? p.lightHead : p.lightLegs;
    if (head && p.headPow !== 1)
      return [r ** p.headPow * t[0], g ** p.headPow * t[1], b ** p.headPow * t[2]];
    return [r * t[0], g * t[1], b * t[2]];
  }
  if (!clothBone) return [r, g, b];
  // Clothing hue bands per person: one unmistakable colour each. Hues are
  // LINEAR-space (gamma compresses them: sRGB yellow 45° bakes as ~32°,
  // skin as ~15°, saffron target is 20° here, maroon 355°, indigo 224°) —
  // bands/targets verified by simulating this on the GLB vertex data.
  const dye = (hue: number, satK: number, valK: number) =>
    fromHSV(hue, Math.min(1, s * satK), v * valK);
  switch (key) {
    case 'hero': // orange-brown kurta (not dark satchel strap, v<.14) -> indigo
      if (bone !== 'pelvis' && h > 16 && h < 28 && s > .75 && v > .14)
        return dye(224, .72, .92);
      break;
    case 'shopkeeper': // yellow kurta -> deep maroon-brown. Hour14 read
      // PINK: the dye albedo was already maroon (.39,.11,.13 from the
      // brightest prim, v=.625) but sun+ACES lifted/desaturated it into
      // a pink slab. Halve the value again (v -> ~.21 max) and keep full
      // saturation so the sun lands on maroon, not pink; hue 352 keeps
      // it redder than his brown vest/belly prims (~20°) in shade.
      if (h > 24 && h < 40 && s > .55 && v > .22) return dye(352, 1.02, .34);
      break;
    case 'farmer':
      if ((head || bone === 'neck_01') && h > 24 && h < 40 && s > .55)
        return dye(20, 1.0, .94); // lemon pagdi -> saffron
      if (h > 46 && h < 95 && s > .35) return dye(64, 1.12, .92); // olive kurta, greener
      break;
    case 'dadi':
      if (h > 24 && h < 40 && s > .55) return dye(344, .75, .72); // yellow dupatta -> magenta
      // Dress deeper maroon; lowerarm excluded (forearm skin shares the hue).
      if (!/^lowerarm_/.test(bone) && h < 16 && s > .45 && v > .12)
        return dye(355, .95, .88);
      break;
    case 'woman':
      if (h > 145 && h < 205 && s > .3) return dye(168, 1.06, .92); // teal, deeper
      if (h > 2 && h < 28 && s > .5) return dye(7, .92, .96); // orange -> coral
      break;
    case 'postman': // khaki-yellow uniform -> desaturated grey-olive
      if (h > 24 && h < 42 && s > .38 && v > .16) return dye(62, .68, .84);
      break;
  }
  return [r, g, b];
}

// NPC GLBs: 34-49 prims each (GLTFLoader makes one SkinnedMesh per prim,
// one flat material each) = ~212 draws for 5 NPCs. Bake material colour into
// vertex colours and merge all prims sharing a skeleton into ONE SkinnedMesh.
function mergeSkinned(model: THREE.Object3D, url: string,
    variant?: NpcVariant, name = '') {
  const key = castKey(url);
  const meshes: THREE.SkinnedMesh[] = [];
  model.traverse(o => { const m = o as THREE.SkinnedMesh; if (m.isSkinnedMesh) meshes.push(m); });
  // Drive60 w06: early return used to leave raw GLB materials
  // (env 1.0, possible white) beside the hero; unify in place.
  if (meshes.length < 2) { unifyPersonMaterials(model, key); return; }
  const parts: THREE.BufferGeometry[] = [];
  for (const m of meshes) {
    const src = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    const part = new THREE.BufferGeometry();
    for (const name of ['position', 'normal', 'uv'])
      if (src.attributes[name]) part.setAttribute(name, src.attributes[name]);
    const nv = (src.attributes.position as THREE.BufferAttribute).count;
    const si = src.attributes.skinIndex as THREE.BufferAttribute, sw = src.attributes.skinWeight as THREE.BufferAttribute;
    const siArr = new Uint16Array(nv * 4), swArr = new Float32Array(nv * 4);
    for (let i = 0; i < nv; i++) for (let k = 0; k < 4; k++) {
      siArr[i * 4 + k] = si.getComponent(i, k); swArr[i * 4 + k] = sw.getComponent(i, k);
    }
    part.setAttribute('skinIndex', new THREE.BufferAttribute(siArr, 4));
    part.setAttribute('skinWeight', new THREE.BufferAttribute(swArr, 4));
    const mat = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial;
    // Textured prims lose their map in the merge; the only one in the cast is
    // the hero's eyes, which baked white (white orbs). Bake them dark brown.
    const col = /eye/i.test(mat?.name ?? '')
      ? new THREE.Color(0.02, 0.012, 0.008)
      : mat?.color ?? new THREE.Color(1, 1, 1);
    const n = (src.attributes.position as THREE.BufferAttribute).count;
    const existing = src.attributes.color as THREE.BufferAttribute | undefined;
    const pos = src.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(n * 3);
    const bones = m.skeleton?.bones ?? [];
    const plain = /eye|face_features/i.test(mat?.name ?? '');
    const zones = new Float32Array(n); // Drive126 aZone bake
    // Drive60 w06 white fallback: white material + no COLOR_0 + no
    // map is the hero white-bug shape; it used to bake a white
    // villager. Dress it by person+bone instead (theme.ts).
    const whitePrim = !plain && !existing && !mat?.map
      && Math.min(col.r, col.g, col.b) >= .8;
    for (let i = 0; i < n; i++) {
      let r = (existing ? existing.getX(i) : 1) * col.r;
      let g = (existing ? existing.getY(i) : 1) * col.g;
      let b = (existing ? existing.getZ(i) : 1) * col.b;
      const r0 = r, g0 = g, b0 = b; // pre-dye, for zone bands
      if (!plain && bones.length) {
        let k = 0;
        for (let j = 1; j < 4; j++)
          if (sw.getComponent(i, j) > sw.getComponent(i, k)) k = j;
        const bone = bones[si.getComponent(i, k)]?.name ?? '';
        // Drive126 lane-npc zone: same bone+hue bands castColour
        // trusts (skin test / near-black head hair / light cloth);
        // everything else cloth. Plain eye/face prims = skin.
        const skinBand = r0 > g0 && g0 > b0 && r0 < .55
          && g0 / r0 > .28 && g0 / r0 < .5
          && b0 / r0 > .06 && b0 / r0 < .32;
        zones[i] = bone === 'Head' && Math.max(r0, g0, b0) < .07
            && r0 > 0 && b0 / r0 < .5 ? 2
          : skinBand && (bone === 'Head' || /^(hand|index|middle|pinky|ring|thumb|lowerarm|neck_01|clavicle)/.test(bone)) ? 1
          : r0 > .3 && Math.min(r0, g0, b0) > .12 && b0 / r0 > .235 ? 3
          : 0;
        if (whitePrim) [r, g, b] = npcFallbackColour(key, bone);
        else [r, g, b] = castColour(key, bone, r, g, b);
        // Drive61 wA per-instance colour variant: same-GLB villagers
        // (Sunita/Amro/Kamla/Rajbala, Tau/Balwan/Driver) were
        // colour-identical clones. Rotate/scale SATURATED CLOTH
        // only — skin band (castColour's test), hair and light
        // cloth (white pagdi/cream pajama, low saturation) keep
        // their identity, value/saturation stay in the rusty
        // palette, and hue rotation preserves v so the white
        // gate cannot trip. Geometry is per-person already
        // (skeletonClone + fresh merged geometry), so no shared
        // buffer is mutated.
        if (variant && (variant.hueShift || variant.valMul !== 1 ||
            variant.satMul !== 1) &&
            /^(Head|neck_01|pelvis|spine_|upperarm_|lowerarm_|thigh_|calf_)/.test(bone) &&
            !(r > g && g > b && r < .55 && g / r > .28 && g / r < .5 &&
              b / r > .06 && b / r < .32)) {
          const [h, s, v] = hueSat(r, g, b);
          if (s > .3 && v > .07)
            [r, g, b] = fromHSV((h + variant.hueShift + 360) % 360,
              Math.min(1, s * variant.satMul), v * variant.valMul);
        }
        // Drive126: per-person skin/hair (was GLB-identical).
        // Bounded in npcGait; grade below still caps albedo.
        if (variant && zones[i] === 1) {
          r *= variant.skinMul; g *= variant.skinMul;
          b *= variant.skinMul;
        } else if (variant && zones[i] === 2
            && variant.hairGrey > 0) {
          const grey = Math.max(r, g, b) * 1.9 + .02;
          const t = variant.hairGrey;
          r += (grey * 1.02 - r) * t; g += (grey - g) * t;
          b += (grey * .94 - b) * t;
        }
      } else if (plain) zones[i] = 1;
      else if (whitePrim) {
        [r, g, b] = npcFallbackColour(key, 'spine_02');
      }
      // The flat per-prim colours read washed/toy under the sun: a touch of
      // saturation back, plus a dust gradient (bind-pose y: feet/hems darker,
      // shoulders clean) so the figure grounds instead of floating flat.
      const luma = .2126 * r + .7152 * g + .0722 * b;
      const dust = .82 + .18 * Math.min(1, Math.max(0, pos.getY(i) / 1.2));
      r = Math.max(0, (luma + (r - luma) * 1.05) * dust);
      g = Math.max(0, (luma + (g - luma) * 1.05) * dust);
      b = Math.max(0, (luma + (b - luma) * 1.05) * dust);
      // Drive60 w06 rusty grade: dusty desat + warm + soft-knee
      // cap, same family as hero cloth cream pull-down (FFF3E0
      // pajama no longer clips white beside the hero).
      [r, g, b] = themeGradeRGB(r, g, b);
      colors[i * 3] = r; colors[i * 3 + 1] = g; colors[i * 3 + 2] = b;
    }
    part.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    part.setAttribute('aZone', new THREE.BufferAttribute(zones, 1));
    if (!part.attributes.uv) part.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    parts.push(part);
  }
  const merged = mergeGeometries(parts, false);
  if (!merged) { unifyPersonMaterials(model, key); return; } // w06
  const first = meshes[0];
  // Matte cloth instead of flat standard shading. Hour15: sheen .35 +
  // specular .35 was washing the cast out — a warm sheen veil over the
  // hero's pagdi (white blob) and Seth's kurta front (pink slab) exactly
  // where the camera looks. Cut both hard so baked fold/prim shading and
  // normal shading carry the form; a whisper of sheen stays for the
  // fabric edge against the sun. Same one draw.
  // Drive60 w06: themeMaterial('cloth') = this recipe PLUS the
  // hero's envMapIntensity .10 (was default 1.0, 10x hero env),
  // and attachThemeDetail adds the weave grain the hero atlas
  // has and flat NPC vertex colours lacked. Same one draw.
  // Drive126 lane-npc: zone-aware detail + per-person wear
  // jitter inside law (rough .93-.98 / sheen .12-.20 / spec
  // .18-.26; env pinned .10 = hero cloth, never above). Seth
  // crisp, carriers dusty. Same one draw, same census name/kind.
  const wear = variant?.clothWear ?? .5;
  const personMat = themeMaterial('cloth',
    { side: THREE.DoubleSide, name: `theme-cloth-${key}` });
  personMat.roughness = .93 + .05 * wear;
  personMat.sheen = .20 - .08 * wear;
  personMat.specularIntensity = .26 - .08 * wear;
  let seed = 0;
  for (let i = 0; i < name.length; i++)
    seed = (seed * 31 + name.charCodeAt(i)) % 997;
  const single = new THREE.SkinnedMesh(merged,
    attachNpcDetail(personMat, { seed,
      pattern: variant?.pattern ?? 0, wear }));
  single.bind(first.skeleton, first.bindMatrix);
  first.parent?.add(single);
  for (const m of meshes) m.parent?.remove(m);
}

// Vehicle paint treatment. The salvage GLBs ship roughness .85-.92, metalness 0
// and (pickup especially) desaturated grey body textures, so they read flat
// silver under the sun. We recolour ONLY materials that look like body paint,
// judged by material name, and give them a clearcoat-ish finish (a little
// metalness for a sharp sun highlight; there is no envmap in the scene, so
// keep metalness low or the diffuse just darkens).
//
// `tint` multiplies the existing texture/colour, so it is tuned to what
// that base already is: pickup is now the baked Tacoma (drive3) whose
// `body` material is already dark maroon-rust with NO texture map, so its
// tint is near-white warm (the old Muteki maroon multiply would crush it
// near-black); tractor/scooter panels are already dusty red (a pale-red tint
// deepens them instead of painting over), auto is a yellow/black atlas and
// truck a white-cab/green-bed rusty atlas (near-white warm tint only, their
// baked colours are the identity), cycle frame is a solid green.
// `clearcoat` is the anti-toy lever: with no envmap in the scene, metalness
// mostly darkens the diffuse (flat solid colour), while a clearcoat layer
// over a near-dielectric base gives the sharp sun glint real paint has and
// lets the baked rust/dust in the atlas stay matte underneath it.
interface PaintSpec {
  tint: number; bedTint?: number; metalness: number; roughness: number;
  clearcoat: number; clearcoatRoughness: number; fallback: number;
}
// Hour13: hour12 spawn shot still read toy — pickup a saturated candy red,
// clearcoat glint too clean for a dusty gaon vehicle. Tints desaturated
// toward brick/dust, roughness up, clearcoat down and rougher: sun-faded
// paint with a worn sheen, baked rust/dust in the atlases left to show.
const PAINT: Record<string, PaintSpec> = {
  pickup:  { tint: 0xd6c4bc, bedTint: 0xd6c4bc, metalness: .04, roughness: .60, clearcoat: .15, clearcoatRoughness: .55, fallback: 0x74302c }, // Drive177: was glossiest large body (.52/.30/.42) on textureless maroon; rusty fleet .58-.66 / clearcoat <=.16
  tractor: { tint: 0xe88a7e, metalness: .04, roughness: .60, clearcoat: .16, clearcoatRoughness: .55, fallback: 0x9c4034 },
  cycle:   { tint: 0xf2ede2, metalness: .18, roughness: .44, clearcoat: .45, clearcoatRoughness: .30, fallback: 0x35604e },
  scooter: { tint: 0xe8a89c, metalness: .04, roughness: .50, clearcoat: .42, clearcoatRoughness: .36, fallback: 0x9c463c },
  auto:    { tint: 0xf2e0b4, metalness: .04, roughness: .52, clearcoat: .32, clearcoatRoughness: .40, fallback: 0xc79e2e },
  truck:   { tint: 0xf2e2cc, metalness: .03, roughness: .66, clearcoat: .14, clearcoatRoughness: .62, fallback: 0xb0a48e },
  // Drive59 Digiboy palette texture carries colour; near-white tint
  // only (repaint worker owns hue), clearcoat = taxi paint glint.
  // Drive59 w07 dust/rust: near-white tint (palette+weathering baked
  // in GLB), roughness up / clearcoat down vs integration draft so
  // the baked dust does not read as showroom gloss in sun.
  sedan:   { tint: 0xf5efe6, metalness: .04, roughness: .58, clearcoat: .22, clearcoatRoughness: .5, fallback: 0xd8d2c4 },
  lorry:   { tint: 0xf2e8d8, metalness: .03, roughness: .66, clearcoat: .10, clearcoatRoughness: .6, fallback: 0xc7b299 },
  bike:    { tint: 0xf0e9e2, metalness: .06, roughness: .55, clearcoat: .25, clearcoatRoughness: .45, fallback: 0x5a4a42 },
  bus: { tint: 0xf2e8d8, metalness: .03, roughness: .68, clearcoat: .08, clearcoatRoughness: .65, fallback: 0x8a7a5c },
  ptruck: { tint: 0xf5efe4, metalness: .03, roughness: .58, clearcoat: .20, clearcoatRoughness: .5, fallback: 0x9c6a4a },
  thar: { tint: 0xe8e2d2, metalness: .04, roughness: .62, clearcoat: .14, clearcoatRoughness: .55, fallback: 0x6a6a52 },
  rpickup: { tint: 0xf0e4d4, metalness: .03, roughness: .68, clearcoat: .10, clearcoatRoughness: .6, fallback: 0x8a5a44 },
  willys: { tint: 0xe6dcc4, metalness: .03, roughness: .68, clearcoat: .08, clearcoatRoughness: .65, fallback: 0x5c5a42 }, // Drive95 olive jeep, dusty
  ttruck: { tint: 0xf2e6d2, metalness: .03, roughness: .58, clearcoat: .20, clearcoatRoughness: .5, fallback: 0x8a6a3a },
};
const PAINT_DEFAULT: PaintSpec = { tint: 0xf5efe4, metalness: .04, roughness: .56, clearcoat: .28, clearcoatRoughness: .45, fallback: 0x7a4a3a };

// Drive28 B33 (L5 Task 6): >=3 paint variants per vehicle, tint-multiply
// ONLY (baked dust/rust/atlas identity preserved, same GLB, 0 extra
// draws/tris). Variant 0 = identity = the shipped PAINT tint above.
// Multipliers are RGB triples applied on top of spec.tint; values >1
// lift a channel (sun-faded cream/ochre) without repainting the atlas.
// Drive63 lane15 rusty-theme cap: variants stay in the warm
// dusty family (blue channel never above red, no channel lifted
// past 1.18) — the old faded-blue/teal variants (blue lift to
// 1.18 on cycle/auto/truck) clashed with the hero-matched rusty
// theme Ratin asked for. Identity hues kept: olive/sage/ochre/
// cream/rust-red rotations of each vehicle's own paint.
export const PAINT_VARIANTS: Record<string, [number, number, number][]> = {
  pickup:  [[1, 1, 1], [.82, .88, .70], [.95, .82, .66]],   // maroon / faded olive / ochre
  tractor: [[1, 1, 1], [1.08, .76, .52], [.80, .96, .78]],   // red / orange / olive
  cycle:   [[1, 1, 1], [1.18, .72, .62], [1.10, 1.02, .82]], // green / rust-red / faded cream
  scooter: [[1, 1, 1], [1.18, 1.12, .92], [.78, .92, .70]],  // red / faded cream / olive
  auto:    [[1, 1, 1], [.72, .95, .68], [1.12, .70, .70]],   // yellow / faded green / orange-red
  truck:   [[1, 1, 1], [1.05, .90, .70], [1.10, .84, .66]],  // white-green / pale ochre / ochre
  sedan:   [[1, 1, 1], [.88, .92, .80], [1.06, .92, .74]],   // taxi / sage / warm cream
  lorry:   [[1, 1, 1], [.86, .90, .78], [1.08, .86, .68]],
  bike:    [[1, 1, 1], [1.14, .78, .70], [.90, .96, .80]],
  bus:     [[1, 1, 1], [1.05, .92, .74], [.92, .98, .80]],
  ptruck:  [[1, 1, 1], [1.08, .88, .68], [.95, 1.0, .78]],
  thar:    [[1, 1, 1], [.88, .96, .72], [1.10, .84, .64]],
  rpickup: [[1, 1, 1], [1.06, .86, .66], [.90, .94, .76]],
  willys:  [[1, 1, 1], [1.08, .92, .70], [.92, .98, .78]],
  ttruck:  [[1, 1, 1], [1.06, .88, .68], [.94, 1.0, .80]],
};
/** Drive72 lane04 Digiboy paint rescue (measured on the GLBs, UV-
 *  sampled palette texel medians x baseColorFactor x COLOR_0):
 *  - sedan shell texel is 84% (176,174,166) pale greige with a
 *    (191,142,64) taxi-ochre stripe/sign; the driver-door prim is
 *    the same two cells (44/56 by vertex, grey by area). The car
 *    read as a grey slab (Ratin: "looks very shit"). Multiply
 *    BOTH body prims by the linear texel ratio ochre/greige
 *    (1.20,.64,.135): shell and door become taxi ochre together,
 *    the stripe deepens to burnt orange and still reads.
 *  - bike body_paint texel (29,24,19) near-black: tank, panels,
 *    seat, frame and tyres were one black blob. A multiply cannot
 *    lift near-black, so paint prims drop the palette map and take
 *    a set rusty-maroon (hero-matched theme; variants still
 *    multiply on top, vertex colours keep the baked shading).
 *  Lorry body/door texels already match — untouched. */
export function paintFix(id: string, meshName: string):
    { mul?: [number, number, number]; set?: number } | null {
  if (id === 'sedan' && /body_paint/.test(meshName))
    return { mul: [1.20, .64, .135] };
  if (id === 'bike' && /body_paint/.test(meshName))
    return { set: 0x8a3b2a };
  // Drive96 lane-vehB census: thar atlas body texel median sRGB
  // (38,38,38), p90 (66,85,53) -- near-black olive that merged
  // with its own tyres (median 28) into one blob (Ratin: vehicles
  // not rendered). Paint-only lift (tyre clone untouched) to a
  // dusty olive read; variants still multiply on top.
  if (id === 'thar') return { mul: [1.55, 1.48, 1.32] };
  if (id === 'ptruck') return { mul: [1.12, 1.02, .88] }; // #11
  if (id === 'ttruck') return { mul: [1.10, 1.00, .86] }; // Drive125 truckpaint
  return null;
}
/** Drive78 lane11 Digiboy dark-cell rescue (Ratin: sedan "very
 *  shit/boxy", bike "not proper", white tyres historically).
 *  Measured on the shipped GLBs (base x COLOR_0 median x palette
 *  texel median, linear): sedan trim (5,016 tris: bumpers/grille/
 *  arches/interior) eff (.009,.006,.004) ~sRGB(30,25,20), bike
 *  trim+fork_trim (11,318 of 18,382 tris: engine/frame/exhaust/
 *  fork) the same near-black, sedan/lorry rim eff (.008,.005,.003)
 *  — DARKER than the tyre (.021 after treatment), so each wheel
 *  read as one black disc with no hub, and the bike as a black
 *  blob around the maroon tank. A multiply cannot lift a
 *  near-black texel (the bike-paint lesson above), and the same
 *  prims flipped pale greige if the palette map died (base
 *  .66/.62/.56, census whiteRisk only gates min>=.80). Drop the
 *  map and set a dusty warm dark that separates from tyre black
 *  and shadow while staying under the ochre/maroon paint;
 *  COLOR_0 (.86-1.0) keeps the baked shading. Trade-off: the
 *  ~10% bright palette cell in trim (chrome/mirror accents,
 *  texel p90 sRGB 128-172) is lost to uniform dusty trim.
 *  Bike rim texel is the bright cell (median sRGB 128, eff
 *  ~.061) and already reads — untouched. */
export function darkCellFix(id: string,
    kind: 'trim' | 'rim' | 'seat' | 'glass'): number | null {
  if (kind === 'trim' && (id === 'sedan' || id === 'bike'
      || id === 'lorry')) return 0x453d33;
  if (kind === 'rim' && (id === 'sedan' || id === 'lorry'))
    return 0x5c554b;
  // Drive79 laneH: seat is the same near-black palette cell
  // (UV-sampled texel median sRGB(32,27,22) sedan+bike, base
  // .88/.84/.78, COLOR_0 ~.97: eff linear ~.011, blacker than
  // trim) — sedan cabin/bike saddle read as one black mass with
  // trim/tyres. Worse, the seat dead-map fallback below is
  // gated !vertexColors and Digiboy prims HAVE COLOR_0, so a
  // dead palette map shipped base .88 x COLOR .97 = white seat.
  // Set worn brown-black (separates from trim 0x453d33 + tyre,
  // warm leather/vinyl), map dropped in every load state.
  if (kind === 'seat' && (id === 'sedan' || id === 'bike'
      || id === 'lorry')) return 0x4a3828;
  // Drive79 laneH: sedan/lorry glass base (.094,.158,.179) x
  // pale-greige texel x the 0x8fa5ad multiply = eff linear
  // ~(.012,.026,.033): glasshouse blacker than trim, merging
  // roof/pillars/interior into the slab Ratin called boxy.
  // Set dusty blue-grey directly, map dropped (dead map would
  // flip it pale); opacity/env glint unchanged, so the pane
  // still reads as tinted glass over the cabin, not paint.
  if (kind === 'glass' && (id === 'sedan' || id === 'lorry'))
    return 0x66787e;
  return null;
}
/** Drive72 lane04 lamp lens colour by material name. Digiboy lamp
 *  materials ship grey-cream base (.702,.684,.63) with the hue only
 *  in COLOR_0, which the lamp-merge bake drops — tail/turn lenses
 *  rendered grey and glowed grey. Name the hue explicitly; the
 *  pickup's already-coloured lenses land on the same hues. */
export function lampColour(name: string):
    { color: number; emissive: number } | null {
  const n = name.toLowerCase();
  if (/rear|brake/.test(n)) return { color: 0x7a1208, emissive: 0xd81a08 };
  if (/turnsignal|indicator/.test(n))
    return { color: 0x8a4a08, emissive: 0xe07a10 };
  if (/reverse/.test(n)) return { color: 0xd8d4c8, emissive: 0xf0ead8 };
  // Drive86 lane-truck: Tacoma front_lights is the lamp HOUSING/DRL
  // shell (x +-.47-.76, y .90-1.01, 112mm tall) around the 42mm
  // headlights projector strip (y .93-.97). Both took the same cream
  // diffuse+emissive, so the whole cluster read as one flat cream
  // slab -- Ratin's "headlights wrong/different". Real Tacoma: dark
  // smoked housing, bright projector. front_lights exists only on
  // pickup.glb (fleet census), so no other gaadi moves.
  if (/front/.test(n)) return { color: 0x1c1a17, emissive: 0xffd9a0 };
  // Drive97: projector diffuse was cream 0xe8e2d0 = white slab in
  // daylight; smoked chrome diffuse, emissive carries the lit read.
  if (/head/.test(n)) return { color: 0x8f979c, emissive: 0xffe9b8 };
  return null;
}
/** Drive91 lane-vehicles: per-lamp FINISH, not just hue. The
 *  merged-lamp material shipped one roughness .22 / metalness .1 /
 *  envMapIntensity 1.0 (boot cap never sees GLB loads) for every
 *  channel, so the Tacoma's dark housing glinted like polished
 *  lens and the projector read as flat cream plastic -- part of
 *  Ratin's "headlights wrong/different". Real cluster: matte
 *  textured housing, chrome reflector/projector, glossy coloured
 *  lenses. Baked per-vertex (aLampFinish) into the lamp merge. */
export function lampFinish(name: string):
    { roughness: number; metalness: number; env: number } {
  const n = name.toLowerCase();
  if (/front/.test(n)) return { roughness: .62, metalness: 0, env: .25 };
  if (/head/.test(n)) return { roughness: .25, metalness: .35, env: .45 }; // Drive177: was glossiest finish on vehicle (chrome slab, no reflector read)
  if (/reverse/.test(n)) return { roughness: .16, metalness: .05, env: .5 };
  return { roughness: .2, metalness: .05, env: .45 };
}
/** Drive91: road-dust / sun-fade bands for body paint (rusty
 *  theme). Twin of the aPaintDust bake in treatVehicle: dust
 *  strongest at sill height, gone by waist; fade only on
 *  roof-height panels. y = model-root metres. */
export function paintDustMix(y: number): [number, number] {
  const dust = Math.min(1, Math.max(0, (.85 - y) / .65));
  const fade = Math.min(1, Math.max(0, (y - 1.25) / .55));
  return [dust * dust, fade * .5];
}
export function paintVariantMul(id: string, variant: number): [number, number, number] {
  const list = PAINT_VARIANTS[id] ?? [[1, 1, 1]];
  return list[((variant % list.length) + list.length) % list.length];
}

/** Drive52 w02: truck rear-window opening (game coords, forward
 *  +Z). Drive51 w17 called the truck head 0% "cargo occludes";
 *  alpha-aware raycast of the real truck.glb + tub says otherwise:
 *  cargo top is y1.42, BELOW the head band y1.69-2.01, and the
 *  dead-rear ray passes over it (y~2.0 at the cab). The occluder
 *  is the cab rear wall (z.91-.96) behind the modelled rear glass
 *  pane (x+-.62, y1.62-2.08, z.97): B2 alpha-cut the painted
 *  window islands in the atlas, but the rear island lands offset
 *  toward the passenger side, so only a sliver of the head grid
 *  (8/45=18%, x-.375/-.35 columns; torso 0%) is actually open and
 *  the driver centre (x-.45) sits behind solid painted wall
 *  (alpha 255). A yaw/lateral camera offset makes it WORSE
 *  (5deg driver-side = 2%, >=10deg = 0%: the ray leaves the
 *  offset alpha sliver). Fix at the source: discard body
 *  fragments inside the glass pane's own rect (z padded .88-1.02
 *  around the wall), so the window the pane already draws is a
 *  real opening. Only 10 body tris intersect the rect (probe);
 *  door/wheels are outside it / on the tyre clone. With the
 *  opening + chase pitch .18 (chase.ts) the head grid raycasts
 *  45/45=100% at rest and 50 km/h, torso top row 9/45=20%
 *  (lower torso stays behind wall/cargo, as it should). */
export const TRUCK_REAR_WINDOW = {
  halfW: .62, y0: 1.62, y1: 2.08, z0: .88, z1: 1.02,
};
/** Game-coords twin of the shader discard below (test gate). */
export function truckRearWindowDiscard(
    p: { x: number; y: number; z: number }): boolean {
  const w = TRUCK_REAR_WINDOW;
  return Math.abs(p.x) <= w.halfW && p.y >= w.y0 && p.y <= w.y1
    && p.z >= w.z0 && p.z <= w.z1;
}

/** Drive93 lane-seated: rear-window openings, generalised from
 *  the Drive52 truck discard. Seated hero was dead-rear invisible
 *  in auto/bus/ptruck at every pitch and every chase-plausible
 *  yaw bias (GLB triangle raycast, head grid seat+.62..+.92:
 *  auto first light 32deg bias, ptruck 42deg, torso 0/9 at every
 *  angle) because the GLBs paint solid wall where the real
 *  gaadi has a window — auto canopy rear, bus rear wall, ptruck
 *  cargo-rear doors + cab rear wall, lorry/rpickup cab rear wall
 *  behind their glass prims. Discard body fragments inside each
 *  rect (game coords, forward +Z, driver -X; shader reads the
 *  baked aModelPos varying, so scaled-node prims like Digiboy
 *  lorry cut in the same rect) and seated.ts dressVehicle lays
 *  a clear glass pane in the aperture. Raycast with rects
 *  applied, dead-rear rest head/torso: auto 0/0->9/12+6/9 @pitch
 *  .08, bus 0/0->12/12+9/9, ptruck 0/0->12/12+6/9, lorry
 *  3/0->12/0 @.12, rpickup 4/4->12/5 @.12 (chase.ts pitches).
 *  Rects are window-sized, not body-sized: auto x+-.38/y1.18-
 *  1.72 on the sloped canopy rear (tilt = pane slope dz/dy),
 *  bus rear window offset to the driver half, ptruck cargo
 *  window + cab window aligned on the driver sightline (cargo
 *  interior is empty shell; a loaded cargo would block this —
 *  named trade, Ratin verdict owed), lorry/rpickup cab rear
 *  windows. Shadow stays solid (depth material has no discard,
 *  Drive52 precedent). Fallback bodies need none: their cab box
 *  is named glass and ensureCabGlass clears it. */
export interface RearWindow {
  x0: number; x1: number; y0: number; y1: number;
  z0: number; z1: number;
  /** Pane slope dz/dy for sloped apertures (auto canopy). */
  tilt?: number;
  /** Pane plane z at rect centre height (default rect centre;
   *  auto canopy surface sits behind its discard-rect centre). */
  paneZ?: number;
}
export const REAR_WINDOWS: Record<string, RearWindow[]> = {
  truck: [{ x0: -TRUCK_REAR_WINDOW.halfW, x1: TRUCK_REAR_WINDOW.halfW,
    y0: TRUCK_REAR_WINDOW.y0, y1: TRUCK_REAR_WINDOW.y1,
    z0: TRUCK_REAR_WINDOW.z0, z1: TRUCK_REAR_WINDOW.z1 }],
  // Drive94: z1 -.70->-.60 + y1 1.72->1.78 — the canopy crown
  // strip (y1.75-1.76, z-.83..-.72) still hid the pagdi row
  // dead-rear (head 9/12); rect now covers it, head 12/12 rest
  // and fast, torso 6/9 stands (canopy sides/seat).
  auto: [{ x0: -.38, x1: .38, y0: 1.18, y1: 1.78,
    z0: -1.35, z1: -.60, tilt: .74, paneZ: -1.27 }],
  bus: [{ x0: -1.0, x1: .4, y0: 1.95, y1: 2.65, z0: -4.60, z1: -4.28 }],
  ptruck: [
    { x0: -.95, x1: .35, y0: 1.85, y1: 2.60, z0: -3.75, z1: -3.30 },
    // Drive94 cab y0 1.85->1.70: torso ray crosses the cab rear
    // wall at y1.70-1.85 and the grip ray at y1.75-1.77, so the
    // Drive93 window showed head only (torso 6/9, grip hidden);
    // now torso 9/9 + hands on the wheel dead-rear. Taller than
    // the other rects (.90) — a truck cab rear window, measured.
    { x0: -.95, x1: .05, y0: 1.70, y1: 2.60, z0: .95, z1: 1.50 }],
  lorry: [{ x0: -.75, x1: 0, y0: 1.25, y1: 1.70, z0: .35, z1: .60 }],
  rpickup: [{ x0: -.80, x1: -.10, y0: 1.55, y1: 1.95,
    z0: -.55, z1: -.15 }],
  // Drive94: sedan/pickup rear glass is painted body_paint/body
  // in the GLBs (no glass prim there), so the crown/head rows
  // were roof/deck-hidden dead-rear (sedan head 8/12, pickup
  // 9/12 at chase pitch .08). Rects sit on the real rear-glass
  // slope (sedan blockers y1.51/z-.95 body_paint, pickup crown
  // blocker y1.70/z-.90 body): sedan head 8->11/12 rest (12/12
  // fast; last point is roof-edge, honest), pickup 9->12/12,
  // torso stands (sedan 0/9 = driver seat back, pickup 6/9).
  sedan: [{ x0: -.80, x1: -.05, y0: 1.22, y1: 1.55,
    z0: -1.40, z1: -.80, tilt: .88, paneZ: -1.12 }],
  pickup: [{ x0: -.75, x1: -.10, y0: 1.35, y1: 1.70,
    z0: -1.00, z1: -.80 }],
};
/** Game-coords twin of the shader discard (test gate). */
export function rearWindowDiscard(id: string,
    p: { x: number; y: number; z: number }): boolean {
  return (REAR_WINDOWS[id] ?? []).some(w =>
    p.x >= w.x0 && p.x <= w.x1 && p.y >= w.y0 && p.y <= w.y1
    && p.z >= w.z0 && p.z <= w.z1);
}
/** Drive97 lane-bus: door apertures. The code door leaves
 *  (seated.ts ensureBusDoorPanel) swing, but the Mint shell wall
 *  and cab_glass band behind them are continuous — without a
 *  cut, opening the leaf reveals painted wall and entry still
 *  clips through shell+glass. Discard shell/glass fragments in
 *  the door sector on BOTH sides (passenger boarding +X,
 *  driver cab -X; entry is either-side, Drive59). Rects hug
 *  the side wall (|x|1.0-1.30: wall 1.145-1.169 lower tapering
 *  to 1.043@y2.25, front corner x1.253 only z>3.95) and match
 *  the leaf coverage: main leaf z3.38-3.92 full height, rear
 *  panel z3.18-3.38 above the arch (y.90). The shut leaf +
 *  fixed jamb seals cover the cut; the door window stays open
 *  (framed by leaf stiles/head/glazing bar). NOT in
 *  REAR_WINDOWS: ensureRearWindowPanes must not lay a rear
 *  pane across the doorway. Shadow stays solid (depth material
 *  has no discard, rear-window precedent). */
export const BUS_DOOR_APERTURES: RearWindow[] = [
  { x0: 1.0, x1: 1.30, y0: .40, y1: 2.20, z0: 3.36, z1: 3.94 },
  { x0: 1.0, x1: 1.30, y0: .88, y1: 2.20, z0: 3.16, z1: 3.36 },
  { x0: -1.30, x1: -1.0, y0: .40, y1: 2.20, z0: 3.36, z1: 3.94 },
  { x0: -1.30, x1: -1.0, y0: .88, y1: 2.20, z0: 3.16, z1: 3.36 },
];
/** Game-coords twin of the door-aperture discard (test gate). */
export function busDoorDiscard(
    p: { x: number; y: number; z: number }): boolean {
  return BUS_DOOR_APERTURES.some(w =>
    p.x >= w.x0 && p.x <= w.x1 && p.y >= w.y0 && p.y <= w.y1
    && p.z >= w.z0 && p.z <= w.z1);
}
/** Drive126 lane-seats: door apertures for thar/rpickup/ptruck/
 *  ttruck, BUS_DOOR_APERTURES generalised. Rects hug the ENTRY
 *  door sector (x band halfWidth-.18..halfWidth+.12, z doorZ+-.45,
 *  y step-.08..seat+.90) both sides; seated.ts CODE_DOORS leaves
 *  cover the cut shut and swing on entry. [proposed] sockets, so
 *  rect-vs-wall/arch fit is probe/screenshot-gated (REPORT.md);
 *  tyre/rim/lamp kinds never discard, shadow stays solid. */
export const DOOR_APERTURES: Record<string, RearWindow[]> = {
  thar: [
    { x0: .78, x1: 1.08, y0: .42, y1: 1.72, z0: -.35, z1: .55 },
    { x0: -1.08, x1: -.78, y0: .42, y1: 1.72, z0: -.35, z1: .55 }],
  rpickup: [
    { x0: .84, x1: 1.14, y0: .44, y1: 1.78, z0: -.15, z1: .75 },
    { x0: -1.14, x1: -.84, y0: .44, y1: 1.78, z0: -.15, z1: .75 }],
  ptruck: [
    { x0: 1.04, x1: 1.34, y0: .52, y1: 2.32, z0: 1.95, z1: 2.85 },
    { x0: -1.34, x1: -1.04, y0: .52, y1: 2.32, z0: 1.95, z1: 2.85 }],
  ttruck: [
    { x0: 1.09, x1: 1.39, y0: .52, y1: 2.45, z0: 2.45, z1: 3.35 },
    { x0: -1.39, x1: -1.09, y0: .52, y1: 2.45, z0: 2.45, z1: 3.35 }],
};
/** Game-coords twin of the door-aperture discard (test gate). */
export function doorApertureDiscard(id: string,
    p: { x: number; y: number; z: number }): boolean {
  return (DOOR_APERTURES[id] ?? []).some(w =>
    p.x >= w.x0 && p.x <= w.x1 && p.y >= w.y0 && p.y <= w.y1
    && p.z >= w.z0 && p.z <= w.z1);
}
/** GLSL discard clause for one vehicle's rects. aModelPos is
 *  baked in MODEL-ROOT space (GLB local: nose -Z, driver +X);
 *  game x/z are its negation (rotY PI wrap), so each rect maps
 *  to x[-x1,-x0] z[-z1,-z0]. Empty string = no windows. */
function rearWindowGlsl(id: string): string {
  const rects = [...(REAR_WINDOWS[id] ?? []),
    ...(id === 'bus' ? BUS_DOOR_APERTURES : []),
    ...(DOOR_APERTURES[id] ?? [])]; // Drive126 code doors
  if (!rects?.length) return '';
  const f = (n: number) => n.toFixed(4); // GLSL: float<=int is a compile error
  const clause = rects.map(w =>
    `(vModelPos.x >= ${f(-w.x1)} && vModelPos.x <= ${f(-w.x0)}`
    + ` && vModelPos.y >= ${f(w.y0)} && vModelPos.y <= ${f(w.y1)}`
    + ` && vModelPos.z >= ${f(-w.z1)} && vModelPos.z <= ${f(-w.z0)})`)
    .join(' || ');
  return `\n if (${clause}) discard;`;
}

// Never recoloured: plates, cargo, dash/interior, mirrors, grille.
const NEVER_PAINT = /plate|crate|sack|mirror|grille|dash|interior/i;
const GLASS_NAME = /glass|window|windshield/i;
const LAMP_NAME = /light|lamp|indicator|turnsignal/i; // Drive60 w10 Digiboy turnsignal
// Drive25 W15 P0: headlights_glass is a transparent lens over the lamp,
// not window glass — classify it before GLASS_NAME (which it also matches).
const LAMP_LENS = /headlights_glass/i;
// Worn leather/vinyl seat: finish only. Canvas/canopy/roof: dead matte.
const SEAT_NAME = /seat|sit|leather/i;
const CLOTH_NAME = /canvas|canopy|roof|sack|crate/i; // lane15: sack/crate dead-map fallback (matte, no repaint)
// Dark metal trim: finish only, colour (mostly) untouched.
const TRIM = /bumper|misc|pipe|iron|chrome|exhaust|^trim$/i; // Drive59 w07: Digiboy 'trim' fell through to shared-atlas paint (clearcoat on interior/cargo)
// Body-paint-sounding names. `bed` gets the darker bedTint; mudguards
// (tractor daak_wheelFlapM) are paint despite the "wheel" in the name.
const PAINT_NAME = /body|hull|paint|frame|flap|fender|mudguard|bed/i;
const TYRE_NAME = /tire|tyre|wheelo/i; // Drive96: willys wheelo=outer tyre prim (whiln=inner rim, below)
// Drive96 TYRE-MATERIAL-LAW (Ratin: "tyres not rendered properly,
// all vehicles"). Census of all 15 fleet GLBs (lane-tyre REPORT):
// effective tyre albedo spanned ~10x across the fleet (pickup map
// median sRGB 24 / thar 28 / ttruck 29x.80 base vs truck atlas
// 77-85 / tractor 58), so under one sun (3.45) + hemi (.58) +
// PMREM env + ACES some tyres vanished black and others read pale
// brown-grey. TYRE_MUL normalises the decoded-map / vertex-colour
// diffuse multiplier per gaadi toward eff. linear albedo ~.025-.035
// (dusty rubber), from measured wheel-UV texel medians x base x
// COLOR_0. It is a multiplier on authored colour only: tread/hub
// detail in the map is preserved, hue ratios are preserved, and
// the dead-map branch still drops to fallback rubber (never white
// in any load state). auto/scooter measured ~.03 already: .88 kept.
export const TYRE_MUL: Record<string, number> = {
  pickup: 2.5, cycle: .88, tractor: .75, scooter: .88, auto: .88,
  truck: .45, sedan: 1.35, lorry: 1.35, bike: 1.35, bus: 1.5,
  ptruck: 1.35, rpickup: .9, thar: 2.5, willys: .8, ttruck: 2.5,
};

type Treatment = 'paint' | 'bed' | 'tyre' | 'rim' | 'trim' | 'glass' | 'lamp' | 'lampLens' | 'seat' | 'cloth';

// MeshPhysicalMaterial with the source's maps/flags carried over (its .copy()
// chokes on a plain MeshStandardMaterial source, so copy by hand).
function physicalFrom(src: THREE.MeshStandardMaterial): THREE.MeshPhysicalMaterial {
  // Drive96 lane-vehB census: Mint bus/ptruck/thar/rpickup ship ONE
  // Material_0 with a packed ORM texture as metallicRoughnessTexture
  // and NO occlusionTexture, so the baked AO in the R channel was
  // never sampled (flat/washed arches, cab, bed) while the G channel
  // multiplied the paint-spec roughness down to ~.48-.71 (glossier
  // than spec, toy read). Restore AO from the ORM R channel and
  // drop the roughness/metalness slots: PAINT spec roughness/
  // metalness (set by caller) is the finish truth, diffuse+normal+
  // AO carry the authored variation.
  const orm = !src.aoMap && src.roughnessMap
    && /orm/i.test(src.roughnessMap.name || '') ? src.roughnessMap : null;
  const mat = new THREE.MeshPhysicalMaterial({
    map: src.map, normalMap: src.normalMap,
    roughnessMap: orm ? null : src.roughnessMap,
    metalnessMap: orm ? null : src.metalnessMap,
    aoMap: src.aoMap ?? orm, alphaMap: src.alphaMap,
    emissiveMap: src.emissiveMap, vertexColors: src.vertexColors,
    flatShading: src.flatShading, side: src.side, transparent: src.transparent,
    opacity: src.opacity, alphaTest: src.alphaTest,
  });
  mat.name = src.name;
  mat.color.copy(src.color);
  mat.emissive.copy(src.emissive);
  mat.emissiveIntensity = src.emissiveIntensity;
  mat.roughness = src.roughness;
  mat.metalness = src.metalness;
  mat.normalScale.copy(src.normalScale);
  mat.aoMapIntensity = orm ? .85 : src.aoMapIntensity;
  sharpen(mat.map);
  return mat;
}

// Grazing-angle detail on paint/tyres; texture is shared with the cached
// GLTF, but raising anisotropy only ever sharpens it.
function sharpen(map: THREE.Texture | null) {
  if (map && map.anisotropy < 4) { map.anisotropy = 4; map.needsUpdate = true; }
}

export function treatVehicle(model: THREE.Object3D, id: string, variant = 0) { // exported for tyre-white census test (Drive59 w04)
  const spec = PAINT[id] ?? PAINT_DEFAULT;
  const vmul = paintVariantMul(id, variant); // B33 paint variant
  // Drive25 W15 P0: named lamp materials, returned so main.ts can drive
  // modelled lenses (brake/reverse/turn/head/tail) by state instead of
  // every lamp glowing always. Atlas vehicles have none — record stays
  // empty and main.ts keeps its overlay boxes for them.
  const lamps: Record<string, THREE.MeshStandardMaterial> = {};
  const detail: THREE.Mesh[] = []; // Wave3 perf: distance-culled in vehicleMesh
  const farDetail: THREE.Mesh[] = []; // Drive59 w10: seat/column/rim/interior, culled sooner
  // Materials shared across several meshes are atlases (scooter/truck/auto
  // use ONE material for body + wheels). Those must be cloned per treatment
  // so tinting the body never tints the tyres, and vice versa. Cloning a
  // material adds no meshes, so draw count is unchanged. We always clone
  // before touching anything: skeletonClone shares materials with the cached
  // GLTF, and mutating those would compound on every respawn.
  const meshCount = new Map<string, number>();
  model.traverse(o => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    for (const mat of Array.isArray(m.material) ? m.material : [m.material])
      meshCount.set(mat.uuid, (meshCount.get(mat.uuid) ?? 0) + 1);
  });
  const clones = new Map<string, THREE.MeshStandardMaterial>();
  const treated = (src: THREE.Material, kind: Treatment, meshName = '') => {
    const fix = kind === 'paint' ? paintFix(id, meshName) : null;
    const key = src.uuid + ':' + kind + (fix ? ':fix' : '');
    let mat = clones.get(key);
    if (mat) return mat;
    const std = src as THREE.MeshStandardMaterial;
    if (kind === 'paint' || kind === 'bed') {
      const phys = physicalFrom(std);
      if (phys.map && !mapDecoded(phys.map)) {
        phys.map = null; phys.color.setHex(spec.fallback);
        phys.userData.paintFallback = true;
      }
      phys.alphaTest = 0; phys.transparent = false;
      phys.color.multiply(new THREE.Color(kind === 'bed' ? (spec.bedTint ?? spec.tint) : spec.tint));
      phys.color.multiply(new THREE.Color(vmul[0], vmul[1], vmul[2])); // B33 variant tint-multiply
      if (fix?.mul) phys.color.multiply(new THREE.Color(...fix.mul)); // Drive72 lane04 sedan shell->door ochre
      if (fix?.set !== undefined) { // Drive72 lane04 bike near-black palette
        phys.map = null; phys.color.setHex(fix.set);
        phys.color.multiply(new THREE.Color(vmul[0], vmul[1], vmul[2]));
      }
      // Drive94 lane-bus (Ratin live Drive91: "bus not rendered,
      // literally empty, see the environment through it"): the
      // Mint bus is ONE hollow shell (body 14,949 tris, single
      // Material_0, doubleSided absent) with the window band
      // (glass y1.30-2.15, both sides + front) split into a
      // clear cab_glass prim. Looking through that glass, the
      // far wall's inner faces are backfaces and culled, so the
      // bus read as a see-through shell with no interior at all
      // (ensureContactProps never built one for bus). DoubleSide
      // paint makes every wall solid from every angle; seated.ts
      // ensureBusInterior builds the real interior inside it, so
      // the mirrored-atlas inner face is only a backstop behind
      // panels/seats, never the visible surface. Same hollow-
      // shell class likely on ptruck/rpickup/thar — bus only
      // here, Ratin's named vehicle; extend on his verdict.
      if (id === 'bus') phys.side = THREE.DoubleSide;
      // B1: willys basemat BLEND at alpha 1 -> opaque body.
      if (id === 'willys' && std.name === 'basemat'
          && phys.opacity >= .99) {
        phys.transparent = false; phys.alphaTest = 0; phys.depthWrite = true;
      }
      phys.metalness = spec.metalness;
      phys.roughness = kind === 'bed' ? Math.min(.68, spec.roughness + .18) : spec.roughness;
      phys.clearcoat = kind === 'bed' ? spec.clearcoat * .35 : spec.clearcoat;
      phys.clearcoatRoughness = spec.clearcoatRoughness;
      { // Drive91: dust/fade shader on every paint/bed material.
        // aPaintDust (dust,fade) baked per-vertex in model-root
        // space below (local position unusable: Digiboy prims are
        // unit cubes under scaled nodes, doors offset -1m).
        // Missing attribute reads 0 in WebGL = clean paint.
        // Drive52 w02 rear-window discard (truck) generalised
        // Drive93 to REAR_WINDOWS gaadis; aModelPos baked in
        // model-root space below (prim-local position is a unit
        // cube on Digiboy lorry). Shadow stays solid.
        // Drive94: bed boards too (rpickup/pickup bed prim in a
        // rect would veil the aperture paint-only left open).
        const winGlsl = rearWindowGlsl(id);
        // Drive177 tacoma: textureless body (no map/normal/AO)
        // swept sun glint as one clean sheet; height-only dust
        // gave no lateral variation. Pickup-only low-freq value
        // noise on aModelPos.xz (already declared+baked for the
        // rear-window discard, carried by merge/far-proxy):
        // diffuse +-.12 centred, roughness +0..+.15. No texture.
        const tacNoise = id === 'pickup';
        const needMpos = !!winGlsl || tacNoise;
        phys.onBeforeCompile = sh => {
          sh.vertexShader = 'attribute vec2 aPaintDust;\n'
            + 'varying vec2 vPaintDust;\n'
            + (needMpos ? 'attribute vec3 aModelPos;\n'
              + 'varying vec3 vModelPos;\n' : '')
            + sh.vertexShader.replace('#include <begin_vertex>',
              '#include <begin_vertex>\n vPaintDust = aPaintDust;'
              + (needMpos ? '\n vModelPos = aModelPos;' : ''));
          sh.fragmentShader = 'varying vec2 vPaintDust;\n'
            + (needMpos ? 'varying vec3 vModelPos;\n' : '')
            + (tacNoise
              ? 'float tacHash(vec2 p) { return fract(sin(dot(p,'
                + ' vec2(127.1, 311.7))) * 43758.5453); }\n'
                + 'float tacVal(vec2 p) { vec2 i = floor(p);'
                + ' vec2 f = fract(p); f = f * f * (3. - 2. * f);'
                + ' return mix(mix(tacHash(i),'
                + ' tacHash(i + vec2(1., 0.)), f.x),'
                + ' mix(tacHash(i + vec2(0., 1.)),'
                + ' tacHash(i + vec2(1., 1.)), f.x), f.y); }\n'
              : '')
            + sh.fragmentShader
            .replace('#include <map_fragment>',
              `#include <map_fragment>
              ${tacNoise ? `float tacN = .65 * tacVal(vModelPos.xz
                  * vec2(1.6, .75))
                + .35 * tacVal(vModelPos.xz * vec2(4.3, 2.)
                  + 13.1);
              diffuseColor.rgb *= vec3(
                1. + (tacN - .5) * .24,
                1. + (tacN - .5) * .18,
                1. + (tacN - .5) * .12);` : ''}
              diffuseColor.rgb = mix(diffuseColor.rgb,
                vec3(.145, .098, .052), vPaintDust.x * .38);
              diffuseColor.rgb = mix(diffuseColor.rgb,
                diffuseColor.rgb * vec3(1.06, 1.0, .9) + .018,
                vPaintDust.y);`)
            .replace('#include <roughnessmap_fragment>',
              `#include <roughnessmap_fragment>
              roughnessFactor = clamp(roughnessFactor
                + vPaintDust.x * .28${tacNoise
                  ? ' + max(tacN - .5, 0.) * .3' : ''}, .05, .95);`)
            .replace('#include <clipping_planes_fragment>',
              '#include <clipping_planes_fragment>' + winGlsl);
        };
        phys.customProgramCacheKey = () => winGlsl
          ? `drive93-paint-dust+rear-window-${id}`
            + (tacNoise ? '+drive177-tacoma-noise' : '')
          : 'drive91-paint-dust';
      }
      mat = phys;
    } else {
      mat = std.clone();
      sharpen(mat.map);
      if (kind !== 'glass' && kind !== 'lampLens') {
        mat.alphaTest = 0; mat.transparent = false;
      }
      if (kind === 'tyre') {
        // Drive96 TYRE-MATERIAL-LAW composed over vehB (Drive125):
        // TYRE_MUL albedo normalisation, opaque DoubleSide rubber,
        // rough .88 dielectric, MR dropped AFTER vehB ORM->aoMap
        // capture (aoMap kept, intensity .8), normal .6.
        const mul = TYRE_MUL[id] ?? .88;
        if (mapDecoded(mat.map) || mat.vertexColors) {
          mat.color.setRGB(Math.min(mat.color.r, 1) * mul * .96,
            Math.min(mat.color.g, 1) * mul * .92,
            Math.min(mat.color.b, 1) * mul * .86);
          if (!mapDecoded(mat.map)) {
            const mx = Math.max(mat.color.r, mat.color.g, mat.color.b);
            if (mx > .05) mat.color.multiplyScalar(.05 / mx);
            mat.map = null;
          }
        } else {
          mat.map = null;
          mat.color.setHex(0x2e2a26);
          mat.userData.tyreFallback = true;
        }
        if (!mat.aoMap && mat.roughnessMap
            && /orm/i.test(mat.roughnessMap.name || '')) {
          mat.aoMap = mat.roughnessMap; mat.aoMapIntensity = .8;
        }
        mat.metalness = 0; mat.roughness = .88;
        mat.metalnessMap = null; mat.roughnessMap = null;
        if (mat.normalMap) { sharpen(mat.normalMap);
          mat.normalScale.multiplyScalar(.6); }
        mat.transparent = false; mat.alphaTest = 0;
        mat.opacity = 1; mat.depthWrite = true;
        mat.side = THREE.DoubleSide;
        mat.emissive.setRGB(0, 0, 0); mat.emissiveIntensity = 0;
        const physT = mat as THREE.MeshPhysicalMaterial;
        if (physT.isMeshPhysicalMaterial && physT.specularIntensity > .4)
          physT.specularIntensity = .4;
        mat.userData.treatment = 'tyre';
      } else if (kind === 'rim') {
        // Tacoma rim_main bakes near-black (.02) — pull rims toward dusty
        // steel so the hub reads from behind; rim_color (.3 grey) lands
        // as warm worn alloy. Metalness gives the sun glint.
        mat.color.lerp(new THREE.Color(0x7a7268), .5);
        // Drive64 lane10: Digiboy rim base (.62,.58,.50 linear)
        // x COLOR_0 .88 x map survived the lerp at ~.41 linear
        // (~sRGB 170) — a pale disc inside the dark tyre, half
        // of Ratin's "white tyres" read. Cap rim luminance at
        // dusty-steel .30; pickup rims (.25/.11) untouched.
        const rimMax = Math.max(mat.color.r, mat.color.g, mat.color.b);
        if (rimMax > .30) mat.color.multiplyScalar(.30 / rimMax);
        // Drive78 lane11: sedan/lorry rim palette cell is
        // near-black (see darkCellFix) — the cap above still
        // left eff ~.004, blacker than the tyre. Set dusty
        // steel directly, map dropped (dead-map pale disc too).
        const rimFix = darkCellFix(id, 'rim');
        if (rimFix !== null) { mat.map = null; mat.color.setHex(rimFix); }
        mat.metalness = .45;
        // Drive96: cycle spokes are rusty matte (.70, matte merge
        // band) so tyre+spokes merge back to ONE draw per wheel
        // with colours baked per-vertex — the tyre/rim split must
        // not cost +2 near draws (fleet ceiling 148). Other rims
        // keep the .42 alloy glint.
        mat.roughness = id === 'cycle' ? .70 : .42;
        // Drive96 lane-tacoma (Ratin Drive95: Tacoma/tyres not
        // rendered properly): rim_color still landed .247 linear
        // at metal .45/env .55 — a pale alloy disc that reads as
        // the white part of the wheel against the dark tyre and
        // black arch (ortho census). Dusty steel, not showroom
        // alloy: darken + matter, pickup only (Digiboy rims keep
        // their Drive64/78 values).
        if (id === 'pickup') {
          mat.color.multiplyScalar(.62);
          mat.metalness = .35; mat.roughness = .5;
        }
        // Drive96: hub/rim is solid metal — same alpha/side law
        // as the tyre (no BLEND/MASK holes, no culled inner hub).
        mat.transparent = false; mat.alphaTest = 0;
        mat.opacity = 1; mat.depthWrite = true;
        mat.side = THREE.DoubleSide;
      } else if (kind === 'glass') {
        // prep() turned BLEND glass into alphaTest cutout: alpha .38 < .45
        // discarded every fragment (auto had no windshield). Restore real
        // glass: dark blue-grey, sharp sun glint, see-through, no depth write.
        const glassFix = darkCellFix(id, 'glass'); // Drive79 laneH
        if (glassFix !== null) {
          mat.map = null; mat.color.setHex(glassFix);
        } else if (id === 'pickup' || id === 'ttruck') {
          // Drive126: ttruck truckmat1 atlas map would paint the
          // pane; dusty blue-grey direct, as pickup. Player cab
          // clears to .07 in seated.ts ensureCabGlass.
          // Drive96 lane-tacoma: Tacoma glass base (.008,.013,
          // .018) x the 0x8fa5ad multiply = (.002,.005,.008) at
          // opacity .55 — parked/traffic cab is a black hole
          // merging with plastic/arch/tyre (player glass is
          // cleared separately in seated.ts). Set dusty
          // blue-grey directly, like the Drive79 sedan fix.
          mat.map = null; mat.color.setHex(0x46565c);
        } else mat.color.multiply(new THREE.Color(0x8fa5ad));
        mat.transparent = true;
        mat.opacity = id === 'pickup' ? .42
          : Math.min(.55, Math.max(.42, mat.opacity));
        mat.alphaTest = 0;
        mat.depthWrite = false;
        mat.side = THREE.DoubleSide;
        mat.metalness = .1;
        // Drive177: Tacoma glass .07 was sharper than its lamp
        // lens (hard sun streak over hollow cab); pickup only --
        // fleet glass keeps .07 (drive79LaneH sedan pin).
        mat.roughness = id === 'pickup' ? .16 : .07;
      } else if (kind === 'lamp') {
        // Dark by default (tail dim .18): state drives emissiveIntensity
        // via userData.lamps; colour kept as the emissive colour.
        const fin = lampFinish(mat.name); // Drive91 per-lamp finish
        mat.metalness = fin.metalness;
        mat.roughness = fin.roughness;
        const lc = lampColour(mat.name); // Drive72 lane04 grey-lens fix
        if (lc) { mat.color.setHex(lc.color); mat.emissive.setHex(lc.emissive); }
        else mat.emissive.copy(mat.color);
        mat.emissiveIntensity = /rear_lights/i.test(mat.name) ? .18 : 0;
      } else if (kind === 'lampLens') {
        // Drive79 laneI: Tacoma headlights_glass ships near-black
        // (.071 linear) at alpha .83; opacity .35 still veiled the
        // lens dark/different from every other lamp. Clear cover:
        // pale tint, .16 opacity — reflector + DRL read through it.
        mat.color.setHex(0x9fb4ba); // Drive97 smoked cover
        mat.metalness = .1;
        mat.roughness = .22; // Drive177: glossy veil over chrome slab -> matte cover
        mat.transparent = true;
        mat.opacity = .10;
        mat.alphaTest = 0;
        mat.depthWrite = false;
        mat.emissiveIntensity = 0;
      } else if (kind === 'seat' || kind === 'cloth') {
        // Drive63 lane15: same dead-map white hole as the tyres.
        // Cycle seat_leather / canvas_sack ship white base + map;
        // Digiboy seat ships .88/.84/.78 + map + vertex colours.
        // Finish-only treatment left a dead map (or a pale unmapped
        // base) as a white saddle/seat/canopy in the sun. Decoded
        // map or vertex colours keep their authored colour; dead
        // map drops to worn leather / dusty canvas.
        const seatFix = kind === 'seat'
          ? darkCellFix(id, 'seat') : null; // Drive79 laneH
        if (seatFix !== null) {
          mat.map = null; mat.color.setHex(seatFix);
          mat.userData.seatFallback = true;
        } else if (!mat.vertexColors
            && ((mat.map && !mapDecoded(mat.map))
              || (!mat.map
                && Math.min(mat.color.r, mat.color.g, mat.color.b) > .8))) {
          mat.map = null;
          mat.color.setHex(kind === 'seat' ? 0x5a4232 : 0x8a7a5c);
          mat.userData.seatFallback = true; // qa-hook: dead-map seat/cloth marker for census/QA
        }
        mat.metalness = 0;
        mat.roughness = kind === 'seat' ? .62 : .96; // worn leather sheen / dead matte canvas
      } else { // trim: chrome glints, iron/pipe is rough metal, bumper/misc
        // is mostly black plastic and painted metal in the atlases.
        const name = mat.name || '';
        if (/chrome/i.test(name)) {
          // Drive63 lane15: lift clamped <=1 and warm — the old
          // (1.18,1.18,1.22) blue lift could push pale chrome past
          // white in sun, against the rusty theme.
          mat.color.setRGB(Math.min(1, mat.color.r * 1.14),
            Math.min(1, mat.color.g * 1.10),
            Math.min(1, mat.color.b * 1.02));
          mat.metalness = .65; mat.roughness = .28;
        } else if (/pipe|iron|exhaust/i.test(name)) {
          mat.color.multiply(new THREE.Color(1.02, .96, .9)); // heat/dust tint
          mat.metalness = .45; mat.roughness = .45;
        } else if (name === 'trim') {
          // Drive59 Digiboy trim = interior plastic/cargo/chrome
          // folded into one dusty matte material in preprocess
          // (rough .85 authored): keep it, no metal sheen.
          // Drive78 lane11: its palette cell is near-black
          // (darkCellFix) — set dusty warm dark, map dropped,
          // so bumpers/arches/engine/fork separate from the
          // tyre/shadow black in every load state.
          const trimFix = darkCellFix(id, 'trim');
          if (trimFix !== null) {
            mat.map = null; mat.color.setHex(trimFix);
          }
          mat.metalness = 0; mat.roughness = Math.max(.8, mat.roughness);
        } else if (id === 'pickup' && /plastic|^dark$|mirror/i.test(name)) {
          // Drive96 lane-tacoma (Ratin Drive95): Tacoma plastic
          // (2,413 tris: arches/bumpers/bed/grille surround) +
          // dark (467 tris, base 0,0,0) matched no name rule and
          // fell into the shared-material paint fallback — clear-
          // coat paint at roughness .52/env .55, specular reset
          // to 1.0 (authored KHR specular 0/.22), merged into
          // the body soup. Glossy black arches merged with the
          // tyre; pure-black dark was a lightless hole. Mirrors
          // were NEVER_PAINT-untreated: base .35 grey-blue,
          // metal .7, env 1.0 = white slabs. Matte dusty trim
          // for all three (names exist only on pickup.glb in
          // the fleet census); clone keeps authored specular.
          mat.map = null;
          mat.color.setHex(/mirror/i.test(name) ? 0x6a6e70
            : /plastic/i.test(name) ? 0x453c33 : 0x2b251f); // Drive177: was near-black void merging with tyre/arch
          mat.metalness = /mirror/i.test(name) ? .3 : 0; // Drive177: mirror was bright slab beside matte trim
          mat.roughness = /mirror/i.test(name) ? .4
            : /plastic/i.test(name) ? .92 : .95;
        } else {
          mat.metalness = .22; mat.roughness = .55;
        }
      }
    }
    if (kind === 'lamp') {
      const n = mat.name.toLowerCase();
      if (/brake/.test(n)) lamps.brake = mat;
      else if (/reverse/.test(n)) lamps.reverse = mat;
      else if (/turnsignal|indicator/.test(n)) lamps.turn = mat;
      else if (/front/.test(n)) lamps.head2 = mat; // front_lights
      else if (/head/.test(n)) lamps.head = mat;   // headlights
      else if (/rear/.test(n)) lamps.tail = mat;
    }
    // Drive68 lane11 white-tyre rendering: the scene DOES have a
    // PMREM sky env (main.ts; the PAINT comment's "no envmap" is
    // stale), and the boot traverse that caps envMapIntensity at
    // .55 only sees meshes present at boot — every GLB vehicle
    // loads after it and kept the default 1.0. Dark rubber at
    // env 1.0 picks up a pale sky sheen at grazing angles (the
    // sidewall read Ratin called white tyres), rims/trim glint
    // past dusty steel, seat/cloth wash out. Cap per treatment
    // at clone time so every instance (player/traffic/parked,
    // fallback swap) carries it: rubber/seat/cloth matte .25-.3,
    // paint/rim/trim the boot cap .55, glass keeps .8 for the
    // windshield glint (opacity .2 player cab still reads clear).
    mat.envMapIntensity = kind === 'tyre' ? .25
      : kind === 'seat' || kind === 'cloth' ? .3
      // Drive96: Tacoma matte trim + glass env caps (above).
      : kind === 'trim' && id === 'pickup' && /plastic|^dark$/i.test(mat.name) ? .3
      : kind === 'trim' && id === 'pickup' && /mirror/i.test(mat.name) ? .35
      : kind === 'glass' && id === 'pickup' ? .4 // Drive177: was .5
      : kind === 'lampLens' ? .25 // Drive177: lens veil env cap (was .35)
      : kind === 'rim' && id === 'pickup' ? .4 // Drive177: rim env was default .55 (pale disc in black arch)
      : kind === 'glass' ? .8
      : kind === 'lamp' ? lampFinish(mat.name).env : .55;
    // Drive97 lane-bus: the cab_glass band crosses the door
    // sector; discard it there or the open leaf still has a
    // pane across the doorway. Paint/trim already discard via
    // rearWindowGlsl (now incl. BUS_DOOR_APERTURES). Glass on
    // every other gaadi is untouched. ensureCabGlass preserves
    // onBeforeCompile across its clone (seated.ts).
    if ((id === 'bus' || DOOR_APERTURES[id]) && kind === 'glass') {
      const winGlsl = rearWindowGlsl(id);
      mat.onBeforeCompile = sh => {
        sh.vertexShader = 'attribute vec3 aModelPos;\n'
          + 'varying vec3 vModelPos;\n'
          + sh.vertexShader.replace('#include <begin_vertex>',
            '#include <begin_vertex>\n vModelPos = aModelPos;');
        sh.fragmentShader = 'varying vec3 vModelPos;\n'
          + sh.fragmentShader.replace(
            '#include <clipping_planes_fragment>',
            '#include <clipping_planes_fragment>' + winGlsl);
      };
      mat.customProgramCacheKey = () => `drive126-door-glass-${id}`;
    }
    // Drive93: rear-window discard on the non-paint body kinds
    // too (lorry cab rear wall is body_paint AND trim prims;
    // paint alone would leave a trim veil over the aperture).
    // Glass/lamp/tyre/rim never sit in a window rect.
    if (kind === 'trim' || kind === 'cloth' || kind === 'seat') {
      const winGlsl = rearWindowGlsl(id);
      if (winGlsl) {
        mat.onBeforeCompile = sh => {
          sh.vertexShader = 'attribute vec3 aModelPos;\n'
            + 'varying vec3 vModelPos;\n'
            + sh.vertexShader.replace('#include <begin_vertex>',
              '#include <begin_vertex>\n vModelPos = aModelPos;');
          sh.fragmentShader = 'varying vec3 vModelPos;\n'
            + sh.fragmentShader.replace(
              '#include <clipping_planes_fragment>',
              '#include <clipping_planes_fragment>' + winGlsl);
        };
        mat.customProgramCacheKey = () =>
          `drive93-rear-window-${id}-${kind}`;
      }
    }
    // Drive94: bus/ptruck/rpickup/thar ship a single-sided atlas
    // (Material_0 doubleSided=false); through the rear window /
    // thar's open rear glass the interior walls were backface-
    // culled, so the cab read as a hollow shell around the hero
    // (see-through far wall). Body kinds render both faces on
    // window gaadis + thar; tyres/glass/lamps untouched. Fill
    // cost only, no new draws; shadow depth stays solid.
    if ((REAR_WINDOWS[id]?.length || DOOR_APERTURES[id]?.length)
        && (kind === 'paint' || kind === 'bed' || kind === 'trim'
          || kind === 'cloth' || kind === 'seat'))
      mat.side = THREE.DoubleSide;
    mat.userData.treatment = kind; // Drive69 lane07: merge/proxy anti-white caps read this
    clones.set(key, mat);
    return mat;
  };
  const untreatedClones = new Map<string, THREE.MeshStandardMaterial>();
  const untreatedClone = (src: THREE.MeshStandardMaterial) => {
    const hit = untreatedClones.get(src.uuid);
    if (hit) return hit;
    const mat = src.clone(); sharpen(mat.map);
    mat.envMapIntensity = Math.min(mat.envMapIntensity ?? 1, .55);
    if (mat.map && !mapDecoded(mat.map) && !mat.vertexColors
        && Math.min(mat.color.r, mat.color.g, mat.color.b) > .8) {
      mat.map = null; mat.color.setHex(0x8a7a5c);
    }
    untreatedClones.set(src.uuid, mat); return mat;
  };
  // Drive96 classification law: a wheel is identified by ANY
  // ancestor name, not mesh.name alone. GLTFLoader names multi-prim
  // children after the meshDef (cycle wheel prims ship as mesh_2 /
  // mesh_2_1 under wheel_F_mesh, so the old /wheel/ mesh-name test
  // classified cycle tyres as metallic 'iron' trim), and single-
  // prim children after the node (Mint wheel_FL). Ancestor walk
  // covers both. Within one wheel group, unnamed prims split by
  // radial extent: the full-diameter prim is tyre, a prim under
  // .92x that diameter is rim/hub (cycle tyre .60/.66 m vs
  // spokes .50/.56 m; willys wheelo vs whiln .68x). Named
  // tyre/rim materials always win over the geometry split.
  const wheelAncestor = (o: THREE.Object3D): THREE.Object3D | null => {
    for (let a: THREE.Object3D | null = o; a && a !== model;
        a = a.parent)
      if (/wheel/i.test(a.name)
          && !/flap|fender|mudguard/i.test(a.name)) return a;
    return null;
  };
  const geoKind = new Map<string, 'tyre' | 'rim'>();
  {
    const groups = new Map<string, THREE.Mesh[]>();
    model.traverse(o => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const anc = wheelAncestor(m);
      if (!anc) return;
      const list = groups.get(anc.uuid) ?? [];
      list.push(m); groups.set(anc.uuid, list);
    });
    const radial = (m: THREE.Mesh) => {
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      const sz = new THREE.Vector3();
      m.geometry.boundingBox!.getSize(sz);
      const ws = new THREE.Vector3();
      m.getWorldScale(ws);
      return Math.max(sz.x * Math.abs(ws.x), sz.y * Math.abs(ws.y),
        sz.z * Math.abs(ws.z));
    };
    for (const list of groups.values()) {
      if (list.length < 2) continue;
      const maxR = Math.max(...list.map(radial));
      if (!(maxR > 0)) continue;
      for (const m of list)
        geoKind.set(m.uuid, radial(m) < .92 * maxR ? 'rim' : 'tyre');
    }
  }
  model.traverse(o => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const isWheelMesh = !!wheelAncestor(mesh);
    const classify = (mat: THREE.Material): Treatment | null => {
      const name = mat.name || '';
      // Drive125 B1 willys: basemat body paint (scoped), spare
      // whiln rim / wheelo tyre law, never paint.
      if (id === 'willys' && name === 'basemat') return 'paint';
      if (id === 'willys' && name === 'whiln') return 'rim';
      if (id === 'willys' && name === 'wheelo') return 'tyre';
      if (LAMP_LENS.test(name)) return 'lampLens';
      if (GLASS_NAME.test(name)) return 'glass';
      if (LAMP_NAME.test(name)) return 'lamp';
      // Drive63 lane15: seat/cloth BEFORE never-paint — cycle
      // canvas_sack/pine_crate matched NEVER_PAINT (sack|crate)
      // and bypassed treatment entirely: white base + dead map =
      // white sack/crate. Seat/cloth treatment is finish +
      // dead-map fallback only, never a repaint.
      if (SEAT_NAME.test(name)) return 'seat'; // before wheel: daak_wheelSitM is a seat
      if (CLOTH_NAME.test(name)) return 'cloth';
      // Drive78 lane11: 'trim' contains 'rim' — exact trim first.
      if (/^trim$/i.test(name)) return 'trim';
      // Drive96: rim/tyre identity BEFORE never-paint — a wheel
      // prim must never bypass rubber law because its atlas
      // material name happens to contain mirror/interior/etc.
      // whiln = willys inner wheel (rim, .68x diameter, olive
      // solid texel); wheelo = outer (tyre) via TYRE_NAME. Named
      // identity also covers the willys spare wheel prims under
      // 'body', which shared-atlas paint used to clearcoat.
      if (/rim|hub|whiln/i.test(name)) return 'rim';
      if (TYRE_NAME.test(name)) return 'tyre';
      if (/wheel/i.test(name) && !/flap|fender|mudguard/i.test(name))
        return geoKind.get(mesh.uuid) ?? 'tyre';
      if (isWheelMesh) // atlas material on a wheel (ancestor law)
        return geoKind.get(mesh.uuid) ?? 'tyre';
      // Drive125 truckpaint: truckmat0/3/4 paint, 1 glass, 2 null.
      if (id === 'ttruck' && /^truckmat[034]$/i.test(name)) return 'paint';
      if (id === 'ttruck' && /^truckmat1$/i.test(name)) return 'glass';
      if (id === 'ttruck' && /^truckmat2$/i.test(name)) return null;
      // Drive96 lane-tacoma: plastic/dark/mirrors are trim, not
      // paint and not untreated (see trim branch). Before
      // NEVER_PAINT (mirror) and the shared-atlas paint
      // fallback below (plastic/dark each span 2 meshes).
      if (id === 'pickup' && /plastic|^dark$|mirror/i.test(name)) return 'trim';
      if (NEVER_PAINT.test(name)) return null;
      if (TRIM.test(name)) return 'trim';
      if (/bed/i.test(name)) return 'bed';
      if (PAINT_NAME.test(name)) return 'paint';
      // Unnamed/atlas material shared with the wheels (scooter, truck
      // rusty): on a non-wheel mesh it is the bodywork, so paint it.
      if ((meshCount.get(mat.uuid) ?? 0) > 1) return 'paint';
      return null;
    };
    // Glass must not cast a solid shadow (prep() turned shadows on for all).
    // Wave3 perf: lamps/mirrors likewise — a pickup was paying 7 extra
    // shadow-pass draws (6 lamp prims + mirrors, ~1k tris) for shadows
    // nobody can see. They are also distance-detail (see vehicleMesh):
    // hidden beyond 70 m, where a 10 cm lamp is sub-pixel in fog anyway.
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const detailName = /glass|lamp|light|mirror|rim_color|turnsignal|indicator/i; // Drive59 w10: Digiboy turnsignal prim
    if (detailName.test(mesh.name) || mats.some(m => detailName.test(m.name || ''))) {
      mesh.castShadow = false;
      detail.push(mesh);
    } else if (isVehicleFarDetail(mesh.name)
        || mats.some(m => isVehicleFarDetail(m.name || ''))) {
      // Drive59 w10: interior/hub prims cast no shadow (it lands
      // inside body/tyre shadow) and hide past VEHICLE_FAR_CULL_M.
      // Digiboy sedan/lorry: seat+column+4 rims = 6 draws saved
      // far, 6 shadow draws saved at every distance.
      mesh.castShadow = false;
      farDetail.push(mesh);
    }
    if (Array.isArray(mesh.material)) {
      mesh.material = mesh.material.map(mat => {
        const kind = (mat as THREE.MeshStandardMaterial).isMeshStandardMaterial ? classify(mat) : null;
        return kind ? treated(mat, kind, mesh.name)
          : untreatedClone(mat as THREE.MeshStandardMaterial);
      });
    } else if ((mesh.material as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
      const kind = classify(mesh.material);
      mesh.material = kind ? treated(mesh.material, kind, mesh.name)
        : untreatedClone(mesh.material as THREE.MeshStandardMaterial);
    }
  });
  // Drive91: bake aPaintDust per paint/bed vertex in model-root
  // space. Geometry cloned first (cached GLTF never mutated).
  // Drive93: same pass bakes aModelPos (model-root xyz) on
  // REAR_WINDOWS gaadis for paint/trim/cloth/seat prims, the
  // rear-window discard varying. Missing attribute reads 0 in
  // WebGL; (0,0,0) is inside no rect (all y0 >= 1.18), so far
  // proxies/merges that drop it fail solid, never holed.
  {
    model.updateMatrixWorld(true);
    const invRoot = new THREE.Matrix4().copy(model.matrixWorld).invert();
    const m4 = new THREE.Matrix4(), v3 = new THREE.Vector3();
    const winGaadi = !!REAR_WINDOWS[id]?.length
      || !!DOOR_APERTURES[id]?.length; // Drive126 apertures need it
    model.traverse(o => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      // Drive94: array-material prims were skipped, so a grouped
      // body prim kept no aModelPos and its window failed solid.
      const trs = (Array.isArray(mesh.material)
        ? mesh.material : [mesh.material])
        .map(m => (m as THREE.Material).userData.treatment);
      const dustKind = trs.some(t => t === 'paint' || t === 'bed');
      const winKind = winGaadi && trs.some(t => t === 'paint'
        || t === 'bed' || t === 'trim' || t === 'cloth'
        || t === 'seat'
        // Drive97: bus glass prim needs aModelPos for the
        // door-aperture discard (missing attr reads 0 = solid).
        || ((id === 'bus' || DOOR_APERTURES[id]) && t === 'glass'));
      if (!dustKind && !winKind) return;
      mesh.geometry = mesh.geometry.clone();
      const pos = mesh.geometry.getAttribute('position');
      const dust = new Float32Array(pos.count * 2);
      const mpos = winKind ? new Float32Array(pos.count * 3) : null;
      m4.multiplyMatrices(invRoot, mesh.matrixWorld);
      for (let i = 0; i < pos.count; i++) {
        v3.fromBufferAttribute(pos, i).applyMatrix4(m4);
        const [d, f] = paintDustMix(v3.y);
        dust[i * 2] = d; dust[i * 2 + 1] = f;
        if (mpos) mpos.set([v3.x, v3.y, v3.z], i * 3);
      }
      if (dustKind) mesh.geometry.setAttribute('aPaintDust',
        new THREE.BufferAttribute(dust, 2));
      if (mpos) mesh.geometry.setAttribute('aModelPos',
        new THREE.BufferAttribute(mpos, 3));
    });
  }
  // Drive30 w02: modelled lamp prims merge into ONE draw. A pickup paid
  // 6 main draws (brake/rear/reverse/turn/head/front) for ~840 tris of
  // lenses; now diffuse colour bakes to vertex colour, emissive colour
  // + channel ride attributes, and per-channel intensity is a uniform
  // array. The lamps record main.ts drives keeps its exact shape:
  // each entry is a proxy whose emissiveIntensity reads/writes its
  // uniform slot (driveLamps only ever sets emissiveIntensity).
  // headlights_glass (transparent lens) stays its own detail prim.
  {
    const channels = ['brake', 'tail', 'reverse', 'turnL', 'turnR', 'head', 'head2']; // Drive79 laneI turn split L/R
    const byMat = new Map<THREE.Material, number>();
    channels.forEach((ch, i) => { if (lamps[ch]) byMat.set(lamps[ch], i); });
    // turn material feeds BOTH turn channels (per-vertex side below)
    if (lamps.turn) byMat.set(lamps.turn, 3);
    const lampMeshes: THREE.Mesh[] = [];
    model.traverse(o => {
      const m = o as THREE.Mesh;
      if (m.isMesh && !Array.isArray(m.material) && byMat.has(m.material))
        lampMeshes.push(m);
    });
    // Drive79 laneI: merge the main-parent lamp prims; a lamp prim
    // under another parent (Tacoma door_driver_indicator under
    // door_hinge) used to veto the WHOLE merge (every-parent check),
    // leaving 7 unmerged draws and both-side indicator blink. It
    // now stays its own prim on a cloned material (turnDoor) so it
    // still rides the opening door and still blinks.
    // Drive94 lane-perf: main parent = the parent holding the MOST
    // lamp prims, not lampMeshes[0]'s. On the Tacoma the door
    // indicator traverses FIRST, so first-parent made the 6 body
    // lamps the "strays", mergeMeshes held 1 prim, and the merge
    // never fired (pickup near 22 draws, 12 of them detail lamps;
    // tools/perf-vehicles.mjs). Majority parent merges the 6 body
    // lamps into 1 and leaves the door indicator stray, as D79
    // intended: pickup near 22 -> 17, same tris, same channels.
    const parentCount = new Map<THREE.Object3D, number>();
    for (const m of lampMeshes) if (m.parent)
      parentCount.set(m.parent, (parentCount.get(m.parent) ?? 0) + 1);
    const mainParent = [...parentCount.entries()]
      .sort((a, b) => b[1] - a[1])[0]?.[0];
    const mergeMeshes = lampMeshes.filter(m => m.parent === mainParent);
    const strayMeshes = lampMeshes.filter(m => m.parent !== mainParent);
    if (mergeMeshes.length > 1) {
      const uniforms = { value: new Array(7).fill(0) as number[] }; // Drive189: Float32Array rounded proxy 0.7->0.699999988 (drive177Tacoma T2 exact pin)
      channels.forEach((ch, i) => {
        if (lamps[ch]) uniforms.value[i] = lamps[ch].emissiveIntensity; });
      const parts = mergeMeshes.map(m => {
        m.updateMatrix();
        const src = m.geometry.index ? m.geometry.toNonIndexed()
          : m.geometry.clone();
        const mat = m.material as THREE.MeshStandardMaterial;
        const n = src.getAttribute('position').count;
        const col = new Float32Array(n * 3), emi = new Float32Array(n * 3);
        const chan = new Float32Array(n).fill(byMat.get(mat)!);
        const fin = new Float32Array(n * 3); // Drive97: +env (was lost in merge)
        for (let i = 0; i < n; i++) {
          fin[i * 3] = mat.roughness; fin[i * 3 + 1] = mat.metalness;
          fin[i * 3 + 2] = mat.envMapIntensity;
        }
        // Drive79 laneI: indicator prim spans both sides; tag each
        // vertex by side. GLB local +X lands on game -X (rotY PI
        // wrap) = driver/left, so local x>0 is turnL (channel 3),
        // x<0 turnR (4). Centre verts (bike stack) go left; the
        // shared-material fallback in main.ts covers unmerged.
        if (mat === lamps.turn) {
          const pos = src.getAttribute('position');
          for (let i = 0; i < n; i++)
            chan[i] = pos.getX(i) >= 0 ? 3 : 4;
        }
        for (let i = 0; i < n; i++) {
          col.set([mat.color.r, mat.color.g, mat.color.b], i * 3);
          emi.set([mat.emissive.r, mat.emissive.g, mat.emissive.b], i * 3);
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', src.getAttribute('position'));
        g.setAttribute('normal', src.getAttribute('normal'));
        g.setAttribute('color', new THREE.BufferAttribute(col, 3));
        g.setAttribute('aLampEmissive', new THREE.BufferAttribute(emi, 3));
        g.setAttribute('aLampChannel', new THREE.BufferAttribute(chan, 1));
        g.setAttribute('aLampFinish', new THREE.BufferAttribute(fin, 3));
        return g.applyMatrix4(m.matrix);
      });
      const merged = mergeGeometries(parts, false);
      if (merged) {
        const mat = new THREE.MeshStandardMaterial({
          vertexColors: true, roughness: .22, metalness: .1,
          envMapIntensity: .45 }); // Drive91: was env 1.0 sky sheen
        mat.onBeforeCompile = shader => {
          shader.uniforms.uLampI = uniforms;
          shader.vertexShader = shader.vertexShader
            .replace('#include <common>', `#include <common>
              attribute vec3 aLampEmissive; attribute float aLampChannel;
              attribute vec3 aLampFinish;
              varying vec3 vLampEmissive; varying float vLampChannel;
              varying vec3 vLampFinish;`)
            .replace('#include <begin_vertex>', `#include <begin_vertex>
              vLampEmissive = aLampEmissive; vLampChannel = aLampChannel;
              vLampFinish = aLampFinish;`);
          shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', `#include <common>
              uniform float uLampI[7];
              varying vec3 vLampEmissive; varying float vLampChannel;
              varying vec3 vLampFinish;`)
            // Drive97: per-channel env (housing .25 / projector
            // .7) was dropped by the merge (one env .45 for all).
            // Macro after the uniform declaration: getIBL* then
            // reads the varying, not the uniform.
            .replace('#include <envmap_common_pars_fragment>',
              '#include <envmap_common_pars_fragment>\n'
              + '#define envMapIntensity vLampFinish.z')
            .replace('#include <roughnessmap_fragment>',
              `#include <roughnessmap_fragment>
              roughnessFactor = vLampFinish.x;`)
            .replace('#include <metalnessmap_fragment>',
              `#include <metalnessmap_fragment>
              metalnessFactor = vLampFinish.y;`)
            .replace('#include <emissivemap_fragment>',
              `#include <emissivemap_fragment>
              float lampI = vLampChannel < .5 ? uLampI[0]
                : vLampChannel < 1.5 ? uLampI[1]
                : vLampChannel < 2.5 ? uLampI[2]
                : vLampChannel < 3.5 ? uLampI[3]
                : vLampChannel < 4.5 ? uLampI[4]
                : vLampChannel < 5.5 ? uLampI[5] : uLampI[6];
              totalEmissiveRadiance += vLampEmissive * lampI;`);
        };
        mat.customProgramCacheKey = () => 'drive97-modelled-lamps-finish-env';
        const mesh = new THREE.Mesh(merged, mat);
        mesh.name = 'pickup_lamps-merged';
        mesh.castShadow = false; mesh.receiveShadow = true;
        mergeMeshes[0].parent!.add(mesh);
        for (const m of mergeMeshes) {
          m.parent!.remove(m);
          const di = detail.indexOf(m); if (di >= 0) detail.splice(di, 1);
        }
        detail.push(mesh); // still distance-detail beyond 70 m
        channels.forEach((ch, i) => {
          if (ch === 'turnL' || ch === 'turnR') return; // below
          if (!lamps[ch]) return;
          lamps[ch] = {
            get emissiveIntensity() { return uniforms.value[i]; },
            set emissiveIntensity(v: number) { uniforms.value[i] = v; },
          } as unknown as THREE.MeshStandardMaterial;
        });
        if (lamps.turn) {
          const proxy = (i: number) => ({
            get emissiveIntensity() { return uniforms.value[i]; },
            set emissiveIntensity(v: number) { uniforms.value[i] = v; },
          }) as unknown as THREE.MeshStandardMaterial;
          lamps.turnL = proxy(3); lamps.turnR = proxy(4);
          delete lamps.turn;
          for (const m of strayMeshes) {
            const c = (m.material as THREE.MeshStandardMaterial).clone();
            c.emissiveIntensity = 0; m.material = c;
            lamps.turnDoor = c;
          }
        }
      }
    }
  }
  model.userData.detailMeshes = detail;
  model.userData.farDetailMeshes = farDetail; // Drive59 w10
  return lamps;
}

// Wave3 perf + Drive30 w02: merge sibling meshes under one parent so a
// vehicle pays one draw per finish band, not one per GLB prim. Same
// parent only, so spin/steer nodes keep their exact transforms.
// Eligible: opaque, untextured standard/physical prims (material colour
// bakes into vertex colours exactly; textured atlas prims — tractor,
// scooter/auto/truck bodies — keep their own draws, as do lamp-state,
// glass and mirror prims, whose material state is driven per frame or
// distance-culled as detail). Finish bands keep matte plastic/dark trim
// from inheriting paint clearcoat and vice versa: glossy (roughness
// <.68: paint, frame, iron, rims) vs matte (dark, plastic). Within a
// band roughness/metalness/clearcoat are tri-weighted averages of the
// merged prims, so no prim's finish moves by more than the band width.
// Pickup: 24 prims -> body + dark/plastic + glass + mirrors + 6 lamp
// prims + 4x(rim merged + tyre) = 18 draws, shadow 11 -> 9 (rim_color
// was detail/no-cast; merged rim casts, +191 tris/wheel in shadow).
// Cycle: body 6 -> 4, steer 4 -> 2, wheels already merged. A failed
// merge leaves the model untouched.
export function mergeSameMaterial(model: THREE.Object3D) { // exported Drive69 lane07 (env-cap test)
  const groups = new Map<string, THREE.Mesh[]>();
  model.traverse(o => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || (m as THREE.SkinnedMesh).isSkinnedMesh || !m.parent) return;
    if (Array.isArray(m.material) || m.material.transparent) return;
    const mat = m.material as THREE.MeshStandardMaterial;
    if (!mat.isMeshStandardMaterial) return;
    if (mat.map || mat.emissiveMap || mat.normalMap || mat.roughnessMap
      || mat.metalnessMap || mat.aoMap || mat.bumpMap || mat.alphaMap) return;
    if (mat.emissiveIntensity > 0
      && (mat.emissive.r + mat.emissive.g + mat.emissive.b) > 0) return;
    if (/lamp|light|glass|mirror/i.test(m.name + (mat.name || ''))) return;
    const band = mat.roughness < .68 ? 'gloss' : 'matte';
    const key = m.parent.uuid + ':' + band + ':' + mat.side
      + ':' + mat.alphaTest + ':' + (mat.flatShading ? 1 : 0);
    const list = groups.get(key) ?? [];
    list.push(m); groups.set(key, list);
  });
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const tris = (m: THREE.Mesh) =>
      (m.geometry.index ? m.geometry.index.count
        : m.geometry.attributes.position.count) / 3;
    const parts = list.map(m => {
      m.updateMatrix();
      const src = m.geometry.index ? m.geometry.toNonIndexed()
        : m.geometry.clone();
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', src.getAttribute('position'));
      if (src.getAttribute('normal')) g.setAttribute('normal', src.getAttribute('normal'));
      const n = src.getAttribute('position').count;
      const col = new Float32Array(n * 3);
      const c = (m.material as THREE.MeshStandardMaterial).color;
      const old = src.getAttribute('color');
      for (let i = 0; i < n; i++) {
        col[i * 3] = c.r * (old ? old.getX(i) : 1);
        col[i * 3 + 1] = c.g * (old ? old.getY(i) : 1);
        col[i * 3 + 2] = c.b * (old ? old.getZ(i) : 1);
      }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      // Drive91: carry paint dust (zeros for non-paint prims).
      const oldDust = src.getAttribute('aPaintDust');
      const dust = new Float32Array(n * 2);
      if (oldDust) for (let i = 0; i < n; i++) {
        dust[i * 2] = oldDust.getX(i); dust[i * 2 + 1] = oldDust.getY(i);
      }
      g.setAttribute('aPaintDust', new THREE.BufferAttribute(dust, 2));
      // Drive93: carry model-root pos for the rear-window
      // discard (zeros = inside no rect, fails solid).
      const oldMpos = src.getAttribute('aModelPos');
      const mpos = new Float32Array(n * 3);
      if (oldMpos) for (let i = 0; i < n; i++) {
        mpos[i * 3] = oldMpos.getX(i); mpos[i * 3 + 1] = oldMpos.getY(i);
        mpos[i * 3 + 2] = oldMpos.getZ(i);
      }
      g.setAttribute('aModelPos', new THREE.BufferAttribute(mpos, 3));
      return g.applyMatrix4(m.matrix);
    });
    if (!parts.every(g => g.getAttribute('normal'))) continue;
    const merged = mergeGeometries(parts, false);
    if (!merged) continue;
    const total = list.reduce((sum, m) => sum + tris(m), 0) || 1;
    const wavg = (f: (m: THREE.MeshStandardMaterial) => number) =>
      list.reduce((sum, m) => sum + f(m.material as THREE.MeshStandardMaterial)
        * tris(m), 0) / total;
    // Drive94: base was simply the biggest prim — a tyre/trim
    // base merged with paint dropped the dust + rear-window
    // discard shader for the whole soup (window failed solid
    // after merge). Prefer the biggest shader-bearing prim;
    // aPaintDust/aModelPos are carried per-vertex above (zeros
    // outside paint/window prims), so the shader is safe on all.
    const sorted = [...list].sort((a, b) => tris(b) - tris(a));
    // (tyre mats carry their own hook; key on the window/dust
    // cache key so the discard shader is the one preserved)
    const base = (sorted.find(m => /rear-window|paint-dust/.test(
      (m.material as THREE.MeshStandardMaterial)
        .customProgramCacheKey?.() ?? ''))
      ?? sorted[0]).material as THREE.MeshStandardMaterial;
    const mat = base.clone();
    // Drive91: Material.clone() drops shader hooks; without this
    // merged paint silently lost its dust shader.
    mat.onBeforeCompile = base.onBeforeCompile;
    mat.customProgramCacheKey = base.customProgramCacheKey;
    mat.color.setRGB(1, 1, 1); mat.vertexColors = true;
    mat.roughness = wavg(m => m.roughness);
    mat.metalness = wavg(m => m.metalness);
    // Drive69 lane07 white-tyre rendering: the merged material
    // cloned the BIGGEST prim, so a tyre merged with trim/paint
    // inherited its envMapIntensity (.55) and a metalness average
    // — the Drive68 per-treatment env cap (.25 rubber) was lost
    // in the merge and the sidewall sheen came back. Env is the
    // group MINIMUM (a merge can only get matter, never paler);
    // any tyre in the group makes the merged finish dielectric.
    mat.envMapIntensity = Math.min(...list.map(m =>
      (m.material as THREE.MeshStandardMaterial).envMapIntensity));
    if (list.some(m => (m.material as THREE.MeshStandardMaterial)
        .userData.treatment === 'tyre')) {
      mat.metalness = 0;
      // Drive96: merged soup containing tyre keeps rubber law —
      // solid, opaque, both faces (base prim may be FrontSide trim).
      mat.side = THREE.DoubleSide; mat.alphaTest = 0;
      mat.transparent = false; mat.opacity = 1; mat.depthWrite = true;
    }
    const phys = mat as THREE.MeshPhysicalMaterial;
    if (phys.isMeshPhysicalMaterial)
      phys.clearcoat = wavg(m => (m as THREE.MeshPhysicalMaterial).clearcoat ?? 0);
    const mesh = new THREE.Mesh(merged, mat);
    mesh.name = list[0].name + '-merged';
    mesh.castShadow = list.some(m => m.castShadow);
    mesh.receiveShadow = list.some(m => m.receiveShadow);
    list[0].parent!.add(mesh);
    for (const m of list) m.parent!.remove(m);
  }
}

/** Drive86 lane-truck: Tacoma GLB is uniformly ~9% undersize
 *  (measured 4.66L x 1.94W mirrors x 1.65H, wb 2.90, track 1.46,
 *  tyreR .364 vs real ~5.28 x 2.16 x 1.80, wb 3.24+, track ~1.60,
 *  tyreR ~.40). Roof sat 3cm over the 1.62m hero and BELOW the
 *  1.80m house door; rusty pickup (1.95H) towered over it -- the
 *  "only slightly realistic + small" read. x1.09 about the ground
 *  origin: 5.08L x 2.11W x 1.80H, wb 3.16, track 1.59, tyreR .397,
 *  headlamp y 1.04, wheel contact stays grounded (centre .361 and
 *  radius .363 both scale). COORDINATE NUMBERS for sibling lanes
 *  (must land together, see lane REPORT): SPECS.pickup wb 3.16
 *  track 1.59 wheelR .397 axleF 1.652 axleR -1.505; SEAT.pickup
 *  every coord x1.09; FOOTPRINT.pickup half 1.53 r 1.04. */
export const VEHICLE_VISUAL_SCALE: Record<string, number> = {
  pickup: 1.09,
};
/** Drive96 wheel-ground audit (GLB wheel bbox minY, shipped GLBs,
 *  visual scale applied): per-corner [FL,FR,RL,RR] world-metre
 *  offset added to the wheel wrap so the tyre contact patch sits
 *  on y=0 at rest. Authored GLBs float/clip by up to 20mm
 *  (ttruck rear +20, willys +13 all corners, bus +4..7 while its
 *  body skirt clips -14, tractor FL +10); the model origin is
 *  NOT corrected, so seat/grip sockets and arch gaps stay as
 *  authored and only the patch moves. Centre wheels read their
 *  axle's left slot (auto F=FL, cycle/scooter/bike R=RL).
 *  Gated by drive96Wheels.test.ts against the real GLB bboxes. */
export const WHEEL_GROUND_Y: Record<string, [number, number, number, number]> = {
  pickup: [.003, .003, .003, .003],
  tractor: [-.010, 0, -.002, .001],
  truck: [0, -.006, -.005, -.006],
  bus: [-.004, -.004, -.007, -.004],
  ptruck: [-.005, -.001, .001, 0],
  thar: [0, 0, -.002, -.004],
  rpickup: [-.001, .001, .004, .004],
  willys: [-.013, -.013, -.013, -.013],
  ttruck: [-.006, -.006, -.020, -.020],
};
const VEHICLE_URL: Record<string, string> = {
  pickup: 'assets/pickup.glb', tractor: 'assets/tractor.glb',
  cycle: 'assets/cycle.glb', scooter: 'assets/scooter.glb',
  auto: 'assets/auto.glb', truck: 'assets/truck.glb',
  sedan: 'assets/sedan.glb', lorry: 'assets/lorry.glb',
  bike: 'assets/bike.glb', // Drive59 Digiboy (preprocessed parts GLBs)
  bus: 'assets/bus.glb', thar: 'assets/thar.glb', // Drive79 Mint CC0 kept-assets
  ptruck: 'assets/ptruck.glb', rpickup: 'assets/rpickup.glb',
  willys: 'assets/willys.glb', ttruck: 'assets/ttruck.glb', // Drive95 Sketchfab CC BY keeps
};

/** Preload all nine vehicle GLBs at startup (drive3) so switching with
 *  1-9 never shows a fallback body. Failures are swallowed here — the
 *  vehicleMesh for that id retries via loadGLTF and surfaces the error
 *  in the HUD if it still fails. */
export function preloadVehicles(): Promise<void> {
  return Promise.all(Object.values(VEHICLE_URL)
    .map(u => loadGLTF(u).catch(() => undefined))).then(() => undefined);
}

// Drive3: the hour12 pickupRearGeo dressing is REMOVED — its coordinates
// were measured off the old Muteki tailgate and would float on the
// Tacoma, which has modelled tail-lights/plate/bumper of its own.

// Fallback dimensions per vehicle (drive3): the placeholder shown while
// the GLB loads — and kept if it fails — must NEVER read as a tyreless
// box (Ratin, Gate0 drive2). Every fallback gets grounded cylinder
// wheels with dark tyre + light hub, body bottom ~0.35m, roughly the
// real vehicle's footprint. Forward = +Z, axles in game space.
interface FallbackSpec {
  w: number; len: number; bodyH: number; cabH: number; cabLen: number;
  cabZ: number; rF: number; rR: number; track: number; wheelW: number;
  axleF: number; axleR: number; layout: 'four' | 'two' | 'auto';
}
const FALLBACK: Record<string, FallbackSpec> = {
  // Drive86: fallback matches the x1.09-scaled GLB (was 4.2m toy
  // that shrank further on load failure), cab top 1.78 ~ roof 1.80.
  pickup:  { w: 1.86, len: 5.08, bodyH: .68, cabH: .68, cabLen: 1.85, cabZ: .38,
             rF: .397, rR: .397, track: 1.59, wheelW: .28, axleF: 1.65, axleR: -1.51, layout: 'four' },
  cycle:   { w: .18, len: 1.7, bodyH: .45, cabH: 0, cabLen: 0, cabZ: 0,
             rF: .298, rR: .332, track: 0, wheelW: .09, axleF: .6, axleR: -.6, layout: 'two' },
  // Drive43 w03: tractor/scooter are open vehicles — cabH 0, no
  // glass box around the seated hero (was .8/.35 solid box).
  tractor: { w: 1.45, len: 3.2, bodyH: .7, cabH: 0, cabLen: 0, cabZ: -.5,
             rF: .546, rR: .827, track: 1.43, wheelW: .3, axleF: 1.2, axleR: -.98, layout: 'four' },
  // Drive63 lane15: open-vehicle fallback body top (.42+bodyH)
  // == SEAT seat.y, as cycle already was (.87) — scooter top was
  // .97 vs seat .87 and bike .97 vs .81, burying the seated
  // hero's butt 10/16cm inside the fallback box until GLB load
  // (forever on load failure). Drive64 lane10: bike seat .785
  // (measured slope) -> bodyH .365, top stays == seat.
  scooter: { w: .4, len: 1.8, bodyH: .45, cabH: 0, cabLen: 0, cabZ: -.2,
             rF: .23, rR: .23, track: 0, wheelW: .13, axleF: .67, axleR: -.67, layout: 'two' },
  auto:    { w: 1.28, len: 2.47, bodyH: .55, cabH: .85, cabLen: 1.9, cabZ: -.15, // Drive96 cab front z.80 = GLB windshield base (grip z.595 was inside old .60 pane)
             rF: .238, rR: .234, track: .875, wheelW: .29, axleF: 1.013, axleR: -.668, layout: 'auto' }, // Drive96 shipped tuk-tuk GLB tyre dims
  truck:   { w: 1.75, len: 5.2, bodyH: .9, cabH: .9, cabLen: 1.6, cabZ: 1.7,
             rF: .36, rR: .36, track: 1.69, wheelW: .26, axleF: 1.47, axleR: -1.13, layout: 'four' },
  sedan:   { w: 1.72, len: 4.07, bodyH: .55, cabH: .55, cabLen: 1.9, cabZ: -.15,
             rF: .31, rR: .31, track: 1.53, wheelW: .20, axleF: 1.25, axleR: -1.20, layout: 'four' },
  lorry:   { w: 1.70, len: 3.87, bodyH: .80, cabH: .80, cabLen: 1.35, cabZ: 1.15,
             rF: .268, rR: .268, track: 1.22, wheelW: .20, axleF: 1.25, axleR: -.85, layout: 'four' },
  bike:    { w: .42, len: 1.94, bodyH: .365, cabH: 0, cabLen: 0, cabZ: -.1,
             rF: .309, rR: .309, track: 0, wheelW: .11, axleF: .618, axleR: -.618, layout: 'two' },
  bus:     { w: 2.5, len: 9.11, bodyH: 1.9, cabH: .9, cabLen: 8.6, cabZ: 0,
             rF: .495, rR: .495, track: 2.06, wheelW: .25, axleF: 2.883, axleR: -2.487, layout: 'four' },
  ptruck:  { w: 2.44, len: 7.32, bodyH: 1.6, cabH: 1.2, cabLen: 2.0, cabZ: 2.5,
             rF: .495, rR: .495, track: 1.72, wheelW: .47, axleF: 2.09, axleR: -1.92, layout: 'four' },
  thar:    { w: 1.91, len: 3.87, bodyH: .75, cabH: .85, cabLen: 1.9, cabZ: -.1,
             rF: .44, rR: .44, track: 1.54, wheelW: .35, axleF: 1.22, axleR: -1.06, layout: 'four' },
  rpickup: { w: 2.04, len: 4.68, bodyH: .70, cabH: .80, cabLen: 1.8, cabZ: .35,
             rF: .36, rR: .36, track: 1.55, wheelW: .28, axleF: 1.49, axleR: -1.25, layout: 'four' },
  willys:  { w: 1.78, len: 3.50, bodyH: .55, cabH: 0, cabLen: 0, cabZ: 0,
             rF: .425, rR: .425, track: 1.30, wheelW: .22, axleF: 1.02, axleR: -1.01, layout: 'four' },
  ttruck:  { w: 2.53, len: 8.93, bodyH: 1.9, cabH: 1.1, cabLen: 1.9, cabZ: 3.1,
             rF: .468, rR: .468, track: 1.95, wheelW: .30, axleF: 2.72, axleR: -2.08, layout: 'four' },
};
const FALLBACK_DEFAULT: FallbackSpec = FALLBACK.pickup;
const fallbackTyreMat = new THREE.MeshStandardMaterial({ color: 0x2e2a26, roughness: .9, metalness: 0, envMapIntensity: .25 }); // B33 tyre metalness 0; Drive68 env sheen cap
// Drive63 lane15: hub = the GLB rim lerp target (dusty steel),
// not pale 0x9a9284 — fallback wheels read white-hubbed in sun.
const fallbackHubMat = new THREE.MeshStandardMaterial({ color: 0x7a7268, roughness: .5, metalness: .45, envMapIntensity: .55 });
const fallbackGlassMat = new THREE.MeshStandardMaterial({ color: 0x2c3a40, roughness: .12, metalness: .1,
  transparent: true, opacity: .35, depthWrite: false, envMapIntensity: .8 }); // Drive42 w15 translucent; Drive43 w03 depthWrite off (parked/traffic too, was solid-depth see-through box)
fallbackGlassMat.name = 'glass'; // seated.ts ensureCabGlass clears it to .20 on the player gaadi (was unnamed+opaque: seated hero invisible inside the fallback cab box until GLB load, forever on loadError)

export function fallbackVehicle(id: string, variant = 0) { // exported for seated.test geometry gate (Drive43 w03)
  const f = FALLBACK[id] ?? FALLBACK_DEFAULT;
  const spec = PAINT[id] ?? PAINT_DEFAULT;
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(f.w, f.bodyH, f.len),
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(spec.fallback).multiply(new THREE.Color(...paintVariantMul(id, variant))),
      roughness: spec.roughness, metalness: spec.metalness,
      clearcoat: spec.clearcoat, clearcoatRoughness: spec.clearcoatRoughness,
    }));
  body.position.y = .42 + f.bodyH / 2; // body bottom ~0.42m: wheel tops + hubs show below it
  body.castShadow = true; g.add(body);
  if (id === 'tractor') {
    // Drive64 lane10: open vehicle, hero visible — fallback body
    // top 1.12 left the seated butt floating 25cm over the box
    // (lane15 flagged, unfixed). Seatbox + cushion to the SEAT
    // socket (top 1.37 at z-.48), same vinyl as the cab tubs.
    const seatbox = new THREE.Mesh(new THREE.BoxGeometry(.52, .19, .58),
      new THREE.MeshStandardMaterial({ color: 0x6a4a38, roughness: .8, metalness: 0, envMapIntensity: .3 }));
    seatbox.position.set(0, 1.215, -.48); seatbox.castShadow = true;
    const cushion = new THREE.Mesh(new THREE.BoxGeometry(.46, .06, .52),
      new THREE.MeshStandardMaterial({ color: 0x5a4232, roughness: .72, metalness: 0, envMapIntensity: .3 }));
    cushion.position.set(0, 1.34, -.48); cushion.castShadow = true;
    g.add(seatbox, cushion);
  }
  if (f.cabH > 0) {
    // Drive43 w03: hollow panes, not a solid glass brick the
    // seated hero/grips sat inside (Drive42 verifier). Front/
    // back/side panes + roof slab, .03 thick, no shadow (a
    // see-through box cast a solid shadow before).
    const cw = f.w * .88, cy = .42 + f.bodyH + f.cabH / 2 - .05;
    const pane = (w: number, h: number, d: number,
                  x: number, y: number, z: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d),
        fallbackGlassMat);
      m.position.set(x, y, z); m.castShadow = false; g.add(m);
    };
    pane(cw, f.cabH, .03, 0, cy, f.cabZ + f.cabLen / 2);  // windshield
    pane(cw, f.cabH, .03, 0, cy, f.cabZ - f.cabLen / 2);  // rear
    pane(.03, f.cabH, f.cabLen, cw / 2, cy, f.cabZ);      // sides
    pane(.03, f.cabH, f.cabLen, -cw / 2, cy, f.cabZ);
    pane(cw, .03, f.cabLen, 0, cy + f.cabH / 2, f.cabZ);  // roof
  }
  // Grounded wheels: tyre cylinder + proud hub, geometry pre-rotated so
  // mesh.rotation.x spins around the axle. Corners: 0 FL 1 FR 2 RL 3 RR
  // (centre wheels report their axle's left corner + centre flag, same
  // convention as the GLB wheelInfo below).
  const wheelW = f.wheelW;
  // Drive177 P-Fallback: patch centre proud by 20mm over the GLB
  // patch centre (track/2), not body-width-derived (willys was
  // +171..229mm, bus +165mm outboard of the GLB patch).
  const xOff = f.track / 2 + .02;
  const spots: { x: number; z: number; r: number; corner: number; centre: boolean }[] =
    f.layout === 'two'
      ? [{ x: 0, z: f.axleF, r: f.rF, corner: 0, centre: true },
         { x: 0, z: f.axleR, r: f.rR, corner: 2, centre: true }]
      : f.layout === 'auto'
        ? [{ x: 0, z: f.axleF, r: f.rF, corner: 0, centre: true },
           { x: xOff, z: f.axleR, r: f.rR, corner: 2, centre: false },
           { x: -xOff, z: f.axleR, r: f.rR, corner: 3, centre: false }]
        // X06: left = +x in group space (suspension convention); the
        // fallback had FL/RL at -x, so each fallback wheel rode the
        // opposite corner's travel/load. GLB was already correct via
        // its rotY(PI) wrap.
        : [{ x: xOff, z: f.axleF, r: f.rF, corner: 0, centre: false },
           { x: -xOff, z: f.axleF, r: f.rF, corner: 1, centre: false },
           { x: xOff, z: f.axleR, r: f.rR, corner: 2, centre: false },
           { x: -xOff, z: f.axleR, r: f.rR, corner: 3, centre: false }];
  const wheelInfo: { node: THREE.Object3D; spinNode: THREE.Object3D;
    steerNode: THREE.Object3D; deformNode: THREE.Object3D;
    corner: number; baseY: number;
    basePosY: number; steer: boolean; centre: boolean; camberSign: number; yScale: number;
    spinSign: number }[] = [];
  const spin: THREE.Object3D[] = [], steer: THREE.Object3D[] = [];
  for (const w of spots) {
    const wheel = new THREE.Group();
    const tyre = new THREE.Mesh(
      new THREE.CylinderGeometry(w.r, w.r, wheelW, 20).rotateZ(Math.PI / 2),
      fallbackTyreMat);
    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(w.r * .48, w.r * .48, wheelW + .03, 14).rotateZ(Math.PI / 2),
      fallbackHubMat);
    tyre.castShadow = true;
    wheel.add(tyre, hub);
    wheel.position.set(0, 0, 0);
    const wrap = new THREE.Group(); // Drive22 travel wrap; Drive177 frame split as GLB
    const steerNode = new THREE.Group(), deformNode = new THREE.Group();
    wrap.position.set(w.x, w.r, w.z);
    wrap.add(steerNode); steerNode.add(deformNode);
    deformNode.add(wheel); g.add(wrap);
    spin.push(wheel);
    const isFront = w.corner < 2;
    if (isFront) steer.push(wheel);
    wheelInfo.push({ node: wrap, spinNode: wheel, steerNode, deformNode,
      corner: w.corner, baseY: 0,
      basePosY: w.r, steer: isFront, centre: w.centre, camberSign: 1, yScale: 1,
      spinSign: -1 }); // Drive177: no Ry(PI) parent — decrement rolled backward
  }
  return { group: g, spin, steer, wheelInfo };
}


/** Drive63 lane14 far-vehicle proxy: past VEHICLE_DETAIL_CULL_M a
 *  gaadi still submitted its core prims one by one (sedan/lorry
 *  8 draws: body/trim/door pair/4 tyres; trim alone 11,772 tris on
 *  the lorry). Build ONE merged, vertex-cluster-decimated proxy
 *  per material band (gloss/matte, vertex colours like
 *  mergeSameMaterial; mapped/emissive materials keep their own
 *  merged mesh) baked in model space, and swap core<->proxy at
 *  the detail tier. At >70 m in 85-340 m fog the decimation cell
 *  (5.5 cm) and frozen wheel spin/door angle are sub-pixel; near
 *  field is untouched. Transparent/emissive prims are never
 *  proxied (they are detail-tier and already hidden far). */
function decimateCluster(geo: THREE.BufferGeometry, cell: number):
    THREE.BufferGeometry {
  const pos = geo.getAttribute('position');
  const nor = geo.getAttribute('normal');
  const uv = geo.getAttribute('uv');
  const col = geo.getAttribute('color');
  // Drive94: carry the shader attributes through decimation
  // (cluster-averaged) — dropping them made rear windows fail
  // solid and paint lose its dust at the far tier.
  const mpos = geo.getAttribute('aModelPos');
  const dust = geo.getAttribute('aPaintDust');
  const clusters = new Map<string, number>();
  const outPos: number[] = [], outNor: number[] = [];
  const outUv: number[] = [], outCol: number[] = [];
  const outMpos: number[] = [], outDust: number[] = [];
  const counts: number[] = [];
  const remap = new Uint32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const key = Math.round(x / cell) + ',' + Math.round(y / cell)
      + ',' + Math.round(z / cell);
    let idx = clusters.get(key);
    if (idx === undefined) {
      idx = counts.length; clusters.set(key, idx); counts.push(0);
      outPos.push(0, 0, 0); outNor.push(0, 0, 0);
      outUv.push(0, 0); outCol.push(0, 0, 0);
      outMpos.push(mpos ? mpos.getX(i) : 0, mpos ? mpos.getY(i) : 0,
        mpos ? mpos.getZ(i) : 0);
      outDust.push(dust ? dust.getX(i) : 0, dust ? dust.getY(i) : 0);
    }
    remap[i] = idx; counts[idx]++;
    outPos[idx * 3] += x; outPos[idx * 3 + 1] += y; outPos[idx * 3 + 2] += z;
    if (uv) { outUv[idx * 2] += uv.getX(i); outUv[idx * 2 + 1] += uv.getY(i); }
    if (col) { outCol[idx * 3] += col.getX(i);
      outCol[idx * 3 + 1] += col.getY(i); outCol[idx * 3 + 2] += col.getZ(i); }
    else { outCol[idx * 3] += 1; outCol[idx * 3 + 1] += 1; outCol[idx * 3 + 2] += 1; }
    if (mpos) { outMpos[idx * 3] += mpos.getX(i);
      outMpos[idx * 3 + 1] += mpos.getY(i);
      outMpos[idx * 3 + 2] += mpos.getZ(i); }
    if (dust) { outDust[idx * 2] += dust.getX(i);
      outDust[idx * 2 + 1] += dust.getY(i); }
    if (nor) { outNor[idx * 3] += nor.getX(i);
      outNor[idx * 3 + 1] += nor.getY(i); outNor[idx * 3 + 2] += nor.getZ(i); }
  }
  for (let i = 0; i < counts.length; i++) {
    const n = counts[i];
    outPos[i * 3] /= n; outPos[i * 3 + 1] /= n; outPos[i * 3 + 2] /= n;
    outMpos[i * 3] /= n; outMpos[i * 3 + 1] /= n;
    outMpos[i * 3 + 2] /= n;
    outDust[i * 2] /= n; outDust[i * 2 + 1] /= n;
    outUv[i * 2] /= n; outUv[i * 2 + 1] /= n;
    outCol[i * 3] /= n; outCol[i * 3 + 1] /= n; outCol[i * 3 + 2] /= n;
    const l = Math.hypot(outNor[i * 3], outNor[i * 3 + 1],
      outNor[i * 3 + 2]) || 1;
    outNor[i * 3] /= l; outNor[i * 3 + 1] /= l; outNor[i * 3 + 2] /= l;
  }
  const idxArr: number[] = [];
  for (let t = 0; t + 2 < pos.count; t += 3) {
    const a = remap[t], b = remap[t + 1], c = remap[t + 2];
    if (a !== b && b !== c && a !== c) idxArr.push(a, b, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(outPos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(outNor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(outUv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(outCol, 3));
  g.setAttribute('aModelPos',
    new THREE.Float32BufferAttribute(outMpos, 3));
  g.setAttribute('aPaintDust',
    new THREE.Float32BufferAttribute(outDust, 2));
  g.setIndex(idxArr);
  return g;
}

export function buildFarProxy(model: THREE.Object3D, detail: THREE.Mesh[], // exported Drive69 lane07 (env-cap test)
    farDetail: THREE.Mesh[], id = ''): { proxy: THREE.Group; core: THREE.Mesh[];
      shadowProxy: THREE.Group } {
  const twoWheel = id === 'cycle' || id === 'bike' || id === 'scooter';
  const farCell = twoWheel ? .032 : id === 'auto' ? .04 : .055; // #15 auto cell
  const shadowCell = twoWheel ? .09 : id === 'auto' ? .11 : .22;
  const core: THREE.Mesh[] = [];
  model.traverse(o => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || (m as THREE.SkinnedMesh).isSkinnedMesh) return;
    if (detail.includes(m) || farDetail.includes(m)) return;
    if (Array.isArray(m.material)) return;
    const mat = m.material as THREE.MeshStandardMaterial;
    if (!mat.isMeshStandardMaterial || mat.transparent) return;
    if (mat.emissiveIntensity > 0
      && (mat.emissive.r + mat.emissive.g + mat.emissive.b) > 0) return;
    core.push(m);
  });
  const proxy = new THREE.Group();
  proxy.name = 'far-proxy';
  const shadowProxy = new THREE.Group();
  shadowProxy.name = 'shadow-proxy';
  // Drive86: was core.length<3 -> no proxy. Single-prim bodies
  // (bus body-merged 17,265 tris) are exactly the ones that need
  // decimation; the keep-test below (proxy tris < core tris)
  // replaces the count gate.
  if (core.length < 1) return { proxy, core: [], shadowProxy };
  model.updateMatrixWorld(true);
  const groups = new Map<string, { mat: THREE.MeshStandardMaterial;
    parts: THREE.BufferGeometry[]; cast: boolean; recv: boolean;
    envMin: number; hasTyre: boolean;
    shaderMat?: THREE.MeshStandardMaterial }>();
  for (const m of core) {
    const mat = m.material as THREE.MeshStandardMaterial;
    const mapped = !!(mat.map || mat.emissiveMap || mat.normalMap
      || mat.roughnessMap || mat.metalnessMap || mat.aoMap
      || mat.bumpMap || mat.alphaMap);
    const key = mapped ? 'mat:' + mat.uuid
      : 'band:' + (mat.roughness < .68 ? 'gloss' : 'matte')
        + ':' + mat.side + ':' + mat.alphaTest;
    let grp = groups.get(key);
    if (!grp) {
      const clone = mat.clone();
      if (!mapped) { clone.color.setRGB(1, 1, 1); clone.vertexColors = true; }
      grp = { mat: clone, parts: [], cast: false, recv: false,
        envMin: Infinity, hasTyre: false };
      groups.set(key, grp);
    }
    // Drive94: remember a shader-bearing prim per group; the
    // proxy clone below restores its hooks (Material.clone()
    // drops onBeforeCompile, so far windows failed solid).
    if (!grp.shaderMat && /rear-window|paint-dust/.test(
        mat.customProgramCacheKey?.() ?? '')) grp.shaderMat = mat;
    grp.cast = grp.cast || m.castShadow;
    grp.recv = grp.recv || m.receiveShadow;
    // Drive69 lane07: proxy group material cloned its FIRST prim;
    // an unmapped tyre banded with trim inherited trim env .55.
    grp.envMin = Math.min(grp.envMin, mat.envMapIntensity);
    if (mat.userData.treatment === 'tyre') grp.hasTyre = true;
    const src = m.geometry.index ? m.geometry.toNonIndexed()
      : m.geometry.clone();
    const g = new THREE.BufferGeometry();
    // Drive86 BUG FIX: sharing src attributes kept their array
    // types — Digiboy/Mint GLBs ship normalized-uint16 TEXCOORD_0
    // beside float32 uv, mergeGeometries failed on the uv type
    // mismatch and buildFarProxy silently returned core:[] for
    // sedan/lorry/bus/thar/ptruck/rpickup/tractor: NO far proxy
    // at any distance, full core to the 170 m whole-cull. Copy
    // every attribute to float32 (getX denormalizes) so parts
    // always merge.
    const f32 = (name: string, itemSize: number) => {
      const a = src.getAttribute(name);
      if (!a) return undefined;
      const out = new Float32Array(a.count * itemSize);
      for (let i = 0; i < a.count; i++) {
        out[i * itemSize] = a.getX(i);
        if (itemSize > 1) out[i * itemSize + 1] = a.getY(i);
        if (itemSize > 2) out[i * itemSize + 2] = a.getZ(i);
      }
      return new THREE.BufferAttribute(out, itemSize);
    };
    g.setAttribute('position', f32('position', 3)!);
    const nor = f32('normal', 3);
    if (nor) g.setAttribute('normal', nor);
    else { g.computeVertexNormals(); }
    const n = src.getAttribute('position').count;
    g.setAttribute('uv', f32('uv', 2)
      ?? new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    const col = new Float32Array(n * 3);
    const c = mapped ? { r: 1, g: 1, b: 1 } : mat.color;
    const old = src.getAttribute('color');
    for (let i = 0; i < n; i++) {
      col[i * 3] = c.r * (old ? old.getX(i) : 1);
      col[i * 3 + 1] = c.g * (old ? old.getY(i) : 1);
      col[i * 3 + 2] = c.b * (old ? old.getZ(i) : 1);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    // Drive94: shader attrs ride the merge (zeros where the
    // prim never baked them = clean paint / inside no rect).
    g.setAttribute('aModelPos', f32('aModelPos', 3)
      ?? new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('aPaintDust', f32('aPaintDust', 2)
      ?? new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    g.applyMatrix4(m.matrixWorld); // model space (model at origin)
    grp.parts.push(g);
  }
  const triOf = (m: THREE.Mesh) => (m.geometry.index
    ? m.geometry.index.count : m.geometry.attributes.position.count) / 3;
  const coreTris = core.reduce((a, m) => a + triOf(m), 0);
  // Drive94 lane-perf: ONE shadow mesh per vehicle, not one per
  // material group. The depth pass reads position only, so the
  // per-group split (tractor 9 shadow draws, most gaadis 2;
  // one-of-each 34) bought nothing: union the cast groups'
  // merged geometry, decimate once at the same .22 m cell, and
  // keep it position-only (decimateShadowGeometry, dakghar
  // precedent) instead of pos+normal+uv+color. Same silhouette
  // class, FrontSide like the group materials it replaces.
  // Groups whose material alpha-tests keep their own shadow
  // mesh with their material (cutout depth must not fill in).
  const shadowParts: THREE.BufferGeometry[] = [];
  for (const grp of groups.values()) {
    const merged = mergeGeometries(grp.parts, false);
    if (!merged) return { proxy: new THREE.Group(), core: [],
      shadowProxy: new THREE.Group() };
    grp.mat.envMapIntensity = grp.envMin; // anti-white, as merge
    if (grp.shaderMat) { // Drive94 far-tier window/dust shader
      grp.mat.onBeforeCompile = grp.shaderMat.onBeforeCompile;
      grp.mat.customProgramCacheKey =
        grp.shaderMat.customProgramCacheKey;
    }
    if (grp.hasTyre) {
      grp.mat.metalness = 0;
      // Drive96: far-proxy tyre group keeps rubber law at distance.
      grp.mat.side = THREE.DoubleSide; grp.mat.alphaTest = 0;
      grp.mat.transparent = false; grp.mat.opacity = 1;
      grp.mat.depthWrite = true;
    }
    const mesh = new THREE.Mesh(decimateCluster(merged, farCell), grp.mat);
    mesh.name = 'far-proxy-mesh';
    // Drive86: far proxy no longer casts — the shadow proxy
    // (same geometry, layer SHADOW_PROXY_LAYER) is the sole
    // vehicle caster at EVERY distance, so near vehicles stop
    // paying 6-8 full-prim shadow draws / 9-19k shadow tris.
    mesh.castShadow = false; mesh.receiveShadow = grp.recv;
    proxy.add(mesh);
    if (grp.cast) {
      if (grp.mat.alphaTest > 0 || grp.mat.alphaMap) {
        const sm = new THREE.Mesh(decimateCluster(merged, shadowCell), grp.mat);
        sm.name = 'shadow-proxy-mesh';
        sm.castShadow = true; sm.receiveShadow = false;
        sm.layers.set(SHADOW_PROXY_LAYER);
        shadowProxy.add(sm);
      } else shadowParts.push(merged);
    }
  }
  if (shadowParts.length) {
    const union = shadowParts.length === 1 ? shadowParts[0]
      : mergeGeometries(shadowParts, false);
    if (!union) return { proxy: new THREE.Group(), core: [],
      shadowProxy: new THREE.Group() };
    // Shadow-only geometry decimated coarser (.22 m cell ~2
    // shadow texels at 1024/88 m): silhouette survives, tris
    // fall far below the far-proxy's .055 m visual cell.
    const sm = new THREE.Mesh(decimateShadowGeometry(union, shadowCell),
      new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); // Drive96: hollow tyre/body shells must not leak contact shadow (FrontSide + .22m decimation + normalBias)
    sm.name = 'shadow-proxy-mesh';
    sm.castShadow = true; sm.receiveShadow = false;
    sm.layers.set(SHADOW_PROXY_LAYER);
    shadowProxy.add(sm);
  }
  const proxyTris = proxy.children.reduce(
    (a, m) => a + triOf(m as THREE.Mesh), 0);
  const shadowTris = shadowProxy.children.reduce(
    (a, m) => a + triOf(m as THREE.Mesh), 0);
  // Keep when any pass saves: far tris, far draws, or shadow tris
  // (low-tri core prims may not decimate at .055 m but still merge
  // draws and cast a cheaper shadow).
  if (!(proxyTris < coreTris || proxy.children.length < core.length
      || shadowTris < coreTris))
    return { proxy: new THREE.Group(), core: [],
      shadowProxy: new THREE.Group() };
  proxy.visible = false;
  model.add(proxy);
  model.add(shadowProxy);
  return { proxy, core, shadowProxy };
}

/** Group returned immediately with a wheeled fallback body; the real GLB
 *  swaps in when loaded (userData.loaded). Driving stays disabled in
 *  main.ts until loaded (or loadError, which the HUD surfaces). */
// Drive86 VRAM: Mint single-atlas bodies ship as non-indexed soup
// (bus/ptruck ~45k verts for 19k tris, pos+normal+uv = 32B/vert).
// Weld once per source geometry (cache-shared across instances):
// identical attribute tuples merge, shading unchanged.
const weldedGeo = new Map<string, THREE.BufferGeometry>();
function weldSoup(model: THREE.Object3D) {
  model.traverse(o => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || Array.isArray(m.material)) return;
    const geo = m.geometry;
    if (!geo || geo.getAttribute('skinIndex')) return;
    if ((geo.getAttribute('position')?.count ?? 0) < 20_000) return;
    let w = weldedGeo.get(geo.uuid);
    if (!w) { w = mergeVertices(geo); weldedGeo.set(geo.uuid, w); }
    m.geometry = w;
  });
}

export function vehicleMesh(id: string, variant = 0,
    opts?: { parkedTier?: boolean }): THREE.Group {
  const g = new THREE.Group();
  const fb = fallbackVehicle(id, variant);
  g.add(fb.group);
  g.userData.wheelInfo = fb.wheelInfo;
  loadGLTF(VEHICLE_URL[id]).then(gltf => {
    const model = skeletonClone(gltf.scene);
    prep(model);
    // Appears only after GLB load — main.ts must optional-chain it.
    g.userData.lamps = treatVehicle(model, id, variant); // B33: consumed by driveLamps in main.ts (zero-reader harness)
    // Drive80 laneJ: original procedural Indian truck-art decals on
    // truck/lorry bed boards + rear (no-op other vehicles). After
    // treatVehicle (decals keep authored enamel, no tint rescue),
    // before mergeSameMaterial/buildFarProxy: mapped materials are
    // excluded from the merge and get their own far-proxy mesh, so
    // decals survive both (pinned in drive80TruckPaint.test.ts).
    attachTruckPaint(model, id);
    weldSoup(model); // Drive86: before merges read the geometry
    mergeSameMaterial(model);
    // Wave3 perf: distance-cull detail prims (lamps/mirrors/glass/
    // rim_color — 13 of a pickup's 24 draws) beyond 70 m. Far-side
    // traffic sits 100-190 m away in fog (105-320 m), so this is
    // invisible there and saves those draws every frame; the player's
    // own gaadi is always metres from the chase camera. Driven from
    // the first body mesh's onBeforeRender (groups never fire it);
    // the shadow pass uses an orthographic camera and is skipped —
    // detail already castShadow=false, so it pays nothing there.
    const detail = (model.userData.detailMeshes ?? []) as THREE.Mesh[];
    const farDetail = (model.userData.farDetailMeshes ?? []) as THREE.Mesh[];
    // Drive59 w10: mergeSameMaterial above may have replaced prims
    // (pickup rim_color+rim_main -> one rim-merged mesh per wheel,
    // lamps -> lamps-merged); re-collect those by name so the tiers
    // still bite. Other '-merged' meshes are body-band soups whose
    // first prim name must never classify the whole soup as detail.
    model.traverse(o => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      if (/lamp.*-merged$/i.test(m.name) && !detail.includes(m)) {
        m.castShadow = false; detail.push(m);
      } else if (/rim.*-merged$/i.test(m.name) && !farDetail.includes(m)) {
        m.castShadow = false; farDetail.push(m);
      }
    });
    // Drive63 lane14: merged decimated far proxy swaps in past the
    // detail tier (core prims hide, proxy shows; reverse on approach).
    const { proxy, core, shadowProxy } =
      buildFarProxy(model, detail, farDetail, id);
    // Drive86: shadow proxy is the sole caster (see perfCull
    // SHADOW_PROXY_LAYER). Strip castShadow everywhere else in
    // the model; dressing added by onLoaded below is stripped
    // again after it runs. No shadow proxy (decimation bought
    // nothing) -> legacy per-prim casters stay.
    const stripCasters = (root: THREE.Object3D) => {
      if (!shadowProxy.children.length) return;
      root.traverse(o => {
        const m = o as THREE.Mesh;
        if (m.isMesh && m.parent !== shadowProxy) m.castShadow = false;
      });
    };
    stripCasters(model);
    if (detail.length || farDetail.length || core.length) {
      let anchor: THREE.Mesh | undefined;
      model.traverse(o => {
        const m = o as THREE.Mesh;
        if (!anchor && m.isMesh && !detail.includes(m)
          && !farDetail.includes(m) && m.parent !== proxy
          && m.parent !== shadowProxy) anchor = m;
      });
      if (anchor) {
        const wp = new THREE.Vector3();
        let shown = true, farShown = true, proxyOn = false;
        const tier = (camera: THREE.Camera) => {
          if (!(camera as THREE.PerspectiveCamera).isPerspectiveCamera) return;
          g.getWorldPosition(wp);
          const d2 = camera.position.distanceToSquared(wp);
          // Drive86: parked-role gaadis proxy/detail-cull at 35 m,
          // far-detail at 30 m; player/traffic keep 70/55.
          const detailM = opts?.parkedTier
            ? PARKED_PROXY_CULL_M : VEHICLE_DETAIL_CULL_M;
          const show = d2 < detailM * detailM;
          if (show !== shown) {
            shown = show;
            for (const m of detail) m.visible = show;
          }
          // Drive59 w10 far tier (seat/column/rim/interior).
          const farM = opts?.parkedTier
            ? PARKED_FAR_CULL_M : VEHICLE_FAR_CULL_M;
          const farShow = d2 < farM * farM;
          if (farShow !== farShown) {
            farShown = farShow;
            for (const m of farDetail) m.visible = farShow;
          }
          // lane14 proxy swap at the detail tier boundary. The
          // proxy anchor below keeps the callback alive while core
          // (and this anchor) are hidden.
          const wantProxy = !show && core.length > 0;
          if (wantProxy !== proxyOn) {
            proxyOn = wantProxy;
            proxy.visible = wantProxy;
            for (const m of core) m.visible = !wantProxy;
          }
        };
        anchor.onBeforeRender = (_r, _s, camera) => tier(camera);
        const proxyAnchor = proxy.children[0] as THREE.Mesh | undefined;
        if (proxyAnchor)
          proxyAnchor.onBeforeRender = (_r, _s, camera) => tier(camera);
      }
    }
    model.rotation.y = Math.PI; // nose -Z -> forward +Z
    const vScale = VEHICLE_VISUAL_SCALE[id]; // Drive86 Tacoma x1.09
    if (vScale) model.scale.setScalar(vScale);
    g.remove(fb.group);
    g.add(model);
    const spin: THREE.Object3D[] = [], steer: THREE.Object3D[] = [];
    // Per-wheel data for individual suspension: corner identity from the
    // node name, rest position (travel is applied as y offset from it),
    // steer flag. Nested wheel-part meshes excluded: *_mesh (cycle/
    // scooter) and pickup wheel_FL_tire/_rim_* children — matching those
    // double-spun and double-suspended the wheel (drive3).
    const wheelInfo: { node: THREE.Object3D; spinNode: THREE.Object3D;
      steerNode: THREE.Object3D; deformNode: THREE.Object3D;
      corner: number; baseY: number;
      basePosY: number; steer: boolean; centre: boolean; steerByParent?: boolean;
      camberSign: number; yScale: number; spinSign: number }[] = [];
    model.traverse(o => {
      if (/^wheel_/i.test(o.name) && !/_(mesh|tire|tyre|rim)/i.test(o.name)) {
        spin.push(o);
        const isFront = /wheel_F/i.test(o.name);
        if (isFront) steer.push(o);
        // corner: 0 FL, 1 FR, 2 RL, 3 RR. Names are authored in vehicle
        // space, so FL stays FL after the PI wrap rotation.
        const nm = o.name.toLowerCase();
        let corner: number;
        if (/fl|front.*l|_lf/.test(nm)) corner = 0;
        else if (/fr|front.*r|_rf/.test(nm)) corner = 1;
        else if (/rl|rear.*l|back.*l|_lr/.test(nm)) corner = 2;
        else if (/rr|rear.*r|back.*r|_rr/.test(nm)) corner = 3;
        else if (isFront) corner = o.position.x < 0 ? 0 : 1; // GLB left = -X
        else corner = o.position.x < 0 ? 2 : 3;
        // Drive95: Sketchfab tuk-tuk front tyre is true-radius on
        // its pivot; the Drive21 .27/.343 shrink for the old auto
        // GLB is removed (it would sink the new tyre 60mm).
        wheelInfo.push({ node: o, spinNode: o, steerNode: o, deformNode: o, corner, baseY: o.rotation.y,
          basePosY: o.position.y, steer: isFront,
          // X06: wrap lives under rotY(PI) model — local z-rotation
          // mirrors in group space, so camber sign flips vs fallback.
          camberSign: -1,
          // Drive96: wrap lives inside the (possibly x1.09-scaled)
          // model, so world travel/dq must be divided back out or
          // the Tacoma patch over-travels 9% (12mm at full travel).
          yScale: 1 / (vScale ?? 1),
          // Drive177: spin decrement is correct ONLY under the
          // model Ry(PI) parent (X axis flips); fallback has no
          // PI parent and stamps spinSign -1 (was rolling backward).
          spinSign: 1,
          centre: /^wheel_[fr]$/i.test(o.name) });
      }
    });
    // Drive22 squash wrap after traverse; Drive177 frame split:
    // wrap = travel Y only, steerNode = Ry(steer), deformNode =
    // Rz(camber)+bulge/squash scale, original node = Rx(spin)
    // with authored scale. Deform MUST sit inside steer or the
    // bulge ellipse/camber stay body-aligned at lock (spiral).
    for (const wi of wheelInfo) {
      const o = wi.spinNode, wrap = new THREE.Group();
      const steerNode = new THREE.Group(), deformNode = new THREE.Group();
      wrap.position.copy(o.position);
      // Drive96: authored float/clip correction (world m -> local).
      wrap.position.y += (WHEEL_GROUND_Y[id]?.[wi.corner] ?? 0) * wi.yScale;
      o.parent!.add(wrap); wrap.add(steerNode);
      steerNode.add(deformNode); deformNode.add(o);
      o.position.set(0, 0, 0);
      wi.node = wrap; wi.steerNode = steerNode;
      wi.deformNode = deformNode; wi.basePosY = wrap.position.y;
    }
    // Drive24 W13 steering visual: cycle/scooter handlebar+fork+grips
    // live under the GLB `steer` node (front tyre too, hence
    // steerByParent: main.ts must not yaw it a second time). Auto
    // bar+grips sit under the tilted `steering` column node next to
    // wheel_F: reparent ONLY assembly+grips under an identity pivot
    // so rotating pivot.y spins them about the column axis while the
    // tyre keeps its existing main.ts yaw. Tractor/pickup/truck
    // wheels are merged into body meshes: seated.ts builds a torus.
    if (id === 'cycle' || id === 'scooter' || id === 'bike') {
      g.userData.steerNode = model.getObjectByName('steer') ?? undefined;
      for (const wi of wheelInfo) if (wi.steer && wi.centre) wi.steerByParent = true;
    }
    // Drive30 W04 Blender splits: driver door hangs off door_hinge
    // (pickup/truck), tractor rim off steer_pivot_glb. Stored on the
    // group so seated.ts can swing/turn them; absent on fallback.
    const hinge = model.getObjectByName('door_hinge');
    if (hinge) g.userData.doorHinge = hinge;
    const rimPivot = model.getObjectByName('steer_pivot_glb');
    if (rimPivot) g.userData.steerRimPivot = rimPivot;
    if (id === 'auto') {
      const column = model.getObjectByName('steering');
      if (column) {
        const pivot = new THREE.Group(); pivot.name = 'steer_pivot';
        column.add(pivot); model.updateMatrixWorld(true);
        for (const n of ['steering_assembly', 'grip_L', 'grip_R']) {
          const o = model.getObjectByName(n); if (o) pivot.attach(o);
        }
        g.userData.steerPivot = pivot;
      }
    }
    g.userData.wheelInfo = wheelInfo;
    g.userData.loaded = true;
    // Drive68 lane11: post-swap dressing hook (seated.ts
    // dressVehicle via main.ts spawnVehicleMesh) — contact
    // props/glass/code wheel must re-run against the GLB (sedan/
    // lorry fallback tub removal, cycle GLB grip hide), including
    // traffic/parked instances the player never drives.
    (g.userData.onLoaded as (() => void) | undefined)?.();
    stripCasters(g); // Drive86: dressing props don't cast either
  }).catch(err => {
    // Never silent (drive3): main.ts shows this in the HUD and re-enables
    // driving on the wheeled fallback instead of stranding the player.
    console.warn('GLB failed after retry, keeping wheeled fallback', id, err);
    reportLoadError(id, err);
    g.userData.loadError = `${id}: ${err instanceof Error ? err.message : String(err)}`;
  });
  return g;
}

// Drive11 Baloch hero bypass. The Baloch hero.glb (ALVID GD, CC BY 4.0,
// see CREDITS.md) is a PBR-textured realistic model, unlike the vertex-
// coloured Quaternius cast. mergeSkinned would strip its texture maps
// and bake flat material colour x vertex colour through castColour
// (hue bands tuned to the old hero), and the body-bulk bone scaling
// (hero arm x1.31) would inflate an already correctly proportioned
// body. So a TEXTURED hero skips merge/castColour/bulk entirely and
// keeps its GLB materials as authored (pagdi recolour happens in the
// texture, not in castColour). Detection is by content, not filename
// alone: hero URL + a skinned mesh whose material carries a baseColor
// map that is not the eye material. The old Quaternius hero's only map
// is MI_Eyes, so it keeps the legacy merge/bulk/procedural path until
// the Baloch GLB actually lands; NPCs (zero textures, non-hero URL)
// are untouched either way.
// Drive28 B1: sniff INTENT vs DECODED separately. A hero whose maps exist
// but never decoded (panel blob:/CSP class) must still take the preserve
// path — routing it to mergeSkinned bakes mat.color (default white, hero
// has no COLOR_0) through castColour tuned for the old rig = white hero
// by the other door. Preserve path applies fallback tints instead.
export function heroMapState(model: THREE.Object3D, url: string):
    'textured' | 'dead-map' | 'legacy' { // exported for white-gate test
  if (castKey(url) !== 'hero') return 'legacy';
  let intent = false, decoded = false;
  model.traverse(o => {
    // Drive58 w05: intent by IDENTITY, not by surviving map object.
    // GLTFLoader nulls a failed texture, so map-presence sniffing
    // routed the dead-atlas hero to mergeSkinned = white bake.
    // Baloch material names / Mixamo rig cannot be the legacy
    // Quaternius hero (unnamed/eye mats, spine_01 bones).
    if (/^(Hips|LeftArm|RightArm|Spine2)$/.test(o.name)) intent = true;
    const m = o as THREE.SkinnedMesh;
    if (!m.isSkinnedMesh) return;
    for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
      const std = mat as THREE.MeshStandardMaterial;
      if (std.name === 'BalochHero' || std.name in HERO_MAT) intent = true;
      if (std.map && !/eye/i.test(std.name ?? '')) {
        intent = true;
        if (mapDecoded(std.map)) decoded = true;
      }
    }
  });
  return decoded ? 'textured' : intent ? 'dead-map' : 'legacy';
}
function isTexturedHero(model: THREE.Object3D, url: string): boolean {
  return heroMapState(model, url) !== 'legacy';
}

// Prepare a textured hero whose materials survive unmerged: clone every
// material first (skeletonClone shares them with the cached GLTF, and
// prep() mutates transparent -> alphaTest in place), sharpen the maps
// for grazing angles, and disable frustum culling on skinned meshes
// (bind-pose bounding spheres can vanish at screen edges mid-pose;
// hero is 1-few draws, so the culling saving is worthless here).
//              metal rough env  normalScale  albedoTint (linear RGB)
// Drive28 B1 albedo tint: pagdi/kurta atlas values are light and clipped
// to white under sun+ACES (legacy lightHead hack never ran on this path).
// One atlas material carries the whole body, so the tame is a warm global
// pull-down, not a pagdi-only fix; tune from Ratin-Chrome shots, not here.
// Fallback = colour used when the map is dead (never silent white).
// Drive32 w03 metallic-cloth fix: metalness was already 0, but the
// hero path kept MeshStandardMaterial defaults the NPC cloth recipe
// (mergeSkinned, above) had rejected — specularIntensity 1, env .35,
// normalScale .8, roughness .82 — so sun+PMREM sky sheened across
// the kurta/pagdi folds like foil, esp. the pale atlas areas.
// mr = [metal, rough, env, normalScale, specularIntensity, sheen];
// cloth now matches NPC recipe (rough .96, specular .22, sheen .16
// warm, env .10, normal .35: folds shade, no metal glint). Leather
// keeps a worn sheen, paper/stitching dead matte, brass stays metal.
export const HERO_MAT: Record<string, {
    mr: [number, number, number, number, number, number];
    tint: [number, number, number]; fallback: number }> = {
  BalochHero:       { mr: [0,   .96, .10, .35, .22, .16], tint: [.72, .66, .58], fallback: 0x8a6a4a }, // Drive58 w05 deeper: cream/skin/pagdi sun-clip
  BrownLeather:     { mr: [0,   .78, .18, .4,  .35, 0],   tint: [.90, .88, .86], fallback: 0x6e4a2c },
  DarkLeatherStrap: { mr: [0,   .74, .18, .4,  .35, 0],   tint: [.90, .88, .86], fallback: 0x4a3220 },
  Brass:            { mr: [.85, .35, .60, 1,   1,   0],   tint: [1, 1, 1],       fallback: 0x9e6b29 },
  Stitching:        { mr: [0,   .96, .05, .3,  .15, 0],   tint: [.82, .80, .76], fallback: 0xa8895c },
  EnvelopePaper:    { mr: [0,   .96, .05, .25, .15, 0],   tint: [.84, .82, .78], fallback: 0xbfae8e },
  LetterPaper:      { mr: [0,   .96, .05, .25, .15, 0],   tint: [.84, .82, .78], fallback: 0xcabfa4 },
};
const HERO_MAT_DEFAULT = { mr: [0, .96, .10, .35, .22, .16] as
    [number, number, number, number, number, number],
  tint: [.86, .83, .78] as [number, number, number], fallback: 0x7a6248 };

// Drive32 w56 hero cloth shader + Drive37 X05 realism pass
// (heroCloth.ts has the audit/law): w07 proved CLOTH_BONES don't
// exist in hero.glb, so cloth was rigid; w56 gave it one sway
// vector — hem/pagdi/shawl translated as a single sheet. X05:
// per-zone springs (hem/pagdi/shawl/satchel, body rides hem),
// gait-coupled hem kick, ambient gusts, seated pinning (hem
// trapped under thighs, pagdi tail streams), front-press/
// back-flare, travelling ripple + fold shading, hem dust,
// distance-faded weave, satchel leather lag. aCloth is vec4
// [weight, zone, angle, front]; weight 0 = grounded (waist,
// face, legs, hands) exactly as w56. No new texture/draw.
// Shared uniforms: one hero; updateCloth writes them every frame.
export const HERO_CLOTH_UNIFORMS = {
  uSwayHem: { value: new THREE.Vector2() },     // x=left m, y=front m
  uSwayPagdi: { value: new THREE.Vector2() },
  uSwayShawl: { value: new THREE.Vector2() },
  uSwaySatchel: { value: new THREE.Vector2() },
  uClothTime: { value: 0 },
  uClothGust: { value: 0 },
  uClothSeat: { value: 0 },                      // seated weight 0..1
  uClothSpeed: { value: 0 },                     // forward m/s
  uClothGait: { value: new THREE.Vector2() },    // hem kick lat/lift m
  uClothRipple: { value: new THREE.Vector4() },  // hem/pagdi/shawl/body m
};
function attachClothShader(mat: THREE.Material) {
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, HERO_CLOTH_UNIFORMS);
    sh.vertexShader = 'attribute vec4 aCloth;\n'
      + 'uniform vec2 uSwayHem; uniform vec2 uSwayPagdi;\n'
      + 'uniform vec2 uSwayShawl; uniform vec2 uSwaySatchel;\n'
      + 'uniform float uClothTime; uniform float uClothGust;\n'
      + 'uniform float uClothSeat; uniform float uClothSpeed;\n'
      + 'uniform vec2 uClothGait; uniform vec4 uClothRipple;\n'
      + 'varying float vClothW; varying float vClothZone;\n'
      + 'varying float vFold; varying float vBindY;\n'
      + 'varying float vAngle;\n'
      + 'float x05ramp(float x, float a, float b) {'
      + ' float t = clamp((x - a) / (b - a), 0.0, 1.0);'
      + ' return t * t * (3.0 - 2.0 * t); }\n'
      + sh.vertexShader.replace('#include <skinning_vertex>',
        `#include <skinning_vertex>
        { // X05 per-zone cloth (heroCloth.ts law; pin = seatedPin)
          float cw = aCloth.x; float cz = aCloth.y;
          float ca = aCloth.z; float cf = aCloth.w;
          vClothW = cw; vClothZone = cz; vBindY = position.y;
          vAngle = ca;
          vec2 sway = uSwayHem;
          float pin = 1.0 - 0.88 * uClothSeat; float rip = uClothRipple.x;
          if (cz > 3.5) { sway = uSwaySatchel;
            pin = 1.0 - 0.50 * uClothSeat; rip = 0.0; }
          else if (cz > 2.5) { pin = 1.0 - 0.70 * uClothSeat;
            rip = uClothRipple.w; }
          else if (cz > 1.5) { sway = uSwayShawl;
            pin = 1.0 - 0.25 * uClothSeat; rip = uClothRipple.z; }
          else if (cz > 0.5) { sway = uSwayPagdi; pin = 1.0;
            rip = uClothRipple.y; }
          float press = 1.0; // frontPress mirror (hem only)
          if (cz < 0.5) { float sp = x05ramp(uClothSpeed, 0.5, 3.0);
            press = 1.0 - 0.45 * x05ramp(cf, 0.0, 1.0) * sp
                        + 0.25 * x05ramp(-cf, 0.0, 1.0) * sp; }
          float wgt = cw * pin;
          transformed.x += sway.x * wgt;
          transformed.z += sway.y * wgt * press;
          // Travelling ripple around the body (radial), not a
          // standing sheet-wave: phase runs with angle + time.
          float rph = ca * 3.0
            - uClothTime * (4.0 + abs(uClothSpeed) * 1.6) + cz * 1.7;
          float rsin = sin(rph);
          transformed.x += sin(ca) * rsin * rip * wgt;
          transformed.z += cos(ca) * rsin * rip * wgt;
          // Flutter answers gusts; light cloth (pagdi/shawl) most,
          // leather never. Phase travels around the hem.
          float flut = (0.0012 + 0.005 * uClothGust)
            * (cz > 3.5 ? 0.0 : (cz > 0.5 && cz < 2.5) ? 1.4 : 1.0);
          transformed.z += sin(uClothTime * 7.0 + ca * 5.0
            + position.y * 9.0) * flut * wgt;
          if (cz < 0.5) { // gait kick: footfalls shove/lift hem
            transformed.x += uClothGait.x * wgt;
            transformed.y += uClothGait.y * wgt; }
          transformed.y += abs(sway.y) * wgt * 0.35 * press;
          vFold = rsin * clamp(rip * 40.0, 0.0, 1.0);
        }`);
    sh.fragmentShader = 'varying float vClothW;\n'
      + 'varying float vClothZone; varying float vFold;\n'
      + 'varying float vBindY; varying float vAngle;\n'
      + 'float w56ramp(float x, float a, float b) {'
      + ' float t = clamp((x - a) / (b - a), 0.0, 1.0);'
      + ' return t * t * (3.0 - 2.0 * t); }\n'
      + sh.fragmentShader.replace('#include <map_fragment>',
        `#include <map_fragment>
        if (vClothZone < 3.5) { // cloth only; leather grade-free
          // w56 cloth grade — mirror of heroCloth.clothColour (linear)
          vec3 c = diffuseColor.rgb;
          float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
          float mx = max(c.r, max(c.g, c.b));
          float sat = (mx - min(c.r, min(c.g, c.b))) / max(mx, 0.0001);
          float cream = w56ramp(lum, 0.22, 0.42) * w56ramp(sat, 0.68, 0.45);
          c *= vec3(1.0 - 0.30 * cream, 1.0 - 0.30 * cream,
                    1.0 - 0.40 * cream);
          float pagdi = w56ramp(c.r, 0.05, 0.12)
            * w56ramp(c.g / max(c.r, 0.0001), 0.45, 0.25);
          c = mix(c, c * vec3(1.12, 0.92, 0.80), pagdi);
          c += vec3(0.014, 0.010, 0.007) * w56ramp(lum, 0.10, 0.02);
          // X05 fold shading from the travelling ripple: folds
          // darken/lighten as they pass, cloth stops reading flat.
          c *= 1.0 + 0.055 * vFold * (0.35 + 0.65 * vClothW);
          // X05 pagdi wrap bands (subtle, zone-gated).
          if (vClothZone > 0.5 && vClothZone < 1.5)
            c *= 1.0 + 0.025 * sin(vAngle * 6.0 + vBindY * 46.0)
              * vClothW;
          // X05 hem dust: warm village dust on the lowest edge.
          if (vClothZone < 0.5) {
            float dust = 0.5 * w56ramp(vBindY, 0.80, 0.66);
            c = mix(c, vec3(0.16, 0.11, 0.06), dust * 0.55); }
          #ifdef USE_MAP
          // Weave fades with distance (1400-cycle weave moired
          // at range in w56); full strength in dialogue range.
          float weave = sin(vMapUv.x * 1400.0) * sin(vMapUv.y * 1400.0);
          float wfade = clamp(7.0 / max(length(vViewPosition), 0.1),
            0.0, 1.0);
          c *= 0.988 + 0.012 * weave * (0.35 + 0.65 * vClothW) * wfade;
          #endif
          diffuseColor.rgb = c;
        }`);
  };
  mat.customProgramCacheKey = () => 'x05-hero-cloth';
}
/** w56+X05: bake aCloth vec4 [weight, zone, angle, front] from
 *  bind position + dominant joint + material (heroCloth law).
 *  Leather satchel/strap meshes bake too (zone satchel). Geometry
 *  is cache-shared via skeletonClone; values are a pure function
 *  of the bind pose, so re-baking is idempotent. A stale w56
 *  float attribute (itemSize 1) is rebaked. */
const CLOTH_MATS = ['BalochHero', 'BrownLeather', 'DarkLeatherStrap'];
function bakeClothWeights(model: THREE.Object3D) {
  let verts = 0, moving = 0, max = 0;
  model.traverse(o => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isSkinnedMesh) return;
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    const matName = mats.map(x => x.name).find(n => CLOTH_MATS.includes(n));
    if (!matName) return;
    const geo = m.geometry, pos = geo.getAttribute('position');
    if (!pos) return;
    const old = geo.getAttribute('aCloth');
    if (!old || old.itemSize !== 4) {
      const si = geo.getAttribute('skinIndex'),
        sw = geo.getAttribute('skinWeight');
      const names = m.skeleton.bones.map(b => b.name);
      const w = new Float32Array(pos.count * 4);
      for (let i = 0; i < pos.count; i++) {
        let best = 0, bw = -1;
        for (let k = 0; k < 4; k++) {
          const wt = sw ? sw.getComponent(i, k) : (k === 0 ? 1 : 0);
          if (wt > bw) { bw = wt; best = si ? si.getComponent(i, k) : 0; }
        }
        const pk = clothPack(names[best] ?? '', pos.getX(i),
          pos.getY(i), pos.getZ(i), matName);
        w.set(pk, i * 4);
      }
      geo.setAttribute('aCloth', new THREE.BufferAttribute(w, 4));
    }
    const a = geo.getAttribute('aCloth');
    verts += a.count;
    for (let i = 0; i < a.count; i++) {
      const v = a.getX(i); if (v > .01) moving++; if (v > max) max = v;
    }
  });
  return { verts, moving, max };
}

// Materials authored WITH a baseColor map in hero.glb. A null map
// on one of these is a failed decode (GLTFLoader nulls it), not an
// authored flat colour — Brass/Stitching/LetterPaper are the flat
// ones and keep their tint path.
const HERO_MAPPED = new Set(['BalochHero', 'BrownLeather',
  'DarkLeatherStrap', 'EnvelopePaper']);
/** Bake per-vertex identity colours (heroCloth.heroFallbackColour)
 *  onto the body geometry. Pure function of bind pose + dominant
 *  joint, so re-baking shared geometry is idempotent; a later
 *  live-map material simply ignores the colour attribute. */
function bakeHeroFallbackColours(mesh: THREE.Mesh) {
  const geo = mesh.geometry, pos = geo.getAttribute('position');
  if (!pos) return false;
  const si = geo.getAttribute('skinIndex'),
    sw = geo.getAttribute('skinWeight');
  const names = (mesh as THREE.SkinnedMesh).skeleton?.bones
    .map(b => b.name) ?? [];
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    let best = 0, bw = -1;
    for (let k = 0; k < 4; k++) {
      const wt = sw ? sw.getComponent(i, k) : (k === 0 ? 1 : 0);
      if (wt > bw) { bw = wt; best = si ? si.getComponent(i, k) : 0; }
    }
    col.set(heroFallbackColour(names[best] ?? '',
      pos.getY(i), pos.getZ(i)), i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return true;
}

export function preserveHeroTextures(model: THREE.Object3D) { // w03 exported for material gate test
  const clones = new Map<string, THREE.Material>();
  model.traverse(o => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    if ((m as THREE.SkinnedMesh).isSkinnedMesh) m.frustumCulled = false;
    const cloneMat = (mat: THREE.Material) => {
      let c = clones.get(mat.uuid);
      if (!c) {
        c = mat.clone();
        const std = c as THREE.MeshStandardMaterial;
        sharpen(std.map); sharpen(std.normalMap);
        // Drive25 W11 Patch A: per-material response (GLB names verified).
        // Hero MR map is pure white = 100% metal/rough, so maps stay nulled
        // and scalars carry it: brass finally glints, leather sheens,
        // paper/stitching go dead matte. Colour: B1 tint/fallback below.
        const spec = HERO_MAT[std.name] ?? HERO_MAT_DEFAULT;
        const [mt, rg, env, ns, specular, sheen] = spec.mr;
        std.metalness = mt; std.roughness = rg; std.envMapIntensity = env;
        std.metalnessMap = null; std.roughnessMap = null;
        if (std.normalScale) std.normalScale.setScalar(ns);
        // Drive28 B1: dead maps are dropped and replaced with a coloured
        // fallback + surfaced error; live maps get colourSpace pinned and
        // the albedo tint above. Either way: never silent white.
        // w07: a dead normalMap with a LIVE base map stayed bound
        // (black/flat shading); drop it independently.
        if (std.normalMap && !mapDecoded(std.normalMap)) {
          std.normalMap = null; std.needsUpdate = true;
        }
        if (HERO_MAPPED.has(std.name) && !mapDecoded(std.map)) {
          // Dead OR null map (Drive58 w05: GLTFLoader nulls failed
          // textures; the old `std.map &&` guard let a null-map
          // BalochHero fall through to tinted white).
          std.map = null;
          if (std.name === 'BalochHero' && bakeHeroFallbackColours(m)) {
            std.vertexColors = true;
            std.color.setRGB(1, 1, 1); // vertex identity colours carry it
          } else std.color.setHex(spec.fallback);
          std.userData.b1Fallback = true; // qa-hook: census/QA white-fallback marker
          reportLoadError('hero.glb', new Error(
            `texture failed to decode (${std.name}); fallback colour applied`));
        } else {
          if (std.map && !std.map.colorSpace)
            std.map.colorSpace = THREE.SRGBColorSpace;
          if (std.normalMap) std.normalMap.colorSpace = THREE.NoColorSpace;
          std.color.multiply(new THREE.Color(...spec.tint));
        }
        std.needsUpdate = true;
        // w03: specular/sheen live on MeshPhysicalMaterial only.
        // Convert non-metal hero mats (cloth/leather/paper); brass
        // (metal .85) stays Standard. Copy final tint/fallback state.
        if (mt === 0 && (sheen > 0 || specular < 1)) {
          const phys = new THREE.MeshPhysicalMaterial({
            name: std.name, color: std.color, map: std.map,
            normalMap: std.normalMap, roughness: std.roughness,
            metalness: 0, envMapIntensity: std.envMapIntensity,
            alphaTest: std.alphaTest, transparent: std.transparent,
            opacity: std.opacity, side: std.side,
            vertexColors: std.vertexColors, flatShading: std.flatShading,
            emissive: std.emissive, emissiveMap: std.emissiveMap,
            emissiveIntensity: std.emissiveIntensity,
            specularIntensity: specular, sheen,
            sheenRoughness: .92, sheenColor: new THREE.Color(0xffe0b8),
          });
          if (phys.normalScale && std.normalScale)
            phys.normalScale.copy(std.normalScale);
          phys.userData = { ...std.userData };
          c = phys;
        }
        if (CLOTH_MATS.includes(c.name)) attachClothShader(c); // w56+X05
        clones.set(mat.uuid, c);
      }
      return c;
    };
    m.material = Array.isArray(m.material)
      ? m.material.map(cloneMat) : cloneMat(m.material);
  });
}

/** Drive24 W13 seated pose, filled per frame by seated.ts.
 *  Targets/axes are WORLD space; weight 0..1 blends clip -> seated
 *  (entry/exit ramp). Applied inside update() after mixer.update()
 *  with snapshot/restore, so constant clip tracks cannot integrate
 *  it (clock-spin invariant). Mixamo hero rig only; NPCs ignore it. */
export interface SeatedPose {
  weight: number; lean: number; torsoYaw: number; headYaw: number; headRoll: number;
  // Drive29 W04 per-limb IK weights for enter/exit/hijack contact
  // beats: near hand plants on the handle and near foot on the step
  // while the rest of the body is still standing/walking (weight~0).
  // Undefined = follow weight (seated driving, unchanged).
  handLW?: number; handRW?: number; footLW?: number; footRW?: number;
  hipsW?: number; leanW?: number;
  // Drive33 cycle-pose: hipsFwd = pelvis slide toward vehicle
  // forward (m, hero-local +Z; cycle lockK-scaled in seated.ts),
  // headPitch = neck/head counter-pitch (rad, negative = look up
  // out of the spine lean). Undefined/0 = shipped pose.
  hipsFwd?: number; headPitch?: number;
  handL: THREE.Vector3; handR: THREE.Vector3;   // wrist IK targets
  footL: THREE.Vector3; footR: THREE.Vector3;   // ankle IK targets
  // Drive36 w06: finger direction per hand, WORLD unit vectors, filled
  // by seated.ts (single source). Previously assets.ts mirrored
  // seated.ts fingerDirLocal by hand and both kept wheel-vehicle
  // fingers fixed while the grips rotated steerRad about the column
  // (pickup 84deg at lock) — palm orientation wrong, contactErr ~0 by
  // construction. alignDir consumes these; do not recompute here.
  fingerL: THREE.Vector3; fingerR: THREE.Vector3;
  // Drive37 S01: palm normal per hand, WORLD unit vectors (direction
  // the palm surface faces, into the grip), filled by seated.ts /
  // main.ts charpai sit. Finger axis alone left roll to the Idle
  // clip — palm could face anywhere while palmErr read ~0 (point on
  // the axis). applySeated solves the full hand frame; seatedDetail
  // palmAngL/R (deg, measured off the bone) is the independent gate.
  palmL: THREE.Vector3; palmR: THREE.Vector3;
  // B2 contact truth: palm-centre grip points + sole contact points
  // (world), grip kind, visual steer angle, toe-up tilt per foot.
  // seatedErr measures wrist/ankle vs IK target; contactErr()
  // measures palm/sole vs these points — err<5mm is not contact.
  gripL: THREE.Vector3; gripR: THREE.Vector3;
  soleL: THREE.Vector3; soleR: THREE.Vector3;
  gripKind: 'bar' | 'wheel'; steerRad: number;
  // Drive51 w11: wrist->grip offset along the finger axis per hand
  // (seated.ts PALM_OFF/KNOB_PALM_OFF, solved so the anatomical
  // palm centre rests on the tube surface for bar AND wheel AND
  // knob; one .03 floated bars +5..6.7mm / speared knob -5mm).
  // Undefined = .03 (passenger/charpai). palmErr reads these, so
  // contactErr measures IK error, not the offset table.
  palmOffL?: number; palmOffR?: number;
  footTiltL: number; footTiltR: number;
  left: THREE.Vector3; up: THREE.Vector3; fwd: THREE.Vector3;
}
export function emptySeatedPose(): SeatedPose {
  const v = () => new THREE.Vector3();
  const fd = () => new THREE.Vector3(0, -.75, -.65).normalize();
  return { weight: 0, lean: 0, torsoYaw: 0, headYaw: 0, headRoll: 0,
    hipsFwd: 0, headPitch: 0, handL: v(),
    handR: v(), footL: v(), footR: v(), gripL: v(), gripR: v(),
    fingerL: fd(), fingerR: fd(),
    palmL: new THREE.Vector3(0, -.65, .75).normalize(),
    palmR: new THREE.Vector3(0, -.65, .75).normalize(),
    soleL: v(), soleR: v(), gripKind: 'bar', steerRad: 0,
    footTiltL: 0, footTiltR: 0, left: v(), up: v(), fwd: v() };
}

export interface Person {
  group: THREE.Group;
  setAnim: (name: string) => void;
  /** Drive25 W11 D2: gait rate via action timeScale (fades stay real-time).
   *  Applies to the resolved Walk/Run action; Idle keeps its idleRate.
   *  NPCs never call it (default 1). Negative = reverse gait. */
  setRate: (r: number, speed?: number) => void;
  /** Drive25 W12: clip coverage guards — no silent Idle fallback.
   *  has() = clip exists in GLB; resolved() = clip actually playing;
   *  fallbacks() = count of requests that fell back to Idle_Loop. */
  has: (name: string) => boolean;
  resolved: () => string;
  fallbacks: () => number;
  /** Drive24 W13: seated IK pose, or null to release (on foot). */
  setSeated: (pose: SeatedPose | null) => void;
  /** Drive38 P02: carry pose (carryPose.ts, character-local +X left/
   *  +Z forward) at weight 0..1, or null to release. Both rigs:
   *  hero Mixamo parcel, NPC Quaternius grass. Applied inside
   *  update() after mixer+life with snapshot/restore (clock-spin
   *  invariant, same discipline as setSeated); seated wins on hero. */
  setCarry: (pose: CarryPose | null, weight: number) => void;
  /** Drive60 w01 jump/crouch pose weights (main.ts owns the
   *  JumpCrouch state + group Y lift; pose offsets compose in
   *  heroLife via boneRot). Drive79 laneE: ground IK does NOT
   *  release by itself in air — soleDist is measured relative
   *  to the group origin, which rises WITH the lift, so the
   *  plant lock latched mid-air and dragged the feet toward a
   *  world-fixed point (the jump leg-stretch glitch). main.ts
   *  must gate setFootIkEnabled off while airborne/mantling.
   *  airW eases 0..1 while airborne,
   *  vy m/s signs the air pose, landW 0..1 landing dip. */
  setJumpCrouch: (airW: number, vy: number, crouchW: number,
    landW: number, speed?: number) => void;
  /** Drive79 laneP: punch pose (punch.ts) or null. Hero Mixamo
   *  rig only; stored, applied in heroLife via boneRot so the
   *  clock-spin undo contract holds. Weight 0 = layer off. */
  setPunch: (pose: PunchPose | null) => void;
  /** Drive79 laneP: NPC hit-reaction pose or null. Quaternius
   *  rig; applied in update() after the idle/walk layers. */
  setHitReact: (pose: HitReactPose | null) => void;
  /** Drive43 w02: re-apply the stored carry pose THIS frame
   *  (restore snapshot, then solve). setCarry alone is stored and
   *  applied inside the next update() — at the lift->carry
   *  handoff that left one rendered frame of clip arms between
   *  the pickup IK and the carry pose, and during the 0.45s
   *  hoist/re-grip blend the hands would trail the parcel centre
   *  by a frame. Clearing (setCarry(null,0) + applyCarryNow)
   *  likewise undoes this frame's carry solve before the pickup
   *  IK writes its grips, instead of stacking both. */
  applyCarryNow: () => void;
  /** Drive38 P02 grip error m: max over grip hands of modelled palm
   *  centre (wrist + finger-axis*.03, seated PALM contract) vs grip
   *  point (hand target + desired finger*.03), measured off the
   *  solved bones. -1 = not carrying at full weight / unmeasured,
   *  never a false-pass 0. Gate <= .02. */
  carryErr: () => number;
  /** Drive32 w45: slope pitch/roll for ground foot IK plane
   *  (group rotation also carries lean/bank, which must not tilt
   *  the ground). Default 0/0 = flat. */
  setGroundTilt: (pitch: number, roll: number) => void;
  /** Drive61 wF: ground foot-plant IK on/off. Airborne/mantling
   *  feet must not latch world plants (the Idle sole sits on the
   *  group-origin plane in air, so the plant lock would drag the
   *  foot backward until hip-reach release). Default on. */
  setFootIkEnabled: (on: boolean) => void;
  /** Drive37 W01 footplant weights [L,R] 0..1; [-1,-1] = no sole
   *  verts / not measured, never a false 0. __b5foot probe. */
  plantState: () => [number, number];
  /** Last IK hand+foot error in metres (master-plan gate <0.005;
   *  -1 = not seated/measured, never a false-pass 0). */
  seatedErr: () => number;
  /** B2 palm/sole contact error in metres (gate <=0.015; -1 = not
   *  seated). Modelled palm point = wrist + finger-axis*palmOff
   *  (Drive51 w11 per-grip offset on the pose, seated.ts PALM_OFF —
   *  NOT the 55mm anatomical palm centre, whose tube-surface gap
   *  palmSurfaceGap gates separately); sole centre = ankle + sole offset along
   *  foot forward/down. Modelled, not mesh-measured — screenshot
   *  matrix still decides. */
  contactErr: () => number;
  /** Drive32 w08 per-limb contact detail in cm (palm/sole modelled
   *  points + wrist/ankle IK err), null when not fully seated.
   *  contactErr max hid WHICH limb failed (tractor far palm was
   *  13.1cm at lock while straight read ~0). */
  seatedDetail: () => Record<string, number> | null;
  /** Dialogue intensity 0..1 (1 = speaking, ~.35 = listening, 0 = not in
   *  dialogue). Just stores a target; update() eases toward it, so callers
   *  may pass raw per-line values every frame or only on line change. */
  setTalk: (w: number) => void;
  resolvedClip: () => string;          // clip actually playing (post-fallback, W27)
  /** Drive32 w02: sum of effective action weights. Must stay >= 1
   *  whenever a clip is resolved — below 1 three's PropertyMixer
   *  blends toward the GLB rest pose (arms-out T-pose, Seth in
   *  Drive31b-03/04/08). __state probe; -1 = not loaded yet. */ // qa-hook: __state cast weight probe
  weight: () => number;
  /** Drive28 B6: shift blob shadow back to ground for a seated NPC
   *  whose group is lifted/offset by its seat (Dadi +0.16/-0.42 left
   *  the disc floating through the charpai legs). dy = -groupDy,
   *  dzLocal = -forwardOffset. Safe before GLB load (applied on load). */
  setBlobGroundOffset: (dy: number, dzLocal: number) => void;
  update: (dt: number, realDt?: number) => void; // realDt: unscaled frame dt for cloth springs (Drive27 W01)
}

// Procedural idle layer. The cast GLBs share one rig (pelvis, spine_01..03,
// clavicle_l/r, upperarm/lowerarm_l/r, neck_01, Head).
// CLOCK-SPIN BUG (Ratin, Drive8 2026-12-19: "upper body goes round like a
// clock"): offsets applied after mixer.update() were assumed overwritten
// next frame. FALSE for constant clip tracks: three 0.170 PropertyMixer
// only writes a bone when its accumulated value CHANGED, and spine_01 is
// constant in every clip the game plays — so breath/roll offsets
// integrated per frame (frame-rate dependent, ±170° swing). Fix: record
// every composed offset and UNDO it before the next mixer.update()
// (see boneRot/undoOffsets in personMesh). Never rely on the mixer
// rewriting a bone.
// Axes verified from the GLBs' rest pose: spine/pelvis parents are world-like
// (X = character's left, Y = up, Z = back; character faces -Z), pelvis sits
// under `root` whose local Z is up and Y is forward, and upperarm local X is
// the lateral (swing) axis once the arm hangs, local Z the abduction axis.
const _q = new THREE.Quaternion();
const _axis = new THREE.Vector3();
let personSeq = 0;

// Drive27 W01 cloth springs: [bone, stiffness k, damping c, max rad, wind].
// Bones baked into hero.glb by tools/cloth_bones.py (gradient weights:
// kurta hem/shawl/pagdi tail/satchel). Absent -> cloth empty -> no-op.
const CLOTH_BONES: [string, number, number, number, number][] = [
  ['SkirtFront', 55, 10, .38, .8], ['SkirtBack', 55, 10, .38, .8],
  ['SkirtLeft', 55, 10, .38, .8],  ['SkirtRight', 55, 10, .38, .8],
  ['ShawlTip', 38, 8, .50, 1],     // gamchha/shawl: softest, trails most
  ['PagdiTail', 70, 11, .30, .7],
  ['Satchel', 90, 14, .16, .15],   // heavy leather: small, quick settle
];

/** Animated cast member (hero/NPC). Idle/walk clips from the GLB when present.
 *  Drive61 wA: optional cast name keys the deterministic per-NPC
 *  variant (colour/bulk/arm/counter/lean/height, npcGait);
 *  omitted = identity (hero, tests). */
export function personMesh(url: string, name = ''): Person {
  const variant = npcVariant(name);
  const group = new THREE.Group();
  // Drive80 laneG stature: same-GLB villagers were height clones.
  // Uniform group scale keeps proportions, ground contact (sole
  // at local y0) and the group-child bundle/blob in register;
  // main scales authoredWalk by the same factor so stride-match
  // is exact. Identity for hero (name '') and Sunita/Dadi.
  group.scale.setScalar(variant.heightMul);
  let mixer: THREE.AnimationMixer | null = null;
  const actions = new Map<string, THREE.AnimationAction>();
  const started = new Set<string>();
  let current = '';   // requested name (guards repeat setAnim calls)
  let resolved = '';  // clip actually playing (after Idle fallback)
  let gaitRate = 1;   // Drive25 W11 D2: Walk/Run timeScale (setRate)
  let gaitSpeed = 5;  // Drive64 lane06: ground speed for run warp
  let fallbackCount = 0; // Drive25 W12: missing-clip requests (warned once each)
  const fallbackWarned = new Set<string>();
  // Per-person phase/rate so the cast never breathes or idles in lockstep.
  const seq = personSeq++;
  let hash = seq * 2654435761 % 4294967296;
  for (let i = 0; i < url.length; i++) hash = (hash * 33 + url.charCodeAt(i)) >>> 0;
  const phase = (hash % 6283) / 1000;
  const idleRate = .9 + (hash % 17) / 17 * .2;        // .90–1.10 clip speed
  const breathPeriod = 3.5 + (hash % 13) / 13 * 1.1;  // 3.5–4.6 s
  const shiftPeriod = 7 + (hash % 11) / 11 * 3.5;     // 7–10.5 s weight shift
  let t = phase * 7;
  let idleW = 1;
  let talkTarget = 0, talkW = 0; // setTalk() target, eased in update()
  // Drive61 wA turn bank: smoothed group yaw rate (main writes
  // group.rotation.y before update; tau .18s in the NPC branch).
  let prevYaw: number | null = null, yawRateSm = 0;
  // Body bulk (hour11 two-shot: arms stick-thin; hour13: torso slab-thin
  // and pajama legs pipe-thin too; hour14 two-shot STILL thin-armed and
  // thin-legged, Seth a pink slab with a belly shelf). Applied as
  // absolute bone scale after mixer.update() every frame: every clip's
  // scale keys are unity where present (verified across the cast GLBs)
  // and absent otherwise, so this is idempotent and never accumulates.
  // Local Y is the limb/spine axis, so scaling X/Z only thickens
  // cross-sections — lengths and child joint offsets (mostly +Y) are
  // untouched, hands/feet stay where carry/grip/ground poses put them.
  // Nets are counter-scaled down the chain (neck back to 1 so the head
  // doesn't widen, forearm/calf to a smaller gain, hand and foot back
  // to 1) so taper reads natural. Hour15 raises arm/thigh gains and the
  // forearm/calf share (.55 -> .78/.75: the sleeve and pajama calf were
  // where "thin" actually read), and DECOUPLES torso width from depth:
  // width takes the full gain, depth only ~55% of it, so Seth gets broad
  // without his belly shelf growing and the hero's kurta stops slabbing
  // front-to-back. Arm/thigh nets stay circular (counter-scaled per
  // axis below). Joint shear from non-uniform parent scale grows with
  // the ~31% arm gain — watch elbows/shoulders at full flex. Per person:
  // Seth broadest, hero/farmer working build, woman/dadi slighter.
  const build: Record<string, [number, number, number]> = {
    //          arm   torso thigh
    hero:       [1.31, 1.14, 1.17],
    farmer:     [1.28, 1.13, 1.16],
    shopkeeper: [1.31, 1.20, 1.17],
    postman:    [1.26, 1.10, 1.13],
    woman:      [1.18, 1.07, 1.11],
    dadi:       [1.19, 1.10, 1.12],
  };
  // Drive61 wA: variant bulk scales the GAINS (not the nets), so
  // same-GLB villagers differ in build without deforming lengths.
  const [bulk0, torsoBulk0, thighBulk0] = build[castKey(url)];
  const bulk = 1 + (bulk0 - 1) * variant.bulkMul;
  const torsoBulk = 1 + (torsoBulk0 - 1) * variant.bulkMul;
  const thighBulk = 1 + (thighBulk0 - 1) * variant.bulkMul;
  const foreBulk = 1 + (bulk - 1) * .78;
  const chestBulk = 1 + (torsoBulk - 1) * .75; // spine_03 net X (shoulders)
  const pelvisBulk = 1 + (torsoBulk - 1) * .5; // pelvis net X (leg spread)
  const torsoDepth = 1 + (torsoBulk - 1) * .55; // pelvis/spine net Z
  const chestDepth = 1 + (chestBulk - 1) * .65; // spine_03 net Z
  const calfBulk = 1 + (thighBulk - 1) * .75;
  // One arm does the talking, the other rests (strap-hold dwell at idle);
  // side varies per person so a pair never gestures mirror-identically.
  const domLeft = ((hash >> 3) & 1) === 0;
  let bones: Record<string, THREE.Object3D | undefined> = {};
  const soleVerts: { m: THREE.SkinnedMesh; i: number; side: number }[] = []; // w45
  let blob: THREE.Mesh | null = null;
  let blobDy = 0, blobDz = 0; // B6 seat compensation, see Person API
  // Set in the load handler before the mixer exists, so update() (which
  // early-returns while mixer is null) can never apply bulk/procedural
  // offsets to a textured hero even for one frame.
  let texturedHero = false;
  loadGLTF(url).then(gltf => {
    const model = skeletonClone(gltf.scene);
    texturedHero = isTexturedHero(model, url);
    if (texturedHero) {
      preserveHeroTextures(model); // no mergeSkinned: maps/castColour skipped
      const cw = bakeClothWeights(model); // w56 cloth sway weights
      group.userData.clothVerts = cw.verts; // qa-hook: w56 cloth census
      group.userData.clothMoving = cw.moving; // qa-hook: w56 cloth census
      group.userData.clothMax = +cw.max.toFixed(2); // qa-hook: w56 cloth census
      group.userData.texturedHero = true; // qa-hook: external QA/devtools hero-kind marker (dead-code gate prints it)
      // QA hook: Mixamo bone names (Hips/LeftArm/...) vs the Quaternius
      // names the NPC procedural layer looks up. Hero life runs via
      // heroLife() on Mixamo axes (see update()).
      group.userData.mixamoRig = ['Hips', 'mixamorig:Hips', 'LeftArm'] // qa-hook: external QA rig marker (dead-code gate prints it)
        .some(n => model.getObjectByName(n));
    } else mergeSkinned(model, url, variant, name);
    censusPerson(model, url); // Drive28 B1: state rows + white-risk gate
    prep(model);
    // blob shadow instead of ~15 shadow-pass draws per person
    model.traverse(o => { (o as THREE.Mesh).castShadow = false; });
    blob = new THREE.Mesh(new THREE.CircleGeometry(.42, 20),
      new THREE.MeshBasicMaterial({ color: 0x1a2410, transparent: true, opacity: .32, depthWrite: false }));
    blob.rotation.x = -Math.PI / 2; blob.position.y = .02 + blobDy; blob.position.z = blobDz;
    blob.scale.set(.95, 1.28, 1); // ellipse, long front-to-back
    group.add(model, blob);
    for (const name of ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'clavicle_l',
      'clavicle_r', 'upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r',
      'hand_l', 'hand_r', 'neck_01', 'Head',
      'thigh_l', 'thigh_r', 'calf_l', 'calf_r', 'foot_l', 'foot_r',
      'ball_l', 'ball_r']) // Drive61 wA duck-fix toe measurement
      bones[name] = model.getObjectByName(name) ?? undefined;
    // Drive24 W13: Mixamo hero bones for seated IK (Quaternius lookup
    // above finds none of these on hero.glb, and vice versa).
    for (const name of ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head',
      'LeftShoulder', 'RightShoulder', // Drive28 B4: clavicle breath/contrapposto
      'LeftArm', 'LeftForeArm', 'LeftHand', 'RightArm', 'RightForeArm',
      'RightHand', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase',
      'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase'])
      bones[name] = model.getObjectByName(name)
        ?? model.getObjectByName('mixamorig:' + name) ?? undefined;
    // Drive27 W01 cloth spring bones (hero.glb via tools/cloth_bones.py).
    // Absent on NPC/old hero GLBs -> cloth stays empty -> updateCloth no-ops,
    // so runtime and GLB can land in either order.
    if (texturedHero) for (const [name, k, c, max, wind] of CLOTH_BONES) {
      const b = model.getObjectByName(name);
      if (b) cloth.push({ b, px: 0, pz: 0, vx: 0, vz: 0, k, c, max, wind });
    }
    // w45 ground foot IK: sole verts (dominant Foot|ToeBase) for
    // exact skinned sole-low; hero only, NPCs never take that branch.
    if (texturedHero) model.traverse(o => {
      const m = o as THREE.SkinnedMesh;
      if (!m.isSkinnedMesh) return;
      const si = m.geometry.attributes.skinIndex;
      const sw = m.geometry.attributes.skinWeight;
      const names = m.skeleton.bones.map(b => b.name);
      for (let i = 0; i < si.count; i++) {
        let dom = '', dw = 0;
        for (let k = 0; k < 4; k++) { const wt = sw.getComponent(i, k);
          if (wt > dw) { dw = wt; dom = names[si.getComponent(i, k)]; } }
        if (dom === 'LeftFoot' || dom === 'LeftToeBase')
          soleVerts.push({ m, i, side: 0 });
        else if (dom === 'RightFoot' || dom === 'RightToeBase')
          soleVerts.push({ m, i, side: 1 });
      }
    });
    mixer = new THREE.AnimationMixer(model);
    for (const clip of gltf.animations) actions.set(clip.name, mixer.clipAction(clip));
    // Drive33: a clip-less GLB must never render its rest (T-)pose —
    // hide + report instead of a frozen arms-out villager.
    if (!actions.size) { model.visible = false;
      reportLoadError(url.split('/').pop() ?? url,
        new Error('no animation clips; model hidden (rest pose)')); return; }
    setAnim('Idle_Loop');
  }).catch(err => { console.warn('person GLB failed', url, err);
    reportLoadError(url.split('/').pop() ?? url, err);
    group.userData.loadError = String(err instanceof Error ? err.message : err); });
  function setAnim(name: string) {
    // Drive32 w04 self-heal: main re-requests the clip every frame, so
    // the same-name guard must not latch a dead action. If the resolved
    // action was disabled by any path (fadeOut completion sets
    // enabled=false in three 0.170; a finished LoopOnce would too),
    // fall through and re-select it instead of T-posing forever.
    if (!mixer) return;
    if (current === name && actions.get(resolved)?.isRunning()) return;
    // Drive25 W12 Patch 2: missing clip is never silent — count it and
    // warn once per (person, clip) before the Idle fallback (statue-glide
    // was invisible precisely because this fallback said nothing).
    if (!actions.has(name)) {
      fallbackCount++;
      if (!fallbackWarned.has(name)) {
        fallbackWarned.add(name);
        console.warn(`person ${url}: no clip "${name}", falling back to Idle_Loop`);
      }
    }
    // Drive33: fall back to ANY clip before giving up — returning with
    // no action running leaves the rest T-pose on screen.
    const next = actions.get(name) ?? actions.get('Idle_Loop')
      ?? actions.values().next().value;
    if (!next) return;
    const prev = actions.get(resolved);
    if (next.getClip().name === resolved && prev?.isRunning()) { current = name; return; }
    const prevName = resolved;
    resolved = next.getClip().name;
    if (!started.has(resolved)) next.reset(); // walkfix keep gait phase
    // Idle clips run at a per-person rate and start mid-cycle, so five NPCs
    // sharing Idle_Loop don't move as one. Walk/Run take gaitRate (setRate,
    // default 1 for NPCs) so fades run real-time instead of dt-stretched.
    if (/Idle/.test(resolved)) {
      next.timeScale = idleRate;
      if (!started.has(resolved)) next.time = (phase / (Math.PI * 2)) * next.getClip().duration;
    } else {
      next.timeScale = gaitRate;
      // Drive37 W03: first Walk/Run start mid-cycle at the per-person
      // phase (Idle already does) — every NPC used to start
      // Walk_Carry at t=0, so carriers who set off together stepped
      // in lockstep. Later starts keep the kept gait phase.
      if (!started.has(resolved) && /Walk|Run/.test(resolved))
        next.time = (phase / (Math.PI * 2)) * next.getClip().duration;
    }
    // Drive25 W11 D4: Walk<->Run phase sync — same footfall phase across
    // the blend, no double-step hitch at the gait change.
    if (prev && prev !== next && /Walk|Run/.test(prevName) && /Walk|Run/.test(resolved)) {
      const pd = prev.getClip().duration;
      const nd = next.getClip().duration;
      if (pd > 0 && nd > 0) {
        // Drive89: pre-offset half the expected phase drift
        // (heroGait gaitFadePhaseOffsetS). gaitRate var here
        // is still the PREVIOUS gait's base rate (main calls
        // setAnim before setRate); next base rate is derived
        // from the last setRate speed. Run effective rate
        // includes the warp cycle-average, not the noisy
        // instantaneous warpS (flight/contact phase).
        const warpAvg = runWarpAtSpeed(gaitSpeed).avg;
        const prevEff = gaitRate * (prevName === 'Run_Loop' ? warpAvg : 1);
        const nextEff = heroGaitRate(resolved as 'Walk_Loop' | 'Run_Loop',
          gaitSpeed, false) * (resolved === 'Run_Loop' ? warpAvg : 1);
        const off = gaitFadePhaseOffsetS(pd, prevEff, nd, nextEff);
        next.time = (((prev.time % pd) / pd) * nd + off) % nd;
        if (next.time < 0) next.time += nd;
      }
    }
    started.add(resolved);
    // Sitting crossfade slower (W12 Dadi re-seat); gait fades snappy.
    // Drive37 W02: Walk<->Run got .38s for the old 190->93spm
    // cadence cliff. Drive89: bridge cadences are 136->164 /
    // 161->133 now, so .38s only drifted phase .18 step and
    // kept half Walk pose for a full engage step; GAIT_FADE_S
    // .24 + phase pre-offset above (heroGait.ts).
    const gaitPair = prevName !== resolved &&
      /Walk|Run/.test(prevName) && /Walk|Run/.test(resolved);
    const fade = gaitPair ? GAIT_FADE_S
      : /Walk|Run/.test(resolved) ? .15 : /Sitting/.test(resolved) ? .45 : .3;
    // Drive32 w02 T-POSE FIX (Seth arms-out, Drive31b-03/04/08; same
    // hazard for every cast member + hero): fadeIn() schedules weight
    // 0->1 unconditionally, so (a) the first Idle after GLB load ramped
    // 0->1 with NO other action covering it, and (b) any switch whose
    // outgoing action was already disabled/finished left total weight
    // < 1 — and three's PropertyMixer blends the shortfall toward the
    // saved ORIGINAL state, i.e. the GLB rest T-pose. Fade-out-only
    // crossfade instead: the incoming clip takes weight 1 immediately
    // (enabled first — setEffectiveWeight on a faded-out/disabled
    // action reads back 0), outgoing clips decay over `fade`, and
    // PropertyMixer.accumulate normalises the >1 total, so the pose
    // still crossfades but can never blend toward rest. Rapid
    // walk<->idle toggling (collider-push speed spikes) is safe too:
    // re-selecting a mid-fade-out clip restores it to weight 1.
    next.enabled = true; next.paused = false;
    next.setEffectiveWeight(1);
    next.play();
    // Drive70 lane01: fade-out-only above makes the incoming clip
    // own half the normalised pose on the FIRST frame (weight 1 vs
    // outgoing ~1), so every gait switch snaps halfway to the new
    // clip in one frame — FK: walk->stop swing foot teleports
    // 228mm, walk-start 62-66mm, run-engage 53-71mm at 120Hz.
    // When the outgoing total is ~1 and the incoming clip is fully
    // out, a symmetric fadeIn/fadeOut keeps total weight at 1 (no
    // rest-pose shortfall) and blends the pose over `fade` instead.
    // All hazard cases keep the full-weight path: first clip after
    // load (outgoing 0), outgoing disabled/finished (< .99), and
    // rapid re-select mid-fade (incoming weight > 0 or outgoing
    // total > 1), where fadeIn would restart from 0 and dip < 1.
    let outW = 0;
    for (const a of actions.values())
      if (a !== next && a.isRunning()) outW += a.getEffectiveWeight();
    if (outW > .99 && outW < 1.01) {
      // Incoming weight before play() above: a mid-fade-out clip
      // re-selected here was running with weight > 0 — but play()
      // does not change weight, and setEffectiveWeight(1) just
      // overwrote it, so detect that case via a still-scheduled
      // fade on any OTHER action instead: outW ~1 with a second
      // fading action means a rapid A->B->C, keep full weight.
      let fading = 0;
      for (const a of actions.values())
        if (a !== next && a.isRunning()
            && a.getEffectiveWeight() < .99) fading++;
      if (!fading) next.fadeIn(fade);
    }
    // Fade out ALL other running actions, not just prev — a third action
    // left mid-fade by a rapid A->B->C switch would keep writing bones.
    for (const a of actions.values())
      if (a !== next && a.isRunning()) a.fadeOut(fade);
    current = name;
  }
  function setRate(r: number, speed?: number) {
    if (!Number.isFinite(r)) return;
    // Drive64 lane06: warp endpoints are speed-dependent
    // (heroGait runWarpAtSpeed); callers that pass no speed
    // (entry/seated/NPC) get the sprint endpoints = old law.
    gaitSpeed = Number.isFinite(speed) ? speed! : 5;
    gaitRate = Math.max(-1.3, Math.min(3.2, r)); // w55 NPC stride // w07: entry/main walk rate to 2.1 (was 1.25 cap = silent skate)
    const act = actions.get(resolved);
    // Drive68 lane02: preserve the flight warp. heroLife sets
    // act.timeScale = gaitRate * warpS AFTER mixer.update(dt)
    // inside update(), but main.ts calls setRate() BEFORE
    // update() every frame (main.ts hero.setRate -> hero.update),
    // so the old plain `= gaitRate` here overwrote the warp
    // before the mixer ever consumed it: the Drive60/63/64/67
    // flight warp never ran in game or probe (measured cadence
    // 90spm at run engage / 143 sprint vs 164/189 law, airborne
    // ~69-74% at all speeds). Multiplying the persisted warpS
    // here makes heroLife's per-frame warp target reach the
    // next mixer step; walk/idle warpS decays to 1 in heroLife.
    if (act && !/Idle/.test(resolved)) act.timeScale = gaitRate * warpS;
  }
  // w||0: a NaN would poison talkW and every bone quaternion after it.
  function setTalk(w: number) { talkTarget = Math.min(1, Math.max(0, w || 0)); }
  // ---- Drive24 W13 seated IK (Mixamo hero only) ----
  // Analytic two-bone IK in world space: minimal-rotation aim, so no
  // per-rig axis table is needed and bone roll is preserved. Every
  // touched bone is snapshotted after mixer.update() and restored
  // before the next one: constant Idle tracks are NOT rewritten by
  // the mixer (clock-spin bug), so without restore the seated pose
  // would integrate frame over frame. No finger bones on this rig:
  // grip is palm placement (hand bone origin on the grip point).
  let seated: SeatedPose | null = null;
  let seatedErrM = -1; // Drive25 w13: -1 = not seated/measured, never false-pass 0
  let contactErrM = -1; // B2 palm/sole vs grip/sole contact points
  let seatedDetailCm: Record<string, number> | null = null; // w08 per-limb cm
  const seatSnap = new Map<THREE.Object3D,
    { q: THREE.Quaternion; p: THREE.Vector3 }>();
  const SEAT_BONES = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head',
    'LeftArm', 'LeftForeArm', 'LeftHand', 'RightArm', 'RightForeArm', 'RightHand',
    'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot'];
  const _sq = new THREE.Quaternion(), _sq2 = new THREE.Quaternion(),
    _sv = new THREE.Vector3(), _sv2 = new THREE.Vector3(),
    _sv3 = new THREE.Vector3(), _sv4 = new THREE.Vector3(),
    _sv5 = new THREE.Vector3(), _sv6 = new THREE.Vector3(),
    _sv7 = new THREE.Vector3(), _sv8 = new THREE.Vector3(),
    _sv9 = new THREE.Vector3();
  function setSeated(pose: SeatedPose | null) {
    seated = pose;
    // W04: err gates only measure fully-seated; mid-entry contact
    // beats report -1, never a false-pass partial error.
    if (!pose || pose.weight < 1) {
      seatedErrM = -1; contactErrM = -1; seatedDetailCm = null; }
    if (!pose && blob) blob.visible = true;
  }
  function restoreSeated() {
    for (const [b, rec] of seatSnap) {
      b.quaternion.copy(rec.q); b.position.copy(rec.p);
    }
    seatSnap.clear();
  }
  // Rotate bone by a world-space axis/angle, blended by weight from
  // its current (clip) orientation. Exact at weight 1.
  function rotateWorld(b: THREE.Object3D | undefined, axis: THREE.Vector3,
                       angle: number, w: number) {
    if (!b || !angle || !w) return;
    _sq.setFromAxisAngle(axis, angle);
    b.getWorldQuaternion(_sq2); _sq.multiply(_sq2); // desired world quat
    if (b.parent) { b.parent.getWorldQuaternion(_sq2).invert(); _sq.premultiply(_sq2); }
    b.quaternion.slerp(_sq, w);
    b.updateMatrixWorld(true);
  }
  // B2 wrist/ankle orientation: minimal-rotation align of a bone-
  // local direction (measured on hero.glb: hand finger axis local
  // ~(0,.90,-.43), foot forward local ~(0,.87,-.49)) to a desired
  // world direction, blended by weight. Roll about that axis is
  // preserved from the clip — screenshot-gated, not solved.
  const FINGER_LOCAL = new THREE.Vector3(0, .90, -.43).normalize();
  const FOOT_LOCAL = new THREE.Vector3(0, .87, -.49).normalize();
  // Drive37 S01 palm normal in hand-bone local space, MEASURED on
  // hero.glb (drive37/S01-seated/hand-probe.py): dominant-weighted
  // hand verts in bone space, thickness = smallest PCA axis
  // (sd 7mm vs 19/22mm), palm side = thickness axis facing the
  // thigh in bind A-pose; cross(FINGER_LOCAL, width PCA axis)
  // gives (-.10,-.41,-.85)L / (-.07,-.41,-.86)R, perp to
  // FINGER_LOCAL. One constant both hands (mirror error ~2deg,
  // inside the palmAng gate). No finger bones: this orients the
  // mitten palm, it does not curl fingers.
  const PALM_LOCAL = new THREE.Vector3(-.09, -.425, -.889).normalize();
  // Full hand frame: finger axis AND palm normal (palmFrame.ts).
  // Blended by weight from clip orientation like alignDir; exact
  // at weight 1 from any clip roll.
  function alignFrame(b: THREE.Object3D | undefined,
                      finger: THREE.Vector3, palm: THREE.Vector3,
                      w: number,
                      fingerLocal = FINGER_LOCAL, palmLocal = PALM_LOCAL) {
    if (!b || !w) return;
    handFrameQuat(fingerLocal, palmLocal, finger, palm, _sq);
    if (b.parent) { b.parent.getWorldQuaternion(_sq2).invert(); _sq.premultiply(_sq2); }
    b.quaternion.slerp(_sq, w);
    b.updateMatrixWorld(true);
  }
  function alignDir(b: THREE.Object3D | undefined, localDir: THREE.Vector3,
                    desired: THREE.Vector3, w: number) {
    if (!b || !w) return;
    b.getWorldQuaternion(_sq2);
    _sv.copy(localDir).applyQuaternion(_sq2).normalize(); // current world dir
    _sv2.copy(desired).normalize();
    const dot = Math.max(-1, Math.min(1, _sv.dot(_sv2)));
    if (dot > .9995) return;
    _sv3.crossVectors(_sv, _sv2);
    if (_sv3.lengthSq() < 1e-8) return; // antiparallel: leave clip roll
    rotateWorld(b, _sv3.normalize(), Math.acos(dot), w);
  }
  // Aim bone so its child joint lands toward target (world).
  // Drive25: copy target FIRST — twoBone passes _sv2 (elbow) / _sv3
  // (clamped target) as `target`, and the old code overwrote _sv2
  // with the child position before reading it, so the upper arm/
  // thigh aimed at a garbage point and hands landed 0.13-0.38m off
  // the grips even when reach was fine. That aliasing, not the
  // sockets alone, was most of seatedErr.
  function aimBone(b: THREE.Object3D, child: THREE.Object3D,
                   target: THREE.Vector3, w: number) {
    _sv7.copy(target);
    b.getWorldPosition(_sv); child.getWorldPosition(_sv2);
    _sv2.sub(_sv).normalize(); _sv3.copy(_sv7).sub(_sv).normalize();
    _sq.setFromUnitVectors(_sv2, _sv3);
    b.getWorldQuaternion(_sq2); _sq.multiply(_sq2);
    if (b.parent) { b.parent.getWorldQuaternion(_sq2).invert(); _sq.premultiply(_sq2); }
    b.quaternion.slerp(_sq, w);
    b.updateMatrixWorld(true);
  }
  function twoBone(root: THREE.Object3D | undefined,
                   mid: THREE.Object3D | undefined,
                   end: THREE.Object3D | undefined,
                   target: THREE.Vector3, pole: THREE.Vector3, w: number,
                   reach = .98) {
    if (!root || !mid || !end) return;
    root.getWorldPosition(_sv); mid.getWorldPosition(_sv2);
    end.getWorldPosition(_sv3);
    const l1 = _sv.distanceTo(_sv2), l2 = _sv2.distanceTo(_sv3);
    // Clamp inside reach: never stretch bones. Sockets are authored
    // inside 0.98x reach, so clamp should never engage at rest steer;
    // if it does, seatedErr() exposes it instead of hiding it.
    _sv4.copy(target).sub(_sv);
    const d = Math.max(Math.abs(l1 - l2) + .001,
      Math.min(reach * (l1 + l2), _sv4.length()));
    _sv4.normalize(); // root->target direction
    const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
    const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    _sv5.copy(pole).sub(_sv); // pole direction, made perp to root->target
    _sv5.addScaledVector(_sv4, -_sv5.dot(_sv4)).normalize();
    _sv2.copy(_sv).addScaledVector(_sv4, a).addScaledVector(_sv5, h); // elbow/knee
    // aimBone clobbers _sv/_sv2/_sv3/_sv7: park root+dir in _sv8/_sv9
    // (Drive25 aliasing fix — do not "simplify" back to _sv/_sv4).
    _sv8.copy(_sv); _sv9.copy(_sv4);
    aimBone(root, mid, _sv2, w);
    _sv3.copy(_sv8).addScaledVector(_sv9, d); // clamped target
    aimBone(mid, end, _sv3, w);
  }
  function applySeated() {
    if (!seated || !bones.Hips) {
      seatedErrM = -1; contactErrM = -1; seatedDetailCm = null; return; }
    const w = Math.min(1, seated.weight);
    const wOf = (x: number | undefined) =>
      Math.max(0, Math.min(1, x ?? w));
    const wHandL = wOf(seated.handLW), wHandR = wOf(seated.handRW);
    const wFootL = wOf(seated.footLW), wFootR = wOf(seated.footRW);
    const wHips = wOf(seated.hipsW), wLean = wOf(seated.leanW);
    if (Math.max(w, wHandL, wHandR, wFootL, wFootR, wHips, wLean) <= 0)
      { seatedErrM = -1; contactErrM = -1; seatedDetailCm = null; return; }
    for (const name of SEAT_BONES) {
      const b = bones[name]; if (!b) continue;
      let rec = seatSnap.get(b);
      if (!rec) { rec = { q: new THREE.Quaternion(), p: new THREE.Vector3() };
        seatSnap.set(b, rec); }
      rec.q.copy(b.quaternion); rec.p.copy(b.position);
    }
    group.updateMatrixWorld(true);
    // Pelvis pinned to rest height (group origin is placed by main.ts
    // at seat-0.796): kills Idle hip bob/sway while seated.
    bones.Hips.position.lerp(_sv.set(0, .886, seated.hipsFwd ?? 0), wHips);
    bones.Hips.quaternion.slerp(_sq.identity(), wHips);
    bones.Hips.updateMatrixWorld(true);
    for (const n of ['Spine', 'Spine1', 'Spine2']) {
      rotateWorld(bones[n], seated.left, seated.lean / 3, wLean);
      // Torso yaws into the steer: at 32-42deg lock the far grip
      // swings past arm reach unless the far shoulder comes forward.
      rotateWorld(bones[n], seated.up, seated.torsoYaw / 3, w);
    }
    for (const n of ['Neck', 'Head']) {
      // Drive33: counter-pitch so the face is not aimed at the
      // front wheel by the spine lean (cycle headPitch<0).
      rotateWorld(bones[n], seated.left, (seated.headPitch ?? 0) / 2, w);
      rotateWorld(bones[n], seated.up, seated.headYaw / 2, w);
      rotateWorld(bones[n], seated.fwd, seated.headRoll / 2, w);
    }
    // Legs first (knees forward/up/out), then arms (elbows down/back/out).
    const pole = (t: THREE.Vector3, side: number, f: number,
                  u: number, o: number) => _sv6.copy(t)
      .addScaledVector(seated!.fwd, f).addScaledVector(seated!.up, u)
      .addScaledVector(seated!.left, side * o);
    twoBone(bones.LeftUpLeg, bones.LeftLeg, bones.LeftFoot,
      seated.footL, pole(seated.footL, 1, .5, .3, .2), wFootL);
    twoBone(bones.RightUpLeg, bones.RightLeg, bones.RightFoot,
      seated.footR, pole(seated.footR, -1, .5, .3, .2), wFootR);
    twoBone(bones.LeftArm, bones.LeftForeArm, bones.LeftHand,
      seated.handL, pole(seated.handL, 1, -.4, -.5, .3), wHandL);
    twoBone(bones.RightArm, bones.RightForeArm, bones.RightHand,
      seated.handR, pole(seated.handR, -1, -.4, -.5, .3), wHandR);
    // B2 palm/sole orientation (hands/feet were not in SEAT_BONES:
    // palm/sole angle was whatever Idle left — paddle spearing the
    // bar/rim even at err<5mm). Bar: fingers wrap down/back under
    // the tube, yawed with the visual steer. Wheel: fingers curl
    // toward the driver and wheel centre at 9/3 o'clock.
    // Drive36 w06: finger dirs come from the pose (seated.ts rotates
    // them about the steering pivot axis); no mirrored logic here.
    alignFrame(bones.LeftHand, seated.fingerL, seated.palmL, wHandL);
    alignFrame(bones.RightHand, seated.fingerR, seated.palmR, wHandR);
    const footDir = (tilt: number) => _sv4.copy(seated!.fwd)
      .multiplyScalar(Math.cos(tilt)).addScaledVector(seated!.up, Math.sin(tilt));
    alignDir(bones.LeftFoot, FOOT_LOCAL, footDir(seated.footTiltL), wFootL);
    alignDir(bones.RightFoot, FOOT_LOCAL, footDir(seated.footTiltR), wFootR);
    // B2 contact error, Drive29 w03 palm law: palm point = wrist +
    // finger axis * palmOff (Drive51 w11 per-grip offset from the
    // pose, seated.ts PALM_OFF; undefined = PALM .03) vs grip
    // contact point; sole centre (ankle - soleNormal*ANKLE_H) vs
    // sole point. Offset and seatedPose wrist target are one
    // contract — the pose carries it so they cannot drift apart.
    const palmErr = (hand: THREE.Object3D | undefined,
                     grip: THREE.Vector3, off: number | undefined) => {
      if (!hand) return -1; // w06: missing bone is unmeasured, not perfect
      hand.getWorldPosition(_sv);
      hand.getWorldQuaternion(_sq2);
      _sv.addScaledVector(_sv2.copy(FINGER_LOCAL).applyQuaternion(_sq2),
        off ?? .03);
      return _sv.distanceTo(grip);
    };
    const soleErr = (foot: THREE.Object3D | undefined, sole: THREE.Vector3,
                     tilt: number) => {
      if (!foot) return -1; // w06: as palmErr
      foot.getWorldPosition(_sv);
      // ankle sits ANKLE_H (.145, seated.ts) above sole along sole normal
      _sv.addScaledVector(_sv2.copy(seated!.up).multiplyScalar(Math.cos(tilt))
        .addScaledVector(seated!.fwd, -Math.sin(tilt)), -.145);
      return _sv.distanceTo(sole);
    };
    const pL = palmErr(bones.LeftHand, seated.gripL, seated.palmOffL);
    const pR = palmErr(bones.RightHand, seated.gripR, seated.palmOffR);
    const sL = soleErr(bones.LeftFoot, seated.soleL, seated.footTiltL);
    const sR = soleErr(bones.RightFoot, seated.soleR, seated.footTiltR);
    // Drive25: feet included — hands-only err hid the cycle bottom
    // pedal sitting 0.13m off its target at full crank.
    const wL = bones.LeftHand ? bones.LeftHand.getWorldPosition(_sv).distanceTo(seated.handL) : -1;
    const wR = bones.RightHand ? bones.RightHand.getWorldPosition(_sv).distanceTo(seated.handR) : -1;
    const aL = bones.LeftFoot ? bones.LeftFoot.getWorldPosition(_sv).distanceTo(seated.footL) : -1;
    const aR = bones.RightFoot ? bones.RightFoot.getWorldPosition(_sv).distanceTo(seated.footR) : -1;
    // w06: gates measure fully-seated only (setSeated contract); a
    // missing bone or entry-ramp weight is -1/null, never a false 0.
    if (w < 1 || Math.min(pL, pR, sL, sR, wL, wR, aL, aR) < 0) {
      seatedErrM = -1; contactErrM = -1; seatedDetailCm = null;
    } else {
      contactErrM = Math.max(pL, pR, sL, sR);
      seatedErrM = Math.max(wL, wR, aL, aR);
      const cm = (v: number) => +(v * 100).toFixed(2);
      // S01 independent orientation gate (deg): actual palm normal
      // off the solved bone vs desired. palmL/R cm above cannot see
      // roll; this can. Fully-seated target <5deg (solver exact,
      // PALM_LOCAL mirror error ~2deg is the floor).
      const ang = (hand: THREE.Object3D | undefined,
                   palm: THREE.Vector3) => hand
        ? +palmAngleDeg(hand.getWorldQuaternion(_sq2),
            PALM_LOCAL, palm).toFixed(2) : -1;
      seatedDetailCm = { palmL: cm(pL), palmR: cm(pR), soleL: cm(sL),
        soleR: cm(sR), wristL: cm(wL), wristR: cm(wR),
        ankleL: cm(aL), ankleR: cm(aR),
        palmAngL: ang(bones.LeftHand, seated.palmL),
        palmAngR: ang(bones.RightHand, seated.palmR) };
    }
    if (blob) blob.visible = w < .5; // vehicle contact shadow covers it
  }

  // ---- Drive38 P02 carry IK (hero parcel + NPC grass, both rigs) ----
  // carryPose.ts owns pose targets (character-local +X left, +Y up,
  // +Z forward — measured same convention both rigs: hero LeftArm
  // +X, NPC hand_l +X in group space, no model PI wrap on persons,
  // so NO mirrorCarryPose). This hook owns bone solving only:
  // twoBone arms (reach-clamped per rig — NPC arm sum .45-.47 m vs
  // hero .544, the free-arm hang target is past NPC reach and would
  // straight-arm clamp), full hand frame (finger+palm, S01 pattern),
  // spine lean + head counter-lean, pelvis hip drop/shift.
  // NPC hand frame MEASURED on npc-farmer/woman/dadi.glb bind pose
  // (2026-12-22 probe): finger axis local ~(0,1,.05) both hands
  // (middle-finger leaf dir in hand-bone space); palm normal local
  // L(+1,0,0) R(-1,0,0) (bind T-pose palm-down, thumb forward —
  // mirrored, unlike the hero's single PALM_LOCAL). No finger curl
  // is solved on either rig; palm placement + finger direction is
  // the grip read.
  const FINGER_LOCAL_NPC = new THREE.Vector3(0, 1, .05).normalize();
  const PALM_LOCAL_NPC_L = new THREE.Vector3(1, 0, 0);
  const PALM_LOCAL_NPC_R = new THREE.Vector3(-1, 0, 0);
  let carry: CarryPose | null = null;
  let carryWeight = 0;
  let carryErrM = -1;
  const carrySnap = new Map<THREE.Object3D,
    { q: THREE.Quaternion; p: THREE.Vector3 }>();
  const _cq = new THREE.Quaternion(), _cq2 = new THREE.Quaternion();
  const _cv = new THREE.Vector3(), _cv2 = new THREE.Vector3(),
    _cv3 = new THREE.Vector3(), _cv4 = new THREE.Vector3(),
    _cv5 = new THREE.Vector3(), _cv6 = new THREE.Vector3();
  function setCarry(pose: CarryPose | null, weight: number) {
    carry = pose;
    carryWeight = pose ? Math.max(0, Math.min(1, weight || 0)) : 0;
    if (!pose || carryWeight < 1) carryErrM = -1;
  }
  function restoreCarry() {
    for (const [b, rec] of carrySnap) {
      b.quaternion.copy(rec.q); b.position.copy(rec.p);
    }
    carrySnap.clear();
  }
  function applyCarryNow() { restoreCarry(); applyCarry(); }
  function applyCarry() {
    const w = carryBlend(carryWeight);
    if (!carry || w <= .001) { carryErrM = -1; return; }
    // Seated wins on the hero (vehicle/entry): main also forces
    // carry weight 0 there, this is the belt to that braces.
    if (seated && seated.weight > 0) { carryErrM = -1; return; }
    const heroRig = !!bones.LeftArm;
    const armL = heroRig ? [bones.LeftArm, bones.LeftForeArm, bones.LeftHand]
      : [bones.upperarm_l, bones.lowerarm_l, bones.hand_l];
    const armR = heroRig ? [bones.RightArm, bones.RightForeArm, bones.RightHand]
      : [bones.upperarm_r, bones.lowerarm_r, bones.hand_r];
    const spine = heroRig ? [bones.Spine, bones.Spine1, bones.Spine2]
      : [bones.spine_01, bones.spine_02, bones.spine_03];
    const neckHead = heroRig ? [bones.Neck, bones.Head]
      : [bones.neck_01, bones.Head];
    const pelvis = heroRig ? bones.Hips : bones.pelvis;
    if (!armL[0] || !armR[0]) { carryErrM = -1; return; } // GLB not in yet
    for (const b of [...armL, ...armR, ...spine, ...neckHead, pelvis]) {
      if (!b) continue;
      let rec = carrySnap.get(b);
      if (!rec) { rec = { q: new THREE.Quaternion(), p: new THREE.Vector3() };
        carrySnap.set(b, rec); }
      rec.q.copy(b.quaternion); rec.p.copy(b.position);
    }
    group.updateMatrixWorld(true);
    group.getWorldQuaternion(_cq);
    const left = _cv.set(1, 0, 0).applyQuaternion(_cq).clone();
    const fwd = _cv.set(0, 0, 1).applyQuaternion(_cq).clone();
    const toWorld = (v: readonly number[]) =>
      group.localToWorld(new THREE.Vector3(v[0], v[1], v[2]));
    const dirWorld = (v: readonly number[]) =>
      new THREE.Vector3(v[0], v[1], v[2]).applyQuaternion(_cq).normalize();
    // Pelvis drop/shift: offset authored group-local, converted into
    // pelvis-parent space (NPC root is Z-up, hero Hips parent is
    // identity — one conversion serves both). Snapshot above makes
    // it restore-safe; feet sink by hipDrop (no NPC leg IK exists —
    // capture-gated, 1-3.5 cm).
    if (pelvis?.parent) {
      _cv.set(carry.hipShiftX, -carry.hipDrop, 0)
        .applyQuaternion(_cq).multiplyScalar(w);
      pelvis.parent.getWorldQuaternion(_cq2).invert();
      pelvis.position.add(_cv.applyQuaternion(_cq2));
      pelvis.updateMatrixWorld(true);
    }
    // Lean split over spine, counter-lean split neck/head.
    // leanPitch + = top forward (rotate about +left), leanRoll + =
    // top toward left (rotate about fwd by -roll: +fwd rotation
    // takes +Y toward -X/right).
    for (const b of spine) {
      rotateWorld(b, left, carry.leanPitch / 3, w);
      rotateWorld(b, fwd, -carry.leanRoll / 3, w);
    }
    for (const b of neckHead) {
      rotateWorld(b, left, carry.headPitch / 2, w);
      rotateWorld(b, fwd, -carry.headRoll / 2, w);
    }
    group.updateMatrixWorld(true);
    // Arms: reach-clamp target to .96x measured arm sum so the
    // elbow keeps a soft bend on the shorter NPC arm (hero parcel
    // targets .48-.52 vs .522 clamp: untouched).
    const solveArm = (arm: (THREE.Object3D | undefined)[],
                      hand: readonly number[], pole: readonly number[]) => {
      const target = toWorld(hand);
      if (arm[0] && arm[1] && arm[2]) {
        arm[0].getWorldPosition(_cv2); arm[1].getWorldPosition(_cv3);
        arm[2].getWorldPosition(_cv4);
        const reach = .96 * (_cv2.distanceTo(_cv3) + _cv3.distanceTo(_cv4));
        _cv5.copy(target).sub(_cv2);
        if (_cv5.length() > reach)
          target.copy(_cv2).addScaledVector(_cv5.normalize(), reach);
      }
      // Iterate: NPC bulk applies non-uniform bone scale, which
      // shears the world matrices twoBone's pure-rotation aim
      // assumes — one pass left the grip hand 42-54 mm off target
      // (carryWiring.test, real GLBs); re-aiming from the solved
      // positions converges under the shear. Hero (no bulk) is
      // exact on pass 1, extra passes are no-ops there. Woman
      // grass-head: walk-clip shoulder sits at y~1.14 (pose was
      // authored on hero FK 1.33), authored hand target is past
      // her .449 m arm — the .96 reach clamp above lands the palm
      // on the bundle's lower side instead of straight-arming.
      for (let i = 0; i < 4; i++)
        twoBone(arm[0], arm[1], arm[2], target, toWorld(pole), w);
      return target;
    };
    const tgtL = solveArm(armL, carry.handL, carry.poleL);
    const tgtR = solveArm(armR, carry.handR, carry.poleR);
    // Wrist frame: finger + palm, per-rig measured locals.
    const fingerLocal = heroRig ? FINGER_LOCAL : FINGER_LOCAL_NPC;
    for (let i = 0; i < 2; i++) { // bulk shear, as solveArm above
      alignFrame(armL[2], dirWorld(carry.fingerL), dirWorld(carry.palmL), w,
        fingerLocal, heroRig ? PALM_LOCAL : PALM_LOCAL_NPC_L);
      alignFrame(armR[2], dirWorld(carry.fingerR), dirWorld(carry.palmR), w,
        fingerLocal, heroRig ? PALM_LOCAL : PALM_LOCAL_NPC_R);
    }
    // Grip error off the solved bones (never the IK target alone):
    // palm centre vs grip point, grip hands only, full weight only.
    if (carryWeight < 1) { carryErrM = -1; return; }
    const gripErr = (hand: THREE.Object3D | undefined,
                     target: THREE.Vector3,
                     finger: readonly number[]) => {
      if (!hand) return -1;
      hand.getWorldPosition(_cv6);
      hand.getWorldQuaternion(_cq2);
      _cv6.addScaledVector(
        _cv2.copy(fingerLocal).applyQuaternion(_cq2), .03);
      return _cv6.distanceTo(
        _cv3.copy(target).addScaledVector(dirWorld(finger), .03));
    };
    const errs: number[] = [];
    if (carry.gripL) errs.push(gripErr(armL[2], tgtL, carry.fingerL));
    if (carry.gripR) errs.push(gripErr(armR[2], tgtR, carry.fingerR));
    carryErrM = errs.length && Math.min(...errs) >= 0
      ? Math.max(...errs) : -1;
  }

  // ---- Drive32 w45 ground foot IK (walk hover/burial, v11) ----
  // v11 measured on skinned verts (lift 12mm): walk stance sole
  // heel +5 -> mid-stance bump +29 -> toe-plant -17/-22mm. No single
  // lift fixes a 46mm sole-curve swing; the clip's foot roll is the
  // defect. Fix: plant the stance sole on the ground plane through
  // the group origin (main.ts now puts group origin ON the ground,
  // lift 0). Plane normal is the SLOPE normal via setGroundTilt(),
  // not group up: group rotation also carries cruise lean/bank,
  // and lean .045 x foot-forward .22m inflated sprint soleDist by
  // 10mm (planted the toe 10mm under). Default tilt 0 = world up.
  // Per foot: exact sole-low from the
  // skinned verts dominant-boned Foot|ToeBase (378 verts, collected
  // at load; a greedy bone-space sample-point fit was tried first
  // and mispredicted sprint toe-flex by 10mm — mixed skin weights
  // move sole verts relative to either bone frame, w45 debug-run),
  // ankle target shifted along group up by
  // -soleDist, two-bone IK at reach .999 (stance leg is ~98%
  // extended; seated .98 clamp would strand the ankle ~10mm short),
  // foot world orientation restored so clip foot roll is preserved.
  // Weight = sole-height band (full <20mm, off >32mm) x ankle-height
  // band (full <.205m, off >.245m): the ankle gate is what separates
  // stance (ankle .12-.20m incl. toe-off rise) from swing (ankle
  // .24-.33m while
  // the sole transits the same heights) — height alone pulled the
  // descending swing foot down 9mm past leg reach. Mid-stance plant
  // still over-reaches by ~3.4mm (hip too high for a straight leg +
  // 17mm ankle drop), so the pelvis drops by the over-reach +3mm
  // margin (cap 12mm, walk-only in practice; idle/run need none).
  // Stateless: weight is a continuous function of clip pose, so
  // gait crossfades/reverse need no contact latch. Snapshot/restore
  // like seated IK (constant tracks are not rewritten by the mixer).
  const groundSnap = new Map<THREE.Object3D,
    { q: THREE.Quaternion; p: THREE.Vector3 }>();
  const _gq = new THREE.Quaternion(), _gq2 = new THREE.Quaternion();
  const _gEuler = new THREE.Euler();
  let groundPitch = 0, groundRoll = 0; // w45 slope tilt, setGroundTilt()
  let footIkEnabled = true; // Drive61 wF airborne/mantle gate
  // Drive79 laneE: fade the IK correction in/out (~45ms out,
  // ~70ms in) instead of a one-frame release/re-latch pop at
  // takeoff/landing. main.ts finally drives the gate (it never
  // called setFootIkEnabled: plant lock ran through every jump).
  let ikFade = 1;
  // Drive37 W01: stance plant lock per foot (heroFootplant.ts). The
  // w45 IK only corrected sole HEIGHT; ankle XZ followed the clip's
  // sinusoidal stance sweep (0 -> 1.9 -> 0 m/s walk), so the planted
  // foot surged/skated even at perfect average rate. Latch XZ at
  // contact, IK to the world plant point, release on lift.
  const plants = [createPlant(), createPlant()];
  // Drive42 w07: previous ankle-relative-to-origin / origin XZ for
  // the plant latch sweep test (heroFootplant PlantObs).
  const prevAnkleRel: ({ x: number; z: number } | null)[] = [null, null];
  let prevOrg: { x: number; z: number } | null = null;
  const _gv = new THREE.Vector3(), _gv2 = new THREE.Vector3(),
    _gv3 = new THREE.Vector3(), _gv4 = new THREE.Vector3(),
    _gm = new THREE.Matrix4(), _gUp = new THREE.Vector3(),
    _gFwd = new THREE.Vector3(), _gOrg = new THREE.Vector3();
  function restoreGround() {
    for (const [b, rec] of groundSnap) {
      b.quaternion.copy(rec.q); b.position.copy(rec.p);
    }
    groundSnap.clear();
  }
  function applyGroundFootIK(dt = 1 / 60) {
    if (!bones.Hips || !bones.LeftFoot || !bones.RightFoot || !soleVerts.length) return;
    const gaitClip = /Idle|Walk|Run/.test(resolved);
    ikFade += ((footIkEnabled ? 1 : 0) - ikFade)
      * Math.min(1, dt * (footIkEnabled ? 14 : 22));
    if (ikFade < .01 && !footIkEnabled) ikFade = 0;
    if ((!footIkEnabled && ikFade <= 0) || !gaitClip || (seated && Math.max(seated.weight, seated.handLW ?? 0,
        seated.handRW ?? 0, seated.footLW ?? 0, seated.footRW ?? 0) > .01)) {
      // Entry/exit/seated contact beats own the legs; release plants
      // so a stale latch cannot yank the first standing frame.
      for (const pl of plants) stepPlant(pl, { ankleX: pl.x, ankleZ: pl.z,
        soleDist: 1, ankleDist: 1, orgX: pl.x, orgZ: pl.z,
        ankleFwdVel: 0, originFwdVel: 0, hipX: pl.x, hipZ: pl.z, dt,
        enabled: false });
      prevAnkleRel[0] = prevAnkleRel[1] = null; prevOrg = null;
      return;
    }
    group.updateMatrixWorld(true);
    const e = group.matrixWorld.elements;
    _gFwd.set(e[8], e[9], e[10]).normalize();
    const yaw = Math.atan2(_gFwd.x, _gFwd.z);
    _gUp.set(0, 1, 0).applyQuaternion(_gq.setFromEuler(
      _gEuler.set(groundPitch, yaw, groundRoll, 'YXZ')));
    group.getWorldPosition(_gOrg);
    const band = (x: number, full: number, off: number) => {
      const t = Math.max(0, Math.min(1, (off - x) / (off - full)));
      return t * t * (3 - 2 * t);
    };
    type Leg = { up: string; mid: string; foot: string;
      target: THREE.Vector3; pole: THREE.Vector3; w: number;
      lift: number };
    const legs: Leg[] = [];
    let pelvisDrop = 0;
    // exact skinned sole-low per side (see header)
    const soleLow = [Infinity, Infinity];
    const seenMesh = new Set<THREE.SkinnedMesh>();
    for (const sv of soleVerts) {
      if (!seenMesh.has(sv.m)) { seenMesh.add(sv.m); sv.m.skeleton.update(); }
      const pos = sv.m.geometry.attributes.position;
      const si = sv.m.geometry.attributes.skinIndex;
      const sw = sv.m.geometry.attributes.skinWeight;
      _gv2.fromBufferAttribute(pos, sv.i).applyMatrix4(sv.m.bindMatrix);
      _gv3.set(0, 0, 0);
      for (let k = 0; k < 4; k++) {
        const wt = sw.getComponent(sv.i, k); if (!wt) continue;
        _gm.fromArray(sv.m.skeleton.boneMatrices, si.getComponent(sv.i, k) * 16);
        _gv3.addScaledVector(_gv4.copy(_gv2).applyMatrix4(_gm), wt);
      }
      _gv3.applyMatrix4(sv.m.bindMatrixInverse).applyMatrix4(sv.m.matrixWorld);
      const d = _gv3.sub(_gOrg).dot(_gUp);
      if (d < soleLow[sv.side]) soleLow[sv.side] = d;
    }
    for (const [pre, side] of [['Left', 0], ['Right', 1]] as const) {
      const foot = bones[pre + 'Foot']!;
      foot.getWorldPosition(_gv);
      const ankleDist = _gv.clone().sub(_gOrg).dot(_gUp);
      const soleDist = soleLow[side];
      if (!isFinite(soleDist)) continue;
      const w = band(soleDist, .020, .032) * band(ankleDist, .205, .245);
      // Drive42 w07 sweep velocities (heading frame, finite diff).
      const fl = Math.hypot(_gFwd.x, _gFwd.z) || 1;
      const fx = _gFwd.x / fl, fz = _gFwd.z / fl;
      const originFwdVel = prevOrg && dt > 0
        ? ((_gOrg.x - prevOrg.x) * fx + (_gOrg.z - prevOrg.z) * fz) / dt : 0;
      if (side === 1) prevOrg = { x: _gOrg.x, z: _gOrg.z };
      const relX = _gv.x - _gOrg.x, relZ = _gv.z - _gOrg.z;
      const prevRel = prevAnkleRel[side];
      const ankleFwdVel = prevRel && dt > 0
        ? ((relX - prevRel.x) * fx + (relZ - prevRel.z) * fz) / dt : 0;
      prevAnkleRel[side] = { x: relX, z: relZ };
      const hip = bones[pre + 'UpLeg']!.getWorldPosition(new THREE.Vector3());
      // W01 plant lock (world XZ; slope/step Y stays on the w45 plane
      // correction below, plant point itself is height-free).
      const plant = stepPlant(plants[side], { ankleX: _gv.x,
        ankleZ: _gv.z, soleDist, ankleDist, orgX: _gOrg.x,
        orgZ: _gOrg.z, ankleFwdVel, originFwdVel,
        hipX: hip.x, hipZ: hip.z, dt, enabled: footIkEnabled,
        hipDist: hip.clone().sub(_gOrg).dot(_gUp) }); // Drive79/94
      // Drive42 w07: height-band Y correction only in real contact.
      // Late swing transits sole 7-15mm / ankle <.21 with band w=1,
      // so the old max(w, plant.w) pulled the swinging foot down to
      // the ground (toe scrape) and ran leg IK to a no-op target
      // with a forward pole (knee twist) through swing.
      const sweeping = Math.abs(originFwdVel) < .08
        ? Math.abs(ankleFwdVel) < .4
        : ankleFwdVel * originFwdVel < 0;
      const contactW = (plant.planted || sweeping
        ? Math.max(w, plant.w) : plant.w) * ikFade; // Drive79 fade
      if (contactW <= .01 && plant.w <= .01) continue;
      // Y: band weight alone left +29mm mid-stance hover at w~.16
      // (corr -4.5mm); a latched plant takes the full correction.
      const corr = Math.max(-.04, Math.min(.04, -contactW * soleDist));
      const target = _gv.clone().addScaledVector(_gUp, corr);
      // Drive79: blend plant XZ toward the clip ankle by ikFade
      // so takeoff release / landing re-latch cannot snap.
      target.x = _gv.x + (plant.targetX - _gv.x) * ikFade;
      target.z = _gv.z + (plant.targetZ - _gv.z) * ikFade;
      // Drive71 lane02: lifted adjustment step (heroFootplant
      // gather arc). Sole is measured from the pure clip pose
      // each frame, so raising the IK target cannot feed back
      // into the latch bands. Arbitrated below so both feet
      // never lift at once (a hop): the smaller step keeps its
      // XZ gather but stays grounded.
      if (plant.lift > 0) target.addScaledVector(_gUp, plant.lift * ikFade);
      const knee = bones[pre + 'Leg']!.getWorldPosition(new THREE.Vector3());
      const reachLen = hip.distanceTo(knee) + knee.distanceTo(_gv);
      pelvisDrop = Math.max(pelvisDrop,
        Math.min(.012, hip.distanceTo(target) - reachLen + .003));
      legs.push({ up: pre + 'UpLeg', mid: pre + 'Leg', foot: pre + 'Foot',
        target, lift: plant.lift,
        pole: knee.addScaledVector(_gFwd, .25), w: 1 });
    }
    if (!legs.length) return;
    if (legs.length === 2 && legs[0].lift > .004 && legs[1].lift > .004) {
      const small = legs[0].lift < legs[1].lift ? legs[0] : legs[1];
      small.target.addScaledVector(_gUp, -small.lift);
      small.lift = 0;
    }
    for (const name of ['Hips', 'LeftUpLeg', 'LeftLeg', 'LeftFoot',
        'RightUpLeg', 'RightLeg', 'RightFoot']) {
      const b = bones[name]; if (!b) continue;
      let rec = groundSnap.get(b);
      if (!rec) { rec = { q: new THREE.Quaternion(), p: new THREE.Vector3() };
        groundSnap.set(b, rec); }
      rec.q.copy(b.quaternion); rec.p.copy(b.position);
    }
    if (pelvisDrop > 0) {
      // Hips parent space is identity-ish (Mixamo): local -Y is down
      // the group up axis closely enough for a <=12mm drop; the IK
      // targets are world-space, so residual axis error is absorbed.
      bones.Hips.position.y -= pelvisDrop;
      bones.Hips.updateMatrixWorld(true);
    }
    for (const leg of legs) {
      const foot = bones[leg.foot]!;
      foot.getWorldQuaternion(_gq); // clip foot roll, restored below
      twoBone(bones[leg.up], bones[leg.mid], foot, leg.target, leg.pole,
        leg.w, .999);
      if (foot.parent) {
        foot.parent.getWorldQuaternion(_gq2).invert();
        foot.quaternion.copy(_gq2.multiply(_gq));
        foot.updateMatrixWorld(true);
      }
    }
  }
  // Clock-spin fix: record composed procedural offsets (pre/post parts
  // separately) + pelvis position delta; undo before next mixer.update.
  const offsetRec = new Map<THREE.Object3D,
    { pre: THREE.Quaternion; post: THREE.Quaternion }>();
  let pelvisDelta: [number, number] | null = null; // [dx, dz] applied
  // Drive28 B4: hero Hips translation [dx, dy] (Mixamo Hips parent is
  // identity: X = character left, Y = up). Same snapshot/undo contract
  // as pelvisDelta: applySeated() snapshots clip+life, restoreSeated()
  // puts it back, undoOffsets() strips it to the pure clip pose.
  let heroPelvisDelta: [number, number] | null = null;
  function boneRot(b: THREE.Object3D | undefined, x: number, y: number,
                   z: number, angle: number, pre = true) {
    if (!b || !angle) return;
    _q.setFromAxisAngle(_axis.set(x, y, z), angle);
    let rec = offsetRec.get(b);
    if (!rec) {
      rec = { pre: new THREE.Quaternion(), post: new THREE.Quaternion() };
      offsetRec.set(b, rec);
    }
    if (pre) { b.quaternion.premultiply(_q); rec.pre.premultiply(_q); }
    else { b.quaternion.multiply(_q); rec.post.multiply(_q); }
  }
  function undoOffsets() {
    for (const [b, rec] of offsetRec) {
      b.quaternion.premultiply(rec.pre.invert());
      b.quaternion.multiply(rec.post.invert());
    }
    offsetRec.clear();
    if (pelvisDelta && bones.pelvis) {
      bones.pelvis.position.x -= pelvisDelta[0];
      bones.pelvis.position.z -= pelvisDelta[1];
    }
    pelvisDelta = null;
    if (heroPelvisDelta && bones.Hips) {
      bones.Hips.position.x -= heroPelvisDelta[0];
      bones.Hips.position.y -= heroPelvisDelta[1];
    }
    heroPelvisDelta = null;
  }
  // Drive25 W11 Patch B: Mixamo hero procedural life (breath / weight
  // shift / look-around / arm sway / talk gesture), mirrored amplitudes
  // from the Quaternius NPC layer below. Ordering contract: called after
  // mixer.update(), before applySeated(). All offsets go through
  // boneRot/offsetRec, so next frame restoreSeated() (clip+offset
  // snapshot) then undoOffsets() strips them back to the pure clip pose
  // — clock-spin invariant composes with W13 seated IK. Never write hero
  // bones outside boneRot here.
  // Axes FK-probed on hero.glb rest pose 2026-12-20 (parent-space
  // premultiply, hero faces +Z, Left = +X): trunk X+ pitches top forward
  // (+Z), Z+ rolls top toward -X; arm swing is Y (LeftArm Y- / RightArm
  // Y+ = elbow forward, so same-sign Y- swings arms opposite); elbow
  // flex is Z (LeftForeArm Z- / RightForeArm Z+ = hand up/forward).
  // W11 spec's arm "pitch X" was wrong for this rig — X abducts.
  // Drive28 B4 state: breath phase is INTEGRATED (period shortens with
  // exertion; a t*rate sine would jump phase when the rate changes),
  // exertion 0 rested .. 1 panting after a sprint.
  let breathPhase = phase;
  let exert = 0;
  let cyS = 0; // Drive45 w03 counter-yaw followed phase (tau 45ms)
  let leanRunW = 0; // Drive183 G6 movement P0-3 lean rate limit
  let warpS = 1; // Drive60 w01 flight warp, smoothed (tau 30ms)
  let jcAir = 0, jcVy = 0, jcCrouch = 0, jcLand = 0, jcSpeed = 0; // Drive60 w01; Drive79 air-pose speed
  let punchPoseStored: PunchPose | null = null; // Drive79 laneP
  let hitPoseStored: HitReactPose | null = null;
  // Drive79 laneP hero punch layer. Axes are the FK-probed
  // heroLife signs: arm lift L Y- / R Y+, elbow flex L Z- /
  // R Z+, abduct X+ both, forearm twist Y mirrored. Trunk yaw
  // splits hip/spine so the pelvis leads and shoulders follow
  // (punch.ts already lags the channels; splitting here keeps
  // any single bone from doing the whole rotation = robot).
  function applyPunchPose() {
    const p = punchPoseStored;
    if (!p || p.weight < .01 || seated) return;
    const w = p.weight;
    boneRot(bones.Hips, 0, 1, 0, p.hipYaw * w);
    boneRot(bones.Spine, 0, 1, 0, (p.shoulderYaw - p.hipYaw) * .35 * w);
    boneRot(bones.Spine1, 0, 1, 0, (p.shoulderYaw - p.hipYaw) * .35 * w);
    boneRot(bones.Spine2, 0, 1, 0, (p.shoulderYaw - p.hipYaw) * .30 * w);
    boneRot(bones.Spine, 1, 0, 0, p.spinePitch * .4 * w);
    boneRot(bones.Spine1, 1, 0, 0, p.spinePitch * .35 * w);
    boneRot(bones.Spine2, 1, 0, 0, p.spinePitch * .25 * w);
    boneRot(bones.Spine1, 0, 0, 1, p.spineRoll * w);
    boneRot(bones.Neck, 0, 1, 0, p.headYaw * .5 * w);
    boneRot(bones.Head, 0, 1, 0, p.headYaw * .5 * w);
    boneRot(bones.Head, 1, 0, 0, .10 * p.guardW * w); // chin tuck
    if (bones.Hips) {
      heroPelvisDelta = [(heroPelvisDelta?.[0] ?? 0)
        + p.pelvisShiftM * w,
        (heroPelvisDelta?.[1] ?? 0) - p.pelvisDropM * w];
      bones.Hips.position.x += p.pelvisShiftM * w;
      bones.Hips.position.y -= p.pelvisDropM * w;
    }
    // Knees soften under the weight transfer; ground foot IK
    // (runs after heroLife) re-plants the soles.
    boneRot(bones.LeftUpLeg, 1, 0, 0, -p.kneeLead * .55 * w);
    boneRot(bones.LeftLeg, 1, 0, 0, p.kneeLead * .8 * w);
    boneRot(bones.RightUpLeg, 1, 0, 0, -p.kneeRear * .55 * w);
    boneRot(bones.RightLeg, 1, 0, 0, p.kneeRear * .8 * w);
    // Drive126 M5: rear heel pivot — excess over guard .25 only,
    // +X toes-down (heelRear was authored, applied nowhere).
    boneRot(bones.RightFoot, 1, 0, 0,
      Math.max(0, p.heelRear - .25) / .75 * .38 * w);
    const arm = (pre: string, a: PunchPose['armL'], sgn: number) => {
      boneRot(bones[pre + 'Arm'], 0, 1, 0, sgn * a.lift * w);
      boneRot(bones[pre + 'Arm'], 1, 0, 0, a.abduct * w);
      boneRot(bones[pre + 'ForeArm'], 0, 0, 1, -sgn * a.flex * w);
      boneRot(bones[pre + 'ForeArm'], 0, 1, 0, -sgn * a.pronate * w);
      // Clavicle protraction toward the punch (shoulder reach).
      boneRot(bones[pre + 'Shoulder'], 0, 1, 0,
        sgn * Math.max(0, a.lift - .7) * .18 * w);
    };
    arm('Left', p.armL, -1); arm('Right', p.armR, 1);
  }
  // Drive79 laneP NPC hit reaction. Quaternius axes from the
  // idle layer: upperarm/lowerarm +X forward/flex (post-multiply
  // false), spine/head premultiply parent-space.
  function applyHitReact() {
    const p = hitPoseStored;
    if (!p || p.weight < .01) return;
    const w = p.weight;
    boneRot(bones.spine_01, 1, 0, 0, p.spinePitch * .4 * w);
    boneRot(bones.spine_02, 1, 0, 0, p.spinePitch * .35 * w);
    boneRot(bones.spine_03, 1, 0, 0, p.spinePitch * .25 * w);
    boneRot(bones.spine_02, 0, 0, 1, p.spineRoll * w);
    boneRot(bones.neck_01, 1, 0, 0, p.headPitch * .45 * w);
    boneRot(bones.Head, 1, 0, 0, p.headPitch * .55 * w);
    boneRot(bones.neck_01, 0, 1, 0, p.headYaw * .5 * w);
    boneRot(bones.Head, 0, 1, 0, p.headYaw * .5 * w);
    for (const s of ['l', 'r']) {
      boneRot(bones['upperarm_' + s], 1, 0, 0, p.armLift * w, false);
      boneRot(bones['lowerarm_' + s], 1, 0, 0, p.armFlex * w, false);
    }
    if (bones.pelvis && p.pelvisDropM) {
      pelvisDelta = [pelvisDelta?.[0] ?? 0,
        (pelvisDelta?.[1] ?? 0) - p.pelvisDropM * w];
      bones.pelvis.position.z -= p.pelvisDropM * w; // root Z = up
    }
  }
  function heroLife(dt: number) {
    const act = actions.get(resolved);
    if (!act?.isRunning()) return; // no clip writing bones: offsets would stack
    // dt is REAL frame dt (update() passes realDt): gait rate lives in
    // mixer timeScale only. Before B4 this got stride-scaled/negative
    // dt from main.ts, so breath froze in reverse and stretched with
    // gait (Drive27 w13).
    const d = Math.min(Math.max(dt, 0), .05);
    t += d;
    talkW += (talkTarget - talkW) * Math.min(1, d * 3.5);
    const seatW = seated ? Math.min(1, Math.max(0, seated.weight)) : 0;
    // Seated: IK owns arms/legs/head (hands on grips — sway would read as
    // grip slip during the entry ramp). Life fades with seat weight;
    // breath alone survives at half depth under the lean. Clavicle
    // breath moves the shoulder root and seated IK re-aims the arms to
    // the grips every frame, so hands stay planted (no grip shimmer).
    const lifeAmp = 1 - seatW;
    const idleTarget = seatW > .5 ? 0 : /Idle/.test(resolved) ? 1 : 0;
    // Drive37 W02: settle INTO idle slowly (weight-shift/arm life
    // fades in over ~0.6s after the final plant), leave fast so
    // the first step is never fighting idle sway.
    idleW += (idleTarget - idleW) *
      Math.min(1, d * (idleTarget > idleW ? 1.6 : 4));
    // Drive79 laneP: punch layer owns arms/trunk; idle sway,
    // strap dwell and talk gesture fade under it (breath stays).
    const amp = idleW * lifeAmp
      * (1 - .85 * (punchPoseStored?.weight ?? 0));
    // Exertion/recovery: sprint drives breath deep+fast, stopping
    // recovers over ~6-10 s (tau 2.6 s decay), walk is a mild load.
    const exertTarget = seatW > .5 ? 0
      : /Run/.test(resolved) ? 1 : /Walk/.test(resolved) ? .3 : 0;
    exert += (exertTarget - exert) *
      Math.min(1, d * (exertTarget > exert ? .18 : .38));
    breathPhase += d * Math.PI * 2 / (breathPeriod / (1 + .85 * exert));
    // Asymmetric breath (inhale quicker than exhale), not a pure sine
    // beating against the idle clip.
    const breath = (Math.sin(breathPhase) +
      .18 * Math.sin(2 * breathPhase)) / 1.08;
    // Drive37 W02: breath respects seated IK reach headroom.
    // Tractor far palm .525m vs .533 clamp = 8mm; fixed half-depth
    // breath + Idle shoulder shift could eat it at some phase and
    // detach/snap the far hand while contactErr read ~0. Scale by
    // min headroom (hand target vs .98x arm reach), floor .15.
    let reachScale = 1;
    if (seated && seatW > .01) {
      let headroom = Infinity;
      for (const [pre, hand] of [['Left', seated.handL],
          ['Right', seated.handR]] as const) {
        const arm = bones[pre + 'Arm'], fore = bones[pre + 'ForeArm'],
          wrist = bones[pre + 'Hand'];
        if (!arm || !fore || !wrist) continue;
        arm.getWorldPosition(_sv); fore.getWorldPosition(_sv2);
        wrist.getWorldPosition(_sv3);
        const reach = .98 * (_sv.distanceTo(_sv2) +
          _sv2.distanceTo(_sv3));
        headroom = Math.min(headroom, reach - _sv.distanceTo(hand));
      }
      if (isFinite(headroom)) reachScale =
        1 - seatW + seatW * breathScaleFor(headroom);
    }
    const bAmp = (.35 + .65 * idleW) * (1 - .5 * seatW) *
      (1 + .8 * exert) * reachScale;
    boneRot(bones.Spine, 1, 0, 0, .008 * breath * bAmp);
    boneRot(bones.Spine1, 1, 0, 0, .018 * breath * bAmp);
    boneRot(bones.Spine2, 1, 0, 0, .014 * breath * bAmp);
    // Clavicles rise on the inhale (Z+ lifts the left arm root, drops
    // the right — FK-probed on hero.glb rest pose, so signs mirror),
    // arms breathe out with the chest (X+ abducts both sides).
    boneRot(bones.LeftShoulder, 0, 0, 1, .022 * breath * bAmp);
    boneRot(bones.RightShoulder, 0, 0, 1, -.022 * breath * bAmp);
    boneRot(bones.LeftArm, 1, 0, 0, .02 * breath * bAmp * lifeAmp);
    boneRot(bones.RightArm, 1, 0, 0, .02 * breath * bAmp * lifeAmp);
    boneRot(bones.Neck, 1, 0, 0, -.01 * breath * bAmp);
    boneRot(bones.Head, 1, 0, 0, .015 * exert * breath); // panting nod
    // Weight-shift phase + blob shadow follow the mass every frame
    // (before B4 the blob froze at its last idle offset while walking).
    const raw = Math.sin(t * Math.PI * 2 / shiftPeriod + phase * 1.7);
    const shift = Math.tanh(raw * 1.7) / Math.tanh(1.7); // -1..1, with dwell
    if (blob) blob.position.x = .02 * shift * amp;
    // Drive43 w01 walk/run life (drive42b walk flaws 3+5): before
    // the idle early-out or walkers never see it. Arm equalisation
    // is phase-free (heroArmBoost reads the clip's own hand offsets;
    // offsets were undone before mixer.update, so this measures the
    // pure clip pose, no feedback). Excluded while carrying (carry
    // IK owns the arms, applied after heroLife) and seated
    // (lifeAmp). Pelvis lateral shift toward the stance (lower)
    // foot +-8mm + counter-yaw; ground foot IK runs after heroLife
    // and absorbs the foot drift. Spine lean is the small component
    // main.ts group tilt does not provide (heroLean law).
    if ((resolved === 'Walk_Loop' || resolved === 'Run_Loop') &&
        lifeAmp > .01 && bones.Hips && bones.LeftHand &&
        bones.RightHand) {
      // Drive65 laneE: split weights (heroGaitWeights) — the old
      // single (1-carryWeight) gate killed warp/leg/pelvis laws
      // while carrying, so the delivery run floated at 82%
      // airborne / 129spm. Legs+warp full, arms carry-IK-owned.
      const gw = heroGaitWeights(idleW, lifeAmp, carryWeight);
      const w = gw.leg, wArm = gw.arm, wTrunk = gw.trunk;
      if (w > .01) {
        group.updateMatrixWorld(true);
        bones.Hips.getWorldPosition(_sv);
        bones.LeftHand.getWorldPosition(_sv2);
        bones.RightHand.getWorldPosition(_sv3);
        group.getWorldQuaternion(_sq).invert();
        const zL = _sv2.sub(_sv).applyQuaternion(_sq).z;
        const zR = _sv3.sub(_sv).applyQuaternion(_sq).z;
        // Drive58 w06 duck-walk measurement, pure clip pose
        // (offsets undone before mixer, nothing applied yet):
        // per foot ankle height above group origin, toe pitch,
        // ankle fore-aft vs hips — all group space, heading-safe.
        const legMeas: { ankleH: number; toePitch: number;
          ankleZrel: number; toeH: number }[] = [];
        let hipsRelX = 0, hipsRelY = .872; // Drive60 sway / Drive66 bob measure
        if (bones.LeftFoot && bones.RightFoot &&
            bones.LeftToeBase && bones.RightToeBase) {
          group.getWorldPosition(_sv6);
          const hipsRel = _sv9.copy(_sv).sub(_sv6)
            .applyQuaternion(_sq);
          const hipsZ = hipsRel.z; hipsRelX = hipsRel.x;
          hipsRelY = hipsRel.y;
          for (const pre of ['Left', 'Right']) {
            bones[pre + 'Foot']!.getWorldPosition(_sv7);
            bones[pre + 'ToeBase']!.getWorldPosition(_sv8);
            _sv7.sub(_sv6).applyQuaternion(_sq);
            _sv8.sub(_sv6).applyQuaternion(_sq);
            legMeas.push({ ankleH: _sv7.y, toeH: _sv8.y,
              toePitch: Math.atan2(_sv8.y - _sv7.y,
                Math.hypot(_sv8.x - _sv7.x, _sv8.z - _sv7.z)),
              ankleZrel: _sv7.z - hipsZ });
          }
        }
        // Drive60 w01 flight-phase warp: Run action timeScale
        // = gaitRate * warp (Drive63: flight 1.60 / contact .80, smoothed
        // tau 30ms so phase transitions never judder). Drive68
        // lane02: setRate() (called by main.ts BEFORE update)
        // now multiplies the persisted warpS instead of
        // overwriting it — before that fix this warp was dead
        // code in game. Walk/idle: warpS decays to 1.
        if (resolved === 'Run_Loop' && legMeas.length === 2 &&
            gaitRate > 0) {
          // Drive68 lane02: toe-height gate (ankle band never
          // opened on this clip — see heroFlightWarp).
          const target = heroFlightWarp(legMeas[0].toeH,
            legMeas[1].toeH, gaitSpeed);
          // Drive93 lane-run: tau .03 -> RUN_WARP_TAU_S .015
          // (30ms lag vs ~110-160ms contact kept warp near
          // flight value through early stance; heroGait).
          warpS += (target - warpS)
            * (1 - Math.exp(-d / RUN_WARP_TAU_S));
          act.timeScale = gaitRate * warpS;
        } else warpS += (1 - warpS)
          * (1 - Math.exp(-d / RUN_WARP_TAU_S));
        // Drive44 w03 thorax counter-rotation (walk + run): clip
        // shoulder yaw is 1.1deg pp vs pelvis 14deg pp — frozen
        // square shoulders. Replaces Drive43 Hips/Spine2 yaw,
        // which netted ~+-0.55deg and rotated with the pelvis
        // (sign FK-verified, see heroCounterYaw). Neck counter-
        // yaws half so the head keeps facing travel. While
        // trunk weight is 40% while carrying (load stabilises;
        // thorax yaw would swing the parcel grip frame).
        // Drive45 w03 follow-through: cyS trails the hand-
        // differential phase (tau 45ms) so hips/shoulders follow
        // through the cycle; scalar state only, offsets still go
        // through boneRot/undoOffsets (no clock-spin accumulation).
        cyS += (counterYawPhase(zL, zR, gaitRate,
          resolved === 'Run_Loop') - cyS) * (1 - Math.exp(-d / .045));
        const cy = heroCounterYaw(zL, zR, gaitRate,
          resolved === 'Run_Loop', cyS);
        boneRot(bones.Hips, 0, 1, 0, cy.hips * wTrunk);
        boneRot(bones.Spine, 0, 1, 0, cy.spine * wTrunk);
        boneRot(bones.Spine1, 0, 1, 0, cy.spine1 * wTrunk);
        boneRot(bones.Spine2, 0, 1, 0, cy.spine2 * wTrunk);
        boneRot(bones.Neck, 0, 1, 0, cy.neck * wTrunk);
        // Drive46 w04 counter-roll: clip shoulders/head seesaw
        // rigidly with the pelvis (8.1deg pp, corr +.99 walk).
        // Measure pure-clip pelvis roll in group space (heading-
        // safe, same transform as zL/zR; _sv=Hips world, _sq=inv
        // group quat, offsets undone before mixer so no feedback)
        // and counter 55% through the spine + 18% neck. Same w
        // gate as counter-yaw (trunk weight; seated excluded).
        if (bones.LeftUpLeg && bones.RightUpLeg) {
          bones.LeftUpLeg.getWorldPosition(_sv4);
          bones.RightUpLeg.getWorldPosition(_sv5);
          _sv4.sub(_sv).applyQuaternion(_sq);
          _sv5.sub(_sv).applyQuaternion(_sq);
          const pelvRoll = Math.atan2(_sv4.y - _sv5.y,
            _sv4.x - _sv5.x);
          const cr = heroCounterRoll(pelvRoll, gaitRate);
          // Drive60 w01 pelvis damp: clip sway 70mm pp / yaw
          // 15.9deg pp walk (20.4 run) is the duck waddle the
          // spine laws never touched. Oppose measured sway/
          // yaw/roll at the Hips (laws + signs in heroGait.ts);
          // dx replaces the old +8mm toward-stance shift
          // (removed below — clip already sways).
          const pd = heroPelvisDamp(hipsRelX,
            Math.atan2(_sv4.z - _sv5.z, _sv4.x - _sv5.x),
            pelvRoll, gaitRate, resolved === 'Run_Loop');
          boneRot(bones.Hips, 0, 1, 0, pd.yaw * w);
          boneRot(bones.Hips, 0, 0, 1, pd.roll * w);
          const dx = pd.dx * w;
          // Drive66 lane01 bob speed-scaling (heroGait heroBobDamp)
          const dy = heroBobDamp(hipsRelY, gaitSpeed,
            resolved === 'Run_Loop') * w * (1 - jcCrouch) ** 2;
          heroPelvisDelta = [(heroPelvisDelta?.[0] ?? 0) + dx,
            (heroPelvisDelta?.[1] ?? 0) + dy];
          bones.Hips.position.x += dx;
          bones.Hips.position.y += dy;
          boneRot(bones.Spine, 0, 0, 1, cr.spine * wTrunk);
          boneRot(bones.Spine1, 0, 0, 1, cr.spine1 * wTrunk);
          boneRot(bones.Spine2, 0, 0, 1, cr.spine2 * wTrunk);
          boneRot(bones.Neck, 0, 0, 1, cr.neck * wTrunk);
        }
        // Drive47 w04 stance narrowing: clip step width 383mm
        // walk / 415mm run (ankles ±191mm, hips ±90mm) reads as
        // a waddle. Mirrored thigh adduction via boneRot (same
        // leg weight (full while carrying); recorded/undone, no
        // clock-spin). Ground foot IK runs after heroLife and
        // measures the offset ankle, so the plant latch moves
        // inboard with it and the knee re-solves to the narrower
        // plant — no IK fight, foot orientation restored flat.
        if (bones.LeftUpLeg && bones.RightUpLeg &&
            legMeas.length !== 2) {
          const sn = heroStanceNarrow(gaitRate,
            resolved === 'Run_Loop');
          boneRot(bones.LeftUpLeg, 0, 0, 1, sn.l * w);
          boneRot(bones.RightUpLeg, 0, 0, 1, sn.r * w);
        }
        // Drive58 w06 duck-walk fix (laws + FK numbers in
        // heroGait.ts): swing-foot dorsiflexion (clip toe points
        // straight down in swing, yawing +53deg outward — the
        // sideways duck leg), hip yaw tracking the knee forward,
        // knee drive (run thigh -.24 rad: clip knee lift is a
        // jog's). Leg weight (full while carrying), boneRot
        // recorded/undone. Ground foot IK runs after and plants
        // the stance ankle as before; dorsiflexion is swing-
        // gated and cannot move the plant point (no skate).
        if (legMeas.length === 2) {
          const run = resolved === 'Run_Loop';
          for (const [i, pre] of [[0, 'Left'], [1, 'Right']] as const) {
            const m = legMeas[i];
            const side = i === 0 ? 1 : -1;
            boneRot(bones[pre + 'Foot'], 1, 0, 0,
              heroFootDorsiflex(m.toePitch, m.ankleH, gaitRate, run) * w);
            boneRot(bones[pre + 'UpLeg'], 0, 1, 0,
              side * heroHipYaw(m.ankleH, gaitRate, run) * w);
            const kd = heroKneeDrive(m.ankleH, m.ankleZrel, gaitRate, run);
            // Drive60 w01 phase-dependent ankle separation:
            // stance leg adducts hard, swing leg less (passing
            // clearance grows). Per-leg ankle height gate.
            const sn = heroStanceNarrow(gaitRate, run, m.ankleH);
            boneRot(bones[pre + 'UpLeg'], 0, 0, 1,
              (i === 0 ? sn.l : sn.r) * w);
            boneRot(bones[pre + 'UpLeg'], 1, 0, 0, kd.thigh * w);
            boneRot(bones[pre + 'Leg'], 1, 0, 0, kd.shin * w);
            // Drive94 lane-run stance retarget (heroRunStance):
            // run-only excursion extension, leg weight.
            if (run) {
              const st = heroRunStance(m.ankleZrel, m.ankleH,
                gaitSpeed, gaitRate);
              boneRot(bones[pre + 'UpLeg'], 1, 0, 0, st.thigh * w);
              boneRot(bones[pre + 'Leg'], 1, 0, 0, st.shin * w);
              boneRot(bones[pre + 'Foot'], 1, 0, 0, st.foot * w);
            }
          }
        }
        if (resolved === 'Walk_Loop') {
          const boost = heroArmBoost(zL, zR, gaitRate);
          boneRot(bones.LeftArm, 0, 1, 0, boost.l * wArm);
          boneRot(bones.RightArm, 0, 1, 0, boost.r * wArm);
          // Drive56 w05 arm width: clip hands sit 76mm asymmetric
          // laterally (L winged out / R tucked, FK in heroGait.ts);
          // upperarm X offsets halve the gap, sweep untouched.
          // Arm weight (off while carrying), boneRot undone.
          const width = heroArmWidth(gaitRate);
          boneRot(bones.LeftArm, 1, 0, 0, width.l * wArm);
          boneRot(bones.RightArm, 1, 0, 0, width.r * wArm);
          // Drive60 w01 elbow-flex oscillation (stiff-arm tell):
          // flex grows as each hand comes forward. Signs are
          // the idle-layer FK signs (L Z- / R Z+ = hand up).
          boneRot(bones.LeftForeArm, 0, 0, 1,
            -heroElbowFlex(zL, gaitRate, false) * wArm);
          boneRot(bones.RightForeArm, 0, 0, 1,
            heroElbowFlex(zR, gaitRate, false) * wArm);
          // Drive60 w01: old +8mm toward-stance pelvis shift
          // removed — heroPelvisDamp above now opposes the
          // clip's own 70mm sway instead of adding to it.
        } else {
          // Drive49 w04 run arm equalisation: Run never got the
          // walk boost, baked sweep L .39/R .55m (ratio .71).
          // Z-axis law (bent-elbow run swing axis, FK-probed in
          // heroGait.ts), arm weight (off while carrying),
          // boneRot recorded/undone, no clock-spin.
          const boost = heroRunArmBoost(zL, zR, gaitRate);
          boneRot(bones.LeftArm, 0, 0, 1, boost.l * wArm);
          boneRot(bones.RightArm, 0, 0, 1, boost.r * wArm);
          // Drive60 w01: run arms were winged too (hand x
          // +-.36m) and elbows near-constant; same width law
          // at 85% + elbow oscillation, arm weight.
          const width = heroArmWidth(gaitRate, true);
          boneRot(bones.LeftArm, 1, 0, 0, width.l * wArm);
          boneRot(bones.RightArm, 1, 0, 0, width.r * wArm);
          boneRot(bones.LeftForeArm, 0, 0, 1,
            -heroElbowFlex(zL, gaitRate, true) * wArm);
          boneRot(bones.RightForeArm, 0, 0, 1,
            heroElbowFlex(zR, gaitRate, true) * wArm);
        }
        // Drive67 lane02: lean from true ground speed
        // (gaitSpeed), not gaitRate*authored — the rate proxy
        // over-leaned the run engage (4.1 vs 3.5deg spine) and
        // under-leaned sprint (5.2 vs 5.4), because the warp
        // law decouples rate from speed. Reverse speed is
        // signed, so back-lean still works.
        // Drive125 (#2): runW from mixer effective weights,
        // denominator-guarded; fallback to resolved clip.
        const effW = (n: string) => { const a = actions.get(n);
          return a?.isRunning() ? a.getEffectiveWeight() : 0; };
        const walkEff = effW('Walk_Loop'), runEff = effW('Run_Loop');
        const runWTgt = walkEff + runEff > 1e-6
          ? runEff / (walkEff + runEff)
          : (resolved === 'Run_Loop' ? 1 : 0);
        // Drive183 P0-3 PROBE 5/s: above normal .24s fade slew
        // (~4.2/s), below hazard jump 0->~.5/frame trunk step.
        leanRunW += Math.max(-5 * d, Math.min(5 * d, runWTgt - leanRunW));
        const runW = leanRunW;
        const lean = heroLean(gaitSpeed, runW) * gw.lean;
        boneRot(bones.Spine, 1, 0, 0, lean / 3);
        boneRot(bones.Spine1, 1, 0, 0, lean / 3);
        boneRot(bones.Spine2, 1, 0, 0, lean / 3);
        boneRot(bones.Neck, 1, 0, 0, -.4 * lean);
      }
    }
    if (resolved !== 'Walk_Loop' && resolved !== 'Run_Loop')
      cyS *= Math.exp(-d / .08); // Drive45 w03: no stale yaw into idle
    if (resolved !== 'Walk_Loop' && resolved !== 'Run_Loop') leanRunW = 0; // Drive183 P0-3 no stale lean
    // Drive60 w01 jump/crouch pose (laws in heroGait.ts).
    // Composes over idle/walk/run; seated excluded via lifeAmp,
    // arms excluded while carrying (carry IK owns them), legs
    // always (jump with parcel still tucks). Hips drop goes
    // through heroPelvisDelta [dx,dy] undo contract; ground IK
    // re-plants crouch feet; air release is main.ts gating
    // setFootIkEnabled (Drive79: soleDist is origin-relative,
    // the lift never grew it).
    if (lifeAmp > .01 && (jcCrouch > .01 || jcAir > .01 ||
        jcLand > .01)) {
      const armW = lifeAmp * (1 - carryWeight);
      if (jcCrouch > .01 || jcLand > .01) {
        const cw = Math.max(jcCrouch, jcLand * .55);
        const cp = heroCrouchPose(cw);
        if (bones.Hips) {
          heroPelvisDelta = [heroPelvisDelta?.[0] ?? 0,
            (heroPelvisDelta?.[1] ?? 0) + cp.hipsDrop * lifeAmp];
          bones.Hips.position.y += cp.hipsDrop * lifeAmp;
        }
        for (const pre of ['Left', 'Right']) {
          boneRot(bones[pre + 'UpLeg'], 1, 0, 0, cp.thigh * lifeAmp);
          boneRot(bones[pre + 'Leg'], 1, 0, 0, cp.shin * lifeAmp);
          // Drive82 lane12: flat-sole counter-pitch (was toe-down
          // by the net thigh+shin pitch, sole buried past IK cap).
          boneRot(bones[pre + 'Foot'], 1, 0, 0, cp.foot * lifeAmp);
        }
        boneRot(bones.Spine, 1, 0, 0, cp.spine * .5 * lifeAmp);
        boneRot(bones.Spine1, 1, 0, 0, cp.spine * .5 * lifeAmp);
        boneRot(bones.Neck, 1, 0, 0, -.4 * cp.spine * lifeAmp);
        boneRot(bones.LeftArm, 0, 1, 0, -cp.arm * armW);
        boneRot(bones.RightArm, 0, 1, 0, cp.arm * armW);
        boneRot(bones.LeftForeArm, 0, 0, 1, -cp.elbow * armW);
        boneRot(bones.RightForeArm, 0, 0, 1, cp.elbow * armW);
      }
      if (jcAir > .01) {
        const ap = heroAirPose(jcAir * lifeAmp, jcVy, jcSpeed); // Drive79 speed-aware
        boneRot(bones.LeftUpLeg, 1, 0, 0, ap.thighL);
        boneRot(bones.LeftLeg, 1, 0, 0, ap.shinL);
        boneRot(bones.RightUpLeg, 1, 0, 0, ap.thighR);
        boneRot(bones.RightLeg, 1, 0, 0, ap.shinR);
        boneRot(bones.LeftFoot, 1, 0, 0, ap.foot); // Drive79 plantar-flex/brace
        boneRot(bones.RightFoot, 1, 0, 0, ap.foot);
        boneRot(bones.Spine, 1, 0, 0, ap.spine * .5);
        boneRot(bones.Spine1, 1, 0, 0, ap.spine * .5);
        // Arms out/up for balance: X+ abducts both sides,
        // Y swings back on rise (L Y+ / R Y- = hand back).
        boneRot(bones.LeftArm, 1, 0, 0, ap.armOut * (1 - carryWeight));
        boneRot(bones.RightArm, 1, 0, 0, ap.armOut * (1 - carryWeight));
        boneRot(bones.LeftArm, 0, 1, 0, ap.armBack * (1 - carryWeight));
        boneRot(bones.RightArm, 0, 1, 0, -ap.armBack * (1 - carryWeight));
        boneRot(bones.LeftForeArm, 0, 0, 1, -ap.elbow * (1 - carryWeight)); // Drive79
        boneRot(bones.RightForeArm, 0, 0, 1, ap.elbow * (1 - carryWeight));
      }
    }
    applyPunchPose(); // Drive79 laneP: before idle early-out,
    // a punch thrown from a walk still poses (main forces Idle
    // gait while punching, idleW is still ramping).
    if (idleW < .01 || lifeAmp < .01) return;
    if (idleW < .01 || lifeAmp < .01) return;
    // Weight shift: pelvis TRANSLATES over the loaded leg (±22 mm =
    // 44 mm peak-to-peak, drop 6 mm at the dwell extremes), hips roll,
    // trunk/head counter-roll, shoulder line tilts against the pelvis
    // (contrapposto). Feet stay planted: pelvis roll alone swings the
    // feet ~31 mm sideways (0.77 m below the pivot) and translation
    // adds 22 mm, so thighs counter-swing and knees soften — loaded
    // leg straighter, unloaded knee bent. Constants FK-derived on
    // hero.glb rest pose: at shift=±1 foot drift <=2.9 mm lateral,
    // hover/penetration <=3.3 mm (was ~38 mm skate, no translation).
    const sh = shift * amp; // effective shift, fades with life
    const roll = .04 * sh;
    if (bones.Hips) {
      // Drive43 w01: accumulate onto any walk-layer pelvis delta
      // recorded above, or undoOffsets would leak it frame to frame
      // during the idle<->walk crossfade; add only the idle part.
      const idleDx = .022 * sh, idleDy = -.006 * Math.abs(sh);
      heroPelvisDelta = [(heroPelvisDelta?.[0] ?? 0) + idleDx,
        (heroPelvisDelta?.[1] ?? 0) + idleDy];
      bones.Hips.position.x += idleDx;
      bones.Hips.position.y += idleDy;
    }
    boneRot(bones.Hips, 0, 0, 1, roll);
    boneRot(bones.Spine, 0, 0, 1, -.45 * roll);
    boneRot(bones.Spine1, 0, 0, 1, -.3 * roll);
    boneRot(bones.Head, 0, 0, 1, -.25 * roll);
    boneRot(bones.Spine2, 0, 1, 0, .03 * sh);   // torso into loaded leg
    boneRot(bones.Head, 0, 1, 0, -.02 * sh);    // head counters
    boneRot(bones.LeftShoulder, 0, 0, 1, -.028 * sh);
    boneRot(bones.RightShoulder, 0, 0, 1, -.028 * sh);
    // Planted-feet compensation (see above): thigh Z cancels the
    // roll+translation foot swing; knee softening c (mm of foot lift
    // vs pelvis) absorbs drop+roll, split loaded/unloaded. Thigh X-
    // brings the knee forward, shin X+ puts the foot back under it.
    const cL = Math.abs(sh) * (4 - 2.5 * shift);
    const cR = Math.abs(sh) * (4 + 2.5 * shift);
    boneRot(bones.LeftUpLeg, 0, 0, 1, -.069 * sh);
    boneRot(bones.RightUpLeg, 0, 0, 1, -.069 * sh);
    boneRot(bones.LeftUpLeg, 1, 0, 0, -.0143 * cL);
    boneRot(bones.RightUpLeg, 1, 0, 0, -.0143 * cR);
    boneRot(bones.LeftLeg, 1, 0, 0, .0311 * cL);
    boneRot(bones.RightLeg, 1, 0, 0, .0311 * cR);
    // Arms: opposite pendulum sway (same-sign Y, see probe note) plus a
    // slow common drift, never glued to the ribs (armOut), living
    // elbows. Flex sign mirrors per side (Z- left / Z+ right).
    const sway = Math.sin(t * Math.PI * 2 / shiftPeriod + phase * 1.7 + .9);
    const drift = Math.sin(t * .31 + phase * 4.1);
    boneRot(bones.LeftArm, 0, 1, 0, (-.035 * sway - .02 * drift) * amp);
    boneRot(bones.RightArm, 0, 1, 0, (-.035 * sway + .02 * drift) * amp);
    let flexL = .08 + .05 * Math.sin(t * .55 + phase * 2.3);
    let flexR = .08 + .05 * Math.sin(t * .47 + phase * 3.1 + 2);
    let liftL = 0, liftR = 0; // upperarm forward lift (talk/rest)
    let inL = 0, inR = 0;     // inward pull toward the belly (rest dwell)
    // Hands alive: wrist lag behind the arm sway, slow wrist roll,
    // forearm twist (Y = along the forearm in parent space, FK-probed;
    // right side mirrors for a symmetric palm roll). No finger bones
    // on this rig — wrist/forearm is all the hand life there is.
    let wristL = .06 * Math.sin(t * Math.PI * 2 / shiftPeriod + phase * 1.7 + .2);
    let wristR = .06 * Math.sin(t * Math.PI * 2 / shiftPeriod + phase * 1.7 + .35);
    let rollL = .04 * Math.sin(t * .73 + phase + 2);
    let rollR = .04 * Math.sin(t * .8 + phase);
    let twistL = .06 * Math.sin(t * .4 + phase * 1.9);
    let twistR = .06 * Math.sin(t * .36 + phase + 1.2);
    // Strap-hold dwell: for part of each ~13 s cycle the non-dominant
    // forearm rises across the waist to the satchel strap and settles
    // (hand doing something, not dangling; >=1 dwell per 20 s idle).
    // Fades out while talking, when both hands join in instead.
    const restRaw = Math.sin(t * Math.PI * 2 / 13 + phase * 2.7);
    const rest = Math.pow(Math.max(0, Math.tanh(restRaw * 2.2)), 1.5) *
      (1 - talkW);
    if (domLeft) { flexR += .34 * rest; liftR += .1 * rest; inR += .13 * rest;
      wristR += .18 * rest; twistR += .15 * rest; }
    else { flexL += .34 * rest; liftL += .1 * rest; inL += .13 * rest;
      wristL += .18 * rest; twistL += .15 * rest; }
    // Talk gesture: irregular beat envelope, dominant hand explains,
    // other answers smaller; chest leans in, neck counters, clavicles
    // shrug on the beat, wrists roll palm-up. Makes hero.setTalk()
    // live; main.ts group nod composes.
    if (talkW > .01) {
      const beat = (.5 + .5 * Math.sin(t * 2.4 + phase * 3)) *
                   (.5 + .5 * Math.sin(t * 3.7 + phase));
      const gest = .3 + .7 * beat;                       // .3..1
      const gest2 = .3 + .7 * (.5 + .5 * Math.sin(t * 2.9 + phase * 3 + 1.9)) *
                              (.5 + .5 * Math.sin(t * 4.3 + phase + .7));
      const dom = talkW, sub = dom * .45;
      if (domLeft) {
        flexL += dom * (.2 + .32 * gest); liftL += dom * (.1 + .13 * gest);
        flexR += sub * (.14 + .2 * gest2); liftR += sub * (.06 + .08 * gest2);
        twistL += dom * .4 * (gest - .55); wristL += dom * .22 * gest;
        twistR += sub * .3 * (gest2 - .55); wristR += sub * .16 * gest2;
      } else {
        flexR += dom * (.2 + .32 * gest); liftR += dom * (.1 + .13 * gest);
        flexL += sub * (.14 + .2 * gest2); liftL += sub * (.06 + .08 * gest2);
        twistR += dom * .4 * (gest - .55); wristR += dom * .22 * gest;
        twistL += sub * .3 * (gest2 - .55); wristL += sub * .16 * gest2;
      }
      const shrug = .035 * gest * talkW * amp;
      boneRot(bones.LeftShoulder, 0, 0, 1, shrug);
      boneRot(bones.RightShoulder, 0, 0, 1, -shrug);
      boneRot(bones.Spine1, 1, 0, 0, .028 * gest * talkW * amp);
      boneRot(bones.Neck, 1, 0, 0, -.02 * gest * talkW * amp);
    }
    // Forward lift: LeftArm Y- / RightArm Y+ (probed). Arm-out minus
    // rest-dwell inward pull: X+ abducts both sides (probed).
    boneRot(bones.LeftArm, 0, 1, 0, -liftL * amp);
    boneRot(bones.RightArm, 0, 1, 0, liftR * amp);
    const armOut = .012 + .01 * sway;
    boneRot(bones.LeftArm, 1, 0, 0, (armOut - inL) * amp);
    boneRot(bones.RightArm, 1, 0, 0, (armOut - inR) * amp);
    boneRot(bones.LeftForeArm, 0, 0, 1, -flexL * amp);
    boneRot(bones.RightForeArm, 0, 0, 1, flexR * amp);
    boneRot(bones.LeftForeArm, 0, 1, 0, twistL * amp);
    boneRot(bones.RightForeArm, 0, 1, 0, -twistR * amp);
    boneRot(bones.LeftHand, 1, 0, 0, wristL * amp);
    boneRot(bones.RightHand, 1, 0, 0, wristR * amp);
    boneRot(bones.LeftHand, 0, 0, 1, rollL * amp);
    boneRot(bones.RightHand, 0, 0, 1, -rollR * amp);
    // Idle look-around: neck leads, head follows; suppressed while talking
    // (eyes on partner) and while seated (W13 headYaw owns the head).
    const look = (Math.sin(t * .21 + phase * 2.9) + .55 * Math.sin(t * .083 + phase)) *
      .055 * amp * (1 - .75 * talkW);
    boneRot(bones.Neck, 0, 1, 0, look * .6);
    boneRot(bones.Head, 0, 1, 0, look * .7);
    boneRot(bones.Head, 1, 0, 0, .02 * Math.sin(t * .17 + phase * 1.3) * amp);
  }
  // Drive27 W01: kurta/gamchha-shawl/pagdi/satchel secondary motion.
  // Springs chase a target from WORLD accel + speed stream + turn flare,
  // finite-differenced from group world transform (Drive25 W14 correction:
  // seated group is parented to the vehicle, local pos/yaw are constant,
  // so local sampling would hang dead at speed and snap on mount).
  // Axes (model +x left, +y up, +z front; cloth bone axes = parent axes):
  // +rotX swings hem BACK, +rotZ swings hem LEFT. Hence accel-forward and
  // speed stream are +px; lateral accel / left-turn flare are -pz.
  // NOTE drive26/w06 hunk 4 typo fixed here: lateral integrator is
  // s.pz += s.vz * hh (w06 printed s.vz += s.vz * hh, pz never moved).
  const cloth: { b: THREE.Object3D; px: number; pz: number; vx: number;
    vz: number; k: number; c: number; max: number; wind: number }[] = [];
  const _cw = new THREE.Vector3();
  let clothT = 0, clothInit = false, prevX = 0, prevZ = 0, prevVx = 0, prevVz = 0, prevH = 0;
  // w56 shader-cloth springs, X05 per zone (run even though
  // CLOTH_BONES are absent from hero.glb — dead-code bug, w07).
  const zoneSpring = [CLOTH_ZONE.hem, CLOTH_ZONE.pagdi,
    CLOTH_ZONE.shawl, CLOTH_ZONE.satchel].map(zone =>
    ({ zone, px: 0, pz: 0, vx: 0, vz: 0 }));
  function updateCloth(dt: number) {
    if (!(dt > 0)) return;
    const d = Math.min(dt, 1 / 30); clothT += d;
    group.updateWorldMatrix(true, false);
    group.getWorldPosition(_cw);
    const px = _cw.x, pz = _cw.z;
    const e = group.matrixWorld.elements;
    const h = Math.atan2(e[8], e[10]); // world yaw; forward = (sin h, cos h)
    const jump = Math.hypot(px - prevX, pz - prevZ);
    if (!clothInit || jump > 1) {  // spawn/teleport/bail: snap, never whip
      clothInit = true; prevX = px; prevZ = pz; prevH = h; prevVx = prevVz = 0;
      for (const s of cloth) s.px = s.pz = s.vx = s.vz = 0;
      for (const zs of zoneSpring) zs.px = zs.pz = zs.vx = zs.vz = 0;
      const U = HERO_CLOTH_UNIFORMS; // snap, never whip
      U.uSwayHem.value.set(0, 0); U.uSwayPagdi.value.set(0, 0);
      U.uSwayShawl.value.set(0, 0); U.uSwaySatchel.value.set(0, 0);
      U.uClothGait.value.set(0, 0);
      return;
    }
    const vx = (px - prevX) / dt, vz = (pz - prevZ) / dt;
    let ax = (vx - prevVx) / dt, az = (vz - prevVz) / dt;
    const am = Math.hypot(ax, az); if (am > 8) { ax *= 8 / am; az *= 8 / am; }
    let dh = h - prevH; dh = ((dh + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    const yawRate = Math.max(-4, Math.min(4, dh / dt));
    prevX = px; prevZ = pz; prevH = h; prevVx = vx; prevVz = vz;
    const fx = Math.sin(h), fz = Math.cos(h);       // forward
    const lx = Math.cos(h), lz = -Math.sin(h);      // left
    const speedFwd = vx * fx + vz * fz;
    const accelFwd = ax * fx + az * fz, accelLat = ax * lx + az * lz;
    const idle = Math.abs(speedFwd) < .3;
    { // X05: per-zone springs + gust wind + gait kick + seat pin
      const breath = idle
        ? .005 * Math.sin(clothT * Math.PI * 2 / breathPeriod) : 0;
      const gust = windGust(clothT);
      const U = HERO_CLOTH_UNIFORMS;
      const swayOf = (zs: typeof zoneSpring[number]) => {
        const lever = ZONE_SPRING[zs.zone].lever;
        // +px trails back (-z front), +pz swings left (+x left)
        return [Math.sin(zs.pz) * lever, -Math.sin(zs.px) * lever];
      };
      for (const zs of zoneSpring) {
        const [tx0, tz0] = clothTargetZone(zs.zone, speedFwd,
          accelFwd, accelLat, yawRate, breath);
        const [wx, wz] = windTarget(zs.zone, h, gust);
        const sp = ZONE_SPRING[zs.zone];
        [zs.px, zs.vx] = clothStepK(zs.px, zs.vx, tx0 + wx, d,
          sp.k, sp.c);
        [zs.pz, zs.vz] = clothStepK(zs.pz, zs.vz, tz0 + wz, d,
          sp.k, sp.c);
      }
      U.uSwayHem.value.set(...swayOf(zoneSpring[0]) as [number, number]);
      U.uSwayPagdi.value.set(...swayOf(zoneSpring[1]) as [number, number]);
      U.uSwayShawl.value.set(...swayOf(zoneSpring[2]) as [number, number]);
      U.uSwaySatchel.value.set(...swayOf(zoneSpring[3]) as [number, number]);
      // Gait kick from the playing Walk/Run clip phase; seated or
      // idle speed gates it to zero inside gaitKick.
      const act = actions.get(resolved);
      const phase = act && /Walk|Run/.test(resolved)
        ? (act.time % act.getClip().duration) / act.getClip().duration
        : 0;
      const seatW = seated ? Math.min(1, Math.max(0, seated.weight)) : 0;
      const [glat, glift] = gaitKick(phase,
        seatW > .5 ? 0 : speedFwd);
      U.uClothGait.value.set(glat, glift);
      U.uClothRipple.value.set(
        rippleAmp(CLOTH_ZONE.hem, speedFwd, gust),
        rippleAmp(CLOTH_ZONE.pagdi, speedFwd, gust),
        rippleAmp(CLOTH_ZONE.shawl, speedFwd, gust),
        rippleAmp(CLOTH_ZONE.body, speedFwd, gust));
      U.uClothTime.value = clothT;
      U.uClothGust.value = gust;
      U.uClothSeat.value = seatW;
      U.uClothSpeed.value = speedFwd;
    }
    for (const s of cloth) {
      const breath = idle && s.wind >= .7
        ? .005 * Math.sin(clothT * Math.PI * 2 / breathPeriod) : 0;
      const tx = Math.max(-s.max, Math.min(s.max,
        accelFwd * .03 + speedFwd * .045 * s.wind)) + breath;
      const tz = Math.max(-s.max, Math.min(s.max,
        -accelLat * .03 - yawRate * .06 * s.wind));
      for (let i = 0; i < 2; i++) { const hh = d / 2;
        s.vx += ((tx - s.px) * s.k - s.vx * s.c) * hh; s.px += s.vx * hh;
        s.vz += ((tz - s.pz) * s.k - s.vz * s.c) * hh; s.pz += s.vz * hh; }
      boneRot(s.b, 1, 0, 0, s.px);   // recorded -> undone next frame
      boneRot(s.b, 0, 0, 1, s.pz);   // (clock-spin invariant, uniform)
    }
  }
  function update(dt: number, realDt?: number) {
    if (!mixer) return;
    restoreSeated(); // Drive24: undo seated IK before mixer (see above)
    restoreCarry(); // Drive38 P02: undo carry IK before mixer/undoOffsets
    restoreGround(); // w45: undo ground foot IK before mixer
    undoOffsets(); // clock-spin fix: restore clip pose before mixer writes
    mixer.update(dt);
    // Textured (Baloch) hero: NO body bulk (would deform a correctly
    // proportioned body) and none of the Quaternius procedural layer
    // below (its axes are FK-verified only for that rig). Instead
    // heroLife() runs the Mixamo-axis life layer (axes probed on
    // hero.glb, see heroLife), then W13 seated IK composes on top.
    // NPCs and the old vertex-coloured hero never take this branch.
    if (texturedHero) { heroLife(realDt ?? dt); applySeated(); applyCarry(); applyGroundFootIK(realDt ?? dt); updateCloth(realDt ?? dt); return; } // Drive38 P02 carry after seated (seated wins), before foot IK plants stance // Drive28 B4: life on real dt // Drive25 W11 B + Drive24 W13 + Drive27 W01 cloth last, composes on seated pose
    // Body bulk: absolute scale, safe even with no clip running (see above).
    // Torso chain first; pelvis X only half-gain so legs don't splay, and
    // neck counter-scaled so head/face keep their modelled size.
    bones.pelvis?.scale.set(pelvisBulk, 1, torsoDepth);
    bones.spine_01?.scale.set(torsoBulk / pelvisBulk, 1, 1);
    bones.spine_02?.scale.set(1.01, 1, 1.005);
    bones.spine_03?.scale.set(chestBulk / (torsoBulk * 1.01), 1,
                              chestDepth / (torsoDepth * 1.005));
    bones.neck_01?.scale.set(1 / chestBulk, 1, 1 / chestDepth);
    for (const s of ['l', 'r']) {
      bones['upperarm_' + s]?.scale.set(bulk / chestBulk, 1, bulk / chestDepth);
      bones['lowerarm_' + s]?.scale.set(foreBulk / bulk, 1, foreBulk / bulk);
      bones['hand_' + s]?.scale.set(1 / foreBulk, 1, 1 / foreBulk);
      bones['thigh_' + s]?.scale.set(thighBulk / pelvisBulk, 1, thighBulk / torsoDepth);
      bones['calf_' + s]?.scale.set(calfBulk / thighBulk, 1, calfBulk / thighBulk);
      bones['foot_' + s]?.scale.set(1 / calfBulk, 1, 1 / calfBulk);
    }
    const act = actions.get(resolved);
    if (!act?.isRunning()) return; // no clip writing bones: offsets would stack
    const d = Math.min(Math.max(dt, 0), .05);
    t += d;
    talkW += (talkTarget - talkW) * Math.min(1, d * 3.5);
    // Drive25 W27: authored life/sitting clips keep breath/arm life; only
    // locomotion (Walk/Run) drops it. Sitting_Talking has no "Idle".
    const idleTarget = /Idle|Sitting|Watering|Chai|Interact|RamRam/.test(resolved) ? 1 : 0;
    idleW += (idleTarget - idleW) * Math.min(1, d * 3);
    const sitting = /Sitting/.test(resolved);
    const shiftAmp = idleW * (sitting ? .25 : 1);
    // Breathing: chest pitch + clavicles rise on the inhale, head counters.
    // Runs at reduced depth while walking, full at idle.
    const breath = Math.sin(t * Math.PI * 2 / breathPeriod + phase);
    const bAmp = .35 + .65 * idleW;
    boneRot(bones.spine_01, 1, 0, 0, .008 * breath * bAmp);
    boneRot(bones.spine_02, 1, 0, 0, .018 * breath * bAmp);
    boneRot(bones.spine_03, 1, 0, 0, .014 * breath * bAmp);
    boneRot(bones.clavicle_l, 0, 0, 1, .022 * breath * bAmp);
    boneRot(bones.clavicle_r, 0, 0, 1, -.022 * breath * bAmp);
    boneRot(bones.neck_01, 1, 0, 0, -.01 * breath * bAmp);
    // Drive42 w10: Walk_Loop arm-swing boost (npcGait law), phased to
    // the clip's own hand extrema, ramped by (1-idleW) so it never
    // doubles the idle arm sway mid-crossfade. Walk_Carry excluded:
    // loaded hands stay put. Through boneRot/undoOffsets (clock-spin
    // invariant); before the idle early-out or walkers never see it.
    // Drive54 w09: thorax counter-roll / counter-yaw trim in the same
    // gate (npcCounterPose, FK signs in npcGait.ts): spine Y trims
    // the baked 19.9deg-pp shoulder twist, spine Z opposes the rigid
    // pelvis seesaw, neck counters 75% so the head stays stabilised.
    // Premultiply (parent-space) like the idle contrapposto layer.
    // Drive61 wA: smoothed yaw rate for turn bank (every NPC
    // frame, so idle facing turns cannot stale-load the bank).
    {
      const yaw = group.rotation.y;
      if (prevYaw !== null && d > 0) {
        let dyaw = yaw - prevYaw;
        dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw));
        const inst = Math.max(-4, Math.min(4, dyaw / d));
        yawRateSm += (inst - yawRateSm) * (1 - Math.exp(-d / .18));
      }
      prevYaw = yaw;
    }
    if (resolved === 'Walk_Loop' || resolved === 'Walk_Carry_Loop') {
      const dur = act.getClip().duration;
      if (dur > 0) {
        const carry = resolved === 'Walk_Carry_Loop';
        const w = 1 - idleW;
        // Approx ground speed from clip rate x authored mean
        // (Walk .93 / Carry .63); lean/bank only, slide law in
        // main owns the exact rate.
        const speed = Math.abs(gaitRate) * (carry ? .63 : .93);
        if (!carry) {
          const ph = (((act.time % dur) + dur) % dur) / dur;
          const sw = npcArmSwing(ph, gaitRate, variant.armMul);
          const cp = npcCounterPose(ph, gaitRate, variant.counterMul);
          boneRot(bones.upperarm_l, 1, 0, 0, sw.l * w, false);
          boneRot(bones.upperarm_r, 1, 0, 0, sw.r * w, false);
          boneRot(bones.spine_01, 0, 1, 0, cp.yaw1 * w);
          boneRot(bones.spine_02, 0, 1, 0, cp.yaw2 * w);
          boneRot(bones.spine_03, 0, 1, 0, cp.yaw3 * w);
          boneRot(bones.neck_01, 0, 1, 0, cp.yawNeck * w);
          boneRot(bones.spine_01, 0, 0, 1, cp.roll1 * w);
          boneRot(bones.spine_02, 0, 0, 1, cp.roll2 * w);
          boneRot(bones.spine_03, 0, 0, 1, cp.roll3 * w);
          boneRot(bones.neck_01, 0, 0, 1, cp.rollNeck * w);
        }
        // Drive61 wA spine lean + turn bank (laws/signs in
        // npcGait.ts; main's group pitch/roll sway stays, this
        // is the spine component it never provided). Carry
        // gains reduced inside the laws. Neck counters half
        // the bank / .4 of the lean so the head stays level
        // and facing travel. boneRot/undoOffsets: no clock-spin.
        const lean = npcLean(speed, gaitRate, carry,
          variant.leanMul) * w;
        boneRot(bones.spine_01, 1, 0, 0, lean / 3);
        boneRot(bones.spine_02, 1, 0, 0, lean / 3);
        boneRot(bones.spine_03, 1, 0, 0, lean / 3);
        boneRot(bones.neck_01, 1, 0, 0, -.4 * lean);
        const bank = npcBank(yawRateSm, speed, carry) * w;
        boneRot(bones.spine_01, 0, 0, 1, bank * .30);
        boneRot(bones.spine_02, 0, 0, 1, bank * .35);
        boneRot(bones.spine_03, 0, 0, 1, bank * .35);
        boneRot(bones.neck_01, 0, 0, 1, -bank * .5);
        // Drive61 wA duck-walk fix (FK numbers/signs in
        // npcGait.ts): baked swing toe points down/back at
        // -74deg like the hero clip did pre-Drive58. Measure
        // the pure clip pose (offsets undone before mixer;
        // arm/counter/lean above do not move the legs) in
        // group space, dorsiflex the swing foot + modest knee
        // drive. Both walk clips: loaded carriers' legs are
        // free (carry IK owns arms only). Stance/push-off are
        // swing-gated out; ankle XZ unmoved, no slide change.
        if (bones.pelvis && bones.foot_l && bones.foot_r &&
            bones.ball_l && bones.ball_r) {
          group.updateMatrixWorld(true);
          group.getWorldPosition(_sv6);
          group.getWorldQuaternion(_sq).invert();
          bones.pelvis.getWorldPosition(_sv);
          const pelvisZ = _sv.sub(_sv6).applyQuaternion(_sq).z;
          for (const s of ['l', 'r'] as const) {
            bones['foot_' + s]!.getWorldPosition(_sv7);
            bones['ball_' + s]!.getWorldPosition(_sv8);
            _sv7.sub(_sv6).applyQuaternion(_sq);
            _sv8.sub(_sv6).applyQuaternion(_sq);
            const toePitch = Math.atan2(_sv8.y - _sv7.y,
              _sv8.z - _sv7.z); // signed, fwd +Z (npcGait law)
            boneRot(bones['foot_' + s], 1, 0, 0,
              npcFootDorsiflex(toePitch, _sv7.y, gaitRate) * w);
            const kd = npcKneeDrive(_sv7.y, _sv7.z - pelvisZ,
              gaitRate);
            boneRot(bones['thigh_' + s], 1, 0, 0, kd.thigh * w);
            boneRot(bones['calf_' + s], 1, 0, 0, kd.shin * w);
          }
        }
      }
    }
    if (idleW < .01) { applyHitReact(); applyCarry(); return; } // Drive38 P02 + laneP hit react on walkers
    // Weight shift: slow dwell-shaped sway (tanh flattens the extremes, so
    // they settle on one leg, then drift across). Pelvis translates/rolls,
    // spine+head counter-roll to stay level, blob shadow follows the mass.
    const raw = Math.sin(t * Math.PI * 2 / shiftPeriod + phase * 1.7);
    const shift = Math.tanh(raw * 1.7) / Math.tanh(1.7); // -1..1, with dwell
    const roll = .05 * shift * shiftAmp;
    if (bones.pelvis) {
      pelvisDelta = [.022 * shift * shiftAmp,
                     -.008 * Math.abs(shift) * shiftAmp];
      bones.pelvis.position.x += pelvisDelta[0];
      bones.pelvis.position.z += pelvisDelta[1]; // root Z = up
      boneRot(bones.pelvis, 0, 1, 0, -roll); // root Y = forward: -roll lifts +X hip
    }
    boneRot(bones.spine_01, 0, 0, 1, -.45 * roll);
    boneRot(bones.spine_02, 0, 0, 1, -.3 * roll);
    boneRot(bones.Head, 0, 0, 1, -.25 * roll);
    // Torso yaws a touch into the loaded leg, head counters; the shoulder
    // line tilts against the pelvis (same-sign clavicle roll in parent
    // space raises one side, drops the other) — the classic contrapposto
    // read that stops the figure looking like a posed mannequin.
    boneRot(bones.spine_02, 0, 1, 0, .03 * shift * shiftAmp);
    boneRot(bones.Head, 0, 1, 0, -.02 * shift * shiftAmp);
    boneRot(bones.clavicle_l, 0, 0, 1, -.028 * shift * shiftAmp);
    boneRot(bones.clavicle_r, 0, 0, 1, -.028 * shift * shiftAmp);
    if (blob) blob.position.x = .013 * shift * shiftAmp;
    // Arms. Hero Idle_Loop is a static 2-key pose, so ALL idle arm life is
    // this layer; the old ±.02 rad sway was invisible at two-shot range.
    // Local axes (FK-verified on the GLBs): +X swings the limb forward /
    // flexes the elbow, Z abducts (+Z out for left, in for right), Y twists
    // along the limb. Both arm frames share world orientation, so twist
    // and flex take the same sign on both sides; abduction mirrors.
    const sway = Math.sin(t * Math.PI * 2 / shiftPeriod + phase * 1.7 + .9);
    const drift = Math.sin(t * .31 + phase * 4.1); // slow common pendulum
    const armOut = (.03 * breath + .02 * sway + .032) * idleW; // Drive33: .012 read glued/T-adjacent at distance
    boneRot(bones.upperarm_l, 0, 0, 1, armOut, false);
    boneRot(bones.upperarm_r, 0, 0, 1, -armOut, false);
    boneRot(bones.upperarm_l, 1, 0, 0, (.035 * sway + .02 * drift) * idleW, false);
    boneRot(bones.upperarm_r, 1, 0, 0, (-.035 * sway + .02 * drift) * idleW, false);
    // Elbows keep a living bend: a constant extra flex (clip pose already
    // bends ~30° L / ~45° R, so left gets more), breathing coupling, and
    // independent slow flex cycles per arm.
    const flexL = .5 + .5 * Math.sin(t * .55 + phase * 2.3);
    const flexR = .5 + .5 * Math.sin(t * .47 + phase * 3.1 + 2);
    let elbowL = .13 + .09 * flexL + .03 * breath;
    let elbowR = .06 + .09 * flexR + .03 * breath;
    let liftL = 0, liftR = 0;      // upperarm forward lift (talk/rest)
    let inL = 0, inR = 0;          // inward pull toward the belly
    let wristL = .05 * Math.sin(t * .8 + phase), wristR = .05 * Math.sin(t * .73 + phase + 2);
    let twistL = .06 * Math.sin(t * .4 + phase * 1.9), twistR = .06 * Math.sin(t * .36 + phase + 1.2);
    // Rest-hand dwell: for part of each ~13 s cycle the non-dominant
    // forearm rises across the waist (satchel-strap hold) and settles
    // there, then lets go — hands doing something, not dangling. Fades
    // out while talking, when both hands join the conversation instead.
    const restRaw = Math.sin(t * Math.PI * 2 / 13 + phase * 2.7);
    const rest = Math.pow(Math.max(0, Math.tanh(restRaw * 2.2)), 1.5) * (1 - talkW) * idleW;
    if (domLeft) { elbowR += .34 * rest; liftR += .1 * rest; inR += .13 * rest; }
    else { elbowL += .34 * rest; liftL += .1 * rest; inL += .13 * rest; }
    // Talk gesture: irregular beat envelope (two incommensurate sines, so
    // it phrases instead of pumping). Dominant hand explains — elbow
    // flexes and the upper arm lifts on the beat, wrist rolls palm-up;
    // the other hand answers smaller and out of phase. Clavicles shrug
    // on the beat, chest leans in, head counters (main.ts adds its own
    // group-level nod on top; these are deliberately smaller).
    if (talkW > .01) {
      const beat = (.5 + .5 * Math.sin(t * 2.4 + phase * 3)) *
                   (.5 + .5 * Math.sin(t * 3.7 + phase));
      const gest = .3 + .7 * beat;                       // .3..1
      const gest2 = .3 + .7 * (.5 + .5 * Math.sin(t * 2.9 + phase * 3 + 1.9)) *
                              (.5 + .5 * Math.sin(t * 4.3 + phase + .7));
      const dom = talkW * idleW * (/Talking/.test(resolved) ? .4 : 1), sub = dom * .45; // Drive25: no double-flex
      if (domLeft) {
        elbowL += dom * (.2 + .32 * gest); liftL += dom * (.1 + .13 * gest);
        elbowR += sub * (.14 + .2 * gest2); liftR += sub * (.06 + .08 * gest2);
        twistL += dom * .4 * (gest - .55); wristL += dom * .22 * gest;
        twistR += sub * .3 * (gest2 - .55); wristR += sub * .16 * gest2;
      } else {
        elbowR += dom * (.2 + .32 * gest); liftR += dom * (.1 + .13 * gest);
        elbowL += sub * (.14 + .2 * gest2); liftL += sub * (.06 + .08 * gest2);
        twistR += dom * .4 * (gest - .55); wristR += dom * .22 * gest;
        twistL += sub * .3 * (gest2 - .55); wristL += sub * .16 * gest2;
      }
      const shrug = .035 * gest * talkW * idleW;
      boneRot(bones.clavicle_l, 0, 0, 1, shrug);
      boneRot(bones.clavicle_r, 0, 0, 1, -shrug);
      boneRot(bones.spine_02, 1, 0, 0, .028 * gest * talkW * idleW);
      boneRot(bones.neck_01, 1, 0, 0, -.02 * gest * talkW * idleW);
    }
    boneRot(bones.upperarm_l, 1, 0, 0, liftL * idleW, false);
    boneRot(bones.upperarm_r, 1, 0, 0, liftR * idleW, false);
    boneRot(bones.upperarm_l, 0, 0, 1, -inL, false); // +Z is out for left
    boneRot(bones.upperarm_r, 0, 0, 1, inR, false);  // +Z is in for right
    boneRot(bones.lowerarm_l, 1, 0, 0, elbowL * idleW, false);
    boneRot(bones.lowerarm_r, 1, 0, 0, elbowR * idleW, false);
    boneRot(bones.lowerarm_l, 0, 1, 0, twistL * idleW, false);
    boneRot(bones.lowerarm_r, 0, 1, 0, twistR * idleW, false);
    boneRot(bones.hand_l, 1, 0, 0, wristL * idleW, false);
    boneRot(bones.hand_r, 1, 0, 0, wristR * idleW, false);
    // Idle look-around: two incommensurate sines, neck leads, head follows.
    // Mostly suppressed while talking — eyes stay on the partner.
    const look = (Math.sin(t * .21 + phase * 2.9) + .55 * Math.sin(t * .083 + phase)) *
      .055 * idleW * (1 - .75 * talkW);
    boneRot(bones.neck_01, 0, 1, 0, look * .6);
    boneRot(bones.Head, 0, 1, 0, look * .7);
    boneRot(bones.Head, 1, 0, 0, .02 * Math.sin(t * .17 + phase * 1.3) * idleW);
    applyHitReact(); // Drive79 laneP: before applyCarry so its
    // snapshot includes the reaction (restore+undo stays exact)
    applyCarry(); // Drive38 P02: snapshot = clip+life state, restored next frame before undoOffsets
  }
  return { group, setAnim, setRate, setTalk, setSeated, setCarry,
    setPunch: (pose: PunchPose | null) => { punchPoseStored = pose; },
    setHitReact: (pose: HitReactPose | null) => {
      hitPoseStored = pose; },
    setJumpCrouch: (airW: number, vy: number, crouchW: number,
      landW: number, speed = 0) => { jcAir = Math.min(1, Math.max(0, airW || 0));
      jcVy = vy || 0; jcSpeed = speed || 0; jcCrouch = Math.min(1, Math.max(0, crouchW || 0));
      jcLand = Math.min(1, Math.max(0, landW || 0)); },
    applyCarryNow,
    carryErr: () => carryErrM,
    setGroundTilt: (pitch: number, roll: number) => {
      groundPitch = pitch; groundRoll = roll; },
    setFootIkEnabled: (on: boolean) => { footIkEnabled = on; },
    plantState: () => soleVerts.length
      ? [plants[0].w, plants[1].w] as [number, number] : [-1, -1],
    setBlobGroundOffset: (dy: number, dzLocal: number) => {
      blobDy = dy; blobDz = dzLocal;
      if (blob) { blob.position.y = .02 + dy; blob.position.z = dzLocal; } },
    has: (name: string) => actions.has(name),
    resolved: () => resolved, resolvedClip: () => resolved,
    // Drive32 w04: started actions only — a never-played action's
    // getEffectiveWeight() defaults to 1, so summing all actions read
    // w=6 for Seth at spawn and could never show the T-pose shortfall.
    weight: () => !mixer ? -1
      : [...actions].reduce((s, [n, a]) =>
          s + (started.has(n) ? a.getEffectiveWeight() : 0), 0),
    fallbacks: () => fallbackCount,
    seatedErr: () => seatedErrM, contactErr: () => contactErrM,
    seatedDetail: () => seatedDetailCm, update };
}
