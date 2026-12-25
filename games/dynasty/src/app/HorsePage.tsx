// One horse on the phone: a picture, then a tab each for its numbers, its work, its feed, its family
// and what else can be done with it. Other people's horses show letters instead of numbers.
import { useState, type ReactNode } from 'react';
import { PAIRS_AT } from '../engine/buildings';
import { ABILITIES, type Ability } from '../engine/horse';
import { BLOODS, CARE, CARES, CHECK, LEGS, type Care } from '../engine/health';
import { FAMILIES, FEED, FEEDS, type Answer } from '../engine/life';
import { PIECE_COST, PIECES, TACK, type Piece } from '../engine/tack';
import { JOB_NAMES, JOBS, type JobName } from '../engine/season';
import { backdrop, useTint, Portrait, type Place } from './Portrait';
import { money, short } from './pieces';
import type { Ask } from './host';
import { Known, Send } from './Scouts';
import type { Branch, HorseView, SeasonView, Seen } from './seasonView';

export const ABILITY: Record<Ability, string> = { speed: 'Speed', accel: 'Acceleration', stamina: 'Stamina', agility: 'Agility', grit: 'Grit' };
type Tell = (a: Ask) => void;
export type Page = 'stats' | 'train' | 'feed' | 'tack' | 'vet' | 'family' | 'more';

const ICONS: Record<JobName, string> = {
  speed: 'M13 2 5 13h6l-2 9 9-12h-6z',
  accel: 'M4 3v18M20 3v18M4 8h16M8 8v13M12 8v13M16 8v13',
  stamina: 'M8 6h8a6 6 0 0 1 0 12H8A6 6 0 0 1 8 6M8 10h8a2 2 0 0 1 0 4H8a2 2 0 0 1 0-4',
  agility: 'M6 21c0-5 12-4 12-9S6 8 6 3M3 6l3-3 3 3',
  grit: 'M12 3l8 3v6c0 5-3.5 8-8 9.5C7.5 20 4 17 4 12V6z',
  school: 'M4 5h7a1 1 0 0 1 1 1v14a2 2 0 0 0-2-2H4zM20 5h-7a1 1 0 0 0-1 1v14a2 2 0 0 1 2-2h6z',
  rest: 'M20 14A8 8 0 1 1 10 4a7 7 0 0 0 10 10z',
};
const Icon = ({ name }: { name: JobName }) => <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[name]} /></svg>;

/** The one thing to know about a horse today: an injury first, then its legs, then how fresh it is. */
export const stateOf = (h: HorseView): [string, string] => (h.out ? [h.out, 'Exhausted'] : h.legs === 2 ? ['Very sore', 'Tired'] : h.legs === 1 ? ['Sore', 'Fair'] : [h.points === null ? h.shape : `${h.shape}, ${h.points}`, h.shape]);
export const State = ({ h }: { h: HorseView }) => { const [says, look] = stateOf(h); return <em className={look}>{says}</em>; };

/** The picture across the top of every page at the ranch, with the way back. */
/** `livery` names the part of the picture that wears the stable's colors. */
export function Scene({ place, picture = backdrop(place), livery, color, onBack, children }: { place: Place; picture?: string; livery?: string; color?: string; onBack: () => void; children?: ReactNode }) {
  const dressed = useTint(color ? livery ?? (place === 'gate' ? 'livery-gate' : null) : null, color);
  return (
    <div className="scene" style={{ backgroundImage: [...(dressed ? [dressed] : []), picture].map((u) => `url(${u})`).join() }}>
      <button className="back" onClick={onBack} aria-label="Back"><svg viewBox="0 0 24 24"><path d="M15 4 7 12l8 8" /></svg></button>
      {children}
    </div>
  );
}
export const Rows = ({ rows }: { rows: [string, ReactNode, string?][] }) => <dl className="rows2">{rows.map(([k, v, c]) => <div key={k}><dt>{k}</dt><dd className={c}>{v}</dd></div>)}</dl>;

