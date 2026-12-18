# Team B Expert 12/15 — Camera: highway speed, interior, enter/exit, dialogue, collision, FOV, proof frames

Audited: `game/index.html` at git `3399a1d` (r50) / build stamp r51-teamA
(file changed under me during audit — line numbers ±, function names stable).
Scope: audit + numeric proof + patch spec. **No main-file edits** (30 agents
share one 8.8 MB file; director integrates). Fresh headless capture was
attempted and timed out under multi-agent CPU contention (see §7) — visual
evidence below is from existing r31/r33 proof frames, labelled as such.

## Verdict in one line

The chase/dialogue/collision camera is already the strongest system in the
game; what is missing for the new direction (bigger map, highway, enterable
houses, GTA missions) is: **(1) any interior camera at all, (2) highway-speed
look-ahead/framing (current look-ahead is 0.14 s of travel), (3) authored
enter/exit framing, (4) a dialogue collision hard-guard, (5) proof hooks that
can actually photograph the driving camera** (`?shot=` disables it).

---

## 1. Measured current state (computed from live code, not adjectives)

`GTA_CAM` + `gtaChaseTarget` (L16474–16505), tops from physics table
(cycle 32, scooter 68, auto 58, tractor 36, pickup 82, truck 68 km/h).
FOV in code is **vertical**; horizontal derived. Wheel zoom = 1.0.

| Vehicle | 0% dist/vFOV | 50% km/h, dist, vFOV, hFOV 16:9 | 100% km/h, dist, vFOV, hFOV 16:9 | look-ahead @top |
|---|---|---|---|---|
| cycle | 4.40 m / 46° | 16, 4.73 m, 48.0°, 76.7° | 32, 5.72 m, 54°, 84.3° | 1.42 m = 0.16 s |
| scooter | 4.80 / 50° | 34, 5.16, 53.5°, 83.7° | 68, 6.24, 64°, 96.0° | 3.02 m = 0.16 s |
| auto | 6.20 / 50° | 29, 6.67, 53.0°, 83.1° | 58, 8.06, 62°, 93.8° | 2.58 m = 0.16 s |
| tractor | 6.80 / 47° | 18, 7.31, 49.2°, 78.4° | 36, 8.84, 56°, 86.8° | 1.60 m = 0.16 s |
| pickup | 8.20 / 52° | 41, 8.81, 55.5°, 86.2° | 82, 10.66, 66°, 98.2° | 3.20 m (cap) = **0.14 s** |
| truck | 9.00 / 52° | 34, 9.67, 55.0°, 85.6° | 68, 11.70, 64°, 96.0° | 3.02 m = 0.16 s |

Foot: vFOV 42° fixed → hFOV 68.6° @16:9 but **24.4° @9:16 portrait**
(driving adds +5° portrait, dialogue goes to 52°; foot does neither).
Dialogue: vFOV 36° landscape (h 60°), 52° portrait (h 30.7°).
Camera near 0.1, far 450 (L11345); fog FogExp2 0.0042 (L17500) ⇒ ~10%
visibility at ~550 m — far plane/fog will cap highway vista on a bigger map.

What is already good (keep, do not rebuild): critically-damped yaw spring
with rate cap + substepping, slip/steer-lead desired yaw, reverse swing after
0.45 s, free-look grace (1.4 s fast / 2.5 s slow), asymmetric dist/FOV
smoothing (stretch faster than recover), jump pullback + landing thump,
surface whisper, OBB+cylinder+sphere collision with soft/hard split,
4 cm soft hysteresis, hard guard against lerp-chord wall penetration,
dialogue two-shot with panel-measured composition and locked side sign.

## 2. P0 — Highway-speed camera (pickup 82 km/h today; faster on new map)

Problems, worst first:

1. **Look-ahead is time-blind.** `lookT=clamp(speed*0.16,-1.4,3.2)` gives
   0.16 s of travel at every speed and hits the cap exactly where it matters
   (pickup top). At highway speed the player steers by what is 1–2 s ahead;
   the camera must bias the frame forward, not just widen it.
   Fix: `lookT = clamp(speed*0.42, -1.6, 9.0)` for pickup/truck/scooter/auto
   (per-vehicle `lookK` in GTA_CAM: cycle/tractor 0.22, others 0.42), and
   raise focus height slightly with speed (`focusH += 0.35*s2`) so the road
   vanishing point sits in the upper-middle, vehicle in lower third.
   Gate: at 82 km/h, look-ahead ≥ 8 m (0.35 s) and a road sign 60 m ahead
   is inside the frame centre-third in the proof frame.
2. **FOV gain is doing all the speed work and overdoes it on 16:9.**
   66° vertical = 98° horizontal: edge stretching, village props smear.
   GTA/Racing feel comes from FOV + distance + look-ahead + pitch together.
   Fix: cap vFOV at 60° landscape (h ≈ 91°) / 68° portrait, move the removed
   gain into distance stretch (0.30 → 0.42 for pickup/truck) and look-ahead
   above. Scooter keeps more FOV (open vehicle, speed sensation) — cap 62°.
