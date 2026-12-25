// People: owners, trainers and jockeys, built from an Avatar out of low rings and small painted textures.
// A figure stands on the ground facing +z, with +y up. Units are metres.
import * as THREE from 'three';
import { SKINS, TINTS, type Avatar } from '../engine/avatar';
import type { SilkPattern } from './horse';
import { canvasTex, rnd, type Pen } from './kit';
import type { Colors } from './looks';

export type Role = 'owner' | 'trainer' | 'jockey';
export interface Figure {
  look: Avatar;
  role: Role;
  /** The stable's colors. Somebody without a stable wears plain gray. */
  wears: Colors | null;
}
export type Stance = 'stand' | 'hips' | 'wave' | 'clap' | 'cheer' | 'ride' | 'lead' | 'fold';

const PLAIN: Colors = { id: 'none', main: '#6b7480', trim: '#cfd3d6', pattern: 'plain' };
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const shade = (hex: string, by: number) => { const c = new THREE.Color(hex); return `#${(by < 0 ? c.lerp(new THREE.Color('#000000'), -by) : c.lerp(new THREE.Color('#ffffff'), by)).getHexString()}`; };

// --- Shapes ---

interface Ring { y: number; w: number; d: number; x?: number; z?: number }
/** Joins rings into a closed skin. The picture wraps once round, with its middle at the front, and runs top to bottom. */
function loft(rings: Ring[], sides = 10, square = 0.85): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], top = rings[0]!.y, low = rings[rings.length - 1]!.y;
  for (const r of rings) for (let s = 0; s <= sides; s++) {
    const a = (s / sides - 0.5) * Math.PI * 2, sn = Math.sin(a), cs = Math.cos(a);
    pos.push((r.x ?? 0) + Math.sign(sn) * Math.abs(sn) ** square * r.w, r.y, (r.z ?? 0) + Math.sign(cs) * Math.abs(cs) ** square * r.d);
    uv.push(s / sides, (r.y - low) / (top - low || 1));
  }
  const n = sides + 1;
  for (let i = 0; i < rings.length - 1; i++) for (let s = 0; s < sides; s++) { const a = i * n + s; idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); }
  for (const [at, flip] of [[0, false], [rings.length - 1, true]] as const) {
    const r = rings[at]!, mid = pos.length / 3;
    pos.push(r.x ?? 0, r.y, r.z ?? 0);
    uv.push(0.02, at ? 0 : 1);
    for (let s = 0; s < sides; s++) idx.push(mid, at * n + s + (flip ? 1 : 0), at * n + s + (flip ? 0 : 1));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
const cloth = (map: THREE.Texture) => new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide });
const plain = (color: string) => new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide });
const put = (to: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => { const mesh = new THREE.Mesh(g, m); mesh.position.set(x, y, z); to.add(mesh); return mesh; };

// --- Head ---

const HEAD: Ring[] = [
  { y: 0.262, w: 0.03, d: 0.04, z: -0.012 }, { y: 0.25, w: 0.058, d: 0.072, z: -0.01 }, { y: 0.215, w: 0.08, d: 0.097, z: -0.004 }, { y: 0.165, w: 0.086, d: 0.103 }, { y: 0.115, w: 0.083, d: 0.1, z: 0.002 },
  { y: 0.07, w: 0.075, d: 0.088, z: 0.008 }, { y: 0.03, w: 0.058, d: 0.066, z: 0.02 }, { y: 0.008, w: 0.034, d: 0.036, z: 0.034 },
];
/** The head's half width and depth at any height, so hair and hats can sit on it. */
function skull(y: number): Ring {
  let i = 0;
  while (i < HEAD.length - 2 && HEAD[i + 1]!.y > y) i++;
  const a = HEAD[i]!, b = HEAD[i + 1]!, t = clamp((a.y - y) / (a.y - b.y), 0, 1), m = (p: number, q: number) => p + (q - p) * t;
  return { y, w: m(a.w, b.w), d: m(a.d, b.d), z: m(a.z ?? 0, b.z ?? 0) };
}
const EYES = ['#3a2a1c', '#3f5a6b', '#4c5a34', '#2a1c14'];
/** The face, painted flat: 128 across the whole head, so the face itself is the middle third. */
function face(a: Avatar): THREE.CanvasTexture {
  const skin = SKINS[a.skin]!, dark = shade(skin, -0.28), hair = TINTS[a.tint]!, brow = a.tint > 5 ? shade(hair, -0.3) : shade(hair, a.skin > 3 ? -0.3 : 0);
  return canvasTex(128, 96, (g) => {
    const px = (x: number, y: number, w: number, h: number, c: string) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    const both = (x: number, y: number, w: number, h: number, c: string) => { px(64 + x, y, w, h, c); px(64 - x - w, y, w, h, c); };
    px(0, 0, 128, 96, skin);
    for (let i = 0; i < 240; i++) px(Math.floor(rnd(i) * 128), Math.floor(rnd(i * 3) * 96), 2, 1, `rgba(${rnd(i * 5) > 0.5 ? '255,235,215' : '60,20,0'},.05)`);
    both(18, 40, 8, 40, 'rgba(60,20,0,.10)'); // the sides of the face turn from the light
    both(8, 56, 9, 6, 'rgba(210,70,50,.16)'); // cheeks
    // Eyes sit in a soft socket, under brows that show from across the room.
    both(5, 40, 12, 8, 'rgba(50,20,5,.20)');
    both(6, 43, 9, 5, '#f4efe6');
    both(8, 43, 5, 5, EYES[(a.skin + a.tint) % (a.skin > 3 ? 1 : 4)]!);
    both(9, 44, 2, 2, '#0c0806');
    both(6, 42, 10, 1, '#1a100a');
    both(5, 36, 12, a.extra === 7 ? 2 : 3, brow);
    px(61, 58, 6, 2, 'rgba(60,20,0,.3)');
    const lips = a.extra === 7 ? '#b3182c' : shade(skin, -0.38);
    px(56, 67, 16, a.extra === 7 ? 4 : 2, lips);
    both(7, 66, 3, 2, lips); // the corners turn up a little
    px(58, 69, 12, 1, 'rgba(40,5,5,.35)');
    px(58, 71, 12, 1, 'rgba(60,20,0,.18)');
    px(56, 64, 16, 2, a.extra === 4 || a.extra === 6 ? hair : 'rgba(60,20,0,.10)');
    if (a.extra === 4) { px(53, 63, 22, 4, hair); both(8, 65, 4, 4, hair); }
    if (a.extra === 5) { px(56, 73, 16, 14, hair); both(7, 66, 3, 10, hair); px(56, 63, 16, 3, hair); }
    if (a.extra === 6) { px(42, 72, 44, 24, hair); both(14, 50, 12, 26, hair); both(9, 65, 8, 9, hair); px(54, 63, 20, 4, hair); }
    if (a.hair === 1 || a.hair === 0) { g.globalAlpha = a.hair ? 0.8 : 0.16; for (let y = 0; y < 60; y++) for (let x = 0; x < 128; x++) if ((x + y) % 2 && y < (Math.abs(x - 64) < 26 ? 24 : Math.abs(x - 64) < 34 ? 44 : 60)) px(x, y, 1, 1, hair); g.globalAlpha = 1; }
    px(0, 90, 128, 6, dark);
  });
}
const strands = (hair: string, curly = false) => canvasTex(64, 64, (g) => {
  g.fillStyle = hair;
  g.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 260; i++) { g.fillStyle = i % 3 ? 'rgba(0,0,0,.16)' : 'rgba(255,240,210,.13)'; g.fillRect(Math.floor(rnd(i) * 64), Math.floor(rnd(i * 3) * 64), curly ? 3 : 1, curly ? 3 : 6 + rnd(i * 7) * 16); }
});
/** Hair is a shell over the skull. `edge` says how low it comes at each angle: 0 is the face, 1 the back of the head. */
function shell(edge: (back: number, side: number) => number, thick: (y: number, back: number, side: number) => number, wild = 0): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], sides = 18, rows = 9, top = 0.264;
  for (let s = 0; s <= sides; s++) {
    const a = (s / sides) * Math.PI * 2, back = Math.abs(((s / sides + 0.5) % 1) - 0.5) * 2, low = edge(back, Math.sin(a));
    for (let r = 0; r <= rows; r++) {
      const y = top + (low - top) * (r / rows) ** 1.25, at = skull(Math.max(y, 0.07)), puff = thick(y, back, Math.sin(a)) + wild * (rnd(s % sides * 7 + r * 13) - 0.4) * (r ? 1 : 0), up = clamp((y - 0.2) / 0.064, 0, 1);
      pos.push(Math.sin(a) * (at.w + puff), y + puff * up, (at.z ?? 0) + Math.cos(a) * (at.d + puff));
      uv.push((s / sides) * 3, 1 - r / rows);
    }
  }
  const n = rows + 1;
  for (let s = 0; s < sides; s++) for (let r = 0; r < rows; r++) { const a = s * n + r; idx.push(a, a + 1, a + n, a + n, a + 1, a + n + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
function hairdo(head: THREE.Group, a: Avatar, hatted: boolean) {
  if (a.hair < 2) return;
  const map = strands(TINTS[a.tint]!, a.hair === 4);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  const mat = cloth(map), flat = hatted ? 0.007 : 1;
  const line = (front: number, side: number, back: number) => (b: number) => (b < 0.27 ? front : b < 0.42 ? front + (side - front) * ((b - 0.27) / 0.15) : side + (back - side) * clamp((b - 0.42) / 0.3, 0, 1));
  const cap = (n: number) => Math.min(n, flat);
  if (a.hair === 2) put(head, shell(line(0.21, 0.135, 0.06), (y) => cap(0.012 + clamp((y - 0.18) * 0.16, 0, 0.012))), mat);
  if (a.hair === 3) put(head, shell((b, s) => line(0.205 + s * 0.012, 0.125, 0.055)(b), (y, b, s) => cap(0.013 + clamp((y - 0.17) * 0.22, 0, 0.018) * (1 - s * 0.55) * (b < 0.5 ? 1.15 : 0.8))), mat);
  if (a.hair === 4) put(head, shell(line(0.205, 0.1, 0.04), (y) => (hatted && y > 0.17 ? 0.007 : 0.03), 0.02), mat);
  if (a.hair === 5) put(head, shell(line(0.2, 0.035, 0.015), (y) => (hatted && y > 0.17 ? 0.007 : 0.017 + clamp((0.17 - y) * 0.16, 0, 0.018))), mat);
  if (a.hair === 6) put(head, shell(line(0.212, -0.075, -0.13), (y, b) => (hatted && y > 0.17 ? 0.007 : 0.016 + clamp((0.12 - y) * 0.12, 0, 0.022) + (b > 0.6 && y < 0.03 ? 0.012 : 0))), mat);
  if (a.hair === 7 || a.hair === 8) put(head, shell(line(0.214, 0.13, 0.07), (y) => cap(0.01 + clamp((y - 0.2) * 0.1, 0, 0.006))), mat);
  if (a.hair === 7) put(head, loft([{ y: 0.03, w: 0.02, d: 0.02, z: 0.03 }, { y: 0.02, w: 0.034, d: 0.032 }, { y: -0.07, w: 0.036, d: 0.032, z: -0.02 }, { y: -0.16, w: 0.026, d: 0.024, z: -0.022 }, { y: -0.22, w: 0.008, d: 0.008, z: -0.012 }], 7), mat, 0, hatted ? 0.12 : 0.17, -0.115);
  if (a.hair === 8) { const bun = put(head, new THREE.IcosahedronGeometry(0.044, 1), mat, 0, hatted ? 0.11 : 0.215, hatted ? -0.125 : -0.095); bun.scale.set(1.1, 0.9, 0.9); }
}
/** Felt, straw or silk: a crown and a brim. `curl` lifts the sides of the brim. */
function brimmed(head: THREE.Group, crown: Ring[], brim: [w: number, d: number], color: string, band: string, curl = 0, tip = 0): THREE.Group {
  const hat = new THREE.Group(), felt = canvasTex(32, 32, (g) => { g.fillStyle = color; g.fillRect(0, 0, 32, 32); for (let i = 0; i < 160; i++) { g.fillStyle = i % 2 ? 'rgba(0,0,0,.09)' : 'rgba(255,255,255,.09)'; g.fillRect(rnd(i) * 32, rnd(i * 3) * 32, 2, 1); } }), mat = cloth(felt);
  put(hat, loft(crown, 14, 1), mat);
  const base = crown[crown.length - 1]!;
  put(hat, loft([{ ...base, y: 0.028, w: base.w + 0.002, d: base.d + 0.002 }, { ...base, y: 0.002, w: base.w + 0.003, d: base.d + 0.003 }], 14, 1), plain(band));
  const ring = new THREE.RingGeometry(0.62, 1, 24, 2), p = ring.attributes.position!;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = -p.getY(i), out = clamp((Math.hypot(x, z) - 0.62) / 0.38, 0, 1); p.setXYZ(i, x * brim[0], curl * Math.abs(x) ** 2.4 * out - tip * Math.max(0, z) * out, z * brim[1]); }
  ring.computeVertexNormals();
  put(hat, ring, mat);
  hat.position.set(0, 0.198, -0.006);
  head.add(hat);
  return hat;
}
function hat(head: THREE.Group, f: Figure, c: Colors) {
  const { look: a, role } = f;
  if (role === 'jockey') {
    // A skull cap in the stable's color, with goggles pushed up and a pompom in the trim.
    const silk = plain(c.main);
    put(head, loft([{ y: 0.292, w: 0.02, d: 0.025, z: -0.01 }, { y: 0.28, w: 0.066, d: 0.08, z: -0.008 }, { y: 0.24, w: 0.098, d: 0.117, z: -0.004 }, { y: 0.19, w: 0.105, d: 0.124 }, { y: 0.168, w: 0.103, d: 0.122 }], 14, 1), c.pattern === 'plain' || c.pattern === 'sleeves' ? silk : cloth(canvasTex(32, 32, (g) => { g.fillStyle = c.main; g.fillRect(0, 0, 32, 32); g.fillStyle = c.trim; if (c.pattern === 'hoops') g.fillRect(0, 12, 32, 8); else for (let i = 0; i < 4; i++) g.fillRect(i * 8, 0, 4, 32); })));
    const peak = put(head, loft([{ y: 0.006, w: 0.078, d: 0.062 }, { y: 0, w: 0.082, d: 0.066 }], 12, 1), silk, 0, 0.178, 0.092);
    peak.rotation.x = 0.28;
    put(head, new THREE.IcosahedronGeometry(0.026, 0), plain(c.trim), 0, 0.304, -0.008);
    put(head, loft([{ y: 0.232, w: 0.103, d: 0.123 }, { y: 0.2, w: 0.109, d: 0.13 }], 14, 1), plain('#1a1c1f'));
    for (const s of [-1, 1]) { const lens = put(head, new THREE.BoxGeometry(0.062, 0.034, 0.02), new THREE.MeshLambertMaterial({ color: '#9fc4cf', emissive: '#2a4650' }), s * 0.036, 0.217, 0.124); lens.rotation.y = s * 0.3; }
    put(head, loft([{ y: 0.17, w: 0.092, d: 0.02 }, { y: 0.02, w: 0.066, d: 0.018, z: 0.02 }], 8), plain('#1a1c1f')); // chin strap
    return;
  }
  const owner = role === 'owner';
  if (a.hat === 1) brimmed(head, [{ y: 0.096, w: 0.05, d: 0.075 }, { y: 0.112, w: 0.07, d: 0.1 }, { y: 0.07, w: 0.09, d: 0.112 }, { y: 0, w: 0.099, d: 0.117 }], [0.155, 0.178], '#5b5147', c.main, 0.02, 0.02);
  if (a.hat === 2) brimmed(head, [{ y: 0.108, w: 0.035, d: 0.07 }, { y: 0.132, w: 0.062, d: 0.098 }, { y: 0.09, w: 0.086, d: 0.112 }, { y: 0, w: 0.1, d: 0.119 }], [0.2, 0.2], owner ? '#e9dfc6' : '#a07a4c', owner ? c.main : '#4a3320', 0.085, 0.03);
  if (a.hat === 3) {
    const tweed = cloth(canvasTex(32, 32, (g) => check(g, 32, 32, '#6d6250', '#574d3e', '#857a64')));
    put(head, loft([{ y: 0.05, w: 0.05, d: 0.06, z: -0.02 }, { y: 0.044, w: 0.09, d: 0.112, z: 0.002 }, { y: 0.012, w: 0.112, d: 0.14, z: 0.014 }, { y: -0.012, w: 0.1, d: 0.12, z: 0 }], 14, 1), tweed, 0, 0.222, 0);
    put(head, loft([{ y: 0.006, w: 0.07, d: 0.048 }, { y: 0, w: 0.074, d: 0.05 }], 12, 1), tweed, 0, 0.206, 0.108).rotation.x = 0.2;
  }
  if (a.hat === 4) {
    const cap = plain(c.main);
    put(head, loft([{ y: 0.292, w: 0.02, d: 0.025, z: -0.01 }, { y: 0.28, w: 0.064, d: 0.078, z: -0.008 }, { y: 0.24, w: 0.094, d: 0.112, z: -0.004 }, { y: 0.196, w: 0.099, d: 0.118 }], 14, 1), cap);
    put(head, loft([{ y: 0.006, w: 0.072, d: 0.088 }, { y: 0, w: 0.076, d: 0.092 }], 12, 1), plain(c.trim), 0, 0.2, 0.112).rotation.x = 0.14;
    put(head, new THREE.BoxGeometry(0.044, 0.032, 0.012), plain(c.trim), 0, 0.244, 0.107);
  }
  if (a.hat === 5) {
    const h = brimmed(head, [{ y: 0.062, w: 0.05, d: 0.058 }, { y: 0.056, w: 0.084, d: 0.1 }, { y: 0, w: 0.1, d: 0.118 }], [0.27, 0.27], c.trim, c.main, 0.02, 0.03);
    h.rotation.set(-0.08, 0, 0.14);
    for (const [x, y, z, r, k] of [[0.085, 0.05, 0.07, 0.042, c.main], [0.05, 0.036, 0.105, 0.032, shade(c.main, 0.35)], [0.115, 0.034, 0.03, 0.03, shade(c.main, -0.25)]] as const) put(h, new THREE.IcosahedronGeometry(r, 0), plain(k), x, y, z);
    put(h, new THREE.BoxGeometry(0.02, 0.15, 0.006), plain(c.main), 0.1, 0.1, -0.01).rotation.set(0.3, 0.4, -0.7);
  }
  if (a.hat === 6) brimmed(head, [{ y: 0.19, w: 0.1, d: 0.112 }, { y: 0.186, w: 0.104, d: 0.117 }, { y: 0.09, w: 0.094, d: 0.108 }, { y: 0, w: 0.099, d: 0.117 }], [0.15, 0.165], '#191b20', c.main, 0.045);
  if (a.hat === 7) brimmed(head, [{ y: 0.112, w: 0.03, d: 0.035 }, { y: 0.102, w: 0.066, d: 0.078 }, { y: 0.06, w: 0.096, d: 0.112 }, { y: 0, w: 0.099, d: 0.117 }], [0.14, 0.155], '#33291f', c.main, 0.05);
}
function trinkets(head: THREE.Group, a: Avatar) {
  if (a.extra < 1 || a.extra > 3) return;
  const wire = plain(a.extra === 3 ? '#d6ac43' : '#17120e');
  for (const s of a.extra === 3 ? [1] : [-1, 1]) {
    if (a.extra === 2) put(head, new THREE.BoxGeometry(0.05, 0.034, 0.012), new THREE.MeshLambertMaterial({ color: '#101317', emissive: '#0a1420' }), s * 0.034, 0.14, 0.107).rotation.y = s * 0.22;
    else put(head, new THREE.TorusGeometry(0.023, 0.0042, 4, 12), wire, s * 0.033, 0.139, 0.11).rotation.y = s * 0.22;
    if (a.extra < 3) put(head, new THREE.BoxGeometry(0.005, 0.007, 0.105), wire, s * 0.077, 0.144, 0.055).rotation.y = s * -0.17;
  }
  if (a.extra < 3) put(head, new THREE.BoxGeometry(0.02, 0.006, 0.006), wire, 0, 0.144, 0.115);
  else put(head, new THREE.BoxGeometry(0.004, 0.13, 0.004), wire, 0.062, 0.075, 0.098).rotation.z = 0.12; // the chain
}

// --- Clothes ---

function check(g: Pen, w: number, h: number, base: string, dark: string, light: string) {
  g.fillStyle = base;
  g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = (x >> 1) + (y >> 1); if (k % 2) { g.fillStyle = dark; g.fillRect(x, y, 1, 1); } if (x % 8 === 0 || y % 8 === 0) { g.fillStyle = light; g.globalAlpha = 0.4; g.fillRect(x, y, 1, 1); g.globalAlpha = 1; } }
}
interface Outfit { top: (g: Pen) => void; sleeve: (g: Pen) => void; legs: string; shoes: string; boots?: boolean; tail?: 'coat' | 'long' | 'skirt'; cuff?: string; hem?: (g: Pen) => void }
/** Torso pictures are 128 by 96. The front is the middle, from 32 to 96. */
function outfit(f: Figure, c: Colors): Outfit {
  const px = (g: Pen, x: number, y: number, w: number, h: number, k: string) => { g.fillStyle = k; g.fillRect(x, y, w, h); };
  const fill = (k: string) => (g: Pen) => { px(g, 0, 0, 128, 96, k); for (let i = 0; i < 130; i++) px(g, rnd(i) * 128, rnd(i * 3) * 96, 1 + rnd(i * 5) * 4, 1, i % 2 ? 'rgba(0,0,0,.08)' : 'rgba(255,255,255,.07)'); };
  /** A buttoned jacket over a shirt and tie. */
  const jacket = (paint: (g: Pen) => void, lapel: string, shirt: string, tie: string | null, stripe?: string) => (g: Pen) => {
    paint(g);
    for (let y = 0; y < 56; y++) { const w = Math.round(17 * (1 - y / 56)); px(g, 64 - w, y, w * 2, 1, shirt); px(g, 64 - w - 6, y, 6, 1, lapel); px(g, 64 + w, y, 6, 1, lapel); }
    if (tie) { px(g, 60, 3, 8, 5, tie); for (let y = 8; y < 50; y++) px(g, 61, y, 6, 1, stripe && y % 8 < 3 ? stripe : tie); }
    px(g, 63, 56, 2, 40, 'rgba(0,0,0,.35)');
    for (const y of [60, 74]) px(g, 67, y, 3, 3, '#d8c288');
    px(g, 38, 66, 14, 2, 'rgba(0,0,0,.3)');
    px(g, 76, 66, 14, 2, 'rgba(0,0,0,.3)');
    px(g, 78, 30, 9, 5, c.trim); // a square of the stable's trim in the pocket
  };
  if (f.role === 'jockey') {
    const at: Record<SilkPattern, (g: Pen) => void> = {
      plain: () => undefined,
      sash: (g) => { for (let y = 0; y < 96; y++) { px(g, 26 + y * 0.72, y, 22, 1, c.trim); px(g, (134 - y * 0.72) % 128, y, 22, 1, c.trim); } },
      halves: (g) => px(g, 64, 0, 64, 96, c.trim),
      hoops: (g) => { for (const y of [14, 46, 78]) px(g, 0, y, 128, 15, c.trim); },
      stripes: (g) => { for (let x = 4; x < 128; x += 16) px(g, x, 0, 8, 96, c.trim); },
      sleeves: () => undefined,
      yoke: (g) => { px(g, 0, 0, 128, 34, c.trim); },
      quarters: (g) => { px(g, 64, 0, 64, 48, c.trim); px(g, 0, 48, 64, 48, c.trim); },
    };
    const arm = (g: Pen) => { fill(c.pattern === 'sleeves' || c.pattern === 'yoke' ? c.trim : c.main)(g); if (c.pattern === 'hoops') for (const y of [20, 60]) px(g, 0, y, 128, 16, c.trim); if (c.pattern === 'stripes') for (let x = 8; x < 128; x += 32) px(g, x, 0, 16, 96, c.trim); };
    return { top: (g) => { fill(c.main)(g); at[c.pattern](g); px(g, 58, 0, 12, 5, '#f4f1e8'); px(g, 63, 5, 1, 91, 'rgba(0,0,0,.2)'); px(g, 0, 90, 128, 6, '#eceae2'); }, sleeve: arm, legs: '#eceae2', shoes: '#14110f', boots: true };
  }
  const own = f.role === 'owner', tie = own ? c.main : '#7a2f2a';
  switch (f.look.wear) {
    case 0: return { top: jacket(fill('#1f2b45'), '#19233a', '#f3f1ea', tie, own ? c.trim : undefined), sleeve: fill('#1f2b45'), legs: '#8b8d90', shoes: '#2a1b12', tail: 'coat', cuff: '#f3f1ea', hem: fill('#1f2b45') };
    case 1: { const m = c.main, l = shade(m, -0.22); return { top: jacket(fill(m), l, '#f7f4ec', c.trim), sleeve: fill(m), legs: '#e8e2d2', shoes: '#4a2d1a', tail: 'coat', cuff: '#f7f4ec', hem: fill(m) }; }
    case 2: { const w = (g: Pen) => check(g, 128, 96, '#7c6a4c', '#66563c', '#9c8a66'); return { top: (g) => { jacket(w, '#5f5038', '#e6dfc9', tie)(g); for (let y = 24; y < 56; y++) { const k = Math.round(17 * (1 - y / 56)); px(g, 64 - k, y, k * 2, 1, own ? c.trim : '#8a4b2c'); } }, sleeve: w, legs: '#a58c62', shoes: '#4a2d1a', tail: 'coat', cuff: '#e6dfc9', hem: w }; }
    case 3: return { top: jacket(fill('#e7dcc0'), '#d3c6a4', own ? shade(c.main, 0.45) : '#b9cbd6', null), sleeve: fill('#e7dcc0'), legs: '#e0d4b6', shoes: '#8a5a33', tail: 'coat', cuff: own ? shade(c.main, 0.45) : '#b9cbd6', hem: fill('#e7dcc0') };
    case 4: return { top: (g) => { fill('#4b6c90')(g); px(g, 60, 0, 8, 88, '#3f5c7c'); for (const y of [12, 28, 44, 60]) px(g, 63, y, 2, 2, '#e8e2d0'); for (const x of [38, 76]) { px(g, x, 26, 15, 14, '#42607f'); px(g, x, 26, 15, 3, '#57799e'); } px(g, 52, 0, 24, 7, own ? c.main : '#a33b2e'); px(g, 57, 7, 14, 5, own ? c.main : '#a33b2e'); px(g, 0, 87, 128, 9, '#5a3a20'); px(g, 58, 86, 12, 10, '#d8b65a'); }, sleeve: fill('#4b6c90'), legs: '#33496a', shoes: '#6b4526', cuff: '#4b6c90' };
    case 5: return { top: (g) => { fill(c.main)(g); for (let y = 0; y < 22; y++) { const w = Math.round(18 * (1 - y / 22)); px(g, 64 - w, y, w * 2, 1, SKINS[f.look.skin]!); } for (let x = 45; x < 84; x += 4) px(g, x, 3 + Math.round(16 * (1 - Math.abs(x - 64) / 20)), 3, 3, '#f6f2e6'); px(g, 0, 80, 128, 9, c.trim); }, sleeve: fill(c.main), legs: SKINS[f.look.skin]!, shoes: shade(c.trim, -0.1), tail: 'skirt', hem: (g) => { fill(c.main)(g); for (let x = 0; x < 128; x += 10) px(g, x, 0, 2, 96, 'rgba(0,0,0,.14)'); px(g, 0, 86, 128, 10, c.trim); } };
    case 6: { const m = '#b58a55'; return { top: (g) => { jacket(fill(m), '#9c7342', '#efe8d8', null)(g); px(g, 44, 0, 40, 9, c.main); px(g, 70, 8, 10, 44, c.main); px(g, 70, 44, 10, 8, c.trim); px(g, 0, 84, 128, 7, '#8a6236'); }, sleeve: fill(m), legs: '#2c2a2c', shoes: '#1c1512', tail: 'long', hem: (g) => { fill(m)(g); px(g, 63, 0, 2, 96, 'rgba(0,0,0,.35)'); } }; }
    default: return { top: (g) => { fill(c.main)(g); px(g, 62, 0, 4, 96, '#d9d9d6'); px(g, 50, 0, 28, 7, c.trim); px(g, 0, 88, 128, 8, c.trim); px(g, 78, 26, 10, 10, c.trim); }, sleeve: (g) => { fill(c.main)(g); px(g, 88, 0, 7, 96, c.trim); px(g, 100, 0, 7, 96, c.trim); }, legs: c.main, shoes: '#f4f4f0', cuff: c.trim };
  }
}

