// The ranch on a phone. The menu is the ranch itself, seen from above: tap a building to work there.
// A red dot on a building means something in it needs its owner.
import { useState, type CSSProperties, type ReactNode } from 'react';
import { WEEKS, type Slot } from '../engine/calendar';
import { BUILDING_NAMES, OPEN, stageOf, type Building } from '../engine/buildings';
import { ABILITIES } from '../engine/horse';
import { SELLER } from '../engine/shady';
import { JOB_NAMES } from '../engine/season';
import type { Say, See } from './host';
import { ABILITY, CLOSE, Feeding, OwnHorse, Scene, State, stateOf, Tiers, Training, type Page } from './HorsePage';
import { Clock, HorseRow, Market, Other, placeOf, Rivals, type Tell } from './Lists';
import { money, short, Silks } from './pieces';
import { Build } from './Build';
import { Face } from './Face';
import { Office, Ray, RAY } from './Office';
import { Scouts } from './Scouts';
import { Looking, People, PersonPage } from './Staff';
import { closeUp, lots, mapOf, Portrait, Tinted } from './Portrait';
import { terms } from './SeasonPhone';
import type { HorseView, SeasonView, StudView } from './seasonView';

type Spot = 'people' | 'build' | 'vet' | 'track' | 'barn' | 'breeding' | 'paddock' | 'gate' | 'office' | 'scouting';
/** The front office opens from the cash at the top as well. */
type Sign = Spot;
type At = { at: Exclude<Spot, 'build'> | 'rivals' | 'scouts' | 'looking' | 'ray' } | { at: 'build'; what: Building } | { at: 'horse'; id: string; page: Page } | { at: 'person'; id: string } | { at: 'feed'; id: string } | { at: 'studs'; mare: string | null } | { at: 'stud'; id: string; mare: string | null };
/** Where each sign stands on the picture, in hundredths of its width and height. */
const SIGNS: Record<Sign, [number, number]> = { track: [61, 27.5], barn: [1.5, 46.5], breeding: [66, 43.5], vet: [76, 55], people: [71, 67], paddock: [7, 62.5], gate: [63, 86.5], build: [9, 85.5], office: [70, 76], scouting: [12, 74] };
/** Where horses stand on it. */
const GRASS: [number, number][] = [[24, 62], [37, 65], [15, 65.5], [32, 59], [41, 60], [17, 60], [28, 66.5], [41, 67]];
const RAIL: [number, number] = [56, 43.2];

