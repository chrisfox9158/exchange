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

  it('never reuses a sound number, even after a quiet stretch clears the list', () => {
    const host = Host.start([{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }], 5);
    const ids: number[] = [];
    const realNow = Date.now;
    let clock = realNow();
    Date.now = () => clock;
    try {
      for (let turn = 0; turn < 6; turn++) {
        const s = host.current.state;
        const who = s.turnOrder[s.current]!;
        if (s.phase.kind !== 'roll') host.dispatch({ type: 'skipTurn' }, 'host');
        const p = host.current.state.turnOrder[host.current.state.current]!;
        host.dispatch({ type: 'roll', player: p }, p);
        ids.push(...(host.current.show.sounds ?? []).filter((x) => x.cue === 'dice').map((x) => x.id));
        clock += 60000; // long enough for every old sound to drop off
        host.dispatch({ type: 'skipTurn' }, 'host');
        void who;
      }
    } finally {
      Date.now = realNow;
      host.dispose();
    }
    const dice = [...new Set(ids)];
    expect(dice.length).toBeGreaterThanOrEqual(6);
    expect(dice).toEqual([...dice].sort((x, y) => x - y));
  });
});

describe('reading pace', () => {
  it('stretches the pauses meant for reading when relaxed', async () => {
    const { stretchFor } = await import('../src/app/host');
    const host = Host.start([{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }], 5);
    host.setReading('relaxed');
    expect(host.current.show.reading).toBe('relaxed');
    expect(stretchFor('relaxed')).toBeGreaterThan(stretchFor('normal'));
    host.dispose();
  });
});
