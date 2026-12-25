// A plain computer stable. It uses the same actions as a player and looks only at its own horses.
import { cardsOf, type Slot } from '../engine/calendar';
import { ABILITIES } from '../engine/horse';
import { abilitiesNow, tired } from '../engine/life';
import { barred, horsesOf, PLAIN_PRICE, stableOf, type GameHorse, type Season, type SeasonAction } from '../engine/season';

const worth = (h: GameHorse) => ABILITIES.reduce((n, k) => n + abilitiesNow(h.life)[k], 0) / 5 - tired(h.life.condition);

/** Everything this stable wants to do in the current step, ending with Ready. */
export function manage(st: Season, id: string): SeasonAction[] {
  const s = stableOf(st, id)!;
  const { step, week } = st.now;
  const racing = horsesOf(st, id, 'racing');
  const out: SeasonAction[] = [];
  if (step === 'auction') {
    // Old horses go, and the barn is kept at three or four with something for the classics.
    const kept = racing.filter((h) => h.life.age < 8);
    for (const h of racing) if (h.life.age >= 8) out.push({ type: 'retire', stable: id, horse: h.id, to: 'away' });
    let free = s.stalls.racing - kept.length, cash = s.cash;
    const buy = (age: 2 | 3) => {
      if (free <= 0 || cash < PLAIN_PRICE * 2) return;
      out.push({ type: 'buyPlain', stable: id, age });
      free--;
      cash -= PLAIN_PRICE;
    };
    if (!kept.some((h) => h.life.age === 3)) buy(3);
    if (!kept.some((h) => h.life.age === 2)) buy(2);
  }
  if (step === 'ranch') {
    const mean = racing.reduce((n, h) => n + h.life.condition, 0) / Math.max(1, racing.length);
    if (s.bye === null && week >= 2 && week < 6 && mean < 62) out.push({ type: 'bye', stable: id, on: true });
    else for (const h of racing) {
      const least = ABILITIES.reduce((a, b) => (h.life.trained[b] < h.life.trained[a] ? b : a));
      out.push({ type: 'job', stable: id, horse: h.id, job: h.life.condition < 65 ? { name: 'rest', hard: false } : { name: least, hard: h.life.condition > 90 } });
    }
  }
  if (step === 'prep') {
    let left = racing.filter((h) => h.life.condition >= 45);
    for (const slot of (['main', 'minor'] as Slot[])) {
      if (slot === 'minor' && s.bye === week) break;
      const best = left.filter((h) => !barred(st, h, slot)).sort((a, b) => worth(b) - worth(a))[0];
      if (!best || (slot === 'minor' && cardsOf(week).minor.claiming && worth(best) > 78)) continue; // don't risk a good one in a claimer
      out.push({ type: 'enter', stable: id, slot, horse: best.id });
      left = left.filter((h) => h !== best);
    }
  }
  out.push({ type: 'ready', stable: id, on: true });
  return out;
}
