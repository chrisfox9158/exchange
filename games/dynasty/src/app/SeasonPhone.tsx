// The phone between races. One slim header, one screen for the moment, and tabs for everything else.
import { useEffect, useState, type ReactNode } from 'react';
import { agesName, ENTRY, STEP_NAMES, WEEKS, yearName, type Slot } from '../engine/calendar';
import type { Avatar } from '../engine/avatar';
import { lastName } from '../engine/peopleNames';
import { distanceName, MILE, miles } from '../engine/track';
import { weatherName } from '../engine/weather';
import type { Say, See, Watch } from './host';
import { ABILITIES } from '../engine/horse';
import { MUD_SHOES, TACK } from '../engine/tack';
import { ABILITY, OwnHorse, State, Tiers, type Page } from './HorsePage';
import { Clock, free, Market, Money, Other, Rivals, SeenRow, Stable, type Open, type Tell } from './Lists';
import { Cloth, money, ordinal, short, Silks } from './pieces';
import { backdrop, Portrait, type Place } from './Portrait';
import type { SeasonView } from './seasonView';
import { Face } from './Face';
import { Paper } from './Paper';
import { Story } from './Recap';
import { PersonPage, Signings, SigningDay } from './Staff';
import { Yard } from './Yard';

type Tab = 'now' | 'stable' | 'market' | 'rivals';

type Props = { see: Extract<See, { phase: 'season' }>; say: (s: Say) => void };
/** At the ranch the phone is a map of it. Everywhere else it is the race card. */
export function SeasonPhone({ see, say }: Props) {
  const { now, over } = see.view;
  return now.step === 'ranch' && !over ? <Yard key={`${now.year}.${now.week}`} see={see} say={say} /> : <RaceWeek see={see} say={say} />;
}
function RaceWeek({ see, say }: Props) {
  const { view } = see, { me, now } = view;
  const [tab, setTab] = useState<Tab>('now');
  const [open, setOpen] = useState<{ id: string; page: Page } | null>(null);
  const [purse, setPurse] = useState(false);
  const tell: Tell = (ask) => say({ k: 'season', ask });
  const step = `${now.year}.${now.week}.${now.step}`, live = !!view.sale && view.sale.at >= 0 && view.sale.at < view.sale.lots.length;
  const go = (t: Tab) => { setTab(t); setOpen(null); setPurse(false); };
  useEffect(() => go('now'), [step, live]);
  const show: Open = (id, page = 'stats') => { setOpen({ id, page }); setPurse(false); };
  const person = open && view.people.find((p) => p.id === open.id);
  const own = open && me.horses.find((h) => h.id === open.id);
  const other = open && !own && !person && [...view.market, ...view.table.flatMap((s) => s.horses), ...(view.sale?.lots ?? []), ...(view.field ? [...view.field.main, ...view.field.minor] : [])].find((h) => h.id === open.id);
  const back = () => setOpen(null);
  const busy = now.step === 'race' || view.over;
  /** The race card is navy and gold. Everything that belongs to the ranch and its business is daylight. */
  const day = view.over || ['paper', 'signing', 'signed', 'auction'].includes(now.step), page = own || other || person;
  const tabs: [Tab, string][] = [['now', STEP_NAMES[now.step].replace('The gate', 'Gate').replace('Signing Day', 'Signing').replace('The paper', 'Paper')], ['stable', 'Stable'], ['market', 'Market'], ['rivals', 'Rivals']];
  const wants = me.horses.some((h) => h.offers.length);
  return (
    <main className={day || purse || page || tab !== 'now' ? `phone season yard${page ? '' : ' listed'}` : 'phone season'}>
      {!page && <header>
        <Silks color={see.color} />
        <b>{me.name}<small>{yearName(now.year)}{now.week > 0 && now.step !== 'ceremony' ? `, week ${now.week} of ${WEEKS}` : `, ${STEP_NAMES[now.step].toLowerCase()}`}{view.left !== null && <Clock left={view.left} />}</small></b>
        <span>{me.legend}<small>Legend</small></span>
        <button onClick={() => { setPurse(!purse); setOpen(null); }} aria-expanded={purse} className={me.cash < 0 ? 'owed' : ''}>{short(me.cash)}<small>Cash</small></button>
      </header>}
      {see.why && <p className="why" role="alert">{see.why}.</p>}
      <section className="body" key={`${tab}${open?.id ?? ''}${purse}`}>
        {purse ? <div className="pane flat"><Money view={view} /></div> : own ? <OwnHorse key={own.id} h={own} view={view} tell={tell} onBack={back} first={open!.page} /> : person ? <PersonPage p={person} view={view} tell={tell} onBack={back} flat /> : other ? <Other h={other} view={view} tell={tell} onBack={back} />
          : tab === 'now' ? (now.step === 'race' && see.watch ? <Watching view={view} watch={see.watch} /> : <Now view={view} tell={tell} open={show} live={live} />)
          : tab === 'stable' ? <div className="pane flat"><Stable view={view} open={show} tell={tell} /></div>
          : tab === 'market' ? <div className="pane flat"><Market view={view} open={show} tell={tell} /></div>
          : <div className="pane flat"><Rivals view={view} open={show} /></div>}
      </section>
      <footer>
        {!busy && !live && !open && <button className={me.ready ? 'go set' : 'go'} aria-pressed={me.ready} onClick={() => tell({ type: 'ready', on: !me.ready })}>{me.ready ? 'Ready. Tap to undo' : now.step === 'signing' ? 'My offers are in' : now.step === 'results' || now.step === 'ceremony' || now.step === 'signed' || now.step === 'paper' ? 'Carry on' : now.step === 'gate' ? 'To the gate' : 'Ready'}</button>}
        <nav>{tabs.map(([t, n]) => <button key={t} aria-pressed={tab === t && !purse} onClick={() => go(t)}>{n}{t === 'stable' && wants && <i className="dot" />}</button>)}</nav>
      </footer>
    </main>
  );
}

