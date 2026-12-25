/// <reference types="vite/client" />
// A horse's picture on a phone: a stack of small see-through drawings of the TV's own 3D horse.
// scripts/portraits.mjs draws them.
import { markings, type Hide } from '../tv/looks';

const PICTURES = import.meta.glob<string>('../pictures/*.png', { eager: true, query: '?url', import: 'default' });
const at = (name: string) => PICTURES[`../pictures/${name}.png`];

export function Portrait({ hide, shot = 'head', foal }: { hide: Hide; shot?: 'head' | 'body'; foal?: boolean }) {
  const { blaze, socks } = markings(hide.marks);
  const layers = [hide.coat, ...(blaze ? ['blaze'] : []), ...(shot === 'body' ? socks : [])];
  return <span className={`portrait ${shot}${foal ? ' foal' : ''}`} aria-hidden="true">{layers.map((l) => <img key={l} src={at(`${shot}-${l}`)} alt="" />)}</span>;
}
export const PASTURE = at('pasture');
