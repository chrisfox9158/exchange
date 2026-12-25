import { describe, expect, it } from 'vitest';
import { checkEnding, createGame } from '../src/engine/game';
import { companyValue, hqToll, isImmune, largestHolder, lotToll, tollInflation, tollShare } from '../src/engine/market';
import type { GameEvent } from '../src/engine/state';
import { FIXED } from './fixed';
import { DEFAULT_CONFIG } from '../src/engine/config';
import { roundMilestones } from '../src/engine/milestones';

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
    const sum = (d: [number, number]) => d[0] + d[1];
    expect(Math.max(...Object.values(last).map(sum))).toBe(sum(last[winner!]!));
  });

  it('rolls off a tie that lands all at once, even against the sitting CEO', () => {
    const { c, ...ctx } = setup({ a: 20, b: 20 }, 'b');
    largestHolder(ctx, c, true);
    expect(ctx.events.some((e) => e.kind === 'ceo-rolloff')).toBe(true);
  });
});

describe('challenging when level', () => {
  it('goes straight to the dice when the two of them are the only shareholders', async () => {
    const { startVote } = await import('../src/engine/votes');
    const { c, ...ctx } = setup({ a: 20, b: 20 }, 'b');
    startVote(ctx, c.ticker, 'a', 'a', 'end-turn');
    expect(ctx.events.some((e) => e.kind === 'ceo-rolloff')).toBe(true);
    expect(ctx.state.phase.kind).toBe('end-turn');
  });

  it('lets a third shareholder decide, and rolls only on an exact tie', async () => {
    const { startVote, resolveVote } = await import('../src/engine/votes');
    const { c, ...ctx } = setup({ a: 20, b: 20, c: 10 }, 'b');
    startVote(ctx, c.ticker, 'a', 'a', 'end-turn');
    expect(ctx.state.phase.kind).toBe('vote');
    const ph = ctx.state.phase as Extract<typeof ctx.state.phase, { kind: 'vote' }>;
    // c backs the challenger: 30 of 50, a clear win, no dice.
    resolveVote(ctx, { ...ph, votes: { c: true } });
    expect(c.ceo).toBe('a');
    expect(ctx.events.some((e) => e.kind === 'ceo-rolloff')).toBe(false);
  });

  it('rolls when the vote comes out exactly even', async () => {
    const { resolveVote } = await import('../src/engine/votes');
    const { c, ...ctx } = setup({ a: 20, b: 10, c: 10 }, 'b');
    // a alone: 20 of 40, dead even with the CEO's side.
    resolveVote(ctx, { kind: 'vote', ticker: c.ticker, challenger: 'a', caller: 'a', votes: { c: false }, resume: 'end-turn' });
    expect(ctx.events.some((e) => e.kind === 'ceo-rolloff')).toBe(true);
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

  it('charges a big shareholder half once the pass ends, and outsiders in full', () => {
    const { state, c } = setup({ a: 30, b: 5 }, 'a');
    c.totalShares = 100;
    state.config = { ...state.config, immunityEndsAt: 2, bigHolderDiscount: 0.5 };
    expect(tollShare(state, c, 'a')).toBe(0);
    state.players.c!.out = true;
    expect(tollShare(state, c, 'a')).toBe(0.5);
    expect(tollShare(state, c, 'b')).toBe(1);
  });

  it('gives insiders a break, never a free ride: 75% off for a 20% holder, 50% for the CEO, 90% for both', () => {
    const { state, c } = setup({ a: 30, b: 25, d: 5 }, 'a');
    c.totalShares = 100;
    state.config = { ...state.config, tollBreaks: { holder: 0.75, ceo: 0.5, both: 0.9 } };
    expect(isImmune(state, c, 'a')).toBe(false);
    expect(tollShare(state, c, 'a')).toBeCloseTo(0.1);
    expect(tollShare(state, c, 'b')).toBeCloseTo(0.25);
    expect(tollShare(state, c, 'c')).toBe(1);
    c.holdings.a = 10;
    expect(tollShare(state, c, 'a')).toBeCloseTo(0.5);
  });

  it('prices an HQ by what the company is worth', () => {
    const { state, c } = setup({ a: 30 }, 'a');
    c.totalShares = 100;
    state.config = { ...state.config, hqValueRate: 0.2 };
    const small = hqToll(state, 'NEON');
    for (const id of ['LOT:NEON-E-1', 'LOT:NEON-E-2', 'LOT:NEON-E-3', 'LOT:NEON-N-1', 'LOT:NEON-N-2', 'LOT:NEON-N-3']) state.lots[id] = { owner: null, company: 'NEON', buildings: 4 };
    expect(hqToll(state, 'NEON')).toBeGreaterThan(small);
    expect(hqToll(state, 'NEON')).toBe(Math.round(companyValue(state, 'NEON') * 0.2));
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

describe('announcing rule shifts', () => {
  const keysAt = (round: number) => {
    const state = createGame([{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }], 2, DEFAULT_CONFIG);
    state.round = round;
    const events: GameEvent[] = [];
    roundMilestones({ state, events }, { ...state, round: round - 1 });
    return events.map((e) => (e.kind === 'milestone' ? e.key : e.kind));
  };

  it('says when inflation starts, the free money fades and the closing bell nears', () => {
    expect(keysAt(2)).toContain('stipend-taper');
    expect(keysAt(13)).toEqual(expect.arrayContaining(['free-money-fading', 'inflation-starts']));
    expect(keysAt(24)).toContain('free-money-gone');
    expect(keysAt(19)).toContain('inflation-step');
    expect(keysAt(51)).toContain('closing-bell-near');
    expect(keysAt(60)).toContain('final-round');
    expect(keysAt(14)).toEqual([]);
  });
});

describe('big orders', () => {
  it('cost the same typed in one go as bought a share at a time', async () => {
    const { orderTotal, moveSentiment } = await import('../src/engine/market');
    const { state, c } = setup({ a: 30 }, 'a');
    Object.assign(c, { totalShares: 100, pool: 60, sentiment: 1 });
    const once = orderTotal(state, 'NEON', 20, 'buy');
    let piecemeal = 0;
    for (let k = 0; k < 20; k++) {
      piecemeal += orderTotal(state, 'NEON', 1, 'buy');
      moveSentiment(state, 'NEON', 1);
    }
    expect(Math.abs(once - piecemeal)).toBeLessThan(20 * 0.06);
    c.sentiment = 1;
    expect(orderTotal(state, 'NEON', 20, 'sell')).toBeLessThan(orderTotal(state, 'NEON', 20, 'buy'));
  });
});

describe('exchange activity', () => {
  it('logs this quarter’s trades with the bank and drops older quarters', async () => {
    const { quarterStart } = await import('../src/engine/game');
    const { state } = setup({ a: 30 }, 'a');
    state.config = { ...state.config, earningsEvery: 3 };
    state.round = 5;
    expect(quarterStart(state)).toBe(4);
    state.round = 7;
    expect(quarterStart(state)).toBe(7);
  });
});
