// What a decision would set off, worked out on a copy of the game before anyone commits.
// Used to warn players when accepting a purchase would force a merger.

import type { Ticker } from './companies';
import { apply } from './game';
import { playerHeldShares, sharePrice } from './market';
import type { Action, GameState } from './state';

export interface MergerHolder {
  player: string;
  shares: number;
  /** Share of all player-held stock in the merged company, 0–1. */
  pct: number;
  /** What they held in the acquirer before, for "was → now". */
  before: number;
}

export interface MergerPreview {
  /** The company that would absorb the others (and become a conglomerate). */
  acquirer: Ticker;
  /** The companies it would swallow, in order. */
  targets: Ticker[];
  /** Who runs the merged company straight after. */
  ceo: string | null;
  /** The acquirer's CEO before the merger. */
  ceoBefore: string | null;
  /** The swallowed companies' CEOs before the merger. */
  targetCeos: Partial<Record<Ticker, string | null>>;
  /** Every player's stake in the merged company, biggest first. */
  holders: MergerHolder[];
  /** Someone other than the CEO with more than half the player-held shares: they could vote themselves CEO. */
  majority: string | null;
  /** The biggest holder, if it isn't the CEO. */
  largest: string | null;
  /** The merged company's value and share price straight after. */
  value: number;
  price: number;
}

/** Plays the actions on a copy of the game and reports any merger they set off; null if none (or if they'd be refused). */
export function previewMerger(state: GameState, actions: Action[]): MergerPreview | null {
  // Cash doesn't change who ends up owning what, and the TV's copy hides everyone's cash: give
  // the deciders deep pockets so the preview isn't refused for want of money.
  let s = structuredClone(state);
  for (const a of actions) {
    const p = 'player' in a ? s.players[a.player] : undefined;
    if (p) p.cash = Math.max(p.cash || 0, 1e9);
  }
  const targets: Ticker[] = [];
  let acquirer: Ticker | null = null;
  try {
    for (const a of actions) {
      const r = apply(s, a);
      s = r.state;
      for (const e of r.events) {
        if (e.kind !== 'takeover') continue;
        acquirer = e.acquirer;
        targets.push(e.target);
      }
    }
  } catch {
    return null;
  }
  if (!acquirer) return null;
  const c = s.companies[acquirer];
  const held = Math.max(1, playerHeldShares(c));
  const holders = Object.entries(c.holdings)
    .filter(([pid, n]) => n > 0 && !s.players[pid]!.out)
    .map(([player, shares]) => ({ player, shares, pct: shares / held, before: state.companies[acquirer!].holdings[player] ?? 0 }))
    .sort((a, b) => b.shares - a.shares);
  const top = holders[0];
  const majority = holders.find((h) => h.player !== c.ceo && h.shares * 2 > held)?.player ?? null;
  const largest = top && top.player !== c.ceo ? top.player : null;
  const price = sharePrice(s, acquirer);
  return {
    acquirer,
    targets,
    ceo: c.ceo,
    ceoBefore: state.companies[acquirer].ceo,
    targetCeos: Object.fromEntries(targets.map((t) => [t, state.companies[t].ceo])),
    holders,
    majority,
    largest,
    value: price * c.totalShares,
    price,
  };
}

/**
 * The merger, if any, that saying yes to the decision now on the table would set off. A CEO's
 * buyout offer isn't known until it's made, so that one is previewed by the phone instead.
 */
export function pendingMerger(state: GameState): MergerPreview | null {
  const ph = state.phase;
  switch (ph.kind) {
    case 'company-offer':
      return ph.move === 'buyout' ? null : previewMerger(state, [{ type: 'companyDecision', player: ph.ceo, accept: true }]);
    case 'buyout-offer':
      return previewMerger(state, [{ type: 'respondBuyout', player: ph.owner, accept: true }]);
    case 'buyout-force':
      return previewMerger(state, [{ type: 'forceBuyout', player: ph.ceo, pay: true }]);
    case 'join-offer':
      return previewMerger(state, [{ type: 'respondJoin', player: ph.owner, join: true }]);
    default:
      return null;
  }
}
