# Similar-games reference research — Ram Ram, Daakiya!
Date: 2026-12-13. Read-only research. Purpose: reference quality only; do not copy assets, characters, layouts, lettering or compositions.

## Executive verdict
No single reference solves courier + tractor + house + tree + road. Use a stack:
1. **Messenger (Abeto)** — primary: hand-modelled world, custom outline system, over-shoulder camera, delivery loop, browser performance.
2. **Wheel World** — vehicle lesson: cel comic world, wobbly non-straight geometry, vertex paint, distance abstraction, rider+bike as one animated system.
3. **Sable** — ink/depth lesson: flat colour needs lighting + fog + outlines + contact shadow or depth collapses; human + hoverbike proportions.
4. **Alba** — cozy town/human lesson: rounded purposeful primitives, warm palette, expressive run/skip/nod animation, handcrafted corners.
5. **Assemble with Care** — object lesson: 3D objects with hand-drawn 2D textures/shader, tactile mechanical detail; apply to tractor controls/engine/DAAK box, not world scale.

Supporting: A Short Hike (camera restraint/palette), TOEM (ink vignettes, detail budget), Townscaper/Dorfromantik (procedural house/landscape variation), Bruno Simon (browser vehicle physics/Blender pipeline), Later Alligator (animation density/personality), Unpacking (object recognisability), Donut County (constraint discipline), Manifold Garden (edge/light readability), Wilmot (icon clarity only).

## Verified references

### 1. Messenger — Abeto
- Play: https://messenger.abeto.co/
- Case study: https://www.awwwards.com/messenger.html
- Press: https://www.polygon.com/messenger-abeto-free-browser-game/
- Verified facts: tiny spherical delivery world; weeks hand-modelling after greybox; custom outline system controlling thickness/colour/transparency per pixel; tiny 16x16 colour atlas; randomised clothes/hair for multiplayer identity; over-shoulder camera; emoji communication; custom LOD for frame rate; UI in WebGL.
- Lesson courier: identity from silhouette + outfit/hair variation, not facial detail. Human must read at 36-44% frame height, back/side first.
- Lesson tractor/house/tree/road: hand-model first, greybox proportions locked before paint; outline is a designed system, not a post filter; flat colour atlas discipline prevents muddy PBR/toy plastic.
- Camera/animation: over-shoulder immersion, minimal HUD, no giant arrows. Prior capture: subtle head/gaze idle, broken 2-4px ink at 1920px, tight contact core + faint tail.
- Screenshot/video: playable in browser; capture own timestamped frames. Awwwards case study has process images.
- Do not copy: planet, characters, outfits, buildings, UI, emoji set, music, layouts.

### 2. Wheel World — Messhof/Annapurna
- Source: https://www.creativebloq.com/3d/video-game-design/how-wheel-worlds-massive-rolling-landscapes-were-made-possible-with-houdini
- Verified: cel-shaded semi-open cycling world; 1950s Tour de France poster inspiration; no textures, vertex painted; deliberately wobbly models, no parallel/straight lines, extra polygons for roundness/wobble; distance detail becomes abstract outline; Houdini procedural landscapes with two artists.
- Lesson tractor/cycle/scooter: vehicle + rider one silhouette system; wobble geometry before paint; vertex colour zones; near detail modelled, far detail abstracted by LOD not alpha cards.
- Lesson road/tree/house: procedural variation with authored rules; buildings wobbled, trees individual near / mass far.
- Screenshot/video: store/trailers and article images; not browser-playable.
- Do not copy: Kat, bike designs, biomes, poster compositions.

### 3. Sable — Shedworks
- Source: https://www.gamedeveloper.com/marketing/how-shedworks-refined-the-art-of-sable-in-pursuit-of-readability
- Verified: Moebius/Ghibli/Scarpa influence; flat shading created depth-readability problem; solved by layered lighting, fog, outlines; player shadow needed to read surface position; outlines give perspective/scale and texture.
- Lesson ink/lighting: outline alone is insufficient. Require sun/shade separation, fog by distance, contact shadow under feet/tyres/plinth/trunk in every frame.
- Lesson courier/tractor: elongated believable human + vehicle, cloth/scarf secondary motion, sparse detail placed where eye lands.
- Screenshot/video: trailers/store screenshots widely available; not browser.
- Do not copy: mask, hoverbike, desert ruins, palette literally.

