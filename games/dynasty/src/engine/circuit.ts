// The six host tracks and the main race each one stages. Looks live in src/tv/themes.ts.
import { FURLONG, layoutFor, MILE, SHAPES, type Layout, type TrackShape } from './track';

export type TrackId = 'grange' | 'magnolia' | 'tidewater' | 'empire' | 'pinelake' | 'sierra';

export interface Meeting {
  id: TrackId;
  track: string;
  place: string;
  race: string;
  distance: number;
  shape: TrackShape;
  turf?: boolean;
}

export const CIRCUIT: Meeting[] = [
  { id: 'grange', track: 'Grange Park', place: 'Grain country, early spring', race: 'The Seed Money Stakes', distance: 6 * FURLONG, shape: SHAPES.standard },
  { id: 'magnolia', track: 'Magnolia Downs', place: 'The river South, first week of May', race: 'The Magnolia Derby', distance: 1.25 * MILE, shape: SHAPES.longStretch },
  { id: 'tidewater', track: 'Tidewater Course', place: 'A working harbor, hazy morning', race: 'The Tidewater', distance: (1 + 3 / 16) * MILE, shape: SHAPES.narrow },
  { id: 'empire', track: 'Empire Park', place: 'Edge of the big city, evening', race: 'The Empire', distance: 1.5 * MILE, shape: SHAPES.grand },
  { id: 'pinelake', track: 'Pine Lake', place: 'Mountain resort, high summer', race: 'The Boathouse Mile', distance: MILE, shape: SHAPES.standard, turf: true },
  { id: 'sierra', track: 'Sierra Rosa', place: 'Desert foothills, sunset', race: 'The Championship', distance: 1.25 * MILE, shape: SHAPES.shortStretch },
];

export const meeting = (id: TrackId): Meeting => CIRCUIT.find((m) => m.id === id)!;
export const layoutOf = (id: TrackId): Layout => {
  const m = meeting(id);
  return layoutFor(m.shape, m.distance);
};
