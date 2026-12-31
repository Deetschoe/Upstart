/**
 * The browser half of the relay protocol.
 *
 * A native `WebSocket`, no dependency, no framework. WebSocket already distinguishes TEXT
 * from BINARY, so the branch on `typeof event.data === 'string'` is the whole protocol
 * demultiplexer: text is a JSON control message, binary is an instance frame.
 *
 * Three decisions worth stating, because each of them is a place the obvious thing is wrong:
 *
 * - **The caller drives the send cadence.** {@link RelayClient.maybeSend} rate-limits
 *   internally and is meant to be called from the frame loop the engine already runs. A
 *   `setInterval` inside this file would be a second clock to keep, a second thing to leak on
 *   teardown, and it would keep ticking in a backgrounded tab where the frame loop correctly
 *   stops. {@link RelayClient.send} is the unconditional escape hatch for a caller with its
 *   own schedule. (The one interval this file does own — the 5 s clock-sync ping — is the
 *   exception that proves the rule: it *must* keep ticking in a backgrounded tab, because the
 *   clock drifts whether or not frames are being drawn, and it is cleared on close.)
 * - **Our own echo is dropped.** The relay fans our snapshot back to us; feeding it into the
 *   interpolation buffer would render the local character 100+ ms behind its own input. The
 *   local character is driven by local input, always. Event echoes are the opposite and are
 *   delivered on purpose: applying your own event when the relay's ordering says so is the
 *   consistency model.
 * - **This object is one connection.** Reconnection lives in the shell, which is what keeps
 *   these tests simple: a drop surfaces through {@link RelayClient.onError} with the close
 *   code, and the shell decides whether that code is worth retrying. A schema mismatch or a
 *   rejected name still rejects the connect promise outright, never hides behind a spinner.
 *
 * Every inbound control message is checked with the guard from `@upstart/shared` before it is
 * used. The relay is ours, but this is still a network boundary, and a guard costs nothing.
 */

import {
  KEEPALIVE_REPLY,
  KEEPALIVE_REQUEST,
  NET_EXPRESSION_KEEPALIVE_MS,
  NET_EXPRESSION_RATE_HZ,
  NET_SCHEMA_VERSION,
  NET_SNAPSHOT_BYTE_LENGTH,
  NET_SNAPSHOT_RATE_HZ,
  RENEW_ROOM_MESSAGE,
  isAckMessage,
  isCombatMessage,
  isErrorMessage,
  isGameEventEnvelope,
  isLeaveMessage,
  isPongMessage,
  isPresenceMessage,
  isRoomMessage,
  isSeatsMessage,
  isRosterMessage,
  isVoiceSignalMessage,
  isWorldMessage,
} from '@upstart/shared';
import type {
  AvatarAppearance,
  ClientEventMessage,
  CombatMessage,
  ExpressionFrame,
  ExpressionValues,
  FriendRide,
  GameEvent,
  GameEventEnvelope,
  InstanceId,
  JoinMessage,
  PingMessage,
  PlainLook,
  PlayerId,
  PlayerTransformSnapshot,
  PresenceMessage,
  SeatAsk,
  SeatsMessage,
  RoomMessage,
  RosterEntry,
  VoiceSignalMessage,
  VoiceSignalType,
  WorldMessage,
} from '@upstart/shared';

import { CLOCK_SYNC_PING_INTERVAL_MS, createClockSync } from './clock-sync.js';
import { decodeInstanceFrame, encodeSnapshot } from './codec.js';
import { decodeExpressionFrame, encodeExpressionFrame, expressionChanged } from './expression.js';
import { createInterpolationBuffer } from './interpolation.js';
import type { InterpolatedTransform } from './interpolation.js';
import { createQuietSender } from './quiet.js';

/**
 * One frame of local player state. Everything the wire carries that the caller owns.
 *
 * `drunk` and `airborne` default to `false` when omitted — the documented-default rule
 * from `version.ts`, so a caller predating the state bitfield broadcasts sober and
 * grounded rather than failing to compile.
 */
export type LocalPlayerSnapshot = Pick<
  PlayerTransformSnapshot,
  'position' | 'rotation' | 'velocity' | 'state' | 'vehicleId'
> & {
  readonly drunk?: boolean;
  readonly airborne?: boolean;
};

