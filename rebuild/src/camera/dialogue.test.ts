// dialogue.test.ts — Drive32 w19 two-shot occlusion/nameplate gates.
// Run: node --experimental-strip-types src/camera/dialogue.test.ts
import { chooseDialoguePose, scoreDialoguePose, panelFraming,
  nameplateModel, escapeHtml, rayCircleT, talkableState,
  dlgStagePlan, dlgAuthoredDist, DLG_TALK_RANGE, DLG_STAGE_MARK,
  DLG_STAGE_SPEED, DLG_STAGE_ARRIVE, DLG_STAGE_STALL } from './dialogue.ts';

let pass = 0, fail = 0;
const ok = (cond: boolean, label: string) => {
  if (cond) { pass++; } else { fail++; console.log('FAIL', label); }
};
const hero = { x: -.7, z: 0 }, npc = { x: .7, z: 0 }; // sep 1.4, axis +x
const none = { circles: [], boxes: [] };
const base = { hero, npc, prefSide: 1 as const, dist: 3.15 };

// 1. Clear field: authored pose untouched (side pref, az 0, dist 3.15).
let p = chooseDialoguePose({ ...base, occluders: none });
ok(p.clear && p.side === 1 && p.azDeg === 0 && Math.abs(p.dist - 3.15) < 1e-9,
  'clear field keeps authored pose');
// Side direction: axis +x, side +1 lens at z>0 (matches main.ts latch).
ok(p.camZ > 3 && Math.abs(p.camX) < 1e-9, 'side +1 lens on +z');

// 2. Thin pole (r=.12) on the hero-head ray only: midpoint ray is
// clear (old losBlocked missed r<=.3 and never tested the hero), the
// new score catches it and the search finds a clear pose.
const pole = { circles: [{ x: -.35, z: 1.58, r: .12, y1: 2.4 }], boxes: [] };
const sPole = scoreDialoguePose(0, 3.15, 1.36, hero, npc, pole);
ok(sPole.blocked.includes('hero-head') && !sPole.blocked.includes('npc-head'),
  'thin pole blocks hero-head only: ' + sPole.blocked);
p = chooseDialoguePose({ ...base, occluders: pole });
ok(p.clear, 'pole: search finds clear pose az=' + p.azDeg + ' side=' + p.side);

// 3. Low chabutra (y1=.32) between lens and pair blocks nothing.
const low = { circles: [{ x: 0, z: 1.6, r: .9, y1: .32, cls: 'steppable' }], boxes: [] };
ok(scoreDialoguePose(0, 3.15, 1.36, hero, npc, low).score === 0,
  'low step never occludes head/torso');

// 4. Cart (y1=1.15) blocks torsos, not heads (height-aware).
const cart = { boxes: [{ x: 0, z: 1.6, hw: 1.1, hd: .5, rot: 0, y1: 1.15 }], circles: [] };
const sCart = scoreDialoguePose(0, 3.15, 1.36, hero, npc, cart);
ok(sCart.blocked.includes('hero-torso') && !sCart.blocked.includes('hero-head'),
  'cart blocks torso not head: ' + sCart.blocked);
p = chooseDialoguePose({ ...base, occluders: cart });
ok(p.clear, 'cart: clear pose found');

// 5. House wall filling the preferred side: mirror to the other side.
const wall = { boxes: [{ x: 0, z: 2.2, hw: 3, hd: .4, rot: 0, y1: 3.2 }], circles: [] };
p = chooseDialoguePose({ ...base, occluders: wall });
ok(p.clear && p.side === -1, 'wall on pref side mirrors: side=' + p.side);

// 6. Walls both sides but a gap at azimuth: swing, don't mirror into wall.
const walls = { boxes: [
  { x: -1.6, z: 2.2, hw: 1.6, hd: .4, rot: 0, y1: 3.2 },
  { x: 0, z: -2.2, hw: 3, hd: .4, rot: 0, y1: 3.2 }], circles: [] };
p = chooseDialoguePose({ ...base, occluders: walls });
ok(p.clear && p.side === 1 && p.azDeg !== 0,
  'azimuth gap used before mirror: az=' + p.azDeg);

