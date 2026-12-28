/**
 * Every conversation on the phone, wherever it comes from: the people of the story, the friends
 * in the room, and the city.
 *
 * It lives as long as the game does and the Messages app is only a look at it, so that something
 * can come while the phone is in the pocket. What the rules sent is theirs: it is read out of
 * their pages, told back to them when it has been read, and never kept here.
 */

import { pinOfPlace, readPlaceText } from '../gameplay/place-text.js';
import type { PersonId } from '../people/cast-ids.js';
import type { FriendsHost } from '../runtime/world-layer.js';
import type { IconName } from '../ui/icons.js';
import type { MapPin } from '../ui/map-pins.js';
import type { CityLine } from './city-messages.js';
import type { CareerDirector, CareerTarget, PhoneAction, PhoneRow } from './contract.js';

export const FRIENDS_TALK = 'friends';
/** One bell for everything the city says. */
export const CITY_HUSH = 'city';
const MOST_CITY_TALKS = 12;
/** A name on the map this near to a place somebody sent is that place. */
const SAME_PLACE_M = 4;

export type TalkFace =
  | { readonly kind: 'person'; readonly who: PersonId }
  | { readonly kind: 'company'; readonly pinId: string; readonly colour: string }
  | { readonly kind: 'icon'; readonly icon: IconName; readonly colour: string };

export interface TalkLine {
  readonly id: string;
  readonly text: string;
  readonly isMine: boolean;
  /** Who said it, where there is more than one who might have. */
  readonly by: string | null;
  readonly when: string;
  /** It is a place, and not words. */
  readonly place: MapPin | null;
}

export interface Talk {
  readonly id: string;
  readonly name: string;
  readonly role: string;
  readonly face: TalkFace;
  /** The oldest first. */
  readonly lines: readonly TalkLine[];
  readonly unread: number;
  /** Answers the story is waiting for, just as the rules have them. */
  readonly replies: readonly PhoneAction[];
  /** The place it is about: where they wait for an answer, that question's. */
  readonly target: CareerTarget | null;
  readonly canWrite: boolean;
  /** What its bell is called in the settings of the phone. */
  readonly hushId: string;
}

/** Something has come: whose conversation it is in, and what it says. */
export interface Arrival {
  readonly talk: Talk;
  readonly text: string;
  /** The game has shown it already, in the chat over the street. */
  readonly isShown: boolean;
}

export interface PhoneTalksOptions {
  readonly director: Pick<CareerDirector, 'revision' | 'phone' | 'read'>;
  readonly friends: FriendsHost | null;
  readonly pins: () => readonly MapPin[];
  /** The clock of the game, as the status bar has it. */
  readonly clock: () => string;
  readonly signOf: (name: string) => { readonly colour: string; readonly pin: MapPin } | null;
}

export interface PhoneTalks {
  /** Rises with everything that is different. Looks for it, and so is asked every frame. */
  readonly version: number;
  /** The one with the newest line first. */
  readonly list: readonly Talk[];
  readonly unread: number;
  /** Everything in it has been seen. */
  read(id: string): void;
  fromCity(line: CityLine): void;
  /** To the friends. False where there is nobody to hear it. */
  say(text: string): boolean;
  /** What has come since this was last asked, the newest of it. */
  take(): Arrival | null;
}

interface CityTalk {
  readonly line: CityLine;
  readonly when: string;
  readonly at: number;
  isRead: boolean;
}

const PEOPLE = Object.freeze(['#8a4b2a', '#2b5c8a', '#1d6a47', '#7a3b6d', '#5b4a9c', '#9a5b12']);
/** The same colour for the same name. */
export function colourOfName(name: string): string {
  let sum = 0;
  for (const letter of name) sum = (sum * 31 + (letter.codePointAt(0) ?? 0)) >>> 0;
  return PEOPLE[sum % PEOPLE.length] ?? '#2b5c8a';
}

/** With one friend there is no need to say each time which of them it was. */
function isOneToOne({ names, lines }: FriendsHost): boolean {
  const theirs = lines.filter(({ isMine }) => !isMine).map(({ from }) => from);
  return new Set([...names.values(), ...theirs]).size <= 1;
}

