// The prediction engine: who should win, from the numbers alone. No luck, and no race is run.
// The race itself (race.ts) starts from the same numbers and adds the luck of the day and of the trip,
// so the favorite here wins about 38% of the time.
//
// The weights are lengths at the wire, fitted to 1,600 simulated races on every kind of ground. Fit
// them again after any change to race.ts that moves results; the test in predict.test.ts fails when
// they drift.
import { crowdHurts, DRY, onGround, sprayHurts, type Ground } from './conditions';
import type { Gift, Horse, Quirk, Style } from './horse';
import { turnsOf, type Layout } from './track';

export interface Forecast {
  /** Expected lengths better than an average horse, before luck. */
  lengths: number;
  /** Chance of winning, 0 to 1. A field adds up to 1. */
  chance: number;
  /** What the track board shows: "5-2" pays five for every two. */
  odds: string;
}

/** What a style is worth at a sprint, and how much that changes by a mile and a half. */
const SHAPE: Record<Style, [number, number]> = { front: [0, 0], stalker: [-0.09, 0.32], midpack: [0.16, -0.16], closer: [0.06, 0.16] };
/** How far back a style sits, so how much mud and traffic it meets. */
const BACK: Record<Style, number> = { front: 0, stalker: 0.45, midpack: 0.8, closer: 1 };
const HABIT: Partial<Record<Quirk, number>> = { quick: 0.75, slow: -0.98, railshy: -1.39, corners: 0.7, settles: 0.62, idles: -0.13 };
/** What a jockey's specialty is worth beyond their skill. */
const RIDER: Record<Gift, number> = { gate: 0.65, finish: 0.42, mud: 0.3, gaps: 0.27, hands: 0.3 };
/** How sharply a length turns into a better chance. */
const SHARP = 0.43;

/** Every runner's forecast, in gate order. */
export function predict(field: Horse[], layout: Layout, on: Ground = DRY): Forecast[] {
  const metres = layout.distance, turns = turnsOf(layout);
  const long = Math.min(1, Math.max(0, (metres / 1609.344 - 0.75) / 0.75)); // 0 for a sprint, 1 for a mile and a half
  const lengths = field.map((h, gate) => {
    const a = onGround(h, on);
    const [sprint, extra] = SHAPE[h.style];
    const abilities = (a.speed - 75) * (0.32 - 0.03 * long) + (a.accel - 75) * 0.214 + (a.stamina - 75) * (0.039 + 0.461 * long) + (a.agility - 75) * (0.045 + 0.077 * turns) + (a.grit - 75) * 0.192 + (h.jockey - 75) * 0.163 + (h.gift ? RIDER[h.gift] : 0);
    const trip = sprint + extra * long - BACK[h.style] * sprayHurts(h, on) * 1.07 - (h.style === 'front' ? 0.4 : 1) * crowdHurts(h) * 0.07 - gate * 0.323;
    return abilities + trip + h.quirks.reduce((sum, q) => sum + (HABIT[q] ?? 0), 0);
  });
  const weights = lengths.map((l) => Math.exp(l * SHARP));
  const all = weights.reduce((a, b) => a + b, 0);
  return lengths.map((l, i) => ({ lengths: l, chance: weights[i]! / all, odds: odds(weights[i]! / all) }));
}

/** The prices a track board can show, shortest first. */
const BOARD: [number, string][] = [
  [0.2, '1-5'], [0.4, '2-5'], [0.5, '1-2'], [0.6, '3-5'], [0.8, '4-5'], [1, '1-1'], [1.2, '6-5'], [1.4, '7-5'], [1.5, '3-2'], [1.6, '8-5'], [1.8, '9-5'],
  [2, '2-1'], [2.5, '5-2'], [3, '3-1'], [3.5, '7-2'], [4, '4-1'], [4.5, '9-2'], [5, '5-1'], [6, '6-1'], [7, '7-1'], [8, '8-1'], [9, '9-1'],
  [10, '10-1'], [12, '12-1'], [15, '15-1'], [20, '20-1'], [25, '25-1'], [30, '30-1'], [40, '40-1'], [50, '50-1'], [75, '75-1'], [99, '99-1'],
];

export function odds(chance: number): string {
  const fair = 1 / Math.max(chance, 0.001) - 1;
  return BOARD.reduce((best, b) => (Math.abs(Math.log(b[0] / fair)) < Math.abs(Math.log(best[0] / fair)) ? b : best))[1];
}
