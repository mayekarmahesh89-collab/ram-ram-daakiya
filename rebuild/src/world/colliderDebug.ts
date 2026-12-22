// B20/60 (Drive28, L3-colliders §3-L4 / §4-B6): collider debug overlay.
//
// `?colliders=1` draws every collider as a class-coloured wireframe prism
// (footprint ring at y0, ring at y1, verticals) so a human can see, in the
// real game, whether the invisible shape coincides with the visible solid.
// This is the L4 visual-proof layer of the penetration probe; it proves
// nothing by itself (L3: headless/overlay PASS is necessary, never
// sufficient — Ratin re-tests his walk-through spots in real Chrome).
//
// Cost contract (B6 accept): ONE draw call total (a single vertex-coloured
// LineSegments; labels + legend are DOM, 0 GL draws), and zero cost when
// the flag is off — `mountColliderDebug` returns null before allocating
// any geometry, material or DOM node.
//
// Disjointness: this file imports nothing from the registry (B1) or the
// migration (B2), which land in parallel. It reads colliders structurally,
// so it works today against the legacy arrays in testLoop.ts
// (`colliders:{x,z,r}[]`, `boxColliders:{x,z,hw,hd,rot}[]`) and unchanged
// against the §2 registry shape once B1/B2 land. Lead wires it in main.ts:
//
//   import { mountColliderDebug } from './world/colliderDebug';
//   const dbg = mountColliderDebug(scene, () => ({ circles: colliders, boxes: boxColliders }));
//   // per frame (no-op cost when dbg is null): dbg?.update(cam);
//
// or, post-registry: mountColliderDebug(scene, () => registry.all()).
// The source is a getter, re-read on update(), so async GLB re-measure
// (placeGLB mutates its box after load) and dynamic register/unregister
// show up without remounting; geometry rebuilds only when the source
// signature actually changes.

import { appendToBody } from '../ui/dom.ts'; // Drive45 w12
import * as THREE from 'three';
import { heightAt } from './height';

export type ColliderClass =
  | 'hard' | 'soft' | 'pushable' | 'climbable' | 'steppable' | 'trigger' | 'nonSolid';

/** L3 §3-L4 colours (hard red, steppable green, soft yellow, pushable
 *  blue, nonSolid grey); climbable/trigger are §2 classes L4 didn't name. */
export const COLLIDER_CLASS_COLORS: Record<ColliderClass, number> = {
  hard: 0xff2222, steppable: 0x22dd55, soft: 0xffdd22, pushable: 0x2288ff,
  nonSolid: 0x888888, climbable: 0xff8800, trigger: 0xff22cc,
};

export type ColliderDebugShape =
  | { kind: 'circle'; r: number }
  | { kind: 'obb'; hw: number; hd: number; rot: number }
  | { kind: 'capsule2d'; ax: number; az: number; bx: number; bz: number; r: number }
  | { kind: 'heightfield' }; // terrain/banks: no prism, marker cross only

export interface ColliderDebugEntry {
  id: string; cls: ColliderClass;
  x: number; z: number; y0: number; y1: number;
  shape: ColliderDebugShape;
}

/** Structural view of an L3 §2 registry collider (B1 owns the real type). */
export interface RegistryColliderLike {
  id: string; cls: ColliderClass; x: number; z: number;
  y0: number; y1: number; shape: ColliderDebugShape;
}

export type ColliderDebugSource =
  | readonly RegistryColliderLike[]
  | { circles: readonly { x: number; z: number; r: number }[];
      boxes: readonly { x: number; z: number; hw: number; hd: number; rot: number }[] };

/** `?colliders=1` (any value except 0/false/off; bare `?colliders` counts). */
export function collidersDebugEnabled(search: string = location.search): boolean {
  const v = new URLSearchParams(search).get('colliders');
  return v !== null && v !== '0' && v !== 'false' && v !== 'off';
}

/** Legacy arrays have no id/class/Y (L3 §1.1-1.2): synthesise stable ids,
 *  class 'hard' (that is how resolveWorld treats every one of them), and
 *  y0 = terrain height. y1 is indicative only (legacy has no height axis);
 *  the footprint ring at y0+0.03 is the alignment truth in screenshots. */
