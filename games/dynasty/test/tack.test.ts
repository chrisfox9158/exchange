import { describe, expect, it } from 'vitest';
import { opened } from './helpers';
import { seasonView } from '../src/app/seasonView';
import { DRY, limit, sprayHurts, type Ground } from '../src/engine/conditions';
import { ailing, danger, DRIP, RASH, strength, treat, type Care } from '../src/engine/health';
import { ORDINARY, type Horse } from '../src/engine/horse';
import { abilitiesNow, afterWeek, answerTo, breed, FAVORITE, LEFT, SICK, tasteOf, type Family, type Feed, type Genes } from '../src/engine/life';
import { selling } from '../src/engine/market';
import { predict } from '../src/engine/predict';
import { apply, barred, horsesOf, runners, stableOf, type Season, type SeasonAction } from '../src/engine/season';
import { lifted, WARE } from '../src/engine/shady';
import { fit, FITS, MUD_SHOES, PIECE_COST, PIECES, TACK, wear } from '../src/engine/tack';
import { layoutOf } from '../src/engine/circuit';

const act = (st: Season, ...as: SeasonAction[]) => as.reduce((s, a) => apply(s, a).state, st);
const why = (st: Season, a: SeasonAction) => apply(st, a).events.flatMap((e) => (e.type === 'refused' ? [e.why] : []))[0];
const plain = (o: Partial<Horse> = {}): Horse => ({ name: 'Plain', owner: null, style: 'midpack', speed: 75, accel: 75, stamina: 75, agility: 75, grit: 75, jockey: 75, ...ORDINARY, ...o });
const heavy: Ground = { mud: 'heavy', turf: false };
/** At a step of week 1, with the first stable's older horse and its genes changed for the test. */
function at(step: 'ranch' | 'prep', genes: Partial<Genes> = {}, more: object = {}) {
  let st = opened(['a', 'b'].map((id) => ({ id, name: id, owner: id, color: 'green', cpu: false })), 11);
  while (st.now.step !== step) st = act(st, { type: selling(st) ? 'hammer' : 'next' });
  st = structuredClone(st);
  const h = horsesOf(st, 'a').find((x) => x.life.age === 4)!;
  h.life.genes = { ...h.life.genes, gut: [null, null], takes: ['pain', 'pain'], dull: [null, null], allergy: [null, null], ...genes };
  Object.assign(h, more);
  return { st, id: h.id, h };
}

