// A stable's own history, written as it happens, so that horses long gone can still be in the story at the end.
import type { Slot } from './calendar';
import { coatOf, type CoatColor, type Sex } from './life';
import { riderOf } from './people';
import { racesOf, stableOf, type GameHorse, type Season, type Stable } from './state';

/** One horse's time with one stable. */
export interface Star {
  name: string;
  coat: CoatColor;
  marks: number;
  sex: Sex;
  starts: number;
  wins: number;
  big: number;
  earned: number;
  /** Bred by this stable. */
  bred: boolean;
  sire: string;
  dam: string;
  hall: boolean;
}
/** A win worth telling people about. */
export interface Feat {
  year: number;
  week: number;
  horse: string;
  name: string;
  race: string;
  purse: number;
  odds: string;
  grade: number;
}
export interface Saga {
  /** Legend at the end of each year. */
  years: number[];
  stars: Record<string, Star>;
  feats: Feat[];
  /** For each other stable: how often a horse of ours finished ahead of one of theirs, and behind. */
  vs: Record<string, { ahead: number; behind: number }>;
  runs: number;
  wins: number;
  big: number;
  crowns: number;
  earned: number;
  foals: number;
  /** Wins with each jockey. */
  riders: Record<string, { name: string; wins: number }>;
}
export const newSaga = (): Saga => ({ years: [], stars: {}, feats: [], vs: {}, runs: 0, wins: 0, big: 0, crowns: 0, earned: 0, foals: 0, riders: {} });

const FEATS = 6;
const starOf = (st: Season, s: Stable, h: GameHorse): Star => (s.saga.stars[h.id] ??= {
  name: h.life.name, coat: coatOf(h.life.genes), marks: h.marks, sex: h.life.sex, starts: 0, wins: 0, big: 0, earned: 0, bred: h.breeder === s.id, sire: st.tree[h.sire]?.name ?? 'Unknown', dam: st.tree[h.dam]?.name ?? 'Unknown', hall: false,
});
const priceOf = (odds: string) => { const [a, b] = odds.split('-').map(Number) as [number, number]; return a / (b || 1); };

/** One finish, written in or taken out again. `placing.ts` calls it beside the sponsor's tally. */
export function record(st: Season, s: Stable, slot: Slot, h: GameHorse, at: number, won: number, sign: 1 | -1) {
  const star = starOf(st, s, h), card = racesOf(st)[slot], { year, week } = st.now, g = s.saga;
  star.earned += won * sign;
  g.earned += won * sign;
  if (at > 0) return;
  const big = card.prize === 'grand', gate = st.field[slot].indexOf(h.id), odds = st.odds[slot][gate] ?? '1-1';
  star.wins += sign; g.wins += sign;
  if (big) { star.big += sign; g.big += sign; }
  const seat = st.riders[slot][gate], who = riderOf(st, seat);
  if (seat && who.person) { const r = (g.riders[seat] ??= { name: who.name, wins: 0 }); r.wins += sign; }
  g.feats = g.feats.filter((f) => !(f.year === year && f.week === week && f.horse === h.id));
  if (sign > 0) {
    // A classic at any price, then a big upset, then a horse from home.
    const grade = { grand: 100, main: 45, minor: 20 }[card.prize] + Math.min(40, priceOf(odds) * 2) + (star.bred ? 25 : 0);
    g.feats = [...g.feats, { year, week, horse: h.id, name: h.life.name, race: card.name, purse: card.purse, odds, grade }].sort((a, b) => b.grade - a.grade).slice(0, FEATS);
  }
}
/** Who ran, and who beat whom, once for each race. */
export function meetings(st: Season, slot: Slot) {
  const order = st.finish[slot]!.map((id) => st.horses[id]).filter((h): h is GameHorse => !!h?.owner);
  order.forEach((h, i) => {
    const s = stableOf(st, h.owner)!;
    s.saga.runs++;
    starOf(st, s, h).starts++;
    order.forEach((o, j) => { if (o.owner === h.owner) return; const v = (s.saga.vs[o.owner!] ??= { ahead: 0, behind: 0 }); if (i < j) v.ahead++; else v.behind++; });
  });
}
/** The year closes: Legend is written down, and horses that never earned a thing are forgotten. */
export function closeYear(st: Season) {
  for (const s of st.stables) {
    s.saga.years.push(s.legend);
    for (const [id, x] of Object.entries(s.saga.stars)) if (!x.earned && st.horses[id]?.owner !== s.id) delete s.saga.stars[id];
  }
}

