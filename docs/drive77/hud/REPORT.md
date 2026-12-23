# Drive77 HUD occlusion lane — REPORT

Base f62b966 (drive75/repo, untouched, verified clean). Scratch:
drive77/hud/repo. PATCH.diff (4 files) applies clean vs f62b966
(`git apply --check`). No panel, no GitHub. Gate0 UNPASSED.
Plan: PLAN.md (written before execution).

## Root cause
#hud cap 330px = 41% of an 800px frame, and the 200-char controls
hint never hid (opacity floor .85; AUTO screenshots pinned .92),
wrapping 4-6 lines. Worst state measured 330x246.

## Change (compact default, U expands to legacy full HUD)
- hud.ts: HudState.expanded; compact = micro Izzat/Shor bars,
  rupees on gauges row, no rank/streak/rpm-number/cam-chip,
  short ESC/brake warnings (full verbs in expanded), build label
  own tiny line (never ellipsized), hint/msg/objective clamped.
- index.html: HUD cap 330->248px (all hudScale lanes updated),
  speed 26->20px, compact clamp/micro/top-row CSS, credits
  summary "Credits & licences · CC BY/CC0 ▸" 336x40 -> 162x34
  (full TASL+MIT body unchanged, credits-gate PASS).
- main.ts: KeyU toggle (say() teaches), compact hint only in
  11s teaching window per context (expanded/DEBUG legacy),
  prompt max-width min(92vw,560px).
- hud.test.ts: 248px lane pins, credits pill pins, Drive77 block.

## Measured geometry (harness.mjs: real index CSS + real hudHtml,
## scene placeholder, headless Chromium — geometry only, NOT feel)
Worst = driving+carrying+timer+brake+hint+msg; steady = no hint/msg.
- 800x600 worst:  330x246 (41.3%W x 41.0%H, area 16.9%)
               -> 248x190 (31.0%W x 31.7%H, area 9.8%)
- 800x600 steady: 330x155 (41.3% x 25.8%, 10.7%)
               -> 248x111 (31.0% x 18.5%, 5.7%)
- 1280x720 worst: 330x246 (25.8% x 34.2%) -> 248x190 (19.4% x 26.4%)
- 500x844 worst:  330x215 (66.0%W) -> 248x182 (49.6%W)
- Credits 336x40 -> 162x34. Prompt/credits overlap at 800x600:
  true -> false. HUD/minimap, HUD/prompt: false everywhere.
- Expanded worst 248x279 (legacy content, narrower box; opt-in).
Shots: shots/{before,after,expanded}-{worst,steady}-*.png (+html).

## Tests
- hud.test PASS (190 + Drive77 block), speedFeel, brakeFadeGears,
  drive69Speed, drive71SpeedAudio, settings, dom, promptPriority,
  minimap PASS. tsc --noEmit rc0. credits-gate PASS.
- Full npm test: see npm-test.log (result appended below).

## Residuals / integrator notes
- Worst-case transient still 190px tall while hint+msg+brake all
  live; steady state (the screenshot norm after 11s) is 111px.
- Compact drops cam chip + rank/streak (diary J still shows rank/
  streak; U restores all). Hint text truncates at 2 lines in
  compact during its 11s window — full text in expanded.
- 500px-wide fine-pointer HUD still 49.6%W (248 cap); coarse lane
  formula unchanged, minimap clearance preserved by lane math.
- Integrator: re-shoot in real bundle; label bump is integrator's.
- Full npm test rc0 (190s, npm-test.log).
