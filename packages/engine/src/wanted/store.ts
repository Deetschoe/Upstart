/** Being wanted outlives a reload, or pressing F5 would be the best way to get away. */

import { MOST_STARS, type WantedRecord } from './rules.js';

const KEY = 'upstart.wanted';
/** After this long away from the game nobody remembers what it was about. */
const REMEMBERED_MS = 10 * 60 * 1000;

export type WantedIn = 'free' | 'career';

interface Saved extends WantedRecord {
  readonly mode: WantedIn;
  readonly atMs: number;
}

const isAmount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0;

function read(text: string | null): Saved | null {
  if (text === null) return null;
  try {
    const raw: unknown = JSON.parse(text);
    if (typeof raw !== 'object' || raw === null) return null;
    const { stars, sinceS, mode, atMs } = raw as Partial<Record<keyof Saved, unknown>>;
    if (!isAmount(stars) || !Number.isInteger(stars) || stars < 1 || stars > MOST_STARS) {
      return null;
    }
    if (!isAmount(sinceS) || !isAmount(atMs)) return null;
    if (mode !== 'free' && mode !== 'career') return null;
    return { stars, sinceS, mode, atMs };
  } catch {
    return null;
  }
}

export interface WantedStore {
  load(nowMs: number): WantedRecord | null;
  save(record: WantedRecord | null, nowMs: number): void;
}

export function createWantedStore(
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null,
  mode: WantedIn,
): WantedStore {
  let has = false;
  const attempt = <T>(what: () => T): T | null => {
    try {
      return what();
    } catch {
      // Storage that is full or forbidden costs the player a reload, not the game.
      return null;
    }
  };
  return {
    load(nowMs): WantedRecord | null {
      const saved = read(attempt(() => storage?.getItem(KEY) ?? null));
      if (saved === null) return null;
      // What the other mode has to settle is left for when it is played again.
      if (saved.mode !== mode) return null;
      has = true;
      const awayMs = nowMs - saved.atMs;
      if (awayMs < 0 || awayMs > REMEMBERED_MS) return null;
      return { stars: saved.stars, sinceS: saved.sinceS };
    },
    save(record, nowMs): void {
      if (record === null) {
        if (has) attempt(() => storage?.removeItem(KEY));
        has = false;
        return;
      }
      has = true;
      attempt(() => storage?.setItem(KEY, JSON.stringify({ ...record, mode, atMs: nowMs })));
    },
  };
}
