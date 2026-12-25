// Drive79 laneO simulated-keys test. Run:
// node --experimental-strip-types gtaControls.test.ts
import { driveInputFromKeys, gameKeyClaim } from './gtaControls.ts';
let n = 0; const ok = (c: boolean, m: string) => { n++;
  if (!c) throw new Error('FAIL ' + m); };

// Simulated keyboard: press/release in real orders, read each frame.
class Keys {
  held = new Set<string>(); lastSteer = '';
  down(c: string) { this.held.add(c);
    if (['KeyA','ArrowLeft','KeyD','ArrowRight'].includes(c)) this.lastSteer = c; }
  up(c: string) { this.held.delete(c); }
  input(onFoot = false, id = 'pickup') {
    return driveInputFromKeys(this.held, this.lastSteer, onFoot, id); }
}

// 1. THE reported combo, every press order: W+A+Space = drift left.
for (const order of [['KeyW','KeyA','Space'], ['Space','KeyW','KeyA'],
                     ['KeyA','Space','KeyW'], ['KeyW','Space','KeyA']]) {
  const k = new Keys(); order.forEach(c => k.down(c));
  const i = k.input();
  ok(i.throttle === 1 && i.steer === 1 && i.handbrake && !i.brake,
    'W+A+Space drift left, order ' + order.join('+'));
}
// W+D+Space = drift right; arrows identical.
{ const k = new Keys(); ['KeyW','KeyD','Space'].forEach(c => k.down(c));
  const i = k.input();
  ok(i.throttle === 1 && i.steer === -1 && i.handbrake, 'W+D+Space drift right'); }
{ const k = new Keys(); ['ArrowUp','ArrowLeft','Space'].forEach(c => k.down(c));
  const i = k.input();
  ok(i.throttle === 1 && i.steer === 1 && i.handbrake, 'Up+Left+Space drift'); }

// 2. Release catch (GTA): drift left, release Space, counter-steer D,
//    keep W -> handbrake off, power on, steer right. Then straighten.
{ const k = new Keys(); ['KeyW','KeyA','Space'].forEach(c => k.down(c));
  ok(k.input().handbrake, 'catch: drifting');
  k.up('Space'); k.up('KeyA'); k.down('KeyD');
  let i = k.input();
  ok(!i.handbrake && i.throttle === 1 && i.steer === -1, 'catch: counter-steer under power');
  k.up('KeyD'); i = k.input();
  ok(!i.handbrake && i.throttle === 1 && i.steer === 0, 'catch: straighten, grip back'); }

// 3. Donut hold: all three stay held across frames, nothing drops.
{ const k = new Keys(); ['KeyW','KeyA','Space'].forEach(c => k.down(c));
  for (let f = 0; f < 180; f++) { const i = k.input();
    ok(i.handbrake && i.throttle === 1 && i.steer === 1, 'donut frame ' + f); } }

// 4. Handbrake never suppressed: +Shift, +S (burnout), steer swap A->D
//    while Space+W held (drift direction flip, GTA flick).
{ const k = new Keys(); ['KeyW','KeyA','Space','ShiftLeft'].forEach(c => k.down(c));
  let i = k.input();
  ok(i.handbrake && i.brake && i.steer === 1, 'Space+Shift+A all live'); }
{ const k = new Keys(); ['KeyW','KeyS','KeyA','Space'].forEach(c => k.down(c));
  const i = k.input();
  ok(i.burnout === true && i.handbrake && i.steer === 1, 'burnout+Space+A donut'); }
{ const k = new Keys(); ['KeyW','KeyA','Space'].forEach(c => k.down(c));
  k.down('KeyD'); // A+D: last-key-wins -> right, handbrake stays
  let i = k.input();
  ok(i.steer === -1 && i.handbrake && i.throttle === 1, 'A+D last wins, Space held');
  k.up('KeyA'); i = k.input();
  ok(i.steer === -1 && i.handbrake, 'release A, D+W+Space drift right'); }

// 5. GTA basics unchanged: S brake/reverse, W+S burnout, cycle no
//    burnout, Space alone = handbrake only, nothing held = coast.
{ const k = new Keys(); k.down('KeyS');
  ok(k.input().throttle === -1 && !k.input().handbrake, 'S brake/reverse'); }
{ const k = new Keys(); ['KeyW','KeyS'].forEach(c => k.down(c));
  ok(k.input().burnout === true && k.input().throttle === 1, 'W+S burnout');
  ok(k.input(false, 'cycle').throttle === -1, 'cycle W+S = brake, no burnout'); }
{ const k = new Keys(); k.down('Space');
  const i = k.input();
  ok(i.handbrake && i.throttle === 0 && i.steer === 0, 'Space alone rear brake'); }
{ const k = new Keys(); const i = k.input();
  ok(i.throttle === 0 && i.steer === 0 && !i.brake && !i.handbrake, 'coast'); }

// 6. THE BUG: lingering mouse-click focus on a button/summary.
//    Old w23 guard: Space/arrows in a control -> return (dead), while
//    W/A drove. New claim: game owns Space/arrows unless Tab focus
//    (:focus-visible) or text entry; Enter stays with the control.
ok(gameKeyClaim('Space', true, false, false) === 'game',
  'mouse-focused button: Space = handbrake (was dead)');
ok(gameKeyClaim('ArrowLeft', true, false, false) === 'game',
  'mouse-focused button: arrows steer (were dead)');
ok(gameKeyClaim('Space', true, false, true) === 'control',
  'Tab-focused control keeps Space (a11y)');
ok(gameKeyClaim('Space', true, true, false) === 'control',
  'text field/slider keeps Space');
ok(gameKeyClaim('Enter', true, false, false) === 'control',
  'Enter activates focused control');
ok(gameKeyClaim('Space', false, false, false) === 'game', 'no control: Space game');
ok(gameKeyClaim('KeyW', true, false, false) === 'game', 'W always game');

console.log('gtaControls PASS ' + n + ' checks');
