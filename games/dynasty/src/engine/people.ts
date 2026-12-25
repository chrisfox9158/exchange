// The people: jockeys and trainers, what they are good at, what they care about, and what they do for a horse.
// Nothing here happens by itself. season.ts seats the riders and trains the horses; staff.ts hires and pays.
import type { RaceCard } from './calendar';
import { bell, pick, roll } from './dice';
import { ABILITIES, type Ability, type Gift, type Style } from './horse';
import type { Life, Track } from './life';
import { newPersonName, type Role } from './peopleNames';
import { TRUST, trusted } from './perks';
import type { GameHorse, Season, Stable } from './state';

export type { Role } from './peopleNames';
/** What a trainer is best at: one kind of work, young horses, or keeping legs sound. */
export type Craft = Ability | 'young' | 'legs';
/** How a trainer goes about it. */
export type Way = 'tough' | 'gentle' | 'teacher' | 'restful';
/** What a person cares about when choosing whom to work for. */
export type Nature = 'loyal' | 'ambitious' | 'proud' | 'easygoing';
export const NATURES: Nature[] = ['loyal', 'ambitious', 'proud', 'easygoing'];
export const GIFTS: Gift[] = ['gate', 'finish', 'mud', 'gaps', 'hands'];
export const CRAFTS: Craft[] = [...ABILITIES, 'young', 'legs'];
export const WAYS: Way[] = ['tough', 'gentle', 'teacher', 'restful'];

export interface Person {
  id: string;
  role: Role;
  name: string;
  /** 0 to 100, on the same scale as a horse's abilities. */
  skill: number;
  /** Where it is heading. Hidden: a newcomer only hints at it. */
  best: number;
  /** Seasons behind them, and seasons left. At 1, everyone knows it is the last. */
  years: number;
  left: number;
  gift: Gift | Craft;
  nature: Nature;
  /** The kind of horse a jockey rides best, or how a trainer goes about the work. */
  way: Style | Way;
  boss: string | null;
  /** How they feel about each stable, 0 to 100. */
  loyal: Record<string, number>;
  /** Races on each horse for a jockey, weeks with it for a trainer. */
  knows: Record<string, number>;
  /** Racing weeks a hurt jockey still misses. */
  hurt: number;
  /** Everything they ever won, and this year. `purse` is their own share. */
  starts: number;
  wins: number;
  grand: number;
  purse: number;
  year: { starts: number; wins: number; purse: number };
  /** Asked for an opinion this week, and taken to dinner this year. */
  asked: boolean;
  fed: boolean;
  /** Racing weeks a trainer is still suspended for. */
  banned: number;
}

/** What everyone gets in the first year, so nobody starts ahead. */
export const EVEN = 75;
/** Rides anything, for anyone, for a share of the purse alone. */
export const DAY_SKILL = 70;
const LOWEST = 58, HIGHEST = 97;
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

export const GIFT: Record<Gift, { name: string; does: string }> = {
  gate: { name: 'Gate rider', does: 'Gets a horse out of the gate faster' },
  finish: { name: 'Strong finisher', does: 'Every whip does more' },
  mud: { name: 'Mud rider', does: 'Mud takes less from the horse' },
  gaps: { name: 'Needle threader', does: 'Gets through tighter gaps' },
  hands: { name: 'Soft hands', does: 'Settles nervous and hot horses' },
};
const WORK: Record<Ability, [string, string]> = { speed: ['Speed coach', 'Fast work'], accel: ['Gate schooler', 'Gate practice'], stamina: ['Distance trainer', 'Long gallops'], agility: ['Corner coach', 'Corner work'], grit: ['Fighter’s trainer', 'Paired work'] };
export const CRAFT = {
  ...(Object.fromEntries(ABILITIES.map((k) => [k, { name: WORK[k][0], does: `${WORK[k][1]} counts for 25% more` }])) as Record<Ability, { name: string; does: string }>),
  young: { name: 'Good with babies', does: 'Horses of 2 and 3 train 20% faster' },
  legs: { name: 'Leg man', does: 'Horses go sore less often' },
} satisfies Record<Craft, { name: string; does: string }>;
export const WAY: Record<Way, { name: string; does: string }> = {
  tough: { name: 'Hard driver', does: 'Hard work counts for 20% more' },
  gentle: { name: 'Light touch', does: 'Work tires a horse less' },
  teacher: { name: 'Schoolteacher', does: 'Horses learn manners and racecraft faster' },
  restful: { name: 'Patient', does: 'A week off does a horse more good' },
};
export const SEAT: Record<Style, { name: string; does: string }> = {
  front: { name: 'Likes the lead', does: 'Rides front-runners better' },
  stalker: { name: 'Likes to stalk', does: 'Rides stalkers better' },
  midpack: { name: 'Likes the middle', does: 'Rides mid-pack horses better' },
  closer: { name: 'Likes to wait', does: 'Rides closers better' },
};
export const NATURE: Record<Nature, { name: string; does: string }> = {
  loyal: { name: 'Loyal', does: 'Warms to a stable quickly, and stays' },
  ambitious: { name: 'Ambitious', does: 'Leans toward the stable with the most Legend' },
  proud: { name: 'Proud', does: 'Leans toward the best horses, and takes a slight badly' },
  easygoing: { name: 'Easygoing', does: 'Asks for less, and forgives' },
};

