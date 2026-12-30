/** The horns of friends in the same city, heard from wherever their car is by now. */

import type { FriendRideKind, PlayerId } from '@upstart/shared';

import { hornOf, type HeldHorn, type HornKind } from '../audio/car-horn.js';

const HEARD_M = 90;
const FULL_M = 8;
const LOUDEST = 0.36;
const WIDEST_PAN = 0.8;
/** The word that it was let go of may never come: they lost their connection, thumb and all. */
export const LONGEST_S = 6;

export interface Ringer {
  readonly kind: FriendRideKind;
  readonly x: number;
  readonly z: number;
}

export interface Ear {
  readonly x: number;
  readonly z: number;
  readonly forwardX: number;
  readonly forwardZ: number;
}

export interface FriendHorns {
  set(playerId: PlayerId, isOn: boolean): void;
  update(deltaS: number, ear: Ear): void;
  silence(): void;
}

export function placeOf(at: Pick<Ringer, 'x' | 'z'>, ear: Ear): { gain: number; pan: number } {
  const dx = at.x - ear.x;
  const dz = at.z - ear.z;
  const awayM = Math.hypot(dx, dz);
  const near = Math.min(1, Math.max(0, (HEARD_M - awayM) / (HEARD_M - FULL_M)));
  const flat = Math.hypot(ear.forwardX, ear.forwardZ) || 1;
  const right = (dx * -ear.forwardZ + dz * ear.forwardX) / flat;
  return { gain: LOUDEST * near * near, pan: (right / Math.max(awayM, FULL_M)) * WIDEST_PAN };
}

/** @param rideOf What they sit in, `null` for somebody who is nowhere to be seen. */
export function createFriendHorns(
  hold: (kind: HornKind, gain: number, pan: number) => HeldHorn,
  rideOf: (playerId: PlayerId) => Ringer | null,
): FriendHorns {
  const sounding = new Map<PlayerId, { horn: HeldHorn; leftS: number }>();
  let ear: Ear = { x: 0, z: 0, forwardX: 0, forwardZ: 1 };

  const stop = (playerId: PlayerId): void => {
    sounding.get(playerId)?.horn.stop();
    sounding.delete(playerId);
  };

  return {
    set(playerId, isOn) {
      stop(playerId);
      const ride = isOn ? rideOf(playerId) : null;
      if (ride === null) return;
      const { gain, pan } = placeOf(ride, ear);
      if (gain <= 0) return;
      sounding.set(playerId, { horn: hold(hornOf(ride.kind), gain, pan), leftS: LONGEST_S });
    },
    update(deltaS, now) {
      ear = now;
      for (const [playerId, one] of sounding) {
        one.leftS -= deltaS;
        const ride = rideOf(playerId);
        if (one.leftS <= 0 || ride === null) {
          stop(playerId);
          continue;
        }
        const { gain, pan } = placeOf(ride, now);
        one.horn.place(gain, pan);
      }
    },
    silence() {
      for (const playerId of [...sounding.keys()]) stop(playerId);
    },
  };
}
