// One horse on the phone: a picture, then a tab each for its numbers, its work, its feed, its family
// and what else can be done with it. Other people's horses show letters instead of numbers.
import { useState, type ReactNode } from 'react';
import { ABILITIES, type Ability } from '../engine/horse';
import { FEED, FEEDS } from '../engine/life';
import { JOB_NAMES, JOBS, type JobName } from '../engine/season';
import { PASTURE, Portrait } from './Portrait';
import { money, short } from './pieces';
import type { Ask } from './host';
import type { Branch, HorseView, SeasonView, Seen, StudView } from './seasonView';

export const ABILITY: Record<Ability, string> = { speed: 'Speed', accel: 'Acceleration', stamina: 'Stamina', strength: 'Strength', heart: 'Heart' };
type Tell = (a: Ask) => void;
export type Page = 'stats' | 'train' | 'feed' | 'family' | 'more';

const ICONS: Record<JobName, string> = {
  speed: 'M13 2 5 13h6l-2 9 9-12h-6z',
  accel: 'M4 3v18M20 3v18M4 8h16M8 8v13M12 8v13M16 8v13',
  stamina: 'M8 6h8a6 6 0 0 1 0 12H8A6 6 0 0 1 8 6M8 10h8a2 2 0 0 1 0 4H8a2 2 0 0 1 0-4',
  strength: 'M2 20 9 8l4 6 3-4 6 10z',
  heart: 'M12 21 4 12a5 5 0 0 1 8-6 5 5 0 0 1 8 6z',
  school: 'M4 5h7a1 1 0 0 1 1 1v14a2 2 0 0 0-2-2H4zM20 5h-7a1 1 0 0 0-1 1v14a2 2 0 0 1 2-2h6z',
  rest: 'M20 14A8 8 0 1 1 10 4a7 7 0 0 0 10 10z',
};
const Icon = ({ name }: { name: JobName }) => <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[name]} /></svg>;

export function Banner({ h, onBack, children }: { h: Seen; onBack: () => void; children?: ReactNode }) {
  return (
    <div className="banner" style={{ backgroundImage: `linear-gradient(90deg, #0a1529f2 30%, #0a152900 72%), url(${PASTURE})` }}>
      <button className="back" onClick={onBack} aria-label="Back"><svg viewBox="0 0 24 24"><path d="M15 4 7 12l8 8" /></svg></button>
      <Portrait hide={h.hide} shot="body" foal={h.foal} />
      <div><b>{h.name}</b><span>{h.about}</span><span>{h.foal ? `By ${h.sire}` : h.style}</span>{children}</div>
    </div>
  );
}
export const Rows = ({ rows }: { rows: [string, ReactNode, string?][] }) => <dl className="rows2">{rows.map(([k, v, c]) => <div key={k}><dt>{k}</dt><dd className={c}>{v}</dd></div>)}</dl>;

/** A horse in one of your stalls, or out in your field. */
export function OwnHorse({ h, view, tell, onBack, first = 'stats' }: { h: HorseView; view: SeasonView; tell: Tell; onBack: () => void; first?: Page }) {
  const [page, setPage] = useState<Page>(first);
  const ranch = view.now.step === 'ranch';
  const works = h.place === 'racing';
  const tabs: [Page, string][] = [['stats', 'Stats'], ...(works ? [['train', 'Training'], ['feed', 'Feed']] as [Page, string][] : []), ['family', 'Family'], ['more', 'Options']];
  return (
    <>
      <Banner h={h} onBack={onBack}>{!h.foal && <span className={h.shape}>{h.shape}</span>}</Banner>
      <div className="tabs" role="tablist">{tabs.map(([t, n]) => <button key={t} role="tab" aria-selected={page === t} onClick={() => setPage(t)}>{n}{t === 'more' && h.offers.length > 0 && <i className="dot" />}</button>)}</div>
      {page === 'stats' && <Stats h={h} />}
      {page === 'train' && <Training h={h} view={view} tell={tell} ranch={ranch} />}
      {page === 'feed' && <Feeding h={h} tell={tell} ranch={ranch} />}
      {page === 'family' && <Family h={h} view={view} tell={tell} />}
      {page === 'more' && <Options h={h} view={view} tell={tell} />}
    </>
  );
}

