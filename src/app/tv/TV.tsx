// The shared screen. The board on the left; on the right, a stage card that says who's up and
// what they're deciding, the outcome of the last move, the ticker, and the players.

import { useEffect, useState } from 'react';
import { getSquare } from '../../engine/board';
import { BOARD } from '../../engine/boardInstance';
import { COMPANIES } from '../../engine/companies';
import { companyLotIds, lotPrice, sharePrice } from '../../engine/market';
import type { GameState } from '../../engine/state';
import { TIMING, type HostSnapshot, type Show } from '../host';
import { PieceBadge, pieceFor } from '../pieces';
import { COLOR, companyName, money } from '../theme';
import { useHeld } from '../useHeld';
import { Board, tokenSquare } from './Board';

/** Re-renders every animation frame while something is moving, otherwise a few times a second. */
function useNow(show: Show): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    let raf = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const tick = () => {
      const t = Date.now();
      setNow(t);
      const busy = t < show.paceUntil + 300 || (show.card && t < show.card.at + TIMING.cardMs + 300);
      if (busy) raf = requestAnimationFrame(tick);
      else timer = setTimeout(tick, 250);
    };
    tick();
    return () => {
      cancelAnimationFrame(raf);
      if (timer) clearTimeout(timer);
    };
  }, [show]);
  return now;
}

export function TV({ snap, joinPanel }: { snap: HostSnapshot; joinPanel?: React.ReactNode }) {
  const { state, show } = snap;
  const now = useNow(show);
  const settled = now >= show.paceUntil;
  const currentId = state.turnOrder[state.current]!;

  const highlight = settled && state.phase.kind === 'move' ? state.phase.options.map((o) => o.to) : [];
  const deciding = ['buy-lot', 'company-offer', 'buyout-offer', 'buyout-force', 'end-turn'].includes(state.phase.kind);
  const focus = settled && deciding ? state.players[currentId]!.position : !settled && show.motion && now >= show.motion.at ? tokenSquare(state, show, now, show.motion.player).square : null;
  const cardUp = show.card && now >= show.card.at && now < show.card.at + TIMING.cardMs;
  // The market and the standings keep their old numbers until the move has played out.
  const shownState = useHeld(state, !settled);

  return (
    <div className="tv">
      <div className="tv-board">
        <Board state={state} show={show} now={now} highlight={highlight} focus={focus} />
        {cardUp && show.card && <CardReveal card={show.card} state={state} key={show.card.at} />}
      </div>
      <aside className="tv-side">
        <Stage snap={snap} now={now} />
        <Ticker state={shownState} />
        <Players state={shownState} />
        {joinPanel}
      </aside>
    </div>
  );
}

// --- Stage: who's up, the dice, what they're deciding ----------------------------------------

