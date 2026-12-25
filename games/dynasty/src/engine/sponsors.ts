// Sponsors and the front office. Each spring three businesses want their name on a stable, and it picks one:
// money now, or less money now and a goal that pays much better.
import { SPLIT, type Slot } from './calendar';
import { pick, roll } from './dice';
import { BOOM, year } from './headlines';

import { pay, racesOf, type GameHorse, type Season, type Stable } from './state';

/** A stable's year so far, for its sponsor's goal. */
export interface Tally {
  runs: number;
  wins: number;
  top3: number;
  purses: number;
  big: number;
  bigTop3: number;
  claimers: number;
  young: number;
  upsets: number;
  homebred: number;
}
export const noTally = (): Tally => ({ runs: 0, wins: 0, top3: 0, purses: 0, big: 0, bigTop3: 0, claimers: 0, young: 0, upsets: 0, homebred: 0 });

export interface Goal {
  what: keyof Tally;
  need: number;
}
export type Terms = 'plain' | 'fair' | 'hard';
export interface Deal {
  brand: string;
  terms: Terms;
  /** Paid on signing. */
  now: number;
  /** Paid the day the goal is met, with some Legend. */
  goal: Goal | null;
  then: number;
  legend: number;
  met: boolean;
}

/** All invented. */
export const BRANDS = [
  'Harlan Feed & Grain', 'Pell Boot Company', 'Old Latch Bourbon', 'Grady Motors', 'Tri-County Savings', 'Big Dell’s Mattresses', 'Sunup Coffee', 'Marlow & Finch', 'Ketterman Saddlery', 'Lonesome Pine Motel',
  'Hollis Tractor', 'Nickel Creek Cola', 'Aunt Birdie’s Pies', 'Corliss Watches', 'Tuckahoe Paint', 'Vandermeer Cigars', 'Bluebell Dairy', 'Sterling Pagers',
] as const;

const GOALS: Record<'fair' | 'hard', Goal[]> = {
  fair: [{ what: 'wins', need: 2 }, { what: 'top3', need: 4 }, { what: 'runs', need: 8 }, { what: 'upsets', need: 1 }, { what: 'claimers', need: 1 }, { what: 'bigTop3', need: 1 }],
  hard: [{ what: 'big', need: 1 }, { what: 'wins', need: 4 }, { what: 'purses', need: 500_000 }, { what: 'young', need: 1 }, { what: 'homebred', need: 1 }],
};
/** Odds at which a win counts as a surprise. */
export const LONG_ODDS = 5;
const words: Record<keyof Tally, (n: number) => string> = {
  runs: (n) => `Run ${n} times this year`,
  wins: (n) => `Win ${n} races`,
  top3: (n) => `Finish in the first three ${n} times`,
  purses: (n) => `Win $${n.toLocaleString('en-US')} in purses`,
  big: () => 'Win a classic or the Championship',
  bigTop3: () => 'Finish in the first three in a classic or the Championship',
  claimers: () => 'Win a claiming race',
  young: () => 'Win a race for 2-year-olds',
  upsets: () => `Win at ${LONG_ODDS}-1 or longer`,
  homebred: () => 'Win with a horse you bred',
};
export const goalWords = (g: Goal) => words[g.what](g.need);

/** What each kind of deal is worth before the front office gets to work on it. */
export const PAYS: Record<Terms, { now: number; then: number; legend: number }> = {
  plain: { now: 45_000, then: 0, legend: 0 },
  fair: { now: 25_000, then: 45_000, legend: 2 },
  hard: { now: 10_000, then: 120_000, legend: 4 },
};
/** Every level of the front office makes sponsors pay this much more. */
export const HAGGLE = 0.15;
/** A sponsor whose goal was met comes back and pays more. After a scandal, everyone pays less for a year. */
export const FRIEND = 1.2, SHAMED = 0.75;
export const PITCHES_AT = 3, HOSTS_AT = 6;
/** What hosting a race adds to its purse. */
export const HOSTED = 1.5;

