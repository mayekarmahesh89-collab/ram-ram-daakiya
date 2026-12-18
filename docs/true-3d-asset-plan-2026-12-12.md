# Ram Ram, Daakiya! — True-3D Asset + Driving-Feel Plan

**Date:** 2026-12-12  
**Status:** PLAN ONLY. No game build/edit authorised by this document.  
**Reason:** Approved asset sheets were implemented as 70 flat picture cutouts/facades/side drawings — a flat board walking. That method is retired.

## 0. Non-negotiable rule

Every asset is first designed from different angles, then made as a closed volumetric 3D model, believable/realistic within the hand-drawn animated style. Drawings are reference only, never the asset.

Banned as final assets: picture cutouts, sprites, billboards, camera-facing planes, facade planes, vehicle side drawings, alpha-card trees/foliage, painted-on doors/windows/wheels, single-sided shells, unfinished backs, raw box/cylinder/sphere/cone primitives presented as finished, normal-map-only major detail, mirrored/recoloured clones passed off as distinct assets, invisible geometry added to pass depth tests, proof from a different model than the shipped game loads.

Texture may carry only genuinely flat surface information: sign lettering, road markings, cloth pattern, brick coursing, tile pattern, painted decoration, wear. Anything projecting/recessing >~20 mm, altering silhouette, or defining an opening is geometry.

Highest quality **and** highest feeling: an asset that orbits beautifully but drives/walks like a board fails; a vehicle with good numbers but flat tyres/body fails.

## 1. Team

Named fictional specialist personas, independent reports then synthesis. No Grok bot.

1. Aarav Mehta — Creative/art director, hand-drawn 3D look
2. Sofia Ramirez — Character modelling, male/female/all archetypes
3. Kenji Tanaka — Rigging/animation
4. Elena Petrova — Houses/buildings modelling
5. Marcus Cole — Vehicles modelling
6. Priya Nair — Environment/roads/canal/trees/props
7. Dev Patel — Blender-to-web pipeline
8. Ingrid Larsen — Procedural Three.js vs Blender GLB decision
9. Jamal Carter — Performance/LOD/file-size/mobile
10. Zara Khan — Dimensions/scale
11. Meera Joshi — QA turntable/proof/anti-flatboard
12. Arjun Malhotra — Production sequencing/approval gates/time

## 2. Scale truth and resolved conflicts

Metres everywhere: Blender = metres, GLB = metres, Three.js 1 unit = 1 m. No import scale ≠1.000, no non-uniform stretch to fit a drawing. If sheet and table disagree, table wins.

- Courier **1.62 m**, adult man 1.70 m, adult woman 1.60 m, school girl 1.48 m, kite child 1.28 m.
- Door leaf **0.90 × 1.80 m**, bottom on threshold/plinth, frame ≤1.98 m. Courier head/door = 0.90.
- Courier head 0.27 m (~6 heads), shoulders outer 0.42 m, hips ±0.095–0.10 m, hand 0.17–0.19 m, foot 0.25–0.27 m.
- **Leg correction:** earlier thigh 0.45 + shin 0.43 + ankle 0.08 = 0.96 m under a 0.88 m hip joint can never straighten and forces IK clamp/pelvis collapse. Adopt courier hip joint **0.86 m**, pelvis origin **0.90 m**, thigh **0.41**, shin **0.38**, ankle **0.07** (straight leg = 0.86). Adult hip joint 0.90, thigh 0.43, shin 0.40, ankle 0.07. Validate in P0 blockout before detail.
- Vehicles: tractor 3.72×1.92×2.45, WB 2.18, R rear 0.72/front 0.43, seat 1.36, grips 1.72, pedals 0.55; scooter 1.92×0.68×1.32, WB 1.34, R0.33, seat 0.78, grips 1.02, floor 0.28; cycle 1.84×0.58×1.12, WB 1.12, R0.36, seat 0.92, grips 1.02, BB 0.30, crank 0.17; **auto 2.62×1.32×1.78, WB 2.00, R0.27, driver seat 0.62, handlebar grips 0.95, floor 0.32** — modelled and drivable, not a prop; trolley bed 3.2×1.8 total L4.4, R0.52; bullock cart bed 2.6×1.5 total with shafts 4.6, single axle R0.62; milk cart total 2.9×0.95×1.25.
- Buildings footprint/eaves/total from dimensions file: haveli 10.5×7.5/6.4/7.6; chaupal 8.4×5.6 platform0.45/2.9/3.9; tiled home 6.4×5.2/2.9/4.35; flat home 6.8×5.4/3.05/3.95; dhaba 6.4×4.8/2.85/3.35; temple sanctum4.6×4.6 plinth0.6 total6.8; school 11×6/3.2/4.1; dairy 6.8×4.8/3/3.7; kirana 6.8×5/3.05/3.8; post 5.6×4.6/3/3.7; wedding 7.2×5.6/3.1/4; water tank structure4.8×3.8 tankØ2.2×1.8 top6.2; tubewell 4.8×3.6/2.7/3.4 + annex.
- Roads/canal: world 320×240, ring 9.0 clear11.4, main 8.0 clear10.0, gali4.2–4.6 clear5.4, ford track5.6 clear8.0, crown0.035; canal water6.5 top10 bed5 depth0.55–0.75; main bridge deck6.5 grade≤8%, west6.0≤6.5%, footbridge1.8≤12%, ford length38 sill0.12–0.22 grade≤10% posts±3.4; one pond14×10.
- Tolerances: people ±0.03, door ±0.05, building footprint/eaves ±0.15, vehicle L/W/H ±0.08, wheelbase ±0.03, wheel radius ±0.02, seat/grip/pedal ±0.04, ground float/sink ≤0.01, terrain mesh vs analytic ≤0.03 corridors/≤0.08 elsewhere, exported node non-uniform scale ratio ≤1.005.

## 3. Art direction: hand-drawn, believable, not boxy

Pillars: volume before line; approved-sheet silhouette; believable animated proportions; ink follows form; painted not photographic; lived-in Haryana specificity; controlled irregularity.

