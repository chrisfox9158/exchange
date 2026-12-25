// Choosing how the game ends, before it starts: a cash goal (adjustable) or last one standing.
// No length estimates: they vary too much from table to table to be worth showing.

import type { Config } from '../engine/config';
import { money } from './theme';
import type { Reading } from './host';

export type Ending = Config['ending'];

/** The closing bell: no game runs past this round; the richest player still in wins. */
export const CLOSING_BELL = 60;

export const DEFAULT_ENDING: Ending = { mode: 'target', target: 20000, maxRounds: CLOSING_BELL };

/** The cash goal's range and step, in $k. */
const GOAL_MIN = 6000;
const GOAL_MAX = 60000;
const GOAL_STEP = 2000;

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
          <small>Play until everyone else is bankrupt.</small>
        </button>
      </div>
      {cash && (
        <div className="goal">
          <button className="goal-step" aria-label="Lower the goal" disabled={goal <= GOAL_MIN} onClick={() => setGoal(goal - GOAL_STEP)}>
            −
          </button>
          <div className="goal-value">
            <b>{money(goal)}</b>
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

/** The table's reading pace: relaxed gives every pop-up and pause more time on the TV and phones. */
export function ReadingPicker({ value, onChange }: { value: Reading; onChange: (r: Reading) => void }) {
  const option = (r: Reading, title: string, note: string) => (
    <button className={value === r ? 'ending-option on' : 'ending-option'} aria-pressed={value === r} onClick={() => onChange(r)}>
      <b>{title}</b>
      <small>{note}</small>
    </button>
  );
  return (
    <fieldset className="ending">
      <legend>Reading pace</legend>
      <div className="ending-group">
        {option('normal', 'Normal', 'The usual pauses.')}
        {option('relaxed', 'Relaxed', 'Longer pauses to read pop-ups, cards and votes.')}
      </div>
    </fieldset>
  );
}
