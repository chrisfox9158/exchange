// A friend who turns up once the season is on takes over a computer stable.
import { beforeEach, expect, test, vi } from 'vitest';

type Events = { onHello: (token: string, name: string) => { playerId: string } | { refuse: string }; onSay: (id: string, say: unknown) => void; onGone: (id: string) => void };
let events: Events;
let moved: [string, string][] = [];
vi.mock('@shared/net', () => ({
  HostLink: class {
    constructor(_room: string, _code: string, e: Events) { events = e; }
    broadcast() {}
    drop() {}
    move(from: string, to: string) { moved.push([from, to]); }
    close() {}
  },
}));
const { RaceHost } = await import('../src/app/host');

const store = new Map<string, string>();
beforeEach(() => {
  moved = [];
  store.clear();
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) });
});
const begun = () => {
  const host = new RaceHost('BCDF');
  const first = events.onHello('t1', 'Sam');
  if ('refuse' in first) throw new Error(first.refuse);
  host.startSeason(5);
  return { host, sam: first.playerId };
};
const join = (token: string, name: string) => { const r = events.onHello(token, name); return 'refuse' in r ? null : r.playerId; };
const see = (host: InstanceType<typeof RaceHost>, id: string) => (host as unknown as { see: (id: string) => { phase: string; stables: { id: string }[]; view: { me: { id: string } } } | null }).see(id)!;

test('a late phone picks a computer stable and keeps everything it had', () => {
  const { host } = begun();
  const kit = join('t2', 'Kit')!;
  expect(see(host, kit)).toMatchObject({ phase: 'late' });
  expect(see(host, kit).stables.map((s) => s.id).sort()).toEqual(['cpu0', 'cpu1', 'cpu2']);
  const before = structuredClone(host.season!.stables.find((s) => s.id === 'cpu1')!);
  events.onSay(kit, { k: 'take', stable: 'cpu1' });
  const now = host.season!.stables.find((s) => s.id === 'cpu1')!;
  expect(now).toEqual({ ...before, cpu: false, owner: 'Kit' });
  expect(moved).toEqual([[kit, 'cpu1']]);
  expect(see(host, 'cpu1')).toMatchObject({ phase: 'season', view: { me: { id: 'cpu1' } } });
  expect(host.season!.news[0]).toContain('Kit takes over');
  // Its phone comes back to it, and it can play.
  events.onGone('cpu1');
  expect(join('t2', 'Kit')).toBe('cpu1');
  events.onSay('cpu1', { k: 'season', ask: { type: 'ready', on: true } });
  expect(host.season!.ready).toContain('cpu1');
});

test('nobody can take a stable that has an owner, and a guest can do nothing else', () => {
  const { host, sam } = begun();
  const kit = join('t2', 'Kit')!, lee = join('t3', 'Lee')!;
  events.onSay(kit, { k: 'take', stable: sam });
  events.onSay(kit, { k: 'season', ask: { type: 'ready', on: true } });
  events.onSay(sam, { k: 'take', stable: 'cpu0' });
  // A phone may not send the TV's own action.
  events.onSay(sam, { k: 'season', ask: { type: 'takeOver', stable: 'cpu0', owner: 'Sam' } });
  expect(host.season!.stables.filter((s) => s.cpu)).toHaveLength(3);
  expect(host.season!.ready).not.toContain(kit);
  events.onSay(kit, { k: 'take', stable: 'cpu0' });
  events.onSay(lee, { k: 'take', stable: 'cpu0' });
  expect(host.season!.stables.find((s) => s.id === 'cpu0')!.owner).toBe('Kit');
  expect(see(host, lee).stables).toHaveLength(2);
});

test('the step no longer waits for guests, and does wait for the new owner', () => {
  const { host, sam } = begun();
  const kit = join('t2', 'Kit')!, step = () => host.season!.now.step, was = step();
  events.onSay(kit, { k: 'take', stable: 'cpu0' });
  events.onSay(sam, { k: 'season', ask: { type: 'ready', on: true } });
  expect(step()).toBe(was);
  events.onSay('cpu0', { k: 'season', ask: { type: 'ready', on: true } });
  expect(step()).not.toBe(was);
});

test('once every stable has an owner, a new name is turned away and an old one is not', () => {
  const { sam } = begun();
  for (const n of [0, 1, 2]) events.onSay(join(`x${n}`, `P${n}`)!, { k: 'take', stable: `cpu${n}` });
  expect(events.onHello('t9', 'Zed')).toHaveProperty('refuse');
  events.onGone(sam);
  expect(join('t10', 'sam')).toBe(sam);
});

test('a saved season brings the late friend back to the same stable', () => {
  const { host } = begun();
  events.onSay(join('t2', 'Kit')!, { k: 'take', stable: 'cpu2' });
  host.leaveSeason();
  const again = new RaceHost('GHJK');
  again.resume();
  expect(join('t2', 'Kit')).toBe('cpu2');
});
