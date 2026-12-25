// Two scenes seen from the ground: a ranch's pasture with its barn behind, and the sale ring.
import * as THREE from 'three';
import { Horse, type HorseLook } from './horse';
import { box, canvasTex, disposeScene, flat, H, rnd, speckle, treeTex, trees, W, type Retro } from './kit';

export const SPRING: [string, string, string][] = [['#33561f', '#4b7a2f', '#79a548'], ['#3b5c22', '#5a8233', '#8bb354'], ['#2c4a24', '#477038', '#6b9a4a']];
export const AUTUMN: [string, string, string][] = [['#6d3a17', '#a55a22', '#d08a35'], ['#7a5a1c', '#b3872b', '#dcb84f'], ['#3b4a20', '#6d7430', '#a19a45']];

/** A clear sky with two lines of hills, on the inside of a drum. */
export function heavens([top, middle, low] = ['#6f9fcb', '#bcd2de', '#efe3c8'] as string[], hills = ['#93a69f', '#6d8a62']): THREE.Mesh {
  const tex = canvasTex(1024, 256, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h);
    for (const [at, c] of [[0, top], [0.5, middle], [0.72, low], [1, low]] as [number, string][]) sky.addColorStop(at, c);
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,.55)';
    for (let i = 0; i < 26; i++) g.fillRect(Math.floor(rnd(i) * w), 70 + Math.floor(rnd(i * 3) * 80), 40 + rnd(i * 5) * 120, 2 + rnd(i * 7) * 3);
    for (const [c, y, tall] of [[hills[0], 194, 40], [hills[1], 204, 30]] as [string, number, number][]) {
      g.fillStyle = c;
      for (let x = 0; x < w; x += 2) {
        const a = (x / w) * Math.PI * 2;
        const top = y - tall * (0.4 + 0.3 * Math.sin(a * 5 + y) + 0.2 * Math.sin(a * 11 + 1) + 0.1 * Math.sin(a * 23));
        g.fillRect(x, top, 2, h - top);
      }
    }
  });
  const m = new THREE.Mesh(new THREE.CylinderGeometry(620, 620, 420, 48, 1, true), new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false }));
  m.position.y = 120;
  return m;
}

export function grass(): THREE.Mesh {
  const g = new THREE.Mesh(new THREE.PlaneGeometry(700, 500), new THREE.MeshLambertMaterial({ map: canvasTex(128, 128, (c, w, h) => speckle(c, w, h, '#5c8a3c', ['#527f35', '#69984a', '#4b7630', '#75a352'], 2200, 3, 2), [90, 64]) }));
  g.rotation.x = -Math.PI / 2;
  g.position.z = -150;
  return g;
}
const boards = (base: string, tones: string[], seam: string) => new THREE.MeshLambertMaterial({ map: canvasTex(64, 64, (c, w, h) => { speckle(c, w, h, base, tones, 260, 2, 9); c.fillStyle = seam; for (let x = 0; x < w; x += 8) c.fillRect(x, 0, 1, h); }, [5, 1]) });
export const barnRed = () => boards('#7e2b22', ['#74261e', '#893228', '#6b221a'], 'rgba(40,10,8,.45)');
export const barnWhite = () => boards('#d9d6ca', ['#cfccbf', '#e4e1d6', '#c6c2b4'], 'rgba(60,60,50,.35)');

