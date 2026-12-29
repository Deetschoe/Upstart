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
 *   3. **Chat text.** The same trust boundary at message length: `sanitiseChatText` bounds
 *      every line, the broadcast event is rebuilt around the bounded string, and a
 *      chat-specific rate limit answers its drops — see `handleChat`.
 *
 * Binary frames are snapshots, text frames are JSON control messages. WebSocket already
 * distinguishes the two, so there is no envelope byte and no discriminator field.
 */

import type { Server } from 'node:http';

import { decodeExpressionFrame, decodeSnapshot, encodeInstanceFrame } from '@upstart/net';
import type { AvatarAppearance, PlayerId, PlayerTransformSnapshot } from '@upstart/shared';
import {
  DEFAULT_INSTANCE_ID,
  NET_CHAT_RATE_LIMIT,
  NET_CHAT_RATE_WINDOW_MS,
  NET_EVENT_RATE_LIMIT_PER_S,
  NET_EXPRESSION_BYTE_LENGTH,
  NET_INSTANCE_CAP,
  NET_SCHEMA_VERSION,
  NET_SNAPSHOT_BYTE_LENGTH,
  NET_SNAPSHOT_RATE_HZ,
  WORLD_SENDER_ID,
  isAvatarAppearance,
  DIRECT_KIND,
  isChatEvent,
  isDirectEvent,
  isDirectLostEvent,
  isClientEventMessage,
  isJoinMessage,
  isPingMessage,
  isVoiceSignalMessage,
  sanitiseChatText,
  sanitisePlayerName,
} from '@upstart/shared';
import type {
  AckMessage,
  ChatEvent,
  ChatRefusedEvent,
  DirectEvent,
  DirectLostEvent,
  ErrorMessage,
  GameEvent,
  GameEventEnvelope,
  LeaveMessage,
  PongMessage,
  RosterMessage,
} from '@upstart/shared';
import type { RawData } from 'ws';

import type { Gate } from './gate.js';
import { WebSocket, WebSocketServer } from 'ws';
import { createCombatArbiter } from './combat.js';
import { createFriendRooms, roomInAddress } from './friend-rooms.js';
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
/** A join carrying an appearance that fails `isAvatarAppearance` — a broken or hostile client. */
export const RELAY_CLOSE_BAD_APPEARANCE = 4004;
/** A voice signal whose `from` is not the sender's own id — the impersonation attempt. */
export const RELAY_CLOSE_FORGED_SIGNAL = 4005;
export const RELAY_CLOSE_AFK = 4008;
export const RELAY_CLOSE_RATE_LIMIT = 4029;

/**
 * The largest legal client message is a voice signalling envelope — an SDP offer runs
 * 2–4 KB, capped at `NET_VOICE_MAX_PAYLOAD_BYTES` (8 KB) plus the JSON around it. 16 KB
 * bounds that with room to spare; `ws` closes anything larger before it is buffered,
 * which is the point: an unbounded frame is a memory bill an anonymous socket must not
 * be able to run up. Binary frames are still length-checked to exactly 30 or 11 bytes,
 * and chat/event envelopes are further bounded by their own validators.
 */
const MAX_PAYLOAD_BYTES = 16384;

/**
 * A member whose position has moved less than {@link AFK_MOVE_THRESHOLD_M} in this long is
 * closed with {@link RELAY_CLOSE_AFK}. Position, not message flow, is the signal: the
 * client sends 15 Hz forever, so socket liveness proves nothing about the human. Ten
 * minutes is long enough to eat lunch mid-brawl and short enough that an abandoned tab
 * does not hold a seat in a 30-cap instance all afternoon.
 */
const AFK_TIMEOUT_MS = 10 * 60_000;
const AFK_MOVE_THRESHOLD_M = 2;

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
  /** Validated on join. Null for a client that predates the field; renderers default it. */
  appearance: AvatarAppearance | null;
  /** The last snapshot this socket sent, already stamped with `playerId`. */
  snapshot: PlayerTransformSnapshot | null;
  tokens: number;
  windowStartedAtMs: number;
  /** The event sub-limit's bucket — see {@link NET_EVENT_RATE_LIMIT_PER_S}. */
  eventTokens: number;
  eventWindowStartedAtMs: number;
  /** The chat sub-limit's bucket — see {@link NET_CHAT_RATE_LIMIT}. */
  chatTokens: number;
  chatWindowStartedAtMs: number;
  /** The AFK reference: where this member last *was*, moved on any step past the 2 m
   * threshold. `null` until the first snapshot; the join itself starts the clock. */
  afkReference: { x: number; y: number; z: number } | null;
  afkSinceMs: number;
}

export interface Relay {
  /** Live member count, including sockets that have connected but not yet joined. */
  readonly size: () => number;
  readonly close: () => Promise<void>;
}

export interface RelayOptions {
  /** Other sites whose pages may open a room of friends here, as whole origins. */
  readonly allowedOrigins?: readonly string[];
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
   * death; production always takes the `@upstart/shared` constants.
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
  /**
   * Override for the AFK timeout. Exists for the relay tests, which cannot spend ten real
   * minutes watching a statue; production always takes {@link AFK_TIMEOUT_MS}.
   */
  readonly afkTimeoutMs?: number;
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
  const afkTimeoutMs = options.afkTimeoutMs ?? AFK_TIMEOUT_MS;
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
    // The catch-ups: every live world object, every shared car with its seats, and every
    // member's HP, in the same synchronous block as the ack, so no event can slot in
    // between them on the socket. The first join seeds the trash field and vehicle 1;
    // every join registers on the scoreboard.
    send(member, { ...world.onJoin(), vehicles: vehicles.onJoin() });
    send(member, combat.onJoin(member.playerId));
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
    // The AFK reference moves only on a real step: identical 15 Hz snapshots from an
    // abandoned tab never reset the clock, a 3 m stroll every few minutes always does.
    const { position } = snapshot;
    const reference = member.afkReference;
    const movedM =
      reference === null
        ? Number.POSITIVE_INFINITY
        : Math.hypot(position.x - reference.x, position.y - reference.y, position.z - reference.z);
    if (movedM > AFK_MOVE_THRESHOLD_M) {
      member.afkReference = { x: position.x, y: position.y, z: position.z };
      member.afkSinceMs = Date.now();
    }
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

