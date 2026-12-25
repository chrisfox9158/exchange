// A small stock of runners for the race test. The real name generators come later.
import type { Horse, Quirk, Style, Temper } from './horse';
import { nextRandom } from '@shared/rng';

export const PLAIN = ['Iron Hymn', 'Harbor Tax', 'Second Sunday', 'Mister Vale', 'Fair Warning', 'Dry County', 'Long Division', 'Marshal Law', 'Proper Notice', 'Quiet Majority', 'Courthouse Steps', 'Sworn Statement', 'North Parish', 'Past Meridian', 'Old Receipts', 'Cold Harbor Road', 'Tin Roof Sermon', 'Gentle Protest', 'Winter Wheat', 'Ledger Domain'];
export const JOKES = ['Askyourmother', 'Checksinthemail', 'Fourth Mortgage', 'Whose Idea Was It', 'Nobodyhomebutme', 'Notmymeridian', 'Ride Me Later', 'Harder Than I Look'];
const TEMPERS: Temper[] = ['calm', 'calm', 'fiery', 'stubborn', 'timid', 'bold'];
const QUIRKS: Quirk[] = ['quick', 'slow', 'railshy', 'corners', 'company', 'idles', 'kickback', 'settles'];
const STYLES: Style[] = ['front', 'front', 'stalker', 'stalker', 'midpack', 'midpack', 'closer', 'closer'];

export const STYLE_NAMES: Record<Style, string> = { front: 'Front-runner', stalker: 'Stalker', midpack: 'Midpack', closer: 'Closer' };

/** Horses a player can pick from in the race test: close in total, different in how they win. All are a cut above the field, so they usually start among the favorites. */
export const PICKS: Horse[] = [
  { name: 'Paper Moon', owner: null, style: 'front', speed: 83, accel: 84, stamina: 79, strength: 70, heart: 78, temper: 'fiery', wet: 0, quirks: ['quick'], seasoning: 0.4, jockey: 78 },
  { name: 'Copper Penny', owner: null, style: 'stalker', speed: 82, accel: 77, stamina: 80, strength: 78, heart: 75, temper: 'calm', wet: 0.6, quirks: [], seasoning: 0.4, jockey: 78 },
  { name: 'Slow Dance', owner: null, style: 'midpack', speed: 80, accel: 74, stamina: 81, strength: 80, heart: 76, temper: 'bold', wet: 0.2, quirks: ['corners'], seasoning: 0.4, jockey: 78 },
  { name: 'Last Call', owner: null, style: 'closer', speed: 84, accel: 72, stamina: 84, strength: 72, heart: 84, temper: 'stubborn', wet: -0.6, quirks: ['company'], seasoning: 0.4, jockey: 78 },
];

/** Fills the gate around the players: styles spread out, abilities close, one name in eight a joke. */
export function fillField(players: Horse[], seed: number): { field: Horse[]; seed: number } {
  let s = seed;
  const rnd = () => {
    const r = nextRandom(s);
    s = r.seed;
    return r.value;
  };
  const take = <T>(from: T[]): T => from.splice(Math.floor(rnd() * from.length), 1)[0]!;
  const one = <T>(from: T[]): T => from[Math.floor(rnd() * from.length)]!;
  const plain = [...PLAIN];
  const jokes = [...JOKES];
  const styles = [...STYLES];
  for (const p of players) {
    const i = styles.indexOf(p.style);
    styles.splice(i < 0 ? 0 : i, 1);
  }
  const field: Horse[] = [...players];
  while (field.length < 8) {
    const about = (mid: number) => Math.round(mid + (rnd() + rnd() - 1) * 11);
    field.push({ name: rnd() < 0.125 ? take(jokes) : take(plain), owner: null, style: take(styles), speed: about(77.5), accel: about(76), stamina: about(77.5), strength: about(75), heart: about(75), jockey: about(76), temper: one(TEMPERS), wet: Math.round((rnd() + rnd() - 1) * 100) / 100, quirks: rnd() < 0.45 ? [one(QUIRKS)] : [], seasoning: Math.round(rnd() * 80) / 100 });
  }
  // Draw the gates.
  for (let i = field.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [field[i], field[j]] = [field[j]!, field[i]!];
  }
  return { field, seed: s };
}
