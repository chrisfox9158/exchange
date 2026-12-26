// The TV: lobby over a live view of the track, then the race, then the result.
import QRCode from 'qrcode';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { setSoundSettings, soundSettings, unlockAudio } from '@shared/audio';
import { joinUrl, newRoomCode } from '@shared/net';
import { CIRCUIT, layoutOf, meeting } from '../engine/circuit';
import { predict } from '../engine/predict';
import { behind, clock, margin, order, stretchCall, togo, WHIPS } from '../engine/race';
import { ground, miles, MILE, type Layout } from '../engine/track';
import { WEATHER, weatherName } from '../engine/weather';
import { CircleScene } from '../tv/circle';
import { Retro } from '../tv/kit';
import { CLOTHS, colors, lookOf, markings, type Hide } from '../tv/looks';
import { Ranch } from '../tv/ranch';
import { SaleScene } from '../tv/yard';
import { storyOf } from '../engine/headlines';
import { recap } from '../engine/saga';
import { horsesOf, standings, whereabouts } from '../engine/season';
import { hideOf } from './seasonView';
import { goingOf, RaceScene } from '../tv/raceScene';
import { RaceSound } from '../tv/raceSound';
import { RaceHost } from './host';
import { SeasonBoard } from './SeasonBoard';
import { castOf } from './Winners';
import { Arrow, Cloth, conditions, describe, Silks } from './pieces';

/** Seconds the ranch picture stays with each stable. */
const VISIT = 8;
/** The finish stays up this long before the TV moves to the Winner's Circle by itself. */
const FINISH = 12;
const CODE_KEY = 'dynasty.room';

