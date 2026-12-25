// Builds a host track: the oval and its chute exactly as the rules lay them out, then the scenery.
import * as THREE from 'three';
import type { Meeting } from '../engine/circuit';
import { FURLONG, ground, type Layout } from '../engine/track';
import { box, canvasTex, flat, rnd, speckle, trees, treeTex } from './kit';
import type { Weather } from '../engine/weather';
import { makeSky, THEMES } from './themes';
import { dress, type Dressed } from './weather';

export interface Course {
  sky: THREE.Mesh;
  theme: Dressed;
  gate: { doors: THREE.Object3D[]; group: THREE.Group };
  /** Writes the odds on the tote board, in gate order. */
  post(odds: string[]): void;
}

export function buildCourse(scene: THREE.Scene, m: Meeting, l: Layout, w: Weather): Course {
  const t = dress(THEMES[m.id], m.id, w);
  const wide = l.shape.width;
  scene.fog = new THREE.Fog(t.haze, t.hazeFrom, t.hazeTo);
  scene.add(new THREE.HemisphereLight(t.ambient.sky, t.ambient.ground, t.ambient.power));
  const sun = new THREE.DirectionalLight(t.sun.color, t.sun.power);
  sun.position.set(-t.sun.shadow[0] * 10, 10, -t.sun.shadow[1] * 10);
  scene.add(sun);
  const sky = makeSky(t);
  scene.add(sky);

  // --- Ground ---
  const lawn = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshLambertMaterial({ map: canvasTex(64, 64, (g, w, h) => speckle(g, w, h, t.grass[0], t.grass[1], 900, 3, 2), [720, 720]) }));
  lawn.rotation.x = -Math.PI / 2;
  lawn.position.y = -0.14;
  scene.add(lawn);

  const surface = canvasTex(128, 128, (g, w, h) => {
    speckle(g, w, h, t.dirt[0], t.dirt[1], 1500, 5, 2);
    if (m.turf) { g.fillStyle = 'rgba(255,255,190,.13)'; g.fillRect(0, 0, w / 2, h); }
    else for (let y = 0; y < h; y += 8) { g.fillStyle = 'rgba(60,40,24,.26)'; g.fillRect(0, y, w, 2); g.fillStyle = 'rgba(225,195,155,.15)'; g.fillRect(0, y + 2, w, 1); }
    // Standing water catches the sky: a few pools after light rain, sheets of it in a downpour.
    if (t.wet) for (let i = 0; i < (t.wet === 2 ? 46 : 14); i++) {
      const x = rnd(i * 3.7) * w, y = rnd(i * 5.3) * h, l = 6 + rnd(i) * (t.wet === 2 ? 34 : 16);
      g.fillStyle = `#${t.haze.toString(16).padStart(6, '0')}${m.turf ? '2a' : t.wet === 2 ? '66' : '3c'}`;
      for (let k = 0; k < 4; k++) g.fillRect(x + rnd(i + k) * 6, y + k, l * (1 - Math.abs(k - 1.5) * 0.3), 1);
    }
  }, [1, 1]);
  const dirt = new THREE.MeshLambertMaterial({ map: surface, side: THREE.DoubleSide });
  /** A ribbon along the course between two lanes (or two heights, when the lanes match). */
  const ribbon = (u0: number, u1: number, a: number, b: number, ya: number, yb: number, mat: THREE.Material, tile = 6.5) => {
    const n = Math.ceil((u1 - u0) / 6), v: number[] = [], uv: number[] = [], ix: number[] = [];
    for (let i = 0; i <= n; i++) {
      const u = u0 + ((u1 - u0) * i) / n, p = ground(l, u, a), q = ground(l, u, b);
      v.push(p.x, ya, p.z, q.x, yb, q.z);
      uv.push(u / (m.turf && mat === dirt ? 20 : tile), 0, u / (m.turf && mat === dirt ? 20 : tile), Math.max(Math.abs(b - a), Math.abs(yb - ya)) / tile);
      if (i < n) { const k = i * 2; ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(ix);
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, mat);
    mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  };
  const oval: [number, number] = [-l.shape.home + 0.01, l.shape.lap - l.shape.home];
  ribbon(...oval, 0, wide, 0, 0, dirt);
  const chuteEnd = l.chuteJoins === null ? null : -(l.distance + 70);
  if (chuteEnd !== null) ribbon(chuteEnd, -l.chuteJoins! + 1, 0, wide, 0.004, 0.004, dirt);

  // Is a point on the running surface? Rails and trees must stay off it.
  const mid = -l.radius, x0 = -l.shape.home, x1 = l.shape.past;
  const laneAt = (x: number, z: number) => Math.hypot(x < x0 ? x - x0 : x > x1 ? x - x1 : 0, z - mid) - l.radius + 0.91;
  const a = chuteEnd === null ? null : ground(l, chuteEnd, 0), b = chuteEnd === null ? null : ground(l, chuteEnd, wide);
  const inChute = (x: number, z: number, pad: number) => {
    if (!a || !b) return false;
    const join = ground(l, -l.chuteJoins!, 0).x;
    return x > Math.min(a.x, join) - pad && x < Math.max(a.x, join) + pad && z > Math.min(a.z, b.z) - pad && z < Math.max(a.z, b.z) + pad;
  };

  // --- Rails, with gaps where the chute meets the oval ---
  const white = new THREE.MeshLambertMaterial({ color: 0xf3f1ea, emissive: 0x77746c });
  const spots: { x: number; z: number; ry: number }[] = [];
  const STEP = 2.6;
  const rail = (u0: number, u1: number, lane: number, skip: (x: number, z: number) => boolean) => {
    for (let u = u0; u < u1; u += STEP) { const p = ground(l, u, lane); if (!skip(p.x, p.z)) spots.push({ x: p.x, z: p.z, ry: p.heading }); }
  };
  const loose = (x: number, z: number) => inChute(x, z, -0.4);
  rail(...oval, 0, loose);
  rail(...oval, wide, loose);
  if (chuteEnd !== null) {
    const onOval = (x: number, z: number) => { const n = laneAt(x, z); return n > 0.3 && n < wide - 0.3; };
    rail(chuteEnd, -l.chuteJoins!, 0, onOval);
    rail(chuteEnd, -l.chuteJoins!, wide, onOval);
  }
  for (const [w, h, d, y] of [[0.09, 1.06, 0.09, 0.53], [STEP * 1.08, 0.13, 0.13, 1.06], [STEP * 1.08, 0.07, 0.07, 0.6]] as const) {
    const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(w, h, d), white, spots.length);
    const o = new THREE.Object3D();
    spots.forEach((p, i) => { o.position.set(p.x, y, p.z); o.rotation.y = p.ry; o.updateMatrix(); inst.setMatrixAt(i, o.matrix); });
    inst.frustumCulled = false;
    scene.add(inst);
  }
  const hedge = new THREE.MeshLambertMaterial({ map: canvasTex(64, 16, (g, w, h) => speckle(g, w, h, t.hedge[0], t.hedge[1], 260, 3, 2), [1, 1]), side: THREE.DoubleSide });
  ribbon(...oval, -3.3, -3.3, 0, 0.9, hedge, 4);
  ribbon(...oval, -4.6, -3.3, 0.9, 0.9, new THREE.MeshLambertMaterial({ color: t.hedge[0], side: THREE.DoubleSide }), 4);

  // --- The wire, the poles and the gate ---
  ribbon(-0.18, 0.18, 0, wide, 0.012, 0.012, new THREE.MeshLambertMaterial({ color: 0xe9e2d2, side: THREE.DoubleSide }));
  for (let k = 0; k * FURLONG < Math.min(l.distance, l.shape.lap) - 1; k++) {
    const p = ground(l, -k * FURLONG, -0.9);
    if (inChute(p.x, p.z, 0)) continue;
    for (let i = 0; i < 6; i++) box(scene, 0.22, 0.55, 0.22, p.x, 0.27 + i * 0.55, p.z, flat(i % 2 ? 0xf4f1e8 : k === 0 ? 0xb51f28 : k % 2 ? 0x1c6b3c : 0x1f3f7a));
  }
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.16, 20), new THREE.MeshLambertMaterial({ map: canvasTex(32, 32, (g) => { g.fillStyle = '#b51f28'; g.fillRect(0, 0, 32, 32); g.fillStyle = '#f4f1e8'; g.beginPath(); g.arc(16, 16, 9, 0, 7); g.fill(); }) }));
  post.rotation.x = Math.PI / 2;
  post.position.set(0, 4, 0.9);
  scene.add(post);
  const gate = makeGate(l);
  scene.add(gate.group);

  // --- Tote board, in the infield short of the wire ---
  const board = (odds: string[]) => (g: CanvasRenderingContext2D, w: number, h: number) => {
    g.fillStyle = '#10151a'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#d8b13c'; g.font = '700 25px "Barlow Condensed", sans-serif'; g.fillText(m.track.toUpperCase(), 12, 28);
    g.font = '700 18px "Barlow Condensed", sans-serif';
    for (let i = 0; i < 8; i++) {
      const x = 12 + (i % 4) * 62, y = 56 + Math.floor(i / 4) * 27;
      g.fillStyle = '#e8edf0'; g.fillText(String(i + 1), x, y);
      g.fillStyle = '#f0a52c'; g.fillText(odds[i] ?? '', x + 16, y);
    }
  };
  const tote = canvasTex(256, 96, board([]));
  const green = flat(0x2f5d48);
  box(scene, 26, 10, 1, -40, 6.4, -78, green);
  for (const x of [-49, -40, -31]) box(scene, 0.7, 1.6, 0.7, x, 0.7, -78, green);
  // Its back carries the track's name for the far side of the course.
  const back = new THREE.Mesh(new THREE.PlaneGeometry(24.4, 9), new THREE.MeshBasicMaterial({ color: 0xc4c4c4, map: canvasTex(256, 96, (g, w, h) => {
    g.fillStyle = '#e9e2d0'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#2f5d48'; g.fillRect(6, 6, w - 12, h - 12);
    g.fillStyle = '#f2ecdc'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '800 46px "Barlow Condensed", sans-serif';
    g.fillText(m.track.toUpperCase(), w / 2, h / 2 + 3, w - 32);
  }) }));
  back.rotation.y = Math.PI;
  back.position.set(-40, 6.4, -78.6);
  scene.add(back);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(24.4, 9), new THREE.MeshBasicMaterial({ map: tote }));
  face.position.set(-40, 6.4, -77.4);
  scene.add(face);

  grandstand(scene, t, l);

  // --- Trees: a belt around the outside, a few in the infield ---
  const list: [number, number, number][] = [];
  const tall = (i: number) => t.trees.height[0] + rnd(i * 2.3) * (t.trees.height[1] - t.trees.height[0]);
  const plant = (x: number, z: number, i: number) => {
    const n = laneAt(x, z);
    if ((n > -9 && n < wide + 12) || inChute(x, z, 9)) return;
    if (z > 0 && x > x0 - 40 && x < x1 + 60) return; // the public side
    if (x > -66 && x < 6 && z > -84 && z < 0) return; // a clear view of the tote board
    list.push([x, z, tall(i)]);
  };
  for (let i = 0; i < t.trees.near * 2; i++) { const p = ground(l, rnd(i * 1.3) * l.shape.lap, wide + 16 + rnd(i * 3.7) ** 1.5 * 70); plant(p.x, p.z, i); }
  for (let i = 0; i < t.trees.infield; i++) { const p = ground(l, rnd(i * 7.1) * l.shape.lap, -(l.radius * (0.22 + rnd(i * 9.7) * 0.6))); plant(p.x, p.z, i + 500); }
  trees(scene, list, t.trees.kinds.map(([k, tones], i) => treeTex(k, i + 1, tones)), t.tint);

  t.extras({ scene, cx: (x0 + x1) / 2, half: l.straight / 2, far: -2 * l.radius - wide, mid, near: wide });
  const writeOdds = (odds: string[]) => {
    const c = tote.image as HTMLCanvasElement;
    board(odds)(c.getContext('2d')!, c.width, c.height);
    tote.needsUpdate = true;
  };
  // Water, lit windows and signs are drawn without lighting, so a dark day has to be told to them.
  if (t.tint < 1) scene.traverse((o) => {
    const mat = (o as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined;
    if (o !== sky && !(o as THREE.InstancedMesh).isInstancedMesh && mat?.isMeshBasicMaterial) mat.color.multiplyScalar(t.tint ** 2.2);
  });
  return { sky, theme: t, gate, post: writeOdds };
}

