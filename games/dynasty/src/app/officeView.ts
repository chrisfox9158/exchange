// What a stable may see of its sponsor, the front office, and the business nobody talks about.
import { CHEATS, cantDope, heatOf, HEATS, priceFrom, risk, WARE, type Cheat, type Heat } from '../engine/shady';
import { goalWords, HOSTS_AT, reached, type Terms } from '../engine/sponsors';
import { horsesOf, type Season, type Stable } from '../engine/state';

export interface DealView {
  brand: string;
  terms: Terms;
  now: number;
  goal: string | null;
  then: number;
  legend: number;
  met: boolean;
  /** How far along the goal is, out of what it needs. */
  at: number;
  need: number;
}
export interface WareView {
  what: Cheat;
  name: string;
  does: string;
  catch: string;
  price: number;
  /** One in how many are caught, if the horse wins and if it doesn't. */
  win: number;
  lose: number;
  /** Which horses it could go to. */
  horses: { id: string; cant: string | null }[];
}
export interface OfficeView {
  deal: DealView | null;
  pitches: DealView[];
  /** Null until the front office is good enough to host a race. */
  host: { done: boolean; busy: boolean } | null;
  heat: Heat;
  heats: readonly Heat[];
  /** Ray is at the gate this week, or would come if called. */
  here: boolean;
  calls: boolean;
  wares: WareView[];
  tip: string | null;
  hint: string | null;
}
const oneIn = (p: number) => Math.max(1, Math.round(1 / Math.max(p, 0.001)));

export function officeView(st: Season, s: Stable): OfficeView {
  const show = (d: Stable['pitches'][number]): DealView => ({ brand: d.brand, terms: d.terms, now: d.now, goal: d.goal && goalWords(d.goal), then: d.then, legend: d.legend, met: d.met, at: d.goal ? Math.min(d.goal.need, s.deal === d ? reached(s) : 0) : 0, need: d.goal?.need ?? 0 });
  const ranch = st.now.step === 'ranch';
  return {
    deal: s.deal && show(s.deal), pitches: s.pitches.map(show), host: s.levels.office >= HOSTS_AT ? { done: s.hosted, busy: !!st.host } : null,
    heat: heatOf(s.heat), heats: HEATS, here: ranch && !!st.calls[s.id], calls: s.ray,
    wares: !ranch ? [] : CHEATS.flatMap((what) => {
      const price = priceFrom(st, s, what), [win, lose] = risk(st, s, what);
      return price === null ? [] : [{ what, name: WARE[what].name, does: WARE[what].does, catch: WARE[what].catch, price, win: oneIn(win), lose: oneIn(lose), horses: horsesOf(st, s.id, 'racing').map((h) => ({ id: h.id, cant: cantDope(st, h, what) })) }];
    }),
    tip: st.tips[s.id] ?? null, hint: ranch ? st.hints[s.id] ?? null : null,
  };
}
