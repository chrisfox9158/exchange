// What a season is made of, and the small helpers every part of its rules shares.
// The rules themselves: season.ts (the week), market.ts (buying and selling), breeding.ts (families).
import { BUILDS, priceOf, stallsIn, type Levels } from './buildings';
import { cardsOf, type Moment, type RaceCard, type Slot } from './calendar';
import { bell, roll } from './dice';
import { GRADES, newGrade, newHorse, newSires, type Grade, type Sire } from './generator';
import { overall, promise, type Family, type Feed, type Life, type Sex } from './life';
import { sidelined, type Care, type Injury, type Sore } from './health';
import type { Piece } from './tack';
import type { Ability } from './horse';
import type { Known, Person } from './people';
import type { Project, Visit } from './staff';
import type { Avatar } from './avatar';
import { CUT, MORE_BUILDS, year, type Headline } from './headlines';
import { TIGHT, type Perk } from './perks';
import { newSaga, type Saga } from './saga';
import type { Call, Dope, Report, Sample } from './shady';
import type { Report as Scouted, Trip, Watched } from './scouting';
import { HOSTED, noTally, type Deal, type Tally } from './sponsors';
import type { Weather } from './weather';

export const START_CASH = 200_000;
/** For each horse of two or more, each week. A foal lives with its mother for free. */
export const STALL_COST = 2_500;
/** The sale barn always has a plain horse at this price, so nobody is ever left with nothing to run. */
export const PLAIN_PRICE = 20_000;
export const GATES = 8;
/** How good each stable's first two horses are, by age. */
const FIRST_HORSE: Record<number, number> = { 3: 65, 4: 70 };
/** Horses in little-known barns, by age. */
const POOL: Record<number, number> = { 2: 14, 3: 14, 4: 8, 5: 6, 6: 4 };
/** Below this a horse can't be entered. */
export const TOO_TIRED = 25;

export type JobName = Ability | 'school' | 'rest';
export interface Job {
  name: JobName;
  hard: boolean;
  /** A second ability to work on, once the training track is good enough. */
  also?: Ability;
}
export const JOB_NAMES: Record<JobName, string> = { speed: 'Fast work', accel: 'Gate practice', stamina: 'Long gallops', agility: 'Corner work', grit: 'Paired work', school: 'Schooling', rest: 'Rest' };
export const JOBS = Object.keys(JOB_NAMES) as JobName[];

