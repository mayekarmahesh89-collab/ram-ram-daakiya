// P0 render quality. Defaults: hard PCF, 28 m shadow box, MSAA off.
// Old look is the existing shadow flag: ?shadow=soft (PCFSoft, 44 m,
// legacy bias). ?shadow=2048 still picks map size. ?shadow=0 disables
// the shadow pass. ?aa=1 opts into MSAA at context creation (discrete
// GPUs). ?gov=0 freezes the ladder. MSAA cannot be toggled after the
// context exists, so "MSAA off" is the boot default, not a hot step.
import * as THREE from 'three';
import { setParkedProxyCull } from './perfCull';

export const FPS_TRIP_MS = 16.7;
export const FPS_DWELL_S = 2;
export const FPS_RECOVER_MS = 12;
export const FPS_RECOVER_S = 8;
export const FPS_COOL_DOWN_S = 3;
export const FPS_COOL_UP_S = 6;

export interface FpsGov {
  level: number;
  emaMs: number;
  dwellS: number;
  coolS: number;
}

export interface Quality {
  aniso: 1 | 2 | 4;
  soft: boolean;
  half: number;
  map: number;
  parkedM: number;
  foliage: number;
  label: string;
}

export interface RenderFlags {
  aa: boolean;
  govOn: boolean;
  shadows: boolean;
  soft: boolean;
  half: number;
  map: number;
}

/** Legacy soft bias is the old 44 m / PCFSoft pair. Hard PCF uses a
 *  slightly more negative bias (no penumbra to hide acne) and a
 *  normalBias of ~0.55 texel so the tighter box keeps contact. */
export function shadowBias(soft: boolean, half: number, map: number) {
  if (soft) return { bias: -0.00015, normalBias: 0.02 * (2048 / map) };
  const texel = (2 * half) / map;
  return {
    bias: -0.0004 * (1024 / map),
    normalBias: Math.max(0.02, texel * 0.55),
  };
}

export function parseRenderFlags(params: URLSearchParams): RenderFlags {
  const raw = params.get('shadow');
  const off = raw === '0' || raw === 'off';
  const soft = raw === 'soft' || raw === 'legacy';
  const map = raw === '2048' ? 2048 : 1024;
  return {
    aa: params.get('aa') === '1',
    govOn: params.get('gov') !== '0',
    shadows: !off,
    soft: soft && !off,
    half: soft ? 44 : 28,
    map,
  };
}

/** Cheapest first. Steps that are already true at the baseline are
 *  omitted so a trip always changes pixels. MSAA is not a rung. */
export function qualityLadder(
  base: Pick<RenderFlags, 'soft' | 'half' | 'map' | 'shadows'>,
): Quality[] {
  const out: Quality[] = [{
    aniso: 4, soft: base.soft, half: base.half, map: base.map,
    parkedM: 35, foliage: 1, label: 'baseline',
  }];
  const push = (edit: (q: Quality) => Quality, label: string) => {
    const next = { ...edit(out[out.length - 1]), label };
    const prev = out[out.length - 1];
    const same = next.aniso === prev.aniso && next.soft === prev.soft
      && next.half === prev.half && next.map === prev.map
      && next.parkedM === prev.parkedM && next.foliage === prev.foliage;
    if (!same) out.push(next);
  };
  push(q => ({ ...q, aniso: 2 }), 'aniso-2');
  push(q => ({ ...q, aniso: 1 }), 'aniso-1');
  if (base.shadows) {
    push(q => ({ ...q, soft: false }), 'hard-pcf');
    push(q => ({
      ...q,
      map: Math.min(q.map, 1024),
      half: q.half > 28 ? 28 : Math.min(q.half, 20),
    }), 'shadow-box');
  }
  push(q => ({ ...q, parkedM: 22 }), 'parked-proxy');
  push(q => ({ ...q, foliage: 0.5 }), 'foliage-cap');
  return out;
}

export function fpsGovStep(
  s: FpsGov, frameMs: number, dtS: number, maxLevel: number,
): { state: FpsGov; changed: boolean } {
  const a = 1 - Math.exp(-dtS / 0.5);
  const emaMs = s.emaMs + (frameMs - s.emaMs) * a;
  let { level, dwellS, coolS } = s;
  coolS = Math.max(0, coolS - dtS);
  const slow = emaMs > FPS_TRIP_MS;
  const fast = emaMs < FPS_RECOVER_MS;
  dwellS = slow ? (dwellS > 0 ? dwellS + dtS : dtS)
    : fast ? (dwellS < 0 ? dwellS - dtS : -dtS) : 0;
  let changed = false;
  if (coolS === 0 && slow && dwellS >= FPS_DWELL_S && level < maxLevel) {
    level++; changed = true; dwellS = 0; coolS = FPS_COOL_DOWN_S;
  } else if (coolS === 0 && fast && dwellS <= -FPS_RECOVER_S && level > 0) {
    level--; changed = true; dwellS = 0; coolS = FPS_COOL_UP_S;
  }
  return { state: { level, emaMs, dwellS, coolS }, changed };
}

