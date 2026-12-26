// The phone: join, pick a horse and colours, then ride.
import { useCallback, useEffect, useRef, useState } from 'react';
import { normalizeCode, PhoneLink, type LinkStatus } from '@shared/net';
import { PICKS, STYLE_NAMES } from '../engine/names';
import { QUIRK_NAMES, TEMPER_NAMES, wetName } from '../engine/horse';
import { REACT, SETTLE } from '../engine/race';
import { newStableName } from '../engine/stableNames';
import { MILE, miles } from '../engine/track';
import { colors } from '../tv/looks';
import { faces } from './Face';
import { keep, kept, Maker, useKept } from './Maker';
import { fetchRanch } from './Portrait';
import { SeasonPhone } from './SeasonPhone';
import { FARM, ROOM, type Say, type See } from './host';
import { Cloth, conditions, ordinal, short, Silks, STYLE_TIPS, TEMPER_TIPS } from './pieces';

const NAME = 'dynasty.name';
const tokenKey = (code: string) => `dynasty.token.${code}`;
function tokenFor(code: string): string {
  let t = localStorage.getItem(tokenKey(code));
  if (!t) localStorage.setItem(tokenKey(code), (t = crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`));
  return t;
}

export function Join({ initialCode, onExit }: { initialCode: string; onExit: () => void }) {
  const [code, setCode] = useState(normalizeCode(initialCode));
  const [name, setName] = useState(() => localStorage.getItem(NAME) ?? '');
  const [farm, setFarm] = useState(() => kept().farm ?? newStableName(Math.random));
  const [joined, setJoined] = useState(() => !!(initialCode && localStorage.getItem(tokenKey(normalizeCode(initialCode))) && localStorage.getItem(NAME)));
  if (joined) return <Connected code={code} name={localStorage.getItem(NAME) ?? name} onLeave={() => setJoined(false)} />;
  return (
    <main className="phone form">
      <h1>Dynasty</h1>
      <label>Room code<input value={code} onChange={(e) => setCode(normalizeCode(e.target.value))} autoCapitalize="characters" autoComplete="off" placeholder="ABCD" /></label>
      <label>Your name<input value={name} onChange={(e) => setName(e.target.value.slice(0, 12))} autoComplete="nickname" placeholder="Name" /></label>
      <label>Stable name<span className="named"><input value={farm} maxLength={FARM} onChange={(e) => setFarm(e.target.value)} onFocus={(e) => e.target.select()} autoComplete="off" placeholder="Stable name" /><button type="button" className="plain" onClick={(e) => { e.preventDefault(); setFarm(newStableName(Math.random, [farm])); }}>Another</button></span></label>
      <button className="go" disabled={code.length !== 4 || !name.trim()} onClick={() => { if (farm.trim()) keep({ farm: farm.replace(/\s+/g, ' ').trim() }); localStorage.setItem(NAME, name.trim()); location.hash = `#/join/${code}`; setJoined(true); }}>Join</button>
      <button className="plain" onClick={onExit}>Back</button>
    </main>
  );
}

function Connected({ code, name, onLeave }: { code: string; name: string; onLeave: () => void }) {
  const [status, setStatus] = useState<LinkStatus>('connecting');
  const [see, setSee] = useState<See | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  const link = useRef<PhoneLink<Say, See> | null>(null);
  useEffect(() => {
    const l = (link.current = new PhoneLink<Say, See>(ROOM, code, tokenFor(code), name, { onSee: setSee, onRefused: setRefused, onStatus: setStatus }));
    return () => l.close();
  }, [code, name]);
  useAwake();
  useEffect(() => { fetchRanch(); void faces().catch(() => undefined); }, []);
  const say = useCallback((s: Say) => void link.current?.say(s), []);
  useKept(see, say);

  if (refused) return <main className="phone form"><p>{refused}</p><button className="plain" onClick={onLeave}>Back</button></main>;
  const trouble = status === 'connected' ? null : status === 'no-room' ? `No race with code ${code}. Is the game open on the TV?` : status === 'lost' ? 'Lost the TV. Reconnecting…' : 'Connecting to the TV…';
  if (!see) return <main className="phone form"><h1>Dynasty</h1><p>{trouble ?? 'Finding your gate…'}</p><button className="plain" onClick={onLeave}>Leave</button></main>;
  return (
    <>
      {trouble && <div className="trouble">{trouble}</div>}
      {see.phase === 'lobby' && see.mode === 'season' && <Maker see={see} say={say} onLeave={onLeave} />}
      {see.phase === 'lobby' && see.mode === 'race' && <Paddock see={see} say={say} onLeave={onLeave} />}
      {see.phase === 'race' && <Ride see={see} say={say} />}
      {see.phase === 'late' && <Late see={see} say={say} onLeave={onLeave} />}
      {see.phase === 'season' && <SeasonPhone see={see} say={say} />}
      {see.phase === 'result' && <Done see={see} />}
    </>
  );
}

/** For a friend who turns up once the season is on: take over a computer stable. */
function Late({ see, say, onLeave }: { see: Extract<See, { phase: 'late' }>; say: (s: Say) => void; onLeave: () => void }) {
  const [picked, setPicked] = useState<string | null>(null);
  const mine = see.stables.find((s) => s.id === picked);
  return (
    <main className="phone late">
      <header><b>Dynasty</b><span>{see.name}</span></header>
      <h1>{see.stables.length ? 'Take over a stable' : 'Every stable is taken'}</h1>
      <p>{see.stables.length ? 'The season has started, so you get a computer stable as it stands: its horses, cash and Legend.' : 'Someone else got there first. Watch this one, and join the next.'}</p>
      <div className="choose">
        {see.stables.map((s) => (
          <button key={s.id} aria-pressed={picked === s.id} onClick={() => setPicked(s.id)}>
            <Silks color={s.color} />
            <b>{s.name}<small>{s.horses} {s.horses === 1 ? 'horse' : 'horses'}, {s.cash < 0 ? `owes ${short(-s.cash)}` : short(s.cash)}</small></b>
            <em>{s.legend}<small>{ordinal(s.place)}</small></em>
          </button>
        ))}
      </div>
      {see.stables.length > 0 && <button className="go" disabled={!mine} onClick={() => { const { look } = kept(); say({ k: 'take', stable: mine!.id, ...(look && { look }) }); }}>{mine ? `Run ${mine.name}` : 'Pick one'}</button>}
      <button className="plain" onClick={onLeave}>Leave</button>
    </main>
  );
}

/** Keeps the screen on where the phone allows it. */
function useAwake() {
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } };
    const ask = () => { if (document.visibilityState === 'visible') nav.wakeLock?.request('screen').then((l) => (lock = l)).catch(() => undefined); };
    ask();
    document.addEventListener('visibilitychange', ask);
    return () => {
      document.removeEventListener('visibilitychange', ask);
      void lock?.release().catch(() => undefined);
    };
  }, []);
}

