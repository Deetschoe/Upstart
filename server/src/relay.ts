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

import { decodeSnapshot, encodeInstanceFrame } from '@grandfun/net';
import type { PlayerId, PlayerTransformSnapshot } from '@grandfun/shared';
import {
  DEFAULT_INSTANCE_ID,
  NET_EVENT_RATE_LIMIT_PER_S,
  NET_INSTANCE_CAP,
  NET_SCHEMA_VERSION,
  NET_SNAPSHOT_BYTE_LENGTH,
  NET_SNAPSHOT_RATE_HZ,
  WORLD_SENDER_ID,
  isClientEventMessage,
  isJoinMessage,
  isPingMessage,
  sanitisePlayerName,
} from '@grandfun/shared';
import type {
  AckMessage,
  ErrorMessage,
  GameEvent,
  GameEventEnvelope,
  LeaveMessage,
  PongMessage,
  RosterMessage,
} from '@grandfun/shared';
import type { RawData } from 'ws';

import type { Gate } from './gate.js';
import { WebSocket, WebSocketServer } from 'ws';
import { createCombatArbiter } from './combat.js';
import { createVehicleArbiter } from './vehicles.js';
import { createWorldArbiter } from './world.js';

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
export const RELAY_CLOSE_RATE_LIMIT = 4029;

/**
 * The largest legal client message is one 30-byte snapshot or a short JSON join, so a
 * kilobyte is already ten times generous. `ws` closes anything larger before it is buffered,
 * which is the point: an unbounded frame is a memory bill an anonymous socket must not be
 * able to run up.
 */
const MAX_PAYLOAD_BYTES = 1024;

/**
 * A client that is behaving sends 15 snapshots a second plus one join. 60 is four times that,
 * which leaves room for a burst after a stalled tab resumes and still stops a flood dead.
 */
const MAX_MESSAGES_PER_SECOND = 60;
const RATE_WINDOW_MS = 1000;

/**
 * 15 s between pings, two misses to die: a dead peer is reaped within ~30 s, and the ping
 * doubles as traffic on the proxy path so an idle-timeout upstream never sees an idle
 * connection. Browsers answer pings in the network stack; no client code is involved.
 */
const HEARTBEAT_INTERVAL_MS = 15_000;

interface Member {
  readonly socket: WebSocket;
  readonly playerId: PlayerId;
  /** Null until a valid `join` arrives; a member without a name is not on the roster. */
  name: string | null;
  /** The last snapshot this socket sent, already stamped with `playerId`. */
  snapshot: PlayerTransformSnapshot | null;
  tokens: number;
  windowStartedAtMs: number;
  /** The event sub-limit's bucket — see {@link NET_EVENT_RATE_LIMIT_PER_S}. */
  eventTokens: number;
  eventWindowStartedAtMs: number;
}

export interface Relay {
  /** Live member count, including sockets that have connected but not yet joined. */
  readonly size: () => number;
  readonly close: () => Promise<void>;
}

export interface RelayOptions {
  /**
   * Override for the ws ping cadence. Exists for the heartbeat tests, which cannot spend
   * 30 real seconds proving a zombie is reaped; production always takes the default.
   */
  readonly heartbeatIntervalMs?: number;
  /**
   * Override for the per-member event sub-limit. Exists for the ordering test, which
   * fires 50 events in a burst on purpose; production always takes the default.
   */
  readonly eventRateLimitPerS?: number;
  /**
   * Override for the world arbiter's dice. Exists for the world tests, which script hit
   * counts and drop kinds; production always takes the default.
   */
  readonly worldRng?: () => number;
  /**
   * Overrides for the combat arbiter's three clocks — hit cooldown, respawn delay,
   * respawn grace. Exist for the combat tests, which cannot spend five real seconds per
   * death; production always takes the `@grandfun/shared` constants.
   */
  readonly hitCooldownMs?: number;
  readonly respawnDelayMs?: number;
  readonly respawnGraceMs?: number;
  /**
   * Override for the vehicle arbiter's orphan grace. Exists for the despawn tests, which
   * cannot spend a real minute watching a parked car; production takes the shared
   * constant.
   */
  readonly vehicleDespawnGraceMs?: number;
}

