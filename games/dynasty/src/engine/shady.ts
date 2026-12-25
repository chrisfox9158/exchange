// Shady deals. A man named Ray Poole sells five things that are against the rules. Each gives a horse a real edge,
// and each can be found by a drug test. Results take a week, and a failed test undoes the race.
import type { Slot } from './calendar';
import { roll } from './dice';
import { year } from './headlines';
import { kept } from './staff';
import { ABILITIES, type Abilities } from './horse';
import { learn, react } from './health';
import { answerTo, DOSE, type Family } from './life';
import { please, staffOf } from './people';
import { bounty, paySheet, place } from './placing';
import { check, walkOut } from './sponsors';
import { inFoal, pay, racesOf, stableOf, type GameHorse, type Season, type Stable } from './state';

export const CHEATS = ['block', 'shake', 'stim', 'roids', 'epo'] as const;
export type Cheat = (typeof CHEATS)[number];
export const SELLER = 'Ray Poole';
export interface Ware {
  name: string;
  /** The family of medicine it belongs to, for horses that answer well, badly or not at all. */
  family: Family;
  does: string;
  catch: string;
  cost: number;
  /** Races it stays in the horse. Steroids last out the year. */
  races: number;
  /** Points it adds on race day. */
  lifts: Partial<Abilities>;
  /** Chance that a test finds it. */
  shows: number;
  /** Suspicion for using it. */
  heat: number;
}
export const WARE: Record<Cheat, Ware> = {
  block: { name: 'Nerve block', family: 'pain', does: 'A sore or lame horse runs as if sound this week', catch: 'It can’t feel its legs, so it is much more likely to be hurt', cost: 6_000, races: 1, lifts: {}, shows: 0.4, heat: 8 },
  shake: { name: 'Milkshake', family: 'fluid', does: '+7 Stamina for this week’s race', catch: 'Cheap, and every track looks for it', cost: 5_000, races: 1, lifts: { stamina: 7 }, shows: 0.45, heat: 10 },
  stim: { name: 'Stimulant', family: 'breath', does: '+8 Acceleration and +4 Speed for this week’s race', catch: 'The easiest to find in a test', cost: 8_000, races: 1, lifts: { accel: 8, speed: 4 }, shows: 0.55, heat: 14 },
  roids: { name: 'Steroids', family: 'hormone', does: '+8 Grit and faster recovery for the rest of the year', catch: 'People notice, and its foals will be weaker', cost: 20_000, races: 99, lifts: { grit: 8 }, shows: 0.2, heat: 20 },
  epo: { name: 'EPO', family: 'hormone', does: '+6 Stamina for three weeks', catch: 'Hard to find, but there are three weeks to find it in', cost: 30_000, races: 3, lifts: { stamina: 6 }, shows: 0.2, heat: 12 },
};
export interface Dope {
  what: Cheat;
  left: number;
}
/** Once a stable has bought from him, he takes its calls. That costs more than waiting for him to turn up. */
export const CALL_OUT = 1.5;
/** Extra recovery on steroids. */
export const JUICE = 1.4;
/** Points off each ability in the foals of a horse that has been on them. */
export const WEAKER = 1.5;
/** Racing weeks the horse and its trainer sit out. The trainer gets one more, for knowing better. */
const SUSPENDED = 2;

export const lifted = (h: GameHorse, a: Abilities) => {
  const by = h.dope && WARE[h.dope.what].lifts;
  if (by) for (const k of ABILITIES) a[k] = Math.min(99, a[k] + (by[k] ?? 0) * DOSE[answerTo(h.life.genes, WARE[h.dope!.what].family)]);
};

// --- Suspicion ---

