import { describe, expect, it } from 'vitest';
import { checkEnding, createGame } from '../src/engine/game';
import { isImmune, largestHolder, lotToll, tollInflation } from '../src/engine/market';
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

describe('endgame pressure', () => {
  it('ends toll immunity once few players are left', () => {
    const { state, c } = setup({ a: 30, b: 5 }, 'a');
    c.totalShares = 100;
    state.config = { ...state.config, immunityEndsAt: 2 };
    expect(isImmune(state, c, 'a')).toBe(true);
    state.players.c!.out = true;
    expect(isImmune(state, c, 'a')).toBe(false);
  });

  it('inflates tolls a little each round late in the game', () => {
    const { state } = setup({}, null);
    state.config = { ...state.config, inflation: { from: 10, perRound: 0.1 } };
    const base = lotToll({ ...state, round: 10 }, 'LOT:NEON-E-1');
    expect(tollInflation({ ...state, round: 10 })).toBe(1);
    expect(lotToll({ ...state, round: 20 }, 'LOT:NEON-E-1')).toBe(base * 2);
  });

  it('rings the closing bell: richest player still in wins', () => {
    const { state } = setup({}, null);
    state.config = { ...state.config, ending: { mode: 'last', target: 0, maxRounds: 3 } };
    state.round = 4;
    state.players.b!.cash = 99999;
    const events: GameEvent[] = [];
    checkEnding({ state, events });
    expect(state.phase).toMatchObject({ kind: 'game-over', winner: 'b', reason: 'closing-bell' });
  });
});
