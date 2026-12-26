// A horse's whole life: what it inherits, how it grows and fades, how tired it is, and what it
// learns. `raceDay` turns all of that into the Horse that race.ts runs. Pure rules, no clock.
import { nextRandom } from '@shared/rng';
import { ABILITIES, type Abilities, type Ability, type Gift, type Horse, type Quirk, type Style, type Temper } from './horse';

/** One value from each parent. */
export type Pair<T> = [T, T];
export type Sex = 'colt' | 'filly' | 'gelding';
export type Bloom = 'early' | 'normal' | 'late';
export type CoatColor = 'bay' | 'darkbay' | 'black' | 'chestnut' | 'liver' | 'grey';

/** What goes in the tub. `condition` is points a week on top of the week's work, `gain` multiplies training. */
export const FEEDS = ['oats', 'sweet', 'mash', 'protein', 'alfalfa', 'salts'] as const;
export type Feed = (typeof FEEDS)[number];
/** `legs` is a chance to take soreness down a step, and `eases` what the week's race leaves in the horse. */
export const FEED: Record<Feed, { name: string; does: string; cost: number; condition: number; gain: number; legs?: number; eases?: number }> = {
  oats: { name: 'Hay and oats', does: 'The usual. Nothing extra', cost: 0, condition: 0, gain: 1 },
  sweet: { name: 'Sweet feed', does: 'A little more condition', cost: 500, condition: 4, gain: 1 },
  mash: { name: 'Bran mash', does: 'A lot more condition', cost: 1_000, condition: 8, gain: 1 },
  protein: { name: 'Protein mix', does: 'Training counts for 30% more', cost: 1_500, condition: 0, gain: 1.3 },
  alfalfa: { name: 'Alfalfa', does: 'Sore legs mend sooner', cost: 1_000, condition: 0, gain: 1, legs: 0.35 },
  salts: { name: 'Bran and salts', does: 'This week’s race tires it 15% less', cost: 1_000, condition: 0, gain: 1, eases: 0.85 },
};
/** A horse on its favorite feed gets this much more condition a week. */
export const FAVORITE = 6;
/** What a feed it leaves in the tub costs it, and one its stomach can't handle. */
export const LEFT = 4, SICK = 12;

/** Medicines come in four families, legal or not, and a horse answers to a family. */
export const FAMILIES = ['hormone', 'pain', 'breath', 'fluid'] as const;
export type Family = (typeof FAMILIES)[number];

export interface Genes {
  /** The ceiling for each ability is the average of its pair. */
  abilities: Record<Ability, Pair<number>>;
  /** When the horse comes to hand, in years: below zero is early, above is late. */
  bloom: Pair<number>;
  /** 0 to 100, average 50. Tough horses tire less, heal faster, last longer and hide a little Grit. */
  tough: Pair<number>;
  wet: Pair<number>;
  temper: Pair<Temper>;
  style: Pair<Style>;
  quirks: Pair<Quirk | null>;
  /** The first is its favorite. */
  feed: Pair<Feed>;
  /** The first is a feed it dislikes. Two alike, and its stomach can't handle it at all. */
  gut: Pair<Feed | null>;
  /** The first is the family of medicine it answers to best. */
  takes: Pair<Family>;
  /** The first is one that hardly works on it. */
  dull: Pair<Family | null>;
  /** It takes only one parent to pass on an allergy. */
  allergy: Pair<Family | null>;
  /** Real coat rules: red hides under black, bay needs its own gene, grey shows whenever it is there. */
  coat: { black: Pair<boolean>; bay: Pair<boolean>; grey: Pair<boolean>; dark: Pair<boolean> };
}

export interface Life {
  name: string;
  sex: Sex;
  genes: Genes;
  /** In years. Every racehorse turns a year older on the same day, as real ones do on January 1. */
  age: number;
  /** How much of its present promise training has brought out, 0 to 1. */
  trained: Record<Ability, number>;
  seasoning: number;
  /** 0 to 100: fitness and tiredness in one number. */
  condition: number;
  /** Bad habits a trainer has talked it out of. Its foals can still have them. */
  cured?: Quirk[];
}

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const mean = (p: Pair<number>) => (p[0] + p[1]) / 2;

// --- What it was born with ---

