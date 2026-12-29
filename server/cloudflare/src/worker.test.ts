import { serialize, deserialize } from 'node:v8';

import { decodeInstanceFrame, encodeSnapshot } from '@upstart/net';
import {
  KEEPALIVE_REPLY,
  KEEPALIVE_REQUEST,
  NET_SCHEMA_VERSION,
  NET_SNAPSHOT_BYTE_LENGTH,
  ROOM_CLOSE,
  createRoomCode,
  type PlayerTransformSnapshot,
  type RoomCode,
} from '@upstart/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Env, HibernatingSocket, RoomState } from './runtime.js';
import worker, { FriendRoomObject } from './worker.js';

const GAME = 'https://game.test';

/** A socket as the runtime keeps it: what is attached goes through bytes, and stays under 16 KB. */
class FakeSocket implements HibernatingSocket {
  readyState = 1;
  closedWith: number | null = null;
  readonly heard: Record<string, unknown>[] = [];
  readonly frames: ArrayBuffer[] = [];
  private attached: Buffer = serialize(null);

  send(data: string | ArrayBuffer): void {
    if (typeof data !== 'string') this.frames.push(data);
    else this.heard.push(JSON.parse(data) as Record<string, unknown>);
  }
  close(code = 1000): void {
    this.closedWith ??= code;
    this.readyState = 2;
  }
  serializeAttachment(value: unknown): void {
    const bytes = serialize(value);
    if (bytes.byteLength > 16_384) throw new Error('Too much to attach.');
    this.attached = bytes;
  }
  deserializeAttachment(): unknown {
    return deserialize(this.attached);
  }
  last(type: string): Record<string, unknown> | undefined {
    return this.heard.filter((message) => message['type'] === type).at(-1);
  }
}

/** One object: its storage and its sockets, which outlive any number of its memories. */
class FakeRoom {
  readonly kept = new Map<string, unknown>();
  readonly sockets: FakeSocket[] = [];
  readonly answeredAtMs = new Map<HibernatingSocket, number>();
  alarmAtMs: number | null = null;
  autoResponse: unknown = null;
  private object: FriendRoomObject | null = null;

  private readonly state: RoomState = {
    storage: {
      get: (key) => Promise.resolve(this.kept.get(key)),
      put: (key, value) => Promise.resolve(void this.kept.set(key, value)),
      deleteAll: () => Promise.resolve(this.kept.clear()),
      setAlarm: (atMs) => Promise.resolve(void (this.alarmAtMs = atMs)),
    },
    blockConcurrencyWhile: (work) => (this.ready = work()),
    acceptWebSocket: (socket) => void this.sockets.push(socket as FakeSocket),
    getWebSockets: () => [...this.sockets],
    setWebSocketAutoResponse: (pair) => void (this.autoResponse = pair),
    getWebSocketAutoResponseTimestamp: (socket) => {
      const atMs = this.answeredAtMs.get(socket);
      return atMs === undefined ? null : new Date(atMs);
    },
  };
  private ready: Promise<void> = Promise.resolve();

  async awake(): Promise<FriendRoomObject> {
    this.object ??= new FriendRoomObject(this.state);
    await this.ready;
    return this.object;
  }
  sleep(): void {
    this.object = null;
  }
  async fetch(request: Request): Promise<Response> {
    return (await this.awake()).fetch(request);
  }
  async say(socket: FakeSocket, message: object | ArrayBuffer): Promise<void> {
    const data = message instanceof ArrayBuffer ? message : JSON.stringify(message);
    (await this.awake()).webSocketMessage(socket, data);
  }
  async hangUp(socket: FakeSocket): Promise<void> {
    (await this.awake()).webSocketClose(socket, 1005, '');
    this.sockets.splice(this.sockets.indexOf(socket), 1);
  }
}

const newCode = (): RoomCode => createRoomCode((bytes) => crypto.getRandomValues(bytes));

function snapshotAt(x: number): ArrayBuffer {
  const snapshot: PlayerTransformSnapshot = {
    schemaVersion: NET_SCHEMA_VERSION,
    playerId: 0,
    serverTimeMs: 0,
    position: { x, y: 2, z: 3 },
    rotation: { x: 0, y: 0, z: 0, w: 1 },
    velocity: { x: 0, y: 0, z: 0 },
    state: 'walking',
    drunk: false,
    airborne: false,
    vehicleId: null,
  };
  const bytes = new ArrayBuffer(NET_SNAPSHOT_BYTE_LENGTH);
  encodeSnapshot(new DataView(bytes), 0, snapshot);
  return bytes;
}

