/**
 * Two real clients against a real relay, with no browser in the loop.
 *
 * This is Step 7's done-when, and it lives in `server/` rather than in `packages/net`
 * deliberately: `server/` already depends on `@grandfun/net`, while `packages/net` depends on
 * nothing but `@grandfun/shared` and is not allowed to reach sideways into a Node package to
 * boot a server. The goal document offers exactly this inversion, and it is the direction the
 * dependency graph already runs.
 *
 * Node has had a global `WebSocket` since 22, so `connectRelay` runs here unmodified — the
 * same code path a tab takes.
 */

import type { Server } from 'node:http';

import { connectRelay } from '@grandfun/net';
import type { RelayClient } from '@grandfun/net';
import { afterEach, expect, it } from 'vitest';

import { createHttpServer } from './http.js';
import type { Relay } from './relay.js';
import { createRelay } from './relay.js';

/** Long enough for a loopback round trip and two 15 Hz ticks, short enough to fail fast. */
const TIMEOUT_MS = 3000;

/**
 * A stroll, not a sprint — and the speed is load-bearing, so here is the arithmetic.
 *
 * The relay stamps a frame with the time of the *tick*, not the time a snapshot arrived, so a
 * position can be anything from 0 to one tick (67 ms) old by the time it carries a timestamp.
 * Add the buffer's fixed 100 ms of interpolation delay and the observed lag is 100-167 ms —
 * which is what the goal document's "150 ms earlier" is the middle of. At 0.75 m/s the whole
 * of that band is inside the 5 cm the same sentence allows.
 */
const WALK_SPEED_MPS = 0.75;

interface Instance {
  readonly wsUrl: string;
}

const running: Array<{ server: Server; relay: Relay }> = [];
const clients: RelayClient[] = [];
const stopWalking: Array<() => void> = [];

afterEach(async () => {
  for (const stop of stopWalking) stop();
  stopWalking.length = 0;
  for (const client of clients) client.close();
  clients.length = 0;
  for (const { server, relay } of running) {
    await relay.close();
    server.closeAllConnections();
    await new Promise<void>((done) => server.close(() => done()));
  }
  running.length = 0;
});

async function start(): Promise<Instance> {
  const server = createHttpServer({ clientDir: null, bakeDir: null });
  const relay = createRelay(server);
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', () => done()));
  running.push({ server, relay });

  const address = server.address();
  const port = typeof address === 'object' && address !== null ? address.port : 0;
  return { wsUrl: `ws://127.0.0.1:${port}/ws` };
}

async function join(instance: Instance, name: string): Promise<RelayClient> {
  const client = await connectRelay({ url: instance.wsUrl, name });
  clients.push(client);
  return client;
}

function withTimeout<T>(promise: Promise<T>, what: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<never>((_, fail) =>
      setTimeout(() => fail(new Error(`Timed out waiting for ${what}.`)), TIMEOUT_MS).unref(),
    ),
  ]);
}

function delay(ms: number): Promise<void> {
  return new Promise<void>((done) => setTimeout(done, ms).unref());
}

/** Poll a condition the protocol has no event for. 10 ms is well under one 15 Hz tick. */
async function waitUntil(condition: () => boolean, what: string): Promise<void> {
  const deadline = performance.now() + TIMEOUT_MS;
  while (!condition()) {
    if (performance.now() > deadline) throw new Error(`Timed out waiting for ${what}.`);
    await delay(10);
  }
}

/**
 * Walk east from the origin, driving `maybeSend` from a 60 Hz-ish loop exactly as the engine's
 * frame loop will. The rate limiting is the client's, which is the point of not calling `send`.
 */
function driveWalker(client: RelayClient, startedAtMs: number): () => void {
  const timer = setInterval(() => {
    const nowMs = performance.now();
    client.maybeSend(
      {
        position: { x: (WALK_SPEED_MPS * (nowMs - startedAtMs)) / 1000, y: 0, z: 0 },
        rotation: { x: 0, y: 0, z: 0, w: 1 },
        velocity: { x: WALK_SPEED_MPS, y: 0, z: 0 },
        state: 'walking',
        vehicleId: null,
      },
      nowMs,
    );
  }, 16);
  timer.unref();
  return () => clearInterval(timer);
}

function positionOf(client: RelayClient, playerId: number, nowMs: number): number | null {
  const remote = client.sample(nowMs).find((candidate) => candidate.playerId === playerId);
  return remote === undefined ? null : remote.position.x;
}