export const HEATS = ['Low', 'Medium', 'High', 'Severe'] as const;
export type Heat = (typeof HEATS)[number];
export const heatOf = (heat: number): Heat => HEATS[Math.min(3, Math.floor(heat / 25))]!;
const LOOKS: Record<Heat, number> = { Low: 0.5, Medium: 1, High: 1.5, Severe: 2 };
/** What a week without anything in the barn takes off, and what a clean test does. */
const COOLS = 3, CLEARED = 10;
const warm = (s: Stable, by: number) => { s.heat = Math.min(100, Math.max(0, s.heat + by)); };

// --- Tests ---

/** Chance that a horse is tested: most winners of big races, few losers. */
export function testOdds(st: Season, s: Stable, slot: Slot, won: boolean): number {
  const { prize } = racesOf(st)[slot];
  return Math.min(0.95, (won ? { grand: 0.5, main: 0.4, minor: 0.3 }[prize] : { grand: 0.08, main: 0.06, minor: 0.04 }[prize]) * LOOKS[heatOf(s.heat)] * (year(st, 'tests') ? 2 : 1));
}
/** What its owner is told before saying yes: the chance of being caught in one race, if it wins and if it loses. */
export const risk = (st: Season, s: Stable, what: Cheat): [win: number, lose: number] => [true, false].map((won) => testOdds(st, s, 'main', won) * WARE[what].shows) as [number, number];

export interface Sample {
  stable: string;
  horse: string;
  name: string;
  slot: Slot;
  found: Cheat | null;
  /** The stable that asked for it. */
  by: string | null;
}
/** One line for the paper. `stable` is whose horse it was. */
export interface Report {
  stable: string;
  bad: boolean;
  says: string;
}
/** What it costs to have a rival tested. A positive pays it back. */
export const TIP_OFF = 10_000;
export const tipCost = (st: Season) => (year(st, 'tests') ? 0 : TIP_OFF);
/** Straight after a race: the stewards take their samples, and everything in a horse wears off a little. */
export function sampling(st: Season) {
  st.samples = [];
  for (const slot of ['main', 'minor'] as Slot[]) st.finish[slot]!.forEach((id, at) => {
    const h = st.horses[id]!, s = stableOf(st, h.owner);
    if (!s) return;
    const by = Object.entries(st.tips).find(([, x]) => x === id)?.[0] ?? null, taken = roll(st) < testOdds(st, s, slot, at === 0), finds = roll(st);
    if (taken || by) st.samples.push({ stable: s.id, horse: id, name: h.life.name, slot, found: h.dope && finds < WARE[h.dope.what].shows ? h.dope.what : null, by });
    // A horse that wins out of nowhere makes people wonder, whatever is in it.
    const [a, b] = (st.odds[slot][st.field[slot].indexOf(id)] ?? '1-1').split('-').map(Number) as [number, number];
    if (at === 0 && a / b >= 8) warm(s, 8);
  });
  st.tips = {};
  for (const h of Object.values(st.horses)) if (h.dope && --h.dope.left < 1) h.dope = null;
  for (const s of st.stables) if (!Object.values(st.horses).some((h) => h.owner === s.id && h.dope)) warm(s, -COOLS);
}
/** A week later the results are in. */
export function verdicts(st: Season) {
  const all = st.samples;
  st.samples = [];
  st.report = [];
  for (const x of all) {
    const s = stableOf(st, x.stable)!;
    if (x.found) disqualify(st, s, x);
    else warm(s, -CLEARED);
  }
  const passed = all.filter((x) => !x.found);
  if (passed.length) st.report.push(...passed.map((x) => ({ stable: x.stable, bad: false, says: `${x.name} passed its drug test.` })));
}

