// The rules engine's front door: createGame() starts a game, apply() takes an action and
// returns the next state plus what happened. apply() never mutates its input and never
// touches the network or the screen, so the host, the tests and the balance bots all run
// the exact same rules.

import { build } from './buildings';
import { roundMilestones } from './milestones';
import { EXCHANGE_ID, getSquare, isOnExchange } from './board';
import { BOARD } from './boardInstance';
import { COMPANIES, type Ticker } from './companies';
import { DEFAULT_CONFIG, type Config } from './config';
import { dollars } from './money';
import {
  checkIpo,
  companyLotIds,
  companyStage,
  companyToll,
  hqToll,
  largestHolder,
  lotPrice,
  lotToll,
  moveSentiment,
  netWorth,
  newCompanyState,
  exchangeIncomeFor,
  freeMoneyLeft,
  isImmune,
  tollShare,
  baseEarnings,
  launchIpo,
  sharesForLot,
  openingBid,
  payShareholders,
  refreshCeo,
  sharePrice,
  stake,
  type Ctx,
  orderTotal,
} from './market';
import { acquireLot, frontierCompanyFor, hqController, joinLot } from './expansion';
import { drawCard, freshDeck } from './cards';
import { cancelDeal, checkSide, cleanSide, counterDeal, hand, isEmpty, proposeDeal, respondDeal, sideValue } from './deals';
import { bankrupt, holdsShares, marginCall, privateLots, settleDebts } from './debts';
import { marketDrift, setupVariety } from './variety';
import { adjustToll, expireLaps, lapActive, noEffects } from './effects';
import { owe, pay, payCompany } from './money';
import { autoCloseVote, resolveVote, startVote } from './votes';
import { moveOptions } from './movement';
import { rollDie } from './rng';
import { GameError, type Action, type DealSide, type GameEvent, type GameState, type Phase, type PlayerState, type Short, type Trade, SAVE_VERSION } from './state';

export { BOARD } from './boardInstance';
export { lotPrice, lotToll, sharePrice, companyToll, stake } from './market';

export interface NewPlayer {
  id: string;
  name: string;
  piece?: string;
  /** A computer seat's attitude. */
  cpu?: string;
}

export function createGame(players: NewPlayer[], seed: number, config: Config = DEFAULT_CONFIG): GameState {
  if (players.length < 3 || players.length > 8) throw new GameError('Exchange takes 3 to 8 players');
  const ids = new Set(players.map((p) => p.id));
  if (ids.size !== players.length) throw new GameError('Player ids must be unique');

  const lots: GameState['lots'] = {};
  for (const s of BOARD.squares.values()) if (s.kind === 'lot') lots[s.id] = { owner: null, company: null };

  const companies = {} as GameState['companies'];
  for (const c of COMPANIES) companies[c.ticker] = newCompanyState(c.ticker);

  const playerStates: Record<string, PlayerState> = {};
  for (const p of players) {
    playerStates[p.id] = {
      id: p.id,
      name: p.name,
      cash: config.startingCash,
      position: EXCHANGE_ID,
      cameFrom: null,
      debts: [],
      inHolding: false,
      out: false,
      ...(p.piece ? { piece: p.piece } : {}),
      ...(p.cpu ? { cpu: p.cpu } : {}),
    };
  }

  const state: GameState = {
    version: SAVE_VERSION,
    config,
    seed: seed | 0,
    gameId: `g${seed | 0}`,
    round: 1,
    turnOrder: players.map((p) => p.id),
    current: 0,
    players: playerStates,
    lots,
    companies,
    phase: { kind: 'roll' },
    hqOffer: null,
    rights: [],
    deals: [],
    decks: { daily: [], newsflash: [] },
    effects: noEffects(),
    nextId: 1,
  };
  setupVariety(state);
  state.decks.daily = freshDeck(state, 'daily');
  state.decks.newsflash = freshDeck(state, 'newsflash');
  return state;
}

export function currentPlayer(state: GameState): PlayerState {
  return state.players[state.turnOrder[state.current]!]!;
}

export interface ApplyResult {
  state: GameState;
  events: GameEvent[];
}

