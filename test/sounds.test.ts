import { describe, expect, it } from 'vitest';
import { Host, TIMING } from '../src/app/host';
import { DICE_LAND_MS } from '../src/app/sound';

describe('TV sounds', () => {
  it('times the dice so the last knock lands as the dice on screen stop', () => {
    const host = Host.start([{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }], 5);
    const first = host.current.state.turnOrder[host.current.state.current]!;
    expect(host.dispatch({ type: 'roll', player: first }, first)).toBeNull();
    const { show } = host.current;
    const dice = show.sounds!.find((s) => s.cue === 'dice')!;
    expect(dice.at + DICE_LAND_MS).toBe(show.dice!.at + TIMING.diceMs);
    host.dispose();
  });
});
