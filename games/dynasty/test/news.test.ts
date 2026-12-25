import { describe, expect, it } from 'vitest';
import { opened } from './helpers';
import { reportOn } from '../src/app/scoutView';
import { seasonView } from '../src/app/seasonView';
import { playStep } from '../src/bots/season';
import { HEADLINES, print, STORIES, type Headline } from '../src/engine/headlines';
import { overall } from '../src/engine/life';
import { appraise, quickPrice } from '../src/engine/market';
import { COUSIN, PERKS, type Perk } from '../src/engine/perks';
import { recap } from '../src/engine/saga';
import { freeTrips } from '../src/engine/scouting';
import { horsesOf, newSeason, stableOf, type Season } from '../src/engine/season';
import { buildCost, buildsIn, racesOf, stallsOf, upkeep } from '../src/engine/state';
import { tipCost } from '../src/engine/shady';
import { wants } from '../src/engine/staff';

const table = (perks: (Perk | null)[] = [], cpu = false) => ['a', 'b', 'c', 'd'].map((id, i) => ({ id, name: id.toUpperCase(), owner: id, color: 'green', cpu, perk: perks[i] ?? null }));
const of = (st: Season, id: string) => stableOf(st, id)!;
const clock = { left: null, racing: false };
const under = (st: Season, headline: Headline | null): Season => ({ ...st, headline });
/** Plays on until a year opens. */
function play(st: Season, year: number): Season {
  while (!st.over && !(st.now.year === year && st.now.step === 'paper')) st = playStep(st);
  return st;
}

describe('the front page', () => {
  it('opens every year, with no rule in the first', () => {
    let st = newSeason(table([], true), 3);
    expect(st.now.step).toBe('paper');
    expect(st.headline).toBeNull();
    st = play(st, 2);
    expect(HEADLINES).toContain(st.headline);
    expect(st.awards.length).toBeGreaterThan(0);
    expect(seasonView(st, 'a', clock).paper!.title).toBe(STORIES[st.headline!].title);
  });
  it('prints every headline once before it repeats one', () => {
    const st = opened(table(), 9), seen: Headline[] = [];
    for (let i = 0; i < HEADLINES.length; i++) { print(st); seen.push(st.headline!); }
    expect(new Set(seen).size).toBe(HEADLINES.length);
    print(st);
    expect(st.told).toEqual([st.headline]);
  });
  it('changes prices, purses, building and pay for everyone, for as long as it lasts', () => {
    const st = opened(table(), 4), h = horsesOf(st, 'a')[0]!, person = st.people.find((p) => p.role === 'jockey')!, plain = under(st, null);
    expect(appraise(under(st, 'slump'), h)).toBeLessThan(appraise(plain, h) * 0.75);
    expect(quickPrice(under(st, 'buyer'), h)).toBe(appraise(plain, h));
    const young = { ...h, life: { ...h.life, age: 2 } };
    const dearer = appraise(under(st, 'craze'), young) / appraise(plain, young); // prices are round numbers
    expect(dearer).toBeGreaterThan(1.4);
    expect(dearer).toBeLessThan(1.6);
    expect(buildCost(under(st, 'builders'), 1)).toBe(buildCost(plain, 1)! * 0.75);
    expect(buildsIn(under(st, 'builders'))).toBe(buildsIn(plain) + 1);
    expect(tipCost(under(st, 'tests'))).toBe(0);
    expect(wants(under(st, 'riders'), person, of(st, 'a'))).toBeLessThan(wants(plain, person, of(st, 'a')) * 0.75);
    const at = (week: number, hl: Headline | null) => racesOf({ ...under(st, hl), now: { year: 2, week, step: 'prep' } });
    expect(at(2, 'oil').main.purse).toBe(1_000_000);
    expect(at(3, 'oil').main.purse).toBe(at(3, null).main.purse);
    expect(at(3, 'claims').minor.purse).toBe(at(3, null).minor.purse * 3);
    expect(at(6, 'babies').minor.purse).toBe(at(6, null).minor.purse * 2);
  });
  it('keeps a dry year dry and lets everyone read the numbers in a year of form', () => {
    let st = under(play(newSeason(table([], true), 8), 2), 'dry');
    while (st.now.step !== 'gate') { st = playStep(st); if (st.now.step === 'prep') expect(st.rain).toBe(0); }
    expect(['light', 'heavy']).not.toContain(st.weather);
    const x = under(st, 'form'), rival = horsesOf(x, 'b').find((h) => h.life.age > 1)!;
    expect(reportOn(x, of(x, 'a'), rival)).toMatchObject({ from: 'From The Backstretch', prime: null });
    expect(reportOn(under(st, null), of(st, 'a'), { ...rival, books: false })?.from).not.toBe('From The Backstretch');
  });
});

describe('a founding perk', () => {
  it('leaves each stable the one thing its family got right', () => {
    const st = opened(table(['mare', 'track', 'barn', 'eye']), 6), plain = opened(table(), 6);
    expect(horsesOf(st, 'a')).toHaveLength(horsesOf(plain, 'a').length + 1);
    const mare = horsesOf(st, 'a', 'breeding')[0]!;
    expect(mare.life.sex).toBe('filly');
    expect(st.tree[mare.dam]!.wins).toBeGreaterThan(10);
    expect(of(st, 'b').levels.track).toBe(4);
    expect(stallsOf(of(st, 'c')).racing).toBe(stallsOf(of(plain, 'c')).racing + 1);
    expect(upkeep(of(st, 'c'))).toBeLessThan(upkeep(of(plain, 'c')));
    expect(freeTrips(of(st, 'd'))).toBe(COUSIN);
  });
  it('gives a better first trainer, or jockeys who like you', () => {
    const st = opened(table(['horseman', 'handshake']), 6), boss = (id: string) => st.people.find((p) => p.role === 'trainer' && p.boss === id)!;
    expect(boss('a').skill).toBeGreaterThan(boss('b').skill);
    expect(boss('a').nature).toBe('loyal');
    for (const p of st.people.filter((x) => x.role === 'jockey')) expect(p.loyal.b).toBeGreaterThanOrEqual(60);
  });
  it('leaves the two horses everyone starts with alike', () => {
    for (const perk of PERKS) {
      const st = opened(table([perk]), 12), best = (id: string) => horsesOf(st, id, 'racing').reduce((n, h) => n + overall(h.life), 0);
      expect(Math.abs(best('a') - best('b'))).toBeLessThan(8);
    }
  });
});

describe('a stable’s history', () => {
  it('adds up, and gives every stable a story', () => {
    let st = newSeason(table(['mare', 'eye', 'barn', 'track'], true), 21);
    st.years = 3;
    while (!st.over) st = playStep(st);
    for (const s of st.stables) {
      const r = recap(st, s);
      expect(r.years).toHaveLength(3);
      expect(r.years[2]).toBe(s.legend);
      expect(r.wins).toBeLessThanOrEqual(r.runs);
      expect(r.big).toBeLessThanOrEqual(r.wins);
      expect(r.title && r.story).toBeTruthy();
      expect(Object.values(s.saga.riders).reduce((n, x) => n + x.wins, 0)).toBeLessThanOrEqual(r.wins);
      for (const o of st.stables) if (o !== s) expect(s.saga.vs[o.id]?.ahead ?? 0).toBe(o.saga.vs[s.id]?.behind ?? 0);
    }
    expect(seasonView(st, 'a', clock).recap!.title).toBe(recap(st, of(st, 'a')).title);
  }, 30_000);
});