export function apply(prev: GameState, action: Action): ApplyResult {
  const state = structuredClone(prev);
  const events: GameEvent[] = [];
  const ctx: Ctx = { state, events };

  switch (action.type) {
    case 'roll': {
      const player = requireTurn(state, action.player, 'roll');
      const a = rollDie(state.seed);
      const b = rollDie(a.seed);
      state.seed = b.seed;
      const dice: [number, number] = [a.die, b.die];
      state.doubles = a.die === b.die;
      events.push({ kind: 'rolled', player: player.id, dice });
      const options = moveOptions(BOARD, player.position, player.cameFrom, a.die + b.die);
      if (options.length === 1) moveTo(ctx, player.id, options[0]!.to, options);
      else state.phase = { kind: 'move', dice, options };
      break;
    }

    case 'move': {
      requireTurn(state, action.player, 'move');
      const phase = state.phase as Extract<Phase, { kind: 'move' }>;
      moveTo(ctx, action.player, action.to, phase.options);
      break;
    }

    case 'buyLot': {
      const player = requireTurn(state, action.player, 'buy-lot');
      const phase = state.phase as Extract<Phase, { kind: 'buy-lot' }>;
      if (player.cash < phase.price) throw new GameError('Not enough cash');
      player.cash -= phase.price;
      state.lots[phase.lotId]!.owner = player.id;
      events.push({ kind: 'bought-lot', player: player.id, lotId: phase.lotId, price: phase.price });
      state.phase = { kind: 'end-turn' };
      checkIpo(ctx, phase.lotId);
      break;
    }

    case 'declineLot': {
      requireTurn(state, action.player, 'buy-lot');
      const phase = state.phase as Extract<Phase, { kind: 'buy-lot' }>;
      openLotAuction(ctx, phase.lotId);
      break;
    }

    case 'bid': {
      if (state.phase.kind !== 'auction' && state.phase.kind !== 'fire-sale') throw new GameError('No auction is running');
      const player = requirePlayer(state, action.player);
      if (player.out || player.inHolding) throw new GameError('You can’t bid right now');
      if (state.phase.kind === 'fire-sale' && state.phase.player === player.id) throw new GameError('You can’t bid on your own fire sale');
      if (state.phase.kind === 'auction' && state.phase.item.kind === 'ipo' && isShort(state, player.id, state.phase.item.ticker))
        throw new GameError('Cash out your bet against it before buying in');
      const min = minBid(state);
      if (!Number.isInteger(action.amount) || action.amount < min) throw new GameError(`Bid at least ${dollars(min)}`);
      if (action.amount > player.cash) throw new GameError('You can’t bid more than your cash');
      state.phase.highBid = action.amount;
      state.phase.highBidder = player.id;
      events.push({ kind: 'bid', player: player.id, amount: action.amount });
      break;
    }

    case 'closeAuction': {
      if (state.phase.kind === 'fire-sale') {
        closeFireSaleLot(ctx, state.phase);
        break;
      }
      if (state.phase.kind !== 'auction') throw new GameError('No auction is running');
      closeAuction(ctx, state.phase);
      break;
    }

    case 'buyShares': {
      const player = requireTurn(state, action.player, 'end-turn');
      const c = state.companies[action.ticker];
      if (!c || c.status !== 'active') throw new GameError('That company isn’t trading');
      const discount = state.hqOffer === action.ticker;
      if (!discount && !isOnExchange(BOARD, player.position)) throw new GameError('Shares are bought on the Exchange');
      if (!discount && lapActive(state, 'trading-halt')) throw new GameError('Trading is halted this round');
      requireCount(action.count);
      if (isShort(state, player.id, action.ticker)) throw new GameError('Cash out your bet against it before buying in');
      if (action.count > c.pool) throw new GameError(`Only ${c.pool} shares are for sale`);
      const cost = orderTotal(state, action.ticker, action.count, 'buy', discount ? state.config.hqDiscount : 0);
      const price = Math.round((cost / action.count) * 10) / 10;
      if (cost > player.cash) throw new GameError('Not enough cash');
      player.cash -= cost;
      c.pool -= action.count;
      c.holdings[player.id] = (c.holdings[player.id] ?? 0) + action.count;
      moveSentiment(state, action.ticker, action.count);
      events.push({ kind: 'shares-bought', player: player.id, ticker: action.ticker, count: action.count, price, discount });
      logTrade(state, { round: state.round, player: player.id, ticker: action.ticker, side: 'buy', count: action.count, total: cost });
      refreshCeo(ctx, action.ticker);
      break;
    }

    case 'sellShares': {
      const player = requireTurn(state, action.player, 'end-turn');
      if (!isOnExchange(BOARD, player.position)) throw new GameError('Shares are sold on the Exchange');
      if (lapActive(state, 'trading-halt')) throw new GameError('Trading is halted this round');
      sellShares(ctx, player, action.ticker, action.count);
      break;
    }

    case 'openShort': {
      const player = requireTurn(state, action.player, 'end-turn');
      if (!isOnExchange(BOARD, player.position)) throw new GameError('Bets are placed on the Exchange');
      if (lapActive(state, 'trading-halt')) throw new GameError('Trading is halted this round');
      const c = state.companies[action.ticker];
      if (!c || c.status !== 'active') throw new GameError('That company isn’t trading');
      // No betting against a company you own part of.
      if ((c.holdings[player.id] ?? 0) > 0) throw new GameError('You can’t bet against a company you own shares in');
      requireCount(action.count);
      const shorts = (state.shorts ??= []);
      const open = shorts.find((s) => s.player === player.id && s.ticker === action.ticker);
      const already = open?.shares ?? 0;
      const max = state.config.shorts?.maxShares ?? 10;
      if (already + action.count > max) throw new GameError(`You can bet against at most ${max} shares of a company`);
      const price = sharePrice(state, action.ticker);
      const needed = Math.round((already + action.count) * price * (state.config.shorts?.collateral ?? 0.5));
      if (player.cash < needed) throw new GameError(`You need ${dollars(needed)} in cash to cover that bet`);
      if (open) {
        open.entry = Math.round(((open.entry * open.shares + price * action.count) / (open.shares + action.count)) * 10) / 10;
        open.shares += action.count;
      } else shorts.push({ player: player.id, ticker: action.ticker, shares: action.count, entry: price });
      moveSentiment(state, action.ticker, -action.count);
      events.push({ kind: 'short-opened', player: player.id, ticker: action.ticker, shares: action.count, price });
      break;
    }

    case 'closeShort': {
      const player = requireTurn(state, action.player, 'end-turn');
      if (!isOnExchange(BOARD, player.position)) throw new GameError('Bets are closed on the Exchange');
      const open = (state.shorts ?? []).find((s) => s.player === player.id && s.ticker === action.ticker);
      if (!open) throw new GameError('You have no bet against that company');
      settleShort(ctx, open, false);
      moveSentiment(state, action.ticker, open.shares);
      break;
    }

    case 'build': {
      const player = requirePlayer(state, action.player);
      if (currentPlayer(state).id !== player.id) throw new GameError('You can only build on your turn');
      if (state.phase.kind !== 'roll' && state.phase.kind !== 'end-turn') throw new GameError('You can’t build right now');
      build(ctx, player.id, action.lotId);
      break;
    }

    case 'callVote': {
      const player = requirePlayer(state, action.player);
      if (currentPlayer(state).id !== player.id) throw new GameError('You can only call a vote on your turn');
      if (state.phase.kind !== 'roll' && state.phase.kind !== 'end-turn') throw new GameError('You can’t call a vote right now');
      const c = state.companies[action.ticker];
      if (!c || c.status !== 'active') throw new GameError('That company isn’t trading');
      const challenger = requirePlayer(state, action.challenger);
      if (challenger.out) throw new GameError('That player is out');
      if (c.ceo === challenger.id) throw new GameError('They already run it');
      if ((c.holdings[player.id] ?? 0) === 0) throw new GameError('Only shareholders can call a vote');
      const maxVotes = state.config.votesPerTurn ?? 3;
      if ((state.votesCalled ?? 0) >= maxVotes) throw new GameError(`You’ve called ${maxVotes} votes this turn`);
      state.votesCalled = (state.votesCalled ?? 0) + 1;
      startVote(ctx, action.ticker, challenger.id, player.id, state.phase.kind);
      break;
    }

    case 'castVote': {
      if (state.phase.kind !== 'vote') throw new GameError('No vote is running');
      const c = state.companies[state.phase.ticker];
      if ((c.holdings[action.player] ?? 0) === 0) throw new GameError('Only shareholders vote');
      state.phase.votes[action.player] = action.forChallenger;
      autoCloseVote(ctx);
      break;
    }

    case 'closeVote': {
      if (state.phase.kind !== 'vote') throw new GameError('No vote is running');
      resolveVote(ctx, state.phase);
      break;
    }

    case 'squeezeOut': {
      const player = requirePlayer(state, action.player);
      if (currentPlayer(state).id !== player.id) throw new GameError('Only on your turn');
      if (state.phase.kind !== 'roll' && state.phase.kind !== 'end-turn') throw new GameError('Not right now');
      const c = state.companies[action.ticker];
      if (!c || c.status !== 'active') throw new GameError('That company isn’t trading');
      if ((c.holdings[player.id] ?? 0) * 2 <= c.totalShares) throw new GameError('Full holding takes more than half of all shares');
      const price = sharePrice(state, action.ticker);
      const others = Object.entries(c.holdings).filter(([pid, n]) => pid !== player.id && n > 0);
      const cost = others.reduce((sum, [, n]) => sum + n * price, 0);
      if (cost > player.cash) throw new GameError(`Buying everyone out costs ${dollars(cost)}`);
      for (const [pid, n] of others) {
        player.cash -= n * price;
        state.players[pid]!.cash += n * price;
        c.holdings[player.id]! += n;
        c.holdings[pid] = 0;
      }
      c.ceo = player.id;
      events.push({ kind: 'squeeze-out', ticker: action.ticker, player: player.id, paid: cost });
      break;
    }

    case 'companyDecision': {
      if (state.phase.kind !== 'company-offer') throw new GameError('Nothing to decide');
      const ph = state.phase;
      if (action.player !== ph.ceo) throw new GameError('Only the CEO decides');
      const ceo = state.players[ph.ceo]!;
      const lander = state.players[ph.lander]!;
      if (!action.accept) {
        events.push({ kind: 'company-declined', move: ph.move, ticker: ph.ticker, lotId: ph.lotId, ceo: ph.ceo });
        // The lander is on their own: buy it themselves, or pay the toll.
        if (ph.move === 'expand') offerLotToLander(ctx, lander, ph.lotId);
        else chargeLotToll(ctx, lander, ph.lotId);
        break;
      }
      if (ph.move === 'buyout') {
        const owner = state.lots[ph.lotId]!.owner!;
        // The offer can be any mix of the CEO's cash, shares and private lots (a plain number is cash).
        const offer = cleanSide(action.package ?? { cash: action.offer ?? 0, shares: {}, lots: [] });
        if (isEmpty(offer)) throw new GameError('Name an offer for the owner');
        if (offer.lots.includes(ph.lotId)) throw new GameError('That’s the lot you’re buying');
        if (offer.cash > ceo.cash) throw new GameError('You can’t offer more than your cash');
        checkSide(state, ceo, offer);
        const amount = sideValue(state, offer);
        state.phase = { kind: 'buyout-offer', ticker: ph.ticker, lotId: ph.lotId, lander: ph.lander, ceo: ph.ceo, owner, amount, offer };
        events.push({ kind: 'buyout-offered', ticker: ph.ticker, lotId: ph.lotId, owner, amount, offer });
        break;
      }
      const share = Math.round(ph.price * (state.config.ceoFundingShare ?? 1));
      if (ceo.cash < share) throw new GameError(`That costs you ${dollars(share)}`);
      state.phase = { kind: 'end-turn' };
      if (ph.move === 'capture') {
        // The rival's shareholders are paid for the land they lose.
        const rival = state.lots[ph.lotId]!.company!;
        payShareholders(ctx, rival, ph.price);
      }
      acquireLot(ctx, ph.ticker, ph.lotId, ph.price, ph.move);
      break;
    }

    case 'founderChoice': {
      if (state.phase.kind !== 'founders') throw new GameError('No IPO is waiting on founders');
      const ph = state.phase;
      const offer = ph.offers.find((o) => o.lotId === action.lotId);
      if (!offer || offer.owner !== action.player) throw new GameError('That isn’t your lot to decide');
      if (ph.answers[action.lotId] !== undefined) throw new GameError('You already decided on that lot');
      ph.answers[action.lotId] = action.join;
      events.push({ kind: 'founder-choice', ticker: ph.ticker, lotId: action.lotId, owner: action.player, join: action.join });
      if (ph.offers.every((o) => ph.answers[o.lotId] !== undefined)) finishFounders(ctx, ph);
      break;
    }

    case 'closeFounders': {
      if (state.phase.kind !== 'founders') throw new GameError('No IPO is waiting on founders');
      finishFounders(ctx, state.phase);
      break;
    }

    case 'respondJoin': {
      if (state.phase.kind !== 'join-offer') throw new GameError('Nothing to answer');
      const ph = state.phase;
      if (action.player !== ph.owner) throw new GameError('Only the owner decides');
      state.phase = { kind: 'end-turn' };
      if (action.join) {
        joinLot(ctx, ph.ticker, ph.lotId);
        break;
      }
      events.push({ kind: 'join-declined', ticker: ph.ticker, lotId: ph.lotId, owner: ph.owner });
      if (ph.lander !== ph.owner) chargeLotToll(ctx, state.players[ph.lander]!, ph.lotId);
      // Kept by the owner who landed on it: the usual rent for checking on your own property.
      else bonus(ctx, state.players[ph.owner]!, Math.round(lotToll(state, ph.lotId) * (state.config.landing?.ownLotRent ?? 0)), 'own-lot', ph.lotId);
      break;
    }

    case 'respondBuyout': {
      if (state.phase.kind !== 'buyout-offer') throw new GameError('No offer to answer');
      const ph = state.phase;
      if (action.player !== ph.owner) throw new GameError('Only the owner answers');
      if (action.accept) {
        payForLot(ctx, ph.ceo, ph.owner, ph.offer ?? { cash: ph.amount, shares: {}, lots: [] }, ph.ticker, ph.lotId);
        break;
      }
      const forced = lotPrice(state, ph.lotId) * state.config.buyoutMultiple;
      events.push({ kind: 'buyout-rejected', ticker: ph.ticker, lotId: ph.lotId, owner: ph.owner });
      state.phase = { kind: 'buyout-force', ticker: ph.ticker, lotId: ph.lotId, lander: ph.lander, ceo: ph.ceo, owner: ph.owner, amount: forced };
      break;
    }

    case 'forceBuyout': {
      if (state.phase.kind !== 'buyout-force') throw new GameError('Nothing to decide');
      const ph = state.phase;
      if (action.player !== ph.ceo) throw new GameError('Only the CEO decides');
      if (!action.pay) {
        events.push({ kind: 'company-declined', move: 'buyout', ticker: ph.ticker, lotId: ph.lotId, ceo: ph.ceo });
        chargeLotToll(ctx, state.players[ph.lander]!, ph.lotId);
        break;
      }
      // The forced price can be paid in any mix of cash, shares and lots worth at least as much.
      const pay = cleanSide(action.with ?? { cash: ph.amount, shares: {}, lots: [] });
      if (pay.lots.includes(ph.lotId)) throw new GameError('That’s the lot you’re buying');
      checkSide(state, state.players[ph.ceo]!, pay);
      if (sideValue(state, pay) < ph.amount) throw new GameError(`That’s worth less than ${dollars(ph.amount)}`);
      payForLot(ctx, ph.ceo, ph.owner, pay, ph.ticker, ph.lotId);
      break;
    }

    case 'acceptRights': {
      const offer = state.rights.find((r) => r.id === action.offerId);
      if (!offer || offer.holder !== action.player) throw new GameError('That offer isn’t open');
      const holder = requirePlayer(state, action.player);
      const c = state.companies[offer.ticker];
      const fromHeld = c.holdings[offer.from] ?? 0;
      const shares = Math.min(offer.shares, fromHeld);
      const cost = shares * offer.price;
      if (shares < 1) throw new GameError('Those shares are gone');
      if (cost > holder.cash) throw new GameError('Not enough cash');
      holder.cash -= cost;
      state.players[offer.from]!.cash += cost;
      c.holdings[offer.from] = fromHeld - shares;
      c.holdings[holder.id] = (c.holdings[holder.id] ?? 0) + shares;
      state.rights = state.rights.filter((r) => r.id !== offer.id);
      events.push({ kind: 'rights-taken', player: holder.id, ticker: offer.ticker, shares, price: offer.price });
      refreshCeo(ctx, offer.ticker);
      break;
    }

    case 'proposeDeal': {
      const maxDeals = state.config.dealsPerTurn ?? 3;
      const made = state.dealsProposed?.[action.player] ?? 0;
      if (made >= maxDeals) throw new GameError(`You’ve made ${maxDeals} offers this turn`);
      proposeDeal(ctx, requirePlayer(state, action.player), requirePlayer(state, action.to), action.give, action.get);
      state.dealsProposed = { ...state.dealsProposed, [action.player]: made + 1 };
      break;
    }

    case 'counterDeal': {
      const maxDeals = state.config.dealsPerTurn ?? 3;
      const made = state.dealsProposed?.[action.player] ?? 0;
      if (made >= maxDeals) throw new GameError(`You’ve made ${maxDeals} offers this turn`);
      counterDeal(ctx, requirePlayer(state, action.player), action.dealId, action.give, action.get);
      state.dealsProposed = { ...state.dealsProposed, [action.player]: made + 1 };
      break;
    }

    case 'respondDeal': {
      respondDeal(ctx, requirePlayer(state, action.player), action.dealId, action.accept);
      break;
    }

    case 'cancelDeal': {
      cancelDeal(ctx, requirePlayer(state, action.player), action.dealId);
      break;
    }

    case 'skipTurn': {
      // The host moves a stalled game on: the current player's turn ends where it stands.
      if (!['roll', 'move', 'end-turn'].includes(state.phase.kind)) throw new GameError('Answer the open question first');
      state.hqOffer = null;
      state.doubles = false;
      state.rights = [];
      state.phase = { kind: 'end-turn' };
      events.push({ kind: 'turn-skipped', player: state.turnOrder[state.current]! });
      advanceTurn(ctx);
      break;
    }

    case 'endTurn': {
      const player = requireTurn(state, action.player, 'end-turn');
      state.hqOffer = null;
      // Doubles: roll again, as many times as the dice allow. Rights offers stay open, since the turn goes on.
      if (state.doubles && !player.inHolding && !player.out) {
        state.doubles = false;
        state.phase = { kind: 'roll' };
        events.push({ kind: 'doubles', player: player.id });
        break;
      }
      state.doubles = false;
      state.rights = [];
      advanceTurn(ctx);
      break;
    }

    default: {
      const never: never = action;
      throw new GameError(`Unknown action ${(never as { type: string }).type}`);
    }
  }

  // Money that reaches a player in Holding (a dividend, a toll, earnings) goes straight to what
  // they owe: a held player never sits on cash while in debt.
  for (const p of Object.values(state.players)) if (p.inHolding && !p.out && p.cash > 0) settleDebts(ctx, p);
  checkEnding(ctx);
  recordStats(state, events);
  return { state, events };
}

