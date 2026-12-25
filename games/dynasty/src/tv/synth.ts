// Every sound in the race, made in code: no recordings and no audio files. Each maker returns raw
// stereo samples, so the same code plays on the TV and can be written to a file to listen to.

export const RATE = 44100;
export type Stereo = [Float32Array, Float32Array];

const TAU = Math.PI * 2;
const secs = (s: number) => new Float32Array(Math.floor(s * RATE));
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

/** Repeatable randomness, so a sound is the same every time it is made. */
function dice(seed: number) {
  let s = seed >>> 0;
  const flat = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const bell = () => Math.sqrt(-2 * Math.log(1 - flat())) * Math.cos(TAU * flat());
  return { flat, bell, from: (a: number, b: number) => a + flat() * (b - a) };
}
type Dice = ReturnType<typeof dice>;

function hiss(s: number, d: Dice): Float32Array {
  const x = secs(s);
  for (let i = 0; i < x.length; i++) x[i] = d.bell();
  return x;
}

/** Keeps the band between two pitches: two gentle passes from each side. */
function band(x: Float32Array, low: number, high: number): Float32Array {
  const y = Float32Array.from(x);
  for (const [f, top] of [[low, true], [low, true], [high, false], [high, false]] as const) {
    const w = (TAU * Math.min(f, RATE * 0.45)) / RATE, c = Math.cos(w), a = Math.sin(w) / (2 * 0.8), n = 1 + a;
    const b0 = (top ? 1 + c : 1 - c) / 2 / n, b1 = (top ? -(1 + c) : 1 - c) / n, a1 = (-2 * c) / n, a2 = (1 - a) / n;
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < y.length; i++) {
      const v = y[i]!, o = b0 * v + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2;
      x2 = x1; x1 = v; y2 = y1; y1 = o; y[i] = o;
    }
  }
  return y;
}

const shape = (x: Float32Array, f: (t: number) => number) => x.map((v, i) => v * f(i / RATE));
const wave = (s: number, f: (t: number) => number) => secs(s).map((_, i) => f(i / RATE));
const sum = (...xs: [Float32Array, number][]) => xs[0]![0].map((_, i) => xs.reduce((a, [x, g]) => a + (x[i] ?? 0) * g, 0));

/** Lays a sound into a longer one. `round` wraps the end onto the start, for loops. */
function put(out: Stereo, x: Float32Array, at: number, gain = 1, pan = 0, round = false) {
  const n = out[0].length, a = ((clamp(pan, -1, 1) + 1) * Math.PI) / 4, l = Math.cos(a) * gain, r = Math.sin(a) * gain;
  let i = Math.round(at * RATE);
  for (let k = 0; k < x.length; k++, i++) {
    if (!round && (i < 0 || i >= n)) continue;
    const j = ((i % n) + n) % n;
    out[0][j] = out[0][j]! + x[k]! * l;
    out[1][j] = out[1][j]! + x[k]! * r;
  }
}

/** A little space: a handful of soft, darkened echoes. */
function room(x: Stereo, size: number, wet: number, d: Dice, round = false): Stereo {
  const out: Stereo = [Float32Array.from(x[0]), Float32Array.from(x[1])];
  const dull = x.map((c) => band(c, 180, 3000)) as Stereo;
  for (const c of [0, 1] as const) for (let k = 0; k < 26; k++) {
    const t = size * d.flat() ** 1.4 + 0.007, g = wet * Math.exp((-3 * t) / size) * (d.flat() < 0.5 ? -1 : 1) * 0.5, lag = Math.round(t * RATE), n = out[c].length;
    for (let i = round ? 0 : lag; i < n; i++) out[c][i] = out[c][i]! + dull[c][(i - lag + n) % n]! * g;
  }
  return out;
}

/** Evens out the level, with soft peaks. */
function finish(x: Stereo, drive = 1.4, peak = 0.9, fade = true): Stereo {
  let top = 0;
  for (const c of x) for (const v of c) top = Math.max(top, Math.abs(v));
  const k = drive / (top || 1), tail = Math.min(x[0].length, RATE * 0.06);
  return x.map((c) => c.map((v, i) => (Math.tanh(v * k) / Math.tanh(drive)) * peak * (fade ? Math.min(1, (c.length - i) / tail) : 1))) as Stereo;
}

// --- The start -------------------------------------------------------------------------

