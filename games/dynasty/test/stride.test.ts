import { describe, expect, it } from 'vitest';
import { cadence, launch, reach } from '../src/tv/stride';

describe('the stride', () => {
  it('turns over slowly out of the gate and quickly at full speed, always rising with speed', () => {
    expect(cadence(4)).toBeLessThan(0.8);
    expect(cadence(17)).toBeGreaterThan(2.3);
    expect(cadence(17)).toBeLessThan(2.6);
    for (let v = 0.2; v < 20; v += 0.2) expect(cadence(v)).toBeGreaterThan(cadence(v - 0.2));
  });
  it('goes from standing, to the jump, to a gallop, without a step', () => {
    expect([launch(0), reach(0), launch(12), reach(12)]).toEqual([0, 0, 0, 1]);
    expect(launch(2)).toBeGreaterThan(0.9);
    for (let v = 0; v < 20; v += 0.1) expect(Math.abs(launch(v + 0.1) - launch(v))).toBeLessThan(0.12);
  });
});
