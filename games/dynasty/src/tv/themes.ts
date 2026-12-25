// How each host track looks. A theme is data plus two painters: `sky` draws the whole horizon, all
// the way round, and `extras` stands a few landmarks beyond the rail. Shapes and distances live in
// src/engine/circuit.ts.
import * as THREE from 'three';
import type { TrackId } from '../engine/circuit';
import { box, canvasTex, flat, rnd, type Pen, type TreeKind } from './kit';

export interface Theme {
  /** Sky colours from the top down to the horizon. */
  air: [number, string][];
  cloud: string;
  cloudy: number;
  /** Heaped summer clouds rather than long flat ones. */
  heaped?: boolean;
  haze: number;
  hazeFrom: number;
  hazeTo: number;
  sun: { color: number; power: number; /** Where a shadow falls, in metres for each metre of height. */ shadow: [x: number, z: number] };
  ambient: { sky: number; ground: number; power: number };
  dirt: [string, string[]];
  grass: [string, string[]];
  trees: { kinds: [TreeKind, [string, string, string]][]; height: [number, number]; near: number; infield: number };
  hedge: [string, string[]];
  stand: { wall: number; roof: number; trim: number; tiers: 1 | 2; pillars: 'thin' | 'columns' | 'steel'; awning?: [string, string]; spires?: 'cupola' | 'flags' | 'deco' };
  sky: (p: Horizon) => void;
  extras: (w: Lot) => void;
}

/** A pen for the horizon. Angles run 0 to 1 all the way round: 0.5 is what the homestretch camera sees. */
export interface Horizon {
  g: Pen;
  w: number;
  /** The horizon line. */
  y: number;
  rect: (at: number, up: number, wide: number, high: number, c: string) => void;
  ridge: (c: string, base: number, amp: number, seed: number, rough?: number) => void;
}

/** The ground plan, for standing things on. `far` is beyond the backstretch and `mid` is the infield. */
export interface Lot {
  scene: THREE.Scene;
  /** x of the middle of the homestretch, and half its length. */
  cx: number;
  half: number;
  far: number;
  mid: number;
  /** Outside edge of the homestretch, where the public is. */
  near: number;
}

const water = (w: Lot, x: number, z: number, wide: number, deep: number, c: string, glint: string, round = false) => {
  const map = canvasTex(128, 64, (g) => {
    g.fillStyle = c;
    g.fillRect(0, 0, 128, 64);
    for (let i = 0; i < 170; i++) {
      g.fillStyle = i % 3 ? glint : '#ffffff55';
      g.fillRect(rnd(i) * 128, rnd(i * 3) * 64, 5 + rnd(i * 5) * 16, 1);
    }
  }, [wide / 50, deep / 30]);
  const m = new THREE.Mesh(round ? new THREE.CircleGeometry(0.5, 40) : new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map }));
  m.scale.set(wide, deep, 1);
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, 0.02, z);
  w.scene.add(m);
};
const tube = (w: Lot, r: number, h: number, x: number, z: number, c: number, top = r, y = 0) => {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(top, r, h, 12), flat(c));
  m.position.set(x, y + h / 2, z);
  w.scene.add(m);
  return m;
};
/** A long shed with a pitched roof. */
const shed = (w: Lot, x: number, z: number, wide: number, high: number, deep: number, wall: number, roof: number) => {
  box(w.scene, wide, high, deep, x, high / 2, z, flat(wall));
  const s = new THREE.Shape([new THREE.Vector2(-deep * 0.58, 0), new THREE.Vector2(deep * 0.58, 0), new THREE.Vector2(0, deep * 0.36)]);
  const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: wide + 1, bevelEnabled: false }), flat(roof));
  m.rotation.y = Math.PI / 2;
  m.position.set(x - wide / 2 - 0.5, high, z);
  w.scene.add(m);
};
const board = (w: Lot, wide: number, high: number, x: number, z: number, draw: (g: Pen, w: number, h: number) => void, pw = 256, ph = 96) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(wide, high), new THREE.MeshBasicMaterial({ map: canvasTex(pw, ph, draw), alphaTest: 0.5, side: THREE.DoubleSide }));
  m.position.set(x, high / 2, z);
  w.scene.add(m);
};

