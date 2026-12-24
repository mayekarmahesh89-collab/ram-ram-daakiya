# Drive86 lane HARNESS — tester harness fixes (Drive85 REPORT items 4,5,9 + HUD)
2026-12-24 ~01:48–02:00 GMT. Gate0 UNPASSED; headless SwiftShader =
framing/presence only, NOT feel/FPS/sound; Ratin real Chrome decides.
No panel/GitHub. **No captures run**: load gate closed for most of the
lane (MemAvail 230MB at start, 368–462MB during dry-runs, load1
1.43–1.8; brief 874MB blip at 01:52 not used — other lanes running,
boot alone is 65–86s). Delivered: fixed harnesses + selftest +
dry-run proof + minimal game PATCH.diff. Next tester runs captures at
load1<=2 AND MemAvail>=800MB (harness exits 6 otherwise; --force
only stamps loadPoisoned).

## Root causes (from Drive85 manifest + code read at HEAD 1d63808)
- **Bridge (item 5) was a harness false-read, not W failing.** Shot01
  manifest: 1 cam sample, bestAbsZ=59.3 (spawn z), endZ=-16 (the
  teleport target), crossed=true. `__state` is rewritten only per
  rendered frame (main.ts frameBody) and dt is clamped to 0.1s, so at
  SwiftShader fps<<1 the first poll after `__stage.teleport` still
  showed spawn pose; `z > toZ` was already true, loop broke before W
  was meaningfully held. Same shape all 4 crossings.
- **Hero (item 4):** spawn seated in Tacoma, harness never F-exited;
  walk pass required only inFrame/camDist/visible (onFoot=false,
  Idle_Loop in the PASS record).
- **HUD (item 6):** hint is SIM time — `showHint: hintAge < 11`
  sim-s (main.ts:8922) — but the harness waited 60s real at
  dt-clamped fps, so steady still had opacity .92, union 19.37% >
  16.5% bound, 05==06. Occlusion also counted hidden rects.
- **Lane06 shot 13 (item 9):** groups ran seated-first, each paying
  fresh boot (65–86s) + F-exit (98–140s); external rc124 timeout
  killed run3/run4 before the last group, and the manifest was only
  written at the end (stale run1 manifest). F-exit timeout also fell
  through to teleport-while-seated (thar 11 / run2 drag).

## Fixes
`capture-lane13.mjs`
- Hero: F-exit + poll `onFoot && !entry` (retry F once only if no
  exit entry started; named EXIT-TO-FOOT-TIMEOUT) before every hero
  shot; hero staged on foot at east bridge approach (95,-24) away
  from the Tacoma cab; teleport confirmed in __state. Pass requires
  onFoot + displacement>=1m + speed>0.3 (walk, W held during shot),
  jumpAir+lift>0.25 (jump), punch/punchT live (punch, up to 3 taps).
  inFrame alone can never pass again.
- Bridge: W is held only after __state confirms start pose
  (x/z/heading match, seated) — STALE-STATE (frames frozen) vs
  TELEPORT-NOT-REFLECTED named separately; cam-vs-state divergence
  recorded (mesh/chase-cam vs __state). Crossed requires
  start-confirmed + centre visited (|z|<=6.55 near bx) + progress
  past toZ; mid-deck shot at |z|<=3 with z-before/after recorded.
  Held-W-no-progress (frames advancing, 45s real) => focus click +
  key re-dispatch once, then INPUT-NOT-MOVING named FAIL;
  `--velocity-assist` optionally injects __stage.velocity(18) once,
  labelled in manifest, never silent. 60 sim-s bridge timeout.
- HUD: 512x288 set BEFORE navigate; steady waits on hint DOM + simT,
  named HINT-NEVER-FADES if still shown >14 sim-s after boot;
  occlusion excludes visibility:hidden/opacity<=0.05 rects (listed
  as excludedHidden). Bounds unchanged (16.5/20.5).
