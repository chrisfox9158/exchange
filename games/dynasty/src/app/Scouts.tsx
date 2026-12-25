// Scouting on the phone: sending a scout to a horse, reading what came back, and watching other stables.
import { useState, type ReactNode } from 'react';
import type { SeasonView, Seen } from './seasonView';
import { ABILITIES } from '../engine/horse';
import { SeenRow, type Open, type Tell } from './Lists';
import { ABILITY, Rows } from './HorsePage';
import { money, Silks } from './pieces';

const price = (cost: number) => (cost ? money(cost) : 'Free');

/** What a report adds to someone else's horse, or a way to get one. */
export function Known({ h }: { h: Seen }) {
  const r = h.report!;
  return (
    <>
      <div className="tiers known">{ABILITIES.map((k) => <div key={k}><b>{r.now[k]}</b><span>{k === 'accel' ? 'Accel' : ABILITY[k]}</span></div>)}</div>
      <p className="fine from">{r.from}</p>
      <dl className="report">{([
        ...(r.prime ? [['At its best', r.prime], ['Temper', r.temper], ['Matures', r.bloom!]] : [['Temper', r.temper]]),
        ['Track', r.mud], ['Condition', r.body], ['Habits', r.habits], ...(r.gives ? [['Foals', r.gives]] : []),
      ] as [string, string][]).map(([k, v]) => <div key={k} className={v.length > 19 ? 'span2' : ''}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    </>
  );
}
export function Send({ h, tell }: { h: Seen; tell: Tell }) {
  const x = h.sending;
  if (!x || (x.cant && !x.out && /yours|racing this|go out from/.test(x.cant))) return null;
  if (x.cant && /just had/.test(x.cant)) return null;
  if (x.out) return <button className="act" onClick={() => tell({ type: 'scout', target: h.id, off: true })}><b>A scout is on the way<small>The report comes next week. Tap to call them back</small></b></button>;
  return <button className="act" disabled={!!x.cant} onClick={() => tell({ type: 'scout', target: h.id })}><b>{h.report?.prime ? 'Scout it again' : 'Scout it'}<small>{x.cant ?? (x.now ? 'Real numbers and how good it can get, right away' : 'Real numbers and how good it can get, next week')}</small></b><em>{price(x.cost)}</em></button>;
}

/** Everything about scouting that isn't one horse. It is a page of its own once there is an office. */
export function Scouts({ view, open, tell, build }: { view: SeasonView; open: Open; tell: Tell; build: ReactNode }) {
  const { scouts } = view, [who, setWho] = useState<string | null>(null);
  const on = scouts.stables.find((s) => s.id === who);
  if (on) return (
    <>
      <h2><span className="withsilks"><Silks color={on.color} />{on.name}</span><button className="link" onClick={() => setWho(null)}>Back to all</button></h2>
      {on.watched && <><div className="card">{on.watched.horses.map((h) => <p key={h.name} className="kv"><span>{h.name}</span><b className={h.bad ? 'Tired' : 'Peak'}>{h.says}</b></p>)}</div>
        <p className="say">{on.watched.bag ? 'A man with a bag has been here. Something in this barn would fail a drug test.' : 'Nothing odd about this barn.'}</p>
        <p className="fine">{on.watched.when}. Things may have changed since.</p></>}
      <Watch s={on} tell={tell} cost={scouts.cost} />
    </>
  );
  return (
    <>
      <p className="sub">{scouts.free ? `${scouts.free} free ${scouts.free === 1 ? 'trip' : 'trips'} left this year` : `Each trip costs ${money(scouts.cost)}`}. Tap any horse you don’t own to have it scouted.</p>
      {view.scouted.length > 0 && <><h2>Your reports</h2><div className="stack">{view.scouted.slice(0, 4).map((h) => <SeenRow key={h.id} h={h} open={open} side={<>{h.report!.prime}<small>At its best</small></>} />)}</div></>}
      <h2>Watch a stable<em>Who is tired, sore or doped</em></h2>
      <div className="watch">{scouts.stables.map((s) => <button key={s.id} onClick={() => setWho(s.id)}><Silks color={s.color} /><b>{s.name}<small>{s.out ? 'Scout on the way' : s.watched ? `Seen ${s.watched.when.toLowerCase()}` : 'Not watched'}</small></b></button>)}</div>
      <button className="act" aria-pressed={scouts.shut} onClick={() => tell({ type: 'shut', on: !scouts.shut })}><b>{scouts.shut ? 'Your gates are closed this week' : 'Close your gates this week'}<small>{scouts.shut ? 'Tap to open them again' : 'Scouts see nothing. Everyone hears about it next week'}</small></b><em>{scouts.shut ? '' : money(scouts.shutCost)}</em></button>
      {build}
    </>
  );
}
function Watch({ s, tell, cost }: { s: SeasonView['scouts']['stables'][number]; tell: Tell; cost: number }) {
  if (s.out) return <button className="act" onClick={() => tell({ type: 'watch', who: s.id, off: true })}><b>A scout is on the way<small>They report next week. Tap to call them back</small></b></button>;
  return <button className="act" disabled={!!s.cant} onClick={() => tell({ type: 'watch', who: s.id })}><b>Watch this stable for a week<small>{s.cant ?? 'Who is tired or sore, and whether Ray has been'}</small></b><em>{price(cost)}</em></button>;
}
