// One race, as pure rules: apply(state, action) → { state, events }. The clock moves only through
// 'tick' actions, so a race replays exactly from its seed and its inputs.
//
// Shape of a ride. Every horse starts with a full tank that empties exactly at the wire if it holds
// its own even pace. Speed costs steeply (the fourth power), so a small saving early buys a move
// late, but a horse has a top speed and anything saved beyond that is wasted. Reins save, cover
// behind another horse saves more, the rail is shorter, and the whip spends.

import { nextRandom } from '@shared/rng';
import { crowdHurts, DRY, FOOTING, onGround, sprayHurts, type Ground } from './conditions';
import { answer, type Abilities, type Horse, type Style } from './horse';
import { ground, wide, type Layout } from './track';

export const TICK = 1 / 30;
export const LENGTH = 2.45; // a horse, nose to tail, in metres
export const WHIPS = 6;
export const GATES = 8;
const BODY = 1.15; // side to side, with a little daylight
const RAIL = 0.95; // closest a horse can run to the rail
const POWER = 4;
const STING = 0.7; // metres a second, at the crack of a first whip
export const SAVE_UNTIL = 480; // metres from the wire where the whip stops costing extra
export const SETTLE = 4; // seconds after the horn before the whip counts, so tapping for speed is safe
export const MERCY = 0.25; // then taps do nothing for this long, so nobody mid-tap wastes a whip

/** The start. The horn comes without warning, and the sooner the first tap after it the better. Times
 *  are as the TV hears them, so each allows about a quarter second for the phone, the network and the
 *  TV's speakers on top of an ordinary reaction. */
export const REACT = { excellent: 0.5, great: 0.75, good: 1.1 };
const JUMP = 0.75; // m/s a perfect reaction is worth, fading to nothing by GONE
const GONE = 1.5;
const TAPS = 12; // taps after the first that still help, so a fast thumb is enough and a faster one is no better
const TAP = 0.04; // m/s each
const HOLD_LINE = 2; // seconds the jockey keeps a player's chosen path before steering again
/** The luck of the day, as a share of a horse's pace. With the luck of the trip, this is tuned so the
 *  favorite on the predicted odds wins about 38% of the time, as real favorites do. */
const LUCK = 0.0037;
const GATE = 0.0006; // pace allowed per gate outward, so an outside draw is a small handicap and not a lost race
const GROUND = 0.5; // share of the extra ground on a turn that a wide horse pays for
/** What a point of each ability is worth, as a share of a horse's even pace. Speed counts most in a
 *  sprint and wears off with distance (WEAR), as Stamina takes over. */
const PACE = { speed: 0.00074, stamina: 0.00078, accel: 0.00006, grit: 0.00016 };
const WEAR = 0.6;
/** What Agility does. A point is worth CORNER of a horse's pace on a 150 m turn, more on a tighter one and nothing
 *  on the straight; WIDE is how much less ground it loses out wide, and NIMBLE how much faster it changes lanes. */
const CORNER = 0.0004;
const WIDE = 0.015;
const NIMBLE = 0.014;
/** What a point of the jockey is worth. A great one makes a horse three points better at everything. */
const JOCKEY = 0.00026;
/** Their specialties: seconds at the gate, more from each whip, and the room they need. */
const JUMPS = 0.035;
const DRIVES = 1.25;
const THREADS = 0.76;
const RALLY = 0.0003; // extra pace a point of Grit above 60 finds in the last furlong
const DUEL = 0.0005; // and more with a rival alongside
const SPRAY = 0.02; // extra stamina spent with mud in the face
const CROWD = 0.03; // and in a tight pack
const SHY = 0.007; // pace a horse won't give while squeezed
const DRIVE_FROM = 560; // metres from the wire where jockeys ask for the rest

/** Whip timing: a marker runs round the whip button, and a tap while it crosses the green is worth
 *  a little more. All times are in seconds from when the marker starts. */