/** Notes what the post-game summary will want: worth by round, the biggest moments, who ran what. */
function recordStats(state: GameState, events: GameEvent[]) {
  const st = (state.stats ??= { worth: [], ceoRounds: {}, mergers: [], outs: [] });
  const live = () => state.turnOrder.filter((id) => !state.players[id]!.out);
  const snapshot = (round: number) => {
    const values: Record<string, number> = {};
    for (const id of live()) values[id] = Math.round(netWorth(state, id));
    st.worth = [...st.worth.filter((w) => w.round !== round), { round, values }];
  };
  if (st.worth.length === 0) snapshot(0);
  for (const e of events) {
    if (e.kind === 'toll' || e.kind === 'company-toll') {
      if (!st.bigToll || e.amount > st.bigToll.amount)
        st.bigToll = { player: e.player, to: e.kind === 'toll' ? e.owner : e.ticker, amount: e.amount, square: e.kind === 'toll' ? e.lotId : e.square, round: state.round };
    } else if (e.kind === 'auction-won') {
      const what = e.item.kind === 'lot' ? e.item.lotId : `${e.item.shares} ${e.item.ticker}`;
      if (!st.bigWin || e.price > st.bigWin.price) st.bigWin = { player: e.player, price: e.price, what, round: state.round };
    } else if (e.kind === 'takeover') {
      st.mergers.push({ round: state.round, acquirer: e.acquirer, target: e.target });
    } else if (e.kind === 'bankrupt') {
      if (!st.outs.some((o) => o.player === e.player)) st.outs.push({ player: e.player, round: state.round });
    } else if (e.kind === 'round') {
      // The round just finished: everyone's worth, and a round's credit to each sitting CEO.
      snapshot(e.round - 1);
      const ceos = new Set(Object.values(state.companies).flatMap((c) => (c.status === 'active' && c.ceo ? [c.ceo] : [])));
      for (const id of ceos) st.ceoRounds[id] = (st.ceoRounds[id] ?? 0) + 1;
    } else if (e.kind === 'game-over') {
      snapshot(state.round);
    }
  }
}

