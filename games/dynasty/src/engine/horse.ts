// What a horse is on race day: five abilities, a running style, a temperament, a feel for wet
// ground, a few quirks, and how much it has seen. Where those come from is in life.ts.

export type Style = 'front' | 'stalker' | 'midpack' | 'closer';
/** Calm answers every whip much the same. Fiery answers the early ones best and Stubborn the late ones.
 *  Timid is the worst in traffic and Bold the best. */
export type Temper = 'calm' | 'fiery' | 'stubborn' | 'timid' | 'bold';
export type Quirk = 'quick' | 'slow' | 'railshy' | 'corners' | 'company' | 'idles' | 'kickback' | 'settles';

/** A jockey's specialty, which goes to the gate with the horse. */
export type Gift = 'gate' | 'finish' | 'mud' | 'gaps' | 'hands';

export const ABILITIES = ['speed', 'accel', 'stamina', 'agility', 'grit'] as const;
export type Ability = (typeof ABILITIES)[number];
/** Agility is turns, changing lanes and slipping through gaps. Grit is mud, nerve in a crowd and the late rally.
 *  Each 0 to 100. An average racehorse is 75. */
export type Abilities = Record<Ability, number>;

export interface Horse extends Abilities {
  name: string;
  /** Null for a computer rider. */
  owner: string | null;
  style: Style;
  temper: Temper;
  /** Feel for wet ground: -1 hates it, 0 is ordinary, 1 loves it. */
  wet: number;
  quirks: Quirk[];
  /** What it has learned from racing and training, 0 to 1. It steadies a horse and takes the edge off mud and traffic. */
  seasoning: number;
  jockey: number;
  gift?: Gift;
  /** Goggles keep dirt out of its eyes, and mud shoes grip. */
  cups?: boolean;
  grips?: boolean;
}

/** Everything but the abilities, for a horse with nothing unusual about it. */
export const ORDINARY = { temper: 'calm', wet: 0, quirks: [] as Quirk[], seasoning: 0.4 } satisfies Partial<Horse>;

export const TEMPER_NAMES: Record<Temper, string> = { calm: 'Calm', fiery: 'Fiery', stubborn: 'Stubborn', timid: 'Timid', bold: 'Bold' };
export const QUIRK_NAMES: Record<Quirk, string> = {
  quick: 'Quick from the gate',
  slow: 'Slow from the gate',
  railshy: 'Hates the rail',
  corners: 'Handles tight turns',
  company: 'Loves a fight',
  idles: 'Loafs in front',
  kickback: 'Hates dirt in the face',
  settles: 'Relaxes early',
};
export const wetName = (wet: number) => (wet > 0.35 ? 'Loves mud' : wet < -0.35 ? 'Hates mud' : 'Fine in mud');

/** What each of six whips does. Every row adds up to the same, so no temperament is simply better. */
const EVEN = [0.86, 0.8, 0.74, 0.68, 0.62, 0.56];
const ANSWERS: Record<Temper, number[]> = {
  calm: [0.71, 0.71, 0.71, 0.71, 0.71, 0.71],
  fiery: [1.35, 1.1, 0.8, 0.5, 0.31, 0.2],
  stubborn: [0.35, 0.45, 0.6, 0.8, 0.98, 1.08],
  timid: EVEN,
  bold: EVEN,
};
/** How far soft hands bring a horse toward calm, on top of what it has learned. */
export const SOFT = 0.4;
/** A seasoned horse has learned to answer more evenly, up to halfway. */
export function answer(h: Pick<Horse, 'temper' | 'seasoning' | 'gift'>, used: number): number {
  const own = ANSWERS[h.temper][used] ?? 0;
  return own + ((ANSWERS.calm[used] ?? 0) - own) * Math.min(1, 0.5 * h.seasoning + (h.gift === 'hands' ? SOFT : 0));
}
