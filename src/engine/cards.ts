// The two decks. The Daily Report (outer special squares) deals small, steady effects;
// Newsflash! (the four specials beside the Exchange) shakes up prices, earnings, tolls and control.
// Any card that targets "a random company" picks with the game's seeded dice, so every sector has the same odds.

import { EXCHANGE_ID, isOnExchange } from './board';
import { bankSupply } from './buildings';
import { BOARD } from './boardInstance';
import { COMPANIES, SECTOR_NAMES, type Sector, type Ticker } from './companies';
import { addLap, randomIndex, shuffle } from './effects';
import { companyInfo, companyLotIds, freeMoneyLeft, sectorsOf, sharePrice, startIpo, type Ctx } from './market';
import type { GameState, PlayerState } from './state';
import { startVote } from './votes';

export type DeckName = 'daily' | 'newsflash';

export interface Card {
  id: string;
  deck: DeckName;
  title: string;
  text: string;
  /** Text that depends on the game, such as which companies a sector card hits right now. */
  describe?: (state: GameState) => string;
  play: (ctx: Ctx, drawer: PlayerState) => void;
  /**
   * Boom cards (free money) only come up early, while the bank is still generous; bust cards only
   * late, once it has dried up. Cards without an era come up all game.
   */
  era?: 'boom' | 'bust';
}

// --- helpers ------------------------------------------------------------------

const active = (state: GameState) => COMPANIES.map((c) => c.ticker).filter((t) => state.companies[t].status === 'active');

/** Moves a company's price by a percentage. A company that isn't public yet shrugs it off. */
function movePrice(ctx: Ctx, ticker: Ticker, percent: number) {
  const c = ctx.state.companies[ticker];
  if (c.status !== 'active') return;
  c.sentiment = Math.min(3, Math.max(0.3, c.sentiment * (1 + percent / 100)));
  ctx.events.push({ kind: 'price-move', ticker, percent, price: sharePrice(ctx.state, ticker) });
}

function moveAll(ctx: Ctx, percent: number, which: (t: Ticker) => boolean = () => true) {
  for (const t of active(ctx.state)) if (which(t)) movePrice(ctx, t, percent);
}

function cash(ctx: Ctx, player: PlayerState, amount: number, reason: string) {
  const amt = Math.round(amount);
  if (amt === 0) return;
  if (amt > 0) player.cash += amt;
  else {
    const paid = Math.min(player.cash, -amt);
    player.cash -= paid;
    if (paid < -amt) {
      player.debts.push({ creditor: null, amount: -amt - paid });
      player.inHolding = true;
      ctx.events.push({ kind: 'sent-to-holding', player: player.id, owed: -amt - paid });
    }
  }
  ctx.events.push({ kind: 'cash-change', player: player.id, amount: amt, reason });
}

function holdingsValue(state: GameState, player: PlayerState): number {
  return active(state).reduce((sum, t) => sum + (state.companies[t].holdings[player.id] ?? 0) * sharePrice(state, t), 0);
}

/** The company this player holds the most shares of, if any. */
function biggestHolding(state: GameState, player: PlayerState): Ticker | null {
  let best: Ticker | null = null;
  let most = 0;
  for (const t of active(state)) {
    const n = state.companies[t].holdings[player.id] ?? 0;
    if (n > most) {
      best = t;
      most = n;
    }
  }
  return best;
}

function randomActive(ctx: Ctx): Ticker | null {
  const list = active(ctx.state);
  return list.length ? list[randomIndex(ctx.state, list.length)]! : null;
}

/** The nearest Exchange square by steps along the board. */
function nearestExchange(from: string): string {
  const seen = new Set([from]);
  let frontier = [from];
  while (frontier.length) {
    for (const id of frontier) if (isOnExchange(BOARD, id)) return id;
    const next: string[] = [];
    for (const id of frontier) for (const n of BOARD.squares.get(id)!.neighbors) if (!seen.has(n)) (seen.add(n), next.push(n));
    frontier = next;
  }
  return EXCHANGE_ID;
}

