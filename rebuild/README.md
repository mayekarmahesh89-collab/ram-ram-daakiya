# Ram Ram Daakiya! — brutal rebuild
Vite + TypeScript + Three.js. Requires Node.js >= 22 (`engines.node` in
package.json; `npm run ship` refuses older Node).

Install from the lockfile with `npm ci`, not `npm i` / `npm install` (those
can drift off package-lock.json). Then `npm run dev`. `npm test` is the
Gate 0 trace plus the rest of the suite (asserts PLAN numbers, tap sweep,
reversal, reverse detent). `npm run build` typechecks, runs Vite, then
`node tools/credits-gate.mjs . --dist dist` so a stale dist footer cannot
ship. `npm run ship` is the full gate: Node >= 22, `npm ci`, test, build,
dist credits, live collider probe, perf census.

The shipped build is Blender-free. GLBs are committed under `public/assets/`
and Vite copies them into `dist/`. Playing, testing, and shipping do not run
Blender. Regenerating or editing those meshes does: Blender 4.0 I/O, or
glTF-Transform 4.5.1.

The 2026-12-19 Gate 0 notes that describe a 15-GLB in-memory bundle
(`ram-ram-gate0-drive*.html`, ~10MB, zero fetch) are a retired single-file
snapshot. They are not the current ship. Current `dist/` is a Vite build of
the committed GLB set (27 models on disk), not 15 inlined GLBs.

Proof drive: `?auto=1` fast-forwards hands-off driving. `window.__state` exposes
speed/position/fps/draws/tris.

Perf census: `node tools/perf-census.mjs` is the Node world-only census the ship gate reads (150 draws / 350k tris). `npm run build` then `node tools/perf-census.mjs --live` serves `dist/` and samples `__state` in headless Chromium at spawn h198, spawn h180, bridge-east, a sarson field, Dakghar with NPCs, and a 3-vehicle cluster, plus `?shadow=0` and `?pr=0.5&gov=0`. It prints draws/tris/vramMB/pixelRatio/fps and pass/fail (1024 hard-PCF, <=130 draws, tris<=300k, <=96MB, pr<=1 at 1080p, MSAA off). fps is SwiftShader, not a GPU result. `?aa=1` opts into MSAA for discrete GPUs (default off; context flag, not hot-swappable). `?shadow=soft` restores PCFSoft + 44 m box + legacy bias. `?gov=0` freezes the quality ladder.

## Status 2026-12-19 ~19:45 Europe/Dublin (Gate0 drive5, driving only)
- Drive4 still un-driven; 3 verifier teams audited steering/longitudinal/
  suspension-camera. Worst: partial lock = fixed latG (82% duty @66,
  truck 92%; fixed rhythm under W spiralled R44.5->66m/3s), cruise
  feathering cliff (18% duty=30km/h, lift-off 0.5m/s2 every gear),
  brakes 0.86g/no progression/Shift pointless/W+Shift surge, kickdown
  dead zone 45-in-5th, free donut drift, reverse tap-creep 0.00m,
  scooter out-accelerated pickup, cycle/scooter wheel spring numerically
  unstable (clamp-slam every frame flat road), body motion too small/
  fast, saved game could override Tacoma spawn, camera dead at parking.
- Fix: yaw cap outside steer multiplication (fixed lock=fixed radius,
  duty 58%@66, fixed-47% R47m@3s), steerDeg 42 (U-dia@8 8.1m), pedal
  tip-in .15 + torque pedal^1.35 + clutch launch (cruise duty 30%=26,
  50%=49km/h), eng .95/gear+.15, brakes pickup 6.2 S ramp .28/Shift
  x1.25 .10 (60-0 S 23.6m/Shift 20.9m), pedal killed while braking,
  kickdown avgPedal-gated (45-in-5th 0.43s, feather hunt 0), gearAccel
  spread + 5th top 70, shift ramps .14/.16 (jerk 30), drift scrub+yaw
  scrub (powered 50->42.3/3s), reverse cap 10 + creep 0.61m/3s,
  scooter/tractor accel down, wheel spring 12Hz zeta.5 4-substep
  (frame jump <=0.7cm), roll ~5.4deg/g + compliance .85 + slower body,
  save key versioned drive5 (fresh Tacoma spawn), hint S brake/reverse
  + clock from vehicleReady, camera parking/reverse engage, FOV 11.