// --- Who is around ---

export const staffOf = (st: Season, id: string, role: Role) => st.people.filter((p) => p.boss === id && p.role === role).sort((a, b) => b.skill - a.skill);
export const trainerOf = (st: Season, id: string | null) => (id ? st.people.find((p) => p.boss === id && p.role === 'trainer' && !p.banned) ?? null : null);
export const personOf = (st: Season, id: string | null | undefined) => st.people.find((p) => p.id === id) ?? null;
/** At least two more than there are stables, so everyone has a choice. */
export const enough = (st: Season, role: Role) => (role === 'jockey' ? Math.max(10, st.stables.length + 3) : Math.max(8, st.stables.length + 2));

/** `fresh` is a newcomer: raw, cheap, and maybe very good one day. */
export function newPerson(st: Season, role: Role, how: { fresh?: boolean; even?: string } = {}): Person {
  const taken = new Set([...st.people.map((p) => p.name), ...st.day]);
  const skill = how.even ? EVEN : how.fresh ? clamp(Math.round(67 + bell(st) * 2.5), LOWEST, 74) : clamp(Math.round(77 + bell(st) * 7), LOWEST + 4, 95);
  const best = how.even ? EVEN : how.fresh ? clamp(Math.round(83 + bell(st) * 7), skill, HIGHEST) : skill;
  const p: Person = {
    id: `${role[0]}${st.nextId++}`, role, name: newPersonName(st, taken, role), skill, best,
    years: how.fresh ? 0 : 2 + Math.floor(roll(st) * 9), left: how.fresh ? 6 + Math.floor(roll(st) * 3) : how.even ? 4 + Math.floor(roll(st) * 3) : 2 + Math.floor(roll(st) * 5),
    gift: role === 'jockey' ? pick(st, GIFTS) : pick(st, CRAFTS), nature: pick(st, NATURES), way: role === 'jockey' ? pick(st, ['front', 'stalker', 'midpack', 'closer'] as Style[]) : pick(st, WAYS),
    boss: how.even ?? null, loyal: role === 'jockey' ? Object.fromEntries(trusted(st).map((s) => [s.id, TRUST])) : {}, knows: {}, hurt: 0, starts: 0, wins: 0, grand: 0, purse: 0, year: { starts: 0, wins: 0, purse: 0 }, asked: false, fed: false, banned: 0,
  };
  st.people.push(p);
  return p;
}
/** The people a game begins with: one plain jockey and one plain trainer for each stable, and some without a job. */
export function firstPeople(st: Season) {
  st.day = [];
  for (let i = 0; i < 12; i++) st.day.push(newPersonName(st, new Set(st.day), 'jockey'));
  for (const role of ['jockey', 'trainer'] as Role[]) {
    for (const s of st.stables) newPerson(st, role, { even: s.id });
    while (st.people.filter((p) => p.role === role).length < enough(st, role)) newPerson(st, role);
  }
}

// --- What a jockey does for a horse ---

/** Riding a horse teaches a jockey about it: a point a race, up to this many. */
export const BOND = 3;
const SEATED = 2;
/** Soft hands on a Fiery or Timid horse. */
const CALMS = 4;
/** How well a jockey rides this horse, and why. */
export function rides(p: Person, h: GameHorse): { skill: number; bond: number; suits: number; calms: number } {
  const bond = Math.min(BOND, p.knows[h.id] ?? 0), suits = p.way === h.life.genes.style[0] ? SEATED : 0, calms = p.gift === 'hands' && ['fiery', 'timid'].includes(h.life.genes.temper[0]) ? CALMS : 0;
  return { skill: Math.min(99, p.skill + bond + suits + calms), bond, suits, calms };
}
/** Whoever has the ride: a jockey by id, or a day rider by number. */
export function riderOf(st: Season, id: string | undefined): { name: string; person: Person | null } {
  const person = personOf(st, id);
  return { person, name: person?.name ?? st.day[Number(id?.slice(3)) % st.day.length] ?? 'A day rider' };
}
/** What `raceDay` needs to know about the rider. */
export function mount(st: Season, id: string | undefined, h: GameHorse): [skill: number, gift: Gift | undefined] {
  const p = personOf(st, id);
  return p ? [rides(p, h).skill, p.gift as Gift] : [DAY_SKILL, undefined];
}
/** Puts a rider on every runner. A stable's own jockey takes the main race unless it says otherwise. Good
 *  jockeys without a job turn up on horses from little-known barns, and day riders take whatever is left. */
