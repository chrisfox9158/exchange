// Redraws the phone's pictures from the same 3D horse and ranch the TV uses, so a phone can show them without drawing in 3D.
// Run it after changing the horse, the ranch or the silks' patterns:  node games/dynasty/scripts/portraits.mjs
// It needs Playwright and a Chromium on the machine; neither is a dependency of the site.
//
// Every horse is a stack of small see-through pictures: its coat, then a blaze, then up to four socks.
import { build } from 'esbuild';
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const { chromium } = createRequire(import.meta.url)('playwright');
const page = `
import * as THREE from 'three';
import { Horse } from './horse';
import { morning, pasture, ring } from './yard';
import { Ranch } from './ranch';
import { PATTERNS } from './looks';
import { Retro } from './kit';
import { BUILDINGS, GROWS, OPEN, START, stageOf } from '../engine/buildings';
const SHOTS = { body: [216, 162, 17.5, [-0.1, 1.5, 8.4], [0, 1.08, 0], -0.5], head: [72, 72, 7.3, [2.4, 1.9, 7], [0.74, 1.7, 0], -0.55], gallop: [150, 100, 13.5, [-0.4, 1.9, 13], [-0.05, 1.2, 0], 0], lap: [30, 24, 12, [0, 9, 12], [0, 1.2, 0], 0], mini: [30, 24, 10.5, [0, 9, 12], [0, 0.95, 0], 0.15] };
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
function shoot(shot, look) {
  const [w, h, fov, at, to, turn] = SHOTS[shot], runs = shot === 'gallop' || shot === 'lap';
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xcfe0f2, 0x6f7a48, 1.5));
  const sun = new THREE.DirectionalLight(0xffe0ac, 2.9); sun.position.set(0, 7, 6); scene.add(sun);
  const horse = new Horse({ rider: false, seed: 2, ...look }); horse.group.rotation.y = turn; horse.pose(runs ? { gallop: 1, phase: 0.55, t: 1 } : { gallop: 0, t: 1.2, look: 0.25 }); horse.shade(0); scene.add(horse.group);
  const cam = new THREE.PerspectiveCamera(fov, w / h, 0.1, 50); cam.position.set(...at); cam.lookAt(...to);
  const c = document.createElement('canvas');
  const r = new THREE.WebGLRenderer({ canvas: c, alpha: true, antialias: false, preserveDrawingBuffer: true }); r.setPixelRatio(1); r.setSize(w, h, false); r.setClearColor(0, 0); r.render(scene, cam);
  const o = document.createElement('canvas'); o.width = w; o.height = h; const g = o.getContext('2d'); g.drawImage(c, 0, 0);
  const d = g.getImageData(0, 0, w, h);
  for (let i = 0; i < d.data.length; i += 4) { const x = (i / 4) % w, y = Math.floor(i / 4 / w); d.data[i + 3] = d.data[i + 3] > 127 ? 255 : 0; for (let k = 0; k < 3; k++) d.data[i + k] = Math.round(Math.floor(d.data[i + k] / 255 * 31 + BAYER[(y % 4) * 4 + (x % 4)] / 16) / 31 * 255); }
  r.dispose(); return d;
}
const png = (d) => { const o = document.createElement('canvas'); o.width = d.width; o.height = d.height; o.getContext('2d').putImageData(d, 0, 0); return o.toDataURL(); };
/** Only the pixels that a marking changes. */
const only = (a, b, least = 40) => { const d = new ImageData(b.width, b.height); for (let i = 0; i < b.data.length; i += 4) if (Math.abs(a.data[i] - b.data[i]) + Math.abs(a.data[i + 2] - b.data[i + 2]) > least && b.data[i + 3]) d.data.set(b.data.subarray(i, i + 4), i); return d; };
window.make = () => {
  const out = {};
  for (const shot of ['body', 'head']) {
    for (const coat of ['bay', 'darkbay', 'black', 'chestnut', 'liver', 'grey']) out[shot + '-' + coat] = png(shoot(shot, { coat }));
    const plain = shoot(shot, { coat: 'darkbay' });
    out[shot + '-blaze'] = png(only(plain, shoot(shot, { coat: 'darkbay', blaze: true })));
    if (shot === 'body') for (const leg of ['fl', 'fr', 'hl', 'hr']) out[shot + '-' + leg] = png(only(plain, shoot(shot, { coat: 'darkbay', socks: [leg] })));
  }
  for (const coat of ['bay', 'darkbay', 'black', 'chestnut', 'liver', 'grey']) { out['gallop-' + coat] = png(shoot('gallop', { coat })); out['mini-' + coat] = png(shoot('mini', { coat })); out['lap-' + coat] = png(shoot('lap', { coat })); }
  // Pure red stands for a stable's main color and pure green for its second. Portrait.tsx dyes them.
  const MAIN = '#ff0000', TRIM = '#00ff00', silks = (pattern) => ({ coat: 'bay', rider: true, silk: [MAIN, TRIM, pattern], cap: MAIN, cloth: [MAIN, TRIM], number: 1 });
  for (const [shot, name] of [['gallop', 'rider-'], ['lap', 'lapper-']]) { const bare = shoot(shot, { coat: 'bay' }); for (const p of PATTERNS) out[name + p] = png(only(bare, shoot(shot, silks(p)))); }
  for (const gear of ['blinkers', 'roll', 'plugs', 'cups', 'ring']) { const wears = { coat: 'darkbay', silk: [MAIN, TRIM, 'plain'] }; out['gear-' + gear] = png(only(shoot('body', wears), shoot('body', { ...wears, gear }), 0)); }
  const place = (w, h, draw) => { const c = document.createElement('canvas'), retro = new Retro(c, w, h); draw(retro); const o = document.createElement('canvas'); o.width = w; o.height = h; const g = o.getContext('2d'); g.drawImage(c, 0, 0); retro.dispose(); return g.getImageData(0, 0, w, h); };
  const ground = (scene, fov, at, to) => png(place(260, 130, (retro) => { const cam = new THREE.PerspectiveCamera(fov, 2, 0.1, 1400); cam.position.set(...at); cam.lookAt(...to); retro.draw(scene, cam); }));
  out['bg-red'] = ground(pasture('red'), 24, [-1.1, 1.6, 9], [0.6, 1.5, 0]);
  out['bg-white'] = ground(pasture('white'), 24, [-1.1, 1.6, 9], [0.6, 1.5, 0]);
  out['bg-track'] = ground(morning(), 20, [-0.6, 1.8, 11], [-0.2, 1.45, 0]);
  out['bg-ring'] = ground(ring(), 26, [-1.1, 1.75, 9.6], [0.4, 1.75, 0]);
  const plain = {}, spring = new Ranch(false), autumn = new Ranch(true);
  const none = Object.fromEntries(BUILDINGS.map((b) => [b, 0])), still = (ranch, v) => place(260, v === 'map' ? 400 : 130, (retro) => ranch.still(retro, v));
  spring.build(START);
  out['bg-gate'] = png(plain.gate = still(spring, 'gate'));
  spring.build(none);
  autumn.build(none);
  out['map-spring'] = png(plain.map = still(spring, 'map'));
  out['map-autumn'] = png(still(autumn, 'map'));
  // Each building at each stage by itself, to lay over the empty ranch from the back to the front.
  for (const b of BUILDINGS) GROWS[b].forEach((level, i) => { spring.build({ ...none, [b]: level }); out['lot-' + b + '-' + (i + 1)] = png(only(plain.map, still(spring, 'map'), 0)); });
  // The same stages up close, for each building's own page.
  for (const b of OPEN) [...(START[b] ? [] : [0]), ...GROWS[b]].forEach((level) => { spring.build({ ...START, [b]: level }); out['view-' + b + '-' + stageOf(b, level)] = png(still(spring, b)); });
  const lots = { map: none, gate: START };
  spring.show(MAIN, TRIM, []);
  // The front office wears the stable's colors too, on the map and up close.
  for (const level of [0, ...GROWS.office]) {
    const n = stageOf('office', level);
    for (const [v, name, base] of [['map', 'livery-lot-office-', none], ['office', 'livery-view-office-', START]]) {
      if (!level && v === 'map') continue;
      const lot = { ...base, office: level };
      const dressed = (spring.show(MAIN, TRIM, []), spring.build(lot), still(spring, v)), dull = (spring.show('#7e2b22', '#f4f1e8', []), spring.build(lot), still(spring, v));
      out[name + n] = png(only(dull, dressed, 0));
    }
  }
  spring.show(MAIN, TRIM, []);
  for (const v of ['map', 'gate']) { spring.build(lots[v]); out['livery-' + v] = png(only(plain[v], still(spring, v), 0)); }
  return out;
};`;
const { outputFiles } = await build({ stdin: { contents: page, resolveDir: here('../src/tv'), loader: 'ts' }, bundle: true, write: false, format: 'iife' });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const tab = await browser.newPage();
tab.on('pageerror', (e) => console.error(e));
await tab.addScriptTag({ content: outputFiles[0].text });
const made = await tab.evaluate(() => window.make());
for (const [name, url] of Object.entries(made)) writeFileSync(here(`../src/pictures/${name}.png`), Buffer.from(url.split(',')[1], 'base64'));
await browser.close();
console.log(`${Object.keys(made).length} pictures`);