- Clay test: untextured grey model must read as the object from front/side/back/top. Texture never rescues weak form.
- Bevels: cloth/accessories 8–15 mm, vehicle panels/mudguards 10–30 mm, house corners/plinth/parapet 20–40 mm, signs/sheet edges 3–8 mm.
- Geometric wobble: characters 2–5 mm, houses 4–10 mm, vehicle panels 2–6 mm; zero wobble on tyres/rims/axles/spokes/door leaves/contact surfaces. Wheels round, doors rectangular, feet planted.
- Palette rendered lit colour matches sheets: ink #33241a, kurta #e1a85e, wrap #3c4b54, pajama #a85a44, skin #aa7c56, wall #edcd9b/#dab687, tile #bf895d, grass #6f9a6b, leaf #466a4f, water #6daba9, dirt #a68260, mustard #e6c874, tractor green #5f7257, rim #e2c28a, scooter teal #366f7a, DAAK box #b14a3d, cycle #ac935d, sky #65c1bc. Green farm tractor/teal scooter/mustard cycle govern; red = baraat tractor + DAAK box.
- Cel bands: lit 95–105% albedo, mid 0.82–0.88×, shade 0.68–0.76×, contact/occlusion 0.55–0.65×; lit/shade ratio 1.25–1.45; wrapped diffuse; no PBR metalness, no tone mapping greying palette; stepped specular <3% surface only eyes/water/milk cans/lenses/small paint.
- Ink: geometry-aware inverted hull for characters/vehicles/hero props + authored crease/painted internal lines; screen-space width correction. At 1080p courier silhouette 2.8–3.6 px @5 m, house 2.3–3.1 px @12 m, major 1.6–2.4 px @30 m; internal 40–60%; warm #33241a; wobble 0.3–0.6 px; breaks 2–6% long contour, none at feet/hands/wheel contact/door corners/eyes; continuity ≥92%.
- Paint: brush follows form; stroke 2–6 cm walls/ground, 1–3 cm cloth/vehicle, 0.5–2 cm props; mottling ±4–8%, speckle 3–8%; edge wear on real bevels. No photographic grain/grime.
- Lighting: one warm key, teal hemisphere, sand bounce, one shadow system only, mandatory contact darkening under feet/wheels/props/plinth, fog beyond ~60 m gameplay.
- Identity: hero ≥90% listed features, secondary ≥85%, zero critical silhouette/proportion/colour failures; silhouette IoU vs approved turnaround ≥0.85 hero/≥0.82 secondary front+side.

## 4. Decision: Blender GLB vs procedural code vs hybrid

Blender is not automatically quality — scripted bpy primitives are still boxy. Code is not automatically cheap — lathe/tube/extrude/displaced forms are true 3D. Banned thing is zero-depth representation. Split by form type:

| Asset class | Route | Reason |
|---|---|---|
| Hero courier, NPC archetypes, male/female frames | **Blender GLB skinned**, motion code | Face/hands/cloth drape/organic silhouette; procedural limbs = mannequin |
| Tractor, scooter, **auto**, trolley, bullock/milk carts, car/pickup later | **Blender GLB**, node-articulated | Curved bodywork, cabin, mudguards, mechanical detail; anchors/pivots named |
| Cycle | **Hybrid**: Blender or code tube frame, whichever passes clay/orbit first; spokes/chain/rims real geometry | Form is tubes; code can be crisper, GLB acceptable |
| Haveli, chaupal, temple, dhaba, school, water tank | **Blender GLB heroes** | Landmarks user orbits/judges; balcony/shikhara/open shelter/counter |
| Village houses/shops variants | **Parametric code kit** with real wall thickness/recessed openings/roof volume, or Blender kit modules instanced | Seeded variety, dimension truth, exact collision; anti-recolour ≥3 silhouette axes |
| Terrain, roads, junctions, canal, ford, pond, bridges structure | **Procedural code from ROAD_DEFS/analytic height** | Visual mesh must equal physics height/surface; GLB would desync |
| Trees, crops, hedges, reeds, grass | **Procedural solid geometry instanced** (branch tubes + displaced canopy puffs) | Seeded variants; alpha cards banned |
| Props | Code lathe/extrude kit + GLB hero props | Lathe profile is true volume; instancing |
| Buffalo/cow/dog/goat | Blender GLB node-articulated/skinned light | Animal mass/horns/ears; blobby failure must die |
| Motion/physics | **Always code** | Planted feet, terrain, vehicle feel, multiplayer state |

Every route passes identical turnaround, clay, orbit, anti-flatboard and dimension gates. Code geometry acceptable only if: real depth, silhouette changes on orbit, profile quality (lathe ≥16 seg hero/≥12 bg, tube ≥10/≥8, bevel ≥0.015 near camera), clay readability.

## 5. Exact pipeline

**Gate 0 transport spike before mass modelling:** verify Blender present (apt install may not survive VM replacement; one report found blender not on PATH, only blender-test GLB remains — reinstall/verify 4.0.2), and prove one courier + one tractor end-to-end into the actual static artifact. Decide external GLB files vs embedded base64. External preferred: cache/lazy/hash. Embedded fallback: +33% size, total HTML ≤~12 MB, GLB set ≤~9 MB. No mass production until transport proven.