function Stats({ h }: { h: HorseView }) {
  if (h.foal) return <><p className="say">“{h.hint}”</p><Rows rows={[['Sire', h.sire], ['Dam', h.dam], ['Joins your stable', 'Next year, at 2']]} /><p className="fine">A foal costs nothing to keep. Its numbers show when it turns 2.</p></>;
  const later = <span className="dim">Still learning</span>;
  return (
    <>
      <div className="bars">{ABILITIES.map((k) => <div key={k}><span>{ABILITY[k]}</span><i><u style={{ width: `${h.abilities[k]}%` }} /></i><b>{h.abilities[k]}</b></div>)}</div>
      {h.hint && <p className="say">“{h.hint}”</p>}
      <Rows rows={[
        ['Record', h.record], ['Won', money(h.earned)], ['Best at', h.best], ['Temper', h.temper ?? later], ['Track', h.mud ?? later], ['Habits', h.quirks ?? later], ['Worth about', money(h.worth)],
      ]} />
    </>
  );
}

const BUILDS: Record<JobName, string> = { speed: 'Speed', accel: 'Acceleration', stamina: 'Stamina', strength: 'Strength', heart: 'Heart', school: 'Experience', rest: 'Condition' };
const plus = (n: number) => (n >= 0.05 ? `+${n.toFixed(1)}` : 'At its best');

function Training({ h, view, tell, ranch }: { h: HorseView; view: SeasonView; tell: Tell; ranch: boolean }) {
  const { hard } = h.job;
  if (view.me.onBye) return <p className="say">Your stable is on its bye, so every horse rests.</p>;
  return (
    <>
      <div className="pick2">
        <button aria-pressed={!hard} disabled={!ranch} onClick={() => tell({ type: 'job', horse: h.id, job: { name: h.job.name, hard: false } })}>Easy week</button>
        <button aria-pressed={hard} disabled={!ranch || h.job.name === 'rest'} onClick={() => tell({ type: 'job', horse: h.id, job: { name: h.job.name, hard: true } })}>Hard week</button>
      </div>
      <div className="choices">
        {JOBS.map((j) => {
          const g = h.jobs[j][hard ? 'hard' : 'easy'];
          return (
            <button key={j} aria-pressed={h.job.name === j} disabled={!ranch} onClick={() => tell({ type: 'job', horse: h.id, job: { name: j, hard } })}>
              <Icon name={j} />
              <b>{JOB_NAMES[j]}<small>{j === 'rest' ? 'Recovers fastest' : j === 'school' ? 'Teaches manners, calms nerves' : `Builds ${BUILDS[j]}`}</small></b>
              <em>{j === 'rest' || j === 'school' ? '' : plus(g.gain)}<small className={g.shape}>{g.shape}</small></em>
            </button>
          );
        })}
      </div>
      <p className="fine">{ranch ? 'The word on the right is its condition after this week.' : 'Work is set at the ranch.'}</p>
    </>
  );
}

function Feeding({ h, tell, ranch }: { h: HorseView; tell: Tell; ranch: boolean }) {
  return (
    <>
      <div className="choices tall">
        {FEEDS.map((f) => (
          <button key={f} aria-pressed={h.feed === f} disabled={!ranch} onClick={() => tell({ type: 'feed', horse: h.id, feed: f })}>
            <b>{FEED[f].name}<small>{h.favorite === f ? <span className="gold">Its favorite. Extra condition</span> : FEED[f].does}</small></b>
            <em>{FEED[f].cost ? short(FEED[f].cost) : 'Free'}<small className={h.feeds[f].shape}>{h.feeds[f].shape}</small></em>
          </button>
        ))}
      </div>
      <p className="fine">{h.favorite ? 'You know what it likes best.' : `Every horse has one favorite, which helps its condition more. You learn it by feeding it for a week. Tried so far: ${h.tried.map((f) => FEED[f].name.toLowerCase()).join(', ')}.`}</p>
    </>
  );
}

const Kin = ({ label, b }: { label: string; b: Branch | null }) => (
  <div className="kin"><small>{label}</small><b>{b?.name ?? 'Unknown'}</b><span>{b?.wins ? `${b.wins} ${b.wins === 1 ? 'win' : 'wins'}` : ''}</span><p>{b?.sire ?? 'Unknown'}<br />{b?.dam ?? 'Unknown'}</p></div>
);
const CLOSE = { none: '', related: 'Shares a grandparent. A weaker foal', close: 'Close family. A much weaker foal' };