/** A horse in one of your stalls, or out in your paddock. */
export function OwnHorse({ h, view, tell, onBack, onBreed, first = 'stats' }: { h: HorseView; view: SeasonView; tell: Tell; onBack: () => void; onBreed?: () => void; first?: Page }) {
  const [page, setPage] = useState<Page>(first);
  const ranch = view.now.step === 'ranch';
  const works = h.place === 'racing';
  const tabs: [Page, string][] = [['stats', 'Stats'], ...(works ? [['train', 'Training'], ['feed', 'Feed'], ['tack', 'Tack'], ['vet', 'Vet']] as [Page, string][] : []), ['family', 'Family'], ['more', 'Options']];
  return (
    <>
      <Scene place={h.place === 'breeding' ? 'white' : 'red'} onBack={onBack}><Portrait hide={h.hide} shot="body" foal={h.foal} wears={view.table.find((s) => s.id === view.me.id)?.color} /></Scene>
      <div className="pane">
        <h1>{h.name}{!h.foal && <State h={h} />}</h1>
        <p className="sub">{h.about}. {h.foal ? `By ${h.sire}` : h.style}</p>
        <div className="tabs" role="tablist">{tabs.map(([t, n]) => <button key={t} role="tab" aria-selected={page === t} onClick={() => setPage(t)}>{n}{t === 'more' && h.offers.length > 0 && <i className="dot" />}</button>)}</div>
        {page === 'stats' && <Stats h={h} />}
        {page === 'train' && <Training h={h} view={view} tell={tell} />}
        {page === 'feed' && <Feeding h={h} tell={tell} ranch={ranch} />}
        {page === 'tack' && <Harness h={h} view={view} tell={tell} />}
        {page === 'vet' && <Vet h={h} view={view} tell={tell} />}
        {page === 'family' && <Family h={h} view={view} tell={tell} onBreed={onBreed} />}
        {page === 'more' && <Options h={h} view={view} tell={tell} />}
      </div>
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

const TEACHES: Record<JobName, Ability | null> = { speed: 'speed', accel: 'accel', stamina: 'stamina', agility: 'agility', grit: 'grit', school: null, rest: null };
/** What each ability does in a race, so nobody has to guess what the work is for. */
const DOES: Record<Ability, string> = {
  speed: 'Top pace. It counts most in short races.',
  accel: 'Leaves the gate faster and quickens when asked.',
  stamina: 'Holds its pace for longer. It counts most in long races.',
  agility: 'Keeps its speed on turns, changes lanes faster and slips through gaps.',
  grit: 'Copes with mud, stays calm in a crowd and rallies late.',
};
const WORKS = JOBS.filter((j) => j !== 'rest');

/** What it does this week: which work, and how hard. */
export function Training({ h, view, tell }: { h: HorseView; view: SeasonView; tell: Tell }) {
  const ranch = view.now.step === 'ranch', { job } = h, rests = job.name === 'rest';
  // Coming back from a rest goes to the work it last did here, or the one it needs most.
  const [last, setLast] = useState<JobName>(() => (rests ? WORKS.reduce((a, b) => (h.jobs[b].easy.gain > h.jobs[a].easy.gain ? b : a)) : job.name));
  if (view.me.onBye) return <p className="say">Your stable is on its bye, so every horse rests.</p>;
  if (h.out) return <p className="say">{h.out}. {h.out.startsWith('Suspended') ? 'It stays home until the ban is over' : 'It rests until it heals'}.</p>;
  if (h.carrying) return <p className="say">She is in foal, so she rests for the year.</p>;
  const two = view.me.levels.track >= PAIRS_AT, also = two ? job.also : undefined;
  const set = (name: JobName, hard: boolean, second?: Ability) => { if (name !== 'rest') setLast(name); tell({ type: 'job', horse: h.id, job: { name, hard, ...(second && { also: second }) } }); };
  /** On a good track a second tap adds an ability, a third replaces the older one, and tapping a chosen one drops it. */
  const choose = (j: JobName) => {
    const had = TEACHES[job.name], a = TEACHES[j];
    if (!two || !had || !a) set(j, job.hard);
    else if (j === job.name) set(also ?? j, job.hard);
    else if (j === also) set(job.name, job.hard);
    else set(also ?? job.name, job.hard, a);
  };
  const pace = job.hard ? 'hard' : 'easy', now = h.jobs[job.name][pace], builds = [TEACHES[job.name], also].filter((a): a is Ability => !!a);
  const up = (a: Ability) => { const { gain } = h.jobs[a][pace]; return `${ABILITY[a]} ${gain >= 0.05 ? `+${gain.toFixed(1)}` : 'at its best'}`; };
  return (
    <>
      <div className="works">
        {WORKS.map((j) => {
          const g = h.jobs[j][pace], a = TEACHES[j];
          return <button key={j} aria-pressed={job.name === j || also === j} disabled={!ranch} onClick={() => choose(j)}><Icon name={j} /><b>{JOB_NAMES[j]}<small>{a ? `${ABILITY[a]} ${h.abilities[a]}` : 'Manners'}</small></b>{a && <em>{g.gain >= 0.05 ? `+${g.gain.toFixed(1)}` : 'Best'}</em>}</button>;
        })}
      </div>
      <div className="seg3">
        <button aria-pressed={rests} disabled={!ranch} onClick={() => set('rest', false)}>Rest</button>
        <button aria-pressed={!rests && !job.hard} disabled={!ranch} onClick={() => set(rests ? last : job.name, false, also)}>Easy</button>
        <button aria-pressed={!rests && job.hard} disabled={!ranch || h.care === 'ice'} onClick={() => set(rests ? last : job.name, true, also)}>Hard</button>
      </div>
      <p className="then">{ranch ? <><b>{rests ? 'Recovers fastest' : builds.length ? builds.map(up).join(', ') : 'Calmer, and steadier in traffic'}</b><span className={now.shape}>{now.shape} by race day</span></> : 'Work is set at the ranch.'}</p>
      {ranch && !rests && builds.length > 0 && <p className="fine">{builds.map((a) => (two ? `${ABILITY[a]}: ${DOES[a]}` : DOES[a])).join(' ')}</p>}
    </>
  );
}

const TASTES = { loves: 'Its favorite. Extra condition', fine: '', dislikes: 'Dislikes it. Loses condition', sick: 'Makes it ill. Never feed it this' };
export function Feeding({ h, tell, ranch }: { h: HorseView; tell: Tell; ranch: boolean }) {
  return (
    <>
      <div className="choices tall slim">
        {FEEDS.map((f) => (
          <button key={f} aria-pressed={h.feed === f} disabled={!ranch} onClick={() => tell({ type: 'feed', horse: h.id, feed: f })}>
            <b>{FEED[f].name}<small>{h.tastes[f] && h.tastes[f] !== 'fine' ? <span className={h.tastes[f] === 'loves' ? 'gold' : 'Tired'}>{TASTES[h.tastes[f]!]}</span> : FEED[f].does}</small></b>
            <em>{FEED[f].cost ? short(FEED[f].cost) : 'Free'}<small className={h.feeds[f].shape}>{h.feeds[f].shape}</small></em>
          </button>
        ))}
      </div>
      <p className="fine">{h.fed && <b>{h.fed} </b>}{h.favorite && h.tried.length === FEEDS.length ? 'You know its stomach inside out.' : `Every horse has a favorite, and most have one they dislike. A few can’t handle a feed at all. A week on it tells you. Not tried yet: ${FEEDS.filter((f) => !h.tried.includes(f)).map((f) => FEED[f].name.toLowerCase()).join(', ')}.`}</p>
    </>
  );
}

/** What it wears to race. Tap a piece to see who it is for before paying for it. */
function Harness({ h, view, tell }: { h: HorseView; view: SeasonView; tell: Tell }) {
  const [at, setAt] = useState<Piece | null>(h.tack), open = view.now.step === 'ranch' || view.now.step === 'prep';
  const word = (p: Piece): [string, string] => {
    const { raced, fit, guess } = h.fits[p];
    if (fit !== null) return fit > 0 ? ['Suits it', 'Peak'] : fit < 0 ? ['Upsets it', 'Tired'] : ['No difference', 'dim'];
    return raced || guess === null ? ['Not tried', 'dim'] : guess > 0 ? ['Should suit it', 'Fresh'] : guess < 0 ? ['May upset it', 'Tired'] : ['Not tried', 'dim'];
  };
  const t = at && TACK[at], own = at && h.kit.includes(at);
  return (
    <>
      <div className="choices slim tiles">
        <button aria-pressed={at === null} onClick={() => { setAt(null); if (open && h.tack) tell({ type: 'tack', horse: h.id, piece: null }); }}><b>Plain bridle<small>{h.tack ? 'Take it all off' : 'Nothing extra'}</small></b><em>{h.tack ? '' : 'On'}</em></button>
        {PIECES.map((p) => <button key={p} aria-pressed={at === p} onClick={() => setAt(p)}><b>{TACK[p].name}<small className={word(p)[1]}>{word(p)[0]}</small></b><em>{h.tack === p ? 'On' : h.kit.includes(p) ? 'Yours' : short(PIECE_COST)}</em></button>)}
      </div>
      {t && at ? (
        <div className="box">
          <p>{t.does}.</p>
          <Rows rows={[['Helps', t.good], ['Bothers', t.bad], ['Works on', `${ABILITY[t.on[0]]}, ${ABILITY[t.on[1]]}`]]} />
          {h.tack !== at && <button className="main" disabled={!open || (!own && view.me.cash < PIECE_COST)} onClick={() => tell({ type: 'tack', horse: h.id, piece: at })}>{!open ? 'Tack is declared with the entries' : own ? 'Put it on' : `Buy it for ${money(PIECE_COST)}`}</button>}
          {h.tack === at && !h.fits[at].raced && <p className="fine">Its first race in it is a trial, at half the effect. Then you’ll know for sure.</p>}
        </div>
      ) : <p className="fine">A piece that suits a horse adds a point to two abilities, or hides a bad habit. The wrong one does the opposite. Its temper and habits tell you which.</p>}
    </>
  );
}

const ANSWERS: Record<Answer, string> = { best: 'It answers best to this', fine: '', weak: 'Hardly works on this horse', allergic: 'It is allergic to this' };
const TONE: Record<Answer, string> = { best: 'Peak', fine: '', weak: 'Tired', allergic: 'Exhausted' };
/** What the vet sees, and what can be done about it this week. */
function Vet({ h, view, tell }: { h: HorseView; view: SeasonView; tell: Tell }) {
  const { me, now } = view, half = view.costs.vet;
  if (h.out?.startsWith('Suspended')) return <><Rows rows={[['Drug test', 'Failed'], ['Ban', h.out]]} /><p className="fine">It can’t race or train until the ban is over.</p></>;
  if (h.out) return <><Rows rows={[['Injury', h.hurt![0]!.toUpperCase() + h.hurt!.slice(1)], ['Back', h.out]]} /><p className="fine">{h.out === 'Racing days are over' ? h.sex === 'gelding' ? 'You can sell it under Options, to a quiet home.' : 'It can still have foals. Retire it to your breeding barn under Options.' : 'It rests until it heals. Only time helps now.'}</p></>;
  const ranch = now.step === 'ranch', known = h.legs !== null, done = !!h.care, tested = FAMILIES.every((f) => h.meds[f]);
  const care = (c: Care) => {
    const { name, does, cost, family } = CARE[c], how = family ? h.meds[family] : undefined, n = h.doses[c] ?? 0, legs = c === 'ice' || c === 'inject' || c === 'bute';
    const says = how && how !== 'fine' ? ANSWERS[how] : !legs && n > 0 ? `${does}. Weaker each time in a year` : does;
    return <button key={c} aria-pressed={h.care === c} disabled={!ranch || done || how === 'allergic' || me.cash < cost * half || (legs && h.legs === 0)} onClick={() => tell({ type: 'vet', horse: h.id, care: c })}><b>{name}<small className={how && TONE[how]}>{c === 'inject' && how === 'best' ? 'Works best. Sound, and it can still race' : says}</small></b><em>{h.care === c ? 'Done' : money(cost * half)}</em></button>;
  };
  return (
    <>
      <Rows rows={[['Legs', known ? LEGS[h.legs!] : 'Nothing shows', known && h.legs ? (h.legs === 2 ? 'Tired' : 'Fair') : undefined], ['Condition', h.points === null ? h.shape : `${h.shape}, ${h.points}`, h.shape], ...(h.dope ? [['On the quiet', h.dope] as [string, string]] : [])]} />
      {!known && <button className="act" disabled={!ranch || me.cash < CHECK * half} onClick={() => tell({ type: 'vet', horse: h.id, care: 'check' })}><b>Have the vet look<small>Finds soreness before it shows</small></b><em>{money(CHECK * half)}</em></button>}
      <div className="choices slim">{CARES.map(care)}</div>
      <p className="fine">{done ? 'Treated for this week.' : tested && h.legs !== 2 ? `Its blood is tested. ${FAMILIES.some((f) => h.meds[f] === 'allergic') ? 'It is allergic to anything marked' : 'It has no allergies'}. One treatment a week.` : h.legs === 2 ? 'Racing it like this risks a bad injury, and the track vet may not let it run.' : 'One treatment a week. A week of rest also takes soreness down a step, for free.'}</p>
      {!tested && <button className="act" disabled={!ranch || me.cash < BLOODS * half} onClick={() => tell({ type: 'vet', horse: h.id, care: 'blood' })}><b>Test its blood<small>Allergies, and which medicines suit it, for good</small></b><em>{money(BLOODS * half)}</em></button>}
    </>
  );
}

const Kin = ({ label, b }: { label: string; b: Branch | null }) => (
  <div className="kin"><small>{label}</small><b>{b?.name ?? 'Unknown'}</b><span>{b?.wins ? `${b.wins} ${b.wins === 1 ? 'win' : 'wins'}` : ''}</span><p>{b?.sire ?? 'Unknown'}<br />{b?.dam ?? 'Unknown'}</p></div>
);
export const CLOSE = { none: '', related: 'Shares a grandparent. A weaker foal', close: 'Close family. A much weaker foal' };

function Family({ h, view, tell, onBreed }: { h: HorseView; view: SeasonView; tell: Tell; onBreed?: () => void }) {
  const tree = view.family[h.id]!;
  return (
    <>
      <div className="tree"><Kin label="Sire" b={tree.sire} /><Kin label="Dam" b={tree.dam} /></div>
      {h.carrying && <p className="say">In foal to {h.carrying}. {view.now.week < 4 ? 'The foal comes in week 4.' : ''}</p>}
      {h.sex === 'filly' && !h.foal && !h.carrying && (h.breed || !onBreed ? <p className="fine">{h.breed ?? 'Breeding is done at the ranch'}.</p> : <><button className="main" onClick={onBreed}>Choose a stallion</button>{h.place === 'racing' && <p className="fine">She would sit out the rest of this year’s races.</p>}</>)}
      {h.sex === 'colt' && h.place === 'breeding' && <Fee h={h} visits={view.me.visits} tell={tell} />}
      {h.foal && <Rename h={h} tell={tell} />}
    </>
  );
}

/** Raises and lowers a price in round steps. */
function Price({ value, set, min = 1_000 }: { value: number; set: (n: number) => void; min?: number }) {
  const step = (n: number) => (n < 20_000 ? 1_000 : n < 100_000 ? 5_000 : n < 500_000 ? 25_000 : 100_000);
  return <div className="price"><button aria-label="Lower" onClick={() => set(Math.max(min, value - step(value - 1)))}>−</button><b>{money(value)}</b><button aria-label="Higher" onClick={() => set(value + step(value))}>+</button></div>;
}
function Fee({ h, visits, tell }: { h: HorseView; visits: number; tell: Tell }) {
  const [fee, setFee] = useState(h.fee ?? h.fair);
  return (
    <div className="box">
      <h3>His stud fee<em>{h.covers} of {visits} visits taken</em></h3>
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
  if (sure === 'swap') return <><h3>Who gives up a stall?</h3><div className="stack">{inside.map((x) => <button key={x.id} className="hr" onClick={() => { tell({ type: 'swap', horse: h.id, out: x.id }); setSure(null); }}><Portrait hide={x.hide} /><b>{x.name}<small>{x.about}</small></b><em className={x.shape}>{x.shape}</em></button>)}</div><p className="fine">It waits in the field, and can’t train or race until it has a stall again.</p></>;
  const now = big.find((b) => b[0] === sure);
  if (now) return <div className="sure"><p>{now[2]}</p><div className="pick2"><button className="no" onClick={() => { tell(now[3]); setSure(null); }}>{now[0]}</button><button onClick={() => setSure(null)}>Keep things as they are</button></div></div>;
  return (
    <div className="list">
      {h.offers.map((o) => <Bid key={o.from} h={h} o={o} tell={tell} />)}
      {h.place === 'field' && <button className="act" onClick={() => (full ? setSure('swap') : tell({ type: 'swap', horse: h.id, out: null }))}><b>Bring it into a stall<small>It can’t train or race from the field</small></b><em>{full ? 'Swap' : ''}</em></button>}
      {priced ? (
        <div className="box"><Price value={ask} set={setAsk} /><div className="pick2"><button className="yes" onClick={() => { tell({ type: 'ask', horse: h.id, price: ask }); setPriced(false); }}>Ask this price</button><button onClick={() => { tell({ type: 'ask', horse: h.id, price: null }); setPriced(false); }}>Not for sale</button></div></div>
      ) : <button className="act" onClick={() => setPriced(true)}><b>Name a price<small>Any stable can buy it for that</small></b><em>{h.asking ? short(h.asking) : 'Not for sale'}</em></button>}
      <button className="act" aria-pressed={h.books} onClick={() => tell({ type: 'books', horse: h.id, on: !h.books })}><b>Show everyone its real numbers<small>Buyers pay more for what they can see</small></b><em>{h.books ? 'Yes' : 'No'}</em></button>
      {view.now.step === 'ranch' && <button className="act" aria-pressed={h.consigned} onClick={() => tell({ type: 'consign', horse: h.id, on: !h.consigned })}><b>Send to next year’s auction<small>It sells to the highest bid</small></b><em>{h.consigned ? 'Yes' : 'No'}</em></button>}
      {big.map(([name, side]) => <button key={name} className="act" onClick={() => setSure(name)}><b>{name}</b><em>{side}</em></button>)}
      {h.mayName && <Rename h={h} tell={tell} />}
    </div>
  );
}

/** One offer for your horse: take it, name your own price, or turn it down. */
function Bid({ h, o, tell }: { h: HorseView; o: HorseView['offers'][number]; tell: Tell }) {
  const [more, setMore] = useState(false), [want, setWant] = useState(Math.max(o.amount + 5_000, h.worth - (o.give?.worth ?? 0)));
  const say = (a: { yes: boolean; back?: number }) => tell({ type: 'answer', horse: h.id, from: o.from, ...a });
  return (
    <div className="box offer">
      <p><span><b>{o.name}</b> offers <b>{[o.give?.name, o.amount && money(o.amount)].filter(Boolean).join(' and ')}</b></span></p>
      {o.give && <p className="fine">{o.give.name}: {o.give.about.toLowerCase()}, rated {o.give.tier}, {o.give.record.toLowerCase()}. Worth about {money(o.give.worth)}{o.give.report?.prime ? `, ${o.give.report.prime} at its best` : ''}.</p>}
      {o.back !== null ? <p className="fine">You asked for {money(o.back)}. It’s up to them now.</p> : more ? <><Price value={want} set={setWant} min={o.amount + 1_000} /><div className="pick2"><button className="yes" onClick={() => say({ yes: false, back: want })}>Ask for this</button><button onClick={() => setMore(false)}>Never mind</button></div></>
        : <div className="pick2 three"><button className="yes" onClick={() => say({ yes: true })}>{o.give ? 'Trade' : 'Sell'}</button><button onClick={() => setMore(true)}>Ask more</button><button onClick={() => say({ yes: false })}>No</button></div>}
    </div>
  );
}

/** Someone else's horse: letters, or numbers once a scout has been or its owner shows them. */
export function OtherHorse({ h, view, tell, onBack, children }: { h: Seen; view: SeasonView; tell: Tell; onBack: () => void; children?: ReactNode }) {
  const owner = view.table.find((s) => s.id === h.owner);
  return (
    <>
      <Scene place="gate" color={view.table.find((s) => s.id === view.me.id)?.color} onBack={onBack}><Portrait hide={h.hide} shot="body" foal={h.foal} /></Scene>
      <div className="pane">
        <h1>{h.name}<em>Rated {h.tier}</em></h1>
        <p className="sub">{h.about}. {h.style}</p>
        {h.report ? <Known h={h} /> : <Tiers h={h} />}
        <Rows rows={[['Record', h.record], ['Family', `${h.sire}, ${h.dam}`], ['Owner', owner?.name ?? 'A little-known barn'], ['Worth about', money(h.worth)]]} />
        <Send h={h} tell={tell} />
        {children}
        {!h.report && <p className="fine">Letters run from S down to F and compare it with others its age.</p>}
      </div>
    </>
  );
}
export const Tiers = ({ h }: { h: Pick<Seen, 'tiers'> }) => <div className="tiers">{ABILITIES.map((k) => <div key={k}><b className={`t${h.tiers[k]}`}>{h.tiers[k]}</b><span>{k === 'accel' ? 'Accel' : ABILITY[k]}</span></div>)}</div>;

/** Offers for a horse that isn't for sale at a set price: cash, one of your own horses, or both. */
export function Offer({ h, view, tell }: { h: Seen; view: SeasonView; tell: Tell }) {
  const [amount, setAmount] = useState(h.worth), [give, setGive] = useState<string | null>(null), [picking, setPicking] = useState(false);
  const out = view.offered[h.id], mine = view.me.horses.filter((x) => !x.foal && !x.carrying), swap = mine.find((x) => x.id === give);
  const choose = (x: HorseView | null) => { setGive(x?.id ?? null); setAmount(x ? Math.max(0, h.worth - x.worth) : h.worth); setPicking(false); };
  if (out) return (
    <div className="box">
      <p>You offered {[out.give, out.amount && money(out.amount)].filter(Boolean).join(' and ')}. {out.back === null ? 'It stands until the ranch week ends.' : <b>They want {money(out.back)}{out.give ? ` and ${out.give}` : ''}.</b>}</p>
      <div className="pick2">{out.back !== null && <button className="yes" disabled={view.me.cash < out.back} onClick={() => tell({ type: 'offer', target: h.id, amount: out.back!, ...(out.give && { with: view.me.horses.find((x) => x.name === out.give)?.id }) })}>Agree</button>}<button onClick={() => tell({ type: 'offer', target: h.id, amount: null })}>Take it back</button></div>
    </div>
  );
  if (picking) return <div className="box"><h3>Which horse goes to them?</h3><div className="stack">{mine.map((x) => <button key={x.id} className="hr" onClick={() => choose(x)}><Portrait hide={x.hide} /><b>{x.name}<small>{x.about}</small></b><em>{short(x.worth)}</em></button>)}</div><button className="wide" onClick={() => choose(null)}>Cash only</button></div>;
  const least = swap ? 0 : 1_000;
  return (
    <div className="box">
      <Price value={amount} set={setAmount} min={least} />
      <button className="act white" onClick={() => setPicking(true)}><b>{swap ? `Plus ${swap.name}` : 'Add one of your horses'}<small>{swap ? `Worth about ${money(swap.worth)}. Tap to change` : 'Trade instead of paying it all in cash'}</small></b></button>
      <button className="wide yes" disabled={view.me.cash < amount} onClick={() => tell({ type: 'offer', target: h.id, amount, ...(swap && { with: swap.id }) })}>{view.me.cash < amount ? 'Not enough cash' : swap ? 'Offer the trade' : 'Make an offer'}</button>
    </div>
  );
}
