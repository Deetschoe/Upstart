/**
 * The vehicle arbiter's authority rules, each one a test that fails when the rule is
 * commented out of `vehicles.ts`: the seeded world car and its catch-up, server-assigned
 * spawn ids, the driver-seat race yielding exactly one grant and one targeted deny, the
 * one-body-one-seat invariant, the full board→exit→re-board sequence, the forged-fact
 * firewall — and the riskiest step in the whole goal, a driver socket force-terminated
 * mid-ride resolving to unseat-then-promote on consecutive `seq`, never a passenger
 * sealed in a frozen car.
 *
 * Socket tests run the real relay end to end. The dead driver is a real `ws` client
 * `terminate()`d without a close frame — the same wire signature as a yanked cable. The
 * despawn grace and the vehicle cap run against `createVehicleArbiter` directly, because
 * sixty seconds of wall clock and eight distinct summoners are prices the same
 * assertions do not require.
 */

import type { Server } from 'node:http';

import { connectRelay, encodeSnapshot } from '@grandfun/net';
import type { RelayClient } from '@grandfun/net';
import {
  NET_SCHEMA_VERSION,
  NET_SNAPSHOT_BYTE_LENGTH,
  TILE_SIZE_M,
  WORLD_SENDER_ID,
  isVehicleDenyEvent,
  isVehicleSeatEvent,
  isVehicleSpawnEvent,
  isVehicleUnseatEvent,
  tileOriginLocal,
} from '@grandfun/shared';
import type {
  GameEvent,
  GameEventEnvelope,
  PlayerTransformSnapshot,
  VehicleDenyEvent,
  VehicleDespawnEvent,
  VehicleEnterRequest,
  VehicleSeatEvent,
  VehicleSpawnRequest,
  VehicleUnseatRequest,
  WorldMessage,
} from '@grandfun/shared';
import { WebSocket as RawSocket } from 'ws';
import { afterEach, describe, expect, it } from 'vitest';

import { createHttpServer } from './http.js';
import type { Relay, RelayOptions } from './relay.js';
import { createRelay } from './relay.js';
import { SPAWN_TILE_X, SPAWN_TILE_Z } from './world.js';
import { createVehicleArbiter } from './vehicles.js';

const TIMEOUT_MS = 3000;

const running: Array<{ server: Server; relay: Relay }> = [];
const clients: RelayClient[] = [];
const rawSockets: RawSocket[] = [];

afterEach(async () => {
  for (const client of clients) client.close();
  clients.length = 0;
  for (const socket of rawSockets) socket.terminate();
  rawSockets.length = 0;
  for (const { server, relay } of running) {
    await relay.close();
    server.closeAllConnections();
    await new Promise<void>((done) => server.close(() => done()));
  }
  running.length = 0;
});