export interface Cue {
  id: number;
  start: number;
  lasts: number;
  /** The green, and the gold in the middle of it. */
  from: number;
  to: number;
  bestFrom: number;
  bestTo: number;
}
export type Timed = 'excellent' | 'great' | 'good' | 'miss';
/** What a whip does at each timing, as a share of an untimed one. */
export const TIMING: Record<Timed, number> = { excellent: 1.5, great: 1.2, good: 1, miss: 0.7 };
const CLOSE = 0.14; // seconds outside the green that still count as good
const GOLD = 0.36; // share of the green that is gold

export type { Horse, Style } from './horse';

export interface Runner extends Horse {
  /** Metres run from the gate along the measured path, and metres off the rail. */
  s: number;
  lane: number;
  v: number;
  side: number;
  tank: number;
  whips: number;
  /** What is left of the last whip's burst, 0 to 1, and how strong it was. */
  burst: number;
  sting: number;
  steer: -1 | 0 | 1;
  reins: boolean;
  /** Seconds since this player last pressed the pad. The jockey steers once it passes HOLD_LINE. */
  pad: number;
  /** What the last whip did, for as long as it is worth saying. */
  whipped: 'soon' | Timed | null;
  /** The timing prompt on this player's phone, and when the next may start. Null when prompts are off. */
  cue: Cue | null;
  nextCue: number | null;
  /** The first prompt has come, so the whip button is lit from here on. */
  lit: boolean;
  /** Pace for the day: this horse's even speed over this distance, in m/s. */
  even: number;
  top: number;
  leaves: number;
  /** How the player's first tap met the horn. Null until they tap. */
  broke: 'early' | 'excellent' | 'great' | 'good' | 'late' | null;
  /** Speed won by tapping at the start and not yet used, the taps counted, and when the last one was. */
  kick: number;
  taps: number;
  tapped: number;
  boxed: number;
  covered: boolean;
  /** Its abilities on today's ground. Everything in the race reads these. */
  able: Abilities;
  /** Mud and dirt hitting its face now, and the squeeze of the pack around it, each 0 to 1. */
  spray: number;
  crowd: number;
  /** How much each of those troubles this horse. */
  hurts: { spray: number; crowd: number };
  /** Mud stuck to it so far, 0 to 1. For the picture only. */
  grime: number;
  finish: number | null;
  place: number | null;
}

export interface RaceState {
  layout: Layout;
  ground: Ground;
  seed: number;
  /** Seconds since the gate opened; negative while loading. */
  t: number;
  runners: Runner[];
  finished: number;
  /** How hard this race's timing prompts are, 0 to 1. The same for every player. */
  touch: number;
}

export type RaceAction =
  | { type: 'tick' }
  | { type: 'ride'; gate: number; steer: -1 | 0 | 1; reins: boolean }
  /** `seen` is how far the prompt had run on the player's own screen, so a slow connection costs nothing. */
  | { type: 'whip'; gate: number; seen?: number };

export type RaceEvent =
  | { type: 'open' }
  | { type: 'whip'; gate: number }
  | { type: 'finish'; gate: number; place: number };

/** Good dry-track times in seconds, by distance in miles. */
const PAR: [number, number][] = [
  [0.625, 57.5],
  [0.75, 70],
  [1, 96],
  [1.125, 109],
  [1.1875, 115.5],
  [1.25, 122],
  [1.5, 148.5],
];

export function parTime(metres: number): number {
  const d = metres / 1609.344;
  let i = 0;
  while (i < PAR.length - 2 && d > PAR[i + 1]![0]) i++;
  const [a, ta] = PAR[i]!;
  const [b, tb] = PAR[i + 1]!;
  return ta + ((d - a) / (b - a)) * (tb - ta);
}

