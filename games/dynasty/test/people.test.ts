import { describe, expect, it } from 'vitest';
import { computers, playStep } from '../src/bots/season';
import { seasonView } from '../src/app/seasonView';
import { cardsOf, type Step } from '../src/engine/calendar';
import { newName, suits } from '../src/engine/horseNames';
import { afterWeek, habitsOf } from '../src/engine/life';
import { badHabit, coach, enough, EVEN, feels, please, rides, staffOf, trainerOf, type Person } from '../src/engine/people';
import { lastName, LONGEST_PERSON, newPersonName } from '../src/engine/peopleNames';
import { apply, horsesOf, newSeason, runners, stableOf, type Season, type SeasonAction } from '../src/engine/season';
import { kept, looks, OFFERS, wants } from '../src/engine/staff';
import { selling } from '../src/engine/market';

const people = (n: number, cpu = false) => Array.from({ length: n }, (_, i) => ({ id: `s${i}`, name: `Stable ${i}`, owner: `P${i}`, color: 'green', cpu }));
const act = (st: Season, ...as: SeasonAction[]) => as.reduce((s, a) => apply(s, a).state, st);
const why = (st: Season, a: SeasonAction) => apply(st, a).events.flatMap((e) => (e.type === 'refused' ? [e.why] : []))[0];
const to = (st: Season, step: Step, week = st.now.week, year = st.now.year): Season => {
  for (let i = 0; i < 400 && !(st.now.step === step && st.now.week === week && st.now.year === year); i++) {
    if (st.now.step === 'race') st = act(st, { type: 'finish', slot: 'main', order: st.field.main }, { type: 'finish', slot: 'minor', order: st.field.minor });
    st = act(st, { type: selling(st) ? 'hammer' : 'next' });
  }
  return st;
};
const signing = (n = 3) => { const st = structuredClone(to(newSeason(people(n), 21), 'signing', 0, 2)); for (const s of st.stables) s.cash = 400_000; return st; };
const bid = (stable: string, who: Person, amount: number | null): SeasonAction => ({ type: 'sign', stable, who: who.id, amount });

