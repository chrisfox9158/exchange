// Phone pieces beyond the turn itself: pop-up alerts (tolls paid and earned), the market
// explorer, what to show while the TV has a big moment up, and route arrows for move choices.

import { useEffect, useRef, useState } from 'react';
import { getSquare, lotsInDistrict, type LotSquare } from '../../engine/board';
import { BOARD } from '../../engine/boardInstance';
import { COMPANIES, SECTOR_NAMES, type Ticker } from '../../engine/companies';
import { companyLotIds, companyStage, ipoTriggerFor, sectorsOf, sharePrice } from '../../engine/market';
import type { GameState } from '../../engine/state';
import type { FeedLine } from '../narrate';
import { activeSpotlight, TIMING, type HostSnapshot, type Spotlight } from '../host';
import { PieceBadge, pieceFor } from '../pieces';
import { Co, Rich } from '../Rich';
import { COLOR, money } from '../theme';

// --- Route arrows --------------------------------------------------------------------

const ARROW = { N: '↑', S: '↓', E: '→', W: '←' } as const;

/** "↑ ←" for a path that heads up, then turns left. Tells apart two squares with similar names. */
export function route(from: string, path: string[]): string {
  const dirs: string[] = [];
  let prev = getSquare(BOARD, from);
  for (const id of path) {
    const s = getSquare(BOARD, id);
    const d = s.y < prev.y ? 'N' : s.y > prev.y ? 'S' : s.x > prev.x ? 'E' : 'W';
    if (dirs.at(-1) !== d) dirs.push(d);
    prev = s;
  }
  return dirs.map((d) => ARROW[d as keyof typeof ARROW]).join(' ');
}

// --- Alerts ------------------------------------------------------------------------------

const seenKey = (me: string, game = '') => `exchange.seen.${game}.${me}`;
const goneKey = (me: string, game = '') => `exchange.gone.${game}.${me}`;
/** How long good news stays up before fading, at normal reading pace. */
const TOAST_MS = 20000;

/**
 * Pops up private news as it happens: a toll you owe (tap to acknowledge), money you just made
 * off someone else (worth a gloat), and heads-ups. Held back while the TV is still animating.
 */
