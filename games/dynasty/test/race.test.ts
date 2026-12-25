import { describe, expect, it } from 'vitest';
import { runRace, type Plan } from '../src/bots/simulate';
import { CIRCUIT, layoutOf } from '../src/engine/circuit';
import { fillField, PICKS } from '../src/engine/names';
import { apply, clock, LENGTH, margin, parTime, rideView, startRace, stretchCall, timed, TIMING, type RaceState } from '../src/engine/race';

const field = (seed: number) => fillField([], seed).field;
const run = (st: RaceState, seconds: number) => {
  for (let i = 0; i < seconds * 30; i++) st = apply(st, { type: 'tick' }).state;
  return st;
};
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;

describe('a race', () => {
  it('plays out the same way from the same seed, and never changes its input', () => {
    const a = runRace('grange', field(3), 9);
    const b = runRace('grange', field(3), 9);
    expect(a.st).toEqual(b.st);
    const st = startRace(layoutOf('grange'), field(3), 9);
    const copy = structuredClone(st);
    apply(st, { type: 'tick' });
    apply(st, { type: 'ride', gate: 0, steer: 1, reins: true });
    expect(st).toEqual(copy);
  });

  it('takes as long as the real thing at every distance', () => {
    for (const m of CIRCUIT) {
      const wins = [1, 2, 3].map((s) => Math.min(...runRace(m.id, field(s), s).st.runners.map((r) => r.finish!)));
      expect(Math.abs(mean(wins) / parTime(m.distance) - 1), m.track).toBeLessThan(0.02);
    }
  });

  it('gets all eight home with eight different places', () => {
    const { st } = runRace('tidewater', field(8), 21);
    expect(st.runners.map((r) => r.place).sort()).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('keeps horses on the track and out of each other', () => {
    let st = startRace(layoutOf('magnolia'), field(5), 5);
    let worst = 9;
    for (let i = 0; i < 30 * 125; i++) {
      st = apply(st, { type: 'tick' }).state;
      for (const r of st.runners) expect(r.lane).toBeGreaterThan(0.9);
      if (i % 10) continue;
      for (const a of st.runners) for (const b of st.runners) if (a !== b && Math.abs(a.s - b.s) < LENGTH * 0.8) worst = Math.min(worst, Math.abs(a.lane - b.lane));
    }
    expect(worst).toBeGreaterThan(0.6);
  });
});

describe('riding', () => {
  const start = () => startRace(layoutOf('sierra'), field(4), 4);

  it('gives six whips and no more, each weaker than the last for a horse that answers that way', () => {
    let st = run(start(), 20);
    const stings: number[] = [];
    for (let i = 0; i < 9; i++) {
      const had = st.runners[2]!.whips;
      st = apply(st, { type: 'whip', gate: 2 }).state;
      if (st.runners[2]!.whips < had) stings.push(st.runners[2]!.sting);
      st = run(st, 3);
    }
    expect(stings).toHaveLength(6);
    expect([...stings].sort((a, b) => b - a)).toEqual(stings);
  });

  it('rewards a quick tap after the horn, and more taps, and punishes one before it', () => {
    const once = (seed: number, first: number, every = 0) => {
      let st = startRace(layoutOf('grange'), field(seed), seed);
      let next = first;
      while (st.t < 4) {
        st = apply(st, { type: 'tick' }).state;
        if (st.t >= next && st.t < 3.9) {
          st = apply(st, { type: 'whip', gate: 1 }).state;
          next = every ? Math.max(st.t, 0) + every : 99;
        }
      }
      return st.runners[1]!;
    };
    // Horses leave a little unevenly, so compare averages.
    const from = (first: number, every = 0) => ({ ...once(1, first, every), s: mean([1, 2, 3, 4, 5, 6, 7, 8].map((seed) => once(seed, first, every).s)) });
    const [never, early, quick, slow] = [from(99), from(-1), from(0.4), from(1)];
    expect([never.broke, early.broke, quick.broke, slow.broke]).toEqual([null, 'early', 'excellent', 'good']);
    expect(early.s).toBeLessThan(never.s - 1);
    expect(slow.s).toBeGreaterThan(never.s + 0.4);
    expect(quick.s).toBeGreaterThan(slow.s + 0.4);
    // Up to half a second counts as perfect, for the phone, the network and the TV's speakers.
    expect(from(0.2).s).toBeLessThan(quick.s + 0.8);
    // Tapping on helps, but only as much as an ordinary thumb can do.
    expect(from(0.4, 0.3).s).toBeGreaterThan(quick.s + 0.4);
    expect(from(0.4, 0.1).s - from(0.4, 0.2).s).toBeLessThan(0.6);
    expect(from(0.4, 0.1).whips).toBe(6);
  });

  it('steers toward the rail on up and away on down', () => {
    let st = run(start(), 14);
    const before = st.runners[7]!.lane;
    st = apply(st, { type: 'ride', gate: 7, steer: 1, reins: false }).state;
    st = run(st, 1.5);
    const out = st.runners[7]!.lane;
    expect(out).toBeGreaterThan(before + 1);
    st = apply(st, { type: 'ride', gate: 7, steer: -1, reins: false }).state;
    expect(run(st, 1).runners[7]!.lane).toBeLessThan(out);
  });

  it('lets a player tap for the break without spending whips', () => {
    let st = start();
    while (st.t < 3.5) {
      st = apply(st, { type: 'tick' }).state;
      if (st.t > 0) st = apply(st, { type: 'whip', gate: 5 }).state;
    }
    expect(st.runners[5]!.whips).toBe(6);
    expect(st.runners[5]!.broke).toBe('excellent');
    expect(rideView(st, 5).me.free).toBe(true);
  });

  it('ignores taps for a quarter second after the free ones end, then counts them', () => {
    let st = start();
    let spent = 0;
    while (!spent && st.t < 6) {
      st = apply(st, { type: 'tick' }).state;
      const tapped = st.t > 0 ? apply(st, { type: 'whip', gate: 5 }).state : st;
      if (st.t > 4.02 && st.t < 4.24) expect(rideView(st, 5).me).toMatchObject({ free: false, ready: false, whips: 6 });
      if (tapped.runners[5]!.whips < 6) spent = st.t;
      st = tapped;
    }
    expect(spent).toBeGreaterThanOrEqual(4.24);
    expect(spent).toBeLessThan(4.32);
  });

  it('says when a whip came too soon, and stops saying it', () => {
    let st = apply(run(start(), 30), { type: 'whip', gate: 0 }).state;
    expect(rideView(st, 0).me).toMatchObject({ whipped: 'soon', time: false, ready: false });
    st = run(st, 3);
    expect(rideView(st, 0).me).toMatchObject({ whipped: null, ready: true, free: false });
    while (!rideView(st, 0).me.time) st = apply(st, { type: 'tick' }).state;
    expect(rideView(apply(st, { type: 'whip', gate: 0 }).state, 0).me.whipped).toBe('good');
  });

  it('hands the steering back to the jockey after the pad is let go', () => {
    const base = run(start(), 14);
    let st = apply(base, { type: 'ride', gate: 7, steer: 1, reins: false }).state;
    st = run(st, 2);
    st = apply(st, { type: 'ride', gate: 7, steer: 0, reins: false }).state;
    const out = st.runners[7]!.lane;
    expect(run(st, 1.5).runners[7]!.lane).toBeGreaterThan(out - 0.2);
    expect(run(st, 25).runners[7]!.lane).toBeLessThan(out - 1);
  });

  it('prompts only the players it was asked to, late, and pays a little for good timing', () => {
    const f = field(4);
    let st = startRace(layoutOf('sierra'), f, 4, [6]);
    let first = 0;
    while (!st.runners[6]!.cue) {
      st = apply(st, { type: 'tick' }).state;
      if (!st.runners[6]!.cue) expect(st.runners[6]!.lit).toBe(false);
      expect(st.runners.every((r, i) => i === 6 || r.cue === null)).toBe(true);
    }
    expect(rideView(st, 6).me.lit).toBe(true);
    first = rideView(st, 6).togo;
    expect(first).toBeLessThan(481);
    const { from, to, bestFrom, bestTo, lasts, start: began } = st.runners[6]!.cue!;
    expect(to).toBeLessThan(lasts);
    const miss = apply(st, { type: 'whip', gate: 6 }).state;
    expect(miss.runners[6]!.whipped).toBe('miss');
    expect(from < bestFrom && bestFrom < bestTo && bestTo < to).toBe(true);
    while (st.t < began + from + 0.05) st = apply(st, { type: 'tick' }).state;
    const hit = apply(st, { type: 'whip', gate: 6 }).state.runners[6]!;
    expect(hit.whipped).toBe('great');
    expect(hit.sting / miss.runners[6]!.sting).toBeCloseTo(TIMING.great / TIMING.miss, 5);
    const cue = st.runners[6]!.cue!;
    expect([from - 0.2, from - 0.1, from + 0.02, (from + to) / 2, to - 0.02, to + 0.1, to + 0.2].map((at) => timed(cue, at))).toEqual(['miss', 'good', 'great', 'excellent', 'great', 'good', 'miss']);
    // A phone that is a moment behind is judged by what it showed, but can't claim just anything.
    while (st.t < began + to + 0.1) st = apply(st, { type: 'tick' }).state;
    expect(apply(st, { type: 'whip', gate: 6, seen: to - 0.02 }).state.runners[6]!.whipped).toBe('great');
    expect(apply(st, { type: 'whip', gate: 6, seen: -5 }).state.runners[6]!.whipped).toBe('good');
  });

  it('calls the final stretch shortly before the first prompt, for a few seconds', () => {
    const { field: f } = fillField([{ ...PICKS[3]!, owner: 'x' }], 12);
    const g = f.findIndex((h) => h.owner);
    let st = startRace(layoutOf('grange'), f, 12, [g]);
    const called: number[] = [];
    let prompted = 0;
    while (!prompted || st.t < prompted + 5) {
      st = apply(st, { type: 'tick' }).state;
      if (stretchCall(st)) called.push(st.t);
      if (st.runners[g]!.cue && !prompted) prompted = st.t;
    }
    const lead = prompted - called[0]!;
    expect(lead).toBeGreaterThan(2);
    expect(called.at(-1)! - called[0]!).toBeLessThan(5);
  });

  it('saves stamina on the reins', () => {
    const base = run(start(), 14);
    const held = apply(base, { type: 'ride', gate: 0, steer: 0, reins: true }).state;
    expect(run(held, 20).runners[0]!.tank).toBeGreaterThan(run(base, 20).runners[0]!.tank + 0.015);
  });

  it('tells a phone about its own horse only', () => {
    const v = rideView(run(start(), 5), 3);
    expect(v.me.gate).toBe(3);
    expect(JSON.stringify(v.order)).not.toMatch(/tank|stamina|whips/);
  });

  it('is worth a few lengths: sense beats hands off, and hands off beats flogging', () => {
    const back = (plan: Plan) =>
      mean([1, 2, 3, 4, 5, 6, 7, 8].map((i) => {
        const { field: f } = fillField([{ ...PICKS[i % 4]!, owner: 'x' }], i * 77);
        const g = f.findIndex((h) => h.owner);
        return runRace(CIRCUIT[i % 6]!.id, f, i * 19, f.map((_, k) => (k === g ? plan : undefined))).margins[g]!;
      }));
    const good = back('good');
    const idle = back('hands off');
    expect(good).toBeLessThan(idle);
    expect(idle - good).toBeLessThan(10); // a tie-breaker, not a winning method
    expect(back('greedy')).toBeGreaterThan(idle + 5);
  }, 20000);
});

it('prints margins and times like a race chart', () => {
  expect([0.03, 0.15, 0.3, 1.5, 7.4].map(margin)).toEqual(['Nose', 'Head', 'Neck', '1 1/2', '7 1/2']);
  expect(clock(122.456)).toBe('2:02.45');
  expect(clock(58.2)).toBe('58.20');
});
