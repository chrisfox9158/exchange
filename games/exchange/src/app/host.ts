// The host runs the game: it holds the real state, applies actions, runs the auction and vote
// countdowns, keeps the TV's running commentary, and saves after every change so a refresh
// picks up where the game left off. It knows nothing about the network; transports plug in.

import { DICE_LAND_MS, type Cue } from '@shared/sound';
import { CpuDriver } from './cpuDriver';
import { getSquare, type LotSquare } from '../engine/board';
import { BOARD } from '../engine/boardInstance';
import { COMPANIES, type Ticker } from '../engine/companies';
import { DEFAULT_CONFIG, type Config } from '../engine/config';
import { apply, createGame, minBid, type NewPlayer } from '../engine/game';
import { money } from './theme';
import { sharePrice } from '../engine/market';
import { GameError, type Action, type GameEvent, type GameState } from '../engine/state';
import { narrate, type FeedLine } from './narrate';

/** A countdown the host is running: auctions and votes close themselves when it hits zero. */
export interface Clock {
  kind: 'auction' | 'vote' | 'founders';
  /** Epoch milliseconds when it closes. */
  deadline: number;
  /** How long it ran from the start, for drawing the bar. */
  total?: number;
}

/** The table's reading pace: relaxed stretches every pause meant for reading. */
export type Reading = 'normal' | 'relaxed';

const READING_KEY = 'exchange.reading';

/** The reading pace this screen last used, so it carries into the next game and survives a reload. */
export function readingPref(): Reading {
  try {
    return localStorage.getItem(READING_KEY) === 'relaxed' ? 'relaxed' : 'normal';
  } catch {
    return 'normal';
  }
}

export function setReadingPref(reading: Reading) {
  try {
    localStorage.setItem(READING_KEY, reading);
  } catch {
    // Private browsing: lasts until the page closes.
  }
}

/** How much longer each reading pause runs at this pace. */
export function stretchFor(reading: Reading | undefined): number {
  return reading === 'relaxed' ? 1.6 : 1;
}

/** One player's round, for their earnings-season summary. Worth figures stay on their own phone. */
export interface PlayerRound {
  earnings: number;
  tollsIn: number;
  tollsOut: number;
  exchange: number;
  /** Cash plus shares at market plus private land at list. Hidden from everyone else. */
  worthBefore?: number;
  worthAfter?: number;
}

export interface RoundRecap {
  /** The rounds this earnings season covers. */
  round: number;
  fromRound?: number;
  earnings: { ticker: Ticker; total: number; paid: Record<string, number> }[];
  /** Share price when the round began and now, for every public company. */
  prices: { ticker: Ticker; before: number; after: number }[];
  /** The round's biggest moments, oldest first. */
  headlines: string[];
  players: Record<string, PlayerRound>;
}

/** What the host is tracking through the current round. */
export interface RoundLog {
  startPrices: Partial<Record<Ticker, number>>;
  headlines: string[];
  players: Record<string, PlayerRound>;
}

/**
 * Big moments that take over the TV for a while. Some stop play (an IPO briefing, earnings
 * season); a card reveal just lingers so everyone can read it. The host can skip any of them.
 */
export type Spotlight =
  | { kind: 'card'; at: number; until: number; player: string; deck: 'daily' | 'newsflash'; title: string; text: string }
  | { kind: 'ipo'; at: number; until: number; ticker: Ticker; price: number; founders: Record<string, number>; blocks: number; blockSize: number; opening: number; pool: number }
  | { kind: 'ipo-next'; at: number; until: number; ticker: Ticker; winner: string | null; paid: number; blocksLeft: number; blockSize: number; opening: number }
  | { kind: 'earnings'; at: number; until: number; recap: RoundRecap }
  | { kind: 'rolloff'; at: number; until: number; ticker: Ticker; rounds: Record<string, [number, number]>[]; winner: string; why?: 'together' | 'tied' | 'vote' | 'challenge' };

export const blocksPlay = (s: Spotlight) => s.kind !== 'card';

