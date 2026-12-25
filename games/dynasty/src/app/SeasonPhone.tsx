// The phone between races: your stable, this week's entries, the money book and the rivals.
import { useEffect, useState } from 'react';
import { agesName, ENTRY, STEP_NAMES, WEEKS, yearName, type Slot } from '../engine/calendar';
import { ABILITIES } from '../engine/horse';
import { JOB_NAMES, JOBS, PLAIN_PRICE, STALL_COST } from '../engine/season';
import { distanceName } from '../engine/track';
import type { Say, See } from './host';
import { money, ordinal, Silks } from './pieces';
import type { HorseView, SeasonView } from './seasonView';

type Ask = Extract<Say, { k: 'season' }>['ask'];
type Tab = 'now' | 'stable' | 'rivals' | 'money';
const SHORT = { speed: 'Speed', accel: 'Accel', stamina: 'Stamina', strength: 'Strength', heart: 'Heart' };

export function SeasonPhone({ see, say }: { see: Extract<See, { phase: 'season' }>; say: (s: Say) => void }) {
  const { view } = see;
  const { me, now } = view;
  const [tab, setTab] = useState<Tab>('now');
  const ask = (a: Ask) => say({ k: 'season', ask: a });
  const step = `${now.year}.${now.week}.${now.step}`;
  useEffect(() => { setTab('now'); scrollTo(0, 0); }, [step]);
  const busy = now.step === 'race' || view.over;
  return (
    <main className="phone season">
      <header>
        <b>{yearName(now.year)}{now.week > 0 && now.step !== 'ceremony' ? `, week ${now.week}` : ''}</b>
        <span>{STEP_NAMES[now.step]}{view.left !== null && <Clock left={view.left} />}</span>
      </header>
      <div className="purse"><Silks color={see.color} /><b>{me.name}</b><span><strong className={me.cash < 0 ? 'owed' : ''}>{money(me.cash)}</strong>{ordinal(me.place)}, {me.legend} Legend</span></div>
      {see.why && <p className="why" role="alert">{see.why}.</p>}
      {tab === 'now' && <Now view={view} ask={ask} />}
      {tab === 'stable' && <section>
        <Name name={me.name} ask={ask} />
        <h2>Horses, {me.horses.filter((h) => !h.retired).length} of {me.stalls.racing} racing stalls</h2>
        {me.horses.map((h) => <HorseCard key={h.id} h={h}>{(now.step === 'ranch' || now.step === 'auction') && <Fate h={h} ask={ask} ranch={now.step === 'ranch'} />}</HorseCard>)}
      </section>}
      {tab === 'rivals' && <section>
        {view.table.filter((s) => s.id !== me.id).map((s) => (
          <div key={s.id} className="rival">
            <h2><Silks color={s.color} />{s.name}<em>{s.legend} Legend</em></h2>
            {s.horses.map((h) => <div key={h.name} className="entry"><i className={`tier ${h.tier}`}>{h.tier}</i><b>{h.name}<small>{h.about}. {h.record}</small></b></div>)}
          </div>
        ))}
        <p className="tip">A horse’s letter runs from S down to F, and compares it with others its age.</p>
      </section>}
      {tab === 'money' && <section>
        <h2>Money</h2>
        {me.book.length ? me.book.map((l, i) => <div key={i} className="cash"><b>{l.what}<small>{l.when}</small></b><em className={l.amount < 0 ? 'owed' : ''}>{money(l.amount)}</em></div>) : <p className="tip">Nothing spent or won yet.</p>}
        <p className="tip">Each horse costs {money(STALL_COST)} a week to keep.</p>
      </section>}
      <footer>
        {!busy && <button className={me.ready ? 'go set' : 'go'} aria-pressed={me.ready} onClick={() => ask({ type: 'ready', on: !me.ready })}>{me.ready ? 'Ready. Tap to undo' : now.step === 'results' || now.step === 'ceremony' ? 'Carry on' : 'Ready'}</button>}
        <nav>{([['now', STEP_NAMES[now.step]], ['stable', 'Stable'], ['rivals', 'Rivals'], ['money', 'Money']] as [Tab, string][]).map(([t, n]) => <button key={t} aria-pressed={tab === t} onClick={() => { setTab(t); scrollTo(0, 0); }}>{n}</button>)}</nav>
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

function Now({ view, ask }: { view: SeasonView; ask: (a: Ask) => void }) {
  const { me, now, cards } = view;
  const racing = me.horses.filter((h) => !h.retired);
  const room = me.stalls.racing - racing.length;
  if (view.over) return <section><h2>The final standings</h2><p className="tip">You finished {ordinal(me.place)} with {me.legend} Legend. The TV can play on from here.</p></section>;
  if (now.step === 'auction') return (
    <section>
      <h2>Before the season</h2>
      <p className="tip">The auction isn’t built yet. For now the sale barn has plain, unproven horses at one price. You have {room} free {room === 1 ? 'stall' : 'stalls'}.</p>
      <Barn view={view} ask={ask} room={room} />
      {racing.map((h) => <HorseCard key={h.id} h={h} />)}
    </section>
  );
  if (now.step === 'ranch') return (
    <section>
      <div className="week">
        {(['main', 'minor'] as Slot[]).map((slot) => <p key={slot}><b>{cards[slot].name}</b>{terms(view, slot)}</p>)}
      </div>
      <h2>This week’s work</h2>
      {me.onBye && <p className="tip">Your stable is on its bye. Every horse rests.</p>}
      {racing.map((h) => (
        <HorseCard key={h.id} h={h} brief>
          {!me.onBye && <div className="jobs">
            {JOBS.map((j) => <button key={j} aria-pressed={h.job.name === j} onClick={() => ask({ type: 'job', horse: h.id, job: { name: j, hard: h.job.hard } })}>{JOB_NAMES[j]}</button>)}
            {h.job.name !== 'rest' && <button className="hard" aria-pressed={h.job.hard} onClick={() => ask({ type: 'job', horse: h.id, job: { name: h.job.name, hard: !h.job.hard } })}>{h.job.hard ? 'Hard: tires it' : 'Light: tap for hard'}</button>}
          </div>}
        </HorseCard>
      ))}
      <h2>Bye week</h2>
      {me.bye !== null && !me.onBye ? <p className="tip">You took this year’s bye in week {me.bye}.</p> : now.week === WEEKS ? <p className="tip">You saved your bye until the end, so it falls this week. You may still enter one horse.</p> : (
        <><p className="tip">Once a year the whole stable can rest. You may still enter one horse that week.</p>
          <button className="plain" aria-pressed={me.onBye} onClick={() => ask({ type: 'bye', on: !me.onBye })}>{me.onBye ? 'Cancel the bye' : 'Take the bye this week'}</button></>
      )}
      {room > 0 && <><h2>Sale barn</h2><Barn view={view} ask={ask} room={room} /></>}
    </section>
  );
  if (now.step === 'prep') return (
    <section>
      <p className="tip">Chance of rain: <b>{view.rain}%</b>. The weather comes out as the horses reach the gate.</p>
      {(['main', 'minor'] as Slot[]).map((slot) => {
        const can = racing.filter((h) => !h.barred[slot]);
        return (
          <div key={slot} className="slot">
            <h2>{cards[slot].name}</h2>
            <p className="tip">{terms(view, slot)} Entry costs {money(cards[slot].purse * ENTRY)}.</p>
            {can.map((h) => <button key={h.id} className="entry" aria-pressed={me.wants[slot] === h.id} onClick={() => ask({ type: 'enter', slot, horse: me.wants[slot] === h.id ? null : h.id })}><b>{h.name}<small>{h.about}. Best at {h.best}</small></b><em className={h.shape}>{h.shape}</em></button>)}
            {racing.filter((h) => h.barred[slot]).map((h) => <p key={h.id} className="entry out"><b>{h.name}</b><em>{h.barred[slot]}</em></p>)}
            {!racing.length && <p className="tip">You have no racehorses.</p>}
          </div>
        );
      })}
      {me.wants.main && <div className="slot">
        <h2>Ride the main race?</h2>
        <p className="tip">Everyone with a horse in it votes. If most say no, computer riders take over and the TV shows the last half mile.</p>
        <div className="two"><button className="plain" aria-pressed={me.vote} onClick={() => ask({ type: 'vote', ride: true })}>Ride it</button><button className="plain" aria-pressed={!me.vote} onClick={() => ask({ type: 'vote', ride: false })}>Just watch</button></div>
      </div>}
    </section>
  );
  if (now.step === 'race') return <section><h2>{cards.main.name}</h2><p className="tip">{me.wants.main ? 'The table voted to watch. Your horse is on the TV.' : 'You have no horse in this one. Watch the TV.'}</p></section>;
  if (now.step === 'results') return (
    <section>
      <h2>This week</h2>
      {me.book.filter((l) => l.when === `Year ${now.year}, week ${now.week}`).map((l, i) => <div key={i} className="cash"><b>{l.what}</b><em className={l.amount < 0 ? 'owed' : ''}>{money(l.amount)}</em></div>)}
      <h2>News</h2>
      {view.news.slice(0, 4).map((n) => <p key={n} className="tip">{n}</p>)}
    </section>
  );
  return <section><h2>{yearName(now.year)} is over</h2><p className="tip">You are {ordinal(me.place)} with {me.legend} Legend. Every horse turns a year older next.</p>{racing.map((h) => <HorseCard key={h.id} h={h} />)}</section>;
}

const terms = (v: SeasonView, slot: Slot) => {
  const c = v.cards[slot];
  return `${distanceName(c.distance)}${c.turf ? ' on turf' : ''}, ${agesName(c.ages)}, ${money(c.purse)} purse.`;
};

function Barn({ view, ask, room }: { view: SeasonView; ask: (a: Ask) => void; room: number }) {
  const off = room < 1 || view.me.cash < PLAIN_PRICE;
  return <div className="two">{([2, 3] as const).map((age) => <button key={age} className="plain" disabled={off} onClick={() => ask({ type: 'buyPlain', age })}>A {age}-year-old, {money(PLAIN_PRICE)}</button>)}</div>;
}

function HorseCard({ h, brief, children }: { h: HorseView; brief?: boolean; children?: React.ReactNode }) {
  return (
    <article className="horse">
      <header><b>{h.name}</b><em className={h.shape}>{h.retired ? 'Retired' : h.shape}</em></header>
      <p>{h.about}. {h.record}. Best at {h.best}.</p>
      <dl>{ABILITIES.map((k) => <div key={k}><dd>{h.abilities[k]}</dd><dt>{SHORT[k]}</dt></div>)}</dl>
      {!brief && <p>{h.ways}</p>}
      {children}
    </article>
  );
}

/** Steps that can't be taken back ask twice. */
function Fate({ h, ask, ranch }: { h: HorseView; ask: (a: Ask) => void; ranch: boolean }) {
  const [sure, setSure] = useState<string | null>(null);
  const choices: [string, string, Ask][] = [];
  if (!h.retired && !h.gelding) choices.push(['Retire to breed', 'Its racing days end for good.', { type: 'retire', horse: h.id, to: 'breeding' }]);
  if (h.colt && !h.retired && ranch) choices.push(['Geld', 'He can never have foals. He learns faster and lasts longer.', { type: 'geld', horse: h.id }]);
  choices.push(['Give away', 'It leaves your stable for good, for no money.', { type: 'retire', horse: h.id, to: 'away' }]);
  const now = choices.find((c) => c[0] === sure);
  if (now) return <div className="sure"><p>{now[1]}</p><div className="two"><button className="plain danger" onClick={() => { ask(now[2]); setSure(null); }}>{now[0]}</button><button className="plain" onClick={() => setSure(null)}>Keep as is</button></div></div>;
  return <div className="jobs">{choices.map((c) => <button key={c[0]} onClick={() => setSure(c[0])}>{c[0]}</button>)}</div>;
}

function Name({ name, ask }: { name: string; ask: (a: Ask) => void }) {
  const [draft, setDraft] = useState(name);
  const changed = draft.trim() !== name && draft.trim().length > 0;
  return <form className="rename" onSubmit={(e) => { e.preventDefault(); ask({ type: 'name', name: draft }); }}><label>Stable name<input value={draft} maxLength={20} onChange={(e) => setDraft(e.target.value)} /></label><button className="plain" disabled={!changed}>Save</button></form>;
}
