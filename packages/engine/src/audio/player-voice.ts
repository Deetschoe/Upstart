/**
 * The player's own voice: which line, whether now is the moment, and never the same one twice
 * running.
 *
 * Recordings are fetched when they are about to be wanted. A line that arrives late is dropped,
 * because "ow" two seconds after the punch is worse than nothing.
 */

import type { Clip, Mixer, Sound } from './mixer.js';
import { VOICE_LINES, voiceLineUrl, type Situation, type VoiceName } from './voice-lines.js';
import type { VoiceSettings } from './voice-settings.js';

interface Manner {
  /** A higher one cuts a lower one off. */
  readonly rank: number;
  /** Seconds before this happening again is worth another remark. Asked for, always. */
  readonly restS: number;
  /** How often it is worth one at all, of the times it happens. Always, unless it says so. */
  readonly odds?: number;
}

/** A catchphrase is funny now and then. After every single jump it is not. */
const NOW_AND_THEN = 0.3;
const ASKED: Manner = { rank: 2, restS: 0 };
const MANNERS: Readonly<Record<Situation, Manner>> = Object.freeze({
  hello: ASKED,
  passing: ASKED,
  reply: ASKED,
  cheeky: ASKED,
  compliment: ASKED,
  bump: { rank: 1, restS: 12, odds: NOW_AND_THEN },
  nearMiss: { rank: 1, restS: 25, odds: NOW_AND_THEN },
  hit: { rank: 3, restS: 7 },
  fightWon: { rank: 3, restS: 6 },
  fightLost: { rank: 4, restS: 6 },
  steal: { rank: 2, restS: 4 },
  crash: { rank: 1, restS: 15, odds: NOW_AND_THEN },
  coffee: { rank: 1, restS: 20, odds: NOW_AND_THEN },
  money: { rank: 1, restS: 45, odds: NOW_AND_THEN },
  landing: { rank: 1, restS: 20, odds: NOW_AND_THEN },
});

/** Between two remarks nobody asked for, whatever they are about. */
const QUIET_S = 3.5;
/** How late a line may still start. */
const LATE_ASKED_S = 1.8;
const LATE_S = 0.9;
/** Of decoded sound kept, about 0.4 MB each. */
const MOST_CLIPS = 10;
const GAIN = 0.85;
/** How fast these voices read, for when the recording is not here to ask. */
const S_PER_LETTER = 0.055;

export interface Speech {
  readonly text: string;
  readonly durationS: number;
}

export interface PlayerVoiceOptions {
  readonly mixer: Pick<Mixer, 'loadClip'>;
  readonly settings: VoiceSettings;
  /** Seconds, on any clock that only goes forward. */
  readonly now: () => number;
  /** The first sound of a line, for the mouth and the caption. */
  readonly onSpeak?: (speech: Speech) => void;
  readonly random?: () => number;
}

export interface PlayerVoice {
  /**
   * Says something that fits, unless they are busy saying something else or said as much a
   * moment ago. @returns About how long it takes, or 0 when nothing is said.
   */
  say(situation: Situation): number;
  /** Whether they are in the middle of a line. */
  readonly talking: boolean;
  /** Fetches what these would say next. */
  prepare(situations: readonly Situation[]): void;
  /** One hello whatever else is going on, for somebody choosing a voice. */
  sample(): void;
  stop(): void;
  dispose(): void;
}

export function createPlayerVoice(options: PlayerVoiceOptions): PlayerVoice {
  const { mixer, settings, now, onSpeak, random = Math.random } = options;
  const clips = new Map<string, Promise<Clip | null>>();
  const last = new Map<Situation, number>();
  const next = new Map<Situation, number>();
  const saidAt = new Map<Situation, number>();
  let unaskedAt = -Infinity;
  let speaking: { rank: number; untilS: number; sound: Sound | null } | null = null;
  let disposed = false;

  const pick = (situation: Situation): number => {
    const waiting = next.get(situation);
    if (waiting !== undefined) return waiting;
    const count = VOICE_LINES[situation].length;
    const before = last.get(situation);
    let index = Math.floor(random() * (before === undefined ? count : count - 1));
    if (before !== undefined && index >= before) index += 1;
    index = Math.min(index, count - 1);
    next.set(situation, index);
    return index;
  };

  const fetchClip = (voice: VoiceName, situation: Situation, index: number) => {
    const url = voiceLineUrl(voice, situation, index);
    const clip = clips.get(url) ?? mixer.loadClip(url);
    // Taken out and put back, so the first one in is the longest unused.
    clips.delete(url);
    clips.set(url, clip);
    // One that failed to arrive is asked for again next time, not held against it for good.
    void clip.then((got) => {
      if (got === null && clips.get(url) === clip) clips.delete(url);
    });
    for (const oldest of clips.keys()) {
      if (clips.size <= MOST_CLIPS) break;
      clips.delete(oldest);
    }
    return clip;
  };

  const stop = (): void => {
    speaking?.sound?.stop(0.06);
    speaking = null;
  };

  const speak = (situation: Situation, rank: number, lateS: number): number => {
    const { voice } = settings;
    if (voice === 'off' && !settings.captions) return 0;
    stop();
    const index = pick(situation);
    next.delete(situation);
    last.set(situation, index);
    const text = VOICE_LINES[situation][index] ?? '';
    const guessS = 0.3 + text.length * S_PER_LETTER;
    const askedAt = now();
    const mine = { rank, untilS: askedAt + lateS + guessS, sound: null as Sound | null };
    speaking = mine;
    if (voice === 'off') {
      mine.untilS = askedAt + guessS;
      onSpeak?.({ text, durationS: guessS });
      return guessS;
    }
    void fetchClip(voice, situation, index).then((clip) => {
      if (disposed || speaking !== mine) return;
      if (now() - askedAt > lateS) {
        speaking = null;
        return;
      }
      if (clip === null) {
        // The words can still be read, by whoever asked to read them.
        speaking = null;
        if (settings.captions) onSpeak?.({ text, durationS: guessS });
        return;
      }
      mine.untilS = now() + clip.durationS;
      mine.sound = clip.play(GAIN);
      onSpeak?.({ text, durationS: clip.durationS });
    });
    return guessS;
  };

  const unsubscribe = settings.onChange(() => {
    if (settings.voice === 'off') stop();
    clips.clear();
  });

  return {
    say(situation) {
      if (disposed) return 0;
      const at = now();
      const { rank, restS, odds = 1 } = MANNERS[situation];
      if (speaking !== null && at < speaking.untilS && rank <= speaking.rank) return 0;
      const asked = restS === 0;
      if (!asked) {
        if (at - (saidAt.get(situation) ?? -Infinity) < restS) return 0;
        // Somebody being hit may say so however chatty they have been.
        if (rank < 3 && at - unaskedAt < QUIET_S) return 0;
        // Letting it pass counts as well: a near miss lasts for frames, and each would ask again.
        saidAt.set(situation, at);
        if (odds < 1 && random() >= odds) return 0;
        unaskedAt = at;
      }
      return speak(situation, rank, asked ? LATE_ASKED_S : LATE_S);
    },

    get talking() {
      return speaking !== null && now() < speaking.untilS;
    },

    prepare(situations) {
      const { voice } = settings;
      if (disposed || voice === 'off') return;
      for (const situation of situations) void fetchClip(voice, situation, pick(situation));
    },

    sample() {
      if (!disposed) speak('hello', 9, 5);
    },

    stop,

    dispose() {
      disposed = true;
      stop();
      unsubscribe();
      clips.clear();
    },
  };
}
