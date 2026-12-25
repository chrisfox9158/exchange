// Turns engine events into the sentences the screens show. One event can make several lines:
// one for the TV, and private ones for the phones it concerns (a toll's payer and its earners).
// Companies are written as ⟦MRDN⟧, which the screens render as name plus colored ticker.

import { getSquare, lotsInDistrict, type LotSquare } from '../engine/board';
import { BOARD } from '../engine/boardInstance';
import type { Ticker } from '../engine/companies';
import { ipoTriggerFor } from '../engine/market';
import type { DealSide, GameEvent, GameState } from '../engine/state';
import { co, money, place } from './theme';

export interface FeedLine {
  id: number;
  text: string;
  /** Only this player's phone sees the line. */
  privateTo?: string;
  /** Lines worth the TV's big headline spot. */
  big?: boolean;
  /** Marks the start of a player's turn. */
  turn?: boolean;
  /**
   * Phones pop these up. `pay` must be acknowledged (you owe money); `gain` is good news worth
   * gloating over; `info` is a heads-up.
   */
  alert?: 'pay' | 'gain' | 'info';
}

type Line = Omit<FeedLine, 'id'>;

const sq = (id: string) => place(getSquare(BOARD, id).name);

/** "Chris", "Chris and Ava", "Chris, Ava and Marcus". */
export function listOf(names: string[]): string {
  return names.length <= 2 ? names.join(' and ') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

/** Who gets a given toll break, for the narrator. */
function insider(share: number): string {
  const off = 1 - share;
  return off >= 0.85 ? 'CEO and big shareholder' : off >= 0.7 ? 'a big shareholder' : 'CEO';
}

export function sideText(state: GameState, side: DealSide): string {
  const parts: string[] = [];
  if (side.cash > 0) parts.push(money(side.cash));
  for (const [t, n] of Object.entries(side.shares)) if (n) parts.push(`${n} ${co(t as Ticker)} ${n === 1 ? 'share' : 'shares'}`);
  for (const l of side.lots) parts.push(sq(l));
  return parts.length ? listOf(parts) : 'nothing';
}

/** After a lot sells: how close its company is to going public. */
function ipoProgress(state: GameState, lotId: string): string {
  const lot = getSquare(BOARD, lotId) as LotSquare;
  const t = lot.district;
  if (state.companies[t].status !== 'dormant') return '';
  const owned = lotsInDistrict(BOARD, t).filter((l) => state.lots[l.id]!.owner || state.lots[l.id]!.company).length;
  const need = ipoTriggerFor(state, t);
  const left = need - owned;
  return left === 1 ? ` One more ${co(t)} lot and it goes public.` : left > 1 ? ` ${owned} of ${need} ${co(t)} lots owned before it goes public.` : '';
}

/** A headline on the TV plus a note on every phone still in the game. */
function everyone(state: GameState, text: string): Line[] {
  return [
    { text, big: true },
    ...state.turnOrder.filter((id) => !state.players[id]!.out).map((id) => ({ text, privateTo: id, alert: 'info' as const })),
  ];
}

/** What each rule shift means, in a sentence or two. */
function milestoneText(m: Extract<GameEvent, { kind: 'milestone' }>): string {
  switch (m.key) {
    case 'stipend-taper':
      return `The Exchange's start-up bonus is winding down: it pays a little less each round until round ${m.until}, the start of year two.`;
    case 'free-money-fading':
      return `Free money is drying up. The Exchange payment and landing rewards shrink every round and are gone by round ${m.until}.`;
    case 'free-money-gone':
      return 'No more free money: the Exchange no longer pays for passing, and landing rewards are gone. From here, money comes from what you own.';
    case 'inflation-starts':
      return `Year two: inflation has started. Every toll and every company's earnings now grow by ${Math.round(m.perRound * 100)}% of their base each round.`;
    case 'inflation-step':
      return `Inflation check: tolls and earnings are now ${m.multiple} times what they started at.`;
    case 'bust-era':
      return `The boom is over. Windfall cards leave the decks, and bust cards come in: ${place('Building Inspection')}, ${place('Credit Crunch')}, ${place('Margin Squeeze')} and ${place('Wrecking Ball')}.`;
    case 'breaks-shrink': {
      const pct = (x: number) => `${Math.round(x * 100)}%`;
      return `Only ${m.left} players left, and insiders' breaks shrink: on their own company's land, a 20% holder now gets ${pct(m.holder)} off, the CEO ${pct(m.ceo)}, and someone who is both ${pct(m.both)}.`;
    }
    case 'pass-ends':
      return `Only ${m.left} players left. Big shareholders lose their free pass: anyone holding 20% of a company now pays ${m.share === 0.5 ? 'half' : `${Math.round(m.share * 100)}%`} of the toll on its land.`;
    case 'closing-bell-near':
      return `${m.roundsLeft} rounds to the closing bell. If the game isn't decided by the end of round ${m.last}, the richest player still in wins.`;
    case 'final-round':
      return `Final round! The closing bell rings after round ${m.last}: unless the game ends first, the richest player still in wins.`;
  }
}

export function narrate(state: GameState, e: GameEvent): Line[] {
  const who = (id: string) => state.players[id]?.name ?? 'Someone';
  switch (e.kind) {
    case 'rolled':
      return [{ text: `${who(e.player)} rolled ${e.dice[0]} and ${e.dice[1]}.` }];
    case 'moved':
      return [{ text: `${who(e.player)} moved to ${sq(e.to)}.` }];
    case 'income':
      return [
        { text: `The Exchange paid ${who(e.player)} ${money(e.amount)} for passing through.` },
        { text: `The Exchange paid you ${money(e.amount)} for passing through.`, privateTo: e.player, alert: 'gain' },
      ];
    case 'bought-lot':
      return [{ text: `${who(e.player)} bought ${sq(e.lotId)} for ${money(e.price)}.${ipoProgress(state, e.lotId)}`, big: true }];
    case 'toll':
      return [
        { text: `${who(e.player)} paid ${who(e.owner)} ${money(e.amount)} to land on ${sq(e.lotId)}.`, big: true },
        { text: `You owe ${who(e.owner)} ${money(e.amount)} as a toll for ${sq(e.lotId)}.`, privateTo: e.player, alert: 'pay' },
        { text: `${who(e.player)} just paid you ${money(e.amount)} for landing on ${sq(e.lotId)}.`, privateTo: e.owner, alert: 'gain' },
      ];
    case 'company-toll': {
      const lines: Line[] = [
        {
          text: e.share !== undefined
            ? `${who(e.player)} paid ${co(e.ticker)} ${money(e.amount)} to land on ${sq(e.square)}, ${Math.round((1 - e.share) * 100)}% off as ${insider(e.share)}. It goes out to the shareholders.`
            : e.half
            ? `${who(e.player)} paid ${co(e.ticker)} ${money(e.amount)} to land on ${sq(e.square)}, half price as a big shareholder. It goes out to the shareholders.`
            : `${who(e.player)} paid ${co(e.ticker)} ${money(e.amount)} to land on ${sq(e.square)}. It goes out to the shareholders.`,
          big: true,
        },
        { text: `You owe ${co(e.ticker)} ${money(e.amount)} as a toll for ${sq(e.square)}. Its shareholders split it.`, privateTo: e.player, alert: 'pay' },
      ];
      for (const [pid, cut] of Object.entries(e.paid ?? {}))
        if (cut > 0 && pid !== e.player) lines.push({ text: `${who(e.player)} landed on ${sq(e.square)}. Your ${co(e.ticker)} shares just earned you ${money(cut)}.`, privateTo: pid, alert: 'gain' });
      return lines;
    }
    case 'immune':
      return [{ text: `${who(e.player)} owns 20% of ${co(e.ticker)}, so they walk through free.` }];
    case 'auction-opened':
      return e.item.kind === 'lot'
        ? [{ text: `Auction: ${sq(e.item.lotId)}. Bid on your phone.`, big: true }]
        : [{ text: `${co(e.item.ticker)} IPO: ${e.item.shares} shares up for auction. Bid on your phone.`, big: true }];
    case 'bid':
      return [{ text: `${who(e.player)} bids ${money(e.amount)}.` }];
    case 'auction-won':
      return [
        {
          text: e.item.kind === 'lot' ? `${who(e.player)} won ${sq(e.item.lotId)} for ${money(e.price)}.${ipoProgress(state, e.item.lotId)}` : `${who(e.player)} won ${e.item.shares} ${co(e.item.ticker)} shares for ${money(e.price)}.`,
          big: true,
        },
      ];
    case 'auction-unsold':
      return [{ text: e.item.kind === 'lot' ? `Nobody bid. ${sq(e.item.lotId)} stays open.` : `Nobody bid. Those shares go to the bank, for sale on the Exchange.` }];
    case 'ipo':
      return [{ text: `${co(e.ticker)} just went public at ${money(e.price)} a share!`, big: true }];
    case 'ipo-founders': {
      const owners = [...new Set(e.offers.map((o) => o.owner))];
      return [
        { text: `${co(e.ticker)} is going public! ${listOf(owners.map(who))}: sell your district land into it for founder shares, or keep it. Decide on your phones.`, big: true },
        ...owners.map((o) => ({
          text: `${co(e.ticker)} is going public. You own land in its district: choose whether to sell it in for founder shares or keep it.`,
          privateTo: o,
          alert: 'info' as const,
        })),
      ];
    }
    case 'founder-choice':
      return [{ text: `${who(e.owner)} ${e.join ? 'sells' : 'keeps'} ${sq(e.lotId)}${e.join ? ` into ${co(e.ticker)} for founder shares` : ''}.` }];
    case 'join-offered':
      return [{ text: `${sq(e.lotId)} sits on ${co(e.ticker)}'s frontier. ${who(e.owner)}, sell it in for ${e.shares} shares, or keep it?`, big: true }];
    case 'join-declined':
      return [{ text: `${who(e.owner)} keeps ${sq(e.lotId)}.` }];
    case 'ceo':
      return [
        { text: `${who(e.player)} is now CEO of ${co(e.ticker)}.`, big: e.reason === 'vote' },
        { text: `You're now CEO of ${co(e.ticker)}. When a shareholder lands next to its land, you decide whether it expands.`, privateTo: e.player, alert: 'gain' },
      ];
    case 'shares-bought':
      return [{ text: `${who(e.player)} bought ${e.count} ${co(e.ticker)} at ${money(e.price)}${e.discount ? ' (HQ discount)' : ''}.` }];
    case 'shares-sold':
      return [{ text: `${who(e.player)} sold ${e.count} ${co(e.ticker)} at ${money(e.price)}.` }];
    case 'vote-called':
      return [{ text: `Vote at ${co(e.ticker)}: should ${who(e.challenger)} replace the CEO? Shareholders, vote on your phones.`, big: true }];
    case 'vote-result':
      return [{ text: e.won ? `${who(e.challenger)} won the vote, ${e.support} shares to ${e.needed - 1}.` : `The vote failed. ${who(e.challenger)} had ${e.support} shares and needed ${e.needed}.`, big: true }];
    case 'squeeze-out':
      return [{ text: `${who(e.player)} bought out every other shareholder of ${co(e.ticker)}. It's all theirs.`, big: true }];
    case 'earnings':
      return []; // Earnings season gets its own screen.
    case 'market':
      return [];
    case 'company-offer': {
      const what = e.move === 'expand' ? `expand onto ${sq(e.lotId)}` : e.move === 'capture' ? `capture ${sq(e.lotId)} for ${money(e.price)}` : `buy out ${sq(e.lotId)}`;
      return [{ text: `${who(e.lander)} landed on ${co(e.ticker)}'s frontier. CEO ${who(e.ceo)}: ${what}?`, big: true }];
    }
    case 'company-declined':
      return [{ text: `${who(e.ceo)} said not yet.` }];
    case 'acquired':
      return [{ text: `${co(e.ticker)} took ${sq(e.lotId)} for ${money(e.cost)}.`, big: true }];
    case 'lot-absorbed':
      return [
        { text: `${sq(e.lotId)} joined ${co(e.ticker)}. ${who(e.player)} gets ${e.shares} shares for it.` },
        { text: `${sq(e.lotId)} joined ${co(e.ticker)}. You got ${e.shares} shares for it.`, privateTo: e.player, alert: 'gain' },
      ];
    case 'rights-offered':
      return [
        { text: `${who(e.player)} can buy ${e.shares} new ${co(e.ticker)} shares to keep their stake.` },
        { text: `${co(e.ticker)} issued new shares. Buy ${e.shares} at ${money(e.price)} each to keep your stake. Open until this turn ends.`, privateTo: e.player, alert: 'info' },
      ];
    case 'rights-taken':
      return [{ text: `${who(e.player)} kept their stake in ${co(e.ticker)}.` }];
    case 'buyout-offered':
      return [
        {
          text:
            e.offer && (e.offer.lots.length || Object.keys(e.offer.shares).length)
              ? `${co(e.ticker)} offers ${who(e.owner)} ${sideText(state, e.offer)} (worth ${money(e.amount)}) for ${sq(e.lotId)}.`
              : `${co(e.ticker)} offers ${who(e.owner)} ${money(e.amount)} for ${sq(e.lotId)}.`,
          big: true,
        },
      ];
    case 'buyout-rejected':
      return [{ text: `${who(e.owner)} turned it down.` }];
    case 'takeover':
      return [{ text: `${co(e.acquirer)} has taken over ${co(e.target)}! Shareholders are paid in ${e.acquirer} shares.`, big: true }];
    case 'sent-to-holding':
      return [
        { text: `${who(e.player)} is ${money(e.owed)} short and goes to the holding square.`, big: true },
        { text: `You're ${money(e.owed)} short, so you're in Holding. Anything you earn now goes straight to the debt, and each turn the bank sells your shares to cover the rest.`, privateTo: e.player, alert: 'pay' },
      ];
    case 'card':
      return [{ text: `${place(e.deck === 'daily' ? 'The Daily Report' : 'Newsflash!')}: ${place(e.title)}. ${e.text}`, big: true }];
    case 'insider-tip':
      return [{ text: `Insider tip, just for you: the next ${place('Newsflash!')} is ${place(e.title)}. ${e.text}`, privateTo: e.player, alert: 'info' }];
    case 'price-move':
      return [{ text: `${co(e.ticker)} ${e.percent > 0 ? 'rises' : 'falls'} ${Math.abs(e.percent)}% to ${money(e.price)}.` }];
    case 'cash-change':
      return [
        { text: `${who(e.player)} ${e.amount >= 0 ? 'collects' : 'pays'} ${money(Math.abs(e.amount))}.` },
        e.amount >= 0
          ? { text: `${e.reason}: you collect ${money(e.amount)}.`, privateTo: e.player, alert: 'gain' }
          : { text: `${e.reason}: you pay ${money(-e.amount)}.`, privateTo: e.player, alert: 'pay' },
      ];
    case 'margin-call':
      return [{ text: `Margin call: the bank sold ${e.shares} of ${who(e.player)}'s ${co(e.ticker)} for ${money(e.raised)}.`, big: true }];
    case 'released':
      return [
        { text: `${who(e.player)} is paid up and out of the holding square.` },
        { text: `You're paid up and out of Holding.`, privateTo: e.player, alert: 'info' },
      ];
    case 'fire-sale':
      return [{ text: `Fire sale! ${who(e.player)}'s ${sq(e.lotId)} goes to the highest bidder.`, big: true }];
    case 'bankrupt':
      return [{ text: `${who(e.player)} is out of the game.`, big: true }];
    case 'deal-proposed':
      // Offers stay between the two players until one is accepted.
      return [{ text: e.deal.counter ? `${who(e.deal.from)} countered your offer. Open Deals to see their terms.` : `${who(e.deal.from)} sent you a deal. Open Deals to see it.`, privateTo: e.deal.to, alert: 'info' }];
    case 'deal-done':
      return [
        {
          text: `Deal done. ${who(e.deal.from)} gave ${sideText(state, e.deal.give)}; ${who(e.deal.to)} gave ${sideText(state, e.deal.get)}.`,
          big: true,
        },
      ];
    case 'deal-declined':
      return [];
    case 'game-over':
      return [
        {
          text:
            e.reason === 'target'
              ? `${who(e.winner)} hit the target and wins Exchange!`
              : e.reason === 'closing-bell'
                ? `The closing bell rings. ${who(e.winner)} is the richest player left and wins Exchange!`
              : e.reason === 'showdown'
                ? `Two left standing, and ${who(e.winner)} is worth more. ${who(e.winner)} wins Exchange!`
                : `${who(e.winner)} wins Exchange!`,
          big: true,
        },
      ];
    case 'landing-bonus': {
      const where = sq(e.square);
      const why = e.why === 'own-lot' ? `checked on ${where} and collected ${money(e.amount)} in rent` : e.why === 'site-visit' ? `paid a site visit to ${where} and collected a ${money(e.amount)} bonus from ${co(e.ticker!)}` : `worked the trading desk at ${where} for ${money(e.amount)}`;
      return [
        { text: `${who(e.player)} ${why}.` },
        { text: `${e.why === 'own-lot' ? 'Rent' : e.why === 'site-visit' ? 'Site visit' : 'Trading desk'}: you collected ${money(e.amount)} at ${where}.`, privateTo: e.player, alert: 'gain' },
      ];
    }
    case 'short-opened':
      return [{ text: `${who(e.player)} is betting against ${co(e.ticker)}: ${e.shares} shares at ${money(e.price)}.`, big: true }];
    case 'short-closed': {
      const lines: Line[] = [
        {
          text: `${who(e.player)}'s bet against ${co(e.ticker)} ${e.settled ? 'settled' : 'closed'}: ${e.pnl >= 0 ? `up ${money(e.pnl)}` : `down ${money(-e.pnl)}`}.`,
          big: Math.abs(e.pnl) > 0,
        },
      ];
      lines.push(
        e.pnl >= 0
          ? { text: `Your bet against ${co(e.ticker)} paid ${money(e.pnl)}: in at ${money(e.entry)}, out at ${money(e.price)}.`, privateTo: e.player, alert: 'gain' }
          : { text: `Your bet against ${co(e.ticker)} cost you ${money(-e.pnl)}: in at ${money(e.entry)}, out at ${money(e.price)}.`, privateTo: e.player, alert: 'pay' },
      );
      return lines;
    }
    case 'turn':
      return [{ text: `${who(e.player)}'s turn.`, turn: true }];
    case 'turn-skipped':
      return [{ text: `The host skipped ${who(e.player)}'s stalled turn.`, big: true }];
    case 'doubles':
      return [{ text: `Doubles! ${who(e.player)} rolls again.`, big: true }];
    case 'ipo-called-off':
      return everyone(state, `Nobody sold land into ${co(e.ticker)}, so its IPO is called off. It tries again the next time someone buys a lot in its district.`);
    case 'milestone':
      return everyone(state, milestoneText(e));
    case 'ceo-rolloff': {
      const sum = (d: number[] | number) => (Array.isArray(d) ? d[0]! + d[1]! : d);
      const line = (r: Record<string, number[] | number>) => Object.entries(r).map(([pid, d]) => `${who(pid)} ${sum(d)}`).join(', ');
      const why = e.why === 'vote' ? `A dead heat for CEO of ${co(e.ticker)}, so it's down to the dice` : e.why === 'challenge' ? `A challenge for CEO of ${co(e.ticker)}, level on shares, so it's down to the dice` : `Tied for the most ${co(e.ticker)} shares, so they roll for CEO`;
      return [
        {
          text: `${why}: ${e.rounds.map(line).join(', then ')}. ${who(e.winner)} runs ${co(e.ticker)}.`,
          big: true,
        },
      ];
    }
    case 'built': {
      const what = e.level >= 5 ? 'a Tower' : e.level === 1 ? 'an office' : `${e.level} offices`;
      return [
        { text: `${who(e.player)} built ${what} on ${sq(e.lotId)} for ${co(e.ticker)}.`, big: true },
        { text: `You built ${what} on ${sq(e.lotId)} for ${money(e.cost)} and got ${e.shares} new ${co(e.ticker)} shares.`, privateTo: e.player, alert: 'info' },
      ];
    }
    case 'round':
      return [{ text: e.earnings ? `Earnings season is over. Round ${e.round} begins.` : `Round ${e.round} begins.` }];
  }
}
