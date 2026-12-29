/**
 * The story, in order. Data only: `scenes.ts` plays it and says what a scene is made of.
 *
 * Everything that goes wrong goes wrong at an invented company, and everybody in here is one of
 * the people in `cast.ts`. The card points at the first open scene that has a goal, so within an
 * act the order is also what matters most.
 */

import type { Scene } from './scenes.js';
import { ACT_1, DOOR_CODE } from './story-act-1.js';
import { ACT_2 } from './story-act-2.js';
import { ACT_3 } from './story-act-3.js';
import { ACT_4 } from './story-act-4.js';

export const STORY: readonly Scene[] = Object.freeze([...ACT_1, ...ACT_2, ...ACT_3, ...ACT_4]);

/** Also what Free Roam begins with, which has no other scene. */
export { DOOR_CODE };