// --- The figure ---

interface Limb { root: THREE.Group; joint: THREE.Group; end: THREE.Group }
const WIDE = [0.92, 1, 1.13], DEEP = [0.9, 1, 1.2];

export class Human {
  group = new THREE.Group();
  /** Everything above the legs, so it can lean. */
  private trunk = new THREE.Group();
  private head = new THREE.Group();
  private arms: Limb[] = [];
  private legs: Limb[] = [];
  private hips = 0.9;
  private readonly seed: number;

  constructor(readonly figure: Figure, seed = 0) {
    this.seed = seed;
    const { look: a, role } = figure, c = figure.wears ?? PLAIN, wear = outfit(figure, c), w = WIDE[a.build]!, d = DEEP[a.build]!, skirted = wear.tail === 'skirt';
    const skin = plain(SKINS[a.skin]!), legs = plain(wear.legs), shoes = plain(wear.shoes);
    const long = { none: 0, coat: 0.2, long: 0.52, skirt: 0.46 }[wear.tail ?? 'none'], out = skirted ? 1.5 : 1.1, drop = Math.round((long * 96) / 0.515);
    // One picture runs from the collar to the hem, so a coat hangs in one piece.
    const top = cloth(canvasTex(128, 96 + drop, (g) => { if (drop && wear.hem) { g.save(); g.translate(0, 96); g.scale(1, drop / 96); wear.hem(g); g.restore(); } g.save(); g.beginPath(); g.rect(0, 0, 128, 96); g.clip(); wear.top(g); g.restore(); })), sleeve = cloth(canvasTex(128, 96, wear.sleeve));
    this.trunk.position.y = this.hips;
    this.group.add(this.trunk);
    // Hips, then the body from the shoulders down.
    if (!skirted) put(this.trunk, loft([{ y: 0.06, w: 0.15 * w, d: 0.1 * d }, { y: -0.03, w: 0.162 * w, d: 0.104 * d }, { y: -0.058, w: 0.12 * w, d: 0.05 * d }], 12, 1), legs);
    const slim = skirted ? 0.86 : 1;
    put(this.trunk, loft([{ y: 0.535, w: 0.062, d: 0.062, z: -0.004 }, { y: 0.515, w: 0.105 * w, d: 0.076 }, { y: 0.475, w: 0.176 * w, d: 0.098 * d }, { y: 0.38, w: 0.187 * w, d: 0.122 * d, z: 0.006 }, { y: 0.26, w: 0.168 * w * slim, d: 0.116 * d, z: 0.004 + (d - 1) * 0.05 }, { y: 0.14, w: 0.155 * w * slim, d: 0.112 * d, z: (d - 1) * 0.08 }, { y: 0.02, w: 0.17 * w, d: 0.12 * d, z: (d - 1) * 0.04 },
      ...(long ? [{ y: -long * 0.45, w: 0.184 * w * (1 + (out - 1) * 0.5), d: 0.134 * d * (1 + (out - 1) * 0.5) }, { y: -long + 0.02, w: 0.184 * w * out, d: 0.14 * d * out }] : [])], 14), top);
    // Neck and head
    put(this.trunk, loft([{ y: 0.61, w: 0.05, d: 0.054, z: 0.004 }, { y: 0.51, w: 0.058, d: 0.06, z: -0.006 }], 9, 1), skin);
    this.head.position.set(0, 0.555, 0.01);
    this.head.scale.setScalar(1.12);
    this.trunk.add(this.head);
    put(this.head, loft(HEAD, 18, 0.95), cloth(face(a)));
    const nose = put(this.head, new THREE.ConeGeometry(0.017, 0.05, 4), skin, 0, 0.117, 0.103);
    nose.rotation.set(-0.25, Math.PI / 4, 0);
    nose.scale.set(1, 1, 1.15);
    for (const s of [-1, 1]) put(this.head, new THREE.BoxGeometry(0.014, 0.05, 0.03), skin, s * 0.087, 0.13, -0.004).rotation.y = s * -0.3;
    hairdo(this.head, role === 'jockey' && a.hair === 4 ? { ...a, hair: 2 } : a, role === 'jockey' || a.hat > 0);
    hat(this.head, figure, c);
    trinkets(this.head, a);
    // Arms hang from the shoulders, legs from the hips.
    const cuff = plain(wear.cuff ?? wear.legs), glove = role === 'jockey' ? plain('#f1efe8') : skin, bare = skirted ? skin : sleeve;
    for (const s of [-1, 1]) {
      const arm = this.limb(this.trunk, s * 0.182 * w, 0.462, 0.275);
      put(arm.root, loft([{ y: 0.034, w: 0.02, d: 0.026, x: s * -0.016 }, { y: 0.018, w: 0.046, d: 0.052, x: s * -0.006 }, { y: -0.02, w: 0.056, d: 0.06 }, { y: -0.12, w: 0.052, d: 0.055 }, { y: -0.28, w: 0.044, d: 0.047 }], 9), sleeve);
      put(arm.joint, loft([{ y: 0.02, w: 0.044, d: 0.047 }, { y: -0.1, w: 0.043, d: 0.045 }, { y: -0.215, w: 0.036, d: 0.038 }], 9), bare);
      if (!skirted) put(arm.joint, loft([{ y: -0.212, w: 0.034, d: 0.036 }, { y: -0.232, w: 0.034, d: 0.036 }], 9), cuff);
      put(arm.end, loft([{ y: 0.03, w: 0.024, d: 0.028 }, { y: -0.02, w: 0.024, d: 0.042 }, { y: -0.07, w: 0.02, d: 0.04 }, { y: -0.1, w: 0.012, d: 0.024 }], 7), glove);
      put(arm.end, new THREE.BoxGeometry(0.02, 0.05, 0.02), glove, 0, -0.025, 0.045).rotation.x = -0.5;
      this.arms.push(arm);
      const leg = this.limb(this.group, s * 0.086 * w, this.hips - 0.03, 0.42);
      const thigh = skirted ? 0.066 : wear.tail ? 0.074 : 0.086;
      put(leg.root, loft([{ y: 0.03, w: thigh * w, d: (wear.tail ? 0.084 : 0.098) * d }, { y: -0.2, w: (thigh - 0.01) * w, d: 0.084 }, { y: -0.43, w: 0.058, d: 0.062 }], 9), legs);
      const shin = wear.boots ? shoes : legs, calf = skirted ? 0.044 : 0.056;
      put(leg.joint, loft([{ y: 0.02, w: 0.058, d: 0.062 }, { y: -0.12, w: calf + 0.004, d: calf + 0.012, z: -0.008 }, { y: -0.37, w: wear.boots ? 0.046 : skirted ? 0.032 : 0.056, d: wear.boots ? 0.05 : skirted ? 0.036 : 0.062 }], 9), shin);
      if (role === 'jockey') put(leg.joint, loft([{ y: 0.012, w: 0.063, d: 0.068 }, { y: -0.03, w: 0.064, d: 0.068 }], 9), plain('#5a3a22'));
      put(leg.end, loft([{ y: 0.05, w: 0.04, d: 0.05, z: -0.004 }, { y: 0.005, w: 0.046, d: 0.1, z: 0.044 }, { y: -0.03, w: 0.047, d: 0.124, z: 0.052 }, { y: -0.045, w: 0.046, d: 0.122, z: 0.052 }], 10), shoes);
      this.legs.push(leg);
    }
    if (role === 'jockey') this.group.scale.setScalar(0.92);
    this.pose('stand', 0);
  }

