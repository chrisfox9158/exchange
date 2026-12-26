// Hiring, paying and keeping people: Signing Day, the bunkhouse, and the visits staff make to their owner.
import { cardsOf, SPLIT, WEEKS, type Slot } from './calendar';
import { frugal, seatsIn } from './buildings';
import { pick, roll } from './dice';
import { EAGER, year } from './headlines';
import { ABILITIES, QUIRK_NAMES, TEMPER_NAMES, wetName, type Ability } from './horse';
import { abilitiesNow, ageGap, ceiling, habitsOf, overall } from './life';
import { badHabit, bigRace, enough, FALLS, feels, NATURE, newPerson, personOf, please, riderOf, staffOf, trainerOf, warmth, type Known, type Person, type Role } from './people';
import { barred, horsesOf, onBye, pay, racesOf, stableOf, type GameHorse, type Season, type Stable } from './state';

/** Names a stable may put an offer to, for each kind of job. */
export const OFFERS = 3;
/** A stable short of cash can still offer this much on credit, so nobody goes a year without help. */
export const CREDIT = 25_000;
/** What a night out costs, once a year for each person, and what it is worth. */
export const DINNER = 2_000;
const round = (n: number) => Math.round(n / 1000) * 1000;

/** What they would ask of a stranger: $10k for the plainest, up to $80k for a great jockey and $60k for a great trainer. */
export const askOf = (p: Person) => 10_000 + (p.role === 'jockey' ? 70_000 : 50_000) * Math.min(1, Math.max(0, (p.skill - 65) / 30)) ** 1.6;
/** The least they would take from this stable. */
export const wants = (st: Season, p: Person, s: Stable) => round(Math.max(7_000, askOf(p) * frugal(s.levels) * (p.nature === 'easygoing' ? 0.85 : 1) * { Cold: 1.15, Fair: 1, Warm: 0.95, Loyal: 0.9 }[feels(p, s.id)]) * (year(st, 'riders') ? EAGER : 1));
export const seats = (s: Stable, role: Role) => (role === 'jockey' ? seatsIn(s.levels) : 1);

const share = (of: number[], n: number) => { const low = Math.min(...of), high = Math.max(...of); return high > low ? (n - low) / (high - low) : 0; };
const star = (st: Season, id: string) => Math.max(0, ...horsesOf(st, id, 'racing').map((h) => overall(h.life)));
/** How big an offer looks to them. Loyalty is worth up to 30% more, and what they care about up to 20%. */
export function looks(st: Season, p: Person, s: Stable, amount: number): number {
  const heart = { Cold: -0.15, Fair: 0, Warm: 0.15, Loyal: 0.3 }[feels(p, s.id)];
  const head = p.nature === 'ambitious' ? 0.2 * share(st.stables.map((x) => x.legend), s.legend) : p.nature === 'proud' ? 0.2 * share(st.stables.map((x) => star(st, x.id)), star(st, s.id)) : 0;
  return amount * (1 + heart + head);
}

// --- Signing Day ---

