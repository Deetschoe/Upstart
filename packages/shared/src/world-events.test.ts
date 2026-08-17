import { describe, expect, it } from 'vitest';

import {
  WORLD_EVENT_KINDS,
  WORLD_SENDER_ID,
  isObjectBurstEvent,
  isObjectHitEvent,
  isObjectRemovedEvent,
  isObjectShrinkEvent,
  isObjectSpawnEvent,
  isObjectSpawnRequest,
  isPickupRequestEvent,
  isWorldMessage,
  isWorldObjectState,
  scatterTrashRing,
} from './world-events.js';
import { NET_INSTANCE_CAP } from './net.js';

describe('object_spawn', () => {
  const fact = { kind: 'object_spawn', objectId: 1, objectKind: 'trash', x: 1, y: 0, z: -2 };

  it('accepts the server fact and the client request', () => {
    expect(isObjectSpawnEvent(fact)).toBe(true);
    expect(
      isObjectSpawnRequest({ kind: 'object_spawn', objectKind: 'food', x: 0, y: 9, z: 0 }),
    ).toBe(true);
    // The request guard ignores a smuggled id rather than rejecting it — the server
    // overwrites it anyway.
    expect(isObjectSpawnRequest(fact)).toBe(true);
  });

  it('rejects a missing or non-positive objectId on the fact', () => {
    expect(isObjectSpawnEvent({ ...fact, objectId: 0 })).toBe(false);
    expect(isObjectSpawnEvent({ ...fact, objectId: 1.5 })).toBe(false);
    const { objectId: _objectId, ...withoutId } = fact;
    expect(isObjectSpawnEvent(withoutId)).toBe(false);
  });

  it('rejects an unknown kind and non-finite coordinates', () => {
    expect(isObjectSpawnEvent({ ...fact, objectKind: 'building' })).toBe(false);
    expect(isObjectSpawnRequest({ ...fact, objectKind: 'car' })).toBe(false);
    expect(isObjectSpawnEvent({ ...fact, x: Number.NaN })).toBe(false);
    expect(isObjectSpawnRequest({ ...fact, y: Number.POSITIVE_INFINITY })).toBe(false);
  });
});

describe('objectId-only events', () => {
  it.each([
    ['object_hit', isObjectHitEvent],
    ['object_shrink', isObjectShrinkEvent],
    ['object_burst', isObjectBurstEvent],
    ['pickup_request', isPickupRequestEvent],
  ] as const)('%s takes exactly a kind and a positive objectId', (kind, guard) => {
    expect(guard({ kind, objectId: 7 })).toBe(true);
    expect(guard({ kind, objectId: 0 })).toBe(false);
    expect(guard({ kind })).toBe(false);
    expect(guard({ kind: 'other', objectId: 7 })).toBe(false);
    expect(guard(null)).toBe(false);
  });
});

describe('object_removed', () => {
  it('carries a taker, or null for expiry', () => {
    expect(isObjectRemovedEvent({ kind: 'object_removed', objectId: 3, takenBy: 2 })).toBe(true);
    expect(isObjectRemovedEvent({ kind: 'object_removed', objectId: 3, takenBy: null })).toBe(true);
  });

  it('rejects a missing or out-of-range taker', () => {
    expect(isObjectRemovedEvent({ kind: 'object_removed', objectId: 3 })).toBe(false);
    expect(isObjectRemovedEvent({ kind: 'object_removed', objectId: 3, takenBy: -1 })).toBe(false);
    expect(isObjectRemovedEvent({ kind: 'object_removed', objectId: 3, takenBy: 0x10000 })).toBe(
      false,
    );
  });
});

describe('world message', () => {
  const object = { objectId: 1, objectKind: 'trash', x: 0, y: 0, z: 0, shrinks: 2 };

  it('accepts the catch-up shape, vehicles seam included', () => {
    expect(isWorldObjectState(object)).toBe(true);
    expect(isWorldMessage({ type: 'world', seq: 14, objects: [object], vehicles: [] })).toBe(true);
    expect(isWorldMessage({ type: 'world', seq: 0, objects: [], vehicles: [] })).toBe(true);
  });

  it('rejects a bad object, a missing vehicles array and a negative seq', () => {
    expect(isWorldObjectState({ ...object, shrinks: -1 })).toBe(false);
    expect(isWorldMessage({ type: 'world', seq: 1, objects: [{}], vehicles: [] })).toBe(false);
    expect(isWorldMessage({ type: 'world', seq: 1, objects: [] })).toBe(false);
    expect(isWorldMessage({ type: 'world', seq: -1, objects: [], vehicles: [] })).toBe(false);
  });
});

it('reserves a world sender id no lowest-free assignment can reach', () => {
  expect(WORLD_SENDER_ID).toBeGreaterThan(NET_INSTANCE_CAP);
  expect(WORLD_SENDER_ID).toBeLessThanOrEqual(0xffff);
});

it('lists every world kind, requests and facts both', () => {
  expect([...WORLD_EVENT_KINDS].sort()).toEqual(
    [
      'object_burst',
      'object_hit',
      'object_removed',
      'object_shrink',
      'object_spawn',
      'pickup_request',
    ].sort(),
  );
});

describe('scatterTrashRing', () => {
  /** A tiny LCG, so "fixed seed" means exactly that. */
  function seededRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
      state = (state * 1664525 + 1013904223) >>> 0;
      return state / 0x100000000;
    };
  }

  it('is deterministic under a fixed seed', () => {
    const options = { count: 14, centreX: -300, centreZ: 900, innerRadiusM: 8, outerRadiusM: 34 };
    const first = scatterTrashRing({ ...options, rng: seededRng(42) });
    const second = scatterTrashRing({ ...options, rng: seededRng(42) });
    expect(second).toEqual(first);
    // And a different seed genuinely moves the field — determinism, not constancy.
    expect(scatterTrashRing({ ...options, rng: seededRng(43) })).not.toEqual(first);
  });

  it('keeps every spot inside the requested ring, centred where asked', () => {
    const spots = scatterTrashRing({
      count: 40,
      centreX: 100,
      centreZ: -50,
      innerRadiusM: 8,
      outerRadiusM: 34,
      rng: seededRng(7),
    });
    expect(spots).toHaveLength(40);
    for (const spot of spots) {
      const radius = Math.hypot(spot.x - 100, spot.z + 50);
      expect(radius).toBeGreaterThanOrEqual(8);
      expect(radius).toBeLessThanOrEqual(34);
    }
  });
});
