// Companies and their shares: value, price, stakes, payouts, IPOs and CEOs.

import { getSquare, lotsInDistrict, lotsOnBlock, type LotSquare } from './board';
import { COMPANIES, type Company, type Sector, type Ticker } from './companies';
import { buildingsValue, buildMultiplier } from './buildings';
import { rollDie } from './rng';
import { lotListPrice, type Stage } from './config';
import { BOARD } from './boardInstance';
import type { AuctionItem, CompanyState, GameEvent, GameState, PlayerState } from './state';

export interface Ctx {
  state: GameState;
  events: GameEvent[];
}

export function companyInfo(ticker: Ticker): Company {
  return COMPANIES.find((c) => c.ticker === ticker)!;
}

export function newCompanyState(ticker: Ticker): CompanyState {
  return { ticker, status: 'dormant', ceo: null, totalShares: 0, holdings: {}, pool: 0, float: 0, sentiment: 1, history: [], conglomerate: false, absorbedInto: null, sectors: [companyInfo(ticker).sector] };
}

/** Sectors a company is exposed to (older saves predate the list). */
export function sectorsOf(state: GameState, ticker: Ticker): Sector[] {
  return state.companies[ticker].sectors ?? [companyInfo(ticker).sector];
}

export function lotPrice(state: GameState, lotId: string): number {
  const set = state.lots[lotId]?.price;
  if (set !== undefined) return set;
  const lot = getSquare(BOARD, lotId) as LotSquare;
  return Math.round((lotListPrice(state.config, lot.priceTier, companyInfo(lot.district).tier) * lot.streetValue) / 5) * 5;
}

/** A private lot's toll. */
export function lotToll(state: GameState, lotId: string): number {
  return Math.round(lotPrice(state, lotId) * state.config.tollRate * tollInflation(state));
}

/**
 * Late in the game every toll creeps up a little each round, so the board keeps getting more
 * dangerous and a game can't stall: ×1 until the start round, then so much more per round.
 */
export function tollInflation(state: GameState): number {
  const inf = state.config.inflation;
  if (!inf || state.round <= inf.from) return 1;
  return 1 + inf.perRound * (state.round - inf.from);
}

export function companyLotIds(state: GameState, ticker: Ticker): string[] {
  return Object.entries(state.lots)
    .filter(([, l]) => l.company === ticker)
    .map(([id]) => id);
}

/**
 * Issues brand-new shares to a player. The float gets its matching cut, so it stays at 30%
 * of the company no matter how much it grows.
 */
export function issueShares(state: GameState, ticker: Ticker, playerId: string, count: number) {
  if (count <= 0) return;
  const c = state.companies[ticker];
  const f = state.config.floatFraction;
  const floatAdd = Math.round((count * f) / (1 - f));
  c.holdings[playerId] = (c.holdings[playerId] ?? 0) + count;
  c.float += floatAdd;
  c.totalShares += count + floatAdd;
}

/** New shares for the bank to sell on the Exchange, with the float's matching cut. */
export function issueToPool(state: GameState, ticker: Ticker, count: number) {
  if (count <= 0) return;
  const c = state.companies[ticker];
  const f = state.config.floatFraction;
  const floatAdd = Math.round((count * f) / (1 - f));
  c.pool += count;
  c.float += floatAdd;
  c.totalShares += count + floatAdd;
}

export function playerHeldShares(c: CompanyState): number {
  return Object.values(c.holdings).reduce((a, b) => a + b, 0);
}

export function stake(c: CompanyState, playerId: string): number {
  return c.totalShares === 0 ? 0 : (c.holdings[playerId] ?? 0) / c.totalShares;
}

/** What the whole company is worth before market mood: its base value plus its land. */
/**
 * What a company is worth: its base, its land and buildings at cost (its book), plus a few rounds
 * of what it can be expected to earn. So a build that raises tolls raises the share price with it.
 */
export function companyValue(state: GameState, ticker: Ticker): number {
  const base = state.companies[ticker].baseValue ?? state.config.baseValuation[companyInfo(ticker).tier];
  const book = companyLotIds(state, ticker).reduce((sum, id) => sum + lotPrice(state, id), 0) + buildingsValue(state, ticker);
  return base + book + (state.config.earningsMultiple ?? 0) * expectedIncome(state, ticker);
}

