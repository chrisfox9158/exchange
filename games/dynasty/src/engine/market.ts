// Buying and selling: what a horse is worth, the opening auction, the sale barn, private offers and claims.
import { pick, roll } from './dice';
import type { Grade } from './generator';
import { CRAZE, SLUMP, year } from './headlines';
import { overall, tierOf, type Tier } from './life';
import { PITCHES_AT } from './sponsors';
import { add, freeStalls, pay, PLAIN_PRICE, stableOf, type GameHorse, type Season, type Stable } from './state';

// --- What it is worth ---

/** The middle of each tier. A price rests on what anyone can see, so it never gives away a hidden number. */
export const POINTS: Record<Tier, number> = { S: 87, A: 81.5, B: 76.5, C: 71.5, D: 66.5, F: 60 };
const BY_AGE: Record<number, number> = { 1: 0.6, 2: 1, 3: 1.1, 4: 1, 5: 0.8, 6: 0.55, 7: 0.35 };
export const round = (n: number) => { const by = n < 20_000 ? 1_000 : n < 200_000 ? 5_000 : 25_000; return Math.max(1_000, Math.round(n / by) * by); };
/** A fair price from its tier, age, record and breeding. */
export function appraise(st: Season, h: GameHorse): number {
  const base = 60_000 * Math.exp((POINTS[tierOf(overall(h.life), h.life.age)] - 71.5) * 0.165);
  const rank = st.sires.findIndex((s) => s.id === h.sire);
  const blood = rank < 0 ? 1 : 1.12 - (rank / Math.max(1, st.sires.length - 1)) * 0.24;
  const proven = h.record.earned * 0.12;
  // A mare or a stallion is worth its record and what it might pass on, whatever its age.
  const run = h.place === 'breeding' ? 0.35 : (BY_AGE[h.life.age] ?? 0.12);
  // A long injury costs a year, and one that ends a career leaves only a parent.
  const fit = h.place === 'breeding' || !h.out ? 1 : h.out.kind === 'career' ? 0.2 : h.out.kind === 'season' ? 0.7 : 0.95;
  const mood = year(st, 'slump') ? SLUMP : year(st, 'craze') && h.life.age <= 2 ? CRAZE : 1;
  return round((base * run * blood * fit + (h.life.sex === 'gelding' ? 0 : proven)) * mood);
}
/** The sale barn takes any horse on the spot, for less than it might fetch. */
export const quickPrice = (st: Season, h: GameHorse) => round(appraise(st, h) * (year(st, 'buyer') ? 1 : (stableOf(st, h.owner)?.levels.office ?? 0) >= PITCHES_AT ? 0.7 : 0.6));

