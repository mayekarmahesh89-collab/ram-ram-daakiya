// Drive37 A05 headless trace: node --experimental-strip-types animalLife.test.ts
declare const process: { exit(code: number): never };
import { AnimalLife, relativeBearing, type LifeSpecies,
  type LifeInput } from './animalLife.ts';
let fails = 0;
const ok = (n: string, c: boolean, x = '') => {
  console.log(`${c ? 'PASS' : 'FAIL'} ${n} ${x}`); if (!c) fails++; };
const DT = 1 / 60;
const run = (a: AnimalLife, secs: number, inp: LifeInput,
  fn?: (t: number) => void) => {
  for (let t = 0; t < secs; t += DT) { a.step(DT, inp); fn?.(t); } };

// Bearing helper: yaw 0 forward +z, local +x is world +x.
ok('bearing ahead=0, +x side=+90deg, behind=180deg',
  Math.abs(relativeBearing(0, 0, 5)) < 1e-9 &&
  Math.abs(relativeBearing(0, 5, 0) - Math.PI / 2) < 1e-9 &&
  Math.abs(Math.abs(relativeBearing(0, 0, -5)) - Math.PI) < 1e-9);
// Facing +x world (yaw=pi/2): a point further +x is dead ahead.
ok('bearing rotates with body yaw',
  Math.abs(relativeBearing(Math.PI / 2, 5, 0)) < 1e-9 &&
  Math.abs(relativeBearing(Math.PI / 2, 0, 5) + Math.PI / 2) < 1e-9);

// Idle life: every species breathes at a plausible rest rate, flicks
// ears, moves head and tail within any 60 s window (no statues).
const REST: Record<LifeSpecies, [number, number]> = {
  buffalo: [10, 20], cow: [12, 22], horse: [8, 18], goat: [16, 30],
  dog: [16, 36] };
for (const sp of Object.keys(REST) as LifeSpecies[]) {
  const a = new AnimalLife(sp, 42);
  let breathPeaks = 0, prev = 0, rising = false, flicks = 0, prevEar = 0;
  let yawMin = 9, yawMax = -9, swayVar = 0, swayMean = 0, n = 0;
  let bounded = true;
  run(a, 60, { state: 'idle', speed: 0, graze: 0 }, () => {
    const o = a.pose; n++;
    if (o.breath > prev + 0.002) rising = true;
    else if (rising && o.breath < prev - 0.002) { breathPeaks++; rising = false; }
    prev = o.breath;
    if (o.earL > 0.45 && prevEar <= 0.45) flicks++;
    prevEar = o.earL;
    yawMin = Math.min(yawMin, o.headYaw); yawMax = Math.max(yawMax, o.headYaw);
    swayMean += o.tailSway; swayVar += o.tailSway * o.tailSway;
    bounded &&= [o.headYaw, o.headPitch, o.earL, o.earR, o.tailSway,
      o.tailLift, o.breath].every(v => isFinite(v) && Math.abs(v) <= 1.2);
  });
  swayVar = swayVar / n - (swayMean / n) ** 2;
  ok(`${sp} idle breath rate`, breathPeaks >= REST[sp][0] &&
    breathPeaks <= REST[sp][1], `peaks/min=${breathPeaks}`);
  ok(`${sp} idle ear flicks + head scan + tail alive`,
    flicks >= 3 && yawMax - yawMin > 0.35 && swayVar > 0.004,
    `flicks=${flicks} yawRange=${(yawMax - yawMin).toFixed(2)} swayVar=${swayVar.toFixed(3)}`);
  ok(`${sp} idle pose bounded/finite`, bounded);
}

// Graze: muzzle sweeps, ears relaxed out, tear-tug pitch pulses.
{
  const a = new AnimalLife('buffalo', 7);
  let yawMin = 9, yawMax = -9, earSum = 0, pitchMax = -9, n = 0;
  run(a, 30, { state: 'graze', speed: 0, graze: 1 }, () => {
    yawMin = Math.min(yawMin, a.pose.headYaw);
    yawMax = Math.max(yawMax, a.pose.headYaw);
    earSum += a.pose.earL; pitchMax = Math.max(pitchMax, a.pose.headPitch); n++;
  });
  ok('buffalo graze sweep + relaxed ears + tear tug',
    yawMax - yawMin > 0.4 && earSum / n > 0.1 && pitchMax > 0.04,
    `sweep=${(yawMax - yawMin).toFixed(2)} ear=${(earSum / n).toFixed(2)} tug=${pitchMax.toFixed(3)}`);
}

// Alert: ears prick + head raises within 0.3 s, then decays.
{
  const a = new AnimalLife('cow', 3);
  run(a, 5, { state: 'graze', speed: 0, graze: 1 });
  const pitchBefore = a.pose.headPitch;
  a.alert(1);
  run(a, 0.3, { state: 'look', speed: 0, graze: 0.6 });
  ok('alert pricks ears + raises head fast',
    a.pose.earL < -0.25 && a.pose.earR < -0.25 &&
    a.pose.headPitch < pitchBefore - 0.05,
    `ears=${a.pose.earL.toFixed(2)}/${a.pose.earR.toFixed(2)} pitch ${pitchBefore.toFixed(2)}->${a.pose.headPitch.toFixed(2)}`);
  run(a, 4, { state: 'idle', speed: 0, graze: 0 });
  ok('alert decays', a.pose.alert === 0 && a.pose.earL > -0.2);
}

