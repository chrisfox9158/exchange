// A plain computer stable. It uses the same actions as a player, and judges other people's horses only
// by what a player could see: the tier, age, record and price.
import { cardsOf, type Slot } from '../engine/calendar';
import { BREEDING_WEEKS, cantBreed, kinship, studs } from '../engine/breeding';
import { OPEN, PAIRS_AT, type Building } from '../engine/buildings';
import { ailing, legsOf } from '../engine/health';
import { ABILITIES, type Ability } from '../engine/horse';
import { abilitiesNow, answerTo, FAMILIES, habitsOf, likes, overall, tasteOf, tierOf, tired, type Feed } from '../engine/life';
import { fit, PIECES, type Piece } from '../engine/tack';
import { appraise, cantBid, nextBid, POINTS, round } from '../engine/market';
import { atOnce, cantScout, freeTrips } from '../engine/scouting';
import { cantDope, heatOf, priceFrom, tipCost, type Cheat } from '../engine/shady';
import { badHabit, staffOf, trainerOf, type Role } from '../engine/people';
import { HOSTS_AT } from '../engine/sponsors';
import { CREDIT, OFFERS, seats, wants } from '../engine/staff';
import { barred, buildCost, buildsIn, freeStalls, horsesOf, inFoal, muddy, PLAIN_PRICE, stableOf, stallsOf, type GameHorse, type Season, type SeasonAction } from '../engine/season';

const worth = (h: GameHorse) => ABILITIES.reduce((n, k) => n + abilitiesNow(h.life)[k], 0) / 5 - tired(h.life.condition) - ailing(h);
/** Every stable sees a horse a little differently, and sticks to its opinion: 0 to 1. */
function opinion(id: string, h: GameHorse): number {
  let x = 7;
  for (const c of `${id} ${h.id} ${h.marks}`) x = (x * 31 + c.charCodeAt(0)) % 100_003;
  return ((x * 7919) % 1009) / 1009;
}
/** What it would pay for a horse, before looking in the bank. A scout's report counts for more than a feeling: a horse
 *  that will be better than its letter says is worth more, and one that won't is worth less. */
function fancy(st: Season, id: string, h: GameHorse): number {
  const seen = stableOf(st, id)?.reports[h.id], fair = appraise(st, h);
  if (!seen || h.life.age > 4) return fair * (0.7 + opinion(id, h) * 0.65);
  return fair * Math.min(1.35, Math.max(0.5, 0.85 + (seen.mid - POINTS[tierOf(overall(h.life), h.life.age)]) * 0.06));
}
/** Where its scouts go: the horses it could buy, dearest first, and now and then the horse it has to beat. */
function scouting(st: Season, id: string, cash: number): SeasonAction[] {
  const s = stableOf(st, id)!, { step, week } = st.now, out: SeasonAction[] = [];
  let left = freeTrips(s) + (step === 'auction' && cash > 200_000 ? 1 : 0);
  const send = (h: GameHorse) => {
    if (left < 1 || s.reports[h.id] || cantScout(st, s, { horse: h })) return;
    left--;
    out.push({ type: 'scout', stable: id, target: h.id });
  };
  const price = cardsOf(week || 1).minor.claiming;
  if (step === 'auction') Object.values(st.horses).filter((x) => atOnce(st, x) && x.owner !== id && x.life.age <= 3 && appraise(st, x) < cash).sort((a, b) => appraise(st, b) - appraise(st, a)).slice(0, 3).forEach(send);
  if (step === 'gate' && price && freeStalls(st, s) > 0) st.field.minor.map((x) => st.horses[x]!).filter((x) => x.life.age <= 4 && x.owner !== id).sort((a, b) => fancy(st, id, b) - fancy(st, id, a)).slice(0, 1).forEach(send);
  if (step === 'ranch' && freeTrips(s) > 0) {
    const rival = Object.values(st.horses).filter((h) => h.owner && h.owner !== id && h.place === 'racing' && h.life.age <= 3).sort((a, b) => worth(b) - worth(a))[0];
    if (rival && opinion(`${id}${st.now.year}${week}`, rival) > 0.7) send(rival);
  }
  return out;
}
/** Money it keeps back for upkeep. */
const RESERVE = 45_000;
/** Money it keeps when it builds, enough to see out a bad year. */
const NEST = 130_000;
/** Below this a horse rests, and a stable that averages less than the second takes its bye. */
const WEARY = 74, TIRED_STRING = 62;
/** In a claiming race it risks a horse worth up to this many times the price. */
const DARE = 1.6;

