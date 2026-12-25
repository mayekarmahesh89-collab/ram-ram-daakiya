// Drive32 w43 — planRender levers vs w12b shipped 142.5MB > 96 cap.
import { planRender, shadowMapMB, drawingBufferMB, assessPerfBudget,
  DRAW_CAP, TRI_CAP, VRAM_CAP_MB, VRAM_BASE_MB } from './vram.ts';
declare const process: any;
let pass = 0, fail = 0;
const ok = (c: boolean, m: string) => { c ? pass++ : fail++; if (!c) console.log('FAIL', m); };
const near = (a: number, b: number, e = .2) => Math.abs(a - b) < e;

// Headline: 1920x1080 dpr>=1.5, shadow1024 default -> pr capped
// ~0.821 (Drive126 honest re-base, vram.ts: resident ~83.98MiB
// -13.33 decal atlas -4.00 hero diffuse cap = base 66.65, shadow
// 8MB colour+depth; room 96-66.65-8=21.35MB for target+MSAA.
// Supersedes Drive34 base 59.7 / pr~0.92, which shipped ~119MB
// true against the 96 cap. World-pool census still owed: pr
// floors .75 only if true base > 70.20).
const hd = planRender({ cssW: 1920, cssH: 1080, devicePixelRatio: 2 });
ok(hd.shadowMapSize === 1024 && near(hd.shadowMB, 8), 'shadow1024 default 8MB');
ok(hd.capped && near(hd.pixelRatio, .821, .01),
  `1080p pr capped ${hd.pixelRatio.toFixed(3)}`);
ok(hd.estTotalMB <= VRAM_CAP_MB + .01, `1080p est ${hd.estTotalMB.toFixed(1)} <= 96`);
ok(near(hd.msaaMB, hd.targetMB) && hd.msaaMB > 10, 'MSAA pair inside est (w43 fix)');
// Measured-base shipped total from the Drive126 composition
// arithmetic itself (83.98-13.33-4.00), not the planner constant:
// 66.65 + shadow 8 + target/MSAA 2x10.675 = 96.0 at the cap.
const measuredBase = 83.98 - 13.33 - 4.00;
const measured = measuredBase + hd.shadowMB + hd.targetMB + hd.msaaMB;
ok(near(measuredBase, VRAM_BASE_MB, .01)
  && measured <= 96 + .01 && measured > 93,
  `measured-base shipped ${measured.toFixed(1)}MB`);
ok(near(shadowMapMB(2048), 32) && near(drawingBufferMB(1920, 1080, 1.5), 35.6),
  'shadow2048=32MB, 1080p pr1.5 target 35.6MB');
// Old shipped config really was over: base55.3+shadow32+2*35.6=158.5.
ok(55.3 + 32 + 2 * drawingBufferMB(1920, 1080, 1.5) > 158, 'w12b over-cap reproduced (honest shadow)');
// Shadow2048 opt-in at 1080p: 32MB shadow + measured base cannot fit
// the cap; pr floors .75 and est reports over (no silent mush).
const hd2 = planRender({ cssW: 1920, cssH: 1080, devicePixelRatio: 2, shadowMapSize: 2048 });
ok(hd2.capped && hd2.pixelRatio === .75 && hd2.estTotalMB > VRAM_CAP_MB,
  `1080p shadow2048 pr ${hd2.pixelRatio.toFixed(2)} est ${hd2.estTotalMB.toFixed(1)} over`);
// Smaller viewport: 1366x768 pr ~1.155 under the Drive126 base
// (was >1.25 on the stale 59.7 base; same 21.35MB room spread
// over fewer css pixels). dpr1 laptop untouched; ?pr honoured.
const lap1366 = planRender({ cssW: 1366, cssH: 768, devicePixelRatio: 2 });
ok(near(lap1366.pixelRatio, 1.155, .01)
  && lap1366.estTotalMB <= VRAM_CAP_MB + .01,
  `1366x768 pr ${lap1366.pixelRatio.toFixed(2)}`);
const lap = planRender({ cssW: 1280, cssH: 720, devicePixelRatio: 1 });
ok(lap.pixelRatio === 1 && !lap.capped, 'dpr1 laptop untouched');
// ?pr= max honoured when it binds below the VRAM cap (720p cap
// pr ~1.232 on base 66.65): max 1.1 -> exactly 1.1; max 1.25 ->
// VRAM cap wins at ~1.232, never silently over the 96MB cap.
ok(planRender({ cssW: 1280, cssH: 720, devicePixelRatio: 2, maxPixelRatio: 1.1 })
  .pixelRatio === 1.1, '?pr= max honoured');
const pr125 = planRender({ cssW: 1280, cssH: 720, devicePixelRatio: 2,
  maxPixelRatio: 1.25 });
ok(pr125.capped && near(pr125.pixelRatio, 1.232, .01),
  `?pr=1.25 VRAM-capped ${pr125.pixelRatio.toFixed(3)}`);
// 1440p: honest base+shadow leaves pr<.75, so floor + over-cap est.
const qhd = planRender({ cssW: 2560, cssH: 1440, devicePixelRatio: 2 });
ok(qhd.capped && qhd.pixelRatio === .75 && qhd.estTotalMB > VRAM_CAP_MB,
  `1440p pr ${qhd.pixelRatio.toFixed(2)} est ${qhd.estTotalMB.toFixed(1)} over`);
const bust = planRender({ cssW: 1920, cssH: 1080, devicePixelRatio: 2, baseMB: 120 });
ok(bust.pixelRatio === .75 && bust.estTotalMB > VRAM_CAP_MB, 'base bust floors + over');
// Base is the Drive126 measured composition 66.65 (above), not
// the stale Drive34 spawn pool 59.7.
ok(near(VRAM_BASE_MB, 66.65, .01),
  `base ${VRAM_BASE_MB}MB = Drive126 measured composition`);
// Drive36 w05 budget guard: caps on main+shadow totals.
ok(DRAW_CAP === 150 && TRI_CAP === 350_000, 'caps 150 / 350k Drive126');
ok(assessPerfBudget({ draws: 108, tris: 282_129, vramMB: 96 }).ok,
  'Drive35 spawn 108/282k/96 within caps');
const staging = assessPerfBudget({ draws: 157, tris: 357_000, vramMB: 96 });
ok(!staging.ok && staging.overDraws && staging.overTris && !staging.overVram,
  'shadow staging 157/357k busts draws+tris');
ok(assessPerfBudget({ draws: 150, tris: 350_000, vramMB: 96 }).ok,
  'exactly at cap passes');
ok(!hd.overCap && hd2.overCap && qhd.overCap,
  'overCap: 1080p fits, shadow2048 + 1440p bust at pr floor');
console.log(`vram-plan tests: ${pass} PASS / ${fail} FAIL`);
if (fail) process.exit(1);