export function seatRiders(st: Season) {
  const slots = ['main', 'minor'] as const, out = { main: [] as string[], minor: [] as string[] };
  for (const slot of slots) out[slot] = st.field[slot].map(() => '');
  for (const s of st.stables) {
    const own = staffOf(st, s.id, 'jockey').filter((p) => !p.hurt);
    const order = st.switched.includes(s.id) ? (['minor', 'main'] as const) : slots;
    for (const slot of order) {
      const i = st.field[slot].findIndex((id) => st.horses[id]!.owner === s.id);
      if (i >= 0 && own.length) out[slot][i] = own.shift()!.id;
    }
  }
  const idle = st.people.filter((p) => p.role === 'jockey' && !p.boss && !p.hurt).sort((a, b) => b.skill - a.skill);
  const open = slots.flatMap((slot) => st.field[slot].map((id, i) => ({ slot, i, own: !!st.horses[id]!.owner })).filter((x) => !x.own));
  while (idle.length && open.length) { const x = open.splice(Math.floor(roll(st) * open.length), 1)[0]!; out[x.slot][x.i] = idle.shift()!.id; }
  let day = Math.floor(roll(st) * st.day.length);
  for (const slot of slots) out[slot] = out[slot].map((id) => id || `day${day++ % st.day.length}`);
  st.riders = out;
}
export const FALLS = 0.022;

// --- What a trainer does for a horse ---

/** Up to 5% more from training, for a horse they have had for about two and a half years. */
const familiar = (p: Person, h: GameHorse) => Math.min(0.05, (p.knows[h.id] ?? 0) / 300);
/** Nothing for a plain stand-in, up to 15% for the best there is. */
export const coaching = (p: Person) => clamp((p.skill - 60) / 35, 0, 1) * 0.15;
/** What a trainer adds to the training track. */
export function coach(p: Person | null, h: GameHorse, base: Track): Track {
  if (!p) return base;
  const young = p.gift === 'young' && h.life.age <= 3 ? 1.2 : 1;
  return {
    drill: base.drill * (1 + coaching(p) + familiar(p, h)) * young, reach: base.reach,
    ...(ABILITIES.includes(p.gift as Ability) && { each: { [p.gift]: 1.25 } }),
    ...(p.way === 'tough' && { hard: 1.2 }), ...(p.way === 'gentle' && { eases: 4 }), ...(p.way === 'restful' && { rests: 6 }), ...(p.way === 'teacher' && { learns: 1.6 }),
  };
}
/** How often its legs go wrong, next to an ordinary barn. */
export const legCare = (st: Season, owner: string | null) => (trainerOf(st, owner)?.gift === 'legs' ? 0.7 : 1);

// --- How they feel ---

export const FEELS = ['Cold', 'Fair', 'Warm', 'Loyal'] as const;
export type Feels = (typeof FEELS)[number];
export const warmth = (p: Person, stable: string) => p.loyal[stable] ?? 35;
export const feels = (p: Person, stable: string): Feels => { const n = warmth(p, stable); return n < 25 ? 'Cold' : n < 50 ? 'Fair' : n < 75 ? 'Warm' : 'Loyal'; };
/** A good bunkhouse makes kindness count for more, and some people warm or cool more than others. */
export function please(p: Person, s: Stable, by: number) {
  const k = by > 0 ? (1 + 0.1 * s.levels.bunkhouse) * (p.nature === 'loyal' ? 1.4 : 1) : p.nature === 'proud' ? 1.5 : p.nature === 'easygoing' ? 0.5 : 1;
  p.loyal[s.id] = clamp(warmth(p, s.id) + by * k, 0, 100);
}

/** What a jockey who has ridden a horse, or its trainer, can tell its owner. */
export type Known = 'temper' | 'mud' | 'quirks';

/** Bad habits that a trainer can cure in a bye week. */
export const BAD = ['slow', 'railshy', 'idles', 'kickback'] as const;
export const badHabit = (l: Life) => BAD.find((q) => l.genes.quirks.includes(q) && !l.cured?.includes(q)) ?? null;

export const bigRace = (c: RaceCard) => c.prize === 'grand';
