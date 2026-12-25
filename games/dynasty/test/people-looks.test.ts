import { describe, expect, it } from 'vitest';
import { anyone, born, CHOICES, lookFrom, PARTS } from '../src/engine/avatar';
import { WOMEN } from '../src/engine/peopleNames';
import { LONGEST_STABLE, newStableName } from '../src/engine/stableNames';
import { COLORS, colors, mainOf, MAINS, wearable, wearing } from '../src/tv/looks';

describe('how people look', () => {
  it('is always something that can be drawn, and always the same for the same person', () => {
    for (let i = 0; i < 300; i++) {
      const who = born(`p${i}`, i % 2 ? 'Loretta' : 'Clay', (['owner', 'trainer', 'jockey'] as const)[i % 3]!);
      expect(lookFrom(who)).toEqual(who);
      expect(born(`p${i}`, i % 2 ? 'Loretta' : 'Clay', (['owner', 'trainer', 'jockey'] as const)[i % 3]!)).toEqual(who);
    }
    expect(lookFrom(anyone(() => 0.999))).toEqual(Object.fromEntries(PARTS.map((k) => [k, CHOICES[k] - 1])));
  });
  it('gives no woman a beard she did not choose', () => {
    for (const first of WOMEN) for (let i = 0; i < 20; i++) expect([4, 5, 6]).not.toContain(born(`${first}${i}`, first, 'trainer').extra);
  });
  it('turns away anything a phone should not send', () => {
    const fine = anyone(() => 0);
    for (const bad of [null, 'hat', {}, { ...fine, hat: 99 }, { ...fine, skin: -1 }, { ...fine, wear: 1.5 }, { ...fine, hair: '2' }]) expect(lookFrom(bad)).toBeNull();
    expect(lookFrom({ ...fine, more: 'junk' })).toEqual(fine);
  });
});

describe('stable names', () => {
  it('fit on every screen and never repeat one at the table', () => {
    let n = 5;
    const chance = () => (n = (n * 16807) % 2147483647) / 2147483647, taken: string[] = [];
    for (let i = 0; i < 200; i++) taken.push(newStableName(chance, taken));
    expect(new Set(taken).size).toBe(200);
    for (const name of taken) expect(name.length).toBeLessThanOrEqual(LONGEST_STABLE);
  });
});

describe('stable colors', () => {
  it('start every stable in a different main color', () => {
    expect(new Set(COLORS.map(mainOf)).size).toBe(Object.keys(MAINS).length);
    expect(COLORS.every(wearable)).toBe(true);
  });
  it('still read the single words older saves use', () => {
    for (const main of ['green', 'blue', 'red', 'purple', 'orange', 'aqua', 'yellow', 'white']) expect(colors(main).main).toBe(MAINS[main]);
  });
  it('turn away colors nobody can wear', () => {
    expect(wearable(wearing('pink', 'navy', 'quarters'))).toBe(true);
    for (const bad of [undefined, 'pink', 'pink_navy', 'pink_navy_dots', 'mauve_navy_sash', 'pink_navy_sash_x', 'toString_navy_sash']) expect(wearable(bad)).toBe(false);
  });
});
