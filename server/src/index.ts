import { CONTRACT_VERSION } from '@grandfun/shared';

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
 * ## Not built yet
 *
 * This package is a scaffold. No HTTP, no WebSocket, no database, no auth.
 * Deferred to Phases 5-6.
 */
export const PACKAGE_INFO = Object.freeze({
  name: '@grandfun/server',
  role: 'Economy API and relay — deferred',
  contractVersion: CONTRACT_VERSION,
});
