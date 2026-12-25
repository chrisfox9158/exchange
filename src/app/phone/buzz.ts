// A short buzz on the phone when, and only when, the game is waiting on you: your turn, a
// decision that's yours, an offer to answer, a vote you hold shares in, or an auction opening.
// One pulse per new thing; never for bids, broadcasts, or anything that doesn't need you.
// Browsers on iPhone don't let web pages vibrate, so there it does nothing.

import { useEffect, useRef, useState } from 'react';
import type { GameState } from '../../engine/state';

const KEY = 'exchange.buzz';

/** Everything currently waiting on this player, each as a stable key. */
export function waitingOn(state: GameState, me: string): string[] {
  const p = state.players[me];
  if (!p || p.out || state.phase.kind === 'game-over') return [];
  const keys: string[] = [];
  const ph = state.phase;
  const current = state.turnOrder[state.current];
  if (ph.kind === 'roll' && current === me) keys.push(`turn:${state.round}:${state.current}`);
  if (ph.kind === 'buy-lot' && current === me) keys.push(`buy:${ph.lotId}`);
  if (ph.kind === 'company-offer' && ph.ceo === me) keys.push(`company:${ph.ticker}:${ph.lotId}`);
  if (ph.kind === 'buyout-offer' && ph.owner === me) keys.push(`buyout:${ph.lotId}`);
  if (ph.kind === 'buyout-force' && ph.ceo === me) keys.push(`force:${ph.lotId}`);
  if (ph.kind === 'join-offer' && ph.owner === me) keys.push(`join:${ph.lotId}`);
  if (ph.kind === 'founders' && ph.offers.some((o) => o.owner === me && ph.answers[o.lotId] === undefined)) keys.push(`founders:${ph.ticker}`);
  if (ph.kind === 'vote' && ph.challenger !== me && (state.companies[ph.ticker].holdings[me] ?? 0) > 0 && !(me in ph.votes)) keys.push(`vote:${ph.ticker}:${ph.challenger}`);
  // An auction opening: once per thing up for sale, not for every bid.
  if ((ph.kind === 'auction' || ph.kind === 'fire-sale') && !p.inHolding) {
    const what = ph.kind === 'fire-sale' ? `fire:${ph.lots[0]}` : ph.item.kind === 'lot' ? `lot:${ph.item.lotId}` : `ipo:${ph.item.ticker}:${ph.item.blocksLeft}`;
    if (!(ph.kind === 'fire-sale' && ph.player === me)) keys.push(`auction:${state.round}:${what}`);
  }
  for (const d of state.deals) if (d.to === me) keys.push(`deal:${d.id}`);
  return keys;
}

export function canBuzz(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
}

/** Buzzes once for each new thing waiting on this player, while the screen is showing it. */
export function useBuzz(state: GameState, me: string, paced: boolean): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(() => {
    try {
      return localStorage.getItem(KEY) !== 'off';
    } catch {
      return true;
    }
  });
  const seen = useRef<Set<string> | null>(null);
  const seenFor = useRef<string | null>(null);
  useEffect(() => {
    // Wait until the TV has caught up, so the buzz comes with the card it's about.
    if (paced) return;
    const now = waitingOn(state, me);
    // The first look (or a switch to another seat) only learns what's already waiting.
    if (seen.current === null || seenFor.current !== me) {
      seenFor.current = me;
      seen.current = new Set(now);
      return;
    }
    const fresh = now.some((k) => !seen.current!.has(k));
    for (const k of now) seen.current.add(k);
    if (fresh && on && canBuzz()) {
      try {
        navigator.vibrate(120);
      } catch {
        // Some browsers refuse without a recent tap; nothing to do.
      }
    }
  }, [state, me, paced, on]);
  const set = (v: boolean) => {
    setOn(v);
    try {
      localStorage.setItem(KEY, v ? 'on' : 'off');
    } catch {
      // Private browsing: the choice lasts until the page closes.
    }
  };
  return [on, set];
}