export function legacyColliderEntries(
  circles: readonly { x: number; z: number; r: number }[],
  boxes: readonly { x: number; z: number; hw: number; hd: number; rot: number }[],
  legacyHeight = 1.2,
): ColliderDebugEntry[] {
  const out: ColliderDebugEntry[] = [];
  circles.forEach((c, i) => {
    if (!(c.r > 0)) return; // r=0 = silent non-solid (L3 §1.1); nothing to draw
    const y0 = heightAt(c.x, c.z);
    out.push({ id: `circle#${i}@${c.x.toFixed(1)},${c.z.toFixed(1)}`, cls: 'hard',
      x: c.x, z: c.z, y0, y1: y0 + legacyHeight, shape: { kind: 'circle', r: c.r } });
  });
  boxes.forEach((b, i) => {
    const y0 = heightAt(b.x, b.z);
    out.push({ id: `box#${i}@${b.x.toFixed(1)},${b.z.toFixed(1)}`, cls: 'hard',
      x: b.x, z: b.z, y0, y1: y0 + legacyHeight,
      shape: { kind: 'obb', hw: b.hw, hd: b.hd, rot: b.rot } });
  });
  return out;
}

export function normalizeColliderSource(src: ColliderDebugSource): ColliderDebugEntry[] {
  return Array.isArray(src) ? src.map(c => ({ ...c }))
    : legacyColliderEntries((src as any).circles ?? [], (src as any).boxes ?? []);
}

// ---- Pure geometry (headless-testable; no scene/DOM needed) ----

type Pt = [number, number]; // x,z footprint point

function footprint(entry: ColliderDebugEntry): Pt[] {
  const s = entry.shape;
  if (s.kind === 'circle') {
    const seg = Math.max(12, Math.min(40, Math.ceil(s.r * 10)));
    return Array.from({ length: seg }, (_, i) => {
      const a = (i / seg) * Math.PI * 2;
      return [entry.x + Math.cos(a) * s.r, entry.z + Math.sin(a) * s.r] as Pt;
    });
  }
  if (s.kind === 'obb') {
    // Local->world exactly as circleBoxPush inverts it (collision.ts):
    // wx = lx*cos + lz*sin, wz = -lx*sin + lz*cos. Drawing with any other
    // convention would show a mirrored box and hide the real mismatch.
    const cos = Math.cos(s.rot), sin = Math.sin(s.rot);
    return ([[-s.hw, -s.hd], [s.hw, -s.hd], [s.hw, s.hd], [-s.hw, s.hd]] as Pt[])
      .map(([lx, lz]) => [entry.x + lx * cos + lz * sin, entry.z - lx * sin + lz * cos] as Pt);
  }
  if (s.kind === 'capsule2d') {
    // Stadium outline: semicircle caps around each endpoint, joined by the
    // two offset side lines (parapet/fence/bund segments, L3 §2).
    const dx = s.bx - s.ax, dz = s.bz - s.az, len = Math.hypot(dx, dz) || 1;
    const ux = dx / len, uz = dz / len, px = -uz, pz = ux, pts: Pt[] = [], cap = 8;
    for (let i = 0; i <= cap; i++) { const a = (i / cap) * Math.PI;
      pts.push([s.bx + (px * Math.cos(a) + ux * Math.sin(a)) * s.r,
                s.bz + (pz * Math.cos(a) + uz * Math.sin(a)) * s.r]); }
    for (let i = 0; i <= cap; i++) { const a = (i / cap) * Math.PI;
      pts.push([s.ax + (-px * Math.cos(a) - ux * Math.sin(a)) * s.r,
                s.az + (-pz * Math.cos(a) - uz * Math.sin(a)) * s.r]); }
    return pts;
  }
  return []; // heightfield: marker only, below
}

export interface ColliderDebugLines {
  positions: Float32Array; colors: Float32Array;
  segments: number; entries: number;
  byClass: Partial<Record<ColliderClass, number>>;
}

