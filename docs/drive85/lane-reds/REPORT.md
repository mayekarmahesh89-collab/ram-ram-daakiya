# Drive85 lane-reds REPORT — base 75b2835 fresh clone
Gate0 UNPASSED; headless != feel/sound. Worst first.

## 1. Canal scooter back=3.12 — diagnosed AND fixed (probe-proven)
Baseline reproduced exactly: drive71CanalReverse 1 FAIL,
scooter back=3.12 depth=0.64 stalled; all 17 other checks PASS.
Root cause chain (probe-scooter.log):
- Nose-in edge (off 3.0, grade -20.5%): front tyre in 0.27m
  water, centre depth 0. Sinkage pushes intakeDepth past
  scooter intake 0.35: sputter ~0.5s, stalled ~1.0s.
- Stall driveScale=0 multiplies S throttle (main.ts
  throttle*ds, harness faithful), so S-brake intent dies
  with the engine. Gravity rolls it to centre (z 5.51->2.39,
  depth 0.64) by ~5s. Front wheelGrip decays 0.87->0.27
  during dwell/slide.
- Light class (scooter/bike/cycle) was excluded from the
  Drive71 revArmed crawl exemption on the assumption
  brake-hold works at the edge. It does not: brake-preserve
  probe variants A (speed-gated S), B (Shift brake while
  stalled), C (brakeDepth) all still slid back=1.43-1.44
  (patch-capped brake vs -20..-28% silt, grip ->0.13/0.23).
Fix: remove light-class exclusion; reverse torque +
hill-hold supplement fight creep through sputter window,
parkHold catches at standstill after stall.
Result: back=0.14 depth=0 state=stalled (no escape, stall
honesty kept), drive71CanalReverse ALL PASS.
Caveat: bike/cycle also gain exemption — neighbours below;
integrator combined run + Ratin Chrome still decide feel.
Residual design note: stall zeroing S-brake intent remains
for any vehicle already rolling >.35 m/s when it stalls;
brake-preserve alone measured insufficient on silt, so
not shipped here.

## 2. Screech rpickup hz .96 -> .93 — fixed
Baseline: drive71SpeedAudio 1 FAIL distinct-pitch
(rpickup .96 == auto .96). .93 sits thar .90 < rpickup
< auto .96. After: drive71SpeedAudio ALL PASS;
tyreScratch, drive78TyreEngineAudio, audio ALL PASS.
Sound itself unverified headless.

## Targeted tests
- baseline-screech.log / after-screech.log
- baseline-canal.log / after-canal.log
- neighbours-canal.log (canal family + gate0-water-brake
  + canalTeach): ALL PASS (7/7, exit 0, 0 FAIL)
- probe-scooter.log + probe-variantA/B/C (diagnosis)
PATCH.diff vs 75b2835, 2 files. No panel/GitHub/label.
