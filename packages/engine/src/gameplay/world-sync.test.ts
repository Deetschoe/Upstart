/**
 * The client half of the world arbiter, driven through a faked wire: intents leave as the
 * right event shapes, facts apply to the field, and only the named taker banks a grant.
 */

import { describe, expect, it } from 'vitest';

import type { GameEvent, GameEventEnvelope, WorldMessage } from '@grandfun/shared';
import { WORLD_SENDER_ID } from '@grandfun/shared';

import { createInventory } from './inventory.js';
import type { Inventory } from './inventory.js';
import { PUNCH_REACH_M, createTrashField } from './trash.js';
import type { TrashField } from './trash.js';
import { WORLD_PICKUP_REQUEST_RATE_PER_S, createWorldSync } from './world-sync.js';

const MY_ID = 3;
const OTHER_ID = 5;

interface Wire {
  readonly sent: GameEvent[];
  readonly field: TrashField;
  readonly inventory: Inventory;
  /** Deliver a server fact as its envelope, the way the socket would. */
  fact(event: GameEvent): void;
  world(message: WorldMessage): void;
  nowMs: number;
}

function wire(): Wire {
  const sent: GameEvent[] = [];
  const eventListeners: Array<(envelope: GameEventEnvelope) => void> = [];
  const worldListeners: Array<(message: WorldMessage) => void> = [];
  const field = createTrashField({ count: 0 });
  const inventory = createInventory();
  let seq = 0;

  const state: Wire = {
    sent,
    field,
    inventory,
    nowMs: 1_000_000,
    fact(event: GameEvent): void {
      seq += 1;
      const envelope: GameEventEnvelope = { type: 'event', seq, senderId: WORLD_SENDER_ID, event };
      for (const listener of eventListeners) listener(envelope);
    },
    world(message: WorldMessage): void {
      for (const listener of worldListeners) listener(message);
    },
  };

  createWorldSync({
    field,
    inventory,
    now: () => state.nowMs,
    client: {
      playerId: MY_ID,
      sendEvent: (event) => sent.push(event),
      onEvent: (listener) => eventListeners.push(listener),
      onWorld: (listener) => worldListeners.push(listener),
    },
  });

  return state;
}

function spawnFact(objectId: number, objectKind: 'trash' | 'food' | 'drink', z = 4): GameEvent {
  return { kind: 'object_spawn', objectId, objectKind, x: 0, y: 0, z } as GameEvent;
}

describe('world sync', () => {
  it('materialises the catch-up, shrink counts included', () => {
    const state = wire();
    state.world({
      type: 'world',
      seq: 14,
      objects: [
        { objectId: 1, objectKind: 'trash', x: 0, y: 0, z: 4, shrinks: 2 },
        { objectId: 2, objectKind: 'food', x: 3, y: 0, z: 0, shrinks: 0 },
      ],
      vehicles: [],
    });

    expect(state.field.bagsRemaining).toBe(1);
    expect(state.field.pickupsOnGround).toBe(1);
    expect(state.field.group.children[0]?.scale.x).toBeCloseTo(0.88 ** 2, 6);
  });

  it('turns a punch into an object_hit and applies the shrink only on the echo', () => {
    const state = wire();
    state.fact(spawnFact(1, 'trash'));

    const from = 4 - PUNCH_REACH_M * 0.5;
    expect(state.field.punch(0, from, 0)).toEqual({ hit: true, broke: false, dropped: null });
    expect(state.sent).toEqual([{ kind: 'object_hit', objectId: 1 }]);
    expect(state.field.group.children[0]?.scale.x).toBe(1);

    state.fact({ kind: 'object_shrink', objectId: 1 } as GameEvent);
    expect(state.field.group.children[0]?.scale.x).toBeCloseTo(0.88, 6);

    state.fact({ kind: 'object_burst', objectId: 1 } as GameEvent);
    state.fact(spawnFact(2, 'food'));
    expect(state.field.bagsRemaining).toBe(0);
    expect(state.field.pickupsOnGround).toBe(1);
  });

  it('banks a grant naming us, and only then', () => {
    const state = wire();
    state.fact(spawnFact(1, 'drink'));

    state.field.collect(0, 4);
    expect(state.sent).toEqual([{ kind: 'pickup_request', objectId: 1 }]);
    expect(state.inventory.count).toBe(0);

    state.fact({ kind: 'object_removed', objectId: 1, takenBy: MY_ID } as GameEvent);
    expect(state.inventory.count).toBe(1);
    expect(state.inventory.slots[0]).toBe('drink');
    expect(state.field.pickupsOnGround).toBe(0);
  });

  it('watches a rival take the cube: it vanishes and nothing is banked', () => {
    const state = wire();
    state.fact(spawnFact(1, 'food'));

    state.fact({ kind: 'object_removed', objectId: 1, takenBy: OTHER_ID } as GameEvent);
    expect(state.field.pickupsOnGround).toBe(0);
    expect(state.inventory.count).toBe(0);
  });

  it('forfeits a grant the bag can no longer hold', () => {
    const state = wire();
    state.fact(spawnFact(1, 'food'));
    while (!state.inventory.full) state.inventory.add('drink');

    state.fact({ kind: 'object_removed', objectId: 1, takenBy: MY_ID } as GameEvent);
    // The item is simply gone — the server is told nothing, and nothing throws.
    expect(state.field.pickupsOnGround).toBe(0);
    expect(state.inventory.slots.includes('food')).toBe(false);
  });

  it('throttles pickup requests to five a second while standing on a cube', () => {
    const state = wire();
    state.fact(spawnFact(1, 'food'));

    // A 60 fps walk-over: every frame retries, the throttle answers for the wire.
    for (let frame = 0; frame < 30; frame += 1) {
      state.field.collect(0, 4);
      state.nowMs += 1000 / 60;
    }
    const interval = 1000 / WORLD_PICKUP_REQUEST_RATE_PER_S;
    const expected = Math.floor((30 * (1000 / 60)) / interval) + 1;
    expect(state.sent).toHaveLength(expected);
    expect(state.sent.length).toBeLessThanOrEqual(3);
  });

  it('routes the spawn commands out as requests', () => {
    const state = wire();
    state.field.spawnBag(1, 2, 10);
    state.field.spawnPickup('drink', 3, 4, 11);

    expect(state.sent).toEqual([
      { kind: 'object_spawn', objectKind: 'trash', x: 1, y: 10, z: 2 },
      { kind: 'object_spawn', objectKind: 'drink', x: 3, y: 11, z: 4 },
    ]);
    // Nothing local until the echo names the object.
    expect(state.field.bagsRemaining).toBe(0);
    expect(state.field.pickupsOnGround).toBe(0);
  });
});
