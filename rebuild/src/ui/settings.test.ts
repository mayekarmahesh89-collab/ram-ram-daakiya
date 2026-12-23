// Drive29 w10: unified settings schema — migration fixtures for all
// three Drive28 shapes + remap/canonical/palette/motion.
// Run: node --experimental-strip-types src/ui/settings.test.ts
import { normalizeSettings, defaultSettings, remapKey, canonicalCode,
  isBindable, subtitleStyle, effectiveHudScale, objectivePalette,
  motionProfile } from './settings.ts';
let n = 0; const ok = (c: boolean, m: string) => { n++;
  if (!c) throw new Error('FAIL ' + m); };
// defaults = Drive28 behaviour
const d = defaultSettings();
ok(d.version === 1 && !d.northUp && d.audio.master === 1 && d.audio.music === .7
  && d.audio.sfx === 1 && !d.audio.muted && d.keys.forward === 'KeyW'
  && d.cameraSensitivity === 1 && !d.reducedMotion, 'defaults');
// B59-only shape {northUp}
let s = normalizeSettings({ northUp: true });
ok(s.northUp && s.audio.master === 1 && s.keys.talk === 'KeyT', 'B59 northUp migrates');
// B58-only shape {audio{...}} — the old sanitizer DROPPED this
s = normalizeSettings({ audio: { master: .4, music: .2, sfx: .9, muted: true } });
ok(s.audio.master === .4 && s.audio.muted && !s.northUp, 'B58 audio survives');
// B60 flat shape {version,keys,muted,volume,...}
s = normalizeSettings({ version: 1, keys: { forward: 'KeyI' },
  cameraSensitivity: 9, subtitleScale: 1.5, hudScale: .5,
  reducedMotion: true, colourblindSafe: true, muted: true, volume: .3 });
ok(s.keys.forward === 'KeyI' && s.cameraSensitivity === 2.5
  && s.subtitleScale === 1.5 && s.hudScale === .8 && s.reducedMotion
  && s.colourblindSafe && s.audio.muted && s.audio.master === .3
  && !('muted' in s) && !('volume' in s), 'B60 flat maps into audio, no duplicates');
// both present: shipped B58 audio block wins over flat
s = normalizeSettings({ audio: { master: .8, muted: false }, volume: .1, muted: true });
ok(s.audio.master === .8 && !s.audio.muted, 'audio block wins over flat');
// merged shape round-trip + unknown sibling preserved (I9)
const merged = normalizeSettings({ ...d, northUp: true, futureFlag: { x: 1 } });
const rt = normalizeSettings(JSON.parse(JSON.stringify(merged)));
ok(rt.northUp && (rt as any).futureFlag.x === 1
  && JSON.stringify(rt.keys) === JSON.stringify(d.keys), 'round-trip + sibling kept');
// junk / old save
ok(normalizeSettings(undefined).audio.sfx === 1, 'no block -> defaults');
ok(normalizeSettings('junk').keys.forward === 'KeyW', 'junk -> defaults');
ok(normalizeSettings({ keys: { forward: 'KeyA', left: 'KeyA' } }).keys.left !== 'KeyA',
  'duplicate binding resolved');
ok(normalizeSettings({}, true).reducedMotion, 'OS reduced-motion default');
ok(!normalizeSettings({ reducedMotion: false }, true).reducedMotion,
  'explicit false beats OS default');
// remap swap + reserved refusal (J diary, R tow now reserved too)
const r = remapKey(d, 'forward', 'KeyS')!;
ok(r.swappedWith === 'back' && r.settings.keys.forward === 'KeyS'
  && r.settings.keys.back === 'KeyW', 'swap on conflict');
ok(remapKey(d, 'forward', 'KeyJ') === null && remapKey(d, 'forward', 'Digit3') === null
  && !isBindable('Escape') && isBindable('KeyP'), 'reserved refused');
// Drive63 lane01 (lane03 P1-6): B darwaza / C jhuko+camera-back are
// fixed verbs — binding any action onto them used to kill them silently.
ok(!isBindable('KeyB') && !isBindable('KeyC')
  && remapKey(d, 'forward', 'KeyB') === null
  && remapKey(d, 'horn', 'KeyC') === null, 'B/C reserved refused');
const legacyBC = normalizeSettings({ keys: { forward: 'KeyB', horn: 'KeyC' } });
ok(legacyBC.keys.forward === 'KeyW' && legacyBC.keys.horn === 'KeyH'
  && canonicalCode(legacyBC, 'KeyB') === 'KeyB'
  && canonicalCode(legacyBC, 'KeyC') === 'KeyC',
  'legacy B/C bindings stripped to defaults, B/C pass through');
// canonical: bound, dead default, ShiftRight alias lifecycle, passthrough
const remapped = remapKey(d, 'forward', 'KeyI')!.settings;
ok(canonicalCode(remapped, 'KeyI') === 'KeyW', 'bound -> canonical');
ok(canonicalCode(remapped, 'KeyW') === null, 'moved-away W dead');
ok(canonicalCode(d, 'ShiftRight') === 'ShiftLeft', 'both Shifts default');
const noShift = remapKey(d, 'strongBrake', 'KeyP')!.settings; // Drive63: KeyB reserved now
ok(canonicalCode(noShift, 'ShiftRight') === null
  && canonicalCode(noShift, 'ShiftLeft') === null
  && canonicalCode(noShift, 'KeyP') === 'ShiftLeft', 'Shift alias dies with binding');
ok(canonicalCode(d, 'Digit3') === 'Digit3' && canonicalCode(d, 'ArrowUp') === 'ArrowUp',
  'reserved/arrows pass through');
// metrics / palette / motion
ok(subtitleStyle(1.5).textPx === 24 && subtitleStyle(1).textPx === 16, 'subtitle px');
ok(subtitleStyle(.8).namePx >= 15 && subtitleStyle(1).namePx >= 15, 'nameplate floor 15px'); // Drive33
ok(effectiveHudScale(1.5, 390) < 1.5 && effectiveHudScale(1.5, 1600) === 1.5, 'hud cap');
ok(objectivePalette(false).dakghar === '#b3372a'
  && objectivePalette(true).dakghar === '#005A32' // w82 C1b dark green
  && objectivePalette(true).carrying === '#B25F00' // w82 darkened amber
  && objectivePalette(false).outline === '#241a08' // w82 C2 dot outline
  && objectivePalette(true).target !== objectivePalette(true).carrying, 'palette');
ok(motionProfile(true).trauma === 0 && motionProfile(true).fovKick === 0
  && motionProfile(false).fogRate === 1.6, 'motion profile');
console.log(`settings.test: PASS (${n} checks)`);
