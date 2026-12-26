// What one stable may see of the season: everything about itself, and only the public side of others.
import type { Avatar } from '../engine/avatar';
import { cardsOf, ENTRY, taxOn, type Moment, type RaceCard, type Slot } from '../engine/calendar';
import { healOf, visitsOf, type Levels } from '../engine/buildings';
import { cantBreed, fairFee, firstLook, kinship, studs, type Closeness, type Stud } from '../engine/breeding';
import { career, foalsOf, likely, most, prime, spread } from '../engine/prospect';
import { legsOf, outFor, type Care, type Sore } from '../engine/health';
import { fit, PIECES, TACK, type Piece } from '../engine/tack';
import { ABILITIES, QUIRK_NAMES, TEMPER_NAMES, wetName, type Abilities, type Ability, type Temper } from '../engine/horse';
import { answerTo, FEED, tasteOf, type Answer, type Family, type Taste, abilitiesNow, afterWeek, bestAt, coatOf, FEEDS, habitsOf, likes, overall, shapeOf, tierOf, type Feed, type Shape, type Sex, type Tier } from '../engine/life';
import { appraise, cantBuy, nextBid, quickPrice, raise, selling } from '../engine/market';
import { STYLE_NAMES } from '../engine/names';
import { barred, horsesOf, JOBS, muddy, onBye, racesOf, buildCost, buildsIn, stableOf, stallsOf, upkeep, standings, trackFor, whereabouts, workOf, type GameHorse, type Job, type JobName, type Kin, type Line, type PayRow, type Season, type Stable } from '../engine/season';
import type { Weather } from '../engine/weather';
import { badHabit, personOf, riderOf, staffOf } from '../engine/people';
import type { Project } from '../engine/staff';
import { cardFor, doorstep, ridesOut, signings, type Door, type PersonView, type RideOut, type SignedView } from './staffView';
import { officeView, type OfficeView } from './officeView';
import { reportOn, scoutsView, sendingTo, type ReportView, type ScoutsView, type Sending } from './scoutView';
import { JUICE, WARE } from '../engine/shady';
import { tipCost } from '../engine/shady';
import { vetShare } from '../engine/health';
import { storyOf } from '../engine/headlines';
import { recap, type Recap } from '../engine/saga';
import { PERK } from '../engine/perks';
import { BUILDINGS, type Building } from '../engine/buildings';
import type { Hide } from '../tv/looks';

