// A player's phone: their cash up top, then only the choices that matter right now.

import { useEffect, useState } from 'react';
import { EXCHANGE_ID, getSquare, isOnExchange, type LotSquare } from '../../engine/board';
import { BOARD } from '../../engine/boardInstance';
import { COMPANIES, type Ticker } from '../../engine/companies';
import { companyInfo, companyToll, exchangeIncomeFor, lotPrice, netWorth, sharePrice, orderTotal } from '../../engine/market';
import { bankSupply, buildCost, cantBuild, inTerritory, levelOf, setOf } from '../../engine/buildings';
import { minBid } from '../../engine/game';
import type { Action, Deal, DealSide, GameState } from '../../engine/state';
import { stretchFor, type HostSnapshot } from '../host';
import { Alerts, MarketView, PaceCard, route } from './Extras';
import { listOf, sideText } from '../narrate';
import { sideValue } from '../../engine/deals';
import { Co, LotName, Rich, lotRef } from '../Rich';
import { pendingMerger, previewMerger, type MergerPreview } from '../../engine/preview';
import { GameSummary } from '../Summary';
import { totalDebt } from '../../engine/debts';
import { tollFor } from '../tolls';
import { PieceBadge, pieceFor } from '../pieces';
import { useHeld } from '@shared/useHeld';
import { co, COLOR, money } from '../theme';

export type Send = (action: Action) => Promise<string | null>;

export function Phone({ snap, me, send }: { snap: HostSnapshot; me: string; send: Send }) {
  const { state } = snap;
  const player = state.players[me];
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<'play' | 'market'>('play');
  const now = useClock(snap.show.paceUntil);
  const paced = now < snap.show.paceUntil;
  const held = useHeld(snap, paced);

  useEffect(() => {
    if (!error) return;
    const t = setTimeout(() => setError(null), 4000);
    return () => clearTimeout(t);
  }, [error]);

  if (!player) return <div className="phone"><p className="wait">You're not in this game.</p></div>;

  const act = async (a: Action) => {
    setBusy(true);
    const err = await send(a);
    setBusy(false);
    setError(err);
  };

  const shown = held.state.players[me] ?? player;

  return (
    <div className="phone">
      <header className="me">
        <PieceBadge piece={pieceFor(state, me)} size={52} />
        <div>
          <div className="me-name">
            {player.name} <span className="me-piece">the {pieceFor(state, me).name}</span>
          </div>
          <div className="me-where">{shown.out ? 'Out of the game' : shown.inHolding ? `In Holding: you owe ${money(totalDebt(shown))}` : getSquare(BOARD, shown.position).name}</div>
          {!shown.out && (
            <div className="me-worth">
              Worth {money(netWorth(held.state, me))}
              {held.state.config.ending?.mode === 'target' && <> of {money(held.state.config.ending.target)} to win</>}
            </div>
          )}
        </div>
        {/* In Holding, your money is what you have minus what you owe: below zero, or you'd be out of Holding. */}
        <div className={shown.inHolding ? 'cash cash-owed' : 'cash'}>{money(shown.cash - (shown.inHolding ? totalDebt(shown) : 0))}</div>
      </header>

      <nav className="phone-tabs-top" aria-label="Views">
        <button className={tab === 'play' ? 'on' : ''} onClick={() => setTab('play')}>
          Play
        </button>
        <button className={tab === 'market' ? 'on' : ''} onClick={() => setTab('market')}>
          Market and players
        </button>
      </nav>

      {error && <div className="error" role="alert">{error}</div>}
      <Alerts feed={snap.feed} me={me} paused={paced} stretch={stretchFor(snap.show.reading)} game={state.gameId} />

      {tab === 'market' ? (
        <MarketView state={held.state} me={me} />
      ) : paced ? (
        <PaceCard snap={snap} me={me} now={now} />
      ) : (
        <Settled signature={phaseSignature(state)} busy={busy}>
          <Now state={state} me={me} act={act} clock={snap.clock} />
        </Settled>
      )}

      {/* Always mounted, so a deal you're writing survives other players' moves and a trip to
          the Market tab; only the cards that would give away a move still playing out on the
          TV wait for it. */}
      <fieldset className="extras" disabled={busy} hidden={tab !== 'play'}>
        {!paced && <Rights state={state} me={me} act={act} />}
        <DealsInbox state={state} me={me} act={act} />
        {!paced && <Trade state={state} me={me} act={act} />}
        {!paced && <BuildCard state={state} me={me} act={act} />}
        {!paced && <TurnTools state={state} me={me} act={act} />}
        <DealMaker state={state} me={me} act={act} />
        {!paced && <Holdings state={state} me={me} />}
      </fieldset>

    </div>
  );
}

type Act = (a: Action) => void;
interface P {
  state: GameState;
  me: string;
  act: Act;
}

