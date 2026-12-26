// The whole game between races, as pure rules: apply(state, action) → { state, events }.
// This file is the calendar's side of it: what a stable may do in each step, and what happens as one ends.
import { after, cardsOf, ENTRY, OPENING, SEASONS, taxOn, WEEKS, type Moment, type Slot } from './calendar';
import { BUILDING_NAMES, BUILDS, drillOf, easeOf, healOf, OPEN, PAIRS_AT, priceOf, reachOf, STEPS, START, type Building } from './buildings';
import { born, type Avatar } from './avatar';
import { bringIn, cantBreed, fairFee, foaling, FOAL_WEEK, mate, studs } from './breeding';
import { meeting } from './circuit';
import { groundFor } from './conditions';
import { pick, roll } from './dice';
import { LONGEST } from './horseNames';
import { afterRun, ailing, billFor, BLOODS, CARE, CHECK, mend, misses, scratchOdds, settleLegs, treat, type Care } from './health';
import type { Ability, Horse } from './horse';
import { answerTo, FAMILIES, overall, afterRace, afterWeek, tub, birthday, FEED, geld, raceDay, tired, type Feed, type Week } from './life';
import { print, WETTER, year } from './headlines';
import { appraise, buy, buyPlain, cantBid, cantBuy, cantTrade, hammer, openingSale, quickSell, selling, settleClaims, stockBarn, trade } from './market';
import { coach, badHabit, firstPeople, mount, personOf, riderOf, seatRiders, staffOf, trainerOf } from './people';
import { bounty, paySheet, place } from './placing';
import { inherit, type Perk } from './perks';
import { predict } from './predict';
import { closeYear, meetings } from './saga';
import { deal, JUICE, lifted, rounds, sampling, sendAway, tipOff, turnUp, verdicts, whispers, type Cheat } from './shady';
import { comeBack, newTrips, preview, recall, scout, shut as shutGates } from './scouting';
import { check, host, noTally, pitch, signDeal, type Terms } from './sponsors';
import { answerVisit, dinner, hire, knock, letGo, offerJob, openSigning, opinion, plan, settlePeople, settlePride, signAll, type Project } from './staff';
import {
  barred, buildCost, buildsIn, clean, fillPool, first, freeStalls, GATES, horsesOf, nextSire, nobody, onBye, pay, PLAIN_PRICE, pruneTree, publicSires, racesOf,
  stableOf, upkeep, START_CASH, type GameHorse, type Job, type Season, type Stable,
} from './state';
import { MUD_SHOES, PIECE_COST, TACK, wear, type Piece } from './tack';
import { layoutFor } from './track';
import type { Weather } from './weather';

export * from './state';
export { paySheet } from './placing';

export type SeasonAction =
  | { type: 'job'; stable: string; horse: string; job: Job }
  | { type: 'feed'; stable: string; horse: string; feed: Feed }
  | { type: 'enter'; stable: string; slot: Slot; horse: string | null }
  | { type: 'vote'; stable: string; ride: boolean }
  | { type: 'claim'; stable: string; target: string | null }
  | { type: 'bye'; stable: string; on: boolean }
  /** From the sale barn or a stable that is asking for a price. */
  | { type: 'buy'; stable: string; target: string }
  | { type: 'buyPlain'; stable: string; age: 2 | 3 }
  /** To a little-known barn, on the spot. */
  | { type: 'sell'; stable: string; horse: string }
  | { type: 'ask'; stable: string; horse: string; price: number | null }
  | { type: 'consign'; stable: string; horse: string; on: boolean }
  | { type: 'offer'; stable: string; target: string; amount: number | null; with?: string }
  | { type: 'answer'; stable: string; horse: string; from: string; yes: boolean; back?: number }
  | { type: 'bid'; stable: string; lot: number; amount: number }
  | { type: 'breed'; stable: string; horse: string; stud: string }
  | { type: 'fee'; stable: string; horse: string; fee: number | null }
  | { type: 'retire'; stable: string; horse: string }
  /** Brings a waiting horse into a stall, in place of another when they are full. */
  | { type: 'swap'; stable: string; horse: string; out: string | null }
  | { type: 'geld'; stable: string; horse: string }
  | { type: 'rename'; stable: string; horse: string; name: string }
  | { type: 'name'; stable: string; name: string }
  /** Calls the vet to look at a horse, or to treat it. */
  | { type: 'vet'; stable: string; horse: string; care: Care | 'check' | 'blood' }
  /** Buys a piece of tack, puts one on or takes it off, or has mud shoes put on for the day. */
  | { type: 'tack'; stable: string; horse: string; piece: Piece | null }
  | { type: 'shoes'; stable: string; horse: string; on: boolean }
  /** Adds a level to a building. */
  | { type: 'build'; stable: string; what: Building }
  /** An offer on Signing Day, or null to take it back. */
  | { type: 'sign'; stable: string; who: string; amount: number | null }
  /** Takes on someone without a job, or lets someone go. */
  | { type: 'hire'; stable: string; who: string }
  | { type: 'letGo'; stable: string; who: string }
  /** Puts the jockey on the minor race instead, or back. */
  | { type: 'switch'; stable: string; on: boolean }
  /** Answers whoever came to the door. */
  | { type: 'reply'; stable: string; yes: boolean }
  | { type: 'opinion'; stable: string; who: string; horse: string }
  | { type: 'dinner'; stable: string; who: string }
  /** What the trainer does with the bye week. */
  | { type: 'plan'; stable: string; project: Project | null }
  /** Takes one of the spring's three sponsors. */
  | { type: 'sponsor'; stable: string; terms: Terms }
  /** Puts more money into this week's main race. */
  | { type: 'host'; stable: string }
  /** Buys something it shouldn't, or sends the man away. */
  | { type: 'deal'; stable: string; horse: string; what: Cheat }
  | { type: 'sendAway'; stable: string }
  /** Pays to have a rival's runner tested, or null to forget it. */
  | { type: 'tipOff'; stable: string; target: string | null }
  /** Sends a scout to a horse or to a whole stable, or calls one back. */
  | { type: 'scout'; stable: string; target: string; off?: boolean }
  | { type: 'watch'; stable: string; who: string; off?: boolean }
  /** Closes the gates to scouts for a week. */
  | { type: 'shut'; stable: string; on: boolean }
  /** Lets anyone see a horse's real numbers. */
  | { type: 'books'; stable: string; horse: string; on: boolean }
  | { type: 'ready'; stable: string; on: boolean }
  /** From the TV: someone who came late takes over a computer stable as it stands. */
  | { type: 'takeOver'; stable: string; owner: string; look?: Avatar }
  | { type: 'finish'; slot: Slot; order: string[] }
  /** From the TV: the hammer falls on the horse in the ring. */
  | { type: 'hammer' }
  /** From the TV: the clock ran out, everyone is ready, or the host moves things along. */
  | { type: 'next' }
  | { type: 'playOn' };
