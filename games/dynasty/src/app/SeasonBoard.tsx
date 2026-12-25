// The TV between races: the calendar, the standings and what the table is waiting for.
import { agesName, CARDS, STEP_NAMES, WEEKS, yearName, type Slot, type Step } from '../engine/calendar';
import { meeting } from '../engine/circuit';
import { distanceName } from '../engine/track';
import { standings } from '../engine/season';
import type { RaceHost } from './host';
import { money, Silks } from './pieces';
import { Clock } from './SeasonPhone';

const STEPS: Step[] = ['ranch', 'prep', 'race', 'results'];
const HINTS: Record<Step, string> = {
  auction: 'Fill your stalls on your phone, then press Ready.',
  ranch: 'Set each horse’s work on your phone, then press Ready.',
  prep: 'Enter your horses, vote on riding, then press Ready.',
  race: 'The horses are at the gate.',
  results: 'Your phone shows what you won.',
  ceremony: 'The year is done. Every horse turns a year older next.',
};

export function SeasonBoard({ host }: { host: RaceHost }) {
  const st = host.season!;
  const { year, week, step } = st.now;
  const table = standings(st);
  const waiting = table.filter((s) => !s.cpu && !st.ready.includes(s.id) && host.seats.find((x) => x.id === s.id)?.here);
  const people = host.seats.filter((s) => s.here).length;
  return (
    <div className="board">
      <header className="panel title">
        <b>{yearName(year)}</b>
        <span>Year {year} of {st.years}</span>
      </header>
      <ol className="panel weeks">
        {CARDS.map((c, i) => (
          <li key={c.main.name} className={i + 1 === week && step !== 'ceremony' ? 'on' : i + 1 < week || step === 'ceremony' ? 'done' : ''}>
            <small>Week {i + 1}</small><b>{c.main.name.replace(/^The /, '')}</b><span>{agesName(c.main.ages)}</span>
          </li>
        ))}
      </ol>
      <section className="panel stand">
        <h2>{st.over ? 'Final standings' : 'Standings'}</h2>
        {table.map((s, i) => (
          <div key={s.id} className="stable"><i>{i + 1}</i><Silks color={s.color} /><b>{s.name}<small>{s.cpu ? 'Computer' : s.owner}</small></b><em>{s.legend}</em>{!s.cpu && <u className={st.ready.includes(s.id) ? 'yes' : ''}>{st.ready.includes(s.id) ? 'Ready' : host.seats.find((x) => x.id === s.id)?.here ? '' : 'Away'}</u>}</div>
        ))}
        <p>Legend wins the game.</p>
      </section>
      <section className="panel now">
        <h2>{st.over ? 'The season books are closed' : step === 'auction' ? 'Before the season' : step === 'ceremony' ? 'Year end' : `Week ${week} at ${meeting(CARDS[week - 1]!.main.track).track}`}{host.left !== null && (host.held ? <time>Paused</time> : <Clock left={host.left} />)}</h2>
        {STEPS.includes(step) && <ol className="steps">{STEPS.map((s) => <li key={s} className={s === step ? 'on' : STEPS.indexOf(s) < STEPS.indexOf(step) ? 'done' : ''}>{STEP_NAMES[s]}</li>)}</ol>}
        {week > 0 && step !== 'ceremony' && (['main', 'minor'] as Slot[]).map((slot) => {
          const c = CARDS[week - 1]![slot], won = step === 'results' ? st.finish[slot] : null;
          return (
            <div key={slot} className="bill">
              <b>{c.name}</b><span>{distanceName(c.distance)}{c.turf ? ' on turf' : ''}, {agesName(c.ages)}, {money(c.purse)}</span>
              {won && <p>{won.slice(0, 3).map((id, i) => <span key={id}><i>{i + 1}</i>{st.horses[id]?.life.name}<small>{table.find((s) => s.id === st.horses[id]?.owner)?.name ?? ''}</small></span>)}</p>}
            </div>
          );
        })}
        {step === 'prep' && <p className="hint">Chance of rain: {st.rain}%</p>}
        {(step === 'ceremony' || step === 'auction') && st.news.slice(0, 5).map((n) => <p key={n} className="hint">{n}</p>)}
        <p className="hint">{HINTS[step]}{waiting.length > 0 && waiting.length < people ? ` Waiting for ${waiting.map((s) => s.owner).join(', ')}.` : ''}</p>
        {host.left !== null && host.left <= 60 && !host.held && <p className="warn" role="status">One minute left at the ranch</p>}
        <footer>
          {st.over ? <button className="go" onClick={() => host.manage({ type: 'playOn' })}>Play ten more years</button> : <button className="go" onClick={() => host.moveOn()}>{step === 'prep' ? 'To the races' : step === 'ranch' ? 'On to prep' : step === 'auction' ? 'Start the season' : step === 'ceremony' ? (year >= st.years ? 'Finish the game' : 'Next year') : week < WEEKS ? 'Next week' : 'Year end'}</button>}
          {host.left !== null && <button className="plain" onClick={() => host.hold(!host.held)}>{host.held ? 'Start the clock' : 'Pause the clock'}</button>}
          <button className="plain" onClick={() => host.leaveSeason()}>Save and leave</button>
        </footer>
      </section>
    </div>
  );
}