Per asset:
1. **Turnaround reference pack** — front/back/left/right orthographic aligned ground line, front/rear ¾, top, underside where relevant, close-ups, 1.62 courier silhouette, door ghost, scale bar, palette, dimension callouts, feature checklist, spec.json. Unseen sides designed, not improvised. Silhouette filled-black check.
2. **Blockout clay** — lofted/lathed/swept volumes at canonical dimensions, anchors/pivots placed, mounted/seated proof for vehicles, courier-at-door for houses.
3. **Model detail** — bevels, thickness, recesses, moving parts separate named meshes, cloth solidify+hem returns, panel thickness ≥0.02 sheet/0.035–0.06 seats/boxes/mudguards.
4. **UV** — one atlas/asset or shared trim/atlas; texel ~512 px/m hero, ~256 environment, buildings world-scale ~128 px/m tiling; seams hidden; checker proof; island margin ≥8 px @1024.
5. **Hand-painted texture** — headless reality: baked AO/curvature/gradient + scripted PIL/NumPy paint (jittered ink edges, mottling, speckle, pattern bands, seeded reproducible) + vertex-colour zones; canvas only dynamic text/signs/plates. Never project sheet artwork onto mesh. Source PNG; delivery WebP phase1, KTX2/Basis phase2 if VRAM demands; base colour sRGB; no normal-map deception.
6. **Rig/nodes** — characters shared skeleton; vehicles steer→spin hierarchy, suspension, doors/lids, crank/pedals, hitch; anchors named empties.
7. **Export GLB** — metres, Y-up, origin ground-contact centre (vehicles centre wheelbase, houses footprint centre), forward +Z in game, applied transforms, scale (1,1,1), deform bones only, ≤4 influences, vertex colours, no cameras/lights.
8. **Optimise** — gltfpack/meshopt preferred over Draco; quantisation floors position14/normal10/UV12; verify feet/wheel contact after quantisation ≤0.01.
9. **Three.js** — GLTFLoader+MeshoptDecoder (+KTX2 later), convert to cel/ink shared shader/materials, LOD separate files/THREE.LOD, instancing/chunking, anchors from manifest, no magic offsets.
10. **Validate + proof** — automated validator + turntable + in-game orbit/motion; hash shipped GLB = proof GLB.

Folders/naming/versioning:
```
assets-3d/
  ref/<asset_id>/ turnaround.png spec.json
  source/<asset_id>/ <asset_id>_vNNN.blend (+ generator .py)
  textures-src/ PNG masters
  scripts/ build_*.py validate.py turntable.py export_all.py manifest.py
  export/ raw GLB intermediate
  web/ optimised hashed <asset_id>.<hash8>.glb
  manifest.json
  proof/<asset_id>/vNNN_timestamp/ ...
```
IDs: chr_courier_m, chr_villager_f_03, veh_tractor, veh_scooter, veh_cycle, veh_auto, bld_house_04, prp_milk_can, env_tree_neem_02. Materials MAT_<asset>_<part>/MAT_pal_<colour>. Bones DEF_<name>. Vehicle nodes wheel_FL/FR/RL/RR or wheel_F/R, steer_*, body, seat_driver, anchors. Clips lowercase verbs in-place. Source .blend retained immutable per version; shipped GLB traces to source+script+seed; manifest no-cache pointer, hashed assets cache-forever; rollback = revert manifest/flag.

Headless commands pattern: `blender --background --factory-startup --python scripts/build_asset.py -- --spec ... --out ...`; Cycles CPU proof renders small/low samples, use_denoising=False, max 2 parallel Blender workers on 8 GB. Eevee headless not assumed.

## 6. Asset inventory and construction standards

### Characters
P0 courier, elderly man, dhaba owner, school girl, farmer. P1 priest, woman salwar, dairy woman, groom. P2 kite child, herder. Future creator: 4 frames, heights1.50–1.74, 3 builds, independent frame/hair/facial hair/outfit/voice/pronouns, no sexualised sliders, no child avatars public multiplayer.
- Turnaround: 8 ortho A-pose (arms35° below horizontal), top, head close-up, 6 expressions, hand sheet open/relaxed/grip/flat/pinch/Ram Ram, foot sole, cloth back/drape, seated vehicle poses courier/farmer.
- Construction: lofted ring profiles + subdivision cage, solidify cloth 3–8 mm + hem returns15–25 mm, fold geometry amplitude4–12 mm, head shaped nose/ears/jaw, eyeball spheres+lid shells blink morph, brows solid ribbons, hair solid cap no alpha, hands palm+4 fingers×2+thumb×2 hero, jutti sole8 mm curled toe, bag 0.26×0.30×0.09 + strap ribbon volume. Pagdi/dupatta/chunni/gamcha wrapped volumes with tails/backs.
- Frames A lean/B broad/C soft/D elder; builds radial0.92/1/1.10 torso-limbs only; heights bone-length not uniform scale; children authored proportions.
- Rig: one topology all humanoids. Hero58–64 deform bones incl fingers20/eyes/jaw/secondary; NPC44–48; background30–34; far≤24. Max4 influences. Joint loops elbow/knee3, shoulder4, hip3. Corrective morphs hero.
- Motion hybrid: legs/pelvis/foot planting procedural IK+gait; torso/arms/head/idle/emotes/carry/ride baked clips additive; grip/gaze/blink/cloth/bag procedural. Planted foot immovable, swing clearance, bump one leg lifts/other plants, pelvis clamp[0.80,0.96] origin, cadence/step walk0.78/2.18 swing0.35, run1.22/2.95/0.42, sprint1.62/3.46/0.41, idle breath4.4s shift25–40mm/6–10s gaze3.5–7 blink2.4–6, start≤120ms stop settle−12mm.
- Budgets LOD0 courier12–15k tris (hard18k), NPC6–9k, LOD1 ~45%, LOD2 ~18%; courier1024 atlas, NPC shared2048/512ea; materials≤4; collision capsule; no impostor.

### Houses/buildings
P0 haveli, chaupal, tiled home kit, flat home kit, dhaba, temple, kirana, post. P1 school, dairy, wedding, water tank. P2 tubewell, kachcha/farmhouse/workshop.
- Turnaround per type: front/left/back/right ortho, rear¾ heroes, top/roof plan, section through door; backs designed windows/service door/pipe/meter, side/rear feature density ≥60% front, no blank wall >3×2.5 without feature.
- Walls0.23 thick segment construction, corners interlock, bevel0.02 taper0.01–0.02; openings real holes reveal0.12–0.18 frame0.06×0.09 lintel/sill/threshold, door leaf0.04 panels/handle, window muntins geometry glass inset in reveal, arches≥9 seg+keystone.
- Veranda pillars lathed base0.28² shaftØ0.18–0.24 capital, beams0.14×0.18 rafters0.45; roofs tile slab0.08 ridge/eave geometry, flat parapet+coping, thatch3 layers0.12, tin corrugation texture+edge profile+sag; temple/haveli dome lathed stepped/ribbed not cone/sphere; signs modelled board0.04 brackets Devanagari font atlas never mirrored; awning slab+valance poles underside≥2.30.
- Interior: chaupal enterable, dhaba semi-enterable counter+1.5m interior, others dark modelled volume behind openings, no hollow shell.
- Kits A tiled/B flat/C shed/D shopfront modules bay1.8/2.4 snap0.3; variants differ ≥3 silhouette axes before colour; 6 plaster tints, roof3, door5, dressing sets4; instancing.
- Budgets house LOD0 3.5–6k, hero6–10k, landmark10–14k, LOD1~45% LOD2~18%; world UV128px/m, trim1024 sign1024, texture≤24MB buildings; collision OBB wall/pillar, door approach1.2×1.0 clear stand0.6.