export type SeasonEvent = { type: 'step'; now: Moment } | { type: 'refused'; stable: string; why: string };

export interface Founder {
  id: string;
  name: string;
  owner: string;
  color: string;
  look?: Avatar;
  cpu: boolean;
  perk?: Perk | null;
}
/** An owner nobody dressed still looks like somebody. */
export const ownerLook = (s: { id: string; owner: string }) => born(s.id + s.owner, s.owner.split(' ')[0]!, 'owner');
export function newSeason(founders: Founder[], seed: number): Season {
  const st: Season = {
    seed, now: OPENING, over: false, years: SEASONS, nextId: 1, stables: [], horses: {}, tree: {}, sires: [], matings: [], sale: { lots: [], at: -1, high: null }, offers: [],
    ready: [], wants: {}, votes: {}, claims: {}, scratched: [], riding: true, rain: 0, weather: 'clear', field: { main: [], minor: [] }, odds: { main: [], minor: [] }, finish: { main: null, minor: null }, paid: { main: [], minor: [] }, ...nobody(), news: [], awards: [],
  };
  publicSires(st);
  for (const f of founders) {
    st.stables.push({ ...f, look: f.look ?? ownerLook(f), cash: START_CASH, opened: START_CASH, legend: 0, before: 0, levels: { ...START }, built: 0, bye: null, book: [], ...clean(), perk: f.perk ?? null });
    // Everyone starts level: a colt for the classics and an older filly.
    first(st, f.id, 3, 'colt');
    first(st, f.id, 4, 'filly');
  }
  spring(st);
  firstPeople(st);
  for (const s of st.stables) inherit(st, s);
  fillPool(st);
  openingSale(st);
  stockBarn(st);
  return st;
}

/** A new year for the businessmen, honest and otherwise. */
function spring(st: Season) {
  for (const s of st.stables) {
    if (s.deal?.met) s.friend = s.deal.brand;
    Object.assign(s, { deal: null, tally: noTally(), hosted: false });
    pitch(st, s);
  }
  rounds(st);
}

/** Two wins in the classics or the Championship earn a place, when the horse stops racing. */
export const HALL_WINS = 2;
export const HALL_LEGEND = 10;
function hallOfFame(st: Season, s: Stable, h: GameHorse) {
  if (h.hall || h.record.grand < HALL_WINS) return;
  h.hall = true;
  if (s.saga.stars[h.id]) s.saga.stars[h.id]!.hall = true;
  s.legend += HALL_LEGEND;
  st.news.unshift(`${h.life.name} of ${s.name} enters the Hall of Fame.`);
}

