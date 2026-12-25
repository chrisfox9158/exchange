// The end of ten years: the standings with everyone's Legend year by year, and then each stable's own story.
import type { CSSProperties } from 'react';
import { yearName } from '../engine/calendar';
import { recap, type Feat, type Recap, type Star } from '../engine/saga';
import { standings, type Season } from '../engine/season';
import { colors } from '../tv/looks';
import type { RaceHost } from './host';
import { money, ordinal, short, Silks } from './pieces';
import { Portrait } from './Portrait';
import type { SeasonView } from './seasonView';

const wins = (n: number) => `${n} ${n === 1 ? 'win' : 'wins'}`;
const career = (x: Star) => `${x.starts} ${x.starts === 1 ? 'start' : 'starts'}, ${wins(x.wins)}, ${short(x.earned)}`;
const feat = (f: Feat) => `${f.name} won ${f.race} in ${yearName(f.year)}, at\u00a0${f.odds}`;
/** "9 to 4 against Copper Creek". */
const rivalry = (r: NonNullable<Recap['rival']>) => (r.ahead === r.behind ? `Level with ${r.name}, ${r.ahead} each` : r.ahead > r.behind ? `Beat ${r.name} ${r.ahead} times out of ${r.ahead + r.behind}` : `Lost to ${r.name} ${r.behind} times out of ${r.ahead + r.behind}`);
const lines = (r: Recap): [string, string][] => [
  ...(r.finest ? [['Finest race', feat(r.finest)] as [string, string]] : []),
  ...(r.rival ? [['Rival', rivalry(r.rival)] as [string, string]] : []),
  ...(r.homebred && r.homebred.wins > 0 && r.homebred.name !== r.best?.name ? [['Best homebred', `${r.homebred.name}, by ${r.homebred.sire} out of ${r.homebred.dam}. ${wins(r.homebred.wins)}`] as [string, string]] : []),
  ...(r.rider ? [['Best jockey', `${r.rider.name}, ${wins(r.rider.wins)}`] as [string, string]] : []),
];

export function Finale({ host }: { host: RaceHost }) {
  const st = host.season!, order = standings(st), s = order[host.page], r = s && recap(st, s);
  return (
    <div className="ranchtv finale">
      <header>
        <b>{yearName(st.now.year - 9 > 0 ? st.now.year - 9 : 1)} to {yearName(st.now.year)}</b>
        <span>
          {s && <button onClick={() => host.turn(-1)}>Final standings</button>}
          <button onClick={() => host.leaveSeason()}>Save and leave</button>
          <button className="go" onClick={() => host.manage({ type: 'playOn' })}>Play ten more years</button>
        </span>
      </header>
      {!r ? <>
        <section className="chart"><h3>Legend, year by year</h3><Lines st={st} /></section>
        <section className="paper table1">
          <h2>{order[0]!.name} wins</h2>
          {order.map((x, i) => <p key={x.id}><i>{i + 1}</i><Silks color={x.color} /><b>{x.name}<small>{x.owner}</small></b><em>{x.legend}</em></p>)}
        </section>
      </> : <>
        {r.best && <div className="lotcard star1"><b>{r.best.name}<small>{r.best.bred ? 'Born and raised here. ' : ''}{career(r.best)}{r.best.hall ? '. Hall of Fame' : ''}</small></b></div>}
        <section className="paper story1">
          <h2>{r.title}</h2>
          <h3>{r.story}</h3>
          {lines(r).map(([k, v]) => <p key={k}><small>{k}</small>{v}</p>)}
        </section>
      </>}
      <section className="readybar tall" style={{ '--across': order.length } as CSSProperties}>
        {order.map((x, i) => <button key={x.id} className={i === host.page ? 'High' : ''} onClick={() => host.turn(i)}><Silks color={x.color} /><b>{x.name}<small>{ordinal(i + 1)}, {x.legend} Legend</small></b></button>)}
      </section>
    </div>
  );
}

