// The post-game summary: final standings, everyone's worth round by round, and the moments
// that decided it. Shown on the TV over the board when the game ends, and (without the chart)
// on every phone.

import type { Ticker } from '../engine/companies';
import { COMPANIES } from '../engine/companies';
import { sharePrice } from '../engine/market';
import type { GameState } from '../engine/state';
import { PieceBadge, pieceFor } from './pieces';
import { Co, LotName } from './Rich';
import { money } from './theme';

interface Standing {
  player: string;
  worth: number | null;
  /** The round they went out in, if they did. */
  out: number | null;
}

/** Winner first, then everyone still in by worth, then those who went out, latest first. */
export function standings(state: GameState): Standing[] {
  if (state.phase.kind !== 'game-over') return [];
  const winner = state.phase.winner;
  const outs = state.stats?.outs ?? [];
  const last = state.stats?.worth.at(-1)?.values ?? {};
  const live = state.turnOrder.filter((id) => !state.players[id]!.out);
  const rest = live
    .filter((id) => id !== winner)
    .map((id) => ({ player: id, worth: last[id] ?? null, out: null }))
    .sort((a, b) => (b.worth ?? 0) - (a.worth ?? 0));
  const gone = state.turnOrder
    .filter((id) => state.players[id]!.out)
    .map((id) => ({ player: id, worth: null, out: outs.find((o) => o.player === id)?.round ?? null }))
    .sort((a, b) => (b.out ?? 0) - (a.out ?? 0));
  return [{ player: winner, worth: last[winner] ?? null, out: null }, ...rest, ...gone];
}

const ORDINAL = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];

