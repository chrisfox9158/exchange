// The shared screen. The board on the left; on the right, a stage card that says who's up and
// what they're deciding, the outcome of the last move, the market, and what everyone owns.
// Big moments (cards, IPOs, earnings season) take over the board area for a while.

import { bankSupply } from '../../engine/buildings';
import { useEffect, useMemo, useRef, useState } from 'react';
import { getSquare } from '../../engine/board';
import { BOARD } from '../../engine/boardInstance';
import { COMPANIES } from '../../engine/companies';
import { companyLotIds, lotPrice, sharePrice, netWorth } from '../../engine/market';
import type { GameState } from '../../engine/state';
import { activeSpotlight, STALL_MS, TIMING, type HostSnapshot, type Reading, type Show } from '../host';
import { PieceBadge, pieceFor } from '../pieces';
import { Co, LotName, Rich } from '../Rich';
import { COLOR, money } from '../theme';
import { useHeld } from '@shared/useHeld';
import { endingLine } from '../Ending';
import { Board, tokenSquare } from './Board';
import { MergerSpot, SpotlightView } from './Spotlights';
import { playAt, setSoundSettings, soundSettings, unlockAudio } from '@shared/audio';
import { GameSummary } from '../Summary';
import { pendingMerger } from '../../engine/preview';

/** Re-renders every animation frame while something is moving, otherwise a few times a second. */
/** Plays each new sound the host has timed, once. Any tap on the TV also wakes the audio. */
function useSounds(show: Show) {
  const played = useRef(new Set<number>());
  const first = useRef(true);
  useEffect(() => {
    const wake = () => unlockAudio();
    window.addEventListener('pointerdown', wake);
    window.addEventListener('keydown', wake);
    return () => {
      window.removeEventListener('pointerdown', wake);
      window.removeEventListener('keydown', wake);
    };
  }, []);
  useEffect(() => {
    const now = Date.now();
    for (const s of show.sounds ?? []) {
      if (played.current.has(s.id)) continue;
      played.current.add(s.id);
      // Don't replay a backlog when the page (re)opens; anything still to come is fine.
      if (first.current && s.at < now) continue;
      if (s.at > now - 400) playAt(s.cue, s.at);
    }
    first.current = false;
  }, [show.sounds]);
}

/** The host's sound switch and volume. */
function SoundControls({ reading, onReading }: { reading: Reading; onReading?: (r: Reading) => void }) {
  const [s, setS] = useState(soundSettings());
  const update = (next: typeof s) => {
    setS(next);
    setSoundSettings(next);
    unlockAudio();
  };
  return (
    <div className="sound-controls">
      <button className="link" onClick={() => update({ ...s, on: !s.on })} aria-pressed={s.on}>
        Sound {s.on ? 'on' : 'off'}
      </button>
      {s.on && <input type="range" min={0.1} max={1} step={0.05} value={s.volume} aria-label="Volume" onChange={(e) => update({ ...s, volume: Number(e.target.value) })} />}
      {onReading && (
        <button className="link" onClick={() => onReading(reading === 'relaxed' ? 'normal' : 'relaxed')} aria-pressed={reading === 'relaxed'}>
          Reading pace: {reading === 'relaxed' ? 'relaxed' : 'normal'}
        </button>
      )}
    </div>
  );
}

function useNow(show: Show): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    let raf = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const tick = () => {
      const t = Date.now();
      setNow(t);
      const busy = t < show.paceUntil + 300 || (show.motion && t < show.motion.at + show.motion.path.length * TIMING.stepMs + 600);
      if (busy) raf = requestAnimationFrame(tick);
      else timer = setTimeout(tick, 200);
    };
    tick();
    return () => {
      cancelAnimationFrame(raf);
      if (timer) clearTimeout(timer);
    };
  }, [show]);
  return now;
}

