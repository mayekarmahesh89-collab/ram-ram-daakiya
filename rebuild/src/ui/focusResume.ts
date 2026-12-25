// Tab-away can swallow the keyup, so a held key sticks (Space used
// to stay down after a button stole focus). main.ts already clears
// its key Set on blur and visibilitychange; we also synthesize the
// keyups so a swallowed release still drops, and we put up a
// click-to-resume prompt that is not a <button> (a focused button
// eats Space).

import { GameAudio } from './audio.ts';
import { titleBlocking } from './titleGate.ts';

const CODES = [
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'Space', 'ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight',
  'KeyE', 'KeyF', 'KeyQ', 'KeyX', 'KeyR', 'KeyC', 'KeyH', 'KeyJ', 'KeyU',
  'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9',
];

let installed = false;
let onResumeKey: ((e: KeyboardEvent) => void) | null = null;

export function installFocusResume(): void {
  if (installed || typeof document === 'undefined' || typeof window === 'undefined') return;
  installed = true;
  const el = document.createElement('div');
  el.id = 'focus-resume';
  el.setAttribute('role', 'button');
  el.tabIndex = -1;
  el.style.cssText = 'display:none;position:fixed;inset:0;z-index:80;align-items:center;justify-content:center;background:rgba(20,14,8,.72);color:#f4e7c8;font:20px/1.4 system-ui,sans-serif;cursor:pointer';
  el.textContent = 'wapas aao';
  const mount = () => { if (document.body && !el.isConnected) document.body.appendChild(el); };
  if (document.body) mount();
  else document.addEventListener('DOMContentLoaded', mount);

  const pause = () => { showFocusResume(); };
  const resume = (e: Event) => {
    if (el.style.display === 'none') return;
    e.preventDefault();
    e.stopImmediatePropagation();
    hideFocusResume();
    void GameAudio.resumeLatest();
  };
  onResumeKey = (e: KeyboardEvent) => {
    if (el.style.display === 'none') { disarmResumeKey(); return; }
    resume(e);
  };
  window.addEventListener('blur', pause);
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  el.addEventListener('pointerdown', resume);
}

// Window capture only while the prompt is showing, so any key can
// resume audio inside the gesture. Removed on hide — a leftover
// capture listener would stopImmediatePropagation on play keys.
function armResumeKey(): void {
  if (!onResumeKey) return;
  window.addEventListener('keydown', onResumeKey, true);
}

function disarmResumeKey(): void {
  if (!onResumeKey) return;
  window.removeEventListener('keydown', onResumeKey, true);
}

function hideFocusResume(): void {
  const el = document.getElementById('focus-resume');
  if (el) el.style.display = 'none';
  disarmResumeKey();
}

/** Blur / hidden tab: drop swallowed holds and show the prompt.
 *  main.ts calls this from blur and visibilitychange, then clears
 *  its key Set. No-op while the title card is up. */
export function showFocusResume(): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  if (titleBlocking()) return;
  for (const code of CODES) {
    window.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true }));
  }
  const el = document.getElementById('focus-resume');
  if (!el) return;
  el.style.display = 'flex';
  armResumeKey();
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
}
