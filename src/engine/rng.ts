// A small seeded random number generator. The seed lives in the game state, so the same
// state plus the same actions always produce the same game: replays, tests and bots stay exact.

/** One step of mulberry32. Returns a float in [0, 1) and the next seed. */
export function nextRandom(seed: number): { value: number; seed: number } {
  let t = (seed + 0x6d2b79f5) | 0;
  const next = t;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return { value, seed: next };
}

export function rollDie(seed: number): { die: number; seed: number } {
  const r = nextRandom(seed);
  return { die: 1 + Math.floor(r.value * 6), seed: r.seed };
}
