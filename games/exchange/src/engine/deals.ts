import { dollars } from './money';
// Deals between players: any mix of cash, shares and private lots, proposed from the Exchange.

import { isOnExchange } from './board';
import { BOARD } from './boardInstance';
import { COMPANIES, type Ticker } from './companies';
import { settleDebts } from './debts';
import { lapActive } from './effects';
import { lotPrice, refreshCeo, sharePrice, type Ctx } from './market';
import { GameError, type DealSide, type GameState, type PlayerState } from './state';

const TICKERS = new Set<string>(COMPANIES.map((c) => c.ticker));

export function emptySide(): DealSide {
  return { cash: 0, shares: {}, lots: [] };
}

export function cleanSide(side: DealSide): DealSide {
  const cash = Math.max(0, Math.floor(side.cash ?? 0));
  const shares: DealSide['shares'] = {};
  for (const [t, n] of Object.entries(side.shares ?? {})) {
    if (!TICKERS.has(t)) throw new GameError(`Unknown company ${t}`);
    const count = Math.floor(n ?? 0);
    if (count > 0) shares[t as Ticker] = count;
  }
  return { cash, shares, lots: [...new Set(side.lots ?? [])] };
}

/** What a bundle of cash, shares and lots is worth at today's prices. */
export function sideValue(state: GameState, side: DealSide): number {
  let v = side.cash;
  for (const [t, n] of Object.entries(side.shares)) v += (n ?? 0) * sharePrice(state, t as Ticker);
  for (const id of side.lots) v += lotPrice(state, id);
  return Math.round(v);
}

export function isEmpty(side: DealSide) {
  return side.cash === 0 && Object.keys(side.shares).length === 0 && side.lots.length === 0;
}

/** Can this player hand over everything on their side of the deal right now? */
export function checkSide(state: GameState, player: PlayerState, side: DealSide) {
  if (side.cash > player.cash) throw new GameError(`${player.name} doesn’t have ${dollars(side.cash)}`);
  for (const [t, n] of Object.entries(side.shares)) {
    const c = state.companies[t as Ticker];
    if (c.status !== 'active') throw new GameError(`${t} isn’t trading`);
    if ((c.holdings[player.id] ?? 0) < n!) throw new GameError(`${player.name} doesn’t hold ${n} ${t}`);
  }
  for (const lotId of side.lots) {
    if (state.lots[lotId]?.owner !== player.id) throw new GameError(`${player.name} doesn’t own that lot`);
  }
}

export function proposeDeal(ctx: Ctx, from: PlayerState, to: PlayerState, give: DealSide, get: DealSide, counter = false) {
  const { state } = ctx;
  if (from.id === to.id) throw new GameError('Pick another player');
  if (from.out || to.out) throw new GameError('That player is out');
  // A counter answers an offer, so it can go back from anywhere.
  if (!counter && !isOnExchange(BOARD, from.position) && !lapActive(state, 'open-floor')) {
    throw new GameError('Deals are proposed from the Exchange');
  }
  const g = cleanSide(give);
  const r = cleanSide(get);
  if (isEmpty(g) && isEmpty(r)) throw new GameError('A deal needs something in it');
  checkSide(state, from, g);
  const deal = { id: `deal-${state.nextId++}`, from: from.id, to: to.id, give: g, get: r, ...(counter ? { counter: true } : {}) };
  state.deals.push(deal);
  ctx.events.push({ kind: 'deal-proposed', deal });
}

export function hand(ctx: Ctx, from: PlayerState, to: PlayerState, side: DealSide) {
  const { state } = ctx;
  from.cash -= side.cash;
  to.cash += side.cash;
  for (const [t, n] of Object.entries(side.shares)) {
    const c = state.companies[t as Ticker];
    c.holdings[from.id] = (c.holdings[from.id] ?? 0) - n!;
    c.holdings[to.id] = (c.holdings[to.id] ?? 0) + n!;
    refreshCeo(ctx, t as Ticker);
  }
  for (const lotId of side.lots) state.lots[lotId]!.owner = to.id;
}

export function respondDeal(ctx: Ctx, player: PlayerState, dealId: string, accept: boolean) {
  const { state, events } = ctx;
  const deal = state.deals.find((d) => d.id === dealId);
  if (!deal || deal.to !== player.id) throw new GameError('That deal isn’t yours to answer');
  state.deals = state.deals.filter((d) => d.id !== dealId);
  if (!accept) {
    events.push({ kind: 'deal-declined', dealId });
    return;
  }
  const from = state.players[deal.from]!;
  // Both sides must still have what they promised.
  checkSide(state, from, deal.give);
  checkSide(state, player, deal.get);
  hand(ctx, from, player, deal.give);
  hand(ctx, player, from, deal.get);
  events.push({ kind: 'deal-done', deal });
  // A bailout can pay a held player's debts on the spot.
  for (const p of [from, player]) if (p.inHolding) settleDebts(ctx, p);
}

/** Turns down an offer and sends back new terms to whoever made it, in one move. */
export function counterDeal(ctx: Ctx, player: PlayerState, dealId: string, give: DealSide, get: DealSide) {
  const { state } = ctx;
  const deal = state.deals.find((d) => d.id === dealId);
  if (!deal || deal.to !== player.id) throw new GameError('That deal isn’t yours to answer');
  const from = state.players[deal.from]!;
  // Check the new terms before the old offer goes, so a bad counter leaves it standing.
  proposeDeal({ state: structuredClone(state), events: [] }, player, structuredClone(from), give, get, true);
  state.deals = state.deals.filter((d) => d.id !== dealId);
  ctx.events.push({ kind: 'deal-declined', dealId });
  proposeDeal(ctx, player, from, give, get, true);
}

export function cancelDeal(ctx: Ctx, player: PlayerState, dealId: string) {
  const deal = ctx.state.deals.find((d) => d.id === dealId);
  if (!deal || deal.from !== player.id) throw new GameError('That deal isn’t yours to cancel');
  ctx.state.deals = ctx.state.deals.filter((d) => d.id !== dealId);
  ctx.events.push({ kind: 'deal-declined', dealId });
}
