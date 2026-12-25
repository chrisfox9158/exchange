// The holding square: paying debts down, the once-a-round margin call, the fire sale,
// bankruptcy, and the end of the game.

import { COMPANIES, type Ticker } from './companies';
import { knockoutMilestones } from './milestones';
import { moveSentiment, passEnded, refreshCeo, sharePrice, type Ctx } from './market';
import type { PlayerState } from './state';

/** Puts a player's cash toward their debts, oldest first. Frees them once nothing is owed. */
export function settleDebts(ctx: Ctx, player: PlayerState) {
  const { state, events } = ctx;
  while (player.debts.length > 0 && player.cash > 0) {
    const debt = player.debts[0]!;
    const paid = Math.min(debt.amount, player.cash);
    player.cash -= paid;
    debt.amount -= paid;
    if (debt.creditor) state.players[debt.creditor]!.cash += paid;
    if (debt.amount === 0) player.debts.shift();
  }
  if (player.inHolding && player.debts.length === 0) {
    player.inHolding = false;
    events.push({ kind: 'released', player: player.id });
  }
}

export function totalDebt(player: PlayerState): number {
  return player.debts.reduce((a, d) => a + d.amount, 0);
}

/** Sells shares to the bank at market price. Each share sold pushes the price down. */
export function forceSell(ctx: Ctx, player: PlayerState, ticker: Ticker, count: number): number {
  const c = ctx.state.companies[ticker];
  const price = sharePrice(ctx.state, ticker);
  player.cash += price * count;
  c.holdings[player.id]! -= count;
  c.pool += count;
  moveSentiment(ctx.state, ticker, -count);
  refreshCeo(ctx, ticker);
  return price * count;
}

/**
 * The margin call, once per round on a held player's turn: the bank sells from their
 * highest-value holding, only as much as the debt needs. Returns true if they're now free.
 */
export function marginCall(ctx: Ctx, player: PlayerState): boolean {
  const { state, events } = ctx;
  settleDebts(ctx, player);
  if (!player.inHolding) return true;
  // The bank sells from the biggest holding first. With `marginCallAll` it keeps going through
  // the others until the debt is covered; otherwise it stops after one company a round.
  const all = state.config.marginCallAll ?? false;
  let any = false;
  for (;;) {
    let best: Ticker | null = null;
    let bestValue = 0;
    for (const { ticker } of COMPANIES) {
      const c = state.companies[ticker];
      if (c.status !== 'active') continue;
      const value = (c.holdings[player.id] ?? 0) * sharePrice(state, ticker);
      if (value > bestValue) {
        best = ticker;
        bestValue = value;
      }
    }
    if (!best) return any ? !player.inHolding : false;
    any = true;
    const owed = totalDebt(player) - player.cash;
    const c = state.companies[best];
    let sold = 0;
    let raised = 0;
    while (raised < owed && (c.holdings[player.id] ?? 0) > 0) {
      raised += forceSell(ctx, player, best, 1);
      sold += 1;
    }
    events.push({ kind: 'margin-call', player: player.id, ticker: best, shares: sold, raised });
    settleDebts(ctx, player);
    if (!player.inHolding || !all) return !player.inHolding;
  }
}

export function holdsShares(ctx: Ctx, player: PlayerState): boolean {
  return Object.values(ctx.state.companies).some((c) => c.status === 'active' && (c.holdings[player.id] ?? 0) > 0);
}

export function privateLots(ctx: Ctx, player: PlayerState): string[] {
  return Object.entries(ctx.state.lots)
    .filter(([, l]) => l.owner === player.id)
    .map(([id]) => id);
}

/** Out of the game: what cash is left goes to creditors, and the player's stakes go back to the bank. */
export function bankrupt(ctx: Ctx, player: PlayerState) {
  const { state, events } = ctx;
  const wasEnded = passEnded(state);
  settleDebts(ctx, player);
  player.out = true;
  player.inHolding = false;
  player.debts = [];
  player.cash = 0;
  for (const c of Object.values(state.companies)) {
    const n = c.holdings[player.id] ?? 0;
    if (n > 0) {
      c.pool += n;
      c.holdings[player.id] = 0;
      refreshCeo(ctx, c.ticker);
    }
  }
  for (const l of Object.values(state.lots)) if (l.owner === player.id) l.owner = null;
  state.rights = state.rights.filter((r) => r.holder !== player.id && r.from !== player.id);
  state.deals = state.deals.filter((d) => d.from !== player.id && d.to !== player.id);
  events.push({ kind: 'bankrupt', player: player.id });
  knockoutMilestones(ctx, wasEnded);

  const left = Object.values(state.players).filter((p) => !p.out);
  if (left.length === 1) {
    state.phase = { kind: 'game-over', winner: left[0]!.id };
    events.push({ kind: 'game-over', winner: left[0]!.id });
  }
}