export const THEMES: Record<TrackId, Theme> = {
  // Overcast prairie at the end of winter: grain elevators, a water tower, bare trees, stubble.
  grange: {
    air: [[0, '#7f8d9b'], [0.5, '#a9b3bb'], [0.76, '#d5d5cd'], [1, '#d5d5cd']],
    cloud: 'rgba(236,238,238,.34)', cloudy: 70, haze: 0xc4c5bd, hazeFrom: 112, hazeTo: 1426,
    sun: { color: 0xf0efe6, power: 1.9, shadow: [0.2, -0.3] }, ambient: { sky: 0xd4dce4, ground: 0x7a6c56, power: 2.0 },
    dirt: ['#7d6650', ['#6e5945', '#8a725a', '#665240', '#957c63']], grass: ['#8a8450', ['#7d7848', '#98905a', '#6f6d42', '#a59b63']],
    trees: { kinds: [['bare', ['#4a3f36', '#5b4e43', '#6d5f52']], ['bare', ['#3f3730', '#544840', '#6d5f52']]], height: [9, 15], near: 46, infield: 5 },
    hedge: ['#6b6238', ['#5c5530', '#7d7343', '#4f4a2b']],
    stand: { wall: 0xb9b3a4, roof: 0x7b2f2a, trim: 0xe8e4d8, tiers: 1, pillars: 'thin' },
    sky: ({ rect, ridge }) => {
      ridge('#a7a894', 5, 5, 3, 0.2);
      for (let i = 0; i < 60; i++) rect(rnd(i * 3), 0, 14 + rnd(i) * 40, 5 + rnd(i * 7) * 6, '#8d8d7c');
      for (const at of [0.06, 0.28, 0.44, 0.71, 0.9]) { rect(at, 0, 11, 44, '#a9a89f'); rect(at + 0.004, 0, 11, 44, '#b9b8ae'); rect(at + 0.002, 44, 9, 9, '#a09f96'); }
    },
    extras: (w) => {
      // The co-op: a row of concrete silos with a headhouse, right behind the backstretch.
      for (const [x, n, s] of [[w.cx - 38, 6, 1], [w.cx + w.half + 60, 4, 0.8]] as const) {
        for (let i = 0; i < n; i++) tube(w, 5 * s, 34 * s, x + i * 9.4 * s, w.far - 46, 0xd9d5c6);
        box(w.scene, 13 * s, 48 * s, 10 * s, x + n * 9.4 * s + 2, 24 * s, w.far - 46, flat(0xcdc8b8));
        box(w.scene, n * 9 * s, 5 * s, 6 * s, x + n * 4.2 * s, 36 * s, w.far - 46, flat(0xb8b3a4));
      }
      board(w, 54, 15, w.cx - 15, w.far - 40.8, (g) => { g.clearRect(0, 0, 360, 100); g.fillStyle = '#8c2f28'; g.font = '800 64px "Barlow Condensed", sans-serif'; g.fillText('GRANGE CO-OP', 8, 52); }, 360, 100);
      shed(w, w.cx - 110, w.far - 40, 34, 8, 16, 0x8c2f28, 0x4a4643);
      shed(w, w.cx - 175, w.far - 60, 26, 7, 14, 0x8c2f28, 0x5a5550);
      // Water tower
      const tx = w.cx + 34, tz = w.far - 70;
      for (const [dx, dz] of [[-4, -4], [4, -4], [-4, 4], [4, 4]] as const) tube(w, 0.45, 26, tx + dx, tz + dz, 0x9aa4a8);
      tube(w, 6.5, 9, tx, tz, 0xb7c6cb, 6.5, 25);
      tube(w, 6.8, 4, tx, tz, 0x8fa3aa, 0.4, 34);
      // Round hay bales in the infield
      for (let i = 0; i < 16; i++) { const b = tube(w, 1.3, 1.5, w.cx - w.half + rnd(i * 3) * w.half * 2, w.mid * (0.35 + rnd(i) * 1.1), 0xb39a55); b.rotation.x = Math.PI / 2; b.position.y = 1.2; }
    },
  },

  // The old South in May: white columns, live oaks, magnolias in flower, brick barns.
  magnolia: {
    air: [[0, '#4f87c6'], [0.45, '#8fbbe2'], [0.76, '#e4ead8'], [1, '#e4ead8']],
    cloud: 'rgba(255,255,255,.8)', cloudy: 26, heaped: true, haze: 0xd3dcc9, hazeFrom: 112, hazeTo: 1563,
    sun: { color: 0xffeccb, power: 3.0, shadow: [0.35, -0.42] }, ambient: { sky: 0xc9dcf0, ground: 0x7d6240, power: 1.55 },
    dirt: ['#94704a', ['#86633f', '#a27d55', '#7b5938', '#ab865d']], grass: ['#4b7f35', ['#42732f', '#568c3c', '#3c6a2b', '#629945']],
    trees: { kinds: [['oak', ['#1f3d1b', '#2f5a28', '#477a36']], ['blossom', ['#28461f', '#3a6530', '#f3dfe0']], ['oak', ['#27451f', '#36602a', '#4e7d38']]], height: [11, 18], near: 110, infield: 74 },
    hedge: ['#2f5427', ['#274821', '#c43d52', '#3b6530', '#d8566a']],
    stand: { wall: 0xf4f1e6, roof: 0x3d5a4c, trim: 0xffffff, tiers: 2, pillars: 'columns', spires: 'cupola' },
    sky: ({ ridge }) => { ridge('#9fb7a8', 14, 14, 2); ridge('#6f9172', 8, 12, 5); ridge('#517a4b', 3, 9, 9, 0.5); },
    extras: (w) => {
      for (let i = 0; i < 7; i++) if (i !== 3) shed(w, w.cx - w.half - 20 + i * 62, w.far - 34, 44, 6, 12, 0xa04b3a, 0x3f4f49);
      // A white mansion on the rise
      const x = w.cx + 6, z = w.far - 50;
      box(w.scene, 44, 15, 16, x, 7.5, z, flat(0xf3f0e4));
      for (let i = 0; i < 7; i++) tube(w, 0.8, 13, x - 18 + i * 6, z + 11, 0xffffff);
      box(w.scene, 46, 1.6, 20, x, 14.2, z + 3, flat(0xffffff));
      shed(w, x, z + 1, 45, 15, 19, 0xf3f0e4, 0x49544f);
      water(w, w.cx + 30, w.mid, 110, 34, '#5f8f9c', '#8fb9bd', true);
      // Beds of red and pink along the infield
      const bed = new THREE.MeshLambertMaterial({ map: canvasTex(64, 32, (g) => { g.fillStyle = '#2f5427'; g.fillRect(0, 0, 64, 32); for (let i = 0; i < 260; i++) { g.fillStyle = ['#c8283f', '#e0607a', '#f3e3df', '#a81f36'][i % 4]!; g.fillRect(rnd(i) * 64, rnd(i * 3) * 32, 2, 2); } }, [12, 1]) });
      for (let i = 0; i < 6; i++) box(w.scene, 34, 0.5, 4, w.cx - w.half + 30 + i * 62, 0.25, -19, bed);
    },
  },

  // Morning haze on a harbor: water past the backstretch, masts, a lighthouse, brick rowhouses, cranes.
  tidewater: {
    air: [[0, '#7fa3bd'], [0.45, '#b4c9d1'], [0.76, '#f0e2c8'], [1, '#f0e2c8']],
    cloud: 'rgba(255,250,240,.4)', cloudy: 46, haze: 0xe0d9c6, hazeFrom: 96, hazeTo: 1655,
    sun: { color: 0xffe9c4, power: 2.6, shadow: [0.6, -0.3] }, ambient: { sky: 0xd0dde2, ground: 0x80694e, power: 1.75 },
    dirt: ['#8a6a4c', ['#7b5d42', '#987758', '#70543b', '#a28162']], grass: ['#5b7f45', ['#50733d', '#678c4d', '#48693a', '#739857']],
    trees: { kinds: [['oak', ['#33512f', '#476b3d', '#65884f']], ['poplar', ['#2e4a30', '#41643c', '#5d8050']]], height: [8, 12], near: 26, infield: 40 },
    hedge: ['#3c5c36', ['#33502f', '#4a6e41', '#2b4529']],
    stand: { wall: 0x9d4b3a, roof: 0x4a5a63, trim: 0xf0e6d2, tiers: 2, pillars: 'thin', spires: 'flags' },
    sky: ({ g, w, y, rect, ridge }) => {
      ridge('#b9c2bd', 10, 9, 4);
      g.fillStyle = '#9fb6bb'; g.fillRect(0, y - 9, w, 60);
      for (let i = 0; i < 900; i++) { g.fillStyle = i % 2 ? '#c9d6d2' : '#86a1a9'; g.fillRect(rnd(i) * w, y - 9 + rnd(i * 3) * 24, 8 + rnd(i * 7) * 26, 1); }
      // Dockside cranes and a line of warehouses across the water
      for (let i = 0; i < 50; i++) { const at = (i / 50 + 0.62) % 1; if (at > 0.36 && at < 0.6) continue; rect(at, 9, 30 + rnd(i) * 40, 12 + rnd(i * 3) * 16, ['#a78375', '#b59a86', '#9c8f86'][i % 3]!); }
      for (const at of [0.4, 0.435, 0.58, 0.66, 0.34]) { rect(at, 9, 4, 52, '#8c8f90'); rect(at + 0.0035, 9, 4, 52, '#8c8f90'); rect(at - 0.004, 58, 62, 5, '#8c8f90'); rect(at + 0.001, 62, 5, 14, '#8c8f90'); }
    },
    extras: (w) => {
      water(w, w.cx, w.far - 190, 1700, 300, '#86a3ab', '#b6c8c8');
      box(w.scene, 1500, 1.2, 3, w.cx, 0.6, w.far - 40, flat(0x8f8778)); // seawall
      const sail = (x: number, z: number, h: number, c: number) => {
        tube(w, 0.16, h, x, z, 0x5b4a3a);
        const s = new THREE.Shape([new THREE.Vector2(0.4, h * 0.14), new THREE.Vector2(h * 0.42, h * 0.16), new THREE.Vector2(0.4, h * 0.96)]);
        const j = new THREE.Shape([new THREE.Vector2(-0.4, h * 0.14), new THREE.Vector2(-h * 0.28, h * 0.16), new THREE.Vector2(-0.4, h * 0.82)]);
        const m = new THREE.Mesh(new THREE.ShapeGeometry([s, j]), new THREE.MeshLambertMaterial({ color: c, side: THREE.DoubleSide }));
        m.position.set(x, 0, z);
        w.scene.add(m);
        box(w.scene, h * 0.62, 1.4, 2.4, x, 0.7, z, flat(0x33414b));
      };
      for (let i = 0; i < 13; i++) sail(w.cx - 260 + i * 44 + rnd(i) * 22, w.far - 66 - rnd(i * 3) * 80, 15 + rnd(i * 5) * 9, i % 5 === 2 ? 0xb8483c : 0xf4efe2);
      for (let i = 0; i < 26; i++) tube(w, 0.14, 11 + rnd(i) * 7, w.cx - 170 + i * 7.5, w.far - 48 - rnd(i * 7) * 6, 0x6b5a48);
      // Lighthouse on the point
      const lx = w.cx + 96, lz = w.far - 62;
      box(w.scene, 26, 3, 18, lx, 1.5, lz, flat(0x7f776a));
      for (let i = 0; i < 5; i++) tube(w, 4.4 - i * 0.42, 6, lx, lz, i % 2 ? 0xb5392f : 0xf4efe4, 4 - i * 0.42, 3 + i * 6);
      tube(w, 2.8, 0.7, lx, lz, 0x2c3338, 2.8, 33); tube(w, 1.6, 3, lx, lz, 0xfff0b0, 1.6, 33.7); tube(w, 2.1, 2, lx, lz, 0x2c3338, 0.1, 36.7);
      // Rowhouses along the near turn
      for (let i = 0; i < 15; i++) box(w.scene, 8.6, 11 + (i % 3) * 1.6, 10, w.cx - w.half - 180 + i * 8.8, 6, w.far - 34, flat([0x9d4b3a, 0xb8745a, 0xd8c8a8, 0x7f3f34, 0x86949a][i % 5]!));
    },
  },

  // Evening at the big-city track: a skyline with its lights coming on, elms, two lakes, a steel stand.
  empire: {
    air: [[0, '#41598c'], [0.42, '#9a86a0'], [0.64, '#eba873'], [0.77, '#ffd694'], [1, '#ffd694']],
    cloud: 'rgba(255,196,150,.42)', cloudy: 40, haze: 0xe0b58c, hazeFrom: 144, hazeTo: 2070,
    sun: { color: 0xffc27d, power: 3.0, shadow: [1.0, -0.35] }, ambient: { sky: 0xb7afd0, ground: 0x7a5538, power: 1.5 },
    dirt: ['#8c7058', ['#7d634c', '#9a7e65', '#725a45', '#a78a70']], grass: ['#4c7038', ['#436632', '#577d40', '#3b5a2d', '#64894a']],
    trees: { kinds: [['oak', ['#26371f', '#3d5228', '#6d7436']], ['poplar', ['#22331f', '#374b27', '#626b34']]], height: [13, 20], near: 90, infield: 34 },
    hedge: ['#31482a', ['#283d23', '#3f5a33', '#213420']],
    stand: { wall: 0xc2b6a4, roof: 0x2e4a44, trim: 0x3d5f57, tiers: 2, pillars: 'steel', spires: 'flags' },
    sky: ({ rect, ridge, w }) => {
      const layer = (n: number, seed: number, tall: number, c: string[], lit: number) => {
        for (let i = 0; i < n; i++) {
          const at = rnd(i * 3.3 + seed);
          const near = Math.max(Math.exp(-(((at - 0.53) * 8) ** 2)), 0.75 * Math.exp(-(((at - 0.36) * 14) ** 2)), 0.5 * Math.exp(-(((at - 0.02) * 9) ** 2)));
          const wide = 12 + rnd(i * 5 + seed) * 22, high = 8 + tall * (0.12 + near) * (0.35 + rnd(i * 7 + seed) * 0.75);
          rect(at, 0, wide, high, c[i % c.length]!);
          if (high > 60 && i % 3 === 0) { rect(at, high, wide * 0.6, 9, c[i % c.length]!); rect(at, high + 9, 2, 20, c[i % c.length]!); }
          for (let k = 0; k < lit * high * wide * 0.02; k++) rect(at + ((rnd(i * 31 + k) - 0.5) * (wide - 5)) / w, 4 + rnd(i * 17 + k * 3) * (high - 9), 2, 2, rnd(k + i) < 0.6 ? '#ffe2a0' : '#ffc46b');
        }
      };
      layer(170, 2, 105, ['#b98d86', '#ae8584', '#c2968a'], 0);
      layer(150, 71, 128, ['#7c6474', '#71596d', '#866b78'], 0.5);
      layer(120, 33, 60, ['#54465c', '#4b3f55', '#5d4d61'], 0.9);
      // One tall tower with setbacks, dead centre from the homestretch
      for (const [wide, up, high] of [[46, 0, 92], [34, 92, 44], [22, 136, 26], [10, 162, 16], [3, 178, 34]] as const) rect(0.515, up, wide, high, '#604e66');
      for (let k = 0; k < 130; k++) rect(0.515 + ((rnd(k) - 0.5) * 30) / w, 6 + rnd(k * 3) * 128, 2, 2, '#ffe2a0');
      ridge('#46523a', 1, 9, 8, 0.6);
    },
    extras: (w) => {
      water(w, w.cx - 110, w.mid * 0.75, 190, 54, '#a8876f', '#ffd9a0', true);
      water(w, w.cx + 110, w.mid * 0.75, 170, 50, '#a8876f', '#ffd9a0', true);
      for (let i = 0; i < 9; i++) shed(w, w.cx - w.half + i * 70, w.far - 40, 50, 5, 12, 0x5f7a5c, 0x3a4a44);
      // An elevated train line beyond the barns
      box(w.scene, 1400, 1.4, 7, w.cx, 11, w.far - 74, flat(0x4b5560));
      for (let i = 0; i < 60; i++) box(w.scene, 1, 11, 1, w.cx - 700 + i * 24, 5.5, w.far - 74, flat(0x4b5560));
      for (let i = 0; i < 6; i++) { box(w.scene, 18, 4, 4, w.cx - 40 + i * 19, 13.7, w.far - 74, flat(0xb9bcc0)); box(w.scene, 16, 1.3, 4.1, w.cx - 40 + i * 19, 14.2, w.far - 74, new THREE.MeshBasicMaterial({ color: 0xffe6a8 })); }
    },
  },

  // A mountain resort in high summer, run on grass: pines, a lake with a boathouse, striped awnings.
  pinelake: {
    air: [[0, '#2f74c4'], [0.45, '#6fa9e0'], [0.76, '#cfe6ee'], [1, '#cfe6ee']],
    cloud: 'rgba(255,255,255,.85)', cloudy: 18, heaped: true, haze: 0xb9d3d8, hazeFrom: 144, hazeTo: 1977,
    sun: { color: 0xfff6dc, power: 3.2, shadow: [0.25, -0.35] }, ambient: { sky: 0xcbe0f6, ground: 0x5d7340, power: 1.6 },
    dirt: ['#5c9a40', ['#528e39', '#67a648', '#4b8434', '#72b052']], grass: ['#3f7a34', ['#386e2e', '#48873c', '#326429', '#539445']],
    trees: { kinds: [['pine', ['#14301f', '#1f4a2c', '#36683c']], ['pine', ['#183723', '#265434', '#3f7446']], ['pine', ['#112a1c', '#1c4429', '#2f6038']]], height: [14, 25], near: 190, infield: 36 },
    hedge: ['#24502c', ['#1d4425', '#2f6236', '#183a1f']],
    stand: { wall: 0xe9e2cf, roof: 0x8f2f2c, trim: 0xf7f3e6, tiers: 1, pillars: 'thin', awning: ['#c33a34', '#f6f1e4'], spires: 'cupola' },
    sky: ({ ridge, g, w, y }) => {
      ridge('#9dbfd2', 66, 58, 2, 0.6);
      ridge('#6f9db0', 44, 46, 6, 0.7);
      ridge('#3f7466', 22, 34, 11, 0.8);
      g.fillStyle = '#24503a';
      for (let i = 0; i < 1500; i++) { const x = rnd(i) * w, h = 8 + rnd(i * 3) * 15; for (let k = 0; k < h; k += 3) g.fillRect(x - (k / h) * 4, y - 8 - h + k, 1 + (k / h) * 8, 3); }
      g.fillRect(0, y - 9, w, 30);
    },
    extras: (w) => {
      water(w, w.cx + 10, w.mid, 210, 66, '#3b7fa6', '#8fc6dc', true);
      const bx = w.cx + 46, bz = w.mid - 14;
      shed(w, bx, bz, 20, 5, 12, 0xf2ecdc, 0x8f2f2c);
      box(w.scene, 30, 0.7, 4, bx, 0.8, bz + 8, flat(0xa98c62));
      for (let i = 0; i < 6; i++) { box(w.scene, 5, 0.8, 1.5, w.cx - 44 + i * 13, 0.45, w.mid + 8 + rnd(i) * 12, flat([0xc33a34, 0xf6f1e4, 0x2f6d58][i % 3]!)); }
      // Lodge under the trees
      shed(w, w.cx - 70, w.far - 40, 62, 11, 18, 0x7a5638, 0x2f4a3c);
      for (let i = 0; i < 9; i++) box(w.scene, 2.6, 3, 0.4, w.cx - 96 + i * 6.4, 5.5, w.far - 30.8, new THREE.MeshBasicMaterial({ color: 0xffe9b0 }));
      for (let i = 0; i < 5; i++) shed(w, w.cx + 10 + i * 40, w.far - 30, 22, 4, 9, 0xe9e2cf, 0x8f2f2c);
    },
  },

  // Desert foothills at sundown: jagged mountains catching the last light, palms, a deco stand, floodlights.
  sierra: {
    air: [[0, '#2b2f63'], [0.36, '#74508a'], [0.58, '#df6f6c'], [0.72, '#ffb26b'], [0.79, '#ffd58c'], [1, '#ffd58c']],
    cloud: 'rgba(255,140,120,.5)', cloudy: 26, haze: 0xd98f78, hazeFrom: 144, hazeTo: 2070,
    sun: { color: 0xffb27a, power: 2.9, shadow: [1.3, -0.5] }, ambient: { sky: 0xb09bd0, ground: 0x8a5a45, power: 1.7 },
    dirt: ['#9d7658', ['#8f6a4d', '#ab8365', '#836045', '#b78f70']], grass: ['#5d7a3c', ['#537036', '#698845', '#496330', '#75944d']],
    trees: { kinds: [['palm', ['#22361f', '#35502a', '#5f7238']], ['palm', ['#1f321d', '#304a28', '#566b35']], ['cypress', ['#1c2c1c', '#2b4026', '#4a5a30']]], height: [13, 20], near: 80, infield: 20 },
    hedge: ['#3a5530', ['#d06a86', '#2f4727', '#4a683b', '#e39ab0']],
    stand: { wall: 0xe8b9a0, roof: 0x3f8f8c, trim: 0xf9e7cf, tiers: 2, pillars: 'steel', spires: 'deco' },
    sky: ({ g, w, y, ridge }) => {
      // Faceted peaks: each has a lit side and a shaded side
      const peaks = (n: number, seed: number, high: number, lit: string, shade: string) => {
        for (let i = 0; i < n; i++) {
          const x = ((i + rnd(i + seed) * 0.8) / n) * w, h = high * (0.55 + rnd(i * 3 + seed) * 0.6), half = h * (1.25 + rnd(i * 5 + seed) * 0.7);
          for (const o of [-w, 0, w]) for (const [side, c] of [[-1, shade], [1, lit]] as const) {
            g.fillStyle = c; g.beginPath(); g.moveTo(x + o, y - h);
            for (let k = 1; k <= 6; k++) g.lineTo(x + o + side * half * (k / 6), y - h * (1 - k / 6) * (0.86 + rnd(i * 11 + k + seed) * 0.28));
            g.lineTo(x + o + side * -half * 0.16, y); g.closePath(); g.fill();
          }
        }
      };
      peaks(17, 4, 122, '#b0668a', '#6d4a80');
      peaks(23, 9, 80, '#8d4b6e', '#523a66');
      ridge('#46314f', 6, 16, 13, 0.7);
    },
    extras: (w) => {
      const lamp = new THREE.MeshBasicMaterial({ color: 0xfff6d8 });
      for (let i = 0; i < 8; i++) for (const z of [w.far - 16, w.near + 7]) {
        const x = w.cx - w.half - 40 + i * 74;
        tube(w, 0.35, 25, x, z, 0x6f6470);
        box(w.scene, 7, 3.4, 0.5, x, 26, z, flat(0x4a424e));
        for (let k = 0; k < 8; k++) box(w.scene, 1.1, 1.1, 0.8, x - 2.6 + (k % 4) * 1.75, 25.2 + Math.floor(k / 4) * 1.6, z, lamp);
      }
      for (let i = 0; i < 6; i++) shed(w, w.cx - w.half + i * 60, w.far - 36, 40, 5, 11, 0xe8b9a0, 0x9a4f3c);
      water(w, w.cx + 20, w.mid, 120, 30, '#8f5a7a', '#ffb98a', true);
      const jet = new THREE.MeshBasicMaterial({ color: 0xffe3cf, transparent: true, opacity: 0.6 });
      for (let i = -2; i < 3; i++) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 1.2, 9 - Math.abs(i) * 2, 6), jet); m.position.set(w.cx + 20 + i * 12, 4, w.mid); w.scene.add(m); }
    },
  },
};

