// Drive29 w10: THE settings schema — unifies the three Drive28 shapes
// that erased each other on save (I9 collision):
//   B58 settings.audio{master,music,sfx,muted}      (landed)
//   B59 settings{northUp}                           (landed, sanitizer
//                                                    dropped siblings)
//   B60 flat settings{version,keys,...,muted,volume} (never landed)
// Merged shape (I9): { version:1, northUp, audio{...}, keys,
// cameraSensitivity, subtitleScale, hudScale, reducedMotion,
// colourblindSafe }. B60's flat muted/volume map into audio.muted /
// audio.master (audio block wins if both present — B58 shipped, B60
// didn't). Unknown siblings are preserved verbatim so a future
// builder's field survives this build's saveNow. One sanitizer:
// normalizeSettings(); save.ts delegates, main/diary/audio never
// invent a second shape. Defaults = Drive28 behaviour exactly.
// Remap model (B60): physical e.code -> canonicalCode() before
// main.ts sees it; touch already emits canonical codes, untouched.
import { sanitizeAudioSettings, type AudioSettings } from './audioSettings.ts';
export type { AudioSettings };

export type Action =
  | 'forward' | 'back' | 'left' | 'right' | 'strongBrake' | 'handbrake'
  | 'talk' | 'enter' | 'exit' | 'horn' | 'mute' | 'drop';
export const ACTIONS: { id: Action; label: string; def: string }[] = [
  { id: 'forward', label: 'Chalao / pedal (forward)', def: 'KeyW' },
  { id: 'back', label: 'Brake / reverse', def: 'KeyS' },
  { id: 'left', label: 'Baayein mod (steer left)', def: 'KeyA' },
  { id: 'right', label: 'Daayein mod (steer right)', def: 'KeyD' },
  { id: 'strongBrake', label: 'Zor brake / daud (Shift)', def: 'ShiftLeft' },
  { id: 'handbrake', label: 'Drift / halka brake', def: 'Space' },
  { id: 'talk', label: 'Baat karo (talk)', def: 'KeyT' },
  { id: 'enter', label: 'Gaadi mein baitho (enter)', def: 'KeyE' },
  { id: 'exit', label: 'Bahar niklo (exit)', def: 'KeyF' },
  { id: 'horn', label: 'Horn', def: 'KeyH' },
  { id: 'mute', label: 'Awaaz band/chalu (mute)', def: 'KeyM' },
  { id: 'drop', label: 'Parcel rakho (drop)', def: 'KeyY' },
];
const DEF: Record<Action, string> =
  Object.fromEntries(ACTIONS.map(a => [a.id, a.def])) as Record<Action, string>;

export interface Settings {
  version: 1;
  northUp: boolean;                  // B59 minimap orientation
  audio: AudioSettings;              // B58 block, sole mute/volume home
  keys: Record<Action, string>;      // B60 e.code per action
  cameraSensitivity: number;         // 0.4..2.5, 1 = today
  subtitleScale: number;             // 0.8..1.75, 1 = 16px dialogue
  hudScale: number;                  // 0.8..1.5
  reducedMotion: boolean;
  colourblindSafe: boolean;
  [unknown: string]: unknown;        // preserved future siblings
}
export function defaultSettings(reducedMotionDefault = false): Settings {
  return { version: 1, northUp: false, audio: sanitizeAudioSettings(undefined),
    keys: { ...DEF }, cameraSensitivity: 1, subtitleScale: 1, hudScale: 1,
    reducedMotion: !!reducedMotionDefault, colourblindSafe: false };
}
const clamp = (v: unknown, lo: number, hi: number, dflt: number) =>
  typeof v === 'number' && isFinite(v) ? Math.max(lo, Math.min(hi, v)) : dflt;
const RESERVED = new Set(['Escape', 'Enter', 'NumpadEnter', 'Tab', 'KeyQ',
  'KeyV', 'KeyG', 'KeyL', 'KeyJ', 'KeyR', 'KeyB', 'KeyC', // Drive63 lane01: B darwaza / C jhuko+camera-back are fixed verbs, not actions — remap must not steal them
  'ArrowUp', 'ArrowDown',
  'ArrowLeft', 'ArrowRight', 'Digit1', 'Digit2', 'Digit3', 'Digit4',
  'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9']); // + J diary / R tow (Drive28/59)