/** All wireframes in ONE vertex-coloured buffer = one draw call. */
export function buildColliderDebugLines(entries: readonly ColliderDebugEntry[]): ColliderDebugLines {
  const pos: number[] = [], col: number[] = [];
  const byClass: Partial<Record<ColliderClass, number>> = {};
  const c = new THREE.Color();
  for (const e of entries) {
    byClass[e.cls] = (byClass[e.cls] ?? 0) + 1;
    c.setHex(COLLIDER_CLASS_COLORS[e.cls] ?? 0xffffff);
    const seg = (ax: number, ay: number, az: number, bx: number, by: number, bz: number) => {
      pos.push(ax, ay, az, bx, by, bz); col.push(c.r, c.g, c.b, c.r, c.g, c.b);
    };
    const y0 = e.y0 + 0.03, y1 = Math.max(e.y1, e.y0 + 0.05); // ring clear of z-fight
    const pts = footprint(e);
    if (!pts.length) { // heightfield / unknown: ground cross + centre post
      seg(e.x - 0.5, y0, e.z, e.x + 0.5, y0, e.z); seg(e.x, y0, e.z - 0.5, e.x, y0, e.z + 0.5);
      seg(e.x, y0, e.z, e.x, y1, e.z); continue;
    }
    for (let i = 0; i < pts.length; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length];
      seg(ax, y0, az, bx, y0, bz);            // footprint ring: alignment truth
      seg(ax, y1, az, bx, y1, bz);            // top ring (y1)
    }
    const stride = Math.max(1, Math.floor(pts.length / 8));
    for (let i = 0; i < pts.length; i += stride)
      seg(pts[i][0], y0, pts[i][1], pts[i][0], y1, pts[i][1]); // verticals
    seg(e.x - 0.15, y0, e.z, e.x + 0.15, y0, e.z); // centre cross: id anchor
    seg(e.x, y0, e.z - 0.15, e.x, y0, e.z + 0.15);
  }
  return { positions: new Float32Array(pos), colors: new Float32Array(col),
    segments: pos.length / 6, entries: entries.length, byClass };
}

// ---- Screenshot matrix (L3 §3-L4: 8 angles x proof-triangle districts) ----

export interface ColliderShot { label: string; x: number; z: number; heading: number; url: string }

/** Districts from L3: Dakghar (-18,50), chaupal/haveli (-2,41), canal
 *  ford/culvert as third vertex until johad lands (ford x=-40, culvert
 *  x=2, canal.ts/height.ts FORD_X/CULVERT_X). 8 headings around each,
 *  standing 14m out looking in, via main.ts's existing ?at=x,z,heading
 *  proof placement (heading: fx=sin, fz=cos). Worst frame first is the
 *  reviewer's ordering once shot; labels carry district+angle so frames
 *  are reproducible. */
export function colliderShotMatrix(base = ''): ColliderShot[] {
  const districts: [string, number, number][] = [
    ['dakghar', -18, 50], ['chaupal-haveli', -2, 41], ['canal-ford', -40, 0], ['culvert', 2, 0],
  ];
  const shots: ColliderShot[] = [];
  for (const [name, cx, cz] of districts)
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;              // bearing centre->camera
      const x = cx + Math.sin(a) * 14, z = cz + Math.cos(a) * 14;
      const heading = Math.atan2(cx - x, cz - z);   // look back at centre
      shots.push({ label: `${name}-${k * 45}deg`, x, z, heading,
        url: `${base}?colliders=1&at=${x.toFixed(1)},${z.toFixed(1)},${heading.toFixed(3)}` });
    }
  return shots;
}

// ---- Mounted overlay ----

export interface ColliderDebugHandle {
  /** Re-read source (rebuild only on change) + project labels. Call per frame. */
  update(camera: THREE.Camera): void;
  setVisible(v: boolean): void;
  dispose(): void;
  readonly stats: { entries: number; segments: number; draws: 1;
    byClass: Partial<Record<ColliderClass, number>> };
}

const MAX_LABELS = 40; // nearest-to-camera ids only; DOM stays cheap

