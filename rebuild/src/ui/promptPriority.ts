// Drive63 lane02 (lane03 P0-2): ONE priority for the prompt stack,
// the prompt tap, and the E verb chain. Before this the three
// disagreed: the stack showed parcel > house > horse > talk > seat
// > ladder > door > gaadi, the tap did parcel > ENTER > house >
// horse > talk > seat > ladder > door (a legal gaadi stole the tap
// from every line above it), and E did parcel > horse > house >
// seat > ladder > enter. A touch player tapping the "Tap — ghode
// pe chadho / baat karo / darwaza kholo" line got put in a gaadi.
//
// Canonical order = E dispatch order (main.ts KeyE / touch E:
// tryParcel > tryHorse > tryHouse > trySeat > tryLadder > tryEnter)
// with the two non-E tap verbs slotted where the stack always put
// them: talk (T) between house and seat, door (B) between ladder
// and enter. Exit (F, seated in a gaadi) is mutually exclusive
// with the foot verbs and sorts last.
//
// enterBeatsHorse / enterBeatsSit mirror the closer-gaadi guards
// inside tryHorse / trySeat (Drive59 w03: a legal gaadi more than
// .4m closer than the horse/seat keeps E). When a guard yields,
// that verb is DEMOTED below enter in the returned order — it
// stays in the stack (still true, still second), but the line on
// top, the tap, and E all agree the gaadi goes first. Verbs
// between the yielded verb and enter (house/talk/seat/ladder/door)
// keep their slots, exactly as the E fallthrough reaches them
// before tryEnter.
export type PromptAction = 'parcel' | 'horse' | 'house' | 'talk'
  | 'sit' | 'ladder' | 'door' | 'enter' | 'exit' | 'drop';

export interface PromptCandidates {
  parcel: boolean;
  horse: boolean;
  house: boolean;
  talk: boolean;
  sit: boolean;
  ladder: boolean;
  door: boolean;
  enter: boolean;
  exit: boolean;
  drop: boolean;
  /** Legal gaadi closer than the horse: tryHorse yields E. */
  enterBeatsHorse?: boolean;
  /** Legal gaadi closer than the seat: trySeat yields E. */
  enterBeatsSit?: boolean;
}

const BASE: PromptAction[] = ['parcel', 'horse', 'house', 'talk',
  'sit', 'ladder', 'door', 'enter', 'exit', 'drop']; // Drive239 I2 drop last, info/tap

/** Present actions in display/tap/E priority order, top first. */
export function promptOrder(c: PromptCandidates): PromptAction[] {
  const order = BASE.filter(a => c[a]);
  if (!c.enter) return order;
  // Demote yielded verbs to just after enter, horse before sit.
  const demoted: PromptAction[] = [];
  if (c.horse && c.enterBeatsHorse) demoted.push('horse');
  if (c.sit && c.enterBeatsSit) demoted.push('sit');
  if (!demoted.length) return order;
  const rest = order.filter(a => !demoted.includes(a));
  const at = rest.indexOf('enter') + 1;
  return [...rest.slice(0, at), ...demoted, ...rest.slice(at)];
}
