/**
 * The shell's reconnect loop against a relay that dies and comes back.
 *
 * The loop lives in `src/relay-connection.ts` — above `packages/net`, below the DOM — and
 * this test drives that exact module headlessly, the same inversion `relay-client.test.ts`
 * already uses: the relay boot lives here, so the test does too.
 */

import type { Server } from 'node:http';

import type { RelayClient } from '@grandfun/net';
import { afterEach, expect, it } from 'vitest';

import {
  closeNotice,
  instanceFullNotice,
  isRetryableClose,
  openRelayConnection,
} from '../../src/relay-connection.js';
import type { RelayConnection } from '../../src/relay-connection.js';
import { createHttpServer } from './http.js';
import type { Relay } from './relay.js';
import { createRelay } from './relay.js';

/** The rejoin must land "within 10 s" per the goal; the backoff starts at 1 s. */
const REJOIN_TIMEOUT_MS = 10_000;

const running: Array<{ server: Server; relay: Relay }> = [];
const connections: RelayConnection[] = [];

afterEach(async () => {
  for (const connection of connections) connection.dispose();
  connections.length = 0;
  await stopAll();
});

async function stopAll(): Promise<void> {
  for (const { server, relay } of running) {
    await relay.close();
    server.closeAllConnections();
    await new Promise<void>((done) => server.close(() => done()));
  }
  running.length = 0;
}

async function startOn(port: number): Promise<number> {
  const server = createHttpServer({ clientDir: null, bakeDir: null });
  const relay = createRelay(server);
  await new Promise<void>((done) => server.listen(port, '127.0.0.1', () => done()));
  running.push({ server, relay });
  const address = server.address();
  return typeof address === 'object' && address !== null ? address.port : 0;
}

function delay(ms: number): Promise<void> {
  return new Promise<void>((done) => setTimeout(done, ms).unref());
}

async function waitUntil(condition: () => boolean, what: string, timeoutMs = 3000): Promise<void> {
  const deadline = performance.now() + timeoutMs;
  while (!condition()) {
    if (performance.now() > deadline) throw new Error(`Timed out waiting for ${what}.`);
    await delay(10);
  }
}

it('reconnects with backoff and rejoins under the same name after a relay restart', async () => {
  const port = await startOn(0);
  const url = `ws://127.0.0.1:${String(port)}/ws`;

  const seenClients: RelayClient[] = [];
  const downNotices: string[] = [];
  connections.push(
    openRelayConnection({
      url,
      name: 'Ada',
      onClient: (client) => seenClients.push(client),
      onDown: (text) => downNotices.push(text),
    }),
  );
  await waitUntil(() => seenClients.length === 1, 'the first connect');
  expect(seenClients[0]?.name).toBe('Ada');

  // Kill the relay out from under the connection, then bring it back on the same port.
  await stopAll();
  await waitUntil(() => downNotices.length > 0, 'the drop to be noticed');
  await startOn(port);

  await waitUntil(() => seenClients.length === 2, 'the rejoin', REJOIN_TIMEOUT_MS);
  const rejoined = seenClients[1];
  expect(rejoined?.name).toBe('Ada');
  // The banner counted down rather than sitting on a static sentence.
  expect(downNotices.some((text) => /Reconnecting in \d+ s/.test(text))).toBe(true);

  // Exactly one member per player on the restarted relay: no duplicated Ada.
  const relay = running[0]?.relay;
  await waitUntil(() => (relay?.size() ?? 0) === 1, 'exactly one live member');
  await delay(200);
  expect(relay?.size()).toBe(1);
  expect(rejoined?.roster.filter((entry) => entry.name === 'Ada')).toHaveLength(1);
});

it('never retries the unretryable and always retries the transport deaths', () => {
  // The never-retry list is how "a closed socket is an error, not a retry" survives
  // reconnection: schema (4001) and name (4002) need the player, not another attempt.
  expect(isRetryableClose(4001)).toBe(false);
  expect(isRetryableClose(4002)).toBe(false);
  for (const code of [1001, 1006, 1011, 4003]) {
    expect(isRetryableClose(code)).toBe(true);
  }
});

it('prefers the relay prose and falls back to honest per-code sentences', () => {
  expect(closeNotice('Your client is out of date. Reload.', 4001)).toBe(
    'Your client is out of date. Reload.',
  );
  expect(closeNotice('', 4001)).toContain('reload');
  expect(closeNotice('', 1006)).toBe('Connection lost.');
});

it('never retries the AFK close, and puts the seat count on the full-instance door', () => {
  // Auto-reconnecting an AFK player would defeat the timeout's whole point: the seat was
  // reclaimed *because* nobody was there to click anything.
  expect(isRetryableClose(4008)).toBe(false);
  expect(closeNotice('', 4008)).toContain('inactivity');
  expect(closeNotice('', 4003)).toBe(instanceFullNotice());
  expect(instanceFullNotice()).toContain('30/30');
});

it('collapses a pending retry into an attempt now when asked', async () => {
  const port = await startOn(0);
  const url = `ws://127.0.0.1:${String(port)}/ws`;

  const seenClients: RelayClient[] = [];
  const downNotices: string[] = [];
  const connection = openRelayConnection({
    url,
    name: 'Ada',
    onClient: (client) => seenClients.push(client),
    onDown: (text) => downNotices.push(text),
  });
  connections.push(connection);
  await waitUntil(() => seenClients.length === 1, 'the first connect');

  // Kill the relay, let the loop notice and start a countdown, then bring the relay
  // back and jump the queue: the rejoin must not wait out the scheduled delay.
  await stopAll();
  await waitUntil(() => downNotices.length > 0, 'the drop to be noticed');
  await startOn(port);
  connection.retryNow();
  // Generous only against a slow relay boot; the retry itself is immediate.
  await waitUntil(() => seenClients.length === 2, 'the manual rejoin', 8000);
  expect(seenClients[1]?.name).toBe('Ada');
});