/** One remote avatar, ready to draw. `fade` of 0 means do not draw it at all. */
export interface RemotePlayerTransform extends InterpolatedTransform {
  readonly playerId: PlayerId;
  /** The sanitised roster name. Render it with `textContent`, never `innerHTML`. */
  readonly name: string;
}

export type RosterListener = (players: readonly RosterEntry[]) => void;
export type LeaveListener = (playerId: PlayerId) => void;
/** `reason` is prose meant for the player; `code` is the WebSocket close code. */
export type RelayErrorListener = (reason: string, code: number) => void;
export type ExpressionListener = (frame: ExpressionFrame) => void;
export type VoiceSignalListener = (message: VoiceSignalMessage) => void;
/**
 * A decoded remote snapshot, velocity and state intact. Timestamps are the **relay's**
 * clock: a listener keeping its own buffer must interpolate against a relay-clock
 * timeline, converting a local reading with {@link RelayClient.clockOffsetMs}.
 */
export type SnapshotListener = (snapshot: PlayerTransformSnapshot) => void;
/** A server-sequenced event. Delivered in `seq` order, own echoes included. */
export type GameEventListener = (envelope: GameEventEnvelope) => void;
/** The world catch-up the relay sends right after the `ack`. */
export type WorldListener = (message: WorldMessage) => void;
/** The combat catch-up — every member's HP — sent in the same block as the `ack`. */
export type CombatListener = (message: CombatMessage) => void;

export interface RelayClient {
  /** Assigned by the relay and stamped onto everything we send. Stable for the connection. */
  readonly playerId: PlayerId;
  readonly instanceId: InstanceId;
  /** The *sanitised* name, echoed by the relay — what everyone else sees, not what we typed. */
  readonly name: string;
  /** The current roster, ours included. Replaced wholesale on every join and leave. */
  readonly roster: readonly RosterEntry[];
  /**
   * `relayClockMs − performance.now()`: add it to a local reading to get the relay's
   * clock, which is the clock every snapshot's `serverTimeMs` is stamped on. Seeded from
   * the join `ack`, then refined from `ping` round trips and slewed — never stepped — so
   * a caller may read it every frame without remote avatars jumping.
   */
  readonly clockOffsetMs: number;
  /** Round-trip time of the newest clock ping, or `null` before the first pong. */
  readonly rttMs: number | null;
  /** Encode and send one 30-byte snapshot now, ignoring the rate limit. */
  send(snapshot: LocalPlayerSnapshot): void;
  /**
   * Send at most {@link NET_SNAPSHOT_RATE_HZ} times a second. Call it every frame with the
   * same `performance.now()` the frame loop already has; returns whether it sent.
   */
  maybeSend(snapshot: LocalPlayerSnapshot, nowMs: number): boolean;
  /**
   * Every remote player we have data for, interpolated to `nowMs` — a local
   * `performance.now()` reading, converted to the relay's clock internally. Never includes us.
   */
  sample(nowMs: number): readonly RemotePlayerTransform[];
  /**
   * Send one expression frame if it is due: change-gated against the last send, capped at
   * {@link NET_EXPRESSION_RATE_HZ}, with a 1 Hz keepalive so a new arrival is not looking
   * at a blank face. Call it every frame, like {@link maybeSend}; returns whether it sent.
   */
  maybeSendExpression(values: ExpressionValues, nowMs: number): boolean;
  /**
   * Send a voice signalling message to one other player. `from` is stamped with our own
   * id — the relay verifies it against the socket, so there is no value in letting a
   * caller supply it.
   */
  sendVoiceSignal(type: VoiceSignalType, to: PlayerId, payload: string): void;
  onRoster(listener: RosterListener): void;
  onLeave(listener: LeaveListener): void;
  /** Remote expression frames, already decoded. Never fires for our own id. */
  onExpression(listener: ExpressionListener): void;
  /** Voice offers, answers and ICE candidates addressed to us. */
  onVoiceSignal(listener: VoiceSignalListener): void;
  /** Fires on a relay `error` message and on any close we did not ask for. */
  onError(listener: RelayErrorListener): void;
  /**
   * Fires once per decoded remote snapshot, before it enters this client's own buffer —
   * velocity and state intact, relay-clock timestamps intact. Never fires for our own
   * echo. A caller consuming these does not need {@link sample} at all.
   */
  onSnapshot(listener: SnapshotListener): void;
  /** Queue a gameplay event. The relay assigns `seq` and stamps our id; see the echo note. */
  sendEvent(event: GameEvent): void;
  /**
   * Fires for every server-sequenced event, our own included, in strictly increasing
   * `seq` order. Anything out of order or duplicated is dropped defensively — TCP should
   * make that impossible, and "should" is not a consistency model.
   */
  onEvent(listener: GameEventListener): void;
  /**
   * Fires with the relay's world catch-up. It arrives on the heels of the `ack` — often
   * before the caller has had a turn of the event loop to subscribe — so the newest
   * message is kept and replayed to a listener that registers after the fact. That
   * removes an ordering footgun rather than papering over one: the catch-up is a
   * snapshot, and the latest snapshot is the only one worth having.
   */
  onWorld(listener: WorldListener): void;
  /**
   * Fires with the relay's combat catch-up — see {@link onWorld} for the replay rule,
   * which applies identically: the newest message is kept and handed to a late listener.
   */
  onCombat(listener: CombatListener): void;
  /** In a room of friends: what the others see of us has changed. */
  sendPresence(presence: Omit<PresenceMessage, 'type' | 'playerId'>): void;
  onPresence(listener: (presence: PresenceMessage) => void): void;
  /** The code to share from now on, and who may change it. Replayed to a late listener. */
  onRoom(listener: (room: RoomMessage) => void): void;
  /** Takes the link back. Only the host is listened to. */
  renewRoom(): void;
  /** In a room of friends: a seat in a car. What came of it is in {@link onSeats}. */
  sendSeat(ask: SeatAsk): void;
  /** Who sits in which car. Called at once with the last of it. A room without this never does. */
  onSeats(listener: (seats: SeatsMessage) => void): void;
  /** How far the nearest friend is, for {@link maybeSend} to be quieter from afar. */
  setNearestFriend(distanceM: number | null): void;
  close(): void;
}