// 7. Fully boxed in: best-effort pose, lens never inside a wall.
const box = { boxes: [
  { x: 0, z: 2.0, hw: 3, hd: .4, rot: 0, y1: 3.2 },
  { x: 0, z: -2.0, hw: 3, hd: .4, rot: 0, y1: 3.2 },
  { x: 2.6, z: 0, hw: .4, hd: 3, rot: 0, y1: 3.2 },
  { x: -2.6, z: 0, hw: .4, hd: 3, rot: 0, y1: 3.2 }], circles: [] };
p = chooseDialoguePose({ ...base, occluders: box });
ok(!p.blocked.includes('lens'), 'boxed-in: lens not inside wall, blocked=' + p.blocked);
// Drive36: pull-in to ~1.7m now finds a clear pose even boxed in.
ok(p.clear, 'boxed-in: clear pull-in pose az=' + p.azDeg + ' dist=' + p.dist.toFixed(2));

// 7b. Drive36 gali (tester B1 repro, exact geometry): hero (0,0),
// NPC (1.4,0), walls both sides z=+-1.5 (hw 3, hd .2, y1 3).
// Drive35 returned authored pose behind wall, score 10, clear:false.
const gali = { circles: [], boxes: [
  { x: .7, z: 1.5, hw: 3, hd: .2, rot: 0, y1: 3 },
  { x: .7, z: -1.5, hw: 3, hd: .2, rot: 0, y1: 3 }] };
p = chooseDialoguePose({ hero: { x: 0, z: 0 }, npc: { x: 1.4, z: 0 },
  prefSide: 1, dist: 2.9, occluders: gali });
ok(p.clear && !p.blocked.includes('lens'),
  'gali 3m: clear pose az=' + p.azDeg + ' dist=' + p.dist.toFixed(2) +
  ' cam=(' + p.camX.toFixed(2) + ',' + p.camZ.toFixed(2) + ') blocked=' + p.blocked);
ok(Math.abs(p.azDeg) === 72 && Math.abs(p.dist - 2.9) < 1e-9,
  'gali 3m: looks along gali at full dist, az=' + p.azDeg);
ok(Math.abs(p.camZ) <= .98, 'gali 3m: lens inside lane, camZ=' + p.camZ.toFixed(2));
// Narrower gali, 2.2m between wall centres: only near-axial fits.
const gali22 = { circles: [], boxes: [
  { x: .7, z: 1.1, hw: 3, hd: .2, rot: 0, y1: 3 },
  { x: .7, z: -1.1, hw: 3, hd: .2, rot: 0, y1: 3 }] };
p = chooseDialoguePose({ hero: { x: 0, z: 0 }, npc: { x: 1.4, z: 0 },
  prefSide: 1, dist: 2.9, occluders: gali22 });
ok(p.clear && Math.abs(p.azDeg) === 84,
  'gali 2.2m: clear near-axial pose az=' + p.azDeg + ' blocked=' + p.blocked);
// Dead-end pocket: gali + wall behind the NPC; camera looks in
// from the open (hero) end.
const pocket = { circles: [], boxes: [...gali.boxes,
  { x: 2.2, z: 0, hw: .4, hd: 3, rot: 0, y1: 3 }] };
p = chooseDialoguePose({ hero: { x: 0, z: 0 }, npc: { x: 1.4, z: 0 },
  prefSide: 1, dist: 2.9, occluders: pocket });
ok(p.clear && p.camX < 0, 'pocket: clear from open end camX=' + p.camX.toFixed(2));
// NPC backed against one house wall, open other side: mirror wins
// over axial (composition preserved when a side view exists).
const backed = { circles: [], boxes: [
  { x: .7, z: 1.5, hw: 3, hd: .2, rot: 0, y1: 3 }] };
p = chooseDialoguePose({ hero: { x: 0, z: 0 }, npc: { x: 1.4, z: 0 },
  prefSide: 1, dist: 2.9, occluders: backed });
ok(p.clear && p.side === -1 && p.azDeg === 0,
  'backed NPC: mirrors to open side, side=' + p.side + ' az=' + p.azDeg);
