import { FIXED } from './fixed';
import { describe, expect, it } from 'vitest';
import type { Ticker } from '../src/engine/companies';
import { apply, createGame, currentPlayer, sharePrice } from '../src/engine/game';
import { lotPrice } from '../src/engine/market';
import type { Action, GameState } from '../src/engine/state';

const PLAYERS = [
  { id: 'a', name: 'Chris' },
  { id: 'b', name: 'Josh' },
  { id: 'c', name: 'Sam' },
];

const run = (s: GameState, ...actions: Action[]) => actions.reduce((st, act) => apply(st, act).state, s);

/** Sets a company up as already public, with the given holdings and land. */
function activate(s: GameState, ticker: Ticker, holdings: Record<string, number>, lots: string[]) {
  const c = s.companies[ticker];
  const held = Object.values(holdings).reduce((a, b) => a + b, 0);
  Object.assign(c, { status: 'active', totalShares: 100, float: 30, holdings: { ...holdings }, pool: 70 - held, sentiment: 1 });
  c.ceo = Object.entries(holdings).sort((x, y) => y[1] - x[1])[0]![0];
  for (const id of lots) s.lots[id] = { owner: null, company: ticker };
}

/** The given player rolls straight onto a square. */
function landOn(state: GameState, player: string, squareId: string): GameState {
  const s = structuredClone(state);
  s.current = s.turnOrder.indexOf(player);
  s.phase = { kind: 'move', dice: [1, 1], options: [{ to: squareId, path: [squareId], cameFrom: 'x' }] };
  return apply(s, { type: 'move', player, to: squareId }).state;
}

function game(): GameState {
  const s = createGame(PLAYERS, 3, FIXED);
  for (const p of Object.values(s.players)) p.cash = 5000;
  return s;
}

describe('expanding onto open lots', () => {
  it('asks the CEO when a shareholder lands on the frontier, and issues shares if they buy', () => {
    let s = game();
    activate(s, 'BKFL', { a: 20, b: 10 }, ['LOT:BKFL-W-1', 'LOT:BKFL-E-1', 'LOT:BKFL-S-1']);
    s = landOn(s, 'b', 'LOT:BKFL-W-2');
    expect(s.phase).toMatchObject({ kind: 'company-offer', move: 'expand', ticker: 'BKFL', ceo: 'a' });
    const price = lotPrice(s, 'LOT:BKFL-W-2');
    const sp = sharePrice(s, 'BKFL');
    s = run(s, { type: 'companyDecision', player: 'a', accept: true });
    expect(s.lots['LOT:BKFL-W-2']!.company).toBe('BKFL');
    expect(s.players.a!.cash).toBe(5000 - price);
    const issued = Math.round(price / sp);
    expect(s.companies.BKFL.holdings.a).toBe(20 + issued);
    expect(s.companies.BKFL.float / s.companies.BKFL.totalShares).toBeCloseTo(0.3, 1);

    // b can keep their stake by buying their slice from the CEO.
    expect(s.rights).toHaveLength(1);
    const offer = s.rights[0]!;
    expect(offer.shares).toBe(Math.floor((issued * 10) / 30));
    s = run(s, { type: 'acceptRights', player: 'b', offerId: offer.id });
    expect(s.companies.BKFL.holdings.b).toBe(10 + offer.shares);
  });

  it('lets the lander buy the lot themselves when the CEO says no', () => {
    let s = game();
    activate(s, 'BKFL', { a: 20, b: 10 }, ['LOT:BKFL-W-1', 'LOT:BKFL-E-1', 'LOT:BKFL-S-1']);
    s = landOn(s, 'b', 'LOT:BKFL-W-2');
    s = run(s, { type: 'companyDecision', player: 'a', accept: false });
    expect(s.phase.kind).toBe('buy-lot');
  });

  it('only grows past the district one lot at a time along the street', () => {
    let s = game();
    activate(s, 'MRDN', { a: 30 }, ['LOT:MRDN-E-1', 'LOT:MRDN-E-2', 'LOT:MRDN-E-3']);
    // Blackflame's front-line lot is next to Reserve Avenue (through the special square)...
    expect(landOn(s, 'a', 'LOT:BKFL-W-3').phase).toMatchObject({ kind: 'company-offer', ticker: 'MRDN' });
    // ...but the lot behind it isn't, yet.
    expect(landOn(s, 'a', 'LOT:BKFL-W-2').phase.kind).toBe('buy-lot');
  });
});