// ---------------------------------------------------------------------------

function requirePlayer(state: GameState, id: string): PlayerState {
  const p = state.players[id];
  if (!p) throw new GameError(`Unknown player ${id}`);
  return p;
}

function requireTurn(state: GameState, id: string, phase: Phase['kind']): PlayerState {
  const player = requirePlayer(state, id);
  if (currentPlayer(state).id !== id) throw new GameError('It isn’t your turn');
  if (state.phase.kind !== phase) throw new GameError(`You can’t do that now (${state.phase.kind})`);
  return player;
}

function requireCount(n: number) {
  if (!Number.isInteger(n) || n < 1) throw new GameError('Pick at least one share');
}

function moveTo(ctx: Ctx, playerId: string, to: string, options: { to: string; path: string[]; cameFrom: string }[]) {
  const { state, events } = ctx;
  const choice = options.find((o) => o.to === to);
  if (!choice) throw new GameError('You can’t move there');
  const player = state.players[playerId]!;
  player.position = choice.to;
  player.cameFrom = choice.cameFrom;
  events.push({ kind: 'moved', player: playerId, to: choice.to, path: choice.path });

  // Like passing Go: landing on or passing through the Exchange's center tile pays out.
  const passes = choice.path.filter((id) => id === EXCHANGE_ID).length;
  if (passes > 0) {
    const amount = passes * exchangeIncomeFor(state);
    player.cash += amount;
    events.push({ kind: 'income', player: playerId, amount });
  }

  land(ctx, player);
}