// Gali sweep: widths x lane rotations all find a clear pose, and
// pull-in never goes below the 1.2m floor.
for (const halfW of [1.1, 1.3, 1.5, 1.8])
  for (const rotDeg of [0, 37, 90, 161]) {
    const r = rotDeg * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
    const rot = (x: number, z: number) => ({ x: x * c - z * s, z: x * s + z * c });
    const occ = { circles: [], boxes: [halfW, -halfW].map(z => {
      const q = rot(.7, z); return { x: q.x, z: q.z, hw: 3, hd: .2, rot: -r, y1: 3 };
    }) };
    const q = chooseDialoguePose({ hero: rot(0, 0), npc: rot(1.4, 0),
      prefSide: 1, dist: 2.9, occluders: occ });
    ok(q.clear && q.dist >= 1.2,
      'gali sweep halfW=' + halfW + ' rot=' + rotDeg + ' clear=' + q.clear +
      ' az=' + q.azDeg + ' dist=' + q.dist.toFixed(2) + ' blocked=' + q.blocked);
  }

// 8. Parked vehicle box (truck y1=2.8) on pref side occludes like a wall.
const truck = { boxes: [{ x: 0, z: 2.4, hw: 1.1, hd: 2.6, rot: Math.PI / 2, y1: 2.8 }], circles: [] };
ok(scoreDialoguePose(0, 3.15, 1.36, hero, npc, truck).score > 0, 'truck occludes');
p = chooseDialoguePose({ ...base, occluders: truck });
ok(p.clear, 'truck: clear pose found side=' + p.side + ' az=' + p.azDeg);

// 9. Another villager (r=.32,y1=1.7) standing in the shot counts.
const villager = { circles: [{ x: .35, z: 1.5, r: .32, y1: 1.7 }], boxes: [] };
ok(scoreDialoguePose(0, 3.15, 1.36, hero, npc, villager).score > 0, 'villager occludes');
ok(chooseDialoguePose({ ...base, occluders: villager }).clear, 'villager: clear pose');

// 10. Terrain rising toward the lens raises camY, capped.
p = chooseDialoguePose({ ...base, occluders: none, groundAt: () => 1.1 });
ok(Math.abs(p.camY - 1.6) < 1e-9, 'lens raised over bank: camY=' + p.camY);
p = chooseDialoguePose({ ...base, occluders: none, groundAt: () => 9 });
ok(p.camY <= 2.2, 'camY capped: ' + p.camY);

// 11. Seated NPC (Dadi head 1.28): cart y1=1.15 now blocks her head ray
// less/more correctly — head ray target lower, still scored.
const sDadi = scoreDialoguePose(0, 3.15, 1.36, hero, npc, cart, 1.58, 1.28);
ok(sDadi.blocked.includes('npc-torso'), 'seated npc torso scored: ' + sDadi.blocked);

// 12. Exact ray: thin wall between old 0.4m samples is caught.
ok(rayCircleT(0, 3.15, 1.36, -.7, 0, 1.58, { x: -.37, z: 1.5, r: .1, y1: 2 }) >= 0,
  'exact segment catches thin prop');

// ---- Panel framing ----
// Desktop 1080p, panel ~150px occupied: authored lookY .82 already
// clears feet, framing unchanged.
let f = panelFraming({ viewportH: 1080, occupiedPx: 150, fovDeg: 58, dist: 3.15 });
ok(f.lookY === .82 && f.distScale === 1 && f.feetNdc > -1 + 2 * f.panelFrac,
  'desktop small panel: unchanged lookY=' + f.lookY + ' feetNdc=' + f.feetNdc.toFixed(2));
// Portrait phone 700px tall, big subtitles + touch offset: 340px
// occupied. Feet must clear panel top, head must stay in frame.
f = panelFraming({ viewportH: 700, occupiedPx: 300, fovDeg: 58, dist: 3.15 });
ok(f.feetNdc >= -1 + 2 * f.panelFrac - .02 && f.headNdc <= .9,
  'portrait big panel: feet=' + f.feetNdc.toFixed(2) + ' head=' + f.headNdc.toFixed(2) +
  ' lookY=' + f.lookY.toFixed(2) + ' distScale=' + f.distScale);
