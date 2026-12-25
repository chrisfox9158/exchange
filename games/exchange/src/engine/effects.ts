// Lasting card effects: some run one lap of the table, some until the next earnings season.

import type { Ticker } from './companies';
import { nextRandom } from './rng';
import type { Effects, GameState, LapEffect } from './state';

export function noEffects(): Effects {
  return { earningsMultiplier: 1, spotlight: null, scandal: null, captureMultiple: null, lap: [] };
}

/** Starts an effect that lasts until play comes back around to this seat. */
export function addLap(state: GameState, kind: LapEffect['kind'], ticker?: Ticker) {
  state.effects.lap.push({ kind, ticker, endsRound: state.round + 1, endsSeat: state.current });
}

export function lapActive(state: GameState, kind: LapEffect['kind']): LapEffect | undefined {
  return state.effects.lap.find((e) => e.kind === kind);
}

/** Drops lap effects whose lap is over. Call after the turn moves on. */
export function expireLaps(state: GameState) {
  state.effects.lap = state.effects.lap.filter(
    (e) => state.round < e.endsRound || (state.round === e.endsRound && state.current < e.endsSeat),
  );
}

/** Tax Holiday, Rush Hour and Scandal adjust what a toll costs. */
export function adjustToll(state: GameState, amount: number, ticker: Ticker | null): number {
  if (lapActive(state, 'tax-holiday')) return 0;
  let out = amount;
  if (lapActive(state, 'rush-hour')) out *= 2;
  if (ticker && state.effects.scandal === ticker) out /= 2;
  return Math.round(out);
}

/** Draws a seeded random index in [0, n). */
export function randomIndex(state: GameState, n: number): number {
  const r = nextRandom(state.seed);
  state.seed = r.seed;
  return Math.floor(r.value * n);
}

export function shuffle<T>(state: GameState, items: T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = randomIndex(state, i + 1);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}
