import { describe, expect, it } from 'vitest';
import { opened } from './helpers';
import { playStep } from '../src/bots/season';
import { seasonView } from '../src/app/seasonView';
import { OPEN, stallsIn } from '../src/engine/buildings';
import { after, CARDS, OPENING, WEEKS, type Moment, type Step } from '../src/engine/calendar';
import { CIRCUIT, layoutOf } from '../src/engine/circuit';
import { overall } from '../src/engine/life';
import { selling } from '../src/engine/market';
import { PAYS } from '../src/engine/sponsors';
import { apply, barred, horsesOf, newSeason, PLAIN_PRICE, stableOf, STALL_COST, START_CASH, TOO_TIRED, whereabouts, type Season, type SeasonAction } from '../src/engine/season';

const people = (n: number, cpu = false) => Array.from({ length: n }, (_, i) => ({ id: `s${i}`, name: `Stable ${i}`, owner: `P${i}`, color: 'green', cpu }));
const fresh = (n = 3) => opened(people(n), 11);
const act = (st: Season, ...as: SeasonAction[]) => as.reduce((s, a) => apply(s, a).state, st);
const why = (st: Season, a: SeasonAction) => apply(st, a).events.flatMap((e) => (e.type === 'refused' ? [e.why] : []))[0];
/** Moves on, finishing races in gate order. */
const to = (st: Season, step: Step, week = st.now.week): Season => {
  for (let i = 0; i < 400 && !(st.now.step === step && st.now.week === week); i++) {
    if (st.now.step === 'race') st = act(st, { type: 'finish', slot: 'main', order: st.field.main }, { type: 'finish', slot: 'minor', order: st.field.minor });
    st = act(st, { type: selling(st) ? 'hammer' : 'next' });
  }
  return st;
};
const aged = (st: Season, age: number, id = 's0') => horsesOf(st, id).find((h) => h.life.age === age)!;

describe('the calendar', () => {
  it('runs an auction, six weeks of five steps, then a ceremony', () => {
    const seen: string[] = [];
    let m: Moment = OPENING;
    while (m.year === 1) { seen.push(m.step); m = after(m); }
    expect(seen).toEqual(['paper', 'auction', ...Array.from({ length: WEEKS }, () => ['ranch', 'prep', 'gate', 'race', 'results']).flat(), 'ceremony']);
    expect(m).toEqual({ year: 2, week: 0, step: 'paper' });
  });
  it('sends the main races to the same tracks and distances as the race screen', () => {
    for (const c of CARDS) expect(layoutOf(c.main.track).distance).toBeCloseTo(c.main.distance, 0);
    expect(new Set(CARDS.map((c) => c.main.track)).size).toBe(CIRCUIT.length);
  });
  it('gives three-year-olds three classics, and two-year-olds something to run in', () => {
    expect(CARDS.filter((c) => c.main.classic && c.main.ages.join() === '3,3')).toHaveLength(3);
    expect(CARDS.filter((c) => c.minor.ages[1] === 2)).toHaveLength(2);
  });
});