/** How each style spreads its effort, as a share of its even speed. */
const PLAN: Record<Style, { early: number; middle: number }> = {
  front: { early: 1.02, middle: 1.002 },
  stalker: { early: 1.01, middle: 1.0 },
  midpack: { early: 1.0, middle: 0.996 },
  closer: { early: 0.9925, middle: 0.9965 },
};

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

function draw(st: { seed: number }): number {
  const r = nextRandom(st.seed);
  st.seed = r.seed;
  return r.value;
}
const bell = (st: { seed: number }) => (draw(st) + draw(st) + draw(st) - 1.5) / 0.5; // about -3 to 3, spread 1

export function startRace(layout: Layout, field: Horse[], seed: number, cued: number[] = [], on: Ground = DRY): RaceState {
  if (field.length !== GATES) throw new Error(`A race has ${GATES} runners`);
  const st = { seed };
  const miles = layout.distance / 1609.344;
  const long = clamp((miles - 0.75) / 0.75, 0, 1); // 0 for a sprint, 1 for a mile and a half
  const base = layout.distance / (parTime(layout.distance) - 1.1); // 1.1 s goes on getting up to speed
  const runners = field.map((h, i): Runner => {
    const able = onGround(h, on);
    const fit = (1 - long * WEAR) * (able.speed - 75) * PACE.speed + (0.2 + long * 0.6) * (able.stamina - 75) * PACE.stamina + (1 - long * 0.6) * (able.accel - 75) * PACE.accel;
    const even = base * FOOTING[on.mud] * (1 + fit + (h.jockey - 75) * JOCKEY + (able.grit - 75) * PACE.grit + (i - (GATES - 1) / 2) * GATE + bell(st) * LUCK);
    return {
      ...h,
      s: 0,
      lane: gateLane(layout, i),
      v: 0,
      side: 0,
      tank: 1,
      whips: WHIPS,
      burst: 0,
      sting: 0,
      steer: 0,
      reins: false,
      pad: HOLD_LINE,
      whipped: null,
      cue: null,
      nextCue: cued.includes(i) ? 0 : null,
      lit: false,
      even,
      top: even * (1.068 + (able.speed - 75) * 0.0005 + (able.accel - 75) * 0.0007),
      leaves: 0.16 + (100 - able.accel) * 0.005 + draw(st) * 0.16 + (h.quirks.includes('slow') ? 0.1 : h.quirks.includes('quick') ? -0.06 : 0) - (h.gift === 'gate' ? JUMPS : 0),
      broke: null,
      kick: 0,
      taps: 0,
      tapped: -9,
      boxed: 0,
      covered: false,
      able,
      spray: 0,
      crowd: 0,
      hurts: { spray: sprayHurts(h, on), crowd: crowdHurts(h) },
      grime: 0,
      finish: null,
      place: null,
    };
  });
  const wait = 2.4 + draw(st) * 2.2;
  const touch = cued.length ? draw(st) : 0.5;
  return { layout, ground: on, seed: st.seed, t: -wait, runners, finished: 0, touch };
}

/** Gates stand clear of the rail, one path apart. */
export function gateLane(l: Layout, gate: number): number {
  const gap = Math.min(1.55, (l.shape.width - 5) / GATES);
  return 2.2 + gate * gap;
}

export function apply(prev: RaceState, action: RaceAction): { state: RaceState; events: RaceEvent[] } {
  const state: RaceState = { ...prev, runners: prev.runners.map((r) => ({ ...r })) };
  const events: RaceEvent[] = [];
  if (action.type === 'tick') tick(state, events);
  else {
    const r = state.runners[action.gate];
    if (!r || r.finish !== null) return { state: prev, events };
    if (action.type === 'ride') {
      r.steer = action.steer;
      r.reins = action.reins;
      if (action.steer) r.pad = 0;
    } else whip(state, r, action.gate, events, action.seen);
  }
  return { state, events };
}

