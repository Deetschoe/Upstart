/**
 * The presence relay: the only thing this server is authoritative about.
 *
 * Movement is client-authoritative by contract — `packages/shared/src/net.ts` says so, and
 * there is nothing to win by cruising — so this file does no reconciliation, no lag
 * compensation and no anti-cheat on position. It is authoritative about exactly two things,
 * and both of them are places where trusting the client costs another player something:
 *
 *   1. **Identity.** The `playerId` a socket carries is assigned here and stamped onto every
 *      snapshot that arrives on that socket. The client's own `playerId` field is overwritten
 *      unconditionally and never compared: comparing it turns impersonation into a one-line
 *      client edit that a mismatch check would merely log.
 *   2. **Name text.** A name is attacker-controlled text on its way to 29 other people's DOM.
 *      `sanitisePlayerName` bounds it — normal form, no invisible characters, a length — and
 *      the sanitised string is what the roster and the `ack` carry. It is deliberately not
 *      escaped here; escaping is the renderer's job, at the DOM, with `textContent`.
 *
 * Binary frames are snapshots, text frames are JSON control messages. WebSocket already
 * distinguishes the two, so there is no envelope byte and no discriminator field.
 */

import type { Server } from 'node:http';

import { decodeExpressionFrame, decodeSnapshot, encodeInstanceFrame } from '@grandfun/net';
import type { AvatarAppearance, PlayerId, PlayerTransformSnapshot } from '@grandfun/shared';
import {
  DEFAULT_INSTANCE_ID,
  NET_EXPRESSION_BYTE_LENGTH,
  NET_INSTANCE_CAP,
  NET_SCHEMA_VERSION,
  NET_SNAPSHOT_BYTE_LENGTH,
  NET_SNAPSHOT_RATE_HZ,
  isAvatarAppearance,
  isJoinMessage,
  isVoiceSignalMessage,
  sanitisePlayerName,
} from '@grandfun/shared';
import type { AckMessage, ErrorMessage, LeaveMessage, RosterMessage } from '@grandfun/shared';
import type { RawData } from 'ws';

import type { Gate } from './gate.js';
import { WebSocket, WebSocketServer } from 'ws';

/** The only path this relay answers. Everything else on the port is HTTP. */
export const RELAY_PATH = '/ws';

/**
 * Close codes. 4000-4999 is the application-private range, so these are ours to define; each
 * one is paired with prose in an `error` message, because a close code is not a message to a
 * player.
 */
export const RELAY_CLOSE_SCHEMA_MISMATCH = 4001;
export const RELAY_CLOSE_BAD_NAME = 4002;
export const RELAY_CLOSE_INSTANCE_FULL = 4003;
/** A join carrying an appearance that fails `isAvatarAppearance` — a broken or hostile client. */
export const RELAY_CLOSE_BAD_APPEARANCE = 4004;
/** A voice signal whose `from` is not the sender's own id — the impersonation attempt. */
export const RELAY_CLOSE_FORGED_SIGNAL = 4005;
export const RELAY_CLOSE_RATE_LIMIT = 4029;

/**
 * The largest legal client message is a voice signalling envelope — an SDP offer runs
 * 2–4 KB, capped at `NET_VOICE_MAX_PAYLOAD_BYTES` (8 KB) plus the JSON around it. 16 KB
 * bounds that with room to spare; `ws` closes anything larger before it is buffered,
 * which is the point: an unbounded frame is a memory bill an anonymous socket must not
 * be able to run up. Binary frames are still length-checked to exactly 30 or 11 bytes.
 */
const MAX_PAYLOAD_BYTES = 16384;

/**
 * A client that is behaving sends 15 snapshots a second plus one join. 60 is four times that,
 * which leaves room for a burst after a stalled tab resumes and still stops a flood dead.
 */
const MAX_MESSAGES_PER_SECOND = 60;
const RATE_WINDOW_MS = 1000;

interface Member {
  readonly socket: WebSocket;
  readonly playerId: PlayerId;
  /** Null until a valid `join` arrives; a member without a name is not on the roster. */
  name: string | null;
  /** Validated on join. Null for a client that predates the field; renderers default it. */
  appearance: AvatarAppearance | null;
  /** The last snapshot this socket sent, already stamped with `playerId`. */
  snapshot: PlayerTransformSnapshot | null;
  tokens: number;
  windowStartedAtMs: number;
}

export interface Relay {
  /** Live member count, including sockets that have connected but not yet joined. */
  readonly size: () => number;
  readonly close: () => Promise<void>;
}

function asBytes(data: RawData): Buffer {
  if (Buffer.isBuffer(data)) return data;
  if (Array.isArray(data)) return Buffer.concat(data);
  return Buffer.from(data);
}

