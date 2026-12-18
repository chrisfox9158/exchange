// What landing on a square would cost right now, for the board's red toll numbers and the
// phone's move choices. Mirrors the engine's rules; the engine stays the one that charges.

import { getSquare } from '../engine/board';
import { BOARD } from '../engine/boardInstance';
import type { Ticker } from '../engine/companies';
import { adjustToll } from '../engine/effects';
import { hqController } from '../engine/expansion';
import { companyToll, hqToll, isImmune, lotToll, tollShare } from '../engine/market';
import type { GameState } from '../engine/state';

export interface TollInfo {
  amount: number;
  /** A player id, or the company whose shareholders split it. */
  to: { player: string } | { ticker: Ticker };
}

/** The toll anyone (an outsider) pays on this square, or null if it's free. */
export function squareToll(state: GameState, id: string): TollInfo | null {
  const sq = getSquare(BOARD, id);
  if (sq.kind === 'lot') {
    const l = state.lots[id]!;
    if (l.company) return { amount: adjustToll(state, companyToll(state, l.company, id), l.company), to: { ticker: l.company } };
    if (l.owner) return { amount: adjustToll(state, lotToll(state, id), null), to: { player: l.owner } };
    return null;
  }
  if (sq.kind === 'hq') {
    const t = hqController(state, sq.company);
    if (!t) return null;
    return { amount: adjustToll(state, hqToll(state, t), t), to: { ticker: t } };
  }
  return null;
}

/** The toll this player would pay here: nothing on their own land or where they hold enough stock. */
export function tollFor(state: GameState, id: string, player: string): TollInfo | null {
  const t = squareToll(state, id);
  if (!t) return null;
  if ('player' in t.to) return t.to.player === player ? null : t;
  const c = state.companies[t.to.ticker];
  const sq = getSquare(BOARD, id);
  if (sq.kind === 'hq' && (c.holdings[player] ?? 0) > 0) return null; // shareholders get the HQ discount instead
  if (sq.kind === 'lot' && isImmune(state, c, player)) return null;
  // Past the free pass, a big shareholder pays half on their company's land.
  if (sq.kind === 'lot') {
    const share = tollShare(state, c, player);
    if (share < 1) return { ...t, amount: Math.round(t.amount * share) };
  }
  return t;
}