describe('a stable', () => {
  it('starts level with the others', () => {
    for (const s of fresh().stables) {
      expect(s.cash).toBe(START_CASH);
      expect(horsesOf(fresh(), s.id).map((h) => h.life.age)).toEqual([3, 4]);
      expect(horsesOf(fresh(), s.id).every((h) => Math.abs(overall(h.life) - (h.life.age === 3 ? 65 : 70)) < 1)).toBe(true);
    }
  });
  it('never changes the state it is given, and gives the same answer twice', () => {
    const st = fresh(), copy = structuredClone(st);
    const a = act(st, { type: 'buyPlain', stable: 's0', age: 3 }, { type: 'next' }, { type: 'hammer' });
    expect(st).toEqual(copy);
    expect(act(st, { type: 'buyPlain', stable: 's0', age: 3 }, { type: 'next' }, { type: 'hammer' })).toEqual(a);
  });
  it('can only give orders for its own horses', () => {
    const st = to(fresh(), 'ranch', 1), theirs = horsesOf(st, 's1')[0]!.id;
    for (const a of [{ type: 'job', stable: 's0', horse: theirs, job: { name: 'speed', hard: true } }, { type: 'geld', stable: 's0', horse: theirs }, { type: 'retire', stable: 's0', horse: theirs }] as SeasonAction[]) {
      expect(why(st, a)).toMatch(/isn’t yours/);
      expect(act(st, a)).toBe(st);
    }
  });
  it('pays for a horse, and stops at its stalls and its cash', () => {
    const buy = { type: 'buyPlain', stable: 's0', age: 2 } as const;
    const st = act(fresh(), buy, buy);
    expect(horsesOf(st, 's0')).toHaveLength(4);
    expect(stableOf(st, 's0')!.cash).toBe(START_CASH - 2 * PLAIN_PRICE);
    expect(why(st, buy)).toMatch(/stall/);
    const poor = fresh();
    poor.stables[0]!.cash = 100;
    expect(why(poor, buy)).toMatch(/cash/);
  });
  it('pays for every filled stall every week', () => {
    const st = to(fresh(), 'prep', 1);
    expect(stableOf(st, 's0')!.cash).toBe(START_CASH + PAYS.plain.now - 2 * STALL_COST);
  });
  it('balances: the book adds up to the cash', () => {
    const st = to(fresh(), 'ranch', 3);
    for (const s of st.stables) expect(START_CASH + s.book.reduce((n, l) => n + l.amount, 0)).toBe(s.cash);
  });
  it('keeps a training job until it is changed', () => {
    let st = to(fresh(), 'ranch', 1);
    const h = aged(st, 3);
    st = to(act(st, { type: 'job', stable: 's0', horse: h.id, job: { name: 'stamina', hard: false } }), 'ranch', 2);
    expect(st.horses[h.id]!.job.name).toBe('stamina');
    expect(st.horses[h.id]!.life.trained.stamina).toBeGreaterThan(h.life.trained.stamina);
  });
});

describe('race week', () => {
  it('holds horses to age and condition', () => {
    const st = to(fresh(), 'prep', 2);
    expect(barred(st, aged(st, 4), 'main')).toBe('Too old');
    expect(barred(st, aged(st, 3), 'minor')).toBe('Too young');
    const h = aged(st, 3);
    h.life.condition = TOO_TIRED - 1;
    expect(barred(st, h, 'main')).toBe('Exhausted');
  });
  it('lets a horse run once a week, and always fills eight gates', () => {
    let st = to(fresh(), 'prep', 1);
    const h = aged(st, 3).id;
    st = act(st, { type: 'enter', stable: 's0', slot: 'main', horse: h }, { type: 'enter', stable: 's0', slot: 'minor', horse: h });
    expect(st.wants.s0).toEqual({ main: null, minor: h });
    st = act(st, { type: 'next' });
    expect(st.field.minor).toContain(h);
    expect(new Set([...st.field.main, ...st.field.minor]).size).toBe(16);
  });
  it('rests the stable on a bye, with one horse still allowed out, once a year', () => {
    let st = to(fresh(), 'ranch', 1);
    st = to(act(st, { type: 'bye', stable: 's0', on: true }), 'prep');
    const [a, b] = horsesOf(st, 's0');
    st = act(st, { type: 'enter', stable: 's0', slot: 'main', horse: a!.id }, { type: 'enter', stable: 's0', slot: 'minor', horse: b!.id });
    expect(Object.values(st.wants.s0!).filter(Boolean)).toHaveLength(1);
    st = to(st, 'ranch', 2);
    expect(why(st, { type: 'bye', stable: 's0', on: true })).toMatch(/already/);
    expect(stableOf(to(st, 'ranch', 6), 's1')!.bye).toBe(6);
  });
  it('pays the winner and adds Legend, with a crown for all three classics', () => {
    let st = fresh();
    const h = aged(st, 3).id;
    for (const week of [2, 3, 4]) {
      st = to(st, 'prep', week);
      st.horses[h]!.life.condition = 100;
      st.horses[h]!.out = null;
      st = act(st, { type: 'enter', stable: 's0', slot: 'main', horse: h }, { type: 'next' }, { type: 'next' });
      const order = [h, ...st.field.main.filter((x) => x !== h)];
      const before = stableOf(st, 's0')!.cash;
      st = act(st, { type: 'finish', slot: 'main', order }, { type: 'finish', slot: 'minor', order: st.field.minor }, { type: 'next' });
      expect(stableOf(st, 's0')!.cash - before).toBeCloseTo(CARDS[week - 1]!.main.purse * 0.6 * 0.8);
    }
    expect(stableOf(st, 's0')!.legend).toBe(16 * 3 + 40);
  });
  it('asks only stables in the main race whether to ride, and splits ties by chance', () => {
    const vote = (seed: number, rides: boolean[]) => {
      let st = to(newSeason(people(3), seed), 'prep', 1);
      rides.forEach((ride, i) => (st = act(st, { type: 'enter', stable: `s${i}`, slot: 'main', horse: aged(st, 3, `s${i}`).id })));
      st = act(st, { type: 'next' }, ...rides.map((ride, i) => ({ type: 'vote', stable: `s${i}`, ride }) as const), { type: 'vote', stable: 's2', ride: true });
      return act(st, { type: 'next' }).riding;
    };
    expect(vote(1, [false])).toBe(false);
    expect(vote(1, [true])).toBe(true);
    const ties = Array.from({ length: 40 }, (_, i) => vote(i, [true, false])).filter(Boolean).length;
    expect(ties).toBeGreaterThan(8);
    expect(ties).toBeLessThan(32);
  });
  it('refuses an order that isn’t the field', () => {
    const st = to(fresh(), 'race', 1);
    expect(act(st, { type: 'finish', slot: 'main', order: st.field.minor })).toBe(st);
    expect(act(st, { type: 'next' })).toBe(st);
  });
});

