// A friendly overview, shown in the lobby on the TV and on every phone while players wait.
// Deliberately light: every rule is explained on screen the moment it first matters, so this
// only says what the game is about and never front-loads the late-game rules.

import type { Ending } from './Ending';
import { endingLine } from './Ending';

export function HowToPlay({ ending, tone = 'dark', collapsible = false }: { ending?: Ending; tone?: 'dark' | 'light'; collapsible?: boolean }) {
  const body = (
    <div className="how-body">
      <p className="how-goal">
        <b>{ending ? endingLine(ending) : 'Build an empire and end up the richest'}.</b>
      </p>
      <ul>
        <li>Roll the dice, move around the board, and buy the land you land on.</li>
        <li>When other players land on your land, they pay you.</li>
        <li>Land grows into companies. Buy shares on the Exchange in the middle to get a cut of their profits.</li>
        <li>Make deals with the other players, and build up your streets as the game goes on.</li>
      </ul>
      <p className="how-note">That's all you need to start. The screen explains everything else as it happens.</p>
    </div>
  );
  if (collapsible)
    return (
      <details className={`how how-${tone}`}>
        <summary>How to play</summary>
        {body}
      </details>
    );
  return (
    <section className={`how how-${tone}`} aria-label="How to play">
      <h2>How to play</h2>
      {body}
    </section>
  );
}
