# Team B Expert 10/15 — Traffic / NPC Life

Scope: highway traffic, parked vehicles, pedestrians, animals, baraat,
density/perf, simple collision avoidance, mission interaction.
Audit of live default scene in `game/index.html` (r50 stamp, deploy script
~L11283+). No code edited; this is the implementable plan + acceptance gates.

## 1. Audit truth (worst first)

1. **Live game has ZERO traffic and no baraat.** The rich life systems —
   9 quest NPCs, 4 wanderers on a waypoint graph (`agentFollowPath` L4294),
   2 buffalo + driving tractor + 8-member baraat with horse (`movers`
   L4932–5131), bump/fragile-delivery penalties (`doBump` L4791) — exist
   only in the legacy scene (`?scene=legacy`, router L11299). Default route
   never runs them. Do not quote legacy life as shipped life.
2. **Live cast is 8 figures total:** 4 static quest NPCs (Seth ji, Dadi,
   Kisaan, Master ji — `makeNpcDeploy` L15298–15302), 2 static cows
   (L15316), 2 loopback women ping-ponging straight lines (L15304, update
   L16773). No pedestrian ever crosses a road, reacts, or avoids anything.
   Loopbacks walk through the player (their collider only pushes the
   player, never deflects them) and reverse instantly at endpoints.
3. **All 6 vehicles are parked player rides** (L15341–15346), solid on foot
   via `collide()` L15484, but **not solid to each other while driving**:
   `updateDriving` L16254 resolves only `colliders[]` + `boxes[]`, never
   other vehicles. You can drive through the parked truck. Same hole will
   swallow traffic unless fixed first (see §6).
4. **Roads are axis-aligned planes, not a graph:** main E–W z=0, 156×8.4 m;
   N–S x=8, 8×84; bridge road x=−52; dirt ring x=±62 / z=±38; galis
   x=−26/−12/24/38, z=−14; test strip z=48 (L12031–12045). No lane data,
   no junction logic, no highway. World clamp 320×240 m (L11573).
5. **Perf headroom is real but not free:** opening draws ~121 (r31),
   gate p95 ≤220; NPC+loopback mixers update every frame even when hidden
   >75 m (L16748–16785); no adaptive resolution in live scene. Every
   skinned agent is a mixer + skeleton update; every vehicle clone is
   several draws after `mergeVehicleBody` (body merged, wheels separate,
   ink hull 1). Budget in §5 is sized to that, not to wishes.
6. **Reusable gold:** `VEH_DEF` halfW/halfL per vehicle (L14047),
   capsule collision in `updateDriving`, `resolveBoxes` slide-along-wall
   (L11619), camera dynamic colliders already handle moving vehicles
   (`refreshCamDyn`, soft entries), dialogue two-shot + `nearestNpc(2.8)`,
   quest state machine (7 steps, L14497) with driving-arrival checks
   (L16299). Traffic must plug into these, not parallel them.

## 2. Architecture: one `TrafficLife` module, data-driven lanes

Add ONE module inside the deploy script (after `buildVehicle`, before
`build()`), owning: lane graph, agent pools, spawner, avoidance, event
(baraat), mission hooks. No new assets required for v1 — clone existing
GLBs (see §7 for the clone-safety rule). All agents are kinematic
(position + heading + speed), never full `RRDVehicle` physics.

### Lane graph (the only new data structure)

```js
// node: {x,z}  edge: {a,b,lanes:[{off,speed,dir}],kind:'highway'|'main'|'gali'|'dirt'|'foot'}
LANES = buildLanes(ROAD_PLAN)   // generated, not hand-typed per metre
agent = {kind, mesh, wheels[], lane, s /*arc pos*/, off /*lateral*/,
         speed, targetSpeed, state, r /*radius*/, halfL, halfW, phase}
```

- Generate edges from the same constants that draw road planes, so lanes
  can never drift from visuals. Current network, ready to encode:
  main z=0 x∈[−78,78]; spine x=8 z∈[−42,42] (bridge over canal z=18 —
  traffic may cross, it is a vehicle bridge); west bridge x=−52 z∈[−12,38];
  ring dirt rectangle (±62, ±38) with canal gaps at x=±62 (no bridge —
  edges must terminate, comment L12036); galis foot-only.
- **Highway (new, with map team):** one straight E–W carriageway,
  width 11 m (2×3.5 m lanes + 2 m shoulders), proposed z=−78 spanning the
  enlarged map, joined to village by extending spine x=8 north and one
  diagonal/connector at x=−52. Straight = trivial lanes, long sightlines,
  real overtaking feel for pickup; curves come later as polyline edges
  (graph already supports them). Left-hand traffic (India): lane offset
  +1.75 m left of centreline per direction. Village main road: offset
  ±1.6 m, but agents may straddle centre when road is empty (see §4) —
  that looseness IS the Haryana feel.
