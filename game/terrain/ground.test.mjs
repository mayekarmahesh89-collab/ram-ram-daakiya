// Numeric tests + grades for ground.js. Run: node ground.test.mjs
import { groundAt, heightAt, surfaceAt, normalAt, slopeAt, canalDist, roadAt,
         BRIDGES, FOOTBRIDGES, FORD, WATER_Y, CANAL_BED_Y, FORD_SILL_Y, ROAD_SAMPLES }
  from './ground.js';

let fails = 0;
const rows = [];
function grade(name, value, unit, bands, fmt = v => v.toFixed(3)) {
  // bands: [A,B,C,D] thresholds, lower is better
  const g = value <= bands[0] ? 'A' : value <= bands[1] ? 'B' : value <= bands[2] ? 'C' : value <= bands[3] ? 'D' : 'F';
  if (g === 'F' || g === 'D') fails++;
  rows.push([name, fmt(value) + unit, g]);
  return g;
}
function check(name, ok, detail = '') {
  if (!ok) fails++;
  rows.push([name, detail, ok ? 'PASS' : 'FAIL']);
}
// walk a path sampling support with prevY chaining (like feet/wheels)
function traverse(pts, step = 0.1) {
  let prevY = null, maxStep = 0, maxGrade = 0, ys = [], ss = [], dist = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    const len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(len / step));
    for (let j = (i ? 1 : 0); j <= n; j++) {
      const x = ax + (bx - ax) * j / n, z = az + (bz - az) * j / n;
      const g = groundAt(x, z, prevY);
      if (prevY !== null) { maxStep = Math.max(maxStep, Math.abs(g.y - prevY)); dist += len / n; }
      prevY = g.y; ys.push(g.y); ss.push(dist);
      // grade over a 1 m wheelbase window, not 0.1 m sampling noise
      let k = ys.length - 1;
      while (k > 0 && ss[ss.length - 1] - ss[k] < 1) k--;
      if (ss[ss.length - 1] - ss[k] >= 0.99)
        maxGrade = Math.max(maxGrade, Math.abs(g.y - ys[k]) / (ss[ss.length - 1] - ss[k]));
    }
  }
  return { maxStep, maxGrade, ys, endY: prevY };
}

// 1. Continuity + grade along every crossing centreline
for (const B of [...BRIDGES, ...FOOTBRIDGES]) {
  // extend 8 m past both ends along axis (approach -> deck -> approach)
  const dx = (B.bx - B.ax) / B.len, dz = (B.bz - B.az) / B.len;
  const r = traverse([[B.ax - dx * 6, B.az - dz * 6], [B.bx + dx * 6, B.bz + dz * 6]]);
  grade(`${B.name} max step /0.1m`, r.maxStep, ' m', [0.02, 0.035, 0.05, 0.08]);
  grade(`${B.name} max grade (1m)`, r.maxGrade * 100, ' %', [7, 10, 13, 17], v => v.toFixed(1));
  const crest = groundAt((B.ax + B.bx) / 2, (B.az + B.bz) / 2, 5).y;
  check(`${B.name} crest clearance over water`, crest - WATER_Y > 0.9, (crest - WATER_Y).toFixed(2) + ' m');
  // deck end vs approach terrain just outside deck: no lip
  const lipA = Math.abs(groundAt(B.ax, B.az, 5).y - heightAt(B.ax - dx * 0.3, B.az - dz * 0.3));
  const lipB = Math.abs(groundAt(B.bx, B.bz, 5).y - heightAt(B.bx + dx * 0.3, B.bz + dz * 0.3));
  grade(`${B.name} deck-end lip`, Math.max(lipA, lipB), ' m', [0.03, 0.06, 0.10, 0.15]);
}
{ // ford centreline
  const r = traverse([[-24, -2], [-24, 40]]);
  grade('ford max step /0.1m', r.maxStep, ' m', [0.02, 0.035, 0.05, 0.08]);
  grade('ford max grade (1m)', r.maxGrade * 100, ' %', [10, 12, 14, 17], v => v.toFixed(1)); // dirt ford + main-road turn-off pitch
  const sill = groundAt(-24, 18.5, 0);
  check('ford sill depth', Math.abs(sill.waterDepth - (WATER_Y - FORD_SILL_Y)) < 0.03,
        sill.waterDepth.toFixed(2) + ' m, surface=' + sill.surface);
}
// canal bed / banks away from crossings
check('canal bed height', Math.abs(heightAt(38, 14) - CANAL_BED_Y) < 0.02, heightAt(38, 14).toFixed(2) + ' m');
check('canal centre surface', surfaceAt(38, 14) === 'water', surfaceAt(38, 14));
{ const r = traverse([[38, 2], [38, 30]]);  // wade across: bank down/up, no cliff
  grade('canal bank crossing max step /0.1m', r.maxStep, ' m', [0.03, 0.05, 0.08, 0.12]);
  grade('canal bank max grade (1m)', r.maxGrade * 100, ' %', [35, 45, 55, 70], v => v.toFixed(0));
}
// under-bridge body stays in canal; on-deck body stays on deck
{
  const B = BRIDGES[0], cx = (B.ax + B.bx) / 2, cz = (B.az + B.bz) / 2;
  const under = groundAt(cx, cz, CANAL_BED_Y), on = groundAt(cx, cz, 2);
  check('under-bridge gating', under.layer === 'ground' && under.y < WATER_Y, `y=${under.y.toFixed(2)} ${under.layer}`);
  check('on-deck gating', on.layer === 'deck' && on.surface === 'bridge', `y=${on.y.toFixed(2)} ${on.layer}`);
}

