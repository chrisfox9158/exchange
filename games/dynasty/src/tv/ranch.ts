// A stable's whole ranch: a lane from the gate to the training track, a paddock, and a lot for every
// building, big enough for its last stage. A new ranch is mostly empty lots. The TV flies over each
// stable's in turn, and the phone's map is layers of pictures of this same scene.
import * as THREE from 'three';
import { Horse, type HorseLook } from './horse';
import { box, canvasTex, disposeScene, flat, H, rnd, treeTex, trees, W, type Retro } from './kit';
import { BUILDINGS, stageOf, type Building, type Levels } from '../engine/buildings';
import { AUTUMN, barnRed, barnWhite, grass, heavens, SPRING } from './yard';

/** A horse at home, and what it is doing there. */
export interface Resident {
  look: HorseLook;
  foal: boolean;
  /** Working horses are on the track and the rest are in the paddock. */
  works: boolean;
}
const WHITE = 0xf2efe6;
/** Where paddock horses stand: x, z, heading, and whether they keep their heads down. */
const SPOTS: [number, number, number, boolean][] = [[-17, -22, 0.5, true], [-8, -17, 2.6, false], [-23, -15.5, -0.3, false], [-12, -29, 0.2, true], [-6, -26, -2.7, false], [-24, -28, -0.4, true]];
const FOALS: [number, number, number][] = [[-14, -14.5, 0.1], [-6, -13, 2.8], [-19, -12.5, -0.2]];
/** The paddock's corners. */
const FIELD: [number, number, number, number] = [-28, -34, -2.5, -10];
/** The training track: its middle, half the length of its straights, its outer turn and its width. */
const OVAL = { x: 0, z: -75, a: 15, r: 14, wide: 5 };
/** The middle of the lane from the gate to the track. Lots stand on both sides of it. */
const LANE = 2;
interface Paint { roof: THREE.MeshLambertMaterial; main: THREE.MeshLambertMaterial; trim: THREE.MeshLambertMaterial }
const planks = (tint: number) => { const m = barnWhite(); m.color.set(tint).multiplyScalar(1.25); return m; };

/** Rows of shingles, in greys that a roof's own colour shows through. */
const shingles = (color: THREE.ColorRepresentation) => new THREE.MeshLambertMaterial({ color, map: canvasTex(32, 32, (g) => { for (let y = 0; y < 8; y++) for (let x = -1; x < 5; x++) { const v = 205 + Math.floor(rnd(x * 7 + y * 13) * 50); g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x * 8 + (y % 2) * 4, y * 4, 8, 4); g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(x * 8 + (y % 2) * 4, y * 4 + 3, 8, 1); } }, [0.22, 0.22]) });