export interface GameHorse {
  id: string;
  /** A stable's id, or null for a little-known barn. */
  owner: string | null;
  /** In training, retired to breed, or out in the field: foals, and horses waiting for a stall. */
  place: 'racing' | 'breeding' | 'field';
  life: Life;
  /** Keys into the family tree. A sire may be a public stallion or a horse in the game. */
  sire: string;
  dam: string;
  /** The stable that bred it. */
  breeder: string | null;
  /** Decides its white markings. */
  marks: number;
  /** It keeps this until its owner changes it. */
  job: Job;
  /** Kept the same way, and paid for each week. */
  feed: Feed;
  /** Feeds it has been given for a week, so its owner knows how it took to them. */
  tried: Feed[];
  record: { starts: number; wins: number; earned: number; year: number; grand: number; classics: number[] };
  /** The year a mare was last bred. She can't race again that year. */
  bred: number | null;
  /** What her owner charges for him, or null while his book is closed. `covers` counts outside mares this year. */
  fee: number | null;
  covers: number;
  /** Its owner's price, while it is for sale. */
  asking: number | null;
  /** Its owner lets anyone see its real numbers. */
  books: boolean;
  /** Going to the next opening auction. */
  consigned: boolean;
  hall: boolean;
  sore: Sore;
  /** Races in a row it has run while very sore. */
  pushed: number;
  out: Injury | null;
  /** This week's treatment, and whether a vet has looked at it this week. */
  care: Care | null;
  checked: boolean;
  /** Families of medicine its owner has seen it take, the doses it has had this year, and what syrup takes off this week's race. */
  reacts: Family[];
  doses: Partial<Record<Care, number>>;
  clears: number;
  /** What it races in, the pieces it has, its races in each, and mud shoes for this week. */
  tack: Piece | null;
  kit: Piece[];
  worn: Partial<Record<Piece, number>>;
  shod: boolean;
  /** What its jockey has told its owner about it. */
  told: Known[];
  /** Something it shouldn't have in it, and whether it was ever on steroids. */
  dope: Dope | null;
  juiced: boolean;
  /** Races it was thrown out of. */
  asterisk: number;
}
/** Every horse with a place in somebody's family, for as long as its family is around. */
export interface Kin {
  name: string;
  sex: Sex;
  sire: string | null;
  dam: string | null;
  wins: number;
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
  /** How its owner looks. */
  look: Avatar;
  cpu: boolean;
  /** Below zero is money owed. Nobody is ever knocked out. */
  cash: number;
  legend: number;
  /** Legend as this year began. */
  before: number;
  /** Cash as this year began. Tax is on what it made since. */
  opened: number;
  levels: Levels;
  /** Levels added this year. */
  built: number;
  /** The week this year's bye was taken, or null. */
  bye: number | null;
  book: Line[];
  /** This year's sponsor, or the three that would like to be, and the year's tally for its goal. */
  deal: Deal | null;
  pitches: Deal[];
  tally: Tally;
  /** The sponsor whose goal was met last year. */
  friend: string | null;
  /** Caught cheating since the last offers. */
  shamed: boolean;
  /** Whether it has put up money for a race this year. */
  hosted: boolean;
  /** Suspicion, 0 to 100. Its owner sees one of four words. */
  heat: number;
  caught: number;
  /** Has bought from the man with the bag, who now takes its calls, and the weeks he comes round this year. */
  ray: boolean;
  rays: number[];
  /** What its scouts have written, by horse and by stable, and what went wrong last week. */
  reports: Record<string, Scouted>;
  watched: Record<string, Watched>;
  turned: string[];
  /** Scouts out this week, and trips made this year. */
  trips: Trip[];
  sent: number;
  /** Its gates are closed to scouts this week. */
  shut: boolean;
  /** The piece of its history it started with, and what it has done since. */
  perk: Perk | null;
  saga: Saga;
}
/** What every stable starts with besides its name, horses and cash. */
export const clean = (): Pick<Stable, 'deal' | 'pitches' | 'tally' | 'friend' | 'shamed' | 'hosted' | 'heat' | 'caught' | 'ray' | 'rays' | 'reports' | 'watched' | 'turned' | 'trips' | 'sent' | 'shut' | 'perk' | 'saga'> => ({ perk: null, saga: newSaga(), reports: {}, watched: {}, turned: [], trips: [], sent: 0, shut: false, deal: null, pitches: [], tally: noTally(), friend: null, shamed: false, hosted: false, heat: 0, caught: 0, ray: false, rays: [] });
export interface Lot {
  horse: string;
  start: number;
  /** The stable selling it, or null for an outside breeder. */
  seller: string | null;
  sold: { to: string; for: number } | null;
}
export interface Sale {
  lots: Lot[];
  /** The lot in the ring: -1 before the sale opens, and past the end once it is over. */
  at: number;
  high: { stable: string; amount: number } | null;
}
export interface Offer {
  from: string;
  horse: string;
  amount: number;
  /** A horse of its own that goes the other way. */
  with?: string;
  /** The owner's answer: yes, for this much cash instead. */
  back?: number;
}
/** What one runner earned, and where the money went, written as the race is paid out. */
export interface PayRow {
  horse: string;
  name: string;
  stable: string | null;
  won: number;
  rider: { id: string; name: string; cut: number };
  trainer: { id: string; name: string; cut: number } | null;
  /** What was left for the owner. */
  kept: number;
  legend: number;
}
/** What came of one person's offers. */
export interface Signed {
  who: string;
  to: string | null;
  for: number;
  was: string | null;
  offers: number;
}
export interface Season {
  /** The season is its own dice: anything left to chance moves this on. */
  seed: number;
  now: Moment;
  over: boolean;
  /** Years to play. Playing on adds to it. */
  years: number;
  nextId: number;
  stables: Stable[];
  horses: Record<string, GameHorse>;
  tree: Record<string, Kin>;
  /** The public stallions, whose foals fill the country. */
  sires: Sire[];
  matings: { mare: string; stud: string; stable: string }[];
  sale: Sale;
  offers: Offer[];
  /** Stables that have pressed Ready in this step. */
  ready: string[];
  wants: Record<string, Record<Slot, string | null>>;
  /** Whether each stable wants to ride the main race. */
  votes: Record<string, boolean>;
  /** The horse each stable is putting a claim in for. */
  claims: Record<string, string>;
  /** Horses the track vet pulled out of this week's races. */
  scratched: string[];
  riding: boolean;
  /** Percent chance of rain, known when entering. The weather itself comes out at the gate. */
  rain: number;
  weather: Weather;
  field: Record<Slot, string[]>;
  odds: Record<Slot, string[]>;
  /** Horses in finishing order. */
  finish: Record<Slot, string[] | null>;
  /** The last races' earnings, in finishing order. */
  paid: Record<Slot, PayRow[]>;
  /** Every jockey and trainer, with a job or without. Day riders are only names, and ride as `day0`, `day1` and so on. */
  people: Person[];
  day: string[];
  /** Each stable's secret offers on Signing Day, and how they came out. */
  bids: Record<string, { who: string; amount: number }[]>;
  signed: Signed[];
  farewells: string[];
  /** The newcomer a stable with a great bunkhouse hears about first. */
  eyes: Record<string, string>;
  /** Stables that put their jockey on the minor race this week. */
  switched: string[];
  /** Who rides each gate. */
  riders: Record<Slot, string[]>;
  visits: Record<string, Visit>;
  /** Rides that have been promised, by week. */
  promises: { stable: string; who: string; week: number }[];
  /** The last thing somebody told each stable this week. */
  words: Record<string, { who: string; says: string }>;
  projects: Record<string, Project>;
  /** Samples the stewards took from the last races. What they found stays secret for a week. */
  samples: Sample[];
  /** What those samples showed, told a week later. */
  report: Report[];
  /** The horse each stable has paid to have tested. */
  tips: Record<string, string>;
  /** Who has a visitor with a bag this week. */
  calls: Record<string, Call>;
  /** Talk on the backstretch, and what each stable alone has noticed. */
  rumor: string | null;
  hints: Record<string, string>;
  /** Who has been seen looking at each stable. */
  spotted: Record<string, string>;
  /** The stable that has put more money into this week's main race. */
  host: string | null;
  /** What kind of year it is, or null in the first, and the headlines that have been used. */
  headline: Headline | null;
  told: Headline[];
  news: string[];
  awards: string[];
}