export interface RelayConnectOptions {
  /** `wss://host/ws` in production; the relay answers `/ws` and nothing else. */
  readonly url: string;
  readonly name: string;
  /** Sent once in `join` and echoed to everyone in the roster. Omitted → relay default. */
  readonly appearance?: AvatarAppearance;
  /**
   * The instance we expect to land in. The alpha ships exactly one, so this is not on the
   * wire — it is checked against the `ack` and a mismatch fails the handshake rather than
   * quietly putting the player in someone else's city.
   */
  readonly instanceId?: InstanceId;
  /** Set to join a room of friends, which is quieter about everything: see `quiet.ts`. */
  readonly friends?: FriendsOptions;
}

export interface FriendsOptions {
  /** The whole code. Only the first half of it belongs in `url`. */
  readonly room: string;
  readonly session: string;
  readonly look: PlainLook;
  readonly ride: FriendRide | null;
}

/** The relay said no before we were ever in, and with which of its codes. */
export class RelayRefusal extends Error {
  readonly code: number;

  constructor(reason: string, code: number) {
    super(reason);
    this.name = 'RelayRefusal';
    this.code = code;
  }
}

/** What a socket that has gone deaf is reported as. The browser's own word for it. */
const LOST_CODE = 1006;
/** Under half of what the shortest-tempered proxy puts up with. */
const KEEPALIVE_EVERY_MS = 25_000;
/** Two unanswered and nobody is there, whatever the socket believes. */
const MOST_UNANSWERED = 2;
/** A handshake is one round trip. A relay that has run out of its day may never answer. */
const ACK_WITHIN_MS = 10_000;
/** Enough to find a quick round trip among them, then only against drift. */
const PINGS_AT_MS = Object.freeze([0, 350, 700]);
const FRIEND_PING_EVERY_MS = 30_000;

const SEND_INTERVAL_MS = 1000 / NET_SNAPSHOT_RATE_HZ;
const EXPRESSION_SEND_INTERVAL_MS = 1000 / NET_EXPRESSION_RATE_HZ;

/**
 * Open a socket, join, and resolve once the relay has acked with our id.
 *
 * The promise is the handshake: it resolves with a client whose `playerId` is already
 * resolved, or rejects if the relay refuses us — a schema mismatch, a rejected name, a full
 * instance or a socket that never opened. Callers never poll for an id.
 */