export function createPhoneTalks(options: PhoneTalksOptions): PhoneTalks {
  const { director, friends, pins, clock, signOf } = options;
  let version = 0;
  let list: readonly Talk[] = [];
  let rulesAt = NaN;
  let friendsAt = -1;
  let rows: readonly PhoneRow[] = [];
  const city: CityTalk[] = [];
  /** When each line was first seen, so that three sources can be put in one order. */
  const cameAt = new Map<string, number>();
  let count = 0;
  let friendsRead = 0;
  let isFirst = true;
  let isStale = true;
  let coming: { readonly id: string; readonly text: string; readonly isShown: boolean } | null =
    null;

  const came = (id: string): number => cameAt.get(id) ?? 0;
  function note(id: string): boolean {
    if (cameAt.has(id)) return false;
    count += 1;
    cameAt.set(id, count);
    return true;
  }

  function look(): void {
    if (director.revision !== rulesAt) {
      rulesAt = director.revision;
      const page = director.phone().find(({ app }) => app === 'messages');
      rows = [...(page?.rows ?? [])].reverse();
      for (const row of rows) {
        if (!note(row.id) || isFirst || !row.unread) continue;
        coming = { id: row.talk?.id ?? row.id, text: row.text, isShown: false };
      }
      isFirst = false;
      isStale = true;
    }
    if (friends !== null && friends.version !== friendsAt) {
      friendsAt = friends.version;
      for (const line of friends.lines) {
        if (!note(`friend ${String(line.id)}`) || line.isMine) continue;
        const words = readPlaceText(line.text)?.name ?? line.text;
        const text = isOneToOne(friends) ? words : `${line.from}: ${words}`;
        coming = { id: FRIENDS_TALK, text, isShown: true };
      }
      isStale = true;
    }
    if (!isStale) return;
    isStale = false;
    version += 1;
    list = make();
  }

  function make(): readonly Talk[] {
    const all: { readonly talk: Talk; readonly at: number }[] = [];
    const theirs = new Map<string, PhoneRow[]>();
    for (const row of rows) {
      const id = row.talk?.id ?? row.id;
      const there = theirs.get(id);
      if (there === undefined) theirs.set(id, [row]);
      else there.push(row);
    }
    for (const [id, some] of theirs) all.push(storyTalk(id, some));
    for (const one of city) all.push({ talk: cityTalk(one), at: one.at });
    const room = friendsTalk();
    if (room !== null) all.push(room);
    return all.sort((a, b) => b.at - a.at).map(({ talk }) => talk);
  }

  function storyTalk(id: string, some: readonly PhoneRow[]): { talk: Talk; at: number } {
    const last = some.at(-1);
    const said = last?.talk;
    const waiting = [...some].reverse().find(({ actions }) => actions.length > 0);
    const colour = colourOfName(id);
    const face: TalkFace =
      said === undefined || said.who === null
        ? { kind: 'icon', icon: 'person', colour }
        : { kind: 'person', who: said.who };
    return {
      at: came(last?.id ?? ''),
      talk: {
        id,
        name: said?.name ?? last?.title ?? '',
        role: said?.role ?? '',
        face,
        lines: some.flatMap((row) =>
          (row.talk?.lines ?? [{ isMine: false, text: row.text }]).map(({ isMine, text }, at) => ({
            id: `${row.id} ${String(at)}`,
            text,
            isMine,
            by: null,
            when: row.meta ?? '',
            place: null,
          })),
        ),
        unread: some.filter(({ unread }) => unread).length,
        replies: waiting?.actions ?? [],
        target: waiting?.target ?? last?.target ?? null,
        canWrite: false,
        hushId: id,
      },
    };
  }

  function cityTalk({ line, when, isRead }: CityTalk): Talk {
    const { from, text, kind, place } = line;
    const sign = kind === 'startup' ? signOf(from) : null;
    const id = `city ${from}`;
    const said = { isMine: false, by: null, when };
    return {
      id,
      name: from,
      role: '',
      face:
        sign === null
          ? { kind: 'icon', icon: kind === 'cafe' ? 'cafe' : 'company', colour: '#9a5b12' }
          : { kind: 'company', pinId: sign.pin.id, colour: sign.colour },
      lines: [
        { id: `${id} 0`, text, place: null, ...said },
        { id: `${id} 1`, text: place.name, place, ...said },
      ],
      unread: isRead ? 0 : 1,
      replies: [],
      target: null,
      canWrite: false,
      hushId: CITY_HUSH,
    };
  }

  const whens = new Map<number, string>();
  function friendsTalk(): { talk: Talk; at: number } | null {
    if (friends === null || (friends.names.size === 0 && friends.lines.length === 0)) return null;
    const names = [...friends.names.values()];
    // Whoever has gone keeps their name on what they said.
    const wrote = [...new Set(friends.lines.flatMap((line) => (line.isMine ? [] : [line.from])))];
    const all = pins();
    const isPair = isOneToOne(friends);
    const lines = friends.lines.map((line): TalkLine => {
      const place = readPlaceText(line.text);
      const when = whens.get(line.id) ?? clock();
      whens.set(line.id, when);
      return {
        id: `friend ${String(line.id)}`,
        text: place?.name ?? line.text,
        isMine: line.isMine,
        by: isPair ? null : line.from,
        when,
        place: place === null ? null : pinOfPlace(place, all, SAME_PLACE_M),
      };
    });
    const last = friends.lines.at(-1);
    const isHere = names.length > 0;
    return {
      // Somebody who is in the room is at the top, whether or not they have said a word.
      at: isHere ? Infinity : came(`friend ${String(last?.id ?? 0)}`),
      talk: {
        id: FRIENDS_TALK,
        name: (isHere ? names : wrote).join(', ') || 'Friends',
        role: '',
        face: { kind: 'icon', icon: 'people', colour: '#a8436a' },
        lines,
        unread: friends.lines.filter(({ id, isMine }) => !isMine && id > friendsRead).length,
        replies: [],
        target: null,
        canWrite: isHere,
        hushId: FRIENDS_TALK,
      },
    };
  }

  return {
    get version() {
      look();
      return version;
    },
    get list() {
      look();
      return list;
    },
    get unread() {
      look();
      return list.reduce((sum, talk) => sum + talk.unread, 0);
    },
    read(id): void {
      look();
      if ((list.find((talk) => talk.id === id)?.unread ?? 0) === 0) return;
      if (id === FRIENDS_TALK) friendsRead = friends?.lines.at(-1)?.id ?? 0;
      const written = city.find(({ line }) => `city ${line.from}` === id);
      if (written !== undefined) written.isRead = true;
      for (const row of rows) if (row.talk?.id === id && row.unread) director.read(row.id);
      isStale = true;
    },
    fromCity(line): void {
      count += 1;
      city.push({ line, when: clock(), at: count, isRead: false });
      if (city.length > MOST_CITY_TALKS) city.shift();
      coming = { id: `city ${line.from}`, text: line.text, isShown: false };
      isStale = true;
    },
    say: (text) => friends?.say(text) === true,
    take(): Arrival | null {
      look();
      if (coming === null) return null;
      const { id, text, isShown } = coming;
      coming = null;
      const talk = list.find((one) => one.id === id);
      return talk === undefined ? null : { talk, text, isShown };
    },
  };
}
