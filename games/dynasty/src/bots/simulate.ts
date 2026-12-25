// Runs many races without a screen and prints what matters for balance.
//   npm run simulate:dynasty -- 300
import { CIRCUIT } from '../engine/circuit';
import { fillField, PICKS } from '../engine/names';
import { clock, type Style } from '../engine/race';
import { runRace, type Plan } from './run';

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
