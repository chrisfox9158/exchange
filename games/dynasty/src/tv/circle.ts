// The Winner's Circle: the horse, the jockey up, the trainer at its head and the owner beside it.
// The same place, empty of horses, is where owners line up in the lobby.
import * as THREE from 'three';
import type { Weather } from '../engine/weather';
import { Horse, type HorseLook } from './horse';
import { Human, type Figure, type Stance } from './human';
import { box, canvasTex, disposeScene, flat, H, rnd, speckle, treeTex, trees, W, type Retro } from './kit';
import { crowd, grass, heavens, SPRING } from './yard';

export interface Winner {
  horse: HorseLook;
  jockey: Figure;
  /** Horses from little-known barns come alone with their jockey and a groom. */
  trainer: Figure;
  owner: Figure | null;
  /** What the board says: the horse, then the race. */
  sign: [string, string];
  /** Whose name hangs under it. */
  sponsor?: string | undefined;
  /** The classics and the Championship: roses over the withers, and a cup. */
  grand: boolean;
  weather: Weather;
}

const SKIES: Record<Weather, { sky: string[]; hills: string[]; sun: number; light: number; ground: number; fog: number }> = {
  clear: { sky: ['#6f9fcb', '#bcd2de', '#efe3c8'], hills: ['#93a69f', '#6d8a62'], sun: 2.9, light: 0xffe0ac, ground: 1.5, fog: 0xd9d8cc },
  overcast: { sky: ['#8c98a2', '#b3bcc1', '#cfd2cd'], hills: ['#8d9b96', '#66795f'], sun: 1.2, light: 0xe8ecef, ground: 2.1, fog: 0xc6cac8 },
  fog: { sky: ['#b9c0c2', '#cdd2d1', '#d8dbd6'], hills: ['#c0c7c4', '#a9b4a9'], sun: 1, light: 0xf0efe6, ground: 2.1, fog: 0xd0d4d0 },
  light: { sky: ['#6d7a86', '#98a4ab', '#b9c0bf'], hills: ['#7f8d8a', '#566a53'], sun: 1, light: 0xdde4ea, ground: 1.9, fog: 0xaab3b4 },
  heavy: { sky: ['#4c5862', '#737f87', '#949d9f'], hills: ['#66736f', '#43563f'], sun: 0.8, light: 0xd2dce4, ground: 1.7, fog: 0x8b9698 },
};

/** The board over the hedge. */
const board = (top: string, under: string) => canvasTex(512, 112, (g, w, h) => {
  g.fillStyle = '#1d4a36';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = '#d8b65a';
  g.lineWidth = 5;
  g.strokeRect(7, 7, w - 14, h - 14);
  g.textAlign = 'center';
  g.fillStyle = '#f4ecd6';
  g.font = '700 50px "Barlow Condensed", sans-serif';
  g.fillText(top, w / 2, 56, w - 50);
  g.fillStyle = '#e5c56c';
  g.font = '600 31px "Barlow Condensed", sans-serif';
  g.fillText(under, w / 2, 92, w - 50);
});

const leaves = (flowers: string[]) => canvasTex(128, 64, (g, w, h) => {
  speckle(g, w, h, '#2f5a2b', ['#264b23', '#3d6d35', '#4a7f3f', '#1f3f1d'], 900, 4, 4);
  flowers.forEach((c, k) => { for (let i = 0; i < 16; i++) { g.fillStyle = c; g.fillRect(Math.floor(rnd(i + k * 40) * w), Math.floor(rnd(i * 3 + k * 7) * h * 0.8), 8, 8); } });
}, [1, 1]);

export class CircleScene {
  private scene = new THREE.Scene();
  private cam = new THREE.PerspectiveCamera(24, W / H, 0.1, 900);
  private cast = new THREE.Group();
  private horse: Horse | null = null;
  private people: { who: Human; how: Stance; turn: number }[] = [];
  private flash: THREE.Sprite[] = [];
  private rain: THREE.LineSegments | null = null;

