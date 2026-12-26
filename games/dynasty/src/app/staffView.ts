// What a stable may see of jockeys and trainers. Its own show their skill as a number, everyone else a letter.
import type { Slot } from '../engine/calendar';
import type { Tier } from '../engine/life';
import { CRAFT, DAY_SKILL, feels, GIFT, NATURE, rides, SEAT, staffOf, WAY, type Craft, type Feels, type Person, type Role, type Way } from '../engine/people';
import type { Gift, Style } from '../engine/horse';
import { horsesOf, stableOf, type Season, type Stable } from '../engine/state';
import { lateFee, stillHere, visitWords, wants, type Says } from '../engine/staff';

export interface Fact {
  name: string;
  does: string;
}
export interface PersonView {
  id: string;
  role: Role;
  name: string;
  letter: Tier;
  /** Only for this stable's own people. */
  skill: number | null;
  gift: Fact;
  way: Fact;
  nature: Fact;
  feels: Feels;
  /** "4th season", "Newcomer" or "Last season". */
  career: string;
  hurt: string | null;
  boss: { id: string; name: string; color: string } | null;
  /** What they would ask of this stable for a year, and for what is left of this one. */
  asks: number;
  late: number;
  record: string;
  purse: number;
  asked: boolean;
  fed: boolean;
  /** This stable's horses, how well they know each, and how a jockey would ride it. */
  horses: { id: string; name: string; says: string; skill: number; known: boolean }[];
  bid: number | null;
  /** What a great bunkhouse heard about a newcomer. */
  tip: string | null;
}
export interface Door extends Says {
  who: string;
}
export interface RideOut {
  name: string;
  skill: number;
  why: string;
  hired: boolean;
}
export interface SignedView {
  id: string;
  name: string;
  role: Role;
  letter: Tier;
  gift: string;
  to: { name: string; color: string } | null;
  for: number;
  note: string;
}

export const gradeOf = (skill: number): Tier => (skill >= 90 ? 'S' : skill >= 84 ? 'A' : skill >= 78 ? 'B' : skill >= 72 ? 'C' : skill >= 66 ? 'D' : 'F');
const nth = (n: number) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`;
const careerOf = (p: Person) => (p.left === 1 ? 'Last season' : p.years === 0 ? 'Newcomer' : `${nth(p.years + 1)} season`);
const why = (r: ReturnType<typeof rides>) => [r.bond && `knows it, +${r.bond}`, r.suits && `its style suits, +${r.suits}`, r.calms && `calms it, +${r.calms}`].filter(Boolean).join('. ');
export const talentOf = (p: Person): Fact => (p.role === 'jockey' ? GIFT[p.gift as Gift] : CRAFT[p.gift as Craft]);

export function cardFor(st: Season, s: Stable, p: Person): PersonView {
  const own = p.boss === s.id, boss = stableOf(st, p.boss), jockey = p.role === 'jockey';
  return {
    id: p.id, role: p.role, name: p.name, letter: gradeOf(p.skill), skill: own ? p.skill : null, gift: talentOf(p), way: jockey ? SEAT[p.way as Style] : WAY[p.way as Way], nature: NATURE[p.nature],
    feels: feels(p, s.id), career: careerOf(p), hurt: p.banned ? `Suspended, back in ${p.banned === 1 ? 'a week' : `${p.banned} weeks`}` : p.hurt ? `Hurt, back in ${p.hurt === 1 ? 'a week' : `${p.hurt} weeks`}` : null, boss: boss ? { id: boss.id, name: boss.name, color: boss.color } : null, asks: wants(st, p, s), late: lateFee(st, p, s),
    record: p.starts ? `${p.starts} ${p.starts === 1 ? 'race' : 'races'}, ${p.wins} ${p.wins === 1 ? 'win' : 'wins'}` : 'No races yet', purse: p.purse, asked: p.asked, fed: p.fed,
    horses: !own ? [] : horsesOf(st, s.id, 'racing').map((h) => {
      const n = p.knows[h.id] ?? 0;
      return { id: h.id, name: h.life.name, skill: rides(p, h).skill, known: n > 0, says: jockey ? (n ? `${n} ${n === 1 ? 'race' : 'races'} together` : 'Never ridden it') : n ? `${n} ${n === 1 ? 'week' : 'weeks'} together` : 'New to it' };
    }),
    bid: (st.bids[s.id] ?? []).find((b) => b.who === p.id)?.amount ?? null,
    tip: st.eyes[s.id] === p.id ? (p.best >= 88 ? 'Your bunkhouse hears this one could be great.' : p.best >= 80 ? 'Your bunkhouse hears this one will be good.' : 'Your bunkhouse hears nothing special.') : null,
  };
}
export function doorstep(st: Season, s: Stable): Door | null {
  const v = st.visits[s.id];
  return v && stillHere(st, s, v) ? { who: v.who, ...visitWords(st, v) } : null;
}
/** The same rule the gate uses: the best jockey takes the main race unless told otherwise. */
export function ridesOut(st: Season, s: Stable): Record<Slot, RideOut | null> {
  const own = staffOf(st, s.id, 'jockey').filter((p) => !p.hurt), out: Record<Slot, RideOut | null> = { main: null, minor: null };
  for (const slot of (st.switched.includes(s.id) ? ['minor', 'main'] : ['main', 'minor']) as Slot[]) {
    const h = st.horses[st.wants[s.id]?.[slot] ?? ''];
    if (!h) continue;
    const p = own.shift(), r = p && rides(p, h);
    out[slot] = p && r ? { name: p.name, skill: r.skill, why: why(r), hired: true } : { name: 'A day rider', skill: DAY_SKILL, why: '', hired: false };
  }
  return out;
}
/** Signing Day's news, as far as the TV has told it. */
export const signings = (st: Season, shown: number): SignedView[] =>
  st.signed.slice(0, shown).flatMap((x) => {
    const p = st.people.find((q) => q.id === x.who), to = stableOf(st, x.to), was = stableOf(st, x.was);
    const note = to && to === was ? 'Stays on' : to && was ? `Leaves ${was.name}` : to ? (x.offers > 1 ? `Chose from ${x.offers} offers` : 'Takes the job') : `Leaves ${was?.name ?? ''} without a job`;
    return p ? [{ id: p.id, name: p.name, role: p.role, letter: gradeOf(p.skill), gift: talentOf(p).name, to: to ? { name: to.name, color: to.color } : null, for: x.for, note }] : [];
  });
