// The founding perk: one piece of a stable's long and unremarkable history that still does it some good.
import type { Season, Stable } from './state';
import { newHorse } from './generator';
import { blank, namesTaken } from './state';

export const PERKS = ['mare', 'horseman', 'barn', 'track', 'eye', 'handshake'] as const;
export type Perk = (typeof PERKS)[number];
export const PERK: Record<Perk, { name: string; was: string; does: string }> = {
  mare: { name: 'The old mare', was: 'She came with the farm. Nobody remembers who her mother was.', does: 'A retired mare to breed from, with a champion in her family' },
  horseman: { name: 'The horseman', was: 'He has been in that barn longer than the roof.', does: 'Your first trainer is better than the others, and loyal to you' },
  barn: { name: 'The good barn', was: 'Your grandfather built one thing properly.', does: 'One more racing stall for good, and upkeep costs a fifth less' },
  track: { name: 'The back track', was: 'The old mile behind the trees still drains well.', does: 'Your training track starts at level 4' },
  eye: { name: 'The eye', was: 'You have a cousin who has never been wrong about a horse, and says so.', does: 'Three free scouting trips every year' },
  handshake: { name: 'The handshake', was: 'Your family always paid its riders on time.', does: 'Every jockey starts out warm to you, now and later' },
};
export const isPerk = (x: unknown): x is Perk => PERKS.includes(x as Perk);

/** What the good barn takes off the cost of keeping a horse. */
export const TIGHT = 0.8;
/** Free scouting trips from a cousin with an opinion. */
export const COUSIN = 3;
/** How jockeys feel about a stable that pays on time, before they have met it. */
export const TRUST = 60;
/** The old trainer's skill, where everyone else's is 75. */
export const HORSEMAN = 81;
/** The stables that jockeys trust by name. */
export const trusted = (st: Season) => st.stables.filter((s) => s.perk === 'handshake');

/** Sets up what a stable's history has left it. Call it once everyone has been hired. */
export function inherit(st: Season, s: Stable) {
  if (s.perk === 'track') s.levels.track = 4;
  if (s.perk === 'horseman') {
    const t = st.people.find((p) => p.boss === s.id && p.role === 'trainer');
    if (t) Object.assign(t, { skill: HORSEMAN, best: HORSEMAN, nature: 'loyal', years: 22, left: 8, loyal: { ...t.loyal, [s.id]: 85 } });
  }
  if (s.perk === 'handshake') for (const p of st.people) if (p.role === 'jockey') p.loyal[s.id] = Math.max(TRUST, p.loyal[s.id] ?? 0);
  if (s.perk === 'mare') {
    const { life, sire, dam, marks } = newHorse(st, st.sires, namesTaken(st), { age: 9, sex: 'filly', grade: 'good' });
    const n = st.nextId++, id = `h${n}`;
    st.horses[id] = { id, owner: s.id, place: 'breeding', life, sire, dam: `d${n}`, breeder: null, marks, ...blank() };
    // Her mother won everything there was to win, and nobody wrote it down.
    st.tree[`d${n}`] = { name: dam, sex: 'filly', sire: null, dam: null, wins: 17 };
    st.tree[id] = { name: life.name, sex: 'filly', sire, dam: `d${n}`, wins: 0 };
  }
}
