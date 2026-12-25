// Puts a RaceState on screen: moves the horses, throws the dirt, and directs the camera.
import * as THREE from 'three';
import type { Meeting } from '../engine/circuit';
import { order, type RaceState } from '../engine/race';
import { ground, type Layout } from '../engine/track';
import { buildCourse, type Course } from './course';
import { BEAT, Horse, type HorseLook, type Leg } from './horse';
import { hear } from './hearing';
import { disposeScene, H, rnd, W, type Retro } from './kit';
import type { RaceSound } from './raceSound';
import type { Going } from './synth';
import { Rain } from './weather';
import { cadence, launch, reach } from './stride';
import type { Weather } from '../engine/weather';

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const smooth = (t: number) => t * t * (3 - 2 * t);
/** A horse's middle sits this far behind its nose. */
const NOSE = 1.42;
const CLODS = 4200;
const HOOF: Record<Leg, [number, number]> = { hr: [-1.1, 0.15], hl: [-1.1, -0.15], fr: [0.2, 0.13], fl: [0.2, -0.13] };

/** Seconds after a whip is used that the jockey's arm comes down (see `crack` in horse.js). */
const ARM = 0.47;
/** How far ahead footfalls are handed to the speakers, so each lands on time whatever the frame rate. */
const AHEAD = 0.25;
const FORCE: Record<Leg, number> = { hr: 0.8, hl: 0.95, fr: 1, fl: 0.9 };

/** What the hooves meet. Light rain leaves dirt firm enough to sound like dirt. */
export const goingOf = (m: Meeting, w: Weather): Going => (m.turf ? 'turf' : w === 'heavy' ? 'mud' : 'dirt');

export type Shot = 'gate' | 'side' | 'turn' | 'wire' | 'tour';

export class RaceScene {
  scene = new THREE.Scene();
  cam = new THREE.PerspectiveCamera(30, W / H, 0.5, 1700);
  shot: Shot = 'gate';
  private course: Course;
  private rain: Rain | null = null;
  private horses: { h: Horse; phase: number; gallop: number; drive: number; hold: number; beats: Record<Leg, number>; whips: number }[] = [];
  private clods: { p: Float32Array; v: Float32Array; next: number; points: THREE.Points };
  private mud: THREE.Color;
  private t = 0;
  private held = { mid: 0, span: 16, ready: false };
  private shotAge = 0;
  private straights = 0;

