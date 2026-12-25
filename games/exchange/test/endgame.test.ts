import { FIXED } from './fixed';
import { describe, expect, it } from 'vitest';
import { CARDS, freshDeck } from '../src/engine/cards';
import { DEFAULT_CONFIG } from '../src/engine/config';
import type { Ticker } from '../src/engine/companies';
import { apply, createGame, currentPlayer, sharePrice } from '../src/engine/game';
import type { Action, GameState } from '../src/engine/state';

const PLAYERS = [
  { id: 'a', name: 'Chris' },
  { id: 'b', name: 'Josh' },
  { id: 'c', name: 'Sam' },
];

const run = (s: GameState, ...actions: Action[]) => actions.reduce((st, act) => apply(st, act).state, s);

function activate(s: GameState, ticker: Ticker, holdings: Record<string, number>, lots: string[]) {
  const c = s.companies[ticker];
  const held = Object.values(holdings).reduce((a, b) => a + b, 0);
  Object.assign(c, { status: 'active', totalShares: 100, float: 30, holdings: { ...holdings }, pool: 70 - held, sentiment: 1 });
  c.ceo = Object.entries(holdings).sort((x, y) => y[1] - x[1])[0]![0];
  for (const id of lots) s.lots[id] = { owner: null, company: ticker };
}

/** Puts a specific card on top of a deck and lands the current player on a special square of that deck. */
function drawSpecific(s: GameState, cardId: string): { state: GameState; events: ReturnType<typeof apply>['events'] } {
  const card = CARDS.get(cardId)!;
  const st = structuredClone(s);
  st.decks[card.deck] = [cardId, ...st.decks[card.deck].filter((id) => id !== cardId)];
  const square = card.deck === 'daily' ? 'SPECIAL:0,0-1,0' : 'SPECIAL:1,0-1,1';
  const p = currentPlayer(st);
  st.phase = { kind: 'move', dice: [1, 1], options: [{ to: square, path: [square], cameFrom: 'x' }] };
  return apply(st, { type: 'move', player: p.id, to: square });
}