3. **Yaw spring rate cap 1.7 rad/s** ⇒ a 90° recentre takes ≥0.92 s at any
   speed; in a fast left-right (highway lane change / drift catch) the camera
   is still swinging from the first input during the second. Fix: maxRate
   scales with speedFrac: `1.7 + 1.1*sf` for pickup/scooter/auto, tractor/
   truck stay heavy (1.7 + 0.5*sf). Keep airborne ×0.35 damping.
4. **No speed-sensitive pitch floor protection:** effPitch can go to −0.02
   (camera below focus height looking up) when the player drags pitch down
   then accelerates — at speed this puts the horizon at frame top and the
   road disappears behind the vehicle. Fix: effPitch min = 0.06 + 0.10*sf
   while engaged; free-look still allowed when parked/slow.
5. **Far plane 450 + FogExp2 0.0042** will grey-out a highway vista before
   landmarks read (new map direction). Fix with map team: far 900, fog
   density ~0.0022, and re-check depth precision (near 0.1/far 900 is
   1:9000 — acceptable; interior mode raising near helps, §3).
6. HUD obstruction is part of camera feel: r33 pickup-driving proof frame
   (640×360) shows objective + mode picker + toast + prompt + hint + speedo
   covering the top ~55% and bottom ~30% — the road ahead is a letterbox
   slit. At highway speed, fade objective/picker/hint to 0 after 3 s of
   sf>0.6 (keep speedo + prompt), restore on slow/stop/dialogue.

## 3. P0 — Interior camera (does not exist; KeyV is free)

No first-person/hood/dash view anywhere; `KeyC` = mouse-look toggle,
`KeyV` unbound. GTA target needs V-cycle: **chase → close chase (dist×0.62)
→ hood → interior → chase**, touch: long-press speedo or a CAM button.
Per-vehicle eye points from existing seat/grip anchors (vehicle-local,
nose −Z; pelvis/grips L10909–10927, VEH_DEF seatY/seatZ L14047–14060):

| Vehicle | Eye (local x,y,z) | Notes |
|---|---|---|
| cycle | (0, 1.52, 0.42) | over bars; hide hero head/pagdi only |
| scooter | (0.15, 1.48, 0.10) | pelvis x offset is real (0.153) |
| tractor | (0, 2.02, 0.46) | wheel + bonnet in lower frame = the shot |
| auto | (0, 1.28, −0.10) | duck canopy; A-pillars frame it |
| pickup | (0.42, 1.42, 0.55) est. | **no DEFS entry (cab-hidden)** — measure from GLB seat/wheel nodes before shipping; hero currently invisible in cab |
| truck | (0.47, 1.78, −1.54) | pelvis (0.468,1.19,−1.62) +0.59 eye |

Rules: interior vFOV 58° landscape / 66° portrait (dash in lower fifth,
not half the screen); near plane 0.05 in interior/hood only (restore 0.1
outside — depth precision); look = heading + steer lead (steer×0.35) +
drag/mouse-look yaw/pitch clamped ±0.9/−0.45..0.35 rad with spring return
to centre over 1.2 s after release; roll = vehicle roll×0.55 (full roll
nauseates, zero roll feels dead); vibration = existing surface whisper
×2.5, landing thump ×1.5; **no collision raycast in interior/hood** (eye is
inside the vehicle box by design — must bypass camRayLimit/hard guard or it
will slam to useT 0.22); hero visibility: hide head+pagdi meshes (or whole
hero in cab vehicles, keep arms/wheel visible — arms are the interior shot,
and Ratin's current complaint is thin arms, so interior proof frames double
as arm QA). Blocker to verify first: pickup/truck cab interior geometry
quality (dash, wheel, pillars) — if the GLB cab is a shell, hood cam ships
first and interior waits for interior assets; do not ship a camera inside a
hollow box.

**House interiors (new direction):** same mode system, foot variant:
door trigger → 0.35 s fade or dolly-through-door (never clip through wall
with collision on), interior foot preset dist 2.4 m (wheel 1.6–3.6), vFOV
52° (42° is claustrophobic indoors; portrait hFOV 24° is unusable),
pitch clamp −0.05..0.55, roof/upper-wall fade or hide when camera inside
footprint, collision boxes become *room* boxes (camera clamped inside,
min useT 0.35, lift disabled), dialogue inside uses same two-shot with
dist cap = room diagonal. Exit restores pre-enter camYaw/pitch/dist/FOV.

## 4. P1 — Enter/exit camera (state machine exists, camera ignores it)

`startEnter` sets `player.mode=v.id` immediately, so during approach+climb
the **driving** branch runs at speed 0: mountT swings yaw behind the vehicle
(omega 1.6, 3.5 s window) while the hero walks to the side and climbs —
the one moment worth watching is framed from behind the vehicle, hero
occluded by cab/bed for pickup/truck. Also `chaseCam.distSm=tgt.distT`
snaps distance on mount (pop), and exit keeps vehicle framing until settle
ends, then foot branch inherits whatever yaw resulted.

