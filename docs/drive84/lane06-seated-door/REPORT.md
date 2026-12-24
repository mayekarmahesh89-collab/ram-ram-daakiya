# Drive84 lane06 — seated/door visual prep: REPORT

2026-12-23 23:40–23:43 GMT. Own dir only; integrator tree
(da179 e85e8da dirty) + quarantined trees untouched. No
panel/GitHub/label/downloads/code patch (drive83 lane06
PATCH 71,518B cab-glass+bus door panel already exists,
apply-checked vs aecf6a8, cabGlass 46/46 — integrate, do
not re-run). Gate0 UNPASSED; headless != feel/FPS/sound.

## Worst first
1. **No seated/door frames — still nothing honest to shoot.**
   No Drive84 bundle (newest drive75 5,944,404B, panel
   Drive70 load-unconfirmed); cab-glass/bus_door_panel
   unintegrated, so any frame now would fake current state.
   Load gate also closed: load1 3.87–6.28, MemAvailable
   403–862MB during lane (gate load1<2, >900MB). Bus door
   panel remains visually UNVERIFIED (seam proud 15mm may
   read as trim; rear stile z3.10 near wheel arch axle
   z2.89) until freeze run below.
2. **bus/ptruck rear-chase hero hidden by geometry**
   (unchanged, by design): seat backs/rear panel, cargo +
   cab rear, no rear window. Shots 05/08 labelled HIDDEN;
   judge side/front/driver only.
3. **Door swing gaps unchanged:** hinge+swing only pickup/
   truck/sedan/lorry; bus/ptruck step climb, thar/rpickup
   cross closed side at doorZ, passenger never swings.
   Shots 04/12/13 frame the gap, captioned NOSWING.
4. **Staging risk named:** harness assumes fleet seeds at
   authored poses (bus -66,-66 / ptruck 42,-38 / thar 50,30
   / rpickup -68,14, heading PI/2, plain-read fleet.ts) and
   E-entry from doorstep; if integrator moves seeds or
   entry gate changes, staging asserts fail exit 3 with
   manifest — update VEH table, never force. Cam transform
   rotation.y=heading (driver -X => world +Z side at PI/2);
   first run eyeball shot 01 confirms side not mirrored.

## Delivered (this dir)
- `PLAN.md` — inputs, prep rationale, harness design.
- `capture-drive84-lane06.mjs` — standalone CDP harness
  (node >=22, no deps): Drive84+walkfix label gate +
  bus_door_panel marker (older labels refused, --force
  cannot override bundle/label), load1<2 + MemAvailable
  >900MB gate, real-entry staging per vehicle group
  (teleport doorstep, E, poll entry->seated, vehicle/
  heroVisible/seatedErr/shadowMapSize>=1024 asserts),
  13 worst-first shots (bus door closeup/side/front/
  passenger boarding/rear-HIDDEN, ptruck side/front/
  rear-HIDDEN, rpickup side/rear, thar side, thar+rpickup
  entry mid-climb NOSWING), per-shot UTC/loadavg/eyeball
  pending/headless-rAF-labelled-not-FPS, manifest.json.
  Exit 0/3/4/5/6/7.
- `EYEBALL.md` — per-shot criteria, allowed claim language,
  BUS_DOOR retune decision table (seam/xPanel/zRear/ySill/
  handle one-line constants), door-swing gap summary.
- `shots/` — empty, awaiting gated run.

## Validation actually run (23:42 GMT)
- `node --check` SYNTAX-OK.
- `--dry-run` no bundle: gates [BUNDLE-MISSING, LOAD-GATE]
  exit 5, no Chrome.
- `--dry-run --bundle drive75/panel-drive75.html`: refused
  busDoorPanel false, Drive84 x0 / Drive75+walkfix x1,
  gates [BUNDLE-NOT-READY, LABEL-NOT-DRIVE84, LOAD-GATE]
  exit 5.
- `--force --bundle drive75...` non-dry: still exit 5.
- NOT run: any Chrome capture (no bundle + load gate),
  tsc/npm (integrator chain), anything in integrator/
  quarantined trees.

## Integrator/tester: run at freeze, load1<2
```
cd ~/workspace/goals/ram-ram-daakiya-feel-pass
node hidden_files/drive84/lane06-seated-door/capture-drive84-lane06.mjs \
  --bundle hidden_files/drive84/integrator/panel-drive84.html \
  --out hidden_files/drive84/lane06-seated-door/shots
```
Then eyeball per EYEBALL.md worst-first; retune BUS_DOOR
if seam reads wrong (reshot 01/02/04); report to Ratin
rear bus/ptruck hero-hidden-by-geometry, no door-opening
claim for bus/ptruck/thar/rpickup.