/** What the TV animates, and when. All times are epoch milliseconds. */
export interface Show {
  dice: { player: string; dice: [number, number]; at: number } | null;
  /** A token hopping along its path; `from` is where it started. */
  motion: { player: string; from: string; path: string[]; at: number } | null;
  /** Queued in time order; the one on screen is the one whose window contains now. */
  spotlights: Spotlight[];
  /** Phones hold the next choice until the TV has caught up. */
  paceUntil: number;
  /** When anyone last did anything, so the host can be offered a skip for a stalled turn. */
  lastAction?: number;
  /** The table's reading pace (set in the lobby or on the TV). */
  reading?: Reading;
  /** Sounds for the TV, each timed to the animation it belongs to. */
  sounds?: { id: number; cue: Cue; at: number }[];
  /** The last sound's number. Never reused, even once old sounds drop off the list, so the TV never mistakes a new one for one it already played. */
  soundSeq?: number;
}

export interface HostSnapshot {
  state: GameState;
  feed: FeedLine[];
  clock: Clock | null;
  show: Show;
  round?: RoundLog;
}

/** Animation and pop-up timing, shared by the host (for pacing) and the screens (for drawing). */
export const TIMING = {
  diceMs: 1000,
  stepMs: 240,
  landMs: 500,
  /** A card stays up this long unless skipped; phones wait the shorter pace before play goes on. */
  cardMs: 20000,
  cardPaceMs: 6000,
  ipoMs: 60000,
  ipoNextMs: 10000,
  earningsMs: 120000,
  /** A CEO roll-off: the dice tumble this long per round, then the winner stands for the reveal. */
  rolloffRoundMs: 2600,
  rolloffRevealMs: 3500,
};

export function noShow(): Show {
  return { dice: null, motion: null, spotlights: [], paceUntil: 0 };
}

/** The spotlight on screen right now, if any. */
export function activeSpotlight(show: Show, now: number): Spotlight | null {
  return (show.spotlights ?? []).find((s) => s.at <= now && now < s.until) ?? null;
}

function worthOf(state: GameState, pid: string): number {
  const p = state.players[pid]!;
  let w = p.cash;
  for (const c of COMPANIES) w += (state.companies[c.ticker].holdings[pid] ?? 0) * sharePrice(state, c.ticker);
  for (const [id, l] of Object.entries(state.lots)) if (l.owner === pid) w += l.price ?? 0;
  return Math.round(w);
}

function freshRound(state: GameState): RoundLog {
  const startPrices: RoundLog['startPrices'] = {};
  for (const c of COMPANIES) if (state.companies[c.ticker].status === 'active') startPrices[c.ticker] = sharePrice(state, c.ticker);
  const players: RoundLog['players'] = {};
  for (const id of state.turnOrder) players[id] = { earnings: 0, tollsIn: 0, tollsOut: 0, exchange: 0, worthBefore: worthOf(state, id) };
  return { startPrices, headlines: [], players };
}

export const AUCTION_SECONDS = 10;
export const VOTE_SECONDS = 25;
export const FOUNDERS_SECONDS = 25;
const FEED_KEEP = 60;

/** Actions only the host's own clock may send. */
const HOST_ONLY = new Set(['closeAuction', 'closeVote', 'closeFounders', 'skipTurn']);

/** How long a turn can sit idle before the host is offered a skip. */
export const STALL_MS = 3 * 60 * 1000;

/** The safe answer to whatever the game is waiting on, for skipping a stalled turn. */
function stallDefault(s: GameState): Action | null {
  const ph = s.phase;
  switch (ph.kind) {
    case 'roll':
    case 'move':
    case 'end-turn':
      return { type: 'skipTurn' };
    case 'buy-lot':
      return { type: 'declineLot', player: s.turnOrder[s.current]! };
    case 'company-offer':
      return { type: 'companyDecision', player: ph.ceo, accept: false };
    case 'buyout-offer':
      return { type: 'respondBuyout', player: ph.owner, accept: false };
    case 'buyout-force':
      return { type: 'forceBuyout', player: ph.ceo, pay: false };
    case 'join-offer':
      return { type: 'respondJoin', player: ph.owner, join: false };
    case 'auction':
    case 'fire-sale':
      return { type: 'closeAuction' };
    case 'vote':
      return { type: 'closeVote' };
    case 'founders':
      return { type: 'closeFounders' };
    default:
      return null;
  }
}

export class Host {
  private snapshot: HostSnapshot;
  private listeners = new Set<(s: HostSnapshot) => void>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private nextLine = 1;

