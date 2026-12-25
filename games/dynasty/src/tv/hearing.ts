// What a horse sounds like from where the camera is: louder close up, quieter and duller far off,
// and to the side it is on in the picture. Zooming in brings a horse closer to the ear as well as to the eye.

export interface Heard {
  /** 0 to 1. */
  gain: number;
  /** -1 left to 1 right. */
  pan: number;
  /** Highest pitch that carries, in Hz. Distance takes the crispness off first. */
  crisp: number;
}

const NEAR = 7; // metres at which a horse is at full volume
const EYE = Math.tan((30 * Math.PI) / 360); // the zoom that counts as neither in nor out

/** `right`, `up` and `ahead` are the horse's place as the camera sees it, in metres; `fov` is in degrees. */
export function hear(right: number, up: number, ahead: number, fov: number): Heard {
  const far = Math.hypot(right, up, ahead);
  const zoom = Math.sqrt(EYE / Math.tan((fov * Math.PI) / 360));
  const feels = far / zoom;
  const gain = Math.min(1, (NEAR / Math.max(NEAR, feels)) ** 1.35);
  // Across the picture and a little past its edges, a horse moves fully from one speaker to the other.
  const edge = Math.tan((fov * Math.PI) / 360) * (16 / 9) * 1.25;
  const side = ahead > 0.1 ? right / ahead / edge : Math.sign(right);
  const pan = Math.max(-1, Math.min(1, side)) * 0.9;
  const behind = ahead < 0 ? 0.55 : 1;
  return { gain: gain * behind, pan, crisp: Math.max(500, 15000 * behind * Math.exp(-feels / 45)) };
}
