import { unlockAudio } from '@shared/audio';
import { HowToPlay } from './HowToPlay';
import { ATTITUDES, PERSONAS, type Persona } from '../bots/cpu';
import { isReadableSave } from '../engine/state';
import { DEFAULT_ENDING, EndingPicker, ReadingPicker, type Ending } from './Ending';
// Test mode: the whole game on one screen. The TV on the left, every player's phone on the
// right, switching to whoever needs to act. Nothing leaves this browser.

import { useEffect, useMemo, useState } from 'react';
import type { Action, GameState } from '../engine/state';
import { Host, phoneView, readingPref, setReadingPref, tvView, type HostSnapshot, type Reading } from './host';
import { Phone } from './phone/Phone';
import { PieceBadge, pieceById, pieceFor, PIECES } from './pieces';
import { TV } from './tv/TV';

const KEY = 'exchange.local.v1';

function load(): HostSnapshot | null {
  try {
    const raw = localStorage.getItem(KEY);
    const saved = raw ? (JSON.parse(raw) as HostSnapshot) : null;
    // A game saved by an older build of Exchange can't be read: start fresh instead of crashing.
    if (saved && !isReadableSave(saved.state)) {
      localStorage.removeItem(KEY);
      return null;
    }
    return saved;
  } catch {
    return null;
  }
}

function save(s: HostSnapshot) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ state: s.state, feed: s.feed, round: s.round }));
  } catch {
    /* storage full or blocked: the game still runs */
  }
}

/** Who the game is waiting on right now. */
export function whoActs(state: GameState): string | null {
  const ph = state.phase;
  switch (ph.kind) {
    case 'company-offer':
    case 'buyout-force':
      return ph.ceo;
    case 'buyout-offer':
    case 'join-offer':
      return ph.owner;
    case 'founders':
      return ph.offers.find((o) => ph.answers[o.lotId] === undefined)?.owner ?? null;
    case 'game-over':
      return null;
    case 'auction':
    case 'fire-sale':
    case 'vote':
      return null; // everyone can act
    default:
      return state.turnOrder[state.current] ?? null;
  }
}

export function Local({ onExit }: { onExit: () => void }) {
  const [host, setHost] = useState<Host | null>(() => {
    const saved = load();
    return saved ? Host.resume(saved, save) : null;
  });
  const [snap, setSnap] = useState<HostSnapshot | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);

  useEffect(() => {
    if (!host) return;
    return host.subscribe(setSnap);
  }, [host]);

  // Follow the action: show the phone of whoever the game is waiting on.
  const acting = snap ? whoActs(snap.state) : null;
  useEffect(() => {
    // CPUs play themselves: keep showing a person's phone while they do.
    if (acting && !snap?.state.players[acting]?.cpu) setViewing(acting);
  }, [acting, snap?.state.phase.kind]);

  const tv = useMemo(() => (snap ? tvView(snap) : null), [snap]);

  if (!host || !snap || !tv) {
    return (
      <Setup
        onStart={(names, ending, pieces, cpus) => {
          unlockAudio();
          const h = Host.start(
            names.map((name, i) => ({ id: `p${i + 1}`, name, piece: pieces[i], cpu: cpus[i] })),
            undefined,
            save,
            ending,
          );
          setHost(h);
        }}
        onExit={onExit}
      />
    );
  }

  const me = viewing ?? snap.state.turnOrder[0]!;
  const send = async (a: Action) => host.dispatch(a, me);

  return (
    <div className="local">
      <TV snap={tv} onSkip={() => host.skip()} onStallSkip={() => host.skipStalled()} onReading={(r) => host.setReading(r)} />
      <div className="local-phones">
        <nav className="phone-tabs" aria-label="Players">
          {snap.state.turnOrder.map((id) => (
            <button key={id} className={id === me ? 'on' : ''} onClick={() => setViewing(id)}>
              <PieceBadge piece={pieceFor(snap.state, id)} size={28} />
              {snap.state.players[id]!.name}
              {snap.state.players[id]!.cpu && <small className="cpu-tag">CPU</small>}
            </button>
          ))}
        </nav>
        <div className="phone-frame">
          <Phone key={me} snap={phoneView(snap, me)} me={me} send={send} />
        </div>
        <button
          className="link"
          onClick={() => {
            if (!confirm('End this test game and start over?')) return;
            host.dispose();
            localStorage.removeItem(KEY);
            setHost(null);
            setSnap(null);
          }}
        >
          Start over
        </button>
      </div>
    </div>
  );
}