function Family({ h, view, tell }: { h: HorseView; view: SeasonView; tell: Tell }) {
  const [stud, setStud] = useState<StudView | null>(null);
  const tree = view.family[h.id]!;
  return (
    <>
      <div className="tree"><Kin label="Sire" b={tree.sire} /><Kin label="Dam" b={tree.dam} /></div>
      {h.carrying && <p className="say">In foal to {h.carrying}. {view.now.week < 4 ? 'The foal comes in week 4.' : ''}</p>}
      {h.sex === 'filly' && !h.foal && !h.carrying && (h.breed ? <p className="fine">{h.breed}.</p> : (
        <>
          <h3>Pick a stallion{h.place === 'racing' && <em>She sits out the rest of this year</em>}</h3>
          {stud ? (
            <div className="sure">
              <p>Send {h.name} to {stud.name} for {stud.fee ? money(stud.fee) : 'nothing'}? {CLOSE[stud.kin[h.id] ?? 'none']}</p>
              <div className="pick2"><button className="yes" disabled={view.me.cash < stud.fee} onClick={() => { tell({ type: 'breed', horse: h.id, stud: stud.id }); setStud(null); }}>{view.me.cash < stud.fee ? 'Not enough cash' : 'Breed them'}</button><button onClick={() => setStud(null)}>Not him</button></div>
            </div>
          ) : (
            <div className="studs">{view.studs.map((s) => (
              <button key={s.id} className="line2" onClick={() => setStud(s)}>
                <b>{s.name}<small>{s.known}</small></b>
                <em>{s.fee ? short(s.fee) : 'Yours'}{s.kin[h.id] !== 'none' && <small className="Tired">Related</small>}</em>
              </button>
            ))}</div>
          )}
        </>
      ))}
      {h.sex === 'colt' && h.place === 'breeding' && <Fee h={h} tell={tell} />}
      {h.foal && <Rename h={h} tell={tell} />}
    </>
  );
}

/** Raises and lowers a price in round steps. */
function Price({ value, set, min = 1_000 }: { value: number; set: (n: number) => void; min?: number }) {
  const step = (n: number) => (n < 20_000 ? 1_000 : n < 100_000 ? 5_000 : n < 500_000 ? 25_000 : 100_000);
  return <div className="price"><button aria-label="Lower" onClick={() => set(Math.max(min, value - step(value - 1)))}>−</button><b>{money(value)}</b><button aria-label="Higher" onClick={() => set(value + step(value))}>+</button></div>;
}
function Fee({ h, tell }: { h: HorseView; tell: Tell }) {
  const [fee, setFee] = useState(h.fee ?? h.fair);
  return (
    <div className="box">
      <h3>His stud fee<em>{h.covers} of 3 visits taken</em></h3>
      <Price value={fee} set={setFee} />
      <div className="pick2"><button className="yes" disabled={h.fee === fee} onClick={() => tell({ type: 'fee', horse: h.id, fee })}>{h.fee === fee ? 'Open to all' : 'Set this fee'}</button><button disabled={h.fee === null} onClick={() => tell({ type: 'fee', horse: h.id, fee: null })}>{h.fee === null ? 'Closed to others' : 'Close his book'}</button></div>
      <p className="fine">Your own mares never pay.</p>
    </div>
  );
}
function Rename({ h, tell }: { h: HorseView; tell: Tell }) {
  const [draft, setDraft] = useState(h.name);
  const same = draft.trim() === h.name || !draft.trim();
  return <form className="rename" onSubmit={(e) => { e.preventDefault(); tell({ type: 'rename', horse: h.id, name: draft }); }}><label>Its name, until its first race<input value={draft} maxLength={18} onChange={(e) => setDraft(e.target.value)} /></label><button disabled={same}>{same ? 'Named' : 'Save'}</button></form>;
}

