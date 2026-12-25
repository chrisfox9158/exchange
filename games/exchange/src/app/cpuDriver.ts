// Plays the CPU seats inside the host. After every change it waits for the TV to finish showing
// what happened, pauses like a person would, then asks each CPU whether it has something to do,
// the player whose turn it is first. Auctions get a longer, varied pause so people can outbid.

import { cpuAction, PERSONAS, type Persona } from '../bots/cpu';
import type { Action } from '../engine/state';
import { activeSpotlight, blocksPlay, type Host, stretchFor } from './host';

/** A CPU's pause before each move on its own turn, long enough for people to read what happened. */
const THINK_MS = 2200;
/** Extra reading time for each headline since the CPUs last moved, by its length, up to a cap. */
const READ_MS_PER_CHAR = 30;
const READ_CAP_MS = 4500;

export class CpuDriver {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private unsubscribe: () => void;
  /** Actions the rules refused in the current state, so a CPU doesn't retry them forever. */
  private refused = new Set<string>();
  private refusedFor: unknown = null;

  constructor(private host: Host, private rand: () => number = Math.random) {
    this.unsubscribe = host.subscribe(() => this.kick());
  }

  dispose() {
    this.unsubscribe();
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  private cpus(): { id: string; persona: Persona }[] {
    const s = this.host.current.state;
    return s.turnOrder
      .filter((id) => s.players[id]!.cpu && !s.players[id]!.out)
      .map((id) => ({ id, persona: (PERSONAS.includes(s.players[id]!.cpu as Persona) ? s.players[id]!.cpu : 'banker') as Persona }));
  }

  /** When the pending step is due, so a sooner reason to act (a skipped pop-up) can bring it forward. */
  private due = 0;
  /** The newest feed line the CPUs had seen when they last moved. */
  private readUpTo = 0;

  private kick() {
    if (this.cpus().length === 0) return;
    const { state, show, clock } = this.host.current;
    if (state.phase.kind === 'game-over') return;
    const now = Date.now();
    // Let the TV finish: the move, and any pop-up that holds play (unless the host skips it).
    const spot = activeSpotlight(show, now);
    const waitFor = Math.max(show.paceUntil, spot && blocksPlay(spot) ? spot.until : 0);
    const bidding = state.phase.kind === 'auction' || state.phase.kind === 'fire-sale';
    const k = stretchFor(show.reading);
    let think = bidding ? 1400 + this.rand() * 2200 : state.phase.kind === 'vote' || state.phase.kind === 'founders' ? 2500 + this.rand() * 1500 : THINK_MS + this.rand() * 600;
    // Time to read the headlines that came up since the CPUs last moved (not during auctions,
    // where the countdown sets the pace).
    if (!bidding) {
      const fresh = this.host.current.feed.filter((l) => l.id > this.readUpTo && l.big && !l.privateTo);
      think += Math.min(READ_CAP_MS * k, fresh.reduce((n, l) => n + l.text.length * READ_MS_PER_CHAR * k, 0));
    }
    // Never think past a countdown: act with a couple of seconds still on the clock.
    const start = Math.max(now, waitFor);
    if (clock) think = Math.max(300, Math.min(think, clock.deadline - start - 2000));
    const due = start + think;
    if (this.timer && this.due <= due) return;
    if (this.timer) clearTimeout(this.timer);
    this.due = due;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.step();
    }, due - now);
  }

  private step() {
    const { state, show, feed } = this.host.current;
    this.readUpTo = feed.at(-1)?.id ?? this.readUpTo;
    if (state.phase.kind === 'game-over') return;
    const now = Date.now();
    const spot = activeSpotlight(show, now);
    if (now < show.paceUntil || (spot && blocksPlay(spot))) return this.kick();
    if (this.refusedFor !== state) {
      this.refused.clear();
      this.refusedFor = state;
    }
    const current = state.turnOrder[state.current];
    const order = this.cpus().sort((a, b) => (a.id === current ? -1 : b.id === current ? 1 : 0));
    for (const { id, persona } of order) {
      const action = cpuAction(state, id, persona, this.rand);
      if (!action) continue;
      const key = `${id}:${JSON.stringify(action)}`;
      if (this.refused.has(key)) {
        const fallback = this.fallback(id, action);
        if (!fallback || this.refused.has(`${id}:${JSON.stringify(fallback)}`)) continue;
        if (this.try(id, fallback)) return;
        continue;
      }
      if (this.try(id, action)) return;
    }
    // Nothing to do (waiting on a person), or every choice was refused: look again after the next change.
  }

  /** Dispatches; true when the game took it (the next change re-arms the driver). */
  private try(id: string, action: Action): boolean {
    const err = this.host.dispatch(action, id);
    if (err === null) return true;
    this.refused.add(`${id}:${JSON.stringify(action)}`);
    // Try again shortly with whatever else it might do.
    if (!this.timer) { this.due = Date.now() + 300; this.timer = setTimeout(() => ((this.timer = null), this.step()), 300); }
    return false;
  }

  /** When a CPU's first choice is refused, the safe move for that moment. */
  private fallback(id: string, action: Action): Action | null {
    const ph = this.host.current.state.phase;
    if (ph.kind === 'end-turn' && action.type !== 'endTurn') return { type: 'endTurn', player: id };
    if (ph.kind === 'buy-lot' && action.type === 'buyLot') return { type: 'declineLot', player: id };
    if (ph.kind === 'company-offer') return { type: 'companyDecision', player: id, accept: false };
    if (ph.kind === 'buyout-force') return { type: 'forceBuyout', player: id, pay: false };
    if (ph.kind === 'founders' && action.type === 'founderChoice') return { ...action, join: !action.join };
    if (action.type === 'respondDeal' && action.accept) return { ...action, accept: false };
    if (action.type === 'respondBuyout' && action.accept) return { ...action, accept: false };
    if (action.type === 'respondJoin' && action.join) return { ...action, join: false };
    return null;
  }
}
