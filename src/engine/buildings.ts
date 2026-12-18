// Build-ups. A company that owns a whole set (its three lots on one street) can build on it,
// Monopoly-style: offices one level at a time, evenly across the set, then a Tower in place of
// four offices. The CEO pays from their own cash and gets new shares for it at the market price,
// so building is how a CEO turns their own money into a bigger company and a bigger stake.

import { getSquare, type LotSquare } from './board';
import { BOARD } from './boardInstance';
import type { Ticker } from './companies';
import { companyInfo, issueShares, lotPrice, sharePrice, type Ctx } from './market';
import { DEFAULT_CONFIG } from './config';
import { GameError, type GameState } from './state';

/** Older saves predate build-ups. */
const cfg = (state: GameState) => state.config.build ?? DEFAULT_CONFIG.build;

/** Level 5 is a Tower. */
export const TOWER = 5;

/** The lots of one set: the same street, the same district. Every lot belongs to exactly one. */
export function setOf(lotId: string): string[] {
  const lot = getSquare(BOARD, lotId) as LotSquare;
  return [...BOARD.squares.values()]
    .filter((s): s is LotSquare => s.kind === 'lot' && s.block === lot.block && s.district === lot.district)
    .sort((a, b) => a.priceTier - b.priceTier)
    .map((s) => s.id);
}

export const levelOf = (state: GameState, lotId: string): number => state.lots[lotId]?.buildings ?? 0;

/** Offices and Towers still in the bank. Buildings on the board come out of a fixed supply. */
export function bankSupply(state: GameState): { offices: number; towers: number } {
  let offices = 0;
  let towers = 0;
  for (const l of Object.values(state.lots)) {
    const n = l.buildings ?? 0;
    if (n >= TOWER) towers++;
    else offices += n;
  }
  return { offices: cfg(state).offices - offices, towers: cfg(state).towers - towers };
}

/** What the next level on a lot costs. */
/** What one level costs: a fraction of the lot's list price, rising with each level, the Tower dearest. */
export function levelCost(state: GameState, lotId: string, level: number): number {
  const c = cfg(state);
  return Math.round(lotPrice(state, lotId) * c.costFraction * (c.costByLevel?.[level - 1] ?? 1));
}

/** What the next level on this lot costs. */
export function buildCost(state: GameState, lotId: string): number {
  return levelCost(state, lotId, Math.min(TOWER, levelOf(state, lotId) + 1));
}

/** The toll multiplier for a lot's buildings: ×1 bare, up to ×40 with a Tower. */
export function buildMultiplier(state: GameState, lotId: string): number {
  return cfg(state).tollMultiplier[levelOf(state, lotId)] ?? 1;
}

/** What a company's buildings add to its value: they earn, so they're worth more than they cost. */
export function buildingsValue(state: GameState, ticker: Ticker): number {
  let v = 0;
  for (const [id, l] of Object.entries(state.lots)) {
    if (l.company !== ticker || !l.buildings) continue;
    for (let lv = 1; lv <= l.buildings; lv++) v += levelCost(state, id, lv) * cfg(state).valueFactor;
  }
  return v;
}

/** Why this lot can't take another level right now, or null when it can. */
export function cantBuild(state: GameState, ticker: Ticker, lotId: string): string | null {
  const lot = state.lots[lotId];
  if (!lot || lot.company !== ticker) return 'The company doesn’t own that lot';
  const set = setOf(lotId);
  if (!set.every((id) => state.lots[id]!.company === ticker)) return 'Build once the company owns the whole street';
  const level = levelOf(state, lotId);
  if (level >= TOWER) return 'That lot already has a Tower';
  const lowest = Math.min(...set.map((id) => levelOf(state, id)));
  if (level > lowest) return 'Build up the rest of the street first';
  const bank = bankSupply(state);
  if (level === TOWER - 1 ? bank.towers <= 0 : bank.offices <= 0) return level === TOWER - 1 ? 'The bank is out of Towers' : 'The bank is out of offices';
  return null;
}

/**
 * A CEO builds only while standing on the company's ground: its HQ, or any lot the company owns,
 * anywhere on the map. Not unowned or private land in its district, and not from across the map.
 */
export function inTerritory(state: GameState, playerId: string, ticker: Ticker): boolean {
  const at = state.players[playerId]?.position;
  if (!at) return false;
  return at === `HQ:${ticker}` || state.lots[at]?.company === ticker;
}

/** Lots this player could build on right now, as CEO, on their turn. */
export function buildableLots(state: GameState, playerId: string): { lotId: string; ticker: Ticker; cost: number }[] {
  const out: { lotId: string; ticker: Ticker; cost: number }[] = [];
  for (const [id, l] of Object.entries(state.lots)) {
    if (!l.company) continue;
    const c = state.companies[l.company];
    if (c.status !== 'active' || c.ceo !== playerId || !inTerritory(state, playerId, l.company)) continue;
    if (cantBuild(state, l.company, id) === null) out.push({ lotId: id, ticker: l.company, cost: buildCost(state, id) });
  }
  return out;
}

/** The CEO builds one level on a lot: pays, the bank hands over the building, the CEO gets shares. */
export function build(ctx: Ctx, playerId: string, lotId: string) {
  const { state, events } = ctx;
  const lot = state.lots[lotId];
  const ticker = lot?.company;
  if (!ticker) throw new GameError('Only company land can be built on');
  const c = state.companies[ticker];
  if (c.status !== 'active' || c.ceo !== playerId) throw new GameError(`Only the CEO of ${companyInfo(ticker).name} can build there`);
  if (!inTerritory(state, playerId, ticker)) throw new GameError(`Stand on ${companyInfo(ticker).name}'s HQ or company land to build there`);
  const why = cantBuild(state, ticker, lotId);
  if (why) throw new GameError(why);
  const cost = buildCost(state, lotId);
  const player = state.players[playerId]!;
  if (player.cash < cost) throw new GameError('Not enough cash to build');

  // Shares at today's price, before the building lifts it.
  const shares = Math.max(1, Math.round(cost / Math.max(1, sharePrice(state, ticker))));
  player.cash -= cost;
  lot.buildings = levelOf(state, lotId) + 1;
  issueShares(state, ticker, playerId, shares);
  events.push({ kind: 'built', player: playerId, ticker, lotId, level: lot.buildings, cost, shares });
}

