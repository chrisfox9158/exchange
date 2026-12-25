import { describe, expect, it } from 'vitest';
import { runRace } from '../src/bots/run';
import { CIRCUIT, layoutOf } from '../src/engine/circuit';
import { fillField } from '../src/engine/names';
import { odds, predict } from '../src/engine/predict';

describe('the prediction engine', () => {
  it('is only numbers: same field, same answer, and the chances add up to one', () => {
    const { field } = fillField([], 5);
    const a = predict(field, layoutOf('empire'));
    expect(predict(field, layoutOf('empire'))).toEqual(a);
    expect(a.reduce((x, f) => x + f.chance, 0)).toBeCloseTo(1, 6);
    const better = field.map((h, i) => (i === 3 ? { ...h, speed: h.speed + 6 } : h));
    expect(predict(better, layoutOf('empire'))[3]!.chance).toBeGreaterThan(a[3]!.chance);
  });

  it('writes odds the way a track board does', () => {
    expect([0.5, 0.29, 0.2, 0.1, 0.02].map(odds)).toEqual(['1-1', '5-2', '4-1', '9-1', '50-1']);
  });

  it('is right about as often as real favorites are, and no gate is hopeless', () => {
    const n = 180;
    let wins = 0;
    let board = 0;
    let said = 0;
    let outside = 0;
    for (let i = 0; i < n; i++) {
      const m = CIRCUIT[i % 6]!;
      const { field } = fillField([], i * 613 + 11);
      const f = predict(field, layoutOf(m.id));
      const best = f.reduce((b, x, g) => (x.chance > f[b]!.chance ? g : b), 0);
      const { places } = runRace(m.id, field, i * 47 + 3);
      wins += +(places[best] === 1);
      board += +(places[best]! <= 3);
      said += f[best]!.chance;
      outside += +(places.indexOf(1) >= 4);
    }
    expect(wins / n).toBeGreaterThan(0.29);
    expect(wins / n).toBeLessThan(0.47);
    expect(board / n).toBeGreaterThan(0.62);
    expect(Math.abs(said / n - wins / n)).toBeLessThan(0.1);
    expect(outside / n).toBeGreaterThan(0.28);
  }, 60_000);
});
