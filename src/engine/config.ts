// Every tunable number in one place. These are placeholders until the balance bots tune them.

import type { PriceTier } from './board';
import type { Tier } from './companies';

export interface Config {
  startingCash: number;
  /** Paid each time a token lands on or passes through the Exchange center tile. */
  exchangeIncome: number;
  /** List price of a lot by its price tier (1 next to the HQ, 3 at the front line). */
  lotPrice: Record<PriceTier, number>;
  /** Edge districts are pricier, matching their busier streets. */
  edgeDistrictMultiplier: number;
  /** A private lot's toll as a fraction of its list price. */
  tollRate: number;
  /** Smallest raise allowed in an auction. */
  minBidIncrement: number;
}

export const DEFAULT_CONFIG: Config = {
  startingCash: 1500,
  exchangeIncome: 200,
  lotPrice: { 1: 100, 2: 140, 3: 180 },
  edgeDistrictMultiplier: 1.2,
  tollRate: 0.12,
  minBidIncrement: 10,
};

export function lotListPrice(config: Config, tier: PriceTier, districtTier: Tier): number {
  const base = config.lotPrice[tier];
  return Math.round(districtTier === 'edge' ? base * config.edgeDistrictMultiplier : base);
}
