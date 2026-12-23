# Drive77 HUD occlusion — PLAN (plan-first, then execute in scratch)

Base: f62b966 (hidden_files/drive75/repo), label Drive75+walkfix.
Scratch: hidden_files/drive77/hud/repo (copy, node_modules symlinked).
No panel, no GitHub. Gate0 UNPASSED; headless geometry != feel.

## Diagnosis (why ~40% of frame, top-left, every screenshot)
1. #hud max-width min(84vw,330px): at 800px panel width = 41% of frame.
2. Controls hint NEVER hides: main.ts hintOp floor .85 forever
   (DEBUG/AUTO pinned .92 — screenshots are AUTO), and the hint string
   is 200+ chars -> wraps 4-6 lines inside the 330px box. Biggest block.
3. Stack: top row (26px speed) + objective (wraps, rank/streak/brake
   meta) + full Izzat/Shor gauge row + hint + msg = ~170-220px tall.
4. Credits summary bottom-right is a ~363x40px pill in every frame.
5. Prompt max-width:92vw can reach the credits pill on narrow windows.

## Fix design — compact by default, expandable, nothing deleted
- hud.ts: HudState.expanded?: boolean. Absent/false = COMPACT (new
  default); true = legacy full markup byte-for-byte where practical.
  Compact keeps: mode+chip, build label (tiny, version proof stays),
  gear digit + rpm bar (no rpm number), speed+speedbar, objective
  arrow/target/dist/timer, rupees, brake/ESC/shor-refusal warnings,
  Izzat/Shor as micro bars. Drops from compact only: rank, streak,
  rpm number, full-size gauges. Hint/msg clamped to 2 lines (CSS).
- main.ts: KeyU toggles expanded (U free; not a remappable action, so
  canonicalCode passes it through). Compact hint shows only while
  hintAge<11s (context-change teaching window; AUTO/DEBUG no longer
  pin it forever in compact — expanded restores permanent hint).
  Prompt max-width min(92vw,560px) so it cannot reach credits.
- index.html CSS: #hud max-width min(84vw,248px), padding 4/8/5,
  speed 20px, micro-gauge bars 30px, hint/msg line-clamp 2 in compact.
  Update every lane formula that hardcodes 330px (coarse/fine/short)
  to 248px so hudScale lanes stay exact; minimap lanes unchanged.
  Credits summary shortened to "Credits & licences · CC BY/CC0"
  (full TASL+MIT stays in the details body; credits-gate checks body).
- Tests: hud.test.ts — update 330px lane pins to 248, add compact
  pins (no rank/streak/rpm-number, micro gauges present, warnings
  kept, expanded restores legacy, hint clamp CSS, credits summary
  short + body TASL intact, prompt cap in main.ts). Run hud.test,
  settings/dom/promptPriority, credits-gate, tsc. Full npm test if
  time (lane scope: HUD only; report honestly what ran).
- Screenshots: geometry harness (real index.html CSS + real hudHtml()
  output over a scene-gradient placeholder, headless Chromium):
  before/after at 1280x720, 800x600, 390x844; measure #hud/#credits/
  #prompt bounding boxes + % of frame in-page, worst state (driving,
  hint+msg+warnings live). Labelled geometry proof, NOT in-game feel;
  integrator re-shoots in the real bundle.

## Targets
- Compact HUD <=248px wide, <=~96px tall with hint+msg, <=~68px steady.
- 800x600: <=31% width, <=16% height worst / <=11% steady (was ~41%x~30%).
- Credits pill <=~210px wide; prompt/credits/HUD pairwise non-overlap
  at 1280/800/390 in harness measurements.
