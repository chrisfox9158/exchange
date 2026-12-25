import { describe, expect, it } from 'vitest';
import { opened } from './helpers';
import { bidFor } from '../src/bots/stable';
import { runSale } from '../src/bots/season';
import { FOAL_WEEK, kinship, studs } from '../src/engine/breeding';
import type { Step } from '../src/engine/calendar';
import { ABILITIES } from '../src/engine/horse';
import { newHorse, newSires } from '../src/engine/generator';
import { LONGEST } from '../src/engine/horseNames';
import { afterWeek, FAVORITE, FEEDS, likes, promise } from '../src/engine/life';
import { appraise, nextBid, quickPrice, selling } from '../src/engine/market';
import { add, apply, HALL_LEGEND, horsesOf, newSeason, stableOf, type Season, type SeasonAction } from '../src/engine/season';

const people = (n: number, cpu = false) => Array.from({ length: n }, (_, i) => ({ id: `s${i}`, name: `Stable ${i}`, owner: `P${i}`, color: 'green', cpu }));
const fresh = (n = 3, seed = 11) => opened(people(n), seed);
const act = (st: Season, ...as: SeasonAction[]) => as.reduce((s, a) => apply(s, a).state, st);
const why = (st: Season, a: SeasonAction) => apply(st, a).events.flatMap((e) => (e.type === 'refused' ? [e.why] : []))[0];
const to = (st: Season, step: Step, week = st.now.week): Season => {
  for (let i = 0; i < 400 && !(st.now.step === step && st.now.week === week); i++) {
    if (st.now.step === 'race') st = act(st, { type: 'finish', slot: 'main', order: st.field.main }, { type: 'finish', slot: 'minor', order: st.field.minor });
    st = act(st, { type: selling(st) ? 'hammer' : 'next' });
  }
  return st;
};
const cash = (st: Season, id = 's0') => stableOf(st, id)!.cash;
/** A horse of this stable's with its sex and age set for the test. */
const mare = (st: Season, id = 's0') => horsesOf(st, id).find((h) => h.life.sex === 'filly')!;
const colt = (st: Season, id = 's0') => horsesOf(st, id).find((h) => h.life.sex === 'colt')!;

describe('the horse generator', () => {
  const d = { seed: 5 }, sires = newSires(d), taken = new Set<string>();
  const all = (['cheap', 'plain', 'good', 'star'] as const).map((grade) => Array.from({ length: 150 }, () => { const h = newHorse(d, sires, taken, { age: 3, grade }); taken.add(h.life.name); return h; }));
  it('never repeats a name or makes one too long', () => {
    const names = all.flat().map((h) => h.life.name);
    expect(new Set(names).size).toBe(names.length);
    expect(Math.max(...names.map((n) => n.length))).toBeLessThanOrEqual(LONGEST);
  });
  it('makes each grade better than the last, with overlap', () => {
    const p = all.map((g) => g.map((h) => promise(h.life)).sort((a, b) => a - b));
    for (let i = 1; i < 4; i++) expect(p[i]![75]!).toBeGreaterThan(p[i - 1]![75]! + 3);
    expect(p[1]![5]!).toBeLessThan(p[0]![145]!);
  });
  it('gives a family the strengths its sire is known for', () => {
    const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    // Each foal's ability against its own average, since some sires are better all round. Over every sire, the first
    // thing he is known for should show.
    const above = sires.flatMap((x) => all[1]!.filter((h) => h.sire === x.id).map((h) => { const both = (a: (typeof ABILITIES)[number]) => h.life.genes.abilities[a][0] + h.life.genes.abilities[a][1]; return both(x.known[0]) - mean(ABILITIES.map(both)); }));
    expect(above.length).toBeGreaterThan(50);
    expect(mean(above)).toBeGreaterThan(2);
  });
});

describe('feed', () => {
  it('helps condition most when it is the favorite', () => {
    const l = { ...mare(fresh()).life, condition: 30 };
    const fav = likes(l.genes), other = FEEDS.find((f) => f !== fav)!;
    const swap = { ...l, genes: { ...l.genes, feed: [other, other] as [typeof other, typeof other] } };
    expect(afterWeek(l, 'rest', [], false, fav).condition - afterWeek(swap, 'rest', [], false, fav).condition).toBeCloseTo(FAVORITE);
  });
  it('is paid for every week, and remembers what was tried', () => {
    let st = to(fresh(), 'ranch', 1);
    const h = mare(st).id, plain = cash(act(st, { type: 'next' }));
    st = act(st, { type: 'feed', stable: 's0', horse: h, feed: 'mash' }, { type: 'next' });
    expect(plain - cash(st)).toBe(1_000);
    expect(st.horses[h]!.tried).toContain('mash');
  });
});

