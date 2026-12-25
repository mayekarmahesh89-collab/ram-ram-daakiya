// Drive79 laneJ: ORIGINAL procedural Indian truck-art paint.
//
// Every motif is drawn from code at runtime (floral vine border,
// diamond band, rising sun, peacock with eye-spot tail, lotus,
// "HORN OK PLEASE" / "USE DIPPER AT NIGHT" lettering, generic
// evil-eye roundel) in the generic vocabulary of Indian truck art.
// No photo, texture or third-party artwork is downloaded, traced or
// shipped: zero-fetch bundle safe, no licence encumbrance. The same
// artwork is generated offline by gen_truck_paint.py (lane folder)
// for review; this canvas twin keeps the game asset-free.
//
// Applied as thin decal planes hugging the cargo boards (the GLB
// atlases have no spare UV island for a full repaint, and repainting
// the shared truck atlas would also paint the wheels). Planes sit
// 6-15 mm proud of the measured body shell with polygonOffset, so
// no z-fighting and no collider/physics change. castShadow=false:
// the cargo box already casts; a decal shadow would double-darken.
import * as THREE from 'three';

const C = {
  red: '#b22c20', orange: '#e06e1e', marigold: '#f0b22c',
  cream: '#f6e8c8', green: '#266e42', teal: '#10686e',
  peacock: '#12548c', ink: '#261c18', pink: '#de606e', leaf: '#4a8c3e',
};

type Ctx = CanvasRenderingContext2D;

function petal(g: Ctx, cx: number, cy: number, len: number, wid: number,
               ang: number, fill: string) {
  g.save(); g.translate(cx, cy); g.rotate(ang);
  g.beginPath(); g.moveTo(-len, 0);
  g.quadraticCurveTo(0, -wid * 2, len, 0);
  g.quadraticCurveTo(0, wid * 2, -len, 0);
  g.fillStyle = fill; g.fill();
  g.strokeStyle = C.ink; g.lineWidth = 3; g.stroke(); g.restore();
}

function flower(g: Ctx, cx: number, cy: number, r: number,
                petalC: string, centreC: string) {
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    petal(g, cx + Math.cos(a) * r * .4, cy + Math.sin(a) * r * .4,
          r * .62, r * .3, a, petalC);
  }
  g.beginPath(); g.arc(cx, cy, r * .34, 0, 7);
  g.fillStyle = centreC; g.fill();
  g.strokeStyle = C.ink; g.lineWidth = 3; g.stroke();
}

function vineBorder(g: Ctx, x0: number, y: number, x1: number) {
  g.strokeStyle = C.leaf; g.lineWidth = 7;
  g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke();
  const cols = [C.pink, C.marigold, C.cream, C.orange];
  let i = 0;
  for (let x = x0 + 46; x < x1; x += 92, i++)
    flower(g, x, y + (i % 2 ? 14 : -14), 30, cols[i % 4],
           i % 2 ? C.red : C.marigold);
}

function diamondBand(g: Ctx, x0: number, y0: number, x1: number, y1: number) {
  const cols = [C.marigold, C.red, C.teal, C.cream];
  let i = 0;
  for (let x = x0; x < x1; x += 64, i++) {
    const cx = x + 32, cy = (y0 + y1) / 2;
    g.beginPath();
    g.moveTo(cx, y0 + 4); g.lineTo(x + 60, cy);
    g.lineTo(cx, y1 - 4); g.lineTo(x + 4, cy); g.closePath();
    g.fillStyle = cols[i % 4]; g.fill();
    g.strokeStyle = C.ink; g.lineWidth = 3; g.stroke();
  }
}

