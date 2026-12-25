// The two places a stable spends its time between races: its own pasture, and the sale ring.
import * as THREE from 'three';
import { Horse, type HorseLook } from './horse';
import { box, canvasTex, disposeScene, flat, H, rnd, speckle, treeTex, trees, W, type Retro } from './kit';

const SPRING: [string, string, string][] = [['#33561f', '#4b7a2f', '#79a548'], ['#3b5c22', '#5a8233', '#8bb354'], ['#2c4a24', '#477038', '#6b9a4a']];
const AUTUMN: [string, string, string][] = [['#6d3a17', '#a55a22', '#d08a35'], ['#7a5a1c', '#b3872b', '#dcb84f'], ['#3b4a20', '#6d7430', '#a19a45']];

/** A clear sky with two lines of hills, on the inside of a drum. */
function heavens(): THREE.Mesh {
  const tex = canvasTex(1024, 256, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h);
    for (const [at, c] of [[0, '#6f9fcb'], [0.5, '#bcd2de'], [0.72, '#efe3c8'], [1, '#efe3c8']] as [number, string][]) sky.addColorStop(at, c);
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,.55)';
    for (let i = 0; i < 26; i++) g.fillRect(Math.floor(rnd(i) * w), 70 + Math.floor(rnd(i * 3) * 80), 40 + rnd(i * 5) * 120, 2 + rnd(i * 7) * 3);
    for (const [c, y, tall] of [['#93a69f', 194, 40], ['#6d8a62', 204, 30]] as [string, number, number][]) {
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

function pasture(late: boolean): THREE.Scene {
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xd9d8cc, 40, 260);
  scene.add(new THREE.HemisphereLight(0xcfe0f2, 0x6f7a48, 1.5));
  const sun = new THREE.DirectionalLight(0xffe0ac, 2.9);
  sun.position.set(-6, 6, 5);
  scene.add(sun);
  scene.add(heavens());
  const g = new THREE.Mesh(new THREE.PlaneGeometry(700, 500), new THREE.MeshLambertMaterial({ map: canvasTex(128, 128, (c, w, h) => speckle(c, w, h, '#5c8a3c', ['#527f35', '#69984a', '#4b7630', '#75a352'], 2200, 3, 2), [90, 64]) }));
  g.rotation.x = -Math.PI / 2;
  g.position.z = -150;
  scene.add(g);
  const white = flat(0xf2efe6);
  const fence = (z: number, x1: number, x2: number) => { for (let x = x1; x <= x2; x += 2.6) box(scene, 0.13, 1.35, 0.13, x, 0.67, z, white); for (const y of [0.45, 0.85, 1.22]) box(scene, x2 - x1, 0.11, 0.06, (x1 + x2) / 2, y, z, white); };
  fence(-7.5, -40, 44);
  fence(-26, -60, 60);
  // Barn
  const red = new THREE.MeshLambertMaterial({ map: canvasTex(64, 64, (c, w, h) => { speckle(c, w, h, '#7e2b22', ['#74261e', '#893228', '#6b221a'], 260, 2, 9); c.fillStyle = 'rgba(40,10,8,.45)'; for (let x = 0; x < w; x += 8) c.fillRect(x, 0, 1, h); }, [5, 1]) });
  const bx = 11, bz = -34;
  box(scene, 22, 5.4, 11, bx, 2.7, bz, red);
  const roof = new THREE.Shape();
  roof.moveTo(-6.4, 0);
  roof.lineTo(-3.8, 3);
  roof.lineTo(0, 4.5);
  roof.lineTo(3.8, 3);
  roof.lineTo(6.4, 0);
  const rg = new THREE.ExtrudeGeometry(roof, { depth: 23.4, bevelEnabled: false });
  const rm = new THREE.Mesh(rg, flat(0x4c5257));
  rm.rotation.y = Math.PI / 2;
  rm.position.set(bx - 11.7, 5.3, bz);
  scene.add(rm);
  for (let i = 0; i < 5; i++) { const x = bx - 8.4 + i * 4.2; box(scene, 2.2, 3, 0.2, x, 1.5, bz + 5.55, white); box(scene, 1.9, 1.3, 0.25, x, 2.2, bz + 5.6, flat(0x1b1512)); box(scene, 1.9, 1.2, 0.25, x, 0.75, bz + 5.6, red); }
  box(scene, 1.8, 2.4, 1.8, bx, 10.4, bz, white);
  box(scene, 2.4, 0.4, 2.4, bx, 11.7, bz, flat(0x4c5257));
  const T = (late ? AUTUMN : SPRING).map((tones, i) => treeTex('oak', 1 + i * 45, tones));
  const spots: [number, number, number][] = [];
  for (let i = 0; i < 60; i++) spots.push([-110 + i * 4 + rnd(i) * 3, -74 - rnd(i * 3) * 40, 10 + rnd(i * 7) * 7]);
  spots.push([-17, -30, 13], [30, -24, 12], [-25, -42, 12]);
  trees(scene, spots, T);
  return scene;
}