/** The bid this stable would make on the horse in the ring, or null. */
export function bidFor(st: Season, id: string): number | null {
  const s = stableOf(st, id)!, lot = st.sale.lots[st.sale.at];
  if (!lot) return null;
  const amount = nextBid(st), h = st.horses[lot.horse]!;
  if (cantBid(st, s, amount)) return null;
  // A classic horse is worth stretching for when it has none.
  const need = h.life.age === 3 && !horsesOf(st, id, 'racing').some((x) => x.life.age === 3) ? 1.25 : 1;
  return amount <= Math.min(fancy(st, id, h) * need, s.cash - RESERVE) ? amount : null;
}

/** Answers to offers it has been made. It lets a horse go for a good price, and names that price when an offer is close. */
export function answers(st: Season, id: string): SeasonAction[] {
  return st.offers.flatMap((o) => {
    const h = st.horses[o.horse];
    if (h?.owner !== id || o.back !== undefined) return [];
    const give = o.with ? st.horses[o.with] : undefined, swap = give ? fancy(st, id, give) * 0.85 : 0, price = appraise(st, h) * (1.1 + opinion(id, h) * 0.5), back = round(price - swap);
    const say = { type: 'answer', stable: id, horse: h.id, from: o.from, yes: o.amount + swap >= price } as const;
    return [!say.yes && o.amount + swap >= price * 0.6 && back > o.amount ? { ...say, back } : say];
  });
}

/** What it does when an owner names a price for a horse it asked about: pays it, or walks away. */
export function meets(st: Season, id: string, horse: string): SeasonAction | null {
  const o = st.offers.find((x) => x.from === id && x.horse === horse), h = st.horses[horse];
  if (!o || o.back === undefined || !h) return null;
  return { type: 'offer', stable: id, target: horse, amount: o.back <= Math.max(o.amount, fancy(st, id, h)) * 1.1 && stableOf(st, id)!.cash - o.back > RESERVE ? o.back : null };
}

/** Signing Day. It wants the best people a third of its cash can buy, asks a few in case the first says no, and
 *  pays a little over the odds for the ones it likes. */
function offers(st: Season, id: string): SeasonAction[] {
  const s = stableOf(st, id)!, out: SeasonAction[] = (st.bids[id] ?? []).map((b) => ({ type: 'sign', stable: id, who: b.who, amount: null }));
  let left = Math.max(CREDIT, s.cash * 0.4);
  for (const role of ['jockey', 'trainer'] as Role[]) {
    const most = role === 'jockey' ? Math.max(left * 0.6, CREDIT / 2) : left;
    const fair = (p: (typeof st.people)[number]) => Math.round((wants(st, p, s) * (1 + (([...`${id}${p.id}${st.now.year}`].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7) % 25) / 100))) / 1000) * 1000;
    const picks = st.people.filter((p) => p.role === role && !p.banned && fair(p) <= most).sort((a, b) => b.skill + (b.boss === id ? 3 : 0) - a.skill - (a.boss === id ? 3 : 0)).filter((p, i, all) => i < OFFERS - 1 || i === Math.min(all.length - 1, OFFERS + 3));
    for (const p of picks) out.push({ type: 'sign', stable: id, who: p.id, amount: fair(p) });
    left -= Math.max(0, ...picks.map(fair)) * Math.min(seats(s, role), picks.length);
  }
  return out;
}

/** One computer stable in three will buy from Ray, and only when a big race is coming and nobody is looking. */
const crooked = (id: string) => ([...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 11) % 3) === 0;
function shady(st: Season, id: string, racing: GameHorse[], cash: number): SeasonAction[] {
  const s = stableOf(st, id)!, call = st.calls[id];
  if (!call) return [];
  const no: SeasonAction[] = [{ type: 'sendAway', stable: id }], big = cardsOf(st.now.week).main;
  if (!crooked(id) || big.prize !== 'grand' || heatOf(s.heat) !== 'Low') return no;
  const best = racing.filter((h) => h.life.condition > 60 && !barred(st, h, 'main') && ['S', 'A', 'B'].includes(tierOf(overall(h.life), h.life.age))).sort((a, b) => worth(b) - worth(a))[0];
  const what = best && call.has.find((x: Cheat) => !cantDope(st, best, x) && cash - priceFrom(st, s, x)! > RESERVE);
  return best && what ? [{ type: 'deal', stable: id, horse: best.id, what }] : no;
}