/** What anyone can see by looking over the fence. */
export interface Seen {
  id: string;
  name: string;
  /** "Bay filly, 3". */
  about: string;
  hide: Hide;
  foal: boolean;
  style: string;
  record: string;
  sire: string;
  dam: string;
  /** Overall and by ability. */
  tier: Tier;
  tiers: Record<Ability, Tier>;
  /** A fair price for a horse that looks like this. */
  worth: number;
  owner: string | null;
  /** "Out 2 weeks", when it is hurt. Anyone can see that. */
  out: string | null;
  hurt: string | null;
  /** What this stable's scouts or its owner have said about it, and what another look would take. */
  report?: ReportView | null;
  sending?: Sending;
}
/** What a week of something would do. */
export interface Guess {
  gain: number;
  shape: Shape;
}
export interface HorseView extends Seen {
  sex: Sex;
  age: number;
  place: GameHorse['place'];
  abilities: Abilities;
  best: string;
  shape: Shape;
  /** The number behind it, for a stable with a vet clinic. */
  points: number | null;
  /** How its legs are, or null when nothing shows and no vet has looked. */
  legs: Sore | null;
  care: Care | null;
  checked: boolean;
  /** Null until racing and schooling have shown it. */
  temper: string | null;
  mud: string | null;
  quirks: string | null;
  job: Job;
  feed: Feed;
  /** Known only once it has been tried. */
  favorite: Feed | null;
  tried: Feed[];
  /** What it thinks of each feed it has tried. */
  tastes: Partial<Record<Feed, Taste>>;
  /** A line about its stomach, from a parent this stable has fed. */
  fed: string | null;
  tack: Piece | null;
  kit: Piece[];
  /** For each piece: how it took to it once it has raced in it, and what this stable would guess from what it knows. */
  fits: Record<Piece, { raced: number; fit: number | null; guess: number | null }>;
  /** How it answers to each medicine and each family, where that is known. */
  meds: Partial<Record<Family, Answer>>;
  doses: Partial<Record<Care, number>>;
  jobs: Record<JobName, { easy: Guess; hard: Guess }>;
  feeds: Record<Feed, Guess>;
  earned: number;
  barred: Record<Slot, string | null>;
  quick: number;
  asking: number | null;
  consigned: boolean;
  /** Why she can't be bred now, or null when she can. */
  breed: string | null;
  carrying: string | null;
  /** Where it can be seen on the ranch. */
  seen: ReturnType<typeof whereabouts>;
  fee: number | null;
  fair: number;
  covers: number;
  hint: string | null;
  mayName: boolean;
  offers: { from: string; name: string; amount: number; give: Seen | null; back: number | null }[];
  /** Anyone can see its real numbers. */
  books: boolean;
  hall: boolean;
  /** A bad habit its owner knows about, which a trainer could cure. */
  bad: string | null;
  /** What is in it that shouldn't be. */
  dope: string | null;
}
export interface SaleView extends Seen {
  price: number;
  seller: string | null;
  cant: string | null;
}
export interface StudView {
  id: string;
  name: string;
  owner: string | null;
  fee: number;
  about: string;
  hide: Hide;
  /** His own letters, at the best age of his life. */
  tier: Tier;
  tiers: Record<Ability, Tier>;
  /** "20 starts, 6 wins, 2 of them big ones". */
  record: string;
  /** How his grown foals turned out: how many, and how many on each letter from F to S. */
  foals: number;
  spread: Record<Ability, number[]>;
  notes: string[];
  /** For each of this stable's mares, the letters a foal would likely fall between. */
  likely: Record<string, Record<Ability, [Tier, Tier]>>;
  /** How closely related he is to each of this stable's mares. */
  kin: Record<string, Closeness>;
}
export interface Runner extends Seen {
  color: string | null;
  mine: boolean;
  rider: string;
  odds: string;
  /** Why this stable can't claim it. */
  cant: string | null;
}
/** Two generations back, for a family page. */
export interface Pedigree {
  sire: Branch | null;
  dam: Branch | null;
}
export interface Branch {
  name: string;
  wins: number;
  sire: string | null;
  dam: string | null;
}
export interface WinnerView {
  name: string;
  hide: Hide;
  won: number;
  owner: { name: string; stable: string; color: string; look: Avatar } | null;
  rider: { id: string; name: string };
  trainer: { id: string; name: string } | null;
}
export interface SeasonView {
  now: Moment;
  over: boolean;
  years: number;
  /** What it has made this year so far, and the tax on that. */
  made: number;
  tax: number;
  cards: Record<Slot, RaceCard>;
  me: { id: string; name: string; cash: number; legend: number; place: number; stalls: { racing: number; breeding: number }; visits: number; levels: Levels; built: number; horses: HorseView[]; book: Line[]; wants: Record<Slot, string | null>; vote: boolean; claim: string | null; ready: boolean; bye: number | null; onBye: boolean; switched: boolean; project: Project | null };
  /** Everyone who rides or trains, best first. In race week, only this stable's own. */
  people: PersonView[];
  /** Who is at the door this week, and what somebody told this stable. */
  door: Door | null;
  word: { who: string; says: string } | null;
  promises: string[];
  /** Who would ride this stable's entries. */
  rides: Record<Slot, RideOut | null>;
  farewells: string[];
  office: OfficeView;
  /** Results of last week's drug tests, this stable's own first, and what the stewards took this week. */
  report: { bad: boolean; mine: boolean; says: string }[];
  sampled: string[];
  signed: SignedView[];
  moreToSign: boolean;
  table: { id: string; name: string; owner: string; color: string; legend: number; ready: boolean; horses: Seen[]; staff: string[] }[];
  family: Record<string, Pedigree>;
  market: SaleView[];
  /** Offers this stable has out. */
  offered: Record<string, { amount: number; give: string | null; back: number | null }>;
  scouts: ScoutsView;
  /** Other people's horses with a report, newest first. */
  scouted: Seen[];
  studs: StudView[];
  sale: { at: number; lots: (Seen & { start: number; sold: string | null })[]; high: { name: string; amount: number; mine: boolean } | null; next: number; steps: number[]; cant: string | null; live: boolean; left: number } | null;
  field: Record<Slot, Runner[]> | null;
  /** Each race's winner and its people, the next two, and what this stable's own horse did and earned. */
  /** This stable's runners that could wear mud shoes today. */
  shoes: { slot: Slot; id: string; name: string; on: boolean }[];
  results: { slot: Slot; top: { name: string; stable: string }[]; winner: WinnerView | null; mine: (PayRow & { place: number; entry: number; why: string | null })[] }[];
  weather: Weather | null;
  rain: number;
  /** This stable's horses that the track vet pulled out. */
  scratched: string[];
  riding: boolean;
  racing: boolean;
  left: number | null;
  news: string[];
  awards: string[];
  /** The front page. After the first year, `last` is how the old one ended. */
  paper: { title: string; lead: string; means: string; last: [string, string][]; stables: { name: string; color: string; owner: string; perk: string | null; mine: boolean }[]; final: boolean } | null;
  /** This year's rule, for the whole year. Null in the first. */
  rule: string | null;
  /** What this kind of year does to prices: the next level of each building, levels a year, a drug test and the vet. */
  costs: { build: Record<Building, number | null>; builds: number; tip: number; vet: number; upkeep: number };
  perk: { name: string; does: string } | null;
  /** The story of ten years, once they are over. */
  recap: Recap | null;
}

