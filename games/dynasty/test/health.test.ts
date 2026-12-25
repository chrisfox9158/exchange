import { describe, expect, it } from 'vitest';
import { opened } from './helpers';
import { seasonView } from '../src/app/seasonView';
import { START } from '../src/engine/buildings';
import { afterRun, ailing, danger, legsOf, mend, settleLegs, type Injury, type Sore } from '../src/engine/health';
import { raceDay } from '../src/engine/life';
import { appraise, selling } from '../src/engine/market';
import { apply, barred, horsesOf, newSeason, stableOf, type GameHorse, type Season, type SeasonAction } from '../src/engine/season';

const act = (st: Season, ...as: SeasonAction[]) => as.reduce((s, a) => apply(s, a).state, st);
const why = (st: Season, a: SeasonAction) => apply(st, a).events.flatMap((e) => (e.type === 'refused' ? [e.why] : []))[0];
/** At the ranch in week 1, with the first horse changed for the test. */
const ranch = (change: Partial<GameHorse> = {}, vet = 0, seed = 11) => {
  let st = opened([0, 1, 2].map((i) => ({ id: `s${i}`, name: `Stable ${i}`, owner: `P${i}`, color: 'green', cpu: false })), seed);
  while (st.now.step !== 'ranch') st = act(st, { type: selling(st) ? 'hammer' : 'next' });
  st = structuredClone(st);
  const s = stableOf(st, 's0')!, h = horsesOf(st, 's0').find((x) => x.life.age === 4)!;
  s.levels = { ...START, vet };
  // Its blood is ordinary, so every medicine does what it says.
  h.life.genes = { ...h.life.genes, takes: ['breath', 'breath'], dull: [null, null], allergy: [null, null] };
  Object.assign(h, change);
  return { st, id: h.id };
};
const vet = (horse: string, care: 'check' | 'ice' | 'inject' | 'bute'): SeasonAction => ({ type: 'vet', stable: 's0', horse, care });
const out = (kind: Injury['kind'], weeks: number) => ({ out: { name: 'a pulled muscle', kind, weeks } });
/** What happens to a horse over many races from the same start. */
const many = (change: Partial<GameHorse>, condition = 100, n = 3000) => {
  const { st, id } = ranch(change), kinds = { none: 0, week: 0, season: 0, career: 0, ban: 0 };
  for (let i = 0; i < n; i++) { const h = structuredClone(st.horses[id]!); h.life.condition = condition; kinds[afterRun(st, h, 'main', null)?.kind ?? 'none']++; }
  return { ...kinds, all: 1 - kinds.none / n };
};

describe('getting hurt', () => {
  it('is uncommon for a sound horse, and likelier for a tired or sore one', () => {
    const sound = many({}), tired = many({}, 40), sore = many({ sore: 2 });
    expect(sound.all).toBeLessThan(0.08);
    expect(tired.all).toBeGreaterThan(sound.all * 1.6);
    expect(sore.all).toBeGreaterThan(sound.all * 4);
    expect(sound.week).toBeGreaterThan(sound.season * 5);
  });
  it('ends a career only when a very sore horse is raced again and again', () => {
    expect(many({}).career + many({ sore: 1 }, 30).career + many({ sore: 2, pushed: 0 }, 30).career).toBe(0);
    expect(many({ sore: 2, pushed: 1 }).career).toBeGreaterThan(0);
  });
  it('keeps an injured horse out of races and work until it heals', () => {
    const { st, id } = ranch(out('week', 2)), h = st.horses[id]!;
    expect(barred(st, h, 'main')).toBe('Injured');
    expect(why(st, { type: 'job', stable: 's0', horse: id, job: { name: 'speed', hard: false } })).toMatch(/rest/);
    mend(st, h);
    expect(h.out?.weeks).toBe(1);
    mend(st, h);
    expect(h.out).toBeNull();
  });
  it('never heals a career injury, and the horse can still breed', () => {
    const { st, id } = ranch(out('career', 99));
    for (let i = 0; i < 200; i++) mend(st, st.horses[id]!);
    expect(st.horses[id]!.out).not.toBeNull();
    expect(act(st, { type: 'retire', stable: 's0', horse: id }).horses[id]!.place).toBe('breeding');
  });
  it('lowers the price of a hurt horse, but not of a sore one', () => {
    const at = (change: Partial<GameHorse>) => { const { st, id } = ranch(change); return appraise(st, st.horses[id]!); };
    expect(at(out('season', 99))).toBeLessThan(at({}));
    expect(at({ sore: 2 })).toBe(at({}));
  });
});