export function TV({ onExit }: { onExit: () => void }) {
  const [host] = useState(() => {
    const code = sessionStorage.getItem(CODE_KEY) ?? newRoomCode();
    sessionStorage.setItem(CODE_KEY, code);
    return new RaceHost(code);
  });
  useSyncExternalStore(host.subscribe, () => host.version);
  useEffect(() => () => host.close(), [host]);
  const [sound] = useState(() => new RaceSound());
  useEffect(() => () => sound.hush(), [sound]);
  // Any click on the TV opens its speakers.
  useEffect(() => {
    addEventListener('pointerdown', unlockAudio);
    addEventListener('keydown', unlockAudio);
    return () => {
      removeEventListener('pointerdown', unlockAudio);
      removeEventListener('keydown', unlockAudio);
    };
  }, []);

  const canvas = useRef<HTMLCanvasElement>(null);
  const arrows = useRef<HTMLDivElement>(null);
  const tags = useRef<HTMLDivElement>(null);
  const world = useRef<{ retro: Retro; scene: RaceScene | null; track: string; field: unknown } | null>(null);
  const [, beat] = useState(0);
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const fit = () => setScale(Math.min(innerWidth / 1920, innerHeight / 1080));
    fit();
    addEventListener('resize', fit);
    return () => removeEventListener('resize', fit);
  }, []);

  // The picture: one loop drives the rules and the scene together.
  useEffect(() => {
    const w = (world.current = { retro: new Retro(canvas.current!), scene: null as RaceScene | null, track: '', field: null as unknown });
    const yard = { ranch: null as Ranch | null, late: false, ring: null as SaleScene | null, shown: '' };
    const wears = (h: Hide) => ({ coat: h.coat, ...markings(h.marks) });
    let raf = 0;
    let last = performance.now();
    let hud = 0;
    let clockwork = 0;
    let rung = false;
    const circle = { scene: null as CircleScene | null, place: '', cast: '', since: 0 };
    /** The Winner's Circle: everyone's owners before a season, and the winners after a race. */
    const winners = (): boolean => {
      const lobby = host.phase === 'lobby' && host.mode === 'season', st = host.phase === 'season' && host.season?.now.step === 'results' && !host.season.over ? host.season : null;
      if (!lobby && !st) return false;
      const here = host.seats.filter((s) => s.here), won = st && castOf(st, host.podium);
      if (st && !won) return false;
      const place = won ? `${st.now.year} ${st.now.week} ${host.podium}` : 'lobby', cast = won ? place : `${host.greets} ${JSON.stringify(here.map((s) => [s.id, s.look, s.color]))}`;
      if (circle.place !== place) {
        circle.scene?.dispose();
        circle.scene = new CircleScene(won ? won.weather : 'clear', won ? won.sign : ['Dynasty', 'Thoroughbred racing since 1990'], won?.sponsor);
        circle.place = place;
        circle.cast = '';
      }
      const scene = circle.scene!;
      if (circle.cast !== cast) {
        if (won) scene.crown(won);
        else scene.line(here.map((s) => ({ look: s.look, role: 'owner', wears: colors(s.color) })), here.findIndex((s) => s.id === host.greets));
        circle.cast = cast;
        circle.since = clockwork;
      }
      if (!won && clockwork - circle.since > 2.5) scene.calm();
      scene.draw(w.retro, clockwork, won ? [0.215, 0.03] : [0, here.length ? 0.17 : -0.2]);
      if (!won) scene.spots().forEach((x, i) => { const el = tags.current?.children[i] as HTMLElement | undefined; if (el) el.style.left = `${x * 100}%`; });
      return true;
    };
    /** Between races: the ranch, or a horse in the ring. False when the track should show instead. */
    const home = (): boolean => {
      const st = host.phase === 'season' ? host.season : null;
      const photo = st?.now.step === 'paper' ? storyOf(st).photo.at : null;
      if (!st || photo === 'track' || !['paper', 'signing', 'signed', 'ranch', 'auction', 'ceremony'].includes(st.now.step)) return false;
      if (photo === 'ranch' || ['signing', 'signed', 'ranch'].includes(st.now.step)) {
        const visit = Math.floor(clockwork / VISIT);
        const late = st.now.week > 4 || st.now.week === 0;
        if (!yard.ranch || yard.late !== late) {
          yard.ranch?.dispose();
          yard.ranch = new Ranch(late);
          yard.late = late;
          yard.shown = '';
        }
        const at = st.stables[visit % st.stables.length]!, own = horsesOf(st, at.id).sort((a, b) => b.record.earned - a.record.earned);
        const out = own.flatMap((h) => { const spot = whereabouts(st, h); return spot === 'barn' ? [] : [{ h, works: spot === 'track' }]; }), { main, trim } = colors(at.color);
        const key = `${at.id} ${Object.values(at.levels).join()} ${out.map(({ h, works }) => `${h.id}${works}`).join()}`;
        if (yard.shown !== key) {
          yard.ranch.build(at.levels);
          yard.ranch.show(main, trim, out.map(({ h, works }) => ({ look: wears(hideOf(h)), foal: h.life.age < 2, works })));
          yard.shown = key;
          host.featured = at.id;
          beat((n) => n + 1);
        }
        // The camera takes a different path on each visit.
        yard.ranch.film(w.retro, clockwork, visit + Math.floor(visit / st.stables.length), (clockwork / VISIT) % 1);
        return true;
      }
      yard.ring ??= new SaleScene();
      const { lots } = st.sale, live = st.now.step === 'auction' && (host.sold || (st.sale.at >= 0 && st.sale.at < lots.length));
      const eyed = Math.floor(clockwork / 9) % Math.max(1, lots.length);
      const star = Object.values(st.horses).sort((a, b) => b.record.year - a.record.year)[0];
      // The end of the game: the best horse of whichever stable's story is up, even if it left long ago.
      if (st.over) {
        const best = host.page < 0 ? null : recap(st, standings(st)[host.page]!).best, key = `story ${host.page}`;
        if (yard.shown !== key) { yard.ring.show(best && wears(best), false); yard.shown = key; }
        yard.ring.draw(w.retro, clockwork, 0);
        return true;
      }
      const h = st.now.step === 'ceremony' || photo ? star : st.horses[(live ? lots[host.sold ? host.sold.at : st.sale.at] : lots[eyed])?.horse ?? ''];
      if (yard.shown !== `ring ${h?.id}`) {
        yard.ring.show(h ? wears(hideOf(h)) : null, h?.life.age === 2);
        yard.shown = `ring ${h?.id}`;
        host.eyed = eyed;
        beat((n) => n + 1);
      }
      yard.ring.draw(w.retro, clockwork, st.now.step === 'auction' || photo ? 0 : -0.4);
      return true;
    };
    const draw = (seconds: number) => {
      clockwork += seconds;
      if (winners() || home()) return;
      const course = `${host.track} ${host.weather}`;
      if (w.track !== course) {
        w.scene?.dispose();
        w.scene = new RaceScene(meeting(host.track), layoutOf(host.track), host.weather, sound);
        w.track = course;
        w.field = null;
      }
      const scene = w.scene!;
      const dt = host.advance(seconds);
      if (host.phase === 'lobby' || host.phase === 'season' || !host.now || !host.prev) {
        if (w.field) {
          w.track = ''; // rebuild without horses
          return;
        }
        scene.tour(w.retro, clockwork);
        return;
      }
      const names = `${host.race} ${host.now.runners.map((r) => r.name).join()}`;
      const seat = (g: number) => host.seats.find((s) => s.gate === g);
      if (w.field !== names) {
        scene.setField(host.now.runners.map((r, g) => lookOf(r.name, g, seat(g) ? colors(seat(g)!.color) : host.wears[g] ? colors(host.wears[g]!) : null, host.hides[g])), predict(host.now.runners, layoutOf(host.track), host.now.ground).map((f) => f.odds));
        w.field = names;
      }
      // The horn is handed to the speakers a moment early, so it sounds as the gate opens.
      if (host.now.t < -0.25) rung = false;
      else if (!rung) {
        rung = true;
        if (host.now.t < 0.2) sound.start(-host.now.t);
      }
      scene.frame(w.retro, host.prev, host.now, host.between, dt, host.seats.flatMap((s) => (s.gate === null ? [] : [s.gate])), seconds);
      for (const el of Array.from(arrows.current?.children ?? []) as HTMLElement[]) {
        const p = host.phase === 'race' ? scene.arrow(Number(el.dataset.gate)) : null;
        el.style.display = p ? 'block' : 'none';
        if (p) el.style.transform = `translate(${(p.x * 1920).toFixed(1)}px, ${(p.y * 1080).toFixed(1)}px) translate(-50%, -100%)`;
      }
    };
    const loop = (ts: number) => {
      raf = requestAnimationFrame(loop);
      const seconds = Math.min(0.1, (ts - last) / 1000);
      last = ts;
      draw(seconds);
      if (ts - hud > 250) {
        hud = ts;
        if (host.phase === 'race') beat((n) => n + 1);
      }
    };
    raf = requestAnimationFrame(loop);
    // For checking pictures without waiting: stop the loop and step it by hand.
    (window as unknown as { dynasty: unknown }).dynasty = { host, stop: () => cancelAnimationFrame(raf), step: (s: number) => { draw(s); beat((n) => n + 1); }, world: w };
    return () => {
      cancelAnimationFrame(raf);
      w.scene?.dispose();
      yard.ranch?.dispose();
      yard.ring?.dispose();
      circle.scene?.dispose();
      w.retro.dispose();
    };
  }, [host, sound]);

  const go = () => {
    unlockAudio();
    // The browser opens the speakers a beat after the click.
    setTimeout(() => sound.ready(goingOf(meeting(host.track), host.weather), host.weather), 60);
    host.start();
  };

  // Arrows and two keys, for riding from the TV's keyboard.
  const keys = host.seats.some((s) => s.token === 'keyboard');
  useEffect(() => {
    if (!keys) return;
    const down = new Set<string>();
    const tell = () => host.hearKeyboard({ k: 'ride', steer: down.has('arrowup') === down.has('arrowdown') ? 0 : down.has('arrowup') ? -1 : 1, reins: down.has('b') });
    const on = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (!['arrowup', 'arrowdown', 'a', 'b'].includes(k)) return;
      e.preventDefault();
      if (e.repeat) return;
      if (e.type === 'keydown') {
        down.add(k);
        if (k === 'a') host.hearKeyboard({ k: 'whip' });
      } else down.delete(k);
      tell();
    };
    addEventListener('keydown', on);
    addEventListener('keyup', on);
    return () => {
      removeEventListener('keydown', on);
      removeEventListener('keyup', on);
    };
  }, [keys, host]);

  const at = host.phase === 'season' ? host.season : null, frame = !at ? '' : at.over ? (host.page < 0 ? 'peek gone' : 'peek') : at.now.step === 'paper' ? 'peek photo' : ['signing', 'ranch', 'auction'].includes(at.now.step) ? 'peek' : '';
  return (
    <div className="tv-frame">
      <div className="tv" style={{ transform: `translate(-50%, -50%) scale(${scale})` }}>
        <canvas ref={canvas} className={frame} />
        <div className="arrows" ref={arrows}>
          {(host.phase === 'race' || host.phase === 'result') && host.seats.filter((s) => s.gate !== null).map((s) => <div key={s.id} data-gate={s.gate!} style={{ display: 'none' }}><Arrow color={s.color} /></div>)}
        </div>
        {host.phase === 'lobby' && host.mode === 'season' && <><div className="tags" ref={tags}>{host.seats.filter((s) => s.here).map((s) => <div key={s.id}><Silks color={s.color} /><b>{s.farm}<small>{s.name}</small></b></div>)}</div><Opening host={host} onExit={onExit} /></>}
        {host.phase === 'lobby' && host.mode === 'race' && <Lobby host={host} onStart={go} />}
        {host.phase === 'season' && host.season && <SeasonBoard host={host} />}
        {host.phase === 'season' && host.inviting && <Invite host={host} />}
        {host.phase === 'race' && host.now && <RaceHud host={host} />}
        {host.phase === 'result' && <Result host={host} onStart={go} />}
      </div>
    </div>
  );
}

