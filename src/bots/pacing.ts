// Measures how a game feels, from bot games: how fast things start, where money comes from,
// how big tolls get, how often the lead changes, and how many turns are dead.
// Run: npx tsx src/bots/pacing.ts [games] [players] [variant]

import { COMPANIES } from '../engine/companies';
import { DEFAULT_CONFIG, type Config } from '../engine/config';
import { apply, createGame } from '../engine/game';
import { sharePrice } from '../engine/market';
import { GameError, type GameEvent, type GameState } from '../engine/state';
import { botAction, DEFAULT_BOT, type BotOptions } from './simpleBot';

export interface Pacing {
  rounds: number;
  finished: boolean;
  firstPurchase: number;
  firstToll: number;
  firstIpo: number;
  fourthIpo: number;
  firstBankrupt: number;
  secondBankrupt: number;
  /** Share of turns in rounds 1–5 where nothing changed hands: no buy, toll, card, bid, trade. */
  deadEarly: number;
  deadMid: number;
  /** Money into players' pockets by source, whole game. */
  income: { exchange: number; earnings: number; tolls: number; cards: number };
  /** Median toll by game phase, and the biggest one. */
  tollsEarly: number[];
  tollsMid: number[];
  tollsLate: number[];
  maxToll: number;
  /** Biggest single toll as a share of the payer's worth before paying. */
  worstHit: number;
  leadChanges: number;
  /** Where the eventual winner stood (1 = leading) at round 10. */
  winnerRankAt10: number;
  takeovers: number;
  roundsAtLeast: number;
  /** Company land at round 20, biggest company and all companies together. */
  bigCoLotsAt20: number;
  coLotsAt20: number;
  offers: number;
  offersTaken: number;
  /** Rounds from the first bankruptcy to the end. */
  tail: number;
  /** The leader's net worth at rounds 10, 20 and 30. */
  leaderWorth: number[];
  /** Build-ups: levels built, Towers, streets finished by buyout, the first build's round. */
  builds: number;
  towers: number;
  streetsFinished: number;
  firstBuild: number;
  /** Companies that went public with no land at all. */
  emptyIpos: number;
}

function worth(s: GameState, id: string): number {
  const p = s.players[id]!;
  if (p.out) return 0;
  let w = p.cash;
  for (const c of COMPANIES) w += (s.companies[c.ticker].holdings[id] ?? 0) * sharePrice(s, c.ticker);
  for (const l of Object.values(s.lots)) if (l.owner === id) w += l.price ?? 0;
  for (const d of p.debts) w -= d.amount;
  return w;
}

const MEANINGFUL = new Set<GameEvent['kind']>(['bought-lot', 'toll', 'company-toll', 'card', 'bid', 'shares-bought', 'acquired', 'ipo', 'lot-absorbed', 'takeover', 'deal-done']);

