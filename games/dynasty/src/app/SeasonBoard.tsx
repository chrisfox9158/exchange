// The TV between races: thin panels round the edge, with the ranch, the sale ring or the track live behind them.
import type { CSSProperties } from 'react';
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
import { Clock } from './Lists';
import { seen } from './seasonView';
import { Face } from './Face';
import { Winners } from './Winners';
import { FrontPage } from './Paper';
import { Finale } from './Recap';
import { storyOf } from '../engine/headlines';
import { gradeOf, signings, talentOf } from './staffView';
import { riderOf } from '../engine/people';

const NEXT: Record<Step, string> = { paper: 'Turn the page', signing: 'Close the offers', signed: 'To the auction', auction: 'Move on', ranch: 'End the week', prep: 'Close entries', gate: 'Start the races', race: '', results: 'Next week', ceremony: 'Next year' };
const DOING: Record<Step, string> = { paper: 'Reading', signing: 'Making offers', signed: 'Watching', auction: 'Looking', ranch: 'Working', prep: 'Entering', gate: 'Looking', race: '', results: 'Reading', ceremony: 'Reading' };

export function SeasonBoard({ host }: { host: RaceHost }) {
  const st = host.season!, { year, week, step } = st.now;
  const sub = st.over ? 'Final standings' : step === 'ceremony' ? 'Year end' : STEP_NAMES[step];
  if (st.over) return <Finale host={host} />;
  if (step === 'paper') return <FrontPage host={host} />;
  if (step === 'ranch' && !st.over) return <RanchBoard host={host} />;
  if (step === 'results' && !st.over) return <Winners host={host} office={<Office host={host} />} />;
  if (['signing', 'signed', 'auction'].includes(step) && !st.over) return <Winter host={host} />;
  return (
    <div className="board">
      <>
          <header className="panel title yr">
            <b>{yearName(year)}{week > 0 && step !== 'ceremony' ? `, week ${week}` : ''}</b>
            <span>{sub}{host.left !== null && (host.held ? <time>Paused</time> : <Clock left={host.left} />)}</span>
            <ol>{Array.from({ length: WEEKS }, (_, i) => <li key={i} className={step === 'ceremony' || i + 1 < week ? 'done' : i + 1 === week ? 'on' : ''} />)}</ol>
          </header>
          {host.left !== null && host.left <= 60 && !host.held && <div className="call minute" role="status">One minute left</div>}
          {step === 'gate' && <div className="panel where big"><b className={st.weather}>{weatherName(st.weather)}</b></div>}
          {step === 'gate' && st.scratched.length > 0 && <div className="panel scratch">Scratched: {st.scratched.map((id) => st.tree[id]!.name).join(', ')}</div>}
          <Legend host={host} />
          {step === 'gate' ? <><Field host={host} slot="main" /><Field host={host} slot="minor" /></> : <Bulletin host={host} />}
          <Office host={host} />
      </>
    </div>
  );
}