export function Alerts({ feed, me, paused, stretch = 1, game = '' }: { feed: FeedLine[]; me: string; paused: boolean; stretch?: number; game?: string }) {
  const lastId = feed.at(-1)?.id ?? 0;
  // Everything before `floor` is old news; above it, each pop-up goes only when it's dismissed
  // (or fades), one at a time, so OK on one never takes another with it.
  const [floor] = useState<number>(() => {
    // Nothing seen yet (a phone just joined, or a test-mode tab opened for the first time):
    // show what happened since this turn began, not the whole backlog.
    const turnStart = [...feed].reverse().find((l) => l.turn)?.id ?? lastId;
    try {
      const v = Number(localStorage.getItem(seenKey(me, game)));
      return Number.isFinite(v) && v > 0 ? v : turnStart;
    } catch {
      return turnStart;
    }
  });
  const [gone, setGone] = useState<Set<number>>(() => {
    try {
      return new Set<number>(JSON.parse(localStorage.getItem(goneKey(me, game)) ?? '[]'));
    } catch {
      return new Set<number>();
    }
  });
  const mark = (id: number) => {
    setGone((prev) => {
      const next = new Set(prev);
      next.add(id);
      try {
        localStorage.setItem(goneKey(me, game), JSON.stringify([...next].slice(-60)));
        // Everything up to the oldest pop-up still waiting is settled for good.
        const open = feed.filter((l) => l.privateTo === me && l.alert && l.id > floor && !next.has(l.id));
        localStorage.setItem(seenKey(me, game), String(open.length ? open[0]!.id - 1 : lastId));
      } catch {
        /* fine */
      }
      return next;
    });
  };

  const fresh = feed.filter((l) => l.privateTo === me && l.alert && l.id > floor && !gone.has(l.id));
  // While the TV plays out a move, pop-ups already on screen stay put (someone else acting never
  // takes yours away); only new ones wait, so they don't give away what's about to happen.
  const shown = useRef<number>(0);
  if (!paused && fresh.length) shown.current = Math.max(shown.current, fresh.at(-1)!.id);
  const visible = paused ? fresh.filter((l) => l.id <= shown.current) : fresh;
  const pay = visible.find((l) => l.alert === 'pay');
  const toasts = visible.filter((l) => l.alert !== 'pay').slice(-3);

  // Good news fades on its own, but only after it's had a good while on screen.
  const since = useRef(new Map<number, number>());
  for (const l of toasts) if (!since.current.has(l.id)) since.current.set(l.id, Date.now());
  useEffect(() => {
    if (toasts.length === 0 || pay) return;
    const oldest = toasts[0]!;
    const left = Math.max(0, since.current.get(oldest.id)! + TOAST_MS * stretch - Date.now());
    const t = setTimeout(() => mark(oldest.id), left);
    return () => clearTimeout(t);
  });

  if (pay) {
    return (
      <div className="alert-modal" role="alertdialog" aria-labelledby={`alert-${pay.id}`}>
        <div className="alert-card alert-pay">
          <div className="alert-kicker">You pay</div>
          <p id={`alert-${pay.id}`}>
            <Rich text={pay.text} on="light" />
          </p>
          <button className="primary huge" onClick={() => mark(pay.id)}>
            OK
          </button>
        </div>
      </div>
    );
  }
  if (toasts.length === 0) return null;
  return (
    <div className="toasts">
      {toasts.map((l) => (
        <div key={l.id} className={`toast toast-${l.alert}`} role="status">
          <div className="toast-body">
            {l.alert === 'gain' && <span className="toast-kicker">Cha-ching</span>}
            <Rich text={l.text} on="light" />
          </div>
          <button className="toast-ok" onClick={() => mark(l.id)}>
            OK
          </button>
        </div>
      ))}
    </div>
  );
}

// --- What the phone shows while the TV has the floor ---------------------------------------

export function PaceCard({ snap, me, now }: { snap: HostSnapshot; me: string; now: number }) {
  const { state, show } = snap;
  const spot = activeSpotlight(show, now);
  if (spot && spot.kind !== 'card') return <SpotOnPhone spot={spot} state={state} me={me} now={now} />;
  const mine = (id: string | undefined) => id === me;
  const who = (id: string) => (mine(id) ? 'You' : state.players[id]!.name);
  if (spot?.kind === 'card')
    return (
      <section className={`pace-card pace-${spot.deck}`}>
        <span className="pace-deck">{spot.deck === 'daily' ? 'The Daily Report' : 'Newsflash!'}</span>
        <span className="pace-title">{spot.title}</span>
        <span className="pace-who">
          {mine(spot.player) ? 'You drew it.' : `${state.players[spot.player]!.name} drew it.`} The details are on the TV.
        </span>
      </section>
    );
  let text = 'Watch the TV…';
  if (show.motion && now >= show.motion.at) {
    const where = getSquare(BOARD, show.motion.path.at(-1)!).name;
    const arrived = now >= show.motion.at + show.motion.path.length * TIMING.stepMs;
    text = arrived ? `${who(show.motion.player)} landed on ${where}.` : `${mine(show.motion.player) ? 'You’re' : `${state.players[show.motion.player]!.name} is`} moving to ${where}…`;
  }
  else if (show.dice && now >= show.dice.at) {
    const rolled = now >= show.dice.at + TIMING.diceMs;
    text = rolled ? `${who(show.dice.player)} rolled ${show.dice.dice[0]} and ${show.dice.dice[1]}.` : mine(show.dice.player) ? 'Rolling the dice…' : `${state.players[show.dice.player]!.name} is rolling…`;
  }
  return <p className="wait pace">{text}</p>;
}

