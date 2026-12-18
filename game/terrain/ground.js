// ground.js — Specialist 9/15: analytic ground / roads / canal for Sarsonpur.
// Pure JS, no THREE dependency. Same world coordinates as game/index.html
// (x east, z south, y up, metres; playable 320x240) so it is drop-in:
//   import { groundAt, heightAt, surfaceAt, normalAt } from './terrain/ground.js'
// Road ribbons / canal mesh / bridge meshes MUST be built from the exported
// centrelines (ROAD_SAMPLES, CANAL_SAMPLES, BRIDGES) or visuals will drift
// from support. Heights are analytic (closed-form blends), C0 everywhere
// except intentional platform/deck edges gated by stepUp in groundAt().
//
// Layers, in order: base undulation+pads+furrows+bumps+berm -> pond ->
// canal carve+levee -> ford ramp -> road profile/camber blend ->
// bridge approaches -> (groundAt only) deck / footdeck / platform.

export const WORLD = { minX: -160, maxX: 160, minZ: -120, maxZ: 120 };
export const WATER_Y = -0.80;          // canal water surface
export const CANAL_BED_Y = -1.38;      // 0.58 m deep
export const FORD_SILL_Y = -0.95;      // 0.15 m under water at the ford

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
function smootherstep(a, b, x) { // C2 ends: zero 1st+2nd derivative
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
}
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

function distToSeg(x, z, ax, az, bx, bz) {
  const abx = bx - ax, abz = bz - az, len2 = abx * abx + abz * abz;
  let t = len2 ? ((x - ax) * abx + (z - az) * abz) / len2 : 0;
  t = clamp(t, 0, 1);
  const px = ax + abx * t, pz = az + abz * t;
  return { d: Math.hypot(x - px, z - pz), t, px, pz };
}
// Unclamped projection: t outside [0,1] past the ends (bridge approaches).
function projSeg(x, z, ax, az, bx, bz) {
  const abx = bx - ax, abz = bz - az, len2 = abx * abx + abz * abz;
  const t = len2 ? ((x - ax) * abx + (z - az) * abz) / len2 : 0;
  const px = ax + abx * t, pz = az + abz * t;
  const len = Math.sqrt(len2) || 1;
  // signed lateral: + = left of travel direction (up x dir)
  const lat = ((x - px) * abz - (z - pz) * abx) / len;
  return { d: Math.hypot(x - px, z - pz), t, px, pz, lat, len };
}

