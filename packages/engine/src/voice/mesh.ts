/**
 * The mesh policy: who should we be speaking with, given where everyone is.
 *
 * Pure — positions in, the set of peer ids that should be connected out, with no
 * `RTCPeerConnection` in sight. The same split as `stream/tile-residency.ts` (pure) and
 * `stream/tile-loader.ts` (the I/O): the policy is the part that is easy to get wrong
 * and impossible to eyeball, so Node tests it without a network, a GPU or a clock.
 *
 * Hysteresis: connect inside {@link VOICE_CONNECT_RADIUS_M}, hold until past
 * {@link VOICE_DISCONNECT_RADIUS_M} — a single threshold flickers whenever two players
 * stand on it, and flickering here means renegotiating a peer connection several times a
 * second (same reason `animator.ts` puts hysteresis on gait). Degree is capped at
 * {@link VOICE_MAX_PEERS}, nearest first; a closer ninth peer evicts the farthest.
 */

import type { LocalPosition, PlayerId } from '@upstart/shared';
import {
  VOICE_CONNECT_RADIUS_M,
  VOICE_DISCONNECT_RADIUS_M,
  VOICE_MAX_PEERS,
} from '@upstart/shared';

export interface PeerCandidate {
  readonly playerId: PlayerId;
  readonly position: LocalPosition;
}

/**
 * Decide the peer set for one policy tick.
 *
 * @param self Where the local player stands.
 * @param candidates Every other player with a known position.
 * @param connected The peers currently connected, for the hysteresis band.
 */
export function desiredPeers(
  self: LocalPosition,
  candidates: readonly PeerCandidate[],
  connected: ReadonlySet<PlayerId>,
): ReadonlySet<PlayerId> {
  const connectSq = VOICE_CONNECT_RADIUS_M * VOICE_CONNECT_RADIUS_M;
  const disconnectSq = VOICE_DISCONNECT_RADIUS_M * VOICE_DISCONNECT_RADIUS_M;

  const inRange: { playerId: PlayerId; distanceSq: number }[] = [];
  for (const candidate of candidates) {
    const dx = candidate.position.x - self.x;
    const dy = candidate.position.y - self.y;
    const dz = candidate.position.z - self.z;
    const distanceSq = dx * dx + dy * dy + dz * dz;
    // The band: new peers must come inside 30 m, existing ones survive out to 40 m.
    const limitSq = connected.has(candidate.playerId) ? disconnectSq : connectSq;
    if (distanceSq <= limitSq) {
      inRange.push({ playerId: candidate.playerId, distanceSq });
    }
  }

  inRange.sort((a, b) => a.distanceSq - b.distanceSq);
  return new Set(inRange.slice(0, VOICE_MAX_PEERS).map((peer) => peer.playerId));
}

/** Longer than an offer takes to arrive, short enough not to be noticed after "Mic on". */
const OFFER_PATIENCE_MS = 2000;

/**
 * Whether it is ours to call `peer`, after wanting to for `waitedMs`.
 *
 * The lower id calls at once, so that two who start together do not call each other. The
 * higher id calls when nothing came: the other one's call went out before our microphone was
 * on, nobody was there to take it, and it is not made again.
 */
export function isOursToOffer(local: PlayerId, peer: PlayerId, waitedMs: number): boolean {
  return local < peer || waitedMs >= OFFER_PATIENCE_MS;
}