function Now({ state, me, act, clock }: P & { clock: HostSnapshot['clock'] }) {
  const ph = state.phase;
  const current = state.turnOrder[state.current]!;
  const mine = current === me;
  const p = state.players[me]!;
  const name = (id: string) => state.players[id]!.name;
  const seconds = useSeconds(clock?.deadline ?? null);

  switch (ph.kind) {
    case 'roll':
      return mine ? (
        <Card title="Your turn">
          <button className="primary huge" onClick={() => act({ type: 'roll', player: me })}>
            Roll the dice
          </button>
        </Card>
      ) : (
        <Waiting text={`${name(current)} is rolling.`} />
      );

    case 'move':
      return mine ? (
        <Card title={`You rolled ${ph.dice[0]} and ${ph.dice[1]}. Where to?`}>
          <div className="choices">
            {ph.options.map((o) => (
              <button key={o.to} className="choice" onClick={() => act({ type: 'move', player: me, to: o.to })}>
                <span className="choice-top">
                  <span>{getSquare(BOARD, o.to).name}</span>
                  <span className="route" aria-label="route">
                    {route(p.position, o.path)}
                  </span>
                </span>
                <small>{describeSquare(state, o.to, me, o.path)}</small>
              </button>
            ))}
          </div>
        </Card>
      ) : (
        <Waiting text={`${name(current)} is choosing a direction.`} />
      );

    case 'buy-lot':
      return mine ? (
        <Card title={`Buy ${lotRef(ph.lotId)}?`}>
          <p>Price {money(ph.price)}. If you pass, it goes to auction and anyone can bid, you included.</p>
          <div className="row">
            <button className="primary" onClick={() => act({ type: 'buyLot', player: me })}>
              Buy for {money(ph.price)}
            </button>
            <button onClick={() => act({ type: 'declineLot', player: me })}>Pass</button>
          </div>
        </Card>
      ) : (
        <Waiting text={`${name(current)} is deciding whether to buy ${lotRef(ph.lotId)}.`} />
      );

    case 'auction':
    case 'fire-sale': {
      const label =
        ph.kind === 'fire-sale'
          ? `Fire sale: ${lotRef(ph.lots[0]!)}`
          : ph.item.kind === 'lot'
            ? `Auction: ${lotRef(ph.item.lotId)}`
            : `${co(ph.item.ticker)} IPO: ${ph.item.shares} shares`;
      const worth =
        ph.kind === 'fire-sale' ? `List price ${money(lotPrice(state, ph.lots[0]!))}` : ph.item.kind === 'lot' ? `List price ${money(lotPrice(state, ph.item.lotId))}` : `Market value ${money(ph.item.shares * sharePrice(state, ph.item.ticker))}`;
      const min = minBid(state);
      const ipoItem = ph.kind === 'auction' && ph.item.kind === 'ipo' ? ph.item : null;
      const cantBid = p.inHolding || (ph.kind === 'fire-sale' && ph.player === me);
      return (
        <Card title={label}>
          <p>
            {worth}. {ph.highBidder ? <>High bid {money(ph.highBid)} from {name(ph.highBidder)}.</> : 'No bids yet.'}
            {seconds !== null && <> Closes in {seconds}s.</>}
          </p>
          {ipoItem && (
            <p className="muted">
              {ipoItem.shares} shares is {Math.round((ipoItem.shares / state.companies[ipoItem.ticker].totalShares) * 100)}% of <Co t={ipoItem.ticker} on="light" />. Shareholders split its tolls and earnings; the biggest holder becomes CEO.
              {ipoItem.blocksLeft > 1 ? ` ${ipoItem.blocksLeft - 1} more block after this.` : ' This is the last block.'}
            </p>
          )}
          {cantBid ? (
            <p className="muted">You can't bid on this one.</p>
          ) : ph.highBidder === me ? (
            <p className="lead">You're the high bidder.</p>
          ) : (
            <div className="row wrap">
              {[0, 40, 90].map((extra) => {
                const amount = min + extra;
                return (
                  <button key={extra} className={extra === 0 ? 'primary' : ''} disabled={amount > p.cash} onClick={() => act({ type: 'bid', player: me, amount })}>
                    Bid {money(amount)}
                  </button>
                );
              })}
            </div>
          )}
        </Card>
      );
    }

    case 'company-offer': {
      const lot = lotRef(ph.lotId);
      if (ph.ceo !== me) return <Waiting text={`${name(ph.ceo)}, CEO of ${co(ph.ticker)}, is deciding about ${lot}.`} />;
      if (ph.move === 'buyout') return <BuyoutOffer state={state} me={me} act={act} lotId={ph.lotId} ticker={ph.ticker} />;
      const what = ph.move === 'expand' ? `Expand onto ${lot}?` : `Capture ${lot}?`;
      const share = state.config.ceoFundingShare ?? 1;
      const yours = Math.round(ph.price * share);
      const funding = share < 1 ? ` You pay ${money(yours)}; the company sells new shares at the bank for the rest. You get new shares for what you put in.` : ' You get new shares worth what you pay.';
      const why =
        ph.move === 'expand'
          ? `${name(ph.lander)} landed on your frontier. It costs ${money(ph.price)}.${funding}`
          : `${name(ph.lander)} landed on a rival lot touching your territory. Capturing costs ${money(ph.price)} (3× list), paid to the rival's shareholders.${funding} If you pass, ${name(ph.lander)} pays the rival's toll.`;
      const merger = pendingMerger(state);
      return (
        <Card title={what}>
          <p>{why}</p>
          {merger && <MergerWarning state={state} me={me} m={merger} />}
          <div className="row">
            <SureButton merger={merger} disabled={p.cash < yours} onClick={() => act({ type: 'companyDecision', player: me, accept: true })}>
              {ph.move === 'expand' ? 'Expand' : 'Capture'}: you pay {money(yours)}
            </SureButton>
            <button onClick={() => act({ type: 'companyDecision', player: me, accept: false })}>Not yet</button>
          </div>
        </Card>
      );
    }

    case 'founders': {
      const mine = ph.offers.filter((o) => o.owner === me && ph.answers[o.lotId] === undefined);
      const c = state.companies[ph.ticker];
      const base = c.baseValue ?? state.config.baseValuation[companyInfo(ph.ticker).tier];
      const per = state.config.founderSharesPerLot;
      if (mine.length === 0) {
        const waiting = [...new Set(ph.offers.filter((o) => ph.answers[o.lotId] === undefined).map((o) => name(o.owner)))];
        return <Waiting text={`${listOf(waiting)} ${waiting.length === 1 ? 'is' : 'are'} deciding whether to sell land into ${co(ph.ticker)} before it goes public.`} />;
      }
      return (
        <section className="card">
          <h3>
            <Co t={ph.ticker} on="light" />{'\u00a0'}is going public
          </h3>
          <p>
            You own land in its district. Sell a lot in and you get {per} founder shares ({Math.round((per / state.config.ipoShares) * 100)}% of the company) and the lot becomes company land. Keep it and it stays yours: you collect its toll, and you can sell it in later.
            {seconds !== null && <> Decide in {seconds}s, or you keep it.</>}
          </p>
          {mine.map((o) => {
            const list = lotPrice(state, o.lotId);
            const worth = ((base + list) / state.config.ipoShares) * per;
            return (
              <div key={o.lotId} className="founder-lot">
                <div>
                  <LotName id={o.lotId} />
                  <small>
                    {' '}
                    List {money(list)}. {per} shares would be worth about {money(worth)} at launch.
                  </small>
                </div>
                <div className="row">
                  <button className="primary" onClick={() => act({ type: 'founderChoice', player: me, lotId: o.lotId, join: true })}>
                    Sell in for {per} shares
                  </button>
                  <button onClick={() => act({ type: 'founderChoice', player: me, lotId: o.lotId, join: false })}>Keep it</button>
                </div>
              </div>
            );
          })}
        </section>
      );
    }

    case 'join-offer': {
      const lot = lotRef(ph.lotId);
      if (ph.owner !== me) return <Waiting text={`${name(ph.owner)} is deciding whether to sell ${lot} into ${co(ph.ticker)}.`} />;
      const per = sharePrice(state, ph.ticker);
      const merger = pendingMerger(state);
      return (
        <section className="card">
          <h3>Sell <LotName id={ph.lotId} /> into <Co t={ph.ticker} on="light" />?</h3>
          <p>
            It sits on the company's frontier. Sell it in for {ph.shares} new shares (about {money(ph.shares * per)}), and it becomes company land.
            {ph.lander !== me ? ` Keep it and ${name(ph.lander)} pays you the toll.` : ' Or keep it for now.'}
          </p>
          {merger && <MergerWarning state={state} me={me} m={merger} />}
          <div className="row">
            <SureButton merger={merger} onClick={() => act({ type: 'respondJoin', player: me, join: true })}>
              Sell in for {ph.shares} shares
            </SureButton>
            <button onClick={() => act({ type: 'respondJoin', player: me, join: false })}>Keep it</button>
          </div>
        </section>
      );
    }

    case 'buyout-offer':
      return ph.owner === me ? (
        <Card title={`${co(ph.ticker)} wants ${lotRef(ph.lotId)}`}>
          <p className="deal-label">Offer from {name(ph.ceo)}, CEO</p>
          <DealView state={state} get={ph.offer ?? { cash: ph.amount, shares: {}, lots: [] }} give={{ cash: 0, shares: {}, lots: [ph.lotId] }} />
          <p className="muted">Say no and they can still force a sale at 3× list ({money(lotPrice(state, ph.lotId) * state.config.buyoutMultiple)}), or walk away.</p>
          {pendingMerger(state) && <MergerWarning state={state} me={me} m={pendingMerger(state)!} />}
          <div className="row">
            <SureButton merger={pendingMerger(state)} onClick={() => act({ type: 'respondBuyout', player: me, accept: true })}>
              Accept
            </SureButton>
            <button onClick={() => act({ type: 'respondBuyout', player: me, accept: false })}>Hold out</button>
          </div>
        </Card>
      ) : (
        <Waiting text={`${name(ph.owner)} is weighing ${co(ph.ticker)}'s offer.`} />
      );

    case 'buyout-force':
      return ph.ceo === me ? (
        <ForceBuyout state={state} me={me} act={act} amount={ph.amount} owner={name(ph.owner)} lander={name(ph.lander)} lotId={ph.lotId} />
      ) : (
        <Waiting text={`${name(ph.ceo)} is deciding whether to force the sale.`} />
      );

    case 'vote': {
      const company = state.companies[ph.ticker];
      const mineShares = company.holdings[me] ?? 0;
      const voted = me in ph.votes;
      if (mineShares === 0 || ph.challenger === me) {
        return <Waiting text={`Shareholders of ${co(ph.ticker)} are voting on ${name(ph.challenger)}${seconds !== null ? `. ${seconds}s left` : ''}.`} />;
      }
      return (
        <Card title={`Vote: ${name(ph.challenger)} for CEO of ${co(ph.ticker)}?`}>
          <p>
            Your {mineShares} shares are {mineShares} votes. The current CEO is {company.ceo ? name(company.ceo) : 'nobody'}. Not voting backs the CEO.
            {seconds !== null && <> {seconds}s left.</>}
          </p>
          {voted ? (
            <p className="lead">You voted {ph.votes[me] ? `for ${name(ph.challenger)}` : 'for the CEO'}.</p>
          ) : (
            <div className="row">
              <button className="primary" onClick={() => act({ type: 'castVote', player: me, forChallenger: true })}>
                Back {name(ph.challenger)}
              </button>
              <button onClick={() => act({ type: 'castVote', player: me, forChallenger: false })}>Back the CEO</button>
            </div>
          )}
        </Card>
      );
    }

    case 'end-turn':
      return mine ? (
        <Card title={p.inHolding ? 'You sit this turn out' : 'Anything else?'}>
          {p.inHolding ? (
            <p>
              You owe {money(totalDebt(p))}. Anything you earn goes straight to it. Each turn the bank sells your shares to cover it, biggest holding first; with none left, your lots go to a fire sale. Pay it all off and you're free. If even that can't cover it, you're out.
            </p>
          ) : (
            <p className="muted">{isOnExchange(BOARD, p.position) ? 'You’re on the Exchange: trade shares or propose a deal below.' : state.hqOffer ? 'You’re on your company’s HQ: buy shares at a discount below.' : 'Nothing else to do here.'}</p>
          )}
          <button className="primary huge" onClick={() => act({ type: 'endTurn', player: me })}>
            End turn
          </button>
        </Card>
      ) : (
        <Waiting text={`${name(current)} is finishing their turn.`} />
      );

    case 'game-over':
      return (
        <Card title={ph.winner === me ? 'You won Exchange!' : `${name(ph.winner)} wins.`}>
          <p>Good game. Here's how it went.</p>
          <GameSummary state={state} me={me} chart={false} />
        </Card>
      );
  }
}

