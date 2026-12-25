// People on the phone: the ones who work for you, the ones who could, and Signing Day.
import { useState, type ReactNode } from 'react';
import { OFFERS, DINNER } from '../engine/staff';
import { Face } from './Face';
import { Rows, Scene } from './HorsePage';
import type { Tell } from './Lists';
import { money, short, Silks } from './pieces';
import { closeUp } from './Portrait';
import type { SeasonView } from './seasonView';
import type { PersonView } from './staffView';

const Letter = ({ p }: { p: PersonView }) => (p.skill === null ? <i className={`tier t${p.letter}`}>{p.letter}</i> : <i className="tier num">{p.skill}</i>);
export const PersonRow = ({ p, open, side }: { p: PersonView; open: (id: string) => void; side?: ReactNode }) => (
  <button className="hr person" onClick={() => open(p.id)}><Face p={p} color={p.boss?.color} /><Letter p={p} /><b>{p.name}<small>{p.gift.name}</small></b><em>{side}</em></button>
);
const TITLE = { jockey: 'Jockey', trainer: 'Trainer' } as const;

/** Everyone who works for you, whether or not they have a bunkhouse to live in. */
export function People({ view, tell, onBack, open, build, look }: { view: SeasonView; tell: Tell; onBack: () => void; open: (id: string) => void; build: ReactNode; look: () => void }) {
  const { me, people, door, word } = view, level = me.levels.bunkhouse, own = people.filter((p) => p.boss?.id === me.id);
  const caller = door && own.find((p) => p.id === door.who), teller = word && own.find((p) => p.id === word.who);
  const seats = level >= 4 ? 2 : 1, jockeys = own.filter((p) => p.role === 'jockey'), trainers = own.filter((p) => p.role === 'trainer');
  const empty = [...Array.from({ length: Math.max(0, seats - jockeys.length) }, () => 'jockey' as const), ...(trainers.length ? [] : ['trainer' as const])];
  return (
    <>
      <Scene place="red" picture={closeUp('bunkhouse', level)} onBack={onBack} />
      <div className="pane">
        <h1>Your people<em>{level ? `Bunkhouse, level ${level}` : 'No bunkhouse yet'}</em></h1>
        {door && caller && (
          <div className="box caller">
            <p><Face p={caller} color={caller.boss?.color} /><span><b>{caller.name}</b>“{door.says}”</span></p>
            <div className="pick2"><button className="yes" onClick={() => tell({ type: 'reply', yes: true })}>{door.yes}</button><button onClick={() => tell({ type: 'reply', yes: false })}>{door.no}</button></div>
            <p className="fine">{door.ifYes}</p>
          </div>
        )}
        {!door && word && teller && <div className="box caller"><p><Face p={teller} color={teller.boss?.color} /><span><b>{teller.name}</b>“{word.says}”</span></p></div>}
        <div className="stack">
          {[...jockeys, ...trainers].map((p) => <PersonRow key={p.id} p={p} open={open} side={<><span className={p.hurt ? 'Tired' : `feel ${p.feels}`}>{p.hurt ?? p.feels}</span><small>{TITLE[p.role]}</small></>} />)}
          {empty.map((role, i) => <button key={role + i} className="hr empty" onClick={look}><i className="portrait head" /><b>No {jockeys.length && role === 'jockey' ? 'second jockey' : role}<small>{role === 'jockey' ? (jockeys.length ? 'A day rider takes your other horse' : 'Day riders take your horses') : 'Training goes on, with no help'}</small></b><em className="link">Find one</em></button>)}
        </div>
        {view.promises.map((t) => <p key={t} className="fine">{t}</p>)}
        <button className="act" onClick={look}><b>Looking for work<small>Jockeys and trainers without a stable</small></b><em>{people.filter((p) => !p.boss).length}</em></button>
        {build}
      </div>
    </>
  );
}
/** Whoever is free to start today. */
export function Looking({ view, onBack, open }: { view: SeasonView; onBack: () => void; open: (id: string) => void }) {
  const [role, setRole] = useState<'jockey' | 'trainer'>('jockey');
  const free = view.people.filter((p) => !p.boss && p.role === role);
  return (
    <>
      <Scene place="red" picture={closeUp('bunkhouse', view.me.levels.bunkhouse)} onBack={onBack} />
      <div className="pane">
        <h1>Looking for work</h1>
        <div className="seg3 two">{(['jockey', 'trainer'] as const).map((r) => <button key={r} aria-pressed={role === r} onClick={() => setRole(r)}>{TITLE[r]}s</button>)}</div>
        {free.length ? <div className="stack">{free.map((p) => <PersonRow key={p.id} p={p} open={open} side={<>{short(p.late)}<small>{p.career}</small></>} />)}</div> : <p className="say">Everyone has a job. The next chance is Signing Day.</p>}
        <p className="fine">{view.now.year === 1 ? 'Every stable starts with the same plain help. Offers open on Signing Day, next winter.' : 'The price covers the rest of this year. On Signing Day everyone chooses again.'}</p>
      </div>
    </>
  );
}