describe('holdouts and shareholders in the path', () => {
  it('lets a shareholder sell their own frontier lot into the company for shares', () => {
    let s = game();
    activate(s, 'MRDN', { a: 30, c: 10 }, ['LOT:MRDN-E-1', 'LOT:MRDN-E-2']);
    s.lots['LOT:MRDN-E-3']!.owner = 'c';
    s = landOn(s, 'a', 'LOT:MRDN-E-3');
    expect(s.phase).toMatchObject({ kind: 'join-offer', owner: 'c', lander: 'a' });
    s = run(s, { type: 'respondJoin', player: 'c', join: true });
    expect(s.lots['LOT:MRDN-E-3']).toEqual({ owner: null, company: 'MRDN' });
    expect(s.companies.MRDN.holdings.c).toBeGreaterThan(10);
  });

  it('lets that shareholder keep the lot, and the lander pays the toll', () => {
    let s = game();
    activate(s, 'MRDN', { a: 30, c: 10 }, ['LOT:MRDN-E-1', 'LOT:MRDN-E-2']);
    s.lots['LOT:MRDN-E-3']!.owner = 'c';
    s = landOn(s, 'a', 'LOT:MRDN-E-3');
    const before = s.players.a!.cash;
    s = run(s, { type: 'respondJoin', player: 'c', join: false });
    expect(s.lots['LOT:MRDN-E-3']!.owner).toBe('c');
    expect(s.players.a!.cash).toBeLessThan(before);
  });

  it('previews a forced merger before anyone commits, with the split and who could take control', async () => {
    const { pendingMerger } = await import('../src/engine/preview');
    let s = game();
    activate(s, 'MRDN', { a: 30, c: 10 }, ['LOT:MRDN-E-1', 'LOT:MRDN-E-2', 'LOT:MRDN-E-3']);
    activate(s, 'NEON', { b: 80 }, ['LOT:NEON-E-2', 'LOT:NEON-E-3']);
    const before = structuredClone(s);
    s.phase = { kind: 'company-offer', move: 'expand', ticker: 'MRDN', lotId: 'LOT:NEON-E-1', lander: 'a', ceo: 'a', price: 100 };
    const m = pendingMerger(s);
    expect(m).toMatchObject({ acquirer: 'MRDN', targets: ['NEON'], ceo: 'a', ceoBefore: 'a' });
    expect(m!.holders[0]!.player).toBe('b');
    expect(m!.majority).toBe('b');
    expect(s.companies.NEON.status).toBe('active');
    expect(before.companies.MRDN.holdings).toEqual(s.companies.MRDN.holdings);
  });

  it('offers the CEO the sale when they land on their own frontier lot', () => {
    let s = game();
    activate(s, 'MRDN', { a: 30 }, ['LOT:MRDN-E-1', 'LOT:MRDN-E-2']);
    s.lots['LOT:MRDN-E-3']!.owner = 'a';
    s = landOn(s, 'a', 'LOT:MRDN-E-3');
    expect(s.phase).toMatchObject({ kind: 'join-offer', owner: 'a', lander: 'a' });
    s = run(s, { type: 'respondJoin', player: 'a', join: true });
    expect(s.lots['LOT:MRDN-E-3']).toEqual({ owner: null, company: 'MRDN' });
    expect(s.companies.MRDN.holdings.a).toBeGreaterThan(30);
  });

  it('runs offer, rejection, and the 3× buyout the holdout can’t refuse', () => {
    let s = game();
    activate(s, 'MRDN', { a: 30 }, ['LOT:MRDN-E-1', 'LOT:MRDN-E-2', 'LOT:MRDN-E-3']);
    s.lots['LOT:BKFL-W-3']!.owner = 'c'; // c holds out on the next lot
    s = landOn(s, 'a', 'LOT:BKFL-W-3');
    expect(s.phase).toMatchObject({ kind: 'company-offer', move: 'buyout' });
    s = run(s, { type: 'companyDecision', player: 'a', accept: true, offer: 150 });
    s = run(s, { type: 'respondBuyout', player: 'c', accept: false });
    expect(s.phase.kind).toBe('buyout-force');
    const forced = lotPrice(s, 'LOT:BKFL-W-3') * 3;
    const cCash = s.players.c!.cash;
    s = run(s, { type: 'forceBuyout', player: 'a', pay: true });
    expect(s.players.c!.cash).toBe(cCash + forced);
    expect(s.lots['LOT:BKFL-W-3']!.company).toBe('MRDN');
  });

  it('takes an offer of cash, shares and a lot together', () => {
    let s = game();
    activate(s, 'MRDN', { a: 30 }, ['LOT:MRDN-E-1', 'LOT:MRDN-E-2', 'LOT:MRDN-E-3']);
    activate(s, 'NEON', { a: 10 }, ['LOT:NEON-E-1']);
    s.lots['LOT:BKFL-W-3']!.owner = 'c';
    s.lots['LOT:ASTN-E-1']!.owner = 'a';
    s = landOn(s, 'a', 'LOT:BKFL-W-3');
    const offer = { cash: 50, shares: { NEON: 4 }, lots: ['LOT:ASTN-E-1'] };
    s = run(s, { type: 'companyDecision', player: 'a', accept: true, package: offer });
    expect(s.phase).toMatchObject({ kind: 'buyout-offer', offer });
    const cCash = s.players.c!.cash;
    s = run(s, { type: 'respondBuyout', player: 'c', accept: true });
    expect(s.players.c!.cash).toBe(cCash + 50);
    expect(s.companies.NEON.holdings.c).toBe(4);
    expect(s.lots['LOT:ASTN-E-1']!.owner).toBe('c');
    expect(s.lots['LOT:BKFL-W-3']!.company).toBe('MRDN');
  });

  it('lets the forced price be paid in a mix worth at least as much, and refuses one worth less', () => {
    let s = game();
    activate(s, 'MRDN', { a: 30 }, ['LOT:MRDN-E-1', 'LOT:MRDN-E-2', 'LOT:MRDN-E-3']);
    activate(s, 'NEON', { a: 40 }, ['LOT:NEON-E-1']);
    s.lots['LOT:BKFL-W-3']!.owner = 'c';
    s = landOn(s, 'a', 'LOT:BKFL-W-3');
    s = run(s, { type: 'companyDecision', player: 'a', accept: true, offer: 100 }, { type: 'respondBuyout', player: 'c', accept: false });
    const forced = lotPrice(s, 'LOT:BKFL-W-3') * 3;
    expect(() => apply(s, { type: 'forceBuyout', player: 'a', pay: true, with: { cash: 10, shares: {}, lots: [] } })).toThrow(/worth less/);
    const per = sharePrice(s, 'NEON');
    const n = Math.min(40, Math.ceil(forced / per));
    const cash = Math.max(0, Math.ceil(forced - n * per));
    s = run(s, { type: 'forceBuyout', player: 'a', pay: true, with: { cash, shares: { NEON: n }, lots: [] } });
    expect(s.companies.NEON.holdings.c).toBe(n);
    expect(s.lots['LOT:BKFL-W-3']!.company).toBe('MRDN');
  });

  it('charges the toll when the CEO walks away', () => {
    let s = game();
    activate(s, 'MRDN', { a: 30 }, ['LOT:MRDN-E-1', 'LOT:MRDN-E-2', 'LOT:MRDN-E-3']);
    s.lots['LOT:BKFL-W-3']!.owner = 'c';
    s = landOn(s, 'a', 'LOT:BKFL-W-3');
    const aCash = s.players.a!.cash;
    s = run(s, { type: 'companyDecision', player: 'a', accept: true, offer: 150 }, { type: 'respondBuyout', player: 'c', accept: false }, { type: 'forceBuyout', player: 'a', pay: false });
    expect(s.players.a!.cash).toBeLessThan(aCash);
    expect(s.lots['LOT:BKFL-W-3']!.owner).toBe('c');
  });
});