function whip(st: RaceState, r: Runner, gate: number, events: RaceEvent[], seen?: number) {
  if (st.t < SETTLE) return start(st, r);
  if (st.t < SETTLE + MERCY) return;
  if (r.whips <= 0 || r.burst > 0.75) return;
  const used = WHIPS - r.whips;
  r.whips--;
  r.burst = 1;
  r.sting = (r.gift === 'finish' ? DRIVES : 1) * (1 + (r.able.grit - 75) * 0.006 + (r.able.accel - 75) * 0.006) * answer(r, used) * (1 - 0.2 * Math.min(1, r.crowd * r.hurts.crowd));
  // A horse asked for more in the last quarter-mile or so finds some it wasn't giving. Asked too
  // soon, it only spends what it needed for the end.
  const early = clamp((togo(st, r) - SAVE_UNTIL) / 250, 0, 1);
  r.tank = Math.max(0, r.tank - 0.0009 - early * 0.007);
  r.whipped = early > 0 ? 'soon' : 'good';
  if (r.cue) {
    const ran = st.t - r.cue.start;
    const at = seen !== undefined && Math.abs(seen - ran) < 0.4 ? seen : ran;
    r.whipped = timed(r.cue, at);
    r.sting *= TIMING[r.whipped];
    r.cue = null;
  }
  if (r.nextCue !== null) r.nextCue = st.t + 1.9 + draw(st) * 1.3;
  events.push({ type: 'whip', gate });
}

/** A tap before the whip counts. The first one is a reaction to the horn; the rest add a little each. */
function start(st: RaceState, r: Runner) {
  if (st.t < 0) {
    r.broke = 'early'; // the horse is still settling back when the gate opens
    r.leaves = Math.max(r.leaves, 0.6);
    return;
  }
  if (r.broke === null) {
    r.broke = st.t <= REACT.excellent ? 'excellent' : st.t <= REACT.great ? 'great' : st.t <= REACT.good ? 'good' : 'late';
    r.leaves = Math.min(r.leaves, Math.max(st.t, 0.3)); // nobody hears a horn and taps faster than this
    r.kick += JUMP * clamp((GONE - st.t) / (GONE - REACT.excellent), 0, 1);
  } else if (r.taps < TAPS && st.t - r.tapped >= 0.09) {
    r.taps++;
    r.kick += TAP;
  }
  r.tapped = st.t;
}

export function timed(c: Pick<Cue, 'from' | 'to' | 'bestFrom' | 'bestTo'>, at: number): Timed {
  if (at >= c.bestFrom && at <= c.bestTo) return 'excellent';
  if (at >= c.from && at <= c.to) return 'great';
  return at >= c.from - CLOSE && at <= c.to + CLOSE ? 'good' : 'miss';
}

/** Metres left to run. */
export const togo = (st: RaceState, r: Runner) => st.layout.distance - r.s;

