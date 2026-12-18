// Choosing how the game ends, before it starts. Times are rough, from five-bot games at about
// 25 seconds a turn; more players or longer talks stretch them.

import type { Config } from '../engine/config';
import { money } from './theme';

export type Ending = Config['ending'];

/** The closing bell: no game runs past this round; the richest player still in wins. */
export const CLOSING_BELL = 60;

export const DEFAULT_ENDING: Ending = { mode: 'target', target: 12000, maxRounds: CLOSING_BELL };

// Targets sit high because late-game inflation lifts earnings and share prices along with tolls.
const TARGETS = [
  { target: 8000, note: 'Quick, about 1¼ hours' },
  { target: 12000, note: 'Standard, about 1½ hours' },
  { target: 20000, note: 'Long, about 1¾ hours' },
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
        {TARGETS.map((t) => option({ mode: 'target', target: t.target, maxRounds: CLOSING_BELL }, `First to ${money(t.target)}`, t.note))}
      </div>
      <div className="ending-group">
        {option({ mode: 'showdown', target: 0, maxRounds: CLOSING_BELL }, 'Showdown', 'When two are left, the richer one wins. About 2 hours')}
        {option({ mode: 'last', target: 0, maxRounds: CLOSING_BELL }, 'Last one standing', 'Play until everyone else is bankrupt. About 2¼ hours')}
      </div>
      <p className="ending-note">Whatever you pick, the closing bell rings after round {CLOSING_BELL}: the richest player still in wins.</p>
    </fieldset>
  );
}