/** A round's earnings before effects: so much per lot by stage, more on built-up land. */
export function baseEarnings(state: GameState, ticker: Ticker): number {
  const per = state.config.earningsPerLot[companyStage(state, ticker)];
  const mult = state.config.build?.earningsMultiplier;
  // Earnings rise with inflation too, so shareholders can keep up with the tolls.
  return tollInflation(state) * companyLotIds(state, ticker).reduce((sum, id) => sum + per * (mult?.[state.lots[id]!.buildings ?? 0] ?? 1), 0);
}

/** A round's expected income: earnings season (spread per round) plus the tolls players should pay. */
export function expectedIncome(state: GameState, ticker: Ticker): number {
  const lots = companyLotIds(state, ticker);
  if (lots.length === 0) return 0;
  const players = state.turnOrder.filter((id) => !state.players[id]!.out).length;
  const landings = (state.config.landingRate ?? 0) * players;
  const earnings = baseEarnings(state, ticker);
  return earnings + landings * lots.reduce((sum, id) => sum + companyToll(state, ticker, id), 0);
}

export function sharePrice(state: GameState, ticker: Ticker): number {
  const c = state.companies[ticker];
  if (c.status !== 'active' || c.totalShares === 0) return 0;
  // To a tenth of the unit ($100 on screen), so the market's small daily moves show up.
  return Math.max(1, Math.round((companyValue(state, ticker) / c.totalShares) * c.sentiment * 10) / 10);
}

/** True when the company owns every lot on that block. */
export function ownsBlock(state: GameState, ticker: Ticker, block: string): boolean {
  return lotsOnBlock(BOARD, block).every((l) => state.lots[l.id]!.company === ticker);
}

/**
 * How far a company has grown: a Startup, then a Corporation once it holds a solid footprint (or a
 * whole block), then a Conglomerate once it has swallowed a rival or grown huge. The stage sets
 * its earnings and the floor on its HQ toll; lot tolls follow their own rules (whole blocks and
 * mergers), in companyToll.
 */
export function companyStage(state: GameState, ticker: Ticker): Stage {
  const c = state.companies[ticker];
  if (c.conglomerate) return 'conglomerate';
  const lots = companyLotIds(state, ticker);
  const at = state.config.stageLots;
  if (at && lots.length >= at.conglomerate) return 'conglomerate';
  if (at && lots.length >= at.corporation) return 'corporation';
  const blocks = new Set(lots.map((id) => (getSquare(BOARD, id) as LotSquare).block));
  for (const b of blocks) if (lotsOnBlock(BOARD, b).length === 6 && ownsBlock(state, ticker, b)) return 'corporation';
  return 'startup';
}

/** The toll for landing on a company's lot: block control doubles it, a conglomerate multiplies it everywhere. */
export function companyToll(state: GameState, ticker: Ticker, lotId: string): number {
  const c = state.companies[ticker];
  const lot = getSquare(BOARD, lotId) as LotSquare;
  const m = state.config.stageTollMultiplier;
  const mult = c.conglomerate ? m.conglomerate : lotsOnBlock(BOARD, lot.block).length === 6 && ownsBlock(state, ticker, lot.block) ? m.corporation : m.startup;
  // Buildings are what grow a toll: one office doubles it, a Tower makes it ×14. Size adds a little.
  return Math.round(lotToll(state, lotId) * mult * sizeFactor(state, ticker) * buildMultiplier(state, lotId));
}

/** Bigger companies charge more everywhere. */
export function sizeFactor(state: GameState, ticker: Ticker): number {
  const extra = Math.max(0, companyLotIds(state, ticker).length - 3);
  return 1 + state.config.tollPerExtraLot * extra;
}

/** Landing on a company's HQ costs outsiders double the toll of its cheapest lot. */
export function hqToll(state: GameState, ticker: Ticker): number {
  const tier = companyInfo(ticker).tier;
  const base = lotListPrice(state.config, 1, tier) * state.config.tollRate;
  const stage = companyStage(state, ticker);
  const floor = 2 * base * state.config.stageTollMultiplier[stage] * sizeFactor(state, ticker);
  // A valuable company's HQ costs more: a slice of what the whole company is worth.
  return Math.round(Math.max(floor, companyValue(state, ticker) * (state.config.hqValueRate ?? 0)));
}

/**
 * Splits money among a company's player shareholders by stake. The public float's share,
 * and anything lost to rounding, leaves the game.
 */
