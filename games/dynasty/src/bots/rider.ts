// A bare-bones computer rider. It sees what a phone sees (a RideView) and answers with the same
// two things a phone can send: the reins, and the whip. It leaves the steering to its jockey.
import type { Horse } from '../engine/horse';
import { SETTLE, type RideView, type Style } from '../engine/race';

export interface RiderMood {
  /** Seconds after the gate that it cues the horse, or null to leave the break to the jockey. */
  jump: number;
  /** Seconds between its taps after that. */
  tap: number;
  /** Metres from the wire where it first goes to the whip. */
  goes: number;
  /** Metres between uses. */
  every: number;
  settles: boolean;
  /** Whips it will use, out of six. Computers ride about as well as a typical person, so a table that skips riding a race loses nothing. */
  uses: number;
}

export function mood({ style, temper }: Pick<Horse, 'style' | 'temper'>, random: () => number): RiderMood {
  const late = { front: 300, stalker: 330, midpack: 350, closer: 370 }[style];
  // A stubborn horse saves its best answers for last, and a fiery one is done after four.
  const spends = { calm: [4, 3], fiery: [4, 2], stubborn: [5, 2], timid: [4, 3], bold: [4, 3] }[temper];
  return { jump: 0.4 + random() * 0.5, tap: 0.25 + random() * 0.35, goes: late + 40 + random() * 90, every: 38 + random() * 22, settles: random() < 0.3, uses: spends[0]! + Math.floor(random() * spends[1]!) };
}

export function ride(v: RideView, m: RiderMood, style: Style): { reins: boolean; whip: boolean } {
  if (v.t < SETTLE) return { reins: false, whip: v.t >= m.jump && (v.me.broke === null || Math.floor(v.t / m.tap) !== Math.floor((v.t - 0.1) / m.tap)) };
  const used = 6 - v.me.whips;
  const whip = used < m.uses && !v.me.boxed && v.togo < m.goes - used * m.every && v.togo > 8;
  // Take a short hold down the middle of a long race while there is cover to sit in.
  const reins = m.settles && style !== 'front' && v.me.covered && v.togo > 700 && v.togo < 1000;
  return { reins, whip };
}
