/**
 * The south east: the Excelsior, McLaren Park, Balboa Park, Visitacion Valley, Candlestick and the
 * Cow Palace just over the line. What they are known for comes with code of its own.
 */

import { EAST_PLACES } from '../eastside/east-plan.js';
import type { WorldHost, WorldLayer } from '../runtime/world-layer.js';
import { createNearLayer } from './squares-layer.js';

export const createEastLayer = (host: WorldHost): WorldLayer =>
  createNearLayer(host, {
    id: 'east',
    at: EAST_PLACES,
    // The blue tower is seen from far down in the streets.
    fetchM: 1400,
    forgottenM: 1800,
    fetch: async (to, moveTo) => (await import('../eastside/near-east.js')).nearEast(to, moveTo),
  });
