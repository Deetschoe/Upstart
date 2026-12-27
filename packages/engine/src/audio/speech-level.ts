/** How loud the people of the city talk, next to everything else. Kept between visits. */

const KEY = 'grandfun.voices';

type LevelStorage = Pick<Storage, 'getItem' | 'setItem'>;

function browserStorage(): LevelStorage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    // Blocked storage throws on the property itself. The choice then lasts one visit.
    return null;
  }
}

/** `0`–`1`. Full where nothing readable was kept. */
export function loadSpeechLevel(storage: LevelStorage | null = browserStorage()): number {
  try {
    const text = storage?.getItem(KEY) ?? '';
    const level = text === '' ? NaN : Number(text);
    return Number.isFinite(level) ? Math.max(0, Math.min(1, level)) : 1;
  } catch {
    return 1;
  }
}

export function saveSpeechLevel(
  level: number,
  storage: LevelStorage | null = browserStorage(),
): void {
  try {
    storage?.setItem(KEY, String(level));
  } catch {
    // Full or blocked. It still holds for this visit.
  }
}
