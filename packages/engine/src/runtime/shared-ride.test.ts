import {
  WHEEL,
  askSeat,
  withoutFriend,
  type FriendRide,
  type PlayerId,
  type SeatAsk,
  type SharedCar,
} from '@upstart/shared';
import { Group, Scene } from 'three';
import { describe, expect, it } from 'vitest';

import { createFriendRides } from '../net/friend-rides.js';
import { createMaterialRegistry } from '../render/materials.js';
import { SceneBudget } from '../render/scene-budget.js';

import { createSharedRide, type DrivenCar } from './shared-ride.js';

const STEP_S = 1 / 60;
const OWN: FriendRide = { kind: 'car', paint: 0 };
const VAN: FriendRide = { kind: 'van', paint: 3 };

/** Somebody with a body, a car of their own, and cars to steal. */
function person() {
  const scene = new Scene();
  const rides = createFriendRides({
    scene,
    budget: new SceneBudget(scene),
    materials: createMaterialRegistry(),
    ground: { heightAt: () => 0, isClear: () => () => true },
  });
  const own = { body: {}, frame: new Group() };
  let mode: 'onFoot' | 'driving' | 'passenger' = 'onFoot';
  let driven: DrivenCar | null = null;
  const at = { x: 0, z: 0, alive: true };
  const seen = { ownShown: true, dropped: [] as object[] };

  const wheelOf = (ride: FriendRide, body: object, frame: Group, speedMps = 0): DrivenCar => ({
    ride,
    body,
    frame,
    isKept: true,
    get at() {
      const { x, y, z } = frame.position;
      return { x, y, z, headingRad: 0, speedMps };
    },
  });
  const sitDown = (): void => {
    mode = 'passenger';
    driven = null;
  };
  const shared = createSharedRide({
    rides,
    mode: () => mode,
    driven: () => driven,
    own,
    showOwn: (isHere) => (seen.ownShown = isHere),
    placeOwn: ({ position }) => own.frame.position.copy(position),
    letGo: (body) => {
      seen.dropped.push(body);
      if (driven?.body === body) sitDown();
    },
    takeWheel: ({ id, ride }) => {
      const body = rides.bodyOf(id);
      if (body === null) return false;
      mode = 'driving';
      if (ride.kind === 'car') {
        own.frame.position.copy(body.frame.position);
        seen.ownShown = true;
        driven = wheelOf(ride, own.body, own.frame);
      } else {
        const frame = new Group();
        frame.position.copy(body.frame.position);
        driven = wheelOf(ride, {}, frame);
      }
      return true;
    },
    sitDown,
    standUp: () => (mode = 'onFoot'),
  });
  return {
    shared,
    rides,
    own,
    at,
    seen,
    get mode() {
      return mode;
    },
    drive(ride: FriendRide = OWN, z = 0): void {
      mode = 'driving';
      const frame = ride === OWN ? own.frame : new Group();
      frame.position.z = z;
      driven = wheelOf(ride, ride === OWN ? own.body : {}, frame);
    },
    /** By whatever: a door, an arrest, a train. */
    getOut(): void {
      mode = 'onFoot';
      driven = null;
    },
    step(frames = 1): void {
      for (let i = 0; i < frames; i += 1) {
        rides.roll(STEP_S);
        shared.sync(at, STEP_S);
      }
    },
  };
}

type Person = ReturnType<typeof person>;

/** The room, whose answers can be made to wait. */
function party(...people: Person[]) {
  let cars: readonly SharedCar[] = [];
  let ids = 0;
  const post: (() => void)[] = [];
  const here = new Set(people);
  const tellAll = (asker: Person | null): void => {
    const heard = cars;
    for (const each of here) {
      post.push(() => {
        each.shared.hear({
          type: 'seats',
          cars: heard,
          ...(each === asker ? { answer: 'yes' as const } : {}),
        });
      });
    }
  };
  const deliver = (): void => {
    while (post.length > 0) post.shift()?.();
  };
  people.forEach((each, me) => {
    each.shared.setRoom({
      me,
      nameOf: String,
      ask: (ask: SeatAsk) => {
        post.push(() => {
          const next = askSeat(cars, me, ask, () => (ids += 1));
          if (next === null) {
            const heard = cars;
            post.push(() => {
              each.shared.hear({ type: 'seats', cars: heard, answer: 'no' });
            });
            return;
          }
          cars = next;
          tellAll(each);
        });
      },
    });
  });
  tellAll(null);
  deliver();
  return {
    deliver,
    /** A few frames of everybody, with the post in between. */
    run(times = 4): void {
      for (let i = 0; i < times; i += 1) {
        for (const each of here) each.step();
        deliver();
      }
    },
    lose(who: PlayerId): void {
      here.delete(people[who] ?? expect.unreachable());
      cars = withoutFriend(cars, who);
      tellAll(null);
      deliver();
    },
    get seats() {
      return cars.map((car) => car.seats);
    },
    get asked() {
      return post.length;
    },
  };
}

