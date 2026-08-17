/**
 * The world arbiter's authority rules, each one a test that fails when the rule is
 * commented out of `world.ts`: the seeded field and its catch-up, the server-assigned
 * object id, hit→shrink→burst→drop converging identically on every socket, first-valid-
 * wins pickups, the forged-fact firewall, the 256-object cap and the five-minute expiry.
 *
 * Socket tests run the real relay end to end; the cap and the clock run against
 * `createWorldArbiter` directly, because 257 spawns through a 60-message/s socket limit
 * and five minutes of wall time are prices the same assertions do not require.
 */

import type { Server } from 'node:http';

import { connectRelay } from '@grandfun/net';
import type { RelayClient } from '@grandfun/net';
import {
  TILE_SIZE_M,
  WORLD_SENDER_ID,
  isObjectBurstEvent,
  isObjectRemovedEvent,
  isObjectShrinkEvent,
  isObjectSpawnEvent,
  scatterTrashRing,
  tileOriginLocal,
} from '@grandfun/shared';
import type {
  GameEvent,
  GameEventEnvelope,
  ObjectHitEvent,
  ObjectRemovedEvent,
  ObjectShrinkEvent,
  ObjectSpawnRequest,
  PickupRequestEvent,
  WorldMessage,
  WorldObjectState,
} from '@grandfun/shared';
import { afterEach, describe, expect, it } from 'vitest';

import { createHttpServer } from './http.js';
import type { Relay, RelayOptions } from './relay.js';
import { createRelay } from './relay.js';
import {
  MAX_WORLD_OBJECTS,
  WORLD_FOOD_TTL_MS,
  WORLD_SEED_BAGS,
  createWorldArbiter,
} from './world.js';

const TIMEOUT_MS = 3000;

/** Every bag rolls 3 hits (2 + ⌊0.5·3⌋) and every drop rolls food (0.5 < 0.6). */
const SCRIPTED_RNG = (): number => 0.5;

const running: Array<{ server: Server; relay: Relay }> = [];
const clients: RelayClient[] = [];

afterEach(async () => {
  for (const client of clients) client.close();
  clients.length = 0;
  for (const { server, relay } of running) {
    await relay.close();
    server.closeAllConnections();
    await new Promise<void>((done) => server.close(() => done()));
  }
  running.length = 0;
});

async function start(options: RelayOptions = {}): Promise<{ wsUrl: string }> {
  const server = createHttpServer({ clientDir: null, bakeDir: null });
  const relay = createRelay(server, null, { worldRng: SCRIPTED_RNG, ...options });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', () => done()));
  running.push({ server, relay });
  const address = server.address();
  const port = typeof address === 'object' && address !== null ? address.port : 0;
  return { wsUrl: `ws://127.0.0.1:${port}/ws` };
}

async function join(wsUrl: string, name: string): Promise<RelayClient> {
  const client = await connectRelay({ url: wsUrl, name });
  clients.push(client);
  return client;
}

function delay(ms: number): Promise<void> {
  return new Promise<void>((done) => setTimeout(done, ms).unref());
}

async function waitUntil(condition: () => boolean, what: string): Promise<void> {
  const deadline = performance.now() + TIMEOUT_MS;
  while (!condition()) {
    if (performance.now() > deadline) throw new Error(`Timed out waiting for ${what}.`);
    await delay(5);
  }
}

function collect(client: RelayClient): GameEventEnvelope[] {
  const received: GameEventEnvelope[] = [];
  client.onEvent((envelope) => received.push(envelope));
  return received;
}

function world(client: RelayClient): { message: WorldMessage | null } {
  const holder: { message: WorldMessage | null } = { message: null };
  client.onWorld((message) => {
    holder.message = message;
  });
  return holder;
}

/** Stand the client at `(x, z)` on the wire, so its hit claims pass the range bound. */
function standAt(client: RelayClient, x: number, z: number): void {
  client.send({
    position: { x, y: 0, z },
    rotation: { x: 0, y: 0, z: 0, w: 1 },
    velocity: { x: 0, y: 0, z: 0 },
    state: 'walking',
    vehicleId: null,
  });
}

function sendHit(client: RelayClient, objectId: number): void {
  const event: ObjectHitEvent = { kind: 'object_hit', objectId };
  client.sendEvent(event);
}