// ---- centrelines (identical control points to index.html) ----
export const CANAL_PTS = [[-172,28],[-132,22],[-96,24],[-64,18],[-38,16],[-24,18.5],[-12,15.5],[0,17],[10,14.5],[22,16.5],[38,14],[58,18],[88,15],[124,20],[172,26]];
export const ROAD_DEFS = [
  { name:"main",        type:"road",   width:8.0, closed:false, pts:[[-142,-10],[-104,-7],[-72,-5],[-42,-2],[-30,-1],[-14,-3.5],[-4,-4.5],[2.5,-3.8],[8,-1],[11.4,1.3],[17.7,7.6],[28,8],[52,6],[84,0],[116,-6],[142,-12]] },
  { name:"south",       type:"road",   width:7.4, closed:false, pts:[[2.5,-3.8],[5,4],[7,10],[8.5,15],[10.1,21],[14,30],[20,48],[28,74],[34,102]] },
  { name:"ring",        type:"road",   width:9.0, closed:true,  pts:[[-118,-58],[-62,-82],[0,-88],[64,-80],[118,-54],[136,-8],[124,48],[80,82],[24,96],[-38,90],[-96,66],[-132,18],[-128,-28]] },
  { name:"north",       type:"road",   width:6.8, closed:false, pts:[[2.5,-3.8],[-1,-16],[-2.5,-32],[-2,-58],[0,-88]] },
  { name:"gali-haveli", type:"packed", width:4.6, closed:false, pts:[[2.5,-3.8],[-1,-10],[-2.5,-16.5],[-10,-14],[-17.7,-10.2]] },
  { name:"gali-temple", type:"packed", width:4.2, closed:false, pts:[[-1,-10],[7.6,-12.5]] },
  { name:"gali-pond",   type:"packed", width:4.2, closed:false, pts:[[-4.4,4.4],[-11,5],[-14.5,4],[-20,-2],[-17.7,-10.2]] },
  { name:"gali-loop",   type:"packed", width:4.6, closed:false, pts:[[-11.4,-6.4],[-20.3,1.3],[-15.2,12.7],[-4,13.5],[4,12],[8.5,20.5],[14,14],[11.4,8.9],[2.5,-3.8]] },
  { name:"ford-track",  type:"packed", width:5.6, closed:false, pts:[[-24,2],[-24,18.5],[-24,35]] },
];
// Vehicle bridges. bridge1/2 = legacy; ring-west/ring-east are NEW: the ring
// road crossed the canal twice with no deck (vehicles drove through water).
// Geometry team must add deck meshes at these two, or delete + accept fords.
export const BRIDGES = [
  { name:"south-bridge", ax:6.9,   az:5.6,  bx:10.1,  bz:24.4, width:6.6, crest:0.55 },
  { name:"west-bridge",  ax:-52.5, az:2,    bx:-51.5, bz:34,   width:6.2, crest:0.50 },
  { name:"ring-west",    ax:-126.4,az:29.8, bx:-134.6, bz:13.8, width:7.0, crest:0.60 }, // aligned to ring centreline crossing (-130.5,21.8)
  { name:"ring-east",    ax:136.0, az:12.5, bx:131.6,  bz:29.9, width:7.0, crest:0.60 }, // aligned to ring centreline crossing (133.8,21.2)
];
export const FOOTBRIDGES = [
  { name:"foot-1", ax:26, az:8, bx:26.8, bz:24, width:1.9, crest:0.45 },
  { name:"foot-2", ax:54, az:4, bx:54.8, bz:27, width:1.9, crest:0.45 },
];
export const FORD = { ax:-24, az:-2, bx:-24, bz:39, halfCore:2.8, halfEdge:5.2, endY:0.30 };

const PADS = [[-7.6,-7.6,8,0.12],[2.5,-3.8,7,0.05],[11.4,1.3,7,0.02],[17.7,7.6,7,0.0],
  [7.6,-14,6,0.3],[-3.8,12.7,6.5,0.02],[10.1,19.1,6.5,-0.05],[-17.7,6.4,8,-0.1],
  [-17.7,-10.2,6.5,0.18],[-2.5,-16.5,7,0.16],[-4.4,4.4,4.5,0.05]];
const BUMPS = [[-9,-4.2,0.17,0.55],[14.5,3.5,0.17,0.55],[5.2,6.5,0.2,0.8],
  [-13.5,2.5,0.24,0.9],[0.5,-8.5,0.2,0.85],[-4,11.5,0.22,0.9],[16,-7,0.24,1.0],[-19,-6,0.26,1.05]];

// Catmull-Rom resample to ~step metres. Returns [{x,z,s}] with arc length s.
function resample(pts, closed, step) {
  const P = pts.map(p => ({ x: p[0], z: p[1] }));
  const n = P.length, out = [];
  const get = i => closed ? P[(i % n + n) % n] : P[clamp(i, 0, n - 1)];
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const p0 = get(i - 1), p1 = get(i), p2 = get(i + 1), p3 = get(i + 2);
    const approx = Math.hypot(p2.x - p1.x, p2.z - p1.z);
    const m = Math.max(2, Math.ceil(approx / step));
    for (let j = (i === 0 ? 0 : 1); j <= m; j++) {
      if (i > 0 && j === 0) continue;
      const t = j / m, t2 = t * t, t3 = t2 * t;
      const cr = (a, b, c, d) => 0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push({ x: cr(p0.x, p1.x, p2.x, p3.x), z: cr(p0.z, p1.z, p2.z, p3.z), s: 0 });
    }
  }
  if (closed) out.push({ ...out[0], s: 0 });
  let s = 0;
  for (let i = 0; i < out.length; i++) {
    if (i) s += Math.hypot(out[i].x - out[i-1].x, out[i].z - out[i-1].z);
    out[i].s = s;
  }
  return out;
}

