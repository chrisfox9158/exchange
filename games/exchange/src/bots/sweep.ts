// Tries config variations bot against bot and reports how long games run.
// Run from the repo root: npx tsx games/exchange/src/bots/sweep.ts
import { DEFAULT_CONFIG, type Config } from '../engine/config';
import { apply, createGame } from '../engine/game';
import { GameError } from '../engine/state';
import { botAction } from './simpleBot';

export function play(seed: number, players: number, config: Config, maxRounds = 150) {
  let s = createGame(Array.from({ length: players }, (_, i) => ({ id: `p${i}`, name: `Bot ${i}` })), seed, config);
  let r = seed * 7919 + 1;
  const rand = () => ((r = (r * 1103515245 + 12345) % 2147483648) / 2147483648);
  for (let step = 0; step < 300000 && s.round <= maxRounds; step++) {
    const a = botAction(s, rand);
    if (!a) break;
    try {
      s = apply(s, a).state;
    } catch (e) {
      if (!(e instanceof GameError) || s.phase.kind !== 'end-turn') throw e;
      s = apply(s, { type: 'endTurn', player: s.turnOrder[s.current]! }).state;
    }
  }
  return { finished: s.phase.kind === 'game-over', rounds: s.round, out: Object.values(s.players).filter((p) => p.out).length };
}

export function measure(config: Config, games = 24, players = 5) {
  const res = Array.from({ length: games }, (_, i) => play(i + 1, players, config));
  const fin = res.filter((x) => x.finished).map((x) => x.rounds).sort((a, b) => a - b);
  const outs = res.reduce((a, x) => a + x.out, 0) / games;
  return { finished: fin.length, median: fin[Math.floor(fin.length / 2)] ?? null, firstOut: outs };
}

const isMain = process.argv[1]?.endsWith('sweep.ts');
if (isMain) {
  const variants: Array<[string, Partial<Config>]> = JSON.parse(process.argv[2] ?? '[["default",{}]]');
  for (const [name, patch] of variants) {
    const cfg = { ...DEFAULT_CONFIG, ...patch } as Config;
    const m = measure(cfg);
    console.log(name.padEnd(28), `finished ${m.finished}/24`, `median rounds ${m.median}`, `avg knocked out ${m.firstOut.toFixed(1)}`);
  }
}