describe('a car with friends in it', () => {
  it('puts whoever gets in beside the driver, and gives them the wheel once it is free', () => {
    const [ana, bo] = [person(), person()];
    const room = party(ana, bo);
    ana.drive();
    room.run();
    expect(room.seats).toEqual([[0, null, null, null]]);
    // Ana's stream puts the car on Bo's street.
    bo.rides.follow(0, { x: 0.35, y: 0, z: 0 }, new Group().quaternion, STEP_S, {
      x: 0,
      y: 0,
      z: 0,
    });
    const id = bo.shared.near({ x: -1.5, y: 0, z: 0 });
    expect(id).not.toBeNull();
    // From a step further off as well: somebody is in it, and Bo's own stands about here too.
    expect(bo.shared.near({ x: -3.4, y: 0, z: 0 })).toBe(id);
    expect(bo.shared.near({ x: -4.5, y: 0, z: 0 })).toBeNull();
    bo.shared.getIn(id ?? 0, { x: -1.5, z: 0 });
    room.run();
    expect(room.seats).toEqual([[0, 1, null, null]]);
    expect(bo.mode).toBe('passenger');

    ana.getOut();
    room.run();
    expect(room.seats).toEqual([[null, 1, null, null]]);
    // Ana's own car is Bo's to have now, and Ana sees it where Bo has it.
    expect(ana.seen.ownShown).toBe(false);
    expect(bo.shared.shown?.next).toBe(WHEEL);
    expect(bo.shared.swap()).toBe(true);
    room.run();
    expect(bo.mode).toBe('driving');
    expect(room.seats).toEqual([[1, null, null, null]]);

    // Bo goes home, and what they had goes with them. Ana's own is Ana's again.
    room.lose(1);
    room.run();
    expect(ana.seen.ownShown).toBe(true);
    expect(room.seats).toEqual([]);
  });

  it('never has two at the wheel, whoever asks at the same moment', () => {
    const [ana, bo, cy] = [person(), person(), person()];
    const room = party(ana, bo, cy);
    ana.drive(VAN);
    room.run();
    for (const each of [bo, cy]) {
      each.rides.follow(0, { x: 0, y: 0, z: 0 }, new Group().quaternion, STEP_S, {
        x: 0,
        y: 0,
        z: 0,
      });
      each.shared.getIn(each.shared.near({ x: -1.5, y: 0, z: 0 }) ?? 0, { x: -1.5, z: 0 });
    }
    room.run();
    expect(room.seats).toEqual([[0, 1, 2, null]]);
    ana.getOut();
    room.run();
    bo.shared.swap();
    cy.shared.swap();
    room.run();
    expect([bo.mode, cy.mode].sort()).toEqual(['driving', 'passenger']);
    // Ana cannot get back in at a wheel somebody has.
    ana.step(60);
    const id = ana.shared.near({ x: 1.5, y: 0, z: 0 });
    ana.shared.getIn(id ?? 0, { x: 1.5, z: 0 });
    room.run();
    expect(ana.mode).toBe('passenger');
  });

  it('gives the seat back whatever took somebody out of the car', () => {
    const [ana, bo] = [person(), person()];
    const room = party(ana, bo);
    ana.drive();
    room.run();
    ana.getOut();
    ana.at.x = 900;
    room.run();
    expect(room.seats).toEqual([[null, null, null, null]]);
    // Called to where they are now, it is not where they left it for anybody else either.
    ana.own.frame.position.set(900, 0, 0);
    room.run();
    expect(room.seats).toEqual([]);
    expect(ana.seen.ownShown).toBe(true);
  });

  it('asks once and then waits', () => {
    const ana = person();
    const room = party(ana, person());
    ana.drive();
    ana.step(30);
    expect(room.asked).toBe(1);
  });

  it('is let go of by whoever walks off before they were answered', () => {
    const [ana, bo] = [person(), person()];
    const room = party(ana, bo);
    ana.drive();
    room.run();
    bo.rides.follow(0, { x: 0, y: 0, z: 0 }, new Group().quaternion, STEP_S, { x: 0, y: 0, z: 0 });
    bo.shared.getIn(bo.shared.near({ x: -1.5, y: 0, z: 0 }) ?? 0, { x: -1.5, z: 0 });
    bo.at.x = 40;
    room.run();
    expect(bo.mode).toBe('onFoot');
    expect(room.seats).toEqual([[0, null, null, null]]);
  });
});

describe('a car with nobody else in it', () => {
  it('can be sat in all round, and driven on', () => {
    const ana = person();
    ana.drive();
    ana.step(2);
    for (const seat of [1, 2, 3]) {
      expect(ana.shared.swap()).toBe(true);
      ana.step(2);
      expect(ana.mode).toBe('passenger');
      expect(ana.shared.seat?.seat).toBe(seat);
    }
    expect(ana.seen.ownShown).toBe(false);
    ana.shared.swap();
    ana.step(2);
    expect(ana.mode).toBe('driving');
    expect(ana.seen.ownShown).toBe(true);
    expect(ana.rides.solid).toHaveLength(0);
  });

  it('is still sat in when a room is joined, left and joined again', () => {
    const ana = person();
    ana.drive();
    ana.step(2);
    ana.shared.swap();
    ana.step(2);
    const room = party(ana, person());
    room.run();
    expect(room.seats).toEqual([[null, 0, null, null]]);
    ana.shared.setRoom(null);
    ana.step(5);
    expect(ana.mode).toBe('passenger');
    expect(ana.rides.solid).toHaveLength(1);
  });

  it('works by itself with a room too old to know of seats', () => {
    const ana = person();
    ana.shared.setRoom({ me: 4, nameOf: String, ask: () => expect.unreachable() });
    ana.drive(VAN);
    ana.step(2);
    // Alone at the wheel there is nothing to show.
    expect(ana.shared.shown).toBeNull();
    ana.shared.swap();
    ana.step(2);
    expect(ana.shared.shown).toMatchObject({ mine: 1, next: 2 });
  });
});
