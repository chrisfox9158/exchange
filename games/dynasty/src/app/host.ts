// The TV's side of the game. It runs the rules, seats the players, and decides what each
// phone may see. In a single race a player picks one of four horses and rides.
import { HostLink } from '@shared/net';
import { mood, ride, type RiderMood } from '../bots/rider';
import { computers as computerStables, gather } from '../bots/season';
import { answers, bidFor, meets } from '../bots/stable';
import { OPEN, START } from '../engine/buildings';
import { anyone, lookFrom, type Avatar } from '../engine/avatar';
import { cardsOf, type RaceCard, type Slot } from '../engine/calendar';
import { CIRCUIT, layoutOf, meeting, type TrackId } from '../engine/circuit';
import { groundFor } from '../engine/conditions';
import { fillField, PICKS } from '../engine/names';
import { apply, behind, clock, GATES, margin, order, rideView, startRace, TICK, togo, type RaceAction, type RaceState, type RideView, type Style } from '../engine/race';
import { CARES } from '../engine/health';
import { CHEATS } from '../engine/shady';
import { firstPeople, seatRiders } from '../engine/people';
import { apply as applySeason, blank, horsesOf, JOBS, newSeason, clean, nobody, ownerLook, paySheet, racesOf, stableOf, standings, type Season, type SeasonAction } from '../engine/season';
import { storyOf } from '../engine/headlines';
import { isPerk, PERKS, type Perk } from '../engine/perks';
import { ABILITIES, type Horse } from '../engine/horse';
import { FEEDS } from '../engine/life';
import { insides } from '../engine/generator';
import { PIECES } from '../engine/tack';
import { nextBid, selling } from '../engine/market';
import { LONGEST_STABLE, newStableName } from '../engine/stableNames';
import type { Weather } from '../engine/weather';
import { COLORS, mainOf, wearable, type Hide } from '../tv/looks';
import { hideOf, seasonView, type SeasonView } from './seasonView';

