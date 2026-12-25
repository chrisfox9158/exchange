// The front office: the year's sponsor, the books, and a page for the man with the bag.
import { useState, type ReactNode } from 'react';
import { stageOf } from '../engine/buildings';
import { SELLER, WARE, type Cheat } from '../engine/shady';
import type { Terms } from '../engine/sponsors';
import { Face } from './Face';
import { Scene } from './HorsePage';
import { Money, Name, type Tell } from './Lists';
import { money, short } from './pieces';
import { closeUp, Portrait } from './Portrait';
import type { DealView } from './officeView';
import type { SeasonView } from './seasonView';

/** A traveling salesman, pleasant and forgettable: sandy mustache, felt hat, linen suit. */
export const RAY = { id: 'ray', name: SELLER, role: 'owner' as const, look: { build: 2, skin: 0, hair: 2, tint: 3, hat: 1, wear: 3, extra: 4 } };
const pays = (d: DealView) => `${money(d.then)} and ${d.legend} Legend`;

export function Office({ view, tell, color, onBack, build, ray }: { view: SeasonView; tell: Tell; color: string; onBack: () => void; build: ReactNode; ray: () => void }) {
  const { me, office } = view, level = me.levels.office;
  const [tab, setTab] = useState<'sponsor' | 'money'>(me.cash < 0 && !office.pitches.length ? 'money' : 'sponsor');
  return (
    <>
      {level ? <Scene place="red" picture={closeUp('office', level)} livery={`livery-view-office-${stageOf('office', level)}`} color={color} onBack={onBack} /> : <Scene place="gate" color={color} onBack={onBack} />}
      <div className="pane">
        <h1>{level ? 'Front office' : 'Your business'}<em>{level ? `Level ${level}` : 'No office yet'}</em></h1>
        <div className="seg3 two"><button aria-pressed={tab === 'sponsor'} onClick={() => setTab('sponsor')}>Sponsor</button><button aria-pressed={tab === 'money'} onClick={() => setTab('money')}>Money</button></div>
        {tab === 'money' ? <><Money view={view} /><Name name={me.name} tell={tell} /></> : (
          <>
            {office.pitches.length > 0 ? <Pitches all={office.pitches} tell={tell} /> : office.deal && <Deal d={office.deal} />}
            {office.host && <button className="act" disabled={office.host.done || office.host.busy} onClick={() => tell({ type: 'host' })}><b>Host {view.cards.main.name}<small>{office.host.busy ? 'The purse is up by half this week' : office.host.done ? 'Once a year. Again next year' : 'Adds half again to the purse, for whoever wins it'}</small></b><em>{office.host.done || office.host.busy ? '' : 'Free'}</em></button>}
            {build}
            {office.calls && !office.here && <button className="act" onClick={ray}><b>Call {SELLER}<small>He drives out any week, for half as much again</small></b><em>{office.heat}</em></button>}
          </>
        )}
      </div>
    </>
  );
}

/** This spring's three. One tap to weigh one up, and one to sign. */
function Pitches({ all, tell }: { all: DealView[]; tell: Tell }) {
  const [on, setOn] = useState<Terms>('fair');
  const d = all.find((x) => x.terms === on)!;
  return (
    <>
      <p className="sub">Three businesses want their name on your stable. Pick one for the year.</p>
      <div className="pitches">
        {all.map((x) => (
          <button key={x.terms} aria-pressed={x.terms === on} onClick={() => setOn(x.terms)}>
            <b>{x.brand}</b><em>{short(x.now)}<small>now</small></em>
            <span>{x.goal ?? 'No goal to meet'}</span>{x.goal ? <i>+{short(x.then)}<small>{x.legend} Legend</small></i> : <i />}
          </button>
        ))}
      </div>
      <button className="main" onClick={() => tell({ type: 'sponsor', terms: on })}>Sign with {d.brand}</button>
      <p className="fine">If you don’t choose this week, {all[0]!.brand} signs you. Meet a goal and that sponsor comes back with a better offer.</p>
    </>
  );
}
function Deal({ d }: { d: DealView }) {
  const big = d.need > 1000;
  return (
    <div className="box deal">
      <h3>{d.brand}<em>{d.met ? 'Goal met' : 'Your sponsor'}</em></h3>
      {d.goal ? (
        <>
          <p><b>{d.goal}</b></p>
          <div className="bar"><u style={{ width: `${(d.at / d.need) * 100}%` }} /></div>
          <p className="kv"><span>{big ? `${short(d.at)} of ${short(d.need)}` : `${d.at} of ${d.need}`}</span><b className={d.met ? 'Peak' : ''}>{d.met ? `Paid ${pays(d)}` : `Pays ${pays(d)}`}</b></p>
        </>
      ) : <p>They paid {money(d.now)} and ask for nothing. New offers come next spring.</p>}
    </div>
  );
}

