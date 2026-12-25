import { describe, expect, it } from 'vitest';
import { opened } from './helpers';
import { computers, playStep } from '../src/bots/season';
import { CROWN } from '../src/engine/calendar';
import { apply, horsesOf, newSeason, stableOf, standings, type Season } from '../src/engine/season';
import { heatOf, sampling, testOdds, TIP_OFF, verdicts, WARE, type Sample } from '../src/engine/shady';
import { check, PAYS, pitch } from '../src/engine/sponsors';
import { seasonView } from '../src/app/seasonView';

const start = (seed = 5) => opened(['a', 'b', 'c', 'd'].map((id) => ({ id, name: id.toUpperCase(), owner: id, color: 'green', cpu: id !== 'a' })), seed);
/** Plays by itself until a step comes round. */
const until = (st: Season, step: Season['now']['step'], week = st.now.week || 1) => { for (let i = 0; i < 60 && !(st.now.step === step && st.now.week === week); i++) st = playStep(st); return st; };
const act = (st: Season, a: Parameters<typeof apply>[1]) => { const r = apply(st, a); return { st: r.state, why: r.events.map((e) => ('why' in e ? e.why : '')).join() }; };

describe('sponsors', () => {
  it('make three offers each spring, and the plain one signs by itself', () => {
    let st = until(start(), 'ranch', 1);
    const s = stableOf(st, 'a')!;
    s.pitches = []; s.deal = null;
    pitch(st, s);
    expect(s.pitches.map((d) => d.terms)).toEqual(['plain', 'fair', 'hard']);
    expect(new Set(s.pitches.map((d) => d.brand)).size).toBe(3);
    const brand = s.pitches[0]!.brand;
    st = apply(st, { type: 'next' }).state;
    expect(stableOf(st, 'a')!.deal?.brand).toBe(brand);
  });
  it('pay on signing, pay again for the goal, and take it back when a test undoes it', () => {
    let st = until(start(), 'ranch', 1);
    const mine = stableOf(st, 'a')!;
    Object.assign(mine, { deal: null, pitches: [] });
    pitch(st, mine);
    const cash = mine.cash;
    st = act(st, { type: 'sponsor', stable: 'a', terms: 'hard' }).st;
    const s = stableOf(st, 'a')!, legend = s.legend;
    expect(s.cash).toBe(cash + PAYS.hard.now);
    expect(act(st, { type: 'sponsor', stable: 'a', terms: 'fair' }).why).toMatch(/already/);
    s.tally[s.deal!.goal!.what] = s.deal!.goal!.need;
    check(st, s); check(st, s);
    expect(s.cash).toBe(cash + PAYS.hard.now + PAYS.hard.then);
    expect(s.legend).toBe(legend + PAYS.hard.legend);
    s.tally[s.deal!.goal!.what] = 0;
    check(st, s);
    expect([s.cash, s.legend]).toEqual([cash + PAYS.hard.now, legend]);
  });
  it('pay more for a better front office, which can also host a race', () => {
    const st = until(start(), 'ranch', 1), s = stableOf(st, 'a')!;
    s.levels.office = 6;
    s.pitches = [];
    pitch(st, s);
    expect(s.pitches[0]!.now).toBe(Math.round((PAYS.plain.now * 1.9) / 1000) * 1000);
    const before = seasonView(st, 'b', { left: 9, racing: false }).cards.main.purse, on = act(st, { type: 'host', stable: 'a' }).st;
    expect(seasonView(on, 'b', { left: 9, racing: false }).cards.main.purse).toBe(before * 1.5);
    expect(act(on, { type: 'host', stable: 'a' }).why).toMatch(/Once a year/);
  });
});

/** A race just run in which `a` put something in its best horse. */
function raced(seed = 5, week = 2) {
  let st = until(start(seed), 'results', week);
  const row = [...st.paid.main].find((r) => r.stable)!, s = stableOf(st, row.stable)!;
  return { st, row, s };
}
const sample = (stable: string, horse: string, by: string | null = null): Sample => ({ stable, horse, name: 'x', slot: 'main', found: 'shake', by });

describe('Ray', () => {
  it('sells only what he brought, until he knows you', () => {
    let st = until(start(), 'ranch', 1);
    const s = stableOf(st, 'a')!, h = horsesOf(st, 'a', 'racing')[0]!;
    s.cash = 500_000;
    h.out = null; h.job = { name: 'rest', hard: false };
    st.calls = { a: { has: ['shake', 'epo'] } };
    expect(act(st, { type: 'deal', stable: 'a', horse: h.id, what: 'stim' }).why).toMatch(/isn’t here/);
    const done = act(st, { type: 'deal', stable: 'a', horse: h.id, what: 'shake' });
    expect(done.why).toBe('');
    st = done.st;
    const after = stableOf(st, 'a')!;
    expect(after.cash).toBe(500_000 - WARE.shake.cost);
    expect(after.heat).toBe(WARE.shake.heat);
    const other = horsesOf(st, 'a', 'racing').find((x) => x.id !== h.id)!;
    const called = act(st, { type: 'deal', stable: 'a', horse: other.id, what: 'stim' }).st;
    expect(stableOf(called, 'a')!.cash).toBe(500_000 - WARE.shake.cost - WARE.stim.cost * 1.5);
  });
  it('is a secret: no other stable sees it, and the odds don’t move', () => {
    const st = until(start(), 'ranch', 1), h = horsesOf(st, 'a', 'racing')[0]!;
    st.calls = { a: { has: ['roids', 'epo'] } };
    stableOf(st, 'a')!.cash = 500_000;
    const on = act(st, { type: 'deal', stable: 'a', horse: h.id, what: 'roids' }).st;
    const strip = (x: Season) => JSON.stringify({ ...seasonView(x, 'b', { left: 9, racing: false }) });
    expect(strip(on)).toBe(strip(st));
    expect(JSON.stringify(seasonView(on, 'a', { left: 9, racing: false }))).toContain('Steroids');
  });
  it('can get a lame horse to the races', () => {
    const st = until(start(), 'ranch', 1), h = horsesOf(st, 'a', 'racing')[0]!;
    st.calls = { a: { has: ['block', 'epo'] } };
    h.out = { name: 'a bruised foot', weeks: 1, kind: 'week' };
    const on = act(st, { type: 'deal', stable: 'a', horse: h.id, what: 'block' }).st;
    expect(on.horses[h.id]).toMatchObject({ out: null, sore: 2 });
  });
});

