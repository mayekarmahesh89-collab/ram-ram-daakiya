# Drive82 lane10 — bus/ptruck heavy physics + capsule + CREDITS
Gate0 UNPASSED; headless traces != feel/FPS/sound, Ratin Chrome decides.
Base 1e04a4b (integrator moved to d4b6755 during lane; PATCH apply-check
OK vs d4b6755). Scratch commit 2adbf8b. No panel/GitHub/label.
Probe: probe.mjs (before/after below). PLAN.md in lane dir.

## Worst first
1. **Capsule corner clip worsens .32->.51m (tradeoff, named).** Shrink
   kills invisible nose/tail wall (bus +.29->+.01m/end, ptruck +.26->.00)
   but round ends mean body corner can visually overlap a house corner
   .51m diagonally before contact (was .32). Side scallop improves
   .084->.070m, width exact. Fleet-wide pattern, not new. Fix if Ratin
   sees corner kiss-through: corner circles in footprintOffsets (collision
   owner, not this lane). Screenshot corner-kiss at crawl still owed.
2. **PIN REBASE — explicit accept owed (not silent): steering-loose
   cruise bus 50->44, ptruck 50->48** (= tarmac curve-tops, as
   steering-margin already had). Grip cut made R44.5@50 on kachcha
   honestly brake-for-curve: bus fullR 47.2 need NaN, ptruck need .97
   (baseline at 1e04a4b PASS, so this break is mine, caused by the
   intended grip cut). At rebased cruise: bus fullR 40.9 need .84,
   ptruck 42.3 need .87. Accept = laden bus brakes for dirt curves.
3. **Grip cut interacts with lane01 bus-flip** (driftGain untouched
   here: bus .15/ptruck .2 at base; lane05's .28/.30 not in base).
   Integrator: merge lane01+lane10, re-run drift/counter-hold trace on
   combined tree — do not assume either lane's solo numbers survive.
4. **CREDITS paste is 5 text places + GLB restamp, not 1.** Done in
   scratch: CREDITS.md, public/CREDITS.md (sync), tools/credits-gate.mjs
   META, tools/restore-glb-credits.py META, index.html footer.
   PATCH.diff is text-only; integrator MUST run restore-glb-credits.py
   on final public/assets (its designed last step) to restamp
   bus/rpickup embedded copyright — proven in scratch: credits-gate
   PASS 21/21, restore --check 15/15 after restamp. Without restamp
   gate fails 18 ways (by design).
5. Brake param is not pure m/s2 (60-0 already 24.1m bus pre-patch vs
   43m ideal at 3.2) — judge delta, not absolute vs lane11 estimate.

## Applied (lane11 numbers exactly)
bus gripG .76->.62 (rollover .82g: slide before lift), brake 3.2->3.7,
maxKmh 88->84; ptruck gripG .78->.66 (rollover .75g), brake 3.4->3.8,
maxKmh 82 keep. FOOTPRINT bus half 3.6->3.31, ptruck 2.7->2.44.
CREDITS slugs: "Indian State Transport Bus" + "Rusty Old Pickup Truck"
Mint CC0 (ptruck line already correct). radiusFull 32/30 kept (Drive79;
lane11's 40 stale). Accel/gears/steer/susp/drift untouched.

## Traces before -> after
| | bus | ptruck |
|---|---|---|
| 0-40 / 0-60 | 9.43/17.43 -> 9.45/17.50s | 7.87/14.42 -> same |
| 60-0 brake | 24.1m/3.00s -> 21.8m/2.73s | 22.9/2.85 -> 20.8m/2.62s |
| R44.5 curve-top need/fullR/lat | @44 .60/31.3/.49g -> .63/32.9/.46g (grip .62) | @48 .58/30.6/.59g -> .61/32.8/.55g (grip .66) |
| full-lock R@10 | 10.53 -> 10.42m | 7.61 -> 7.53m |
| capsule len vs body | 9.70 vs 9.11 -> 9.12 | 7.84 vs 7.32 -> 7.32 |
Heavy feel preserved: bus still slowest accel/brake in fleet class,
curve-top lat now .46/.62 of grip (brake above ~55 for R44.5 = intent).

## Tests (targeted, scratch)
steering-margin PASS, drive79Bus PASS, brakeFadeGears PASS,
drift79 PASS (base driftGain), steering-loose PASS after rebase #2
(baseline PASS, mid-patch FAIL 2 named above), credits-gate PASS,
restore --check PASS. Full npm test NOT run (integrator chain).
Files: vehicles.ts, main.ts (FOOTPRINT), steering-loose.test.ts,
CREDITS.md, public/CREDITS.md, credits-gate.mjs,
restore-glb-credits.py, index.html (+2 GLB restamps in scratch commit,
excluded from PATCH.diff — see worst #4).
