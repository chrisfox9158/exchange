// Sore legs, injuries and what a vet can do about them. Racing tired makes a horse sore, racing sore gets it
// hurt, and only a horse raced again and again while very sore can lose its career. No horse ever dies.
import { healOf, SEASON_HEALS_AT } from './buildings';
import type { Slot } from './calendar';
import { pick, roll } from './dice';
import { year } from './headlines';
import { answerTo, DOSE, tub, toughness, type Family, type Life, type Week } from './life';
import { legCare } from './people';
import type { GameHorse, Season, Stable } from './state';
import { STRAIN } from './tack';

/** 0 is sound, 1 is sore, 2 is very sore. */
export type Sore = 0 | 1 | 2;
export const LEGS = ['Sound', 'Sore', 'Very sore'] as const;
/** Points a sore horse loses from every ability. */
const AILS = [0, 1, 3];

export interface Injury {
  name: string;
  /** Racing weeks it still misses. */
  weeks: number;
  /** A ban is not an injury, but it keeps a horse home the same way. */
  kind: 'week' | 'season' | 'career' | 'ban';
}

/** One treatment a horse a week. Each works at once. */
export const CARES = ['ice', 'inject', 'bute', 'drip', 'syrup'] as const;
export type Care = (typeof CARES)[number];
export const CARE: Record<Care, { name: string; does: string; cost: number; family: Family | null }> = {
  ice: { name: 'Ice and wraps', does: 'One step better. No hard work this week', cost: 2_000, family: null },
  inject: { name: 'Joint injection', does: 'Sound again, but can’t race this week', cost: 8_000, family: 'hormone' },
  bute: { name: 'Painkiller', does: 'Races as if sound, but gets hurt more easily', cost: 1_500, family: 'pain' },
  drip: { name: 'Vitamin drip', does: '+15 condition now', cost: 4_000, family: 'fluid' },
  syrup: { name: 'Breathing syrup', does: 'This week’s race tires it a third less', cost: 3_000, family: 'breath' },
};
/** What a drip adds, and how much of a race's toll the syrup takes away. Each works less every time in one year. */
export const DRIP = 15, CLEARS = 0.33;
const AGAIN = [1, 0.6, 0.3, 0];
/** The blood test tells an owner everything about how a horse takes to medicine, for life. */
export const BLOODS = 2_500;
/** What an allergic reaction costs it besides the week. */
export const RASH = 15;
export const strength = (h: GameHorse, care: Care) => { const { family } = CARE[care]; return family ? DOSE[answerTo(h.life.genes, family)] * (care === 'drip' || care === 'syrup' ? AGAIN[Math.min(3, h.doses[care] ?? 0)]! : 1) : 1; };
/** An allergic horse comes out in hives: the medicine does nothing and it stays home this week. */
export function react(h: GameHorse) {
  h.life = { ...h.life, condition: Math.max(0, h.life.condition - RASH) };
  h.out = { name: 'an allergic reaction', weeks: 1, kind: 'week' };
  h.job = { name: 'rest', hard: false };
}
export const learn = (h: GameHorse, f: Family) => { if (!h.reacts.includes(f)) h.reacts.push(f); };
/** Gives it this week's treatment, once the bill is paid. */
export function treat(h: GameHorse, care: Care) {
  const { family } = CARE[care], how = family && answerTo(h.life.genes, family), by = strength(h, care);
  h.care = care;
  if (family) learn(h, family);
  if (how === 'allergic') { h.care = null; h.checked = true; return react(h); }
  if (care === 'ice' || (care === 'inject' && how === 'weak')) h.sore = Math.max(0, h.sore - 1) as Sore;
  else if (care === 'inject') h.sore = 0;
  if (care === 'drip') h.life = { ...h.life, condition: Math.min(100, h.life.condition + DRIP * by) };
  if (care === 'syrup') h.clears = CLEARS * by;
  h.doses[care] = (h.doses[care] ?? 0) + 1;
}
/** Whether this week's treatment keeps it out of a race. A horse that answers well to an injection can still run. */
export const sidelined = (h: GameHorse) => h.care === 'inject' && answerTo(h.life.genes, 'hormone') !== 'best';
/** What a painkiller, legal or not, hides: all of it, or half when it hardly works on this horse. */
const numbs = (h: GameHorse) => (h.care === 'bute' || h.dope?.what === 'block' ? (answerTo(h.life.genes, 'pain') === 'weak' ? 0.5 : 1) : 0);
export const CHECK = 1_000;
/** A stable with its own clinic pays half, and in some years everyone does. */
export const vetShare = (st: Season, s: Stable) => (s.levels.vet > 0 ? 0.5 : 1) * (year(st, 'vets') ? 0.5 : 1);
export const billFor = (st: Season, s: Stable, full: number) => full * vetShare(st, s);

