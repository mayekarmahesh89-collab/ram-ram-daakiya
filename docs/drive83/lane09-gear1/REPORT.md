# Drive83 lane09 — gear1/accepts — REPORT (worst first)

Gate0 UNPASSED until Ratin drives in real Chrome; headless != feel/FPS/sound.
Opus/Grok/Gemini NOT run. No panel/GitHub/label, **no tuning applied**
(B-mild only on B1 accept; gearTops lane only on Ratin Chrome confirm).
Base verified: freeze snapshot **aecf6a8** (STATE.md), own scratch
`git archive aecf6a8 rebuild/src`, vehicles.ts sha256 d9320bfc…e1b79.
Integrator tree untouched (plain-read `git show` only; its HEAD had moved
to 6a14a98, vehicles.ts byte-unchanged aecf6a8→HEAD). No execution-risk
flag fired in this lane.

## Worst first
1. **Gear-1 duration stands, slew cannot fix it.** aecf6a8 probe
   (probe-aecf6a8.txt) reproduces drive82 baseline exactly: gear1 auto
   **4.30s**, bus 3.22, sedan 2.67, lorry 2.38, truck 2.02; 0–20 auto
   3.53, bus 3.93; bus 0–60 17.43, ptruck 14.42. Bound proof carries
   (slew/gear specs plain-read identical at aecf6a8: auto slew 7, lorry
   7.5, truck 8.5; auto top24@1.55, bus 18@1.55, sedan 28@3.00):
   slew=99 moves auto gear1 4.30→4.28. Cause = gearing+gearAccel.
   Fix = gated gearTops/gearAccel lane (`GEARTOPS-LANE-SPEC.md`, ready
   to spawn, **not spawned** — Ratin has not confirmed slow in Chrome
   on a current build; 20:47 verdict was an older build).
2. **§A anchors still unaccepted AND lane04 patch not in aecf6a8 — chain
   red today.** Verified in scratch: drive79Gear1 **4 FAIL** (bus/ptruck/
   thar/rpickup `was undefined`), drive70TapPedal **3 FAIL** (truck 9.47
   vs 9.55, pickup 7.08 vs 7.25, sedan 7.20 vs 7.13). Lane04 PATCH +
   B-mild PATCH + variant-A PATCH-alt all `git apply --check` clean vs
   aecf6a8. Integrator cannot go green without A4+A5 accept+apply (or a
   named retune) — DECISION-PACK §A, one line each.
3. **Thar slowed upstream, A5 ceiling stale.** aecf6a8 thar 0–20 **2.00**
   (drive82 base 1.85), gear1 2.62 (2.42), 0–60 7.57 (7.27), peak 3.24
   (3.53) — only class differing from drive82 baseline. A5 thar ceiling
   must be re-measured (2.00) or the slowdown owned/explained before
   accept; do not sign 1.85.
4. **B-mild is tip-in prep, not a fix — recommend reject/park.** Slew +1.0
   lorry/truck/auto: 0–20 −0.01..−0.02, gear1 ~unchanged, jerk headroom
   halves (caps 9.5/11/9.5), truck anchor headroom 0.01s. B2 B-strong and
   B3 variant A rejected (jerk-cap breaks, ≤0.05s gains) — DECISION-PACK §B.
5. **Crawl/shift-jerk unchanged (C2):** grass 50s tops auto 33.1, bus
   41.6, scooter 44.0; crop 28.6/30.8/37.7; lorry grass 0–60 33.02
   equilibrium hunt; shift-cut jerk truck 36.5, bike 23.9, lorry 18.7.
   In gearTops-lane scope if commissioned; Ratin verdict owed.

## Verified numbers (aecf6a8, full-W pucca dt 1/60)
auto gear1 4.30 / 0–20 3.53 / 0–40 9.27 / peak 1.78 / jerkL 8.0;
bus 3.22 / 3.93 / 0–60 17.43 / 1.73 / 7.4; sedan 2.67 / 1.88 / 7.20 /
3.48 / 9.3; lorry 2.38 / 3.20 / 11.13; truck 2.02 / 2.50 / 9.47;
ptruck 2.70 / 3.30 / 14.42; pickup 2.12 / 1.75 / 7.08. Full 13 +
grass/crop in probe-aecf6a8.txt. drive79Accel ALL PASS at aecf6a8
(test-accel-aecf6a8.log); gear1/tapPedal logs alongside. No full
npm test (integrator owes it), no tsc/bundle/screenshots.

## Deliverables (this dir)
PLAN.md, DECISION-PACK.md (§A A1–A7 / B1–B3 / C1–C2, tight, with
recommendations + stale-thar flag), GEARTOPS-LANE-SPEC.md (spawn gate,
probe targets: auto/bus/sedan gear1, bus/ptruck 0–60, grass/crop crawl,
jerk/peak caps, pin-accept list), probe.ts + probe-aecf6a8.txt,
test-*-aecf6a8.log, scratch/ (aecf6a8 src-only, unmodified).

## For parent/Ratin
Ask in order: §A all-accept? (A5 thar 2.00) → B1 apply or park
(rec park) → C1/C2 only after his Chrome drive of current build.
Never present B-mild or headless targets as "gear-1 fixed".