const _dir = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3();
const _p = new THREE.Vector3();
const _off = new THREE.Vector3();

/** Texel snap against the live shadow-camera half, not the old 44 m
 *  constant. Offset vector is preserved so light distance stays put. */
export function snapShadowTexel(sun: THREE.DirectionalLight, x: number, z: number) {
  _off.copy(sun.position).sub(sun.target.position);
  if (_off.lengthSq() < 1e-6) return;
  _dir.copy(_off).normalize();
  _right.set(0, 1, 0).cross(_dir);
  if (_right.lengthSq() < 1e-8) _right.set(1, 0, 0);
  _right.normalize();
  _up.copy(_dir).cross(_right).normalize();
  const half = Math.abs((sun.shadow.camera as THREE.OrthographicCamera).right) || 28;
  const texel = (2 * half) / Math.max(1, sun.shadow.mapSize.x);
  _p.set(x, 0, z);
  const along = _p.dot(_dir);
  const r = Math.round(_p.dot(_right) / texel) * texel;
  const u = Math.round(_p.dot(_up) / texel) * texel;
  sun.target.position.copy(_dir).multiplyScalar(along)
    .addScaledVector(_right, r).addScaledVector(_up, u);
  sun.position.copy(sun.target.position).add(_off);
  sun.target.updateMatrixWorld();
}

export function applyShadowRig(
  sun: THREE.DirectionalLight,
  renderer: { shadowMap: { enabled: boolean; type: THREE.ShadowMapType; needsUpdate: boolean } },
  q: Quality,
  shadows: boolean,
) {
  renderer.shadowMap.enabled = shadows;
  renderer.shadowMap.type = q.soft ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
  renderer.shadowMap.needsUpdate = true;
  const cam = sun.shadow.camera as THREE.OrthographicCamera;
  if (cam.right !== q.half || cam.top !== q.half) {
    cam.left = -q.half; cam.right = q.half;
    cam.top = q.half; cam.bottom = -q.half;
    cam.updateProjectionMatrix();
  }
  if (sun.shadow.mapSize.x !== q.map || sun.shadow.mapSize.y !== q.map) {
    sun.shadow.mapSize.set(q.map, q.map);
    sun.shadow.map?.dispose();
    sun.shadow.map = null;
  }
  const b = shadowBias(q.soft, q.half, q.map);
  sun.shadow.bias = b.bias;
  sun.shadow.normalBias = b.normalBias;
  sun.castShadow = shadows;
}

const TEX_KEYS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap',
  'aoMap', 'bumpMap', 'emissiveMap'] as const;

export function applyAnisotropy(root: THREE.Object3D, level: number) {
  const cap = Math.max(1, Math.min(4, level | 0));
  root.traverse(o => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      if (!m) continue;
      for (const key of TEX_KEYS) {
        const tex = (m as unknown as Record<string, THREE.Texture | null>)[key];
        if (tex && tex.anisotropy !== cap) {
          tex.anisotropy = cap;
          tex.needsUpdate = true;
        }
      }
    }
  });
}

/** Cap leaf-card and branch instance counts after compaction. Never
 *  raises count above what compaction just wrote. Recovery restores
 *  the snapshotted full count. */
export function capFoliage(root: THREE.Object3D, cap: number) {
  root.traverse(o => {
    const im = o as THREE.InstancedMesh;
    if (!im.isInstancedMesh) return;
    if (!im.name.startsWith('trees-leafCards') && !im.name.startsWith('trees-branches'))
      return;
    const ud = im.userData as { _govFull?: number };
    if (cap >= 1) {
      if (ud._govFull != null) {
        im.count = ud._govFull;
        delete ud._govFull;
      }
      return;
    }
    const prevFull = ud._govFull;
    const prevShrunk = prevFull == null ? -1 : Math.floor(prevFull * cap);
    if (prevFull == null || im.count > prevFull
        || (im.count < prevFull && im.count !== prevShrunk))
      ud._govFull = im.count;
    im.count = Math.max(0, Math.floor((ud._govFull ?? im.count) * cap));
  });
}

export function applyQuality(
  sun: THREE.DirectionalLight,
  renderer: THREE.WebGLRenderer,
  root: THREE.Object3D,
  q: Quality,
  shadows: boolean,
) {
  applyShadowRig(sun, renderer, q, shadows);
  setParkedProxyCull(q.parkedM, Math.min(30, Math.max(8, q.parkedM - 4)));
  applyAnisotropy(root, q.aniso);
}
