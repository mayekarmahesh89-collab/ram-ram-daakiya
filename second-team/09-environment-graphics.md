# Team B 9/15 — Environment / graphics: GTA target in browser

Audited r50 (`game/index.html`, git 3399a1d). No code edits.

## Honest target
Achievable: **GTA: San Andreas / Definitive-Edition clarity + Messenger ink-cel identity** — crisp silhouettes, real paint, grounded shadows, aerial haze, dense instanced vegetation, authored horizon. Not achievable at 60fps in a single-file Three.js build: GTA V global illumination, volumetric clouds, SSR reflections, dynamic time-of-day with relighting everything, photoreal leaf-level trees. Chasing those will cost the frame rate and the clean look Ratin asked for. "Crisp clean, not overdone" = fewer, better-resolved surfaces + correct light, not more effects.

## Current state (r50)
Good bones already: Neutral tone mapping @1.04, PMREM IBL from sky, PCFSoft shadows, FogExp2 (0xe8dec4, 0.0042), ground skirt 980×760, painted clouds, 3 tree species (neem/peepal/kikar) instanced with displaced multi-lobe canopies, road asphalt PBR + normal map + worn markings/tar patches (r45–r48), anisotropy up to 16.
Weak: sky dome is still a bare 16×256 canvas gradient (no sun disc/glow — light comes from nowhere); fog colour (cream) ≠ sky horizon stops (mint→cream) so distance bands; shadow map 1024 over a 52 m box ≈ 5 cm/texel = soft blobs, and `autoUpdate=false` throttling makes moving vehicle shadows lag/pop; fields still read checkerboard at distance (r49 worst list); canopy facets read low-poly balloon at mid range; flat horizon line where skirt meets sky.

## Priorities

### P0-1 One atmosphere source of truth (0 draws, biggest coherence win)
Single `ATMO` const: sun dir/colour, sky stops, fog colour/density, hemi colours. Sky dome shader, scene.fog, water shader, PMREM all read it. This mismatch class has recurred (r29/r30/r35); make it structurally impossible. FogExp2 0.0042 is right: ~84% visibility at 100 m (core crisp), ~49% at 200 m, ~16% at 320 m (edge gone). Keep it; just colour-match it to the sky horizon stop.

### P0-2 Shader sky: gradient + sun + haze band (0 extra draws)
Replace canvas dome with ShaderMaterial on same r=420 sphere: 4-stop gradient by direction.y, sun disc `smoothstep(0.9993,0.9997,dot(d,sunDir))` + inner glow `pow(s,350)*0.35` + wide warm haze `pow(s,8)*0.10`, horizon band blends to fog colour below d.y<0.06, hash dither ±1/255 to kill banding on cheap panels. Keep PMREM from plain gradient (a sun disc in IBL puts a hotspot on every tin roof). Clouds: keep painted lobes, vertex-colour mint undersides, slow drift one wind direction, `toneMapped:false` to match dome.

### P0-3 Horizon: treeline ring + skirt gradient (+2 draws)
Instanced blob-canopy+trunk silhouettes ~120 at r 175–215 m, 7–13 m tall, pre-hazed colour, gaps where canal/ring road exit so roads read as continuing. Skirt gets 3-ring vertex-colour gradient field-tone→fog. Haryana horizon = treeline + water tower, no hills. Gate: bridge-crest 360° pan, no ground edge, no sky/ground seam.

### P0-4 Fields: kill the checkerboard
Checker comes from regular plot grid + uniform per-plot colour + repeating furrow tile. Fix in order: (a) irregular plot polygons (jittered corners, varied aspect, some plots merged/split), (b) per-plot hue/value variation within crop family (mustard ≠ one yellow), (c) macro noise overlay at 30–60 m scale multiplying plot colour so no two adjacent plots match, (d) furrow texture contrast fades with distance (mip bias / shader mix to flat plot colour beyond ~60 m — rows aliasing is the shimmer), (e) bunds (raised dirt edges) + one irrigation channel line per plot cluster as geometry/vertex-darkening, (f) instanced crop tufts only within ~45 m of camera focus, density by plot type. All merged/instanced: ≤3 draws total.

### P0-5 Shadows that ground vehicles (the GTA read)
1024/52 m is the soft-blob cause. Desktop: 2048 map, shadow camera follows player snapped to texel grid (no swimming), box ~44 m; mobile/coarse: 1024/36 m. Update every frame for casters in box (autoUpdate throttling = lagging vehicle shadows, worse than soft). Keep contact blobs under wheels/feet for the last 10 cm. Cascades (2) only if follow-box proves insufficient — CSM in stock Three.js is an addon, not in the single file; follow-box gets 90% of the read for 5% of the risk.

### P1-6 Trees: leaf mass, not balloons
Keep 3 species + instancing. Add: canopy vertex-colour AO ladder (dark underside → warm dry top) if not fully there, per-instance hue jitter ±0.02, wind sway in vertex shader via onBeforeCompile (`sin(time+worldX)*height²`, amp ≤0.05 m — breeze), near-tree leaf sprig instances (flattened cones/cards on canopy surface, only within 30 m), trunk root flare + darker base. Far LOD = current lobe; never alpha-card billboards (flat-cardboard rejection history).

### P1-7 Road detail finish
Geometry: crown + shoulder + shallow ditch so road sits *in* ground, not on it. Surface: keep asphalt PBR/normal; add roughness variation (wheel-polish lanes shinier), decal layer for cracks/pothole patches (instanced, irregular, non-repeating placement), worn edge lines with breaks, dust/dirt blend ribbon at both edges (alpha gradient into shoulder — kills the hard ribbon edge, the single most "gamey" line), junction blending discs where roads meet. Anisotropy 16 desktop already; verify markings texture isn't the blur source at grazing angle.

### P1-8 Grade, not post stack
CSS vignette (transparent 62% → rgba(58,38,20,0.16)) + existing Neutral tonemap is the grade. Optional desktop-only: SMAA/FXAA pass if aliasing on ink hulls is visible at pixelRatio cap 1.75; tiny bloom thresholded to sun/brake lights only. No SSAO/SSR/DOF — cost + muddiness, wrong for crisp-clean. Baked vertex AO under buildings/trees/chaupal instead (free at runtime).

### P2 — explicitly not now
Dynamic time-of-day/dusk (sun baked into blobs, water glint, dialogue lock — whole-shift feature), rain/wet roads, planar reflections, heat shimmer, volumetric clouds. Static late-morning Haryana light is the identity; spend on making it flawless.

## Budgets / gates
Draw calls p95 ≤220 (r31 ~121, headroom exists — spend on horizon/fields/trees, all instanced/merged). PixelRatio cap 1.75 desktop / 1.35 coarse stays; dynamic resolution before effect cuts. Proof shots: spawn frame (sky half-frame has sun glow + 2–4 clouds), bridge-crest 360° (no edge/seam), field overlook (no checker, no furrow shimmer), road grazing shot (edge blend, markings crisp), tree at 5 m/15 m/40 m (leaf mass at all ranges), vehicle shadow at speed (no lag/pop). Real-device FPS still unverified — SwiftShader numbers don't count.
