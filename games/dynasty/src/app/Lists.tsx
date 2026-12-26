// The lists every part of a stable shares: its horses, the market, the other stables, its money and its name.
import { BRACKETS } from '../engine/calendar';
import { useEffect, useState } from 'react';
import { JOB_NAMES, PLAIN_PRICE } from '../engine/season';
import type { Ask } from './host';
import { Offer, OtherHorse, type Page, State } from './HorsePage';
import { TipOff } from './Office';
import { money, short, Silks } from './pieces';
import { Portrait } from './Portrait';
import type { HorseView, SeasonView, Seen } from './seasonView';

export type Tell = (a: Ask) => void;
export type Open = (id: string, page?: Page) => void;

/** Counts down by itself between the TV's updates. */
export function Clock({ left }: { left: number }) {
  const [now, setNow] = useState(left);
  useEffect(() => {
    setNow(left);
    const t = setInterval(() => setNow((n) => Math.max(0, n - 1)), 1000);
    return () => clearInterval(t);
  }, [left]);
  return <time className={now <= 60 ? 'last' : ''}>{Math.floor(now / 60)}:{String(now % 60).padStart(2, '0')}</time>;
}

export const HorseRow = ({ h, open, side }: { h: HorseView; open: Open; side?: React.ReactNode }) => (
  <button className="hr" onClick={() => open(h.id)}>
    <Portrait hide={h.hide} foal={h.foal} />
    <b>{h.name}{h.offers.length > 0 && <i className="dot" />}<small>{h.about}</small></b>
    <em>{side ?? <><State h={h} /><small>{h.job.name === 'rest' ? 'Resting' : `${JOB_NAMES[h.job.name]}${h.job.hard ? ', hard' : ''}`}</small></>}</em>
  </button>
);

export function Stable({ view, open, tell }: { view: SeasonView; open: Open; tell: Tell }) {
  const { horses, stalls, name } = view.me;
  const racing = horses.filter((h) => h.place === 'racing'), rest = horses.filter((h) => h.place !== 'racing');
  return (
    <>
      <h2>Racing<em>{racing.length} of {stalls.racing} stalls</em></h2>
      <div className="stack">{racing.map((h) => <HorseRow key={h.id} h={h} open={open} side={<><State h={h} /><small>{h.record}</small></>} />)}</div>
      {rest.length > 0 && <><h2>Breeding barn and field</h2><div className="stack">{rest.map((h) => <HorseRow key={h.id} h={h} open={open} side={<small>{placeOf(h)}</small>} />)}</div></>}
      <Name name={name} tell={tell} />
    </>
  );
}
export const placeOf = (h: HorseView) => (h.foal ? 'Joins next year' : h.place === 'field' ? 'Waiting for a stall' : h.carrying ? 'In foal' : h.sex === 'filly' ? (h.breed ?? 'Ready to breed') : h.fee ? `Stands for ${short(h.fee)}` : 'At stud, closed');

