# Drive71 lane13 — tester: PARTIAL (cron timeout stop 14:11Z) + #14 capture-kit hardening DONE

Bundle shot: `hidden_files/integrate-all/ram-ram-gate0-drive69.html`
(5,920,375 B, sha256 `4e3602851d78026aadd11ba5e990c97e33fc54dd638dcf212b863507b8aed26f`;
HUD in-frame reads `DRIVE69+WALKFIX`). Drive70 bundling by coordinator — not shot.
Shared repo/panel NOT edited; all work in this folder. Opus 5.5 NOT run.
**SwiftShader headless = framing/contact/presence ONLY — never feel/FPS/sound/
touch. Gate0 UNPASSED until Ratin drives real Chrome.**
Attempt 1 killed by runtime/VM restart at boot 150s, zero shots
(`capture-attempt1-runtime-restart.log`). Attempt 2: calm gate passed ~22s,
boot loaded+hero 304.1s, first screenshot CDP timeout 150s (late response
198.1s, slow not dead), then ~50-120s/shot. Stopped by cron execution
timeout at 14:11Z after 8/14 frames, all staging PASS, exceptions=0.
NOT shot: 09 hero-run, 10 seated-truck, 11 truck-exterior, 12 houses,
13 haveli-interior, 14 canal-scooter — those debts remain exactly as
drive70 REPORT left them; nothing here clears them.

## Worst first (eyeballed 01+02; 03-08 staging PASS, eyeball pending)
1. **`shots/drive71-02-horse-close.png` — clay ceiling, HUD occlusion.**
   Pinned graze PASS camDist 4.4m; widened lens (3.2->4.4m, lookY up) fixed
   drive70 head-crop, but HUD panel+minimap+credits still eat top ~half and
   bottom strip; horse small, pinkish barrel, thin straight legs, red block
   saddle, head-down graze, no readable mane/face. Ratin's "horse a joke"
   unchanged in Drive69. Fix = ready-made rigged assets (Quaternius decision
   pending Ratin), no code lane closes this.
2. **`shots/drive71-01-hud-spawn-mounted.png` — PASS staging, HUD debt.**
   Spawn pickup rear chase fine, hero not visible, HUD occludes ~half the
   512px frame. HUD does not scale down — at small windows it IS the game.
3. **03 buffalo / 04 cow / 05 goat / 06 dog** — pinned-graze PASS
   (camDist 4.0/3.8/2.0/1.9m, fleeing=0); pixels NOT eyeballed before stop,
   do not read PASS as form quality. Drive70 verdict (procedural clay,
   cropped heads) not re-proven or cleared.
4. **07 hero-idle** PASS Idle_Loop foot-ground 0.000m; **08 hero-walk** PASS
   Walk_Loop effSpeed 1.6, 5.8 km/h, slidePct 8.4, plantW [1,0], cadence 112
   (same trace values as drive70 — walk trace stable, gait pixels pending).
   Run slide/plant debt (drive69: slidePct 28%, plantW [0.09,0]) NOT re-shot.

## #14 capture-kit hardening — PATCH.diff (scratch, verified)
Brittle anchor proven: upstream `rebuild/tools/capture-drive43.mjs`
literal `const a=t.shadowMapSize===2048?2048:1024;n.shadow.mapSize.set(a,a)`
matches 0 in Drive69 bundle (minifier renamed a/n -> s/i) -> exit 2
`ANCHOR FAIL shadow512: 0 matches`. Drive70 scratch had a local fix that
never went upstream.
`PATCH.diff` (49 lines, vs `rebuild/tools/capture-drive43.mjs`):
- shadow512: generic regex, backref size var, const/let/var + spacing drift.
- aa-off: literal `antialias:!0` -> `/antialias\s*:\s*(?:!0|true)/`.
- patch() regex branch: needle need not be unique — try bounded window
  around EVERY needle hit, require exactly one regex match, else exit 2
  with count. Still fail-loud, never guesses; windows bounded (no unbounded
  regex over base64 GLBs).
Verified: `git apply --check` + apply + cmp vs `capture-drive43.hardened.mjs`
OK in `apply-test/`; hardened `--dry-run` exit 0 on Drive61, Drive67,
Drive69 bundles and Drive69 `--force-inmemory` (patches aa-off,shadow512,
shadow-frozen-pcf[,inmemory-camat,inmemory-stage+probe43]).
Integrator: apply PATCH.diff to repo tools; capture-drive71.mjs already
carries the same hardening + widened lenses vs drive70 crops.

## Repro / resume remaining 6 frames
```
node capture-drive71.mjs --bundle ../../integrate-all/ram-ram-gate0-drive69.html \
  --label drive71 --out shots --calm-cap-sec 420 --deadline-sec 1500 \
  --boot-timeout-sec 900 --probe-timeout-ms 180000
# stopped 14:11Z cron timeout after rank 8; rerun = new boot (~5min boot +
# ~1-2min/shot under lane load). Budget a full window, not 25min with restart.
```
Files: `PATCH.diff`, `capture-drive43.hardened.mjs`, `capture-drive71.mjs`,
`capture.log`, `capture-attempt1-runtime-restart.log`, `shots/` (8 PNG+JPG
pairs + partial manifest), this REPORT.md.