/** Steel doors knocking back against their stops, all eight not quite together. */
export function gateSteel(): Stereo {
  const d = dice(17), out: Stereo = [secs(0.8), secs(0.8)];
  for (let i = 0; i < 8; i++) {
    const f = d.from(260, 420), when = Math.abs(d.bell() * 0.016);
    const ring = wave(0.4, (t) => ([[1, 1, 0.07], [1.83, 0.8, 0.05], [2.71, 0.7, 0.045], [4.15, 0.5, 0.03], [6.3, 0.35, 0.02]] as const).reduce((a, [r, g, k]) => a + g * Math.sin(TAU * f * r * t + i * r) * Math.exp(-t / k), 0));
    const slam = shape(band(hiss(0.4, d), 900, 6500), (t) => Math.exp(-t / 0.022));
    const thump = wave(0.4, (t) => Math.sin(TAU * (95 - 30 * Math.min(1, t / 0.1)) * t) * Math.exp(-t / 0.06));
    const all = sum([ring, 1], [slam, 2], [thump, 1.8]);
    put(out, all, when, 0.17, (i - 3.5) / 5);
    put(out, all, when + d.from(0.07, 0.13), 0.05, (i - 3.5) / 5);
  }
  return finish(room(out, 0.4, 0.25, d), 1.2, 0.5);
}

/** The sound of a big open grandstand: a slap back off the stand, then a wash that dies away over
 *  `fade` seconds. Loops of echo at unrelated lengths make the wash, and the two sides differ. */
function stadium(x: Stereo, wet: number, fade: number): Stereo {
  const slaps = [[0.115, 0.3, 0], [0.19, 0.22, 1], [0.31, 0.13, 0], [0.43, 0.08, 1]] as const;
  return x.map((dry, side) => {
    const near = band(dry, 200, 2600), wash = new Float32Array(dry.length);
    for (const s of [0.0531, 0.0613, 0.0687, 0.0759, 0.0823, 0.0911]) {
      const lag = Math.round((s + side * 0.0017) * RATE), keep = 10 ** ((-3 * s) / fade), y = new Float32Array(dry.length);
      let dull = 0;
      for (let i = lag; i < y.length; i++) {
        dull += (y[i - lag]! - dull) * 0.42; // air and crowd soak up the top end on every trip
        y[i] = near[i - lag]! + dull * keep;
        wash[i] = wash[i]! + y[i]! / 6;
      }
    }
    let soft: Float32Array = wash;
    for (const s of [0.0127, 0.0051]) {
      const lag = Math.round(s * RATE), y = new Float32Array(soft.length);
      for (let i = 0; i < y.length; i++) y[i] = -0.6 * soft[i]! + (i < lag ? 0 : soft[i - lag]! + 0.6 * y[i - lag]!);
      soft = y;
    }
    return dry.map((v, i) => v + soft[i]! * wet + slaps.reduce((a, [t, g, on]) => { const k = i - Math.round(t * RATE); return a + (k < 0 ? 0 : near[k]! * g * (on === side ? 1 : 0.45)); }, 0));
  }) as Stereo;
}

/** The starting horn: one diaphragm, one flat note, eased off at the end and left ringing round the stand. */
export function horn(pitch = 430, length = 1.5): Stereo {
  const d = dice(11), raw = secs(length), open = 0.42;
  const blow = (t: number) => Math.min(1, t / 0.003) * (t < length - 0.22 ? 1 : Math.max(0, (length - t) / 0.22) ** 1.5);
  let p = 0, beat = 1;
  for (let i = 0; i < raw.length; i++) {
    p += pitch / RATE;
    if (p >= 1) { p -= 1; beat = 1 + 0.03 * d.bell(); }
    // The diaphragm snaps open, then falls shut: a hard edge once a cycle.
    raw[i] = beat * Math.tanh((p < open ? 1 - (0.5 * p) / open : -1 + (0.5 * (p - open)) / (1 - open)) * 3);
  }
  const note = sum([band(raw, 250, 1000), 0.6], [band(raw, 500, 1500), 1.2], [band(raw, 2400, 6000), 0.55], [band(hiss(length, d), 1500, 6000), 0.05]);
  const out: Stereo = [secs(length + 2), secs(length + 2)];
  put(out, shape(note, blow), 0);
  return finish(stadium(out, 0.6, 2.6), 1.5);
}