function useQr(code: string) {
  const [qr, setQr] = useState('');
  useEffect(() => {
    void QRCode.toString(joinUrl(code), { type: 'svg', margin: 1, color: { dark: '#0a1120', light: '#f4f1e8' } }).then(setQr);
  }, [code]);
  return qr;
}
function useLoud(): [boolean, () => void] {
  const [loud, setLoud] = useState(() => soundSettings().on);
  return [loud, () => { setSoundSettings({ ...soundSettings(), on: !loud }); setLoud(!loud); }];
}

/** The room code during a season, for a friend who came late or a phone that lost its place. */
function Invite({ host }: { host: RaceHost }) {
  const qr = useQr(host.code), open = host.season!.stables.filter((s) => s.cpu);
  return (
    <section className="panel invite" role="dialog" aria-label="Add a phone">
      <div className="qr" dangerouslySetInnerHTML={{ __html: qr }} />
      <div>
        <small>Room</small><strong>{host.code}</strong>
        <p>{open.length ? `Scan to take over ${open.length === 1 ? open[0]!.name : 'a computer stable'}.` : 'Every stable has an owner.'} To get your own stable back, join with the same name.</p>
        <button className="go" onClick={() => host.invite(false)}>Close</button>
      </div>
    </section>
  );
}

/** Before a season: the owners stand together while everyone joins and picks their colors. */
function Opening({ host, onExit }: { host: RaceHost; onExit: () => void }) {
  const qr = useQr(host.code), [loud, setLoud] = useLoud(), [replace, setReplace] = useState(false);
  const n = host.seats.filter((s) => s.here).length, rivals = Math.min(3, 8 - n), saved = RaceHost.saved();
  return (
    <section className="panel opening">
      <div className="qr" dangerouslySetInnerHTML={{ __html: qr }} />
      <div className="room"><small>Room</small><strong>{host.code}</strong>{host.status !== 'ready' && <p className="status">{host.status}</p>}</div>
      <div className="about">
        <h1>Dynasty</h1>
        <p>{n ? `${n} ${n === 1 ? 'stable' : 'stables'} so far. Pick your colors and your owner on your phone.` : 'Scan to join, then pick your colors and your owner on your phone.'}{n > 0 && rivals > 0 && ` ${['', 'One computer stable', 'Two computer stables', 'Three computer stables'][rivals]} will join.`}</p>
        <div><button className="plain" onClick={() => host.setMode('race')}>Single race</button><button className="plain" role="switch" aria-checked={loud} onClick={setLoud}>Sound {loud ? 'on' : 'off'}</button><button className="plain" onClick={onExit}>Leave</button></div>
      </div>
      <div className="begin">
        <button className="go" disabled={!n} onClick={() => (saved && !replace ? setReplace(true) : host.startSeason())}>{replace ? 'Replace the saved one' : 'Start a season'}</button>
        {saved && <button className="plain" onClick={() => host.resume()}>Resume the saved one</button>}
      </div>
    </section>
  );
}

