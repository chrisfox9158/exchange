// The host runs the game: it holds the real state, applies actions, runs the auction and vote
// countdowns, keeps the TV's running commentary, and saves after every change so a refresh
// picks up where the game left off. It knows nothing about the network; transports plug in.

import { apply, createGame, type NewPlayer } from '../engine/game';
import { GameError, type Action, type GameEvent, type GameState } from '../engine/state';
import { narrate, type FeedLine } from './narrate';

/** A countdown the host is running: auctions and votes close themselves when it hits zero. */
export interface Clock {
  kind: 'auction' | 'vote';
  /** Epoch milliseconds when it closes. */
  deadline: number;
}

/** What the TV animates, and when. All times are epoch milliseconds. */
export interface Show {
  dice: { player: string; dice: [number, number]; at: number } | null;
  /** A token hopping along its path; `from` is where it started. */
  motion: { player: string; from: string; path: string[]; at: number } | null;
  card: { player: string; deck: 'daily' | 'newsflash'; title: string; text: string; at: number } | null;
  /** Phones hold the next choice until the TV has caught up. */
  paceUntil: number;
}

export interface HostSnapshot {
  state: GameState;
  feed: FeedLine[];
  clock: Clock | null;
  show: Show;
}

/** Animation timing, shared by the host (for pacing) and the TV (for drawing). */
export const TIMING = { diceMs: 1000, stepMs: 240, landMs: 500, cardMs: 4200, cardPaceMs: 2200 };

export function noShow(): Show {
  return { dice: null, motion: null, card: null, paceUntil: 0 };
}

export const AUCTION_SECONDS = 10;
export const VOTE_SECONDS = 25;
const FEED_KEEP = 60;

/** Actions only the host's own clock may send. */
const HOST_ONLY = new Set(['closeAuction', 'closeVote']);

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
    this.snapshot = { state: initial, feed, clock: null, show: noShow() };
    this.nextLine = (feed.at(-1)?.id ?? 0) + 1;
    this.syncClock(null);
  }

  static start(players: NewPlayer[], seed = Date.now() % 2147483647, save?: (s: HostSnapshot) => void): Host {
    const host = new Host(createGame(players, seed), save);
    host.pushLines([{ text: `${players[0]!.name} goes first. Everyone starts on the Exchange.`, big: true }]);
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
      const lines = events.map((e) => narrate(state, e)).filter((l): l is Omit<FeedLine, 'id'> => l !== null);
      this.snapshot = { ...this.snapshot, state, show: this.choreograph(prevState, events) };
      this.pushLines(lines);
      const bid = action.type === 'bid';
      this.syncClock(prevPhase, bid);
      return null;
    } catch (e) {
      if (e instanceof GameError) return e.message;
      throw e;
    }
  }

  /** Lays out the TV's animations for what just happened, one after another. */
  private choreograph(prev: GameState, events: GameEvent[]): Show {
    const now = Date.now();
    const show: Show = { ...this.snapshot.show };
    let t = Math.max(now, show.paceUntil > now ? show.paceUntil : now);
    for (const e of events) {
      if (e.kind === 'rolled') {
        show.dice = { player: e.player, dice: e.dice, at: t };
        t += TIMING.diceMs;
      } else if (e.kind === 'moved') {
        const from = prev.players[e.player]?.position ?? e.path[0]!;
        show.motion = { player: e.player, from, path: e.path, at: t };
        t += e.path.length * TIMING.stepMs + TIMING.landMs;
      } else if (e.kind === 'card') {
        show.card = { player: e.player, deck: e.deck, title: e.title, text: e.text, at: t };
        t += TIMING.cardPaceMs;
      }
    }
    show.paceUntil = Math.max(show.paceUntil, t);
    return show;
  }

  dispose() {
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
    const samePhase = prev !== null && prev.kind === phase.kind && JSON.stringify(itemOf(prev)) === JSON.stringify(itemOf(phase));
    let clock = this.snapshot.clock;
    if (bidding) {
      const start = Math.max(Date.now(), this.snapshot.show.paceUntil);
      if (!clock || clock.kind !== 'auction' || !samePhase || bid) clock = { kind: 'auction', deadline: start + AUCTION_SECONDS * 1000 };
    } else if (phase.kind === 'vote') {
      const start = Math.max(Date.now(), this.snapshot.show.paceUntil);
      if (!clock || clock.kind !== 'vote' || !samePhase) clock = { kind: 'vote', deadline: start + VOTE_SECONDS * 1000 };
    } else clock = null;

    if (clock !== this.snapshot.clock) {
      this.snapshot = { ...this.snapshot, clock };
      if (this.timer) clearTimeout(this.timer);
      this.timer = null;
      if (clock) {
        const kind = clock.kind;
        this.timer = setTimeout(() => this.dispatch({ type: kind === 'auction' ? 'closeAuction' : 'closeVote' }, 'host'), Math.max(0, clock.deadline - Date.now()));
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
  return null;
}

// --- What each screen is allowed to see -----------------------------------------

/** The TV's copy: every player's cash hidden, deck order hidden, private lines removed. */
export function tvView(s: HostSnapshot): HostSnapshot {
  const state = structuredClone(s.state);
  for (const p of Object.values(state.players)) p.cash = -1;
  state.decks = { daily: [], newsflash: [] };
  return { state, clock: s.clock, show: s.show, feed: s.feed.filter((l) => !l.privateTo) };
}

/** A phone's copy: only its own cash, and only its own private lines. */
export function phoneView(s: HostSnapshot, playerId: string): HostSnapshot {
  const state = structuredClone(s.state);
  for (const p of Object.values(state.players)) if (p.id !== playerId) p.cash = -1;
  state.decks = { daily: [], newsflash: [] };
  return { state, clock: s.clock, show: s.show, feed: s.feed.filter((l) => !l.privateTo || l.privateTo === playerId) };
}