/** The start as the TV plays it: the horn, with the gate slamming open loud enough to be heard through it. */
export function start(): Stereo {
  const out = horn(), gate = gateSteel();
  out.forEach((c, side) => gate[side]!.forEach((v, i) => { c[i] = c[i]! + v * 2; }));
  return finish(out, 1.1, 0.8, false);
}

// --- Hoofbeats -------------------------------------------------------------------------

export type Going = 'dirt' | 'turf' | 'mud';
function thud(on: Going, near: number, d: Dice): Float32Array {
  const s = 0.26, f = d.from(0.9, 1.12), n = hiss(s, d);
  const rise = (t: number) => Math.min(1, t / 0.0015);
  const drop = (hz: number, dip: number, dk: number, k: number) => wave(s, (t) => Math.sin(TAU * f * (hz * t + dip * (1 - Math.exp(-t / dk)))) * Math.exp(-t / k));
  if (on === 'dirt') return shape(sum([drop(52, 1.7, 0.018, 0.045), 1.3], [shape(band(n, 130, 750), (t) => Math.exp(-t / 0.026)), 1.5], [shape(band(n, 1200, 5200), (t) => Math.exp(-t / 0.03) * Math.min(1, t / 0.006)), 0.55 * near]), rise);
  if (on === 'turf') return shape(sum([drop(46, 1.3, 0.022, 0.06), 1.7], [shape(band(n, 70, 340), (t) => Math.exp(-t / 0.035)), 1.7], [shape(band(n, 900, 2400), (t) => Math.exp(-t / 0.02)), 0.1 * near]), rise);
  // Mud: the ground is still hard underneath, so it's a firm thump and a flat slap with a little wet grit behind it.
  return shape(sum([drop(54, 1.6, 0.016, 0.042), 1.55], [shape(band(n, 170, 900), (t) => Math.exp(-t / 0.024)), 1.7], [shape(band(n, 800, 2600), (t) => Math.exp(-t / 0.016)), 0.75 * near], [shape(band(n, 1500, 4200), (t) => Math.exp(-t / 0.05) * Math.min(1, t / 0.014)), 0.22 * near]), rise);
}

/** One hoof landing, a dozen different ways so no two strides match. The scene plays one per footfall. */
export function hoof(on: Going): Float32Array[] {
  const d = dice(23);
  const all = Array.from({ length: 12 }, () => thud(on, d.from(0.75, 1.1), d));
  let top = 0;
  for (const x of all) for (const v of x) top = Math.max(top, Math.abs(v));
  return all.map((x) => x.map((v) => Math.tanh((v / top) * 1.5) / Math.tanh(1.5)));
}

// --- Rain ------------------------------------------------------------------------------

/** Makes noise loop without a seam, by fading its tail into its start. */
function looped(make: () => Float32Array, s: number): Float32Array {
  const x = make(), n = Math.floor(s * RATE), over = x.length - n;
  return x.slice(0, n).map((v, i) => (i < over ? v * Math.sin((i / over) * Math.PI * 0.5) + x[n + i]! * Math.cos((i / over) * Math.PI * 0.5) : v));
}

/** Single drops: some tap on leaves and rails, some plink in puddles. */
function drops(out: Stereo, many: number, gain: number, d: Dice) {
  const s = out[0].length / RATE;
  for (let i = 0; i < many * s; i++) {
    const loud = gain * d.flat() ** 3, pan = d.from(-1, 1);
    if (d.flat() < 0.72) put(out, shape(band(hiss(0.018, d), d.from(1200, 3200), d.from(4500, 9000)), (t) => Math.exp(-t / 0.0035)), d.flat() * s, loud, pan, true);
    else { const f = d.from(900, 2600); put(out, wave(0.05, (t) => Math.sin(TAU * (f * t + f * 5 * t * t)) * Math.exp(-t / 0.011) * Math.min(1, t / 0.001)), d.flat() * s, loud * 0.4, pan, true); }
  }
}

