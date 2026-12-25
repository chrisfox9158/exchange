import { describe, expect, it } from 'vitest';
import { opened } from './helpers';
import { seasonView } from '../src/app/seasonView';
import { computers, playStep } from '../src/bots/season';
import { cardsOf, SPLIT, type Slot } from '../src/engine/calendar';
import { newSeason, stableOf, type Season } from '../src/engine/season';

const SLOTS: Slot[] = ['main', 'minor'];
/** Plays computer stables on to the results of the first week, keeping the moment before anyone is paid. */
function week(seed: number): [before: Season, after: Season] {
  let st = computers(opened(Array.from({ length: 5 }, (_, i) => ({ id: `s${i}`, name: `Stable ${i}`, owner: `P${i}`, color: 'green_gold_sash', cpu: true })), seed)), was = st;
  for (let i = 0; i < 400 && st.now.step !== 'results'; i++) { was = st; st = playStep(st); }
  return [was, st];
}

describe('the pay sheet', () => {
  it('shares out the whole purse, to the dollar', () => {
    for (const seed of [3, 8, 21]) {
      const [, st] = week(seed);
      for (const slot of SLOTS) {
        const rows = st.paid[slot], { purse } = cardsOf(st.now.week)[slot];
        expect(rows.map((r) => r.horse)).toEqual(st.finish[slot]);
        rows.forEach((r, i) => {
          expect(r.won).toBe(Math.round(purse * (SPLIT[i] ?? 0)));
          expect(Math.abs(r.won - r.rider.cut - (r.trainer?.cut ?? 0) - r.kept)).toBeLessThanOrEqual(1);
        });
        expect(rows.reduce((n, r) => n + r.won, 0)).toBe(purse);
      }
    }
  });
  it('matches the money and Legend each stable got', () => {
    const [was, st] = week(8), rows = SLOTS.flatMap((slot) => st.paid[slot]);
    for (const s of st.stables) {
      const own = rows.filter((r) => r.stable === s.id), old = stableOf(was, s.id)!;
      const claimed = s.book.slice(old.book.length).filter((l) => !/ in The |^\w.*, \d\w\w in /.test(l.what)).reduce((n, l) => n + l.amount, 0);
      expect(s.cash - old.cash - claimed).toBe(own.reduce((n, r) => n + r.kept, 0));
      expect(s.legend - old.legend).toBe(own.reduce((n, r) => n + r.legend, 0));
    }
  });
  it('gives every owner a face, and shows phones the winner and their own slip', () => {
    const [, st] = week(21);
    for (const s of st.stables) {
      expect(s.look).toBeDefined();
      const { results } = seasonView(st, s.id, { left: null, racing: false });
      for (const r of results) {
        expect(r.winner!.name).toBe(st.paid[r.slot][0]!.name);
        for (const m of r.mine) expect(m.kept).toBe(st.paid[r.slot][m.place - 1]!.kept);
      }
    }
  });
});
