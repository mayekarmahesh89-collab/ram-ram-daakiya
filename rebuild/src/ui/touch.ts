import { appendToBody } from './dom.ts'; // Drive45 w12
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
// Drive32 w23: role="button" now keeps its promise — focusable,
// aria-pressed mirrors held state, Enter/Space press+release, and a
// click with no preceding pointer press (VoiceOver/TalkBack
// double-tap sends click, not a pointer pair) acts as a short press.
// Real pointer presses dedupe the trailing click (700ms window), so
// F can never double-toggle from one finger tap.

export interface TouchOpts {
  /** Fired on every fresh GAS press (cycle pedal tap). */
  onTap: () => void;
  /** Fired on F/E/Q/V/H/T/C/R/TouchCam press, and on Space press (Drive18:
   *  on-foot dialogue advance; driving Space is the held
   *  handbrake in `keys`, the action callback is extra). */
  onAction: (code: string) => void;
  /** DRIVE16 touch brake depth 0..1 while the BRAKE button is held,
   *  undefined on release. Depth = press ramp (.5 on touch, full by
   *  .7s hold — a tap is a firm dab, a hold is a full stop) plus
   *  finger slide (drag down = harder, up = feather, ±.35),
   *  clamped .15..1. Newest BRAKE finger owns slide adjustment;
   *  press/lift transfers never drop or jump depth (Drive17).
   *  Feeds Vehicle Input.brakeDepth in
   *  main.ts; keyboard S/Shift never set it (unchanged). */
  onBrakeDepth?: (depth: number | undefined) => void;
  /** Drive32 w80: fresh steer press order (last-key-wins parity). */
  onSteer?: (code: string) => void;
  /** Drive67 lane12: last finger lifted off a code (Space lift =
   *  short-hop jump cut in main.ts, keyboard keyup parity). */
  onRelease?: (code: string) => void;
}

/**
 * DRIVE17 brake-depth ownership (pure, unit-probed in trace.test.ts).
 * Single finger = Drive16 exactly: .5 on press, ramp to 1 by .7s,
 * slide ±.35 (clamped, (y-y0)/90), depth clamped .15..1.
 * Multi-finger: the NEWEST BRAKE finger owns depth adjustment, but
 * ownership transfers are calibrated to the depth at that instant —
 * pressing a second finger, lifting the owner while another finger
 * remains, or lifting/moving a non-owner never drops or jumps depth.
 * The ramp clock is anchored across transfers (no restart to .5),
 * and a re-owning finger slides from where it currently sits.
 * (Drive16: first finger owned; lifting it cleared depth to
 * undefined even with a second finger still down, so main.ts fell
 * back to binary full-S and the remaining finger could not feather
 * until every finger lifted and re-pressed.)
 */
