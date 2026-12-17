// The rules engine's front door: createGame() starts a game, apply() takes an action and
// returns the next state plus what happened. apply() never mutates its input and never
// touches the network or the screen, so the host, the tests and the balance bots all run
// the exact same rules.

import { buildBoard, EXCHANGE_ID, getSquare, type Board, type LotSquare } from './board';
import { COMPANIES } from './companies';
import { DEFAULT_CONFIG, lotListPrice, type Config } from './config';
import { moveOptions } from './movement';
import { rollDie } from './rng';
import { GameError, type Action, type GameEvent, type GameState, type PlayerState } from './state';

export const BOARD: Board = buildBoard();

export interface NewPlayer {
  id: string;
  name: string;
}

export function createGame(players: NewPlayer[], seed: number, config: Config = DEFAULT_CONFIG): GameState {
  if (players.length < 3 || players.length > 8) throw new GameError('Exchange takes 3 to 8 players');
  const ids = new Set(players.map((p) => p.id));
  if (ids.size !== players.length) throw new GameError('Player ids must be unique');

  const lots: GameState['lots'] = {};
  for (const s of BOARD.squares.values()) if (s.kind === 'lot') lots[s.id] = { owner: null };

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
    phase: { kind: 'roll' },
  };
}

export function currentPlayer(state: GameState): PlayerState {
  return state.players[state.turnOrder[state.current]!]!;
}

export function lotPrice(state: GameState, lotId: string): number {
  const lot = getSquare(BOARD, lotId) as LotSquare;
  const company = COMPANIES.find((c) => c.ticker === lot.district)!;
  return lotListPrice(state.config, lot.priceTier, company.tier);
}

export function lotToll(state: GameState, lotId: string): number {
  return Math.round(lotPrice(state, lotId) * state.config.tollRate);
}

export interface ApplyResult {
  state: GameState;
  events: GameEvent[];
}

export function apply(prev: GameState, action: Action): ApplyResult {
  const state = structuredClone(prev);
  const events: GameEvent[] = [];
  const ctx = { state, events };

  switch (action.type) {
    case 'roll': {
      const player = requireTurn(state, action.player, 'roll');
      const a = rollDie(state.seed);
      const b = rollDie(a.seed);
      state.seed = b.seed;
      const dice: [number, number] = [a.die, b.die];
      events.push({ kind: 'rolled', player: player.id, dice });
      const options = moveOptions(BOARD, player.position, player.cameFrom, a.die + b.die);
      if (options.length === 1) {
        // Nothing to choose: move straight there.
        moveTo(ctx, player.id, options[0]!.to, options);
      } else {
        state.phase = { kind: 'move', dice, options };
      }
      break;
    }

    case 'move': {
      requireTurn(state, action.player, 'move');
      const phase = state.phase as Extract<GameState['phase'], { kind: 'move' }>;
      moveTo(ctx, action.player, action.to, phase.options);
      break;
    }

    case 'buyLot': {
      const player = requireTurn(state, action.player, 'buy-lot');
      const phase = state.phase as Extract<GameState['phase'], { kind: 'buy-lot' }>;
      if (player.cash < phase.price) throw new GameError('Not enough cash');
      player.cash -= phase.price;
      state.lots[phase.lotId]!.owner = player.id;
      events.push({ kind: 'bought-lot', player: player.id, lotId: phase.lotId, price: phase.price });
      state.phase = { kind: 'end-turn' };
      break;
    }

    case 'declineLot': {
      requireTurn(state, action.player, 'buy-lot');
      const phase = state.phase as Extract<GameState['phase'], { kind: 'buy-lot' }>;
      openAuction(ctx, phase.lotId);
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
      const { lotId, highBid, highBidder } = state.phase;
      if (highBidder) {
        const winner = state.players[highBidder]!;
        winner.cash -= highBid;
        state.lots[lotId]!.owner = winner.id;
        events.push({ kind: 'auction-won', player: winner.id, lotId, price: highBid });
      } else {
        events.push({ kind: 'auction-unsold', lotId });
      }
      state.phase = { kind: 'end-turn' };
      break;
    }

    case 'endTurn': {
      requireTurn(state, action.player, 'end-turn');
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

interface Ctx {
  state: GameState;
  events: GameEvent[];
}

function requirePlayer(state: GameState, id: string): PlayerState {
  const p = state.players[id];
  if (!p) throw new GameError(`Unknown player ${id}`);
  return p;
}

function requireTurn(state: GameState, id: string, phase: GameState['phase']['kind']): PlayerState {
  const player = requirePlayer(state, id);
  if (currentPlayer(state).id !== id) throw new GameError('It isn’t your turn');
  if (state.phase.kind !== phase) throw new GameError(`You can’t do that now (${state.phase.kind})`);
  return player;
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

  if (square.kind === 'lot') {
    const lot = state.lots[square.id]!;
    if (lot.owner === null) {
      const price = lotPrice(state, square.id);
      if (player.cash >= price) state.phase = { kind: 'buy-lot', lotId: square.id, price };
      else openAuction(ctx, square.id);
      return;
    }
    if (lot.owner !== player.id) {
      const amount = lotToll(state, square.id);
      events.push({ kind: 'toll', player: player.id, owner: lot.owner, lotId: square.id, amount });
      pay(ctx, player, lot.owner, amount);
    }
  }

  // Special squares, HQs and the Exchange get their effects in later pieces of the engine.
  state.phase = { kind: 'end-turn' };
}

function openAuction(ctx: Ctx, lotId: string) {
  ctx.state.phase = { kind: 'auction', lotId, highBid: 0, highBidder: null };
  ctx.events.push({ kind: 'auction-opened', lotId });
}

/** Pays what the player can; anything short becomes a debt and sends them to the holding square. */
function pay(ctx: Ctx, payer: PlayerState, creditor: string | null, amount: number) {
  const paid = Math.min(payer.cash, amount);
  payer.cash -= paid;
  if (creditor) ctx.state.players[creditor]!.cash += paid;
  const short = amount - paid;
  if (short > 0) {
    payer.debts.push({ creditor, amount: short });
    payer.inHolding = true;
    ctx.events.push({ kind: 'sent-to-holding', player: payer.id, owed: short });
  }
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
