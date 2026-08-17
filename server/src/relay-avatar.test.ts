/**
 * Attacks and contracts on the avatar, expression and voice-signalling additions.
 *
 * Same discipline as `relay.test.ts`: a real relay on an ephemeral port, the global
 * `WebSocket`, and every rule tested is one that fails when the guard is removed —
 * comment out the expression stamp and the impersonation case goes red.
 */

import type { Server } from 'node:http';

import { decodeExpressionFrame, encodeExpressionFrame } from '@grandfun/net';
import {
  NET_EXPRESSION_BYTE_LENGTH,
  NET_SCHEMA_VERSION,
  NEUTRAL_EXPRESSION,
} from '@grandfun/shared';
import { afterEach, expect, it } from 'vitest';

import { createHttpServer } from './http.js';
import type { Relay } from './relay.js';
import { RELAY_CLOSE_BAD_APPEARANCE, RELAY_CLOSE_FORGED_SIGNAL, createRelay } from './relay.js';

const TIMEOUT_MS = 3000;

interface Instance {
  readonly wsUrl: string;
}

interface Client {
  readonly socket: WebSocket;
  readonly closed: Promise<{ code: number }>;
}

const running: Array<{ server: Server; relay: Relay }> = [];
const clients: Client[] = [];

afterEach(async () => {
  for (const client of clients) client.socket.close();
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
  return { wsUrl: `ws://127.0.0.1:${String(port)}/ws` };
}

function withTimeout<T>(promise: Promise<T>, what: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<never>((_, fail) =>
      setTimeout(() => fail(new Error(`Timed out waiting for ${what}.`)), TIMEOUT_MS).unref(),
    ),
  ]);
}

function connect(instance: Instance): Promise<Client> {
  const socket = new WebSocket(instance.wsUrl);
  socket.binaryType = 'arraybuffer';
  const closed = new Promise<{ code: number }>((done) => {
    socket.addEventListener('close', (event) => done({ code: event.code }), { once: true });
  });
  const client: Client = { socket, closed };
  clients.push(client);
  return withTimeout(
    new Promise<Client>((done, fail) => {
      socket.addEventListener('open', () => done(client), { once: true });
      socket.addEventListener('error', () => fail(new Error('Socket errored before opening.')), {
        once: true,
      });
    }),
    'the socket to open',
  );
}

function nextMessage<T>(
  client: Client,
  select: (data: unknown) => T | null,
  what: string,
): Promise<T> {
  return withTimeout(
    new Promise<T>((done) => {
      const onMessage = (event: MessageEvent): void => {
        const picked = select(event.data);
        if (picked === null) return;
        client.socket.removeEventListener('message', onMessage);
        done(picked);
      };
      client.socket.addEventListener('message', onMessage);
    }),
    what,
  );
}

function asJson(data: unknown): Record<string, unknown> | null {
  if (typeof data !== 'string') return null;
  const parsed: unknown = JSON.parse(data);
  return typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, unknown>) : null;
}

function nextControl(client: Client, type: string): Promise<Record<string, unknown>> {
  return nextMessage(
    client,
    (data) => {
      const message = asJson(data);
      return message !== null && message['type'] === type ? message : null;
    },
    `a "${type}" message`,
  );
}

const APPEARANCE = { avatarId: 'female', tints: ['#ff0044', null, null, null, '#112233'] };

async function joinRelay(
  instance: Instance,
  name: string,
  appearance?: unknown,
): Promise<{ client: Client; playerId: number }> {
  const client = await connect(instance);
  const ack = nextControl(client, 'ack');
  client.socket.send(
    JSON.stringify({ type: 'join', name, schemaVersion: NET_SCHEMA_VERSION, appearance }),
  );
  const playerId = (await ack)['playerId'];
  expect(typeof playerId).toBe('number');
  return { client, playerId: Number(playerId) };
}

