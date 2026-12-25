// Chance for anything that carries its own seed.
import { nextRandom } from '@shared/rng';

export interface Dice {
  seed: number;
}
export function roll(d: Dice): number {
  const r = nextRandom(d.seed);
  d.seed = r.seed;
  return r.value;
}
export const pick = <T>(d: Dice, from: readonly T[]): T => from[Math.floor(roll(d) * from.length)]!;
/** Roughly a bell curve, about -3 to 3 with a spread of 1. */
export const bell = (d: Dice) => (roll(d) + roll(d) + roll(d) - 1.5) / 0.5;