function sun(g: Ctx, cx: number, cy: number, r: number) {
  for (let i = 0; i < 16; i++) {
    const a = i * Math.PI / 8;
    petal(g, cx + Math.cos(a) * r * 1.05, cy + Math.sin(a) * r * 1.05,
          r * .42, r * .15, a, i % 2 ? C.orange : C.marigold);
  }
  g.beginPath(); g.arc(cx, cy, r, 0, 7);
  g.fillStyle = C.marigold; g.fill();
  g.strokeStyle = C.ink; g.lineWidth = 5; g.stroke();
  g.beginPath(); g.arc(cx, cy, r * .68, 0, 7);
  g.fillStyle = C.orange; g.fill();
  g.strokeStyle = C.cream; g.lineWidth = 4; g.stroke();
  g.strokeStyle = C.ink; g.lineWidth = 5; g.lineCap = 'round';
  for (const dx of [-.3, .3]) {
    g.beginPath(); g.arc(cx + dx * r, cy - r * .12, r * .16, .3, Math.PI - .3); g.stroke();
  }
  g.beginPath(); g.arc(cx, cy + r * .08, r * .34, .35, Math.PI - .35); g.stroke();
}

function peacock(g: Ctx, cx: number, cy: number, s: number, flip = 1) {
  for (let i = -5; i <= 5; i++) {           // fanned tail, eye-spots
    const a = -Math.PI / 2 + i * .21;
    const ex = cx + Math.cos(a) * s * 1.9, ey = cy + Math.sin(a) * s * 1.9;
    g.strokeStyle = C.green; g.lineWidth = Math.max(4, s * .09);
    g.beginPath(); g.moveTo(cx, cy); g.lineTo(ex, ey); g.stroke();
    petal(g, ex, ey, s * .34, s * .17, a, C.teal);
    g.beginPath(); g.arc(ex, ey, s * .13, 0, 7);
    g.fillStyle = C.peacock; g.fill();
    g.strokeStyle = C.marigold; g.lineWidth = 3; g.stroke();
    g.beginPath(); g.arc(ex, ey, s * .05, 0, 7);
    g.fillStyle = C.cream; g.fill();
  }
  petal(g, cx, cy, s * .95, s * .5, Math.PI / 2, C.peacock);  // body
  g.strokeStyle = C.marigold; g.lineWidth = 4;                // scallops
  for (let i = 0; i < 4; i++) {
    g.beginPath();
    g.arc(cx, cy - s * .15 + i * s * .24, s * .5, .35, Math.PI - .35);
    g.stroke();
  }
  const hx = cx + flip * s * .62, hy = cy - s * 1.25;         // neck/head
  g.strokeStyle = C.peacock; g.lineWidth = Math.max(8, s * .3);
  g.lineCap = 'round'; g.beginPath();
  g.moveTo(cx + flip * s * .18, cy - s * .55);
  g.quadraticCurveTo(cx + flip * s * .55, cy - s * .95, hx, hy); g.stroke();
  g.beginPath(); g.arc(hx, hy, s * .26, 0, 7);
  g.fillStyle = C.peacock; g.fill();
  g.strokeStyle = C.ink; g.lineWidth = 3; g.stroke();
  for (const i of [-1, 0, 1]) {                               // crest
    const ex = hx + i * s * .22, ey = hy - s * .62;
    g.strokeStyle = C.ink; g.lineWidth = 3;
    g.beginPath(); g.moveTo(hx, hy - s * .2); g.lineTo(ex, ey); g.stroke();
    g.beginPath(); g.arc(ex, ey, s * .09, 0, 7);
    g.fillStyle = C.marigold; g.fill(); g.stroke();
  }
  g.beginPath();                                              // beak
  g.moveTo(hx + flip * s * .24, hy - s * .05);
  g.lineTo(hx + flip * s * .58, hy + s * .06);
  g.lineTo(hx + flip * s * .22, hy + s * .16); g.closePath();
  g.fillStyle = C.marigold; g.fill();
  g.strokeStyle = C.ink; g.stroke();
  g.beginPath(); g.arc(hx + flip * s * .02, hy - s * .1, 4, 0, 7);
  g.fillStyle = C.cream; g.fill();
}

