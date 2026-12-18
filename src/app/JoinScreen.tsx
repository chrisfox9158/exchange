// A phone joining a room: enter a name, connect to the TV, then play.

import { HowToPlay } from './HowToPlay';
import { useEffect, useRef, useState } from 'react';
import type { HostSnapshot } from './host';
import { normalizeCode, PhoneNet, type ToPhone } from './net';
import { PieceBadge, pieceById, PIECES } from './pieces';
import { Phone } from './phone/Phone';

const NAME_KEY = 'exchange.name';
const tokenKey = (code: string) => `exchange.token.${code}`;

function tokenFor(code: string): string {
  let t = localStorage.getItem(tokenKey(code));
  if (!t) {
    t = crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
    localStorage.setItem(tokenKey(code), t);
  }
  return t;
}

export function JoinScreen({ initialCode, onExit }: { initialCode: string; onExit: () => void }) {
  const [code, setCode] = useState(normalizeCode(initialCode));
  const [name, setName] = useState(() => localStorage.getItem(NAME_KEY) ?? '');
  // Rejoin straight away if this phone has been in this room before.
  const [joining, setJoining] = useState(() => !!(initialCode && localStorage.getItem(tokenKey(normalizeCode(initialCode))) && localStorage.getItem(NAME_KEY)));

  if (!joining) {
    return (
      <main className="join">
        <h1 className="wordmark small">Exchange</h1>
        <label className="field">
          Room code
          <input value={code} onChange={(e) => setCode(normalizeCode(e.target.value))} autoCapitalize="characters" autoComplete="off" placeholder="ABCD" inputMode="text" />
        </label>
        <label className="field">
          Your name
          <input value={name} onChange={(e) => setName(e.target.value.slice(0, 16))} autoComplete="nickname" placeholder="Name" />
        </label>
        <button
          className="primary huge"
          disabled={code.length !== 4 || !name.trim()}
          onClick={() => {
            localStorage.setItem(NAME_KEY, name.trim());
            location.hash = `#/join/${code}`;
            setJoining(true);
          }}
        >
          Join game
        </button>
        <button className="link" onClick={onExit}>
          Back
        </button>
      </main>
    );
  }
  return <Connected code={code} name={localStorage.getItem(NAME_KEY) ?? name} onLeave={() => setJoining(false)} />;
}

function Connected({ code, name, onLeave }: { code: string; name: string; onLeave: () => void }) {
  const [status, setStatus] = useState<'connecting' | 'connected' | 'lost' | 'no-room'>('connecting');
  const [me, setMe] = useState<string | null>(null);
  const [lobby, setLobby] = useState<{ id: string; name: string; piece: string; cpu?: string }[] | null>(null);
  const [snap, setSnap] = useState<HostSnapshot | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  const netRef = useRef<PhoneNet | null>(null);

  useEffect(() => {
    const net = new PhoneNet(code, tokenFor(code), name, {
      onStatus: setStatus,
      onMessage: (m: ToPhone) => {
        if (m.t === 'welcome') setMe(m.playerId);
        if (m.t === 'lobby') setLobby(m.seats ?? m.names.map((n, i) => ({ id: String(i), name: n, piece: PIECES[i % PIECES.length]!.id })));
        if (m.t === 'snap') setSnap(m.snap);
        if (m.t === 'refused') setRefused(m.reason);
      },
    });
    netRef.current = net;
    return () => net.destroy();
  }, [code, name]);

  if (refused)
    return (
      <main className="join">
        <p className="error">{refused}</p>
        <button onClick={onLeave}>Back</button>
      </main>
    );

  const banner =
    status === 'connected' ? null : status === 'no-room' ? `No game with code ${code} right now. Is the TV on the host screen?` : status === 'lost' ? 'Lost the TV. Reconnecting…' : 'Connecting to the TV…';

  if (snap && me) {
    return (
      <>
        {banner && <div className="net-banner">{banner}</div>}
        <Phone snap={snap} me={me} send={(a) => netRef.current!.send(a)} />
      </>
    );
  }

  return (
    <main className="join">
      <h1 className="wordmark small">Exchange</h1>
      {banner ? <p className="wait">{banner}</p> : <p className="lead">You're in, {name}.</p>}
      {lobby && (
        <>
          <section className="pick">
            <h2 className="pick-title">Pick your piece</h2>
            <div className="pick-grid">
              {PIECES.map((p) => {
                const holder = lobby.find((s) => s.piece === p.id);
                const mine = holder?.id === me;
                const taken = !!holder && !mine;
                return (
                  <button
                    key={p.id}
                    className={mine ? 'pick-piece mine' : taken ? 'pick-piece taken' : 'pick-piece'}
                    aria-pressed={mine}
                    disabled={taken}
                    onClick={() => netRef.current?.pick(p.id)}
                  >
                    <PieceBadge piece={p} size={46} />
                    <span className="pick-name">{p.name}</span>
                    <small>{mine ? 'Yours' : taken ? holder!.name : 'Free'}</small>
                  </button>
                );
              })}
            </div>
          </section>
          <p>Waiting for the host to start. Players so far:</p>
          <ul className="lobby-names">
            {lobby.map((s) => (
              <li key={s.id}>
                <PieceBadge piece={pieceById(s.piece)} size={34} />
                {s.name} <span className="muted-light">{s.cpu ? `CPU, ${s.cpu}` : `the ${pieceById(s.piece).name}`}</span>
              </li>
            ))}
          </ul>
          <HowToPlay collapsible />
        </>
      )}
      <button className="link" onClick={onLeave}>
        Leave
      </button>
    </main>
  );
}