const bids = (st: Season, id: string, role: Role) => (st.bids[id] ?? []).filter((b) => personOf(st, b.who)?.role === role);
/** The most these offers could cost: the biggest one for each open job. */
export function owed(st: Season, s: Stable): number {
  return (['jockey', 'trainer'] as Role[]).reduce((n, role) => n + bids(st, s.id, role).map((b) => b.amount).sort((a, b) => b - a).slice(0, seats(s, role)).reduce((a, b) => a + b, 0), 0);
}
/** Puts in, changes or takes back an offer. Returns why it can't be done. */
export function offerJob(st: Season, s: Stable, who: string, amount: number | null): string | null {
  const p = personOf(st, who);
  if (!p) return 'They have moved on';
  const others = (st.bids[s.id] ?? []).filter((b) => b.who !== who), was = st.bids[s.id] ?? [];
  if (amount === null) { st.bids[s.id] = others; return null; }
  if (amount < wants(st, p, s)) return `${p.name} wants more than that`;
  if (others.filter((b) => personOf(st, b.who)?.role === p.role).length >= OFFERS) return `You can make ${OFFERS} offers to ${p.role}s`;
  st.bids[s.id] = [...others, { who, amount }];
  if (owed(st, s) > Math.max(s.cash, CREDIT)) { st.bids[s.id] = was; return 'Not enough cash for all your offers'; }
  return null;
}
/** Winter: people grow, retire and turn up, and everyone's contract is open. */
export function openSigning(st: Season) {
  st.farewells = [];
  for (const p of [...st.people]) {
    if (--p.left < 1) {
      st.people = st.people.filter((x) => x !== p);
      const boss = stableOf(st, p.boss);
      if (boss || p.wins >= 10) st.farewells.push(`${p.name} has retired after ${p.years + 1} ${p.years ? 'seasons' : 'season'}${p.wins ? ` and ${p.wins} ${p.wins === 1 ? 'win' : 'wins'}` : ''}${p.grand >= 4 ? ', and enters the Hall of Fame' : ''}.`);
      continue;
    }
    p.years++;
    // Newcomers get most of the way to their best in three seasons. The last one or two take a little off.
    if (p.left <= 2 && p.years > 4) p.skill = Math.max(55, p.skill - 1 - Math.floor(roll(st) * 2));
    else if (p.skill < p.best) p.skill = Math.min(p.best, p.skill + Math.max(1, Math.round((p.best - p.skill) * (0.3 + roll(st) * 0.3))));
    p.year = { starts: 0, wins: 0, purse: 0 };
    p.hurt = 0;
    p.fed = false;
    for (const id of Object.keys(p.knows)) if (!st.horses[id]) delete p.knows[id];
  }
  const fresh: Person[] = [];
  for (const role of ['jockey', 'trainer'] as Role[]) while (st.people.filter((p) => p.role === role).length < enough(st, role)) fresh.push(newPerson(st, role, { fresh: true }));
  // The best bunkhouses hear about newcomers first.
  st.eyes = {};
  const young = fresh.sort((a, b) => b.best - a.best);
  for (const s of [...st.stables].sort((a, b) => b.levels.bunkhouse - a.levels.bunkhouse)) if (s.levels.bunkhouse >= FIRST_LOOK && young.length) st.eyes[s.id] = young.shift()!.id;
  st.promises = [];
  st.signed = [];
  st.bids = {};
  // Everyone already with a stable starts with an offer to stay, at what they ask.
  for (const p of st.people) { const s = stableOf(st, p.boss); if (s) offerJob(st, s, p.id, wants(st, p, s)); }
}
export const FIRST_LOOK = 7;

/** Everyone chooses, best first. Each takes the offer that looks best to them from a stable with the job still open. */
export function signAll(st: Season) {
  const room = Object.fromEntries(st.stables.map((s) => [s.id, { jockey: seats(s, 'jockey'), trainer: 1 }]));
  st.signed = [];
  for (const role of ['jockey', 'trainer'] as Role[]) for (const p of st.people.filter((x) => x.role === role).sort((a, b) => b.skill - a.skill)) {
    const was = p.boss, on = st.stables.flatMap((s) => { const b = (st.bids[s.id] ?? []).find((x) => x.who === p.id); return b && room[s.id]![role] > 0 ? [{ s, amount: b.amount, looks: looks(st, p, s, b.amount) * (1 + roll(st) * 0.02) + (st.eyes[s.id] === p.id ? 1e9 : 0) }] : []; });
    const made = st.stables.some((s) => s.id === was && (st.bids[s.id] ?? []).some((b) => b.who === p.id));
    const best = on.sort((a, b) => b.looks - a.looks)[0];
    p.boss = best?.s.id ?? null;
    if (best) {
      room[best.s.id]![role]--;
      pay(st, best.s, `${p.name}, ${role}`, -best.amount);
      if (was === best.s.id) please(p, best.s, 10);
    }
    if (was && was !== p.boss && !made) please(p, stableOf(st, was)!, -15);
    if (best || was) st.signed.push({ who: p.id, to: p.boss, for: best?.amount ?? 0, was, offers: on.length });
  }
  st.bids = {};
}
/** Takes on somebody without a job, for what is left of the year. */
export const lateFee = (st: Season, p: Person, s: Stable) => Math.max(2_000, round((wants(st, p, s) * (WEEKS + 1 - Math.max(1, st.now.week))) / WEEKS));
export function hire(st: Season, s: Stable, p: Person): string | null {
  if (p.boss) return `${p.name} has a job`;
  if (staffOf(st, s.id, p.role).length >= seats(s, p.role)) return `You already have a ${p.role}`;
  const fee = lateFee(st, p, s);
  if (fee > Math.max(s.cash, CREDIT)) return 'Not enough cash';
  p.boss = s.id;
  pay(st, s, `${p.name}, ${p.role}`, -fee);
  return null;
}
export function letGo(st: Season, s: Stable, p: Person) {
  p.boss = null;
  please(p, s, -20);
  delete st.visits[s.id];
  st.promises = st.promises.filter((x) => x.who !== p.id);
}

