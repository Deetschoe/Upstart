/**
 * Friends in the same city.
 *
 * Kept apart from being online in the Mission, where the server owns every car and decides who
 * lives. Here it owns nothing: everybody plays in their own city, with their own traffic, jobs and
 * car, and only sees what the others do in theirs. So all that being connected changes is that the
 * world no longer stops for a menu, and that friends are on the map.
 */

import { plainLookOf } from '@upstart/shared';
import type { FriendRide, LocalPosition, PlainLook, PlayerId } from '@upstart/shared';

import { uiSound } from '../audio/ui-sound.js';
import type { CharacterLook } from '../character/look.js';
import { pictured } from '../hud/prompt-text.js';
import type { IconName } from '../ui/icons.js';
import type { FriendLine, FriendsHost } from './world-layer.js';
import type { MapPin } from '../ui/map-pins.js';
import type { PauseEntry } from '../ui/pause-menu.js';
import type { LoanedRide } from '../vehicle/loaned.js';

/** A dot on a map need not move more often than this, and every move draws the map again. */
const PINS_EVERY_MS = 250;
const MOVED_M = 1;

export interface Company {
  /** Who is here with the player, by name. Empty when nobody is, and then nothing is different. */
  setFriends(names: ReadonlyMap<PlayerId, string>): void;
  /** Rows for the pause menu, read each time it opens. */
  setPauseEntries(entries: () => readonly PauseEntry[]): void;
  /** What the player is driving, as friends are told of it. `null` on foot. */
  ride(): FriendRide | null;
  /** What the player looks like now, without any picture of theirs. The same object until it changes. */
  look(): PlainLook;
  /** One short line with a picture, where the game says what it has to say. */
  say(icon: IconName, text: string): void;
  /** Down on the pavement near a friend. False while there is no way to go there yet. */
  goTo(playerId: PlayerId): boolean;
  /**
   * Somebody in the room said something, the player among them. `withName` is the friend it is
   * between, for what only the two of them get.
   */
  heard(from: string, text: string, isMine: boolean, withName?: string | null): void;
  /** Who takes what the player says to one friend, or `null` while nobody does. */
  setTelling(tell: ((playerId: PlayerId, text: string) => boolean) | null): void;
  /** How far the room's clock is ahead of `Date.now()`, for what has to be the same for everybody. */
  setClock(aheadMs: () => number): void;
}

export interface CompanyHost {
  whereabouts(): ReadonlyMap<PlayerId, LocalPosition>;
  /** What the player drives, or `null` on foot. `loan` is `null` in what is their own. */
  driven(): { readonly kind: 'car' | 'bike'; readonly loan: LoanedRide | null } | null;
  look(): CharacterLook;
  note(text: string): void;
  /** Whether the trip has begun. */
  goThere(pin: MapPin): boolean;
  /** Somebody came, or the last one went. */
  onChange(): void;
}

export interface CompanyInside extends Company {
  /** The same for the phone. */
  readonly friends: FriendsHost;
  /** Who takes what the player says to the others, or `null` while nobody does. */
  setDelivery(deliver: ((text: string) => boolean) | null): void;
  readonly isHere: boolean;
  pauseEntries(): readonly PauseEntry[];
  /** The same array until somebody has moved. */
  pins(nowMs: number): readonly MapPin[];
  /** Whether a friend is there already, so that nobody comes down inside them. */
  isStoodOn(x: number, z: number): boolean;
}

/** From one middle to the other: near enough to talk, with an arm between them. */
const ELBOW_ROOM_M = 1.6;

const OWN: Readonly<Record<'car' | 'bike', FriendRide>> = Object.freeze({
  car: Object.freeze({ kind: 'car', paint: 0 }),
  bike: Object.freeze({ kind: 'bike', paint: 0 }),
});
/** What a line of the game's own is written with, and a friend's name is not. */
const MARKS = /[⟦⟧⟨⟩]/gu;
/** As much of a conversation as anybody scrolls back through. */
const MOST_LINES = 60;
const NOBODY: readonly MapPin[] = Object.freeze([]);

