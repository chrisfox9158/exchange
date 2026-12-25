import { DEFAULT_CONFIG, FIXED_VARIETY, type Config } from '../src/engine/config';

/**
 * The rules tests run on the base rules: no setup variety, no market drift, earnings every
 * round, CEOs paying for expansion in full, no landing rewards. Newer rules get their own tests.
 */
export const FIXED: Config = {
  ...DEFAULT_CONFIG,
  variety: FIXED_VARIETY,
  earningsEvery: 1,
  ceoFundingShare: 1,
  tollPerExtraLot: 2.5,
  earningsPerLot: { startup: 4, corporation: 7, conglomerate: 11 },
  landing: { ownLotRent: 0, siteVisit: 0, tradingDesk: 0 },
  freeMoneyFade: [999, 1000],
  earningsMultiple: 0,
  build: { ...DEFAULT_CONFIG.build, valueFactor: 2, costFraction: 0.5 },
  marginCallAll: false,
  immunityEndsAt: 0,
  tollBreaks: undefined,
  stageLots: undefined,
  inflation: undefined,
};
