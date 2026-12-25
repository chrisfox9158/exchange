import { describe, expect, it } from 'vitest';
import { opened } from './helpers';
import { seasonView } from '../src/app/seasonView';
import { answers, meets } from '../src/bots/stable';
import { playStep } from '../src/bots/season';
import { abilitiesNow, promise, tierOf } from '../src/engine/life';
import { appraise } from '../src/engine/market';
import { CATALOGUE_AT, sharpOf } from '../src/engine/buildings';
import { FREELANCE, freeTrips, HEARD, SHUT, TRIPS, write } from '../src/engine/scouting';
import { apply, horsesOf, newSeason, stableOf, type Season } from '../src/engine/season';

const start = (seed = 5) => opened(['a', 'b', 'c', 'd'].map((id) => ({ id, name: id.toUpperCase(), owner: id, color: 'green', cpu: id === 'd' })), seed);
/** Moves on without anyone doing anything. Races finish in gate order. */
function until(st: Season, step: Season['now']['step'], week: number): Season {
  for (let i = 0; i < 200 && !(st.now.step === step && st.now.week === week); i++) {
    if (st.now.step === 'race') for (const slot of ['main', 'minor'] as const) st = apply(st, { type: 'finish', slot, order: st.field[slot] }).state;
    const sold = apply(st, { type: 'hammer' }).state;
    st = sold === st ? apply(st, { type: 'next' }).state : sold;
  }
  return st;
}
const act = (st: Season, a: Parameters<typeof apply>[1]) => { const r = apply(st, a); return { st: r.state, why: r.events.map((e) => ('why' in e ? e.why : '')).join() }; };
const of = (st: Season, id: string) => stableOf(st, id)!;

describe('a scout', () => {
  it('goes out at the ranch and reports a week later', () => {
    let st = until(start(), 'ranch', 1);
    const h = horsesOf(st, 'b')[0]!, cash = of(st, 'a').cash;
    st = act(st, { type: 'scout', stable: 'a', target: h.id }).st;
    expect(of(st, 'a').cash).toBe(cash - FREELANCE);
    expect(of(st, 'a').reports[h.id]).toBeUndefined();
    expect(act(st, { type: 'scout', stable: 'a', target: h.id }).why).toMatch(/already/);
    st = until(st, 'ranch', 2);
    const r = of(st, 'a').reports[h.id]!;
    expect(r.now.speed).toBe(Math.round(abilitiesNow(st.horses[h.id]!.life).speed));
    expect(of(st, 'a').trips).toHaveLength(0);
  });
  it('works on the spot at the sale and in the paddock, but nowhere else', () => {
    let st = start();
    const lot = st.sale.lots[0]!.horse;
    st = act(st, { type: 'scout', stable: 'a', target: lot }).st;
    expect(of(st, 'a').reports[lot]).toBeDefined();
    expect(act(st, { type: 'scout', stable: 'a', target: horsesOf(st, 'b')[0]!.id }).why).toMatch(/ranch/);
    st = until(st, 'gate', 1);
    const runner = st.field.minor.find((id) => st.horses[id]!.owner !== 'a')!;
    expect(of(act(st, { type: 'scout', stable: 'a', target: runner }).st, 'a').reports[runner]).toBeDefined();
  });
  it('can be called back for the same money, free trips first', () => {
    let st = until(start(), 'ranch', 1);
    of(st, 'a').levels.scouting = 1;
    const free = freeTrips(of(st, 'a')), cash = of(st, 'a').cash, [x, y] = horsesOf(st, 'b');
    expect(free).toBe(TRIPS);
    of(st, 'a').sent = 1;
    st = act(act(st, { type: 'scout', stable: 'a', target: x!.id }).st, { type: 'scout', stable: 'a', target: y!.id }).st;
    expect(of(st, 'a').cash).toBe(cash - FREELANCE);
    expect(act(st, { type: 'scout', stable: 'a', target: horsesOf(st, 'c')[0]!.id }).why).toMatch(/at once/);
    st = act(act(st, { type: 'scout', stable: 'a', target: x!.id, off: true }).st, { type: 'scout', stable: 'a', target: y!.id, off: true }).st;
    expect(of(st, 'a').cash).toBe(cash);
    expect(freeTrips(of(st, 'a'))).toBe(1);
  });
  it('guesses how good a horse can get, and closer from a better office', () => {
    const st = start(), s = of(st, 'a'), off = (level: number) => { s.levels.scouting = level; return Object.values(st.horses).reduce((n, h) => n + Math.abs(write(st, s, h).mid - (promise(h.life) - 3)), 0) / Object.keys(st.horses).length; };
    const poor = off(0), good = off(10);
    expect(poor).toBeGreaterThan(0.8);
    expect(good / poor).toBeCloseTo(sharpOf(s.levels), 5);
    const h = Object.values(st.horses)[0]!;
    expect('SABCDF').toContain(tierOf(write(st, s, h).mid, 4));
    expect(write(st, s, h).gives).toMatch(/Surest/);
  });
  it('sees nothing through closed gates, and the paper says so', () => {
    let st = until(start(), 'ranch', 1);
    const h = horsesOf(st, 'b')[0]!, cash = of(st, 'b').cash;
    st = act(act(st, { type: 'scout', stable: 'a', target: h.id }).st, { type: 'shut', stable: 'b', on: true }).st;
    expect(of(st, 'b').cash).toBe(cash - SHUT);
    expect(seasonView(st, 'a', { left: null, racing: false }).news.join()).not.toMatch(/gates/); // nobody knows until the week is over
    st = until(st, 'ranch', 2);
    expect(of(st, 'a').reports[h.id]).toBeUndefined();
    expect(of(st, 'a').turned.join()).toMatch(/closed/);
    expect(st.news.join()).toMatch(/B kept its gates closed/);
    expect(of(st, 'b').shut).toBe(false);
  });
  it('is sometimes noticed, and always by a good office', () => {
    let heard = 0, sure = 0;
    const base = until(start(), 'ranch', 1), h = horsesOf(base, 'b')[0]!;
    for (let i = 0; i < 120; i++) for (const level of [0, CATALOGUE_AT]) {
      const st = structuredClone(base);
      st.seed = i * 7919 + 3;
      of(st, 'b').levels.scouting = level;
      st.now.step = 'gate';
      st.field.main = [h.id];
      const after = act(st, { type: 'scout', stable: 'a', target: h.id }).st;
      if (after.spotted.b) { if (level) sure++; else heard++; expect(after.spotted.b).toMatch(/^A scouted/); }
    }
    expect(sure).toBe(120);
    expect(heard / 120).toBeGreaterThan(HEARD - 0.15);
    expect(heard / 120).toBeLessThan(HEARD + 0.15);
  });
  it('watching a stable finds sore legs and what Ray left behind', () => {
    let st = until(start(), 'ranch', 1);
    st = act(st, { type: 'watch', stable: 'a', who: 'b' }).st;
    st = until(st, 'results', 1);
    horsesOf(st, 'b')[0]!.dope = { what: 'epo', left: 2 };
    st = until(st, 'ranch', 2);
    expect(of(st, 'a').watched.b!.bag).toBe(true);
    expect(of(st, 'a').watched.b!.horses).toHaveLength(2);
    expect(of(st, 'c').watched.b).toBeUndefined();
  });
});

