// How a horse's legs keep time with its speed. The picture and the hoofbeats both use this, so they always agree.
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const ease = (x: number) => x * x * (3 - 2 * x);

/** Full strides a second at a speed in metres a second. Slow, heavy bounds out of the gate build to about
 *  two and a half strides a second flat out, which is what real racehorses manage. */
export const cadence = (v: number) => v / (4.6 + 2.55 * clamp01(v / 16) ** 0.7);

/** How much of the full gallop the legs show: 0 standing, 1 at full reach. */
export const reach = (v: number) => clamp01((v - 0.1) / 7);

/** The jump out of the gate: 0 at rest, 1 as the hindquarters drive, and gone once the horse is galloping. */
export const launch = (v: number) => ease(clamp01(v / 1.6)) * (1 - ease(clamp01((v - 2.5) / 8)));
