/**
 * The second-hand market out in the street: sellers beside what they sell, and what the player
 * owns where they left it.
 *
 * The phone is where one hears of it, and not needed: whoever happens to come by pays the price
 * on the card. The traffic draws the vehicles and drives round them, see `market-bus.ts`.
 */

import { defaultStoryStorage } from '../gameplay/story-save.js';
import { HOME_DOOR } from '../home/site.js';
import { pictured } from '../hud/prompt-text.js';
import type { StagedPerson, WorldFrame, WorldHost, WorldLayer } from '../runtime/world-layer.js';
import type { Car } from '../traffic/driving.js';
import { VEHICLES } from '../traffic/vehicles.js';
import type { MapPin } from '../ui/map-pins.js';
import { createFaults } from './faults.js';
import { GARAGE_KEYS, type OwnedVehicle } from './garage-save.js';
import { getIn, isTakenAt, keptCar, nearest, standAt, type Spot } from './kept.js';
import { kerbNear, type KerbSpot } from './kerb.js';
import {
  MOST_OF,
  reportFleet,
  reportMarketDesk,
  reportMarketPins,
  storyDate,
} from './market-bus.js';
import { createLedger, TOW_DOLLARS, type MarketDesk, type TowTo } from './market-desk.js';
import { dayOfCard, type Listing } from './market.js';
import { playMarketSound } from './market-sounds.js';
import { usedModel, type UsedModel } from './used-models.js';

/** Online there are no days, so the adverts change while a round lasts. */
const ONLINE_DAY_MS = 30 * 60 * 1000;
/** A vehicle is put on its wheels where the ground is known, and forgotten a little further off. */
const STANDS_WITHIN_M = 170;
const GONE_BEYOND_M = 210;
const SELLER_WITHIN_M = 75;
const LOOK_EVERY_S = 0.4;
/** Where the car was, should the game be closed at the wheel. */
const NOTE_EVERY_S = 4;
const TRUCK_S = 5;
const SAME_PLACE_M = 3;
const TOWED_AWAY_M = 7;
/** The road has moved this far under it: it stands on something the map does not know. */
const OTHER_FLOOR_M = 2.5;
/** A friend who had it has got into something else. */
const HANDED_BACK_S = 6;

interface OnOffer {
  readonly listing: Listing;
  readonly spot: KerbSpot;
  readonly car: Car;
}

interface Sold {
  readonly offer: OnOffer;
  readonly name: string;
}