export const toughness = (g: Genes) => clamp(mean(g.tough), 0, 100);
export const bloomOf = (g: Genes): Bloom => (mean(g.bloom) < -0.35 ? 'early' : mean(g.bloom) > 0.35 ? 'late' : 'normal');
/** At most two, one from each parent. */
export const quirksOf = (g: Genes): Quirk[] => [...new Set(g.quirks.filter((q): q is Quirk => q !== null))];
/** The habits it still has. */
export const habitsOf = (l: Life) => quirksOf(l.genes).filter((q) => !l.cured?.includes(q));
export function coatOf({ coat }: Genes): CoatColor {
  const has = (p: Pair<boolean>) => p[0] || p[1];
  if (has(coat.grey)) return 'grey';
  const dark = coat.dark[0] && coat.dark[1];
  if (!has(coat.black)) return dark ? 'liver' : 'chestnut';
  return !has(coat.bay) ? 'black' : dark ? 'darkbay' : 'bay';
}
/** The most this horse could ever be. Hidden: a trainer only hints at it. */
export function ceiling(g: Genes): Abilities {
  const top = (k: Ability) => clamp(mean(g.abilities[k]) + (k === 'grit' ? (toughness(g) - 50) * 0.08 : 0), 30, 99);
  return { speed: top('speed'), accel: top('accel'), stamina: top('stamina'), agility: top('agility'), grit: top('grit') };
}

/** A foal takes one value from each parent for everything, picked by chance, with a small change of its own. */
export function breed(sire: Genes, dam: Genes, seed: number): { genes: Genes; sex: Sex; seed: number } {
  let s = seed;
  const rnd = () => {
    const r = nextRandom(s);
    s = r.seed;
    return r.value;
  };
  const from = <T>(p: Pair<T>): T => p[rnd() < 0.5 ? 0 : 1];
  const both = <T>(a: Pair<T>, b: Pair<T>): Pair<T> => (rnd() < 0.5 ? [from(a), from(b)] : [from(b), from(a)]);
  const near = (a: Pair<number>, b: Pair<number>, by: number): Pair<number> => both(a, b).map((x) => x + (rnd() + rnd() - 1) * by) as Pair<number>;
  const abilities = Object.fromEntries(ABILITIES.map((k) => [k, near(sire.abilities[k], dam.abilities[k], 3)])) as Genes['abilities'];
  const c = (k: keyof Genes['coat']) => both(sire.coat[k], dam.coat[k]);
  const genes: Genes = {
    abilities,
    bloom: near(sire.bloom, dam.bloom, 0.2),
    tough: near(sire.tough, dam.tough, 6),
    wet: near(sire.wet, dam.wet, 0.15).map((x) => clamp(x, -1, 1)) as Pair<number>,
    temper: both(sire.temper, dam.temper),
    style: both(sire.style, dam.style),
    quirks: both(sire.quirks, dam.quirks),
    feed: both(sire.feed, dam.feed),
    gut: both(sire.gut, dam.gut),
    takes: both(sire.takes, dam.takes),
    dull: both(sire.dull, dam.dull),
    allergy: both(sire.allergy, dam.allergy),
    coat: { black: c('black'), bay: c('bay'), grey: c('grey'), dark: c('dark') },
  };
  return { genes, sex: rnd() < 0.5 ? 'colt' : 'filly', seed: s };
}

// --- Growing up and growing old ---

/** Points below the ceiling at each age, from real speed figures: 10 to 15 lengths gained from 2 to
 *  about 4 1/2, then 6 to 9 1/2 lost over the next five years. */
const YOUNG: [number, number][] = [[1, 24], [2, 15], [3, 4], [4, 0]];
/** Speed and Acceleration go first and Grit last. */
const FADES: Record<Ability, number> = { speed: 1.4, accel: 1.4, stamina: 0.9, agility: 1.1, grit: 0.4 };

/** How far below its ceiling an ability sits because of age. */
export function ageGap(g: Genes, sex: Sex, age: number, k: Ability): number {
  const bloom = clamp(mean(g.bloom), -1, 1);
  const young = age - bloom * 0.6;
  let gap = 0;
  if (young < 4) {
    const i = clamp(Math.floor(young) - 1, 0, 2);
    const [a, ga] = YOUNG[i]!, [b, gb] = YOUNG[i + 1]!;
    gap = Math.max(0, ga + ((young - a) / (b - a)) * (gb - ga));
  }
  // Fading starts after 5: sooner for early bloomers and fragile horses, later for tough ones and geldings.
  const past = age - 5 - bloom * 0.8 - (toughness(g) - 50) * 0.015 - (sex === 'gelding' ? 0.75 : 0);
  if (past > 0) gap += (1.5 * past + 0.25 * past * past) * FADES[k];
  return gap;
}

