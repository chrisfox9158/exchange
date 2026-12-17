// Shareholder votes: one vote per share; a majority of player-held shares makes a challenger CEO.

import type { Ticker } from './companies';
import { playerHeldShares, type Ctx } from './market';
import type { Phase } from './state';

export function startVote(ctx: Ctx, ticker: Ticker, challenger: string, caller: string, resume: 'roll' | 'end-turn') {
  ctx.state.phase = { kind: 'vote', ticker, challenger, caller, votes: {}, resume };
  ctx.events.push({ kind: 'vote-called', ticker, challenger, caller });
  autoCloseVote(ctx);
}

/** Closes the vote once every shareholder but the challenger (who backs themselves) has voted. */
export function autoCloseVote(ctx: Ctx) {
  const phase = ctx.state.phase;
  if (phase.kind !== 'vote') return;
  const c = ctx.state.companies[phase.ticker];
  const voters = Object.entries(c.holdings).filter(([pid, n]) => n > 0 && !ctx.state.players[pid]!.out);
  if (voters.every(([pid]) => pid === phase.challenger || pid in phase.votes)) resolveVote(ctx, phase);
}

export function resolveVote(ctx: Ctx, phase: Extract<Phase, { kind: 'vote' }>) {
  const { state, events } = ctx;
  const c = state.companies[phase.ticker];
  const held = playerHeldShares(c);
  const needed = Math.floor(held / 2) + 1;
  let support = 0;
  for (const [pid, n] of Object.entries(c.holdings)) {
    // The challenger backs themselves; anyone who didn't vote backs the sitting CEO.
    const yes = pid === phase.challenger ? true : phase.votes[pid] === true;
    if (yes) support += n;
  }
  const won = support >= needed;
  events.push({ kind: 'vote-result', ticker: phase.ticker, challenger: phase.challenger, won, support, needed });
  if (won) {
    c.ceo = phase.challenger;
    events.push({ kind: 'ceo', ticker: phase.ticker, player: phase.challenger, reason: 'vote' });
  }
  state.phase = { kind: phase.resume };
}
