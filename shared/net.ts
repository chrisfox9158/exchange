// Phones to TV over WebRTC, for any game. The TV's browser is the host; PeerJS's free matchmaking
// server only introduces the devices, and game data never passes through it.
//
// A game picks a room prefix and two message types: what a phone may say (Say) and what the TV
// shows a phone (See). This began as Exchange's src/app/net.ts, which still has its own copy.

import Peer, { type DataConnection, type PeerOptions } from 'peerjs';

type ToHost<Say> = { t: 'hello'; token: string; name: string } | { t: 'say'; say: Say };
type ToPhone<See> = { t: 'welcome'; playerId: string } | { t: 'see'; see: See } | { t: 'refused'; reason: string };

const LETTERS = 'BCDFGHJKLMNPQRSTVWXZ'; // no vowels: no accidental words, no 0/O mix-ups

export const newRoomCode = (): string => Array.from({ length: 4 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');
export const normalizeCode = (code: string): string => code.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);

/** Normally the free public server; `?peer=host:port` lets tests use a local PeerServer. */
export function peerOptions(): PeerOptions {
  const q = new URLSearchParams(location.search).get('peer');
  if (!q) return { debug: 1 };
  const [host, port] = q.split(':');
  return { host, port: Number(port ?? 9000), path: '/', secure: false, debug: 1 };
}

/** The link a phone opens to join, for the QR code. */
export function joinUrl(code: string): string {
  const url = new URL(location.href);
  url.hash = `#/join/${code}`;
  return url.toString();
}

export interface HostEvents<Say> {
  /** A phone said hello. Return the player id to seat it as, or a reason to refuse. */
  onHello: (token: string, name: string) => { playerId: string } | { refuse: string };
  onSay: (playerId: string, say: Say) => void;
  /** A phone was just seated: send it what it should see. */
  onSeated: (playerId: string) => void;
  onGone?: (playerId: string) => void;
  /** 'ready', or a sentence to show. */
  onStatus: (status: string) => void;
}

export class HostLink<Say, See> {
  private peer: Peer | null = null;
  private conns = new Map<string, { conn: DataConnection; playerId: string | null }>();
  private closed = false;

  constructor(
    private prefix: string,
    readonly code: string,
    private events: HostEvents<Say>,
  ) {
    this.open(0);
  }

  private open(attempt: number) {
    if (this.closed) return;
    const peer = new Peer(this.prefix + this.code, peerOptions());
    this.peer = peer;
    peer.on('open', () => this.events.onStatus('ready'));
    peer.on('connection', (conn) => this.accept(conn));
    peer.on('disconnected', () => {
      // Lost the matchmaking server, not the phones: reconnect so new phones can still join.
      if (!this.closed && !peer.destroyed) peer.reconnect();
    });
    peer.on('error', (err: { type?: string }) => {
      if (err.type === 'unavailable-id' && attempt < 15) {
        // After a refresh the server can hold the old id for a few seconds.
        this.events.onStatus('Reclaiming the room code…');
        peer.destroy();
        setTimeout(() => this.open(attempt + 1), 2000);
      } else if (err.type === 'network' || err.type === 'server-error' || err.type === 'socket-error') {
        this.events.onStatus('Can’t reach the matchmaking server. Check the internet connection.');
      } else this.events.onStatus(`Connection problem: ${err.type ?? 'unknown'}`);
    });
  }

  private accept(conn: DataConnection) {
    this.conns.set(conn.peer, { conn, playerId: null });
    conn.on('data', (raw) => {
      const msg = raw as ToHost<Say>;
      const entry = this.conns.get(conn.peer);
      if (!entry) return;
      if (msg.t === 'hello') {
        const seat = this.events.onHello(String(msg.token), String(msg.name).slice(0, 16));
        if ('refuse' in seat) return this.post(conn, { t: 'refused', reason: seat.refuse });
        // One live connection per player: drop an old tab or a stale one.
        for (const [id, other] of this.conns)
          if (id !== conn.peer && other.playerId === seat.playerId) {
            this.conns.delete(id);
            other.conn.close();
          }
        entry.playerId = seat.playerId;
        this.post(conn, { t: 'welcome', playerId: seat.playerId });
        this.events.onSeated(seat.playerId);
      } else if (msg.t === 'say' && entry.playerId) this.events.onSay(entry.playerId, msg.say);
    });
    const drop = () => {
      const entry = this.conns.get(conn.peer);
      if (!this.conns.delete(conn.peer)) return;
      if (entry?.playerId) this.events.onGone?.(entry.playerId);
    };
    conn.on('close', drop);
    conn.on('error', drop);
  }

  broadcast(see: (playerId: string) => See | null) {
    for (const { conn, playerId } of this.conns.values()) {
      if (!playerId || !conn.open) continue;
      const s = see(playerId);
      if (s) this.post(conn, { t: 'see', see: s });
    }
  }

  /** Ends the connections of players who no longer have a seat, so their phones ask again. */
  drop(gone: (playerId: string) => boolean) {
    for (const { conn, playerId } of [...this.conns.values()]) if (playerId && gone(playerId)) conn.close();
  }

  /** Gives a phone that is already connected another seat. */
  move(from: string, to: string) {
    for (const entry of this.conns.values()) if (entry.playerId === from) entry.playerId = to;
  }

  connected(): Set<string> {
    return new Set([...this.conns.values()].filter((c) => c.conn.open && c.playerId).map((c) => c.playerId!));
  }

  private post(conn: DataConnection, msg: ToPhone<See>) {
    try {
      void conn.send(msg);
    } catch {
      /* the phone dropped; it will reconnect */
    }
  }

  close() {
    this.closed = true;
    this.peer?.destroy();
  }
}

export type LinkStatus = 'connecting' | 'connected' | 'lost' | 'no-room';

/** A phone's link to the TV. Reconnects by itself when the phone sleeps or the Wi-Fi blips. */
export class PhoneLink<Say, See> {
  private peer: Peer | null = null;
  private conn: DataConnection | null = null;
  private retry: ReturnType<typeof setTimeout> | null = null;
  private closed = false;

  constructor(
    private prefix: string,
    readonly code: string,
    private token: string,
    private name: string,
    private events: { onSee: (see: See) => void; onWelcome?: (playerId: string) => void; onRefused: (reason: string) => void; onStatus: (s: LinkStatus) => void },
  ) {
    this.connect();
    document.addEventListener('visibilitychange', this.onVisible);
  }

  private onVisible = () => {
    if (document.visibilityState === 'visible' && !this.conn?.open) this.connect();
  };

  private connect() {
    if (this.closed) return;
    if (this.retry) clearTimeout(this.retry);
    this.retry = null;
    this.events.onStatus('connecting');
    if (!this.peer || this.peer.destroyed) {
      this.peer = new Peer(peerOptions());
      this.peer.on('error', (err: { type?: string }) => {
        if (err.type === 'peer-unavailable') this.events.onStatus('no-room');
        this.again();
      });
      this.peer.on('disconnected', () => this.peer && !this.peer.destroyed && this.peer.reconnect());
    }
    const peer = this.peer;
    const go = () => {
      const conn = peer.connect(this.prefix + this.code, { reliable: true });
      this.conn = conn;
      conn.on('open', () => {
        this.events.onStatus('connected');
        void conn.send({ t: 'hello', token: this.token, name: this.name } satisfies ToHost<Say>);
      });
      conn.on('data', (raw) => {
        const msg = raw as ToPhone<See>;
        if (msg.t === 'see') this.events.onSee(msg.see);
        else if (msg.t === 'welcome') this.events.onWelcome?.(msg.playerId);
        else if (msg.t === 'refused') this.events.onRefused(msg.reason);
      });
      conn.on('close', () => {
        if (this.closed) return;
        this.events.onStatus('lost');
        this.again();
      });
    };
    if (peer.open) go();
    else peer.once('open', go);
  }

  private again() {
    if (this.closed || this.retry) return;
    this.retry = setTimeout(() => {
      this.retry = null;
      if (!this.conn?.open) this.connect();
    }, 2000);
  }

  /** Says something to the TV. False if the link is down. */
  say(say: Say): boolean {
    if (!this.conn?.open) return false;
    void this.conn.send({ t: 'say', say } satisfies ToHost<Say>);
    return true;
  }

  close() {
    this.closed = true;
    document.removeEventListener('visibilitychange', this.onVisible);
    if (this.retry) clearTimeout(this.retry);
    this.peer?.destroy();
  }
}
