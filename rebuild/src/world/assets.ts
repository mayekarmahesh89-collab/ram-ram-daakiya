import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { clone as skeletonClone } from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Salvage GLBs (deploy set, 2026-12-14): real-world metres, ground origin y=0,
// nose -Z for every vehicle. We wrap each in a group rotated PI so the game
// convention holds: forward = +Z local, heading 0 = +Z world.
const loader = new GLTFLoader();
const cache = new Map<string, Promise<GLTF>>();

/** Drive8: every GLB load failure (vehicle/person/building) lands here
 *  so main.ts can surface it in the HUD — a failed house was an invisible
 *  wall, a failed person an invisible villager, console-only before. */
export const loadErrors: string[] = [];
export function reportLoadError(what: string, err: unknown) {
  const msg = `${what}: ${err instanceof Error ? err.message : String(err)}`;
  if (!loadErrors.includes(msg)) loadErrors.push(msg);
}

// Single-file bundle (real-pickup fix): the bundler injects every GLB as a
// base64 string on window.__GLB_B64 keyed by basename. Ratin's Muse web
// panel blocked the previous data:-URI fetch (CSP/iframe), so the pickup
// GLB failed there while headless file:// passed and he drove the red
// fallback box. Decoding embedded base64 + GLTFLoader.parse needs ZERO
// network/fetch/XHR, so no CSP can block it. Dev/server builds have no
// embedded map and fall through to the normal URL load.
declare global { interface Window { __GLB_B64?: Record<string, string> } }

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
    return origFetch(input, init);
  };
}

function embeddedGLB(url: string): string | undefined {
  const map = typeof window !== 'undefined' ? window.__GLB_B64 : undefined;
  if (!map) return undefined;
  return map[url.split('/').pop() ?? url] ?? map[url];
}

function parseEmbedded(b64: string): Promise<GLTF> {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return loader.parseAsync(bytes.buffer, '');
}