it('samples a remote walker within 5 cm of where it was 150 ms ago', async () => {
  const instance = await start();
  const a = await join(instance, 'Ada');
  const b = await join(instance, 'Bob');
  expect(a.playerId).not.toBe(b.playerId);

  const startedAtMs = performance.now();
  stopWalking.push(driveWalker(a, startedAtMs));
  // Long enough that the buffer holds a full second of history and is interpolating between
  // real samples rather than holding the first pose it ever saw.
  await delay(700);

  const firstAtMs = performance.now();
  const first = positionOf(b, a.playerId, firstAtMs);
  expect(first).not.toBeNull();
  const expectedFirst = (WALK_SPEED_MPS * (firstAtMs - 150 - startedAtMs)) / 1000;
  expect(Math.abs((first ?? 0) - expectedFirst)).toBeLessThanOrEqual(0.05);

  // A frozen or stale value could pass one position check by luck; it cannot advance.
  await delay(200);
  const secondAtMs = performance.now();
  const second = positionOf(b, a.playerId, secondAtMs);
  expect(second).not.toBeNull();
  const expectedSecond = (WALK_SPEED_MPS * (secondAtMs - 150 - startedAtMs)) / 1000;
  expect(Math.abs((second ?? 0) - expectedSecond)).toBeLessThanOrEqual(0.05);
  expect(second ?? 0).toBeGreaterThan(first ?? 0);

  // We render ourselves from local input, so our own echo must never come back as a remote.
  expect(a.sample(performance.now()).some((remote) => remote.playerId === a.playerId)).toBe(false);
});

it('hands decoded snapshots to onSnapshot with velocity and state intact, never the echo', async () => {
  const instance = await start();
  const a = await join(instance, 'Ada');
  const b = await join(instance, 'Bob');

  const seenByB: Array<{ playerId: number; vx: number; vy: number; state: string }> = [];
  b.onSnapshot((snapshot) => {
    seenByB.push({
      playerId: snapshot.playerId,
      vx: snapshot.velocity.x,
      vy: snapshot.velocity.y,
      state: snapshot.state,
    });
  });

  // A drives east at 2 m/s; B walks — so the relay is fanning both back to both, and B's
  // own echo has every chance to leak through if the local-id filter is missing.
  const driving = setInterval(() => {
    const nowMs = performance.now();
    a.maybeSend(
      {
        position: { x: 10, y: 0, z: 0 },
        rotation: { x: 0, y: 0, z: 0, w: 1 },
        velocity: { x: 2, y: 0, z: 0 },
        state: 'driving',
        vehicleId: null,
      },
      nowMs,
    );
    b.maybeSend(
      {
        position: { x: -10, y: 0, z: 0 },
        rotation: { x: 0, y: 0, z: 0, w: 1 },
        velocity: { x: 0, y: 0, z: 0 },
        state: 'walking',
        vehicleId: null,
      },
      nowMs,
    );
  }, 16);
  driving.unref();
  stopWalking.push(() => clearInterval(driving));

  await waitUntil(
    () => seenByB.filter((seen) => seen.playerId === a.playerId).length >= 2,
    "B's onSnapshot listener to see A's snapshots",
  );

  const fromA = seenByB.filter((seen) => seen.playerId === a.playerId);
  for (const seen of fromA) {
    // The two fields the old sample()-based path lost. 0.5 mm/s covers the int16
    // millimetre quantisation on the wire with nothing to spare for a real defect.
    expect(Math.abs(seen.vx - 2)).toBeLessThanOrEqual(0.0005);
    expect(seen.state).toBe('driving');
  }
  // The local echo never fires the listener — B is rendered from local input, always.
  expect(seenByB.some((seen) => seen.playerId === b.playerId)).toBe(false);
});

it("puts the other player's sanitised name on the roster", async () => {
  const instance = await start();
  const a = await join(instance, '  Ada   Lovelace  ');
  const b = await join(instance, 'Bob');

  // The relay collapses the whitespace, and the ack echoes what everyone else will see.
  expect(a.name).toBe('Ada Lovelace');
  await waitUntil(() => b.roster.length === 2, 'both players to appear on the roster');
  expect(b.roster.find((entry) => entry.playerId === a.playerId)?.name).toBe('Ada Lovelace');
  expect(b.roster.find((entry) => entry.playerId === b.playerId)?.name).toBe('Bob');
});

it('reports a leave within 100 ms of the other socket closing', async () => {
  const instance = await start();
  const a = await join(instance, 'Ada');
  const b = await join(instance, 'Bob');
  await waitUntil(() => b.roster.length === 2, 'both players to appear on the roster');

  let closedAtMs = 0;
  const left = new Promise<{ playerId: number; afterMs: number }>((done) => {
    b.onLeave((playerId) => done({ playerId, afterMs: performance.now() - closedAtMs }));
  });

  closedAtMs = performance.now();
  a.close();

  const departure = await withTimeout(left, 'a leave for Ada');
  expect(departure.playerId).toBe(a.playerId);
  expect(departure.afterMs).toBeLessThan(100);

  // Ids are reused, so the buffer must forget the pose as well as the roster line.
  await waitUntil(() => b.roster.length === 1, 'Ada to drop off the roster');
  expect(positionOf(b, a.playerId, performance.now())).toBeNull();
});
