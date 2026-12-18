# Team B expert 13/15 — QA / scripted proof plan (worst-first)

Scope: plan + audit only, **no index edits**. Audited r50
(`__RRD_BUILD="r50-2026-12-17-hero-idle"`, git `3399a1d`, repo/ts-spaces
index identical md5). Covers: highway, interior, mission, sound telemetry,
driving numbers, screenshots worst-first, gates.

Context: Ratin rated r50-era build ~4/100 on 2026-12-17 evening and
directed 24 h, two teams of 15: bigger map, off-road/highway, enterable
houses with interiors, GTA-style missions, per-vehicle sound matched to
acceleration, racing-grade driving. This plan is the proof net for that
push — every new feature lands with its worst-first shot + gate below, or
it isn't done.

## 0. Reality check first (what does not exist yet)

- **No highway** in r50 (zero matches). Fastest proof surface today = ring
  road / main road (z=48 test strip, bridge x=8). Highway scenes below are
  written so they activate the day a highway segment lands; until then run
  the ring-road equivalents and label them as such — never caption a ring
  road frame "highway".
- **No enterable interior** (buildings are facades + modelled volume behind
  openings). Interior proof today = Dakghar-kirana/shop threshold, chaupal
  platform, pickup bed/cab. True interior scenes are gated on that feature.
- **Sound cannot be proven via `?shot=`**: `audio()` returns early when
  `Q.get("shot")` (L17769ff), and AudioContext needs a gesture. Any
  "sound verified" claim from a shot-hook run is false by construction.
- **Python Playwright is not installed** in this VM (`ModuleNotFoundError`);
  browsers are cached (`~/.cache/ms-playwright/chromium-1259`). Proof runs
  need `pip install playwright` first or they fail at import, not at game.

## 1. Existing harness — reuse, don't rebuild

| Piece | Where | What it already proves |
|---|---|---|
| FEEL panel + `__feelReport()` (`rrd-feel-report/2`) | L17103–17455 | build, assets n/26, device/GPU validity, frame p50/p95/p99 + true 5%/1% lows, draws/tris window p50/p95/max, draw gate p95≤220, live vehicle (steer/pitch/roll/slip/contact/per-wheel compression), live brake auto-measure |
| Deterministic test strip `__feelTestStrip()` | L17094–17118 | all 6 vehicles: launch, top km/h, coast, brake paved/dirt + ratio + dive, U-turn R + gate, slalom gates/err, bump contact%/max compression vs travel, settle s; self-checks `deterministic` (scooter re-run byte-equal) and `liveStateRestored` |
| Guided live test `dbgGuided()` | L17122–17155 | expected SIM numbers vs live on real GPU, ±15% brake, dirt ratio ≥1.35, U-turn +10%, FPS 5% low ≥30, draws p95 ≤220, REAL GPU required |
| `?shot=` hooks | L15374–15460 | opening, dialogue, each vehicle (mounted, moving, z=48), vista, road, shop, shopsun, yadroa/f, bankwest/east/south, yadrolow, bridge, canal, mainbridge, chaupal, behind/side, herofront/side/back, walk; `?hud=0` hides HUD/speedo |
| `__b1` hooks | L17443–17454 | scene/camera/renderer/player/vehicles/npcs/quest, colliders + camBoxes/cyls/spheres, `cameraInfo()`, `chaseInfo()`, `state()` |
| Sound telemetry (partial) | L17894, L17899 | `__r43={id,surf,hz,eng,spd,squeal}` @4 Hz; `__r36Sound()` = on/gesture-needed. Engine/tyre/crunch/splash/chain/squeal/wind/rustle/bird/moo all synthesised, compressor + master 0.8 |
| `proof_r31.py` | goals hidden_files/refine-2026-12-17 | Playwright + CDP screenshots, timestamped filenames + `capturedAtUtc`, per-shot state/render/numeric camera-clearance probe (inSpheres/inCyls/inCamBoxes), checks[], FEEL block, exit 0/1/2, `--only/--dry-run/--game/--prefix`. Scenes: opening/dialogue/cycle-mount (real E)/tractor-bridge/scooter/canal/fields/trees/camera-prop |

Known harness limits to design around:

1. **SwiftShader slow-motion**: dt clamped 0.05 s/frame, load+settle
   ~2.3 min/scene (r31 smoke) → full set 25–40 min. Never drive for fixed
   wall time; poll sim state (`drive_until` pattern). FPS from headless is
   INVALID by design (`fpsMeasured=null` unless real GPU) — draws, tris,
   assets, errors, camera clearance, SIM numbers are valid.
2. **One load per scene** in proof_r31 — the dominant cost. New scenes
   should batch multiple shots per load (teleport + key input in-page)
   wherever the shot hook isn't required.
3. Legacy scene (`?scene=legacy`) has its own FEEL/`__qa`/autorun — never
   quote legacy numbers for the live game.
4. No analyser tap, no mission/quest driver, no input-timeline recorder,
   no screenshot diffing. Those are the additions in §4.

## 2. Worst-first screenshot script

