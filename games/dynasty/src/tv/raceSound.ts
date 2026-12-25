// Plays the race on the TV: the starting horn, the gate, the weather, and every horse from where
// the camera hears it. Sounds are made in synth.ts; this decides when, where and how loud.
import { openAudio, soundSettings } from '@shared/audio';
import type { Weather } from '../engine/weather';
import type { Heard } from './hearing';
import { hoof, rain, RATE, SNAP, start, thunder, whip, type Going, type Stereo } from './synth';

const LEVEL = { start: 0.85, light: 0.2, heavy: 0.34, thunder: 0.4, hoof: 0.62, whip: 0.8 };
interface Voice {
  dull: BiquadFilterNode;
  side: StereoPannerNode;
  loud: GainNode;
}

export class RaceSound {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private clear: GainNode | null = null;
  private voices: Voice[] = [];
  private bed: { node: AudioBufferSourceNode; loud: GainNode; of: Weather } | null = null;
  private made = new Map<string, AudioBuffer[]>();
  private next = 0;
  private rumble = 0;

  /** Opens the speakers. Browsers allow this only after a click. */
  private open(): AudioContext | null {
    const ctx = openAudio();
    if (!ctx || ctx.state !== 'running') return null;
    if (this.ctx !== ctx || !this.out) {
      this.ctx = ctx;
      const squash = ctx.createDynamicsCompressor(); // so eight horses at once never crackle
      squash.threshold.value = -14;
      squash.ratio.value = 5;
      this.out = ctx.createGain();
      this.out.connect(squash).connect(ctx.destination);
      this.clear = ctx.createGain(); // the start skips that, so the gate can't make the horn dip
      this.clear.connect(ctx.destination);
      this.voices = Array.from({ length: 8 }, () => {
        const dull = ctx.createBiquadFilter(), side = ctx.createStereoPanner(), loud = ctx.createGain();
        dull.type = 'lowpass';
        dull.Q.value = 0.3;
        loud.gain.value = 0;
        dull.connect(side).connect(loud).connect(this.out!);
        return { dull, side, loud };
      });
    }
    const s = soundSettings();
    for (const g of [this.out, this.clear!]) g.gain.setTargetAtTime(s.on ? s.volume : 0, ctx.currentTime, 0.05);
    return ctx;
  }

  private get(ctx: AudioContext, name: string, make: () => Stereo | Float32Array[], apart = false): AudioBuffer[] {
    let b = this.made.get(name);
    if (!b) {
      const x = make();
      const wrap = (chans: Float32Array[]) => {
        const buf = ctx.createBuffer(chans.length, chans[0]!.length, RATE);
        chans.forEach((c, i) => buf.getChannelData(i).set(c));
        return buf;
      };
      b = apart ? x.map((c) => wrap([c])) : [wrap(x)];
      this.made.set(name, b);
    }
    return b;
  }
  private play(ctx: AudioContext, b: AudioBuffer, to: AudioNode, gain: number, after = 0, rate = 1) {
    const n = ctx.createBufferSource(), g = ctx.createGain();
    n.buffer = b;
    n.playbackRate.value = rate;
    g.gain.value = gain;
    n.connect(g).connect(to);
    n.start(ctx.currentTime + Math.max(0, after));
  }

  /** Makes the race's sounds ahead of time, so the start never stutters. Call from the click that starts it. */
  ready(on: Going, weather: Weather) {
    const ctx = this.open();
    if (!ctx) return;
    this.horn(ctx);
    this.hooves(ctx, on);
    this.whip(ctx);
    this.weather(weather);
  }
  private horn = (ctx: AudioContext) => this.get(ctx, 'start', start)[0]!;
  private hooves = (ctx: AudioContext, on: Going) => this.get(ctx, on, () => hoof(on), true);
  private whip = (ctx: AudioContext) => this.get(ctx, 'whip', () => { const [l, r] = whip(); return [l.map((v, i) => (v + r[i]!) / 2)]; }, true)[0]!;

  /** Seconds the speakers take to be heard. Taken off every sound that has to match the picture. */
  private lag = (ctx: AudioContext) => Math.min(0.2, ctx.outputLatency || ctx.baseLatency || 0);

  /** The start, `after` seconds from now. */
  start(after: number) {
    const ctx = this.open();
    if (!ctx) return;
    this.play(ctx, this.horn(ctx), this.clear!, LEVEL.start, after - this.lag(ctx));
  }

  /** The weather has no one place it comes from. Call every frame: it starts, changes and stops itself. */
  weather(w: Weather) {
    const ctx = this.open();
    if (!ctx) return;
    if (this.bed?.of !== w) {
      this.hush();
      if (w === 'light' || w === 'heavy') {
        const node = ctx.createBufferSource(), loud = ctx.createGain();
        node.buffer = this.get(ctx, w, () => rain(w === 'heavy'))[0]!;
        node.loop = true;
        loud.gain.value = 0;
        loud.gain.setTargetAtTime(LEVEL[w], ctx.currentTime, 0.4);
        node.connect(loud).connect(this.out!);
        node.start();
        this.bed = { node, loud, of: w };
        this.rumble = ctx.currentTime + 6;
      }
    }
    if (w === 'heavy' && ctx.currentTime > this.rumble) {
      this.rumble = ctx.currentTime + 16 + Math.random() * 18;
      this.play(ctx, this.get(ctx, 'thunder', thunder)[0]!, this.out!, LEVEL.thunder * (0.5 + Math.random() * 0.5));
    }
  }
  hush() {
    if (!this.bed || !this.ctx) return;
    this.bed.loud.gain.setTargetAtTime(0, this.ctx.currentTime, 0.2);
    this.bed.node.stop(this.ctx.currentTime + 1.2);
    this.bed = null;
  }

  /** Moves a horse's sound to where the camera now sees it. A cut jumps; a drift glides. */
  place(horse: number, h: Heard, cut: boolean) {
    const v = this.voices[horse], ctx = this.ctx;
    if (!v || !ctx) return;
    const k = cut ? 0.004 : 0.05;
    v.loud.gain.setTargetAtTime(h.gain, ctx.currentTime, k);
    v.side.pan.setTargetAtTime(h.pan, ctx.currentTime, k);
    v.dull.frequency.setTargetAtTime(h.crisp, ctx.currentTime, k);
  }
  /** One hoof landing. `force` is 0 to 1. */
  land(horse: number, on: Going, force: number, after: number) {
    const ctx = this.ctx, v = this.voices[horse];
    if (!ctx || !v || !soundSettings().on) return;
    const set = this.hooves(ctx, on);
    this.next = (this.next + 5) % set.length;
    this.play(ctx, set[this.next]!, v.dull, LEVEL.hoof * force * (0.85 + Math.random() * 0.3), after - this.lag(ctx), 0.94 + Math.random() * 0.12);
  }
  /** One horse's whip, with its snap `after` seconds from now. */
  strike(horse: number, after: number) {
    const ctx = this.ctx, v = this.voices[horse];
    if (!ctx || !v || !soundSettings().on) return;
    this.play(ctx, this.whip(ctx), v.dull, LEVEL.whip, after - SNAP - this.lag(ctx));
  }
}
