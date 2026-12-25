// Reports how big tolls get across a game and when the first player goes out.
// Run from the repo root: npx tsx games/exchange/src/bots/tollReport.ts '{"tollRate":0.2}'  (any config overrides as JSON)
import { DEFAULT_CONFIG, type Config } from '../engine/config';
import { apply, createGame } from '../engine/game';
import { botAction } from './simpleBot';
const cfg = { ...DEFAULT_CONFIG, ...JSON.parse(process.argv[2]!) } as Config;
const byPhase: Record<string, number[]> = { 'rounds 1-10': [], 'rounds 11-20': [], 'rounds 21+': [] };
const outs: number[] = [];
for (let seed = 1; seed <= 12; seed++) {
  let s = createGame(Array.from({ length: 5 }, (_, i) => ({ id: `p${i}`, name: `B${i}` })), seed, cfg);
  let r = seed * 7919 + 1;
  const rand = () => ((r = (r * 1103515245 + 12345) % 2147483648) / 2147483648);
  let first = 0;
  for (let i = 0; i < 300000 && s.round <= 150 && s.phase.kind !== 'game-over'; i++) {
    const a = botAction(s, rand)!;
    let out; try { out = apply(s, a); } catch { out = apply(s, { type: 'endTurn', player: s.turnOrder[s.current]! }); }
    for (const e of out.events) {
      if (e.kind === 'toll' || e.kind === 'company-toll') byPhase[s.round <= 10 ? 'rounds 1-10' : s.round <= 20 ? 'rounds 11-20' : 'rounds 21+']!.push(e.amount);
      if (e.kind === 'bankrupt' && !first) first = s.round;
    }
    s = out.state;
  }
  outs.push(first);
}
const med = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
for (const [k, v] of Object.entries(byPhase)) console.log(k.padEnd(14), 'median toll $' + med(v), ' 90th pct $' + [...v].sort((a, b) => a - b)[Math.floor(v.length * 0.9)], ` (${v.length} tolls)`);
console.log('first knockout, median round', med(outs));