- Proof: trace PASS incl 6 new drive5 assertions; 0-30 2.83s, 0-60
  7.67s, hold-W/binary 2 laps maxOff 2.72m. Bundle goals files/
  ram-ram-gate0-drive5.html (historical single-file snapshot only; the "15 GLBs in-memory, zero fetch" line is stale and is not the current ship).
  Feel NOT verified — Ratin re-drives Gate0. GitHub skipped (local).
## Status 2026-12-19 ~18:30 Europe/Dublin (Gate0 drive4, driving only)
- Real-pickup bundle (17:48) still un-driven; 3 verifier teams audited
  steering/longitudinal/suspension-camera. Worst: pulse steering cliff
  (50% duty R=21m fast-tap vs 41m slow-tap @50), top speed needed 97%
  lock for Rmin curve, lift-off coast 1.27m/s2 (brake pedal), binary-W
  feather gear hunting 17 shifts/12s @30, shift jolt 214m/s3 square
  wave, handbrake-straight 95.6m from 60, rigid 15.3deg canal-bank body
  tilt, camera shrank car 32% at top speed + breaker bob 8.5cm.
- Fix: first-order steer lag tau .09-.14s (duty=lock, pulse R 47-49m at
  100/300/600ms periods), pickup top 72->66 + overdrive 5th (tops
  23/38/52/62/78, cruise 50 = 5th ~3400rpm), grip .99, steerDeg 37,
  yaw cap up (U-turn 11.8m @15), reverse cap 14km/h R5.0m @9, drag/
  engine-brake rebalance + torque taper (coast 60->53.6 @3s, 30%
  throttle launches), kickdown dwell .35s + 1.5s lockout (feather @30
  0 shifts), shaped torque cut/re-engage+overshoot (shift jerk 54),
  brakes up (pickup 60-0 17.1m Shift / 18.0m S, Shift=emergency x1.12),
  handbrake scrub per-vehicle+slip (straight 49.6m), Space+S trail-
  brake drift, corner scrub 1.9, drift latG cap ~1.0g, gradient
  resistance, suspension compliance 70% ground slope + soft-scaled
  load gains, camera pullback/FOV halved + Y smoothing, Ackermann,
  per-wheel spin radius + rear lock, pose interpolation, HUD N.
- Proof: trace PASS incl 11 new drive4 assertions; 0-30 3.13s, 0-60
  7.55s, hold-W/binary 2 laps maxOff 1.93/2.78m @66. Bundle
  goals files/ram-ram-gate0-drive4.html (historical single-file snapshot only; "15 GLBs in-memory" is stale and is not the current ship).
  Feel NOT verified — Ratin re-drives Gate0. GitHub skipped (local).
## Status 2026-12-19 ~16:25 Europe/Dublin (Gate0 drive fix 2, driving only)
- 15:56 steering fix audited un-driven by 2 verifier teams + sims; worst:
  authored yaw = 1.34g full-lock/instant response, drift counter-steer
  yawed -63deg/s (fishtail), pulse steering dead (150ms taps @50 held
  R=116m vs road R44.5), suspension load-transfer double-count (tyres
  +-8-13cm float/sink), sports-car accel, W+S coasted, no touch drift.
- Fix: grip-capped kinematic yaw + inertia lag + village yaw caps +
  progressive steer, corner scrub + friction-circle braking, drift
  counter-steer balances (factor .10) + release recovery window
  (fishtail -54 -> -15deg/s), realistic tops/accel/brakes (pickup top
  72, 0-60 9.1s, 60-0 21.8m), gearbox torque curve/kickdown/shallower
  shift cut, per-axle suspension sampling at GLB axles + fast wheel
  spring (breaker patch error -2..+3cm), signed latG roll, wheel YXZ
  (steer wobble), canal heightAt matches visual bank, S overrides W,
  Space+S full brake, touch drift button, closer camera.
