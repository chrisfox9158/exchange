// CPU players: computer seats for when the table is short. Each has an attitude that shapes
// every choice it makes, from where it walks to what it bids, builds, bets and trades. They take
// part in everything a person can: auctions, founders' choices, expansions, buyouts, votes,
// rights offers, building, shares, bets, and deals (answering them, and now and then proposing).
//
// `cpuAction` answers one question: is there something this CPU should do right now, and what?
// The host's CPU driver asks it for each CPU seat in turn, with a pause so people can follow.

import { pendingMerger } from '../engine/preview';
import { isOnExchange } from '../engine/board';
import { BOARD } from '../engine/boardInstance';
import { buildableLots, setOf } from '../engine/buildings';
import { COMPANIES, type Ticker } from '../engine/companies';
import { minBid } from '../engine/game';
import { companyToll, hqToll, lotPrice, lotToll, sharePrice, tollShare } from '../engine/market';
import type { Action, DealSide, GameState, PlayerState } from '../engine/state';

export type Persona = 'tycoon' | 'shark' | 'banker' | 'wildcard';

export interface Attitude {
  label: string;
  /** One line for the lobby. */
  blurb: string;
  /** Names to pick from, so two CPUs of one kind still read apart. Six letters at most, to fit the TV. */
  names: string[];
  /** Cash it tries to keep in hand. */
  cushion: number;
  /** How keen it is on open land: added to an open lot's appeal when choosing a route. */
  landLust: number;
  /** How much it fears tolls when choosing a route. */
  tollFear: number;
  /** How much it likes heading for the Exchange. */
  exchangeLust: number;
  /** Highest bid, as a multiple of value, for land and for shares. */
  lotCeiling: number;
  shareCeiling: number;
  /** Builds while it would keep this much cash. */
  buildReserve: number;
  /** Odds of selling land into a company for shares. */
  joins: number;
  /** Odds, per visit to the Exchange, of buying shares and of betting against a company. */
  buys: number;
  bets: number;
  /** Accepts a deal when what it gets is worth at least this multiple of what it gives. */
  dealBar: number;
  /** Odds, per turn on the Exchange, of proposing a deal. */
  proposes: number;
  /** A little randomness in every choice. */
  whim: number;
  /** How it rates each kind of payment against its market value, when weighing offers and paying. */
  taste: { cash: number; shares: number; lots: number };
}

export const ATTITUDES: Record<Persona, Attitude> = {
  tycoon: {
    label: 'Tycoon',
    blurb: 'Buys land, finishes streets, builds towers',
    names: ['Vance', 'Rosa', 'Hugo'],
    cushion: 150,
    landLust: 4,
    tollFear: 1,
    exchangeLust: 1.5,
    lotCeiling: 1.35,
    shareCeiling: 0.95,
    buildReserve: 120,
    joins: 0.9,
    buys: 0.25,
    bets: 0,
    dealBar: 1.1,
    proposes: 0.35,
    whim: 0.4,
    taste: { cash: 1, shares: 0.95, lots: 1.25 },
  },
  shark: {
    label: 'Shark',
    blurb: 'Trades shares, bets against rivals, grabs control',
    names: ['Dex', 'Margo', 'Rex'],
    cushion: 200,
    landLust: 2,
    tollFear: 1.2,
    exchangeLust: 3.5,
    lotCeiling: 1.05,
    shareCeiling: 1.45,
    buildReserve: 350,
    joins: 0.7,
    buys: 0.7,
    bets: 0.35,
    dealBar: 1.3,
    proposes: 0.2,
    whim: 0.4,
    taste: { cash: 1, shares: 1.2, lots: 0.85 },
  },
  banker: {
    label: 'Banker',
    blurb: 'Careful with cash, dodges tolls, plays the long game',
    names: ['Penny', 'Ellis', 'Marian'],
    cushion: 450,
    landLust: 2.5,
    tollFear: 2.5,
    exchangeLust: 2,
    lotCeiling: 0.95,
    shareCeiling: 0.9,
    buildReserve: 500,
    joins: 0.6,
    buys: 0.35,
    bets: 0,
    dealBar: 1.0,
    proposes: 0.1,
    whim: 0.2,
    taste: { cash: 1.1, shares: 0.9, lots: 1 },
  },
  wildcard: {
    label: 'Wildcard',
    blurb: 'Unpredictable: big bids, wild bets, anything goes',
    names: ['Lucky', 'Jinx', 'Roxy'],
    cushion: 80,
    landLust: 3,
    tollFear: 0.4,
    exchangeLust: 2,
    lotCeiling: 1.7,
    shareCeiling: 1.7,
    buildReserve: 80,
    joins: 0.5,
    buys: 0.5,
    bets: 0.5,
    dealBar: 0.85,
    proposes: 0.3,
    whim: 2.5,
    taste: { cash: 1, shares: 1, lots: 1 },
  },
};

