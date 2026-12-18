# Specialist 15/15 — Top-games comparison audit (GTA / Forza / Messenger)
Build audited: r31 (git 45c55cd). Method: code audit of game/index.html (physics module ~L10100+, driving pose, mount/camera/input) + Ratin's r31 playtest notes. No index edits made.

## Verdict in one line
The physics *core* is already better than most web games (120 Hz substeps, per-wheel raycast suspension, Ackermann steer, surface mu/brake factors, weight transfer, trolley articulation). What separates it from GTA/Forza feel is not the integrator — it is **input mapping, breakaway behaviour, camera, transitions, and feedback (sound/dust/skid/shake)**. Messenger still wins on character life and dialogue presentation; we win on nothing yet in driving *feel* despite good numbers.

## Scorecard (feel, not features) — ours vs reference
| Dimension | GTA V | Forza Horizon | Messenger | Ours r31 | Gap cause |
|---|---|---|---|---|---|
| Steering feel | 9 | 9 | n/a | 5 | Binary A/D, no analogue curve, steer return same rate feel |
| Handbrake/drift | 9 | 8 | n/a | 1 | Space = full brake only; no rear-axle breakaway state |
| Weight/braking | 8 | 9 | n/a | 6 | Numbers right, no dive feedback loop (camera/sound) |
| Suspension/jumps | 8 | 9 | n/a | 4 | Wheel visual travel unclamped vs arch; airborne = no pitch control |
| Enter/exit | 9 | n/a | 8 (mounts) | 2 | Instant teleport mount/dismount, vehicle summoned to player |
| Hands/feet on controls | 7 | 6 (cockpit) | 8 | 5 | IK exists; only cycle/auto live anchors; pickup grips estimated |
| Vehicle colour/material | 9 | 10 | 8 | 4 | Regex tint multipliers flatten to sand/solid |
| Camera at speed | 9 | 9 | 8 | 4 | Fixed FOV 42, no pullback/look-ahead/shake |
| Sound | 9 | 10 | 7 | 1 | No engine/tyre/surface audio layer found in driving path |
| Character idle/life | 7 | n/a | 10 | 6 | Breath/shift exist; hands idle, no cloth/secondary lag at scale |
| Dialogue presentation | 8 | n/a | 10 | 7 | Two-shot exists; cast style gap remains worst frame |
| World life/traffic | 10 | 8 | 9 | 3 | Loopback couriers only; no traffic/pedestrian reaction to driving |
| HUD speed feedback | 7 | 9 | 6 | 4 | km/h text in prompt only; no dial/gear/RPM |

## Prioritized patch list

### P0 — feel blockers (do first, in this order)
1. **Space = handbrake/drift, not brake.** Add `handbrake` input to stepVehicle: rear wheels lock (spin→0, rear mu ×0.35 longitudinal, lateral grip rear ×0.45), yaw authority up, slip clamp raised 0.6→0.95 rad while held, countersteer (steer opposite slip) recovers grip progressively. S remains service brake/reverse. Per vehicle: cycle/scooter = rear brake slide (lean-coupled), auto/pickup/truck = classic drift, tractor = weak (heavy, mostly slows + slight tail step on dirt). Gate: pickup at 40 km/h, Space+A 0.6 s → slip angle 25–40°, recoverable with countersteer, no spin-out >70° unless held >1.5 s.
2. **Analogue steering curve.** A/D ramp 0→1 in ~0.28 s with ease-out, release return ~0.18 s; steer lock already speed-sensitive — add low-speed extra lock for U-turns and high-speed damping. Gamepad/touch joystick already analogue: use magnitude, don't binarize. Gate: slalom at 30 km/h without full-lock oscillation.
3. **Camera speed response.** FOV 42→50 scaled by speed/topSpeed, camDist +1.2 m at top speed, look-ahead into steer/slip direction (offset yaw by slip×0.5 — GTA drift camera), landing/brake pitch nudge, tiny shake ∝ surface roughness×speed. Gate: drift reads on camera before HUD.
4. **Enter/exit transitions (GTA grammar).** 0.9–1.4 s authored blends: walk-to-door/side → hand on handle/seat → swing leg → settle; reverse on exit; vehicle must be stopped-ish (<3 km/h auto-brake assist instead of hard refusal at 1.2 m/s); remove/soften 1–7 teleport-summon (keep for playtest but fade+place at distance, never pop beside player). Character scale locked 1.70 m in all seats — audit seatY per vehicle so pelvis/eye height consistent.
5. **Wheel-vs-body clamp (tyres above body on jumps).** Visual wheel Y = clamp(compression−static, −droop, +travel) per vehicle with arch clearance; when airborne (contact=false) wheels droop to full extension and stop rising into body; chassis pitch in air from accel/brake input (Forza air control, subtle). Gate: bridge/ramp jump frames — no tyre above arch line, landing compresses then settles ≤1.4 s.

