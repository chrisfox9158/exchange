// The year: the front page, Signing Day (from the second year), an auction, six weeks of ranch, entries, gate, race and results, then the ceremony.
// Every number about a race that isn't the race itself lives here: who may run, and what it pays.
import type { TrackId } from './circuit';
import { FURLONG, MILE } from './track';

export const FIRST_YEAR = 1990;
export const WEEKS = 6;
export const SEASONS = 10;

/** `signing` is when offers go in, and `signed` is when the TV tells who went where. */
/** `paper` is the front page that opens each year. */
export type Step = 'paper' | 'signing' | 'signed' | 'auction' | 'ranch' | 'prep' | 'gate' | 'race' | 'results' | 'ceremony';
/** `year` counts from 1. `week` is 0 before the first week and stays at 6 for the ceremony. */
export interface Moment {
  year: number;
  week: number;
  step: Step;
}
export const OPENING: Moment = { year: 1, week: 0, step: 'paper' };
export const STEP_NAMES: Record<Step, string> = { paper: 'The paper', signing: 'Signing Day', signed: 'Signing Day', auction: 'Auction', ranch: 'Ranch', prep: 'Entries', gate: 'The gate', race: 'Race', results: 'Results', ceremony: 'Ceremony' };
export const yearName = (year: number) => String(FIRST_YEAR + year - 1);

export function after({ year, week, step }: Moment): Moment {
  switch (step) {
    case 'paper': return { year, week: 0, step: year > 1 ? 'signing' : 'auction' };
    case 'signing': return { year, week: 0, step: 'signed' };
    case 'signed': return { year, week: 0, step: 'auction' };
    case 'auction': return { year, week: 1, step: 'ranch' };
    case 'ranch': return { year, week, step: 'prep' };
    case 'prep': return { year, week, step: 'gate' };
    case 'gate': return { year, week, step: 'race' };
    case 'race': return { year, week, step: 'results' };
    case 'results': return week < WEEKS ? { year, week: week + 1, step: 'ranch' } : { year, week, step: 'ceremony' };
    case 'ceremony': return { year: year + 1, week: 0, step: 'paper' };
  }
}

export type Slot = 'main' | 'minor';
export type Prize = 'minor' | 'main' | 'grand';
export interface RaceCard {
  name: string;
  track: TrackId;
  distance: number;
  turf: boolean;
  /** Youngest and oldest that may run. */
  ages: [number, number];
  purse: number;
  prize: Prize;
  /** One of the three that make the crown. */
  classic?: boolean;
  /** Every runner is for sale at this price. */
  claiming?: number;
}
const ANY = 99;
const on = (track: TrackId, name: string, distance: number, ages: [number, number], purse: number, prize: Prize, more: Partial<RaceCard> = {}): RaceCard => ({ track, name, distance, ages, purse, prize, turf: false, ...more });

/** Both races of each week share a track. All money is a starting point to test. */
export const CARDS: Record<Slot, RaceCard>[] = [
  { main: on('grange', 'The Seed Money Stakes', 6 * FURLONG, [3, ANY], 100_000, 'main'), minor: on('grange', 'The Furrow Stakes', 9 * FURLONG, [3, 3], 50_000, 'minor') },
  { main: on('magnolia', 'The Magnolia Derby', 1.25 * MILE, [3, 3], 500_000, 'grand', { classic: true }), minor: on('magnolia', 'The Old Ferry Handicap', MILE, [4, ANY], 60_000, 'minor') },
  { main: on('tidewater', 'The Tidewater', (1 + 3 / 16) * MILE, [3, 3], 400_000, 'grand', { classic: true }), minor: on('tidewater', 'The Dockside Claiming', 6 * FURLONG, [3, ANY], 40_000, 'minor', { claiming: 25_000 }) },
  { main: on('empire', 'The Empire', 1.5 * MILE, [3, 3], 500_000, 'grand', { classic: true }), minor: on('empire', 'The First Avenue Stakes', 6 * FURLONG, [2, 2], 50_000, 'minor') },
  { main: on('pinelake', 'The Boathouse Mile', MILE, [3, ANY], 150_000, 'main', { turf: true }), minor: on('pinelake', 'The Lantern Claiming', MILE, [3, ANY], 40_000, 'minor', { claiming: 25_000, turf: true }) },
  { main: on('sierra', 'The Championship', 1.25 * MILE, [3, ANY], 750_000, 'grand'), minor: on('sierra', 'The Juvenile Championship', 1.0625 * MILE, [2, 2], 150_000, 'minor') },
];
export const cardsOf = (week: number): Record<Slot, RaceCard> => CARDS[Math.min(Math.max(week, 1), WEEKS) - 1]!;

export function agesName([low, high]: [number, number]): string {
  return low === high ? `${low}-year-olds` : `${low} and up`;
}

/** Shares of the purse for the first five. */
export const SPLIT = [0.6, 0.2, 0.11, 0.06, 0.03];
export const ENTRY = 0.01;
/** Income tax: each rate covers what a stable made that year up to the next line. Everything it spent comes off first. */
export const BRACKETS: { from: number; rate: number }[] = [{ from: 0, rate: 0.1 }, { from: 100_000, rate: 0.2 }, { from: 400_000, rate: 0.3 }];
export const taxOn = (made: number) => Math.round(BRACKETS.reduce((n, { from, rate }, i) => n + Math.max(0, Math.min(made, BRACKETS[i + 1]?.from ?? Infinity) - from) * rate, 0));
/** Legend for the first three. */
export const LEGEND: Record<Prize, number[]> = { minor: [4, 1], main: [8, 3, 1], grand: [16, 7, 4] };
export const CROWN = 40;
