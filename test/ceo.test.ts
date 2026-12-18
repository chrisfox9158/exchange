import { describe, expect, it } from 'vitest';
import { createGame } from '../src/engine/game';
import { largestHolder } from '../src/engine/market';
import type { GameEvent } from '../src/engine/state';
import { FIXED } from './fixed';

function setup(holdings: Record<string, number>, ceo: string | null) {
  const state = createGame([{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }], 9, FIXED);
  const c = state.companies.NEON;
  Object.assign(c, { status: 'active', holdings, ceo });
  return { state, events: [] as GameEvent[], c };
}

describe('choosing a CEO', () => {
  it('goes to the largest holder', () => {
    const { c, ...ctx } = setup({ a: 10, b: 20 }, null);
    expect(largestHolder(ctx, c)).toBe('b');
  });

  it('keeps the sitting CEO on a tie', () => {
    const { c, ...ctx } = setup({ a: 20, b: 20 }, 'b');
    expect(largestHolder(ctx, c)).toBe('b');
    expect(ctx.events).toEqual([]);
  });

  it('settles a fresh tie with a roll-off among the tied only', () => {
    const { c, ...ctx } = setup({ a: 20, b: 20, c: 5 }, null);
    const winner = largestHolder(ctx, c);
    const roll = ctx.events.find((e) => e.kind === 'ceo-rolloff');
    expect(roll).toBeDefined();
    if (roll?.kind !== 'ceo-rolloff') return;
    expect(roll.winner).toBe(winner);
    expect(Object.keys(roll.rounds[0]!).sort()).toEqual(['a', 'b']);
    const last = roll.rounds[roll.rounds.length - 1]!;
    expect(Math.max(...Object.values(last))).toBe(last[winner!]);
  });
});