- Junctions: nodes where edges cross (main×spine (8,0), main×west (−52,0),
  highway×connectors). Agent picks next edge at node by weighted random
  (straight 0.6 / turn 0.4), never U-turn except at dead ends (ring gaps,
  gali mouths). No traffic lights in v1; junction courtesy rule §4.3.

### Spawning / despawning (density without pop-in)

- Pool per class, pre-cloned at load, `visible=false` when inactive.
- Spawn only out of sight: ≥70 m from player OR behind camera frustum
  (dot(camDir, toSpawn) < 0.2) and ≥45 m; despawn >140 m or at graph ends
  beyond 90 m. Highway: spawn at ±(90–130 m) along carriageway so
  headlights/body appear through fog (fog 88–320 m, L11344), never pop.
- Density is a target count per zone, refilled 1 per 2 s max (no burst):
  player on highway → highway pool full, village pool at 40%;
  player in core → reverse. Counts in §5.
- Never spawn within 25 m of an active mission target or dialogue NPC,
  never on the player's current lane segment within 60 m ahead.

## 3. Who is on the road (composition)

| Class | Model source | Speed | Behaviour signature |
|---|---|---|---|
| Highway truck | clone truck | 45–60 km/h | lane-keeper, slow accel, horn on close pass |
| Highway pickup | clone pickup | 55–75 | occasional overtake (§4.2) |
| Highway auto/scooter | clone auto/scooter | 30–45 | shoulder-hugger, wobble ±0.15 m |
| Village tractor (+trolley feel: just tractor) | clone tractor | 12–20 | centre-straddle, yields by pulling left |
| Village scooter/cycle | clone | 15–25 / 10–14 | weave around parked, bell |
| Parked row | clones, static | 0 | §3.1 |
| Pedestrians | npcWoman/hero-family clones, tinted | 1.1–1.6 m/s | §3.2 |
| Cows/buffalo | cow clone (buffalo = dark tint, scale 1.15) | 0–0.8 m/s | §3.3 |
| Dogs | **needs small asset or skip v1** | trot 2.5 | follow ped, flee vehicles |
| Baraat | cast clones + tractor | 3.5 km/h | §3.4 event |

### 3.1 Parked vehicles
12–16 static clones (cycle/scooter/auto/tractor/pickup mix) placed once:
shop front (x 38–46, z −6..6, angled), chaupal edge, school gali mouth,
dhaba-style cluster on main road shoulder, 2 on highway shoulder (one
with bonnet-up pose impossible → hazard blinkers = emissive pulse, cheap),
1 tractor in field edge. Each gets: OBB in `boxes[]` (reuse `addBox`
with VEH_DEF half extents) so foot + driving + camera all collide;
contact blob; ink hull. Parked ≠ player rides: not in `vehicles{}`,
not mountable, prompt must not offer them (`nearestVehicle` reads only
`vehicles{}` — already safe). Leave ≥3.2 m clear lane beside every
parked cluster; verify by driving the truck past each (acceptance §8).

### 3.2 Pedestrians
Routes, not wandering: 6 authored loops (chaupal→shop→gali; school gali
out-and-back; canal bank path z≈11 x −30..30; field bund to Kisaan;
temple gali; bus-stop wait point on main road). Walk at lane offset
±(roadHalf−0.7) facing traffic on roads (Indian village norm), pause
points with idle/gesture (reuse dialogue bone gestures L16763), pairs
walking together (offset 0.7 m, same phase±0.3) — pairs read as life
far more than singles. Crossing: at 2 marked desire lines (chaupal→
south gali, shop→north), ped checks gap (§4.4) then crosses at 1.4 m/s,
hurries to 2.2 if vehicle closes. React: step aside + head-track when
player vehicle <8 m and closing; wave if player on foot <4 m and
looking at them (dot>0.7), cooldown 20 s. Talkable: nearest ped within
2.8 m joins `nearestNpc` pool with 1-line ambient dialogue (name pool:
"Chachi", "Tau ji", "Bhaiya"…) — but quest NPCs always win priority.

### 3.3 Animals
Cows: 4–6, mostly static graze (existing idle clip) at field/canal
edges, 1–2 slow amble across dirt ring / gali mouth. The iconic one:
**cow sitting/standing in main road** at a fixed scenic spot (x≈−34,z≈0.8,
clear of quest pathing) — traffic agents route around (§4.1 obstacle),
player must too. Buffalo: dark-tinted cow clone, canal bank, head-down
graze, tail flick is in clip. Reaction: ear/head raise at horn or
<6 m vehicle; amble away at 0.8 m/s if vehicle <4 m and honking —
never run, never ragdoll, never hit-able: §6 makes them soft-solid.
Birds already exist in legacy only; port cheap version: 2 flocks ×
7 instanced cones/triangles circling fields, 1 draw each. Optional.