### 4. Alba: A Wildlife Adventure — ustwo
- Source: https://ustwogames.co.uk/news/the-environment-art-of-alba-a-wildlife-adventure/
- Verified: Mediterranean island, handcrafted corners, environment art process, mobile open-world constraints; reviews note rounded block colours, delightful animation: nod/shake, arms-out plane run, skipping.
- Lesson courier: personality in locomotion variants, not just walk cycle. Idle/run/stop/turn need authored poses; head gesture readable.
- Lesson house/tree/road: simple shapes only work when every corner dressed and palette harmonious; primitive origin must be hidden by proportion, grouping, props, light.
- Warning: Alba characters are intentionally childlike/simple; Ram Ram courier needs more believable teen/adult anatomy than Alba.
- Screenshot/video: store pages/trailers; mobile/PC/console, not browser.
- Do not copy: Alba, island, animal designs.

### 5. Assemble with Care — ustwo
- Source: https://closecosmos.com/assemble-with-care
- Store: https://apps.apple.com/ro/app/assemble-with-care/id6459060454
- Verified: levels/objects 3D with hand-drawn 2D textures and shader work for tactile feel; hand-illustrated story; impressionist gameplay.
- Lesson tractor: close-up mechanical objects need modelled parts + hand-painted texture, seams, screws, wear on bevels. Apply to grille, dash, levers, pedals, DAAK box, milk can.
- Lesson house props: sign boards, pots, crates, charpai as tactile objects, not boxes with texture.
- Screenshot/video: App Store/Google Play/Steam screenshots and trailers.
- Do not copy: object designs, Maria, Bellariva, UI print style literally.

### 6. A Short Hike — adamgryu
- Source: https://en.wikipedia.org/wiki/A_Short_Hike
- Verified: pixelated 3D, adaptive soundtrack, exploration, NPC tasks; camera restricted/dynamic rather than free shooter camera in reviews.
- Lesson camera: restraint sells scale; camera reframes for landmarks/climbing/gliding. For Daakiya: walk camera low/close, drive camera pulls back by speed, dialogue two-shot; no top-down diorama default.
- Lesson palette: muted dusty greens/warm sand/hazy sky, atmospheric recession.
- Do not copy: pixel crunch as main treatment; user wants clean hand-drawn detail, not low-res masking. Bird proportions not human reference.
- Screenshot/video: store/trailers.

### 7. TOEM — Something We Made
- Source: https://www.gamedeveloper.com/design/q-a-designing-the-photogenic-vignettes-and-camera-play-in-snap-happy-adventure-i-toem-i-
- Verified: monochrome hand-drawn, mix 2D/3D, pop-up book inspiration, vignette dioramas, detail reduced to avoid noise, camera-first design.
- Lesson ink/detail budget: every vignette composed; internal detail minimum necessary. House/tree/road clusters should read as composed vignettes along route.
- Warning: TOEM uses 2D characters on 3D; explicitly banned for Daakiya final assets. Learn composition/ink only.
- Screenshot/video: store/trailers.
- Do not copy: monochrome, sprites, isometric diorama camera.

### 8. Townscaper — Oskar Stålberg
- Source: https://mcvuk.com/business-news/when-we-made-townscaper/
- Verified: procedural tile generation, irregular grid, context rules add arches/stairs/bridges/gardens; colourful detailed environments make gameplay readability harder, so relevant elements must be more colourful still.
- Lesson house: parametric kit with context rules: veranda, steps, parapet, roof, awning, sign, props generated by adjacency, not recoloured clones. Variation on at least 3 silhouette axes.
- Lesson readability: courier/tractor/objective saturation and ink stronger than background houses/fields.
- Screenshot/video: store/trailers, browser precursor Brick Block mentioned in source.
- Do not copy: seaside Scandinavian forms, ocean grid.

