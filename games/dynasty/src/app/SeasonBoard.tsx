// The TV between races: thin panels round the edge, with the ranch, the sale ring or the track live behind them.
import { agesName, STEP_NAMES, WEEKS, yearName, type Slot, type Step } from '../engine/calendar';
import { ABILITIES } from '../engine/horse';
import { selling } from '../engine/market';
import { distanceName } from '../engine/track';
import { stableOf, standings } from '../engine/season';
import { weatherName } from '../engine/weather';
import { bidFor } from '../bots/stable';
import type { RaceHost } from './host';
import { ABILITY } from './HorsePage';
import { Cloth, money, short, Silks } from './pieces';
import { Clock } from './SeasonPhone';
import { seen } from './seasonView';

const NEXT: Record<Step, string> = { auction: 'Move on', ranch: 'End the week', prep: 'Close entries', gate: 'Start the races', race: '', results: 'Next week', ceremony: 'Next year' };
const DOING: Record<Step, string> = { auction: 'Looking', ranch: 'Working', prep: 'Entering', gate: 'Looking', race: '', results: 'Reading', ceremony: 'Reading' };

export function SeasonBoard({ host }: { host: RaceHost }) {
  const st = host.season!, { year, week, step } = st.now;
  const live = selling(st) || !!host.sold;
  const sub = st.over ? 'Final standings' : step === 'auction' ? 'Opening auction' : step === 'ceremony' ? 'Year end' : STEP_NAMES[step];
  return (
    <div className="board">
      {live ? <Ring host={host} /> : (
        <>
          <header className="panel title yr">
            <b>{yearName(year)}{week > 0 && step !== 'ceremony' ? `, week ${week}` : ''}</b>
            <span>{sub}{host.left !== null && (host.held ? <time>Paused</time> : <Clock left={host.left} />)}</span>
            <ol>{Array.from({ length: WEEKS }, (_, i) => <li key={i} className={step === 'ceremony' || i + 1 < week ? 'done' : i + 1 === week ? 'on' : ''} />)}</ol>
          </header>
          {host.left !== null && host.left <= 60 && !host.held && <div className="call minute" role="status">One minute left</div>}
          {step === 'ranch' && host.featured && <div className="panel where"><Silks color={stableOf(st, host.featured)!.color} />{stableOf(st, host.featured)!.name}</div>}
          {step === 'gate' && <div className="panel where big"><b className={st.weather}>{weatherName(st.weather)}</b></div>}
          <Legend host={host} />
          {step === 'gate' ? <><Field host={host} slot="main" /><Field host={host} slot="minor" /></> : step === 'results' ? <><Finish host={host} slot="main" /><Finish host={host} slot="minor" /></> : <Bulletin host={host} />}
          <Office host={host} />
        </>
      )}
    </div>
  );
}

function Legend({ host }: { host: RaceHost }) {
  const st = host.season!;
  return (
    <section className="panel stand">
      <h2>Legend</h2>
      {standings(st).map((s) => <div key={s.id} className="bd"><Silks color={s.color} /><span>{s.name}</span><b>{s.legend}</b></div>)}
    </section>
  );
}

/** What matters right now, bottom left. */
function Bulletin({ host }: { host: RaceHost }) {
  const st = host.season!, { step } = st.now;
  if (step === 'auction') {
    const over = st.sale.at >= st.sale.lots.length;
    return (
      <section className="panel news cat">
        <h2>{over ? 'How they sold' : 'Tonight’s horses'}</h2>
        {st.sale.lots.map((l, i) => { const h = seen(st, st.horses[l.horse]!); return <div key={l.horse} className={!over && i === host.eyed ? 'bd top' : 'bd'}><i className={`tier t${h.tier}`}>{h.tier}</i><b>{h.name}</b><span>{h.about}</span><em>{over ? (l.sold ? `${stableOf(st, l.sold.to)!.name}, ${short(l.sold.for)}` : 'Not sold') : `From ${short(l.start)}`}</em></div>; })}
      </section>
    );
  }
  if (step === 'ceremony') return <section className="panel news"><h2>The awards</h2>{st.awards.map((a) => { const [t, ...w] = a.split(': '); return <p key={a}><span>{t}</span><b>{w.join(': ')}</b></p>; })}</section>;
  return (
    <section className="panel news">
      <h2>This week{step === 'prep' && <em>{st.rain}% chance of rain</em>}</h2>
      {(['main', 'minor'] as Slot[]).map((slot) => { const c = host.cards()[slot]; return <p key={slot}><b>{c.name}</b><span>{distanceName(c.distance)}{c.turf ? ' on turf' : ''}, {agesName(c.ages)}, {short(c.purse)}{c.claiming ? `, claiming for ${short(c.claiming)}` : ''}</span></p>; })}
      {step === 'ranch' && st.news.filter((n) => !/ won The /.test(n)).slice(0, 2).map((n) => <p key={n} className="item">{n}</p>)}
    </section>
  );
}