function Stage({ snap, now }: { snap: HostSnapshot; now: number }) {
  const { state, show, clock, feed } = snap;
  const currentId = state.turnOrder[state.current]!;
  const current = state.players[currentId]!;
  const piece = pieceFor(state, currentId);
  const name = (id: string) => state.players[id]?.name ?? '';
  const settled = now >= show.paceUntil;
  const diceForThisTurn = show.dice && show.dice.player === currentId ? show.dice : null;
  const heldFeed = useHeld(feed, !settled);
  const outcome = [...heldFeed].reverse().find((l) => l.big);
  const ph = state.phase;

  const moving = show.motion && now >= show.motion.at && now < show.motion.at + show.motion.path.length * TIMING.stepMs;
  const drawing = show.card && now >= show.card.at;
  let doing: React.ReactNode;
  if (!settled && drawing && show.card) {
    doing = <>Drawing {show.card.deck === 'daily' ? 'The Daily Report' : 'a Newsflash!'}…</>;
  } else if (!settled && moving && show.motion) {
    doing = <>Moving to {getSquare(BOARD, show.motion.path.at(-1)!).name}…</>;
  } else if (!settled && diceForThisTurn && now < diceForThisTurn.at + TIMING.diceMs) {
    doing = <>Rolling…</>;
  } else {
    switch (ph.kind) {
      case 'roll':
        doing = <>Up next: roll the dice.</>;
        break;
      case 'move':
        doing = <>Choosing where to go. The lit squares are the options.</>;
        break;
      case 'buy-lot':
        doing = (
          <>
            Deciding: buy <b>{getSquare(BOARD, ph.lotId).name}</b> for {money(ph.price)}?
          </>
        );
        break;
      case 'auction':
      case 'fire-sale':
        doing = null;
        break;
      case 'company-offer':
        doing = (
          <>
            {companyName(ph.ticker)}'s CEO, <b>{name(ph.ceo)}</b>, is deciding: {ph.move === 'expand' ? 'expand onto' : ph.move === 'capture' ? `capture for ${money(ph.price)}` : 'buy out'} <b>{getSquare(BOARD, ph.lotId).name}</b>?
          </>
        );
        break;
      case 'buyout-offer':
        doing = (
          <>
            <b>{name(ph.owner)}</b> is weighing {money(ph.amount)} for {getSquare(BOARD, ph.lotId).name}.
          </>
        );
        break;
      case 'buyout-force':
        doing = (
          <>
            {name(ph.owner)} held out. <b>{name(ph.ceo)}</b> can force the sale at {money(ph.amount)} or walk away.
          </>
        );
        break;
      case 'vote':
        doing = null;
        break;
      case 'end-turn':
        doing = current.inHolding ? <>Sitting out in the holding square.</> : <>Trading, making deals, or ending the turn.</>;
        break;
      case 'game-over':
        doing = <>{name(ph.winner)} wins Exchange!</>;
        break;
    }
  }

  return (
    <section className="stage">
      <header className="stage-head">
        <PieceBadge piece={piece} size={64} />
        <div className="stage-who">
          <div className="stage-round">Round {state.round}</div>
          <div className="stage-name">{ph.kind === 'game-over' ? 'Game over' : `${current.name}'s turn`}</div>
        </div>
        {diceForThisTurn && <Dice dice={diceForThisTurn.dice} rolling={now < diceForThisTurn.at + TIMING.diceMs} key={diceForThisTurn.at} />}
      </header>
      {doing && <p className="stage-doing">{doing}</p>}
      {settled && (ph.kind === 'auction' || ph.kind === 'fire-sale') && <AuctionPanel state={state} clock={clock} now={now} />}
      {settled && ph.kind === 'vote' && <VotePanel state={state} clock={clock} now={now} />}
      {outcome && (
        <p className="stage-outcome" key={outcome.id}>
          {outcome.text}
        </p>
      )}
    </section>
  );
}

function Dice({ dice, rolling }: { dice: [number, number]; rolling: boolean }) {
  const [faces, setFaces] = useState<[number, number]>(dice);
  useEffect(() => {
    if (!rolling) {
      setFaces(dice);
      return;
    }
    const t = setInterval(() => setFaces([1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)]), 90);
    return () => clearInterval(t);
  }, [rolling, dice]);
  return (
    <div className={rolling ? 'dice rolling' : 'dice'} aria-label={rolling ? 'Rolling the dice' : `Rolled ${dice[0]} and ${dice[1]}`}>
      <Die n={faces[0]} />
      <Die n={faces[1]} />
    </div>
  );
}

const PIPS: Record<number, [number, number][]> = {
  1: [[2, 2]],
  2: [[1, 1], [3, 3]],
  3: [[1, 1], [2, 2], [3, 3]],
  4: [[1, 1], [3, 1], [1, 3], [3, 3]],
  5: [[1, 1], [3, 1], [2, 2], [1, 3], [3, 3]],
  6: [[1, 1], [3, 1], [1, 2], [3, 2], [1, 3], [3, 3]],
};