export const PERSONAS = Object.keys(ATTITUDES) as Persona[];

/** Whether saying yes now would force a merger that leaves another player with a majority (or costs this CPU its CEO seat). */
function handsOverControl(state: GameState, meId: string): boolean {
  const m = pendingMerger(state);
  if (!m) return false;
  if (m.majority && m.majority !== meId) return true;
  return m.ceoBefore === meId && m.ceo !== meId;
}

/**
 * What a bundle of cash, shares and lots is worth to this CPU: market value, bent by its taste,
 * and by what each piece means to it. A share that would win it control is worth more coming in;
 * one that would cost it the CEO seat is worth more going out; a lot that finishes one of its
 * streets is worth more either way.
 */
export function worthTo(state: GameState, meId: string, persona: Persona, side: DealSide, incoming: boolean): number {
  const t = ATTITUDES[persona].taste;
  let v = side.cash * t.cash;
  for (const [tk, n] of Object.entries(side.shares)) {
    if (!n) continue;
    const c = state.companies[tk as Ticker];
    const mine = c.holdings[meId] ?? 0;
    const ceoHeld = c.ceo && c.ceo !== meId ? (c.holdings[c.ceo] ?? 0) : 0;
    let bend = t.shares;
    if (incoming && c.ceo !== meId && mine + n > ceoHeld) bend *= 1.15;
    if (!incoming && c.ceo === meId) {
      const nextBest = Math.max(0, ...Object.entries(c.holdings).filter(([pid]) => pid !== meId).map(([, h]) => h));
      if (mine - n <= nextBest) bend *= 1.4;
    }
    v += n * sharePrice(state, tk as Ticker) * bend;
  }
  for (const id of side.lots) v += lotPrice(state, id) * t.lots * (finishesMyStreet(state, meId, id) ? 1.5 : 1);
  return v;
}

const marketValue = (state: GameState, side: DealSide) =>
  side.cash +
  Object.entries(side.shares).reduce((s, [t, n]) => s + (n ?? 0) * sharePrice(state, t as Ticker), 0) +
  side.lots.reduce((s, id) => s + lotPrice(state, id), 0);

/**
 * Puts together a payment worth at least `target` at market prices, from what this CPU values
 * least relative to its price first. Never its CEO stakes or the lots that finish its streets.
 * Returns null if it can't raise that much and still keep some cash.
 */
export function buildPayment(state: GameState, meId: string, persona: Persona, target: number, exclude?: string): DealSide | null {
  const a = ATTITUDES[persona];
  const me = state.players[meId]!;
  type Piece = { kind: 'cash' | 'share' | 'lot'; key: string; value: number; pain: number };
  const pieces: Piece[] = [];
  const spare = Math.max(0, Math.floor(me.cash - a.cushion * 0.5));
  if (spare > 0) pieces.push({ kind: 'cash', key: 'cash', value: spare, pain: a.taste.cash });
  for (const { ticker } of COMPANIES) {
    const c = state.companies[ticker];
    const n = c.holdings[meId] ?? 0;
    if (c.status !== 'active' || n === 0 || c.ceo === meId) continue;
    const price = sharePrice(state, ticker);
    for (let i = 0; i < n; i++) pieces.push({ kind: 'share', key: ticker, value: price, pain: a.taste.shares });
  }
  for (const [id, l] of Object.entries(state.lots)) {
    if (l.owner !== meId || id === exclude || finishesMyStreet(state, meId, id)) continue;
    pieces.push({ kind: 'lot', key: id, value: lotPrice(state, id), pain: a.taste.lots });
  }
  pieces.sort((x, y) => x.pain - y.pain);
  const side: DealSide = { cash: 0, shares: {}, lots: [] };
  let got = 0;
  for (const p of pieces) {
    if (got >= target) break;
    if (p.kind === 'cash') {
      const take = Math.min(p.value, Math.ceil(target - got));
      side.cash += take;
      got += take;
    } else if (p.kind === 'share') {
      side.shares[p.key as Ticker] = (side.shares[p.key as Ticker] ?? 0) + 1;
      got += p.value;
    } else {
      side.lots.push(p.key);
      got += p.value;
    }
  }
  return got >= target ? side : null;
}