  constructor(
    initial: GameState,
    private save: (s: HostSnapshot) => void = () => {},
    feed: FeedLine[] = [],
  ) {
    this.snapshot = { state: initial, feed, clock: null, show: { ...noShow(), lastAction: Date.now(), reading: readingPref() }, round: freshRound(initial) };
    this.nextLine = (feed.at(-1)?.id ?? 0) + 1;
    this.syncClock(null);
    // Computer seats play themselves from inside the host (none in an all-human game).
    this.cpu = new CpuDriver(this);
  }

  private cpu: CpuDriver;

  /** Picks a saved game back up, round log and all. */
  static resume(saved: HostSnapshot, save?: (s: HostSnapshot) => void): Host {
    const host = new Host(saved.state, save, saved.feed);
    if (saved.round) host.snapshot = { ...host.snapshot, round: saved.round };
    return host;
  }

  static start(players: NewPlayer[], seed = Date.now() % 2147483647, save?: (s: HostSnapshot) => void, ending?: Config['ending']): Host {
    const config = ending ? { ...DEFAULT_CONFIG, ending } : DEFAULT_CONFIG;
    const host = new Host(createGame(players, seed, config), save);
    const goal = config.ending.mode === 'target' ? `First to ${money(config.ending.target)} wins.` : config.ending.mode === 'showdown' ? 'When two are left, the richer one wins.' : 'Last one standing wins.';
    host.pushLines([{ text: `${goal} ${players[0]!.name} goes first. Everyone starts on the Exchange.`, big: true }]);
    return host;
  }

  get current(): HostSnapshot {
    return this.snapshot;
  }

  subscribe(fn: (s: HostSnapshot) => void): () => void {
    this.listeners.add(fn);
    fn(this.snapshot);
    return () => this.listeners.delete(fn);
  }

  /**
   * Applies an action from a player. `sender` is who the transport says sent it; a player can
   * only act as themselves. Returns an error message for the sender's phone, or null.
   */
  dispatch(action: Action, sender: string | 'host'): string | null {
    if (sender !== 'host') {
      if (HOST_ONLY.has(action.type)) return 'Only the host can do that';
      if (!('player' in action) || action.player !== sender) return 'You can only act for yourself';
    }
    const prevPhase = this.snapshot.state.phase;
    const prevState = this.snapshot.state;
    try {
      const { state, events } = apply(this.snapshot.state, action);
      const lines = events.flatMap((e) => narrate(state, e));
      let round = this.track(state, events, lines);
      this.pendingRound = null;
      const show = this.choreograph(prevState, state, events, round);
      if (this.pendingRound) round = this.pendingRound;
      this.snapshot = { ...this.snapshot, state, round, show: { ...show, lastAction: Date.now() } };
      this.pushLines(lines);
      const bid = action.type === 'bid';
      this.syncClock(prevPhase, bid);
      return null;
    } catch (e) {
      if (e instanceof GameError) return e.message;
      throw e;
    }
  }

  /** Keeps the round's tally for earnings season. Returns the log to store. */
  private track(state: GameState, events: GameEvent[], lines: Omit<FeedLine, 'id'>[]): RoundLog {
    const log: RoundLog = structuredClone(this.snapshot.round ?? freshRound(this.snapshot.state));
    const p = (id: string) => (log.players[id] ??= { earnings: 0, tollsIn: 0, tollsOut: 0, exchange: 0 });
    for (const e of events) {
      if (e.kind === 'toll') {
        p(e.player).tollsOut += e.amount;
        p(e.owner).tollsIn += e.amount;
      } else if (e.kind === 'company-toll') {
        p(e.player).tollsOut += e.amount;
        for (const [pid, cut] of Object.entries(e.paid ?? {})) p(pid).tollsIn += cut;
      } else if (e.kind === 'income') p(e.player).exchange += e.amount;
      else if (e.kind === 'earnings') for (const [pid, cut] of Object.entries(e.paid)) p(pid).earnings += cut;
      else if (e.kind === 'ipo' && log.startPrices[e.ticker] === undefined) log.startPrices[e.ticker] = e.price;
    }
    for (const l of lines) if (l.big && !l.privateTo && !l.text.startsWith('Earnings season')) log.headlines.push(l.text);
    log.headlines = log.headlines.slice(-12);
    return log;
  }