### Vehicles modelling
P0 tractor+trolley, scooter, cycle, **auto drivable**. P1 bullock cart, milk cart, baraat kit. P2 car/pickup shared driving.
- Turnaround each: front/rear/left/right, front-left/rear-right¾, top, underside, driver/grip/pedal/seat/wheel/hitch/door close-ups, ortho0.10 grid courier beside, dimension callouts, both sides asymmetric details.
- Tractor chassis/gearbox/axles, bonnet crowned panels seams, grille recess bars, headlight housings, tank/dash/steering, seat pan/back/springs, mudguards rolled edges, footboards pedals levers, exhaust muffler rain cap, intake battery toolbox drawbar linkage, tyres tread geometry LOD0 sidewall rim dish hub lugs. Trolley frame floor thickness rails tailgate single axle leaf springs towbar hitch leg loads.
- Scooter leg shield inner/outer rolled edge, floorboard ribs underside, tunnel/cowls width, seat two-level grab rail, handlebar grips levers pods cables speedo mirrors, lamp indicators horn mudguard, fork shrouds swingarm engine exhaust, wheels tread rim hub brake, DAAK box lid hinge latch handle rack, stands pivoted.
- Cycle tapered tube diamond frame, fork, handlebar stem grips levers bell cables, saddle rails post, basket woven volume rim/base/supports parcels, carrier mudguards stays chain guard thickness, crank chainring pedals rotating, chain closed loop, wheels tyre rim hub ≥24 spokes LOD0, kickstand lamp reflectors.
- **Auto:** front cowl, windscreen frame+glass volume, headlamp indicators mudguard, driver seat handlebar floor, side panels thickness, passenger cabin roof pillars bench/backrest openings rear panel steps, roof underside rear window, three wheels only suspension exhaust mudguards spare option, entry/exit anchors driver+2 passengers, doors/open sides modelled not painted, steering/front fork assembly, engine cover, plates. Turnaround + seated driver/passengers + full-lock + underside.
- Bullock single axle two spoked wheels shafts yoke canopy thickness underside loads; milk bicycle front cargo rear churn lathed lids handles straps; baraat removable garland tube+flower volumes canopy ribs lights speakers banner thickness on shared tractor.
- Hierarchy steer pivot outside spin pivot; cycle/scooter/auto front assembly steers together; tractor steering ratio/linkage; suspension travel visual; doors/lid/tailgate hinge empties; crank/pedals counter-rotate; trolley hitch yaw/pitch limits; stands parked/driving poses.
- Anchors seat hip/back, grips L/R orientation, pedals/footboards, look/camera, enter L/R, passenger hip/grips/feet, hitch/cargo. Hands≤0.06 grips, feet≤0.04 pedals/boards, hip sink/float≤0.02, knees clear at full lock.
- Budgets LOD0 tractor18–24k, trolley5–7k, scooter10–14k, cycle6–9k, auto12–16k, bullock9–12k, milk8–11k, baraat kit+4–6k, car/pickup20–24k; LOD1~50% LOD2~20%; atlas1024 P0, draw calls≤12–18 vehicle; collision proxy separate, mirrors non-colliding.

### Environment/roads/trees/props/animals
P0 roads/junctions/guardrails, canal/bridges/footbridges/ford, pond, fields/bunds/crops, peepal/neem/mango/generic trees, hedges, haystack, mailbox/signpost/handpump/sacks/crates/pots/charpai/lamp/poles/wires/milestone, buffalo/bullock, scatter stones/grass/reeds/bushes solid.
- Terrain analytic baseTerrainH authority; mesh samples it only, chunks40m spacing0.5 corridors/1 core/2 fields/4 outer, skirts0.3, error≤0.03/0.08.
- Road ribbon13-point cross-section shoulder0.7 edge stones crown0.035 crossfall≤2.5 skirt0.12, stations1m/adaptive sagitta≤0.02, dashes ring/main texture on crowned mesh, zero white edges, junction apron fillets≥6/≥4 islandØ7, guardrail posts0.12²×0.75 every2 rails swept profile top0.75 mid0.45 offset0.45 gaps≥8.
- Canal banks terrain carve, stone pitching instanced, reeds solid gaps; bridges deck/parapet1.05 abutments wing walls underside beam/arch approaches, bbox=deck+parapet; footbridge planks solid rope tube rails posts0.95 support surface bollards; ford sill guide posts bed stones outside wheel lines; pond basin rim ghat lily solid discs0.02 lotus lathe; water cel shader bands ripple strokes foam geometry strip wave≤0.02 no reflection/PBR.
- Trees trunk tapered curve root flare branches recursive tubes canopy12–24 displaced icosphere puffs opaque leaf texture, peepal heart leaves solid near paths, mango fruit spheres; crops instanced solid clumps mustard1.35 wheat1.0, grass tapered prisms, reeds tube+cattail+prism, hedges swept bevelled profile displaced, bushes puffs. Zero alpha foliage P0 incl far LOD.
- Props dimensions mailbox1.15 sign2.40 pump1.15 sack0.85 haystackØ2.6×2.2 charpai1.9×0.9×0.45 matkaØ0.45 milk canØ0.32×0.55 crate0.55×0.4×0.35 pole7.5 wires sag; all lathe/tube/extrude volume backs modelled.
- Buffalo L2.4 shoulder1.5 horn span0.9 lofted body head muzzle horn tubes ears legs hooves tail udder poses stand/graze/wallow; bullock hump yoke neck.
- Budgets peepal≤6.5k neem≤4.5 mango≤5 generic≤3.5 hedge60/m haystack≤900 mailbox≤700 sign≤500 pump≤900 charpai≤1.2k buffalo≤5k bridge≤6k footbridge≤2.5k; chunk40m instancing; clear corridors ring11.4 main10 gali5.4 ford8 canopy≥3.2 sign≥2.2 wires≥5.5.