export function Yard({ see, say }: { see: Extract<See, { phase: 'season' }>; say: (s: Say) => void }) {
  const { view } = see, { me } = view;
  const [path, setPath] = useState<At[]>([]);
  const [visited, setVisited] = useState<Spot[]>([]);
  const [read, setRead] = useState<string[]>([]);
  const [chosen, setChosen] = useState<string | null>(null);
  const tell: Tell = (ask) => say({ k: 'season', ask });
  const here = path[path.length - 1];
  const go = (to: At) => setPath([...path, to]);
  const back = () => setPath(path.slice(0, -1));
  const visit = (s: Spot) => { setVisited([...visited, s]); go(s === 'build' ? { at: s, what: 'racing' } : { at: s }); };
  const improve = (what: 'racing' | 'breeding' | 'vet' | 'office' | 'scouting') => <button className="act" onClick={() => go({ at: 'build', what })}><b>{what === 'scouting' ? (me.levels.scouting ? 'Improve the scouting office' : 'Build a scouting office') : what === 'office' ? (me.levels.office ? 'Improve the front office' : 'Build a front office') : `Improve this ${what === 'vet' ? 'clinic' : 'barn'}`}<small>{what === 'scouting' ? 'More free trips, and closer guesses' : what === 'office' ? 'Sponsors pay 15% more for each level' : `${BUILDING_NAMES[what]}, level ${me.levels[what]}`}</small></b><em>{((p) => (p ? short(p) : 'Best'))(view.costs.build[what])}</em></button>;
  const racing = me.horses.filter((h) => h.place === 'racing');
  const open = (id: string, page: Page = 'stats') => go({ at: 'horse', id, page });

  const page = (): ReactNode => {
    if (!here) return null;
    switch (here.at) {
      case 'build': return <Build what={here.what} view={view} color={see.color} onBack={back} choose={(what) => setPath([...path.slice(0, -1), { at: 'build', what }])} tell={tell} />;
      case 'people': return <People view={view} tell={tell} onBack={back} open={(id) => go({ at: 'person', id })} look={() => go({ at: 'looking' })} build={<button className="act" onClick={() => go({ at: 'build', what: 'bunkhouse' })}><b>{me.levels.bunkhouse ? 'Improve the bunkhouse' : 'Build a bunkhouse'}<small>People ask for less, and warm to you faster</small></b><em>{((p) => (p ? short(p) : 'Best'))(view.costs.build.bunkhouse)}</em></button>} />;
      case 'looking': return <Looking view={view} onBack={back} open={(id) => go({ at: 'person', id })} />;
      case 'person': { const p = view.people.find((x) => x.id === here.id); return p && <PersonPage p={p} view={view} tell={tell} onBack={back} />; }
      case 'track': {
        const h = racing.find((x) => x.id === chosen) ?? racing[0];
        return (
          <>
            <Scene place="track" onBack={back}>{h && !me.onBye && h.job.name !== 'rest' && <Portrait key={h.id} hide={h.hide} shot="gallop" rider={see.color} />}{h && (me.onBye || h.job.name === 'rest') && <Portrait hide={h.hide} shot="body" />}</Scene>
            <div className="pane">
              {h ? (
                <>
                  <h1>{h.name}<State h={h} /></h1>
                  <div className="sub fed"><span>Best at {h.best}</span><button onClick={() => go({ at: 'build', what: 'track' })}>Improve</button><button className="feedbtn" onClick={() => go({ at: 'feed', id: h.id })}>Feed</button></div>
                  <div className="chips">{racing.map((x) => <button key={x.id} aria-pressed={x === h} aria-label={x.name} onClick={() => setChosen(x.id)}><Portrait hide={x.hide} /></button>)}</div>
                  <Training key={h.id} h={h} view={view} tell={tell} />
                </>
              ) : <Empty title="Training track" text="You have no racehorse to train. Look for one at the front gate." />}
            </div>
          </>
        );
      }
      case 'feed': {
        const h = me.horses.find((x) => x.id === here.id);
        return h && <><Scene place="red" onBack={back}><Portrait hide={h.hide} shot="body" /></Scene><div className="pane"><h1>{h.name}<em className={h.shape}>{h.shape}</em></h1><p className="sub">What goes in the tub</p><Feeding h={h} tell={tell} ranch /></div></>;
      }
      case 'barn': return (
        <>
          <Scene place="red" picture={closeUp('racing', me.levels.racing)} onBack={back} />
          <div className="pane">
            <h1>Racing barn<em>{racing.length} of {me.stalls.racing} stalls</em></h1>
            <div className="stack">
              {racing.map((h) => <HorseRow key={h.id} h={h} open={(id) => open(id, h.offers.length ? 'more' : h.legs ? 'vet' : 'stats')} />)}
              {Array.from({ length: me.stalls.racing - racing.length }, (_, i) => <button key={i} className="hr empty" onClick={() => visit('gate')}><i className="portrait head" /><b>Empty stall<small>Find a horse at the front gate</small></b></button>)}
            </div>
            <Bye view={view} tell={tell} />
            {improve('racing')}
          </div>
        </>
      );
      case 'vet': return (
        <>
          <Scene place="red" picture={closeUp('vet', me.levels.vet)} onBack={back} />
          <div className="pane">
            <h1>Vet clinic<em>Level {me.levels.vet}</em></h1>
            {racing.length ? <div className="stack">{racing.map((h) => <HorseRow key={h.id} h={h} open={(id) => open(id, 'vet')} />)}</div> : <p className="say">You have no racehorses to look after.</p>}
            {improve('vet')}
          </div>
        </>
      );
      case 'breeding': return <Breeding view={view} onBack={back} open={open} go={go} improve={improve('breeding')} />;
      case 'paddock': {
        const out = me.horses.filter((h) => h.seen === 'paddock');
        return (
          <>
            <Scene place="red" onBack={back}>{out[0] && <Portrait hide={out[0].hide} shot="body" foal={out[0].foal} />}</Scene>
            <div className="pane">
              <h1>Paddock</h1>
              {out.length ? <div className="stack">{out.map((h) => <HorseRow key={h.id} h={h} open={(id) => open(id, h.foal ? 'stats' : 'more')} side={h.place === 'racing' ? undefined : <small>{placeOf(h)}</small>} />)}</div> : <p className="say">Nobody is out here. Horses you rest spend the week in the paddock, and foals grow up in it.</p>}
              {out.some((h) => h.foal) && <p className="fine">Foals cost nothing to keep. They move to the barn when they turn 2.</p>}
            </div>
          </>
        );
      }
      case 'scouting': return (
        <>
          <Scene place="red" picture={closeUp('scouting', me.levels.scouting)} onBack={back} />
          <div className="pane"><h1>Scouting office<em>Level {me.levels.scouting}</em></h1><Scouts view={view} open={open} tell={tell} build={improve('scouting')} /></div>
        </>
      );
      case 'gate': case 'rivals': case 'scouts': return (
        <>
          <Scene place="gate" color={see.color} onBack={back} />
          <div className="pane">
            <div className="seg3">{([['gate', 'For sale'], ['rivals', 'Rivals'], ['scouts', 'Scouts']] as const).map(([at, says]) => <button key={at} aria-pressed={here.at === at} onClick={() => setPath([...path.slice(0, -1), { at }])}>{says}</button>)}</div>
            {here.at === 'gate' ? <Market view={view} open={open} tell={tell} /> : here.at === 'rivals' ? <Rivals view={view} open={open} /> : <Scouts view={view} open={open} tell={tell} build={me.levels.scouting ? null : improve('scouting')} />}
          </div>
        </>
      );
      case 'office': return <Office view={view} tell={tell} color={see.color} onBack={back} ray={() => go({ at: 'ray' })} build={improve('office')} />;
      case 'ray': return <Ray view={view} tell={tell} onBack={back} />;
      case 'studs': return <Stallions view={view} mare={me.horses.find((h) => h.id === here.mare)} onBack={back} open={(id) => go({ at: 'stud', id, mare: here.mare })} />;
      case 'stud': {
        const stud = view.studs.find((s) => s.id === here.id);
        return stud && <Stallion s={stud} view={view} mare={me.horses.find((h) => h.id === here.mare)} onBack={back} breed={(mare) => { tell({ type: 'breed', horse: mare, stud: stud.id }); setPath(path.filter((p) => p.at !== 'stud' && p.at !== 'studs')); }} />;
      }
      case 'horse': {
        const own = me.horses.find((h) => h.id === here.id);
        if (own) return <OwnHorse key={own.id} h={own} view={view} tell={tell} onBack={back} onBreed={() => go({ at: 'studs', mare: own.id })} first={here.page} />;
        const other = [...view.market, ...view.table.flatMap((s) => s.horses), ...view.scouted].find((h) => h.id === here.id);
        return other && <Other h={other} view={view} tell={tell} onBack={back} />;
      }
    }
  };
  const shown = page();
  return (
    <main className={`phone season yard${shown ? '' : ' home'}`}>
      <header>
        {!shown && <button className="us" onClick={() => visit('people')} aria-label={`${me.name}, your people`}><Silks color={see.color} /><b>{me.name}<small>{me.legend} Legend</small></b></button>}
        {view.left !== null && <Clock left={view.left} />}
        <button onClick={() => visit('office')} className={me.cash < 0 ? 'owed' : ''} aria-label={`Money, ${money(me.cash)}`}>{short(me.cash)}{!shown && needs(view, visited).office && <i className="dot" />}</button>
      </header>
      {see.why && <p className="why" role="alert">{see.why}.</p>}
      {shown ? <section className="body" key={JSON.stringify(here)}>{shown}</section> : <Map view={view} color={see.color} visited={visited} visit={visit} open={open} tell={tell} ray={() => go({ at: 'ray' })} read={read} onRead={(n) => setRead([...read, n])} />}
    </main>
  );
}

