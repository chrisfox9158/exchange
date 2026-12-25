// What a finish is worth: the purse, the Legend, the records and the year's tally. Every one of them can be
// taken back, because a failed drug test moves everyone behind it up a place.
import { CROWN, LEGEND, SPLIT, type RaceCard, type Slot } from './calendar';
import { BOUNTY, ON_AIR, year as is } from './headlines';
import { riderOf, trainerOf } from './people';
import { kept, RIDER_CUT, TRAINER_CUT } from './staff';
import { record } from './saga';
import { count, LONG_ODDS } from './sponsors';
import { isCrown, pay, racesOf, stableOf, type GameHorse, type PayRow, type Season, type Stable } from './state';

/** Legend for a place, in this kind of year. */
export function legendFor(st: Season, card: RaceCard, at: number): number {
  const n = LEGEND[card.prize][at] ?? 0;
  return n * (is(st, 'babies') && card.ages[1] === 2 ? 2 : is(st, 'tv') && at === 0 && card.prize !== 'minor' ? ON_AIR : 1);
}
/** In some years a long shot's owner gets a bonus from the track, or gives it back. */
export function bounty(st: Season, slot: Slot, s: Stable | undefined, horse: string, sign: number) {
  const [a, b] = (st.odds[slot][st.field[slot].indexOf(horse)] ?? '1-1').split('-').map(Number) as [number, number];
  if (s && sign && is(st, 'longshots') && a / b >= LONG_ODDS) pay(st, s, sign > 0 ? 'Long-shot bonus' : 'Long-shot bonus returned', BOUNTY * sign);
}

/** Who earns what from a race that has been run. */
export function paySheet(st: Season, slot: Slot): PayRow[] {
  const card = racesOf(st)[slot];
  return st.finish[slot]!.flatMap((id, place) => {
    const h = st.horses[id];
    if (!h) return [];
    const won = Math.round(card.purse * (SPLIT[place] ?? 0)), s = stableOf(st, h.owner), points = legendFor(st, card, place);
    const seat = st.riders[slot][st.field[slot].indexOf(id)] ?? '', t = trainerOf(st, h.owner);
    return [{
      horse: id, name: h.life.name, stable: s?.id ?? null, won,
      rider: { id: seat, name: riderOf(st, seat).name, cut: Math.round(won * (RIDER_CUT[place] ?? 0)) },
      trainer: t && { id: t.id, name: t.name, cut: Math.round(won * TRAINER_CUT) },
      kept: Math.round(won * kept(place, !!t)),
      // Bred and kept: half again.
      legend: s ? points + (place === 0 && h.breeder === s.id ? points / 2 : 0) : 0,
    }];
  });
}

/** Writes one finish into the books, or takes it out again with `sign` at -1. `owner` is whoever ran the horse.
 *  Returns the news it makes. The purse itself is paid by whoever calls this. */
export function place(st: Season, slot: Slot, h: GameHorse, owner: string | null, at: number, sign: 1 | -1 = 1): string[] {
  const card = racesOf(st)[slot], news: string[] = [], s = stableOf(st, owner);
  const won = Math.round(card.purse * (SPLIT[at] ?? 0)), points = legendFor(st, card, at), year = st.now.year;
  const crowned = isCrown(h, year);
  h.record.earned += won * sign;
  h.record.year += won * sign;
  if (at === 0) {
    h.record.wins += sign;
    if (st.tree[h.id]) st.tree[h.id]!.wins += sign;
    if (card.prize === 'grand') h.record.grand += sign;
    if (card.classic && sign > 0) h.record.classics.push(year);
    if (card.classic && sign < 0) h.record.classics.splice(h.record.classics.lastIndexOf(year), 1);
    // Bloodlines: half again for a winner you bred and kept, a quarter for one you bred or sired for someone else.
    const sire = stableOf(st, st.horses[h.sire]?.owner ?? null), bred = stableOf(st, h.breeder);
    if (s && bred === s) s.legend += (points / 2) * sign;
    for (const from of new Set([bred, sire])) if (from && from !== s) {
      from.legend += (points / 4) * sign;
      if (sign > 0) news.push(`${from.name} earns ${points / 4} Legend from ${h.life.name}’s family.`);
    }
  }
  if (s) {
    s.legend += points * sign;
    count(st, s, slot, h, at, won, sign);
    record(st, s, slot, h, at, won, sign);
    if (at === 0 && card.classic && (sign > 0 ? isCrown(h, year) : crowned)) {
      s.legend += CROWN * sign;
      s.saga.crowns += sign;
      const row = st.paid[slot].find((r) => r.horse === h.id);
      if (row && sign > 0) row.legend += CROWN;
      if (sign > 0) news.unshift(`${h.life.name} won all three classics. ${s.name} has a crown.`);
    }
  }
  return news;
}