export function payShareholders(ctx: Ctx, ticker: Ticker, amount: number): Record<string, number> {
  const c = ctx.state.companies[ticker];
  const paid: Record<string, number> = {};
  if (c.totalShares === 0) return paid;
  for (const [pid, shares] of Object.entries(c.holdings)) {
    const p = ctx.state.players[pid]!;
    if (shares <= 0 || p.out) continue;
    const cut = Math.floor((amount * shares) / c.totalShares);
    if (cut > 0) {
      p.cash += cut;
      paid[pid] = cut;
    }
  }
  return paid;
}

/**
 * A big shareholder (20% or more) passes their company's lots free. Once only a few players are
 * left (`immunityEndsAt`), the pass ends and they pay half instead (see tollShare): otherwise two players who both own a slice of everything never pay
 * each other and the game can't end.
 */
export function isImmune(state: GameState, c: CompanyState, playerId: string): boolean {
  if (state.config.tollBreaks) return false;
  return bigHolder(state, c, playerId) && !passEnded(state);
}

/** Holds 20% or more of the company. */
export function bigHolder(state: GameState, c: CompanyState, playerId: string): boolean {
  const held = c.holdings[playerId] ?? 0;
  return c.totalShares > 0 && held / c.totalShares >= state.config.immunityStake;
}

/** The free pass for big shareholders is over once only a few players are left. */
export function passEnded(state: GameState): boolean {
  return state.turnOrder.filter((id) => !state.players[id]!.out).length <= (state.config.immunityEndsAt ?? 2);
}

/**
 * The share of a company toll this player pays: nothing with the free pass, half once the pass
 * has ended (a big shareholder still gets a break on their own company's land), all otherwise.
 */
export function tollShare(state: GameState, c: CompanyState, playerId: string): number {
  const breaks = (passEnded(state) && state.config.tollBreaksLate) || state.config.tollBreaks;
  if (breaks) {
    // Insiders get a break on their own company's land, never a free ride.
    const big = bigHolder(state, c, playerId);
    const ceo = c.ceo === playerId;
    const off = big && ceo ? breaks.both : ceo ? breaks.ceo : big ? breaks.holder : 0;
    return 1 - off;
  }
  if (!bigHolder(state, c, playerId)) return 1;
  return passEnded(state) ? (state.config.bigHolderDiscount ?? 0) : 0;
}

/** Everyone holding the most shares (players still in the game). */
export function topHolders(state: GameState, c: CompanyState): string[] {
  let most = 0;
  for (const pid of state.turnOrder) if (!state.players[pid]!.out) most = Math.max(most, c.holdings[pid] ?? 0);
  if (most === 0) return [];
  return state.turnOrder.filter((pid) => !state.players[pid]!.out && (c.holdings[pid] ?? 0) === most);
}

/**
 * Who should run the company: the largest shareholder. On a tie the sitting CEO keeps the seat;
 * a tie without them is settled by a roll-off, two dice each, rolling again until one is highest.
 */
export function largestHolder(ctx: Ctx, c: CompanyState, together = false): string | null {
  const top = topHolders(ctx.state, c);
  if (top.length <= 1) return top[0] ?? null;
  // Someone who catches up later doesn't unseat the CEO by a tie; they have to challenge. When
  // the shares land at the same moment (`together`, as when an IPO finishes), it's dice.
  if (!together && c.ceo && top.includes(c.ceo)) return c.ceo;
  return rollOff(ctx, c.ticker, top, together ? 'together' : 'tied');
}

/** Two dice each, rolling again among whoever ties for highest, until one is left. */
export function rollOff(ctx: Ctx, ticker: Ticker, players: string[], why: 'together' | 'tied' | 'vote' | 'challenge'): string {
  const { state } = ctx;
  let left = players;
  const rounds: Record<string, [number, number]>[] = [];
  while (left.length > 1) {
    const rolls: Record<string, [number, number]> = {};
    for (const pid of left) {
      const a = rollDie(state.seed);
      const b = rollDie(a.seed);
      state.seed = b.seed;
      rolls[pid] = [a.die, b.die];
    }
    rounds.push(rolls);
    const sum = (pid: string) => rolls[pid]![0] + rolls[pid]![1];
    const high = Math.max(...left.map(sum));
    left = left.filter((pid) => sum(pid) === high);
  }
  ctx.events.push({ kind: 'ceo-rolloff', ticker, rounds, winner: left[0]!, why });
  return left[0]!;
}