- Proof: trace PASS incl hold-W 2 laps all vehicles (pickup maxOff
  3.27m, binary keyboard 1.82m), pulse-steer R69m @50, drift balance/
  release, latG cap 0.95g. Bundle files/ram-ram-gate0-drive2.html.
  Feel NOT verified — Ratin re-drives Gate0. GitHub skipped (local).
## Status 2026-12-19 ~15:45 Europe/Dublin (Gate0 FAILED, steering fix)
- Ratin drove hour-15 bundle in real Chrome: 1/100. Steering could not
  take normal curves (full lock ran wide), speed unrealistic, drift/
  brake/accel not real; wants gear-change feel + per-tyre suspension.
  Root cause: LOOP 70x48 (Rmin 32.9m) vs pickup 98km/h full-lock
  R=104m, 0-60 4.85s; 75ms binary steer; handbrake slip with no yaw.
- Fix: LOOP 95x65 roadHalf 4.0 (Rmin 44.5m, lap ~505m, world/height.ts
  shared LOOP+heightAt+speed breakers); yaw authority holds Rmin at top
  speed all vehicles; speed-sensitive steer ramp (tap=partial lock);
  real gearbox (per-gear tops/torque, rpm, shift torque-cut/jolt,
  downshift hysteresis, engine braking) synced to audio+HUD gear/rpm;
  single-path braking; drift yaw boost + slip persists counter-steer;
  per-wheel spring-damper suspension (sim/suspension.ts) sampled at
  each tyre, body heave/pitch/roll, brake dive/corner roll, wheel
  travel/spin radius/steer per node.
- Proof: trace 71 PASS incl hold-W no-brake 2 laps on-road every
  vehicle (pickup maxOff 2.19m<4.0 at 82km/h), cruise 50/65, gears/
  rpm-drop/torque-cut, 0-30/0-60, brake 60-0 19.0m no stack, drift
  R 10.0 vs grip 16.6m, breaker per-wheel travel/pitch/settle.
  Bundle ~/workspace/your_files/ram-ram-gate0-steering-fix.html.
  Feel NOT verified — Ratin re-drives Gate0.
## Status 2026-12-19 ~12:44 Europe/Dublin (hour 12)
- Hour 12 (3 teams + verifier PASS, no blockers): shot.sh rewritten —
  CDP/node real-time, waits __state.loaded+heroLoaded + stable draws,
  fails with no PNG on timeout (virtual-time was the GLB race cause);
  camera thump wired to real heightAt(x,z) (road .06/shoulder .03/
  deck .105/bank crest .42, player grounded, teleport guard .15m);
  pickup rear detail merged (+2 draws/pickup: tailgate panel/ribs/
  handle, amber-red-clear lens clusters, bumper step, plate, bed
  ribs, mudflaps, exhaust, tow ball; traffic brake boxes realigned
  to lenses); grass tuft texture + shoulder scrub + 6.1m feathered
  shoulder, field edge/bund feathering, cracks thinner/darker no
  sheen, horizon crowns darker + fog pushed.
  Proof hour12-spawn.png 88 draws/309,559 tris, talk 76/322k,
  canal 60/227k (budgets 150/350k PASS). Gate0 trace/build PASS.
  SwiftShader fps invalid; Gate0 Ratin drive pending; GitHub skipped.
  Worst now: mid-distance grass still flat sheet (tufts don't read
  at range), cracks angular scribbles up close, canal water pale
  flat strip, lollipop horizon row, hero arms thin in two-shot,
  traffic/NPC y=0 sunk .06, shoulder ribbon crosses canal at bridges.
  Next: hero face/kurta/arms, water, large-scale ground zoning.