describe('rooms on Cloudflare', () => {
  const rooms = new Map<unknown, FakeRoom>();
  const env: Env = {
    ALLOWED_ORIGINS: `${GAME}, https://other.test`,
    ROOMS: {
      idFromName: (name) => name,
      get: (id) => {
        const room = rooms.get(id) ?? new FakeRoom();
        rooms.set(id, room);
        return room;
      },
    },
  };

  beforeEach(() => {
    rooms.clear();
    vi.stubGlobal(
      'WebSocketPair',
      class {
        0 = new FakeSocket();
        1 = new FakeSocket();
      },
    );
    vi.stubGlobal(
      'WebSocketRequestResponsePair',
      class {
        constructor(
          readonly request: string,
          readonly response: string,
        ) {}
      },
    );
    // Node's own has no way to say 101.
    vi.stubGlobal(
      'Response',
      class {
        readonly status: number;
        constructor(_body: null, init: { status: number }) {
          this.status = init.status;
        }
      },
    );
  });
  afterEach(() => void vi.unstubAllGlobals());

  const ask = (path: string, headers: Record<string, string> = {}): Promise<Response> =>
    worker.fetch(
      new Request(`https://rooms.test${path}`, {
        headers: { Upgrade: 'websocket', Origin: GAME, ...headers },
      }),
      env,
    );

  async function come(code: RoomCode, name: string, session?: string) {
    expect((await ask(`/ws?room=${code.id}`)).status).toBe(101);
    const room = rooms.get(code.id);
    const socket = room?.sockets.at(-1);
    if (room === undefined || socket === undefined) throw new Error('Nobody opened the door.');
    await room.say(socket, {
      type: 'join',
      name,
      schemaVersion: NET_SCHEMA_VERSION,
      room: code.code,
      ...(session === undefined ? {} : { session }),
    });
    return { room, socket };
  }

  it('lets in only pages of the game, and only to a room', async () => {
    const { id } = newCode();
    expect((await ask(`/ws?room=${id}`, { Origin: 'https://evil.test' })).status).toBe(403);
    expect((await ask('/ws')).status).toBe(404);
    expect((await ask('/ws?room=nonsense')).status).toBe(404);
    expect((await ask(`/elsewhere?room=${id}`)).status).toBe(404);
    expect((await ask(`/ws?room=${id}`, { Upgrade: 'no' })).status).toBe(426);
    expect(rooms.size).toBe(0);
  });

  it('puts friends together, and strangers in a room of their own', async () => {
    const code = newCode();
    const ada = await come(code, 'Ada');
    await come(code, 'Bo');
    const cy = await come(newCode(), 'Cy');
    expect(ada.socket.last('roster')).toMatchObject({ players: [{ name: 'Ada' }, { name: 'Bo' }] });
    expect(cy.socket.last('roster')).toMatchObject({ players: [{ name: 'Cy' }] });
  });

  it('goes on after a sleep as if there had been none', async () => {
    const code = newCode();
    const ada = await come(code, 'Ada');
    const bo = await come(code, 'Bo');
    ada.room.sleep();
    await ada.room.say(ada.socket, snapshotAt(7));
    const frame = bo.socket.frames.at(-1);
    if (frame === undefined) throw new Error('Bo saw nothing.');
    expect(decodeInstanceFrame(frame)?.players[0]).toMatchObject({
      playerId: 0,
      position: { x: 7 },
    });

    ada.room.sleep();
    await ada.room.hangUp(ada.socket);
    expect(bo.socket.last('roster')).toMatchObject({ players: [{ name: 'Bo' }] });
    expect(bo.socket.last('room')).toMatchObject({ hostId: 1 });
  });

  it('keeps a link closed after everybody has left, and forgets the room in a month', async () => {
    const code = newCode();
    const ada = await come(code, 'Ada');
    expect(ada.room.kept.size).toBe(0);
    await ada.room.say(ada.socket, { type: 'renew-room' });
    const renewed = String(ada.socket.last('room')?.['code']);
    expect(renewed).not.toBe(code.code);
    await ada.room.hangUp(ada.socket);
    ada.room.sleep();

    const late = await come(code, 'Late');
    expect(late.socket.closedWith).toBe(ROOM_CLOSE.linkClosed);
    expect(late.room.alarmAtMs).toBeGreaterThan(Date.now() + 29 * 24 * 3_600_000);
    late.room.sockets.length = 0;
    await (await late.room.awake()).alarm();
    expect(late.room.kept.size).toBe(0);
  });

  it('does not seat somebody again who was shown out before the sleep', async () => {
    const code = newCode();
    const session = newCode().id;
    const first = await come(code, 'Ada', session);
    const second = await come(code, 'Ada', session);
    expect(first.socket.closedWith).toBe(ROOM_CLOSE.replaced);
    first.room.sleep();
    // The runtime still lists a socket whose close has not gone through.
    expect(first.room.sockets).toHaveLength(2);
    await second.room.say(second.socket, { type: 'event', event: { kind: 'chat', text: 'hi' } });
    expect(second.socket.last('event')).toMatchObject({ senderId: 0 });
    expect(first.socket.last('event')).toBeUndefined();
  });

  it('still knows after a sleep who a line for one friend is for', async () => {
    const code = newCode();
    const ada = await come(code, 'Ada');
    const bo = await come(code, 'Bo');
    const cy = await come(code, 'Cy');
    ada.room.sleep();
    const event = { kind: 'direct', to: 1, name: 'Bo', text: 'psst' };
    await ada.room.say(ada.socket, { type: 'event', event });
    expect(bo.socket.last('event')).toMatchObject({ senderId: 0, event });
    expect(ada.socket.last('event')).toMatchObject({ senderId: 0, event });
    expect(cy.socket.last('event')).toBeUndefined();
  });

  it('answers a friend who stands still without waking up', async () => {
    const { room } = await come(newCode(), 'Ada');
    expect(room.autoResponse).toMatchObject({
      request: KEEPALIVE_REQUEST,
      response: KEEPALIVE_REPLY,
    });
  });
});
