// Small shared bits of both screens.
import type { Style, Temper } from '../engine/horse';
import { weatherName } from '../engine/weather';
import { distanceName } from '../engine/track';
import { CLOTHS, colors, type Colors } from '../tv/looks';
import type { SilkPattern } from '../tv/horse';
import type { Card, RaceHost } from './host';

export function Cloth({ gate }: { gate: number }) {
  const [bg, fg] = CLOTHS[gate]!;
  return <i className="cloth" style={{ background: bg, color: fg }}>{gate + 1}</i>;
}

const SHAPES: Record<SilkPattern, string> = { sash: 'M10 4H22L52 56H38Z', halves: 'M30 0H60V60H30Z', hoops: 'M0 12H60V22H0ZM0 32H60V42H0Z', sleeves: 'M0 0H15V60H0ZM45 0H60V60H45Z', stripes: 'M19 0H25V60H19ZM35 0H41V60H35ZM3 0H9V60H3ZM51 0H57V60H51Z', yoke: 'M0 0H60V19H45L30 25 15 19H0Z', quarters: 'M30 0H60V29H30ZM0 29H30V60H0Z', plain: '' };
const BODY = 'M14 8 L22 5 Q30 10 38 5 L46 8 L58 24 L49 32 L45 27 L45 54 L15 54 L15 27 L11 32 L2 24 Z';

export function Silks({ color }: { color: string | Colors }) {
  const c = typeof color === 'string' ? colors(color) : color;
  const id = `silk-${c.id}`;
  return (
    <svg className="silks" viewBox="0 0 60 60" aria-hidden="true">
      <clipPath id={id}><path d={BODY} /></clipPath>
      <g clipPath={`url(#${id})`}><path d={BODY} fill={c.main} /><path d={SHAPES[c.pattern]} fill={c.trim} /></g>
      <path d={BODY} fill="none" stroke="#7f93b3" strokeWidth="2" />
    </svg>
  );
}

/** A fixed marker over a player's horse: main colour inside, trim around it. */
export function Arrow({ color }: { color: string }) {
  const c = colors(color);
  return (
    <svg viewBox="0 0 44 40" aria-hidden="true">
      <path d="M3 4H41L22 37Z" fill={c.main} stroke="#05080f" strokeWidth="6" strokeLinejoin="round" />
      <path d="M3 4H41L22 37Z" fill={c.main} stroke={c.trim} strokeWidth="3.4" strokeLinejoin="round" />
    </svg>
  );
}

export const describe = (c: Pick<Card, 'distance' | 'turf' | 'turns'>) => `${distanceName(c.distance)}${c.turf ? ' on turf' : ''}, ${c.turns === 1 ? 'one turn' : `${c.turns === 2 ? 'two' : 'three'} turns`}`;
/** The same, with the weather when there is any to speak of. */
export const conditions = (c: Card) => `${describe(c)}${c.weather === 'clear' ? '' : `, ${weatherName(c.weather).toLowerCase()}`}`;

export const STYLE_TIPS: Record<Style, string> = {
  front: 'Breaks fast and wants the lead. Save something for the stretch.',
  stalker: 'Sits just behind the leaders and moves on the last turn.',
  midpack: 'Settles in the middle. Finds cover, then needs a path.',
  closer: 'Drops back early and finishes hardest. Watch for traffic.',
};

export const TEMPER_TIPS: Record<Temper, string> = {
  calm: 'Every whip does about the same.',
  fiery: 'The first whips do the most.',
  stubborn: 'The last whips do the most.',
  timid: 'Give it room. Traffic costs it.',
  bold: 'Traffic hardly bothers it.',
};

export const money = (n: number) => `${n < 0 ? '-' : ''}$${Math.abs(Math.round(n)).toLocaleString('en-US')}`;

export const ordinal = (n: number) => `${n}${['th', 'st', 'nd', 'rd'][n % 10 > 3 || (n > 10 && n < 14) ? 0 : n % 10]}`;

/** Money at a glance: $180k, $1.4m. */
export function short(n: number): string {
  const a = Math.abs(n), sign = n < 0 ? '-' : '';
  if (a >= 1_000_000) return `${sign}$${(a / 1_000_000).toFixed(a >= 10_000_000 ? 0 : 1)}m`;
  if (a >= 10_000) return `${sign}$${Math.round(a / 1000)}k`;
  if (a >= 1_000) return `${sign}$${(a / 1000).toFixed(1).replace('.0', '')}k`;
  return `${sign}$${a}`;
}

/** The TV's two side doors during a season: show the room code again, or leave. */
export const Ways = ({ host, plain }: { host: RaceHost; plain?: boolean }) => (
  <>
    <button className={plain ? 'plain' : ''} onClick={() => host.invite(true)}>Add a phone</button>
    <button className={plain ? 'plain' : ''} onClick={() => host.leaveSeason()}>Save and leave</button>
  </>
);