function Die({ n }: { n: number }) {
  return (
    <svg className="die" viewBox="0 0 40 40" aria-hidden="true">
      <rect x={2} y={2} width={36} height={36} rx={8} />
      {PIPS[n]!.map(([c, r], i) => (
        <circle key={i} cx={c * 9 + 2} cy={r * 9 + 2} r={3.6} />
      ))}
    </svg>
  );
}

function Countdown({ clock, now, label }: { clock: HostSnapshot['clock']; now: number; label: string }) {
  if (!clock) return null;
  const total = (clock.kind === 'auction' ? 10 : 25) * 1000;
  const left = Math.max(0, clock.deadline - now);
  return (
    <div className="countdown">
      <div className="countdown-bar" style={{ width: `${Math.min(100, (left / total) * 100)}%` }} />
      <span>{label}</span>
      <strong>{Math.ceil(left / 1000)}s</strong>
    </div>
  );
}

function AuctionPanel({ state, clock, now }: { state: GameState; clock: HostSnapshot['clock']; now: number }) {
  const ph = state.phase;
  if (ph.kind !== 'auction' && ph.kind !== 'fire-sale') return null;
  const title =
    ph.kind === 'fire-sale'
      ? `Fire sale: ${getSquare(BOARD, ph.lots[0]!).name}`
      : ph.item.kind === 'lot'
        ? `Auction: ${getSquare(BOARD, ph.item.lotId).name}`
        : `${companyName(ph.item.ticker)} IPO: ${ph.item.shares} shares`;
  const worth = ph.kind === 'fire-sale' ? lotPrice(state, ph.lots[0]!) : ph.item.kind === 'lot' ? lotPrice(state, ph.item.lotId) : ph.item.shares * sharePrice(state, ph.item.ticker);
  return (
    <div className="panel">
      <div className="panel-title">{title}</div>
      <div className="panel-sub">Worth about {money(worth)}. Bid on your phone.</div>
      <div className="bid-line">
        {ph.highBidder ? (
          <>
            <PieceBadge piece={pieceFor(state, ph.highBidder)} size={40} />
            <span className="bid-amount">{money(ph.highBid)}</span>
            <span className="bid-who">{state.players[ph.highBidder]!.name}</span>
          </>
        ) : (
          <span className="bid-who">No bids yet</span>
        )}
      </div>
      <Countdown clock={clock} now={now} label="Going once, going twice" />
    </div>
  );
}

function VotePanel({ state, clock, now }: { state: GameState; clock: HostSnapshot['clock']; now: number }) {
  const ph = state.phase;
  if (ph.kind !== 'vote') return null;
  const c = state.companies[ph.ticker];
  const held = Object.values(c.holdings).reduce((a, b) => a + b, 0);
  const needed = Math.floor(held / 2) + 1;
  let yes = c.holdings[ph.challenger] ?? 0;
  for (const [pid, v] of Object.entries(ph.votes)) if (v && pid !== ph.challenger) yes += c.holdings[pid] ?? 0;
  const pct = held ? (yes / held) * 100 : 0;
  return (
    <div className="panel">
      <div className="panel-title">
        Vote: {state.players[ph.challenger]!.name} for CEO of {companyName(ph.ticker)}
      </div>
      <div className="panel-sub">
        {yes} of {needed} shares needed so far. Shareholders vote on their phones; silence backs the CEO.
      </div>
      <div className="vote-bar">
        <div style={{ width: `${pct}%`, background: COLOR[ph.ticker] }} />
        <span className="vote-line" style={{ left: `${(needed / held) * 100}%` }} />
      </div>
      <Countdown clock={clock} now={now} label="Voting closes" />
    </div>
  );
}

// --- Card reveal over the board --------------------------------------------------------------