- Label parameterised `--label` (default Drive85+walkfix); any other
  DriveNN+walkfix literal in bundle refuses. Chrome =
  chromium-1259/chrome-linux64/chrome (CHROME_BIN override) +
  --use-angle=swiftshader --enable-unsafe-swiftshader. Manifest
  written after every shot. Load gate load1>2 or MemAvail<800MB.

`capture-lane06.mjs`
- Boarding groups FIRST (bus-passenger, thar, rpickup — 04/12/13),
  seated after; `--only` accepts veh, kind, shot id or prefix
  (`--only 13` = exactly the owed frame).
- Page reused across groups; reload only if target fleet seed pose
  no longer matches __state.fleet. Boot+F-exit paid once.
- F-exit failure = named group FAIL, never teleport while seated.
  Doorstep teleport confirmed in __state before E (STALE-STATE /
  DOORSTEP-NOT-REFLECTED).
- Boarding camera posed BEFORE E; shot fires at entryFrac
  0.35–0.85 (bundle entryFrac if present, else simT offset);
  pass requires shot state still mid-entry; one exit+re-enter retry
  on BOARDING-WINDOW-MISSED. Seated shots wait 0.5 sim-s pose settle
  after seated confirms (ptruck-06 cab-clip shape); seatedErr=-1
  sentinel recorded, not a pass input.
- Same chrome/label/load-gate/incremental-manifest treatment.

## Game-code patch (proven __state staleness)
`PATCH.diff` vs HEAD 1d63808 (clone --shared in `repo/`, reverse
apply-check ok, `git diff --check` clean; 1 file, +16/-1):
- `__stage.teleport`/`velocity` sync __state pose/speed fields
  immediately (qa-hook is ?proof=1 only; next frame overwrites).
  Without it the fixed harness still works — it waits for a rendered
  frame — the patch just removes the stale window for all harnesses.
- `__state.entryT/entryFrac` added so midclimb shots can assert
  mid-entry progress (phase string alone cannot).
Integrator choice: apply or not; harnesses do not require it
(entryFrac falls back to simT offset). Not built/tested here
(MemAvail<800MB; no npm test run — say so plainly).

## Proof (selftest.log, dry-run.log)
- `node --check` both harnesses ok.
- `--selftest` both PASS: lane13 15 checks incl. Drive85 spawn-z
  sample cannot confirm/cross, seated Idle walk fails, hint .92 is
  not steady; lane06 7 checks incl. boarding-first group order
  (13 in first 3 groups), --only 13 selects 1 shot, post-entry
  boarding shot fails.
- Dry-runs vs drive85/integrator/panel-drive85.html (9,684,608 B,
  sha256 05c4ea37…723269): markers/label/chrome ok, shots+group
  order listed, rc0 — with LOAD-GATE correctly reported
  (MemAvail 406–462MB; a real run would exit 6). Wrong-label
  dry-run refuses rc5 as designed. Dry-run rc0 means bundle/label
  gates pass only, NOT capture-ready under load.

## Next tester (load1<=2, MemAvail>=800MB)
1. `node capture-lane06.mjs --bundle <Drive85/86 bundle> --only 13`
   first (owed frame, single group), eyeball worst-first.
2. Full lane06, then lane13 (`--only bridge` first if time-boxed;
   add `--velocity-assist` only if INPUT-NOT-MOVING appears, and
   report it as assisted).
3. HUD steady: if HINT-NEVER-FADES fires, that is now a game-side
   finding (hintAge/context reset), not staging — report simT wait.
4. Thar seated invisibility / bus grove / door-panel outline
   (Drive85 items 1–3) are game-side, untouched here; re-shoot after
   those lanes land. Gate0 still Ratin Chrome.

## Files (this dir)
REPORT.md, capture-lane13.mjs, capture-lane06.mjs, PATCH.diff,
selftest.log, dry-run.log, repo/ (clone --shared @1d63808 + patch).
