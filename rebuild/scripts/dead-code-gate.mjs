#!/usr/bin/env node
// Drive28 B8 dead-code gate (L2 T1). Fails the build on the silent-failure
// classes that shipped in Drive26 ("Dakghar sign readable" — it was inside
// a // comment and never rendered):
//  1. comment-swallow: executable code inside a comment. Trailing comments
//     (code before // on the line) are checked for scene-graph calls,
//     if-assignments, dotted/plain assignments and .visible =. Full-line
//     comments are checked only for scene-graph mutations (.add/.remove,
//     .visible =): integration pseudocode in header comments legitimately
//     shows assignments (e.g. sim/water.ts) and must not fire.
//  2. unattached mesh: `const x = new THREE.Mesh/Group/...` with no later
//     .add()/return/push/pass/store of x before x is redeclared — a created
//     object that never reaches the scene graph (static census; the T7
//     runtime matrix probe is the dynamic complement).
//  3. zero-reader record: `userData.<name> = ...` written but never read
//     anywhere in src (the lamps class). A write whose line comment says
//     `qa-hook: <reason>` is a declared external hook: exempt, but printed
//     on every run so it can never go silent again.
// Usage: node scripts/dead-code-gate.mjs [repoRoot]   (default: parent dir)
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), '..');
const files = [];
(function walk(d) {
  for (const e of readdirSync(d, { withFileTypes: true })) {
    const p = join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name.endsWith('.ts')) files.push(p);
  }
})(join(root, 'src'));

// Blank out strings/templates/regexes/comments (newlines preserved so line
// numbers stay true); return the code plus every comment with its line and
// whether real code precedes it on that line (trailing comment).
function scan(src) {
  let code = '';
  const comments = [];
  let i = 0, line = 1, state = 'code', blockStart = 0, lastCode = '', lineHasCode = false;
  const tplStack = []; // {depth} per ${...} expr; templates nest inside exprs
  const blank = (s) => s.replace(/[^\n]/g, ' ');
  while (i < src.length) {
    const c = src[i], n = src[i + 1] ?? '';
    if (c === '\n') { line++; lineHasCode = false; code += c; i++; continue; }
    if (state === 'code') {
      if (c === '/' && n === '/') {
        let j = src.indexOf('\n', i); if (j < 0) j = src.length;
        comments.push({ line, text: src.slice(i + 2, j), trailing: lineHasCode });
        code += blank(src.slice(i, j)); i = j; continue;
      }
      if (c === '/' && n === '*') { state = 'block'; blockStart = i; code += '  '; i += 2; continue; }
      if (c === "'" || c === '"') { state = c; lineHasCode = true; code += ' '; i++; continue; }
      if (c === '`') { state = 'tpl'; lineHasCode = true; code += ' '; i++; continue; }
      if (tplStack.length && c === '{') tplStack[tplStack.length - 1].depth++;
      if (tplStack.length && c === '}' && --tplStack[tplStack.length - 1].depth === 0) {
        tplStack.pop(); state = 'tpl'; code += ' '; i++; continue;
      }
      if (c === '/') { // regex literal? only where a value can start
        if ('=(,:[!&|?{};+-*%<>^~'.includes(lastCode.slice(-1)) ||
            /(?:return|typeof|case)$/.test(lastCode)) {
          let j = i + 1, inClass = false;
          while (j < src.length && src[j] !== '\n') {
            if (src[j] === '\\') { j += 2; continue; }
            if (src[j] === '[') inClass = true;
            else if (src[j] === ']') inClass = false;
            else if (src[j] === '/' && !inClass) break;
            j++;
          }
          if (src[j] === '/') { code += blank(src.slice(i, j + 1)); lineHasCode = true; i = j + 1; continue; }
        }
      }
      code += c;
      if (!/\s/.test(c)) { lastCode = (lastCode + c).slice(-8); lineHasCode = true; }
      i++; continue;
    }
    if (state === 'block') {
      if (c === '*' && n === '/') {
        comments.push({ line: src.slice(0, blockStart).split('\n').length,
          text: src.slice(blockStart + 2, i), trailing: false });
        state = 'code'; code += '  '; i += 2;
      } else { code += ' '; i++; }
      continue;
    }
    if (state === 'tpl') {
      if (c === '\\') { code += blank(src.slice(i, i + 2)); i += 2; continue; }
      if (c === '`') { state = 'code'; code += ' '; i++; continue; }
      if (c === '$' && n === '{') { tplStack.push({ depth: 1 }); state = 'code'; code += '  '; i += 2; continue; }
      code += ' '; i++; continue;
    }
    // string literal
    if (c === '\\') { code += blank(src.slice(i, i + 2)); i += 2; continue; }
    if (c === state) { state = 'code'; code += ' '; i++; continue; }
    code += ' '; i++;
  }
  return { code, comments };
}