interface Plan {
  /** The end wall nearest the lane, and which way the building runs from there. */
  x: number;
  way: 1 | -1;
  /** Where the front wall stands, so a path can run right up to the doors. */
  z: number;
  size: [long: number, deep: number, tall: number];
  wall: THREE.Material;
  roof: THREE.Material;
  door: THREE.Material;
  /** Stable doors with a vent on the ridge, or a house with one door, windows and a chimney. */
  kind: 'barn' | 'house' | 'rooms';
  bays?: number;
  floors?: 1 | 2;
  porch?: boolean;
}
function building(scene: THREE.Object3D, { x, way, z, size: [long, deep, storey], wall, roof, door, kind, bays = 1, floors = 1, porch }: Plan) {
  const g = new THREE.Group(), white = flat(WHITE), dark = flat(0x1b1512), front = deep / 2, tall = storey * floors, barn = kind === 'barn';
  box(g, long, tall, deep, 0, tall / 2, 0, wall);
  // A barn has a two-slope roof and a house a plain one. Either way the ends are wall, set in under the eaves.
  const rise = deep * (barn ? 0.4 : 0.36), end = new THREE.Shape(), slopes: [number, number][] = barn ? [[front, 0], [front * 0.62, deep * 0.27], [0, rise]] : [[front, 0], [0, rise]];
  end.moveTo(-front, 0);
  for (const [a, b] of slopes) end.lineTo(-a, b);
  for (const [a, b] of [...slopes].reverse().slice(1)) end.lineTo(a, b);
  const gable = new THREE.Mesh(new THREE.ExtrudeGeometry(end, { depth: long, bevelEnabled: false }), wall);
  gable.rotation.y = Math.PI / 2;
  gable.position.set(-long / 2, tall - 0.18, 0);
  g.add(gable);
  const slab = (wide: number, a1: number, b1: number, a2: number, b2: number, side: number, up: number) => {
    const run = Math.hypot(a2 - a1, b2 - b1), m = box(g, wide, 0.3, run + 0.15, 0, up + (b1 + b2) / 2 + 0.2, (side * (a1 + a2)) / 2, roof), uv = m.geometry.attributes.uv!;
    m.rotation.x = side * Math.atan2(b2 - b1, a1 - a2);
    for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * wide, uv.getY(k) * run);
  };
  const eaves = slopes.map(([a, b], i): [number, number] => (i ? [a, b] : [a + 0.7, b - (0.7 * slopes[1]![1]) / (front - slopes[1]![0])]));
  for (const side of [1, -1]) for (let i = 0; i + 1 < eaves.length; i++) slab(long + 1.4, ...eaves[i]!, ...eaves[i + 1]!, side, tall);
  const hole = (at: number, y: number, w: number, h: number) => { box(g, w + 0.4, h + 0.4, 0.2, at, y, front + 0.05, white); box(g, w, h, 0.25, at, y, front + 0.1, dark); };
  const way_in = (at: number) => { box(g, 1.9, 2.8, 0.2, at, 1.4, front + 0.05, white); box(g, 1.4, 2.5, 0.25, at, 1.25, front + 0.1, door); };
  const bay = (i: number) => -long / 2 + ((i + 0.5) * long) / bays;
  if (barn) {
    for (let i = 0; i < bays; i++) {
      const at = bay(i);
      box(g, 2.2, 3, 0.2, at, 1.5, front + 0.05, white);
      box(g, 1.8, 1.3, 0.25, at, 2.1, front + 0.1, dark);
      box(g, 1.8, 1.2, 0.3, at, 0.75, front + 0.1, door);
    }
    // Little louvred vents on the ridge, with hipped caps. A long barn has more of them.
    const vents = Math.max(1, Math.round(long / 13));
    for (let i = 0; i < vents; i++) {
      const at = -long / 2 + ((i + 0.5) * long) / vents;
      box(g, 1.3, 1.3, 1.3, at, tall + rise + 0.5, 0, white);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(1.35, 0.9, 4), roof);
      cap.rotation.y = Math.PI / 4;
      cap.position.set(at, tall + rise + 1.55, 0);
      g.add(cap);
    }
  } else {
    for (let i = 0; i < bays; i++) {
      if (kind === 'rooms' ? i % 2 === 0 : i === (bays - 1) / 2) way_in(bay(i)); else hole(bay(i), 1.8, 1.4, 1.3);
      if (floors === 2) hole(bay(i), storey + 1.7, 1.4, 1.3);
    }
    box(g, 1, 2.4, 1, long * 0.3, tall + rise * 0.8, -front * 0.4, flat(0x8a4a38));
    if (porch) {
      slab(long + 0.8, front + 2.6, -0.5, front, 0.2, 1, storey - 0.15);
      for (let i = 0; i <= bays; i++) box(g, 0.24, storey - 0.4, 0.24, -long / 2 + 0.2 + (i * (long - 0.4)) / bays, (storey - 0.4) / 2, front + 2.3, white);
    }
  }
  g.position.set(x + (way * long) / 2, 0, z - front);
  scene.add(g);
}
/** The path from the lane along a building's front, as long as the building. */
const apron = (scene: THREE.Object3D, x: number, way: 1 | -1, z: number, long: number) => road(scene, [[LANE, z + 1.6], [x + way * (long + 0.4), z + 1.6]], 3.4, 0.05);