/** The horse goes to the back, and everyone behind it moves up a place. */
function disqualify(st: Season, s: Stable, x: Sample) {
  const { slot, horse: id } = x, old = st.paid[slot], h = st.horses[id], card = racesOf(st)[slot];
  const was = st.finish[slot]!.indexOf(id);
  if (!h || was < 0) return;
  const ran = Object.fromEntries(old.map((r) => [r.horse, r.stable]));
  const behind = st.finish[slot]!.slice(was);
  behind.forEach((q, i) => { const o = st.horses[q]; if (o) place(st, slot, o, ran[q] ?? null, was + i, -1); });
  st.finish[slot] = [...st.finish[slot]!.filter((q) => q !== id), id];
  // The rows keep whoever ran the horse, even if it was claimed since.
  st.paid[slot] = paySheet(st, slot).map((r) => ({ ...r, stable: ran[r.horse] ?? null, trainer: old.find((o) => o.horse === r.horse)?.trainer ? r.trainer : null }));
  st.finish[slot]!.slice(was).forEach((q, i) => {
    const o = st.horses[q], at = was + i, out = q === id, owner = stableOf(st, ran[q] ?? null), row = st.paid[slot].find((r) => r.horse === q), before = old.find((r) => r.horse === q);
    if (!o || !row || !before) return;
    if (out) Object.assign(row, { won: 0, kept: 0, legend: 0 });
    else {
      place(st, slot, o, ran[q] ?? null, at, 1);
      row.kept = Math.round(row.won * kept(at, !!before.trainer));
    }
    if (was === 0) bounty(st, slot, owner, q, out ? -1 : at === 0 ? 1 : 0);
    if (owner) pay(st, owner, out ? `Purse returned, ${card.name}` : `Moved up to ${['1st', '2nd', '3rd', '4th', '5th'][at] ?? 'a better place'}, ${card.name}`, row.kept - before.kept);
  });
  h.asterisk++;
  h.dope = null;
  h.job = { name: 'rest', hard: false };
  h.out = { name: 'a failed drug test', weeks: SUSPENDED, kind: 'ban' };
  for (const t of staffOf(st, s.id, 'trainer')) { t.banned = SUSPENDED + 1; please(t, s, -20); }
  delete st.visits[s.id];
  const left = walkOut(st, s);
  s.caught++;
  warm(s, 30);
  if (x.by) { const teller = stableOf(st, x.by); if (teller) pay(st, teller, 'The stewards return your fee', tipCost(st)); }
  const win = was === 0 ? st.horses[st.finish[slot]![0]!] : null;
  const more = [win ? `${win.life.name} is now the winner.` : '', `${s.name}’s trainer is suspended for three weeks${left ? `, and ${left} has walked away` : ''}.`].filter(Boolean).join(' ');
  st.report.unshift({ stable: s.id, bad: true, says: `${s.name} caught cheating. ${h.life.name} failed a drug test and loses its place in ${card.name}. ${more}` });
  for (const o of st.stables) check(st, o);
}

// --- Ray ---

