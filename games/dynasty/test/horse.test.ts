import { describe, expect, it } from 'vitest';
import { runRace } from '../src/bots/run';
import { layoutOf } from '../src/engine/circuit';
import { crowdHurts, limit, onGround, sprayHurts, type Ground } from '../src/engine/conditions';
import { ABILITIES, answer, ORDINARY, type Horse, type Temper } from '../src/engine/horse';
import { apply, GATES, startRace } from '../src/engine/race';
import { abilitiesNow, afterRace, afterWeek, bloomOf, breed, canBreed, ceiling, coatOf, geld, raceDay, shapeOf, tired, type Genes, type Life } from '../src/engine/life';

const plain = (o: Partial<Horse> = {}): Horse => ({ name: 'Plain', owner: null, style: 'midpack', speed: 75, accel: 75, stamina: 75, agility: 75, grit: 75, jockey: 75, ...ORDINARY, ...o });
const light: Ground = { mud: 'light', turf: false };
const heavy: Ground = { mud: 'heavy', turf: false };
const genes = (o: Partial<Genes> = {}): Genes => ({
  abilities: { speed: [90, 70], accel: [80, 80], stamina: [75, 85], agility: [70, 80], grit: [80, 80] },
  bloom: [0, 0], tough: [50, 50], wet: [0, 0], temper: ['calm', 'fiery'], style: ['front', 'closer'], quirks: ['quick', null],
  feed: ['mash', 'mash'], gut: [null, null], takes: ['pain', 'pain'], dull: [null, null], allergy: [null, null], coat: { black: [true, false], bay: [true, false], grey: [false, false], dark: [false, false] }, ...o,
});
const life = (o: Partial<Life> = {}): Life => ({ name: 'Test', sex: 'colt', genes: genes(), age: 4, trained: { speed: 1, accel: 1, stamina: 1, agility: 1, grit: 1 }, seasoning: 0.4, condition: 100, ...o });

describe('mud and traffic', () => {
  it('only ever limit a horse, and a mud lover the least', () => {
    for (const g of [light, heavy]) for (const wet of [-1, 0, 1]) {
      const h = plain({ wet });
      for (const k of ABILITIES) expect(onGround(h, g)[k]).toBeLessThanOrEqual(h[k]);
    }
    const accel = (wet: number) => onGround(plain({ wet }), heavy).accel;
    expect(accel(1)).toBe(75);
    expect(accel(0)).toBeGreaterThan(accel(-1) + 3);
    expect(onGround(plain({ wet: -1 }), { mud: 'dry', turf: false })).toEqual(onGround(plain(), { mud: 'dry', turf: false }));
  });

  it('ask for Grit, which Agility cannot replace, and turf is kinder', () => {
    const gritty = plain({ grit: 90 }), agile = plain({ agility: 90 });
    for (const g of [light, heavy]) {
      expect(limit(gritty, g)).toBeLessThan(limit(plain(), g));
      expect(limit(agile, g)).toBe(limit(plain(), g));
    }
    expect(crowdHurts(gritty)).toBeLessThan(crowdHurts(plain()));
    expect(crowdHurts(agile)).toBe(crowdHurts(plain()));
    expect(limit(plain(), { mud: 'heavy', turf: true })).toBeLessThan(limit(plain(), heavy));
    expect(onGround(plain(), heavy).stamina).toBeLessThan(onGround(plain(), light).stamina - 1);
  });

  it('bother a green, timid or mud-hating horse most', () => {
    expect(sprayHurts(plain({ wet: -1 }), heavy)).toBeGreaterThan(sprayHurts(plain({ wet: -1, seasoning: 1 }), heavy));
    expect(sprayHurts(plain(), light)).toBeLessThan(sprayHurts(plain(), heavy));
    const nerves = (temper: Temper) => crowdHurts(plain({ temper }));
    expect(Math.max(...(['calm', 'fiery', 'stubborn', 'bold'] as Temper[]).map(nerves))).toBeLessThan(nerves('timid'));
    expect(Math.min(...(['calm', 'fiery', 'stubborn', 'timid'] as Temper[]).map(nerves))).toBeGreaterThan(nerves('bold'));
  });

  it('put mud on the horses that run behind, and only on a wet track', () => {
    const field = (['front', 'front', 'stalker', 'stalker', 'midpack', 'midpack', 'closer', 'closer'] as const).map((style, i) => plain({ style, name: `H${i}` }));
    const wet = runRace('sierra', field, 5, [], heavy).st.runners.map((r) => r.grime);
    const dry = runRace('sierra', field, 5).st.runners.map((r) => r.grime);
    expect(Math.max(...wet)).toBeGreaterThan(0.6);
    expect(Math.min(...wet)).toBeLessThan(0.5);
    expect(Math.max(...dry)).toBeLessThan(0.15);
  });
});