/** Routes a parsed control message by its `type` tag; the real guard runs in the handler. */
function isRecordWithType(value: unknown, type: string): value is Record<string, unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    (value as Record<string, unknown>)['type'] === type
  );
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
export function createRelay(
  server: Server,
  gate: Gate | null = null,
  options: RelayOptions = {},
): Relay {
  const heartbeatIntervalMs = options.heartbeatIntervalMs ?? HEARTBEAT_INTERVAL_MS;
  const eventRateLimitPerS = options.eventRateLimitPerS ?? NET_EVENT_RATE_LIMIT_PER_S;
  const sockets = new WebSocketServer({ noServer: true, maxPayload: MAX_PAYLOAD_BYTES });
  const members = new Map<PlayerId, Member>();
  /**
   * The event channel's order, owned here and nowhere else. Instance-wide and strictly
   * increasing in arrival order, so every client sees every event in the same sequence —
   * and a late joiner can cheaply tell how stale its knowledge is.
   */
  let nextEventSeq = 1;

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
      member.name === null ? [] : [{ playerId: member.playerId, name: member.name }],
    ),
  });

  const broadcast = (message: object): void => {
    for (const member of members.values()) {
      if (member.name !== null) send(member, message);
    }
  };

  /** Stamp a relay-authored fact: the reserved sender id, and the next `seq` — whether it
   * is about to be broadcast or sent to exactly one member, order is order. */
  const stampFact = (event: GameEvent): GameEventEnvelope => {
    const envelope: GameEventEnvelope = {
      type: 'event',
      seq: nextEventSeq,
      senderId: WORLD_SENDER_ID,
      event,
    };
    nextEventSeq += 1;
    return envelope;
  };

  // The world arbiter (`world.ts`): shared trash, exclusive pickups, late-join catch-up.
  // Its facts ride the same `seq` stream as player events, stamped with the reserved
  // WORLD_SENDER_ID so the relay never speaks in a player's name.
  const world = createWorldArbiter({
    broadcast: (event) => broadcast(stampFact(event)),
    currentSeq: () => nextEventSeq - 1,
    ...(options.worldRng === undefined ? {} : { rng: options.worldRng }),
  });

  // The combat arbiter (`combat.ts`): the health scoreboard, death and respawn. Same
  // pattern, same stamp; its one targeted message (the creative refusal) goes to a single
  // socket through the same envelope.
  const combat = createCombatArbiter({
    broadcast: (event) => broadcast(stampFact(event)),
    sendTo: (playerId, event) => {
      const member = members.get(playerId);
      if (member !== undefined && member.name !== null) send(member, stampFact(event));
    },
    positionOf: (playerId) => members.get(playerId)?.snapshot?.position ?? null,
    ...(options.hitCooldownMs === undefined ? {} : { hitCooldownMs: options.hitCooldownMs }),
    ...(options.respawnDelayMs === undefined ? {} : { respawnDelayMs: options.respawnDelayMs }),
    ...(options.respawnGraceMs === undefined ? {} : { respawnGraceMs: options.respawnGraceMs }),
  });

  // The vehicle arbiter (`vehicles.ts`): the seat table, spawn ids, and the driver-death
  // handoff. Same pattern, same stamp; the car's transform never passes through here —
  // it is the driver's own snapshot stream, which is the movement doctrine.
  const vehicles = createVehicleArbiter({
    broadcast: (event) => broadcast(stampFact(event)),
    sendTo: (playerId, event) => {
      const member = members.get(playerId);
      if (member !== undefined && member.name !== null) send(member, stampFact(event));
    },
    snapshotOf: (playerId) => members.get(playerId)?.snapshot ?? null,
    ...(options.vehicleDespawnGraceMs === undefined
      ? {}
      : { despawnGraceMs: options.vehicleDespawnGraceMs }),
  });

  const handleJoin = (member: Member, value: unknown): void => {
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
    // The catch-ups: every live world object, every shared car with its seats, and every
    // member's HP, in the same synchronous block as the ack, so no event can slot in
    // between them on the socket. The first join seeds the trash field and vehicle 1;
    // every join registers on the scoreboard.
    send(member, { ...world.onJoin(), vehicles: vehicles.onJoin() });
    send(member, combat.onJoin(member.playerId));
  };

  const handleSnapshot = (member: Member, bytes: Buffer): void => {
    if (member.name === null) return;
    if (bytes.byteLength !== NET_SNAPSHOT_BYTE_LENGTH) return;

    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const snapshot = decodeSnapshot(view, 0, Date.now());
    // The stamp. Never a comparison: the id bound to this socket wins, whatever arrived.
    member.snapshot = { ...snapshot, playerId: member.playerId };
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

  /**
   * The event sub-limit, so a chatty client cannot starve its own snapshots. Unlike the
   * message limit above this never closes: exceeding it drops the event, because events
   * are gameplay and a close over an enthusiastic brawl is worse than a lost punch.
   */
  const withinEventRateLimit = (member: Member): boolean => {
    const now = Date.now();
    if (now - member.eventWindowStartedAtMs >= RATE_WINDOW_MS) {
      member.eventTokens = eventRateLimitPerS;
      member.eventWindowStartedAtMs = now;
    }
    member.eventTokens -= 1;
    return member.eventTokens >= 0;
  };

  const handleEvent = (member: Member, value: unknown): void => {
    // Only joined members may speak on the event channel — an anonymous socket has no
    // identity to stamp — and a malformed event is dropped, never a reason for a close.
    if (member.name === null || !isClientEventMessage(value)) return;
    if (!withinEventRateLimit(member)) return;
    // World-object kinds are arbitrated, never blind-relayed: the arbiter consumes them
    // and broadcasts its own facts — a forged server fact dies in there too.
    if (world.handleEvent(member.playerId, member.snapshot?.position ?? null, value.event)) {
      return;
    }
    // Combat kinds are arbitrated the same way — hit claims bounds-checked, forged
    // damage/death/respawn facts consumed and dropped.
    if (combat.handleEvent(member.playerId, value.event)) {
      return;
    }
    // Vehicle kinds too: seats granted first-come, spawn ids server-assigned, forged
    // grants and despawns consumed and dropped.
    if (vehicles.handleEvent(member.playerId, value.event)) {
      return;
    }
    const envelope: GameEventEnvelope = {
      type: 'event',
      seq: nextEventSeq,
      // The identity rule, again: stamped from the socket, never trusted from the payload.
      // A client that smuggles a `senderId` into its message finds it ignored, because
      // this envelope is built field by field rather than spread from the input.
      senderId: member.playerId,
      event: value.event,
    };
    nextEventSeq += 1;
    // Broadcast in arrival order, sender included: applying your own event on the echo is
    // the default consistency model, stated in `net-events.ts`.
    broadcast(envelope);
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
      snapshot: null,
      tokens: MAX_MESSAGES_PER_SECOND,
      windowStartedAtMs: Date.now(),
      eventTokens: eventRateLimitPerS,
      eventWindowStartedAtMs: Date.now(),
    };
    members.set(playerId, member);
    const connectedAtMs = Date.now();

    // Liveness. A tab that vanishes without a close frame — sleep, a dropped network, a
    // killed proxy hop — otherwise stays in the roster forever as a frozen ghost, because
    // TCP only reports a dead peer when someone writes into it and waits. The ws-level ping
    // is that write: a peer that misses two in a row is terminated, which fires the normal
    // 'close' path and cleans the roster. Observed before this existed: two zombie members
    // sat in the live roster through a 90-second soak.
    let alive = true;
    socket.on('pong', () => {
      alive = true;
    });
    const heartbeat = setInterval(() => {
      if (!alive) {
        socket.terminate();
        return;
      }
      alive = false;
      socket.ping();
    }, heartbeatIntervalMs);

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
      if (isPingMessage(parsed)) {
        // The clock-sync echo: the client's own timestamp back verbatim, plus this clock.
        // Distinct from the protocol-level heartbeat above — one keeps proxies and peers
        // honest, the other measures time.
        const pong: PongMessage = {
          type: 'pong',
          sentAtMs: parsed.sentAtMs,
          serverTimeMs: Date.now(),
        };
        send(member, pong);
        return;
      }
      if (isRecordWithType(parsed, 'event')) {
        handleEvent(member, parsed);
        return;
      }
      handleJoin(member, parsed);
    });

    socket.on('close', (code: number) => {
      clearInterval(heartbeat);
      // Vehicles first, while the member's last snapshot is still in the map: the seat
      // table captures a dead driver's final pose from it, and the promotion facts it
      // broadcasts skip this socket anyway — it is no longer OPEN.
      vehicles.onLeave(playerId);
      members.delete(playerId);
      combat.onLeave(playerId);
      // The Step-5 diagnostic for the live disconnect reports: code and connection age per
      // socket, so a proxy idle timeout shows up as 1006 at a suspiciously round age.
      const ageS = ((Date.now() - connectedAtMs) / 1000).toFixed(1);
      console.warn(`[relay] player ${String(playerId)} closed: code=${String(code)} ageS=${ageS}`);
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
    // The expiry, respawn and orphan sweeps ride the existing tick — no second timer.
    world.sweep();
    combat.sweep();
    vehicles.sweep();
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
