// The phone between races. One slim header, one screen for the moment, and tabs for everything else.
import { useEffect, useState } from 'react';
import { agesName, ENTRY, STEP_NAMES, WEEKS, yearName, type Slot } from '../engine/calendar';
import { JOB_NAMES, PLAIN_PRICE, STALL_COST } from '../engine/season';
import { distanceName } from '../engine/track';
import { weatherName } from '../engine/weather';
import type { Ask, Say, See } from './host';
import { Offer, OtherHorse, OwnHorse, Tiers, type Page } from './HorsePage';
import { Cloth, money, ordinal, short, Silks } from './pieces';
import { Portrait } from './Portrait';
import type { HorseView, SeasonView, Seen } from './seasonView';

type Tab = 'now' | 'stable' | 'market' | 'family' | 'rivals';
type Tell = (a: Ask) => void;
type Open = (id: string, page?: Page) => void;

export function SeasonPhone({ see, say }: { see: Extract<See, { phase: 'season' }>; say: (s: Say) => void }) {
  const { view } = see, { me, now } = view;
  const [tab, setTab] = useState<Tab>('now');
  const [open, setOpen] = useState<{ id: string; page: Page } | null>(null);
  const [purse, setPurse] = useState(false);
  const tell: Tell = (ask) => say({ k: 'season', ask });
  const step = `${now.year}.${now.week}.${now.step}`, live = !!view.sale && view.sale.at >= 0 && view.sale.at < view.sale.lots.length;
  const go = (t: Tab) => { setTab(t); setOpen(null); setPurse(false); };
  useEffect(() => go('now'), [step, live]);
  const show: Open = (id, page = 'stats') => { setOpen({ id, page }); setPurse(false); };
  const ranch = now.step === 'ranch';
  const own = open && me.horses.find((h) => h.id === open.id);
  const other = open && !own && [...view.market, ...view.table.flatMap((s) => s.horses), ...(view.sale?.lots ?? []), ...(view.field ? [...view.field.main, ...view.field.minor] : [])].find((h) => h.id === open.id);
  const back = () => setOpen(null);
  const busy = now.step === 'race' || view.over;
  const tabs: [Tab, string][] = ranch ? [['now', 'Stable'], ['market', 'Market'], ['family', 'Family'], ['rivals', 'Rivals']] : [['now', STEP_NAMES[now.step].replace('The gate', 'Gate')], ['stable', 'Stable'], ['market', 'Market'], ['rivals', 'Rivals']];
  const wants = me.horses.some((h) => h.offers.length);
  return (
    <main className="phone season">
      <header>
        <Silks color={see.color} />
        <b>{me.name}<small>{yearName(now.year)}{now.week > 0 && now.step !== 'ceremony' ? `, week ${now.week} of ${WEEKS}` : `, ${STEP_NAMES[now.step].toLowerCase()}`}{view.left !== null && <Clock left={view.left} />}</small></b>
        <span>{me.legend}<small>Legend</small></span>
        <button onClick={() => { setPurse(!purse); setOpen(null); }} aria-expanded={purse} className={me.cash < 0 ? 'owed' : ''}>{short(me.cash)}<small>Cash</small></button>
      </header>
      {see.why && <p className="why" role="alert">{see.why}.</p>}
      <section className="body" key={`${tab}${open?.id ?? ''}${purse}`}>
        {purse ? <Money view={view} /> : own ? <OwnHorse key={own.id} h={own} view={view} tell={tell} onBack={back} first={open!.page} /> : other ? <Other h={other} view={view} tell={tell} onBack={back} />
          : tab === 'now' ? <Now view={view} tell={tell} open={show} go={go} live={live} />
          : tab === 'stable' ? <Stable view={view} open={show} tell={tell} />
          : tab === 'market' ? <Market view={view} open={show} tell={tell} />
          : tab === 'family' ? <Families view={view} open={show} />
          : <Rivals view={view} open={show} />}
      </section>
      <footer>
        {!busy && !live && !open && <button className={me.ready ? 'go set' : 'go'} aria-pressed={me.ready} onClick={() => tell({ type: 'ready', on: !me.ready })}>{me.ready ? 'Ready. Tap to undo' : now.step === 'results' || now.step === 'ceremony' ? 'Carry on' : ranch ? 'Done for the week' : now.step === 'gate' ? 'To the gate' : 'Ready'}</button>}
        <nav>{tabs.map(([t, n]) => <button key={t} aria-pressed={tab === t && !purse} onClick={() => go(t)}>{n}{t === (ranch ? 'now' : 'stable') && wants && <i className="dot" />}</button>)}</nav>
      </footer>
    </main>
  );
}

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

