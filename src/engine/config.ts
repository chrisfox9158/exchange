// Every tunable number in one place. These are placeholders until the balance bots tune them.

import type { PriceTier } from './board';
import type { Tier } from './companies';

export type Stage = 'startup' | 'corporation' | 'conglomerate';

/**
 * How a game ends, picked at the table: `last` is the last player standing; `target` is the
 * first player worth `target`; `showdown` ends when two are left, and the richer one wins.
 */
export type EndingMode = 'last' | 'target' | 'showdown';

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
  /** Lots a company needs to be called a Corporation, and a Conglomerate (a merger also makes one). */
  stageLots?: { corporation: number; conglomerate: number };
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

  /** `maxRounds`: the closing bell; after that round the richest player still in wins. */
  ending: { mode: EndingMode; target: number; maxRounds?: number };
  /** Build-ups on whole streets of company land. */
  build: {
    /** Each level costs this fraction of the lot's list price… */
    costFraction: number;
    /** …times this, by level (offices 1–4, then the Tower), so maxing out a street takes real money. */
    costByLevel?: number[];
    /** Toll multiple by level: bare, 1–4 offices, Tower. */
    tollMultiplier: number[];
    /** The bank's fixed supply. */
    offices: number;
    towers: number;
    /** Earnings multiple by level: built-up land earns more each season, not only in tolls. */
    earningsMultiplier: number[];
    /** A building adds this multiple of its cost to the company's value. */
    valueFactor: number;
  };
  /**
   * How a company is valued: what it owns (land and buildings, at cost) plus this many rounds of
   * what it's expected to earn (earnings plus the tolls it should collect). 0 leaves earnings out.
   */
  earningsMultiple: number;
  /** How often one player lands on a given lot in a round, on average (measured from bot games). */
  landingRate: number;
  /**
   * How much less insiders pay on their own company's land: a 20% holder, the CEO, and someone who
   * is both. Nobody rides free. When set, it replaces the older free pass (immunityEndsAt and
   * bigHolderDiscount), which old saves still use.
   */
  tollBreaks?: { holder: number; ceo: number; both: number };
  /** CEO votes a player may call on their turn. */
  votesPerTurn?: number;
  /** Deals each player may propose per turn. */
  dealsPerTurn?: number;
  /** The smaller breaks once only `immunityEndsAt` players are left, so the endgame squeezes. */
  tollBreaksLate?: { holder: number; ceo: number; both: number };
  /** Toll immunity for big shareholders ends once this many players (or fewer) are left. */
  immunityEndsAt?: number;
  /** After the free pass ends, a big shareholder pays this share of their company's tolls. */
  bigHolderDiscount?: number;
  /** An HQ's toll is at least this share of the company's value. */
  hqValueRate?: number;
  /** A margin call sells across every holding at once instead of one company a round. */
  marginCallAll?: boolean;
  /** Tolls rise by `perRound` (0.05 = 5% of the base) every round after round `from`. */
  inflation?: { from: number; perRound: number };
  /** The free money (Exchange stipend, landing rewards) runs full until the first round and is gone by the second. */
  freeMoneyFade: [number, number];
  /** Earnings season comes every this many rounds, paying for all of them at once. */
  earningsEvery: number;
  /** Rewards for landing where you'd otherwise do nothing. */
  landing: {
    /** On your own private lot: this fraction of its toll, from the bank. */
    ownLotRent: number;
    /** On your company's land when you hold enough to ride free: this multiple of the lot's private toll. */
    siteVisit: number;
    /** On an Exchange arm square (not the center): a flat amount. */
    tradingDesk: number;
  };
  /** Betting against a company on the Exchange. */
  shorts: {
    /** Most shares one player can bet against one company. */
    maxShares: number;
    /** Cash you must hold, as a fraction of the position's value, to open one. */
    collateral: number;
  };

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

// Tuned with bot-vs-bot runs (src/bots/pacing.ts, 5 bots, Dec 2026): with quarterly earnings at
// these rates, a $4m target ends around round 28, $5m around 37, a showdown around 39, and last
// standing around 48. Earnings are ~25% of all income, tolls ~65%.
export const DEFAULT_CONFIG: Config = {
  startingCash: 1500,
  exchangeIncome: 50,
  exchangeIncomeEarly: 100,
  // The calendar: 3 rounds make a quarter, 4 quarters a year. Year one, the Exchange's start-up
  // bonus winds down to its normal payment by round 13; year two, inflation starts and the free
  // money fades out, gone by the end of the year.
  exchangeTaper: [1, 13],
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
  stageLots: { corporation: 5, conglomerate: 10 },
  tollPerExtraLot: 0.1,
  earningsPerLot: { startup: 20, corporation: 26, conglomerate: 34 },
  hqDiscount: 0.2,
  captureMultiple: 3,
  buyoutMultiple: 3,
  ceoFundingShare: 0.5,
  ending: { mode: 'last', target: 5000, maxRounds: 60 },
  build: { costFraction: 0.38, costByLevel: [1, 1.1, 1.25, 1.4, 1.8], tollMultiplier: [1, 3, 7, 15, 25, 40], earningsMultiplier: [1, 1.25, 1.5, 1.75, 2, 2.5], offices: 48, towers: 16, valueFactor: 1 },
  freeMoneyFade: [12, 24],
  marginCallAll: true,
  // Caps per turn, so nobody can spam the table.
  votesPerTurn: 3,
  dealsPerTurn: 3,
  tollBreaks: { holder: 0.75, ceo: 0.5, both: 0.9 },
  tollBreaksLate: { holder: 0.4, ceo: 0.2, both: 0.5 },
  immunityEndsAt: 3,
  bigHolderDiscount: 0.5,
  hqValueRate: 0.04,
  inflation: { from: 12, perRound: 0.15 },
  earningsMultiple: 8,
  landingRate: 0.012,
  earningsEvery: 3,
  landing: { ownLotRent: 0.5, siteVisit: 1, tradingDesk: 20 },
  shorts: { maxShares: 10, collateral: 0.5 },
  variety: { lotPrice: 0.1, valuation: 0.15, ipoTrigger: [2, 4], turnDrift: 0.015, roundDrift: 0.035, meanReversion: 0.04 },
};

/** Every game identical: what the rules tests and balance sweeps use. */
export const FIXED_VARIETY: Config['variety'] = { lotPrice: 0, valuation: 0, ipoTrigger: [3, 3], turnDrift: 0, roundDrift: 0, meanReversion: 0 };

export function lotListPrice(config: Config, tier: PriceTier, districtTier: Tier): number {
  const base = config.lotPrice[tier];
  return Math.round(districtTier === 'edge' ? base * config.edgeDistrictMultiplier : base);
}
