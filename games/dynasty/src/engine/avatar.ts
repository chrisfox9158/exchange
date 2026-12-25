// What a person looks like, as a handful of small numbers. Owners choose theirs; everyone else is born with one.
// The TV's 3D figures (tv/human.ts) and every portrait are built from the same numbers, so they always match.
import { WOMEN } from './peopleNames';

export interface Avatar {
  build: number;
  skin: number;
  hair: number;
  tint: number;
  hat: number;
  wear: number;
  extra: number;
}
export type Part = keyof Avatar;

export const BUILDS = ['Slim', 'Medium', 'Broad'] as const;
export const SKINS = ['#f3cfae', '#e3b189', '#c98f63', '#a86d45', '#7d4c2e', '#573422'] as const;
export const HAIRS = ['Bald', 'Buzz cut', 'Short', 'Side part', 'Curly', 'Bob', 'Long', 'Ponytail', 'Bun'] as const;
export const TINTS = ['#1b1512', '#3d2617', '#6e4424', '#a8743a', '#d8b36a', '#9c3f1d', '#8d8d8b', '#e6e3dc'] as const;
export const HATS = ['No hat', 'Fedora', 'Cowboy hat', 'Flat cap', 'Ball cap', 'Derby hat', 'Top hat', 'Bowler'] as const;
export const WEARS = ['Navy blazer', 'Stable blazer', 'Tweed', 'Linen suit', 'Denim', 'Dress', 'Long coat', 'Tracksuit'] as const;
export const EXTRAS = ['Nothing', 'Glasses', 'Sunglasses', 'Monocle', 'Mustache', 'Goatee', 'Beard', 'Lipstick'] as const;
/** How many choices each part has. */
export const CHOICES: Record<Part, number> = { build: BUILDS.length, skin: SKINS.length, hair: HAIRS.length, tint: TINTS.length, hat: HATS.length, wear: WEARS.length, extra: EXTRAS.length };
export const PARTS = Object.keys(CHOICES) as Part[];

/** The same words always give the same number. */
export function hash(words: string): number {
  let n = 11;
  for (const c of words) n = Math.imul(n ^ c.charCodeAt(0), 0x5bd1e995) >>> 0;
  return (n ^ (n >>> 15)) >>> 0;
}

/** Any owner at all, from a source of numbers between 0 and 1. */
export function anyone(chance: () => number): Avatar {
  return Object.fromEntries(PARTS.map((k) => [k, Math.floor(chance() * CHOICES[k])])) as unknown as Avatar;
}

/** How somebody who was never drawn by hand looks. `first` steers it: no beard on a Loretta. */
export function born(seed: string, first: string, role: 'owner' | 'trainer' | 'jockey'): Avatar {
  let n = hash(seed);
  const of = <T,>(from: readonly T[]): T => { n = Math.imul(n ^ (n >>> 13), 0x5bd1e995) >>> 0; return from[(n >>> 8) % from.length]!; };
  const she = WOMEN.has(first);
  return {
    build: role === 'jockey' ? 0 : of([0, 1, 1, 2]),
    skin: of([0, 1, 1, 2, 3, 4, 5]),
    hair: of(she ? [4, 5, 6, 7, 8] : [0, 1, 2, 2, 3, 3, 4]),
    tint: of(role === 'jockey' ? [0, 0, 1, 1, 2, 3, 5] : [0, 1, 2, 3, 4, 6, 6, 7]),
    hat: role === 'jockey' ? 0 : of(role === 'trainer' ? [0, 2, 2, 3, 4, 4] : she ? [0, 5, 5, 1] : [0, 1, 1, 6, 7, 3]),
    wear: role === 'jockey' ? 0 : of(role === 'trainer' ? [0, 2, 2, 4, 4] : she ? [1, 3, 5, 6] : [0, 1, 2, 3, 6]),
    extra: of(she ? [0, 0, 1, 2, 7] : role === 'jockey' ? [0, 0, 0, 4, 5] : [0, 1, 1, 2, 4, 5, 6]),
  };
}

/** Whatever a phone or an old save sends, as something that can be drawn. Null when it can't. */
export function lookFrom(x: unknown): Avatar | null {
  if (!x || typeof x !== 'object') return null;
  const a = x as Avatar;
  if (!PARTS.every((k) => Number.isInteger(a[k]) && a[k] >= 0 && a[k] < CHOICES[k])) return null;
  return Object.fromEntries(PARTS.map((k) => [k, a[k]])) as unknown as Avatar;
}
