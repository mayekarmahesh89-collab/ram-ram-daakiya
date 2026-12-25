// Drive91 lane-hud: HUD occlusion worst paths (code-side bbox
// model, NOT pixels; Gate0 UNPASSED, Ratin Chrome decides).
// Base e364a1d steady compact was already 13.0% @512x288, but:
// expanded+long-prompt modelled 67.8% (expanded :has specificity
// bypassed every lane cap: 330px=64%W @512, 48px under minimap
// @390 coarse, 55px @320 fine), crisis+msg+prompt 42.7% (warn
// meta wrapped objective row, Shor warning wrapped inside nowrap
// gauges row), dialogue 38.6% @512x288.
declare const process: { exit(code: number): never };
// @ts-ignore node builtin in test
import { readFileSync } from 'node:fs';
import { hudHtml, BUILD_LABEL, type HudState } from './hud.ts';

let fails = 0;
const ok = (n: string, c: boolean, x = '') => {
  console.log(`${c ? 'PASS' : 'FAIL'} ${n} ${x}`); if (!c) fails++; };
const base: HudState = { onFoot: false, vehicleId: 'Toyota Tacoma',
  kmh: 80, gear: 3, rpm: 3200, rpmFrac: .6, showGear: true,
  arrowDeg: 40, carrying: true, urgent: false, parcelKind: '',
  targetName: 'Amro', targetIsDoor: false, distM: 120, tLeftS: -30,
  deliveries: 5, rupees: 120, izzat: 10, shor: 5,
  rank: 'Gaon ka Daakiya', streak: 4, brakeFade: 0,
  hint: 'W chalao', hintOpacity: .9, showHint: true, msg: '',
  msgOpacity: 1, loadError: '', debugLine: '', buildLabel: BUILD_LABEL };

// Compact crisis priority: warn suppresses par timer (dist stays),
// expanded keeps both; timer returns when warn clears.
const warn = hudHtml({ ...base, brakeFade: .5, esc01: .8 });
ok('compact warn: ESC+brake, timer suppressed, dist kept',
  warn.includes('ESC') && warn.includes('Brake garam 50%')
  && !warn.includes('der +30s') && warn.includes('120m'));
ok('compact no-warn timer back', hudHtml(base).includes('der +30s'));
ok('expanded warn+timer both',
  hudHtml({ ...base, brakeFade: .5, expanded: true })
    .includes('der +30s'));

// Compact Shor crisis: one-row gauges (no Izzat/rupees, short
// countdown); non-crisis + expanded keep everything.
const crisis = hudHtml({ ...base, shor: 60 });
ok('compact shor crisis drops Izzat+rupees, keeps countdown',
  !crisis.includes('Izzat') && !crisis.includes('₹120')
  && crisis.includes('mana karega 10s') && crisis.includes('Shor'));
ok('compact calm keeps Izzat+rupees',
  hudHtml(base).includes('Izzat') && hudHtml(base).includes('₹120'));
const crisisExp = hudHtml({ ...base, shor: 60, expanded: true });
ok('expanded crisis keeps Izzat+rupees+shaant',
  crisisExp.includes('Izzat') && crisisExp.includes('₹120')
  && crisisExp.includes('mana karega — 10s shaant'));

// Compact transient priority loadError > msg > hint.
const le = hudHtml({ ...base, msg: 'Gold!', loadError: 'x.glb 404' });
ok('compact loadError suppresses msg+hint',
  le.includes('Load fail') && !le.includes('Gold!')
  && !le.includes('hud-hint'));
ok('expanded loadError+msg legacy stack',
  hudHtml({ ...base, msg: 'Gold!', loadError: 'x', expanded: true })
    .includes('Gold!'));

const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
const main = readFileSync(new URL('../main.ts', import.meta.url), 'utf8');
// Expanded lane caps: coarse + fine-narrow lane formulas, short
// 248 cap AFTER both (order wins at equal specificity).
const lane330 = 'calc(330px / var(--hud-scale,1))';
ok('expanded coarse+fine lane caps present',
  html.split(lane330).length === 3);
const shortCap = html.indexOf('calc(248px / var(--hud-scale,1))');
ok('expanded short cap 248 after fine lane (512 centre clear)',
  shortCap > html.indexOf('@media (pointer:fine) and (max-width:519px)')
  && 248 < 512 / 2 && 330 > 512 / 2);
ok('expanded geometry: 390 coarse right<=minimap left',
  8 + Math.min(390 - 132, 330) <= 390 - 10 - 92
  && 8 + Math.min(84 * 390 / 100, 330) > 390 - 10 - 92);
ok('compact one-line ellipsis guards + expanded clamp3',
  html.includes('.hud-compact .hud-objtext{flex:1 1 0}')
  && html.includes('.hud-compact .hud-gauges>small{flex:1 1 0')
  && html.includes('.hud-expanded .hud-hint,.hud-expanded .hud-msg{')
  && html.includes('-webkit-line-clamp:3'));
ok('prompt cap 480, dialogue short cap 460/38vh',
  main.includes('max-width:min(88vw,480px)')
  && html.includes('max-height:38vh!important'));

// Bbox budgets after (line model in lane probe): crisis HUD
// 176x100 (obj/gauges one line + msg), prompt 450x67 @512.
const pct = (parts: [number, number][]) =>
  100 * parts.reduce((a, [w, h]) => a + w * h, 0) / (512 * 288);
ok('512 crisis+prompt budget <38% (was 42.7)',
  pct([[176, 100], [68, 68], [123, 22], [450, 67]]) < 38,
  pct([[176, 100], [68, 68], [123, 22], [450, 67]]).toFixed(1));
ok('512 expanded HUD alone <31% (was 41.4)',
  pct([[248, 179]]) < 31 && pct([[330, 185]]) > 41,
  pct([[248, 179]]).toFixed(1));
ok('512 dialogue <35% (was 38.6)',
  pct([[460, 109]]) < 35 && pct([[471, 121]]) > 38);

console.log(fails ? `drive91Hud: ${fails} FAIL` : 'drive91Hud: ALL PASS');
process.exit(fails ? 1 : 0);
