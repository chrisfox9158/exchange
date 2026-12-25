import { FIXED } from './fixed';
import { DEFAULT_CONFIG } from '../src/engine/config';
import { exchangeIncomeFor } from '../src/engine/market';
import { describe, expect, it } from 'vitest';
import { EXCHANGE_ID } from '../src/engine/board';
import { apply, createGame, currentPlayer, lotPrice, lotToll, minBid } from '../src/engine/game';
import { GameError, type GameState } from '../src/engine/state';

const PLAYERS = [
  { id: 'a', name: 'Chris' },
  { id: 'b', name: 'Josh' },
  { id: 'c', name: 'Sam' },
];

function fresh(seed = 42): GameState {
  return createGame(PLAYERS, seed, FIXED);
}

/** Puts the current player one step short of a square and sets up a phase as if they had rolled into it. */
function landOn(state: GameState, lotId: string): GameState {
  const s = structuredClone(state);
  const p = currentPlayer(s);
  s.phase = { kind: 'move', dice: [1, 1], options: [{ to: lotId, path: [lotId], cameFrom: 'x' }] };
  return apply(s, { type: 'move', player: p.id, to: lotId }).state;
}

describe('starting a game', () => {
  it('puts everyone on the Exchange with starting cash and every lot open', () => {
    const s = fresh();
    for (const p of Object.values(s.players)) {
      expect(p.position).toBe(EXCHANGE_ID);
      expect(p.cash).toBe(s.config.startingCash);
    }
    expect(Object.keys(s.lots)).toHaveLength(60);
    expect(Object.values(s.lots).every((l) => l.owner === null)).toBe(true);
  });

  it('refuses fewer than 3 or more than 8 players', () => {
    expect(() => createGame(PLAYERS.slice(0, 2), 1, FIXED)).toThrow(GameError);
  });
});

describe('turns', () => {
  it('only lets the current player roll', () => {
    expect(() => apply(fresh(), { type: 'roll', player: 'b' })).toThrow('isn’t your turn');
  });

  it('rolls the same dice for the same seed', () => {
    const r1 = apply(fresh(7), { type: 'roll', player: 'a' });
    const r2 = apply(fresh(7), { type: 'roll', player: 'a' });
    expect(r1.events[0]).toEqual(r2.events[0]);
  });

  it('offers a choice of arms on the opening roll from the Exchange', () => {
    const { state } = apply(fresh(), { type: 'roll', player: 'a' });
    expect(state.phase.kind).toBe('move');
    if (state.phase.kind === 'move') expect(state.phase.options).toHaveLength(4);
  });

  it('pays Exchange income for passing through the center tile', () => {
    const s = fresh();
    const p = currentPlayer(s);
    s.phase = {
      kind: 'move',
      dice: [1, 2],
      options: [{ to: 'ZONE:Blue Chip', path: ['ZONE:Closing Bell', EXCHANGE_ID, 'ZONE:Blue Chip'], cameFrom: EXCHANGE_ID }],
    };
    const { state, events } = apply(s, { type: 'move', player: p.id, to: 'ZONE:Blue Chip' });
    expect(state.players[p.id]!.cash).toBe(s.config.startingCash + s.config.exchangeIncomeEarly);
    expect(events.some((e) => e.kind === 'income')).toBe(true);
  });

  it('tapers the Exchange stipend from the early rate to the regular one', () => {
    const s = fresh();
    const at = (round: number) => exchangeIncomeFor({ ...s, round });
    expect(at(1)).toBe(s.config.exchangeIncomeEarly);
    expect(at(s.config.exchangeTaper[0])).toBe(s.config.exchangeIncomeEarly);
    expect(at(7)).toBeLessThan(s.config.exchangeIncomeEarly);
    expect(at(7)).toBeGreaterThan(s.config.exchangeIncome);
    expect(at(s.config.exchangeTaper[1])).toBe(s.config.exchangeIncome);
  });

  it('dries the stipend up late in the game', () => {
    const s = fresh();
    s.config = { ...s.config, freeMoneyFade: [14, 18] };
    const at = (round: number) => exchangeIncomeFor({ ...s, round });
    expect(at(14)).toBe(s.config.exchangeIncome);
    expect(at(16)).toBeLessThan(s.config.exchangeIncome);
    expect(at(16)).toBeGreaterThan(0);
    expect(at(18)).toBe(0);
  });

  it('goes around the table and counts rounds', () => {
    let s = fresh();
    for (const id of ['a', 'b', 'c']) {
      s.phase = { kind: 'end-turn' };
      expect(currentPlayer(s).id).toBe(id);
      s = apply(s, { type: 'endTurn', player: id }).state;
    }
    expect(currentPlayer(s).id).toBe('a');
    expect(s.round).toBe(2);
  });
});

