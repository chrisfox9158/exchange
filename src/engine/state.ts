// The whole game as plain data. Everything here is JSON-safe, so the host can save it after
// every move and send each phone its view of it. The board itself is fixed and lives in board.ts.

import type { Ticker } from './companies';
import type { Config, Stage } from './config';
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
  /** Owning player's id while the lot is private, else null. */
  owner: string | null;
  /** Owning company once the lot is company territory, else null. */
  company: Ticker | null;
}

export interface CompanyState {
  ticker: Ticker;
  status: 'dormant' | 'active' | 'absorbed';
  ceo: string | null;
  /** Every share in existence: the float, the bank's unsold shares and players' shares. */
  totalShares: number;
  /** Shares each player holds. */
  holdings: Record<string, number>;
  /** Unsold shares the bank will sell on the Exchange. */
  pool: number;
  /** Market mood: trading and news push this up and down; the price is value × sentiment. */
  sentiment: number;
  /** Share price at the end of each round, oldest first, for the TV's ticker. */
  history: number[];
  /** Has it taken over a rival's HQ? */
  conglomerate: boolean;
}

export type AuctionItem =
  | { kind: 'lot'; lotId: string }
  | { kind: 'ipo'; ticker: Ticker; shares: number; blocksLeft: number };

export type Phase =
  | { kind: 'roll' }
  | { kind: 'move'; dice: [number, number]; options: MoveOption[] }
  | { kind: 'buy-lot'; lotId: string; price: number }
  | { kind: 'auction'; item: AuctionItem; highBid: number; highBidder: string | null }
  | { kind: 'vote'; ticker: Ticker; challenger: string; caller: string; votes: Record<string, boolean>; resume: 'roll' | 'end-turn' }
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
  companies: Record<Ticker, CompanyState>;
  phase: Phase;
  /** Shareholder discount on offer to the current player after landing on an HQ. */
  hqOffer: Ticker | null;
}

export type Action =
  | { type: 'roll'; player: string }
  | { type: 'move'; player: string; to: string }
  | { type: 'buyLot'; player: string }
  | { type: 'declineLot'; player: string }
  | { type: 'bid'; player: string; amount: number }
  /** Sent by the host when an auction's countdown runs out. */
  | { type: 'closeAuction' }
  | { type: 'buyShares'; player: string; ticker: Ticker; count: number }
  | { type: 'sellShares'; player: string; ticker: Ticker; count: number }
  | { type: 'callVote'; player: string; ticker: Ticker; challenger: string }
  | { type: 'castVote'; player: string; forChallenger: boolean }
  /** Sent by the host when the vote's countdown runs out; missing votes back the CEO. */
  | { type: 'closeVote' }
  | { type: 'squeezeOut'; player: string; ticker: Ticker }
  | { type: 'endTurn'; player: string };

/** What happened, for the TV to narrate and the phones to react to. */
export type GameEvent =
  | { kind: 'rolled'; player: string; dice: [number, number] }
  | { kind: 'moved'; player: string; to: string; path: string[] }
  | { kind: 'income'; player: string; amount: number }
  | { kind: 'bought-lot'; player: string; lotId: string; price: number }
  | { kind: 'toll'; player: string; owner: string; lotId: string; amount: number }
  | { kind: 'company-toll'; player: string; ticker: Ticker; square: string; amount: number }
  | { kind: 'immune'; player: string; ticker: Ticker }
  | { kind: 'auction-opened'; item: AuctionItem }
  | { kind: 'bid'; player: string; amount: number }
  | { kind: 'auction-won'; player: string; item: AuctionItem; price: number }
  | { kind: 'auction-unsold'; item: AuctionItem }
  | { kind: 'ipo'; ticker: Ticker; founders: Record<string, number>; price: number }
  | { kind: 'ceo'; ticker: Ticker; player: string; reason: 'ipo' | 'vote' | 'largest' }
  | { kind: 'shares-bought'; player: string; ticker: Ticker; count: number; price: number; discount: boolean }
  | { kind: 'shares-sold'; player: string; ticker: Ticker; count: number; price: number }
  | { kind: 'vote-called'; ticker: Ticker; challenger: string; caller: string }
  | { kind: 'vote-result'; ticker: Ticker; challenger: string; won: boolean; support: number; needed: number }
  | { kind: 'squeeze-out'; ticker: Ticker; player: string; paid: number }
  | { kind: 'earnings'; ticker: Ticker; total: number; paid: Record<string, number> }
  | { kind: 'sent-to-holding'; player: string; owed: number }
  | { kind: 'turn'; player: string }
  | { kind: 'round'; round: number };

export class GameError extends Error {}