/**
 * Attach a relay to an existing HTTP server, answering upgrades on {@link RELAY_PATH} only.
 *
 * One process serves the client, the bake and the socket from one origin, which is what makes
 * TLS and CORS someone else's problem entirely.
 */
export function createRelay(server: Server, gate: Gate | null = null): Relay {
  const sockets = new WebSocketServer({ noServer: true, maxPayload: MAX_PAYLOAD_BYTES });
  const members = new Map<PlayerId, Member>();

  const send = (member: Member, message: object): void => {
    if (member.socket.readyState === WebSocket.OPEN) member.socket.send(JSON.stringify(message));
  };

  const reject = (member: Member, code: number, reason: string): void => {
    const error: ErrorMessage = { type: 'error', reason };
    send(member, error);
    member.socket.close(code, reason);
  };

  const rosterMessage = (): RosterMessage => ({
    type: 'roster',
    players: [...members.values()].flatMap((member) =>
      member.name === null
        ? []
        : [
            {
              playerId: member.playerId,
              name: member.name,
              ...(member.appearance === null ? {} : { appearance: member.appearance }),
            },
          ],
    ),
  });

  const broadcast = (message: object): void => {
    for (const member of members.values()) {
      if (member.name !== null) send(member, message);
    }
  };

  const handleJoin = (member: Member, value: unknown): void => {
    // A join whose appearance is present but malformed is a distinct failure from "not a
    // join at all": it is dropped with a reason rather than the field being dropped, per
    // the goal's trust-boundary rule — the guard below would otherwise silently ignore it
    // and leave the client hanging with no idea why.
    if (
      typeof value === 'object' &&
      value !== null &&
      !Array.isArray(value) &&
      (value as Record<string, unknown>)['type'] === 'join' &&
      (value as Record<string, unknown>)['appearance'] !== undefined &&
      !isAvatarAppearance((value as Record<string, unknown>)['appearance'])
    ) {
      reject(member, RELAY_CLOSE_BAD_APPEARANCE, 'That appearance is not valid.');
      return;
    }
    if (!isJoinMessage(value) || member.name !== null) return;

    // A stale tab after a deploy is the common case here, so it has to get past the guard in
    // order to be told what is wrong with it.
    if (value.schemaVersion !== NET_SCHEMA_VERSION) {
      reject(
        member,
        RELAY_CLOSE_SCHEMA_MISMATCH,
        'Your client is out of date. Reload the page to get the current version.',
      );
      return;
    }

    const name = sanitisePlayerName(value.name);
    if (name === null) {
      reject(member, RELAY_CLOSE_BAD_NAME, 'That name is empty or too long. Pick another one.');
      return;
    }

    member.name = name;
    member.appearance = value.appearance ?? null;
    const ack: AckMessage = {
      type: 'ack',
      playerId: member.playerId,
      instanceId: DEFAULT_INSTANCE_ID,
      serverTimeMs: Date.now(),
      // The sanitised name, not what was sent — the client must show what everyone else sees.
      name,
    };
    send(member, ack);
    broadcast(rosterMessage());
  };

  const handleSnapshot = (member: Member, bytes: Buffer): void => {
    if (member.name === null) return;

    // The second binary frame type: an 11-byte expression frame, forwarded to everyone
    // else in the instance the moment it arrives. It is already change-gated and rate-
    // capped at the sender, so immediate fan-out costs less than batching it on a tick.
    if (bytes.byteLength === NET_EXPRESSION_BYTE_LENGTH) {
      // A fresh ArrayBuffer rather than a slice of the pooled one: `Buffer.buffer` may be
      // a SharedArrayBuffer-backed pool, and the codec's contract is a plain ArrayBuffer.
      const copy = new ArrayBuffer(bytes.byteLength);
      new Uint8Array(copy).set(bytes);
      if (decodeExpressionFrame(copy) === null) return;
      // The stamp, same rule as snapshots: the id bound to this socket wins.
      new DataView(copy).setUint16(1, member.playerId, true);
      for (const other of members.values()) {
        if (other === member || other.name === null) continue;
        if (other.socket.readyState === WebSocket.OPEN) other.socket.send(copy);
      }
      return;
    }

    if (bytes.byteLength !== NET_SNAPSHOT_BYTE_LENGTH) return;

    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const snapshot = decodeSnapshot(view, 0, Date.now());
    // The stamp. Never a comparison: the id bound to this socket wins, whatever arrived.
    member.snapshot = { ...snapshot, playerId: member.playerId };
  };

  /**
   * Voice signalling: forward to the addressed player, and nothing else. The payload is
   * never parsed — the relay has no reason to understand SDP, and not understanding it is
   * what keeps it unable to listen (net-voice.ts).
   */
  const handleVoiceSignal = (member: Member, value: unknown): boolean => {
    if (!isVoiceSignalMessage(value)) return false;
    if (member.name === null) return true;
    if (value.from !== member.playerId) {
      // A forged `from` is the impersonation attack on this channel. Logged, then closed:
      // a client that lies about its identity does not get to keep the socket.
      console.warn(
        `[relay] player ${String(member.playerId)} sent a voice signal claiming to be ${String(value.from)}; closing.`,
      );
      reject(member, RELAY_CLOSE_FORGED_SIGNAL, 'Voice signal sender mismatch.');
      return true;
    }
    const target = members.get(value.to);
    // Addressed to nobody (or to someone mid-handshake): dropped, not an error — the peer
    // may simply have left between the sender's roster and now.
    if (target === undefined || target.name === null) return true;
    send(target, value);
    return true;
  };

  const withinRateLimit = (member: Member): boolean => {
    const now = Date.now();
    if (now - member.windowStartedAtMs >= RATE_WINDOW_MS) {
      member.tokens = MAX_MESSAGES_PER_SECOND;
      member.windowStartedAtMs = now;
    }
    member.tokens -= 1;
    return member.tokens >= 0;
  };

  sockets.on('connection', (socket: WebSocket) => {
    if (members.size >= NET_INSTANCE_CAP) {
      const error: ErrorMessage = {
        type: 'error',
        reason: 'This instance is full. Try again later.',
      };
      socket.send(JSON.stringify(error));
      socket.close(RELAY_CLOSE_INSTANCE_FULL, 'Instance full.');
      return;
    }

    // The lowest free id, because ids are reused after a player leaves — the contract says so,
    // and a monotonic counter would run out of uint16 in a long-lived process.
    let playerId = 0;
    while (members.has(playerId)) playerId += 1;

    const member: Member = {
      socket,
      playerId,
      name: null,
      appearance: null,
      snapshot: null,
      tokens: MAX_MESSAGES_PER_SECOND,
      windowStartedAtMs: Date.now(),
    };
    members.set(playerId, member);

    socket.on('message', (data: RawData, isBinary: boolean) => {
      if (!withinRateLimit(member)) {
        reject(member, RELAY_CLOSE_RATE_LIMIT, 'Too many messages. Slow down.');
        return;
      }
      if (isBinary) {
        handleSnapshot(member, asBytes(data));
        return;
      }
      let parsed: unknown;
      try {
        parsed = JSON.parse(asBytes(data).toString('utf8'));
      } catch {
        // Malformed JSON from an anonymous socket is not worth a close, let alone a log line.
        return;
      }
      if (handleVoiceSignal(member, parsed)) return;
      handleJoin(member, parsed);
    });

    socket.on('close', () => {
      members.delete(playerId);
      if (member.name === null) return;
      const leave: LeaveMessage = { type: 'leave', playerId };
      broadcast(leave);
      broadcast(rosterMessage());
    });

    // Without this an ECONNRESET on one socket takes the whole process down.
    socket.on('error', () => socket.terminate());
  });

  server.on('upgrade', (request, socket, head) => {
    const pathname = new URL(request.url ?? '/', 'http://relay.invalid').pathname;
    if (pathname !== RELAY_PATH) {
      socket.destroy();
      return;
    }
    // The gate has to cover the socket or it is decorative: a password that only guards the
    // page still leaves the relay joinable by anyone who knows the path. Answered by hand
    // rather than through the HTTP handler, because an upgrade is not a request/response.
    if (gate !== null && !gate.allows(request)) {
      socket.write('HTTP/1.1 401 Unauthorized\r\nWWW-Authenticate: Basic realm="GrandFun"\r\n\r\n');
      socket.destroy();
      return;
    }
    sockets.handleUpgrade(request, socket, head, (ws) => sockets.emit('connection', ws, request));
  });

  const tick = setInterval(() => {
    const players = [...members.values()].flatMap((member) =>
      member.snapshot === null ? [] : [member.snapshot],
    );
    // One buffer, encoded once, sent to everyone: 30 clients is 30 sends of the same bytes.
    const frame = encodeInstanceFrame({
      schemaVersion: NET_SCHEMA_VERSION,
      instanceId: DEFAULT_INSTANCE_ID,
      serverTimeMs: Date.now(),
      players,
    });
    for (const member of members.values()) {
      if (member.socket.readyState === WebSocket.OPEN) member.socket.send(frame);
    }
  }, 1000 / NET_SNAPSHOT_RATE_HZ);

  return {
    size: () => members.size,
    close: async () => {
      clearInterval(tick);
      for (const member of members.values()) member.socket.terminate();
      await new Promise<void>((resolve) => sockets.close(() => resolve()));
    },
  };
}
