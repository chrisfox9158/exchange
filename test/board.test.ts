import { describe, expect, it } from 'vitest';
import { buildBoard, EXCHANGE_ID, getSquare, isOnExchange, lotsInDistrict, type Square } from '../src/engine/board';
import { COMPANIES } from '../src/engine/companies';
import { moveOptions } from '../src/engine/movement';

const board = buildBoard();
const all = [...board.squares.values()];
const ofKind = (k: Square['kind']) => all.filter((s) => s.kind === k);

describe('board layout', () => {
  it('has the squares the rules describe', () => {
    expect(ofKind('exchange')).toHaveLength(1);
    expect(ofKind('hq')).toHaveLength(8);
    expect(ofKind('zone')).toHaveLength(8);
    expect(ofKind('special')).toHaveLength(12);
    expect(ofKind('lot')).toHaveLength(60);
  });

  it('splits the specials into 8 Daily Report and 4 Newsflash! squares', () => {
    const decks = ofKind('special').map((s) => (s.kind === 'special' ? s.deck : ''));
    expect(decks.filter((d) => d === 'daily')).toHaveLength(8);
    expect(decks.filter((d) => d === 'newsflash')).toHaveLength(4);
  });

  it('gives corner districts 6 lots and edge districts 9, two or three of each price tier per street', () => {
    for (const c of COMPANIES) {
      const lots = lotsInDistrict(board, c.ticker);
      const streets = c.tier === 'corner' ? 2 : 3;
      expect(lots).toHaveLength(streets * 3);
      for (const tier of [1, 2, 3]) {
        expect(lots.filter((l) => l.priceTier === tier)).toHaveLength(streets);
      }
    }
  });

  it('names every lot uniquely', () => {
    const names = ofKind('lot').map((s) => s.name);
    expect(new Set(names).size).toBe(60);
  });

  it('connects corners to 2 streets, edges to 3, the Exchange to 4', () => {
    for (const c of COMPANIES) {
      expect(getSquare(board, `HQ:${c.ticker}`).neighbors).toHaveLength(c.tier === 'corner' ? 2 : 3);
    }
    expect(getSquare(board, EXCHANGE_ID).neighbors).toHaveLength(4);
    for (const s of all) if (s.kind !== 'hq' && s.kind !== 'exchange') expect(s.neighbors).toHaveLength(2);
  });

  it('puts tier 1 next to the HQ and tier 3 next to the special square', () => {
    const hq = getSquare(board, 'HQ:MRDN');
    const first = getSquare(board, hq.neighbors.find((n) => n.startsWith('LOT:MRDN-E'))!);
    expect(first.name).toBe('Teller Lane');
    const reserve = getSquare(board, 'LOT:MRDN-E-3');
    expect(reserve.name).toBe('Reserve Avenue');
    expect(reserve.neighbors.some((n) => getSquare(board, n).kind === 'special')).toBe(true);
  });

  it('treats the center tile and the zone squares as the Exchange', () => {
    expect(isOnExchange(board, EXCHANGE_ID)).toBe(true);
    expect(isOnExchange(board, 'ZONE:Opening Bell')).toBe(true);
    expect(isOnExchange(board, 'LOT:BKFL-S-3')).toBe(false);
  });
});

describe('movement', () => {
  it('opens all four arms on the first move from the Exchange', () => {
    const opts = moveOptions(board, EXCHANGE_ID, null, 1);
    expect(opts.map((o) => o.to).sort()).toEqual(
      ['ZONE:Blue Chip', 'ZONE:Closing Bell', 'ZONE:Margin Call', 'ZONE:Ticker Tape'].sort(),
    );
  });

  it('reaches each edge HQ exactly on a 7 from the Exchange', () => {
    const opts = moveOptions(board, EXCHANGE_ID, null, 7);
    expect(opts.map((o) => o.to).sort()).toEqual(['HQ:BKFL', 'HQ:NEON', 'HQ:NVCR', 'HQ:STCR']);
  });

  it('never steps straight back', () => {
    const opts = moveOptions(board, 'LOT:MRDN-E-2', 'LOT:MRDN-E-1', 1);
    expect(opts.map((o) => o.to)).toEqual(['LOT:MRDN-E-3']);
  });

  it('branches at an intersection passed mid-move', () => {
    // Heading east from Reserve Avenue, a 6 passes Blackflame's HQ on step 5,
    // then turns either east (Flare Alley) or south toward the Exchange (Crude Way).
    const opts = moveOptions(board, 'LOT:MRDN-E-3', 'LOT:MRDN-E-2', 6);
    expect(opts.map((o) => o.to).sort()).toEqual(['LOT:BKFL-E-1', 'LOT:BKFL-S-1']);
    expect(opts.map((o) => getSquare(board, o.to).name).sort()).toEqual(['Crude Way', 'Flare Alley']);
    for (const o of opts) expect(o.path).toContain('HQ:BKFL');
  });

  it('never offers the same destination twice for any roll from any square', () => {
    for (const s of all) {
      for (let roll = 2; roll <= 12; roll++) {
        const ends = moveOptions(board, s.id, null, roll).map((o) => o.to);
        expect(new Set(ends).size).toBe(ends.length);
      }
    }
  });
});
