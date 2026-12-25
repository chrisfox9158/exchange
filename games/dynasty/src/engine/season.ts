// The whole game between races, as pure rules: apply(state, action) → { state, events }.
// Who owns which horse, what each stable can spend, what the horses do each week, and who runs.
// The market, breeding and staff come later and hang off the same state.
import { after, cardsOf, CROWN, ENTRY, LEGEND, OPENING, SEASONS, SPLIT, TEAM, WEEKS, type Moment, type Slot } from './calendar';
import { newLife, newName, pick, roll, type Dice } from './founders';
import type { Ability } from './horse';
import { abilitiesNow, afterRace, afterWeek, birthday, geld, overall, promise, tired, type Life } from './life';
import type { Weather } from './weather';

export const START_CASH = 200_000;
export const RACING_STALLS = 4;
export const BREEDING_STALLS = 2;
/** For each filled stall, each week. */
export const STALL_COST = 2_500;
/** The sale barn always has a plain horse at this price, so nobody is ever left with nothing to run. */
export const PLAIN_PRICE = 20_000;
/** How good each stable's first two horses are, by age. */
const FIRST_HORSE: Record<number, number> = { 3: 65, 4: 70 };
const GATES = 8;
const POOL = { 2: 14, 3: 14, 4: 8, 5: 6, 6: 4 } as Record<number, number>; // horses in little-known barns, by age
/** Below this a horse can't be entered. */
export const TOO_TIRED = 25;

export type JobName = 'speed' | 'accel' | 'stamina' | 'strength' | 'heart' | 'school' | 'rest';
export interface Job {
  name: JobName;
  hard: boolean;
}
export const JOB_NAMES: Record<JobName, string> = { speed: 'Fast work', accel: 'Gate practice', stamina: 'Long gallops', strength: 'Hill work', heart: 'Paired work', school: 'Schooling', rest: 'Rest' };
export const JOBS = Object.keys(JOB_NAMES) as JobName[];

export interface GameHorse {
  id: string;
  /** A stable's id, or null for a little-known barn. */
  owner: string | null;
  /** Where it lives. A retired horse with no breeding stall leaves the game. */
  place: 'racing' | 'breeding';
  life: Life;
  /** It keeps this until its owner changes it. */
  job: Job;
  record: { starts: number; wins: number; earned: number; classics: number[] };
}

export interface Line {
  when: string;
  what: string;
  amount: number;
}
export interface Stable {
  id: string;
  name: string;
  owner: string;
  color: string;
  cpu: boolean;
  /** Below zero is money owed. Nobody is ever knocked out. */
  cash: number;
  legend: number;
  stalls: { racing: number; breeding: number };
  /** The week this year's bye was taken, or null. */
  bye: number | null;
  book: Line[];
}
export interface Entry {
  horse: string;
  gate: number;
}
export interface Season {
  seed: number;
  now: Moment;
  over: boolean;
  /** Years to play. Playing on adds to it. */
  years: number;
  nextId: number;
  stables: Stable[];
  horses: Record<string, GameHorse>;
  /** Stables that have pressed Ready in this step. */
  ready: string[];
  wants: Record<string, Record<Slot, string | null>>;
  /** Whether each stable wants to ride the main race. */
  votes: Record<string, boolean>;
  riding: boolean;
  /** Percent chance of rain, known when entering. The weather itself comes out at the race. */
  rain: number;
  weather: Weather;
  field: Record<Slot, string[]>;
  /** Horses in finishing order. */
  finish: Record<Slot, string[] | null>;
  news: string[];
}

export type SeasonAction =
  | { type: 'job'; stable: string; horse: string; job: Job }
  | { type: 'enter'; stable: string; slot: Slot; horse: string | null }
  | { type: 'vote'; stable: string; ride: boolean }
  | { type: 'bye'; stable: string; on: boolean }
  | { type: 'buyPlain'; stable: string; age: 2 | 3 }
  | { type: 'retire'; stable: string; horse: string; to: 'breeding' | 'away' }
  | { type: 'geld'; stable: string; horse: string }
  | { type: 'name'; stable: string; name: string }
  | { type: 'ready'; stable: string; on: boolean }
  | { type: 'finish'; slot: Slot; order: string[] }
  /** From the TV: the clock ran out, everyone is ready, or the host moves things along. */
  | { type: 'next' }
  | { type: 'playOn' };
export type SeasonEvent = { type: 'step'; now: Moment } | { type: 'refused'; stable: string; why: string };

