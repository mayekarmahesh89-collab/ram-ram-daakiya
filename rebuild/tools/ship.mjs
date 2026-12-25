#!/usr/bin/env node
// Ship gate. Run from rebuild/ via `npm run ship`.
// Every step is a checklist row. Any failure exits 1.
// Nothing here is optional: a missing tool, a missing manifest, or a
// census that cannot run is a FAIL (or an explicit written waiver for
// the census-cannot-run case only). A measured draw/tri breach is never
// waived.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, unlinkSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(root);

const checks = [];
function record(name, ok, detail) {
  checks.push({ name, ok, detail });
  console.log(`[${ok ? 'PASS' : 'FAIL'}] ${name}: ${detail}`);
  return ok;
}

function npmBin() {
  // On Windows, spawn('npm', …, { shell: true }) goes through cmd.exe, and
  // npm 12 then treats the user .npmrc `allow-scripts=true` as a CLI flag.
  // CLI --allow-scripts is illegal in a project install (EALLOWSCRIPTS),
  // even when rebuild/.npmrc already lists the allowed packages. Call the
  // npm CLI entry directly so config stays config.
  const lib = join(dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js');
  if (existsSync(lib)) return { cmd: process.execPath, prefix: [lib], shell: false };
  return { cmd: 'npm', prefix: [], shell: true };
}

function run(cmd, args, { shell = false, env = process.env } = {}) {
  console.log(`\n$ ${[cmd, ...args].join(' ')}`);
  const r = spawnSync(cmd, args, {
    cwd: root,
    stdio: 'inherit',
    shell,
    env,
  });
  if (r.error) {
    console.error(r.error.message);
    return { code: r.status ?? 1, error: r.error.message };
  }
  return { code: r.status ?? 1, error: null };
}

function runNpm(args) {
  const bin = npmBin();
  // npm sets npm_config_* for lifecycle scripts. npm 12 reads
  // npm_config_allow_scripts as a CLI --allow-scripts flag, which is
  // illegal inside a project install. The running `npm run ship` injects
  // it; drop it so ci/test/build see .npmrc, not a fake CLI flag.
  const env = { ...process.env };
  for (const key of Object.keys(env)) {
    if (key.toLowerCase() === 'npm_config_allow_scripts') delete env[key];
  }
  // `npm test` is one `&&` chain longer than the Windows command-line
  // limit (cmd.exe: "The command line is too long."). Run that script
  // body through node instead of cmd. Same commands, same order, exit 1
  // on the first failure — not a skipped suite.
  if (args[0] === 'test') return runScript(pkg.scripts?.test, env, 'npm test');
  if (args[0] === 'run' && args[1] === 'build') return runScript(pkg.scripts?.build, env, 'npm run build');
  return run(bin.cmd, [...bin.prefix, ...args], { shell: bin.shell, env });
}

function runScript(body, env, label) {
  if (!body) return { code: 1, error: `${label} script missing` };
  console.log(`\n$ ${label} (node chain, ${body.length} chars — Windows cmd.exe limit avoided)`);
  const steps = body.split(' && ').map(s => s.trim()).filter(Boolean);
  for (const step of steps) {
    const parts = step.split(' ').filter(Boolean);
    // cmd.exe per step: short commands, no 8k limit, and .cmd shims (tsc, vite)
    // resolve on Windows instead of ENOENT when spawned without a shell.
    const r = process.platform === 'win32'
      ? spawnSync('cmd.exe', ['/c', step], { cwd: root, stdio: 'inherit', env: { ...env, PATH: [join(root, 'node_modules', '.bin'), env.PATH].join(';') } })
      : spawnSync(parts[0], parts.slice(1), { cwd: root, stdio: 'inherit', env });
    if (r.error || r.status !== 0) {
      if (r.error) console.error(r.error.message);
      return { code: r.status ?? 1, error: r.error ? r.error.message : null };
    }
  }
  return { code: 0, error: null };
}

function finish() {
  const failed = checks.filter(c => !c.ok);
  console.log('\nSHIP CHECKLIST');
  for (const c of checks) console.log(`[${c.ok ? 'PASS' : 'FAIL'}] ${c.name}: ${c.detail}`);
  console.log(failed.length
    ? `SHIP FAIL ${failed.length}/${checks.length}`
    : `SHIP PASS ${checks.length}/${checks.length}`);
  process.exit(failed.length ? 1 : 0);
}

const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const nodeMajor = Number(process.versions.node.split('.')[0]);
const engines = pkg.engines?.node ?? '';
const enginesOk = /^>=\s*22(\D|$)/.test(engines);
if (nodeMajor < 22 || !enginesOk) {
  record('node>=22', false,
    `running Node ${process.versions.node} (need >=22); package.json engines.node=${engines || 'MISSING'} (need >=22)`);
  for (const name of ['npm ci', 'npm test', 'npm run build', 'credits-gate --dist', 'probe:shipped', 'perf-census']) {
    record(name, false, 'BLOCKED — not run: Node >=22 assert failed');
  }
  finish();
}
record('node>=22', true, `Node ${process.versions.node}; engines.node ${engines}`);

const ci = runNpm(['ci']);
const ciOk = record('npm ci', ci.code === 0, ci.error
  ? `spawn failed: ${ci.error}`
  : `exit ${ci.code}`);
if (!ciOk) {
  for (const name of ['npm test', 'npm run build', 'credits-gate --dist', 'probe:shipped', 'perf-census']) {
    record(name, false, 'BLOCKED — not run: npm ci failed, dependencies are not installed');
  }
  finish();
}

const test = runNpm(['test']);
record('npm test', test.code === 0, test.error ? `spawn failed: ${test.error}` : `exit ${test.code}`);

const build = runNpm(['run', 'build']);
record('npm run build', build.code === 0, build.error ? `spawn failed: ${build.error}` : `exit ${build.code}`);

// credits-gate supports --dist, but the first non-flag token is the
// root. `node tools/credits-gate.mjs --dist dist` sets root=dist and
// looks in dist/public. Pass the root explicitly.
const gateSrc = existsSync(join(root, 'tools/credits-gate.mjs'))
  ? readFileSync(join(root, 'tools/credits-gate.mjs'), 'utf8') : '';
if (!gateSrc.includes('--dist')) {
  record('credits-gate --dist', false,
    'tools/credits-gate.mjs missing or has no --dist flag — refusing to skip the dist footer check');
} else if (!existsSync(join(root, 'dist', 'index.html'))) {
  record('credits-gate --dist', false,
    'dist/index.html missing — build did not produce a dist to gate (not skipped)');
} else {
  const gate = run(process.execPath, ['tools/credits-gate.mjs', '.', '--dist', 'dist']);
  record('credits-gate --dist', gate.code === 0, gate.error
    ? `spawn failed: ${gate.error}`
    : `node tools/credits-gate.mjs . --dist dist exit ${gate.code}`);
}

const probeScript = pkg.scripts?.['probe:shipped'];
if (!probeScript) {
  record('probe:shipped', false,
    'package.json has no probe:shipped script — cannot live-probe an exported world manifest');
} else {
  for (const f of ['collider-manifest.json', 'probe-report.json']) {
    const p = join(root, f);
    if (existsSync(p)) unlinkSync(p);
  }
  const probe = runNpm(['run', 'probe:shipped']);
  const manifestPath = join(root, 'collider-manifest.json');
  if (!existsSync(manifestPath)) {
    record('probe:shipped', false,
      `exit ${probe.code}; exported world manifest collider-manifest.json was not written — live probe did not run against a world (${probe.error || 'export or probe failed'})`);
  } else {
    let entries = 0;
    let name = '';
    let parseError = '';
    try {
      const m = JSON.parse(readFileSync(manifestPath, 'utf8'));
      entries = Array.isArray(m.entries) ? m.entries.length : 0;
      name = m.name || 'unnamed';
    } catch (e) { parseError = e.message; }
    if (parseError) {
      record('probe:shipped', false, `exported manifest unreadable: ${parseError}`);
    } else if (entries === 0) {
      record('probe:shipped', false,
        `exported world manifest "${name}" has 0 entries — refusing to treat an empty export as a live world probe`);
    } else if (probe.code !== 0) {
      record('probe:shipped', false,
        `live probe failed (exit ${probe.code}) against exported manifest "${name}" (${entries} entries)`);
    } else {
      record('probe:shipped', true,
        `live probe passed against exported world manifest "${name}" (${entries} entries)`);
    }
  }
}

const LAW = { draws: 150, tris: 350_000 };
const censusJson = join(root, 'perf-census-ship.json');
if (existsSync(censusJson)) unlinkSync(censusJson);

function waiver() {
  const paths = [join(root, 'PERF-WAIVER.md'), join(root, 'tools/PERF-WAIVER.md')];
  for (const p of paths) {
    if (!existsSync(p)) continue;
    const text = readFileSync(p, 'utf8').trim();
    if (text) return { where: p, text };
  }
  const readmePath = join(root, 'README.md');
  if (existsSync(readmePath)) {
    const readme = readFileSync(readmePath, 'utf8');
    const m = readme.match(/^## Perf waiver\s*\n([\s\S]*?)(?=\n## |\n# |$)/m);
    if (m && m[1].trim()) return { where: 'README.md ## Perf waiver', text: m[1].trim() };
  }
  return null;
}

function waiverAcceptsBlockedCensus(w, blocker) {
  if (!w) return 'no written waiver (PERF-WAIVER.md, tools/PERF-WAIVER.md, or README "## Perf waiver")';
  const t = w.text;
  if (t.length < 80) return `${w.where} is too short to be an explicit waiver`;
  if (!/\bwaiv/i.test(t)) return `${w.where} does not say it is a waiver`;
  if (!/perf-census|150\s*draws|350[,_ ]?000/i.test(t)) return `${w.where} does not name the perf census or the 150/350k law`;
  if (!/not a pass|does not pass|cannot run|could not run|blocked|unmeasured/i.test(t)) {
    return `${w.where} does not state that the census did not run / this is not a pass`;
  }
  if (blocker && !t.toLowerCase().includes(blocker.toLowerCase().slice(0, 40))) {
    // Blocker text is long; require the waiver to name perf-census as the blocked step.
    if (!/perf-census/i.test(t)) return `${w.where} does not name perf-census as the blocked step`;
  }
  return null;
}

if (!existsSync(join(root, 'tools/perf-census.mjs'))) {
  const why = waiverAcceptsBlockedCensus(waiver(), 'perf-census.mjs missing');
  record('perf-census', !why, why
    ? `tools/perf-census.mjs missing — ${why}`
    : 'tools/perf-census.mjs missing; explicit written waiver accepted (census did not run — not a frame-law pass)');
} else {
  const census = run(process.execPath, ['tools/perf-census.mjs', censusJson]);
  if (census.code !== 0 || !existsSync(censusJson)) {
    const blocker = census.error
      || `perf-census.mjs exit ${census.code}; ${existsSync(censusJson) ? 'json written' : 'no json written'}`;
    const why = waiverAcceptsBlockedCensus(waiver(), blocker);
    record('perf-census', !why, why
      ? `census did not run (${blocker}) — ${why}`
      : `census did not run (${blocker}); explicit written waiver accepted (not a frame-law pass)`);
  } else {
    let data;
    try { data = JSON.parse(readFileSync(censusJson, 'utf8')); }
    catch (e) {
      record('perf-census', false, `census json unreadable: ${e.message}`);
      finish();
    }
    const poses = Array.isArray(data.poses) ? data.poses : [];
    if (!poses.length || poses.some(p => typeof p?.total?.draws !== 'number' || typeof p?.total?.tris !== 'number')) {
      record('perf-census', false, 'census json has no pose totals — not a real census');
    } else {
      const worstD = poses.reduce((a, b) => b.total.draws > a.total.draws ? b : a);
      const worstT = poses.reduce((a, b) => b.total.tris > a.total.tris ? b : a);
      const overDraws = worstD.total.draws > LAW.draws;
      const overTris = worstT.total.tris > LAW.tris;
      const detail = `world-only census (hero/vehicles/GLB houses are not in these numbers; not a whole-frame Chrome proof). worst draws ${worstD.pose} ${worstD.total.draws}/${LAW.draws}, worst tris ${worstT.pose} ${worstT.total.tris}/${LAW.tris}`;
      if (overDraws || overTris) {
        record('perf-census', false, `${detail} — measured breach, not waiveable`);
      } else {
        record('perf-census', true, detail);
      }
    }
  }
}

finish();
