# Drive71 lane07-canal — double grade feedforward + S-brake creep trap

Base: repo HEAD `3063467`, `rebuild/` via `git archive` into scratch only.
Shared repo/panel never edited. Gate0 UNPASSED; headless != feel.
Opus 5.5 NOT run.

## Verdict on Drive69+70 union: over-reverse CONFIRMED (truck/lorry only)

Drive69 truck/lorry vTgt shift `grade*9.81/1.15` (throttle-unscaled) +
Drive70 demand feedforward `min(gradeA,0)*|thr|^1.12` double-counted
gravity. Synthetic constant-grade reverse equilibrium (12 s settle):

| case | target | before | after |
|---|---|---|---|
| truck thr-.5, -10% | -4.6 | **-5.75** | -4.34 (=flat) |
| truck thr-.5, -18% claw ext2.38 | -4.6 | **-6.88** | -4.34 |
| truck thr-1, -10/-18% | -10 | **-10.0 pinned at cap** | -9.72 (=flat) |
| lorry thr-.5, -18% claw | -3.68 | **-5.96** | -3.43 (=flat) |
| lorry thr-1 | -8 | **-8.0 pinned** | -7.73 (=flat) |
| tractor/pickup/scooter | — | correct (single FF) | unchanged class |

Fix: remove Drive69 vTgt shift; Drive70 feedforward becomes sole and
**unscaled** (`+min(gradeA,0)`). Thr-scaled single FF was measured and
rejected: gentle S under-compensates, truck/lorry rolled forward
+5.3/+9.7 km/h on -10/-18%. Unscaled: equilibrium AT vTgt at any
throttle, demand still saturates at `-revA*claw` on steep banks,
gentle canal bog preserved (patch/stall decide, see below).

## Worst remaining escape defect: S-brake creep trap on bank edge

Full S from standstill nose-in: gravity creep +0.3 km/h crossed the
0.05 m/s S-brake gate, flipping R intent into patch-capped service
brake that cannot hold a -25% silt bank. Reverse torque froze
mid-engagement (truck revForce -0.42 for ~12 s) until claw grip built;
lorry crept until intake depth .71 stalled it, then rolled to canal
centre (back 3.3 m, peak +6.8 km/h) before cranking.

Fix (vehicles.ts only):
- `brakingNow`: revArmed heavy vehicles keep R engaged while forward
  creep <.35 m/s. S-stop from speed never arms revArmed (braking feel
  untouched); light class (scooter/bike/cycle) keeps brake-hold at the
  edge — ungated, scooter slid to centre+stall (back 3.1-3.5 m).
- Front hill-hold supplement in geared reverse while vx>0, scaled
  `smooth01(.6,.95,|thr|)`: rear claws, front holds. Without it escape
  was faster but rolled 1.8-2.5 m deeper; ungated hold broke gentle
  bog contract (tractor held at depth .16).

Faithful harness (main.ts wiring, brake dwell, canal x=30), nose-in
full-S reverse-out, before -> after:

| case | esc s | back m |
|---|---|---|
| tractor off2.2/2.6/3.0/3.4 | 15.0/14.7/16.9/11.2 -> 13.8/19.1/13.5/8.5 | .81/.73/.86/.21 -> .07/.05/.02/.01 |
| truck off2.2/2.6/3.0/3.4 | 17.5/18.5/20.9/24.8 -> 17.2/19.1/22.1/18.9 | .97/1.01/1.15/1.27 -> .63/.65/.18/.06 |
| lorry off3.0/3.4 | 16.1/17.7 -> 13.3/8.3 | .87/.73 -> .01/.01 |
| lorry off2.2/2.6 | 18.5/20.3 -> 18.8/20.1 | 2.87/3.32 -> 2.86/3.34 (intake stall-roll remains) |

Unchanged/preserved: centre fwd/rev, cross, nose-out fwd (rollback
1.1-3.2 m still worst forward case), farm entry/reverse-exit/flooded
(truck 7.7, lorry 8.9, tractor 11.6 s), gentle -.3/-.5 bogs deep
(depth .60-.65), scooter centre/edge stalled, ford. Tractor thr-.7
edge now escapes 21.1 s (was bogged at depth 0).

## Tests (scratch)

- NEW `drive71CanalReverse` 17/17 PASS (wired into package.json)
- PASS: drive70CanalBank, drive69Truck, drive68CanalReverse,
  canalTorque, canalTraverse, water-escape, water, stall (73),
  gate0-water-brake (87), truckTorque, drive70TapPedal,
  drive65SuspensionCanal, recovery (79), burnout, truckThrill,
  drive68Truck, dead-code-gate (209 files)
- trace: 3 FAIL (Drive17 yaw cliff, Drive19 shake, Drive19 pull-out)
  **identical values on pristine 3063467**, pre-existing, not this lane

## Patch

`PATCH.diff` (3 files: vehicles.ts, new test, package.json test chain):
`git apply --check` + apply on fresh `git archive 3063467` -> changed
files identical to scratch. Package.json hunk is the usual test-chain
union candidate.

Remaining known: lorry nose-in off2.2/2.6 intake stall-roll to centre
(intake depth .68-.71 at bank edge while centre depth .12 — intake
sampling/stall threshold is next candidate); nose-out forward rollback
+ scooter edge stall (light-class contract); tractor off2.6 esc slower
19.1 s (claw timing vs hold). Headless only; reverse-climb feel,
spray, sound unverified in Chrome.