export const ROOM = 'dynasty-game-';
const SAVE = 'dynasty.season.v2';
/** Computer stables, and who owns them. */
const RIVALS = [['Copper Creek', 'Dale Whitcomb'], ['Tall Pine Farm', 'Estelle Marchand'], ['Sorrell and Sons', 'Everett Sorrell']] as const;
/** The longest name a stable can have. */
export const FARM = LONGEST_STABLE;
/** Strength became Agility and Heart became Grit. Older saves use the old names. */
const updated = (save: string) => save.replaceAll('"strength"', '"agility"').replaceAll('"heart"', '"grit"');
/** Only these may come from a phone. The rest of the season's actions belong to the TV. */
const ASKS = ['job', 'feed', 'enter', 'vote', 'claim', 'bye', 'buy', 'buyPlain', 'sell', 'ask', 'consign', 'offer', 'answer', 'bid', 'breed', 'fee', 'retire', 'swap', 'geld', 'rename', 'name', 'build', 'vet', 'tack', 'shoes', 'sign', 'hire', 'letGo', 'switch', 'reply', 'opinion', 'dinner', 'plan', 'sponsor', 'host', 'deal', 'sendAway', 'tipOff', 'scout', 'watch', 'shut', 'books', 'ready'] as const;
const whole = (n: unknown, most = 50_000_000) => typeof n === 'number' && Number.isInteger(n) && n > 0 && n <= most;
function asked(a: Ask | undefined): Ask | null {
  if (!a || typeof a !== 'object' || !ASKS.includes(a.type)) return null;
  if (a.type === 'job') return JOBS.includes(a.job?.name) && (a.job.also === undefined || ABILITIES.includes(a.job.also)) ? a : null;
  if (a.type === 'vet') return a.care === 'check' || a.care === 'blood' || CARES.includes(a.care) ? a : null;
  if (a.type === 'tack') return a.piece === null || PIECES.includes(a.piece) ? a : null;
  if (a.type === 'build') return OPEN.includes(a.what) ? a : null;
  if (a.type === 'sponsor') return ['plain', 'fair', 'hard'].includes(a.terms) ? a : null;
  if (a.type === 'deal') return CHEATS.includes(a.what) ? a : null;
  if (a.type === 'enter') return a.slot === 'main' || a.slot === 'minor' ? a : null;
  if (a.type === 'buyPlain') return a.age === 2 || a.age === 3 ? a : null;
  if (a.type === 'feed') return FEEDS.includes(a.feed) ? a : null;
  if (a.type === 'sign') return a.amount === null || whole(a.amount) ? a : null;
  if (a.type === 'plan') return a.project === null ? a : a.project && ['cure', 'extra'].includes(a.project.kind) && typeof a.project.horse === 'string' ? { type: 'plan', project: { kind: a.project.kind, horse: a.project.horse } } : null;
  if (a.type === 'name' || a.type === 'rename') return typeof a.name === 'string' ? a : null;
  if (a.type === 'ask') return a.price === null || whole(a.price) ? a : null;
  if (a.type === 'fee') return a.fee === null || whole(a.fee) ? a : null;
  if (a.type === 'scout') return typeof a.target === 'string' ? a : null;
  if (a.type === 'watch') return typeof a.who === 'string' ? a : null;
  if (a.type === 'answer') return a.back === undefined || whole(a.back) ? a : null;
  if (a.type === 'offer' && a.with !== undefined) return typeof a.with === 'string' && (a.amount === null || a.amount === 0 || whole(a.amount)) ? a : null;
  if (a.type === 'offer' || a.type === 'bid') return (a.type === 'offer' && a.amount === null) || whole(a.amount) ? a : null;
  return a;
}
/** Ranch time is capped, with a warning when a minute is left. */
export const RANCH_SECONDS = 300;
/** The auctioneer waits this long for a first bid, and this long after each one. */
export const LOT_SECONDS = 13;
const BID_SECONDS = 7;
/** How long a sale stays on screen before the next horse comes in. */
const SOLD_SECONDS = 3;
/** The Winner's Circle turns to the week's other race after this long, until someone picks one. */
const PODIUM_SECONDS = 14;
/** How long each name from Signing Day has the TV to itself. */
const NAME_SECONDS = 4;
/** How long each page of the final story stays up. */
const PAGE_SECONDS = 14;

/** What a phone may ask for in the season. The host fills in whose stable it is. */
export type Ask = SeasonAction extends infer A ? (A extends { type: 'takeOver' } ? never : A extends { stable: string } ? Omit<A, 'stable'> : never) : never;
export type Say = { k: 'season'; ask: Ask } | { k: 'take'; stable: string; look?: Avatar } | { k: 'setup'; style?: Style; color?: string; farm?: string; look?: Avatar; perk?: Perk } | { k: 'ride'; steer: -1 | 0 | 1; reins: boolean } | { k: 'whip'; seen?: number };

/** Both races as they run, for a phone that isn't riding: gates in running order, with how far back each is. */
export interface Watch {
  togo: number;
  order: Record<Slot, [gate: number, gap: string][]>;
}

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
  /** `taken` is the main colors other stables wear. */
  | { phase: 'lobby'; mode: 'season' | 'race'; card: Card; style: Style; color: string; farm: string; look: Avatar; perk: Perk; taken: string[] }
  | { phase: 'race'; card: Card; color: string; ride: RideView }
  | { phase: 'season'; color: string; view: SeasonView; why: string | null; watch: Watch | null }
  /** Someone who came after the season began: the computer stables they could take over. */
  | { phase: 'late'; name: string; stables: { id: string; name: string; owner: string; color: string; legend: number; place: number; cash: number; horses: number }[] }
  | { phase: 'result'; card: Card; color: string; gate: number; rows: ResultRow[] };

export interface Seat {
  id: string;
  token: string;
  name: string;
  style: Style;
  color: string;
  /** What its stable will be called, and how its owner looks. */
  farm: string;
  look: Avatar;
  /** What its stable's history has left it. */
  perk: Perk;
  here: boolean;
  gate: number | null;
  /** Race time when its phone last spoke. */
  heard: number;
}

