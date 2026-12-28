/** The people who come: four officers of a police department that only exists here. */

import { DEFAULT_LOOK, type CharacterLook, type PrintLayer } from '../character/look.js';

const NAVY = '#1c2742';
const BADGE = '#f2c14e';

const print = (id: string, area: PrintLayer['area'], y: number, scale: number): PrintLayer =>
  Object.freeze({
    id,
    area,
    kind: 'text',
    text: 'POLICE',
    colour: area === 'back' ? '#f7f0df' : BADGE,
    x: 0.5,
    y,
    scale,
    rotationRad: 0,
  });

const officer = (changes: Partial<CharacterLook>): CharacterLook =>
  Object.freeze({
    ...DEFAULT_LOOK,
    top: 'long-sleeve',
    topColour: NAVY,
    bottom: 'trousers',
    bottomColour: '#141b2e',
    shoeColour: '#15171c',
    hat: 'cap',
    hatColour: '#141b2e',
    eyewear: 'shades',
    extra: 'none',
    mouth: 'frown',
    browAngle: 0.8,
    prints: Object.freeze([print('badge', 'front', 0.3, 0.42), print('back', 'back', 0.32, 0.8)]),
    ...changes,
  } satisfies CharacterLook);

export const OFFICERS: readonly CharacterLook[] = Object.freeze([
  officer({ skin: '#eebf9c', facialHair: 'moustache', hairColour: '#7a4a2a', build: 0.85 }),
  officer({ skin: '#8a5a3c', hairColour: '#1b1512', height: 0.7 }),
  officer({ skin: '#d9a27c', hair: 'bun', hairColour: '#2b1c14', build: 0.4 }),
  officer({ skin: '#f3cfb3', facialHair: 'stubble', hairColour: '#c98d4a', height: 0.25 }),
]);
