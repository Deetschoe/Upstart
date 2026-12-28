/** The Palace of Fine Arts. It has no door: one walks in under the dome from wherever one likes. */

import type { Sight, SightHost } from '../scene.js';
import { paintPalace } from './palace-art.js';
import { palaceYard } from './palace-yard.js';

export const palaceOfFineArts = (sight: SightHost): Sight => ({
  doors: [],
  paint: () => paintPalace(sight.picture),
  yard: () => palaceYard(sight),
  halls: {},
});
