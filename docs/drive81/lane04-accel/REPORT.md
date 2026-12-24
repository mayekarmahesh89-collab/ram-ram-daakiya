# Drive81 lane04 — accel/torque/gear1 combined verify (A+M+L+I)

Gate0 UNPASSED until Ratin drives in real Chrome; headless != feel/FPS/sound.
Opus/Grok/Gemini NOT run. No purchases/multiplayer/panel/GitHub/label.
Integrator tree untouched (read + `git apply --check` only).

## Base recorded
- Snapshot copied to own scratch `lane04-accel/repo/` from
  `hidden_files/drive79/integrator/repo` at HEAD **48ee6ea**
  ("Drive79 entry continuity pin: bus/ptruck high-cab step <.12";
  tree was still moving during Drive81 — STATE.md said b83eec8+,
  recount saw b37d0df→b83eec8; re-verify HEAD before integrating).
- `rebuild/src/sim/vehicles.ts` sha256
  `38f548f01884dd631e4556b3f29048df64887afa5b4ea4b1fdd78fec6a3b73ef`.
- Fleet is now **13** (bus/ptruck/thar/rpickup joined after the
  Drive79 lanes) — several Drive79 pins predate them (worst flaw 1).
- Probe: `probe.ts` → `probe-combined.txt` (full-W, dt 1/60,
  pucca/kachcha/grass/crop, thr .5, cues). One early drift entry in
  the probe omitted gear selection and is **discarded**; drift
  numbers below are from `drift79.test.ts` (correct protocol).

## Worst first

1. **Combined tree fails its own npm chain in two places:
   `drive79Gear1.test.ts` 4 FAIL + `drive70TapPedal.test.ts`
   3 FAIL** (0–60 anchors truck 9.55/pickup 7.25/sedan 7.13 are
   M-alone/pre-A; combined measured 9.47/7.08/7.20, all outside
   the ±.05 band). bus/ptruck/thar/rpickup have no `before20` anchor
   (joined after f62b966), so `before20[id]` is undefined and the
   0–20 check FAILs on NaN — measured, rc=1, and the test IS in
   `package.json`'s test chain. The combined pin set the recount
   called unproven is in fact red. **PATCH.diff** (this lane,
   apply-checked clean against integrator HEAD 48ee6ea, targeted
   test then ALL PASS) adds the four measured combined 0–20
   values (bus 3.93 / ptruck 3.30 / thar 1.85 / rpickup 1.90) as
   regression ceilings, explicitly NOT before/after claims, and
   renames the check (truck/lorry/bike 0–20 is *slower* than
   f62b966 within the +.10 rebase — "faster than f62b966" was
   false text), and rebases the three tap-pedal 0–60 anchors to
   combined measured values (explicit accept owed, §rebases 3;
   both tests then ALL PASS in scratch). No physics change: no other clear defect vs
   Ratin's verdict justified one headless (see 2–4; those are
   feel calls for his Chrome drive, not silent retunes).
2. **A's slew ate M's motion gain for the slow starters Ratin
   named.** Combined 0–20 vs f62b966 base / M-alone: lorry
   **3.20** (base 3.17, M 3.08), truck **2.50** (2.42 / 2.35),
   bike 1.82 (1.78 / 1.70), auto 3.53 (3.58 / 3.35), tractor
   4.98 (5.00 / 4.90). Sound/flare half of M survives intact
   (rpmFrac@1s .34–.45 fleet, was .10–.30; truck 1327rpm@.5s was
   832; voice fundamental pickup 49→79Hz, truck 42→66Hz), and
   0–40/0–60 are faster than base — but if Ratin still feels
   "1st gear slow", this is why: gear-1 *duration* is still
   auto **4.30s**, bus 3.22, bike 2.75, sedan 2.67, ptruck 2.70,
   lorry 2.38, truck 2.02, pickup 2.12. Lever if he confirms:
   exempt LAUNCH_BITE portion from slew or raise slew for
   lorry/truck/auto only — needs his verdict first, it re-opens
   the "too drastic" side.
3. **Small truck (lorry) is better but not laneI's numbers, and
   bus/ptruck are slow.** Combined lorry 0–40 6.70 / 0–60
   **11.13** / 0–80 17.27 / top 88 (base 7.08/12.92/–/78;
   I-alone 6.47/10.80/16.8/88; A-alone 0–60 12.67). A+M+I
   compromise kept ~60% of I's gain. New fleet: bus 0–60 17.43,
   0–80 30.55, peak 1.73; ptruck 0–60 14.42, 0–80 25.60 —
   slowest things on the road after tractor/auto/scooter; if
   Ratin drives them expecting truck pace he will call them dead.
   Truck (big) is fine: 0–60 9.47, peak 2.93, cap 62 kept.