/** One building at one stage of its growth, standing in its own lot. Every lot is big enough for the last stage. */
function raise(b: Building, stage: number, paint: Paint): THREE.Group {
  const g = new THREE.Group(), left = LANE - 4, right = LANE + 4;
  const put = (plan: Omit<Plan, 'wall' | 'roof' | 'door'> & Partial<Plan>) => { building(g, { wall: barnWhite(), roof: shingles(0x35694f), door: flat(0x2f5a44), ...plan }); apron(g, plan.x, plan.way, plan.z, plan.size[0]); };
  const sized = <T,>(...by: T[]) => by[stage - 1]!;
  switch (b) {
    case 'racing': { // one door for each stall
      const bays = 3 + stage;
      put({ x: left, way: -1, z: -40, size: [bays * 3.5 + 0.6, 10, 4.6], kind: 'barn', bays, wall: barnRed(), roof: shingles(0x6b7379), door: flat(0x7e2b22) });
      break;
    }
    case 'breeding': {
      const bays = sized(2, 3, 4, 4);
      put({ x: right, way: 1, z: -40, size: [bays * 3.8 + 0.8, 8.5, 4], kind: 'barn', bays });
      if (stage > 3) paddock(g, right + 17.5, -47.5, right + 24, -40.5); // for visiting mares
      break;
    }
    case 'vet': {
      const long = sized(8, 12, 12);
      put({ x: right, way: 1, z: -23, size: [long, 7, 3.4], kind: 'house', bays: sized(3, 5, 5), roof: shingles(0x4f8f96), door: flat(0x3c7a82) });
      // A red cross over the door.
      box(g, 2.6, 2.6, 0.3, right + long / 2, 5, -22.6, flat(WHITE));
      box(g, 1.9, 0.65, 0.4, right + long / 2, 5, -22.5, flat(0xc8322b));
      box(g, 0.65, 1.9, 0.4, right + long / 2, 5, -22.5, flat(0xc8322b));
      if (stage > 2) paddock(g, right + 14, -30, right + 23, -21.5);
      break;
    }
    case 'bunkhouse':
      put({ x: right, way: 1, z: -6, size: [sized(10, 16, 16), 6.5, 3.2], kind: 'rooms', bays: sized(3, 5, 5), floors: stage > 2 ? 2 : 1, porch: true, wall: planks(0xc99f63), roof: shingles(0x7a5138), door: flat(0x3d5a3a) });
      break;
    case 'scouting':
      put({ x: left, way: -1, z: 9, size: [sized(7, 11, 11), 6, 3.2], kind: 'house', bays: sized(3, 5, 5), porch: stage > 1, wall: planks(0x9a6b45), roof: shingles(0x8a7a5c), door: flat(0x2f4c6b) });
      if (stage > 2) tower(g, left - 15, 5);
      break;
    case 'office':
      put({ x: right, way: 1, z: 11, size: [sized(8, 12, 12), 6.5, 3.2], kind: 'house', bays: sized(3, 5, 5), floors: stage > 2 ? 2 : 1, porch: stage > 1, roof: paint.roof, door: paint.main });
      if (stage > 2) { box(g, 0.2, 9, 0.2, right + 15, 4.5, 11, flat(WHITE)); box(g, 3, 1, 0.1, right + 16.6, 8.2, 11, paint.main); box(g, 3, 0.8, 0.1, right + 16.6, 7.3, 11, paint.trim); }
      break;
    case 'track': track(g, stage);
  }
  return g;
}
/** A lookout for watching the morning works. */
function tower(scene: THREE.Object3D, x: number, z: number) {
  const wood = planks(0x9a6b45), white = flat(WHITE);
  for (const a of [-1.3, 1.3]) for (const b of [-1.3, 1.3]) box(scene, 0.35, 10.6, 0.35, x + a, 5.3, z + b, wood);
  for (const y of [2.5, 5]) for (const b of [-1.3, 1.3]) box(scene, 2.6, 0.2, 0.2, x, y, z + b, wood);
  box(scene, 4, 0.3, 4, x, 7.4, z, wood);
  for (const b of [-1.9, 1.9]) { box(scene, 4, 0.16, 0.14, x, 8.5, z + b, white); box(scene, 0.14, 0.16, 4, x + b, 8.5, z, white); }
  const cap = new THREE.Mesh(new THREE.ConeGeometry(3.2, 1.9, 4), shingles(0x8a7a5c));
  cap.rotation.y = Math.PI / 4;
  cap.position.set(x, 11.5, z);
  scene.add(cap);
}
function paddock(scene: THREE.Object3D, x1: number, z1: number, x2: number, z2: number) {
  const m = flat(WHITE), wide = x2 - x1, deep = z2 - z1, nx = Math.round(wide / 2.6), nz = Math.round(deep / 2.6);
  for (const z of [z1, z2]) {
    for (let i = 0; i <= nx; i++) box(scene, 0.18, 1.4, 0.18, x1 + (i * wide) / nx, 0.7, z, m);
    for (const y of [0.5, 1.15]) box(scene, wide, 0.16, 0.1, (x1 + x2) / 2, y, z, m);
  }
  for (const x of [x1, x2]) {
    for (let i = 0; i <= nz; i++) box(scene, 0.18, 1.4, 0.18, x, 0.7, z1 + (i * deep) / nz, m);
    for (const y of [0.5, 1.15]) box(scene, 0.1, 0.16, deep, x, y, (z1 + z2) / 2, m);
  }
}
/** A plain dirt oval at first; then an outside rail, a grass course inside it with a starting gate, and a stand. */
function track(scene: THREE.Object3D, stage: number) {
  const { x, z, a, r, wide } = OVAL;
  const loop = (q: number) => {
    const s = new THREE.Shape();
    s.moveTo(-a, -q);
    s.lineTo(a, -q);
    s.absarc(a, 0, q, -Math.PI / 2, Math.PI / 2, false);
    s.lineTo(-a, q);
    s.absarc(-a, 0, q, Math.PI / 2, Math.PI * 1.5, false);
    return s;
  };
  const ring = (out: number, inside: number, m: THREE.Material) => {
    const s = loop(out);
    s.holes.push(new THREE.Path(loop(inside).getPoints(40)));
    const mesh = new THREE.Mesh(new THREE.ShapeGeometry(s, 40), m);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.05, z);
    scene.add(mesh);
  };
  const white = flat(0xf6f4ea);
  const rail = (q: number) => {
    const p = loop(q).getSpacedPoints(90);
    for (let i = 0; i < p.length - 1; i++) {
      const [A, B] = [p[i]!, p[i + 1]!];
      const bar = box(scene, Math.hypot(B.x - A.x, B.y - A.y) + 0.1, 0.22, 0.16, x + (A.x + B.x) / 2, 1.1, z - (A.y + B.y) / 2, white);
      bar.rotation.y = Math.atan2(B.y - A.y, B.x - A.x);
      if (i % 2 === 0) box(scene, 0.16, 1.1, 0.16, x + A.x, 0.55, z - A.y, white);
    }
  };
  ring(r, r - wide, flat(0xb08a62));
  rail(r - wide);
  if (stage > 1) rail(r);
  if (stage > 2) {
    ring(r - wide - 0.5, r - wide - 4, flat(0x86b84f));
    rail(r - wide - 4.4);
    // The starting gate, parked across the far straight.
    const green = flat(0x2f5a44);
    for (let i = 0; i <= 5; i++) box(scene, 2.4, 2.6, 0.2, x - 6, 1.3, z - r + 0.4 + i * 0.84, white);
    box(scene, 2.8, 0.7, 4.8, x - 6, 2.9, z - r + 2.5, green);
  }
  if (stage > 3) {
    // A small covered stand across the far rail, facing the ranch.
    const front = z - r - 1.2, at = x + 8;
    for (let i = 0; i < 4; i++) box(scene, 13, 0.7 + i * 0.7, 1.2, at, (0.7 + i * 0.7) / 2, front - 0.6 - i * 1.2, i % 2 ? white : flat(0x8d9499));
    for (const side of [-6.2, 0, 6.2]) box(scene, 0.3, 6, 0.3, at + side, 3, front - 5.2, white);
    const top = box(scene, 14, 0.35, 6.4, at, 6, front - 2.8, shingles(0x35694f));
    top.rotation.x = 0.12;
  }
}
function road(scene: THREE.Object3D, points: [number, number][], wide: number, y: number) {
  const m = flat(0xc2a57c);
  for (let i = 0; i < points.length - 1; i++) {
    const [x1, z1] = points[i]!, [x2, z2] = points[i + 1]!;
    const p = new THREE.Mesh(new THREE.PlaneGeometry(Math.hypot(x2 - x1, z2 - z1), wide), m);
    p.rotation.set(-Math.PI / 2, 0, Math.atan2(z1 - z2, x2 - x1));
    p.position.set((x1 + x2) / 2, y, (z1 + z2) / 2);
    scene.add(p);
  }
}