// --- The story at the end ---

export interface Recap {
  id: string;
  /** What kind of stable it turned out to be. */
  title: string;
  story: string;
  best: Star | null;
  /** The best horse it bred itself, with its parents. */
  homebred: Star | null;
  finest: Feat | null;
  rival: { name: string; color: string; ahead: number; behind: number } | null;
  rider: { name: string; wins: number } | null;
  years: number[];
  runs: number;
  wins: number;
  big: number;
  earned: number;
  foals: number;
  halls: number;
}
const by = (x: Star) => x.big * 400_000 + x.wins * 60_000 + x.earned;

export function recap(st: Season, s: Stable): Recap {
  const g = s.saga, stars = Object.values(g.stars).sort((a, b) => by(b) - by(a)), best = stars[0] ?? null, homebred = stars.find((x) => x.bred && x.starts) ?? null;
  const bredWins = stars.filter((x) => x.bred).reduce((n, x) => n + x.wins, 0), levels = Object.values(s.levels).reduce((a, b) => a + b, 0), longest = g.feats.filter((f) => priceOf(f.odds) >= 5).length;
  const met = Object.entries(g.vs).map(([id, v]) => ({ s: stableOf(st, id), ...v })).filter((v) => v.s);
  // The rival is the one it met most and settled least.
  const foe = met.sort((a, b) => b.ahead + b.behind - Math.abs(b.ahead - b.behind) * 0.7 - (a.ahead + a.behind - Math.abs(a.ahead - a.behind) * 0.7))[0];
  const top = [...st.stables].sort((a, b) => b.legend - a.legend), rank = top.indexOf(s), last = g.years.length > 3 ? (g.years[g.years.length - 1]! - g.years[Math.floor(g.years.length / 2) - 1]!) / Math.max(1, s.legend) : 0;
  const [title, story] = s.caught >= 2 ? ['The one with the asterisks', `The stewards caught it ${s.caught} times, and it kept coming back.`]
    : g.crowns ? ['Home of a crown', 'Three classics in one spring. Most stables never win one.']
    : g.wins >= 6 && bredWins >= g.wins * 0.45 ? ['The breeders', `${bredWins} of its ${g.wins} wins came from horses born in its own field.`]
    : rank === 0 ? ['The stable to beat', 'Everyone else spent ten years chasing it.']
    : last > 0.68 ? ['The late charge', 'Most of its Legend came in the second half.']
    : last && last < 0.32 ? ['The early leaders', 'It did its best work before the others had woken up.']
    : longest >= 3 ? ['The long shots', `It won ${longest} good races that nobody had it winning.`]
    : levels >= 24 ? ['The builders', 'Nobody has a finer place to keep a horse.']
    : g.big >= 2 ? ['The big-day stable', `It won ${g.big} of the biggest races there are.`]
    : g.wins < 5 ? ['The good sports', 'It paid its bills, fed its horses and shook every hand.']
    : ['The steady hands', `${g.runs} runners and ${g.wins} wins, and no fuss about any of it.`];
  return {
    id: s.id, title: title!, story: story!, best, homebred, finest: g.feats[0] ?? null, rival: foe ? { name: foe.s!.name, color: foe.s!.color, ahead: foe.ahead, behind: foe.behind } : null,
    rider: Object.values(g.riders).filter((r) => r.wins > 0).sort((a, b) => b.wins - a.wins)[0] ?? null, years: g.years, runs: g.runs, wins: g.wins, big: g.big, earned: g.earned, foals: g.foals, halls: stars.filter((x) => x.hall).length,
  };
}