async function start(options: RelayOptions = {}): Promise<{ wsUrl: string }> {
  const server = createHttpServer({ clientDir: null, bakeDir: null });
  const relay = createRelay(server, null, options);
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

function enterRequest(vehicleId: number, seat: 'driver' | 'passenger'): VehicleEnterRequest {
  return { kind: 'vehicle_enter_request', vehicleId, seat };
}

/** The kerb vehicle 1 is seeded on: spawn-tile centre plus the runtime's (+6, +4). */
function seededCarSpot(): { x: number; z: number } {
  const origin = tileOriginLocal({ x: SPAWN_TILE_X, z: SPAWN_TILE_Z });
  return { x: origin.x + TILE_SIZE_M / 2 + 6, z: origin.z + TILE_SIZE_M / 2 + 4 };
}

function seatGrants(seen: readonly GameEventEnvelope[]): GameEventEnvelope[] {
  return seen.filter((envelope) => isVehicleSeatEvent(envelope.event));
}

function denies(seen: readonly GameEventEnvelope[]): GameEventEnvelope[] {
  return seen.filter((envelope) => isVehicleDenyEvent(envelope.event));
}

/**
 * A relay client with a socket the test can kill without a close frame — the shape of a
 * driver whose network died mid-corner, which `RelayClient` deliberately cannot fake.
 */
interface RawDriver {
  readonly socket: RawSocket;
  readonly playerId: number;
  sendEvent(event: GameEvent): void;
  /** One binary snapshot, standing at this pose with a pure-yaw heading. */
  sendSnapshot(x: number, z: number, headingRad: number): void;
}

async function joinRaw(wsUrl: string, name: string): Promise<RawDriver> {
  const socket = new RawSocket(wsUrl);
  rawSockets.push(socket);
  let playerId: number | null = null;
  socket.on('message', (data, isBinary) => {
    if (isBinary || playerId !== null) return;
    const parsed: unknown = JSON.parse(String(data));
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      (parsed as Record<string, unknown>)['type'] === 'ack'
    ) {
      playerId = Number((parsed as Record<string, unknown>)['playerId']);
    }
  });
  await new Promise<void>((done, fail) => {
    socket.once('open', done);
    socket.once('error', fail);
  });
  socket.send(JSON.stringify({ type: 'join', name, schemaVersion: NET_SCHEMA_VERSION }));
  await waitUntil(() => playerId !== null, `${name}'s ack`);

  const view = new DataView(new ArrayBuffer(NET_SNAPSHOT_BYTE_LENGTH));
  return {
    socket,
    get playerId(): number {
      return playerId ?? 0;
    },
    sendEvent(event: GameEvent): void {
      socket.send(JSON.stringify({ type: 'event', event }));
    },
    sendSnapshot(x: number, z: number, headingRad: number): void {
      const snapshot: PlayerTransformSnapshot = {
        schemaVersion: NET_SCHEMA_VERSION,
        playerId: playerId ?? 0,
        position: { x, y: 11, z },
        rotation: { x: 0, y: Math.sin(headingRad / 2), z: 0, w: Math.cos(headingRad / 2) },
        velocity: { x: 0, y: 0, z: 0 },
        state: 'driving',
        drunk: false,
        airborne: false,
        vehicleId: 1,
        serverTimeMs: 0,
      };
      encodeSnapshot(view, 0, snapshot);
      socket.send(view.buffer);
    },
  };
}

describe('the seeded world car and the catch-up (Steps 2 and 4)', () => {
  it('seeds vehicle 1 at the spawn kerb, once, unoccupied, for every joiner', async () => {
    const { wsUrl } = await start();
    const a = await join(wsUrl, 'Ada');
    const worldForA = world(a);
    await waitUntil(() => worldForA.message !== null, "A's world catch-up");

    const spot = seededCarSpot();
    expect(worldForA.message?.vehicles).toEqual([
      {
        vehicleId: 1,
        x: spot.x,
        y: 0,
        z: spot.z,
        headingRad: 0,
        driverId: null,
        passengerId: null,
      },
    ]);

    const b = await join(wsUrl, 'Bob');
    const worldForB = world(b);
    await waitUntil(() => worldForB.message !== null, "B's world catch-up");
    expect(worldForB.message?.vehicles).toEqual(worldForA.message?.vehicles);
  });
});

describe('spawn requests (Step 2)', () => {
  it('assigns the id itself — a client-claimed vehicleId is ignored — and broadcasts', async () => {
    const { wsUrl } = await start();
    const a = await join(wsUrl, 'Ada');
    const b = await join(wsUrl, 'Bob');
    const seenByA = collect(a);
    const seenByB = collect(b);

    // The smuggled id 7 must not survive: the server allocates lowest-free, which after
    // the seeded vehicle 1 is 2.
    const request = { kind: 'vehicle_spawn', x: 3, y: 0, z: -4, headingRad: 1.5, vehicleId: 7 };
    a.sendEvent(request as unknown as VehicleSpawnRequest);

    await waitUntil(() => seenByA.length >= 1 && seenByB.length >= 1, 'the spawn fact');
    for (const seen of [seenByA, seenByB]) {
      const [fact] = seen;
      expect(fact !== undefined && isVehicleSpawnEvent(fact.event)).toBe(true);
      if (fact === undefined || !isVehicleSpawnEvent(fact.event)) continue;
      expect(fact.event.vehicleId).toBe(2);
      expect(fact.event.x).toBe(3);
      expect(fact.event.z).toBe(-4);
      expect(fact.event.headingRad).toBe(1.5);
      // Vehicle facts are authored by the relay, never in a player's name.
      expect(fact.senderId).toBe(WORLD_SENDER_ID);
    }
  });
});

