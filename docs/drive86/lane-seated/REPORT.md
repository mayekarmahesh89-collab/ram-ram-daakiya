# Drive86 lane SEATED — thar invisible / ptruck cab-side clip
Base 1d63808 (Drive85+walkfix, untouched). Gate0 UNPASSED;
headless != feel. No panel/GitHub/purchases/multiplayer.
PATCH.diff = git diff vs 1d63808, 3 files, +61/-8.

## Worst first
1. **Thar "seated invisible" was never a seated frame, and the
   boarding frame's hero was gliding in from a stale start.**
   Drive85 item 1 rests on 12-thar-entry-midclimb (boarding;
   11-thar-side34 seated never happened — exit-to-foot timed
   out, hero on foot beside the Tacoma). Root cause in code:
   `startEntry` took the entry-path start from
   `hero.group.position` (rendered/interpolated), while the
   caller had already flipped `v.x/v.z` to the vehicle. After
   the tester's proof teleport at SwiftShader frame rates, no
   frame need render before E, so the path started at the
   pre-teleport spot. `buildEntry` then baked that far start
   into the capped 1.20-1.35s duration: measured pre-fix,
   thar from local (-60,-40) peaks **184.9 m/s**, ptruck from
   (-40,30) **123.5 m/s**, hero absent/out-of-frame for most
   of the entry while `heroVisible=true` (it is only
   `group.visible`) and `seatedErr=-1` (weight<1 sentinel).
   Seat socket/parenting were NOT the fault: SEAT.thar
   (-.42,.95,.10), `seatLocalPos` y=.154, crown ~1.87 in an
   open tub (GLB body single prim, no glass, height 2.00);
   rpickup with near-identical socket renders seated fine
   (09/10). Thar seated look remains UNPROVEN until re-shot
   with the assert below — this lane does not claim it.
2. **Ptruck 06 clip = mid-entry frame read as seated.**
   `onFoot`/vehicle flip at the E-press by design (save/
   velocity law, input locked during entry, main.ts:6753);
   pose settles entryDur (1.30s sim) later. Tester
   `seatedConfirmed = !onFoot && vehicle` plus its 120s poll
   timeout under load (exit-to-foot took 104s real for 1.25s
   sim) shot the swing beat: body outside the closed cab
   side, `seatedErr=-1`; by 07 `seatedErr=0`, hero inside.
   Residual player-facing gap, NOT fixed here: ptruck/bus
   (kind `step`) and thar/rpickup (kind `door`, no hinge in
   single-atlas GLB) cross the closed side panel during the
   ~0.3s swing — NOSWING, needs GLB door split like
   pickup/truck, not a socket tweak. Also noted: bus/ptruck
   passenger-side step swing peaks ~8.9 m/s root speed from
   a legal doorstep (pre-existing, contact-climb exempt).
3. Fix (minimal, 3 files):
   - `main.ts`: `enterParked`/hijack capture the authoritative
     foot pose (`v.x/v.z/v.heading`) BEFORE the flip and pass
     it to `startEntry`; rendered position is fallback only.
   - `entryPath.ts`: out-of-gate start snaps to the nearer
     doorstep (approach beat zero, climb unchanged) — a stale
     start can never resurrect as a cross-map glide.
   - `main.ts` `__state`: new pose-truth fields
     `seated: !onFoot && !entry` and `entryK` (0..1|null).
     Capture rule: assert `seated && seatedErr>=0` before
     calling any frame seated; `!onFoot` alone is the
     E-press flip, `heroVisible` is only the group flag.

## Proof (targeted only, RAM-tight; no full npm/bundle)
- Pre-fix probe (node strip-types, entryPath only): thar
  far-start maxSpeed 184.9 m/s, ptruck 123.5 m/s, legal
  doorstep thar 3.3 m/s.
- `node --experimental-strip-types src/world/entryPath.test.ts`
  (node_modules symlinked from integrator clone for the run,
  removed after): **1815 PASS / 0 FAIL**, incl. 52 new
  far-start checks (13 vehicles x 2 far starts x snap+settle;
  snap equivalence vs legal-doorstep maxSpeed, s0 == doorstep
  <1cm, settles seatedW=1 on seat socket).
- `tsc --noEmit`: rc 0, no errors (30s).
- Walkfix/Drive20: untouched (diff is main.ts entry/state +
  entryPath + its test only; no label/socket/pose changes).

## Next tester/integrator
Re-shoot thar seated + ptruck side34 asserting
`__state.seated && seatedErr>=0` (not `!onFoot`), boarding
shot at `entryK` ~0.5; expect hero present at doorstep from
frame 1 of entry. NOSWING side-crossing (ptruck/bus/thar/
rpickup) still needs GLB door-split lane. Gate0 = Ratin
real Chrome.