/** Still pictures of the ranch for the phone. */
/** A building's name is a picture of that building on its own page. */
export type View = 'map' | 'gate' | 'racing' | 'breeding' | 'track' | 'vet' | 'bunkhouse' | 'office' | 'scouting';
type Spot = [number, number, number];
const VIEWS: Record<View, { fov: number; from: Spot; to: Spot }> = {
  map: { fov: 32, from: [0, 84, 104], to: [0, 0, -27] },
  gate: { fov: 30, from: [0, 3.4, 40], to: [2.4, 4.4, 0] },
  racing: { fov: 22, from: [-4, 9, 8], to: [-13.5, 4.6, -44] },
  breeding: { fov: 22, from: [6, 9, 6], to: [15, 4.6, -42] },
  vet: { fov: 22, from: [3, 8, 12], to: [12.5, 4, -26] },
  bunkhouse: { fov: 30, from: [1, 8, 15], to: [13, 3.4, -9] },
  office: { fov: 38, from: [-3, 7, 17.5], to: [14, 3, 8.5] },
  scouting: { fov: 34, from: [-7, 7.5, 31], to: [-10, 4.6, 8] },
  track: { fov: 34, from: [2, 24, -16], to: [2, 1, -62] },
};
/** The TV's camera moves: where it starts and ends, and what it looks at. Each visit takes the next one. */
const MOVES: { fov: number; from: [Spot, Spot]; to: [Spot, Spot] }[] = [
  { fov: 30, from: [[-34, 34, 52], [20, 38, 56]], to: [[-2, 0, -28], [2, 0, -30]] },
  { fov: 38, from: [[2, 8, 44], [2, 26, 14]], to: [[1, 4, -10], [0, 0, -58]] },
  { fov: 30, from: [[46, 30, 26], [28, 24, 44]], to: [[-4, 0, -32], [-6, 0, -26]] },
];

