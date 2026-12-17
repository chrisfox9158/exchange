// Sentences from the narrator can name companies as ⟦MRDN⟧. Rendered, that becomes the name in
// plain text with the ticker beside it in the company's color, so name, ticker and color stick together.

import { Fragment } from 'react';
import type { Ticker } from '../engine/companies';
import { ON_DARK, ON_LIGHT, companyName } from './theme';

export function Co({ t, on = 'dark', tickerOnly = false }: { t: Ticker; on?: 'dark' | 'light'; tickerOnly?: boolean }) {
  const color = on === 'dark' ? ON_DARK[t] : ON_LIGHT[t];
  return (
    <span className="co">
      {!tickerOnly && <span className="co-name">{companyName(t)}</span>}
      <span className="co-ticker" style={{ color }}>
        {t}
      </span>
    </span>
  );
}

export function Rich({ text, on = 'dark' }: { text: string; on?: 'dark' | 'light' }) {
  const parts = text.split(/⟦([A-Z]{4})⟧/);
  return (
    <>
      {parts.map((p, i) => (i % 2 === 1 ? <Co key={i} t={p as Ticker} on={on} /> : <Fragment key={i}>{p}</Fragment>))}
    </>
  );
}

/** For places that can only take plain text, such as an aria-label. */
export const plain = (text: string) => text.replace(/⟦([A-Z]{4})⟧/g, (_, t: Ticker) => `${companyName(t)} (${t})`);