### 9. Dorfromantik — Toukana
- Store: https://store.steampowered.com/app/1455840/
- Verified: handpainted boardgame feel, procedural tiles, idyllic village landscapes, forests/fields/water/rail.
- Lesson road/fields/tree: landscape pattern language: field bands, tree clusters, water edge, village density readable from distance; transitions feathered, not hard slabs.
- Warning: boardgame top-down abstraction is not gameplay camera or human scale reference.
- Screenshot/video: Steam screenshots/trailer.
- Do not copy: hex tiles, German village forms.

### 10. Bruno Simon portfolio — browser vehicle benchmark
- Case study: https://www.awwwards.com/brunos-portfolio-case-study.html
- Verified: Three.js drivable world, Blender-authored world, naming conventions to physics bodies, empties for collisions/respawn/boundaries, stylised nature, grass instancing, SDF leaves shrinking in front of car, multiplayer limitations, devlogs.
- Lesson tractor/browser: Blender-to-web pipeline, physics body naming, collision proxies separate from visuals, instancing/culling, compressed GLB/KTX, vehicle feel in browser is achievable.
- Warning: toy car/Micro Machines handling and pastel low-poly are not tractor weight or hand-drawn ink target.
- Screenshot/video: live site/devlogs/case study images.
- Do not copy: portfolio world, car, UI.

### 11. Later Alligator — SmallBu/Pillow Fight
- Source: https://www.nintendo.com/us/whatsnew/designing-and-animating-the-neo-noir-family-friendly-world-of-later-alligator/
- Verified: thousands of hand drawings, frame-by-frame Toon Boom animation, densely animated areas, 100+ residents.
- Lesson animation density: NPCs need reaction poses, gestures, idle business; dialogue is animation, not text box over frozen model.
- Warning: 2D flat characters are banned method for Daakiya; learn timing/pose/personality only.
- Screenshot/video: Steam trailer/screenshots.
- Do not copy: alligator designs, noir city.

### 12. Unpacking — Witch Beam
- Source: https://eugames.pages.dev/posts/how-unpacking-s-art-combines-beauty-with-clarity/
- Verified: object recognisability at tiny scale, mug defines scale, abstracted dimensions for readability, isometric rotation must stay correct.
- Lesson props/tractor details: recognisable silhouette first: milk can handle/lid, DAAK box latch, tractor exhaust/grille/seat readable at gameplay distance; exaggerate defining feature, not whole object.
- Warning: pixel/isometric method not transferable to volumetric world.
- Screenshot/video: store/trailers.

### 13. Donut County — Ben Esposito
- Source: https://www.gamedeveloper.com/design/road-to-the-igf-ben-esposito-s-i-donut-county-i-
- Verified constraints: no lighting effects, no textures, no gradients; flat but everything 3D; colour carries mood; clean readable objects.
- Lesson discipline: write hard constraints and obey them. Daakiya equivalent: no PBR, no alpha foliage, no facade planes, no painted openings, no raw primitives.
- Warning: no-lighting/no-texture is too flat for user target; Daakiya needs ink, cel shade, paint.
- Screenshot/video: store/trailers.

### 14. Manifold Garden — William Chyr Studio
- Source: https://www.thesixthaxis.com/2021/05/25/manifold-garden-ps5-review/
- Verified: minimal texture, form described by stencilled outlines, lighting, gradients; muted palette with colour moments.
- Lesson house/road readability: edge outline + light gradient can define architecture without texture noise; colour reserved for route/objective.
- Warning: Escher abstraction, first-person, no human/vehicle reference.
- Screenshot/video: store/trailers/photo mode.

### 15. Wilmot's Warehouse — Hollow Ponds
- Source: https://en.wikipedia.org/wiki/Wilmot%27s_Warehouse
- Verified: 2D warehouse, item tiles, organisation by visual categories.
- Lesson only: icon/object category clarity for inventory/quest items. Not a 3D, human, vehicle, camera or lighting reference. Exclude from art stack.
- Screenshot/video: store/trailers.

### Lusion / Active Theory
- Source: https://colorlib.com/wp/animation-websites/
- Verified: WebGL/Three.js studio experiences, choreographed transitions, fallback for unsupported browsers.
- Lesson: loading/fallback/performance polish only. Not cozy human/vehicle art reference; do not chase glossy abstract WebGL.
- Screenshot/video: live studio sites.

