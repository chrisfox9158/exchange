// The TV's side of the game. It runs the rules, seats the players, and decides what each
// phone may see. In a single race a player picks one of four horses and rides.
import { HostLink } from '@shared/net';
import { mood, ride, type RiderMood } from '../bots/rider';
import { computers as computerStables, decide, gather } from '../bots/season';
import { cardsOf, type RaceCard } from '../engine/calendar';
import { CIRCUIT, layoutOf, meeting, type TrackId } from '../engine/circuit';
import { groundFor } from '../engine/conditions';
import { fillField, PICKS } from '../engine/names';
import { apply, behind, clock, GATES, margin, order, rideView, startRace, TICK, togo, type RaceAction, type RaceState, type RideView, type Style } from '../engine/race';
import { apply as applySeason, JOBS, newSeason, stableOf, type Season, type SeasonAction } from '../engine/season';
import type { Horse } from '../engine/horse';
import type { Weather } from '../engine/weather';
import { COLORS } from '../tv/looks';
import { seasonView, type SeasonView } from './seasonView';

export const ROOM = 'dynasty-game-';
const SAVE = 'dynasty.season.v1';
const RIVALS = ['Copper Creek', 'Tall Pine Farm', 'Sorrell and Sons'];
/** Only these may come from a phone. The rest of the season's actions belong to the TV. */
const ASKS = ['job', 'enter', 'vote', 'bye', 'buyPlain', 'retire', 'geld', 'name', 'ready'] as const;
function asked(a: Ask | undefined): Ask | null {
  if (!a || typeof a !== 'object' || !ASKS.includes(a.type)) return null;
  if (a.type === 'job') return JOBS.includes(a.job?.name) ? a : null;
  if (a.type === 'enter') return a.slot === 'main' || a.slot === 'minor' ? a : null;
  if (a.type === 'buyPlain') return a.age === 2 || a.age === 3 ? a : null;
  if (a.type === 'retire') return a.to === 'breeding' || a.to === 'away' ? a : null;
  if (a.type === 'name') return typeof a.name === 'string' ? a : null;
  return a;
}
/** Ranch time is capped, with a warning when a minute is left. */
export const RANCH_SECONDS = 300;

/** What a phone may ask for in the season. The host fills in whose stable it is. */
export type Ask = SeasonAction extends infer A ? (A extends { stable: string } ? Omit<A, 'stable'> : never) : never;
export type Say = { k: 'season'; ask: Ask } | { k: 'setup'; style?: Style; color?: string } | { k: 'ride'; steer: -1 | 0 | 1; reins: boolean } | { k: 'whip'; seen?: number };

export interface Card {
  race: string;
  track: string;
  distance: number;
  turns: number;
  turf: boolean;
  /** Whip timing prompts are on for this race. */
  timing: boolean;
  weather: Weather;
}
export interface ResultRow {
  gate: number;
  name: string;
  owner: string | null;
  gap: string;
  time: string;
}
export type See =
  | { phase: 'lobby'; card: Card; style: Style; color: string; taken: string[]; players: { name: string; color: string }[] }
  | { phase: 'race'; card: Card; color: string; ride: RideView }
  | { phase: 'season'; color: string; view: SeasonView; why: string | null }
  | { phase: 'result'; card: Card; color: string; gate: number; rows: ResultRow[] };

export interface Seat {
  id: string;
  token: string;
  name: string;
  style: Style;
  color: string;
  here: boolean;
  gate: number | null;
  /** Race time when its phone last spoke. */
  heard: number;
}

export class RaceHost {
  phase: 'lobby' | 'season' | 'race' | 'result' = 'lobby';
  season: Season | null = null;
  /** Seconds left at the ranch, counted down by the TV. Null when nothing is timed. */
  left: number | null = null;
  held = false;
  /** Computer riders take every horse, because the table voted not to ride. */
  private auto = false;
  private since = 0;
  private whys = new Map<string, string>();
  private clock: ReturnType<typeof setInterval> | null = null;
  track: TrackId = 'grange';
  timing = true;
  weather: Weather = 'clear';
  seats: Seat[] = [];
  status = 'Opening the room…';
  prev: RaceState | null = null;
  now: RaceState | null = null;
  /** How far between the last two ticks the picture should be, 0 to 1. */
  between = 0;
  private link: HostLink<Say, See>;
  private moods: RiderMood[] = [];
  private owed = 0;
  private ticks = 0;
  private listeners = new Set<() => void>();
  private rest = 0;
  version = 0;
  /** Counts the races run, so the picture knows a new one from a rerun. */
  race = 0;