describe('cards', () => {
  it('has 33 Daily Report cards and 19 Newsflash! cards', () => {
    const all = [...CARDS.values()];
    expect(all.filter((c) => c.deck === 'daily')).toHaveLength(33);
    expect(all.filter((c) => c.deck === 'newsflash')).toHaveLength(19);
  });

  it('deals boom cards early and bust cards late', () => {
    const s = createGame([{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }], 1, DEFAULT_CONFIG);
    const early = freshDeck(s, 'daily');
    expect(early).toContain('inheritance');
    expect(early).not.toContain('building-inspection');
    const late = freshDeck({ ...s, round: 20 }, 'daily');
    expect(late).not.toContain('inheritance');
    expect(late).toContain('building-inspection');
  });

  it('deals a sector move from The Daily Report', () => {
    const s = createGame(PLAYERS, 5, FIXED);
    activate(s, 'HVST', { a: 20 }, ['LOT:HVST-N-1']);
    const before = sharePrice(s, 'HVST');
    const { state, events } = drawSpecific(s, 'daily-agriculture-down');
    expect(events.find((e) => e.kind === 'card')).toMatchObject({ title: 'Late Frost', text: 'Agriculture falls 7.5%: ⟦HVST⟧.' });
    expect(sharePrice(state, 'HVST')).toBeLessThan(before);
  });

  it('hits a merged company with news from every sector it took over', () => {
    const s = createGame(PLAYERS, 5, FIXED);
    activate(s, 'ASTN', { a: 20 }, ['LOT:ASTN-N-1']);
    s.companies.ASTN.sectors = ['healthcare', 'agriculture'];
    const before = s.companies.ASTN.sentiment;
    const { state } = drawSpecific(s, 'daily-agriculture-up');
    expect(state.companies.ASTN.sentiment).toBeCloseTo(before * 1.075);
  });

  it('crashes the whole market on a Newsflash!', () => {
    const s = createGame(PLAYERS, 5, FIXED);
    activate(s, 'HVST', { a: 20 }, ['LOT:HVST-N-1']);
    activate(s, 'NEON', { b: 20 }, ['LOT:NEON-S-1']);
    const { state } = drawSpecific(s, 'crash');
    expect(state.companies.HVST.sentiment).toBeCloseTo(0.85);
    expect(state.companies.NEON.sentiment).toBeCloseTo(0.85);
  });

  it('waives every toll during a Tax Holiday', () => {
    let s = createGame(PLAYERS, 5, FIXED);
    s.lots['LOT:MRDN-E-1']!.owner = 'b';
    s = drawSpecific(s, 'tax-holiday').state;
    s.current = 2; // later in the same lap, c lands on b's lot
    const cash = s.players.c!.cash;
    s.phase = { kind: 'move', dice: [1, 1], options: [{ to: 'LOT:MRDN-E-1', path: ['LOT:MRDN-E-1'], cameFrom: 'x' }] };
    s = run(s, { type: 'move', player: 'c', to: 'LOT:MRDN-E-1' });
    expect(s.players.c!.cash).toBe(cash);
  });

  it('pays out a Bailout to everyone in the holding square', () => {
    const s = createGame(PLAYERS, 5, FIXED);
    s.players.b!.inHolding = true;
    s.players.b!.debts = [{ creditor: 'c', amount: 400 }];
    const { state } = drawSpecific(s, 'bailout');
    expect(state.players.b!.inHolding).toBe(false);
    expect(state.players.b!.debts).toEqual([]);
  });

  it('opens a dormant company with IPO Frenzy', () => {
    const s = createGame(PLAYERS, 5, FIXED);
    s.lots['LOT:NEON-E-1'] = { owner: 'b', company: null };
    const { state, events } = drawSpecific(s, 'ipo-frenzy');
    expect(events.some((e) => e.kind === 'ipo-founders')).toBe(true);
    expect(state.phase).toMatchObject({ kind: 'founders', ticker: 'NEON' });
  });

  it('calls an IPO off when nobody sells land in', () => {
    const s = createGame(PLAYERS, 5, FIXED);
    s.lots['LOT:NEON-E-1'] = { owner: 'b', company: null };
    let { state } = drawSpecific(s, 'ipo-frenzy');
    const r = apply(state, { type: 'founderChoice', player: 'b', lotId: 'LOT:NEON-E-1', join: false });
    expect(r.events.some((e) => e.kind === 'ipo-called-off')).toBe(true);
    expect(r.state.companies.NEON.status).toBe('dormant');
    expect(r.state.lots['LOT:NEON-E-1']!.owner).toBe('b');
  });

  it('shows Insider Tip only as a private event for the drawer', () => {
    const s = createGame(PLAYERS, 5, FIXED);
    const { events } = drawSpecific(s, 'insider-tip');
    const tip = events.find((e) => e.kind === 'insider-tip');
    expect(tip).toMatchObject({ player: 'a' });
  });
});