function SpotOnPhone({ spot, state, me, now }: { spot: Exclude<Spotlight, { kind: 'card' }>; state: GameState; me: string; now: number }) {
  const secs = Math.ceil(Math.max(0, spot.until - now) / 1000);
  const cash = state.players[me]!.cash;
  if (spot.kind === 'ipo') {
    const c = state.companies[spot.ticker];
    const mine = spot.founders[me] ?? 0;
    return (
      <section className="card phone-spot">
        <div className="spot-kicker-dark">Going public</div>
        <h3>
          <Co t={spot.ticker} on="light" />{'\u00a0'}is going public
        </h3>
        <p>
          {money(spot.price)} a share, {c.totalShares} shares in all.{mine > 0 && <> You get {mine} founder shares for your land.</>}
        </p>
        <ol className="steps steps-light">
          <li>
            {spot.blocks} blocks of {spot.blockSize} shares go up for auction, one at a time. A block is worth about {money(spot.blockSize * spot.price)}.
          </li>
          <li>The first bid must be at least {money(spot.opening)}. You have {money(cash)}.</li>
          <li>Shareholders split every toll paid on its land and get earnings every earnings season. The biggest holder is CEO.</li>
        </ol>
        <p className="muted">Bidding opens in {secs}s.</p>
      </section>
    );
  }
  if (spot.kind === 'ipo-next') {
    return (
      <section className="card phone-spot">
        <div className="spot-kicker-dark">
          <Co t={spot.ticker} on="light" />{'\u00a0'}IPO
        </div>
        <p className="lead">
          {spot.winner ? `${spot.winner === me ? 'You' : state.players[spot.winner]!.name} won ${spot.blockSize} shares for ${money(spot.paid)}.` : 'Nobody bid on that block.'}
        </p>
        <p>
          {spot.blocksLeft === 1 ? 'Last block' : `${spot.blocksLeft} blocks left`}: {spot.blockSize} shares, first bid at least {money(spot.opening)}. Bidding opens in {secs}s.
        </p>
      </section>
    );
  }
  if (spot.kind === 'rolloff') {
    const name = (id: string) => (id === me ? 'You' : state.players[id]!.name);
    const players = Object.keys(spot.rounds[0] ?? {});
    return (
      <section className="card phone-spot">
        <div className="spot-kicker-dark">
          CEO of <Co t={spot.ticker} on="light" />
        </div>
        <h3>{players.includes(me) ? "You're rolling for CEO" : 'A roll-off for CEO'}</h3>
        <p>
          {players.map(name).join(' and ')} {spot.why === 'vote' ? 'came out dead even' : spot.why === 'challenge' ? 'are level on shares' : 'are tied'}. Watch the TV.
        </p>
      </section>
    );
  }
  return <Portfolio spot={spot} state={state} me={me} secs={secs} />;
}

