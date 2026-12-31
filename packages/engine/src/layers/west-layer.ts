/**
 * The well-known places of the south-west: the lake, the cliffs and what lies behind them. Their
 * streets are the city's, and what they are known for comes with code of its own.
 */

import type { WorldHost, WorldLayer } from '../runtime/world-layer.js';
import { WEST_PLACES } from '../west/west-plan.js';
import { createNearLayer } from './squares-layer.js';

export const createWestLayer = (host: WorldHost): WorldLayer =>
  createNearLayer(host, {
    id: 'west',
    at: WEST_PLACES,
    fetchM: 1300,
    forgottenM: 1700,
    fetch: async (to, moveTo) => (await import('../west/near-west.js')).nearWest(to, moveTo),
  });