/** Ranch weeks: every stable's place in turn, the paper, and who is still at work. */
function RanchBoard({ host }: { host: RaceHost }) {
  const st = host.season!, { year, week } = st.now, at = stableOf(st, host.featured), cards = host.cards();
  const bad = st.report.filter((r) => r.bad), clear = st.report.filter((r) => !r.bad);
  // The stewards' report comes first, whatever else happened.
  const [lead, ...rest] = st.news.length ? st.news : [week === 1 ? 'A new season opens, and every barn likes its chances' : 'A quiet week round the barns'];
  return (
    <div className="ranchtv">
      <header>
        <b>{yearName(year)}, week {week}</b>
        {host.left !== null && (host.held ? <time>Paused</time> : <Clock left={host.left} />)}
        {host.left !== null && host.left <= 60 && !host.held && <strong role="status">One minute left</strong>}
        <span>
          {host.left !== null && <button onClick={() => host.hold(!host.held)}>{host.held ? 'Start the clock' : 'Pause'}</button>}
          <button onClick={() => host.leaveSeason()}>Save and leave</button>
          <button className="go" onClick={() => host.moveOn()}>End the week</button>
        </span>
      </header>
      {at && <div className="peekname"><Silks color={at.color} />{at.name}{at.deal && <small>with {at.deal.brand}</small>}</div>}
      <section className="paper">
        <h2>The Backstretch</h2>
        {bad[0] ? <Scandal says={bad[0].says} /> : <h3>{lead!.replace(/\.$/, '')}</h3>}
        {st.rumor && !bad[0] && <p><i>{st.rumor}</i></p>}
        {clear.length > 0 && !bad[0] && <p>{clear.length === 1 ? clear[0]!.says : `All ${clear.length} drug tests from last week came back clean.`}</p>}
        {rest.slice(0, bad[0] ? 0 : Math.max(0, 2 - Number(!!st.rumor) - Number(clear.length > 0))).map((n) => <p key={n}>{n}</p>)}
        {week === 1 && st.headline && !bad[0] && <p><b>This year:</b> {storyOf(st).means}</p>}
        <h4>This week’s races</h4>
        {(['main', 'minor'] as Slot[]).map((slot) => { const c = cards[slot]; return <p key={slot} className="race"><b>{c.name}<em>{short(c.purse)}</em></b>{distanceName(c.distance)}{c.turf ? ' on turf' : ''}, {agesName(c.ages)}{c.claiming ? `, claiming for ${short(c.claiming)}` : ''}</p>; })}
      </section>
      <section className={st.stables.length > 5 ? 'readybar' : 'readybar tall'} style={{ '--across': st.stables.length > 5 ? Math.ceil(st.stables.length / 2) : st.stables.length } as CSSProperties}>
        {standings(st).map((s) => {
          const here = s.cpu || host.seats.find((x) => x.id === s.id)?.here, ok = s.cpu || st.ready.includes(s.id), say = !here ? 'Away' : ok ? 'Ready' : 'Working';
          return <div key={s.id} className={say}><Silks color={s.color} /><b>{s.name}<small><em>{say}</em>, {s.legend} Legend</small></b></div>;
        })}
      </section>
    </div>
  );
}

/** A failed test: the headline, then the rest of it. */
function Scandal({ says }: { says: string }) {
  const [head, ...more] = says.split('. ');
  return <><h3 className="scandal">{head}</h3><p>{more.join('. ')}</p></>;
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
  if (step === 'ceremony') return <section className="panel news">{st.report.filter((r) => r.bad).map((r) => <p key={r.says} className="scandal"><span>Caught cheating</span><b>{r.says.replace(/^.*? caught cheating\. /, '')}</b></p>)}<h2>The awards</h2>{st.awards.map((a) => { const [t, ...w] = a.split(': '); return <p key={a}><span>{t}</span><b>{w.join(': ')}</b></p>; })}</section>;
  return (
    <section className="panel news">
      <h2>This week{step === 'prep' && <em>{st.rain}% chance of rain</em>}</h2>
      {(['main', 'minor'] as Slot[]).map((slot) => { const c = host.cards()[slot]; return <p key={slot}><b>{c.name}</b><span>{distanceName(c.distance)}{c.turf ? ' on turf' : ''}, {agesName(c.ages)}, {short(c.purse)}{c.claiming ? `, claiming for ${short(c.claiming)}` : ''}</span></p>; })}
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
        {st.over ? <button className="go" onClick={() => host.manage({ type: 'playOn' })}>Play ten more years</button> : <button className="go" onClick={() => host.moveOn()}>{step === 'ceremony' && year >= st.years ? 'Finish the game' : step === 'results' && st.now.week === WEEKS ? 'Year end' : NEXT[step]}</button>}
      </footer>
    </section>
  );
}

function Field({ host, slot }: { host: RaceHost; slot: Slot }) {
  const st = host.season!, c = host.cards()[slot];
  return (
    <section className={`panel card8 ${slot}`}>
      <h2>{c.name}<em>{short(c.purse)}</em></h2>
      {st.field[slot].map((id, i) => { const h = st.horses[id]!, s = stableOf(st, h.owner); return <div key={id} className={s && !s.cpu ? 'bd top' : 'bd'}><Cloth gate={i} /><span>{h.life.name}<small>{riderOf(st, st.riders[slot][i]).name}</small></span>{s && <Silks color={s.color} />}<em>{st.odds[slot][i]}</em></div>; })}
    </section>
  );
}