function sendPickup(client: RelayClient, objectId: number): void {
  const event: PickupRequestEvent = { kind: 'pickup_request', objectId };
  client.sendEvent(event);
}

/** The positions the seed must land on: same maths, same scripted dice. */
function expectedSeedSpots(): readonly { x: number; z: number }[] {
  const origin = tileOriginLocal({ x: -1, z: 6 });
  return scatterTrashRing({
    count: WORLD_SEED_BAGS,
    centreX: origin.x + TILE_SIZE_M / 2,
    centreZ: origin.z + TILE_SIZE_M / 2,
    innerRadiusM: 8,
    outerRadiusM: 34,
    rng: SCRIPTED_RNG,
  });
}

/**
 * Bursts seeded bag 1 with three scripted hits, leaving its food drop (objectId 15) on
 * the street. The shared preamble for the burst, race and catch-up tests.
 */
async function burstFirstBag(
  a: RelayClient,
  seenByA: GameEventEnvelope[],
): Promise<{ dropId: number }> {
  const [bag] = expectedSeedSpots();
  if (bag === undefined) throw new Error('The seed must place at least one bag.');
  // The snapshot rides the same socket as the hits, so the relay reads the position
  // before the first claim — TCP ordering is the synchronisation.
  standAt(a, bag.x, bag.z);
  sendHit(a, 1);
  sendHit(a, 1);
  sendHit(a, 1);
  await waitUntil(
    () => seenByA.some((seen) => seen.event.kind === 'object_burst'),
    'the burst of bag 1',
  );
  const drop = seenByA.find((seen) => isObjectSpawnEvent(seen.event));
  if (drop === undefined || !isObjectSpawnEvent(drop.event)) {
    throw new Error('The burst must spawn a drop.');
  }
  return { dropId: drop.event.objectId };
}

describe('seeding and the catch-up (Steps 2 and 5)', () => {
  it('seeds the same fourteen bags once, at the instance spawn, for the first joiner', async () => {
    const { wsUrl } = await start();
    const a = await join(wsUrl, 'Ada');
    const worldForA = world(a);

    await waitUntil(() => worldForA.message !== null, "A's world catch-up");
    const message = worldForA.message;
    expect(message?.objects).toHaveLength(WORLD_SEED_BAGS);
    // The Part 03 seam carries vehicles now: the world car, seeded once, unoccupied.
    // Its own arbitration lives in relay-vehicles.test.ts; here it only proves the seam.
    expect(message?.vehicles).toHaveLength(1);
    expect(message?.vehicles[0]?.vehicleId).toBe(1);
    expect(message?.vehicles[0]?.driverId).toBeNull();
    // No events have been sequenced yet, so nothing can be staler than this snapshot.
    expect(message?.seq).toBe(0);

    const spots = expectedSeedSpots();
    message?.objects.forEach((object, index) => {
      expect(object.objectKind).toBe('trash');
      expect(object.shrinks).toBe(0);
      expect(object.objectId).toBe(index + 1);
      expect(object.x).toBeCloseTo(spots[index]?.x ?? Number.NaN, 6);
      expect(object.z).toBeCloseTo(spots[index]?.z ?? Number.NaN, 6);
      // Advisory height: the server does not know the street; each client probes its own.
      expect(object.y).toBe(0);
    });

    // The second joiner gets the identical field from the catch-up, not a re-seed.
    const b = await join(wsUrl, 'Bob');
    const worldForB = world(b);
    await waitUntil(() => worldForB.message !== null, "B's world catch-up");
    expect(worldForB.message?.objects).toEqual(message?.objects);
  });

  it('gives a late joiner bursts, shrinks and drops exactly as the room sees them', async () => {
    const { wsUrl } = await start();
    const a = await join(wsUrl, 'Ada');
    const worldForA = world(a);
    const seenByA = collect(a);
    await waitUntil(() => worldForA.message !== null, "A's world catch-up");

    const { dropId } = await burstFirstBag(a, seenByA);

    // Half-punch bag 2: two hits of its scripted three, so its shrink count is 2.
    const spots = expectedSeedSpots();
    const secondBag = spots[1];
    if (secondBag === undefined) throw new Error('The seed must place a second bag.');
    standAt(a, secondBag.x, secondBag.z);
    sendHit(a, 2);
    sendHit(a, 2);
    await waitUntil(
      () => seenByA.filter((seen) => seen.event.kind === 'object_shrink').length >= 4,
      'both shrinks on bag 2',
    );

    const b = await join(wsUrl, 'Bob');
    const worldForB = world(b);
    await waitUntil(() => worldForB.message !== null, "B's world catch-up");
    const objects = worldForB.message?.objects ?? [];

    // Fourteen bags minus the burst one, plus its drop.
    expect(objects).toHaveLength(WORLD_SEED_BAGS);
    expect(objects.some((object) => object.objectId === 1)).toBe(false);
    expect(objects.find((object) => object.objectId === 2)?.shrinks).toBe(2);
    const drop = objects.find((object) => object.objectId === dropId);
    expect(drop?.objectKind).toBe('food');
    for (const object of objects) {
      if (object.objectId !== 2 && object.objectId !== dropId) {
        expect(object.shrinks).toBe(0);
      }
    }

    // B's registry view deep-equals A's: A's catch-up folded through A's event stream.
    const view = new Map<number, WorldObjectState>();
    for (const object of worldForA.message?.objects ?? []) view.set(object.objectId, object);
    for (const { event } of seenByA) {
      if (isObjectSpawnEvent(event)) {
        const { objectId, objectKind, x, y, z } = event;
        view.set(objectId, { objectId, objectKind, x, y, z, shrinks: 0 });
      } else if (isObjectShrinkEvent(event)) {
        const shrunk = view.get(event.objectId);
        if (shrunk !== undefined) {
          view.set(shrunk.objectId, { ...shrunk, shrinks: shrunk.shrinks + 1 });
        }
      } else if (isObjectBurstEvent(event) || isObjectRemovedEvent(event)) {
        view.delete(event.objectId);
      }
    }
    const sortById = (left: WorldObjectState, right: WorldObjectState): number =>
      left.objectId - right.objectId;
    expect([...objects].sort(sortById)).toEqual([...view.values()].sort(sortById));
  });
});