## Measurable targets for Ram Ram, Daakiya!
### Courier human shape
- Height 1.62m, head 0.27m (16.7% height, ~6 heads), shoulders outer 0.42m, waist taper visible, hips ±0.095-0.10m, legs separated ≥30mm in idle, arms clear of cloth 25-40mm.
- Silhouette IoU front vs side ≤0.55; clay front/side/back recognisable without colour; wrap/kurta hem is closed cloth volume with folds, never trapezoid slab.
- Hands with fingers at gameplay camera; face readable at dialogue distance: eye white/iris/lid blink, brows, nose, hair mass with back/side volume.
- Gait: walk step 0.78m, cadence ~2.18 steps/s, swing 0.35s; run step 1.22m, swing 0.42s; planted sole within ±5mm, slide <0.02m/s, pelvis 0.852-0.898m walk, no collapse below 0.80m.
- Idle 15s: breath ~4.4s, ≥2 blinks, gaze shift 3.5-7s, weight shift 25-40mm, hand/bag secondary motion.

### Camera/HUD
- Walk: courier 40-45% frame height desktop, 36-39% portrait; camera height 1.35-1.85m depending mode, pitch ≤10° opening, horizon 36-40% frame.
- Drive tractor: vehicle+rider 35-45% frame height rear-3/4, camera back ~6.9m height ~2.95m starting point, frame-% governs.
- HUD ≤8% desktop / ≤12% mobile default; central 70%x62% clear; proof frames HUD-off and HUD-on both.

### Ink/cel/lighting
- Ink warm #33241a; courier 2.8-3.6px at 5-7m 1080p, tractor 3.0-3.8px, house 2.4-3.2px at 12m, canopy broken 1.8-2.6px; internal lines 45-60% silhouette weight; continuity ≥92% hero, breaks 2-6% long contour only.
- Cel: lit 0.95-1.05x albedo, mid 0.82-0.88x, shade 0.68-0.76x, contact 0.55-0.65x; lit/shade ratio 1.25-1.45; no PBR metalness, no tone-mapping grey wash.
- Contact core under every foot/tyre/pillar/plinth/trunk + faint hue-preserved tail; overlap never pure black; tree shadow dappled, not navy slab.

### Tractor/vehicle
- Tractor 3.72x1.92x2.45m, wheelbase 2.18m, rear R0.72 front R0.43, seat 1.36m, grips 1.72m; width/length ≥0.42; clay side/rear-3/4/front/top/underside pass.
- Tyre loaded radius rear ~0.698m front ~0.415m; squash/bulge/contact patch visible; spin = v/R_loaded ±5%; dust/spray origin at patch trailing edge.
- Hands ≤0.06m grips (proof ≤0.03m), feet ≤0.04m pedals/boards, seated crown 2.18-2.22m, both legs visible side/rear.
- Physics: 120Hz substep, Ackermann, per-wheel load/suspension, weight transfer correct axes, surface grip road/dirt/grass/ford distinct, brake/reverse state machine.

### House/tree/road
- House 6.4x5.2m, eaves 2.90m ridge 4.35m, walls 0.23m, door 0.90x1.80m bottom on threshold, reveals 0.12-0.18m, rear/side feature density ≥60% front, no blank wall >3x2.5m.
- Tree neem 8-10m, canopy 6-8m, clearance ≥3.2m, trunk root flare + branch tubes into 30-32 solid puffs, concave underside, zero alpha foliage.
- Road main 8.0m paved +0.7m shoulders, crown 0.035m, visual mesh = physics height within 0.03m corridor, edge stones/broken paint/dirt feather, zero white edge lines, grid off in beauty frames.

### Proof gate
- Worst-first: courier behind clay+textured, side walk contact strip, tractor rear-3/4 turning bump, house rear corner, tree underside, road tyre contact close-up, mobile HUD.
- Rubric pass ≥4/5, volume ≥4, identity ≥4, none <3, zero critical/major. Software-WebGL FPS invalid; real-device p95 desktop ≤20ms, mobile ≤25ms target.
- Method implication: procedural code primitives have repeatedly read toy/blocky. Hero courier/tractor require sculpted GLB-quality forms (Blender or equivalent loft/subdivision pipeline) with clay turntable approval before paint; code geometry acceptable for road/terrain/tree/house kit only if same clay/orbit gates pass.