const Empty = ({ title, text }: { title: string; text: string }) => <><h1>{title}</h1><p className="say">{text}</p></>;

/** What needs its owner, building by building. Offers stay lit; the rest go out once you have been to look. */
function needs({ me, now, office, costs }: SeasonView, visited: Spot[]): Record<Spot, boolean> {
  const at = (...places: HorseView['place'][]) => me.horses.filter((h) => places.includes(h.place)), offered = (hs: HorseView[]) => hs.some((h) => h.offers.length > 0);
  const racing = at('racing'), room = racing.length < me.stalls.racing;
  const ailing = racing.some((h) => h.legs === 2 && !h.care && !me.onBye);
  const fresh = (s: Spot, on: boolean) => on && !visited.includes(s);
  return {
    track: fresh('track', !me.onBye && racing.some((h) => h.job.name === 'rest' && h.shape === 'Peak' && !h.carrying)),
    // Bad legs light up the clinic, or the barn while there isn't one.
    vet: me.levels.vet > 0 && ailing,
    barn: offered(racing) || (me.levels.vet < 1 && ailing),
    breeding: offered(at('breeding')) || fresh('breeding', at('breeding').some((h) => h.sex === 'filly' && !h.breed && !h.carrying)),
    people: false, // whoever is at the door says so on the map itself
    paddock: offered(at('field')) || fresh('paddock', at('field').some((h) => (h.foal ? h.mayName && now.week === 4 : room))),
    gate: fresh('gate', racing.length === 0),
    // The last chance to use up the year's building.
    build: fresh('build', now.week === WEEKS && me.built < costs.builds && OPEN.some((b) => (costs.build[b] ?? Infinity) <= me.cash)),
    scouting: false,
    office: office.pitches.length > 0 || fresh('office', me.cash < 0),
  };
}

