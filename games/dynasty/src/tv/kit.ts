// Shared pieces for every TV scene: pixel textures, cut-out trees, and the low-resolution pass
// that gives the picture its 32-bit look.
import * as THREE from 'three';
import { rnd } from './steady';

export { rnd };

/** The picture is drawn this small, then blown up. */
export const W = 640;
export const H = 360;
export type Pen = CanvasRenderingContext2D;


export function canvasTex(w: number, h: number, draw: (g: Pen, w: number, h: number) => void, repeat?: [number, number]): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(...repeat);
  }
  return t;
}

export function speckle(g: Pen, w: number, h: number, base: string, cols: string[], n: number, sw = 1, sh = 1) {
  g.fillStyle = base;
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) {
    g.fillStyle = cols[Math.floor(rnd(i * 3.1) * cols.length)]!;
    g.fillRect(Math.floor(rnd(i) * w), Math.floor(rnd(i * 1.7 + 5) * h), Math.ceil(rnd(i * 2.3) * sw), Math.ceil(rnd(i * 2.9) * sh));
  }
}

// --- Trees, as cut-out sprites ------------------------------------------------------

export type TreeKind = 'oak' | 'pine' | 'palm' | 'bare' | 'poplar' | 'blossom' | 'cypress';
type Tones = [dark: string, mid: string, light: string];

export function treeTex(kind: TreeKind, seed: number, [dark, mid, light]: Tones): THREE.CanvasTexture {
  const R = (i: number) => rnd(seed * 7.7 + i);
  return canvasTex(64, 80, (g) => {
    const px = (x: number, y: number, s: number, c: string) => {
      g.fillStyle = c;
      g.fillRect(Math.round(x), Math.round(y), Math.ceil(s), Math.ceil(s));
    };
    const line = (x0: number, y0: number, x1: number, y1: number, w: number, c: string) => {
      const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0));
      for (let i = 0; i <= n; i++) px(x0 + ((x1 - x0) * i) / n - w / 2, y0 + ((y1 - y0) * i) / n, w, c);
    };
    if (kind === 'pine' || kind === 'cypress') {
      const wide = kind === 'pine' ? 20 : 7;
      line(32, 66, 32, 80, 4, '#33261b');
      for (let i = 0; i < 620; i++) {
        const y = 4 + R(i) * 66;
        const f = (y - 2) / 68;
        const tier = kind === 'pine' ? 0.55 + 0.45 * ((y / 9) % 1) : Math.min(1, 1.5 * f + 0.08) ** 0.7 * (f > 0.85 ? 0.85 : 1);
        const x = 32 + (R(i * 3) - 0.5) * 2 * wide * (kind === 'pine' ? f : 1) * tier;
        px(x, y, 2 + R(i * 5) * 2, i % 7 === 0 ? light : x > 33 ? dark : mid);
      }
    } else if (kind === 'palm') {
      for (let y = 22; y < 80; y++) px(31 + Math.sin(y * 0.03 + seed) * 2.5, y, 3, y % 4 < 2 ? '#7a6347' : '#5d4a35');
      const cx = 32 + Math.sin(22 * 0.03 + seed) * 2.5;
      for (let k = 0; k < 11; k++) {
        const a = (k / 11) * Math.PI * 2 + R(k) * 0.3;
        for (let i = 0; i < 22; i++) {
          const f = i / 22;
          px(cx + Math.cos(a) * f * 25, 21 + Math.sin(a) * f * 13 + f * f * 15 - 3, 3.4 - f * 1.6, k % 3 === 0 ? light : k % 3 === 1 ? mid : dark);
        }
      }
    } else if (kind === 'bare') {
      const branch = (x: number, y: number, a: number, len: number, w: number, k: number) => {
        const x1 = x + Math.cos(a) * len;
        const y1 = y + Math.sin(a) * len;
        line(x, y, x1, y1, w, k % 3 ? mid : dark);
        if (len > 4) for (const d of [-0.5, 0.42]) branch(x1, y1, a + d + (R(k * 13 + d * 9) - 0.5) * 0.5, len * 0.74, Math.max(1, w * 0.62), k * 2 + (d > 0 ? 1 : 0));
      };
      branch(32, 80, -Math.PI / 2, 21, 4.5, 1);
    } else {
      const poplar = kind === 'poplar';
      line(32, 50, 32, 80, 5, '#3a2c20');
      for (const [c, off, n, r] of [[dark, 0, 170, 6], [mid, -3, 140, 4], [light, -6, kind === 'blossom' ? 130 : 80, 2]] as [string, number, number, number][])
        for (let i = 0; i < n; i++) {
          const a = R(i * 2.2 + r) * 6.28;
          const d = Math.sqrt(R(i * 4.1 + r));
          const s = 2 + R(i + r) * r;
          px(32 + Math.cos(a) * d * (poplar ? 12 : 24) - s / 2 + off * 0.5, (poplar ? 38 : 32) + Math.sin(a) * d * (poplar ? 34 : 23) - s / 2 + off, s, c);
        }
    }
  });
}

