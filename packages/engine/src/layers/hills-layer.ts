/** Sunset Reservoir and Bernal Heights: what has been built on top of them. */

import { BERNAL, RESERVOIR } from '../hills/hills-plan.js';
import type { WorldHost, WorldLayer } from '../runtime/world-layer.js';
import { createRaisedLayer } from './raised-layer.js';

export const createHillsLayer = (host: WorldHost): WorldLayer =>
  createRaisedLayer(host, {
    id: 'hills',
    at: [RESERVOIR, BERNAL],
    fetchM: 3300,
    fetch: async (to) => (await import('../hills/near-hills.js')).nearHills(to),
  });
