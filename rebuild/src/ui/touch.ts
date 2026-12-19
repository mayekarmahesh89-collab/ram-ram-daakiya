// On-screen touch controls (Team D). File-isolated: director wires this into
// main.ts — see integration snippet in the handoff report.
//
// Buttons feed the SAME codes the keyboard path uses into the shared `keys`
// set (KeyA/KeyD steer, KeyW gas, KeyS brake-then-reverse), so sim/camera
// code needs no touch-specific branches. F/E/Q are momentary actions: the
// code is added to `keys` while held (mirroring keydown/keyup) AND reported
// via onAction on press, since main.ts dispatches those on keydown, not by
// polling. Gas additionally fires onTap on every fresh press — that is the
// cycle pedal tap (keyboard: KeyW keydown -> v.tap()).
//
// Visibility is CSS-only: #touch is display:none except under
// @media (pointer:coarse) in index.html. No form elements; buttons are
// divs with role="button". Multi-touch safe: each button tracks its own
// pointerIds, so steer + gas + action can be held simultaneously.

export interface TouchOpts {
  /** Fired on every fresh GAS press (cycle pedal tap). */
  onTap: () => void;
  /** Fired on F/E/Q press with 'KeyF' | 'KeyE' | 'KeyQ'. */
  onAction: (code: string) => void;
}

interface BtnSpec {
  code: string;
  label: string;
  sub?: string;
  cls: string;
  aria: string;
  kind: 'hold' | 'tap' | 'action';
}

const STEER: BtnSpec[] = [
  { code: 'KeyA', label: '◀', cls: 't-steer', aria: 'Steer left', kind: 'hold' },
  { code: 'KeyD', label: '▶', cls: 't-steer', aria: 'Steer right', kind: 'hold' },
];
const ACTIONS: BtnSpec[] = [
  { code: 'KeyF', label: 'F', sub: 'out', cls: 't-act', aria: 'Get out / on foot', kind: 'action' },
  { code: 'KeyE', label: 'E', sub: 'enter', cls: 't-act', aria: 'Enter / hijack vehicle', kind: 'action' },
  { code: 'KeyQ', label: 'Q', sub: 'shove', cls: 't-act', aria: 'Shove', kind: 'action' },
  // Drift/handbrake had NO touch button — Space was keyboard-only.
  { code: 'Space', label: '◉', sub: 'drift', cls: 't-act', aria: 'Handbrake drift', kind: 'hold' },
  // Drive7: touch had no way to change vehicle (1-6 keyboard-only).
  { code: 'KeyV', label: '🚗', sub: 'gaadi', cls: 't-act', aria: 'Change vehicle', kind: 'action' },
  // Drive8: horn + dialogue-close were keyboard-only (H / Esc).
  { code: 'KeyH', label: '📯', sub: 'horn', cls: 't-act', aria: 'Horn', kind: 'action' },
  { code: 'Escape', label: '✕', sub: 'band', cls: 't-act', aria: 'Close dialogue', kind: 'action' },
];
const PEDALS: BtnSpec[] = [
  { code: 'KeyW', label: '▲', sub: 'gas', cls: 't-pedal t-gas', aria: 'Accelerate / pedal', kind: 'tap' },
  { code: 'KeyS', label: '▼', sub: 'brake', cls: 't-pedal t-brake', aria: 'Brake / reverse', kind: 'hold' },
  // Drive8: strong brake (Shift equivalent) had no touch button.
  { code: 'ShiftLeft', label: 'STOP', sub: 'zor brake', cls: 't-pedal t-brake', aria: 'Strong brake', kind: 'hold' },
];

/**
 * Mount touch controls into document.body. Returns an unmount function that
 * removes the DOM, listeners, and any codes this mount put into `keys`.
 * Safe to call again: a previous #touch root is removed first.
 */
