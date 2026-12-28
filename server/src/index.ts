import { CONTRACT_VERSION } from '@upstart/shared';

/**
 * The server: authoritative economy, position relay, and the boring necessary jobs.
 *
 * The split that makes multiplayer tractable lives here. Movement and presence are
 * client-authoritative and relayed over a binary WebSocket — there is nothing to win by
 * cruising, so no reconciliation and no anti-cheat. Money, ownership and progression are
 * server-authoritative over HTTP against Postgres, because that is the only place where
 * cheating would pay.
 *
 * This package also owns the two jobs that must not run per client: the weather poll,
 * and address geocoding — which discards the address string immediately, snaps to the
 * nearest intersection, and never exposes a player's home to another player.
 *
 * ## Built so far
 *
 * The presence half: the `ws` relay, and the static host that serves the built client and
 * the baked city from the same origin so there is no CORS and no second host. No database,
 * no auth, no economy — those are still deferred, and none of them are needed to walk
 * around together.
 */
export const PACKAGE_INFO = Object.freeze({
  name: '@upstart/server',
  role: 'Presence relay and static host — economy deferred',
  contractVersion: CONTRACT_VERSION,
});

export { createHttpServer } from './http.js';
export type { HttpServerOptions } from './http.js';
export {
  RELAY_CLOSE_BAD_APPEARANCE,
  RELAY_CLOSE_BAD_NAME,
  RELAY_CLOSE_FORGED_SIGNAL,
  RELAY_CLOSE_INSTANCE_FULL,
  RELAY_CLOSE_RATE_LIMIT,
  RELAY_CLOSE_SCHEMA_MISMATCH,
  RELAY_PATH,
  createRelay,
} from './relay.js';
export type { Relay } from './relay.js';
export { createFriendRooms, roomInAddress } from './friend-rooms.js';
export type { FriendRooms, FriendRoomsOptions } from './friend-rooms.js';