function BuyoutOffer({ state, me, act, lotId, ticker }: P & { lotId: string; ticker: Ticker }) {
  const list = lotPrice(state, lotId);
  // Any mix of cash, shares and your own lots: it starts as 1.5× list in cash.
  const [offer, setOffer] = useState<DealSide>({ cash: Math.round(list * 1.5), shares: {}, lots: [] });
  const owner = state.players[state.lots[lotId]!.owner!]!;
  const worth = sideValue(state, offer);
  // If the owner says yes, does the lot set off a merger? Try it on a copy.
  const merger = worth > 0 ? previewMerger(state, [{ type: 'companyDecision', player: me, accept: true, package: offer }, { type: 'respondBuyout', player: state.lots[lotId]!.owner!, accept: true }]) : null;
  return (
    <Card title={`Buy out ${lotRef(lotId)}?`}>
      <p>
        {owner.name} owns this lot in <Co t={ticker} on="light" />'s path. Make an offer in cash, shares, your own lots, or a mix. If they say no, you can pay 3× list ({money(list * state.config.buyoutMultiple)}) or walk away.
      </p>
      <SideEditor state={state} owner={me} side={offer} onChange={setOffer} title="Your offer" exclude={lotId} />
      {merger && <MergerWarning state={state} me={me} m={merger} note="if they accept" />}
      <div className="row">
        <SureButton merger={merger} disabled={worth <= 0} onClick={() => act({ type: 'companyDecision', player: me, accept: true, package: offer })}>
          Offer {money(worth)} worth
        </SureButton>
        <button onClick={() => act({ type: 'companyDecision', player: me, accept: false })}>Not yet</button>
      </div>
    </Card>
  );
}

