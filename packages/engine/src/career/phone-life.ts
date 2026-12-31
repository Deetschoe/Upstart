/**
 * What goes on on the phone while it is in the pocket: who has written, how it is set up, and
 * what somebody ought to be told about.
 *
 * It lives as long as the game does. The apps are looks at it, made anew with every phone.
 */

import type { CompanyRecord } from '@upstart/shared';

import type { WorldFrame, WorldHost } from '../runtime/world-layer.js';
import type { MapPin } from '../ui/map-pins.js';
import { marketDesk } from '../vehicle/market-bus.js';
import { createCityMessages } from './city-messages.js';
import type { CareerDirector } from './contract.js';
import { dialFace } from './day-dial.js';
import type { PhoneScreen } from './phone-app.js';
import { faceOf } from './phone-faces.js';
import type { PhoneNotice } from './phone-notice.js';
import { createPhonePrefs, type PhonePrefs } from './phone-prefs.js';
import { CITY_HUSH, createPhoneTalks, type Arrival, type PhoneTalks } from './phone-talks.js';
import type { Startup } from './startup-list.js';

export type CompanySign = Pick<Startup, 'name' | 'type' | 'colour' | 'pin'>;

/** A coffee is bought at the counter, a few steps behind the door that is on the map. */
const COUNTER_M = 30;

export interface PhoneLifeOptions {
  readonly host: WorldHost;
  readonly director: CareerDirector;
  /** By company. The same map until the catalogue is there. */
  readonly signs: () => ReadonlyMap<string, CompanySign>;
  /** Whether the city may write. In a story everything that is said is the story's. */
  readonly isOpenCity: boolean;
}

export interface PhoneLife {
  readonly prefs: PhonePrefs;
  readonly talks: PhoneTalks;
  /** Everything on the big map, whichever world it is of. */
  readonly pins: () => readonly MapPin[];
  /** Something new to be read, on any page. Fit for every frame. */
  readonly hasNews: boolean;
  unreadIn(app: PhoneScreen): number | null;
  /** Without rooms to meet in there is nobody to invite. */
  isThere(app: PhoneScreen): boolean;
  /** The player has been up to see them. */
  visited(company: CompanyRecord): void;
  update(frame: WorldFrame): void;
  /** What to say about it on the phone itself, once. */
  takeNotice(): PhoneNotice | null;
  /** The same for the street, which has heard some of it already. */
  takeStreetNotice(): PhoneNotice | null;
}

const NO_PINS: readonly MapPin[] = Object.freeze([]);

export function createPhoneLife(options: PhoneLifeOptions): PhoneLife {
  const { host, director, signs, isOpenCity } = options;
  const { inventory } = host;
  const prefs = createPhonePrefs();
  const city = createCityMessages();
  const pins = (): readonly MapPin[] => host.places?.pins() ?? NO_PINS;
  const talks = createPhoneTalks({
    director,
    friends: isOpenCity ? (host.friends ?? null) : null,
    pins,
    clock: () => dialFace(host.skyMs?.() ?? Date.now()).clock,
    signOf: (name) => [...signs().values()].find((sign) => sign.name === name) ?? null,
  });
  let othersAt = NaN;
  let hasOthers = false;
  let coffees = Infinity;

  const cups = (): number => inventory.slots.filter((item) => item === 'coffee').length;

  function boughtAt({ player, world }: WorldFrame): void {
    const now = cups();
    const isMore = now > coffees;
    coffees = now;
    if (!isMore || world !== 'city') return;
    let best: MapPin | null = null;
    let bestM = COUNTER_M;
    for (const pin of pins()) {
      if (pin.kind !== 'cafe') continue;
      const awayM = Math.hypot(pin.x - player.x, pin.z - player.z);
      if (awayM < bestM) [best, bestM] = [pin, awayM];
    }
    if (best !== null) city.met('cafe', best);
  }

  const noticeOf = ({ talk, text }: Arrival): PhoneNotice | null =>
    prefs.isHushed(talk.hushId)
      ? null
      : { app: 'messages', title: talk.name, text, at: talk.id, face: faceOf(talk.face) };

  return {
    prefs,
    talks,
    pins,
    get hasNews() {
      if (director.revision !== othersAt) {
        othersAt = director.revision;
        hasOthers = director.phone().some(({ app, unread }) => app !== 'messages' && unread > 0);
      }
      return hasOthers || talks.unread > 0;
    },
    unreadIn: (app) => (app === 'messages' ? talks.unread : null),

    isThere: (app) =>
      app === 'market'
        ? marketDesk() !== null
        : app !== 'friends' || (host.friends?.entries().length ?? 0) > 0,

    visited(company): void {
      if (!isOpenCity || company.kind !== 'invented') return;
      const sign = signs().get(company.id);
      if (sign !== undefined) city.met('startup', sign.pin, sign.name);
    },

    update(frame): void {
      if (!isOpenCity || frame.held) return;
      boughtAt(frame);
      const line = city.step(frame.deltaS);
      if (line !== null && !prefs.isHushed(CITY_HUSH)) talks.fromCity(line);
    },

    takeNotice(): PhoneNotice | null {
      const arrival = talks.take();
      return arrival === null ? null : noticeOf(arrival);
    },
    takeStreetNotice(): PhoneNotice | null {
      const arrival = talks.take();
      return arrival === null || arrival.isShown ? null : noticeOf(arrival);
    },
  };
}
