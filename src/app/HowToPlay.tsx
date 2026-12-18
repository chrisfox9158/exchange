// The need-to-knows, shown in the lobby on the TV and on every phone while players wait.
// Short on purpose: the game explains each rule again on screen the moment it first matters.

import type { Ending } from './Ending';
import { CLOSING_BELL, endingLine } from './Ending';

export function HowToPlay({ ending, tone = 'dark', collapsible = false }: { ending?: Ending; tone?: 'dark' | 'light'; collapsible?: boolean }) {
  const body = (
    <div className="how-body">
      <p className="how-goal">
        <b>{ending ? endingLine(ending) : 'Get rich, or be the last one standing'}.</b> Whatever happens, the closing bell rings after round {CLOSING_BELL}: then the richest player still in wins.
      </p>
      <h3>Your turn</h3>
      <ul>
        <li>Roll two dice and move. At a crossing, pick which way to go. Doubles roll again.</li>
        <li>Land on an open lot to buy it. Pass on it and it goes to auction.</li>
        <li>Land on someone's lot and you pay them a toll.</li>
      </ul>
      <h3>Companies</h3>
      <ul>
        <li>When enough lots around an HQ are owned, that company goes public. Owners can trade their land for founder shares, and the rest of the shares are auctioned.</li>
        <li>Shareholders split every toll paid on the company's land, plus earnings every 3 rounds. The biggest holder is CEO.</li>
        <li>Hold 20% of a company and you ride its land free.</li>
        <li>Buy and sell shares, bet against companies you don't own, and make deals on the Exchange in the middle of the board.</li>
      </ul>
      <h3>Building</h3>
      <ul>
        <li>Each street of three lots has a price tag, from $ to $$$$. Treasury Row is the prize.</li>
        <li>Once a company owns a whole street, its CEO can build offices, then a Tower, while standing on the company's HQ or land. Buildings multiply the toll, up to 40 times.</li>
        <li>The CEO pays for each building and gets new shares for it.</li>
      </ul>
      <h3>The late game</h3>
      <ul>
        <li>From round 10, tolls and earnings creep up every round, and the Exchange's free money dries up by round 18.</li>
        <li>When only three players are left, 20% holders lose their free ride and pay half.</li>
        <li>Can't pay? You go to Holding and the bank sells your shares, then your land. Run out and you're out.</li>
      </ul>
      <p className="how-note">You don't need to remember any of this: the screen explains each rule when it first comes up.</p>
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
