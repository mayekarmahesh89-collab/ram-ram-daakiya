# Drive78 lane03 — camera: bridge mode-flip + haveli E-exit reframe

Base f62b966 (drive75/repo, untouched). Scratch commit 852b198 in
lane03/repo; PATCH.diff vs f62b966 alongside. Gate0 UNPASSED;
headless != feel; Opus NOT run. No panel/GitHub/purchases/label.

## Worst first — what was actually wrong (probe-measured on base)

1. **Haveli E-exit top-down/crop (Drive76 tester) — root cause found.**
   `tryHouse()` called `chase.alignTo(heading)`, but align is inert on
   foot (`alignActive` requires `!onFoot`). Chase yaw kept the inside
   heading (e.g. facing the back wall = 180° off) and orbited the exit
   for seconds; the interior glide target blends toward that orbiting
   chase pose, dragging the lens to **0.55 m horiz / y4.34, jump
   0.45 m/frame**, hero cropped. Exit-then-east and exit-stand both
   reproduced; a centred exit facing south was already fine, which is
   why it looked intermittent.
2. **Bridge/vehicle glitch is not the parapets** (Drive72 height-aware
   occlusion works: straight bridge walk centre/edge/past sedan/auto
   = 0 mode flips, jump 0.027, hero in frame on base). The flip/lunge
   is beside a parked gaadi: slide arc engaged/released on one
   clearance threshold with no dwell or side commitment, and allowed
   reach stepping at the silhouette lunged pull-in at 16 m/s —
   heading wiggle by a truck on the bridge: **lens jump 0.275 m/frame**
   (radial, two frames), deflect travel 4.5 rad/20 s.
3. Exit glide look target (gy+1.3) put feet below frame bottom
   (NDC y −0.97) while the lens was still ~1.1 m out on exit+turn.

## Fix (chase.ts, main.ts wiring, new test)

- `ChaseCamera.reframeBehind(heading, dist)`: settle yaw/pitch/pull/
  deflect behind the hero for the E step-through teleport;
  `tryHouse` (houses/dakghar/haveli/huts, enter+exit) calls it
  instead of inert `alignTo`. Interior lens still glides — to a
  now-stable target, so no visible pop.
- Slide hysteresis: engage instant (pre-empts collapse snap), release
  only on genuinely clear ray (clearance > 1.6·pad AND reach > 95%)
  or 0.5 s dwell; held arc survives search toggling arc/0 at a
  boundary; committed-side search penalty for the whole hold.
- On-foot pull-in capped 7.5 m/s while endpoint clear (> pad);
  endpoint near/inside geometry and in-gaadi pull-in unchanged
  (sandwich/traffic/reverse gates). On-foot arc-engage tangential
  cap 10 m/s + turn rate.
- Exit glide look aims mid-body while lens close, blending to 1.3.
- Rejected by gates during tuning (kept out): earlier graze trigger
  (broke walk-past-truck + circle-turn), total lens-yaw cap (broke
  traffic-crossing), engage cap in gaadi (reverse-beside-house jump
  0.27→1.00).

## Results (new drive78Camera.test.ts, wired into package.json)

Base: 4/8 FAIL (wiggle jump .275; haveli stand minHoriz 0.55;
east maxY 4.34/jump .450; south minHoriz 0.55/behind −0.54).
Straight bridge walks already passed base — regression guards.
After: 8/8 PASS — bridge flips 0, hero head/feet in frame
(worst NDC 0.44), wiggle jump 0.145, haveli stand maxY 2.46 /
minHoriz 4.08 / behind@2s −4.08, east maxY 3.14 / jump 0.226,
south behind@2s −3.66.
Targeted suite PASS: chase, views, dialogue (162), speedFeel,
drive70Camera, drive71Camera, drive72CameraJump, drive70Speed,
houseEnter (447), main-glue (130). `tsc --noEmit` clean.
Full npm test NOT run (targeted only, per lane scope).

## Unverified / honest limits

- No real-Chrome playtest: bridge feel, actual parked/traffic
  placement on the real bridge, haveli exit framing on screen, FPS
  all unverified. Synthetic occluders mirror main's collider
  heights/shapes but are not the shipped world.
- Test replicates main.ts interior-glide wiring (incl. the new look
  blend) rather than importing main; if wiring drifts, test won't
  catch it. Base-fail run therefore still had the look blend.
- Heading-wiggle deflect still engages/releases over a slow
  ±51° oscillation (mode flips 6/20 s by the |deflect|>.3 metric);
  jump/lunge is fixed, arc itself is legitimate there. Deliberate
  pacing past a sedan (turnaround) still arcs ~180° deflect.
- Reframe on E-enter also settles chase behind hero; interior glide
  unchanged, but entry framing on screen unverified.