function land(ctx: Ctx, player: PlayerState) {
  const { state } = ctx;
  const square = getSquare(BOARD, player.position);
  state.phase = { kind: 'end-turn' };

  if (square.kind === 'zone') {
    bonus(ctx, player, state.config.landing?.tradingDesk ?? 0, 'trading-desk', square.id);
    return;
  }

  if (square.kind === 'lot') {
    const lot = state.lots[square.id]!;
    if (lot.owner === player.id) {
      // Your own lot on a company's frontier, and you're a shareholder: you may sell it in.
      const ticker = frontierCompanyFor(state, square.id, player.id);
      if (ticker) {
        const shares = sharesForLot(state, ticker, square.id);
        state.phase = { kind: 'join-offer', ticker, lotId: square.id, owner: player.id, lander: player.id, shares };
        ctx.events.push({ kind: 'join-offered', ticker, lotId: square.id, owner: player.id, shares });
        return;
      }
      // Checking on your own property: a little rent from the bank.
      bonus(ctx, player, Math.round(lotToll(state, square.id) * (state.config.landing?.ownLotRent ?? 0)), 'own-lot', square.id);
      return;
    }

    // A shareholder on their company's frontier: the CEO gets first call.
    const ticker = frontierCompanyFor(state, square.id, player.id);
    if (ticker) {
      const ownerIsShareholder = lot.owner !== null && (state.companies[ticker].holdings[lot.owner] ?? 0) > 0;
      if (ownerIsShareholder) {
        // A shareholder's lot: it's theirs to sell into the company or keep.
        const owner = lot.owner!;
        const shares = sharesForLot(state, ticker, square.id);
        state.phase = { kind: 'join-offer', ticker, lotId: square.id, owner, lander: player.id, shares };
        ctx.events.push({ kind: 'join-offered', ticker, lotId: square.id, owner, shares });
        return;
      }
      const move = lot.company ? 'capture' : lot.owner ? 'buyout' : 'expand';
      const base = lotPrice(state, square.id);
      const price = move === 'capture' ? base * (state.effects.captureMultiple ?? state.config.captureMultiple) : base;
      const ceo = state.companies[ticker].ceo!;
      state.phase = { kind: 'company-offer', move, ticker, lotId: square.id, lander: player.id, ceo, price };
      ctx.events.push({ kind: 'company-offer', move, ticker, lotId: square.id, lander: player.id, ceo, price });
      return;
    }

    if (lot.owner === null && lot.company === null) {
      offerLotToLander(ctx, player, square.id);
      return;
    }
    chargeLotToll(ctx, player, square.id);
    return;
  }

  if (square.kind === 'hq') {
    const ticker = hqController(state, square.company);
    if (!ticker) return; // A dormant HQ is just an intersection.
    const c = state.companies[ticker];
    if ((c.holdings[player.id] ?? 0) > 0) {
      state.hqOffer = ticker; // Shareholders may buy at a discount here.
      return;
    }
    const amount = adjustToll(state, hqToll(state, ticker), ticker);
    if (amount > 0) {
      const event = { kind: 'company-toll' as const, player: player.id, ticker, square: square.id, amount, paid: {} };
      ctx.events.push(event);
      event.paid = payCompany(ctx, player, ticker, amount);
    }
    return;
  }

  if (square.kind === 'special') drawCard(ctx, square.deck, player);
}