const COATS = { bay: 'Bay', darkbay: 'Dark bay', black: 'Black', chestnut: 'Chestnut', liver: 'Liver chestnut', grey: 'Gray' };
const WORDS: Record<Ability, string> = { speed: 'Speed', accel: 'Acceleration', stamina: 'Stamina', agility: 'Agility', grit: 'Grit' };
const kind = (h: GameHorse) => (h.life.sex === 'gelding' ? 'gelding' : h.life.age >= 5 ? (h.life.sex === 'colt' ? 'horse' : 'mare') : h.life.sex);
export const about = (h: GameHorse) => `${COATS[coatOf(h.life.genes)]} ${kind(h)}${h.life.age < 2 ? ' foal' : `, ${h.life.age}`}`;
export const hideOf = (h: GameHorse): Hide => ({ coat: coatOf(h.life.genes), marks: h.marks, ...(h.tack && { gear: h.tack }) });
const record = (h: GameHorse) => (h.record.starts ? `${h.record.starts} ${h.record.starts === 1 ? 'start' : 'starts'}, ${h.record.wins} ${h.record.wins === 1 ? 'win' : 'wins'}` : 'Unraced') + (h.asterisk ? '*' : '');
/** Quarter-mile steps read the way racing people say them. */
const span = ([a, b]: [number, number]) => {
  const say = (m: number) => (m < 0.9375 ? `${Math.round(m * 8)}f` : ['1 mile', '1 1/8', '1 1/4', '1 3/8', '1 1/2'][Math.min(4, Math.round((m - 1) * 8))]!);
  const from = say(a), to = say(b);
  return `${from} to ${to}${to.includes('/') ? ' miles' : ''}`;
};

/** `by` is the stable looking, for what it knows beyond the letters. */
export function seen(st: Season, h: GameHorse, by?: Stable): Seen {
  const a = abilitiesNow(h.life);
  return {
    id: h.id, name: h.life.name, about: about(h), hide: hideOf(h), foal: h.life.age < 2, style: STYLE_NAMES[h.life.genes.style[0]], record: record(h), sire: st.tree[h.sire]?.name ?? 'Unknown', dam: st.tree[h.dam]?.name ?? 'Unknown',
    tier: tierOf(overall(h.life), h.life.age), tiers: Object.fromEntries(ABILITIES.map((k) => [k, tierOf(a[k], h.life.age)])) as Record<Ability, Tier>, worth: appraise(st, h), owner: h.owner, out: h.out && outFor(h.out), hurt: h.out?.name ?? null,
    ...(by && h.owner !== by.id && { report: reportOn(st, by, h), sending: sendingTo(st, by, h) }),
  };
}