/** This week's two races, with whatever a stable has added to the purse. */
export function racesOf(st: Season): Record<Slot, RaceCard> {
  const { main, minor } = cardsOf(st.now.week);
  // Some years a headline changes what a race pays.
  const more = (c: RaceCard) => (year(st, 'oil') && c.classic && c.name.includes('Magnolia') ? 2 : year(st, 'claims') && c.claiming ? 3 : year(st, 'babies') && c.ages[1] === 2 ? 2 : 1);
  const paid = (c: RaceCard, by: number): RaceCard => (by === 1 ? c : { ...c, purse: c.purse * by });
  return { main: paid(main, more(main) * (st.host ? HOSTED : 1)), minor: paid(minor, more(minor)) };
}
export const stableOf = (st: Season, id: string | null) => st.stables.find((s) => s.id === id);
export const horsesOf = (st: Season, id: string, place?: GameHorse['place']) => Object.values(st.horses).filter((h) => h.owner === id && (!place || h.place === place));
export const freeStalls = (st: Season, s: Stable, place: 'racing' | 'breeding' = 'racing') => stallsOf(s)[place] - horsesOf(st, s.id, place).length;
/** Its barns, and the extra stall some families were left. */
export const stallsOf = (s: Pick<Stable, 'levels' | 'perk'>) => { const n = stallsIn(s.levels); return { ...n, racing: n.racing + (s.perk === 'barn' ? 1 : 0) }; };
/** What a week costs for each horse. */
export const upkeep = (s: Pick<Stable, 'perk'>) => STALL_COST * (s.perk === 'barn' ? TIGHT : 1);
/** What the next level of a building costs this year, and how many a stable may add. */
export const buildCost = (st: Season, level: number) => { const n = priceOf(level); return n === null ? null : n * (year(st, 'builders') ? CUT : 1); };
export const buildsIn = (st: Season) => (year(st, 'builders') ? MORE_BUILDS : BUILDS);
export const isCrown = (h: GameHorse, year: number) => h.record.classics.filter((y) => y === year).length === 3;
/** On a bye a stable may still run one horse, which then gets no rest. */
export const onBye = (st: Season, s: Stable) => s.bye === st.now.week;
/** Where a horse can be seen on the ranch: resting horses and foals are out in the paddock, one of the
 *  horses in work is on the track, a different one from week to week, and everyone else is in the barn. */
