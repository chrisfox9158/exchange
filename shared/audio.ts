// The TV's sound: one audio context for the page, opened on the host's first click (browsers
// don't allow sound before that), with a mute switch and a volume that persist.

import { playCue, type Cue } from './sound';

// One sound setting for the whole site. Older Exchange-only saves are still read.
const KEY = 'tabletop.sound';
const OLD_KEY = 'exchange.sound';

let ctx: AudioContext | null = null;
let settings = load();

function load(): { on: boolean; volume: number } {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? localStorage.getItem(OLD_KEY) ?? '');
    if (typeof s.on === 'boolean' && typeof s.volume === 'number') return s;
  } catch {
    // Nothing saved, or storage is off.
  }
  return { on: true, volume: 0.7 };
}

/** Opens (or wakes) the audio context. Call from a click: the game's Start button, or any tap on the TV. */
export function unlockAudio() {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
  } catch {
    ctx = null;
  }
}

/** The page's audio context, for a game that makes its own sounds. Null until a click has opened it. */
export function openAudio(): AudioContext | null {
  return ctx;
}

export function soundSettings() {
  return settings;
}

export function setSoundSettings(next: { on: boolean; volume: number }) {
  settings = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Private browsing: lasts until the page closes.
  }
}

/** Plays a cue at a wall-clock time (epoch ms), now if that's passed. Silent if muted or locked. */
export function playAt(cue: Cue, at: number) {
  if (!settings.on || !ctx || ctx.state !== 'running') return;
  const delay = Math.max(0, (at - Date.now()) / 1000);
  playCue(ctx, cue, ctx.currentTime + delay, settings.volume);
}