4. **w27b/w05 contract still NOT met — fences, not passes.**
   Combined trace (below): w27b pickup steady-R within-10%
   **0.85s** vs v2 ≤0.7s contract (fence ≤0.9; truck 0.70
   passes), w05 tSteady **0.90s** vs ≤0.70 (fence ≤0.92).
   Beta recovery itself is fast (tBeta 0.33/0.32) and catch
   straight-window exists (pickup 0.13s, sedan 0.15, truck
   0.08) — L's endless-circle fix is real; the *radius-settle*
   criterion (#1's ≤0.7s) remains unmet and must be accepted
   explicitly or retuned, not read as green.
5. **Off-road pace: small-wheel/new fleet still crawls in
   grass/crop.** 50s tops grass: auto 33.1 (no 0–40), bus 41.6
   (0–40 27.97s), scooter 44.0, ptruck 47.1, sedan 66.9,
   lorry 61.3 but 0–60 grass 33.02s (5th-gear equilibrium hunt
   A noted persists), pickup 66.9, thar 69.1 (best, as designed).
   Crop: auto 28.6, bus 30.8, scooter 37.7, sedan 47.7.
   Kachcha is healthy fleet-wide (auto 46.6, lorry 75.0,
   bike 80.4, pickup 85.1, thar 88.4). Ratin's "off-road slow"
   is now a grass/crop + bus/auto story, not kachcha.
6. **Shift-cut jerk unchanged by design:** jerkAll truck 36.5,
   bike 23.9, lorry 18.7 m/s³ (falling torque not slew-limited).
   Launch jerk is tamed (below) but every upshift still steps;
   ear/seat check owed in Chrome.

## Combined numbers (full-W pucca; probe-combined.txt)

| id | cap | 0–20 | 0–40 | 0–60 | 0–80 | gear1 end | peak m/s² | jerkLaunch | rpm@.5 / frac@1 | top90 |
|---|---|---|---|---|---|---|---|---|---|---|
| pickup | 168 | 1.75 | 4.02 | 7.08 | 10.95 | 2.12 | 3.73 | 12.0 | 2359 / .39 | 163.6 |
| sedan | 132 | 1.88 | 4.22 | 7.20 | 11.20 | 2.67 | 3.48 | 9.3 | 2746 / .43 | 132.0 |
| bike | 96 | 1.82 | 4.02 | 7.00 | 11.22 | 2.75 | 3.55 | 10.9 | 3703 / .34 | 96.0 |
| thar | 132 | 1.85 | 4.22 | 7.27 | 11.42 | 2.42 | 3.53 | 9.9 | 2168 / .37 | 132.0 |
| rpickup | 128 | 1.90 | 4.35 | 7.57 | 12.02 | 2.48 | 3.41 | 10.4 | 2260 / .38 | 128.0 |
| truck | 62 | 2.50 | 5.45 | 9.47 | – | 2.02 | 2.93 | 9.4 | 1327 / .39 | 62.0 |
| lorry | 88 | 3.20 | 6.70 | 11.13 | 17.27 | 2.38 | 2.17 | 8.1 | 1561 / .36 | 88.0 |
| scooter | 62 | 2.65 | 5.83 | 12.52 | – | CVT | 2.52 | 9.6 | 4117 / .45 | 62.0 |
| auto | 50 | 3.53 | 9.27 | – | – | 4.30 | 1.78 | 8.0 | 2241 / .37 | 50.0 |
| ptruck | 82 | 3.30 | 7.87 | 14.42 | 25.60 | 2.70 | 2.10 | 7.9 | 1422 / .38 | 82.0 |
| bus | 88 | 3.93 | 9.43 | 17.43 | 30.55 | 3.22 | 1.73 | 7.4 | 1316 / .36 | 88.0 |
| tractor | 34 | 4.98 | – | – | – | 2.52 | 1.53 | 7.9 | 1155 / .34 | 34.0 |
| cycle | 32 | – (0–10 3.22) | – | – | – | – | 1.41 | 10.0 | – | 15.8 held-W (tap-W design) |

- "Too drastic" side: peak/jerk vs base — pickup 3.74→3.73
  peak but jerk 14.9→12.0; sedan 3.36→3.48 / 13.5→9.3; bike
  3.58→3.55 / 13.9→10.9; truck 2.94→2.93 / 13.3→9.4. M's bite
  restored peak to ~base, A's slew kept jerk down: shape fix
  survived the merge, raw shove is back. Pickup peak 3.73 <
  3.9 trace pin (headroom 0.17, was M-alone 3.87 — A actually
  *helped* the pin).
- Part throttle meters: thr.5 0–40 sedan 8.77 (full 4.22),
  pickup 9.23, truck 9.85, lorry 12.80; frac@1 thr.5 .23–.29
  vs full .34–.45 (graded flare).
- 80 feels 80 (headless cues only): streak .120 / vignette
  .107 @80, town 30 clean (0/0), FOV gain 13.82 @80,
  accelKick@2 2.30° (was 2.90), a@80 pickup 1.31 / sedan 1.21 /
  lorry 0.77 m/s² still pulling. Feel itself = Ratin.
- L interaction (A pedal re-grade vs L slip tax): counter-hold
  bleed survives combined — pickup 45→40, sedan 44→34, truck
  46→44, auto 44→35, bike 46→39, scooter 46→43, lorry 46→44
  km/h/5s, beta sustained 10.2–14.9; modulation graded
  (pickup beta thr0/.3/.6/1 = 1.5/1.0/9.9/11.2, kmh@1 49);
  loaded pickup bleed 10.2 vs empty 4.5. L's warned-about
  bleed regression did **not** happen.

## Trace-pin rebases needing explicit accept (do not waive silently)

Already in tree, each needs a named accept by integrator/Ratin:
1. **w27b pickup ≤0.9s fence** (measured 0.85) + **w05 ≤0.92s
   fence** (0.90) — v2 ≤0.7s contract NOT met (flaw 4).
2. **M peak caps**: truck peak pin 3.0→3.2 (combined 2.93);
   drive79Accel peak caps are combined measured +margin
   (pickup 3.8 vs 3.73, sedan 3.55 vs 3.48, truck 3.0 vs 2.93,
   auto 1.85, scooter 2.6, tractor 1.6); pickup jerk cap 12.5
   (measured 12.0, base 14.9). Pickup ≤3.9 trace pin itself
   unchanged and passing.
3. **M 0–60 anchors** in drive70TapPedal: truck 9.62→9.55,
   sedan 7.22→7.13, pickup 7.25 untouched — all three FAIL
   combined (9.47/7.20/7.08 vs ±.05 band); PATCH.diff proposes
   9.47/7.20/7.08, accept explicitly.
   Gear1 0–20 +.10 tolerance (flaw 2) + this lane's four new
   ceilings (PATCH.diff).
4. **I anchors**: lorry cap 78→88 (drive69Truck, drive72Speed
   lorry kachcha 72–80/grass 57–65/crop 37–52 bands), pickup
   cap 160→168 (pickup-yaw-lag, pickup-curve-recovery,
   drive72Speed top 148–172, drive69Speed bar 30/168),
   truckThrill 0–60 band (I 9.37; combined 9.47), brakeFade
   threshold .4→.3, trace shift-dip .6→.75 (trace.test.ts:269
   comment still says "stronger V6" — that box was reverted by
   I; stale comment, threshold itself needs accept).
5. **A anchors**: drive68Truck peak band 2.65–3.0 (2.93),
   trace dirt settle 74–86 (84.7), A+M load-margin ~1.0 m/s
   (trace:2787/2870), f130 1.41→1.397, canalTraverse tractor
   entry3 crawl rebase. Lorry gearAccel 2nd 1.88 < 1st 1.90
   (monotonic kept by 0.02 — integrator compromise, johad cap).

## Tests run (own scratch, targeted only — no full npm test)
- `drive79Accel` ALL PASS; `drift79` ALL PASS (17);
  `truckTorque` ALL PASS; `drive72Speed` PASS; `drive69Speed`
  PASS; `burnout` ALL PASS.
- `drive79Gear1` **4 FAIL** + `drive70TapPedal` **3 FAIL**
  pre-patch (flaw 1) → both ALL PASS with
  PATCH.diff applied in scratch; patch `git apply --check`
  clean against integrator HEAD 48ee6ea.
- `trace.test.ts` full: **GATE0 TRACE PASS, 744 PASS, rc=0**
  (`trace-combined.log`) — first recorded combined A+M+L+I
  trace; w27b/w05 fences as above. This does not pass Gate0.
- NOT run: full `npm test`, tsc, bundle, panel, screenshots —
  integrator chain owes those (recount decision 1), now with
  PATCH.diff included or the chain stays red at gear1.

## For Ratin's Chrome drive (feel calls headless cannot make)
Launch shove vs build-up (peak back at base, jerk down);
auto/bus/lorry 1st-gear duration vs new flare sound; lorry
0–60 11.13 "fast/feeling enough?"; bus/ptruck pace; grass/crop
crawl auto/bus; shift-cut step; 80 km/h cue shoulder.
