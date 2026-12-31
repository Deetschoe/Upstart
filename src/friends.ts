/**
 * Online Mode: Free Roam, with the friends who have the link.
 *
 * Everybody plays in a city of their own, with their own traffic, jobs and car, and sees the
 * others in it. Until somebody is invited, or a link is opened, there is no socket and not even
 * the code for one. And whatever happens to it, the city goes on: every way this can fail is one
 * short line on the screen.
 *
 * Who may come in is in `friend-link.ts`, when to try again in `friend-connection.ts`.
 */

import { createNameTags, createVoiceChat, readPlaceText } from '@upstart/engine';
import type { InviteLink, PauseEntry, PlayerIdentity, Runtime, VoiceChat } from '@upstart/engine';
import type { RelayClient } from '@upstart/net';
import {
  isChatEvent,
  isChatRefusedEvent,
  isDirectEvent,
  isDirectLostEvent,
  isHornEvent,
  isSwingEvent,
  parseRoomCode,
} from '@upstart/shared';
import type {
  ChatEvent,
  DirectEvent,
  FriendRide,
  LocalPosition,
  PlainLook,
  PlayerId,
  RoomMessage,
  HornEvent,
  SwingEvent,
} from '@upstart/shared';

import { openFriendConnection, type Apart, type FriendConnection } from './friend-connection.js';
import { copyText, linkTo, newRoom, searchWith, sessionOf } from './friend-link.js';

/** Whoever invited may be on a screen of their own, or gone. The street here is fine too. */
const LAND_WITHIN_MS = 25_000;
const NEW_LINK_WITHIN_MS = 6000;
const HORN_AGAIN_MS = 350;

const APART: Readonly<Record<Apart, string>> = Object.freeze({
  lost: 'No connection. Playing alone',
  full: 'Eight are in already. Playing alone',
  closed: 'This link is closed. Playing alone',
  elsewhere: 'Friends are in the other window',
  old: 'New version. Load the page again',
});

export interface Friends {
  /** The player has the controls. Nobody is joined before that. */
  play(): void;
  dispose(): void;
}

export interface FriendsOptions {
  /** Where the rooms are. */
  readonly url: string;
  /** From the address, for whoever came by a link. */
  readonly room: string | null;
}

