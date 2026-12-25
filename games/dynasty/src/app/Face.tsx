// People's faces. Each is a portrait of their 3D figure, drawn once and kept. Until the 3D library
// has loaded, or if a phone can't run it, a small flat drawing stands in.
import { useEffect, useState } from 'react';
import { born, SKINS, TINTS, type Avatar } from '../engine/avatar';
import { colors } from '../tv/looks';
import type { View } from '../tv/faces';

type Who = { id: string; name: string; role: 'jockey' | 'trainer' | 'owner'; look?: Avatar };
/** Loaded once, the first time anyone's face is needed. */
export const faces = () => import('../tv/faces');
const drawn = new Map<string, string>();

/** How somebody looks: as they chose, or as they were born. */
export const lookOf = (p: Who): Avatar => p.look ?? born(p.id + p.name, p.name.split(' ')[0]!, p.role);

export function Face({ p, color, view = 'head' }: { p: Who; color?: string | null; view?: View }) {
  const look = lookOf(p), key = [p.role, view, color ?? '', ...Object.values(look)].join(' ');
  const [, redraw] = useState(0);
  useEffect(() => {
    if (drawn.has(key)) return;
    let here = true;
    faces().then((f) => f.portrait({ look, role: p.role, wears: color ? colors(color) : null }, view)).then((src) => {
      drawn.set(key, src);
      if (here) redraw((n) => n + 1);
    }).catch(() => undefined);
    return () => { here = false; };
  }, [key]);
  const src = drawn.get(key);
  return src ? <img className={`face ${view}`} src={src} alt="" /> : <Flat look={look} role={p.role} color={color} view={view} />;
}

function Flat({ look, role, color, view }: { look: Avatar; role: Who['role']; color?: string | null; view: View }) {
  const skin = SKINS[look.skin], hair = TINTS[look.tint], c = color ? colors(color) : null, cap = role === 'jockey' || look.hat > 0;
  return (
    <svg className={`face ${view}`} viewBox="0 0 16 16" shapeRendering="crispEdges" aria-hidden="true">
      <path fill={role === 'jockey' ? '#c4d8c0' : role === 'trainer' ? '#dccfae' : '#c3d3df'} d="M0 0H16V16H0Z" />
      {look.hair > 4 && <path fill={hair} d="M3 5H13V12H3Z" />}
      <path fill={c?.main ?? '#5b6b72'} d="M3 13H13V16H3Z" />
      <path fill={skin} d="M4 4H12V12H10V13H6V12H4Z" />
      <path fill={cap ? (c?.main ?? '#6b5a44') : look.hair ? hair : skin} d="M4 2H12V5H4Z" />
      <path fill="#20160f" d="M5 7H7V8H5ZM9 7H11V8H9Z" />
    </svg>
  );
}