export function TV({ snap, joinPanel, onSkip, onStallSkip, onReading }: { snap: HostSnapshot; joinPanel?: React.ReactNode; onSkip?: () => void; onStallSkip?: () => void; onReading?: (r: Reading) => void }) {
  const { state, show } = snap;
  const now = useNow(show);
  const settled = now >= show.paceUntil;
  const currentId = state.turnOrder[state.current]!;
  const spot = activeSpotlight(show, now);

  const highlight = settled && state.phase.kind === 'move' ? state.phase.options.map((o) => o.to) : [];
  const deciding = ['buy-lot', 'company-offer', 'buyout-offer', 'buyout-force', 'end-turn'].includes(state.phase.kind);
  const focus = settled && deciding ? state.players[currentId]!.position : !settled && show.motion && now >= show.motion.at ? tokenSquare(state, show, now, show.motion.player).square : null;
  // The market and the standings keep their old numbers until the move has played out.
  const shownState = useHeld(state, !settled);
  useSounds(show);
  // A decision that would force a merger: put it up for the whole room.
  const merger = useMemo(() => (settled ? pendingMerger(state) : null), [state, settled]);

  return (
    <div className="tv">
      <div className="tv-board">
        <Board state={state} show={show} now={now} highlight={highlight} focus={focus} />
        {spot ? (
          <div className="spot-layer">
            <SpotlightView spot={spot} state={state} now={now} onSkip={onSkip} />
          </div>
        ) : (
          (merger || (settled && state.phase.kind === 'game-over')) && (
            <div className="spot-layer">
              {merger ? (
                <MergerSpot state={state} m={merger} />
              ) : (
                <div className="spot summary-spot">
                  <div className="spot-kicker">The final bell</div>
                  <h2>How it went</h2>
                  <GameSummary state={state} />
                </div>
              )}
            </div>
          )
        )}
      </div>
      <aside className="tv-side">
        <Stage snap={snap} now={now} />
        {/* Nobody's done anything for three minutes: offer the host a skip (never automatic). */}
        {onStallSkip && settled && state.phase.kind !== 'game-over' && !state.players[currentId]!.cpu && now - (show.lastAction ?? now) >= STALL_MS && (
          <div className="stall">
            <span>
              Waiting on {state.players[currentId]!.name} for {Math.floor((now - show.lastAction!) / 60000)} minutes.
            </span>
            <button onClick={onStallSkip}>Skip their turn</button>
          </div>
        )}
        <Ticker state={shownState} />
        <Supply state={shownState} />
        <Players state={shownState} />
        {joinPanel}
        <SoundControls reading={show.reading ?? 'normal'} onReading={onReading} />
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
  const spot = activeSpotlight(show, now);

  const moving = show.motion && now >= show.motion.at && now < show.motion.at + show.motion.path.length * TIMING.stepMs;
  let doing: React.ReactNode;
  if (spot && spot.kind === 'ipo') doing = <>Going public: <Co t={spot.ticker} />. Read up, bidding opens soon.</>;
  else if (spot && spot.kind === 'ipo-next') doing = <>Next block of <Co t={spot.ticker} />{'\u00a0'}shares coming up.</>;
  else if (spot && spot.kind === 'earnings') doing = <>Earnings season. Check your phone.</>;
  else if (!settled && spot?.kind === 'card') doing = <>Drawing {spot.deck === 'daily' ? 'The Daily Report' : 'a Newsflash!'}…</>;
  else if (!settled && moving && show.motion) doing = <>Moving to {getSquare(BOARD, show.motion.path.at(-1)!).name}…</>;
  else if (!settled && show.motion && now >= show.motion.at) doing = <>Landed on {getSquare(BOARD, show.motion.path.at(-1)!).name}.</>;
  else if (!settled && diceForThisTurn && now < diceForThisTurn.at + TIMING.diceMs) doing = <>Rolling…</>;
  else {
    switch (ph.kind) {
      case 'roll':
        doing = current.inHolding ? <>In the holding square, paying off debts.</> : <>Up next: roll the dice.</>;
        break;
      case 'move':
        doing = <>Choosing where to go. The lit squares are the options.</>;
        break;
      case 'buy-lot':
        doing = (
          <>
            Deciding: buy <LotName id={ph.lotId} /> for {money(ph.price)}?
          </>
        );
        break;
      case 'company-offer':
        doing = (
          <>
            <Co t={ph.ticker} />
            's CEO, <b>{name(ph.ceo)}</b>, is deciding: {ph.move === 'expand' ? 'expand onto' : ph.move === 'capture' ? `capture for ${money(ph.price)}` : 'buy out'} <LotName id={ph.lotId} />?
          </>
        );
        break;
      case 'buyout-offer':
        doing = (
          <>
            <b>{name(ph.owner)}</b> is weighing {money(ph.amount)} for <LotName id={ph.lotId} />.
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
      case 'join-offer':
        doing = (
          <>
            <b>{name(ph.owner)}</b> is deciding: sell <LotName id={ph.lotId} /> into <Co t={ph.ticker} />{'\u00a0'}for {ph.shares} shares, or keep it?
          </>
        );
        break;
      case 'end-turn':
        doing = current.inHolding ? <>Sitting out in the holding square.</> : <>Trading, making deals, or ending the turn.</>;
        break;
      case 'game-over':
        // The headline below already says who won; this line says how, and when.
        doing = (
          <>
            {ph.reason === 'target' ? 'Hit the target' : ph.reason === 'closing-bell' ? 'Richest at the closing bell' : ph.reason === 'showdown' ? 'Won the final two' : 'Last one standing'} after {state.round} rounds, worth {money(netWorth(state, ph.winner))}.
          </>
        );
        break;
      default:
        doing = null;
    }
  }

  return (
    <section className="stage">
      {/* The round line runs the full width above, so it never wraps beside the dice. */}
      <div className="stage-round">
        Round {state.round}
        {(state.config.earningsEvery ?? 1) === 3 && ` · Year ${Math.ceil(state.round / 12)}, Q${Math.ceil((((state.round - 1) % 12) + 1) / 3)}`}
        {(state.config.earningsEvery ?? 1) > 1 && ` · Earnings after round ${Math.ceil(state.round / state.config.earningsEvery) * state.config.earningsEvery}`}
      </div>
      <header className="stage-head">
        <PieceBadge piece={piece} size={64} />
        <div className="stage-who">
          <TurnName text={ph.kind === 'game-over' ? 'Game over' : `${current.name}'s turn`} />
        </div>
        {diceForThisTurn && <Dice dice={diceForThisTurn.dice} rolling={now < diceForThisTurn.at + TIMING.diceMs} key={diceForThisTurn.at} />}
      </header>
      {doing && <p className="stage-doing">{doing}</p>}
      {settled && (ph.kind === 'auction' || ph.kind === 'fire-sale') && <AuctionPanel state={state} clock={clock} now={now} />}
      {settled && ph.kind === 'vote' && <VotePanel state={state} clock={clock} now={now} />}
      {settled && ph.kind === 'founders' && <FoundersPanel state={state} clock={clock} now={now} />}
      {outcome && (
        <p className="stage-outcome" key={outcome.id}>
          <Rich text={outcome.text} />
        </p>
      )}
    </section>
  );
}

/** The big turn line: long names set a little smaller so the whole line fits beside the dice. */
function TurnName({ text }: { text: string }) {
  const fit = Math.max(0.55, Math.min(1, 12 / text.length));
  return (
    <div className="stage-name" style={fit < 1 ? { fontSize: `calc(clamp(1.9rem, 2.4vw, 2.5rem) * ${fit.toFixed(2)})` } : undefined}>
      {text}
    </div>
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

export const PIPS: Record<number, [number, number][]> = {
  1: [[2, 2]],
  2: [[1, 1], [3, 3]],
  3: [[1, 1], [2, 2], [3, 3]],
  4: [[1, 1], [3, 1], [1, 3], [3, 3]],
  5: [[1, 1], [3, 1], [2, 2], [1, 3], [3, 3]],
  6: [[1, 1], [3, 1], [1, 2], [3, 2], [1, 3], [3, 3]],
};

export function Die({ n }: { n: number }) {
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
  const total = clock.total ?? (clock.kind === 'auction' ? 10 : 25) * 1000;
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
  const ipo = ph.kind === 'auction' && ph.item.kind === 'ipo' ? ph.item : null;
  const title =
    ph.kind === 'fire-sale' ? (
      <>
        Fire sale: <LotName id={ph.lots[0]!} />
      </>
    ) : ph.item.kind === 'lot' ? (
      <>
        Auction: <LotName id={ph.item.lotId} />
      </>
    ) : (
      <>
        <Co t={ph.item.ticker} />{'\u00a0'}IPO: {ph.item.shares} shares
      </>
    );
  const worth = ph.kind === 'fire-sale' ? lotPrice(state, ph.lots[0]!) : ph.item.kind === 'lot' ? lotPrice(state, ph.item.lotId) : ph.item.shares * sharePrice(state, ph.item.ticker);
  return (
    <div className="panel">
      <div className="panel-title">{title}</div>
      <div className="panel-sub">
        Worth about {money(worth)}. {ipo ? `${ipo.blocksLeft === 1 ? 'Last block' : `${ipo.blocksLeft} blocks to go`}. ` : ''}
        {ph.highBidder ? 'Outbid on your phone.' : `Opening bid ${money(ph.kind === 'auction' ? (ph.opening ?? state.config.minBidIncrement) : state.config.minBidIncrement)}. Bid on your phone.`}
      </div>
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

function FoundersPanel({ state, clock, now }: { state: GameState; clock: HostSnapshot['clock']; now: number }) {
  const ph = state.phase;
  if (ph.kind !== 'founders') return null;
  return (
    <div className="panel">
      <div className="panel-title">
        <Co t={ph.ticker} />{'\u00a0'}is going public
      </div>
      <div className="panel-sub">Landowners in its district decide on their phones: sell a lot in for {state.config.founderSharesPerLot} founder shares, or keep it.</div>
      <ul className="founder-status">
        {ph.offers.map((o) => {
          const a = ph.answers[o.lotId];
          return (
            <li key={o.lotId}>
              <PieceBadge piece={pieceFor(state, o.owner)} size={26} />
              <span><LotName id={o.lotId} /></span>
              <b className={a === undefined ? 'pending' : a ? 'up' : ''}>{a === undefined ? 'Deciding…' : a ? 'Sells in' : 'Keeps it'}</b>
            </li>
          );
        })}
      </ul>
      <Countdown clock={clock} now={now} label="Deciding" />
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
        Vote: {state.players[ph.challenger]!.name} for CEO of <Co t={ph.ticker} />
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

// --- Market and players -----------------------------------------------------------------------

function change(now: number, then: number | undefined) {
  if (!then) return { pct: 0, dir: 'flat' as const };
  const pct = ((now - then) / then) * 100;
  return { pct, dir: pct > 0.05 ? ('up' as const) : pct < -0.05 ? ('down' as const) : ('flat' as const) };
}

function Ticker({ state }: { state: GameState }) {
  const live = COMPANIES.filter((c) => state.companies[c.ticker].status === 'active');
  const waiting = COMPANIES.filter((c) => state.companies[c.ticker].status === 'dormant');
  if (live.length === 0)
    return (
      <section className="market market-empty">
        <h2 className="market-title">The Market</h2>
        <p>No companies are public yet.</p>
      </section>
    );
  return (
    <section className="market">
      <h2 className="market-title">The Market</h2>
      <table className="ticker">
        <thead>
          <tr>
            <th />
            <th className="price">Price</th>
            <th className="value">Value</th>
            <th className="chg">Past round</th>
            <th />
            <th className="note">Lots</th>
          </tr>
        </thead>
        <tbody>
          {live.map((c) => {
            const co = state.companies[c.ticker];
            const price = sharePrice(state, c.ticker);
            const { pct, dir } = change(price, co.lapPrices?.[0] ?? co.turnStartPrice);
            return (
              <tr key={c.ticker}>
                <td className="co-cell">
                  <Co t={c.ticker} on="light" />
                </td>
                <td className="price">{money(price)}</td>
                <td className="value">{money(price * co.totalShares)}</td>
                <td className={`chg ${dir}`}>{dir === 'flat' ? 'Steady' : `${dir === 'up' ? '▲' : '▼'} ${Math.abs(pct).toFixed(Math.abs(pct) >= 100 ? 0 : 1)}%`}</td>
                <td className="spark-cell">
                  <Spark values={[...co.history, price]} color={COLOR[c.ticker]} />
                </td>
                <td className="note lots">{companyLotIds(state, c.ticker).length}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {waiting.length > 0 && (
        <p className="ticker-quiet">
          Not public yet:{' '}
          {waiting.map((c, i) => (
            <span key={c.ticker}>
              {i > 0 && ' '}
              <Co t={c.ticker} on="light" />
            </span>
          ))}
        </p>
      )}
    </section>
  );
}

/** What the bank has left to build with. */
function Supply({ state }: { state: GameState }) {
  const { offices, towers } = bankSupply(state);
  return (
    <section className="bank" aria-label="Buildings left in the bank">
      <h2 className="market-title">The Bank</h2>
      <div className="supply">
        <span className={offices <= 8 ? 'supply-item low' : 'supply-item'}>
          <svg viewBox="0 0 14 18" aria-hidden="true">
            <rect x={2} y={2.5} width={10} height={13} rx={1.5} fill="var(--ink-soft)" />
          </svg>
          <b>{Math.max(0, offices)}</b> {offices === 1 ? 'Office' : 'Offices'}
        </span>
        <span className={towers <= 3 ? 'supply-item low' : 'supply-item'}>
          <svg viewBox="0 0 14 18" aria-hidden="true">
            <rect x={3} y={1} width={8} height={16} rx={1} fill="var(--gold)" />
          </svg>
          <b>{Math.max(0, towers)}</b> {towers === 1 ? 'Tower' : 'Towers'}
        </span>
      </div>
    </section>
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
    <section className="standings">
    <h2 className="side-title">{endingLine(state.config.ending)}</h2>
    <ul className="players">
      {state.turnOrder.map((id, i) => {
        const p = state.players[id]!;
        const stakes = COMPANIES.filter((c) => (state.companies[c.ticker].holdings[id] ?? 0) > 0 && state.companies[c.ticker].status === 'active');
        const lots = Object.values(state.lots).filter((l) => l.owner === id).length;
        return (
          <li key={id} className={[p.out ? 'out' : '', i === state.current ? 'now' : ''].join(' ')}>
            <PieceBadge piece={pieceFor(state, id)} size={34} />
            <span className="pname">
              {p.name}
              {p.cpu && <small className="cpu-tag">CPU</small>}
            </span>
            <span className="pwhere">{p.out ? 'Out' : p.inHolding ? 'Holding square' : getSquare(BOARD, p.position).name}</span>
            <span className="stakes">
              {lots > 0 && (
                <span className="stake stake-lots">
                  {lots} {lots === 1 ? 'lot' : 'lots'}
                </span>
              )}
              {stakes.map((c) => {
                const co = state.companies[c.ticker];
                const pct = Math.round(((co.holdings[id] ?? 0) / co.totalShares) * 100);
                return (
                  <span key={c.ticker} className="stake" style={{ borderColor: COLOR[c.ticker] }}>
                    {c.ticker} {pct}%{co.ceo === id ? ' ★' : ''}
                  </span>
                );
              })}
              {(state.shorts ?? [])
                .filter((b) => b.player === id)
                .map((b) => (
                  <span key={`short-${b.ticker}`} className="stake stake-short" style={{ borderColor: COLOR[b.ticker] }}>
                    against {b.ticker}
                  </span>
                ))}
              {lots === 0 && stakes.length === 0 && !p.out && <span className="stake stake-none">Nothing yet</span>}
            </span>
          </li>
        );
      })}
    </ul>
    </section>
  );
}
