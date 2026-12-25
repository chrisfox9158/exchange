// Shareholder votes: one vote per share; a majority of player-held shares makes a challenger CEO.

import type { Ticker } from './companies';
import { playerHeldShares, rollOff, type Ctx } from './market';
import type { Phase } from './state';

export function startVote(ctx: Ctx, ticker: Ticker, challenger: string, caller: string, resume: 'roll' | 'end-turn') {
  const { state, events } = ctx;
  const c = state.companies[ticker];
  events.push({ kind: 'vote-called', ticker, challenger, caller });
  // Just the two of them, level: nobody else to decide it, so straight to the dice.
  const holders = Object.entries(c.holdings).filter(([pid, n]) => n > 0 && !state.players[pid]!.out);
  if (c.ceo && holders.length === 2 && holders.every(([pid]) => pid === challenger || pid === c.ceo) && (c.holdings[challenger] ?? 0) === (c.holdings[c.ceo] ?? 0)) {
    const winner = rollOff(ctx, ticker, [c.ceo, challenger], 'challenge');
    if (winner !== c.ceo) {
      c.ceo = winner;
      events.push({ kind: 'ceo', ticker, player: winner, reason: 'vote' });
    }
    state.phase = { kind: resume };
    return;
  }
  state.phase = { kind: 'vote', ticker, challenger, caller, votes: {}, resume };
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
  // An exactly even vote between challenger and CEO goes to the dice.
  const even = c.ceo !== null && c.ceo !== phase.challenger && support * 2 === held;
  const won = even ? rollOff(ctx, phase.ticker, [c.ceo!, phase.challenger], 'vote') === phase.challenger : support >= needed;
  events.push({ kind: 'vote-result', ticker: phase.ticker, challenger: phase.challenger, won, support, needed });
  if (won) {
    c.ceo = phase.challenger;
    events.push({ kind: 'ceo', ticker: phase.ticker, player: phase.challenger, reason: 'vote' });
  }
  state.phase = { kind: phase.resume };
}
