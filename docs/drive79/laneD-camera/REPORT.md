# Drive79 laneD — camera/bridge verify of Drive78 lane03

Base f62b966 (drive75/repo). Verified in scratch clone
`hidden_files/drive79/laneD-camera/repo` (clone --shared, PATCH.diff
applied; probe.ts alongside). No panel/GitHub/label. Gate0 UNPASSED;
headless != feel/FPS; Opus NOT run.

## Verdict: PASS — integrate lane03 PATCH as-is

PATCH applies clean to f62b966 (`git apply --check` ok), 4 files:
rebuild/package.json (test chain +drive78Camera once),
src/camera/chase.ts, src/camera/drive78Camera.test.ts (new),
src/main.ts (tryHouse reframe + glide look blend). Scratch commit in
lane03/repo is 852b198, parent f62b966 — matches REPORT claim.

## Independently reproduced (not taken from lane REPORT)

- Base + test file only: **4/8 FAIL**, same numbers as lane REPORT:
  wiggle jump 0.275; haveli stand minHoriz 0.55; east maxY 4.34 /
  jump 0.450; south minHoriz 0.55 / behind@2s −0.54. Straight bridge
  walks (centre/parapet/sedan/auto) already PASS on base — parapets
  were never the bug, as claimed.
- Patched: **8/8 PASS**, identical figures (wiggle jump 0.145;
  haveli stand maxY 2.46/minHoriz 4.08/behind −4.08; east maxY 3.14/
  jump 0.226; south behind −3.66).
- Targeted suite all rc0: chase, views, dialogue (162), speedFeel,
  drive70Camera, drive71Camera, drive72CameraJump, drive70Speed,
  houseEnter (447), main-glue (130). `tsc --noEmit` rc0.
  Full npm test NOT run here either (lane scope) — integrator owes it.

## Root-cause claims checked in code

- `alignTo` inert on foot: true — chase.ts alignActive requires
  `!onFoot`; old tryHouse called alignTo for every door.
  `reframeBehind(heading, chase.baseDist)` → pitch .24 + snapTo
  (clears yaw/pull/deflect/slide hold/drag/align). baseDist is reset
  every frame in main (onFoot → FOOT_CAM_DISTS[footCam] 5.5/4.0/7.5),
  so no stale vehicle distance leaks in. Interior lens still glides
  to the now-stable chase pose — no pop on exit (jump ≤0.226 east/
  west glide, 0.140 stand).
- Slide release hysteresis genuinely reachable: clearAt cap is
  early-out-below only, so `clearBase > 1.6·pad (0.56)` can fire;
  plus 0.5 s dwell + committed-side penalty + on-foot pull-in cap
  7.5 m/s (endpoint clear only; near/inside geometry and in-gaadi
  unchanged) + on-foot arc-engage tangential cap 10 m/s.

## Residual glitches (own probe, patched vs base — none regressed)

Bridge (synthetic occluders as lane test):
- Walk past truck west / run 4.5 / southbound: flips 0, jump
  0.027–0.075, hero framed. Fixed.
- Heading wiggle by truck still arcs (legitimate — ray crosses the
  truck) and mode metric still flips (slow ±51°: 4–6 flips/20–30 s;
  fast f2.2: 14 flips, jump 0.194 vs base 0.303; amp 1.4: jump
  0.172 vs 0.290). Lunge/side-flip gone (signFlips 0 everywhere),
  arc itself remains — matches lane REPORT's honest limit.
- Pacing turnaround past sedan: deflect still swings ~180°
  (maxDefl 3.12), jump 0.264 (base 0.308), signFlips 3. Deliberate
  pacing is the worst remaining bridge-adjacent case.
- Squeeze between truck and parapet (hero 0.1 m from truck):
  flips 2, jump 0.174 (base 0.300). Unrealistic gap, still improved.
- Stop 3 s beside truck then reverse: jump 0.222, same as base —
  pre-existing, not introduced by the hold (playerMoving gate works).

Haveli exit:
- West exit = east (jump 0.226, framed); run-east exit jump 0.260
  (slightly over the lane test's 0.25 stand/walk threshold — glide
  step, hero stays framed); dist 4.0 and 7.5 foot-cams framed,
  behind −3.41/−5.97. East/west lens still passes ~1.1–2.5 m from
  hero during glide — close but framed, no top-down (maxY ≤3.57 at
  door dist).
- No-E walk-out through gap: fine (jump 0.140, framed; turn-from-
  back-wall then walk out: 6 unframed frames during the turn).
- E-enter exact geometry (outZ 42.10 → inZ 40.25): jump 0.140, no
  pop. Interior stand framing is look-past-hero by design; not
  judged here.

## Integration risks / unverified

1. **Main.ts wiring is not pinned by any test.** drive78Camera
   replicates the glide wiring and calls reframeBehind directly;
   grep shows reframeBehind only in chase.ts + main.ts:1251. If the
   integrator drops/conflicts the main.ts hunk, the test still
   passes and the haveli bug returns silently. Recommend integrator
   add a main-glue grep pin for `chase.reframeBehind` in tryHouse
   (and the glide look blend), or at minimum eyeball that hunk.
2. Synthetic occluders ≠ shipped bridge/haveli geometry; real
   parked/traffic placement on the bridge, on-screen framing, FPS
   and feel unverified — Ratin in real Chrome is the gate.
3. Package.json test-chain: lane03 adds one entry; integrator must
   keep it exactly once when merging other lanes' chain edits.