## 7. Performance / LOD / file size

Worst-visible-frame budgets, not averages: draw calls ≤220 desktop/≤140 mobile incl shadow/HUD; visible tris ≤450k/≤250k main, ≤600k/≤320k incl shadow; skinned animated ≤14/≤8; texture GPU ≤256/≤128MB; geometry+animation ≤180/≤96MB; frame desktop60 p95≤16.7ms, mobile60 preferred/30 floor low p95≤33.3; input latency≤50/80ms. Software WebGL/headless FPS invalid sign-off.

Allocation desktop/mobile tris: terrain/roads/canal45/30k, houses110/65, vegetation85/40, props40/22, hero18/14, NPC70/38, vehicles45/26, animals18/8, ink/effects19/7.
LOD distances hysteresis15%: NPC0–28/28–55/55–90, parked vehicle0–35/35–70/70–120, house0–45/45–90/90–160, landmark0–70/70–130/130–220, tree0–40/40–80/80–140, props0–25/25–50 merged; mobile×0.75 low×0.6, hero/driven always LOD0. HLOD per40m tile ≤2.5k/≤3 draws distant. Impostors: none character/animal/vehicle<90m, building<140m effectively none, tree billboard<70 banned/cross-plane all playable banned; far solid HLOD only.
Download: code≤900KB gz, first playable≤14MB desktop/≤9 mobile, total≤55/≤38, chunk≤2.5/≤1.5, hero GLB≤1.2/≤0.9MB, NPC/vehicle≤700/500KB. Boot pack playable, ring streaming prefetch speed×12s min80m, decode block≤50ms mobile.
Compression meshopt, KTX2 UASTC hero/sign/ink, ETC1S buildings/terrain/veg, mipmaps anisotropy8/4/2, atlas padding≥8@1024/16@2048, no texture>2048 unique per house/prop.
Instancing trees/props/crops/fence; merging static per tile/material; chunk40m frustum culling; materials≤28/18, shader programs≤12 precompiled; transparency disciplined.
Ink selective inverted hull hero/NPC/vehicles/landmarks, outline tris≤55% source simplified, ≤8% GPU mobile; no hull every prop.
Shadow one directional2048/1024/512, coverage70/50m, casters limited, contact blob instanced one draw, baked AO, no SSAO mobile. Dynamic resolution steps5% hysteresis, HUD native.
Degradation ladder never cuts hero identity, contact shadow, driven vehicle LOD0, door/wheel geometry; cut far detail/grass/shadow/outline/resolution first.

## 8. Driving feel — tyre-to-ground connection, calculated per vehicle

Feeling is a physics + animation + sound + camera system, not top speed. Every driven vehicle — tractor, scooter, cycle, **auto** — gets its own mass, centre of gravity, tyre, steering geometry, suspension, torque curve, grip, weight transfer, rider coupling and proof drive. Shared rig with model swapped is banned.

### 8.1 Common tyre/ground model
- Physics substep **120 Hz** (≤1/120 s), render interpolation; bicycle model for yaw/lateral + per-wheel vertical contact. No frame-rate-dependent lerp feel.
- Per wheel each substep: sample ground height/normal/surface at contact patch centre + 4 patch corners; suspension compression; normal load Fz; longitudinal slip ratio κ=(ω·R_loaded−v_x)/max(|v_x|,1); slip angle α; combined-slip friction ellipse (Fx/(μFz))²+(Fy/(μFz))²≤1; rolling resistance; camber/toe where relevant.
- **Loaded rolling radius** R_loaded = R_free − tyre deflection under load. Wheel spin ω=v/R_loaded, never v/R_free. Visual tyre squash = deflection, flattened contact patch, sidewall bulge; contact shadow/dust/spray/track origin exactly at patch.
- Contact patch area A≈Fz/p_tyre. Patch length = A/width. Visual patch flattening and track width use these numbers, not decoration.
- Surface grip μ (peak, planning): paved dry0.80, paved wet0.55, packed dirt0.55, loose dirt0.45, grass0.45, wet dirt/mud0.32, ford stone bed0.45 + water drag, sand0.35. Lateral accel cap ≈ μg but further capped per vehicle stability/comfort below. Surface ID from ROAD_DEFS/terrain truth, transition blended over patch length, never instant at a line.
- Weight transfer longitudinal ΔFz=m·a_x·h/WB; lateral ΔFz=m·a_y·h/track (two-wheelers: lean replaces track, load shifts front/rear by accel + rider movement). Braking dive, acceleration squat, cornering roll computed from ΔFz and spring rates, not canned tilt.
- Slope gravity g·sinθ along heading; ford water drag ∝ depth×speed² + bow wave; mud rolling resistance ×2–3; bump impulse through suspension, body pitch/roll correct axes (pitch lateral axis, roll longitudinal — swapped axes were a prior root cause).
- Steering: input filtered per vehicle (rate limit + lag), Ackermann geometry inner/outer angles, caster/trail self-centring torque, speed-sensitive lock reduction, return-to-centre rate. Front visual steer = physics steer; handlebar/steering wheel ratio documented.
- Engine/pedal torque curve → gear/CVT → wheel torque → Fx capped by μFz. Throttle tip-in, engine braking, clutch/gear shift interruption, reverse state machine. Brake bias, lock threshold, handbrake/parking where relevant.
- Rider body coupling: pelvis on seat anchor, hands IK grips, feet pedals/boards, torso lag/lean, head stabilisation, vibration by RPM/surface, passenger lag greater. Camera lag/look-ahead per vehicle, FOV/speed cue subtle, no shake hiding contact.
- Dust/spray/sound: emission rate ∝ slip×load×surface dryness at patch; spray ∝ water depth×speed; tyre scrub when |α| or |κ| high; engine RPM/load, gear whine, chain/pedal, suspension thump on bump compression velocity, brake squeal only near lock, wind by speed. Sound cues are telemetry, not loops detached from state.