export interface Call {
  /** The two things he has with him today. */
  has: Cheat[];
}
/** He comes round twice a year, on weeks nobody can guess, and never before the third week of the first year. */
export function rounds(st: Season) {
  for (const s of st.stables) {
    const weeks = [1, 2, 3, 4, 5, 6].filter((w) => st.now.year > 1 || w > 2);
    s.rays = [weeks.splice(Math.floor(roll(st) * weeks.length), 1)[0]!, weeks[Math.floor(roll(st) * weeks.length)]!].slice(0, st.now.year > 1 ? 2 : 1);
  }
}
export function turnUp(st: Season) {
  st.calls = {};
  for (const s of st.stables) if (s.rays.includes(st.now.week) && s.bye !== st.now.week) {
    const from = [...CHEATS];
    st.calls[s.id] = { has: [0, 1].map(() => from.splice(Math.floor(roll(st) * from.length), 1)[0]!) };
  }
}
/** What he wants for it today, or null when he won't sell it. */
export function priceFrom(st: Season, s: Stable, what: Cheat): number | null {
  return st.calls[s.id]?.has.includes(what) ? WARE[what].cost : s.ray ? WARE[what].cost * CALL_OUT : null;
}
/** Why this horse can't have it, or null. */
export function cantDope(st: Season, h: GameHorse, what: Cheat): string | null {
  if (h.place !== 'racing') return 'Only for a horse in a racing stall';
  if (h.dope) return 'One thing at a time';
  if (inFoal(st, h)) return 'She is in foal';
  if (h.reacts.includes(WARE[what].family) && answerTo(h.life.genes, WARE[what].family) === 'allergic') return 'Allergic to it';
  if (what === 'block' ? !h.sore && h.out?.kind !== 'week' : !!h.out) return what === 'block' ? 'Its legs are fine' : 'It can’t race';
  return null;
}
export function deal(st: Season, s: Stable, h: GameHorse, what: Cheat): string | null {
  const price = priceFrom(st, s, what), why = cantDope(st, h, what);
  if (price === null) return `${SELLER} isn’t here`;
  if (why) return why;
  if (s.cash < price) return 'Not enough cash';
  // It goes in the books as something else, and only its owner reads them.
  pay(st, s, `${SELLER}, “supplements”`, -price);
  learn(h, WARE[what].family);
  if (answerTo(h.life.genes, WARE[what].family) === 'allergic') { if (!h.out) react(h); }
  else {
  h.dope = { what, left: WARE[what].races };
  if (what === 'block' && h.out) { h.out = null; h.sore = 2; }
  if (what === 'roids') h.juiced = true;
  }
  warm(s, WARE[what].heat);
  s.ray = true;
  delete st.calls[s.id];
  for (const t of staffOf(st, s.id, 'trainer')) if (t.nature === 'proud') please(t, s, -6);
  return null;
}
/** Sending him away is always safe, and the people who work for you like it. */
export function sendAway(st: Season, s: Stable): string | null {
  if (!st.calls[s.id]) return 'He has already gone';
  delete st.calls[s.id];
  for (const role of ['trainer', 'jockey'] as const) for (const p of staffOf(st, s.id, role)) please(p, s, 4);
  return null;
}

// --- Rivals ---

/** Pays the stewards to test one horse in this week's races. The race stays secret about who asked. */
export function tipOff(st: Season, s: Stable, h: GameHorse | undefined): string | null {
  const had = st.tips[s.id];
  if (!h) {
    if (had) pay(st, s, 'Asked the stewards to forget it', tipCost(st));
    delete st.tips[s.id];
    return null;
  }
  if (!h.owner || h.owner === s.id) return 'Pick a horse from another stable';
  if (![...st.field.main, ...st.field.minor].includes(h.id)) return 'It isn’t racing this week';
  if (!had && s.cash < tipCost(st)) return 'Not enough cash';
  if (!had) pay(st, s, 'A word with the stewards', -tipCost(st));
  st.tips[s.id] = h.id;
  return null;
}

const SEEN = ['A van with no name on it was seen leaving {} after dark.', 'Somebody at {} has been buying a lot of ice.', 'The night guard at {} won’t say who came by.', '{} has asked for a stall away from everyone else.', 'A groom from {} is telling stories in the kitchen.'];
const ASKING = ['A stranger was seen by your barn.', 'Somebody has been asking your grooms about feed.', 'The stewards’ car went by twice this morning.', 'A man in the kitchen knew all your horses’ names.', 'Someone left the lid off your feed bin.'];
/** Talk. Most of the time there is something behind it, and often enough there isn't. */
export function whispers(st: Season, asked: string[]) {
  st.rumor = null;
  st.hints = {};
  const using = st.stables.filter((s) => Object.values(st.horses).some((h) => h.owner === s.id && h.dope));
  const about = using.length && roll(st) < 0.3 ? using : roll(st) < 0.12 ? st.stables : [];
  if (about.length) st.rumor = SEEN[Math.floor(roll(st) * SEEN.length)]!.replace('{}', about[Math.floor(roll(st) * about.length)]!.name);
  for (const s of st.stables) if (roll(st) < (asked.includes(s.id) ? 0.75 : 0.08)) st.hints[s.id] = ASKING[Math.floor(roll(st) * ASKING.length)]!;
}
