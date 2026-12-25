// A stable's whole ranch from above: the racing barn, the breeding barn, the training track, the
// office, the paddock and the front gate. The TV visits each stable's in turn, and the phone's map
// is a picture of this same scene.
import * as THREE from 'three';
import { Horse, type HorseLook } from './horse';
import { box, canvasTex, disposeScene, flat, H, rnd, treeTex, trees, W, type Retro } from './kit';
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
const SPOTS: [number, number, number, boolean][] = [[-13, 3, 0.5, true], [-5, 7, 2.6, false], [-18, 8.5, -0.3, false], [-9, -2.5, 0.2, true], [-1.5, 0, -2.7, false], [-19, -1.5, -0.4, true]];
const FOALS: [number, number, number][] = [[-9.5, 9.8, 0.1], [-2.5, 10.5, 2.8], [-15.5, 11, -0.2]];
/** The training track: its middle, half the length of its straights, its outer turn and its width. */
const OVAL = { x: 0, z: -58, a: 13, r: 13.5, wide: 5 };

/** Rows of shingles, in greys that a roof's own colour shows through. */
const shingles = (color: THREE.ColorRepresentation) => new THREE.MeshLambertMaterial({ color, map: canvasTex(32, 32, (g) => { for (let y = 0; y < 8; y++) for (let x = -1; x < 5; x++) { const v = 205 + Math.floor(rnd(x * 7 + y * 13) * 50); g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x * 8 + (y % 2) * 4, y * 4, 8, 4); g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(x * 8 + (y % 2) * 4, y * 4 + 3, 8, 1); } }, [0.22, 0.22]) });