function tick(st: RaceState, events: RaceEvent[]) {
  const before = st.t;
  st.t += TICK;
  if (before < 0 && st.t >= 0) events.push({ type: 'open' });
  if (st.t < 0) return;
  const { layout, runners } = st;
  const old = runners.map((r) => ({ s: r.s, lane: r.lane, v: r.v }));

  for (const r of runners) prompt(st, r);
  runners.forEach((r, i) => {
    if (st.t < r.leaves) return;
    const left = layout.distance - r.s;
    const curve = ground(layout, -left, r.lane).curve;

    // Who is in the way: ahead in this path, and alongside.
    let ahead = Infinity;
    let aheadV = 0;
    let inside = false;
    let outside = false;
    let cover = false;
    let flying = 0; // what the horses in front throw back
    old.forEach((o, j) => {
      if (j === i) return;
      const ds = o.s - r.s;
      const dl = o.lane - r.lane;
      if (ds > 0.2 && Math.abs(dl) < BODY * 0.86 && ds - LENGTH < ahead) {
        ahead = ds - LENGTH;
        aheadV = o.v;
      }
      if (ds > LENGTH && ds < LENGTH * 4.2 && Math.abs(dl) < BODY * 1.1) cover = true;
      if (ds > LENGTH && ds < LENGTH * 7 && Math.abs(dl) < BODY * 1.7) flying += (1 - (ds - LENGTH) / (LENGTH * 6)) * (1 - Math.abs(dl) / (BODY * 1.7));
      if (Math.abs(ds) < LENGTH * 1.08) {
        if (dl < 0 && dl > -BODY * 1.12) inside = true;
        if (dl > 0 && dl < BODY * 1.12) outside = true;
      }
    });
    r.covered = cover && r.finish === null;
    feel(st, r, Math.min(1, flying), (ahead < LENGTH ? 0.4 : 0) + (inside ? 0.25 : 0) + (outside ? 0.35 : 0) + (r.lane < 1.8 && r.quirks.includes('railshy') ? 0.5 : 0));
    const bother = r.spray * r.hurts.spray;
    const fret = r.crowd * r.hurts.crowd;
    const accel = r.able.accel - bother * 12 - fret * 14;
    const grit = r.able.grit - bother * 8;

    // The pace the jockey asks for.
    let want: number;
    let fight = 1;
    const plan = PLAN[r.style];
    const done = r.s / layout.distance;
    if (r.finish !== null) want = Math.max(9, r.even * (1 - (r.s - layout.distance) / 700));
    else {
      const early = clamp(1 - done / 0.32, 0, 1);
      const pace = r.even * (plan.middle + (plan.early - plan.middle) * Math.min(1, early * 1.6));
      // What the tank will bear from here to the wire.
      const spend = r.even * ((Math.max(0, r.tank) * layout.distance) / Math.max(left, 6)) ** (1 / (POWER - 1));
      const drive = clamp((DRIVE_FROM - left) / 160, 0, 1);
      want = pace + (Math.min(spend, r.top) - pace) * drive;
      want = Math.min(want, r.tank > 0.002 ? spend * 1.09 : r.even * 0.93);
      // Grit rallies a horse late, most of all one that is running dry or is looked in the eye.
      const rally = clamp((420 - left) / 200, 0, 1) * (grit - 60);
      fight = 1 + rally * (RALLY * (r.tank < 0.12 ? 1.5 : 1) + (inside || outside ? (r.quirks.includes('company') ? 2 : 1) * DUEL : 0));
      fight *= 1 + (r.able.agility - 75) * CORNER * curve * 150;
      if (done > 0.5 && ahead === Infinity && r.quirks.includes('idles') && old.every((o, j) => j === i || o.s < r.s - LENGTH)) fight *= 0.994;
      want *= fight * (1 - fret * SHY);
      if (r.reins) want *= 0.962;
      if (r.burst > 0) want = Math.min(want, r.top) + r.burst * r.sting * STING;
    }
    if (r.burst > 0) r.burst = Math.max(0, r.burst - TICK / 2.4);
    if (r.burst === 0) r.whipped = null;

    // Never run up on the heels of the horse in front.
    const stuck = ahead < 1.1 && aheadV < want;
    if (ahead < 4) want = Math.min(want, aheadV + Math.max(0, ahead - 0.35) * 0.9);
    r.boxed = stuck ? r.boxed + TICK : Math.max(0, r.boxed - TICK * 3);

    // Getting up to speed is quick at first and slow at the top.
    const push = (5.4 + (accel - 75) * 0.03) * (1 - r.v / (r.even * 1.16));
    const dv = want - r.v;
    r.v = Math.max(0, r.v + clamp(dv, -2.6 * TICK, Math.max(push, 0.55) * TICK));
    const kick = Math.min(r.kick, 1.8 * TICK);
    r.kick -= kick;
    r.v += kick;

    if (r.finish === null) {
      const own = r.v - r.burst * r.sting * STING; // the whip's burst was paid for when it landed
      const rate = (Math.max(0, own) / fight / r.even) ** POWER / (layout.distance / r.even);
      r.tank = Math.max(0, r.tank - TICK * rate * (r.covered ? (r.quirks.includes('settles') ? 0.957 : 0.965) : 1) * (r.reins ? 0.97 : 1) * (1 + bother * SPRAY + fret * CROWD));
    }

    // Steering. The pad always wins. Let go, and the jockey keeps that path for a moment, then goes
    // back to picking one; it gets out of a box without waiting.
    r.pad = r.steer ? 0 : Math.min(HOLD_LINE, r.pad + TICK);
    const mine = r.steer !== 0 || (r.pad < HOLD_LINE && r.boxed <= 0.35);
    const pick = r.finish !== null ? 0 : mine ? r.steer : jockeyLine(st, old, i, curve);
    const quick = nimble(r) * (r.gift === 'gaps' && r.boxed > 0 ? 1.6 : 1);
    const speed = pick * 1.55 * quick * clamp(r.v / 10, 0, 1);
    r.side += clamp(speed - r.side, -4 * quick * TICK, 4 * quick * TICK);
    if ((r.side < 0 && inside) || (r.side > 0 && outside)) {
      // Working into a gap that isn't there yet: a nimble horse gains ground slowly.
      r.side = Math.sign(r.side) * (r.steer ? clamp((r.able.agility - 55) * 0.006, 0, 0.25) : 0);
    }
    r.lane = clamp(r.lane + r.side * TICK, RAIL, layout.shape.width - 1.5);
    r.s += (r.v / (1 + (wide(curve, r.lane) - 1) * GROUND * (r.quirks.includes('corners') ? 0.75 : 1) * clamp(1 - (r.able.agility - 75) * WIDE, 0.6, 1.4))) * TICK;
  });

  // Keep bodies apart: a horse pushed into gives way outward.
  for (let i = 0; i < runners.length; i++)
    for (let j = i + 1; j < runners.length; j++) {
      const a = runners[i]!;
      const b = runners[j]!;
      if (Math.abs(a.s - b.s) > LENGTH * 0.96) continue;
      const gap = Math.abs(a.lane - b.lane);
      if (gap >= BODY * 0.92) continue;
      const [inner, outer] = a.lane < b.lane || (a.lane === b.lane && i < j) ? [a, b] : [b, a];
      const move = Math.min((BODY * 0.92 - gap) / 2, 0.9 * TICK);
      inner.lane = Math.max(RAIL, inner.lane - move);
      outer.lane = Math.min(layout.shape.width - 1.5, outer.lane + move);
    }

  // Order at the wire, split to the fraction of a tick.
  const home = runners
    .map((r, i) => ({ r, i, t: (layout.distance - old[i]!.s) / Math.max(0.01, r.s - old[i]!.s) }))
    .filter((e) => e.r.finish === null && e.r.s >= layout.distance)
    .sort((a, b) => a.t - b.t);
  for (const e of home) {
    st.finished++;
    e.r.finish = before + e.t * TICK;
    e.r.place = st.finished;
    events.push({ type: 'finish', gate: e.i, place: st.finished });
  }
}