  /** Lays out the TV's animations and pop-ups for what just happened, one after another. */
  private choreograph(prev: GameState, next: GameState, events: GameEvent[], log: RoundLog): Show {
    const now = Date.now();
    const show: Show = { ...this.snapshot.show, spotlights: (this.snapshot.show.spotlights ?? []).filter((s) => s.until > now) };
    let t = Math.max(now, show.paceUntil);
    // Reading pauses stretch with the table's pace; animations don't.
    const k = stretchFor(show.reading);
    // Sounds, timed to what they go with; old ones drop off.
    const sounds = (show.sounds ?? []).filter((x) => x.at > now - 10000);
    let seq = show.soundSeq ?? show.sounds?.at(-1)?.id ?? 0;
    const sound = (cue: Cue, at: number) => sounds.push({ id: ++seq, cue, at });
    let landed = t;
    const queue = (s: Spotlight) => {
      // A new pop-up cuts the one before it short.
      for (const o of show.spotlights) if (o.until > s.at) o.until = s.at;
      show.spotlights = [...show.spotlights.filter((o) => o.until > o.at), s];
      if (blocksPlay(s)) t = s.until;
    };
    for (const e of events) {
      if (e.kind === 'rolled' || e.kind === 'moved') {
        // The board needs to be seen again: a lingering card steps aside.
        for (const o of show.spotlights) if (o.kind === 'card' && o.until > t) o.until = Math.max(o.at, t);
      }
      if (e.kind === 'rolled') {
        show.dice = { player: e.player, dice: e.dice, at: t };
        // The dice sound's last knock lands as the dice on screen stop.
        sound('dice', t + TIMING.diceMs - DICE_LAND_MS);
        t += TIMING.diceMs;
      } else if (e.kind === 'moved') {
        const from = prev.players[e.player]?.position ?? e.path[0]!;
        show.motion = { player: e.player, from, path: e.path, at: t };
        landed = t + e.path.length * TIMING.stepMs;
        t += e.path.length * TIMING.stepMs + TIMING.landMs;
      } else if ((e.kind === 'toll' || e.kind === 'company-toll') && e.amount >= Math.max(200, 0.1 * worthOf(prev, e.player))) {
        // Only the big ones, as the token lands.
        sound('toll', landed);
      } else if (e.kind === 'auction-won' || e.kind === 'auction-unsold') {
        sound('gavel', t);
      } else if (e.kind === 'game-over') {
        sound('finale', t);
      } else if (e.kind === 'card') {
        queue({ kind: 'card', at: t, until: t + TIMING.cardMs * k, player: e.player, deck: e.deck, title: e.title, text: e.text });
        t += TIMING.cardPaceMs * k;
      } else if (e.kind === 'ipo') {
        const c = next.companies[e.ticker];
        const ph = next.phase;
        const blocks = ph.kind === 'auction' && ph.item.kind === 'ipo' ? ph.item.blocksLeft : 0;
        const blockSize = ph.kind === 'auction' && ph.item.kind === 'ipo' ? ph.item.shares : 0;
        queue({ kind: 'ipo', at: t, until: t + TIMING.ipoMs * k, ticker: e.ticker, price: e.price, founders: e.founders, blocks, blockSize, opening: minBid(next), pool: c.pool });
      } else if (e.kind === 'ceo-rolloff') {
        const at = t;
        queue({ kind: 'rolloff', at, until: at + e.rounds.length * TIMING.rolloffRoundMs + TIMING.rolloffRevealMs * k, ticker: e.ticker, rounds: e.rounds, winner: e.winner, why: e.why });
        // A drumroll under each round; its hit lands as the second player's dice do.
        e.rounds.forEach((_, i) => sound('drumroll', at + i * TIMING.rolloffRoundMs));
      } else if (e.kind === 'auction-opened' && e.item.kind === 'ipo' && !events.some((x) => x.kind === 'ipo')) {
        const won = events.find((x) => x.kind === 'auction-won');
        queue({
          kind: 'ipo-next',
          at: t,
          until: t + TIMING.ipoNextMs * k,
          ticker: e.item.ticker,
          winner: won?.kind === 'auction-won' ? won.player : null,
          paid: won?.kind === 'auction-won' ? won.price : 0,
          blocksLeft: e.item.blocksLeft,
          blockSize: e.item.shares,
          opening: minBid(next),
        });
      } else if (e.kind === 'round' && (e.earnings ?? true)) {
        sound('bell', t);
        queue({ kind: 'earnings', at: t, until: t + TIMING.earningsMs * k, recap: this.recap(next, events, log) });
      }
    }
    show.sounds = sounds.slice(-12);
    show.soundSeq = seq;
    show.paceUntil = Math.max(show.paceUntil, t);
    return show;
  }

