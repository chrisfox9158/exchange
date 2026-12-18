import { isReadableSave } from '../engine/state';
import { DEFAULT_ENDING, EndingPicker, type Ending } from './Ending';
// Test mode: the whole game on one screen. The TV on the left, every player's phone on the
// right, switching to whoever needs to act. Nothing leaves this browser.

import { useEffect, useMemo, useState } from 'react';
import type { Action, GameState } from '../engine/state';
import { Host, phoneView, tvView, type HostSnapshot } from './host';
import { Phone } from './phone/Phone';
import { PieceBadge, pieceFor } from './pieces';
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
    if (acting) setViewing(acting);
  }, [acting, snap?.state.phase.kind]);

  const tv = useMemo(() => (snap ? tvView(snap) : null), [snap]);

  if (!host || !snap || !tv) {
    return (
      <Setup
        onStart={(names, ending) => {
          const h = Host.start(
            names.map((name, i) => ({ id: `p${i + 1}`, name })),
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
      <TV snap={tv} onSkip={() => host.skip()} />
      <div className="local-phones">
        <nav className="phone-tabs" aria-label="Players">
          {snap.state.turnOrder.map((id) => (
            <button key={id} className={id === me ? 'on' : ''} onClick={() => setViewing(id)}>
              <PieceBadge piece={pieceFor(snap.state, id)} size={28} />
              {snap.state.players[id]!.name}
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

function Setup({ onStart, onExit }: { onStart: (names: string[], ending: Ending) => void; onExit: () => void }) {
  const [names, setNames] = useState(['Chris', 'Josh', 'Sam', 'Ava']);
  const [ending, setEnding] = useState<Ending>(DEFAULT_ENDING);
  const clean = names.map((n) => n.trim()).filter(Boolean);
  return (
    <div className="setup">
      <h1 className="wordmark">Exchange</h1>
      <p className="lede">Test mode: play every seat from this screen. The board shows on the left and each player's phone on the right.</p>
      {names.map((n, i) => (
        <input
          key={i}
          value={n}
          placeholder={`Player ${i + 1}`}
          aria-label={`Player ${i + 1} name`}
          onChange={(e) => setNames(names.map((x, j) => (j === i ? e.target.value : x)))}
        />
      ))}
      <div className="row">
        <button disabled={names.length >= 8} onClick={() => setNames([...names, ''])}>
          Add a player
        </button>
        <button disabled={names.length <= 3} onClick={() => setNames(names.slice(0, -1))}>
          Remove one
        </button>
      </div>
      <EndingPicker value={ending} onChange={setEnding} />
      <button className="primary huge" disabled={clean.length < 3} onClick={() => onStart(clean, ending)}>
        Start a test game with {clean.length} players
      </button>
      <button className="link" onClick={onExit}>
        Back
      </button>
    </div>
  );
}