// --- Race day pay ---

/** The jockey's part of the winnings, by place, and the trainer's. */
export const RIDER_CUT = [0.1, 0.05, 0.05, 0.05, 0.05];
export const TRAINER_CUT = 0.1;
/** What a stable keeps of its horse's winnings. Without a trainer there is nobody to pay the trainer's part. */
export const kept = (place: number, trainer = true) => 1 - (RIDER_CUT[place] ?? 0) - (trainer ? TRAINER_CUT : 0);

/** Writes a race into its people's records, pays them, and moves their feelings. Returns news of anyone hurt. */
export function settlePeople(st: Season, slot: Slot): string[] {
  const card = racesOf(st)[slot], news: string[] = [];
  st.finish[slot]!.forEach((id, place) => {
    const h = st.horses[id]!, s = stableOf(st, h.owner), won = card.purse * (SPLIT[place] ?? 0);
    const jockey = personOf(st, st.riders[slot][st.field[slot].indexOf(id)]), trainer = s ? trainerOf(st, s.id) : null;
    for (const [p, cut] of [[jockey, RIDER_CUT[place] ?? 0], [trainer, TRAINER_CUT]] as const) {
      if (!p) continue;
      const money = Math.round(won * cut);
      p.starts++; p.year.starts++; p.purse += money; p.year.purse += money;
      if (place === 0) { p.wins++; p.year.wins++; if (bigRace(card)) p.grand++; }
      if (s && place === 0) please(p, s, bigRace(card) ? 8 : 4);
    }
    if (!jockey) return;
    jockey.knows[id] = (jockey.knows[id] ?? 0) + 1;
    if (roll(st) < FALLS) {
      jockey.hurt = 1 + Math.floor(roll(st) * 3);
      if (s) news.push(`${jockey.name}, who rides for ${s.name}, was hurt in a fall and misses ${jockey.hurt === 1 ? 'a week' : `${jockey.hurt} weeks`}.`);
    }
  });
  return news;
}
/** Who had the ride they wanted this week, and whose promise was kept. */
export function settlePride(st: Season): string[] {
  const news: string[] = [], { week } = st.now;
  for (const s of st.stables) {
    const at = st.field.main.findIndex((id) => st.horses[id]?.owner === s.id), rode = at < 0 ? null : st.riders.main[at];
    const promise = st.promises.find((x) => x.stable === s.id && x.week === week);
    for (const p of staffOf(st, s.id, 'jockey')) {
      if (promise?.who === p.id) {
        if (rode === p.id) please(p, s, 12);
        else if (!p.hurt) { please(p, s, rode ? -20 : -10); news.push(`${p.name} was promised the ride in ${cardsOf(week).main.name}, and didn’t get it.`); }
      } else if (rode && rode !== p.id && !p.hurt && st.switched.includes(s.id)) please(p, s, -4);
    }
  }
  st.promises = st.promises.filter((x) => x.week > week);
  return news;
}

// --- Visits ---

/** Somebody at the door with one short question. No answer counts as a no. */
export type Visit =
  | { kind: 'ride'; who: string; week: number }
  | { kind: 'rest'; who: string; horse: string }
  | { kind: 'work'; who: string; horse: string; on: Ability }
  | { kind: 'rival'; who: string; from: string; amount: number };

/** The ability with the most still to come, at the age it is now. */
const mostToCome = (h: GameHorse) => { const top = ceiling(h.life.genes), now = abilitiesNow(h.life); return [...ABILITIES].sort((a, b) => top[b] - ageGap(h.life.genes, h.life.sex, h.life.age, b) - now[b] - (top[a] - ageGap(h.life.genes, h.life.sex, h.life.age, a) - now[a]))[0]!; };

