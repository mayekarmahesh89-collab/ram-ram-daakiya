# Drive78 lane11 — sedan/bike visuals + turning (REPORT)

Base f62b966, scratch commit dea5afd in lane11/repo, PATCH.diff alongside.
Gate0 UNPASSED. Headless != feel. Opus NOT run. No panel/GitHub/purchases/
label/downloads. No visual QA in real Chrome — material numbers below are
measured from the shipped GLBs + code, not screenshots; Ratin's screen decides.

## Worst first

1. **Root-cause bug: Digiboy `trim` was classified as rim metal.**
   `classify()` in assets.ts tested `/rim/i` before the trim branch, and
   "trim" contains "rim" — so sedan trim (5,016 tris: bumpers/grille/
   arches/interior) and bike trim+fork_trim (11,318 of 18,382 tris:
   engine/frame/exhaust/fork) got rim treatment (metalness .45, rough
   .42, dusty-steel lerp) and never reached the matte trim branch.
   Fixed: exact `/^trim$/i` returns 'trim' before the rim test.
2. **Trim/rim palette cells are near-black; wheels had no hub.**
   Measured base x COLOR_0 median x palette-texel median (linear):
   sedan trim eff (.009,.006,.004) ~sRGB(30,25,20); bike trim/fork_trim
   the same; sedan/lorry rim eff (.008,.005,.003) — darker than the
   treated tyre (~.021), so each wheel read as one black disc and the
   bike as a black blob around its maroon tank. Dead palette map
   flipped the same prims pale greige (base .66/.62/.56; census
   whiteRisk only gates min>=.80) — the white-tyre failure family.
   Fix (`darkCellFix`, same map-drop pattern as Drive72 bike paint):
   sedan/bike/lorry trim -> map dropped, set 0x453d33 dusty warm dark
   (lum ~.05, >1.8x tyre, warm, matte rough>=.8); sedan/lorry rim ->
   map dropped, set 0x5c554b dusty steel (lum ~.09, hub reads, max
   channel <.2, never pale). COLOR_0 shading kept. Bike rim palette
   cell is bright (eff ~.061) and already reads — untouched.
   Trade-off: trim's ~10% bright palette cell (chrome/mirror accents,
   texel p90 sRGB 128-172) is lost to uniform dusty trim.
3. **Sedan "boxy" is not geometry.** Sedan GLB is a real Digiboy model:
   14,540 tris, body_paint 2,184, trim 5,016, glass 60 (flat panes),
   4x(tyre 512 + rim 468). Bike 18,382 tris. The slab read came from
   ochre shell + near-black trim/glass/seat with black-disc wheels —
   no separation. This lane fixes separation within existing assets;
   it does not add door shutlines, arches or body surfacing (that needs
   new assets/modelling, out of lane scope, no downloads).
4. **Turning radius: numbers are already tight/physical — no change.**
   Kinematic Rmin = wb/tan(steerDeg): sedan 2.45/tan40 = 2.92m (real
   sedan ~3.8m), bike 1.236/tan36 = 1.70m. Measured steady full-lock
   (speed-pinned coast): sedan R 4.0/7.4/18.6m @10/20/40kmh, bike
   2.5/5.1/16.5m; lat @40 .68/.76g inside grip .86/.80 — grip-bound,
   not rack-bound. Tightening radiusFull was already bisected/reverted
   in Drive72 (B28 shelf) and Drive73 gave the bike its lat-g law;
   another cut would be non-physical and trace-risky. Pinned instead
   (drive78Lane11.test.ts: kinematic Rmin, R bands +-15% monotonic,
   lat inside grip, partial-lock monotonic @20).
   Open anomaly for a physics lane (not fixed here): full-lock coast
   beta sedan -13.0deg @15 / -10.2 @20, bike +12.3 @25 (pickup similar
   -12.3 @15) — authored delta at village speed sits past the Pacejka
   peak, so the car slides/washes rather than carving; that, plus
   keyboard tap-duty partial lock (sedan steer .5 @20 = R11.7m), is
   the likely "turning radius poor" feel, not the lock itself.
5. **Tyres themselves are already dark in every load state**
   (Drive59/63/64/68: base .027/.023/.019, darken .88/.84/.78, rim cap,
   env cap .25; tyreWhite 104/0). The remaining white read was the
   rim/trim cells above, now map-independent.

## Tests (targeted, all pass)
- drive78Lane11.test.ts (new, added to package.json chain): 49 PASS / 0 FAIL
  — trim/rim set colours decoded+dead map, separation from tyre black,
  warm/not-pale bounds, bike-rim/pickup untouched, radius pins.
- fleet.test.ts 670/670; lane04Vehicles 120/0 (sedanR40=18.4 bikeR40=16.0);
  tyreWhite 104/0; theme OK; tsc --noEmit exit 0.
- Full npm test / trace NOT run (lane scope); integrator should run it —
  classify change also moves trim from gloss to matte merge band
  (rough .42 -> >=.8), same-parent merge only, draws unchanged or fewer.

## Files
- rebuild/src/world/assets.ts (+47): darkCellFix + rim/trim branches + classify order.
- rebuild/src/world/drive78Lane11.test.ts (new), rebuild/package.json (chain).
- PLAN.md, PATCH.diff (230 lines), this REPORT.md in lane11/.
