# Lane05 Drive72 — porch / houses / tractor collision: PLAN

Base: integrator rebuild HEAD 4c17247 (read-only for this lane).
Complaint: houses still act as walls for vehicles; tractor rear tyres
reversing onto a porch/veranda should climb naturally.

## 1. Diagnosis (measured from source, not guessed)

Collider geometry (world/buildings.ts HOUSE_COLLIDERS, testLoop.ts):
- house veranda platform: steppable concrete, top y1=0.286, depth 1.92m
- house plinth strip / interior floor: steppable concrete, top 0.286/0.29
- house front porch mass: HARD brick, top 1.56 (trim/stair mass) — a body
  obstacle, correctly a wall; it is not the platform a tyre mounts
- veranda posts: hard r0.06, y 0.286..2.407; walls hard to 2.838
- haveli plinth: steppable mud top 0.34; chaupal chabutra mud 0.32;
  peepal ring brick 0.39; dakghar apron/steps concrete <=0.175

Vehicle law (sim/obstacle.ts obstacleResponse, world/colliders.ts):
- steppable/climbable: free rollover only if non-earth/stone top <=0.20
  (VEHICLE_STEP_OVER_M slab bypass); earth/stone climbs to climbM
  (tractor 0.48); every other material BLOCKS at any height.
  => concrete veranda 0.286 / mud chabutra 0.32 / mud plinth 0.34 are
  house-walls for EVERY vehicle, tractor included. That is the bug:
  a 28.6cm platform edge is judged like a 2.84m wall because the law
  has no square-riser-vs-wheel-radius term. Drive59 deliberately made
  platforms block ("not terrain"); Ratin's Drive72 direction overrides
  that for a tyre that can physically mount the riser.
- Second half: even a rollover verdict would ghost. Suspension ground
  is heightAt (terrain; building pads flatten to ~0) + rockBump lift
  (stone only). A tyre allowed onto the veranda would sink 28.6cm into
  it with zero pitch/roll. Contact law and per-tyre lift must land
  together (same lesson as Drive60 rocks / Drive68 wash slab).
- Suspension.setBumpInput clamps bump to +-0.30m: chabutra 0.32 /
  haveli plinth 0.34 lift would clamp and sink 2-4cm. Raise to 0.45.

## 2. Physics law: square riser vs wheel radius, per leading axle

A bund is a SLOPE (profile in heightAt, climbM law, unchanged). A porch
edge is a SQUARE RISER. Wheel radius R, riser h:
- corner contact travel a = sqrt(2Rh - h^2); centre rises h over a.
- driven axle torque about the corner ~ W*sqrt(2Rh-h^2); cap h at
  0.60R driven / 0.55R pushed (non-driven, shoved by the driven axle),
  absolute cap 0.36m (peepal ring 0.39 stays a wall for everyone).
- leading axle decides entry: reversing = rear axle law, forward =
  front axle law (main passes vehicleAxle by travel direction; default
  in obstacleResponse = driven axle for legacy/classification callers).

Wheel radii (sim/vehicles.ts SPECS) -> step caps (m):
  vehicle  R_front R_rear driven   cap_front cap_rear  veranda .286?
  tractor  .546    .827   rear     .300      .360*     YES both (*abs cap)
  pickup   .364    .364   rear     .200      .218      no (small step .21 rear yes)
  truck    .360    .360   rear     .198      .216      no (small step .21 rear yes)
  lorry    .268    .268   rear     .147      .161      no
  sedan    .310    .310   front    .186      .171      no
  auto     .270    .270   rear     .149      .162      no
  scooter  .230    .230   rear     .127      .138      no
  cycle    .298    .332   rear     .164      .199      no
  bike     .309    .309   rear     .170      .185      no