export function apply(prev: Season, action: SeasonAction): { state: Season; events: SeasonEvent[] } {
  const st = structuredClone(prev);
  const events: SeasonEvent[] = [];
  const same = { state: prev, events };
  const done = { state: st, events };
  const { step, week } = st.now;

  if (action.type === 'next') {
    if (st.over || selling(st) || (step === 'race' && (!st.finish.main || !st.finish.minor))) return same;
    if (step === 'auction' && st.sale.at < 0) {
      // The catalogue closes and the first horse comes into the ring.
      st.sale.at = 0;
      st.ready = [];
      return done;
    }
    leave(st);
    if (!st.over) {
      st.now = after(st.now);
      arrive(st);
      events.push({ type: 'step', now: st.now });
    }
    return done;
  }
  if (action.type === 'hammer') {
    if (!selling(st)) return same;
    hammer(st);
    return done;
  }
  if (action.type === 'playOn') {
    if (!st.over) return same;
    st.over = false;
    st.years += SEASONS;
    st.now = after(st.now);
    arrive(st);
    return { state: st, events: [{ type: 'step', now: st.now }] };
  }
  if (action.type === 'finish') {
    const field = st.field[action.slot];
    if (step !== 'race' || st.finish[action.slot] || [...action.order].sort().join() !== [...field].sort().join()) return same;
    st.finish[action.slot] = action.order;
    return done;
  }

  const s = stableOf(st, action.stable);
  if (!s || st.over) return same;
  if (action.type === 'takeOver') {
    if (!s.cpu) return same;
    st.news.unshift(`${action.owner} takes over ${s.name} from ${s.owner}.`);
    s.cpu = false;
    s.owner = action.owner;
    if (action.look) s.look = action.look;
    st.ready = st.ready.filter((id) => id !== s.id);
    return done;
  }
  const no = (why: string) => ({ state: prev, events: [{ type: 'refused', stable: s.id, why } as SeasonEvent] });
  const mine = 'horse' in action && action.horse ? st.horses[action.horse] : undefined;
  if ('horse' in action && action.horse && mine?.owner !== s.id) return no('That horse isn’t yours');
  const target = 'target' in action && action.target ? st.horses[action.target] : undefined;
  /** Buying, selling and retiring happen at the ranch, or before the opening auction starts and after it ends. */
  const open = step === 'ranch' || (step === 'auction' && !selling(st));
  const listed = (h?: GameHorse) => step === 'auction' && st.sale.at < st.sale.lots.length && st.sale.lots.some((l) => l.horse === h?.id);
  if (['sell', 'ask', 'retire', 'offer', 'answer', 'buy'].includes(action.type) && (listed(mine) || listed(target))) return no('It’s already in tonight’s sale');
  const shut = 'Not until you’re back at the ranch';

  switch (action.type) {
    case 'job':
      if (step !== 'ranch') return no('Training is set at the ranch');
      if (onBye(st, s)) return no('Everyone rests on a bye');
      if (mine!.place !== 'racing') return no('Only a horse in a racing stall can train');
      if (mine!.out) return no(mine!.out.kind === 'ban' ? 'It is suspended' : 'It has to rest until it heals');
      if (mine!.care === 'ice' && action.job.hard) return no('No hard work with its legs in wraps');
      if (action.job.also && (s.levels.track < PAIRS_AT || action.job.also === action.job.name || ['rest', 'school'].includes(action.job.name))) return no('That needs a better training track');
      mine!.job = { name: action.job.name, hard: action.job.hard && action.job.name !== 'rest', ...(action.job.also && { also: action.job.also }) };
      break;
    case 'feed':
      if (step !== 'ranch') return no('Feed is set at the ranch');
      if (mine!.place !== 'racing') return no('Only a horse in a racing stall needs special feed');
      mine!.feed = action.feed;
      break;
    case 'bye':
      if (step !== 'ranch') return no('A bye is taken at the ranch');
      if (week === WEEKS && s.bye === WEEKS) return no('This is the last week, so the bye falls here');
      if (action.on ? s.bye !== null && s.bye !== week : s.bye !== week) return no('You already took this year’s bye');
      s.bye = action.on ? week : null;
      break;
    case 'enter': {
      if (step !== 'prep') return no('Entries open after the ranch');
      const wants = (st.wants[s.id] ??= { main: null, minor: null });
      const other: Slot = action.slot === 'main' ? 'minor' : 'main';
      if (mine) {
        const why = barred(st, mine, action.slot);
        if (why) return no(why);
        if (wants[other] === mine.id || onBye(st, s)) wants[other] = null; // one race a week, and one horse on a bye
      }
      wants[action.slot] = action.horse;
      break;
    }
    case 'vote':
      if (step !== 'gate') return no('The vote is held at the gate');
      st.votes[s.id] = action.ride;
      break;
    case 'claim': {
      const price = cardsOf(week).minor.claiming;
      if (step !== 'gate' || !price) return no('There is no claiming race now');
      if (!action.target) delete st.claims[s.id];
      else {
        if (!target || !st.field.minor.includes(target.id)) return no('That horse isn’t in the race');
        const why = cantBuy(st, s, target, price);
        if (why) return no(why);
        st.claims[s.id] = target.id;
      }
      break;
    }

    case 'buy': {
      if (!open) return no(shut);
      if (!target || target.asking === null) return no('That horse has been sold');
      const why = cantBuy(st, s, target, target.asking);
      if (why) return no(why);
      buy(st, s, target, target.asking);
      break;
    }
    case 'buyPlain':
      if (!open) return no(shut);
      if (freeStalls(st, s) < 1) return no('No free racing stall');
      // A stable with nothing left to race may always have one on credit.
      if (s.cash < PLAIN_PRICE && horsesOf(st, s.id, 'racing').length) return no('Not enough cash');
      buyPlain(st, s, action.age);
      break;
    case 'sell':
      if (!open) return no(shut);
      if (mine!.life.age < 2) return no('A foal stays with its mother until it is 2');
      if (st.matings.some((m) => m.mare === mine!.id)) return no('She is carrying your foal until week 4');
      hallOfFame(st, s, mine!);
      quickSell(st, s, mine!);
      bringIn(st, s);
      break;
    case 'ask':
    case 'consign':
      if (!open) return no(shut);
      if (mine!.life.age < 2) return no('A foal stays with its mother until it is 2');
      if (st.matings.some((m) => m.mare === mine!.id)) return no('She is carrying your foal until week 4');
      if (action.type === 'ask') mine!.asking = action.price;
      else if (step === 'auction') return no('This year’s auction is already set');
      else mine!.consigned = action.on;
      break;
    case 'books':
      if (!open) return no(shut);
      if (mine!.life.age < 2) return no('Its numbers show when it turns 2');
      mine!.books = action.on;
      break;
    case 'offer': {
      if (!open) return no(shut);
      const old = st.offers.find((o) => o.from === s.id && o.horse === action.target);
      st.offers = st.offers.filter((o) => o !== old);
      if (action.amount === null) break;
      const owner = stableOf(st, target?.owner ?? null);
      if (!target || !owner || target.life.age < 2) return no('That horse isn’t for sale');
      const give = action.with ? st.horses[action.with] : undefined;
      if (action.with && (!give || listed(give))) return no('That horse can’t be part of it');
      if (!give && !action.amount) return no('Offer something for it');
      const why = cantTrade(st, s, target, action.amount, give);
      if (why) return no(why);
      // Meeting the owner's own price settles it.
      if (old?.back !== undefined && action.amount >= old.back && old.with === action.with) {
        if (st.matings.some((m) => m.mare === target.id)) return no('She is carrying a foal until week 4');
        if (give) { trade(st, s, target, action.amount, give); bringIn(st, s); }
        else buy(st, s, target, action.amount);
        bringIn(st, owner);
        break;
      }
      st.offers.push({ from: s.id, horse: target.id, amount: action.amount, ...(give && { with: give.id }) });
      break;
    }
    case 'answer': {
      if (!open) return no(shut);
      const deal = st.offers.find((o) => o.from === action.from && o.horse === action.horse);
      if (!deal) return no('That offer is gone');
      if (action.back !== undefined) {
        if (action.back <= deal.amount) return no('Ask for more than the offer');
        deal.back = action.back;
        break;
      }
      st.offers = st.offers.filter((o) => o !== deal);
      if (!action.yes) break;
      if (st.matings.some((m) => m.mare === mine!.id)) return no('She is carrying your foal until week 4');
      const buyer = stableOf(st, deal.from)!;
      const give = deal.with ? st.horses[deal.with] : undefined;
      if ((deal.with && !give) || cantTrade(st, buyer, mine!, deal.amount, give)) return no(`${buyer.name} can’t take the horse any more`);
      if (give) { trade(st, buyer, mine!, deal.amount, give); bringIn(st, buyer); }
      else buy(st, buyer, mine!, deal.amount);
      bringIn(st, s);
      break;
    }
    case 'bid': {
      if (action.lot !== st.sale.at) return no('That horse has already sold');
      const why = cantBid(st, s, action.amount);
      if (why) return no(why);
      st.sale.high = { stable: s.id, amount: action.amount };
      st.ready = st.ready.filter((id) => id !== s.id); // Ready during a lot means passing on it
      break;
    }

    case 'breed': {
      const why = cantBreed(st, mine!);
      if (why) return no(why);
      const stud = studs(st, s.id).find((x) => x.id === action.stud);
      if (!stud) return no('That stallion isn’t available');
      if (s.cash < stud.fee) return no('Not enough cash');
      mate(st, s, mine!, stud);
      break;
    }
    case 'fee':
      if (mine!.life.sex !== 'colt' || mine!.place !== 'breeding') return no('Only a retired stallion can stand at stud');
      mine!.fee = action.fee;
      break;
    case 'retire':
      if (!open) return no(shut);
      if (mine!.life.sex === 'gelding') return no('A gelding can’t have foals');
      if (mine!.life.age < 3) return no('Too young to breed');
      if (mine!.place === 'breeding') return no('Already retired');
      if (freeStalls(st, s, 'breeding') < 1) return no('No free breeding stall');
      Object.assign(mine!, { place: 'breeding', asking: null, consigned: false, job: { name: 'rest', hard: false }, feed: 'oats' });
      if (mine!.life.sex === 'colt') mine!.fee = fairFee(mine!);
      hallOfFame(st, s, mine!);
      bringIn(st, s);
      break;
    case 'swap': {
      if (!open) return no(shut);
      if (mine!.place !== 'field' || mine!.life.age < 2) return no('That horse isn’t waiting for a stall');
      const out = action.out ? st.horses[action.out] : undefined;
      if (out && (out.owner !== s.id || out.place !== 'racing')) return no('That horse isn’t in a stall');
      if (!out && freeStalls(st, s) < 1) return no('No free racing stall');
      if (out) Object.assign(out, { place: 'field', job: { name: 'rest', hard: false }, feed: 'oats' });
      mine!.place = 'racing';
      break;
    }
    case 'geld':
      if (step !== 'ranch' || mine!.life.sex !== 'colt' || mine!.place !== 'racing') return no('Only a racing colt, at the ranch');
      mine!.life = geld(mine!.life);
      st.tree[mine!.id]!.sex = 'gelding';
      break;
    case 'rename': {
      const name = action.name.replace(/\s+/g, ' ').trim().slice(0, LONGEST);
      if (mine!.breeder !== s.id || mine!.record.starts) return no('You can name a horse you bred, before its first race');
      if (!name || Object.values(st.tree).some((k) => k !== st.tree[mine!.id] && k.name.toLowerCase() === name.toLowerCase())) return no('That name is taken');
      mine!.life.name = st.tree[mine!.id]!.name = name;
      break;
    }
    case 'name': {
      const name = action.name.replace(/\s+/g, ' ').trim().slice(0, 20);
      if (!name || st.stables.some((o) => o !== s && o.name.toLowerCase() === name.toLowerCase())) return no('Pick another name');
      s.name = name;
      break;
    }
    case 'vet': {
      const care = action.care, check = care === 'check', blood = care === 'blood', bill = billFor(st, s, check ? CHECK : blood ? BLOODS : CARE[care as Care].cost);
      if (step !== 'ranch') return no('The vet comes to the ranch');
      if (mine!.place !== 'racing') return no('The vet sees horses in racing stalls');
      if (mine!.out) return no('It only needs rest now');
      if (check ? mine!.checked : blood ? mine!.reacts.length === FAMILIES.length : mine!.care) return no(blood ? 'Its blood has been tested' : 'Already seen this week');
      if (!check && !blood && CARE[care].family && mine!.reacts.includes(CARE[care].family) && answerTo(mine!.life.genes, CARE[care].family) === 'allergic') return no('It is allergic to that');
      if (s.cash < bill) return no('Not enough cash');
      if (check) mine!.checked = true;
      else if (blood) mine!.reacts = [...FAMILIES];
      else {
        if (care === 'ice') mine!.job.hard = false;
        treat(mine!, care);
      }
      pay(st, s, `Vet, ${mine!.life.name}`, -bill);
      break;
    }
    case 'tack': {
      const { piece } = action;
      if (step !== 'ranch' && step !== 'prep') return no('Tack is declared with the entries');
      if (mine!.place !== 'racing') return no('Only racehorses wear it');
      if (piece && !mine!.kit.includes(piece)) {
        if (s.cash < PIECE_COST) return no('Not enough cash');
        pay(st, s, `${TACK[piece].name}, ${mine!.life.name}`, -PIECE_COST);
        mine!.kit.push(piece);
      }
      mine!.tack = piece;
      break;
    }
    case 'shoes': {
      const slot = (['main', 'minor'] as Slot[]).find((x) => st.field[x].includes(mine!.id));
      if (step !== 'gate' || !slot) return no('The blacksmith waits for the weather');
      if (!muddy(st, slot)) return no('Mud shoes are only for a wet dirt track');
      if (mine!.shod === action.on) break;
      if (action.on && s.cash < MUD_SHOES) return no('Not enough cash');
      pay(st, s, action.on ? `Mud shoes, ${mine!.life.name}` : 'The blacksmith takes them back', action.on ? -MUD_SHOES : MUD_SHOES);
      mine!.shod = action.on;
      break;
    }
    case 'build': {
      const level = s.levels[action.what], price = buildCost(st, level);
      if (step !== 'ranch') return no('Building waits until you’re back at the ranch');
      if (!OPEN.includes(action.what)) return no('That building isn’t open yet');
      if (price === null) return no('It can’t get any better');
      if (s.built >= buildsIn(st)) return no(`You can add ${buildsIn(st)} levels a year`);
      if (s.cash < price) return no('Not enough cash');
      s.levels[action.what]++;
      s.built++;
      pay(st, s, `${BUILDING_NAMES[action.what]}, level ${level + 1}`, -price);
      if (STEPS[action.what][level + 1]) st.news.push(`${s.name} has improved its ${BUILDING_NAMES[action.what].toLowerCase()}.`);
      bringIn(st, s);
      break;
    }
    case 'sign': {
      if (step !== 'signing') return no('Offers go in on Signing Day');
      const why = offerJob(st, s, action.who, action.amount);
      if (why) return no(why);
      st.ready = st.ready.filter((id) => id !== s.id);
      break;
    }
    case 'hire':
    case 'letGo': {
      const who = personOf(st, action.who);
      if (step !== 'ranch' && step !== 'auction') return no(shut);
      if (!who) return no('They have moved on');
      if (st.now.year === 1 && (who.boss || staffOf(st, s.id, who.role).length)) return no('Everyone starts with the same help. Signing Day comes next winter');
      if (action.type === 'letGo') {
        if (who.boss !== s.id) return no(`${who.name} doesn’t work for you`);
        letGo(st, s, who);
        break;
      }
      const why = hire(st, s, who);
      if (why) return no(why);
      break;
    }
    case 'switch':
      if (step !== 'prep') return no('Riders are named with the entries');
      st.switched = st.switched.filter((id) => id !== s.id);
      if (action.on) st.switched.push(s.id);
      break;
    case 'reply':
    case 'opinion':
    case 'dinner':
    case 'plan': {
      if (step !== 'ranch') return no(shut);
      const who = 'who' in action ? personOf(st, action.who) : null;
      if ('who' in action && !who) return no('They have moved on');
      const why = action.type === 'reply' ? answerVisit(st, s, action.yes) : action.type === 'plan' ? plan(st, s, action.project) : action.type === 'dinner' ? dinner(st, s, who!) : opinion(st, s, who!, mine!);
      if (why) return no(why);
      break;
    }
    case 'sponsor': {
      if (step !== 'ranch' && step !== 'auction') return no(shut);
      const why = signDeal(st, s, action.terms);
      if (why) return no(why);
      break;
    }
    case 'host':
    case 'deal':
    case 'sendAway': {
      if (step !== 'ranch') return no(shut);
      const why = action.type === 'host' ? host(st, s) : action.type === 'deal' ? deal(st, s, mine!, action.what) : sendAway(st, s);
      if (why) return no(why);
      break;
    }
    case 'scout':
    case 'watch': {
      const to = action.type === 'scout' ? { horse: target } : { stable: stableOf(st, action.who) };
      const why = action.off ? (step === 'ranch' ? recall(st, s, action.type === 'scout' ? action.target : action.who) : 'They have already gone') : scout(st, s, to);
      if (why) return no(why);
      break;
    }
    case 'shut': {
      if (step !== 'ranch') return no(shut);
      const why = shutGates(st, s, action.on);
      if (why) return no(why);
      break;
    }
    case 'tipOff': {
      if (step !== 'gate') return no('The stewards want to see the field first');
      const why = tipOff(st, s, target);
      if (why) return no(why);
      break;
    }
    case 'ready':
      st.ready = st.ready.filter((id) => id !== s.id);
      if (action.on) st.ready.push(s.id);
      break;
  }
  return done;
}

