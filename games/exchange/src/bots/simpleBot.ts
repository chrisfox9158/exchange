// A plain, readable bot: it buys what it can afford while keeping a cash cushion, bids up to
// list price, grows its companies when the CEO can afford it, and buys into companies it
// already holds while standing on the Exchange. Good enough to play full games for balance runs.

import { isOnExchange } from '../engine/board';
import { BOARD } from '../engine/boardInstance';
import { COMPANIES } from '../engine/companies';
import { buildableLots, setOf } from '../engine/buildings';
import { currentPlayer, minBid } from '../engine/game';
import { lotPrice, sharePrice } from '../engine/market';
import type { Action, GameState } from '../engine/state';

export interface BotOptions {
  /** Cash a bot tries to keep in hand. */
  cushion: number;
  /** Highest bid as a multiple of list price. */
  bidCeiling: number;
  /** A CEO builds when it would still have this much cash left. Unset: never builds. */
  buildReserve?: number;
}

export const DEFAULT_BOT: BotOptions = { cushion: 250, bidCeiling: 1.1, buildReserve: 250 };

/** The next action the game is waiting on, played the bot's way. Returns null if nobody needs to act. */
export function botAction(state: GameState, rand: () => number, opts: BotOptions = DEFAULT_BOT): Action | null {
  const ph = state.phase;
  const me = currentPlayer(state);

  switch (ph.kind) {
    case 'roll':
      return { type: 'roll', player: me.id };
    case 'move': {
      // Prefer open lots, then the Exchange, then anything.
      const score = (to: string) => {
        const sq = BOARD.squares.get(to)!;
        if (sq.kind === 'lot' && !state.lots[to]!.owner && !state.lots[to]!.company) return 3;
        if (isOnExchange(BOARD, to)) return 2;
        if (sq.kind === 'special') return 1.5;
        return rand();
      };
      const best = [...ph.options].sort((a, b) => score(b.to) - score(a.to))[0]!;
      return { type: 'move', player: me.id, to: best.to };
    }
    case 'buy-lot':
      return { type: me.cash - ph.price >= opts.cushion ? 'buyLot' : 'declineLot', player: me.id };
    case 'auction':
    case 'fire-sale': {
      const value = ph.kind === 'fire-sale' || ph.item.kind === 'lot'
        ? lotPrice(state, ph.kind === 'fire-sale' ? ph.lots[0]! : (ph.item as { lotId: string }).lotId)
        : ph.item.shares * sharePrice(state, ph.item.ticker);
      const next = minBid(state);
      const bidders = state.turnOrder.filter((id) => {
        const p = state.players[id]!;
        return !p.out && !p.inHolding && id !== ph.highBidder && (ph.kind !== 'fire-sale' || id !== ph.player) && p.cash - next >= opts.cushion && next <= value * opts.bidCeiling;
      });
      if (bidders.length > 0 && rand() < 0.7) return { type: 'bid', player: bidders[Math.floor(rand() * bidders.length)]!, amount: next };
      return { type: 'closeAuction' };
    }
    case 'company-offer': {
      const ceo = state.players[ph.ceo]!;
      // Finishing a street (the company owns the other two) is worth dipping deeper for: it unlocks building.
      const finishes = setOf(ph.lotId).every((id) => id === ph.lotId || state.lots[id]!.company === ph.ticker);
      const ok = ceo.cash - ph.price * (state.config.ceoFundingShare ?? 1) >= (finishes ? opts.cushion / 2 : opts.cushion);
      // A buyout offer is capped at the CEO's cash; with nothing to offer, decline.
      const offer = Math.min(Math.round(lotPrice(state, ph.lotId) * 1.5), Math.max(0, ceo.cash));
      const canPay = ph.move !== 'buyout' || offer > 0;
      return { type: 'companyDecision', player: ph.ceo, accept: ok && canPay, offer };
    }
    case 'founders': {
      const open = ph.offers.find((o) => ph.answers[o.lotId] === undefined);
      return open ? { type: 'founderChoice', player: open.owner, lotId: open.lotId, join: rand() < 0.65 } : { type: 'closeFounders' };
    }
    case 'join-offer':
      return { type: 'respondJoin', player: ph.owner, join: rand() < 0.7 };
    case 'buyout-offer':
      return { type: 'respondBuyout', player: ph.owner, accept: ph.amount >= lotPrice(state, ph.lotId) * 2 };
    case 'buyout-force':
      return { type: 'forceBuyout', player: ph.ceo, pay: state.players[ph.ceo]!.cash - ph.amount >= opts.cushion };
    case 'vote':
      return { type: 'closeVote' };
    case 'end-turn': {
      // Keep stakes alive when offered.
      const rights = state.rights.find((r) => r.holder === me.id && me.cash - r.shares * r.price >= opts.cushion);
      if (rights) return { type: 'acceptRights', player: me.id, offerId: rights.id };
      // A CEO with spare cash builds up a whole street, cheapest level first.
      if (opts.buildReserve !== undefined) {
        const spot = buildableLots(state, me.id).sort((x, y) => x.cost - y.cost)[0];
        if (spot && me.cash - spot.cost >= opts.buildReserve) return { type: 'build', player: me.id, lotId: spot.lotId };
      }
      // Now and then, bet against a company it has no stake in, or cash out a bet.
      if (isOnExchange(BOARD, me.position)) {
        const mine = (state.shorts ?? []).find((s) => s.player === me.id);
        if (mine && rand() < 0.3) return { type: 'closeShort', player: me.id, ticker: mine.ticker };
        if (!mine && rand() < 0.15) {
          const target = COMPANIES.find((c) => state.companies[c.ticker].status === 'active' && !(state.companies[c.ticker].holdings[me.id] ?? 0));
          if (target && me.cash - sharePrice(state, target.ticker) * 5 >= opts.cushion) return { type: 'openShort', player: me.id, ticker: target.ticker, count: 5 };
        }
      }
      if (isOnExchange(BOARD, me.position) || state.hqOffer) {
        for (const { ticker } of COMPANIES) {
          const c = state.companies[ticker];
          if (c.status !== 'active' || c.pool === 0) continue;
          if ((state.shorts ?? []).some((x) => x.player === me.id && x.ticker === ticker)) continue;
          if (state.hqOffer && state.hqOffer !== ticker && !isOnExchange(BOARD, me.position)) continue;
          const price = sharePrice(state, ticker);
          if (me.cash - price * 3 >= opts.cushion * 2 && rand() < 0.5) {
            return { type: 'buyShares', player: me.id, ticker, count: Math.min(3, c.pool) };
          }
        }
      }
      return { type: 'endTurn', player: me.id };
    }
    case 'game-over':
      return null;
  }
}