/** A landing reward from the bank. */
function bonus(ctx: Ctx, player: PlayerState, full: number, why: 'own-lot' | 'site-visit' | 'trading-desk', square: string, ticker?: Ticker) {
  // Landing rewards fade out with the rest of the free money.
  const amount = Math.round(full * freeMoneyLeft(ctx.state));
  if (amount <= 0) return;
  player.cash += amount;
  ctx.events.push({ kind: 'landing-bonus', player: player.id, amount, why, square, ...(ticker ? { ticker } : {}) });
}

/** An open lot nobody's company claimed: the lander may buy it, or it goes to auction. */
function offerLotToLander(ctx: Ctx, player: PlayerState, lotId: string) {
  const price = lotPrice(ctx.state, lotId);
  if (player.cash >= price) ctx.state.phase = { kind: 'buy-lot', lotId, price };
  else openLotAuction(ctx, lotId);
}

function openLotAuction(ctx: Ctx, lotId: string) {
  const item = { kind: 'lot' as const, lotId };
  ctx.state.phase = { kind: 'auction', item, highBid: 0, highBidder: null, opening: openingBid(ctx.state, item) };
  ctx.events.push({ kind: 'auction-opened', item });
}

/** The toll for landing on someone else's lot, private or company. */
function chargeLotToll(ctx: Ctx, player: PlayerState, lotId: string) {
  const { state, events } = ctx;
  const lot = state.lots[lotId]!;
  state.phase = { kind: 'end-turn' };
  if (lot.company) {
    const c = state.companies[lot.company];
    if (isImmune(state, c, player.id)) {
      events.push({ kind: 'immune', player: player.id, ticker: lot.company });
      // A site visit: a big shareholder on their own company's land collects a bonus.
      bonus(ctx, player, Math.round(lotToll(state, lotId) * (state.config.landing?.siteVisit ?? 0)), 'site-visit', lotId, lot.company);
      return;
    }
    const share = tollShare(state, c, player.id);
    const amount = Math.round(adjustToll(state, companyToll(state, lot.company, lotId), lot.company) * share);
    if (amount === 0) return;
    const event = { kind: 'company-toll' as const, player: player.id, ticker: lot.company, square: lotId, amount, paid: {}, ...(share < 1 ? (state.config.tollBreaks ? { share } : { half: true }) : {}) };
    events.push(event);
    event.paid = payCompany(ctx, player, lot.company, amount);
    return;
  }
  if (lot.owner && lot.owner !== player.id) {
    const amount = adjustToll(state, lotToll(state, lotId), null);
    if (amount === 0) return;
    events.push({ kind: 'toll', player: player.id, owner: lot.owner, lotId, amount });
    pay(ctx, player, lot.owner, amount);
  }
}

/** Every founder has answered (or time ran out): the company goes public with the lots offered in. */
function finishFounders(ctx: Ctx, ph: Extract<Phase, { kind: 'founders' }>) {
  const joined = ph.offers.filter((o) => ph.answers[o.lotId] === true && ctx.state.lots[o.lotId]!.owner === o.owner).map((o) => o.lotId);
  launchIpo(ctx, ph.ticker, joined);
}

/**
 * A CEO buys a holdout's lot for the company with any mix of cash, shares and lots. The owner gets
 * the bundle; the company takes the lot. Cash is funded as usual (the CEO's share, the market the
 * rest); shares and lots come from the CEO's own pocket, and the company repays them at today's
 * value, so either way the CEO ends up funding their share and getting new shares for it.
 */
function payForLot(ctx: Ctx, ceoId: string, ownerId: string, pay: DealSide, ticker: Ticker, lotId: string) {
  const { state } = ctx;
  const ceo = state.players[ceoId]!;
  const owner = state.players[ownerId]!;
  const goods = { cash: 0, shares: pay.shares, lots: pay.lots };
  const goodsValue = sideValue(state, goods);
  const total = pay.cash + goodsValue;
  const ceoShare = Math.round(total * (state.config.ceoFundingShare ?? 1));
  if (ceo.cash + goodsValue < ceoShare) throw new GameError(`Your share of that is ${dollars(ceoShare)}`);
  checkSide(state, ceo, goods);
  hand(ctx, ceo, owner, goods);
  ceo.cash += goodsValue;
  owner.cash += pay.cash;
  state.phase = { kind: 'end-turn' };
  acquireLot(ctx, ticker, lotId, total, 'buyout');
}

