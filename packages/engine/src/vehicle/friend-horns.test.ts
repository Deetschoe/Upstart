import { describe, expect, it } from 'vitest';

import type { HornKind } from '../audio/car-horn.js';
import { createFriendHorns, LONGEST_S, placeOf, type Ringer } from './friend-horns.js';

const EAR = { x: 0, z: 0, forwardX: 0, forwardZ: 1 };

function room(): {
  rides: Map<number, Ringer>;
  held: { kind: HornKind; gain: number; isOn: boolean }[];
  horns: ReturnType<typeof createFriendHorns>;
} {
  const rides = new Map<number, Ringer>([[1, { kind: 'van', x: 0, z: 20 }]]);
  const held: { kind: HornKind; gain: number; isOn: boolean }[] = [];
  const horns = createFriendHorns(
    (kind, gain) => {
      const one = { kind, gain, isOn: true };
      held.push(one);
      return {
        place: (now) => void (one.gain = now),
        stop: () => void (one.isOn = false),
      };
    },
    (playerId) => rides.get(playerId) ?? null,
  );
  horns.update(0, EAR);
  return { rides, held, horns };
}

describe('the horns of friends', () => {
  it('sound like what they drive, for as long as they are held', () => {
    const { held, horns } = room();
    horns.set(1, true);
    expect(held).toMatchObject([{ kind: 'van', isOn: true }]);
    horns.set(1, false);
    expect(held[0]?.isOn).toBe(false);
  });

  it('move with the car, and get quieter', () => {
    const { rides, held, horns } = room();
    horns.set(1, true);
    const near = held[0]?.gain ?? 0;
    rides.set(1, { kind: 'van', x: 0, z: 60 });
    horns.update(0.1, EAR);
    expect(held[0]?.gain).toBeLessThan(near);
  });

  it('are on the side the car is on', () => {
    // Heading nought faces +z, where right is -x.
    expect(placeOf({ x: -20, z: 0 }, EAR).pan).toBeGreaterThan(0.5);
    expect(placeOf({ x: 20, z: 0 }, EAR).pan).toBeLessThan(-0.5);
  });

  it('stop by themselves when nobody says that they were let go of', () => {
    const { held, horns } = room();
    horns.set(1, true);
    for (let t = 0; t < LONGEST_S + 0.5; t += 0.1) horns.update(0.1, EAR);
    expect(held[0]?.isOn).toBe(false);
  });

  it('stop with the car, and never start for somebody on foot or out of earshot', () => {
    const { rides, held, horns } = room();
    horns.set(1, true);
    rides.delete(1);
    horns.update(0.1, EAR);
    expect(held[0]?.isOn).toBe(false);
    horns.set(1, true);
    rides.set(2, { kind: 'car', x: 0, z: 400 });
    horns.set(2, true);
    expect(held).toHaveLength(1);
  });
});
