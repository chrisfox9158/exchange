// The lobby on a phone, before a season: name the stable, pick its colors, and choose who owns it.
import { useEffect, useRef, useState } from 'react';
import { anyone, BUILDS, EXTRAS, HAIRS, HATS, lookFrom, SKINS, TINTS, WEARS, type Avatar, type Part } from '../engine/avatar';
import { isPerk, PERK, PERKS, type Perk } from '../engine/perks';
import { newStableName } from '../engine/stableNames';
import { colors, MAINS, PATTERN_NAMES, PATTERNS, TRIMS, wearable, wearing } from '../tv/looks';
import type { Mirror, View } from '../tv/faces';
import { Face, faces } from './Face';
import { FARM, type Say, type See } from './host';
import { Silks } from './pieces';

type Lobby = Extract<See, { phase: 'lobby' }>;
/** The stable a phone made last time: `{ color, look, farm }`. */
const KEPT = 'dynasty.stable';
interface Kept { color?: string; look?: Avatar; farm?: string; perk?: Perk }
export function kept(): Kept {
  try {
    const k = JSON.parse(localStorage.getItem(KEPT) ?? '{}') as Kept, look = lookFrom(k.look);
    return { ...(wearable(k.color) && { color: k.color }), ...(look && { look }), ...(typeof k.farm === 'string' && { farm: k.farm.slice(0, FARM) }), ...(isPerk(k.perk) && { perk: k.perk }) };
  } catch {
    return {};
  }
}
export const keep = (more: Kept) => localStorage.setItem(KEPT, JSON.stringify({ ...kept(), ...more }));

type Tab = 'body' | 'hair' | 'hat' | 'clothes' | 'extras' | 'colors' | 'perk';
const TABS: [Tab, string][] = [['colors', 'Colors'], ['perk', 'Perk'], ['body', 'Body'], ['hair', 'Hair'], ['clothes', 'Clothes'], ['hat', 'Hat'], ['extras', 'Extras']];

