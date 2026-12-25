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

/** Dice: a quick rattle of clicks that slows as they settle. */
function dice(ctx: Ctx, out: AudioNode, t: number) {
  let at = t;
  for (let i = 0; i < 9; i++) {
    noise(ctx, out, at, 0.025, 2600 + Math.random() * 1800, 6, 0.55 - i * 0.04);
    at += 0.045 + i * 0.012 + Math.random() * 0.02;
  }
  // The last two land with a little more weight.
  noise(ctx, out, at + 0.04, 0.04, 1600, 4, 0.45);
  noise(ctx, out, at + 0.11, 0.04, 1400, 4, 0.35);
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
export const CUE_SECONDS: Record<Cue, number> = { dice: 1.1, toll: 0.6, gavel: 0.6, bell: 2.8, drumroll: 2.1, finale: 3.2 };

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