function CardReveal({ card, state }: { card: NonNullable<Show['card']>; state: GameState }) {
  const who = state.players[card.player]?.name ?? '';
  if (card.deck === 'daily') {
    return (
      <div className="reveal reveal-daily" role="status">
        <div className="paper-masthead">The Daily Report</div>
        <div className="paper-rule">
          <span>Round {state.round}</span>
          <span>Drawn by {who}</span>
        </div>
        <h2 className="paper-headline">{card.title}</h2>
        <p className="paper-text">{card.text}</p>
      </div>
    );
  }
  return (
    <div className="reveal reveal-news" role="status">
      <div className="news-banner">Newsflash!</div>
      <h2 className="news-headline">{card.title}</h2>
      <p className="news-text">{card.text}</p>
      <div className="news-who">Drawn by {who}</div>
    </div>
  );
}

// --- Ticker and players -----------------------------------------------------------------------

function Ticker({ state }: { state: GameState }) {
  return (
    <table className="ticker">
      <caption>The market</caption>
      <tbody>
        {COMPANIES.map((c) => {
          const co = state.companies[c.ticker];
          if (co.status !== 'active') {
            return (
              <tr key={c.ticker} className="ticker-quiet">
                <td>
                  <span className="chip" style={{ background: COLOR[c.ticker] }} />
                </td>
                <td className="sym">{c.ticker}</td>
                <td colSpan={4} className="note">
                  {co.status === 'dormant' ? 'Not public yet' : `Taken over by ${co.absorbedInto}`}
                </td>
              </tr>
            );
          }
          const price = sharePrice(state, c.ticker);
          const prev = co.history.length >= 2 ? co.history.at(-2)! : (co.history[0] ?? price);
          const change = prev ? ((price - prev) / prev) * 100 : 0;
          const dir = change > 0.05 ? 'up' : change < -0.05 ? 'down' : 'flat';
          return (
            <tr key={c.ticker}>
              <td>
                <span className="chip" style={{ background: COLOR[c.ticker] }} />
              </td>
              <td className="sym">{c.ticker}</td>
              <td className="price">{money(price)}</td>
              <td className={`chg ${dir}`}>
                {dir === 'up' ? `▲ ${change.toFixed(1)}%` : dir === 'down' ? `▼ ${Math.abs(change).toFixed(1)}%` : 'Steady'}
              </td>
              <td>
                <Spark values={[...co.history, price]} color={COLOR[c.ticker]} />
              </td>
              <td className="note">{companyLotIds(state, c.ticker).length} lots</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function Spark({ values, color }: { values: number[]; color: string }) {
  const v = values.slice(-12);
  if (v.length < 2) return <svg className="spark" viewBox="0 0 80 24" />;
  const lo = Math.min(...v);
  const hi = Math.max(...v);
  const pts = v.map((y, i) => `${(i / (v.length - 1)) * 78 + 1},${22 - ((y - lo) / (hi - lo || 1)) * 20}`).join(' ');
  return (
    <svg className="spark" viewBox="0 0 80 24" aria-hidden="true">
      <polyline points={pts} fill="none" stroke={color} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

function Players({ state }: { state: GameState }) {
  return (
    <ul className="players">
      {state.turnOrder.map((id, i) => {
        const p = state.players[id]!;
        const stakes = COMPANIES.filter((c) => (state.companies[c.ticker].holdings[id] ?? 0) > 0 && state.companies[c.ticker].status === 'active');
        return (
          <li key={id} className={[p.out ? 'out' : '', i === state.current ? 'now' : ''].join(' ')}>
            <PieceBadge piece={pieceFor(state, id)} size={34} />
            <span className="pname">{p.name}</span>
            <span className="pwhere">{p.out ? 'Out' : p.inHolding ? 'Holding square' : getSquare(BOARD, p.position).name}</span>
            <span className="stakes">
              {stakes.map((c) => {
                const co = state.companies[c.ticker];
                const pct = Math.round(((co.holdings[id] ?? 0) / co.totalShares) * 100);
                return (
                  <span key={c.ticker} className="stake" style={{ borderColor: COLOR[c.ticker] }}>
                    {c.ticker} {pct}%{co.ceo === id ? ' ★' : ''}
                  </span>
                );
              })}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
