# Ram Ram, Daakiya! — local feel-pass audit and implementation plan

Date: 2026-12-12  
Scope: local code inspection and implementation preparation only.  
Game inspected: `workspace/ts-spaces/haryana-delivery-game/index.html` (1,999 lines, ~112 KB), plus `AGENTS.md` and `space.json` in the same directory.  
Not done in this task: no browsing of messenger.abeto.co, no Grok bot, no edit to `index.html`.

## 1. Executive diagnosis

Ratin's ordering is the right implementation order, with one architectural amendment:
**idle first, then relight, then camera — but define the courier/vehicle state as
sync-ready before touching animation**, because other couriers are day-one. If idle,
walk phase, emotes, outfit, and vehicle motion are built as local-only side effects,
multiplayer will force a redo.

The current game is a single self-contained static artifact (`space.json`: runtime
`static`, entry `index.html`; `AGENTS.md`: one `index.html` plus binary assets, no
server/database/migrations, ship only through web-artifact tools, do not hand-edit
`.space-build/`). That matters: **real other couriers cannot be delivered by this
static bundle alone.** They need an external realtime transport/room service or a
different artifact runtime. The local code can and should be made sync-ready now;
the transport is a separate decision gate (Section 9).

Current feel gaps, confirmed in code:

| Area | Confirmed current state |
|---|---|
| Idle | At speed 0, `animateChar` produces zero limb swing and zero bob; arms hang at fixed z-rotation. NPCs get only a ±0.02 vertical sine. Frozen pose is literally the idle state. |
| Walk | One sine rig for player, NPCs, wanderers, baraat. Phase is `t*(4+speed*1.15)` — absolute-time based, not distance based, so stride frequency jumps when speed changes and feet slide. No lean, arm bend, head motion, blink, carry pose, or turn anticipation. |
| Surfaces | Almost all geometry is flat-coloured primitives via `mat()` (new `MeshStandardMaterial` per call, roughness 0.85). Only real textures: painted ground canvas and sign canvases. No outlines, no plaster/brick/wood/dirt variation, no decals, no bevels. |
| Lighting | Hemisphere (1.05) + one directional sun (2.0), PCF shadows, 512×512 shadow map, ±24 shadow camera, no shadow bias settings, flat background colour, no fog, no tone mapping set (renderer default), no ambient occlusion/contact shadows. |
| Camera | Fixed FOV 55. Play camera: binary near/far (back 9.6/16, height 5.4/9.5), heading lerp `dt*3.2`, position lerp `dt*4.5`, fixed look-ahead. No velocity look-ahead, speed pull-back/FOV change, occlusion handling, ground clearance, or horizon-roll control. Title camera orbits at R+24 (R+40 portrait) and can be occluded by clouds. |
| Vehicles | Cycle/tractor/scooter differ mainly in top speed, spill rules, sound, and mesh. Shared: turn clamp `dt*7` (~401°/s), scalar speed lerp `dt*8` for both acceleration and braking, movement along instantaneous input direction (not heading), sprint ×1.45 including tractor, same camera. Wheels never rotate. Rider legs keep walking swing. Tractor "bump" is `abs(sin(t*11))*0.05` vertical bob. Terrain is a perfect sphere, radius 26 — there is no bump to hit. |
| HUD | Objective, checklist, stats pills, challenge HUD, toast, dialogue, pad, and actions are independently absolutely positioned. Two separate `@media (max-width:640px)` blocks partially compensate. On a small phone, objective + checklist + stats + meters + toast/challenge can stack and clip — the known worst frame. |
| Sync | No courier abstraction. Player state is scattered globals (`pNormal`, `pHeading`, `playerSpeed`, `emote`, `emoteUntil`, `spinUntil`, `playerColors`, `vehicle`, `riding`). No ids, sequence numbers, timestamps, interpolation, or remote-actor path. Wanderers/baraat are local simulation only. |
| Measurement | `dt` is clamped to 0.05 in `frame()`, masking anything below 20 fps. No FPS counter, frame-time log, scenario harness, or deterministic seed. `Math.random` is used throughout placement/animation, so captures are not reproducible. |

## 2. Exact code map

All line numbers refer to the inspected `index.html`.

### 2.1 Renderer, lighting, materials, ground

- L272–291: renderer/scene/camera setup.
  - L274–279: `WebGLRenderer({antialias:true})`, pixel ratio capped at 1.6,
    `shadowMap.enabled`, `PCFShadowMap`, `outputColorSpace = SRGBColorSpace`.
    No `toneMapping`, no `toneMappingExposure`, no `scene.fog`.
  - L281: flat `scene.background = 0x8fd3e8`.
  - L282: `PerspectiveCamera(55, aspect, 0.1, 400)` — FOV never changes.
  - L284: `HemisphereLight(0xcfefff, 0x8a9a5b, 1.05)`.
  - L285–290: directional sun 2.0, `castShadow`, shadow map 512×512,
    ortho box ±24, near 1, far 90. No `shadow.bias` / `normalBias` / radius.
  - L291: resize handler (aspect + size only; no HUD/camera reframing).
- L293–297: primitive factories.
  - `mat(c, rough)` L293: new `MeshStandardMaterial` every call, metalness 0,
    roughness default 0.85. No material cache, no `flatShading`, no vertex colours.
  - `box/cyl/sph/cone` L294–297: all cast shadow; `sph`/`cone` do not receive.
- L299–324: `groundTexture()` paints a 2048×1024 canvas (field rectangles, dirt
  paths, village earth patch); planet is `SphereGeometry(R=26, 72, 52)` with that
  map, roughness 1, receiveShadow. This and signs are the only textures.
- L328–335: `place()` (position on sphere + quaternion from up-vector + yaw) and
  `addCollider()` (static collider list: normal + radius).
