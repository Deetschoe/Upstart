import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import { NET_SCHEMA_VERSION, ROOM_CLOSE, createRoomCode } from '@upstart/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';

import { createRelay, type Relay } from './relay.js';

let server: Server | null = null;
let relay: Relay | null = null;
const opened: WebSocket[] = [];

async function start(): Promise<string> {
  server = createServer();
  relay = createRelay(server);
  await new Promise<void>((resolve) => server?.listen(0, '127.0.0.1', resolve));
  return `127.0.0.1:${String((server.address() as AddressInfo).port)}`;
}

afterEach(async () => {
  for (const socket of opened.splice(0)) socket.terminate();
  await relay?.close();
  await new Promise<void>((resolve) => server?.close(() => resolve()));
});

function connect(url: string, origin?: string): WebSocket {
  const socket = new WebSocket(url, origin === undefined ? {} : { origin });
  opened.push(socket);
  return socket;
}

/** How opening it ended: on, or the status it was turned away with. */
function outcome(socket: WebSocket): Promise<number> {
  return new Promise((resolve) => {
    socket.on('open', () => resolve(101));
    socket.on('unexpected-response', (_, response) => resolve(response.statusCode ?? 0));
    socket.on('error', () => undefined);
  });
}

function heard(socket: WebSocket): { type: string; players?: unknown[] }[] {
  const messages: { type: string; players?: unknown[] }[] = [];
  socket.on('message', (data, isBinary) => {
    if (!isBinary) messages.push(JSON.parse((data as Buffer).toString('utf8')) as { type: string });
  });
  return messages;
}

const join = (room: string, name: string): string =>
  JSON.stringify({ type: 'join', name, schemaVersion: NET_SCHEMA_VERSION, room });

describe('rooms of friends on the Node relay', () => {
  it('keeps two rooms and the Mission apart on one port', async () => {
    const host = await start();
    const [one, two] = [createRoomCode(fill), createRoomCode(fill)];
    const sockets = [one, one, two].map((code) => connect(`ws://${host}/ws?room=${code.id}`));
    const logs = sockets.map(heard);
    expect(await Promise.all(sockets.map(outcome))).toEqual([101, 101, 101]);
    sockets.forEach((socket, i) => {
      socket.send(join((i === 2 ? two : one).code, `Friend ${String(i)}`));
    });
    await expect
      .poll(() => logs.map((log) => log.filter((m) => m.type === 'roster').at(-1)?.players?.length))
      .toEqual([2, 2, 1]);
    // Neither has touched the instance strangers share.
    expect(relay?.size()).toBe(0);
  });

  it('answers a page from elsewhere, and a made-up room, with nothing but no', async () => {
    const host = await start();
    const { id } = createRoomCode(fill);
    const url = `ws://${host}/ws?room=${id}`;
    expect(await outcome(connect(url, 'https://evil.example'))).toBe(403);
    expect(await outcome(connect(url, `http://${host}`))).toBe(101);
    expect(await outcome(connect(`ws://${host}/ws?room=mission`))).toBe(404);
  });

  it('says why it closes', async () => {
    const host = await start();
    const { id } = createRoomCode(fill);
    const socket = connect(`ws://${host}/ws?room=${id}`);
    await outcome(socket);
    const code = new Promise((resolve) => socket.on('close', resolve));
    socket.send(join(createRoomCode(fill).code, 'Lost'));
    expect(await code).toBe(ROOM_CLOSE.badJoin);
  });
});

function fill(bytes: Uint8Array<ArrayBuffer>): unknown {
  return crypto.getRandomValues(bytes);
}