ok(f.lookY < .82 || f.distScale > 1, 'portrait compensates (look/dist)');
// Extreme (subtitle 1.75 + touch offset, panel ~half the screen):
// feet may slip behind the panel (shins only, spec-allowed) but
// torso+head must stay clear and in frame.
f = panelFraming({ viewportH: 700, occupiedPx: 360, fovDeg: 58, dist: 3.15 });
ok(f.torsoNdc > -1 + 2 * f.panelFrac && f.headNdc <= .92 &&
   f.feetNdc > -1 + 2 * f.panelFrac - .18,
  'extreme panel: torso/head clear feet=' + f.feetNdc.toFixed(2) +
  ' torso=' + f.torsoNdc.toFixed(2) + ' head=' + f.headNdc.toFixed(2));
// Monotonic: bigger panel never raises lookY.
let prevLook = 9, mono = true;
for (const occ of [80, 160, 240, 320, 420]) {
  const g = panelFraming({ viewportH: 800, occupiedPx: occ, fovDeg: 58, dist: 3.15 });
  if (g.lookY > prevLook + 1e-9) mono = false;
  prevLook = g.lookY;
}
ok(mono, 'lookY monotonic in panel size');
// No panel: exactly authored.
f = panelFraming({ viewportH: 1080, occupiedPx: 0, fovDeg: 58, dist: 3.15 });
ok(f.lookY === .82 && f.distScale === 1, 'no panel = authored framing');

// Drive33 authored desktop lens (main.ts dlgFov 42 / dist 2.9): the
// pair must read as a two-shot (~75% frame height), head in frame,
// feet above the panel — chase FOV 58/3.15m gave ~48% (wide shot).
f = panelFraming({ viewportH: 1080, occupiedPx: 165, fovDeg: 42, dist: 2.9 });
ok((f.headNdc - f.feetNdc) / 2 > .7 && f.headNdc <= .9 &&
   f.feetNdc >= -1 + 2 * f.panelFrac - .02,
  'desktop two-shot height=' + ((f.headNdc - f.feetNdc) / 2 * 100).toFixed(0) +
  '% head=' + f.headNdc.toFixed(2) + ' feet=' + f.feetNdc.toFixed(2));

// Drive35 seated-NPC (Dadi) regression: hero crown must stay in frame.
f = panelFraming({ viewportH: 450, occupiedPx: 154, fovDeg: 42, dist: 2.9,
  heroHeadH: 1.72, npcHeadH: 1.42 });
ok(f.headsInFrame && f.heroHeadNdc <= .88 && f.npcHeadNdc <= .88 &&
   f.feetNdc >= -1 + 2 * f.panelFrac - .02 && f.distScale > 1,
  'seated Dadi 800x450 heads in frame hero=' + f.heroHeadNdc.toFixed(2) +
  ' npc=' + f.npcHeadNdc.toFixed(2) + ' feet=' + f.feetNdc.toFixed(2) +
  ' distScale=' + f.distScale);
f = panelFraming({ viewportH: 1080, occupiedPx: 165, fovDeg: 42, dist: 2.9,
  heroHeadH: 1.72, npcHeadH: 1.42 });
ok(f.headsInFrame && f.heroHeadNdc <= .88,
  'seated Dadi 1080 heads in frame hero=' + f.heroHeadNdc.toFixed(2));
for (const npcHeadH of [1.0, 1.2, 1.42, 1.72, 1.9])
  for (const viewportH of [450, 700, 1080])
    for (const occupiedPx of [0, 154, 300]) {
      const g = panelFraming({ viewportH, occupiedPx, fovDeg: 42, dist: 2.9,
        heroHeadH: 1.72, npcHeadH });
      ok(g.headNdc <= .88 || g.distScale >= 1.6,
        'sweep npcHeadH=' + npcHeadH + ' vh=' + viewportH + ' occ=' + occupiedPx +
        ' head=' + g.headNdc.toFixed(2) + ' ds=' + g.distScale);
    }