Order = expected ugliest/most-likely-broken first, so a truncated run still
shows the worst. Every shot: timestamped filename, `capturedAtUtc`, state,
render block, camera-clearance numeric, console/page errors (proof_r31
record shape). Capture **in motion** (speed > 0 in record) for driving
shots — a parked frame proves nothing about feel. Two variants where noted:
HUD on (what Ratin sees) and `?hud=0` (asset truth).

### A. Highway / high-speed (ring-road equivalents until highway exists)
1. `hw-top-pickup` — pickup at ≥90% top km/h, chase cam, HUD on. Worst
   case for camera pullback/FOV, horizon/field checkerboard, pop-in.
2. `hw-top-truck-side` — truck top speed, side cam: paint/tyres/arch gap,
   wheel spin readability.
3. `hw-drift-entry` / `hw-drift-recover` — Space+A at ~40 km/h pickup,
   shot at peak slip (poll `driftAngleDeg` 25–40°), then countersteer
   recovery frame. Gate numbers in §5.
4. `hw-brake-dive` — full S brake from top speed, side cam at max pitch;
   brake lights lit, nose dive visible, no tyre/arch poke.
5. `hw-jump-land` — bridge/ramp crest airborne (contact=false) + landing
   compression frame. Tyre must not rise above arch line.
6. `hw-overtake-npc` — pass a loopback courier/NPC at speed: near-miss
   reaction, camera clipping check (numeric probe must be 0/0/0).
7. `hw-night-or-dusk` (if/when time-of-day exists) — headlights, lamp
   segments, plate readability. Skip until feature lands.

### B. Interior / threshold
8. `int-shop-threshold` — at Dakghar-kirana door, looking in: interior
   volume darkness, no white/washed walls, Seth ji visible, prompt shown.
9. `int-chaupal-platform` — on platform (`?shot=chaupal` exists): pillar
   camera clearance, roof underside, NPC cast cohesion.
10. `int-pickup-bed` — rear three-quarter into bed (r49 maroon ribbed
    walls/floor, arch humps): no tread poke-through, no flat red.
11. `int-cab-hands` — pickup/auto seated, full lock both ways: hands on
    wheel/bar, grip error readout (`__hands07`), hero scale 1.70 m in seat.
12. `int-enter-exit-mid` — mid-transition frame per vehicle (walk-to-door →
    settle): no teleport pop, leg swing, hand on handle/seat.
13. (When true interiors land) `int-room-enter`, `int-room-360`,
    `int-room-exit` — door swing, collision, camera inside room without
    wall clip, light change in/out, mission NPC inside.

### C. Mission / quest chain (7 quests, L14497)
14. `mis-q1-dialogue` — shopkeeper two-shot (`?shot=dialogue`): authored
    side angle, both characters, nameplate + transcript, cast style gap
    judged here first.
15. `mis-objective-hud` — worst-case HUD stack: objective + carrying +
    challenge + toast + speedo + picker, desktop and mobile portrait.
16. `mis-deliver-dadi` — arrival prompt + completion toast + objective
    advance (quest idx increments in record).
17. `mis-tractor-crates` — quest 5 haul: crates visible, tractor loaded
    pitch/sag, chaupal drop prompt.
18. `mis-round-complete` — quest 7 finish: "Poora round" toast, free-roam
    objective text, no stuck marker.
19. `mis-wrong-vehicle` — attempt delivery on foot/wrong vehicle: salah
    hint correct, no soft-lock.

### D. Character / world regression (keep from r31, after A–C)
20. opening, cycle-beside + cycle-mount-ride (real E key), tractor-bridge
    mid-deck + exit, canal, fields (wheat/mustard), trees (neem/peepal/
    kikar), camera-prop (trunk/canopy/roof/pillar/recovery), herofront/
    side/back idle (r50 arm IK), walk cycle mid-stride.

## 3. Scripted sequences (input timelines, sim-polled)

Each sequence is a list of `{do, until, timeoutSim}` steps; `until` is a JS
predicate on `__b1`/`__feelReport` polled ≤1 s wall. Record start/end sim
state + peak values sampled in-page at 10 Hz into the report.

- **S-drift**: mount pickup (Digit6) → W until kmh≥40 → Space+A until
  slip≥25° (shot) → release Space, countersteer D until slip<8° (shot) →
  assert no spin (heading delta <70°), speed retained >15 km/h.
- **S-brake**: per vehicle, W to brakeEntryKmh (from test strip) on paved
  → S to speed=0 → compare `brakeMeasuredLive.distanceM` vs SIM ±15%;
  repeat on dirt, ratio ≥1.35. (Space is handbrake now — guided text at
  L17127 still says "hold Space to a full stop"; fix wording before
  quoting it to Ratin.)
- **S-highway-run**: pickup, ring/main road full-throttle 20 s sim:
  record top km/h reached vs `topKmh`, frame p95 (labelled SwiftShader),
  draws/tris window, camera distance/FOV trace (`chaseInfo()`), any
  camera-inside-geometry samples (must be 0).