## Status 2026-12-19 ~11:25 Europe/Dublin (hour 11)
- Hour 11 (3 teams + verifier PASS): hero/NPC arm bulk (bone scale
  x1.16/1.12/1.07, grips unmoved), living elbows, rest-hand strap-hold
  dwell, talk gesture wired via Person.setTalk (speaker 1/listener .35),
  stronger weight shift; canal water lighter green-brown, big flow
  streaks + broad glint lane, dark wet banks, clustered soft reeds,
  horizon empty-arc fill (+59 instanced crowns); camera landing thump
  (inert: main passes target.y=0), reverse swing capped 3.5rad/s,
  wrapPi atan2 fix, counter-steer assist before Rmin cap + slip ramp,
  input clamp. Verifier: talk/canal first shots invalid (GLB load race
  at 1fps SwiftShader + wrong at= coords, not regressions), NaN guard
  in setTalk. Proof hour11-spawn.png 83 draws/303k tris; talk2/canal2
  reshoots with 30s virtual budget. Gate0 trace/build PASS.
  SwiftShader fps invalid; Gate0 Ratin drive pending; GitHub skipped.
  Worst now: talk gesture amplitude + water brightness visually
  unverified until reshoots, capture pipeline doesn't wait for
  __state.loaded, pickup rear flat slab, road cracks light scribbles,
  horizon edges pale discs. Next: shot.sh wait-on-loaded, hero face/
  kurta, pickup rear detail, thump wiring with real height.
## Status 2026-12-19 ~10:35 Europe/Dublin (hour 10)
- Hour 10 (3 teams + verifier): tree LOD by road distance + smaller
  cores/lighter multi-tone crowns with sky gaps (measured -34k tris),
  horizon trees 5-lobe irregular crowns/grove gaps/haze tones, canal
  water green-brown + sun-glint dashes/bump sparkle/reeds, field rows/
  crop strips/bunds + far haystacks/mud huts (merged, +0 draws),
  dialogue two-shot tightened 4.5->3.15m chest-height (pair ~65% frame,
  feet above panel) + speaker nod/lean, listener nod, hero weight shift.
  Verifier blockers fixed: far huts 1.7-2.2x mansion scale -> 0.85-1.05x
  darker mud/thatch; water too dark -> map base lightened.
  Proof hour10-*.png: spawn 83 draws/296k tris (was 329k), talk 48/202k,
  canal reshoot captured pre-GLB box pickup (virtual-time, not a bug).
  Gate0 trace/build PASS. SwiftShader fps invalid; Gate0 Ratin drive
  pending; GitHub skipped (no approval while asleep).
  Worst now: water still dark flat band in stills (glints minify away),
  reeds spiky, horizon discs at frame edges/empty arcs, hero stiff thin
  arms exposed by closer two-shot (needs bone access in assets.ts),
  flat fields. Next: hero arm gesture/bones, water close-range proof,
  horizon arc fill.
## Status 2026-12-19 ~09:40 Europe/Dublin (hour 9)
- Hour 9 (3 teams + verifier, PASS no blockers): concrete canal bridges
  (parapets/caps/wing walls, asphalt deck continuous, markings across;
  root cause was dirt-map UV smear), animated streaked canal water +
  wet banks, grass blade detail, leaf cards rewritten (small sprigs,
  30/cluster, desaturated multi-tone, -4.5k tris), ?auto=1 pure-pursuit
  road-following proof drive (curvature-capped 24-37kmh, traffic follow,
  stuck reverse recovery; replica 5.85 laps max 1.99m off centreline),
  ?talk=1 dialogue two-shot proof (save-safe), __state.loaded.
  Box vehicles in hour8-canal = pre-GLB-load fallback captured early.
  Proof hour9-*.png: spawn 83 draws/329k tris, talk 70/339k (two-shot
  works, framing wide, hero stiff/thin arms), auto on-road 35kmh,
  canal bridge concrete. Gate0 trace/tsc/build PASS. SwiftShader fps
  invalid; Gate0 Ratin drive pending; GitHub skipped (no approval).
  Worst now: horizon lollipop tree line (in testLoop, untouched),
  water still flat teal stripe in stills, character two-shot quality,
  flat fields/empty horizon, tri headroom thin (~11k at talk).
