/**
 * Where somebody was, for a page that has to start over without having been asked to.
 *
 * Kept for this tab alone, and only between the moment the game goes and the next start: a page
 * that is left or reloaded on purpose opens with the menu, as ever.
 */

import type { SessionMode } from '@upstart/engine';

type TabStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export interface Comeback {
  readonly mode: SessionMode;
  /** `null` where the game had not come far enough to know. */
  readonly at: { readonly x: number; readonly z: number; readonly headingRad: number } | null;
  readonly sinceMs: number;
  /** How often in a row the picture was lost right after it had come back. */
  readonly losses: number;
}

const KEY = 'upstart.comeback';
/** Whoever comes back later than this wants the menu. */
export const STALE_MS = 60 * 60 * 1000;

const MODES: readonly SessionMode[] = ['career', 'mission', 'story', 'free'];

function readPlace(value: unknown): Comeback['at'] {
  if (typeof value !== 'object' || value === null) return null;
  const { x, z, headingRad } = value as Record<string, unknown>;
  const isWhole = [x, z, headingRad].every((one) => Number.isFinite(one));
  return isWhole ? (value as NonNullable<Comeback['at']>) : null;
}

export function keepComeback(storage: TabStorage | null, comeback: Comeback | null): void {
  try {
    if (comeback === null) storage?.removeItem(KEY);
    else storage?.setItem(KEY, JSON.stringify(comeback));
  } catch {
    // Then the menu opens.
  }
}

/** What was kept, once: if that start fails too, the next one opens the menu. */
export function takeComeback(storage: TabStorage | null, nowMs: number): Comeback | null {
  let kept: unknown;
  try {
    kept = JSON.parse(storage?.getItem(KEY) ?? 'null');
  } catch {
    kept = null;
  }
  keepComeback(storage, null);
  if (typeof kept !== 'object' || kept === null) return null;
  const { mode, at, sinceMs, losses } = kept as Record<string, unknown>;
  const known = MODES.find((one) => one === mode);
  if (known === undefined || typeof sinceMs !== 'number' || typeof losses !== 'number') return null;
  if (nowMs - sinceMs > STALE_MS) return null;
  return { mode: known, at: readPlace(at), sinceMs, losses };
}
