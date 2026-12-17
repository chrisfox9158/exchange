// The eight companies and the street names of their districts.
// Positions use a 3×3 grid of intersections: x runs left→right, y runs top→bottom.
// (1,1) is the Exchange; the other eight intersections are company HQs.

export type Ticker = 'MRDN' | 'CSGD' | 'GFHV' | 'ASTN' | 'BKFL' | 'NVCR' | 'STCR' | 'NEON';
export type Tier = 'corner' | 'edge';
export type Direction = 'N' | 'E' | 'S' | 'W';

export interface Company {
  ticker: Ticker;
  name: string;
  sector: string;
  color: string;
  tier: Tier;
  hq: readonly [number, number];
}

export const COMPANIES: readonly Company[] = [
  { ticker: 'MRDN', name: 'Meridian Trust', sector: 'Banking', color: '#2B4C7E', tier: 'corner', hq: [0, 0] },
  { ticker: 'CSGD', name: 'Cascade Grid', sector: 'Utilities', color: '#2A8C8C', tier: 'corner', hq: [2, 0] },
  { ticker: 'GFHV', name: 'Greenfield Harvest', sector: 'Agriculture', color: '#3E7D4F', tier: 'corner', hq: [2, 2] },
  { ticker: 'ASTN', name: 'Asterion Health', sector: 'Healthcare', color: '#7A4A8C', tier: 'corner', hq: [0, 2] },
  { ticker: 'BKFL', name: 'Blackflame Energy', sector: 'Oil and energy', color: '#E07B2E', tier: 'edge', hq: [1, 0] },
  { ticker: 'NVCR', name: 'Novacore', sector: 'Technology', color: '#B83A3A', tier: 'edge', hq: [2, 1] },
  { ticker: 'STCR', name: 'Stonecrest Minerals', sector: 'Mining and metals', color: '#D9A520', tier: 'edge', hq: [1, 2] },
  { ticker: 'NEON', name: 'Neon Palace', sector: 'Media and entertainment', color: '#D2668F', tier: 'edge', hq: [0, 1] },
];

// Street names by district and the direction the street runs out from the HQ.
// Index 0 is tier 1 (next to the HQ, cheapest); index 2 is tier 3 (farthest, priciest).
export const STREETS: Readonly<Record<string, readonly [string, string, string]>> = {
  'MRDN:E': ['Teller Lane', 'Ledger Street', 'Reserve Avenue'],
  'MRDN:S': ['Coin Alley', 'Vault Street', 'Treasury Boulevard'],
  'CSGD:W': ['Meter Lane', 'Pylon Street', 'Turbine Avenue'],
  'CSGD:S': ['Wellspring Lane', 'Aqueduct Street', 'Reservoir Boulevard'],
  'GFHV:N': ['Hayloft Lane', 'Orchard Street', 'Granary Avenue'],
  'GFHV:W': ['Seedling Lane', 'Silo Street', 'Harvest Boulevard'],
  'ASTN:E': ['Tonic Lane', 'Apothecary Street', 'Physician Avenue'],
  'ASTN:N': ['Remedy Lane', 'Clinic Street', 'Lifeline Boulevard'],
  'BKFL:W': ['Wildcat Lane', 'Derrick Street', 'Pipeline Avenue'],
  'BKFL:E': ['Flare Alley', 'Refinery Row', 'Petroleum Boulevard'],
  'BKFL:S': ['Crude Way', 'Gusher Street', 'Black Gold Boulevard'],
  'NVCR:N': ['Circuit Lane', 'Silicon Street', 'Processor Avenue'],
  'NVCR:S': ['Pixel Alley', 'Byte Row', 'Quantum Boulevard'],
  'NVCR:W': ['Startup Way', 'Server Street', 'Unicorn Boulevard'],
  'STCR:E': ['Pickaxe Lane', 'Quarry Street', 'Ironworks Avenue'],
  'STCR:W': ['Ore Cart Alley', 'Smelter Row', 'Copper Boulevard'],
  'STCR:N': ['Prospector Way', 'Nugget Street', 'Mother Lode Boulevard'],
  'NEON:S': ['Backlot Lane', 'Studio Street', 'Marquee Boulevard'],
  'NEON:N': ['Casting Alley', 'Box Office Row', 'Premiere Avenue'],
  'NEON:E': ['Spotlight Way', 'Headline Street', 'Red Carpet Boulevard'],
};

// The two Exchange-zone squares on each inner arm, keyed by the direction of the arm
// as seen from the center, listed from the special square in toward the center tile.
export const EXCHANGE_ARMS: Readonly<Record<Direction, readonly [string, string]>> = {
  N: ['Opening Bell', 'Ticker Tape'],
  E: ['Bull Run', 'Blue Chip'],
  S: ['Trading Post', 'Margin Call'],
  W: ['Bear Pit', 'Closing Bell'],
};

export function companyAt(x: number, y: number): Company | undefined {
  return COMPANIES.find((c) => c.hq[0] === x && c.hq[1] === y);
}