export function GameSummary({ state, me, chart = true }: { state: GameState; me?: string; chart?: boolean }) {
  if (state.phase.kind !== 'game-over') return null;
  const name = (id: string) => (id === me ? 'You' : state.players[id]?.name ?? 'Someone');
  const mid = (id: string) => (id === me ? 'you' : name(id));
  // The TV's version (with the chart) sits on a dark panel; the phone's on a light card.
  const on = chart ? 'dark' : 'light';
  const st = state.stats;
  const rows = standings(state);

  // The moments worth retelling.
  const moments: { label: string; body: React.ReactNode }[] = [];
  if (st?.bigToll) {
    const t = st.bigToll;
    moments.push({
      label: 'Biggest toll',
      body: (
        <>
          {name(t.player)} paid {money(t.amount)} on {t.square.startsWith('LOT:') ? <LotName id={t.square} /> : 'an HQ'}, round {t.round}.
        </>
      ),
    });
  }
  if (st?.bigWin) {
    const w = st.bigWin;
    moments.push({
      label: 'Priciest auction',
      body: (
        <>
          {name(w.player)} paid {money(w.price)} for {w.what.startsWith('LOT:') ? <LotName id={w.what} /> : `${w.what} shares`}, round {w.round}.
        </>
      ),
    });
  }
  const ceo = Object.entries(st?.ceoRounds ?? {}).sort((a, b) => b[1] - a[1])[0];
  if (ceo) moments.push({ label: 'Longest at the top', body: <>{name(ceo[0])} ran a company for {ceo[1]} of the {state.round} rounds.</> });
  const biggest = COMPANIES.map((c) => c.ticker)
    .filter((t) => state.companies[t].status === 'active')
    .map((t) => ({ t, v: sharePrice(state, t) * state.companies[t].totalShares }))
    .sort((a, b) => b.v - a.v)[0];
  if (biggest) {
    const c = state.companies[biggest.t];
    moments.push({
      label: 'Biggest company',
      body: (
        <>
          <Co t={biggest.t} on={on} />, worth {money(biggest.v)}{c.ceo ? <>, run by {mid(c.ceo)}</> : null}.
        </>
      ),
    });
  }
  if (st?.mergers.length)
    moments.push({
      label: st.mergers.length === 1 ? 'Merger' : 'Mergers',
      body: (
        <>
          {st.mergers.map((m, i) => (
            <span key={i}>
              {i > 0 && '; '}
              <Co t={m.acquirer} on={on} /> took <Co t={m.target as Ticker} on={on} /> in round {m.round}
            </span>
          ))}
          .
        </>
      ),
    });
  const first = st?.outs[0];
  if (first) moments.push({ label: 'First out', body: <>{name(first.player)}, in round {first.round}.</> });

  return (
    <div className="summary">
      <ol className="summary-standings">
        {rows.map((r, i) => (
          <li key={r.player} className={i === 0 ? 'summary-winner' : ''}>
            <span className="summary-place">{ORDINAL[i] ?? `${i + 1}th`}</span>
            <PieceBadge piece={pieceFor(state, r.player)} size={i === 0 ? 34 : 26} />
            <span className="summary-name">{name(r.player)}</span>
            <span className="summary-worth">{r.out !== null ? `Out in round ${r.out}` : r.worth !== null ? money(r.worth) : ''}</span>
          </li>
        ))}
      </ol>
      {chart && st && st.worth.length > 2 && <WorthChart state={state} />}
      {moments.length > 0 && (
        <dl className="summary-moments">
          {moments.map((m) => (
            <div key={m.label}>
              <dt>{m.label}</dt>
              <dd>{m.body}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

/** Everyone's net worth round by round, on a log scale so the early game still shows. */
function WorthChart({ state }: { state: GameState }) {
  const rows = state.stats!.worth;
  const W = 640;
  const H = 220;
  const pad = { l: 52, r: 12, t: 10, b: 34 };
  const maxRound = Math.max(1, rows.at(-1)!.round);
  const all = rows.flatMap((r) => Object.values(r.values)).filter((v) => v > 0);
  const lo = Math.log10(Math.max(100, Math.min(...all)));
  const hi = Math.log10(Math.max(...all, 1000));
  const x = (round: number) => pad.l + (round / maxRound) * (W - pad.l - pad.r);
  const y = (v: number) => pad.t + (1 - (Math.log10(Math.max(100, v)) - lo) / Math.max(0.01, hi - lo)) * (H - pad.t - pad.b);
  // Gridlines at each power of ten in range.
  const ticks: number[] = [];
  for (let p = Math.floor(lo); p <= Math.ceil(hi); p++) for (const m of [1, 2, 5]) {
    const v = m * 10 ** p;
    if (Math.log10(v) >= lo && Math.log10(v) <= hi) ticks.push(v);
  }
  const players = state.turnOrder;
  return (
    <figure className="summary-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Net worth by round">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} className="summary-grid" />
            <text x={pad.l - 6} y={y(t) + 4} textAnchor="end" className="summary-axis">
              {money(t)}
            </text>
          </g>
        ))}
        <text x={W - pad.r} y={H - 4} textAnchor="end" className="summary-axis">
          Round {maxRound}
        </text>
        {players.map((pid) => {
          const pts = rows.filter((r) => r.values[pid] !== undefined).map((r) => `${x(r.round).toFixed(1)},${y(r.values[pid]!).toFixed(1)}`);
          if (pts.length < 2) return null;
          const piece = pieceFor(state, pid);
          return (
            <g key={pid}>
              <polyline points={pts.join(' ')} fill="none" stroke={dark(piece.color) ? 'rgba(244, 239, 226, 0.75)' : '#0d1a13'} strokeWidth={5} strokeLinejoin="round" strokeLinecap="round" />
              <polyline points={pts.join(' ')} fill="none" stroke={piece.color} strokeWidth={2.6} strokeLinejoin="round" strokeLinecap="round" />
            </g>
          );
        })}
      </svg>
      <figcaption className="summary-legend">
        {players.map((pid) => (
          <span key={pid}>
            <i style={{ background: pieceFor(state, pid).color }} />
            {state.players[pid]!.name}
          </span>
        ))}
      </figcaption>
    </figure>
  );
}

/** A color too dark to show on the dark panel without a light edge. */
function dark(hex: string): boolean {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 90;
}