/** Moves a horse to a new stable, wherever it has room. */
export function hand(st: Season, h: GameHorse, to: Stable) {
  h.owner = to.id;
  h.asking = null;
  h.books = false;
  h.consigned = false;
  if (h.place === 'breeding') h.place = freeStalls(st, to, 'breeding') > 0 ? 'breeding' : 'field';
  if (h.place !== 'breeding' && h.life.age > 1) {
    h.place = 'field';
    if (freeStalls(st, to) > 0) h.place = 'racing';
  }
  h.job = { name: 'rest', hard: false };
  h.feed = 'oats';
  h.fee = null;
  st.offers = st.offers.filter((o) => o.horse !== h.id && o.with !== h.id);
}
/** Why this stable can't take this horse at this price, or null. */
export function cantBuy(st: Season, s: Stable, h: GameHorse, price: number): string | null {
  if (h.owner === s.id) return 'You already own that horse';
  if (freeStalls(st, s, h.place === 'breeding' ? 'breeding' : 'racing') < 1) return h.place === 'breeding' ? 'No free breeding stall' : 'No free racing stall';
  if (s.cash < price) return 'Not enough cash';
  return null;
}
export function buy(st: Season, s: Stable, h: GameHorse, price: number) {
  const from = stableOf(st, h.owner);
  pay(st, s, `Bought ${h.life.name}`, -price);
  if (from) pay(st, from, `Sold ${h.life.name} to ${s.name}`, price);
  if (from) st.news.unshift(`${s.name} bought ${h.life.name} from ${from.name}.`);
  h.told = [];
  hand(st, h, s);
}
/** Why a trade can't happen, or null. The horse going the other way frees a stall on each side. */
export function cantTrade(st: Season, s: Stable, h: GameHorse, amount: number, give?: GameHorse): string | null {
  if (!give) return cantBuy(st, s, h, amount);
  const owner = stableOf(st, h.owner);
  if (!owner || owner === s || give.owner !== s.id) return 'That trade is off';
  if (give.life.age < 2) return 'A foal stays with its mother until it is 2';
  if (st.matings.some((m) => m.mare === give.id || m.mare === h.id)) return 'A mare can’t move while she is carrying';
  if (s.cash < amount) return 'Not enough cash';
  const kind = (x: GameHorse) => (x.place === 'breeding' ? 'breeding' : 'racing');
  if (kind(h) !== kind(give)) for (const [who, x] of [[s, h], [owner, give]] as const) if (freeStalls(st, who, kind(x)) < 1) return who === s ? `No free ${kind(x)} stall` : `${owner.name} has no stall for ${give.life.name}`;
  return null;
}
/** Both horses change hands at once, with cash to even it up. */
export function trade(st: Season, s: Stable, h: GameHorse, amount: number, give: GameHorse) {
  const owner = stableOf(st, h.owner)!;
  pay(st, s, `Traded ${give.life.name} for ${h.life.name}`, -amount);
  pay(st, owner, `Traded ${h.life.name} for ${give.life.name}`, amount);
  st.news.unshift(`${s.name} got ${h.life.name} from ${owner.name} for ${give.life.name}${amount ? ` and $${amount.toLocaleString('en-US')}` : ''}.`);
  h.told = give.told = [];
  give.owner = null; // both stalls are empty for a moment
  hand(st, h, s);
  hand(st, give, owner);
}
export function quickSell(st: Season, s: Stable, h: GameHorse) {
  pay(st, s, `Sold ${h.life.name}`, quickPrice(st, h));
  toBarn(st, h);
}
/** Off to a little-known barn. Horses done racing leave the game. */
export function toBarn(st: Season, h: GameHorse) {
  st.offers = st.offers.filter((o) => o.horse !== h.id && o.with !== h.id);
  if (h.place === 'breeding' || h.life.age > 7 || h.life.age < 2 || h.out?.kind === 'career') {
    st.sale.lots = st.sale.lots.filter((l) => l.horse !== h.id);
    return void delete st.horses[h.id];
  }
  Object.assign(h, { owner: null, place: 'racing', books: false, asking: null, consigned: false });
}

// --- The sale barn ---

const ON_SALE = 4;
/** Little-known barns put a few of their horses up each week. */
export function stockBarn(st: Season) {
  const pool = Object.values(st.horses).filter((h) => !h.owner && h.place === 'racing');
  const up = pool.filter((h) => h.asking !== null);
  // Now and then one sells to someone else.
  for (const h of up) if (roll(st) < 0.4) h.asking = null;
  const rest = pool.filter((h) => h.asking === null && h.life.age <= 5);
  while (pool.filter((h) => h.asking !== null).length < ON_SALE && rest.length) {
    const h = rest.splice(Math.floor(roll(st) * rest.length), 1)[0]!;
    h.asking = round(appraise(st, h) * (0.85 + roll(st) * 0.4));
  }
}
export function buyPlain(st: Season, s: Stable, age: 2 | 3) {
  const h = add(st, s.id, { age, grade: 'plain' });
  pay(st, s, `Bought ${h.life.name}`, -PLAIN_PRICE);
}

// --- The opening auction ---