- **S-mission-full**: drive the whole 7-quest chain by teleport-to-target
  + real E/dialogue advance (not questIdx writes): assert idx 0→7,
  carrying toggles, dialogue opens/closes, objective text matches
  `QUESTS[idx]`, no page errors. This is the soft-lock proof.
- **S-enter-exit**: per vehicle, E mount from beside → wait trans complete
  → drive 5 m → stop → E dismount: assert mode sequence, transition
  duration 0.9–1.4 s sim, final pos beside vehicle, no speed snap.
- **S-sound** (see §4): non-shot load, keydown gesture, per vehicle
  idle→full throttle→brake→drift→surface change; sample telemetry.

## 4. Sound telemetry — what's missing and the minimal add

Today: `__r43` (id/surf/hz/eng/spd/squeal @4 Hz) proves engine pitch math
only. It cannot prove audibility, clipping, tyre/wind/chain levels, or
mute behaviour, and `?shot=` disables audio entirely.

Minimal integrator add (one IIFE patch, no asset change):
- `AnalyserNode` tap on master (post-compressor): expose
  `__soundReport()` → `{ctxState, sampleRate, masterGain, rmsDb, peakDb,
  clippedSamples, perSource:{eng,exhaust,tyre,crunch,splash,chain,squeal,
  wind,rustle} gains+freqs, muted, vehicle, surface, spd}` sampled on call;
  plus a ring buffer of RMS @10 Hz for the sequence.
- Allow audio under proof: `?shot=x&audio=1` bypasses the shot guard, or
  S-sound loads without `shot` and uses teleports. Headless Chromium needs
  `--autoplay-policy=no-user-gesture-required` **or** a real keydown via
  Playwright (preferred — matches Ratin's path).
- Record a 10 s WAV/Opus capture (MediaRecorder on a
  `MediaStreamDestination` tap) for pickup top-speed + tractor dirt +
  village idle, shipped in the evidence pack for human listening. Numbers
  alone don't prove "crisp, not overdone" — Ratin's ear is the gate,
  telemetry is the regression net.

Sound gates: ctxState=running after gesture; idle engine RMS −40…−25 dBFS
per vehicle; full-throttle peak < −1 dBFS, zero clipped samples; tyre gain
>0 only on paved & spd>2, crunch only dirt/mud, splash only ford, chain
only cycle; squeal only paved+brake>0.55+1.5<spd<14; hz within ±5% of
`ENG[id]` model; mute → all gains 0 within 0.3 s; no gain stuck >0 after
dismount.

## 5. Gates (pass/fail; anything else is commentary)

**Validity (run is void if any fail):** build stamp = git commit tested;
assets 26/26 ok; zero page errors; screenshots timestamped + in-motion
where driving; FPS quoted only if `fpsValidity`=REAL GPU (headless =
draws/tris/SIM/camera only, labelled SwiftShader).

**Driving numbers (SIM strip, every build):** `deterministic=true`,
`liveStateRestored=true`; brake dirt ratio ≥1.35 all vehicles; U-turn R ≤
gateM; slalom gates = sim baseline or better, pathErrMax not regressed
>10%; bump contact% ≥ baseline−5, maxCompression ≤ travelMm (no
bottom-out); settle ≤1.4 s; top km/h within ±3% of param. Baseline =
previous accepted build's strip JSON, diffed automatically — a number
moving without a named reason is a fail.

**Live driving (scripted headless + Ratin real device):** drift slip
25–40° at 40 km/h pickup, recoverable, no spin >70° unless Space held
>1.5 s; live brake within ±15% SIM; enter/exit 0.9–1.4 s, no pop;
hand-grip error <0.02 m at full lock; camera inSpheres/inCyls/inCamBoxes
= 0 in every shot; tyre never above arch line in jump frames.

**Perf:** draws window p95 ≤220 (tighten to baseline+10% after re-baseline
per 12-perf); real-GPU FPS p50 ≥55 desktop, true 5% low ≥30, 1% low ≥24;
zero frames >50 ms outside drift/transition scenes.

**Mission:** S-mission-full completes 0→7 with real interactions; objective
text/marker correct each step; dialogue two-shot active with nameplate;
wrong-vehicle path shows salah, no soft-lock.

**Sound:** §4 gates + WAV pack attached. No audio claim from `?shot=` runs.

## 6. Run order & evidence pack

1. `--dry-run` + test strip only (fast, catches physics regressions first).
2. Worst-first shots A→D, batched per load where possible; `--only` for
   the changed area on iteration, full set before publish.
3. S-drift / S-brake / S-mission-full / S-enter-exit sequences.
4. S-sound + WAV capture.
5. Pack: `report.json` (checks, shots, feel, sequences, sound), PNGs
   worst-first, WAVs, 5-line summary (build, checks pass/total, worst
   frame named, driving deltas vs baseline, what remains unverified —
   real-device FPS/driving/sound until Ratin's machine confirms).

Budget honesty: full headless set ≈25–40 min wall under SwiftShader.
Anything claiming full proof in 2 minutes did not run it.
