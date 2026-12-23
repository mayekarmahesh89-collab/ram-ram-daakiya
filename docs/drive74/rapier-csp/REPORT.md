# Drive74 — Rapier CSP / bundle-budget proof (greybox lane01 follow-up)

Date: 2026-12-23. No panel edit, no purchases. **Claude Opus 5.5 NOT run.**
Inputs: Drive73 lane01 greybox (`@dimforge/rapier3d-compat@0.21.0`, inline
4.34 MB, zero-fetch proven in Node, CSP flagged unproven) + Drive72 lane13
integrator bundle. This lane: panel constraints from docs/files, exact
size math, WASM instantiation route tested locally + a throwaway probe
ready for a separate panel install. **Panel CSP remains UNPROVEN** — only
installing the probe (or Rapier itself) in the actual panel proves it.

## Verdict first

1. **Budget: Rapier fits either way, split route fits comfortably.**
   Naive compat inline: 10,282,727 B total, 1.19 MiB headroom under the
   project's own 11 MiB budget. Split route (below): ~7.74 MB total,
   3.62 MiB headroom, and ~4.1 MB less JS to parse. Bundle size is NOT a
   reason to reject Rapier.
2. **CSP is the only hard gate, and it is binary.** If the panel's
   `script-src` lacks `'wasm-unsafe-eval'` (and `'unsafe-eval'`), every
   WASM route fails identically — instantiate, compile, streaming, bytes
   from anywhere. No encoding trick bypasses it (proven locally, below).
   If it has the keyword (or no script-src restriction), the split route
   works with zero fetch and no eval.
3. **Do not commit the fleet to Rapier until the 3.1 KB probe
   (`wasm-probe.html`, this folder) has been installed as a throwaway
   panel artifact and read back.** That is a parent/integrator action;
   this lane was barred from panel edits. One screenshot settles it.

## Panel artifact constraints — what is actually known

From `~/docs/artifacts.md`: **no size limit, no CSP, no WASM statement at
all.** Pages/apps are hosted live from the user's Muse environment. So
"11 MiB panel budget" is **not a platform limit** — it is the project's
own hard default in `rebuild/bundle.mjs` (`--budget-mib`, default 11),
set when the bundle was ~10.59 MiB to force deliberate raises. Raising it
is an integrator decision, not a platform negotiation — but load/parse
cost on Ratin's Chrome is real either way, so treat it as a soft law.

Empirically proven panel constraints (from project record, not docs):
- **A CSP exists and bites**: 2026-12-19 the Muse web panel blocked the
  bundle's data-URI GLB fetch while headless `file://` allowed it
  (red-box pickup). Hence zero-fetch guard + in-memory base64 parse.
  The directive list itself has never been captured.
- **`type="module"` refused** in private rendering (Drive45/46);
  classic strict-IIFE script required, bundler enforces it.
- **Inline classic script runs** (the whole game), scripts injected
  before `</body>`, init deferred past DOMContentLoaded (Drive71/72).
- **JSON data blocks + `DecompressionStream('gzip')` run**: Drive62+
  GLBs ship gzip+base64, inflated at runtime; Ratin played Drive70.
  (Drive72 panel file itself contains 0× `WebAssembly`, 0× `eval(`,
  3× `DecompressionStream` — verified by text scan this lane.)
- Unknown: `script-src` contents — specifically `'wasm-unsafe-eval'`,
  `'unsafe-eval'`, `blob:` workers/scripts. The game needs none of
  these today, so nothing in the record answers it.

## Size math (measured this lane, raw bytes unless stated)

Drive72 panel: **5,942,435 B** (sha256 `0811d384…`, matches lane13
report), gzip-9 3,784,962 B. Headroom to 11 MiB (11,534,336 B):
**5,591,901 B (5.33 MiB)**.

Rapier 0.21.0 compat: `rapier.mjs` 4,340,292 B raw / 1,652,862 B
gzip-9; wasm binary 3,082,103 B raw / 1,168,707 B gzip-9 /
1,558,276 B as gzip+base64; JS glue ≈230,820 B (mjs minus base64 wasm).