// spatial grid over segments, expanded by pad so queries only need own cell
function buildGrid(segs, pad, cell = 12) {
  const g = new Map();
  segs.forEach((sg, i) => {
    const x0 = Math.floor((Math.min(sg.ax, sg.bx) - pad) / cell), x1 = Math.floor((Math.max(sg.ax, sg.bx) + pad) / cell);
    const z0 = Math.floor((Math.min(sg.az, sg.bz) - pad) / cell), z1 = Math.floor((Math.max(sg.az, sg.bz) + pad) / cell);
    for (let gx = x0; gx <= x1; gx++) for (let gz = z0; gz <= z1; gz++) {
      const k = gx + "," + gz;
      (g.get(k) || g.set(k, []).get(k)).push(i);
    }
  });
  return { g, cell };
}
const gridList = (G, x, z) => G.g.get(Math.floor(x / G.cell) + "," + Math.floor(z / G.cell));

// ---- canal centreline ----
export const CANAL_SAMPLES = resample(CANAL_PTS, false, 2);
const canalSegs = [];
for (let i = 0; i < CANAL_SAMPLES.length - 1; i++)
  canalSegs.push({ ax: CANAL_SAMPLES[i].x, az: CANAL_SAMPLES[i].z, bx: CANAL_SAMPLES[i+1].x, bz: CANAL_SAMPLES[i+1].z });
const canalGrid = buildGrid(canalSegs, 12);
const canalArr = new Float32Array(canalSegs.length * 4);
canalSegs.forEach((sg, i) => canalArr.set([sg.ax, sg.az, sg.bx, sg.bz], i * 4));
export function canalDist(x, z) {
  const list = gridList(canalGrid, x, z);
  if (!list) return 99;
  let best2 = 99 * 99;
  const A = canalArr;
  for (let n = 0; n < list.length; n++) {
    const o = list[n] * 4, ax = A[o], az = A[o + 1], abx = A[o + 2] - ax, abz = A[o + 3] - az;
    const len2 = abx * abx + abz * abz;
    let t = len2 ? ((x - ax) * abx + (z - az) * abz) / len2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const dx = x - (ax + abx * t), dz = z - (az + abz * t), d2 = dx * dx + dz * dz;
    if (d2 < best2) best2 = d2;
  }
  return Math.sqrt(best2);
}

// ---- base terrain (no roads, no decks) ----
function baseH(x, z, cd = canalDist(x, z)) {
  let h = 0.38 * Math.sin(0.11 * x + 1.3) * Math.cos(0.09 * z - 0.6)
        + 0.26 * Math.sin(0.055 * x - 0.08 * z + 2.1)
        + 0.14 * Math.sin(0.17 * x + 0.23 * z);
  const qCore = Math.hypot((x - 2) / 30, (z + 2) / 24);
  h *= 1 - 0.75 * (1 - smootherstep(0.75, 1.0, qCore));
  h += 0.5  * Math.exp(-((x - 8) ** 2 + (z + 17) ** 2) / 180);
  h += 0.34 * Math.exp(-((x + 19) ** 2 + (z + 12) ** 2) / 220);
  for (const pad of PADS) {
    const pd = Math.hypot(x - pad[0], z - pad[1]);
    if (pd < pad[2]) { const f = 1 - smootherstep(pad[2] * 0.45, pad[2], pd); h = lerp(h, pad[3], f); }
  }
  let furrow = 0;
  if (z > 21 && z < 112 && Math.abs(x) < 152) furrow = 1;
  else if (z < -24 && z > -108 && Math.abs(x) < 154) furrow = 0.7;
  if (furrow) h += 0.07 * furrow * Math.sin(2 * Math.PI * (x * 0.92 + z * 0.39) / 1.15);
  for (const b of BUMPS) h += b[2] * Math.exp(-((x - b[0]) ** 2 + (z - b[1]) ** 2) / (b[3] * b[3]));
  const q = Math.hypot(x / 160, z / 120);
  h += 2.6 * smootherstep(0.88, 1.05, q) ** 2;               // boundary berm
  // pond
  const pq = Math.hypot((x + 17.7) / 5.5, (z - 6.4) / 4.2);
  h = lerp(h, -0.95, smootherstep(1.18, 0.68, pq));
  // canal: flat bed to 2.6 m, C2 banks to 8.0 m, levee crest ~8.4 m
  if (cd < 12) {
    const cm = 1 - smootherstep(2.6, 8.0, cd);
    h = lerp(h, CANAL_BED_Y, cm);
    h += 0.10 * Math.exp(-(((cd - 8.4) / 1.4) ** 2)) * (1 - cm);
  }
  // ford ramp: cosine profile, zero grade at sill and at both ends
  const fs = projSeg(x, z, FORD.ax, FORD.az, FORD.bx, FORD.bz);
  if (fs.d < FORD.halfEdge && fs.t > -0.05 && fs.t < 1.05) {
    const u = Math.abs(clamp(fs.t, 0, 1) * 2 - 1);           // 0 sill, 1 bank
    const rampY = FORD_SILL_Y + (FORD.endY - FORD_SILL_Y) * (0.5 - 0.5 * Math.cos(Math.PI * u));
    const fade = smootherstep(-0.05, 0.10, fs.t) * smootherstep(1.05, 0.90, fs.t);
    h = lerp(h, rampY, (1 - smootherstep(FORD.halfCore, FORD.halfEdge, fs.d)) * fade);
  }
  return h;
}

