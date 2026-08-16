/**
 * Attacks on the relay's trust boundary.
 *
 * Every case here is a rule from `goals/multiplayer/README.md` that fails when the rule is
 * removed — case (a) especially: comment out the `playerId` stamp in `relay.ts` and it goes
 * red. These drive a real server on an ephemeral port with the global `WebSocket` Node has
 * had since 22, so there is no browser, no mock and no extra dependency in the loop.
 */

import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import type { Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { decodeInstanceFrame, encodeSnapshot } from '@grandfun/net';
import type { InstanceSnapshot } from '@grandfun/shared';
import { NET_INSTANCE_CAP, NET_SCHEMA_VERSION, NET_SNAPSHOT_BYTE_LENGTH } from '@grandfun/shared';
import { afterEach, expect, it } from 'vitest';

import type { HttpServerOptions } from './http.js';
import { createHttpServer } from './http.js';
import type { Relay, RelayOptions } from './relay.js';
import {
  RELAY_CLOSE_AFK,
  RELAY_CLOSE_BAD_NAME,
  RELAY_CLOSE_INSTANCE_FULL,
  RELAY_CLOSE_RATE_LIMIT,
  RELAY_CLOSE_SCHEMA_MISMATCH,
  createRelay,
} from './relay.js';

/** Long enough for a loopback round trip and two 15 Hz ticks, short enough to fail fast. */
const TIMEOUT_MS = 3000;

interface Instance {
  readonly wsUrl: string;
  readonly httpUrl: string;
}

interface Client {
  readonly socket: WebSocket;
  /**
   * Registered when the socket is constructed, not when a test gets around to awaiting it —
   * a rejected connection closes within a millisecond of opening, and a listener attached
   * afterwards misses it.
   */
  readonly closed: Promise<{ code: number }>;
}

const running: Array<{ server: Server; relay: Relay }> = [];
const clients: Client[] = [];
const tempDirs: string[] = [];

afterEach(async () => {
  for (const client of clients) client.socket.close();
  clients.length = 0;
  for (const { server, relay } of running) {
    await relay.close();
    server.closeAllConnections();
    await new Promise<void>((done) => server.close(() => done()));
  }
  running.length = 0;
  for (const dir of tempDirs) await rm(dir, { recursive: true, force: true });
  tempDirs.length = 0;
});

async function start(
  options: HttpServerOptions = { clientDir: null, bakeDir: null },
  relayOptions: RelayOptions = {},
): Promise<Instance> {
  const server = createHttpServer(options);
  const relay = createRelay(server, null, relayOptions);
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', () => done()));
  running.push({ server, relay });

  const address = server.address();
  const port = typeof address === 'object' && address !== null ? address.port : 0;
  return { wsUrl: `ws://127.0.0.1:${port}/ws`, httpUrl: `http://127.0.0.1:${port}` };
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

/** Resolves with the first message `select` accepts, ignoring every message before it. */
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

function nextFrame(
  client: Client,
  accept: (frame: InstanceSnapshot) => boolean,
): Promise<InstanceSnapshot> {
  return nextMessage(
    client,
    (data) => {
      if (!(data instanceof ArrayBuffer)) return null;
      const frame = decodeInstanceFrame(data);
      return frame !== null && accept(frame) ? frame : null;
    },
    'an instance frame',
  );
}

async function joinRelay(
  instance: Instance,
  name: string,
): Promise<{ client: Client; playerId: number }> {
  const client = await connect(instance);
  const ack = nextControl(client, 'ack');
  client.socket.send(JSON.stringify({ type: 'join', name, schemaVersion: NET_SCHEMA_VERSION }));
  const playerId = (await ack)['playerId'];
  expect(typeof playerId).toBe('number');
  return { client, playerId: Number(playerId) };
}

/** One 30-byte client snapshot, with whatever `playerId` the caller wants to claim. */
function clientSnapshot(playerId: number, positionX: number): ArrayBuffer {
  const buffer = new ArrayBuffer(NET_SNAPSHOT_BYTE_LENGTH);
  encodeSnapshot(new DataView(buffer), 0, {
    schemaVersion: NET_SCHEMA_VERSION,
    playerId,
    position: { x: positionX, y: 0, z: 0 },
    rotation: { x: 0, y: 0, z: 0, w: 1 },
    velocity: { x: 0, y: 0, z: 0 },
    state: 'walking',
    drunk: false,
    airborne: false,
    vehicleId: null,
    serverTimeMs: Date.now(),
  });
  return buffer;
}

it('(a) attributes a snapshot to the socket it arrived on, not to the id it claims', async () => {
  const instance = await start();
  const a = await joinRelay(instance, 'Ada');
  const b = await joinRelay(instance, 'Bob');
  expect(a.playerId).not.toBe(b.playerId);

  // A claims to be B and puts "B" 123.456 m east. The stamp must overrule the claim.
  const frame = nextFrame(b.client, (candidate) => candidate.players.length > 0);
  a.client.socket.send(clientSnapshot(b.playerId, 123.456));

  const players = (await frame).players;
  expect(players).toHaveLength(1);
  expect(players[0]?.playerId).toBe(a.playerId);
  expect(players[0]?.position.x).toBeCloseTo(123.456, 3);
});

it('(b) closes a socket that sends 64 KB rather than buffering it', async () => {
  const instance = await start();
  const { client } = await joinRelay(instance, 'Mallory');

  client.socket.send(new Uint8Array(64 * 1024));

  const { code } = await withTimeout(client.closed, 'the oversized socket to close');
  // 1009 is "message too big"; an abrupt teardown surfaces as 1006 on some Node builds.
  expect([1006, 1009]).toContain(code);
});

it('(c) rate-limits a flooding socket without disturbing the others', async () => {
  const instance = await start();
  const flooder = await joinRelay(instance, 'Flood');
  const bystander = await joinRelay(instance, 'Quiet');

  for (let index = 0; index < 500; index += 1) {
    flooder.client.socket.send(clientSnapshot(flooder.playerId, index));
  }

  const { code } = await withTimeout(flooder.client.closed, 'the flooding socket to close');
  expect(code).toBe(RELAY_CLOSE_RATE_LIMIT);
  // The bystander is still being served after the flood, which is the half that matters.
  await nextFrame(bystander.client, () => true);
  expect(bystander.client.socket.readyState).toBe(WebSocket.OPEN);
});

it('(d) refuses the 31st connection and leaves the first 30 alone', async () => {
  const instance = await start();
  const seated: Client[] = [];
  for (let index = 0; index < NET_INSTANCE_CAP; index += 1) {
    seated.push(await connect(instance));
  }

  const overflow = await connect(instance);
  const { code } = await withTimeout(overflow.closed, 'the 31st connection to be refused');
  expect(code).toBe(RELAY_CLOSE_INSTANCE_FULL);

  // Still receiving frames, which proves "unaffected" rather than merely "not yet closed".
  await nextFrame(seated[0] as Client, () => true);
  await nextFrame(seated[NET_INSTANCE_CAP - 1] as Client, () => true);
  for (const client of seated) expect(client.socket.readyState).toBe(WebSocket.OPEN);
});

it('(e) closes a join from a client on the wrong schema version', async () => {
  const instance = await start();
  const client = await connect(instance);

  // Version 1 is the previously deployed schema — a real stale tab, post the Part 02
  // state-bitfield bump — so the "reload" rejection is tested against the version that
  // actually exists in the wild, not just an arbitrary wrong number.
  client.socket.send(JSON.stringify({ type: 'join', name: 'Stale', schemaVersion: 1 }));

  const reason = await nextControl(client, 'error');
  expect(String(reason['reason'])).toContain('out of date');
  const { code } = await withTimeout(client.closed, 'the stale client to be closed');
  expect(code).toBe(RELAY_CLOSE_SCHEMA_MISMATCH);
});

it('(f) carries a markup-shaped name through as literal text', async () => {
  const instance = await start();
  const hostile = '<img src=x onerror=alert(1)>';
  const client = await connect(instance);

  const ack = nextControl(client, 'ack');
  const roster = nextControl(client, 'roster');
  client.socket.send(
    JSON.stringify({ type: 'join', name: hostile, schemaVersion: NET_SCHEMA_VERSION }),
  );

  // Sanitising is not escaping: the server bounds the text, the DOM escapes it.
  expect((await ack)['name']).toBe(hostile);
  expect(JSON.stringify((await roster)['players'])).toContain(hostile);
});

it('rejects a name that is empty once the invisible characters are stripped', async () => {
  const instance = await start();
  const client = await connect(instance);

  client.socket.send(
    JSON.stringify({ type: 'join', name: '‮', schemaVersion: NET_SCHEMA_VERSION }),
  );

  const { code } = await withTimeout(client.closed, 'the unnamed client to be closed');
  expect(code).toBe(RELAY_CLOSE_BAD_NAME);
});

it('answers a clock ping with a pong carrying the same sentAtMs', async () => {
  const instance = await start();
  const { client } = await joinRelay(instance, 'Ada');

  const sentAtMs = 12345.678;
  const pong = nextControl(client, 'pong');
  client.socket.send(JSON.stringify({ type: 'ping', sentAtMs }));

  const answer = await pong;
  // Echoed verbatim — the client matches pairs by it — plus the relay's own clock.
  expect(answer['sentAtMs']).toBe(sentAtMs);
  expect(typeof answer['serverTimeMs']).toBe('number');
  expect(Math.abs(Number(answer['serverTimeMs']) - Date.now())).toBeLessThan(TIMEOUT_MS);
});

it('(g) closes a statue for inactivity with 4008 and spares a slow drifter', async () => {
  // The timeout is ten minutes in production; the override is the arbiter-clock pattern
  // every other duration in RelayOptions already uses.
  const instance = await start(undefined, { afkTimeoutMs: 300 });
  const a = await joinRelay(instance, 'Statue');
  const b = await joinRelay(instance, 'Drifter');

  const leave = nextControl(b.client, 'leave');

  // The statue: a perfectly live socket streaming identical snapshots — the exact case
  // that proves position, not message flow, is the AFK signal. The drifter: 3 m steps,
  // each past the 2 m threshold, so its reference keeps moving and it must survive.
  let driftX = 0;
  const feeder = setInterval(() => {
    if (a.client.socket.readyState === WebSocket.OPEN) {
      a.client.socket.send(clientSnapshot(a.playerId, 5));
    }
    driftX += 3;
    b.client.socket.send(clientSnapshot(b.playerId, driftX));
  }, 50);
  try {
    const { code } = await withTimeout(a.client.closed, 'the AFK close');
    expect(code).toBe(RELAY_CLOSE_AFK);
    // And the seat is actually freed: the statue leaves the roster, not just the socket.
    expect((await leave)['playerId']).toBe(a.playerId);
  } finally {
    clearInterval(feeder);
  }
  expect(b.client.socket.readyState).toBe(WebSocket.OPEN);
});

it('answers /healthz and serves the bake, and never serves a file outside it', async () => {
  const bakeDir = await mkdtemp(join(tmpdir(), 'grandfun-bake-'));
  tempDirs.push(bakeDir);
  await writeFile(join(bakeDir, 'tileset.json'), '{"tiles":[]}', 'utf8');
  const instance = await start({ clientDir: null, bakeDir });

  const health = await fetch(`${instance.httpUrl}/healthz`);
  expect(health.status).toBe(200);
  expect(await health.text()).toBe('ok');

  const tileset = await fetch(`${instance.httpUrl}/bake/tileset.json`);
  expect(tileset.status).toBe(200);
  expect(tileset.headers.get('cache-control')).toContain('immutable');
  expect(await tileset.text()).toBe('{"tiles":[]}');

  // Percent-encoded so `fetch` cannot normalise the escape away before it is sent.
  const escaped = await fetch(`${instance.httpUrl}/bake/..%2f..%2fetc%2fpasswd`);
  expect(escaped.status).toBe(400);
  expect(await escaped.text()).not.toContain('root:');

  const dotted = await fetch(`${instance.httpUrl}/bake/../../etc/passwd`);
  expect(dotted.status).toBe(404);
  expect(await dotted.text()).not.toContain('root:');
});