it('carries a validated appearance from join to everyone else’s roster', async () => {
  const instance = await start();
  const a = await joinRelay(instance, 'Ada', APPEARANCE);

  const b = await connect(instance);
  const roster = nextMessage(
    b,
    (data) => {
      const message = asJson(data);
      if (message === null || message['type'] !== 'roster') return null;
      const players = message['players'];
      return Array.isArray(players) && players.length === 2 ? players : null;
    },
    'a two-player roster',
  );
  b.socket.send(JSON.stringify({ type: 'join', name: 'Grace', schemaVersion: NET_SCHEMA_VERSION }));

  const players = (await roster) as Array<Record<string, unknown>>;
  const ada = players.find((entry) => entry['playerId'] === a.playerId);
  expect(ada?.['appearance']).toEqual(APPEARANCE);
  const grace = players.find((entry) => entry['playerId'] !== a.playerId);
  expect(grace?.['appearance']).toBeUndefined();
});

it('closes a join carrying a malformed appearance rather than dressing it in the default', async () => {
  const instance = await start();
  const client = await connect(instance);
  client.socket.send(
    JSON.stringify({
      type: 'join',
      name: 'Mallory',
      schemaVersion: NET_SCHEMA_VERSION,
      appearance: { avatarId: '../../etc/passwd', tints: [] },
    }),
  );
  const { code } = await withTimeout(client.closed, 'the bad-appearance close');
  expect(code).toBe(RELAY_CLOSE_BAD_APPEARANCE);
});

it('stamps the sender’s id onto a forwarded expression frame, whatever id it claims', async () => {
  const instance = await start();
  const a = await joinRelay(instance, 'Ada');
  const b = await joinRelay(instance, 'Grace');

  const received = nextMessage(
    b.client,
    (data) => (data instanceof ArrayBuffer ? decodeExpressionFrame(data) : null),
    'an expression frame',
  );
  // A claims to be B. The relay must not care.
  a.client.socket.send(encodeExpressionFrame(b.playerId, { ...NEUTRAL_EXPRESSION, happy: 1 }));

  const frame = await received;
  expect(frame.playerId).toBe(a.playerId);
  expect(frame.values.happy).toBeCloseTo(1, 2);
  expect(NET_EXPRESSION_BYTE_LENGTH).toBe(11);
});

it('forwards a voice offer to the addressed player and only that player', async () => {
  const instance = await start();
  const a = await joinRelay(instance, 'Ada');
  const b = await joinRelay(instance, 'Grace');
  const c = await joinRelay(instance, 'Trent');

  let leakedToC = false;
  c.client.socket.addEventListener('message', (event: MessageEvent<unknown>) => {
    const message = asJson(event.data);
    if (message !== null && message['type'] === 'voice-offer') leakedToC = true;
  });

  const delivered = nextControl(b.client, 'voice-offer');
  a.client.socket.send(
    JSON.stringify({ type: 'voice-offer', from: a.playerId, to: b.playerId, payload: '{"sdp":1}' }),
  );

  const message = await delivered;
  expect(message['from']).toBe(a.playerId);
  expect(message['payload']).toBe('{"sdp":1}');
  // Give a mis-broadcast a tick to arrive before asserting it did not.
  await new Promise((done) => setTimeout(done, 100));
  expect(leakedToC).toBe(false);
});

it('closes a client that forges the from field of a voice signal', async () => {
  const instance = await start();
  const a = await joinRelay(instance, 'Ada');
  const b = await joinRelay(instance, 'Grace');

  a.client.socket.send(
    JSON.stringify({ type: 'voice-offer', from: b.playerId, to: b.playerId, payload: 'x' }),
  );
  const { code } = await withTimeout(a.client.closed, 'the forged-signal close');
  expect(code).toBe(RELAY_CLOSE_FORGED_SIGNAL);
});

it('drops a voice signal addressed to a player who is not there, without closing the sender', async () => {
  const instance = await start();
  const a = await joinRelay(instance, 'Ada');

  a.client.socket.send(
    JSON.stringify({ type: 'voice-ice', from: a.playerId, to: 999, payload: 'candidate' }),
  );
  await new Promise((done) => setTimeout(done, 150));
  expect(a.client.socket.readyState).toBe(WebSocket.OPEN);
});