function ring(): THREE.Scene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x07101f);
  scene.fog = new THREE.Fog(0x07101f, 14, 34);
  scene.add(new THREE.HemisphereLight(0x8fa6c8, 0x4a3524, 0.9));
  const spot = (x: number, y: number, z: number, i: number, c = 0xffe9c4) => { const s = new THREE.SpotLight(c, i, 40, 0.5, 0.6, 1.2); s.position.set(x, y, z); s.target.position.set(0, 0.6, 0); scene.add(s, s.target); };
  spot(-4, 8.5, 6, 74);
  spot(5, 8.5, 5, 50);
  spot(0, 9, -5, 60, 0xbfd4ff);
  const sand = new THREE.Mesh(new THREE.CircleGeometry(5.4, 40), new THREE.MeshLambertMaterial({ map: canvasTex(128, 128, (g, w, h) => speckle(g, w, h, '#a07c52', ['#93704a', '#ad895d', '#8a6843', '#b59468'], 1700, 3, 2), [3, 3]) }));
  sand.rotation.x = -Math.PI / 2;
  scene.add(sand);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), flat(0x1d1712));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.02;
  scene.add(floor);
  // Ring rail, back half only, so it never crosses the horse
  const brass = new THREE.MeshPhongMaterial({ color: 0xb98a2f, shininess: 60, specular: 0xffe0a0 });
  for (const y of [0.55, 1.05]) { const r = new THREE.Mesh(new THREE.TorusGeometry(5.5, 0.045, 5, 40, Math.PI), brass); r.rotation.x = -Math.PI / 2; r.position.y = y; scene.add(r); }
  for (let i = 0; i <= 14; i++) { const a = (i / 14) * Math.PI; box(scene, 0.07, 1.1, 0.07, Math.cos(a) * 5.5, 0.55, -Math.sin(a) * 5.5, brass); }
  // Panelled wall and curtain
  const wood = canvasTex(64, 64, (g, w, h) => { speckle(g, w, h, '#4a2f1c', ['#43290f', '#533621', '#3d2616'], 300, 2, 14); g.fillStyle = '#2a190e'; g.fillRect(0, 0, 3, 64); g.fillRect(0, 0, 64, 3); g.fillStyle = '#6b4a2f'; g.fillRect(3, 3, 2, 61); g.fillRect(3, 3, 61, 1); }, [16, 2]);
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(34, 4), new THREE.MeshLambertMaterial({ map: wood }));
  wall.position.set(0, 2, -9);
  scene.add(wall);
  const cur = new THREE.PlaneGeometry(34, 7, 150, 1), cp = cur.attributes.position!;
  for (let i = 0; i < cp.count; i++) cp.setZ(i, Math.sin(cp.getX(i) * 5.2) * 0.16 + Math.sin(cp.getX(i) * 2.1) * 0.08);
  cur.computeVertexNormals();
  const curtain = new THREE.Mesh(cur, flat(0x1c3a72));
  curtain.position.set(0, 7.4, -8.8);
  scene.add(curtain);
  box(scene, 34, 0.18, 0.2, 0, 4, -8.8, brass);
  // The bidders, in shadow behind the rail
  const crowd = canvasTex(256, 64, (g, w, h) => { g.clearRect(0, 0, w, h); for (let r = 0; r < 2; r++) for (let i = 0; i < 17; i++) { const x = i * 15 + r * 7 + rnd(i + r * 40) * 4, y = 12 + r * 14 + rnd(i * 3 + r) * 4; g.fillStyle = ['#26262c', '#33303a', '#2b3a4e', '#4a3b2f', '#3f2a2c'][Math.floor(rnd(i * 7 + r) * 5)]!; g.fillRect(x - 5, y + 8, 12, 50); g.fillStyle = '#8a6650'; g.fillRect(x - 1, y, 6, 8); g.fillStyle = ['#201814', '#5b4a35', '#c9bfa8', '#2f2018'][Math.floor(rnd(i * 5 + r) * 4)]!; g.fillRect(x - 2, y - 2, 8, 3); if (rnd(i + r) > 0.6) g.fillRect(x - 5, y, 14, 1); } }, [1, 1]);
  for (const x of [-8, 0, 8]) { const c = new THREE.Mesh(new THREE.PlaneGeometry(8, 2.1), new THREE.MeshLambertMaterial({ map: crowd, alphaTest: 0.5 })); c.position.set(x, 1.1, -7.6 + Math.abs(x) * 0.02); scene.add(c); }
  return scene;
}