// --- The Daily Report ---------------------------------------------------------

const SECTOR_NEWS: Record<Sector, [string, string]> = {
  banking: ['Strong Quarter at the Banks', 'Loan Defaults Tick Up'],
  utilities: ['Heat Wave Lifts Demand', 'Regulators Freeze Rates'],
  agriculture: ['Bumper Crop', 'Late Frost'],
  healthcare: ['New Treatment Approved', 'Drug Trial Setback'],
  energy: ['New Pipeline Opens', 'Refinery Outage'],
  technology: ['Launch-Day Buzz', 'Service Outage'],
  mining: ['New Vein Struck', 'Quarry Floods'],
  media: ['Box Office Hit', 'Box Office Flop'],
};

/** Public companies doing business in a sector right now. After takeovers that can be one company in several sectors. */
function inSector(state: GameState, sector: Sector): Ticker[] {
  return active(state).filter((t) => sectorsOf(state, t).includes(sector));
}

function sectorText(state: GameState, sector: Sector, verb: string): string {
  const hit = inSector(state, sector).map((t) => `⟦${t}⟧`);
  const label = SECTOR_NAMES[sector];
  return hit.length ? `${label} ${verb} 7.5%: ${hit.join(' and ')}.` : `${label} ${verb} 7.5%, but no ${label.toLowerCase()} company is public yet.`;
}

