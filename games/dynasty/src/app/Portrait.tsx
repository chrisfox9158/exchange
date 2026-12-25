/// <reference types="vite/client" />
// A horse's picture on a phone: a stack of small see-through drawings of the TV's own 3D horse.
// scripts/portraits.mjs draws them.
import type { CSSProperties } from 'react';
import { START, stageOf, type Building, type Levels } from '../engine/buildings';
import { markings, type Hide } from '../tv/looks';

const PICTURES = import.meta.glob<string>('../pictures/*.png', { eager: true, query: '?url', import: 'default' });
const at = (name: string) => PICTURES[`../pictures/${name}.png`];

const LAYERS: Building[] = ['track', 'racing', 'breeding', 'vet', 'bunkhouse', 'scouting', 'office'];

/** `mini` is a horse on the map, `lap` is one on its track, and `gallop` is one at work under a rider in the stable's colours. */
export type Shot = 'head' | 'body' | 'mini' | 'lap' | 'gallop';
export function Portrait({ hide, shot = 'head', foal, rider, style }: { hide: Hide; shot?: Shot; foal?: boolean; rider?: string; style?: CSSProperties }) {
  const { blaze, socks } = markings(hide.marks);
  const layers = [`${shot}-${hide.coat}`, ...(blaze && (shot === 'head' || shot === 'body') ? [`${shot}-blaze`] : []), ...(shot === 'body' ? socks.map((l) => `body-${l}`) : []), ...(rider ? [`${shot === 'lap' ? 'lapper' : 'rider'}-${rider}`] : [])];
  return <span className={`portrait ${shot}${foal ? ' foal' : ''}`} style={style} aria-hidden="true">{layers.map((l) => <img key={l} src={at(l)} alt="" />)}</span>;
}
export type Place = 'red' | 'white' | 'track' | 'gate' | 'ring';
export const backdrop = (p: Place) => at(`bg-${p}`);
/** The parts of a picture that wear the stable's racing colours, to lay over it. */
export const livery = (p: 'map' | 'gate', color: string) => at(`livery-${p}-${color}`);
/** The buildings that stand on the map, from the back to the front. */
export const lots = (levels: Levels) => LAYERS.flatMap((b) => at(`lot-${b}-${stageOf(b, levels[b])}`) ?? []);
/** A building up close, as it looks at a level. */
export const closeUp = (b: Building, level: number) => at(`view-${b}-${stageOf(b, level)}`);
export const mapOf = (late: boolean) => at(late ? 'map-autumn' : 'map-spring');
/** Fetches the ranch while everyone is still gathering, so it never opens on bare ground. */
export const fetchRanch = () => { for (const src of [mapOf(false), ...lots(START), ...(['racing', 'breeding', 'track'] as const).map((b) => closeUp(b, 1))]) if (src) new Image().src = src; };