// ---- Nameplate ----
ok(escapeHtml('<b>"A&B"</b>') === '&lt;b&gt;&quot;A&amp;B&quot;&lt;/b&gt;', 'escapeHtml');
const heroPlate = nameplateModel('hero', 'Seth Banwari', 'Dukaan Wala');
const npcPlate = nameplateModel('npc', 'Seth Banwari', 'Dukaan Wala');
ok(heroPlate.bg !== npcPlate.bg, 'hero/npc plates distinct');
ok(npcPlate.label === 'Seth Banwari · Dukaan Wala', 'npc label name+role');
ok(nameplateModel('npc', '<script>', 'x&y').label === '&lt;script&gt; · x&amp;y',
  'nameplate escapes npc name/role');
ok(nameplateModel('npc', 'Dadi Phoolwati', 'Gaon ki Dadi').bg ===
   nameplateModel('npc', 'Dadi Phoolwati', 'Gaon ki Dadi').bg, 'plate colour stable per npc');


// Drive44 w12: carrier dialogue was unreachable (nearNpc gated on
// idle/scold, carrier controller reclaims 'carry' every frame).
ok(talkableState('idle') && talkableState('scold') && talkableState('carry'),
  'w12 idle/scold/carry talkable (grass carriers reachable)');
ok(!talkableState('flee') && !talkableState('stagger') && !talkableState('dodge'),
  'w12 flee/stagger/dodge not talkable');

// ---- Drive51 w12 staging walk-to-mark ----
// Replicates main.ts applyTalkLife's bound logic with the shipped
// constants (wiring itself is source-guarded in main-glue.test.ts):
// step toward mark at DLG_STAGE_SPEED, end on arrive / plan timeout /
// no-progress stall. effSpeed<1 models collider push-out eating part
// of each step (slide detour); pinSep models a wall between hero and
// mark (hero cannot close past pinSep).
function stageSim(sep0: number, dt = 1 / 60, effSpeed = 1, pinSep = -1) {
  const plan = dlgStagePlan(sep0);
  if (!plan) return { staged: false, t: 0, sep: sep0, why: 'band' };
  let sep = sep0, t = 0, best = Infinity, stall = 0;
  for (let i = 0; i < 10000; i++) {
    t += dt;
    const sd = Math.abs(sep - DLG_STAGE_MARK);
    if (sd < DLG_STAGE_ARRIVE) return { staged: true, t, sep, why: 'arrive' };
    if (t > plan.timeout) return { staged: true, t, sep, why: 'timeout' };
    if (stall > DLG_STAGE_STALL) return { staged: true, t, sep, why: 'stall' };
    const step = Math.min(sd, dt * DLG_STAGE_SPEED * effSpeed);
    sep += Math.sign(DLG_STAGE_MARK - sep) * step;
    if (pinSep >= 0 && sep0 > DLG_STAGE_MARK) sep = Math.max(sep, pinSep);
    const sd2 = Math.abs(sep - DLG_STAGE_MARK);
    if (sd2 < best - .02) { best = sd2; stall = 0; } else stall += dt;
  }
  return { staged: true, t, sep, why: 'runaway' };
}
// Band: no staging inside [0.9, 2.0], staging outside it.
ok(dlgStagePlan(.9) === null && dlgStagePlan(1.4) === null &&
   dlgStagePlan(2.0) === null && dlgStagePlan(.89) !== null &&
   dlgStagePlan(2.01) !== null, 'w12 staging band [0.9,2.0]');
