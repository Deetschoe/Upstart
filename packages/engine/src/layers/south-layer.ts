/**
 * The well-known places of the south: the Castro, the Haight, the alleys of the Mission. Their
 * streets are the city's, and what they are known for comes with code of its own.
 */

import type { WorldHost, WorldLayer } from '../runtime/world-layer.js';
import { SOUTH_PLACES } from '../south/south-plan.js';
import { createNearLayer } from './squares-layer.js';

export const createSouthLayer = (host: WorldHost): WorldLayer =>
  createNearLayer(host, {
    id: 'south',
    at: SOUTH_PLACES,
    // The flag over the Castro is seen from a kilometre off.
    fetchM: 1300,
    forgottenM: 1700,
    fetch: async (to, moveTo) => (await import('../south/near-south.js')).nearSouth(to, moveTo),
  });
