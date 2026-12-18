// Every tunable number in one place. These are placeholders until the balance bots tune them.

import type { PriceTier } from './board';
import type { Tier } from './companies';

export type Stage = 'startup' | 'corporation' | 'conglomerate';

export interface Config {
  startingCash: number;
  /** Paid each time a token lands on or passes through the Exchange center tile, once the game is under way. */
  exchangeIncome: number;
  /** The bigger stipend paid in the opening rounds, tapering to exchangeIncome. */
  exchangeIncomeEarly: number;
  /** Full early stipend through the first round here; down to the regular amount by the second. */
  exchangeTaper: [number, number];
  /** List price of a lot by its price tier (1 next to the HQ, 3 at the front line). */
  lotPrice: Record<PriceTier, number>;
  /** Edge districts are pricier, matching their busier streets. */
  edgeDistrictMultiplier: number;
  /** A private lot's toll as a fraction of its list price. */
  tollRate: number;
  /** Smallest raise allowed in an auction. */
  minBidIncrement: number;
  /** An auction's first bid must be at least this fraction of what's on offer (list price, or the shares' market value). */
  openingBidFraction: number;

  // --- Companies -----------------------------------------------------------
  /** Owned district lots it takes to trigger an IPO. */
  ipoTriggerLots: number;
  /** Shares issued at IPO. */
  ipoShares: number;
  /** The locked, non-voting public float, as a fraction of all shares. */
  floatFraction: number;
  /** Shares each founder gets per district lot converted at IPO. */
  founderSharesPerLot: number;
  /** Founders together never get more than this fraction at IPO. */
  founderCap: number;
  /** IPO shares auctioned to the table, in blocks of this size. */
  ipoBlockSize: number;
  ipoBlocks: number;
  /** A company's starting value, before any lots. */
  baseValuation: Record<Tier, number>;
  /** How far one share bought (or sold) moves the price, as a fraction. */
  priceImpactPerShare: number;
  /** Shareholders with at least this stake skip their company's tolls. */
  immunityStake: number;
  /** Company tolls by stage, as a multiple of the lot's private toll. */
  stageTollMultiplier: Record<Stage, number>;
  /** Every lot a company owns beyond its first three adds this much to all its tolls. The bigger it is, the more it hurts. */
  tollPerExtraLot: number;
  /** Earnings paid each round per company lot, by stage. */
  earningsPerLot: Record<Stage, number>;
  /** Discount for shareholders buying on their company's HQ. */
  hqDiscount: number;
  /** Taking a rival company's lot costs this multiple of its list price. */
  captureMultiple: number;
  /** A holdout who turns down the CEO's offer can't refuse this multiple of list price. */
  buyoutMultiple: number;
  /**
   * Share of an expansion's cost the CEO pays. The rest is raised by issuing new shares to the
   * bank, which sells them on the Exchange. 1 means the CEO pays it all.
   */
  ceoFundingShare: number;

  /** How much each game varies. Zeroes make every game the same (the tests use that). */
  variety: {
    /** Lot prices vary up to this fraction either way. */
    lotPrice: number;
    /** Company starting values vary up to this fraction either way. */
    valuation: number;
    /** District lots it takes to trigger each company's IPO, from low to high. */
    ipoTrigger: [number, number];
    /** Typical share-price move each turn, and at earnings season (as a log-return). */
    turnDrift: number;
    roundDrift: number;
    /** Each move pulls sentiment this fraction of the way back toward 1. */
    meanReversion: number;
  };
}

// Tuned with bot-vs-bot runs (src/bots/sweep.ts): 5 bots finish every game, median ~41 rounds;
// median toll ~$110 in the first ten rounds, ~$360 after round twenty.
export const DEFAULT_CONFIG: Config = {
  startingCash: 1500,
  exchangeIncome: 50,
  exchangeIncomeEarly: 100,
  exchangeTaper: [4, 10],
  lotPrice: { 1: 100, 2: 140, 3: 180 },
  edgeDistrictMultiplier: 1.2,
  tollRate: 0.2,
  minBidIncrement: 10,
  openingBidFraction: 0.5,

  ipoTriggerLots: 3,
  ipoShares: 100,
  floatFraction: 0.3,
  founderSharesPerLot: 10,
  founderCap: 0.4,
  ipoBlockSize: 10,
  ipoBlocks: 2,
  baseValuation: { corner: 1500, edge: 1800 },
  priceImpactPerShare: 0.005,
  immunityStake: 0.2,
  stageTollMultiplier: { startup: 3, corporation: 7, conglomerate: 12 },
  tollPerExtraLot: 2.5,
  earningsPerLot: { startup: 4, corporation: 7, conglomerate: 11 },
  hqDiscount: 0.2,
  captureMultiple: 3,
  buyoutMultiple: 3,
  ceoFundingShare: 1,
  variety: { lotPrice: 0.1, valuation: 0.15, ipoTrigger: [2, 4], turnDrift: 0.015, roundDrift: 0.035, meanReversion: 0.04 },
};

/** Every game identical: what the rules tests and balance sweeps use. */
export const FIXED_VARIETY: Config['variety'] = { lotPrice: 0, valuation: 0, ipoTrigger: [3, 3], turnDrift: 0, roundDrift: 0, meanReversion: 0 };

export function lotListPrice(config: Config, tier: PriceTier, districtTier: Tier): number {
  const base = config.lotPrice[tier];
  return Math.round(districtTier === 'edge' ? base * config.edgeDistrictMultiplier : base);
}