export class BrakeDepthTracker {
  private ptrs = new Map<number, { y: number; y0: number; slide0: number; seq: number }>();
  private owner = -1;
  private seq = 0;
  private base = .5;   // ramp component at baseT (before slide)
  private baseT = 0;
  get held(): boolean { return this.ptrs.size > 0; }
  isOwner(id: number): boolean { return id === this.owner; }
  private parts(now: number): { base: number; slide: number } {
    const base = Math.min(1, this.base + Math.max(0, now - this.baseT) / 1000 * (.5 / .7));
    const o = this.ptrs.get(this.owner);
    const slide = o ? Math.max(-.35, Math.min(.35, o.slide0 + (o.y - o.y0) / 90)) : 0;
    return { base, slide };
  }
  depth(now: number): number | undefined {
    if (!this.held) return undefined;
    const p = this.parts(now);
    return Math.max(.15, Math.min(1, p.base + p.slide));
  }
  press(id: number, now: number, y: number): number {
    const existing = this.ptrs.get(id);
    if (existing) { existing.y = y; return this.depth(now)!; } // duplicate down: no jump
    if (!this.held) { this.base = .5; this.baseT = now; }
    const cur = this.held ? this.parts(now) : { base: .5, slide: 0 };
    if (this.held) { this.base = cur.base; this.baseT = now; } // anchor ramp, keep depth
    this.ptrs.set(id, { y, y0: y, slide0: cur.slide, seq: ++this.seq });
    this.owner = id; // newest finger owns adjustment from here
    return this.depth(now)!;
  }
  move(id: number, now: number, y: number): number | undefined {
    const p = this.ptrs.get(id);
    if (p) p.y = y; // non-owner moves are remembered, not applied
    return this.depth(now);
  }
  release(id: number, now: number): number | undefined {
    if (!this.ptrs.has(id)) return this.depth(now);
    if (id === this.owner && this.ptrs.size > 1) {
      const cur = this.parts(now); // calibrate the successor BEFORE deleting
      this.ptrs.delete(id);
      let next = -1, bestSeq = -1;
      for (const [pid, p] of this.ptrs) if (p.seq > bestSeq) { bestSeq = p.seq; next = pid; }
      const np = this.ptrs.get(next)!;
      np.slide0 = cur.slide; np.y0 = np.y; // slides from where it sits now
      this.base = cur.base; this.baseT = now; this.owner = next;
    } else {
      this.ptrs.delete(id);
      if (!this.held) this.owner = -1;
    }
    return this.depth(now);
  }
  clear(): void { this.ptrs.clear(); this.owner = -1; }
}

interface BtnSpec {
  code: string;
  label: string;
  sub?: string;
  cls: string;
  aria: string;
  kind: 'hold' | 'tap' | 'action';
}

/**
 * DRIVE18 context sublabels. The static specs below are the
 * driving-a-motor-vehicle labels, but Drive17 corrected the HUD
 * hints for the other two contexts — on foot STOP (Shift) is
 * sprint ('STOP daud'), on the cycle Space is a light rear brake
 * ('◉ halka brake', keyboard hint fixed Drive16) — while the
 * buttons themselves kept saying 'zor brake' / 'drift' in every
 * context. main.ts pushes the context via setContext (below) so
 * button, aria-label and hint agree. Drive60 w01: on foot Space
 * jumps ('kood'); while dialogue is open main.ts onAction still
 * advances talk with it (dlg branch runs first).
 */
export type TouchContext = 'foot' | 'cycle' | 'vehicle';
export const TOUCH_CONTEXT_LABELS: Record<TouchContext,
  Record<'Space' | 'ShiftLeft' | 'KeyC' | 'KeyH', { sub: string; aria: string }>> = {
  foot: {
    Space: { sub: 'koodo', aria: 'Jump (koodo) / advance dialogue' }, // Drive60 w08
    ShiftLeft: { sub: 'daud', aria: 'Sprint (daud)' },
    // Drive63 lane02: C on foot toggles crouch (keyboard parity).
    KeyC: { sub: 'jhuko', aria: 'Crouch toggle (jhuko)' },
    // Drive64 lane15: H on foot is hat/scold (honk()), not horn —
    // the button said 'horn' while the hint said '📯 hat'.
    KeyH: { sub: 'hat', aria: 'Shoo animal (hat)' },
  },
  cycle: {
    Space: { sub: 'halka brake', aria: 'Light brake (halka brake)' },
    ShiftLeft: { sub: 'zor brake', aria: 'Strong brake' },
    // Drive63 lane02: C driving cycles camera back (V/C parity;
    // touch V is the gaadi button, so camera gets its own pair).
    KeyC: { sub: 'cam◀', aria: 'Camera view previous' },
    KeyH: { sub: 'ghanti', aria: 'Bell (ghanti)' },
  },
  vehicle: {
    Space: { sub: 'drift', aria: 'Handbrake drift' },
    ShiftLeft: { sub: 'zor brake', aria: 'Strong brake' },
    KeyC: { sub: 'cam◀', aria: 'Camera view previous' },
    KeyH: { sub: 'horn', aria: 'Horn' },
  },
};

