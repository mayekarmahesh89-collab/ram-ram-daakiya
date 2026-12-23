# Drive78 lane11 — sedan/bike visuals + turning
Base f62b966 (drive75/repo, read-only). Work only this lane dir.
Ratin: sedan very bad/boxy, bike not proper, sedan/bike turning radius poor, white tyres historically.
Gate0 UNPASSED, headless != feel, Opus NOT run. No panel/GitHub/purchases/label/downloads.

## Plan
1. Clone --shared base -> lane11/repo, symlink node_modules (find location).
2. Audit (code, not screenshots — headless limits honest):
   - Sedan/bike geometry source: procedural boxes vs GLB (Digiboy Calicut?), mesh counts, materials, tyre colour values (grep white/tyre/tire/wheel), paint, glass, lights.
   - Turning: maxSteer, wheelbase, steering rate, speed-sensitive steer, turning radius = wheelbase/tan(maxSteer) calc for sedan/bike vs real refs (sedan ~5.5m radius, bike ~2-3m at lock low speed). Check lane04/fleet/tyreWhite/theme tests existing pins.
3. Fix worst visual cell within existing assets only (no downloads): e.g. tyre material if white/light, missing wheel arches/trim/glass contrast, boxy proportions tweak, bike proportions/fork/wheel. Smallest safe diff.
4. Turning radius: only if numbers provably worse than real + safe (increase maxSteer / reduce speed-attenuation at low speed), pin with test computing radius. Avoid destabilising high-speed (keep speed-sensitive curve).
5. Tests: new/updated pinning tyre colour darkness, sedan/bike material/geometry invariants, turning radius bounds. Run targeted fleet/lane04/tyreWhite/theme + tsc.
6. Scratch commit in lane clone, PATCH.diff (git diff base..HEAD), REPORT.md worst-first, honest limits (no visual QA in real Chrome, procedural ceiling).