### P1 — realism layer
6. **Hands/feet truth.** Live grip anchors for ALL vehicles (scooter/tractor/pickup/truck currently DEFS-estimated, pickup cab-hidden guess). Fingers wrap: hand orientation from grip axis, not just wrist position; steering wheel/bar rotation drives hands (already steer node — verify no lag). Cycle: pedal cadence from speed + crank torque bob; feet flat on pedals through full circle. Gate: hand-grip error <0.02 m measured in debug, all vehicles, full lock both ways.
7. **Realistic vehicle colours.** Kill sand/solid flattening: per-part material rules (paint clearcoat-ish low rough + env reflection, black trim, chrome, glass, tyre sidewall, rust/dust only on lower panels via vertex/UV gradient), keep original GLB textures dominant, tint only as ±10% variation. Gate: side-by-side screenshot vs Sketchfab source — same hue family, visible panel variation.
8. **Per-vehicle character.** Already param'd (mass/mu/zeta/top/brake) — differentiate *feel*: tractor torque crawl + gear steps + vibration; scooter twitchy (fast steer, lean); cycle human power curve + coast; pickup body roll + rear step-out under power; auto inside-rear lift (exists) + putt-putt. Add gear/RPM model feeding sound + tiny accel steps. Gate: blind identification by driving feel alone.
9. **Feedback pack.** Engine audio (RPM×load), tyre scrub ∝ slip, surface noise (paved/dirt/mud/ford), brake squeal near lock, suspension thumps, dust spray from driven wheels on dirt ∝ slip, skid marks on paved, splash in ford. This is 30% of GTA/Forza feel for 5% of code.
10. **Collision response.** Currently resolveColliders positional; add impact: speed loss ∝ normal velocity, yaw kick, camera shake, scrape sound, NPC/courier flinch, prop knock-over. No damage model needed — reaction is enough.

### P2 — Messenger parity / world life
11. **Character best pass.** Idle: hands doing something (satchel strap, gamchha adjust, weight shift with foot replant), cloth lag on kurta hem/gamchha, look-at targets, blink. Walk: heel-toe + arm swing already IK — add turn-in-place steps, slope lean, start/stop anticipation. Dialogue two-shot: cast cohesion (same cel/ink grade hero↔NPC), nameplate/transcript polish.
12. **Living village.** Couriers/NPCs react to horn/near-miss, animals scatter, parked vehicles vary colour/angle, ambient traffic on main road (even 2–3 slow vehicles transforms driving feel — overtaking!). Multiplayer still needs relay; don't fake it.
13. **HUD.** Speed dial bottom-right (Forza), gear letter, minimap route line to objective (GTA), vehicle name card on enter. Keep mobile stack compact (r30/r31 gains).
14. **Smallest details.** Brake lights, indicators when steering at junction speed, headlight at dusk, mirrors, number plates, mudflaps, exhaust puffs (tractor/auto), chain/bell on cycle (ring = horn), kickstand lean when parked, door/seat creak. Each is cheap; together they read "professional".

## What NOT to copy
- GTA violence/wanted systems, Forza festival UI gloss, Messenger globe — none fit Sarsonpur. Copy *grammar* (transitions, camera, breakaway), keep rusty ink-cel identity.
- Don't add vehicles/assets until P0 lands; r31 direction is refinement of existing.

## Verification gates for the shift (evidence, worst-first)
- Drift test strip numbers + capture: slip angle, recovery, per vehicle.
- Jump frames: tyre/arch clearance measured, landing settle time.
- Enter/exit capture per vehicle, hand-grip error debug readout.
- Colour side-by-sides vs source for tractor/pickup/scooter.
- FPS on real device still unverified (SwiftShader only) — label as such.
