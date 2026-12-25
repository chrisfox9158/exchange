// A thoroughbred and jockey, rebuilt every frame from a small sagittal skeleton. Proportions and
// leg positions were checked against photographs of racehorses standing and at the gallop.
// Plain JavaScript on purpose: it is a sculpture in numbers, and horse.d.ts types the way in.
// Units are metres. +x is the way the horse faces, +y up, +z the horse's right.
import * as THREE from 'three';

const D = Math.PI / 180;
const mix = (a, b, t) => a + (b - a) * t;
const clamp01 = (t) => Math.min(1, Math.max(0, t));
const smooth = (t) => t * t * (3 - 2 * t);

/** Periodic Catmull-Rom through [phase, value] keys, phase in 0..1. */
function track(keys) {
  return (p) => {
    p = ((p % 1) + 1) % 1;
    const n = keys.length;
    let i = n - 1;
    for (let k = 0; k < n; k++) if (keys[k][0] <= p) i = k;
    const at = (j) => { const w = Math.floor(j / n); const k = keys[((j % n) + n) % n]; return [k[0] + w, k[1]]; };
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const h = p2[0] - p1[0], t = (p - p1[0]) / h;
    const m1 = ((p2[1] - p0[1]) / (p2[0] - p0[0])) * h, m2 = ((p3[1] - p1[1]) / (p3[0] - p1[0])) * h;
    const t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * p1[1] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2[1] + (t3 - t2) * m2;
  };
}

// Joint angles through one stride, in degrees. Phase 0 is that leg's touchdown.
// Segment angles are measured from straight down, positive forward.
const FORE = {
  arm: track([[0, 36], [0.1, 8], [0.22, -30], [0.34, -34], [0.48, 4], [0.62, 48], [0.76, 62], [0.9, 52]]),
  knee: track([[0, 0], [0.1, 0], [0.22, 2], [0.34, 62], [0.48, 112], [0.62, 96], [0.76, 42], [0.9, 4]]),
  fet: track([[0, 14], [0.1, 58], [0.22, 18], [0.34, -52], [0.48, -70], [0.62, -58], [0.76, -28], [0.9, 2]]),
};
const HIND = {
  thigh: track([[0, 56], [0.1, 32], [0.22, 2], [0.34, -8], [0.48, 14], [0.62, 46], [0.76, 66], [0.9, 66]]),
  gask: track([[0, -8], [0.1, -34], [0.22, -54], [0.34, -70], [0.48, -79], [0.62, -68], [0.76, -44], [0.9, -14]]),
  can: track([[0, 30], [0.1, 4], [0.22, -36], [0.34, -46], [0.48, -14], [0.62, 16], [0.76, 38], [0.9, 44]]),
  fet: track([[0, 16], [0.1, 56], [0.22, 20], [0.34, -46], [0.48, -66], [0.62, -54], [0.76, -24], [0.9, 4]]),
};
const STAND = { arm: 2, knee: 0, ffet: 34, thigh: 20, gask: -41, can: -2, hfet: 34 };
// Footfalls of a transverse gallop on the left lead: right hind, left hind, right fore, left fore, then the float.
const BEAT = { hr: 0.0, hl: 0.13, fr: 0.34, fl: 0.48 };

export const COATS = {
  bay: { body: '#5d3520', low: '#1a110d', mane: '#140d0a', belly: '#6a4129' },
  darkbay: { body: '#3d2215', low: '#120c0a', mane: '#0d0908', belly: '#4a2c1b' },
  chestnut: { body: '#7d4524', low: '#6f3b1d', mane: '#b58550', belly: '#8a5533' },
  black: { body: '#211b1a', low: '#0f0c0c', mane: '#0a0808', belly: '#2b2321' },
  grey: { body: '#9a9a9b', low: '#4b4a4c', mane: '#5b5a5d', belly: '#b3b2b1' },
  liver: { body: '#57291a', low: '#43200f', mane: '#5a2c17', belly: '#683824' },
};

let LIFT = null; // height of the trunk through a stride, as a short Fourier series
const N = 10; // sides on the body tubes
const col = (hex) => new THREE.Color(hex);

/** Collects vertices in a fixed order, so the first frame's topology serves every later frame. */
class Mesh {
  constructor() { this.p = []; this.c = []; this.i = []; this.first = true; this.n = 0; }
  begin() { this.k = 0; this.n = 0; }
  vert(x, y, z, c) {
    const k = this.k; this.p[k] = x; this.p[k + 1] = y; this.p[k + 2] = z;
    if (this.first) { const h = Math.sin(this.n * 12.9898) * 43758.5453, f = (this.shade || 1) * (0.93 + 0.12 * (h - Math.floor(h))); this.c[k] = c.r * f; this.c[k + 1] = c.g * f; this.c[k + 2] = c.b * f; }
    this.k += 3; return this.n++;
  }
  tri(a, b, c) { if (this.first) this.i.push(a, b, c); }
  quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }
  /** rings: {x,y,z, a: direction angle in the sagittal plane, u: half height, v: half width, c, top} */
  tube(rings, sides = N, sq = 1) {
    let prev = -1;
    for (const r of rings) {
      const ux = -Math.sin(r.a), uy = Math.cos(r.a), start = this.n;
      for (let s = 0; s < sides; s++) {
        const t = (s / sides) * Math.PI * 2, cs = Math.cos(t), sn = Math.sin(t);
        const pc = Math.sign(cs) * Math.abs(cs) ** sq, ps = Math.sign(sn) * Math.abs(sn) ** sq;
        const u = pc * (cs < 0 && r.ub !== undefined ? r.ub : r.u);
        let c = r.c;
        if (r.belly && cs < -0.3) c = r.belly;
        if (r.top && cs > 0.95) c = r.top;
        if (r.alt && (r.alt === 'side' ? sn > 0 : s % 2)) c = r.c2;
        this.shade = r.in ? (sn * r.in < -0.2 ? 0.5 : 1) : 1; this.vert(r.x + ux * u, r.y + uy * u, r.z + ps * r.v * (cs > 0 && r.vt !== undefined ? mix(1, r.vt, cs) : 1), c);
      }
      if (prev >= 0) for (let s = 0; s < sides; s++) {
        const q = (s + 1) % sides;
        this.quad(prev + s, prev + q, start + q, start + s);
      } else for (let s = 1; s < sides - 1; s++) this.tri(start, start + s, start + s + 1);
      prev = start;
    }
    for (let s = 1; s < sides - 1; s++) this.tri(prev, prev + s + 1, prev + s);
  }
}