export function mountTouch(keys: Set<string>, opts: TouchOpts): () => void {
  document.getElementById('touch')?.remove();

  const root = document.createElement('div');
  root.id = 'touch';

  // code -> pointerIds currently holding it (refcount for multi-touch).
  const held = new Map<string, Set<number>>();
  const els = new Map<string, HTMLElement>();
  const disposers: (() => void)[] = [];

  const press = (spec: BtnSpec, pointerId: number) => {
    let ids = held.get(spec.code);
    if (!ids) held.set(spec.code, (ids = new Set()));
    ids.add(pointerId);
    keys.add(spec.code);
    els.get(spec.code)?.classList.add('on');
    // Every fresh gas press is a pedal tap, even if another finger already
    // holds it (alternating-finger tapping is how cycle sprint works).
    if (spec.kind === 'tap') opts.onTap();
    if (spec.kind === 'action') opts.onAction(spec.code);
  };

  const release = (spec: BtnSpec, pointerId: number) => {
    const ids = held.get(spec.code);
    if (!ids) return;
    ids.delete(pointerId);
    if (ids.size === 0) {
      held.delete(spec.code);
      keys.delete(spec.code);
      els.get(spec.code)?.classList.remove('on');
    }
  };

  const releaseAll = () => {
    for (const code of held.keys()) {
      keys.delete(code);
      els.get(code)?.classList.remove('on');
    }
    held.clear();
  };

  const makeBtn = (spec: BtnSpec): HTMLElement => {
    const el = document.createElement('div');
    el.className = `t-btn ${spec.cls}`;
    el.dataset.code = spec.code;
    el.setAttribute('role', 'button');
    el.setAttribute('aria-label', spec.aria);
    const main = document.createElement('span');
    main.className = 't-main';
    main.textContent = spec.label;
    if (spec.label.length > 2) main.style.fontSize = '13px'; // STOP fits the pedal circle
    el.append(main);
    if (spec.sub) {
      const sub = document.createElement('span');
      sub.className = 't-sub';
      sub.textContent = spec.sub;
      el.append(sub);
    }
    els.set(spec.code, el);

    const down = (e: PointerEvent) => {
      // Keep the press off main.ts's window pointer handlers: no camera
      // drag from a button press (audio resume is the integrator's job —
      // call it from onTap/onAction, see handoff snippet).
      e.preventDefault();
      e.stopPropagation();
      try { el.setPointerCapture(e.pointerId); } catch { /* already released */ }
      press(spec, e.pointerId);
    };
    const up = (e: PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      release(spec, e.pointerId);
    };
    const swallow = (e: Event) => { e.preventDefault(); e.stopPropagation(); };

    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('lostpointercapture', up);
    el.addEventListener('pointermove', swallow);
    el.addEventListener('contextmenu', swallow);
    disposers.push(() => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      el.removeEventListener('lostpointercapture', up);
      el.removeEventListener('pointermove', swallow);
      el.removeEventListener('contextmenu', swallow);
    });
    return el;
  };

  const cluster = (cls: string, specs: BtnSpec[]): HTMLElement => {
    const c = document.createElement('div');
    c.className = `t-cluster ${cls}`;
    for (const s of specs) c.append(makeBtn(s));
    return c;
  };

  const actions = cluster('t-actions', ACTIONS);
  // Drive8: 7 action buttons overflow portrait width in one row — wrap
  // upward (cluster is bottom-anchored, right-aligned) instead.
  actions.style.flexWrap = 'wrap-reverse';
  actions.style.justifyContent = 'flex-end';
  actions.style.maxWidth = '64vw';
  root.append(
    cluster('t-left', STEER),
    actions,
    cluster('t-right', PEDALS),
  );
  document.body.append(root);

  // A finger lifted outside the webview / app switch must not leave a
  // stuck throttle or steering key behind.
  const onBlur = () => releaseAll();
  const onVis = () => { if (document.hidden) releaseAll(); };
  addEventListener('blur', onBlur);
  document.addEventListener('visibilitychange', onVis);
  disposers.push(() => {
    removeEventListener('blur', onBlur);
    document.removeEventListener('visibilitychange', onVis);
  });

  return () => {
    releaseAll();
    for (const d of disposers) d();
    root.remove();
  };
}