## Status 2026-12-19 ~08:30 Europe/Dublin (hour 8; hour 7 was audit-only)
- Hour 8 (3 teams + verifier): canal E-W across interior (z=3sin(pi x/70),
  bridges+parapets at road crossings x=+-70, bank colliders, reeds, +2 draws),
  road cracks darkened (root cause: linear vertex colour brighter than sRGB
  asphalt), trees denser/lighter leaf shell (13->17 cards/cluster, +~9k tris),
  dialogue authored side two-shot camera (blend in/out, side latched),
  NPC separation, ?at=x,z,heading proof-shot placement.
  Verifier blocker fixed: 5 tree trunks stood in canal (2 mid-water) ->
  canal exclusion in placement; separation overshoot + dialogue reopen snap fixed.
  Proof hour8-spawn.png 81 draws/329k tris, hour8-canal.png canal+bridge,
  Gate0 trace PASS, build PASS. SwiftShader fps invalid; Gate0 Ratin pending.
  Worst now: bridge deck/parapets read as striped planks, water flat teal,
  leaf cards fern-blob near, flat grass, auto-drive proof ends stuck on a tree,
  horizon trees lollipop silhouettes, dialogue two-shot not yet visually proofed.
## Status 2026-12-19 ~06:30 Europe/Dublin (hour 6 of 24h push)
- Hour 6 (4 teams + verifier): dialogue (T on foot, nameplate panel,
  Haryanvi lines per cast member, repeat/parcel/shor variants), NPC stroll
  (walk-clip cast only) + look-around, procedural breathing/weight-shift/
  arm-sway/head-look on rigged cast, clearcoat paint + real auto glass,
  darker leaf-card tree shell, road cracks/tar seams/faded paint/dust
  spill, village props (haystacks/charpais/handpumps/dung stacks/crates/
  sacks, 1 merged draw, colliders). Verifier blockers fixed: NPC spin
  feedback loop, idle-glide stroll, touch dialogue bypass, delivery
  firing mid-dialogue, sprint-dodge, dung-stack wall. Screenshot
  regression fixed: dashes restored, crack sheen killed, trees lightened.
  Proof hour6b-spawn.png: 79 draws / 320k tris (budgets PASS), Gate0
  trace PASS, build PASS. SwiftShader fps invalid, Gate0 Ratin pending.
  Worst now: trees still dark/sparse near, cracks read light, single
  ellipse loop/no canal, dialogue not side two-shot, NPC no separation.
## Status 2026-12-19 ~05:30 Europe/Dublin (hour 5 of 24h push)
- Hour 5 (3 teams + verifier): smooth-shaded multi-lobe drooping tree
  canopies (root cause: non-indexed icosahedron flat normals), horizon
  mountain-blobs replaced by ~175 instanced tree silhouettes with sky gaps
  + haze rows, ground wear decals (dry patches, shoulder dirt, trampled
  village earth), camera obstacle pull-in, three-circle vehicle footprint
  collision inside the fixed 60 Hz step. Verifier blockers fixed: disjoint
  footprint sides, collision outside fixed step (tunnelling/pop), bump
  ordering + per-pair scrub, pull-in ignoring touched obstacle.
  Proof hour5-spawn.png: 76 draws / 296k tris (budgets PASS), Gate0 trace
  PASS, build PASS. SwiftShader fps invalid, Gate0 Ratin real-Chrome pending.
  Worst now: near trees still blobby (leaf cards not reading), road too
  pristine, NPCs stiff/tiny, single ellipse loop/no canal, no dialogue.