function Paddock({ see, say, onLeave }: { see: Extract<See, { phase: 'lobby' }>; say: (s: Say) => void; onLeave: () => void }) {
  const [making, setMaking] = useState(false);
  if (making) return <Maker see={see} say={say} onLeave={() => setMaking(false)} />;
  const pick = PICKS.find((p) => p.style === see.style)!;
  return (
    <main className="phone paddock">
      <header><b>{see.card.race}</b><span>{see.card.track}, {conditions(see.card)}</span></header>
      <h2>Your horse</h2>
      <div className="picks">
        {PICKS.map((p) => (
          <button key={p.style} className={p.style === see.style ? 'pick on' : 'pick'} aria-pressed={p.style === see.style} onClick={() => say({ k: 'setup', style: p.style })}>
            <b>{p.name}</b><span>{STYLE_NAMES[p.style]}</span>
          </button>
        ))}
      </div>
      <p className="tip">{STYLE_TIPS[pick.style]}</p>
      <p className="tip">{[TEMPER_NAMES[pick.temper], wetName(pick.wet), ...pick.quirks.map((q) => QUIRK_NAMES[q])].join('. ')}. {TEMPER_TIPS[pick.temper]}</p>
      <h2>Your colors</h2>
      <button className="wear" onClick={() => setMaking(true)}><Silks color={see.color} /><b>{see.farm}</b><span>Change</span></button>
      <h2>How to ride</h2>
      <ul className="how">
        <li>Tap <b>Whip</b> the moment you hear the horn, then keep tapping until the line around the green button runs out. Those taps are free. Tapping before the horn costs you.</li>
        <li>Hold <b>Reins</b> to save stamina. Sitting behind a horse saves more.</li>
        <li><b>Rail</b> is the short way round, but you can get boxed in.</li>
        {see.card.timing && <li><b>Whip timing</b> is on. Tap in the green for a little extra, and in the gold for the most. Miss it completely and the whip does less.</li>}
        {see.card.weather === 'light' || see.card.weather === 'heavy' ? <li><b>Mud</b> flies back at any horse behind another. A clear path saves stamina.</li> : null}
        <li>You have <b>six whips</b>. {see.card.timing ? 'Save them for the last quarter mile or so, when the ring appears.' : 'Save them until the button lights up, just over a quarter mile out.'}</li>
      </ul>
      <p className="tip">Your jockey steers whenever you leave the pad alone.</p>
      <button className="plain" onClick={onLeave}>Leave</button>
    </main>
  );
}