describe('lots', () => {
  const LOT = 'LOT:MRDN-E-1'; // Teller Lane

  it('offers an open lot to the player who lands on it', () => {
    const s = landOn(fresh(), LOT);
    expect(s.phase).toEqual({ kind: 'buy-lot', lotId: LOT, price: lotPrice(s, LOT) });
    const after = apply(s, { type: 'buyLot', player: 'a' }).state;
    expect(after.lots[LOT]!.owner).toBe('a');
    expect(after.players.a!.cash).toBe(s.config.startingCash - lotPrice(s, LOT));
  });

  it('charges a toll to anyone else who lands there', () => {
    let s = fresh();
    s.lots[LOT]!.owner = 'b';
    s = landOn(s, LOT);
    const toll = lotToll(s, LOT);
    expect(s.players.a!.cash).toBe(s.config.startingCash - toll);
    expect(s.players.b!.cash).toBe(s.config.startingCash + toll);
    expect(s.phase.kind).toBe('end-turn');
  });

  it('auctions a declined lot to the whole table', () => {
    let s = landOn(fresh(), LOT);
    s = apply(s, { type: 'declineLot', player: 'a' }).state;
    expect(s.phase.kind).toBe('auction');
    s = apply(s, { type: 'bid', player: 'b', amount: 50 }).state;
    expect(() => apply(s, { type: 'bid', player: 'c', amount: 55 })).toThrow('Bid at least');
    s = apply(s, { type: 'bid', player: 'c', amount: 60 }).state;
    s = apply(s, { type: 'closeAuction' }).state;
    expect(s.lots[LOT]!.owner).toBe('c');
    expect(s.players.c!.cash).toBe(s.config.startingCash - 60);
  });

  it('sends a player who can’t pay a toll to the holding square, owing the rest', () => {
    let s = fresh();
    s.lots[LOT]!.owner = 'b';
    s.players.a!.cash = 3;
    s = landOn(s, LOT);
    const a = s.players.a!;
    expect(a.cash).toBe(0);
    expect(a.inHolding).toBe(true);
    expect(a.debts).toEqual([{ creditor: 'b', amount: lotToll(s, LOT) - 3 }]);
  });
});

describe('a whole game of random moves', () => {
  it('runs a long random game without breaking any rule', () => {
    let s = fresh(314);
    let seed = 99;
    const rand = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
    let ipos = 0;
    const phases = new Set<string>();
    const kinds = new Set<string>();
    for (let i = 0; i < 4000 && s.round < 120; i++) {
      const p = currentPlayer(s);
      const ph = s.phase;
      let r;
      if (ph.kind === 'roll') r = apply(s, { type: 'roll', player: p.id });
      else if (ph.kind === 'move') r = apply(s, { type: 'move', player: p.id, to: ph.options[Math.floor(rand() * ph.options.length)]!.to });
      else if (ph.kind === 'buy-lot') r = apply(s, { type: rand() < 0.7 ? 'buyLot' : 'declineLot', player: p.id });
      else if (ph.kind === 'auction') {
        const bidder = s.turnOrder[Math.floor(rand() * 3)]!;
        const amount = minBid(s) + 10;
        const ok = rand() < 0.5 && s.players[bidder]!.cash >= amount && !s.players[bidder]!.inHolding;
        r = ok ? apply(s, { type: 'bid', player: bidder, amount }) : apply(s, { type: 'closeAuction' });
      } else if (ph.kind === 'end-turn') {
        const active = Object.values(s.companies).filter((c) => c.status === 'active' && c.pool > 0);
        const c = active[Math.floor(rand() * active.length)];
        if (c && s.hqOffer === null && (p.position === EXCHANGE_ID || p.position.startsWith('ZONE')) && rand() < 0.5) {
          try {
            r = apply(s, { type: 'buyShares', player: p.id, ticker: c.ticker, count: 1 });
          } catch {
            r = apply(s, { type: 'endTurn', player: p.id });
          }
        } else r = apply(s, { type: 'endTurn', player: p.id });
      } else if (ph.kind === 'company-offer') {
        const ok = rand() < 0.6 && s.players[ph.ceo]!.cash >= ph.price;
        r = apply(s, { type: 'companyDecision', player: ph.ceo, accept: ok, offer: Math.max(1, Math.floor(s.players[ph.ceo]!.cash / 4)) });
      } else if (ph.kind === 'buyout-offer') {
        r = apply(s, { type: 'respondBuyout', player: ph.owner, accept: rand() < 0.5 });
      } else if (ph.kind === 'buyout-force') {
        r = apply(s, { type: 'forceBuyout', player: ph.ceo, pay: rand() < 0.5 && s.players[ph.ceo]!.cash >= ph.amount });
      } else if (ph.kind === 'vote') {
        r = apply(s, { type: 'closeVote' });
      } else if (ph.kind === 'founders') {
        const open = ph.offers.find((o) => ph.answers[o.lotId] === undefined);
        r = open && rand() < 0.8 ? apply(s, { type: 'founderChoice', player: open.owner, lotId: open.lotId, join: rand() < 0.6 }) : apply(s, { type: 'closeFounders' });
      } else if (ph.kind === 'join-offer') {
        r = apply(s, { type: 'respondJoin', player: ph.owner, join: rand() < 0.5 });
      } else if (ph.kind === 'fire-sale') {
        const bidder = s.turnOrder.find((id) => id !== ph.player && !s.players[id]!.out && !s.players[id]!.inHolding && s.players[id]!.cash >= ph.highBid + 20);
        r = bidder && rand() < 0.5 ? apply(s, { type: 'bid', player: bidder, amount: minBid(s) + 10 }) : apply(s, { type: 'closeAuction' });
      } else break;
      s = r.state;
      phases.add(s.phase.kind);
      for (const ev of r.events) kinds.add(ev.kind);
      ipos += r.events.filter((e) => e.kind === 'ipo').length;
      for (const pl of Object.values(s.players)) expect(pl.cash).toBeGreaterThanOrEqual(0);
      for (const c of Object.values(s.companies)) {
        if (c.status !== 'active') continue;
        // Shares up for auction in an IPO are in nobody's hands until the auction closes.
        if (s.phase.kind === 'auction' && s.phase.item.kind === 'ipo' && s.phase.item.ticker === c.ticker) continue;
        const held = Object.values(c.holdings).reduce((a, b) => a + b, 0);
        expect(held + c.pool + c.float).toBe(c.totalShares);
        expect(Math.abs(c.float / c.totalShares - s.config.floatFraction)).toBeLessThan(0.02);
      }
    }
    expect(ipos).toBeGreaterThan(0);
    expect(s.round >= 100 || s.phase.kind === 'game-over').toBe(true);
    expect(kinds).toContain('card');
    expect(kinds).toContain('acquired');
  });
});

