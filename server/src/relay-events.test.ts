/**
 * The event channel's authority rules, each one a test that fails when the rule is
 * commented out of `relay.ts`: the server-owned `seq`, the identity stamp, the
 * drop-not-close handling of garbage, and the event sub-limit that keeps a chatty client
 * from starving its own snapshots.
 */

import type { Server } from 'node:http';

import { connectRelay } from '@grandfun/net';
import type { RelayClient } from '@grandfun/net';
import { NET_SCHEMA_VERSION } from '@grandfun/shared';
import type { GameEventEnvelope } from '@grandfun/shared';
import { afterEach, expect, it } from 'vitest';

import { createHttpServer } from './http.js';
import type { Relay, RelayOptions } from './relay.js';
import { createRelay } from './relay.js';

const TIMEOUT_MS = 3000;

const running: Array<{ server: Server; relay: Relay }> = [];
const clients: RelayClient[] = [];
const rawSockets: WebSocket[] = [];

afterEach(async () => {
  for (const client of clients) client.close();
  clients.length = 0;
  for (const socket of rawSockets) socket.close();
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

it('(a) sequences 100 events from two senders identically on every socket', async () => {
  // The sub-limit is raised so the burst under test is the *ordering*, not the throttle.
  const { wsUrl } = await start({ eventRateLimitPerS: 1000 });
  const a = await join(wsUrl, 'Ada');
  const b = await join(wsUrl, 'Bob');

  const seenByA = collect(a);
  const seenByB = collect(b);

  for (let index = 0; index < 50; index += 1) {
    a.sendEvent({ kind: `a-${String(index)}` });
    b.sendEvent({ kind: `b-${String(index)}` });
  }

  await waitUntil(
    () => seenByA.length === 100 && seenByB.length === 100,
    'both clients to receive all 100 events',
  );

  for (const seen of [seenByA, seenByB]) {
    for (let index = 1; index < seen.length; index += 1) {
      const previous = seen[index - 1];
      const current = seen[index];
      expect(current?.seq ?? 0).toBeGreaterThan(previous?.seq ?? Number.POSITIVE_INFINITY);
    }
  }
  // Identical order on both sockets — the relay's arrival order is the one truth.
  expect(seenByA.map((envelope) => `${String(envelope.seq)}:${envelope.event.kind}`)).toEqual(
    seenByB.map((envelope) => `${String(envelope.seq)}:${envelope.event.kind}`),
  );
});

it("(b) stamps the sender's id over whatever the payload claims", async () => {
  const { wsUrl } = await start();
  const a = await join(wsUrl, 'Ada');
  const b = await join(wsUrl, 'Bob');
  expect(a.playerId).not.toBe(b.playerId);

  const seenByB = collect(b);
  // A raw socket so the message can carry fields `sendEvent` would never write: a claimed
  // `senderId` and even a claimed `seq`. Both must die at the relay.
  const raw = new WebSocket(wsUrl);
  rawSockets.push(raw);
  await new Promise<void>((done) => raw.addEventListener('open', () => done()));
  raw.send(JSON.stringify({ type: 'join', name: 'Mallory', schemaVersion: NET_SCHEMA_VERSION }));
  let malloryId: number | null = null;
  raw.addEventListener('message', (event: MessageEvent) => {
    if (typeof event.data !== 'string') return;
    const parsed: unknown = JSON.parse(event.data);
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      (parsed as Record<string, unknown>)['type'] === 'ack'
    ) {
      malloryId = Number((parsed as Record<string, unknown>)['playerId']);
    }
  });
  await waitUntil(() => malloryId !== null, "Mallory's ack");

  raw.send(
    JSON.stringify({
      type: 'event',
      senderId: b.playerId,
      seq: 9999,
      event: { kind: 'spoof' },
    }),
  );

  await waitUntil(() => seenByB.some((seen) => seen.event.kind === 'spoof'), 'the spoofed event');
  const spoof = seenByB.find((seen) => seen.event.kind === 'spoof');
  // Commenting out the stamp in relay.ts — building the envelope by spreading the inbound
  // message — makes this read Bob's id (or 9999 on seq) and go red.
  expect(spoof?.senderId).toBe(malloryId);
  expect(spoof?.senderId).not.toBe(b.playerId);
  expect(spoof?.seq).not.toBe(9999);
});

it('(c) drops a malformed event without closing the socket', async () => {
  const { wsUrl } = await start();
  const a = await join(wsUrl, 'Ada');
  const b = await join(wsUrl, 'Bob');
  const seenByB = collect(b);

  let closed = false;
  a.onError(() => {
    closed = true;
  });

  // Shaped like an event, but the guard must refuse every one of these.
  const raw = new WebSocket(wsUrl);
  rawSockets.push(raw);
  await new Promise<void>((done) => raw.addEventListener('open', () => done()));
  raw.send(JSON.stringify({ type: 'join', name: 'Garbler', schemaVersion: NET_SCHEMA_VERSION }));
  await delay(50);
  raw.send(JSON.stringify({ type: 'event' }));
  raw.send(JSON.stringify({ type: 'event', event: null }));
  raw.send(JSON.stringify({ type: 'event', event: { kind: '' } }));
  raw.send(JSON.stringify({ type: 'event', event: 'punch' }));

  // A valid event afterwards still flows — the garbage cost nothing but itself.
  a.sendEvent({ kind: 'after-garbage' });
  await waitUntil(
    () => seenByB.some((seen) => seen.event.kind === 'after-garbage'),
    'the valid event after the garbage',
  );
  expect(seenByB).toHaveLength(1);
  expect(closed).toBe(false);
  expect(raw.readyState).toBe(WebSocket.OPEN);
});

it('(d) drops the 11th event inside one second while snapshots keep flowing', async () => {
  const { wsUrl } = await start();
  const a = await join(wsUrl, 'Ada');
  const b = await join(wsUrl, 'Bob');
  const seenByB = collect(b);

  let aClosed = false;
  a.onError(() => {
    aClosed = true;
  });

  for (let index = 0; index < 11; index += 1) {
    a.sendEvent({ kind: `burst-${String(index)}` });
  }

  await waitUntil(() => seenByB.length >= 10, 'the first ten events');
  // Settle, then confirm the 11th never arrives: dropped, not queued.
  await delay(150);
  expect(seenByB).toHaveLength(10);
  expect(seenByB.some((seen) => seen.event.kind === 'burst-10')).toBe(false);
  expect(aClosed).toBe(false);

  // Snapshots still flow — the sub-limit starves events, never movement.
  a.send({
    position: { x: 5, y: 0, z: 0 },
    rotation: { x: 0, y: 0, z: 0, w: 1 },
    velocity: { x: 0, y: 0, z: 0 },
    state: 'walking',
    vehicleId: null,
  });
  await waitUntil(
    () => b.sample(performance.now()).some((remote) => remote.playerId === a.playerId),
    "A's snapshot to reach B after the event burst",
  );
});