### 3.4 Baraat (event, not ambient)
Trigger: after quest round complete OR mission M5 (§7) OR free-roam
timer 4 min. Route: shop (44,0) → main road west → chaupal (2.5,−3.8)
→ south gali → despawn; speed 1.0 m/s, duration ~90 s. Composition:
tractor with groom standing in trolley position (cast clone, wave),
dhol player (clone + cylinder drum prop from primitives), 8–10 dancers
(cast clones, tinted kurtas, bounce = root y sine + arm swing via bone
offsets like dialogue gestures; no new clips needed), 2 kids running
circles. Whole group = ONE agent in traffic system (radius 4.5 m,
halfL 7) so other traffic queues behind / overtakes wide; peds join
edge briefly. Player interaction: drive/walk through slowly = dancers
part (lateral offset away from player within 3 m), confetti burst +
toast "Baraat mein shaamil ho gaye! 🎉" + score; honk = dhol tempo up
10 s. Collision: soft (§6), never blocks quest — route avoids quest
targets, and event never starts during dialogue/quest step <7 unless
mission-triggered. Perf: dancers are the only skinned burst; cap
skinned dancers 8 desktop / 5 mobile, rest are… also skinned clones —
there is no cheap humanoid in assets; accept and budget (§5).

## 4. Simple collision avoidance (kinematic, 3 rules + courtesy)

Update agents at 15 Hz staggered (⅓ of pool per frame slice), integrate
position every frame. All checks are 1-D along lane + radius tests —
no physics engine, no pathfinding.

**4.1 Follow / obstacle (IDM-lite).** For each agent, look ahead on its
lane: nearest leader (agent, parked OBB projected to lane, cow, player
vehicle, baraat) within `gap = 4 + speed*1.2` m. Desired speed =
min(cruise, leaderSpeed + (dist−minGap)*0.8); accel clamp
+1.2 m/s² (truck +0.7), brake −3.5 m/s². Lateral: steer toward lane
offset with max lateral speed 0.6 m/s (scooter 1.0); obstacle offset =
obstacleOff ± (obstacleHalfW + ownHalfW + 0.5), pick side with more
room, only if oncoming lane clear for the manoeuvre window.

**4.2 Overtake (highway + main only).** If leader >8 km/h slower,
oncoming clear ≥ (ownSpeed+oncomingSpeed)*4 s of road, and not near
junction/bridge: offset to opposite lane over 2.5 s, pass, return.
Abort (brake + return) if oncoming appears <60 m. Trucks never
overtake; autos get overtaken, honk when passed close.

**4.3 Junction courtesy.** Approaching node: if another agent is within
12 m of node on a crossing edge and arrived first (timestamp), yield:
target speed → 0 at stop line 3 m before node. Player counts as an
agent with priority if within 15 m and moving — traffic braking for
the player at crossings is the single strongest "alive" signal.
Deadlock breaker: wait >4 s → creep at 1 m/s.

**4.4 Pedestrian gap acceptance.** Cross only if nearest vehicle
time-to-arrival >4.5 s both ways (or vehicle stopped/yielding);
mid-crossing, if TTA <2 s, hurry; vehicles brake for ped in lane via
4.1 (ped = leader with speed 0 at crossing point). Player vehicle:
same rule, plus ped freezes if player >40 km/h and <25 m (fear) —
teaches braking without punishment.

**4.5 Player-as-obstacle.** Player vehicle/foot injected into every
agent's leader scan with VEH_DEF extents. Traffic brakes, swerves
within lane, honks (cooldown 6 s/agent) if player blocks >2 s.
On foot in road: scooters/cycles swerve, trucks brake + horn at 20 m.

## 5. Density & perf budget (hard caps)

| Pool | Desktop | Mobile (COARSE) | Notes |
|---|---|---|---|
| Moving vehicles | 10 (6 hwy/4 village) | 6 (4/2) | each ~4–7 draws → ≤60 draws worst |
| Parked | 14 static | 10 | merged where possible; blobs instanced |
| Pedestrians | 14 | 8 | skinned: mixer only <55 m, else freeze pose |
| Animals | 6 | 4 | mixer <55 m |
| Baraat | +10 figures | +6 | event only, replaces 4 peds while active |
| Quest NPCs/loopbacks | 4+2 existing | same | loopbacks become peds on routes |

