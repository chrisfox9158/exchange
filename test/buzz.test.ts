import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from '../src/engine/config';
import { createGame } from '../src/engine/game';
import { waitingOn } from '../src/app/phone/buzz';

describe('phone buzz', () => {
  const game = () => createGame([{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }], 3, DEFAULT_CONFIG);

  it('wants you only when the game is waiting on you', () => {
    const s = game();
    const cur = s.turnOrder[s.current]!;
    const other = s.turnOrder.find((id) => id !== cur)!;
    expect(waitingOn(s, cur)).toHaveLength(1);
    expect(waitingOn(s, other)).toEqual([]);
  });

  it('buzzes once when an auction opens, not again for each bid', () => {
    const s = game();
    s.phase = { kind: 'auction', item: { kind: 'lot', lotId: 'LOT:NEON-E-1' }, highBid: 0, highBidder: null, opening: 50 } as never;
    const first = waitingOn(s, 'b');
    s.phase = { ...(s.phase as object), highBid: 80, highBidder: 'c' } as never;
    expect(waitingOn(s, 'b')).toEqual(first);
  });
});