const isShort = (state: GameState, me: string, t: Ticker) => (state.shorts ?? []).some((s) => s.player === me && s.ticker === t);

/** What landing here would cost this player, roughly. */
/** Whether a player still holds the shares and lots in a bundle. */
function holds(state: GameState, pid: string, side: DealSide): boolean {
  return Object.entries(side.shares).every(([t, n]) => (state.companies[t as Ticker].holdings[pid] ?? 0) >= (n ?? 0)) && side.lots.every((id) => state.lots[id]?.owner === pid);
}

function landingCost(state: GameState, me: PlayerState, to: string): number {
  const sq = BOARD.squares.get(to);
  if (!sq) return 0;
  if (sq.kind === 'hq') {
    const c = state.companies[sq.company];
    return c.status === 'active' && !(c.holdings[me.id] ?? 0) ? hqToll(state, sq.company) : 0;
  }
  if (sq.kind !== 'lot') return 0;
  const l = state.lots[to]!;
  if (l.company) return companyToll(state, l.company, to) * tollShare(state, state.companies[l.company], me.id);
  if (l.owner && l.owner !== me.id) return lotToll(state, to);
  return 0;
}

/** True when this lot would finish a street for a company this player runs. */
function finishesMyStreet(state: GameState, me: string, lotId: string): boolean {
  return COMPANIES.some(({ ticker }) => {
    const c = state.companies[ticker];
    if (c.status !== 'active' || c.ceo !== me) return false;
    return setOf(lotId).every((id) => id === lotId || state.lots[id]!.company === ticker);
  });
}

/** Squares where this CEO could stand to build: their companies' HQs and land, for whole streets. */
function buildSpots(state: GameState, me: string): Set<string> {
  const spots = new Set<string>();
  for (const { ticker } of COMPANIES) {
    const c = state.companies[ticker];
    if (c.status !== 'active' || c.ceo !== me) continue;
    const owned = Object.entries(state.lots).filter(([, l]) => l.company === ticker).map(([id]) => id);
    const hasStreet = owned.some((id) => setOf(id).every((x) => state.lots[x]!.company === ticker));
    if (!hasStreet) continue;
    spots.add(`HQ:${ticker}`);
    for (const id of owned) spots.add(id);
  }
  return spots;
}

/** The next thing this CPU wants to do, or null when it has nothing to do right now. */
/**
 * The game as a CPU is allowed to see it, the same as its phone: nobody else's cash, no deck
 * order, only its own deals. The random seed is scrambled too, so a look ahead can't peek at the
 * dice or cards to come.
 */
export function cpuView(state: GameState, meId: string, rand: () => number): GameState {
  const players: GameState['players'] = {};
  for (const [id, p] of Object.entries(state.players)) players[id] = id === meId ? p : { ...p, cash: -1 };
  return {
    ...state,
    players,
    decks: { daily: [], newsflash: [] },
    deals: state.deals.filter((d) => d.from === meId || d.to === meId),
    seed: Math.floor(rand() * 2 ** 31),
    stats: undefined,
  };
}

