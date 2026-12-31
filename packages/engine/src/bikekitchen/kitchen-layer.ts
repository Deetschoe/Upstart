/**
 * The free bicycles of the Bike Kitchen: two lean on its wall, and there are always two. Each
 * lasts a few minutes of riding, says so all the way, and is left lying where it gave up.
 *
 * The workshop itself is one of the places, see `plan.ts`. The traffic draws the bicycles.
 */

import { createDoorFade } from '../places/door-fade.js';
import { beside } from '../places/wall-foot.js';
import type { WorldFrame, WorldHost, WorldLayer } from '../runtime/world-layer.js';
import type { Car } from '../traffic/driving.js';
import { getIn, isTakenAt, keptCar, mayTake, nearest, standAt } from '../vehicle/kept.js';
import { MOST_OF, reportFleet, reportMarketPins } from '../vehicle/market-bus.js';
import { FREE_BICYCLES } from '../vehicle/used-models.js';
import { createRust, type Rust } from './rust.js';
import { KITCHEN_DOOR, KITCHEN_FRONT_M, KITCHEN_NAME, KITCHEN_RACK } from './site.js';
import { chainSlips, dies, fallsOver, pedalStroke, rattle, startsToGo, thump } from './sounds.js';
import { foundKitchen, kitchenBook, newBook, openBook, takeAsked, wornOut } from './state.js';

const STANDS_WITHIN_M = 90;
const GONE_BEYOND_M = 170;
/** Nobody should see where the next one comes from. */
const REFILL_FROM_M = 20;
const LOOK_EVERY_S = 0.4;
/** The rooms hang far under the streets: see `ROOM_Y` in `layers/places-layer.ts`. */
const INDOORS_BELOW_M = -60;
/** How far from the wall one is when somebody gets on, and how far it is turned to the street. */
const TAKEN_OUT_M = 2;
const TAKEN_TURN_RAD = 0.4;
const LEAN_RAD = 0.16;
const LIES_RAD = 1.42;
/** The bars hold it off the road. */
const LIES_UP_M = 0.1;
/** A bicycle keeps this much of a push after a second: see `LEAN_TAU_S` in `vehicle/bike.ts`. */
const LEAN_TAU_S = 0.06;
const TOP_MPS = 7.5;
/** With nothing driving it any more. */
const DEAD_KEEPS = 0.08;
const STOPPED_MPS = 0.7;
const ROLLS_ON_S = 3;

interface Free {
  readonly car: Car;
  readonly rust: Rust;
  /** Which way it fell. */
  side: 1 | -1;
}