/** What the pack does to a horse builds and fades over a second or two; the mud it wears only builds. */
function feel(st: RaceState, r: Runner, flying: number, squeeze: number) {
  if (r.v < 5 || r.finish !== null) return;
  r.spray += (flying - r.spray) * (TICK / 1.5);
  r.crowd += (Math.min(1, squeeze) - r.crowd) * (TICK / 1.5);
  const sticks = { dry: 0.001, light: 0.009, heavy: 0.022 }[st.ground.mud] * (st.ground.turf ? 0.4 : 1);
  r.grime = Math.min(1, r.grime + (0.12 + r.spray) * sticks * TICK);
}

/** Starts and ends a player's timing prompts. They come only when a whip is worth using. */
function prompt(st: RaceState, r: Runner) {
  const left = togo(st, r);
  // Without prompts it lights when a whip is worth using, and a horse stuck in traffic gets it late.
  if (left < (r.nextCue === null ? SAVE_UNTIL : 200)) r.lit = true;
  if (r.nextCue === null) return;
  if (r.cue && (r.finish !== null || st.t > r.cue.start + r.cue.lasts + 0.15)) {
    r.cue = null;
    r.nextCue = st.t + 0.8 + draw(st) * 0.8;
  }
  if (r.cue || r.whips === 0 || r.boxed > 0.35 || r.burst > 0.4 || left > SAVE_UNTIL || left < 45 || st.t < r.nextCue) return;
  // Everyone gets the same sort of race; each prompt then differs a little.
  const hard = clamp(st.touch * 0.7 + draw(st) * 0.3, 0, 1);
  const lasts = 1.55 - hard * 0.4;
  const width = 0.34 - hard * 0.1;
  const from = lasts * (0.45 + draw(st) * 0.3);
  r.lit = true;
  r.cue = { id: Math.round(st.t * 30), start: st.t, lasts, from, to: from + width, bestFrom: from + (width * (1 - GOLD)) / 2, bestTo: from + (width * (1 + GOLD)) / 2 };
}