export function measure(seed: number, players: number, config: Config = DEFAULT_CONFIG, maxRounds = 200, bot: BotOptions = DEFAULT_BOT): Pacing {
  let s = createGame(Array.from({ length: players }, (_, i) => ({ id: `p${i + 1}`, name: `Bot ${i + 1}` })), seed, config);
  let r = seed * 7919 + 1;
  const rand = () => ((r = (r * 1103515245 + 12345) % 2147483648) / 2147483648);
  const out: Pacing = {
    rounds: 0, finished: false, firstPurchase: -1, firstToll: -1, firstIpo: -1, fourthIpo: -1, firstBankrupt: -1, secondBankrupt: -1,
    deadEarly: 0, deadMid: 0, income: { exchange: 0, earnings: 0, tolls: 0, cards: 0 },
    tollsEarly: [], tollsMid: [], tollsLate: [], maxToll: 0, worstHit: 0, leadChanges: 0, winnerRankAt10: 0, takeovers: 0, roundsAtLeast: 0,
    bigCoLotsAt20: 0, coLotsAt20: 0, offers: 0, offersTaken: 0, tail: 0, leaderWorth: [], builds: 0, towers: 0, streetsFinished: 0, firstBuild: -1, emptyIpos: 0,
  };
  let ipos = 0;
  let turnMeaningful = false;
  const turns = { early: 0, earlyDead: 0, mid: 0, midDead: 0 };
  let leader: string | null = null;
  let rankAt10: string[] = [];
  let lastRound = 1;

  for (let step = 0; step < 300000 && s.round <= maxRounds; step++) {
    const a = botAction(s, rand, bot);
    if (!a) break;
    let res;
    try {
      res = apply(s, a);
    } catch (e) {
      if (!(e instanceof GameError)) throw e;
      // A bot asked for something the rules refuse: fall back to the safe move for the phase.
      const ph = s.phase;
      const fallback =
        ph.kind === 'end-turn' ? { type: 'endTurn' as const, player: s.turnOrder[s.current]! }
        : ph.kind === 'company-offer' ? { type: 'companyDecision' as const, player: ph.ceo, accept: false }
        : ph.kind === 'buyout-force' ? { type: 'forceBuyout' as const, player: ph.ceo, pay: false }
        : { type: 'closeAuction' as const };
      try {
        res = apply(s, fallback);
      } catch {
        break;
      }
    }
    const before = s;
    s = res.state;
    for (const e of res.events) {
      if (MEANINGFUL.has(e.kind)) turnMeaningful = true;
      const round = before.round;
      if (e.kind === 'bought-lot' && out.firstPurchase < 0) out.firstPurchase = round;
      if (e.kind === 'income') out.income.exchange += e.amount;
      if (e.kind === 'earnings') out.income.earnings += Object.values(e.paid).reduce((x, y) => x + y, 0);
      if (e.kind === 'cash-change' && e.amount > 0) out.income.cards += e.amount;
      if (e.kind === 'toll' || e.kind === 'company-toll') {
        if (out.firstToll < 0) out.firstToll = round;
        out.income.tolls += e.amount;
        (round <= 10 ? out.tollsEarly : round <= 25 ? out.tollsMid : out.tollsLate).push(e.amount);
        out.maxToll = Math.max(out.maxToll, e.amount);
        const w = worth(before, e.player);
        if (w > 0) out.worstHit = Math.max(out.worstHit, e.amount / w);
      }
      if (e.kind === 'ipo') {
        ipos++;
        if (out.firstIpo < 0) out.firstIpo = round;
        if (ipos === 4) out.fourthIpo = round;
      }
      if (e.kind === 'bankrupt') {
        if (out.firstBankrupt < 0) out.firstBankrupt = round;
        else if (out.secondBankrupt < 0) out.secondBankrupt = round;
      }
      if (e.kind === 'takeover') out.takeovers++;
      if (e.kind === 'built') {
        out.builds++;
        if (e.level >= 5) out.towers++;
        if (out.firstBuild < 0) out.firstBuild = round;
      }
      if (e.kind === 'street-completed') out.streetsFinished++;
      if (e.kind === 'company-offer') out.offers++;
      if (e.kind === 'acquired') out.offersTaken++;
      if (e.kind === 'turn') {
        if (round <= 5) (turns.early++, turnMeaningful || turns.earlyDead++);
        else if (round <= 20) (turns.mid++, turnMeaningful || turns.midDead++);
        turnMeaningful = false;
      }
    }
    if (s.round !== lastRound) {
      lastRound = s.round;
      const live = s.turnOrder.filter((id) => !s.players[id]!.out);
      const ranked = [...live].sort((x, y) => worth(s, y) - worth(s, x));
      if (ranked[0] && ranked[0] !== leader) {
        if (leader) out.leadChanges++;
        leader = ranked[0];
      }
      if (s.round === 10) rankAt10 = ranked;
      if (s.round % 10 === 0 && s.round <= 40) out.leaderWorth.push(ranked[0] ? worth(s, ranked[0]) : 0);
      if (s.round === 20) {
        const counts = COMPANIES.map((c) => Object.values(s.lots).filter((l) => l.company === c.ticker).length);
        out.bigCoLotsAt20 = Math.max(...counts);
        out.coLotsAt20 = counts.reduce((a, b) => a + b, 0);
      }
    }
  }
  out.rounds = s.round;
  out.finished = s.phase.kind === 'game-over';
  out.emptyIpos = COMPANIES.filter((c) => s.companies[c.ticker].status === 'active' && !Object.values(s.lots).some((l) => l.company === c.ticker)).length;
  out.deadEarly = turns.early ? turns.earlyDead / turns.early : 0;
  out.deadMid = turns.mid ? turns.midDead / turns.mid : 0;
  if (out.firstBankrupt > 0) out.tail = s.round - out.firstBankrupt;
  if (s.phase.kind === 'game-over') out.winnerRankAt10 = rankAt10.indexOf(s.phase.winner) + 1;
  return out;
}