const pinOf = (playerId: PlayerId, name: string, { x, z }: LocalPosition): MapPin => ({
  id: `friend:${playerId}`,
  name,
  kind: 'friend',
  x,
  z,
});

export function createCompany(host: CompanyHost): CompanyInside {
  let friends: ReadonlyMap<PlayerId, string> = new Map();
  let entries: () => readonly PauseEntry[] = () => [];
  let pins = NOBODY;
  let pinnedAtMs = -Infinity;
  let worn: CharacterLook | null = null;
  let shown: PlainLook | null = null;
  let version = 0;
  let lines: readonly FriendLine[] = [];
  let deliver: ((text: string) => boolean) | null = null;
  let tell: ((playerId: PlayerId, text: string) => boolean) | null = null;

  let aheadMs = (): number => 0;

  const company: CompanyInside = {
    friends: {
      get aheadMs() {
        return aheadMs();
      },
      get version() {
        return version;
      },
      get names() {
        return friends;
      },
      get lines() {
        return lines;
      },
      say: (text) => deliver?.(text) === true,
      tell: (playerId, text) => friends.has(playerId) && tell?.(playerId, text) === true,
      pins: () => company.pins(performance.now()),
      entries: () => entries(),
      goTo: (playerId) => company.goTo(playerId),
    },

    setDelivery(next): void {
      deliver = next;
    },

    setTelling(next): void {
      tell = next;
    },

    setClock(next): void {
      aheadMs = next;
    },

    heard(from, text, isMine, withName = null): void {
      version += 1;
      const next = [...lines, { id: version, from, text, isMine, withName }];
      // Each conversation has its own end: a busy room does not push out what one friend wrote.
      const same = next.filter((line) => line.withName === withName);
      const oldest = same.length > MOST_LINES ? same[0] : undefined;
      lines = oldest === undefined ? next : next.filter((line) => line !== oldest);
    },

    get isHere() {
      return friends.size > 0;
    },

    setFriends(names): void {
      const wasHere = friends.size > 0;
      if ([...names.keys()].some((id) => !friends.has(id))) uiSound.play('friendPing');
      friends = names;
      version += 1;
      pinnedAtMs = -Infinity;
      if (wasHere !== friends.size > 0) host.onChange();
    },

    setPauseEntries(next): void {
      entries = next;
    },

    pauseEntries: () => entries(),

    pins(nowMs): readonly MapPin[] {
      if (nowMs - pinnedAtMs < PINS_EVERY_MS) return pins;
      pinnedAtMs = nowMs;
      const places = host.whereabouts();
      const next: MapPin[] = [];
      for (const [playerId, name] of friends) {
        const at = places.get(playerId);
        if (at !== undefined) next.push(pinOf(playerId, name, at));
      }
      const isSame =
        next.length === pins.length &&
        next.every((pin, index) => {
          const was = pins[index];
          return (
            was?.id === pin.id &&
            was.name === pin.name &&
            Math.hypot(was.x - pin.x, was.z - pin.z) < MOVED_M
          );
        });
      if (!isSame) pins = next;
      return pins;
    },

    ride(): FriendRide | null {
      const driven = host.driven();
      if (driven === null) return null;
      return driven.loan === null ? OWN[driven.kind] : (driven.loan.looks ?? OWN[driven.kind]);
    },

    look(): PlainLook {
      const now = host.look();
      if (shown === null || now !== worn) {
        worn = now;
        shown = plainLookOf(now);
      }
      return shown;
    },

    say(icon, text): void {
      host.note(pictured(icon, text.replace(MARKS, '')));
    },

    isStoodOn(x, z): boolean {
      for (const at of host.whereabouts().values()) {
        if (Math.hypot(at.x - x, at.z - z) < ELBOW_ROOM_M) return true;
      }
      return false;
    },

    goTo(playerId): boolean {
      const at = host.whereabouts().get(playerId);
      const name = friends.get(playerId);
      return at !== undefined && name !== undefined && host.goThere(pinOf(playerId, name, at));
    },
  };
  return company;
}
