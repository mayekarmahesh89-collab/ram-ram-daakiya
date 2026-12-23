# Drive78 lane14 — tester worst-first BASELINE (2026-12-23)
Parent PLAN: ../../PLAN.md (read first). Lane PLAN.md did not exist; created here.
Bundle: hidden_files/drive75/panel-drive75.html sha256 cece543d4a25bff0e252b341dc0d7ecc7e92bbf39df9a728671c752895ad9161 (verified).
Goal: fresh baseline frames on the Drive75 bundle for Drive78 comparison,
same cells/ranks as Drive76 tester so deltas are apples-to-apples.
Cells worst-first: bike turn-in (rank6), haveli exit (2), HUD occlusion
(3 tacoma spawn/HUD), sedan (4 dry seed + 5 E entry), jump (9),
bridge walk (7), porch (8); plus haveli W-walk entry (1) for continuity.
Method: reuse Drive76 harness verbatim (capture-drive78-baseline.mjs =
copy of drive76/tester/capture-drive76.mjs; aa-off + frozen 512 shadow
in memory only, bundle on disk untouched). Label drive78base.
Eyeball every frame; manifest json in shots/. REPORT.md worst-first
with capturedAt timestamps + staging pass/fail per frame.
NO repo/panel/GitHub edits. SwiftShader = framing/contact/presence only,
never feel/FPS/sound/touch. Gate0 UNPASSED. Opus 5.5 NOT run.
