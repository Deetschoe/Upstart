/** The port from Pier 80 to Pier 96: its cranes, containers, silos and the cargo line. */

import { PIER_80, PIER_90 } from '../port/port-plan.js';
import type { WorldHost, WorldLayer } from '../runtime/world-layer.js';
import { createRaisedLayer } from './raised-layer.js';

export const createPortLayer = (host: WorldHost): WorldLayer =>
  createRaisedLayer(host, {
    id: 'port',
    at: [PIER_80, PIER_90],
    fetchM: 2700,
    fetch: async (to) => (await import('../port/near-port.js')).nearPort(to),
  });