/** A job in the terms `afterWeek` takes. */
export const workOf = ({ name, hard, also }: Job): [Week, Ability[], boolean] => [name === 'rest' ? 'rest' : hard ? 'hard' : 'light', name === 'rest' || name === 'school' ? [] : also ? [name, also] : [name], name === 'school'];

/** What its owner's training track and trainer do for a horse. */
export const trackFor = (st: Season, s: Stable, h: GameHorse) => coach(trainerOf(st, s.id), h, { drill: drillOf(s.levels), reach: reachOf(s.levels, h.life.age) });

/** What happens as a step ends. */
function leave(st: Season) {
  const { step } = st.now;
  if (step === 'ranch') {
    for (const s of st.stables) {
      const home = horsesOf(st, s.id).filter((h) => h.life.age > 1);
      pay(st, s, `Upkeep, ${home.length} ${home.length === 1 ? 'horse' : 'horses'}`, -upkeep(s) * home.length);
      pay(st, s, 'Feed', -home.reduce((n, h) => n + FEED[h.feed].cost, 0));
      for (const h of home) {
        const job: Job = onBye(st, s) || h.place !== 'racing' || h.out ? { name: 'rest', hard: false } : h.job;
        const own = trackFor(st, s, h), trainer = trainerOf(st, s.id);
        h.life = afterWeek(h.life, ...workOf(job), h.feed, own, healOf(s.levels) * (h.dope?.what === 'roids' ? JUICE : 1));
        if (trainer && h.place === 'racing') trainer.knows[h.id] = (trainer.knows[h.id] ?? 0) + 1;
        settleLegs(st, h, workOf(job)[0], s);
        if (!h.tried.includes(h.feed)) h.tried.push(h.feed);
      }
    }
    for (const h of Object.values(st.horses)) if (!h.owner) { h.life = afterWeek(h.life, 'rest'); settleLegs(st, h, 'rest', null); }
    byeWork(st);
    // Nobody turns down free money for good: the sponsor with no strings signs by itself.
    for (const s of st.stables) if (s.pitches.length) signDeal(st, s, 'plain');
    st.calls = {};
    st.offers = [];
    st.visits = {};
    st.spotted = {};
  }
  if (step === 'signing') signAll(st);
  if (step === 'auction') st.offers = [];
  if (step === 'race') {
    st.news = [];
    for (const h of Object.values(st.horses)) mend(st, h);
    for (const p of st.people) { if (p.hurt) p.hurt--; if (p.banned) p.banned--; }
    const hurt = (['minor', 'main'] as Slot[]).flatMap((slot) => settle(st, slot));
    st.news.splice(2, 0, ...hurt, ...settlePride(st));
    sampling(st);
    for (const s of st.stables) check(st, s);
    const price = cardsOf(st.now.week).minor.claiming;
    if (price) settleClaims(st, price);
    st.news = st.news.slice(0, 8);
  }
  if (step === 'paper') st.awards = [];
  if (step === 'ceremony') {
    closeYear(st);
    if (st.now.year < st.years) for (const s of st.stables) pay(st, s, 'Taxes', -taxOn(s.cash - s.opened));
  }
  if (step === 'ceremony' && st.now.year >= st.years) st.over = true;
}

