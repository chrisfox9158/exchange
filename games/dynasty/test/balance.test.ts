import { describe, expect, it } from 'vitest';
import { opened } from './helpers';
import { doorstep } from '../src/app/staffView';
import { computers, gather, runSale } from '../src/bots/season';
import { taxOn, type Slot } from '../src/engine/calendar';
import { roll } from '../src/engine/dice';
import { ABILITIES } from '../src/engine/horse';
import { raceDay } from '../src/engine/life';
import { selling } from '../src/engine/market';
import { predict } from '../src/engine/predict';
import { apply, horsesOf, newSeason, stableOf, type Season } from '../src/engine/season';

const stables = (n: number, cpu: boolean) => Array.from({ length: n }, (_, i) => ({ id: `s${i}`, name: `Stable ${i}`, owner: `P${i}`, color: 'green', cpu }));

describe('a year of racing stays a contest', () => {
  it('lets the favorite win a season race about four times in ten, and computers run in every kind of race', async () => {
    let races = 0, won = 0;
    const ran: Record<string, number> = {};
    for (let g = 0; g < 3; g++) {
      let st = newSeason(stables(6, true), g * 131 + 7);
      while (st.now.year < 6) {
        if (st.now.step === 'auction') await new Promise((done) => setTimeout(done)); // lets the test runner report back
        if (st.now.step === 'race') for (const slot of ['minor', 'main'] as Slot[]) {
          const { field, layout, ground } = gather(st, slot), f = predict(field, layout, ground), d = { seed: st.seed ^ (slot === 'main' ? 3 : 5) };
          const order = st.field[slot].map((id, i) => ({ id, chance: f[i]!.chance, k: -Math.log(Math.max(1e-9, roll(d))) / f[i]!.chance })).sort((a, b) => a.k - b.k);
          races++;
          won += +(order[0]!.chance === Math.max(...order.map((x) => x.chance)));
          ran[slot + st.now.week] = (ran[slot + st.now.week] ?? 0) + st.field[slot].filter((id) => st.horses[id]!.owner).length;
          st = apply(st, { type: 'finish', slot, order: order.map((x) => x.id) }).state;
        } else st = computers(st);
        st = apply(st, { type: 'next' }).state;
        if (selling(st)) st = apply(computers(runSale(st)), { type: 'next' }).state;
      }
    }
    expect(won / races).toBeGreaterThan(0.34);
    expect(won / races).toBeLessThan(0.52);
    for (const n of Object.values(ran)) expect(n / 15).toBeGreaterThan(0.4);
    expect(ran.minor6! / 15).toBeGreaterThan(2);
  }, 180_000);

  it('brings horses closer on race day, but takes tiredness in full', () => {
    const st = opened(stables(2, false), 4), { life } = horsesOf(st, 's0')[0]!;
    const good = { ...life, genes: { ...life.genes, abilities: Object.fromEntries(ABILITIES.map((k) => [k, life.genes.abilities[k].map((n) => n + 10)])) as typeof life.genes.abilities } };
    const speed = (l: typeof life) => raceDay(l, null, 75).speed;
    expect(speed(good) - speed(life)).toBeCloseTo(5, 5);
    expect(speed({ ...life, condition: 85 }) - speed({ ...life, condition: 65 })).toBeCloseTo(2, 5);
  });
});

describe('money', () => {
  it('taxes everyone on what they made that year, in brackets, and never on savings', () => {
    expect([-5_000, 0, 100_000, 400_000, 1_000_000].map(taxOn)).toEqual([0, 0, 10_000, 70_000, 250_000]);
    let st = opened(stables(2, false), 4);
    st = structuredClone(st);
    st.now = { year: 1, week: 6, step: 'ceremony' };
    Object.assign(stableOf(st, 's0')!, { opened: 900_000, cash: 1_000_000 });
    Object.assign(stableOf(st, 's1')!, { opened: 200_000, cash: 90_000 });
    const next = apply(st, { type: 'next' }).state;
    expect([stableOf(next, 's0')!.cash, stableOf(next, 's1')!.cash]).toEqual([990_000, 90_000]);
    expect(stableOf(next, 's0')!.book.at(-1)!.what).toBe('Taxes');
  });
});

it('ends a visit about a horse once the horse is sold', () => {
  let st: Season = structuredClone(opened(stables(2, false), 4));
  st = apply(st, { type: 'next' }).state;
  while (selling(st)) st = apply(st, { type: 'hammer' }).state;
  while (st.now.step !== 'ranch') st = apply(st, { type: 'next' }).state;
  st = structuredClone(st);
  const h = horsesOf(st, 's0', 'racing')[0]!, who = st.people[0]!;
  st.visits.s0 = { kind: 'rest', who: who.id, horse: h.id } as Season['visits'][string];
  expect(doorstep(st, stableOf(st, 's0')!)).not.toBeNull();
  st = apply(st, { type: 'sell', stable: 's0', horse: h.id }).state;
  expect(horsesOf(st, 's0').some((x) => x.id === h.id)).toBe(false);
  expect(doorstep(st, stableOf(st, 's0')!)).toBeNull();
});