/** One person: what they do, what they care about, and what you can ask of them. */
export function PersonPage({ p, view, tell, onBack, flat }: { p: PersonView; view: SeasonView; tell: Tell; onBack: () => void; flat?: boolean }) {
  const [sure, setSure] = useState(false), [asking, setAsking] = useState(false);
  const { me, now } = view, own = p.boss?.id === me.id, ranch = now.step === 'ranch', signing = now.step === 'signing', word = view.word?.who === p.id ? view.word : null;
  const taken = view.people.filter((x) => x.boss?.id === me.id && x.role === p.role).length >= (p.role === 'jockey' && me.levels.bunkhouse >= 4 ? 2 : 1);
  return (
    <>
      <div className={`scene desk${flat ? ' low' : ''}`}><button className="back" onClick={onBack} aria-label="Back"><svg viewBox="0 0 24 24"><path d="M15 4 7 12l8 8" /></svg></button><Face p={p} color={p.boss?.color} /></div>
      <div className="pane">
        <h1>{p.name}<em>{p.skill === null ? `Rated ${p.letter}` : `Skill ${p.skill}`}</em></h1>
        <p className="sub">{TITLE[p.role]}. {p.career}{p.hurt ? `. ${p.hurt}` : ''}</p>
        {word && <p className="say">“{word.says}”</p>}
        {p.tip && <p className="say">{p.tip}</p>}
        <div className="facts">{[p.gift, p.way, p.nature].map((f) => <p key={f.name}><b>{f.name}</b><span>{f.does}</span></p>)}</div>
        <Rows rows={[['Record', p.record], ['Earned', money(p.purse)], ...(own ? [] : [['Works for', p.boss?.name ?? 'Nobody'] as [string, string]]), ['Feels about you', p.feels, `feel ${p.feels}`]]} />
        {signing && <Bid key={p.asks} p={p} view={view} tell={tell} />}
        {own && !signing && p.horses.length > 0 && (asking ? <><h3>Ask about which horse?</h3><div className="stack">{p.horses.map((h) => <button key={h.id} className="hr small" disabled={p.role === 'jockey' && !h.known} onClick={() => { tell({ type: 'opinion', who: p.id, horse: h.id }); setAsking(false); }}><b>{h.name}<small>{h.says}</small></b>{p.role === 'jockey' && <em>Rides it at {h.skill}</em>}</button>)}</div></>
          : ranch && <div className="tiles"><button disabled={p.asked} onClick={() => setAsking(true)}><b>Ask about a horse</b><small>{p.asked ? 'Ask again next week' : p.role === 'jockey' ? 'If they have ridden it' : 'Where it can still improve'}</small></button><button disabled={p.fed || me.cash < DINNER} onClick={() => tell({ type: 'dinner', who: p.id })}><b>Buy dinner</b><small>{p.fed ? 'Once a year is plenty' : `${money(DINNER)}. They warm to you`}</small></button></div>)}
        {!own && !p.boss && !signing && <button className="main" disabled={taken || now.year === 1 || p.late > Math.max(me.cash, 25_000)} onClick={() => { tell({ type: 'hire', who: p.id }); onBack(); }}>{now.year === 1 ? 'Offers open next winter' : taken ? `You already have a ${p.role}` : `Hire for ${money(p.late)}`}</button>}
        {own && now.year > 1 && (ranch || now.step === 'auction') && (sure ? <div className="sure"><p>{p.name} leaves today, and won’t be happy about it. What you paid stays paid.</p><div className="pick2"><button className="no" onClick={() => { tell({ type: 'letGo', who: p.id }); onBack(); }}>Let {p.name} go</button><button onClick={() => setSure(false)}>Never mind</button></div></div> : <button className="act" onClick={() => setSure(true)}><b>Let {p.name} go</b></button>)}
        {p.role === 'jockey' && !signing && <p className="fine">A jockey takes 10% of a win and 5% of second to fifth, and rides a horse better each time, up to three races.</p>}
        {p.role === 'trainer' && !signing && <p className="fine">A trainer takes 10% of what your horses win, and does a little more for a horse each week they have it.</p>}
      </div>
    </>
  );
}