function Map({ view, color, visited, visit, open, tell, ray, read, onRead }: { ray: () => void; read: string[]; onRead: (note: string) => void; view: SeasonView; color: string; visited: Spot[]; visit: (s: Spot) => void; open: (id: string, page?: Page) => void; tell: Tell }) {
  const { me, now, cards } = view, alert = needs(view, visited);
  const racing = me.horses.filter((h) => h.place === 'racing'), foals = me.horses.filter((h) => h.foal), idle = me.horses.filter((h) => h.seen === 'paddock'), out = idle.length - foals.length;
  const working = me.onBye ? [] : racing.filter((h) => h.job.name !== 'rest'), lap = me.horses.find((h) => h.seen === 'track');
  const ready = me.horses.filter((h) => h.place === 'breeding' && h.sex === 'filly' && !h.breed && !h.carrying).length;
  const said: Record<Sign, [string, string]> = {
    track: ['Training track', me.onBye ? 'Bye week' : working.length ? `${working.length} working` : 'All resting'],
    barn: ['Racing barn', `${racing.length} of ${me.stalls.racing} stalls`],
    vet: ['Vet clinic', ((n) => (n ? `${n} to see` : 'All well'))(racing.filter((h) => h.legs && !h.out).length)],
    breeding: ['Breeding barn', now.week > 3 ? 'Closed for now' : now.week === 3 ? 'Last week' : ready ? `${ready} ready` : `Open to week 3`],
    people: ['Bunkhouse', ((n) => (n ? `${n} work for you` : 'Nobody yet'))(view.people.filter((p) => p.boss?.id === me.id).length)],
    paddock: ['Paddock', [foals.length && `${foals.length} ${foals.length === 1 ? 'foal' : 'foals'}`, out && `${out} resting`].filter(Boolean).join(', ') || 'Empty'],
    build: ['Build', me.built < view.costs.builds ? `${view.costs.builds - me.built} left this year` : 'Done this year'],
    gate: ['Front gate', `${view.market.length} for sale`],
    scouting: ['Scouting', view.scouts.free ? `${view.scouts.free} free ${view.scouts.free === 1 ? 'trip' : 'trips'}` : 'No free trips'],
    office: ['Front office', view.office.pitches.length ? '3 offers' : view.office.deal?.met ? 'Goal met' : view.office.deal?.goal ? 'Goal open' : 'Sponsor paid'],
  };
  const [back, ...near] = lots(me.levels); // the track, then everything in front of it
  const spot = ([x, y]: [number, number], n: number): CSSProperties => ({ left: `${x}%`, top: `${y}%`, transform: n % 2 ? 'scaleX(-1)' : undefined });
  const { office } = view, notes = [...view.report.filter((r) => r.mine), ...[...view.scouts.notes, ...(office.hint ? [office.hint] : [])].map((says) => ({ bad: false, says }))].filter((n) => !read.includes(n.says));
  const fresh = view.scouted.filter((h) => view.scouts.fresh.includes(h.id) && !read.includes(`report ${h.id}`));
  const caller = view.door && view.people.find((p) => p.id === view.door!.who);
  return (
    <>
      <div className="map-box">
        <div className="knocks">
        {notes.filter((n) => n.bad).map((n) => <button key={n.says} className={n.bad ? 'knock slim bad' : 'knock slim'} onClick={() => onRead(n.says)}><b>{n.says}<small>Tap to put away</small></b></button>)}
        {office.here && <button className="knock" onClick={ray}><Face p={RAY} /><b>{SELLER}<small>Has something for you</small></b></button>}
        {caller && <button className="knock" onClick={() => visit('people')}><Face p={caller} color={color} /><b>{caller.name}<small>Wants a word</small></b></button>}
        {office.pitches.length > 0 && <button className="knock slim" onClick={() => visit('office')}><b>Three sponsors want you<small>Pick one for the year</small></b></button>}
        {fresh.length > 0 && <button className="knock slim" onClick={() => { onRead(`report ${fresh[0]!.id}`); open(fresh[0]!.id); }}><b>Your scout is back<small>{fresh[0]!.name}</small></b></button>}
        {notes.filter((n) => !n.bad).map((n) => <button key={n.says} className={n.bad ? 'knock slim bad' : 'knock slim'} onClick={() => onRead(n.says)}><b>{n.says}<small>Tap to put away</small></b></button>)}
        </div>
        <div className="map-in" style={{ backgroundImage: `url(${mapOf(now.week > 4)})` }}>
          <img src={back} alt="" />
          {lap && <Portrait key={lap.id} hide={lap.hide} shot="lap" rider={color} style={spot(RAIL, 0)} />}
          {near.map((src) => <img key={src} src={src} alt="" />)}
          <Tinted name="livery-map" color={color} />
          {me.levels.office > 0 && <Tinted name={`livery-lot-office-${stageOf('office', me.levels.office)}`} color={color} />}
          {idle.slice(0, GRASS.length).map((h, i) => <Portrait key={h.id} hide={h.hide} shot="mini" foal={h.foal} style={spot(GRASS[i]!, i)} />)}
          {(Object.keys(SIGNS) as Sign[]).filter((s) => (s !== 'vet' || me.levels.vet > 0) && (s !== 'people' || me.levels.bunkhouse > 0) && (s !== 'office' || me.levels.office > 0) && (s !== 'scouting' || me.levels.scouting > 0)).map((s) => <button key={s} className="sign" style={{ left: `${SIGNS[s][0]}%`, top: `max(${SIGNS[s][1]}%, 100% - 100cqh + 64px)` }} onClick={() => visit(s)}>{said[s][0]}<small>{said[s][1]}</small>{alert[s] && <i className="alert" role="img" aria-label="Needs you" />}</button>)}
        </div>
      </div>
      <div className="dash">
        <div className="races">{(['main', 'minor'] as Slot[]).map((slot) => <p key={slot}><b>{cards[slot].name}</b><span>{terms(view, slot)}</span></p>)}</div>
        <div className={me.stalls.racing > 4 ? 'mine2 many' : 'mine2'}>
          {racing.map((h) => <button key={h.id} className={stateOf(h)[1]} aria-label={`${h.name}, ${stateOf(h)[0]}`} onClick={() => open(h.id)}><Portrait hide={h.hide} /><b>{h.name}<small><span className={stateOf(h)[1]}>{stateOf(h)[0].split(',')[0]}</span>{h.out ? '' : `. ${me.onBye || h.job.name === 'rest' ? 'Resting' : JOB_NAMES[h.job.name]}`}</small></b></button>)}
          {/* A big barn shares one place for its empty stalls, to leave room for the map. */}
          {Array.from({ length: Math.min(me.stalls.racing > 4 ? 1 : 4, me.stalls.racing - racing.length) }, (_, i) => <button key={i} className="none" aria-label="Empty stall. Find a horse" onClick={() => visit('gate')}><i className="portrait head" /><b>{me.stalls.racing > 4 && me.stalls.racing - racing.length > 1 ? `${me.stalls.racing - racing.length} empty stalls` : 'Empty stall'}<small>Find a horse</small></b></button>)}
        </div>
        <button className={me.ready ? 'main set' : 'main'} aria-pressed={me.ready} onClick={() => tell({ type: 'ready', on: !me.ready })}>{me.ready ? 'Ready. Tap to undo' : 'Done for the week'}</button>
      </div>
    </>
  );
}

