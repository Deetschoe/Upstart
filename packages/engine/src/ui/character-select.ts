/**
 * The way into the creator, under the names the rest of the game has always used.
 *
 * On a later visit the stored identity skips the screen entirely — the same behaviour the name
 * overlay had, and what lets a browser test seed `localStorage` and go straight to the world.
 * `?select=1` forces the screen back up.
 */

export { showCreator as showCharacterSelect } from './creator.js';
export type { CreatorOptions as CharacterSelectOptions } from './creator.js';
export {
  figureOf,
  handleDisplayName,
  picturesIn,
  randomPlayerName,
  readStoredIdentity,
} from './player-identity.js';
export type { Figure, PlayerIdentity, SignInProvider, SignedInPlayer } from './player-identity.js';
