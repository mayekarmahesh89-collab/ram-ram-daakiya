// Drive32 w20: mission par/pay/Izzat economy gates. Real target
// distances from Dakghar (-18,50) — see missions.ts audit header.
import { parSeconds, basePay, settle, quotePay, bestKey, routeDist, parcelPressLegal,
  type MissionSpec } from './missions.ts';
declare const process: any;

let fails = 0;
const chk = (name: string, ok: boolean, extra = '') => {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (extra ? '  ' + extra : ''));
  if (!ok) fails++;
};
const spec = (o: Partial<MissionSpec> = {}): MissionSpec => ({
  kind: 'npc', dist: 151.7, urgent: false, parcelKind: '',
  streak: 0, izzat: 0, ...o });

// --- par: gold must be a ride, not a stroll (was 2.06 m/s Amro) ---
// w58: route dist + measured times (hold-W cycle Peepal 55.8s,
// tap-2Hz 36.4s, scooter 25.7s door-to-door; w58/measure.mjs)
chk('routeDist Peepal 151.7 (straight 107.6)', Math.abs(routeDist(-18,50,52.3,-31.4)-151.7)<.1);
chk('routeDist Nahar 116.0 via culvert', Math.abs(routeDist(-18,50,0,-44)-116)<.1);
chk('routeDist Khet 111.6 via ford', Math.abs(routeDist(-18,50,-50.2,-29.4)-111.6)<.1);
chk('routeDist same-side = straight', Math.abs(routeDist(-18,50,-12,49.5)-6.02)<.1);
chk('Amro par 77.7s: hold-W 55.8 fast, gold 48.2 tap-only',
  Math.abs(parSeconds(151.7,false)-77.7)<.1 && 55.8<parSeconds(151.7,false)
  && 36.4<.62*parSeconds(151.7,false) && 55.8>.62*parSeconds(151.7,false));
chk('urgent Peepal par 55.9/gold 34.7: scooter gold, tap fast',
  Math.abs(parSeconds(151.7,true)-55.9)<.1 && 25.7<.62*parSeconds(151.7,true)
  && 36.4<parSeconds(151.7,true));
chk('heavy par x1.15, fragile x1.05',
  Math.abs(parSeconds(100,false,'heavy')-1.15*parSeconds(100,false))<1e-9
  && Math.abs(parSeconds(100,false,'fragile')-1.05*parSeconds(100,false))<1e-9);
chk('Seth 6m par still forgiving >=16s', parSeconds(6, false) >= 16);
chk('urgent par = .72x', Math.abs(parSeconds(50, true)
  - .72 * parSeconds(50, false)) < 1e-9);
chk('par monotonic in dist',
  parSeconds(10, false) < parSeconds(50, false)
  && parSeconds(50, false) < parSeconds(110, false));

// --- base pay: same point, npc vs door within doorstep +10 ---
chk('Amro npc base Rs223 on route dist', basePay('npc', 151.7) === 223);
chk('Peepal door base Rs233', basePay('door', 151.7) === 233);
chk('Seth base Rs26 (flattened, was 42)', basePay('npc', 6) === 26);
chk('Mistri door Rs48', basePay('door', 14.9) === 48);
chk('Rs/min incl return: Seth 177 vs Peepal door 192 (was 286 vs 134)',
  Math.abs(26/(2*4.4/60)-177)<2 && Math.abs(233/(2*36.4/60)-192)<2);
chk('npc/door same-dist gap is exactly +10',
  basePay('door', 51.6) - basePay('npc', 51.6) === 10);

// --- settle: gold/fast/late/very-late chain ---
const gold = settle(spec(), 30, 0);
chk('gold finish: streak 1, izzat +5', gold.gold && gold.streak === 1
  && gold.izzatGain === 5, JSON.stringify(gold));
chk('gold pay = base*1.1 streak*1.25 gold',
  gold.pay === Math.round(223 * 1.1 * 1.25), 'pay=' + gold.pay);
const onPar = settle(spec({ streak: 2 }), parSeconds(151.7, false), 0);
chk('on-par: fast not gold, streak 3', onPar.fast && !onPar.gold
  && onPar.streak === 3 && onPar.izzatGain === 4);
const late = settle(spec({ streak: 4 }), parSeconds(151.7, false) + 5, 0);
chk('late: streak reset, 70% pay, izzat +3 quiet only',
  late.late && late.streak === 0 && late.izzatGain === 3
  && late.pay === Math.round(223 * .7), 'pay=' + late.pay);
const vlate = settle(spec(), 3 * parSeconds(151.7, false), 0);
chk('very late >2par: 50% pay', vlate.pay === Math.round(223 * .5));
chk('urgent x1.5 + fragile x1.6 + izzat50 x1.1 stack',
  settle(spec({ urgent: true, parcelKind: 'fragile', izzat: 60 }), 10, 0).pay
  === Math.round(223 * 1.1 * 1.25 * 1.5 * 1.6 * 1.1));
chk('streak caps at 5', settle(spec({ streak: 5 }), 10, 0).streak === 5);