/** Abilities before the ground and the day's condition. An untrained horse shows up to eight points less. */
export function abilitiesNow(l: Life): Abilities {
  const top = ceiling(l.genes);
  const now = (k: Ability) => clamp(top[k] - ageGap(l.genes, l.sex, l.age, k) - (1 - l.trained[k]) * 8, 5, 99);
  return { speed: now('speed'), accel: now('accel'), stamina: now('stamina'), agility: now('agility'), grit: now('grit') };
}

// --- Condition ---

export type Shape = 'Peak' | 'Fresh' | 'Fair' | 'Tired' | 'Exhausted';
/** What an owner sees. A good vet clinic shows the number itself. */
export const shapeOf = (condition: number): Shape => (condition >= 85 ? 'Peak' : condition >= 65 ? 'Fresh' : condition >= 45 ? 'Fair' : condition >= 25 ? 'Tired' : 'Exhausted');
/** Points lost from every ability. Nothing at Peak, then one for every ten short of it. */
export const tired = (condition: number) => Math.max(0, 85 - condition) / 10;

export type Week = 'rest' | 'light' | 'hard';
const COSTS = { main: 48, minor: 36 };
const GAINS: Record<Week, number> = { rest: 22, light: 5, hard: -14 };
/** 0.75 for the toughest horse to 1.25 for the most fragile. */
const frail = (g: Genes) => 1.25 - toughness(g) / 200;

/** `ease` is what a good barn makes of the race's toll. */
export function afterRace(l: Life, race: 'main' | 'minor', ease = 1): Life {
  return { ...l, condition: clamp(l.condition - COSTS[race] * frail(l.genes) * ease, 0, 100), seasoning: learn(l, 0.06) };
}
export const likes = (g: Genes): Feed => g.feed[0];
export type Taste = 'loves' | 'fine' | 'dislikes' | 'sick';
/** How a horse takes to a feed. Its favorite always agrees with it. */
export const tasteOf = (g: Genes, f: Feed): Taste => (likes(g) === f ? 'loves' : g.gut[0] !== f ? 'fine' : g.gut[1] === f ? 'sick' : 'dislikes');
/** What the tub does for this horse. A feed it won't finish does nothing but cost it. */
export function tub(g: Genes, f: Feed) {
  const t = tasteOf(g, f), feed = FEED[f];
  return t === 'dislikes' || t === 'sick' ? { condition: t === 'sick' ? -SICK : -LEFT, gain: 1, legs: 0, eases: 1 } : { condition: feed.condition + (t === 'loves' ? FAVORITE : 0), gain: feed.gain, legs: feed.legs ?? 0, eases: feed.eases ?? 1 };
}
export type Answer = 'best' | 'fine' | 'weak' | 'allergic';
/** How a horse answers to a family of medicines. */
export const answerTo = (g: Genes, f: Family): Answer => (g.allergy.includes(f) ? 'allergic' : g.takes[0] === f ? 'best' : g.dull[0] === f ? 'weak' : 'fine');
/** How much of a medicine's work gets done. */
export const DOSE: Record<Answer, number> = { best: 1.4, fine: 1, weak: 0.5, allergic: 0 };
/** What the training track and the trainer make of a week. */
export interface Track {
  /** Multiplies training gains, and how far they can go: 1 is the horse's natural best. */
  drill: number;
  reach: number;
  /** One ability this trainer teaches better. */
  each?: Partial<Record<Ability, number>>;
  /** Multiplies the gain from hard work only. */
  hard?: number;
  /** Condition saved in a week of work, and added in a week off. */
  eases?: number;
  rests?: number;
  /** Multiplies what it learns. */
  learns?: number;
}
/** A week's work and feed. Training closes the gap to what the horse could be at its age, less each time.
 *  Schooling builds no ability, but teaches four times as much. A better track makes training count for more, and
 *  `reach` is how far it can go: 1 is the horse's natural best. */