  /** Wraps up the round that just ended, then starts a fresh log. */
  private recap(state: GameState, events: GameEvent[], log: RoundLog): RoundRecap {
    const earnings = events.flatMap((e) => (e.kind === 'earnings' ? [{ ticker: e.ticker, total: e.total, paid: e.paid }] : []));
    const prices = COMPANIES.filter((c) => state.companies[c.ticker].status === 'active').map((c) => {
      const after = sharePrice(state, c.ticker);
      return { ticker: c.ticker, before: log.startPrices[c.ticker] ?? after, after };
    });
    const players: RoundRecap['players'] = {};
    for (const id of state.turnOrder) {
      const r = { ...(log.players[id] ?? { earnings: 0, tollsIn: 0, tollsOut: 0, exchange: 0 }) };
      r.worthAfter = worthOf(state, id);
      players[id] = r;
    }
    const every = Math.max(1, state.config.earningsEvery ?? 1);
    const recap: RoundRecap = { round: state.round - 1, fromRound: Math.max(1, state.round - every), earnings, prices, headlines: log.headlines, players };
    this.pendingRound = freshRound(state);
    return recap;
  }

  private pendingRound: RoundLog | null = null;

  /** The host's Skip/Start/Continue: ends the pop-up on screen now and moves everything after it up. */
  skip() {
    const now = Date.now();
    const show = this.snapshot.show;
    const on = activeSpotlight(show, now);
    if (!on) return;
    const saved = on.until - now;
    const spotlights = show.spotlights.map((s) => (s === on ? { ...s, until: now } : s.at >= on.until && blocksPlay(on) ? { ...s, at: s.at - saved, until: s.until - saved } : s));
    const paceUntil = blocksPlay(on) ? Math.max(now, show.paceUntil - saved) : show.paceUntil;
    this.snapshot = { ...this.snapshot, show: { ...show, spotlights, paceUntil }, clock: null };
    this.syncClock(null);
  }

  /** Sets the table's reading pace; it applies from the next pause on. */
  setReading(reading: Reading) {
    setReadingPref(reading);
    this.snapshot = { ...this.snapshot, show: { ...this.snapshot.show, reading } };
    this.emit();
  }

  /**
   * The host's "skip their turn" for a stalled player: answers whatever is waiting on anyone with
   * its safe default (declining, holding out, walking away), then ends the turn.
   */
  skipStalled() {
    const who = this.snapshot.state.turnOrder[this.snapshot.state.current];
    for (let guard = 0; guard < 12; guard++) {
      const s = this.snapshot.state;
      if (s.phase.kind === 'game-over' || s.turnOrder[s.current] !== who) return;
      const action = stallDefault(s);
      if (!action || this.dispatch(action, 'host')) return;
    }
  }

  dispose() {
    this.cpu.dispose();
    if (this.timer) clearTimeout(this.timer);
    this.listeners.clear();
  }

  private pushLines(lines: Omit<FeedLine, 'id'>[]) {
    if (lines.length === 0) return this.emit();
    const feed = [...this.snapshot.feed, ...lines.map((l) => ({ ...l, id: this.nextLine++ }))].slice(-FEED_KEEP);
    this.snapshot = { ...this.snapshot, feed };
    this.emit();
  }

