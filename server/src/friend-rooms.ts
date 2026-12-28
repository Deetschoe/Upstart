/**
 * The rooms of friends on Node: which socket goes into which room, and when a room is gone.
 *
 * Stands on its own rather than inside the Mission's relay so that the dev server can have it
 * without the rest. What happens in a room is all in `friend-room.ts`.
 */

import { webcrypto } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';

import { isRoomId } from '@upstart/shared';
import { WebSocketServer, type RawData, type WebSocket } from 'ws';

import {
  JOIN_WITHIN_MS,
  MAX_MESSAGE_BYTES,
  MOST_CONNECTIONS,
  createFriendRoom,
  isAllowedOrigin,
  type FriendRoom,
} from './friend-room.js';

/** One process, one small machine. The next link simply does not connect. */
const MOST_ROOMS = 200;
/** How long a closed link stays closed once everybody has left. */
const REMEMBER_KEY_MS = 24 * 3_600_000;
const MOST_KEYS = 2_000;
const HEARTBEAT_MS = 20_000;

export interface FriendRoomsOptions {
  /** Pages that may connect besides the ones this server serves itself, as whole origins. */
  readonly allowedOrigins?: readonly string[];
  readonly joinWithinMs?: number;
}

export interface FriendRooms {
  readonly size: number;
  /** Takes the socket, or answers why not. For addresses with a `room` in them. */
  upgrade(request: IncomingMessage, socket: Duplex, head: Buffer): void;
  close(): Promise<void>;
}

/** The room an address asks for: `null` for the open relay, which has none in it. */
export function roomInAddress(url: string | undefined): string | null {
  return new URL(url ?? '/', 'http://relay.invalid').searchParams.get('room');
}

function asArrayBuffer(data: RawData): ArrayBuffer {
  const bytes = Array.isArray(data) ? Buffer.concat(data) : new Uint8Array(data);
  const copy = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(copy).set(bytes);
  return copy;
}

function isLoopback(request: IncomingMessage): boolean {
  const address = request.socket.remoteAddress ?? '';
  return address === '::1' || address.endsWith('127.0.0.1');
}

export function createFriendRooms(options: FriendRoomsOptions = {}): FriendRooms {
  const { allowedOrigins = [], joinWithinMs = JOIN_WITHIN_MS } = options;
  const rooms = new Map<string, FriendRoom>();
  /** Keys of links that were taken back, oldest first. */
  const rolled = new Map<string, { readonly key: string; readonly atMs: number }>();
  const sockets = new WebSocketServer({ noServer: true, maxPayload: MAX_MESSAGE_BYTES });

  function roomOf(id: string): FriendRoom {
    const open = rooms.get(id);
    if (open !== undefined) return open;
    const kept = rolled.get(id);
    const room = createFriendRoom({
      id,
      key: kept !== undefined && Date.now() - kept.atMs < REMEMBER_KEY_MS ? kept.key : null,
      fill: (bytes) => webcrypto.getRandomValues(bytes),
      onRolled(key) {
        rolled.delete(id);
        rolled.set(id, { key, atMs: Date.now() });
        const oldest = rolled.keys().next().value;
        if (rolled.size > MOST_KEYS && oldest !== undefined) rolled.delete(oldest);
      },
    });
    rooms.set(id, room);
    return room;
  }

  function seat(id: string, socket: WebSocket): void {
    const room = roomOf(id);
    const guest = room.connect({
      send(data) {
        if (socket.readyState === socket.OPEN) socket.send(data);
      },
      close: (code, reason) => socket.close(code, reason),
    });
    const late = setTimeout(() => guest.expire(), joinWithinMs);
    let isAlive = true;
    const heartbeat = setInterval(() => {
      if (!isAlive) {
        socket.terminate();
        return;
      }
      isAlive = false;
      socket.ping();
    }, HEARTBEAT_MS);
    socket.on('pong', () => {
      isAlive = true;
    });
    socket.on('message', (data: RawData, isBinary: boolean) => {
      const bytes = asArrayBuffer(data);
      guest.message(isBinary ? bytes : new TextDecoder().decode(bytes));
    });
    socket.on('close', () => {
      clearTimeout(late);
      clearInterval(heartbeat);
      guest.closed();
      if (room.connections === 0 && rooms.get(id) === room) rooms.delete(id);
    });
    // Without this an ECONNRESET on one socket takes the whole process down.
    socket.on('error', () => socket.terminate());
  }

  function refuse(socket: Duplex, status: string): void {
    socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
  }

  return {
    get size(): number {
      return rooms.size;
    },

    upgrade(request, socket, head): void {
      const id = roomInAddress(request.url);
      const origin = request.headers.origin ?? null;
      const isOurs =
        isAllowedOrigin(origin, request.headers.host ?? null, allowedOrigins) ||
        // A script on this very machine: the bots, and the tests.
        (origin === null && isLoopback(request));
      if (!isOurs) {
        refuse(socket, '403 Forbidden');
        return;
      }
      // The same answer whether the room is there or not.
      if (!isRoomId(id)) {
        refuse(socket, '404 Not Found');
        return;
      }
      const room = rooms.get(id);
      if (room === undefined ? rooms.size >= MOST_ROOMS : room.connections >= MOST_CONNECTIONS) {
        refuse(socket, '503 Service Unavailable');
        return;
      }
      sockets.handleUpgrade(request, socket, head, (opened) => seat(id, opened));
    },

    async close(): Promise<void> {
      for (const socket of sockets.clients) socket.terminate();
      await new Promise<void>((resolve) => sockets.close(() => resolve()));
    },
  };
}
