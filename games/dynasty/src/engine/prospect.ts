// What a breeder can learn about a stallion without ever seeing his genes. Everything here comes
// from how he raced and how his foals turned out, so it is evidence and never an answer. A stallion
// hides two values for each ability and a foal gets one, so his foals can fall into two groups.
import { bell, roll, type Dice } from './dice';
import { middle, newGenes, type Sire } from './generator';
import { ABILITIES, type Ability, type Style, type Temper } from './horse';
import { ageGap, breed, ceiling, coatOf, tierOf, type CoatColor, type Genes, type Life, type Tier } from './life';
import type { Season } from './state';

/** From worst to best, the order they are drawn in. */
export const TIERS: Tier[] = ['F', 'D', 'C', 'B', 'A', 'S'];
/** A grown, trained horse shows a few points less than its ceiling. */
const SHOWN = 3;
/** What an ordinary mare brings. Everyone in the business knows this much. */
const ORDINARY = 73;

/** One grown foal, as anyone at the track could describe it. */
export interface Shown {
  tiers: Record<Ability, Tier>;
  points: Record<Ability, number>;
  temper: Temper;
  style: Style;
  wet: number;
  coat: CoatColor;
}
const show = (g: Genes): Shown => {
  const top = ceiling(g);
  const points = Object.fromEntries(ABILITIES.map((k) => [k, top[k] - SHOWN])) as Shown['points'];
  const tiers = Object.fromEntries(ABILITIES.map((k) => [k, tierOf(points[k], 4)])) as Shown['tiers'];
  return { points, tiers, temper: g.temper[0], style: g.style[0], wet: (g.wet[0] + g.wet[1]) / 2, coat: coatOf(g) };
};
/** The same stallion always has the same past. */
const diceFor = (s: Sire): Dice => ({ seed: [...(s.id + s.name)].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 4294967296, 17) });

/** The foals a public stallion had before the game began. */
export function oldFoals(s: Sire): Shown[] {
  const d = diceFor(s);
  const count = 10 + Math.floor(roll(d) * 9);
  return Array.from({ length: count }, () => {
    const foal = breed(s.genes, newGenes(d, ORDINARY + bell(d) * 2), d.seed);
    d.seed = foal.seed;
    return show(foal.genes);
  });
}
/** Every grown foal of a stallion: from before the game, and from anyone's stable in it. */
export function foalsOf(st: Pick<Season, 'sires' | 'horses'>, id: string): Shown[] {
  const s = st.sires.find((x) => x.id === id);
  const here = Object.values(st.horses).filter((h) => h.sire === id && h.life.age >= 3 && h.owner);
  return [...(s ? oldFoals(s) : []), ...here.map((h) => show(h.life.genes))];
}

/** How a public stallion raced, long before anyone here sent him a mare. */
export function career(s: Sire): { starts: number; wins: number; grand: number } {
  const d = diceFor(s);
  const good = Math.min(1, Math.max(0, (middle(s.genes) - 70) / 18));
  const starts = 9 + Math.floor(roll(d) * 16);
  const wins = Math.max(1, Math.round(starts * (0.15 + good * 0.35 + bell(d) * 0.05)));
  return { starts, wins, grand: Math.max(0, Math.min(wins, Math.round(good * 3 + bell(d) * 0.7))) };
}

/** How many foals landed on each letter, worst to best. */
export const spread = (foals: Shown[], k: Ability): number[] => TIERS.map((t) => foals.filter((f) => f.tiers[k] === t).length);

/** A likely range for a foal of this pair: the stallion judged by his foals, the mare by what she shows today. */
export function likely(foals: Shown[], mare: Life, now: Record<Ability, number>, k: Ability): [Tier, Tier] {
  const n = foals.length;
  const seen = n ? foals.reduce((a, f) => a + f.points[k], 0) / n : ORDINARY - SHOWN;
  // Few foals say little, so the guess leans towards an ordinary horse.
  const lift = (seen - (ORDINARY - SHOWN)) * (n / (n + 3));
  const hers = Math.min(99, now[k] + ageGap(mare.genes, mare.sex, mare.age, k) + (1 - mare.trained[k]) * 8) - SHOWN;
  const mid = (ORDINARY - SHOWN + hers) / 2 + lift;
  const wide = 3.5 + 6 / Math.sqrt(n + 1);
  return [tierOf(mid - wide, 4), tierOf(mid + wide, 4)];
}

/** The commonest thing in a list, and how often it turns up. */
export function most<T>(xs: T[]): { what: T; of: number } | null {
  const n = new Map<T, number>();
  for (const x of xs) n.set(x, (n.get(x) ?? 0) + 1);
  const top = [...n].sort((a, b) => b[1] - a[1])[0];
  return top ? { what: top[0], of: top[1] } : null;
}
