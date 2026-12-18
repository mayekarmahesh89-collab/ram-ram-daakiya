# Specialist 14 — Canal / water / sky / atmosphere

Build audited: `game/index.html` at git `4013123` (r35; in-file build string still
says r32). Live scene only (L11300+; earlier canal/sky code is legacy `?scene=legacy`).
**No main-file edits made.** Existing assets only, no downloads, no `rng()` consumption
(hash/LCG only, per house rule), draw budget: this whole pass ≤ **+6 draws** (gate is
p95 ≤ 220; r31 measured ~121).

## Verdict in one line

The canal water shader is genuinely good (fresnel, thalweg, algae, foam, bridge shade,
wading rings) — but it sits under a **dead sky**: bare 4-stop gradient dome, no sun, no
clouds, no birds, no horizon. Messenger's sky is half the frame and full of painted
cloud shapes; ours is half the frame and empty. Atmosphere is currently carried by fog
colour alone, and even that disagrees with the water shader. Fix sky + horizon + pond,
sync the fog, then add cheap life (reeds, drift debris, birds, ambient audio).

## Scorecard (feel, ours today)

| Dimension | Score | Evidence |
|---|---|---|
| Canal water surface | 7/10 | L11903–12183 shader: 3-octave ripple normal, patch/thalweg/algae/weed layers, Schlick fresnel, sun glint, foam, vertex waves ≤16 mm |
| Canal banks | 6/10 | 12-pt profile, wet algae waterline band, jitter ≤0.23 m; but uniform full 320 m, no lining/sluice/reeds at waterline |
| Pond | 3/10 | See bugs B2/B3 — flat disc on top of ground, wrong edge maths, no bed/bank/ripple |
| Sky | 2/10 | L11350–11361: 16×256 canvas gradient, `toneMapped:false`, nothing else in it |
| Horizon / distance | 3/10 | Ground ends x±160 / z±120; fog (88→320) is only ~31% at 160 m, so the world edge can read against sky; no treeline/skirt |
| Light coherence | 6/10 | Sun (38,52,22) 3.05 + hemi 0.27 + west fill 0.24, Neutral tonemap — good; but no visible sun to justify it, water reflects a sky colour that isn't the dome's |
| Ambient life (air) | 1/10 | No clouds/birds/dust in live scene (legacy had all three); trees static; only motion aloft is nothing |
| Ambient audio | 1/10 | Only drift-fx synth (L15551+). No wind/birds/water bed |

## Bugs / mismatches found (fix regardless of new features)

- **B1 — Water fog ≠ scene fog.** Shader hardcodes fog 70→260, colour
  `srgb(0.878,0.863,0.729)`, comment claims "matched" (L12062–12064). Scene fog is
  `0xdfd9b4, 88, 320` (L11338). Distant canal therefore hazes earlier and to a
  different colour than its own banks — a visible band mismatch looking along the
  canal. Fix: pass `uFogColor/uFogNear/uFogFar` uniforms set from `scene.fog` at
  material creation; delete the hardcoded numbers. Same for the aerial-perspective
  mix (L12058–12061): keep it, but derive its target from `uFogColor` darkened 0.85×.
- **B2 — Pond edge maths is canal maths.** Pond reuses canal shader with
  `centreZ:30, halfW:5.0` (L12191–12193), so `edgeDist` depends only on z. The pond
  is an ellipse (r=7, scale 1.25×0.72 → 8.75 × 5.04 m): at the east/west ends there
  is no shallow/foam gradient at all, and depth bands run as straight stripes.
  Fix: add `uPond` mode — `edgeDist = (1 - length(vec2((xz.x-uCentreX)/8.75,
  (xz.y-30.0)/5.04))) * 5.04`. One branch, both meshes keep one program if done via
  uniform float mix.
- **B3 — Pond floats on the ground.** `CircleGeometry(7,26)` at y=+0.03 (L12191–93):
  no depression in `groundH`, no bed, no bank ring, `surfaceAt` doesn't know it
  exists, hero wading ripple never fires there (`update(pond,…,null,false)`,
  L16445), and a fan geometry has no interior vertices so the vertex waves do
  nothing. It reads as a green decal. Fix in P0-4 below.
