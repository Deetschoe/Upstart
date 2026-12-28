/**
 * What the first phone of a game would otherwise make the player wait for, done while the city
 * still loads.
 *
 * A browser reads a style sheet, and makes a size and weight of letter, the first time either is
 * needed. For the whole phone that is several frames' worth at once, and never again afterwards.
 *
 * Nothing calls this: measured against a game without it, the first opening was no quicker.
 */

import { addPanelStyle, el } from '../places/panel.js';
import { appPicture } from './phone-icons.js';
import { TILE_ORDER } from './phone-app.js';
import { addCameraStyle } from './phone-camera.js';
import { addFacesStyle } from './phone-faces.js';
import { addFriendsStyle } from './phone-friends.js';
import { addJobsStyle } from './phone-jobs.js';
import { addMessagesStyle } from './phone-messages.js';
import { addNoticeStyle } from './phone-notice.js';
import { addPhotosStyle } from './phone-photos.js';
import { addPlacesStyle } from './phone-places.js';
import { addSettingsStyle } from './phone-settings.js';
import { addStampStyle } from './phone-stamp.js';
import { addStartupsStyle } from './phone-startups.js';
import { addPhoneStyle } from './phone-style.js';
import { addCareerStyle } from './screens-style.js';

const SHEETS = Object.freeze([
  addPanelStyle,
  addCareerStyle,
  addPhoneStyle,
  addFacesStyle,
  addStampStyle,
  addNoticeStyle,
  addMessagesStyle,
  addPlacesStyle,
  addStartupsStyle,
  addJobsStyle,
  addCameraStyle,
  addPhotosStyle,
  addFriendsStyle,
  addSettingsStyle,
]);

/** The sizes and weights the apps are set in. One that is missing only comes later. */
const SIZES = Object.freeze([
  11.5, 12, 12.5, 13, 13.5, 14, 14.5, 15, 15.5, 16, 16.5, 17, 18, 19, 20, 23, 25, 34, 54,
] as const);
const WEIGHTS = Object.freeze([500, 550, 600, 650, 700, 750, 800, 850] as const);
const LETTERS = 'San Francisco 0123456789';

export function warmPhone(onto: HTMLElement): void {
  for (const add of SHEETS) add();
  const sample = el('div', 'gfp gph');
  sample.setAttribute('aria-hidden', 'true');
  // Laid out like anything else, and never seen or reached.
  sample.style.visibility = 'hidden';
  sample.style.pointerEvents = 'none';
  for (const size of SIZES) {
    for (const weight of WEIGHTS) {
      const line = el('span', '', LETTERS);
      line.style.fontSize = `${String(size)}px`;
      line.style.fontWeight = String(weight);
      sample.append(line);
    }
  }
  const pictures = el('div');
  pictures.innerHTML = TILE_ORDER.map((app) => appPicture(app)).join('');
  sample.append(pictures);
  onto.append(sample);
  // Asking where it is makes the browser lay it out now.
  sample.getClientRects();
  sample.remove();
}