export function createMarketLayer(host: WorldHost): WorldLayer {
  const isStory = host.isCareer === true;
  const isOpen = isStory || host.isFreeRoam === true;
  const seed = Math.floor(Math.random() * 2 ** 31);
  const ledger = createLedger(
    defaultStoryStorage(),
    isStory ? GARAGE_KEYS.story : GARAGE_KEYS.online,
    seed,
  );
  const faults = createFaults(host);
  const owned = new Map<string, Car>();
  const onOffer = new Map<string, OnOffer>();
  /** Somebody else has the wheel of it, and it is drawn as theirs. */
  const away = new Map<string, { unseenS: number }>();
  let driven: { readonly car: Car; readonly model: UsedModel } | null = null;
  let truck: { readonly model: string; readonly to: TowTo; inS: number } | null = null;
  let sold: Sold | null = null;
  let frameNow: WorldFrame | null = null;
  let isHere = false;
  let lookInS = 0;
  let noteInS = 0;
  let readDate: string | null = null;
  let staged = '';
  let shown = '';
  let pinned = '';
  let near: { readonly car: Car; readonly offer: OnOffer | null } | null = null;

  const homeSpot = (): { readonly x: number; readonly z: number } | null =>
    host.places?.saved.home ?? (isStory ? HOME_DOOR : null);

  function readClock(): void {
    if (!isStory) {
      // A clock put back is no reason to take anybody's car away.
      const day = Math.floor(Date.now() / ONLINE_DAY_MS);
      ledger.setDay(Math.max(day, ledger.garage.day));
      return;
    }
    const when = storyDate();
    if (when === null || when === readDate) return;
    readDate = when;
    const day = dayOfCard(when);
    if (day !== null) ledger.setDay(day);
  }

  function kerbFor(model: UsedModel, x: number, z: number, player: Spot | null): KerbSpot | null {
    const { lengthM, widthM } = VEHICLES[model.kind];
    return kerbNear(
      {
        isRoad: (px, pz) => host.isRoad(px, pz),
        isTaken: (px, pz, radiusM) =>
          (player !== null && Math.hypot(px - player.x, pz - player.z) < TOWED_AWAY_M) ||
          isTakenAt(host, px, pz, radiusM),
      },
      x,
      z,
      { long: lengthM / 2, wide: widthM / 2 },
    );
  }

  // --- What the player owns ---------------------------------------------------------------------

  const poseOf = ({ x, y, z, headingRad }: Car): Omit<OwnedVehicle, 'model' | 'paid'> => ({
    x,
    y,
    z,
    headingRad,
  });

  /** On its wheels where it was left, or `null` while the street there is not known yet. */
  function standOwned(one: OwnedVehicle, frame: WorldFrame): Car | null {
    const model = usedModel(one.model);
    if (model === null) return null;
    const car = keptCar(model);
    if (one.isRough === true) {
      const spot = kerbFor(model, one.x, one.z, frame.player);
      if (spot === null) return null;
      standAt(host, car, spot);
      ledger.moved(one.model, poseOf(car));
      return car;
    }
    standAt(host, car, one);
    if (Math.abs(car.y - one.y) > OTHER_FLOOR_M) {
      car.y = one.y;
      car.pitchRad = 0;
      car.bankRad = 0;
    }
    return car;
  }

  function keepOwned(frame: WorldFrame): void {
    const { player } = frame;
    const books = ledger.garage.owned;
    for (const [id, car] of owned) {
      const isMine = books.some(({ model }) => model === id);
      const awayM = Math.hypot(car.x - player.x, car.z - player.z);
      if (!isMine || (awayM > GONE_BEYOND_M && driven?.car !== car)) owned.delete(id);
    }
    for (const one of books) {
      if (owned.has(one.model) || away.has(one.model) || truck?.model === one.model) continue;
      if (Math.hypot(one.x - player.x, one.z - player.z) > STANDS_WITHIN_M) continue;
      const car = standOwned(one, frame);
      if (car !== null) owned.set(one.model, car);
    }
  }

  function drive(model: UsedModel, car: Car): void {
    const isIn = getIn(host, car, {
      back: () => {
        ledger.moved(model.id, poseOf(car));
        if (driven?.car === car) driven = null;
      },
      gone: () => {
        ledger.moved(model.id, poseOf(car));
        owned.delete(model.id);
        away.set(model.id, { unseenS: 0 });
        if (driven?.car === car) driven = null;
      },
    });
    // Whatever was still rolling has just been given back, so this has to come after.
    if (isIn) driven = { car, model };
    noteInS = NOTE_EVERY_S;
    show();
  }

  /** What a friend drives is one car and not two: ours comes back where they left it. */
  function followAway(frame: WorldFrame, deltaS: number): void {
    for (const [id, wait] of away) {
      const look = usedModel(id)?.look;
      const theirs = frame.friendCars?.drawn.find((car) => car.look === look);
      if (theirs !== undefined) {
        if (wait.unseenS > 0 || theirs.speedMps < 0.3) ledger.moved(id, poseOf(theirs));
        wait.unseenS = 0;
        continue;
      }
      wait.unseenS += deltaS;
      if (wait.unseenS > HANDED_BACK_S) away.delete(id);
    }
  }

  function stepTruck(frame: WorldFrame): void {
    if (truck === null) return;
    truck.inS -= frame.deltaS;
    if (truck.inS > 0) return;
    const { model: id, to } = truck;
    truck = null;
    const at = to === 'home' ? homeSpot() : frame.player;
    const model = usedModel(id);
    if (at === null || model === null) return;
    ledger.moved(id, { x: at.x, y: frame.player.y, z: at.z, headingRad: 0, isRough: true });
    owned.delete(id);
    lookInS = 0;
    const word = to === 'home' ? 'home' : 'here';
    host.note(pictured('car', `${model.name}: ${word}`));
  }

  // --- What others sell -------------------------------------------------------------------------

  function keepOffers(frame: WorldFrame): void {
    const { player } = frame;
    const list = ledger.listings();
    for (const [key, { listing, car }] of onOffer) {
      const isUp = list.some((one) => one.key === key);
      const awayM = Math.hypot(car.x - player.x, car.z - player.z);
      if (awayM > GONE_BEYOND_M || !isUp || owned.has(listing.model.id)) onOffer.delete(key);
    }
    for (const listing of list) {
      if (onOffer.has(listing.key)) continue;
      const { x, z } = listing.corner;
      if (Math.hypot(x - player.x, z - player.z) > STANDS_WITHIN_M) continue;
      const spot = kerbFor(listing.model, x, z, player);
      if (spot === null) continue;
      const car = keptCar(listing.model);
      standAt(host, car, spot);
      onOffer.set(listing.key, { listing, spot, car });
    }
  }

  function pay(offer: OnOffer): void {
    const { listing, spot, car } = offer;
    const price = ledger.priceOf(listing);
    if (!host.wallet.spend(price)) {
      host.note(pictured('coin', `${listing.seller.name} wants $${String(price)}`));
      return;
    }
    const isAgreed = ledger.garage.deal?.key === listing.key;
    ledger.bought(listing, price, poseOf(car));
    onOffer.delete(listing.key);
    owned.set(listing.model.id, car);
    sold = { offer: { listing, spot, car }, name: listing.seller.name };
    playMarketSound('keys');
    host.haptics.play('carDoor');
    host.note(pictured('car', listing.model.name));
    if (isAgreed) host.phone?.clearWaypoint();
    near = null;
    lookInS = 0;
  }

  function personOf({ listing, spot, car }: OnOffer, isSold: boolean): StagedPerson {
    const { seller, model } = listing;
    const price = ledger.priceOf(listing);
    const outM = car.spec.widthM / 2 + 0.95;
    // By the front door and not in it.
    const alongM = -car.spec.lengthM * 0.28;
    const at = {
      x: spot.x + spot.outX * outM + Math.sin(spot.headingRad) * alongM,
      z: spot.z + spot.outZ * outM + Math.cos(spot.headingRad) * alongM,
      headingRad: Math.atan2(-spot.outX, -spot.outZ),
    };
    const who = { id: seller.person, at, name: seller.name, role: '' };
    if (isSold) return { ...who, says: ['No refunds. I have already deleted the app.'] };
    const isShort = host.wallet.dollars < price;
    const isAgreed = ledger.garage.deal?.key === listing.key;
    return {
      ...who,
      says: [isAgreed ? 'You are the one from the app.' : model.says, `$${String(price)}.`],
      replies: isShort
        ? [{ say: 'Next week.', answer: ['That is what they all say.'] }]
        : [
            { say: `Here. $${String(price)}.`, answer: ['Mind the clutch. And the rest.'] },
            { say: 'Just looking.', answer: ['Looking is free.'] },
          ],
      onHeard: (choice) => {
        if (choice === 0 && !isShort && onOffer.has(listing.key)) {
          pay({ listing, spot, car });
        }
      },
    };
  }

  function stageSellers({ player }: WorldFrame): void {
    const isClose = ({ car }: OnOffer): boolean =>
      Math.hypot(car.x - player.x, car.z - player.z) < SELLER_WITHIN_M;
    const list = [...onOffer.values()].filter(isClose);
    if (sold !== null && !isClose({ ...sold.offer, car: sold.offer.car })) sold = null;
    const { dollars } = host.wallet;
    const next = [
      ...list.map(({ listing }) => {
        const price = ledger.priceOf(listing);
        const isAgreed = ledger.garage.deal?.key === listing.key;
        return `${listing.key} ${String(price)} ${String(isAgreed)} ${String(dollars < price)}`;
      }),
      sold === null ? '' : `sold ${sold.offer.listing.key}`,
    ].join('|');
    if (next === staged) return;
    staged = next;
    host.stage('market', [
      ...list.map((one) => personOf(one, false)),
      ...(sold === null ? [] : [personOf(sold.offer, true)]),
    ]);
  }

  // --- For the traffic, the map and the phone ---------------------------------------------------

  function show(): void {
    const all = [...owned.values(), ...[...onOffer.values()].map(({ car }) => car)];
    const next = `${all.map(({ id }) => id).join()} ${String(driven?.car.id ?? 0)}`;
    if (next === shown) return;
    shown = next;
    const { x, z } = frameNow?.player ?? { x: 0, z: 0 };
    const awayM = (car: Car): number =>
      car === driven?.car ? -1 : Math.hypot(car.x - x, car.z - z);
    const cars = all.sort((a, b) => awayM(a) - awayM(b)).slice(0, MOST_OF.market);
    reportFleet('market', { cars, driven: driven?.car ?? null });
  }

  function placeOf(key: string, corner: Listing['corner']): { x: number; z: number } {
    const car = onOffer.get(key)?.car;
    return car === undefined ? { x: corner.x, z: corner.z } : { x: car.x, z: car.z };
  }

  /** What is owned, and what is agreed. Adverts are for the app, or the map would be all adverts. */
  function pin(): void {
    const { owned: books, deal } = ledger.garage;
    const wanted = deal === null ? null : ledger.listings().find(({ key }) => key === deal.key);
    const pins: MapPin[] = books
      .filter(({ model }) => driven?.model.id !== model)
      .map(({ model, x, z }) => ({
        id: `own-${model}`,
        name: usedModel(model)?.name ?? '',
        kind: 'spot',
        own: 'drive',
        note: 'Yours',
        x,
        z,
      }));
    if (wanted != null) {
      pins.push({
        id: `deal-${wanted.key}`,
        name: wanted.model.name,
        kind: 'spot',
        own: 'drive',
        note: `${wanted.seller.name}, $${String(ledger.priceOf(wanted))}`,
        ...placeOf(wanted.key, wanted.corner),
      });
    }
    const next = pins.map(({ id, x, z }) => `${id} ${x.toFixed(0)} ${z.toFixed(0)}`).join();
    if (next === pinned) return;
    pinned = next;
    reportMarketPins('market', pins);
    // The way there was to about there. Now it is known at which kerb they stand.
    const marked = host.phone?.waypoint;
    const moved = pins.find(({ id }) => id === marked?.id);
    if (moved === undefined || marked == null) return;
    if (Math.hypot(moved.x - marked.x, moved.z - marked.z) < SAME_PLACE_M) return;
    host.phone?.clearWaypoint();
    host.phone?.toggleWaypoint(moved);
  }

  const desk: MarketDesk = {
    get version() {
      return ledger.version;
    },
    get garage() {
      return ledger.garage;
    },
    listings: () => ledger.listings(),
    haggleOf: (listing) => ledger.haggleOf(listing),
    priceOf: (listing) => ledger.priceOf(listing),
    offer: (listing, dollars) => ledger.offer(listing, dollars),
    agree: (listing) => {
      ledger.agree(listing);
    },
    callOff: () => {
      ledger.callOff();
    },
    placeOf,
    isDriven: (model) => driven?.model.id === model || away.has(model),
    get hasHome() {
      return homeSpot() !== null;
    },
    tow(model, to): boolean {
      if (truck !== null || desk.isDriven(model) || (to === 'home' && homeSpot() === null)) {
        return false;
      }
      host.wallet.spend(Math.min(TOW_DOLLARS, host.wallet.dollars));
      truck = { model, to, inS: TRUCK_S };
      return true;
    },
    sell(model): number | null {
      if (desk.isDriven(model) || truck?.model === model) return null;
      const dollars = ledger.sold(model);
      owned.delete(model);
      if (dollars > 0) host.wallet.earn(dollars);
      show();
      return dollars;
    },
  };

  function leave(): void {
    owned.clear();
    onOffer.clear();
    driven = null;
    near = null;
    sold = null;
    staged = '';
    shown = '';
    pinned = '';
    host.stage('market', []);
    reportFleet('market', null);
    reportMarketPins('market', null);
  }

  // The phone is taken out indoors as well.
  if (isOpen) reportMarketDesk(desk);

  return {
    id: 'market',

    enter(world): void {
      leave();
      isHere = isOpen && world === 'city';
    },

    update(frame): void {
      if (!isHere || frame.world !== 'city') return;
      frameNow = frame;
      const { player, deltaS } = frame;
      lookInS -= deltaS;
      if (lookInS <= 0) {
        lookInS = LOOK_EVERY_S;
        readClock();
        followAway(frame, LOOK_EVERY_S);
        keepOwned(frame);
        keepOffers(frame);
        stageSellers(frame);
        show();
        pin();
      }
      stepTruck(frame);
      if (driven !== null) {
        const { car, model } = driven;
        if (player.mode === 'driving') faults.update(frame, car, model.fault);
        noteInS -= deltaS;
        if (noteInS <= 0) {
          noteInS = NOTE_EVERY_S;
          ledger.moved(model.id, poseOf(car));
        }
      }
      const mayTake = player.mode === 'onFoot' && player.alive && !player.flying && !frame.held;
      if (!mayTake || host.mayLend !== true) {
        near = null;
        return;
      }
      const offers = [...onOffer.values()];
      const all = [...owned.values(), ...offers.map(({ car }) => car)];
      const found = nearest(frame, all, driven?.car ?? null);
      near =
        found === null
          ? null
          : { car: found.car, offer: offers.find(({ car }) => car === found.car) ?? null };
    },

    prompt(): string | null {
      if (near === null) return null;
      const { car, offer } = near;
      if (offer !== null) {
        const { listing } = offer;
        return `to give ${listing.seller.name} $${String(ledger.priceOf(listing))}`;
      }
      return car.kind === 'cyclist' ? 'to get on' : 'to get in';
    },

    interact(): boolean {
      if (near === null) return false;
      const { car, offer } = near;
      if (offer !== null) {
        pay(offer);
        return true;
      }
      const [id] = [...owned].find(([, one]) => one === car) ?? [];
      const model = id === undefined ? null : usedModel(id);
      if (model === null) return false;
      near = null;
      drive(model, car);
      return true;
    },

    hear(): void {
      if (driven !== null && frameNow?.player.mode === 'driving') {
        faults.honked(driven.model.fault);
      }
    },

    dispose(): void {
      leave();
      reportMarketDesk(null);
    },
  };
}