const round = (n: number) => Math.round(n / 1000) * 1000;
/** Three offers for the year. */
export function pitch(st: Season, s: Stable) {
  const k = (1 + HAGGLE * s.levels.office) * (s.shamed ? SHAMED : 1) * (year(st, 'boom') ? BOOM : 1), names: string[] = [...BRANDS];
  const brand = (skip?: string) => names.splice(names.indexOf(pick(st, names.filter((n) => n !== skip))), 1)[0]!;
  const goal = (terms: 'fair' | 'hard') => pick(st, GOALS[terms].filter((g) => g.what !== 'homebred' || st.now.year > 2));
  // An old friend asks for something again, so it may take a different kind of year to please them.
  const back = s.friend && !s.shamed ? s.friend : null, theirs: Terms = roll(st) < 0.5 ? 'fair' : 'hard';
  if (back) names.splice(names.indexOf(back), 1);
  s.pitches = (['plain', 'fair', 'hard'] as Terms[]).map((terms) => {
    const old = back !== null && terms === theirs, m = k * (old ? FRIEND : 1), p = PAYS[terms];
    return { brand: old ? back : brand(), terms, now: round(p.now * m), then: round(p.then * m), legend: p.legend, goal: terms === 'plain' ? null : goal(terms), met: false };
  });
  s.friend = null;
  s.shamed = false;
}
export function signDeal(st: Season, s: Stable, terms: Terms): string | null {
  const d = s.pitches.find((x) => x.terms === terms);
  if (!d) return s.deal ? 'You already have a sponsor this year' : 'That offer is gone';
  s.deal = d;
  s.pitches = [];
  pay(st, s, `Sponsor, ${d.brand}`, d.now);
  check(st, s);
  return null;
}
export const reached = (s: Stable) => (s.deal?.goal ? s.tally[s.deal.goal.what] : 0);
/** Pays for a goal the moment it is met, and takes the money back if a failed test undoes it. */
export function check(st: Season, s: Stable) {
  const d = s.deal;
  if (!d?.goal || (reached(s) >= d.goal.need) === d.met) return;
  d.met = !d.met;
  const sign = d.met ? 1 : -1;
  pay(st, s, d.met ? `Goal met, ${d.brand}` : `Bonus returned, ${d.brand}`, d.then * sign);
  s.legend += d.legend * sign;
  if (d.met) st.news.push(`${s.name} met its goal for ${d.brand}: ${goalWords(d.goal).toLowerCase()}. It earns ${d.legend} Legend.`);
}
/** Nobody wants their name beside a scandal. */
export function walkOut(st: Season, s: Stable): string | null {
  const d = s.deal;
  s.shamed = true;
  s.friend = null;
  s.deal = null;
  return d ? d.brand : null;
}

/** Writes one finish into the year, or takes it out again. */
export function count(st: Season, s: Stable, slot: Slot, h: GameHorse, at: number, won: number, sign: 1 | -1) {
  const t = s.tally, card = racesOf(st)[slot], big = card.prize === 'grand';
  const [a, b] = (st.odds[slot][st.field[slot].indexOf(h.id)] ?? '1-1').split('-').map(Number) as [number, number];
  t.runs += 1 * sign;
  t.purses += won * sign;
  if (at < 3) { t.top3 += sign; if (big) t.bigTop3 += sign; }
  if (at > 0 || at >= SPLIT.length) return;
  t.wins += sign;
  if (big) t.big += sign;
  if (card.claiming) t.claimers += sign;
  if (card.ages[1] === 2) t.young += sign;
  if (a / b >= LONG_ODDS) t.upsets += sign;
  if (h.breeder === s.id) t.homebred += sign;
}

/** Puts half as much again into this week's main race, once a year. Anyone can win it. */
export function host(st: Season, s: Stable): string | null {
  if (s.levels.office < HOSTS_AT) return `That needs a front office at level ${HOSTS_AT}`;
  if (s.hosted) return 'Once a year is plenty';
  if (st.host) return 'Another stable is hosting it';
  s.hosted = true;
  st.host = s.id;
  st.news.push(`${s.name} is putting up more money for ${racesOf(st).main.name}.`);
  return null;
}
