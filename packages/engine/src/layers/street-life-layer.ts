/**
 * San Francisco's streets, breaking and moving: furniture that comes off its bolts, hydrants that
 * burst, pigeons, and paper blown about by the traffic. Two draws, and one more for the shadows.
 */

import { Vector3 } from 'three';

import type { CueLoop } from '../audio/cue-player.js';
import { onStreet } from '../freeway/aloft.js';
import { passingCars } from '../people/presence.js';
import type { WorldFrame, WorldHost, WorldLayer } from '../runtime/world-layer.js';
import { createStreetBatch, type StreetBatch } from '../world/street-batch.js';
import { createStreetBirds, type StreetBirds } from '../world/street-birds.js';
import { createStreetBits, type StreetBits } from '../world/street-bits.js';
import { createStreetKnocks, type StreetKnocks } from '../world/street-knocks.js';
import { createStreetSpray, type StreetSpray } from '../world/street-spray.js';

/** Something loose on the road every so many metres of the way. */
const LITTER_EVERY_M = 11;
const LITTER_LEAST_M = 34;
const LITTER_MOST_M = 52;
/** Birds this near to a horn go up, and this near to a bell. */
const HORN_SCARES_M = 22;
const BELL_SCARES_M = 6;
/** Running water is heard from this far. */
const HEARD_M = 45;

interface Street {
  readonly batch: StreetBatch;
  readonly bits: StreetBits;
  readonly spray: StreetSpray;
  readonly knocks: StreetKnocks;
  readonly birds: StreetBirds;
}

export function createStreetLifeLayer(
  world: WorldHost,
  rng: () => number = Math.random,
): WorldLayer {
  const host = onStreet(world);
  let street: Street | null = null;
  let water: CueLoop | null = null;
  let isHere = false;
  let litterX = Infinity;
  let litterZ = 0;
  const spot = new Vector3();
  const surfaceAt = (x: number, z: number): number => host.wheelAt?.(x, z) ?? host.streetAt(x, z);

  function build(): Street {
    const batch = createStreetBatch(host);
    const bits = createStreetBits(batch, surfaceAt, rng);
    const spray = createStreetSpray(host, rng);
    const birds = createStreetBirds(host, batch, rng);
    const knocks = createStreetKnocks({
      host,
      batch,
      bits,
      spray,
      rng,
      onBang: (x, z, radiusM) => birds.startle(x, z, radiusM),
    });
    return { batch, bits, spray, birds, knocks };
  }

  function quiet(): void {
    water?.stop(0.4);
    water = null;
  }

  function hearWater({ spray }: Street, { player }: WorldFrame): void {
    const jet = host.room?.() == null ? spray.nearest(player.x, player.z) : null;
    const near = jet === null ? 0 : 1 - Math.hypot(jet.x - player.x, jet.z - player.z) / HEARD_M;
    if (jet === null || near <= 0) {
      quiet();
      return;
    }
    water ??= host.mixer.cueLoop('ambWater', { at: { x: jet.x, z: jet.z }, fadeInS: 0.15 });
    water.setAt(jet.x, jet.z);
    water.setGain(near * near * Math.min(1, jet.pressure) * 1.1);
  }

  /** Leaves and yesterday's paper, laid far enough ahead to have been there all along. */
  function layLitter({ bits }: Street, frame: WorldFrame): void {
    const { player } = frame;
    if (Math.hypot(player.x - litterX, player.z - litterZ) < LITTER_EVERY_M) return;
    litterX = player.x;
    litterZ = player.z;
    for (let i = 0; i < 4; i += 1) {
      const turn = Math.atan2(frame.forwardX, frame.forwardZ) + (rng() - 0.5) * 0.9;
      const farM = LITTER_LEAST_M + rng() * (LITTER_MOST_M - LITTER_LEAST_M);
      const x = player.x + Math.sin(turn) * farM;
      const z = player.z + Math.cos(turn) * farM;
      if (host.isRoad(x, z) !== true) continue;
      bits.litter(spot.set(x, surfaceAt(x, z), z), rng() < 0.45);
      return;
    }
  }

  return {
    id: 'street-life',
    update(frame): void {
      const wasHere = isHere;
      isHere = frame.world === 'city';
      if (!isHere) {
        if (wasHere && street !== null) {
          street.knocks.clear();
          street.birds.clear();
          street.bits.clear();
          street.spray.clear();
          street.batch.setVisible(false);
          quiet();
        }
        return;
      }
      street ??= build();
      const { knocks, bits, birds, spray, batch } = street;
      knocks.update(frame);
      birds.update(frame);
      if (!frame.held) layLitter(street, frame);
      const { ride } = frame;
      if (ride !== null) {
        const { x, z, headingRad, speedMps } = ride;
        bits.wake(x, z, Math.sin(headingRad) * speedMps, Math.cos(headingRad) * speedMps);
      }
      for (const { x, z, headingRad, speedMps } of passingCars()) {
        bits.wake(x, z, Math.sin(headingRad) * speedMps, Math.cos(headingRad) * speedMps);
      }
      bits.update(frame.deltaS);
      spray.update(frame.deltaS, frame.camera);
      hearWater(street, frame);
      batch.setVisible(true);
    },
    hear({ x, z, isBell }): void {
      if (isHere) street?.birds.startle(x, z, isBell ? BELL_SCARES_M : HORN_SCARES_M);
    },
    punch: (x, z, headingRad) => (isHere && street?.knocks.punch(x, z, headingRad)) === true,
    collectBlockers(x, z, radiusM, out): void {
      if (isHere) street?.knocks.collectBlockers(x, z, radiusM, out);
    },
    dispose(): void {
      quiet();
      street?.knocks.clear();
      street?.spray.dispose();
      street?.batch.dispose();
      street = null;
    },
  };
}