const STARTS = { early: 'Too early', excellent: 'Excellent start', great: 'Great start', good: 'Good start', late: 'Late start' };

function Ride({ see, say }: { see: Extract<See, { phase: 'race' }>; say: (s: Say) => void }) {
  const { ride } = see;
  const { me } = ride;
  const held = useRef({ steer: 0 as -1 | 0 | 1, reins: false });
  // The prompt runs on this phone's own clock from the moment it arrives.
  const cue = useRef<{ id: number; start: number } | null>(null);
  if (!me.cue) cue.current = null;
  else if (cue.current?.id !== me.cue.id) cue.current = { id: me.cue.id, start: performance.now() - me.cue.ran * 1000 };
  // So does the count of free taps, from the moment the gate opens.
  const opened = useRef<number | null>(null);
  if (ride.t < 0) opened.current = null;
  else opened.current ??= performance.now() - ride.t * 1000;
  const [pressed, setPressed] = useState<Record<string, boolean>>({});
  const tell = () => say({ k: 'ride', ...held.current });
  // Let go of everything if the phone loses focus, so a horse is never stuck turning.
  useEffect(() => {
    const drop = () => { held.current = { steer: 0, reins: false }; setPressed({}); say({ k: 'ride', steer: 0, reins: false }); };
    addEventListener('blur', drop);
    // While a button is held, say so every second: the TV lets go for a phone that goes quiet.
    const still = setInterval(() => (held.current.steer || held.current.reins) && say({ k: 'ride', ...held.current }), 1000);
    return () => {
      removeEventListener('blur', drop);
      clearInterval(still);
    };
  }, [say]);
  const press = (key: string, down: boolean) => {
    setPressed((p) => ({ ...p, [key]: down }));
    if (key === 'whip') {
      if (!down) return;
      navigator.vibrate?.(25);
      say({ k: 'whip', ...(cue.current ? { seen: (performance.now() - cue.current.start) / 1000 } : {}) });
      return;
    }
    if (key === 'reins') held.current.reins = down;
    else {
      const way = key === 'rail' ? -1 : 1;
      if (down) held.current.steer = way;
      else if (held.current.steer === way) held.current.steer = 0;
    }
    tell();
  };
  const hold = (key: string) => ({
    className: `zone ${key}${pressed[key] ? ' down' : ''}${key !== 'whip' ? '' : me.free ? ' free' : `${me.ready ? '' : ' off'}${me.lit ? '' : ' gray'}${me.time && me.whips > 0 && !see.card.timing ? ' time' : ''}`}`,
    onPointerDown: (e: React.PointerEvent) => { e.preventDefault(); press(key, true); try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* the finger already left */ } },
    onPointerUp: () => press(key, false),
    onPointerCancel: () => press(key, false),
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });

  const note = me.finish ? `Home in ${me.finish}` : ride.t < 0 ? (me.broke ? 'Too early' : 'Listen for the horn') : me.free ? (me.broke ? STARTS[me.broke] : 'Tap!') : me.whipped === 'soon' ? 'Too soon. That cost stamina.' : me.whipped ? { excellent: 'Excellent', great: 'Great', good: 'Good', miss: 'Miss' }[me.whipped] : me.boxed ? 'Boxed in. Find a way out.' : me.stamina === 0 ? 'Nothing left' : me.muddy ? 'Mud in the face. Find clear air.' : me.covered ? 'Good cover, saving stamina' : '';
  return (
    <main className="phone ride">
      <header>
        <b>{ride.t < 0 ? 'At the gate' : me.finish ? 'Finished' : ride.togo > MILE / 32 ? `${miles(ride.togo)} to go` : 'The wire'}</b>
        <span>{ordinal(me.place)}</span>
      </header>
      <ol>
        {ride.order.map((o, i) => (
          <li key={o.gate} className={o.gate === me.gate ? 'me' : ''}><i>{i + 1}</i><Cloth gate={o.gate} /><b>{o.name}</b><em>{ride.t < 0.5 ? '' : o.gap}</em></li>
        ))}
      </ol>
      <dl>
        <div className={me.stamina < 15 ? 'low' : ''}><dd>{me.stamina}%</dd><dt>Stamina</dt></div>
        <div><dd>{me.mph}</dd><dt>MPH</dt></div>
        <div><dd>{me.whips}</dd><dt>Whips left</dt></div>
        <div><dd>{ordinal(me.path)}</dd><dt>Path</dt></div>
      </dl>
      <p className={me.whipped && me.whipped !== 'soon' ? `note ${me.whipped}` : me.free && me.broke && me.broke in REACT ? `note ${me.broke}` : 'note'} aria-live="polite">{note}</p>
      <div className="pads">
        <div className="dpad">
          <button {...hold('rail')}><svg viewBox="0 0 40 26"><path d="M20 1 39 25H1Z" /></svg><span>Rail</span></button>
          <button {...hold('out')}><span>Outside</span><svg viewBox="0 0 40 26"><path d="M20 25 1 1H39Z" /></svg></button>
        </div>
        <div className="buttons">
          <button {...hold('whip')}><i><b>A</b>Whip{me.free && <Grace opened={opened.current} />}{me.cue && cue.current && <Timing key={me.cue.id} cue={me.cue} start={cue.current.start} />}</i></button>
          <button {...hold('reins')}><i><b>B</b>Reins</i></button>
        </div>
      </div>
    </main>
  );
}

