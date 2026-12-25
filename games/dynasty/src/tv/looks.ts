// Colours: saddlecloths by gate number, and stable colours for silks and arrows.
import type { Coat, HorseLook, Leg, SilkPattern } from './horse';
import { rnd } from './steady';

export const CLOTHS: [string, string][] = [['#c8202f', '#fff'], ['#f4f4f0', '#111'], ['#1f4fa8', '#fff'], ['#f2cf2e', '#111'], ['#1d7a43', '#fff'], ['#161616', '#f2cf2e'], ['#ec7a1c', '#111'], ['#f2a0bd', '#111']];

export interface Colors {
  id: string;
  name: string;
  main: string;
  trim: string;
  pattern: SilkPattern;
}
/** Stable colours a player can wear. Main colours are kept far apart so arrows never look alike. */
export const COLORS: Colors[] = [
  { id: 'green', name: 'Green and gold', main: '#12804f', trim: '#f0c233', pattern: 'sash' },
  { id: 'blue', name: 'Blue and white', main: '#2f62d9', trim: '#ffffff', pattern: 'halves' },
  { id: 'red', name: 'Red and cream', main: '#d32634', trim: '#fff0d0', pattern: 'hoops' },
  { id: 'purple', name: 'Purple and pink', main: '#7a35b8', trim: '#ffb3d2', pattern: 'sleeves' },
  { id: 'orange', name: 'Orange and black', main: '#f47a1a', trim: '#17130f', pattern: 'sash' },
  { id: 'aqua', name: 'Aqua and navy', main: '#27c0cc', trim: '#10234d', pattern: 'halves' },
  { id: 'yellow', name: 'Yellow and red', main: '#ffd92e', trim: '#c21f2c', pattern: 'hoops' },
  { id: 'white', name: 'White and green', main: '#f5f5f0', trim: '#157345', pattern: 'sleeves' },
];
export const colors = (id: string): Colors => COLORS.find((c) => c.id === id) ?? COLORS[0]!;

/** Computer stables wear quieter colours, so the players stand out in the pack. */
const QUIET: [string, string][] = [['#6e6a62', '#c9c2b2'], ['#4b5a6b', '#a9b4bf'], ['#6b4a3b', '#cdb59a'], ['#3f4f3d', '#9fae8d'], ['#7a6a7d', '#d0c4cf'], ['#2f3338', '#8c8f92'], ['#8b7a55', '#3d3626'], ['#5a3b44', '#c4a7a9']];
const PATTERNS: SilkPattern[] = ['sash', 'halves', 'hoops', 'sleeves', 'plain'];
const COATS: Coat[] = ['bay', 'bay', 'darkbay', 'chestnut', 'bay', 'grey', 'black', 'liver', 'chestnut', 'darkbay'];

/** A horse's white markings, from the number it was born with. The phone's picture and the TV agree. */
export function markings(marks: number): { blaze: boolean; socks: Leg[] } {
  return { blaze: rnd(marks * 1.3) < 0.4, socks: (['hl', 'hr', 'fl', 'fr'] as Leg[]).filter((_, i) => rnd(marks + i * 3) < (i < 2 ? 0.4 : 0.18)) };
}
/** What a horse is born looking like. */
export interface Hide {
  coat: Coat;
  marks: number;
}
/** What a runner looks like. Without a hide of its own its coat comes from its name, so it is always itself. */
export function lookOf(name: string, gate: number, wears: Colors | null, hide?: Hide): HorseLook {
  const k = [...name].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 9973;
  const quiet = QUIET[gate % QUIET.length]!;
  return {
    coat: hide?.coat ?? COATS[k % COATS.length]!, ...markings(hide?.marks ?? k), number: gate + 1, cloth: CLOTHS[gate]!, seed: gate * 1.7,
    silk: wears ? [wears.main, wears.trim, wears.pattern] : [quiet[0], quiet[1], PATTERNS[k % 5]!],
    cap: wears ? wears.main : quiet[1],
  };
}
