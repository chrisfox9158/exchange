import type * as THREE from 'three';

export type Coat = 'bay' | 'darkbay' | 'chestnut' | 'black' | 'grey' | 'liver';
export type Leg = 'hr' | 'hl' | 'fr' | 'fl';
export type SilkPattern = 'plain' | 'sash' | 'halves' | 'hoops' | 'stripes' | 'sleeves' | 'yoke' | 'quarters';

export interface HorseLook {
  coat?: Coat;
  socks?: Leg[];
  blaze?: boolean;
  number?: number;
  cloth?: [string, string];
  silk?: [string, string, SilkPattern];
  cap?: string;
  rider?: boolean;
  /** Saddle, cloth and bridle without the racing jockey, so somebody else can sit on it. */
  saddled?: boolean;
  seed?: number;
  /** The piece it races in, drawn on its head. */
  gear?: 'blinkers' | 'roll' | 'plugs' | 'cups' | 'ring' | null;
}

export class Horse {
  constructor(look: HorseLook);
  group: THREE.Group;
  /** gallop 1 = flat out, 0 = standing. Phase 0 to 1 is one stride. */
  pose(p: { phase?: number; gallop?: number; t?: number; drive?: number; look?: number; graze?: number; crack?: number; hold?: number; launch?: number }): void;
  /** Tip into a turn; keep the shadow falling (sx, sz) metres per metre of height whatever the heading. */
  lean(angle: number, heading: number, sx?: number, sz?: number): void;
  /** How much mud is stuck to it, 0 to 1, and the colour of today's mud. */
  dirty(k: number, color?: THREE.Color): void;
  /** How dark the shadow falls: 1 in full sun, near 0 under heavy cloud. */
  shade(strength: number): void;
}

/** When each hoof lands, as a share of the stride. */
export const BEAT: Record<Leg, number>;