function Bye({ view, tell }: { view: SeasonView; tell: Tell }) {
  const { me, now } = view;
  const taken = me.bye !== null && !me.onBye;
  if (taken) return <p className="fine">You took your bye in week {me.bye}.</p>;
  if (now.week === WEEKS) return <><p className="fine">This is your bye week. One horse may still run.</p><Project view={view} tell={tell} /></>;
  return <><button className="act" aria-pressed={me.onBye} onClick={() => tell({ type: 'bye', on: !me.onBye })}><b>{me.onBye ? 'On your bye' : 'Take your bye week'}<small>{me.onBye ? 'Everyone rests, and one horse may run' : 'Everyone rests, once a year'}</small></b><em>{me.onBye ? 'Undo' : ''}</em></button>{me.onBye && <Project view={view} tell={tell} />}</>;
}

/** What the trainer does with the quiet week. It is there to use, and nothing goes wrong without it. */
function Project({ view: { me, people }, tell }: { view: SeasonView; tell: Tell }) {
  const [open, setOpen] = useState(false);
  const trainer = people.find((p) => p.boss?.id === me.id && p.role === 'trainer'), racing = me.horses.filter((h) => h.place === 'racing' && !h.out);
  if (!trainer || !racing.length) return null;
  const on = racing.find((h) => h.id === me.project?.horse);
  const set = (project: { kind: 'cure' | 'extra'; horse: string } | null) => { tell({ type: 'plan', project }); setOpen(false); };
  if (!open) return <button className="act" aria-pressed={!!on} onClick={() => setOpen(true)}><b>{on ? (me.project!.kind === 'cure' ? `${on.name} is losing a bad habit` : `${on.name} gets extra work`) : `${trainer.name} has a free week`}<small>{on ? `${trainer.name} is on it` : 'Cure a bad habit, or work one horse'}</small></b><em>{on ? 'Change' : 'Choose'}</em></button>;
  return (
    <div className="box">
      <h3>{trainer.name} can spend the week on<em><button className="link" onClick={() => setOpen(false)}>Close</button></em></h3>
      <div className="list">
        {racing.filter((h) => h.bad).map((h) => <button key={`c${h.id}`} className="act white" onClick={() => set({ kind: 'cure', horse: h.id })}><b>Cure {h.name}<small>“{h.bad}”, for good</small></b></button>)}
        {racing.map((h) => <button key={h.id} className="act white" onClick={() => set({ kind: 'extra', horse: h.id })}><b>Work {h.name}<small>Its two weakest abilities, without tiring it</small></b></button>)}
      </div>
    </div>
  );
}

