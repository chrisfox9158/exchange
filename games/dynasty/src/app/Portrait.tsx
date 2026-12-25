/// <reference types="vite/client" />
// A horse's picture on a phone: a stack of small see-through drawings of the TV's own 3D horse.
// scripts/portraits.mjs draws them.
import { useEffect, useState, type CSSProperties } from 'react';
import { START, stageOf, type Building, type Levels } from '../engine/buildings';
import { colors, markings, type Hide } from '../tv/looks';

const PICTURES = import.meta.glob<string>('../pictures/*.png', { eager: true, query: '?url', import: 'default' });
const at = (name: string) => PICTURES[`../pictures/${name}.png`];

const LAYERS: Building[] = ['track', 'racing', 'breeding', 'vet', 'bunkhouse', 'scouting', 'office'];

/** `mini` is a horse on the map, `lap` is one on its track, and `gallop` is one at work under a rider in the stable's colours. */
export type Shot = 'head' | 'body' | 'mini' | 'lap' | 'gallop';
export function Portrait({ hide, shot = 'head', foal, rider, wears, style }: { hide: Hide; shot?: Shot; foal?: boolean; rider?: string; /** The stable's colors, to show its tack in. */ wears?: string; style?: CSSProperties }) {
  const { blaze, socks } = markings(hide.marks);
  const layers = [`${shot}-${hide.coat}`, ...(blaze && (shot === 'head' || shot === 'body') ? [`${shot}-blaze`] : []), ...(shot === 'body' ? socks.map((l) => `body-${l}`) : [])];
  return <span className={`portrait ${shot}${foal ? ' foal' : ''}`} style={style} aria-hidden="true">{layers.map((l) => <img key={l} src={at(l)} alt="" />)}{rider && <Tinted name={`${shot === 'lap' ? 'lapper' : 'rider'}-${colors(rider).pattern}`} color={rider} />}{wears && hide.gear && shot === 'body' && <Tinted name={`gear-${hide.gear}`} color={wears} />}</span>;
}
export type Place = 'red' | 'white' | 'track' | 'gate' | 'ring';
export const backdrop = (p: Place) => at(`bg-${p}`);

/** Pictures that wear a stable's colors are stored with pure red where the main color goes and pure green for the second,
 *  and dyed here, so any pair of colors works. */
const dyed = new Map<string, Promise<string>>(), ready = new Map<string, string>();
function dye(name: string, color: string): Promise<string> {
  const { main, trim } = colors(color), key = `${name} ${main} ${trim}`;
  let made = dyed.get(key);
  if (!made) dyed.set(key, (made = (async () => {
    const img = new Image();
    img.src = at(name)!;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const g = c.getContext('2d')!;
    g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height), p = d.data, rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255), a = rgb(main), b = rgb(trim);
    for (let i = 0; i < p.length; i += 4) {
      const m = p[i]!, t = p[i + 1]!;
      if (p[i + 3] && p[i + 2]! < 0.4 * Math.max(m, t) && Math.min(m, t) < 0.75 * Math.max(m, t)) for (let k = 0; k < 3; k++) p[i + k] = Math.min(255, m * a[k]! + t * b[k]!);
    }
    g.putImageData(d, 0, 0);
    ready.set(key, c.toDataURL());
    return ready.get(key)!;
  })()));
  return made;
}
export function useTint(name: string | null, color?: string): string | undefined {
  const c = color ? colors(color) : null, key = name && c ? `${name} ${c.main} ${c.trim}` : '';
  const [, redraw] = useState(0);
  useEffect(() => {
    let here = true;
    if (key && !ready.has(key)) dye(name!, color!).then(() => here && redraw((n) => n + 1)).catch(() => undefined);
    return () => { here = false; };
  }, [key]);
  return ready.get(key);
}
export function Tinted({ name, color }: { name: string; color: string }) {
  const src = useTint(name, color);
  return src ? <img src={src} alt="" /> : null;
}
/** The buildings that stand on the map, from the back to the front. */
export const lots = (levels: Levels) => LAYERS.flatMap((b) => at(`lot-${b}-${stageOf(b, levels[b])}`) ?? []);
/** A building up close, as it looks at a level. */
export const closeUp = (b: Building, level: number) => at(`view-${b}-${stageOf(b, level)}`);
export const mapOf = (late: boolean) => at(late ? 'map-autumn' : 'map-spring');
/** Fetches the ranch while everyone is still gathering, so it never opens on bare ground. */
export const fetchRanch = () => { for (const src of [mapOf(false), ...lots(START), ...(['racing', 'breeding', 'track'] as const).map((b) => closeUp(b, 1))]) if (src) new Image().src = src; };
