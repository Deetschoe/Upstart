/** Everybody who lives here. See `people/people.ts`. */

import { createPeople } from '../people/people.js';
import type { WorldHost, WorldLayer } from '../runtime/world-layer.js';

export function createPeopleLayer(host: WorldHost): WorldLayer {
  return createPeople(host);
}