- L336–347: `signTexture()` / `sign()` canvas signs.
- L349–362: `house()` — box body, parapet, roof slab, door/window boxes, three
  slightly darkened "brick hint" bands, water tank, optional sign. No texture,
  trim variation, awning variation per house, or outline.
- L363–412: `tree()`, `charpai()`, `buffalo()` (stores `userData.tail/head`),
  `tractor()` (stores `userData.wheels` at L407 — never read again; wheels are
  cylinders rotated x=π/2 with separate hub cylinders, so rolling rotation must be
  applied around the correct local axis and hubs must rotate with tyres).
- L414–560: village layout (`LOC`), buildings, extra houses, parked tractor
  (`tractorObj`, L485, static collider radius 2.2), tubewell, pond, peepal,
  trees/haystacks/buffaloes/poles, instanced crop tufts (900+700+600+500+500
  cones), clouds (L551–560, transparent spheres at R+13…20 — title-camera
  occluders).

### 2.2 Character rig and animation

- L563–596: `character(opts)` builds a `THREE.Group`:
  - Legs: boxes with geometry translated −0.36 so rotation pivots at hip (L566–567);
    shoes are children of legs.
  - Torso: kurta cylinder + chest sphere (L570–571). No pelvis/torso group, so
    breathing, weight shift, and lean have no clean transform to attach to.
  - Arms: cylinders translated −0.4, pivots at shoulders, fixed z-rotation ±0.22
    (L572–573); hands are spheres at arm ends. No elbow/forearm segment, so
    "hands doing something" currently means whole-arm rotation only.
  - Head sphere + eye spheres + nose (L576–578); eyes cannot blink without scaling
    eye meshes or adding lids. Optional moustache/beard/pagdi/hair/bun/dupatta/bag.
  - `grp.userData` (L592–594): only `legL, legR, armL, armR, head, kurtaMesh,
    chest, pagdiMats`. No references to eyes, hands, torso group, bag, or outfit
    part list. `applyColors()` (L992–1003) works around this by traversing and
    matching pagdi hex values.
- L597–612: `animateChar(grp, t, speed, emote)` — the entire animation system.
  - `sw = min(speed/6, 1.4)`, `ph = t*(4+speed*1.15)` (L598–599).
  - Legs/arms: opposite-phase sine, amplitude 0.75/0.65 × `sw` (L600–603).
  - Arm z reset to ±0.22 every call (L604) — any idle arm pose must be integrated
    here or it will be overwritten.
  - Dead code: `grp.children.forEach(function(c){})` (L605).
  - Bob: `abs(sin(ph))*0.09*sw` (L606), returned and applied as radial offset by
    callers via `orientOnSphere(..., bob)`.
  - Emotes: `wave` (right arm up, sine shake) and `dance` (both arms up, leg
    sine, bigger bob) override limb rotations with no blend in/out (L607–609).
    `spin` is handled outside by rotating heading (L1856–1857).
  - At `speed=0` and no emote: every rotation is 0 except arm z ±0.22, bob 0.
    That is the frozen idle.
- Callers of `animateChar`:
  - Player: L1859, `animateChar(player, t, playerSpeed, activeEmote)`, then
    `orientOnSphere` with bob + vehicle seat offset (tractor +1.2, other vehicle
    +0.32) at L1860. Rider therefore walks in place on every vehicle.
  - Quest NPCs: L1895, speed 0, plus `sin(t*2+phase)*0.02` bob (L1896); quest
    target's right arm wave is bolted on after (L1898–1900).
  - Wanderers: L1910, `animateChar(w.obj, t+w.t*3, w.speed, null)` — note `w.t`
    resets on turn, so walk phase jumps.
  - Baraat members: L1207, speed 2.2, dance/wave, plus manual y bob L1208.
  - Kabaddi defenders: L1500 area (`animateChar(d.obj, t*1.3, 5, "wave")`).

### 2.3 Player, NPCs, wanderers, movers

- L613–620: `playerColors`, `player` character, `pNormal` (unit normal = position
  on sphere), `pHeading` (tangent heading), `camHeading`, `camUp`,
  `playerSpeed` (scalar), `emote`, `emoteUntil`, `spinUntil` (wall-clock
  `performance.now()` deadlines — not sync-friendly; use state + start tick).
- L622–638: `NPCS` registry; `addNPC(id,name,lat,lon,yaw,opts)` stores
  `{id,name,obj,normal,baseYaw,phase}` and adds a static collider. Nine quest NPCs.
  NPCs never move from their normal; heading snaps toward player within 9 units
  (L1886–1894) with no turn smoothing.
- L639–653: four wanderers `{obj,name,normal,heading,t,turnAt,speed}`; constant
  speed 1.1–1.7, instant random heading changes every 3–8 s (L1904–1912), no
  pauses, no idle, no collision avoidance, kept in village half by crude
  normal-component checks.
- L1151–1213: movers — two wandering buffaloes, `driveTractor` on a scripted
  lat/lon path (`tractorAngle += dt*0.085`, bob `abs(sin(t*9))*0.03`), baraat
  group on a scripted path. `updateMovers(dt,t)` L1180–1213. Note there are
  effectively three tractors: parked/player `tractorObj`, scripted `driveTractor`,
  and the collider left at the original parking spot (colliders never move).
- L1066: `sprinting, riding, cycleUnlocked, shakeUntil, bumpCooldown, lastIx`.
- L739: quest state `questIdx, stepIdx, carrying, playing, finished, autoWalk,
  dialogueOpen...`. `carrying` is a display string only; carried items have no
  3D prop or carry pose (except bucket challenge visual L1145–1150).

### 2.4 Input and player movement

