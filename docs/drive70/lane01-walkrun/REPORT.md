# Drive70 lane01-walkrun — report

Base: repo HEAD `efeb533` (Drive68 integrated) via `git archive`;
shared repo/panel never edited (its working tree had moved on with
Drive69 integration — patch is against the pinned HEAD, verified
`git apply` on a pristine copy, result identical to scratch).
Scratch: `drive70/lane01-walkrun/rebuild` (+ Drive69 probes copied
in). No downloads, no purchases, no push. Opus 5.5 has NOT run.

Read first: Drive68 lane02 report (run flight-warp was dead code,
fixed there — cadence/airborne already repaired, not redone) and
Drive69 lane01 probes (no report/patch existed; probes re-run on
this base for the baseline below).

## Worst remaining defect: feet teleport at every gait switch/stop

FK probe (real `personMesh` + shipped `hero.glb`, main.ts call
order, group translating, 120 Hz; Drive69 probe2/probe4):

- Walk→stop: swing foot jumps **205–240mm in one frame** at the
  Walk→Idle switch, feet then freeze in a split stance ~1.3s and
  snap another ~205–220mm to neutral.
- Walk-start: **210–235mm** one-frame jump in the first 0.7s.
- Run engage/drop: 53–71mm switch jumps; drop stance-slide max
  21.5 m/s (a teleport counted as slide).

Two root causes:

1. **Fade-out-only crossfade** (`assets.ts setAnim`, Drive32 T-pose
   fix): incoming clip takes weight 1 immediately, outgoing decays,
   PropertyMixer normalises — so the pose jumps halfway to the new
   clip on frame 1. At a stop the swing foot is ~0.45m from the idle
   pose, hence the 228mm snap.
2. **Plant re-latch snap** (`heroFootplant.ts`): age-out (1.4s) /
   hip-reach re-latch moved the plant point onto the clip ankle
   while the applied IK correction sat at the 0.22m cap, so the
   target teleported cap→0. The frozen split stance was the plant
   holding the stride point until age-out fired.

## Fix (3 files)

1. `src/world/assets.ts` — symmetric `fadeIn(fade)` + existing
   `fadeOut(fade)` when outgoing total weight ∈ (0.99, 1.01) and
   no other action is mid-fade: total weight stays 1 (no rest-pose
   shortfall), pose blends over the fade. Hazard cases keep the
   Drive32 full-weight path: first clip after load, outgoing
   disabled/finished, rapid A→B→C / re-select mid-fade.
2. `src/world/heroFootplant.ts` — (a) residual offset: a (re-)latch
   keeps the previously applied correction as `ox/oz`, decayed at
   1.4 m/s inside the same correction cap, so the IK target is
   continuous; (b) stopped gather: while |originFwdVel| < 0.08 a
   plant >40mm from the clip ankle migrates toward it at 0.45 m/s
   (shuffle), so feet gather to neutral ~0.5s after stopping
   instead of freezing split until age-out. Never migrates while
   travelling — stance lock untouched at walk/run speed.
3. `src/world/heroFootplant.test.ts` — 7 new checks (already wired
   in `package.json` test chain): age re-latch ≤30mm/frame @60Hz
   and converges; stopped gather ≤30mm/frame, gathers <1s; no
   gather while travelling (lock pinned).

## Measured before → after (same FK harness, 120 Hz)

| scenario | max 1-frame foot jump | other |
|---|---|---|
| STOP (4 idle phases) | 240/218/212/41 → **24/35/31/29mm** | split-stance freeze gone; gather slide p50 0.45 m/s (the shuffle, see caveats) |
| START (4 idle phases) | 235/67/64/210 → **48/48/59/60mm** | residual = natural first-step swing + blend |
| ENGAGE walk→sprint | switch jumps 53–71mm → **none >60mm** outside sprint swing | plantW cadence metric 172→129 in window (blend delays latch counting; steady cadence unchanged) |
| DROP sprint→walk | slide max 21.5 → **2.79 m/s**, slide p90 1.55 → **0.48** | |
| STEADY walk1.6 / run3.6 / sprint5 | cadence 121/181/181, slide p90 0.26/1.13→1.18/0.66 | unchanged within phase noise; Drive68 warp intact |

## Tests

- `heroFootplant` **40 PASS** (was 33), `heroGait` 159 PASS,
  `personAnim` ALL PASS (T-pose/rapid-toggle regression intact),
  `pickup`, `pickupHandIk`, `carryPose`, `carryWiring`,
  `heroActions`, `npcGait`, `stationIdle`, `ui/stepAudio`,
  `main-glue` (122) ALL PASS, exit 0. `tsc --noEmit` exit 0.
- Full `npm test` not run (timebox); targeted set above only.

## Caveats / honest ceiling

- Headless FK ≠ feel. Gate0 unpassed; Ratin must drive real Chrome.
- Gather is a ground slide at 0.45 m/s, not a lifted adjustment
  step — better than freeze+teleport, but a real step-out clip /
  procedural lift would read better. Offset glide after a stale
  re-latch is likewise a ~150ms slide, not a step.
- Crossfade change affects every `personMesh` user (NPC idle-life
  switches now blend instead of half-snapping too — intended, and
  personAnim/stationIdle pass, but NPC feel is unjudged).
- Clip ceiling unchanged: no jog clip (sustained 2.0–2.35 m/s on
  Walk_Loop still slides p90 1.25 m/s, airborne-by-plant 21%),
  run airborne ~54–60% vs human 30–45%, arm-swing/lean are baked.
  Only a retargeted/new jog+run clip closes those; not attempted
  here (no downloads this lane).
- Pickup/carry unchanged this lane (already deep squat + IK per
  Drive68; their tests pass).