export const stableOf = (st: Season, id: string) => st.stables.find((s) => s.id === id);
export const horsesOf = (st: Season, id: string, place?: GameHorse['place']) => Object.values(st.horses).filter((h) => h.owner === id && (!place || h.place === place));
export const isCrown = (h: GameHorse, year: number) => h.record.classics.filter((y) => y === year).length === 3;

/** Why this horse can't go in this race, or null when it can. */
export function barred(st: Season, h: GameHorse, slot: Slot): string | null {
  const [low, high] = cardsOf(st.now.week)[slot].ages;
  if (h.place !== 'racing') return 'Retired';
  if (h.life.age < low) return 'Too young';
  if (h.life.age > high) return 'Too old';
  if (h.life.condition < TOO_TIRED) return 'Exhausted';
  return null;
}
/** On a bye a stable may still run one horse, which then gets no rest. */
export const onBye = (st: Season, s: Stable) => s.bye === st.now.week;

export interface Founder {
  id: string;
  name: string;
  owner: string;
  color: string;
  cpu: boolean;
}
export function newSeason(founders: Founder[], seed: number): Season {
  const st: Season = {
    seed, now: OPENING, over: false, years: SEASONS, nextId: 1, stables: [], horses: {}, ready: [], wants: {}, votes: {}, riding: true, rain: 0, weather: 'clear',
    field: { main: [], minor: [] }, finish: { main: null, minor: null }, news: [],
  };
  for (const f of founders) {
    st.stables.push({ ...f, cash: START_CASH, legend: 0, stalls: { racing: RACING_STALLS, breeding: BREEDING_STALLS }, bye: null, book: [] });
    // Everyone starts level: a colt for the classics and an older filly.
    level(st, f.id, 3, 'colt');
    level(st, f.id, 4, 'filly');
  }
  fillPool(st);
  return st;
}

const dice = (st: Season): Dice => st; // the state carries its own seed
function add(st: Season, owner: string | null, age: number, sex: 'colt' | 'filly', mid = 75): GameHorse {
  const taken = new Set(Object.values(st.horses).map((h) => h.life.name));
  const id = `h${st.nextId++}`;
  const h: GameHorse = { id, owner, place: 'racing', life: newLife(dice(st), newName(dice(st), taken), age, sex, mid), job: { name: 'rest', hard: false }, record: { starts: 0, wins: 0, earned: 0, classics: [] } };
  st.horses[id] = h;
  return h;
}
/** A first horse. Its strengths and habits are luck, but its overall quality is the same for every stable. */
function level(st: Season, owner: string, age: number, sex: 'colt' | 'filly') {
  for (;;) {
    const h = add(st, owner, age, sex);
    if (Math.abs(overall(h.life) - FIRST_HORSE[age]!) < 1 && Math.abs(promise(h.life) - 75) < 2) return;
    delete st.horses[h.id];
    st.nextId--;
  }
}
function fillPool(st: Season) {
  for (const [age, want] of Object.entries(POOL)) {
    const have = Object.values(st.horses).filter((h) => !h.owner && h.life.age === Number(age)).length;
    for (let i = have; i < want; i++) add(st, null, Number(age), roll(st) < 0.6 ? 'colt' : 'filly', 74);
  }
}
function pay(st: Season, s: Stable, what: string, amount: number) {
  if (!amount) return;
  s.cash += amount;
  s.book.push({ when: st.now.week ? `Year ${st.now.year}, week ${st.now.week}` : `Year ${st.now.year}, auction`, what, amount: Math.round(amount) });
  s.cash = Math.round(s.cash);
  if (s.book.length > 40) s.book.shift();
}