describe('the driver-seat race (Step 1)', () => {
  it('grants exactly one driver and sends the loser a targeted deny', async () => {
    const { wsUrl } = await start();
    const a = await join(wsUrl, 'Ada');
    const b = await join(wsUrl, 'Bob');
    const seenByA = collect(a);
    const seenByB = collect(b);

    // Both presses in the same tick; the relay's arrival order is the tiebreak.
    a.sendEvent(enterRequest(1, 'driver'));
    b.sendEvent(enterRequest(1, 'driver'));

    await waitUntil(
      () => seatGrants(seenByA).length >= 1 && seatGrants(seenByB).length >= 1,
      'the seat grant on both sockets',
    );
    // Settle, so a second grant would have arrived if the seat check were gone.
    await delay(150);

    // Exactly one grant, identical on both sockets — the server's order is the truth.
    for (const seen of [seenByA, seenByB]) expect(seatGrants(seen)).toHaveLength(1);
    const grantForA = seatGrants(seenByA)[0];
    const grantForB = seatGrants(seenByB)[0];
    expect(grantForA?.event).toEqual(grantForB?.event);
    expect(grantForA?.seq).toBe(grantForB?.seq);
    if (grantForA === undefined || !isVehicleSeatEvent(grantForA.event)) throw new Error('grant');
    const winnerId = grantForA.event.playerId;
    expect([a.playerId, b.playerId]).toContain(winnerId);

    // The deny is targeted: the loser hears it, the winner never does.
    const loserSeen = winnerId === a.playerId ? seenByB : seenByA;
    const winnerSeen = winnerId === a.playerId ? seenByA : seenByB;
    expect(denies(loserSeen)).toHaveLength(1);
    expect(denies(winnerSeen)).toHaveLength(0);
  });

  it('denies a seated player another seat anywhere — one body, one seat', async () => {
    const { wsUrl } = await start();
    const a = await join(wsUrl, 'Ada');
    const seenByA = collect(a);

    // A second car to covet.
    const spawn: VehicleSpawnRequest = { kind: 'vehicle_spawn', x: 0, y: 0, z: 0, headingRad: 0 };
    a.sendEvent(spawn);
    a.sendEvent(enterRequest(1, 'driver'));
    await waitUntil(() => seatGrants(seenByA).length === 1, "A's driver grant in car 1");

    a.sendEvent(enterRequest(2, 'driver'));
    await waitUntil(() => denies(seenByA).length === 1, 'the already-seated deny');
    // The deny and no grant: with the "already seated" check commented out this becomes
    // a second vehicle_seat and the length assertion fails.
    expect(seatGrants(seenByA)).toHaveLength(1);
  });
});

describe('board, exit, re-board (Step 4)', () => {
  it('runs request → grant → unseat → re-grant to the other client, in seq order', async () => {
    const { wsUrl } = await start();
    const a = await join(wsUrl, 'Ada');
    const b = await join(wsUrl, 'Bob');
    const seenByB = collect(b);

    a.sendEvent(enterRequest(1, 'driver'));
    await waitUntil(() => seatGrants(seenByB).length === 1, "A's grant");

    const unseat: VehicleUnseatRequest = { kind: 'vehicle_unseat', vehicleId: 1 };
    a.sendEvent(unseat);
    await waitUntil(
      () => seenByB.some((seen) => isVehicleUnseatEvent(seen.event)),
      "A's unseat fact",
    );

    b.sendEvent(enterRequest(1, 'driver'));
    await waitUntil(() => seatGrants(seenByB).length === 2, "B's grant");

    const kinds = seenByB.map((seen) => seen.event.kind);
    expect(kinds).toEqual(['vehicle_seat', 'vehicle_unseat', 'vehicle_seat']);
    const second = seatGrants(seenByB)[1];
    if (second === undefined || !isVehicleSeatEvent(second.event)) throw new Error('grant');
    expect(second.event.playerId).toBe(b.playerId);
    // Strictly increasing seq — the one instance-wide order everything shares.
    const seqs = seenByB.map((seen) => seen.seq);
    expect([...seqs].sort((left, right) => left - right)).toEqual(seqs);
  });

  it('ignores an unseat for a seat the sender does not hold', async () => {
    const { wsUrl } = await start();
    const a = await join(wsUrl, 'Ada');
    const b = await join(wsUrl, 'Bob');
    const seenByB = collect(b);

    a.sendEvent(enterRequest(1, 'driver'));
    await waitUntil(() => seatGrants(seenByB).length === 1, "A's grant");

    // B tries to throw A out. Consumed, never relayed; A stays the driver.
    const forged: VehicleUnseatRequest = { kind: 'vehicle_unseat', vehicleId: 1 };
    b.sendEvent(forged);
    b.sendEvent({ kind: 'after-forgery' });
    await waitUntil(
      () => seenByB.some((seen) => seen.event.kind === 'after-forgery'),
      'the fence event',
    );
    expect(seenByB.some((seen) => isVehicleUnseatEvent(seen.event))).toBe(false);
  });
});

