import { describe, expect, it } from 'vitest';
import { seasonView } from '../src/app/seasonView';
import { computers } from '../src/bots/season';
import { BUILDS, GROWS, OPEN, priceOf, START, STEPS, stallsIn, TOP, visitsOf } from '../src/engine/buildings';
import { FOAL_WEEK } from '../src/engine/breeding';
import { abilitiesNow, afterRace, afterWeek } from '../src/engine/life';
import { selling } from '../src/engine/market';
import { apply, freeStalls, horsesOf, newSeason, stableOf, type Season, type SeasonAction } from '../src/engine/season';

const fresh = (cpu = false) => newSeason([0, 1, 2].map((i) => ({ id: `s${i}`, name: `Stable ${i}`, owner: `P${i}`, color: 'green', cpu })), 11);
const act = (st: Season, ...as: SeasonAction[]) => as.reduce((s, a) => apply(s, a).state, st);
const why = (st: Season, a: SeasonAction) => apply(st, a).events.flatMap((e) => (e.type === 'refused' ? [e.why] : []))[0];
/** Moves on to the ranch in a week, finishing races in gate order. */
const ranch = (st: Season, week = 1, year = 1) => {
  for (let i = 0; i < 900 && !(st.now.step === 'ranch' && st.now.week === week && st.now.year === year); i++) {
    if (st.now.step === 'race') st = act(st, { type: 'finish', slot: 'main', order: st.field.main }, { type: 'finish', slot: 'minor', order: st.field.minor });
    st = act(st, { type: selling(st) ? 'hammer' : 'next' });
  }
  return st;
};
const rich = (st: Season, levels = {}) => { const next = structuredClone(st), s = stableOf(next, 's0')!; s.cash = 5_000_000; s.levels = { ...START, ...levels }; return next; };
const build = (what: 'racing' | 'breeding' | 'track'): SeasonAction => ({ type: 'build', stable: 's0', what });

describe('building', () => {
  it('costs more each time, and stops at two levels a year', () => {
    const st = rich(ranch(fresh())), one = act(st, build('racing')), two = act(one, build('racing'));
    const spent = [st, one, two].map((s) => stableOf(s, 's0')!.cash);
    expect(spent[0]! - spent[1]!).toBe(priceOf(1));
    expect(spent[1]! - spent[2]!).toBe(priceOf(2));
    expect(priceOf(2)!).toBeGreaterThan(priceOf(1)!);
    expect(stableOf(two, 's0')!.levels.racing).toBe(3);
    expect(why(two, build('track'))).toMatch(new RegExp(`${BUILDS} levels a year`));
    expect(why(ranch(two, 1, 2), build('track'))).toBeUndefined();
  });
  it('needs the cash, the ranch and a building that is open', () => {
    const st = ranch(fresh());
    expect(why(fresh(), build('racing'))).toMatch(/ranch/);
    expect(why(st, { type: 'build', stable: 's0', what: 'office' })).toMatch(/isn’t open/);
    st.stables[0]!.cash = 10_000;
    expect(why(st, build('racing'))).toMatch(/cash/);
    expect(why(rich(st, { track: TOP }), build('track'))).toMatch(/any better/);
  });
  it('adds a stall at once, and changes how the building looks at every big step', () => {
    const st = rich(ranch(fresh()));
    expect(freeStalls(act(st, build('racing')), stableOf(act(st, build('racing')), 's0')!)).toBe(freeStalls(st, st.stables[0]!) + 1);
    expect(stallsIn({ ...START, racing: TOP, breeding: TOP })).toEqual({ racing: 8, breeding: 4 });
    expect([7, 8].map((breeding) => visitsOf({ ...START, breeding }))).toEqual([3, 5]);
    for (const b of OPEN) for (const l of Object.keys(STEPS[b])) expect(GROWS[b]).toContain(Number(l));
  });
  it('has computer stables build when they can afford to', () => {
    const st = ranch(fresh(true));
    for (const s of st.stables) s.cash = 900_000;
    for (const s of computers(st).stables) expect(s.built).toBe(BUILDS);
    for (const s of st.stables) s.cash = 60_000;
    for (const s of computers(st).stables) expect(s.built).toBe(0);
  });
});

describe('what buildings do', () => {
  const life = () => fresh().horses.h1!.life;
  it('racing barn: a race tires a horse less', () => {
    expect(afterRace(life(), 'main', 0.64).condition).toBeGreaterThan(afterRace(life(), 'main').condition);
  });
  it('breeding barn: foals start ahead', () => {
    const foal = (breeding: number) => {
      let st = rich(ranch(fresh()), { breeding });
      const mare = horsesOf(st, 's0').find((h) => h.life.sex === 'filly')!.id;
      st = ranch(act(st, { type: 'breed', stable: 's0', horse: mare, stud: st.sires[0]!.id }), FOAL_WEEK);
      return horsesOf(st, 's0').find((h) => h.dam === mare)!.life.trained.speed;
    };
    expect(foal(1)).toBe(0);
    expect(foal(5)).toBeCloseTo(0.32);
  });
  it('training track: more from the same work, and two abilities at level 5', () => {
    const at = (track: number, also?: 'heart') => { const st = rich(ranch(fresh()), { track }); return { st, job: { type: 'job', stable: 's0', horse: 'h1', job: { name: 'speed', hard: true, ...(also && { also }) } } as SeasonAction }; };
    const gain = (track: number, also?: 'heart') => { const { st, job } = at(track, also), was = abilitiesNow(st.horses.h1!.life), now = abilitiesNow(act(st, job, { type: 'next' }).horses.h1!.life); return [now.speed - was.speed, now.heart - was.heart]; };
    expect(gain(4)[0]).toBeGreaterThan(gain(1)[0]!);
    const { st, job } = at(4, 'heart');
    expect(why(st, job)).toMatch(/better training track/);
    expect(gain(5, 'heart')[1]).toBeGreaterThan(1);
  });
  it('great track: a young horse passes its natural best, keeps it, and is never set back', () => {
    let l = life();
    const work = (reach: number) => { l = afterWeek({ ...l, condition: 100 }, 'hard', ['speed'], false, 'oats', { drill: 1.54, reach }); };
    for (let i = 0; i < 20; i++) work(1);
    expect(l.trained.speed).toBeCloseTo(1, 2);
    for (let i = 0; i < 20; i++) work(1.25);
    const best = l.trained.speed;
    expect(best).toBeCloseTo(1.25, 2);
    work(1);
    expect(l.trained.speed).toBe(best);
  });
  it('shows a stable its own levels', () => {
    expect(seasonView(rich(ranch(fresh()), { racing: 4 }), 's0', { left: null, racing: false }).me.stalls.racing).toBe(6);
  });
});