// Worst legal start (w10 repro): max talk range arrives at the mark.
// Old fixed 1.2s timeout ended this ~0.47m short at sep ~1.87.
{
  const r = stageSim(3.19);
  ok(r.why === 'arrive' && Math.abs(r.sep - DLG_STAGE_MARK) < .06 &&
     r.t > 1.2 && r.t < dlgStagePlan(3.19)!.timeout,
    'w12 max-range staging arrives sep=' + r.sep.toFixed(2) +
    ' t=' + r.t.toFixed(2) + 's (old 1.2s timeout stranded it)');
  const back = stageSim(.1); // interpenetrating start walks back out
  ok(back.why === 'arrive' && Math.abs(back.sep - DLG_STAGE_MARK) < .06,
    'w12 too-close staging walks back to mark t=' + back.t.toFixed(2));
}
// Sweep: every legal start sep in [0, DLG_TALK_RANGE) either needs no
// staging or arrives before its timeout, at frame rates 20-240Hz.
for (const dt of [1 / 240, 1 / 60, 1 / 30, 1 / 20]) {
  let allArrive = true, worst = '';
  for (let sep = 0; sep < DLG_TALK_RANGE; sep += .01) {
    const r = stageSim(sep, dt);
    if (r.staged && (r.why !== 'arrive' ||
        Math.abs(r.sep - DLG_STAGE_MARK) >= .06)) {
      allArrive = false; worst = 'sep=' + sep.toFixed(2) + ' ' + r.why +
        ' end=' + r.sep.toFixed(2); break;
    }
  }
  ok(allArrive, 'w12 staging sweep dt=1/' + Math.round(1 / dt) +
    ' all arrive ' + worst);
}
// Timeout honestly covers the walk + detour slack, and stays bounded.
for (let sep = 0; sep < DLG_TALK_RANGE; sep += .05) {
  const plan = dlgStagePlan(sep);
  if (plan) ok(plan.timeout >= plan.walk / DLG_STAGE_SPEED + .5 &&
      plan.timeout <= 2.6 && plan.timeout >= 1.2,
    'w12 timeout covers walk sep=' + sep.toFixed(2));
}
// Collider slide eating 20% of every step still arrives in time.
{
  const r = stageSim(3.19, 1 / 60, .8);
  ok(r.why === 'arrive', 'w12 max-range at 80% eff speed arrives t=' +
    r.t.toFixed(2));
}
// Pinned on a wall 0.8m short of the mark: stall give-up fires long
// before the (now longer) timeout — no grinding into the wall.
{
  const r = stageSim(3.19, 1 / 60, 1, 2.2);
  ok(r.why === 'stall' && r.t < dlgStagePlan(3.19)!.timeout - .5 &&
     Math.abs(r.sep - 2.2) < .01,
    'w12 pinned staging stalls out t=' + r.t.toFixed(2) +
    ' sep=' + r.sep.toFixed(2));
}

// ---- Drive51 w12 two-shot framing at the staged mark ----
// Authored distance (clear field; occlusion pull-in may shrink it —
// that tradeoff is the gali tests above). Desktop fov42, portrait
// fov74 (main.ts dlgFov). At the 1.4m mark both heads in frame, feet
// above the panel, shoulders inside 80% half-width; during staging
// (sep up to talk range) neither speaker leaves the frame sideways
// and the lens pulls in monotonically as sep closes to the mark.
for (const [label, fov, aspect, vh, occ] of [
  ['desktop', 42, 16 / 9, 1080, 165],
  ['portrait', 74, 390 / 844, 844, 300]] as const) {
  const dMark = dlgAuthoredDist(DLG_STAGE_MARK, fov, aspect);
  const f = panelFraming({ viewportH: vh, occupiedPx: occ, fovDeg: fov,
    dist: dMark, baseLookY: .82, heroHeadH: 1.72, npcHeadH: 1.72 });
  ok(f.headsInFrame && f.feetNdc >= -1 + 2 * f.panelFrac - .02,
    'w12 ' + label + ' mark framing dist=' + dMark.toFixed(2) +
    ' head=' + f.headNdc.toFixed(2) + ' feet=' + f.feetNdc.toFixed(2));
  let mono = true, hFit = true, prev = -1;
  for (let sep = .9; sep < DLG_TALK_RANGE; sep += .05) {
    const d = dlgAuthoredDist(sep, fov, aspect);
    if (d < prev - 1e-9) mono = false;
    prev = d;
    const hExt = (sep / 2 + .35) / (d * Math.tan(fov * Math.PI / 360) * aspect);
    if (hExt > .8) hFit = false;
  }
  ok(mono, 'w12 ' + label + ' authored dist monotonic in sep (pull-in)');
  ok(hFit, 'w12 ' + label + ' shoulders inside frame through staging');
  ok(dlgAuthoredDist(3.19, fov, aspect) > dMark,
    'w12 ' + label + ' max-range start wider than mark (glides in)');
}

console.log(`dialogue.test: ${pass} PASS, ${fail} FAIL`);
if (fail) throw new Error(fail + ' dialogue gates failed');