// 2. Road longitudinal smoothing: profile grade + roughness vs raw centreline
for (const [name, smp] of Object.entries(ROAD_SAMPLES)) {
  let maxG = 0, rough = 0, rawRough = 0, maxDev = 0;
  for (let i = 1; i < smp.length - 1; i++) {
    const ds = smp[i + 1].s - smp[i].s || 0.8;
    maxG = Math.max(maxG, Math.abs(smp[i + 1].y - smp[i].y) / ds);
    rough = Math.max(rough, Math.abs(smp[i - 1].y - 2 * smp[i].y + smp[i + 1].y));
    rawRough = Math.max(rawRough, Math.abs(smp[i - 1].rawY - 2 * smp[i].rawY + smp[i + 1].rawY));
    maxDev = Math.max(maxDev, Math.abs(smp[i].y - smp[i].rawY));
  }
  grade(`${name} profile max grade`, maxG * 100, ' %', name === 'ford-track' ? [10, 12, 14, 17] : [6, 9, 12, 16], v => v.toFixed(1));
  rows.push([`${name} curvature rough. raw->smoothed`, `${rawRough.toFixed(3)} -> ${rough.toFixed(3)} m`, name === 'ford-track' ? 'NOTE' : rough <= rawRough ? 'PASS' : 'FAIL']);
  if (rough > rawRough && name !== 'ford-track') fails++; // ford: sill cap kink is deliberate
  grade(`${name} profile deviation cap`, maxDev, ' m', [0.15, 0.22, 0.30, 0.40]);
}
// drive main + ring centrelines end to end (ring crosses both new bridges)
for (const name of ['main', 'ring', 'south']) {
  const pts = ROAD_SAMPLES[name].filter((_, i) => i % 4 === 0).map(p => [p.x, p.z]);
  const r = traverse(pts, 0.25);
  grade(`drive ${name} max step /0.25m`, r.maxStep, ' m', [0.04, 0.07, 0.10, 0.15]);
}

// 3. Camber: crown height + crossfall on a straight paved stretch, symmetry,
//    shoulder blend continuity, packed ruts, superelevation sign on ring curve
{
  // main road near (-72,-5): sample perpendicular offsets via roadAt frame
  const c = ROAD_SAMPLES.main.reduce((a, p) => Math.hypot(p.x + 72, p.z + 5) < Math.hypot(a.x + 72, a.z + 5) ? p : a);
  const i = ROAD_SAMPLES.main.indexOf(c), n = ROAD_SAMPLES.main[i + 1];
  let dx = n.x - c.x, dz = n.z - c.z; const L = Math.hypot(dx, dz); dx /= L; dz /= L;
  const px = dz, pz = -dx; // lateral
  const yAt = off => heightAt(c.x + px * off, c.z + pz * off);
  const crown = yAt(0) - (yAt(3.9) + yAt(-3.9)) / 2;
  check('main crown height ~2.5% of half-width', crown > 0.05 && crown < 0.16, crown.toFixed(3) + ' m');
  grade('main camber asymmetry (bank-corrected)', Math.abs((yAt(2) - yAt(-2)) - 4 * c.bank * 0.875), ' m', [0.01, 0.025, 0.05, 0.08]);
  let maxStep = 0, prev = yAt(-9);
  for (let off = -8.9; off <= 9; off += 0.1) { const y = yAt(off); maxStep = Math.max(maxStep, Math.abs(y - prev)); prev = y; }
  grade('main lateral (shoulder) max step /0.1m', maxStep, ' m', [0.02, 0.035, 0.05, 0.08]);
}
{
  // packed gali ruts: centre higher than rut lines at |lat|=0.72
  const smp = ROAD_SAMPLES['gali-temple'], c = smp[Math.floor(smp.length / 2)], n = smp[Math.floor(smp.length / 2) + 1];
  let dx = n.x - c.x, dz = n.z - c.z; const L = Math.hypot(dx, dz); dx /= L; dz /= L;
  const yAt = off => heightAt(c.x + dz * off, c.z - dx * off);
  check('packed wheel ruts present', yAt(0) - Math.min(yAt(0.72), yAt(-0.72)) > 0.015,
        (yAt(0) - Math.min(yAt(0.72), yAt(-0.72))).toFixed(3) + ' m');
}
{
  // superelevation: on the tightest ring curve the OUTER edge must be higher
  const smp = ROAD_SAMPLES.ring;
  let bi = 0, bb = 0;
  smp.forEach((p, i) => { if (Math.abs(p.bank) > bb) { bb = Math.abs(p.bank); bi = i; } });
  const c = smp[bi], n = smp[Math.min(smp.length - 1, bi + 1)];
  let dx = n.x - c.x, dz = n.z - c.z; const L = Math.hypot(dx, dz); dx /= L; dz /= L;
  // lateral + = left of travel (matches projSeg lat sign: (dz,-dx) offset)
  const yL = heightAt(c.x + dz * 3.5, c.z - dx * 3.5), yR = heightAt(c.x - dz * 3.5, c.z + dx * 3.5);
  // bank>0 raises left edge; that must be the outside of the turn
  check('ring superelevation outer edge raised', Math.sign(yL - yR) === Math.sign(c.bank) && Math.abs(yL - yR) > 0.03,
        `bank=${c.bank.toFixed(3)} dY=${(yL - yR).toFixed(3)} m at (${c.x.toFixed(0)},${c.z.toFixed(0)})`);
}

