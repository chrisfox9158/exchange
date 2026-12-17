// Shared colors and small helpers for the screens.

import { COMPANIES, type Ticker } from '../engine/companies';

export const COLOR = Object.fromEntries(COMPANIES.map((c) => [c.ticker, c.color])) as Record<Ticker, string>;

/** Token colors for up to eight players: chosen to read against the board and away from company colors. */
export const TOKEN_COLORS = ['#F4F1E8', '#151515', '#C8CCD2', '#F2C14E', '#5FD3C6', '#FF7AA8', '#9FE870', '#8C9BFF'];
export const TOKEN_INK = ['#151515', '#F4F1E8', '#151515', '#151515', '#151515', '#151515', '#151515', '#151515'];

/**
 * Every amount in the engine is in thousands of dollars, so a $216 lot reads as $216k and
 * $1,500 of starting cash reads as $1.5m. The scale is display only; the rules never see it.
 */
export function money(n: number): string {
  const sign = n < 0 ? '−' : '';
  const k = Math.abs(n);
  const trim = (x: number, places: number) => x.toFixed(places).replace(/\.?0+$/, '');
  if (k < 1000) return `${sign}$${k < 10 && k % 1 ? trim(k, 1) : Math.round(k)}k`;
  if (k < 1_000_000) return `${sign}$${trim(k / 1000, k < 10_000 ? 2 : 1)}m`;
  return `${sign}$${trim(k / 1_000_000, 2)}b`;
}

/** A company as players should learn it: name, ticker and color together. */


export function companyName(t: Ticker) {
  return COMPANIES.find((c) => c.ticker === t)!.name;
}

/** Mixes a hex color toward another; t = 0 keeps it, t = 1 becomes the target. */
export function mix(hex: string, target: string, t: number): string {
  const a = parseInt(hex.slice(1), 16);
  const b = parseInt(target.slice(1), 16);
  const ch = (shift: number) => Math.round(((a >> shift) & 255) * (1 - t) + ((b >> shift) & 255) * t);
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0')}`;
}

/** Pale company tints for owned lots and live HQs on the board. */
export const TINT = Object.fromEntries(COMPANIES.map((c) => [c.ticker, mix(c.color, '#ffffff', 0.62)])) as Record<Ticker, string>;
/** Company colors lifted enough to read as text on the dark green table. */
export const ON_DARK = Object.fromEntries(COMPANIES.map((c) => [c.ticker, mix(c.color, '#ffffff', c.ticker === 'MRDN' ? 0.45 : 0.25)])) as Record<Ticker, string>;
/** Company colors deepened enough to read as text on the pale phone background. */
export const ON_LIGHT = Object.fromEntries(COMPANIES.map((c) => [c.ticker, mix(c.color, '#000000', c.ticker === 'STCR' || c.ticker === 'BKFL' ? 0.28 : 0.08)])) as Record<Ticker, string>;

/** Marks a company inside a sentence; screens render it as name plus colored ticker. */
export const co = (t: Ticker) => `⟦${t}⟧`;

/** Marks a lot or deck name inside a sentence; popups set it in bold. */
export const place = (name: string) => `⟪${name}⟫`;