/** An eight-stall starting gate. Doors swing when the race opens, and the tractor has it off the track before the field returns. */
function makeGate(l: Layout) {
  const group = new THREE.Group();
  const p = ground(l, -l.distance, 0);
  group.position.set(p.x, 0, p.z);
  group.rotation.y = p.heading;
  const steel = flat(0x2f5d48), pad = flat(0xe8e2d0), doors: THREE.Object3D[] = [];
  const gap = Math.min(1.55, (l.shape.width - 5) / 8);
  for (let i = 0; i <= 8; i++) {
    const z = 2.2 + (i - 0.5) * gap - 0.91;
    box(group, 4.1, 1.5, 0.12, -0.1, 0.95, z, pad);
    box(group, 0.14, 2.9, 0.14, 1.95, 1.45, z, steel);
    box(group, 0.14, 2.9, 0.14, -2.1, 1.45, z, steel);
    if (i === 8) continue;
    for (const side of [0, 1]) {
      const hinge = new THREE.Group();
      hinge.position.set(1.95, 0, z + (side ? gap - 0.08 : 0.08));
      box(hinge, 0.06, 1.3, gap / 2 - 0.1, 0, 1.15, (side ? -1 : 1) * (gap / 4 - 0.02), pad);
      group.add(hinge);
      doors.push(hinge);
    }
  }
  const z = 2.2 + 3.5 * gap - 0.91;
  box(group, 4.4, 0.5, gap * 8 + 0.4, -0.1, 3.0, z, steel);
  for (let i = 0; i < 8; i++) {
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.44), new THREE.MeshBasicMaterial({ map: canvasTex(32, 24, (g) => { g.fillStyle = '#f4f1e8'; g.fillRect(0, 0, 32, 24); g.fillStyle = '#10151a'; g.font = '800 23px "Barlow Condensed", sans-serif'; g.textAlign = 'center'; g.fillText(String(i + 1), 16, 20); }) }));
    sign.position.set(2.12, 3.0, 2.2 + i * gap - 0.91);
    sign.rotation.y = Math.PI / 2;
    group.add(sign);
  }
  return { group, doors };
}

