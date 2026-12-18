// The board: a 2×2 grid of blocks. Nine intersections (eight HQs and the Exchange),
// twelve blocks of seven squares between them. The middle square of every block is a
// special square. On the four inner streets, the squares between the special square and
// the center belong to the Exchange zone, and the one touching the center is absorbed
// into the enlarged Exchange tile.

import { COMPANIES, EXCHANGE_ARMS, STREETS, companyAt, type Direction, type Ticker } from './companies';

export type Deck = 'daily' | 'newsflash';
export type PriceTier = 1 | 2 | 3;

interface SquareBase {
  id: string;
  name: string;
  /** Layout position in grid units (0–2 on each axis), for drawing the board. */
  x: number;
  y: number;
  /** Ids of the squares one step away. */
  neighbors: string[];
}

export interface ExchangeSquare extends SquareBase { kind: 'exchange' }
export interface ZoneSquare extends SquareBase { kind: 'zone' }
export interface HqSquare extends SquareBase { kind: 'hq'; company: Ticker }
/** `tag` tells the specials apart: "1"–"8" clockwise for The Daily Report, a compass point for Newsflash!. */
export interface SpecialSquare extends SquareBase { kind: 'special'; deck: Deck; tag: string }
export interface LotSquare extends SquareBase {
  kind: 'lot';
  /** The company whose district this lot sits in. */
  district: Ticker;
  /** 1 next to the HQ (cheapest) up to 3 at the front line (priciest). */
  priceTier: PriceTier;
  /** The block (street between two intersections) the lot sits on, e.g. "0,0-1,0". */
  block: string;
  /** The street the lot is on: its set of three, built up together. */
  street: string;
  /** How much more (or less) this street's land is worth than usual. */
  streetValue: number;
}

export type Square = ExchangeSquare | ZoneSquare | HqSquare | SpecialSquare | LotSquare;

export interface Board {
  squares: ReadonlyMap<string, Square>;
  exchangeId: string;
}

export const EXCHANGE_ID = 'EXCHANGE';

const hqId = (t: Ticker) => `HQ:${t}`;

function intersectionId(x: number, y: number): string {
  if (x === 1 && y === 1) return EXCHANGE_ID;
  const company = companyAt(x, y);
  if (!company) throw new Error(`No intersection at (${x}, ${y})`);
  return hqId(company.ticker);
}

/** Direction of travel from point a to an adjacent point b. */
function directionFrom(a: readonly [number, number], b: readonly [number, number]): Direction {
  if (b[0] > a[0]) return 'E';
  if (b[0] < a[0]) return 'W';
  return b[1] > a[1] ? 'S' : 'N';
}

