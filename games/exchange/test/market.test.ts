import { FIXED } from './fixed';
import { describe, expect, it } from 'vitest';
import { EXCHANGE_ID } from '../src/engine/board';
import { apply, companyToll, createGame, currentPlayer, sharePrice } from '../src/engine/game';
import { lotPrice } from '../src/engine/market';
import type { Action, GameState } from '../src/engine/state';

const PLAYERS = [
  { id: 'a', name: 'Chris' },
  { id: 'b', name: 'Josh' },
  { id: 'c', name: 'Sam' },
];

const run = (s: GameState, ...actions: Action[]) => actions.reduce((st, act) => apply(st, act).state, s);

/** The current player rolls straight onto a square. */
function landOn(state: GameState, squareId: string): GameState {
  const s = structuredClone(state);
  const p = currentPlayer(s);
  s.phase = { kind: 'move', dice: [1, 1], options: [{ to: squareId, path: [squareId], cameFrom: 'x' }] };
  return apply(s, { type: 'move', player: p.id, to: squareId }).state;
}

/** Blackflame Energy's district: give 'a' two lots and 'b' one, then 'b' buys the third to trigger the IPO. */
function blackflameIpo(): GameState {
  const s = createGame(PLAYERS, 1, FIXED);
  s.lots['LOT:BKFL-W-1']!.owner = 'a';
  s.lots['LOT:BKFL-E-1']!.owner = 'a';
  s.current = 1; // b's turn
  const landed = landOn(s, 'LOT:BKFL-S-1');
  const triggered = apply(landed, { type: 'buyLot', player: 'b' }).state;
  // Every owner sells their land in for founder shares.
  return run(
    triggered,
    { type: 'founderChoice', player: 'a', lotId: 'LOT:BKFL-W-1', join: true },
    { type: 'founderChoice', player: 'a', lotId: 'LOT:BKFL-E-1', join: true },
    { type: 'founderChoice', player: 'b', lotId: 'LOT:BKFL-S-1', join: true },
  );
}

describe('IPOs', () => {
  it('fires when the third district lot is bought, converting lots into founder shares', () => {
    const s = blackflameIpo();
    const c = s.companies.BKFL;
    expect(c.status).toBe('active');
    expect(c.holdings).toEqual({ a: 20, b: 10 });
    expect(c.ceo).toBe('a');
    for (const id of ['LOT:BKFL-W-1', 'LOT:BKFL-E-1', 'LOT:BKFL-S-1']) {
      expect(s.lots[id]).toEqual({ owner: null, company: 'BKFL' });
    }
  });

  it('asks district owners first, and lets them keep their land', () => {
    const s = createGame(PLAYERS, 1, FIXED);
    s.lots['LOT:BKFL-W-1']!.owner = 'a';
    s.lots['LOT:BKFL-E-1']!.owner = 'a';
    s.current = 1;
    let t = apply(landOn(s, 'LOT:BKFL-S-1'), { type: 'buyLot', player: 'b' }).state;
    expect(t.phase).toMatchObject({ kind: 'founders', ticker: 'BKFL' });
    expect(t.companies.BKFL.status).toBe('dormant');
    t = run(t, { type: 'founderChoice', player: 'a', lotId: 'LOT:BKFL-W-1', join: true }, { type: 'closeFounders' });
    expect(t.companies.BKFL.status).toBe('active');
    expect(t.companies.BKFL.holdings).toEqual({ a: 10 });
    expect(t.lots['LOT:BKFL-W-1']!.company).toBe('BKFL');
    expect(t.lots['LOT:BKFL-E-1']!.owner).toBe('a'); // no answer means keep
    expect(t.lots['LOT:BKFL-S-1']!.owner).toBe('b');
    expect(t.phase.kind).toBe('auction');
  });

  it('keeps 30 shares as the public float and auctions two blocks of 10', () => {
    let s = blackflameIpo();
    expect(s.phase.kind).toBe('auction');
    s = run(s, { type: 'bid', player: 'c', amount: 120 }, { type: 'closeAuction' });
    expect(s.companies.BKFL.holdings.c).toBe(10);
    s = run(s, { type: 'closeAuction' }); // nobody bids on the second block
    const c = s.companies.BKFL;
    expect(c.pool).toBe(30); // 100 − 30 float − 30 founders − 10 sold
    expect(s.phase.kind).toBe('end-turn');
  });

  it('hands the company to the largest holder once the auction is over', () => {
    let s = blackflameIpo();
    s.players.c!.cash = 5000;
    s = run(s, { type: 'bid', player: 'c', amount: 200 }, { type: 'closeAuction' });
    s = run(s, { type: 'bid', player: 'c', amount: 200 }, { type: 'closeAuction' });
    expect(s.companies.BKFL.holdings.c).toBe(20);
    // a (the founder) and c both ended up with 20 at the same moment: the dice decide.
    expect(['a', 'c']).toContain(s.companies.BKFL.ceo);
  });
});