### 8.2 Per-vehicle calculated planning values
Values are planning targets to tune in proof drives, recorded in manifest per vehicle. Mass includes rider unless stated.

| Vehicle | Mass / CoG h | Tyre W×R_free → R_loaded, patch | Steering | Suspension travel, spring/damping |
|---|---|---|---|---|
| Tractor (+driver) | 2,200 kg, h0.85, rear load65% | Rear0.42×0.72→0.70, Fz~7.0kN/wheel p140kPa patch0.42×0.12; front0.24×0.43→0.415, Fz~3.85kN patch0.24×0.10 | Lock inner38°/outer29° Ackermann, wheel540° lock-lock ratio~7:1, caster6° trail0.06, steer lag120ms | Front axle pivot±6°, tyre deflection20/15mm, seat suspension60mm; body bounce freq1.1Hz ζ0.35, roll gradient3.5°/g, pitch2.5°/g |
| Scooter (+rider) | 190 kg, h0.55, rear55% | 0.10×0.33→0.322, rear Fz~1.03kN p220kPa patch0.10×0.047, front0.09×0.040 | Lock38°, trail0.045 rake25°, bar ratio1:1, lag35ms twitchy, speed lock taper >10m/s | Front telescopic80mm, rear60mm; freq1.8/2.0Hz ζ0.30; lean to35° road/22° dirt |
| Cycle (+rider) | 85 kg, h1.00 seated, rear58% | 0.045×0.36→0.352, rear Fz~0.48kN p350kPa patch0.045×0.031 | Lock45° low speed taper to12° at9m/s, trail0.055, lag25ms, balance lean steering | Tyre/fork15mm, saddle flex10mm; freq2.5Hz ζ0.25; pedal bob |
| **Auto (+driver+2 pass)** | 650 kg loaded / 480 driver only, h0.55, rear62% | 0.12×0.27→0.262, rear Fz~1.98kN/wheel patch0.12×0.075, front Fz~2.42kN patch0.12×0.092 | Front fork lock38°, handlebar ratio1:1 lag70ms, trail0.04; three-wheel stability: lateral cap lower, inside rear lift warning | Front60mm rear80mm; freq1.6Hz ζ0.35; roll5°/g, pitch3°/g; passenger sway lag250ms |

Trolley adds 600–1,200 kg, hitch vertical load 8–12% trailer mass on tractor rear, yaw inertia and push under braking; bullock/milk carts ambient physics simplified but same contact rules if driven later.

### 8.3 Torque, speed, braking, reverse
| Vehicle | Power/torque curve | Gearing/top speed | Accel feel | Brake/reverse |
|---|---|---|---|---|
| Tractor | Diesel40kW, torque220Nm@1,400rpm, 180@900, 200@2,200; idle vibration8–12Hz | 4 gears + low range; top7.2m/s road, field4.5; 0–90% ~4.7s, tip-in lag250ms, engine braking strong | Heavy: jerk-limited, wheelspin only mud/ford, trolley push felt | Decel3.5m/s² road/2.2 dirt, bias rear60%, stopping from7.2 ~7.4m road; reverse−2.2m/s |
| Scooter | 8kW, torque12Nm@6,000, CVT | Top13.5 road/7.5 field; 0–90%~1.3s, tip-in60ms | Twitchy light, front lift squat small, lean initiates turn | Decel5.5 road/3.0 dirt bias front65%, stop13.5 ~16.6m; reverse−1.8 walk-assist |
| Cycle | Human150W sustained/400W peak, pedal torque pulse2×cadence, crank0.17 | Gear ratio2.6, top9.5 (10.5 tier2), 0–90%~3.5s with pedal pulse | Cadence60–90rpm, coasting drag, stand pedal effort uphill | Decel4.0 road/2.5 dirt bias front60%, rear skid dirt; reverse−1.2 push |
| **Auto** | Petrol/CNG7kW, torque20Nm@3,500, 4 gears, clutch bite | Top12.5 road/7 field; 0–90%~3.8s loaded, gear shift180ms torque cut | Three-wheel putter, body roll, passenger load changes accel/brake measurably | Decel4.5 road/2.8 dirt bias rear55%, stop12.5 ~17.4m; reverse−2.0 with beep/look-back pose |

Lateral caps: tractor3.2m/s² road/2.4 dirt (rollover margin), scooter6.5/4.0 lean-limited, cycle5.5/3.5, auto4.2/3.0 with inside-wheel unload. U-turn Ø tractor6.6±0.5 scooter4.2 cycle3.8 auto7.5. Drift/slide only when combined slip exceeds ellipse; recovery by counter-steer + throttle lift, no arcade snap.
Rider coupling: tractor torso lag180ms vibration3–5mm RPM-scaled, right foot brake/clutch animation, left hand lever; scooter lean70% vehicle head stabilised; cycle pelvis rock±2.5° cadence feet crank IK hands grips; auto driver lean30% passengers lag250ms grab rail, head look-back reverse.
Camera: cycle back5.4 h2.25, scooter5.8/2.35, tractor6.9/2.95, auto6.2/2.6 proposed; frame-% gates govern; velocity look-ahead, occlusion pull-in, horizon tilt≤1°.

