// The TV's sounds, made in code (no recordings to license or download): a handful of short,
// quiet cues for the moments that matter. Each takes any audio context and a start time, so the
// same code plays live on the TV and renders to a file for listening.
//
// Browsers only allow sound after someone clicks, so the TV unlocks audio when the host starts
// the game.

export type Cue = 'dice' | 'toll' | 'gavel' | 'bell' | 'drumroll' | 'finale';

type Ctx = BaseAudioContext;

/** A short burst of filtered noise: the body of a click, a knock or a drum tap. */
function noise(ctx: Ctx, out: AudioNode, t: number, dur: number, freq: number, q: number, gain: number) {
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = q;
  const g = ctx.createGain();
  g.gain.value = gain;
  src.connect(f).connect(g).connect(out);
  src.start(t);
}

/** A sine (or other) tone with a quick attack and an exponential fade, optionally gliding in pitch. */
function tone(ctx: Ctx, out: AudioNode, t: number, freq: number, dur: number, gain: number, opts: { to?: number; type?: OscillatorType; attack?: number } = {}) {
  const o = ctx.createOscillator();
  o.type = opts.type ?? 'sine';
  o.frequency.setValueAtTime(freq, t);
  if (opts.to) o.frequency.exponentialRampToValueAtTime(opts.to, t + dur);
  const g = ctx.createGain();
  const a = opts.attack ?? 0.005;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + dur + 0.05);
}

/** One die bouncing to rest: each bounce closer and softer than the last, like a real one. */
function bounces(ctx: Ctx, out: AudioNode, t: number, pitch: number, body: number, count: number, gap: number, gain: number, q = 5) {
  let at = t;
  let g = gain;
  let d = gap;
  for (let i = 0; i < count; i++) {
    noise(ctx, out, at, 0.03, body * (0.9 + Math.random() * 0.2), q, g);
    tone(ctx, out, at, pitch * (0.97 + Math.random() * 0.06), 0.05, g * 0.25, { type: 'triangle' });
    at += d;
    d *= 0.62;
    g *= 0.68;
  }
}

/**
 * Dice on a wooden table: two dice bouncing to rest, with a hollow knock to each landing, then
 * one tips over onto its face a moment later. The last knock lands DICE_LAND_MS after the start,
 * which the TV lines up with the moment its dice stop.
 */
function dice(ctx: Ctx, out: AudioNode, t: number) {
  bounces(ctx, out, t, 520, 1100, 6, 0.17, 0.75, 4);
  bounces(ctx, out, t + 0.035, 610, 1300, 6, 0.15, 0.6, 4);
  tipOver(ctx, out, t + 0.49);
}

/** From the start of the dice cue to its last knock, in milliseconds. */
export const DICE_LAND_MS = 540;

/** A single die rolling over once more: a small knock and a tiny settle. */
function tipOver(ctx: Ctx, out: AudioNode, t: number, level = 1) {
  noise(ctx, out, t, 0.035, 1150, 4, 0.34 * level);
  tone(ctx, out, t, 540, 0.06, 0.09 * level, { type: 'triangle' });
  noise(ctx, out, t + 0.05, 0.025, 1250, 4, 0.1 * level);
}

/** A big toll: a low, soft thunk with a coin's glint on top. */
function toll(ctx: Ctx, out: AudioNode, t: number) {
  tone(ctx, out, t, 150, 0.35, 0.5, { to: 70 });
  noise(ctx, out, t, 0.05, 900, 2, 0.25);
  tone(ctx, out, t + 0.06, 2093, 0.25, 0.06);
  tone(ctx, out, t + 0.1, 2637, 0.3, 0.05);
}

/** An auction closes: two knocks of a wooden gavel. */
function gavel(ctx: Ctx, out: AudioNode, t: number) {
  for (const [dt, g] of [
    [0, 0.6],
    [0.22, 0.75],
  ] as const) {
    noise(ctx, out, t + dt, 0.06, 1100, 3, g);
    tone(ctx, out, t + dt, 620, 0.09, g * 0.35, { to: 380, type: 'triangle' });
  }
}

/** Earnings season: one struck bell, its overtones fading slowly. */
function bell(ctx: Ctx, out: AudioNode, t: number) {
  const base = 784; // G5
  for (const [ratio, g, dur] of [
    [1, 0.3, 2.4],
    [2.01, 0.12, 1.6],
    [2.76, 0.08, 1.2],
    [4.07, 0.04, 0.8],
    [0.5, 0.08, 2.6],
  ] as const)
    tone(ctx, out, t, base * ratio, dur, g, { attack: 0.004 });
}

/** A roll-off: a drumroll that swells, then one hit. */
function drumroll(ctx: Ctx, out: AudioNode, t: number) {
  const len = 1.5;
  let at = t;
  while (at < t + len) {
    const p = (at - t) / len;
    noise(ctx, out, at, 0.05, 300 + Math.random() * 120, 1.2, 0.12 + p * 0.35);
    at += 0.042 + Math.random() * 0.01;
  }
  noise(ctx, out, t + len + 0.02, 0.25, 180, 0.8, 0.9);
  tone(ctx, out, t + len + 0.02, 110, 0.4, 0.4, { to: 55 });
}

/** The game ends: a warm major chord that blooms and fades. */
function finale(ctx: Ctx, out: AudioNode, t: number) {
  const notes = [261.63, 329.63, 392.0, 523.25]; // C4 E4 G4 C5
  notes.forEach((f, i) => {
    tone(ctx, out, t + i * 0.09, f, 2.8, 0.12, { attack: 0.06, type: 'triangle' });
    tone(ctx, out, t + i * 0.09, f * 2, 2.0, 0.03, { attack: 0.06 });
  });
}

const CUES: Record<Cue, (ctx: Ctx, out: AudioNode, t: number) => void> = { dice, toll, gavel, bell, drumroll, finale };

/** How long each cue runs, for rendering. */
export const CUE_SECONDS: Record<Cue, number> = { dice: 0.8, toll: 0.6, gavel: 0.6, bell: 2.8, drumroll: 2.1, finale: 3.2 };

/** Evens out how loud each cue lands, so none jumps out over the others. */
const TRIM: Record<Cue, number> = { dice: 2.6, toll: 1.7, gavel: 1.9, bell: 1.3, drumroll: 1.05, finale: 1.6 };

/** Plays a cue into a context's output (through a master volume). */
export function playCue(ctx: Ctx, cue: Cue, at = ctx.currentTime, volume = 0.7) {
  const master = ctx.createGain();
  master.gain.value = volume * TRIM[cue];
  // A gentle limiter so stacked cues never clip.
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -10;
  comp.ratio.value = 6;
  master.connect(comp).connect(ctx.destination);
  CUES[cue](ctx, master, at);
}
