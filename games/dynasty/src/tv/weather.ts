// Puts weather on a track: recolours its theme, and draws the rain itself.
import * as THREE from 'three';
import type { TrackId } from '../engine/circuit';
import type { Weather } from '../engine/weather';
import type { Theme } from './themes';

/** What each kind of weather does to a clear day. */
interface Mood {
  /** The grey everything leans toward, and how far. */
  grey: string;
  lean: number;
  /** Light left in the sun and in the sky. */
  sun: number;
  sky: number;
  shadow: number;
  /** Where the haze starts and where it hides everything, in metres. */
  haze: [number, number];
  /** How much of the far scenery is lost in it. */
  veil: number;
  /** How dark the ground gets. */
  ground: number;
  clouds: string;
}
const MOODS: Record<Exclude<Weather, 'clear'>, Mood> = {
  overcast: { grey: '#a7b1ba', lean: 0.72, sun: 0.42, sky: 1.05, shadow: 0.3, haze: [110, 1100], veil: 0.12, ground: 0.94, clouds: 'rgba(226,231,235,.36)' },
  fog: { grey: '#c3c8c9', lean: 0.86, sun: 0.3, sky: 1.12, shadow: 0.14, haze: [16, 135], veil: 0.97, ground: 0.92, clouds: 'rgba(214,219,221,.3)' },
  light: { grey: '#8d99a4', lean: 0.8, sun: 0.3, sky: 0.98, shadow: 0.16, haze: [60, 560], veil: 0.42, ground: 0.76, clouds: 'rgba(196,204,211,.34)' },
  heavy: { grey: '#69747f', lean: 0.88, sun: 0.16, sky: 0.84, shadow: 0.06, haze: [28, 290], veil: 0.78, ground: 0.56, clouds: 'rgba(92,102,113,.5)' },
};

const blend = (a: string, b: string, k: number) => `#${new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString()}`;
const dim = (c: string, k: number) => blend('#000000', c, k ** 1.6);

export interface Dressed extends Theme {
  /** 0 to 1: how strong shadows are, and how much of the far scenery the air hides. */
  shade: number;
  veil: number;
  /** Multiplies anything that is drawn without lighting, so it doesn't glow on a dark day. */
  tint: number;
  wet: 0 | 1 | 2;
}

export function dress(t: Theme, id: TrackId, w: Weather): Dressed {
  if (w === 'clear') {
    // Grange Park is painted under a grey sky. On a clear day it gets a thin spring blue.
    const own: Theme = id === 'grange'
      ? { ...t, air: [[0, '#5b8fc4'], [0.5, '#9dc0dc'], [0.76, '#e0e4d6'], [1, '#e0e4d6']], cloud: 'rgba(255,255,255,.5)', cloudy: 26, haze: 0xd2d8cf, sun: { color: 0xfff1d6, power: 2.8, shadow: [0.45, -0.4] }, ambient: { ...t.ambient, power: 1.7 } }
      : t;
    return { ...own, shade: 1, veil: 0, tint: 1, wet: 0 };
  }
  const m = MOODS[w];
  const low = blend(t.air.at(-1)![1], m.grey, m.lean);
  const ground = ([base, spots]: [string, string[]]): [string, string[]] => [dim(base, m.ground), spots.map((c) => dim(c, m.ground))];
  return {
    ...t,
    air: t.air.map(([p, c]) => [p, blend(blend(c, m.grey, m.lean), low, m.veil * 0.7)]),
    cloud: m.clouds, cloudy: 90, heaped: false,
    haze: new THREE.Color(low).getHex(), hazeFrom: m.haze[0], hazeTo: m.haze[1],
    sun: { ...t.sun, color: new THREE.Color(t.sun.color).lerp(new THREE.Color('#e6ebef'), 0.8).getHex(), power: t.sun.power * m.sun },
    ambient: { sky: new THREE.Color(t.ambient.sky).lerp(new THREE.Color('#d3dbe2'), 0.7).getHex(), ground: t.ambient.ground, power: t.ambient.power * m.sky * 1.15 },
    dirt: ground(t.dirt), grass: ground(t.grass),
    shade: m.shadow, veil: m.veil, tint: Math.min(1, m.sky * (w === 'heavy' ? 0.72 : 0.9)), wet: w === 'heavy' ? 2 : w === 'light' ? 1 : 0,
  };
}