export function cpuAction(real: GameState, meId: string, persona: Persona, rand: () => number): Action | null {
  if (!real.players[meId] || real.players[meId]!.out) return null;
  // It plays from what its phone would show, nothing more.
  const state = cpuView(real, meId, rand);
  const a = ATTITUDES[persona];
  const me = state.players[meId];
  if (!me || me.out) return null;
  const ph = state.phase;
  const myTurn = state.turnOrder[state.current] === meId;

  // Things it may do whenever they come up: answer deals, take up rights offers.
  const deal = state.deals.find((d) => d.to === meId);
  if (deal) {
    const gets = worthTo(state, meId, persona, deal.give, true);
    const gives = worthTo(state, meId, persona, deal.get, false);
    // A deal the proposer can no longer pay for, or that asks for what it doesn't hold, is a no.
    const from = state.players[deal.from]!;
    // It can't see the proposer's cash; the game itself refuses a deal they can't pay for.
    const canPay = me.cash >= deal.get.cash;
    void from;
    const ok = canPay && holds(state, deal.from, deal.give) && holds(state, meId, deal.get) && gets >= gives * a.dealBar * (1 + (rand() - 0.5) * 0.1 * a.whim);
    return { type: 'respondDeal', player: meId, dealId: deal.id, accept: ok };
  }
  const rights = state.rights.find((r) => r.holder === meId && me.cash - r.shares * r.price >= a.cushion);
  if (rights && !me.inHolding) return { type: 'acceptRights', player: meId, offerId: rights.id };

  switch (ph.kind) {
    case 'roll':
      return myTurn ? { type: 'roll', player: meId } : null;

    case 'move': {
      if (!myTurn) return null;
      const spots = buildSpots(state, meId);
      const canBuild = buildableLots(state, meId).length > 0 || spots.size > 0;
      const score = (to: string) => {
        const sq = BOARD.squares.get(to)!;
        let s = rand() * a.whim;
        const l = state.lots[to];
        if (sq.kind === 'lot' && l && !l.owner && !l.company) s += a.landLust * (me.cash - lotPrice(state, to) >= a.cushion ? 1 : 0.3) + (finishesMyStreet(state, meId, to) ? 2 : 0);
        if (isOnExchange(BOARD, to)) s += a.exchangeLust;
        if (sq.kind === 'special') s += 1;
        if (canBuild && spots.has(to)) s += 2.5;
        s -= (a.tollFear * 3 * landingCost(state, me, to)) / Math.max(200, me.cash);
        return s;
      };
      const best = [...ph.options].sort((x, y) => score(y.to) - score(x.to))[0]!;
      return { type: 'move', player: meId, to: best.to };
    }

    case 'buy-lot': {
      if (!myTurn) return null;
      const keen = finishesMyStreet(state, meId, ph.lotId) ? a.cushion / 2 : a.cushion;
      return { type: me.cash - ph.price >= keen ? 'buyLot' : 'declineLot', player: meId };
    }

    case 'auction':
    case 'fire-sale': {
      if (me.inHolding || ph.highBidder === meId) return null;
      if (ph.kind === 'fire-sale' && ph.player === meId) return null;
      let worth: number;
      if (ph.kind === 'fire-sale') worth = lotPrice(state, ph.lots[0]!) * a.lotCeiling;
      else if (ph.item.kind === 'lot') worth = lotPrice(state, ph.item.lotId) * a.lotCeiling * (finishesMyStreet(state, meId, ph.item.lotId) ? 1.3 : 1);
      else {
        if (isShort(state, meId, ph.item.ticker)) return null;
        worth = ph.item.shares * sharePrice(state, ph.item.ticker) * a.shareCeiling;
      }
      worth *= 1 + (rand() - 0.5) * 0.15 * a.whim;
      const next = minBid(state);
      if (next > worth || me.cash - next < a.cushion * 0.5) return null;
      return { type: 'bid', player: meId, amount: next };
    }

    case 'company-offer': {
      if (ph.ceo !== meId) return null;
      // Never set off a merger that hands someone else a majority of its company.
      if (handsOverControl(state, meId)) return { type: 'companyDecision', player: meId, accept: false };
      const f = state.config.ceoFundingShare ?? 1;
      const keen = finishesMyStreet(state, meId, ph.lotId) || persona === 'tycoon' ? a.cushion / 2 : a.cushion;
      if (ph.move !== 'buyout') return { type: 'companyDecision', player: meId, accept: me.cash - ph.price * f >= keen };
      // A buyout: offer the holdout a bundle of whatever it values least, worth 1.2–1.5× list.
      const pay = buildPayment(state, meId, persona, Math.round(lotPrice(state, ph.lotId) * (persona === 'banker' ? 1.2 : 1.5)), ph.lotId);
      const funding = pay ? marketValue(state, pay) * f : Infinity;
      return pay && me.cash + marketValue(state, { ...pay, cash: 0 }) - funding >= keen / 2
        ? { type: 'companyDecision', player: meId, accept: true, package: pay }
        : { type: 'companyDecision', player: meId, accept: false };
    }

    case 'buyout-offer': {
      if (ph.owner !== meId) return null;
      // Weigh the bundle the way it values things against what the lot means to it.
      // An offer of shares or lots the CEO no longer holds can't go through: say no.
      if (ph.offer && !holds(state, ph.ceo, { ...ph.offer, cash: 0 })) return { type: 'respondBuyout', player: meId, accept: false };
      const offered = worthTo(state, meId, persona, ph.offer ?? { cash: ph.amount, shares: {}, lots: [] }, true);
      const lot = worthTo(state, meId, persona, { cash: 0, shares: {}, lots: [ph.lotId] }, false);
      return { type: 'respondBuyout', player: meId, accept: offered >= lot * (persona === 'shark' ? 2.2 : persona === 'banker' ? 1.4 : 1.8) };
    }

    case 'buyout-force': {
      if (ph.ceo !== meId) return null;
      if (handsOverControl(state, meId)) return { type: 'forceBuyout', player: meId, pay: false };
      if (me.cash - ph.amount >= a.cushion) return { type: 'forceBuyout', player: meId, pay: true };
      // Short of cash: pay with a mix, if it can raise one without selling its own control.
      const pay = buildPayment(state, meId, persona, ph.amount, ph.lotId);
      return pay ? { type: 'forceBuyout', player: meId, pay: true, with: pay } : { type: 'forceBuyout', player: meId, pay: false };
    }

    case 'founders': {
      const mine = ph.offers.find((o) => o.owner === meId && ph.answers[o.lotId] === undefined);
      return mine ? { type: 'founderChoice', player: meId, lotId: mine.lotId, join: rand() < a.joins } : null;
    }

    case 'join-offer':
      return ph.owner === meId ? { type: 'respondJoin', player: meId, join: !handsOverControl(state, meId) && rand() < a.joins } : null;

    case 'vote': {
      const c = state.companies[ph.ticker];
      if (!(c.holdings[meId] ?? 0) || ph.votes[meId] !== undefined) return null;
      if (ph.challenger === meId) return { type: 'castVote', player: meId, forChallenger: true };
      if (c.ceo === meId) return { type: 'castVote', player: meId, forChallenger: false };
      // Otherwise back whoever owns more of the company.
      const ch = c.holdings[ph.challenger] ?? 0;
      const ceo = c.ceo ? (c.holdings[c.ceo] ?? 0) : 0;
      return { type: 'castVote', player: meId, forChallenger: ch > ceo || (ch === ceo && rand() < 0.5) };
    }

    case 'end-turn':
      return myTurn ? endOfTurn(state, me, persona, rand) : null;

    default:
      return null;
  }
}

