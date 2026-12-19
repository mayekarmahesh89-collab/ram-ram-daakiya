import * as THREE from 'three';
import { loadGLTF, reportLoadError } from './assets';
import { makeTrees } from './trees';
import { LOOP, BREAKERS, BREAKER_H } from './height';
import { BUILDINGS, type BuildingPlacement } from './buildings';
export { LOOP };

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
const asphaltTex = () => canvasTexture(512, (c, s) => {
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
});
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
const dirtTex = () => canvasTexture(256, (c, s) => {
  c.fillStyle = '#97805c'; c.fillRect(0, 0, s, s);
  blotch(c, s, 22, '122,100,68', .22, 24, 80);
  blotch(c, s, 16, '178,152,106', .20, 20, 70); // pale dust
  speckle(c, s, 3200, ['#b08f5e', '#866a44', '#c2a26e', '#755a38'], 2.6);
});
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
const fieldTex = (base: string, row: string) => canvasTexture(256, (c, s) => {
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
  c.globalAlpha = 1;
  blotch(c, s, 20, '140,118,74', .30, 26, 90); // h15: organic variation carries the field now rows are faint
  speckle(c, s, 2200, [base, row], 2);
}, 4);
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
const patchAlphaTex = () => {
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
};

/**
 * Elliptical ribbon (road loop) with UVs running along its length.
 * Seven columns across so `tint(t, col)` can grade centre -> edge
 * (dusty asphalt edges, shoulder feathering into grass).
 */