export function createKitchenLayer(host: WorldHost): WorldLayer {
  const isOpen = host.isCareer === true || host.isFreeRoam === true;
  const fade = createDoorFade(host.container);
  const rack: (Free | null)[] = KITCHEN_RACK.map(() => null);
  /** Left somewhere with life in them, and left somewhere without. */
  let astray: Free | null = null;
  let dead: Free[] = [];
  let driven: Free | null = null;
  let deadForS = 0;
  let near: Free | null = null;
  let isHere = false;
  /** Whether the rack has been filled since they came into sight of it. */
  let isStocked = false;
  let lookInS = 0;
  let made = Math.floor(Math.random() * FREE_BICYCLES.length);
  let shown = '';
  let hasPin = false;
  /** Asked for indoors: outside by now, and about to be put on it. */
  let isGiving = false;
  let halfTurns = 0;
  let rattleInS = 1;
  let slipInS = 6;
  let wobbleS = 0;

  function spotOf(i: number): { x: number; z: number; headingRad: number } {
    const at = KITCHEN_RACK[i] ?? { alongM: 0, outM: 1 };
    // The wall is on its right, which is the way it leans.
    return {
      ...beside(KITCHEN_DOOR, at.alongM, at.outM),
      headingRad: KITCHEN_DOOR.headingRad - Math.PI / 2,
    };
  }

  const awayM = ({ x, z }: { x: number; z: number }, { player }: WorldFrame): number =>
    Math.hypot(x - player.x, z - player.z);

  const isIndoors = ({ player }: WorldFrame): boolean => player.y < INDOORS_BELOW_M;

  function keepRack(frame: WorldFrame): void {
    const doorM = awayM(KITCHEN_DOOR, frame);
    const isFar = doorM > GONE_BEYOND_M;
    const step = beside(KITCHEN_DOOR, 0, 2.3);
    const stepY = host.streetAt(step.x, step.z) + 0.02;
    rack.forEach((one, i) => {
      if (isFar) {
        rack[i] = null;
        return;
      }
      const spot = spotOf(i);
      const isSeen = awayM(spot, frame) < REFILL_FROM_M && !isIndoors(frame);
      if (one === null) {
        // The first two are there before anybody comes near enough to look.
        const isDue = awayM(spot, frame) < STANDS_WITHIN_M && (!isSeen || !isStocked);
        if (!isDue) return;
        made += 1;
        const model = FREE_BICYCLES[made % FREE_BICYCLES.length];
        if (model === undefined) return;
        rack[i] = { car: keptCar(model), rust: createRust(Math.random), side: 1 };
      }
      const car = rack[i]?.car;
      if (car === undefined) return;
      // Again every time: the pavement by the door is only known once the front is up.
      standAt(host, car, spot);
      // On the doorstep, which is as level as the front it belongs to, and the pavement is not.
      car.y = stepY;
      car.rollRad = LEAN_RAD;
    });
    isStocked = doorM < STANDS_WITHIN_M - KITCHEN_FRONT_M;
  }

  function show(): void {
    const all = [driven, ...rack, astray, ...dead].filter((one) => one !== null);
    const next = `${all.map(({ car }) => car.id).join()} ${String(driven?.car.id ?? 0)}`;
    if (next === shown) return;
    shown = next;
    reportFleet('kitchen', {
      cars: all.map(({ car }) => car).slice(0, MOST_OF.kitchen),
      driven: driven?.car ?? null,
    });
  }

  function pin(): void {
    if (hasPin || !kitchenBook().found) return;
    hasPin = true;
    const { x, z } = beside(KITCHEN_DOOR, 0, 1.4);
    const { headingRad } = KITCHEN_DOOR;
    reportMarketPins('kitchen', [
      { id: 'bike-kitchen', name: KITCHEN_NAME, kind: 'spot', own: 'drive', x, z, headingRad },
    ]);
  }

  function rideOff(free: Free): void {
    const at = rack.indexOf(free);
    const from = KITCHEN_RACK[at];
    if (from !== undefined) {
      // Off the wall and pointing out, or the first turn of the pedals ends in the next bicycle.
      const { headingRad } = spotOf(at);
      standAt(host, free.car, {
        ...beside(KITCHEN_DOOR, from.alongM, TAKEN_OUT_M),
        headingRad: headingRad + TAKEN_TURN_RAD,
      });
    }
    const isOn = getIn(host, free.car, {
      back: () => {
        if (driven !== free) return;
        driven = null;
        if (free.rust.isDead) lieDown(free);
        else astray = free;
        lookInS = 0;
      },
      gone: () => {
        if (driven === free) driven = null;
        lookInS = 0;
      },
    });
    if (!isOn) return;
    // Giving the last one back comes first, so this has to be after it.
    if (at >= 0) rack[at] = null;
    if (astray === free) astray = null;
    driven = free;
    deadForS = 0;
    halfTurns = Math.floor(free.car.rearSpinRad / Math.PI);
    foundKitchen();
    show();
  }

  /** Out to the first one on the wall, in the dark, and onto it. */
  function give(frame: WorldFrame): void {
    if (host.mayLend !== true) return;
    fade.run(() => {
      if (rack[0] === null) {
        isStocked = false;
        keepRack(frame);
      }
      const { x, z } = beside(KITCHEN_DOOR, KITCHEN_RACK[0]?.alongM ?? 0, 1.7);
      const { headingRad } = spotOf(0);
      host.movePlayer({ x, z, headingRad, lookRad: headingRad });
      isGiving = true;
    });
  }

  function complain(deltaS: number, { car, rust }: Free): void {
    const speed = Math.abs(car.speedMps);
    const pace = Math.min(1, speed / TOP_MPS);
    const { failing, end } = rust;
    const now = Math.floor(car.rearSpinRad / Math.PI);
    if (now !== halfTurns) {
      halfTurns = now;
      pedalStroke(now % 2 === 0, pace, failing);
      if (end === 'egg' && failing > 0) thump(failing);
      if (end === 'clunk' && failing > 0.2 && now % 2 === 0) thump(failing * 0.7);
    }
    if (speed < 0.8) return;
    rattleInS -= deltaS * (0.6 + pace * 1.4);
    if (rattleInS <= 0) {
      rattleInS = 0.7 + Math.random() * 1.1;
      rattle(pace);
    }
    slipInS -= deltaS * (end === 'chain' && failing > 0 ? 6 : 1);
    if (slipInS <= 0) {
      slipInS = 7 + Math.random() * 9;
      chainSlips();
      host.slowRide?.(0.82);
      host.push?.('ride', 0, 0, 0, 0.05);
    }
    wobble(deltaS, speed, failing * (end === 'egg' ? 1 : 0.45));
  }

  /** Never quite straight, and by the end not at all. */
  function wobble(deltaS: number, speed: number, failing: number): void {
    wobbleS += deltaS * (0.7 + speed * 0.16);
    const sway = Math.sin(wobbleS * 5.1) * 0.6 + Math.sin(wobbleS * 8.3) * 0.4;
    const calm = host.lessMotion?.() === true ? 0.35 : 1;
    const leanRad = (0.028 + failing * 0.12) * sway * calm;
    const turnRadPerS = (0.05 + failing * 0.32) * sway;
    host.push?.('ride', 0, 0, turnRadPerS * deltaS, (leanRad * deltaS) / LEAN_TAU_S);
  }

  /** Off it, on the side where there is room. The bicycle follows once it is given back. */
  function stepOff(free: Free, frame: WorldFrame): void {
    const { car } = free;
    const [sin, cos] = [Math.sin(car.headingRad), Math.cos(car.headingRad)];
    const side = isTakenAt(host, car.x + cos * 1.1, car.z - sin * 1.1, 0.3) ? -1 : 1;
    free.side = side;
    wornOut();
    host.movePlayer(
      {
        x: car.x + cos * side * 0.95,
        z: car.z - sin * side * 0.95,
        headingRad: Math.atan2(-cos * side, sin * side),
        lookRad: Math.atan2(frame.forwardX, frame.forwardZ),
      },
      frame.player.y,
    );
  }

  function lieDown(free: Free): void {
    const { car, side } = free;
    standAt(host, car, { x: car.x, z: car.z, headingRad: car.headingRad });
    // Away from whoever has just stepped off it.
    car.rollRad = LIES_RAD * side;
    car.y += LIES_UP_M;
    dead = [free, ...dead.filter((one) => one !== free)].slice(0, 2);
    fallsOver();
    host.haptics.play('carDoor');
    show();
  }

  function ride(frame: WorldFrame, free: Free): void {
    const { deltaS } = frame;
    const { car, rust } = free;
    if (rust.isDead) {
      deadForS += deltaS;
      host.slowRide?.(DEAD_KEEPS ** deltaS);
      wobble(deltaS, Math.abs(car.speedMps), 0.6);
      if (Math.abs(car.speedMps) < STOPPED_MPS || deadForS > ROLLS_ON_S) stepOff(free, frame);
      return;
    }
    complain(deltaS, free);
    const what = rust.ride(deltaS, car.speedMps);
    if (what === 'going') startsToGo();
    if (what === 'gone') {
      deadForS = 0;
      dies(rust.end);
      host.push?.('ride', 0, 0, 0, 0.09);
    }
  }

  function clear(): void {
    rack.fill(null);
    astray = driven = near = null;
    dead = [];
    shown = '';
    hasPin = false;
    isGiving = false;
    isStocked = false;
    fade.forget();
    reportFleet('kitchen', null);
    reportMarketPins('kitchen', null);
  }

  if (isOpen) openBook(host.isCareer === true);

  return {
    id: 'bike-kitchen',

    startOver(story): void {
      if (isOpen && story === 'career') newBook();
    },

    enter(world): void {
      clear();
      isHere = isOpen && world === 'city';
    },

    update(frame): void {
      fade.step(frame.held ? 0 : frame.deltaS);
      if (!isHere || frame.world !== 'city') return;
      if (takeAsked()) give(frame);
      const { player, deltaS } = frame;
      lookInS -= deltaS;
      if (lookInS <= 0) {
        lookInS = LOOK_EVERY_S;
        keepRack(frame);
        if (astray !== null && awayM(astray.car, frame) > GONE_BEYOND_M) astray = null;
        dead = dead.filter(({ car }) => awayM(car, frame) < GONE_BEYOND_M);
        show();
        pin();
      }
      if (driven !== null) {
        if (player.mode === 'driving' && !frame.held) ride(frame, driven);
        near = null;
        return;
      }
      if (!mayTake(host, frame)) {
        near = null;
        return;
      }
      if (isGiving) {
        isGiving = false;
        const [first] = rack;
        if (first != null) rideOff(first);
        return;
      }
      const all = [...rack, astray].filter((one) => one !== null);
      const found = nearest(frame, all.map(({ car }) => car), null); // prettier-ignore
      near = all.find(({ car }) => car === found?.car) ?? null;
    },

    prompt: () => (near === null ? null : 'to take a free one'),

    interact(): boolean {
      if (near === null) return false;
      const free = near;
      near = null;
      rideOff(free);
      return true;
    },

    dispose(): void {
      clear();
      fade.dispose();
    },
  };
}
