/**
 * The sound pack in memory: fetched after the game is up, a group at a time.
 *
 * One for the page and not one per mixer, because the menus have an audio context of their own
 * (see `ui-sound.ts`) and a decoded buffer can be played by any of them.
 *
 * Decoded at the rate the files were made at. `AudioContext.decodeAudioData` would resample to
 * the sound card's, which is half as much memory again for nothing that can be heard.
 */

import { deviceProfile } from '../render/device-profile.js';
import { CUE_NAMES, CUES, cueUrl, type CueGroup, type CueName } from './cues.js';
import { publicRecording, type Recording } from './public-sounds.js';

const fileHz = (): number => deviceProfile().soundHz;
/** Few enough that streaming the street is not held up behind footsteps. */
const AT_ONCE = 4;

export interface CueBank {
  /** Decoded, or `undefined` for not yet and for never. */
  take(name: CueName, take: number): AudioBuffer | undefined;
  /** Whether everything in the group has been fetched, or given up on. */
  ready(group: CueGroup): boolean;
  /** One group after another, in the order asked. Asking twice is asking once. */
  load(group: Exclude<CueGroup, 'ambience'>): Promise<void>;
  /** One cue on its own, for loops that are only wanted somewhere. */
  loadCue(name: CueName): Promise<void>;
  /** Lets go of a loop's memory. It comes back from the browser's cache if it is wanted again. */
  forget(name: CueName): void;
  /** From here on, only what a public copy of the game has. Said once, before anything loads. */
  publishedOnly(): void;
  /** Files that could not be used, and the seconds of sound held. For tests and the console. */
  readonly failed: readonly string[];
  readonly heldS: number;
}

export interface CueBankOptions {
  /** Injected for tests. */
  readonly decode?: (url: string) => Promise<AudioBuffer>;
}

async function fetchAndDecode(url: string): Promise<AudioBuffer> {
  const response = await fetch(url, { priority: 'low' });
  if (!response.ok) {
    throw new Error(`HTTP ${String(response.status)}`);
  }
  const bytes = await response.arrayBuffer();
  return new OfflineAudioContext(1, 1, fileHz()).decodeAudioData(bytes);
}

export function createCueBank(options: CueBankOptions = {}): CueBank {
  const decode = options.decode ?? fetchAndDecode;
  const buffers = new Map<string, AudioBuffer>();
  const failed: string[] = [];
  const pending = new Map<CueName, Promise<void>>();
  const groups = new Map<CueGroup, Promise<void>>();
  const done = new Set<CueGroup>();
  let queue: Promise<void> = Promise.resolve();
  let isPublic = false;

  function urlOf(name: CueName, take: number): string | null {
    const from: Recording | null = isPublic ? publicRecording(name, take) : { name, take };
    return from === null ? null : cueUrl(from.name, from.take);
  }

  async function fetchTake(url: string): Promise<void> {
    if (buffers.has(url) || failed.includes(url)) {
      return;
    }
    try {
      buffers.set(url, await decode(url));
    } catch (error: unknown) {
      // Once per file. The game carries on without it, or with the sound it had before.
      failed.push(url);
      console.warn(`Sound unavailable, continuing without it: ${url}`, error);
    }
  }

  async function fetchAll(files: readonly string[]): Promise<void> {
    let next = 0;
    const work = async (): Promise<void> => {
      for (let file = files[next++]; file !== undefined; file = files[next++]) {
        await fetchTake(file);
      }
    };
    await Promise.all(Array.from({ length: AT_ONCE }, work));
  }

  const filesOf = (names: readonly CueName[]): string[] => {
    const urls = names.flatMap((name) =>
      Array.from({ length: CUES[name].takes }, (_, take) => urlOf(name, take)),
    );
    return [...new Set(urls)].filter((url) => url !== null);
  };

  return {
    take: (name, take) => buffers.get(urlOf(name, take) ?? ''),
    ready: (group) => done.has(group),
    load(group) {
      let loading = groups.get(group);
      if (loading === undefined) {
        const files = filesOf(CUE_NAMES.filter((name) => CUES[name].group === group));
        loading = queue.then(() => fetchAll(files)).then(() => void done.add(group));
        queue = loading;
        groups.set(group, loading);
      }
      return loading;
    },
    loadCue(name) {
      let loading = pending.get(name);
      if (loading === undefined) {
        loading = fetchAll(filesOf([name]));
        pending.set(name, loading);
      }
      return loading;
    },
    forget(name) {
      pending.delete(name);
      for (const url of filesOf([name])) buffers.delete(url);
    },
    publishedOnly() {
      isPublic = true;
    },
    failed,
    get heldS() {
      let seconds = 0;
      for (const buffer of buffers.values()) {
        seconds += buffer.duration;
      }
      return seconds;
    },
  };
}

/** The page's one copy of the pack. */
export const CUE_BANK: CueBank = createCueBank();
