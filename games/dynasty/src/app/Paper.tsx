// The front page that opens each year, on the TV and on a phone. The paper is called The Backstretch.
import { yearName } from '../engine/calendar';
import type { RaceHost } from './host';
import { Silks } from './pieces';
import { paperView, type SeasonView } from './seasonView';

export function FrontPage({ host }: { host: RaceHost }) {
  const st = host.season!, { year } = st.now, p = paperView(st, null), people = st.stables.filter((s) => !s.cpu);
  const first = year === 1;
  return (
    <div className="front">
      <header>
        <span>January {yearName(year)}</span>
        <h1>The Backstretch</h1>
        <span>{p.final ? 'The last season' : `Season ${year} of ${st.years}`}</span>
      </header>
      <h2>{p.title}</h2>
      <section className="told">
        <p className="lead">{p.lead}</p>
        <div><small>{first ? 'How it works' : 'This year'}</small><p>{p.means}</p></div>
      </section>
      <section className={first ? 'below barns' : 'below'}>
        {first ? p.stables.map((s) => <div key={s.name}><Silks color={s.color} /><p><b>{s.name}</b>{s.owner}{s.perk && <em>{s.perk}</em>}</p></div>)
          : p.last.slice(0, 5).map(([what, who]) => <div key={what}><p><small>{what}</small><b>{who}</b></p></div>)}
      </section>
      <footer>
        <span>{people.map((s) => { const here = host.seats.find((x) => x.id === s.id)?.here, ok = st.ready.includes(s.id); return <i key={s.id} className={ok ? 'ok' : ''}><Silks color={s.color} />{s.owner}{!here ? ', away' : ok ? ', ready' : ''}</i>; })}</span>
        <button onClick={() => host.leaveSeason()}>Save and leave</button>
        <button className="go" onClick={() => host.moveOn()}>{first ? 'To the auction' : 'To Signing Day'}</button>
      </footer>
    </div>
  );
}

/** The same page, folded. */
export function Paper({ view }: { view: SeasonView }) {
  const p = view.paper!, first = view.now.year === 1;
  return (
    <div className="news1">
      <header><b>The Backstretch</b><span>January {yearName(view.now.year)}</span></header>
      <h1>{p.title}</h1>
      <p>{p.lead}</p>
      <div className="rule1"><small>{first ? 'How it works' : 'This year'}</small><p>{p.means}</p></div>
      {first ? <>
        {view.perk && <div className="rule1 perk1"><small>Your perk: {view.perk.name}</small><p>{view.perk.does}.</p></div>}
        <h2>The stables</h2>
        {p.stables.map((s) => <p key={s.name} className="who1"><Silks color={s.color} /><b>{s.name}<small>{s.owner}</small></b><span>{s.perk}</span></p>)}
      </> : <>
        <h2>Last year</h2>
        {p.last.map(([what, who]) => <p key={what} className="was1"><small>{what}</small>{who}</p>)}
      </>}
    </div>
  );
}