/** The CEO pays the forced price in cash, or in any mix of cash, shares and lots worth as much. */
function ForceBuyout({ state, me, act, amount, owner, lander, lotId }: P & { amount: number; owner: string; lander: string; lotId: string }) {
  const p = state.players[me]!;
  const [mix, setMix] = useState<DealSide | null>(null);
  const worth = mix ? sideValue(state, mix) : 0;
  const merger = pendingMerger(state);
  return (
    <Card title={`${owner} held out`}>
      <p>
        Pay {money(amount)} (3× list) and the lot is yours, no refusing. You can pay in cash, shares, your own lots, or a mix worth at least that. Or walk away and {lander} pays the toll.
      </p>
      {mix && <SideEditor state={state} owner={me} side={mix} onChange={setMix} title={`Your payment: ${money(worth)} of ${money(amount)}`} exclude={lotId} />}
      {merger && <MergerWarning state={state} me={me} m={merger} />}
      <div className="row">
        {mix ? (
          <SureButton merger={merger} disabled={worth < amount} onClick={() => act({ type: 'forceBuyout', player: me, pay: true, with: mix })}>
            Pay {money(worth)} worth
          </SureButton>
        ) : (
          <>
            <SureButton merger={merger} disabled={p.cash < amount} onClick={() => act({ type: 'forceBuyout', player: me, pay: true })}>
              Pay {money(amount)} cash
            </SureButton>
            <button onClick={() => setMix({ cash: Math.min(Math.floor(p.cash), amount), shares: {}, lots: [] })}>Pay with a mix</button>
          </>
        )}
        <button onClick={() => act({ type: 'forceBuyout', player: me, pay: false })}>Walk away</button>
      </div>
    </Card>
  );
}

function Rights({ state, me, act }: P) {
  const mine = state.rights.filter((r) => r.holder === me);
  if (mine.length === 0) return null;
  return (
    <Card title="Keep your stake">
      {mine.map((r) => (
        <div key={r.id} className="row spread">
          <span>
            <Co t={r.ticker} on="light" />{'\u00a0'}issued new shares. Buy your {r.shares} at {money(r.price)}?
          </span>
          <button className="primary" onClick={() => act({ type: 'acceptRights', player: me, offerId: r.id })}>
            Buy for {money(r.shares * r.price)}
          </button>
        </div>
      ))}
      <p className="muted">Offers lapse when this turn ends.</p>
    </Card>
  );
}

/**
 * A deal, always from the reader's side, always in the same order: what you get (green), then
 * what you give (red), each item on its own line, then who comes out ahead at today's prices.
 */
function DealView({ state, get, give }: { state: GameState; get: DealSide; give: DealSide }) {
  const items = (side: DealSide) => {
    const out: React.ReactNode[] = [];
    if (side.cash > 0) out.push(<li key="cash">{money(side.cash)} cash</li>);
    for (const [t, n] of Object.entries(side.shares))
      if (n)
        out.push(
          <li key={t}>
            {n} <Co t={t as Ticker} on="light" /> {n === 1 ? 'share' : 'shares'}
          </li>,
        );
    for (const id of side.lots)
      out.push(
        <li key={id}>
          <LotName id={id} />
        </li>,
      );
    return out.length ? out : [<li key="none" className="muted">Nothing</li>];
  };
  const inVal = sideValue(state, get);
  const outVal = sideValue(state, give);
  const net = inVal - outVal;
  return (
    <div className="deal-view">
      <div className="deal-side deal-get">
        <h5>You get</h5>
        <ul>{items(get)}</ul>
        <small>{money(inVal)} today</small>
      </div>
      <div className="deal-side deal-give">
        <h5>You give</h5>
        <ul>{items(give)}</ul>
        <small>{money(outVal)} today</small>
      </div>
      <p className={`deal-net ${net > 0 ? 'up' : net < 0 ? 'down' : ''}`}>
        {net === 0 ? 'An even trade at today’s prices.' : net > 0 ? `You come out ${money(net)} ahead at today’s prices.` : `You come out ${money(-net)} behind at today’s prices.`}
      </p>
    </div>
  );
}

/** An offer to you: take it, turn it down, or send back your own terms. */
function IncomingDeal({ state, me, act, deal: d }: P & { deal: Deal }) {
  const name = (id: string) => state.players[id]!.name;
  const [counter, setCounter] = useState<{ give: DealSide; get: DealSide } | null>(null);
  const maxDeals = state.config.dealsPerTurn ?? 3;
  const left = maxDeals - (state.dealsProposed?.[me] ?? 0);
  if (counter) {
    // Your counter: you give what they asked for, you get what they offered, both editable.
    return (
      <div className="deal deal-countering">
        <p className="deal-label">Your counter to {name(d.from)}</p>
        <SideEditor state={state} owner={d.from} side={counter.get} onChange={(get) => setCounter({ ...counter, get })} title={`You get (from ${name(d.from)})`} tone="get" />
        <SideEditor state={state} owner={me} side={counter.give} onChange={(give) => setCounter({ ...counter, give })} title="You give" tone="give" />
        <DealView state={state} get={counter.get} give={counter.give} />
        <div className="row">
          <button className="primary" onClick={() => act({ type: 'counterDeal', player: me, dealId: d.id, give: counter.give, get: counter.get })}>
            Send counter
          </button>
          <button onClick={() => setCounter(null)}>Back</button>
        </div>
        <p className="muted">Sending it turns down their offer. {left} of {maxDeals} offers left this turn.</p>
      </div>
    );
  }
  return (
    <div className="deal">
      <p className="deal-label">{d.counter ? `Counter-offer from ${name(d.from)}` : `Offer from ${name(d.from)}`}</p>
      <DealView state={state} get={d.give} give={d.get} />
      <div className="row">
        <button className="primary" onClick={() => act({ type: 'respondDeal', player: me, dealId: d.id, accept: true })}>
          Accept
        </button>
        <button disabled={left <= 0} onClick={() => setCounter({ give: structuredClone(d.get), get: structuredClone(d.give) })}>
          Counter
        </button>
        <button onClick={() => act({ type: 'respondDeal', player: me, dealId: d.id, accept: false })}>Decline</button>
      </div>
    </div>
  );
}

