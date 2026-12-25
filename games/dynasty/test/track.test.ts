import { describe, expect, it } from 'vitest';
import { CIRCUIT, layoutOf } from '../src/engine/circuit';
import { FURLONG, ground, layoutFor, MILE, miles, OFF_RAIL, SHAPES, wide } from '../src/engine/track';

const FT = 0.3048;

describe('track shapes', () => {
  it('measures a true lap on every shape', () => {
    for (const shape of Object.values(SHAPES)) {
      const l = layoutFor(shape, MILE);
      expect(2 * l.straight + 2 * l.turn).toBeCloseTo(shape.lap, 6);
      let run = 0;
      let a = ground(l, 0, OFF_RAIL);
      for (let u = 1; u <= Math.round(shape.lap); u++) {
        const b = ground(l, (u / Math.round(shape.lap)) * shape.lap, OFF_RAIL);
        run += Math.hypot(b.x - a.x, b.z - a.z);
        a = b;
      }
      expect(run).toBeCloseTo(shape.lap, 0);
    }
  });

  it('puts the six-furlong start where Lone Star Park says it is: 1,690 feet before the turn', () => {
    const l = layoutFor(SHAPES.standard, 6 * FURLONG);
    const toTurn = l.distance - l.shape.home - l.turn;
    expect(Math.abs(toTurn / FT - 1690)).toBeLessThan(15);
    expect(l.turns).toBe(1);
    expect(l.chuteLength).toBeGreaterThan(100);
  });

  it('starts every race on a straight and never jumps along the way', () => {
    for (const m of CIRCUIT) {
      const l = layoutOf(m.id);
      expect(ground(l, -l.distance, 3).curve, m.track).toBe(0);
      expect(ground(l, 0, OFF_RAIL).x).toBeCloseTo(0, 6);
      for (const lane of [1, 8]) {
        let a = ground(l, -l.distance - 5, lane);
        for (let u = -l.distance - 4; u < 200; u++) {
          const b = ground(l, u, lane);
          const step = Math.hypot(b.x - a.x, b.z - a.z);
          expect(step, `${m.track} at ${u}`).toBeGreaterThan(0.9);
          expect(step, `${m.track} at ${u}`).toBeLessThan(wide(1 / l.radius, lane) + 0.05);
          a = b;
        }
      }
    }
  });

  it('counts the turns horses really run', () => {
    expect(CIRCUIT.map((m) => layoutOf(m.id).turns)).toEqual([1, 2, 2, 2, 2, 2]);
    expect(layoutOf('empire').chuteJoins).toBeNull(); // once round a mile and a half starts at the wire
    expect(layoutOf('magnolia').chuteLength).toBeCloseTo(1.25 * MILE - MILE - 1234.5 * FT, 3);
  });

  it('makes the outside path longer on turns only', () => {
    const l = layoutOf('grange');
    // One path wider costs about four metres a turn.
    expect((wide(1 / l.radius, OFF_RAIL + 1.25) - 1) * l.turn).toBeCloseTo(Math.PI * 1.25, 6);
    expect(wide(0, 12)).toBe(1);
  });

  it('names distances the American way', () => {
    expect(miles(1.25 * MILE)).toBe('1 1/4 miles');
    expect(miles(MILE)).toBe('1 mile');
    expect(miles(0.375 * MILE)).toBe('3/8 mile');
  });
});
