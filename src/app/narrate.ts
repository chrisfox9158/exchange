// Turns engine events into the plain sentences the TV reads out, one line per thing that happened.

import { getSquare } from '../engine/board';
import { BOARD } from '../engine/boardInstance';
import { COMPANIES, type Ticker } from '../engine/companies';
import type { GameEvent, GameState } from '../engine/state';

export interface FeedLine {
  id: number;
  text: string;
  /** Only this player's phone sees the line (Insider Tip). */
  privateTo?: string;
  /** Lines worth the TV's big headline spot. */
  big?: boolean;
}

const coName = (t: Ticker) => COMPANIES.find((c) => c.ticker === t)!.name;
const money = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;
const sq = (id: string) => getSquare(BOARD, id).name;

export function narrate(state: GameState, e: GameEvent): Omit<FeedLine, 'id'> | null {
  const who = (id: string) => state.players[id]?.name ?? 'Someone';
  switch (e.kind) {
    case 'rolled':
      return { text: `${who(e.player)} rolled ${e.dice[0]} and ${e.dice[1]}.` };
    case 'moved':
      return { text: `${who(e.player)} moved to ${sq(e.to)}.` };
    case 'income':
      return { text: `${who(e.player)} passed the Exchange and collected ${money(e.amount)}.` };
    case 'bought-lot':
      return { text: `${who(e.player)} bought ${sq(e.lotId)} for ${money(e.price)}.`, big: true };
    case 'toll':
      return { text: `${who(e.player)} paid ${who(e.owner)} a ${money(e.amount)} toll on ${sq(e.lotId)}.`, big: true };
    case 'company-toll':
      return { text: `${who(e.player)} paid ${coName(e.ticker)} ${money(e.amount)}. It goes out to the shareholders.`, big: true };
    case 'immune':
      return { text: `${who(e.player)} owns 20% of ${coName(e.ticker)}, so they walk through free.` };
    case 'auction-opened':
      return e.item.kind === 'lot'
        ? { text: `Auction: ${sq(e.item.lotId)}. Bid on your phone.`, big: true }
        : { text: `${coName(e.item.ticker)} IPO auction: ${e.item.shares} shares. Bid on your phone.`, big: true };
    case 'bid':
      return { text: `${who(e.player)} bids ${money(e.amount)}.` };
    case 'auction-won':
      return {
        text: e.item.kind === 'lot' ? `${who(e.player)} won ${sq(e.item.lotId)} for ${money(e.price)}.` : `${who(e.player)} won ${e.item.shares} ${coName(e.item.ticker)} shares for ${money(e.price)}.`,
        big: true,
      };
    case 'auction-unsold':
      return { text: e.item.kind === 'lot' ? `Nobody bid. ${sq(e.item.lotId)} stays open.` : `Nobody bid. Those shares go to the bank.` };
    case 'ipo':
      return { text: `${coName(e.ticker)} just went public at ${money(e.price)} a share! Founders get shares for their land.`, big: true };
    case 'ceo':
      return { text: `${who(e.player)} is now CEO of ${coName(e.ticker)}.`, big: e.reason === 'vote' };
    case 'shares-bought':
      return { text: `${who(e.player)} bought ${e.count} ${e.ticker} at ${money(e.price)}${e.discount ? ' (HQ discount)' : ''}.` };
    case 'shares-sold':
      return { text: `${who(e.player)} sold ${e.count} ${e.ticker} at ${money(e.price)}.` };
    case 'vote-called':
      return { text: `Vote at ${coName(e.ticker)}: should ${who(e.challenger)} replace the CEO? Shareholders, vote on your phones.`, big: true };
    case 'vote-result':
      return { text: e.won ? `${who(e.challenger)} won the vote, ${e.support} shares to ${e.needed - 1}.` : `The vote failed. ${who(e.challenger)} had ${e.support} shares and needed ${e.needed}.`, big: true };
    case 'squeeze-out':
      return { text: `${who(e.player)} bought out every other shareholder of ${coName(e.ticker)}. It's all theirs.`, big: true };
    case 'earnings': {
      return e.total > 0 ? { text: `${coName(e.ticker)} paid ${money(e.total)} in earnings.` } : null;
    }
    case 'company-offer': {
      const what = e.move === 'expand' ? `expand onto ${sq(e.lotId)}` : e.move === 'capture' ? `capture ${sq(e.lotId)} for ${money(e.price)}` : `buy out ${sq(e.lotId)}`;
      return { text: `${who(e.lander)} landed on ${coName(e.ticker)}'s frontier. CEO ${who(e.ceo)}: ${what}?`, big: true };
    }
    case 'company-declined':
      return { text: `${who(e.ceo)} said not yet.` };
    case 'acquired':
      return { text: `${coName(e.ticker)} took ${sq(e.lotId)}.`, big: true };
    case 'lot-absorbed':
      return { text: `${sq(e.lotId)} joined ${coName(e.ticker)}. ${who(e.player)} gets ${e.shares} shares for it.` };
    case 'rights-offered':
      return { text: `${who(e.player)} can buy ${e.shares} new ${e.ticker} shares to keep their stake.` };
    case 'rights-taken':
      return { text: `${who(e.player)} kept their stake in ${coName(e.ticker)}.` };
    case 'buyout-offered':
      return { text: `${who(e.owner)}, you're offered ${money(e.amount)} for ${sq(e.lotId)}.`, big: true };
    case 'buyout-rejected':
      return { text: `${who(e.owner)} turned it down.` };
    case 'takeover':
      return { text: `${coName(e.acquirer)} has taken over ${coName(e.target)}! Shareholders are paid in ${e.acquirer} shares.`, big: true };
    case 'sent-to-holding':
      return { text: `${who(e.player)} is ${money(e.owed)} short and goes to the holding square.`, big: true };
    case 'card':
      return { text: `${e.deck === 'daily' ? 'The Daily Report:' : 'Newsflash!'} ${e.title}. ${e.text}`, big: true };
    case 'insider-tip':
      return { text: `Insider tip, just for you: the next Newsflash! is “${e.title}.” ${e.text}`, privateTo: e.player };
    case 'price-move':
      return { text: `${coName(e.ticker)} ${e.percent > 0 ? 'rises' : 'falls'} ${Math.abs(e.percent)}% to ${money(e.price)}.` };
    case 'cash-change':
      return { text: `${who(e.player)} ${e.amount >= 0 ? 'collects' : 'pays'} ${money(Math.abs(e.amount))}.` };
    case 'margin-call':
      return { text: `Margin call: the bank sold ${e.shares} of ${who(e.player)}'s ${e.ticker} for ${money(e.raised)}.`, big: true };
    case 'released':
      return { text: `${who(e.player)} is paid up and out of the holding square.` };
    case 'fire-sale':
      return { text: `Fire sale! ${who(e.player)}'s ${sq(e.lotId)} goes to the highest bidder.`, big: true };
    case 'bankrupt':
      return { text: `${who(e.player)} is out of the game.`, big: true };
    case 'deal-proposed':
      return { text: `${who(e.deal.from)} offered ${who(e.deal.to)} a deal.` };
    case 'deal-done':
      return { text: `Deal done between ${who(e.deal.from)} and ${who(e.deal.to)}.`, big: true };
    case 'deal-declined':
      return null;
    case 'game-over':
      return { text: `${who(e.winner)} wins Exchange!`, big: true };
    case 'turn':
      return { text: `${who(e.player)}'s turn.` };
    case 'round':
      return { text: `Earnings season. Round ${e.round} begins.`, big: true };
  }
}
