// Choosing how the game ends, before it starts. Times are rough, from five-bot games at about
// 25 seconds a turn; more players or longer talks stretch them.

import type { Config } from '../engine/config';
import { money } from './theme';

export type Ending = Config['ending'];

export const DEFAULT_ENDING: Ending = { mode: 'target', target: 5000 };

const TARGETS = [
  { target: 4000, note: 'Quick, about 1¼ hours' },
  { target: 5000, note: 'Standard, about 1¾ hours' },
  { target: 6000, note: 'Long, 2 hours or more' },
];

/** One line saying how this game is won. */
export function endingLine(e: Ending | undefined): string {
  if (!e || e.mode === 'last') return 'Last one standing wins';
  if (e.mode === 'showdown') return 'Down to two, the richer one wins';
  return `First to ${money(e.target)} wins`;
}

export function EndingPicker({ value, onChange, tone = 'dark' }: { value: Ending; onChange: (e: Ending) => void; tone?: 'dark' | 'light' }) {
  const option = (e: Ending, title: string, note: string) => {
    const on = e.mode === value.mode && (e.mode !== 'target' || e.target === value.target);
    return (
      <button key={`${e.mode}-${e.target}`} className={on ? 'ending-option on' : 'ending-option'} aria-pressed={on} onClick={() => onChange(e)}>
        <b>{title}</b>
        <small>{note}</small>
      </button>
    );
  };
  return (
    <fieldset className={`ending ending-${tone}`}>
      <legend>How does this game end?</legend>
      <div className="ending-group">
        {TARGETS.map((t) => option({ mode: 'target', target: t.target }, `First to ${money(t.target)}`, t.note))}
      </div>
      <div className="ending-group">
        {option({ mode: 'showdown', target: 0 }, 'Showdown', 'When two are left, the richer one wins. About 1¾ hours')}
        {option({ mode: 'last', target: 0 }, 'Last one standing', 'Play until everyone else is bankrupt. 2 hours or more')}
      </div>
    </fieldset>
  );
}