describe('spawn requests (Steps 1 and 6)', () => {
  it('assigns the id itself and broadcasts the fact to every socket', async () => {
    const { wsUrl } = await start();
    const a = await join(wsUrl, 'Ada');
    const b = await join(wsUrl, 'Bob');
    const seenByA = collect(a);
    const seenByB = collect(b);

    // A smuggled objectId must be ignored — the server's counter is the only namer.
    const request = { kind: 'object_spawn', objectKind: 'food', x: 5, y: 9, z: -6, objectId: 999 };
    a.sendEvent(request as unknown as ObjectSpawnRequest);

    await waitUntil(
      () => seenByA.length >= 1 && seenByB.length >= 1,
      'the spawn fact on both sockets',
    );
    for (const seen of [seenByA, seenByB]) {
      const [fact] = seen;
      expect(fact !== undefined && isObjectSpawnEvent(fact.event)).toBe(true);
      if (fact === undefined || !isObjectSpawnEvent(fact.event)) continue;
      // Fourteen seeded bags took ids 1–14; the first requested spawn is 15.
      expect(fact.event.objectId).toBe(WORLD_SEED_BAGS + 1);
      expect(fact.event.objectKind).toBe('food');
      expect(fact.event.x).toBe(5);
      expect(fact.event.y).toBe(9);
      expect(fact.event.z).toBe(-6);
      // World facts are authored by the relay, never in a player's name.
      expect(fact.senderId).toBe(WORLD_SENDER_ID);
    }
  });
});

