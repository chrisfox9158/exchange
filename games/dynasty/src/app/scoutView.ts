// What a stable may see of its scouting: what each report said, who is out, and who has been looking back.
import { LEGS } from '../engine/health';
import type { Abilities } from '../engine/horse';
import type { Bloom } from '../engine/life';
import { atOnce, cantScout, facts, freeTrips, SHUT, tripCost, type Report } from '../engine/scouting';
import { yearName } from '../engine/calendar';
import { year as is } from '../engine/headlines';
import { stableOf, type GameHorse, type Season, type Stable } from '../engine/state';

/** Real numbers for someone else's horse, from a scout or from its owner. */
export interface ReportView {
  /** "Your scout, week 2" or "From its owner". */
  from: string;
  now: Abilities;
  temper: string;
  mud: string;
  habits: string;
  /** "Fresh, sound". */
  body: string;
  /** Only a scout will guess at these. */
  prime: string | null;
  bloom: string | null;
  gives: string | null;
}
export interface Sending {
  /** What the trip costs, or 0 for a free one. */
  cost: number;
  cant: string | null;
  out: boolean;
  /** The report comes back on the spot. */
  now: boolean;
}
export interface ScoutsView {
  free: number;
  cost: number;
  shut: boolean;
  shutCost: number;
  /** Notes for the map: who was seen looking, and scouts who came back with nothing. */
  notes: string[];
  /** Horses with a report written since last week. */
  fresh: string[];
  stables: { id: string; name: string; color: string; out: boolean; cant: string | null; watched: { when: string; bag: boolean; horses: { name: string; says: string; bad: boolean }[] } | null }[];
}
const BLOOM: Record<Bloom, string> = { early: 'Early, and fades early', normal: 'At the usual age', late: 'Late, and lasts longer' };
const range = ([a, b]: Report['prime']) => (a === b ? a : `${a} to ${b}`);

export function reportOn(st: Season, s: Stable, h: GameHorse): ReportView | null {
  const r = s.reports[h.id], printed = is(st, 'form') && h.life.age > 1, open = (h.books && h.owner) || printed;
  if (!r && !open) return null;
  const x = open ? facts(st, h) : r!;
  const when = x.year === st.now.year ? (x.week ? `week ${x.week}` : 'before the sale') : yearName(x.year);
  return {
    from: printed && !r ? 'From The Backstretch' : open && !printed ? 'From its owner' : `Your scout, ${when}`, now: x.now, temper: x.temper, mud: x.mud, habits: x.habits, body: `${x.shape}, ${LEGS[x.legs].toLowerCase()}`,
    prime: r ? range(r.prime) : null, bloom: r ? BLOOM[r.bloom] : null, gives: r?.gives ?? null,
  };
}
export const sendingTo = (st: Season, s: Stable, h: GameHorse): Sending => ({ cost: tripCost(s), cant: cantScout(st, s, { horse: h }), out: s.trips.some((t) => t.horse === h.id), now: atOnce(st, h) });

export function scoutsView(st: Season, s: Stable): ScoutsView {
  const { year, week } = st.now, spotted = st.spotted[s.id];
  return {
    free: freeTrips(s), cost: tripCost(s), shut: s.shut, shutCost: SHUT, notes: [...s.turned, ...(spotted ? [spotted] : [])],
    fresh: Object.entries(s.reports).filter(([id, r]) => r.year === year && r.week === week && st.now.step === 'ranch' && st.horses[id]).map(([id]) => id),
    stables: st.stables.filter((o) => o !== s).map((o) => {
      const w = s.watched[o.id];
      return {
        id: o.id, name: o.name, color: o.color, out: s.trips.some((t) => t.stable === o.id), cant: cantScout(st, s, { stable: stableOf(st, o.id) }),
        watched: w ? { when: w.week === week ? 'This week' : `Week ${w.week}`, bag: w.bag, horses: w.horses.map((x) => ({ name: x.name, says: `${x.shape}, ${LEGS[x.legs].toLowerCase()}`, bad: x.legs > 0 || x.shape === 'Tired' || x.shape === 'Exhausted' })) } : null,
      };
    }),
  };
}
