import { CONTRACT_VERSION } from '@grandfun/shared';

/**
 * The multiplayer protocol.
 *
 * When this is built it will hold the binary snapshot codec and the relay client — a
 * `DataView` encoder and decoder derived from `NET_SNAPSHOT_LAYOUT` in
 * `@grandfun/shared`, plus the interpolation buffer. The shape and the byte layout are
 * already frozen in the shared contract so that the client and the relay cannot drift
 * apart while this package is empty. Never JSON on this path.
 *
 * Instance id is a parameter from day one even though the alpha ships exactly one
 * instance.
 *
 * ## Not built yet
 *
 * This package is a scaffold. No sockets, no codec, no relay. Deferred to Phase 6.
 */
export const PACKAGE_INFO = Object.freeze({
  name: '@grandfun/net',
  role: 'Multiplayer protocol — deferred',
  contractVersion: CONTRACT_VERSION,
});