/** A finished Blackflame IPO with the auction skipped, on b's end-of-turn. */
function tradingBlackflame(): GameState {
  return run(blackflameIpo(), { type: 'closeAuction' }, { type: 'closeAuction' });
}

describe('trading on the Exchange', () => {
  it('only lets players buy shares while standing on the Exchange', () => {
    const s = tradingBlackflame();
    expect(() => apply(s, { type: 'buyShares', player: 'b', ticker: 'BKFL', count: 2 })).toThrow('on the Exchange');
    s.players.b!.position = 'ZONE:Ticker Tape';
    const after = apply(s, { type: 'buyShares', player: 'b', ticker: 'BKFL', count: 2 }).state;
    expect(after.companies.BKFL.holdings.b).toBe(12);
  });

  it('logs trades with the bank for the activity readout, keeping only this quarter', () => {
    const s = tradingBlackflame();
    s.players.b!.position = 'ZONE:Ticker Tape';
    s.trades = [{ round: s.round - 3, player: 'a', ticker: 'BKFL', side: 'buy', count: 1, total: 10 }];
    const after = apply(s, { type: 'buyShares', player: 'b', ticker: 'BKFL', count: 2 }).state;
    expect(after.trades).toEqual([expect.objectContaining({ round: s.round, player: 'b', ticker: 'BKFL', side: 'buy', count: 2 })]);
  });

  it('pushes the price up on buys and down on sells', () => {
    const s = tradingBlackflame();
    s.players.b!.position = EXCHANGE_ID;
    const p0 = sharePrice(s, 'BKFL');
    const bought = apply(s, { type: 'buyShares', player: 'b', ticker: 'BKFL', count: 20 }).state;
    expect(sharePrice(bought, 'BKFL')).toBeGreaterThan(p0);
    const sold = apply(bought, { type: 'sellShares', player: 'b', ticker: 'BKFL', count: 30 }).state;
    expect(sharePrice(sold, 'BKFL')).toBeLessThan(p0);
  });

  it('prices a company by its land', () => {
    const s = tradingBlackflame();
    const lots = ['LOT:BKFL-W-1', 'LOT:BKFL-E-1', 'LOT:BKFL-S-1'].reduce((sum, id) => sum + lotPrice(s, id), 0);
    expect(sharePrice(s, 'BKFL')).toBe(Math.round((s.config.baseValuation.edge + lots) / 10) / 10);
  });
});

describe('company tolls', () => {
  it('charges outsiders and pays the toll out to shareholders by stake', () => {
    let s = tradingBlackflame();
    s = run(s, { type: 'endTurn', player: 'b' }); // c's turn; c holds nothing
    const before = { a: s.players.a!.cash, b: s.players.b!.cash, c: s.players.c!.cash };
    s = landOn(s, 'LOT:BKFL-W-1');
    const toll = companyToll(s, 'BKFL', 'LOT:BKFL-W-1');
    expect(s.players.c!.cash).toBe(before.c - toll);
    expect(s.players.a!.cash).toBe(before.a + Math.floor((toll * 20) / 100));
    expect(s.players.b!.cash).toBe(before.b + Math.floor((toll * 10) / 100));
  });

  it('lets a shareholder with 20% or more walk through free', () => {
    let s = tradingBlackflame();
    s.current = 0; // a holds 20%
    const cash = s.players.a!.cash;
    s = landOn(s, 'LOT:BKFL-E-1');
    expect(s.players.a!.cash).toBe(cash);
  });

  it('offers shareholders a discount on the HQ and charges outsiders double', () => {
    let s = tradingBlackflame();
    s.current = 1;
    s = landOn(s, 'HQ:BKFL');
    expect(s.hqOffer).toBe('BKFL');
    const after = apply(s, { type: 'buyShares', player: 'b', ticker: 'BKFL', count: 1 });
    const ev = after.events.find((e) => e.kind === 'shares-bought');
    expect(ev && ev.kind === 'shares-bought' && ev.discount).toBe(true);

    let t = tradingBlackflame();
    t.current = 2;
    const cash = t.players.c!.cash;
    t = landOn(t, 'HQ:BKFL');
    expect(t.players.c!.cash).toBeLessThan(cash);
  });
});

describe('earnings season', () => {
  it('pays every shareholder at the end of the round and records the price', () => {
    let s = tradingBlackflame(); // b's turn (seat 1)
    const a0 = s.players.a!.cash;
    s = run(s, { type: 'endTurn', player: 'b' });
    s.phase = { kind: 'end-turn' };
    const { state, events } = apply(s, { type: 'endTurn', player: 'c' });
    expect(events.some((e) => e.kind === 'earnings' && e.ticker === 'BKFL')).toBe(true);
    expect(state.players.a!.cash).toBeGreaterThan(a0);
    expect(state.companies.BKFL.history).toHaveLength(2);
  });
});