- **B4 — Water reflects a sky that doesn't exist.** Reflection colour is sage
  `(0.52,0.65,0.58)→(0.68,0.73,0.63)` (L12020–12022); dome is
  `#6fae9f → #a9cbb4 → #e3dcb4 → #f0d9a8`. Close in spirit, visibly different at
  grazing angle where fresnel is strongest. Fix: sample the same 4 stops in the
  shader by `R.y` (hardcode the hexes as `srgb()` vec3s, one source of truth
  commented both places), cap mix at 0.42 as now.
- **B5 — Sun glint has no sun.** Glint direction `normalize(38,52,22)` (L12029)
  matches the light, but the dome shows no disc/glow, so sparkle on water comes
  from nowhere and looking ESE (toward Dakghar side) the sky is blank. P0-1.

## P0 — sky, horizon, pond (do in this order)

### P0-1. Shader sky dome: gradient + sun disc + haze band (0 extra draws)
Replace the canvas-texture dome (L11350–11361) with a `ShaderMaterial` dome
(same r=420 sphere, BackSide, `depthWrite:false`, `fog:false`). Fragment by world
direction `d`:
- Base gradient = current 4 stops by `d.y` (keep colours exactly; they match fog/IBL).
- Sun: `s = dot(d, normalize(vec3(38,52,22)))`; disc `smoothstep(0.9993,0.9997,s)`
  × warm white `(1.0,0.96,0.86)`; inner glow `pow(max(s,0),350)*0.35`; wide haze
  `pow(max(s,0),8)*0.10` tinted `#f0d9a8`. Elevation is ~50°, so the disc is only
  seen when camera pitches up / on bridge crest — correct for late-morning Haryana;
  the glow is what sells it at normal pitch.
- Horizon haze: below `d.y<0.06` blend to fog colour `0xdfd9b4` so dome, fog and
  ground skirt (P0-3) meet seamlessly.
- PMREM IBL: keep generating from a canvas gradient as now (env needs no sun disc;
  a disc in IBL would put a hotspot on every tin roof). Do not regenerate per frame.
- Gate: `?shot=canal` + new shot looking ESE from main bridge: glow visible, no
  banding (add `+ (hash(gl_FragCoord.xy)-0.5)/255` dither — 16-px canvas gradient
  bands on cheap panels; shader + dither fixes it free).

### P0-2. Painted clouds, true-3D lobes, drifting (+1 draw)
Messenger grammar, our palette. One merged geometry, one `MeshBasicMaterial`
(vertex colours, `fog:false`, transparent 0.92, `depthWrite:false`):
- 14 clouds, each 3–6 flattened spheres (scale y 0.32–0.45), merged; top
  `#f4fbf2`, underside vertex-coloured mint `#a9cbb4` (dome mid-stop) — ink
  underside feel without outline hulls. Elongate x 1.8–3.2× (Messenger shapes are
  long, not puffballs).
- Ring placement r 120–260 m, y 55–90 m, hash-placed (no `rng()`), sizes 18–46 m.
  Drift +x at 0.4–0.9 m/s (same direction as canal flow — one wind for the whole
  world), wrap x at ±280. Per-cloud drift needs either shader offset by instance
  id or 14 meshes; use one `InstancedMesh` (14 instances, per-instance matrix
  updated per frame = trivial) → still 1 draw. Cloud geometry = one 5-lobe merged
  blob, instance scale/rotation varies silhouette enough.
- `toneMapped:false` to match dome; renderOrder after dome, before HUD.
- Gate: opening spawn frame — sky half of frame has 2–4 cloud shapes, none
  clipping rooftops/trees, drift perceptible over 30 s, zero pop on wrap (wrap
  beyond fog-far-equivalent distance / behind haze).

### P0-3. Horizon: ground skirt + distant treeline (+2 draws)
- Skirt: ring/disc plane r=420 at y=−0.05, colour = fog-lerped field tone
  (`#cdbb96` → fog by distance via vertex colours, 3 rings), `MeshBasicMaterial`
  vertexColors + fog:true. Kills the world-edge line in every direction.