export function isBindable(code: unknown): code is string {
  return typeof code === 'string' && !RESERVED.has(code) &&
    /^(Key[A-Z]|Space|ShiftLeft|ShiftRight|Digit0|Semicolon|Quote|Comma|Period|Slash|BracketLeft|BracketRight|Backslash|Minus|Equal|Backquote)$/.test(code);
}
/** Any of the three legacy shapes (or junk) -> unified Settings.
 *  Never throws; no wipe: every recognised field survives. */
export function normalizeSettings(raw: unknown, reducedMotionDefault = false): Settings {
  const d = defaultSettings(reducedMotionDefault);
  if (!raw || typeof raw !== 'object') return d;
  const r = raw as Record<string, any>;
  const keys = { ...DEF }, used = new Set<string>();
  for (const a of ACTIONS) {
    const c = r.keys?.[a.id];
    if (isBindable(c) && !used.has(c)) { keys[a.id] = c; used.add(c); }
    else if (!used.has(DEF[a.id])) used.add(DEF[a.id]);
    else {
      const free = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')
        .map(ch => 'Key' + ch).find(k => !used.has(k) && !RESERVED.has(k));
      if (free) { keys[a.id] = free; used.add(free); }
    }
  }
  // B60 flat muted/volume -> audio block, only where B58 block absent.
  const audioRaw = (r.audio && typeof r.audio === 'object') ? { ...r.audio } : {};
  if (audioRaw.muted === undefined && typeof r.muted === 'boolean')
    audioRaw.muted = r.muted;
  if (audioRaw.master === undefined && typeof r.volume === 'number')
    audioRaw.master = r.volume;
  const known = new Set(['version', 'northUp', 'audio', 'keys',
    'cameraSensitivity', 'subtitleScale', 'hudScale', 'reducedMotion',
    'colourblindSafe', 'muted', 'volume']);
  const extra: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(r)) if (!known.has(k)) extra[k] = v;
  return { ...extra, version: 1, northUp: r.northUp === true,
    audio: sanitizeAudioSettings(audioRaw), keys,
    cameraSensitivity: clamp(r.cameraSensitivity, .4, 2.5, 1),
    subtitleScale: clamp(r.subtitleScale, .8, 1.75, 1),
    hudScale: clamp(r.hudScale, .8, 1.5, 1),
    reducedMotion: typeof r.reducedMotion === 'boolean' ? r.reducedMotion : d.reducedMotion,
    colourblindSafe: r.colourblindSafe === true };
}
/** Remap; binding onto another action SWAPS — no action left dead. */
export function remapKey(s: Settings, action: Action, code: string):
  { settings: Settings; swappedWith: Action | null } | null {
  if (!isBindable(code)) return null;
  const keys = { ...s.keys };
  const other = ACTIONS.map(a => a.id).find(id => id !== action && keys[id] === code) ?? null;
  if (other) keys[other] = keys[action];
  keys[action] = code;
  return { settings: { ...s, keys }, swappedWith: other };
}
/** Physical -> canonical. Bound key -> action default; a default
 *  whose action moved away -> null (dead). ShiftRight aliases the
 *  ShiftLeft strong-brake only while that binding stands (Drive16
 *  both-Shifts), and dies with it. Reserved/other pass through. */
export function canonicalCode(s: Settings, physical: string): string | null {
  for (const a of ACTIONS) if (s.keys[a.id] === physical) return a.def;
  if (physical === 'ShiftRight')
    return s.keys.strongBrake === 'ShiftLeft' ? 'ShiftLeft' : null;
  if (ACTIONS.some(a => a.def === physical)) return null;
  return physical;
}
/** Drive32 w82 (w63 A5): canonical codes in the shared `keys` set
 *  whose physical source a settings change just moved. A key held
 *  across a remap/swap/reset used to latch: keyup canonicalised
 *  under the NEW map to null (or the swap partner), so the canonical
 *  code added at keydown was never deleted and the gaadi kept
 *  accelerating after release. Callers delete these from `keys` on
 *  every settings change; releaseHeldCode below is the keyup half. */
