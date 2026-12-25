// The Winner's Circle on the TV: who won, who they are, and what everyone earned.
import type { ReactNode } from 'react';
import { born } from '../engine/avatar';
import { cardsOf, yearName, type Slot } from '../engine/calendar';
import { meeting } from '../engine/circuit';
import { stableOf, standings, type Season } from '../engine/season';
import type { Winner } from '../tv/circle';
import { colors, lookOf } from '../tv/looks';
import { names } from './SeasonPhone';
import type { RaceHost } from './host';
import { Cloth, money, short, Silks } from './pieces';
import { hideOf } from './seasonView';

/** Everyone who belongs in the picture with a race's winner. */
export function castOf(st: Season, slot: Slot): Winner | null {
  const card = cardsOf(st.now.week)[slot], row = st.paid[slot][0], h = row && st.horses[row.horse];
  if (!row || !h) return null;
  const s = stableOf(st, row.stable), wears = s ? colors(s.color) : null, gate = st.field[slot].indexOf(row.horse);
  const person = (role: 'jockey' | 'trainer', p: { id: string; name: string }) => ({ role, wears, look: born(p.id + p.name, p.name.split(' ')[0]!, role) });
  return {
    horse: lookOf(h.life.name, gate, wears, hideOf(h)),
    jockey: person('jockey', row.rider),
    // A groom holds the horse when there is no trainer to do it.
    trainer: person('trainer', row.trainer ?? { id: row.horse, name: h.life.name }),
    owner: s ? { role: 'owner', wears, look: s.look } : null,
    sign: [row.name, card.name], sponsor: s?.deal?.brand, grand: card.prize === 'grand', weather: st.weather,
  };
}

export function Winners({ host, office }: { host: RaceHost; office: ReactNode }) {
  const st = host.season!, slot = host.podium, cards = host.cards(), card = cards[slot], rows = st.paid[slot], first = rows[0];
  if (!first) return <div className="board">{office}</div>;
  const s = stableOf(st, first.stable), track = meeting(card.track).track;
  /** What each stable kept from both races, and the Legend it won. */
  const week = (id: string) => [...st.paid.main, ...st.paid.minor].filter((r) => r.stable === id).reduce((n, r) => ({ kept: n.kept + r.kept, legend: n.legend + r.legend }), { kept: 0, legend: 0 });
  const cash = (n: number) => (n ? short(n) : <i>–</i>);
  return (
    <div className="board circle">
      <header className="panel title">
        <span>{track}, {yearName(st.now.year)}, week {st.now.week}</span>
      </header>
      <div className="plates">
        {s && <div className="panel"><small>Owner</small><b>{s.owner}</b><span><Silks color={s.color} />{s.name}</span><em>{money(first.kept)}</em></div>}
        <div className="panel"><small>Jockey</small><b>{first.rider.name}</b><span>10% of the purse</span><em>{money(first.rider.cut)}</em></div>
        {first.trainer ? <div className="panel"><small>Trainer</small><b>{first.trainer.name}</b><span>10% of the purse</span><em>{money(first.trainer.cut)}</em></div> : !s && <div className="panel"><small>Owner</small><b>A little-known barn</b><span>Not one of the stables</span><em>{money(first.kept)}</em></div>}
      </div>
      <section className="panel payout">
        <nav>{(['main', 'minor'] as Slot[]).map((x) => <button key={x} aria-pressed={x === slot} onClick={() => host.crown(x)}>{cards[x].name}<small>{short(cards[x].purse)} purse</small></button>)}</nav>
        <table>
          <thead><tr><th colSpan={2} /><th>Horse</th><th>Won</th><th>Jockey</th><th>Trainer</th><th>Owner</th><th>Legend</th></tr></thead>
          <tbody>{rows.map((r, i) => { const o = stableOf(st, r.stable); return (
            <tr key={r.horse} className={o && !o.cpu ? 'own' : ''}><td>{i + 1}</td><td><Cloth gate={st.field[slot].indexOf(r.horse)} /></td><td><b>{r.name}</b><small>{o ? <><Silks color={o.color} />{o.name}</> : 'Little-known barn'}</small></td><td>{cash(r.won)}</td><td>{cash(r.rider.cut)}</td><td>{cash(r.trainer?.cut ?? 0)}</td><td>{cash(r.kept)}</td><td>{r.legend || <i>–</i>}</td></tr>
          ); })}</tbody>
        </table>
        <div className="totals">{standings(st).map((x) => { const w = week(x.id); return <p key={x.id}><Silks color={x.color} /><b>{x.name}<small>{w.kept ? `Earned ${short(w.kept)}` : 'No winnings'}</small></b><em>{x.legend}{w.legend > 0 && <small>+{w.legend}</small>}</em></p>; })}</div>
        {st.samples.length > 0 && <p className="tests">Sent for drug tests: {names(st.samples.map((x) => x.name))}</p>}
      </section>
      {office}
    </div>
  );
}