function Now({ view, tell, open, go, live }: { view: SeasonView; tell: Tell; open: Open; go: (t: Tab) => void; live: boolean }) {
  const { me, now, cards } = view;
  if (view.over) return <><Medal view={view} title="The final standings" /><Table view={view} /></>;
  switch (now.step) {
    case 'auction': return live ? <Bidding view={view} tell={tell} /> : <Catalogue view={view} open={open} />;
    case 'ranch': return <Ranch view={view} tell={tell} open={open} go={go} />;
    case 'prep': return <Entries view={view} tell={tell} />;
    case 'gate': return <Gate view={view} tell={tell} open={open} />;
    case 'race': return <><h2>{cards.main.name}</h2><p className="say">{me.wants.main ? 'The table voted to watch. Your horse is on the TV.' : 'You have no horse in this one. Watch the TV.'}</p></>;
    case 'results': return <Results view={view} />;
    case 'ceremony': return <><Medal view={view} title={`${yearName(now.year)} is over`} /><div className="card">{view.awards.map((a) => { const [t, ...w] = a.split(': '); return <p key={a} className="kv"><span>{t}</span><b>{w.join(': ')}</b></p>; })}</div><p className="fine">Every horse turns a year older next, and rests until spring.</p></>;
  }
}

// --- The ranch ---

const HorseRow = ({ h, open, side }: { h: HorseView; open: Open; side?: React.ReactNode }) => (
  <button className="hr" onClick={() => open(h.id)}>
    <Portrait hide={h.hide} foal={h.foal} />
    <b>{h.name}{h.offers.length > 0 && <i className="dot" />}<small>{h.about}</small></b>
    <em>{side ?? <><span className={h.shape}>{h.shape}</span><small>{h.job.name === 'rest' ? 'Resting' : `${JOB_NAMES[h.job.name]}${h.job.hard ? ', hard' : ''}`}</small></>}</em>
  </button>
);