export class Ranch {
  readonly scene = new THREE.Scene();
  private cam = new THREE.PerspectiveCamera(23, W / H, 2, 1400);
  private out: { h: Horse; graze: boolean; lap: number | null; n: number }[] = [];
  /** The front office and the gate wear the stable's racing colours. */
  private paint: Paint = { roof: shingles(0x7e2b22), main: flat(0x7e2b22), trim: flat(WHITE) };
  private lots = new Map<Building, { stage: number; group: THREE.Group }>();

  constructor(late = false) {
    const { scene, paint } = this;
    scene.fog = new THREE.Fog(0x9db093, 170, 430); // the color of the near hills, so the ground runs into them
    scene.add(new THREE.HemisphereLight(0xcfe0f2, 0x6f7a48, 1.5));
    const sun = new THREE.DirectionalLight(0xffe6bd, 2.7);
    sun.position.set(-6, 7, 6);
    scene.add(sun, heavens(), grass());
    // One lane runs from the gate up to the track, and every building has a path to its front.
    road(scene, [[LANE, 90], [LANE, OVAL.z + OVAL.r - 0.3]], 4, 0.03);
    paddock(scene, ...FIELD);
    // The gate: the stable's two racing colours, one over the other.
    for (const x of [LANE - 3, LANE + 3]) { box(scene, 0.8, 5, 0.8, x, 2.5, 19, flat(WHITE)); box(scene, 1.15, 0.4, 1.15, x, 6.15, 19, paint.trim); }
    box(scene, 7.6, 1.1, 0.5, LANE, 5.4, 19, paint.main);
    box(scene, 7.6, 0.45, 0.56, LANE, 4.65, 19, paint.trim);
    const spots: Spot[] = [[-4, -76, 5], [7, -73, 5]];
    for (let i = 0; i < 50; i++) spots.push([-80 + i * 3.2 + rnd(i) * 2, -98 - rnd(i * 3) * 24, 8 + rnd(i * 7) * 6]);
    for (let i = 0; i < 24; i++) spots.push([-38 - rnd(i) * 26, -86 + i * 4.6, 8 + rnd(i * 5) * 4], [38 + rnd(i + 9) * 26, -86 + i * 4.6, 8 + rnd(i * 4) * 4]);
    // More woods behind, so there is no bare edge at the top of the map.
    for (let i = 0; i < 130; i++) spots.push([-140 + ((i * 37) % 280) + rnd(i) * 5, -122 - i * 1.5, 9 + rnd(i * 11) * 6]);
    trees(scene, spots, (late ? AUTUMN : SPRING).map((tones, i) => treeTex('oak', 1 + i * 45, tones)));
  }