export const TOUCH_CONTEXT_VISIBLE: Record<TouchContext, string[]> = {
  // Drive63 lane02: KeyT baat (talk/stand/handpump was keyboard-only
  // — prompt tap was the only touch route and a gaadi/horse/house
  // line could steal it), KeyC jhuko. Drive60 w08 darwaza (KeyB).
  // Drive64 lane15: Escape removed — it was visible only on foot
  // outside dialogue, where onAction had no Escape branch, and
  // hidden+pointer-none during dialogue (body.dlg-open): a button
  // dead in every state (panel ✕/tap closes talk, taught there).
  // KeyR everywhere: recoveryPrompt teaches 🪢 kholo while towing
  // in ANY context, but the button existed only in a vehicle, so
  // on foot/cycle the taught detach press did not exist.
  foot: ['KeyE','KeyT','KeyQ','Space','KeyB','KeyC','KeyV','KeyH','KeyR'],
  cycle: ['KeyF','Space','KeyV','KeyH','KeyC','TouchCam','KeyR'],
  vehicle: ['KeyF','Space','KeyV','KeyH','KeyR','KeyC','TouchCam'], // Drive43 w10: tow rope was keyboard-only (R) — touch tractor could never attach/detach
};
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
  // Drive8: horn was keyboard-only (H). Drive64 lane15: no Escape
  // button (dead in every state — see TOUCH_CONTEXT_VISIBLE).
  { code: 'KeyH', label: '📯', sub: 'horn', cls: 't-act', aria: 'Horn', kind: 'action' },
  { code: 'KeyR', label: '🪢', sub: 'rassi', cls: 't-act', aria: 'Tow rope attach / detach (rassi)', kind: 'action' },
  { code: 'KeyB', label: '🚪', sub: 'darwaza', cls: 't-act', aria: 'Open or close door (darwaza)', kind: 'action' }, // Drive60 w08
  // Drive63 lane02: T verb (talk / stand / handpump / advance talk)
  // had no touch button at all.
  { code: 'KeyT', label: '💬', sub: 'baat', cls: 't-act', aria: 'Talk / stand / handpump (baat)', kind: 'action' },
  // Drive63 lane02: C = crouch toggle on foot, camera-prev driving
  // (sub/aria relabelled per context above, like Space/STOP).
  { code: 'KeyC', label: 'C', sub: 'cam◀', cls: 't-act', aria: 'Camera view previous', kind: 'action' },
  // Drive63 lane02: camera-next. Touch-only code (keyboard V is
  // camera, but touch V is the gaadi-change button); main.ts maps
  // it to the same camView cycle. Never read from `keys`.
  { code: 'TouchCam', label: '📷', sub: 'camera', cls: 't-act', aria: 'Camera view next', kind: 'action' },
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
export interface TouchHandle {
  (): void; // unmount
  /** Relabel Space/STOP for foot/cycle/vehicle (Drive18). */
  setContext(ctx: TouchContext): void;
}

