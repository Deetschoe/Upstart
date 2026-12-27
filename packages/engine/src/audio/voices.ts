/**
 * Who is talking out loud just now, how far off they are, and whether their mouth is open.
 *
 * `gibberish.ts` makes the sound and the mixer plays it. This keeps count: a few voices at once
 * and no more, the nearest ones, each getting quieter as the player walks away.
 */

import {
  planSpeech,
  renderSpeech,
  SPEECH_RATE,
  voiceFor,
  type SpeechPace,
  type Syllable,
} from './gibberish.js';
import type { Mixer, SpeechSound } from './mixer.js';

/** At once. More than this is a crowd and nobody in it. */
export const MOST_VOICES = 3;
/** Full level up to here, and half of it at twice as far. */
const NEAR_M = 3;
export const EARSHOT_M = 30;
/** Never all the way to one ear. */
const WIDEST_PAN = 0.65;

export interface VoiceSource {
  readonly x: number;
  readonly z: number;
}

/** Where the player is, and which way the picture faces. */
export interface Ear {
  readonly x: number;
  readonly z: number;
  readonly forwardX: number;
  readonly forwardZ: number;
}

export interface Voices {
  /** @param id Whatever stays the same about them. It is what their voice is made from. */
  say(who: VoiceSource, id: string, text: string, options?: SayOptions): void;
  hush(who: VoiceSource): void;
  isTalking(who: VoiceSource): boolean;
  /** The mouth, between one syllable and the next. */
  isOpen(who: VoiceSource): boolean;
  update(deltaS: number, ear: Ear): void;
  clear(): void;
}

export interface SayOptions {
  readonly loud?: boolean;
  readonly pace?: SpeechPace;
}

interface Talking {
  readonly who: VoiceSource;
  readonly sound: SpeechSound;
  readonly syllables: readonly Syllable[];
  readonly lastsS: number;
  ageS: number;
}

/** @returns `gain` 0..1, and `pan` from -1 on the left to 1 on the right. */
export function heardFrom(who: VoiceSource, ear: Ear): { gain: number; pan: number } {
  const dx = who.x - ear.x;
  const dz = who.z - ear.z;
  const away = Math.hypot(dx, dz);
  if (away >= EARSHOT_M) return { gain: 0, pan: 0 };
  const tail = Math.min(1, (EARSHOT_M - away) / 8);
  const flat = Math.hypot(ear.forwardX, ear.forwardZ) || 1;
  const right = (dx * -ear.forwardZ + dz * ear.forwardX) / flat;
  return {
    gain: Math.min(1, NEAR_M / Math.max(NEAR_M, away)) * tail,
    // Within arm's reach there are no sides to speak of.
    pan: (right / Math.max(away, NEAR_M)) * WIDEST_PAN,
  };
}

export function createVoices(mixer: Pick<Mixer, 'speech' | 'speechLevel'>): Voices {
  const talking: Talking[] = [];
  let ear: Ear = { x: 0, z: 0, forwardX: 0, forwardZ: 1 };

  const drop = (index: number, fadeS?: number): void => {
    const [one] = talking.splice(index, 1);
    one?.sound.stop(fadeS);
  };
  const find = (who: VoiceSource): Talking | undefined => talking.find((one) => one.who === who);
  const distance = (who: VoiceSource): number => Math.hypot(who.x - ear.x, who.z - ear.z);

  const hush = (who: VoiceSource): void => {
    const index = talking.findIndex((one) => one.who === who);
    if (index >= 0) drop(index);
  };

  return {
    say(who, id, text, options = {}) {
      hush(who);
      const { gain, pan } = heardFrom(who, ear);
      if (gain <= 0 || mixer.speechLevel === 0) return;
      if (talking.length >= MOST_VOICES) {
        const farthest = talking.reduce((far, one) =>
          distance(one.who) > distance(far.who) ? one : far,
        );
        if (distance(farthest.who) <= distance(who)) return;
        hush(farthest.who);
      }
      const voice = voiceFor(id);
      const speech = planSpeech(text, voice, options);
      if (speech.syllables.length === 0) return;
      const sound = mixer.speech(renderSpeech(speech, voice), SPEECH_RATE, { gain, pan });
      if (sound === null) return;
      talking.push({
        who,
        sound,
        syllables: speech.syllables,
        lastsS: speech.durationS,
        ageS: 0,
      });
    },
    hush,
    isTalking: (who) => find(who) !== undefined,
    isOpen(who) {
      const one = find(who);
      return (
        one?.syllables.some(
          // Shut again before the next one, or a sentence is one long yawn.
          ({ atS, lengthS }) => one.ageS >= atS && one.ageS < atS + lengthS * 0.62,
        ) ?? false
      );
    },
    update(deltaS, at) {
      ear = at;
      for (let index = talking.length - 1; index >= 0; index -= 1) {
        const one = talking[index];
        if (one === undefined) continue;
        one.ageS += deltaS;
        const { gain, pan } = heardFrom(one.who, ear);
        if (one.ageS >= one.lastsS || gain <= 0) drop(index);
        else one.sound.place(gain, pan);
      }
    },
    clear() {
      while (talking.length > 0) drop(0);
    },
  };
}
