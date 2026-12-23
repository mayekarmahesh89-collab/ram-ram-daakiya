# Drive70 lane08-camera — flips/snaps near vehicles, GTA auto chase

Base: `drive35/integrator/repo` HEAD `efeb533`, `rebuild/` via
`git archive` into scratch only. Shared repo/panel never edited.
No purchases/push/multiplayer. Gate0 UNPASSED; headless ≠ feel.
**Opus 5.5 NOT run.**

Read first: drive69/lane08-camera (incomplete: slide-around +
entry/drag/cycle gates + jump-lens in scratch, no REPORT/PATCH;
its HUD-compact part deliberately NOT ported — separate concern,
still only in drive69 scratch) and drive68 lane12 REPORT
(foot-cam/rigid-eye, already in base).

## Approach-angle sweep (probe.mjs, 27 scenarios, 60 Hz)

Turn-in-place beside/behind truck, beside house, house corner,
rotated truck (both dirs, 0.5 + 1.5 rad/s, 20 s = 2 rotations),
walk past truck/house, alley turn, slow-drive turn, reverse
beside house. Metrics: min horiz lens dist, max lens y,
max one-frame lens jump, % frames collapsed <1 m.

Baseline efeb533 worst: beside truck 57% collapsed, minD 0.21 m,
y 4.90 top-down; house corner jump 1.14 m; walk past truck
**4.98 m one-frame snap** overhead at the inflated-footprint
boundary, collapsed for seconds after; slow-drive turn jump
1.63 m; reverse beside house jump 2.11 m.

Drive69 slide-around alone fixed 0.5 rad/s turns but not
walk-past (4.98 m), house corner (2.66 m), or 1.5 rad/s turns
(jumps to 4.40 m, 14–18% collapsed).

## Root causes + fixes (4 files, PATCH.diff 560 lines)

1. **Slide-around** (Drive69, ported): on foot / <2.5 m/s, when
   the straight ray collapses, search yaw offsets for the
   smallest arc restoring ≥92% reach, side hysteresis, lens yaw
   smoothed in continuous space (arcs around bodywork, never
   flips through it), pull-in still runs along the deflected
   ray. Speed-gated so driving steering is never fought.
2. **Graze trigger + endpoint-clear pull-in** (new): allowed
   reach is discontinuous at the inflated-box boundary
   (pad-graze full distance inside, entry ≈0 one frame past
   the front edge = walk-past snap). Now: segment clearance to
   real geometry (continuous) triggers the slide *before* the
   boundary, clearing arcs must clear ≥0.8·pad, and inflated
   entry no longer collapses the lens when the ray misses real
   geometry and the lens endpoint itself clears the pad (real
   crossing still pulls to realEnter−pad; endpoint hugging
   still pulls to inflated entry). Boxes + circles.
3. **Unwind path** (new): representation choice samples
   clearance, not allowed reach (endpoint-clear grazes report
   full reach through bodywork); crossing path penalised +4;
   candidate representations centred on current lens yaw —
   raw k∈[−1,1] lost the long-way-round option on the second
   sustained rotation at a house corner (3.20 m jump returned).
4. **View only on player ask** (Drive69 gates, ported):
   `rigidViewActive` — hood/driver/top never own the lens
   during entry/exit/dialogue (was bonnet-eye cut mid door-swing
   with hero filling lens; top-view watched step-down from
   26 m); V/C ignored during entry; drag ignored when chase
   doesn't own the lens (was silent dragYaw wind-up springing
   back on return to chase).
5. Jump lens partial follow (Drive69): rise 0.217 of 0.42 apex
   (was 0.347), crouch drop intact 0.320.

## Measured after (same sweep)

All 27 scenarios: **0% collapsed, zero clip frames**, worst
one-frame jump 0.49 m (alley; most ≤0.35), max lens y 3.48
(alley; turns 2.75 = normal framing), minD ≥1.17 m.
Walk-past jump 4.98 → 0.076 m. House corner both dirs/speeds
minD ≥2.53, jump ≤0.29. Open ground lens dead behind
(deflect exactly 0); driving-speed slide gated off.

## Tests

- New `src/camera/drive70Camera.test.ts`: PASS (16 turn cases +
  walk-past, slow-drive, reverse, open-ground, speed gate,
  jump/crouch, view gates, main wiring).
- chase.test, views.test, speedFeel.test, dialogue.test
  (162), main-glue (122): PASS. dead-code-gate PASS (196).
- trace.test: 0 FAIL lines in 100 s but did not finish inside
  timeout on this throttled VM — NOT claimed green. Integrator
  should run it; slide search is the new per-frame cost when
  triggered (≤88 offset samples, clearance early-outs; only
  on foot / <2.5 m/s near geometry).
- PATCH.diff: `patch -p1` on fresh `git archive efeb533` →
  tree identical to scratch; drive70Camera re-run PASS there.
- NOT run: full `npm test`, tsc/build (no node_modules in
  archive, no downloads), any browser/feel check.

## Owed / risks for integrator + Ratin

- Feel is Ratin's call in real Chrome: lens now arcs sideways
  around parked gaadi/houses instead of collapsing overhead —
  arc amount/speed (cap 3 rad/s) may want tuning; viewYaw
  includes deflect so HUD arrow stays camera-relative.
- Endpoint-clear graze: lens can sit past a corner with the
  wall edge in frame (hero visible, endpoint ≥pad clear,
  shake clamp guards) — judge visually near houses.
- Alley (3 m gap) still pulls to 1.17 m / y3.48: no clearing
  arc exists there; pull-in+lift is the honest answer.
- Drive69 HUD-compact closeup lane not ported (hud.ts/index
  untouched) — still in drive69 scratch if wanted.