export function afterWeek(l: Life, week: Week, on: Ability[] = [], school = false, feed: Feed = 'oats', track: Track = { drill: 1, reach: 1 }, heal = 1): Life {
  const gain = GAINS[week], fed = tub(l.genes, feed);
  const condition = clamp(l.condition + (gain > 0 ? (gain * heal) / frail(l.genes) : gain * frail(l.genes)) + (week === 'rest' ? track.rests ?? 0 : track.eases ?? 0) + fed.condition, 0, 100);
  if (week === 'rest') return { ...l, condition };
  const trained = { ...l.trained };
  for (const k of on) trained[k] += Math.max(0, track.reach - trained[k]) * Math.min(1, (week === 'hard' ? 0.3 : 0.15) * fed.gain * track.drill * (track.each?.[k] ?? 1) * (week === 'hard' ? track.hard ?? 1 : 1));
  return { ...l, condition, trained, seasoning: learn(l, (week === 'hard' ? 0.025 : 0.015) * (school ? 4 : 1) * (track.learns ?? 1)) };
}
/** Experience comes quickly at first. A gelding is easier to teach. */
const learn = (l: Life, by: number) => l.seasoning + (1 - l.seasoning) * by * (l.sex === 'gelding' ? 1.4 : 1);

export function birthday(l: Life): Life {
  return { ...l, age: l.age + 1, condition: 100 };
}

/** Gelding cannot be undone: no foals, but he learns faster, fades later and his temper cools. */
export function geld(l: Life): Life {
  return l.sex === 'colt' ? { ...l, sex: 'gelding' } : l;
}
export const canBreed = (l: Life) => l.sex !== 'gelding';

/** On race day horses are closer than their numbers: this share of the distance from an average horse counts. Stables end up
 *  with horses far better and worse than the ones in a single race, and at full strength the favorite would win 60% of the time. */
const GAP = 0.5;
const AVERAGE = 75;

/** The horse that goes to the gate. `ails` is what sore legs take from every ability, and `lift` adds what it shouldn't have.
 *  What tiredness and sore legs take always counts in full. */
export function raceDay(l: Life, owner: string | null, jockey: number, ails = 0, gift?: Gift, lift?: (a: Abilities) => void): Horse {
  const a = abilitiesNow(l), less = tired(l.condition) + ails;
  lift?.(a);
  for (const k of ABILITIES) a[k] = Math.max(5, AVERAGE + (a[k] - AVERAGE) * GAP - less);
  return {
    name: l.name,
    owner,
    ...a,
    style: l.genes.style[0],
    temper: l.genes.temper[0],
    wet: clamp(mean(l.genes.wet), -1, 1),
    quirks: habitsOf(l),
    // A calmer horse behaves like a more experienced one.
    seasoning: clamp(l.seasoning + (l.sex === 'gelding' ? 0.15 : 0), 0, 1),
    jockey,
    ...(gift && { gift }),
  };
}

// --- What others see ---

export type Tier = 'S' | 'A' | 'B' | 'C' | 'D' | 'F';
/** Rivals and sale horses show tiers, never numbers. A tier compares a horse with others its own age. */
export function tierOf(points: number, age: number): Tier {
  const young = age <= 2 ? 18 : age === 3 ? 6 : 0; // too young to be ready, and hardly trained yet
  const p = points + young;
  return p >= 84 ? 'S' : p >= 79 ? 'A' : p >= 74 ? 'B' : p >= 69 ? 'C' : p >= 64 ? 'D' : 'F';
}
export const overall = (l: Life) => ABILITIES.reduce((n, k) => n + abilitiesNow(l)[k], 0) / ABILITIES.length;
/** The best it could ever be on average. Hidden: never send it to a screen. */
export const promise = (l: Life) => Object.values(ceiling(l.genes)).reduce((a, b) => a + b, 0) / ABILITIES.length;
/** The distances a horse is made for, in miles, from how its Speed and Stamina compare. */
export function bestAt(a: Abilities): [number, number] {
  const mid = clamp(1.05 + (a.stamina - a.speed) * 0.03, 0.75, 1.5);
  return [clamp(mid - 0.2, 0.75, 1.3), clamp(mid + 0.2, 0.9, 1.5)];
}
