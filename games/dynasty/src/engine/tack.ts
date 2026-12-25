// Tack. A horse races in one piece at most, and how it takes to it comes from its temperament and habits: the same
// piece that settles one horse upsets another. Nothing here is a flat bonus for everyone.
import type { Ability, Horse, Quirk, Temper } from './horse';

export const PIECES = ['blinkers', 'roll', 'plugs', 'cups', 'ring'] as const;
export type Piece = (typeof PIECES)[number];
export interface Tack {
  name: string;
  does: string;
  /** Who it is for, and who it isn't. */
  good: string;
  bad: string;
  /** What a horse it suits gains, and one it bothers loses. */
  on: [Ability, Ability];
  /** Temperaments and habits it helps. A bad habit it helps doesn't show while it is on. */
  suits: { tempers: Temper[]; quirks: Quirk[] };
  /** The same the other way: a good habit it gets in the way of is lost. */
  bothers: { tempers: Temper[]; quirks: Quirk[] };
}
export const TACK: Record<Piece, Tack> = {
  blinkers: { name: 'Blinkers', does: 'It sees only what is ahead', good: 'Stubborn horses, and any that loaf in front', bad: 'Timid horses, and any that love a fight', on: ['speed', 'accel'], suits: { tempers: ['stubborn'], quirks: ['idles'] }, bothers: { tempers: ['timid'], quirks: ['company'] } },
  roll: { name: 'Shadow roll', does: 'It can’t see the ground, or shadows on it', good: 'Timid horses, and any that hate the rail', bad: 'Bold horses, and any that handle tight turns', on: ['agility', 'grit'], suits: { tempers: ['timid'], quirks: ['railshy'] }, bothers: { tempers: ['bold'], quirks: ['corners'] } },
  plugs: { name: 'Ear plugs', does: 'The crowd and the gate go quiet', good: 'Fiery horses, and any slow from the gate', bad: 'Stubborn horses, and any quick from the gate', on: ['stamina', 'grit'], suits: { tempers: ['fiery'], quirks: ['slow'] }, bothers: { tempers: ['stubborn'], quirks: ['quick'] } },
  cups: { name: 'Goggles', does: 'Keeps a third of flying dirt and mud off any horse', good: 'Muddy days, and any that hate dirt', bad: 'Fiery horses, and any that relax early', on: ['accel', 'grit'], suits: { tempers: [], quirks: ['kickback'] }, bothers: { tempers: ['fiery'], quirks: ['settles'] } },
  ring: { name: 'Ring bit', does: 'A firmer hold on a horse that pulls', good: 'Bold horses', bad: 'Calm horses, and any that relax early', on: ['stamina', 'agility'], suits: { tempers: ['bold'], quirks: [] }, bothers: { tempers: ['calm'], quirks: ['settles'] } },
};
export const PIECE_COST = 2_000;
/** Points on each of a piece's two abilities, for a temperament it suits or bothers. */
export const FITS = 1;

/** Shoes with a grip for mud. They are chosen once the weather is out, and are hard on the legs. */
export const MUD_SHOES = 1_500;
/** How much of the mud they let through, and how much likelier they make sore legs. */
export const GRIP = 0.8, STRAIN = 1.4;

/** Its first race in a new piece is a trial: half the effect of its temperament, and its habits stay as they were. */
export function wear(h: Horse, piece: Piece, before: number): Horse {
  const t = TACK[piece], out = { ...h }, by = ((t.suits.tempers.includes(h.temper) ? FITS : 0) - (t.bothers.tempers.includes(h.temper) ? FITS : 0)) * (before ? 1 : 0.5);
  for (const k of t.on) out[k] = Math.min(99, Math.max(5, out[k] + by));
  if (before) out.quirks = h.quirks.filter((q) => !t.suits.quirks.includes(q) && !t.bothers.quirks.includes(q));
  if (piece === 'cups') out.cups = true;
  return out;
}
/** Above zero it likes the piece, below it doesn't. */
export const fit = (temper: Temper, quirks: Quirk[], piece: Piece) => {
  const { suits, bothers } = TACK[piece], n = (x: Tack['suits']) => Number(x.tempers.includes(temper)) + quirks.filter((q) => x.quirks.includes(q)).length;
  return n(suits) - n(bothers);
};