Rules: (a) mixer.update only within 55 m and visible — fixes current
always-update waste; (b) ink hulls obey existing 30/34 m LOD — register
agent hulls in `hullGroups`; (c) shadow: agents cast only <40 m
(shadow map is throttled already, L11341); contact blob always;
(d) agent logic ≤0.5 ms/frame at 15 Hz stagger — measure in FEEL panel;
(e) total draws gate unchanged: p95 ≤220 in chaupal vista WITH baraat
active — if exceeded, cut ped pool before cutting traffic;
(f) no per-frame allocation in agent update (reuse temp vectors —
current loopback update allocates; don't copy that).

## 6. Collision with player (fix the hole, keep it kind)

1. **Vehicle-vs-vehicle:** add traffic + parked OBBs to driving
   resolution: reuse capsule (L16263) vs agent OBB (2D SAT, 4 axes) —
   push player out, scrape speed loss like `resolveBoxes` hit handling
   (L16273), thump + camera shake scaled by closing speed, agent brakes
   and honks. Parked: same, immovable. This also fixes driving through
   own parked rides (include `vehicles{}` non-player entries).
2. **Ped/animal contact:** never run over. At <(halfW+0.45) m: ped
   dives/steps aside (0.8 m lateral hop, 0.35 s), animal ambles off;
   player speed capped to 8 km/h while within 2.5 m of a ped ahead
   (soft governor + toast once: "Sambhal ke — log hain!"). On foot:
   gentle push-apart, ped says line. No health, no wanted stars —
   cozy contract preserved, but bodies are solid, not ghosts.
3. **Agent-vs-world:** lanes are authored clear; only junction turns
   need a swept check vs `boxes[]` at node entry (if blocked, wait).
   Agents ignore `colliders[]` (trees/props are off-lane by design;
   verify lane clearance once at build with a debug sweep, §8).

## 7. Mission interaction (GTA-planned, village-flavoured)

Traffic is mission material, not decoration. Hooks into existing quest
machine (`quest.idx`, `advanceQuest`, driving-arrival checks):

- **M1 Escort:** follow baraat tractor chaupal→shop without overtaking;
  fail-soft: if >40 m away, marker pulses "Baraat ke peeche raho".
- **M2 Highway run:** pickup, shop→highway→far dhaba point→back,
  par time set from cruise speeds; traffic density forced full;
  clean-driving bonus (no contact) = stars, reusing legacy stability idea.
- **M3 Cow jam:** cow blocks main road; honk 3× (new horn key H /
  touch button) or get out and shoo (E within 3 m) → cow ambles off,
  queued tractor driver thanks you. Teaches horn + foot interaction.
- **M4 Auto stand:** 3 peds at bus stop want lifts to 3 stops;
  pick up by stopping within 4 m (ped walks to auto, sits = hide +
  passenger silhouette), drop at markers; timer + fare rupees.
- **M5 Baraat finale:** after round complete, baraat event (§3.4) with
  ladoo-catch mini-game ported from legacy festival challenge.
- Ambient: honk near ped → wave/startle; honk at cow → ear flick;
  traffic honks back. Horn is required input — add H + touch button,
  route through existing audio module (per-vehicle horn pitch).

Quest safety: traffic spawner respects §2 exclusion; mission targets
never inside a lane; if traffic queues across a quest arrival radius,
agents within 10 m of target pull to shoulder (state `yield-park`).

## 8. Implementation order & acceptance

1. **Clone-safety first:** `buildVehicle` consumes/mutates the GLB scene
   (`normalise` reparents, `mergeVehicleBody` merges). Traffic clones
   must be taken BEFORE player buildVehicle calls, or from a second
   parse of the embedded asset. Verify: clone truck, merge, wheels
   still named/findable. Same for cast: `SkeletonUtils.clone` +
   `prepCharacter` per ped (loopback pattern L15305) — tint via
   existing castTint. **This is the #1 integration risk; prove with
   one traffic truck + one ped before building the system.**
2. Lane graph + 4 highway agents, follow rule only. Drive pickup
   alongside: no pop-in <70 m, no lane drift, brake for player block.
3. Parked row + vehicle-vs-vehicle collision (§6.1). Truck cannot pass
   through parked truck at 30 km/h; scrape, not tunnel (substeps exist).
4. Peds on routes + crossing + talk. Animals + road cow.
5. Junction courtesy + overtake. Baraat event. Missions M3 → M2 → M1.
6. Perf pass: mixer culling, draw count in FEEL panel at chaupal +
   highway + baraat; mobile caps via COARSE.

Acceptance (evidence, worst-first): video/screenshots of (a) highway
with ≥5 moving vehicles incl. overtake, (b) junction yield to player,
(c) ped crossing causing brake, (d) baraat parting around player,
(e) parked-row slalom in truck, (f) FEEL report JSON: draws p95 ≤220,
agent CPU noted, fpsValidity REAL GPU or labelled invalid. Lane
clearance debug sweep output: zero lane points inside boxes[].

## 9. Explicit non-goals v1

No traffic lights, no police/wanted, no vehicle damage model, no
ragdoll, no dog asset hunt (skip until a fitting model exists — a bad
dog hurts more than none), no multiplayer implications (loopbacks stay
offline preview; traffic is local simulation only).
