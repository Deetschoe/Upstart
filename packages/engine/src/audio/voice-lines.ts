/**
 * What the player can say, and where each recording is.
 *
 * The words are in `voice-lines.json`, because `scripts/voice/generate.py` reads the same file to
 * record them: a line changed there and not recorded again would show one thing and say another.
 */

import lines from './voice-lines.json';

export type Situation = keyof typeof lines;

export const VOICE_LINES: Readonly<Record<Situation, readonly string[]>> = lines;

/** Named for how they sound. Any of them goes with any character. */
export const VOICES = ['low', 'mellow', 'clear', 'bright'] as const;
export type VoiceName = (typeof VOICES)[number];

export function voiceLineUrl(voice: VoiceName, situation: Situation, index: number): string {
  return `/content/voice/${voice}/${situation}-${String(index + 1)}.mp3`;
}