/** True when this player has an open bet against the company. */
export function isShort(state: GameState, playerId: string, ticker: Ticker): boolean {
  return (state.shorts ?? []).some((s) => s.player === playerId && s.ticker === ticker);
}

/** The lowest bid the current auction will take right now. */
export function minBid(state: GameState): number {
  const ph = state.phase;
  if (ph.kind !== 'auction' && ph.kind !== 'fire-sale') return 0;
  const step = state.config.minBidIncrement;
  if (ph.highBidder) return ph.highBid + step;
  return ph.kind === 'auction' ? Math.max(step, ph.opening ?? step) : step;
}

function closeAuction(ctx: Ctx, phase: Extract<Phase, { kind: 'auction' }>) {
  const { state, events } = ctx;
  const { item, highBid, highBidder } = phase;
  const winner = highBidder ? state.players[highBidder]! : null;
  if (winner) {
    winner.cash -= highBid;
    events.push({ kind: 'auction-won', player: winner.id, item, price: highBid });
  } else {
    events.push({ kind: 'auction-unsold', item });
  }

  if (item.kind === 'lot') {
    state.phase = { kind: 'end-turn' };
    if (winner) {
      state.lots[item.lotId]!.owner = winner.id;
      checkIpo(ctx, item.lotId);
    }
    return;
  }

  // An IPO block: the winner gets the shares; unsold shares go to the bank's pool.
  const c = state.companies[item.ticker];
  if (winner) c.holdings[winner.id] = (c.holdings[winner.id] ?? 0) + item.shares;
  else c.pool += item.shares;
  if (item.blocksLeft > 1) {
    const next = { ...item, blocksLeft: item.blocksLeft - 1 };
    state.phase = { kind: 'auction', item: next, highBid: 0, highBidder: null, opening: openingBid(state, next) };
    events.push({ kind: 'auction-opened', item: next });
    return;
  }
  // After the last block, whoever holds the most runs the company. The shares all landed at
  // once, so a tie for the most is settled by dice, even against the founder who's been CEO.
  const ceo = largestHolder(ctx, c, true);
  if (ceo && ceo !== c.ceo) {
    c.ceo = ceo;
    events.push({ kind: 'ceo', ticker: item.ticker, player: ceo, reason: 'largest' });
  }
  state.phase = { kind: 'end-turn' };
}

function sellShares(ctx: Ctx, player: PlayerState, ticker: Ticker, count: number) {
  const { state, events } = ctx;
  const c = state.companies[ticker];
  if (!c || c.status !== 'active') throw new GameError('That company isn’t trading');
  requireCount(count);
  if ((c.holdings[player.id] ?? 0) < count) throw new GameError('You don’t hold that many');
  const total = orderTotal(state, ticker, count, 'sell');
  const price = Math.round((total / count) * 10) / 10;
  player.cash += total;
  c.holdings[player.id]! -= count;
  c.pool += count;
  moveSentiment(state, ticker, -count);
  events.push({ kind: 'shares-sold', player: player.id, ticker, count, price });
  logTrade(state, { round: state.round, player: player.id, ticker, side: 'sell', count, total });
  refreshCeo(ctx, ticker);
}

/** End of a round: every active company pays earnings, then prices are recorded for the ticker. */
function earningsSeason(ctx: Ctx, rounds = 1) {
  const { state, events } = ctx;
  const fx = state.effects;
  for (const c of Object.values(state.companies)) {
    if (c.status !== 'active') continue;
    const stage = companyStage(state, c.ticker);
    let total = baseEarnings(state, c.ticker) * fx.earningsMultiplier * rounds;
    if (fx.spotlight === c.ticker) total *= 2;
    total = Math.round(total);
    const paid = payShareholders(ctx, c.ticker, total);
    events.push({ kind: 'earnings', ticker: c.ticker, total, paid });
  }
  // Effects that last "until the next earnings season" end here.
  fx.earningsMultiplier = 1;
  fx.spotlight = null;
  fx.scandal = null;
  fx.captureMultiple = null;
  // Anyone holding cash while held puts it toward their debts.
  for (const p of Object.values(state.players)) if (p.inHolding) settleDebts(ctx, p);
}

/** Settles a bet against a company: the holder collects the drop, or pays the rise. */
function settleShort(ctx: Ctx, short: Short, settled: boolean) {
  const { state, events } = ctx;
  const player = state.players[short.player]!;
  const price = state.companies[short.ticker].status === 'active' ? sharePrice(state, short.ticker) : 0;
  const pnl = Math.round((short.entry - price) * short.shares);
  state.shorts = (state.shorts ?? []).filter((s) => s !== short);
  if (player.out) return;
  events.push({ kind: 'short-closed', player: player.id, ticker: short.ticker, shares: short.shares, entry: short.entry, price, pnl, settled });
  if (pnl >= 0) player.cash += pnl;
  else {
    const paid = Math.min(player.cash, -pnl);
    player.cash -= paid;
    owe(ctx, player, null, -pnl - paid);
  }
}

