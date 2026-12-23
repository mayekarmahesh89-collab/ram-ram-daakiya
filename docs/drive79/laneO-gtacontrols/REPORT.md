# Drive79 Lane O — GTA controls (W+A+Space drift)

Base: f62b966 (drive75). Ratin 2026-12-23 20:47: space brake while
turning (W+A+Space) not drifting, simple A turn; controls exactly
GTA-like.

## Root cause (worst first)

The multi-key Set was innocent: `keys` holds W, A and Space together
and frame input was `handbrake: keys.has('Space')`. The killer was
the w23 focus guard in main.ts keydown (~line 1588): Space and the
arrows returned early whenever the keydown target sat inside a
native control (`input,button,summary,select,textarea`). W/A/S/D
were never in that guard. So after any mouse click that left focus
on a button, the credits summary, or the dialogue close button,
W+A still drove and turned — simple A — while Space never entered
`keys` at all: no handbrake, no drift, exactly as reported. The
minimap (tabindex=0) had the same trap: focused minimap ate Space
as diary-toggle (stopPropagation) instead of handbrake.

## Fix (PATCH.diff, 3 files)

- NEW `rebuild/src/ui/gtaControls.ts` — pure GTA mapping:
  `driveInputFromKeys()` (held codes -> throttle/steer/brake/
  handbrake/burnout) and `gameKeyClaim()` (game vs focused control).
- `rebuild/src/main.ts` — keydown guard now claims Space/arrows for
  the game unless the control is text-entry or Tab-focused
  (`:focus-visible`, a11y preserved); mouse-focused control is
  blurred so Space keyup cannot click it. Minimap Space only opens
  diary when `:focus-visible`. Frame input built by
  `driveInputFromKeys` (identical semantics to the inline code it
  replaces, touch brakeDepth spread kept).
- NEW `rebuild/src/ui/gtaControls.test.ts` — simulated-keys test.
  Integrator: add to package.json test chain:
  `node --experimental-strip-types src/ui/gtaControls.test.ts`

Handbrake is an independent channel: throttle, steer, Shift brake
and burnout never suppress it.

## GTA vehicle controls mapping (the contract)

| Keys | GTA behaviour |
|---|---|
| W / Up | accelerate |
| S / Down | brake, then reverse at a stop |
| A/D or Left/Right | steer (both held: last pressed wins) |
| **W+A+Space** | **powered handbrake drift left** (rear breaks loose, nose rotates in) |
| **W+D+Space** | **powered handbrake drift right** |
| hold W+A+Space | donut — keeps rotating while held |
| release Space + counter-steer (D) + keep W | catch: rear grips, slide straightens under power |
| release Space + straighten | grip returns, drive out |
| tap Space mid-turn | rotation nudge (sim hbTail), no full slide |
| Space alone, straight | rear brake only — weaker than S |
| W+S | burnout; +A/D donuts; release S launches (not cycle) |
| Shift | strong brake (both Shifts) |
| E / F / H / V / C / 1-9 | enter / exit / horn / camera / camera-back / switch gaadi (unchanged) |
| On foot Space / horse Space | jump / jump (unchanged, foot-only) |

Drift strength still per-vehicle in sim (driftGain: pickup 1,
sedan .85, auto/truck .6, lorry .5, bike .4, scooter .35,
tractor .15, cycle .05) — Lane L owns drift physics feel; this
lane guarantees the three keys reach the sim together, every time,
regardless of what a mouse click left focused.

## Tests (simulated keys)

`node --experimental-strip-types gtaControls.test.ts` in this lane
dir: **PASS 205 checks** — W+A+Space in all press orders, W+D+Space,
arrows, release-catch sequence, 180-frame donut hold, Space+Shift,
burnout+Space+A, A->D flick while Space held, S/burnout/cycle/
coast basics, and the focus-claim matrix (mouse-focused button:
Space=game — the bug; Tab-focused/text field: Space=control;
Enter=control).

## Honest limits

- Patch context lines verified verbatim against f62b966 main.ts by
  plain-text comparison; `git apply --check` and full `npm test`
  NOT run in this lane (scratch-clone execution was blocked by a
  runtime security notice on the lane repo content) — integrator
  must apply-check + run full test + tsc before panel install.
- Real-Chrome three-key feel (keyboard ghosting on Ratin's board,
  drift angle/speed) unproven headless; Gate0 still Ratin's drive.
  If W+A+Space still fails after this patch on his keyboard, next
  suspect is hardware ghosting — GTA fallback would be also binding
  handbrake to a second key (e.g. Ctrl is unsafe: Ctrl+W closes
  tab; use e.g. `KeyX` alt-handbrake via remap, already possible in
  diary settings).