/** The trainer's own work while the stable is on its bye. The horse still gets its rest. */
function byeWork(st: Season) {
  for (const s of st.stables) {
    const p = st.projects[s.id], h = p && st.horses[p.horse];
    if (!h || h.owner !== s.id || !onBye(st, s)) continue;
    const habit = badHabit(h.life);
    if (p.kind === 'cure' && habit) { h.life.cured = [...(h.life.cured ?? []), habit]; h.told = [...new Set([...h.told, 'quirks' as const])]; }
    if (p.kind === 'extra') {
      const { condition } = h.life, weak = (Object.keys(h.life.trained) as Ability[]).sort((a, b) => h.life.trained[a] - h.life.trained[b]).slice(0, 2);
      h.life = { ...afterWeek(h.life, 'hard', weak, false, h.feed, trackFor(st, s, h)), condition };
    }
  }
  st.projects = {};
}

/** What is waiting as a step begins. */
function arrive(st: Season) {
  st.ready = [];
  const { step, week } = st.now;
  if (step === 'paper') {
    print(st);
    st.news = [];
    for (const h of Object.values(st.horses)) {
      h.life = birthday(h.life);
      Object.assign(h, { sore: 0, pushed: 0, care: null, checked: false, doses: {}, clears: 0, shod: false, out: h.out?.kind === 'career' || h.out?.kind === 'ban' ? h.out : null });
      h.record.year = 0;
      h.covers = 0;
      h.dope = null;
      if (!h.owner && h.life.age > 7) delete st.horses[h.id];
      else if (!h.owner && h.place === 'field') h.place = 'racing';
    }
    for (const s of st.stables) {
      s.bye = null;
      s.built = 0;
      s.before = s.legend;
      s.opened = s.cash;
      bringIn(st, s);
    }
    newTrips(st);
    openSigning(st);
    spring(st);
  }
  // The first auction is set up with the game itself.
  if (step === 'auction' && st.now.year > 1) {
    nextSire(st);
    fillPool(st);
    openingSale(st);
    stockBarn(st);
    preview(st);
    pruneTree(st);
  }
  if (step === 'ranch') {
    comeBack(st);
    const asked = st.samples.filter((x) => x.by).map((x) => x.stable);
    st.now.week--; // the samples belong to last week's races
    verdicts(st);
    st.now.week++;
    st.host = null;
    st.wants = {};
    st.switched = [];
    st.projects = {};
    for (const h of Object.values(st.horses)) Object.assign(h, { care: null, checked: false, clears: 0, shod: false });
    if (week > 1) stockBarn(st);
    if (week === FOAL_WEEK) foaling(st);
    fillPool(st);
    if (week === WEEKS) for (const s of st.stables) s.bye ??= WEEKS;
    knock(st);
    turnUp(st);
    whispers(st, asked);
  }
  if (step === 'prep') {
    st.rain = Math.round(roll(st) * 14) * 5;
    if (year(st, 'wet')) st.rain = Math.min(95, st.rain + WETTER);
    if (year(st, 'dry')) st.rain = 0;
    st.finish = { main: null, minor: null };
    st.paid = { main: [], minor: [] };
  }
  if (step === 'gate') {
    st.votes = {};
    st.claims = {};
    draw(st);
  }
  if (step === 'race') vote(st);
  if (step === 'ceremony') {
    comeBack(st);
    verdicts(st);
    honors(st);
  }
}

