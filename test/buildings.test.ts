import { describe, expect, it } from 'vitest';
import { bankSupply, buildableLots, setOf } from '../src/engine/buildings';
import { apply, createGame } from '../src/engine/game';
import { companyToll, sharePrice } from '../src/engine/market';
import type { GameState } from '../src/engine/state';
import { FIXED } from './fixed';

const SET = ['LOT:MRDN-E-1', 'LOT:MRDN-E-2', 'LOT:MRDN-E-3'];

function game(): GameState {
  const s = createGame([{ id: 'a', name: 'Chris' }, { id: 'b', name: 'Josh' }, { id: 'c', name: 'Sam' }], 3, FIXED);
  const c = s.companies.MRDN;
  Object.assign(c, { status: 'active', totalShares: 100, float: 30, holdings: { a: 40, b: 10 }, pool: 20, sentiment: 1, ceo: 'a' });
  for (const id of SET) s.lots[id] = { owner: null, company: 'MRDN' };
  s.players.a!.cash = 5000;
  s.players.a!.position = 'HQ:MRDN';
  s.phase = { kind: 'roll' };
  return s;
}

const build = (s: GameState, lotId: string, player = 'a') => apply(s, { type: 'build', player, lotId }).state;

describe('build-ups', () => {
  it('groups a street’s three district lots into a set', () => {
    expect(setOf('LOT:MRDN-E-2')).toEqual(SET);
  });

  it('only builds on a whole street, by the CEO, on their turn', () => {
    const s = game();
    s.lots['LOT:MRDN-E-3'] = { owner: 'c', company: null };
    expect(() => build(s, 'LOT:MRDN-E-1')).toThrow(/whole street/);
    const notCeo = game();
    notCeo.current = 1;
    expect(() => build(notCeo, 'LOT:MRDN-E-1', 'b')).toThrow(/CEO/);
    const later = game();
    later.current = 1;
    expect(() => build(later, 'LOT:MRDN-E-1')).toThrow(/your turn/);
  });

  it('only builds while the CEO stands on the company’s HQ or land', () => {
    const away = game();
    away.players.a!.position = 'LOT:NEON-E-1';
    expect(() => build(away, 'LOT:MRDN-E-1')).toThrow(/HQ or company land/);
    expect(buildableLots(away, 'a')).toEqual([]);
    const district = game();
    district.players.a!.position = 'LOT:MRDN-S-2'; // in the district, but not company land
    expect(() => build(district, 'LOT:MRDN-E-1')).toThrow(/HQ or company land/);
    const onLot = game();
    onLot.players.a!.position = 'LOT:MRDN-E-2';
    expect(() => build(onLot, 'LOT:MRDN-E-1')).not.toThrow();
    const owned = game();
    owned.players.a!.position = 'LOT:NEON-E-1';
    owned.lots['LOT:NEON-E-1'] = { owner: null, company: 'MRDN' }; // company land outside its district
    expect(() => build(owned, 'LOT:MRDN-E-1')).not.toThrow();
  });

  it('builds evenly across the street', () => {
    let s = build(game(), 'LOT:MRDN-E-1');
    expect(() => build(s, 'LOT:MRDN-E-1')).toThrow(/rest of the street/);
    s = build(build(s, 'LOT:MRDN-E-2'), 'LOT:MRDN-E-3');
    expect(buildableLots(s, 'a').map((b) => b.lotId).sort()).toEqual(SET);
  });

  it('charges the CEO, hands them shares, and lifts the price', () => {
    const s = game();
    const before = sharePrice(s, 'MRDN');
    const r = apply(s, { type: 'build', player: 'a', lotId: 'LOT:MRDN-E-1' });
    const ev = r.events.find((e) => e.kind === 'built')!;
    expect(ev).toMatchObject({ kind: 'built', level: 1, cost: 50 });
    expect(r.state.players.a!.cash).toBe(5000 - 50);
    expect(r.state.companies.MRDN.holdings.a).toBeGreaterThan(40);
    expect(sharePrice(r.state, 'MRDN')).toBeGreaterThan(before);
  });

  it('multiplies the toll, most of all with a Tower', () => {
    let s = game();
    const bare = companyToll(s, 'MRDN', 'LOT:MRDN-E-3');
    for (let level = 1; level <= 5; level++) for (const id of SET) s = build(s, id);
    expect(s.lots['LOT:MRDN-E-3']!.buildings).toBe(5);
    expect(companyToll(s, 'MRDN', 'LOT:MRDN-E-3')).toBe(bare * s.config.build.tollMultiplier[5]!);
    expect(() => build(s, 'LOT:MRDN-E-3')).toThrow(/Tower/);
  });

  it('draws from a fixed bank: a Tower hands its four offices back', () => {
    let s = game();
    const full = bankSupply(s);
    for (const id of SET) s = build(s, id);
    expect(bankSupply(s).offices).toBe(full.offices - 3);
    for (let level = 2; level <= 5; level++) for (const id of SET) s = build(s, id);
    expect(bankSupply(s)).toEqual({ offices: full.offices, towers: full.towers - 3 });
    s.config = { ...s.config, build: { ...s.config.build, offices: 0 } };
    const t = game();
    t.config = s.config;
    expect(() => build(t, 'LOT:MRDN-E-1')).toThrow(/out of offices/);
  });

  it('keeps the buildings when the company is taken over', () => {
    let s = build(game(), 'LOT:MRDN-E-1');
    for (const l of Object.values(s.lots)) if (l.company === 'MRDN') l.company = 'CSCD';
    expect(s.lots['LOT:MRDN-E-1']!.buildings).toBe(1);
  });
});
