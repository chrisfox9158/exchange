// Runs many races without a screen and prints what matters for balance.
//   npm run simulate:dynasty -- 300
import { CIRCUIT, layoutOf, type TrackId } from '../engine/circuit';
import { DRY, type Ground } from '../engine/conditions';
import { fillField, PICKS } from '../engine/names';
import { apply, behind, clock, LENGTH, order, rideView, SETTLE, startRace, togo, type Horse, type RaceState, type Style } from '../engine/race';
import { nextRandom } from '@shared/rng';
import { mood, ride, type RiderMood } from './rider';

/** Ways a person might ride, for comparing. */
export type Plan = 'cpu' | 'hands off' | 'good' | 'greedy' | 'wide';

export function runRace(id: TrackId, field: Horse[], seed: number, plans: (Plan | undefined)[] = [], on: Ground = DRY): { st: RaceState; places: number[]; margins: number[]; mid: number } {
  let st = startRace(layoutOf(id), field, seed, [], on);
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

if (process.argv[1]?.endsWith('simulate.ts')) {
  const part = process.argv[3]; // 'field' or 'rides', to run the halves side by side
  const n = Number(process.argv[2] ?? 150);
  const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
  if (part !== 'rides') for (const m of CIRCUIT) {
    const wins: Record<string, number> = {};
    const runs: Record<string, number> = {};
    const time: number[] = [], second: number[] = [], last: number[] = [], mid: number[] = [];
    for (let i = 0; i < n; i++) {
      const { field } = fillField([], i * 977 + 13);
      const r = runRace(m.id, field, i * 31 + 7);
      field.forEach((h, g) => {
        runs[h.style] = (runs[h.style] ?? 0) + 1;
        if (r.places[g] === 1) wins[h.style] = (wins[h.style] ?? 0) + 1;
      });
      const g1 = r.places.indexOf(1);
      time.push(r.st.runners[g1]!.finish!);
      second.push(r.margins[r.places.indexOf(2)]!);
      last.push(Math.max(...r.margins));
      mid.push(r.mid);
    }
    const styles = (['front', 'stalker', 'midpack', 'closer'] as Style[]).map((s) => `${s} ${Math.round(((wins[s] ?? 0) / (runs[s] ?? 1)) * 100)}%`).join(', ');
    console.log(`${m.track.padEnd(17)} wins ${clock(avg(time))} (${clock(Math.min(...time))}-${clock(Math.max(...time))}), won by ${avg(second).toFixed(1)}, last beaten ${avg(last).toFixed(1)}, spread at halfway ${avg(mid).toFixed(1)}; ${styles}`);
  }
  // How much the ride is worth: the same horse and rivals, ridden four ways.
  if (part !== 'field') for (const pick of PICKS) {
    const row: string[] = [];
    for (const plan of ['cpu', 'hands off', 'good', 'greedy', 'wide'] as Plan[]) {
      const p: number[] = [], l: number[] = [];
      for (let i = 0; i < n; i++) {
        const { field } = fillField([{ ...pick, owner: 'x' }], i * 77 + 5);
        const g = field.findIndex((h) => h.owner);
        const r = runRace(CIRCUIT[i % 6]!.id, field, i * 19 + 3, field.map((_, k) => (k === g ? plan : undefined)));
        p.push(r.places[g]!);
        l.push(r.margins[g]!);
      }
      row.push(`${plan} ${avg(p).toFixed(1)} (${Math.round((p.filter((x) => x === 1).length / n) * 100)}% wins, ${avg(l).toFixed(1)} back)`);
    }
    console.log(pick.style.padEnd(8), row.join(' | '));
  }
}
