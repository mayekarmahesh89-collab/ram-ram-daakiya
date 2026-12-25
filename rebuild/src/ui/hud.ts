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
//  - Drive77: compact default (expanded absent/false): micro
//    gauges, no rank/streak/rpm-number, hint/msg clamped 2 lines
//    by CSS — the permanent 200-char hint at 330px wide was ~40%
//    of every screenshot. expanded=true = legacy full HUD.
//  - driving HUD <= 3 lines: top / objective / gauges. Gear+rpm
//    fold into the top line; hint + msg are transient overlays the
//    caller appends (hint fades, msg expires) — not counted lines.
// Drive70 lane16 stale-label guard: THE single source for the HUD
// build label. Integrator bumps this one line per drive; main.ts
// must pass BUILD_LABEL, never a literal (hud.test.ts enforces:
// a literal buried in main.ts is how a stale drive ships).
import { noteDeliveries, presentHint } from './verbGate.ts';
import { payContractHtml } from './paySlip.ts';
export const BUILD_LABEL = 'Drive127+walkfix';

export interface HudState {
  onFoot: boolean; vehicleId: string; kmh: number;
  gear: number | string; rpm: number; rpmFrac: number; showGear: boolean;
  shifting?: boolean; // Drive68 lane08: gear digit/rpm flash mid-shift
  maxKmh?: number; // Drive69 lane09: per-gaadi top for speed bar
  revKmh?: number; // Drive71 lane09: reverse top; bar scale in R
  limiter?: boolean; // Drive69 lane09: rev-limiter cut live
  arrowDeg: number; carrying: boolean; urgent: boolean;
  parcelKind: '' | 'fragile' | 'heavy';
  targetName: string; targetIsDoor: boolean; distM: number;
  tLeftS: number; deliveries: number;
  goldLeftS?: number; // Drive36 w11: gold window left; absent/<=0 = none
  rupees: number; izzat: number; shor: number; rank: string;
  streak: number; brakeFade: number;
  brakeWarn01?: number; // X08 pre-bite heat warning 0..1
  esc01?: number; // Drive51 w04 ESC lamp 0..1 (intervention live)
  drift?: { kmh: number; sustainKmh: number; betaDeg: number;
    betaWallDeg: number } | null; // Drive126 caps surfaced while latched
  hint: string; hintOpacity: number; showHint: boolean;
  msg: string; msgOpacity: number;
  loadError: string; debugLine: string; // '' = omit
  buildLabel?: string; // caller-owned version proof; ''/absent = omit
  colourblindSafe?: boolean; // w82 colourblind HUD palette
  crouch01?: number; // Drive68 lane12: persistent jhuke chip (was toast-only)
  air01?: number; // Drive68 lane12: airborne chip (jump state readable)
  camLabel?: string; // Drive68 lane12: live camera view, ''/absent = omit
  expanded?: boolean; // Drive77 HUD occlusion: absent/false = compact
  // default (micro gauges, no rank/streak/rpm-number, clamped
  // hint/msg); true = legacy full HUD (U key in main.ts).

}

const esc = (s: string) => s.replace(/[&<>"]/g,
  ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]!));

// w21: a NaN/Infinity readout must never print "NaN km/h" or a
// width:NaN% bar — every numeric field is finite-clamped here, the
// one place all HUD numbers pass through.
const fin = (v: number, fb = 0) => Number.isFinite(v) ? v : fb;
const clamp = (v: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, fin(v, lo)));

function gauge(label: string, raw: number, cls: string, tickAt?: number,
    micro = false): string {
  const value = clamp(raw, 0, 100);
  const pct = value.toFixed(0);
  const tick = tickAt === undefined ? ''
    : `<b class="hud-tick" style="left:${tickAt}%"></b>`;
  // Drive81: micro (compact) gauges drop the numeric — bar+label
  // fit one row at the 204px cap; expanded keeps the number.
  return `<span class="hud-gauge${micro ? ' hud-micro' : ''} ${cls}"><small>${label}</small>` +
    `<span class="hud-bar"><i style="width:${pct}%"></i>${tick}</span>` +
    (micro ? '' : `<small>${Math.round(value)}</small>`) + `</span>`;
}