| Route | Added | Total | Headroom / 11 MiB | JS parse added |
|---|---|---|---|---|
| Naive: whole compat mjs inline | 4,340,292 B | 10,282,727 B (9.81 MiB, 89.1%) | 1,251,609 B (1.19 MiB) | +4.34 MB |
| **Split: glue JS + wasm gzip+b64 in JSON data block** (+~5 KB loader) | **~1,794,096 B** | **~7,736,531 B (7.38 MiB, 67.1%)** | **3,797,805 B (3.62 MiB)** | **+~231 KB** |

Gzip numbers do **not** reduce the raw HTML budget or parse cost; they
only matter if the host compresses transfer (unknown). The split route's
saving is real raw bytes because base64-of-gzip (1.56 MB) replaces
base64-of-raw-wasm (4.11 MB) — exactly the Drive62 GLB trick, and the
payload sits in a non-parsed data block like Drive72's `__GLB_JSON__`.

Split-route implementation notes (integrator, not done here):
- Compat `init()` hardcodes `toByteArray("<base64…>")` (minified, one
  call site, offset ~225,668 in 0.21.0). Two options: (a) bundler
  string-replace that argument with the decoded bytes — fragile,
  must assert exactly-one replacement + pin version/hash; or
  (b) use non-compat `@dimforge/rapier3d`, whose init accepts
  `{module_or_path: bytes}` — cleaner, same wasm, glue size assumed
  similar but **not measured** (package not installed here; no fetch
  done). Prefer (b), verify glue size on install.
- Decode path: data block → `atob` → `DecompressionStream('gzip')` →
  `WebAssembly.instantiate(bytes)` — zero fetch, no eval, no module
  script. Boot cost: inflate 3.08 MB + compile; measure in Chrome,
  keep behind the existing deferred starter/loading card.
- Bundler changes needed: allow the wasm data block, assert breakout
  scan + order (guard < payload < game), keep zero-fetch guard,
  credits for Rapier (Apache-2.0) in footer.

## WASM instantiation route — tested locally (not panel)

`wasm-probe.html` (3.1 KB, classic script, zero fetch): instantiates a
minimal module from bytes, compile+instantiate, and the exact split
route (gzip+b64 → DecompressionStream → instantiate), plus eval /
`new Function` checks and a `securitypolicyviolation` listener that
prints the blocking directive. Run in HeadlessChrome 160 `file://`
with meta-CSP variants (`probe-results.txt`):

- No CSP: all OK.
- `script-src 'unsafe-inline'` (strict): **all WASM routes FAIL**
  `CompileError … 'unsafe-eval' is not an allowed source of script`,
  violations `blocked=wasm-eval`. Encoding/fetch route is irrelevant.
- `script-src 'unsafe-inline' 'wasm-unsafe-eval'`: all WASM OK,
  eval/Function still blocked. This is the keyword to hope for.

Greybox lane already proved Rapier itself init+steps zero-fetch in
Node and as a 4.34 MB inline HTML in a vm; this lane did not re-run
Rapier code. What remains unproven is solely the panel host policy +
real-Chrome compile/boot time at 3 MB wasm scale.

## Exact next step for parent/integrator (browser/panel action)

1. Install `wasm-probe.html` from this folder as a **separate throwaway
   panel artifact** (do not touch the game panel). Read the verdict
   line / screenshot it.
   - `INSTANTIATE OK` → Rapier route cleared; proceed split-route
     integration behind a flag, measure boot in Ratin's Chrome.
   - `INSTANTIATE FAIL` + violation text → panel CSP blocks WASM;
     Rapier is dead in-panel regardless of bundle math; custom core
     v2 (greybox lane01) is the route, porch/wall/airborne stay faked
     or need a non-WASM answer. Capture the exact directive from the
     probe output for the record.
2. Either way, put the result to Ratin/Opus with greybox numbers —
   **Opus 5.5 has NOT run** on Rapier-vs-custom.

Files: `REPORT.md`, `wasm-probe.html`, `probe-results.txt`, `sizes.json`.
