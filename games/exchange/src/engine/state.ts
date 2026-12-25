// The whole game as plain data. Everything here is JSON-safe, so the host can save it after
// every move and send each phone its view of it. The board itself is fixed and lives in board.ts.

import type { Milestone } from './milestones';
import type { Sector, Ticker } from './companies';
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
  /** The piece they picked in the lobby (an id like 'bull'); falls back to seat order. */
  piece?: string;
  /** A computer seat, and its attitude (see bots/cpu.ts). */
  cpu?: string;
}

export interface LotState {
  /** Owning player's id while the lot is private, else null. */
  owner: string | null;
  /** Owning company once the lot is company territory, else null. */
  company: Ticker | null;
  /** This game's list price (each game varies a little). Older saves fall back to the config. */
  price?: number;
  /** Build-ups on company land: 1–4 offices, 5 a Tower. */
  buildings?: number;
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
  /** Sectors the company does business in: its own, plus those of every company it took over. */
  sectors: Sector[];
  /** This game's starting value before any land. */
  baseValue?: number;
  /** District lots that must be owned before it goes public. */
  ipoTrigger?: number;
  /** Share price when the current turn began (older saves; see lapPrices). */
  turnStartPrice?: number;
  /** Share price at the start of each of the last few turns, oldest first, so the TV can show the move over a full round. */
  lapPrices?: number[];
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

/** A bet against a company: the holder gains (entry − price) × shares when it settles. */
export interface Short {
  player: string;
  ticker: Ticker;
  shares: number;
  entry: number;
}

/** What changes hands in a deal: cash, shares by company, and private lots. */
export interface DealSide {
  cash: number;
  shares: Partial<Record<Ticker, number>>;
  lots: string[];
}

export interface Deal {
  id: string;
  from: string;
  to: string;
  /** What the proposer hands over. */
  give: DealSide;
  /** What the proposer gets back. */
  get: DealSide;
  /** Sent back as a counter to an offer from the other player. */
  counter?: boolean;
}

/** A Newsflash! effect that lasts one full lap of the table from the moment it was drawn. */
export interface LapEffect {
  kind: 'tax-holiday' | 'rush-hour' | 'antitrust' | 'trading-halt' | 'open-floor';
  ticker?: Ticker;
  /** The effect ends when play reaches this round and seat. */
  endsRound: number;
  endsSeat: number;
}

/** Card effects that wait for something to happen. */
export interface Effects {
  /** Multiplies the next earnings season. */
  earningsMultiplier: number;
  /** This company's next earnings are doubled. */
  spotlight: Ticker | null;
  /** This company's tolls are halved until the next earnings season. */
  scandal: Ticker | null;
  /** Captures cost this multiple instead, until the next earnings season. */
  captureMultiple: number | null;
  lap: LapEffect[];
}

export type Phase =
  | { kind: 'roll' }
  | { kind: 'move'; dice: [number, number]; options: MoveOption[] }
  | { kind: 'buy-lot'; lotId: string; price: number }
  /** `opening` is the lowest first bid: IPO shares can't go for pennies, nor can land. */
  | { kind: 'auction'; item: AuctionItem; highBid: number; highBidder: string | null; opening?: number }
  /** A bankrupt-bound player's lots going one after another to the highest bidder. */
  | { kind: 'fire-sale'; player: string; lots: string[]; highBid: number; highBidder: string | null }
  /** A shareholder landed on their company's frontier: the CEO decides whether the company moves in. */
  | { kind: 'company-offer'; move: CompanyMove; ticker: Ticker; lotId: string; lander: string; ceo: string; price: number }
  /** The CEO's offer for a holdout's lot, waiting on the owner. */
  /** `offer`: what the CEO puts up, in any mix of cash, shares and lots; `amount` is its worth when offered. */
  | { kind: 'buyout-offer'; ticker: Ticker; lotId: string; lander: string; ceo: string; owner: string; amount: number; offer?: DealSide }
  /** The owner said no: the CEO pays 3× market, which can't be refused, or walks away for now. */
  | { kind: 'buyout-force'; ticker: Ticker; lotId: string; lander: string; ceo: string; owner: string; amount: number }
  /**
   * A company is about to go public. Owners of its district lots each choose: sell the lot into
   * the company for founder shares, or keep it. Unanswered when the clock runs out means keep.
   */
  | { kind: 'founders'; ticker: Ticker; offers: { lotId: string; owner: string }[]; answers: Record<string, boolean> }
  /** A shareholder's own lot sits on their company's frontier: the owner decides whether it joins for shares. */
  | { kind: 'join-offer'; ticker: Ticker; lotId: string; owner: string; lander: string; shares: number }
  | { kind: 'vote'; ticker: Ticker; challenger: string; caller: string; votes: Record<string, boolean>; resume: 'roll' | 'end-turn' }
  | { kind: 'end-turn' }
  | { kind: 'game-over'; winner: string; reason?: 'last' | 'target' | 'showdown' | 'closing-bell' };

/** What the post-game summary looks back on. */
export interface GameStats {
  /** Everyone's net worth at the end of each round (players still in). */
  worth: { round: number; values: Record<string, number> }[];
  /** The biggest single toll paid. */
  bigToll?: { player: string; to: string; amount: number; square: string; round: number };
  /** The priciest auction win. */
  bigWin?: { player: string; price: number; what: string; round: number };
  /** Rounds each player spent running at least one company. */
  ceoRounds: Record<string, number>;
  /** Mergers, in order. */
  mergers: { round: number; acquirer: Ticker; target: Ticker }[];
  /** Who went out, and when. */
  outs: { player: string; round: number }[];
}

/** One share purchase or sale with the bank. */
export interface Trade {
  round: number;
  player: string;
  ticker: Ticker;
  side: 'buy' | 'sell';
  count: number;
  /** The whole order's cost or proceeds. */
  total: number;
}

export interface GameState {
  /** Bumped whenever saved games from older builds can't be read. */
  version: typeof SAVE_VERSION;
  config: Config;
  /** Seed for the next random draw. */
  seed: number;
  /** Fixed for the whole game (the starting seed), so screens can tell one game from the next. */
  gameId?: string;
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
  /** Open deal proposals between players. */
  deals: Deal[];
  /** Card ids left in each deck, top card first. */
  decks: { daily: string[]; newsflash: string[] };
  effects: Effects;
  /** For minting ids. */
  nextId: number;
  /** The current player's last roll was doubles: they roll again when they end this turn. */
  doubles?: boolean;
  /** Open bets against companies. They settle at the next earnings season, or when closed early on the Exchange. */
  shorts?: Short[];
  /** How many CEO votes the current player has called this turn (capped by config.votesPerTurn). */
  votesCalled?: number;
  /** How many deals each player has proposed this turn (capped by config.dealsPerTurn). */
  dealsProposed?: Record<string, number>;
  /** The game's story so far, for the post-game summary. Hidden from screens until the game ends. */
  stats?: GameStats;
  /** This quarter's share trades on the Exchange (and at HQs), for the phones' activity readout. Private deals aren't in it. */
  trades?: Trade[];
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
  | { type: 'companyDecision'; player: string; accept: boolean; offer?: number; package?: DealSide }
  | { type: 'respondBuyout'; player: string; accept: boolean }
  /** `with`: pay the forced price in any mix of cash, shares and lots worth at least that much. */
  | { type: 'forceBuyout'; player: string; pay: boolean; with?: DealSide }
  | { type: 'acceptRights'; player: string; offerId: string }
  /** At an IPO: sell this district lot into the company for founder shares (join), or keep it. */
  | { type: 'founderChoice'; player: string; lotId: string; join: boolean }
  /** Sent by the host when the founders' clock runs out. */
  | { type: 'closeFounders' }
  /** The host passes a stalled player's turn (on a roll, move or end-of-turn step). */
  | { type: 'skipTurn' }
  | { type: 'respondJoin'; player: string; join: boolean }
  | { type: 'proposeDeal'; player: string; to: string; give: DealSide; get: DealSide }
  | { type: 'respondDeal'; player: string; dealId: string; accept: boolean }
  | { type: 'cancelDeal'; player: string; dealId: string }
  /** Turn down an offer and send back your own terms in the same move. */
  | { type: 'counterDeal'; player: string; dealId: string; give: DealSide; get: DealSide }
  | { type: 'endTurn'; player: string }
  | { type: 'openShort'; player: string; ticker: Ticker; count: number }
  | { type: 'closeShort'; player: string; ticker: Ticker }
  /** The CEO adds one level (an office, or a Tower in place of four) to a company lot. */
  | { type: 'build'; player: string; lotId: string };

/** What happened, for the TV to narrate and the phones to react to. */
export type GameEvent =
  | { kind: 'rolled'; player: string; dice: [number, number] }
  | { kind: 'moved'; player: string; to: string; path: string[] }
  | { kind: 'income'; player: string; amount: number }
  | { kind: 'bought-lot'; player: string; lotId: string; price: number }
  | { kind: 'toll'; player: string; owner: string; lotId: string; amount: number }
  /** `paid` is each shareholder's cut (the float's cut leaves the game). */
  | { kind: 'company-toll'; player: string; ticker: Ticker; square: string; amount: number; paid?: Record<string, number>; half?: boolean; share?: number }
  | { kind: 'immune'; player: string; ticker: Ticker }
  | { kind: 'auction-opened'; item: AuctionItem }
  | { kind: 'bid'; player: string; amount: number }
  | { kind: 'auction-won'; player: string; item: AuctionItem; price: number }
  | { kind: 'auction-unsold'; item: AuctionItem }
  | { kind: 'ipo'; ticker: Ticker; founders: Record<string, number>; price: number }
  | { kind: 'ipo-founders'; ticker: Ticker; offers: { lotId: string; owner: string }[] }
  | { kind: 'founder-choice'; ticker: Ticker; lotId: string; owner: string; join: boolean }
  | { kind: 'join-offered'; ticker: Ticker; lotId: string; owner: string; shares: number }
  | { kind: 'join-declined'; ticker: Ticker; lotId: string; owner: string }
  | { kind: 'ceo'; ticker: Ticker; player: string; reason: 'ipo' | 'vote' | 'largest' }
  /** Tied for the most shares: two dice each, again until one is highest. */
  | { kind: 'ipo-called-off'; ticker: Ticker }
  /** A rule shifts as the game goes on (see milestones.ts). */
  | ({ kind: 'milestone'; round: number } & Milestone)
  | { kind: 'ceo-rolloff'; ticker: Ticker; rounds: Record<string, [number, number]>[]; winner: string; why?: 'together' | 'tied' | 'vote' | 'challenge' }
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
  | { kind: 'buyout-offered'; ticker: Ticker; lotId: string; owner: string; amount: number; offer?: DealSide }
  | { kind: 'buyout-rejected'; ticker: Ticker; lotId: string; owner: string }
  | { kind: 'takeover'; acquirer: Ticker; target: Ticker; targetPrice: number; payouts: Record<string, number> }
  | { kind: 'earnings'; ticker: Ticker; total: number; paid: Record<string, number> }
  | { kind: 'sent-to-holding'; player: string; owed: number }
  | { kind: 'card'; player: string; deck: 'daily' | 'newsflash'; cardId: string; title: string; text: string }
  /** Only for the drawer's phone: the top Newsflash! card. */
  | { kind: 'insider-tip'; player: string; cardId: string; title: string; text: string }
  | { kind: 'price-move'; ticker: Ticker; percent: number; price: number }
  | { kind: 'cash-change'; player: string; amount: number; reason: string }
  | { kind: 'margin-call'; player: string; ticker: Ticker; shares: number; raised: number }
  | { kind: 'released'; player: string }
  | { kind: 'fire-sale'; player: string; lotId: string }
  | { kind: 'bankrupt'; player: string }
  | { kind: 'deal-proposed'; deal: Deal }
  | { kind: 'deal-done'; deal: Deal }
  | { kind: 'deal-declined'; dealId: string }
  | { kind: 'game-over'; winner: string; reason?: 'last' | 'target' | 'showdown' | 'closing-bell' }
  | { kind: 'landing-bonus'; player: string; amount: number; why: 'own-lot' | 'site-visit' | 'trading-desk'; square: string; ticker?: Ticker }
  | { kind: 'short-opened'; player: string; ticker: Ticker; shares: number; price: number }
  | { kind: 'short-closed'; player: string; ticker: Ticker; shares: number; entry: number; price: number; pnl: number; settled: boolean }
  | { kind: 'turn'; player: string }
  | { kind: 'turn-skipped'; player: string }
  | { kind: 'built'; player: string; ticker: Ticker; lotId: string; level: number; cost: number; shares: number }
  /** Doubles: the same player rolls again (no limit). */
  | { kind: 'doubles'; player: string }
  /** The market moved on its own: each turn a little, at earnings season a bit more. Percent by company. */
  | { kind: 'market'; size: 'turn' | 'round'; moves: Partial<Record<Ticker, number>> }
  | { kind: 'round'; round: number; earnings?: boolean };

export class GameError extends Error {}

/** The save format this build reads. Version 2: renamed companies, sectors, per-game variety. */
export const SAVE_VERSION = 2 as const;

/** True when a saved game came from a build this one can read. */
export function isReadableSave(state: unknown): state is GameState {
  const s = state as Partial<GameState> | null;
  return !!s && s.version === SAVE_VERSION && !!s.companies && !!s.players && !!s.lots;
}