- L822–855: input. `keys`, `padVec`, `dragVec` (drag vector = pixel delta / 70,
  clamped to length 1), pad burst (650 ms) for taps. Keyboard: WASD/arrows, E/space
  interact, F vehicle, M music, P/Esc pause, Shift sprint (read directly in frame).
- L1800–1861: `frame()` movement block.
  - L1803: `dt = min(clock.getDelta(), 0.05)` — frame-time evidence destroyed here.
  - L1805–1814: input vector assembly; pad overrides drag overrides burst.
  - L1817–1855: if playing and (input or autoWalk): build camera-relative
    `moveDir` (L1818–1819, note `right` is negated cross product), autoWalk steers
    to target, manual target speed from `vehicleSpeed()` × sprint 1.45 ×
    `min(1, hypot(ix,iy)+0.35)` (L1830–1833 — analog magnitude mostly discarded;
    even a tiny drag gives 35%+ speed, keyboard gives full speed instantly as
    target).
  - L1837–1842: heading turns toward `moveDir` clamped to `dt*7`; scalar
    `playerSpeed` lerps to target at `dt*8`; position advances along **`moveDir`,
    not `pHeading`** — so the character slides sideways/backwards while turning,
    and there is no velocity vector, inertia, grip, or drift to tune per vehicle.
  - L1844–1851: collider push-out (tractor ignores colliders r<2.3), bump event
    if speed >4.5 and deep penetration. No speed loss on collision.
  - L1853–1855: no input → speed lerps to 0 at same `dt*8` (braking = acceleration).
- L1779–1786: `moveOnSphere(normal, heading, moveDir, dist)` — rotates normal and
  heading by quaternion around `normal × moveDir`, angle `dist/R`. Correct sphere
  locomotion primitive; keep it, feed it a velocity vector instead of input dir.
- L1787–1796: `orientOnSphere(obj, normal, heading, bob)` — builds basis
  (right, up=normal, fwd=heading) and sets position `normal*(R+bob)`. No roll,
  pitch, lean, or suspension channel; vehicle lean/suspension needs an extra
  local rotation applied after this.

### 2.5 Vehicles

- L1130–1143: cycle visual, child of `player`, torus wheels at z=±0.62 (note:
  cycle/scooter forward is +z in player space; tractor forward is +x in its own
  group — inconsistent axes to normalise in the rig pass). No wheel references kept.
- L1668–1698: vehicle state and speeds.
  - `vehicle` ∈ {null, "cycle", "scooter", "tractor"}, plus legacy `riding`
    boolean for cycle; `scooterNormal`, `tractorParkNormal` parking positions.
  - `scooterMesh()` L1670–1685: body/shield/seat/handle/lamp/mirror/crate, torus
    wheels z=±0.72, no wheel references. Parked scooter placed in world;
    `rideScooter` is a second mesh parented to player (L1686–1687).
  - `inField()` L1688–1692: three hard-coded lat/lon boxes. No road surface model;
    painted paths in ground texture do not correspond to gameplay surfaces.
  - `vehicleSpeed(auto)` L1693–1698: tractor 6.4; scooter 13.6 road / 8.2 field;
    cycle 11.5 (12.6 tier 2); walk 7.2 (autoWalk 8.6).
- L1699–1730: `nearestVehicle()` (scooter <4.6, tractor <5.2), `setVehicle()`
  (toggles mesh visibility, `riding`, toasts), `toggleVehicle()` (F key / button).
  Duplicate cycle-button handling: L1534–1538 toggles `riding` directly, and
  L1727–1730 adds a second listener syncing `vehicle` — both fire on one click.
  This dual state (`riding` vs `vehicle==="cycle"`) is a bug farm; collapse to one.
- L1731–1766: `vehicleTick(dt,t)` — button label/visibility, tractor mesh follows
  player with sine bob, parked scooter orientation, engine sounds, spill drain
  (scooter field 7/s, road 2.6/s, cycle 1.1/s when fragile and speed >4),
  scooter-in-field toast. No wheel rotation, steering visual, lean, exhaust,
  dust, or suspension.
- L1767–1777: `doBump` monkey-patched so tractor bumps don't spill. Similar
  reassignment patches exist for `syncStats` (L1548), `startChallenge` (L1599),
  `updateChallenge` (L1630). The file is layered; edits must respect patch order
  or, better, fold patches back into base functions during the feel pass.

### 2.6 Camera

- L1004–1009: `snapCamera()` — position `normal*(R+5.4) − heading*9.6`, look at
  `normal*(R+2.1) + heading*2.2`.
- L1032–1033: `camFar` boolean toggle button.
- L1862–1881: per-frame camera.
  - Title: orbit normal from lat/lon, distance R+24 (R+40 if portrait), look at
    `cn*R*0.18` (inside planet, sells curvature), sun follows title normal.
  - Play: `camHeading` lerps to `pHeading` at `dt*3.2`, re-projected to tangent;
    `camUp` lerps to `pNormal` at `dt*5`; desired position from binary
    back/height; position lerp `dt*4.5`; random shake offsets while
    `shakeUntil` (bump) unless reduced motion; lookAt fixed offset.
  - Sun repositioned relative to player each frame (L1880–1881): shadow frustum
    effectively follows player, which is good, but sun direction rotates with
    camera heading, so lighting/shadows swing as you turn — check against
    reference video; a world-fixed sun direction may feel more stable/weighted.
- No occlusion test: camera can sit inside haveli wall (known frame 2), inside
  trees/clouds, or below local props. No near-plane/clipping mitigation.

### 2.7 HUD and overlap

- CSS L37–73: `#hud` overlay; `#objective` top-left (max-width min(340px,62vw)),
  `#checklist` top-right 216px rotated, `#topbtns` top-centre, `#pad` bottom-left
  132px, `#actions` bottom-right column, `#dialogue` bottom 158px centred,
  `#toast` top 76px centred.