/** Entries close: the weather comes out, little-known barns fill the empty gates, and gates are drawn. */
function draw(st: Season) {
  const wet = roll(st) * 100 < st.rain;
  st.weather = wet ? (roll(st) < 0.6 ? 'light' : 'heavy') : pick(st, ['clear', 'clear', 'clear', 'overcast', 'overcast', 'fog'] as Weather[]);
  const busy = new Set<string>();
  for (const w of Object.values(st.wants)) for (const id of [w.main, w.minor]) if (id) busy.add(id);
  st.scratched = [];
  for (const slot of ['main', 'minor'] as Slot[]) {
    const card = racesOf(st)[slot];
    const field = st.stables.flatMap((s) => {
      const id = st.wants[s.id]?.[slot];
      if (!id) return [];
      if (roll(st) < scratchOdds(st.horses[id]!)) {
        // It never runs, so its owner keeps the entry fee, and another barn's horse gets the gate.
        st.scratched.push(id);
        st.wants[s.id]![slot] = null;
        return [];
      }
      pay(st, s, `Entry, ${card.name}`, -card.purse * ENTRY);
      return [id];
    });
    // The better unowned horses go for the bigger race.
    const spare = Object.values(st.horses).filter((h) => !h.owner && !busy.has(h.id) && !barred(st, h, slot));
    spare.sort((a, b) => class_(b) - class_(a));
    // Nobody sends a good horse to a race where anyone can buy it, so a claiming race is the easiest to win.
    if (card.claiming) spare.sort((a, b) => Number(appraise(st, a) > card.claiming! * 1.6) - Number(appraise(st, b) > card.claiming! * 1.6));
    const skip = card.claiming || slot === 'main' || card.ages[1] === 2 ? 0 : 3;
    const pool = spare.slice(skip, skip + (card.claiming ? GATES : 12));
    while (field.length < GATES && pool.length) {
      const h = pool.splice(Math.floor(roll(st) * pool.length), 1)[0]!;
      busy.add(h.id);
      field.push(h.id);
    }
    for (let i = field.length - 1; i > 0; i--) {
      const j = Math.floor(roll(st) * (i + 1));
      [field[i], field[j]] = [field[j]!, field[i]!];
    }
    st.field[slot] = field;
  }
  seatRiders(st);
  for (const slot of ['main', 'minor'] as Slot[]) {
    const card = cardsOf(st.now.week)[slot];
    st.odds[slot] = predict(runners(st, slot, false), layoutFor(meeting(card.track).shape, card.distance), groundFor(st.weather, card.turf)).map((f) => f.odds);
  }
}
/** Whether a race will be run in mud, where mud shoes are allowed. */
export const muddy = (st: Season, slot: Slot) => (st.weather === 'light' || st.weather === 'heavy') && !cardsOf(st.now.week)[slot].turf;
const class_ = (h: GameHorse) => overall(h.life) - tired(h.life.condition) - ailing(h);
/** The field as it goes to the gate, riders up. The track board can only go by what people can see, so it asks for
 *  the horses without whatever is in them. */
