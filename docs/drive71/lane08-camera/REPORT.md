# Drive71 lane08-camera — near-vehicle/house flip/clip/occlusion worst remaining

Base: `drive35/integrator/repo` HEAD `3063467`, `rebuild/` via
`git archive` into scratch only. Shared repo/panel never edited.
No purchases/push/multiplayer. Gate0 UNPASSED; headless ≠ feel.
**Opus 5.5 NOT run.**

Read first: drive70/lane08-camera/REPORT.md (slide-around +
graze trigger + endpoint-clear pull-in already in base).

## Expanded angle sweep (probe, 37 scenarios, 60 Hz)

New territory vs Drive70: alleys 1.6–4 m (turn + walk-through),
sandwich truck|hero|house, two-truck gap, circles r.35/.9/1.6
(trees/poles/wells) turn + walk-past, rotated house/truck,
sprint past, driving 5–8 m/s past/turning beside house,
reverse −4, drag spin/pitch flicks, 10/20 fps, interior walls,
foot dist 4/7.5, traffic gaadi crossing the ray (hero still +
turning), 48-house grid. Metrics: min horiz lens dist, max
lens y, max one-frame jump, % collapsed <1 m, lens-inside-
geometry (clip) frames, segment-crossing (occlusion) %.

Baseline 3063467 worst (valid scenarios):
- Turn beside small circle r.35: **4.37 m one-frame snap**,
  minD 0.26, y4.82, 5% collapsed.
- Traffic truck crosses ray while hero turns: **4.14 m snap**.
- Sandwich truck|hero|house turn: jump 1.46 m, 11% collapsed.
- Two trucks 2.4 m gap turn: jump 1.00 m.
- Driving turn beside house 5 m/s: minD 1.07, y5.48 top-down,
  jump 1.70 m (slide gated off >2.5 m/s).
- Drag pitch flick (60 px/frame): lens jump 0.87 m/frame.
- Alley 1.6 m turn: jump 0.83, 14% collapsed (no clearing arc).
Invalid probe artefacts excluded: hero path through truck
(orbit), hero spawned inside rotated truck, doorway through a
wall with no door gap (main's interior lens glide owns rooms).

## Root causes + fixes (chase.ts only + new test + chain wire)

1. **clearAt doorstep-only skip**: the blanket 1.6 m segment
   skip blinded clearance to near-hero geometry — beside a
   tree/pole the unwind path through the trunk sampled clear,
   then allowedNow collapsed at the real silhouette and the
   hard cap teleported the lens. Now only doorstep geometry
   (hero within pullPad of a circle surface, .6 m of a box)
   uses the skip segment; everything else is measured from
   the hero (surface ≥ pad away cannot cap clearance below
   the .8·pad clearing threshold by proximity alone).
2. **Endpoint-clear hard-cap deferral + rate-limited cap**:
   allowedNow is discontinuous at a real silhouette whose
   entry sits near the target. The hard cap exists to keep
   the lens out of geometry; when the lens endpoint itself
   clears real geometry, only the view segment is briefly
   occluded and the velocity-capped pull smoothing (16 m/s)
   brings the lens in with no snap/clip. Near/shallow-inside
   endpoint: cap descent rate-limited to total pull travel
   pullInSpeed/frame (2.5× while endpoint inside/at geometry
   so corner clip exits in 1–2 frames). Only a deep endpoint
   arrived at in one frame (spawn/teleport in a wall: last
   frame clear, now <−.2) still teleports out uncapped.
   Clearance judged at frame-start radius (smoothed endpoint
   can already be inside a corner it swung into this frame).
3. **Arc ease near geometry**: posYaw arc cap scaled by last
   frame's endpoint clearance (floor .3) — at full 3 rad/s
   tangential speed carried the endpoint deep into a truck
   side between frames while radial pull-in retreated along
   the wrong axis. (Stronger slowdown traded snap for longer
   collapse; tuned to /0.2 range, walk-past regression-free.)
4. **Severe-collapse slide at village driving speed**: slide
   eligible <8 m/s when turning (|headingRate|>.12) and
   allowed <40% reach. Straight-line collapse at speed stays
   pull-in only (Drive42 wall/tree cases unchanged); highway
   unchanged. Graze trigger stays slow-only.
5. **Drag pitch rate-capped**: applied pitch eased (tau .07)
   + capped 2.5 rad/s, like drag yaw via posYawS. Steady
   drag framing/springback identical.

## Measured after (same sweep)

- Circle r.35/.9/1.6 turn: minD 4.70, jump 0.235, 0% collapsed,
  0 clip, 0% occluded (was 4.37 m snap).
- Traffic crossing + hero turn: jump 4.14 → 0.85, 0% collapsed,
  clip 2 frames, occl 2%.
- Sandwich: jump 1.46 → 0.67, clip 9/780 frames, coll 12%
  (no clearing arc exists in the gap; bounded retreat +
  brief corner clip is the honest remainder).
- Two trucks gap: jump 1.00 → 0.65, clip 6 frames.
- Driving turn beside house 5 m/s: minD 1.07 → 5.10,
  y5.48 → 2.91, jump 1.70 → 0.36, 0 clip.
- Drag pitch flick: jump 0.87 → 0.20 both directions.
- Alley 2.2/1.6 m turn: jump 0.35 both, 0 clip (coll 8/16% —
  honest pull-in where no arc fits); alley ≥3 m unchanged
  (minD 1.17–1.67, jump 0.35).
- Everything Drive70 fixed stays fixed: walk/sprint past,
  drag spin, interior walls, foot dists, reverse, grid
  (48 houses jump 0.235; endpoint-clearance loop is
  distance-early-out per box).
- Low fps jumps scale with dt (0.85 @20fps, 1.66 @10fps) —
  inherent lens travel per frame, unchanged.

## Tests

- New `src/camera/drive71Camera.test.ts` (wired into npm test
  chain after drive70Camera): PASS (circles, traffic,
  sandwich, driving turn, pitch flicks, alley).
- drive70Camera, chase, views, speedFeel, dialogue (162),
  main-glue (125): PASS. dead-code-gate PASS (209 files).
  Two regressions caught + fixed during tuning: Drive42
  wall/tree (severe slide now turning-only), Drive70
  walk-past jump 0.218 (box doorstep .6 m).
- PATCH.diff (419 lines, 3 files): `patch -p1` on fresh
  `git archive 3063467` → tree identical to scratch;
  drive71Camera re-run PASS there.
- NOT run: full `npm test`, tsc/build, any browser/feel check.

## Owed / risks for integrator + Ratin

- Feel is Ratin's call in real Chrome: lens now arcs around
  houses at village driving speed when turning (deflect can
  reach ~1 rad beside a house at 5 m/s) — check steering
  feel; arc-ease near geometry may read as lens lag in tight
  gaps. Sandwich/two-truck passages still clip a corner for
  ~6–9 frames and collapse ~12% — judge visually.
- Endpoint-clear deferral trades brief segment occlusion
  (≤2% frames in sweep) for no snap; shake clamp still guards
  endpoint clearance.
- Interior/doorway camera still owned by main's interior
  glide, not chase — not retested here beyond wall boxes.