describe('names', () => {
  it('never gives a filly a gentleman’s name, or a colt a lady’s', () => {
    const d = { seed: 9 };
    for (let i = 0; i < 3000; i++) {
      const filly = newName(d, new Set(), 'filly', i % 2 ? 'cheap' : 'plain', 'Harbor'), colt = newName(d, new Set(), 'colt', i % 2 ? 'cheap' : 'plain', 'Harbor');
      expect(filly).not.toMatch(/Gentleman|Mister|Colonel|Brother|'s Boy|Romeo|Sons$/);
      expect(colt).not.toMatch(/Daughter|Miss |Lady|Sister|'s Girl|Duchess|Queen|Her Own/);
    }
    expect(suits('Tulsa Gentleman', 'filly')).toBe(false);
    expect(suits('Tulsa Gentleman', 'colt')).toBe(true);
  });
  it('gives everyone their own surname, short enough for a phone', () => {
    const d = { seed: 3 }, taken = new Set<string>();
    for (let i = 0; i < 40; i++) taken.add(newPersonName(d, taken, i % 2 ? 'jockey' : 'trainer'));
    expect(new Set([...taken].map(lastName)).size).toBe(40);
    for (const n of taken) expect(n.length).toBeLessThanOrEqual(LONGEST_PERSON);
  });
});

describe('the first year', () => {
  it('gives every stable the same plain jockey and trainer', () => {
    const st = newSeason(people(8), 4);
    for (const s of st.stables) for (const role of ['jockey', 'trainer'] as const) expect(staffOf(st, s.id, role).map((p) => p.skill)).toEqual([EVEN]);
    for (const role of ['jockey', 'trainer'] as const) expect(st.people.filter((p) => p.role === role)).toHaveLength(enough(st, role));
  });
  it('keeps it that way until Signing Day', () => {
    const st = to(newSeason(people(2), 4), 'ranch', 1), mine = staffOf(st, 's0', 'jockey')[0]!;
    expect(why(st, { type: 'letGo', stable: 's0', who: mine.id })).toMatch(/next winter/);
  });
});

describe('Signing Day', () => {
  it('starts everyone with an offer to stay', () => {
    const st = signing();
    for (const s of st.stables) expect(st.bids[s.id]!.map((b) => b.who).sort()).toEqual(st.people.filter((p) => p.boss === s.id).map((p) => p.id).sort());
  });
  it('takes the best looking offer, and only the signed one is paid', () => {
    let st = signing();
    const star = st.people.filter((p) => p.role === 'jockey' && !p.boss).sort((a, b) => b.skill - a.skill)[0]!;
    star.nature = 'easygoing';
    const ask = wants(st, star, st.stables[0]!), before = st.stables.map((s) => s.cash);
    st = act(st, ...st.stables.flatMap((s) => (st.bids[s.id] ?? []).map((b) => ({ type: 'sign', stable: s.id, who: b.who, amount: null }) as SeasonAction)), bid('s0', star, ask), bid('s1', star, ask + 20_000), { type: 'next' });
    expect(st.now.step).toBe('signed');
    expect(st.people.find((p) => p.id === star.id)!.boss).toBe('s1');
    expect(st.stables.map((s) => s.cash)).toEqual([before[0], before[1]! - ask - 20_000, before[2]]);
  });
  it('lets loyalty beat a bigger offer from a stranger', () => {
    const st = signing(), p = st.people.find((x) => x.role === 'jockey')!, [a, b] = st.stables as [typeof st.stables[0], typeof st.stables[0]];
    p.nature = 'easygoing';
    p.loyal = { [a!.id]: 90, [b!.id]: 35 };
    expect(feels(p, a!.id)).toBe('Loyal');
    expect(looks(st, p, a!, 40_000)).toBeGreaterThan(looks(st, p, b!, 50_000));
  });
  it('refuses low offers, too many offers and offers beyond the bank', () => {
    let st = signing();
    const free = st.people.filter((p) => p.role === 'jockey' && !p.boss);
    expect(why(st, bid('s0', free[0]!, 1_000))).toMatch(/wants more/);
    for (const p of free.slice(0, OFFERS - 1)) st = act(st, bid('s0', p, wants(st, p, st.stables[0]!)));
    expect(why(st, bid('s0', free[OFFERS - 1]!, 90_000))).toMatch(/offers to jockeys/);
    st = structuredClone(st);
    st.stables[0]!.cash = 30_000;
    expect(why(st, bid('s0', free[0]!, 90_000))).toMatch(/cash/);
  });
  it('is secret', () => {
    const st = signing(), p = st.people.filter((x) => x.role === 'jockey' && !x.boss)[0]!, view = (s: Season) => JSON.stringify(seasonView(s, 's0', { left: null, racing: false }).people);
    expect(view(act(st, bid('s1', p, 60_000)))).toBe(view(st));
    expect(view(st)).not.toMatch(/"best"|"loyal"/);
  });
});

describe('race day', () => {
  /** One stable with a horse in both of week 1's races. */
  const entered = (switched: boolean) => {
    let st = to(newSeason(people(1), 5), 'ranch', 1);
    st = to(act(st, { type: 'buyPlain', stable: 's0', age: 3 }), 'prep', 1);
    const [three, older] = [horsesOf(st, 's0').filter((h) => h.life.age === 3), horsesOf(st, 's0').find((h) => h.life.age === 4)!];
    st = act(st, { type: 'enter', stable: 's0', slot: 'main', horse: older.id }, { type: 'enter', stable: 's0', slot: 'minor', horse: three[0]!.id }, { type: 'switch', stable: 's0', on: switched }, { type: 'next' });
    return { st, jockey: staffOf(st, 's0', 'jockey')[0]!, main: st.riders.main[st.field.main.indexOf(older.id)], minor: st.riders.minor[st.field.minor.indexOf(three[0]!.id)] };
  };
  it('puts the jockey on the main race, unless told otherwise', () => {
    const a = entered(false), b = entered(true);
    expect([a.main, a.minor!.slice(0, 3)]).toEqual([a.jockey.id, 'day']);
    expect([b.minor, b.main!.slice(0, 3)]).toEqual([b.jockey.id, 'day']);
  });
  it('never puts one rider on two horses', () => {
    let st = newSeason(people(8, true), 8);
    for (let i = 0; i < 80; i++) { st = playStep(st); if (st.now.step === 'race') { const all = [...st.riders.main, ...st.riders.minor]; expect(all).toHaveLength(16); expect(new Set(all).size).toBe(16); } }
  }, 60_000);
  it('makes a horse go better for a better rider, a rider who knows it, and one who likes its style', () => {
    const { st, jockey } = entered(false), h = horsesOf(st, 's0')[0]!;
    jockey.gift = 'gate';
    jockey.way = h.life.genes.style[0] === 'front' ? 'closer' : 'front';
    jockey.knows = {};
    expect(rides(jockey, h).skill).toBe(EVEN);
    jockey.knows[h.id] = 9;
    expect(rides(jockey, h).skill).toBe(EVEN + 3);
    jockey.way = h.life.genes.style[0];
    expect(rides(jockey, h).skill).toBe(EVEN + 5);
    expect(runners(st, 'main').every((r) => r.jockey >= 60)).toBe(true);
  });
  it('pays the jockey and trainer from the winnings', () => {
    const { st, jockey } = entered(false), id = st.field.main.find((x) => st.horses[x]!.owner)!, purse = cardsOf(1).main.purse;
    const order = [id, ...st.field.main.filter((x) => x !== id)];
    const done = act(st, { type: 'next' }, { type: 'finish', slot: 'main', order }, { type: 'finish', slot: 'minor', order: [...st.field.minor].sort((a, b) => Number(!!st.horses[a]!.owner) - Number(!!st.horses[b]!.owner)) }, { type: 'next' });
    const won = purse * 0.6;
    expect(done.people.find((p) => p.id === jockey.id)!.purse).toBe(Math.round(won * 0.1));
    expect(trainerOf(done, 's0')!.purse).toBe(Math.round(won * 0.1));
    expect(kept(0)).toBeCloseTo(0.8);
    expect(kept(1)).toBeCloseTo(0.85);
    expect(kept(0, false)).toBeCloseTo(0.9);
  });
});

describe('trainers', () => {
  it('make work count for more, each in their own way', () => {
    const st = to(newSeason(people(1), 6), 'ranch', 1), t = trainerOf(st, 's0')!, h = horsesOf(st, 's0').find((x) => x.life.age === 4)!, base = { drill: 1, reach: 1 };
    const gain = (p: Person | null, k: 'speed' | 'grit' = 'speed') => { const l = { ...h.life, condition: 50 }; const n = afterWeek(l, 'hard', [k], false, 'oats', coach(p, h, base)); return n.trained[k] - l.trained[k]; };
    Object.assign(t, { skill: 95, gift: 'speed', way: 'gentle', knows: {} });
    expect(gain(t)).toBeCloseTo(gain(null) * 1.15 * 1.25);
    expect(gain(t, 'grit')).toBeCloseTo(gain(null, 'grit') * 1.15);
    t.knows[h.id] = 999;
    expect(gain(t, 'grit')).toBeCloseTo(gain(null, 'grit') * 1.2);
  });
  it('can cure a bad habit in the bye week, and its foals can still have it', () => {
    let st = structuredClone(to(newSeason(people(1), 6), 'ranch', 2));
    const h = horsesOf(st, 's0')[0]!;
    h.life.genes.quirks = ['railshy', null];
    expect(why(st, { type: 'plan', stable: 's0', project: { kind: 'cure', horse: h.id } })).toMatch(/bye/);
    st = to(act(st, { type: 'bye', stable: 's0', on: true }, { type: 'plan', stable: 's0', project: { kind: 'cure', horse: h.id } }), 'prep', 2);
    expect(badHabit(st.horses[h.id]!.life)).toBeNull();
    expect(habitsOf(st.horses[h.id]!.life)).toEqual([]);
    expect(st.horses[h.id]!.life.genes.quirks).toContain('railshy');
  });
});

describe('feelings', () => {
  it('grow with kindness, faster in a good bunkhouse, and fall further for the proud', () => {
    const st = newSeason(people(1), 2), s = stableOf(st, 's0')!, p = staffOf(st, 's0', 'jockey')[0]!, move = (by: number) => { const was = p.loyal.s0 ?? 35; please(p, s, by); return p.loyal.s0! - was; };
    p.nature = 'ambitious';
    const plain = move(10);
    s.levels.bunkhouse = 5;
    expect(move(10)).toBeGreaterThan(plain);
    const fall = move(-5);
    p.nature = 'proud';
    expect(move(-5)).toBeLessThan(fall);
  });
  it('remember a promise, kept or broken', () => {
    const run = (promise: boolean) => {
      let st = structuredClone(to(newSeason(people(1), 5), 'prep', 1)), p = staffOf(st, 's0', 'jockey')[0]!;
      p.nature = 'ambitious';
      st.promises = promise ? [{ stable: 's0', who: p.id, week: 1 }] : [];
      const h = horsesOf(st, 's0').find((x) => x.life.age === 4)!;
      const after = (enter: boolean) => { const x = to(act(st, ...(enter ? [{ type: 'enter', stable: 's0', slot: 'main', horse: h.id } as SeasonAction] : [])), 'results', 1); return x.people.find((q) => q.id === p.id)!.loyal.s0 ?? 35; };
      return [after(true), after(false)] as const;
    };
    expect(run(true)[0]).toBeGreaterThan(run(false)[0]);
    expect(run(true)[1]).toBeLessThan(run(false)[1]);
  });
  it('bring people to the door two or three times a year', () => {
    let st = newSeason(people(4, true), 12), n = 0;
    while (st.now.year < 5) { if (st.now.step === 'ranch') n += Object.keys(st.visits).length; st = playStep(st); }
    expect(n / 16).toBeGreaterThan(1.4);
    expect(n / 16).toBeLessThan(3.4);
  }, 60_000);
  it('let a jockey who knows a horse tell its owner about it', () => {
    let st = structuredClone(to(newSeason(people(1), 5), 'ranch', 1));
    const p = staffOf(st, 's0', 'jockey')[0]!, h = horsesOf(st, 's0')[0]!, ask: SeasonAction = { type: 'opinion', stable: 's0', who: p.id, horse: h.id };
    h.life.seasoning = 0;
    expect(why(st, ask)).toMatch(/ridden/);
    p.knows[h.id] = 1;
    const known = (s: Season) => seasonView(s, 's0', { left: null, racing: false }).me.horses.find((x) => x.id === h.id)!.temper;
    expect(known(st)).toBeNull();
    st = act(st, ask);
    expect(known(st)).not.toBeNull();
    expect(why(st, ask)).toMatch(/next week/);
  });
});

it('keeps people coming and going for ten years, and every computer stable staffed', async () => {
  let st = newSeason(people(6, true), 31), weeks = 0, short = 0;
  const first = new Set(st.people.map((p) => p.id));
  while (!st.over) {
    if (st.now.step === 'prep') for (const s of st.stables) { weeks++; if (!staffOf(st, s.id, 'jockey').length) short++; for (const role of ['jockey', 'trainer'] as const) expect(staffOf(st, s.id, role).length).toBeLessThanOrEqual(role === 'jockey' ? 2 : 1); }
    if (st.now.step === 'auction') await new Promise((done) => setTimeout(done)); // lets the test runner report back
    st = playStep(st);
  }
  expect(short / weeks).toBeLessThan(0.25);
  expect(st.people.filter((p) => !first.has(p.id)).length).toBeGreaterThan(8);
  expect(Math.max(...st.people.map((p) => p.skill))).toBeGreaterThan(80);
  expect(computers(st)).toBeDefined();
}, 180_000);
