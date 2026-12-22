// Drive32 w43 — planRender levers vs w12b shipped 142.5MB > 96 cap.
import { planRender, shadowMapMB, drawingBufferMB, assessPerfBudget,
  DRAW_CAP, TRI_CAP, VRAM_CAP_MB, VRAM_BASE_MB } from './vram.ts';
declare const process: any;
let pass = 0, fail = 0;
const ok = (c: boolean, m: string) => { c ? pass++ : fail++; if (!c) console.log('FAIL', m); };
const near = (a: number, b: number, e = .2) => Math.abs(a - b) < e;

// Headline: 1920x1080 dpr>=1.5, shadow1024 default -> pr capped ~0.92
// (Drive34: measured base pool 59.7, shadow 8MB colour+depth; the
// w43 pr1.04 rested on base 58 + colour-only shadow and shipped
// ~101.7MB true against the 96 cap).
const hd = planRender({ cssW: 1920, cssH: 1080, devicePixelRatio: 2 });
ok(hd.shadowMapSize === 1024 && near(hd.shadowMB, 8), 'shadow1024 default 8MB');
ok(hd.capped && hd.pixelRatio > .9 && hd.pixelRatio < .95,
  `1080p pr capped ${hd.pixelRatio.toFixed(3)}`);
ok(hd.estTotalMB <= VRAM_CAP_MB + .01, `1080p est ${hd.estTotalMB.toFixed(1)} <= 96`);
ok(near(hd.msaaMB, hd.targetMB) && hd.msaaMB > 10, 'MSAA pair inside est (w43 fix)');
const measured = 59.7 + hd.shadowMB + hd.targetMB + hd.msaaMB;
ok(measured < 96 && measured > 93, `measured-base shipped ${measured.toFixed(1)}MB`);
ok(near(shadowMapMB(2048), 32) && near(drawingBufferMB(1920, 1080, 1.5), 35.6),
  'shadow2048=32MB, 1080p pr1.5 target 35.6MB');
// Old shipped config really was over: base55.3+shadow32+2*35.6=158.5.
ok(55.3 + 32 + 2 * drawingBufferMB(1920, 1080, 1.5) > 158, 'w12b over-cap reproduced (honest shadow)');
// Shadow2048 opt-in at 1080p: 32MB shadow + measured base cannot fit
// the cap; pr floors .75 and est reports over (no silent mush).
const hd2 = planRender({ cssW: 1920, cssH: 1080, devicePixelRatio: 2, shadowMapSize: 2048 });
ok(hd2.capped && hd2.pixelRatio === .75 && hd2.estTotalMB > VRAM_CAP_MB,
  `1080p shadow2048 pr ${hd2.pixelRatio.toFixed(2)} est ${hd2.estTotalMB.toFixed(1)} over`);
// Smaller viewport keeps >1.25; dpr1 laptop untouched; ?pr honoured.
const lap1366 = planRender({ cssW: 1366, cssH: 768, devicePixelRatio: 2 });
ok(lap1366.pixelRatio > 1.25 && lap1366.estTotalMB <= VRAM_CAP_MB + .01,
  `1366x768 pr ${lap1366.pixelRatio.toFixed(2)}`);
const lap = planRender({ cssW: 1280, cssH: 720, devicePixelRatio: 1 });
ok(lap.pixelRatio === 1 && !lap.capped, 'dpr1 laptop untouched');
ok(planRender({ cssW: 1280, cssH: 720, devicePixelRatio: 2, maxPixelRatio: 1.25 })
  .pixelRatio === 1.25, '?pr= max honoured');
// 1440p: honest base+shadow leaves pr<.75, so floor + over-cap est.
const qhd = planRender({ cssW: 2560, cssH: 1440, devicePixelRatio: 2 });
ok(qhd.capped && qhd.pixelRatio === .75 && qhd.estTotalMB > VRAM_CAP_MB,
  `1440p pr ${qhd.pixelRatio.toFixed(2)} est ${qhd.estTotalMB.toFixed(1)} over`);
const bust = planRender({ cssW: 1920, cssH: 1080, devicePixelRatio: 2, baseMB: 120 });
ok(bust.pixelRatio === .75 && bust.estTotalMB > VRAM_CAP_MB, 'base bust floors + over');
// Base carries margin over Drive34 measured spawn pool 59.7.
ok(VRAM_BASE_MB >= 60.5, `base ${VRAM_BASE_MB}MB has margin over measured 59.7`);
// Drive36 w05 budget guard: caps on main+shadow totals.
ok(DRAW_CAP === 130 && TRI_CAP === 300_000, 'caps 130 / 300k');
ok(assessPerfBudget({ draws: 108, tris: 282_129, vramMB: 96 }).ok,
  'Drive35 spawn 108/282k/96 within caps');
const staging = assessPerfBudget({ draws: 137, tris: 317_000, vramMB: 96 });
ok(!staging.ok && staging.overDraws && staging.overTris && !staging.overVram,
  'shadow staging 137/317k busts draws+tris');
ok(assessPerfBudget({ draws: 130, tris: 300_000, vramMB: 96 }).ok,
  'exactly at cap passes');
ok(!hd.overCap && hd2.overCap && qhd.overCap,
  'overCap: 1080p fits, shadow2048 + 1440p bust at pr floor');
console.log(`vram-plan tests: ${pass} PASS / ${fail} FAIL`);
if (fail) process.exit(1);