- Treeline: `InstancedMesh` of one merged blob-canopy+trunk silhouette (~120
  instances) at r 175–215 m, heights 7–13 m, colour pre-hazed `#8fa382`
  (fog does the rest), gaps where canal/ring road exit the map so roads read as
  continuing. Flat-shaded basic material — at that distance through fog, detail
  is waste. Haryana horizon is tree-line + water tower, not hills: no mountains.
- Also drop fog far 320→300 once skirt exists (treeline at ~200 m sits ~48% fogged
  — present but soft). Keep near 88 (village core must stay crisp). Update B1
  uniforms from the same values.
- Gate: bridge-crest 360° pan screenshots — no ground edge, no sky/ground seam,
  canal visibly continues to horizon both ways.

### P0-4. Pond becomes a talab (+1 draw, reuses water program)
- Geometry: radial grid disc (rings × sectors, e.g. `RingGeometry`-style custom or
  `CircleGeometry(7, 40)` replaced by subdivided disc 8×40) so vertex waves live.
- Sit it in a depression: visual mud bed disc (dark `#5e5648`, r 9.4×5.6 ellipse)
  at y=−0.16, water at y=−0.07, bank ring = flattened torus/ring strip with the
  canal-bank vertex-colour recipe (wet band at waterline, grassy lip outside).
  **Visual only** unless integrator approves physics: recommend also
  `groundH` −0.18 smooth carve inside ellipse + `surfaceAt` → `"mud"` (slow,
  splash particles already exist for mud) — flag as integrator decision, it
  changes quest routing near the pagdi spot.
- Shader: B2 pond edge mode; foam 0.35 stays; flow speed ×0.25 in pond mode
  (talab is still water — canal current lanes look wrong on it); algae up
  (`smoothstep(0.42,0.72,patchF)`), glint stays.
- Hero ripple: pass hero pos to pond update with strength when inside ellipse.
- Gate: `?shot=pond` — bank ring, wet band, foam only at rim, ripple when wading,
  no green-decal edge from any approach angle.

### P0-5. Fog/sky/water single source of truth (B1+B4, 0 draws)
One `ATMO` const in code: fog colour/near/far, sky stops, sun dir/colour; dome
shader, water uniforms, scene.fog, hemi/sun/fill all read it. This class of
mismatch (B1, B4) has now happened twice (r29/r30 comments vs r31 fog change);
make it structurally impossible.

## P1 — canal life & air (cheap, high feel-per-line)

1. **Reeds at the waterline (+1 draw).** Reuse tuft blade geometry, taller variant
   (0.7–1.1 m), darker green tint, `InstancedMesh` ~700 clumps hash-placed along
   both banks at z=18±4.35 (waterline), clustered (noise-gated, gaps at bridges/
   ford/ghats), slight lean over water. This is the single biggest "canal is real"
   cue after the water itself — currently banks meet water naked for 320 m.
   Sway: vertex-shader bend by `sin(uTime*1.3 + worldX*0.5)*height²` via
   `onBeforeCompile` — same trick then applies to crop tufts later. Keep amp
   ≤0.04 m (breeze, not storm).
2. **Drifting debris (+1 draw).** ~90 instanced small quads (leaf/foam flecks,
   pale straw/green) on water surface y=−0.36, advect +x at 0.35 m/s (match shader
   flow), lane z fixed per instance, wrap x ±160, bob with same wave phases as
   vertex shader (approximate in JS). Sells current direction instantly; also
   teaches player ford/bridge geography by motion.
3. **Birds (+1 draw).** Two systems, one instanced geometry (two-triangle flapping
   via shader or CPU matrix): (a) canal birds — 6–10 egrets/herons, slow flap,
   long glides, patrol along canal at y 6–14 m, white with ink wingtips;
   (b) distant kite specks circling thermals over fields y 40–70 m. No new assets;
   silhouette + motion is the whole read at distance. Scatter/flush when vehicle
   passes under at speed = later, note only.
