// Drive79 laneO: GTA-exact vehicle controls, one pure mapping.
//
// Ratin (2026-12-23 20:47): "space brake while turning (W+A+Space)
// not drifting — controls exactly GTA-like." Audit of f62b966:
// the multi-key Set itself was fine (W, A and Space can all be held
// and input.handbrake = keys.has('Space')), but the w23 focus guard
// returned early for Space/arrows whenever the keydown target sat
// inside a native control (button/summary/input/select/textarea).
// W and A are NOT in that guard list, so after any mouse click that
// left focus on a button / the credits summary / the dialogue close
// button, W+A still drove and turned — simple A — while Space never
// entered `keys` at all. Exactly the reported symptom.
//
// GTA rule implemented here: while playing, Space is ALWAYS the
// handbrake (and arrows always drive), no matter what a mouse click
// left focused. A control only keeps Space/arrows when the player
// deliberately keyboard-focused it (:focus-visible — Tab users keep
// full a11y) or it is a text-entry field. Enter always belongs to a
// focused control (it is not a driving key).
//
// Handbrake is an independent channel: it is never cancelled by
// throttle, steer, brake or burnout. W+A+Space = powered handbrake
// drift left; release Space + counter-steer (D) + keep W = catch;
// keep all three held = donut; tap Space = rotation nudge (sim
// hbTail); Space alone straight = rear brake, weaker than S.

export interface DriveInput {
  throttle: number; steer: number; brake: boolean;
  handbrake: boolean; burnout?: boolean;
}

/** Held canonical codes -> one frame of vehicle input (GTA map).
 *  W/Up accelerate, S/Down brake-then-reverse, W+S burnout (not
 *  cycle/on foot), A/D steer (last-key-wins when both), Shift strong
 *  brake, Space handbrake — all composable, none suppresses another. */
export function driveInputFromKeys(
  keys: ReadonlySet<string>, lastSteerKey: string,
  onFoot: boolean, vehicleId: string,
): DriveInput {
  const fwd = keys.has('KeyW') || keys.has('ArrowUp');
  const back = keys.has('KeyS') || keys.has('ArrowDown');
  const L = keys.has('KeyA') || keys.has('ArrowLeft');
  const R = keys.has('KeyD') || keys.has('ArrowRight');
  const burnout = fwd && back && !onFoot && vehicleId !== 'cycle';
  return {
    throttle: burnout ? 1 : back ? -1 : fwd ? 1 : 0,
    steer: L && R
      ? (lastSteerKey === 'KeyA' || lastSteerKey === 'ArrowLeft' ? 1 : -1)
      : L ? 1 : R ? -1 : 0,
    brake: (keys.has('ShiftLeft') || keys.has('ShiftRight')) && !onFoot,
    handbrake: keys.has('Space'),
    ...(burnout ? { burnout: true } : {}),
  };
}

export type KeyClaim = 'game' | 'control';

/** Who owns this keydown: the game, or the focused native control?
 *  `inControl` = target inside input/button/summary/select/textarea;
 *  `textEntry` = input/select/textarea (typing/slider keys);
 *  `focusVisible` = control matches :focus-visible (Tab focus). */
export function gameKeyClaim(
  code: string, inControl: boolean,
  textEntry: boolean, focusVisible: boolean,
): KeyClaim {
  if (!inControl) return 'game';
  if (code === 'Enter') return 'control'; // never a driving key
  const driveKey = code === 'Space' || code.startsWith('Arrow');
  if (!driveKey) return 'game'; // W/A/S/D etc. already drove (w23)
  // Space/arrows: text fields and deliberate Tab focus keep them;
  // lingering mouse-click focus must not eat the handbrake.
  return textEntry || focusVisible ? 'control' : 'game';
}
