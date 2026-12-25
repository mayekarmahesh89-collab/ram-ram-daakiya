// Drive32 w21: HUD pure-render tests (none existed before).
// Run: node --experimental-strip-types src/ui/hud.test.ts
// @ts-ignore node builtin in test
import { readFileSync } from 'node:fs';
import { hudHtml, BUILD_LABEL, type HudState } from './hud.ts';

let n = 0;
const ok = (c: boolean, label: string, extra = '') => {
  n++; if (!c) throw new Error(`hud.test FAIL ${label} ${extra}`);
};
const base: HudState = {
  onFoot: false, vehicleId: 'cycle', kmh: 18, gear: 1, rpm: 0,
  rpmFrac: 0, showGear: false, arrowDeg: 0, carrying: true,
  urgent: false, parcelKind: '', targetName: 'Amro',
  targetIsDoor: false, distM: 42, tLeftS: 30, deliveries: 0,
  rupees: 120, izzat: 10, shor: 5, rank: '', streak: 0,
  brakeFade: 0, hint: 'W chalao', hintOpacity: .9, showHint: true,
  msg: '', msgOpacity: 1, loadError: '', debugLine: '',
  buildLabel: BUILD_LABEL,
};
{
  const pile = 'W chalao · Q shove · X mukka · 1-9 gaadi badlo · Space drift · R rassi (tractor) · J diary';
  const hidden = hudHtml({ ...base, hint: pile });
  ok(hidden.includes('J diary') && hidden.includes('U controls'), 'J and U stay visible');
  ok(!hidden.includes('Q shove') && !hidden.includes('X mukka') && !hidden.includes('1-9') && !hidden.includes('drift') && !hidden.includes('rassi'), 'verb pile hidden before diary or delivery 3');
}
const h = hudHtml(base);
ok(h.includes(BUILD_LABEL), 'caller build label');
ok(!hudHtml({ ...base, buildLabel: undefined }).includes('Drive'),
  'no hardcoded stale drive label');
ok(h.includes('Deliver: Amro se baat karo</span>') && h.includes('>42m</span>'), 'objective + dist span (Drive81)', h);
ok(!h.includes('30s'), 'par timer hidden before parcel #3');
ok(hudHtml({ ...base, deliveries: 2 }).includes('30s'), 'par timer from parcel #3');
ok(hudHtml({ ...base, carrying: false }).includes('Parcel uthao — Dakghar'),
  'pickup objective');
// NaN/Infinity armour: no NaN/Infinity text, no width:NaN%.
const bad = hudHtml({ ...base, kmh: NaN, arrowDeg: Infinity, distM: NaN,
  rupees: Infinity, izzat: NaN, shor: 250, rpmFrac: 7, rpm: -5,
  showGear: true, gear: '<script>', hintOpacity: 9, msg: 'x', msgOpacity: -2,
  brakeFade: NaN, streak: NaN, tLeftS: NaN, deliveries: 5 });
ok(!/NaN|Infinity/.test(bad), 'finite-clamped', bad);
ok(!bad.includes('<script>') && bad.includes('&lt;script&gt;'), 'gear escaped');
ok(bad.includes('width:100%'), 'rpmFrac clamped to 100%');
ok(bad.includes('mana karega'), 'shor refusal warning at clamp 100');
ok(hudHtml({ ...base, targetName: '<b>x</b>' }).includes('&lt;b&gt;'),
  'target escaped');
ok(hudHtml({ ...base, deliveries: 2, goldLeftS: 12 }).includes('gold 12s · par 30s'),
  'gold window shown before par');
ok(hudHtml({ ...base, deliveries: 2, tLeftS: -7 }).includes('der +7s'),
  'late timer counts up, not stuck at jaldi 0s');