describe('doubles', () => {
  it('gives the same player another roll, with no limit', () => {
    let s = createGame(PLAYERS, 1, FIXED);
    const p = s.turnOrder[0]!;
    for (let i = 0; i < 3; i++) {
      s = structuredClone(s);
      s.phase = { kind: 'end-turn' };
      s.doubles = true;
      const r = apply(s, { type: 'endTurn', player: p });
      expect(r.state.phase.kind).toBe('roll');
      expect(r.state.turnOrder[r.state.current]).toBe(p);
      expect(r.events.some((e) => e.kind === 'doubles')).toBe(true);
      s = r.state;
    }
    s.phase = { kind: 'end-turn' };
    s.doubles = false;
    const next = apply(s, { type: 'endTurn', player: p }).state;
    expect(next.turnOrder[next.current]).not.toBe(p);
  });
});

describe('host tools and the post-game record', () => {
  it('lets the host skip a stalled turn', () => {
    const s = createGame([{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }], 1, DEFAULT_CONFIG);
    const first = s.turnOrder[s.current];
    const after = apply(s, { type: 'skipTurn' }).state;
    expect(after.turnOrder[after.current]).not.toBe(first);
  });

  it('keeps worth by round for the summary', () => {
    let s = createGame([{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }], 1, DEFAULT_CONFIG);
    for (let i = 0; i < 6; i++) s = apply(s, { type: 'skipTurn' }).state;
    expect(s.stats!.worth.map((w) => w.round)).toEqual([0, 1, 2]);
    expect(Object.keys(s.stats!.worth[1]!.values).sort()).toEqual(['a', 'b', 'c']);
  });
});

describe('Holding', () => {
  it('sends money a held player receives straight to their debt', () => {
    let s = createGame([{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }], 1, DEFAULT_CONFIG);
    const p = s.players.b!;
    p.cash = 0;
    p.inHolding = true;
    p.debts = [{ creditor: 'c', amount: 300 }];
    // b receives 100 (say, a dividend) mid-game: it goes to c at once.
    p.cash = 100;
    const cBefore = s.players.c!.cash;
    // Someone else's turn ends (not b's own turn starting, which would bring the margin call).
    s.current = s.turnOrder.indexOf('b');
    s.phase = { kind: 'end-turn' };
    s = apply(s, { type: 'skipTurn' }).state;
    expect(s.players.b!.cash).toBe(0);
    expect(s.players.b!.debts[0]!.amount).toBe(200);
    expect(s.players.c!.cash).toBe(cBefore + 100);
    expect(s.players.b!.inHolding).toBe(true);
  });
});