### 8.4 Measurable proof drives (each vehicle, worst first)
Telemetry sidecar per run: speed, steer angle, yaw rate, lateral/longitudinal accel, per-wheel Fz/compression/slip/surface, body roll/pitch, rider anchor errors, frame ms.
1. Launch 0–top straight road + dirt: time0–90%, wheelspin slip, squat/dive, dust at patch.
2. Brake top–0 road/dirt/ford exit: distance vs table ±15%, dive, lock/scrub, trolley push tractor.
3. Slalom cones spacing tractor12m/scooter8/cycle6/auto10 at target speeds: no cone hit, roll/lean, steering return.
4. Full-lock U-turn both directions: measured Ø vs target, Ackermann visual, rider knees/hands clear.
5. Bump/kerb0.08m at low/medium speed: per-wheel compression, body pitch/roll sign, contact never float>0.01 static / airborne only if physics says.
6. Bridge crest + ford entry/mid/exit tractor/scooter/auto where allowed: grade, water drag/splash origin patch, pitch sign, no ground pop>0.05/frame.
7. Dirt→road→grass surface transition turn: grip change felt, slide/recovery, dust colour/rate change.
8. Reverse + park + mount/dismount: anchors, look-back, passenger consent pose auto/scooter.
9. Loaded vs unloaded: tractor trolley sacks, auto 0 vs2 passengers, scooter DAAK parcel, cycle basket parcel — accel/brake/roll delta measurable.
10. Mobile portrait drive HUD + FPS real device; software FPS invalid.
Fail: tyre floats/sinks>0.01 static, spin rate ≠ v/R_loaded±5%, hands>0.06 grips, feet>0.04, steering pivot orbits wheel, body roll wrong sign, dust/spray not at patch, sound RPM unrelated to speed/load, auto treated as prop/no passenger anchors.

## 9. Anti-flatboard QA — hard gates, proof

Pilot rule: no mass production until Ratin approves P0 proof slice in motion and from behind/side, not stills. Change of modelling method/material/rig/scale/LOD/shader reopens pilot gate.

Turntable per asset, same camera/scale no per-angle rescaling: azimuths0/45/90/135/180/225/270/315 at gameplay elevation20–30°, front/back/left/right near-level0–5°, top75–90°, vehicles underside, houses roof/rear/door close, characters head/torso close, road top/ends/cross-section. Passes textured, clay/no-texture, wireframe over clay, silhouette mask, scale with1.62 courier+0.5 grid+ruler+contact shadow. Fixed lighting, no fog/bloom/DOF hiding volume.
In-game orbit pilot/new class: continuous uncut360° ≥12s gameplay + close, HUD hidden geometry + HUD visible readability, timestamp/build ID burned, frames every15°=24, worst3 first, camera directly behind/beside.
Motion strips: characters ≥12 frames two gait cycles front/side/back/¾, idle≥4s (15s proof blinks/gaze), turn, slope/bridge/bump planted/lift, feet contact close. Vehicles ≥16 frames start/accel/straight/left/right/brake/reverse side+rear¾ mandatory, wheel/steer/suspension/driver contact, tractor bridge/ford, scooter/cycle/auto tight turn, doors/lids open-close.

Automated tests on shipped LOD, hidden/non-rendered excluded:
- BBox/thickness: character depth≥0.34 torso≥0.20 head≥0.17 armØ≥0.07 thigh≥0.11 calf≥0.08; house depth≥55% width/≥3m; tractor width≥42% length wheel W front≥0.14 rear≥0.24; scooter width≥32% length; cycle bar≥30%; auto width≥45% length cabin depth continuous; animal depth≥38%; prop smallest horizontal≥18% largest unless whitelist; door/sign thickness≥0.04; road skirt≥0.12. Primary part <0.025 thick banned except approved cloth/paper/leaf/sheet with rim/fold/double wall.
- Plane dominance coplanar cluster area: character>25% fail, vehicle/animal>30, house>40 excl ground, prop>35. Subdivided plane still fails.
- Double-sided area≤5%, alpha cutout≤2% opaque assets; main body double-sided critical fail. Shader audit billboard/camera-facing banned primary.
- Silhouette IoU same scale: character front-side≤0.55, vehicle≤0.45, animal≤0.55, house≤0.70 unless square documented, front-¾≤0.78, front-back>0.95 investigate mirrored shell. Side width<18% front width automatic fail unless dimensions prove.
- Cross-section slices25/50/75% each axis occupied width/depth/area/islands; mid slice line/void/disconnected shells fail; protrusion cannot manufacture depth.
- Raycast32×32 front/back/left/right/top hit coverage/depth variance; side confirms≥80% declared depth across main mass; front/back distinct surfaces.
- Normal histogram meaningful all directions; texture-only detail clay comparison feature relief door/window≥0.04 hub≥0.03 headwear fold≥0.02 bag/belt volume grille/exhaust/fender/seat geometry plinth/steps/roof/beams geometry.
- Connectivity/hidden audit: invisible/internal disconnected zero credit; mirrored planes gap not solid; every gameplay LOD passes; billboard LOD normal distance banned hero.
- Validator GLB: bbox vs manifest, minY0±0.005, non-uniform scale, wheel centre vs R, wheelbase, door leaf, anchors, facade check mesh depth<0.05 spanning>60% building W/H unless sign/awning, tri cap, unit sanity, UV overlap, weights, names/clips, texture size, NaN, file size, proof exists.
- Measurement: feet/wheels contact≤0.01, pelvis gait range, house wall opening≥0.10 (model0.23), vehicle wheel axis<1° alignment<0.02 steer pivot correct door hinge<0.02 anchors named hands≤0.06 feet≤0.04.
Human rubric weighted volume25 sheet20 hand-drawn15 construction15 scale10 motion10 material5; pass≥4/5, volume≥4, sheet≥4, none<3, no critical/major. Worst-first report: worst in-game, worst turntable, clay weakest, automated failures, motion failures, defects severity, passing evidence, scores/signoff. Proof pack immutable folder manifest/test/camera/signoff JSON, textured/clay/wireframe/silhouette/scale/orbit video/frames/motion/worst/model GLB; hash proof=shipped, re-export invalidates, failed packs retained.
False-pass traps blocked: invisible box, two shells gap, bevelled cutout, normal-map depth, painted slab, mirrored back, detailed proof/flat LOD, billboard shader, single hero angle, stills for motion, software FPS, dynamic resolution as native, code inspection as asset match. Uncaptured=unverified.

## 10. Sequence, approval gates, time