function ribbon(halfWidth: number, offset: number, y: number, material: THREE.Material,
  tint?: (t: number, col: number) => RGB, uRepeat = 90) {
  const seg = 160, cols = [-1, -.82, -.55, 0, .55, .82, 1];
  const pos: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [];
  for (let i = 0; i <= seg; i++) {
    const a = i / seg * Math.PI * 2;
    const cx = Math.sin(a) * LOOP.a, cz = Math.cos(a) * LOOP.b;
    let nx = cx / (LOOP.a * LOOP.a), nz = cz / (LOOP.b * LOOP.b);
    const nl = Math.hypot(nx, nz); nx /= nl; nz /= nl;
    const ox = cx + nx * offset, oz = cz + nz * offset;
    for (const cf of cols) {
      pos.push(ox + nx * halfWidth * cf, y, oz + nz * halfWidth * cf);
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

export const colliders: { x: number; z: number; r: number }[] = [];
// Drive6: buildings are oriented BOXES, not one small circle (corners
// were pass-through, Ratin: "car goes THROUGH houses").
export const boxColliders: { x: number; z: number; hw: number; hd: number; rot: number }[] = [];

function placeGLB(scene: THREE.Scene, b: BuildingPlacement) {
  // Drive7: collider starts at measured GLB extents (houses 13x9.48m,
  // was guessed 11x9.24 = 1m pass-through) and is re-measured from the
  // loaded model below, centre offset included.
  const collider = { x: b.x, z: b.z, hw: b.hw, hd: b.hd, rot: b.rotY };
  boxColliders.push(collider);
  loadGLTF(b.url).then(gltf => {
    const m = gltf.scene.clone(true);
    m.traverse(o => { const mm = o as THREE.Mesh; if (mm.isMesh) { mm.castShadow = true; mm.receiveShadow = true;
      const mats = Array.isArray(mm.material) ? mm.material : [mm.material];
      for (const mat of mats) if (mat.transparent) { mat.alphaTest = .45; mat.transparent = false; } } });
    if (b.targetW) {
      const size = new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3());
      m.scale.setScalar(b.targetW / Math.max(size.x, size.z));
      m.position.y -= new THREE.Box3().setFromObject(m).min.y;
    }
    // Measure true footprint in local space (pre-rotation): half extents
    // + bbox centre offset, rotated into world for the collider centre.
    const bb = new THREE.Box3().setFromObject(m);
    const size = bb.getSize(new THREE.Vector3());
    const centre = bb.getCenter(new THREE.Vector3());
    const cos = Math.cos(b.rotY), sin = Math.sin(b.rotY);
    collider.hw = size.x / 2; collider.hd = size.z / 2;
    collider.x = b.x + centre.x * cos + centre.z * sin;
    collider.z = b.z - centre.x * sin + centre.z * cos;
    m.position.x = b.x; m.position.z = b.z; m.rotation.y = b.rotY;
    scene.add(m);
  }).catch(e => { console.warn('building GLB failed', b.url, e);
    reportLoadError(b.url.split('/').pop() ?? b.url, e); }); // drive8: HUD, not console-only invisible wall
}

export function buildWorld(scene: THREE.Scene) {
  // Late afternoon: a narrow warm band at the horizon giving way quickly
  // to blue above (the old beige-to-28° gradient + beige fog washed the
  // whole horizon out). Fog is pale sage-blue so distance hazes toward
  // the sky, not toward sand, and starts far enough out that the village
  // itself keeps its colour.
  scene.background = new THREE.Color(0xb9cfdd); // fallback if dome is clipped
  scene.fog = new THREE.Fog(0xbccb9e, 118, 300); // h15: warm green haze (was beige-sage washing horizon trees grey); ground edge 280m ~89% fogged into matching sky band
  const sunDir = new THREE.Vector3(-58, 40, 32);
  const sun = new THREE.DirectionalLight(0xffd2a0, 4.0);
  sun.position.copy(sunDir); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -36, right: 36, top: 36, bottom: -36, near: 35, far: 125 }); // h14: was 96m frustum=4.7cm texels
  sun.shadow.bias = -0.0003;
  sun.shadow.normalBias = 0.025;
  scene.add(sun, sun.target);
  scene.add(new THREE.HemisphereLight(0xa9c9e2, 0x8a7a54, .45)); // h14: .9 filled shade flat blue-grey
  // h14: gradient environment so clearcoat paint/glass/chrome have something
  // to reflect (was: no envmap, glossy surfaces rendered as black slabs).
  { const c = document.createElement('canvas'); c.width = 128; c.height = 64;
    const g = c.getContext('2d')!, gr = g.createLinearGradient(0, 0, 0, 64);
    gr.addColorStop(0, '#4d80c2'); gr.addColorStop(.48, '#b9cfdd');
    gr.addColorStop(.55, '#e8d9ae'); gr.addColorStop(1, '#7a6a4a');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 64);
    const env = new THREE.CanvasTexture(c);
    env.mapping = THREE.EquirectangularReflectionMapping; env.colorSpace = THREE.SRGBColorSpace;
    scene.environment = env; scene.environmentIntensity = 0.35; }

  // Gradient sky dome (+1 draw). Colours are display-space literals: a raw
  // ShaderMaterial skips tone-mapping/colour-space chunks, so what is
  // written here is what lands on screen.
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(380, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { sunDir: { value: sunDir.clone().normalize() } },
      vertexShader: `varying vec3 vDir;
        void main(){ vDir = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `varying vec3 vDir; uniform vec3 sunDir;
        void main(){
          vec3 d = normalize(vDir);
          // Narrow warm-cream horizon band (matching the fog colour so the
          // ground edge dissolves into it), pale blue just above it, then a
          // deeper zenith — blue arrives within a few degrees, not at 28°.
          // h15: horizon band is warm green haze matching the fog, and the
          // below-horizon fill is green earth — no beige band / grey seam.
          vec3 col = mix(vec3(.74,.80,.61), vec3(.60,.74,.86), smoothstep(.008,.15,d.y));
          col = mix(col, vec3(.29,.50,.76), smoothstep(.13,.55,d.y));
          col = mix(vec3(.60,.66,.48), col, smoothstep(-.08,.006,d.y));
          // Warmth lives around the sun's azimuth near the horizon only,
          // instead of tinting the whole sky beige.
          float az = max(dot(normalize(d.xz), normalize(sunDir.xz)), 0.0);
          float warm = pow(az, 3.0) * (1.0 - smoothstep(0.0,.20,d.y));
          col = mix(col, vec3(.96,.77,.50), warm * .45);
          float s = max(dot(d, sunDir), 0.0);
          col += vec3(1.0,.62,.32) * (pow(s, 8.0) * .16 + pow(s, 90.0) * .32 + pow(s, 600.0) * .55);
          gl_FragColor = vec4(col, 1.0);
        }`,
    }));
  sky.renderOrder = -1;
  scene.add(sky);

  // Ground: segmented plane, large-scale vertex tint blends green hollows,
  // parched straw and bare earth so the tiled map never reads as one flat
  // neon sheet. Same single draw as before.
  // 84 segs (+3.7k tris vs 72) so the ~20 m mid-scale tint below has
  // vertices to live on; large-scale dry/earth zones stay as before.
  const groundGeo = vertexTint(new THREE.PlaneGeometry(560, 560, 96, 96), (x, y) => {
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
  const gTex = grassTex(); gTex.anisotropy = 8; // grazing-angle tuft detail by the road
  const ground = new THREE.Mesh(groundGeo,
    new THREE.MeshStandardMaterial({ map: gTex, bumpMap: gTex, bumpScale: .12, roughness: 1, vertexColors: true })); // h14 relief
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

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
    lobe(-.35, .50, .04, .24, 1.28, .92, 1.05, [.84, .92, .80], .74);
    lobe(.36, .54, -.05, .23, 1.22, .90, 1.08, [1.02, 1.04, .92], .68);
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
        const rx = (outer ? 254 : 228) + rand() * 20;
        const rz = (outer ? 206 : 182) + rand() * (outer ? 18 : 16);
        let h = (outer ? 9.5 : 8) + Math.pow(rand(), 1.5) * (outer ? 6.5 : 5.5);
        if (rand() < .08) h += 2.5; // occasional tall peepal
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
        const rx = (far ? 250 : 234) + hash2(bin + k * 57, 11.2) * 19;
        const rz = (far ? 206 : 190) + hash2(bin + k * 57, 12.6) * 17;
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
      dummy.position.set(s.x, -.15, s.z);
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
    line.frustumCulled = false;
    scene.add(line);
  }

  // Fields: muted crop palette, feathered alpha edges, per-vertex tint
  // variation, and a shared earthen bund ridge (one merged mesh, +1 draw)
  // sitting over each boundary like a real Haryana field bund.
  const fields: [number, number, number, number, number, string, string][] = [
    [-38, -22, 44, 26, .12, '#9c8f52', '#857a48'], [34, -26, 40, 24, -.08, '#b3a06e', '#9c8a5e'],
    [-36, 24, 42, 22, -.05, '#77573a', '#5f452c'], [38, 22, 38, 22, .1, '#74904e', '#5f7a42'],
    [0, -90, 90, 34, 0, '#9c8f52', '#857a48'], [-124, 8, 46, 70, .06, '#b3a06e', '#9c8a5e'],
    [126, -6, 48, 74, -.04, '#77573a', '#5f452c'], [6, 94, 96, 36, .03, '#74904e', '#5f7a42'],
  ];
  const alphaMap = fieldAlphaTex();
  const bundPos: number[] = [], bundUv: number[] = [], bundCol: number[] = [], bundIdx: number[] = [];
  for (const [x, z, w, d, r, base, row] of fields) {
    const geo = vertexTint(new THREE.PlaneGeometry(w, d, 12, 9), (lx, ly) => {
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
    const f = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
      map: fieldTex(base, row), alphaMap, transparent: true, depthWrite: false,
      roughness: 1, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    }));
    f.rotation.x = -Math.PI / 2; f.rotation.z = r; f.position.set(x, .015, z);
    f.renderOrder = 1; f.receiveShadow = true; scene.add(f);

    // Bund strip around this field, transformed exactly as the field mesh
    // (rotation.x=-PI/2, rotation.z=r maps local (lx,ly) to the XZ below).
    const cos = Math.cos(r), sin = Math.sin(r);
    const toWorld = (lx: number, ly: number, h: number): [number, number, number] =>
      [x + lx * cos - ly * sin, h, z - (lx * sin + ly * cos)];
    const corners: [number, number][] = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];
    for (let e = 0; e < 4; e++) {
      const [ax, ay] = corners[e], [bx, by] = corners[(e + 1) % 4];
      const ex = bx - ax, ey = by - ay, len = Math.hypot(ex, ey);
      let ix = -ey / len, iy = ex / len; // edge normal; flip to point inward
      if (ix * -(ax + bx) / 2 + iy * -(ay + by) / 2 < 0) { ix = -ix; iy = -iy; }
      const baseIdx = bundPos.length / 3, steps = Math.max(2, Math.round(len / 6));
      // Soft 5-row profile (~1.7 m wide, low crest): the old 3-row strip
      // with a pale crest read as a ruled line; flanks now grade into
      // grass-earth and the crest tint is muted, not bleached.
      const rows: [number, number, RGB][] = [ // [inward offset, height, tint]
        [-.85, .015, [.60, .66, .48]], [-.34, .11, [.72, .72, .52]],
        [0, .18, [.86, .90, .62]], [.34, .11, [.70, .70, .52]],
        [.85, .015, [.64, .68, .50]],
      ];
      for (let sIdx = 0; sIdx <= steps; sIdx++) {
        const t = sIdx / steps, px = ax + ex * t, py = ay + ey * t;
        // The bund line wanders and its height/tint breathe along its
        // length — hand-built earth, not an extruded ruler edge.
        const wob = (fbm(px * .16 + x, py * .16 + z) - .5) * .4;
        const hK = .72 + .55 * fbm(px * .22 + x + 4, py * .22 + z);
        const tK = .84 + .32 * fbm(px * .3 + x, py * .3 + z + 8);
        for (const [off, h, tint] of rows) {
          bundPos.push(...toWorld(px + ix * (off + wob), py + iy * (off + wob),
            h > .05 ? h * hK : h));
          bundUv.push(t * len / 2.5, off + .85);
          bundCol.push(tint[0] * tK, tint[1] * tK, tint[2] * tK);
        }
        if (sIdx < steps) for (let j = 0; j < 4; j++) {
          const k = baseIdx + sIdx * 5 + j;
          bundIdx.push(k, k + 5, k + 1, k + 1, k + 5, k + 6);
        }
      }
    }
  }
  const bundGeo = new THREE.BufferGeometry();
  bundGeo.setAttribute('position', new THREE.Float32BufferAttribute(bundPos, 3));
  bundGeo.setAttribute('uv', new THREE.Float32BufferAttribute(bundUv, 2));
  bundGeo.setAttribute('color', new THREE.Float32BufferAttribute(bundCol, 3));
  bundGeo.setIndex(bundIdx); bundGeo.computeVertexNormals();
  const bunds = new THREE.Mesh(bundGeo, new THREE.MeshStandardMaterial({
    map: dirtTex(), roughness: 1, vertexColors: true }));
  bunds.receiveShadow = true; scene.add(bunds);

  // Shoulder: dusty worn dirt by the tar feathering out to grassy earth,
  // with along-length wear variation. Asphalt: pale dust at the edges,
  // darker polished wheel tracks, patchy along its length.
  const wear = (t: number) => .88 + .22 * fbm(t * 46 + 1.3, 4.7);
  scene.add(ribbon(6.6, 0, .03,
    new THREE.MeshStandardMaterial({ map: dirtTex(), roughness: 1, vertexColors: true }),
    (t, cf) => {
      // Dust by the tar, then a long feather (cf .62->1 = 3.8->6.1 m)
      // into olive grass-earth so the ribbon edge dissolves into the
      // ground instead of ending on a visible dirt/grass seam. The
      // feather line itself wobbles with along-length noise.
      const a = Math.abs(cf), wgt = wear(t);
      const wob = (fbm(t * 90 + 3.3, cf * 2.1) - .5) * .14;
      let c = mix3([.80, .73, .62], [.68, .72, .52], smooth(.55, .82, a + wob));
      c = mix3(c, [.52, .72, .42], smooth(.8, 1, a + wob)); // -> grass tone
      return [c[0] * wgt, c[1] * wgt, c[2] * wgt];
    }, 140));
  scene.add(ribbon(LOOP.roadHalf, 0, .06,
    (() => { const a = asphaltTex(); return new THREE.MeshStandardMaterial({ map: a, bumpMap: a, bumpScale: .06, roughness: .94, vertexColors: true }); })(), // h14 relief
    (t, cf) => {
      const a = Math.abs(cf), wgt = .86 + .28 * fbm(t * 60 + 8.1, 2.9); // h15: patchier wear along length
      let c: RGB = [.99, .97, .94];
      c = mix3(c, [.85, .84, .85], smooth(.25, .55, a) * (1 - smooth(.62, .9, a))); // polished wheel tracks
      c = mix3(c, [1.16, 1.05, .87], smooth(.52, .85, fbm(t * 34 + 5.2, cf * 1.7)) * .38); // dust-filmed stretches
      c = mix3(c, [1.15, 1.07, .92], smooth(.7, 1, a));                              // dusty edges
      return [c[0] * wgt, c[1] * wgt, c[2] * wgt];
    }));
  // Paint is worn, not freshly laid: edge lines fade in long noise-driven
  // stretches toward bare tar/dust (vertex tint, same 2 draws), and centre
  // dashes are feathered alpha planes — tapered, chipped ends instead of
  // pristine white slabs — with per-instance fade from bright to gone.
  const edgeMat = new THREE.MeshStandardMaterial({ roughness: .95, vertexColors: true });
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
  scene.add(ribbon(.09, LOOP.roadHalf - .35, .082, edgeMat, edgeTint(1)));
  scene.add(ribbon(.09, -(LOOP.roadHalf - .35), .082, edgeMat, edgeTint(-1)));
  const dashGeo = new THREE.PlaneGeometry(.3, 2.3); dashGeo.rotateX(-Math.PI / 2);
  const dash = new THREE.InstancedMesh(dashGeo, new THREE.MeshStandardMaterial({
    transparent: true, opacity: .94, depthWrite: false, roughness: .95,
    polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
  }), 44);
  const dummy = new THREE.Object3D();
  const dashCol = new THREE.Color();
  for (let i = 0; i < 44; i++) {
    const a = i / 44 * Math.PI * 2;
    dummy.position.set(Math.sin(a) * LOOP.a, .086, Math.cos(a) * LOOP.b);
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
  dash.receiveShadow = true; dash.renderOrder = 3; scene.add(dash);
  // Speed breakers (functional: height.ts BREAKERS gives each tyre its
  // own travel; geometry is a low tar hump with worn paint stripes).
  {
    const bGeo = new THREE.CylinderGeometry(.55, .55, LOOP.roadHalf * 2 - .6, 12, 1);
    bGeo.rotateZ(Math.PI / 2); bGeo.scale(1, BREAKER_H / .55, 1);
    const bMat = new THREE.MeshStandardMaterial({ color: 0x3a3833, roughness: .95 });
    const stripeGeo = new THREE.BoxGeometry(.5, .012, .34);
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xb8a888, roughness: .9 });
    for (const bt of BREAKERS) {
      const cx = Math.sin(bt) * LOOP.a, cz = Math.cos(bt) * LOOP.b;
      const heading = Math.atan2(LOOP.a * Math.cos(bt), -LOOP.b * Math.sin(bt));
      const m = new THREE.Mesh(bGeo, bMat);
      m.position.set(cx, .055, cz); m.rotation.y = heading;
      m.receiveShadow = true; scene.add(m);
      for (let i = -3; i <= 3; i += 2) {
        const st = new THREE.Mesh(stripeGeo, stripeMat);
        const lx = Math.cos(heading), lz = -Math.sin(heading);
        st.position.set(cx + lx * i * 1.05, .055 + BREAKER_H + .004, cz + lz * i * 1.05);
        st.rotation.y = heading; scene.add(st);
      }
    }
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
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }), N);
    const col = new THREE.Color();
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
      dummy.position.set(cx + nx * off, .072, cz + nz * off);
      dummy.rotation.set(0, Math.atan2(LOOP.a * Math.cos(a), -LOOP.b * Math.sin(a))
        + (rand() - .5) * (dustSpill ? .16 : .5), 0);
      dummy.scale.set(w, 1, len);
      dummy.updateMatrix(); patches.setMatrixAt(i, dummy.matrix);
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
    patches.receiveShadow = true; patches.renderOrder = 2; patches.frustumCulled = false;
    scene.add(patches);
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
    const cracks = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 1, envMapIntensity: 0,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }));
    cracks.receiveShadow = true; cracks.renderOrder = 2; cracks.frustumCulled = false;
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
    const roadDist = (x: number, z: number) => {
      const t = Math.atan2(x / LOOP.a, z / LOOP.b);
      return Math.hypot(x - Math.sin(t) * LOOP.a, z - Math.cos(t) * LOOP.b);
    };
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
    const homes: [number, number][] = [[-18, 67], [15, 61], [-32, 54], [36, 52],
      [-58, -34], [60, -36], [0, -66], [0, 56]];
    for (let i = 0; i < 56; i++) {
      const [hx, hz] = homes[(rand() * homes.length) | 0];
      const a = rand() * Math.PI * 2, r = 3 + rand() * 11;
      const x = hx + Math.sin(a) * r, z = hz + Math.cos(a) * r;
      if (roadDist(x, z) < 4.2) continue;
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
    const dirt = dirtTex(); dirt.repeat.set(3, 3);
    const wearMesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({
      map: dirt, alphaMap: patchAlphaTex(), transparent: true, opacity: .5,
      depthWrite: false, roughness: 1,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    }), list.length);
    const col = new THREE.Color();
    list.forEach((p, i) => {
      dummy.position.set(p.x, .04, p.z);
      dummy.rotation.set(0, p.rot, 0);
      dummy.scale.set(p.w, 1, p.len);
      dummy.updateMatrix(); wearMesh.setMatrixAt(i, dummy.matrix);
      wearMesh.setColorAt(i, col.setRGB(p.c[0], p.c[1], p.c[2]));
    });
    wearMesh.instanceMatrix.needsUpdate = true;
    if (wearMesh.instanceColor) wearMesh.instanceColor.needsUpdate = true;
    wearMesh.receiveShadow = true; wearMesh.renderOrder = 2; wearMesh.frustumCulled = false;
    scene.add(wearMesh);
    dummy.scale.set(1, 1, 1); dummy.rotation.set(0, 0, 0); // poles/cones reuse dummy
  }

  for (const b of BUILDINGS) placeGLB(scene, b); // Drive7: shop off road centreline, audited in trace

  const trees = makeTrees(scene);
  colliders.push(...trees.colliders);

  const poles = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(.09, .12, 7, 6),
    new THREE.MeshStandardMaterial({ color: 0x6e6258, roughness: 1 }), 18);
  const arms = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1.7, .09, .09),
    new THREE.MeshStandardMaterial({ color: 0x5a4f44, roughness: 1 }), 18);
  for (let i = 0; i < 18; i++) {
    const a = i / 18 * Math.PI * 2;
    const x = Math.sin(a) * (LOOP.a + 7), z = Math.cos(a) * (LOOP.b + 7);
    dummy.position.set(x, 3.5, z); dummy.rotation.set(0, a, 0); dummy.updateMatrix();
    poles.setMatrixAt(i, dummy.matrix);
    dummy.position.y = 6.6; dummy.updateMatrix(); arms.setMatrixAt(i, dummy.matrix);
  }
  poles.castShadow = true; scene.add(poles, arms);

  const cones = new THREE.InstancedMesh(
    new THREE.ConeGeometry(.32, .75, 12),
    new THREE.MeshStandardMaterial({ color: 0xe8641c, roughness: .7 }), 8);
  for (let i = 0; i < 8; i++) {
    dummy.position.set(i % 2 ? 1.9 : -1.9, .38, -LOOP.b);
    dummy.position.x += (i - 3.5) * 7; // slalom along north straight
    dummy.rotation.set(0, 0, 0); dummy.updateMatrix(); cones.setMatrixAt(i, dummy.matrix);
  }
  cones.castShadow = true; scene.add(cones);

  // Village props (+1 draw, ~9k tris): haystacks, charpais, handpumps,
  // dung-cake stacks, slatted crates and grain sacks merged into ONE
  // vertex-coloured mesh (per-vertex tint noise so nothing reads as flat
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
    const place = (x: number, z: number, ry: number, s: number, r: number,
      build: (add: Add) => void, y = 0) => {
      const propM = M(x, y, z, 0, ry, 0, s);
      const add: Add = (geo, c, m = new THREE.Matrix4()) => {
        const g = geo.index ? geo.toNonIndexed() : geo;
        g.applyMatrix4(m); g.applyMatrix4(propM);
        const p = g.getAttribute('position'), old = g.getAttribute('color');
        const col: number[] = [];
        for (let i = 0; i < p.count; i++) {
          const n = .9 + .18 * fbm(p.getX(i) * 1.7 + p.getY(i) * 2.3, p.getZ(i) * 1.7);
          const b: RGB = old ? [old.getX(i), old.getY(i), old.getZ(i)] : [1, 1, 1];
          col.push(c[0] * b[0] * n, c[1] * b[1] * n, c[2] * b[2] * n);
        }
        g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
        geos.push(g);
      };
      build(add);
      if (r > 0) colliders.push({ x, z, r: r * s });
    };
    const wood: RGB = [.34, .21, .11], woodPale: RGB = [.48, .34, .18],
      rope: RGB = [.55, .44, .27], dungC: RGB = [.30, .20, .11];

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
          i === 0 || i === 6 ? [.42, .13, .10] : rope, M(-.39 + i * .13, .515, 0));
      for (let i = 0; i < 13; i++)
        add(new THREE.BoxGeometry(.86, .024, .055),
          i % 4 === 0 ? [.13, .20, .34] : [.50, .40, .25],
          M(0, .5 + (i % 2) * .012, -.84 + i * .14));
    };
    const handpump = (add: Add) => {
      const iron: RGB = [.07, .24, .19], ironDark: RGB = [.10, .12, .11];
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
      const burlap: RGB = [.52, .42, .27];
      add(new THREE.SphereGeometry(.44, 11, 8), burlap, M(0, .34, 0, 0, .4, 0, 1, .8, .85));
      add(new THREE.CylinderGeometry(.1, .17, .22, 8), [.44, .34, .21], M(.03, .72, 0, 0, 0, .18));
      add(new THREE.SphereGeometry(.38, 11, 8), [.47, .37, .23],
        M(.62, .3, .3, 0, 1.2, 0, 1, .78, .85));
      add(new THREE.CylinderGeometry(.09, .15, .2, 8), burlap, M(.65, .63, .3, 0, 0, -.15));
    };

    // South village (shop/houses), north + flank houses. All >=6 m from a
    // building centre and well clear of the road band and spawn.
    place(-45, 50, .4, 1.15, 1.7, haystack);
    place(49, 48, 2.1, 1, 1.6, haystack);
    place(-60, -36, 1.2, 1.05, 1.6, haystack);
    place(86, -50, .7, 1.2, 1.7, haystack);
    place(-25, 50, .25, 1, 1.05, charpai);
    place(22, 48, -.5, 1, 1.05, charpai);
    place(-48, -20, .9, 1, 1.05, charpai);
    place(-10, 51, -.7, 1, .5, handpump);
    place(43, 48, 2.4, 1, .5, handpump);
    place(8, -50, .6, 1, .5, handpump);
    place(-26, 50, .15, 1, 1.1, dungStack);
    place(20, 52, Math.PI, 1, 1.1, dungStack);
    place(31, 49, -.3, .9, 1.1, dungStack);
    place(68, -34, .8, 1, 1.1, dungStack);
    place(-12.5, 52, .3, 1, .62, crate);
    place(-12.4, 52.1, -.15, .92, 0, crate, .64); // stacked, collider below covers it
    place(20, 49, -.4, 1, .62, crate);
    place(-38, 50, .55, 1, .62, crate);
    place(-7, -51, .2, 1, .62, crate);
    place(52, -24, -.8, 1, .62, crate);
    place(-14, 52, .5, 1, .75, sacks);
    place(24, 51, 1.4, 1, .75, sacks);
    place(6, -52, .3, 1, .75, sacks);

    // Distant field furniture (same merged draw, ~0.9k tris, no
    // colliders, no rand()): cheap haystacks in the far fields and mud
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
    const farHut = (add: Add) => {
      add(new THREE.BoxGeometry(4, 2.6, 3.4), [.42, .33, .24], M(0, 1.3, 0));
      add(new THREE.ConeGeometry(3.15, 1.8, 4), [.38, .29, .16],
        M(0, 3.5, 0, 0, Math.PI / 4, 0, 1, 1, .8)); // thatch pyramid roof
      add(new THREE.BoxGeometry(.9, 1.7, .1), [.16, .11, .07], M(-.7, .85, 1.72));
    };
    place(-28, -84, .4, 1.5, 0, farHaystack);
    place(34, -70, 1.9, 1.25, 0, farHaystack);
    place(-112, -18, .8, 1.4, 0, farHaystack);
    place(118, 18, 2.4, 1.5, 0, farHaystack);
    place(-18, 88, 1.2, 1.35, 0, farHaystack);
    place(42, 74, .2, 1.2, 0, farHaystack);
    place(-88, 52, 2.8, 1.3, 0, farHaystack);
    place(92, -52, 1.6, 1.45, 0, farHaystack);
    place(-128, -62, .5, .95, 0, farHut);
    place(138, -58, -.4, 1.05, 0, farHut);
    place(-72, 118, .9, .85, 0, farHut);
    place(96, 112, -.8, 1.0, 0, farHut);
    place(18, -122, .15, .9, 0, farHut);
    place(-152, 44, 1.3, 1.05, 0, farHut);

    const pos: number[] = [], nor: number[] = [], colA: number[] = [];
    for (const g of geos) {
      for (const v of g.getAttribute('position').array) pos.push(v);
      for (const v of g.getAttribute('normal').array) nor.push(v);
      for (const v of g.getAttribute('color').array) colA.push(v);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colA, 3));
    const props = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: .92 }));
    props.castShadow = true; props.receiveShadow = true; props.frustumCulled = false;
    scene.add(props);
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
  // road .06, eased by approach ramps: no physics step, the ground plane
  // stays flat). Centreline colliders block wading/driving into the
  // channel, with a gap at each bridge plugged at the sides by parapet +
  // abutment colliders so the road corridor stays open.
  {
    const bendZ = (x: number) => 3 * Math.sin(Math.PI * x / LOOP.a);
    const bendSlope = (x: number) => 3 * Math.PI / LOOP.a * Math.cos(Math.PI * x / LOOP.a);
    // Cross-section: [offset from centreline, height, tint multiplier].
    // Wet inner bank / mud bed are near-black against the pale dry crest
    // and the now-lighter water, so the channel cross-section (pale
    // levee -> dark wet edge -> bright glint lane) reads at distance.
    // Hour-13 widening (visual only — centreline colliders r=2.7 and
    // both bridges unchanged, profile still flattens at crossings):
    // feather 4.6->5.6 m, crest 3.2->3.6 m and a touch higher/paler,
    // wet edge 2.15->2.4 m, outer apron greener so the canal reads as
    // a green corridor with a pale levee line from across the loop.
    const profile: [number, number, RGB][] = [
      [-5.6, .02, [.54, .92, .44]], [-4.7, .20, [.88, .92, .62]],
      [-3.6, .46, [1.09, 1.01, .72]], [-2.85, .32, [.38, .44, .29]],
      [-2.4, .07, [.11, .14, .10]], [0, .015, [.09, .12, .09]],
      [2.4, .07, [.11, .14, .10]], [2.85, .32, [.38, .44, .29]],
      [3.6, .46, [1.09, 1.01, .72]], [4.7, .20, [.88, .92, .62]],
      [5.6, .02, [.54, .92, .44]],
    ];
    const pos: number[] = [], uv: number[] = [], colA: number[] = [], idx: number[] = [];
    const pushVert = (x: number, y: number, z: number, u: number, v: number, c: RGB) => {
      pos.push(x, y, z); uv.push(u, v); colA.push(c[0], c[1], c[2]);
      return pos.length / 3 - 1;
    };
    const X0 = -170, X1 = 170, STEP = 4, cols = profile.length;
    for (let x = X0; x <= X1; x += STEP) {
      const zc = bendZ(x), slope = bendSlope(x), nl = Math.hypot(1, slope);
      const nx = -slope / nl, nz = 1 / nl; // profile normal in XZ
      const bridgeFlat = smooth(4.8, 10.5, Math.abs(Math.abs(x) - LOOP.a));
      const endTaper = 1 - smooth(156, 170, Math.abs(x));
      const hScale = bridgeFlat * (.2 + .8 * endTaper);
      for (const [off, h, tint] of profile) {
        const wob = 1 + .05 * Math.sin(x * .21 + off * 1.7); // bank line wobble
        const crest = h > .25 ? .05 * fbm(x * .16 + off, off * 2.1) : 0;
        const k = .76 + .44 * fbm(x * .13 + 4.4, off * 1.15 + 1.2); // stronger bank shadow variation
        pushVert(x + nx * off * wob, .015 + (h - .015) * hScale + crest * hScale,
          zc + nz * off * wob, x / 6, (off + 5.6) / 3.2,
          [tint[0] * k, tint[1] * k, tint[2] * k]);
      }
      if (x < X1) {
        const base = (x - X0) / STEP * cols;
        for (let j = 0; j < cols - 1; j++) {
          const a = base + j;
          idx.push(a, a + 1, a + cols, a + 1, a + cols + 1, a + cols); // up-facing
        }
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
    for (let i = 0; i < 230; i++) {
      const x = -166 + i * 1.45 + hash2(i, 7.1) * 1.0;
      if (Math.abs(Math.abs(x) - LOOP.a) < 11) continue;
      const side = hash2(i, 5.9) < .5 ? -1 : 1;
      // Clump gate: beds where the noise is high on this side, gaps
      // elsewhere — clustering is what stops the picket-fence look.
      if (fbm(x * .045 + side * 3.7, side * 1.9 + 5.1) < .46) continue;
      const outer = hash2(i, 10.7) < .4;
      const off = side * (outer ? 3.3 + hash2(i, 9.4) * 1.0 : 2.55 + hash2(i, 9.4) * .35), zc = bendZ(x);
      const by = outer ? .30 : .1; // crest/apron height vs inner bank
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
    // lines plug the road-corridor sides, abutment circles plug the rest
    // of the channel gap.
    for (const s of [-1, 1]) {
      const bx = s * LOOP.a;
      for (const e of [-1, 1]) {
        colliders.push({ x: bx + e * 5.2, z: 3.6, r: 1.5 }, { x: bx + e * 5.2, z: -3.6, r: 1.5 });
        for (let z = -4.8; z <= 4.81; z += 1.2)
          colliders.push({ x: bx + e * 3.7, z, r: .4 });
      }
    }
    const bankGeo = new THREE.BufferGeometry();
    bankGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    bankGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    bankGeo.setAttribute('color', new THREE.Float32BufferAttribute(colA, 3));
    bankGeo.setIndex(idx); bankGeo.computeVertexNormals();
    const banks = new THREE.Mesh(bankGeo, new THREE.MeshStandardMaterial({
      map: dirtTex(), roughness: 1, vertexColors: true, side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    }));
    banks.castShadow = true; banks.receiveShadow = true; banks.frustumCulled = false;
    scene.add(banks);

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
        addBox(conc, bx, .03, 0, 7.9, .14, 10.6, slab, CONC);
        // Asphalt running surface between the parapets, top y=.105,
        // plus approach ramps easing down to the road ribbon (y=.06).
        addBox(asph, bx, .0875, 0, 7.06, .035, 10.6, [1, 1, 1], ASPH);
        for (const zs of [-1, 1]) {
          const base = asph.pos.length / 3;
          const quad: [number, number, number][] = [
            [bx - 3.53, .105, zs * 5.3], [bx + 3.53, .105, zs * 5.3],
            [bx + 3.53, .064, zs * 6.55], [bx - 3.53, .064, zs * 6.55]];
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
          addBox(conc, bx + e * 3.15, .108, 0, .18, .016, 10.6, paint, CONC);
        for (const dz of [-3.4, 3.4])
          addBox(conc, bx, .108, dz, .3, .016, 2.2, dashPaint, CONC);
        for (const e of [-1, 1]) {
          // Solid parapet with overhanging cap, shadow groove and
          // expansion joints — reads as cast concrete, not stacked planks.
          addBox(conc, bx + e * 3.7, .44, 0, .34, .68, 10.6, parapet, CONC);
          addBox(conc, bx + e * 3.7, .83, 0, .5, .1, 10.8, cap, CONC);
          addBox(conc, bx + e * 3.7, .63, 0, .37, .055, 10.6, groove, CONC);
          for (const jz of [-2.65, 0, 2.65])
            addBox(conc, bx + e * 3.7, .44, jz, .37, .68, .06, groove, CONC);
        }
        for (const zs of [-1, 1]) {
          // Abutment under each deck end, wider than the slab, darker
          // (damp) concrete; wing walls flare out along the banks.
          addBox(conc, bx, -.27, zs * 4.95, 8.6, .5, .85, wetConc, CONC);
          for (const e of [-1, 1]) {
            const dirX = e * .52, dirZ = zs * .855, rotY = Math.atan2(dirX, dirZ);
            const wx = bx + e * 4.15 + dirX * 1.45, wz = zs * 5.05 + dirZ * 1.45;
            addBox(conc, wx, -.05, wz, .35, .58, 3.1, [.88, .87, .84], CONC, rotY);
            addBox(conc, wx, .27, wz, .45, .07, 3.15, cap, CONC, rotY);
          }
        }
      }
      const buildPart = (p: Part, mat: THREE.Material, cast: boolean) => {
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(p.pos, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(p.uv, 2));
        geo.setAttribute('color', new THREE.Float32BufferAttribute(p.col, 3));
        geo.setIndex(p.idx); geo.computeVertexNormals();
        const mesh = new THREE.Mesh(geo, mat);
        mesh.castShadow = cast; mesh.receiveShadow = true; mesh.frustumCulled = false;
        scene.add(mesh);
      };
      buildPart(conc, new THREE.MeshStandardMaterial({
        map: concreteTex(), roughness: .93, vertexColors: true }), true);
      buildPart(asph, new THREE.MeshStandardMaterial({
        map: asphaltTex(), roughness: .94, vertexColors: true }), false);
    }

    // Water strip: width breathes along its length; five columns grade
    // wet dark bank edge -> shallow -> deep centre (vertex colour, divided
    // by the streak map's mid-grey base so final tones stay deep canal
    // green, not flat bright teal), with algae patches at the edges and
    // slow flow bands along the length. The streak map scrolls along U
    // (~0.3 m/s) via onBeforeRender — no main.ts tick needed — and the low
    // roughness lets the sun glint travel as the camera does. y=.045 sits
    // over the mud bed (.015), under the asphalt (.06) and bridge decks,
    // and above the ground-wear decals (.04, renderOrder 2) so dirt
    // patches never paint over the water.
    const wPos: number[] = [], wUv: number[] = [], wCol: number[] = [], wIdx: number[] = [];
    const WSTEP = 2, WCOLS = 5;
    for (let x = X0; x <= X1; x += WSTEP) {
      const zc = bendZ(x), slope = bendSlope(x), nl = Math.hypot(1, slope);
      const nx = -slope / nl, nz = 1 / nl;
      const halfW = (2.08 + .18 * Math.sin(x * .11 + 1)) * (.35 + .65 * (1 - smooth(150, 170, Math.abs(x)))); // wider water, inside 2.4m wet edge, pinching at ends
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
      for (const [cf, c] of cols) {
        wPos.push(x + nx * cf * halfW, .045, zc + nz * cf * halfW);
        wUv.push(x / 11, (cf + 1) / 2); // 11 m tile: streaks stay large at range
        wCol.push(c[0] * flow, c[1] * flow, c[2] * flow);
      }
      if (x < X1) {
        const base = (x - X0) / WSTEP * WCOLS;
        for (let j = 0; j < WCOLS - 1; j++) {
          const a = base + j;
          wIdx.push(a, a + 1, a + WCOLS, a + 1, a + WCOLS + 1, a + WCOLS); // up-facing
        }
      }
    }
    const waterGeo = new THREE.BufferGeometry();
    waterGeo.setAttribute('position', new THREE.Float32BufferAttribute(wPos, 3));
    waterGeo.setAttribute('uv', new THREE.Float32BufferAttribute(wUv, 2));
    waterGeo.setAttribute('color', new THREE.Float32BufferAttribute(wCol, 3));
    waterGeo.setIndex(wIdx); waterGeo.computeVertexNormals();
    const wTex = waterTex();
    wTex.anisotropy = 8; // grazing-angle streaks survive minification better
    const water = new THREE.Mesh(waterGeo, new THREE.MeshStandardMaterial({
      map: wTex, bumpMap: wTex, bumpScale: .16, // gentle relief; strong bump minified to noise
      // Roughness .09 gave a needle-thin specular that vanished in
      // stills; .24 spreads the sun glint into a broad lane.
      vertexColors: true, roughness: .24, metalness: 0,
      transparent: true, opacity: .97, emissive: 0x0b140a,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }));
    // Flowing water: scroll the streak map downstream (+x). Tile is 11 m,
    // so 0.028 tile/s ~ 0.3 m/s — a lazy irrigation current.
    water.onBeforeRender = () => { wTex.offset.x = -(performance.now() * 0.000028) % 1; };
    water.receiveShadow = true; water.renderOrder = 4; water.frustumCulled = false;
    scene.add(water);

    // Channel colliders: centreline circles the whole length except the
    // two bridge gaps (parapet/abutment colliders above plug the sides).
    for (let x = -165; x <= 165; x += 3) {
      if (Math.abs(Math.abs(x) - LOOP.a) < 7.5) continue;
      colliders.push({ x, z: bendZ(x), r: 2.7 });
    }
  }

  return { sun, trees };
}