export function staleCanonicalCodes(prev: Settings, next: Settings): string[] {
  const out: string[] = [];
  for (const a of ACTIONS)
    if (prev.keys[a.id] !== next.keys[a.id]) out.push(a.def);
  return out;
}
/** Keyup half of A5: main.ts remembers physical -> canonical at
 *  keydown (`held`); on keyup this returns the canonical code that
 *  keydown actually added — even if a remap moved the binding
 *  mid-hold — or null when this physical key never added one
 *  (pressed inside the diary, modifier chord, touch-held code:
 *  deleting then would kill a touch finger's code). Consumes the
 *  entry so a second keyup is a no-op. */
export function releaseHeldCode(
  held: Map<string, string>, physical: string): string | null {
  const c = held.get(physical) ?? null;
  held.delete(physical);
  return c;
}
export function keyLabel(code: string): string {
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  return { Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'R-Shift',
    Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/',
    BracketLeft: '[', BracketRight: ']', Backslash: '\\', Minus: '-',
    Equal: '=', Backquote: '`' }[code] ?? code;
}
export const bindingLabel = (s: Settings, a: Action) => keyLabel(s.keys[a]);
export function subtitleStyle(scale: number) {
  const k = clamp(scale, .8, 1.75, 1);
  return { textPx: Math.round(16 * k), prevPx: Math.round(13 * k),
    namePx: Math.max(15, Math.round(15 * Math.min(k, 1.25))), // Drive33: spec nameplate floor 15px (was 12, 10 at .8x)
    widthCss: k > 1.25 ? 'min(94vw,640px)' : 'min(92vw,520px)',
    maxHeightCss: '42vh' };
}
export function effectiveHudScale(scale: number, viewportW: number): number {
  const k = clamp(scale, .8, 1.5, 1);
  // w80: old cap forced 0.8 on every phone (8.8px hint). HUD CSS
  // max-width now reserves minimap space; only cap enlargement.
  return viewportW < 520 ? Math.min(k, 1.15)
    : Math.max(.8, Math.min(k, Math.max(.8, (viewportW - 150) / 340)));
}
/** Minimap objective palette. Default = Drive28 identity (amber
 *  ring/carrying, cream target, post-red Dakghar square); safe =
 *  blue/dark-amber/dark-green, shape difference kept. Drive32 w82
 *  (w63 C1b/C2): carrying amber darkened #E69F00/#e08a1e -> #B25F00
 *  (1.67/1.99:1 on the cream map -> 3.44:1) and safe Dakghar
 *  #009E73 -> #005A32 — blue target vs the old green was ΔRGB 37
 *  under deuteranopia (21 tritan); dark green is Δ>=97 from both
 *  blue and amber under deuter/protan/tritan sims and 6.21:1 on
 *  cream (vermillion #D55E00 was rejected: it collapses into the
 *  amber carrying dot, Δ~32). `outline` is stroked around the
 *  objective dot and Dakghar square by minimap.ts: the default
 *  cream target fill is 1.27:1 on cream, the dark outline 12.7:1. */