### P0 proof slice — first deliverable Ratin approves before full rebuild
Exactly five assets + test scene: **hero courier, tractor, one house (tiled home kit representative), one tree (neem/peepal), one road segment kit**. Nothing else authorised in P0. This answers: can team make believable hand-drawn 3D set approved in motion?
Gates:
0 Style/contract lock1–2h: reference frames, palette/ink/lighting, scale chart, GLB contract, banned list. Ratin confirms look/rules.
1 Turnarounds2–4h: front/side/rear/top dimensioned per P0. Approve proportions/identity.
2 Blockout clay turntable3–6h: 8-angle clay,24-frame turntable, scale courier, tri count, worst first. Approve volume/silhouette no texture.
3 Detailed clay+rig/pose3–5h: idle/walk foot plant, tractor seated courier side/rear¾/top, house door approach. Approve detail/anatomy/contact.
4 Textured turntable3–6h: same8 angles painted + close face/hands/engine/wheel/door/roof/bark/road edge. Approve paint/ink.
5 In-game orbit/walk/drive4–7h: worst frame timestamped first, orbit all, walk toward/away/across/turn/stop idle, house door/corners, tractor drive/turn/stop wheels roll pitch/roll, road edge/contact, FPS/draw/tri hardware note. **Only Ratin approval here unlocks P1.**
Max2 revision loops/gate then re-plan approach. Approval per asset recorded approved/with fixes/rejected. No P1 modelling on assumption; specs only while waiting.
Estimate P0 38–62 agent-hours, 12–20 elapsed working hours excluding Ratin review, five lanes parallel one integrator. Clay3–5h, textured8–14, in-game12–20. Range not same-evening promise.

### P0B vehicle-feel slice — immediately after P0 approval, before village mass
Scooter, cycle, **auto** modelled/drivable + tractor trolley load, each turnaround→clay→textured→proof drives §8.4. This prevents village built around vehicles that feel wrong. Estimate scooter6–10h cycle5–8 auto8–12 trolley3–5 integration/QA6–10 =28–45 agent-hours, 3–5 elapsed working days parallel/integrator-bound.

### P1 core playable
Female courier variant, 6 villagers 2–3 bases, buffalo+dog/goat, 4 house variants+shop+post/school hero, 2 trees/bush/field,12 props, road junctions/canal/vehicle+foot bridge, integration/QA. 113–194 agent-hours,4–7 working days. Exit full quest loop walk/cycle/scooter/tractor/auto segment, house approaches, canal crossing, worst frames, real-device FPS.
### P2 breadth
10–14 villagers/outfits elder/child, 8–12 houses temple/chaupal landmark walls/gates, vehicle variants livestock, crop/canal/road furniture/tree line,25–35 props, one interior only if gameplay needs, LOD/instancing/mobile/regression.182–334 agent-hours,7–14 working days.
Whole programme incl P0B approx389–635 agent-hours, ~3–5.5 weeks elapsed working time assuming style locked, ≤2 loops/gate, same-day approvals, no multiplayer/massive map/creator/all interiors. Extra full revision cycle +25–40% phase; style reset after P1 +40–70%. Agent-hours are planning units, not calendar guarantee.

Parallelisation: 12 specialists specs/models, taste/integration/approval serial. Lanes characters/rig3 vehicles2 buildings2 nature/world2 props/animals2 style/QA1 integrator1 (merge/drop lane if12 total). WIP max6 assets P0/P1,8 P2. Integrator2–3 complex/day or6–10 props/day, models no hero. One asset one owner; integrator alone scene/world/spawn/manifest; intake contract or returned. Shared kits versioned integrator approval; daily clay/paint side-by-side P0.

## 11. Delete vs keep, migration preserving gameplay

Delete/retire from active build/manifest: all cutouts/facades/side drawings/billboards, sprite animation/flat rig, facade placement, fake-volume materials, collision tuned to board. Archive one snapshot rollback/comparison, do not destroy history.
Keep revalidated: per-vehicle physics parameters retuned real WB/footprint/tyre, quest/dialogue IDs/triggers positions rechecked, world layout coordinates road/door/canal revalidated, instrumentation FPS/worst-frame, HUD after duplicate cleanup/mobile retest, loopback offline-preview seam honestly labelled, camera starting point reframed real scale.
Migration: freeze/tag legacy; asset-mode legacy/3d flag; stable IDs courier_hero/vehicle_tractor/vehicle_auto/house_01 never file paths in gameplay; adapter model/scale/origin/collider/interaction/animation; P0 test scene first; category swap characters→vehicles→houses→nature→props→world; after each replay delivery quest + worst frames; collision proxies separate; regression quest/door/tractor canal/U-turn/auto passenger/mobile HUD/FPS/no merged legs/floating; rollback flag tested P0, single asset revert versioned.

## 12. Risks / what not to promise
- Scripted headless Blender is parametric cage/loft modelling, not human GUI sculptor; quality gate is clay turntable, if P0 courier/tractor clay fails twice re-plan method before mass.
- Blender missing after VM replacement; Gate0 reinstall/verify.
- External GLB transport unknown in static artifact; Gate0 spike decides embedded budget.
- Style drift 12 specialists; Gate0+P0 reference+daily check.
- Paint bottleneck; style lead palette/brush, variants reuse.
- Rig/gait repeat; courier P0#1 foot-plant Gate3, no villagers until hero passes.
- Vehicle detail/physics scope; budgets, clay before detail, proof drives.
- Integrator queue; WIP limits, integrator models nothing.
- Mobile performance; budgets/instancing/LOD/real-device gate.
- House footprint breaks quests; adapter/layout revalidation.
- Approval fatigue; five P0 gates then phase gates worst-first explicit decisions.
- Scope creep multiplayer/massive map/creator/car interiors; out until P1 playtest decision. Auto is in scope drivable; car/pickup P2.
- No AAA/million-x/exact Messenger claim unless frames+numbers prove. No real multiplayer claim loopback. No FPS claim software WebGL.

## 13. First approval ask
Ratin approves/rejects at each gate, starting Gate0 contract + Gate1 P0 turnarounds, then clay worst-first. The first deliverable that unlocks full rebuild is Gate5 P0 in-game proof: courier walks/idles/turns, tractor drives with seated driver and tyre contact, house orbited/door approached, tree walked around, road walked/driven — worst frame first, timestamped, with draw/tri/FPS note. If that does not feel right, we fix method there, not produce 70 more assets.