export function hudHtml(s: HudState): string {
  noteDeliveries(s.deliveries);
  const hint = presentHint(s.hint);
  const exp = !!s.expanded; // Drive77: compact default, U expands
  const tLeft = Math.round(fin(s.tLeftS));
  const goldLeft = Math.round(fin(s.goldLeftS ?? -1, -1));
  const cb = s.colourblindSafe ? ' hud-cb' : ''; // w82
  // Drive91 lane-hud: compact crisis priority. Warn meta + nowrap
  // dist/timer + objective exceeded the 160px short-window content
  // box (meta wrapped the objective row 2-3 lines tall, dist could
  // spill past the HUD bg). Compact: live ESC/brake warning wins,
  // par timer returns when it clears. Expanded keeps both.
  const warnActive = clamp(s.esc01 ?? 0, 0, 1) > .05
    || clamp(s.brakeFade, 0, 1) > .05
    || clamp(s.brakeWarn01 ?? 0, 0, 1) > .05;
  const timer = s.carrying && s.deliveries >= 2 && (exp || !warnActive)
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
      + (s.targetIsDoor ? ' (darwaza)' : ' se baat karo')
    : 'Parcel uthao — Dakghar';
  // Drive69 lane09 shift light: rpm bar alone read the same at
  // 60% and at the limiter. >=.92 frac (or a live limiter cut)
  // turns the gear cluster red — the upshift/limiter cue a real
  // cluster gives, synced to the sim bounce via s.limiter.
  const redline = clamp(s.rpmFrac, 0, 1) >= .92 || !!s.limiter;
  const gear = s.showGear
    ? `<span class="hud-gear${s.shifting ? ' hud-gear-shift' : ''}${redline ? ' hud-redline' : ''}">${esc(String(s.gear))}<span class="hud-rpm">` +
      `<i style="width:${(clamp(s.rpmFrac, 0, 1) * 100).toFixed(0)}%"></i></span>` +
      (exp ? `<small>${Math.max(0, Math.round(fin(s.rpm)))} rpm</small>` : '') + `</span>`
    : '';
  // Drive69 lane09 speed bar: the number alone was the same
  // visual weight at 8 and 160 km/h (80 vs 800 complaint).
  // Bar fills toward THIS gaadi's top (maxKmh from SPECS via
  // main; 180 fallback = pickup highway scale), hot past 80%
  // of top so a tractor at 30/34 reads flat-out, not slow.
  // Drive71 lane09: reversing flat-out read near-zero on the bar
  // (pickup 10/160 = 6%, tractor 6/34 = 18%) though it is this
  // gaadi's reverse limit — scale the bar by revKmh in R (gear
  // chip already says R; number unchanged). Absent revKmh =
  // legacy forward scale, bit-identical.
  const revTop = s.gear === 'R' && fin(s.revKmh ?? 0) > 1
    ? fin(s.revKmh ?? 0) : 0;
  const speedMax = revTop > 0 ? revTop
    : fin(s.maxKmh ?? 180) > 10 ? fin(s.maxKmh ?? 180) : 180;
  const speedFrac = clamp(Math.max(0, fin(s.kmh)) / speedMax, 0, 1);
  const speedBar = s.onFoot ? ''
    : `<span class="hud-speedbar${speedFrac >= .8 ? ' hud-speed-hot' : ''}"><i style="width:${(speedFrac * 100).toFixed(0)}%"></i></span>`;
  // Drive81: compact label line carries the permanent discoverability
  // cue (hint fades after 11s; U/J must stay findable) at zero height.
  const cue = exp ? '' : ' · U controls · J diary';
  const label = s.buildLabel || cue
    ? `<span class="hud-build">${esc(s.buildLabel ?? '')}${cue}</span>` : '';
  // Drive68 lane12: state chips in the mode line. Crouch was a
  // one-shot toast ('Jhuk gaye') with no persistent cue and an
  // unexplained 0.95 m/s cap minutes later (Drive67 lane13 §5);
  // airborne had no cue at all; the live camera view was a fading
  // toast. Air outranks crouch (a jump stands you up, amount is
  // still decaying). Chips are short: hud-top wraps on mobile.
  const cam = exp && s.camLabel ? ' · cam ' + esc(s.camLabel) : ''; // Drive77 compact drops cam chip
  const chip = (s.onFoot
    ? clamp(s.air01 ?? 0, 0, 1) > .5 ? ' · hawa mein'
      : clamp(s.crouch01 ?? 0, 0, 1) > .5 ? ' · jhuke hue · C khade' : ''
    // Drive126: drift caps reachable AND surfaced — live kmh vs
    // sustain cap + beta vs wall, only while the slide is latched.
    : s.drift && s.drift.sustainKmh > 0
      ? ` · drift ${Math.round(fin(s.drift.kmh))}/${Math.round(fin(s.drift.sustainKmh))} km/h β${Math.round(Math.abs(fin(s.drift.betaDeg)))}/${Math.round(fin(s.drift.betaWallDeg))}°`
      : '') + cam;
  // X08: warn BEFORE bite (heat .40-.55, distances still cold),
  // then name the recovery verb once fade actually bites.
  // Drive51 w04: ESC braking must not be invisible — the
  // pedal is up and brakePedal reads 0 while it scrubs.
  const warn =
    `${clamp(s.esc01 ?? 0, 0, 1) > .05 ? ` · <span class="hud-shor${cb}">ESC${exp ? ' · gaadi sambhal raha hai' : ''}</span>` : ''}` +
    `${brakeFade > .05 ? ` · <span class="hud-shor${cb}">Brake garam ${(brakeFade * 100).toFixed(0)}% · thanda karo${exp ? ', bina brake chalao' : ''}</span>`
      : clamp(s.brakeWarn01 ?? 0, 0, 1) > .05 ? ` · <span class="hud-shor${cb}">Brake garam ho raha hai</span>` : ''}`;
  const rupees = `₹${Math.max(0, Math.round(fin(s.rupees)))}`;
  return `<div class="${exp ? 'hud-expanded' : 'hud-compact'}"><div class="hud-top"><span class="hud-mode">${s.onFoot ? 'On foot' : esc(s.vehicleId)}${chip}${label}</span>` +
    gear +
    `<span class="hud-speed">${Math.max(0, fin(s.kmh)).toFixed(0)}<small> km/h</small>${speedBar}</span></div>` +
    `<div class="hud-obj"><span class="hud-arrow" style="transform:rotate(${fin(s.arrowDeg).toFixed(0)}deg)">↑</span>` +
    // Drive81: distance+timer in their own nowrap span; the name
    // ellipsises on one compact line instead of wrapping the HUD
    // taller and pushing the subject under it.
    `<span class="hud-objtext">${objective}</span>` +
    `<span class="hud-dist">${Math.max(0, Math.round(fin(s.distM)))}m${timer}</span>` +
    (exp ? `<span class="hud-meta">${rupees}${s.rank ? ' · ' + esc(s.rank) : ''}` +
      `${streak ? ' · streak x' + streak : ''}${warn}</span>`
      : warn ? `<span class="hud-meta">${warn.slice(3)}</span>` : '') +
    `</div>` +
    // Drive91 lane-hud: compact Shor crisis (>45) — gauges row is
    // nowrap, so Izzat+Shor+warning+rupees (~216px) wrapped the
    // warning text inside its flex item and grew the row several
    // lines. Crisis keeps Shor + countdown on one row; Izzat and
    // rupees return at shor<=45. Expanded keeps everything.
    `<div class="hud-gauges">${!exp && shor > 45 ? '' : gauge('Izzat', s.izzat, 'hud-izzat', undefined, !exp)}` +
    `${gauge('Shor', shor, (shor > 45 ? 'hud-shorbar' : 'hud-shorok') + cb, 45, !exp)}` +
    `${shor > 45 ? `<small class="hud-shor${cb}">mana karega${exp ? ' —' : ''} ${Math.ceil((shor - 45) / 1.5)}s${exp ? ' shaant' : ''}</small>` : ''}` +
    (exp || shor > 45 ? '' : `<span class="hud-meta">${rupees}</span>`) + `</div>` +
    // Drive89 lane11: compact hint+msg stacked = +58px on the 67px
    // steady HUD (125px tall, 40% wide at 512px panel = subject
    // under HUD). Transient msg wins; hint returns when it expires.
    // Expanded keeps both (opt-in legacy full HUD).
    // Drive91 lane-hud: compact transient priority loadError >
    // msg > hint (was hint/msg exclusive but loadError stacked on
    // both, +33px). Expanded keeps legacy stacking.
    (s.showHint && (exp || (!s.msg && !s.loadError)) ? `<div class="hud-hint" style="opacity:${clamp(s.hintOpacity, 0, 1).toFixed(2)}">${esc(hint)}</div>` : '') +
    (s.msg && (exp || !s.loadError) ? `<div class="hud-msg" style="opacity:${clamp(s.msgOpacity, 0, 1).toFixed(2)}">${esc(s.msg)}</div>` : '') +
    (s.loadError ? `<div class="hud-msg">Load fail: ${esc(s.loadError)}</div>` : '') +
    (s.debugLine ? `<div class="hud-debug">${esc(s.debugLine)}</div>` : '') +
    (s.carrying ? payContractHtml('slip', s.targetName) : '') + `</div>`;
}
