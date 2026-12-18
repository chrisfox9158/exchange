// What makes each game a little different, and the market a little alive. All of it runs on the
// game's seeded dice, so a saved game or a replay is still exact.
//
// Setup: every lot's price, every company's starting value and the number of district lots it
// takes to IPO vary a little. Play: share prices drift a little every turn and a bit more at
// earnings season, always pulled back toward fair value, so no one is ruined by bad luck.

import { COMPANIES, type Ticker } from './companies';
import { nextRandom } from './rng';
import { lotListPrice } from './config';
import { getSquare, type LotSquare } from './board';
import { BOARD } from './boardInstance';
import type { GameState } from './state';

export function randomFloat(state: GameState): number {
  const r = nextRandom(state.seed);
  state.seed = r.seed;
  return r.value;
}

/** A bell-curve draw, clipped so the tails can't run away. */
function gaussian(state: GameState, clip = 2.2): number {
  const u = Math.max(1e-9, randomFloat(state));
  const v = randomFloat(state);
  const z = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  return Math.max(-clip, Math.min(clip, z));
}

const between = (state: GameState, lo: number, hi: number) => lo + (hi - lo) * randomFloat(state);
const roundTo = (x: number, step: number) => Math.round(x / step) * step;

/** Deals out this game's prices, valuations and IPO triggers. */
export function setupVariety(state: GameState) {
  const v = state.config.variety;
  // A fixed game leaves the dice untouched, so seeded tests replay exactly.
  if (!v.lotPrice && !v.valuation && v.ipoTrigger[0] === v.ipoTrigger[1] && v.ipoTrigger[0] === state.config.ipoTriggerLots) return;
  for (const [id, lot] of Object.entries(state.lots)) {
    const sq = getSquare(BOARD, id) as LotSquare;
    const list = lotListPrice(state.config, sq.priceTier, COMPANIES.find((c) => c.ticker === sq.district)!.tier) * sq.streetValue;
    lot.price = Math.max(10, roundTo(list * between(state, 1 - v.lotPrice, 1 + v.lotPrice), 5));
  }
  for (const c of COMPANIES) {
    const cs = state.companies[c.ticker];
    cs.baseValue = roundTo(state.config.baseValuation[c.tier] * between(state, 1 - v.valuation, 1 + v.valuation), 50);
    const [lo, hi] = v.ipoTrigger;
    cs.ipoTrigger = lo + Math.floor(randomFloat(state) * (hi - lo + 1));
  }
}

/** The market breathes: a small random move for every public company, pulled back toward fair value. */
export function marketDrift(state: GameState, size: 'turn' | 'round'): Partial<Record<Ticker, number>> {
  const v = state.config.variety;
  const sigma = size === 'turn' ? v.turnDrift : v.roundDrift;
  const moves: Partial<Record<Ticker, number>> = {};
  if (sigma <= 0) return moves;
  for (const c of COMPANIES) {
    const cs = state.companies[c.ticker];
    if (cs.status !== 'active') continue;
    const before = cs.sentiment;
    const pull = (1 - before) * v.meanReversion;
    cs.sentiment = Math.min(3, Math.max(0.3, before * Math.exp(sigma * gaussian(state)) + pull));
    moves[c.ticker] = (cs.sentiment / before - 1) * 100;
  }
  return moves;
}