  constructor(readonly code: string) {
    this.link = new HostLink<Say, See>(ROOM, code, {
      onHello: (token, name) => this.hello(token, name),
      onSeated: () => this.changed(),
      onSay: (id, say) => this.hear(id, say),
      onGone: (id) => {
        const s = this.seats.find((x) => x.id === id);
        if (!s) return;
        s.here = false;
        this.act(s, { type: 'ride', gate: s.gate ?? -1, steer: 0, reins: false });
        if (this.phase === 'lobby' || this.phase === 'season') this.changed();
      },
      onStatus: (s) => {
        this.status = s;
        this.changed();
      },
    });
  }

  subscribe = (f: () => void) => {
    this.listeners.add(f);
    return () => this.listeners.delete(f);
  };
  private changed() {
    this.version++;
    this.link.broadcast((id) => this.see(id));
    for (const f of this.listeners) f();
  }

  // --- Seats ---

  private hello(token: string, name: string): { playerId: string } | { refuse: string } {
    const known = this.seats.find((s) => s.token === token);
    if (known) {
      known.here = true;
      known.name = name || known.name;
      return { playerId: known.id };
    }
    if (this.season) {
      // A saved season opens under a new room code, so an empty seat is known by its name.
      const mine = this.seats.find((s) => !s.here && s.name.toLowerCase() === name.toLowerCase());
      if (!mine) return { refuse: 'This season has already started. To take back a stable, join with the same name as before.' };
      mine.token = token;
      mine.here = true;
      return { playerId: mine.id };
    }
    if (this.phase === 'lobby') this.seats = this.seats.filter((s) => s.here);
    if (this.seats.length >= GATES) return { refuse: 'All eight gates are taken.' };
    const free = COLORS.find((c) => !this.seats.some((s) => s.color === c.id))!;
    const seat: Seat = { id: `p${Date.now().toString(36)}${this.seats.length}`, token, name: name || 'Rider', style: PICKS[this.seats.length % PICKS.length]!.style, color: free.id, here: true, gate: null, heard: 0 };
    this.seats.push(seat);
    return { playerId: seat.id };
  }

  /** A rider on the TV's own keyboard, for trying things out alone. */
  keyboard(on: boolean) {
    if (on) this.hello('keyboard', 'Keyboard');
    else this.seats = this.seats.filter((s) => s.token !== 'keyboard');
    this.changed();
  }
  hearKeyboard(say: Exclude<Say, { k: 'season' }>) {
    const s = this.seats.find((x) => x.token === 'keyboard');
    if (s) this.hear(s.id, say);
  }

  private hear(id: string, say: Say) {
    const s = this.seats.find((x) => x.id === id);
    if (!s) return;
    if (say.k === 'season') {
      const ask = asked(say.ask);
      if (this.season && ask) this.manage({ ...ask, stable: s.id } as SeasonAction);
      return;
    }
    if (say.k === 'setup') {
      if (this.phase === 'race') return;
      if (say.style && PICKS.some((p) => p.style === say.style)) s.style = say.style;
      if (say.color && COLORS.some((c) => c.id === say.color) && !this.seats.some((o) => o !== s && o.color === say.color)) s.color = say.color;
      this.changed();
    } else if (say.k === 'ride') this.act(s, { type: 'ride', gate: s.gate ?? -1, steer: say.steer === 1 ? 1 : say.steer === -1 ? -1 : 0, reins: !!say.reins });
    else if (say.k === 'whip') this.act(s, { type: 'whip', gate: s.gate ?? -1, ...(typeof say.seen === 'number' ? { seen: say.seen } : {}) });
  }
  private act(s: Seat, a: RaceAction) {
    s.heard = this.now?.t ?? 0;
    if (this.phase === 'race' && !this.auto && this.now && s.gate !== null) this.now = apply(this.now, a).state;
  }

  // --- The race ---

  choose(track: TrackId) {
    this.track = track;
    this.changed();
  }

  setTiming(on: boolean) {
    this.timing = on;
    this.changed();
  }

  setWeather(w: Weather) {
    this.weather = w;
    this.changed();
  }

  start(seed = Math.floor(Math.random() * 2 ** 31)) {
    this.seats = this.seats.filter((s) => s.here);
    this.auto = false;
    const { field, seed: next } = fillField(
      this.seats.map((s) => ({ ...PICKS.find((p) => p.style === s.style)!, owner: s.id })),
      seed,
    );
    // Two players may bring the same horse: number the second one.
    const seen = new Map<string, number>();
    for (const h of field) {
      const n = (seen.get(h.name) ?? 0) + 1;
      seen.set(h.name, n);
      if (n > 1) h.name = `${h.name} ${['', '', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'][n]}`;
    }
    this.load(field, next);
  }
  private load(field: Horse[], next: number) {
    for (const s of this.seats) {
      const g = field.findIndex((h) => h.owner === s.id);
      s.gate = g < 0 ? null : g;
    }
    this.now = this.prev = startRace(layoutOf(this.track), field, next, this.timing && !this.auto ? this.seats.filter((s) => s.token !== 'keyboard' && s.gate !== null).map((s) => s.gate!) : [], groundFor(this.weather, !!meeting(this.track).turf));
    this.moods = field.map((h) => mood(h, Math.random));
    this.owed = this.ticks = this.rest = 0;
    this.race++;
    this.phase = 'race';
    this.changed();
  }

