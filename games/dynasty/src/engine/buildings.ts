// The seven buildings of a ranch. Each has ten levels, and 0 means it isn't there yet.
export const BUILDINGS = ['track', 'racing', 'breeding', 'vet', 'scouting', 'bunkhouse', 'office'] as const;
export type Building = (typeof BUILDINGS)[number];
export type Levels = Record<Building, number>;

/** Every stable starts with a training track and two barns, and room for the rest. */
export const START: Levels = { track: 1, racing: 1, breeding: 1, vet: 0, scouting: 0, bunkhouse: 0, office: 0 };

/** The levels at which a building looks bigger. They are the levels with a big step in the plan. */
export const GROWS: Record<Building, number[]> = { track: [1, 3, 5, 9], racing: [1, 2, 4, 7, 10], breeding: [1, 3, 6, 8], vet: [1, 3, 7], scouting: [1, 5, 8], bunkhouse: [1, 4, 7], office: [1, 3, 6] };
/** How far along a building looks: 0 for an empty lot, then 1 and up. */
export const stageOf = (b: Building, level: number) => GROWS[b].filter((l) => l <= level).length;

/** The buildings a stable can work on, in the order the build menu shows them. */
export const OPEN: Building[] = ['racing', 'breeding', 'track', 'vet', 'bunkhouse', 'office', 'scouting'];
export const BUILDING_NAMES: Record<Building, string> = { track: 'Training track', racing: 'Racing barn', breeding: 'Breeding barn', vet: 'Vet clinic', scouting: 'Scouting office', bunkhouse: 'Bunkhouse', office: 'Front office' };
export const TOP = 10;
/** Levels a stable may add in one year. */
export const BUILDS = 2;
/** What it costs to reach each level, from 1 to 10. */
const PRICES = [40_000, 30_000, 50_000, 75_000, 110_000, 150_000, 200_000, 260_000, 330_000, 420_000];
/** The price of the next level, or null at the top. */
export const priceOf = (level: number): number | null => PRICES[level] ?? null;

/** How many of these levels a building has passed. */
const past = (level: number, ...steps: number[]) => steps.filter((l) => l <= level).length;
export const stallsIn = (l: Levels) => ({ racing: 4 + past(l.racing, 2, 4, 7, 10), breeding: 2 + past(l.breeding, 3, 6) });
/** Mares from other stables that each of its stallions can take in a year. */
export const visitsOf = (l: Levels) => (l.breeding >= 8 ? 5 : 3);
/** Multiplies how much a race tires a horse. */
export const easeOf = (l: Levels) => 1 - 0.04 * (l.racing - 1);
/** How much of its training a foal is born with. */
export const headStart = (l: Levels) => 0.08 * (l.breeding - 1);
/** Multiplies training gains. */
export const drillOf = (l: Levels) => 1 + 0.06 * (l.track - 1);
/** Multiplies the condition a horse gains in a week, and how often work lets sore legs mend. */
export const healOf = (l?: Levels) => 1 + 0.05 * (l?.vet ?? 0);
/** Multiplies what people ask to work here. */
export const frugal = (l: Levels) => 1 - 0.03 * l.bunkhouse;
/** Jockeys a stable can keep under contract. */
export const seatsIn = (l: Levels) => (l.bunkhouse >= 4 ? 2 : 1);
/** Scouting trips a year that cost nothing. */
export const scoutsIn = (l: Levels) => Math.ceil(l.scouting / 2) + (l.scouting > 0 ? 1 : 0);
/** Multiplies how far off a scout's guess can be. */
export const sharpOf = (l: Levels) => 1 - 0.07 * l.scouting;
export const CATALOGUE_AT = 5, SPREAD_AT = 8;
export const SEASON_HEALS_AT = 7;
export const PAIRS_AT = 5;
/** How far training can take an ability, where 1 is the horse's natural best. A great track takes young horses up to two points past it. */
export const reachOf = (l: Levels, age: number) => (l.track >= 9 && age <= 3 ? 1.25 : 1);

/** What every level adds, as it stands at this level. */
export function gives(b: Building, level: number): string {
  const n = level - 1;
  return b === 'racing' ? `Races tire your horses ${n * 4}% less` : b === 'breeding' ? `Foals are born ${n * 8}% trained` : b === 'track' ? `Training counts for ${n * 6}% more` : b === 'vet' ? `Horses recover ${level * 5}% faster` : b === 'bunkhouse' ? `People ask ${level * 3}% less, and warm to you ${level * 10}% faster` : b === 'office' ? `Sponsors pay ${level * 15}% more` : `${scoutsIn({ ...START, scouting: level })} free reports a year, and guesses ${level * 7}% closer`;
}
/** The big steps, by level. */
export const STEPS: Record<Building, Record<number, string>> = {
  racing: { 2: 'A 5th racing stall', 4: 'A 6th racing stall', 7: 'A 7th racing stall', 10: 'An 8th racing stall' },
  breeding: { 3: 'A 3rd breeding stall', 6: 'A 4th breeding stall', 8: 'Each stallion takes 5 outside mares a year, not 3' },
  track: { 5: 'Horses work on two abilities at once', 9: 'Horses of 2 and 3 can train a little past their natural best' },
  vet: { 1: 'Vet bills are halved, and you see condition as a number', 3: 'You see sore legs before they get bad', 7: 'A season injury heals in three weeks' },
  scouting: { 5: 'Reports on every horse in the auction, and you always hear who is watching you', 8: 'Reports say what a horse passes on to its foals' },
  bunkhouse: { 4: 'Room for a second jockey, so your best two horses both have one', 7: 'You hear about the best newcomer first, and they sign with you if you meet their price' }, 
  office: { 3: 'Horses you sell on the spot fetch 70% of their worth, not 60%', 6: 'Once a year, add half again to the purse of a main race' },
};