export function rain(heavy: boolean): Stereo {
  const d = dice(heavy ? 41 : 37), s = 9;
  const sheet = (low: number, high: number) => looped(() => band(hiss(s + 1.2, d), low, high), s);
  // Gusts swell and fade, and come round with the loop.
  const gust = (c: number) => (t: number) => 1 + (heavy ? 0.2 : 0.12) * Math.sin((TAU * 2 * t) / s + c) + (heavy ? 0.13 : 0.06) * Math.sin((TAU * 5 * t) / s + c * 2);
  const out = [0, 1.1].map((c) => shape(heavy
    ? sum([sheet(350, 2200), 0.55], [sheet(2000, 9000), 0.42], [sheet(60, 260), 0.35])
    : sum([sheet(1600, 7500), 0.16], [sheet(400, 1500), 0.07]), gust(c))) as Stereo;
  drops(out, heavy ? 260 : 85, heavy ? 1.6 : 1.5, d);
  return finish(out, heavy ? 1.3 : 1.1, heavy ? 0.8 : 0.6, false);
}

/** Thunder a long way off. */
export function thunder(): Stereo {
  const d = dice(53), s = 5.5, out: Stereo = [secs(s), secs(s)];
  for (let k = 0; k < 9; k++) {
    const at = 0.05 + d.flat() ** 1.5 * 2.4, long = d.from(0.5, 1.5);
    put(out, shape(band(hiss(3, d), 28, d.from(90, 260)), (t) => Math.min(1, t / 0.05) * Math.exp(-t / long)), at, d.from(0.4, 1), d.from(-0.6, 0.6));
  }
  return finish(out, 1.5, 0.75);
}

// --- The whip --------------------------------------------------------------------------

const crack = (d: Dice, bite: number) => sum(
  [shape(hiss(0.22, d), (t) => Math.exp(-t / 0.0011)), 2.2 * bite],
  [shape(band(hiss(0.22, d), 1500, 7000), (t) => Math.exp(-t / 0.011)), 2],
  [shape(band(hiss(0.22, d), 350, 1400), (t) => Math.exp(-t / 0.02)), 1.3],
);
const swish = (d: Dice, s: number) => { const n = hiss(s, d), low = band(n, 500, 1600), high = band(n, 1500, 5200); return low.map((v, i) => { const u = i / low.length; return (v * (1 - u) + high[i]! * u) * u ** 2.2; }); };

/** Seconds into the whip sound that its tip cracks at the top of the swing. */
export const CRACK = 0.07;
/** Seconds into the whip sound that it lands. */
export const SNAP = 0.19;

/** The whip, in the order it is seen: up it goes, the tip cracks as it turns over at the top, and down it
 *  comes on the horse with a high, hard pop. */
export function whip(): Stereo {
  const d = dice(73), out: Stereo = [secs(1), secs(1)], c = crack(d, 1.3);
  // The pop sits high, around 500 Hz, and a very short, bright edge on the front of it makes the crack.
  const pop = sum([wave(0.2, (t) => Math.sin(TAU * (480 * t + 1.8 * (1 - Math.exp(-t / 0.004)))) * Math.exp(-t / 0.013)), 1.9], [shape(band(hiss(0.2, d), 1100, 3800), (t) => Math.exp(-t / 0.007)), 2.8]);
  const edge = shape(band(hiss(0.1, d), 3200, 11000), (t) => Math.exp(-t / 0.0035));
  // The crack: a tiny shock, all in the top octaves, over almost before it starts. It is driven hard, so it
  // stays as loud as the impact although it is far shorter.
  const tip = sum(
    [wave(0.06, (t) => Math.sin(TAU * (4300 * t + 11 * (1 - Math.exp(-t / 0.0011)))) * Math.exp(-t / 0.0024)), 2.4],
    [shape(band(hiss(0.06, d), 4200, 17000), (t) => Math.exp(-t / 0.0022)), 3.4],
    [shape(band(hiss(0.06, d), 3500, 12000), (t) => Math.exp(-t / 0.008)), 0.45],
  ).map((v) => Math.tanh(v * 1.8));
  put(out, swish(d, CRACK), 0, 0.4);
  put(out, tip, CRACK, 5.2);
  put(out, band(tip, 2500, 9000), CRACK + 0.16, 0.5, 0.7);
  put(out, swish(d, 0.09), SNAP - 0.09, 0.45);
  put(out, c, SNAP);
  put(out, pop, SNAP, 0.95);
  put(out, edge, SNAP, 2.2);
  put(out, c, SNAP + 0.024, 0.32, 0.3);
  put(out, band(c, 300, 2600), SNAP + 0.18, 0.14, -0.7);
  return finish(room(out, 0.45, 0.32, d), 2);
}
