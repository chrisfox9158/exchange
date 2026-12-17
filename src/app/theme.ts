// Shared colors and small helpers for the screens.

import { COMPANIES, type Ticker } from '../engine/companies';

export const COLOR = Object.fromEntries(COMPANIES.map((c) => [c.ticker, c.color])) as Record<Ticker, string>;

/** Token colors for up to eight players: chosen to read against the board and away from company colors. */
export const TOKEN_COLORS = ['#F4F1E8', '#151515', '#C8CCD2', '#F2C14E', '#5FD3C6', '#FF7AA8', '#9FE870', '#8C9BFF'];
export const TOKEN_INK = ['#151515', '#F4F1E8', '#151515', '#151515', '#151515', '#151515', '#151515', '#151515'];

export const money = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;

export function companyName(t: Ticker) {
  return COMPANIES.find((c) => c.ticker === t)!.name;
}