export const runners = (st: Season, slot: Slot, whole = true): Horse[] =>
  st.field[slot].map((id, i) => {
    const h = st.horses[id]!, [skill, gift] = mount(st, st.riders[slot][i], h);
    const horse = raceDay(h.life, h.owner, skill, ailing(whole ? h : { ...h, dope: null }), gift, (a) => { if (whole) lifted(h, a); }), dressed = h.tack ? wear(horse, h.tack, h.worn[h.tack] ?? 0) : horse;
    return h.shod ? { ...dressed, grips: true } : dressed;
  });
/** Only stables with a horse in the main race have a say, and chance settles a tie. */
function vote(st: Season) {
  const say = st.stables.filter((s) => !s.cpu && st.wants[s.id]?.main).map((s) => st.votes[s.id] ?? true);
  const yes = say.filter(Boolean).length;
  st.riding = say.length > 0 && (yes * 2 === say.length ? roll(st) < 0.5 : yes * 2 > say.length);
}

/** Pays out a race and writes it into the records. Returns the bad news from the vet. */
function settle(st: Season, slot: Slot): string[] {
  const hurt: string[] = [];
  const card = racesOf(st)[slot];
  st.paid[slot] = paySheet(st, slot);
  st.finish[slot]!.forEach((id, at) => {
    const h = st.horses[id]!;
    const s = stableOf(st, h.owner);
    const injury = afterRun(st, h, slot, s ?? null);
    if (injury && s) hurt.push(`${h.life.name} of ${s.name} came back with ${injury.name}. ${misses(injury)}.`);
    h.life = afterRace(h.life, slot, s ? easeOf(s.levels) * tub(h.life.genes, h.feed).eases * (1 - h.clears) : 1);
    if (h.tack) h.worn[h.tack] = (h.worn[h.tack] ?? 0) + 1;
    h.record.starts++;
    if (at === 0) st.news.unshift(`${h.life.name} won ${card.name}${s ? ` for ${s.name}` : ''}.`);
    const more = place(st, slot, h, h.owner, at);
    st.news[more[0]?.includes('crown') ? 'unshift' : 'push'](...more);
    if (at === 0) bounty(st, slot, s, id, 1);
    if (s) pay(st, s, `${h.life.name}, ${['1st', '2nd', '3rd', '4th', '5th'][at]} in ${card.name}`, st.paid[slot][at]!.kept);
  });
  meetings(st, slot);
  return [...hurt, ...settlePeople(st, slot)];
}

/** The year's awards. They are for show: the Legend was earned on the track. */
function honors(st: Season) {
  const ran = Object.values(st.horses).filter((h) => h.record.year > 0).sort((a, b) => b.record.year - a.record.year);
  const line = (h: GameHorse) => `${h.life.name}${h.owner ? `, ${stableOf(st, h.owner)!.name}` : ''}`;
  const best = ran[0], young = ran.find((h) => h.life.age === 2), home = ran.find((h) => h.breeder);
  const stable = [...st.stables].sort((a, b) => b.legend - b.before - (a.legend - a.before))[0];
  st.awards = [best && `Horse of the year: ${line(best)}`, young && `Best 2-year-old: ${line(young)}`, home && `Best homebred: ${line(home)}`, stable && `Stable of the year: ${stable.name}, ${stable.legend - stable.before} Legend`].filter((x): x is string => !!x);
}

/** Best first. Legend decides, then wins this game, then the order they joined. */
export function standings(st: Season): Stable[] {
  const wins = (s: Stable) => horsesOf(st, s.id).reduce((n, h) => n + h.record.wins, 0);
  return [...st.stables].sort((a, b) => b.legend - a.legend || wins(b) - wins(a));
}
