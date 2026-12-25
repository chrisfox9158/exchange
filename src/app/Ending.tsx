// Choosing how the game ends, before it starts. Times are rough, from five-bot games at about
// 25 seconds a turn; more players or longer talks stretch them.

import type { Config } from '../engine/config';
import { money } from './theme';

export type Ending = Config['ending'];

/** The closing bell: no game runs past this round; the richest player still in wins. */
export const CLOSING_BELL = 60;

export const DEFAULT_ENDING: Ending = { mode: 'target', target: 20000, maxRounds: CLOSING_BELL };

/** The cash goal's range and step, in $k. */
const GOAL_MIN = 6000;
const GOAL_MAX = 60000;
const GOAL_STEP = 2000;

/**
 * Roughly how many rounds a cash goal takes, from bot games: about 21 rounds for $8m, plus
 * 7½ more each time the goal doubles (late-game inflation lifts everyone's wealth fast).
 */
function roundsFor(target: number): number {
  return Math.min(CLOSING_BELL, Math.round(21 + 7.5 * Math.log2(target / 8000)));
}

/** One line saying how this game is won. */
export function endingLine(e: Ending | undefined): string {
  if (!e || e.mode === 'last') return 'Last one standing wins';
  if (e.mode === 'showdown') return 'Down to two, the richer one wins';
  return `First to ${money(e.target)} wins`;
}

export function EndingPicker({ value, onChange, tone = 'dark' }: { value: Ending; onChange: (e: Ending) => void; tone?: 'dark' | 'light' }) {
  const goal = value.mode === 'target' ? value.target : DEFAULT_ENDING.target;
  const setGoal = (t: number) => onChange({ mode: 'target', target: Math.min(GOAL_MAX, Math.max(GOAL_MIN, t)), maxRounds: CLOSING_BELL });
  const cash = value.mode === 'target';
  return (
    <fieldset className={`ending ending-${tone}`}>
      <legend>How does this game end?</legend>
      <div className="ending-group">
        <button className={cash ? 'ending-option on' : 'ending-option'} aria-pressed={cash} onClick={() => setGoal(goal)}>
          <b>Cash goal</b>
          <small>First to the goal wins.</small>
        </button>
        <button className={!cash ? 'ending-option on' : 'ending-option'} aria-pressed={!cash} onClick={() => onChange({ mode: 'last', target: 0, maxRounds: CLOSING_BELL })}>
          <b>Last one standing</b>
          <small>Play until everyone else is bankrupt. Usually 45–60 rounds.</small>
        </button>
      </div>
      {cash && (
        <div className="goal">
          <button className="goal-step" aria-label="Lower the goal" disabled={goal <= GOAL_MIN} onClick={() => setGoal(goal - GOAL_STEP)}>
            −
          </button>
          <div className="goal-value">
            <b>{money(goal)}</b>
            <small>About {roundsFor(goal)} rounds</small>
          </div>
          <button className="goal-step" aria-label="Raise the goal" disabled={goal >= GOAL_MAX} onClick={() => setGoal(goal + GOAL_STEP)}>
            +
          </button>
        </div>
      )}
      <p className="ending-note">Either way, the closing bell rings after round {CLOSING_BELL}: the richest player still in wins.</p>
    </fieldset>
  );
}