/** Now and then somebody comes to see their owner: about two or three times a year for each stable. */
export function knock(st: Season) {
  st.visits = {};
  st.words = {};
  for (const p of st.people) p.asked = false;
  for (const s of st.stables) {
    if (roll(st) > 0.48 || onBye(st, s)) continue;
    const jockeys = staffOf(st, s.id, 'jockey').filter((p) => !p.hurt), trainer = trainerOf(st, s.id), racing = horsesOf(st, s.id, 'racing').filter((h) => !h.out && h.bred !== st.now.year);
    const asks: Visit[] = [];
    const big = [st.now.week, st.now.week + 1].find((w) => w <= WEEKS && bigRace(cardsOf(w).main) && !st.promises.some((x) => x.stable === s.id && x.week === w));
    for (const p of jockeys) {
      if (big && racing.some((h) => { const [low, high] = cardsOf(big).main.ages; return h.life.age >= low && h.life.age <= high; })) asks.push({ kind: 'ride', who: p.id, week: big });
    }
    if (trainer) {
      const worn = racing.filter((h) => h.sore || h.life.condition < 60).sort((a, b) => a.life.condition - b.life.condition)[0];
      if (worn) asks.push({ kind: 'rest', who: trainer.id, horse: worn.id });
      const eager = racing.filter((h) => h.life.condition > 70 && !h.sore);
      if (eager.length) { const h = pick(st, eager); asks.push({ kind: 'work', who: trainer.id, horse: h.id, on: mostToCome(h) }); }
    }
    const wanted = [...jockeys, ...(trainer ? [trainer] : [])].filter((p) => p.skill >= 74 && p.left > 1 && warmth(p, s.id) < 75), from = st.stables.filter((x) => x !== s);
    if (wanted.length && from.length && st.now.week > 2) { const p = pick(st, wanted); asks.push({ kind: 'rival', who: p.id, from: pick(st, from).id, amount: Math.max(3_000, round(wants(st, p, s) * 0.15)) }); }
    if (asks.length) st.visits[s.id] = pick(st, asks);
  }
}
export interface Says {
  says: string;
  yes: string;
  no: string;
  /** What each answer leads to, in a few words. */
  ifYes: string;
}
/** A visit about a horse ends when the horse is sold. */
export const stillHere = (st: Season, s: Stable, v: Visit) => !('horse' in v) || st.horses[v.horse]?.owner === s.id;
export function visitWords(st: Season, v: Visit): Says {
  if (v.kind === 'ride') return { says: `I want to ride your horse in ${cardsOf(v.week).main.name}${v.week === st.now.week ? ' this week' : ' next week'}. Can I count on it?`, yes: 'It’s yours', no: 'No promises', ifYes: 'Keep the promise and they warm to you. Break it and they won’t forget.' };
  if (v.kind === 'rival') return { says: `${stableOf(st, v.from)!.name} has been asking about me for next year. A small bonus would settle my mind.`, yes: `Pay $${v.amount.toLocaleString('en-US')}`, no: 'Not today', ifYes: 'A bonus warms them to you. A no sends some of that warmth to the other stable.' };
  const h = st.horses[v.horse]!, name = h.life.name;
  if (v.kind === 'rest') return { says: `${name} isn’t right this morning. I’d like to give it an easy week.`, yes: 'Do it', no: 'Keep working', ifYes: 'It rests this week, and recovers better than usual.' };
  return { says: `${name} has more ${WORD[v.on]} in it than people think. Let me try a few extra mornings.`, yes: 'Go ahead', no: 'Leave it be', ifYes: `Its ${WORD[v.on]} improves now, and it starts the week a little tired.` };
}
const WORD: Record<Ability, string> = { speed: 'speed', accel: 'acceleration', stamina: 'stamina', agility: 'agility', grit: 'grit' };

export function answerVisit(st: Season, s: Stable, yes: boolean): string | null {
  const v = st.visits[s.id], p = personOf(st, v?.who);
  if (!v || !p || !stillHere(st, s, v)) return 'They have gone back to work';
  if (v.kind === 'rival') {
    if (yes && s.cash < v.amount) return 'Not enough cash';
    if (yes) { pay(st, s, `Bonus, ${p.name}`, -v.amount); please(p, s, 15); }
    else { please(p, s, -8); please(p, stableOf(st, v.from)!, 10); }
  } else if (v.kind === 'ride') {
    if (yes) st.promises.push({ stable: s.id, who: p.id, week: v.week });
    else please(p, s, -3);
  } else {
    const h = st.horses[v.horse];
    if (yes && h?.owner === s.id) {
      if (v.kind === 'rest') { h.job = { name: 'rest', hard: false }; h.life.condition = Math.min(100, h.life.condition + 10); }
      else { h.life.trained[v.on] = Math.max(h.life.trained[v.on], h.life.trained[v.on] + (1 - h.life.trained[v.on]) * 0.2); h.life.condition = Math.max(0, h.life.condition - 8); }
    }
    please(p, s, yes ? 5 : -2);
  }
  delete st.visits[s.id];
  return null;
}