function lotus(g: Ctx, cx: number, cy: number, s: number) {
  const cols = [C.teal, C.pink, C.cream, C.pink, C.cream, C.pink, C.teal];
  cols.forEach((c, i) => {
    const a = (i - 3) * .35;
    petal(g, cx + Math.sin(a) * s * .55, cy, s * .62, s * .26,
          -Math.PI / 2 + a, c);
  });
  g.strokeStyle = C.teal; g.lineWidth = 8;
  g.beginPath(); g.arc(cx, cy + s * .2, s * 1.15, .3, Math.PI - .3); g.stroke();
}

function lettering(g: Ctx, cx: number, cy: number, text: string,
                   size: number, fill: string) {
  g.font = `bold ${size}px Georgia, 'Times New Roman', serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.strokeStyle = C.ink; g.lineWidth = size * .14;
  g.strokeText(text, cx + 3, cy + 3);
  g.fillStyle = fill; g.fillText(text, cx, cy);
}

function frame(g: Ctx, w: number, h: number) {
  g.strokeStyle = C.cream; g.lineWidth = 8;
  g.strokeRect(26, 26, w - 52, h - 52);
  g.strokeStyle = C.marigold; g.lineWidth = 4;
  g.strokeRect(42, 42, w - 84, h - 84);
  for (const [cx, cy] of [[26, 26], [w - 26, 26], [26, h - 26], [w - 26, h - 26]])
    flower(g, cx, cy, 34, C.pink, C.marigold);
}

/** Drive91 board relief: real truck boards are planks/pressed
 *  panels with rails and fasteners, not a flat printed poster.
 *  Plank tonal steps, rail shadows and bolt heads (with rust
 *  halos) drawn over the art, under the weathering; the panel
 *  material also uses the canvas as a bump map so sun raking
 *  across the side catches seams/lettering edges. */
export const TRUCK_PAINT_BUMP = .02;
function boardDetail(g: Ctx, w: number, h: number) {
  const plank = w / 12;
  for (let i = 0; i < 12; i++) {           // plank tonal steps
    g.fillStyle = i % 2 ? 'rgba(255,240,210,.045)'
      : 'rgba(20,12,8,.05)';
    g.fillRect(i * plank, 0, plank, h);
    g.fillStyle = 'rgba(15,10,6,.35)';     // seam shadow + highlight
    g.fillRect(i * plank - 2, 0, 3, h);
    g.fillStyle = 'rgba(255,244,214,.13)';
    g.fillRect(i * plank + 1, 0, 2, h);
  }
  for (const [y, hh] of [[0, 54], [h - 64, 64]] as const) {
    const grad = g.createLinearGradient(0, y, 0, y + hh);
    grad.addColorStop(0, 'rgba(18,12,8,.34)');
    grad.addColorStop(.25, 'rgba(18,12,8,.10)');
    grad.addColorStop(1, 'rgba(18,12,8,0)');
    g.fillStyle = grad; g.fillRect(0, y, w, hh);   // rail shadow
  }
  for (let i = 0; i <= 12; i++)            // bolt heads on seams
    for (const y of [h * .055, h * .5, h * .945]) {
      const x = Math.min(w - 14, Math.max(14, i * plank));
      g.beginPath(); g.arc(x, y, 11, 0, 7);
      g.fillStyle = 'rgba(110,58,26,.30)'; g.fill();  // rust halo
      g.beginPath(); g.arc(x, y, 6, 0, 7);
      g.fillStyle = '#3a2e24'; g.fill();
      g.strokeStyle = 'rgba(255,240,210,.5)'; g.lineWidth = 2;
      g.beginPath(); g.arc(x, y, 6, Math.PI * 1.05, Math.PI * 1.65);
      g.stroke();                          // sun catch on bolt edge
    }
}

/** Deterministic weathering: sun-fade, road dust, scratches. */
function weather(g: Ctx, w: number, h: number, dustH: number) {
  let seed = 79;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const grad = g.createLinearGradient(0, h - dustH, 0, h);
  grad.addColorStop(0, 'rgba(122,92,58,0)');
  grad.addColorStop(1, 'rgba(122,92,58,.68)'); // Drive86 heavier road dust
  g.fillStyle = grad; g.fillRect(0, h - dustH, w, dustH);
  for (let i = 0; i < 2200; i++) {
    g.fillStyle = rnd() < .5 ? 'rgba(60,44,30,.18)' : 'rgba(246,232,200,.13)';
    g.beginPath();
    g.arc(rnd() * w, rnd() * h, .6 + rnd() * 2, 0, 7); g.fill();
  }
  g.lineWidth = 2;
  for (let i = 0; i < 40; i++) {
    const x = rnd() * w, y = rnd() * h, a = rnd() * Math.PI, ln = 14 + rnd() * 76;
    g.strokeStyle = `rgba(70,54,40,${.2 + rnd() * .25})`;
    g.beginPath(); g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * ln, y + Math.sin(a) * ln); g.stroke();
  }
  // Drive87 rusty-theme realism: paint chips + rust weep. Chips
  // expose dark primer/rust (clustered low + along board seams),
  // streaks run DOWN from chip/bolt points -- real Indian truck
  // boards rust from fasteners and stone chips, not uniformly.
  // Deterministic (same seed stream); lettering stays readable
  // (chips small, streak alpha capped).
  for (let i = 0; i < 260; i++) {
    const x = rnd() * w, y = h * (.35 + .65 * rnd() * rnd());
    const r = 1.5 + rnd() * 5;
    g.fillStyle = rnd() < .55 ? 'rgba(94,52,28,.55)' : 'rgba(52,38,28,.5)';
    g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    if (rnd() < .4) { // rust weep streak below the chip
      const ln = 26 + rnd() * 90;
      const sg = g.createLinearGradient(0, y, 0, y + ln);
      sg.addColorStop(0, 'rgba(110,58,26,.34)');
      sg.addColorStop(1, 'rgba(110,58,26,0)');
      g.fillStyle = sg; g.fillRect(x - r * .5, y, r, ln);
    }
  }
  for (let i = 0; i < 26; i++) { // grime tide-line scuffs, lower board
    const y = h - dustH * (.4 + rnd() * .8);
    g.strokeStyle = `rgba(48,36,24,${.14 + rnd() * .16})`;
    g.lineWidth = 2 + rnd() * 4;
    g.beginPath(); g.moveTo(rnd() * w * .7, y);
    g.lineTo(w * (.3 + rnd() * .7), y + (rnd() - .5) * 10); g.stroke();
  }
  g.fillStyle = 'rgba(250,238,205,.10)';   // sun fade (Drive86 .16 washed pale; rust carries age now)
  g.fillRect(0, 0, w, h);
}

function makeCanvas(w: number, h: number, draw: (g: Ctx) => void) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  draw(cv.getContext('2d')!);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

let sideTex: THREE.Texture | null = null;
let rearTex: THREE.Texture | null = null;

/** Side art in 2048x1024 art coords (atlas scales it .5). */
function drawSideArt(g: Ctx) {
    const grad = g.createLinearGradient(0, 0, 0, 1024);
    grad.addColorStop(0, '#18604a'); grad.addColorStop(1, '#0e463a');
    g.fillStyle = grad; g.fillRect(0, 0, 2048, 1024);
    g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 3;   // board seams
    for (let x = 0; x < 2048; x += 170) {
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 1024); g.stroke();
    }
    frame(g, 2048, 1024);
    diamondBand(g, 70, 62, 1978, 128);
    vineBorder(g, 80, 920, 1968);
    sun(g, 330, 430, 128);
    peacock(g, 1060, 560, 150);
    lotus(g, 1680, 640, 120);
    flower(g, 660, 300, 66, C.pink, C.marigold);
    flower(g, 1500, 300, 58, C.marigold, C.red);
    lettering(g, 1024, 225, 'RAM RAM  ·  SARSONPUR', 92, C.cream);
    lettering(g, 330, 720, 'JAI HO', 64, C.marigold);
    lettering(g, 1680, 800, 'KEEP DISTANCE', 56, C.cream);
    boardDetail(g, 2048, 1024); // Drive91 plank/rail/bolt relief
    weather(g, 2048, 1024, 90);
}

export function truckSideTexture(): THREE.Texture {
  sideTex ??= makeCanvas(2048, 1024, drawSideArt);
  return sideTex;
}

/** Rear art in 1536x1024 art coords (atlas scales it .5). */
function drawRearArt(g: Ctx) {
    const grad = g.createLinearGradient(0, 0, 0, 1024);
    grad.addColorStop(0, '#a6281e'); grad.addColorStop(1, '#801e1a');
    g.fillStyle = grad; g.fillRect(0, 0, 1536, 1024);
    g.strokeStyle = C.ink; g.lineWidth = 10;              // door split
    g.beginPath(); g.moveTo(768, 0); g.lineTo(768, 1024); g.stroke();
    frame(g, 1536, 1024);
    vineBorder(g, 80, 108, 1456);
    peacock(g, 330, 520, 105, 1);
    peacock(g, 1206, 520, 105, -1);
    sun(g, 768, 400, 92);
    for (const [r, c] of [[58, C.cream], [42, C.peacock], [24, C.ink]] as const) {
      g.beginPath(); g.arc(768, 215, r, 0, 7);            // evil-eye roundel
      g.fillStyle = c; g.fill();
      g.strokeStyle = C.ink; g.lineWidth = 3; g.stroke();
    }
    lettering(g, 768, 600, 'HORN', 150, C.cream);
    lettering(g, 768, 745, 'OK PLEASE', 150, C.marigold);
    lettering(g, 768, 875, 'USE DIPPER AT NIGHT', 62, C.cream);
    boardDetail(g, 1536, 1024);
    weather(g, 1536, 1024, 130);
}

export function truckRearTexture(): THREE.Texture {
  rearTex ??= makeCanvas(1536, 1024, drawRearArt);
  return rearTex;
}

/** Drive126 lane-perf H2: ONE 1024x1024 decal atlas (5.33MiB
 *  resident) replacing side 2048x1024 (10.67) + rear 1536x1024
 *  (8.00) = 18.67MiB: -13.33MiB. Layout (canvas coords): side
 *  art scaled into (0,0)-(1024,512), rear into (0,512)-
 *  (768,1024). With flipY that is side UV v[.5,1], rear
 *  u[0,.75] v[0,.5] (panelGeometry remaps the V-crops into
 *  those regions). Lettering is half linear resolution:
 *  screenshot gate both sides + rear, unmirrored. The legacy
 *  side/rear texture exports above stay for tests/tools but
 *  attachTruckPaint no longer uploads them. */
let atlasTex: THREE.Texture | null = null;
export function truckPaintAtlasTexture(): THREE.Texture {
  atlasTex ??= makeCanvas(1024, 1024, g => {
    g.save(); g.scale(.5, .5); drawSideArt(g); g.restore();
    g.save(); g.translate(0, 512); g.scale(.5, .5);
    drawRearArt(g); g.restore();
  });
  return atlasTex;
}

/** Decal placement in GLB-local space (nose -Z, before the rotY(PI)
 *  wrap in vehicleMesh). Drive80 laneJ RE-MEASURED from the shipped
 *  GLBs (decoded vertices, not overall bounds): the Drive79 panels
 *  were sized off the truck's overall shell (x +-1.14, y to 2.30 =
 *  cab) and would have floated ~0.8 m above the actual bed.
 *  Truck bed wall: z 0..2.58, top y 1.28 (z<.5) rising to 1.42 at
 *  the rear, side |x| 1.01 (front) -> 1.05 (rear); rear face
 *  z 2.576, y .65-1.42. Lorry (Digiboy mini-truck) bed wall:
 *  trim |x| .798, top y ~1.05, z 0..1.92; rear face z 1.923,
 *  y .71-1.06, rear lamps x +-.35-.69 / y .59-.83 (rear panel
 *  sits between them). Panels are long/low like the real beds, so
 *  each texture is V-cropped (cropY = [offset, repeat]) to keep
 *  lettering unstretched instead of squashing the 2:1 / 3:2 art.
 *  If the Mint CC0 decorated-truck GLB (kept-assets, body
 *  x +-1.22 / y to 3.34 / z +-3.67) replaces truck.glb, DELETE
 *  the truck entry: these panels would be buried inside it and
 *  its own decorated boards supersede decals. Lorry entry stays. */
export const TRUCK_PAINT_PANELS: Record<string, {
  sideX: number; sideLen: number; sideH: number; sideY: number; sideZ: number;
  rearZ: number; rearW: number; rearH: number; rearY: number;
  sideCropY: [number, number]; rearCropY: [number, number];
  sideXL?: number; rearCX?: number;
}> = {
  truck: { sideX: 1.060, sideLen: 2.30, sideH: 0.74, sideY: 0.94, sideZ: 1.30,
           rearZ: 2.588, rearW: 1.85, rearH: 0.74, rearY: 0.94,
           sideCropY: [0.17, 0.643], rearCropY: [0.08, 0.60] },
  lorry: { sideX: 0.806, sideLen: 1.60, sideH: 0.40, sideY: 0.85, sideZ: 0.95,
           rearZ: 1.931, rearW: 0.66, rearH: 0.40, rearY: 0.86,
           sideCropY: [0.33, 0.50], rearCropY: [0.045, 0.91] },
  ttruck: { sideX: 0.940, sideXL: 0.905, sideLen: 3.40, sideH: 0.85,
            sideY: 1.95, sideZ: 1.40,
            rearZ: 4.560, rearCX: -0.015, rearW: 1.75, rearH: 0.95,
            rearY: 1.95,
            sideCropY: [0.32, 0.50], rearCropY: [0.02, 0.814] },
};

function panelMaterial(tex: THREE.Texture) {
  // No mirror clone for the far side: with rotY(-PI/2) at -x the
  // plane's +u already runs toward the viewer's right (rear), so
  // lettering reads correctly on BOTH sides unmirrored; the
  // Drive79 repeat.x=-1 would have printed the left side backwards
  // (Drive80 laneJ geometry check + render proof).
  // Drive94 lane-perf VRAM: cloned Texture objects are separate
  // GPU uploads; V-crop bakes into panel UVs and map doubles as
  // bumpMap. Drive126: side+rear share ONE atlas material/
  // upload (5.33MiB) and the 3 panels merge to one mesh, so a
  // decal vehicle pays 1 draw, not 3.
  const map = tex;
  return new THREE.MeshStandardMaterial({
    bumpMap: map, bumpScale: TRUCK_PAINT_BUMP,
    // Drive86: envMapIntensity was default 1.0 (Drive68 cap missed
    // decals) -- sky sheen washed the enamel pale vs the rusty
    // atlas; .35 + rougher keeps it sun-faded paint, not plastic.
    map, roughness: .68, metalness: .02, envMapIntensity: .35,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
}

const decalKit = new Map<string, THREE.BufferGeometry>();
let sideMat: THREE.Material | null = null;
let rearMat: THREE.Material | null = null;

/** Plane with the art V-crop baked into UVs of the source texture
 *  (side 2048x1024 or rear 1536x1024). Drive126 atlas remap was
 *  reverted: Drive80/94 pin 3 oriented meshes, 2 materials, 2
 *  uploads. cropY stays inside [0,1] (drive94 UV gate). */
function panelGeometry(w: number, h: number, cropY: [number, number]) {
  const geo = new THREE.PlaneGeometry(w, h);
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < uv.count; i++)
    uv.setY(i, cropY[0] + uv.getY(i) * cropY[1]);
  return geo;
}

/** Bake the 3 panel transforms into one merged geometry (1 draw).
 *  Panel orientations are the pre-Drive126 ones exactly, so
 *  lettering still reads left-to-right on both sides + rear. */
function mergedDecalGeometry(id: string): THREE.BufferGeometry {
  const p = TRUCK_PAINT_PANELS[id];
  const side = panelGeometry(p.sideLen, p.sideH, p.sideCropY);
  const rear = panelGeometry(p.rearW, p.rearH, p.rearCropY);
  const place = (geo: THREE.BufferGeometry, x: number, y: number,
      z: number, rotY: number) => geo.clone().applyMatrix4(
    new THREE.Matrix4().makeRotationY(rotY).setPosition(x, y, z));
  const parts = [
    place(side, p.sideX, p.sideY, p.sideZ, Math.PI / 2),
    place(side, -(p.sideXL ?? p.sideX), p.sideY, p.sideZ, -Math.PI / 2),
    place(rear, p.rearCX ?? 0, p.rearY, p.rearZ, 0),
  ];
  let verts = 0, idx = 0;
  for (const g of parts) {
    verts += g.getAttribute('position').count;
    idx += g.index!.count;
  }
  const pos = new Float32Array(verts * 3), nor = new Float32Array(verts * 3),
    uv = new Float32Array(verts * 2), index = new Uint32Array(idx);
  let vo = 0, io = 0;
  for (const g of parts) {
    const n = g.getAttribute('position').count;
    pos.set(g.getAttribute('position').array as Float32Array, vo * 3);
    nor.set(g.getAttribute('normal').array as Float32Array, vo * 3);
    uv.set(g.getAttribute('uv').array as Float32Array, vo * 2);
    for (let i = 0; i < g.index!.count; i++)
      index[io + i] = g.index!.getX(i) + vo;
    vo += n; io += g.index!.count;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  return geo;
}

/** Attach cargo-side + rear paint. Call once per instance, before
 *  mergeSameMaterial. Drive80/94 contract: 3 oriented meshes
 *  (side+, side-, rear), side panels share one material, rear is
 *  the second upload. Mapped, so mergeSameMaterial does not eat
 *  them and buildFarProxy keeps 2 mapped proxies. Drive126's
 *  single atlas mesh broke that pin (lettering quaternion, draw
 *  count, far-proxy split). Returns draws added (3), 0 for
 *  non-decal ids / already attached. ptruck stays excluded. */
export function attachTruckPaint(model: THREE.Object3D, id: string): number {
  const p = TRUCK_PAINT_PANELS[id];
  if (!p || model.getObjectByName('truck-paint-decal')) return 0;
  sideMat ??= panelMaterial(truckSideTexture());
  rearMat ??= panelMaterial(truckRearTexture());
  const sideKey = id + ':side', rearKey = id + ':rear';
  let side = decalKit.get(sideKey);
  if (!side) {
    side = panelGeometry(p.sideLen, p.sideH, p.sideCropY);
    decalKit.set(sideKey, side);
  }
  let rear = decalKit.get(rearKey);
  if (!rear) {
    rear = panelGeometry(p.rearW, p.rearH, p.rearCropY);
    decalKit.set(rearKey, rear);
  }
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material,
      x: number, y: number, z: number, rotY: number) => {
    const m = new THREE.Mesh(geo, mat);
    m.name = 'truck-paint-decal';
    m.position.set(x, y, z);
    m.rotation.y = rotY;
    m.castShadow = false;
    m.receiveShadow = true;
    model.add(m);
  };
  add(side, sideMat, p.sideX, p.sideY, p.sideZ, Math.PI / 2);
  add(side, sideMat, -(p.sideXL ?? p.sideX), p.sideY, p.sideZ, -Math.PI / 2);
  add(rear, rearMat, p.rearCX ?? 0, p.rearY, p.rearZ, 0);
  return 3;
}