function clothTexture(n, bg, fg) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, 64, 64);
  g.strokeStyle = fg; g.lineWidth = 2; g.globalAlpha = 0.5; g.strokeRect(3, 3, 58, 58); g.globalAlpha = 1;
  g.fillStyle = fg; g.font = '800 50px "Barlow Condensed", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(String(n), 32, 36);
  const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Speckles a horse with mud in square flecks. Flecks sit in the horse's own space and only ever get added. */
function splatter(sh, uniforms) {
  Object.assign(sh.uniforms, uniforms);
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 rest; varying vec3 vRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = rest;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
    uniform float grime; uniform vec3 mudColor; varying vec3 vRest;
    float speck(vec3 c){ return fract(sin(dot(floor(c), vec3(12.99, 78.23, 37.72))) * 43758.54); }`)
    .replace('#include <color_fragment>', `#include <color_fragment>
    float low = 1. - smoothstep(.35, 1.25, vRest.y), fore = smoothstep(.1, 1.1, vRest.x), high = smoothstep(1.55, 1.9, vRest.y);
    float cover = grime * clamp(.42 + low * .5 + fore * .4 - high * .22, 0., 1.);
    float fleck = max(step(speck(vRest * 17.), cover * .75), step(speck(vRest * 34. + 9.), cover));
    diffuseColor.rgb = mix(diffuseColor.rgb, mudColor * (.8 + .4 * speck(vRest * 30.)), max(fleck * .92, cover * .45));`);
}

export class Horse {
  constructor({ coat = 'bay', socks = [], blaze = false, number = 1, cloth = ['#fff', '#111'], silk = ['#0f6b45', '#d9a91f', 'sash'], cap, rider = true, saddled = rider, seed = 0, gear = null }) {
    const k = COATS[coat];
    this.k = { body: col(k.body), low: col(k.low), mane: col(k.mane), belly: col(k.belly), sock: col('#d9d2c6'), hoof: col('#1d1815'), blaze: blaze ? col('#e2dccf') : null, flank: col(k.body).multiplyScalar(0.72), dark: col(k.body).lerp(col(k.low), 0.55) };
    this.socks = new Set(socks); this.rider = rider; this.saddled = saddled; this.seed = seed; this.gear = gear;
    this.s = { a: col(silk[0]), b: col(silk[1]), pat: silk[2], cap: col(cap || silk[1]), white: col('#e4e2dc'), boot: col('#15120f'), skin: col('#a9745a'), tack: col('#2a1a10') };
    this.m = new Mesh();
    this.group = new THREE.Group();
    this.geo = new THREE.BufferGeometry();
    this.mat = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 30, specular: 0x2c2824, side: THREE.DoubleSide });
    this.mud = { grime: { value: 0 }, mudColor: { value: new THREE.Color('#4a3626') } };
    this.mat.onBeforeCompile = (sh) => splatter(sh, this.mud);
    this.mesh = new THREE.Mesh(this.geo, this.mat); this.mesh.frustumCulled = false;
    this.group.add(this.mesh);
    this.shadow = new THREE.Mesh(this.geo, new THREE.MeshBasicMaterial({ color: 0x120b06, transparent: true, opacity: 0.5, depthWrite: false, stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.ReplaceStencilOp, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    this.shadow.matrixAutoUpdate = false; this.shadow.frustumCulled = false; this.shadow.renderOrder = 1;
    // Flatten onto the ground along the sun's direction.
    this.shadow.matrix.set(1, 0.35, 0, 0, 0, 0, 0, 0.02, 0, -0.42, 1, 0, 0, 0, 0, 1);
    this.group.add(this.shadow);
    if (saddled) {
      this.clothGeo = new THREE.BufferGeometry();
      this.clothMesh = new THREE.Mesh(this.clothGeo, new THREE.MeshLambertMaterial({ map: clothTexture(number, ...cloth), side: THREE.DoubleSide }));
      this.clothMesh.frustumCulled = false; this.group.add(this.clothMesh);
    }
    this.hooves = {};
    if (!LIFT) this.measure();
    this.pose({ phase: 0, gallop: 1, t: 0 });
  }

  /** Tip into a turn, and keep the shadow pointing away from the sun whichever way the horse faces (ry is its heading). */
  lean(k, ry, sx = 0.35, sz = -0.42) {
    this.mesh.rotation.x = k;
    const c = Math.cos(ry), s = Math.sin(ry), e = this.shadow.matrix.elements;
    e[4] = sx * c - sz * s; e[6] = sx * s + sz * c;
  }

  /** How dark the shadow falls: 1 in full sun, near 0 under heavy cloud. */
  shade(k) { this.shadow.material.opacity = 0.5 * k; }

  /** How much mud is stuck to it, 0 to 1. It starts on the legs, chest and face and spreads. */
  dirty(k, color) {
    this.mud.grime.value = k;
    if (color) this.mud.mudColor.value.copy(color);
    this.clothMesh?.material.color.setRGB(1, 1, 1).lerp(this.mud.mudColor.value, k * 0.4); // the number stays readable
  }

  /** The hooves set the height of every stride. Keep only its smooth part, or the ride would jolt at each footfall. */
  measure() {
    const n = 96, v = []; this.raw = true;
    for (let i = 0; i < n; i++) { this.pose({ phase: i / n }); v.push(this.lift); }
    this.raw = false; const out = [v.reduce((a, b) => a + b) / n + 0.008];
    for (let h = 1; h < 5; h++) for (const f of [Math.cos, Math.sin]) out.push((2 / n) * v.reduce((a, b, i) => a + b * f(Math.PI * 2 * h * i / n), 0));
    LIFT = out;
  }

  /** gallop 1 = flat out, 0 = standing. launch 1 = driving out of the gate: haunches down, forehand up. */
  pose({ phase = 0, gallop = 1, t = 0, drive = 0, look = 0, graze = 0, crack = 1, hold = 0, launch = 0 }) {
    const { m, k, s } = this; m.begin();
    const g = gallop, w = Math.PI * 2, run = (deg, stand) => mix(stand, deg, g) * D;
    // Whole-body motion: rocks forward onto the forelegs, back onto the hinds.
    const pitch = (g * Math.sin(w * (phase - 0.02)) * 4.2 + launch * (6.5 + 3 * Math.sin(w * (phase - 0.02)))) * D;
    const flex = g * Math.cos(w * (phase - 0.02)); // +1 gathered, -1 stretched
    const legs = {};
    const HIP = [-0.67, 1.215], ELB = [0.44, 0.955];
    const rot = (x, y) => [x * Math.cos(pitch) - y * Math.sin(pitch), x * Math.sin(pitch) + y * Math.cos(pitch)];
    const pivotY = 1.2;
    const place = (x, y) => { const [a, b] = rot(x, y - pivotY); return [a, b + pivotY]; };
    let low = 9;
    for (const id of ['hr', 'hl', 'fr', 'fl']) {
      const p = phase - BEAT[id], hind = id[0] === 'h', right = id[1] === 'r';
      const rest = this.rider ? 0 : (id === 'hl' ? 1 : 0); // a resting hind leg while standing
      const pts = [], z = (right ? 1 : -1);
      const seg = (from, ang, len) => [from[0] + Math.sin(ang) * len, from[1] - Math.cos(ang) * len];
      if (hind) {
        const hip = place(HIP[0] + flex * 0.05, HIP[1]);
        const a1 = run(HIND.thigh(p), STAND.thigh + (id === 'hl' ? 5 : -3)) + pitch + launch * 9 * D, a2 = run(HIND.gask(p), STAND.gask - rest * 6) - launch * 9 * D, a3 = run(HIND.can(p), STAND.can + (id === 'hl' ? 4 : -4)) + launch * 7 * D, a4 = a3 + run(HIND.fet(p), STAND.hfet);
        const st = seg(hip, a1, 0.35), hk = seg(st, a2, 0.44), ft = seg(hk, a3, 0.385), hf = seg(ft, a4, 0.15);
        pts.push(hip, st, hk, ft, hf); legs[id] = { pts, a: [a1, a2, a3, a4], z: z * 0.15, hind };
      } else {
        const el = place(ELB[0] - flex * 0.03, ELB[1]);
        const a1 = run(FORE.arm(p), STAND.arm + (id === 'fl' ? 3 : -2)) + pitch, a2 = a1 - run(FORE.knee(p), 0), a3 = a2 + run(FORE.fet(p), STAND.ffet);
        const kn = seg(el, a1, 0.44), ft = seg(kn, a2, 0.305), hf = seg(ft, a3, 0.15);
        pts.push(el, kn, ft, hf); legs[id] = { pts, a: [a1, a2, a3], z: z * 0.13, hind };
      }
      low = Math.min(low, pts[pts.length - 1][1]);
    }
    // The lowest hoof carries the horse; when none can reach, it floats.
    const float = mix(1.2, 1.17 + 0.035 * Math.cos(w * (phase - 0.82)), g);
    let lift = Math.max(0.055 - low, float - 1.2);
    if (this.raw) { this.lift = lift; return; }
    let ride = LIFT[0]; for (let h = 1; h < 5; h++) ride += LIFT[h * 2 - 1] * Math.cos(w * h * phase) + LIFT[h * 2] * Math.sin(w * h * phase);
    this.meanLift = mix(lift, LIFT[0], g); lift = mix(lift, ride, g * (1 - launch));
    this.lift = lift;
    const Y = (y) => y + lift;

    // Legs
    for (const id of ['hr', 'hl', 'fr', 'fl']) {
      const { pts, a, z, hind } = legs[id], sock = this.socks.has(id);
      const lc = k.low, cn = sock ? k.sock : k.low, sg = Math.sign(z);
      const R = (pt, ang, u, v, c, dz = 0, ub) => ({ x: pt[0], y: Y(pt[1]), z: z + dz * sg, a: ang - Math.PI / 2, u, v, c, ub, in: sg });
      const between = (p, q, f) => [mix(p[0], q[0], f), mix(p[1], q[1], f)];
      const rings = [];
      if (hind) {
        const [h, st, hk, ft, hf] = pts;
        const up = place(HIP[0] + 0.03, HIP[1] + 0.19);
        // The rump runs straight into the thigh: these rings start inside the trunk and keep its back edge in line.
        const th = (f) => place(HIP[0] + 0.005, HIP[1] + f), b1 = between(h, st, 0.35), b2 = between(h, st, 0.7);
        rings.push(R(up, a[0] * 0.1, 0.12, 0.02, k.body, -0.03), R(th(0.1), a[0] * 0.18, 0.205, 0.08, k.body, -0.015), R(th(0.0), a[0] * 0.32, 0.24, 0.108, k.body, -0.005), R(b1, a[0] * 0.5, 0.24, 0.122, k.body, 0), R(b2, a[0] * 0.75, 0.21, 0.118, k.body, 0.004), R(between(st, between(h, hk, 0.5), 0.22), mix(a[0], a[1], 0.42), 0.152, 0.1, k.body, 0), R(between(st, hk, 0.17), mix(a[0], a[1], 0.78), 0.134, 0.09, k.body, -0.005),
          R(between(st, hk, 0.38), a[1], 0.112, 0.076, k.body, -0.01), R(between(st, hk, 0.74), a[1], 0.066, 0.05, k.dark, -0.02), R(hk, mix(a[1], a[2], 0.5), 0.07, 0.048, lc, -0.02),
          R(between(hk, ft, 0.25), a[2], 0.047, 0.035, lc, -0.02), R(between(hk, ft, 0.75), a[2], 0.04, 0.032, cn, -0.02), R(ft, mix(a[2], a[3], 0.5), 0.045, 0.039, cn, -0.02),
          R(between(ft, hf, 0.5), a[3], 0.033, 0.033, cn, -0.02), R(between(ft, hf, 0.72), a[3], 0.045, 0.046, k.hoof, -0.02), R(hf, a[3], 0.058, 0.056, k.hoof, -0.02));
      } else {
        const [el, kn, ft, hf] = pts;
        const sh = place(0.49, 1.21), md = place(0.49, 1.09);
        rings.push(R(place(0.47, 1.32), a[0] * 0.1 - 0.2, 0.07, 0.015, k.body, -0.03), R(sh, a[0] * 0.3 - 0.15, 0.13, 0.07, k.body, -0.005), R(md, a[0] * 0.5, 0.15, 0.098, k.body, 0), R(el, a[0], 0.13, 0.087, k.body, 0), R(between(el, kn, 0.35), a[0], 0.094, 0.066, k.body, 0),
          R(between(el, kn, 0.75), a[0], 0.057, 0.046, k.dark, -0.01), R(kn, mix(a[0], a[1], 0.5), 0.057, 0.049, lc, -0.01), R(between(kn, ft, 0.25), a[1], 0.041, 0.034, lc, -0.01),
          R(between(kn, ft, 0.75), a[1], 0.038, 0.031, cn, -0.01), R(ft, mix(a[1], a[2], 0.5), 0.043, 0.038, cn, -0.01), R(between(ft, hf, 0.5), a[2], 0.032, 0.032, cn, -0.01),
          R(between(ft, hf, 0.72), a[2], 0.044, 0.045, k.hoof, -0.01), R(hf, a[2], 0.058, 0.056, k.hoof, -0.01));
      }
      m.tube(rings, 7);
      this.hooves[id] = pts[pts.length - 1];
    }

    // Trunk: [x, centre y, half height up, half height down, half width, narrowing at the top]
    const breathe = 1 + 0.012 * Math.sin(t * 1.8) * (1 - g);
    const TR = [[-0.93, 1.3, 0.05, 0.06, 0.05, 1], [-0.89, 1.29, 0.13, 0.16, 0.13, 0.8], [-0.77, 1.26, 0.245, 0.23, 0.215, 0.62], [-0.58, 1.25, 0.305, 0.24, 0.25, 0.6], [-0.36, 1.25, 0.285, 0.23, 0.24, 0.7], [-0.12, 1.22, 0.275, 0.285, 0.255, 0.72], [0.12, 1.2, 0.3, 0.335, 0.265, 0.6], [0.32, 1.2, 0.35, 0.36, 0.245, 0.42], [0.5, 1.18, 0.33, 0.33, 0.215, 0.5], [0.62, 1.18, 0.26, 0.26, 0.175, 0.7], [0.69, 1.18, 0.19, 0.19, 0.13, 0.8], [0.735, 1.18, 0.1, 0.1, 0.07, 1], [0.75, 1.18, 0.02, 0.02, 0.02, 1]];
    const spine = (x) => flex * (0.035 * (1 - ((x + 0.15) / 0.75) ** 2)); // back rounds as the hinds come under
    m.tube(TR.map(([x, y, u, d, v, vt]) => { const [px, py] = place(x, y + spine(x)); return { x: px, y: Y(py), z: 0, a: pitch, u, ub: d, v: v * breathe, vt, c: x === -0.36 || x === 0.12 ? k.flank : k.body, belly: x > -0.7 && x < 0.55 ? k.belly : undefined }; }), 12);

    // Neck and head: reaches as the forelegs land, comes back in the float.
    const reach = Math.cos(w * (phase - 0.46));
    const nod = Math.sin(t * 0.7 + this.seed) * 2.5 * (1 - g);
    const na = mix(50 + nod + look * 6, 31 - reach * 6 - drive * 4 + hold * 9, g) * D * (1 - graze) + launch * 5 * D - 40 * D * graze + pitch * 0.4;
    const nb = place(0.42, 1.3), NL = mix(0.82, 0.84, g);
    const bend = mix(14, 5, g) * D; // the crest arches a little
    const neckAt = (f) => { const a = na + bend * (0.5 - f); return [nb[0] + Math.cos(a) * NL * f, nb[1] + Math.sin(a) * NL * f, a - bend * f * 0.6]; };
    m.tube([[-0.12, 0.2, 0.22, 0.09], [0.04, 0.25, 0.3, 0.15], [0.22, 0.225, 0.285, 0.14], [0.45, 0.18, 0.225, 0.11], [0.7, 0.14, 0.17, 0.088], [0.92, 0.115, 0.13, 0.075], [1.02, 0.07, 0.08, 0.05]].map(([f, u, d, v]) => { const [x, y, a] = neckAt(f); return { x, y: Y(y), z: 0, a, u, ub: d, v, vt: 0.45, c: k.body }; }), 10);
    const poll = neckAt(0.95), ha = mix(-58 + look * 5 + nod, -31 - reach * 5 + drive * 4 - hold * 15, g) * D * (1 - graze) - 82 * D * graze;
    const short = (f) => (f < 0.3 ? f : 0.3 + (f - 0.3) * 0.67); // cheek to nose
    const hd = (f0, off = 0, f = short(f0)) => [poll[0] + Math.cos(ha) * 0.68 * f - Math.sin(ha) * off, poll[1] + Math.sin(ha) * 0.68 * f + Math.cos(ha) * off];
    m.tube([[-0.06, 0.05, 0.06, 0.05, 0], [0.06, 0.088, 0.125, 0.077, 0], [0.24, 0.088, 0.15, 0.088, -0.005], [0.42, 0.078, 0.108, 0.072, 0], [0.62, 0.064, 0.08, 0.056, 0], [0.78, 0.061, 0.075, 0.054, 0], [0.88, 0.063, 0.082, 0.062, 0], [0.96, 0.062, 0.08, 0.064, -0.002], [1.01, 0.05, 0.066, 0.054, -0.006], [1.03, 0.024, 0.036, 0.03, -0.012]].map(([f, u, d, v, o]) => { const [x, y] = hd(f, o); return { x, y: Y(y), z: 0, a: ha, u, ub: d, v, vt: 0.62, c: f > 0.88 ? k.dark : k.body, top: k.blaze || undefined }; }), 10);
    // Ears, eyes, nostrils
    const flick = g ? 0 : Math.max(0, Math.sin(t * 1.3 + this.seed * 2)) * 10;
    for (const z of [-1, 1]) {
      const [ex, ey] = hd(0.03, 0.07), ea = ha + mix(98 - flick, 142, g) * D, L = 0.14;
      const A = m.vert(ex + 0.045, Y(ey), z * 0.035, k.body), B = m.vert(ex - 0.05, Y(ey), z * 0.03, k.dark), C = m.vert(ex, Y(ey - 0.01), z * 0.09, k.body), T = m.vert(ex + Math.cos(ea) * L, Y(ey + Math.sin(ea) * L), z * 0.062, k.low);
      m.tri(A, B, T); m.tri(B, C, T); m.tri(C, A, T);
      const dot = (f, o, zz, r, c) => { const q = [[-r, 0], [0, r * 0.75], [r, 0], [0, -r * 0.75]].map(([dx, dy]) => { const [x, y] = hd(f + dx, o + dy); return m.vert(x, Y(y), z * zz, c); }); m.quad(...q); };
      dot(0.27, 0.032, 0.0895, 0.04, k.hoof); dot(0.945, 0.014, 0.0655, 0.026, k.hoof);
    }
    // Mane, forelock
    const wind = (i) => Math.sin(w * (phase * 2) + i * 0.9 + this.seed) * 0.035 * g;
    let pa, pb;
    for (let i = 0; i <= 7; i++) {
      const f = 0.12 + i * 0.118, [x, y, a] = neckAt(f), u = mix(0.245, 0.115, clamp01(f / 0.95));
      const bx = x - Math.sin(a) * u, by = y + Math.cos(a) * u, len = mix(0.1, 0.075, g) * (0.8 + 0.4 * Math.sin(i * 2.1) ** 2);
      const A = m.vert(bx, Y(by - 0.02), 0, k.mane), B = m.vert(bx - mix(0.0, 0.1, g), Y(by + mix(-len, len * 0.8, g) + wind(i)), mix(0.165 - 0.05 * f, 0.02, g), k.mane);
      if (i) m.quad(pa, A, B, pb); pa = A; pb = B;
    }
    // Tail: streams behind at speed, hangs and swishes at rest.
    // Three strands, each a little behind the last, so the plume lifts, curls and breaks up.
    for (const [st, len, thick, zz] of [[0, 1, 1.25, 0], [0.8, 0.88, 1, 0.045], [-0.7, 0.95, 0.95, -0.045], [1.6, 0.74, 0.7, 0]]) {
      const dock = place(-0.88, 1.43), tail = []; let tx = dock[0], ty = dock[1], tz = 0;
      for (let i = 0; i <= 8; i++) {
        const f = i / 8, wave = w * phase - f * 4.4 - st * 0.6, gust = Math.sin(t * 3.1 + this.seed * 4 + f * 2 + st) * 7;
        const up = -184 + 58 * f + (Math.sin(wave) * 30 + Math.sin(wave * 2 + 1) * 8 + gust + st * 7) * f;
        const ang = mix(-96 - 24 * (1 - f) * (1 - f) * 1 + st * 3 * f + Math.sin(t * 1.3 + this.seed - f * 2) * 5 * f, up, g) * D;
        const side = (1 - g) * Math.sin(t * 1.1 + this.seed - f * 1.4 + st * 0.5) * 0.24 + g * (Math.sin(wave * 0.5 + this.seed) * 0.22 + st * 0.1);
        const body = Math.sin(Math.PI * Math.min(1, f * 0.92 + 0.06));
        tail.push({ x: tx, y: Y(ty), z: tz + zz * f, a: ang, u: i === 8 ? 0.006 : (0.024 + 0.055 * body) * thick, v: i === 8 ? 0.005 : (0.022 + 0.026 * body) * thick, c: k.mane });
        const step = mix(0.13, 0.112, g) * len; tx += Math.cos(ang) * step; ty += Math.sin(ang) * step; tz += side * step * f;
      }
      m.tube(tail, 6);
    }

    if (this.rider) this.jockey(m, s, { lift, pitch, phase, place, Y, neckAt, hd, g, drive, w, spine, crack, hold });
    if (this.saddled) this.tack(m, s, { place, Y, hd, spine }); else this.halter(m, s, hd, Y);
    if (this.gear) this.wears(m, s, { hd, Y, ha, flick, g });

    if (m.first) {
      this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(m.p), 3));
      this.geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(m.c), 3));
      this.geo.setAttribute('rest', new THREE.BufferAttribute(new Float32Array(m.p), 3)); // where each point was in the first pose, so mud stays put as the horse moves
      this.geo.setIndex(m.i); m.first = false;
    } else { this.geo.attributes.position.array.set(m.p); this.geo.attributes.position.needsUpdate = true; }
    this.geo.computeVertexNormals();
  }

  halter(m, s, hd, Y) {
    for (const [f, u, d, v] of [[0.6, 0.068, 0.084, 0.06], [0.1, 0.095, 0.135, 0.084]]) {
      const [x, y] = hd(f), [x2, y2] = hd(f + 0.05); const a = Math.atan2(y2 - y, x2 - x);
      m.tube([{ x, y: Y(y), z: 0, a, u, ub: d, v, c: s.tack }, { x: x2, y: Y(y2), z: 0, a, u, ub: d, v, c: s.tack }], 10);
    }
  }

  jockey(m, s, { phase, place, Y, neckAt, hd, g, drive, w, spine, crack, hold }) {
    // Feet ride with the saddle, hands ride with the neck, and the hips stay nearly level in between.
    // Knees and elbows are solved from those, so the limbs keep their length through the whole stride.
    const A = (p, q) => Math.atan2(q[1] - p[1], q[0] - p[0]);
    const L = (p, q, f) => [mix(p[0], q[0], f), mix(p[1], q[1], f)];
    const joint = (p, q, a, b, side) => {
      const d = Math.min(Math.hypot(q[0] - p[0], q[1] - p[1]), (a + b) * 0.995), base = A(p, q), c = Math.acos(clamp01((a * a + d * d - b * b) / (2 * a * d)));
      return [p[0] + Math.cos(base + side * c) * a, p[1] + Math.sin(base + side * c) * a];
    };
    const saddle = place(0.02, 1.52 + spine(0.02)), sy = Y(saddle[1]), level = 1.52 + this.meanLift;
    const foot = place(-0.02, 1.41 + spine(0)); foot[1] = Y(foot[1]);
    const nk = neckAt(0.34), row = Math.cos(w * (phase - 0.46)); // the head's own rhythm
    // On the reins the rider sits up and draws both hands back to the waist.
    const hand = [nk[0] - 0.02 - hold * 0.2, Y(nk[1]) + 0.175 - drive * 0.02 + hold * 0.03];
    // The hips give up a quarter of the horse's rise and slide back as the forehand comes up.
    const hip = [-0.13 + saddle[0] * 0.5 + row * 0.018, level + 0.345 + (sy - level) * 0.25 - drive * 0.03];
    hip[0] -= hold * 0.05;
    const shd = [hip[0] + 0.45 - hold * 0.05 + (hand[0] - 0.82) * 0.3 + row * drive * 0.03, hip[1] + 0.085 + (hand[1] - 1.99) * 0.18 - drive * 0.035 + hold * 0.17];
    const ribs = [mix(hip[0], shd[0], 0.48), mix(hip[1], shd[1], 0.5) + 0.035];
    const hed = [shd[0] + 0.17, shd[1] + 0.055];
    const R = (p, z, a, u, v, c, ub) => ({ x: p[0], y: p[1], z, a, u, v, c, ub });
    const band = (i) => (s.pat === 'hoops' ? (i % 2 ? s.b : s.a) : s.pat === 'halves' ? (i > 2 ? s.b : s.a) : s.pat === 'sash' ? (i === 2 || i === 3 ? s.b : s.a) : s.pat === 'yoke' ? (i > 3 ? s.b : s.a) : s.a);
    // Stripes run along the back; quarters swap sides halfway up it.
    const across = (i) => (s.pat === 'stripes' ? { alt: 'line', c2: s.b } : s.pat === 'quarters' ? { alt: 'side', c: i > 2 ? s.b : s.a, c2: i > 2 ? s.a : s.b } : {});
    // Breeches seat, then silks
    m.tube([R([hip[0] - 0.13, hip[1] - 0.03], 0, 0.1, 0.05, 0.07, s.white), R([hip[0] - 0.07, hip[1]], 0, 0.15, 0.13, 0.155, s.white), R([hip[0] + 0.04, hip[1] + 0.02], 0, 0.2, 0.135, 0.155, s.white)], 8);
    const back = [L(hip, ribs, 0.1), L(hip, ribs, 0.45), L(hip, ribs, 0.8), L(ribs, shd, 0.25), L(ribs, shd, 0.65), shd, [shd[0] + 0.09, shd[1] + 0.005]];
    const bu = [0.12, 0.135, 0.145, 0.15, 0.14, 0.115, 0.06], bv = [0.145, 0.15, 0.165, 0.18, 0.19, 0.175, 0.08];
    m.tube(back.map((p, i) => R([p[0], p[1] + 0.02 * Math.sin((i / 6) * Math.PI)], 0, A(hip, shd), bu[i], bv[i], band(i))).map((r, i) => ({ ...r, ...across(i) })), s.pat === 'stripes' ? 10 : 9);
    // Head and cap: eyes stay on the horses ahead
    const la = -0.1;
    m.tube([R([hed[0] - 0.12, hed[1] + 0.03], 0, la, 0.06, 0.06, s.cap), R([hed[0] - 0.07, hed[1] + 0.035], 0, la, 0.105, 0.095, s.cap), R([hed[0], hed[1] + 0.04], 0, la, 0.115, 0.1, s.cap, 0.08), R([hed[0] + 0.06, hed[1] + 0.03], 0, la, 0.09, 0.085, s.cap, 0.09), R([hed[0] + 0.13, hed[1] + 0.012], 0, la, 0.022, 0.07, s.cap, 0.02)], 8);
    m.tube([R([hed[0] + 0.0, hed[1] - 0.05], 0, la - 1, 0.07, 0.06, s.skin), R([hed[0] + 0.055, hed[1] - 0.09], 0, la - 1, 0.045, 0.045, s.skin)], 6);
    // The whip hand swings up behind the saddle, comes down on the quarter, and goes back to the reins.
    const up = [hip[0] - 0.02, hip[1] + 0.42], hit = [hip[0] - 0.02, hip[1] - 0.02], k = crack * 3;
    const swing = k < 1 ? L(hand, up, smooth(k)) : k < 2 ? L(up, hit, (k - 1) ** 2) : L(hit, hand, smooth(Math.min(1, k - 2)));
    const tilt = k < 1 ? mix(-2.7, -4.6, smooth(k)) : k < 2 ? mix(-4.6, -2.75, (k - 1) ** 2) : -2.7;
    const kn = joint(hip, foot, 0.43, 0.43, 1), to = [foot[0] + 0.15, foot[1] - 0.03], reach = joint(shd, hand, 0.27, 0.27, -1);
    const sl = s.pat === 'sleeves' ? s.b : s.a, bit = hd(0.86, -0.02);
    for (const z of [-1, 1]) {
      const fist = z > 0 ? swing : hand, el = z > 0 ? joint(shd, fist, 0.27, 0.27, -1) : reach;
      // Legs folded high, toes in short irons
      m.tube([R(hip, z * 0.1, A(hip, kn), 0.1, 0.075, s.white), R(L(hip, kn, 0.55), z * 0.215, A(hip, kn), 0.09, 0.066, s.white), R(kn, z * 0.268, A(hip, kn) - 0.9, 0.07, 0.055, s.white), R(L(kn, foot, 0.3), z * 0.28, A(kn, foot), 0.066, 0.052, s.boot), R(L(kn, foot, 0.7), z * 0.295, A(kn, foot), 0.052, 0.045, s.boot), R(foot, z * 0.3, A(kn, foot) + 0.9, 0.045, 0.04, s.boot), R(to, z * 0.3, -0.2, 0.026, 0.036, s.boot)], 7);
      m.tube([R(shd, z * 0.16, A(shd, el), 0.07, 0.06, sl), R(L(shd, el, 0.6), z * 0.215, A(shd, el), 0.058, 0.05, sl), R(el, z * 0.215, (A(shd, el) + A(el, fist)) / 2, 0.052, 0.046, sl), R(L(el, fist, 0.7), z * 0.14, A(el, fist), 0.036, 0.034, sl), R(fist, z * (fist === hand ? 0.09 : mix(0.09, 0.24, Math.sin(Math.PI * Math.min(1, crack)))), A(el, fist), 0.036, 0.036, s.skin)], 6);
      if (z > 0) m.tube([R(fist, 0.25, tilt, 0.018, 0.018, s.tack), R([fist[0] + Math.cos(tilt) * 0.62, fist[1] + Math.sin(tilt) * 0.62], 0.3, tilt, 0.014, 0.014, s.tack)], 4);
      const r1 = m.vert(hand[0], hand[1] + 0.008, z * 0.085, s.tack), r2 = m.vert(hand[0], hand[1] - 0.012, z * 0.085, s.tack), r3 = m.vert(bit[0], Y(bit[1]) - 0.012, z * 0.06, s.tack), r4 = m.vert(bit[0], Y(bit[1]) + 0.008, z * 0.06, s.tack);
      m.quad(r1, r2, r3, r4);
    }
  }

  /** What it races in. Hoods and roll are drawn a little proud of the head; blinkers and goggles stand out at the eye. */
  wears(m, s, { hd, Y, ha, flick, g }) {
    const ring = (f, u, d, v, c, o = 0) => { const [x, y] = hd(f, o); return { x, y: Y(y), z: 0, a: ha, u, ub: d, v, vt: 0.7, c }; };
    // A flat plate beside the eye: corners as [along the head, off it, out to the side].
    const plate = (pts, z, c) => m.quad(...pts.map(([f, o, zz]) => { const [x, y] = hd(f, o); return m.vert(x, Y(y), z * zz, c); }));
    const hood = (to, c) => m.tube([ring(-0.05, 0.075, 0.09, 0.07, c), ring(0.06, 0.1, 0.137, 0.09, c), ring(0.2, 0.1, 0.158, 0.1, c), ring(to, 0.092, 0.13, 0.092, c)], 10);
    const ears = (c) => { for (const z of [-1, 1]) {
      const [ex, ey] = hd(0.03, 0.07), ea = ha + mix(98 - flick, 142, g) * D, L = 0.165;
      const A = m.vert(ex + 0.06, Y(ey), z * 0.02, c), B = m.vert(ex - 0.065, Y(ey), z * 0.018, c), C = m.vert(ex, Y(ey - 0.012), z * 0.108, c), T = m.vert(ex + Math.cos(ea) * L, Y(ey + Math.sin(ea) * L), z * 0.066, s.b);
      m.tri(A, B, T); m.tri(B, C, T); m.tri(C, A, T);
    } };
    const { gear } = this;
    if (gear === 'blinkers') {
      hood(0.34, s.a);
      for (const z of [-1, 1]) {
        plate([[0.27, 0.075, 0.075], [0.27, -0.035, 0.095], [0.36, -0.03, 0.165], [0.36, 0.07, 0.15]], z, s.b);
        plate([[0.36, 0.07, 0.15], [0.36, -0.03, 0.165], [0.42, -0.025, 0.15], [0.42, 0.06, 0.135]], z, s.b);
      }
    }
    if (gear === 'roll') m.tube([ring(0.58, 0.075, 0.085, 0.066, s.white, 0.004), ring(0.62, 0.125, 0.085, 0.088, s.white, 0.008), ring(0.7, 0.14, 0.085, 0.096, s.white, 0.01), ring(0.78, 0.125, 0.085, 0.088, s.white, 0.008), ring(0.82, 0.072, 0.08, 0.064, s.white, 0.004)], 10);
    if (gear === 'plugs') { hood(0.16, s.a); ears(s.a); }
    if (gear === 'cups') {
      hood(0.2, s.a);
      const rim = [[-0.075, 0], [-0.05, 0.05], [0.02, 0.058], [0.075, 0.01], [0.05, -0.045], [-0.03, -0.05]];
      for (const z of [-1, 1]) {
        const at = (k, zz, c) => rim.map(([df, o]) => { const [x, y] = hd(0.29 + df * k * 1.2, 0.03 + o * k); return m.vert(x, Y(y), z * zz, c); });
        const a = at(1.15, 0.086, s.white), b = at(0.8, 0.128, s.white), c = at(0.76, 0.13, s.tack), [x, y] = hd(0.29, 0.03), top = m.vert(x, Y(y), z * 0.142, s.tack);
        for (let i = 0; i < 6; i++) { const j = (i + 1) % 6; m.quad(a[i], a[j], b[j], b[i]); m.tri(c[i], c[j], top); }
      }
    }
    if (gear === 'ring') {
      m.tube([ring(0.66, 0.076, 0.09, 0.066, s.b), ring(0.74, 0.074, 0.088, 0.066, s.b)], 10);
      for (const z of [-1, 1]) plate([[0.86, 0.025, 0.074], [0.82, -0.02, 0.078], [0.87, -0.065, 0.078], [0.92, -0.02, 0.074]], z, s.b);
    }
  }

  /** Bridle, and the cloth under the saddle. */
  tack(m, s, { place, Y, hd, spine }) {
    const A = (p, q) => Math.atan2(q[1] - p[1], q[0] - p[0]);
    const R = (p, z, a, u, v, c, ub) => ({ x: p[0], y: p[1], z, a, u, v, c, ub });
    for (const f of [0.55, 0.1]) { const [x, y] = hd(f), [x2, y2] = hd(f + 0.045), a = A([x, y], [x2, y2]), u = f > 0.3 ? 0.072 : 0.094, d = f > 0.3 ? 0.089 : 0.134, v = f > 0.3 ? 0.063 : 0.084; m.tube([R([x, Y(y)], 0, a, u, v, s.tack, d), R([x2, Y(y2)], 0, a, u, v, s.tack, d)], 10); }
    // Saddle cloth, wrapped over the back
    const pos = [], uv = [], idx = [], X = [-0.3, -0.13, 0.05, 0.2], S = 7;
    for (const side of [-1, 1]) {
      const base = pos.length / 3;
      X.forEach((x, i) => { for (let j = 0; j < S; j++) {
        const th = (j / (S - 1)) * 1.72, cs = Math.cos(th), sn = Math.sin(th), u = cs > 0 ? 0.33 : 0.35, v = 0.292 * (cs > 0 ? mix(1, 0.66, cs) : 1);
        const [px, py] = place(x, 1.215 + spine(x) + cs * u); pos.push(px, Y(py), side * sn * v);
        const uu = i / 3; uv.push(side > 0 ? uu : 1 - uu, 1 - (j - 1.4) / (S - 2.4));
      } });
      for (let i = 0; i < 3; i++) for (let j = 0; j < S - 1; j++) { const a = base + i * S + j; idx.push(a, a + 1, a + S + 1, a, a + S + 1, a + S); }
    }
    if (!this.clothGeo.index) { this.clothGeo.setIndex(idx); this.clothGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); this.clothGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); } else { this.clothGeo.attributes.position.array.set(pos); this.clothGeo.attributes.position.needsUpdate = true; }
    this.clothGeo.computeVertexNormals();
  }
}
export { smooth, mix, clamp01, BEAT };