/** How quickly a horse changes lanes: 1 for an average one. */
const nimble = (r: Runner) => clamp(1 + (r.able.agility - 75) * NIMBLE, 0.65, 1.4);

/** Where the jockey steers when left alone: save ground when it's free, go around when it isn't. */
function jockeyLine(st: RaceState, all: { s: number; lane: number; v: number }[], i: number, curve: number): -1 | 0 | 1 {
  const me = all[i]!;
  const r = st.runners[i]!;
  if (me.s < 40) return 0;
  // A nimble horse fits through a tighter gap, and gets out of trouble sooner.
  const room = BODY * clamp(1 - (r.able.agility - 75) * 0.006, 0.86, 1.1) * (r.gift === 'gaps' ? THREADS : 1);
  const free = (lane: number, reach: number) =>
    lane >= RAIL - 0.01 && lane < st.layout.shape.width - 2 && !all.some((o, j) => j !== i && Math.abs(o.lane - lane) < room && o.s - me.s > -LENGTH * 1.15 && o.s - me.s < reach);
  if (r.boxed > (r.gift === 'gaps' ? 0.1 : 0.35) / nimble(r)) {
    if (free(me.lane + BODY, LENGTH * 1.6) || free(me.lane + BODY * 2, LENGTH * 2)) return 1;
    if (free(me.lane - BODY, LENGTH * 2.5)) return -1;
    return free(me.lane + 0.4, LENGTH * 0.4) ? 1 : 0;
  }
  const left = st.layout.distance - me.s;
  const roomy = left < 700 && left > 120 ? LENGTH * 7 : LENGTH * 2.2; // late on, look for a clear run, not just the rail
  if (me.lane > RAIL + 0.15 && free(me.lane - (curve || left > 700 ? 0.7 : 0.9), roomy)) return -1;
  return 0;
}

// --- Reading a race -------------------------------------------------------------------

/** Gates in running order, first to last. */
export function order(st: RaceState): number[] {
  return st.runners
    .map((r, i) => ({ r, i }))
    .sort((a, b) => (a.r.place ?? 99) - (b.r.place ?? 99) || b.r.s - a.r.s)
    .map((e) => e.i);
}

/** Lengths behind the leader, by the ground between them or, once home, by the clock. */
export function behind(st: RaceState, gate: number): number {
  const o = order(st);
  const lead = st.runners[o[0]!]!;
  const r = st.runners[gate]!;
  if (r.finish !== null && lead.finish !== null) return ((r.finish - lead.finish) * 16.2) / LENGTH;
  if (lead.finish !== null) return (st.layout.distance - r.s + (st.t - lead.finish) * 16.2) / LENGTH;
  return (lead.s - r.s) / LENGTH;
}

