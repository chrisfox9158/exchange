// Movement: the dice decide how far, the player decides which way at every intersection.
// A token never steps straight back onto the square it just left.

import { getSquare, type Board } from './board';

export interface MoveOption {
  /** Where the token ends up. */
  to: string;
  /** Every square stepped on, in order, ending with `to`. */
  path: string[];
  /** The square the token arrived from; it can't step back onto it next turn. */
  cameFrom: string;
}

/**
 * Every square a token can end on, given where it is, where it came from
 * (null at the start of the game, when any direction is open) and the roll.
 */
export function moveOptions(board: Board, start: string, cameFrom: string | null, steps: number): MoveOption[] {
  if (!Number.isInteger(steps) || steps < 1) throw new Error(`Invalid roll ${steps}`);
  getSquare(board, start);

  const results: MoveOption[] = [];
  const walk = (at: string, prev: string | null, path: string[]) => {
    if (path.length === steps) {
      results.push({ to: at, path, cameFrom: prev! });
      return;
    }
    for (const next of getSquare(board, at).neighbors) {
      if (next === prev) continue;
      walk(next, at, [...path, next]);
    }
  };
  walk(start, cameFrom, []);
  return results;
}
