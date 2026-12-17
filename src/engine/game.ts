// The rules engine's front door: createGame() starts a game, apply() takes an action and
// returns the next state plus what happened. apply() never mutates its input and never
// touches the network or the screen, so the host, the tests and the balance bots all run
// the exact same rules.

import { EXCHANGE_ID, getSquare, isOnExchange } from './board';
import { BOARD } from './boardInstance';
import { COMPANIES, type Ticker } from './companies';
import { DEFAULT_CONFIG, type Config } from './config';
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
  newCompanyState,
  payShareholders,
  playerHeldShares,
  refreshCeo,
  sharePrice,
  stake,
  type Ctx,
} from './market';
import { moveOptions } from './movement';
import { rollDie } from './rng';
import { GameError, type Action, type GameEvent, type GameState, type Phase, type PlayerState } from './state';

export { BOARD } from './boardInstance';
export { lotPrice, lotToll, sharePrice, companyToll, stake } from './market';

export interface NewPlayer {
  id: string;
  name: string;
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
    };
  }

  return {
    version: 1,
    config,
    seed: seed | 0,
    round: 1,
    turnOrder: players.map((p) => p.id),
    current: 0,
    players: playerStates,
    lots,
    companies,
    phase: { kind: 'roll' },
    hqOffer: null,
  };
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
      const item = { kind: 'lot' as const, lotId: phase.lotId };
      state.phase = { kind: 'auction', item, highBid: 0, highBidder: null };
      events.push({ kind: 'auction-opened', item });
      break;
    }

    case 'bid': {
      if (state.phase.kind !== 'auction') throw new GameError('No auction is running');
      const player = requirePlayer(state, action.player);
      if (player.out || player.inHolding) throw new GameError('You can’t bid right now');
      const min = state.phase.highBid + state.config.minBidIncrement;
      if (!Number.isInteger(action.amount) || action.amount < min) throw new GameError(`Bid at least $${min}`);
      if (action.amount > player.cash) throw new GameError('You can’t bid more than your cash');
      state.phase.highBid = action.amount;
      state.phase.highBidder = player.id;
      events.push({ kind: 'bid', player: player.id, amount: action.amount });
      break;
    }

    case 'closeAuction': {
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
      requireCount(action.count);
      if (action.count > c.pool) throw new GameError(`Only ${c.pool} shares are for sale`);
      const unit = sharePrice(state, action.ticker);
      const price = discount ? Math.round(unit * (1 - state.config.hqDiscount)) : unit;
      const cost = price * action.count;
      if (cost > player.cash) throw new GameError('Not enough cash');
      player.cash -= cost;
      c.pool -= action.count;
      c.holdings[player.id] = (c.holdings[player.id] ?? 0) + action.count;
      moveSentiment(state, action.ticker, action.count);
      events.push({ kind: 'shares-bought', player: player.id, ticker: action.ticker, count: action.count, price, discount });
      refreshCeo(ctx, action.ticker);
      break;
    }

    case 'sellShares': {
      const player = requireTurn(state, action.player, 'end-turn');
      if (!isOnExchange(BOARD, player.position)) throw new GameError('Shares are sold on the Exchange');
      sellShares(ctx, player, action.ticker, action.count);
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
      state.phase = { kind: 'vote', ticker: action.ticker, challenger: challenger.id, caller: player.id, votes: {}, resume: state.phase.kind };
      events.push({ kind: 'vote-called', ticker: action.ticker, challenger: challenger.id, caller: player.id });
      autoCloseVote(ctx);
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
      if (cost > player.cash) throw new GameError(`Buying everyone out costs $${cost}`);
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

    case 'endTurn': {
      requireTurn(state, action.player, 'end-turn');
      state.hqOffer = null;
      advanceTurn(ctx);
      break;
    }

    default: {
      const never: never = action;
      throw new GameError(`Unknown action ${(never as { type: string }).type}`);
    }
  }

  return { state, events };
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
    const amount = passes * state.config.exchangeIncome;
    player.cash += amount;
    events.push({ kind: 'income', player: playerId, amount });
  }

  land(ctx, player);
}