describe('hit → shrink → burst → drop (Step 3)', () => {
  it('yields exactly two shrinks, one burst and one drop, in identical seq order everywhere', async () => {
    const { wsUrl } = await start();
    const a = await join(wsUrl, 'Ada');
    const b = await join(wsUrl, 'Bob');
    const seenByA = collect(a);
    const seenByB = collect(b);

    const { dropId } = await burstFirstBag(a, seenByA);
    await waitUntil(() => seenByB.length === seenByA.length, "B to catch up with A's stream");

    for (const seen of [seenByA, seenByB]) {
      expect(seen.map((envelope) => envelope.event.kind)).toEqual([
        'object_shrink',
        'object_shrink',
        'object_burst',
        'object_spawn',
      ]);
      for (const envelope of seen) expect(envelope.senderId).toBe(WORLD_SENDER_ID);
      const drop = seen[3];
      expect(drop !== undefined && isObjectSpawnEvent(drop.event)).toBe(true);
      if (drop === undefined || !isObjectSpawnEvent(drop.event)) continue;
      expect(drop.event.objectId).toBe(dropId);
      // The scripted 0.5 rolls under the 60% food chance, on the server's dice.
      expect(drop.event.objectKind).toBe('food');
      const [bag] = expectedSeedSpots();
      expect(drop.event.x).toBeCloseTo(bag?.x ?? Number.NaN, 6);
      expect(drop.event.z).toBeCloseTo(bag?.z ?? Number.NaN, 6);
    }
    // Identical order is identical seq, envelope for envelope.
    expect(seenByA.map((envelope) => envelope.seq)).toEqual(
      seenByB.map((envelope) => envelope.seq),
    );
  });

  it('refuses a hit claimed from across the city', async () => {
    const { wsUrl } = await start();
    const a = await join(wsUrl, 'Ada');
    const seenByA = collect(a);

    const [bag] = expectedSeedSpots();
    standAt(a, (bag?.x ?? 0) + 500, bag?.z ?? 0);
    sendHit(a, 1);
    // A valid spawn afterwards proves the refused hit was dropped, not queued.
    const probe: ObjectSpawnRequest = {
      kind: 'object_spawn',
      objectKind: 'drink',
      x: 0,
      y: 0,
      z: 0,
    };
    a.sendEvent(probe);
    await waitUntil(
      () => seenByA.some((seen) => seen.event.kind === 'object_spawn'),
      'the probe spawn',
    );
    expect(seenByA.some((seen) => seen.event.kind === 'object_shrink')).toBe(false);
  });
});

describe('exclusive pickups (Step 4)', () => {
  it('grants one sandwich to exactly one of two racing sockets', async () => {
    const { wsUrl } = await start();
    const a = await join(wsUrl, 'Ada');
    const b = await join(wsUrl, 'Bob');
    const seenByA = collect(a);
    const seenByB = collect(b);

    const { dropId } = await burstFirstBag(a, seenByA);

    // The race: both requests in the same tick, arrival order decided by the relay.
    sendPickup(a, dropId);
    sendPickup(b, dropId);

    await waitUntil(
      () => seenByA.some((seen) => isObjectRemovedEvent(seen.event)),
      'the pickup grant',
    );
    // Settle, so a second grant would have arrived if the first-wins guard were gone.
    await delay(150);

    for (const seen of [seenByA, seenByB]) {
      const removals = seen
        .map((envelope) => envelope.event)
        .filter((event): event is ObjectRemovedEvent => isObjectRemovedEvent(event));
      expect(removals).toHaveLength(1);
      expect(removals[0]?.objectId).toBe(dropId);
      expect([a.playerId, b.playerId]).toContain(removals[0]?.takenBy);
    }
    // Deterministically the same winner on every socket: the server's order is the truth.
    const winnerForA = seenByA.find((seen) => isObjectRemovedEvent(seen.event));
    const winnerForB = seenByB.find((seen) => isObjectRemovedEvent(seen.event));
    expect(winnerForA?.event).toEqual(winnerForB?.event);
    expect(winnerForA?.seq).toBe(winnerForB?.seq);
  });
});

describe('the forged-fact firewall', () => {
  it('consumes world kinds from clients rather than relaying them', async () => {
    const { wsUrl } = await start();
    const a = await join(wsUrl, 'Ada');
    const b = await join(wsUrl, 'Bob');
    const seenByB = collect(b);

    // Server-to-client kinds, forged client-side. Every one must die at the arbiter.
    const forgedRemoved: ObjectRemovedEvent = {
      kind: 'object_removed',
      objectId: 1,
      takenBy: null,
    };
    a.sendEvent(forgedRemoved);
    const forgedShrink: ObjectShrinkEvent = { kind: 'object_shrink', objectId: 1 };
    a.sendEvent(forgedShrink);
    const forgedBurst: GameEvent = { kind: 'object_burst' };
    a.sendEvent(forgedBurst);

    // A non-world event afterwards still flows, and is the fence the assertion sits on.
    a.sendEvent({ kind: 'after-forgeries' });
    await waitUntil(
      () => seenByB.some((seen) => seen.event.kind === 'after-forgeries'),
      'the honest event after the forgeries',
    );
    expect(seenByB).toHaveLength(1);
  });
});