const frail = (l: Life) => 1.25 - toughness(l.genes) / 200;
/** Tired legs give way sooner. */
const weary = (condition: number) => (condition >= 65 ? 1 : condition >= 45 ? 1.6 : condition >= 25 ? 2.4 : 3.2);
/** What soreness costs it on the day. */
export const ailing = (h: GameHorse) => AILS[h.sore]! * (1 - numbs(h));

const HURT = [0.045, 0.14, 0.3];
/** The chance that a race at this condition injures it. */
export const danger = (h: GameHorse) => Math.min(0.6, HURT[h.sore]! * frail(h.life) * weary(h.life.condition) * (h.dope?.what === 'block' ? 1.8 : h.care === 'bute' && answerTo(h.life.genes, 'pain') !== 'best' ? 1.3 : 1));

/** A week on the ranch: rest always takes soreness down a step, easier work sometimes does, and hard work can add some. */
export function settleLegs(st: Season, h: GameHorse, week: Week, s: Stable | null) {
  if (week === 'rest') h.sore = Math.max(0, h.sore - 1) as Sore;
  else if (week === 'light') { if (h.sore && roll(st) < 0.2 * healOf(s?.levels)) h.sore--; }
  else if (roll(st) < 0.12 * frail(h.life) * weary(h.life.condition) * legCare(st, h.owner)) h.sore = Math.min(2, h.sore + 1) as Sore;
  if (h.sore && h.owner && roll(st) < tub(h.life.genes, h.feed).legs) h.sore--;
  if (h.sore < 2) h.pushed = 0;
}

const NAMES: Record<Exclude<Injury['kind'], 'ban'>, string[]> = { week: ['a bruised foot', 'a pulled muscle', 'a cut leg', 'a stiff back'], season: ['a strained tendon', 'a chipped ankle', 'a cracked shin'], career: ['a torn tendon'] };
/** What a race did to its legs. Call it with the horse as it went to the gate, before the race tired it. */
export function afterRun(st: Season, h: GameHorse, slot: Slot, s: Stable | null): Injury | null {
  const was = h.sore, tough = frail(h.life) * weary(h.life.condition);
  if (was === 2) h.pushed++;
  const hurt = roll(st) < danger(h), worse = roll(st) < (slot === 'main' ? 0.45 : 0.32) * tough * legCare(st, h.owner) * (h.shod ? STRAIN : 1);
  if (hurt) {
    const x = roll(st);
    const kind = was === 2 && h.pushed > 1 && x < 0.12 ? 'career' : x < [0.06, 0.12, 0.3][was]! ? 'season' : 'week';
    const weeks = kind === 'week' ? (roll(st) < 0.7 ? 1 : 2) : kind === 'season' && (s?.levels.vet ?? 0) >= SEASON_HEALS_AT ? 3 : 99;
    h.out = { name: pick(st, NAMES[kind]), weeks, kind };
    h.sore = 0; // it rests while it mends
    h.pushed = 0;
    h.job = { name: 'rest', hard: false };
    return h.out;
  }
  if (worse) h.sore = Math.min(2, h.sore + 1) as Sore;
  return null;
}
/** One racing week closer to coming back. */
export function mend(st: Season, h: GameHorse) {
  if (!h.out || h.out.kind === 'career') return;
  h.out.weeks -= year(st, 'vets') && h.out.kind !== 'ban' ? 2 : 1;
  if (h.out.weeks < 1) h.out = null;
}
/** For the news, the day it happens. */
export const misses = ({ kind, weeks }: Injury) => (kind === 'career' ? 'Its racing days are over' : weeks > 6 ? 'It is out for the year' : `It misses ${weeks === 1 ? 'a week' : `${weeks} weeks`}`);
/** The chance that the track vet won't let a very sore horse run. A painkiller fools most of them. */
export const scratchOdds = (h: GameHorse) => (h.sore < 2 ? 0 : h.dope?.what === 'block' ? 0.04 : h.care === 'bute' ? 0.12 : 0.35);
/** "Out this week", for screens and for anyone looking over the fence. */
export const outFor = ({ kind, weeks }: Injury) => (kind === 'ban' ? (weeks === 1 ? 'Suspended this week' : `Suspended ${weeks} weeks`) : kind === 'career' ? 'Racing days are over' : weeks > 6 ? 'Out for the year' : weeks === 1 ? 'Out this week' : `Out ${weeks} weeks`);

/** What its owner knows. Anyone can see a horse that is very sore. A little soreness takes a vet, or a good clinic. */
export function legsOf(h: GameHorse, s: Stable): Sore | null {
  return h.sore === 2 || h.checked || h.care || s.levels.vet >= 3 ? h.sore : null;
}