/** Your secret offer to one person. */
function Bid({ p, view, tell }: { p: PersonView; view: SeasonView; tell: Tell }) {
  const [amount, setAmount] = useState(p.bid ?? p.asks);
  const out = view.people.filter((x) => x.bid !== null && x.role === p.role && x.id !== p.id).length, full = p.bid === null && out >= OFFERS;
  const step = amount < 30_000 ? 1_000 : 5_000, same = p.bid === amount;
  return (
    <div className="box">
      <h3>Your offer<em>{p.name.split(' ').pop()} asks {money(p.asks)}</em></h3>
      <div className="price"><button aria-label="Lower" disabled={amount <= p.asks} onClick={() => setAmount(Math.max(p.asks, amount - step))}>−</button><b>{money(amount)}</b><button aria-label="Higher" onClick={() => setAmount(amount + step)}>+</button></div>
      <div className="pick2"><button className="yes" disabled={same || full} onClick={() => tell({ type: 'sign', who: p.id, amount })}>{full ? `All ${OFFERS} offers are out` : same ? 'Offer is in' : p.bid === null ? 'Make this offer' : 'Change it to this'}</button>{p.bid !== null && <button onClick={() => { setAmount(p.asks); tell({ type: 'sign', who: p.id, amount: null }); }}>Take it back</button>}</div>
    </div>
  );
}

/** Signing Day on the phone: everyone who rides or trains, and your secret offers to them. */
export function SigningDay({ view, open }: { view: SeasonView; open: (id: string) => void }) {
  const [role, setRole] = useState<'jockey' | 'trainer'>('jockey');
  const all = view.people.filter((p) => p.role === role), offers = all.filter((p) => p.bid !== null), seats = role === 'jockey' && view.me.levels.bunkhouse >= 4 ? 2 : 1;
  const where = (p: PersonView) => (p.boss?.id === view.me.id ? 'With you now' : p.boss?.name ?? 'Free');
  const row = (p: PersonView) => <PersonRow key={p.id} p={p} open={open} side={p.bid !== null ? <><span className="link">{short(p.bid)}</span><small>Your offer</small></> : <>{short(p.asks)}<small>{p.career === 'Last season' || p.career === 'Newcomer' ? p.career : where(p)}</small></>} />;
  return (
    <div className="pane flat">
      <h1>Signing Day<em>{offers.length} of {OFFERS} offers</em></h1>
      <div className="seg3 two">{(['jockey', 'trainer'] as const).map((r) => <button key={r} aria-pressed={role === r} onClick={() => setRole(r)}>{TITLE[r]}s</button>)}</div>
      {offers.length > 0 ? <div className="stack picked">{offers.map(row)}</div> : <p className="say">No offer out. Without a {role}, {role === 'jockey' ? 'day riders take your horses' : 'your horses train with no help'}.</p>}
      <p className="fine">Offers are secret, and you pay only {seats > 1 ? 'the two' : 'the one'} who {seats > 1 ? 'sign' : 'signs'}. The best people choose first, and like stables they feel warm about.</p>
      <div className="stack">{all.filter((p) => p.bid === null).map(row)}</div>
      {view.farewells.map((t) => <p key={t} className="fine">{t}</p>)}
    </div>
  );
}
/** The names, as the TV reads them out. */
export function Signings({ view }: { view: SeasonView }) {
  const mine = view.signed.filter((x) => x.to?.name === view.me.name);
  return (
    <div className="pane flat">
      <h1>Signing Day<em>{view.moreToSign ? 'Watch the TV' : 'All signed'}</em></h1>
      {mine.length > 0 && <><h2>Joining you</h2><div className="stack">{mine.map((x) => <p key={x.id} className="hr person"><Face p={x} color={x.to?.color} /><i className={`tier t${x.letter}`}>{x.letter}</i><b>{x.name}<small>{x.gift}</small></b><em>{short(x.for)}<small>{x.note}</small></em></p>)}</div></>}
      {!view.moreToSign && !mine.some((x) => x.role === 'jockey') && <p className="say">No jockey signed with you. Day riders take your horses until you hire one at the ranch.</p>}
      {!view.moreToSign && !mine.some((x) => x.role === 'trainer') && <p className="say">No trainer signed with you. You can hire one at the ranch.</p>}
      <h2>Everyone else</h2>
      <div className="stack">{[...view.signed].reverse().filter((x) => !mine.includes(x)).map((x) => <p key={x.id} className="hr person"><Face p={x} color={x.to?.color} /><i className={`tier t${x.letter}`}>{x.letter}</i><b>{x.name}<small>{x.note}</small></b><em>{x.to ? <><Silks color={x.to.color} /><small>{x.to.name}</small></> : 'Free'}</em></p>)}</div>
    </div>
  );
}