function Now({ view, tell, open, live }: { view: SeasonView; tell: Tell; open: Open; live: boolean }) {
  const { now } = view;
  if (view.over) return <Story view={view} />;
  switch (now.step) {
    case 'auction': return live ? <Bidding view={view} tell={tell} /> : <Catalogue view={view} open={open} />;
    case 'paper': return <Paper view={view} />;
    case 'signing': return <SigningDay view={view} open={open} />;
    case 'signed': return <Signings view={view} />;
    case 'ranch': return null; // Yard.tsx
    case 'prep': return <Entries view={view} tell={tell} />;
    case 'gate': return <Gate view={view} tell={tell} open={open} />;
    case 'race': return null; // Watching, below
    case 'results': return <Results view={view} />;
    case 'ceremony': return <><Medal view={view} title={`${yearName(now.year)} is over`} /><div className="card">{view.awards.map((a) => { const [t, ...w] = a.split(': '); return <p key={a} className="kv"><span>{t}</span><b>{w.join(': ')}</b></p>; })}</div>{view.report.slice(0, 2).map((r) => <p key={r.says} className={r.bad ? 'say Tired' : 'fine'}>{r.says}</p>)}{view.tax > 0 && <p className="say">You made {money(view.made)} this year. Tax on it is {money(view.tax)}.</p>}<p className="fine">Every horse turns a year older next, and rests until spring.</p></>;
  }
}

export const names = (all: string[]) => (all.length < 2 ? all.join('') : `${all.slice(0, -1).join(', ')} and ${all[all.length - 1]}`);
export const terms = (v: SeasonView, slot: Slot) => {
  const c = v.cards[slot];
  return `${distanceName(c.distance).replace(' furlongs', 'f')}${c.turf ? ' turf' : ''}, ${agesName(c.ages).replace('-year-olds', 'yo').replace(' and up', '+')}, ${short(c.purse)}`;
};

/** A picture across the top of a page that has no way back. */
const Banner = ({ place, children }: { place: Place; children?: ReactNode }) => <div className="scene" style={{ backgroundImage: `url(${backdrop(place)})` }}>{children}</div>;