describe('what a phone sees', () => {
  it('keeps a report with the stable that paid for it, and open books for everyone', () => {
    let st = until(start(), 'ranch', 1);
    const h = horsesOf(st, 'b')[0]!;
    of(st, 'a').reports[h.id] = write(st, of(st, 'a'), h);
    const find = (id: string, x = st) => seasonView(x, id, { left: null, racing: false }).table.flatMap((s) => s.horses).find((x) => x.id === h.id)!;
    expect(find('a').report!.prime).toBeTruthy();
    expect(find('c').report).toBeNull();
    st = act(st, { type: 'books', stable: 'b', horse: h.id, on: true }).st;
    expect(find('c', st).report!.now.speed).toBe(Math.round(abilitiesNow(h.life).speed));
    expect(find('c', st).report!.prime).toBeNull(); // an owner can't say how good it will get
  });
});

describe('a trade', () => {
  it('swaps two horses and the cash between full barns', () => {
    let st = until(start(), 'ranch', 1);
    const [x] = horsesOf(st, 'a', 'racing'), [y] = horsesOf(st, 'b', 'racing'), cash = [of(st, 'a').cash, of(st, 'b').cash];
    st = act(st, { type: 'offer', stable: 'a', target: y!.id, amount: 12_000, with: x!.id }).st;
    st = act(st, { type: 'answer', stable: 'b', horse: y!.id, from: 'a', yes: true }).st;
    expect(st.horses[x!.id]!.owner).toBe('b');
    expect(st.horses[y!.id]!.owner).toBe('a');
    expect(st.horses[x!.id]!.place).toBe('racing');
    expect([of(st, 'a').cash, of(st, 'b').cash]).toEqual([cash[0]! - 12_000, cash[1]! + 12_000]);
    expect(st.offers).toHaveLength(0);
  });
  it('can be haggled over', () => {
    let st = until(start(), 'ranch', 1);
    const y = horsesOf(st, 'b', 'racing')[0]!;
    st = act(st, { type: 'offer', stable: 'a', target: y.id, amount: 20_000 }).st;
    expect(act(st, { type: 'answer', stable: 'b', horse: y.id, from: 'a', yes: false, back: 15_000 }).why).toMatch(/more/);
    st = act(st, { type: 'answer', stable: 'b', horse: y.id, from: 'a', yes: false, back: 30_000 }).st;
    expect(st.horses[y.id]!.owner).toBe('b');
    st = act(st, { type: 'offer', stable: 'a', target: y.id, amount: 30_000 }).st;
    expect(st.horses[y.id]!.owner).toBe('a');
  });
  it('gets a price from a computer stable when an offer is close, and it meets yours when it’s fair', () => {
    let st = until(start(), 'ranch', 1);
    const y = horsesOf(st, 'd', 'racing')[0]!;
    of(st, 'a').cash = of(st, 'd').cash = 900_000;
    st = act(st, { type: 'offer', stable: 'a', target: y.id, amount: Math.round(appraise(st, y) * 0.95) }).st;
    const said = answers(st, 'd')[0]!;
    expect(said).toMatchObject({ type: 'answer', yes: false });
    expect('back' in said && said.back).toBeGreaterThan(appraise(st, y) * 0.95);
    const x = horsesOf(st, 'a', 'racing')[0]!, fair = appraise(st, x);
    st.offers = [{ from: 'd', horse: x.id, amount: Math.round(fair * 0.8), back: Math.round(fair * 0.85) }];
    expect(meets(st, 'd', x.id)).toMatchObject({ amount: Math.round(fair * 0.85) });
    st.offers[0]!.back = fair * 5;
    expect(meets(st, 'd', x.id)).toMatchObject({ amount: null });
  });
});

it('plays a year with computer stables scouting', () => {
  let st = start(9);
  for (const s of st.stables) { s.cpu = true; s.levels.scouting = 5; s.cash = 400_000; }
  let written = 0;
  for (let i = 0; i < 45 && st.now.year < 2; i++) { st = playStep(st); written = Math.max(written, ...st.stables.map((s) => Object.keys(s.reports).length)); }
  expect(written).toBeGreaterThan(0);
}, 60_000);