/** Ray's page: what he has, what it does, what can go wrong, and who gets it. */
export function Ray({ view, tell, onBack }: { view: SeasonView; tell: Tell; onBack: () => void }) {
  const { office, me } = view, racing = me.horses.filter((h) => h.place === 'racing');
  const [what, setWhat] = useState<Cheat | null>(null), [horse, setHorse] = useState<string | null>(null);
  const w = office.wares.find((x) => x.what === what), can = w?.horses.filter((h) => !h.cant).map((h) => h.id) ?? [];
  const given = racing.filter((h) => h.dope), to = racing.find((h) => h.id === horse && can.includes(h.id));
  return (
    <>
      <div className="scene desk"><button className="back" onClick={onBack} aria-label="Back"><svg viewBox="0 0 24 24"><path d="M15 4 7 12l8 8" /></svg></button><Face p={RAY} /></div>
      <div className="pane ray">
        <h1>{SELLER}<em>Sells “supplements”</em></h1>
        <Suspicion view={view} />
        {w ? (
          <>
            <div className="box">
              <h3>{w.name}<em>{money(w.price)}</em></h3>
              <p>{w.does}.</p>
              <p className="fine">{w.catch}.</p>
              <p className="risk"><span><b>1 in {w.win}</b>{w.what === 'epo' || w.what === 'roids' ? 'caught each race it wins' : 'caught if it wins'}</span><span><b>1 in {w.lose}</b>{w.what === 'epo' || w.what === 'roids' ? 'caught each race it loses' : 'caught if it loses'}</span></p>
            </div>
            <div className="stack">{racing.map((h) => { const no = w.horses.find((x) => x.id === h.id)?.cant; return <button key={h.id} className="hr" disabled={!!no} aria-pressed={to === h} onClick={() => setHorse(h.id)}><Portrait hide={h.hide} /><b>{h.name}<small>{no ?? `${h.shape}. ${{ best: 'Answers very well to this', weak: 'This hardly works on it', fine: `Best at ${h.best}`, allergic: '' }[h.meds[WARE[w.what].family] ?? 'fine']}`}</small></b><em>{to === h ? 'This one' : ''}</em></button>; })}</div>
            <div className="pick2"><button className="no" disabled={!to || me.cash < w.price} onClick={() => { tell({ type: 'deal', horse: to!.id, what: w.what }); onBack(); }}>{me.cash < w.price ? 'Not enough cash' : to ? `Give it to ${to.name}` : 'Pick a horse'}</button><button onClick={() => setWhat(null)}>Think again</button></div>
          </>
        ) : (
          <>
            <p className="say">{office.here ? '“Just passing through. I was never here, and neither was this.”' : '“For you, I’ll drive out. The gas isn’t free.”'}</p>
            <div className="choices tall">{[...office.wares].sort((a, b) => a.price - b.price).map((x) => <button key={x.what} disabled={!x.horses.some((h) => !h.cant)} onClick={() => setWhat(x.what)}><b>{x.name}<small>{x.does}</small></b><em>{short(x.price)}</em></button>)}</div>
            {given.map((h) => <p key={h.id} className="fine">{h.name} has it now: {h.dope!.toLowerCase().replace('epo', 'EPO')}.</p>)}
            {office.here && <button className="act" onClick={() => { tell({ type: 'sendAway' }); onBack(); }}><b>Send him away<small>Your jockey and trainer think better of you</small></b></button>}
            <p className="fine">A failed test takes back the purse and the Legend. The horse is out for two weeks, your trainer for three, and your sponsor leaves.</p>
          </>
        )}
      </div>
    </>
  );
}
const Suspicion = ({ view: { office } }: { view: SeasonView }) => (
  <div className="heat" role="img" aria-label={`Suspicion: ${office.heat}`}><span>Suspicion</span>{office.heats.map((h, i) => <i key={h} className={i <= office.heats.indexOf(office.heat) ? `on h${office.heats.indexOf(office.heat)}` : ''}>{h}</i>)}</div>
);

/** At the gate: have another stable's runner tested. */
export function TipOff({ id, view, tell }: { id: string; view: SeasonView; tell: Tell }) {
  const mine = view.office.tip === id, other = view.office.tip !== null && !mine;
  return <div className="box"><button className="wide" disabled={!mine && !other && view.me.cash < view.costs.tip} onClick={() => tell({ type: 'tipOff', target: mine ? null : id })}>{mine ? 'Call off the drug test' : other ? 'Test this one instead' : view.costs.tip ? `Have it drug tested, ${money(view.costs.tip)}` : 'Have it drug tested, free this year'}</button><p className="fine">Nobody learns who asked.{view.costs.tip > 0 && ' If the test fails, the stewards return your fee.'}</p></div>;
}