describe('the holding square', () => {
  it('runs a margin call on a held player’s turn, selling only what the debt needs', () => {
    let s = createGame(PLAYERS, 9, FIXED);
    activate(s, 'NVCR', { b: 30 }, ['LOT:NVCR-N-1', 'LOT:NVCR-N-2']);
    s.players.b!.cash = 0;
    s.players.b!.inHolding = true;
    s.players.b!.debts = [{ creditor: 'c', amount: 50 }];
    s.phase = { kind: 'end-turn' };
    const { state, events } = apply(s, { type: 'endTurn', player: 'a' });
    expect(events.some((e) => e.kind === 'margin-call')).toBe(true);
    expect(state.players.b!.inHolding).toBe(false);
    expect(state.companies.NVCR.holdings.b).toBeLessThan(30);
    expect(state.companies.NVCR.holdings.b).toBeGreaterThan(20);
    expect(state.phase.kind).toBe('roll'); // paid up, b plays the turn
  });

  it('fire-sells a held player’s lots once their shares are gone, then knocks them out', () => {
    let s = createGame(PLAYERS, 9, FIXED);
    s.lots['LOT:NEON-S-1']!.owner = 'b';
    s.lots['LOT:NEON-S-2']!.owner = 'b';
    s.players.b!.cash = 0;
    s.players.b!.inHolding = true;
    s.players.b!.debts = [{ creditor: 'a', amount: 5000 }];
    s.phase = { kind: 'end-turn' };
    s = run(s, { type: 'endTurn', player: 'a' });
    expect(s.phase).toMatchObject({ kind: 'fire-sale', player: 'b' });
    s = run(s, { type: 'bid', player: 'c', amount: 60 }, { type: 'closeAuction' }, { type: 'closeAuction' });
    expect(s.lots['LOT:NEON-S-1']!.owner).toBe('c');
    expect(s.lots['LOT:NEON-S-2']!.owner).toBe(null);
    expect(s.players.b!.out).toBe(true);
    expect(currentPlayer(s).id).toBe('c');
  });

  it('ends the game when only one player is left standing', () => {
    let s = createGame(PLAYERS, 9, FIXED);
    s.players.c!.out = true;
    s.players.b!.cash = 0;
    s.players.b!.inHolding = true;
    s.players.b!.debts = [{ creditor: 'a', amount: 100 }];
    s.phase = { kind: 'end-turn' };
    s = run(s, { type: 'endTurn', player: 'a' });
    expect(s.phase).toEqual({ kind: 'game-over', winner: 'a' });
  });
});

describe('deals', () => {
  function dealGame(): GameState {
    const s = createGame(PLAYERS, 11, FIXED);
    activate(s, 'STCR', { a: 25, b: 10 }, ['LOT:STCR-E-1']);
    s.lots['LOT:MRDN-S-1']!.owner = 'b';
    return s;
  }

  it('only lets a player propose from the Exchange', () => {
    const s = dealGame();
    s.players.a!.position = 'LOT:MRDN-E-1';
    expect(() =>
      apply(s, { type: 'proposeDeal', player: 'a', to: 'b', give: { cash: 100, shares: {}, lots: [] }, get: { cash: 0, shares: {}, lots: ['LOT:MRDN-S-1'] } }),
    ).toThrow('from the Exchange');
  });

  it('swaps cash, shares and lots when accepted', () => {
    let s = dealGame();
    s = run(s, {
      type: 'proposeDeal',
      player: 'a',
      to: 'b',
      give: { cash: 100, shares: { STCR: 5 }, lots: [] },
      get: { cash: 0, shares: {}, lots: ['LOT:MRDN-S-1'] },
    });
    const id = s.deals[0]!.id;
    s = run(s, { type: 'respondDeal', player: 'b', dealId: id, accept: true });
    expect(s.lots['LOT:MRDN-S-1']!.owner).toBe('a');
    expect(s.companies.STCR.holdings).toMatchObject({ a: 20, b: 15 });
    expect(s.players.b!.cash).toBe(s.config.startingCash + 100);
  });

  it('can bail a held player out on the spot', () => {
    let s = dealGame();
    s.players.b!.cash = 0;
    s.players.b!.inHolding = true;
    s.players.b!.debts = [{ creditor: 'c', amount: 80 }];
    s = run(
      s,
      { type: 'proposeDeal', player: 'a', to: 'b', give: { cash: 100, shares: {}, lots: [] }, get: { cash: 0, shares: { STCR: 5 }, lots: [] } },
    );
    s = run(s, { type: 'respondDeal', player: 'b', dealId: s.deals[0]!.id, accept: true });
    expect(s.players.b!.inHolding).toBe(false);
    expect(s.players.b!.cash).toBe(20);
    expect(s.players.c!.cash).toBe(s.config.startingCash + 80);
  });
});
