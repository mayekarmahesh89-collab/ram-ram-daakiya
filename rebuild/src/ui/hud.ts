// Drive28 B59 (L9 B5): player HUD as a pure render function.
// main.ts owns state + the 10 Hz throttle; this owns the markup so
// the declutter rules are unit-testable without a browser:
//  - build label is caller-owned (HudState.buildLabel): hardcoding
//    it here shipped a stale "Drive31" into the next drive (w21)
//  - objective line: words, no emoji pile-up (one glyph max: arrow)
//  - par timer hidden until parcel #3 (deliveries>=2): no pressure
//    while the loop is still being taught
//  - Shor/Izzat paired brass gauges, always both shown (Izzat from
//    0); Shor bar carries a refusal tick at 45/100 and turns red
//    past it — replaces the unreadable "Shor n/45" (cap is 100)
//  - driving HUD <= 3 lines: top / objective / gauges. Gear+rpm
//    fold into the top line; hint + msg are transient overlays the
//    caller appends (hint fades, msg expires) — not counted lines.
export interface HudState {
  onFoot: boolean; vehicleId: string; kmh: number;
  gear: number | string; rpm: number; rpmFrac: number; showGear: boolean;
  arrowDeg: number; carrying: boolean; urgent: boolean;
  parcelKind: '' | 'fragile' | 'heavy';
  targetName: string; targetIsDoor: boolean; distM: number;
  tLeftS: number; deliveries: number;
  goldLeftS?: number; // Drive36 w11: gold window left; absent/<=0 = none
  rupees: number; izzat: number; shor: number; rank: string;
  streak: number; brakeFade: number;
  brakeWarn01?: number; // X08 pre-bite heat warning 0..1
  esc01?: number; // Drive51 w04 ESC lamp 0..1 (intervention live)
  hint: string; hintOpacity: number; showHint: boolean;
  msg: string; msgOpacity: number;
  loadError: string; debugLine: string; // '' = omit
  buildLabel?: string; // caller-owned version proof; ''/absent = omit
  colourblindSafe?: boolean; // w82 colourblind HUD palette

}

const esc = (s: string) => s.replace(/[&<>"]/g,
  ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]!));

// w21: a NaN/Infinity readout must never print "NaN km/h" or a
// width:NaN% bar — every numeric field is finite-clamped here, the
// one place all HUD numbers pass through.
const fin = (v: number, fb = 0) => Number.isFinite(v) ? v : fb;
const clamp = (v: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, fin(v, lo)));

function gauge(label: string, raw: number, cls: string, tickAt?: number): string {
  const value = clamp(raw, 0, 100);
  const pct = value.toFixed(0);
  const tick = tickAt === undefined ? ''
    : `<b class="hud-tick" style="left:${tickAt}%"></b>`;
  return `<span class="hud-gauge ${cls}"><small>${label}</small>` +
    `<span class="hud-bar"><i style="width:${pct}%"></i>${tick}</span>` +
    `<small>${Math.round(value)}</small></span>`;
}

export function hudHtml(s: HudState): string {
  const tLeft = Math.round(fin(s.tLeftS));
  const goldLeft = Math.round(fin(s.goldLeftS ?? -1, -1));
  const cb = s.colourblindSafe ? ' hud-cb' : ''; // w82
  const timer = s.carrying && s.deliveries >= 2
    ? tLeft < 0
      ? ` · <span class="hud-shor${cb}">der +${-tLeft}s · kam paise</span>`
      : goldLeft > 0
      ? ` · <span>gold ${goldLeft}s · par ${tLeft}s</span>`
      : tLeft < 10
      ? ` · <span class="hud-shor${cb}">⚠ jaldi! ${tLeft}s</span>`
      : ` · <span>${tLeft}s</span>`
    : '';
  const shor = clamp(s.shor, 0, 100), streak = Math.max(0, Math.round(fin(s.streak)));
  const brakeFade = clamp(s.brakeFade, 0, 1);
  const objective = s.carrying
    ? (s.urgent ? 'Urgent · ' : '')
      + (s.parcelKind === 'fragile' ? 'Nazuk · ' : s.parcelKind === 'heavy' ? 'Bhari · ' : '')
      + 'Deliver: ' + esc(s.targetName)
      + (s.targetIsDoor ? ' (darwaza)' : ' se baat karo') + timer
    : 'Parcel uthao — Dakghar';
  const gear = s.showGear
    ? `<span class="hud-gear">${esc(String(s.gear))}<span class="hud-rpm">` +
      `<i style="width:${(clamp(s.rpmFrac, 0, 1) * 100).toFixed(0)}%"></i></span>` +
      `<small>${Math.max(0, Math.round(fin(s.rpm)))} rpm</small></span>`
    : '';
  const label = s.buildLabel ? ' · ' + esc(s.buildLabel) : '';
  return `<div class="hud-top"><span class="hud-mode">${s.onFoot ? 'On foot' : esc(s.vehicleId)}${label}</span>` +
    gear +
    `<span class="hud-speed">${Math.max(0, fin(s.kmh)).toFixed(0)}<small> km/h</small></span></div>` +
    `<div class="hud-obj"><span class="hud-arrow" style="transform:rotate(${fin(s.arrowDeg).toFixed(0)}deg)">↑</span>` +
    `<span>${objective} · ${Math.max(0, Math.round(fin(s.distM)))}m</span>` +
    `<span class="hud-meta">₹${Math.max(0, Math.round(fin(s.rupees)))}${s.rank ? ' · ' + esc(s.rank) : ''}` +
    `${streak ? ' · streak x' + streak : ''}` +
    // X08: warn BEFORE bite (heat .40-.55, distances still cold),
    // then name the recovery verb once fade actually bites.
    // Drive51 w04: ESC braking must not be invisible — the
    // pedal is up and brakePedal reads 0 while it scrubs.
    `${clamp(s.esc01 ?? 0, 0, 1) > .05 ? ` · <span class="hud-shor${cb}">ESC · gaadi sambhal raha hai</span>` : ''}` +
    `${brakeFade > .05 ? ` · <span class="hud-shor${cb}">Brake garam ${(brakeFade * 100).toFixed(0)}% · thanda karo, bina brake chalao</span>`
      : clamp(s.brakeWarn01 ?? 0, 0, 1) > .05 ? ` · <span class="hud-shor${cb}">Brake garam ho raha hai</span>` : ''}` +
    `</span></div>` +
    `<div class="hud-gauges">${gauge('Izzat', s.izzat, 'hud-izzat')}` +
    `${gauge('Shor', shor, (shor > 45 ? 'hud-shorbar' : 'hud-shorok') + cb, 45)}` +
    `${shor > 45 ? `<small class="hud-shor${cb}">mana karega — ${Math.ceil((shor - 45) / 1.5)}s shaant</small>` : ''}</div>` +
    (s.showHint ? `<div class="hud-hint" style="opacity:${clamp(s.hintOpacity, 0, 1).toFixed(2)}">${esc(s.hint)}</div>` : '') +
    (s.msg ? `<div class="hud-msg" style="opacity:${clamp(s.msgOpacity, 0, 1).toFixed(2)}">${esc(s.msg)}</div>` : '') +
    (s.loadError ? `<div class="hud-msg">Load fail: ${esc(s.loadError)}</div>` : '') +
    (s.debugLine ? `<div class="hud-debug">${esc(s.debugLine)}</div>` : '');
}