/** `z` is where the front wall stands, so a path can run right up to the doors. */
function building(scene: THREE.Object3D, x: number, z: number, [long, deep, tall]: [number, number, number], wall: THREE.Material, roof: THREE.Material, door: THREE.Material, office = false) {
  const g = new THREE.Group(), white = flat(WHITE), dark = flat(0x1b1512), front = deep / 2;
  box(g, long, tall, deep, 0, tall / 2, 0, wall);
  // A barn has a two-slope roof and the office a plain one. Either way the ends are wall, set in under the eaves.
  const rise = deep * (office ? 0.42 : 0.4), end = new THREE.Shape(), slopes: [number, number][] = office ? [[front, 0], [0, rise]] : [[front, 0], [front * 0.62, deep * 0.27], [0, rise]];
  end.moveTo(-front, 0);
  for (const [a, b] of slopes) end.lineTo(-a, b);
  for (const [a, b] of [...slopes].reverse().slice(1)) end.lineTo(a, b);
  const gable = new THREE.Mesh(new THREE.ExtrudeGeometry(end, { depth: long, bevelEnabled: false }), wall);
  gable.rotation.y = Math.PI / 2;
  gable.position.set(-long / 2, tall - 0.18, 0);
  g.add(gable);
  const eaves = slopes.map(([a, b], i): [number, number] => (i ? [a, b] : [a + 0.7, b - (0.7 * slopes[1]![1]) / (front - slopes[1]![0])]));
  for (const side of [1, -1]) for (let i = 0; i + 1 < eaves.length; i++) {
    const [a1, b1] = eaves[i]!, [a2, b2] = eaves[i + 1]!, slab = Math.hypot(a2 - a1, b2 - b1);
    const m = box(g, long + 1.4, 0.3, slab + 0.15, 0, tall + (b1 + b2) / 2 + 0.2, (side * (a1 + a2)) / 2, roof);
    m.rotation.x = side * Math.atan2(b2 - b1, a1 - a2);
    const uv = m.geometry.attributes.uv!;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * (long + 1.4), uv.getY(k) * slab);
  }
  const hole = (at: number, y: number, w: number, h: number) => { box(g, w + 0.4, h + 0.4, 0.2, at, y, front + 0.05, white); box(g, w, h, 0.25, at, y, front + 0.1, dark); };
  if (office) {
    for (const at of [-long * 0.3, long * 0.3]) hole(at, 1.8, 1.5, 1.3);
    box(g, 1.9, 2.8, 0.2, 0, 1.4, front + 0.05, white);
    box(g, 1.4, 2.5, 0.25, 0, 1.25, front + 0.1, door);
    box(g, 1, 2.4, 1, long * 0.3, tall + rise * 0.8, -front * 0.4, flat(0x8a4a38));
  } else {
    const doors = Math.floor(long / 4);
    for (let i = 0; i < doors; i++) {
      const at = -long / 2 + ((i + 0.5) * long) / doors;
      box(g, 2.2, 3, 0.2, at, 1.5, front + 0.05, white);
      box(g, 1.8, 1.3, 0.25, at, 2.1, front + 0.1, dark);
      box(g, 1.8, 1.2, 0.3, at, 0.75, front + 0.1, door);
    }
    // The little louvred vent on the ridge, with a hipped cap.
    box(g, 1.3, 1.3, 1.3, 0, tall + rise + 0.5, 0, white);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(1.35, 0.9, 4), roof);
    cap.rotation.y = Math.PI / 4;
    cap.position.set(0, tall + rise + 1.55, 0);
    g.add(cap);
  }
  g.position.set(x, 0, z - front);
  scene.add(g);
}
function paddock(scene: THREE.Scene, x1: number, z1: number, x2: number, z2: number) {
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
function track(scene: THREE.Scene) {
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
  const dirt = loop(r);
  dirt.holes.push(new THREE.Path(loop(r - wide).getPoints(40)));
  const m = new THREE.Mesh(new THREE.ShapeGeometry(dirt, 40), flat(0xb08a62));
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, 0.05, z);
  scene.add(m);
  const rail = flat(0xf6f4ea);
  for (const q of [r, r - wide]) {
    const p = loop(q).getSpacedPoints(90);
    for (let i = 0; i < p.length - 1; i++) {
      const [A, B] = [p[i]!, p[i + 1]!];
      const bar = box(scene, Math.hypot(B.x - A.x, B.y - A.y) + 0.1, 0.22, 0.16, x + (A.x + B.x) / 2, 1.1, z - (A.y + B.y) / 2, rail);
      bar.rotation.y = Math.atan2(B.y - A.y, B.x - A.x);
      if (i % 2 === 0) box(scene, 0.16, 1.1, 0.16, x + A.x, 0.55, z - A.y, rail);
    }
  }
}
function road(scene: THREE.Scene, points: [number, number][], wide: number, y: number) {
  const m = flat(0xc2a57c);
  for (let i = 0; i < points.length - 1; i++) {
    const [x1, z1] = points[i]!, [x2, z2] = points[i + 1]!;
    const p = new THREE.Mesh(new THREE.PlaneGeometry(Math.hypot(x2 - x1, z2 - z1), wide), m);
    p.rotation.set(-Math.PI / 2, 0, Math.atan2(z1 - z2, x2 - x1));
    p.position.set((x1 + x2) / 2, y, (z1 + z2) / 2);
    scene.add(p);
  }
}

/** The places on the map, and how the phone's pictures of them are framed. */
export type View = 'map' | 'tv' | 'gate' | 'office';
const VIEWS: Record<View, { fov: number; from: [number, number, number]; to: [number, number, number] }> = {
  map: { fov: 33, from: [1, 62, 82], to: [-1, 0, -21] },
  tv: { fov: 23, from: [8, 44, 86], to: [0, 0, -21] },
  gate: { fov: 30, from: [6, 3.4, 40], to: [8.4, 4.4, 0] },
  office: { fov: 34, from: [7, 3.4, 15.5], to: [12.6, 3, 0] },
};

export class Ranch {
  readonly scene = new THREE.Scene();
  private cam = new THREE.PerspectiveCamera(23, W / H, 2, 1400);
  private out: { h: Horse; graze: boolean; lap: number | null; n: number }[] = [];
  /** The office and the gate wear the stable's racing colours. */
  private livery = shingles(0x7e2b22);
  private livery2 = flat(0x7e2b22);
  private gate = flat(0x7e2b22);
  private sign = flat(WHITE);

