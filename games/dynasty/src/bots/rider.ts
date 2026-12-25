// A bare-bones computer rider. It sees what a phone sees (a RideView) and answers with the same
// two things a phone can send: the reins, and the whip. It leaves the steering to its jockey.
import type { RideView, Style } from '../engine/race';

export interface RiderMood {
  /** Seconds after the gate that it cues the horse, or null to leave the break to the jockey. */
  jump: number | null;
  /** Metres from the wire where it first goes to the whip. */
  goes: number;
  /** Metres between uses. */
  every: number;
  settles: boolean;
  /** Whips it will use, out of six. Computers ride about as well as a typical person, so a table that skips riding a race loses nothing. */
  uses: number;
}

export function mood(style: Style, random: () => number): RiderMood {
  const late = { front: 300, stalker: 330, midpack: 350, closer: 370 }[style];
  return { jump: random() < 0.65 ? 0.05 + random() * 0.15 : null, goes: late + 40 + random() * 90, every: 38 + random() * 22, settles: random() < 0.3, uses: 4 + Math.floor(random() * 3) };
}

export function ride(v: RideView, m: RiderMood, style: Style): { reins: boolean; whip: boolean } {
  if (v.t < 1) return { reins: false, whip: m.jump !== null && v.me.broke === null && v.t >= m.jump && v.t < 0.3 };
  const used = 6 - v.me.whips;
  const whip = used < m.uses && !v.me.boxed && v.togo < m.goes - used * m.every && v.togo > 8;
  // Take a short hold down the middle of a long race while there is cover to sit in.
  const reins = m.settles && style !== 'front' && v.me.covered && v.togo > 700 && v.togo < 1000;
  return { reins, whip };
}