function tabStorage(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

/** Everybody but the player, by name. */
function othersOf(client: RelayClient): Map<PlayerId, string> {
  return new Map(
    client.roster
      .filter(({ playerId }) => playerId !== client.playerId)
      .map(({ playerId, name }) => [playerId, name]),
  );
}

function isSameRide(a: FriendRide | null, b: FriendRide | null): boolean {
  return a?.kind === b?.kind && a?.paint === b?.paint;
}

export function startFriends(
  runtime: Runtime,
  identity: PlayerIdentity,
  options: FriendsOptions,
): Friends {
  const { company, remotePlayers } = runtime;
  const tags = createNameTags({
    parent: runtime.renderer.domElement.parentElement ?? document.body,
    camera: runtime.camera,
    positions: () => remotePlayers.positions(),
    names: () => remotePlayers.names(),
    me: () => runtime.localSnapshot()?.position ?? null,
    isUnderground: (at) => runtime.isUnderground(at),
  });
  const session = sessionOf(tabStorage());

  let room = options.room;
  let connection: FriendConnection | null = null;
  let client: RelayClient | null = null;
  let host: PlayerId | null = null;
  let friends: ReadonlyMap<PlayerId, string> = new Map();
  let isApart = false;
  /** By link the first thing to do is to find whoever sent it. Once, and not after a hiccup. */
  let isLanding = room !== null;
  let landBeforeMs = Infinity;
  let sentLook: PlainLook | null = null;
  let sentRide: FriendRide | null = null;
  /** Whoever asked for a new link and is waiting for it. */
  let onNewCode: (() => void) | null = null;
  /** Whoever shows the link, or what may be done with it. */
  const watchers = new Set<() => void>();

  // ---- the link ---------------------------------------------------------------

  function setRoom(next: string | null): void {
    if (next === room && next !== null) return;
    room = next;
    const { pathname, search, hash } = window.location;
    window.history.replaceState(
      window.history.state,
      '',
      pathname + searchWith(search, room) + hash,
    );
  }

  function tellWatchers(): void {
    for (const tell of watchers) tell();
  }

  function invite(): void {
    setRoom(room ?? newRoom());
    connect();
    tellWatchers();
  }

  function renewLink(): Promise<boolean> {
    if (room === null) {
      invite();
      return Promise.resolve(true);
    }
    const connected = client;
    if (connected === null) return Promise.resolve(false);
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        onNewCode = null;
        resolve(false);
      }, NEW_LINK_WITHIN_MS);
      onNewCode = () => {
        clearTimeout(timer);
        resolve(true);
      };
      connected.renewRoom();
    });
  }

  const inviteLink: InviteLink = {
    get link() {
      return room === null ? '' : linkTo(room, window.location);
    },
    get canRenew() {
      return room === null || (client !== null && host === client.playerId);
    },
    copy: () => copyText(inviteLink.link),
    renew: renewLink,
    onChange(listener) {
      watchers.add(listener);
      return () => watchers.delete(listener);
    },
  };

  company.setPauseEntries(() => {
    const entries: PauseEntry[] = [
      {
        id: 'invite',
        label: 'Invite friends',
        description: 'Whoever opens this link is in your city',
        run: invite,
        invite: inviteLink,
      },
    ];
    if (friends.size > 0) {
      entries.push(
        microphone === null
          ? {
              id: 'talk',
              label: 'Talk',
              description: 'Friends near you hear your microphone',
              run: startTalking,
            }
          : {
              id: 'hush',
              label: 'Microphone off',
              description: 'Nobody hears you',
              run: stopTalking,
            },
      );
    }
    return entries;
  });

  // ---- voices -------------------------------------------------------------------

  let microphone: MediaStream | null = null;
  let voice: VoiceChat | null = null;

  function renewVoice(): void {
    voice?.dispose();
    voice = null;
    const connected = client;
    if (microphone === null || connected === null) return;
    const stunUrl: unknown = import.meta.env['VITE_STUN_URL'];
    voice = createVoiceChat({
      localPlayerId: connected.playerId,
      camera: runtime.camera,
      stream: microphone,
      sendSignal: (type, to, payload) => {
        connected.sendVoiceSignal(type, to, payload);
      },
      avatarRoot: (playerId) => remotePlayers.avatarRoot(playerId),
      ...(typeof stunUrl === 'string' && stunUrl !== '' ? { stunUrl } : {}),
    });
    voice.setTransmitting(true);
  }

  function startTalking(): void {
    void Promise.resolve()
      .then(() =>
        navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        }),
      )
      .then((stream) => {
        // They may all have gone while the browser was asking.
        if (isDisposed || friends.size === 0 || microphone !== null) {
          for (const track of stream.getTracks()) track.stop();
          return;
        }
        microphone = stream;
        tags.setListening(true);
        renewVoice();
      })
      .catch(() => {
        company.say('talk', 'The browser gave no microphone');
      });
  }

  function stopTalking(): void {
    for (const track of microphone?.getTracks() ?? []) track.stop();
    microphone = null;
    tags.setListening(false);
    renewVoice();
  }

  // ---- who is here ---------------------------------------------------------------

  function setFriends(next: ReadonlyMap<PlayerId, string>): void {
    const came = [...next].filter(([id]) => !friends.has(id)).map(([, name]) => name);
    const went = [...friends].filter(([id]) => !next.has(id)).map(([, name]) => name);
    friends = next;
    company.setFriends(next);
    if (came.length > 0)
      company.say('person', `${came.join(', ')} ${came.length > 1 ? 'are' : 'is'} here`);
    else if (went.length > 0) company.say('leave', `${went.join(', ')} left`);
    // Nobody to hear it, so nobody should have to remember that it is on.
    if (next.size === 0 && microphone !== null) stopTalking();
  }

  /**
   * A browser draws no frames for a page nobody looks at, and that is where whoever invited is
   * while they send the link. So a friend who comes meanwhile is told from here where they are,
   * and nobody who looks away in the middle of a step fades out of the street.
   */
  function standWhileAway(): void {
    if (client === null || friends.size === 0 || document.visibilityState === 'visible') return;
    const snapshot = runtime.localSnapshot();
    if (snapshot !== null) client.send({ ...snapshot, velocity: { x: 0, y: 0, z: 0 } });
  }

  function onRoom({ code, hostId }: RoomMessage): void {
    host = hostId;
    const isNew = code !== room;
    setRoom(code);
    if (isNew) {
      onNewCode?.();
      onNewCode = null;
    }
    tellWatchers();
  }

  function onClient(connected: RelayClient): void {
    client = connected;
    if (isApart) company.say('people', 'Connected again');
    isApart = false;
    landBeforeMs = Math.min(landBeforeMs, performance.now() + LAND_WITHIN_MS);

    const readRoster = (): void => {
      const others = othersOf(connected);
      remotePlayers.setRoster(connected.roster.filter(({ playerId }) => others.has(playerId)));
      setFriends(others);
      standWhileAway();
    };
    connected.onRoom(onRoom);
    connected.onRoster(readRoster);
    readRoster();
    connected.onLeave((playerId) => {
      remotePlayers.remove(playerId);
    });
    connected.onPresence(({ playerId, look, ride }) => {
      if (playerId === undefined || playerId === connected.playerId) return;
      remotePlayers.setPresence(playerId, {
        ...(look === undefined ? {} : { look }),
        ...(ride === undefined ? {} : { ride }),
      });
    });
    runtime.setSeatRoom({
      me: connected.playerId,
      ask: (ask) => {
        connected.sendSeat(ask);
      },
      nameOf: (playerId) => friends.get(playerId) ?? '',
    });
    connected.onSeats((message) => {
      runtime.hearSeats(message);
    });
    const roomIsAheadMs = (): number => connected.clockOffsetMs + performance.now() - Date.now();
    // The trains go by it. Left as it is when the line drops, or they would all jump.
    company.setClock(roomIsAheadMs);
    connected.onSnapshot((snapshot) => {
      // From the room's clock to this computer's, which is what friends are drawn by. The two
      // are on different machines here, and a second apart would be a friend who never moves.
      remotePlayers.push({ ...snapshot, serverTimeMs: snapshot.serverTimeMs - roomIsAheadMs() });
    });
    connected.onVoiceSignal((message) => {
      voice?.handleSignal(message);
    });
    connected.onEvent(({ event, senderId }) => {
      if (isChatEvent(event)) {
        const isMine = senderId === connected.playerId;
        const name = (isMine ? connected.name : friends.get(senderId)) ?? 'Someone';
        // A place is a line of the chat like any other, and only the phone has a map to show it on.
        runtime.announce(`${name}: ${readPlaceText(event.text)?.name ?? event.text}`, 'say');
        company.heard(name, event.text, isMine);
      } else if (isDirectEvent(event)) {
        // Not in the chat over the street: it is on the phone, which says that it has come.
        if (senderId === connected.playerId) {
          company.heard(connected.name, event.text, true, event.name);
        } else {
          const name = friends.get(senderId);
          if (name !== undefined) company.heard(name, event.text, false, name);
        }
      } else if (isDirectLostEvent(event)) {
        company.say('leave', 'They have left');
      } else if (isChatRefusedEvent(event)) {
        runtime.announce('Not so fast', 'error');
      } else if (isSwingEvent(event) && senderId !== connected.playerId) {
        remotePlayers.playSwing(senderId, event.clip);
      } else if (isHornEvent(event) && senderId !== connected.playerId) {
        runtime.friendHorn(senderId, event.isOn);
      }
    });
    runtime.setChatDelivery((text) => {
      if (friends.size === 0) return false;
      const line: ChatEvent = { kind: 'chat', text };
      connected.sendEvent(line);
      return true;
    });
    company.setTelling((playerId, text) => {
      const name = friends.get(playerId);
      if (name === undefined) return false;
      const line: DirectEvent = { kind: 'direct', to: playerId, name, text };
      connected.sendEvent(line);
      return true;
    });
    renewVoice();
  }

  function beAlone(): void {
    client = null;
    host = null;
    onNewCode = null;
    friends = new Map();
    company.setFriends(friends);
    remotePlayers.setRoster([]);
    runtime.setSeatRoom(null);
    runtime.setChatDelivery(null);
    company.setTelling(null);
    if (microphone !== null) stopTalking();
    tellWatchers();
  }

  function onApart(why: Apart): void {
    beAlone();
    isApart = true;
    company.say(why === 'full' ? 'people' : why === 'old' ? 'again' : 'cross', APART[why]);
    if (why === 'lost' || why === 'full') return;
    // Done for good, so that the next invitation starts from nothing.
    connection = null;
    isApart = false;
    isLanding = false;
    if (why === 'closed') setRoom(null);
    tellWatchers();
  }

  function connect(): void {
    if (isDisposed || room === null) return;
    if (connection !== null) {
      connection.hurry();
      return;
    }
    connection = openFriendConnection({
      onClient,
      onApart,
      connect: async () => {
        const { connectRelay } = await import('@upstart/net');
        // Read again on every try: a new link may have been made since the last one.
        const code = parseRoomCode(room);
        if (code === null) throw new Error('There is no room to go to.');
        sentLook = company.look();
        sentRide = company.ride();
        return connectRelay({
          url: `${options.url}?room=${code.id}`,
          name: identity.name,
          friends: { room: code.code, session, look: sentLook, ride: sentRide },
        });
      },
    });
  }

  // ---- every frame ----------------------------------------------------------------

  function nearestM(from: LocalPosition): number | null {
    let nearest: number | null = null;
    for (const at of remotePlayers.whereabouts().values()) {
      const distanceM = Math.hypot(at.x - from.x, at.y - from.y, at.z - from.z);
      if (nearest === null || distanceM < nearest) nearest = distanceM;
    }
    return nearest;
  }

  /** Whoever keeps the link is who sent it, or the friend who has been there the longest. */
  function land(connected: RelayClient, nowMs: number): void {
    if (host === null) return;
    if (host === connected.playerId || nowMs > landBeforeMs || company.goTo(host)) {
      isLanding = false;
    }
  }

  function tellWhatChanged(connected: RelayClient): void {
    const look = company.look();
    const ride = company.ride();
    const isDressed = look !== sentLook;
    const isRiding = !isSameRide(ride, sentRide);
    if (!isDressed && !isRiding) return;
    sentLook = look;
    sentRide = ride;
    connected.sendPresence({ ...(isDressed ? { look } : {}), ...(isRiding ? { ride } : {}) });
  }

  const detachFrame = runtime.onFrame(() => {
    if (client !== null) {
      const nowMs = performance.now();
      const snapshot = runtime.localSnapshot();
      tellWhatChanged(client);
      if (snapshot !== null) {
        client.setNearestFriend(nearestM(snapshot.position));
        client.maybeSend(snapshot, nowMs);
        voice?.update(
          snapshot.position,
          [...remotePlayers.whereabouts()].map(([playerId, position]) => ({ playerId, position })),
        );
      }
      if (isLanding) land(client, nowMs);
    }
    tags.update(voice?.levels());
  });
  const detachSwing = runtime.onSwing((clip) => {
    if (friends.size === 0) return;
    const swing: SwingEvent = { kind: 'swing', clip };
    client?.sendEvent(swing);
  });
  let hornSentMs = -Infinity;
  let isHornOn = false;
  const detachHorn = runtime.onHorn((_, isOn) => {
    if (friends.size === 0 && !isHornOn) return;
    const nowMs = performance.now();
    // Whoever hammers on it is one long horn to the others, and not a flood in the room.
    if (isOn && nowMs - hornSentMs < HORN_AGAIN_MS) return;
    if (isOn) hornSentMs = nowMs;
    else if (!isHornOn) return;
    isHornOn = isOn;
    const horn: HornEvent = { kind: 'horn', isOn };
    client?.sendEvent(horn);
  });
  runtime.setPingSource(() => client?.rttMs ?? null);

  const hurry = (): void => {
    if (document.visibilityState === 'visible') connection?.hurry();
  };
  const onLook = (): void => {
    standWhileAway();
    hurry();
  };
  /**
   * A browser may keep a page that was left, for the Back button, and its socket with it: whoever
   * went to the menu would stand in the street of their friends for a minute more.
   */
  let wasIn = false;
  const onHide = (): void => {
    wasIn = connection !== null;
    connection?.dispose();
    connection = null;
    beAlone();
  };
  const onShow = ({ persisted }: PageTransitionEvent): void => {
    if (persisted && wasIn) connect();
  };
  window.addEventListener('online', hurry);
  window.addEventListener('pagehide', onHide);
  window.addEventListener('pageshow', onShow);
  document.addEventListener('visibilitychange', onLook);
  let isDisposed = false;

  return {
    play: connect,
    dispose(): void {
      isDisposed = true;
      window.removeEventListener('online', hurry);
      window.removeEventListener('pagehide', onHide);
      window.removeEventListener('pageshow', onShow);
      document.removeEventListener('visibilitychange', onLook);
      detachFrame();
      detachSwing();
      detachHorn();
      stopTalking();
      connection?.dispose();
      company.setPauseEntries(() => []);
      company.setTelling(null);
      runtime.setChatDelivery(null);
      runtime.setPingSource(null);
      tags.dispose();
    },
  };
}