/** What its mother or father, if you own them, made of a feed it hasn't tried. Half of that is in it somewhere. */
function parents(st: Season, h: GameHorse): string | null {
  for (const id of [h.dam, h.sire]) {
    const p = st.horses[id], f = p?.owner === h.owner && p.tried.find((x) => !h.tried.includes(x) && tasteOf(p.life.genes, x) !== 'fine');
    if (p && f) return `${p.life.name}, its ${id === h.dam ? 'dam' : 'sire'}, ${{ loves: 'loves', dislikes: 'dislikes', sick: 'can’t handle', fine: '' }[tasteOf(p.life.genes, f)]} ${FEED[f].name.toLowerCase()}.`;
  }
  return null;
}
function mine(st: Season, h: GameHorse): HorseView {
  const owner = stableOf(st, h.owner)!;
  const l = h.life, g = l.genes, a = abilitiesNow(l), known = l.seasoning;
  for (const k of ABILITIES) a[k] = Math.round(a[k]);
  const favorite = h.tried.includes(likes(g)) ? likes(g) : null;
  /** A guess uses only what the owner knows, so an untried favorite stays a surprise. */
  const guess = (job: Job, feed: Feed): Guess => {
    const plain = { ...l, genes: h.tried.includes(feed) ? g : { ...g, feed: ['none', 'none'] as unknown as typeof g.feed, gut: [null, null] as typeof g.gut } };
    const next = afterWeek(plain, ...workOf(job), feed, trackFor(st, owner, h), healOf(owner.levels) * (h.dope?.what === 'roids' ? JUICE : 1));
    const was = abilitiesNow(l), now = abilitiesNow(next);
    return { gain: ABILITIES.reduce((n, k) => n + now[k] - was[k], 0), shape: shapeOf(next.condition) };
  };
  const quirks = habitsOf(l).map((q) => QUIRK_NAMES[q]);
  const mating = st.matings.find((m) => m.mare === h.id);
  return {
    ...seen(st, h), sex: l.sex, age: l.age, place: h.place, seen: whereabouts(st, h), abilities: a, best: span(bestAt(a)), shape: shapeOf(l.condition), points: owner.levels.vet > 0 ? Math.round(l.condition) : null, legs: legsOf(h, owner), care: h.care, checked: h.checked,
    temper: known >= 0.05 || h.told.includes('temper') ? TEMPER_NAMES[g.temper[0]] : null, mud: known >= 0.12 || h.told.includes('mud') ? wetName((g.wet[0] + g.wet[1]) / 2) : null, quirks: known >= 0.18 || h.told.includes('quirks') ? quirks.join(', ') || 'None' : null,
    job: h.job, feed: h.feed, favorite, tried: h.tried,
    tastes: Object.fromEntries(h.tried.map((f) => [f, tasteOf(g, f)])), fed: parents(st, h),
    tack: h.tack, kit: h.kit, meds: Object.fromEntries(h.reacts.map((f) => [f, answerTo(g, f)])), doses: h.doses,
    fits: Object.fromEntries(PIECES.map((p) => { const kt = known >= 0.05 || h.told.includes('temper'), kq = known >= 0.18 || h.told.includes('quirks'), n = h.worn[p] ?? 0; return [p, { raced: n, fit: n ? fit(g.temper[0], habitsOf(l), p) : null, guess: kt || kq ? fit(kt ? g.temper[0] : ('' as Temper), kq ? habitsOf(l) : [], p) : null }]; })) as HorseView['fits'],
    jobs: Object.fromEntries(JOBS.map((name) => [name, { easy: guess({ name, hard: false }, h.feed), hard: guess({ name, hard: name !== 'rest' }, h.feed) }])) as HorseView['jobs'],
    feeds: Object.fromEntries(FEEDS.map((f) => [f, guess(onBye(st, owner) || h.out ? { name: 'rest', hard: false } : h.job, f)])) as HorseView['feeds'],
    earned: h.record.earned, barred: { main: barred(st, h, 'main'), minor: barred(st, h, 'minor') }, quick: quickPrice(st, h), asking: h.asking, consigned: h.consigned,
    breed: cantBreed(st, h), carrying: mating ? st.tree[mating.stud]?.name ?? null : null, fee: h.fee, fair: fairFee(h), covers: h.covers, hint: l.age < 3 && !h.record.starts ? firstLook(h) : null,
    mayName: h.breeder === h.owner && !h.record.starts, books: h.books, offers: st.offers.filter((o) => o.horse === h.id).map((o) => ({ from: o.from, name: stableOf(st, o.from)!.name, amount: o.amount, back: o.back ?? null, give: o.with && st.horses[o.with] ? seen(st, st.horses[o.with]!, owner) : null })), hall: h.hall, bad: ((q) => (q && (known >= 0.18 || h.told.includes('quirks')) ? QUIRK_NAMES[q] : null))(badHabit(l)), dope: h.dope && (h.dope.left > 6 ? `${WARE[h.dope.what].name}, until next year` : h.dope.left > 1 ? `${WARE[h.dope.what].name}, ${h.dope.left} more races` : WARE[h.dope.what].name),
  };
}