function DealsInbox({ state, me, act }: P) {
  const incoming = state.deals.filter((d) => d.to === me);
  const outgoing = state.deals.filter((d) => d.from === me);
  if (incoming.length + outgoing.length === 0) return null;
  const name = (id: string) => state.players[id]!.name;
  return (
    <Card title="Deals">
      {incoming.map((d: Deal) => (
        <IncomingDeal key={d.id} state={state} me={me} act={act} deal={d} />
      ))}
      {outgoing.map((d) => (
        <div key={d.id} className="deal">
          <p className="deal-label">Your offer to {name(d.to)}, waiting on them</p>
          <DealView state={state} get={d.get} give={d.give} />
          <button onClick={() => act({ type: 'cancelDeal', player: me, dealId: d.id })}>Withdraw</button>
        </div>
      ))}
    </Card>
  );
}

function Trade({ state, me, act }: P) {
  const p = state.players[me]!;
  const myTurn = state.turnOrder[state.current] === me && state.phase.kind === 'end-turn';
  const onExchange = isOnExchange(BOARD, p.position);
  const halted = state.effects.lap.some((e) => e.kind === 'trading-halt');
  if (!myTurn || p.inHolding || (!onExchange && !state.hqOffer)) return null;
  const tickers = COMPANIES.map((c) => c.ticker).filter((t) => state.companies[t].status === 'active' && (onExchange ? !halted : t === state.hqOffer));
  if (tickers.length === 0) return <Card title="Trade shares"><p className="muted">{halted ? 'Trading is halted this round.' : 'No company is public yet.'}</p></Card>;
  return (
    <Card title={onExchange ? 'Trade shares' : 'HQ discount'}>
      {onExchange && <p className="muted small-print">Betting against a company pays you if its price falls and costs you if it rises. Bets settle at the next earnings season, or cash out here any time.</p>}
      <div className="trade">
        {tickers.map((t) => {
          const price = sharePrice(state, t);
          const buyPrice = !onExchange || state.hqOffer === t ? Math.round(price * (1 - state.config.hqDiscount)) : price;
          return <TradeRow key={t} state={state} me={me} act={act} t={t} onExchange={onExchange} buyPrice={buyPrice} price={price} />;
        })}
      </div>
    </Card>
  );
}

/** One company on the trading card: type how many, then buy or sell; Max fills in all you can. */
function TradeRow({ state, me, act, t, onExchange, buyPrice, price }: P & { t: Ticker; onExchange: boolean; buyPrice: number; price: number }) {
  const p = state.players[me]!;
  const c = state.companies[t];
  const held = c.holdings[me] ?? 0;
  const short = (state.shorts ?? []).find((s) => s.player === me && s.ticker === t);
  const maxShort = state.config.shorts?.maxShares ?? 10;
  const cover = (n: number) => Math.round(((short?.shares ?? 0) + n) * price * (state.config.shorts?.collateral ?? 0.5));
  const [text, setText] = useState('5');
  const n = /^\d+$/.test(text.trim()) ? parseInt(text.trim(), 10) : 0;
  const off = buyPrice < price ? state.config.hqDiscount : 0;
  const cost = (k: number) => orderTotal(state, t, k, 'buy', off);
  // The most you can buy: the bank's stock, or what your cash covers as the price climbs.
  let maxBuy = 0;
  if (!short) while (maxBuy < c.pool && cost(maxBuy + 1) <= p.cash) maxBuy++;
  const canBuy = n > 0 && n <= maxBuy;
  const canSell = onExchange && n > 0 && n <= held;
  return (
    <div className="trade-row" style={{ borderLeftColor: COLOR[t] }}>
      <div>
        <b>{t}</b> {money(buyPrice)}
        <small>
          You hold {held}. Bank has {c.pool}.
          {short && (
            <>
              {' '}
              Betting against {short.shares} from {money(short.entry)}:{' '}
              <span className={(short.entry - price) * short.shares >= 0 ? 'up' : 'down'}>
                {(short.entry - price) * short.shares >= 0 ? 'up' : 'down'} {money(Math.abs((short.entry - price) * short.shares))}
              </span>
              .
            </>
          )}
        </small>
      </div>
      <div className="row trade-qty">
        <input
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          aria-label={`How many ${t} shares`}
          value={text}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => setText(e.target.value.replace(/[^0-9]/g, '').slice(0, 3))}
        />
        <button className="ghost" disabled={maxBuy === 0} onClick={() => setText(String(maxBuy))}>
          Max
        </button>
        <button disabled={!canBuy} onClick={() => act({ type: 'buyShares', player: me, ticker: t, count: n })}>
          Buy{n > 0 ? ` ${n}` : ''}
          {n > 0 && <small>{money(cost(n))}</small>}
        </button>
        {onExchange && (
          <button disabled={!canSell} onClick={() => act({ type: 'sellShares', player: me, ticker: t, count: n })}>
            Sell{n > 0 ? ` ${n}` : ''}
            {n > 0 && n <= held && <small>{money(orderTotal(state, t, n, 'sell'))}</small>}
          </button>
        )}
      </div>
      {n > maxBuy && n > 0 && !short && <p className="trade-hint">{c.pool < n ? `The bank only has ${c.pool}.` : `You can afford ${maxBuy}.`}</p>}
      {/* No betting against a company you own part of: the bet only shows when you hold none. */}
      {onExchange && (held === 0 || short) && (
        <div className="row short-row">
          {held === 0 && (
            <button disabled={(short?.shares ?? 0) + 5 > maxShort || p.cash < cover(5)} onClick={() => act({ type: 'openShort', player: me, ticker: t, count: 5 })}>
              Bet against 5
            </button>
          )}
          {short && <button onClick={() => act({ type: 'closeShort', player: me, ticker: t })}>Cash out bet</button>}
        </div>
      )}
    </div>
  );
}