function Lobby({ host, onStart }: { host: RaceHost; onStart: () => void }) {
  const qr = useQr(host.code), [loud, setLoud] = useLoud();
  const keyboard = host.seats.some((s) => s.token === 'keyboard');
  return (
    <div className="lobby">
      <header className="panel title">
        <b>Dynasty</b>
        <span>Single race</span>
      </header>
      <section className="panel join-box">
        <h2>Ride from your phone</h2>
        <div className="join-in">
          <div className="qr" dangerouslySetInnerHTML={{ __html: qr }} />
          <div>
            <small>Room</small>
            <strong>{host.code}</strong>
            {host.status !== 'ready' && <p className="status">{host.status}</p>}
          </div>
        </div>
        <ul className="riders">
          {host.seats.filter((s) => s.here).map((s) => (
            <li key={s.id}><Silks color={s.color} /><span>{s.name}</span></li>
          ))}
          {!host.seats.some((s) => s.here) && <li className="dim">Computers fill every open gate.</li>}
        </ul>
        <button className="plain" onClick={() => host.keyboard(!keyboard)}>{keyboard ? 'Stop using the keyboard' : 'Ride with this keyboard'}</button>
        {keyboard && <p className="keys">Up and Down steer, A is the whip, hold B for the reins.</p>}
      </section>
      <section className="panel tracks">
        <h2>Pick a race</h2>
        {CIRCUIT.map((m) => (
          <button key={m.id} className={m.id === host.track ? 'track on' : 'track'} aria-pressed={m.id === host.track} onClick={() => host.choose(m.id)}>
            <b>{m.track}</b>
            <span>{describe({ distance: m.distance, turns: layoutOf(m.id).turns, turf: !!m.turf })}</span>
          </button>
        ))}
        <button className="switch choice" onClick={() => host.setWeather(WEATHER[(WEATHER.findIndex((w) => w.id === host.weather) + 1) % WEATHER.length]!.id)}><b>Weather</b><span>{weatherName(host.weather)}</span></button>
        <button className="switch" role="switch" aria-checked={host.timing} onClick={() => host.setTiming(!host.timing)}><b>Whip timing</b><span>{host.timing ? 'On' : 'Off'}</span></button>
        <button className="switch" role="switch" aria-checked={loud} onClick={setLoud}><b>Sound</b><span>{loud ? 'On' : 'Off'}</span></button>
        <button className="go" onClick={onStart}>To the gate</button>
        <button className="plain" onClick={() => host.setMode('season')}>Back to the season</button>
      </section>
    </div>
  );
}