const branch = (st: Season, id: string | null): Branch | null => {
  const k: Kin | undefined = id ? st.tree[id] : undefined;
  return k ? { name: k.name, wins: k.wins, sire: (k.sire && st.tree[k.sire]?.name) ?? null, dam: (k.dam && st.tree[k.dam]?.name) ?? null } : null;
};
/** Why a horse finished where it did, from things its owner can act on. */
function reason(st: Season, h: GameHorse, slot: Slot, place: number): string | null {
  if (place === 1) return null;
  const card = cardsOf(st.now.week)[slot], miles = card.distance / 1609.344, [low, high] = bestAt(abilitiesNow(h.life));
  const wet = (h.life.genes.wet[0] + h.life.genes.wet[1]) / 2;
  if (h.life.condition < 25) return 'Badly tired';
  if (h.tack && fit(h.life.genes.temper[0], habitsOf(h.life), h.tack) < 0) return `It hated the ${TACK[h.tack].name.toLowerCase()}`;
  if (miles > high + 0.1) return 'The race was too long for it';
  if (miles < low - 0.1) return 'The race was too short for it';
  if ((st.weather === 'heavy' || st.weather === 'light') && wet < -0.2) return 'It doesn’t like mud';
  const field = st.finish[slot]!.map((id) => st.horses[id]).filter((x): x is GameHorse => !!x).map((x) => overall(x.life)).sort((x, y) => y - x);
  return overall(h.life) < (field[2] ?? 0) - 3 ? 'Better horses in the race' : place <= 3 ? 'It ran well' : 'Not its day';
}

const wins = (starts: number, won: number, grand: number) => `${starts} ${starts === 1 ? 'start' : 'starts'}, ${won} ${won === 1 ? 'win' : 'wins'}${grand ? `, ${grand} of them big` : ''}`;
function studView(st: Season, x: Stud, mares: GameHorse[]): StudView {
  const h = st.horses[x.id], at = st.sires.findIndex((q) => q.id === x.id), pub = st.sires[at];
  const foals = foalsOf(st, x.id), n = foals.length, ran = pub && career(pub);
  const notes: string[] = [];
  if (n) {
    const poor = ABILITIES.filter((k) => foals.every((f) => 'FDC'.includes(f.tiers[k]))), rich = ABILITIES.filter((k) => foals.filter((f) => 'SA'.includes(f.tiers[k])).length > n / 2);
    if (n >= 5 && rich.length) notes.push(`More than half his foals had an A or better for ${WORDS[rich[0]!]}.`);
    if (n >= 5 && poor.length) notes.push(`No foal of his has done better than a C for ${WORDS[poor[0]!]}.`);
    const mood = most(foals.map((f) => f.temper))!, wet = foals.filter((f) => f.wet > 0.25).length, dry = foals.filter((f) => f.wet < -0.25).length;
    if (n >= 5 && mood.of > n * 0.35) notes.push(`${mood.of} of the ${n} are ${TEMPER_NAMES[mood.what].toLowerCase()}.`);
    if (n >= 5 && Math.max(wet, dry) > n * 0.25) notes.push(wet >= dry ? `${wet} love mud.` : `${dry} hate mud.`);
  }
  const coat = coatOf(x.genes);
  return {
    id: x.id, name: x.name, owner: stableOf(st, x.owner)?.name ?? null, fee: x.fee, about: `${COATS[coat]} stallion`, hide: { coat, marks: h?.marks ?? at * 37 + 5 }, ...prime(x.genes),
    record: ran ? wins(ran.starts, ran.wins, ran.grand) : h && h.record.starts ? wins(h.record.starts, h.record.wins, h.record.grand) : 'Never raced',
    foals: n, spread: Object.fromEntries(ABILITIES.map((k) => [k, spread(foals, k)])) as StudView['spread'], notes,
    likely: Object.fromEntries(mares.map((m) => { const now = abilitiesNow(m.life); return [m.id, Object.fromEntries(ABILITIES.map((k) => [k, likely(foals, m.life, now, k)]))]; })) as StudView['likely'],
    kin: Object.fromEntries(mares.map((m) => [m.id, kinship(st, m.id, x.id)])),
  };
}