  constructor(
    private meeting: Meeting,
    private layout: Layout,
    private weather: Weather = 'clear',
    private sound: RaceSound | null = null,
  ) {
    this.course = buildCourse(this.scene, meeting, layout, weather);
    if (weather === 'light' || weather === 'heavy') this.rain = new Rain(this.scene, weather === 'heavy');
    const p = new Float32Array(CLODS * 3).fill(-9);
    const c = new Float32Array(CLODS * 3);
    const base = this.mud = new THREE.Color(meeting.turf ? '#4b3b29' : this.course.theme.dirt[0]);
    const grass = new THREE.Color(this.course.theme.dirt[0]);
    for (let i = 0; i < CLODS; i++) {
      const of = meeting.turf && i % 3 ? grass : base; // turf throws up divots: grass, and the soil under it
      c.set([of.r, of.g, of.b].map((x) => x * (0.55 + rnd(i) * 0.6)), i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    const points = new THREE.Points(g, new THREE.PointsMaterial({ size: weather === 'heavy' ? 0.17 : weather === 'light' ? 0.14 : 0.12, vertexColors: true, sizeAttenuation: true }));
    points.frustumCulled = false;
    this.scene.add(points);
    this.clods = { p, v: new Float32Array(CLODS * 3), next: 0, points };
  }

  setField(looks: HorseLook[], odds: string[]) {
    this.course.post(odds);
    for (const { h } of this.horses) this.scene.remove(h.group);
    // Everyone waits with the hind feet about to push, so the first stride starts from behind.
    this.horses = looks.map((l, i) => ({ h: new Horse(l), phase: 0.97 + rnd(i * 5 + 2) * 0.07, gallop: 0, drive: 0, hold: 0, beats: { hr: -9, hl: -9, fr: -9, fl: -9 }, whips: 6 }));
    for (const { h } of this.horses) h.shade(this.course.theme.shade);
    for (const { h } of this.horses) this.scene.add(h.group);
    this.held.ready = false;
    this.straights = 0;
    this.shot = 'gate';
    this.shotAge = 0;
    this.course.gate.group.visible = true;
  }

  /** One frame. `prev` and `now` are neighbouring ticks and `f` is how far between them we are; `dt` is race time and `real` is real time. */
  frame(retro: Retro, prev: RaceState, now: RaceState, f: number, dt: number, focus: number[], real = dt) {
    this.t += dt;
    const { layout } = this;
    const [sx, sz] = this.course.theme.sun.shadow;
    const at = now.runners.map((r, i) => {
      const o = prev.runners[i]!;
      return { s: mix(o.s, r.s, f), lane: mix(o.lane, r.lane, f), v: mix(o.v, r.v, f), side: r.side };
    });
    const t = mix(prev.t, now.t, f);

    this.horses.forEach((e, i) => {
      const r = now.runners[i]!, a = at[i]!;
      const g = ground(layout, a.s - NOSE - layout.distance, a.lane);
      e.gallop += (reach(a.v) - e.gallop) * Math.min(1, dt * 6);
      e.h.dirty(r.grime, this.mud);
      const before = e.phase;
      e.phase += dt * cadence(a.v);
      const togo = layout.distance - a.s;
      const urge = r.finish !== null ? 0 : Math.max(r.burst, clamp01((420 - togo) / 200) * 0.65);
      e.drive += (urge - e.drive) * Math.min(1, dt * 4);
      e.hold += ((r.reins && r.finish === null && a.v > 5 ? 1 : 0) - e.hold) * Math.min(1, dt * 7);
      const heading = g.heading - Math.atan2(a.side, Math.max(4, a.v));
      e.h.group.position.set(g.x, 0, g.z);
      e.h.group.rotation.y = heading;
      e.h.lean(-0.075 * clamp01(a.v / 15) * (g.curve ? 1 : 0), heading, sx, sz);
      e.h.pose({ phase: e.phase, gallop: smooth(e.gallop), t: this.t + i, drive: e.drive, crack: r.burst > 0 ? clamp01(((1 - r.burst) * 2.4) / 0.7) : 1, hold: e.hold, launch: t < 20 ? launch(a.v) : 0 });
      if (a.v > 3 && dt > 0) for (const leg of Object.keys(HOOF) as Leg[]) {
        const off = BEAT[leg] + 0.22; // the moment the hoof pushes away
        if (Math.floor(e.phase - off) !== Math.floor(before - off)) this.kick(g.x, g.z, g.heading, HOOF[leg], a.v, i);
      }
    });
    this.fly(dt);

    const swing = clamp01(t / 0.35) * 1.9;
    this.course.gate.doors.forEach((d, i) => (d.rotation.y = i % 2 ? -swing : swing));
    if (t > 14) this.course.gate.group.visible = false;

    const shot = this.shot;
    this.direct(at, now, t, dt, focus);
    this.rain?.step(this.cam, dt);
    if (this.sound && dt > 0) this.listen(at, now, real > 0 ? dt / real : 1, shot !== this.shot);
    this.course.sky.position.x = this.cam.position.x;
    this.course.sky.position.z = this.cam.position.z;
    retro.draw(this.scene, this.cam);
  }

  /** Every horse, heard from the camera. `pace` is race seconds per real second. */
  private listen(at: { v: number }[], now: RaceState, pace: number, cut: boolean) {
    const sound = this.sound!, going = goingOf(this.meeting, this.weather), seen = new THREE.Vector3();
    sound.weather(this.weather);
    this.horses.forEach((e, i) => {
      const v = at[i]!.v, p = e.h.group.position;
      seen.set(p.x, 0.4, p.z).applyMatrix4(this.cam.matrixWorldInverse);
      sound.place(i, hear(seen.x, seen.y, -seen.z, this.cam.fov), cut);
      const whips = now.runners[i]!.whips;
      if (whips < e.whips) sound.strike(i, ARM / pace);
      e.whips = whips;
      const rate = cadence(v) * pace; // strides a real second
      if (v < 0.6) return;
      for (const leg of Object.keys(HOOF) as Leg[]) {
        const next = Math.ceil(e.phase - BEAT[leg]), wait = (next - (e.phase - BEAT[leg])) / rate;
        if (next <= e.beats[leg] || wait > AHEAD) continue;
        e.beats[leg] = next;
        sound.land(i, going, FORCE[leg] * (0.35 + 0.65 * clamp01(v / 14)), wait);
      }
    });
  }

  /** A slow look round the empty track, for the lobby. */
  tour(retro: Retro, seconds: number) {
    this.shot = 'tour';
    const u = -this.layout.shape.home * 0.55 + Math.sin(seconds * 0.06) * 90;
    const p = ground(this.layout, u, this.layout.shape.width + 5);
    this.cam.fov = 40;
    this.cam.position.set(p.x, 5.2, p.z);
    this.cam.lookAt(p.x + 14 + Math.sin(seconds * 0.045) * 60, 7, p.z - 120);
    this.cam.clearViewOffset();
    this.cam.updateProjectionMatrix();
    this.rain?.step(this.cam, seconds - this.t);
    this.t = seconds;
    this.sound?.weather(this.weather);
    this.course.sky.position.x = p.x;
    this.course.sky.position.z = p.z;
    retro.draw(this.scene, this.cam);
  }

  /** Where a horse's arrow points, as shares of the screen, or null when it is out of the picture. */
  arrow(gate: number): { x: number; y: number } | null {
    const h = this.horses[gate]?.h.group.position;
    if (!h) return null;
    const v = new THREE.Vector3(h.x, 2.42, h.z).project(this.cam);
    return v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1 ? { x: (v.x + 1) / 2, y: (1 - v.y) / 2 } : null;
  }

  dispose() {
    disposeScene(this.scene);
  }

  // --- The camera -------------------------------------------------------------------
  // Straights: square to the side. Turns: in front and to the outside. The wire: square to the
  // side and still. The rail is on the far side of the horses every time, so "up" on a phone
  // always means "toward the rail".

  private direct(at: { s: number; lane: number; v: number }[], st: RaceState, t: number, dt: number, focus: number[]) {
    const { layout, cam } = this;
    const o = order(st);
    const lead = Math.max(...at.map((a) => a.s));
    const left = layout.distance - lead;
    const mine = focus.length ? focus : [o[Math.min(2, o.length - 1)]!];
    // Keep the players in the picture, and the leader too when there's room.
    const lo = Math.min(...mine.map((g) => at[g]!.s)), top = Math.max(...mine.map((g) => at[g]!.s));
    const hi = Math.max(top, Math.min(lead, lo + 15));
    const wantMid = (lo + hi) / 2, wantSpan = Math.min(27, hi - lo + 8);
    const k = this.held.ready ? 1 - Math.exp(-dt * 1.6) : 1;
    const pace = at[mine[0]!]!.v;
    this.held.mid = this.held.ready ? this.held.mid + pace * dt + (wantMid - this.held.mid - pace * dt) * k : wantMid;
    this.held.span += (wantSpan - this.held.span) * k;
    this.held.ready = true;
    const { mid, span } = this.held;
    const u = mid - layout.distance;

    const curve = ground(layout, u + 6, 2).curve > 0 && ground(layout, u - 8, 2).curve > 0;
    const next: Shot = t < 1.5 ? 'gate' : left < 95 && this.shot !== 'turn' ? 'wire' : this.shot === 'wire' ? 'wire' : curve ? 'turn' : 'side';
    if (next !== this.shot) { if (next === 'side') this.straights++; this.shot = next; this.shotAge = 0; }
    this.shotAge += dt;

    const look = new THREE.Vector3();
    const put = (v: THREE.Vector3, along: number, y: number, lane: number) => { const p = ground(layout, along, lane); v.set(p.x, y, p.z); };
    const shake = (n: number) => (rnd(Math.floor(this.t * 30) + n) - 0.5) * 0.016;
    if (this.shot === 'gate') {
      const f = smooth(clamp01((t + 4) / 5));
      cam.fov = 33;
      put(cam.position, -layout.distance + 15.5 - f * 2, 2.6, 15.5);
      put(look, -layout.distance - 0.5, 1.25, 6.4);
    } else if (this.shot === 'turn') {
      const far = Math.max(...at.filter((a) => Math.abs(a.s - top) < 14).map((a) => a.lane));
      const ref = Math.max(top, Math.min(lead, top + 7));
      const drift = Math.sin(this.shotAge * 0.23);
      cam.fov = 31 + Math.min(6, Math.max(0, span - 14) * 0.35);
      put(cam.position, ref - layout.distance + 9.4 + drift * 1.1, 2.7 + drift * 0.3, Math.max(11, far + 5.2) + drift);
      put(look, ref - layout.distance - 4.2 - span * 0.12, 0.95, mix(at[mine[0]!]!.lane, 3.4, 0.6));
    } else {
      const home = smooth(clamp01((95 - left) / 70)) * (this.shot === 'wire' ? 1 : 0);
      const front = Math.min(u, 0);
      // Each straight gets its own version of the side view, and every one drifts a little.
      const kind = this.straights % 3;
      const drift = Math.sin(this.shotAge * 0.16 + kind) * 1.6;
      const away = mix(17 + Math.max(0, span - 13) * 0.62, 17, home);
      const wide = span / 0.7 / (W / H) / 2;
      const fov = (2 * Math.atan(wide / away) * 180) / Math.PI;
      cam.fov = mix(Math.min(44, Math.max(24, fov)), 25, home);
      const x = mix(front + [1.4, -1.2, 0.4][kind]!, Math.min(lead - layout.distance - 2.8, -1.6), home);
      put(cam.position, Math.min(0, x + mix(drift + [1.2, -0.8, 2][kind]!, 1.6, home)), mix([3.1, 2.3, 4.3][kind]! + (away - 17) * 0.24, 3.2, home), away + 3.4);
      put(look, x, mix(1.9, 1.35, home), 3.4);
    }
    cam.position.y += shake(1);
    look.y += shake(2);
    look.x += shake(3);
    cam.lookAt(look);
    cam.setViewOffset(W, H, -W * 0.095, 0, W, H); // the running order covers the left edge
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
  }

  // --- Dirt -------------------------------------------------------------------------

  private kick(x: number, z: number, heading: number, [dx, dz]: [number, number], v: number, seed: number) {
    const c = Math.cos(heading), s = Math.sin(heading), n = this.meeting.turf ? 4 + this.course.theme.wet * 4 : 11 + this.course.theme.wet * 16;
    for (let k = 0; k < n; k++) {
      const i = this.clods.next, q = this.t * 97 + seed * 31 + k * 7.3;
      this.clods.next = (i + 1) % CLODS;
      const along = (v / 17) * (2 + rnd(q + 1) * 5), side = (rnd(q + 2) - 0.5) * (2 + this.course.theme.wet * 1.3);
      this.clods.p.set([x + dx * c + dz * s, 0.05, z - dx * s + dz * c], i * 3);
      this.clods.v.set([along * c + side * s, 1.4 + rnd(q) * (4.4 + this.course.theme.wet * 0.7), -along * s + side * c], i * 3);
    }
  }
  private fly(dt: number) {
    const { p, v, points } = this.clods;
    for (let i = 0; i < CLODS * 3; i += 3) {
      if (p[i + 1]! < 0) continue;
      p[i]! += v[i]! * dt;
      p[i + 1]! += v[i + 1]! * dt;
      p[i + 2]! += v[i + 2]! * dt;
      v[i + 1]! -= 9.8 * dt;
      if (p[i + 1]! < 0) p[i + 1] = -9;
    }
    points.geometry.attributes.position!.needsUpdate = true;
  }
}
