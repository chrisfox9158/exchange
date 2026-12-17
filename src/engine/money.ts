// Moving money between players, companies and the bank, and what happens when a player comes up short.

import type { Ticker } from './companies';
import { payShareholders, type Ctx } from './market';
import type { PlayerState } from './state';

/** Pays what the player can; anything short becomes a debt and sends them to the holding square. */
export function pay(ctx: Ctx, payer: PlayerState, creditor: string | null, amount: number) {
  const paid = Math.min(payer.cash, amount);
  payer.cash -= paid;
  if (creditor) ctx.state.players[creditor]!.cash += paid;
  owe(ctx, payer, creditor, amount - paid);
}

/** Pays a company, which passes the money straight out to its shareholders. */
export function payCompany(ctx: Ctx, payer: PlayerState, ticker: Ticker, amount: number) {
  const paid = Math.min(payer.cash, amount);
  payer.cash -= paid;
  payShareholders(ctx, ticker, paid);
  owe(ctx, payer, null, amount - paid);
}

export function owe(ctx: Ctx, payer: PlayerState, creditor: string | null, short: number) {
  if (short <= 0) return;
  payer.debts.push({ creditor, amount: short });
  payer.inHolding = true;
  ctx.events.push({ kind: 'sent-to-holding', player: payer.id, owed: short });
}
