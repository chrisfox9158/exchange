// What a breeder can see of a stallion: fair evidence, always the same, and never his genes.
import { describe, expect, it } from 'vitest';
import { newSires, type Sire } from '../src/engine/generator';
import { ABILITIES } from '../src/engine/horse';
import { career, foalsOf, likely, spread, TIERS } from '../src/engine/prospect';
import { abilitiesNow, breed, ceiling, tierOf } from '../src/engine/life';
import { newHorse } from '../src/engine/generator';

const many = (seed: number) => Array.from({ length: 12 }, (_, i) => newSires({ seed: seed + i * 99 })).flat();
const foals = (s: Sire) => foalsOf({ sires: [s], horses: {} }, s.id);

describe('a stallion’s foals', () => {
  it('are the same every time anyone looks', () => {
    for (const s of many(3).slice(0, 8)) {
      expect(foals(s)).toEqual(foals(s));
      expect(career(s)).toEqual(career(s));
    }
  });
  it('are all counted once', () => {
    for (const s of many(4)) for (const k of ABILITIES) expect(spread(foals(s), k).reduce((a, b) => a + b, 0)).toBe(foals(s).length);
  });
  it('are better in what he is known for', () => {
    let known = 0, other = 0, n = 0, m = 0;
    for (const s of many(5)) for (const f of foals(s)) for (const k of ABILITIES) if (s.known.includes(k)) { known += f.points[k]; n++; } else { other += f.points[k]; m++; }
    expect(known / n - other / m).toBeGreaterThan(2);
  });
  it('make a fair guess at the next one, though not a sure one', () => {
    let hit = 0, all = 0;
    const d = { seed: 77 };
    for (const s of many(6)) {
      const mare = newHorse(d, [s], new Set(), { age: 4, sex: 'filly' }).life, now = abilitiesNow(mare);
      for (let i = 0; i < 20; i++) {
        const { genes, seed } = breed(s.genes, mare.genes, d.seed);
        d.seed = seed;
        for (const k of ABILITIES) {
          const [low, high] = likely(foals(s), mare, now, k), at = TIERS.indexOf(tierOf(ceiling(genes)[k] - 3, 4));
          all++;
          if (at >= TIERS.indexOf(low) && at <= TIERS.indexOf(high)) hit++;
        }
      }
    }
    expect(hit / all).toBeGreaterThan(0.65);
    expect(hit / all).toBeLessThan(0.95);
  });
});
