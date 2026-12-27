/** Other people's voices, as a row of the Settings page of the pause menu. */

import type { Mixer } from '../audio/mixer.js';
import { saveSpeechLevel } from '../audio/speech-level.js';
import type { MenuSetting } from './menu-view.js';

export function speechMenuRow(mixer: Pick<Mixer, 'speechLevel' | 'setSpeechLevel'>): MenuSetting {
  return {
    kind: 'range',
    label: 'Voices of others',
    hint: 'How loud people talk. They make no sense at any volume',
    min: 0,
    max: 100,
    step: 10,
    format: (value) => (value === 0 ? 'Off' : `${String(value)}%`),
    get: () => Math.round(mixer.speechLevel * 100),
    set: (value) => {
      mixer.setSpeechLevel(value / 100);
      saveSpeechLevel(value / 100);
    },
  };
}