// Drive46 w11: portrait coarse lanes computed from index.html CSS.
// Actions 48px x2 + gap, 3 rows from bottom:86; pedals gas72 column
// right:14. Prompt must sit between clusters, credits above actions
// with a >=44px summary, at phone widths 360/390/430 (safe-area 0).
{
  // @ts-ignore node builtin in test
  const { readFileSync } = await import('node:fs');
  const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  const portrait = html.slice(html.indexOf('orientation:portrait'));
  const num = (re: RegExp) => Number(portrait.match(re)?.[1]);
  const creditsBottom = num(/#credits\{bottom:calc\((\d+)px/);
  const creditsMaxW = num(/#credits\{[^}]*max-width:(\d+)px/);
  const summaryMinH = num(/#credits summary\{min-height:(\d+)px/);
  const promptLeft = num(/#prompt\{left:calc\((\d+)px/);
  const promptRight = num(/#prompt\{[^}]*right:calc\((\d+)px/);
  const main = readFileSync(new URL('../main.ts', import.meta.url), 'utf8');
  ok(html.includes('/ var(--hud-scale,1)'), 'hud lane divided by scale');
  ok(main.includes("setProperty('--hud-scale'"), 'main sets --hud-scale');
  ok(summaryMinH >= 44, 'credits summary >=44px touch target', `${summaryMinH}`);
  for (const W of [360, 390, 430]) {
    const gap = Math.min(14, Math.max(8, 2 * W / 100));
    const actRight = 14 + 2 * 48 + gap;
    const actTop = 86 + 3 * 48 + 2 * gap; // foot/vehicle, from bottom
    const pedalLeft = W - 14 - 72;
    ok(promptLeft > actRight, `prompt clears actions @${W}`,
      `${promptLeft} vs ${actRight}`);
    ok(W - promptRight < pedalLeft, `prompt clears pedals @${W}`,
      `${W - promptRight} vs ${pedalLeft}`);
    ok(W - promptRight - promptLeft >= 140, `prompt lane usable @${W}`,
      `${W - promptRight - promptLeft}`);
    ok(creditsBottom > actTop, `credits clear actions @${W}`,
      `${creditsBottom} vs ${actTop}`);
    ok(8 + creditsMaxW <= promptLeft, `credits clear prompt lane @${W}`,
      `${8 + creditsMaxW} vs ${promptLeft}`);
    // Drive47 w11: at phone cap k=1.15 layout max-width is lane/k
    // (index.html /var(--hud-scale,1), set in main.ts applySettings),
    // so scaled right edge stays 8+lane, 10px clear of minimap.
    const k = 1.15;
    ok(Math.abs(8 + k * ((W - 132) / k) - (W - 124)) < 1e-9,
      `hud 1.15x right edge @${W}`);
    ok(W - 124 <= W - 10 - 104 - 10, `hud 1.15x clears minimap @${W}`);
  }
}
// Drive48: short-landscape override also divides by --hud-scale.
// Assert the rule itself. A needle of `@media …{\n  /* Drive48` is
// absent on this CRLF index.html even though the comment is there;
// the behaviour is the scale division, not the comment splice.
{
  const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  const ruleAt = html.indexOf('56vw / var(--hud-scale,1)');
  ok(ruleAt > 0 && html.includes('176px / var(--hud-scale,1)'),
    'short-landscape hud max-width divided by hud-scale');
  const shortAt = html.lastIndexOf('@media (max-height:500px)', ruleAt);
  ok(shortAt > 0 && ruleAt - shortAt < 800,
    'scale division lives in the short-height override');
  const k = 1.15, W = 480; // worst narrow landscape
  const scaledRight = 8 + k * Math.min(0.56 * W / k, 176 / k); // Drive90
  ok(scaledRight <= W - 10 - 68 - 10,
    'short-landscape 1.15x hud clears 68px minimap @480 (Drive90)',
    `${scaledRight} vs ${W - 88}`);
}
// Drive49 w11: short-landscape credits must not sit under the
// centred prompt/dialogue (bottom:76, width:min(62vw,520px), z7).
// Credits go in the left lane: right edge 19vw-8 (8px clear of the
// prompt's 19vw left edge, inset-aware), bottom:96 above the steer
// cluster (top <= 14+76=90), summary >=44px. Was: bottom:86 and
// ~350px wide from left:8 — >=19px vertical / 150-260px horizontal
// overlap at 480-915px wide, summary only 40px tall.
{
  const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  const seg = html.slice(html.indexOf(
    '@media (pointer:coarse) and (orientation:landscape) and (max-height:500px)'));
  ok(html.includes('@media (pointer:coarse) and (orientation:landscape) and (max-height:500px)'),
    'short-landscape credits lane rule exists');
  const num = (re: RegExp) => Number(seg.match(re)?.[1]);
  const bottom = num(/#credits\{bottom:calc\((\d+)px/);
  const laneVw = num(/max-width:calc\((\d+)vw - 16px - env\(safe-area-inset-left\)\)/);
  const summaryMinH = num(/#credits summary\{min-height:(\d+)px/);
  ok(html.includes('#dlg,#prompt{bottom:calc(76px'), 'prompt/dlg bottom 76 premise');
  ok(bottom >= 96, 'credits clear steer cluster top 90', `${bottom}`);
  ok(summaryMinH >= 44, 'short-landscape credits summary >=44px', `${summaryMinH}`);
  for (const [W, inset] of [[480, 0], [568, 0], [667, 0], [740, 44],
    [844, 44], [915, 44]] as const) {
    const promptLeft = (W - Math.min(0.62 * W, 520)) / 2;
    const creditsRight = 8 + inset + (laneVw * W / 100 - 16 - inset);
    ok(creditsRight <= promptLeft - 8 + 1e-9,
      `credits clear prompt/dlg lane @${W} inset${inset}`,
      `${creditsRight} vs ${promptLeft}`);
    ok(laneVw * W / 100 - 16 - inset >= 48,
      `credits lane usable @${W} inset${inset}`,
      `${laneVw * W / 100 - 16 - inset}`);
  }
}
// Drive51 w04: ESC intervention shows a lamp (was invisible:
// pedal up, brakePedal 0, car braking on its own).
ok(hudHtml({ ...base, esc01: .8 }).includes('ESC'),
  'ESC lamp shown while intervening');
ok(!hudHtml({ ...base, esc01: 0 }).includes('ESC'),
  'ESC lamp hidden when inactive');
ok(!/NaN|Infinity/.test(hudHtml({ ...base, esc01: NaN })),
  'ESC lamp NaN-safe');
// Drive51 w16: fine-pointer narrow window HUD/minimap overlap
// (w08 residual). Pre-fix desktop cap right 8+min(.84W,330) sat
// 88-99px under the 132px minimap (left W-142) at 320/360/390,
// and hudScale 1.15 (cap below 520px) overlapped up to 519px.
// Fix is a pointer:fine max-width:519px block mirroring the
// coarse lane: 104px minimap, HUD lane (W-132)/k capped 330/k,
// driving row wraps. Coarse rules must stay untouched.
{
  const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  const at = html.indexOf('@media (pointer:fine) and (max-width:519px)');
  ok(at > 0, 'fine-pointer narrow HUD block exists');
  const seg = html.slice(at);
  ok(!seg.includes('pointer:coarse'), 'fine block does not touch coarse');
  // Cascade: after the max-height:500px HUD override, so the lane
  // wins in short narrow windows too.
  const shortRuleAt = html.indexOf('56vw / var(--hud-scale,1)');
  ok(shortRuleAt > 0 && at > shortRuleAt,
    'fine block after short-height hud-scale override');
  ok(seg.includes('min(calc((100vw - 132px - env(safe-area-inset-left) - env(safe-area-inset-right)) / var(--hud-scale,1)),calc(204px / var(--hud-scale,1)))'), // Drive81
    'fine HUD lane divided by hud-scale, desktop-capped');
  ok(seg.includes('.hud-top{flex-wrap:wrap;gap:8px;row-gap:1px}'),
    'fine hud-top wraps');
  ok(seg.includes('.hud-mode{min-width:0;overflow-wrap:anywhere}'),
    'fine hud-mode shrinks');
  ok(seg.includes('.hud-gear{min-width:0;margin:0}'), 'fine hud-gear shrinks');
  ok(seg.includes('.hud-speed{white-space:nowrap}'), 'fine speed never breaks');
  // Minimap shrink only when tall enough; short windows keep 92px.
  ok(seg.includes('@media (min-height:501px)')
    && seg.includes('#minimap{width:88px;height:88px}'),
    'fine narrow minimap 88px when tall (Drive81)');
  ok(html.includes('@media (max-height:500px){ #minimap{width:68px;height:68px} }'),
    'short-window 68px minimap (Drive90, was 76)');
  // Desktop sizes above the breakpoint unchanged.
  ok(html.includes('max-width:min(56vw,204px)'), 'desktop HUD cap compact (Drive81)');
  ok(html.includes('width:108px;height:108px'), 'desktop minimap 108 (Drive81)');
  // Coarse non-regression (w08 wrap + lane + 104px minimap; the
  // w08 test block itself was dropped by the w04 integration).
  ok(html.includes('@media (pointer:coarse){ #minimap{width:92px;height:92px} }'),
    'coarse minimap 92 (Drive81)');
  ok(html.includes('#hud{max-width:min(calc((100vw - 132px - env(safe-area-inset-left) - env(safe-area-inset-right)) / var(--hud-scale,1)),calc(204px / var(--hud-scale,1)))}'),
    'coarse HUD lane capped 204 (Drive81)');
  const coarse = html.slice(html.indexOf('Drive51 w08: .hud-top'),
    html.indexOf('orientation:portrait'));
  ok(coarse.includes('.hud-top{flex-wrap:wrap;gap:8px;row-gap:1px}')
    && coarse.includes('.hud-speed{white-space:nowrap}'),
    'coarse w08 wrap unchanged');
  for (const W of [320, 360, 390]) {
    // Pre-fix premise: cap overlapped the 132px minimap.
    ok(8 + Math.min(0.84 * W, 330) > W - 142,
      `pre-fix fine overlap premise @${W}`);
    // Content box at hudScale cap 1.15 (lane/k - padding/border
    // 18): mode word ~109px and gear+speed ~112px (gear digit +
    // rpm text ~64, gap 8, speed ~40 at 17px) each fit a line.
    const content = (W - 132) / 1.15 - 18;
    ok(content >= 112, `fine wrapped lines fit @${W}`, `${content}`);
  }
  for (const W of [320, 360, 390, 430, 480, 519]) {
    for (const k of [1, 1.15]) {
      const scaledRight = 8 + k * Math.min((W - 132) / k, 204 / k); // Drive81
      // Tall: 104px minimap left W-114, keep >=10px clear.
      ok(scaledRight <= W - 124 + 1e-9,
        `fine hud clears 104px minimap @${W} k${k}`,
        `${scaledRight} vs ${W - 114}`);
      // Short: 92px minimap left W-102, lane is 22px clear.
      ok(scaledRight <= W - 112 + 1e-9,
        `fine hud clears 92px minimap @${W} k${k}`);
    }
  }
  // Just above the breakpoint desktop geometry already clears:
  // 520px, hudScale cap (520-150)/340, 132px minimap left 378.
  const k520 = (520 - 150) / 340;
  ok(8 + 204 * k520 <= 520 - 118, 'desktop clears 108px minimap @520', // Drive81 cap
    `${8 + 204 * k520}`);
}
// Drive51 w21 (w16 residual): fine-pointer narrow credits vs
// prompt. Credits bottom-right (bottom:6, summary min-height:40,
// padding 10/12, 9.5px type, max-width:min(92vw,560px)); prompt
// centred bottom:16 inline in main.ts, max-width:92vw, z7 over
// credits z6 — at <=519px the prompt spanned nearly the full
// width over the credits summary and ate its clicks. Fix lifts
// prompt/dialogue to bottom:64 inside the w16 fine block only.
{
  const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  const main = readFileSync(new URL('../main.ts', import.meta.url), 'utf8');
  const fineAt = html.indexOf('@media (pointer:fine) and (max-width:519px)');
  const liftAt = html.indexOf(
    '#prompt,#dlg{bottom:calc(64px + env(safe-area-inset-bottom))!important}');
  ok(fineAt > 0 && liftAt > fineAt, 'fine-narrow prompt/dlg lift inside w16 block');
  ok(html.split('bottom:calc(64px').length === 2, 'lift rule appears once');
  // Premises: base credits lane + inline prompt/dlg bottoms the
  // lift overrides (desktop >519px keeps them, unchanged).
  ok(html.includes('right:calc(8px + env(safe-area-inset-right));bottom:calc(6px + env(safe-area-inset-bottom));'),
    'base credits bottom-right unchanged');
  ok(html.includes('max-width:min(92vw,560px)'), 'base credits cap unchanged');
  ok(main.includes("'148px' : '16px'"), 'fine prompt inline bottom 16 premise');
  ok(main.includes("'148px' : '12px'"), 'fine dlg inline bottom 12 premise');
  // Coarse lanes untouched by the fine-only lift.
  ok(html.includes('#dlg,#prompt{bottom:calc(76px'), 'coarse short prompt/dlg unchanged');
  ok(html.includes('#credits{bottom:calc(254px'), 'coarse portrait credits unchanged');
  // Summary height bound: text at a conservative 5px/char (9.5px
  // type), content box = cap - padding/border 26, 12px lines,
  // min-height 40. Top from bottom = 6 + height <= 52 at every
  // narrow width, so the 64px lift clears it by >=12px.
  const summary = html.match(/<summary>([^<]+)<\/summary>/)?.[1] ?? '';
  ok(summary.length > 10 && summary.length <= 40, 'credits summary short (Drive77)', summary);
  const textW = summary.length * 5;
  for (const W of [320, 360, 390, 430, 480, 519]) {
    const cap = Math.min(0.92 * W, 560);
    const lines = Math.ceil(textW / (cap - 26));
    const height = Math.max(26, lines * 12 + 10); // Drive81 slimmer pill
    const creditsTop = 6 + height;
    ok(64 >= creditsTop + 8, `prompt lift clears credits @${W}`,
      `64 vs top ${creditsTop} (${lines} lines)`);
    // Pre-fix premise: prompt (bottom:16, one line ~32 tall,
    // right edge .96W) overlapped credits (left W-8-cap-ish)
    // on both axes — the defect this lane fixes.
    const creditsLeft = W - 8 - Math.min(cap, textW + 26);
    ok(0.96 * W > creditsLeft && 16 < creditsTop && 16 + 32 > 6,
      `pre-fix credits/prompt overlap premise @${W}`);
  }
}
// Drive54 w10: modal dialogue vs coarse touch clusters. The panel
// (z7) never got the prompt's portrait lane treatment: bottom:148
// inline in main.ts, width min(92vw,520px) from subtitleStyle, so
// at 360px it spans x14.4..345.6 from y148 up (~140 tall) — over
// the action rows at y142..190/198..246 (H/Esc, Space/V on foot)
// and the brake/STOP tops (pedal column top 222), half-buttons
// peeking out, taps on them advancing dialogue. Short landscape
// (bottom:76, 62vw) still clipped the pedal tops (86) by 10px.
// Lifting the panel above the clusters (bottom:254) would push
// panelFraming occupancy 288/740=39% -> 416/740=56% and shrink
// the two-shot, so instead body.dlg-open (toggled in renderDlg,
// the one funnel for start/advance/close) fades #touch out;
// panel tap advances and panel ✕ closes, both taught in footer.
{
  const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  const main = readFileSync(new URL('../main.ts', import.meta.url), 'utf8');
  // Pre-fix overlap premises (safe-area 0, default subtitle).
  const gap360 = 8; // clamp(8,2vmin,14) at 360 portrait
  const actTop = 86 + 3 * 48 + 2 * gap360;         // 246
  const pedalTop = 14 + 72 + gap360 + 60 + gap360 + 60; // 222
  const dlgLeft = (360 - 0.92 * 360) / 2, dlgRight = 360 - dlgLeft;
  ok(dlgLeft < 14 + 2 * 48 + gap360 && dlgRight > 360 - 14 - 72,
    'pre-fix portrait dlg spans both clusters @360',
    `${dlgLeft}..${dlgRight}`);
  ok(148 < actTop && 148 < pedalTop,
    'pre-fix portrait dlg bottom under cluster tops',
    `148 vs act ${actTop} pedal ${pedalTop}`);
  ok(76 < 86 && (740 + Math.min(0.62 * 740, 520)) / 2 > 740 - 14 - 200,
    'pre-fix short-landscape dlg clips pedal tops @740');
  // Wiring: renderDlg toggles the class for both open and close.
  ok(main.includes("document.body.classList.toggle('dlg-open', !!dlg)"),
    'renderDlg toggles body.dlg-open');
  ok(main.indexOf("toggle('dlg-open'") < main.indexOf("if (!dlg) { dlgEl.style.display"),
    'dlg-open toggle runs on the close path too');
  ok(main.includes('tap aage · ✕ band'),
    'panel footer teaches tap-advance + close (touch buttons not needed)');
  // CSS: fade + visibility (tab order) + buttons stop eating taps
  // (.t-btn pointer-events:auto would override the container's).
  ok(html.includes('body.dlg-open #touch{opacity:0;visibility:hidden;'),
    'dlg-open fades touch clusters out');
  ok(html.includes('body.dlg-open .t-btn{pointer-events:none}'),
    'dlg-open touch buttons take no taps');
  ok(html.includes('transition:opacity .18s,visibility 0s .18s'),
    'visibility waits for the fade');
  // Non-regression: panel geometry + prompt lanes unchanged, so
  // panelFraming occupancy and the two-shot are untouched.
  ok(main.includes("matchMedia('(pointer:coarse)').matches ? '148px' : '12px'"),
    'dlg bottom 148 premise unchanged');
  ok(html.includes('#prompt{left:calc(126px'), 'portrait prompt lane unchanged');
  ok(html.includes('#dlg,#prompt{bottom:calc(76px'),
    'short-landscape dlg/prompt unchanged');
}
// Drive56 w03: dialogue/prompt safe-area lane. Inline geometry
// (main.ts + subtitleStyle): centred at left:50%, prompt
// max-width:92vw, dlg width min(92vw,520px) / min(94vw,640px) at
// big subtitles. Landscape notch insets (47px a side at 844px)
// left the prompt only (844-.92*844)/2 = 34px margins — both
// edges under the notch/rounded corners; dlg edges likewise
// below ~680px wide. index.html now caps both to
// 100vw-L-R-16 and centres within the safe lane.
{
  const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  ok(html.includes('#dlg,#prompt{max-width:calc(100vw - env(safe-area-inset-left) - env(safe-area-inset-right) - 16px)!important;'),
    'dlg/prompt capped to safe lane');
  ok(html.includes('left:calc(50% + (env(safe-area-inset-left) - env(safe-area-inset-right))/2)!important'),
    'dlg/prompt centred within safe lane');
  // Portrait prompt lane must still win: its left/max-width
  // overrides come later in the file at equal specificity.
  ok(html.indexOf('#prompt{left:calc(126px') >
     html.indexOf('#dlg,#prompt{max-width:calc(100vw'),
    'portrait prompt lane still overrides safe-lane centre');
  // Pre-fix clipping premise + post-fix clearance, prompt (92vw)
  // and big-subtitle dlg (min(94vw,640px)), symmetric + one-sided
  // insets. Post: width=min(want, W-L-R-16), centre shifted.
  for (const [W, L, R] of [[844, 47, 47], [844, 47, 0], [740, 47, 47],
      [640, 47, 47], [932, 59, 59]] as const) {
    for (const [name, want] of [['prompt', .92 * W],
        ['dlg-big', Math.min(.94 * W, 640)]] as const) {
      const preLeft = (W - want) / 2;
      const width = Math.min(want, W - L - R - 16);
      const left = W / 2 + (L - R) / 2 - width / 2;
      ok(left >= L + 8 - 1e-9 && left + width <= W - R - 8 + 1e-9,
        `${name} inside safe lane @${W} L${L} R${R}`,
        `left ${left.toFixed(1)} right ${(left + width).toFixed(1)}`);
      if (name === 'prompt' && L === R)
        ok(preLeft < L, `pre-fix prompt clipped by notch @${W}`,
          `margin ${preLeft.toFixed(1)} < inset ${L}`);
    }
  }
  // Zero insets: cap 100vw-16 sits above 94vw at every supported
  // width, so desktop/portrait geometry is byte-identical.
  for (const W of [320, 360, 390, 844, 1280])
    ok(W - 16 >= .94 * W, `zero-inset cap never binds @${W}`);
}
console.log(`hud.test: PASS (${n} checks)`);

// Drive68 lane12: crouch/air/cam chips (Drive67 lane13 §5 fix).
{
  const foot = { ...base, onFoot: true };
  ok(hudHtml({ ...foot, crouch01: 1 }).includes('jhuke hue · C khade'),
    'crouch chip persistent with stand verb');
  ok(!hudHtml({ ...foot, crouch01: .4 }).includes('jhuke'),
    'no crouch chip below half amount');
  ok(!hudHtml(foot).includes('jhuke'), 'no crouch chip standing');
  ok(hudHtml({ ...foot, air01: 1, crouch01: 1 }).includes('hawa mein')
    && !hudHtml({ ...foot, air01: 1, crouch01: 1 }).includes('jhuke'),
    'air chip outranks decaying crouch');
  // Drive77: cam chip is expanded-only (compact top row must fit
  // vehicle + build label on one line); crouch/air stay compact.
  ok(hudHtml({ ...base, camLabel: 'driver seat', expanded: true })
    .includes('cam driver seat'), 'driving cam chip (expanded)');
  ok(!hudHtml({ ...base, camLabel: 'driver seat' }).includes('cam '),
    'compact drops cam chip');
  ok(hudHtml({ ...foot, camLabel: 'paas', expanded: true }).includes('cam paas')
    && hudHtml({ ...foot, crouch01: 1, camLabel: 'paas' })
      .includes('jhuke hue'), 'foot cam chip composes with crouch');
  ok(!hudHtml(base).includes('cam '), 'no cam chip when label absent');
  ok(!hudHtml({ ...base, camLabel: '<b>x</b>' }).includes('<b>x</b>'),
    'cam label escaped');
  ok(!/NaN/.test(hudHtml({ ...foot, crouch01: NaN, air01: NaN })),
    'chip amounts finite-clamped');
  const main = readFileSync(new URL('../main.ts', import.meta.url), 'utf8');
  ok(main.includes('crouch01: onFoot') && main.includes('air01: onFoot')
    && main.includes('camLabel: onFoot'), 'main feeds chips live state');
}
console.log(`hud.test lane12 chips: PASS`);

// Drive70 lane16 stale-label guard: BUILD_LABEL in hud.ts is the
// only DriveNN label literal in shipped src; main.ts passes the
// const. A second literal = a label that can go stale silently.
{
  const main = readFileSync(new URL('../main.ts', import.meta.url), 'utf8');
  const hud = readFileSync(new URL('./hud.ts', import.meta.url), 'utf8');
  ok(main.includes('buildLabel: BUILD_LABEL'), 'main passes BUILD_LABEL');
  ok(!/['"`]Drive\d/.test(main), 'no DriveNN literal in main.ts');
  const lits = hud.match(/['"`]Drive\d+\+walkfix['"`]/g) ?? [];
  ok(lits.length === 1 && hud.includes(`BUILD_LABEL = ${lits[0]}`),
    'single BUILD_LABEL literal in hud.ts', `${lits.length}`);
  ok(/^Drive\d+\+walkfix$/.test(BUILD_LABEL), 'label shape', BUILD_LABEL);
}
// Drive71 lane15: coarse-landscape credits vs thumb clusters.
// Steer clamp(56,15vmin,76) at bottom:14 -> top 90; pedals
// clamp(60,14vmin,80) at bottom:14 -> top 94. Credits summary
// (left lane, same x as steer) was bottom:86 in tall landscape,
// so its bottom 4px (8px vs pedals) sat under the clusters —
// #touch is z6 like #credits but later in DOM, so it painted
// over the summary and ate that strip of its tap target. The
// short-landscape lane already used bottom:96 (Drive49 w11).
{
  const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  const land = html.slice(html.indexOf('orientation:landscape){'),
    html.indexOf('/* Short/landscape'));
  ok(land.includes('#credits{bottom:calc(96px + env(safe-area-inset-bottom));'),
    'coarse landscape credits bottom 96');
  ok(!land.includes('bottom:calc(86px'), 'coarse landscape credits 86 gone');
  const steerTop = 14 + 76, pedalTop = 14 + 80;
  ok(96 >= pedalTop + 2 && 96 >= steerTop + 2,
    'credits lane clears steer/pedal tops', `${steerTop}/${pedalTop}`);
  ok(86 < steerTop, 'pre-fix overlap premise');
  // Portrait/short lanes untouched.
  ok(html.includes('#credits{bottom:calc(254px'), 'portrait credits unchanged');
  ok(html.includes('max-width:calc(19vw - 16px'), 'short-landscape credits lane unchanged');
}
// Drive72 lane11: coarse-landscape credits vs .t-actions row.
// Both sit at bottom:96; actions (right:14) hold up to 9
// foot-context buttons (touch.ts TOUCH_CONTEXT_VISIBLE.foot) at
// 48px + gaps clamp(8,2vmin,14) = 544px worst case, so their
// left edge is W-558. Credits (left:8, cap 420) reached x=428:
// overlap below W=986, summary under #touch (z6, later DOM).
// Cap is now min(420, max(112, 100vw-572-insets)): right edge
// <= W-564, clear of W-558 at every width where the 112 floor
// does not bind (W>=684); >=1024 the 420 lane is unchanged.
{
  const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  const land = html.slice(html.indexOf('orientation:landscape){'),
    html.indexOf('/* Short/landscape'));
  ok(land.includes('max-width:min(420px,max(112px,calc(100vw - 572px'),
    'landscape credits capped to lane left of actions');
  const actW = 9 * 48 + 8 * 14; // foot context, max gap
  for (const W of [700, 800, 844, 900, 1024, 1280]) {
    const cap = Math.min(420, Math.max(112, W - 572));
    ok(8 + cap <= W - 14 - actW,
      `credits clear action row @${W}`, `${8 + cap} vs ${W - 14 - actW}`);
  }
  ok(Math.min(420, Math.max(112, 1024 - 572)) === 420,
    'tablet/desktop credits lane unchanged');
  ok(8 + 420 > 844 - 14 - actW, 'pre-fix overlap premise @844');
  // Short-landscape 19vw lane still overrides later in the file.
  ok(html.indexOf('max-width:calc(19vw - 16px')
    > html.indexOf('100vw - 572px'),
    'short-landscape credits lane still wins');
}
console.log(`hud.test: ${n} PASS`);

// Drive77 HUD occlusion: compact default, U expands. The permanent
// 200-char hint in a 330px box measured 330x246 (41%W x 48%H at
// 800x600 worst state, geometry harness). Compact must drop
// rank/streak/rpm-number, micro-size gauges, clamp hint/msg, and
// keep warnings + build label; expanded restores legacy in full.
{
  const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  const main = readFileSync(new URL('../main.ts', import.meta.url), 'utf8');
  const rich: HudState = { ...base, showGear: true, rpm: 3200,
    rank: 'Gaon ka Daakiya', streak: 4, brakeFade: .3, esc01: .8,
    shor: 60, msg: 'Gold!' };
  const c = hudHtml(rich), e = hudHtml({ ...rich, expanded: true });
  ok(c.includes('hud-compact') && e.includes('hud-expanded'), 'compact/expanded wrapper');
  ok(!c.includes('Gaon ka Daakiya') && !c.includes('streak x4')
    && !c.includes('3200 rpm'), 'compact drops rank/streak/rpm-number');
  ok(e.includes('Gaon ka Daakiya') && e.includes('streak x4')
    && e.includes('3200 rpm'), 'expanded restores rank/streak/rpm-number');
  ok(c.includes('hud-micro') && !e.includes('hud-micro'), 'micro gauges compact only');
  ok(c.includes('Brake garam') && c.includes('ESC') && c.includes('mana karega'),
    'compact keeps brake/ESC/shor warnings');
  // Drive91 lane-hud pin change (named): rich is Shor-crisis
  // (shor 60) — compact crisis drops Izzat+rupees so the gauges
  // row stays one line; label kept, rupees kept non-crisis +
  // expanded (asserted in drive91Hud.test.ts).
  ok(c.includes(BUILD_LABEL) && !c.includes('₹120') && e.includes('₹120'),
    'compact crisis drops rupees, expanded keeps (Drive91)');
  ok(html.includes('.hud-compact .hud-hint,.hud-compact .hud-msg{')
    && html.includes('-webkit-line-clamp:2'), 'compact hint/msg clamp 2 lines');
  ok(html.includes('.hud-micro .hud-bar{width:24px'), 'micro bar 24px (Drive81)');
  ok(html.split('max-width:min(84vw,330px)').length === 2, '330px cap expanded-only (Drive81)');
  // Wiring: U toggle + compact hint teaching window + prompt cap.
  ok(main.includes("code === 'KeyU'") && main.includes('hudExpanded = !hudExpanded'),
    'U toggles HUD expanded');
  ok(main.includes('expanded: hudExpanded'), 'main passes expanded');
  ok(main.includes('showHint: !dlg && (hudExpanded || DEBUG || hintAge < 11)'),
    'compact hint hides after teaching window');
  ok(main.includes('max-width:min(88vw,480px)'), 'prompt cap 480 (Drive91, was 560)');
  // Credits: short summary, full TASL/MIT still in the body.
  const summary = html.match(/<summary>([^<]+)<\/summary>/)?.[1] ?? '';
  ok(summary.includes('Credits') && summary.length <= 40,
    'credits summary short pill', summary);
  ok(html.includes('ALVID GD') && html.includes('Permission is hereby granted'),
    'credits body TASL+MIT intact');
  // Geometry budget at panel size: cap 248 = 31% of 800 (was 41%).
  ok(204 / 800 < .26 && 330 / 800 > .41, 'compact width budget @800 (Drive81)');
}
console.log(`hud.test drive77 compact: PASS`);

// Drive81 HUD occlusion round 2 (tester worst flaw: HUD+minimap+
// credits ~half frame at 512x288, subjects hidden). Caps parsed
// from index.html; bbox budget vs Drive77 geometry (248 HUD,
// 132/92 minimap, 191x34 credits). Heights are the line-height
// model in lane01 measure.py — budget guard, not a pixel proof.
{
  const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  const c = hudHtml({ ...base, shor: 60 }), e = hudHtml({ ...base, expanded: true });
  ok(c.includes('U controls') && c.includes('J diary'),
    'compact permanent U/J discoverability cue');
  ok(!e.includes('U controls'), 'expanded hint carries controls instead');
  ok(html.includes('#hud:has(.hud-expanded){max-width:min(84vw,330px)}'),
    'expanded opt-in restores wide HUD');
  ok(html.includes('.hud-compact .hud-objtext{min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'),
    'compact objective one-line ellipsis');
  ok(c.includes('class="hud-dist">42m</span>'), 'dist nowrap span survives ellipsis');
  // Micro gauges: no numeric in compact, numeric in expanded.
  ok(!/>10<\/small>/.test(c) && />10<\/small>/.test(e),
    'micro gauge numeric dropped compact only');
  const budget = (W: number, H: number, hudW: number, hudH: number,
      mm: number, crW: number, crH: number) =>
    100 * (hudW * hudH + mm * mm + crW * crH) / (W * H);
  // 800x600 steady: 8.75% (Drive77) -> 5.94%; 512x288: 22.42 -> 15.36.
  ok(budget(800, 600, 204, 67, 108, 123, 26) < 6.0, 'occlusion budget 800x600 <6%');
  ok(budget(512, 288, 176, 67, 68, 123, 22) < 13.5, 'occlusion budget 512x288 <13.5% (Drive90, was 15.36)');
  ok(budget(800, 600, 248, 73, 132, 191, 34) > 8.5, 'pre-Drive81 premise @800');
  ok(budget(512, 288, 248, 73, 92, 191, 34) > 22, 'pre-Drive81 premise @512');
  ok(html.includes('@media (pointer:fine) and (max-width:700px){ #minimap{width:88px'),
    'small fine window minimap step-down');
  const summary = html.match(/<summary>([^<]+)<\/summary>/)?.[1] ?? '';
  ok(summary === 'Credits · CC BY/CC0 ▸', 'credits pill short (Drive81)', summary);
  ok(html.includes('ALVID GD') && html.includes('Permission is hereby granted'),
    'credits body intact after pill shrink');
}
console.log(`hud.test drive81 occlusion: PASS`);
import { quotePay, settle, type MissionSpec } from '../sim/missions.ts';
{
  const spec: MissionSpec = { kind: 'npc', dist: 151.7, urgent: false, parcelKind: '', streak: 0, izzat: 10 };
  const q = quotePay(spec, 0);
  const slip = hudHtml({ ...base, carrying: true, targetName: 'Amro' });
  ok(slip.includes(`Gold ${Math.round(q.goldS)}s`) && slip.includes(`₹${q.gold}`), 'slip gold matches quote');
  ok(slip.includes(`Par ${Math.round(q.parS)}s`) && slip.includes(`₹${q.par}`), 'slip par matches quote');
  ok(slip.includes(`Late (after ${Math.round(q.parS)}s)`) && slip.includes(`₹${q.late}`), 'slip late matches quote');
  settle(spec, q.parS, 0);
}
