// The TV's pop-ups: card reveals, the IPO briefing and the between-block updates, and earnings
// season. Each has a countdown and a host button (Skip, Start bidding, Continue).

import type { MergerPreview } from '../../engine/preview';
import { useEffect, useState } from 'react';
import { COMPANIES, SECTOR_NAMES } from '../../engine/companies';
import { companyLotIds, companyValue, sectorsOf, sharePrice } from '../../engine/market';
import type { GameState } from '../../engine/state';
import { TIMING, type Spotlight } from '../host';
import { Die } from './TV';
import { PieceBadge, pieceFor } from '../pieces';
import { Co, Rich } from '../Rich';
import { COLOR, money } from '../theme';

/**
 * A merger on the table: saying yes to the decision now pending would force one. Stays up on the
 * TV until it's decided, so the whole room sees what's at stake.
 */
export function MergerSpot({ state, m }: { state: GameState; m: MergerPreview }) {
  const ph = state.phase;
  const name = (id: string | null) => (id ? (state.players[id]?.name ?? 'nobody') : 'nobody');
  const decider =
    ph.kind === 'company-offer' || ph.kind === 'buyout-force' ? ph.ceo : ph.kind === 'buyout-offer' || ph.kind === 'join-offer' ? ph.owner : null;
  const verb = ph.kind === 'buyout-offer' ? 'accepts' : ph.kind === 'join-offer' ? 'sells in' : ph.kind === 'buyout-force' ? 'pays up' : 'says yes';
  return (
    <div className="spot spot-panel merger-spot" style={{ borderTopColor: COLOR[m.acquirer] }}>
      <div className="spot-kicker">Merger on the table</div>
      <h2>
        <Co t={m.acquirer} on="light" /> would absorb{' '}
        {m.targets.map((t, i) => (
          <span key={t}>
            {i > 0 && (i === m.targets.length - 1 ? ' and ' : ', ')}
            <Co t={t} on="light" />
          </span>
        ))}
      </h2>
      <p className="muted">
        If {name(decider)} {verb}, the land joins up and <Co t={m.acquirer} on="light" /> becomes a conglomerate worth about {money(m.value)}, {money(m.price)} a share. Shareholders of the absorbed company get{' '}
        <Co t={m.acquirer} on="light" /> shares worth their stake.
      </p>
      <div className="merger-grid">
        <section>
          <h3>Who'd own it</h3>
          <ul className="merger-holders">
            {m.holders.map((h) => (
              <li key={h.player}>
                <PieceBadge piece={pieceFor(state, h.player)} size={30} />
                <span className="merger-who">
                  {name(h.player)}
                  {h.player === m.ceo && <span className="ceo-star"> ★</span>}
                </span>
                <span className="merger-bar">
                  <span style={{ width: `${Math.round(h.pct * 100)}%`, background: COLOR[m.acquirer] }} />
                </span>
                <span className="merger-pct">
                  {Math.round(h.pct * 100)}%{h.before !== h.shares && <small> (was {h.before})</small>}
                </span>
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h3>Who'd run it</h3>
          <p className="merger-ceo">
            {m.ceo === m.ceoBefore ? (
              <>{name(m.ceo)} stays CEO.</>
            ) : (
              <>
                {name(m.ceo)} takes over from {name(m.ceoBefore)}.
              </>
            )}
          </p>
          {m.majority ? (
            <p className="merger-alert">{name(m.majority)} would hold more than half: enough to vote themselves CEO on their turn.</p>
          ) : m.largest ? (
            <p className="merger-alert">{name(m.largest)} would be the biggest holder, a vote away from running it.</p>
          ) : (
            <p className="muted">Nobody else would come close to control.</p>
          )}
          {m.targets.map((t) => (
            <p key={t} className="muted">
              <Co t={t} on="light" />'s CEO, {name(m.targetCeos[t] ?? null)}, loses that seat.
            </p>
          ))}
        </section>
      </div>
    </div>
  );
}

/**
 * A roll-off for CEO, played out slowly: each round the dice tumble, then land one player at a
 * time; whoever's out of it fades; the last one standing takes the company.
 */
function RollOff({ spot, state, now }: { spot: Extract<Spotlight, { kind: 'rolloff' }>; state: GameState; now: number }) {
  const t = now - spot.at;
  const round = Math.min(spot.rounds.length - 1, Math.floor(t / TIMING.rolloffRoundMs));
  const within = t - round * TIMING.rolloffRoundMs;
  const rolls = spot.rounds[round]!;
  const players = Object.keys(spot.rounds[0]!);
  const inRound = Object.keys(rolls);
  const order = players.filter((p) => inRound.includes(p));
  // Each player's dice land in turn, a beat apart; then the round's result shows.
  const landAt = (i: number) => 900 + i * 650;
  const landed = (i: number) => within >= landAt(i) || t >= spot.rounds.length * TIMING.rolloffRoundMs;
  const allLanded = order.every((_, i) => landed(i));
  const sum = (d: [number, number]) => d[0] + d[1];
  const high = Math.max(...order.map((p) => sum(rolls[p]!)));
  const done = t >= spot.rounds.length * TIMING.rolloffRoundMs;
  const name = (id: string) => state.players[id]?.name ?? 'Someone';
  return (
    <div className="rolloff">
      <div className="spot-kicker">{spot.why === 'vote' ? 'A dead-even vote' : spot.why === 'challenge' ? 'A challenge, level on shares' : 'Tied for the most shares'}</div>
      <h2>
        Rolling for CEO of <Co t={spot.ticker} on="light" />
      </h2>
      {spot.rounds.length > 1 && !done && <p className="muted">{round === 0 ? 'Highest total wins.' : `Tied again. Roll ${round + 1}.`}</p>}
      {spot.rounds.length === 1 && !done && <p className="muted">Highest total wins.</p>}
      <div className="rolloff-players">
        {players.map((pid) => {
          const i = order.indexOf(pid);
          const out = i < 0 || (allLanded && sum(rolls[pid]!) < high);
          const won = done && pid === spot.winner;
          const d = i >= 0 ? rolls[pid]! : [...spot.rounds].reverse().find((r) => pid in r)![pid]!;
          const settled = i < 0 || landed(i);
          return (
            <div key={pid} className={`rolloff-player${out && !won ? ' out' : ''}${won ? ' won' : ''}`}>
              <PieceBadge piece={pieceFor(state, pid)} size={56} />
              <div className="rolloff-name">{name(pid)}</div>
              <div className="rolloff-dice">{settled ? <><Die n={d[0]} /><Die n={d[1]} /></> : <Tumble seed={pid.length + round} />}</div>
              <div className="rolloff-sum">{settled ? sum(d) : '…'}</div>
            </div>
          );
        })}
      </div>
      {done && (
        <p className="rolloff-result">
          {name(spot.winner)} runs <Co t={spot.ticker} on="light" />.
        </p>
      )}
    </div>
  );
}

/** Dice still in the air. */
function Tumble({ seed }: { seed: number }) {
  const [faces, setFaces] = useState<[number, number]>([1 + (seed % 6), 1 + ((seed * 7) % 6)]);
  useEffect(() => {
    const id = setInterval(() => setFaces([1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)]), 85);
    return () => clearInterval(id);
  }, []);
  return (
    <span className="tumbling">
      <Die n={faces[0]} />
      <Die n={faces[1]} />
    </span>
  );
}

export function SpotlightView({ spot, state, now, onSkip }: { spot: Spotlight; state: GameState; now: number; onSkip?: () => void }) {
  // Space or Enter on the host's keyboard does the same as the button.
  useEffect(() => {
    if (!onSkip) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        onSkip();
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onSkip, spot.at]);

  const left = Math.max(0, spot.until - now);
  const total = spot.until - spot.at;
  const footer = (label: string, note: string) => (
    <footer className="spot-foot">
      <div className="spot-timer">
        <div className="spot-timer-bar" style={{ width: `${Math.min(100, (left / total) * 100)}%` }} />
      </div>
      <span className="spot-note">
        {note} {Math.ceil(left / 1000)}s
      </span>
      {onSkip && (
        <button className="spot-button" onClick={onSkip}>
          {label}
        </button>
      )}
    </footer>
  );

  switch (spot.kind) {
    case 'card':
      return (
        <div className={`spot spot-card spot-${spot.deck}`} key={spot.at}>
          {spot.deck === 'daily' ? <DailyCard spot={spot} state={state} /> : <NewsCard spot={spot} state={state} />}
          {footer('Skip', 'Closes in')}
        </div>
      );
    case 'ipo':
      return (
        <div className="spot spot-panel" key={spot.at} style={{ borderTopColor: COLOR[spot.ticker] }}>
          <IpoBrief spot={spot} state={state} />
          {footer('Start bidding', 'Bidding opens in')}
        </div>
      );
    case 'ipo-next':
      return (
        <div className="spot spot-panel spot-small" key={spot.at} style={{ borderTopColor: COLOR[spot.ticker] }}>
          <IpoNext spot={spot} state={state} />
          {footer('Next block', 'Bidding opens in')}
        </div>
      );
    case 'rolloff':
      return (
        <div className="spot spot-panel rolloff-spot" key={spot.at} style={{ borderTopColor: COLOR[spot.ticker] }}>
          <RollOff spot={spot} state={state} now={now} />
        </div>
      );
    case 'earnings':
      return (
        <div className="spot spot-panel spot-wide" key={spot.at}>
          <Earnings spot={spot} state={state} />
          {footer('Continue', 'Next round in')}
        </div>
      );
  }
}

// --- Cards -----------------------------------------------------------------------

function DailyCard({ spot, state }: { spot: Extract<Spotlight, { kind: 'card' }>; state: GameState }) {
  return (
    <div className="reveal-daily">
      <div className="paper-masthead">The Daily Report</div>
      <div className="paper-rule">
        <span>Round {state.round}</span>
        <span>Drawn by {state.players[spot.player]?.name}</span>
      </div>
      <h2 className="paper-headline">{spot.title}</h2>
      <p className="paper-text">
        <Rich text={spot.text} on="light" />
      </p>
    </div>
  );
}

function NewsCard({ spot, state }: { spot: Extract<Spotlight, { kind: 'card' }>; state: GameState }) {
  return (
    <div className="reveal-news">
      <div className="news-banner">Newsflash!</div>
      <h2 className="news-headline">{spot.title}</h2>
      <p className="news-text">
        <Rich text={spot.text} />
      </p>
      <div className="news-who">Drawn by {state.players[spot.player]?.name}</div>
    </div>
  );
}

// --- IPO -----------------------------------------------------------------------------

function ShareSplit({ parts }: { parts: { label: string; n: number; color: string }[] }) {
  const total = parts.reduce((a, p) => a + p.n, 0) || 1;
  return (
    <div className="split">
      <div className="split-bar">
        {parts
          .filter((p) => p.n > 0)
          .map((p) => (
            <div key={p.label} style={{ flex: p.n, background: p.color }} title={`${p.label}: ${p.n}`} />
          ))}
      </div>
      <ul className="split-legend">
        {parts
          .filter((p) => p.n > 0)
          .map((p) => (
            <li key={p.label}>
              <span className="swatch" style={{ background: p.color }} />
              <b>{p.n}</b> {p.label} <span className="muted">({Math.round((p.n / total) * 100)}%)</span>
            </li>
          ))}
      </ul>
    </div>
  );
}

function IpoBrief({ spot, state }: { spot: Extract<Spotlight, { kind: 'ipo' }>; state: GameState }) {
  const c = state.companies[spot.ticker];
  const color = COLOR[spot.ticker];
  const founders = Object.entries(spot.founders).filter(([, n]) => n > 0);
  const founderTotal = founders.reduce((a, [, n]) => a + n, 0);
  const sectors = sectorsOf(state, spot.ticker).map((s) => SECTOR_NAMES[s]).join(' and ');
  const auction = spot.blocks * spot.blockSize;
  return (
    <div className="ipo">
      <header className="ipo-head" style={{ borderColor: color }}>
        <div className="spot-kicker">Going public</div>
        <h2>
          <Co t={spot.ticker} on="light" />
        </h2>
        <p className="muted">
          {sectors}. Worth {money(companyValue(state, spot.ticker))} with {companyLotIds(state, spot.ticker).length} lots of land.
        </p>
      </header>
      <div className="ipo-grid">
        <section>
          <h3>{money(spot.price)} a share</h3>
          <p>
            {c.totalShares} shares in all. Here's who gets them:
          </p>
          <ShareSplit
            parts={[
              { label: 'public float (never trades or votes)', n: c.float, color: '#5d7d6a' },
              { label: 'to founders, for their land', n: founderTotal, color: '#c9a646' },
              { label: `up for auction now (${spot.blocks} × ${spot.blockSize})`, n: auction, color },
              { label: 'kept by the bank, sold on the Exchange', n: spot.pool, color: '#8fa99a' },
            ]}
          />
          {founders.length > 0 && (
            <ul className="founders">
              {founders.map(([pid, n]) => (
                <li key={pid}>
                  <PieceBadge piece={pieceFor(state, pid)} size={26} /> {state.players[pid]?.name} gets {n} shares
                </li>
              ))}
            </ul>
          )}
        </section>
        <section>
          <h3>How the auction works</h3>
          <ol className="steps">
            <li>
              {spot.blocks} blocks of {spot.blockSize} shares, one at a time. A block is {Math.round((spot.blockSize / c.totalShares) * 100)}% of the company, worth about {money(spot.blockSize * spot.price)}.
            </li>
            <li>The first bid must be at least {money(spot.opening)}. Bid on your phone.</li>
            <li>Each block has 10 seconds, and every new bid restarts the clock.</li>
            <li>When the auction ends, the biggest shareholder becomes CEO.</li>
          </ol>
          <h3>Why own shares</h3>
          <ul className="why">
            <li>Every toll paid on <Co t={spot.ticker} on="light" />{'\u00a0'}land is split among its shareholders.</li>
            <li>Earnings are paid out every earnings season, every {state.config.earningsEvery ?? 1} rounds.</li>
            <li>Insiders pay less on its land: 75% off with 20% of the shares, 50% off as CEO, 90% off as both. The breaks shrink once three players are left.</li>
          </ul>
        </section>
      </div>
    </div>
  );
}

function IpoNext({ spot, state }: { spot: Extract<Spotlight, { kind: 'ipo-next' }>; state: GameState }) {
  const sold = spot.winner ? (
    <>
      <PieceBadge piece={pieceFor(state, spot.winner)} size={44} />
      <span>
        {state.players[spot.winner]?.name} paid {money(spot.paid)} for {spot.blockSize} <Co t={spot.ticker} on="light" />{'\u00a0'}shares.
      </span>
    </>
  ) : (
    <span>Nobody bid on that block. Those shares go to the bank, for sale on the Exchange.</span>
  );
  return (
    <div className="ipo-next">
      <div className="spot-kicker">
        <Co t={spot.ticker} on="light" />{'\u00a0'}IPO
      </div>
      <p className="ipo-sold">{sold}</p>
      <p className="ipo-left">
        {spot.blocksLeft === 1 ? 'Last block' : `${spot.blocksLeft} blocks left`}: {spot.blockSize} shares, worth about {money(spot.blockSize * sharePrice(state, spot.ticker))}. First bid at least {money(spot.opening)}.
      </p>
      <p className="muted">{spot.blocksLeft === 1 ? 'After this block, the biggest shareholder becomes CEO.' : 'Bid on your phone when the clock starts.'}</p>
    </div>
  );
}

// --- Earnings season ------------------------------------------------------------------------

function Earnings({ spot, state }: { spot: Extract<Spotlight, { kind: 'earnings' }>; state: GameState }) {
  const r = spot.recap;
  const name = (id: string) => state.players[id]?.name ?? '';
  const paidOut = r.earnings.filter((e) => e.total > 0);
  return (
    <div className="earnings">
      <header>
        <div className="spot-kicker">{r.fromRound && r.fromRound < r.round ? `Rounds ${r.fromRound}–${r.round} are in the books` : `Round ${r.round} is in the books`}</div>
        <h2>Earnings season{r.fromRound && r.fromRound < r.round ? `: quarter ${Math.round(r.round / (r.round - r.fromRound + 1))}` : ''}</h2>
        <p className="muted">Every public company pays its shareholders, and the market settles. Check your phone for your own summary.</p>
      </header>
      <div className="earn-grid">
        <section>
          <h3>Payouts</h3>
          {paidOut.length === 0 ? (
            <p className="muted">No company owns land yet, so nobody earns this quarter.</p>
          ) : (
            <ul className="payouts">
              {paidOut.map((e) => (
                <li key={e.ticker}>
                  <div className="payout-head">
                    <Co t={e.ticker} on="light" /> <b>{money(e.total)}</b>
                  </div>
                  <div className="payout-who">
                    {Object.entries(e.paid)
                      .filter(([, v]) => v > 0)
                      .map(([pid, v]) => (
                        <span key={pid}>
                          <PieceBadge piece={pieceFor(state, pid)} size={20} /> {name(pid)} +{money(v)}
                        </span>
                      ))}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section>
          <h3>The market this quarter</h3>
          {r.prices.length === 0 ? (
            <p className="muted">No company is public yet.</p>
          ) : (
            <table className="moves">
              <tbody>
                {r.prices.map((p) => {
                  const pct = p.before ? ((p.after - p.before) / p.before) * 100 : 0;
                  return (
                    <tr key={p.ticker}>
                      <td>
                        <Co t={p.ticker} on="light" />
                      </td>
                      <td>{money(p.before)}</td>
                      <td>→</td>
                      <td>
                        <b>{money(p.after)}</b>
                      </td>
                      <td className={pct > 0.05 ? 'up' : pct < -0.05 ? 'down' : ''}>{pct > 0.05 ? `▲ ${pct.toFixed(1)}%` : pct < -0.05 ? `▼ ${Math.abs(pct).toFixed(1)}%` : 'Steady'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          <h3>Tolls this quarter</h3>
          {state.turnOrder.every((id) => !r.players[id]?.tollsIn && !r.players[id]?.tollsOut) && <p className="muted">Nobody paid a toll.</p>}
          <ul className="toll-sum">
            {state.turnOrder.map((id) => {
              const pr = r.players[id];
              if (!pr || state.players[id]?.out || (!pr.tollsIn && !pr.tollsOut)) return null;
              return (
                <li key={id}>
                  <PieceBadge piece={pieceFor(state, id)} size={22} /> {name(id)}
                  <span className="up">+{money(pr.tollsIn)}</span>
                  <span className="down">−{money(pr.tollsOut)}</span>
                </li>
              );
            })}
          </ul>
        </section>
        <section>
          <h3>What happened</h3>
          <ul className="headlines">
            {r.headlines.slice(-6).map((h, i) => (
              <li key={i}>
                <Rich text={h} on="light" />
              </li>
            ))}
            {r.headlines.length === 0 && <li className="muted">A quiet round.</li>}
          </ul>
        </section>
      </div>
    </div>
  );
}

export const companiesInPlay = (state: GameState) => COMPANIES.filter((c) => state.companies[c.ticker].status === 'active');