  constructor(readonly weather: Weather, sign: [string, string], sponsor?: string) {
    const { scene } = this, k = SKIES[weather];
    scene.fog = new THREE.Fog(k.fog, weather === 'fog' ? 9 : 40, weather === 'fog' ? 60 : 260);
    scene.add(new THREE.HemisphereLight(0xcfe0f2, 0x7a7458, k.ground));
    const sun = new THREE.DirectionalLight(k.light, k.sun);
    sun.position.set(-4, 6, 8);
    scene.add(sun, heavens(k.sky, k.hills), grass(), this.cast);
    // Brick underfoot, ringed in white stone.
    const wet = weather === 'light' || weather === 'heavy';
    const brick = canvasTex(64, 64, (g) => {
      g.fillStyle = wet ? '#6e4337' : '#94604c';
      g.fillRect(0, 0, 64, 64);
      for (let y = 0; y < 8; y++) for (let x = -1; x < 5; x++) { const v = rnd(x * 7 + y * 13); g.fillStyle = v > 0.6 ? 'rgba(255,220,190,.10)' : v > 0.3 ? 'rgba(60,20,10,.12)' : 'rgba(0,0,0,0)'; g.fillRect(x * 16 + (y % 2) * 8, y * 8, 16, 8); g.fillStyle = 'rgba(40,20,14,.38)'; g.fillRect(x * 16 + (y % 2) * 8, y * 8 + 7, 16, 1); g.fillRect(x * 16 + (y % 2) * 8, y * 8, 1, 8); }
    }, [9, 9]);
    const disc = (r: number, y: number, m: THREE.Material) => { const c = new THREE.Mesh(new THREE.CircleGeometry(r, 48), m); c.rotation.x = -Math.PI / 2; c.position.y = y; scene.add(c); };
    disc(5.9, 0.02, flat(0xe4ddca));
    disc(5.6, 0.03, new THREE.MeshLambertMaterial({ map: brick }));
    // A horseshoe of clipped hedge with flowers in front of it.
    const hedge = new THREE.MeshLambertMaterial({ map: leaves([]) }), bed = new THREE.MeshLambertMaterial({ map: leaves(['#d8344a', '#f4f0e2', '#e9b52f', '#d8344a']) });
    const arc = (r: number, tall: number, deep: number, m: THREE.Material) => { for (let i = 0; i < 26; i++) { const a = Math.PI * (0.02 + (i / 25) * 0.96), b = box(scene, (Math.PI * r) / 24, tall, deep, Math.cos(a) * r, tall / 2, -Math.sin(a) * r * 0.86, m); b.rotation.y = Math.PI / 2 + a; } };
    arc(6.7, 1.05, 0.7, hedge);
    arc(6.1, 0.4, 0.5, bed);
    // The board on its two posts, and the crowd leaning on a white rail behind.
    const white = flat(0xf2efe6);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 1.18), new THREE.MeshLambertMaterial({ map: board(...sign), emissive: 0xffffff, emissiveMap: board(...sign), emissiveIntensity: 0.4 }));
    face.position.set(0, 3.5, -6.3);
    scene.add(face);
    box(scene, 5.6, 1.36, 0.12, 0, 3.5, -6.4, white);
    for (const x of [-2.5, 2.5]) box(scene, 0.16, 4.2, 0.16, x, 2.1, -6.44, white);
    // The winner's sponsor, painted on two cloths under the board.
    if (sponsor) for (const x of [-1.55, 1.55]) {
      const cloth = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 0.4), new THREE.MeshLambertMaterial({ map: canvasTex(384, 88, (g, w, h) => {
        g.fillStyle = '#f1ead6';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#7d2233';
        g.fillRect(0, 0, w, 7);
        g.fillRect(0, h - 7, w, 7);
        g.textAlign = 'center';
        g.font = '700 50px "Barlow Condensed", sans-serif';
        g.fillText(sponsor, w / 2, 61, w - 24);
      }) }));
      cloth.position.set(x, 2.52, -6.3);
      scene.add(cloth);
    }
    if (weather !== 'heavy') for (let i = -2; i <= 2; i++) scene.add(crowd(i * 8.2, 1.35, -9.4 - Math.abs(i) * 0.4));
    for (const y of [0.7, 1.15]) box(scene, 44, 0.09, 0.09, 0, y, -8.6, white);
    for (let x = -21; x <= 21; x += 2.1) box(scene, 0.1, 1.2, 0.1, x, 0.6, -8.6, white);
    // The stands, far enough back to be a shape.
    const seats = new THREE.MeshLambertMaterial({ map: canvasTex(128, 64, (g, w, h) => { speckle(g, w, h, '#8a8f92', ['#7a3a34', '#e6dcc4', '#3f5d7a', '#c79a4a', '#5d6b3c', '#4f565c'], 1500, 2, 2); g.fillStyle = 'rgba(30,34,38,.5)'; for (let y = 0; y < h; y += 10) g.fillRect(0, y, w, 2); }, [4, 1]) });
    box(scene, 64, 8, 5, -14, 4, -44, seats).rotation.x = -0.24;
    box(scene, 70, 0.5, 11, -14, 11.2, -45, flat(0x35543f));
    for (let i = 0; i < 9; i++) box(scene, 0.4, 11, 0.4, -46 + i * 8, 5.5, -41, white);
    trees(scene, Array.from({ length: 34 }, (_, i): [number, number, number] => [22 + (i % 17) * 5 + rnd(i) * 3, -34 - rnd(i * 3) * 26, 9 + rnd(i * 7) * 6]).concat(Array.from({ length: 10 }, (_, i): [number, number, number] => [-60 - i * 5, -34 - rnd(i) * 20, 10 + rnd(i * 7) * 6])), SPRING.map((tones, i) => treeTex('oak', 1 + i * 45, tones)), wet ? 0.7 : weather === 'clear' ? 1 : 0.85);
    // Flashbulbs in the crowd
    const pop = canvasTex(32, 32, (g) => { const r = g.createRadialGradient(16, 16, 1, 16, 16, 15); r.addColorStop(0, '#ffffff'); r.addColorStop(0.3, 'rgba(255,255,255,.8)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 32, 32); });
    for (let i = 0; i < 5; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: pop, transparent: true, fog: false, depthWrite: false })); s.visible = false; this.flash.push(s); scene.add(s); }
    if (wet) {
      const p: number[] = [], n = weather === 'heavy' ? 900 : 380;
      for (let i = 0; i < n; i++) { const x = (rnd(i) - 0.5) * 16, y = rnd(i * 3) * 6, z = 5 - rnd(i * 7) * 12; p.push(x, y, z, x - 0.03, y + 0.24, z); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      this.rain = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xdfe8ee, transparent: true, opacity: 0.45 }));
      scene.add(this.rain);
    }
  }

  private clear() {
    this.scene.remove(this.cast);
    disposeScene(this.cast);
    this.scene.add((this.cast = new THREE.Group()));
    this.horse = null;
    this.people = [];
  }
  private stand(f: Figure, how: Stance, x: number, z: number, faces: number, turn = 0) {
    const who = new Human(f, this.people.length + 1);
    who.group.position.set(x, 0.03, z);
    who.group.rotation.y = faces;
    const m = new THREE.Mesh(new THREE.CircleGeometry(0.34, 14), new THREE.MeshBasicMaterial({ color: 0x120b06, transparent: true, opacity: this.weather === 'clear' ? 0.34 : 0.2, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    m.scale.y = 0.6;
    m.position.set(x + 0.06, 0.045, z - 0.06);
    this.cast.add(m, who.group);
    this.people.push({ who, how, turn });
    return who;
  }

  /** The winner and its people. */
  crown(w: Winner) {
    this.clear();
    const horse = (this.horse = new Horse({ ...w.horse, rider: false, saddled: true }));
    horse.shade(this.weather === 'clear' ? 1 : 0.5);
    const mount = new THREE.Group();
    mount.add(horse.group);
    mount.rotation.y = -0.2;
    mount.position.set(-0.1, 0.03, -0.35);
    this.cast.add(mount);
    const up = new Human(w.jockey, 5);
    up.group.rotation.y = Math.PI / 2;
    up.group.position.set(-0.06, 0.82, 0);
    mount.add(up.group);
    this.people.push({ who: up, how: 'ride', turn: -0.75 });
    // A light racing saddle under the jockey
    const leather = flat(0x33200f);
    const seat = box(mount, 0.44, 0.07, 0.3, -0.06, 1.585, 0, leather);
    seat.rotation.z = 0.05;
    if (w.grand) this.roses(mount);
    const lead = this.stand(w.trainer, 'lead', 1.92, 0.28, -0.55, -0.1);
    lead.group.rotation.y = -0.42;
    if (w.owner) this.stand(w.owner, 'stand', -1.62, 0.95, 0.24, 0.1);
    if (w.grand && w.owner) this.cup(1.2, 0.9);
  }
  /** A blanket of roses across the withers. */
  private roses(to: THREE.Object3D) {
    const map = canvasTex(64, 64, (g) => { speckle(g, 64, 64, '#2d5a2b', ['#24491f', '#3b6c33'], 300, 3, 3); for (let i = 0; i < 120; i++) { const x = rnd(i) * 62, y = rnd(i * 3) * 62; g.fillStyle = i % 3 ? '#c8162c' : '#e23a4c'; g.fillRect(x, y, 5, 5); g.fillStyle = '#8c0d1e'; g.fillRect(x + 2, y + 2, 2, 2); } }, [1, 3]);
    const sheet = new THREE.PlaneGeometry(1, 1, 3, 16), p = sheet.attributes.position!;
    for (let i = 0; i < p.count; i++) {
      const along = p.getX(i), a = p.getY(i) * 3.5, drop = Math.max(0, Math.abs(a) - 1.2);
      p.setXYZ(i, 0.42 + along * 0.3 + drop * 0.05, 1.3 + Math.cos(Math.min(1.45, Math.abs(a))) * 0.36 - drop * 0.62, Math.sign(a) * (Math.sin(Math.min(1.45, Math.abs(a))) * 0.3 + 0.015));
    }
    sheet.computeVertexNormals();
    to.add(new THREE.Mesh(sheet, new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide })));
  }
  /** The cup, on a table in green baize. */
  private cup(x: number, z: number) {
    box(this.cast, 0.4, 0.78, 0.36, x, 0.42, z, flat(0x1d4a36));
    box(this.cast, 0.46, 0.04, 0.42, x, 0.82, z, flat(0xe9e2cf));
    const gold = new THREE.MeshPhongMaterial({ color: 0xd9a92c, specular: 0xfff0b0, shininess: 60, emissive: 0x3a2808 });
    const shape = [[0.001, 0], [0.11, 0], [0.11, 0.05], [0.04, 0.08], [0.03, 0.17], [0.09, 0.22], [0.14, 0.33], [0.15, 0.46], [0.13, 0.46], [0.001, 0.4]].map(([r, y]) => new THREE.Vector2(r, y));
    const cup = new THREE.Mesh(new THREE.LatheGeometry(shape, 14), gold);
    cup.position.set(x, 0.84, z);
    this.cast.add(cup);
    for (const s of [-1, 1]) { const ear = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.014, 5, 12), gold); ear.position.set(x + s * 0.17, 1.17, z); this.cast.add(ear); }
  }

  /** Everyone at the table, side by side. Whoever just changed something waves. */
  line(all: Figure[], greets = -1) {
    this.clear();
    const gap = Math.min(1, 5.6 / Math.max(1, all.length - 1));
    const calm: Stance[] = ['stand', 'hips', 'fold', 'stand', 'hips'];
    all.forEach((f, i) => { const x = (i - (all.length - 1) / 2) * gap; this.stand(f, i === greets ? 'wave' : calm[i % calm.length]!, x, 0.5 - Math.abs(x) * 0.05, -x * 0.06); });
  }
  /** The greeting is over. */
  calm() {
    for (const p of this.people) if (p.how === 'wave') p.how = 'stand';
  }
  /** Where each of the line stands across the picture, 0 to 1. */
  spots(): number[] {
    this.cam.updateMatrixWorld();
    return this.people.map(({ who }) => (new THREE.Vector3(who.group.position.x, 0, who.group.position.z).project(this.cam).x + 1) / 2);
  }

  /** `clear` slides the whole picture so nobody stands behind a panel, as shares of its width and height. */
  draw(retro: Retro, t: number, clear: [x: number, y: number] = [0, 0]) {
    this.horse?.pose({ gallop: 0, t, look: Math.sin(t * 0.5) * 0.7 });
    for (const p of this.people) p.who.pose(p.how === 'stand' && this.horse && Math.sin(t * 0.37) > 0.3 ? 'clap' : p.how, t, p.turn);
    this.flash.forEach((s, i) => {
      const beat = t * 1.6 + i * 0.77, on = this.horse && beat % 1 < 0.07 && rnd(Math.floor(beat) * 3 + i * 17) > 0.45;
      s.visible = !!on;
      if (on) { const n = Math.floor(beat) + i * 31; s.position.set((rnd(n) - 0.5) * 13, 1.7 + rnd(n * 3) * 0.3, -9.2); s.scale.setScalar(0.35 + rnd(n * 5) * 0.3); }
    });
    if (this.rain) this.rain.position.y = -((t * 9) % 1.6);
    const sway = Math.sin(t * 0.16);
    if (this.horse) {
      this.cam.fov = 29;
      this.cam.position.set(sway * 0.5, 1.72, 9.1);
      this.cam.lookAt(sway * 0.1, 1.5, 0);
    } else {
      this.cam.fov = 27;
      this.cam.position.set(sway * 0.2, 1.55, 7.9);
      this.cam.lookAt(0, 0.95, 0);
    }
    this.cam.setViewOffset(W, H, clear[0] * W, clear[1] * H, W, H); // this also updates the projection
    retro.draw(this.scene, this.cam);
  }
  dispose() {
    disposeScene(this.scene);
  }
}
