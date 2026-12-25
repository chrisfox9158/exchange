// Colours: saddlecloths by gate number, and stable colours for silks and arrows.
import type { Coat, HorseLook, Leg, SilkPattern } from './horse';
import { rnd } from './steady';

export const CLOTHS: [string, string][] = [['#c8202f', '#fff'], ['#f4f4f0', '#111'], ['#1f4fa8', '#fff'], ['#f2cf2e', '#111'], ['#1d7a43', '#fff'], ['#161616', '#f2cf2e'], ['#ec7a1c', '#111'], ['#f2a0bd', '#111']];

export interface Colors {
  id: string;
  main: string;
  trim: string;
  pattern: SilkPattern;
}
/** Main colors a stable can wear. They are kept far apart so arrows never look alike, and no two stables share one. */
export const MAINS: Record<string, string> = {
  green: '#12804f', blue: '#2f62d9', red: '#d32634', purple: '#7a35b8', orange: '#f47a1a', aqua: '#27c0cc', yellow: '#ffd92e', white: '#f5f5f0', pink: '#f77fb4', black: '#24272d', lime: '#9ed136', brown: '#85522d',
};
export const TRIMS: Record<string, string> = {
  white: '#ffffff', cream: '#fff0d0', gold: '#f0c233', yellow: '#ffd92e', orange: '#f47a1a', red: '#c21f2c', pink: '#ffb3d2', purple: '#7a35b8', blue: '#2f62d9', navy: '#10234d', aqua: '#27c0cc', green: '#157345', brown: '#6b3f20', black: '#17130f',
};
export const PATTERNS: SilkPattern[] = ['plain', 'sash', 'halves', 'hoops', 'stripes', 'sleeves', 'yoke', 'quarters'];
export const PATTERN_NAMES: Record<SilkPattern, string> = { plain: 'Plain', sash: 'Sash', halves: 'Halves', hoops: 'Hoops', stripes: 'Stripes', sleeves: 'Sleeves', yoke: 'Yoke', quarters: 'Quarters' };
/** A stable's colors in one word: main, trim and pattern. */
export const wearing = (main: string, trim: string, pattern: SilkPattern) => `${main}_${trim}_${pattern}`;
/** What a stable gets before anyone chooses. The single words are what older saves call them. */
const FIRST: Record<string, [string, SilkPattern]> = { green: ['gold', 'sash'], blue: ['white', 'halves'], red: ['cream', 'hoops'], purple: ['pink', 'sleeves'], orange: ['black', 'sash'], aqua: ['navy', 'halves'], yellow: ['red', 'hoops'], white: ['green', 'sleeves'], pink: ['black', 'yoke'], black: ['gold', 'stripes'], lime: ['navy', 'quarters'], brown: ['cream', 'sash'] };
export const COLORS: string[] = Object.entries(FIRST).map(([main, [trim, pattern]]) => wearing(main, trim, pattern));
/** The main color's name: what no two stables may share. */
export const mainOf = (id: string) => id.split('_')[0]!;
const known = new Map<string, Colors>();
/** True for anything `colors` can draw as asked. */
export const wearable = (id: unknown): id is string => {
  if (typeof id !== 'string') return false;
  const [main, trim, pattern, more] = id.split('_');
  return !more && !!main && Object.hasOwn(MAINS, main) && !!trim && Object.hasOwn(TRIMS, trim) && PATTERNS.includes(pattern as SilkPattern);
};
export function colors(id: string): Colors {
  let c = known.get(id);
  if (!c) {
    const full = wearable(id) ? id : (COLORS.find((x) => mainOf(x) === id) ?? COLORS[0]!), [main, trim, pattern] = full.split('_') as [string, string, SilkPattern];
    known.set(id, (c = { id: full, main: MAINS[main]!, trim: TRIMS[trim]!, pattern }));
  }
  return c;
}

/** Computer stables wear quieter colours, so the players stand out in the pack. */
const QUIET: [string, string][] = [['#6e6a62', '#c9c2b2'], ['#4b5a6b', '#a9b4bf'], ['#6b4a3b', '#cdb59a'], ['#3f4f3d', '#9fae8d'], ['#7a6a7d', '#d0c4cf'], ['#2f3338', '#8c8f92'], ['#8b7a55', '#3d3626'], ['#5a3b44', '#c4a7a9']];
const COATS: Coat[] = ['bay', 'bay', 'darkbay', 'chestnut', 'bay', 'grey', 'black', 'liver', 'chestnut', 'darkbay'];

/** A horse's white markings, from the number it was born with. The phone's picture and the TV agree. */
export function markings(marks: number): { blaze: boolean; socks: Leg[] } {
  return { blaze: rnd(marks * 1.3) < 0.4, socks: (['hl', 'hr', 'fl', 'fr'] as Leg[]).filter((_, i) => rnd(marks + i * 3) < (i < 2 ? 0.4 : 0.18)) };
}
/** What a horse is born looking like. */
export interface Hide {
  coat: Coat;
  marks: number;
  /** What it races in. */
  gear?: HorseLook['gear'];
}
/** What a runner looks like. Without a hide of its own its coat comes from its name, so it is always itself. */
export function lookOf(name: string, gate: number, wears: Colors | null, hide?: Hide): HorseLook {
  const k = [...name].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 9973;
  const quiet = QUIET[gate % QUIET.length]!;
  return {
    coat: hide?.coat ?? COATS[k % COATS.length]!, ...markings(hide?.marks ?? k), gear: hide?.gear, number: gate + 1, cloth: CLOTHS[gate]!, seed: gate * 1.7,
    silk: wears ? [wears.main, wears.trim, wears.pattern] : [quiet[0], quiet[1], PATTERNS[k % PATTERNS.length]!],
    cap: wears ? wears.main : quiet[1],
  };
}
