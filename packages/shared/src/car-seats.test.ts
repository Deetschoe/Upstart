import { describe, expect, it } from 'vitest';

import {
  askSeat,
  isSeatMessage,
  isSeatsMessage,
  seatOf,
  withoutFriend,
  type SeatAsk,
  type SharedCar,
  type WheelPose,
} from './car-seats.js';

const at: WheelPose = { x: 1, y: 2, z: 3, headingRad: 0, speedMps: 4 };

/** A room with nothing else in it. */
function street() {
  let cars: readonly SharedCar[] = [];
  let ids = 0;
  const ask = (who: number, what: SeatAsk): boolean => {
    const next = askSeat(cars, who, what, () => (ids += 1));
    if (next !== null) cars = next;
    return next !== null;
  };
  return {
    ask,
    bring: (who: number, kind: 'car' | 'pickup' | 'bike' = 'car') =>
      ask(who, { do: 'bring', ride: { kind, paint: 0 }, at, seat: 0 }),
    leave: (who: number) => (cars = withoutFriend(cars, who)),
    get cars() {
      return cars;
    },
  };
}

describe('the seats of a shared car', () => {
  it('has as many as the car has', () => {
    const { ask, bring } = street();
    bring(1, 'pickup');
    expect(ask(2, { do: 'in', car: 1 })).toBe(true);
    expect(ask(3, { do: 'in', car: 1 })).toBe(false);
    bring(4, 'bike');
    expect(ask(3, { do: 'in', car: 2 })).toBe(false);
  });

  it('gives a car that was left standing to whoever gets in', () => {
    const room = street();
    room.bring(1);
    room.ask(1, { do: 'out', at });
    expect(room.cars[0]).toMatchObject({ keeper: 1, seats: [null, null, null, null], at });
    room.ask(2, { do: 'in', car: 1 });
    expect(room.cars).toHaveLength(1);
    expect(room.cars[0]).toMatchObject({ keeper: 2, seats: [2, null, null, null] });
    // Back at the door a moment too late, still thinking it was theirs to drive.
    room.ask(1, { do: 'bring', ride: { kind: 'car', paint: 0 }, at, seat: 0, car: 1 });
    expect(room.cars[0]?.seats).toEqual([2, 1, null, null]);
  });

  it('is gone when whoever left it says so, but not from under anybody', () => {
    const room = street();
    room.bring(1);
    room.ask(2, { do: 'in', car: 1 });
    room.ask(2, { do: 'gone' });
    room.ask(1, { do: 'gone' });
    expect(room.cars).toHaveLength(1);
    room.ask(2, { do: 'out' });
    room.ask(1, { do: 'out', at });
    room.ask(1, { do: 'gone' });
    expect(room.cars).toEqual([]);
  });

  it('goes around the free seats', () => {
    const room = street();
    room.bring(1);
    room.ask(2, { do: 'in', car: 1 });
    room.ask(1, { do: 'swap', to: 1, at });
    expect(room.cars[0]).toMatchObject({ seats: [null, 2, 1, null], at });
    room.ask(1, { do: 'swap', to: 3 });
    room.ask(1, { do: 'swap', to: 0 });
    expect(seatOf(room.cars, 1)?.seat).toBe(0);
  });

  it('leaves one car to a friend, and none without one', () => {
    const room = street();
    room.bring(1);
    room.ask(1, { do: 'out', at });
    room.bring(1);
    expect(room.cars.map(({ id }) => id)).toEqual([2]);
    room.ask(2, { do: 'in', car: 2 });
    room.leave(1);
    expect(room.cars[0]).toMatchObject({ keeper: 2, seats: [null, 2, null, null] });
    room.leave(2);
    expect(room.cars).toEqual([]);
  });

  it('never seats anybody twice, whatever they ask for and in whatever order', () => {
    const room = street();
    let seed = 7;
    const pick = (most: number): number => {
      seed = (seed * 48_271) % 2_147_483_647;
      return seed % most;
    };
    for (let turn = 0; turn < 4000; turn += 1) {
      const who = pick(8);
      const what = pick(6);
      if (what === 0) room.bring(who, pick(3) === 0 ? 'pickup' : 'car');
      else if (what === 1) room.leave(who);
      else if (what === 2) room.ask(who, { do: 'out', at });
      else if (what === 3) room.ask(who, { do: 'swap', to: pick(4) });
      else room.ask(who, { do: 'in', car: room.cars[pick(8)]?.id ?? 99_999 });
      const { cars } = room;
      const seated = cars.flatMap(({ seats }) => seats.filter((other) => other !== null));
      expect(new Set(seated).size).toBe(seated.length);
      expect(new Set(cars.map(({ keeper }) => keeper)).size).toBe(cars.length);
      for (const { seats, keeper } of cars) {
        if (seats.some((other) => other !== null)) expect(seats).toContain(keeper);
      }
      expect(isSeatsMessage(JSON.parse(JSON.stringify({ type: 'seats', cars })))).toBe(true);
    }
  });

  it('reads only what it can use', () => {
    expect(isSeatMessage({ type: 'seat', do: 'out' })).toBe(true);
    expect(isSeatMessage({ type: 'seat', do: 'out', at: { ...at, speedMps: Infinity } })).toBe(
      false,
    );
    const car = { id: 1, ride: { kind: 'car', paint: 0 }, keeper: 1, seats: [1, null], at: null };
    expect(isSeatsMessage({ type: 'seats', cars: [car] })).toBe(false);
    expect(isSeatsMessage({ type: 'seats', cars: {} })).toBe(false);
  });
});