describe('the auction', () => {
  const open = () => act(fresh(), { type: 'next' });
  it('sells eight horses one at a time, and each to the highest bid', () => {
    let st = open();
    expect(st.sale.lots).toHaveLength(8);
    const lot = st.sale.lots[0]!;
    st = act(st, { type: 'bid', stable: 's0', lot: 0, amount: lot.start });
    expect(why(st, { type: 'bid', stable: 's0', lot: 0, amount: nextBid(st) })).toMatch(/already/);
    expect(why(st, { type: 'bid', stable: 's1', lot: 0, amount: lot.start })).toMatch(/first/);
    const price = nextBid(st);
    st = act(st, { type: 'bid', stable: 's1', lot: 0, amount: price }, { type: 'hammer' });
    expect(st.horses[lot.horse]!).toMatchObject({ owner: 's1', place: 'racing' });
    expect(cash(st, 's1')).toBe(200_000 - price);
    expect(cash(st)).toBe(200_000);
    expect(why(st, { type: 'bid', stable: 's0', lot: 0, amount: 90_000 })).toMatch(/already sold/);
  });
  it('never lets a stable bid money it doesn’t have, or past its stalls', () => {
    const st = open();
    expect(why(st, { type: 'bid', stable: 's0', lot: 0, amount: 900_000 })).toMatch(/cash/);
    for (let i = 0; i < 2; i++) add(st, 's0', { age: 4 });
    expect(why(st, { type: 'bid', stable: 's0', lot: 0, amount: 100_000 })).toMatch(/stall/);
  });
  it('keeps a horse in the catalogue out of any other deal', () => {
    let st = to(fresh(), 'ranch', 1);
    const h = colt(st).id;
    st = to(act(st, { type: 'consign', stable: 's0', horse: h, on: true }), 'auction', 0);
    expect(why(st, { type: 'sell', stable: 's0', horse: h })).toMatch(/tonight/);
  });
  it('can’t be skipped while a horse is in the ring', () => {
    const st = open();
    expect(act(st, { type: 'next' })).toBe(st);
  });
  it('ends when computers run out of nerve, with nobody in debt', () => {
    const st = runSale(act(opened(people(6, true), 3), { type: 'next' }));
    expect(st.sale.at).toBe(8);
    expect(st.sale.lots.some((l) => l.sold)).toBe(true);
    for (const s of st.stables) expect(s.cash).toBeGreaterThan(0);
    expect(bidFor(st, 's0')).toBeNull();
  });
  it('pays a stable for a horse it sent to the sale', () => {
    let st = to(fresh(), 'ranch', 1);
    const h = colt(st).id;
    st = act(st, { type: 'consign', stable: 's0', horse: h, on: true });
    st = act(to(st, 'auction', 0), { type: 'next' });
    while (st.sale.lots[st.sale.at]!.horse !== h) st = act(st, { type: 'hammer' });
    expect(why(st, { type: 'bid', stable: 's0', lot: st.sale.at, amount: nextBid(st) })).toMatch(/selling/);
    const was = cash(st), price = nextBid(st);
    stableOf(st, 's1')!.cash = 500_000;
    st = act(st, { type: 'bid', stable: 's1', lot: st.sale.at, amount: price }, { type: 'hammer' });
    expect(cash(st) - was).toBe(price);
    expect(st.horses[h]!.owner).toBe('s1');
  });
});