describe('the forged-fact firewall', () => {
  it('consumes vehicle kinds from clients rather than relaying them', async () => {
    const { wsUrl } = await start();
    const a = await join(wsUrl, 'Ada');
    const b = await join(wsUrl, 'Bob');
    const seenByB = collect(b);

    // Server-to-client kinds, forged client-side. Every one must die at the arbiter.
    const forgedSeat: VehicleSeatEvent = {
      kind: 'vehicle_seat',
      vehicleId: 1,
      seat: 'driver',
      playerId: a.playerId,
    };
    a.sendEvent(forgedSeat);
    const forgedDespawn: VehicleDespawnEvent = { kind: 'vehicle_despawn', vehicleId: 1 };
    a.sendEvent(forgedDespawn);
    const forgedDeny: VehicleDenyEvent = { kind: 'vehicle_deny', vehicleId: 1, reason: 'forged' };
    a.sendEvent(forgedDeny);
    a.sendEvent({ kind: 'after-forgeries' });

    await waitUntil(
      () => seenByB.some((seen) => seen.event.kind === 'after-forgeries'),
      'the honest event after the forgeries',
    );
    expect(seenByB).toHaveLength(1);
  });
});

describe('driver disconnect mid-ride (Step 6 — README risk #3)', () => {
  it('force-killing the driver socket yields unseat then promotion, on consecutive seq', async () => {
    const { wsUrl } = await start();
    const driver = await joinRaw(wsUrl, 'Ada');
    const b = await join(wsUrl, 'Bob');
    const seenByB = collect(b);
    const snapshots: PlayerTransformSnapshot[] = [];
    b.onSnapshot((snapshot) => snapshots.push(snapshot));

    driver.sendEvent(enterRequest(1, 'driver'));
    await waitUntil(() => seatGrants(seenByB).length === 1, "the driver's grant");
    b.sendEvent(enterRequest(1, 'passenger'));
    await waitUntil(() => seatGrants(seenByB).length === 2, "the passenger's grant");

    // The car is mid-motion: the driver's stream has moved it to (100, 200), heading
    // half a radian. The relay must have relayed the snapshot before the socket dies,
    // which B observes on the state path.
    driver.sendSnapshot(100, 200, 0.5);
    await waitUntil(
      () => snapshots.some((snapshot) => snapshot.position.x === 100),
      "the driver's final snapshot to round-trip",
    );

    // No close frame, no goodbye — the TCP socket is destroyed mid-ride.
    driver.socket.terminate();

    await waitUntil(() => seatGrants(seenByB).length === 3, 'the promotion');
    const unseat = seenByB.find((seen) => isVehicleUnseatEvent(seen.event));
    const promotion = seatGrants(seenByB)[2];
    if (unseat === undefined || !isVehicleUnseatEvent(unseat.event)) throw new Error('unseat');
    if (promotion === undefined || !isVehicleSeatEvent(promotion.event)) throw new Error('seat');

    // Server-sequenced: the dead driver leaves the seat before anyone takes it, and the
    // two facts are adjacent on the one seq stream — no tick exists with two drivers.
    expect(unseat.event.playerId).toBe(driver.playerId);
    expect(promotion.event).toEqual({
      kind: 'vehicle_seat',
      vehicleId: 1,
      seat: 'driver',
      playerId: b.playerId,
    });
    expect(promotion.seq).toBe(unseat.seq + 1);

    // A late joiner finds the promoted driver in a car parked where the stream ended —
    // the dead driver's final snapshot, not the spawn kerb.
    const c = await join(wsUrl, 'Cid');
    const worldForC = world(c);
    await waitUntil(() => worldForC.message !== null, "C's catch-up");
    const entry = worldForC.message?.vehicles.find((vehicle) => vehicle.vehicleId === 1);
    expect(entry?.driverId).toBe(b.playerId);
    expect(entry?.passengerId).toBeNull();
    expect(entry?.x).toBeCloseTo(100, 3);
    expect(entry?.z).toBeCloseTo(200, 3);
    // int16-quantised quaternion on the wire: ~3e-5 rad of rounding is the codec's.
    expect(entry?.headingRad).toBeCloseTo(0.5, 3);
  });
});

