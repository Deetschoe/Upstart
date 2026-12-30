/** Corona Heights, the Main Post, Sutro Heights and Stern Grove: what stands on their lawns. */

import { CORONA, GROVE, PARAPET, POST } from '../greens/greens-plan.js';
import type { WorldHost, WorldLayer } from '../runtime/world-layer.js';
import { createRaisedLayer } from './raised-layer.js';

export const createGreensLayer = (host: WorldHost): WorldLayer =>
  createRaisedLayer(host, {
    id: 'greens',
    at: [CORONA, POST, PARAPET, GROVE],
    fetchM: 1700,
    fetch: async (to) => (await import('../greens/near-greens.js')).nearGreens(to),
  });