export function apply(prev: Season, action: SeasonAction): { state: Season; events: SeasonEvent[] } {
  const st = structuredClone(prev);
  const events: SeasonEvent[] = [];
  const no = (stable: string, why: string) => ({ state: prev, events: [{ type: 'refused', stable, why } as SeasonEvent] });
  if (action.type === 'next') {
    if (st.over || (st.now.step === 'race' && (!st.finish.main || !st.finish.minor))) return { state: prev, events };
    leave(st);
    if (!st.over) {
      st.now = after(st.now);
      arrive(st);
      events.push({ type: 'step', now: st.now });
    }
    return { state: st, events };
  }
  if (action.type === 'playOn') {
    if (!st.over) return { state: prev, events };
    st.over = false;
    st.years += SEASONS;
    st.now = after(st.now);
    arrive(st);
    return { state: st, events: [{ type: 'step', now: st.now }] };
  }
  if (action.type === 'finish') {
    const field = st.field[action.slot];
    if (st.now.step !== 'race' || st.finish[action.slot] || [...action.order].sort().join() !== [...field].sort().join()) return { state: prev, events };
    st.finish[action.slot] = action.order;
    return { state: st, events };
  }

  const s = stableOf(st, action.stable);
  if (!s || st.over) return { state: prev, events };
  const step = st.now.step;
  const mine = 'horse' in action && action.horse ? st.horses[action.horse] : undefined;
  if ('horse' in action && action.horse && mine?.owner !== s.id) return no(s.id, 'That horse isn’t yours');
  switch (action.type) {
    case 'job':
      if (step !== 'ranch') return no(s.id, 'Training is set at the ranch');
      if (onBye(st, s)) return no(s.id, 'Everyone rests on a bye');
      mine!.job = { name: action.job.name, hard: action.job.hard && action.job.name !== 'rest' };
      break;
    case 'bye':
      if (step !== 'ranch') return no(s.id, 'A bye is taken at the ranch');
      if (st.now.week === WEEKS && s.bye === WEEKS) return no(s.id, 'This is the last week, so the bye falls here');
      if (action.on ? s.bye !== null && s.bye !== st.now.week : s.bye !== st.now.week) return no(s.id, 'You already took this year’s bye');
      s.bye = action.on ? st.now.week : null;
      break;
    case 'enter': {
      if (step !== 'prep') return no(s.id, 'Entries open after the ranch');
      const mineNow = (st.wants[s.id] ??= { main: null, minor: null });
      const other: Slot = action.slot === 'main' ? 'minor' : 'main';
      if (mine) {
        const why = barred(st, mine, action.slot);
        if (why) return no(s.id, why);
        if (mineNow[other] === mine.id || onBye(st, s)) mineNow[other] = null; // one race a week, and one horse on a bye
      }
      mineNow[action.slot] = action.horse;
      break;
    }
    case 'vote':
      if (step !== 'prep') return no(s.id, 'The vote is held before the race');
      st.votes[s.id] = action.ride;
      break;
    case 'buyPlain':
      if (step !== 'auction' && step !== 'ranch') return no(s.id, 'The sale barn is closed');
      if (horsesOf(st, s.id, 'racing').length >= s.stalls.racing) return no(s.id, 'No free racing stall');
      if (s.cash < PLAIN_PRICE) return no(s.id, 'Not enough cash');
      {
        const h = add(st, s.id, action.age, roll(st) < 0.5 ? 'colt' : 'filly', 73);
        pay(st, s, `Bought ${h.life.name}`, -PLAIN_PRICE);
      }
      break;
    case 'retire':
      if (step !== 'auction' && step !== 'ranch') return no(s.id, 'Not during a race');
      if (action.to === 'away') delete st.horses[mine!.id];
      else if (mine!.life.sex === 'gelding') return no(s.id, 'A gelding can’t have foals');
      else if (mine!.place === 'breeding') return no(s.id, 'Already retired');
      else if (horsesOf(st, s.id, 'breeding').length >= s.stalls.breeding) return no(s.id, 'No free breeding stall');
      else mine!.place = 'breeding';
      break;
    case 'geld':
      if (step !== 'ranch' || mine!.life.sex !== 'colt' || mine!.place !== 'racing') return no(s.id, 'Only a racing colt, at the ranch');
      mine!.life = geld(mine!.life);
      break;
    case 'name': {
      const name = action.name.replace(/\s+/g, ' ').trim().slice(0, 20);
      if (!name || st.stables.some((o) => o !== s && o.name.toLowerCase() === name.toLowerCase())) return no(s.id, 'Pick another name');
      s.name = name;
      break;
    }
    case 'ready':
      st.ready = st.ready.filter((id) => id !== s.id);
      if (action.on) st.ready.push(s.id);
      break;
  }
  return { state: st, events };
}

/** What happens as a step ends. */
function leave(st: Season) {
  const { step } = st.now;
  if (step === 'ranch') {
    for (const s of st.stables) {
      const home = horsesOf(st, s.id);
      pay(st, s, `Stalls, ${home.length} ${home.length === 1 ? 'horse' : 'horses'}`, -STALL_COST * home.length);
      for (const h of home) {
        const { name, hard } = onBye(st, s) || h.place === 'breeding' ? { name: 'rest' as const, hard: false } : h.job;
        h.life = afterWeek(h.life, name === 'rest' ? 'rest' : hard ? 'hard' : 'light', name === 'rest' || name === 'school' ? [] : [name as Ability], name === 'school');
      }
    }
    for (const h of Object.values(st.horses)) if (!h.owner) h.life = afterWeek(h.life, 'rest');
  }
  if (step === 'prep') draw(st);
  if (step === 'race') for (const slot of ['minor', 'main'] as Slot[]) settle(st, slot);
  if (step === 'ceremony' && st.now.year >= st.years) st.over = true;
}

