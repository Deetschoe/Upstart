/**
 * The rooms of friends on Cloudflare: one Durable Object to a room, so a room is never in two
 * places, and nothing anywhere while nobody plays.
 *
 * What happens in a room is `server/src/friend-room.ts`, the same file the Node relay uses. Here
 * is only what a room that can be put to sleep needs: every friend is written on their own
 * socket, and read back from it when somebody speaks. No interval and no lasting timeout, since
 * either would keep the room awake and count against the day.
 */

import { KEEPALIVE_REPLY, KEEPALIVE_REQUEST, isRoomId } from '@upstart/shared';

import {
  JOIN_WITHIN_MS,
  MOST_CONNECTIONS,
  createFriendRoom,
  isAllowedOrigin,
  type FriendGuest,
  type FriendRoom,
  type RoomSocket,
  type SavedFriend,
} from '../../src/friend-room.js';

import { workerGlobals, type Env, type HibernatingSocket, type RoomState } from './runtime.js';

/** How long a link that was taken back stays closed. Only such a room is ever written down. */
const REMEMBER_KEY_MS = 30 * 24 * 3_600_000;
const KEY = 'key';
const OPEN = 1;

interface Attachment {
  readonly id: string;
  /** `null` for a socket that has not said who it is. */
  readonly friend: SavedFriend | null;
}

const refuse = (status: number): Response => new Response(null, { status });

export class FriendRoomObject {
  private readonly state: RoomState;
  private readonly guests = new Map<HibernatingSocket, FriendGuest>();
  private room: FriendRoom | null = null;
  private key: string | null = null;

  constructor(state: RoomState) {
    this.state = state;
    const { WebSocketRequestResponsePair: Pair } = workerGlobals();
    // Answered without waking anybody: a friend who stands and looks at the view costs nothing.
    state.setWebSocketAutoResponse(new Pair(KEEPALIVE_REQUEST, KEEPALIVE_REPLY));
    void state.blockConcurrencyWhile(async () => {
      const kept = await state.storage.get(KEY);
      this.key = typeof kept === 'string' ? kept : null;
      this.wake();
    });
  }

  /** Everybody who was here before the sleep, as they were. */
  private wake(): void {
    for (const socket of this.state.getWebSockets()) {
      const saved = socket.deserializeAttachment() as Attachment | null;
      // Said goodbye to already, and not gone yet.
      if (saved === null || socket.readyState !== OPEN) continue;
      this.seat(saved.id, socket, saved.friend);
    }
  }

  private roomOf(id: string): FriendRoom {
    this.room ??= createFriendRoom({
      id,
      key: this.key,
      fill: (bytes) => crypto.getRandomValues(bytes),
      onRolled: (key) => {
        this.key = key;
        void this.state.storage.put(KEY, key);
        void this.state.storage.setAlarm(Date.now() + REMEMBER_KEY_MS);
      },
    });
    return this.room;
  }

  private seat(id: string, socket: HibernatingSocket, friend: SavedFriend | null): void {
    const room = this.roomOf(id);
    const connection: RoomSocket = {
      send(data) {
        if (socket.readyState === OPEN) socket.send(data);
      },
      close(code, reason) {
        // Or the next wake would seat them again, for as long as the close takes.
        socket.serializeAttachment(null);
        socket.close(code, reason);
      },
      save(next) {
        socket.serializeAttachment({ id, friend: next } satisfies Attachment);
      },
      heardAtMs: () => this.state.getWebSocketAutoResponseTimestamp(socket)?.getTime() ?? null,
    };
    if (friend !== null) {
      this.guests.set(socket, room.adopt(connection, friend));
      return;
    }
    const guest = room.connect(connection);
    this.guests.set(socket, guest);
    // Ten seconds at most, and only while somebody is at the door.
    setTimeout(() => {
      guest.expire();
    }, JOIN_WITHIN_MS);
  }

  fetch(request: Request): Response {
    const id = new URL(request.url).searchParams.get('room');
    if (!isRoomId(id)) return refuse(404);
    if (this.roomOf(id).connections >= MOST_CONNECTIONS) return refuse(503);
    const { WebSocketPair: Pair } = workerGlobals();
    const { 0: theirs, 1: ours } = new Pair();
    this.state.acceptWebSocket(ours);
    ours.serializeAttachment({ id, friend: null } satisfies Attachment);
    this.seat(id, ours, null);
    const upgraded: ResponseInit & { webSocket: HibernatingSocket } = {
      status: 101,
      webSocket: theirs,
    };
    return new Response(null, upgraded);
  }

  webSocketMessage(socket: HibernatingSocket, message: string | ArrayBuffer): void {
    this.guests.get(socket)?.message(message);
  }

  webSocketClose(socket: HibernatingSocket, code: number, reason: string): void {
    this.goodbye(socket);
    // Codes that say nothing was sent may not be sent either.
    const isSendable = code >= 1000 && code < 5000 && ![1004, 1005, 1006, 1015].includes(code);
    if (isSendable) socket.close(code, reason);
    else socket.close();
  }

  webSocketError(socket: HibernatingSocket): void {
    this.goodbye(socket);
  }

  private goodbye(socket: HibernatingSocket): void {
    this.guests.get(socket)?.closed();
    this.guests.delete(socket);
  }

  /** A month after the last new link. Not under anybody's feet. */
  async alarm(): Promise<void> {
    if (this.state.getWebSockets().length > 0) {
      await this.state.storage.setAlarm(Date.now() + REMEMBER_KEY_MS);
      return;
    }
    await this.state.storage.deleteAll();
  }
}

/** Refuses here whatever it can, because a request to a room is a second one off the day. */
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname, searchParams } = new URL(request.url);
    const id = searchParams.get('room');
    if (pathname !== '/ws' || !isRoomId(id)) return refuse(404);
    if (request.headers.get('Upgrade') !== 'websocket') return refuse(426);
    const allowed = (env.ALLOWED_ORIGINS ?? '').split(',').map((origin) => origin.trim());
    if (!isAllowedOrigin(request.headers.get('Origin'), null, allowed)) return refuse(403);
    return env.ROOMS.get(env.ROOMS.idFromName(id)).fetch(request);
  },
};
