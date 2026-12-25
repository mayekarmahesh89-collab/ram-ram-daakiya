// Drive71 lane01 (#64): ONE canonical surface model, proven by audit.
//
// Canonical: src/world/height.ts exports SURFACES (14 kinds),
// FIELD_RECTS, TRACKS, CROP_STATES and surfaceAt(x,z). Everything else
// must CONSUME that (import surfaceAt / FIELD_RECTS / TRACKS), never
// re-derive it. The old gate was 4 regexes and could not see the
// second tables that already existed (tyreScratch SURFACE voice,
// seats CHARPAI_SURFACE, seated DRIVER/PASSENGER_SURFACES, stepAudio
// FOOTSTEPS, minimap TRACK_STYLE, skidMarks MARK_STYLES, testLoop
// TINT, vehicles OFFROAD). This gate SEES all of them: every
// surface-kind-keyed table (>=3 canonical kinds as keys), every
// *SURF*-named declaration, every numeric grip/roll or drag/mu table
// and every re-derived field-rect list outside height.ts must be on
// the explicit ALLOWLIST below with a reason, or the build fails.
// Allowlist entries are themselves checked: a stale entry (table
// renamed/deleted) fails, so the audit cannot silently rot.
// Presentation tables (audio voice, map stroke, mark colour, tint)
// keyed BY the canonical kind are fine; physics numbers (grip/roll/
// drag/mu) keyed by kind outside height.ts are never fine.
//
// Run: node tools/surface-gate.mjs [--json]   (exit 1 on violation)
// Self-test (planted mirror must fail): tools/surface-gate.test.mjs
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';

export const KINDS = ['pucca', 'kharanja', 'kachcha', 'patri', 'bund',
  'crop', 'ploughed', 'sand', 'mud', 'rocky', 'ford', 'johad',
  'grass', 'water'];

// file + declaration name + why it is NOT a second surface model.
export const ALLOWLIST = [
  { file: 'src/ui/tyreScratch.ts', name: 'SURFACE',
    why: 'tyre-scratch audio voice keyed tarmac/dirt/mud via scratchSurfaceOf(canonical kind); gain/hz/q only, no grip/roll/drag' },
  { file: 'src/world/seats.ts', name: 'CHARPAI_SURFACE',
    why: 'scalar charpai seat height 0.529m, not a ground classifier' },
  { file: 'src/world/seated.ts', name: 'DRIVER_SURFACES',
    why: 'measured seat/sole contact heights keyed by vehicle, not ground kind' },
  { file: 'src/world/seated.ts', name: 'PASSENGER_SURFACES',
    why: 'measured butt/foot contact heights keyed by seat id, not ground kind' },
  { file: 'src/ui/stepAudio.ts', name: 'FOOTSTEPS',
    why: 'footstep audio voice keyed BY canonical SurfaceKind; filter/gain only' },
  { file: 'src/ui/minimap.ts', name: 'TRACK_STYLE',
    why: 'minimap stroke style keyed by track kind imported from height.ts TRACKS' },
  { file: 'src/world/skidMarks.ts', name: 'MARK_STYLES',
    why: 'skid-mark colour/alpha/life keyed BY canonical SurfaceKind; no physics' },
  { file: 'src/world/testLoop.ts', name: 'TINT',
    why: 'track ribbon vertex tint keyed by height.ts TRACKS kind; colour only' },
  { file: 'src/sim/vehicles.ts', name: 'OFFROAD',
    why: 'per-VEHICLE drag/mu multiplier applied to the canonical surfaceAt grip/roll; keyed by vehicle, not surface' },
];
const allowed = (file, name) =>
  ALLOWLIST.some(a => a.file === file && a.name === name);

// Strip comments so prose mentioning a banned name is not a hit;
// string contents are kept (kind keys are identifiers, not strings).
export function stripComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');
}