export function whereabouts(st: Season, h: GameHorse): 'paddock' | 'track' | 'barn' {
  const s = st.stables.find((x) => x.id === h.owner);
  if (!s || h.place === 'breeding') return 'barn';
  const rests = (x: GameHorse) => x.job.name === 'rest' || !!x.out || onBye(st, s) || st.matings.some((m) => m.mare === x.id);
  if (h.place === 'field' || rests(h)) return 'paddock';
  const draw = (x: GameHorse) => { let n = st.now.year * 6 + st.now.week; for (const c of x.id) n = Math.imul(n ^ c.charCodeAt(0), 0x5bd1e995) >>> 1; return n; };
  return horsesOf(st, s.id, 'racing').filter((x) => !rests(x)).sort((a, b) => draw(a) - draw(b))[0] === h ? 'track' : 'barn';
}
export const inFoal = (st: Season, h: GameHorse) => h.bred === st.now.year;

/** Why this horse can't go in this race, or null when it can. */
export function barred(st: Season, h: GameHorse, slot: Slot): string | null {
  const [low, high] = cardsOf(st.now.week)[slot].ages;
  if (h.place === 'breeding') return 'Retired';
  if (h.place === 'field') return 'Needs a stall';
  if (h.out) return h.out.kind === 'ban' ? 'Suspended' : h.out.kind === 'career' ? 'Racing days are over' : h.out.weeks > 6 ? 'Out for the year' : 'Injured';
  if (sidelined(h)) return 'Treated this week';
  if (inFoal(st, h)) return 'Bred this year';
  if (h.life.age < low) return 'Too young';
  if (h.life.age > high) return 'Too old';
  if (h.life.condition < TOO_TIRED) return 'Exhausted';
  return null;
}

export function pay(st: Season, s: Stable, what: string, amount: number) {
  if (!amount) return;
  const n = Math.round(amount);
  s.cash += n;
  s.book.push({ when: st.now.week && st.now.step !== 'ceremony' ? `Year ${st.now.year}, week ${st.now.week}` : `Year ${st.now.year}, ${st.now.step}`, what, amount: n });
  if (s.book.length > 40) s.book.shift();
}

/** Sale horses and public stallions get a little better every year, or buying would stop working. */
export const progress = (st: Season) => (st.now.year - 1) * 0.5;