export function buildBoard(): Board {
  const squares = new Map<string, Square>();
  const add = (s: Square) => {
    if (squares.has(s.id)) throw new Error(`Duplicate square id ${s.id}`);
    squares.set(s.id, s);
  };

  add({ id: EXCHANGE_ID, kind: 'exchange', name: 'The Exchange', x: 1, y: 1, neighbors: [] });
  for (const c of COMPANIES) {
    add({ id: hqId(c.ticker), kind: 'hq', company: c.ticker, name: `${c.name} HQ`, x: c.hq[0], y: c.hq[1], neighbors: [] });
  }

  // Every block runs from the lower-coordinate intersection (a) to the higher one (b).
  const blocks: Array<[[number, number], [number, number]]> = [];
  for (let y = 0; y <= 2; y++) for (let x = 0; x <= 1; x++) blocks.push([[x, y], [x + 1, y]]);
  for (let x = 0; x <= 2; x++) for (let y = 0; y <= 1; y++) blocks.push([[x, y], [x, y + 1]]);

  for (const [a, b] of blocks) {
    const isCenter = (p: [number, number]) => p[0] === 1 && p[1] === 1;
    const centerAtA = isCenter(a);
    const centerAtB = isCenter(b);
    const inner = centerAtA || centerAtB;
    const chain: string[] = [intersectionId(...a)];

    for (let k = 1; k <= 7; k++) {
      const x = a[0] + ((b[0] - a[0]) * k) / 8;
      const y = a[1] + ((b[1] - a[1]) * k) / 8;

      if (k === 4) {
        const id = `SPECIAL:${a.join(',')}-${b.join(',')}`;
        const deck: Deck = inner ? 'newsflash' : 'daily';
        add({ id, kind: 'special', deck, tag: '', name: '', x, y, neighbors: [] });
        chain.push(id);
        continue;
      }

      const onCenterSide = (centerAtB && k > 4) || (centerAtA && k < 4);
      if (onCenterSide) {
        // The square touching the center is part of the enlarged Exchange tile.
        if ((centerAtB && k === 7) || (centerAtA && k === 1)) continue;
        const arm = centerAtB ? directionFrom(b, a) : directionFrom(a, b);
        const outer = centerAtB ? k === 5 : k === 3; // the zone square next to the special square
        const name = EXCHANGE_ARMS[arm][outer ? 0 : 1];
        const id = `ZONE:${name}`;
        add({ id, kind: 'zone', name, x, y, neighbors: [] });
        chain.push(id);
        continue;
      }

      // A lot: it belongs to the district of whichever end of the block it sits nearer.
      const hqEnd = k < 4 ? a : b;
      const otherEnd = k < 4 ? b : a;
      const company = companyAt(...hqEnd);
      if (!company) throw new Error(`Lot at k=${k} has no HQ end`);
      const tier = (k < 4 ? k : 8 - k) as PriceTier;
      const dir = directionFrom(hqEnd, otherEnd);
      const street = STREETS[`${company.ticker}:${dir}`];
      if (!street) throw new Error(`No street names for ${company.ticker}:${dir}`);
      const name = street.lots[tier - 1]!;
      const id = `LOT:${company.ticker}-${dir}-${tier}`;
      add({ id, kind: 'lot', district: company.ticker, priceTier: tier, block: `${a.join(',')}-${b.join(',')}`, street: street.name, streetValue: street.value ?? 1, name, x, y, neighbors: [] });
      chain.push(id);
    }

    chain.push(intersectionId(...b));
    for (let i = 0; i + 1 < chain.length; i++) {
      squares.get(chain[i]!)!.neighbors.push(chain[i + 1]!);
      squares.get(chain[i + 1]!)!.neighbors.push(chain[i]!);
    }
  }

  nameSpecials(squares);
  return { squares, exchangeId: EXCHANGE_ID };
}

/**
 * Gives each special square a name of its own, so "go to The Daily Report" is never ambiguous:
 * The Daily Report No. 1 to No. 8 clockwise from the top left, and Newsflash! North, East, South, West.
 */
function nameSpecials(squares: Map<string, Square>) {
  const specials = [...squares.values()].filter((s): s is SpecialSquare => s.kind === 'special');
  const compass = (s: SpecialSquare) => (s.y < 1 ? 'North' : s.x > 1 ? 'East' : s.y > 1 ? 'South' : 'West');
  for (const s of specials.filter((s) => s.deck === 'newsflash')) {
    s.tag = compass(s)[0]!;
    s.name = `Newsflash! ${compass(s)}`;
  }
  // Clockwise around the center, starting with the top-left one.
  const start = Math.atan2(-1, -0.5);
  const turn = (s: SpecialSquare) => (Math.atan2(s.y - 1, s.x - 1) - start + 4 * Math.PI) % (2 * Math.PI);
  specials
    .filter((s) => s.deck === 'daily')
    .sort((a, b) => turn(a) - turn(b))
    .forEach((s, i) => {
      s.tag = String(i + 1);
      s.name = `The Daily Report No. ${i + 1}`;
    });
}

export function getSquare(board: Board, id: string): Square {
  const s = board.squares.get(id);
  if (!s) throw new Error(`Unknown square ${id}`);
  return s;
}

/** True for the center tile and the eight zone squares: anywhere a player counts as "on the Exchange". */
export function isOnExchange(board: Board, id: string): boolean {
  const kind = getSquare(board, id).kind;
  return kind === 'exchange' || kind === 'zone';
}

export function lotsInDistrict(board: Board, ticker: Ticker): LotSquare[] {
  return [...board.squares.values()].filter((s): s is LotSquare => s.kind === 'lot' && s.district === ticker);
}

/** The lots on a block, in order from its lower-coordinate end. */
export function lotsOnBlock(board: Board, block: string): LotSquare[] {
  return [...board.squares.values()].filter((s): s is LotSquare => s.kind === 'lot' && s.block === block);
}
