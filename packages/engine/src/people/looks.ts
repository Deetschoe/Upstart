/** What the cast starts from, and the two everybody already knows from the story. */

import { DEFAULT_LOOK, type CharacterLook } from '../character/look.js';

/** The plain middle, changed. No prints: a face in a crowd shares one texture and has no room. */
export function dressed(changes: Partial<CharacterLook>): CharacterLook {
  return Object.freeze({ ...DEFAULT_LOOK, prints: Object.freeze([]), ...changes });
}

/** The player's cousin, dressed for a party she has not announced yet. */
export const LUPE_LOOK: CharacterLook = dressed({
  skin: '#c68a5e',
  build: 0.45,
  height: 0.42,
  hair: 'long',
  hairColour: '#1f1a1b',
  eyeShape: 'almond',
  eyeColour: '#4a2f1e',
  mouth: 'grin',
  top: 'jacket',
  topColour: '#c8385a',
  bottom: 'trousers',
  bottomColour: '#e9b23c',
  shoeColour: '#e8e2d6',
  extra: 'none',
});

/** Retired bicycle mechanic: the cap, the glasses, and a beard that has been there longest. */
export const GUS_LOOK: CharacterLook = dressed({
  skin: '#eebf9c',
  build: 0.72,
  nose: 0.85,
  hair: 'short',
  hairColour: '#d6d2cc',
  facialHair: 'beard',
  eyeShape: 'sleepy',
  eyeColour: '#3f7fae',
  browWeight: 0.85,
  top: 'vest',
  topColour: '#3c5fa8',
  bottom: 'trousers',
  bottomColour: '#5f4a3c',
  shoeColour: '#2a2c33',
  hat: 'cap',
  hatColour: '#3f5f4a',
  eyewear: 'round',
  extra: 'none',
});