export function objectivePalette(colourblindSafe: boolean) {
  return colourblindSafe
    ? { target: '#0072B2', carrying: '#B25F00', ring: 'rgba(0,114,178,.9)', dakghar: '#005A32', outline: '#241a08' }
    : { target: '#fff7e8', carrying: '#B25F00', ring: '#B25F00', dakghar: '#b3372a', outline: '#241a08' };
}
export function motionProfile(reduced: boolean) {
  return reduced
    ? { trauma: 0, thump: 0, fovKick: 0, pulse: 0, fogRate: .35, dlgBlendIn: 2.2, dlgBlendOut: 2.2 }
    : { trauma: 1, thump: 1, fovKick: 14, pulse: 1, fogRate: 1.6, dlgBlendIn: 1 / .85, dlgBlendOut: 1 / .7 };
}
// ---- Panel (hosted in the dak diary; applies live, no reload) ----
export function createSettingsPanel(
  initial: Settings, onChange: (s: Settings) => void,
  osReducedMotion = false,
): { el: HTMLElement; refresh: (s: Settings) => void;
     cancelListen: () => void } {
  let s = normalizeSettings(initial);
  const el = document.createElement('section');
  el.setAttribute('aria-label', 'Settings — controls, awaaz, accessibility');
  el.style.cssText = 'font-family:system-ui,sans-serif;color:#fff7e8;' +
    'background:rgba(24,18,10,.92);border:1px solid rgba(255,201,51,.5);' +
    'border-radius:12px;padding:12px 14px;margin-top:12px;text-align:left';
  const emit = (next: Settings) => { s = normalizeSettings(next); render(); onChange(s); };
  let listening: Action | null = null;
  // Drive32 w82 (w63 A8/A9/A10): `listening` used to survive diary
  // close and other control use — reopen and the first Esc/J was
  // swallowed by remap capture (diary would not close), or click a
  // toggle mid-listen and the next letter silently remapped. Any
  // non-remap control interaction and diary close (main wires
  // onClose -> cancelListen) now cancel it, announced in the live
  // status line (`notice` survives render; the listening prompt
  // overrides it while listening). Swap remaps announce both sides
  // (A10: swappedWith was ignored, status stayed empty).
  let notice = '';
  const cancelListen = (renderAfter = true) => {
    if (!listening) return;
    listening = null;
    notice = 'Remap cancel — koi key nahi badli';
    if (renderAfter) render();
    else status.textContent = notice; // slider drag: no DOM rebuild
  };
  // Drive32 w23: render() rebuilds the panel DOM, which used to drop
  // keyboard focus to <body> on every control use — and the remap
  // button then focused its own DETACHED node, so the listening
  // keydown (bound to this section, no longer an ancestor of the
  // focused body) never arrived: click-to-remap was dead. Every
  // control carries data-k; render() restores focus to the same key.
  // Persistent live region: a node created WITH its text in the
  // same render is not reliably announced; this one survives.
  const status = document.createElement('p');
  status.setAttribute('aria-live', 'polite');
  status.style.cssText = 'margin:0 0 6px;font-size:12.5px;min-height:16px;color:#ffd27a';
  const focusKey = (k: string | null) => {
    if (k) el.querySelector<HTMLElement>(`[data-k="${k}"]`)?.focus();
  };
  function render() {
    const active = document.activeElement as HTMLElement | null;
    const restoreK = active && el.contains(active) ? active.dataset?.k ?? null : null;
    el.innerHTML = '';
    const h = document.createElement('h2');
    h.textContent = 'Settings — controls · awaaz · accessibility';
    h.style.cssText = 'font-size:15px;margin:0 0 8px;color:#ffe9b0';
    el.append(h);
    status.textContent = listening ? 'Koi key dabao — Esc = cancel' : notice;
    el.append(status);
    for (const a of ACTIONS) {
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:10px;padding:3px 0';
      const lab = document.createElement('span'); lab.textContent = a.label;
      lab.style.fontSize = '13px';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = listening === a.id ? 'koi key dabao… (Esc = cancel)' : bindingLabel(s, a.id);
      btn.dataset.k = 'remap-' + a.id;
      btn.setAttribute('aria-label', `Remap ${a.label}, currently ${bindingLabel(s, a.id)}`);
      btn.style.cssText = 'min-width:92px;min-height:44px;border-radius:8px;' +
        'border:1px solid rgba(255,201,51,.6);background:rgba(255,201,51,.14);' +
        'color:#ffe9b0;font-weight:700;cursor:pointer';
      btn.onclick = () => { listening = a.id; notice = ''; render(); focusKey('remap-' + a.id); };
      row.append(lab, btn); el.append(row);
    }
    const slider = (label: string, val: number, min: number, max: number,
      fmt: (v: number) => string, set: (v: number) => Settings) => {
      const row = document.createElement('label');
      row.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:10px;padding:5px 0;font-size:13px';
      const out = document.createElement('output'); out.textContent = fmt(val);
      const input = document.createElement('input');
      input.dataset.k = 'slider-' + label;
      input.type = 'range'; input.min = String(min); input.max = String(max);
      input.step = '0.05'; input.value = String(val);
      input.setAttribute('aria-label', label);
      input.style.cssText = 'flex:1;min-height:44px';
      input.oninput = () => { cancelListen(false); // w82 A9, no rebuild mid-drag
        out.textContent = fmt(Number(input.value));
        s = normalizeSettings(set(Number(input.value))); onChange(s); };
      input.onchange = () => render();
      row.append(document.createTextNode(label), input, out); el.append(row);
    };
    const pct = (v: number) => Math.round(v * 100) + '%';
    slider('Camera sensitivity', s.cameraSensitivity, .4, 2.5, pct,
      v => ({ ...s, cameraSensitivity: v }));
    slider('Subtitle size', s.subtitleScale, .8, 1.75, pct,
      v => ({ ...s, subtitleScale: v }));
    slider('HUD size', s.hudScale, .8, 1.5, pct, v => ({ ...s, hudScale: v }));
    slider('Awaaz — master', s.audio.master, 0, 1, pct,
      v => ({ ...s, audio: { ...s.audio, master: v } }));
    slider('Awaaz — gaadi/gaon (sfx)', s.audio.sfx, 0, 1, pct,
      v => ({ ...s, audio: { ...s.audio, sfx: v } }));
    slider('Awaaz — sting (music)', s.audio.music, 0, 1, pct,
      v => ({ ...s, audio: { ...s.audio, music: v } }));
    const toggle = (label: string, val: boolean, set: (v: boolean) => Settings) => {
      const row = document.createElement('label');
      row.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:10px;padding:5px 0;font-size:13px;min-height:44px';
      const input = document.createElement('input');
      input.dataset.k = 'toggle-' + label;
      input.type = 'checkbox'; input.checked = val;
      input.setAttribute('aria-label', label);
      input.style.cssText = 'width:26px;height:26px;flex:none';
      input.onchange = () => { cancelListen(false); emit(set(input.checked)); };
      row.append(document.createTextNode(label), input); el.append(row);
    };
    toggle('Map north-up', s.northUp, v => ({ ...s, northUp: v }));
    toggle('Reduced motion (no camera shake / FOV kick)', s.reducedMotion,
      v => ({ ...s, reducedMotion: v }));
    toggle('Colourblind-safe objective colours', s.colourblindSafe,
      v => ({ ...s, colourblindSafe: v }));
    toggle('Mute (awaaz band)', s.audio.muted,
      v => ({ ...s, audio: { ...s.audio, muted: v } }));
    const reset = document.createElement('button');
    reset.type = 'button'; reset.dataset.k = 'reset';
    reset.textContent = 'Reset settings to defaults';
    reset.style.cssText = 'margin-top:8px;min-height:44px;width:100%;border-radius:8px;' +
      'border:1px solid rgba(255,255,255,.4);background:transparent;color:#fff7e8;cursor:pointer';
    reset.onclick = () => { cancelListen(false); emit(defaultSettings(osReducedMotion)); };
    el.append(reset);
    focusKey(restoreK);
  }
  // Window capture (w23): focus may sit on <body> after a click;
  // the section listener never saw that key. Visible-only, so a
  // diary closed mid-listen cannot remap the next driving key.
  addEventListener('keydown', e => {
    if (!listening || !el.isConnected || el.offsetParent === null) return;
    e.preventDefault(); e.stopPropagation();
    const action = listening; listening = null;
    if (e.code === 'Escape') {
      notice = 'Remap cancel — koi key nahi badli'; render(); return; }
    const r = remapKey(s, action, e.code);
    if (!r) { notice = 'Ye key bandhi nahi ja sakti — dusri dabao'; render(); return; }
    // w82 A10: announce the new binding and the swap partner.
    const label = ACTIONS.find(a => a.id === action)!.label;
    notice = `${label} = ${keyLabel(e.code)}` + (r.swappedWith
      ? ` · ${ACTIONS.find(a => a.id === r.swappedWith)!.label} ko ` +
        `${keyLabel(r.settings.keys[r.swappedWith])} mila (swap)` : '');
    emit(r.settings);
  }, true);
  render();
  return { el, cancelListen: () => cancelListen(),
    refresh: (next: Settings) => { listening = null; s = normalizeSettings(next); render(); } };
}
