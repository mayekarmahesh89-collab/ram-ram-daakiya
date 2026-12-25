// Drive46 w09: bounded main.ts glue integration test (Drive45 w08 P1:
// the 6.6k-line main.ts had no integration test). Importing main.ts
// headless would need WebGL + the whole world build, so this covers the
// glue that IS executable without a browser, plus labelled source guards
// for the wiring that only a browser can execute:
//  A. EXECUTED: the real window.__errors inline script extracted from
//     index.html, run against a stub window/document (error, resource,
//     unhandledrejection, 50-cap, repeat-note dedup, null-body retry,
//     never-throws).
//  B. EXECUTED: real ui/dom.ts appendToBody queue — main.ts's three
//     mount sites queued while <body> is unparsed, order preserved.
//  C. SOURCE GUARDS: every getElementById target exists in index.html;
//     __errors installs before the module script; no direct
//     document.body.append* in main.ts (Drive45 null-body regression);
//     frame() requeues rAF first; __state published inside frame;
//     boot rAF kick; key/blur/pagehide listeners; ?auto/?talk/?debug/
//     ?proof mode params parsed. Guards catch wiring deletion/renames,
//     they do NOT prove feel/boot in Chrome (Gate0 still Ratin's drive).
// Run: node --experimental-strip-types src/main-glue.test.ts
export {};
let n = 0;
const ok = (c: boolean, m: string) => { n++; if (!c) throw new Error('FAIL ' + m); };
// @ts-ignore node builtin in test
const { readFileSync, readdirSync, statSync } = await import('node:fs');
// @ts-ignore node builtin in test
const { dirname, join } = await import('node:path');
// @ts-ignore node builtin in test
const { fileURLToPath } = await import('node:url');
const here = dirname(fileURLToPath(import.meta.url));
const mainSrc = readFileSync(join(here, 'main.ts'), 'utf8');
const indexHtml = readFileSync(join(here, '..', 'index.html'), 'utf8');

// ---------- A. __errors surface, executed from index.html ----------
const scripts = [...indexHtml.matchAll(/<script>([\s\S]*?)<\/script>/g)]
  .map(m => m[1]);
const errScript = scripts.find(s => s.includes('window.__errors'));
ok(!!errScript, 'index.html has inline __errors script');

function bootErrSurface(bodyPresent = true) {
  const listeners: Record<string, Function> = {};
  const created: any[] = [];
  const body: any = { kids: [] as any[],
    appendChild(el: any) { el.parentNode = body; body.kids.push(el); } };
  const documentStub: any = {
    body: bodyPresent ? body : null,
    createElement: () => { const el: any = { style: {}, parentNode: null,
      setAttribute() {} }; created.push(el); return el; },
  };
  const windowStub: any = {};
  const quiet = { error() {} };
  new Function('window', 'document', 'addEventListener', 'console',
    errScript!)(windowStub, documentStub,
      (t: string, f: Function) => { listeners[t] = f; }, quiet);
  return { listeners, created, body, documentStub, windowStub,
    errs: windowStub.__errors as any[] };
}
{
  const s = bootErrSurface();
  ok(Array.isArray(s.errs) && s.errs.length === 0, '__errors starts empty');
  ok(typeof s.listeners.error === 'function'
    && typeof s.listeners.unhandledrejection === 'function',
    'error + unhandledrejection listeners installed');
  s.listeners.error({ target: s.windowStub, message: 'boom',
    filename: 'main.js', lineno: 7, colno: 3,
    error: { stack: 'STACK' } });
  ok(s.errs.length === 1 && s.errs[0].type === 'error'
    && s.errs[0].message === 'boom' && s.errs[0].source === 'main.js'
    && s.errs[0].line === 7 && s.errs[0].col === 3
    && s.errs[0].stack === 'STACK' && s.errs[0].time > 0,
    'error event recorded with source/line/col/stack');
  ok(s.created.length === 1 && s.body.kids[0] === s.created[0]
    && s.created[0].id === 'errnote'
    && String(s.created[0].textContent).includes('boom'),
    'visible errnote mounted once with message');
  // resource load failure (capture-phase target with src)
  s.listeners.error({ target: { src: 'x.glb' } });
  ok(s.errs[1].type === 'resource'
    && s.errs[1].message === 'load failed: x.glb', 'resource error recorded');
  s.listeners.unhandledrejection({ reason: new Error('rej') });
  ok(s.errs[2].type === 'unhandledrejection' && s.errs[2].message === 'rej',
    'rejection Error recorded');
  s.listeners.unhandledrejection({ reason: 'plain-string' });
  ok(s.errs[3].message === 'plain-string', 'rejection string recorded');
  s.listeners.unhandledrejection({ reason: null });
  ok(s.errs[4].message === 'unknown', 'null rejection recorded as unknown');
}
{ // repeat dedup: one note, count shown; cap 50 oldest dropped
  const s = bootErrSurface();
  for (let i = 0; i < 3; i++)
    s.listeners.error({ target: s.windowStub, message: 'same' });
  ok(s.created.length === 1
    && !String(s.created[0].textContent).includes('x3'),
    'repeated error reuses one note, text throttled (no per-frame repaint)');
  for (let i = 3; i < 60; i++)
    s.listeners.error({ target: s.windowStub, message: 'same' });
  ok(String(s.created[0].textContent).includes('x60'),
    'repeat count surfaces at x60 throttle tick');
  for (let i = 0; i < 60; i++)
    s.listeners.error({ target: s.windowStub, message: 'e' + i });
  ok(s.errs.length === 50 && s.errs[0].message === 'e10'
    && s.errs[49].message === 'e59', '__errors capped at 50, oldest dropped');
}
{ // Drive45 panel case: first error before <body> parsed. Recording must
  // not throw, and the note must mount on a later error once body exists
  // (regression: note was created, append threw, orphan never retried).
  const s = bootErrSurface(false);
  s.listeners.error({ target: s.windowStub, message: 'early' });
  ok(s.errs.length === 1, 'pre-body error recorded, handler did not throw');
  s.documentStub.body = s.body;
  s.listeners.error({ target: s.windowStub, message: 'later' });
  ok(s.body.kids.length === 1
    && String(s.body.kids[0].textContent).includes('later'),
    'errnote mounts on later error after body appears');
}
{ // never-throws even if DOM creation itself fails; record still lands
  const s = bootErrSurface();
  s.documentStub.createElement = () => { throw new Error('no dom'); };
  s.listeners.error({ target: s.windowStub, message: 'still-recorded' });
  ok(s.errs.length === 1 && s.errs[0].message === 'still-recorded',
    'handler never throws when note creation fails');
}