/** What is waiting as a step begins. */
function arrive(st: Season) {
  st.ready = [];
  const { step, week } = st.now;
  if (step === 'auction') {
    for (const h of Object.values(st.horses)) {
      h.life = birthday(h.life);
      if (!h.owner && h.life.age > 7) delete st.horses[h.id];
    }
    for (const s of st.stables) s.bye = null;
    fillPool(st);
    st.news = [];
  }
  if (step === 'ranch') {
    st.wants = {};
    st.votes = {};
    if (week === WEEKS) for (const s of st.stables) s.bye ??= WEEKS;
  }
  if (step === 'prep') {
    st.rain = Math.round(roll(st) * 14) * 5;
    st.finish = { main: null, minor: null };
  }
}

/** Entries close: the weather comes out, little-known barns fill the empty gates, and gates are drawn. */
function draw(st: Season) {
  const wet = roll(st) * 100 < st.rain;
  st.weather = wet ? (roll(st) < 0.6 ? 'light' : 'heavy') : pick(st, ['clear', 'clear', 'clear', 'overcast', 'overcast', 'fog'] as Weather[]);
  const busy = new Set<string>();
  for (const w of Object.values(st.wants)) for (const id of [w.main, w.minor]) if (id) busy.add(id);
  for (const slot of ['main', 'minor'] as Slot[]) {
    const card = cardsOf(st.now.week)[slot];
    const field = st.stables.flatMap((s) => {
      const id = st.wants[s.id]?.[slot];
      if (!id) return [];
      pay(st, s, `Entry, ${card.name}`, -card.purse * ENTRY);
      return [id];
    });
    // The better unowned horses go for the bigger race.
    const spare = Object.values(st.horses).filter((h) => !h.owner && !busy.has(h.id) && !barred(st, h, slot));
    const class_ = (h: GameHorse) => Object.values(abilitiesNow(h.life)).reduce((a, b) => a + b, 0) / 5 - tired(h.life.condition);
    spare.sort((a, b) => class_(b) - class_(a));
    const skip = slot === 'main' || card.ages[1] === 2 ? 0 : 3;
    const pool = spare.slice(skip, skip + 12);
    while (field.length < GATES && pool.length) {
      const h = pool.splice(Math.floor(roll(st) * Math.min(pool.length, GATES)), 1)[0]!;
      busy.add(h.id);
      field.push(h.id);
    }
    for (let i = field.length - 1; i > 0; i--) {
      const j = Math.floor(roll(st) * (i + 1));
      [field[i], field[j]] = [field[j]!, field[i]!];
    }
    st.field[slot] = field;
  }
  // Only stables with a horse in the main race have a say, and chance settles a tie.
  const say = st.stables.filter((s) => !s.cpu && st.wants[s.id]?.main).map((s) => st.votes[s.id] ?? true);
  const yes = say.filter(Boolean).length;
  st.riding = say.length > 0 && (yes * 2 === say.length ? roll(st) < 0.5 : yes * 2 > say.length);
}

/** Pays out a race and writes it into the records. */
function settle(st: Season, slot: Slot) {
  const card = cardsOf(st.now.week)[slot];
  st.finish[slot]!.forEach((id, place) => {
    const h = st.horses[id]!;
    const won = Math.round(card.purse * (SPLIT[place] ?? 0));
    h.life = afterRace(h.life, slot);
    h.record.starts++;
    h.record.earned += won;
    if (place === 0) {
      h.record.wins++;
      if (card.classic) h.record.classics.push(st.now.year);
    }
    const s = h.owner ? stableOf(st, h.owner) : undefined;
    if (place === 0) st.news.unshift(`${h.life.name} won ${card.name}${s ? ` for ${s.name}` : ''}.`);
    if (!s) return;
    pay(st, s, `${h.life.name}, ${['1st', '2nd', '3rd', '4th', '5th'][place]} in ${card.name}`, won * (1 - TEAM));
    s.legend += LEGEND[card.prize][place] ?? 0;
    if (place === 0 && card.classic && isCrown(h, st.now.year)) {
      s.legend += CROWN;
      st.news.unshift(`${h.life.name} won all three classics. ${s.name} has a crown.`);
    }
  });
  st.news = st.news.slice(0, 8);
}

/** Best first. Legend decides, then wins this game, then the order they joined. */
export function standings(st: Season): Stable[] {
  const wins = (s: Stable) => horsesOf(st, s.id).reduce((n, h) => n + h.record.wins, 0);
  return [...st.stables].sort((a, b) => b.legend - a.legend || wins(b) - wins(a));
}