function Ranch({ view, tell, open, go }: { view: SeasonView; tell: Tell; open: Open; go: (t: Tab) => void }) {
  const { me, now, cards } = view;
  const racing = me.horses.filter((h) => h.place === 'racing'), room = me.stalls.racing - racing.length;
  const offers = me.horses.flatMap((h) => h.offers.map((o) => ({ h, o })));
  const born = me.horses.filter((h) => h.foal && h.mayName && now.week === 4);
  const mares = me.horses.filter((h) => !h.breed && h.place === 'breeding');
  return (
    <>
      <div className="week">{(['main', 'minor'] as Slot[]).map((slot) => <p key={slot}><b>{cards[slot].name}</b><span>{terms(view, slot)}</span></p>)}</div>
      {offers.map(({ h, o }) => <button key={o.from + h.id} className="note2" onClick={() => open(h.id, 'more')}>{o.name} offers {short(o.amount)} for {h.name}</button>)}
      {born.map((h) => <button key={h.id} className="note2" onClick={() => open(h.id, 'more')}>Name your new foal</button>)}
      <div className="stack">
        {racing.map((h) => <HorseRow key={h.id} h={h} open={(id) => open(id, me.onBye ? 'stats' : 'train')} />)}
        {Array.from({ length: room }, (_, i) => <button key={i} className="hr empty" onClick={() => go('market')}><b>Empty stall<small>Find a horse at the market</small></b></button>)}
      </div>
      <div className="tiles">
        <button onClick={() => go('family')}><b>Breeding</b><small>{mares.length ? `${mares.length} ${mares.length === 1 ? 'mare' : 'mares'} ready` : now.week <= 3 ? `Open until week 3` : 'Closed until next year'}</small></button>
        {me.bye !== null && !me.onBye ? <button disabled><b>Bye week</b><small>Taken in week {me.bye}</small></button>
          : now.week === WEEKS ? <button disabled><b>On your bye</b><small>One horse may still run</small></button>
          : <button aria-pressed={me.onBye} onClick={() => tell({ type: 'bye', on: !me.onBye })}><b>{me.onBye ? 'On your bye' : 'Take your bye'}</b><small>{me.onBye ? 'All rest, one may run' : 'Everyone rests, once a year'}</small></button>}
      </div>
    </>
  );
}
const terms = (v: SeasonView, slot: Slot) => {
  const c = v.cards[slot];
  return `${distanceName(c.distance).replace(' furlongs', 'f')}${c.turf ? ' turf' : ''}, ${agesName(c.ages).replace('-year-olds', 'yo').replace(' and up', '+')}, ${short(c.purse)}`;
};

function Stable({ view, open, tell }: { view: SeasonView; open: Open; tell: Tell }) {
  const { horses, stalls, name } = view.me;
  const racing = horses.filter((h) => h.place === 'racing'), rest = horses.filter((h) => h.place !== 'racing');
  return (
    <>
      <h2>Racing<em>{racing.length} of {stalls.racing} stalls</em></h2>
      <div className="stack">{racing.map((h) => <HorseRow key={h.id} h={h} open={open} side={<><span className={h.shape}>{h.shape}</span><small>{h.record}</small></>} />)}</div>
      {rest.length > 0 && <><h2>Breeding barn and field</h2><div className="stack">{rest.map((h) => <HorseRow key={h.id} h={h} open={open} side={<small>{placeOf(h)}</small>} />)}</div></>}
      <Name name={name} tell={tell} />
    </>
  );
}
const placeOf = (h: HorseView) => (h.foal ? 'Joins next year' : h.place === 'field' ? 'Waiting for a stall' : h.carrying ? 'In foal' : h.sex === 'filly' ? (h.breed ?? 'Ready to breed') : h.fee ? `Stands for ${short(h.fee)}` : 'At stud, closed');

function Families({ view, open }: { view: SeasonView; open: Open }) {
  const { me } = view;
  const mares = me.horses.filter((h) => h.sex === 'filly' && !h.foal), sires = me.horses.filter((h) => h.sex === 'colt' && h.place === 'breeding'), foals = me.horses.filter((h) => h.foal);
  const list = (title: string, side: string, hs: HorseView[]) => hs.length > 0 && <><h2>{title}<em>{side}</em></h2><div className="stack">{hs.map((h) => <HorseRow key={h.id} h={h} open={(id) => open(id, 'family')} side={h.place === 'racing' ? <small>{h.carrying ? 'In foal' : h.breed ?? 'Racing. Can breed'}</small> : <small>{placeOf(h)}</small>} />)}</div></>;
  return (
    <>
      {list('Mares', view.now.week <= 3 ? 'Breed by week 3' : 'Closed until next year', mares)}
      {list('Stallions', '3 visits each', sires)}
      {list('Foals', 'Race at 2', foals)}
      {!mares.length && <p className="say">You need a mare to breed. Fillies become mares at five, and any filly of three or more can have a foal.</p>}
      <p className="fine">Foals arrive in week 4 and belong to whoever owns the mare. Winners you bred earn extra Legend. Retire a horse from its Options page.</p>
    </>
  );
}

// --- The market ---

