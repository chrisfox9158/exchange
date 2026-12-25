// Scouting. A scout looks at one horse and writes down what its owner knows, with a guess at how good it can get,
// or watches a whole stable for a week. Owners sometimes hear about it, and can shut their gates.
import { COUSIN } from './perks';
import { CATALOGUE_AT, scoutsIn, sharpOf, SPREAD_AT } from './buildings';
import { bell, roll, type Dice } from './dice';
import type { Sore } from './health';
import { ABILITIES, QUIRK_NAMES, TEMPER_NAMES, wetName, type Abilities, type Ability } from './horse';
import { abilitiesNow, bloomOf, habitsOf, promise, quirksOf, shapeOf, tierOf, type Bloom, type Life, type Shape, type Tier } from './life';
import { horsesOf, pay, stableOf, type GameHorse, type Season, type Stable } from './state';

/** What a scout costs once a stable's own have made their trips for the year. */
export const FREELANCE = 8_000;
/** Trips a stable can have out at once. */
export const TRIPS = 2;
/** What a week behind closed gates costs. */
export const SHUT = 5_000;
/** The chance that an owner hears who was looking. */
export const HEARD = 0.35;
/** A grown, trained horse shows a few points less than the most it could ever be. */
const SHOWN = 3;

export interface Report {
  /** When it was written. It says what was true then. */
  year: number;
  week: number;
  now: Abilities;
  tier: Tier;
  /** The letters it will likely fall between in its prime, and the middle of that guess in points. */
  prime: [Tier, Tier];
  mid: number;
  bloom: Bloom;
  temper: string;
  mud: string;
  habits: string;
  shape: Shape;
  legs: Sore;
  /** What it passes on. Only the best offices can tell. */
  gives: string | null;
}
/** What a week at the rail says about a stable. */
export interface Watched {
  year: number;
  week: number;
  horses: { id: string; name: string; shape: Shape; legs: Sore }[];
  /** Whether Ray Poole has something in the barn. */
  bag: boolean;
}
export interface Trip {
  horse?: string;
  stable?: string;
}

/** A scout's error on one horse is the same however often it is sent, so a second look can't average it away. */
function slip(id: string, h: GameHorse): number {
  const d: Dice = { seed: [...`${id} ${h.id} ${h.marks} scout`].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) };
  return bell(d);
}
const FALLS: Record<Ability, string> = { speed: 'Speed', accel: 'Acceleration', stamina: 'Stamina', agility: 'Agility', grit: 'Grit' };
/** A horse hides two values for each ability and passes on one, so a wide gap makes its foals a gamble. */
function passes({ genes }: Life): string {
  const gap = (k: Ability) => Math.abs(genes.abilities[k][0] - genes.abilities[k][1]), wide = [...ABILITIES].sort((a, b) => gap(b) - gap(a));
  const least = wide[wide.length - 1]!, hidden = quirksOf(genes);
  return `Surest with ${FALLS[least]}, a gamble with ${FALLS[wide[0]!]}${hidden.length ? `. May pass on: ${hidden.map((q) => QUIRK_NAMES[q].toLowerCase()).join(', ')}` : ''}`;
}
/** Everything its owner could know about it, honestly told. */
export function facts(st: Season, h: GameHorse): Omit<Report, 'prime' | 'mid' | 'bloom' | 'gives'> {
  const l = h.life, now = abilitiesNow(l);
  const mean = ABILITIES.reduce((n, k) => n + now[k], 0) / ABILITIES.length;
  for (const k of ABILITIES) now[k] = Math.round(now[k]);
  return { year: st.now.year, week: st.now.week, now, tier: tierOf(mean, l.age), temper: TEMPER_NAMES[l.genes.temper[0]], mud: wetName((l.genes.wet[0] + l.genes.wet[1]) / 2), habits: habitsOf(l).map((q) => QUIRK_NAMES[q]).join(', ') || 'None', shape: shapeOf(l.condition), legs: h.sore };
}
export function write(st: Season, s: Stable, h: GameHorse): Report {
  const l = h.life, sharp = sharpOf(s.levels);
  const mid = promise(l) - SHOWN + slip(s.id, h) * 2 * sharp, wide = 4.5 * sharp;
  return { ...facts(st, h), mid, prime: [tierOf(mid - wide, 4), tierOf(mid + wide, 4)], bloom: bloomOf(l.genes), gives: s.levels.scouting >= SPREAD_AT ? passes(l) : null };
}

// --- Sending them out ---

/** Trips left this year that cost nothing. */
const tripsIn = (s: Stable) => scoutsIn(s.levels) + (s.perk === 'eye' ? COUSIN : 0);
export const freeTrips = (s: Stable) => Math.max(0, tripsIn(s) - s.sent);
export const tripCost = (s: Stable) => (freeTrips(s) > 0 ? 0 : FREELANCE);
/** Looking a horse over in public takes minutes: at the sale before it starts, and in the paddock before a race. */
export const atOnce = (st: Season, h: GameHorse) =>
  (st.now.step === 'auction' && st.sale.at < 0 && (h.asking !== null || st.sale.lots.some((l) => l.horse === h.id))) || (st.now.step === 'gate' && (st.field.main.includes(h.id) || st.field.minor.includes(h.id)));