// Tuned against the Drive28 tree: prose like "frame = 36m/s; ...",
// "hardBrake = braking actually demanded; ..." and header pseudocode must
// not fire; "scene.add(sign);" and
// "if ([...].includes(e.code)) lastSteerKey = e.code;" must.
const SWALLOW_TRAILING = [
  /\b[A-Za-z_$][\w$]*(?:\.[\w$]+)*\.(?:add|remove)\s*\([^)]*\)\s*;/,
  /\bif\s*\(.*\)\s*[A-Za-z_$][\w$.[\]]*\s*=[^=][^;]*;/,
  /(?:^|;)\s*[A-Za-z_$][\w$]*(?:\.[\w$]+)+\s*=[^=][^;]*;/,
  /(?:^|;|\s)[A-Za-z_$][\w$]*\s*=\s*(?:[A-Za-z_$][\w$]*(?:\.[\w$]+)+|true|false|null)\s*;/,
  /\.visible\s*=[^=]/,
];
const SWALLOW_FULLLINE = [SWALLOW_TRAILING[0], SWALLOW_TRAILING[4]];

const problems = [];
const qaHooks = [];
const writes = new Map(), reads = new Set();

for (const f of files) {
  const rel = relative(root, f);
  const src = readFileSync(f, 'utf8');
  const { code, comments } = scan(src);
  const srcLines = src.split('\n');

  for (const cm of comments) {
    const pats = cm.trailing ? SWALLOW_TRAILING : SWALLOW_FULLLINE;
    if (pats.some((re) => re.test(cm.text)))
      problems.push(`${rel}:${cm.line} comment-swallow: code inside comment: ${cm.text.trim().slice(0, 120)}`);
  }

  const lines = code.split('\n');
  const offsets = [];
  { let o = 0; for (const ln of lines) { offsets.push(o); o += ln.length + 1; } }
  lines.forEach((ln, idx) => {
    const m = ln.match(/\b(?:const|let)\s+([\w$]+)\s*=\s*new THREE\.(?:Mesh|Group|InstancedMesh|Line|Points|Sprite)\b/);
    if (m) {
      const name = m[1], esc = name.replace(/\$/g, '\\$');
      // Segment: declaration until the same name is redeclared (a later
      // same-named variable in another scope must not mask this one).
      const rest = code.slice(offsets[idx] + ln.length);
      const redecl = rest.search(new RegExp(`\\b(?:const|let|var)\\s+${esc}\\b`));
      const seg = redecl < 0 ? rest : rest.slice(0, redecl);
      const attached = new RegExp(
        `\\.add\\([^;]*?\\b${esc}\\b|\\breturn\\b[^;\\n]*\\b${esc}\\b|\\.push\\(\\s*${esc}\\b` +
        `|=[^=\\n]*\\b${esc}\\b(?!\\s*\\.)|\\(\\s*${esc}\\s*[,)]|,\\s*${esc}\\s*[,)]` +
        `|\\[\\s*${esc}\\s*\\]|\\b${esc}\\s*[,\\]]`);
      if (!attached.test(seg))
        problems.push(`${rel}:${idx + 1} unattached: '${name}' created but never added/returned/stored`);
    }
    for (const mm of ln.matchAll(/userData\.([\w$]+)(\s*=[^=])?/g)) {
      if (!mm[2]) { reads.add(mm[1]); continue; }
      if (/\/\/.*qa-hook:/.test(srcLines[idx] ?? '')) {
        qaHooks.push(`${rel}:${idx + 1} userData.${mm[1]}`);
        continue;
      }
      if (!writes.has(mm[1])) writes.set(mm[1], []);
      writes.get(mm[1]).push(`${rel}:${idx + 1}`);
    }
  });
}

for (const [name, at] of writes)
  if (!reads.has(name))
    problems.push(`zero-reader: userData.${name} written at ${at.join(', ')} but never read in src`);

for (const q of qaHooks) console.log(`dead-code-gate: declared qa-hook ${q}`);
if (problems.length) {
  console.error(`dead-code-gate: FAIL (${problems.length})`);
  for (const p of problems) console.error(`  ${p}`);
  process.exit(1);
}
console.log(`dead-code-gate: PASS (${files.length} files, ${qaHooks.length} declared qa-hooks)`);