  lobby() {
    this.phase = this.season ? 'season' : 'lobby';
    this.now = this.prev = null;
    for (const s of this.seats) s.gate = null;
    this.changed();
  }

  // --- The season ---

  /** Everyone at the table gets a stable, and up to three computer stables join them. */
  startSeason(seed = Math.floor(Math.random() * 2 ** 31)) {
    this.seats = this.seats.filter((s) => s.here && s.token !== 'keyboard');
    const people = this.seats.map((s) => ({ id: s.id, name: `${s.name} Farm`, owner: s.name, color: s.color, cpu: false }));
    const free = COLORS.filter((c) => !this.seats.some((s) => s.color === c.id));
    const rivals = RIVALS.slice(0, Math.min(RIVALS.length, GATES - people.length)).map((name, i) => ({ id: `cpu${i}`, name, owner: 'Computer', color: free[i]!.id, cpu: true }));
    this.season = newSeason([...people, ...rivals], seed);
    this.arrive();
  }
  static saved(): boolean {
    return !!localStorage.getItem(SAVE);
  }
  resume() {
    try {
      const { season, seats } = JSON.parse(localStorage.getItem(SAVE)!) as { season: Season; seats: Seat[] };
      // Phones already in the lobby say hello again and are matched to their old stables.
      this.seats = seats.map((s) => ({ ...s, here: false, gate: null, heard: 0 }));
      this.season = season;
      this.arrive();
      this.link.drop(() => true);
    } catch {
      localStorage.removeItem(SAVE);
      this.changed();
    }
  }
  leaveSeason() {
    this.season = null;
    this.lobby();
  }
  private save() {
    if (this.season) localStorage.setItem(SAVE, JSON.stringify({ season: this.season, seats: this.seats }));
  }

  manage(a: SeasonAction): void {
    if (!this.season) return;
    const { state, events } = applySeason(this.season, a);
    const was = this.season.now;
    if ('stable' in a) this.whys.delete(a.stable);
    for (const e of events) if (e.type === 'refused') this.whys.set(e.stable, e.why);
    this.season = state;
    if (state.now.step !== was.step || state.now.week !== was.week || state.now.year !== was.year) return this.arrive();
    if (a.type === 'ready' && this.everyone()) return this.manage({ type: 'next' });
    this.save();
    this.changed();
  }
  /** Every person still at the table is ready. */
  private everyone(): boolean {
    const people = this.seats.filter((s) => s.here && this.season && stableOf(this.season, s.id));
    return this.season!.now.step !== 'race' && people.length > 0 && people.every((s) => this.season!.ready.includes(s.id));
  }

  /** A new step has begun. */
  private arrive() {
    this.season = computerStables(this.season!);
    const { step, week } = this.season.now;
    this.since = Date.now();
    this.track = cardsOf(week).main.track;
    this.weather = 'clear';
    this.phase = 'season';
    this.now = this.prev = null;
    for (const s of this.seats) s.gate = null;
    this.whys.clear();
    if (this.clock) clearInterval(this.clock);
    this.clock = null;
    this.left = step === 'ranch' ? RANCH_SECONDS : null;
    if (step === 'ranch')
      this.clock = setInterval(() => {
        if (this.held || this.left === null) return;
        this.left--;
        if (this.left <= 0) this.manage({ type: 'next' });
        else if (this.left % 5 === 0 || this.left === 60) this.changed();
        else for (const f of this.listeners) { this.version++; f(); }
      }, 1000);
    this.save();
    if (step === 'race') this.runSeasonRace();
    else this.changed();
  }
  /** The TV's own button. It waits a moment after a step begins, so a late press can't skip one. */
  moveOn() {
    if (Date.now() - this.since > 700) this.manage({ type: 'next' });
  }
  hold(on: boolean) {
    this.held = on;
    this.changed();
  }

