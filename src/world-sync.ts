/**
 * Shared world state, joined to the game beside the other multiplayer wiring.
 *
 * One call per (re)connection, from `startMultiplayer`'s `onClient`: the engine's world
 * sync installs itself onto the runtime's trash field, routing punches, walk-overs and
 * the spawn commands to the relay's arbiter and applying its facts. The listeners die
 * with the `RelayClient`, and re-wiring on a fresh client resets the field for the
 * catch-up that follows — so calling this again is the reconnect story, not a leak.
 */

import { activeTrashField, createWorldSync } from '@grandfun/engine';
import type { Runtime } from '@grandfun/engine';
import type { RelayClient } from '@grandfun/net';

export function wireWorldSync(runtime: Runtime, client: RelayClient): void {
  // The runtime registers its field as it builds; a runtime torn down mid-connect has
  // nothing to sync, and quietly doing nothing is the right amount of drama for that.
  const field = activeTrashField();
  if (field === null) return;
  createWorldSync({ field, inventory: runtime.inventory, client });
}
