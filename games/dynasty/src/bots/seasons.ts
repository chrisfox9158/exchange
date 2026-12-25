// Plays whole ten-year games with computer stables and prints how they went.
//   npm run seasons:dynasty -- 12
import { newSeason, horsesOf, standings } from '../engine/season';
import { playStep } from './season';

const n = Number(process.argv[2] ?? 10), from = Number(process.argv[3] ?? 0);
for (let g = from; g < from + n; g++) {
  let st = newSeason(['a', 'b', 'c', 'd', 'e', 'f'].map((id) => ({ id, name: id.toUpperCase(), owner: id, color: 'green', cpu: true })), g * 991 + 5);
  const cash: string[] = [], people: string[] = [];
  let missed = 0, races = 0, owned = 0;
  while (!st.over) {
    if (st.now.step === 'race') {
      races++;
      const ran = new Set(st.field.main.map((id) => st.horses[id]!.owner));
      owned += st.field.main.concat(st.field.minor).filter((id) => st.horses[id]!.owner).length;
      missed += st.stables.filter((s) => !ran.has(s.id) && s.bye !== st.now.week).length;
      if (st.field.main.length !== 8 || st.field.minor.length !== 8) console.log('SHORT FIELD', st.now, st.field.main.length, st.field.minor.length);
    }
    if (st.now.step === 'ceremony' && st.now.year % 3 === 1) cash.push(`y${st.now.year} ${st.stables.map((s) => Math.round(s.cash / 1000)).sort((a, b) => b - a).join('/')}`);
    if (st.now.step === 'signed' && [2, 5, 9].includes(st.now.year)) people.push(`y${st.now.year} ${st.stables.map((s) => ['jockey', 'trainer'].map((r) => st.people.filter((p) => p.boss === s.id && p.role === r).map((p) => p.skill).join('+') || '-').join('/')).join(' ')} (paid ${Math.round(st.signed.reduce((n, x) => n + x.for, 0) / st.stables.length / 1000)}k)`);
    st = playStep(st);
  }
  const s = standings(st);
  console.log(`legend ${s.map((x) => x.legend).join(' ')} | cash k ${cash.join(' ')} | horses ${s.map((x) => horsesOf(st, x.id).length).join('')} | stable horses per week ${(owned / races).toFixed(1)}, no main runner ${(missed / races).toFixed(1)} of 6 | ${JSON.stringify(st).length} bytes\n   ${people.join('\n   ')}`);
}
