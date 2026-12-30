/**
 * Sunset Reservoir, Bernal Heights, Twin Peaks and the other parks of the south: what has been
 * built on top of them.
 */

import { BOWLS, DAVIDSON, PORT_EDGE, TWIN_PEAKS } from '../hills/heights-plan.js';
import { BERNAL, RESERVOIR } from '../hills/hills-plan.js';
import type { WorldHost, WorldLayer } from '../runtime/world-layer.js';
import { createRaisedLayer } from './raised-layer.js';

export const createHillsLayer = (host: WorldHost): WorldLayer =>
  createRaisedLayer(host, {
    id: 'hills',
    // What lies between them is never far from one of these.
    at: [RESERVOIR, BERNAL, TWIN_PEAKS, DAVIDSON, BOWLS, PORT_EDGE],
    fetchM: 3300,
    fetch: async (to) => (await import('../hills/near-hills.js')).nearHills(to),
  });