/** Ends the game when the table's chosen ending is met. */
export function checkEnding(ctx: Ctx) {
  const { state, events } = ctx;
  if (state.phase.kind === 'game-over') return;
  const ending = state.config.ending ?? { mode: 'last', target: 0 };
  const live = state.turnOrder.filter((id) => !state.players[id]!.out);
  const richest = () => [...live].sort((a, b) => netWorth(state, b) - netWorth(state, a))[0]!;
  let winner: string | null = null;
  if (ending.mode === 'showdown' && live.length <= 2 && live.length > 0) winner = richest();
  if (ending.mode === 'target') {
    const reached = live.filter((id) => netWorth(state, id) >= ending.target);
    if (reached.length) winner = [...reached].sort((a, b) => netWorth(state, b) - netWorth(state, a))[0]!;
  }
  // The closing bell: past the round limit, the richest player still in wins.
  let reason: 'last' | 'target' | 'showdown' | 'closing-bell' = ending.mode;
  if (!winner && ending.maxRounds && state.round > ending.maxRounds && live.length > 0) {
    winner = richest();
    reason = 'closing-bell';
  }
  if (!winner) return;
  state.phase = { kind: 'game-over', winner, reason };
  events.push({ kind: 'game-over', winner, reason });
}

/** The first round of the quarter `round` falls in (a quarter is one earnings period). */
export function quarterStart(state: GameState, round = state.round): number {
  const every = Math.max(1, state.config.earningsEvery ?? 3);
  return Math.floor((round - 1) / every) * every + 1;
}

function logTrade(state: GameState, t: Trade) {
  state.trades = [...(state.trades ?? []).filter((x) => x.round >= quarterStart(state)), t];
}

function advanceTurn(ctx: Ctx) {
  const { state, events } = ctx;
  // Only this quarter's trades are kept.
  if (state.trades?.length) state.trades = state.trades.filter((x) => x.round >= quarterStart(state));
  state.votesCalled = 0;
  state.dealsProposed = {};
  // Remember the price at each turn start, a round's worth back, for the TV's past-round change.
  const lap = state.turnOrder.filter((id) => !state.players[id]!.out).length + 1;
  for (const c of Object.values(state.companies)) {
    if (c.status !== 'active') continue;
    c.turnStartPrice = sharePrice(state, c.ticker);
    c.lapPrices = [...(c.lapPrices ?? []), c.turnStartPrice].slice(-lap);
  }
  const tick = marketDrift(state, 'turn');
  if (Object.keys(tick).length) events.push({ kind: 'market', size: 'turn', moves: tick });
  const n = state.turnOrder.length;
  for (let guard = 0; guard < n * 2; guard++) {
    const start = state.current;
    const next = (start + 1) % n;
    if (next <= start) {
      // Passed the end of the turn order: the round is over. Every few rounds, earnings season.
      const every = Math.max(1, state.config.earningsEvery ?? 1);
      const season = state.round % every === 0;
      if (season) earningsSeason(ctx, every);
      const moves = marketDrift(state, 'round');
      if (Object.keys(moves).length) events.push({ kind: 'market', size: 'round', moves });
      if (season) for (const s of [...(state.shorts ?? [])]) settleShort(ctx, s, true);
      for (const c of Object.values(state.companies)) if (c.status === 'active') c.history.push(sharePrice(state, c.ticker));
      const before = { ...state, round: state.round };
      state.round += 1;
      events.push({ kind: 'round', round: state.round, earnings: season });
      roundMilestones(ctx, before);
      checkEnding(ctx);
      if (state.phase.kind === 'game-over') return;
    }
    state.current = next;
    expireLaps(state);
    const p = currentPlayer(state);
    if (p.out) continue;
    events.push({ kind: 'turn', player: p.id });
    state.phase = { kind: 'roll' };
    if (p.inHolding) startHeldTurn(ctx, p);
    if ((state.phase as Phase).kind === 'game-over') return;
    if (p.out) continue; // went bankrupt with nothing left to sell
    return;
  }
}

/**
 * A held player's turn opens with the margin call. Paid up, they play on. Still owing with no
 * shares left, their lots go to a fire sale. Nothing left at all, and they're out.
 */
function startHeldTurn(ctx: Ctx, p: PlayerState) {
  const { state } = ctx;
  if (marginCall(ctx, p)) return; // free: roll as normal
  if (holdsShares(ctx, p)) {
    state.phase = { kind: 'end-turn' }; // sits out; the bank sells again next round
    return;
  }
  const lots = privateLots(ctx, p);
  if (lots.length > 0) {
    state.phase = { kind: 'fire-sale', player: p.id, lots, highBid: 0, highBidder: null };
    ctx.events.push({ kind: 'fire-sale', player: p.id, lotId: lots[0]! });
    return;
  }
  bankrupt(ctx, p);
}

/** One lot of a fire sale goes to the highest bidder; the money goes toward the seller's debts. */
function closeFireSaleLot(ctx: Ctx, phase: Extract<Phase, { kind: 'fire-sale' }>) {
  const { state, events } = ctx;
  const seller = state.players[phase.player]!;
  const [lotId, ...rest] = phase.lots;
  if (phase.highBidder) {
    const winner = state.players[phase.highBidder]!;
    winner.cash -= phase.highBid;
    seller.cash += phase.highBid;
    state.lots[lotId!]!.owner = winner.id;
    events.push({ kind: 'auction-won', player: winner.id, item: { kind: 'lot', lotId: lotId! }, price: phase.highBid });
  } else {
    // Nobody bid: the lot goes back on the board, open.
    state.lots[lotId!]!.owner = null;
    events.push({ kind: 'auction-unsold', item: { kind: 'lot', lotId: lotId! } });
  }
  if (rest.length > 0) {
    state.phase = { kind: 'fire-sale', player: seller.id, lots: rest, highBid: 0, highBidder: null };
    events.push({ kind: 'fire-sale', player: seller.id, lotId: rest[0]! });
    return;
  }
  settleDebts(ctx, seller);
  if (!seller.inHolding) {
    state.phase = { kind: 'roll' }; // paid off: play the turn
    return;
  }
  bankrupt(ctx, seller);
  if (state.phase.kind !== 'game-over') advanceTurn(ctx);
}