describe('captures and sieges', () => {
  function frontLine(): GameState {
    const s = game();
    activate(s, 'MRDN', { a: 30 }, ['LOT:MRDN-E-1', 'LOT:MRDN-E-2', 'LOT:MRDN-E-3']);
    activate(s, 'BKFL', { b: 25, c: 15 }, ['LOT:BKFL-W-1', 'LOT:BKFL-W-2', 'LOT:BKFL-W-3', 'LOT:BKFL-E-1']);
    return s;
  }

  it('captures a touching rival lot for 3× list, paid to the rival’s shareholders', () => {
    let s = frontLine();
    s = landOn(s, 'a', 'LOT:BKFL-W-3');
    expect(s.phase).toMatchObject({ kind: 'company-offer', move: 'capture' });
    const cost = lotPrice(s, 'LOT:BKFL-W-3') * 3;
    const bCash = s.players.b!.cash;
    s = run(s, { type: 'companyDecision', player: 'a', accept: true });
    expect(s.lots['LOT:BKFL-W-3']!.company).toBe('MRDN');
    expect(s.players.b!.cash).toBe(bCash + Math.floor((cost * 25) / 100));
  });

  it('makes the shareholder pay the rival’s toll when their CEO says “not yet”', () => {
    let s = frontLine();
    const aCash = s.players.a!.cash;
    s = landOn(s, 'a', 'LOT:BKFL-W-3');
    s = run(s, { type: 'companyDecision', player: 'a', accept: false });
    expect(s.players.a!.cash).toBeLessThan(aCash);
    expect(s.lots['LOT:BKFL-W-3']!.company).toBe('BKFL');
  });

  it('absorbs the rival outright when the siege reaches its HQ, paying stake for stake', () => {
    let s = frontLine();
    for (const lot of ['LOT:BKFL-W-3', 'LOT:BKFL-W-2']) {
      s = run(landOn(s, 'a', lot), { type: 'companyDecision', player: 'a', accept: true });
    }
    const bkflPrice = sharePrice(s, 'BKFL');
    const mrdnPrice = sharePrice(s, 'MRDN');
    const { state, events } = apply(landOn(s, 'a', 'LOT:BKFL-W-1'), { type: 'companyDecision', player: 'a', accept: true });
    const takeover = events.find((e) => e.kind === 'takeover');
    expect(takeover).toBeDefined();
    expect(state.companies.BKFL.status).toBe('absorbed');
    expect(state.companies.MRDN.conglomerate).toBe(true);
    expect(state.lots['LOT:BKFL-E-1']!.company).toBe('MRDN'); // every Blackflame lot changes hands
    // b's 25 Blackflame shares become Meridian shares of roughly equal value.
    expect(state.companies.MRDN.holdings.b).toBeGreaterThan(0);
    expect(Math.abs(state.companies.MRDN.holdings.b! - Math.round((25 * bkflPrice) / mrdnPrice))).toBeLessThanOrEqual(Math.ceil(25 * bkflPrice / mrdnPrice * 0.25));
  });

  it('treats a taken HQ as the acquirer’s branch', () => {
    let s = frontLine();
    for (const lot of ['LOT:BKFL-W-3', 'LOT:BKFL-W-2', 'LOT:BKFL-W-1']) {
      s = run(landOn(s, 'a', lot), { type: 'companyDecision', player: 'a', accept: true });
    }
    s = landOn(s, 'a', 'HQ:BKFL');
    expect(s.hqOffer).toBe('MRDN');
  });
});