export function namesTaken(st: Season): Set<string> {
  return new Set([...Object.values(st.tree).map((k) => k.name), ...Object.values(st.horses).map((h) => h.life.name)]);
}
export const blank = (): Pick<GameHorse, 'job' | 'feed' | 'tried' | 'record' | 'bred' | 'fee' | 'covers' | 'asking' | 'books' | 'consigned' | 'hall' | 'sore' | 'pushed' | 'out' | 'care' | 'checked' | 'reacts' | 'doses' | 'clears' | 'tack' | 'kit' | 'worn' | 'shod' | 'told' | 'dope' | 'juiced' | 'asterisk'> => ({
  job: { name: 'rest', hard: false }, feed: 'oats', tried: ['oats'], record: { starts: 0, wins: 0, earned: 0, year: 0, grand: 0, classics: [] }, bred: null, fee: null, covers: 0, asking: null, books: false, consigned: false, hall: false, sore: 0, pushed: 0, out: null, care: null, checked: false, reacts: [], doses: {}, clears: 0, tack: null, kit: [], worn: {}, shod: false, told: [], dope: null, juiced: false, asterisk: 0,
});
/** Everything about people, before there are any. */
export const nobody = (): Pick<Season, 'people' | 'day' | 'bids' | 'signed' | 'farewells' | 'eyes' | 'switched' | 'riders' | 'visits' | 'promises' | 'words' | 'projects' | 'samples' | 'report' | 'tips' | 'calls' | 'rumor' | 'hints' | 'spotted' | 'host' | 'headline' | 'told'> => ({ headline: null, told: [], spotted: {}, samples: [], report: [], tips: {}, calls: {}, rumor: null, hints: {}, host: null, people: [], day: [], bids: {}, signed: [], farewells: [], eyes: {}, switched: [], riders: { main: [], minor: [] }, visits: {}, promises: [], words: {}, projects: {} });
export function add(st: Season, owner: string | null, want: { age: number; sex?: 'colt' | 'filly'; grade?: Grade }): GameHorse {
  const grade = want.grade ?? newGrade(st, 'barn');
  const { life, sire, dam, marks } = newHorse(st, st.sires, namesTaken(st), { ...want, grade }, want.grade ? progress(st) : progress(st) / 2);
  const n = st.nextId++;
  const h: GameHorse = { id: `h${n}`, owner, place: 'racing', life, sire, dam: `d${n}`, breeder: null, marks, ...blank() };
  st.horses[h.id] = h;
  st.tree[h.dam] = { name: dam, sex: 'filly', sire: null, dam: null, wins: 0 };
  st.tree[h.id] = { name: life.name, sex: life.sex, sire, dam: h.dam, wins: 0 };
  return h;
}
export function drop(st: Season, id: string) {
  delete st.horses[id];
}
/** A first horse. Its strengths and habits are luck, but its overall quality is the same for every stable. */
export function first(st: Season, owner: string, age: number, sex: 'colt' | 'filly') {
  for (;;) {
    const h = add(st, owner, { age, sex, grade: 'plain' });
    if (Math.abs(overall(h.life) - FIRST_HORSE[age]!) < 1 && Math.abs(promise(h.life) - GRADES.plain.best - 1) < 2) return;
    drop(st, h.id);
    delete st.tree[h.id];
    delete st.tree[h.dam];
    st.nextId--;
  }
}
export function fillPool(st: Season) {
  for (const [age, want] of Object.entries(POOL)) {
    const have = Object.values(st.horses).filter((h) => !h.owner && h.place === 'racing' && h.life.age === Number(age)).length;
    for (let i = have; i < want; i++) add(st, null, { age: Number(age) });
  }
}
export function publicSires(st: Season) {
  st.sires = newSires(st);
  for (const s of st.sires) st.tree[s.id] = { name: s.name, sex: 'colt', sire: null, dam: null, wins: 0 };
}
/** Each year one public stallion retires and a better-bred one takes his place. */
export function nextSire(st: Season) {
  const [old] = st.sires.splice(Math.floor(roll(st) * st.sires.length), 1);
  const s = newSires(st, 1, namesTaken(st), 80 + progress(st) + bell(st) * 4)[0]!;
  s.id = `sire${st.nextId++}`;
  st.sires.push(s);
  st.tree[s.id] = { name: s.name, sex: 'colt', sire: null, dam: null, wins: 0 };
  st.news.push(`${old!.name} has retired from stud. ${s.name} takes his place.`);
}
/** Forgets horses that nobody living descends from within three generations. */
export function pruneTree(st: Season) {
  const keep = new Set<string>();
  const walk = (id: string | null, deep: number) => {
    if (!id || !st.tree[id]) return;
    keep.add(id);
    if (deep) { walk(st.tree[id]!.sire, deep - 1); walk(st.tree[id]!.dam, deep - 1); }
  };
  for (const id of Object.keys(st.horses)) walk(id, 3);
  for (const s of st.sires) keep.add(s.id);
  for (const id of Object.keys(st.tree)) if (!keep.has(id)) delete st.tree[id];
}
