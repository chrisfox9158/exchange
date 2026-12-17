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
  /** The locked public float: outside shareholders who never vote and can't be bought out. Always 30% of all shares. */
  float: number;
  /** Market mood: trading and news push this up and down; the price is value × sentiment. */
  sentiment: number;
  /** Share price at the end of each round, oldest first, for the TV's ticker. */
  history: number[];
  /** Has it taken over a rival's HQ? */
  conglomerate: boolean;
  /** Set once the company has been taken over. */
  absorbedInto: Ticker | null;
}

export type AuctionItem =
  | { kind: 'lot'; lotId: string }
  | { kind: 'ipo'; ticker: Ticker; shares: number; blocksLeft: number };

/** A shareholder's right to buy their slice of newly issued shares from the CEO, open until the turn ends. */
export interface RightsOffer {
  id: string;
  ticker: Ticker;
  holder: string;
  /** The CEO who received the new shares and sells the slice on. */
  from: string;
  shares: number;
  price: number;
}

export type CompanyMove = 'expand' | 'capture' | 'buyout';

export type Phase =
  | { kind: 'roll' }
  | { kind: 'move'; dice: [number, number]; options: MoveOption[] }
  | { kind: 'buy-lot'; lotId: string; price: number }
  | { kind: 'auction'; item: AuctionItem; highBid: number; highBidder: string | null }
  /** A shareholder landed on their company's frontier: the CEO decides whether the company moves in. */
  | { kind: 'company-offer'; move: CompanyMove; ticker: Ticker; lotId: string; lander: string; ceo: string; price: number }
  /** The CEO's offer for a holdout's lot, waiting on the owner. */
  | { kind: 'buyout-offer'; ticker: Ticker; lotId: string; lander: string; ceo: string; owner: string; amount: number }
  /** The owner said no: the CEO pays 3× market, which can't be refused, or walks away for now. */
  | { kind: 'buyout-force'; ticker: Ticker; lotId: string; lander: string; ceo: string; owner: string; amount: number }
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
  /** Open offers to keep a stake after the company issued new shares. They lapse when the turn ends. */
  rights: RightsOffer[];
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
  /** The CEO's call on a company-offer. For a buyout, `offer` is the price offered to the holdout. */
  | { type: 'companyDecision'; player: string; accept: boolean; offer?: number }
  | { type: 'respondBuyout'; player: string; accept: boolean }
  | { type: 'forceBuyout'; player: string; pay: boolean }
  | { type: 'acceptRights'; player: string; offerId: string }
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
  | { kind: 'company-offer'; move: CompanyMove; ticker: Ticker; lotId: string; lander: string; ceo: string; price: number }
  | { kind: 'company-declined'; move: CompanyMove; ticker: Ticker; lotId: string; ceo: string }
  | { kind: 'acquired'; ticker: Ticker; lotId: string; cost: number; how: CompanyMove; newShares: number }
  | { kind: 'lot-absorbed'; ticker: Ticker; lotId: string; player: string; shares: number }
  | { kind: 'rights-offered'; player: string; ticker: Ticker; shares: number; price: number }
  | { kind: 'rights-taken'; player: string; ticker: Ticker; shares: number; price: number }
  | { kind: 'buyout-offered'; ticker: Ticker; lotId: string; owner: string; amount: number }
  | { kind: 'buyout-rejected'; ticker: Ticker; lotId: string; owner: string }
  | { kind: 'takeover'; acquirer: Ticker; target: Ticker; targetPrice: number; payouts: Record<string, number> }
  | { kind: 'earnings'; ticker: Ticker; total: number; paid: Record<string, number> }
  | { kind: 'sent-to-holding'; player: string; owed: number }
  | { kind: 'turn'; player: string }
  | { kind: 'round'; round: number };

export class GameError extends Error {}