describe('the arbiter itself: cap and clock', () => {
  interface Harness {
    readonly broadcasts: GameEvent[];
    readonly arbiter: ReturnType<typeof createWorldArbiter>;
    nowMs: number;
  }

  function harness(): Harness {
    const broadcasts: GameEvent[] = [];
    const state: Harness = {
      broadcasts,
      nowMs: 1_000_000,
      arbiter: createWorldArbiter({
        broadcast: (event) => broadcasts.push(event),
        currentSeq: () => broadcasts.length,
        now: () => state.nowMs,
        rng: SCRIPTED_RNG,
      }),
    };
    return state;
  }

  const spawnRequest = (x: number): ObjectSpawnRequest => ({
    kind: 'object_spawn',
    objectKind: 'drink',
    x,
    y: 0,
    z: 0,
  });

  it('expires the oldest object on the 257th spawn, with takenBy null for object 1', () => {
    const { arbiter, broadcasts } = harness();
    arbiter.onJoin(); // Seeds bags 1–14.
    for (let index = 0; index < MAX_WORLD_OBJECTS - WORLD_SEED_BAGS; index += 1) {
      expect(arbiter.handleEvent(0, null, spawnRequest(index))).toBe(true);
    }
    expect(arbiter.size()).toBe(MAX_WORLD_OBJECTS);
    expect(broadcasts.some((event) => isObjectRemovedEvent(event))).toBe(false);

    // The 257th spawn of the instance's lifetime: the world stays bounded, oldest first.
    arbiter.handleEvent(0, null, spawnRequest(999));
    expect(arbiter.size()).toBe(MAX_WORLD_OBJECTS);
    const removed = broadcasts.find((event) => isObjectRemovedEvent(event));
    expect(removed).toEqual({ kind: 'object_removed', objectId: 1, takenBy: null });
  });

  it('expires a five-minute-old drop on the sweep while a bag the same age survives', () => {
    const state = harness();
    state.arbiter.onJoin();
    state.arbiter.handleEvent(0, null, spawnRequest(3));
    const sizeBefore = state.arbiter.size();

    // One millisecond short survives the sweep; one past the TTL does not.
    state.nowMs += WORLD_FOOD_TTL_MS - 1;
    state.arbiter.sweep();
    expect(state.arbiter.size()).toBe(sizeBefore);

    state.nowMs += 2;
    state.arbiter.sweep();
    expect(state.arbiter.size()).toBe(sizeBefore - 1);
    const removed = state.broadcasts.filter((event) => isObjectRemovedEvent(event));
    expect(removed).toEqual([
      { kind: 'object_removed', objectId: WORLD_SEED_BAGS + 1, takenBy: null },
    ]);
    // The bags — the same age to the millisecond — persist until burst.
    expect(state.arbiter.size()).toBe(WORLD_SEED_BAGS);
  });

  it('grants a raced pickup to the first arrival and drops the second silently', () => {
    const state = harness();
    state.arbiter.handleEvent(0, null, spawnRequest(3));
    const pickup: PickupRequestEvent = { kind: 'pickup_request', objectId: 1 };

    expect(state.arbiter.handleEvent(7, null, pickup)).toBe(true);
    expect(state.arbiter.handleEvent(9, null, pickup)).toBe(true);

    const removed = state.broadcasts.filter((event) => isObjectRemovedEvent(event));
    // Granting both — the guard commented out — makes this a two-element array.
    expect(removed).toEqual([{ kind: 'object_removed', objectId: 1, takenBy: 7 }]);
  });

  it('leaves non-world kinds to the relay', () => {
    const state = harness();
    expect(state.arbiter.handleEvent(0, null, { kind: 'punch' })).toBe(false);
    expect(state.broadcasts).toHaveLength(0);
  });
});