const AGES = [3, 3, 3, 2, 2, 2, 2, 4];
export function openingSale(st: Season) {
  // No star in the first year: with starting cash, nobody could pay for one.
  const grades: Grade[] = [st.now.year > 1 && roll(st) < 0.35 ? 'star' : 'good', 'good', 'good', 'good', 'plain', 'plain', 'plain', 'cheap'];
  st.sale = { lots: [], at: -1, high: null };
  for (const age of AGES) {
    const h = add(st, null, { age, grade: grades.splice(Math.floor(roll(st) * grades.length), 1)[0]! });
    h.place = 'field'; // out of the races until it finds a home
    st.sale.lots.push({ horse: h.id, start: 0, seller: null, sold: null });
  }
  for (const h of Object.values(st.horses)) if (h.owner && h.consigned) st.sale.lots.push({ horse: h.id, start: 0, seller: h.owner, sold: null });
  for (const l of st.sale.lots) l.start = round(appraise(st, st.horses[l.horse]!) * 0.3);
  // The best comes near the end, as at a real sale.
  st.sale.lots.sort((a, b) => a.start - b.start);
  const top = st.sale.lots.pop()!;
  st.sale.lots.splice(Math.max(0, st.sale.lots.length - 1), 0, top);
}
/** The smallest raise at this price. */
export const raise = (at: number) => (at < 50_000 ? 5_000 : at < 200_000 ? 10_000 : at < 500_000 ? 25_000 : 50_000);
export function nextBid(st: Season): number {
  const lot = st.sale.lots[st.sale.at];
  return st.sale.high ? st.sale.high.amount + raise(st.sale.high.amount) : lot?.start ?? 0;
}
export const selling = (st: Season) => st.now.step === 'auction' && st.sale.at >= 0 && st.sale.at < st.sale.lots.length;

export function cantBid(st: Season, s: Stable, amount: number): string | null {
  const lot = st.sale.lots[st.sale.at];
  if (!selling(st) || !lot) return 'Nothing is in the ring';
  if (lot.seller === s.id) return 'You are selling this one';
  if (st.sale.high?.stable === s.id) return 'You already have the high bid';
  if (amount < nextBid(st)) return 'Someone got there first';
  return cantBuy(st, s, st.horses[lot.horse]!, amount);
}
/** The hammer falls on the horse in the ring. */
export function hammer(st: Season) {
  const { sale } = st, lot = sale.lots[sale.at]!, h = st.horses[lot.horse]!;
  if (sale.high) {
    const s = stableOf(st, sale.high.stable)!;
    lot.sold = { to: s.id, for: sale.high.amount };
    buy(st, s, h, sale.high.amount);
    if (!lot.seller) st.news.unshift(`${h.life.name} went to ${s.name} for $${sale.high.amount.toLocaleString('en-US')}.`);
  } else {
    h.consigned = false;
    if (!lot.seller) h.place = 'racing'; // a little-known barn takes it
  }
  sale.high = null;
  sale.at++;
  st.ready = [];
}

// --- Claims ---

/** Claims go in secretly before the race. The old owner keeps the purse, and a draw settles a tie. */
export function settleClaims(st: Season, price: number) {
  const wanted = new Map<string, string[]>();
  for (const [s, h] of Object.entries(st.claims)) wanted.set(h, [...(wanted.get(h) ?? []), s]);
  for (const [id, by] of wanted) {
    const h = st.horses[id], left = by.filter((s) => h && !cantBuy(st, stableOf(st, s)!, h, price));
    if (!h || !left.length) continue;
    const s = stableOf(st, pick(st, left))!, from = stableOf(st, h.owner);
    pay(st, s, `Claimed ${h.life.name}`, -price);
    if (from) pay(st, from, `${h.life.name} was claimed`, price);
    hand(st, h, s);
    st.news.unshift(`${s.name} claimed ${h.life.name}${from ? ` from ${from.name}` : ''}.`);
  }
  st.claims = {};
}
