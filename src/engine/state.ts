// The whole game as plain data. Everything here is JSON-safe, so the host can save it after
// every move and send each phone its view of it. The board itself is fixed and lives in board.ts.

import type { Config } from './config';
import type { MoveOption } from './movement';

export interface Debt {
  /** Player owed, or null when the bank is owed. */
  creditor: string | null;
  amount: number;
}

export interface PlayerState {
  id: string;
  name: string;
  /** Hidden from other players; only the player's own phone shows it. */
  cash: number;
  position: string;
  /** The square the token last arrived from; it can't step straight back onto it. */
  cameFrom: string | null;
  debts: Debt[];
  /** In the holding square until debts are paid. */
  inHolding: boolean;
  /** Knocked out. */
  out: boolean;
}

export interface LotState {
  /** Owning player's id, or null while the lot is open. */
  owner: string | null;
}

export type Phase =
  | { kind: 'roll' }
  | { kind: 'move'; dice: [number, number]; options: MoveOption[] }
  | { kind: 'buy-lot'; lotId: string; price: number }
  | { kind: 'auction'; lotId: string; highBid: number; highBidder: string | null }
  | { kind: 'end-turn' }
  | { kind: 'game-over'; winner: string };

export interface GameState {
  version: 1;
  config: Config;
  /** Seed for the next random draw. */
  seed: number;
  /** Starts at 1; goes up after every player has taken a turn. */
  round: number;
  turnOrder: string[];
  /** Index into turnOrder of the player whose turn it is. */
  current: number;
  players: Record<string, PlayerState>;
  lots: Record<string, LotState>;
  phase: Phase;
}

export type Action =
  | { type: 'roll'; player: string }
  | { type: 'move'; player: string; to: string }
  | { type: 'buyLot'; player: string }
  | { type: 'declineLot'; player: string }
  | { type: 'bid'; player: string; amount: number }
  /** Sent by the host when an auction's countdown runs out. */
  | { type: 'closeAuction' }
  | { type: 'endTurn'; player: string };

/** What happened, for the TV to narrate and the phones to react to. */
export type GameEvent =
  | { kind: 'rolled'; player: string; dice: [number, number] }
  | { kind: 'moved'; player: string; to: string; path: string[] }
  | { kind: 'income'; player: string; amount: number }
  | { kind: 'bought-lot'; player: string; lotId: string; price: number }
  | { kind: 'toll'; player: string; owner: string; lotId: string; amount: number }
  | { kind: 'auction-opened'; lotId: string }
  | { kind: 'bid'; player: string; amount: number }
  | { kind: 'auction-won'; player: string; lotId: string; price: number }
  | { kind: 'auction-unsold'; lotId: string }
  | { kind: 'sent-to-holding'; player: string; owed: number }
  | { kind: 'turn'; player: string }
  | { kind: 'round'; round: number };

export class GameError extends Error {}
