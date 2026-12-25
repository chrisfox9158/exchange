// How companies grow: claiming lots on their frontier, buying out holdouts, capturing rival
// lots, and swallowing a rival whole when its HQ falls.

import { getSquare, type LotSquare } from './board';
import { BOARD } from './boardInstance';
import { COMPANIES, type Ticker } from './companies';
import { checkIpo, issueShares, issueToPool, lotPrice, sectorsOf, sharePrice, sharesForLot, type Ctx } from './market';
import type { GameState } from './state';

/** The company that currently controls an HQ: its own, or whoever took it over. */
export function hqController(state: GameState, hq: Ticker): Ticker | null {
  let t: Ticker = hq;
  for (let i = 0; i < 8; i++) {
    const c = state.companies[t];
    if (c.status === 'active') return t;
    if (c.status === 'absorbed' && c.absorbedInto) t = c.absorbedInto;
    else return null;
  }
  return null;
}

/** Is this square part of the company's territory (one of its lots, or an HQ it controls)? */
export function isTerritory(state: GameState, squareId: string, ticker: Ticker): boolean {
  const sq = getSquare(BOARD, squareId);
  if (sq.kind === 'lot') return state.lots[sq.id]!.company === ticker;
  if (sq.kind === 'hq') return hqController(state, sq.company) === ticker;
  return false;
}

/** The squares next to a lot along its street, looking straight through a special square. */
export function streetNeighbors(lotId: string): string[] {
  const out: string[] = [];
  for (const n of getSquare(BOARD, lotId).neighbors) {
    const sq = getSquare(BOARD, n);
    if (sq.kind === 'special') out.push(...sq.neighbors.filter((m) => m !== lotId));
    else out.push(n);
  }
  return out;
}

/**
 * Can the company grow onto this lot? Its own district is open in any order; past that,
 * only the next lot along a street from its territory.
 */
export function isFrontier(state: GameState, lotId: string, ticker: Ticker): boolean {
  if (state.companies[ticker].status !== 'active') return false;
  const lot = getSquare(BOARD, lotId) as LotSquare;
  if (state.lots[lotId]!.company === ticker) return false;
  if (lot.district === ticker) return true;
  return streetNeighbors(lotId).some((n) => isTerritory(state, n, ticker));
}

/** The company a landing shareholder could grow onto this lot for: the one they hold most of. */
export function frontierCompanyFor(state: GameState, lotId: string, playerId: string): Ticker | null {
  let best: Ticker | null = null;
  let bestShares = 0;
  for (const { ticker } of COMPANIES) {
    const c = state.companies[ticker];
    const held = c.holdings[playerId] ?? 0;
    if (c.status !== 'active' || !c.ceo || held === 0) continue;
    // Antitrust Probe: the biggest company sits out a lap.
    if (state.effects.lap.some((e) => e.kind === 'antitrust' && e.ticker === ticker)) continue;
    if (!isFrontier(state, lotId, ticker)) continue;
    if (held > bestShares) {
      best = ticker;
      bestShares = held;
    }
  }
  return best;
}

/**
 * The CEO pays for a lot and receives new shares worth what they paid. Every other shareholder
 * is then offered their slice of those shares at the same price, to keep their stake.
 */