describe('the sale barn', () => {
  it('sells at the price shown, and buys back for less than a horse is worth', () => {
    let st = to(fresh(), 'ranch', 1);
    stableOf(st, 's0')!.cash = 2_000_000;
    const h = Object.values(st.horses).find((x) => !x.owner && x.asking !== null)!;
    const price = h.asking!;
    st = act(st, { type: 'buy', stable: 's0', target: h.id });
    expect(cash(st)).toBe(2_000_000 - price);
    expect(why(st, { type: 'buy', stable: 's1', target: h.id })).toMatch(/sold/);
    const back = quickPrice(st, st.horses[h.id]!);
    expect(back).toBeLessThan(appraise(st, st.horses[h.id]!));
    st = act(st, { type: 'sell', stable: 's0', horse: h.id });
    expect(cash(st)).toBe(2_000_000 - price + back);
    expect(st.horses[h.id]!.owner).toBeNull();
  });
  it('gives a stable with nothing left a horse on credit', () => {
    let st = to(fresh(), 'ranch', 1);
    for (const h of horsesOf(st, 's0')) st = act(st, { type: 'sell', stable: 's0', horse: h.id });
    stableOf(st, 's0')!.cash = -50_000;
    st = act(st, { type: 'buyPlain', stable: 's0', age: 3 });
    expect(horsesOf(st, 's0')).toHaveLength(1);
    expect(why(st, { type: 'buyPlain', stable: 's0', age: 3 })).toMatch(/cash/);
  });
  it('passes offers between stables only when the owner says yes', () => {
    let st = to(fresh(), 'ranch', 1);
    const h = colt(st, 's1').id;
    st = act(st, { type: 'offer', stable: 's0', target: h, amount: 60_000 });
    expect(why(st, { type: 'answer', stable: 's2', horse: h, from: 's0', yes: true })).toMatch(/isn’t yours/);
    const no = act(st, { type: 'answer', stable: 's1', horse: h, from: 's0', yes: false });
    expect(no.horses[h]!.owner).toBe('s1');
    expect(no.offers).toHaveLength(0);
    const was = [cash(st), cash(st, 's1')];
    st = act(st, { type: 'answer', stable: 's1', horse: h, from: 's0', yes: true });
    expect(st.horses[h]!.owner).toBe('s0');
    expect([cash(st), cash(st, 's1')]).toEqual([was[0]! - 60_000, was[1]! + 60_000]);
  });
});

describe('claims', () => {
  const ready = () => {
    let st = to(fresh(), 'prep', 3);
    const h = horsesOf(st, 's1').find((x) => x.life.age === 4)!;
    return { st: act(st, { type: 'enter', stable: 's1', slot: 'minor', horse: h.id }, { type: 'next' }), id: h.id };
  };
  it('move a horse for its price, while the old owner keeps the purse', () => {
    const { st, id } = ready();
    const before = [cash(st), cash(st, 's1')];
    const race = act(st, { type: 'claim', stable: 's0', target: id }, { type: 'next' });
    const done = act(race, { type: 'finish', slot: 'main', order: st.field.main }, { type: 'finish', slot: 'minor', order: [id, ...st.field.minor.filter((x) => x !== id)] }, { type: 'next' });
    expect(done.horses[id]!.owner).toBe('s0');
    expect(cash(done)).toBe(before[0]! - 25_000);
    expect(cash(done, 's1')).toBe(before[1]! + 25_000 + 40_000 * 0.6 * 0.8);
  });
  it('settle a tie by chance', () => {
    const won = Array.from({ length: 30 }, (_, i) => {
      const { st, id } = ready();
      const race = act({ ...st, seed: i * 7919 + 1 }, { type: 'claim', stable: 's0', target: id }, { type: 'claim', stable: 's2', target: id }, { type: 'next' });
      return act(race, { type: 'finish', slot: 'main', order: st.field.main }, { type: 'finish', slot: 'minor', order: st.field.minor }, { type: 'next' }).horses[id]!.owner;
    });
    expect(won.filter((x) => x === 's0').length).toBeGreaterThan(5);
    expect(won.filter((x) => x === 's2').length).toBeGreaterThan(5);
  });
  it('are only for claiming races', () => {
    const st = to(fresh(), 'gate', 1);
    expect(why(st, { type: 'claim', stable: 's0', target: st.field.minor[0]! })).toMatch(/no claiming race/);
  });
});