function land(ctx: Ctx, player: PlayerState) {
  const { state, events } = ctx;
  const square = getSquare(BOARD, player.position);
  state.phase = { kind: 'end-turn' };

  if (square.kind === 'lot') {
    const lot = state.lots[square.id]!;
    if (lot.company) {
      const c = state.companies[lot.company];
      if (stake(c, player.id) >= state.config.immunityStake) {
        events.push({ kind: 'immune', player: player.id, ticker: lot.company });
        return;
      }
      const amount = companyToll(state, lot.company, square.id);
      events.push({ kind: 'company-toll', player: player.id, ticker: lot.company, square: square.id, amount });
      payCompany(ctx, player, lot.company, amount);
      return;
    }
    if (lot.owner === null) {
      const price = lotPrice(state, square.id);
      if (player.cash >= price) state.phase = { kind: 'buy-lot', lotId: square.id, price };
      else {
        const item = { kind: 'lot' as const, lotId: square.id };
        state.phase = { kind: 'auction', item, highBid: 0, highBidder: null };
        events.push({ kind: 'auction-opened', item });
      }
      return;
    }
    if (lot.owner !== player.id) {
      const amount = lotToll(state, square.id);
      events.push({ kind: 'toll', player: player.id, owner: lot.owner, lotId: square.id, amount });
      pay(ctx, player, lot.owner, amount);
    }
    return;
  }

  if (square.kind === 'hq') {
    const c = state.companies[square.company];
    if (c.status !== 'active') return; // A dormant HQ is just an intersection.
    if ((c.holdings[player.id] ?? 0) > 0) {
      state.hqOffer = square.company; // Shareholders may buy at a discount here.
      return;
    }
    const amount = hqToll(state, square.company);
    events.push({ kind: 'company-toll', player: player.id, ticker: square.company, square: square.id, amount });
    payCompany(ctx, player, square.company, amount);
  }

  // Special squares get their cards in a later piece of the engine.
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
    state.phase = { kind: 'auction', item: next, highBid: 0, highBidder: null };
    events.push({ kind: 'auction-opened', item: next });
    return;
  }
  // After the last block, whoever holds the most runs the company.
  const ceo = largestHolder(state, c);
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
  const price = sharePrice(state, ticker);
  player.cash += price * count;
  c.holdings[player.id]! -= count;
  c.pool += count;
  moveSentiment(state, ticker, -count);
  events.push({ kind: 'shares-sold', player: player.id, ticker, count, price });
  refreshCeo(ctx, ticker);
}

function autoCloseVote(ctx: Ctx) {
  const phase = ctx.state.phase;
  if (phase.kind !== 'vote') return;
  const c = ctx.state.companies[phase.ticker];
  const voters = Object.entries(c.holdings).filter(([pid, n]) => n > 0 && !ctx.state.players[pid]!.out);
  // The challenger always backs themselves, so only everyone else needs to have voted.
  if (voters.every(([pid]) => pid === phase.challenger || pid in phase.votes)) resolveVote(ctx, phase);
}

function resolveVote(ctx: Ctx, phase: Extract<Phase, { kind: 'vote' }>) {
  const { state, events } = ctx;
  const c = state.companies[phase.ticker];
  const held = playerHeldShares(c);
  const needed = Math.floor(held / 2) + 1;
  let support = 0;
  for (const [pid, n] of Object.entries(c.holdings)) {
    // The challenger backs themselves; anyone who didn't vote backs the sitting CEO.
    const yes = pid === phase.challenger ? true : phase.votes[pid] === true;
    if (yes) support += n;
  }
  const won = support >= needed;
  events.push({ kind: 'vote-result', ticker: phase.ticker, challenger: phase.challenger, won, support, needed });
  if (won) {
    c.ceo = phase.challenger;
    events.push({ kind: 'ceo', ticker: phase.ticker, player: phase.challenger, reason: 'vote' });
  }
  state.phase = { kind: phase.resume };
}

/** Pays what the player can; anything short becomes a debt and sends them to the holding square. */
function pay(ctx: Ctx, payer: PlayerState, creditor: string | null, amount: number) {
  const paid = Math.min(payer.cash, amount);
  payer.cash -= paid;
  if (creditor) ctx.state.players[creditor]!.cash += paid;
  owe(ctx, payer, creditor, amount - paid);
}

/** Pays a company toll, which goes straight out to its shareholders. */
function payCompany(ctx: Ctx, payer: PlayerState, ticker: Ticker, amount: number) {
  const paid = Math.min(payer.cash, amount);
  payer.cash -= paid;
  payShareholders(ctx, ticker, paid);
  owe(ctx, payer, null, amount - paid);
}

function owe(ctx: Ctx, payer: PlayerState, creditor: string | null, short: number) {
  if (short <= 0) return;
  payer.debts.push({ creditor, amount: short });
  payer.inHolding = true;
  ctx.events.push({ kind: 'sent-to-holding', player: payer.id, owed: short });
}

/** End of a round: every active company pays earnings, then prices are recorded for the ticker. */
function earningsSeason(ctx: Ctx) {
  const { state, events } = ctx;
  for (const c of Object.values(state.companies)) {
    if (c.status !== 'active') continue;
    const stage = companyStage(state, c.ticker);
    const total = state.config.earningsPerLot[stage] * companyLotIds(state, c.ticker).length;
    const paid = payShareholders(ctx, c.ticker, total);
    events.push({ kind: 'earnings', ticker: c.ticker, total, paid });
  }
  for (const c of Object.values(state.companies)) if (c.status === 'active') c.history.push(sharePrice(state, c.ticker));
}

function advanceTurn(ctx: Ctx) {
  const { state, events } = ctx;
  const n = state.turnOrder.length;
  const start = state.current;
  let wrapped = false;
  for (let step = 1; step <= n; step++) {
    const next = (start + step) % n;
    if (!wrapped && next <= start) {
      // Passed the end of the turn order: the round is over.
      wrapped = true;
      earningsSeason(ctx);
      state.round += 1;
      events.push({ kind: 'round', round: state.round });
    }
    state.current = next;
    const p = currentPlayer(state);
    if (p.out) continue;
    events.push({ kind: 'turn', player: p.id });
    // Players in the holding square sit out their move; the margin call comes in a later piece.
    state.phase = p.inHolding ? { kind: 'end-turn' } : { kind: 'roll' };
    return;
  }
}
