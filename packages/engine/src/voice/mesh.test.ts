import { describe, expect, it } from 'vitest';
import { VOICE_MAX_PEERS } from '@upstart/shared';
import { desiredPeers, isOursToOffer } from './mesh.js';

const HERE = { x: 0, y: 0, z: 0 };
const at = (playerId: number, x: number) => ({ playerId, position: { x, y: 0, z: 0 } });

describe('desiredPeers', () => {
  it('connects nobody when nobody is in range', () => {
    expect(desiredPeers(HERE, [at(1, 50)], new Set()).size).toBe(0);
  });

  it('connects a peer at 29 m', () => {
    expect(desiredPeers(HERE, [at(1, 29)], new Set())).toEqual(new Set([1]));
  });

  it('does not connect a new peer at 35 m — inside the band is for staying, not joining', () => {
    expect(desiredPeers(HERE, [at(1, 35)], new Set()).size).toBe(0);
  });

  it('keeps a connected peer that drifts to 35 m (hysteresis)', () => {
    expect(desiredPeers(HERE, [at(1, 35)], new Set([1]))).toEqual(new Set([1]));
  });

  it('drops a connected peer past 41 m', () => {
    expect(desiredPeers(HERE, [at(1, 41)], new Set([1])).size).toBe(0);
  });

  it('caps a crowd of twelve at the eight nearest', () => {
    const crowd = Array.from({ length: 12 }, (_, index) => at(index + 1, 5 + index));
    const peers = desiredPeers(HERE, crowd, new Set());
    expect(peers.size).toBe(VOICE_MAX_PEERS);
    for (let playerId = 1; playerId <= VOICE_MAX_PEERS; playerId += 1) {
      expect(peers.has(playerId)).toBe(true);
    }
  });

  it('swaps exactly one peer when a ninth comes closer than an existing one', () => {
    const eight = Array.from({ length: 8 }, (_, index) => at(index + 1, 10 + index));
    const connected = new Set(eight.map((peer) => peer.playerId));
    const withNinth = [...eight, at(9, 2)];
    const peers = desiredPeers(HERE, withNinth, connected);
    expect(peers.size).toBe(VOICE_MAX_PEERS);
    expect(peers.has(9)).toBe(true);
    // The farthest of the original eight (player 8, at 17 m) is the one evicted.
    expect(peers.has(8)).toBe(false);
    expect(peers.has(1)).toBe(true);
  });
});

describe('isOursToOffer', () => {
  it('lets only the lower id call when both start together', () => {
    expect(isOursToOffer(1, 2, 0)).toBe(true);
    expect(isOursToOffer(2, 1, 0)).toBe(false);
  });

  it('lets the higher id call when no call came, as after turning the microphone on late', () => {
    expect(isOursToOffer(2, 1, 1900)).toBe(false);
    expect(isOursToOffer(2, 1, 2100)).toBe(true);
  });
});