describe('the board of shareholders', () => {
  it('lets shareholders vote a challenger into the CEO seat', () => {
    let s = tradingBlackflame();
    // Give c a stake so b and c together outvote a.
    s.companies.BKFL.holdings.c = 15;
    s.companies.BKFL.pool -= 15;
    s = run(s, { type: 'callVote', player: 'b', ticker: 'BKFL', challenger: 'b' });
    expect(s.phase.kind).toBe('vote');
    s = run(s, { type: 'castVote', player: 'c', forChallenger: true }, { type: 'castVote', player: 'a', forChallenger: false });
    expect(s.companies.BKFL.ceo).toBe('b');
    expect(s.phase.kind).toBe('end-turn');
  });

  it('keeps the CEO when the challenger falls short', () => {
    let s = tradingBlackflame();
    s = run(s, { type: 'callVote', player: 'b', ticker: 'BKFL', challenger: 'b' }, { type: 'closeVote' });
    expect(s.companies.BKFL.ceo).toBe('a');
  });

  it('counters an offer in one move: the old one goes, the new one goes back, from anywhere', () => {
    let s = tradingBlackflame();
    s.players.b!.position = 'ZONE:Ticker Tape';
    s = run(s, { type: 'proposeDeal', player: 'b', to: 'a', give: { cash: 10, shares: {}, lots: [] }, get: { cash: 0, shares: { BKFL: 2 }, lots: [] } });
    const offer = s.deals[0]!;
    s = run(s, { type: 'counterDeal', player: 'a', dealId: offer.id, give: { cash: 0, shares: { BKFL: 2 }, lots: [] }, get: { cash: 30, shares: {}, lots: [] } });
    expect(s.deals).toHaveLength(1);
    expect(s.deals[0]).toMatchObject({ from: 'a', to: 'b', counter: true, get: { cash: 30 } });
  });

  it('leaves the offer standing if the counter asks for the impossible', () => {
    let s = tradingBlackflame();
    s.players.b!.position = 'ZONE:Ticker Tape';
    s = run(s, { type: 'proposeDeal', player: 'b', to: 'a', give: { cash: 10, shares: {}, lots: [] }, get: { cash: 0, shares: {}, lots: [] } });
    const id = s.deals[0]!.id;
    expect(() => apply(s, { type: 'counterDeal', player: 'a', dealId: id, give: { cash: 99999999, shares: {}, lots: [] }, get: { cash: 0, shares: {}, lots: [] } })).toThrow();
    expect(s.deals.map((d) => d.id)).toEqual([id]);
  });

  it('caps deal offers at three per player per turn', () => {
    let s = tradingBlackflame();
    s.players.b!.position = 'ZONE:Ticker Tape';
    const offer = { type: 'proposeDeal' as const, player: 'b', to: 'a', give: { cash: 1, shares: {}, lots: [] }, get: { cash: 0, shares: {}, lots: [] } };
    for (let i = 0; i < 3; i++) s = run(s, offer);
    expect(() => apply(s, offer)).toThrow(/made 3 offers/);
  });

  it('allows three vote calls per turn, reset on the next turn', () => {
    let s = tradingBlackflame();
    for (let i = 0; i < 3; i++) s = run(s, { type: 'callVote', player: 'b', ticker: 'BKFL', challenger: 'b' }, { type: 'closeVote' });
    expect(() => apply(s, { type: 'callVote', player: 'b', ticker: 'BKFL', challenger: 'b' })).toThrow(/called 3 votes/);
    s = run(s, { type: 'endTurn', player: 'b' });
    expect(s.votesCalled).toBe(0);
  });

  it('lets a player with more than half of all shares buy everyone else out', () => {
    let s = tradingBlackflame();
    s.current = 0;
    s.phase = { kind: 'end-turn' };
    s.companies.BKFL.holdings.a = 55;
    s.companies.BKFL.pool = 0;
    s.players.a!.cash = 5000;
    const bCash = s.players.b!.cash;
    s = run(s, { type: 'squeezeOut', player: 'a', ticker: 'BKFL' });
    expect(s.companies.BKFL.holdings.b).toBe(0);
    expect(s.companies.BKFL.holdings.a).toBe(65);
    expect(s.players.b!.cash).toBeGreaterThan(bCash);
  });
});

describe('variety', () => {
  it('varies prices, valuations and IPO triggers from game to game, within bounds', () => {
    const players = [
      { id: 'a', name: 'A' },
      { id: 'b', name: 'B' },
      { id: 'c', name: 'C' },
    ];
    const g1 = createGame(players, 1);
    const g2 = createGame(players, 2);
    const prices = (g: GameState) => Object.keys(g.lots).map((id) => lotPrice(g, id));
    expect(prices(g1)).not.toEqual(prices(g2));
    for (const [id, l] of Object.entries(g1.lots)) {
      const base = lotPrice({ ...g1, lots: { ...g1.lots, [id]: { ...l, price: undefined } } }, id);
      expect(l.price! / base).toBeGreaterThanOrEqual(0.88);
      expect(l.price! / base).toBeLessThanOrEqual(1.12);
    }
    for (const c of Object.values(g1.companies)) {
      expect(c.ipoTrigger).toBeGreaterThanOrEqual(2);
      expect(c.ipoTrigger).toBeLessThanOrEqual(4);
    }
  });
});