Fix: authored transition framing while `player.trans` is set:
desiredYaw = vehicle heading + side×0.85 rad (three-quarter from the
climb side), dist = clamp(vehicle halfL+2.6, 4.2, 7.5), focus = hero
position +1.0 m (not vehicle centre), FOV ease to 46°, collision still on
(soft entries ignored so the hero himself doesn't push the camera).
Blend in over 0.4 s at trans start, blend out to chase over 0.6 s after
trans ends (mountT then continues the swing to behind-vehicle — that part
is good). Remove distSm snap: initialise distSm from current camera
distance to focus. Same framing for exit (side = exit side) and for
vehicle-swap (exit framing → approach framing, no cut).

## 5. P1 — Dialogue camera (good; two holes)

Keep: three-quarter two-shot, panel-measured composition, locked side sign,
staging to 1.12 m, push-in, orbit inheritance on exit (r31 frame confirms
readable faces, correct headroom above panel).
Holes: **(a)** collision clamp `useT=max(1.7,allowed)` — if a wall is
<1.7 m behind the pair, camera is placed *inside* it; there is no hard
guard in dialogue (`updateCamera` returns before it). Fix: if allowed<1.7,
rotate camDir around the pair axis in 15° steps (both directions, keep
sideSign preference) until allowed≥2.2 or fall back to over-shoulder
(dist 1.7, TQ 0.9). **(b)** Exit FOV: foot branch lerps 36°→42° at rate 3
while camDist inherits two-shot distance (clamped ≥2.6) — combined dolly+
zoom reads as a lurch; ease camDist to 4.6 over the same 0.85 s instead of
inheriting raw. Also add speaker bias: look target shifts 0.12 m toward
current speaker, eased per line — cheap life, matches Messenger reference.

## 6. P1 — Collision (strong; edge cases)

1. `useT` floor 0.22 m puts the camera inside hero/vehicle geometry when
   backed against a wall (near plane 0.1 ⇒ screen-filling backface).
   camLift only compensates truck/pickup/tractor. Fix: floor 0.35 m +
   lift for all modes scaled by (1.2−useT), and fade hero/vehicle ink hull
   when useT<0.8 (hull is what fills the screen).
2. `camSoftPrev` hysteresis state is never reset on teleport/dialogue/
   vehicle-summon (`pickVehicle` moves the vehicle to the player) — first
   frames after a summon can inherit a stale soft limit from across the
   village. Reset camSoftPrev=1e9 wherever camColT=1e9 is set, plus in
   pickVehicle/dismount.
3. Own vehicle is excluded from colliders (correct for chase) but parked
   vehicles are hard boxes with top = CAM_VEH_H — camera can clip through
   a parked tractor's exhaust/canopy above box top; acceptable, note only.
4. Interior/house modes (§3) must not reuse this raycast unchanged.

## 7. Proof frames — what exists, what is missing, how to capture

Existing: r33 all-vehicle mounted/driving set and r31 dialogue frame
(`~/workspace/goals/ram-ram-daakiya-feel-pass/hidden_files/refine-2026-12-17/r33-allvehicle/`,
`.../files/proof-2026-12-17/`) — but r33 driving is 33 km/h village speed
with full HUD; **no frame anywhere proves highway-speed framing, interior,
or enter/exit**, because `?shot=` forces `driving=false` (L16521) and
42° FOV — shot hooks photograph a camera the player never sees.
Fix hooks first: `?shot=drive-pickup-80` (spawn on straight, phys.speed
preset, chase camera live, HUD on), `?shot=interior-<veh>`,
`?shot=enter-<veh>` (freeze trans at climb u=0.5), `?shot=dialogue-wall`
(NPC backed to Dakghar wall, proves §5a), `?shot=house-interior`.
Each proof frame must print `__b1.cameraInfo()` (already exposed: fov,
distT, kmh, speedFrac, yawErr, chase state, blocked) alongside the PNG —
numbers + frame or it didn't happen. Capture script:
`second-team/camera-proof/capture.mjs` (CDP, unique port/profile — note:
port 9333 was another agent's browser; never reuse shared ports).
My capture attempts this pass: WebGL-off title frame with wrong flags,
then CDP evaluate/capture timeouts at 70 s under 30-agent CPU contention
(load ~6.75 on 1.5 CPU) — **no fresh frame claimed**. Director should run
the five hooks above once, serially, after integrating §2–§5, worst frame
first: interior pickup (cab quality), enter-truck climb, dialogue-wall,
pickup 80 km/h HUD-faded, portrait foot (24° hFOV) before/after.

## Priority order for director

1. §7 shot hooks (unblocks all proof) → 2. §2.1/2.2/2.6 highway look-ahead,
FOV cap, HUD fade → 3. §3 hood+interior (verify cab geometry first) →
4. §4 enter/exit framing → 5. §5a dialogue hard guard → 6. §6.1/6.2 →
7. house-interior preset when enterable houses land.