describe('tack', () => {
  it('helps the horses it is for and bothers the others, after a trial at half the effect', () => {
    const stubborn = plain({ temper: 'stubborn' }), timid = plain({ temper: 'timid' });
    expect(wear(stubborn, 'blinkers', 1).speed).toBe(75 + FITS);
    expect(wear(stubborn, 'blinkers', 0).speed).toBe(75 + FITS / 2);
    expect(wear(timid, 'blinkers', 1).speed).toBe(75 - FITS);
    expect(wear(plain({ temper: 'bold' }), 'blinkers', 1).speed).toBe(75);
  });
  it('hides a bad habit it is for and gets in the way of a good one, once it is used to it', () => {
    const h = plain({ quirks: ['idles', 'company'] });
    expect(wear(h, 'blinkers', 1).quirks).toEqual([]);
    expect(wear(h, 'blinkers', 0).quirks).toEqual(['idles', 'company']);
  });
  it('is never right for every horse, and leaves nobody without a use for it', () => {
    for (const p of PIECES) expect(TACK[p].bothers.tempers.length + TACK[p].bothers.quirks.length).toBeGreaterThan(0);
    for (const q of ['idles', 'railshy', 'slow', 'kickback'] as const) expect(PIECES.some((p) => fit('calm', [q], p) > 0)).toBe(true);
    for (const t of ['stubborn', 'timid', 'fiery', 'bold'] as const) expect(PIECES.some((p) => fit(t, [], p) > 0)).toBe(true);
  });
  it('makes a small difference to the odds', () => {
    const field = Array.from({ length: 8 }, () => plain({ temper: 'stubborn' })), on = field.map((h, i) => (i ? h : wear(h, 'blinkers', 1)));
    const gain = predict(on, layoutOf('empire'), DRY)[0]!.lengths - predict(field, layoutOf('empire'), DRY)[0]!.lengths;
    expect(gain).toBeGreaterThan(0.2);
    expect(gain).toBeLessThan(1);
  });
  it('is bought once for a horse, changed for free, and settled with the entries', () => {
    let { st, id } = at('prep');
    const cash = stableOf(st, 'a')!.cash, put = (piece: 'cups' | null): SeasonAction => ({ type: 'tack', stable: 'a', horse: id, piece });
    st = act(st, put('cups'), put(null), put('cups'));
    expect(stableOf(st, 'a')!.cash).toBe(cash - PIECE_COST);
    st = act(st, { type: 'enter', stable: 'a', slot: 'main', horse: id }, { type: 'next' });
    expect(why(st, put(null))).toMatch(/entries/);
    if (st.field.main.includes(id)) expect(runners(st, 'main').find((h) => h.name === st.horses[id]!.life.name)!.cups).toBe(true);
  });
  it('keeps dirt off with goggles, and grips with mud shoes, which only a wet dirt track allows', () => {
    expect(sprayHurts(plain({ cups: true }), heavy)).toBeLessThan(sprayHurts(plain(), heavy));
    expect(limit(plain({ grips: true }), heavy)).toBeCloseTo(limit(plain(), heavy) * 0.8);
    let { st, id } = at('prep');
    st = act(st, { type: 'enter', stable: 'a', slot: 'main', horse: id }, { type: 'next' });
    const shoes = (on: boolean): SeasonAction => ({ type: 'shoes', stable: 'a', horse: id, on });
    expect(why({ ...st, weather: 'clear' }, shoes(true))).toMatch(/wet/);
    const wet = { ...st, weather: 'heavy' as const }, cash = stableOf(wet, 'a')!.cash, shod = act(wet, shoes(true));
    expect(seasonView(wet, 'a', { left: null, racing: false }).shoes.map((x) => x.id)).toEqual([id]);
    expect(stableOf(shod, 'a')!.cash).toBe(cash - MUD_SHOES);
    expect(stableOf(act(shod, shoes(false)), 'a')!.cash).toBe(cash);
  });
});

describe('a horse’s stomach', () => {
  const taste = (gut: Genes['gut'], feed: Genes['feed'] = ['oats', 'oats']) => ({ ...at('ranch').h.life, condition: 40, genes: { ...at('ranch').h.life.genes, gut, feed } });
  it('has a favorite, may have a dislike, and rarely something it can’t handle', () => {
    const week = (gut: Genes['gut'], f: Feed, feed?: Genes['feed']) => afterWeek(taste(gut, feed), 'rest', [], false, f).condition, base = week([null, null], 'oats', ['salts', 'salts']);
    expect(week(['mash', null], 'mash') - base).toBeCloseTo(-LEFT);
    expect(week(['mash', 'mash'], 'mash') - base).toBeCloseTo(-SICK);
    expect(week(['mash', 'mash'], 'mash', ['mash', 'oats']) - base).toBeCloseTo(8 + FAVORITE);
    expect(tasteOf(taste([null, 'mash']).genes, 'mash')).toBe('fine');
  });
  it('gets nothing from a feed it won’t finish', () => {
    const l = { ...taste(['protein', null]), trained: { speed: 0, accel: 0, stamina: 0, agility: 0, grit: 0 } };
    expect(afterWeek(l, 'hard', ['speed'], false, 'protein').trained.speed).toBeCloseTo(afterWeek(l, 'hard', ['speed'], false, 'oats').trained.speed);
  });
  it('comes from its parents', () => {
    const bad = { ...taste(['mash', 'mash']).genes, allergy: ['pain', 'pain'] as Genes['allergy'] }, fine = { ...taste([null, null]).genes };
    for (let seed = 1; seed < 20; seed++) {
      const both = breed(bad, bad, seed).genes, one = breed(bad, fine, seed).genes;
      expect(tasteOf({ ...both, feed: ['oats', 'oats'] }, 'mash')).toBe('sick');
      expect(tasteOf(one, 'mash')).not.toBe('sick');
      expect(answerTo(one, 'pain')).toBe('allergic');
    }
  });
  it('shows its owner only what has been tried', () => {
    const { st, id } = at('ranch', { gut: ['mash', null], feed: ['oats', 'oats'] }), mine = (x: Season) => seasonView(x, 'a', { left: null, racing: false }).me.horses.find((h) => h.id === id)!;
    expect(mine(st).tastes.mash).toBeUndefined();
    const fed = act(st, { type: 'feed', stable: 'a', horse: id, feed: 'mash' }, { type: 'next' });
    expect(mine(fed).tastes.mash).toBe('dislikes');
  });
});