const DAILY: Card[] = [
  ...COMPANIES.flatMap(({ sector }): Card[] => [
    {
      id: `daily-${sector}-up`,
      deck: 'daily',
      title: SECTOR_NEWS[sector][0],
      text: `${SECTOR_NAMES[sector]} rises 7.5%.`,
      describe: (state) => sectorText(state, sector, 'rises'),
      play: (ctx) => inSector(ctx.state, sector).forEach((t) => movePrice(ctx, t, 7.5)),
    },
    {
      id: `daily-${sector}-down`,
      deck: 'daily',
      title: SECTOR_NEWS[sector][1],
      text: `${SECTOR_NAMES[sector]} falls 7.5%.`,
      describe: (state) => sectorText(state, sector, 'falls'),
      play: (ctx) => inSector(ctx.state, sector).forEach((t) => movePrice(ctx, t, -7.5)),
    },
  ]),
  { id: 'christmas', era: 'boom', deck: 'daily', title: 'Christmas Came Early', text: 'Earn 5% of your stock holdings’ value as cash.', play: (ctx, p) => cash(ctx, p, holdingsValue(ctx.state, p) * 0.05, 'Christmas Came Early') },
  { id: 'interest', deck: 'daily', title: 'Interest Payment', text: 'Earn 5% on the cash you hold.', play: (ctx, p) => cash(ctx, p, p.cash * 0.05, 'Interest Payment') },
  { id: 'windfall', era: 'boom', deck: 'daily', title: 'Clerical Windfall', text: 'Collect $50k from the bank.', play: (ctx, p) => cash(ctx, p, 50, 'Clerical Windfall') },
  { id: 'inheritance', era: 'boom', deck: 'daily', title: 'Inheritance', text: 'Collect $150k from the bank.', play: (ctx, p) => cash(ctx, p, 150, 'Inheritance') },
  {
    id: 'property-tax',
    deck: 'daily',
    title: 'Property Tax',
    text: 'Pay $20k for each lot you own privately.',
    play: (ctx, p) => cash(ctx, p, -20 * Object.values(ctx.state.lots).filter((l) => l.owner === p.id).length, 'Property Tax'),
  },
  { id: 'tax-season', deck: 'daily', title: 'Tax Season', text: 'Pay 5% of the cash you hold.', play: (ctx, p) => cash(ctx, p, -p.cash * 0.05, 'Tax Season') },
  {
    id: 'insider-tip',
    deck: 'daily',
    title: 'Insider Tip',
    text: 'Peek at the top Newsflash! card. Keep it to yourself.',
    play: (ctx, p) => {
      const top = peekTop(ctx, 'newsflash');
      ctx.events.push({ kind: 'insider-tip', player: p.id, cardId: top.id, title: top.title, text: top.text });
    },
  },
  {
    id: 'express-route',
    deck: 'daily',
    title: 'Express Route',
    text: 'Move straight to the nearest Exchange square.',
    play: (ctx, p) => {
      const to = nearestExchange(p.position);
      p.position = to;
      p.cameFrom = null;
      ctx.events.push({ kind: 'moved', player: p.id, to, path: [to] });
    },
  },
  {
    id: 'analyst-upgrade',
    deck: 'daily',
    title: 'Analyst Upgrade',
    text: 'The company you hold most of rises 10%.',
    play: (ctx, p) => {
      const t = biggestHolding(ctx.state, p);
      if (t) movePrice(ctx, t, 10);
    },
  },
  {
    id: 'analyst-downgrade',
    deck: 'daily',
    title: 'Analyst Downgrade',
    text: 'The company you hold most of falls 10%.',
    play: (ctx, p) => {
      const t = biggestHolding(ctx.state, p);
      if (t) movePrice(ctx, t, -10);
    },
  },
  {
    id: 'ceo-stipend',
    era: 'boom',
    deck: 'daily',
    title: 'CEO Stipend',
    text: 'Every CEO collects $50k for each company they run.',
    play: (ctx) => {
      for (const t of active(ctx.state)) {
        const ceo = ctx.state.companies[t].ceo;
        if (ceo) cash(ctx, ctx.state.players[ceo]!, 50, 'CEO Stipend');
      }
    },
  },
  {
    id: 'office-party',
    deck: 'daily',
    title: 'Office Party',
    text: 'Pay every other player $20k, up to $100k in all.',
    play: (ctx, p) => {
      const others = Object.values(ctx.state.players).filter((o) => o.id !== p.id && !o.out);
      const each = Math.min(20, Math.floor(100 / Math.max(1, others.length)));
      for (const o of others) {
        const paid = Math.min(each, p.cash);
        p.cash -= paid;
        o.cash += paid;
      }
      ctx.events.push({ kind: 'cash-change', player: p.id, amount: -each * others.length, reason: 'Office Party' });
    },
  },
  { id: 'confidence', deck: 'daily', title: 'Consumer Confidence', text: 'Every company rises 5%.', play: (ctx) => moveAll(ctx, 5) },
  { id: 'slump', deck: 'daily', title: 'Consumer Slump', text: 'Every company falls 5%.', play: (ctx) => moveAll(ctx, -5) },
  {
    id: 'building-inspection',
    era: 'bust',
    deck: 'daily',
    title: 'Building Inspection',
    text: 'Every CEO pays $20k for each office and $100k for each Tower on the land of the companies they run.',
    play: (ctx) => {
      for (const t of active(ctx.state)) {
        const ceo = ctx.state.companies[t].ceo;
        if (!ceo) continue;
        let bill = 0;
        for (const l of Object.values(ctx.state.lots)) if (l.company === t && l.buildings) bill += l.buildings >= 5 ? 100 : 20 * l.buildings;
        if (bill > 0) cash(ctx, ctx.state.players[ceo]!, -bill, 'Building Inspection');
      }
    },
  },
  { id: 'credit-crunch', era: 'bust', deck: 'daily', title: 'Credit Crunch', text: 'Pay 10% of the cash you hold.', play: (ctx, p) => cash(ctx, p, -p.cash * 0.1, 'Credit Crunch') },
  {
    id: 'margin-squeeze',
    era: 'bust',
    deck: 'daily',
    title: 'Margin Squeeze',
    text: 'Pay $30k for each company you hold shares in.',
    play: (ctx, p) => cash(ctx, p, -30 * active(ctx.state).filter((t) => (ctx.state.companies[t].holdings[p.id] ?? 0) > 0).length, 'Margin Squeeze'),
  },
];

// --- Newsflash! ---------------------------------------------------------------

