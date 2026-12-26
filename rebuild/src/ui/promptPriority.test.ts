// Drive63 lane02 (lane03 P0-2): prompt stack = prompt tap = E
// order, plus touch T/C/camera parity guards.
// Run: node --experimental-strip-types src/ui/promptPriority.test.ts
import { promptOrder, type PromptCandidates } from './promptPriority.ts';
import { TOUCH_CONTEXT_VISIBLE, TOUCH_CONTEXT_LABELS } from './touch.ts';
let n = 0; const ok = (c: boolean, m: string) => { n++;
  if (!c) throw new Error('FAIL ' + m); };
const none: PromptCandidates = { parcel: false, horse: false,
  house: false, talk: false, sit: false, ladder: false,
  door: false, enter: false, exit: false, drop: false };
const ord = (c: Partial<PromptCandidates>) =>
  promptOrder({ ...none, ...c }).join('>');
// E dispatch order is the canonical order (talk=T, door=B slotted).
ok(ord({ parcel: true, horse: true, house: true, talk: true,
    sit: true, ladder: true, door: true, enter: true })
  === 'parcel>horse>house>talk>sit>ladder>door>enter',
  'full stack = E order with talk/door slotted');
// The P0-2 cases: a legal gaadi no longer steals the tap from the
// displayed horse/house/talk/seat/ladder/door line above it.
ok(ord({ parcel: true, drop: true }) === 'parcel>drop',
  'Drive239 I2 drop sorts last below parcel');
ok(ord({ drop: true }) === 'drop', 'Drive239 I2 drop alone is tap target');
ok(ord({ horse: true, enter: true }) === 'horse>enter',
  'horse line top, tap mounts (was tap=enter)');
ok(ord({ house: true, enter: true }) === 'house>enter',
  'house line top, tap steps through (was tap=enter)');
ok(ord({ talk: true, enter: true }) === 'talk>enter',
  'talk line top, tap talks (was tap=enter, no touch T)');
ok(ord({ sit: true, enter: true }) === 'sit>enter',
  'seat line top, tap sits (was tap=enter)');
ok(ord({ ladder: true, enter: true }) === 'ladder>enter',
  'ladder line top, tap climbs (was tap=enter)');
ok(ord({ door: true, enter: true }) === 'door>enter',
  'door line top, tap toggles door (was tap=enter)');
ok(ord({ parcel: true, horse: true, enter: true })
  === 'parcel>horse>enter', 'parcel still first');
// Closer-gaadi guards: yielded verb demotes below enter, verbs
// between keep their E-fallthrough slots.
ok(ord({ horse: true, enter: true, enterBeatsHorse: true })
  === 'enter>horse', 'closer gaadi: enter top, horse demoted');
ok(ord({ horse: true, house: true, enter: true,
    enterBeatsHorse: true }) === 'house>enter>horse',
  'horse yields, house still reached before enter (E parity)');
ok(ord({ sit: true, ladder: true, enter: true,
    enterBeatsSit: true }) === 'ladder>enter>sit',
  'seat yields, ladder still reached before enter (E parity)');
ok(ord({ horse: true, sit: true, enter: true,
    enterBeatsHorse: true, enterBeatsSit: true })
  === 'enter>horse>sit', 'both yield, horse before sit');
ok(ord({ horse: true, sit: true, enter: true,
    enterBeatsSit: true }) === 'horse>enter>sit',
  'only seat yields, horse keeps top');
ok(ord({ horse: true, enterBeatsHorse: true }) === 'horse',
  'no gaadi, beats flag inert');
ok(ord({}) === '' && ord({ exit: true }) === 'exit',
  'empty / exit-only');
// Touch parity: T verb + crouch/camera buttons exist per context.
ok(TOUCH_CONTEXT_VISIBLE.foot.includes('KeyT')
  && TOUCH_CONTEXT_VISIBLE.foot.includes('KeyC')
  && !TOUCH_CONTEXT_VISIBLE.cycle.includes('KeyT')
  && !TOUCH_CONTEXT_VISIBLE.vehicle.includes('KeyT'),
  'touch T baat on foot only');