/** Why this stable can't send a scout there, or null. */
export function cantScout(st: Season, s: Stable, to: { horse?: GameHorse; stable?: Stable }): string | null {
  const { horse, stable } = to;
  if (horse ? horse.owner === s.id : stable === s) return 'That one is yours';
  if (!horse && !stable) return 'It has gone';
  if (horse && horse.life.age < 2) return 'It is still with its mother';
  if (!(horse && atOnce(st, horse)) && st.now.step !== 'ranch') return st.now.step === 'gate' ? 'It isn’t racing this week' : 'Scouts go out from the ranch';
  if (st.now.step === 'ranch') {
    if (s.trips.some((t) => (horse ? t.horse === horse.id : t.stable === stable!.id))) return 'A scout is already on the way';
    if (s.trips.length >= TRIPS) return `Only ${TRIPS} scouts can be out at once`;
  }
  const last = horse && s.reports[horse.id];
  if (last && last.year === st.now.year && last.week === st.now.week) return 'You just had it looked at';
  if (s.cash < tripCost(s)) return 'Not enough cash';
  return null;
}
export function scout(st: Season, s: Stable, to: { horse?: GameHorse; stable?: Stable }): string | null {
  const why = cantScout(st, s, to);
  if (why) return why;
  const { horse, stable } = to;
  pay(st, s, `Scout, ${horse?.life.name ?? stable!.name}`, -tripCost(s));
  s.sent++;
  if (horse && atOnce(st, horse)) {
    s.reports[horse.id] = write(st, s, horse);
    if (horse.owner) overhear(st, s, stableOf(st, horse.owner)!, horse.life.name);
  } else s.trips.push(horse ? { horse: horse.id } : { stable: stable!.id });
  return null;
}
/** Calls back a scout who hasn't left yet. */
export function recall(st: Season, s: Stable, id: string): string | null {
  const at = s.trips.findIndex((t) => t.horse === id || t.stable === id);
  if (at < 0) return 'They have already gone';
  s.trips.splice(at, 1);
  s.sent--;
  // The trip given back is the last one made, so it was paid for if the free ones had run out before it.
  if (s.sent >= tripsIn(s)) pay(st, s, 'Scout called back', FREELANCE);
  return null;
}
export function shut(st: Season, s: Stable, on: boolean): string | null {
  if (on === s.shut) return null;
  if (on && s.cash < SHUT) return 'Not enough cash';
  pay(st, s, on ? 'Gates closed for the week' : 'Gates open after all', on ? -SHUT : SHUT);
  s.shut = on;
  return null;
}

function overhear(st: Season, from: Stable, owner: Stable, what: string) {
  if (roll(st) >= (owner.levels.scouting >= CATALOGUE_AT ? 1 : HEARD)) return;
  st.spotted[owner.id] = `${from.name} scouted ${what}`;
}
/** As a new week begins, last week's scouts are back. Call it before anything about the horses changes. */
export function comeBack(st: Season) {
  const closed = st.stables.filter((s) => s.shut);
  for (const s of st.stables) {
    s.turned = [];
    for (const t of s.trips) {
      const h = t.horse ? st.horses[t.horse] : undefined, owner = stableOf(st, t.stable ?? h?.owner ?? null);
      if (owner?.shut) { s.turned.push(`${owner.name} had its gates closed. Your scout saw nothing.`); overhear(st, s, owner, 'you while your gates were closed'); continue; }
      if (t.horse && !h) { s.turned.push('The horse you asked about has left racing.'); continue; }
      if (h) {
        if (h.owner !== s.id) s.reports[h.id] = write(st, s, h);
        if (owner && owner !== s) overhear(st, s, owner, h.life.name);
      } else if (owner) {
        const barn = horsesOf(st, owner.id, 'racing');
        s.watched[owner.id] = { year: st.now.year, week: st.now.week, horses: barn.map((x) => ({ id: x.id, name: x.life.name, shape: shapeOf(x.life.condition), legs: x.sore })), bag: barn.some((x) => x.dope) };
        overhear(st, s, owner, 'your whole barn');
      }
    }
    s.trips = [];
  }
  for (const s of closed) { s.shut = false; st.news.splice(1, 0, `${s.name} kept its gates closed all week.`); }
}
/** A stable with a good office has looked over every horse in the sale before the doors open. */
export function preview(st: Season) {
  for (const s of st.stables) if (s.levels.scouting >= CATALOGUE_AT) for (const l of st.sale.lots) if (l.seller !== s.id) s.reports[l.horse] = write(st, s, st.horses[l.horse]!);
}
/** A new year: fresh trips, and reports on horses that are gone or yours are thrown out. */
export function newTrips(st: Season) {
  for (const s of st.stables) {
    s.sent = 0;
    s.watched = {};
    for (const id of Object.keys(s.reports)) if (!st.horses[id] || st.horses[id]!.owner === s.id || s.reports[id]!.year < st.now.year - 2) delete s.reports[id];
  }
}