export function mountColliderDebug(
  scene: THREE.Scene,
  source: () => ColliderDebugSource,
  opts: { search?: string; depthTest?: boolean; labels?: boolean } = {},
): ColliderDebugHandle | null {
  if (!collidersDebugEnabled(opts.search)) return null; // zero cost when off

  const geo = new THREE.BufferGeometry();
  const mat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true,
    opacity: 0.95, depthTest: opts.depthTest ?? false, depthWrite: false });
  const lines = new THREE.LineSegments(geo, mat);
  lines.renderOrder = 999; lines.frustumCulled = false; // debug: never culled away
  lines.name = 'collider-debug';
  scene.add(lines);

  const legend = document.createElement('div');
  legend.style.cssText = 'position:fixed;left:8px;top:8px;z-index:50;pointer-events:none;'
    + 'font:11px/1.5 monospace;color:#fff;background:rgba(0,0,0,.55);padding:6px 8px;border-radius:4px';
  appendToBody(legend);
  const labelPool: HTMLDivElement[] = [];
  if (opts.labels !== false) for (let i = 0; i < MAX_LABELS; i++) {
    const d = document.createElement('div');
    d.style.cssText = 'position:fixed;z-index:50;pointer-events:none;transform:translate(-50%,-100%);'
      + 'font:10px monospace;color:#fff;text-shadow:0 1px 2px #000;white-space:nowrap;display:none';
    appendToBody(d); labelPool.push(d);
  }

  let entries: ColliderDebugEntry[] = [], signature = '';
  let stats: ColliderDebugHandle['stats'] = { entries: 0, segments: 0, draws: 1, byClass: {} };
  const v = new THREE.Vector3();

  const sigOf = (list: ColliderDebugEntry[]) => {
    let h = list.length;
    for (const e of list) {
      const s = e.shape;
      const dim = s.kind === 'circle' ? s.r : s.kind === 'obb' ? s.hw + s.hd * 3 + s.rot * 5
        : s.kind === 'capsule2d' ? s.ax + s.bz * 3 + s.r * 5 : 0;
      h = (h * 31 + Math.round((e.x + e.z * 7 + e.y1 * 13 + dim * 17) * 100)) | 0;
    }
    return `${list.length}:${h}`;
  };
  const rebuild = () => {
    entries = normalizeColliderSource(source());
    signature = sigOf(entries);
    const built = buildColliderDebugLines(entries);
    geo.setAttribute('position', new THREE.BufferAttribute(built.positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(built.colors, 3));
    geo.computeBoundingSphere();
    stats = { entries: built.entries, segments: built.segments, draws: 1, byClass: built.byClass };
    legend.innerHTML = `colliders: ${built.entries} (${built.segments} segs, 1 draw)<br>`
      + (Object.entries(built.byClass) as [ColliderClass, number][])
        .map(([cls, n]) => `<span style="color:#${COLLIDER_CLASS_COLORS[cls].toString(16).padStart(6, '0')}">■</span> ${cls} ${n}`)
        .join(' · ');
  };
  rebuild();

  return {
    get stats() { return stats; },
    update(camera) {
      // Cheap change signature: count + rounded geometry checksum. Catches
      // GLB re-measure, register/unregister and moving dynamics; a static
      // world never rebuilds.
      const next = normalizeColliderSource(source());
      if (sigOf(next) !== signature) rebuild();
      if (!labelPool.length || !lines.visible) return;
      const near = entries
        .map(e => ({ e, d: (e.x - camera.position.x) ** 2 + (e.z - camera.position.z) ** 2 }))
        .sort((a, b) => a.d - b.d).slice(0, MAX_LABELS);
      labelPool.forEach((d, i) => {
        const item = near[i];
        if (!item) { d.style.display = 'none'; return; }
        v.set(item.e.x, item.e.y1 + 0.15, item.e.z).project(camera);
        if (v.z > 1 || v.x < -1 || v.x > 1 || v.y < -1 || v.y > 1) { d.style.display = 'none'; return; }
        d.style.display = 'block';
        d.style.left = `${(v.x * 0.5 + 0.5) * innerWidth}px`;
        d.style.top = `${(-v.y * 0.5 + 0.5) * innerHeight}px`;
        d.textContent = item.e.id;
        d.style.color = `#${COLLIDER_CLASS_COLORS[item.e.cls].toString(16).padStart(6, '0')}`;
      });
    },
    setVisible(vis) {
      lines.visible = vis; legend.style.display = vis ? 'block' : 'none';
      if (!vis) labelPool.forEach(d => { d.style.display = 'none'; });
    },
    dispose() {
      scene.remove(lines); geo.dispose(); mat.dispose();
      legend.remove(); labelPool.forEach(d => d.remove());
    },
  };
}
