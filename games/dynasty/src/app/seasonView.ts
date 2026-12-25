// What one stable may see of the season: everything about itself, and only the public side of others.
import { cardsOf, type Moment, type RaceCard, type Slot } from '../engine/calendar';
import { ABILITIES, QUIRK_NAMES, TEMPER_NAMES, wetName, type Abilities } from '../engine/horse';
import { abilitiesNow, bestAt, coatOf, overall, quirksOf, shapeOf, tierOf, type Shape, type Tier } from '../engine/life';
import { STYLE_NAMES } from '../engine/names';
import { barred, horsesOf, onBye, stableOf, standings, type GameHorse, type Job, type Line, type Season } from '../engine/season';

export interface HorseView {
  id: string;
  name: string;
  about: string;
  /** What working with it has shown so far. */
  ways: string;
  best: string;
  abilities: Abilities;
  shape: Shape;
  job: Job;
  record: string;
  retired: boolean;
  colt: boolean;
  gelding: boolean;
  /** Why it can't run in each of this week's races, or null when it can. */
  barred: Record<Slot, string | null>;
}
export interface RivalHorse {
  name: string;
  about: string;
  tier: Tier;
  record: string;
}
export interface SeasonView {
  now: Moment;
  over: boolean;
  cards: Record<Slot, RaceCard>;
  me: { id: string; name: string; cash: number; legend: number; place: number; stalls: { racing: number; breeding: number }; horses: HorseView[]; book: Line[]; wants: Record<Slot, string | null>; vote: boolean; ready: boolean; bye: number | null; onBye: boolean };
  table: { id: string; name: string; owner: string; color: string; legend: number; ready: boolean; horses: RivalHorse[] }[];
  rain: number;
  riding: boolean;
  racing: boolean;
  left: number | null;
  news: string[];
}

const COATS = { bay: 'bay', darkbay: 'dark bay', black: 'black', chestnut: 'chestnut', liver: 'liver chestnut', grey: 'gray' };
const about = (h: GameHorse) => `${h.life.age}-year-old ${COATS[coatOf(h.life.genes)]} ${h.life.age >= 5 && h.life.sex !== 'gelding' ? (h.life.sex === 'colt' ? 'horse' : 'mare') : h.life.sex}`;
const record = (h: GameHorse) => (h.record.starts ? `${h.record.starts} ${h.record.starts === 1 ? 'start' : 'starts'}, ${h.record.wins} ${h.record.wins === 1 ? 'win' : 'wins'}` : 'Unraced');
/** Quarter-mile steps read the way racing people say them. */
const span = ([a, b]: [number, number]) => {
  const say = (m: number) => (m < 0.9375 ? `${Math.round(m * 8)} furlongs` : ['1 mile', '1 1/8 miles', '1 1/4 miles', '1 3/8 miles', '1 1/2 miles'][Math.min(4, Math.round((m - 1) * 8))]!);
  return `${say(a)} to ${say(b)}`;
};

function mine(st: Season, h: GameHorse): HorseView {
  const a = abilitiesNow(h.life);
  for (const k of ABILITIES) a[k] = Math.round(a[k]);
  const g = h.life.genes, known = h.life.seasoning;
  const ways = [STYLE_NAMES[g.style[0]], known >= 0.05 ? TEMPER_NAMES[g.temper[0]] : null, known >= 0.12 ? wetName((g.wet[0] + g.wet[1]) / 2) : null, ...(known >= 0.18 ? quirksOf(g).map((q) => QUIRK_NAMES[q]) : [])].filter(Boolean);
  return {
    id: h.id, name: h.life.name, about: about(h), ways: `${ways.join('. ')}.${known < 0.18 ? ' More to learn about this one.' : ''}`, best: span(bestAt(a)), abilities: a, shape: shapeOf(h.life.condition), job: h.job,
    record: record(h), retired: h.place === 'breeding', colt: h.life.sex === 'colt', gelding: h.life.sex === 'gelding', barred: { main: barred(st, h, 'main'), minor: barred(st, h, 'minor') },
  };
}

export function seasonView(st: Season, id: string, { left, racing }: { left: number | null; racing: boolean }): SeasonView {
  const s = stableOf(st, id)!;
  const order = standings(st);
  return {
    now: st.now, over: st.over, cards: cardsOf(st.now.week),
    me: {
      id, name: s.name, cash: s.cash, legend: s.legend, place: order.indexOf(s) + 1, stalls: s.stalls, horses: horsesOf(st, id).map((h) => mine(st, h)), book: [...s.book].reverse().slice(0, 14),
      wants: st.wants[id] ?? { main: null, minor: null }, vote: st.votes[id] ?? true, ready: st.ready.includes(id), bye: s.bye, onBye: onBye(st, s),
    },
    table: order.map((o) => ({
      id: o.id, name: o.name, owner: o.owner, color: o.color, legend: o.legend, ready: st.ready.includes(o.id),
      horses: o.id === id ? [] : horsesOf(st, o.id).map((h) => ({ name: h.life.name, about: `${about(h)}. ${STYLE_NAMES[h.life.genes.style[0]]}`, tier: tierOf(overall(h.life), h.life.age), record: record(h) })),
    })),
    rain: st.rain, riding: st.riding, racing, left, news: st.news,
  };
}
