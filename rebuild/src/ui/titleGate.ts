// Click-or-key title. Audio resume has to happen inside the gesture
// or autoplay blocks the wake bell. Node tests have no document, so
// the gate is already clear and the opening clock is not held.

import { GameAudio } from './audio.ts';

const LINE = 'Ram Ram. Pehla parcel Dakghar se.';

let cleared = typeof document === 'undefined';
const waiters: Array<() => void> = [];
let onTitleKey: ((e: Event) => void) | null = null;

export function titleBlocking(): boolean {
  return !cleared;
}

export function onTitleClear(fn: () => void): void {
  if (cleared) fn();
  else waiters.push(fn);
}

export function armTitle(): void {
  if (cleared || typeof document === 'undefined') return;
  if (document.getElementById('title-gate')) return;
  const el = document.createElement('div');
  el.id = 'title-gate';
  el.setAttribute('role', 'button');
  el.tabIndex = -1;
  el.style.cssText = 'position:fixed;inset:0;z-index:90;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;background:#1c140c;color:#f4e7c8;font:22px/1.4 system-ui,sans-serif;text-align:center;padding:24px;cursor:pointer';
  const line = document.createElement('p');
  line.id = 'title-line';
  line.style.cssText = 'margin:0;font-size:28px;letter-spacing:.01em';
  line.textContent = LINE;
  const sub = document.createElement('p');
  sub.style.cssText = 'margin:0;font-size:14px;opacity:.8';
  sub.textContent = 'Click or any key';
  el.append(line, sub);
  const mount = () => { if (document.body && !el.isConnected) document.body.appendChild(el); };
  if (document.body) mount();
  else document.addEventListener('DOMContentLoaded', mount);
  const go = (e: Event) => {
    e.preventDefault();
    e.stopImmediatePropagation();
    void GameAudio.resumeLatest();
    clear();
  };
  // Capture so the dismiss key does not also drive the game. Must
  // come off the window on dismiss — click never fires this listener,
  // and a leftover stopImmediatePropagation swallows every later key.
  onTitleKey = go;
  window.addEventListener('keydown', go, true);
  el.addEventListener('pointerdown', go);
}

function clear(): void {
  if (cleared) return;
  cleared = true;
  if (onTitleKey) {
    window.removeEventListener('keydown', onTitleKey, true);
    onTitleKey = null;
  }
  document.getElementById('title-gate')?.remove();
  for (const fn of waiters.splice(0)) fn();
}