/** Who the table is waiting for, and the TV's own buttons. */
function Office({ host }: { host: RaceHost }) {
  const st = host.season!, { step, year } = st.now;
  const people = st.stables.filter((s) => !s.cpu);
  return (
    <section className="panel office">
      <div className="who">
        {people.map((s) => { const here = host.seats.find((x) => x.id === s.id)?.here, ok = st.ready.includes(s.id); return <div key={s.id} className={ok ? 'ok' : ''}><Silks color={s.color} /><b>{s.owner}<span>{!here ? 'Away' : ok ? 'Ready' : DOING[step]}</span></b></div>; })}
      </div>
      <footer>
        {host.left !== null && <button className="plain" onClick={() => host.hold(!host.held)}>{host.held ? 'Start the clock' : 'Pause the clock'}</button>}
        <button className="plain" onClick={() => host.leaveSeason()}>Save and leave</button>
        {st.over ? <button className="go" onClick={() => host.manage({ type: 'playOn' })}>Play ten more years</button> : <button className="go" onClick={() => host.moveOn()}>{step === 'auction' ? (st.sale.at < 0 ? 'Open the sale' : 'Start the season') : step === 'ceremony' && year >= st.years ? 'Finish the game' : step === 'results' && st.now.week === WEEKS ? 'Year end' : NEXT[step]}</button>}
      </footer>
    </section>
  );
}

function Field({ host, slot }: { host: RaceHost; slot: Slot }) {
  const st = host.season!, c = host.cards()[slot];
  return (
    <section className={`panel card8 ${slot}`}>
      <h2>{c.name}<em>{short(c.purse)}</em></h2>
      {st.field[slot].map((id, i) => { const h = st.horses[id]!, s = stableOf(st, h.owner); return <div key={id} className={s && !s.cpu ? 'bd top' : 'bd'}><Cloth gate={i} /><span>{h.life.name}</span>{s && <Silks color={s.color} />}<em>{st.odds[slot][i]}</em></div>; })}
    </section>
  );
}
function Finish({ host, slot }: { host: RaceHost; slot: Slot }) {
  const st = host.season!, c = host.cards()[slot];
  return (
    <section className={`panel card8 ${slot}`}>
      <h2>{c.name}<em>{short(c.purse)}</em></h2>
      {st.finish[slot]!.map((id, i) => { const s = stableOf(st, st.horses[id]?.owner ?? null); return <div key={id} className={s && !s.cpu ? 'bd top' : 'bd'}><i>{i + 1}</i><Cloth gate={st.field[slot].indexOf(id)} /><span>{st.tree[id]?.name}</span>{s && <Silks color={s.color} />}</div>; })}
    </section>
  );
}

/** The sale ring, one horse at a time. */
function Ring({ host }: { host: RaceHost }) {
  const st = host.season!, { lots, high } = st.sale;
  const at = host.sold ? host.sold.at : st.sale.at, lot = lots[at]!, h = seen(st, st.horses[lot.horse]!);
  const best = host.sold ? { stable: host.sold.to, amount: host.sold.for } : high;
  const who = stableOf(st, best?.stable ?? null);
  const full = high ? 7 : 13;
  return (
    <>
      <header className="panel title lotname"><b>{h.name}</b><span>{h.about}. {h.style}. By {h.sire}, out of {h.dam}.</span></header>
      <section className="panel sheet">{ABILITIES.map((k) => <div key={k}><b className={`t${h.tiers[k]}`}>{h.tiers[k]}</b>{ABILITY[k]}</div>)}<p>Rated {h.tier} for its age. {h.record}. Worth about {money(h.worth)}.</p></section>
      <section className="panel bid">
        <h2>Horse {at + 1} of {lots.length}</h2>
        <div className="hi"><div className="dim">{host.sold ? (who ? 'Sold' : 'No sale at') : best ? 'High bid' : 'Opening bid'}</div><div className="amount">{short(best?.amount || lot.start)}</div><div className="who">{who ? who.name : host.sold ? 'It goes home' : 'Who will start it?'}</div></div>
        <div className="time"><i style={{ width: `${host.sold ? 0 : Math.max(0, Math.min(1, host.lot / full)) * 100}%` }} /></div>
        <div className="bidders">{st.stables.map((s) => {
          const top = who?.id === s.id, out = s.cpu ? !host.sold && !top && bidFor(st, s.id) === null : st.ready.includes(s.id);
          return <div key={s.id} className={`bd${top ? ' top' : ''}${out ? ' out' : ''}`}><Silks color={s.color} /><span>{s.name}</span><em>{top ? (host.sold ? 'Bought it' : 'High bid') : lot.seller === s.id ? 'Selling' : out ? 'Out' : 'In'}</em></div>;
        })}</div>
        <button className="plain" onClick={() => host.hold(!host.held)}>{host.held ? 'Go on with the sale' : 'Pause the sale'}</button>
      </section>
    </>
  );
}