describe('medicine', () => {
  const genes = (how: 'best' | 'fine' | 'weak' | 'allergic', f: Family): Partial<Genes> => ({ takes: how === 'best' ? [f, f] : f === 'pain' ? ['fluid', 'fluid'] : ['pain', 'pain'], dull: how === 'weak' ? [f, null] : [null, null], allergy: how === 'allergic' ? [null, f] : [null, null] });
  const vet = (id: string, care: Care | 'blood'): SeasonAction => ({ type: 'vet', stable: 'a', horse: id, care });
  it('works better or worse from horse to horse', () => {
    const drip = (how: 'best' | 'fine' | 'weak') => { const { h } = at('ranch', genes(how, 'fluid')); h.life = { ...h.life, condition: 40 }; treat(h, 'drip'); return h.life.condition - 40; };
    expect(drip('fine')).toBeCloseTo(DRIP);
    expect(drip('best')).toBeGreaterThan(DRIP);
    expect(drip('weak')).toBeLessThan(DRIP);
    const sore = (how: 'best' | 'fine' | 'weak') => { const { st, id } = at('ranch', genes(how, 'hormone'), { sore: 2 }), after = act(st, vet(id, 'inject')); return [after.horses[id]!.sore, barred(after, after.horses[id]!, 'main')]; };
    expect(sore('best')).toEqual([0, null]);
    expect(sore('fine')).toEqual([0, 'Treated this week']);
    expect(sore('weak')).toEqual([1, 'Treated this week']);
    const bute = (how: 'best' | 'fine' | 'weak') => { const { h } = at('ranch', genes(how, 'pain'), { sore: 2, care: 'bute' }); return [ailing(h), danger(h)]; };
    expect(bute('weak')[0]).toBeGreaterThan(bute('fine')[0]!);
    expect(bute('best')[1]).toBeLessThan(bute('fine')[1]!);
  });
  it('brings an allergic horse out in hives, and is refused from then on', () => {
    const { st, id, h } = at('ranch', genes('allergic', 'fluid')), after = act(st, vet(id, 'drip')).horses[id]!;
    expect(after.life.condition).toBe(h.life.condition - RASH);
    expect(after.out?.name).toMatch(/allergic/);
    const again = at('ranch', genes('allergic', 'fluid'), { reacts: ['fluid'] });
    expect(why(again.st, vet(again.id, 'drip'))).toMatch(/allergic/);
  });
  it('wears off as a horse gets used to it', () => {
    const { h } = at('ranch', genes('fine', 'fluid')), first = strength(h, 'drip');
    treat(h, 'drip');
    expect(strength(h, 'drip')).toBeLessThan(first);
  });
  it('is all in the blood test, bought once', () => {
    const { st, id } = at('ranch', genes('allergic', 'breath')), after = act(st, vet(id, 'blood'));
    const { meds } = seasonView(after, 'a', { left: null, racing: false }).me.horses.find((x) => x.id === id)!;
    expect(meds.breath).toBe('allergic');
    expect(Object.keys(meds)).toHaveLength(4);
    expect(why(after, vet(id, 'blood'))).toMatch(/tested/);
  });
  it('goes for what Ray sells too', () => {
    const lift = (how: 'best' | 'fine' | 'weak') => { const { h } = at('ranch', genes(how, 'fluid'), { dope: { what: 'shake', left: 1 } }), a = { ...abilitiesNow(h.life), stamina: 60 }; lifted(h, a); return a.stamina - 60; };
    expect(lift('fine')).toBe(WARE.shake.lifts.stamina);
    expect(lift('best')).toBeGreaterThan(lift('fine'));
    expect(lift('weak')).toBeLessThan(lift('fine'));
    const { st, id } = at('ranch', genes('allergic', 'fluid'), {});
    st.calls = { a: { has: ['shake', 'epo'] } };
    const after = act(st, { type: 'deal', stable: 'a', horse: id, what: 'shake' }).horses[id]!;
    expect(after.dope).toBeNull();
    expect(after.out?.name).toMatch(/allergic/);
  });
});
