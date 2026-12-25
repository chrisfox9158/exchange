// Portraits of people, drawn from the same 3D figures as the Winner's Circle, and the turning figure
// a phone shows while its player picks an owner. Phones load this file only when they need a face.
import * as THREE from 'three';
import { Human, type Figure } from './human';
import { canvasTex, disposeScene, Retro, rnd } from './kit';

/** A head for lists, a body to compare clothes, or the whole figure. */
export type View = 'head' | 'body' | 'full';
const VIEWS: Record<View, [middle: number, tall: number]> = { head: [1.6, 0.6], body: [1.27, 1.2], full: [0.93, 2.02] };
const SIZE = 104;

function lit(back: string): THREE.Scene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(back);
  scene.add(new THREE.HemisphereLight(0xdde8f2, 0x8a8260, 1.7));
  const sun = new THREE.DirectionalLight(0xffe6bc, 2.7);
  sun.position.set(-3, 5, 7);
  scene.add(sun);
  return scene;
}

let booth: { canvas: HTMLCanvasElement; retro: Retro; cam: THREE.PerspectiveCamera } | null = null;
/** One portrait, as a picture address. */
function shoot(f: Figure, view: View): string {
  if (!booth) {
    const canvas = document.createElement('canvas');
    booth = { canvas, retro: new Retro(canvas, SIZE, SIZE), cam: new THREE.PerspectiveCamera(10, 1, 0.1, 40) };
  }
  const scene = lit(f.role === 'jockey' ? '#9cbf96' : f.role === 'trainer' ? '#d3bd8c' : '#a9c0d2'), who = new Human(f, 1), [middle, tall] = VIEWS[view], small = f.role === 'jockey' ? 0.92 : 1, { cam } = booth;
  who.group.rotation.y = view === 'head' ? 0.3 : 0.22;
  who.pose('stand', 0.4, view === 'head' ? -0.12 : -0.08);
  scene.add(who.group);
  const far = (tall * small) / 2 / Math.tan((cam.fov * Math.PI) / 360);
  cam.position.set(0, middle * small + 0.04, far);
  cam.lookAt(0, middle * small, 0);
  booth.retro.draw(scene, cam);
  disposeScene(scene);
  return booth.canvas.toDataURL();
}

const queue: (() => void)[] = [];
/** A few portraits each frame, so a long list never makes the screen stutter. */
function work() {
  const from = performance.now();
  while (queue.length && performance.now() - from < 9) queue.shift()!();
  if (queue.length) requestAnimationFrame(work);
}
export function portrait(f: Figure, view: View): Promise<string> {
  return new Promise((yes, no) => {
    queue.push(() => { try { yes(shoot(f, view)); } catch (e) { no(e as Error); } });
    if (queue.length === 1) requestAnimationFrame(work);
  });
}

/** The owner on the phone, turned with a finger. */
export class Mirror {
  private scene = lit('#a8c4d6');
  private cam = new THREE.PerspectiveCamera(17, 1, 0.1, 60);
  private retro: Retro;
  private who: Human | null = null;
  private raf = 0;
  private waves = 0;
  turn = 0.25;
  constructor(canvas: HTMLCanvasElement, w: number, h: number) {
    this.retro = new Retro(canvas, w, h);
    this.cam.aspect = w / h;
    this.cam.position.set(0, 1.35, 7.6);
    this.cam.lookAt(0, 0.98, 0);
    this.cam.updateProjectionMatrix();
    const brick = canvasTex(64, 64, (g) => {
      g.fillStyle = '#94604c';
      g.fillRect(0, 0, 64, 64);
      for (let y = 0; y < 8; y++) for (let x = -1; x < 5; x++) { g.fillStyle = rnd(x * 7 + y * 13) > 0.5 ? 'rgba(255,220,190,.10)' : 'rgba(60,20,10,.12)'; g.fillRect(x * 16 + (y % 2) * 8, y * 8, 16, 8); g.fillStyle = 'rgba(40,20,14,.35)'; g.fillRect(x * 16 + (y % 2) * 8, y * 8 + 7, 16, 1); g.fillRect(x * 16 + (y % 2) * 8, y * 8, 1, 8); }
    }, [7, 7]);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(5, 40), new THREE.MeshLambertMaterial({ map: brick }));
    floor.rotation.x = -Math.PI / 2;
    const leaf = canvasTex(128, 64, (g) => { g.fillStyle = '#2f5a2b'; g.fillRect(0, 0, 128, 64); for (let i = 0; i < 900; i++) { g.fillStyle = ['#264b23', '#3d6d35', '#4a7f3f', '#1f3f1d'][i % 4]!; g.fillRect(rnd(i) * 128, rnd(i * 3) * 64, 4, 4); } }, [6, 1]);
    const hedge = new THREE.Mesh(new THREE.PlaneGeometry(14, 1.5), new THREE.MeshLambertMaterial({ map: leaf }));
    hedge.position.set(0, 0.75, -4);
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.4, 16), new THREE.MeshBasicMaterial({ color: 0x120b06, transparent: true, opacity: 0.3 }));
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(0.05, 0.01, -0.05);
    this.scene.add(floor, hedge, shadow);
    const run = (ms: number) => {
      this.raf = requestAnimationFrame(run);
      if (!this.who) return;
      const t = ms / 1000;
      this.who.group.rotation.y = this.turn;
      this.who.pose(t < this.waves ? 'wave' : 'stand', t);
      this.retro.draw(this.scene, this.cam);
    };
    this.raf = requestAnimationFrame(run);
  }
  show(f: Figure, hello = false) {
    if (this.who) { this.scene.remove(this.who.group); disposeScene(this.who.group); }
    this.who = new Human(f, 1);
    this.scene.add(this.who.group);
    if (hello) this.waves = performance.now() / 1000 + 1.6;
  }
  dispose() {
    cancelAnimationFrame(this.raf);
    disposeScene(this.scene);
    this.retro.dispose();
  }
}