export function acquireLot(ctx: Ctx, ticker: Ticker, lotId: string, cost: number, how: 'expand' | 'capture' | 'buyout') {
  const { state, events } = ctx;
  const c = state.companies[ticker];
  const ceo = state.players[c.ceo!]!;
  const price = Math.max(1, sharePrice(state, ticker));
  const f = state.config.ceoFundingShare ?? 1;
  const ceoPays = Math.round(cost * f);
  ceo.cash -= ceoPays;
  // The rest is raised from the market: new shares the bank will sell on the Exchange.
  const raised = cost - ceoPays;
  if (raised > 0) issueToPool(state, ticker, Math.max(1, Math.round(raised / price)));

  const newShares = Math.max(1, Math.round(ceoPays / price));
  const othersHeld = Object.entries(c.holdings).filter(([pid, n]) => pid !== ceo.id && n > 0 && !state.players[pid]!.out);
  const playerHeld = Object.values(c.holdings).reduce((a, b) => a + b, 0);
  issueShares(state, ticker, ceo.id, newShares);

  const lot = state.lots[lotId]!;
  lot.owner = null;
  lot.company = ticker;
  events.push({ kind: 'acquired', ticker, lotId, cost, how, newShares });

  for (const [pid, n] of othersHeld) {
    const slice = Math.floor((newShares * n) / playerHeld);
    if (slice < 1) continue;
    const id = `${state.round}-${ticker}-${lotId}-${pid}`;
    state.rights.push({ id, ticker, holder: pid, from: ceo.id, shares: slice, price });
    events.push({ kind: 'rights-offered', player: pid, ticker, shares: slice, price });
  }

  settle(ctx, ticker, lotId);
}

/**
 * After a company takes a lot: start any IPO it set off, absorb shareholders' lots it now
 * touches, and swallow any rival whose HQ it has reached.
 */
export function settle(ctx: Ctx, ticker: Ticker, lotId: string) {
  checkIpo(ctx, lotId);
  for (let guard = 0; guard < 100; guard++) if (!takeOverReachedRivals(ctx, ticker)) return;
}

/** A shareholder chose to sell their own lot into the company: it joins for shares worth its price. */
export function joinLot(ctx: Ctx, ticker: Ticker, lotId: string) {
  const { state, events } = ctx;
  const ls = state.lots[lotId]!;
  const owner = ls.owner!;
  const shares = sharesForLot(state, ticker, lotId);
  issueShares(state, ticker, owner, shares);
  ls.owner = null;
  ls.company = ticker;
  events.push({ kind: 'lot-absorbed', ticker, lotId, player: owner, shares });
  settle(ctx, ticker, lotId);
}

/** A company holding the lot next to a rival's HQ has finished the siege: the rival is absorbed outright. */
function takeOverReachedRivals(ctx: Ctx, ticker: Ticker): boolean {
  const { state } = ctx;
  for (const { ticker: rival } of COMPANIES) {
    if (rival === ticker || state.companies[rival].status !== 'active') continue;
    const hqId = `HQ:${rival}`;
    const reached = getSquare(BOARD, hqId).neighbors.some((n) => getSquare(BOARD, n).kind === 'lot' && state.lots[n]!.company === ticker);
    if (!reached) continue;
    // Don't swallow a company mid-IPO: its auction has to finish first.
    if (state.phase.kind === 'auction' && state.phase.item.kind === 'ipo' && state.phase.item.ticker === rival) continue;
    absorbCompany(ctx, ticker, rival);
    return true;
  }
  return false;
}

/** Stake = payout: every shareholder of the target gets acquirer shares worth their holding at today's (sunken) price. */
export function absorbCompany(ctx: Ctx, acquirer: Ticker, target: Ticker) {
  const { state, events } = ctx;
  const a = state.companies[acquirer];
  const t = state.companies[target];
  const targetPrice = sharePrice(state, target);
  const acquirerPrice = Math.max(1, sharePrice(state, acquirer));
  const payouts: Record<string, number> = {};
  for (const [pid, n] of Object.entries(t.holdings)) {
    if (n <= 0 || state.players[pid]!.out) continue;
    const shares = Math.round((n * targetPrice) / acquirerPrice);
    if (shares > 0) {
      issueShares(state, acquirer, pid, shares);
      payouts[pid] = shares;
    }
  }
  for (const ls of Object.values(state.lots)) if (ls.company === target) ls.company = acquirer;
  t.status = 'absorbed';
  t.absorbedInto = acquirer;
  t.ceo = null;
  t.holdings = {};
  t.pool = 0;
  a.conglomerate = true;
  a.sectors = [...new Set([...sectorsOf(state, acquirer), ...sectorsOf(state, target)])];
  state.rights = state.rights.filter((r) => r.ticker !== target);
  events.push({ kind: 'takeover', acquirer, target, targetPrice, payouts });
}
