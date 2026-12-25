/** A steady pseudo-random number for a given input: scenery never moves between frames. */
export const rnd = (n: number): number => {
  const h = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return h - Math.floor(h);
};