const TOGO = (m: number) => (m > MILE / 32 ? miles(m) : 'The wire');

function RaceHud({ host }: { host: RaceHost }) {
  const st = host.now!;
  const o = order(st);
  const lead = st.runners[o[0]!]!;
  const left = Math.max(0, togo(st, lead));
  const card = host.card();
  const won = st.finished > 0;
  const seat = (g: number) => host.seats.find((s) => s.gate === g);
  return (
    <>
      <header className="panel title">
        <b>{card.race}</b>
        <span>{card.track}, {conditions(card)}</span>
      </header>
      <div className="panel togo">
        <b>{st.t < 0 ? 'At the gate' : won ? clock(lead.finish!) : TOGO(left)}</b>
        <span>{st.t < 0 ? describe(card) : won ? 'Winning time' : left > MILE / 32 ? 'to go' : behind(st, o[1]!) < 0.6 ? 'Photo finish' : 'Coming home'}</span>
      </div>
      {stretchCall(st) && <div className="call" role="status">Final stretch</div>}
      <section className="panel running">
        <h2>Running order</h2>
        <div className="rows">
          {st.runners.map((r, g) => {
            const i = o.indexOf(g);
            const s = seat(g);
            return (
              <div key={g} className={s ? 'row own' : 'row'} style={{ top: i * 52 }}>
                <i>{i + 1}</i>
                <Cloth gate={g} />
                <b>{r.name}</b>
                <em>{st.t < 0.5 ? '' : i ? margin(behind(st, g)) : r.place ? 'Won' : 'Leads'}</em>
                {s && <u style={{ background: colors(s.color).main, color: ink(colors(s.color).main), borderColor: colors(s.color).trim }}>{s.name}<span className="whips" aria-label={`${r.whips} whips left`}>{Array.from({ length: WHIPS }, (_, k) => <i key={k} className={k < r.whips ? 'left' : ''} />)}</span></u>}
              </div>
            );
          })}
        </div>
      </section>
      <TrackMap host={host} layout={st.layout} />
      {host.minor && <MinorRace host={host} />}
    </>
  );
}