/** The people behind a race's winner. */
function winnerOf(st: Season, slot: Slot): WinnerView | null {
  const row = st.paid[slot][0], h = row && st.horses[row.horse];
  if (!row || !h) return null;
  const s = stableOf(st, row.stable);
  return { name: row.name, hide: hideOf(h), won: row.won, owner: s ? { name: s.owner, stable: s.name, color: s.color, look: s.look } : null, rider: { id: row.rider.id, name: row.rider.name }, trainer: row.trainer && { id: row.trainer.id, name: row.trainer.name } };
}

/** The front page, for the TV and for a phone. */
export function paperView(st: Season, id: string | null): NonNullable<SeasonView['paper']> {
  const { title, lead, means } = storyOf(st);
  return {
    title, lead, means, final: st.now.year === st.years,
    last: st.now.year === 1 ? [] : [...st.awards.map((a) => { const [t, ...w] = a.split(': '); return [t!, w.join(': ')] as [string, string]; }), ...st.farewells.slice(0, 1).map((f) => ['Gone from the track', f.replace(/\.$/, '')] as [string, string])],
    stables: st.stables.map((s) => ({ name: s.name, color: s.color, owner: s.owner, perk: s.perk && PERK[s.perk].name, mine: s.id === id })),
  };
}

export function seasonView(st: Season, id: string, { left, racing, lot = 0, live = false, shown = 99 }: { left: number | null; racing: boolean; lot?: number; live?: boolean; shown?: number }): SeasonView {
  const s = stableOf(st, id)!, order = standings(st), { step } = st.now;
  const own = horsesOf(st, id);
  const open = (step === 'ranch' || step === 'auction') && !selling(st);
  const lotNow = st.sale.lots[st.sale.at];
  const next = nextBid(st);
  return {
    now: st.now, over: st.over, years: st.years, made: s.cash - s.opened, tax: st.now.year < st.years ? taxOn(s.cash - s.opened) : 0, cards: racesOf(st), office: officeView(st, s), sampled: step === 'results' ? st.samples.map((x) => x.name) : [],
    report: ['ranch', 'ceremony'].includes(step) ? [...st.report].map((r) => ({ bad: r.bad, mine: r.stable === id, says: r.says })).sort((a, b) => Number(b.mine) - Number(a.mine) || Number(b.bad) - Number(a.bad)) : [],
    me: {
      id, name: s.name, cash: s.cash, legend: s.legend, place: order.indexOf(s) + 1, stalls: stallsOf(s), visits: visitsOf(s.levels), levels: s.levels, built: s.built, horses: own.map((h) => mine(st, h)), book: [...s.book].reverse().slice(0, 14),
      wants: st.wants[id] ?? { main: null, minor: null }, vote: st.votes[id] ?? true, claim: st.claims[id] ?? null, ready: st.ready.includes(id), bye: s.bye, onBye: onBye(st, s), switched: st.switched.includes(id), project: st.projects[id] ?? null,
    },
    people: st.people.filter((p) => p.boss === id || ['signing', 'auction', 'ranch'].includes(step)).sort((a, b) => b.skill - a.skill).map((p) => cardFor(st, s, p)),
    door: step === 'ranch' ? doorstep(st, s) : null, word: st.words[id] ?? null,
    promises: st.promises.filter((x) => x.stable === id && x.week >= st.now.week).map((x) => `${personOf(st, x.who)?.name ?? 'Your jockey'} has your word for the ride in ${cardsOf(x.week).main.name}.`),
    rides: step === 'prep' ? ridesOut(st, s) : { main: null, minor: null }, farewells: st.farewells, signed: step === 'signed' ? signings(st, shown) : [], moreToSign: step === 'signed' && shown < st.signed.length,
    table: order.map((o) => ({
      id: o.id, name: o.name, owner: o.owner, color: o.color, legend: o.legend, ready: st.ready.includes(o.id), staff: step === 'signed' ? [] : [...staffOf(st, o.id, 'jockey'), ...staffOf(st, o.id, 'trainer')].map((p) => p.id),
      horses: o.id === id || selling(st) ? [] : horsesOf(st, o.id).filter((h) => h.life.age > 1).map((h) => seen(st, h, s)),
    })),
    family: Object.fromEntries(own.map((h) => [h.id, { sire: branch(st, h.sire), dam: branch(st, h.dam) }])),
    market: !open ? [] : Object.values(st.horses).filter((h) => h.asking !== null && h.owner !== id).map((h) => ({ ...seen(st, h, s), price: h.asking!, seller: stableOf(st, h.owner)?.name ?? null, cant: cantBuy(st, s, h, h.asking!) })).sort((a, b) => b.price - a.price),
    offered: Object.fromEntries(st.offers.filter((o) => o.from === id).map((o) => [o.horse, { amount: o.amount, give: (o.with && st.horses[o.with]?.life.name) || null, back: o.back ?? null }])),
    scouts: scoutsView(st, s), scouted: step !== 'ranch' ? [] : Object.entries(s.reports).filter(([x]) => st.horses[x] && st.horses[x]!.owner !== id).sort(([, a], [, b]) => b.year - a.year || b.week - a.week).slice(0, 8).map(([x]) => seen(st, st.horses[x]!, s)),
    studs: step !== 'ranch' ? [] : studs(st, id).map((x) => studView(st, x, own.filter((m) => m.life.sex === 'filly' && m.life.age > 1))).sort((a, b) => Number(!a.owner) - Number(!b.owner) || b.fee - a.fee),
    sale: step !== 'auction' ? null : {
      at: st.sale.at, lots: st.sale.lots.map((l) => ({ ...seen(st, st.horses[l.horse]!, s), start: l.start, sold: l.sold ? `${stableOf(st, l.sold.to)!.name}, $${Math.round(l.sold.for / 1000)}k` : null })),
      high: st.sale.high && { name: stableOf(st, st.sale.high.stable)!.name, amount: st.sale.high.amount, mine: st.sale.high.stable === id }, next, steps: [next, next + raise(next), next + raise(next) * 3],
      cant: !lotNow ? null : lotNow.seller === id ? 'You are selling this one' : cantBuy(st, s, st.horses[lotNow.horse]!, next), live, left: lot,
    },
    field: step !== 'gate' && step !== 'race' ? null : (Object.fromEntries((['main', 'minor'] as Slot[]).map((slot) => [slot, st.field[slot].map((x, i) => {
      const h = st.horses[x]!, price = cardsOf(st.now.week)[slot].claiming;
      return { ...seen(st, h, s), color: stableOf(st, h.owner)?.color ?? null, mine: h.owner === id, rider: riderOf(st, st.riders[slot][i]).name, odds: st.odds[slot][i] ?? '', cant: price ? cantBuy(st, s, h, price) : 'Not a claiming race' };
    })])) as Record<Slot, Runner[]>),
    shoes: step !== 'gate' ? [] : (['main', 'minor'] as Slot[]).flatMap((slot) => (muddy(st, slot) ? st.field[slot].map((x) => st.horses[x]!).filter((h) => h.owner === s.id).map((h) => ({ slot, id: h.id, name: h.life.name, on: h.shod })) : [])),
    results: step !== 'results' ? [] : (['main', 'minor'] as Slot[]).map((slot) => ({
      winner: winnerOf(st, slot),
      slot, top: st.finish[slot]!.slice(1, 3).map((x) => ({ name: st.tree[x]?.name ?? '', stable: stableOf(st, st.horses[x]?.owner ?? null)?.name ?? '' })),
      mine: Object.entries(st.wants[id] ?? {}).filter(([k, h]) => k === slot && h).map(([, h]) => { const place = st.finish[slot]!.indexOf(h!) + 1; return { ...st.paid[slot].find((r) => r.horse === h)!, place, entry: racesOf(st)[slot].purse * ENTRY, why: st.horses[h!]?.out ? `Came back with ${st.horses[h!]!.out!.name}` : st.horses[h!] ? reason(st, st.horses[h!]!, slot, place) : null }; }),
    })),
    weather: ['gate', 'race', 'results'].includes(step) ? st.weather : null,
    scratched: st.scratched.filter((x) => st.horses[x]?.owner === id).map((x) => st.tree[x]!.name), rain: st.rain, riding: st.riding, racing, left, news: st.news, awards: st.awards,
    paper: step === 'paper' ? paperView(st, id) : null, rule: st.headline && storyOf(st).means, perk: s.perk && PERK[s.perk], recap: st.over ? recap(st, s) : null,
    costs: { build: Object.fromEntries(BUILDINGS.map((b) => [b, buildCost(st, s.levels[b])])) as SeasonView['costs']['build'], builds: buildsIn(st), tip: tipCost(st), vet: vetShare(st, s), upkeep: upkeep(s) },
  };
}
