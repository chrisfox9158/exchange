// Horses out of nowhere: the ones each stable starts with, and the little-known barns that fill a
// gate. A stand-in for the horse generator, so it stays small.
import { nextRandom } from '@shared/rng';
import { ABILITIES, type Quirk, type Style, type Temper } from './horse';
import type { Genes, Life, Pair, Sex } from './life';
import { JOKES, PLAIN } from './names';

const TEMPERS: Temper[] = ['calm', 'fiery', 'stubborn', 'timid', 'bold'];
const STYLES: Style[] = ['front', 'stalker', 'midpack', 'closer'];
const QUIRKS: Quirk[] = ['quick', 'slow', 'railshy', 'corners', 'company', 'idles', 'kickback', 'settles'];
const FIRST = ['Quiet', 'Copper', 'Northern', 'Second', 'Plain', 'Sunday', 'Border', 'Honest', 'Silver', 'Winter', 'River', 'County', 'Early', 'Distant', 'Velvet', 'Broken'];
const LAST = ['Ledger', 'Bargain', 'Harvest', 'Signal', 'Witness', 'Promise', 'Junction', 'Hour', 'Verdict', 'Lantern', 'Weather', 'Creek', 'Anthem', 'Account', 'Parade', 'Summit'];

export interface Dice {
  seed: number;
}
export function roll(d: Dice): number {
  const r = nextRandom(d.seed);
  d.seed = r.seed;
  return r.value;
}
export const pick = <T>(d: Dice, from: readonly T[]): T => from[Math.floor(roll(d) * from.length)]!;
/** Roughly a bell curve, about -3 to 3 with a spread of 1. */
const bell = (d: Dice) => (roll(d) + roll(d) + roll(d) - 1.5) / 0.5;

export function newGenes(d: Dice, mid = 75): Genes {
  const two = <T>(f: () => T): Pair<T> => [f(), f()];
  const near = (m: number, spread: number) => () => m + bell(d) * spread;
  const chance = (p: number) => () => roll(d) < p;
  return {
    abilities: Object.fromEntries(ABILITIES.map((k) => [k, two(near(mid, 8))])) as Genes['abilities'],
    bloom: two(near(0, 0.6)),
    tough: two(near(50, 18)),
    wet: two(() => roll(d) + roll(d) - 1),
    temper: two(() => pick(d, TEMPERS)),
    style: two(() => pick(d, STYLES)),
    quirks: two(() => (roll(d) < 0.25 ? pick(d, QUIRKS) : null)),
    coat: { black: two(chance(0.62)), bay: two(chance(0.8)), grey: two(chance(0.04)), dark: two(chance(0.45)) },
  };
}

export function newName(d: Dice, taken: Set<string>): string {
  const plain = [...PLAIN, ...JOKES].filter((n) => !taken.has(n));
  if (plain.length && roll(d) < 0.7) return pick(d, plain);
  for (;;) {
    const name = `${pick(d, FIRST)} ${pick(d, LAST)}`;
    if (!taken.has(name)) return name;
    if (roll(d) < 0.02) return `${name} ${pick(d, ['II', 'III'])}`;
  }
}

/** A horse that has had an ordinary life so far for its age. */
export function newLife(d: Dice, name: string, age: number, sex: Sex, mid = 75): Life {
  const worked = age <= 2 ? 0 : Math.min(0.6, 0.25 + (age - 3) * 0.12);
  return {
    name,
    sex,
    genes: newGenes(d, mid),
    age,
    trained: { speed: worked, accel: worked, stamina: worked, strength: worked, heart: worked },
    seasoning: age <= 2 ? 0 : Math.min(0.7, 0.2 + (age - 3) * 0.15),
    condition: 100,
  };
}