/** Its own turn, after moving: grab control, build, trade, bet, maybe propose a deal, then end. */
function endOfTurn(state: GameState, me: PlayerState, persona: Persona, rand: () => number): Action {
  const a = ATTITUDES[persona];
  const meId = me.id;
  const end: Action = { type: 'endTurn', player: meId };
  if (me.inHolding) return end;

  for (const { ticker } of COMPANIES) {
    const c = state.companies[ticker];
    if (c.status !== 'active') continue;
    const mine = c.holdings[meId] ?? 0;
    // A sure-thing vote: it already holds most of the player-held shares.
    const playerHeld = Object.values(c.holdings).reduce((x, y) => x + y, 0);
    if ((state.votesCalled ?? 0) < (state.config.votesPerTurn ?? 3) && mine > 0 && c.ceo !== meId && mine * 2 > playerHeld) return { type: 'callVote', player: meId, ticker, challenger: meId };
    // Full holding: buy everyone else out, if it can afford to keep its cushion.
    if (persona !== 'banker' && mine * 2 > c.totalShares && playerHeld > mine) {
      const cost = (playerHeld - mine) * sharePrice(state, ticker);
      if (me.cash - cost >= a.cushion) return { type: 'squeezeOut', player: meId, ticker };
    }
  }

  // Build: cheapest level first, while it keeps its reserve.
  const spot = buildableLots(state, meId).sort((x, y) => x.cost - y.cost)[0];
  if (spot && me.cash - spot.cost >= a.buildReserve) return { type: 'build', player: meId, lotId: spot.lotId };

  const onExchange = isOnExchange(BOARD, me.position);
  if (onExchange) {
    // Bets: cash out a winner (or a loser it has had enough of), or open a new one.
    const mine = (state.shorts ?? []).find((s) => s.player === meId);
    if (mine && (sharePrice(state, mine.ticker) < mine.entry * 0.9 || rand() < 0.15)) return { type: 'closeShort', player: meId, ticker: mine.ticker };
    if (!mine && rand() < a.bets) {
      const target = COMPANIES.map((c) => c.ticker)
        .filter((t) => state.companies[t].status === 'active' && !(state.companies[t].holdings[meId] ?? 0))
        .sort((x, y) => sharePrice(state, y) - sharePrice(state, x))[0];
      if (target && me.cash - sharePrice(state, target) * 5 >= a.cushion) return { type: 'openShort', player: meId, ticker: target, count: 5 };
    }
    // Short of cash: sell from its smallest stake.
    if (me.cash < a.cushion / 2) {
      const sell = COMPANIES.map((c) => c.ticker).filter((t) => (state.companies[t].holdings[meId] ?? 0) > 0 && state.companies[t].ceo !== meId)[0];
      if (sell) return { type: 'sellShares', player: meId, ticker: sell, count: Math.min(3, state.companies[sell].holdings[meId]!) };
    }
    // Propose a deal: buy a private lot that would finish one of its streets.
    if (rand() < a.proposes && !state.deals.some((d) => d.from === meId) && (state.dealsProposed?.[meId] ?? 0) < (state.config.dealsPerTurn ?? 3)) {
      for (const [id, l] of Object.entries(state.lots)) {
        if (!l.owner || l.owner === meId || !finishesMyStreet(state, meId, id)) continue;
        // Offer a bundle of what it values least: cash, spare shares, other lots.
        const give = buildPayment(state, meId, persona, Math.round(lotPrice(state, id) * (1.3 + rand() * 0.5)), id);
        if (give) return { type: 'proposeDeal', player: meId, to: l.owner, give, get: { cash: 0, shares: {}, lots: [id] } };
      }
    }
  }

  // Shares: on the Exchange, or at an HQ discount.
  if ((onExchange || state.hqOffer) && rand() < a.buys) {
    const picks = COMPANIES.map((c) => c.ticker)
      .filter((t) => {
        const c = state.companies[t];
        if (c.status !== 'active' || c.pool === 0 || isShort(state, meId, t)) return false;
        return !state.hqOffer || onExchange || state.hqOffer === t;
      })
      // Sharks chase the companies they could take over; others add to what they hold.
      .sort((x, y) => (state.companies[y].holdings[meId] ?? 0) - (state.companies[x].holdings[meId] ?? 0));
    const t = persona === 'wildcard' ? picks[Math.floor(rand() * picks.length)] : picks[0];
    if (t) {
      const n = Math.min(persona === 'shark' ? 5 : 3, state.companies[t].pool);
      if (me.cash - sharePrice(state, t) * n >= a.cushion) return { type: 'buyShares', player: meId, ticker: t, count: n };
    }
  }
  return end;
}