  /** The main race on the big screen. If the table voted not to ride, it opens at the last half mile. */
  private runSeasonRace() {
    const st = this.season!;
    this.weather = st.weather;
    const { field } = gather(st, 'main');
    for (const h of field) if (!this.seats.some((s) => s.id === h.owner)) h.owner = null;
    this.auto = !st.riding;
    this.load(field, st.seed ^ 0x51f3);
    if (this.auto) while (Math.min(...this.now!.runners.map((r) => togo(this.now!, r))) > 805) {
      this.now = this.prev = apply(this.now!, { type: 'tick' }).state;
      if (++this.ticks % 3 === 0) this.computers();
    }
    this.changed();
  }
  /** Back from the race to the results of both. */
  finishSeasonRace() {
    const st = this.season;
    if (!st || !this.now || this.phase !== 'result') return;
    const main = order(this.now).map((g) => st.field.main[g]!);
    this.season = applySeason(st, { type: 'finish', slot: 'main', order: main }).state;
    this.season = applySeason(this.season, { type: 'finish', slot: 'minor', order: decide(this.season, 'minor') }).state;
    this.manage({ type: 'next' });
  }

  /** The last strides play slowly, so a close finish can be seen. */
  pace(): number {
    const st = this.now;
    if (!st) return 1;
    const o = order(st);
    const first = st.runners[o[0]!]!;
    if (first.finish === null) return togo(st, first) < 9 ? 0.3 : 1;
    return st.finished < 2 && st.t - first.finish < 0.35 ? 0.3 : 1;
  }

  /** Moves the race on by real seconds. Returns how much race time passed. */
  advance(seconds: number): number {
    if (this.phase === 'lobby' || this.phase === 'season' || !this.now) return 0;
    const dt = Math.min(0.1, seconds) * this.pace();
    this.owed += dt;
    while (this.owed >= TICK) {
      this.owed -= TICK;
      this.prev = this.now;
      this.now = apply(this.now, { type: 'tick' }).state;
      this.ticks++;
      if (this.ticks % 3 === 0) {
        if (this.phase === 'race') this.computers();
        for (const s of this.seats) {
          const r = s.gate === null || s.token === 'keyboard' ? null : this.now.runners[s.gate];
          if (r && (r.steer || r.reins) && this.now.t - s.heard > 2.5) this.act(s, { type: 'ride', gate: s.gate!, steer: 0, reins: false });
        }
        this.link.broadcast((id) => (this.phase === 'race' ? this.see(id) : null));
      }
      if (this.phase === 'race' && this.now.finished === GATES) {
        this.rest += TICK;
        if (this.rest > 1.2) {
          this.phase = 'result';
          this.changed();
        }
      }
    }
    this.between = this.owed / TICK;
    return dt;
  }

  private computers() {
    this.now!.runners.forEach((r, g) => {
      if ((r.owner && !this.auto) || r.finish !== null) return;
      const a = ride(rideView(this.now!, g), this.moods[g]!, r.style);
      if (a.reins !== r.reins) this.now = apply(this.now!, { type: 'ride', gate: g, steer: 0, reins: a.reins }).state;
      if (a.whip) this.now = apply(this.now!, { type: 'whip', gate: g }).state;
    });
  }

  // --- What each screen sees ---

  card(): Card {
    const m = meeting(this.track);
    const race: RaceCard | null = this.season ? cardsOf(this.season.now.week).main : null;
    return { race: race?.name ?? m.race, track: m.track, distance: m.distance, turns: layoutOf(this.track).turns, turf: !!m.turf, timing: this.timing, weather: this.weather };
  }
  rows(): ResultRow[] {
    const st = this.now!;
    const names = new Map(this.seats.map((s) => [s.id, s.name]));
    return order(st).map((g, i) => {
      const r = st.runners[g]!;
      return { gate: g, name: r.name, owner: r.owner ? (names.get(r.owner) ?? null) : null, gap: i ? margin(behind(st, g)) : 'Won', time: r.finish === null ? '' : clock(r.finish) };
    });
  }
  private see(id: string): See | null {
    const s = this.seats.find((x) => x.id === id);
    if (!s) return null;
    if (this.season && (this.phase === 'season' || s.gate === null || (this.auto && this.phase === 'race')))
      return { phase: 'season', color: s.color, view: seasonView(this.season, s.id, { left: this.left, racing: this.phase !== 'season' }), why: this.whys.get(s.id) ?? null };
    const card = this.card();
    if (this.phase === 'lobby' || s.gate === null)
      return { phase: 'lobby', card, style: s.style, color: s.color, taken: this.seats.filter((o) => o !== s).map((o) => o.color), players: this.seats.filter((o) => o.here).map((o) => ({ name: o.name, color: o.color })) };
    if (this.phase === 'result') return { phase: 'result', card, color: s.color, gate: s.gate, rows: this.rows() };
    const ride = rideView(this.now!, s.gate);
    const names = new Map(this.seats.map((x) => [x.id, x.name]));
    ride.order = ride.order.map((o) => ({ ...o, owner: o.owner ? (names.get(o.owner) ?? null) : null }));
    return { phase: 'race', card, color: s.color, ride };
  }

  close() {
    if (this.clock) clearInterval(this.clock);
    this.link.close();
  }
}

export { CIRCUIT };