describe('the arbiter itself: cap, grace and the re-park (Steps 2 and 7)', () => {
  interface Harness {
    readonly broadcasts: GameEvent[];
    readonly targeted: Array<{ playerId: number; event: GameEvent }>;
    readonly arbiter: ReturnType<typeof createVehicleArbiter>;
    nowMs: number;
  }

  function harness(): Harness {
    const broadcasts: GameEvent[] = [];
    const targeted: Array<{ playerId: number; event: GameEvent }> = [];
    const state: Harness = {
      broadcasts,
      targeted,
      nowMs: 1_000_000,
      arbiter: createVehicleArbiter({
        broadcast: (event) => broadcasts.push(event),
        sendTo: (playerId, event) => targeted.push({ playerId, event }),
        snapshotOf: () => null,
        now: () => state.nowMs,
        despawnGraceMs: 60_000,
      }),
    };
    return state;
  }

  const spawnRequest = (x: number): VehicleSpawnRequest => ({
    kind: 'vehicle_spawn',
    x,
    y: 0,
    z: 0,
    headingRad: 0,
  });

  it('refuses the ninth car with a targeted deny', () => {
    const state = harness();
    state.arbiter.onJoin(); // Seeds vehicle 1.
    for (let owner = 1; owner <= 7; owner += 1) {
      expect(state.arbiter.handleEvent(owner, spawnRequest(owner))).toBe(true);
    }
    expect(state.arbiter.size()).toBe(8);

    state.arbiter.handleEvent(8, spawnRequest(99));
    expect(state.arbiter.size()).toBe(8);
    const [refusal] = state.targeted;
    expect(refusal?.playerId).toBe(8);
    expect(refusal?.event).toEqual({
      kind: 'vehicle_deny',
      vehicleId: 0,
      reason: 'Too many cars — remove one first.',
    });
  });

  it('re-parks an owned car under its existing id instead of minting a second', () => {
    const state = harness();
    state.arbiter.handleEvent(3, spawnRequest(10));
    state.arbiter.handleEvent(3, spawnRequest(20));
    expect(state.arbiter.size()).toBe(1);
    const spawns = state.broadcasts.filter(isVehicleSpawnEvent);
    expect(spawns).toHaveLength(2);
    expect(spawns[0]?.vehicleId).toBe(spawns[1]?.vehicleId);
    expect(spawns[1]?.x).toBe(20);
  });

  it('refuses to re-park a car out from under somebody else', () => {
    const state = harness();
    state.arbiter.handleEvent(3, spawnRequest(10));
    state.arbiter.handleEvent(5, enterRequest(1, 'driver'));
    state.arbiter.handleEvent(3, spawnRequest(20));
    const denied = state.targeted.filter((entry) => entry.playerId === 3);
    expect(denied).toHaveLength(1);
    expect(state.broadcasts.filter(isVehicleSpawnEvent)).toHaveLength(1);
  });

  it('despawns an unoccupied orphan after the grace and never an occupied one', () => {
    const state = harness();
    state.arbiter.handleEvent(3, spawnRequest(10)); // vehicle 1, owned by 3
    state.arbiter.handleEvent(4, spawnRequest(20)); // vehicle 2, owned by 4
    state.arbiter.handleEvent(5, enterRequest(2, 'driver')); // somebody is in car 2

    state.arbiter.onLeave(3);
    state.arbiter.onLeave(4);

    // One millisecond short of the grace survives the sweep; one past it does not.
    state.nowMs += 59_999;
    state.arbiter.sweep();
    expect(state.arbiter.size()).toBe(2);
    state.nowMs += 2;
    state.arbiter.sweep();
    expect(state.arbiter.size()).toBe(1);
    expect(state.broadcasts.at(-1)).toEqual({ kind: 'vehicle_despawn', vehicleId: 1 });

    // Car 2 was occupied when its owner left: ownership moved to the occupant, and no
    // grace ever started. It outlives its summoner for as long as it is used.
    state.nowMs += 600_000;
    state.arbiter.sweep();
    expect(state.arbiter.size()).toBe(1);
  });

  it('leaves non-vehicle kinds to the relay', () => {
    const state = harness();
    expect(state.arbiter.handleEvent(0, { kind: 'punch' })).toBe(false);
    expect(state.broadcasts).toHaveLength(0);
  });
});