/** The week's other race, run at the same time. */
function MinorRace({ host }: { host: RaceHost }) {
  const m = host.minor!, card = host.cards().minor, season = host.season!;
  return (
    <section className="panel minor">
      <div><b>{card.name}</b><span>{m.finished ? `${m.runners[order(m)[0]!]!.name} wins` : miles(card.distance)}</span></div>
      <div className="lane">{[...order(m)].reverse().map((g) => <span key={g} className={season.stables.some((s) => !s.cpu && s.id === season.horses[season.field.minor[g]!]?.owner) ? 'own' : ''} style={{ left: `${Math.min(1, Math.max(0, m.runners[g]!.s / m.layout.distance)) * 100}%` }}><Cloth gate={g} /></span>)}</div>
    </section>
  );
}

const ink = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return ((n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11) > 140 ? '#10151e' : '#fff';
};

/** The course from above, with every runner on it. */
function TrackMap({ host, layout }: { host: RaceHost; layout: Layout }) {
  const { path, chute, box, stroke } = useMemo(() => {
    const at = (u: number) => { const p = ground(layout, u, layout.shape.width / 2); return `${p.x.toFixed(1)} ${p.z.toFixed(1)}`; };
    const line = (a: number, b: number) => { const pts: string[] = []; for (let u = a; u < b; u += 12) pts.push(at(u)); pts.push(at(b)); return `M${pts.join('L')}`; };
    const w = layout.shape.width;
    const ends = [ground(layout, -layout.distance, 0).x, layout.shape.past + layout.radius + w, -layout.shape.home - layout.radius - w];
    const x0 = Math.min(...ends) - 12, x1 = Math.max(...ends) + 12;
    const z0 = -2 * layout.radius - w - 12, z1 = w + 24;
    return { path: line(-layout.shape.home, layout.shape.lap - layout.shape.home), chute: layout.chuteJoins === null ? '' : line(-layout.distance, -layout.chuteJoins), box: `${x0} ${z0} ${x1 - x0} ${z1 - z0}`, stroke: w };
  }, [layout]);
  const st = host.now!;
  const k = layout.shape.lap / 1609;
  return (
    <div className="panel map">
      <svg viewBox={box}>
        <path d={path} stroke="#3a5580" strokeWidth={stroke} fill="none" />
        {chute && <path d={chute} stroke="#3a5580" strokeWidth={stroke} fill="none" />}
        <path d={`M0 -6V${stroke + 8}`} stroke="#e8c25a" strokeWidth={6 * k} />
        {[...order(st)].reverse().map((g) => {
          const r = st.runners[g]!;
          const p = ground(layout, Math.min(r.s - layout.distance, 60), layout.shape.width / 2);
          const s = host.seats.find((x) => x.gate === g);
          return <circle key={g} cx={p.x} cy={p.z} r={(s ? 17 : 11) * k} fill={s ? colors(s.color).main : CLOTHS[g]![0]} stroke={s ? colors(s.color).trim : '#05080f'} strokeWidth={(s ? 5 : 3) * k} />;
        })}
      </svg>
    </div>
  );
}

function Result({ host, onStart }: { host: RaceHost; onStart: () => void }) {
  useEffect(() => {
    if (!host.season) return;
    const t = setTimeout(() => host.finishSeasonRace(), FINISH * 1000);
    return () => clearTimeout(t);
  }, [host]);
  const card = host.card();
  return (
    <section className="panel result">
      <h2>{card.race}</h2>
      <p>{card.track}, {conditions(card)}</p>
      {host.rows().map((r, i) => {
        const s = host.seats.find((x) => x.gate === r.gate);
        return (
          <div key={r.gate} className={s ? 'line own' : 'line'}>
            <i>{i + 1}</i>
            <Cloth gate={r.gate} />
            <b>{r.name}</b>
            <span>{s && <><Silks color={s.color} />{s.name}</>}</span>
            <em>{r.gap}</em>
            <em>{r.time}</em>
          </div>
        );
      })}
      <footer>
        {host.season ? <button className="go" onClick={() => host.finishSeasonRace()}>To the Winner’s Circle</button> : <>
          <button className="go" onClick={onStart}>Run it again</button>
          <button className="plain" onClick={() => host.lobby()}>Pick another race</button>
        </>}
      </footer>
    </section>
  );
}
