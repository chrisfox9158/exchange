// Sentences from the narrator name companies as ⟦MRDN⟧ and places or decks as ⟪Teller Lane⟫.
// Rendered, a company is its ticker in the company's color; a place is set in bold.

import { Fragment } from 'react';
import type { Ticker } from '../engine/companies';
import { ON_DARK, ON_LIGHT, companyName } from './theme';

/** A company as its colored ticker. `full` spells it out as "Neon (NEON)", for the market view. */
export function Co({ t, on = 'dark', full = false }: { t: Ticker; on?: 'dark' | 'light'; full?: boolean }) {
  const color = on === 'dark' ? ON_DARK[t] : ON_LIGHT[t];
  const ticker = (
    <span className="co-ticker" style={{ color }}>
      {t}
    </span>
  );
  if (!full) return <span className="co">{ticker}</span>;
  return (
    <span className="co co-full">
      <span className="co-name">{companyName(t)}</span> ({ticker})
    </span>
  );
}

export function Rich({ text, on = 'dark' }: { text: string; on?: 'dark' | 'light' }) {
  const parts = text.split(/(⟦[A-Z]{4}⟧|⟪[^⟫]*⟫)/);
  // A ticker never ends a line on its own: the space after it doesn't break.
  for (let i = 1; i < parts.length; i++) if (parts[i - 1]!.startsWith('⟦') && parts[i]!.startsWith(' ')) parts[i] = '\u00a0' + parts[i]!.slice(1);
  return (
    <span className="rich">
      {parts.map((p, i) =>
        p.startsWith('⟦') ? <Co key={i} t={p.slice(1, -1) as Ticker} on={on} /> : p.startsWith('⟪') ? <b key={i} className="place">{p.slice(1, -1)}</b> : <Fragment key={i}>{p}</Fragment>,
      )}
    </span>
  );
}

/** For places that can only take plain text, such as an aria-label. */
export const plain = (text: string) => text.replace(/⟦([A-Z]{4})⟧/g, '$1').replace(/⟪([^⟫]*)⟫/g, '$1');