describe('what a phone sees', () => {
  it('shows rivals as tiers, never their cash, numbers or plans', () => {
    const st = to(fresh(), 'prep', 1);
    const view = seasonView(st, 's0', { left: null, racing: false });
    for (const s of view.table) {
      expect(Object.keys(s).sort()).toEqual(['color', 'horses', 'id', 'legend', 'name', 'owner', 'ready', 'staff']);
      for (const h of s.horses) expect(Object.keys(h).sort()).toEqual(['about', 'dam', 'foal', 'hide', 'hurt', 'id', 'name', 'out', 'owner', 'record', 'report', 'sending', 'sire', 'style', 'tier', 'tiers', 'worth']);
    }
    expect(JSON.stringify(view)).not.toMatch(/genes|seed|trained|condition"|promise"|seasoning/);
    expect(view.me.claim).toBeNull();
    expect(JSON.stringify(seasonView({ ...st, claims: { s1: 'h1' } }, 's0', { left: null, racing: false }))).toBe(JSON.stringify(view)); // claims stay secret
  });
});

it('plays ten years with full fields, then plays on', async () => {
  let st = newSeason(people(6, true), 5);
  while (!st.over) {
    if (st.now.step === 'race') expect([st.field.main.length, st.field.minor.length]).toEqual([8, 8]);
    if (st.now.step === 'auction') await new Promise((done) => setTimeout(done)); // lets the test runner report back
    st = playStep(st);
  }
  expect(st.now).toEqual({ year: 10, week: 6, step: 'ceremony' });
  expect(act(st, { type: 'playOn' }).now).toEqual({ year: 11, week: 0, step: 'paper' });
}, 180_000);