/** Paints a theme's full circle of sky and horizon onto a wide drum around the camera. */
export function makeSky(t: Theme & { veil: number }): THREE.Mesh {
  const map = canvasTex(4096, 512, (g, w, h) => {
    const y = Math.round(h * 0.776);
    const gr = g.createLinearGradient(0, 0, 0, h);
    for (const [p, c] of t.air) gr.addColorStop(p, c);
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
    g.fillStyle = t.cloud;
    const own = t.haze % 997; // so no two tracks share a sky
    for (let i = 0; i < t.cloudy; i++) {
      const x = rnd(i * 5 + own) * w, cy = 150 + rnd(i * 7 + own) * 190, l = 90 + rnd(i * 3 + own) * 260;
      for (const o of [0, -w]) {
        if (t.heaped) for (let k = 0; k < 34; k++) {
          const f = rnd(i * 9 + k * 2 + own), s = 7 + rnd(k + i * 3) * 17, up = rnd(k * 5 + i) * Math.sin(f * 3.14) * l * 0.2;
          g.fillStyle = up < 5 ? 'rgba(196,212,226,.75)' : t.cloud;
          g.fillRect(x + o + f * l * 0.8, cy - up - s, s * 1.9, s);
        }
        else for (let k = 0; k < 16; k++) { const f = rnd(i + k * 2 + own); g.fillRect(x + o + f * l, cy + rnd(i * 2 + k) * 14 - Math.sin(f * 3.14) * 10, 30 + rnd(k + i) * 80, 3 + rnd(k * 3) * 6); }
      }
    }
    t.sky({
      g, w, y,
      rect: (at, up, wide, high, c) => { g.fillStyle = c; g.fillRect(Math.round((((at % 1) + 1) % 1) * w - wide / 2), Math.round(y - up - high), Math.round(wide), Math.round(high) + 1); },
      ridge: (c, base, amp, seed, rough = 0.3) => {
        g.fillStyle = c;
        for (let x = 0; x < w; x += 3) {
          const a = (x / w) * Math.PI * 2;
          const up = base + amp * (0.5 + 0.3 * Math.sin(a * (5 + (seed % 4)) + seed) + 0.17 * Math.sin(a * (13 + (seed % 5)) + seed * 2)) + amp * rough * 0.16 * (Math.sin(a * 67 + seed) + Math.sin(a * 131 + seed * 3));
          g.fillRect(x, y - up, 3, up + 60);
        }
      },
    });
    // Rain and fog hide the far scenery, most of all along the horizon.
    if (t.veil) {
      const air = `#${t.haze.toString(16).padStart(6, '0')}`, hide = g.createLinearGradient(0, y - 260, 0, y);
      const clear = `${air}00`, thick = `${air}${Math.round(t.veil * 255).toString(16).padStart(2, '0')}`;
      hide.addColorStop(0, t.veil > 0.9 ? thick : clear);
      hide.addColorStop(0.75, thick);
      hide.addColorStop(1, thick);
      g.fillStyle = hide;
      g.fillRect(0, 0, w, h);
    }
  });
  const m = new THREE.Mesh(new THREE.CylinderGeometry(900, 900, 570, 48, 1, true), new THREE.MeshBasicMaterial({ map, side: THREE.BackSide, fog: false, depthWrite: false }));
  m.renderOrder = -1;
  m.position.y = 160;
  return m;
}