## Status 2026-12-19 ~04:15 Europe/Dublin (hour 4 of 24h push)
- Hour 4 (3 teams + verifier): traffic brake lights + driver silhouettes
  (+2 draws/vehicle), hijack respawn 8s far from player, blue-warm sky/fog,
  horizon tree line (+1 draw), feathered asphalt patches, compact HUD
  (<=18vh). Verifier fixes: traffic brakes earlier/lateral-aware/6.5m/s2 +
  traffic-vs-traffic braking, camera aligns on enter, NPCs walk home,
  save now keeps rupees/mission/carrying. Proof hour4-spawn.png: 75 draws /
  298k tris (budgets PASS), Gate0 trace PASS, build PASS. SwiftShader fps
  invalid, Gate0 Ratin real-Chrome pending.
  Worst now: horizon blobs read as green mounds, faceted trees, flat grass,
  point-vs-circle collisions, camera no pull-in, single ellipse loop/no canal.
## Status 2026-12-19 ~03:20 Europe/Dublin (hour 3 of 24h push)
- Hour 3 (5 teams + verifier): late-afternoon sun/gradient sky/warm haze,
  dry-olive vertex-blended ground, feathered fields + merged bund ridges,
  volumetric multi-tone trees (still 4 draws), real paint (maroon pickup,
  debug __merge leak removed), touch controls (coarse-pointer only),
  Dakghar parcel delivery loop (marker, ₹50, cast snapshot, stop to deliver).
  Verifier worst fixes: corrupt-save brick, shove only on foot + cooldown,
  scold expiry, exit-speed gate, tap only on cycle. Proof hour3-spawn.png:
  67 draws / 287k tris (budgets 150/350k PASS), Gate0 trace PASS, build PASS.
  SwiftShader fps ~0-1 (invalid), real-Chrome FPS/feel + Gate0 Ratin pending.
  Worst now: washed beige horizon, rectangular asphalt patch slabs, HUD big,
  hijack race/traffic depletion, no traffic drivers/brake lights, main.ts >300 lines.
## Status 2026-12-19 ~02:20 Europe/Dublin (hour 2 of 24h push)
- Hour 2: NPC prim-merge (46/39/34/49/44/3 prims -> 1 each): spawn draws
  262 -> 65 (budget 150 PASS), 199k tris. 88 instanced neem/peepal/kikar
  trees (4 draws, colliders, sway) replace lollipops. Procedural per-vehicle
  audio wired (H horn, M mute, unheard). Save/load, off-road drag, world
  bounds, F-teleport fix, traffic spawn no longer rear-ends player.
  Proof: hidden_files/brutal-rebuild/phase2d-spawn.png (SwiftShader 1fps,
  real-Chrome FPS/feel still unverified, Gate 0 pending Ratin).
- Phase 0: authored-yaw steering, single 75 ms ramp all vehicles, auto camera
  with heading-rate feedforward + reverse hysteresis. Gate trace PASS.
  PENDING: Ratin drives in real Chrome (Gate 0 hard gate, he is asleep).
  Plan contradiction resolved for Rmin: pickup 35 deg/s @10 km/h implies
  R=4.55 m vs plan Rmin 5.0 m; effective 31.7 deg/s is within +-10% of 35.
- Phase 1: tap-W pedal (hold 18, 2.5-3 Hz ~30-32, >4 Hz plateau+wobble,
  mashing loses), spline traffic left-lane tangent heading + braking,
  on-foot hijack (<15 km/h, driver flees, old vehicle stays parked),
  shove nearest+facing, NPC dodge/stagger/scold, Shor.
- Phase 2 started: procedural asphalt/dirt/grass/field PBR maps, ribbon road
  with edge lines + dashes, Neutral tone mapping, snapped shadow frustum,
  salvage GLBs (vehicles/hero/NPC cast/houses/shop, see CREDITS.md).
- Worst now: trees still lollipop blobs, field patches hard-edged rectangles,
  ~260 draws at spawn incl. shadow pass (budget 150 — merge cast prims next),
  no audio/touch/save yet, real-Chrome FPS/feel unverified (SwiftShader only).