- CSS L86–94: first mobile block (≤640px): checklist 158px, objective 52vw,
  topbtns moved bottom-left above pad, dialogue bottom 210px.
- CSS L110–131: stats pills top 66px centred, meters inside objective
  (`#meterWrap`), `#challengeHud` top 112px centred, balance bar, choices,
  panels; second mobile block: stats top 212px left-aligned max 46vw,
  challengeHud top 308px, checklist 142px, actions max 60vw, emotes wrap.
- HTML L160–218: HUD DOM. Note duplicate `id="emotes"` at L205 and L211
  (invalid HTML; `querySelectorAll("#emotes button")` at L1034/L1646 selects
  buttons in both groups, including sprint/cycle/khel, whose `data-emote` is
  null — handlers must be re-scoped when HUD is rebuilt).
- Overlap mechanics: objective grows downward when carry banner + timer/balance
  meters appear; stats wrap to multiple rows; toast and challengeHud share the
  top-centre band with stats; checklist height is fixed by 7 items. At ~360×640
  these bands collide. Fix is layout architecture (Section 7), not nudging pixels.

### 2.8 State that must sync for other couriers

Currently local-only; each item needs a sync-ready home (Section 6):

- Position on sphere: `pNormal` (unit vector) — sync as quantized normal or lat/lon.
- Heading: `pHeading` (tangent vector) — sync as heading angle in a defined
  tangent basis, or full quaternion; must reconstruct identical basis remotely.
- Velocity: only scalar `playerSpeed` exists; sync needs tangent velocity vector
  (for interpolation/extrapolation and walk-cycle phase) once vehicle physics
  introduces one. Until then sync speed + heading + input direction is a stopgap.
- Animation: walk phase (currently derived from absolute `t` — must become
  per-actor accumulated phase), idle variant/phase seed, emote id + start time,
  spin state.
- Outfit: `playerColors.kurta/pagdi` as palette indices (L614, L974–975), plus
  future bottom/shoes/skin/pagdi-style indices. Unlocks are local progression;
  appearance itself is what syncs.
- Vehicle: `vehicle` type, parked positions (`scooterNormal`,
  `tractorParkNormal`) if vehicles are shared world objects, steering angle,
  wheel rotation phase, lean/suspension state (or derive from velocity+steer).
- Carrying: `carrying` string + fragile flag — sync a carry-item id for the 3D
  prop/pose; quest progress itself stays local/private.
- Identity/session: no player id, room, nameplate (reference has none), or chat
  (reference: emotes only). Keep it that way unless Ratin asks otherwise.
- Scripted world: NPCs, wanderers, buffaloes, driveTractor, baraat — decide
  deterministic-seeded local simulation (same for everyone, no sync traffic) vs
  server-authoritative. Wanderers currently use `Math.random`, so two clients
  would see different villagers; seed them.

## 3. How captured reference should be used (exact look/feel, honestly)

Ratin asked for screenshots and video so the game can match look and feel "exactly."
The implementable version of that: **measure the reference, then tune our numbers to
the measurements** — composition, proportions, timing, and motion — while keeping
Sarsonpur's own art, characters, and content original. Do not copy Abeto's assets,
textures, models, signage, or character designs.

From the separate live-browser capture task, extract and record (with timestamps):

1. **Idle video (≥8 s, close)**: breath period/amplitude, weight-shift interval and
   hip travel, head-look frequency/range, arm/hand behaviour, blink if visible.
2. **Walk/run video**: stride frequency vs ground speed, bob amplitude, arm swing,
   lean, turn rate, acceleration/deceleration time, stop behaviour.
3. **Camera**: character height as fraction of frame height at rest and at speed,
   horizon position, how much planet curvature shows, camera lag in turns,
   FOV feel (wide/neutral), title-screen composition.
4. **Light/colour**: palette samples (sky, ground, building cream, accents, shadow
   colour/density), shadow softness/length/direction stability, fog/horizon blend,
   outline presence/weight/colour, texture grain scale.
5. **Proportions**: head-to-body ratio, limb thickness, building door height vs
   character, vehicle scale vs character (for our cycle/tractor/scooter).
6. **Social**: courier count, emote presentation, outfit variation, NPC vs courier
   distinction, nameplates/chat absence (already corroborated: emotes only,
   ≤10-player rooms per Abeto, hybrid scripted NPCs).

Every target in Section 5 is a **starting target to tune against that capture**,
not a measurement from Messenger. When capture values land, replace the target,
note the source timestamp, and keep the delta visible in the verification report.

## 4. Implementation plan in Ratin's order

### Phase 0 — Measurement harness (small, first, non-visual)

Purpose: never again argue from adjectives or masked frame times.

1. In `frame()` (L1800), record raw frame interval before the 0.05 clamp:
   ring buffer of last 600 intervals, plus counters for frames >16.7/33/50 ms.
2. Debug overlay behind `?debug=feel`: FPS (rolling 1 s), frame-time p50/p95/p99,
   worst frame in last 10 s, draw calls + triangles (`renderer.info.render`),
   pixel ratio, viewport, current vehicle/speed, camera back/height/FOV.
   Export as JSON via console/`window.__feelReport()` for capture sessions.
3. Scenario hooks behind the same flag: teleport to lat/lon, set heading, set
   vehicle, force emote, freeze/unfreeze elapsed time, set camera pose, hide HUD.
   This makes screenshot/video verification reproducible.
4. Seeded RNG for wanderers/clouds/placement variation so two captures (and two
   clients) see the same village. Keep `rand()` signature; back it with a seedable
   PRNG when `?seed=` is present, default seed fixed for capture builds.
