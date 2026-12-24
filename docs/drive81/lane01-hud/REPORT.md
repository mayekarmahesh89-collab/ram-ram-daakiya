# Drive81 lane01 HUD occlusion — REPORT (worst first)

Gate0 UNPASSED until Ratin drives real Chrome; headless != feel/FPS/sound.
Base: integrator HEAD `df7a8610f5617ac303b2d928419406397f58cf16` (own
`git archive` scratch, integrator tree untouched). PATCH.diff (326 lines,
3 files: `rebuild/index.html`, `rebuild/src/ui/hud.ts`,
`rebuild/src/ui/hud.test.ts`) apply-checked clean vs recorded base AND
vs integrator HEAD at landing `48ee6eaa9c3a7c65aeddee11c432014555da6b8c`
(integrator moved during lane; no conflict). No panel/GitHub/label bump.
No execution-risk flag fired in this lane.

## Worst remaining (parked, named)

1. **No pixel proof.** Occlusion % below is an analytic bbox model
   (CSS caps + line-height model, `measure.py`), not a rendered frame.
   Tester must re-shoot ranks 3/5/6/10 after integration; subject
   visibility (Tacoma/sedan/horse/hero) is still unproven in pixels.
2. **Hint-on state still big at small windows:** 512x288 hint-on total
   19.23% bbox (was 27.47%). Hint is the new-player teaching surface
   (11s/context, 2-line clamp) — kept deliberately; shrinking it
   further trades discoverability. Prompt/dialogue transient panels
   not counted in any figure.
3. **Expanded HUD (U) restores 330px cap even in small windows**
   (`#hud:has(.hud-expanded)`) — opt-in, but can overlap the minimap
   at <=519px. Parked: needs a small-window expanded lane rule.
4. **Objective name ellipsises** in compact (one line); distance +
   timer always visible in nowrap `.hud-dist`, full name only in
   expanded/diary. Long target names will truncate — accepted trade.
5. Pre-existing failure untouched: `main-glue.test.ts` FAIL
   "W+S -> burnout input" on base (main.ts not modified by this lane).

## What changed

Drive77 compact already existed on base (248px cap, U toggle, hint
fade) — tester frames were Drive75, pre-compact. This lane is round 2:
- HUD cap 248 -> **204px** (`min(56vw,204px)`; coarse/fine/short lanes
  capped 204/k too). Expanded (U) restores 330 via `:has()`.
- Compact objective **one line, name ellipsis**, dist+timer nowrap
  span (narrower HUD no longer wraps taller). Compact speed 17px,
  objective 11.5px, micro gauge bars 24px, micro gauges drop numeric
  (expanded keeps), gauges one nowrap row.
- Minimap 132 -> **108** desktop, 104 -> **92** coarse, 92 -> **76**
  short windows, 104 -> **88** fine-narrow, plus new <=700px fine
  step-down to 88 (76 short rule last, wins). Diary tap target >=76px.
- Credits pill: summary "Credits & licences · CC BY/CC0 ▸" ->
  "Credits · CC BY/CC0 ▸", padding 7/10 -> 4/8, min-height 34 -> 26
  (coarse lanes keep 44px). Full TASL/MIT body untouched,
  credits-gate PASS.
- Discoverability: compact build-label line now permanently carries
  "· U controls · J diary" at zero extra height (hint still full for
  11s per context change, U expands to legacy full HUD).

## Occlusion measured (bbox %, analytic — see parked #1)

Steady state (hint faded), HUD+minimap(bbox)+credits:

| Window | Before (Drive77 base) | After | Delta |
|---|---|---|---|
| 800x600 | 8.75% (HUD 3.77 + mm 3.63 + cr 1.35) | **5.94%** (2.85+2.43+0.67) | -32% |
| 512x288 (tester) | 22.42% (12.28+5.74+4.40) | **15.36%** (9.27+3.92+2.17) | -31% |
| 1280x720 | 4.56% | **3.10%** | -32% |
| 400x700 | 12.65% | **8.79%** | -31% |

Hint-on (first 11s): 800x600 10.30% -> 7.13%; 512x288 27.47% -> 19.23%.
Circle-adjusted minimap totals: 800x600 7.98% -> 5.42%;
512x288 21.19% -> 14.51%. HUD width share at 512: 48% -> 40%.

## Tests (targeted, green)

- `hud.test.ts` PASS (190 checks + drive77 + new drive81 occlusion
  block: caps, ellipsis, dist span, U/J cue, budget <6% @800x600,
  <15.5% @512x288, credits pill/body)
- `minimap.test.ts` PASS (10), `dom.test.ts` PASS (4),
  `settings.test.ts` PASS (25), `tools/credits-gate.mjs` PASS
  (21/21 GLBs, footer TASL+MIT) — all from `rebuild/`.
- Apply-check + hud.test re-run green on fresh archive of base.
- Full `npm test` NOT run (integrator owns; main-glue pre-existing
  FAIL noted above). tsc not run (no node_modules in archive;
  hud.ts change is string-template only).

## Integrator notes

- 3 files, no package.json/main.ts changes; merge owner: whoever
  touches index.html HUD/minimap/credits CSS or hud.ts next.
- After integrating, tester re-shoot is the acceptance evidence —
  especially 512x288-class small window and spawn frame.