// ---- roads: smoothed longitudinal profile + camber + superelevation ----
// Profile = gaussian-smoothed (sigma 5 m) centreline height, deviation from
// raw capped at 0.30 m so shoulders never become cliffs. Canal crossings are
// masked out and interpolated across (deck/ford owns that stretch), except
// ford-track which keeps its dip.
export const ROAD_SAMPLES = {};   // name -> samples with .y profile, for ribbon mesh
const roadSegs = [];
for (const def of ROAD_DEFS) {
  const smp = resample(def.pts, def.closed, 0.8);
  const raw = smp.map(p => baseH(p.x, p.z));
  const valid = smp.map(p => def.name === "ford-track" || (canalDist(p.x, p.z) > 9 && Math.hypot((p.x + 17.7) / 5.5, (p.z - 6.4) / 4.2) > 1.35));
  // interpolate masked (canal) stretches linearly in arc length
  for (let i = 0; i < smp.length; i++) {
    if (valid[i]) continue;
    let a = i - 1; while (a >= 0 && !valid[a]) a--;
    let b = i + 1; while (b < smp.length && !valid[b]) b++;
    if (a < 0 && b < smp.length) raw[i] = raw[b];
    else if (b >= smp.length && a >= 0) raw[i] = raw[a];
    else if (a >= 0 && b < smp.length) raw[i] = lerp(raw[a], raw[b], (smp[i].s - smp[a].s) / Math.max(1e-6, smp[b].s - smp[a].s));
  }
  const sigma = 5, prof = new Array(smp.length);
  for (let i = 0; i < smp.length; i++) {
    let wsum = 0, ysum = 0;
    for (let j = i; j < smp.length && smp[j].s - smp[i].s < 15; j++) { const w = Math.exp(-(((smp[j].s - smp[i].s) / sigma) ** 2)); wsum += w; ysum += w * raw[j]; }
    for (let j = i - 1; j >= 0 && smp[i].s - smp[j].s < 15; j--) { const w = Math.exp(-(((smp[i].s - smp[j].s) / sigma) ** 2)); wsum += w; ysum += w * raw[j]; }
    if (def.closed) { // wrap the kernel around the loop ends
      const L = smp[smp.length - 1].s;
      for (let j = 0; j < smp.length; j++) {
        const ds = L - Math.abs(smp[j].s - smp[i].s);
        if (ds < 15 && Math.abs(smp[j].s - smp[i].s) > 15) { const w = Math.exp(-((ds / sigma) ** 2)); wsum += w; ysum += w * raw[j]; }
      }
    }
    prof[i] = raw[i] + clamp(ysum / wsum - raw[i], -0.30, 0.30);
    if (def.name === "ford-track") prof[i] = raw[i]; // ramp is already analytic; smoothing would raise sill + sink ends
    smp[i].y = prof[i]; smp[i].rawY = raw[i];
  }
  // signed curvature -> superelevation bank slope (outer edge raised)
  for (let i = 0; i < smp.length; i++) {
    const a = smp[Math.max(0, i - 2)], b = smp[i], c = smp[Math.min(smp.length - 1, i + 2)];
    const d1x = b.x - a.x, d1z = b.z - a.z, d2x = c.x - b.x, d2z = c.z - b.z;
    const l1 = Math.hypot(d1x, d1z) || 1, l2 = Math.hypot(d2x, d2z) || 1;
    const cross = (d1x * d2z - d1z * d2x) / (l1 * l2);       // sin of turn angle
    const ds = Math.max(0.8, (l1 + l2) / 2);
    smp[i].bank = clamp((cross / ds) * 14, -0.04, 0.04);     // slope, + raises left edge
  }
  { // bank must not flip sign within a wheelbase at inflections: smooth sigma 6 m
    const rawBank = smp.map(p => p.bank), L = smp[smp.length - 1].s;
    for (let i = 0; i < smp.length; i++) {
      let wsum = 0, bsum = 0;
      for (let j = 0; j < smp.length; j++) {
        let ds = Math.abs(smp[j].s - smp[i].s);
        if (def.closed) ds = Math.min(ds, L - ds);
        if (ds > 18) continue;
        const w = Math.exp(-((ds / 6) ** 2)); wsum += w; bsum += w * rawBank[j];
      }
      smp[i].bank = bsum / wsum;
    }
  }
  ROAD_SAMPLES[def.name] = smp;
  for (let i = 0; i < smp.length - 1; i++) {
    roadSegs.push({ ax: smp[i].x, az: smp[i].z, bx: smp[i+1].x, bz: smp[i+1].z,
      half: def.width / 2, type: def.type, name: def.name,
      y0: prof[i], y1: prof[i+1], bank: (smp[i].bank + smp[i+1].bank) / 2,
      crownScale: def.name === "ford-track" ? smootherstep(3, 8, canalDist((smp[i].x + smp[i+1].x) / 2, (smp[i].z + smp[i+1].z) / 2)) : 1 });
  }
}
const roadGrid = buildGrid(roadSegs, 9);
const roadArr = new Float32Array(roadSegs.length * 7);
roadSegs.forEach((sg, i) => {
  const abx = sg.bx - sg.ax, abz = sg.bz - sg.az, len2 = abx * abx + abz * abz;
  roadArr.set([sg.ax, sg.az, abx, abz, len2 ? 1 / len2 : 0, sg.half, 1 / (sg.half * sg.half)], i * 7);
});
// Nearest road by normalised distance; returns segment + projection or null.
function roadNear(x, z) {
  const list = gridList(roadGrid, x, z);
  if (!list) return null;
  const A = roadArr;
  let i1 = -1, i2 = -1, i3 = -1, s1 = 1e18, s2 = 1e18, s3 = 1e18, d1 = 0, t1 = 0, lat1 = 0, d2v = 0, t2 = 0, lat2 = 0, d3v = 0, t3 = 0, lat3 = 0, paved = false;
  for (let n = 0; n < list.length; n++) {
    const i = list[n], o = i * 7;
    const ax = A[o], az = A[o + 1], abx = A[o + 2], abz = A[o + 3];
    let t = ((x - ax) * abx + (z - az) * abz) * A[o + 4];
    t = t < 0 ? 0 : t > 1 ? 1 : t;   // clamped: nearest point may be a vertex
    const dx = x - (ax + abx * t), dz = z - (az + abz * t);
    const dist2 = dx * dx + dz * dz, half = A[o + 5];
    if (dist2 < half * half && roadSegs[i].type === "road") paved = true;
    const score = dist2 * A[o + 6];
    if (score < s1) {
      if (i1 >= 0) {
        i3 = i1; s3 = s1; d3v = d1; t3 = t1; lat3 = lat1;
        if (roadSegs[i1].name !== roadSegs[i].name) { i2 = i1; s2 = s1; d2v = d1; t2 = t1; lat2 = lat1; }
      }
      i1 = i; s1 = score; d1 = Math.sqrt(dist2); t1 = t;
      lat1 = (dx * abz - dz * abx) * Math.sqrt(A[o + 4]);
    } else {
      if (score < s3) { i3 = i; s3 = score; d3v = Math.sqrt(dist2); t3 = t; lat3 = (dx * abz - dz * abx) * Math.sqrt(A[o + 4]); }
      if (score < s2 && i1 >= 0 && roadSegs[i].name !== roadSegs[i1].name) {
        i2 = i; s2 = score; d2v = Math.sqrt(dist2); t2 = t;
        lat2 = (dx * abz - dz * abx) * Math.sqrt(A[o + 4]);
      }
    }
  }
  if (i1 < 0) return null;
  const best = { sg: roadSegs[i1], d: d1, t: t1, lat: lat1, score: s1, pavedNear: paved, second: null, neighbour: null };
  if (i2 >= 0) best.second = { sg: roadSegs[i2], d: d2v, t: t2, lat: lat2, score: s2 };
  if (i3 >= 0) best.neighbour = { sg: roadSegs[i3], d: d3v, t: t3, lat: lat3, score: s3 };
  return best;
}
export function roadAt(x, z) { const r = roadNear(x, z); return r && r.d < r.sg.half ? r : null; }