/** If the CEO has sold out entirely, the largest shareholder takes over. */
export function refreshCeo(ctx: Ctx, ticker: Ticker) {
  const c = ctx.state.companies[ticker];
  if (c.status !== 'active') return;
  if (c.ceo && (c.holdings[c.ceo] ?? 0) > 0) return;
  const next = largestHolder(ctx, c);
  if (next && next !== c.ceo) {
    c.ceo = next;
    ctx.events.push({ kind: 'ceo', ticker, player: next, reason: 'largest' });
  } else if (!next) c.ceo = null;
}

/** Nudges market mood after trading: buying lifts the price, selling sinks it. */
/**
 * What an order of `count` shares costs (buying) or fetches (selling) on the Exchange. Each share
 * moves the price a little, so a big order walks the price the same way many small ones would:
 * typing 30 costs what clicking Buy 5 six times would.
 */
export function orderTotal(state: GameState, ticker: Ticker, count: number, side: 'buy' | 'sell', discount = 0): number {
  const c = state.companies[ticker];
  const unit = sharePrice(state, ticker);
  const step = side === 'buy' ? 1 + state.config.priceImpactPerShare : 1 / (1 + state.config.priceImpactPerShare);
  let s = c.sentiment;
  let total = 0;
  for (let k = 0; k < count; k++) {
    total += (unit * s) / c.sentiment;
    s = Math.min(3, Math.max(0.3, s * step));
  }
  return Math.round(total * (1 - discount));
}

export function moveSentiment(state: GameState, ticker: Ticker, sharesBought: number) {
  const c = state.companies[ticker];
  c.sentiment *= Math.pow(1 + state.config.priceImpactPerShare, sharesBought);
  c.sentiment = Math.min(3, Math.max(0.3, c.sentiment));
}

/**
 * Checks whether the lot that just changed hands completes a dormant district's IPO trigger.
 * Returns true when an IPO started (and its auction phase is now open).
 */
export function checkIpo(ctx: Ctx, lotId: string): boolean {
  const { state, events } = ctx;
  const lot = getSquare(BOARD, lotId) as LotSquare;
  const ticker = lot.district;
  const c = state.companies[ticker];
  if (c.status !== 'dormant') return false;

  const district = lotsInDistrict(BOARD, ticker);
  const owned = district.filter((l) => state.lots[l.id]!.owner !== null || state.lots[l.id]!.company !== null);
  if (owned.length < ipoTriggerFor(state, ticker)) return false;
  startIpo(ctx, ticker);
  return true;
}

/** District lots this company needs owned before it goes public, in this game. */
export function ipoTriggerFor(state: GameState, ticker: Ticker): number {
  return state.companies[ticker].ipoTrigger ?? state.config.ipoTriggerLots;
}

/**
 * A dormant company's IPO is triggered. Owners of its district lots first choose whether to sell
 * their land into it for founder shares; with nobody to ask, it launches straight away.
 */
export function startIpo(ctx: Ctx, ticker: Ticker) {
  const { state, events } = ctx;
  const offers = lotsInDistrict(BOARD, ticker)
    .filter((l) => state.lots[l.id]!.owner !== null && !state.players[state.lots[l.id]!.owner!]!.out)
    .map((l) => ({ lotId: l.id, owner: state.lots[l.id]!.owner! }));
  if (offers.length === 0) return launchIpo(ctx, ticker, []);
  state.phase = { kind: 'founders', ticker, offers, answers: {} };
  events.push({ kind: 'ipo-founders', ticker, offers });
}

