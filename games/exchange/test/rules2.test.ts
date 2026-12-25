import { describe, expect, it } from 'vitest';
import type { Ticker } from '../src/engine/companies';
import type { Config } from '../src/engine/config';
import { apply, createGame } from '../src/engine/game';
import { lotToll, netWorth, sharePrice } from '../src/engine/market';
import type { GameState } from '../src/engine/state';
import { FIXED } from './fixed';

const PLAYERS = [
  { id: 'a', name: 'Chris' },
  { id: 'b', name: 'Josh' },
  { id: 'c', name: 'Sam' },
];

function game(over: Partial<Config> = {}): GameState {
  return createGame(PLAYERS, 3, { ...FIXED, ...over });
}

function activate(s: GameState, ticker: Ticker, holdings: Record<string, number>, lots: string[]) {
  const c = s.companies[ticker];
  const held = Object.values(holdings).reduce((a, b) => a + b, 0);
  Object.assign(c, { status: 'active', totalShares: 100, float: 30, holdings: { ...holdings }, pool: 70 - held, sentiment: 1 });
  c.ceo = Object.entries(holdings).sort((x, y) => y[1] - x[1])[0]![0];
  for (const id of lots) s.lots[id] = { owner: null, company: ticker };
}

function landOn(state: GameState, player: string, squareId: string): GameState {
  const s = structuredClone(state);
  s.current = s.turnOrder.indexOf(player);
  s.phase = { kind: 'move', dice: [1, 1], options: [{ to: squareId, path: [squareId], cameFrom: 'x' }] };
  return apply(s, { type: 'move', player, to: squareId }).state;
}

describe('endings', () => {
  it('ends on a net-worth target, the first player to reach it wins', () => {
    const s = game({ ending: { mode: 'target', target: 2000 } });
    s.players.b!.cash = 2500;
    s.phase = { kind: 'end-turn' };
    const r = apply(s, { type: 'endTurn', player: 'a' });
    expect(r.state.phase).toMatchObject({ kind: 'game-over', winner: 'b', reason: 'target' });
  });

  it('ends in a showdown when two are left, the richer one wins', () => {
    const s = game({ ending: { mode: 'showdown', target: 0 } });
    s.players.c!.out = true;
    s.players.a!.cash = 900;
    s.players.b!.cash = 1100;
    s.phase = { kind: 'end-turn' };
    const r = apply(s, { type: 'endTurn', player: 'a' });
    expect(r.state.phase).toMatchObject({ kind: 'game-over', winner: 'b', reason: 'showdown' });
  });

  it('plays on with two left when the table chose last player standing', () => {
    const s = game({ ending: { mode: 'last', target: 0 } });
    s.players.c!.out = true;
    s.phase = { kind: 'end-turn' };
    expect(apply(s, { type: 'endTurn', player: 'a' }).state.phase.kind).not.toBe('game-over');
  });
});

describe('quarterly earnings', () => {
  it('pays every third round, for all three rounds at once', () => {
    let s = game({ earningsEvery: 3 });
    activate(s, 'MRDN', { a: 50 }, ['LOT:MRDN-E-1', 'LOT:MRDN-E-2', 'LOT:MRDN-E-3']);
    const paidAt: number[] = [];
    for (let i = 0; i < 9 * 3; i++) {
      s.phase = { kind: 'end-turn' };
      const r = apply(s, { type: 'endTurn', player: s.turnOrder[s.current]! });
      for (const e of r.events) if (e.kind === 'earnings' && e.total > 0) paidAt.push(s.round);
      s = r.state;
    }
    expect(paidAt).toEqual([3, 6, 9]);
  });
});

describe('expansion funding', () => {
  it('has the CEO pay half and issues the rest to the bank as new shares', () => {
    let s = game({ ceoFundingShare: 0.5 });
    activate(s, 'MRDN', { a: 30 }, ['LOT:MRDN-E-1']);
    const cash = s.players.a!.cash;
    const pool = s.companies.MRDN.pool;
    s = landOn(s, 'a', 'LOT:MRDN-E-2');
    expect(s.phase).toMatchObject({ kind: 'company-offer', move: 'expand' });
    const price = (s.phase as { price: number }).price;
    s = apply(s, { type: 'companyDecision', player: 'a', accept: true }).state;
    expect(s.players.a!.cash).toBe(cash - Math.round(price / 2));
    expect(s.companies.MRDN.pool).toBeGreaterThan(pool);
    expect(s.lots['LOT:MRDN-E-2']!.company).toBe('MRDN');
  });
});