  private limb(to: THREE.Object3D, x: number, y: number, long: number): Limb {
    const root = new THREE.Group(), joint = new THREE.Group(), end = new THREE.Group();
    root.position.set(x, y, 0);
    joint.position.y = -long;
    end.position.y = -(to === this.trunk ? 0.235 : 0.405);
    joint.add(end);
    root.add(joint);
    to.add(root);
    return { root, joint, end };
  }

  /** `turn` looks to one side: positive is the figure's own left. */
  pose(how: Stance, t: number, turn = 0) {
    const [r, l] = this.arms as [Limb, Limb], k = t + this.seed * 2.3, breath = Math.sin(k * 1.7), slow = Math.sin(k * 0.6);
    this.trunk.rotation.set(0, slow * 0.03, slow * 0.012);
    this.trunk.position.y = this.hips + breath * 0.003;
    this.head.rotation.set(0.02 + breath * 0.012, turn + Math.sin(k * 0.43) * 0.14, slow * 0.03);
    const set = (a: Limb, s: number, fwd: number, out: number, bend: number, twist = 0) => { a.root.rotation.set(-fwd, twist * -s, out * s); a.joint.rotation.set(-bend, 0, 0); a.end.rotation.set(0, 0, 0); };
    set(r, -1, 0.05 + breath * 0.01, 0.1, 0.22);
    set(l, 1, 0.05 - breath * 0.01, 0.1, 0.22);
    this.legs.forEach((leg, i) => { const s = i ? 1 : -1; leg.root.rotation.set(0, s * 0.16, s * 0.05); leg.joint.rotation.set(0.03, 0, 0); leg.end.rotation.set(-0.03, 0, 0); });
    if (how === 'hips') { for (const [a, s] of [[r, -1], [l, 1]] as const) { a.root.rotation.set(0.35, 0, s * 0.72); a.joint.rotation.set(-0.5, 0, s * -1.5); } }
    if (how === 'wave') { r.root.rotation.set(-0.25, 0, -2.35 + breath * 0.04); r.joint.rotation.set(0, 0, 0.45 + Math.sin(k * 7) * 0.34); }
    if (how === 'clap') { const c = Math.abs(Math.sin(k * 5.5)) * 0.2; set(r, -1, 0.75, 0.02 + c * 0.5, 1.15, 0.62 - c); set(l, 1, 0.75, 0.02 + c * 0.5, 1.15, 0.62 - c); }
    if (how === 'cheer') { const up = Math.sin(k * 5) * 0.12; r.root.rotation.set(-0.1, 0, -2.72 + up); r.joint.rotation.set(0, 0, 0.25); l.root.rotation.set(-0.1, 0, 2.72 - up); l.joint.rotation.set(0, 0, -0.25); this.head.rotation.x = -0.14; }
    if (how === 'lead') set(r, -1, 1.05 + breath * 0.03, 0.25, 0.42);
    if (how === 'fold') { set(r, -1, 0.62, -0.02, 1.62, 1.15); set(l, 1, 0.56, -0.02, 1.62, 1.15); }
    if (how === 'ride') {
      // Astride: seat down, long legs, one fist in the air.
      this.legs.forEach((leg, i) => { const s = i ? 1 : -1; leg.root.rotation.set(-0.95, 0, 0); leg.root.rotation.order = 'ZXY'; leg.root.rotation.z = s * 0.62; leg.joint.rotation.set(1.15, 0, s * -0.42); leg.end.rotation.set(-0.12, 0, 0); });
      this.trunk.rotation.set(0.05, slow * 0.05, 0);
      set(l, 1, 0.62, 0.05, 0.75, 0.25);
      const pump = Math.max(0, Math.sin(k * 0.9)) ** 0.5;
      r.root.rotation.set(-0.3 - 0.2 * pump, 0, -1.25 - 1.45 * pump + Math.sin(k * 6) * 0.05 * pump);
      r.joint.rotation.set(-1.1 * (1 - pump), 0, 0.12);
    }
  }
}