export function Maker({ see, say, onLeave }: { see: Lobby; say: (s: Say) => void; onLeave: () => void }) {
  // What the player sees changes at once; the TV hears about it a moment later.
  const [look, setLook] = useState(() => kept().look ?? see.look), [farm, setFarm] = useState(() => kept().farm ?? see.farm), [tab, setTab] = useState<Tab>('colors');
  const { main, trim, pattern } = (([m, t, p]) => ({ main: m!, trim: t!, pattern: p as (typeof PATTERNS)[number] }))(colors(see.color).id.split('_'));
  const call = (name: string) => { setFarm(name); keep({ farm: name }); say({ k: 'setup', farm: name }); };
  const dress = (more: Partial<Avatar>) => { const next = { ...look, ...more }; setLook(next); keep({ look: next }); say({ k: 'setup', look: next }); };
  const paint = (color: string) => { keep({ color }); say({ k: 'setup', color }); };
  const surprise = () => {
    const free = Object.keys(MAINS).filter((m) => !see.taken.includes(m)), of = <T,>(from: readonly T[]) => from[Math.floor(Math.random() * from.length)]!, m = of(free);
    dress(anyone(Math.random));
    paint(wearing(m, of(Object.keys(TRIMS).filter((t) => t !== m)), of(PATTERNS)));
  };
  /** Your own owner, wearing each choice. */
  const tries = (part: Part, names: readonly string[], view: View) => (
    <div className={`tries ${view}${names.length > 8 ? ' nine' : ''}`}>{names.map((n, i) => <button key={n} aria-label={n} title={n} aria-pressed={look[part] === i} onClick={() => dress({ [part]: i })}><Face p={{ id: '', name: '', role: 'owner', look: { ...look, ...(part === 'hair' && { hat: 0 }), [part]: i } }} color={see.color} view={view} /></button>)}</div>
  );
  const dots = (label: string, all: [string, string][], on: string, pick: (id: string) => void, taken: string[] = []) => (
    <div className="dots" role="group" aria-label={label}>{all.map(([id, hex]) => <button key={id} aria-label={taken.includes(id) ? `${id}, taken` : id} aria-pressed={id === on} disabled={taken.includes(id)} style={{ background: hex }} onClick={() => pick(id)} />)}</div>
  );
  const numbered = (all: readonly string[]): [string, string][] => all.map((hex, i) => [String(i), hex]);
  return (
    <main className="phone maker">
      <header>
        <Silks color={see.color} />
        <label><small>Stable name</small><input value={farm} maxLength={FARM} aria-label="Stable name" autoComplete="off" enterKeyHint="done" onFocus={(e) => e.target.select()} onChange={(e) => setFarm(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} onBlur={() => { const name = farm.replace(/\s+/g, ' ').trim(); if (!name) return setFarm(see.farm); if (name !== see.farm) call(name); }} /></label>
        <button className="plain" onClick={() => call(newStableName(Math.random, [farm]))}>New name</button>
      </header>
      <Stand look={look} color={see.color} onSurprise={surprise} />
      <nav>{TABS.map(([t, n]) => <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>{n}</button>)}</nav>
      <section>
        {tab === 'colors' && <>
          <h2>Main color<em>{see.taken.length ? 'One stable each' : ''}</em></h2>
          {dots('Main color', Object.entries(MAINS), main, (m) => paint(wearing(m, trim === m ? (m === 'white' ? 'black' : 'white') : trim, pattern)), see.taken)}
          <h2>Second color</h2>
          {dots('Second color', Object.entries(TRIMS), trim, (t) => paint(wearing(main, t, pattern)))}
          <h2>Silks</h2>
          <div className="silk8">{PATTERNS.map((p) => <button key={p} aria-label={PATTERN_NAMES[p]} aria-pressed={p === pattern} onClick={() => paint(wearing(main, trim, p))}><Silks color={wearing(main, trim, p)} /></button>)}</div>
        </>}
        {tab === 'perk' && <>
          <h2>One thing your family got right</h2>
          <div className="perks">{PERKS.map((p) => <button key={p} aria-pressed={p === see.perk} onClick={() => { keep({ perk: p }); say({ k: 'setup', perk: p }); }}>{PERK[p].name}</button>)}</div>
          <p className="perkis"><b>{PERK[see.perk].does}.</b> {PERK[see.perk].was}</p>
        </>}
        {tab === 'body' && <>{tries('build', BUILDS, 'full')}<h2>Skin</h2>{dots('Skin', numbered(SKINS), String(look.skin), (i) => dress({ skin: Number(i) }))}</>}
        {tab === 'hair' && <>{tries('hair', HAIRS, 'head')}<h2>Hair color</h2>{dots('Hair color', numbered(TINTS), String(look.tint), (i) => dress({ tint: Number(i) }))}</>}
        {tab === 'clothes' && tries('wear', WEARS, 'body')}
        {tab === 'hat' && tries('hat', HATS, 'head')}
        {tab === 'extras' && tries('extra', EXTRAS, 'head')}
      </section>
      <footer><span>The season starts from the TV.</span><button className="plain" onClick={onLeave}>Leave</button></footer>
    </main>
  );
}

/** The owner, standing in the Winner's Circle. A finger turns them round. */
function Stand({ look, color, onSurprise }: { look: Avatar; color: string; onSurprise: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null), mirror = useRef<Mirror | null>(null), from = useRef<{ x: number; turn: number } | null>(null);
  const [state, setState] = useState<'loading' | 'on' | 'none'>('loading');
  const now = useRef({ look, color });
  now.current = { look, color };
  const show = (hello = false) => mirror.current?.show({ look: now.current.look, role: 'owner', wears: colors(now.current.color) }, hello);
  useEffect(() => {
    let here = true;
    faces().then((f) => {
      const c = canvas.current;
      if (!here || !c) return;
      const h = 300;
      mirror.current = new f.Mirror(c, Math.round((h * c.clientWidth) / Math.max(1, c.clientHeight)), h);
      show(true);
      setState('on');
    }).catch(() => here && setState('none'));
    return () => { here = false; mirror.current?.dispose(); mirror.current = null; };
  }, []);
  useEffect(() => show(), [color, ...Object.values(look)]);
  const turn = (to: number) => { if (mirror.current) mirror.current.turn = to; };
  return (
    <div className="stand3" onPointerDown={(e) => { from.current = { x: e.clientX, turn: mirror.current?.turn ?? 0 }; e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove={(e) => from.current && turn(from.current.turn + (e.clientX - from.current.x) * 0.014)} onPointerUp={() => (from.current = null)} onPointerCancel={() => (from.current = null)}>
      <canvas ref={canvas} role="img" aria-label="Your owner. Drag to turn." />
      {state === 'none' && <Face p={{ id: '', name: '', role: 'owner', look }} color={color} />}
      <button onPointerDown={(e) => e.stopPropagation()} onClick={onSurprise}>Surprise me</button>
    </div>
  );
}

/** Sends the stable this phone made last time, once, as it joins a lobby. */
export function useKept(see: See | null, say: (s: Say) => void) {
  const sent = useRef(false);
  const lobby = see?.phase === 'lobby' ? see : null;
  useEffect(() => {
    if (!lobby || sent.current) return;
    sent.current = true;
    const k = kept();
    keep({ look: k.look ?? lobby.look, farm: k.farm ?? lobby.farm });
    if (k.look || k.color || k.farm || k.perk) say({ k: 'setup', ...k });
  }, [!!lobby]);
}