5. Baseline capture before changes: five frames worst-first + FPS note (Section 8),
   so improvement is provable frame-to-frame.

### Phase 1 — Idle first (rig + animation state, sync-ready)

1. Rebuild `character()` (L563) with a proper hierarchy, keeping proportions and
   outfit options:
   - `root → hips → torso → chest → head`; arms as shoulder→upperArm→forearm→hand;
     legs as hip→thigh→shin→shoe. Store every joint in `userData.joints`.
   - Eyes as separate meshes (blink by scale-y), hands as children of forearms.
   - Outfit parts registered by slot (kurta, bottom, pagdi/hair, shoes, skin,
     dupatta, bag) with material references — kills the hex-matching in
     `applyColors()` and maps 1:1 to sync outfit indices.
   - Carry prop anchor on torso/hand; carried item becomes a small 3D prop with
     a carry pose, not only HUD text.
2. Replace `animateChar(grp,t,speed,emote)` with a per-actor animator:
   `createAnimator(actor)` holding accumulated `walkPhase`, `idleSeed`, blend
   weights, emote state; `updateAnimator(actor, dt, state)` where `state` is the
   sync-ready courier state (Section 6). Player, NPCs, wanderers, baraat,
   defenders, and future remote couriers all run the same animator from state.
3. Idle layer (the root fix): breathing (chest scale + shoulder rise), weight
   shift (hip translation + slight torso counter-roll, feet planted), head looks,
   blinks, arm micro-sway, occasional role gesture (NPC-specific: Dadi adjusts
   dupatta, Tau strokes moustache/beard, Raju wipes hands, Mistri wipes brow,
   Pandit folds hands — implement as 2–3 generic gesture clips parameterised by
   role, not 9 bespoke animations). Idle variants seeded per actor so a crowd
   does not breathe in unison.
4. Walk layer: distance-based phase (`phase += speed*dt / strideLength * 2π`),
   hip bob, arm swing with elbow bend, torso lean into acceleration, turn lean,
   foot-plant approximation (leg swing shaped so foot speed matches ground speed
   near contact). Blend idle↔walk by speed; blend emotes in/out over ~200 ms.
5. Vehicle poses: seated pose per vehicle (cycle pedal legs driven by wheel
   phase, scooter feet on floorboard + hands on handle, tractor seated high +
   hands on wheel + body roll with suspension). No more walking swing while riding.
6. NPC facing: smooth heading lerp toward player when close, return to base yaw
   when far; quest-target wave becomes an emote state, not a bolted-on rotation.
7. Wanderers: pause-and-idle states in their wander loop (walk → stop → idle
   gesture → walk), smooth turns. They are the rehearsal for remote couriers:
   if wanderers look alive through the state-driven animator, remote couriers will.

### Phase 2 — Relight and surfaces

1. Renderer: `ACESFilmicToneMapping`, exposure tuned to reference palette;
   keep sRGB output. Re-tune hemisphere/sun intensities after tone mapping —
   do not just stack it on current values.
2. Sun: decide world-fixed direction vs player-relative (current L1880 rotates
   with camera). Starting point: fixed azimuth/elevation in world space so
   shadows are stable landmarks; shadow camera follows player position only.
   Shadow map 1024 desktop / 512 low-end, tighten ortho box to ~±18, add
   `bias`/`normalBias` tuned to kill acne without peter-panning, PCFSoft if
   frame budget allows (measure, Phase 0).
3. Sky/fog: gradient sky (large sphere shader or canvas texture) matched to
   reference horizon; subtle fog whose colour equals horizon colour. On a
   radius-26 planet, fog must be gentle or the far side washes out — tune
   against title and play captures, and consider fog only beyond play distance.
4. Contact grounding: blob shadows (radial-gradient sprite/plane) under
   characters, vehicles, buffaloes, trees, props; plus darker ground decal
   rings under buildings. Cheap, and directly attacks the "floating" look.
5. Materials: cache materials by (colour, roughness, texture); add procedural
   canvas textures (256–512 px, generated in code like `groundTexture`) for
   plaster, brick, wood, dirt path, roof, cloth — with subtle noise/wear and
   repeat wrapping. Apply by surface role in `house()`/props, keep palette
   Haryana (mustard, marigold, peacock teal, cream, brick red).
6. Outlines: test inverted-hull outlines on characters + hero props only
   (scale ~1.02–1.035, dark warm colour, BackSide), measured for draw-call and
   frame cost; if reference shows ink outlines everywhere, evaluate a shader
   approach before committing. Buildings may read better with edge trim/decals.
7. Ground: increase painted-path/field contrast and grain; align gameplay
   surfaces (road vs field) with painted paths so scooter handling matches
   what the player sees (feeds Phase 4 surface model).

### Phase 3 — Camera reframe

1. Parameterise camera by state: back distance, height, look-ahead, FOV as
   functions of speed and vehicle (walk close, scooter pulled back + slight
   FOV widen, tractor higher). Smooth with critically damped springs, not
   frame-rate-dependent lerps (current `dt*k` lerps change feel with fps).
2. Velocity look-ahead: look target offset along velocity, clamped; heading
   lag so turns reveal the village side, then settle behind movement.
3. Occlusion: raycast/sphere-cast from look target to desired camera position
   against building colliders (reuse `colliders` list); pull camera in smoothly
   to minimum distance, push back out slowly. Camera must never sit inside the
   haveli wall again (known frame 2).
4. Ground/planet clearance: keep camera above local surface + margin; limit
   horizon roll by blending `camUp` toward player normal with a max roll rate.
5. Title camera: frame the whole planet + title text, keep clouds out of the
   centre band (raise cloud altitude or fade clouds near title sightline),
   slow orbit, reduced-motion respect (already partial at L1798/L1863).
