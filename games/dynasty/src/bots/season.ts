// Turns a season's fields into races, and plays whole seasons without a screen.
import { cardsOf, type Slot } from '../engine/calendar';
import { meeting } from '../engine/circuit';
import { groundFor, type Ground } from '../engine/conditions';
import { ailing } from '../engine/health';
import type { Horse } from '../engine/horse';
import { raceDay } from '../engine/life';
import { selling } from '../engine/market';
import { apply, DAY_RIDER, type Season } from '../engine/season';
import { layoutFor, type Layout } from '../engine/track';
import { runRace } from './run';
import { bidFor, manage } from './stable';

export function gather(st: Season, slot: Slot): { field: Horse[]; layout: Layout; ground: Ground } {
  const card = cardsOf(st.now.week)[slot];
  return {
    field: st.field[slot].map((id) => raceDay(st.horses[id]!.life, st.horses[id]!.owner, DAY_RIDER, ailing(st.horses[id]!))),
    layout: layoutFor(meeting(card.track).shape, card.distance),
    ground: groundFor(st.weather, card.turf),
  };
}
/** Runs a race by the numbers and returns the horses in finishing order. */
export function decide(st: Season, slot: Slot): string[] {
  const { field, layout, ground } = gather(st, slot);
  const { places } = runRace(layout, field, st.seed ^ (slot === 'main' ? 0x2b1d : 0x77a5), [], ground);
  return st.field[slot].map((id, i) => ({ id, place: places[i]! })).sort((a, b) => a.place - b.place).map((x) => x.id);
}
export function computers(st: Season): Season {
  for (const s of st.stables) if (s.cpu && !st.ready.includes(s.id)) for (const a of manage(st, s.id)) st = apply(st, a).state;
  return st;
}
/** The opening auction with only computers in the room. */
export function runSale(st: Season): Season {
  while (selling(st)) {
    const from = Math.floor(st.seed % st.stables.length);
    const who = [...st.stables.slice(from), ...st.stables.slice(0, from)].filter((s) => s.cpu && bidFor(st, s.id) !== null)[0];
    st = apply(st, who ? { type: 'bid', stable: who.id, lot: st.sale.at, amount: bidFor(st, who.id)! } : { type: 'hammer' }).state;
  }
  return st;
}
/** One step, with every stable run by the computer. */
export function playStep(st: Season): Season {
  if (st.now.step === 'race') for (const slot of ['minor', 'main'] as Slot[]) st = apply(st, { type: 'finish', slot, order: decide(st, slot) }).state;
  else st = computers(st);
  st = apply(st, { type: 'next' }).state;
  if (selling(st)) {
    st = computers(runSale(st));
    st = apply(st, { type: 'next' }).state;
  }
  return st;
}
