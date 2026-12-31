/**
 * The music while the police are after the player: one piece more for every star.
 *
 * The game has its own, composed by `scripts/sound-pack/chase.py`: four layers of one loop that
 * play together, so a star is one more of them fading in. Whoever runs a copy may have tracks of
 * their own as well, one a star, cut by `scripts/sound-pack/music.py` into a folder that is not
 * published. Then those play, one fading over into the next, and the layers never load.
 *
 * Nothing is fetched before the first star, and nothing is decoded on the thread that draws.
 */

import { deviceProfile } from '../render/device-profile.js';
import { MOST_STARS } from '../wanted/rules.js';
import type { Tape } from './tape.js';

const LAYERS = '/content/sounds/chase/layer-';
const TRACKS = '/local/wanted-music/star-';
const fileHz = (): number => deviceProfile().soundHz;
/** See `WRAP_S` in `scripts/sound-pack/build.py`. */
const PAD_S = 0.1;
/** Under every effect and every voice: a crash is three times this. */
const GAIN = 0.3;
/** The first layers have the piece to themselves, and are brought up to what four of them are. */
const MAKE_UP = Object.freeze([1.55, 1.25, 1.1, 1]);
const CROSS_S = 1.6;
const LEAVE_S = 3.5;
/** Of its level, behind a menu that does not stop the world. */
const DUCKED = 0.3;

export interface ChaseMusic {
  /** `0` fades it out. Asking for what is playing already is nothing. */
  play(stars: number): void;
  duck(isDucked: boolean): void;
  /** From the settings. */
  setGain(gain: number): void;
  dispose(): void;
}

export interface ChaseMusicOptions {
  readonly hasOwnTracks: () => boolean;
  /** Slows it with everything else. */
  readonly tape?: Tape;
  /** Injected for tests. */
  readonly decode?: (url: string) => Promise<AudioBuffer | null>;
}

let ownTracks = false;

/** Said once by a build that has the folder. Without it the game does not ask. */
export function useOwnChaseMusic(): void {
  ownTracks = true;
}

export const hasOwnChaseMusic = (): boolean => ownTracks;

async function fetchLoop(url: string): Promise<AudioBuffer | null> {
  try {
    const response = await fetch(url, { priority: 'low' });
    // A development server answers a missing file with the page itself.
    const kind = response.headers.get('content-type') ?? '';
    if (!response.ok || kind.startsWith('text/')) return null;
    const bytes = await response.arrayBuffer();
    return await new OfflineAudioContext(1, 1, fileHz()).decodeAudioData(bytes);
  } catch {
    return null;
  }
}

interface Voice {
  readonly gain: GainNode;
  source: AudioBufferSourceNode | null;
  target: number;
}