describe('Agility', () => {
  const field = (o: Partial<Horse>) => Array.from({ length: GATES }, (_, i) => plain({ name: `H${i}`, ...(i === 3 ? o : {}) }));
  /** Drives one horse alone, well clear of the rest, and says how it went. */
  const alone = (o: Partial<Horse>, togo: number, steer: 0 | 1, ticks: number) => {
    let st = startRace(layoutOf('sierra'), field(o), 9);
    const at = layoutOf('sierra').distance - togo;
    st = { ...st, t: 60, runners: st.runners.map((r, i) => (i === 3 ? { ...r, s: at, v: r.even, lane: 1, tank: 0.6 } : { ...r, s: 0 })) };
    if (steer) st = apply(st, { type: 'ride', gate: 3, steer, reins: false }).state;
    for (let i = 0; i < ticks; i++) st = apply(st, { type: 'tick' }).state;
    return { ran: st.runners[3]!.s - at, lane: st.runners[3]!.lane };
  };
  const agile = { agility: 90 }, clumsy = { agility: 60 };

  it('carries speed round a turn and does nothing on the straight', () => {
    const { home } = layoutOf('sierra').shape;
    expect(alone(agile, home + 250, 0, 150).ran).toBeGreaterThan(alone(clumsy, home + 250, 0, 150).ran + 0.5);
    expect(alone(agile, home - 20, 0, 90).ran).toBeCloseTo(alone(clumsy, home - 20, 0, 90).ran, 6);
  });

  it('moves over sooner when asked', () => {
    expect(alone(agile, 250, 1, 40).lane).toBeGreaterThan(alone(clumsy, 250, 1, 40).lane * 1.2);
  });
});

describe('temperament', () => {
  it('moves the best whips around without making any horse simply better', () => {
    const row = (temper: Temper, seasoning = 0) => [0, 1, 2, 3, 4, 5].map((n) => answer({ temper, seasoning }, n));
    const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
    for (const t of ['calm', 'fiery', 'stubborn', 'timid', 'bold'] as Temper[]) expect(sum(row(t))).toBeCloseTo(4.26, 1);
    expect(row('fiery')[0]).toBeGreaterThan(row('fiery')[5]! * 3);
    expect(row('stubborn')[5]).toBeGreaterThan(row('stubborn')[0]! * 2);
    expect(new Set(row('calm')).size).toBe(1);
    expect(row('fiery', 1)[0]).toBeLessThan(row('fiery')[0]!);
  });
});

