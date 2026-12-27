/** The player's voice, as rows of the Settings page of both menus. */

import { VOICE_CHOICES, voiceChoice, type VoiceSettings } from '../audio/voice-settings.js';
import type { MenuSetting } from './menu-view.js';

/** @param onPick Runs after a voice is picked, so that it can be heard. */
export function voiceMenuRows(voice: VoiceSettings, onPick?: () => void): readonly MenuSetting[] {
  return [
    {
      kind: 'choice',
      label: 'Your voice',
      hint: 'What you sound like when you say hello',
      options: VOICE_CHOICES,
      get: () => voice.voice,
      set: (value) => {
        voice.set({ voice: voiceChoice(value) ?? 'off' });
        onPick?.();
      },
    },
    {
      kind: 'switch',
      label: 'Captions',
      hint: 'Writes out what you say',
      get: () => voice.captions,
      set: (on) => {
        voice.set({ captions: on });
      },
    },
  ];
}