  /** Starts, restarts (on a new bid) or stops the countdown to match the phase. */
  private syncClock(prev: GameState['phase'] | null, bid = false) {
    const phase = this.snapshot.state.phase;
    const bidding = phase.kind === 'auction' || phase.kind === 'fire-sale';
    const k = stretchFor(this.snapshot.show.reading);
    // Auctions are about reacting, so they stretch less than votes and founders' choices.
    const secs = { auction: AUCTION_SECONDS * (1 + (k - 1) * 0.6), vote: VOTE_SECONDS * k, founders: FOUNDERS_SECONDS * k };
    const samePhase = prev !== null && prev.kind === phase.kind && JSON.stringify(itemOf(prev)) === JSON.stringify(itemOf(phase));
    let clock = this.snapshot.clock;
    if (bidding) {
      const start = Math.max(Date.now(), this.snapshot.show.paceUntil);
      if (!clock || clock.kind !== 'auction' || !samePhase || bid) clock = { kind: 'auction', deadline: start + secs.auction * 1000, total: secs.auction * 1000 };
    } else if (phase.kind === 'vote') {
      const start = Math.max(Date.now(), this.snapshot.show.paceUntil);
      if (!clock || clock.kind !== 'vote' || !samePhase) clock = { kind: 'vote', deadline: start + secs.vote * 1000, total: secs.vote * 1000 };
    } else if (phase.kind === 'founders') {
      const start = Math.max(Date.now(), this.snapshot.show.paceUntil);
      if (!clock || clock.kind !== 'founders' || !samePhase) clock = { kind: 'founders', deadline: start + secs.founders * 1000, total: secs.founders * 1000 };
    } else clock = null;

    if (clock !== this.snapshot.clock) {
      this.snapshot = { ...this.snapshot, clock };
      if (this.timer) clearTimeout(this.timer);
      this.timer = null;
      if (clock) {
        const kind = clock.kind;
        const close = kind === 'auction' ? 'closeAuction' : kind === 'vote' ? 'closeVote' : 'closeFounders';
        this.timer = setTimeout(() => this.dispatch({ type: close }, 'host'), Math.max(0, clock.deadline - Date.now()));
      }
    }
    this.emit();
  }

  private emit() {
    this.save(this.snapshot);
    for (const fn of this.listeners) fn(this.snapshot);
  }
}

function itemOf(phase: GameState['phase']) {
  if (phase.kind === 'auction') return phase.item;
  if (phase.kind === 'fire-sale') return phase.lots[0];
  if (phase.kind === 'vote') return [phase.ticker, phase.challenger];
  if (phase.kind === 'founders') return phase.ticker;
  return null;
}

// --- What each screen is allowed to see -----------------------------------------

/** The TV's copy: every player's cash hidden, deck order hidden, private lines removed. */
export function tvView(s: HostSnapshot): HostSnapshot {
  const state = structuredClone(s.state);
  // Cash is private until the game is over.
  if (state.phase.kind !== 'game-over') for (const p of Object.values(state.players)) p.cash = -1;
  // The worth-by-round record gives away cash: only once it's over.
  if (state.phase.kind !== 'game-over') delete state.stats;
  state.decks = { daily: [], newsflash: [] };
  state.deals = []; // offers stay between the two players until accepted
  return { state, clock: s.clock, show: hideWorth(s.show, null), feed: s.feed.filter((l) => !l.privateTo) };
}

/** Net worth is cash-revealing: each phone sees only its own. */
function hideWorth(show: Show, keep: string | null): Show {
  return {
    ...show,
    spotlights: (show.spotlights ?? []).map((sp) => {
      if (sp.kind !== 'earnings') return sp;
      const players: RoundRecap['players'] = {};
      for (const [id, r] of Object.entries(sp.recap.players)) players[id] = id === keep ? r : { ...r, worthBefore: undefined, worthAfter: undefined };
      return { ...sp, recap: { ...sp.recap, players } };
    }),
  };
}

/** A phone's copy: only its own cash, and only its own private lines. */
export function phoneView(s: HostSnapshot, playerId: string): HostSnapshot {
  const state = structuredClone(s.state);
  if (state.phase.kind !== 'game-over') for (const p of Object.values(state.players)) if (p.id !== playerId) p.cash = -1;
  if (state.phase.kind !== 'game-over') delete state.stats;
  state.decks = { daily: [], newsflash: [] };
  state.deals = state.deals.filter((d) => d.from === playerId || d.to === playerId);
  return { state, clock: s.clock, show: hideWorth(s.show, playerId), feed: s.feed.filter((l) => !l.privateTo || l.privateTo === playerId) };
}