ok(TOUCH_CONTEXT_VISIBLE.cycle.includes('KeyC')
  && TOUCH_CONTEXT_VISIBLE.cycle.includes('TouchCam')
  && TOUCH_CONTEXT_VISIBLE.vehicle.includes('KeyC')
  && TOUCH_CONTEXT_VISIBLE.vehicle.includes('TouchCam')
  && !TOUCH_CONTEXT_VISIBLE.foot.includes('TouchCam'),
  'touch camera pair driving only (foot C is crouch)');
ok(TOUCH_CONTEXT_LABELS.foot.KeyC.sub === 'jhuko'
  && TOUCH_CONTEXT_LABELS.vehicle.KeyC.sub === 'cam◀'
  && TOUCH_CONTEXT_LABELS.cycle.KeyC.sub === 'cam◀',
  'C button relabels jhuko / cam-prev per context');
// Source guards: main.ts wiring (stack and tap share promptOrder,
// keyboard+touch share tryTalk/pressC/cycleCam).
// @ts-ignore node builtin in test
const { readFileSync } = await import('node:fs');
const mainSrc = readFileSync(new URL('../main.ts', import.meta.url), 'utf8');
const touchSrc = readFileSync(new URL('./touch.ts', import.meta.url), 'utf8');
ok(mainSrc.includes('const orderedActions = promptOrder({')
  && mainSrc.includes('...orderedActions.map(a => actionLines[a])')
  && mainSrc.includes(': orderedActions[0] ?? null;'),
  'stack order and tap target both come from promptOrder');
ok(mainSrc.includes('enterDist < nearHorse.dist - .4')
  && mainSrc.includes('enterDist < Math.hypot(nearSeat.x - v.x, nearSeat.z - v.z) - .4'),
  'closer-gaadi demotion mirrors tryHorse/trySeat .4m guards');
ok((mainSrc.match(/tryTalk\(\)/g) ?? []).length === 3
  && mainSrc.includes("code === 'KeyT') tryTalk()")
  && mainSrc.includes("if (code === 'KeyT') { tryTalk(); return; }"),
  'keyboard T and touch T share tryTalk');
ok(mainSrc.includes("code === 'KeyT') advanceDlg()")
  && touchSrc.includes("code: 'KeyT'"),
  'touch T advances dialogue and button exists');
ok((mainSrc.match(/pressC\(\)/g) ?? []).length === 3
  && mainSrc.includes("code === 'TouchCam') cycleCam(1)")
  && mainSrc.includes("if (code === 'KeyV') cycleCam(1)"),
  'keyboard/touch C and camera share pressC/cycleCam');
ok(mainSrc.includes('💬 baat') && mainSrc.includes('C jhuko')
  && (mainSrc.match(/📷 camera/g) ?? []).length === 2,
  'coarse hints teach baat/jhuko/camera buttons');
// Drive64 lane15: no dead touch buttons / taught-but-absent presses.
ok(!Object.values(TOUCH_CONTEXT_VISIBLE).flat().includes('Escape')
  && !touchSrc.includes("code: 'Escape'"),
  'touch Escape gone (dead outside dlg, hidden inside it)');
ok(['foot','cycle','vehicle'].every(c =>
    TOUCH_CONTEXT_VISIBLE[c as keyof typeof TOUCH_CONTEXT_VISIBLE].includes('KeyR')),
  'touch rassi in every context (recovery prompt teaches kholo anywhere)');
ok(TOUCH_CONTEXT_LABELS.foot.KeyH.sub === 'hat'
  && TOUCH_CONTEXT_LABELS.cycle.KeyH.sub === 'ghanti'
  && TOUCH_CONTEXT_LABELS.vehicle.KeyH.sub === 'horn',
  'H button relabels hat/ghanti/horn per context');
ok(mainSrc.includes("code === 'Space' && riding) jumpQueued = true"),
  'touch Space queues horse jump (was gated !riding)');
console.log(`promptPriority.test: ${n} checks ok`);
