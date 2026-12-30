/**
 * One room of friends, and nothing about where it runs.
 *
 * The Node relay and the Cloudflare adapter both put their sockets in front of this file, so
 * what a room does cannot differ between a laptop and the internet. It keeps no timer: whatever
 * arrives is passed on at once, and between two messages there is nothing here to stay awake
 * for, which is what lets a room on Cloudflare sleep with its friends still connected.
 *
 * It is not the Mission. Nobody is seated on a spawn ring, no car and no litter is put out,
 * nothing can hurt anybody and no fact about the city is kept: each friend plays in their own
 * San Francisco, and the room only tells them where the others are, who they are, and what they
 * sit in. An event off the short list below goes nowhere.
 *
 * Do not import anything of Node, or anything that does, from here.
 */

import { decodeExpressionFrame, decodeSnapshot, encodeInstanceFrame } from '@upstart/net';
import {
  FRIEND_ROOM_CAPACITY,
  KEEPALIVE_REPLY,
  KEEPALIVE_REQUEST,
  NET_CHAT_RATE_LIMIT,
  NET_CHAT_RATE_WINDOW_MS,
  NET_EVENT_RATE_LIMIT_PER_S,
  NET_EXPRESSION_BYTE_LENGTH,
  NET_SCHEMA_VERSION,
  NET_SNAPSHOT_BYTE_LENGTH,
  ROOM_CLOSE,
  distinctName,
  friendName,
  isChatEvent,
  isClientEventMessage,
  isDirectEvent,
  isJoinMessage,
  isPingMessage,
  isPresenceMessage,
  isRenewRoomMessage,
  isHornEvent,
  isSwingEvent,
  isVoiceSignalMessage,
  parseRoomCode,
  rollRoomKey,
  sanitiseChatText,
  type ChatEvent,
  type DirectEvent,
  type FillRandom,
  type FriendRide,
  type GameEvent,
  type PlainLook,
  type PlayerId,
  type RosterEntry,
  type HornEvent,
  type SwingEvent,
} from '@upstart/shared';

/** The only instance there is in a room: the byte is on the wire and has to say something. */
const INSTANCE_ID = 1;
/** Four times what somebody driving sends. */
const MAX_STEPS_PER_S = 60;
/**
 * Turning the microphone on beside seven friends sends each of them an offer and a dozen or so
 * addresses in the same moment, more with a second network. Words have their own lower limits.
 */
const MAX_TEXTS_PER_S = 240;
/** The largest honest message is a voice offer. Anything beyond that is not a game. */
export const MAX_MESSAGE_BYTES = 12_288;
/** A socket that has not said who it is by now is not a friend finding the button. */
export const JOIN_WITHIN_MS = 10_000;
/** Every friend says something at least this often, asleep or not. See `KEEPALIVE_REQUEST`. */
export const SILENT_AFTER_MS = 75_000;
const SWEEP_EVERY_MS = 10_000;

/** Three rooms' worth of people changing their minds. More unknown sockets than this is a crowd. */
export const MOST_CONNECTIONS = FRIEND_ROOM_CAPACITY * 3;

/**
 * Whether a page from `origin` may open a socket to `host`.
 *
 * A browser always says which page is asking and cannot be made to lie about it, so this keeps
 * somebody else's site from using this relay with its visitors' connections. A program can say
 * what it likes, which is what the key is for.
 */
export function isAllowedOrigin(
  origin: string | null,
  host: string | null,
  allowed: readonly string[],
): boolean {
  if (origin === null) return false;
  if (allowed.includes(origin)) return true;
  try {
    return host !== null && new URL(origin).host === host;
  } catch {
    return false;
  }
}

/** What a host has to be able to do with a connection. */
export interface RoomSocket {
  send(data: string | ArrayBuffer): void;
  close(code: number, reason: string): void;
  /** Remembers this through a sleep, for a host that has them. */
  save?(state: SavedFriend): void;
  /** When it last said anything, where the host knows better than the room does. */
  heardAtMs?(): number | null;
}

/** Everything about a friend that cannot be asked for again. */
export interface SavedFriend {
  readonly playerId: PlayerId;
  readonly name: string;
  readonly session: string | null;
  readonly joinedAtMs: number;
  readonly key: string;
  readonly look: PlainLook | null;
  readonly ride: FriendRide | null;
}