function Setup({ onStart, onExit }: { onStart: (names: string[], ending: Ending, pieces: string[], cpus: (Persona | undefined)[]) => void; onExit: () => void }) {
  const [names, setNames] = useState(['Chris', 'Josh', 'Sam', 'Ava']);
  // Each seat is a person or a CPU with an attitude.
  const [kinds, setKinds] = useState<(Persona | 'human')[]>(['human', 'human', 'human', 'human']);
  const [pieces, setPieces] = useState(() => PIECES.slice(0, 8).map((p) => p.id));
  // Tapping a piece moves that seat to the next piece nobody else has.
  const cycle = (i: number) => {
    const others = pieces.slice(0, names.length).filter((_, j) => j !== i);
    const at = PIECES.findIndex((p) => p.id === pieces[i]);
    for (let k = 1; k <= PIECES.length; k++) {
      const next = PIECES[(at + k) % PIECES.length]!.id;
      if (!others.includes(next)) {
        setPieces(pieces.map((p, j) => (j === i ? next : p)));
        return;
      }
    }
  };
  const [ending, setEnding] = useState<Ending>(DEFAULT_ENDING);
  const [reading, setReading] = useState<Reading>(readingPref);
  const clean = names.map((n) => n.trim()).filter(Boolean);
  return (
    <div className="setup">
      <h1 className="wordmark">Exchange</h1>
      <p className="lede">Test mode: play every seat from this screen. The board shows on the left and each player's phone on the right.</p>
      {names.map((n, i) => (
        <div key={i} className="setup-seat">
          <button className="setup-piece" aria-label={`Change ${n || `player ${i + 1}`}'s piece`} onClick={() => cycle(i)}>
            <PieceBadge piece={pieceById(pieces[i])} size={40} />
          </button>
          <input
            value={n}
            placeholder={`Player ${i + 1}`}
            aria-label={`Player ${i + 1} name`}
            onChange={(e) => setNames(names.map((x, j) => (j === i ? e.target.value : x)))}
          />
          <select
            className="setup-kind"
            aria-label={`Who plays ${n || `seat ${i + 1}`}`}
            value={kinds[i] ?? 'human'}
            onChange={(e) => {
              const k = e.target.value as Persona | 'human';
              setKinds(names.map((_, j) => (j === i ? k : (kinds[j] ?? 'human'))));
              // A new CPU takes a name to match, unless the seat already has one typed.
              if (k !== 'human' && (!n.trim() || ['Chris', 'Josh', 'Sam', 'Ava'].includes(n))) {
                const used = new Set(names);
                const pick = ATTITUDES[k].names.find((x) => !used.has(x)) ?? ATTITUDES[k].names[0]!;
                setNames(names.map((x, j) => (j === i ? pick : x)));
              }
            }}
          >
            <option value="human">Person</option>
            {PERSONAS.map((p) => (
              <option key={p} value={p}>
                CPU, {ATTITUDES[p].label}
              </option>
            ))}
          </select>
        </div>
      ))}
      <p className="setup-hint">Tap a piece to change it.</p>
      <div className="row setup-count">
        <button
          disabled={names.length >= 8}
          onClick={() => {
            setNames([...names, '']);
            setKinds([...names.map((_, j) => kinds[j] ?? 'human'), 'human']);
          }}
        >
          Add a player
        </button>
        <button disabled={names.length <= 3} onClick={() => setNames(names.slice(0, -1))}>
          Remove a player
        </button>
      </div>
      <EndingPicker value={ending} onChange={setEnding} />
        <ReadingPicker value={reading} onChange={(r) => { setReading(r); setReadingPref(r); }} />
      <HowToPlay collapsible />
      <button
        className="primary huge"
        disabled={clean.length < 3}
        onClick={() =>
          onStart(
            clean,
            ending,
            names.map((n, i) => (n.trim() ? pieces[i]! : null)).filter((x): x is string => x !== null),
            names.map((n, i) => (n.trim() ? kinds[i] ?? 'human' : null)).filter((x) => x !== null).map((k) => (k === 'human' ? undefined : (k as Persona))),
          )
        }
      >
        Start a test game with {clean.length} players
      </button>
      <button className="link" onClick={onExit}>
        Back
      </button>
    </div>
  );
}
