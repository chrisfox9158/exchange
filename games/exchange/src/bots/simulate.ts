// Plays whole games bot against bot and reports how they went.
// Run from the repo root: npm run simulate:exchange -- [games] [players]

import { apply, createGame } from '../engine/game';
import { GameError, type GameState } from '../engine/state';
import { botAction } from './simpleBot';

export interface GameResult {
  rounds: number;
  finished: boolean;
  turns: number;
  ipos: number;
  takeovers: number;
  bankruptcies: number;
  winner: string | null;
}

export function playGame(seed: number, players: number, maxRounds = 300): GameResult {
  let s: GameState = createGame(
    Array.from({ length: players }, (_, i) => ({ id: `p${i + 1}`, name: `Bot ${i + 1}` })),
    seed,
  );
  let r = seed * 7919 + 1;
  const rand = () => ((r = (r * 1103515245 + 12345) % 2147483648) / 2147483648);
  const result: GameResult = { rounds: 0, finished: false, turns: 0, ipos: 0, takeovers: 0, bankruptcies: 0, winner: null };

  for (let step = 0; step < 200000 && s.round <= maxRounds; step++) {
    const action = botAction(s, rand);
    if (!action) break;
    let out;
    try {
      out = apply(s, action);
    } catch (e) {
      if (e instanceof GameError) {
        // A bot asked for something the rules refuse: fall back to ending the turn or closing the auction.
        const fallback = s.phase.kind === 'end-turn' ? { type: 'endTurn' as const, player: s.turnOrder[s.current]! } : null;
        if (!fallback) throw e;
        out = apply(s, fallback);
      } else throw e;
    }
    s = out.state;
    for (const ev of out.events) {
      if (ev.kind === 'ipo') result.ipos++;
      if (ev.kind === 'takeover') result.takeovers++;
      if (ev.kind === 'bankrupt') result.bankruptcies++;
      if (ev.kind === 'turn') result.turns++;
    }
  }
  result.rounds = s.round;
  if (s.phase.kind === 'game-over') {
    result.finished = true;
    result.winner = s.phase.winner;
  }
  return result;
}

const isMain = typeof process !== 'undefined' && process.argv[1]?.endsWith('simulate.ts');
if (isMain) {
  const games = Number(process.argv[2] ?? 50);
  const players = Number(process.argv[3] ?? 5);
  const results = Array.from({ length: games }, (_, i) => playGame(i + 1, players));
  const done = results.filter((g) => g.finished);
  const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
  const sorted = done.map((g) => g.rounds).sort((a, b) => a - b);
  console.log(`${games} games, ${players} players`);
  console.log(`finished: ${done.length}/${games}`);
  console.log(`rounds to finish: median ${sorted[Math.floor(sorted.length / 2)] ?? '-'}, mean ${avg(sorted).toFixed(1)}, min ${sorted[0] ?? '-'}, max ${sorted.at(-1) ?? '-'}`);
  console.log(`per game: ${avg(results.map((g) => g.ipos)).toFixed(1)} IPOs, ${avg(results.map((g) => g.takeovers)).toFixed(1)} takeovers, ${avg(results.map((g) => g.bankruptcies)).toFixed(1)} bankruptcies`);
}
