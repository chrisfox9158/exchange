import { unlockAudio } from '@shared/audio';
import { HowToPlay } from './HowToPlay';
import { ATTITUDES, PERSONAS, type Persona } from '../bots/cpu';
import { isReadableSave } from '../engine/state';
import { DEFAULT_ENDING, EndingPicker, ReadingPicker, type Ending } from './Ending';
// The TV device: shows the lobby with a room code and QR code, then hosts the game.
// Everything is saved after each move, so a refresh (or a crashed tab) picks right back up.

import QRCode from 'qrcode';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { GameState } from '../engine/state';
import { Host, noShow, phoneView, readingPref, setReadingPref, tvView, type HostSnapshot, type Reading, type RoundLog } from './host';
import type { FeedLine } from './narrate';
import { HostNet, joinUrl, newRoomCode, type ToPhone } from './net';
import { firstFreePiece, PieceBadge, pieceById, PIECES } from './pieces';
import { TV } from './tv/TV';

interface Seat {
  id: string;
  name: string;
  token: string;
  /** The piece they picked; unique in the room. */
  piece?: string;
  /** A computer seat's attitude. */
  cpu?: Persona;
}

interface Saved {
  code: string;
  seats: Seat[];
  game: { state: GameState; feed: FeedLine[]; round?: RoundLog } | null;
}

const KEY = 'exchange.host.v1';

/** A computer seat: a free name for its attitude and the first free piece. */
function newCpuSeat(persona: Persona, seats: Seat[]): Seat {
  const taken = new Set(seats.map((s) => s.name));
  // Six letters at most, so names fit the TV; a fourth CPU of one kind gets a number.
  const base = ATTITUDES[persona].names;
  const name = base.find((n) => !taken.has(n)) ?? [2, 3, 4, 5].map((i) => `${base[0]!.slice(0, 5)}${i}`).find((n) => !taken.has(n)) ?? base[0]!;
  return { id: `cpu${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`, name, token: '', piece: firstFreePiece(seats.map((s) => s.piece)), cpu: persona };
}

/** What every phone in the lobby sees: who's in and which piece each has. */
function lobbyMessage(seats: Seat[]): ToPhone {
  return { t: 'lobby', names: seats.map((s) => s.name), seats: seats.map((s, i) => ({ id: s.id, name: s.name, piece: s.piece ?? PIECES[i]!.id, ...(s.cpu ? { cpu: ATTITUDES[s.cpu].label } : {}) })) };
}

function loadSaved(): Saved {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const saved = JSON.parse(raw) as Saved;
      // A game saved by an older build can't be read: keep the room, drop the game.
      if (saved.game && !isReadableSave(saved.game.state)) saved.game = null;
      return saved;
    }
  } catch {
    /* fall through to a fresh room */
  }
  return { code: newRoomCode(), seats: [], game: null };
}