describe('a failed test', () => {
  it('moves everyone behind it up, and no money or Legend goes missing', () => {
    for (let seed = 1; seed < 7; seed++) {
      const { st, row, s } = raced(seed), was = st.finish.main!.indexOf(row.horse), before = structuredClone(st);
      const line = [...st.finish.main!], next = line[was + 1]!, won = st.horses[row.horse]!.record.wins;
      st.samples = [sample(s.id, row.horse)];
      for (const x of st.stables) x.deal = null;
      verdicts(st);
      expect(st.finish.main).toEqual([...line.filter((x) => x !== row.horse), row.horse]);
      expect(st.finish.main![was]).toBe(next);
      const kept = (x: Season, id: string) => x.paid.main.filter((r) => r.stable === id).reduce((n, r) => n + r.kept, 0);
      for (const x of st.stables) expect(x.cash - stableOf(before, x.id)!.cash).toBe(kept(st, x.id) - kept(before, x.id));
      expect(kept(st, s.id)).toBe(0);
      if (was === 0) expect(st.horses[row.horse]!.record.wins).toBe(won - 1);
      expect(st.horses[row.horse]).toMatchObject({ asterisk: 1, out: { kind: 'ban', weeks: 2 } });
      expect(st.report[0]!.bad).toBe(true);
    }
  }, 30_000);
  it('takes a crown away, and can hand one over', () => {
    const { st, row, s } = raced(5, 4), h = st.horses[row.horse]!, year = st.now.year;
    // Say it won all three.
    const first = st.finish.main![0]!;
    if (first !== h.id) { st.finish.main = [h.id, ...st.finish.main!.filter((x) => x !== h.id)]; }
    h.record.classics = [year, year, year];
    st.paid.main = st.finish.main!.map((id) => ({ ...st.paid.main.find((r) => r.horse === id)! }));
    s.deal = null; h.breeder = null;
    s.legend = 16 + CROWN;
    st.samples = [sample(s.id, h.id)];
    verdicts(st);
    expect(s.legend).toBe(0);
    expect(h.record.classics).toEqual([year, year]);
  });
  it('costs the sponsor and the trainer, and pays the stable that asked its fee back', () => {
    const { st, row, s } = raced(), other = st.stables.find((x) => x !== s)!, cash = other.cash;
    st.samples = [sample(s.id, row.horse, other.id)];
    const up = st.paid.main.some((r) => r.stable === other.id);
    verdicts(st);
    expect(s.deal).toBeNull();
    expect(st.people.find((p) => p.boss === s.id && p.role === 'trainer')!.banned).toBe(3);
    if (!up) expect(other.cash).toBe(cash + TIP_OFF);
    else expect(other.cash).toBeGreaterThanOrEqual(cash + TIP_OFF);
  });
});

describe('suspicion', () => {
  it('makes tests likelier, and a clean test clears it', () => {
    const { st, row, s } = raced();
    s.heat = 0;
    const low = testOdds(st, s, 'main', true);
    s.heat = 80;
    expect(testOdds(st, s, 'main', true)).toBeGreaterThan(low * 1.4);
    expect([0, 30, 60, 90].map(heatOf)).toEqual(['Low', 'Medium', 'High', 'Severe']);
    st.samples = [{ ...sample(s.id, row.horse), found: null }];
    verdicts(st);
    expect(s.heat).toBe(70);
    expect(st.report[0]!.bad).toBe(false);
  });
  it('lets a rival pay for a test, which always happens', () => {
    let st = until(start(3), 'gate', 1);
    const target = [...st.field.main].find((id) => st.horses[id]!.owner && st.horses[id]!.owner !== 'a')!;
    stableOf(st, 'a')!.cash = 50_000;
    st = act(st, { type: 'tipOff', stable: 'a', target }).st;
    expect(stableOf(st, 'a')!.cash).toBe(50_000 - TIP_OFF);
    st = until(computers(st), 'race', 1);
    for (const slot of ['main', 'minor'] as const) st.finish[slot] = [...st.field[slot]];
    sampling(st);
    expect(st.samples.find((x) => x.horse === target)?.by).toBe('a');
  });
});

it('plays a year with all of it, and keeps every stable’s tally honest', () => {
  let st = start(11);
  for (let i = 0; i < 60 && st.now.step !== 'ceremony'; i++) st = playStep(st);
  expect(st.now.step).toBe('ceremony');
  for (const s of standings(st)) {
    expect(s.tally.wins).toBeLessThanOrEqual(s.tally.top3);
    expect(s.tally.runs).toBeLessThanOrEqual(12);
    expect(s.heat).toBeGreaterThanOrEqual(0);
    expect(Number.isInteger(s.cash)).toBe(true);
  }
});