/** Everything else. Steps that can't be taken back ask twice. */
function Options({ h, view, tell }: { h: HorseView; view: SeasonView; tell: Tell }) {
  const [sure, setSure] = useState<string | null>(null);
  const [ask, setAsk] = useState(h.asking ?? h.worth);
  const [priced, setPriced] = useState(false);
  const open = view.now.step === 'ranch' || (view.now.step === 'auction' && !view.sale?.live);
  if (h.foal) return <Rename h={h} tell={tell} />;
  if (!open) return <p className="fine">Selling and retiring wait until you’re back at the ranch.</p>;
  const big: [string, string, string, Ask][] = [['Sell it now', short(h.quick), `The sale barn pays ${money(h.quick)} today. You won’t get it back.`, { type: 'sell', horse: h.id }]];
  if (h.place !== 'breeding' && h.sex !== 'gelding' && h.age >= 3) big.push(['Retire to breed', '', 'Its racing days end for good. It moves to your breeding barn.', { type: 'retire', horse: h.id }]);
  if (h.place === 'racing' && h.sex === 'colt' && view.now.step === 'ranch') big.push(['Geld him', '', 'He can never have foals. He learns faster, stays calmer and lasts longer.', { type: 'geld', horse: h.id }]);
  const inside = view.me.horses.filter((x) => x.place === 'racing'), full = inside.length >= view.me.stalls.racing;
  if (sure === 'swap') return <><h3>Who gives up a stall?</h3><div className="studs">{inside.map((x) => <button key={x.id} className="line2" onClick={() => { tell({ type: 'swap', horse: h.id, out: x.id }); setSure(null); }}><b>{x.name}<small>{x.about}</small></b><em className={x.shape}>{x.shape}</em></button>)}</div><p className="fine">It waits in the field, and can’t train or race until it has a stall again.</p></>;
  const now = big.find((b) => b[0] === sure);
  if (now) return <div className="sure"><p>{now[2]}</p><div className="pick2"><button className="no" onClick={() => { tell(now[3]); setSure(null); }}>{now[0]}</button><button onClick={() => setSure(null)}>Keep things as they are</button></div></div>;
  return (
    <div className="list">
      {h.offers.map((o) => <div key={o.from} className="box offer"><p><b>{o.name}</b> offers <b>{money(o.amount)}</b></p><div className="pick2"><button className="yes" onClick={() => tell({ type: 'answer', horse: h.id, from: o.from, yes: true })}>Sell</button><button onClick={() => tell({ type: 'answer', horse: h.id, from: o.from, yes: false })}>No</button></div></div>)}
      {h.place === 'field' && <button className="act" onClick={() => (full ? setSure('swap') : tell({ type: 'swap', horse: h.id, out: null }))}><b>Bring it into a stall<small>It can’t train or race from the field</small></b><em>{full ? 'Swap' : ''}</em></button>}
      {priced ? (
        <div className="box"><Price value={ask} set={setAsk} /><div className="pick2"><button className="yes" onClick={() => { tell({ type: 'ask', horse: h.id, price: ask }); setPriced(false); }}>Ask this price</button><button onClick={() => { tell({ type: 'ask', horse: h.id, price: null }); setPriced(false); }}>Not for sale</button></div></div>
      ) : <button className="act" onClick={() => setPriced(true)}><b>Name a price<small>Any stable can buy it for that</small></b><em>{h.asking ? short(h.asking) : 'Not for sale'}</em></button>}
      {view.now.step === 'ranch' && <button className="act" aria-pressed={h.consigned} onClick={() => tell({ type: 'consign', horse: h.id, on: !h.consigned })}><b>Send to next year’s auction<small>It sells to the highest bid</small></b><em>{h.consigned ? 'Yes' : 'No'}</em></button>}
      {big.map(([name, side]) => <button key={name} className="act" onClick={() => setSure(name)}><b>{name}</b><em>{side}</em></button>)}
      {h.mayName && <Rename h={h} tell={tell} />}
    </div>
  );
}

/** Someone else's horse: letters, not numbers. */
export function OtherHorse({ h, view, onBack, children }: { h: Seen; view: SeasonView; onBack: () => void; children?: ReactNode }) {
  const owner = view.table.find((s) => s.id === h.owner);
  return (
    <>
      <Banner h={h} onBack={onBack}><span className="gold">Rated {h.tier}</span></Banner>
      <Tiers h={h} />
      <Rows rows={[['Record', h.record], ['Sire', h.sire], ['Dam', h.dam], ['Owner', owner?.name ?? 'A little-known barn'], ['Worth about', money(h.worth)]]} />
      {children}
      <p className="fine">Letters run from S down to F and compare it with others its age.</p>
    </>
  );
}
export const Tiers = ({ h }: { h: Seen }) => <div className="tiers">{ABILITIES.map((k) => <div key={k}><b className={`t${h.tiers[k]}`}>{h.tiers[k]}</b><span>{k === 'accel' ? 'Accel' : ABILITY[k]}</span></div>)}</div>;

/** Offers for a horse that isn't for sale at a set price. */
export function Offer({ h, view, tell }: { h: Seen; view: SeasonView; tell: Tell }) {
  const [amount, setAmount] = useState(h.worth);
  const out = view.offered[h.id];
  if (out !== undefined) return <div className="box"><p>You offered {money(out)}. It stands until the ranch week ends.</p><button className="wide" onClick={() => tell({ type: 'offer', target: h.id, amount: null })}>Take it back</button></div>;
  return <div className="box"><Price value={amount} set={setAmount} /><button className="wide yes" disabled={view.me.cash < amount} onClick={() => tell({ type: 'offer', target: h.id, amount })}>{view.me.cash < amount ? 'Not enough cash' : 'Make an offer'}</button></div>;
}