export function HostScreen({ onExit }: { onExit: () => void }) {
  const saved = useRef<Saved>(loadSaved());
  const [seats, setSeats] = useState<Seat[]>(saved.current.seats);
  const [ending, setEnding] = useState<Ending>(DEFAULT_ENDING);
  const [reading, setReading] = useState<Reading>(readingPref);
  const seatsRef = useRef(seats);
  seatsRef.current = seats;
  const [status, setStatus] = useState('Opening the room…');
  const [connected, setConnected] = useState<Set<string>>(new Set());
  const [host, setHost] = useState<Host | null>(null);
  const hostRef = useRef<Host | null>(null);
  const [snap, setSnap] = useState<HostSnapshot | null>(null);
  const netRef = useRef<HostNet | null>(null);
  const code = saved.current.code;

  const persist = (patch: Partial<Saved>) => {
    saved.current = { ...saved.current, ...patch };
    try {
      localStorage.setItem(KEY, JSON.stringify(saved.current));
    } catch {
      /* storage full: the game still runs */
    }
  };

  const startHost = (h: Host) => {
    hostRef.current = h;
    setHost(h);
  };

  // Resume a saved game.
  useEffect(() => {
    const g = saved.current.game;
    if (g) startHost(Host.resume({ ...g, clock: null, show: noShow() }, (s) => persist({ game: { state: s.state, feed: s.feed, round: s.round } })));
  }, []);

  // Open the room.
  useEffect(() => {
    const net = new HostNet(code, {
      onStatus: (s) => setStatus(s === 'ready' ? 'Room open' : s),
      onHello: (token, name) => {
        const known = seatsRef.current.find((s) => s.token === token);
        if (known) return { playerId: known.id };
        if (hostRef.current) return { refuse: 'This game has already started. Ask the host to start a new one.' };
        if (seatsRef.current.length >= 8) return { refuse: 'The game is full (8 players).' };
        const clean = name.trim().slice(0, 16) || 'Player';
        const taken = new Set(seatsRef.current.map((s) => s.name.toLowerCase()));
        let unique = clean;
        for (let n = 2; taken.has(unique.toLowerCase()); n++) unique = `${clean} ${n}`;
        const seat = { id: `p${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`, name: unique, token, piece: firstFreePiece(seatsRef.current.map((s) => s.piece)) };
        const next = [...seatsRef.current, seat];
        seatsRef.current = next;
        setSeats(next);
        persist({ seats: next });
        return { playerId: seat.id };
      },
      onAction: (playerId, action) => (hostRef.current ? hostRef.current.dispatch(action, playerId) : 'The game hasn’t started yet'),
      onSeated: (playerId) => {
        const h = hostRef.current;
        if (h) net.sendTo(playerId, { t: 'snap', snap: phoneView(h.current, playerId) });
        else net.sendTo(playerId, lobbyMessage(seatsRef.current));
      },
      onPick: (playerId, piece) => {
        // First come, first served: a piece someone else holds can't be taken.
        if (hostRef.current || !PIECES.some((p) => p.id === piece)) return;
        if (seatsRef.current.some((s) => s.id !== playerId && s.piece === piece)) return;
        const next = seatsRef.current.map((s) => (s.id === playerId ? { ...s, piece } : s));
        seatsRef.current = next;
        setSeats(next);
        persist({ seats: next });
      },
    });
    netRef.current = net;
    const t = setInterval(() => setConnected(net.connectedPlayers()), 1000);
    return () => {
      clearInterval(t);
      net.destroy();
    };
  }, [code]);

  // Keep the TV awake.
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } };
    const grab = () => nav.wakeLock?.request('screen').then((l) => (lock = l)).catch(() => {});
    grab();
    document.addEventListener('visibilitychange', grab);
    return () => {
      document.removeEventListener('visibilitychange', grab);
      lock?.release();
    };
  }, []);

  // Follow the game and send every phone its own view.
  useEffect(() => {
    if (!host) return;
    return host.subscribe((s) => {
      setSnap(s);
      netRef.current?.broadcast((pid): ToPhone => ({ t: 'snap', snap: phoneView(s, pid) }));
    });
  }, [host]);

  // While in the lobby, keep phones up to date on who's in.
  useEffect(() => {
    if (host) return;
    netRef.current?.broadcast(() => lobbyMessage(seats));
  }, [seats, connected, host]);

  const tv = useMemo(() => (snap ? tvView(snap) : null), [snap]);
  const url = joinUrl(code);

  const endGame = () => {
    if (!confirm('End this game for everyone? This can’t be undone.')) return;
    host?.dispose();
    localStorage.removeItem(KEY);
    onExit();
  };

  if (host && tv) {
    return (
      <TV
        snap={tv}
        onSkip={() => host.skip()}
        onStallSkip={() => host.skipStalled()}
        onReading={(r) => host.setReading(r)}
        joinPanel={
          <footer className="tv-join">
            <QR url={url} size={96} />
            <div>
              <div>
                Room <b className="code-inline">{code}</b>. Phones that drop rejoin on their own.
              </div>
              <div className="conn">
                {tv.state.turnOrder.map((id, i) => (
                  <span key={id} className={connected.has(id) ? 'conn-on' : 'conn-off'} title={connected.has(id) ? 'Connected' : 'Not connected'}>
                    <PieceBadge piece={PIECES[i]!} size={30} />
                  </span>
                ))}
              </div>
              <button className="link" onClick={endGame}>
                End game
              </button>
            </div>
          </footer>
        }
      />
    );
  }

  return (
    <main className="lobby">
      <div className="lobby-left">
        <h1 className="wordmark">Exchange</h1>
        <p className="lede">Scan with your phone camera to join. Everyone plays from their phone; this screen is the board.</p>
        <div className="room">
          <span>Room code</span>
          <strong className="code">{code}</strong>
        </div>
        <p className="url">{url.replace(/^https?:\/\//, '')}</p>
        <p className="status">{status}</p>
        <HowToPlay ending={ending} />
      </div>
      <div className="lobby-right">
        <QR url={url} size={300} />
        <ol className="seats">
          {seats.map((s, i) => (
            <li key={s.id}>
              <PieceBadge piece={s.piece ? pieceById(s.piece) : PIECES[i]!} size={40} />
              <span className="seat-name">
                {s.name} <small>the {(s.piece ? pieceById(s.piece) : PIECES[i]!).name}</small>
              </span>
              {s.cpu ? (
                <span className="conn-cpu">CPU, {ATTITUDES[s.cpu].label}</span>
              ) : (
                <span className={connected.has(s.id) ? 'conn-on' : 'conn-off'}>{connected.has(s.id) ? 'Here' : 'Away'}</span>
              )}
              <button
                className="link"
                onClick={() => {
                  const next = seats.filter((x) => x.id !== s.id);
                  setSeats(next);
                  persist({ seats: next });
                }}
              >
                Remove
              </button>
            </li>
          ))}
          {seats.length === 0 && <li className="empty">Nobody's here yet.</li>}
        </ol>
        {seats.length < 8 && (
          <div className="add-cpu">
            <span className="add-cpu-title">Short on players? Add a CPU</span>
            <div className="add-cpu-options">
              {PERSONAS.map((p) => (
                <button
                  key={p}
                  className="cpu-option"
                  onClick={() => {
                    const next = [...seatsRef.current, newCpuSeat(p, seatsRef.current)];
                    seatsRef.current = next;
                    setSeats(next);
                    persist({ seats: next });
                  }}
                >
                  <b>{ATTITUDES[p].label}</b>
                  <small>{ATTITUDES[p].blurb}</small>
                </button>
              ))}
            </div>
          </div>
        )}
        <EndingPicker value={ending} onChange={setEnding} />
        <ReadingPicker value={reading} onChange={(r) => { setReading(r); setReadingPref(r); }} />
        <button
          className="primary huge"
          disabled={seats.length < 3}
          onClick={() => {
            // The Start click is what lets the TV make sound.
            unlockAudio();
            const h = Host.start(
              seats.map((s) => ({ id: s.id, name: s.name, piece: s.piece, cpu: s.cpu })),
              undefined,
              (s) => persist({ game: { state: s.state, feed: s.feed, round: s.round } }),
              ending,
            );
            startHost(h);
          }}
        >
          {seats.length < 3 ? `Waiting for ${3 - seats.length} more` : `Start with ${seats.length} players`}
        </button>
        <button className="link" onClick={endGame}>
          Close the room
        </button>
      </div>
    </main>
  );
}

function QR({ url, size }: { url: string; size: number }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    QRCode.toDataURL(url, { margin: 1, width: size * 2, color: { dark: '#16201A', light: '#F7FAF5' } }).then(setSrc);
  }, [url, size]);
  return src ? <img className="qr" src={src} width={size} height={size} alt={`QR code to join: ${url}`} /> : <div className="qr" style={{ width: size, height: size }} />;
}