// Look-at: head turns toward a near player, clamped to neck range.
{
  const a = new AnimalLife('horse', 5);
  run(a, 3, { state: 'look', speed: 0, graze: 0,
    playerBearing: 2.6, playerDist: 4 }); // player far round the side
  ok('look-at clamps to neck range', a.pose.headYaw > 0.55 &&
    a.pose.headYaw <= 0.76, `yaw=${a.pose.headYaw.toFixed(2)}`);
  const d = new AnimalLife('dog', 5);
  run(d, 3, { state: 'idle', speed: 0, graze: 0,
    playerBearing: 0.5, playerDist: 3 });
  ok('dog head-tilt curiosity', d.pose.headRoll > 0.12 &&
    d.pose.headYaw > 0.3, `roll=${d.pose.headRoll.toFixed(2)} yaw=${d.pose.headYaw.toFixed(2)}`);
}

// Dog wag: fast+wide for near player, tucked+still fleeing, panting.
{
  const wag = (inp: LifeInput) => {
    const a = new AnimalLife('dog', 9); run(a, 2, inp); // settle
    let crossings = 0, prev = a.pose.tailSway, amp = 0;
    run(a, 4, inp, () => {
      if (prev <= 0 && a.pose.tailSway > 0) crossings++;
      prev = a.pose.tailSway;
      amp = Math.max(amp, Math.abs(a.pose.tailSway)); });
    return { hz: crossings / 4, amp, lift: a.pose.tailLift,
      rate: a.pose.breathRate };
  };
  const near = wag({ state: 'idle', speed: 0, graze: 0,
    playerBearing: 0, playerDist: 3 });
  const flee = wag({ state: 'flee', speed: 4.6, graze: 0 });
  ok('dog wag fast/wide near player', near.hz > 4 && near.amp > 0.4,
    `hz=${near.hz} amp=${near.amp.toFixed(2)}`);
  ok('dog flee tail tucked, wag killed, panting',
    flee.amp < 0.16 && flee.lift < -0.35 && flee.rate > 100,
    `amp=${flee.amp.toFixed(2)} lift=${flee.lift.toFixed(2)} rate=${flee.rate.toFixed(0)}/min`);
}

// Exertion breathing: galloping horse >> resting; recovery is slow.
{
  const a = new AnimalLife('horse', 11);
  run(a, 3, { state: 'idle', speed: 0, graze: 0 });
  const rest = a.pose.breathRate;
  run(a, 8, { state: 'flee', speed: 6.5, graze: 0 });
  const gallop = a.pose.breathRate;
  run(a, 3, { state: 'idle', speed: 0, graze: 0 });
  ok('horse breath rest->gallop->slow recovery',
    rest < 18 && gallop > 55 && a.pose.breathRate > rest + 12,
    `rest=${rest.toFixed(0)} gallop=${gallop.toFixed(0)} +3s=${a.pose.breathRate.toFixed(0)}`);
}

// Tail inertia: sustained body yaw pushes tail opposite, then settles.
{
  const a = new AnimalLife('cow', 13);
  run(a, 2, { state: 'walk', speed: 0.6, graze: 0, yawRate: 0 });
  let minSway = 9;
  run(a, 1.2, { state: 'walk', speed: 0.6, graze: 0, yawRate: 1.2 },
    () => { minSway = Math.min(minSway, a.pose.tailSway); });
  ok('tail lags opposite body turn', minSway < -0.18,
    `minSway=${minSway.toFixed(2)}`);
}

// Determinism + seed variance + dt-spike robustness.
{
  const trace = (seed: number) => {
    const a = new AnimalLife('goat', seed); const out: string[] = [];
    run(a, 20, { state: 'graze', speed: 0, graze: 1 },
      () => out.push(a.pose.headYaw.toFixed(4), a.pose.earL.toFixed(4)));
    return out.join(',');
  };
  ok('deterministic per seed, varies across seeds',
    trace(21) === trace(21) && trace(21) !== trace(22));
  const a = new AnimalLife('buffalo', 1);
  a.step(0.5, { state: 'flee', speed: 4, graze: 0 }); // 500 ms hitch
  a.step(-1, { state: 'idle', speed: 0, graze: 0 });
  a.step(NaN, { state: 'idle', speed: NaN, graze: NaN });
  ok('dt spike / negative / NaN stay finite+bounded',
    [a.pose.headYaw, a.pose.tailSway, a.pose.breath, a.pose.earL]
      .every(v => isFinite(v) && Math.abs(v) <= 1.2),
    JSON.stringify(a.pose));
}

console.log(fails ? `${fails} FAIL` : 'ALL PASS');
process.exit(fails ? 1 : 0);
