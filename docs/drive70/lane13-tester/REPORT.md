# Drive70 lane13 — tester: worst-first screenshots of Drive67 bundle (14 frames, 1 boot)

Bundle shot: `hidden_files/integrate-all/ram-ram-gate0-drive67.html`
(5,900,884 B, sha256 `aa88df8b1fb23311ee96060dfd3ce5cdc4325fd5723028f3411f146b2bc44e04`;
HUD in-frame reads `DRIVE67+WALKFIX`). Drive68/69 not yet bundled — nothing
newer existed to shoot. Shared repo/panel NOT edited; all work in this folder.
No execution-risk block occurred. Opus 5.5 NOT run.
**SwiftShader headless = framing/contact/presence ONLY — never feel/FPS/sound/
touch. Gate0 UNPASSED until Ratin drives real Chrome.**
Method: copy of drive69 harness (`capture-drive70.mjs`, one added
`drive70Stage`, calm-gate mem floor 650→500MB), ONE boot (291.9s under lane
load spikes to load1 18.4), 512×288 pr=0.5, aa-off + 512 frozen PCF shadow
in-memory only. Total 1496.2s wall, simT 5→38.13, fpsSwiftShaderOnly 0–2,
loadErrors=[], exceptions=0 throughout. Manifest `shots/drive70-manifest.json`
(capturedAt per frame), log `capture.log`, eyeball sheet
`shots/drive70-contact-sheet.png`. Staging labels per frame below
(pinned/teleport/injected/real-keys) — checks gate staging, not quality;
the eyeball verdicts are this lane's, worst first.

## Worst-first frames (eyeballed)

1. **`shots/drive70-13-haveli-interior.png` 13:39:06Z — FAIL, interior NOT
   proven.** Teleport to (-2,38) did not hold: hero ended (-2,41.5), outside
   haveli bounds z≤40.88 (collision push-out), hero not visible in frame at
   all; frame shows courtyard/pool from above + prompt `E/B — Haveli ke
   andar jao`. Entry/interior remains bundle-unproven by this lane.
2. **`shots/drive70-10-seated-truck-close.png` 13:36:20Z — staging PASS,
   eyeball FAIL.** seatedErr=0/contactErr=0/heroVisible=true, yet hero is
   not visible: proof lens sits inside/behind the cargo-bed wall, frame is
   bed side + HUD. Seating/palm/hover unjudgeable. Numeric pass ≠ evidence.
3. **`shots/drive70-02-horse-close.png` 13:27:09Z — clay ceiling + cropped.**
   Pinned graze, camDist 3.2m PASS, but head/neck cropped out of frame top
   (HUD panel eats top ~40%); visible: pinkish barrel, thin straight legs,
   red block saddle, no mane/face. Ratin's "horse a joke" unchanged in Drive67.
4. **`shots/drive70-03-buffalo-close.png` 13:28:30Z** — dark barrel on stilt
   legs, head down/cropped, no readable horns/ears/face, string tail.
   **`04-cow` 13:29:48Z** head hidden behind patch barrel; **`05-goat`
   13:30:39Z** rear view, head cropped; **`06-dog` 13:31:12Z** rear view,
   splayed stick legs. All pinned-graze PASS, all procedural clay. Animal
   fix remains ready-made rigged assets (Quaternius decision pending Ratin),
   no code lane closes this.
5. **`shots/drive70-09-hero-run-close.png` 13:35:37Z — FAIL checks, frame
   ambiguous.** HUD in-frame reads 18 km/h (sprint reached), but post-shot
   probe reads Walk_Loop 5.9 km/h, effSpeed 1.65 — screenshot/probe queue
   lag under SwiftShader makes the trace contradict the pixels. Hero small,
   left-of-centre, partly behind foreground; run form unjudgeable. Compare
   drive69 run trace (Run_Loop, slidePct 28%, plantW [0.09,0] FAIL) — run
   slide/plant debt stands, not re-proven or cleared here.
6. **`shots/drive70-07-hero-idle-close.png` 13:32:48Z / `08-hero-walk-close`
   13:34:37Z — PASS trace, weak pixels.** Idle_Loop foot-ground 0.000m;
   walk Walk_Loop effSpeed 1.6, 5.8 km/h, slidePct 8.4, plantW [1,0],
   cadence 112. But hero is small/left, occluded by foreground pots/pillar
   and HUD; tracking lens lagged behind the moving hero (walk cam still at
   staging flank). Gait quality cannot be judged from these frames.
7. **`shots/drive70-14-canal-stuck-scooter.png` 13:40:24Z — FAIL: not stuck.**
   Teleport canal centre (-40,-2.91) + W held 1.5 sim-s dwell: moved 0.61m,
   kmh 4.6→6.4 at shot, surface `ford`, sinkage 0.026, bogged=false,
   gripScale 0.96 rear, HUD `SCOOTER 3136 rpm 5 km/h` + "Gaadi paani mein
   nahi khadi ho sakti". Scooter drives out of the ford spur — expected at a
   ford, so this does NOT prove/disprove deep-canal stuck; a stuck test must
   stage off-spur in deep water/mud. Water reads flat sheet, scooter tiny.
8. **`shots/drive70-12-houses-exterior.png` 13:38:17Z — FAIL staging drift.**
   Hero teleported (-2,48), ended (-2,53.2) (momentum/interp drift after
   dismount), absent from frame; haveli facade visible right, foreground
   roof occludes centre. Houses form partially readable, entry not shown.
9. **`shots/drive70-11-truck-exterior.png` 13:37:14Z — PASS, cropped.**
   Truck cut off at right edge, cow intrudes foreground centre; tyres/paint
   only partly judgeable. Surface kachcha, kmh 0.
10. **`shots/drive70-01-hud-spawn-mounted.png` 13:25:24Z — PASS, HUD debt.**
    Spawn pickup chase cam fine, but HUD top-left panel + minimap + bottom
    credits bar occlude ~half the 512px frame; same occlusion ruins every
    closeup above. HUD does not scale down — at small windows it IS the game.

## Trace debts (carry forward, none cleared by this lane)

- **Run:** slidePct 28% / plantW [0.09,0] (drive69) vs contradictory
  Walk_Loop probe here; needs a real-Chrome or low-lag capture, not more
  SwiftShader queue-lagged shots.
- **Pickup grasp:** drive68 carryW stall (0.07, excess 78mm, lift timeout)
  not re-shot this lane — still open.
- **Canal stuck:** unproven either way; ford-spur escape shown, deep-water
  bogging (bogged=true, reverse-out) still needs off-spur staging.
- **Haveli/houses entry:** teleport push-out (z 38→41.5) + drift (48→53.2)
  mean portal-glide/entry for every house remains unproven in frames.
- **Curve/ford velocity, truck drive, carry-walk, birds:** not shot this
  lane (one-boot budget); drive42b curve trace (grip boundary 71.5 km/h)
  unchanged, never raise grip.
- **Capture cost:** boot 291.9s + ~50–200s/shot under parallel-lane load;
  screenshot CDP timeout 150s once (late response 202s, slow not dead).
  Tester lanes need load windows or accept ~25min/boot-set.

## Repro

```
node capture-drive70.mjs --bundle ../../integrate-all/ram-ram-gate0-drive67.html \
  --label drive70 --out shots --calm-cap-sec 300 --deadline-sec 1500 \
  --boot-timeout-sec 900 --probe-timeout-ms 180000   # exit 3 (4 FAIL checks above)
```
Files: `capture-drive70.mjs`, `capture.log`, `shots/` (14 PNG+JPG pairs,
manifest, contact sheet), this REPORT.md. No PATCH.diff (tester lane).