const NEWSFLASH: Card[] = [
  { id: 'crash', deck: 'newsflash', title: 'Market Crash', text: 'Every company falls 15%.', play: (ctx) => moveAll(ctx, -15) },
  { id: 'bull', deck: 'newsflash', title: 'Bull Run', text: 'Every company rises 15%.', play: (ctx) => moveAll(ctx, 15) },
  {
    id: 'wrecking-ball',
    era: 'bust',
    deck: 'newsflash',
    title: 'Wrecking Ball',
    text: 'The tallest building on the board loses a level. A Tower drops back to four offices.',
    play: (ctx) => {
      let best: string | null = null;
      for (const [id, l] of Object.entries(ctx.state.lots)) if ((l.buildings ?? 0) > (best ? ctx.state.lots[best]!.buildings ?? 0 : 0)) best = id;
      if (!best) return;
      const lot = ctx.state.lots[best]!;
      // A Tower comes down to four offices, or as many as the bank still has.
      lot.buildings = lot.buildings! >= 5 ? Math.min(4, bankSupply(ctx.state).offices) : lot.buildings! - 1;
    },
  },
  {
    id: 'black-swan',
    deck: 'newsflash',
    title: 'Black Swan',
    text: 'A random company falls 25%.',
    play: (ctx) => {
      const t = randomActive(ctx);
      if (t) movePrice(ctx, t, -25);
    },
  },
  {
    id: 'moonshot',
    deck: 'newsflash',
    title: 'Moonshot',
    text: 'A random company rises 25%.',
    play: (ctx) => {
      const t = randomActive(ctx);
      if (t) movePrice(ctx, t, 25);
    },
  },
  {
    id: 'short-squeeze',
    deck: 'newsflash',
    title: 'Short Squeeze',
    text: 'The lowest-priced company rises 25%.',
    play: (ctx) => {
      const list = active(ctx.state).sort((x, y) => sharePrice(ctx.state, x) - sharePrice(ctx.state, y));
      if (list[0]) movePrice(ctx, list[0], 25);
    },
  },
  { id: 'recession', deck: 'newsflash', title: 'Recession', text: 'The next earnings season pays half.', play: (ctx) => void (ctx.state.effects.earningsMultiplier *= 0.5) },
  { id: 'boom', deck: 'newsflash', title: 'Boom Year', text: 'The next earnings season pays 1.5×.', play: (ctx) => void (ctx.state.effects.earningsMultiplier *= 1.5) },
  {
    id: 'spotlight',
    deck: 'newsflash',
    title: 'Spotlight',
    text: 'A random company’s next earnings are doubled.',
    play: (ctx) => void (ctx.state.effects.spotlight = randomActive(ctx)),
  },
  { id: 'tax-holiday', deck: 'newsflash', title: 'Tax Holiday', text: 'No tolls are paid for one round.', play: (ctx) => addLap(ctx.state, 'tax-holiday') },
  { id: 'rush-hour', deck: 'newsflash', title: 'Rush Hour', text: 'Every toll is doubled for one round.', play: (ctx) => addLap(ctx.state, 'rush-hour') },
  {
    id: 'scandal',
    deck: 'newsflash',
    title: 'Scandal',
    text: 'A random company’s tolls are halved until the next earnings season.',
    play: (ctx) => void (ctx.state.effects.scandal = randomActive(ctx)),
  },
  {
    id: 'board-revolt',
    deck: 'newsflash',
    title: 'Board Revolt',
    text: 'The CEO of the company you hold most of faces a vote right now.',
    play: (ctx, p) => {
      const t = biggestHolding(ctx.state, p);
      if (!t) return;
      const c = ctx.state.companies[t];
      // You challenge, unless you're the CEO; then the next-largest holder does.
      let challenger: string | null = c.ceo === p.id ? null : p.id;
      if (!challenger) {
        const others = Object.entries(c.holdings).filter(([pid, n]) => pid !== c.ceo && n > 0).sort((x, y) => y[1] - x[1]);
        challenger = others[0]?.[0] ?? null;
      }
      if (challenger) startVote(ctx, t, challenger, p.id, 'end-turn');
    },
  },
  {
    id: 'antitrust',
    deck: 'newsflash',
    title: 'Antitrust Probe',
    text: 'The biggest company can’t expand or capture for one round.',
    play: (ctx) => {
      const list = active(ctx.state).sort((x, y) => companyLotIds(ctx.state, y).length - companyLotIds(ctx.state, x).length);
      if (list[0]) addLap(ctx.state, 'antitrust', list[0]);
    },
  },
  {
    id: 'merger-mania',
    deck: 'newsflash',
    title: 'Merger Mania',
    text: 'Captures cost 2× market instead of 3× until the next earnings season.',
    play: (ctx) => void (ctx.state.effects.captureMultiple = 2),
  },
  {
    id: 'ipo-frenzy',
    deck: 'newsflash',
    title: 'IPO Frenzy',
    text: 'A private company with land already owned in its district goes public now. If there is none, every company rises 10%.',
    play: (ctx) => {
      // Only a company with land to found it: an IPO with no land would be an empty shell.
      const dormant = COMPANIES.map((c) => c.ticker).filter(
        (t) => ctx.state.companies[t].status === 'dormant' && Object.entries(ctx.state.lots).some(([id, l]) => l.owner && id.startsWith(`LOT:${t}-`)),
      );
      if (dormant.length === 0) return moveAll(ctx, 10);
      startIpo(ctx, dormant[randomIndex(ctx.state, dormant.length)]!);
    },
  },
  { id: 'trading-halt', deck: 'newsflash', title: 'Trading Halt', text: 'No share trades on the Exchange for one round.', play: (ctx) => addLap(ctx.state, 'trading-halt') },
  { id: 'open-floor', deck: 'newsflash', title: 'Open Floor', text: 'For one round, deals can be proposed from anywhere on the board.', play: (ctx) => addLap(ctx.state, 'open-floor') },
  {
    id: 'bailout',
    deck: 'newsflash',
    title: 'Bailout',
    text: 'Everyone in the holding square goes free, and their debts are forgiven in full.',
    play: (ctx) => {
      for (const o of Object.values(ctx.state.players)) {
        if (!o.inHolding) continue;
        o.debts = [];
        o.inHolding = false;
        ctx.events.push({ kind: 'released', player: o.id });
      }
    },
  },
];