export class RaceHost {
  phase: 'lobby' | 'season' | 'race' | 'result' = 'lobby';
  season: Season | null = null;
  /** What the lobby is setting up. */
  mode: 'season' | 'race' = 'season';
  /** Who last changed how they look, so the TV can have them wave. */
  greets: string | null = null;
  /** The race whose winner stands in the Winner's Circle. */
  podium: Slot = 'main';
  private picked = false;
  /** The page of the final story on the TV: -1 for the standings, then the stables, best first. */
  page = -1;
  private turned = false;
  /** Seconds left at the ranch, counted down by the TV. Null when nothing is timed. */
  left: number | null = null;
  held = false;
  /** Seconds until the hammer falls on the horse in the ring. */
  lot = 0;
  /** The horse just sold, while the room takes it in. */
  sold: { at: number; to: string | null; for: number } | null = null;
  /** The stable whose horses the TV is showing, and the sale horse it is looking over. */
  featured: string | null = null;
  eyed = 0;
  /** Names from Signing Day the TV has told so far. */
  shown = 0;
  private hush = 0;
  /** The minor race, run on the same track at the same time. */
  minor: RaceState | null = null;
  private minorMoods: RiderMood[] = [];
  /** Coats and colors by gate, for a season's race. */
  hides: Hide[] = [];
  wears: (string | null)[] = [];
  /** Computer riders take every horse, because the table voted not to ride. */
  private auto = false;
  private since = 0;
  private whys = new Map<string, string>();
  private clock: ReturnType<typeof setInterval> | null = null;
  track: TrackId = 'grange';
  timing = true;
  weather: Weather = 'clear';
  seats: Seat[] = [];
  /** Phones that came after the season began and haven't picked a stable yet. */
  private guests: { id: string; token: string; name: string }[] = [];
  /** The TV is showing the room code during a season. */
  inviting = false;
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
        this.guests = this.guests.filter((g) => g.id !== id);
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
      if (!mine) {
        if (!this.season.stables.some((s) => s.cpu)) return { refuse: 'This season has started, and every stable has an owner. To take back your own, join with the same name as before.' };
        const guest = this.guests.find((g) => g.token === token) ?? { id: `g${token}`, token, name };
        guest.name = name || 'Rider';
        this.guests = [...this.guests.filter((g) => g !== guest), guest];
        return { playerId: guest.id };
      }
      mine.token = token;
      mine.here = true;
      return { playerId: mine.id };
    }
    if (this.phase === 'lobby') this.seats = this.seats.filter((s) => s.here);
    if (this.seats.length >= GATES) return { refuse: 'All eight gates are taken.' };
    const seat: Seat = { id: `p${Date.now().toString(36)}${this.seats.length}`, token, name: name || 'Rider', style: PICKS[this.seats.length % PICKS.length]!.style, color: this.freeColors()[0]!, farm: newStableName(Math.random, [...this.seats.map((s) => s.farm), ...RIVALS.map(([n]) => n)]), look: anyone(Math.random), perk: PERKS[Math.floor(Math.random() * PERKS.length)]!, here: true, gate: null, heard: 0 };
    this.seats.push(seat);
    this.greets = seat.id;
    return { playerId: seat.id };
  }

  /** A guest takes over a computer stable, with everything it owns and owes. */
  private take(id: string, say: Extract<Say, { k: 'take' }>) {
    const guest = this.guests.find((g) => g.id === id), own = this.season && stableOf(this.season, say.stable);
    if (!guest || !own?.cpu) return;
    const look = lookFrom(say.look);
    this.season = applySeason(this.season!, { type: 'takeOver', stable: own.id, owner: guest.name, ...(look && { look }) }).state;
    if (stableOf(this.season, own.id)!.cpu) return;
    this.guests = this.guests.filter((g) => g !== guest);
    this.seats.push({ id: own.id, token: guest.token, name: guest.name, style: PICKS[0]!.style, color: own.color, farm: own.name, look: look ?? own.look, perk: own.perk ?? PERKS[0]!, here: true, gate: null, heard: 0 });
    this.link.move(guest.id, own.id);
    this.inviting = false;
    this.save();
    this.changed();
  }
  invite(on: boolean) {
    this.inviting = on;
    this.changed();
  }

  private freeColors = () => COLORS.filter((c) => !this.seats.some((s) => mainOf(s.color) === mainOf(c)));
  setMode(mode: 'season' | 'race') {
    this.mode = mode;
    if (mode === 'season') this.seats = this.seats.filter((s) => s.token !== 'keyboard');
    this.changed();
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
    if (say.k === 'take') return this.take(id, say);
    const s = this.seats.find((x) => x.id === id);
    if (!s) return;
    if (say.k === 'season') {
      const ask = asked(say.ask);
      if (this.season && ask) this.manage({ ...ask, stable: s.id } as SeasonAction);
      return;
    }
    if (say.k === 'setup') {
      if (this.phase === 'race' || this.season) return;
      if (say.style && PICKS.some((p) => p.style === say.style)) s.style = say.style;
      if (wearable(say.color) && !this.seats.some((o) => o !== s && o.here && mainOf(o.color) === mainOf(say.color!))) s.color = say.color;
      const look = lookFrom(say.look), farm = typeof say.farm === 'string' ? say.farm.replace(/\s+/g, ' ').trim().slice(0, FARM) : '';
      if (look) s.look = look;
      if (farm) s.farm = farm;
      if (isPerk(say.perk)) s.perk = say.perk;
      if (!say.style) this.greets = s.id;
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
    this.minor = null;
    this.hides = [];
    this.wears = [];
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
    const people = this.seats.map((s) => ({ id: s.id, name: s.farm, owner: s.name, color: s.color, look: s.look, perk: s.perk as Perk | null, cpu: false }));
    // Two stables can't share a name, so the second one is numbered the way a horse would be.
    const had = new Set<string>(RIVALS.map(([n]) => n.toLowerCase()));
    for (const p of people) {
      const own = p.name;
      for (let i = 0; had.has(p.name.toLowerCase()); i++) p.name = own.slice(0, FARM - 5).trimEnd() + [' II', ' III', ' IV', ' V', ' VI', ' VII', ' VIII', ' IX'][i];
      had.add(p.name.toLowerCase());
    }
    const free = this.freeColors();
    const rivals = RIVALS.slice(0, Math.min(RIVALS.length, GATES - people.length)).map(([name, owner], i) => ({ id: `cpu${i}`, name, owner, color: free[i]!, perk: PERKS[(seed + i * 5) % PERKS.length]!, cpu: true }));
    this.season = newSeason([...people, ...rivals], seed);
    this.arrive();
  }
  static saved(): boolean {
    return !!localStorage.getItem(SAVE);
  }
  resume() {
    try {
      const { season, seats } = JSON.parse(updated(localStorage.getItem(SAVE)!)) as { season: Season; seats: Seat[] };
      // Games saved before buildings could grow start from the basic ranch, and their horses start sound.
      for (const s of season.stables) {
        s.levels ??= { ...START };
        s.built ??= 0;
        s.opened ??= s.cash;
        Object.assign(s, { ...clean(), ...s });
        // Owners had no faces then, and the computers no names.
        if (s.cpu && s.owner === 'Computer') s.owner = RIVALS.find(([name]) => name === s.name)?.[1] ?? 'Dale Whitcomb';
        s.look ??= ownerLook(s);
      }
      for (const h of Object.values(season.horses)) Object.assign(h, { ...blank(), ...h });
      // Horses from before anyone knew what was in their blood.
      for (const g of [...Object.values(season.horses).map((h) => h.life.genes), ...season.sires.map((x) => x.genes)]) if (!g.gut) Object.assign(g, insides(season));
      season.scratched ??= [];
      const none = nobody();
      // Games saved before anyone worked for them: each stable gets a plain jockey and trainer, as in a new game.
      if (!season.people) {
        Object.assign(season, none);
        firstPeople(season);
        if (['gate', 'race', 'results'].includes(season.now.step)) seatRiders(season);
      }
      // Nor were there sponsors or drug tests.
      for (const k of ['samples', 'report', 'tips', 'calls', 'rumor', 'hints', 'spotted', 'host', 'headline', 'told'] as const) if (season[k] === undefined) Object.assign(season, { [k]: none[k] });
      for (const p of season.people) p.banned ??= 0;
      // Phones already in the lobby say hello again and are matched to their old stables.
      this.seats = seats.map((s) => { const own = stableOf(season, s.id); return { ...s, farm: own?.name ?? newStableName(Math.random), look: own?.look ?? ownerLook({ id: s.id, owner: s.name }), perk: own?.perk ?? PERKS[0], here: false, gate: null, heard: 0 }; });
      season.paid ??= { main: [], minor: [] };
      if (season.now.step === 'results' && !season.paid.main.length) for (const slot of ['main', 'minor'] as const) season.paid[slot] = paySheet(season, slot);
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
    this.inviting = false;
    this.lobby();
    // Anyone still choosing a stable says hello again, and joins the lobby.
    const waiting = this.guests.map((g) => g.id);
    this.guests = [];
    this.link.drop((id) => waiting.includes(id));
  }
  private save() {
    if (this.season) localStorage.setItem(SAVE, JSON.stringify({ season: this.season, seats: this.seats }));
  }

  manage(a: SeasonAction): void {
    if (!this.season) return;
    const { state, events } = applySeason(this.season, a);
    const was = this.season.now, over = this.season.over, sold = selling(this.season);
    if ('stable' in a) this.whys.delete(a.stable);
    for (const e of events) if (e.type === 'refused') this.whys.set(e.stable, e.why);
    this.season = state;
    if (a.type === 'offer' && a.amount !== null) this.reply(a.target, a.stable);
    if (a.type === 'answer' && a.back !== undefined) this.haggle(a.horse, a.from, a.stable);
    if (selling(state)) {
      if (!sold) this.auction();
      else if (a.type === 'bid' && !events.length) { this.lot = Math.max(this.lot, BID_SECONDS); this.think(); }
    }
    if (state.over && !over) this.finale();
    if (state.now.step !== was.step || state.now.week !== was.week || state.now.year !== was.year) return this.arrive();
    if (a.type === 'ready' && this.everyone()) return this.manage({ type: 'next' });
    this.save();
    this.changed();
  }
  /** A computer stable answers an offer on the spot. */
  private haggle(horse: string, from: string, owner: string) {
    const buyer = stableOf(this.season!, from), says = buyer?.cpu ? meets(this.season!, from, horse) : null;
    if (!buyer || says?.type !== 'offer') return;
    this.season = applySeason(this.season!, says).state;
    this.whys.set(owner, `${buyer.name} ${says.amount ? 'said yes' : 'walked away'}`);
  }
  private reply(horse: string, from: string) {
    const owner = stableOf(this.season!, this.season!.horses[horse]?.owner ?? null);
    if (!owner?.cpu) return;
    for (const yes of answers(this.season!, owner.id)) {
      this.season = applySeason(this.season!, yes).state;
      if (yes.type === 'answer') this.whys.set(from, yes.yes ? `${owner.name} said yes` : yes.back ? `${owner.name} wants $${yes.back.toLocaleString('en-US')}` : `${owner.name} said no to that price`);
    }
  }

  // --- The auction ---

  /** Runs the sale ring: the clock on each horse, the computers' bids, and the hammer. */
  private auction() {
    this.lot = LOT_SECONDS;
    this.sold = null;
    this.think();
    if (this.clock) clearInterval(this.clock);
    this.clock = setInterval(() => this.cry(0.25), 250);
  }
  /** A computer takes a moment before it bids. With everyone else out, it doesn't dawdle. */
  private think() {
    this.hush = this.everyone() ? 0.4 : 1.2 + Math.random() * 2.6;
  }
  cry(seconds: number) {
    const st = this.season;
    if (!st || !selling(st) || this.held) return;
    this.lot -= seconds;
    if (this.sold) {
      if (this.lot > LOT_SECONDS) return;
      this.sold = null;
      this.changed();
    }
    this.hush -= seconds;
    if (this.hush <= 0) {
      const willing = st.stables.filter((s) => s.cpu && bidFor(st, s.id) !== null);
      const who = willing[Math.floor(Math.random() * willing.length)];
      if (who) return this.manage({ type: 'bid', stable: who.id, lot: st.sale.at, amount: bidFor(st, who.id)! });
      this.hush = 99;
      if (this.everyone()) this.lot = Math.min(this.lot, 1.5);
    }
    if (this.lot > 0) {
      this.version++;
      for (const f of this.listeners) f();
      return;
    }
    const { at, high } = st.sale;
    this.manage({ type: 'hammer' });
    this.sold = { at, to: high?.stable ?? null, for: high?.amount ?? 0 };
    this.lot = LOT_SECONDS + SOLD_SECONDS;
    if (!selling(this.season!)) {
      if (this.clock) clearInterval(this.clock);
      this.clock = null;
      this.lot = 0;
      // With the last horse gone, the computers visit the sale barn.
      this.season = computerStables(this.season!);
      this.save();
    }
    this.think();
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
    this.weather = ['gate', 'race', 'results'].includes(step) ? this.season.weather : 'clear';
    const { photo } = storyOf(this.season);
    if (step === 'paper' && photo.at === 'track') { this.track = photo.track; this.weather = photo.weather; }
    this.phase = 'season';
    this.now = this.prev = null;
    for (const s of this.seats) s.gate = null;
    this.whys.clear();
    if (this.clock) clearInterval(this.clock);
    this.clock = null;
    this.sold = null;
    this.minor = null;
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
    this.page = -1;
    this.turned = false;
    if (this.season.over) this.finale();
    this.shown = 0;
    if (step === 'signed') this.clock = setInterval(() => { if (!this.held && this.shown < this.season!.signed.length) { this.shown++; this.changed(); } }, NAME_SECONDS * 1000);
    this.podium = 'main';
    this.picked = false;
    if (step === 'results') this.clock = setInterval(() => { if (!this.held && !this.picked) { this.podium = this.podium === 'main' ? 'minor' : 'main'; this.changed(); } }, PODIUM_SECONDS * 1000);
    if (selling(this.season)) this.auction();
    if (step === 'race') this.runSeasonRace();
    else this.changed();
  }
  /** The end of ten years: the standings, then each stable's story in turn, until someone picks a page. */
  private finale() {
    this.page = -1;
    this.turned = false;
    if (this.clock) clearInterval(this.clock);
    this.clock = setInterval(() => { if (!this.turned && !this.held) this.turn(this.page + 1 >= this.season!.stables.length ? -1 : this.page + 1, false); }, PAGE_SECONDS * 1000);
  }
  turn(page: number, by = true) {
    this.page = page;
    this.turned = by;
    this.changed();
  }
  /** The TV's own button. It waits a moment after a step begins, so a late press can't skip one. */
  moveOn() {
    if (Date.now() - this.since > 700) this.manage({ type: 'next' });
  }
  /** Puts one race's winner in the Winner's Circle and leaves it there. */
  crown(slot: Slot) {
    this.podium = slot;
    this.picked = true;
    this.changed();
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
    this.hides = st.field.main.map((id) => hideOf(st.horses[id]!));
    this.wears = st.field.main.map((id) => stableOf(st, st.horses[id]!.owner)?.color ?? null);
    this.load(field, st.seed ^ 0x51f3);
    const other = gather(st, 'minor');
    this.minor = startRace(other.layout, other.field.map((h) => ({ ...h, owner: null })), st.seed ^ 0x77a5, [], other.ground);
    this.minorMoods = other.field.map((h) => mood(h, Math.random));
    if (this.auto) while (Math.min(...this.now!.runners.map((r) => togo(this.now!, r))) > 805) {
      this.now = this.prev = apply(this.now!, { type: 'tick' }).state;
      if (++this.ticks % 3 === 0) this.computers();
    }
    if (this.auto) while (Math.min(...this.minor.runners.map((r) => togo(this.minor!, r))) > 805) this.tickMinor();
    this.changed();
  }
  /** One step of the minor race. Computers ride every horse in it. */
  private tickMinor() {
    let m = this.minor!;
    const beat = Math.round(m.t / TICK);
    m.runners.forEach((r, g) => {
      if (r.finish !== null || (beat + g) % 3) return;
      const a = ride(rideView(m, g), this.minorMoods[g]!, r.style);
      if (a.reins !== r.reins) m = apply(m, { type: 'ride', gate: g, steer: 0, reins: a.reins }).state;
      if (a.whip) m = apply(m, { type: 'whip', gate: g }).state;
    });
    this.minor = apply(m, { type: 'tick' }).state;
  }
  /** Back from the race to the results of both. */
  finishSeasonRace() {
    const st = this.season;
    if (!st || !this.now || this.phase !== 'result') return;
    const main = order(this.now).map((g) => st.field.main[g]!);
    this.season = applySeason(st, { type: 'finish', slot: 'main', order: main }).state;
    for (let i = 0; i < 20_000 && this.minor!.finished < GATES; i++) this.tickMinor();
    this.season = applySeason(this.season, { type: 'finish', slot: 'minor', order: order(this.minor!).map((g) => st.field.minor[g]!) }).state;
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
      if (this.minor && this.minor.finished < GATES) this.tickMinor();
      if (this.ticks % 3 === 0) {
        if (this.phase === 'race') this.computers();
        for (const s of this.seats) {
          const r = s.gate === null || s.token === 'keyboard' ? null : this.now.runners[s.gate];
          if (r && (r.steer || r.reins) && this.now.t - s.heard > 2.5) this.act(s, { type: 'ride', gate: s.gate!, steer: 0, reins: false });
        }
        // Riders hear ten times a second. Anyone watching hears twice.
        const slow = this.ticks % 15 === 0;
        this.link.broadcast((id) => (this.phase === 'race' && (slow || (!this.auto && this.seats.some((s) => s.id === id && s.gate !== null))) ? this.see(id) : null));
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

  cards = () => racesOf(this.season!);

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
    const s = this.seats.find((x) => x.id === id), guest = !s && this.guests.find((g) => g.id === id);
    if (guest && this.season) return { phase: 'late', name: guest.name, stables: standings(this.season).flatMap((o, i) => (o.cpu ? [{ id: o.id, name: o.name, owner: o.owner, color: o.color, legend: o.legend, place: i + 1, cash: o.cash, horses: horsesOf(this.season!, o.id).length }] : [])) };
    if (!s) return null;
    if (this.season && (this.phase === 'season' || s.gate === null || (this.auto && this.phase === 'race')))
      return { phase: 'season', color: s.color, view: seasonView(this.season, s.id, { left: this.left, racing: this.phase !== 'season', lot: this.lot, live: selling(this.season) && !this.sold, shown: this.shown }), why: this.whys.get(s.id) ?? null, watch: this.watch() };
    const card = this.card();
    if (this.phase === 'lobby' || s.gate === null)
      return { phase: 'lobby', mode: this.mode, card, style: s.style, color: s.color, farm: s.farm, look: s.look, perk: s.perk, taken: this.seats.filter((o) => o !== s && o.here).map((o) => mainOf(o.color)) };
    if (this.phase === 'result') return { phase: 'result', card, color: s.color, gate: s.gate, rows: this.rows() };
    const ride = rideView(this.now!, s.gate);
    const names = new Map(this.seats.map((x) => [x.id, x.name]));
    ride.order = ride.order.map((o) => ({ ...o, owner: o.owner ? (names.get(o.owner) ?? null) : null }));
    return { phase: 'race', card, color: s.color, ride };
  }

  private watch(): Watch | null {
    if (this.phase === 'season' || !this.now || !this.minor) return null;
    const line = (st: RaceState) => order(st).map((g, i): [number, string] => [g, i ? margin(behind(st, g)) : st.runners[g]!.place ? 'Won' : 'Leads']);
    return { togo: Math.max(0, Math.min(...this.now.runners.map((r) => togo(this.now!, r)))), order: { main: line(this.now), minor: line(this.minor) } };
  }

  close() {
    if (this.clock) clearInterval(this.clock);
    this.link.close();
  }
}

export { CIRCUIT };