export interface FriendRoomOptions {
  readonly id: string;
  /** A key the host remembers from before, or `null` when any key opens the empty room. */
  readonly key: string | null;
  readonly fill: FillRandom;
  /** The key was rolled: whoever comes next needs this one, even if everybody leaves first. */
  onRolled(key: string): void;
  readonly now?: () => number;
}

export interface FriendGuest {
  message(data: string | ArrayBuffer): void;
  /** The connection is gone, whichever end closed it. */
  closed(): void;
  /** Called once, {@link JOIN_WITHIN_MS} after it opened. */
  expire(): void;
}

export interface FriendRoom {
  /** Friends who have said who they are. */
  readonly size: number;
  /** All the sockets, including ones that have not. */
  readonly connections: number;
  connect(socket: RoomSocket): FriendGuest;
  /** Takes somebody back who was here before the room slept. */
  adopt(socket: RoomSocket, saved: SavedFriend): FriendGuest;
}

interface Limit {
  allows(): boolean;
}

interface Guest extends FriendGuest {
  readonly socket: RoomSocket;
  friend: SavedFriend | null;
  heardAtMs: number;
}

export function createFriendRoom(options: FriendRoomOptions): FriendRoom {
  const { id, fill, onRolled } = options;
  const now = options.now ?? Date.now;
  const guests = new Set<Guest>();
  let key = options.key;
  let seq = 0;
  let sweptAtMs = -Infinity;

  function limit(most: number, windowMs: number): Limit {
    let startedAtMs = -Infinity;
    let left = most;
    return {
      allows(): boolean {
        if (now() - startedAtMs >= windowMs) {
          startedAtMs = now();
          left = most;
        }
        left -= 1;
        return left >= 0;
      },
    };
  }

  const inside = (): { readonly guest: Guest; readonly friend: SavedFriend }[] =>
    [...guests]
      .flatMap((guest) => (guest.friend === null ? [] : [{ guest, friend: guest.friend }]))
      .sort(
        (a, b) =>
          a.friend.joinedAtMs - b.friend.joinedAtMs || a.friend.playerId - b.friend.playerId,
      );

  const tell = (guest: Guest, message: object): void => guest.socket.send(JSON.stringify(message));

  function others(guest: Guest, data: string | ArrayBuffer): void {
    for (const other of guests) {
      if (other !== guest && other.friend !== null) other.socket.send(data);
    }
  }

  function tellRoster(): void {
    const players = inside().map(({ friend }): RosterEntry => ({
      playerId: friend.playerId,
      name: friend.name,
      ...(friend.look === null ? {} : { look: friend.look }),
      ...(friend.ride === null ? {} : { ride: friend.ride }),
    }));
    const roster = JSON.stringify({ type: 'roster', players });
    for (const { guest } of inside()) guest.socket.send(roster);
  }

  function tellRoom(): void {
    const friends = inside();
    const hostId = friends[0]?.friend.playerId;
    if (hostId === undefined || key === null) return;
    const room = JSON.stringify({ type: 'room', code: `${id}${key}`, hostId });
    for (const { guest } of friends) guest.socket.send(room);
  }

  function remember(guest: Guest, friend: SavedFriend): void {
    guest.friend = friend;
    guest.socket.save?.(friend);
  }

  function dismiss(guest: Guest, code: number, reason: string): void {
    // Out of the room before the socket hears about it: nobody is told anything by a friend
    // who is on the way out, and a host may take its time to say that the close went through.
    leave(guest);
    guest.socket.close(code, reason);
  }

  function leave(guest: Guest): void {
    if (!guests.delete(guest) || guest.friend === null) return;
    const { playerId } = guest.friend;
    guest.friend = null;
    const left = JSON.stringify({ type: 'leave', playerId });
    for (const other of guests) if (other.friend !== null) other.socket.send(left);
    tellRoster();
    tellRoom();
  }

  /** Whoever stopped talking without a goodbye must not keep a friend out, or stand there. */
  function sweep(): void {
    sweptAtMs = now();
    for (const guest of [...guests]) {
      const heardAtMs = Math.max(guest.heardAtMs, guest.socket.heardAtMs?.() ?? 0);
      if (guest.friend !== null && now() - heardAtMs > SILENT_AFTER_MS) {
        dismiss(guest, ROOM_CLOSE.tooLate, 'Lost touch.');
      }
    }
  }

  function join(guest: Guest, value: unknown): void {
    if (!isJoinMessage(value)) {
      dismiss(guest, ROOM_CLOSE.badJoin, 'That did not make sense.');
      return;
    }
    if (value.schemaVersion !== NET_SCHEMA_VERSION) {
      dismiss(guest, ROOM_CLOSE.outOfDate, 'Out of date. Reload the page.');
      return;
    }
    const name = friendName(value.name);
    const code = parseRoomCode(value.room);
    if (name === null || code === null || code.id !== id) {
      dismiss(guest, ROOM_CLOSE.badJoin, 'That did not make sense.');
      return;
    }
    sweep();
    // Before the key is looked at: a friend whose connection dropped while the link was being
    // renewed was let in once, and is not a newcomer.
    const session = value.session ?? null;
    const before = inside().find(({ friend }) => session !== null && friend.session === session);
    if (before === undefined && key !== null && code.key !== key) {
      dismiss(guest, ROOM_CLOSE.linkClosed, 'This link is closed.');
      return;
    }
    const known = before?.friend;
    if (before !== undefined) {
      // Quietly: to everybody else it is the same person, still there.
      guests.delete(before.guest);
      before.guest.friend = null;
      before.guest.socket.close(ROOM_CLOSE.replaced, 'Opened somewhere else.');
    }
    const friends = inside();
    if (friends.length >= FRIEND_ROOM_CAPACITY) {
      dismiss(guest, ROOM_CLOSE.full, 'This room is full.');
      return;
    }
    key ??= code.key;
    const taken = new Set(friends.map(({ friend }) => friend.playerId));
    let playerId = known?.playerId ?? 0;
    while (known === undefined && taken.has(playerId)) playerId += 1;
    remember(guest, {
      playerId,
      name: distinctName(
        name,
        friends.map(({ friend }) => friend.name),
      ),
      session,
      joinedAtMs: known?.joinedAtMs ?? now(),
      key,
      look: value.look ?? null,
      ride: value.ride ?? null,
    });
    tell(guest, {
      type: 'ack',
      playerId,
      instanceId: INSTANCE_ID,
      serverTimeMs: Math.round(now()),
      name: guest.friend?.name ?? name,
    });
    tellRoom();
    tellRoster();
  }

  function onBinary(guest: Guest, friend: SavedFriend, data: ArrayBuffer): void {
    if (data.byteLength === NET_EXPRESSION_BYTE_LENGTH) {
      if (decodeExpressionFrame(data) === null) return;
      const copy = data.slice(0);
      new DataView(copy).setUint16(1, friend.playerId, true);
      others(guest, copy);
      return;
    }
    if (data.byteLength !== NET_SNAPSHOT_BYTE_LENGTH) return;
    const snapshot = decodeSnapshot(new DataView(data), 0, now());
    // At once and by itself. Collecting a tick's worth first would need a clock in here, and a
    // clock is what keeps a room awake and paid for.
    others(
      guest,
      encodeInstanceFrame({
        schemaVersion: NET_SCHEMA_VERSION,
        instanceId: INSTANCE_ID,
        serverTimeMs: now(),
        // The id bound to this socket, whatever arrived.
        players: [{ ...snapshot, playerId: friend.playerId }],
      }),
    );
  }

  function onEvent(guest: Guest, friend: SavedFriend, event: GameEvent, chat: Limit): void {
    let said: ChatEvent | DirectEvent | HornEvent | SwingEvent;
    let to: readonly Guest[] = inside().map(({ guest: other }) => other);
    /** Whatever became of it is only for whoever sent it. */
    const answer = (kind: 'chat_refused' | 'direct_lost'): void => {
      seq += 1;
      tell(guest, { type: 'event', seq, senderId: friend.playerId, event: { kind } });
    };
    if (isChatEvent(event) || isDirectEvent(event)) {
      const text = sanitiseChatText(event.text);
      if (text === null) return;
      if (!chat.allows()) {
        answer('chat_refused');
        return;
      }
      if (isDirectEvent(event)) {
        const { to: playerId, name } = event;
        const target = inside().find(({ friend: other }) => other.playerId === playerId);
        if (target?.guest === guest) return;
        if (target?.friend.name !== name) {
          answer('direct_lost');
          return;
        }
        to = [target.guest, guest];
        said = { kind: 'direct', to: playerId, name, text };
      } else said = { kind: 'chat', text };
    } else if (isSwingEvent(event)) {
      said = { kind: 'swing', clip: event.clip };
    } else if (isHornEvent(event)) {
      said = { kind: 'horn', isOn: event.isOn };
    } else return;
    seq += 1;
    const envelope = JSON.stringify({
      type: 'event',
      seq,
      senderId: friend.playerId,
      event: said,
    });
    // The one who said it as well: their own line comes back in the order everybody saw it.
    for (const other of to) other.socket.send(envelope);
  }

  function onText(
    guest: Guest,
    friend: SavedFriend,
    value: unknown,
    events: Limit,
    chat: Limit,
  ): void {
    if (isPingMessage(value)) {
      const serverTimeMs = Math.round(now());
      tell(guest, { type: 'pong', sentAtMs: value.sentAtMs, serverTimeMs });
      return;
    }
    if (isVoiceSignalMessage(value)) {
      const target = inside().find(({ friend: other }) => other.playerId === value.to);
      if (target !== undefined && target.guest !== guest) {
        tell(target.guest, { ...value, from: friend.playerId });
      }
      return;
    }
    if (!events.allows()) return;
    if (isPresenceMessage(value)) {
      const { look, ride } = value;
      remember(guest, {
        ...friend,
        ...(look === undefined ? {} : { look }),
        ...(ride === undefined ? {} : { ride }),
      });
      others(guest, JSON.stringify({ type: 'presence', playerId: friend.playerId, look, ride }));
      return;
    }
    if (isRenewRoomMessage(value)) {
      if (inside()[0]?.guest !== guest) return;
      key = rollRoomKey(id, fill).key;
      onRolled(key);
      for (const { guest: other, friend: them } of inside()) remember(other, { ...them, key });
      tellRoom();
      return;
    }
    if (isClientEventMessage(value)) onEvent(guest, friend, value.event, chat);
  }

  function admit(socket: RoomSocket, friend: SavedFriend | null): Guest {
    const steps = limit(MAX_STEPS_PER_S, 1000);
    const texts = limit(MAX_TEXTS_PER_S, 1000);
    const events = limit(NET_EVENT_RATE_LIMIT_PER_S, 1000);
    const chat = limit(NET_CHAT_RATE_LIMIT, NET_CHAT_RATE_WINDOW_MS);
    const guest: Guest = {
      socket,
      friend,
      // Nobody can say when a friend from before the sleep was last heard, unless the host can.
      heardAtMs: friend === null ? now() : (socket.heardAtMs?.() ?? now()),

      message(data): void {
        if (!guests.has(guest)) return;
        guest.heardAtMs = now();
        const isText = typeof data === 'string';
        const size = isText ? data.length : data.byteLength;
        if (!(isText ? texts : steps).allows() || size > MAX_MESSAGE_BYTES) {
          dismiss(guest, ROOM_CLOSE.tooMuch, 'Too many messages.');
          return;
        }
        // On somebody else's message, for want of a timer: with nobody there nobody sees them.
        if (now() - sweptAtMs > SWEEP_EVERY_MS) sweep();
        if (data === KEEPALIVE_REQUEST) {
          socket.send(KEEPALIVE_REPLY);
          return;
        }
        if (typeof data !== 'string') {
          if (guest.friend !== null) onBinary(guest, guest.friend, data);
          return;
        }
        let value: unknown;
        try {
          value = JSON.parse(data);
        } catch {
          value = null;
        }
        if (guest.friend === null) join(guest, value);
        else onText(guest, guest.friend, value, events, chat);
      },

      closed(): void {
        leave(guest);
      },

      expire(): void {
        if (guests.has(guest) && guest.friend === null) {
          dismiss(guest, ROOM_CLOSE.tooLate, 'Took too long.');
        }
      },
    };
    guests.add(guest);
    return guest;
  }

  return {
    get size(): number {
      return inside().length;
    },
    get connections(): number {
      return guests.size;
    },
    connect: (socket) => admit(socket, null),
    adopt(socket, saved): FriendGuest {
      key = saved.key;
      return admit(socket, saved);
    },
  };
}