/** Its favorite when that is known, and never a feed it is known to leave. Better feed waits for money. */
function tubFor(h: GameHorse, cash: number): Feed {
  const g = h.life.genes, bad = (f: Feed) => h.tried.includes(f) && ['dislikes', 'sick'].includes(tasteOf(g, f)), want: Feed = cash < 120_000 ? 'oats' : h.life.condition < WEARY ? 'mash' : cash > 300_000 ? 'protein' : 'oats';
  if (cash > 60_000 && h.life.condition < 80 && h.tried.includes(likes(g))) return likes(g);
  return bad(want) ? 'oats' : want;
}
const mudOf = (h: GameHorse) => (h.life.genes.wet[0] + h.life.genes.wet[1]) / 2;
/** The piece that should suit it best, going by its temperament and habits once those are plain to see. */
function pieceFor(h: GameHorse): Piece | null {
  if (h.life.seasoning < 0.18) return h.tack;
  const quirks = habitsOf(h.life), score = (p: Piece) => fit(h.life.genes.temper[0], quirks, p) + (h.kit.includes(p) ? 0.5 : 0);
  const best = [...PIECES].sort((a, b) => score(b) - score(a))[0]!;
  return fit(h.life.genes.temper[0], quirks, best) > 0 ? best : null;
}

