// The moments when the game's rules shift under the players' feet. Each is announced once, as it
// happens, so nobody is surprised by a toll that doubled or a pass that went away.

import { eraOf } from './cards';
import { exchangeIncomeFor, freeMoneyLeft, passEnded, tollInflation, type Ctx } from './market';
import type { GameState } from './state';

export type Milestone =
  | { key: 'stipend-taper'; until: number }
  | { key: 'free-money-fading'; until: number }
  | { key: 'free-money-gone' }
  | { key: 'inflation-starts'; perRound: number }
  | { key: 'inflation-step'; multiple: number }
  | { key: 'bust-era' }
  | { key: 'pass-ends'; left: number; share: number }
  | { key: 'breaks-shrink'; left: number; holder: number; ceo: number; both: number }
  | { key: 'closing-bell-near'; roundsLeft: number; last: number }
  | { key: 'final-round'; last: number };

/** Called as a new round begins: compares the round that ended with the one starting. */
export function roundMilestones(ctx: Ctx, before: GameState) {
  const { state, events } = ctx;
  const cfg = state.config;
  const at = state.round;
  const push = (m: Milestone) => events.push({ kind: 'milestone', round: at, ...m });

  // The Exchange's early bonus starts tapering down to its normal payment.
  const [a, b] = cfg.exchangeTaper;
  if (cfg.exchangeIncomeEarly !== undefined && at === Math.max(2, a + 1) && exchangeIncomeFor(state) < exchangeIncomeFor(before)) push({ key: 'stipend-taper', until: b });

  // The free money (Exchange payment, landing rewards) fades out, then stops.
  const was = freeMoneyLeft(before);
  const now = freeMoneyLeft(state);
  const fade = cfg.freeMoneyFade;
  if (fade && was >= 1 && now < 1) push({ key: 'free-money-fading', until: fade[1] });
  if (fade && was > 0 && now <= 0) push({ key: 'free-money-gone' });

  // Inflation: once when it starts, then each time tolls pass another whole multiple.
  const infBefore = tollInflation(before);
  const infNow = tollInflation(state);
  if (cfg.inflation && infBefore <= 1 && infNow > 1) push({ key: 'inflation-starts', perRound: cfg.inflation.perRound });
  else if (Math.floor(infNow) > Math.floor(infBefore)) push({ key: 'inflation-step', multiple: Math.floor(infNow) });

  // The decks turn: windfalls out, bust cards in.
  if (eraOf(before) !== 'bust' && eraOf(state) === 'bust') push({ key: 'bust-era' });

  // The closing bell.
  const last = cfg.ending?.maxRounds;
  if (last) {
    if (at === last - 9) push({ key: 'closing-bell-near', roundsLeft: 10, last });
    if (at === last) push({ key: 'final-round', last });
  }
}

/** Called after someone is knocked out: big shareholders may have just lost their free pass. */
export function knockoutMilestones(ctx: Ctx, wasEnded: boolean) {
  const { state, events } = ctx;
  if (wasEnded || !passEnded(state)) return;
  const left = state.turnOrder.filter((id) => !state.players[id]!.out).length;
  const late = state.config.tollBreaksLate;
  if (state.config.tollBreaks) {
    if (late) events.push({ kind: 'milestone', round: state.round, key: 'breaks-shrink', left, ...late });
    return;
  }
  {
    events.push({ kind: 'milestone', round: state.round, key: 'pass-ends', left, share: state.config.bigHolderDiscount ?? 0 });
  }
}