describe('sore legs', () => {
  it('cost abilities, unless a painkiller hides them', () => {
    const { st, id } = ranch({ sore: 2 }), h = st.horses[id]!;
    expect(raceDay(h.life, null, 75, ailing(h)).speed).toBeLessThan(raceDay(h.life, null, 75).speed);
    const eased = act(st, vet(id, 'bute')).horses[id]!;
    expect(ailing(eased)).toBe(0);
    expect(danger(eased)).toBeGreaterThan(danger(h));
  });
  it('ease a step with a week of rest', () => {
    const { st, id } = ranch({ sore: 2 });
    settleLegs(st, st.horses[id]!, 'rest', null);
    expect(st.horses[id]!.sore).toBe(1);
  });
  it('hide until they are bad, unless a vet looks or the clinic is good', () => {
    const known = (sore: Sore, level = 0, more: Partial<GameHorse> = {}) => { const { st, id } = ranch({ sore, ...more }, level); return legsOf(st.horses[id]!, stableOf(st, 's0')!); };
    expect([known(1), known(0), known(2)]).toEqual([null, null, 2]);
    expect([known(1, 3), known(0, 3), known(1, 0, { checked: true })]).toEqual([1, 0, 1]);
    const { st, id } = ranch({ sore: 1 });
    expect(seasonView(st, 's0', { left: null, racing: false }).me.horses.find((h) => h.id === id)!.legs).toBeNull();
  });
});

describe('the vet', () => {
  it('treats a horse once a week, for half price with a clinic', () => {
    const spent = (level: number) => { const { st, id } = ranch({ sore: 2 }, level); return stableOf(st, 's0')!.cash - stableOf(act(st, vet(id, 'inject')), 's0')!.cash; };
    expect([spent(0), spent(1)]).toEqual([8_000, 4_000]);
    const { st, id } = ranch({ sore: 2 });
    expect(why(act(st, vet(id, 'ice')), vet(id, 'bute'))).toMatch(/Already/);
    expect(why(act(st, vet(id, 'check')), vet(id, 'ice'))).toBeUndefined();
  });
  it('ice takes a step off and rules out hard work, and an injection rules out this week’s race', () => {
    const { st, id } = ranch({ sore: 2 }), iced = act(st, vet(id, 'ice')), shot = act(st, vet(id, 'inject'));
    expect(iced.horses[id]!.sore).toBe(1);
    expect(why(iced, { type: 'job', stable: 's0', horse: id, job: { name: 'speed', hard: true } })).toMatch(/wraps/);
    expect(shot.horses[id]!.sore).toBe(0);
    expect(barred(shot, shot.horses[id]!, 'main')).toMatch(/Treated/);
  });
  it('at the track, scratches some very sore horses and fills their gates', () => {
    let pulled = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const { st, id } = ranch({ sore: 2 }, 0, seed);
      // Kept in work, so a week of rest doesn't ease it.
      let next = act(st, { type: 'job', stable: 's0', horse: id, job: { name: 'speed', hard: true } }, { type: 'next' });
      next = act(next, { type: 'enter', stable: 's0', slot: 'main', horse: id }, { type: 'next' });
      expect(next.field.main).toHaveLength(8);
      if (next.scratched.includes(id)) { pulled++; expect(next.field.main).not.toContain(id); }
    }
    expect(pulled).toBeGreaterThan(5);
    expect(pulled).toBeLessThan(25);
  });
});
