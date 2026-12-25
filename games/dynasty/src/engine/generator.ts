// The horse generator. A new horse is a real foal: it gets a sire everyone has heard of and a dam
// nobody has, and its genes come from the pair of them by the same rules as a foal bred at home.
// So a family's habits show up in its horses, and they breed on.
import { bell, pick, roll, type Dice } from './dice';
import { ABILITIES, type Ability, type Quirk, type Style, type Temper } from './horse';
import { newName, SIRES, type Grade } from './horseNames';
import { breed, FEEDS, FAMILIES, type Genes, type Life, type Pair, type Sex } from './life';

export type { Grade } from './horseNames';

export interface Sire {
  id: string;
  name: string;
  /** The word his foals share. */
  word: string;
  genes: Genes;
  /** The two abilities he is known for. */
  known: [Ability, Ability];
}
/** A horse and where it came from. */
export interface Foal {
  life: Life;
  /** The sire's id, and the dam's name: she is always new. */
  sire: string;
  dam: string;
  /** Decides its white markings. */
  marks: number;
}

const TEMPERS: Temper[] = ['calm', 'fiery', 'stubborn', 'timid', 'bold'];
const STYLES: Style[] = ['front', 'stalker', 'midpack', 'closer'];
const QUIRKS: Quirk[] = ['quick', 'slow', 'railshy', 'corners', 'company', 'idles', 'kickback', 'settles'];
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

/** How good each grade can become, on average across the five abilities, and how common it is. */
export const GRADES: Record<Grade, { best: number; share: number }> = { cheap: { best: 69, share: 0.3 }, plain: { best: 74, share: 0.49 }, good: { best: 79, share: 0.18 }, star: { best: 86, share: 0.03 } };
/** Little-known barns rarely have a good horse and never a star. Those come through the auction. */
export function newGrade(d: Dice, from: 'country' | 'barn' = 'country'): Grade {
  let r = roll(d);
  if (from === 'barn') return r < 0.35 ? 'cheap' : r < 0.97 ? 'plain' : 'good';
  for (const [g, { share }] of Object.entries(GRADES) as [Grade, { share: number }][]) if ((r -= share) < 0) return g;
  return 'plain';
}

/** Its stomach, and how it takes to medicine. Hay and oats agree with everyone. */
export function insides(d: Dice): Pick<Genes, 'gut' | 'takes' | 'dull' | 'allergy'> {
  const two = <T>(f: () => T): Pair<T> => [f(), f()], some = <T>(p: number, from: readonly T[]) => () => (roll(d) < p ? pick(d, from) : null);
  return { gut: two(some(0.6, FEEDS.filter((f) => f !== 'oats'))), takes: two(() => pick(d, FAMILIES)), dull: two(some(0.5, FAMILIES)), allergy: two(some(0.14, FAMILIES)) };
}

export function newGenes(d: Dice, mid = 75, lean: Partial<Record<Ability, number>> = {}): Genes {
  const two = <T>(f: () => T): Pair<T> => [f(), f()];
  const near = (m: number, spread: number) => () => m + bell(d) * spread;
  const chance = (p: number) => () => roll(d) < p;
  return {
    abilities: Object.fromEntries(ABILITIES.map((k) => [k, two(near(mid + (lean[k] ?? 0), 7))])) as Genes['abilities'],
    bloom: two(near(0, 0.6)),
    tough: two(near(50, 18)),
    wet: two(() => roll(d) + roll(d) - 1),
    temper: two(() => pick(d, TEMPERS)),
    style: two(() => pick(d, STYLES)),
    quirks: two(() => (roll(d) < 0.25 ? pick(d, QUIRKS) : null)),
    feed: two(() => pick(d, FEEDS)),
    ...insides(d),
    coat: { black: two(chance(0.5)), bay: two(chance(0.8)), grey: two(chance(0.04)), dark: two(chance(0.45)) },
  };
}

/** Public stallions, best first. Each is strong in two abilities and weak in one. */
export function newSires(d: Dice, count = 8, taken = new Set<string>(), mid?: number): Sire[] {
  const free = SIRES.filter(([n]) => !taken.has(n)), names = free.length >= count ? free : [...SIRES];
  return Array.from({ length: count }, (_, i) => {
    const [name, word] = names.splice(Math.floor(roll(d) * names.length), 1)[0]!;
    const left = [...ABILITIES];
    const take = () => left.splice(Math.floor(roll(d) * left.length), 1)[0]!;
    const known: [Ability, Ability] = [take(), take()], weak = take();
    const genes = newGenes(d, mid ?? 85 - (i / (count - 1)) * 10, { [known[0]]: 7, [known[1]]: 5, [weak]: -8 });
    return { id: `sire${i + 1}`, name, word, genes, known };
  });
}

export const middle = (g: Genes) => ABILITIES.reduce((n, k) => n + g.abilities[k][0] + g.abilities[k][1], 0) / (ABILITIES.length * 2);

/** One horse out of nowhere, `age` years old, having had an ordinary life so far. */
export function newHorse(d: Dice, sires: Sire[], taken: Set<string>, want: { age: number; sex?: Sex; grade?: Grade }, better = 0): Foal {
  const grade = want.grade ?? newGrade(d);
  // Better horses tend to come from better stallions, but any of them can get a good one.
  const lean = { cheap: 0.6, plain: 0.85, good: 1.5, star: 2.2 }[grade];
  const sire = sires[Math.floor(roll(d) ** lean * sires.length)]!;
  const best = GRADES[grade].best + better + bell(d) * 1.5;
  const dam = newGenes(d, clamp(2 * best - middle(sire.genes), 45, 98));
  const foal = breed(sire.genes, dam, d.seed);
  d.seed = foal.seed;
  const sex = want.sex ?? foal.sex;
  const { age } = want;
  const worked = age <= 2 ? 0 : Math.min(0.6, 0.25 + (age - 3) * 0.12);
  const name = newName(d, taken, sex, grade, sire.word);
  return {
    sire: sire.id, dam: newName(d, new Set([...taken, name]), 'filly', grade), marks: Math.floor(roll(d) * 9973),
    life: {
      name, sex, genes: foal.genes, age, condition: 100,
      trained: { speed: worked, accel: worked, stamina: worked, agility: worked, grit: worked },
      seasoning: age <= 2 ? 0 : Math.min(0.7, 0.2 + (age - 3) * 0.15),
    },
  };
}