// 4. Surfaces, normals, slope, junction continuity
const surfCases = [
  [[-72, -5], 'road'], [[2.5, -3.8], 'road'], [[38, 14], 'water'], [[38, 19.8], 'mud'],
  [[60, 60], 'field'], [[-24, 18.5], 'water'], [[-24, 8], 'packed'],
];
for (const [[x, z], want] of surfCases)
  check(`surface (${x},${z})`, surfaceAt(x, z) === want, `${surfaceAt(x, z)} (want ${want})`);
{
  let worst = 0;
  for (let x = -150; x <= 150; x += 7.3) for (let z = -110; z <= 110; z += 6.7) {
    const n = normalAt(x, z, heightAt(x, z));
    worst = Math.max(worst, Math.abs(Math.hypot(n.x, n.y, n.z) - 1));
    if (!(n.y > 0.3)) worst = 9;
  }
  grade('normal unit-length error (grid)', worst, '', [1e-6, 1e-4, 1e-3, 1e-2], v => v.toExponential(1));
  const up = slopeAt(-24, 12, { x: 0, z: -1 }, 0);   // heading north, out of ford: uphill
  const down = slopeAt(-24, 12, { x: 0, z: 1 }, 0);
  check('slope sign on ford ramp', up > 0.03 && down < -0.03, `up=${up.toFixed(3)} down=${down.toFixed(3)}`);
  const r = traverse([[14, -3.8], [-8, -3.8]]);      // through main junction
  grade('junction traverse max step /0.1m', r.maxStep, ' m', [0.02, 0.04, 0.06, 0.10]);
}
// no NaN / runaway heights anywhere on a coarse grid
{
  let bad = 0, lo = 1e9, hi = -1e9;
  for (let x = -160; x <= 160; x += 2) for (let z = -120; z <= 120; z += 2) {
    const h = heightAt(x, z);
    if (!Number.isFinite(h)) bad++;
    lo = Math.min(lo, h); hi = Math.max(hi, h);
  }
  check('grid finite, height range sane', bad === 0 && lo > -1.6 && hi < 4.5, `min=${lo.toFixed(2)} max=${hi.toFixed(2)} bad=${bad}`);
}
// perf: hot path
{
  const out = {}, N = 100000; let acc = 0, us = 1e9;
  for (let round = 0; round < 3; round++) {           // min of 3: shared-CPU noise
    const t0 = performance.now();
    for (let i = 0; i < N; i++) { const x = -150 + (i * 37 % 300), z = -110 + (i * 53 % 220); acc += groundAt(x, z, 0, 0.45, out).y; }
    us = Math.min(us, (performance.now() - t0) / N * 1000);
  }
  grade('groundAt cost (min of 3)', us, ' us/call', [4, 8, 14, 20], v => v.toFixed(2)); // shared-CPU VM; ~4 wheels+feet/frame budget
  if (!Number.isFinite(acc)) fails++;
}

const w = Math.max(...rows.map(r => r[0].length));
for (const [n, v, g] of rows) console.log(`${n.padEnd(w)}  ${String(v).padStart(22)}  ${g}`);
const graded = rows.filter(r => 'ABCDF'.includes(r[2]));
console.log(`\n${rows.length} checks, grades: ${'ABCDF'.split('').map(g => g + '=' + graded.filter(r => r[2] === g).length).join(' ')}, fails=${fails}`);
process.exit(fails ? 1 : 0);