  constructor(late = false) {
    const { scene } = this;
    scene.fog = new THREE.Fog(0xd9d8cc, 150, 420);
    scene.add(new THREE.HemisphereLight(0xcfe0f2, 0x6f7a48, 1.5));
    const sun = new THREE.DirectionalLight(0xffe6bd, 2.7);
    sun.position.set(-6, 7, 6);
    scene.add(sun, heavens(), grass());
    track(scene);
    // One lane runs from the gate up to the track, with a path along each building's front.
    building(scene, -13, -13, [19, 10, 4.6], barnRed(), shingles(0x6b7379), flat(0x7e2b22));
    building(scene, 17.2, -13, [12, 8.5, 4], barnWhite(), shingles(0x35694f), flat(0x2f5a44));
    building(scene, 16, 7, [8, 6, 3.2], barnWhite(), this.livery, this.livery2, true);
    paddock(scene, -23, -7, 3, 12.5);
    road(scene, [[8, 60], [8, OVAL.z + OVAL.r - 0.3]], 4, 0.03);
    road(scene, [[-22.5, -11.4], [23.2, -11.4]], 3.4, 0.05);
    road(scene, [[8, 8.6], [20, 8.6]], 3.2, 0.05);
    // The gate: the stable's two racing colours, one over the other.
    for (const x of [5, 11]) { box(scene, 0.8, 5, 0.8, x, 2.5, 17, flat(WHITE)); box(scene, 1.15, 0.4, 1.15, x, 6.15, 17, this.sign); }
    box(scene, 7.6, 1.1, 0.5, 8, 5.4, 17, this.gate);
    box(scene, 7.6, 0.45, 0.56, 8, 4.65, 17, this.sign);
    const spots: [number, number, number][] = [[25, 8, 8], [-5, -60, 6], [6, -56, 5], [-26, 14, 9]];
    for (let i = 0; i < 46; i++) spots.push([-70 + i * 3.2 + rnd(i) * 2, -84 - rnd(i * 3) * 26, 8 + rnd(i * 7) * 6]);
    for (let i = 0; i < 16; i++) spots.push([-31 - rnd(i) * 20, -62 + i * 5, 8 + rnd(i * 5) * 4], [31 + rnd(i + 9) * 20, -62 + i * 5, 8 + rnd(i * 4) * 4]);
    // More woods behind, so there is no bare edge at the top of the map.
    for (let i = 0; i < 110; i++) spots.push([-120 + ((i * 37) % 240) + rnd(i) * 5, -112 - i * 1.5, 9 + rnd(i * 11) * 6]);
    trees(scene, spots, (late ? AUTUMN : SPRING).map((tones, i) => treeTex('oak', 1 + i * 45, tones)));
  }

  show(main: string, trim: string, who: Resident[]) {
    for (const m of [this.livery, this.livery2, this.gate]) m.color.set(main);
    this.sign.color.set(trim);
    for (const { h } of this.out) this.scene.remove(h.group);
    let grown = 0, small = 0, laps = 0;
    this.out = who.flatMap(({ look, foal, works }, n) => {
      const lap = works ? laps++ : null;
      const spot = works ? [0, 0, 0] as const : foal ? FOALS[small++] : SPOTS[grown++];
      if (!spot || (lap ?? 0) > 3) return [];
      const h = new Horse({ ...look, rider: works, silk: [main, trim, 'halves'], cap: main, cloth: [main, trim], seed: n * 2.3 + 1 });
      const big = foal ? 0.85 : 1.5;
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
  draw(retro: Retro, t: number, view: View = 'tv', drift = view === 'tv') {
    const { fov, from, to } = VIEWS[view];
    this.pose(t);
    this.cam.fov = fov;
    this.cam.aspect = retro.w / retro.h;
    // The map keeps its framing at the bottom and shows more woods above on a taller picture.
    if (view === 'map') { const h = retro.w * 1.27; this.cam.aspect = retro.w / h; this.cam.setViewOffset(retro.w, h, 0, h - retro.h, retro.w, retro.h); } else this.cam.clearViewOffset();
    this.cam.updateProjectionMatrix();
    this.cam.position.set(from[0] + (drift ? Math.sin(t * 0.1) * 5 : 0), from[1], from[2]);
    this.cam.lookAt(...to);
    retro.draw(this.scene, this.cam, true);
  }
  dispose() {
    disposeScene(this.scene);
  }
}