  /** The chat sub-sub-limit: 3 lines per 5 s. Like the event limit it never closes, but
   * unlike it the drop is *answered* — see {@link handleChat} for why silence is worse. */
  const withinChatRateLimit = (member: Member): boolean => {
    const now = Date.now();
    if (now - member.chatWindowStartedAtMs >= NET_CHAT_RATE_WINDOW_MS) {
      member.chatTokens = NET_CHAT_RATE_LIMIT;
      member.chatWindowStartedAtMs = now;
    }
    member.chatTokens -= 1;
    return member.chatTokens >= 0;
  };

  /**
   * Chat is the one event whose payload is arbitrary attacker-controlled text bound for
   * everyone's log, so it is never blind-relayed: the text is re-bounded here with
   * `sanitiseChatText` — the name rule at chat's length — and the broadcast event is
   * **rebuilt** around the sanitised string, exactly as the envelope is rebuilt around the
   * socket's id. Over the chat rate the message is dropped and the sender alone gets a
   * `chat_refused`: a lost punch is a lost punch, but an eaten chat line reads as a bug.
   */
  const handleChat = (member: Member, event: ChatEvent | DirectEvent): void => {
    const text = sanitiseChatText(event.text);
    if (text === null) return;
    if (!withinChatRateLimit(member)) {
      const refused: ChatRefusedEvent = { kind: 'chat_refused' };
      send(member, stampFact(refused));
      return;
    }
    const stamped = (bounded: ChatEvent | DirectEvent): GameEventEnvelope => {
      const envelope: GameEventEnvelope = {
        type: 'event',
        seq: nextEventSeq,
        senderId: member.playerId,
        event: bounded,
      };
      nextEventSeq += 1;
      return envelope;
    };
    if (!isDirectEvent(event)) {
      broadcast(stamped({ kind: 'chat', text }));
      return;
    }
    // For one player: to them and back to the sender, and to nobody else. The name has to be
    // theirs still, because an id is given to somebody new as soon as its owner has left.
    const { to, name } = event;
    if (to === member.playerId) return;
    const target = members.get(to);
    if (target === undefined || target.name !== name) {
      const lost: DirectLostEvent = { kind: 'direct_lost' };
      send(member, stampFact(lost));
      return;
    }
    const envelope = stamped({ kind: 'direct', to, name, text });
    send(target, envelope);
    send(member, envelope);
  };

  const handleEvent = (member: Member, value: unknown): void => {
    // Only joined members may speak on the event channel — an anonymous socket has no
    // identity to stamp — and a malformed event is dropped, never a reason for a close.
    if (member.name === null || !isClientEventMessage(value)) return;
    if (!withinEventRateLimit(member)) return;
    if (isChatEvent(value.event) || isDirectEvent(value.event)) {
      handleChat(member, value.event);
      return;
    }
    // Meant for one player, and garbled, or an answer only a server gives: the broadcast at the
    // end is no place for either.
    if (value.event.kind === DIRECT_KIND || isDirectLostEvent(value.event)) return;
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
      appearance: null,
      snapshot: null,
      tokens: MAX_MESSAGES_PER_SECOND,
      windowStartedAtMs: Date.now(),
      eventTokens: eventRateLimitPerS,
      eventWindowStartedAtMs: Date.now(),
      chatTokens: NET_CHAT_RATE_LIMIT,
      chatWindowStartedAtMs: Date.now(),
      afkReference: null,
      afkSinceMs: Date.now(),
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
      if (handleVoiceSignal(member, parsed)) return;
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

  // A room of friends is asked for by address and shares nothing with the instance above but
  // the port: see `friend-room.ts`.
  const friends = createFriendRooms({ allowedOrigins: options.allowedOrigins ?? [] });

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
      socket.write('HTTP/1.1 401 Unauthorized\r\nWWW-Authenticate: Basic realm="Upstart"\r\n\r\n');
      socket.destroy();
      return;
    }
    if (roomInAddress(request.url) !== null) {
      friends.upgrade(request, socket, head);
      return;
    }
    sockets.handleUpgrade(request, socket, head, (ws) => sockets.emit('connection', ws, request));
  });

  const tick = setInterval(() => {
    // The expiry, respawn and orphan sweeps ride the existing tick — no second timer.
    world.sweep();
    combat.sweep();
    vehicles.sweep();
    // The AFK sweep: two number compares per member per tick. Anonymous sockets are
    // included — a connection that never joins still holds one of the 30 seats.
    const nowMs = Date.now();
    for (const member of members.values()) {
      if (nowMs - member.afkSinceMs < afkTimeoutMs) continue;
      reject(member, RELAY_CLOSE_AFK, 'Disconnected for inactivity — reload to rejoin.');
    }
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
      await friends.close();
      await new Promise<void>((resolve) => sockets.close(() => resolve()));
    },
  };
}