/** For a CEO on their turn: whole streets their companies own, and a button per lot that can go up a level. */
function BuildCard({ state, me, act }: P) {
  const myTurn = state.turnOrder[state.current] === me && (state.phase.kind === 'roll' || state.phase.kind === 'end-turn');
  const p = state.players[me]!;
  if (!myTurn || p.inHolding) return null;
  const run = COMPANIES.map((c) => c.ticker).filter((t) => state.companies[t].status === 'active' && state.companies[t].ceo === me);
  // Every whole street a company I run owns, once each.
  const streets: { ticker: Ticker; lots: string[] }[] = [];
  const seen = new Set<string>();
  for (const t of run)
    for (const [id, l] of Object.entries(state.lots)) {
      if (l.company !== t) continue;
      const set = setOf(id);
      if (seen.has(set[0]!) || !set.every((x) => state.lots[x]!.company === t)) continue;
      seen.add(set[0]!);
      streets.push({ ticker: t, lots: set });
    }
  if (streets.length === 0) return null;
  const bank = bankSupply(state);
  return (
    <Card title="Build">
      <p className="muted">
        You pay, and get new shares at today's price. The bank has {bank.offices} offices and {bank.towers} Towers left.
      </p>
      <div className="board-list">
        {streets.map(({ ticker, lots }) => (
          <div key={lots[0]} className="board-co" style={{ borderLeftColor: COLOR[ticker] }}>
            <div className="board-co-head">
              <b>{(getSquare(BOARD, lots[0]!) as LotSquare).street}</b>
              <Co t={ticker} on="light" />
            </div>
            {!inTerritory(state, me, ticker) && (
              <p className="board-note build-away">Stand on {companyInfo(ticker).name}'s HQ or any of its land to build here.</p>
            )}
            {lots.map((id) => {
              const level = levelOf(state, id);
              const away = !inTerritory(state, me, ticker);
              const why = away ? 'away' : cantBuild(state, ticker, id);
              const cost = buildCost(state, id);
              const price = Math.max(1, sharePrice(state, ticker));
              const next = { ...state, lots: { ...state.lots, [id]: { ...state.lots[id]!, buildings: level + 1 } } };
              const label = level >= 4 ? 'Build a Tower' : 'Build an office';
              return (
                <div key={id} className="build-row">
                  <div className="build-lot">
                    <b>{getSquare(BOARD, id).name}</b>
                    <span className="board-note">
                      {level === 0 ? 'Bare' : level >= 5 ? 'Tower' : `${level} ${level === 1 ? 'office' : 'offices'}`}, toll {money(companyToll(state, ticker, id))}
                      {why === null && <> → {money(companyToll(next, ticker, id))}</>}
                    </span>
                  </div>
                  {why === null ? (
                    <button className="primary" disabled={p.cash < cost} onClick={() => act({ type: 'build', player: me, lotId: id })}>
                      {label}, {money(cost)}
                      <small>+{Math.max(1, Math.round(cost / price))} shares</small>
                    </button>
                  ) : (
                    level < 5 && why !== 'away' && <span className="board-note build-why">{why}</span>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </Card>
  );
}

function TurnTools({ state, me, act }: P) {
  const [open, setOpen] = useState(false);
  const myTurn = state.turnOrder[state.current] === me && (state.phase.kind === 'roll' || state.phase.kind === 'end-turn');
  const p = state.players[me]!;
  if (!myTurn || p.inHolding) return null;
  const mine = COMPANIES.map((c) => c.ticker).filter((t) => state.companies[t].status === 'active' && (state.companies[t].holdings[me] ?? 0) > 0);
  if (mine.length === 0) return null;
  const pct = (n: number, total: number) => `${Math.round((n / total) * 100)}%`;
  return (
    <Card title="Boardroom">
      {!open ? (
        <button onClick={() => setOpen(true)}>Call a vote or buy out a company</button>
      ) : (
        <div className="board-list">
          {mine.map((t) => {
            const c = state.companies[t];
            const held = c.holdings[me] ?? 0;
            const voting = Object.values(c.holdings).reduce((x, y) => x + y, 0);
            const canSqueeze = held * 2 > c.totalShares && Object.entries(c.holdings).some(([id, n]) => id !== me && n > 0);
            const ceo = c.ceo;
            return (
              <div key={t} className="board-co" style={{ borderLeftColor: COLOR[t] }}>
                <div className="board-co-head">
                  <Co t={t} on="light" full />
                  <span className="board-you">You own {pct(held, c.totalShares)}</span>
                </div>
                <div className="board-ceo">
                  {ceo ? (
                    <>
                      <PieceBadge piece={pieceFor(state, ceo)} size={22} />
                      <span>
                        CEO: <b>{ceo === me ? 'you' : state.players[ceo]!.name}</b> ({pct(c.holdings[ceo] ?? 0, c.totalShares)})
                      </span>
                    </>
                  ) : (
                    <span>No CEO right now.</span>
                  )}
                </div>
                {ceo !== me && (
                  <p className="board-note">
                    {(state.votesCalled ?? 0) >= (state.config.votesPerTurn ?? 3)
                      ? `You’ve called ${state.config.votesPerTurn ?? 3} votes this turn. You can call more next turn.`
                      : `A vote needs more than half of the ${voting} player-held shares. You have ${held}.`}
                  </p>
                )}
                {canSqueeze && <p className="board-note">You hold over half of all shares, so you can buy everyone else out at market price.</p>}
                {(ceo !== me || canSqueeze) && (
                  <div className="row">
                    {ceo !== me && (
                      <button disabled={(state.votesCalled ?? 0) >= (state.config.votesPerTurn ?? 3)} onClick={() => act({ type: 'callVote', player: me, ticker: t, challenger: me })}>
                        Call a vote for me
                      </button>
                    )}
                    {canSqueeze && (
                      <button className="primary" onClick={() => act({ type: 'squeezeOut', player: me, ticker: t })}>
                        Buy everyone out
                      </button>
                    )}
                  </div>
                )}
                {ceo === me && !canSqueeze && <p className="board-note">You run this one. Nothing to call.</p>}
              </div>
            );
          })}
          <button className="link" onClick={() => setOpen(false)}>
            Close
          </button>
        </div>
      )}
    </Card>
  );
}

function DealMaker({ state, me, act }: P) {
  const p = state.players[me]!;
  const canPropose = !p.out && (isOnExchange(BOARD, p.position) || state.effects.lap.some((e) => e.kind === 'open-floor'));
  const others = state.turnOrder.filter((id) => id !== me && !state.players[id]!.out);
  const [to, setTo] = useState(others[0] ?? '');
  const [open, setOpen] = useState(false);
  const [give, setGive] = useState<DealSide>({ cash: 0, shares: {}, lots: [] });
  const [get, setGet] = useState<DealSide>({ cash: 0, shares: {}, lots: [] });
  if (!canPropose || others.length === 0) return null;
  const maxDeals = state.config.dealsPerTurn ?? 3;
  const left = maxDeals - (state.dealsProposed?.[me] ?? 0);
  if (!open)
    return (
      <Card title="Make a deal">
        <button disabled={left <= 0} onClick={() => setOpen(true)}>
          Propose a deal
        </button>
        <p className="muted">{left > 0 ? `${left} of ${maxDeals} offers left this turn.` : `You've made ${maxDeals} offers this turn. More next turn.`}</p>
      </Card>
    );
  const submit = () => {
    act({ type: 'proposeDeal', player: me, to, give, get });
    setOpen(false);
    setGive({ cash: 0, shares: {}, lots: [] });
    setGet({ cash: 0, shares: {}, lots: [] });
  };
  return (
    <Card title="Make a deal">
      <label className="field">
        With
        <select value={to} onChange={(e) => setTo(e.target.value)}>
          {others.map((id) => (
            <option key={id} value={id}>
              {state.players[id]!.name}
            </option>
          ))}
        </select>
      </label>
      <SideEditor state={state} owner={to} side={get} onChange={setGet} title={`You get (from ${state.players[to]?.name ?? 'them'})`} tone="get" />
      <SideEditor state={state} owner={me} side={give} onChange={setGive} title="You give" tone="give" />
      <DealView state={state} get={get} give={give} />
      <div className="row">
        <button className="primary" onClick={submit}>
          Send offer
        </button>
        <button onClick={() => setOpen(false)}>Cancel</button>
      </div>
    </Card>
  );
}

function SideEditor({ state, owner, side, onChange, title, exclude, tone }: { state: GameState; owner: string; side: DealSide; onChange: (s: DealSide) => void; title: string; exclude?: string; tone?: 'get' | 'give' }) {
  const tickers = COMPANIES.map((c) => c.ticker).filter((t) => state.companies[t].status === 'active' && (state.companies[t].holdings[owner] ?? 0) > 0);
  const lots = Object.entries(state.lots).filter(([id, l]) => l.owner === owner && id !== exclude).map(([id]) => id);
  return (
    <div className={tone ? `side side-${tone}` : 'side'}>
      <h4>{title}</h4>
      <label className="field">
        Cash, in thousands
        <span className="money-input">
          <span>$</span>
          <input type="number" inputMode="numeric" min={0} step={10} value={side.cash} onChange={(e) => onChange({ ...side, cash: Number(e.target.value) })} />
          <span>k</span>
        </span>
      </label>
      {tickers.map((t) => (
        <label key={t} className="field">
          {t} shares (of {state.companies[t].holdings[owner]})
          <input
            type="number"
            inputMode="numeric"
            min={0}
            max={state.companies[t].holdings[owner]}
            value={side.shares[t] ?? 0}
            onChange={(e) => onChange({ ...side, shares: { ...side.shares, [t]: Number(e.target.value) } })}
          />
        </label>
      ))}
      {lots.map((id) => (
        <label key={id} className="check">
          <input type="checkbox" checked={side.lots.includes(id)} onChange={(e) => onChange({ ...side, lots: e.target.checked ? [...side.lots, id] : side.lots.filter((l) => l !== id) })} />
          <LotName id={id} />
        </label>
      ))}
    </div>
  );
}

function Holdings({ state, me }: { state: GameState; me: string }) {
  const stakes = COMPANIES.filter((c) => (state.companies[c.ticker].holdings[me] ?? 0) > 0 && state.companies[c.ticker].status === 'active');
  const lots = Object.entries(state.lots).filter(([, l]) => l.owner === me);
  if (stakes.length === 0 && lots.length === 0) return null;
  return (
    <Card title="What you own">
      <ul className="owned">
        {stakes.map((c) => {
          const co = state.companies[c.ticker];
          const n = co.holdings[me]!;
          return (
            <li key={c.ticker} style={{ borderLeftColor: COLOR[c.ticker] }}>
              <b>{c.ticker}</b> {n} shares, {Math.round((n / co.totalShares) * 100)}%, worth {money(n * sharePrice(state, c.ticker))}
              {co.ceo === me && ' (you’re CEO)'}
            </li>
          );
        })}
        {lots.map(([id]) => (
          <li key={id} style={{ borderLeftColor: COLOR[(getSquare(BOARD, id) as { district: Ticker }).district] }}>
            {getSquare(BOARD, id).name}
          </li>
        ))}
      </ul>
    </Card>
  );
}

function describeSquare(state: GameState, id: string, me: string, path: string[] = []): React.ReactNode {
  const sq = getSquare(BOARD, id);
  const passes = path.includes(EXCHANGE_ID) && id !== EXCHANGE_ID ? ` Passes the Exchange: +${money(exchangeIncomeFor(state))}.` : '';
  const toll = tollFor(state, id, me);
  const tollText = toll ? (
    <span className="toll-text">
      {' '}
      Toll {money(toll.amount)} to {'player' in toll.to ? state.players[toll.to.player]!.name : <Co t={toll.to.ticker} on="light" />}.
    </span>
  ) : null;
  let base: React.ReactNode = '';
  if (sq.kind === 'lot') {
    const l = state.lots[id]!;
    if (l.company) base = <>{<Co t={l.company} on="light" />}{'\u00a0'}land.{tollText ?? ' Free for you.'}</>;
    else if (l.owner === me) base = 'Yours.';
    else if (l.owner) base = <>Owned by {state.players[l.owner]!.name}.{tollText}</>;
    else base = `Open, for sale at ${money(lotPrice(state, id))}.`;
  } else if (sq.kind === 'special') base = sq.deck === 'newsflash' ? 'Draw a Newsflash!' : 'Draw The Daily Report.';
  else if (sq.kind === 'exchange') base = `The Exchange: trade and make deals. Pays ${money(exchangeIncomeFor(state))} for landing here or passing through.`;
  else if (sq.kind === 'zone') base = 'The Exchange: trade and make deals.';
  else if (sq.kind === 'hq') base = <>{<Co t={sq.company} on="light" />}{'\u00a0'}HQ.{tollText}</>;
  return (
    <>
      {base}
      {passes}
    </>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="card">
      <h3>
        <Rich text={title} on="light" />
      </h3>
      {children}
    </section>
  );
}

function Waiting({ text }: { text: string }) {
  return (
    <p className="wait">
      <Rich text={text} on="light" />
    </p>
  );
}

function useSeconds(deadline: number | null): number | null {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!deadline) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [deadline]);
  return deadline ? Math.max(0, Math.ceil((deadline - now) / 1000)) : null;
}

/** A key that changes whenever the choice in front of the player changes. */
function phaseSignature(state: GameState): string {
  const ph = state.phase;
  const extra =
    ph.kind === 'auction' ? JSON.stringify(ph.item) : ph.kind === 'fire-sale' ? ph.lots[0] : ph.kind === 'company-offer' || ph.kind === 'buyout-offer' || ph.kind === 'buyout-force' ? ph.lotId : ph.kind === 'vote' ? ph.ticker + ph.challenger : ph.kind === 'buy-lot' ? ph.lotId : '';
  return `${state.round}:${state.current}:${ph.kind}:${extra}`;
}

/**
 * New choices slide in and stay locked for a beat, so nobody taps through on reflex
 * and everyone has a moment to look up at the TV.
 */
function Settled({ signature, busy, children }: { signature: string; busy: boolean; children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setReady(false);
    const t = setTimeout(() => setReady(true), 550);
    return () => clearTimeout(t);
  }, [signature]);
  return (
    <fieldset className={ready ? 'now' : 'now settling'} disabled={busy || !ready} key={signature}>
      {children}
    </fieldset>
  );
}

/** Ticks until the given time, then stops. */
function useClock(until: number): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (Date.now() >= until) {
      setNow(Date.now());
      return;
    }
    const t = setInterval(() => {
      const n = Date.now();
      setNow(n);
      if (n >= until) clearInterval(t);
    }, 150);
    return () => clearInterval(t);
  }, [until]);
  return now;
}

/**
 * What a merger would do, shown before anyone commits: who absorbs whom, who runs it after, how
 * the shares would be split, and whether that hands someone else control.
 */
function MergerWarning({ state, me, m, note }: { state: GameState; me: string; m: MergerPreview; note?: string }) {
  const name = (id: string | null) => (id === null ? 'nobody' : id === me ? 'you' : state.players[id]!.name);
  const Name = (id: string | null) => {
    const n = name(id);
    return n.charAt(0).toUpperCase() + n.slice(1);
  };
  return (
    <div className="merger-warning">
      <h4>This forces a merger{note ? ` ${note}` : ''}</h4>
      <p>
        <Co t={m.acquirer} on="light" /> absorbs{' '}
        {m.targets.map((t, i) => (
          <span key={t}>
            {i > 0 && (i === m.targets.length - 1 ? ' and ' : ', ')}
            <Co t={t} on="light" />
          </span>
        ))}{' '}
        and becomes a conglomerate worth about {money(m.value)}. Every shareholder of the absorbed company gets <Co t={m.acquirer} on="light" /> shares worth their stake.
      </p>
      <p>
        <b>CEO after:</b> {Name(m.ceo)}
        {m.ceo === m.ceoBefore ? ' (no change)' : ` (taking over from ${name(m.ceoBefore)})`}.
      </p>
      <ul className="merger-split">
        {m.holders.map((h) => (
          <li key={h.player} className={h.player === m.majority || h.player === m.largest ? 'merger-top' : ''}>
            <span>
              {Name(h.player)}
              {h.player === m.ceo && <span className="ceo-star"> ★</span>}
            </span>
            <span>
              {h.shares} shares, {Math.round(h.pct * 100)}%
            </span>
          </li>
        ))}
      </ul>
      {m.majority ? (
        <p className="merger-alert">
          {Name(m.majority)} would hold more than half the shares: enough to vote {m.majority === me ? 'yourself' : 'themselves'} CEO of the conglomerate on {m.majority === me ? 'your' : 'their'} turn.
        </p>
      ) : m.largest ? (
        <p className="merger-alert">
          {Name(m.largest)} would be the biggest holder, a vote away from running it with a little support.
        </p>
      ) : null}
      {m.ceoBefore === me && m.ceo !== me && <p className="merger-alert">You lose the CEO seat.</p>}
    </div>
  );
}

/** A main button that asks "are you sure?" first when pressing it would force a merger. */
function SureButton({ merger, disabled, onClick, children }: { merger: MergerPreview | null; disabled?: boolean; onClick: () => void; children: React.ReactNode }) {
  const [asking, setAsking] = useState(false);
  if (!merger || !asking)
    return (
      <button className="primary" disabled={disabled} onClick={() => (merger ? setAsking(true) : onClick())}>
        {children}
      </button>
    );
  return (
    <div className="sure">
      <p>
        Are you sure? This merges <Co t={merger.targets[0]!} on="light" /> into <Co t={merger.acquirer} on="light" />, and it can't be undone.
      </p>
      <div className="row">
        <button className="primary danger" onClick={onClick}>
          Yes, go ahead
        </button>
        <button onClick={() => setAsking(false)}>Back</button>
      </div>
    </div>
  );
}