// Road surface height at a projection: profile + crown camber + bank + ruts.
function roadY(r) {
  const { sg } = r, u = clamp(r.d / sg.half, 0, 1.6);
  let y = lerp(sg.y0, sg.y1, clamp(r.t, 0, 1));
  const crossfall = sg.type === "road" ? 0.025 : 0.018;      // 2.5% paved, 1.8% packed
  y += sg.half * crossfall * sg.crownScale * Math.max(0, 1 - u * u); // crown, centre high
  y += r.lat * sg.bank * Math.max(0, 1 - u * u * 0.5);       // superelevation
  if (sg.type === "packed")                                  // twin wheel ruts
    y -= 0.035 * Math.exp(-(((Math.abs(r.lat) - 0.72) / 0.28) ** 2)) * Math.max(0, 1 - u * u);
  return y;
}


// ---- height core: terrain + road blend (+ bridge approaches) ----
// ctx (optional out) receives {cd, road} so groundAt stays single-pass.
function heightCore(x, z, ctx, useApproach) {
  const cd = canalDist(x, z);
  let h = baseH(x, z, cd);
  const r = roadNear(x, z);
  if (ctx) { ctx.cd = cd; ctx.road = r; }
  if (r && r.d < r.sg.half + 2.4) {
    let w = 1 - smootherstep(r.sg.half * 0.82, r.sg.half + 2.4, r.d);
    if (r.sg.name !== "ford-track") w *= smootherstep(3.0, 9.5, cd);
    if (w > 0) {
      let y = roadY(r);
      // segment switch at a bend: blend neighbour segment by score proximity
      const rn = r.neighbour;
      if (rn && rn.sg.name === r.sg.name) {
        const amt = 0.5 * (1 - clamp((rn.score - r.score) / 0.35, 0, 1));
        if (amt > 0) y = lerp(y, roadY(rn), amt);
      }
      // crossing roads: blend the two profiles instead of switching (no step)
      const r2 = r.second;
      if (r2 && r2.d < r2.sg.half + 1.2) {
        const k = clamp((r2.d / r2.sg.half - r.d / r.sg.half) / 0.6, 0, 1);
        const fade = 1 - smootherstep(r2.sg.half * 0.9, r2.sg.half + 1.2, r2.d);
        y = lerp(y, roadY(r2), 0.5 * (1 - k) * fade);
      }
      h = lerp(h, y, w);
    }
  }
  if (useApproach && cd > 2.5) {
    for (const B of ALL_DECKS) {
      if (x < B.minX || x > B.maxX || z < B.minZ || z > B.maxZ) continue;
      const p = projSeg(x, z, B.ax, B.az, B.bx, B.bz);
      const ext = 7 / B.len;
      if (p.t < -ext || p.t > 1 + ext || p.d > B.width / 2 + 2.5) continue;
      // outside span: grade to deck-end height; inside the end 18%: abutment
      // blend up to the deck so stepping on/off has no lip
      const inside = p.t >= 0 && p.t <= 1;
      const endY = inside ? deckY(B, p.t, p.lat) : p.t < 0 ? B.y0 : B.y1;
      const along = inside ? Math.max(1 - smootherstep(0, 0.18, p.t), smootherstep(0.82, 1, p.t))
                    : p.t < 0 ? 1 + p.t / ext : 1 - (p.t - 1) / ext;
      const w = clamp(along, 0, 1) * (1 - smootherstep(B.width / 2 * 0.8, B.width / 2 + 2.5, p.d))
              * smootherstep(2.5, 5.0, cd) * 0.92;
      if (w > 0) h = lerp(h, endY, w);
    }
  }
  return h;
}
export function heightAt(x, z) { return heightCore(x, z, null, true); }