/** Behind a horse: the red racing barn, or the white breeding barn. */
export function pasture(barn: 'red' | 'white', late = false): THREE.Scene {
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xd9d8cc, 40, 260);
  scene.add(new THREE.HemisphereLight(0xcfe0f2, 0x6f7a48, 1.5));
  const sun = new THREE.DirectionalLight(0xffe0ac, 2.9);
  sun.position.set(-6, 6, 5);
  scene.add(sun);
  scene.add(heavens());
  scene.add(grass());
  const trim = flat(0xf2efe6);
  const fence = (z: number, x1: number, x2: number) => { for (let x = x1; x <= x2; x += 2.6) box(scene, 0.13, 1.35, 0.13, x, 0.67, z, trim); for (const y of [0.45, 0.85, 1.22]) box(scene, x2 - x1, 0.11, 0.06, (x1 + x2) / 2, y, z, trim); };
  fence(-7.5, -40, 44);
  fence(-26, -60, 60);
  // Barn
  const wall = barn === 'white' ? barnWhite() : barnRed(), slate = flat(barn === 'white' ? 0x2f5a44 : 0x4c5257);
  const bx = 11, bz = -34;
  box(scene, 22, 5.4, 11, bx, 2.7, bz, wall);
  const roof = new THREE.Shape();
  roof.moveTo(-6.4, 0);
  roof.lineTo(-3.8, 3);
  roof.lineTo(0, 4.5);
  roof.lineTo(3.8, 3);
  roof.lineTo(6.4, 0);
  const rg = new THREE.ExtrudeGeometry(roof, { depth: 23.4, bevelEnabled: false });
  const rm = new THREE.Mesh(rg, slate);
  rm.rotation.y = Math.PI / 2;
  rm.position.set(bx - 11.7, 5.3, bz);
  scene.add(rm);
  for (let i = 0; i < 5; i++) { const x = bx - 8.4 + i * 4.2; box(scene, 2.2, 3, 0.2, x, 1.5, bz + 5.55, trim); box(scene, 1.9, 1.3, 0.25, x, 2.2, bz + 5.6, flat(0x1b1512)); box(scene, 1.9, 1.2, 0.25, x, 0.75, bz + 5.6, wall); }
  box(scene, 1.8, 2.4, 1.8, bx, 10.4, bz, trim);
  box(scene, 2.4, 0.4, 2.4, bx, 11.7, bz, slate);
  const T = (late ? AUTUMN : SPRING).map((tones, i) => treeTex('oak', 1 + i * 45, tones));
  const spots: [number, number, number][] = [];
  for (let i = 0; i < 60; i++) spots.push([-110 + i * 4 + rnd(i) * 3, -74 - rnd(i * 3) * 40, 10 + rnd(i * 7) * 7]);
  spots.push([-17, -30, 13], [30, -24, 12], [-25, -42, 12]);
  trees(scene, spots, T);
  return scene;
}

/** The training track just after sunrise. */
export function morning(): THREE.Scene {
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xeecfa6, 14, 120);
  scene.add(new THREE.HemisphereLight(0xbfc9da, 0x7a6450, 1.3));
  const sun = new THREE.DirectionalLight(0xffc27a, 3);
  sun.position.set(-8, 3.4, 4);
  scene.add(sun, heavens(['#7c93b8', '#e3b795', '#f5d9ae'], ['#a79a94', '#7d8468']), grass());
  const dirt = new THREE.Mesh(new THREE.PlaneGeometry(200, 14), new THREE.MeshLambertMaterial({ map: canvasTex(64, 64, (c, w, h) => speckle(c, w, h, '#a98660', ['#9c7a55', '#b5936c', '#94724e'], 700, 3, 2), [12, 12]) }));
  dirt.rotation.x = -Math.PI / 2;
  dirt.position.y = 0.02;
  scene.add(dirt);
  const rail = flat(0xf6f1e4);
  for (let x = -60; x < 60; x += 2.6) box(scene, 0.1, 1.1, 0.1, x, 0.55, -6, rail);
  box(scene, 130, 0.12, 0.12, 0, 1.12, -6, rail);
  trees(scene, Array.from({ length: 40 }, (_, i): [number, number, number] => [-80 + i * 4.3, -60 - rnd(i) * 20, 9 + rnd(i * 7) * 6]), SPRING.map((tones, i) => treeTex('oak', 1 + i * 45, tones)));
  return scene;
}

/** A strip of people in hats and shirts, seen from the front. */
export function crowd(x: number, y: number, z: number): THREE.Mesh {
  const people = canvasTex(256, 64, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    for (let i = 0; i < 17; i++) {
      const x = i * 15 + rnd(i) * 4, y = 8 + rnd(i * 3) * 5;
      g.fillStyle = ['#7a3a34', '#e6dcc4', '#3f5d7a', '#c79a4a', '#5d6b3c', '#8a94a0'][Math.floor(rnd(i * 7) * 6)]!;
      g.fillRect(x - 5, y + 9, 13, 55);
      g.fillStyle = ['#e0ae84', '#b97c4f', '#8a5636', '#f1c9a5'][Math.floor(rnd(i * 11) * 4)]!;
      g.fillRect(x - 1, y, 6, 9);
      g.fillStyle = ['#2b1d14', '#d9c79a', '#f4f0e4', '#5a3a1e'][Math.floor(rnd(i * 5) * 4)]!;
      g.fillRect(x - 2, y - 3, 8, 4);
      if (rnd(i) > 0.5) g.fillRect(x - 5, y, 14, 2);
    }
  });
  const c = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 1.7), new THREE.MeshLambertMaterial({ map: people, alphaTest: 0.5 }));
  c.position.set(x, y, z);
  return c;
}