/** Rain: streaks in a box of air that travels with the camera, and splashes where they land. The
 *  graphics card moves every drop, so heavy rain costs no more than light. */
export class Rain {
  private u: { t: { value: number }; eye: { value: THREE.Vector3 }; ride: { value: THREE.Vector3 } };
  private last = new THREE.Vector3();

  constructor(scene: THREE.Scene, heavy: boolean) {
    this.u = { t: { value: 0 }, eye: { value: new THREE.Vector3() }, ride: { value: new THREE.Vector3() } };
    const box = new THREE.Vector3(46, 20, 46), n = heavy ? 5200 : 1700;
    const at = new Float32Array(n * 6), end = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const p = [Math.random(), Math.random(), Math.random()];
      at.set([...p, ...p], i * 6);
      end[i * 2 + 1] = 1;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(at, 3));
    g.setAttribute('end', new THREE.BufferAttribute(end, 1));
    const fall = new THREE.Vector3(heavy ? -2.6 : -0.8, heavy ? -11 : -8, heavy ? 1.1 : 0.3);
    const wrap = 'vec3 wrap(vec3 p){ return mod(p - eye + box * .5, box) - box * .5 + eye; }';
    const uniforms = { ...this.u, box: { value: box }, fall: { value: fall }, shut: { value: heavy ? 0.036 : 0.026 }, ink: { value: new THREE.Vector4(0.62, 0.68, 0.74, heavy ? 0.34 : 0.26) } };
    const streaks = new THREE.LineSegments(g, new THREE.ShaderMaterial({
      uniforms, transparent: true, depthWrite: false,
      vertexShader: `attribute float end; uniform float t, shut; uniform vec3 eye, ride, box, fall; varying float a; ${wrap}
        void main(){ vec3 p = wrap(position * box + fall * t); a = end; p += (fall - ride) * shut * end;
          vec4 v = viewMatrix * vec4(p, 1.); a = (1. - end * .75) * smoothstep(1.2, 4., -v.z) * step(0., p.y); gl_Position = projectionMatrix * v; }`,
      fragmentShader: 'uniform vec4 ink; varying float a; void main(){ gl_FragColor = vec4(ink.rgb, ink.a * a); }',
    }));
    streaks.frustumCulled = false;
    streaks.renderOrder = 5;
    scene.add(streaks);

    const m = heavy ? 2600 : 700, where = new Float32Array(m * 3);
    for (let i = 0; i < where.length; i++) where[i] = Math.random();
    const s = new THREE.BufferGeometry();
    s.setAttribute('position', new THREE.BufferAttribute(where, 3));
    const splashes = new THREE.Points(s, new THREE.ShaderMaterial({
      uniforms, transparent: true, depthWrite: false,
      vertexShader: `uniform float t; uniform vec3 eye, box; varying float a;
        void main(){ float life = fract(position.y + t * 2.6), turn = floor(position.y + t * 2.6);
          vec2 q = fract(position.xz + vec2(turn * .371, turn * .737)) * box.xz * 1.3; vec2 c = eye.xz + vec2(0., -12.);
          vec2 g = mod(q - c + box.xz * .65, box.xz * 1.3) - box.xz * .65 + c;
          vec4 v = viewMatrix * vec4(g.x, .03 + life * .16, g.y, 1.); a = 1. - smoothstep(.12, .38, life);
          gl_Position = projectionMatrix * v; gl_PointSize = clamp(34. / -v.z, 1., 3.); }`,
      fragmentShader: 'uniform vec4 ink; varying float a; void main(){ if (a < .02) discard; gl_FragColor = vec4(ink.rgb * 1.15, a * .5); }',
    }));
    splashes.frustumCulled = false;
    splashes.renderOrder = 4;
    scene.add(splashes);
  }

  /** Call once a frame, after the camera has moved. */
  step(cam: THREE.Camera, dt: number) {
    this.u.t.value += dt;
    this.u.eye.value.copy(cam.position);
    // A camera running with the field sees the rain slant toward it. A cut is not a run.
    const v = this.u.ride.value, gone = cam.position.distanceTo(this.last);
    if (dt > 0) v.lerp(gone > 3 ? new THREE.Vector3() : cam.position.clone().sub(this.last).divideScalar(dt), 0.3);
    this.last.copy(cam.position);
  }
}