// ---- bridge decks + approaches ----
const ALL_DECKS = [...BRIDGES, ...FOOTBRIDGES];
for (const B of ALL_DECKS) {
  B.len = Math.hypot(B.bx - B.ax, B.bz - B.az);
  const pad = B.width / 2 + 8;
  B.minX = Math.min(B.ax, B.bx) - pad; B.maxX = Math.max(B.ax, B.bx) + pad;
  B.minZ = Math.min(B.az, B.bz) - pad; B.maxZ = Math.max(B.az, B.bz) + pad;
  // deck ends match the road-blended bank height: no lip stepping on/off
  B.y0 = heightCore(B.ax, B.az, null, false);
  B.y1 = heightCore(B.bx, B.bz, null, false);
}
function deckY(B, t, lat) {
  const base = lerp(B.y0, B.y1, smootherstep(0, 1, t));
  const crest = B.crest * Math.pow(Math.sin(Math.PI * clamp(t, 0, 1)), 1.35);
  const crown = -0.03 * (lat / (B.width / 2)) ** 2;
  return base + crest + crown;
}
function deckAt(list, x, z) {
  for (const B of list) {
    if (x < B.minX || x > B.maxX || z < B.minZ || z > B.maxZ) continue;
    const r = projSeg(x, z, B.ax, B.az, B.bx, B.bz);
    if (r.t >= 0 && r.t <= 1 && r.d <= B.width / 2)
      return { y: deckY(B, r.t, r.lat), t: r.t, lat: r.lat, bridge: B };
  }
  return null;
}


