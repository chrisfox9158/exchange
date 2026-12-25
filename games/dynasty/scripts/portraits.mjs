// Redraws the phone's horse pictures from the same 3D horse the TV uses, so phones never load a 3D library.
// Run it after changing the horse or the pasture:  node games/dynasty/scripts/portraits.mjs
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
import { RanchScene } from './yard';
import { Retro } from './kit';
const SHOTS = { body: [216, 162, 17.5, [-0.1, 1.5, 8.4], [0, 1.08, 0], -0.5], head: [64, 64, 8, [2.4, 1.9, 7], [0.82, 1.82, 0], -0.55] };
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
function shoot(shot, look) {
  const [w, h, fov, at, to, turn] = SHOTS[shot];
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xcfe0f2, 0x6f7a48, 1.5));
  const sun = new THREE.DirectionalLight(0xffe0ac, 2.9); sun.position.set(0, 7, 6); scene.add(sun);
  const horse = new Horse({ ...look, rider: false, seed: 2 }); horse.group.rotation.y = turn; horse.pose({ gallop: 0, t: 1.2, look: 0.25 }); horse.shade(0); scene.add(horse.group);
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
const only = (a, b) => { const d = new ImageData(b.width, b.height); for (let i = 0; i < b.data.length; i += 4) if (Math.abs(a.data[i] - b.data[i]) + Math.abs(a.data[i + 2] - b.data[i + 2]) > 40 && b.data[i + 3]) d.data.set(b.data.subarray(i, i + 4), i); return d; };
window.make = () => {
  const out = {};
  for (const shot of ['body', 'head']) {
    for (const coat of ['bay', 'darkbay', 'black', 'chestnut', 'liver', 'grey']) out[shot + '-' + coat] = png(shoot(shot, { coat }));
    const plain = shoot(shot, { coat: 'darkbay' });
    out[shot + '-blaze'] = png(only(plain, shoot(shot, { coat: 'darkbay', blaze: true })));
    if (shot === 'body') for (const leg of ['fl', 'fr', 'hl', 'hr']) out[shot + '-' + leg] = png(only(plain, shoot(shot, { coat: 'darkbay', socks: [leg] })));
  }
  const c = document.createElement('canvas'), retro = new Retro(c), ranch = new RanchScene(); ranch.draw(retro, 0);
  const o = document.createElement('canvas'); o.width = 360; o.height = 150; o.getContext('2d').drawImage(c, 60, 78, 432, 180, 0, 0, 360, 150); out.pasture = o.toDataURL();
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