export function loadGLTF(url: string): Promise<GLTF> {
  let p = cache.get(url);
  if (!p) {
    const b64 = embeddedGLB(url);
    if (b64) {
      p = parseEmbedded(b64);
    } else {
      // Retry once (drive3): a transient fetch/parse failure must not
      // strand the player on the fallback body forever. On final failure
      // evict the cache entry so a later spawn can try again; callers
      // surface the error (vehicleMesh sets userData.loadError -> HUD).
      p = loader.loadAsync(url).catch(() => loader.loadAsync(url));
    }
    cache.set(url, p);
    p.catch(() => { if (cache.get(url) === p) cache.delete(url); });
  }
  return p;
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
function mergeSkinned(model: THREE.Object3D, url: string) {
  const key = castKey(url);
  const meshes: THREE.SkinnedMesh[] = [];
  model.traverse(o => { const m = o as THREE.SkinnedMesh; if (m.isSkinnedMesh) meshes.push(m); });
  if (meshes.length < 2) return;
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
    for (let i = 0; i < n; i++) {
      let r = (existing ? existing.getX(i) : 1) * col.r;
      let g = (existing ? existing.getY(i) : 1) * col.g;
      let b = (existing ? existing.getZ(i) : 1) * col.b;
      if (!plain && bones.length) {
        let k = 0;
        for (let j = 1; j < 4; j++)
          if (sw.getComponent(i, j) > sw.getComponent(i, k)) k = j;
        [r, g, b] = castColour(key, bones[si.getComponent(i, k)]?.name ?? '', r, g, b);
      }
      // The flat per-prim colours read washed/toy under the sun: a touch of
      // saturation back, plus a dust gradient (bind-pose y: feet/hems darker,
      // shoulders clean) so the figure grounds instead of floating flat.
      const luma = .2126 * r + .7152 * g + .0722 * b;
      const dust = .82 + .18 * Math.min(1, Math.max(0, pos.getY(i) / 1.2));
      r = Math.max(0, (luma + (r - luma) * 1.05) * dust);
      g = Math.max(0, (luma + (g - luma) * 1.05) * dust);
      b = Math.max(0, (luma + (b - luma) * 1.05) * dust);
      colors[i * 3] = r; colors[i * 3 + 1] = g; colors[i * 3 + 2] = b;
    }
    part.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    if (!part.attributes.uv) part.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    parts.push(part);
  }
  const merged = mergeGeometries(parts, false);
  if (!merged) return;
  const first = meshes[0];
  // Matte cloth instead of flat standard shading. Hour15: sheen .35 +
  // specular .35 was washing the cast out — a warm sheen veil over the
  // hero's pagdi (white blob) and Seth's kurta front (pink slab) exactly
  // where the camera looks. Cut both hard so baked fold/prim shading and
  // normal shading carry the form; a whisper of sheen stays for the
  // fabric edge against the sun. Same one draw.
  const single = new THREE.SkinnedMesh(merged,
    new THREE.MeshPhysicalMaterial({
      vertexColors: true, roughness: .96, side: THREE.DoubleSide,
      sheen: .16, sheenRoughness: .92, sheenColor: new THREE.Color(0xffe0b8),
      specularIntensity: .22,
    }));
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
  pickup:  { tint: 0xd6c4bc, bedTint: 0xd6c4bc, metalness: .04, roughness: .52, clearcoat: .30, clearcoatRoughness: .42, fallback: 0x74302c },
  tractor: { tint: 0xe88a7e, metalness: .04, roughness: .60, clearcoat: .16, clearcoatRoughness: .55, fallback: 0x9c4034 },
  cycle:   { tint: 0xf2ede2, metalness: .18, roughness: .44, clearcoat: .45, clearcoatRoughness: .30, fallback: 0x35604e },
  scooter: { tint: 0xe8a89c, metalness: .04, roughness: .50, clearcoat: .42, clearcoatRoughness: .36, fallback: 0x9c463c },
  auto:    { tint: 0xf2e0b4, metalness: .04, roughness: .52, clearcoat: .32, clearcoatRoughness: .40, fallback: 0xc79e2e },
  truck:   { tint: 0xf2e2cc, metalness: .03, roughness: .66, clearcoat: .14, clearcoatRoughness: .62, fallback: 0xb0a48e },
};
const PAINT_DEFAULT: PaintSpec = { tint: 0xf5efe4, metalness: .04, roughness: .56, clearcoat: .28, clearcoatRoughness: .45, fallback: 0x7a4a3a };

// Never recoloured: plates, cargo, dash/interior, mirrors, grille.
const NEVER_PAINT = /plate|crate|sack|mirror|grille|dash|interior/i;
const GLASS_NAME = /glass|window|windshield/i;
const LAMP_NAME = /light|lamp|indicator/i;
// Worn leather/vinyl seat: finish only. Canvas/canopy/roof: dead matte.
const SEAT_NAME = /seat|sit|leather/i;
const CLOTH_NAME = /canvas|canopy|roof/i;
// Dark metal trim: finish only, colour (mostly) untouched.
const TRIM = /bumper|misc|pipe|iron|chrome|exhaust/i;
// Body-paint-sounding names. `bed` gets the darker bedTint; mudguards
// (tractor daak_wheelFlapM) are paint despite the "wheel" in the name.
const PAINT_NAME = /body|hull|paint|frame|flap|fender|mudguard|bed/i;
const TYRE_NAME = /tire|tyre/i;

type Treatment = 'paint' | 'bed' | 'tyre' | 'rim' | 'trim' | 'glass' | 'lamp' | 'seat' | 'cloth';

