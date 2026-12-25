import { describe, expect, it } from 'vitest';
import { cpuAction, PERSONAS, type Persona } from '../src/bots/cpu';
import { DEFAULT_CONFIG } from '../src/engine/config';
import { apply, createGame } from '../src/engine/game';
import { GameError, type Action, type GameState } from '../src/engine/state';

/** Plays CPUs against each other the way the host's driver does, without the waiting. */
function play(seed: number, rounds: number) {
  const seats = PERSONAS;
  let s: GameState = createGame(seats.map((p, i) => ({ id: `p${i + 1}`, name: p, cpu: p })), seed, DEFAULT_CONFIG);
  let r = seed;
  const rand = () => ((r = (r * 1103515245 + 12345) % 2147483648) / 2147483648);
  const done = new Set<string>();
  let refused = 0;
  while (s.phase.kind !== 'game-over' && s.round <= rounds) {
    const cur = s.turnOrder[s.current]!;
    let acted = false;
    for (const id of [cur, ...s.turnOrder.filter((x) => x !== cur)]) {
      const a = cpuAction(s, id, s.players[id]!.cpu as Persona, rand);
      if (!a) continue;
      try {
        s = apply(s, a).state;
        done.add(a.type);
        acted = true;
        break;
      } catch (e) {
        if (!(e instanceof GameError)) throw e;
        refused++;
        // As the host's driver does: a deal that can't go through (the CPU can't see the other
        // side's cash) is declined instead.
        if (a.type === 'respondDeal' && a.accept) {
          s = apply(s, { ...a, accept: false }).state;
          acted = true;
          break;
        }
        if (s.phase.kind === 'end-turn') {
          s = apply(s, { type: 'endTurn', player: cur }).state;
          acted = true;
          break;
        }
      }
    }
    if (!acted) {
      const k = s.phase.kind;
      const close: Action | null = k === 'auction' || k === 'fire-sale' ? { type: 'closeAuction' } : k === 'vote' ? { type: 'closeVote' } : k === 'founders' ? { type: 'closeFounders' } : null;
      if (!close) throw new Error(`CPUs stuck in ${k}`);
      s = apply(s, close).state;
    }
  }
  return { s, done, refused };
}

describe('CPU players', () => {
  it('play a game among themselves without getting stuck', () => {
    const { s, done, refused } = play(11, 35);
    expect(s.round).toBeGreaterThan(20);
    for (const t of ['roll', 'move', 'buyLot', 'bid', 'endTurn', 'founderChoice', 'build']) expect(done).toContain(t);
    expect(refused).toBeLessThan(10);
  });

  it('answers a deal by its value, without peeking at anyone else’s cash', () => {
    const s = createGame([{ id: 'a', name: 'A' }, { id: 'b', name: 'B', cpu: 'banker' }, { id: 'c', name: 'C' }], 4, DEFAULT_CONFIG);
    s.lots['LOT:NEON-E-1'] = { owner: 'b', company: null };
    s.deals = [{ id: 'd1', from: 'a', to: 'b', give: { cash: 20, shares: {}, lots: [] }, get: { cash: 0, shares: {}, lots: ['LOT:NEON-E-1'] } }];
    expect(cpuAction(s, 'b', 'banker', () => 0.5)).toMatchObject({ type: 'respondDeal', accept: false });
    s.deals = [{ id: 'd2', from: 'a', to: 'b', give: { cash: 400, shares: {}, lots: [] }, get: { cash: 0, shares: {}, lots: ['LOT:NEON-E-1'] } }];
    const rich = cpuAction(s, 'b', 'banker', () => 0.5);
    s.players.a!.cash = 1;
    expect(cpuAction(s, 'b', 'banker', () => 0.5)).toEqual(rich);
    expect(rich).toMatchObject({ type: 'respondDeal', accept: true });
  });

  it('sees the game the way its phone does', async () => {
    const { cpuView } = await import('../src/bots/cpu');
    const s = createGame([{ id: 'a', name: 'A' }, { id: 'b', name: 'B', cpu: 'banker' }, { id: 'c', name: 'C' }], 4, DEFAULT_CONFIG);
    const v = cpuView(s, 'b', () => 0.25);
    expect(v.players.a!.cash).toBe(-1);
    expect(v.players.b!.cash).toBe(s.players.b!.cash);
    expect(v.decks.daily).toEqual([]);
    expect(v.seed).not.toBe(s.seed);
  });
});

describe('CPUs weighing bundles', () => {
  it('pays with what it values least, and never with its own CEO stake', async () => {
    const { buildPayment } = await import('../src/bots/cpu');
    const s = createGame([{ id: 'a', name: 'A', cpu: 'shark' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }], 4, DEFAULT_CONFIG);
    Object.assign(s.companies.NEON, { status: 'active', totalShares: 100, float: 30, holdings: { a: 30 }, pool: 40, sentiment: 1, ceo: 'a' });
    Object.assign(s.companies.MRDN, { status: 'active', totalShares: 100, float: 30, holdings: { a: 10, b: 20 }, pool: 40, sentiment: 1, ceo: 'b' });
    s.lots['LOT:ASTN-E-1'] = { owner: 'a', company: null };
    s.players.a!.cash = 300;
    // A Shark rates lots lowest, then cash, and prizes shares: it pays with the lot first.
    const pay = buildPayment(s, 'a', 'shark', 120)!;
    expect(pay.lots).toEqual(['LOT:ASTN-E-1']);
    expect(pay.shares.NEON).toBeUndefined();
  });
});