// --- Shor band: doorstep drop completes, earns no applause ---
const band = settle(spec({ kind: 'door', streak: 3 }), 10, 60);
chk('door at Shor 60: no gold/streak/izzat, base pay only',
  !band.gold && !band.fast && band.streak === 0 && band.izzatGain === 0
  && band.pay === basePay('door', 151.7), JSON.stringify(band));
chk('mid Shor 30: izzat +1 base (+fast/gold on top)',
  settle(spec(), 10, 30).izzatGain === 3);
chk('Shor exactly 45 still earns (refusal is >45)',
  settle(spec(), 10, 45).izzatGain === 3);

chk('band quote == band settle: gold == par == base, no applause promised',
  quotePay(spec({ kind: 'door', streak: 3 }), 60).gold === basePay('door', 151.7)
  && quotePay(spec({ kind: 'door', streak: 3 }), 60).gold
    === quotePay(spec({ kind: 'door', streak: 3 }), 60).par);

// --- quote == settle (pickup toast can never lie) ---
for (const s of [spec(), spec({ kind: 'door', dist: 14.9, streak: 3 }),
    spec({ urgent: true, parcelKind: 'heavy', izzat: 55, dist: 85.7 })]) {
  const q = quotePay(s);
  chk('quote gold/par/late == settle @ ' + s.kind + ' ' + s.dist + 'm',
    q.gold === settle(s, q.goldS, 0).pay
    && q.par === settle(s, q.parS, 0).pay
    && q.late === settle(s, q.parS + 1, 0).pay
    && q.gold > q.par && q.par > q.late,
    JSON.stringify(q));
}

// --- best-time buckets ---
chk('bestKey buckets', bestKey('npc', 6) === 'npc-near'
  && bestKey('npc', 51.6) === 'npc-mid' && bestKey('door', 151.7) === 'door-far'
  && bestKey('door', 30) === 'door-mid' && bestKey('door', 70) === 'door-far');

// --- Drive42 w19 parcel-press prompt legality (mirrors tryParcel) ---
// Drive47 w15: losClear/facingDeg mirror tryParcel on both branches.
const clear = { losClear: true, facingDeg: 0 };
chk('pickup press legal <2.6m slow', parcelPressLegal(
  { carrying: false, kind: 'npc', dist: 2.59, speed: 0, ...clear }));
chk('pickup press illegal at 2.6m / sprinting', !parcelPressLegal(
  { carrying: false, kind: 'npc', dist: 2.6, speed: 0, ...clear })
  && !parcelPressLegal({ carrying: false, kind: 'npc', dist: 1, speed: 2.2, ...clear }));
chk('doorstep press legal <3.2m slow', parcelPressLegal(
  { carrying: true, kind: 'door', dist: 3.19, speed: -1, ...clear }));
chk('doorstep press illegal at 3.2m / sprinting', !parcelPressLegal(
  { carrying: true, kind: 'door', dist: 3.2, speed: 0, ...clear })
  && !parcelPressLegal({ carrying: true, kind: 'door', dist: 1, speed: 4.6, ...clear }));
chk('NPC target is talk, never parcel press (touch dead-end)',
  !parcelPressLegal({ carrying: true, kind: 'npc', dist: 0, speed: 0, ...clear })
  && !parcelPressLegal({ carrying: true, kind: 'npc', dist: 1.4, speed: 0, ...clear }));
chk('doorstep press illegal through wall (LOS blocked, in range)',
  !parcelPressLegal({ carrying: true, kind: 'door', dist: 1, speed: 0,
    losClear: false, facingDeg: 0 }));
chk('doorstep press facing gate: 70deg legal, past it illegal',
  parcelPressLegal({ carrying: true, kind: 'door', dist: 1, speed: 0,
    losClear: true, facingDeg: 70 })
  && !parcelPressLegal({ carrying: true, kind: 'door', dist: 1, speed: 0,
    losClear: true, facingDeg: 70.01 })
  && !parcelPressLegal({ carrying: true, kind: 'door', dist: 1, speed: 0,
    losClear: true, facingDeg: 180 }));
chk('pickup press illegal through wall / facing away (prompt mirror)',
  !parcelPressLegal({ carrying: false, kind: 'npc', dist: 1, speed: 0,
    losClear: false, facingDeg: 0 })
  && !parcelPressLegal({ carrying: false, kind: 'npc', dist: 1, speed: 0,
    losClear: true, facingDeg: 71 }));

chk('Drive48 P3: missionT=0 settles no gold/fast/streak (edited save)',
  (() => { const z = settle({ kind: 'door', dist: 100, urgent: false,
    parcelKind: '', streak: 3, izzat: 0 }, 0, 0);
    return !z.gold && !z.fast && z.streak === 0; })());
chk('Drive48 P3: quote gold still promises gold pay',
  quotePay({ kind: 'door', dist: 100, urgent: false,
    parcelKind: '', streak: 0, izzat: 0 }).gold
  > quotePay({ kind: 'door', dist: 100, urgent: false,
    parcelKind: '', streak: 0, izzat: 0 }).par);
console.log(fails ? fails + ' FAIL' : 'missions ALL PASS');
process.exit(fails ? 1 : 0);
