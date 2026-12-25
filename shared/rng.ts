// A small seeded random number generator (mulberry32). Keep the seed in the game state, so the
// same state plus the same actions always plays out the same way.

/** One step. Returns a float in [0, 1) and the next seed. */
export function nextRandom(seed: number): { value: number; seed: number } {
  let t = (seed + 0x6d2b79f5) | 0;
  const next = t;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return { value: ((t ^ (t >>> 14)) >>> 0) / 4294967296, seed: next };
}
