/**
 * The ws-level heartbeat: dead peers are reaped, healthy peers are left alone.
 *
 * The zombie is a raw TCP socket that completes the WebSocket upgrade by hand, joins, and
 * then goes silent — it never answers a protocol ping, exactly like a peer whose network
 * vanished without a close frame. A real `WebSocket` cannot play this part: every
 * conforming client library answers pings in the network stack, which is the very
 * behaviour the healthy-peer case relies on.
 *
 * The interval is injected at 50 ms — a 40-second real-time test is not a test anyone runs.
 */

import { createHash, randomBytes } from 'node:crypto';
import type { Server } from 'node:http';
import { createConnection, type Socket } from 'node:net';

import { NET_SCHEMA_VERSION } from '@grandfun/shared';
import { afterEach, expect, it } from 'vitest';

import { createHttpServer } from './http.js';
import type { Relay } from './relay.js';
import { createRelay } from './relay.js';

const TIMEOUT_MS = 3000;
const HEARTBEAT_MS = 50;

const running: Array<{ server: Server; relay: Relay }> = [];
const sockets: Array<{ close(): void }> = [];

afterEach(async () => {
  for (const socket of sockets) socket.close();
  sockets.length = 0;
  for (const { server, relay } of running) {
    await relay.close();
    server.closeAllConnections();
    await new Promise<void>((done) => server.close(() => done()));
  }
  running.length = 0;
});

async function start(): Promise<{ wsUrl: string; port: number; relay: Relay }> {
  const server = createHttpServer({ clientDir: null, bakeDir: null });
  const relay = createRelay(server, null, { heartbeatIntervalMs: HEARTBEAT_MS });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', () => done()));
  running.push({ server, relay });
  const address = server.address();
  const port = typeof address === 'object' && address !== null ? address.port : 0;
  return { wsUrl: `ws://127.0.0.1:${port}/ws`, port, relay };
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

/** One masked client→server text frame, as RFC 6455 requires from a client. */
function maskedTextFrame(payload: string): Buffer {
  const data = Buffer.from(payload, 'utf8');
  if (data.length >= 126) throw new Error('Test frames are short by construction.');
  const mask = randomBytes(4);
  const masked = Buffer.from(data);
  for (let index = 0; index < masked.length; index += 1) {
    const key = mask[index % 4] ?? 0;
    masked[index] = (masked[index] ?? 0) ^ key;
  }
  // FIN + opcode 0x1 (text), then MASK bit + length.
  return Buffer.concat([Buffer.from([0x81, 0x80 | data.length]), mask, masked]);
}

/**
 * Completes the `/ws` upgrade by hand and joins, then answers nothing ever again — no
 * pongs, no close frame. From the relay's side this is indistinguishable from a peer
 * whose network died.
 */
async function connectZombie(port: number, name: string): Promise<Socket> {
  const socket = createConnection({ host: '127.0.0.1', port });
  sockets.push({ close: () => socket.destroy() });
  await new Promise<void>((done, fail) => {
    socket.once('connect', done);
    socket.once('error', fail);
  });

  const key = randomBytes(16).toString('base64');
  const accept = createHash('sha1')
    .update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`)
    .digest('base64');
  socket.write(
    [
      'GET /ws HTTP/1.1',
      `Host: 127.0.0.1:${String(port)}`,
      'Upgrade: websocket',
      'Connection: Upgrade',
      `Sec-WebSocket-Key: ${key}`,
      'Sec-WebSocket-Version: 13',
      '',
      '',
    ].join('\r\n'),
  );

  await new Promise<void>((done, fail) => {
    socket.once('data', (chunk: Buffer) => {
      const head = chunk.toString('utf8');
      if (head.includes('101') && head.includes(accept)) done();
      else fail(new Error(`Upgrade refused: ${head.split('\r\n')[0] ?? ''}`));
    });
    socket.once('error', fail);
  });

  socket.write(
    maskedTextFrame(JSON.stringify({ type: 'join', name, schemaVersion: NET_SCHEMA_VERSION })),
  );
  return socket;
}

it('(a) reaps a peer that never pongs within two intervals, and broadcasts its leave', async () => {
  const { wsUrl, port, relay } = await start();

  // A healthy witness first, so the zombie's leave has somewhere to be observed.
  const witness = new WebSocket(wsUrl);
  sockets.push({ close: () => witness.close() });
  const leaves: number[] = [];
  witness.addEventListener('message', (event: MessageEvent) => {
    if (typeof event.data !== 'string') return;
    const parsed: unknown = JSON.parse(event.data);
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      (parsed as Record<string, unknown>)['type'] === 'leave'
    ) {
      leaves.push(Number((parsed as Record<string, unknown>)['playerId']));
    }
  });
  await new Promise<void>((done) => witness.addEventListener('open', () => done()));
  witness.send(
    JSON.stringify({ type: 'join', name: 'Witness', schemaVersion: NET_SCHEMA_VERSION }),
  );

  await connectZombie(port, 'Ghost');
  await waitUntil(() => relay.size() === 2, 'both peers to be seated');

  const reapDeadlineMs = performance.now() + HEARTBEAT_MS * 2 + 200;
  await waitUntil(() => relay.size() === 1, 'the zombie to be reaped');
  expect(performance.now()).toBeLessThanOrEqual(reapDeadlineMs);
  await waitUntil(() => leaves.length === 1, "the zombie's leave to be broadcast");
});

it('(b) leaves a healthy peer alone across ten intervals', async () => {
  const { wsUrl, relay } = await start();

  // Node's global WebSocket answers protocol pings in the network stack, exactly as a
  // browser does — even one whose frame loop has stopped.
  const healthy = new WebSocket(wsUrl);
  sockets.push({ close: () => healthy.close() });
  let sawLeave = false;
  let closed = false;
  healthy.addEventListener('close', () => {
    closed = true;
  });
  healthy.addEventListener('message', (event: MessageEvent) => {
    if (typeof event.data === 'string' && event.data.includes('"leave"')) sawLeave = true;
  });
  await new Promise<void>((done) => healthy.addEventListener('open', () => done()));
  healthy.send(JSON.stringify({ type: 'join', name: 'Alive', schemaVersion: NET_SCHEMA_VERSION }));
  await waitUntil(() => relay.size() === 1, 'the peer to be seated');

  await delay(HEARTBEAT_MS * 10 + 100);
  expect(relay.size()).toBe(1);
  expect(closed).toBe(false);
  expect(sawLeave).toBe(false);
});