const med = (xs: number[]) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]! : 0);
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

export function summarize(results: Pacing[]) {
  const ok = (xs: number[]) => xs.filter((x) => x >= 0);
  const inc = results.reduce((a, r) => ({ exchange: a.exchange + r.income.exchange, earnings: a.earnings + r.income.earnings, tolls: a.tolls + r.income.tolls, cards: a.cards + r.income.cards }), { exchange: 0, earnings: 0, tolls: 0, cards: 0 });
  const total = inc.exchange + inc.earnings + inc.tolls + inc.cards;
  return {
    finished: `${results.filter((r) => r.finished).length}/${results.length}`,
    roundsMedian: med(results.map((r) => r.rounds)),
    firstPurchase: med(ok(results.map((r) => r.firstPurchase))),
    firstToll: med(ok(results.map((r) => r.firstToll))),
    firstIpo: med(ok(results.map((r) => r.firstIpo))),
    fourthIpo: med(ok(results.map((r) => r.fourthIpo))),
    firstBankrupt: med(ok(results.map((r) => r.firstBankrupt))),
    secondBankrupt: med(ok(results.map((r) => r.secondBankrupt))),
    deadTurnsR1to5: `${Math.round(mean(results.map((r) => r.deadEarly)) * 100)}%`,
    deadTurnsR6to20: `${Math.round(mean(results.map((r) => r.deadMid)) * 100)}%`,
    incomeShare: Object.fromEntries(Object.entries(inc).map(([k, v]) => [k, `${Math.round((v / total) * 100)}%`])),
    tollMedian: { r1to10: med(results.flatMap((r) => r.tollsEarly)), r11to25: med(results.flatMap((r) => r.tollsMid)), r26on: med(results.flatMap((r) => r.tollsLate)) },
    maxToll: med(results.map((r) => r.maxToll)),
    worstHitMedian: `${Math.round(med(results.map((r) => r.worstHit)) * 100)}% of worth`,
    leadChanges: mean(results.map((r) => r.leadChanges)).toFixed(1),
    winnerLeadingAt10: `${Math.round((results.filter((r) => r.winnerRankAt10 === 1).length / Math.max(1, results.filter((r) => r.finished).length)) * 100)}%`,
    takeovers: mean(results.map((r) => r.takeovers)).toFixed(1),
    companyLotsAt20: `${med(results.map((r) => r.coLotsAt20))} of 60 (biggest ${med(results.map((r) => r.bigCoLotsAt20))})`,
    expansionOffersTaken: `${Math.round(mean(results.map((r) => r.offersTaken)))}/${Math.round(mean(results.map((r) => r.offers)))}`,
    roundsAfterFirstBankruptcy: med(results.filter((r) => r.tail > 0).map((r) => r.tail)),
    buildsPerGame: mean(results.map((r) => r.builds)).toFixed(1),
    towersPerGame: mean(results.map((r) => r.towers)).toFixed(1),
    streetBuyoutsPerGame: mean(results.map((r) => r.streetsFinished)).toFixed(1),
    firstBuild: med(ok(results.map((r) => r.firstBuild))),
    landlessCompaniesAtEnd: mean(results.map((r) => r.emptyIpos)).toFixed(1),
    leaderWorthAtRound: Object.fromEntries([10, 20, 30, 40].map((rd, i) => [rd, med(results.map((r) => r.leaderWorth[i] ?? 0).filter((x) => x > 0))])),
  };
}

export function runBatch(games: number, players: number, config: Config = DEFAULT_CONFIG, bot: BotOptions = DEFAULT_BOT, maxRounds = 200) {
  return summarize(Array.from({ length: games }, (_, i) => measure(1000 + i * 37, players, config, maxRounds, bot)));
}

const isMain = typeof process !== 'undefined' && process.argv[1]?.endsWith('pacing.ts');
if (isMain) {
  const games = Number(process.argv[2] ?? 30);
  const players = Number(process.argv[3] ?? 5);
  const results = Array.from({ length: games }, (_, i) => measure(1000 + i * 37, players));
  console.log(JSON.stringify(summarize(results), null, 2));
}