/** A horse at home. */
export interface Resident {
  look: HorseLook;
  foal: boolean;
}
/** Where residents stand: x, z, heading, and whether they keep their heads down. */
const SPOTS: [number, number, number, boolean][] = [[1.5, -2.2, 0.35, true], [-2.6, -3.4, -0.5, false], [6.5, -14, -0.4, false], [-8, -15, 2.6, true], [1.4, -16, 0.2, true], [-3.4, -19, 0.4, false]];
const FOALS: [number, number, number][] = [[-0.5, -0.8, -0.25], [3.4, -4.6, 2.7]];

/** One stable's horses out in the field. */
export class RanchScene {
  private scene: THREE.Scene;
  private cam = new THREE.PerspectiveCamera(28, W / H, 0.1, 1400);
  private out: { h: Horse; graze: boolean; n: number }[] = [];
  constructor(late = false) {
    this.scene = pasture(late);
  }
  show(who: Resident[]) {
    for (const { h } of this.out) this.scene.remove(h.group);
    let grown = 0, small = 0;
    this.out = who.flatMap(({ look, foal }, n) => {
      const spot = foal ? FOALS[small++] : SPOTS[grown++];
      if (!spot) return [];
      const h = new Horse({ ...look, rider: false, seed: n * 2.3 + 1 });
      h.group.position.set(spot[0], 0, spot[1]);
      h.group.rotation.y = spot[2];
      if (foal) h.group.scale.set(0.56, 0.64, 0.56);
      this.scene.add(h.group);
      return [{ h, graze: !foal && !!spot[3], n }];
    });
  }
  draw(retro: Retro, t: number) {
    for (const { h, graze, n } of this.out) {
      const down = 0.5 + 0.5 * Math.sin(t * 0.35 - 1.2 + n);
      h.pose(graze ? { gallop: 0, t, graze: Math.min(1, Math.max(0, down * 1.6 - 0.3)) } : { gallop: 0, t, look: Math.sin(t * 0.7 + n * 2) });
    }
    this.cam.position.set(-1.2 + Math.sin(t * 0.12) * 0.7, 2.0, 11.5);
    this.cam.lookAt(0.2, 0.85, -3);
    retro.draw(this.scene, this.cam);
  }
  dispose() {
    disposeScene(this.scene);
  }
}

/** The sale ring, with one horse under the lights. */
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