it('survives anything a table of players might press, for three years', () => {
  let seed = 1234;
  const dice = (n: number) => { seed = (seed * 48271) % 2147483647; return seed % n; };
  const any = <T>(xs: T[]): T => xs[dice(xs.length)]!;
  let st = newSeason([...people(3), ...people(2, true).map((p) => ({ ...p, id: `c${p.id}`, name: `C ${p.name}` }))], 99);
  const kinds = new Set<string>();
  while (st.now.year < 4) {
    st = structuredClone(st);
    for (const s of st.stables) s.cash = 400_000;
    for (let i = 0; i < 25; i++) {
      const stable = any(st.stables.filter((s) => !s.cpu)).id, all = Object.keys(st.horses), own = horsesOf(st, stable).map((h) => h.id), horse = any(own.length ? own : all), target = any(dice(2) ? all : all.filter((id) => st.horses[id]!.asking !== null)) ?? horse, amount = (1 + dice(200)) * 1_000;
      const a = any<SeasonAction>([
        { type: 'job', stable, horse, job: { name: any(['speed', 'rest', 'school']), hard: !dice(2) } }, { type: 'feed', stable, horse, feed: any(['oats', 'mash', 'protein']) }, { type: 'enter', stable, slot: any(['main', 'minor']), horse }, { type: 'vote', stable, ride: !dice(2) },
        { type: 'claim', stable, target }, { type: 'bye', stable, on: !dice(2) }, { type: 'buy', stable, target }, { type: 'buyPlain', stable, age: 3 }, { type: 'sell', stable, horse }, { type: 'ask', stable, horse, price: dice(3) ? amount : null }, { type: 'consign', stable, horse, on: true },
        { type: 'offer', stable, target, amount }, ...(st.offers[0] ? [{ type: 'answer', stable: st.horses[st.offers[0].horse]!.owner!, horse: st.offers[0].horse, from: st.offers[0].from, yes: !dice(3) } as SeasonAction] : []), { type: 'bid', stable, lot: Math.max(0, st.sale.at), amount },
        { type: 'breed', stable, horse, stud: any([...st.sires.map((x) => x.id), ...all]) }, { type: 'fee', stable, horse, fee: amount }, { type: 'retire', stable, horse }, { type: 'swap', stable, horse, out: own.length ? any(own) : null }, { type: 'geld', stable, horse }, { type: 'build', stable, what: any(OPEN) }, { type: 'vet', stable, horse, care: any(['check', 'ice', 'inject', 'bute']) }, { type: 'rename', stable, horse, name: `N${dice(999)}` },
      ]);
      const next = apply(st, a);
      if (next.state !== st) kinds.add(a.type);
      st = next.state;
    }
    for (const s of st.stables) {
      for (const place of ['racing', 'breeding'] as const) expect(horsesOf(st, s.id, place).length).toBeLessThanOrEqual(stallsIn(s.levels)[place]);
      seasonView(st, s.id, { left: null, racing: false });
    }
    for (const h of Object.values(st.horses)) expect(st.tree[h.id]).toBeDefined();
    for (const o of st.offers) expect(st.horses[o.horse]?.owner).toBeTruthy();
    st = playStep(st);
  }
  expect(kinds.size).toBeGreaterThanOrEqual(15);
}, 60_000);

describe('where the horses are', () => {
  const work = (st: Season, n: number) => { const st2 = structuredClone(st); horsesOf(st2, 's0', 'racing').slice(0, n).forEach((h) => { h.job = { name: 'speed', hard: false }; }); return st2; };
  const spots = (st: Season) => horsesOf(st, 's0').map((h) => whereabouts(st, h));
  const four = () => { const st = to(fresh(), 'ranch', 1); st.stables[0]!.cash = 500000; return act(st, { type: 'buyPlain', stable: 's0', age: 2 }, { type: 'buyPlain', stable: 's0', age: 3 }); };
  it('puts resting horses in the paddock', () => {
    const st = four();
    expect(spots(st).length).toBeGreaterThan(2);
    expect(spots(st).every((s) => s === 'paddock')).toBe(true);
  });
  it('shows one working horse on the track and leaves the others in the barn', () => {
    const st = work(four(), 3), all = spots(st);
    expect(all.filter((s) => s === 'track')).toHaveLength(1);
    expect(all.filter((s) => s === 'barn')).toHaveLength(2);
    const picks = new Set([1, 2, 3, 4, 5, 6].map((week) => horsesOf({ ...st, now: { ...st.now, week } }, 's0').findIndex((h) => whereabouts({ ...st, now: { ...st.now, week } }, h) === 'track')));
    expect(picks.size).toBeGreaterThan(1);
  });
});