// legacy platforms (chaupal / peepal discs + ramps), edges intentional
export function platformH(x, z) {
  if (Math.hypot(x - 2.5, z + 3.8) < 3.45) return 0.6;
  let r = distToSeg(x, z, 2.5, -0.4, 2.5, 2.0);
  if (r.d < 1.1) return lerp(0.6, 0.05, r.t);
  if (Math.hypot(x + 17.7, z + 10.2) < 3.05) return 0.68;
  r = distToSeg(x, z, -14.7, -10.2, -12.3, -10.2);
  if (r.d < 1.1) return lerp(0.68, 0.18, r.t);
  return null;
}

export const SURFACES = {
  road:   { grip: 0.95, drag: 1.00, roughness: 0.012 },
  bridge: { grip: 0.90, drag: 1.00, roughness: 0.010 },
  packed: { grip: 0.82, drag: 1.04, roughness: 0.030 },
  grass:  { grip: 0.70, drag: 1.12, roughness: 0.050 },
  field:  { grip: 0.55, drag: 1.28, roughness: 0.090 },
  mud:    { grip: 0.45, drag: 1.45, roughness: 0.070 },
  water:  { grip: 0.30, drag: 2.20, roughness: 0.020 },
};
export function waterDepthAt(x, z, h = heightAt(x, z), cd = canalDist(x, z)) {
  const inCanal = cd < 8.0;
  const pq = Math.hypot((x + 17.7) / 5.5, (z - 6.4) / 4.2);
  if (!inCanal && pq >= 1.0) return 0;
  const wy = inCanal ? WATER_Y : -0.55;
  return Math.max(0, wy - h);
}
export function surfaceAt(x, z, h = heightAt(x, z)) {
  if (deckAt(BRIDGES, x, z) || deckAt(FOOTBRIDGES, x, z)) return "bridge";
  const r = roadAt(x, z);
  // chaupal/peepal discs overlap paved roads at the junction: road wins there
  if (platformH(x, z) !== null && !(r && r.pavedNear)) return "packed";
  if (waterDepthAt(x, z, h) > 0.04) return "water";          // ford centre = water
  if (r) return r.sg.type;
  const cd = canalDist(x, z);
  const pq = Math.hypot((x + 17.7) / 5.5, (z - 6.4) / 4.2);
  if (cd < 6.0 || pq < 1.25) return "mud";
  if ((z > 21 && z < 112 && Math.abs(x) < 152) || (z < -24 && z > -108 && Math.abs(x) < 154)) return "field";
  if (Math.hypot((x - 2) / 30, (z + 2) / 24) < 0.85) return "packed";
  return "grass";
}