function grandstand(scene: THREE.Scene, t: Dressed, l: Layout) {
  const s = t.stand, cx = -45, wide = Math.min(230, l.straight * 0.58), z = l.shape.width + 13, trim = flat(s.trim), wall = flat(s.wall);
  const crowd = canvasTex(256, 64, (g, w, h) => {
    g.fillStyle = '#3a3d44'; g.fillRect(0, 0, w, h);
    const c = ['#d9d2c5', '#b8443c', '#3f62a5', '#e2c04a', '#2d2f35', '#8f9aa6', '#c98f6b', '#f0ece2', '#557a55'];
    for (let y = 0; y < h; y += 4) for (let x = 0; x < w; x += 3) { const k = x * 7 + y * 131; if (rnd(k) < 0.86) { g.fillStyle = c[Math.floor(rnd(k + 1) * c.length)]!; g.fillRect(x, y + 1, 2, 3); g.fillStyle = ['#c99b7c', '#8a5a3e', '#e0b493'][k % 3]!; g.fillRect(x, y, 2, 1); } }
  }, [wide / 33, 1]);
  const people = new THREE.MeshLambertMaterial({ map: crowd, side: THREE.DoubleSide });
  const tier = (deep: number, y: number, at: number, tilt: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(wide, deep), people);
    m.rotation.set(-Math.PI / 2 + tilt, Math.PI, 0, 'YXZ');
    m.position.set(cx, y, at);
    scene.add(m);
  };
  // Along the rail, then up into the stand
  tier(9, 0.9, z - 4, 0.08);
  tier(16, 4.8, z + 9, 0.48);
  const top = s.tiers === 2 ? 24 : 14.5;
  if (s.tiers === 2) { tier(14, 14.6, z + 19, 0.55); box(scene, wide + 2, 1.3, 1, cx, 9.8, z + 12.6, trim); }
  box(scene, wide + 2, top, 1.2, cx, top / 2, z + 27, wall);
  for (const e of [-1, 1]) box(scene, 5, top, 22, cx + e * (wide / 2 + 2.5), top / 2, z + 16, wall);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(wide + 10, 1, 27), s.awning ? new THREE.MeshLambertMaterial({ map: canvasTex(32, 8, (g) => { g.fillStyle = s.awning![0]; g.fillRect(0, 0, 16, 8); g.fillStyle = s.awning![1]; g.fillRect(16, 0, 16, 8); }, [wide / 6, 1]) }) : flat(s.roof));
  roof.position.set(cx, top + 0.6, z + 15);
  roof.rotation.x = -0.07;
  scene.add(roof);
  box(scene, wide + 10, 1.5, 0.5, cx, top + 0.2, z + 1.6, trim);
  const n = Math.round(wide / (s.pillars === 'columns' ? 9 : 15));
  for (let i = 0; i <= n; i++) {
    const x = cx - wide / 2 + (i * wide) / n;
    if (s.pillars === 'columns') { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.74, top, 10), trim); c.position.set(x, top / 2, z + 2.4); scene.add(c); }
    else box(scene, s.pillars === 'steel' ? 0.8 : 0.4, top, s.pillars === 'steel' ? 0.8 : 0.4, x, top / 2, z + 3, trim);
  }
  if (s.spires === 'flags') for (let i = 0; i < 12; i++) { const x = cx - wide / 2 + (i + 0.5) * (wide / 12); box(scene, 0.12, 5, 0.12, x, top + 3, z + 3, trim); box(scene, 2.6, 1.4, 0.05, x + 1.3, top + 4.6, z + 3, flat([0xb51f28, 0xe4e2dc, 0x1f4fa8][i % 3]!)); }
  if (s.spires === 'cupola') for (const e of [-0.32, 0, 0.32]) {
    const x = cx + e * wide, big = e === 0 ? 1.5 : 1;
    box(scene, 5 * big, 4 * big, 5 * big, x, top + 2.6 * big, z + 13, wall);
    const c = new THREE.Mesh(new THREE.ConeGeometry(4.2 * big, 4 * big, 4), flat(s.roof));
    c.rotation.y = Math.PI / 4; c.position.set(x, top + 6.5 * big, z + 13); scene.add(c);
  }
}