export const SeenRow = ({ h, open, side }: { h: Seen; open: Open; side: React.ReactNode }) => (
  <button className="hr" onClick={() => open(h.id)}><Portrait hide={h.hide} foal={h.foal} /><i className={`tier t${h.tier}`}>{h.tier}</i><b>{h.name}<small>{h.about}{h.out ? `. ${h.out}` : h.report ? '. Scouted' : ''}</small></b><em>{side}</em></button>
);
export const free = (view: SeasonView) => { const n = view.me.stalls.racing - view.me.horses.filter((h) => h.place === 'racing').length; return `${n} free ${n === 1 ? 'stall' : 'stalls'}`; };
export function Market({ view, open, tell }: { view: SeasonView; open: Open; tell: Tell }) {
  const room = view.me.stalls.racing - view.me.horses.filter((h) => h.place === 'racing').length, broke = view.me.cash < PLAIN_PRICE && room < view.me.stalls.racing;
  if (view.now.step !== 'ranch' && view.now.step !== 'auction') return <p className="say">The sale barn opens at the ranch.</p>;
  if (view.sale?.live) return <p className="say">The sale barn opens again after the auction.</p>;
  return (
    <>
      <h2>Horses<em>{free(view)}</em></h2>
      <div className="stack">{view.market.map((h) => <SeenRow key={h.id} h={h} open={open} side={<>{short(h.price)}<small>{h.seller ?? 'Sale barn'}</small></>} />)}</div>
      <h2>A plain horse<em>Unproven, any time</em></h2>
      <div className="tiles">{([2, 3] as const).map((age) => <button key={age} disabled={room < 1 || broke} onClick={() => tell({ type: 'buyPlain', age })}><b>A {age}-year-old</b><small>{money(PLAIN_PRICE)}</small></button>)}</div>
      <p className="fine">To buy a horse that isn’t listed, make its owner an offer.</p>
    </>
  );
}
export function Other({ h, view, tell, onBack }: { h: Seen; view: SeasonView; tell: Tell; onBack: () => void }) {
  const [sure, setSure] = useState(false);
  const deal = view.market.find((m) => m.id === h.id), run = view.field?.minor.find((r) => r.id === h.id), price = view.cards.minor.claiming;
  const market = view.now.step === 'ranch' || (view.now.step === 'auction' && !view.sale?.live);
  return (
    <OtherHorse h={h} view={view} tell={tell} onBack={onBack}>
      {view.field && h.owner && h.owner !== view.me.id && [...view.field.main, ...view.field.minor].some((r) => r.id === h.id) && <TipOff id={h.id} view={view} tell={tell} />}
      {deal ? <div className="box">{sure ? <div className="pick2"><button className="yes" onClick={() => { tell({ type: 'buy', target: h.id }); onBack(); }}>Pay {money(deal.price)}</button><button onClick={() => setSure(false)}>Not now</button></div> : <button className="wide yes" disabled={!!deal.cant} onClick={() => setSure(true)}>{deal.cant ?? `Buy for ${money(deal.price)}`}</button>}</div>
        : run && price && !run.mine ? <Claim run={run} price={price} view={view} tell={tell} />
        : market && h.owner && !view.sale?.lots.some((l) => l.id === h.id) ? <Offer h={h} view={view} tell={tell} /> : null}
    </OtherHorse>
  );
}
function Claim({ run, price, view, tell }: { run: { id: string; cant: string | null }; price: number; view: SeasonView; tell: Tell }) {
  const mine = view.me.claim === run.id;
  return <div className="box"><button className={mine ? 'wide' : 'wide yes'} disabled={!mine && !!run.cant} onClick={() => tell({ type: 'claim', target: mine ? null : run.id })}>{mine ? 'Take back your claim' : run.cant ?? `Claim for ${money(price)}`}</button><p className="fine">Claims are secret. It joins you after the race, and its old stable keeps the winnings.</p></div>;
}
export function Rivals({ view, open }: { view: SeasonView; open: Open }) {
  const others = view.table.filter((s) => s.id !== view.me.id);
  const [who, setWho] = useState<string | undefined>(others.length < 4 ? others[0]?.id : undefined);
  return (
    <>
      <div className="stack">{others.map((s) => (
        <div key={s.id}>
          <button className="rival" aria-expanded={who === s.id} onClick={() => setWho(who === s.id ? undefined : s.id)}><Silks color={s.color} /><b>{s.name}<small>{s.owner}</small></b><em>{s.legend}<small>Legend</small></em></button>
          {who === s.id && s.staff.length > 0 && view.people.some((p) => s.staff.includes(p.id)) && <p className="crew">{s.staff.map((id) => view.people.find((p) => p.id === id)).filter((p) => !!p).map((p) => <span key={p.id}><i className={`tier t${p.letter}`}>{p.letter}</i>{p.name}<small>{p.role === 'jockey' ? 'Jockey' : 'Trainer'}</small></span>)}</p>}
          {who === s.id && s.horses.map((h) => <SeenRow key={h.id} h={h} open={open} side={<small>{h.record}</small>} />)}
        </div>
      ))}</div>
    </>
  );
}

export function Money({ view }: { view: SeasonView }) {
  const { book, cash, horses } = view.me, home = horses.filter((h) => !h.foal).length;
  return (
    <>
      <h2>Money<em className={cash < 0 ? 'owed' : ''}>{money(cash)}</em></h2>
      <div className="card">{book.length ? book.slice(0, 8).map((l, i) => <p key={i} className="kv"><span><i>{l.when.replace(/^Year \d+, /, '').replace('week ', 'Wk ').replace('auction', 'Sale')}</i>{l.what}</span><b className={l.amount < 0 ? '' : 'Peak'}>{money(l.amount)}</b></p>) : <p className="fine">Nothing spent or won yet.</p>}</div>
      {view.rule && <p className="fine"><b>This year:</b> {view.rule}</p>}
      {view.perk && <p className="fine"><b>{view.perk.name}:</b> {view.perk.does}.</p>}
      <p className="fine">Keeping {home} {home === 1 ? 'horse' : 'horses'} costs {money(home * view.costs.upkeep)} a week, plus feed.</p>
      <p className="fine"><b>Tax</b> is due at the end of the year on what you made: {BRACKETS.map((b) => `${Math.round(b.rate * 100)}% ${b.from ? `over ${short(b.from)}` : 'to start'}`).join(', ')}. {view.tax > 0 ? `So far you owe ${money(view.tax)}.` : 'So far you owe nothing.'}</p>
    </>
  );
}
export function Name({ name, tell }: { name: string; tell: Tell }) {
  const [draft, setDraft] = useState(name);
  const same = draft.trim() === name || !draft.trim();
  return <form className="rename" onSubmit={(e) => { e.preventDefault(); tell({ type: 'name', name: draft }); }}><label>Stable name<input value={draft} maxLength={20} onChange={(e) => setDraft(e.target.value)} /></label><button disabled={same}>Save</button></form>;
}