describe('landing rewards', () => {
  const rewards = { landing: { ownLotRent: 0.5, siteVisit: 1, tradingDesk: 20 } };

  it('pays rent on your own lot', () => {
    const s = game(rewards);
    s.lots['LOT:MRDN-E-1']!.owner = 'a';
    const cash = s.players.a!.cash;
    const t = landOn(s, 'a', 'LOT:MRDN-E-1');
    expect(t.players.a!.cash).toBe(cash + Math.round(lotToll(s, 'LOT:MRDN-E-1') * 0.5));
  });

  it('pays a site visit to a big shareholder on their company’s land', () => {
    const s = game(rewards);
    activate(s, 'MRDN', { a: 30 }, ['LOT:MRDN-E-1', 'LOT:MRDN-E-2']);
    const cash = s.players.a!.cash;
    const t = landOn(s, 'a', 'LOT:MRDN-E-1');
    expect(t.players.a!.cash).toBe(cash + lotToll(s, 'LOT:MRDN-E-1'));
  });

  it('pays the trading desk on an Exchange arm square', () => {
    const s = game(rewards);
    const cash = s.players.a!.cash;
    expect(landOn(s, 'a', 'ZONE:Bull Run').players.a!.cash).toBe(cash + 20);
  });
});

describe('betting against a company', () => {
  function onExchange(): GameState {
    const s = game();
    activate(s, 'NEON', { b: 40 }, ['LOT:NEON-S-1', 'LOT:NEON-S-2']);
    s.players.a!.position = 'ZONE:Bull Run';
    s.current = 0;
    s.phase = { kind: 'end-turn' };
    return s;
  }

  it('pays out when the company falls', () => {
    let s = onExchange();
    s = apply(s, { type: 'openShort', player: 'a', ticker: 'NEON', count: 10 }).state;
    const entry = s.shorts![0]!.entry;
    s.companies.NEON.sentiment *= 0.8;
    const now = sharePrice(s, 'NEON');
    const cash = s.players.a!.cash;
    s = apply(s, { type: 'closeShort', player: 'a', ticker: 'NEON' }).state;
    expect(s.players.a!.cash).toBe(cash + Math.round((entry - now) * 10));
    expect(s.shorts).toEqual([]);
  });

  it('charges the holder when the company rises, and counts in net worth', () => {
    let s = onExchange();
    s = apply(s, { type: 'openShort', player: 'a', ticker: 'NEON', count: 5 }).state;
    const before = netWorth(s, 'a');
    s.companies.NEON.sentiment *= 1.3;
    expect(netWorth(s, 'a')).toBeLessThan(before);
  });

  it('caps the bet and needs cash to cover it', () => {
    const s = onExchange();
    expect(() => apply(s, { type: 'openShort', player: 'a', ticker: 'NEON', count: 11 })).toThrow('at most 10');
    s.players.a!.cash = 1;
    expect(() => apply(s, { type: 'openShort', player: 'a', ticker: 'NEON', count: 5 })).toThrow('cover');
  });

  it('won’t let you bet against a company you own, or buy into one you bet against', () => {
    const owner = onExchange();
    owner.companies.NEON.holdings.a = 1;
    expect(() => apply(owner, { type: 'openShort', player: 'a', ticker: 'NEON', count: 5 })).toThrow('own shares');
    const s = apply(onExchange(), { type: 'openShort', player: 'a', ticker: 'NEON', count: 5 }).state;
    s.companies.NEON.pool = 10;
    expect(() => apply(s, { type: 'buyShares', player: 'a', ticker: 'NEON', count: 1 })).toThrow('Cash out');
  });

  it('settles every open bet at earnings season', () => {
    let s = onExchange();
    s.config = { ...s.config, earningsEvery: 1 };
    s = apply(s, { type: 'openShort', player: 'a', ticker: 'NEON', count: 5 }).state;
    for (let i = 0; i < 3 && s.shorts!.length; i++) {
      s.phase = { kind: 'end-turn' };
      s = apply(s, { type: 'endTurn', player: s.turnOrder[s.current]! }).state;
    }
    expect(s.shorts).toEqual([]);
  });
});
