import { apply, newSeason, type Founder, type Season } from '../src/engine/season';

/** A new season with the first paper read, so it stands at the opening auction. */
export const opened = (founders: Founder[], seed: number): Season => apply(newSeason(founders, seed), { type: 'next' }).state;
