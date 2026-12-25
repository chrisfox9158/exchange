import { useRef } from 'react';

/**
 * Returns the last value seen while `hold` was false. Screens use it to keep showing the
 * old numbers while the board is still animating, so the result isn't spoiled early.
 */
export function useHeld<T>(value: T, hold: boolean): T {
  const ref = useRef(value);
  if (!hold) ref.current = value;
  return ref.current;
}