function Breeding({ view, onBack, open, go, improve }: { view: SeasonView; improve: ReactNode; onBack: () => void; open: (id: string, page?: Page) => void; go: (to: At) => void }) {
  const { me, now } = view, barn = me.horses.filter((h) => h.place === 'breeding');
  const mares = me.horses.filter((h) => h.sex === 'filly' && !h.foal && h.place !== 'field'), sires = barn.filter((h) => h.sex === 'colt');
  return (
    <>
      <Scene place="white" picture={closeUp('breeding', me.levels.breeding)} onBack={onBack} />
      <div className="pane">
        <h1>Breeding barn<em>{barn.length} of {me.stalls.breeding} stalls</em></h1>
        <p className="sub">{now.week <= 3 ? 'Choose a match by week 3. Foals come in week 4.' : 'Breeding opens again next year.'}</p>
        {mares.length > 0 && <div className="stack">{mares.map((h) => (
          <HorseRow key={h.id} h={h} open={(id) => (h.breed || h.carrying || h.offers.length ? open(id, h.offers.length ? 'more' : 'family') : go({ at: 'studs', mare: id }))} side={h.carrying ? <small>In foal to {h.carrying}</small> : h.breed ? <small>{h.breed}</small> : <><span className="link">Find a match</span><small>{h.place === 'racing' ? 'Racing now' : 'Ready'}</small></>} />
        ))}</div>}
        {!mares.length && <p className="say">You need a mare to breed. Any filly of 3 or more can have a foal.</p>}
        {sires.length > 0 && <><h2>Your stallions<em>{me.visits} visits each</em></h2><div className="stack">{sires.map((h) => <HorseRow key={h.id} h={h} open={(id) => open(id, 'family')} side={<small>{placeOf(h)}</small>} />)}</div></>}
        <button className="act" onClick={() => go({ at: 'studs', mare: null })}><b>All stallions<small>Look them over before you choose</small></b><em>{view.studs.length}</em></button>
        {improve}
      </div>
    </>
  );
}