// --- The opening auction ---

function Catalogue({ view, open }: { view: SeasonView; open: Open }) {
  const { lots, at } = view.sale!;
  const over = at >= lots.length;
  return (
    <>
      <Banner place="ring" />
      <div className="pane">
      <h1>{over ? 'How they sold' : 'Tonight’s horses'}<em>{over ? '' : free(view)}</em></h1>
      <div className="stack tight">{lots.map((l) => <SeenRow key={l.id} h={l} open={open} side={over ? <small>{l.sold ?? 'Not sold'}</small> : <>{short(l.start)}<small>Starts at</small></>} />)}</div>
      {!over && <p className="fine">Everyone bids from their phone. Tap a horse to have it scouted first. To make room, sell one under Stable.</p>}
      </div>
    </>
  );
}
function Bidding({ view, tell }: { view: SeasonView; tell: Tell }) {
  const { lots, at, high, steps, next, cant, live } = view.sale!, { me } = view;
  const lot = lots[live ? at : Math.max(0, at - 1)]!;
  const top = high?.mine;
  return (
    <>
      <Banner place="ring"><Portrait hide={lot.hide} shot="body" /><span className="count">{(live ? at : Math.max(0, at - 1)) + 1} of {lots.length}</span></Banner>
      <div className="pane ring">
      <h1>{lot.name}<em>Rated {lot.tier}</em></h1>
      <p className="sub">{lot.about}. {lot.style}. By {lot.sire}, out of {lot.dam}</p>
      {lot.report ? <><div className="tiers known">{ABILITIES.map((k) => <div key={k}><b>{lot.report!.now[k]}</b><span>{k === 'accel' ? 'Accel' : ABILITY[k]}</span></div>)}</div>{lot.report.prime && <p className="kv"><span>{lot.report.prime} at its best</span><b>{lot.report.temper}, {lot.report.mud.toLowerCase()}</b></p>}</> : <Tiers h={lot} />}
      <p className="kv"><span>{lot.record}</span><b>Worth about {short(lot.worth)}</b></p>
      <div className={top ? 'high mine' : 'high'}>{live ? <><small>{high ? 'High bid' : 'Opens at'}</small><strong>{money(high ? high.amount : next)}</strong><span>{high ? (top ? 'You' : high.name) : 'No bids yet'}</span></> : <><small>{lot.sold ? 'Sold' : 'Hammer down'}</small><strong>{lot.sold ? lot.sold.split(', ')[1] : 'No sale'}</strong><span>{lot.sold?.split(', ')[0] ?? 'Nobody bid'}</span></>}</div>
      <div className="bids">
        <button className="main" disabled={!live || top || !!cant || me.ready} onClick={() => tell({ type: 'bid', lot: at, amount: next })}>{top ? 'You have the high bid' : cant ?? `Bid ${money(next)}`}</button>
        <div className="pick2">{steps.slice(1).map((n) => <button key={n} disabled={!live || top || !!cant || me.ready || n > me.cash} onClick={() => tell({ type: 'bid', lot: at, amount: n })}>{short(n)}</button>)}
          <button aria-pressed={me.ready} disabled={!live || top} onClick={() => tell({ type: 'ready', on: !me.ready })}>{me.ready ? 'Back in' : 'Pass'}</button></div>
      </div>
      </div>
    </>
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
            {racing.map((h) => h.barred[slot] ? null : <button key={h.id} className="pickh" aria-pressed={me.wants[slot] === h.id} onClick={() => tell({ type: 'enter', slot, horse: me.wants[slot] === h.id ? null : h.id })}><Portrait hide={h.hide} /><b>{h.name}<small>{`Best at ${h.best}${h.tack ? `. ${TACK[h.tack].name}` : ''}`}</small></b><State h={h} /></button>)}
            {racing.some((h) => h.id === me.wants[slot] && h.legs === 2) && <p className="fine Tired">Racing it very sore risks a bad injury, and the track vet may not let it run.</p>}
            <p className="fine">{racing.filter((h) => h.barred[slot]).map((h) => `${h.name}: ${h.barred[slot]!.toLowerCase()}`).join('. ')}</p>
            {view.rides[slot] && <Rider view={view} slot={slot} tell={tell} />}
          </div>
        );
      })}
    </>
  );
}
/** Who takes the ride, and one tap to change your mind about it. */
function Rider({ view: { rides, me }, slot, tell }: { view: SeasonView; slot: Slot; tell: Tell }) {
  const r = rides[slot]!, both = !!rides.main && !!rides.minor && (rides.main.hired || rides.minor.hired);
  return <p className="rideby"><span><b>{r.name}</b>{r.hired ? ` rides it at ${r.skill}` : `, skill ${r.skill}`}{r.why && <small>{r.why[0]!.toUpperCase() + r.why.slice(1)}</small>}</span>{both && slot === 'main' && <button onClick={() => tell({ type: 'switch', on: !me.switched })}>Swap riders</button>}</p>;
}
/** Both races as they run, for a phone that isn't riding. It opens on the one your horse is in. */
function Watching({ view, watch }: { view: SeasonView; watch: Watch }) {
  const { me, cards } = view;
  const [slot, setSlot] = useState<Slot>(!me.wants.main && me.wants.minor ? 'minor' : 'main');
  const field = view.field![slot], order = watch.order[slot];
  const at = order.findIndex(([g]) => field[g]!.mine), home = order[0]![1] === 'Won';
  return (
    <>
      <div className="pick2 seg">{(['main', 'minor'] as Slot[]).map((s) => <button key={s} aria-pressed={slot === s} onClick={() => setSlot(s)}>{cards[s].name.replace(/^The /, '')}</button>)}</div>
      <p className="call1"><b>{home ? 'Finished' : slot === 'main' && watch.togo > MILE / 32 ? `${miles(watch.togo)} to go` : 'Running'}</b><span>{at < 0 ? 'You have no horse in this one' : `${field[order[at]![0]]!.name} is ${ordinal(at + 1)}`}</span></p>
      <div className="field run">{order.map(([g, back], i) => { const r = field[g]!; return <p key={r.id} className={r.mine ? 'mine' : ''}><i>{i + 1}</i><Cloth gate={g} /><b>{r.name}</b>{r.color && <Silks color={r.color} />}<small>{r.odds}</small><em>{back}</em></p>; })}</div>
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
      {view.scratched.map((n) => <p key={n} className="say">The track vet wouldn’t let {n} run.</p>)}
      <div className="pick2 seg">{(['main', 'minor'] as Slot[]).map((s) => <button key={s} aria-pressed={slot === s} onClick={() => setSlot(s)}>{cards[s].name.replace(/^The /, '')}</button>)}</div>
      <div className="field">{view.field![slot].map((r, i) => <button key={r.id} className={r.mine ? 'mine' : ''} onClick={() => open(r.id)}><Cloth gate={i} /><b>{r.name}<small>{r.rider.length > 13 ? lastName(r.rider) : r.rider}</small></b>{r.color && <Silks color={r.color} />}<i className={`tier t${r.tier}`}>{r.tier}</i><em>{r.odds}</em></button>)}</div>
      {view.shoes.filter((x) => x.slot === slot).map((x) => <div key={x.id} className="card shoes"><button className="pickh" aria-pressed={x.on} disabled={!x.on && me.cash < MUD_SHOES} onClick={() => tell({ type: 'shoes', horse: x.id, on: !x.on })}><b>Mud shoes for {x.name}<small>20% less of the mud, but hard on its legs</small></b><em>{x.on ? 'On' : money(MUD_SHOES)}</em></button></div>)}
      {claiming ? <p className="fine">Any of these can be claimed for {money(claiming)}. {me.claim ? `You have a claim in for ${view.field!.minor.find((r) => r.id === me.claim)?.name}.` : 'Tap one to look it over.'}</p> : null}
      {slot === 'main' && me.wants.main && <div className="card"><h3>Ride the main race?<em>Watching shows the last half mile</em></h3><div className="pick2"><button aria-pressed={me.vote} onClick={() => tell({ type: 'vote', ride: true })}>Ride</button><button aria-pressed={!me.vote} onClick={() => tell({ type: 'vote', ride: false })}>Just watch</button></div></div>}
    </>
  );
}
function Results({ view }: { view: SeasonView }) {
  const { me, now } = view, when = `Year ${now.year}, week ${now.week}`;
  const total = me.book.filter((l) => l.when === when).reduce((n, l) => n + l.amount, 0);
  // Open on the race your horse did best in.
  const best = [...view.results].filter((r) => r.mine.length).sort((a, b) => a.mine[0]!.place - b.mine[0]!.place)[0];
  const [slot, setSlot] = useState<Slot>(best?.slot ?? 'main');
  const { winner: w, mine: [m], top } = view.results.find((r) => r.slot === slot)!;
  const face = (role: 'owner' | 'jockey' | 'trainer', p: { id: string; name: string; look?: Avatar }) => <figure><Face p={{ ...p, role }} color={w!.owner?.color} /><figcaption><small>{role[0]!.toUpperCase() + role.slice(1)}</small>{lastName(p.name)}</figcaption></figure>;
  const slip = (what: string, n: number) => <p className="kv"><span>{what}</span><b>{money(n)}</b></p>;
  return (
    <>
      <div className="pick2 seg top">{(['main', 'minor'] as Slot[]).map((s) => <button key={s} aria-pressed={slot === s} onClick={() => setSlot(s)}>{view.cards[s].name.replace(/^The /, '')}</button>)}</div>
      {w && <div className="card crown"><div><Portrait hide={w.hide} /><b><small>Winner</small>{w.name}<small>{w.owner?.stable ?? 'A little-known barn'}</small></b><em>{short(w.won)}</em></div>
        <div className="trio">{w.owner && face('owner', { id: '', name: w.owner.name, look: w.owner.look })}{face('jockey', w.rider)}{w.trainer && face('trainer', w.trainer)}</div></div>}
      {m ? <div className="card slip">
        <p className={`mine${m.place === 1 ? ' won' : ''}`}><strong>{ordinal(m.place)}</strong><b>{m.name}<small>{[m.why, m.legend && `${m.legend} Legend`].filter(Boolean).join('. ')}</small></b></p>
        {m.won > 0 ? <>{slip('Purse', m.won)}{m.rider.cut > 0 && slip(`Jockey, ${m.rider.name}`, -m.rider.cut)}{m.trainer && slip(`Trainer, ${m.trainer.name}`, -m.trainer.cut)}{slip('Entry fee', -m.entry)}<p className="kv sum"><span>You keep</span><b className={m.kept < m.entry ? 'owed' : 'Peak'}>{money(m.kept - m.entry)}</b></p></> : <p className="kv sum"><span>No prize. The entry fee was</span><b>{money(m.entry)}</b></p>}
      </div> : <p className="say">You had no horse in this one.</p>}
      <div className="card"><ol>{top.map((t, i) => <li key={t.name}><b>{ordinal(i + 2)}. {t.name}</b><span>{t.stable}</span></li>)}</ol></div>
      <div className="card"><p className="kv"><span>Your whole week, after upkeep and feed</span><b className={total < 0 ? 'owed' : 'Peak'}>{money(total)}</b></p></div>
      {view.sampled.length > 0 && <p className="fine">The stewards took samples from {names(view.sampled)}. Results come next week.</p>}
      {view.news.filter((n) => !/ won The /.test(n)).slice(0, 2).map((n) => <p key={n} className="fine">{n}</p>)}
    </>
  );
}

// --- Year end, money ---

const Medal = ({ view, title }: { view: SeasonView; title: string }) => <div className="sky"><span>{title}</span><b>{ordinal(view.me.place)}</b><span>{view.me.legend} Legend</span></div>;