const SeenRow = ({ h, open, side }: { h: Seen; open: Open; side: React.ReactNode }) => (
  <button className="hr" onClick={() => open(h.id)}><Portrait hide={h.hide} foal={h.foal} /><i className={`tier t${h.tier}`}>{h.tier}</i><b>{h.name}<small>{h.about}</small></b><em>{side}</em></button>
);
const free = (view: SeasonView) => { const n = view.me.stalls.racing - view.me.horses.filter((h) => h.place === 'racing').length; return `${n} free ${n === 1 ? 'stall' : 'stalls'}`; };
function Market({ view, open, tell }: { view: SeasonView; open: Open; tell: Tell }) {
  const room = view.me.stalls.racing - view.me.horses.filter((h) => h.place === 'racing').length, broke = view.me.cash < PLAIN_PRICE && room < view.me.stalls.racing;
  if (view.now.step !== 'ranch' && view.now.step !== 'auction') return <p className="say">The sale barn opens at the ranch.</p>;
  if (view.sale?.live) return <p className="say">The sale barn opens again after the auction.</p>;
  return (
    <>
      <h2>For sale<em>{free(view)}</em></h2>
      <div className="stack">{view.market.map((h) => <SeenRow key={h.id} h={h} open={open} side={<>{short(h.price)}<small>{h.seller ?? 'Sale barn'}</small></>} />)}</div>
      <h2>A plain horse<em>Unproven, any time</em></h2>
      <div className="tiles">{([2, 3] as const).map((age) => <button key={age} disabled={room < 1 || broke} onClick={() => tell({ type: 'buyPlain', age })}><b>A {age}-year-old</b><small>{money(PLAIN_PRICE)}</small></button>)}</div>
      <p className="fine">To buy a horse that isn’t listed, find it under Rivals and make an offer.</p>
    </>
  );
}
function Other({ h, view, tell, onBack }: { h: Seen; view: SeasonView; tell: Tell; onBack: () => void }) {
  const [sure, setSure] = useState(false);
  const deal = view.market.find((m) => m.id === h.id), run = view.field?.minor.find((r) => r.id === h.id), price = view.cards.minor.claiming;
  const market = view.now.step === 'ranch' || (view.now.step === 'auction' && !view.sale?.live);
  return (
    <OtherHorse h={h} view={view} onBack={onBack}>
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
function Rivals({ view, open }: { view: SeasonView; open: Open }) {
  const others = view.table.filter((s) => s.id !== view.me.id);
  const [who, setWho] = useState<string | undefined>(others.length < 4 ? others[0]?.id : undefined);
  return (
    <>
      <div className="stack">{others.map((s) => (
        <div key={s.id}>
          <button className="rival" aria-expanded={who === s.id} onClick={() => setWho(who === s.id ? undefined : s.id)}><Silks color={s.color} /><b>{s.name}<small>{s.owner}</small></b><em>{s.legend}<small>Legend</small></em></button>
          {who === s.id && s.horses.map((h) => <SeenRow key={h.id} h={h} open={open} side={<small>{h.record}</small>} />)}
        </div>
      ))}</div>
    </>
  );
}

// --- The opening auction ---

function Catalogue({ view, open }: { view: SeasonView; open: Open }) {
  const { lots, at } = view.sale!;
  const over = at >= lots.length;
  return (
    <>
      <h2>{over ? 'How they sold' : 'Tonight’s horses'}<em>{over ? '' : free(view)}</em></h2>
      <div className="stack tight">{lots.map((l) => <SeenRow key={l.id} h={l} open={open} side={over ? <small>{l.sold ?? 'Not sold'}</small> : <>{short(l.start)}<small>Starts at</small></>} />)}</div>
      {!over && <p className="fine">Everyone bids from their phone. To make room, sell a horse under Stable.</p>}
    </>
  );
}
function Bidding({ view, tell }: { view: SeasonView; tell: Tell }) {
  const { lots, at, high, steps, next, cant, live } = view.sale!, { me } = view;
  const lot = lots[live ? at : Math.max(0, at - 1)]!;
  const top = high?.mine;
  return (
    <div className="ring">
      <p className="count">Horse {(live ? at : Math.max(0, at - 1)) + 1} of {lots.length}</p>
      <div className="lot"><Portrait hide={lot.hide} shot="body" /><b>{lot.name}</b><span>{lot.about}. {lot.style}</span><span>By {lot.sire}, out of {lot.dam}</span></div>
      <Tiers h={lot} />
      <p className="kv"><span>Rated {lot.tier}. {lot.record}</span><b>Worth about {short(lot.worth)}</b></p>
      <div className={top ? 'high mine' : 'high'}>{live ? <><small>{high ? 'High bid' : 'Opens at'}</small><strong>{money(high ? high.amount : next)}</strong><span>{high ? (top ? 'You' : high.name) : 'No bids yet'}</span></> : <><small>Sold</small><strong>{lot.sold ? lot.sold.split(', ')[1] : 'No sale'}</strong><span>{lot.sold?.split(', ')[0] ?? 'Nobody bid'}</span></>}</div>
      <div className="bids">
        <button className="go" disabled={!live || top || !!cant || me.ready} onClick={() => tell({ type: 'bid', lot: at, amount: next })}>{top ? 'You have the high bid' : cant ?? `Bid ${money(next)}`}</button>
        <div className="pick2">{steps.slice(1).map((n) => <button key={n} disabled={!live || top || !!cant || me.ready || n > me.cash} onClick={() => tell({ type: 'bid', lot: at, amount: n })}>{short(n)}</button>)}
          <button aria-pressed={me.ready} disabled={!live || top} onClick={() => tell({ type: 'ready', on: !me.ready })}>{me.ready ? 'Back in' : 'Pass'}</button></div>
      </div>
    </div>
  );
}

// --- Race week ---

function Entries({ view, tell }: { view: SeasonView; tell: Tell }) {
  const { me, cards } = view, racing = me.horses.filter((h) => h.place === 'racing');
  return (
    <>
      <p className="rain"><b>{view.rain}%</b> chance of rain</p>
      {(['main', 'minor'] as Slot[]).map((slot) => {
        const c = cards[slot];
        return (
          <div key={slot} className="card">
            <h3>{c.name}<em>Entry {money(c.purse * ENTRY)}</em></h3>
            <p className="fine">{terms(view, slot)}{c.claiming ? `. Any runner can be bought for ${short(c.claiming)}` : ''}</p>
            {racing.map((h) => h.barred[slot] ? null : <button key={h.id} className="pickh" aria-pressed={me.wants[slot] === h.id} onClick={() => tell({ type: 'enter', slot, horse: me.wants[slot] === h.id ? null : h.id })}><Portrait hide={h.hide} /><b>{h.name}<small>{`Best at ${h.best}`}</small></b><em className={h.shape}>{h.shape}</em></button>)}
            <p className="fine">{racing.filter((h) => h.barred[slot]).map((h) => `${h.name}: ${h.barred[slot]!.toLowerCase()}`).join('. ')}</p>
          </div>
        );
      })}
    </>
  );
}
function Gate({ view, tell, open }: { view: SeasonView; tell: Tell; open: Open }) {
  const { me, cards } = view;
  const [slot, setSlot] = useState<Slot>('main');
  const claiming = cards[slot].claiming;
  return (
    <>
      <div className="sky slim"><b className={view.weather!}>{weatherName(view.weather!)}</b><span>The forecast was {view.rain}% rain</span></div>
      <div className="pick2 seg">{(['main', 'minor'] as Slot[]).map((s) => <button key={s} aria-pressed={slot === s} onClick={() => setSlot(s)}>{cards[s].name.replace(/^The /, '')}</button>)}</div>
      <div className="field">{view.field![slot].map((r, i) => <button key={r.id} className={r.mine ? 'mine' : ''} onClick={() => open(r.id)}><Cloth gate={i} /><b>{r.name}</b>{r.color && <Silks color={r.color} />}<i className={`tier t${r.tier}`}>{r.tier}</i><em>{r.odds}</em></button>)}</div>
      {claiming ? <p className="fine">Any of these can be claimed for {money(claiming)}. {me.claim ? `You have a claim in for ${view.field!.minor.find((r) => r.id === me.claim)?.name}.` : 'Tap one to look it over.'}</p> : null}
      {slot === 'main' && me.wants.main && <div className="card"><h3>Ride the main race?<em>Watching shows the last half mile</em></h3><div className="pick2"><button aria-pressed={me.vote} onClick={() => tell({ type: 'vote', ride: true })}>Ride</button><button aria-pressed={!me.vote} onClick={() => tell({ type: 'vote', ride: false })}>Just watch</button></div></div>}
    </>
  );
}
function Results({ view }: { view: SeasonView }) {
  const { me, now } = view, when = `Year ${now.year}, week ${now.week}`;
  const lines = me.book.filter((l) => l.when === when), total = lines.reduce((n, l) => n + l.amount, 0);
  return (
    <>
      {view.results.map((r) => (
        <div key={r.slot} className="card">
          <h3>{view.cards[r.slot].name}</h3>
          {r.mine.map((m) => <p key={m.name} className={`mine${m.place === 1 ? ' won' : ''}`}><strong>{ordinal(m.place)}</strong><b>{m.name}<small>{m.place === 1 ? 'Winner' : m.why}</small></b></p>)}
          <ol>{r.top.map((t) => <li key={t.name}><b>{t.name}</b><span>{t.stable}</span></li>)}</ol>
        </div>
      ))}
      <div className="card"><h3>Your week<em className={total < 0 ? 'owed' : 'Peak'}>{money(total)}</em></h3>{lines.slice(0, 5).map((l, i) => <p key={i} className="kv"><span>{l.what}</span><b className={l.amount < 0 ? '' : 'Peak'}>{money(l.amount)}</b></p>)}</div>
      {view.news.filter((n) => !/ won The /.test(n)).slice(0, 3).map((n) => <p key={n} className="fine">{n}</p>)}
    </>
  );
}

// --- Year end, money ---

const Medal = ({ view, title }: { view: SeasonView; title: string }) => <div className="sky"><span>{title}</span><b>{ordinal(view.me.place)}</b><span>{view.me.legend} Legend</span></div>;
const Table = ({ view }: { view: SeasonView }) => <div className="card">{view.table.map((s, i) => <p key={s.id} className="kv"><span>{i + 1}. {s.name}</span><b>{s.legend}</b></p>)}</div>;
function Money({ view }: { view: SeasonView }) {
  const { book, cash, horses } = view.me, home = horses.filter((h) => !h.foal).length;
  return (
    <>
      <h2>Money<em className={cash < 0 ? 'owed' : ''}>{money(cash)}</em></h2>
      <div className="card">{book.length ? book.slice(0, 12).map((l, i) => <p key={i} className="kv"><span><i>{l.when.replace(/^Year \d+, /, '').replace('week ', 'Wk ').replace('auction', 'Sale')}</i>{l.what}</span><b className={l.amount < 0 ? '' : 'Peak'}>{money(l.amount)}</b></p>) : <p className="fine">Nothing spent or won yet.</p>}</div>
      <p className="fine">Keeping {home} {home === 1 ? 'horse' : 'horses'} costs {money(home * STALL_COST)} a week, plus feed.</p>
    </>
  );
}
function Name({ name, tell }: { name: string; tell: Tell }) {
  const [draft, setDraft] = useState(name);
  const same = draft.trim() === name || !draft.trim();
  return <form className="rename" onSubmit={(e) => { e.preventDefault(); tell({ type: 'name', name: draft }); }}><label>Stable name<input value={draft} maxLength={20} onChange={(e) => setDraft(e.target.value)} /></label><button disabled={same}>Save</button></form>;
}