describe('breeding', () => {
  const bred = () => {
    const st = to(fresh(), 'ranch', 1), m = mare(st).id, stud = studs(st, 's0').at(-1)!;
    return { m, stud, st: act(st, { type: 'breed', stable: 's0', horse: m, stud: stud.id }), was: cash(st) };
  };
  it('costs the fee, ends her racing year, and gives a foal in week four', () => {
    const { st, m, stud, was } = bred();
    expect(cash(st)).toBe(was - stud.fee);
    expect(why(st, { type: 'breed', stable: 's0', horse: m, stud: stud.id })).toMatch(/Already bred/);
    expect(why(st, { type: 'sell', stable: 's0', horse: m })).toMatch(/carrying/);
    const born = to(st, 'ranch', FOAL_WEEK), foal = horsesOf(born, 's0').find((h) => h.dam === m)!;
    expect(foal).toMatchObject({ breeder: 's0', sire: stud.id, place: 'field' });
    expect(foal.life.age).toBe(1);
    const named = act(born, { type: 'rename', stable: 's0', horse: foal.id, name: '  Kitchen   Radio ' });
    expect(named.horses[foal.id]!.life.name).toBe('Kitchen Radio');
    expect(named.tree[foal.id]!.name).toBe('Kitchen Radio');
  });
  it('closes after week three', () => {
    const st = to(fresh(), 'ranch', 4);
    expect(why(st, { type: 'breed', stable: 's0', horse: mare(st).id, stud: 'sire1' })).toMatch(/closes/);
  });
  it('lets a waiting two-year-old take a stall from another horse', () => {
    const { st, m } = bred();
    const born = to(st, 'ranch', FOAL_WEEK), foal = horsesOf(born, 's0').find((h) => h.dam === m)!.id;
    expect(why(born, { type: 'swap', stable: 's0', horse: foal, out: m })).toMatch(/isn’t waiting/);
    born.horses[foal]!.life.age = 2;
    for (let i = 0; i < 2; i++) add(born, 's0', { age: 4 });
    expect(why(born, { type: 'swap', stable: 's0', horse: foal, out: null })).toMatch(/No free/);
    const next = act(born, { type: 'swap', stable: 's0', horse: foal, out: m });
    expect([next.horses[foal]!.place, next.horses[m]!.place]).toEqual(['racing', 'field']);
  });
  it('knows close relatives', () => {
    const { st, m, stud } = bred();
    const born = to(st, 'ranch', FOAL_WEEK), foal = horsesOf(born, 's0').find((h) => h.dam === m)!;
    expect(kinship(born, foal.id, stud.id)).toBe('close');
    expect(kinship(born, foal.id, m)).toBe('close');
    expect(kinship(born, m, stud.id)).toBe(born.horses[m]!.sire === stud.id ? 'close' : 'none');
  });
  it('lets other stables pay for a stallion, up to his limit', () => {
    let st = to(fresh(), 'ranch', 1);
    const sire = colt(st).id;
    st = act(st, { type: 'retire', stable: 's0', horse: sire }, { type: 'fee', stable: 's0', horse: sire, fee: 9_000 });
    const was = cash(st);
    st = act(st, { type: 'breed', stable: 's1', horse: mare(st, 's1').id, stud: sire });
    expect(cash(st) - was).toBe(9_000);
    expect(studs(st, 's0').find((s) => s.id === sire)!.fee).toBe(0);
    st.horses[sire]!.covers = 3;
    expect(studs(st, 's2').some((s) => s.id === sire)).toBe(false);
    expect(studs(st, 's0').some((s) => s.id === sire)).toBe(true);
  });
  it('pays Legend to the breeder and the stallion’s owner', () => {
    const { st, m } = bred();
    let born = to(st, 'ranch', FOAL_WEEK);
    const foal = horsesOf(born, 's0').find((h) => h.dam === m)!.id;
    const win = (s: Season) => {
      s = to(s, 'ranch', 5);
      Object.assign(s.horses[foal]!, { place: 'racing', life: { ...s.horses[foal]!.life, age: 4 } });
      s = act(to(s, 'prep', 5), { type: 'enter', stable: s.horses[foal]!.owner!, slot: 'main', horse: foal }, { type: 'next' }, { type: 'next' });
      return act(s, { type: 'finish', slot: 'main', order: [foal, ...s.field.main.filter((x) => x !== foal)] }, { type: 'finish', slot: 'minor', order: s.field.minor }, { type: 'next' });
    };
    expect(stableOf(win(born), 's0')!.legend).toBe(8 + 4);
    born = structuredClone(born);
    born.horses[foal]!.owner = 's1';
    const sold = win(born);
    expect([stableOf(sold, 's1')!.legend, stableOf(sold, 's0')!.legend]).toEqual([8, 2]);
  });
  it('puts a two-time big winner in the Hall of Fame once', () => {
    let st = to(fresh(), 'ranch', 1);
    const h = colt(st).id;
    st.horses[h]!.record.grand = 2;
    st = act(st, { type: 'retire', stable: 's0', horse: h });
    expect(stableOf(st, 's0')!.legend).toBe(HALL_LEGEND);
    st = act(st, { type: 'sell', stable: 's0', horse: h });
    expect(stableOf(st, 's0')!.legend).toBe(HALL_LEGEND);
  });
});