export const CARDS: ReadonlyMap<string, Card> = new Map([...DAILY, ...NEWSFLASH].map((c) => [c.id, c]));

/** Which era the game is in: boom while the free money flows, bust once it's mostly gone. */
export function eraOf(state: GameState): 'boom' | 'mid' | 'bust' {
  const left = freeMoneyLeft(state);
  return left >= 1 ? 'boom' : left > 0.5 ? 'mid' : 'bust';
}

function inEra(state: GameState, card: Card): boolean {
  if (!card.era) return true;
  const era = eraOf(state);
  return card.era === 'boom' ? era !== 'bust' : era === 'bust';
}

export function freshDeck(state: GameState, deck: DeckName): string[] {
  return shuffle(
    state,
    (deck === 'daily' ? DAILY : NEWSFLASH).filter((c) => inEra(state, c)).map((c) => c.id),
  );
}

/** The top card that fits the era. Cards from another era are set aside as the deck is dealt. */
function peekTop(ctx: Ctx, deck: DeckName): Card {
  const d = ctx.state.decks;
  for (;;) {
    if (d[deck].length === 0) d[deck] = freshDeck(ctx.state, deck);
    const card = CARDS.get(d[deck][0]!);
    if (card && inEra(ctx.state, card)) return card;
    d[deck].shift();
  }
}

/** Draws and plays the top card of a deck. A deck that runs out is reshuffled. */
export function drawCard(ctx: Ctx, deck: DeckName, drawer: PlayerState) {
  const card = peekTop(ctx, deck);
  ctx.state.decks[deck].shift();
  ctx.events.push({ kind: 'card', player: drawer.id, deck, cardId: card.id, title: card.title, text: card.describe ? card.describe(ctx.state) : card.text });
  card.play(ctx, drawer);
}