/** The free taps after the gate: a line round the green button that runs down as they run out. */
function Grace({ opened }: { opened: number | null }) {
  const line = useRef<SVGCircleElement>(null);
  useEffect(() => {
    if (opened === null) return;
    let raf = 0;
    const run = () => {
      raf = requestAnimationFrame(run);
      const left = Math.max(0, 1 - (performance.now() - opened) / 1000 / SETTLE);
      line.current?.setAttribute('stroke-dasharray', `${(left * 100).toFixed(2)} 100`);
    };
    run();
    return () => cancelAnimationFrame(raf);
  }, [opened]);
  return (
    <svg className="timing" viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="50" cy="50" r="45" className="rim" />
      <circle ref={line} cx="50" cy="50" r="45" pathLength="100" className="left" strokeDasharray="101 100" transform="rotate(-90 50 50)" />
    </svg>
  );
}

/** The whip prompt: a white marker runs round the button's rim and the green is where to tap, best of all in the gold. */
function Timing({ cue, start }: { cue: NonNullable<Extract<See, { phase: 'race' }>['ride']['me']['cue']>; start: number }) {
  const marker = useRef<SVGGElement>(null);
  const { lasts } = cue;
  useEffect(() => {
    let raf = 0;
    const turn = () => {
      raf = requestAnimationFrame(turn);
      const f = Math.min(1, (performance.now() - start) / 1000 / lasts);
      marker.current?.setAttribute('transform', `rotate(${(f * 360).toFixed(1)} 50 50)`);
    };
    turn();
    return () => cancelAnimationFrame(raf);
  }, [start, lasts]);
  const share = (s: number) => (s / lasts) * 100;
  return (
    <svg className="timing" viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="50" cy="50" r="45" pathLength="100" className="rim" />
      <circle cx="50" cy="50" r="45" pathLength="100" className="green" strokeDasharray={`${share(cue.to - cue.from)} 100`} strokeDashoffset={-share(cue.from)} transform="rotate(-90 50 50)" />
      <circle cx="50" cy="50" r="45" pathLength="100" className="gold" strokeDasharray={`${share(cue.bestTo - cue.bestFrom)} 100`} strokeDashoffset={-share(cue.bestFrom)} transform="rotate(-90 50 50)" />
      <g ref={marker}><path d="M50 -3V15" className="marker" /></g>
    </svg>
  );
}

function Done({ see }: { see: Extract<See, { phase: 'result' }> }) {
  const place = see.rows.findIndex((r) => r.gate === see.gate) + 1;
  const mine = see.rows[place - 1]!;
  return (
    <main className="phone done">
      <header><b>{see.card.race}</b><span>{see.card.track}</span></header>
      <div className="placed" style={{ borderColor: colors(see.color).main }}><strong>{ordinal(place)}</strong><span>{mine.name}</span><em>{place === 1 ? `Won in ${mine.time}` : `${mine.gap}${/\d/.test(mine.gap) ? (mine.gap === '1' ? ' length' : ' lengths') : ''} back, ${mine.time}`}</em></div>
      <ol>{see.rows.map((r, i) => <li key={r.gate} className={r.gate === see.gate ? 'me' : ''}><i>{i + 1}</i><Cloth gate={r.gate} /><b>{r.name}</b><em>{r.gap}</em></li>)}</ol>
      <p className="tip">Carry on from the TV.</p>
    </main>
  );
}
