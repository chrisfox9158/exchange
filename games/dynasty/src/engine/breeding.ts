// Families: who can be matched, what it costs, how closely two horses are related, and the foals.
import { headStart, visitsOf } from './buildings';
import { roll } from './dice';
import { middle, type Sire } from './generator';
import { CRAZE, year } from './headlines';
import { ABILITIES } from './horse';
import { newName } from './horseNames';
import { breed, promise, type Genes } from './life';
import { WEAKER } from './shady';
import { blank, freeStalls, inFoal, namesTaken, pay, stableOf, type GameHorse, type Season, type Stable } from './state';

export const BREEDING_WEEKS = 3;
export const FOAL_WEEK = 4;

const round = (n: number) => Math.round(n / 1_000) * 1_000;
/** A public stallion's fee follows how good he is. */
export const sireFee = (s: Sire) => Math.max(3_000, round(8_000 * Math.exp((middle(s.genes) - 75) / 5)));
/** A fair fee for a stable's own stallion follows his racing. */
export const fairFee = (h: GameHorse) => Math.max(3_000, round(3_000 + h.record.earned * 0.04 + h.record.grand * 4_000));

export type Closeness = 'none' | 'related' | 'close';
const PENALTY: Record<Closeness, number> = { none: 0, related: 10, close: 25 };
/** Close: parent and child, or a shared parent. Related: a grandparent in common. */
export function kinship(st: Season, a: string, b: string): Closeness {
  const up = (id: string | null, deep: number): Map<string, number> => {
    const out = new Map<string, number>();
    const walk = (x: string | null, n: number) => {
      if (!x) return;
      out.set(x, Math.min(out.get(x) ?? 9, n));
      if (n < deep) { walk(st.tree[x]?.sire ?? null, n + 1); walk(st.tree[x]?.dam ?? null, n + 1); }
    };
    walk(id, 0);
    return out;
  };
  const A = up(a, 2), B = up(b, 2);
  let least = 9;
  for (const [id, n] of A) if (B.has(id)) least = Math.min(least, n + B.get(id)!);
  return least <= 2 ? 'close' : least <= 4 ? 'related' : 'none';
}

/** A stallion anyone might use: public, or a stable's own. */
export interface Stud {
  id: string;
  name: string;
  owner: string | null;
  fee: number;
  genes: Genes;
}
/** Every stallion this stable could send a mare to, and what he costs it. */
export function studs(st: Season, stable: string): Stud[] {
  const own = Object.values(st.horses).filter((h) => h.owner && h.place === 'breeding' && h.life.sex === 'colt' && (h.owner === stable || (h.fee !== null && h.covers < visitsOf(stableOf(st, h.owner)!.levels))));
  return [
    ...own.map((h) => ({ id: h.id, name: h.life.name, owner: h.owner, fee: h.owner === stable ? 0 : h.fee!, genes: h.life.genes })),
    ...st.sires.map((s) => ({ id: s.id, name: s.name, owner: null, fee: round(sireFee(s) * (year(st, 'craze') ? CRAZE : 1)), genes: s.genes })),
  ];
}
export function cantBreed(st: Season, h: GameHorse): string | null {
  if (h.life.sex !== 'filly') return 'Only a mare can have a foal';
  if (h.life.age < 3) return 'Too young to breed';
  if (inFoal(st, h)) return 'Already bred this year';
  if (st.now.step === 'auction') return 'Breeding opens in week 1';
  if (st.now.step !== 'ranch' || st.now.week > BREEDING_WEEKS) return `Breeding closes after week ${BREEDING_WEEKS}`;
  return null;
}
export function mate(st: Season, s: Stable, mare: GameHorse, stud: Stud) {
  mare.bred = st.now.year;
  mare.job = { name: 'rest', hard: false };
  st.matings.push({ mare: mare.id, stud: stud.id, stable: s.id });
  pay(st, s, `Stud fee, ${stud.name}`, -stud.fee);
  const owner = stableOf(st, stud.owner);
  if (owner && owner !== s) {
    pay(st, owner, `Stud fee from ${s.name}`, stud.fee);
    st.horses[stud.id]!.covers++;
  }
}

/** Every match gives a foal. It belongs to whoever owns the mare. */
export function foaling(st: Season) {
  for (const { mare: id, stud } of st.matings) {
    const mare = st.horses[id];
    const father = st.horses[stud]?.life.genes ?? st.sires.find((s) => s.id === stud)?.genes;
    if (!mare?.owner || !father) continue;
    const { genes, sex, seed } = breed(father, mare.life.genes, st.seed);
    st.seed = seed;
    const weak = PENALTY[kinship(st, id, stud)];
    genes.tough = [genes.tough[0] - weak, genes.tough[1] - weak];
    for (const parent of [mare, st.horses[stud]]) if (parent?.juiced) for (const k of ABILITIES) genes.abilities[k] = genes.abilities[k].map((n) => n - WEAKER) as [number, number];
    const word = st.sires.find((s) => s.id === stud)?.word;
    const name = newName(st, namesTaken(st), sex, 'plain', word);
    const ahead = headStart(stableOf(st, mare.owner)!.levels);
    const foal: GameHorse = {
      id: `h${st.nextId++}`, owner: mare.owner, place: 'field', sire: stud, dam: id, breeder: mare.owner, marks: Math.floor(roll(st) * 9973), ...blank(),
      life: { name, sex, genes, age: 1, trained: { speed: ahead, accel: ahead, stamina: ahead, agility: ahead, grit: ahead }, seasoning: 0, condition: 100 },
    };
    st.horses[foal.id] = foal;
    stableOf(st, mare.owner)!.saga.foals++;
    st.tree[foal.id] = { name, sex, sire: stud, dam: id, wins: 0 };
    st.news.push(`${stableOf(st, mare.owner)!.name} has a new foal by ${st.tree[stud]!.name}.`);
  }
  st.matings = [];
}
/** One line from the trainer. A hint at how good it might be, and never a promise. */
export function firstLook(h: GameHorse): string {
  const p = promise(h.life) + ((h.marks % 7) - 3) * 0.8; // even a good eye is sometimes wrong
  return p >= 82 ? 'People keep stopping at the fence to look.' : p >= 78 ? 'Moves well. I like this one.' : p >= 74 ? 'A nice, ordinary foal.' : p >= 70 ? 'Plenty of growing to do.' : 'All legs and no plan.';
}
/** Two-year-olds come in from the field when there is a stall for them. */
export function bringIn(st: Season, s: Stable) {
  for (const h of Object.values(st.horses)) if (h.owner === s.id && h.place === 'field' && h.life.age > 1 && freeStalls(st, s) > 0) h.place = 'racing';
}
