/**
 * What there is to do at the airport besides flying: buy something, ride the AirTrain round its
 * four stops, look down from the terrace or the tower, and scratch the ears of a pig.
 */

import type { Room, WorldFrame, WorldHost, WorldPose } from '../runtime/world-layer.js';
import type { Blocker } from '../world/blockers.js';

import { countersOf, type Counter } from './counters.js';
import { TRAIN_LIFT_A } from './hall-plan.js';
import { createFigures, type Figures } from './figures.js';
import { CONTROLLERS, HEIGHTS, SCOPES, type Height } from './heights.js';
import { createPig, type Pig } from './pig.js';
import { createRental, RENT_DOLLARS, type Rental } from './rental.js';
import { DOOR_Z, FLOOR_Y, FRONT_X, type TerminalId } from './site.js';
import {
  HALL,
  localA,
  localB,
  terminalOf,
  TERMINALS,
  turnOf,
  worldX,
  worldZ,
  type Terminal,
} from './terminals.js';
import { carAt, GUIDE_Y, STATIONS, type Train } from './train.js';

/** In front of the lift doors, and where somebody comes out of them. */
export const LIFT_SPOT = Object.freeze({ a: TRAIN_LIFT_A, b: -HALL.half + 1.6, reachM: 1.8 });
const OUT_B = -HALL.half + 2.4;
/** The eyes of whoever stands at the front window: from the middle of the first car, and up. */
const AHEAD_M = 4;
const EYES_M = 2.12;
/** The city is fetched round whoever rides, if not with every frame. */
const ALONG_S = 0.5;
/** Further than this from the train and somebody else has moved them. */
const LOST_M = 45;

const STATION_OF: Readonly<Record<TerminalId, string>> = {
  t1: 'TERMINAL 1',
  t2: 'TERMINAL 2',
  t3: 'TERMINAL 3',
  intlA: 'INTERNATIONAL',
  intlG: 'INTERNATIONAL',
};
const SPOKEN: Readonly<Record<string, string>> = {
  'TERMINAL 1': 'Terminal 1',
  'TERMINAL 2': 'Terminal 2',
  'TERMINAL 3': 'Terminal 3',
  INTERNATIONAL: 'the International Terminal',
};
const spoken = (name: string): string => SPOKEN[name] ?? name;

/** Which hall a stop is over. The international one has two, so it is the one their gate is in. */
export function hallOf(station: string, wanted: TerminalId): Terminal {
  if (STATION_OF[wanted] === station) return terminalOf(wanted);
  return TERMINALS.find(({ id }) => STATION_OF[id] === station) ?? terminalOf('t2');
}

const HEADSETS = [
  [0xe3b48f, 0xf0ede6, 0x3a2a20],
  [0x744a30, 0x9fb4c0, 0x1d1a18],
  [0xc68a5e, 0xe9dcc0, 0x8d8d88],
] as const;

export interface OutingsHere {
  /** The hall they are in, and whether they are in it. */
  readonly terminal: TerminalId;
  readonly isInside: boolean;
  /** What they do for their flight comes before all this. */
  readonly isBusy: boolean;
  /** Where the flight they hold a pass for goes from. */
  readonly from: TerminalId | null;
}

type Offer =
  | { readonly kind: 'counter'; readonly counter: Counter }
  | { readonly kind: 'rent' }
  | { readonly kind: 'board' }
  | { readonly kind: 'alight'; readonly at: Terminal; readonly name: string }
  | { readonly kind: 'up' | 'down'; readonly height: Height }
  | { readonly kind: 'pig' };

export interface Outings {
  readonly room: Room | null;
  readonly inSeat: boolean;
  /** Up on the terrace or in the tower. */
  readonly height: Height['id'] | null;
  update(frame: Readonly<WorldFrame>, here: OutingsHere): void;
  prompt(): string | null;
  interact(): boolean;
  /** The rented car, wherever in the city it was left. */
  collectBlockers(x: number, z: number, radiusM: number, out: Blocker[]): void;
  vacate(): void;
  dispose(): void;
}

