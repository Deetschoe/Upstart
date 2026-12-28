/** The music of a chase, as rows of the Settings page. */

import { CHASE_SETTINGS, type ChaseSettings } from '../audio/chase-settings.js';
import type { MenuSetting } from './menu-view.js';

export function chaseMenuRows(settings: ChaseSettings = CHASE_SETTINGS): readonly MenuSetting[] {
  return [
    {
      kind: 'switch',
      label: 'Chase music',
      hint: 'Plays only while the police are after you',
      get: () => settings.isOn,
      set: (isOn) => {
        settings.set({ isOn });
      },
    },
    {
      kind: 'range',
      label: 'Chase music level',
      hint: 'Next to everything else you hear',
      min: 10,
      max: 100,
      step: 10,
      format: (value) => `${String(value)}%`,
      get: () => Math.round(settings.level * 100),
      set: (value) => {
        settings.set({ level: value / 100 });
      },
    },
  ];
}