/** Takes the company public: the lots offered in become company land and founder shares, and the auction opens. */
export function launchIpo(ctx: Ctx, ticker: Ticker, joined: string[]) {
  const { state, events } = ctx;
  const c = state.companies[ticker];
  const cfg = state.config;
  // A company needs land to go public. If no founder sells in, the IPO is called off: the
  // company stays private until the next lot bought in its district sets it off again.
  if (!joined.some((id) => state.lots[id]?.owner)) {
    events.push({ kind: 'ipo-called-off', ticker });
    state.phase = { kind: 'end-turn' };
    return;
  }
  const founders: Record<string, number> = {};
  for (const lotId of joined) {
    const ls = state.lots[lotId]!;
    if (ls.owner === null) continue;
    founders[ls.owner] = (founders[ls.owner] ?? 0) + cfg.founderSharesPerLot;
    ls.owner = null;
    ls.company = ticker;
  }
  const cap = Math.floor(cfg.ipoShares * cfg.founderCap);
  const raw = Object.values(founders).reduce((a, b) => a + b, 0);
  if (raw > cap) for (const pid of Object.keys(founders)) founders[pid] = Math.floor((founders[pid]! * cap) / raw);
  const founderTotal = Object.values(founders).reduce((a, b) => a + b, 0);

  c.status = 'active';
  c.totalShares = cfg.ipoShares;
  c.holdings = { ...founders };
  c.sentiment = 1;
  c.float = Math.round(cfg.ipoShares * cfg.floatFraction);
  const float = c.float;
  const forAuction = Math.min(cfg.ipoBlocks * cfg.ipoBlockSize, cfg.ipoShares - float - founderTotal);
  c.pool = cfg.ipoShares - float - founderTotal - forAuction;
  c.ceo = null;
  c.ceo = largestHolder(ctx, c);
  const price = sharePrice(state, ticker);
  c.history = [price];
  c.lapPrices = [price];
  events.push({ kind: 'ipo', ticker, founders, price });
  if (c.ceo) events.push({ kind: 'ceo', ticker, player: c.ceo, reason: 'ipo' });

  const blocks = Math.floor(forAuction / cfg.ipoBlockSize);
  c.pool += forAuction - blocks * cfg.ipoBlockSize;
  if (blocks > 0) {
    const item = { kind: 'ipo' as const, ticker, shares: cfg.ipoBlockSize, blocksLeft: blocks };
    state.phase = { kind: 'auction', item, highBid: 0, highBidder: null, opening: openingBid(state, item) };
    events.push({ kind: 'auction-opened', item });
  } else state.phase = { kind: 'end-turn' };
}

/** What landing on or passing the Exchange pays this round: more early on, tapering off, then gone. */
export function exchangeIncomeFor(state: GameState): number {
  const { exchangeIncome: late, exchangeIncomeEarly: early, exchangeTaper: [a, b] } = state.config;
  let base: number;
  if (early === undefined || state.round <= a) base = early ?? late;
  else if (state.round >= b) base = late;
  else base = early + ((late - early) * (state.round - a)) / (b - a);
  return Math.round((base * freeMoneyLeft(state)) / 5) * 5;
}

/** How much of the free money is still flowing: 1 early on, falling to 0 late in the game. */
export function freeMoneyLeft(state: GameState): number {
  const [from, to] = state.config.freeMoneyFade ?? [Infinity, Infinity];
  if (state.round <= from) return 1;
  if (state.round >= to) return 0;
  return 1 - (state.round - from) / (to - from);
}

/** Founder or join shares a lot is worth to a company: its price in shares, at least one. */
export function sharesForLot(state: GameState, ticker: Ticker, lotId: string): number {
  return Math.max(1, Math.round(lotPrice(state, lotId) / Math.max(1, sharePrice(state, ticker))));
}

/** The lowest first bid for an auction, rounded to the bid step. */
export function openingBid(state: GameState, item: AuctionItem): number {
  const worth = item.kind === 'lot' ? lotPrice(state, item.lotId) : item.shares * sharePrice(state, item.ticker);
  const step = state.config.minBidIncrement;
  return Math.max(step, Math.round((worth * state.config.openingBidFraction) / step) * step);
}

/** What a player is worth: cash, shares at market, private land at list, open bets, less debts. */
export function netWorth(state: GameState, playerId: string): number {
  const p = state.players[playerId]!;
  if (p.out) return 0;
  let w = p.cash;
  for (const c of COMPANIES) w += (state.companies[c.ticker].holdings[playerId] ?? 0) * sharePrice(state, c.ticker);
  for (const [id, l] of Object.entries(state.lots)) if (l.owner === playerId) w += lotPrice(state, id);
  for (const s of state.shorts ?? []) if (s.player === playerId) w += (s.entry - sharePrice(state, s.ticker)) * s.shares;
  for (const d of p.debts) w -= d.amount;
  return Math.round(w);
}

export function isActivePlayer(p: PlayerState | undefined): p is PlayerState {
  return !!p && !p.out;
}
