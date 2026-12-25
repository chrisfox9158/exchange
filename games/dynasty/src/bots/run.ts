// Runs one race without a screen: for balance work, tests, and the minor race of each week.
import { layoutOf, type TrackId } from '../engine/circuit';
import { DRY, type Ground } from '../engine/conditions';
import { apply, behind, LENGTH, order, rideView, SETTLE, startRace, togo, type Horse, type RaceState } from '../engine/race';
import type { Layout } from '../engine/track';
import { nextRandom } from '@shared/rng';
import { mood, ride, type RiderMood } from './rider';

/** Ways a person might ride, for comparing. */
export type Plan = 'cpu' | 'hands off' | 'good' | 'greedy' | 'wide';

export function runRace(where: TrackId | Layout, field: Horse[], seed: number, plans: (Plan | undefined)[] = [], on: Ground = DRY): { st: RaceState; places: number[]; margins: number[]; mid: number } {
  let st = startRace(typeof where === 'string' ? layoutOf(where) : where, field, seed, [], on);
  let s = seed ^ 0x5bd1;
  const random = () => {
    const r = nextRandom(s);
    s = r.seed;
    return r.value;
  };
  const moods: RiderMood[] = field.map((h) => mood(h, random));
  let mid = 0;
  for (let n = 0; n < 30 * 220 && st.finished < 8; n++) {
    st = apply(st, { type: 'tick' }).state;
    if (n % 3) continue;
    st.runners.forEach((r, g) => {
      if (r.finish !== null) return;
      const plan = plans[g] ?? 'cpu';
      const v = rideView(st, g);
      if (plan === 'hands off') return;
      let a = ride(v, moods[g]!, r.style);
      if (plan === 'good') a = { reins: v.togo > 700 && v.togo < 1050 && v.me.covered, whip: (st.t > 0.4 && st.t < SETTLE) || (v.togo < 300 - (6 - v.me.whips) * 40 && !v.me.boxed && st.t > 2) };
      if (plan === 'greedy') a = { reins: false, whip: st.t > 2 && v.me.stamina > 0 };
      if (a.reins !== r.reins || plan === 'wide') st = apply(st, { type: 'ride', gate: g, steer: plan === 'wide' && r.lane < 7 ? 1 : 0, reins: a.reins }).state;
      if (a.whip) st = apply(st, { type: 'whip', gate: g }).state;
    });
    const lead = st.runners[order(st)[0]!]!;
    if (!mid && togo(st, lead) < st.layout.distance / 2) mid = Math.max(...st.runners.map((r) => (lead.s - r.s) / LENGTH));
  }
  return { st, places: st.runners.map((r) => r.place ?? 9), margins: st.runners.map((_, g) => behind(st, g)), mid };
}
