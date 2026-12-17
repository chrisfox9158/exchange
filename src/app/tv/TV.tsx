// The shared screen: the board, the ticker, and one big line saying what just happened.

import { useEffect, useState } from 'react';
import { getSquare } from '../../engine/board';
import { BOARD } from '../../engine/boardInstance';
import { COMPANIES } from '../../engine/companies';
import { companyLotIds, sharePrice } from '../../engine/market';
import type { GameState } from '../../engine/state';
import type { HostSnapshot } from '../host';
import { COLOR, TOKEN_COLORS, TOKEN_INK, money } from '../theme';
import { Board } from './Board';

export function TV({ snap, joinPanel }: { snap: HostSnapshot; joinPanel?: React.ReactNode }) {
  const { state, feed, clock } = snap;
  const headline = [...feed].reverse().find((l) => l.big) ?? feed.at(-1);
  const recent = feed.slice(-6).filter((l) => l !== headline).slice(-4);
  const highlight = state.phase.kind === 'move' ? state.phase.options.map((o) => o.to) : [];
  const current = state.players[state.turnOrder[state.current]!]!;

  return (
    <div className="tv">
      <div className="tv-board">
        <Board state={state} highlight={highlight} />
      </div>
      <aside className="tv-side">
        <header className="tv-head">
          <div className="round">Round {state.round}</div>
          <div className="turn">
            {state.phase.kind === 'game-over' ? 'Game over' : <>{current.name}'s turn</>}
          </div>
        </header>
        <Countdown clock={clock} />
        <section className="headline" aria-live="polite">
          {headline?.text ?? 'Waiting for the first move.'}
        </section>
        {recent.length > 0 && (
          <ol className="recent">
            {recent.map((l) => (
              <li key={l.id}>{l.text}</li>
            ))}
          </ol>
        )}
        <Ticker state={state} />
        <Players state={state} />
        {joinPanel}
      </aside>
    </div>
  );
}

function Countdown({ clock }: { clock: HostSnapshot['clock'] }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!clock) return;
    const t = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(t);
  }, [clock]);
  if (!clock) return null;
  const left = Math.max(0, Math.ceil((clock.deadline - now) / 1000));
  return (
    <div className="countdown">
      <span>{clock.kind === 'auction' ? 'Bidding closes in' : 'Voting closes in'}</span>
      <strong>{left}s</strong>
    </div>
  );
}

function Ticker({ state }: { state: GameState }) {
  return (
    <table className="ticker">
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
                <td colSpan={3} className="note">
                  {co.status === 'dormant' ? 'Not public yet' : `Taken over by ${co.absorbedInto}`}
                </td>
              </tr>
            );
          }
          const price = sharePrice(state, c.ticker);
          // Change since the close before last round's: last full round plus anything since.
          const prev = co.history.length >= 2 ? co.history.at(-2)! : (co.history[0] ?? price);
          const change = prev ? ((price - prev) / prev) * 100 : 0;
          const series = [...co.history, price];
          return (
            <tr key={c.ticker}>
              <td>
                <span className="chip" style={{ background: COLOR[c.ticker] }} />
              </td>
              <td className="sym">{c.ticker}</td>
              <td className="price">{money(price)}</td>
              <td className={change > 0.05 ? 'chg up' : change < -0.05 ? 'chg down' : 'chg'}>
                {change > 0.05 ? '▲' : change < -0.05 ? '▼' : '•'} {Math.abs(change).toFixed(1)}%
              </td>
              <td>
                <Spark values={series} color={COLOR[c.ticker]} />
              </td>
              <td className="note">
                {companyLotIds(state, c.ticker).length} lots
              </td>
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
            <span className="token-dot" style={{ background: TOKEN_COLORS[i], color: TOKEN_INK[i] }}>
              {p.name.slice(0, 1).toUpperCase()}
            </span>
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