export function createChaseMusic(
  context: AudioContext,
  output: AudioNode,
  { hasOwnTracks, tape, decode = fetchLoop }: ChaseMusicOptions,
): ChaseMusic {
  const master = context.createGain();
  master.gain.value = 0;
  master.connect(output);
  const loops = new Map<string, Promise<AudioBuffer | null>>();
  const voices = new Map<string, Voice>();
  let stars = 0;
  let level = 1;
  let isDucked = false;
  /** Not settled until the first track has been asked for. */
  let isOwn: boolean | null = null;
  /** When the layers would have begun, in {@link playedS}, so a late one comes in on the beat. */
  let begunS = 0;
  let disposed = false;

  /** How far any layer has got: slowed, they are behind the clock. */
  const playedS = (): number => tape?.playedS ?? context.currentTime;

  function load(url: string): Promise<AudioBuffer | null> {
    let loading = loops.get(url);
    if (loading === undefined) {
      loading = decode(url);
      loops.set(url, loading);
    }
    return loading;
  }

  function ramp(param: AudioParam, to: number, overS: number): void {
    const now = context.currentTime;
    param.cancelScheduledValues(now);
    param.setValueAtTime(param.value, now);
    param.linearRampToValueAtTime(to, now + overS);
  }

  function voice(url: string): Voice {
    let one = voices.get(url);
    if (one === undefined) {
      const gain = context.createGain();
      gain.gain.value = 0;
      gain.connect(master);
      one = { gain, source: null, target: 0 };
      voices.set(url, one);
    }
    return one;
  }

  function start(one: Voice, buffer: AudioBuffer): void {
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.loopStart = PAD_S;
    source.loopEnd = buffer.duration - PAD_S;
    source.connect(one.gain);
    const lengthS = Math.max(0.01, buffer.duration - 2 * PAD_S);
    tape?.hold(source);
    source.start(context.currentTime, PAD_S + ((playedS() - begunS) % lengthS));
    one.source = source;
  }

  function hush(one: Voice, overS: number): void {
    one.target = 0;
    ramp(one.gain.gain, 0, overS);
    const { source } = one;
    if (source === null) return;
    source.stop(context.currentTime + overS + 0.05);
    source.onended = (): void => {
      source.disconnect();
    };
    one.source = null;
  }

  async function bring(url: string, target: number): Promise<boolean> {
    const buffer = await load(url);
    if (disposed || stars === 0) return true;
    if (buffer === null) return false;
    const one = voice(url);
    one.target = target;
    // Asked again: another star may have come while this was loading.
    if (!wantedNow().has(url)) return true;
    if (one.source === null) {
      if ([...voices.values()].every(({ source }) => source === null)) {
        begunS = playedS();
      }
      // Each of their own tracks from its beginning, which is where it has been cut to.
      if (isOwn === true) begunS = playedS();
      start(one, buffer);
    }
    ramp(one.gain.gain, target, CROSS_S);
    return true;
  }

  function wantedNow(): Map<string, number> {
    const wanted = new Map<string, number>();
    if (stars === 0) return wanted;
    if (isOwn === true) {
      wanted.set(`${TRACKS}${String(stars)}.mp3`, 1);
      return wanted;
    }
    for (let i = 1; i <= stars; i += 1) {
      wanted.set(`${LAYERS}${String(i)}.mp3`, MAKE_UP[stars - 1] ?? 1);
    }
    return wanted;
  }

  function settle(): void {
    const wanted = wantedNow();
    for (const [url, one] of voices) {
      if (!wanted.has(url) && one.source !== null) hush(one, stars === 0 ? LEAVE_S : CROSS_S);
    }
    for (const [url, target] of wanted) {
      void bring(url, target).then((isThere) => {
        if (isThere || isOwn !== true) return;
        // They have some tracks and not this one: the game's own, from here on.
        isOwn = false;
        settle();
      });
    }
    const next = stars === 0 || stars === MOST_STARS ? null : stars + 1;
    if (next !== null) void load(`${isOwn === true ? TRACKS : LAYERS}${String(next)}.mp3`);
    if (isOwn === true) {
      // A minute of music is twenty megabytes once it is decoded. Two of them, and no more.
      for (const url of [...loops.keys()]) {
        const isNear =
          url.includes(`star-${String(stars)}.`) || url.includes(`star-${String(next)}.`);
        if (!isNear) loops.delete(url);
      }
    }
  }

  function loudness(overS: number): void {
    ramp(master.gain, GAIN * level * (isDucked ? DUCKED : 1), overS);
  }

  return {
    play(next): void {
      const count = Math.max(0, Math.min(MOST_STARS, next));
      if (disposed || count === stars) return;
      stars = count;
      if (stars > 0) isOwn ??= hasOwnTracks();
      // Off is not quiet: nothing is fetched and nothing runs.
      if (level > 0) {
        if (stars > 0) loudness(0.2);
        settle();
      }
      if (stars === 0) loops.clear();
    },
    duck(next): void {
      if (isDucked === next) return;
      isDucked = next;
      loudness(0.3);
    },
    setGain(next): void {
      const wasOff = level === 0;
      level = next;
      loudness(0.1);
      if (stars === 0) return;
      if (next === 0) for (const one of voices.values()) hush(one, 0.2);
      else if (wasOff) settle();
    },
    dispose(): void {
      disposed = true;
      stars = 0;
      for (const { source } of voices.values()) source?.stop();
      voices.clear();
      loops.clear();
      master.disconnect();
    },
  };
}