/** Winter, before the first week: Signing Day, then the opening auction. Laid out like the ranch weeks. */
function Winter({ host }: { host: RaceHost }) {
  const st = host.season!, { year, step } = st.now, { lots, at } = st.sale;
  const live = selling(st) || !!host.sold, over = at >= lots.length;
  const button = step === 'signing' ? 'Close the offers' : step === 'signed' ? 'On to the auction' : over ? 'Start the season' : 'Open the sale';
  const lot = live ? lots[host.sold ? host.sold.at : at]! : null, who = lot && stableOf(st, (host.sold ? host.sold.to : st.sale.high?.stable) ?? null);
  /** What each stable is doing, and the look that goes with it. */
  const doing = (id: string, cpu: boolean): [string, string] => {
    if (lot) return who?.id === id ? [host.sold ? 'Bought it' : 'High bid', 'High'] : lot.seller === id ? ['Selling', 'Out'] : (cpu ? !host.sold && bidFor(st, id) === null : st.ready.includes(id)) ? ['Out', 'Out'] : ['In', 'In'];
    const here = cpu || host.seats.find((x) => x.id === id)?.here;
    return !here ? ['Away', 'Away'] : cpu || st.ready.includes(id) ? ['Ready', 'Ready'] : [DOING[step], 'Working'];
  };
  return (
    <div className="ranchtv">
      <header>
        <b>{yearName(year)}, {step === 'auction' ? 'opening auction' : 'Signing Day'}</b>
        {host.held && <time>Paused</time>}
        <span>
          {(live || step === 'signed') && <button onClick={() => host.hold(!host.held)}>{host.held ? 'Go on' : 'Pause'}</button>}
          <button onClick={() => host.leaveSeason()}>Save and leave</button>
          {!live && <button className="go" onClick={() => host.moveOn()}>{button}</button>}
        </span>
      </header>
      {step === 'signing' ? <Offers host={host} /> : step === 'signed' ? <Reveal host={host} /> : <Sale host={host} live={live} over={over} />}
      <section className={st.stables.length > 5 ? 'readybar' : 'readybar tall'} style={{ '--across': st.stables.length > 5 ? Math.ceil(st.stables.length / 2) : st.stables.length } as CSSProperties}>
        {standings(st).map((s) => { const [says, look] = doing(s.id, s.cpu); return <div key={s.id} className={look}><Silks color={s.color} /><b>{s.name}<small><em>{says}</em>{live ? '' : `, ${s.legend} Legend`}</small></b></div>; })}
      </section>
    </div>
  );
}
const PersonLine = ({ host, id }: { host: RaceHost; id: string }) => {
  const st = host.season!, p = st.people.find((x) => x.id === id)!, boss = stableOf(st, p.boss);
  return <p className="lotrow"><Face p={p} color={boss?.color} /><i className={`tier t${gradeOf(p.skill)}`}>{gradeOf(p.skill)}</i><b>{p.name}<small>{talentOf(p).name}</small></b><em>{boss ? <Silks color={boss.color} /> : <small>Free</small>}</em></p>;
};
/** While offers go in: who everyone is after, and who has hung up their boots. */
function Offers({ host }: { host: RaceHost }) {
  const st = host.season!, best = (role: string, n: number) => [...st.people].filter((p) => p.role === role).sort((a, b) => b.skill - a.skill).slice(0, n), at = stableOf(st, host.featured);
  return (
    <>
      {at && <div className="peekname"><Silks color={at.color} />{at.name}</div>}
      <section className="paper lots">
        <h2>The Backstretch</h2>
        {st.farewells.length > 0 && <p>{st.farewells[0]}</p>}
        <h4>The best riders</h4>
        {best('jockey', 3).map((p) => <PersonLine key={p.id} host={host} id={p.id} />)}
        <h4>The best trainers</h4>
        {best('trainer', st.farewells.length ? 2 : 3).map((p) => <PersonLine key={p.id} host={host} id={p.id} />)}
      </section>
    </>
  );
}
/** Then the names, one at a time, best first. */
function Reveal({ host }: { host: RaceHost }) {
  const st = host.season!, told = signings(st, host.shown), now = told[told.length - 1], done = host.shown >= st.signed.length;
  return (
    <>
      <section className="reveal">
        {now ? (
          <>
            <Face p={now} color={now.to?.color} />
            <div key={now.id}>
              <h3><i className={`tier t${now.letter}`}>{now.letter}</i>{now.name}</h3>
              <p>{now.role === 'jockey' ? 'Jockey' : 'Trainer'}. {now.gift}</p>
              <p className="goes">{now.to ? <><Silks color={now.to.color} /><span>{now.to.name}<small>{now.note}, for {money(now.for)}</small></span></> : <span>Free<small>{now.note}</small></span>}</p>
            </div>
          </>
        ) : <div><h3>The offers are in</h3><p>The best jockeys choose first.</p></div>}
      </section>
      <section className="paper lots">
        <h2>{done ? 'Who went where' : 'So far'}</h2>
        {told.slice(0, done ? undefined : -1).reverse().slice(0, 8).map((x) => <p key={x.id} className="lotrow"><Face p={x} color={x.to?.color} /><b>{x.name}<small>{x.role === 'jockey' ? 'Jockey' : 'Trainer'}. {x.note}</small></b><em>{x.to ? <Silks color={x.to.color} /> : <small>Free</small>}</em></p>)}
      </section>
    </>
  );
}
/** The sale: the horse in the ring on the left, and the catalogue or the bidding on the right. */
function Sale({ host, live, over }: { host: RaceHost; live: boolean; over: boolean }) {
  const st = host.season!, { lots, high } = st.sale;
  const at = live ? (host.sold ? host.sold.at : st.sale.at) : Math.min(host.eyed, lots.length - 1), lot = lots[at], h = lot && seen(st, st.horses[lot.horse]!);
  const best = host.sold ? { stable: host.sold.to, amount: host.sold.for } : high, who = stableOf(st, best?.stable ?? null), full = high ? 7 : 13;
  return (
    <>
      {h && <div className="lotcard"><i className={`tier t${h.tier}`}>{h.tier}</i><b>{h.name}<small>{h.about}. By {h.sire}</small></b><div className="letters">{ABILITIES.map((k) => <div key={k}><i className={`tier t${h.tiers[k]}`}>{h.tiers[k]}</i>{k === 'accel' ? 'Accel' : ABILITY[k]}</div>)}</div></div>}
      {live && lot && h ? (
        <section className="paper bidding">
          <h2>Horse {at + 1} of {lots.length}</h2>
          <p className="say1">{host.sold ? (who ? 'Sold' : 'No sale') : best ? 'High bid' : 'Opening bid'}</p>
          <strong>{short(best?.amount || lot.start)}</strong>
          <div className={host.sold && !who ? 'who1 none' : 'who1'}>{who ? <><Silks color={who.color} />{who.name}</> : host.sold ? 'It goes home' : 'Who will start it?'}</div>
          <div className="ticks"><i style={{ width: `${host.sold ? 0 : Math.max(0, Math.min(1, host.lot / full)) * 100}%` }} /></div>
          <p className="worth">{h.style}. {h.record}. Worth about {money(h.worth)}</p>
        </section>
      ) : (
        <section className="paper lots">
          <h2>{over ? 'How they sold' : 'Tonight’s horses'}</h2>
          {lots.map((l, i) => { const x = seen(st, st.horses[l.horse]!), to = stableOf(st, l.sold?.to ?? null); return <p key={l.horse} className={i === at ? 'lotrow on' : 'lotrow'}><i className={`tier t${x.tier}`}>{x.tier}</i><b>{x.name}<small>{x.about}</small></b>{to && <Silks color={to.color} />}<em>{l.sold ? short(l.sold.for) : over ? <small>Not sold</small> : short(l.start)}</em></p>; })}
        </section>
      )}
    </>
  );
}
