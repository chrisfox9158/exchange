import { describe, expect, it } from 'vitest';
import { hear } from '../src/tv/hearing';
import { CRACK, gateSteel, hoof, horn, rain, RATE, SNAP, start, thunder, whip } from '../src/tv/synth';

const level = (x: Float32Array, from: number, to: number) => {
  let s = 0;
  const a = Math.floor(from * RATE), b = Math.floor(to * RATE);
  for (let i = a; i < b; i++) s += (x[i] ?? 0) ** 2;
  return Math.sqrt(s / (b - a));
};

describe('hearing a horse from the camera', () => {
  it('fades and dulls with distance', () => {
    const [near, mid, far] = [7, 17, 45].map((d) => hear(0, -2, d, 30));
    expect(near!.gain).toBeGreaterThan(mid!.gain * 2);
    expect(mid!.gain).toBeGreaterThan(far!.gain * 2);
    expect(near!.crisp).toBeGreaterThan(far!.crisp);
  });
  it('comes from the side the horse is on in the picture, whatever the zoom', () => {
    expect(hear(0, -2, 17, 30).pan).toBe(0);
    expect(hear(-3, -2, 17, 30).pan).toBeLessThan(-0.2);
    expect(hear(3, -2, 17, 30).pan).toBeGreaterThan(0.2);
    // The same spot is nearer the edge of a tighter shot, and sounds closer in it.
    expect(hear(3, -2, 17, 24).pan).toBeGreaterThan(hear(3, -2, 17, 44).pan);
    expect(hear(3, -2, 17, 24).gain).toBeGreaterThan(hear(3, -2, 17, 44).gain);
    expect(Math.abs(hear(500, 0, 1, 30).pan)).toBeLessThanOrEqual(0.9);
  });
});

describe('the sounds', () => {
  it('are sound, and never too loud', () => {
    for (const x of [...start(), ...gateSteel(), ...whip(), ...thunder(), ...rain(false), ...rain(true), ...hoof('dirt'), ...hoof('turf'), ...hoof('mud')]) {
      let top = 0;
      for (const v of x) top = Math.max(top, Number.isFinite(v) ? Math.abs(v) : 99);
      expect(top).toBeGreaterThan(0.2);
      expect(top).toBeLessThanOrEqual(1);
    }
  });
  it('start the horn at once, and let it ring out round the stand', () => {
    const [l] = horn(430, 1.5);
    const note = level(l, 0.6, 1.2);
    expect(level(l, 0.003, 0.03)).toBeGreaterThan(note * 0.5);
    expect(level(l, 1.7, 1.9)).toBeGreaterThan(note * 0.02);
    expect(level(l, 1.7, 1.9)).toBeLessThan(note * 0.4);
    expect(level(l, 3, 3.15)).toBeLessThan(note * 0.02);
  });
  it('crack the whip at the top of the swing, then land it where the picture expects', () => {
    const [l] = whip();
    const quiet = level(l, SNAP - 0.08, SNAP - 0.055);
    expect(level(l, CRACK, CRACK + 0.015)).toBeGreaterThan(quiet * 3);
    expect(level(l, SNAP, SNAP + 0.02)).toBeGreaterThan(quiet * 3);
    expect(level(l, 0, CRACK - 0.005)).toBeLessThan(level(l, CRACK, CRACK + 0.015) / 3);
  });
});