export function createOutings(
  host: WorldHost,
  train: Train,
  pig: Pig = createPig(host),
  people: typeof createFigures = createFigures,
  rental: Rental = createRental(host),
): Outings {
  const counters = new Map(TERMINALS.map((t) => [t.id, countersOf(t)]));
  /** How often each counter has been to. */
  const visits = new Map<string, number>();
  let offer: Offer | null = null;
  let height: Height | null = null;
  let isRiding = false;
  let alongS = 0;
  let bound = '';
  let here: OutingsHere = { terminal: 't2', isInside: false, isBusy: false, from: null };

  let watch: Figures | null = null;

  /** Those in the tower, who are only there for whoever goes up. */
  function manTower(elapsedS: number): void {
    const isUp = height?.id === 'tower';
    if (watch !== null) watch.mesh.visible = isUp;
    if (!isUp) return;
    if (watch === null) {
      const at = { x: FRONT_X, y: FLOOR_Y, z: DOOR_Z };
      const looks = HEADSETS.map(([skin, top, hair]) => ({
        wears: { skin, top, hair, legs: 0x35404c, pack: top },
        isStaff: true,
      }));
      watch = people(host, 'airport-controllers', at, looks, 19);
      watch.mesh.castShadow = false;
      host.budget.addMergedStatic(watch.mesh.name, watch.mesh, 'the controllers in the tower');
    }
    watch.clear();
    CONTROLLERS.forEach(({ x, z, yaw }, n) => {
      const bearing = Math.sin(elapsedS * 0.23 + n * 2.1) > 0.55 ? 'point' : 'hold';
      watch?.put(n, { x, y: HEIGHTS[1]?.y ?? 0, z, yaw, walkedM: null, bearing }, elapsedS);
    });
    watch.show();
  }

  function go(pose: WorldPose, y: number, onThere: () => void): void {
    offer = null;
    host.mixer.cue('slidingDoor', { strength: 0.6 });
    if (host.whisk !== undefined) {
      host.whisk(pose, y, onThere);
      return;
    }
    onThere();
    host.movePlayer(pose, y);
  }

  function board(): void {
    const name = STATION_OF[here.terminal];
    const station = STATIONS.find((one) => one.name === name);
    if (station === undefined) return;
    go({ x: station.x, z: station.z, headingRad: station.heading }, GUIDE_Y, () => {
      train.call(name);
      isRiding = true;
      alongS = ALONG_S;
      bound = name;
    });
  }

  function alight(t: Terminal): void {
    const pose = {
      x: worldX(t, LIFT_SPOT.a, OUT_B),
      z: worldZ(t, LIFT_SPOT.a, OUT_B),
      headingRad: turnOf(t),
    };
    go(pose, FLOOR_Y, () => {
      isRiding = false;
    });
  }

  function buy(counter: Counter): void {
    const { cost, gives, says, id } = counter;
    const { inventory, wallet, mixer, haptics } = host;
    const isForBag = gives === 'coffee' || gives === 'drink';
    if (isForBag && inventory.full) {
      host.note('Your bag is full');
      mixer.cue('refused', { strength: 0.5 });
      return;
    }
    if (cost > 0 && !wallet.spend(cost)) {
      host.note(`That is $${String(cost)}. Airport prices.`);
      mixer.cue('refused', { strength: 0.5 });
      return;
    }
    const key = `${here.terminal}-${id}`;
    const times = visits.get(key) ?? 0;
    visits.set(key, times + 1);
    if (cost > 0) mixer.cue('till', { strength: 0.6 });
    haptics.play('menuMove');
    if (isForBag) inventory.add(gives);
    if (gives === 'meal') host.eat?.();
    host.note(says[times % says.length] ?? '');
  }

  function rent(): void {
    const t = terminalOf(here.terminal);
    if (!host.wallet.spend(RENT_DOLLARS)) {
      host.note(`That is $${String(RENT_DOLLARS)}. The insurance is extra.`);
      host.mixer.cue('refused', { strength: 0.5 });
      return;
    }
    host.mixer.cue('till', { strength: 0.6 });
    go(rental.rent(t), FLOOR_Y, () => undefined);
  }

  function counterNear(list: readonly Counter[], a: number, b: number): Offer | null {
    let best: Counter | null = null;
    let least = Infinity;
    for (const one of list) {
      const away = Math.hypot(one.a - a, one.b - b);
      if (away < one.reachM && away < least) [best, least] = [one, away];
    }
    if (best === null) return null;
    return best.id === 'rental' && rental.isOpen
      ? { kind: 'rent' }
      : { kind: 'counter', counter: best };
  }

  const isAt = (spot: { x: number; z: number; reachM: number }, x: number, z: number): boolean =>
    Math.hypot(spot.x - x, spot.z - z) < spot.reachM;

  function look(x: number, y: number, z: number): Offer | null {
    if (height !== null) {
      if (isAt(height.top, x, z)) return { kind: 'down', height };
      const t2 = terminalOf('t2');
      return height.id === 'terrace' ? counterNear(SCOPES, localA(t2, x, z), localB(t2, x, z)) : null;
    }
    if (here.isBusy || Math.abs(y - FLOOR_Y) > 2) return null;
    const up = HEIGHTS.find(({ id, foot }) => (id === 'tower' || here.isInside) && isAt(foot, x, z));
    if (up !== undefined) return { kind: 'up', height: up };
    if (!here.isInside) return null;
    if (pig.isNear(x, z)) return { kind: 'pig' };
    const t = terminalOf(here.terminal);
    const [a, b] = [localA(t, x, z), localB(t, x, z)];
    if (Math.hypot(a - LIFT_SPOT.a, b - LIFT_SPOT.b) < LIFT_SPOT.reachM) return { kind: 'board' };
    return counterNear(counters.get(t.id) ?? [], a, b);
  } // prettier-ignore

  function ride(frame: Readonly<WorldFrame>): void {
    const at = carAt(train.at, 0);
    if (Math.hypot(frame.player.x - at.x, frame.player.z - at.z) > LOST_M) {
      isRiding = false;
      return;
    }
    frame.camera.position.set(
      at.x + Math.sin(at.headingRad) * AHEAD_M,
      GUIDE_Y + EYES_M,
      at.z + Math.cos(at.headingRad) * AHEAD_M,
    );
    const next = train.bound?.name ?? '';
    if (next !== bound) {
      bound = next;
      host.mixer.doorChime();
      host.note(`Next stop: ${spoken(next)}`);
    }
    const stop = train.stop;
    offer =
      stop === null
        ? null
        : { kind: 'alight', at: hallOf(stop.name, here.from ?? here.terminal), name: stop.name };
    alongS -= frame.deltaS;
    if (alongS > 0) return;
    alongS = ALONG_S;
    host.movePlayer({ x: at.x, z: at.z, headingRad: at.headingRad }, GUIDE_Y);
  }

  function vacate(): void {
    offer = null;
    height = null;
    isRiding = false;
  }

  return {
    get room() {
      return height?.room ?? null;
    },
    get inSeat() {
      return isRiding;
    },
    get height() {
      return height?.id ?? null;
    },
    update(frame, now) {
      here = now;
      rental.update(frame);
      const { x, y, z, alive, mode, flying } = frame.player;
      if (frame.world !== 'city' || !alive || flying || mode !== 'onFoot') {
        vacate();
        pig.update(frame, null);
        return;
      }
      pig.update(frame, now.isInside ? now.terminal : null);
      if (isRiding) {
        ride(frame);
        return;
      }
      manTower(frame.elapsedS);
      const isUp = height !== null && height.room.floorAt(x, z) !== null && y > height.y - 3;
      if (!isUp) height = null;
      offer = look(x, y, z);
    },
    prompt() {
      if (offer === null) return rental.prompt();
      switch (offer.kind) {
        case 'counter':
          return offer.counter.prompt;
        case 'rent':
          return `to rent a car, $${String(RENT_DOLLARS)}`;
        case 'board':
          return 'to take the AirTrain';
        case 'alight':
          return `to get off at ${spoken(offer.name)}`;
        case 'up':
          return offer.height.up;
        case 'down':
          return offer.height.down;
        case 'pig':
          return pig.prompt;
      }
    },
    interact() {
      const what = offer;
      if (what === null) return rental.interact();
      switch (what.kind) {
        case 'counter':
          buy(what.counter);
          break;
        case 'rent':
          rent();
          break;
        case 'board':
          board();
          break;
        case 'alight':
          alight(what.at);
          break;
        case 'up':
          go(what.height.arrive, what.height.y, () => {
            height = what.height;
          });
          break;
        case 'down':
          go(what.height.back, FLOOR_Y, () => {
            height = null;
          });
          break;
        case 'pig':
          pig.pet();
      }
      return true;
    },
    collectBlockers: rental.collectBlockers,
    vacate,
    dispose() {
      vacate();
      if (watch !== null) {
        host.budget.remove(watch.mesh.name);
        watch.mesh.geometry.dispose();
      }
      pig.dispose();
      rental.dispose();
    },
  };
}