const W = 1040, H = 500, L = 74, R = 92, T = 20, B = 52;
/** One line for each stable in its own color, with its silks at the end. The table beside it has the numbers. */
function Lines({ st }: { st: Season }) {
  const order = standings(st), n = Math.max(2, ...order.map((s) => s.saga.years.length + 1)), top = Math.max(50, ...order.flatMap((s) => s.saga.years));
  const step = [10, 20, 50, 100, 200, 500, 1000].find((x) => top / x <= 5) ?? 2000, high = Math.ceil(top / step) * step;
  const x = (i: number) => L + (i / (n - 1)) * (W - L - R), y = (v: number) => H - B - (v / high) * (H - T - B);
  // Silks that would sit on top of each other move apart, best on top.
  const ends = order.map((s) => ({ s, at: y(s.saga.years[s.saga.years.length - 1] ?? 0) })).sort((a, b) => a.at - b.at), gap = Math.min(46, (H - T) / ends.length);
  ends.forEach((e, i) => { if (i) e.at = Math.max(e.at, ends[i - 1]!.at + gap); });
  const over = (ends[ends.length - 1]?.at ?? 0) - (H - B + 8);
  if (over > 0) for (let i = ends.length - 1, floor = H - B + 8; i >= 0; i--) { ends[i]!.at = Math.min(ends[i]!.at, floor); floor = ends[i]!.at - gap; }
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Legend at the end of each year. ${order.map((s) => `${s.name}: ${s.saga.years.join(', ')}`).join('. ')}`}>
      {Array.from({ length: high / step + 1 }, (_, i) => i * step).map((v) => <g key={v}><path d={`M${L} ${y(v)}H${W - R}`} stroke="#d3dacf" strokeWidth="1.5" /><text x={L - 14} y={y(v) + 8} textAnchor="end">{v}</text></g>)}
      {Array.from({ length: n - 1 }, (_, i) => i + 1).filter((i) => n < 13 || i % 5 === 0).map((i) => <text key={i} x={x(i)} y={H - 14} textAnchor="middle">’{yearName(i).slice(2)}</text>)}
      {[...order].reverse().map((s) => { const d = `M${[0, ...s.saga.years].map((v, i) => `${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('L')}`; return <g key={s.id} fill="none" strokeLinejoin="round" strokeLinecap="round"><path d={d} stroke="#fbfaf4" strokeWidth="9" /><path d={d} stroke="#17301f" strokeWidth="6" /><path d={d} stroke={colors(s.color).main} strokeWidth="4" /></g>; })}
      {ends.map(({ s, at }) => <g key={s.id} transform={`translate(${W - R + 14} ${at - 22})`}><foreignObject width="46" height="46"><Silks color={s.color} /></foreignObject></g>)}
    </svg>
  );
}

/** Your own ten years, on your own phone. */
export function Story({ view }: { view: SeasonView }) {
  const r = view.recap!, { me } = view, top = Math.max(1, ...r.years.map((v, i) => v - (r.years[i - 1] ?? 0)));
  const last = r.years.slice(-10), before = r.years.length - last.length;
  return (
    <div className="pane flat story2">
      <h1>{r.title}<em>{ordinal(me.place)}, {me.legend} Legend</em></h1>
      <p className="sub">{r.story}</p>
      {r.best && <div className="best2"><Portrait hide={{ coat: r.best.coat, marks: r.best.marks }} /><b><small>Best horse{r.best.bred ? ', born here' : ''}{r.best.hall ? ', Hall of Fame' : ''}</small>{r.best.name}<small>{career(r.best)}</small></b></div>}
      {lines(r).map(([k, v]) => <p key={k} className="was1"><small>{k}</small>{v}</p>)}
      {last.length > 1 && <><h2>Legend each year</h2><div className="bars2">{last.map((v, i) => { const n = v - (r.years[before + i - 1] ?? 0); return <div key={i}><b>{n}</b><i style={{ height: `${(Math.max(0, n) / top) * 100}%` }} /><small>’{yearName(before + i + 1).slice(2)}</small></div>; })}</div></>}
      <div className="sums2">{([['Runners', r.runs], ['Wins', r.wins], ['Big wins', r.big], ['Foals', r.foals]] as [string, number][]).map(([k, n]) => <p key={k}><b>{n}</b>{k}</p>)}</div>
      <p className="kv"><span>Won in purses</span><b>{money(r.earned)}</b></p>
      <h2>Final standings</h2>
      <div className="card">{view.table.map((s, i) => <p key={s.id} className="kv"><span>{i + 1}. {s.name}</span><b>{s.legend}</b></p>)}</div>
    </div>
  );
}
