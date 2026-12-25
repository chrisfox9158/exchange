// The eight companies and the streets and lots of their districts.
// Positions use a 3×3 grid of intersections: x runs left→right, y runs top→bottom.
// (1,1) is the Exchange; the other eight intersections are company HQs.

export type Ticker = 'MRDN' | 'CSCD' | 'HVST' | 'ASTN' | 'BKFL' | 'NVCR' | 'STCR' | 'NEON';
export type Tier = 'corner' | 'edge';
export type Direction = 'N' | 'E' | 'S' | 'W';

/** The eight sectors. Each company starts in one; a takeover hands the target's sectors to the acquirer. */
export type Sector = 'banking' | 'utilities' | 'agriculture' | 'healthcare' | 'energy' | 'technology' | 'mining' | 'media';

export const SECTOR_NAMES: Record<Sector, string> = {
  banking: 'Banking',
  utilities: 'Utilities',
  agriculture: 'Agriculture',
  healthcare: 'Healthcare',
  energy: 'Energy',
  technology: 'Technology',
  mining: 'Mining',
  media: 'Media',
};

export interface Company {
  ticker: Ticker;
  name: string;
  /** The sector it starts in. */
  sector: Sector;
  color: string;
  tier: Tier;
  hq: readonly [number, number];
}

export const COMPANIES: readonly Company[] = [
  { ticker: 'MRDN', name: 'Meridian', sector: 'banking', color: '#2B4C7E', tier: 'corner', hq: [0, 0] },
  { ticker: 'CSCD', name: 'Cascade', sector: 'utilities', color: '#2A8C8C', tier: 'corner', hq: [2, 0] },
  { ticker: 'HVST', name: 'Harvest', sector: 'agriculture', color: '#3E7D4F', tier: 'corner', hq: [2, 2] },
  { ticker: 'ASTN', name: 'Asterion', sector: 'healthcare', color: '#7A4A8C', tier: 'corner', hq: [0, 2] },
  { ticker: 'BKFL', name: 'Blackflame', sector: 'energy', color: '#E07B2E', tier: 'edge', hq: [1, 0] },
  { ticker: 'NVCR', name: 'Novacore', sector: 'technology', color: '#B83A3A', tier: 'edge', hq: [2, 1] },
  { ticker: 'STCR', name: 'Stonecrest', sector: 'mining', color: '#D9A520', tier: 'edge', hq: [1, 2] },
  { ticker: 'NEON', name: 'Neon', sector: 'media', color: '#D2668F', tier: 'edge', hq: [0, 1] },
];

// Streets by district and the direction the street runs out from the HQ: the street's name and
// its three lots. Index 0 is tier 1 (next to the HQ, cheapest); index 2 is tier 3 (priciest).
// Some streets are worth more than others, like Monopoly's Boardwalk and Baltic: `value` scales
// the price of all three lots (and so their tolls and building costs). Treasury Row is the prize.
export const STREETS: Readonly<Record<string, { name: string; lots: readonly [string, string, string]; value?: number }>> = {
  'MRDN:E': { name: 'Ledger Street', lots: ['Pawn Shop', 'Savings Bank', 'Counting House'] },
  'MRDN:S': { name: 'Treasury Row', lots: ['Coin Exchange', 'The Mint', 'Federal Vault'], value: 1.5 },
  'CSCD:W': { name: 'Powerline Road', lots: ['Meter House', 'Substation', 'Power Plant'] },
  'CSCD:S': { name: 'Waterworks Way', lots: ['Pump House', 'Water Tower', 'Reservoir'] },
  'HVST:N': { name: 'Orchard Road', lots: ['Farm Stand', 'Apple Orchard', 'Grain Mill'] },
  'HVST:W': { name: 'Prairie Lane', lots: ['Hay Barn', 'Grain Silo', 'Cattle Ranch'], value: 0.8 },
  'ASTN:E': { name: 'Remedy Row', lots: ['Pharmacy', 'Walk-In Clinic', 'Research Lab'] },
  'ASTN:N': { name: 'Lifeline Avenue', lots: ['Dental Office', 'Medical Center', 'General Hospital'], value: 1.2 },
  'BKFL:W': { name: 'Wildcat Road', lots: ['Gas Station', 'Oil Derrick', 'Pipeline Depot'] },
  'BKFL:E': { name: 'Refinery Row', lots: ['Fuel Depot', 'Coal Yard', 'Oil Refinery'], value: 1.1 },
  'BKFL:S': { name: 'Gusher Lane', lots: ['Pump Jack', 'Storage Tanks', 'Oil Field'], value: 0.85 },
  'NVCR:N': { name: 'Circuit Avenue', lots: ['Repair Shop', 'Chip Foundry', 'Server Farm'] },
  'NVCR:S': { name: 'Byte Boulevard', lots: ['Arcade', 'Software House', 'Data Center'], value: 1.15 },
  'NVCR:W': { name: 'Startup Lane', lots: ['Garage Startup', 'Co-Working Loft', 'Tech Campus'], value: 0.9 },
  'STCR:E': { name: 'Quarry Road', lots: ['Gravel Pit', 'Stone Quarry', 'Ironworks'] },
  'STCR:W': { name: 'Smelter Street', lots: ['Ore Depot', 'Smelter', 'Copper Mine'], value: 0.85 },
  'STCR:N': { name: 'Prospector Trail', lots: ['Assay Office', 'Silver Mine', 'Gold Mine'], value: 1.1 },
  'NEON:S': { name: 'Studio Lane', lots: ['Print Shop', 'Radio Station', 'Film Studio'] },
  'NEON:N': { name: 'Marquee Avenue', lots: ['Box Office', 'Cinema', 'Concert Hall'] },
  'NEON:E': { name: 'Spotlight Avenue', lots: ['Newsstand', 'Playhouse', 'Grand Theater'], value: 1.3 },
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