const SHORT = { speed: 'Spd', accel: 'Acc', stamina: 'Sta', agility: 'Agi', grit: 'Grit' };
function Stallions({ view, mare, onBack, open }: { view: SeasonView; mare: HorseView | undefined; onBack: () => void; open: (id: string) => void }) {
  return (
    <>
      <Scene place="white" onBack={onBack}>{mare && <Portrait hide={mare.hide} shot="body" />}</Scene>
      <div className="pane">
        <h1>{mare ? `A match for ${mare.name}` : 'All stallions'}</h1>
        <p className="sub">Letters show each one in his prime</p>
        <div className="book">
          <p className="top"><span />{ABILITIES.map((k) => <i key={k}>{SHORT[k]}</i>)}<em>Fee</em></p>
          {view.studs.map((s) => {
            const close = mare && s.kin[mare.id] !== 'none';
            return <button key={s.id} onClick={() => open(s.id)}><Portrait hide={s.hide} /><b>{s.name}{(s.owner || close) && <small className={close ? 'Tired' : ''}>{close ? 'Related' : s.owner}</small>}</b>{ABILITIES.map((k) => <i key={k} className={`tier t${s.tiers[k]}`}>{s.tiers[k]}</i>)}<em>{s.fee ? short(s.fee) : 'Yours'}</em></button>;
          })}
        </div>
      </div>
    </>
  );
}

/** His own letters first, then the evidence of his foals, and where one with this mare might land. */
function Stallion({ s, view, mare, onBack, breed }: { s: StudView; view: SeasonView; mare: HorseView | undefined; onBack: () => void; breed: (mare: string) => void }) {
  const [sure, setSure] = useState(false);
  const range = mare && s.likely[mare.id], close = CLOSE[(mare && s.kin[mare.id]) ?? 'none'], poor = view.me.cash < s.fee;
  return (
    <>
      <Scene place="white" onBack={onBack}><Portrait hide={s.hide} shot="body" /></Scene>
      <div className="pane stud">
        <h1>{s.name}<em>Rated {s.tier}</em></h1>
        <p className="sub">{s.owner ? `${s.owner}. ` : ''}{s.record}</p>
        <Tiers h={s} />
        <div className="key"><span><i className="ball" />{s.foals ? `His ${s.foals} grown ${s.foals === 1 ? 'foal' : 'foals'}` : 'No grown foals yet'}</span>{range && <span><i className="band" />Likely with {mare.name}</span>}</div>
        <div className="crop">
          <p><span />{'FDCBAS'.split('').map((l) => <i key={l}>{l}</i>)}</p>
          {ABILITIES.map((k) => {
            const [low, high] = range ? range[k].map((t) => 'FDCBAS'.indexOf(t)) as [number, number] : [0, -1];
            return <p key={k}><span>{ABILITY[k]}</span>{range && <u style={{ '--low': low, '--wide': high - low + 1 } as CSSProperties} />}{s.spread[k].map((n, i) => <i key={i}>{n > 0 && <b style={{ '--n': Math.sqrt(n) } as CSSProperties}>{n}</b>}</i>)}</p>;
          })}
        </div>
        <p className="note3">{s.foals ? s.notes.slice(0, 3).join(' ') || 'His foals are a mixed bunch.' : 'Nobody knows yet what he passes on.'}</p>
        {close && <p className="note3 Tired">{close}.</p>}
      </div>
      {mare && <div className="foot">{sure ? <div className="pick2"><button className="main" onClick={() => breed(mare.id)}>Yes, breed them</button><button onClick={() => setSure(false)}>Not him</button></div> : <button className="main" disabled={poor || !!mare.breed} onClick={() => setSure(true)}>{mare.breed ?? (poor ? `You need ${money(s.fee)}` : s.fee ? `Breed them for ${money(s.fee)}` : 'Breed them for free')}</button>}</div>}
    </>
  );
}