6. Keep `camFar` toggle as a player option, redefined as an offset multiplier
   on the dynamic framing rather than a second fixed pose.

### Phase 4 — Per-vehicle physics (not per-vehicle art)

Replace scalar speed + instant direction with a tangent-plane vehicle model
shared by walk/cycle/scooter/tractor, parameterised per vehicle:

- State: position normal, heading, velocity vector (tangent), steering angle,
  wheel phase, suspension offset/velocity, lean angle.
- Input: throttle/brake/reverse from forward input, steering from lateral input
  relative to camera (preserve current control schemes: WASD, pad, drag,
  autoWalk). Drag magnitude becomes analog throttle.
- Model: engine force curve, brake force, rolling resistance, drag; yaw rate
  from steering geometry (`yawRate = speed / wheelbase * tan(steer)`, clamped
  per vehicle); grip: velocity direction aligns to heading at per-vehicle rate
  (tractor high grip/low yaw, scooter lower grip at speed = twitchy, cycle
  middle); surface modifiers (road/field/path) for grip, resistance, vibration;
  collision: speed loss + deflection + camera impulse scaled by impact, tractor
  pushes through small props with speed cost instead of ignoring them.
- Bumps: procedural surface roughness along travel (noise by position + surface
  type) driving a spring-damper suspension; visible body pitch/roll, rider
  bounce, wheel travel. Optional placed ramps/ridges on field tracks later.
- Visuals: wheels rotate `ω = v / r` with correct axes and hubs; front wheel/
  handlebar steers; cycle pedals + rider legs follow crank; scooter leans into
  turns; tractor body roll, exhaust puffs under load, dust in fields; speed
  lines/FOV only if reference supports it.
- Audio: engine pitch/load from RPM proxy (speed + throttle), not fixed timers.
- Spill/stability: derive from lateral acceleration, jerk, and suspension
  shocks instead of flat per-second drains — tractor stable but jolty, scooter
  smooth on road, nervous in fields, cycle in between.
- Sprint: walk/cycle only (pedal harder), never tractor; scooter gets throttle,
  not a sprint multiplier.

### Phase 5 — Other couriers from day one (sync-ready, then transport)

1. Local-first: implement `CourierActor` (Section 6) and drive the local player,
   wanderers (as fake remotes with simulated latency), and NPC presentation
   through it. Prove interpolation with a local loopback test: record local
   state at 10 Hz, replay through the remote-actor path with 120 ms delay,
   confirm idle/walk/emote/vehicle still read correctly.
2. Transport decision gate (needs Ratin/product call, cannot be faked in static
   bundle): external realtime room service (WebSocket/WebRTC data channel via a
   hosted relay) vs a different runtime. Requirements: rooms ≤10, anonymous
   join by link, emotes only, no chat/nameplates, outfit indices, state at
   10–15 Hz with interpolation, graceful solo fallback when offline.
3. Authority/robustness: client-authoritative movement with server sanity
   clamps (max speed per vehicle, teleport detection), room-scoped ids,
   disconnect cleanup, versioned protocol. Quest state stays local; shared
   world objects (parked vehicles) need ownership rules if couriers can take
   the same tractor — simplest day-one rule: each courier's vehicles are
   personal instances, parked props are scenery.
4. Presence feel: couriers spawn at village edge/start, wave emote on join
   (local toast-free), no player list. AFK couriers idle with the Phase 1
   idle — which is exactly why idle had to be fixed first.

### Phase 6 — HUD rebuild (with Phase 3, before proof captures)

1. One layout system: CSS grid safe areas (top-left objective, top-right
   checklist, top-centre toast/challenge queue, bottom controls), with
   priority rules — challenge HUD replaces stats row, toast queues below
   objective, meters live in a fixed-height slot so objective never grows.
2. Mobile (≤640px, test 360×640 and 390×844): checklist collapses to current
   delivery + count (expandable), stats compress to one row, objective max
   3 lines, dialogue above actions without covering pad, all touch targets
   ≥44 px, safe-area insets respected.
3. Fix duplicate `id="emotes"`; scope emote buttons by `data-emote` only.
4. HUD state must be capturable: scenario hooks can force carry+timer+challenge
   simultaneously to prove no overlap in the worst case.

## 5. Measurable starting targets

**All values below are starting targets to tune against captured reference
screenshots/video. They are not Messenger measurements.** Replace each with the
measured reference value when capture analysis lands; keep both numbers in the
verification report.

### 5.1 Idle and walk

| Parameter | Starting target |
|---|---|
| Breath period | 3.5–4.5 s, chest scale 1.000–1.030, shoulders rise 0.015–0.030 units |
| Weight shift | every 4–7 s, hip lateral travel ±0.06–0.10 units over 0.8–1.2 s, feet planted |
| Head looks | every 3–6 s, yaw ±0.35 rad, pitch ±0.12 rad, hold 0.6–1.2 s, ease in/out |
| Blink | 0.10–0.14 s, every 2.8–5.5 s, per-actor phase |
| Arm micro-sway | ±0.03–0.05 rad at breath frequency, opposite phase per arm |
| Role gesture | every 6–12 s per NPC, 1.5–3.0 s, returns to neutral |
| Idle↔walk blend | smoothstep over speed 0–1.5 units/s |
| Walk stride length | 1.1–1.4 units per full cycle, phase from distance travelled |
| Walk bob | 0.05–0.09 units at 2× stride frequency |
| Run/sprint lean | torso pitch 0.08–0.16 rad at full sprint |
| Turn lean | roll into turn, max ~0.10 rad walk, ~0.18 rad scooter |
| Emote blend | 0.15–0.25 s in/out; wave/dance durations ~1.8 s (current) |