// THE support API. Pass prevY (current feet/wheel height) so a body under a
// bridge stays in the canal and a body on the deck stays on the deck;
// stepUp gates climbing onto decks/platforms (default 0.45 m).
export function groundAt(x, z, prevY = null, stepUp = 0.45, out = {}) {
  const ctx = groundAt._ctx || (groundAt._ctx = {});
  const h = heightCore(x, z, ctx, true);
  const deck = deckAt(BRIDGES, x, z), foot = deckAt(FOOTBRIDGES, x, z);
  const r = ctx.road && ctx.road.d < ctx.road.sg.half ? ctx.road : null;
  let plat = platformH(x, z);
  if (plat !== null && ctx.road && ctx.road.pavedNear) plat = null;
  const depth = waterDepthAt(x, z, h, ctx.cd);
  out.y = h; out.layer = "ground";
  if (deck || foot) out.surface = "bridge";
  else if (plat !== null) out.surface = "packed";
  else if (depth > 0.04) out.surface = "water";
  else if (r) out.surface = r.sg.type;
  else {
    const pq = Math.hypot((x + 17.7) / 5.5, (z - 6.4) / 4.2);
    out.surface = (ctx.cd < 6.0 || pq < 1.25) ? "mud"
      : ((z > 21 && z < 112 && Math.abs(x) < 152) || (z < -24 && z > -108 && Math.abs(x) < 154)) ? "field"
      : Math.hypot((x - 2) / 30, (z + 2) / 24) < 0.85 ? "packed" : "grass";
  }
  // upward snap cap: a deck/platform lip above this is a kerb, not a teleport
  const limit = prevY === null ? Infinity : prevY + Math.min(stepUp, Math.max(0.07, stepUp * 0.25));
  if (deck && deck.y <= limit && deck.y > out.y) { out.y = deck.y; out.layer = "deck"; out.surface = "bridge"; }
  if (foot && foot.y <= limit && foot.y > out.y) { out.y = foot.y; out.layer = "footdeck"; out.surface = "bridge"; }
  if (plat !== null && plat <= limit && plat > out.y) { out.y = plat; out.layer = "platform"; out.surface = "packed"; }
  out.waterDepth = out.layer === "ground" ? depth : 0;
  const s = SURFACES[out.surface];
  out.grip = s.grip; out.drag = s.drag; out.roughness = s.roughness;
  return out;
}
export const sampleSupport = groundAt;

// Normal of the actual support layer (deck/road included), central difference.
export function normalAt(x, z, prevY = null, out = {}) {
  const e = 0.3, y = groundAt(x, z, prevY).y;
  const dx = groundAt(x + e, z, y).y - groundAt(x - e, z, y).y;
  const dz = groundAt(x, z + e, y).y - groundAt(x, z - e, y).y;
  const inv = 1 / Math.hypot(dx / (2 * e), 1, dz / (2 * e));
  out.x = -dx / (2 * e) * inv; out.y = inv; out.z = -dz / (2 * e) * inv;
  return out;
}
export function slopeAt(x, z, heading, prevY = null) {       // dh/ds along heading
  const e = 0.55, y = groundAt(x, z, prevY).y;
  return (groundAt(x + heading.x * e, z + heading.z * e, y).y
        - groundAt(x - heading.x * e, z - heading.z * e, y).y) / (2 * e);
}
if (typeof window !== "undefined") window.Ground = { groundAt, heightAt, surfaceAt, normalAt, slopeAt, canalDist, roadAt, BRIDGES, FOOTBRIDGES, FORD, WATER_Y, ROAD_SAMPLES, CANAL_SAMPLES };