// Object-literal tables: const NAME ... = { ...balanced... }.
// Returns [{name, body}] including nested/function-local consts.
export function tables(src) {
  const out = [];
  const re = /\bconst\s+([A-Za-z_$][\w$]*)\b[^=;]*=\s*\{/g;
  let m;
  while ((m = re.exec(src))) {
    let i = re.lastIndex - 1, depth = 0, j = i;
    for (; j < src.length; j++) {
      if (src[j] === '{') depth++;
      else if (src[j] === '}' && --depth === 0) break;
    }
    out.push({ name: m[1], body: src.slice(i, j + 1) });
    re.lastIndex = i + 1; // still find tables nested inside
  }
  return out;
}
const kindKeys = body => KINDS.filter(k =>
  new RegExp(`(^|[{,\\n])\\s*${k}\\s*:`).test(body));

// Scan one non-canonical source file. Returns violation strings.
export function scanSource(file, raw) {
  const src = stripComments(raw), bad = [];
  const hit = what => bad.push(`${file}: ${what}`);
  if (/\bfunction\s+surfaceAt\s*\(|\bconst\s+surfaceAt\s*=/.test(src))
    hit('second surfaceAt definition (canonical: world/height.ts)');
  if (/\bfunction\s+\w*(classifySurface|surfaceKindAt|groundKindAt)\w*\s*\(/.test(src))
    hit('re-derived surface classifier');
  for (const m of src.matchAll(
      /\bconst\s+((?:[A-Za-z_$][\w$]*?)?(?:SURFACES|SURFACE|SURF)[\w$]*)\b[^=;]*=/g))
    if (!allowed(file, m[1]))
      hit(`unallowlisted surface table ${m[1]} (add to ALLOWLIST with reason, or delete)`);
  for (const m of src.matchAll(
      /\bconst\s+(FIELD_RECTS|CROP_STATES|CROP_SURFACES|TRACKS)\b[^=;]*=/g))
    hit(`mirrored ${m[1]} (canonical: world/height.ts)`);
  // Any table keyed by >=3 canonical kinds is a surface table,
  // whatever it is named: presentation must be allowlisted,
  // physics (grip/roll/drag/mu inside) is banned outright.
  for (const t of tables(src)) {
    const keys = kindKeys(t.body);
    if (keys.length < 3) continue;
    if (/\b(grip|roll|drag|mu)\s*:\s*[\d.]/.test(t.body))
      hit(`physics table ${t.name} keyed by surface kinds [${keys}] — grip/roll/drag lives only in height.ts SURFACES`);
    else if (!allowed(file, t.name))
      hit(`surface-kind-keyed table ${t.name} [${keys}] not in ALLOWLIST (state why it is presentation-only)`);
  }
  // Numeric grip+roll pair anywhere = a surface physics row, even
  // unkeyed. One exception: vehicles.ts default state init
  // {grip:1,roll:0,bump:.12} = SURFACES.pucca, overwritten per-tyre
  // from surfaceAt via main.ts setWheelSurfaces before driving.
  const gripRoll = src.match(
    /\{\s*(?:grip:\s*[\d.]+,\s*roll:\s*[\d.]+|roll:\s*[\d.]+,\s*grip:\s*[\d.]+)/g) ?? [];
  const gripRollOk = file === 'src/sim/vehicles.ts' ? 1 : 0;
  if (gripRoll.length > gripRollOk)
    hit(`${gripRoll.length} numeric grip/roll row(s), ${gripRollOk} allowlisted (vehicles default init)`);
  const dragMu = src.match(/\{\s*drag:\s*[\d.]+,\s*mu:\s*[\d.]+/g) ?? [];
  if (dragMu.length && !allowed(file, 'OFFROAD'))
    hit('drag/mu table outside vehicles.ts OFFROAD allowlist');
  // Re-derived field-rect list: >=3 {x,z,w,d} numeric rects in one
  // array literal (FIELD_RECTS mirror under any name).
  for (const m of src.matchAll(/\bconst\s+([A-Za-z_$][\w$]*)\b[^=;]*=\s*\[([\s\S]*?)\];/g)) {
    const rects = m[2].match(
      /\{\s*x:\s*-?[\d.]+,\s*z:\s*-?[\d.]+,\s*w:\s*[\d.]+,\s*d:\s*[\d.]+/g) ?? [];
    if (rects.length >= 3)
      hit(`re-derived rect list ${m[1]} (${rects.length} field rects; canonical FIELD_RECTS in height.ts)`);
    if (/RECT/.test(m[1]) && rects.length >= 1)
      hit(`rect list ${m[1]} outside height.ts`);
  }
  if (/Math\.abs\(e\w* - 1\) \* Math\.min\(LOOP\.a/.test(src))
    hit('ellipse-distance off-road drag/grip fallback');
  return bad;
}

const walk = d => readdirSync(d).flatMap(f => {
  const p = join(d, f);
  return statSync(p).isDirectory() ? walk(p)
    : p.endsWith('.ts') ? [p] : [];
});

export function audit(root = '.') {
  const errors = [], seen = [];
  const files = walk(join(root, 'src'))
    // path.relative on Windows is backslash; ALLOWLIST keys and the
    // height.ts skip are forward-slash. Without this every canonical
    // file looks like a new duplicate and every allowlist entry stale.
    .map(p => relative(root, p).replaceAll('\\', '/'))
    .filter(f => !f.endsWith('.test.ts'));
  const read = f => readFileSync(join(root, f), 'utf8');
  // Canonical module must actually carry the one model.
  const height = stripComments(read('src/world/height.ts'));
  for (const sym of ['SURFACES', 'FIELD_RECTS', 'TRACKS', 'CROP_STATES'])
    if (!new RegExp(`export const ${sym}\\b`).test(height))
      errors.push(`height.ts: canonical ${sym} missing`);
  if (!/export function surfaceAt\s*\(/.test(height))
    errors.push('height.ts: canonical surfaceAt missing');
  const surfTable = tables(height).find(t => t.name === 'SURFACES');
  const kinds = surfTable ? kindKeys(surfTable.body) : [];
  if (kinds.length !== KINDS.length)
    errors.push(`height.ts: SURFACES has ${kinds.length}/${KINDS.length} kinds`);
  // Positive consumer asserts: physics/visual consumers import the
  // canonical classifier/geometry, they do not carry their own.
  const mustImport = [
    ['src/main.ts', /import\s*\{[^}]*\bsurfaceAt\b[^}]*\}\s*from\s*'\.\/world\/height'/,
      'main.ts must import surfaceAt from world/height'],
    ['src/main.ts', /setWheelSurfaces|setSurface/,
      'main.ts must feed surfaceAt grip/roll into the sim (setWheelSurfaces/setSurface)'],
    ['src/world/testLoop.ts', /import\s*\{[^}]*\bsurfaceAt\b[^}]*\}\s*from\s*'\.\/height'/,
      'testLoop.ts must import surfaceAt from ./height'],
    ['src/ui/minimap.ts', /import\s*\{[^}]*\bFIELD_RECTS\b[^}]*\}\s*from\s*'\.\.\/world\/height/,
      'minimap.ts must import FIELD_RECTS from world/height'],
    ['src/world/trees.ts', /import\s*\{[^}]*\bFIELD_RECTS\b[^}]*\}\s*from\s*'\.\/height/,
      'trees.ts must import FIELD_RECTS from ./height'],
  ];
  for (const [f, re, what] of mustImport)
    if (!re.test(read(f))) errors.push(what);
  // Scan everything else; record allowlisted tables actually seen.
  for (const f of files) {
    if (f === 'src/world/height.ts') continue;
    const raw = read(f);
    errors.push(...scanSource(f, raw));
    for (const a of ALLOWLIST.filter(a => a.file === f))
      if (new RegExp(`\\bconst\\s+${a.name}\\b`).test(stripComments(raw)))
        seen.push(`${a.file} ${a.name} — ${a.why}`);
  }
  for (const a of ALLOWLIST)
    if (!seen.some(s => s.startsWith(`${a.file} ${a.name} `)))
      errors.push(`stale ALLOWLIST entry ${a.file} ${a.name} (table gone/renamed — update the audit)`);
  return { errors, seen, scanned: files.length - 1, kinds };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { errors, seen, scanned, kinds } = audit('.');
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify({ scanned, kinds, allowlisted: seen, errors }, null, 1));
  } else {
    console.log(`surface audit: ${scanned} files scanned, canonical SURFACES ${kinds.length} kinds, ${seen.length} allowlisted second tables seen:`);
    for (const s of seen) console.log('  ALLOW', s);
    for (const e of errors) console.log('FAIL', e);
    console.log(errors.length ? `SURFACE GATE FAIL ${errors.length}`
      : 'SURFACE GATE PASS (one canonical model in world/height.ts)');
  }
  process.exit(errors.length ? 1 : 0);
}