/** Everything this stable wants to do in the current step, ending with Ready. */
export function manage(st: Season, id: string): SeasonAction[] {
  const s = stableOf(st, id)!;
  const { step, week } = st.now;
  const racing = horsesOf(st, id, 'racing');
  const out: SeasonAction[] = [];
  let cash = s.cash;
  if (step === 'auction' && st.sale.at < 0) {
    // Old horses make way: the best to the breeding barn, the rest to the sale barn. A stable with
    // money keeps a stall open for the ring.
    let beds = freeStalls(st, s, 'breeding');
    const best = horsesOf(st, id).filter((h) => h.place !== 'breeding' && h.life.age > 1).sort((x, y) => appraise(st, y) - appraise(st, x));
    let kept = 0;
    for (const h of best) {
      const old = h.out?.kind === 'career' || h.life.age >= 7 || (h.life.age >= 5 && h.life.sex === 'colt' && h.record.grand >= 2) || (h.life.age >= 5 && h.life.sex === 'filly' && beds > 0);
      if (!old && kept < stallsOf(s).racing - (cash > 150_000 ? 2 : 1)) { kept++; continue; }
      if (h.life.age >= 3 && h.life.sex !== 'gelding' && beds > 0 && (h.life.sex === 'filly' || h.record.grand)) { out.push({ type: 'retire', stable: id, horse: h.id }); beds--; }
      else out.push({ type: 'sell', stable: id, horse: h.id });
    }
    for (const h of horsesOf(st, id, 'breeding')) if (h.life.age > 12) out.push({ type: 'sell', stable: id, horse: h.id });
  }
  if (step === 'signing') out.push(...offers(st, id));
  if ((step === 'auction' && st.sale.at < 0) || step === 'ranch' || step === 'gate') out.push(...scouting(st, id, cash));
  // A stable with a champion shuts its gates before a big race, some of the time.
  if (step === 'ranch' && cash > 200_000 && cardsOf(week).main.prize === 'grand' && racing.some((h) => tierOf(overall(h.life), h.life.age) === 'S' && opinion(`${id}${st.now.year}${week}`, h) > 0.75)) out.push({ type: 'shut', stable: id, on: true });
  const shopping = step === 'ranch' || (step === 'auction' && st.sale.at >= st.sale.lots.length);
  if (shopping) {
    let free = freeStalls(st, s);
    const bargains = Object.values(st.horses).filter((h) => h.asking !== null && h.owner !== id && h.place === 'racing' && h.life.age <= 4 && h.asking < fancy(st, id, h)).sort((a, b) => appraise(st, b) - appraise(st, a));
    for (const h of bargains) if (free > 0 && cash - h.asking! > RESERVE) { out.push({ type: 'buy', stable: id, target: h.id }); free--; cash -= h.asking!; }
    const ready = racing.filter((h) => !inFoal(st, h) && !(h.out && h.out.weeks > 6));
    const plain = (age: 2 | 3) => { if (free > 0 && cash > PLAIN_PRICE * 2) { out.push({ type: 'buyPlain', stable: id, age }); free--; cash -= PLAIN_PRICE; } };
    if (week <= 3 && !ready.some((h) => h.life.age === 3)) plain(3);
    if (ready.length < 2) plain(3);
    if (!racing.length && cash <= PLAIN_PRICE * 2) out.push({ type: 'buyPlain', stable: id, age: 3 });
  }
  // In the red, it lets the least useful horse go.
  if (step === 'ranch' && cash < 20_000 && racing.length > 2) out.push({ type: 'sell', stable: id, horse: [...racing].filter((h) => !st.matings.some((m) => m.mare === h.id)).sort((a, b) => worth(a) - worth(b))[0]?.id ?? '' });
  // It gives its own people what they ask for when it can, and never stays without a jockey or a trainer.
  if (st.visits[id] && step === 'ranch') { const v = st.visits[id]!; out.push({ type: 'reply', stable: id, yes: v.kind !== 'rival' || cash > RESERVE * 2 }); }
  if (step === 'ranch') for (const role of ['jockey', 'trainer'] as Role[]) {
    if (staffOf(st, id, role).length || cash < 30_000) continue;
    const spare = st.people.filter((p) => p.role === role && !p.boss && !p.hurt && !p.banned && wants(st, p, s) < cash * 0.3).sort((a, b) => b.skill - a.skill)[0];
    if (spare) out.push({ type: 'hire', stable: id, who: spare.id });
  }
  if (step === 'ranch') {
    // A stable with a good horse backs itself. The rest take surer money.
    if (s.pitches.length) {
      const best = racing.map((h) => tierOf(overall(h.life), h.life.age)).sort((a, b) => 'SABCDF'.indexOf(a) - 'SABCDF'.indexOf(b))[0] ?? 'F';
      out.push({ type: 'sponsor', stable: id, terms: 'SA'.includes(best) ? 'hard' : cash > 60_000 && !s.pitches.some((d) => d.goal?.what === 'claimers') ? 'fair' : 'plain' });
    }
    if (s.levels.office >= HOSTS_AT && !s.hosted && racing.some((h) => !barred(st, h, 'main') && 'SA'.includes(tierOf(overall(h.life), h.life.age)))) out.push({ type: 'host', stable: id });
    out.push(...shady(st, id, racing, cash));
    // Now and then it asks after somebody else's horse.
    const eye = Object.values(st.horses).find((h) => h.owner && h.owner !== id && !stableOf(st, h.owner)!.cpu && h.place === 'racing' && !inFoal(st, h) && opinion(`${id}${st.now.year}${week}`, h) > 0.95 && freeStalls(st, s) > 0 && cash > appraise(st, h) * 1.15 + RESERVE);
    if (eye) out.push({ type: 'offer', stable: id, target: eye.id, amount: round(appraise(st, eye) * (0.95 + opinion(id, eye) * 0.35)) });
    if (week <= BREEDING_WEEKS) for (const mare of horsesOf(st, id)) {
      if (cantBreed(st, mare) || (mare.place === 'racing' && (mare.life.age < 5 || racing.length < 3))) continue;
      const choice = studs(st, id).filter((x) => x.fee <= Math.max(6_000, cash * 0.1) && kinship(st, mare.id, x.id) !== 'close').sort((a, b) => (b.owner === id ? 20_000 : b.fee) - (a.owner === id ? 20_000 : a.fee))[0];
      if (choice && cash - choice.fee > 10_000) { out.push({ type: 'breed', stable: id, horse: mare.id, stud: choice.id }); cash -= choice.fee; }
    }
    const mean = racing.reduce((n, h) => n + h.life.condition, 0) / Math.max(1, racing.length);
    if (s.bye === null && week >= 2 && week < 6 && (mean < TIRED_STRING || !racing.some((h) => !barred(st, h, 'main')) || (week === 5 && racing.some((h) => h.life.age === 2 && !h.out)))) {
      out.push({ type: 'bye', stable: id, on: true });
      const odd = racing.find((h) => !h.out && badHabit(h.life)), h = odd ?? racing.find((x) => !x.out);
      if (h && trainerOf(st, id)) out.push({ type: 'plan', stable: id, project: { kind: odd ? 'cure' : 'extra', horse: h.id } });
    } else for (const h of racing) {
      if (h.out) continue;
      const legs = legsOf(h, s), rich = cash > 60_000;
      // Very sore horses get what the bank allows; a little soreness gets a quiet week.
      if (legs === 2 && rich) { out.push({ type: 'vet', stable: id, horse: h.id, care: h.life.condition < WEARY ? 'inject' : 'ice' }); cash -= 8_000; }
      const [least, next] = [...ABILITIES].sort((a, b) => h.life.trained[a] - h.life.trained[b]) as [Ability, Ability];
      out.push({ type: 'job', stable: id, horse: h.id, job: h.life.condition < WEARY || legs ? { name: 'rest', hard: false } : { name: least, hard: h.life.condition > 92, ...(s.levels.track >= PAIRS_AT && { also: next }) } });
      // It pays for better feed only when there is money about.
      out.push({ type: 'feed', stable: id, horse: h.id, feed: tubFor(h, cash) });
      if (h.kit.length || cash > 80_000) { const piece = pieceFor(h); if (piece !== h.tack) out.push({ type: 'tack', stable: id, horse: h.id, piece }); }
      // A good horse is worth a blood test, and a tired one a drip, once there is money for both.
      if (cash > 200_000 && 'SAB'.includes(tierOf(overall(h.life), h.life.age))) {
        if (h.reacts.length < FAMILIES.length) out.push({ type: 'vet', stable: id, horse: h.id, care: 'blood' });
        if (!legs && h.life.condition < WEARY && h.life.condition > 35 && answerTo(h.life.genes, 'fluid') !== 'allergic' && !h.doses.drip) out.push({ type: 'vet', stable: id, horse: h.id, care: 'drip' });
      }
    }
  }
  if (step === 'prep') {
    let left = racing.filter((h) => h.life.condition >= 45 && legsOf(h, s) !== 2);
    for (const slot of (['main', 'minor'] as Slot[])) {
      if (slot === 'minor' && s.bye === week) break;
      const best = left.filter((h) => !barred(st, h, slot) && !(slot === 'minor' && (cardsOf(week).minor.claiming ?? Infinity) * DARE < appraise(st, h))).sort((a, b) => worth(b) - worth(a))[0];
      // Short of money, it enters only where it has a chance.
      if (best && cash < 30_000 && slot === 'main' && cardsOf(week).main.prize === 'grand' && !['S', 'A', 'B'].includes(tierOf(overall(best.life), best.life.age))) continue;
      if (!best) continue;
      out.push({ type: 'enter', stable: id, slot, horse: best.id });
      left = left.filter((h) => h !== best);
    }
  }
  if (step === 'ranch' && st.now.year < st.years) {
    // Each has its own favorite, but a cheaper level can be the better buy. It keeps enough for the year.
    const levels = { ...s.levels };
    const taste = (b: Building) => buildCost(st, levels[b])! * (0.6 + 0.8 * (([...id].reduce((n, c) => n + c.charCodeAt(0), 0) * 7 + b.length * 5) % 11) / 10);
    for (let n = s.built; n < buildsIn(st); n++) {
      const what = OPEN.filter((b) => buildCost(st, levels[b]) !== null).sort((a, b) => taste(a) - taste(b))[0];
      const price = what && buildCost(st, levels[what])!;
      if (!what || !price || cash - price < NEST) break;
      out.push({ type: 'build', stable: id, what });
      levels[what]++;
      cash -= price;
    }
  }
  if (step === 'gate') {
    if (cash > 100_000) for (const slot of ['main', 'minor'] as Slot[]) for (const h of st.field[slot].map((x) => st.horses[x]!)) if (h.owner === id && muddy(st, slot) && !h.sore && mudOf(h) < 0.35) out.push({ type: 'shoes', stable: id, horse: h.id, on: true });
    // Once in a while one pays to have the horse to beat tested, more often when its stable has been caught before.
    const rival = st.field.main.map((x) => st.horses[x]!).filter((h) => h.owner && h.owner !== id).sort((a, b) => worth(b) - worth(a))[0];
    if (rival && cash > 150_000 + tipCost(st) && opinion(`${id}${st.now.year}${week}`, rival) > (stableOf(st, rival.owner)!.caught ? 0.95 : 0.993)) out.push({ type: 'tipOff', stable: id, target: rival.id });
    const price = cardsOf(week).minor.claiming;
    const steal = price && freeStalls(st, s) > 0 && cash > price + RESERVE && st.field.minor.map((x) => st.horses[x]!).filter((h) => h.owner !== id && fancy(st, id, h) > price * 1.5 && tierOf(overall(h.life), h.life.age) !== 'F').sort((a, b) => fancy(st, id, b) - fancy(st, id, a))[0];
    if (steal) out.push({ type: 'claim', stable: id, target: steal.id });
  }
  out.push({ type: 'ready', stable: id, on: true });
  return out;
}