export function mountTouch(keys: Set<string>, opts: TouchOpts): TouchHandle {
  document.getElementById('touch')?.remove();

  const root = document.createElement('div');
  root.id = 'touch';

  // code -> pointerIds currently holding it (refcount for multi-touch).
  const held = new Map<string, Set<number>>();
  const els = new Map<string, HTMLElement>();
  const subs = new Map<string, HTMLElement>(); // code -> sublabel el
  const disposers: (() => void)[] = [];
  // DRIVE17 brake-depth ownership: newest BRAKE finger owns, transfers
  // calibrated — see BrakeDepthTracker. Timer only advances the ramp
  // under stationary fingers; it runs while ANY brake finger is down.
  const brake = new BrakeDepthTracker();
  let brakeTimer: ReturnType<typeof setInterval> | undefined;
  const emitBrakeDepth = () => opts.onBrakeDepth?.(brake.depth(performance.now()));
  const stopBrakeTimer = () => {
    if (brakeTimer !== undefined) { clearInterval(brakeTimer); brakeTimer = undefined; }
  };
  const clearBrakeDepth = () => {
    brake.clear(); stopBrakeTimer();
    opts.onBrakeDepth?.(undefined);
  };

  const lastPointerAt = new Map<string, number>(); // w23 click dedupe
  const press = (spec: BtnSpec, pointerId: number, clientY = 0) => {
    let ids = held.get(spec.code);
    if (!ids) held.set(spec.code, (ids = new Set()));
    const first = ids.size === 0;
    ids.add(pointerId);
    keys.add(spec.code);
    if (first && (spec.code === 'KeyA' || spec.code === 'KeyD')) opts.onSteer?.(spec.code);
    els.get(spec.code)?.classList.add('on');
    els.get(spec.code)?.setAttribute('aria-pressed', 'true');
    // Every fresh gas press is a pedal tap, even if another finger already
    // holds it (alternating-finger tapping is how cycle sprint works).
    if (spec.kind === 'tap') opts.onTap();
    if (first && (spec.kind === 'action' || spec.code === 'Space'))
      opts.onAction(spec.code); // Drive60: foot Space = jump (dlg advance in main onAction)
    if (spec.code === 'KeyS' && opts.onBrakeDepth) {
      // Second/third finger takes ownership at the CURRENT depth.
      opts.onBrakeDepth(brake.press(pointerId, performance.now(), clientY));
      // Ramp must advance under a stationary finger too.
      if (brakeTimer === undefined) brakeTimer = setInterval(emitBrakeDepth, 40);
    }
  };

  const release = (spec: BtnSpec, pointerId: number) => {
    if (spec.code === 'KeyS' && opts.onBrakeDepth) {
      // Owner lift with a finger remaining: depth carries over, the
      // remaining finger re-owns. Only the LAST lift clears depth.
      opts.onBrakeDepth(brake.release(pointerId, performance.now()));
      if (!brake.held) stopBrakeTimer();
    }
    const ids = held.get(spec.code);
    if (!ids) return;
    ids.delete(pointerId);
    if (ids.size === 0) {
      held.delete(spec.code);
      keys.delete(spec.code);
      opts.onRelease?.(spec.code); // Drive67 lane12
      els.get(spec.code)?.classList.remove('on');
      els.get(spec.code)?.setAttribute('aria-pressed', 'false');
    }
  };

  const releaseAll = () => {
    clearBrakeDepth();
    for (const code of held.keys()) {
      keys.delete(code);
      opts.onRelease?.(code); // Drive67 lane12
      els.get(code)?.classList.remove('on');
      els.get(code)?.setAttribute('aria-pressed', 'false');
    }
    held.clear();
  };

  const makeBtn = (spec: BtnSpec): HTMLElement => {
    const el = document.createElement('div');
    el.className = `t-btn ${spec.cls}`;
    el.dataset.code = spec.code;
    el.setAttribute('role', 'button');
    el.setAttribute('aria-label', spec.aria);
    el.setAttribute('aria-pressed', 'false');
    el.tabIndex = 0; // display:none on fine pointers = not tabbable
    const main = document.createElement('span');
    main.className = 't-main';
    main.textContent = spec.label;
    if (spec.label.length > 2) main.style.fontSize = '13px'; // STOP fits the pedal circle
    el.append(main);
    if (spec.sub) {
      const sub = document.createElement('span');
      sub.className = 't-sub';
      sub.textContent = spec.sub;
      subs.set(spec.code, sub);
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
      press(spec, e.pointerId, e.clientY);
    };
    const up = (e: PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      lastPointerAt.set(spec.code, performance.now());
      release(spec, e.pointerId);
    };
    // w23 assistive activation: click WITHOUT a pointer pair in the
    // last 700ms = AT double-tap / switch control. Short press so
    // hold-buttons still do something (steer nudge, gas tap).
    const click = (e: Event) => {
      e.preventDefault(); e.stopPropagation();
      if (performance.now() - (lastPointerAt.get(spec.code) ?? -1e9) < 700) return;
      press(spec, -2);
      setTimeout(() => release(spec, -2), 160);
    };
    const KB_ID = -3;
    const keydown = (e: KeyboardEvent) => {
      if (e.code !== 'Enter' && e.code !== 'Space') return;
      e.preventDefault(); e.stopPropagation(); // not main's handbrake
      if (!e.repeat) press(spec, KB_ID);
    };
    const keyup = (e: KeyboardEvent) => {
      if (e.code !== 'Enter' && e.code !== 'Space') return;
      e.preventDefault(); e.stopPropagation();
      release(spec, KB_ID);
    };
    const swallow = (e: Event) => { e.preventDefault(); e.stopPropagation(); };
    const move = (e: PointerEvent) => {
      swallow(e);
      // w80: thumb-roll steer transfer (pointer capture otherwise
      // pins the press to the first button until lift+re-press).
      if (spec.code === 'KeyA' || spec.code === 'KeyD') {
        const hit = document.elementFromPoint(e.clientX, e.clientY)
          ?.closest?.('[data-code]') as HTMLElement | null;
        const code = hit?.dataset.code;
        if ((code === 'KeyA' || code === 'KeyD') && code !== spec.code) {
          release(spec, e.pointerId);
          press(code === 'KeyA' ? STEER[0] : STEER[1], e.pointerId, e.clientY);
          try { els.get(code)?.setPointerCapture(e.pointerId); } catch { /* noop */ }
        }
      }
      // DRIVE17: sliding the OWNING brake finger feathers/presses
      // depth; a non-owner's slide is tracked for re-ownership only.
      if (spec.code === 'KeyS' && opts.onBrakeDepth) {
        const d = brake.move(e.pointerId, performance.now(), e.clientY);
        if (brake.isOwner(e.pointerId)) opts.onBrakeDepth(d);
      }
    };

    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('lostpointercapture', up);
    el.addEventListener('pointermove', move);
    el.addEventListener('contextmenu', swallow);
    el.addEventListener('click', click);
    el.addEventListener('keydown', keydown);
    el.addEventListener('keyup', keyup);
    disposers.push(() => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      el.removeEventListener('lostpointercapture', up);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('contextmenu', swallow);
      el.removeEventListener('click', click);
      el.removeEventListener('keydown', keydown);
      el.removeEventListener('keyup', keyup);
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
  root.append(
    cluster('t-left', STEER),
    actions,
    cluster('t-right', PEDALS),
  );
  appendToBody(root);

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

  let context: TouchContext = 'vehicle'; // static specs' labels
  const applyVisible = (ctx: TouchContext) => {
    const vis = new Set(TOUCH_CONTEXT_VISIBLE[ctx]);
    for (const spec of ACTIONS) {
      const el = els.get(spec.code);
      if (el) el.style.display = vis.has(spec.code) ? '' : 'none';
    }
  };
  applyVisible(context);
  const unmount = () => {
    releaseAll();
    for (const d of disposers) d();
    root.remove();
  };
  return Object.assign(unmount, {
    setContext(ctx: TouchContext) {
      if (ctx === context) return;
      context = ctx;
      applyVisible(ctx);
      for (const code of ['Space', 'ShiftLeft', 'KeyC', 'KeyH'] as const) {
        const { sub, aria } = TOUCH_CONTEXT_LABELS[ctx][code];
        const subEl = subs.get(code), el = els.get(code);
        if (subEl) {
          subEl.textContent = sub;
          // 'halka brake' (11ch) in a 46-56px action circle:
          // shrink + nowrap instead of wrapping/clipping.
          subEl.style.fontSize = sub.length > 8 ? '7px' : '';
          subEl.style.letterSpacing = sub.length > 8 ? '0' : '';
          subEl.style.whiteSpace = 'nowrap';
        }
        el?.setAttribute('aria-label', aria);
      }
    },
  });
}