// --- Things an owner may do, and never has to ---

/** Asks somebody about a horse. A jockey who has ridden it, or its trainer, tells one thing its owner didn't know. */
export function opinion(st: Season, s: Stable, p: Person, h: GameHorse): string | null {
  if (p.boss !== s.id) return `${p.name} doesn’t work for you`;
  if (p.asked) return 'Ask again next week';
  if (h.owner !== s.id || h.place !== 'racing') return 'That horse isn’t in your racing barn';
  if (p.role === 'jockey' && !p.knows[h.id]) return `${p.name} hasn’t ridden it yet`;
  p.asked = true;
  const g = h.life.genes, name = h.life.name, tell = (k: Known, says: string) => { h.told.push(k); return says; };
  const unknown = (['temper', 'mud', 'quirks'] as Known[]).find((k) => !h.told.includes(k));
  st.words[s.id] = {
    who: p.id,
    says: p.role === 'trainer' ? (() => { const k = mostToCome(h), room = ceiling(g)[k] - ageGap(g, h.life.sex, h.life.age, k) - abilitiesNow(h.life)[k]; return room > 1.5 ? `${name} has the most left to give in ${WORD[k]}. I’d work on that.` : `${name} is about as good as it will be at this age.`; })()
      : unknown === 'temper' ? tell('temper', `${name}? ${TEMPER_NAMES[g.temper[0]]}. ${{ calm: 'Same answer every time you ask.', fiery: 'Ask early, before it burns up.', stubborn: 'It only listens late.', timid: 'Keep it out of the crowd.', bold: 'Put it anywhere, it won’t blink.' }[g.temper[0]]}`)
      : unknown === 'mud' ? tell('mud', `${name} ${{ 'Loves mud': 'loves the mud. Pray for rain.', 'Hates mud': 'hates the mud. Keep it dry.', 'Fine in mud': 'is fine in the mud. Nothing special.' }[wetName((g.wet[0] + g.wet[1]) / 2)]}`)
      : unknown === 'quirks' ? tell('quirks', habitsOf(h.life).length ? `One thing about ${name}: ${habitsOf(h.life).map((q) => QUIRK_NAMES[q].toLowerCase()).join(', and ')}.` : `${name} has no odd habits at all.`)
      : `You know ${name} as well as I do.`,
  };
  return null;
}
export function dinner(st: Season, s: Stable, p: Person): string | null {
  if (p.boss !== s.id) return `${p.name} doesn’t work for you`;
  if (p.fed) return 'Once a year is plenty';
  if (s.cash < DINNER) return 'Not enough cash';
  p.fed = true;
  please(p, s, 8);
  pay(st, s, `Dinner with ${p.name}`, -DINNER);
  return null;
}

// --- The bye week ---

/** What a trainer does with a quiet week: talks a horse out of a bad habit, or gives one extra work. */
export interface Project {
  kind: 'cure' | 'extra';
  horse: string;
}
export function plan(st: Season, s: Stable, p: Project | null): string | null {
  if (!p) { delete st.projects[s.id]; return null; }
  const h = st.horses[p.horse];
  if (!onBye(st, s)) return 'That waits for your bye week';
  if (!trainerOf(st, s.id)) return 'You need a trainer for that';
  if (h?.owner !== s.id || h.place !== 'racing' || h.out) return 'That horse can’t work now';
  if (p.kind === 'cure' && !badHabit(h.life)) return 'It has no bad habits';
  st.projects[s.id] = p;
  return null;
}

/** Whether a stable could run a horse in this week's main race. */
export const canRun = (st: Season, id: string, slot: Slot) => horsesOf(st, id, 'racing').some((h) => !barred(st, h, slot));
export { NATURE, riderOf };