// ---------- B. appendToBody queue (main.ts mount sites, in order) ----------
{
  const listeners: { f: Function; opts: any }[] = [];
  const body: any = { kids: [] as any[],
    append(...e: any[]) { body.kids.push(...e); } };
  (globalThis as any).document = { body: null, readyState: 'loading',
    documentElement: { append() {} },
    addEventListener: (_t: string, f: Function, opts: any) =>
      listeners.push({ f, opts }) };
  const { appendToBody } = await import('./ui/dom.ts');
  // main.ts order: renderer canvas, srMsg, dlgEl+promptEl
  appendToBody('canvas' as any);
  appendToBody('srMsg' as any);
  appendToBody('dlg' as any, 'prompt' as any);
  ok(body.kids.length === 0 && listeners.length === 3
    && listeners.every(l => l.opts?.once === true),
    'three pre-body mounts queued once each, nothing appended early');
  (globalThis as any).document.body = body;
  for (const l of listeners) l.f();
  ok(body.kids.join() === 'canvas,srMsg,dlg,prompt',
    'queued mounts land in call order on DOMContentLoaded');
  delete (globalThis as any).document;
}

// ---------- C. boot-wiring source guards ----------
{
  const ids = [...mainSrc.matchAll(/getElementById\('([^']+)'\)/g)]
    .map(m => m[1]);
  ok(ids.length >= 5, `main.ts getElementById sites found (${ids.length})`);
  for (const id of new Set(ids))
    ok(indexHtml.includes(`id="${id}"`),
      `index.html provides #${id} that main.ts looks up`);
  const errAt = indexHtml.indexOf('window.__errors');
  const modAt = indexHtml.indexOf('<script type="module" src="/src/main.ts">');
  ok(errAt > 0 && modAt > errAt,
    '__errors installs before module script (import-time throws surface)');
  ok(!/document\.body\.append/.test(mainSrc),
    'main.ts has no direct document.body.append* (null-body regression)');
  const mounts = mainSrc.match(/appendToBody\(/g)?.length ?? 0;
  ok(mounts >= 3, `main.ts mounts via appendToBody (${mounts} sites)`);
  const frameAt = mainSrc.indexOf('function frame(now: number) {');
  ok(frameAt > 0 && /function frame\(now: number\) \{\s*\n\s*requestAnimationFrame\(frame\);/
    .test(mainSrc), 'frame() requeues rAF as first statement');
  const stateAt = mainSrc.indexOf('(window as any).__state = {');
  const bootAt = mainSrc.lastIndexOf('requestAnimationFrame(frame);');
  ok(stateAt > frameAt && bootAt > stateAt,
    '__state published inside frame; boot rAF kick after frame def');
  for (const ev of ['keydown', 'keyup', 'blur', 'pagehide', 'resize'])
    ok(mainSrc.includes(`addEventListener('${ev}'`),
      `main.ts registers ${ev} listener`);
  for (const mode of ['auto', 'talk', 'debug', 'proof'])
    ok(mainSrc.includes(`params.has('${mode}')`),
      `main.ts parses ?${mode} mode param`);
  ok(/onFoot = true/.test(mainSrc) && /onFoot = false/.test(mainSrc),
    'onFoot mode transitions both directions present');
  // Drive47 w08 SOURCE GUARD: parked restore heading not commented out
  ok(/^\s*m\.rotation\.y = isFinite\(p\.heading\)/m.test(mainSrc),
    'parked restore assigns saved heading (not commented out)');
  // Drive47 w14 SOURCE GUARDS (w08 P1): ?proof=1 installs __stage
  // teleport/velocity mutators, so PROOF itself (not only PROOF_CAM;
  // \bPROOF\b does not match PROOF_CAM) must be excluded from the
  // save writer, the save load, and the opening director. Otherwise
  // the 2s autosave / pagehide saveNow overwrites a real save with
  // the staged pose. Source guards only — executing saveNow needs
  // the browser boot (Gate0 still Ratin's Chrome drive).
  ok(mainSrc.includes('if (PROOF) (window as any).__stage'),
    '__stage mutators install only under ?proof=1');
  // Drive64 lane19 P0 NaN freeze: staging boundaries validate, frame
  // body runs under FrameGuard with state repair (executed logic is
  // in finiteGuard.test.ts; this guards the main.ts wiring).
  ok(mainSrc.includes('validTeleport(x, z, heading)')
    && mainSrc.includes('validVelocityKmh(kmh)'),
    '__stage teleport/velocity reject non-finite input');
  ok(mainSrc.includes('frameGuard.run(() => frameBody(now), recoverFrameState)')
    && mainSrc.includes('sanitizePose(v, lastGoodPose)'),
    'frame body guarded + poisoned pose repaired to last good');
  const saveGuard = mainSrc.slice(mainSrc.indexOf('function saveNow()'),
    mainSrc.indexOf('saveT = 0;'));
  ok(/\bPROOF\b/.test(saveGuard) && /\bPROOF_CAM\b/.test(saveGuard)
    && saveGuard.includes('return;'),
    'saveNow guard excludes PROOF and PROOF_CAM (no proof clobber)');
  const loadAt = mainSrc.indexOf('const sv = loadSave();');
  const loadGuard = mainSrc.slice(mainSrc.lastIndexOf('if (!AUTO', loadAt),
    loadAt);
  ok(loadAt > 0 && /\bPROOF\b/.test(loadGuard),
    'loadSave guard excludes PROOF (proof boot touches no save)');
  const openAt = mainSrc.indexOf('new OpeningDirector(');
  const openGuard = mainSrc.slice(openAt,
    mainSrc.indexOf('openingStartBeat', openAt));
  ok(openAt > 0 && /\bPROOF\b/.test(openGuard),
    'opening-off guard excludes PROOF (no opening in proof session)');
  // Drive47 w15 SOURCE GUARDS (w08 P2, merged Drive48 after w14: 43+2=45): doorstep facing/LOS gates sit
  // between the door branch and beginPutDown, and the prompt passes
  // losClear/facingDeg to parcelPressLegal.
  const tpAt = mainSrc.indexOf('function tryParcel(): boolean {');
  const tp = mainSrc.slice(tpAt,
    mainSrc.indexOf('if (carrying) parcelDist = missionHomeDist();', tpAt));
  const doorAt = tp.indexOf("if (missionKind === 'door') {");
  ok(tpAt > 0 && doorAt > 0
    && tp.indexOf('facingDegTo(mp.x, mp.z) > 70') > doorAt
    && tp.indexOf('losBlocked(v.x, v.z, mp.x, mp.z)') > doorAt
    && tp.indexOf('beginPutDown(false, mp)')
      > tp.indexOf('losBlocked(v.x, v.z, mp.x, mp.z)'),
    'tryParcel doorstep facing+LOS gates precede beginPutDown');
  ok(mainSrc.includes('losClear: parcelInRange')
    && mainSrc.includes('facingDeg: parcelInRange'),
    'parcel prompt passes LOS/facing legality to parcelPressLegal');
  // Drive51 w07 SOURCE GUARD: stall edge events reach audio
  // (B25 contract audio.onEvents; main dropped st.events, so
  // bogged/stuck/pedal-bog were prompt-only).
  ok(mainSrc.includes('audio.onStallEvents(st.events, v.id)'),
    'stepWaterStall routes stall events to audio.onStallEvents');
  // Drive52 w08 SOURCE GUARDS: footstep voice routing (ford/johad
  // not shadowed by blanket water) + screech feed (raw slip +
  // muffle once, zeroed on foot/airborne — Drive36 w10 contract).
  ok(mainSrc.includes('audio.footstep(footstepKind(surfaceAt(v.x, v.z).kind, depthAt(v.x, v.z))'),
    'footsteps route through footstepKind (ford/johad audible)');
  ok(mainSrc.includes('audio.setTyreScratch(agg.params, agg.pan)')
    && mainSrc.includes('audio.setSkid(0, dt, muffle, skidPan, 0)'),
    'Drive61 wC per-tyre scratch voice, old skid muted');
  // Drive64 lane17 SOURCE GUARDS: scratch lock normalised per
  // gaadi (tractor lock was dead) + gear reaches exhaust plan.
  ok(mainSrc.includes('lockSlip: LOCK_SLIP[v.id]')
    && mainSrc.includes('stallRpmScale : 1, readout.gear,'),
    'Drive64 lane17 lockSlip + gear wired to audio');
  // Drive68 lane13 audio wiring guards: accel pull, beta/gear
  // scratch gates, indoor/dialogue ambience, held-horn re-react.
  ok(mainSrc.includes('(readout.accel ?? 0) * (v.speed < -0.1 ? -1 : 1)')
    && mainSrc.includes('betaDeg: slipMag() * 57.2958, gear: readout.gear')
    && mainSrc.includes('indoorNow, dlg ? .45 : 1')
    && mainSrc.includes('else if (honkCd <= 0 && !onFoot && !dlg) honk()'),
    'Drive68 lane13 accel/beta/indoor/held-horn wired');
  // Drive51 w10 SOURCE GUARDS (whole-gameplay probe): E was the only
  // verb gated on pickupBusy. T-talk (dialogue staging walks the hero
  // root the pickup step-in owns — 1.3m drag off stance in probe,
  // lift landed mid-talk), Q shove (horse kick moves the root) and
  // 1-6 switch (teleport out of the FSM) all fired mid-grasp, and
  // nearNpc kept inviting T in the prompt. All four now gate on it.
  const sdAt = mainSrc.indexOf('function startDlg(n: Npc) {');
  ok(sdAt > 0 && mainSrc.slice(sdAt, sdAt + 400).includes('if (pickupBusy()) return;'),
    'startDlg refuses mid-grasp (pickupBusy)');
  ok(mainSrc.includes('function tryShove() { if (dlg || pickupBusy()) return;'),
    'tryShove refuses mid-grasp (pickupBusy)');
  const svAt = mainSrc.indexOf('function switchVehicle(id: VehicleId) {');
  ok(svAt > 0 && mainSrc.slice(svAt, svAt + 300)
      .includes('if (dlg || entry || pickupBusy()) return;'),
    'switchVehicle refuses mid-grasp (pickupBusy)');
  ok(mainSrc.includes('onFoot && !dlg && !pickupBusy() && d < DLG_TALK_RANGE'),
    'nearNpc talk prompt suppressed mid-grasp (pickupBusy)');
  // Drive52 w05 SOURCE GUARDS: tap-prompt dispatch calls
  // tryEnter/trySeat directly, bypassing tryParcel's E-consumed
  // mid-grasp gate — vehPrompt shows at the Dakghar stance, so a
  // tap mounted the staged cycle mid-lift and resetPickup()d
  // out of the FSM. Both verbs refuse mid-grasp (trySeat
  // consumed, so the tap cannot fall through) and the
  // vehicle/seat prompts are suppressed like nearNpc.
  const teAt = mainSrc.indexOf('function tryEnter() {');
  ok(teAt > 0 && mainSrc.slice(teAt, teAt + 500)
      .includes('if (dlg || entry || pickupBusy()) return;'),
    'tryEnter refuses mid-grasp (pickupBusy)');
  const tsAt = mainSrc.indexOf('function trySeat(): boolean {');
  ok(tsAt > 0 && mainSrc.slice(tsAt, tsAt + 500)
      .includes('if (pickupBusy()) return true;'),
    'trySeat consumed mid-grasp (pickupBusy)');
  ok(mainSrc.includes('if (onFoot && !riding && !sit.seat && !dlg && !pickupBusy() && !heightBlocked())') // Drive59 w03 + Drive62 lane12 roof suppression
      && mainSrc.includes('!carrying && !pickupBusy() && !opening.active'),
    'vehicle/seat prompts suppressed mid-grasp (pickupBusy)');
  // Drive51 w12 SOURCE GUARDS: staging bound is the pure dlgStagePlan
  // (distance-scaled timeout + stall), not the old fixed 1.2s that
  // stranded a max-range start ~0.47m short of the 1.4m mark; root
  // speed/arrive/stall all come from dialogue.ts constants, and
  // heroGait's clip rate shares DLG_STAGE_SPEED (no root/clip drift).
  ok(mainSrc.includes('const stagePlan = dlgStagePlan(ssep);'),
    'startDlg staging plan from dlgStagePlan');
  ok(mainSrc.includes('stageTimeout: stagePlan?.timeout ?? 0'),
    'dlg carries plan timeout');
  ok(mainSrc.includes('dlg.stageT > dlg.stageTimeout') &&
     mainSrc.includes('dlg.stageStall > DLG_STAGE_STALL') &&
     mainSrc.includes('sd < DLG_STAGE_ARRIVE'),
    'applyTalkLife ends on arrive/timeout/stall');
  ok(mainSrc.includes('const step = Math.min(sd, dt * DLG_STAGE_SPEED);'),
    'staging root speed is DLG_STAGE_SPEED');
  ok(!mainSrc.includes('dlg.stageT > 1.2'),
    'old fixed 1.2s staging timeout gone');
  const gaitSrc = readFileSync(join(here, 'world/heroGait.ts'), 'utf8');
  ok(gaitSrc.includes('dlgStage ? DLG_STAGE_SPEED : rateSpeed'),
    'heroGait clip rate shares DLG_STAGE_SPEED');
}
// Drive52 w09 SOURCE GUARDS: stance-gate stall bound. Unsatisfiable
// stance (Dakghar wall / parked gaadi over stance) held align/regrip
// forever, input locked. Watch is pure in pickup.ts; main must feed
// it only the gate-held states, abort pickup gracefully, and re-arm
// carry on put-down (never abort()'s put-back, whose 'released'
// would pay completeDelivery through the obstruction).
{
  ok(mainSrc.includes('const pickupStall = new StanceStallWatch();'),
    'stance stall watch instantiated');
  ok(mainSrc.includes("prevSt === 'align' || (prevSt === 'regrip' && !pickupScored)")
      && mainSrc.includes('pickupStall.update(dt, gateDist, gateDy, gateOpen)'),
    'stall watch fed only gate-held align/regrip');
  const stallAt = mainSrc.indexOf('pickupStall.update(dt, gateDist, gateDy, gateOpen)');
  const stallBlk = mainSrc.slice(stallAt, stallAt + 700);
  ok(stallBlk.includes("if (pickupMode === 'putdown')")
      && stallBlk.includes('resetPickup();')
      && stallBlk.includes('pickupFsm.abort();'),
    'stall abort: putdown re-arms carry, pickup withdraws');
  ok(mainSrc.includes('pickupStall.reset(); // Drive52 w09: fresh grasp'),
    'stall clock reset per grasp (seedStepIn)');
}
// Drive53 w02 SOURCE GUARDS: grasp teleport/yaw snap after a
// near-Dakghar delivery — beginPickup must capture the delivered
// parcel as the left-behind spare before overwriting rest/scale
// and reset the grasped parcel to the step rest yaw; the spare
// mesh must render waiting/left-behind and despawn >7m.
{
  const bpAt = mainSrc.indexOf('function beginPickup() {');
  const bp = mainSrc.slice(bpAt, bpAt + 700);
  ok(bpAt > 0 && bp.includes('spareParcel = spareParcelOnPickup(pickupRestHome, pickupRest,')
      && bp.indexOf('spareParcelOnPickup') < bp.indexOf('pickupScale = kindScale()')
      && bp.includes('pickupVisualYaw = Math.PI;')
      // Drive55 w05: existing spare passed through so a re-press
      // after an aborted grasp cannot erase the left-behind parcel.
      && bp.includes('pickupScale, spareParcel)'),
    'beginPickup spare-captures delivered parcel, resets visual yaw');
  ok(mainSrc.includes('const spareParcelMesh = parcelMesh.clone();')
      && mainSrc.includes('waitingParcelVisible(carrying, pickupMode,')
      // Drive56 w06: despawn/re-home gated on rear hemisphere or
      // >14m (parcelDespawnOk), never distance-only in view.
      && mainSrc.includes('parcelDespawnOk(spareParcel.pos[0] - v.x,')
      && mainSrc.includes('parcelDespawnOk(pickupRest[0] - v.x,'),
    'spare mesh waiting/left-behind render + gated despawn wired');
}
// Drive51 w19 SOURCE GUARD: comment-eaten code. A trailing comment
// once swallowed the touch Q/V branches in main.ts onAction (touch
// shove/gaadi dead; keyboard Q still worked, so it hid), the same
// class as the animals eye-arg and birds snap-statement losses.
// Full-line comments may quote code (usage docs); a comment after
// code on the same line may not contain a statement or a swallowed
// argument expression.
{
  const touchAt = mainSrc.indexOf('onAction: code =>');
  const touch = mainSrc.slice(touchAt, mainSrc.indexOf('});', touchAt));
  ok(touchAt > 0 && touch.includes(
    "else if (code === 'KeyQ') tryShove(); else if (code === 'KeyV') cycleVehicle();"),
    'touch Q shove / V gaadi branches are code, not comment');
  const slash2 = '/' + '/';
  const eaten: string[] = [];
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) { walk(p); continue; }
      if (!name.endsWith('.ts')) continue;
      readFileSync(p, 'utf8').split('\n').forEach((line: string, i: number) => {
        const at = line.indexOf(slash2);
        if (at < 0) return;
        const before = line.slice(0, at);
        if (!before.trim() || before.trim().startsWith('*')) return;
        const com = line.slice(at + 2)
          .replace(/`[^`]*`/g, '').replace(/'[^']*'/g, '');
        const stmt = /\belse\s+(?:if\s*\(|\{)/.test(com)
          || /\b[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*\([^)]*\)\s*;/.test(com)
          || /\b[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)+\s*(?:\+=|-=|\*=|\/=|=(?![=>]))[^;]*;/.test(com);
        const arg = /[,(]\s*$/.test(before)
          && (/\b[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)+\s*\*/.test(com)
            || /\*\s*[A-Za-z_$][\w$]*\.[A-Za-z_$]/.test(com));
        if (stmt || arg) eaten.push(p.slice(here.length) + ':' + (i + 1));
      });
    }
  };
  walk(here);
  ok(eaten.length === 0,
    'no trailing comment eats code/args in src: ' + eaten.join(', '));
}
// Drive53 w10 SOURCE GUARD: parcel load gate ownership. The graded
// setLoadKg sync in the substep loop owns the loaded boolean (any
// parcel counts for feather-hold); a per-frame heavy-only write in
// frame() cleared it again after the first frame for normal and
// fragile parcels, because the sync only fires on a kg change.
{
  ok(!/^\s*v\.loaded\s*=/m.test(mainSrc),
    'frame does not overwrite the setLoadKg loaded gate');
  ok(mainSrc.includes('if (kg !== v.loadKg) { v.setLoadKg(kg);'),
    'parcel kg sync still drives setLoadKg');
}
// Drive54 w04 SOURCE GUARD: seated light-class canal line.
// lightCanalStuckLine (Drive51) was unit-tested but never imported
// by main.ts, so cycle/scooter/auto drivers drowned at canal
// centre got no persistent exit+push lesson while heavy classes
// did — ford/stuck/push differentiation existed in tests only.
{
  ok(mainSrc.includes('lightCanalStuckLine } from')
      && mainSrc.includes('lightCanalStuckLine({ driving: canalCtx.driving'),
    'main imports and calls lightCanalStuckLine for seated light classes');
  ok(mainSrc.includes("stallMachine.state === 'stalled'")
      && mainSrc.includes('exitLabel: exitLbl()'),
    'light canal line fed live stall state + current exit binding');
  ok(mainSrc.includes('canalLine ?? lightCanalLine ??'),
    'light canal line reaches the prompt stack (heavy/light exclusive)');
}
// Drive56 w01 SOURCE GUARD: nearest-end tow attach. towAttach
// (Drive32 w79) was unit-tested but never wired: main tied the
// rope to the nose only, so a tractor at the near/rear end of a
// canal-bogged gaadi was refused or pulled through the body.
{
  ok(mainSrc.includes('towAttach, abandonVerdict')
      && mainSrc.includes('const a = towAttach({ x: hx, z: hz }'),
    'main imports and calls towAttach for candidate ranking');
  ok(mainSrc.includes("towEndSign = bestEnd === 'front' ? 1 : -1")
      && mainSrc.includes('pfx * towEndSign *')
      && mainSrc.includes('Math.atan2(ux * towEndSign, uz * towEndSign)'),
    'chosen tow end drives rope point + straightening heading');
}
// Drive61 wE SOURCE GUARD: seedhi ladder wiring. ladders.ts is
// unit-tested pure; these guards keep main.ts/testLoop from
// silently unwiring it (E dispatch both handlers, tap action,
// climb substep, roof support, prompt line, visual placement).
{
  const testLoopSrc = readFileSync(join(here, 'world/testLoop.ts'), 'utf8');
  ok(mainSrc.includes("from './world/ladders'")
      && mainSrc.includes('function tryLadder(): boolean'),
    'main imports ladders + defines tryLadder verb');
  // Drive63 lane02: tap fallthroughs also reach tryLadder, so the
  // count is >2; both E handlers + tap branch must stay wired.
  ok((mainSrc.match(/!tryLadder\(\)/g) ?? []).length >= 2
      && mainSrc.includes("promptAction === 'ladder'"),
    'E dispatch (touch+keyboard) and tap prompt reach tryLadder');
  ok(mainSrc.includes('stepClimb(1 / 60, input)')
      && mainSrc.includes('roofSupportAt(v.x, v.z, footYOf(foot, terrainY))')
      && mainSrc.includes('clampToRoof(roof.ladder, v.x, v.z)'),
    'climb substep + roof support + parapet clamp wired');
  ok(mainSrc.includes('seedhi chadho (chhat pe jao)')
      && mainSrc.includes("ladder: climb.state"),
    'ladder prompt line + __state probe present');
  ok(testLoopSrc.includes('for (const lad of LADDERS)')
      && testLoopSrc.includes("cls: 'nonSolid', material: 'wood',"),
    'testLoop draws every ladder, nonSolid collider');
}

// Drive62 lane12 SOURCE GUARDS (lane03 P0-1/2/3): E verbs + prompts
// height-gated (roof/falling teleport), seat prompt gated on !riding,
// roof save persists footOffset and restores through support snap.
{
  const saveSrc = readFileSync(join(here, 'save.ts'), 'utf8');
  ok(mainSrc.includes('const heightBlocked = () => climb.active || falling || foot.offset > 1.2;'),
    'shared heightBlocked mirrors switch/F foot.offset>1.2 pattern');
  const verb = (name: string, end: string) => {
    const a = mainSrc.indexOf(`function ${name}`); const b = mainSrc.indexOf(end, a);
    return a > 0 && b > a ? mainSrc.slice(a, b) : ''; };
  const seat = verb('trySeat(): boolean {', 'function tryHouse');
  ok(seat.indexOf('heightBlocked()') > seat.indexOf('sit.stand()')
      && seat.indexOf('heightBlocked()') < seat.indexOf('nearestFree'),
    'trySeat: stand exempt, claim height-gated before nearestFree');
  const house = verb('tryHouse(): boolean {', 'let riding');
  ok(house.includes('if (heightBlocked()) return false;')
      && house.indexOf('heightBlocked()') < house.indexOf('houseStepThrough'),
    'tryHouse height-gated before step-through teleport');
  const horse = verb('tryHorse(): boolean {', '// Drive29 W04');
  ok(horse.indexOf('dismountHorse()') < horse.indexOf('heightBlocked()')
      && horse.indexOf('heightBlocked()') < horse.indexOf('.mountHorse('),
    'tryHorse: dismount exempt, mount height-gated');
  const parcel = verb('tryParcel(): boolean {', 'if (carrying) parcelDist');
  ok(parcel.includes('if (heightBlocked()) return false;')
      && parcel.indexOf('heightBlocked()') < parcel.indexOf('beginPickup()'),
    'tryParcel height-gated before pickup');
  const enter = verb('tryEnter() {', 'function tryShove');
  ok(enter.indexOf('heightBlocked()') > enter.indexOf('if (riding)')
      && enter.indexOf('heightBlocked()') < enter.indexOf('enterParked(p)'),
    'tryEnter height-gated (after riding refusal) before enterParked');
  // Prompts mirror verbs: no XZ-only promise from a roof; seat line
  // must not promise E while riding (E dismounts).
  const nearSeatAt = mainSrc.indexOf('const nearSeat =');
  const nearSeat = mainSrc.slice(nearSeatAt, nearSeatAt + 320);
  ok(nearSeat.includes('onFoot && !riding') && nearSeat.includes('!heightBlocked()'),
    'nearSeat gated on !riding + !heightBlocked');
  for (const [label, frag] of [
    ['nearHorse', 'const nearHorse ='], ['houseSt', 'const houseSt ='],
    ['parcelNear', 'const parcelNear =']] as const) {
    const a = mainSrc.indexOf(frag);
    ok(a > 0 && mainSrc.slice(a, a + 320).includes('!heightBlocked()'),
      `${label} prompt height-gated`);
  }
  // Drive126: house doors are per-floor (baseY vs feet), not a
  // blanket heightBlocked return. Vehicle doors stay ground-only.
  const doorFn = mainSrc.slice(mainSrc.indexOf('function doorCandidates()'),
    mainSrc.indexOf('function doorCandidates()') + 2200);
  ok(doorFn.includes('Math.abs(door.baseY - footYNow) > 1.2')
      && doorFn.includes('if (heightBlocked()) return out; // vehicle doors: ground only'),
    'doorCandidates (B/tap prompt) height-gated per floor, vehicles ground-only');
  // Roof save/restore: height written with XZ, parsed clamped,
  // applied via snapHeroFoot (roof XZ -> roof support; climb XZ ->
  // ground) before the first-frame support snap.
  ok(mainSrc.includes('footOffset: onFoot && !riding ? Math.max(0, Math.min(9, foot.offset)) : 0'),
    'saveNow persists clamped footOffset (0 seated/driving/riding)');
  ok(saveSrc.includes('footOffset?: number;'),
    'SavePayload footOffset optional (legacy saves load as ground)');
  ok(mainSrc.includes("typeof sv.footOffset === 'number'")
      && mainSrc.includes('Math.max(0, Math.min(9, sv.footOffset))'),
    'restore parses footOffset as clamped number only');
  ok(mainSrc.includes('if (savedFootOffset > 1.2) { foot.offset = savedFootOffset; snapHeroFoot(); }'),
    'restore applies saved height through support snap');
}
// Drive63 lane01 (lane03 P1-5/6): V/C camera is driving-only
// (KeyV/KeyC handlers gate !onFoot; C on foot is crouch), so the
// foot hint must not teach it and both driving hints must. B/C are
// reserved in settings, so door prompt teaches plain B (Tap coarse).
{
  const footHint = mainSrc.slice(mainSrc.indexOf(": onFoot ? `${bindingLabel(settings,'forward')}"),
    mainSrc.indexOf(": v.id === 'cycle' ? `${bindingLabel(settings,'forward')} dabaa"));
  ok(footHint.includes('C jhuko') && !footHint.includes('Ctrl') && footHint.includes('B darwaza')
      && !footHint.includes('V/C camera'),
    'foot hint: C=crouch (never Ctrl: Ctrl+W closes tab), B=door, no dead V/C camera');
  ok((mainSrc.match(/V\/C camera/g) ?? []).length === 2,
    'V/C camera taught exactly in cycle + vehicle driving hints');
  ok(mainSrc.includes("doorPrompt(doorPick, COARSE ? 'Tap' : 'B')"),
    'door prompt label Tap/B only (KeyB reserved, never remapped away)');
  // Drive67 lane12: no Ctrl anywhere in input/teaching (Ctrl+W
  // closes the tab); camera rides live heroCrouch/heroLift, not
  // the never-stepped jump.crouchW; touch lift cuts the jump.
  ok(!mainSrc.includes('ControlLeft') && !mainSrc.includes('ControlRight')
      && !mainSrc.includes('Ctrl/C'),
    'no Ctrl crouch binding or teaching anywhere in main');
  ok(mainSrc.includes('footOff + heroLift - camCrouchDrop')
      && mainSrc.includes('stepCamCrouchDrop(camCrouchState'), // Drive91 phase API
    'chase target: jump lift raises, crouch drop lowers (live state)');
  ok(mainSrc.includes("onRelease: code => { if (code === 'Space') releaseJump(heroJump); }")
      && mainSrc.includes('◉ koodo · 🚪 darwaza · C jhuko'),
    'touch Space lift = short hop; touch foot hint teaches koodo+jhuko');
}

// Drive64 lane12: burnout end-to-end wiring lock (input -> sim
// -> FX had no glue guard): W+S canonical codes map to
// throttle+burnout (cycle excluded), readout.burnout feeds
// smoke/screech/wheel-spin, stamp is rate-gated.
{
  const gtaSrc = readFileSync(join(here, 'ui/gtaControls.ts'), 'utf8');
  ok(gtaSrc.includes("keys.has('KeyW') || keys.has('ArrowUp')")
      && gtaSrc.includes("keys.has('KeyS') || keys.has('ArrowDown')")
      && gtaSrc.includes("burnout ? { burnout: true }")
      && gtaSrc.includes("vehicleId !== 'cycle'")
      && mainSrc.includes('driveInputFromKeys(keys, lastSteerKey, onFoot, v.id)'),
    'W+S (canonical, remap-safe) -> burnout input, cycle excluded'); // Drive79 laneO law moved to gtaControls.ts
  ok(mainSrc.includes('const burnNow = (readout.burnout ?? 0) > .05')
      && mainSrc.includes('burnout: burnNow')
      && mainSrc.includes('(readout.wheelSpin ?? 0)')
      && mainSrc.includes('burnout: readout.burnout ?? 0'),
    'readout.burnout/wheelSpin feed marks, smoke, spin, scratch');
  ok(mainSrc.includes('burnoutStampDue(moved, simT - skidStampT[i])'),
    'burnout stamp rate-gated in emitSkid (lane12)');
}

// Drive64 lane15: remaining dead teaching. Remappable actions
// (forward/back/left/right/strongBrake/handbrake) must be taught
// by bindingLabel/glyph, never hard W/S/Shift/Space/A/D; riding/
// seated/climb (onFoot=true) must not inherit the foot hint.
{
  for (const dead of ['W = dulki', 'Shift+W', 'Space = baad',
      'W dulki/canter', 'Space kood', 'W chadho, S utro',
      'Space koodo'])
    ok(!mainSrc.includes(dead), `no hard-key teaching: ${dead}`);
  ok(mainSrc.includes("bindingLabel(settings,'handbrake')} koodo"),
    'foot jump taught as handbrake binding (Space default, remappable)');
  ok(mainSrc.includes("riding ? '▲ dulki") && mainSrc.includes('sit.seat ?')
      && mainSrc.includes('climb.active ?'),
    'riding/seated/climb have own coarse+keyboard hints');
  ok(mainSrc.includes('!riding && nearNpc')
      && mainSrc.includes("if (riding) { say('Ghode pe baithe baat nahi"),
    'talk line + T verb gated while riding');
  ok(mainSrc.includes('!onFoot || riding || sit.seat || Math.abs(v.speed) >= 2.2'),
    'tryParcel gated mounted/seated (E dismounts/stands first)');
  ok(mainSrc.includes('!sit.seat && !climb.active) { // C toggles crouch'),
    'C crouch toggle gated seated/climbing (no latch, no false say)');
  ok(mainSrc.includes('🚪 dabao') && mainSrc.includes('Baithe ho — pehle utho'),
    'door refusal teaches 🚪 coarse / stand-first seated');
}

// Drive70 lane15: impact material + pan wiring guards (crash was
// material-blind, pan dead — no caller passed it).
{
  ok(mainSrc.includes("'masonry'); // lane15 wall")
      && mainSrc.includes("'masonry'); // lane15 gritty"),
    'lane15 wall crash/scrape use masonry voice');
  ok((mainSrc.match(/'body'\)/g) ?? []).length >= 5
      && mainSrc.includes("'wood'); // lane15 fence"),
    'lane15 person/animal/herd/landing body, fence wood');
  ok(mainSrc.includes('lane15 body thud + pan'),
    'lane15 distant body crash pans by heading side');
}
// Drive71 lane03 residual (adapted to HEAD 4c17247 text): saddle
// sync sites + post-step rendered-saddle correction.
{
  ok((mainSrc.match(/ridePose\.landFrac, ridePose\.bodyBob\)/g) ?? []).length === 2,
    'Drive71 both riderBob sites pass saddle bodyBob');
  ok(mainSrc.includes('bodyBob: rp.bodyBob')
      && mainSrc.includes('gy + ridePose.y + y + ridePose.bodyBob'),
    'Drive71 ridePose carries bodyBob, IK targets tack-fixed');
  ok(mainSrc.includes('animals.rideBodyBobNow(riding)')
      && mainSrc.includes('hero.group.position.y += dy'),
    'Drive71 post-step rendered-saddle correction wired');
}
// Drive71 lane16: quest/NPC wiring guards (Amro home-return +
// carrier talked persistence; behaviour in npcGait.test).
{
  ok(mainSrc.includes('homeDist > homeReturnThreshold(n.name)'),
    'lane16 home-return uses per-person threshold (Amro not stranded)');
  ok(mainSrc.includes('npcs.slice(0, 6 + carriers.length).map(n => n.talked)'),
    'lane16 talked save covers cast + grass carriers');
}
console.log(`main-glue.test: ${n} checks ok`);
