// How the ground and the pack limit a horse. Nothing here is a bonus. Each condition takes something
// from the abilities; Grit, a feel for the wet and experience decide how much.
import { SOFT, type Abilities, type Ability, type Horse, type Temper } from './horse';
import { GRIP } from './tack';
import type { Weather } from './weather';

export type Mud = 'dry' | 'light' | 'heavy';
export interface Ground {
  mud: Mud;
  turf: boolean;
}
export const DRY: Ground = { mud: 'dry', turf: false };
/** Light rain makes light mud, heavy rain makes heavy mud. */
export const groundFor = (w: Weather, turf: boolean): Ground => ({ mud: w === 'light' || w === 'heavy' ? w : 'dry', turf });
export const mudName = (g: Ground) => (g.mud === 'dry' ? 'Dry' : g.turf ? (g.mud === 'light' ? 'Damp turf' : 'Soft turf') : g.mud === 'light' ? 'Light mud' : 'Heavy mud');

/** The most each ground can take from each ability. Light mud is slick, so it is about footing.
 *  Heavy mud is deep, so it also costs speed and stamina. */
const TAKES: Record<Mud, Partial<Abilities>> = {
  dry: {},
  light: { speed: 2.5, accel: 12, stamina: 1, grit: 5 },
  heavy: { speed: 4.5, accel: 15, stamina: 6, grit: 10 },
};
const TURF = 0.6; // turf drains, holds together and throws up less
/** How much of the ground itself every horse feels, as a share of its pace. */
export const FOOTING: Record<Mud, number> = { dry: 1, light: 0.999, heavy: 0.99 };

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
/** How heavily mud and traffic sit on a horse: 1 for an average one, down to 0.5 for a gritty one and up to 1.5 for a soft one. */
const burden = (h: Horse) => clamp(1 - (h.grit - 75) / 40, 0.5, 1.5);
/** 0 for a mud lover, 0.5 for an ordinary horse, 1 for one that hates it. Experience eases half of the hate, and a mud rider
 *  spares any horse a quarter of it. */
const dislike = (h: Horse) => (0.5 - 0.5 * (h.wet < 0 ? h.wet * (1 - 0.5 * h.seasoning) : h.wet)) * (h.gift === 'mud' ? 0.75 : 1);

/** How much of the ground's worst a horse feels, 0 to 1.5. */
export const limit = (h: Horse, g: Ground) => (g.mud === 'dry' ? 0 : dislike(h) * burden(h) * (g.turf ? TURF : 1) * (h.grips ? GRIP : 1));

/** The abilities a horse has on this ground, before anyone gets in its way. */
export function onGround(h: Horse, g: Ground): Abilities {
  const l = limit(h, g);
  const left = (k: Ability) => h[k] - (TAKES[g.mud][k] ?? 0) * l;
  return { speed: left('speed'), accel: left('accel'), stamina: left('stamina'), agility: left('agility'), grit: left('grit') };
}

/** How a tight pack sits with each temperament. */
const NERVES: Record<Temper, number> = { calm: 1, fiery: 1.1, stubborn: 1, timid: 1.9, bold: 0.3 };
/** How much mud flies back from the hooves in front. */
export const SPLASH: Record<Mud, number> = { dry: 0, light: 0.5, heavy: 1 };

/** How much a face full of mud troubles this horse, per unit of spray. */
export function sprayHurts(h: Horse, g: Ground): number {
  const flying = SPLASH[g.mud] * (g.turf ? TURF : 1) * (h.cups ? 0.67 : 1);
  const hates = h.quirks.includes('kickback');
  if (g.mud === 'dry') return hates && !g.turf ? 0.4 : 0;
  return flying * dislike(h) * 2 * burden(h) * (hates ? 1.4 : 1);
}
/** Soft hands take the edge off a nervous horse, and never spoil a bold one. */
const nerves = (h: Horse) => { const n = NERVES[h.temper]; return h.gift === 'hands' && n > 0.6 ? n - (n - 0.6) * SOFT : n; };
/** How much a tight pack troubles this horse. */
export const crowdHurts = (h: Horse) => burden(h) * nerves(h) * (1.2 - 0.5 * h.seasoning);