### 5.2 Lighting, materials, camera

| Parameter | Starting target |
|---|---|
| Tone mapping | ACES Filmic, exposure 1.00–1.15, then palette-match to reference |
| Sun/hemisphere | re-tune after ACES; shadowed side readable, not grey |
| Shadow map | 1024 desktop / 512 low-end; ortho ±18; bias/normalBias tuned per capture |
| Fog | horizon-matched colour; start very subtle, verify far side of planet |
| Outline (if used) | characters/hero props, hull scale 1.02–1.035, warm dark colour |
| Blob shadow | radius ~0.9× character width, opacity 0.25–0.35, soft edge |
| Camera FOV | 50–55° walk; +3–6° at scooter top speed; no FOV change on tractor |
| Camera back/height | walk ~9.6/5.4 (current) as baseline; scooter 11–13 back; tractor 11–12 back, 6.5–7.5 high |
| Look-ahead | velocity × 0.30–0.40 s, clamped to ~3.5 units |
| Character frame height | measure from reference; record % at rest and at speed |
| Occlusion pull-in | min camera distance ~3.5 units, pull-in fast, release slow |

### 5.3 Vehicles (top speeds retained from current build as baseline)

| Parameter | Walk | Cycle | Scooter | Tractor |
|---|---|---|---|---|
| Top speed (units/s) | 7.2 (sprint ~10.4) | 11.5 / 12.6 | 13.6 road / 8.2 field | 6.4 |
| 0→top time | ~0.6 s | ~2.5 s | ~1.2 s | ~5.0 s |
| Top→stop braking | ~0.4 s | ~1.2 s | ~1.0 s road, longer field | ~2.0 s, long roll-out |
| Max yaw rate at speed | n/a (turn in place) | ~140°/s low, ~70°/s top | ~200°/s low, ~90°/s top | ~45°/s |
| Steering response lag | — | ~0.12 s | ~0.06 s (twitchy) | ~0.35 s (heavy) |
| Grip (velocity→heading align) | instant | medium | low-medium at speed, field lower | high, pushes straight |
| Lean in turn | slight | up to ~0.22 rad | up to ~0.30 rad | body roll opposite, ~0.06 rad |
| Suspension | — | small, fast | medium, road-smooth/field-busy | large travel, slow, jolty |
| Collision speed loss | stop | 40–70% | 50–80% + wobble | 10–25% small props, stop at buildings |
| Sprint | yes | pedal boost | no (throttle) | never |

Proof for "heavy vs twitchy" is timed runs and captured frames (Section 8),
not these numbers alone: e.g. tractor 0→top and turning-circle captures vs
scooter same course, with speed/steer overlay from the debug harness.

### 5.4 Performance budget (starting targets, verify on real devices)

| Metric | Target |
|---|---|
| Frame rate | 60 fps desktop; ≥30 fps sustained on mid Android |
| Frame time p95 | ≤16.7 ms desktop; ≤33 ms mid Android |
| Long frames | no frame >50 ms during normal play (excluding load) |
| Pixel ratio | cap 1.6 current; consider dynamic drop to 1.25/1.0 under load |
| Draw calls | record baseline first; outlines/textures must not double it |
| Shadow map | 1024 max; single shadow-casting light |

## 6. Sync-ready courier state design

One state shape drives local player, wanderers-as-fakes, and remote couriers.
Animation and vehicle visuals are pure functions of this state + dt, so remote
replay cannot diverge in kind, only in timing.

```js
// CourierState — versioned, transport-agnostic
{
  v: 1,
  id: "room-scoped id",
  seq: 1234,              // monotonically increasing per sender
  tSend: 0,               // sender clock ms (for interpolation buffer)
  pos: [x, y, z],         // unit normal on sphere (quantize on wire)
  heading: 0.0,           // radians in tangent basis defined below
  vel: [x, y, z],         // tangent velocity vector, units/s
  speed: 0.0,             // |vel|, convenience for animator
  anim: "idle|walk|run|ride|emote",
  walkPhase: 0.0,         // accumulated, radians; remote may derive from speed
  idleSeed: 0,            // per-courier idle variation
  emote: null,            // {id:"wave|dance|spin", startSeq} or null
  outfit: {kurta:0, pagdi:0, bottom:0, shoes:0, skin:0, style:0}, // palette indices
  vehicle: null,          // {type:"cycle|scooter|tractor", steer:0, wheelPhase:0, lean:0}
  carry: null             // carry-item id or null (prop + pose only)
}
```

Tangent basis convention (must be identical on every client): for normal `n`,
define reference tangent `east = normalize(cross([0,1,0], n))` (fallback near
poles), `north = cross(n, east)`; heading vector =
`east*sin(heading) + north*cos(heading)` or equivalent fixed formula. Document
it in code next to `moveOnSphere`/`orientOnSphere` and unit-test round-trip
heading→vector→heading at several lat/lon including near-pole.

Transport profile (when transport exists): send state 10–15 Hz and on emote/
vehicle/outfit change; render remotes from a 100–150 ms interpolation buffer;
extrapolate max ~250 ms then ease to idle; snap only on teleport-scale error.
Quantize normal (e.g. octahedral 2×16-bit) and heading (16-bit) if bandwidth
matters; at ≤10 couriers, plain JSON at 10 Hz is acceptable for v1 — measure.

Local architecture changes:

- `createCourierActor({id, outfit, isLocal})` → `{group, joints, animator, state}`.
- Local input writes into local actor state via the vehicle model (Phase 4);
  renderer/animator read state only. No animation code reads `keys`/`dragVec`.
- Wanderers become actors with an AI driver writing the same state; NPCs are
  actors with fixed position + idle/gesture driver. Baraat/defenders likewise.