export function connectRelay(options: RelayConnectOptions): Promise<RelayClient> {
  const socket = new WebSocket(options.url);
  socket.binaryType = 'arraybuffer';

  const buffer = createInterpolationBuffer({ restful: options.friends !== undefined });
  const rosterListeners: RosterListener[] = [];
  const leaveListeners: LeaveListener[] = [];
  const errorListeners: RelayErrorListener[] = [];
  const expressionListeners: ExpressionListener[] = [];
  const voiceListeners: VoiceSignalListener[] = [];
  const snapshotListeners: SnapshotListener[] = [];
  const eventListeners: GameEventListener[] = [];
  const worldListeners: WorldListener[] = [];
  const combatListeners: CombatListener[] = [];
  /** The newest catch-ups, for listeners that subscribe after they arrived. */
  let lastWorld: WorldMessage | null = null;
  let lastCombat: CombatMessage | null = null;

  // One buffer for the life of the connection: `send` is synchronous and copies, so there is
  // no reason to allocate 15 of these a second.
  const outgoing = new DataView(new ArrayBuffer(NET_SNAPSHOT_BYTE_LENGTH));

  let localPlayerId: PlayerId | null = null;
  let instanceId: InstanceId = 0;
  let sanitisedName = options.name;
  let roster: readonly RosterEntry[] = [];
  /**
   * The relay-clock offset. Seeded from the `ack` — short by the join's one-way latency,
   * which is the safe direction (more interpolation, never extrapolation) — then measured
   * properly from `ping` round trips and slewed toward the min-RTT estimate. See
   * `clock-sync.ts` for why the minimum-RTT sample wins and why a step is forbidden.
   */
  const clock = createClockSync();
  /** Highest event `seq` delivered, for the defensive ordering guarantee of `onEvent`. */
  let lastEventSeq = 0;
  let nextSendAtMs = Number.NEGATIVE_INFINITY;
  /** The last expression actually sent, for the change gate, and when it went out. */
  let lastExpression: ExpressionValues | null = null;
  let lastExpressionSentAtMs = Number.NEGATIVE_INFINITY;
  let closedByCaller = false;
  /** For the close diagnostic: how long the connection lived, in local clock terms. */
  let openedAtMs: number | null = null;
  /** The relay sends `error` immediately before closing, so the close reports the real cause. */
  let pendingErrorReason: string | null = null;
  let pingTimer: ReturnType<typeof setInterval> | null = null;

  const { friends } = options;
  const seatsListeners: ((seats: SeatsMessage) => void)[] = [];
  let lastSeats: SeatsMessage | null = null;
  const presenceListeners: ((presence: PresenceMessage) => void)[] = [];
  const roomListeners: ((room: RoomMessage) => void)[] = [];
  let lastRoom: RoomMessage | null = null;
  let nearestFriendM: number | null = null;
  let unanswered = 0;
  let isLost = false;
  let keepaliveTimer: ReturnType<typeof setInterval> | null = null;
  const quiet = createQuietSender({
    company: () => Math.max(0, roster.length - 1),
    nearestM: () => nearestFriendM,
  });

  const sendText = (message: object): void => {
    if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
  };

  const send = (snapshot: LocalPlayerSnapshot): void => {
    if (socket.readyState !== WebSocket.OPEN) return;
    encodeSnapshot(outgoing, 0, {
      ...snapshot,
      drunk: snapshot.drunk ?? false,
      airborne: snapshot.airborne ?? false,
      schemaVersion: NET_SCHEMA_VERSION,
      // The relay overwrites both of these — it stamps the socket's id and the tick's time —
      // so they are written to satisfy the type, not to be believed. Overriding them after
      // the spread means a caller who hands us a whole `PlayerTransformSnapshot` cannot
      // accidentally claim someone else's id either.
      playerId: localPlayerId ?? 0,
      serverTimeMs: 0,
    });
    socket.send(outgoing.buffer);
  };

  const client: RelayClient = {
    get playerId(): PlayerId {
      return localPlayerId ?? 0;
    },
    get instanceId(): InstanceId {
      return instanceId;
    },
    get name(): string {
      return sanitisedName;
    },
    get roster(): readonly RosterEntry[] {
      return roster;
    },
    get clockOffsetMs(): number {
      return clock.offsetMsAt(performance.now());
    },
    get rttMs(): number | null {
      return clock.rttMs;
    },
    send,
    maybeSend: (snapshot, nowMs) => {
      if (friends !== undefined) {
        const next = socket.readyState === WebSocket.OPEN ? quiet.next(snapshot, nowMs) : null;
        if (next !== null) send(next);
        return next !== null;
      }
      if (nowMs < nextSendAtMs) return false;
      send(snapshot);
      // Advance by a whole interval from the *scheduled* time, not from now, so a 60 Hz caller
      // averages exactly 15 Hz instead of drifting to 12. A tab that stalled resyncs rather
      // than firing a catch-up burst into the relay's rate limiter.
      nextSendAtMs += SEND_INTERVAL_MS;
      if (nextSendAtMs < nowMs) nextSendAtMs = nowMs + SEND_INTERVAL_MS;
      return true;
    },
    sample: (nowMs) => {
      const serverNowMs = nowMs + clock.offsetMsAt(nowMs);
      const remotes: RemotePlayerTransform[] = [];
      for (const entry of roster) {
        if (entry.playerId === localPlayerId) continue;
        const transform = buffer.sample(entry.playerId, serverNowMs);
        if (transform === null) continue;
        remotes.push({ playerId: entry.playerId, name: entry.name, ...transform });
      }
      return remotes;
    },
    maybeSendExpression: (values, nowMs) => {
      if (socket.readyState !== WebSocket.OPEN || localPlayerId === null) return false;
      if (friends !== undefined && roster.length < 2) return false;
      const rateDue = nowMs - lastExpressionSentAtMs >= EXPRESSION_SEND_INTERVAL_MS;
      if (!rateDue) return false;
      const keepaliveDue =
        friends === undefined && nowMs - lastExpressionSentAtMs >= NET_EXPRESSION_KEEPALIVE_MS;
      if (!keepaliveDue && !expressionChanged(lastExpression, values)) return false;
      socket.send(encodeExpressionFrame(localPlayerId, values));
      lastExpression = { ...values };
      lastExpressionSentAtMs = nowMs;
      return true;
    },
    sendVoiceSignal: (type, to, payload) => {
      if (socket.readyState !== WebSocket.OPEN || localPlayerId === null) return;
      const message: VoiceSignalMessage = { type, from: localPlayerId, to, payload };
      socket.send(JSON.stringify(message));
    },
    onRoster: (listener) => void rosterListeners.push(listener),
    onLeave: (listener) => void leaveListeners.push(listener),
    onExpression: (listener) => void expressionListeners.push(listener),
    onVoiceSignal: (listener) => void voiceListeners.push(listener),
    onError: (listener) => void errorListeners.push(listener),
    onSnapshot: (listener) => void snapshotListeners.push(listener),
    sendEvent: (event) => {
      if (socket.readyState !== WebSocket.OPEN) return;
      const message: ClientEventMessage = { type: 'event', event };
      socket.send(JSON.stringify(message));
    },
    onEvent: (listener) => void eventListeners.push(listener),
    onWorld: (listener) => {
      worldListeners.push(listener);
      if (lastWorld !== null) listener(lastWorld);
    },
    onCombat: (listener) => {
      combatListeners.push(listener);
      if (lastCombat !== null) listener(lastCombat);
    },
    sendPresence: (presence) => sendText({ type: 'presence', ...presence }),
    sendSeat: (ask) => sendText({ type: 'seat', ...ask }),
    onSeats: (listener) => {
      seatsListeners.push(listener);
      if (lastSeats !== null) listener(lastSeats);
    },
    onPresence: (listener) => void presenceListeners.push(listener),
    onRoom: (listener) => {
      roomListeners.push(listener);
      if (lastRoom !== null) listener(lastRoom);
    },
    renewRoom: () => sendText(RENEW_ROOM_MESSAGE),
    setNearestFriend: (distanceM) => {
      nearestFriendM = distanceM;
    },
    close: () => {
      closedByCaller = true;
      socket.close();
    },
  };

  const reportError = (reason: string, code: number): void => {
    for (const listener of errorListeners) listener(reason, code);
  };

  const handleFrame = (frame: ArrayBuffer): void => {
    // Frames start arriving the moment the socket opens, before we know which player we are.
    if (localPlayerId === null) return;

    // The second frame type, discriminated by its length and leading type byte — a legal
    // instance frame is 10 + 30n bytes and can never be 11 (net-expression.ts).
    const expression = decodeExpressionFrame(frame);
    if (expression !== null) {
      if (expression.playerId === localPlayerId) return;
      for (const listener of expressionListeners) listener(expression);
      return;
    }

    const instance = decodeInstanceFrame(frame);
    // Truncated, oversized or garbage bytes. Dropping the frame costs one tick of smoothness.
    if (instance === null) return;
    for (const player of instance.players) {
      if (player.playerId === localPlayerId) continue;
      // Listeners first, before our own buffer, so a caller replacing `sample()` with its
      // own interpolation sees exactly what the wire carried — velocity and state included.
      for (const listener of snapshotListeners) listener(player);
      buffer.push(player);
    }
  };

  const sendPing = (): void => {
    if (socket.readyState !== WebSocket.OPEN) return;
    const ping: PingMessage = { type: 'ping', sentAtMs: performance.now() };
    socket.send(JSON.stringify(ping));
  };

  /** The clock only matters to somebody who is watching somebody else. */
  const setTheClock = (): void => {
    const isAlone = roster.length < 2;
    if (isAlone === (pingTimer === null)) return;
    if (pingTimer !== null) {
      clearInterval(pingTimer);
      pingTimer = null;
      return;
    }
    for (const atMs of PINGS_AT_MS) setTimeout(sendPing, atMs);
    pingTimer = setInterval(sendPing, FRIEND_PING_EVERY_MS);
  };

  return new Promise<RelayClient>((resolve, reject) => {
    let settled = false;

    /** Over, whether or not the socket has noticed. */
    const lose = (reason: string): void => {
      if (isLost || closedByCaller) return;
      isLost = true;
      stopTimers();
      socket.close();
      if (settled) {
        reportError(reason, LOST_CODE);
        return;
      }
      settled = true;
      reject(new RelayRefusal(reason, LOST_CODE));
    };
    const ackTimer =
      friends === undefined ? null : setTimeout(() => lose('No answer.'), ACK_WITHIN_MS);

    const stopTimers = (): void => {
      if (ackTimer !== null) clearTimeout(ackTimer);
      if (pingTimer !== null) clearInterval(pingTimer);
      if (keepaliveTimer !== null) clearInterval(keepaliveTimer);
      pingTimer = null;
      keepaliveTimer = null;
    };
    const keepAlive = (): void => {
      if (unanswered >= MOST_UNANSWERED) {
        lose('No answer.');
        return;
      }
      unanswered += 1;
      if (socket.readyState === WebSocket.OPEN) socket.send(KEEPALIVE_REQUEST);
    };

    const handleControl = (raw: string): void => {
      let parsed: unknown;
      try {
        parsed = JSON.parse(raw);
      } catch {
        // Malformed JSON on a socket we do not control is not worth tearing the game down for.
        return;
      }

      if (isAckMessage(parsed)) {
        // A second ack cannot happen — the relay ignores a repeat join — and re-resolving an
        // identity mid-session would silently orphan every buffered remote.
        if (localPlayerId !== null) return;
        if (options.instanceId !== undefined && parsed.instanceId !== options.instanceId) {
          reject(
            new Error(`Joined instance ${parsed.instanceId}, expected ${options.instanceId}.`),
          );
          settled = true;
          closedByCaller = true;
          socket.close();
          return;
        }
        clock.seed(parsed.serverTimeMs - performance.now());
        instanceId = parsed.instanceId;
        sanitisedName = parsed.name;
        localPlayerId = parsed.playerId;
        settled = true;
        if (friends !== undefined) {
          if (ackTimer !== null) clearTimeout(ackTimer);
          keepaliveTimer = setInterval(keepAlive, KEEPALIVE_EVERY_MS);
          resolve(client);
          return;
        }
        // The measured clock starts now: one ping straight away so the biased seed is
        // replaced within a round trip, then one every 5 s against drift. ~20 B/s.
        sendPing();
        pingTimer = setInterval(sendPing, CLOCK_SYNC_PING_INTERVAL_MS);
        resolve(client);
        return;
      }

      if (isPongMessage(parsed)) {
        clock.addSample({
          sentAtMs: parsed.sentAtMs,
          serverTimeMs: parsed.serverTimeMs,
          receivedAtMs: performance.now(),
        });
        return;
      }

      if (isGameEventEnvelope(parsed)) {
        // `seq` must strictly increase. TCP already guarantees it; this guard is what makes
        // the guarantee local rather than an assumption about the transport.
        if (parsed.seq <= lastEventSeq) return;
        lastEventSeq = parsed.seq;
        for (const listener of eventListeners) listener(parsed);
        return;
      }

      if (isWorldMessage(parsed)) {
        lastWorld = parsed;
        for (const listener of worldListeners) listener(parsed);
        return;
      }

      if (isCombatMessage(parsed)) {
        lastCombat = parsed;
        for (const listener of combatListeners) listener(parsed);
        return;
      }

      if (isPresenceMessage(parsed)) {
        if (parsed.playerId === localPlayerId) return;
        for (const listener of presenceListeners) listener(parsed);
        return;
      }

      if (isSeatsMessage(parsed)) {
        lastSeats = parsed;
        for (const listener of seatsListeners) listener(parsed);
        return;
      }

      if (isRoomMessage(parsed)) {
        lastRoom = parsed;
        for (const listener of roomListeners) listener(parsed);
        return;
      }

      if (isRosterMessage(parsed)) {
        const known = new Set(roster.map((entry) => entry.playerId));
        roster = parsed.players;
        if (friends !== undefined) {
          setTheClock();
          // Whoever has just come has not seen where we stand, and we may stand here all day.
          if (roster.some((entry) => !known.has(entry.playerId))) quiet.greet();
        }
        for (const listener of rosterListeners) listener(roster);
        return;
      }

      if (isLeaveMessage(parsed)) {
        // Ids are reused. Without this, the next occupant of the id gets slerped in from the
        // previous player's last pose — an avatar sliding across the Mission on arrival.
        buffer.forget(parsed.playerId);
        for (const listener of leaveListeners) listener(parsed.playerId);
        return;
      }

      if (isVoiceSignalMessage(parsed)) {
        // The relay only forwards signals addressed to us with a verified `from`, but this
        // is still a network boundary: a signal claiming to be from ourselves is dropped.
        if (parsed.from === localPlayerId) return;
        for (const listener of voiceListeners) listener(parsed);
        return;
      }

      // The relay sends `error` immediately before closing, so the close event is where this
      // reaches the caller — with the close code attached, which is the half that says
      // whether to tell the player to reload, to wait, or to pick another name.
      if (isErrorMessage(parsed)) pendingErrorReason = parsed.reason;
    };

    socket.addEventListener('message', (event: MessageEvent<unknown>) => {
      if (isLost) return;
      unanswered = 0;
      if (event.data === KEEPALIVE_REPLY) return;
      if (typeof event.data === 'string') {
        handleControl(event.data);
        return;
      }
      if (event.data instanceof ArrayBuffer) handleFrame(event.data);
    });

    socket.addEventListener('open', () => {
      openedAtMs = performance.now();
      const join: JoinMessage = {
        type: 'join',
        name: options.name,
        schemaVersion: NET_SCHEMA_VERSION,
        ...(options.appearance === undefined ? {} : { appearance: options.appearance }),
        ...(friends === undefined
          ? {}
          : {
              room: friends.room,
              session: friends.session,
              look: friends.look,
              ...(friends.ride === null ? {} : { ride: friends.ride }),
            }),
      };
      socket.send(JSON.stringify(join));
    });

    socket.addEventListener('close', (event: CloseEvent) => {
      stopTimers();
      if (isLost) return;
      const reason = pendingErrorReason ?? event.reason;
      if (!closedByCaller) {
        // The Step-5 diagnostic for the live disconnect reports: every unrequested close,
        // with the code, the honesty flag and the connection age — a 1006 at a suspiciously
        // round age is the signature of a proxy idle timeout.
        const ageS = openedAtMs === null ? 0 : (performance.now() - openedAtMs) / 1000;
        console.warn(
          `[upstart/net] socket closed: code=${String(event.code)} wasClean=${String(
            event.wasClean,
          )} ageS=${ageS.toFixed(1)} reason=${JSON.stringify(reason)}`,
        );
      }
      if (!settled) {
        settled = true;
        const refusal = reason.length > 0 ? reason : 'The relay closed the connection.';
        reject(new RelayRefusal(refusal, event.code));
        return;
      }
      if (closedByCaller) return;
      reportError(reason.length > 0 ? reason : 'The connection to the relay was lost.', event.code);
    });
  });
}