/** Margins the way charts print them. */
export function margin(lengths: number): string {
  if (lengths < 0.07) return 'Nose';
  if (lengths < 0.2) return 'Head';
  if (lengths < 0.38) return 'Neck';
  const q = Math.round(lengths * (lengths < 5 ? 4 : lengths < 12 ? 2 : 1)) / (lengths < 5 ? 4 : lengths < 12 ? 2 : 1);
  const whole = Math.floor(q);
  const part = { 0: '', 0.25: '1/4', 0.5: '1/2', 0.75: '3/4' }[q - whole] ?? '';
  return [whole || '', part].filter(Boolean).join(' ');
}

export function clock(seconds: number): string {
  const tenths = Math.floor(seconds * 100) / 100;
  const m = Math.floor(tenths / 60);
  const s = tenths - m * 60;
  return m ? `${m}:${s.toFixed(2).padStart(5, '0')}` : s.toFixed(2);
}

/** Which path a horse is in, counting from the rail. */
export const path = (r: Runner) => 1 + Math.max(0, Math.round((r.lane - RAIL) / 1.25));

/** What a phone may know about the race: the public running order, and its own horse's insides. */
export interface RideView {
  t: number;
  togo: number;
  order: { gate: number; name: string; gap: string; owner: string | null }[];
  me: { gate: number; stamina: number; mph: number; whips: number; path: number; place: number; whipped: Runner['whipped']; cue: (Omit<Cue, 'start'> & { ran: number }) | null; /** Whether the whip would do anything now, and whether it is time for it. */ ready: boolean; time: boolean; lit: boolean; /** Taps are still free after the gate. */ free: boolean; boxed: boolean; covered: boolean; /** Mud in the face is costing stamina. */ muddy: boolean; broke: Runner['broke']; finish: string | null };
}

/** The big screen calls the final stretch about three seconds before the first player's whip can
 *  light up, and holds the call until it does. */
export function stretchCall(st: RaceState): boolean {
  const riders = st.runners.filter((r) => r.owner);
  const first = Math.min(...(riders.length ? riders : st.runners).map((r) => togo(st, r)));
  return st.t > SETTLE && first < SAVE_UNTIL + 50 && first > SAVE_UNTIL - 10;
}

export function rideView(st: RaceState, gate: number): RideView {
  const o = order(st);
  const r = st.runners[gate]!;
  return {
    t: st.t,
    togo: Math.max(0, togo(st, r)),
    order: o.map((g, i) => ({ gate: g, name: st.runners[g]!.name, owner: st.runners[g]!.owner, gap: i ? margin(behind(st, g)) : st.runners[g]!.place ? 'Won' : 'Leads' })),
    me: {
      gate,
      stamina: Math.round(r.tank * 100),
      mph: Math.round(r.v * 2.23694),
      whips: r.whips,
      whipped: r.whipped,
      cue: r.cue && { id: r.cue.id, lasts: r.cue.lasts, from: r.cue.from, to: r.cue.to, bestFrom: r.cue.bestFrom, bestTo: r.cue.bestTo, ran: st.t - r.cue.start },
      ready: (st.t >= SETTLE + MERCY && r.whips > 0 && r.burst <= 0.75 && r.finish === null) || (st.t >= 0 && st.t < SETTLE),
      free: st.t >= 0 && st.t < SETTLE,
      lit: r.lit,
      time: togo(st, r) < SAVE_UNTIL && r.finish === null,
      path: path(r),
      place: o.indexOf(gate) + 1,
      boxed: r.boxed > 0.6 && r.finish === null,
      covered: r.covered,
      muddy: r.finish === null && r.spray * r.hurts.spray > 0.45,
      broke: r.broke,
      finish: r.finish === null ? null : clock(r.finish),
    },
  };
}