/** Stands trees at [x, z, height], sharing the pictures out between them. Each is two crossed cards. */
export function trees(scene: THREE.Object3D, spots: [number, number, number][], texs: THREE.Texture[], tint = 1) {
  texs.forEach((map, k) => {
    const mine = spots.filter((_, i) => i % texs.length === k);
    const geo = new THREE.PlaneGeometry(0.8, 1);
    geo.translate(0, 0.49, 0);
    const mesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide, color: new THREE.Color(tint, tint, tint) }), mine.length * 2);
    const o = new THREE.Object3D();
    mine.forEach(([x, z, s], i) => {
      for (const j of [0, 1]) {
        o.position.set(x, 0, z);
        o.rotation.y = (j * Math.PI) / 2 + rnd(i) * 0.6;
        o.scale.setScalar(s);
        o.updateMatrix();
        mesh.setMatrixAt(i * 2 + j, o.matrix);
      }
    });
    mesh.frustumCulled = false;
    scene.add(mesh);
  });
}

export const flat = (c: THREE.ColorRepresentation) => new THREE.MeshLambertMaterial({ color: c });

export function box(scene: THREE.Object3D, w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  scene.add(m);
  return m;
}

/** Draws a scene small, then enlarges it with 5-bit colour and an ordered dither, as the consoles did. */
export class Retro {
  private r: THREE.WebGLRenderer;
  private rt: THREE.WebGLRenderTarget;
  /** Twice the size and averaged down, so a thin fence seen from far off doesn't break into dashes. */
  private soft: THREE.WebGLRenderTarget | null = null;
  private screen: THREE.ShaderMaterial;
  private static target = (w: number, h: number, filter: THREE.MagnificationTextureFilter = THREE.NearestFilter) => new THREE.WebGLRenderTarget(w, h, { minFilter: filter, magFilter: filter, stencilBuffer: true, type: THREE.HalfFloatType });
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private post = new THREE.Scene();

  constructor(canvas: HTMLCanvasElement, readonly w = W, readonly h = H) {
    this.rt = Retro.target(w, h);
    this.r = new THREE.WebGLRenderer({ canvas, antialias: false, stencil: true, preserveDrawingBuffer: true });
    this.r.setPixelRatio(1);
    this.r.setSize(w, h, false);
    this.r.outputColorSpace = THREE.LinearSRGBColorSpace;
    const fragmentShader = `uniform sampler2D t; varying vec2 v;
      float b2(vec2 a){ a = floor(a); return fract(a.x / 2. + a.y * a.y * .75); }
      float b4(vec2 a){ return b2(.5 * a) * .25 + b2(a); }
      void main(){ vec3 c = texture2D(t, v).rgb; c = c / (1. + .18 * c); c = pow(clamp(c, 0., 1.), vec3(1. / 2.2));
        c = floor(c * 31. + b4(gl_FragCoord.xy)) / 31.; gl_FragColor = vec4(c, 1.); }`;
    const vertexShader = 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }';
    this.screen = new THREE.ShaderMaterial({ uniforms: { t: { value: null } }, vertexShader, fragmentShader });
    this.post.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.screen));
  }

  draw(scene: THREE.Scene, cam: THREE.Camera, smooth = false) {
    const rt = smooth ? (this.soft ??= Retro.target(this.w * 2, this.h * 2, THREE.LinearFilter)) : this.rt;
    this.screen.uniforms.t!.value = rt.texture;
    this.r.setRenderTarget(rt);
    this.r.clear();
    this.r.render(scene, cam);
    this.r.setRenderTarget(null);
    this.r.render(this.post, this.cam);
  }

  dispose() {
    this.rt.dispose();
    this.soft?.dispose();
    this.r.dispose();
  }
}

/** Frees everything a scene put on the graphics card. */
export function disposeScene(scene: THREE.Object3D) {
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    m.geometry?.dispose();
    for (const mat of [m.material].flat()) {
      if (!mat) continue;
      (mat as THREE.MeshBasicMaterial).map?.dispose();
      mat.dispose();
    }
  });
}