  /** Puts up, changes or clears each lot to match a stable's buildings. */
  build(levels: Levels) {
    for (const b of BUILDINGS) {
      const stage = stageOf(b, levels[b]), old = this.lots.get(b);
      if (old?.stage === stage) continue;
      if (old) { this.scene.remove(old.group); disposeScene(old.group); }
      const group = stage ? raise(b, stage, this.paint) : new THREE.Group();
      this.scene.add(group);
      this.lots.set(b, { stage, group });
    }
  }

  show(main: string, trim: string, who: Resident[]) {
    this.paint.roof.color.set(main);
    this.paint.main.color.set(main);
    this.paint.trim.color.set(trim);
    for (const { h } of this.out) this.scene.remove(h.group);
    let grown = 0, small = 0, laps = 0;
    this.out = who.flatMap(({ look, foal, works }, n) => {
      const lap = works ? laps++ : null;
      const spot = works ? [0, 0, 0] as const : foal ? FOALS[small++] : SPOTS[grown++];
      if (!spot || (lap ?? 0) > 3) return [];
      const h = new Horse({ ...look, rider: works, silk: [main, trim, 'halves'], cap: main, cloth: [main, trim], seed: n * 2.3 + 1 });
      const big = foal ? 0.9 : 1.6;
      h.group.scale.setScalar(big);
      h.group.position.set(spot[0], 0, spot[1]);
      h.group.rotation.y = spot[2];
      this.scene.add(h.group);
      return [{ h, graze: !foal && !works && !!(spot as unknown as (typeof SPOTS)[number])[3], lap, n }];
    });
  }

  /** Moves everyone to where they are `t` seconds in. */
  pose(t: number) {
    const { x, z, a, r, wide } = OVAL, q = r - wide / 2, round = 4 * a + 2 * Math.PI * q;
    for (const { h, graze, lap, n } of this.out) {
      if (lap === null) {
        const down = 0.5 + 0.5 * Math.sin(t * 0.35 - 1.2 + n);
        h.pose(graze ? { gallop: 0, t, graze: Math.min(1, Math.max(0, down * 1.6 - 0.3)) } : { gallop: 0, t, look: Math.sin(t * 0.7 + n * 2) });
        continue;
      }
      // Round the oval to the left, as American horses go, starting on the near straight.
      let u = (t * 7 + 13 + lap * round * 0.27) % round;
      const put = (px: number, pz: number, turn: number) => { h.group.position.set(x + px, 0, z + pz); h.group.rotation.y = turn; };
      if (u < 2 * a) put(u - a, q, 0);
      else if ((u -= 2 * a) < Math.PI * q) put(a + Math.sin(u / q) * q, Math.cos(u / q) * q, u / q);
      else if ((u -= Math.PI * q) < 2 * a) put(a - u, -q, Math.PI);
      else { u = (u - 2 * a) / q; put(-a - Math.sin(u) * q, -Math.cos(u) * q, Math.PI + u); }
      h.pose({ gallop: 1, phase: (t * 1.7 + lap * 0.3) % 1, t });
    }
  }
  private shoot(retro: Retro, fov: number, from: Spot, to: Spot) {
    this.cam.fov = fov;
    this.cam.updateProjectionMatrix();
    this.cam.position.set(...from);
    this.cam.lookAt(...to);
    retro.draw(this.scene, this.cam, true);
  }
  /** A still picture. */
  still(retro: Retro, view: View) {
    const { fov, from, to } = VIEWS[view];
    this.pose(0);
    this.cam.aspect = retro.w / retro.h;
    // The map keeps its framing at the bottom and shows more woods above on a taller picture.
    if (view === 'map') { const h = retro.w * 1.27; this.cam.aspect = retro.w / h; this.cam.setViewOffset(retro.w, h, 0, h - retro.h, retro.w, retro.h); } else this.cam.clearViewOffset();
    this.shoot(retro, fov, from, to);
  }
  /** The TV's view: `along` runs from 0 to 1 through camera move number `move`. */
  film(retro: Retro, t: number, move: number, along: number) {
    const { fov, from, to } = MOVES[move % MOVES.length]!, k = 0.5 - Math.cos(Math.PI * along) / 2, ease = (along + k) / 2;
    const at = ([a, b]: [Spot, Spot]) => a.map((n, i) => n + (b[i]! - n) * ease) as Spot;
    this.pose(t);
    this.cam.aspect = retro.w / retro.h;
    this.shoot(retro, fov, at(from), at(to));
  }
  dispose() {
    disposeScene(this.scene);
  }
}