describe('a life', () => {
  it('grows to a peak at 4 and 5 and fades unevenly, Grit last', () => {
    const at = (age: number, o = {}) => abilitiesNow(life({ age, ...o }));
    const total = (age: number) => ABILITIES.reduce((n, k) => n + at(age)[k], 0) / 5;
    expect(total(4) - total(2)).toBeCloseTo(15, 0);
    expect(total(4) - total(3)).toBeCloseTo(4, 0);
    expect(total(5)).toBeCloseTo(total(4), 5);
    expect(total(9)).toBeLessThan(total(7));
    expect(at(5).speed - at(8).speed).toBeGreaterThan((at(5).grit - at(8).grit) * 2.5);
  });

  it('lets some come early and others late', () => {
    const early = { genes: genes({ bloom: [-1, -1] }) }, late = { genes: genes({ bloom: [1, 1] }) };
    expect([bloomOf(early.genes), bloomOf(late.genes), bloomOf(genes())]).toEqual(['early', 'late', 'normal']);
    const speed = (age: number, o: Partial<Life>) => abilitiesNow(life({ age, ...o })).speed;
    expect(speed(3, early)).toBeGreaterThan(speed(3, late) + 4);
    expect(speed(7, early)).toBeLessThan(speed(7, late) - 2);
  });

  it('gives a gelding a longer career and no foals', () => {
    const colt = life({ age: 8 }), g = geld(colt);
    expect(abilitiesNow(g).speed).toBeGreaterThan(abilitiesNow(colt).speed);
    expect([canBreed(colt), canBreed(g)]).toEqual([true, false]);
    expect(geld(life({ sex: 'filly' })).sex).toBe('filly');
    expect(raceDay(g, null, 75).seasoning).toBeGreaterThan(raceDay(colt, null, 75).seasoning);
  });

  it('tires with racing, recovers with rest, and shows it in five words', () => {
    let rested = life(), worked = life();
    for (let i = 0; i < 2; i++) {
      rested = afterWeek(afterRace(rested, 'main'), 'rest');
      worked = afterWeek(afterRace(worked, 'main'), 'light', ['speed']);
    }
    expect([rested.condition, worked.condition]).toEqual([48, 14]);
    expect([100, 85, 65].map(tired)).toEqual([0, 0, 2]);
    expect(raceDay(worked, null, 75).speed).toBeLessThan(raceDay(rested, null, 75).speed);
    expect([95, 70, 50, 30, 5].map(shapeOf)).toEqual(['Peak', 'Fresh', 'Fair', 'Tired', 'Exhausted']);
    const tough = life({ genes: genes({ tough: [90, 90] }) }), frail = life({ genes: genes({ tough: [10, 10] }) });
    expect(afterRace(tough, 'main').condition).toBeGreaterThan(afterRace(frail, 'main').condition);
  });

  it('learns from racing and training, and never trains past its ceiling', () => {
    let l = life({ seasoning: 0, trained: { speed: 0, accel: 0, stamina: 0, agility: 0, grit: 0 } });
    const before = abilitiesNow(l).speed;
    for (let i = 0; i < 40; i++) l = afterRace(afterWeek(l, 'hard', ['speed']), 'minor');
    expect(l.seasoning).toBeGreaterThan(0.8);
    expect(l.seasoning).toBeLessThan(1);
    expect(abilitiesNow(l).speed).toBeGreaterThan(before + 7);
    expect(abilitiesNow(l).speed).toBeLessThanOrEqual(ceiling(l.genes).speed);
  });
});

describe('breeding', () => {
  const foals = (a: Genes, b: Genes, n = 400) => {
    const out: Genes[] = [];
    let seed = 7;
    for (let i = 0; i < n; i++) {
      const f = breed(a, b, seed);
      seed = f.seed;
      out.push(f.genes);
    }
    return out;
  };

  it('gives a foal one value from each parent, so a plain mare can hide a star', () => {
    const star = genes(), hidden = genes({ abilities: { ...genes().abilities, speed: [95, 45] } });
    const speeds = foals(star, hidden).map((f) => ceiling(f).speed);
    expect(Math.max(...speeds)).toBeGreaterThan(90);
    expect(Math.min(...speeds)).toBeLessThan(60);
    expect(speeds.reduce((a, b) => a + b, 0) / speeds.length).toBeCloseTo(75, -0.5);
    expect(breed(star, hidden, 3)).toEqual(breed(star, hidden, 3));
  });

  it('follows the real coat rules', () => {
    const coat = (black: boolean, bay: boolean, grey = false): Genes => genes({ coat: { black: [black, black], bay: [bay, bay], grey: [grey, false], dark: [false, false] } });
    expect([coatOf(coat(false, true)), coatOf(coat(true, true)), coatOf(coat(true, false)), coatOf(coat(true, true, true))]).toEqual(['chestnut', 'bay', 'black', 'grey']);
    // Two chestnuts only ever have chestnuts, and a grey needs a grey parent.
    expect(new Set(foals(coat(false, true), coat(false, false), 60).map(coatOf))).toEqual(new Set(['chestnut']));
    expect(foals(coat(true, true), coat(true, false), 60).map(coatOf)).not.toContain('grey');
  });
});