- Emotes become state transitions with start seq/time, replacing
  `emote`/`emoteUntil`/`spinUntil` wall-clock globals.
- Outfit changes write palette indices into state; mesh materials update from
  indices. Unlocks remain local progression gating which indices are selectable.

## 7. HUD layout fix (summary)

Rebuild HUD as grid regions with explicit priority and fixed-height slots
(Section 4 Phase 6). Acceptance is visual: worst-case capture (carry + timer +
balance + challenge + toast + dialogue available) at 360×640, 390×844, and
desktop with zero overlaps and zero clipped text. Keep the paper/handwritten
style; this is layout, not rebranding.

## 8. Verification plan — screenshots, video, FPS

### 8.1 Capture discipline

- Every capture: ISO timestamp in filename, sidecar note with build identifier,
  viewport/device, pixel ratio, scenario hook parameters, seed, and FPS summary
  for the capture window. Worst frame first in every report to Ratin.
- Reference and our game captured at matched viewport/aspect where possible;
  side-by-side frames for title, idle close, walk, village vista, vehicle turn.
- Video clips (not only stills) for anything timing-based: idle ≥8 s, walk
  start/stop, turn, each vehicle 0→top→brake and a slalom/turn, camera
  occlusion pass, emote, other-courier pass (once transport exists; loopback
  fake-remote before that).

### 8.2 The five proof frames (worst first)

1. **Worst**: small-phone HUD worst case (carry + meters + challenge + toast)
   with player + NPC idle in frame — must show no overlap, no frozen pose.
2. Camera occlusion: player behind haveli corner, camera pulled in, player visible.
3. Idle close: player + quest NPC at rest, breathing/weight-shift readable
   (pair with 8 s video; still shows pose, video proves life).
4. Tractor: mid-turn on dirt/field at speed, body roll, wheels rotated,
   rider seated, dust/suspension readable; overlay speed/steer.
5. Scooter: mid-turn on road at speed, lean, front wheel steered, camera
   pulled back; overlay speed/steer. (Cycle frame as sixth if needed.)

Plus title frame and village vista for look/relight comparison.

### 8.3 FPS note (measured, not vibes)

Report per scenario (title orbit, village walk, field tractor, scooter road,
baraat/festival, 10-courier loopback): duration, mean FPS, frame-time
p50/p95/p99, worst frame, count >33 ms and >50 ms, draw calls, triangles,
pixel ratio, viewport, device/browser. Raw intervals recorded before dt clamp
(Phase 0). Software-WebGL audit numbers must be labelled as such and never
presented as device performance.

### 8.4 Regression checks

Quest flow completable end-to-end (7 deliveries + finale), all 5 challenges
start/finish, vehicle mount/dismount at both parking spots, cycle unlock/tier,
spill + recovery, dialogue choices, pause/settings/relaxed/big-text, reduced
motion, keyboard + pad + drag input, resize/orientation change, title→play→
end→wander/again. No new console errors. Existing audits under
`audits/` are the baseline capture set; do not delete them.

## 9. Risks and decision gates

1. **Multiplayer transport (blocking decision).** Static artifact, no server.
   Day-one couriers need a hosted realtime relay/room service or runtime change.
   Sync-ready local work (Phases 0–1, 4–5.1) must not wait for this decision;
   promising live couriers before transport exists would repeat the v1 mistake.
2. **Single-file layered code.** 1,999 lines, monkey-patched functions
   (`syncStats`, `startChallenge`, `updateChallenge`, `doBump`), duplicate
   `unlocked` declaration (L973/L1068), duplicate `id="emotes"`, duplicate
   cycle-button listeners, dual cycle state (`riding` vs `vehicle`). The feel
   pass should fold patches and collapse dual state as it touches each area;
   a big-bang rewrite risks losing working quests/challenges.
3. **Performance on cheap phones.** Outlines, bigger shadow maps, textures,
   blob shadows, and 10 animated couriers all cost. Phase 0 budget + per-phase
   FPS notes are the guardrail; quality scaling (shadow size, pixel ratio,
   outline on/off) should be automatic, not a settings burden.
4. **Exact-match expectation.** Capture can match composition, timing, palette,
   and motion metrics; it cannot ethically or practically clone Abeto's art.
   Keep Sarsonpur original and show side-by-side evidence of feel parity.
5. **Sphere/camera edge cases.** Tangent basis near poles, camera occlusion
   solver stability, heading wrap, interpolation across the sphere seam —
   test at extreme lat/lon, not only the village centre.
6. **Vehicle control feel on touch.** Analog drag throttle + steering geometry
   can feel worse than the current instant direction if tuned only on keyboard.
   Verify pad/drag/keyboard separately in captures.
7. **Scope creep.** New content (quests, areas) is explicitly not the fix.
   Preserve deliveries/mini-games/unlocks; spend the pass on idle, light,
   camera, vehicle physics, couriers, HUD, and proof.

## 10. Builder handoff checklist

- Work through web-artifact tools only (per `AGENTS.md`); do not hand-edit
  `.space-build/`, do not `bun run build`.
- Order: Phase 0 harness → Phase 1 idle/rig/state → Phase 2 relight/surfaces →
  Phase 3 camera (+ Phase 6 HUD) → Phase 4 vehicle physics → Phase 5 loopback
  couriers → transport integration when decided.
- After each phase: five-frame worst-first capture set + FPS note + regression
  smoke (Section 8). Do not stack all phases then capture once.
- Replace Section 5 targets with measured reference values as capture analysis
  arrives; cite capture timestamps next to each replaced number.
- Keep emotes-only social, no nameplates/chat, rooms ≤10, solo fallback.
- Report blockers plainly (especially transport and device FPS) with evidence,
  not adjectives.