4. **Dust/pollen motes (+1 draw).** `Points` ~260 in a 30×8×30 m box wrapping
   around camera, slow drift +x with wind, size 0.02–0.05 m, alpha 0.10–0.22 warm
   white, additive-ish normal blending. Golden-hour air you can see; near-free.
   Off on COARSE or halved. Must not read as snow: tiny, sparse, warm.
5. **Canal furniture (merged, +1 draw).** Haryana canal grammar from primitives,
   merged static: concrete lining slab seams every 4 m on upper bank (texture
   stripe in bank vertex colours — cheaper: darken profile row), mogha inlet pipes
   (short cylinders) at field offtakes every ~40 m alternating banks, sluice gate
   frames at both vehicle bridges, km stone markers. Keep rusty theme: weathered
   concrete + rust metal, same palette as bridge parapets.
6. **Reflection streaks in shader (0 draws).** Under-bridge shade exists; add
   parapet rust streak + tree-shade blobs: darken/colour water in soft elongated
   (z-stretched) patches below known bank-tree x positions (uniform array of ≤8
   vec2, or hash bands). Fake planar reflection, reads as depth at grazing angle.
7. **Ambient audio bed (0 draws).** Synthesised, no assets, start on first user
   gesture (same unlock as drift-fx), muted in `?shot=` mode: filtered noise wind
   (slow LFO gain), sparse bird chirps (random 2–6 s, pitch-swept sine pairs,
   stereo pan), water lap = noise bandpass gain ∝ 1/(1+dist to canal), distant
   tubewell putter near its location. Master gain low (−24 dB-ish); this is air,
   not music. Respect existing mute.
8. **CSS vignette + warm grade (0 draws).** `pointer-events:none` overlay div,
   radial gradient transparent 62% → rgba(58,38,20,0.16) edges. Cheapest
   "photographed, not rendered" cue available; verify HUD/dialogue sit above it
   or below consistently (below HUD, above canvas).

## P2 — later / explicitly not now

- **Time of day / dusk mode:** not now. Sun dir is baked into blob shadows,
  dialogue sun-lock, water glint, bridge shade. A second authored state
  (golden dusk) is a whole-shift feature; static late-morning is the identity.
- **Rain/monsoon:** not now (would need wet-ground material pass everywhere).
- **Real planar reflections / refraction:** no. Fresnel+streaks (P1-6) is the
  budget-correct fake; render-target reflection doubles scene cost.
- **Heat shimmer:** needs post pass; skip. Motes + haze imply heat already.
- **Waterfall/sluice flow animation** at bridges: small foam burst downstream of
  sluice (P1-5) via shader foam mask at bridge x — cheap, do with P1-5 if time.

## Perf notes

- Water fragment is the heaviest shader in the game (~18 noise evaluations/px).
  Fine on desktop; on COARSE, compile a variant with g2 octave and murk/lane
  octaves dropped (uniform-branch or `#define` at material creation by `COARSE`).
  Canal filling half a phone screen at DPR 1.35 is the worst case — measure there.
- Everything above: +6 draws max (clouds 1, skirt 1, treeline 1, pond bank 1,
  reeds 1, debris/birds/motes share budget — pick 1 if gate tightens), ~15k tris.
  No per-frame allocation; instance matrices updated only for clouds/birds/debris.
- Sky shader + dither replaces texture fetch; PMREM unchanged.

## Verification gates (evidence, worst-first)

1. Shots: `canal`, `bridge`, `pond`, `banksouth` (existing) + new ESE-sun shot +
   bridge-crest horizon pan. Sky must contain sun glow + clouds; horizon no seam;
   pond rim foam/bank; canal fog matches banks at 60–120 m (B1 regression check).
2. Motion capture 10 s at canal: debris advects +x, reeds sway, birds cross,
   clouds drift — four independent motions, none synchronised.
3. Draws p95 before/after (delta ≤ +6), FPS labelled SwiftShader-unverified for
   real device as usual; COARSE water variant compiles and looks ≥90% same.
4. Wading: hero in canal and pond both ring-ripple; ford drive splash unchanged.
5. Audio: bed starts only after gesture, silent in shot mode, water gain rises
   approaching canal (log values in debug panel if integrator wants proof).