/** The sale ring: sand under an open sky, with the bidders in the shade of a striped awning behind it. */
export function ring(): THREE.Scene {
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xd9d8cc, 40, 260);
  scene.add(new THREE.HemisphereLight(0xcfe0f2, 0x8a7a58, 1.5));
  const sun = new THREE.DirectionalLight(0xffe0ac, 2.9);
  sun.position.set(-5, 6, 7);
  scene.add(sun, heavens(), grass());
  const sand = new THREE.Mesh(new THREE.CircleGeometry(6.2, 40), new THREE.MeshLambertMaterial({ map: canvasTex(128, 128, (g, w, h) => speckle(g, w, h, '#cbb084', ['#bfa377', '#d6bd93', '#b99b6e', '#dcc6a0'], 1700, 3, 2), [3, 3]) }));
  sand.rotation.x = -Math.PI / 2;
  sand.position.y = 0.03;
  scene.add(sand);
  // The rail goes round the back half only, so it never crosses the horse.
  const white = flat(0xf2efe6), green = flat(0x2f5a44);
  for (const y of [0.6, 1.1]) { const r = new THREE.Mesh(new THREE.TorusGeometry(6.2, 0.055, 5, 40, Math.PI), white); r.rotation.x = -Math.PI / 2; r.position.y = y; scene.add(r); }
  for (let i = 0; i <= 14; i++) { const a = (i / 14) * Math.PI; box(scene, 0.11, 1.15, 0.11, Math.cos(a) * 6.2, 0.57, -Math.sin(a) * 6.2, white); }
  // A stand of three steps, its back wall, and the awning over it.
  const planks = boards('#a5794c', ['#997044', '#b18557', '#8f6840'], 'rgba(60,30,10,.4)');
  for (let i = 0; i < 3; i++) box(scene, 26, 0.55 + i * 0.5, 1.3, 0, (0.55 + i * 0.5) / 2, -9 - i * 1.3, planks);
  box(scene, 26, 4.6, 0.2, 0, 2.3, -12.6, barnWhite());
  for (let x = -13; x <= 13; x += 5.2) box(scene, 0.2, 4.3, 0.2, x, 2.15, -8, white);
  const stripes = canvasTex(64, 16, (g, w, h) => { g.fillStyle = '#f2ead6'; g.fillRect(0, 0, w, h); g.fillStyle = '#2f6b4c'; g.fillRect(0, 0, w / 2, h); }, [15, 1]);
  const cloth = new THREE.MeshLambertMaterial({ map: stripes, side: THREE.DoubleSide });
  const roof = new THREE.Mesh(new THREE.PlaneGeometry(27, 5.4), cloth);
  roof.rotation.x = -Math.PI / 2 + 0.24;
  roof.position.set(0, 4.95, -10.2);
  const skirt = new THREE.Mesh(new THREE.PlaneGeometry(27, 0.6), cloth);
  skirt.position.set(0, 4.05, -7.55);
  scene.add(roof, skirt);
  for (let row = 0; row < 3; row++) for (const x of [-8.6, 0, 8.6]) scene.add(crowd(x + row * 0.35, 1.2 + row * 0.5, -8.9 - row * 1.3));
  // The auctioneer's box
  box(scene, 2.4, 1.5, 1.2, -5.2, 0.75, -7.2, green);
  box(scene, 2.7, 0.12, 1.4, -5.2, 1.55, -7.2, white);
  const T = SPRING.map((tones, i) => treeTex('oak', 1 + i * 45, tones));
  trees(scene, Array.from({ length: 50 }, (_, i): [number, number, number] => [-90 + i * 3.8, -40 - rnd(i) * 40, 10 + rnd(i * 7) * 7]), T);
  return scene;
}

/** The sale ring, with one horse in it. */
export class SaleScene {
  private scene = ring();
  private cam = new THREE.PerspectiveCamera(27, W / H, 0.1, 80);
  private horse: Horse | null = null;
  show(look: HorseLook | null, young = false) {
    if (this.horse) this.scene.remove(this.horse.group);
    this.horse = look && new Horse({ ...look, rider: false, seed: 2 });
    if (!this.horse) return;
    if (young) this.horse.group.scale.setScalar(0.94);
    this.scene.add(this.horse.group);
  }
  /** `side` slides the picture so the horse stands clear of a panel: 0 is the middle. */
  draw(retro: Retro, t: number, side = 1) {
    if (this.horse) {
      this.horse.group.rotation.y = -0.42 + Math.sin(t * 0.26) * 0.5;
      this.horse.pose({ gallop: 0, t, look: Math.sin(t * 0.5) });
    }
    this.cam.position.set(side + Math.sin(t * 0.13) * 0.4, 1.75, 8.3);
    this.cam.lookAt(0.98 * side, 1.02, 0);
    retro.draw(this.scene, this.cam);
  }
  dispose() {
    disposeScene(this.scene);
  }
}
