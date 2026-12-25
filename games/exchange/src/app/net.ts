// Peer-to-peer play. The TV's browser is the host: phones connect straight to it over WebRTC.
// PeerJS's free matchmaking server only introduces them; game data never passes through it.

import Peer, { type DataConnection, type PeerOptions } from 'peerjs';
import type { Action } from '../engine/state';
import type { HostSnapshot } from './host';

/** Messages from a phone to the host. */
export type ToHost =
  | { t: 'hello'; token: string; name: string }
  | { t: 'action'; id: number; action: Action }
  /** In the lobby: this player wants that piece. */
  | { t: 'pick'; piece: string };

/** Messages from the host to a phone. */
export type ToPhone =
  | { t: 'welcome'; playerId: string; lobby: boolean }
  | { t: 'lobby'; names: string[]; seats?: { id: string; name: string; piece: string; cpu?: string }[] }
  | { t: 'snap'; snap: HostSnapshot }
  | { t: 'result'; id: number; error: string | null }
  | { t: 'refused'; reason: string };

const PREFIX = 'exchange-game-';
const LETTERS = 'BCDFGHJKLMNPQRSTVWXZ'; // no vowels: no accidental words, no 0/O mix-ups

export function newRoomCode(): string {
  return Array.from({ length: 4 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');
}

export function normalizeCode(code: string): string {
  return code.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
}

/**
 * PeerJS settings. Normally the free public server; a `?peer=host:port` query lets tests point at
 * a local PeerServer instead.
 */
export function peerOptions(): PeerOptions {
  const q = new URLSearchParams(location.search).get('peer');
  if (!q) return { debug: 1 };
  const [host, port] = q.split(':');
  return { host, port: Number(port ?? 9000), path: '/', secure: false, debug: 1 };
}

export function peerIdFor(code: string) {
  return PREFIX + normalizeCode(code);
}

/** The link a phone opens to join, for the QR code. */
export function joinUrl(code: string): string {
  const url = new URL(location.href);
  url.hash = `#/join/${code}`;
  return url.toString();
}

// --- Host side ------------------------------------------------------------------

export interface HostNetEvents {
  /** A phone said hello. Return the player id to seat it as, or a reason to refuse. */
  onHello: (token: string, name: string) => { playerId: string } | { refuse: string };
  onAction: (playerId: string, action: Action) => string | null;
  onStatus: (status: string) => void;
  /** A phone was just seated: send it the current lobby or game. */
  onSeated: (playerId: string) => void;
  /** A phone in the lobby asked for a piece. */
  onPick?: (playerId: string, piece: string) => void;
}

export class HostNet {
  private peer: Peer | null = null;
  private conns = new Map<string, { conn: DataConnection; playerId: string | null }>();
  private destroyed = false;

  constructor(
    readonly code: string,
    private events: HostNetEvents,
  ) {
    this.open(0);
  }

  private open(attempt: number) {
    if (this.destroyed) return;
    const peer = new Peer(peerIdFor(this.code), peerOptions());
    this.peer = peer;
    peer.on('open', () => this.events.onStatus('ready'));
    peer.on('connection', (conn) => this.accept(conn));
    peer.on('disconnected', () => {
      // Lost the matchmaking server (not the phones): reconnect so new phones can still join.
      if (!this.destroyed && !peer.destroyed) peer.reconnect();
    });
    peer.on('error', (err: { type?: string }) => {
      if (err.type === 'unavailable-id' && attempt < 15) {
        // After a refresh the server can hold the old id for a few seconds.
        this.events.onStatus('Reclaiming the room code…');
        peer.destroy();
        setTimeout(() => this.open(attempt + 1), 2000);
        return;
      }
      if (err.type === 'network' || err.type === 'server-error' || err.type === 'socket-error') {
        this.events.onStatus('Can’t reach the matchmaking server. Check the internet connection.');
        return;
      }
      this.events.onStatus(`Connection problem: ${err.type ?? 'unknown'}`);
    });
  }

  private accept(conn: DataConnection) {
    this.conns.set(conn.peer, { conn, playerId: null });
    conn.on('data', (raw) => {
      const msg = raw as ToHost;
      const entry = this.conns.get(conn.peer);
      if (!entry) return;
      if (msg.t === 'hello') {
        const seat = this.events.onHello(msg.token, msg.name);
        if ('refuse' in seat) {
          this.send(conn, { t: 'refused', reason: seat.refuse });
          return;
        }
        // One live connection per player: drop any older one (an old tab, a reconnect).
        for (const [peerId, other] of this.conns) {
          if (peerId !== conn.peer && other.playerId === seat.playerId) {
            other.conn.close();
            this.conns.delete(peerId);
          }
        }
        entry.playerId = seat.playerId;
        this.send(conn, { t: 'welcome', playerId: seat.playerId, lobby: false });
        this.events.onSeated(seat.playerId);
        return;
      }
      if (msg.t === 'pick' && entry.playerId) {
        this.events.onPick?.(entry.playerId, msg.piece);
        return;
      }
      if (msg.t === 'action' && entry.playerId) {
        const error = this.events.onAction(entry.playerId, msg.action);
        this.send(conn, { t: 'result', id: msg.id, error });
      }
    });
    conn.on('close', () => this.conns.delete(conn.peer));
    conn.on('error', () => this.conns.delete(conn.peer));
  }

  /** Sends each seated phone its own view. */
  broadcast(view: (playerId: string) => ToPhone) {
    for (const { conn, playerId } of this.conns.values()) if (playerId && conn.open) this.send(conn, view(playerId));
  }

  sendTo(playerId: string, msg: ToPhone) {
    for (const { conn, playerId: pid } of this.conns.values()) if (pid === playerId && conn.open) this.send(conn, msg);
  }

  connectedPlayers(): Set<string> {
    return new Set([...this.conns.values()].filter((c) => c.conn.open && c.playerId).map((c) => c.playerId!));
  }

  private send(conn: DataConnection, msg: ToPhone) {
    try {
      conn.send(msg);
    } catch {
      /* the phone dropped; it will reconnect */
    }
  }

  destroy() {
    this.destroyed = true;
    this.peer?.destroy();
  }
}

// --- Phone side -------------------------------------------------------------------

export interface PhoneNetEvents {
  onMessage: (msg: ToPhone) => void;
  onStatus: (status: 'connecting' | 'connected' | 'lost' | 'no-room') => void;
}

/** A phone's link to the host. Reconnects by itself when the phone sleeps or the Wi-Fi blips. */
export class PhoneNet {
  private peer: Peer | null = null;
  private conn: DataConnection | null = null;
  private nextId = 1;
  private pending = new Map<number, (error: string | null) => void>();
  private retry: ReturnType<typeof setTimeout> | null = null;
  private destroyed = false;

  constructor(
    readonly code: string,
    private token: string,
    private name: string,
    private events: PhoneNetEvents,
  ) {
    this.connect();
    document.addEventListener('visibilitychange', this.onVisible);
  }

  private onVisible = () => {
    if (document.visibilityState === 'visible' && !this.conn?.open) this.connect();
  };

  private connect() {
    if (this.destroyed) return;
    if (this.retry) clearTimeout(this.retry);
    this.events.onStatus('connecting');
    if (!this.peer || this.peer.destroyed) {
      this.peer = new Peer(peerOptions());
      this.peer.on('error', (err: { type?: string }) => {
        if (err.type === 'peer-unavailable') this.events.onStatus('no-room');
        this.scheduleRetry();
      });
      this.peer.on('disconnected', () => this.peer && !this.peer.destroyed && this.peer.reconnect());
    }
    const peer = this.peer;
    const go = () => {
      const conn = peer.connect(peerIdFor(this.code), { reliable: true });
      this.conn = conn;
      conn.on('open', () => {
        this.events.onStatus('connected');
        conn.send({ t: 'hello', token: this.token, name: this.name } satisfies ToHost);
      });
      conn.on('data', (raw) => {
        const msg = raw as ToPhone;
        if (msg.t === 'result') {
          this.pending.get(msg.id)?.(msg.error);
          this.pending.delete(msg.id);
        }
        this.events.onMessage(msg);
      });
      conn.on('close', () => {
        this.events.onStatus('lost');
        this.scheduleRetry();
      });
    };
    if (peer.open) go();
    else peer.once('open', go);
  }

  private scheduleRetry() {
    if (this.destroyed || this.retry) return;
    this.retry = setTimeout(() => {
      this.retry = null;
      if (!this.conn?.open) this.connect();
    }, 2000);
  }

  /** Asks for a piece in the lobby. The host says no (silently) if someone else has it. */
  pick(piece: string) {
    if (this.conn?.open) this.conn.send({ t: 'pick', piece } satisfies ToHost);
  }

  send(action: Action): Promise<string | null> {
    if (!this.conn?.open) return Promise.resolve('Reconnecting to the game… try again in a moment');
    const id = this.nextId++;
    return new Promise((resolve) => {
      this.pending.set(id, resolve);
      this.conn!.send({ t: 'action', id, action } satisfies ToHost);
      setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          resolve('The TV didn’t answer. Check it’s still on the game page.');
        }
      }, 8000);
    });
  }

  destroy() {
    this.destroyed = true;
    document.removeEventListener('visibilitychange', this.onVisible);
    if (this.retry) clearTimeout(this.retry);
    this.peer?.destroy();
  }
}
