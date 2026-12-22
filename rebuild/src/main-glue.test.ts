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
  ok(mainSrc.includes("audio.setSkid(onFoot || (suspPose as any).airborne ? 0 : screechRaw, dt,"),
    'screech routes raw slip to setSkid, zeroed on foot/airborne');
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
  ok(mainSrc.includes('if (onFoot && !dlg && !pickupBusy()) { // Drive25')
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
console.log(`main-glue.test: ${n} checks ok`);