Only the tractor mounts a house platform; pickup/truck mount a small
21cm step rear-first; everyone keeps the <=0.20 slab bypass. A visible
riser a small tyre cannot mount still blocks — that is a kerb, not an
invisible wall. Wall/posts/porch-mass behind the platform still block
the body, so the tractor stops ON the porch, never in the house.
Veranda depth 1.92m < tractor length: wall stops the tail before the
front tyre reaches the riser in reverse — rear-on/front-off pitch pose
is the natural end state.

Gate (all must hold, fail-safe block otherwise):
cls steppable (not climbable furniture), material concrete|mud|brick
(built platform), y0 <= 0.02 (ground-based; stacked floors y0 .29/.34
excluded), 0.20 < h <= min(stepCapM(axle), climbM).
Scrub (mass/torque): min(2.2, 3*(h/R_axle)^2 * sqrt(2100/massKg)),
speed-aware via existing scrubAtSpeed (crawl+throttle wins, coast pays
bounded dv). Tractor rear veranda scrub 0.32, front 0.74, pickup rear
21cm step 1.00 — graded by h/R and mass, never a dead stop.

## 3. Per-tyre lift (rockBump.ts generalization)

platformLiftAt: exact circle-vs-corner geometry. Signed distance d to
platform footprint (negative inside): lift = h inside; for 0<=d<=a,
lift = h + sqrt(R^2-d^2) - R (0 at first corner contact d=a, h when
patch centre crosses the edge); 0 beyond a. Per tyre with its own R
(tractor front a=0.48m steep, rear a=0.63m gradual). Gate h in
(0.20, 0.36] and h <= vehicle max axle cap, so a blocked vehicle gets
no levitation and decks/aprons <=0.20 (already in heightAt) never
double-lift. wheelBumps = per-wheel max(rock lift, platform lift),
never stacked. main wires platformsNear (registry query r=1.0,
steppable concrete/mud/brick obb/circle) for player + traffic/parked
entityPose, same as rocksNear.

## 4. Files in PATCH.diff
- src/sim/obstacle.ts: profile wheelRF/wheelRR/drivenAxle, stepCapM,
  platform gate + scrub, obstacleResponse axle parameter.
- src/sim/rockBump.ts: PlatformLike, platformLiftAt, wheelBumps.
- src/world/colliders.ts: opts.vehicleAxle pass-through.
- src/main.ts: axle by travel direction (player + body resolve),
  platformsNear + wheelBumps wiring (player + entityPose).
- src/sim/suspension.ts: bump clamp 0.30 -> 0.45.
- src/sim/obstacle.test.ts: platform expectations updated (tractor
  mounts chabutra/plinth rear-first; peepal/walls block everyone).
- drive72Porch.test.ts (scratch, -> src/sim/): new gates (below).
  Integrator: add to package.json test chain (not edited here to avoid
  the one-line test-string conflict across lanes).
- tools/penetration-probe.mjs: comment only — probe stays conservative
  (still models chabutra as vehicle wall; safe direction, no false pass).

## 5. Proof required (drive72Porch.test.ts)
- small step/porch: tractor rear+front veranda rollover+scrub, rear
  chabutra/haveli-plinth rollover, pickup/truck rear 21cm step
  rollover / front block, light gaadi veranda block.
- wall still blocks body: house wall, wall-on-plinth, porch mass 1.56,
  veranda post, front rail block every vehicle incl tractor; registry
  scene veranda+wall: tractor reverses on (scrub, no push) then wall
  contact; beside-platform and door-gap clear (no invisible walls).
- per-tyre lift: profile 0->h over corner travel a, monotonic, rear
  gradual vs front steep, full h inside, blocked vehicle zero lift,
  deck 0.12 zero (no double), peepal zero; wheelBumps rear-on/
  front-off and one-side asymmetry; Suspension solver crawl-reverse
  onto veranda: heave rises, pitch, contact kept, finite.
- regression: farm bund (tractor/truck/pickup over, scooter/auto
  block), biggest stone, cone knock (no wall, scrub), crate push,
  breakaway sign, scrub crawl-throttle through / coast bounded.