// MeshPhysicalMaterial with the source's maps/flags carried over (its .copy()
// chokes on a plain MeshStandardMaterial source, so copy by hand).
function physicalFrom(src: THREE.MeshStandardMaterial): THREE.MeshPhysicalMaterial {
  const mat = new THREE.MeshPhysicalMaterial({
    map: src.map, normalMap: src.normalMap, roughnessMap: src.roughnessMap,
    metalnessMap: src.metalnessMap, aoMap: src.aoMap, alphaMap: src.alphaMap,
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
  mat.aoMapIntensity = src.aoMapIntensity;
  sharpen(mat.map);
  return mat;
}

// Grazing-angle detail on paint/tyres; texture is shared with the cached
// GLTF, but raising anisotropy only ever sharpens it.
function sharpen(map: THREE.Texture | null) {
  if (map && map.anisotropy < 4) { map.anisotropy = 4; map.needsUpdate = true; }
}

function treatVehicle(model: THREE.Object3D, id: string) {
  const spec = PAINT[id] ?? PAINT_DEFAULT;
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
  const treated = (src: THREE.Material, kind: Treatment) => {
    const key = src.uuid + ':' + kind;
    let mat = clones.get(key);
    if (mat) return mat;
    const std = src as THREE.MeshStandardMaterial;
    if (kind === 'paint' || kind === 'bed') {
      const phys = physicalFrom(std);
      phys.color.multiply(new THREE.Color(kind === 'bed' ? (spec.bedTint ?? spec.tint) : spec.tint));
      phys.metalness = spec.metalness;
      phys.roughness = kind === 'bed' ? Math.min(.68, spec.roughness + .18) : spec.roughness;
      phys.clearcoat = kind === 'bed' ? spec.clearcoat * .35 : spec.clearcoat;
      phys.clearcoatRoughness = spec.clearcoatRoughness;
      mat = phys;
    } else {
      mat = std.clone();
      sharpen(mat.map);
      if (kind === 'tyre') {
        // Drive3: LIGHTEN, not darken — the old 0xc2b6a6 multiply crushed
        // sidewalls to pure black and rear tyres vanished behind the
        // bumper from the chase camera (Ratin: "box without tyres").
        // Warm dusty lift keeps tread detail and reads as worn rubber.
        mat.color.multiply(new THREE.Color(1.45, 1.35, 1.22));
        mat.metalness = .10;
        mat.roughness = .86;
      } else if (kind === 'rim') {
        // Tacoma rim_main bakes near-black (.02) — pull rims toward dusty
        // steel so the hub reads from behind; rim_color (.3 grey) lands
        // as warm worn alloy. Metalness gives the sun glint.
        mat.color.lerp(new THREE.Color(0x7a7268), .5);
        mat.metalness = .45;
        mat.roughness = .42;
      } else if (kind === 'glass') {
        // prep() turned BLEND glass into alphaTest cutout: alpha .38 < .45
        // discarded every fragment (auto had no windshield). Restore real
        // glass: dark blue-grey, sharp sun glint, see-through, no depth write.
        mat.color.multiply(new THREE.Color(0x8fa5ad));
        mat.transparent = true;
        mat.opacity = Math.min(.55, Math.max(.42, mat.opacity));
        mat.alphaTest = 0;
        mat.depthWrite = false;
        mat.side = THREE.DoubleSide;
        mat.metalness = .1;
        mat.roughness = .07;
      } else if (kind === 'lamp') {
        mat.metalness = .1;
        mat.roughness = .22;
        mat.emissive.copy(mat.color).multiplyScalar(.3);
        mat.emissiveIntensity = 1;
      } else if (kind === 'seat') {
        mat.metalness = 0;
        mat.roughness = .62; // worn leather/vinyl sheen
      } else if (kind === 'cloth') {
        mat.metalness = 0;
        mat.roughness = .96;
      } else { // trim: chrome glints, iron/pipe is rough metal, bumper/misc
        // is mostly black plastic and painted metal in the atlases.
        const name = mat.name || '';
        if (/chrome/i.test(name)) {
          mat.color.multiply(new THREE.Color(1.18, 1.18, 1.22));
          mat.metalness = .65; mat.roughness = .28;
        } else if (/pipe|iron|exhaust/i.test(name)) {
          mat.color.multiply(new THREE.Color(1.02, .96, .9)); // heat/dust tint
          mat.metalness = .45; mat.roughness = .45;
        } else {
          mat.metalness = .22; mat.roughness = .55;
        }
      }
    }
    clones.set(key, mat);
    return mat;
  };
  model.traverse(o => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const isWheelMesh = /wheel/i.test(mesh.name);
    const classify = (mat: THREE.Material): Treatment | null => {
      const name = mat.name || '';
      if (GLASS_NAME.test(name)) return 'glass';
      if (LAMP_NAME.test(name)) return 'lamp';
      if (NEVER_PAINT.test(name)) return null;
      if (/rim/i.test(name)) return 'rim'; // before wheel: Tacoma wheel_FL_rim_* are hubs, not rubber
      if (TYRE_NAME.test(name)) return 'tyre';
      if (SEAT_NAME.test(name)) return 'seat'; // before wheel: daak_wheelSitM is a seat
      if (CLOTH_NAME.test(name)) return 'cloth';
      if (/wheel/i.test(name) && !/flap|fender|mudguard/i.test(name)) return 'tyre';
      if (isWheelMesh) return 'tyre'; // atlas material on a wheel: darken this clone only
      if (TRIM.test(name)) return 'trim';
      if (/bed/i.test(name)) return 'bed';
      if (PAINT_NAME.test(name)) return 'paint';
      // Unnamed/atlas material shared with the wheels (scooter vespa, truck
      // rusty): on a non-wheel mesh it is the bodywork, so paint it.
      if ((meshCount.get(mat.uuid) ?? 0) > 1) return 'paint';
      return null;
    };
    // Glass must not cast a solid shadow (prep() turned shadows on for all).
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    if (GLASS_NAME.test(mesh.name) || mats.some(m => GLASS_NAME.test(m.name || '')))
      mesh.castShadow = false;
    if (Array.isArray(mesh.material)) {
      mesh.material = mesh.material.map(mat => {
        const kind = (mat as THREE.MeshStandardMaterial).isMeshStandardMaterial ? classify(mat) : null;
        return kind ? treated(mat, kind) : mat;
      });
    } else if ((mesh.material as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
      const kind = classify(mesh.material);
      if (kind) mesh.material = treated(mesh.material, kind);
    }
  });
}

const VEHICLE_URL: Record<string, string> = {
  pickup: 'assets/pickup.glb', tractor: 'assets/tractor.glb',
  cycle: 'assets/cycle.glb', scooter: 'assets/scooter.glb',
  auto: 'assets/auto.glb', truck: 'assets/truck.glb',
};

/** Preload all six vehicle GLBs at startup (drive3) so switching with
 *  1-6 never shows a fallback body. Failures are swallowed here — the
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
  pickup:  { w: 1.68, len: 4.2, bodyH: .62, cabH: .62, cabLen: 1.7, cabZ: .35,
             rF: .364, rR: .364, track: 1.46, wheelW: .26, axleF: 1.52, axleR: -1.38, layout: 'four' },
  cycle:   { w: .18, len: 1.7, bodyH: .45, cabH: 0, cabLen: 0, cabZ: 0,
             rF: .32, rR: .32, track: 0, wheelW: .09, axleF: .6, axleR: -.6, layout: 'two' },
  tractor: { w: 1.45, len: 3.2, bodyH: .7, cabH: .8, cabLen: 1.2, cabZ: -.5,
             rF: .38, rR: .7, track: 1.5, wheelW: .3, axleF: 1.2, axleR: -.98, layout: 'four' },
  scooter: { w: .4, len: 1.8, bodyH: .55, cabH: .35, cabLen: .8, cabZ: -.2,
             rF: .23, rR: .23, track: 0, wheelW: .13, axleF: .67, axleR: -.67, layout: 'two' },
  auto:    { w: 1.2, len: 2.5, bodyH: .65, cabH: .75, cabLen: 1.6, cabZ: -.1,
             rF: .27, rR: .27, track: 1.15, wheelW: .24, axleF: 1.0, axleR: -1.0, layout: 'auto' },
  truck:   { w: 1.75, len: 5.2, bodyH: .9, cabH: .9, cabLen: 1.6, cabZ: 1.7,
             rF: .36, rR: .36, track: 1.69, wheelW: .26, axleF: 1.47, axleR: -1.13, layout: 'four' },
};
const FALLBACK_DEFAULT: FallbackSpec = FALLBACK.pickup;
const fallbackTyreMat = new THREE.MeshStandardMaterial({ color: 0x2e2a26, roughness: .9 });
const fallbackHubMat = new THREE.MeshStandardMaterial({ color: 0x9a9284, roughness: .45, metalness: .45 });
const fallbackGlassMat = new THREE.MeshStandardMaterial({ color: 0x2c3a40, roughness: .12, metalness: .1 });

function fallbackVehicle(id: string) {
  const f = FALLBACK[id] ?? FALLBACK_DEFAULT;
  const spec = PAINT[id] ?? PAINT_DEFAULT;
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(f.w, f.bodyH, f.len),
    new THREE.MeshPhysicalMaterial({
      color: spec.fallback, roughness: spec.roughness, metalness: spec.metalness,
      clearcoat: spec.clearcoat, clearcoatRoughness: spec.clearcoatRoughness,
    }));
  body.position.y = .42 + f.bodyH / 2; // body bottom ~0.42m: wheel tops + hubs show below it
  body.castShadow = true; g.add(body);
  if (f.cabH > 0) {
    const cab = new THREE.Mesh(
      new THREE.BoxGeometry(f.w * .88, f.cabH, f.cabLen), fallbackGlassMat);
    cab.position.set(0, .42 + f.bodyH + f.cabH / 2 - .05, f.cabZ);
    cab.castShadow = true; g.add(cab);
  }
  // Grounded wheels: tyre cylinder + proud hub, geometry pre-rotated so
  // mesh.rotation.x spins around the axle. Corners: 0 FL 1 FR 2 RL 3 RR
  // (centre wheels report their axle's left corner + centre flag, same
  // convention as the GLB wheelInfo below).
  const wheelW = f.wheelW;
  // Wheels sit PROUD of the body sides (outer edge ~7cm out): at true
  // track the rear pair hides behind the body from the chase camera and
  // the fallback reads as a tyreless box again (drive3 spawn proof).
  const xOff = Math.max(f.track / 2, f.w / 2 - wheelW / 2 + .07);
  const spots: { x: number; z: number; r: number; corner: number; centre: boolean }[] =
    f.layout === 'two'
      ? [{ x: 0, z: f.axleF, r: f.rF, corner: 0, centre: true },
         { x: 0, z: f.axleR, r: f.rR, corner: 2, centre: true }]
      : f.layout === 'auto'
        ? [{ x: 0, z: f.axleF, r: f.rF, corner: 0, centre: true },
           { x: -xOff, z: f.axleR, r: f.rR, corner: 2, centre: false },
           { x: xOff, z: f.axleR, r: f.rR, corner: 3, centre: false }]
        : [{ x: -xOff, z: f.axleF, r: f.rF, corner: 0, centre: false },
           { x: xOff, z: f.axleF, r: f.rF, corner: 1, centre: false },
           { x: -xOff, z: f.axleR, r: f.rR, corner: 2, centre: false },
           { x: xOff, z: f.axleR, r: f.rR, corner: 3, centre: false }];
  const wheelInfo: { node: THREE.Object3D; corner: number; baseY: number;
    basePosY: number; steer: boolean; centre: boolean }[] = [];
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
    wheel.position.set(w.x, w.r, w.z); // grounded: contact patch at y=0
    g.add(wheel);
    spin.push(wheel);
    const isFront = w.corner < 2;
    if (isFront) steer.push(wheel);
    wheelInfo.push({ node: wheel, corner: w.corner, baseY: 0,
      basePosY: w.r, steer: isFront, centre: w.centre });
  }
  return { group: g, spin, steer, wheelInfo };
}

/** Group returned immediately with a wheeled fallback body; the real GLB
 *  swaps in when loaded (userData.loaded). Driving stays disabled in
 *  main.ts until loaded (or loadError, which the HUD surfaces). */
export function vehicleMesh(id: string): THREE.Group {
  const g = new THREE.Group();
  const fb = fallbackVehicle(id);
  g.add(fb.group);
  g.userData.wheels = fb.steer;
  g.userData.spin = fb.spin;
  g.userData.wheelInfo = fb.wheelInfo;
  loadGLTF(VEHICLE_URL[id]).then(gltf => {
    const model = skeletonClone(gltf.scene);
    prep(model);
    treatVehicle(model, id);
    model.rotation.y = Math.PI; // nose -Z -> forward +Z
    g.remove(fb.group);
    g.add(model);
    const spin: THREE.Object3D[] = [], steer: THREE.Object3D[] = [];
    // Per-wheel data for individual suspension: corner identity from the
    // node name, rest position (travel is applied as y offset from it),
    // steer flag. Nested wheel-part meshes excluded: *_mesh (cycle/
    // scooter) and Tacoma wheel_FL_tire/_rim_* children — matching those
    // double-spun and double-suspended the wheel (drive3).
    const wheelInfo: { node: THREE.Object3D; corner: number; baseY: number;
      basePosY: number; steer: boolean; centre: boolean }[] = [];
    model.traverse(o => {
      if (/^wheel_/i.test(o.name) && !/_(mesh|tire|tyre|rim)/i.test(o.name)) {
        spin.push(o);
        const isFront = /wheel_F/i.test(o.name);
        if (isFront) steer.push(o);
        o.userData.baseY = o.rotation.y;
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
        wheelInfo.push({ node: o, corner, baseY: o.rotation.y,
          basePosY: o.position.y, steer: isFront,
          centre: /^wheel_[fr]$/i.test(o.name) });
      }
    });
    g.userData.spin = spin;
    g.userData.wheels = steer;
    g.userData.wheelInfo = wheelInfo;
    g.userData.loaded = true;
  }).catch(err => {
    // Never silent (drive3): main.ts shows this in the HUD and re-enables
    // driving on the wheeled fallback instead of stranding the player.
    console.warn('GLB failed after retry, keeping wheeled fallback', id, err);
    reportLoadError(id, err);
    g.userData.loadError = `${id}: ${err instanceof Error ? err.message : String(err)}`;
  });
  return g;
}

export interface Person {
  group: THREE.Group;
  setAnim: (name: string) => void;
  /** Dialogue intensity 0..1 (1 = speaking, ~.35 = listening, 0 = not in
   *  dialogue). Just stores a target; update() eases toward it, so callers
   *  may pass raw per-line values every frame or only on line change. */
  setTalk: (w: number) => void;
  update: (dt: number) => void;
}

// Procedural idle layer. The cast GLBs share one rig (pelvis, spine_01..03,
// clavicle_l/r, upperarm/lowerarm_l/r, neck_01, Head) and every clip keys
// every bone's rotation (pelvis also translation), so small offsets applied
// AFTER mixer.update() are overwritten next frame and never accumulate.
// Axes verified from the GLBs' rest pose: spine/pelvis parents are world-like
// (X = character's left, Y = up, Z = back; character faces -Z), pelvis sits
// under `root` whose local Z is up and Y is forward, and upperarm local X is
// the lateral (swing) axis once the arm hangs, local Z the abduction axis.
const _q = new THREE.Quaternion();
const _axis = new THREE.Vector3();
function boneRot(b: THREE.Object3D | undefined, x: number, y: number, z: number,
                 angle: number, pre = true) {
  if (!b || !angle) return;
  _q.setFromAxisAngle(_axis.set(x, y, z), angle);
  if (pre) b.quaternion.premultiply(_q); else b.quaternion.multiply(_q);
}
let personSeq = 0;

/** Animated cast member (hero/NPC). Idle/walk clips from the GLB when present. */
export function personMesh(url: string): Person {
  const group = new THREE.Group();
  let mixer: THREE.AnimationMixer | null = null;
  const actions = new Map<string, THREE.AnimationAction>();
  const started = new Set<string>();
  let current = '';   // requested name (guards repeat setAnim calls)
  let resolved = '';  // clip actually playing (after Idle fallback)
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
  const [bulk, torsoBulk, thighBulk] = build[castKey(url)];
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
  let blob: THREE.Mesh | null = null;
  loadGLTF(url).then(gltf => {
    const model = skeletonClone(gltf.scene);
    mergeSkinned(model, url);
    prep(model);
    // blob shadow instead of ~15 shadow-pass draws per person
    model.traverse(o => { (o as THREE.Mesh).castShadow = false; });
    blob = new THREE.Mesh(new THREE.CircleGeometry(.42, 20),
      new THREE.MeshBasicMaterial({ color: 0x1a2410, transparent: true, opacity: .32, depthWrite: false }));
    blob.rotation.x = -Math.PI / 2; blob.position.y = .02;
    blob.scale.set(.95, 1.28, 1); // ellipse, long front-to-back
    group.add(model, blob);
    for (const name of ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'clavicle_l',
      'clavicle_r', 'upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r',
      'hand_l', 'hand_r', 'neck_01', 'Head',
      'thigh_l', 'thigh_r', 'calf_l', 'calf_r', 'foot_l', 'foot_r'])
      bones[name] = model.getObjectByName(name) ?? undefined;
    mixer = new THREE.AnimationMixer(model);
    for (const clip of gltf.animations) actions.set(clip.name, mixer.clipAction(clip));
    setAnim('Idle_Loop');
  }).catch(err => { console.warn('person GLB failed', url, err);
    reportLoadError(url.split('/').pop() ?? url, err);
    group.userData.loadError = String(err instanceof Error ? err.message : err); });
  function setAnim(name: string) {
    if (!mixer || current === name) return;
    const next = actions.get(name) ?? actions.get('Idle_Loop');
    if (!next) return;
    const prev = actions.get(resolved);
    if (next.getClip().name === resolved && prev) { current = name; return; }
    resolved = next.getClip().name;
    next.reset();
    // Idle clips run at a per-person rate and start mid-cycle, so five NPCs
    // sharing Idle_Loop don't move as one. Walk keeps rate 1 (foot speed).
    if (/Idle/.test(resolved)) {
      next.timeScale = idleRate;
      if (!started.has(resolved)) next.time = (phase / (Math.PI * 2)) * next.getClip().duration;
    } else next.timeScale = 1;
    started.add(resolved);
    next.fadeIn(.25).play();
    if (prev && prev !== next) prev.fadeOut(.25);
    current = name;
  }
  // w||0: a NaN would poison talkW and every bone quaternion after it.
  function setTalk(w: number) { talkTarget = Math.min(1, Math.max(0, w || 0)); }
  function update(dt: number) {
    if (!mixer) return;
    mixer.update(dt);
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
    const idleTarget = /Idle/.test(resolved) ? 1 : 0;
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
    if (idleW < .01) return;
    // Weight shift: slow dwell-shaped sway (tanh flattens the extremes, so
    // they settle on one leg, then drift across). Pelvis translates/rolls,
    // spine+head counter-roll to stay level, blob shadow follows the mass.
    const raw = Math.sin(t * Math.PI * 2 / shiftPeriod + phase * 1.7);
    const shift = Math.tanh(raw * 1.7) / Math.tanh(1.7); // -1..1, with dwell
    const roll = .05 * shift * shiftAmp;
    if (bones.pelvis) {
      bones.pelvis.position.x += .022 * shift * shiftAmp;
      bones.pelvis.position.z -= .008 * Math.abs(shift) * shiftAmp; // root Z = up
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
    const armOut = (.03 * breath + .02 * sway + .012) * idleW; // never glued to ribs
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
      const dom = talkW * idleW, sub = dom * .45;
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
  }
  return { group, setAnim, setTalk, update };
}