/** Earnings season, personally: what you made, what moved, and what's coming. */
function Portfolio({ spot, state, me, secs }: { spot: Extract<Spotlight, { kind: 'earnings' }>; state: GameState; me: string; secs: number }) {
  const r = spot.recap;
  const mine = r.players[me];
  const holdings = COMPANIES.filter((c) => (state.companies[c.ticker].holdings[me] ?? 0) > 0 && state.companies[c.ticker].status === 'active');
  const delta = mine?.worthAfter !== undefined && mine.worthBefore !== undefined ? mine.worthAfter - mine.worthBefore : null;
  const news = r.headlines.filter((h) => holdings.some((c) => h.includes(`⟦${c.ticker}⟧`)) || h.includes(state.players[me]!.name)).slice(-4);
  return (
    <section className="card phone-spot portfolio">
      <div className="spot-kicker-dark">{r.fromRound && r.fromRound < r.round ? `Rounds ${r.fromRound}–${r.round}` : `Round ${r.round}`} wrap-up</div>
      <h3>Your earnings season</h3>
      {delta !== null && (
        <p className={`worth ${delta >= 0 ? 'up' : 'down'}`}>
          You're worth {money(mine!.worthAfter!)}, {delta >= 0 ? 'up' : 'down'} {money(Math.abs(delta))} since the last report.
        </p>
      )}
      <dl className="tally">
        <div>
          <dt>Earnings</dt>
          <dd className={mine?.earnings ? 'up' : 'zero'}>+{money(mine?.earnings ?? 0)}</dd>
        </div>
        <div>
          <dt>Tolls you collected</dt>
          <dd className={mine?.tollsIn ? 'up' : 'zero'}>+{money(mine?.tollsIn ?? 0)}</dd>
        </div>
        <div>
          <dt>Tolls you paid</dt>
          <dd className={mine?.tollsOut ? 'down' : 'zero'}>−{money(mine?.tollsOut ?? 0)}</dd>
        </div>
        <div>
          <dt>From the Exchange</dt>
          <dd className={mine?.exchange ? 'up' : 'zero'}>+{money(mine?.exchange ?? 0)}</dd>
        </div>
      </dl>
      {holdings.length > 0 ? (
        <>
          <h4>Your stocks</h4>
          <ul className="my-stocks">
            {holdings.map((c) => {
              const p = r.prices.find((x) => x.ticker === c.ticker);
              const pct = p && p.before ? ((p.after - p.before) / p.before) * 100 : 0;
              const n = state.companies[c.ticker].holdings[me]!;
              const next = nextEarnings(state, c.ticker, me);
              return (
                <li key={c.ticker} style={{ borderLeftColor: COLOR[c.ticker] }}>
                  <div>
                    <Co t={c.ticker} on="light" />{'\u00a0'}{n} shares, {money(n * sharePrice(state, c.ticker))}
                    <span className={pct > 0.05 ? 'up' : pct < -0.05 ? 'down' : 'muted'}> {pct > 0.05 ? `▲ ${pct.toFixed(1)}%` : pct < -0.05 ? `▼ ${Math.abs(pct).toFixed(1)}%` : 'steady'}</span>
                  </div>
                  <small>Next earnings, if nothing changes: about {money(next)}.</small>
                </li>
              );
            })}
          </ul>
        </>
      ) : (
        <p className="muted">You don't own any stock yet. Shares pay out every earnings season; land near an HQ to help a company go public.</p>
      )}
      {news.length > 0 && (
        <>
          <h4>News that touched you</h4>
          <ul className="news-list">
            {news.map((h, i) => (
              <li key={i}>
                <Rich text={h} on="light" />
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="muted">Next round in {secs}s.</p>
    </section>
  );
}

function nextEarnings(state: GameState, t: Ticker, me: string): number {
  const c = state.companies[t];
  const per = state.config.earningsPerLot[companyStage(state, t)];
  const total = per * companyLotIds(state, t).length * Math.max(1, state.config.earningsEvery ?? 1);
  return c.totalShares ? (total * (c.holdings[me] ?? 0)) / c.totalShares : 0;
}

// --- Market explorer -----------------------------------------------------------------------

/** Marks the CEO of a company, here and on the TV. */
function CeoStar() {
  return (
    <span className="ceo-star" title="CEO" aria-label="CEO">
      ★
    </span>
  );
}

export function MarketView({ state, me }: { state: GameState; me: string }) {
  const [open, setOpen] = useState<Ticker | null>(null);
  const name = (id: string) => (id === me ? 'You' : state.players[id]!.name);
  return (
    <div className="market-view">
      <section className="card">
        <h3>Companies</h3>
        <ul className="co-list">
          {COMPANIES.map(({ ticker: t }) => {
            const c = state.companies[t];
            const lots = companyLotIds(state, t).length;
            const isOpen = open === t;
            return (
              <li key={t} className={`co-row ${c.status}`} style={{ borderLeftColor: COLOR[t] }}>
                <button className="co-row-head" onClick={() => setOpen(isOpen ? null : t)} aria-expanded={isOpen}>
                  <Co t={t} on="light" full />
                  {c.status === 'active' ? (
                    // The whole company's worth in black, one share's price in green.
                    <span className="co-row-price">
                      <span className="co-row-value">{money(sharePrice(state, t) * c.totalShares)}</span>
                      <span className="co-row-share">{money(sharePrice(state, t))} a share</span>
                    </span>
                  ) : (
                    <span className="co-row-price">{c.status === 'absorbed' ? `Now part of ${c.absorbedInto}` : 'Not public'}</span>
                  )}
                </button>
                {isOpen && (
                  <div className="co-detail">
                    <p className="muted">
                      {sectorsOf(state, t).map((s) => SECTOR_NAMES[s]).join(', ')}
                      {c.status === 'active' && <>. {lots} lots, {companyStage(state, t)}.</>}
                    </p>
                    {c.status === 'dormant' && <DormantProgress state={state} t={t} />}
                    {c.status === 'active' && (
                      <>
                        <p>CEO: {c.ceo ? name(c.ceo) : 'nobody'}. {c.pool > 0 ? `${c.pool} shares for sale on the Exchange.` : 'No shares left at the bank.'}</p>
                        <ul className="holders">
                          {Object.entries(c.holdings)
                            .filter(([, n]) => n > 0)
                            .sort((a, b) => b[1] - a[1])
                            .map(([pid, n]) => (
                              <li key={pid}>
                                <PieceBadge piece={pieceFor(state, pid)} size={22} /> {name(pid)}: {n} shares ({Math.round((n / c.totalShares) * 100)}%)
                                {c.ceo === pid && <CeoStar />}
                              </li>
                            ))}
                          <li className="muted">Public float: {c.float} shares ({Math.round((c.float / c.totalShares) * 100)}%)</li>
                        </ul>
                      </>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>
      <section className="card">
        <h3>Who owns what</h3>
        <p className="muted who-legend">
          <CeoStar /> runs the company as CEO.
        </p>
        <ul className="who-owns">
          {state.turnOrder.map((pid) => {
            const lots = Object.entries(state.lots).filter(([, l]) => l.owner === pid);
            const stakes = COMPANIES.filter((c) => (state.companies[c.ticker].holdings[pid] ?? 0) > 0 && state.companies[c.ticker].status === 'active');
            return (
              <li key={pid} className="who-card">
                <div className="who-head">
                  <PieceBadge piece={pieceFor(state, pid)} size={28} /> <b>{name(pid)}</b>
                  {state.players[pid]!.out && <span className="muted"> (out)</span>}
                </div>
                {stakes.length === 0 && lots.length === 0 && <div className="muted">Nothing yet.</div>}
                {stakes.length > 0 && (
                  <div className="who-stakes">
                    {stakes.map((c) => (
                      <span key={c.ticker} className="who-stake" style={{ borderLeftColor: COLOR[c.ticker] }}>
                        <Co t={c.ticker} on="light" />
                        <span className="who-n">
                          {state.companies[c.ticker].holdings[pid]} {state.companies[c.ticker].holdings[pid] === 1 ? 'share' : 'shares'}
                        </span>
                        {state.companies[c.ticker].ceo === pid && <CeoStar />}
                      </span>
                    ))}
                  </div>
                )}
                {(state.shorts ?? []).some((b) => b.player === pid) && (
                  <div className="who-stakes">
                    {(state.shorts ?? [])
                      .filter((b) => b.player === pid)
                      .map((b) => (
                        <span key={b.ticker} className="who-stake who-short" style={{ borderLeftColor: COLOR[b.ticker] }}>
                          <span className="who-n">Against</span>
                          <Co t={b.ticker} on="light" />
                          <span className="who-n">{b.shares}</span>
                        </span>
                      ))}
                  </div>
                )}
                {lots.length > 0 && (
                  <div className="who-lots">
                    {lots.map(([id]) => (
                      <span key={id} className="who-lot" style={{ borderLeftColor: COLOR[(getSquare(BOARD, id) as LotSquare).district] }}>
                        {getSquare(BOARD, id).name}
                      </span>
                    ))}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        <p className="muted">Cash is private. Everything else is public.</p>
      </section>
      <ExchangeActivity state={state} me={me} />
    </div>
  );
}

/**
 * This quarter's buying and selling with the bank, round by round, in order: who bought or
 * sold how many of what, for how much. Private deals between players aren't shown.
 */
function ExchangeActivity({ state, me }: { state: GameState; me: string }) {
  const every = Math.max(1, state.config.earningsEvery ?? 3);
  const first = Math.floor((state.round - 1) / every) * every + 1;
  const last = first + every - 1;
  const trades = (state.trades ?? []).filter((t) => t.round >= first);
  const name = (id: string) => (id === me ? 'You' : state.players[id]!.name);
  // In the order they happened. Back-to-back trades by the same player, in the same company and
  // direction, share a line; anything in between splits them.
  const rounds = [];
  for (let r = first; r <= state.round; r++) {
    const list: { player: string; ticker: Ticker; side: 'buy' | 'sell'; count: number; total: number }[] = [];
    for (const t of trades.filter((x) => x.round === r)) {
      const prev = list[list.length - 1];
      if (prev && prev.player === t.player && prev.ticker === t.ticker && prev.side === t.side) {
        prev.count += t.count;
        prev.total += t.total;
      } else list.push({ player: t.player, ticker: t.ticker, side: t.side, count: t.count, total: t.total });
    }
    const bought = list.filter((l) => l.side === 'buy').reduce((s, l) => s + l.total, 0);
    const sold = list.filter((l) => l.side === 'sell').reduce((s, l) => s + l.total, 0);
    rounds.push({ r, list, bought, sold });
  }
  return (
    <section className="card exchange-activity">
      <h3>Exchange activity</h3>
      <p className="muted">
        This quarter{every === 3 ? ` (year ${Math.ceil(state.round / 12)}, Q${Math.ceil((((state.round - 1) % 12) + 1) / 3)})` : ''}: rounds {first}–{last}. Shares bought and sold with the bank; private deals aren't shown.
      </p>
      {rounds.map(({ r, list, bought, sold }) => (
        <div key={r} className="activity-round">
          <div className="activity-head">
            <b>Round {r}</b>
            <span className="muted">
              {list.length === 0 ? (r === state.round ? 'Nothing yet' : 'No trades') : [bought > 0 && `${money(bought)} bought`, sold > 0 && `${money(sold)} sold`].filter(Boolean).join(', ')}
            </span>
          </div>
          {list.length > 0 && (
            <ul className="activity-list">
              {list.map((l, i) => (
                <li key={i} style={{ borderLeftColor: COLOR[l.ticker] }}>
                  <PieceBadge piece={pieceFor(state, l.player)} size={20} />
                  <span className="activity-what">
                    {name(l.player)} {l.side === 'buy' ? 'bought' : 'sold'} {l.count} <Co t={l.ticker} on="light" />
                  </span>
                  <span className={`activity-total ${l.side}`}>{money(l.total)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      ))}
    </section>
  );
}

function DormantProgress({ state, t }: { state: GameState; t: Ticker }) {
  const district = lotsInDistrict(BOARD, t);
  const owned = district.filter((l: LotSquare) => state.lots[l.id]!.owner || state.lots[l.id]!.company).length;
  const need = ipoTriggerFor(state, t);
  return (
    <p>
      Goes public once {need} of its {district.length} district lots are owned. {owned} so far.
    </p>
  );
}
