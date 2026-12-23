# Drive78 lane15 — NPC/theme cohesion (base f62b966, scratch bd48435)
Gate0 UNPASSED. Headless != feel. Opus NOT run. No panel/GitHub/
purchases/downloads/label. Ratin: theme not matching rusty themes,
other characters high quality like main, houses same/white colours.

## Worst-first census (measured, before fix)
1. **WORST CELL (fixed): unmapped vertex-colour built world never
   themed.** Merged props soup (incl. haveli), knockable props,
   house interiors, house silhouettes: MeshStandardMaterial
   roughness .92/.95, envMapIntensity default 1.0 capped to .55 in
   main.ts = 5.5x hero cloth env .10, albedo never theme-graded.
   Linear luminance: interior cream [.86,.79,.64] .794, interior
   lime [.82,.74,.58] .746, chaupal cream2 .725, haveli lime
   [.78,.68,.50] .688, marigoldY .682 — all x0.90-1.08 bake noise
   (worst x1.08), beside graded people/animals/birds capped
   lum ~.68 max at env .10. 19/60 named testLoop RGB triples
   lum>.48, 11 lum>.60. This is the white/same houses read: the
   biggest wall in the village (haveli) + every house interior
   liner was the palest, most env-lit surface family in the game.
2. GLB houses (not fixed, next cell): 6 houses, 1 geometry,
   2 tints only (A wall [.82,.62,.47] lum .651, B [.607,.558,.367]
   lum .554, x texture map), env .35 (3.5x hero), rough .88/.95.
   "Same colours" is literally 3+3 clones; per-house tint variants
   (like PAINT_VARIANTS) are the follow-up, needs Chrome judgement.
   Dakghar flat_paint/flat_metal white base carried by COLOR_0;
   census WARN 5.6% pale verts. Material census: 17/17 GLBs,
   51 rows, zero white-risk, CENSUS OK.
3. Vehicle paint tints near-white (sedan 0xf5efe6 lum .869 etc.)
   are multipliers over authored atlases, not albedo; variants
   already rusty-capped (Drive63). Lamp/emissive hexes saturated
   by design. Road/bridge parapet [1,.99,.95], slab, dash paint
   [1.58,1.53,1.28] are tints over concrete/asphalt maps, not
   albedo — excluded from the cell, still env .55-capped.
4. NPC look/gait params (audited, no change — bounded already):
   cast dyes (dadi magenta 344, woman teal 168, hero indigo 224)
   pass through themeGradeRGB in mergeSkinned; variant hue/val/
   sat/bulk/arm/counter/lean bounded, cadence slide <=1.8%;
   stroll slide Ramesh 0%, Sunita 3.6% (cruise .78 vs authored
   .93, slow-stride law), home 1.0%, dodge/carry 0%, stagger cap
   -0.8% at rate cap 3.2. NPC quality gap vs hero is geometry/
   texture (flat vertex colour + grain vs hero atlas), not a
   palette number — no download-free measurable cell beats #1.

## Fix (3 files, +96/-14, 0 draws/tris/textures)
- theme.ts: new 'plaster' ThemeKind (rough .94, env .18 — between
  cloth .10 and GLB houses .35 — sheen .06, specular .16) +
  themeGradePropsRGB (same rusty grade; authored glow >1.05,
  e.g. lamp globes [1.2,1,.62], passes through).
- testLoop.ts: grade at all 4 bake choke points (props-soup add,
  knockable addLocal, house-interior merge, silhouette) and
  themeMaterial('plaster') at all 4 material sites.
- Measured after (x1.08 noise): haveli lime .688->.583, interior
  lime .746->.607, interior cream .794->.628, cream2 .725->.598,
  marigoldY .682->.581; terra identity kept (lum .298->.298).
  Env .55->.18 on the whole family.

## Tests (targeted only)
theme.test THEME OK (incl. 10 new plaster/props/interior/wiring
asserts), npcGait.test B6 TRACE PASS, material-census CENSUS OK +
CENSUS TEST PASS, houseEnter 447 PASS, propsChunk 19911 PASS,
dead-code-gate PASS, tsc --noEmit exit 0.

## Unproven / integrator notes
- No Chrome screenshot: plaster env .18 + grade is a measured
  palette move, not a judged look. Haveli/interiors will read
  darker/warmer; if too dark, env .18->.25 is the one knob
  (THEME_RECIPE.plaster), do not un-grade albedo.
- MeshPhysicalMaterial replaces MeshStandardMaterial on 4 shared
  materials: same draws, sheen program family already in use.
- Remaining cohesion debt, ranked: per-house tint variants +
  GLB house env .35; road/ground/water/sign env .55 family;
  NPC flat-colour vs hero atlas (asset problem, not palette).
